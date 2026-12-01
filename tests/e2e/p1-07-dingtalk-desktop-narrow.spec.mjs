import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const fixturesDir = path.join(rootDir, 'tests', 'fixtures');
const distScriptPath = path.join(rootDir, 'dist', 'DingBili.user.js');
const evidenceDir = path.join(rootDir, 'test-results', 'p1-07-evidence');

const FIXTURES = {
  home: fs.readFileSync(path.join(fixturesDir, 'home-feed.html'), 'utf8'),
  search: fs.readFileSync(path.join(fixturesDir, 'search-results.html'), 'utf8'),
  video: fs.readFileSync(path.join(fixturesDir, 'video-detail.html'), 'utf8'),
  unsupported: fs.readFileSync(path.join(fixturesDir, 'unsupported-page.html'), 'utf8'),
};

const DIST_SOURCE = fs.readFileSync(distScriptPath, 'utf8');

function ensureEvidenceDir() {
  fs.mkdirSync(evidenceDir, { recursive: true });
}

async function setupContext(
  browser,
  {
    viewport = { width: 1440, height: 900 },
    preInitScript = null,
    htmlResolver = null,
  } = {},
) {
  const context = await browser.newContext({ viewport });
  await context.route('**/*', async (route) => {
    const req = route.request();
    if (req.resourceType() === 'document') {
      const u = new URL(req.url());
      let body = htmlResolver ? htmlResolver(u) : null;
      if (body == null) {
        if (u.hostname === 'search.bilibili.com') body = FIXTURES.search;
        else if (u.pathname.startsWith('/video/')) body = FIXTURES.video;
        else if (u.pathname === '/unsupported') body = FIXTURES.unsupported;
        else body = FIXTURES.home;
      }
      await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
      return;
    }
    await route.abort('blockedbyclient');
  });

  if (preInitScript) {
    await context.addInitScript({ content: preInitScript });
  }
  await context.addInitScript({ content: DIST_SOURCE });

  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  return { context, page, pageErrors };
}

async function readBoxMetrics(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      width: Math.round(r.width),
      height: Math.round(r.height),
      left: Math.round(r.left),
      right: Math.round(r.right),
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      display: cs.display,
      visibility: cs.visibility,
    };
  }, selector);
}

async function assertNoHeaderOverlap(page, titleSelector, actionsSelector) {
  const overlap = await page.evaluate(
    ([tSel, aSel]) => {
      const t = document.querySelector(tSel);
      const a = document.querySelector(aSel);
      if (!t || !a) return { checked: false };
      const tr = t.getBoundingClientRect();
      const ar = a.getBoundingClientRect();
      const ix = Math.max(0, Math.min(tr.right, ar.right) - Math.max(tr.left, ar.left));
      const iy = Math.max(0, Math.min(tr.bottom, ar.bottom) - Math.max(tr.top, ar.top));
      return {
        checked: true,
        titleRect: { w: Math.round(tr.width), h: Math.round(tr.height), right: Math.round(tr.right) },
        actionsRect: { w: Math.round(ar.width), h: Math.round(ar.height), left: Math.round(ar.left) },
        overlapArea: ix > 1 && iy > 1 ? Math.round(ix * iy) : 0,
      };
    },
    [titleSelector, actionsSelector],
  );
  expect(overlap.checked).toBe(true);
  expect(overlap.titleRect.w).toBeGreaterThan(0);
  expect(overlap.actionsRect.w).toBeGreaterThan(0);
  expect(overlap.overlapArea).toBe(0);
}

