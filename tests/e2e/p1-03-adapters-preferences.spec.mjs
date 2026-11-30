import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const fixturesDir = path.join(rootDir, 'tests', 'fixtures');
const distScriptPath = path.join(rootDir, 'dist', 'DingBili.user.js');

const FIXTURES = {
  home: fs.readFileSync(path.join(fixturesDir, 'home-feed.html'), 'utf8'),
  search: fs.readFileSync(path.join(fixturesDir, 'search-results.html'), 'utf8'),
  video: fs.readFileSync(path.join(fixturesDir, 'video-detail.html'), 'utf8'),
  unsupported: fs.readFileSync(path.join(fixturesDir, 'unsupported-page.html'), 'utf8'),
};

const DIST_SOURCE = fs.readFileSync(distScriptPath, 'utf8');

function buildFakeSiteHarness() {
  const entry = `
    export { createAdapterRegistry } from './src/core/registry.js';
    export { createPreferenceStore, DEFAULT_SKIN_ID } from './src/core/preferences.js';
    export { createShellController } from './src/core/shell-controller.js';
    export { DEFAULT_THEME_ID, THEME_ORDER, registerDefaultThemes } from './src/themes/index.js';
    export { createMemoryFakeSiteAdapter } from './tests/helpers/fake-site-adapter.mjs';
  `;
  const result = esbuild.buildSync({
    stdin: {
      contents: entry,
      resolveDir: rootDir,
      loader: 'js',
    },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'DingBiliFakeHarness',
    footer: { js: 'globalThis.DingBiliFakeHarness = DingBiliFakeHarness;' },
    platform: 'browser',
    target: 'es2022',
  });
  return result.outputFiles[0].text;
}

const FAKE_HARNESS_SOURCE = buildFakeSiteHarness();

async function setupBilibiliContext(browser, { preInitScript = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', async (route) => {
    const req = route.request();
    if (req.resourceType() === 'document') {
      const u = new URL(req.url());
      let body = FIXTURES.home;
      if (u.hostname === 'search.bilibili.com') body = FIXTURES.search;
      else if (u.pathname.startsWith('/video/')) body = FIXTURES.video;
      else if (u.pathname === '/unsupported') body = FIXTURES.unsupported;
      await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
      return;
    }
    await route.abort('blockedbyclient');
  });

  if (preInitScript) await context.addInitScript({ content: preInitScript });
  await context.addInitScript({ content: DIST_SOURCE });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  return { context, page, pageErrors };
}

test.describe('P1-03 Site & Theme Adapters + Versioned Preferences (A03)', () => {
  test('A03.1-3THEMES-PARITY: 3 themes share normalized data in same document (no reload) and restore cleanly across F1-F4', async ({ browser }) => {
    const { context, page, pageErrors } = await setupBilibiliContext(browser);
    try {
      await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-chat-panel')).toHaveCount(1);
      await page.evaluate(() => {
        window.__sameDocToken = 'doc-p1-03-parity';
      });

      const observedThemes = [];
      for (const themeId of ['dingtalk', 'feishu', 'wecom']) {
        if (themeId !== 'dingtalk') {
          await page.locator('.xim-skin-btn').first().click();
          await page.locator(`.xim-skin-menu [data-skin="${themeId}"]`).click();
          await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-xim-skin'))).toBe(themeId);
        }
        const info = await page.evaluate(() => {
          const rect = (s) => Math.round(document.querySelector(s)?.getBoundingClientRect().width || 0);
          const links = [...document.querySelectorAll('.im-msg a[href*="/video/"]')].map((a) => a.getAttribute('href'));
          return {
            token: window.__sameDocToken,
            skin: document.documentElement.getAttribute('data-xim-skin'),
            navW: rect('.im-rail'),
            listW: rect('.im-list-panel'),
            stripW: rect('.im-strip'),
            msgCount: document.querySelectorAll('.im-msg').length,
            firstVideoHref: links[0] || '',
          };
        });
        expect(info.token).toBe('doc-p1-03-parity');
        observedThemes.push(info);
      }

      expect(observedThemes.map((t) => t.firstVideoHref)).toEqual([
        observedThemes[0].firstVideoHref,
        observedThemes[0].firstVideoHref,
        observedThemes[0].firstVideoHref,
      ]);
      expect(observedThemes[0].navW).toBe(56);
      expect(observedThemes[1].navW).toBe(230);
      expect(observedThemes[1].stripW).toBe(48);
      expect(observedThemes[2].navW).toBe(162);

      // F1 same-document native restoration after zero-reload theme switching
      await page.evaluate(() => history.replaceState({}, '', '/unsupported'));
      await expect(page.locator('.im-chat-panel')).toHaveCount(0);
      expect(await page.title()).toBe('Fixture Native');
      expect(await page.evaluate(() => document.getElementById('orig')?.getAttribute('href'))).toBe('data:,native');

      // Re-enter via pushState then F3 goBack remounts active theme cleanly
      await page.evaluate(() => history.pushState({}, '', '/'));
      await expect(page.locator('.im-chat-panel')).toHaveCount(1);
      await page.evaluate(() => history.pushState({}, '', '/unsupported'));
      await expect(page.locator('.im-chat-panel')).toHaveCount(0);
      await page.goBack();
      await expect(page.locator('.im-chat-panel')).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.getAttribute('data-xim-skin'))).toBe('wecom');

      // Video detail parity on wecom then native fallback (F1) + reload (F2) + cold start (F4)
      await page.goto('https://www.bilibili.com/video/BV1ab1234567/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-thread-pin')).toContainText('样本视频详情标题');
      await expect(page.locator('.im-native-comment-slot bili-comments')).toHaveCount(1);
      await page.locator('.xim-skin-btn').first().click();
      await page.locator('.xim-skin-menu [data-mode="native"]').click();
      await expect(page.locator('.im-chat-panel')).toHaveCount(0);
      expect(await page.evaluate(() => Boolean(document.querySelector('#comment-origin bili-comments')))).toBe(true);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-chat-panel')).toHaveCount(0);
      await expect(page.locator('.xim-fab')).toBeVisible();

      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('A03.1-MEMORY-FAKE-SITE: runs memory fake site in browser through all 3 themes without Bilibili DOM', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const fakeHtml = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>Fake Native App</title><link id="orig" rel="icon" href="data:,fake-native"></head><body><header><button id="fake-native-btn" type="button">Native</button><input id="fake-native-input" value=""></header><main id="fake-root"><div id="fake-site-player">Fake Player</div><div id="fake-site-editor">Fake Editor</div></main><script>window.__fakeClicks=0;document.getElementById('fake-native-btn').addEventListener('click',()=>window.__fakeClicks+=1);</script></body></html>`;

    await context.route('**/*', async (route) => {
      const req = route.request();
      if (req.resourceType() === 'document') {
        await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fakeHtml });
        return;
      }
      await route.abort('blockedbyclient');
    });

    await context.addInitScript({ content: FAKE_HARNESS_SOURCE });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    try {
      await page.goto('https://fake.local/', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => {
        const H = window.DingBiliFakeHarness;
        const registry = H.createAdapterRegistry({ defaultThemeId: H.DEFAULT_THEME_ID });
        H.registerDefaultThemes(registry);
        const site = H.createMemoryFakeSiteAdapter({ doc: document });
        registry.registerSite(site);
        const prefs = H.createPreferenceStore({
          storage: window.localStorage,
          origin: window.location.origin,
          defaultSkin: H.DEFAULT_THEME_ID,
        });
        const controller = H.createShellController({
          doc: document,
          win: window,
          siteAdapter: site,
          themeRegistry: registry,
          preferences: prefs,
        });
        controller.mount();
        window.__fakeHarness = { site, prefs, controller };
      });

      for (const themeId of ['dingtalk', 'feishu', 'wecom']) {
        if (themeId !== 'dingtalk') {
          await page.locator('.xim-skin-btn').click();
          await page.locator(`.xim-skin-menu [data-skin="${themeId}"]`).click();
        }
        await expect(page.locator('.im-chat-panel')).toHaveCount(1);
        expect(await page.evaluate(() => document.documentElement.getAttribute('data-xim-skin'))).toBe(themeId);
        await expect(page.locator('.im-msg[data-item-id="item-101"]')).toHaveCount(1);
        await expect(page.locator('.im-msg[data-item-id="item-102"]')).toHaveCount(1);
      }

      // Click item -> dispatches 1 intent to MemoryFakeSiteAdapter and mounts exclusive fake player/editor
      await page.locator('.im-msg[data-item-id="item-101"] .im-item-open').click();
      await expect(page.locator('.im-thread-pin[data-item-id="item-101"]')).toHaveCount(1);
      await expect(page.locator('.im-comment-row[data-comment-id="cmt-901"]')).toHaveCount(1);
      expect(await page.evaluate(() => Boolean(document.querySelector('.im-video-slot #fake-site-player')))).toBe(true);
      expect(await page.evaluate(() => Boolean(document.querySelector('.im-editor-slot #fake-site-editor')))).toBe(true);

      // Local colleague message triggers ZERO site actions
      const countBeforeLocal = await page.evaluate(() => window.__fakeHarness.site.getActionLog().length);
      await page.locator('.im-conv[data-id="fake:0"]').click();
      await page.fill('.im-local-input', '假站点本地同事测试消息');
      await page.click('.im-colleague-compose button[type="submit"]');
      await expect(page.locator('.im-colleague-history')).toContainText('假站点本地同事测试消息');
      expect(await page.evaluate(() => window.__fakeHarness.site.getActionLog().length)).toBe(countBeforeLocal);

      // Close local colleague overlay cleanly, verify missing-capability fallback, then exit to native
      await page.locator('.im-colleague-close').click();
      await expect(page.locator('.im-colleague-view')).toHaveCount(0);
      await expect(page.locator('.im-thread-pin[data-item-id="item-101"]')).toHaveCount(1);

      await page.evaluate(() => window.__fakeHarness.site.setCapabilities({ like: false }));
      await page.locator('.im-thread-pin-actions [data-action="like-item"]').click();
      await expect(page.locator('.im-fallback-banner')).toContainText('未启用');
      expect(await page.evaluate(() => window.__fakeHarness.site.getActionLog().length)).toBe(countBeforeLocal);

      // Exit to native -> clean restoration
      await page.locator('.im-fallback-banner [data-action="native-fallback"]').click();
      await expect(page.locator('.im-chat-panel')).toHaveCount(0);
      expect(await page.title()).toBe('Fake Native App');
      expect(await page.evaluate(() => document.getElementById('orig')?.getAttribute('href'))).toBe('data:,fake-native');
      expect(await page.evaluate(() => Boolean(document.querySelector('#fake-root #fake-site-player')))).toBe(true);
      expect(await page.evaluate(() => Boolean(document.querySelector('#fake-root #fake-site-editor')))).toBe(true);
      await page.click('#fake-native-btn');
      expect(await page.evaluate(() => window.__fakeClicks)).toBe(1);
      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('A03.2-PREFERENCES: enforces dingtalk default, legacy non-destructive read, corrupted JSON and denied storage fallbacks', async ({ browser }) => {
    // 1. Clean www and clean search independently default to dingtalk
    const clean = await setupBilibiliContext(browser);
    try {
      await clean.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(clean.page.locator('.im-chat-panel')).toHaveCount(1);
      expect(await clean.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('dingtalk');
      expect(await clean.page.evaluate(() => window.__dingbiliAdapters().preferences.skinSource)).toBe('default');

      await clean.page.goto('https://search.bilibili.com/all?keyword=test', { waitUntil: 'domcontentloaded' });
      await expect(clean.page.locator('.im-search-view')).toHaveCount(1);
      expect(await clean.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('dingtalk');
      expect(await clean.page.evaluate(() => window.__dingbiliAdapters().preferences.skinSource)).toBe('default');
      expect(clean.pageErrors).toEqual([]);
    } finally {
      await clean.context.close();
    }

    // 2. Legacy bilishu-im-* is respected without overwriting legacy keys when writing dingbili-prefs-v1
    const legacy = await setupBilibiliContext(browser, {
      preInitScript: `
        if (!sessionStorage.getItem('__seeded_legacy')) {
          sessionStorage.setItem('__seeded_legacy', '1');
          localStorage.setItem('bilishu-im-skin', 'feishu');
          localStorage.setItem('bilishu-im-color-theme', 'dark');
        }
      `,
    });
    try {
      await legacy.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(legacy.page.locator('.im-chat-panel')).toHaveCount(1);
      expect(await legacy.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('feishu');
      expect(await legacy.page.evaluate(() => window.__dingbiliAdapters().preferences.migratedFromLegacy)).toBe(true);
      expect(await legacy.page.evaluate(() => document.documentElement.classList.contains('im-dark'))).toBe(true);

      await legacy.page.locator('.xim-skin-btn').first().click();
      await legacy.page.locator('.xim-skin-menu [data-skin="wecom"]').click();
      await expect.poll(() => legacy.page.evaluate(() => document.documentElement.getAttribute('data-xim-skin'))).toBe('wecom');

      const storageAudit = await legacy.page.evaluate(() => ({
        legacySkin: localStorage.getItem('bilishu-im-skin'),
        v1Raw: JSON.parse(localStorage.getItem('dingbili-prefs-v1') || '{}'),
      }));
      expect(storageAudit.legacySkin).toBe('feishu');
      expect(storageAudit.v1Raw.skin).toBe('wecom');

      await legacy.page.reload({ waitUntil: 'domcontentloaded' });
      await expect(legacy.page.locator('.im-chat-panel')).toHaveCount(1);
      expect(await legacy.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('wecom');
      expect(await legacy.page.evaluate(() => localStorage.getItem('bilishu-im-skin'))).toBe('feishu');
      expect(legacy.pageErrors).toEqual([]);
    } finally {
      await legacy.context.close();
    }

    // 3. Corrupted v1 JSON + invalid legacy value recovers cleanly to dingtalk
    const corruptedCtx = await setupBilibiliContext(browser, {
      preInitScript: `
        if (!sessionStorage.getItem('__seeded_corrupt')) {
          sessionStorage.setItem('__seeded_corrupt', '1');
          localStorage.setItem('dingbili-prefs-v1', '{broken-json');
          localStorage.setItem('bilishu-im-skin', 'unknown-skin');
        }
      `,
    });
    try {
      await corruptedCtx.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(corruptedCtx.page.locator('.im-chat-panel')).toHaveCount(1);
      expect(await corruptedCtx.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('dingtalk');
      expect(corruptedCtx.pageErrors).toEqual([]);
    } finally {
      await corruptedCtx.context.close();
    }

    // 4. Throwing storage degrades safely to dingtalk without pageerrors
    const broken = await setupBilibiliContext(browser, {
      preInitScript: `
        Storage.prototype.getItem = function() { throw new Error('SecurityError'); };
        Storage.prototype.setItem = function() { throw new Error('SecurityError'); };
      `,
    });
    try {
      await broken.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(broken.page.locator('.im-chat-panel')).toHaveCount(1);
      expect(await broken.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('dingtalk');
      expect(await broken.page.evaluate(() => window.__dingbiliAdapters().preferences.storageAvailable)).toBe(false);

      // In-memory theme switching still works without storage
      await broken.page.locator('.xim-skin-btn').first().click();
      await broken.page.locator('.xim-skin-menu [data-skin="feishu"]').click();
      await expect.poll(() => broken.page.evaluate(() => document.documentElement.getAttribute('data-xim-skin'))).toBe('feishu');
      expect(broken.pageErrors).toEqual([]);
    } finally {
      await broken.context.close();
    }
  });
});