async function readRestorationSnapshot(page) {
  return page.evaluate(() => {
    const html = document.documentElement;
    const orig = document.getElementById('orig');
    return {
      title: document.title,
      origId: orig?.id ?? null,
      origHref: orig?.getAttribute('href') ?? null,
      hasImTheme: html.classList.contains('im-theme'),
      hasImDark: html.classList.contains('im-dark'),
      hasSkinLock: html.classList.contains('im-skin-lock'),
      hasTopicOpen: html.classList.contains('im-topic-open'),
      hasHideMedia: html.classList.contains('im-hide-media'),
      dataXimSkin: html.getAttribute('data-xim-skin'),
      colorScheme: html.style.getPropertyValue('color-scheme'),
      shellCount: document.querySelectorAll('.im-chat-panel').length,
      styleCount: document.querySelectorAll('#bilishu-im-theme, #dingbili-im-theme').length,
      injectedFaviconCount: document.querySelectorAll('#bilishu-favicon, #dingbili-favicon').length,
      fabCount: document.querySelectorAll('.xim-fab').length,
      bodyOverflow: document.body ? getComputedStyle(document.body).overflowY : '',
      nativeButtonClicks: window.__fixture?.nativeButtonClicks ?? 0,
      lifecycle: window.__dingbiliLifecycle?.() ?? null,
    };
  });
}

test.describe('P1-07 DingTalk Desktop Interaction & Narrow Window (A07)', () => {
  test('A07.1-1: 1440x900, 1280x720, and 900x800 mouse + keyboard navigation across colleague, channel, video detail, comment thread, and return to list', async ({ browser }, testInfo) => {
    ensureEvidenceDir();
    const viewports = [
      { width: 1440, height: 900, tag: '1440x900' },
      { width: 1280, height: 720, tag: '1280x720' },
      { width: 900, height: 800, tag: '900x800' },
    ];

    for (const vp of viewports) {
      const { context, page, pageErrors } = await setupContext(browser, {
        viewport: { width: vp.width, height: vp.height },
      });
      try {
        await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-list-panel')).toBeVisible();

        const isNarrow = vp.width <= 1000;
        if (isNarrow) {
          expect(
            await page.evaluate(() => document.documentElement.classList.contains('im-topic-open')),
          ).toBe(false);
          if (testInfo.project.name === 'chrome') {
            await page.screenshot({ path: path.join(evidenceDir, `${vp.tag}-list.png`) });
          }
        } else {
          await expect(page.locator('.im-chat-panel')).toBeVisible();
          if (testInfo.project.name === 'chrome') {
            await page.screenshot({ path: path.join(evidenceDir, `${vp.tag}-light.png`) });
          }
        }

        // 1. Mouse: open colleague fake:0 -> verify non-zero bounds & non-overlapping header -> close
        const fake0 = page.locator('.im-list-body .im-conv[data-id="fake:0"]');
        await fake0.click();
        await expect(page.locator('.im-colleague-view[data-id="fake:0"]')).toBeVisible();
        const colBox = await readBoxMetrics(page, '.im-colleague-view[data-id="fake:0"]');
        expect(colBox.width).toBeGreaterThan(200);
        expect(colBox.height).toBeGreaterThan(200);
        await assertNoHeaderOverlap(
          page,
          '.im-colleague-view > header strong',
          '.im-colleague-view > header .im-colleague-close',
        );
        if (isNarrow && testInfo.project.name === 'chrome') {
          await page.screenshot({ path: path.join(evidenceDir, `${vp.tag}-colleague.png`) });
        }

        await page.locator('.im-colleague-close').click();
        await expect(page.locator('.im-colleague-view')).toHaveCount(0);
        if (isNarrow) {
          expect(
            await page.evaluate(() => document.documentElement.classList.contains('im-topic-open')),
          ).toBe(false);
          await expect(page.locator('.im-list-panel')).toBeVisible();
        }

        // 2. Mouse: open channel:music -> verify chat panel visible, non-zero & header non-overlap
        await page.locator('.im-list-body .im-conv[data-id="channel:music"]').click();
        await page.waitForURL('https://www.bilibili.com/c/music/');
        await expect(page.locator('.im-chat-panel')).toBeVisible();
        const chatBox = await readBoxMetrics(page, '.im-chat-panel');
        expect(chatBox.width).toBeGreaterThan(200);
        expect(chatBox.height).toBeGreaterThan(200);
        await assertNoHeaderOverlap(page, '.im-chat-header .im-chat-title', '.im-chat-header .im-chat-actions');

        if (isNarrow) {
          const backBtn = page.locator('.im-narrow-back-btn');
          await expect(backBtn).toBeVisible();
          const backBox = await readBoxMetrics(page, '.im-narrow-back-btn');
          expect(backBox.width).toBeGreaterThan(20);
          expect(backBox.height).toBeGreaterThan(20);
          await backBtn.click();
          await expect(page.locator('.im-list-panel')).toBeVisible();
          expect(
            await page.evaluate(() => document.documentElement.classList.contains('im-topic-open')),
          ).toBe(false);
        }

        // 3. Mouse: navigate back to explore -> open video detail -> open comment thread -> close & return
        await page.locator('.im-list-body .im-conv[data-id="explore"]').click();
        await page.waitForURL('https://www.bilibili.com/');
        await expect(page.locator('.im-msg[data-id="BV1ab1234567"]')).toBeVisible();
        await page.locator('.im-msg[data-id="BV1ab1234567"] .im-video').click();
        await page.waitForURL('https://www.bilibili.com/video/BV1ab1234567/?p=2&t=23');
        await expect(page.locator('.im-detail-view.is-open')).toBeVisible();
        const detailBox = await readBoxMetrics(page, '.im-detail-view.is-open');
        expect(detailBox.width).toBeGreaterThan(200);
        expect(detailBox.height).toBeGreaterThan(200);
        await assertNoHeaderOverlap(page, '.im-detail-head .im-detail-title', '.im-detail-head .im-detail-actions');
        if (isNarrow && testInfo.project.name === 'chrome') {
          await page.screenshot({ path: path.join(evidenceDir, `${vp.tag}-detail.png`) });
        }

        // Open comment thread drawer
        await expect(page.locator('.im-comment-replies-link').first()).toBeVisible();
        await page.locator('.im-comment-replies-link').first().click();
        await expect(page.locator('.im-comment-thread')).toBeVisible();
        const threadBox = await readBoxMetrics(page, '.im-comment-thread');
        expect(threadBox.width).toBeGreaterThan(180);
        expect(threadBox.height).toBeGreaterThan(200);

        // Close comment thread via Escape (focus moved to close button on open)
        await page.keyboard.press('Escape');
        await expect(page.locator('.im-comment-thread')).toHaveCount(0);

        // Return from video detail
        if (isNarrow) {
          await page.locator('.im-narrow-back-btn').click();
          await expect(page.locator('.im-list-panel')).toBeVisible();
        } else {
          await page.locator('.im-detail-back').click();
          await expect(page.locator('.im-detail-view.is-open')).toHaveCount(0);
        }
        await page.waitForURL('https://www.bilibili.com/');

        // 4. Keyboard path: ArrowDown + Enter on colleague -> Escape returns focus; Space on channel -> narrow Escape returns to list
        const conv0 = page.locator('.im-list-body .im-conv[data-id="fake:0"]');
        await conv0.focus();
        await page.keyboard.press('ArrowDown');
        const focusedAfterArrow = await page.evaluate(() => document.activeElement?.dataset?.id || '');
        expect(focusedAfterArrow).toBe('fake:1');

        await page.keyboard.press('Enter');
        await expect(page.locator('.im-colleague-view[data-id="fake:1"]')).toBeVisible();
        expect(
          await page.evaluate(() => Boolean(document.activeElement?.closest('.im-colleague-compose'))),
        ).toBe(true);

        await page.keyboard.press('Escape');
        await expect(page.locator('.im-colleague-view')).toHaveCount(0);
        expect(await page.evaluate(() => document.activeElement?.dataset?.id || '')).toBe('fake:1');

        const musicRow = page.locator('.im-list-body .im-conv[data-id="channel:music"]');
        await musicRow.focus();
        await page.keyboard.press('Space');
        await page.waitForURL('https://www.bilibili.com/c/music/');
        if (isNarrow) {
          await expect(page.locator('.im-narrow-back-btn')).toBeFocused();
          await page.keyboard.press('Escape');
          await expect(page.locator('.im-list-panel')).toBeVisible();
          expect(await page.evaluate(() => document.activeElement?.dataset?.id || '')).toBe('channel:music');
        }

        expect(pageErrors).toEqual([]);
      } finally {
        await context.close();
      }
    }
  });

  test('A07.1-2: resizing 1001px -> 1000px -> 999px -> 1001px preserves open conversation, visibility, back control, and focus without cross-talk', async ({ browser }) => {
    const { context, page, pageErrors } = await setupContext(browser, {
      viewport: { width: 1001, height: 800 },
    });
    try {
      await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-list-panel')).toBeVisible();
      await expect(page.locator('.im-chat-panel')).toBeVisible();

      // Open colleague fake:2 at 1001px
      await page.locator('.im-list-body .im-conv[data-id="fake:2"]').click();
      await expect(page.locator('.im-colleague-view[data-id="fake:2"]')).toBeVisible();

      for (const w of [1000, 999, 1001]) {
        await page.setViewportSize({ width: w, height: 800 });
        await page.waitForTimeout(80);
        const st = await page.evaluate(() => {
          const p107 = window.__dingbiliP107State?.();
          const col = document.querySelector('.im-colleague-view[data-id="fake:2"]');
          const list = document.querySelector('.im-list-panel');
          const chat = document.querySelector('.im-chat-panel');
          return {
            p107,
            colWidth: col ? Math.round(col.getBoundingClientRect().width) : 0,
            listDisplay: list ? getComputedStyle(list).display : '',
            chatDisplay: chat ? getComputedStyle(chat).display : '',
          };
        });
        expect(st.p107.activeColleagueId).toBe('fake:2');
        expect(st.p107.viewport.activeConversationKey).toBe('fake:2');
        expect(st.colWidth).toBeGreaterThan(200);
        expect(st.chatDisplay).toBe('flex');
        if (w <= 1000) {
          expect(st.p107.viewport.isNarrow).toBe(true);
          expect(st.p107.viewport.topicOpen).toBe(true);
          expect(st.listDisplay).toBe('none');
        } else {
          expect(st.p107.viewport.isNarrow).toBe(false);
          expect(st.listDisplay).toBe('flex');
        }
      }

      // Close colleague, switch to channel:tech at 1001px, cross 1001 -> 1000 -> 999 -> 1001
      await page.locator('.im-colleague-close').click();
      await page.locator('.im-list-body .im-conv[data-id="channel:tech"]').click();
      await page.waitForURL('https://www.bilibili.com/c/tech/');

      for (const w of [1000, 999]) {
        await page.setViewportSize({ width: w, height: 800 });
        await page.waitForTimeout(80);
        await expect(page.locator('.im-chat-panel')).toBeVisible();
        await expect(page.locator('.im-narrow-back-btn')).toBeVisible();
        const convKey = await page.evaluate(() => window.__dingbiliP107State().activeConversationId);
        expect(convKey).toBe('channel:tech');
        expect(await page.evaluate(() => document.querySelector('.im-chat-title')?.textContent || '')).toContain('科技数码');
      }

      // Return to list at 999px, then resize back to 1001px and confirm still on channel:tech
      await page.locator('.im-narrow-back-btn').click();
      await expect(page.locator('.im-list-panel')).toBeVisible();
      expect(await page.evaluate(() => document.activeElement?.dataset?.id || '')).toBe('channel:tech');
      await page.setViewportSize({ width: 1001, height: 800 });
      await page.waitForTimeout(80);
      await expect(page.locator('.im-list-panel')).toBeVisible();
      await expect(page.locator('.im-chat-panel')).toBeVisible();
      expect(await page.evaluate(() => window.__dingbiliP107State().activeConversationId)).toBe('channel:tech');
      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('A07.1-3: dark/light colors, aria-current, IME guard, skin-menu Esc focus, hide-media toggle, and honest decorative controls', async ({ browser }, testInfo) => {
    ensureEvidenceDir();
    const { context, page, pageErrors } = await setupContext(browser, {
      viewport: { width: 1440, height: 900 },
    });
    try {
      await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-chat-panel')).toBeVisible();

      // Active row selection semantics
      await expect(page.locator('.im-list-body .im-conv[data-id="explore"]')).toHaveAttribute('aria-current', 'true');

      // Dark mode toggle + colleague dark surface verification
      const darkBtn = page.locator('.im-titlebar .im-dark-toggle');
      await darkBtn.click();
      await expect(page.locator('html.im-dark')).toHaveCount(1);
      await expect(darkBtn).toHaveAttribute('aria-pressed', 'true');

      await page.locator('.im-list-body .im-conv[data-id="fake:0"]').click();
      await expect(page.locator('.im-colleague-view[data-id="fake:0"]')).toBeVisible();
      const colBg = await page.evaluate(() => {
        const el = document.querySelector('.im-colleague-view');
        return el ? getComputedStyle(el).backgroundColor : '';
      });
      expect(colBg).not.toBe('rgb(255, 255, 255)');
      if (testInfo.project.name === 'chrome') {
        await page.screenshot({ path: path.join(evidenceDir, '1440x900-dark.png') });
      }
      await page.locator('.im-colleague-close').click();
      await darkBtn.click();
      await expect(page.locator('html.im-dark')).toHaveCount(0);

      // IME composition guard in list search & colleague textarea
      const listSearch = page.locator('.im-list-search-input');
      await listSearch.fill('鬼畜');
      await listSearch.dispatchEvent('compositionstart');
      await listSearch.press('Enter');
      expect(page.url()).toBe('https://www.bilibili.com/');
      await listSearch.dispatchEvent('compositionend');

      // Skin menu Esc focus restoration
      const skinBtn = page.locator('.im-list-panel .xim-skin-btn');
      await skinBtn.click();
      await expect(page.locator('.xim-skin-menu')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('.xim-skin-menu')).toHaveCount(0);
      await expect(skinBtn).toBeFocused();

      // Honest decorative controls (titlebar cast/create & rail doc/more)
      const beforeUrl = page.url();
      const beforeConv = await page.evaluate(() => window.__dingbiliP107State().activeConversationId);
      await page.locator('.im-titlebar [data-act="cast"]').click();
      await expect(page.locator('#xim-toast')).toContainText('装饰');
      await expect(page.locator('#xim-toast')).toContainText('未接入真实企业 IM 服务');

      await page.locator('.im-titlebar [data-act="create"]').click();
      await expect(page.locator('#xim-toast')).toContainText('创建');
      await expect(page.locator('#xim-toast')).toContainText('未接入真实企业 IM 服务');

      const railMore = page.locator('.im-rail [data-key="more"]');
      await expect(railMore).toHaveAttribute('data-decorative', '1');
      await railMore.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('#xim-toast')).toContainText('未接入真实企业 IM 服务');

      const p107AfterDeco = await page.evaluate(() => window.__dingbiliP107State());
      expect(p107AfterDeco.decorativeClickCount).toBe(3);
      expect(p107AfterDeco.lastDecorativeAction?.status).toBe('decorative-noop');
      expect(p107AfterDeco.activeConversationId).toBe(beforeConv);
      expect(page.url()).toBe(beforeUrl);

      // Hide-media toggle + native mode cleanup check
      const mediaToggle = page.locator('.im-list-panel .im-hide-media-toggle');
      await mediaToggle.click();
      await expect(mediaToggle).toHaveAttribute('aria-pressed', 'true');
      expect(await page.evaluate(() => document.documentElement.classList.contains('im-hide-media'))).toBe(true);

      await page.locator('.im-list-panel .xim-skin-btn').click();
      await page.locator('.xim-skin-menu [data-mode="native"]').click();
      await expect(page.locator('.xim-fab')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.classList.contains('im-hide-media'))).toBe(false);

      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('A07.2-1: 3-theme regression across home -> search -> video detail -> comment thread + narrow colleague support', async ({ browser }) => {
    for (const skin of ['dingtalk', 'feishu', 'wecom']) {
      const { context, page, pageErrors } = await setupContext(browser, {
        viewport: { width: 1440, height: 900 },
        preInitScript: `localStorage.setItem('dingbili-prefs-v1', JSON.stringify({ version: 1, skin: '${skin}', skinExplicit: true, viewMode: 'im' }));`,
      });
      try {
        await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-chat-panel')).toBeVisible();
        expect(await page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe(skin);

        // Search via Ctrl+K overlay
        await page.keyboard.press('Control+k');
        await expect(page.locator('.im-search-view')).toBeVisible();
        await page.locator('.im-search-query').fill('音乐');
        await page.locator('.im-search-submit').click();
        await page.waitForURL(/search\.bilibili\.com/);
        await expect(page.locator('.im-search-view')).toBeVisible();
        await expect(page.locator('.im-search-results')).toContainText('音乐样本第一页视频');

        // Navigate to video detail and open comment thread
        await page.goto('https://www.bilibili.com/video/BV1ab1234567/?p=2&t=23', {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.locator('.im-detail-view.is-open')).toBeVisible();
        await expect(page.locator('#bilibili-player')).toBeVisible();
        await page.locator('.im-comment-replies-link').first().click();
        await expect(page.locator('.im-comment-thread')).toBeVisible();
        await expect(page.locator('.im-comment-thread')).toContainText('样本甲');
        await expect(page.locator('.im-comment-thread')).toContainText('样本乙');

        // Narrow 900x800 colleague open/close works on all 3 skins
        await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await page.setViewportSize({ width: 900, height: 800 });
        await page.locator('.im-list-body .im-conv[data-id="fake:0"]').click();
        await expect(page.locator('.im-colleague-view[data-id="fake:0"]')).toBeVisible();
        const colRect = await readBoxMetrics(page, '.im-colleague-view[data-id="fake:0"]');
        expect(colRect.width).toBeGreaterThan(200);
        await page.locator('.im-colleague-close').click();
        expect(
          await page.evaluate(() => document.documentElement.classList.contains('im-topic-open')),
        ).toBe(false);

        expect(pageErrors).toEqual([]);
      } finally {
        await context.close();
      }
    }
  });

  test('A07.2-2: DingTalk 900x800 narrow return-to-list and native restoration across F1-F4', async ({ browser }) => {
    // F1: Same-document SPA (narrow colleague + hide-media -> native toggle -> push/replace unsupported -> home)
    {
      const { context, page, pageErrors } = await setupContext(browser, {
        viewport: { width: 900, height: 800 },
      });
      try {
        await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await page.locator('.im-list-panel .im-hide-media-toggle').click();
        await page.locator('.im-list-body .im-conv[data-id="fake:0"]').click();
        await expect(page.locator('.im-colleague-view[data-id="fake:0"]')).toBeVisible();
        await page.locator('.im-colleague-close').click();
        await expect(page.locator('.im-list-panel')).toBeVisible();

        // Enter native mode via narrow back -> list -> skin menu in same document
        await page.locator('.im-list-body .im-conv[data-id="channel:music"]').click();
        await page.waitForURL('https://www.bilibili.com/c/music/');
        await expect(page.locator('.im-narrow-back-btn')).toBeVisible();
        await page.locator('.im-narrow-back-btn').click();
        await expect(page.locator('.im-list-panel')).toBeVisible();
        await page.locator('.im-list-panel .xim-skin-btn').click();
        await page.locator('.xim-skin-menu [data-mode="native"]').click();
        await expect(page.locator('.xim-fab')).toBeVisible();
        await page.click('#native-header-action');

        const snapNative = await readRestorationSnapshot(page);
        expect(snapNative.hasImTheme).toBe(false);
        expect(snapNative.hasTopicOpen).toBe(false);
        expect(snapNative.hasHideMedia).toBe(false);
        expect(snapNative.hasSkinLock).toBe(false);
        expect(snapNative.shellCount).toBe(0);
        expect(snapNative.title).toBe('Fixture Native');
        expect(snapNative.origId).toBe('orig');
        expect(snapNative.origHref).toBe('data:,native');
        expect(snapNative.nativeButtonClicks).toBe(1);

        // Restore IM via FAB on /c/music/ -> channel opens -> narrow back returns to list -> pushState unsupported -> replaceState home
        await page.locator('.xim-fab').click();
        await expect(page.locator('.im-chat-panel')).toBeVisible();
        await page.locator('.im-narrow-back-btn').click();
        await expect(page.locator('.im-list-panel')).toBeVisible();
        await page.evaluate(() => history.pushState({}, '', '/unsupported'));
        await expect(page.locator('.im-chat-panel')).toHaveCount(0);
        await page.evaluate(() => history.replaceState({}, '', '/'));
        await expect(page.locator('.im-list-panel')).toBeVisible();
        expect(pageErrors).toEqual([]);
      } finally {
        await context.close();
      }
    }

    // F2: Full page reload in IM mode and in native mode at 900x800
    {
      const { context, page, pageErrors } = await setupContext(browser, {
        viewport: { width: 900, height: 800 },
      });
      try {
        await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await page.locator('.im-list-body .im-conv[data-id="fake:0"]').click();
        await expect(page.locator('.im-colleague-view[data-id="fake:0"]')).toBeVisible();
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-list-panel')).toBeVisible();
        const afterImReload = await readRestorationSnapshot(page);
        expect(afterImReload.shellCount).toBe(1);
        expect(afterImReload.hasTopicOpen).toBe(false);

        await page.locator('.im-list-panel .xim-skin-btn').click();
        await page.locator('.xim-skin-menu [data-mode="native"]').click();
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('.xim-fab')).toBeVisible();
        const afterNativeReload = await readRestorationSnapshot(page);
        expect(afterNativeReload.shellCount).toBe(0);
        expect(afterNativeReload.hasTopicOpen).toBe(false);
        expect(afterNativeReload.hasImTheme).toBe(false);
        expect(pageErrors).toEqual([]);
      } finally {
        await context.close();
      }
    }

    // F3: Browser back/forward at 900x800 (cross-document + same-doc + synthetic BFCache) with pageshow.persisted tracking
    {
      const { context, page, pageErrors } = await setupContext(browser, {
        viewport: { width: 900, height: 800 },
        preInitScript: `
          window.__p107Pageshow = [];
          window.addEventListener('pageshow', (e) => {
            window.__p107Pageshow.push({ path: location.pathname, persisted: Boolean(e.persisted) });
          });
        `,
      });
      try {
        const pageshowHistory = [];
        await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-list-panel')).toBeVisible();
        pageshowHistory.push(...(await page.evaluate(() => window.__p107Pageshow)));

        await page.goto('https://www.bilibili.com/video/BV1ab1234567/?p=2&t=23', {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.locator('.im-detail-view.is-open')).toBeVisible();
        pageshowHistory.push(...(await page.evaluate(() => window.__p107Pageshow)));

        await page.goto('https://www.bilibili.com/unsupported', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-chat-panel')).toHaveCount(0);
        pageshowHistory.push(...(await page.evaluate(() => window.__p107Pageshow)));

        await page.goBack({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-detail-view.is-open')).toBeVisible();
        expect(await page.evaluate(() => document.querySelectorAll('.im-chat-panel').length)).toBe(1);
        pageshowHistory.push(...(await page.evaluate(() => window.__p107Pageshow)));

        await page.goBack({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-list-panel')).toBeVisible();
        expect(await page.evaluate(() => document.querySelectorAll('.im-chat-panel').length)).toBe(1);
        pageshowHistory.push(...(await page.evaluate(() => window.__p107Pageshow)));

        await page.goForward({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-detail-view.is-open')).toBeVisible();
        pageshowHistory.push(...(await page.evaluate(() => window.__p107Pageshow)));

        await page.goForward({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-chat-panel')).toHaveCount(0);
        pageshowHistory.push(...(await page.evaluate(() => window.__p107Pageshow)));

        expect(pageshowHistory.length).toBeGreaterThanOrEqual(3);

        // Same-document back/forward + synthetic BFCache pagehide/pageshow at 900x800
        await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-list-panel')).toBeVisible();
        await page.evaluate(() => history.pushState({}, '', '/c/music/'));
        await expect(page.locator('.im-chat-panel')).toBeVisible();
        await page.evaluate(() => history.pushState({}, '', '/unsupported'));
        await expect(page.locator('.im-chat-panel')).toHaveCount(0);
        await page.goBack();
        await expect(page.locator('.im-chat-panel')).toBeVisible();
        await page.goForward();
        await expect(page.locator('.im-chat-panel')).toHaveCount(0);

        await page.goBack();
        await expect(page.locator('.im-chat-panel')).toBeVisible();
        await page.evaluate(() => {
          window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        });
        expect(await page.locator('.im-chat-panel').count()).toBe(0);
        await page.evaluate(() => {
          window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        });
        await expect(page.locator('.im-chat-panel')).toHaveCount(1);
        expect(pageErrors).toEqual([]);
      } finally {
        await context.close();
      }
    }

    // F4: Cold start (persisted native mode vs fresh clean default DingTalk at 900x800)
    {
      const { context: ctxNative, page: pageNative, pageErrors: errNative } = await setupContext(browser, {
        viewport: { width: 900, height: 800 },
        preInitScript: `localStorage.setItem('dingbili-prefs-v1', JSON.stringify({ version: 1, skin: 'dingtalk', skinExplicit: true, viewMode: 'native', viewModeExplicit: true }));`,
      });
      try {
        await pageNative.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await expect(pageNative.locator('.xim-fab')).toBeVisible();
        const snap = await readRestorationSnapshot(pageNative);
        expect(snap.shellCount).toBe(0);
        expect(snap.hasTopicOpen).toBe(false);
        expect(snap.hasImTheme).toBe(false);
        await pageNative.click('#native-header-action');
        expect(await pageNative.evaluate(() => window.__fixture.nativeButtonClicks)).toBe(1);
        expect(errNative).toEqual([]);
      } finally {
        await ctxNative.close();
      }

      const { context: ctxClean, page: pageClean, pageErrors: errClean } = await setupContext(browser, {
        viewport: { width: 900, height: 800 },
      });
      try {
        await pageClean.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await expect(pageClean.locator('.im-list-panel')).toBeVisible();
        const st = await pageClean.evaluate(() => window.__dingbiliP107State());
        expect(st.themeId).toBe('dingtalk');
        expect(st.viewport.isNarrow).toBe(true);
        expect(st.viewport.topicOpen).toBe(false);

        await pageClean.locator('.im-list-body .im-conv[data-id="fake:0"]').click();
        await expect(pageClean.locator('.im-colleague-view[data-id="fake:0"]')).toBeVisible();
        expect(errClean).toEqual([]);
      } finally {
        await ctxClean.close();
      }
    }
  });
});
