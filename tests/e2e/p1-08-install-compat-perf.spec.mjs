import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { buildPerfCardsHtml } from '../fixtures/perf-cards.js';
import { buildStressFixtureHtml, createEnduranceLedger } from '../../scripts/lib/p1-08-metrics.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const fixturesDir = path.join(rootDir, 'tests', 'fixtures');
const distScriptPath = path.join(rootDir, 'dist', 'DingBili.user.js');
const upstreamScriptPath = path.join(rootDir, 'P0-audit', 'upstream', 'bilishu.user.js');

const FIXTURES = {
  home: fs.readFileSync(path.join(fixturesDir, 'home-feed.html'), 'utf8'),
  search: fs.readFileSync(path.join(fixturesDir, 'search-results.html'), 'utf8'),
  video: fs.readFileSync(path.join(fixturesDir, 'video-detail.html'), 'utf8'),
  unsupported: fs.readFileSync(path.join(fixturesDir, 'unsupported-page.html'), 'utf8'),
};

const DIST_SOURCE = fs.readFileSync(distScriptPath, 'utf8');
const UPSTREAM_SOURCE = fs.existsSync(upstreamScriptPath)
  ? fs.readFileSync(upstreamScriptPath, 'utf8')
  : null;

async function setupContext(
  browser,
  { scriptSource = DIST_SOURCE, preInitScript = null, htmlResolver = null } = {},
) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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

  if (preInitScript) await context.addInitScript({ content: preInitScript });
  if (scriptSource) await context.addInitScript({ content: scriptSource });

  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  return { context, page, pageErrors };
}

test.describe('P1-08 Install Compat, Endurance & Performance Parity (A08)', () => {
  test('A08.1-UPGRADE-FRESH-F1-F4: fresh profile defaults, legacy migration, and F1/F3 recovery', async ({ browser }) => {
    // 1. Fresh profile defaults
    const fresh = await setupContext(browser);
    try {
      await fresh.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(fresh.page.locator('.im-chat-panel')).toHaveCount(1);
      const freshState = await fresh.page.evaluate(() => ({
        skin: document.documentElement.dataset.ximSkin,
        p107: window.__dingbiliP107State?.() || null,
      }));
      expect(freshState.skin).toBe('dingtalk');
      expect(freshState.p107?.themeId).toBe('dingtalk');
      expect(freshState.p107?.darkEffective).toBe(false);

      // F1 in-page exit + FAB remount
      await fresh.page.locator('.xim-skin-btn').first().click();
      await fresh.page.locator('.xim-skin-menu [data-mode="native"]').click();
      await expect(fresh.page.locator('.xim-fab')).toBeVisible();
      await expect(fresh.page.locator('.im-chat-panel')).toHaveCount(0);
      await expect(fresh.page.locator('#biliMainHeader')).toBeVisible();
      await fresh.page.locator('.xim-fab').click();
      await expect(fresh.page.locator('.im-chat-panel')).toHaveCount(1);

      // F3 unsupported route + recovery
      await fresh.page.goto('https://www.bilibili.com/unsupported', { waitUntil: 'domcontentloaded' });
      await fresh.page.waitForTimeout(250);
      await expect(fresh.page.locator('.im-chat-panel')).toHaveCount(0);
      await fresh.page.click('#native-btn');
      expect(await fresh.page.evaluate(() => window.__fixture?.nativeClicks)).toBe(1);
      await fresh.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(fresh.page.locator('.im-chat-panel')).toHaveCount(1);
      expect(fresh.pageErrors).toEqual([]);
    } finally {
      await fresh.context.close();
    }

    // 2. Legacy bilishu-im-* upgrade profile
    const upgraded = await setupContext(browser, {
      preInitScript: `
        if (location.hostname.endsWith('bilibili.com') && !localStorage.getItem('__p108_seeded')) {
          localStorage.clear();
          localStorage.setItem('bilishu-im-skin', 'feishu');
          localStorage.setItem('bilishu-im-color-theme', 'dark');
          localStorage.setItem('bilishu-im-view', 'im');
          localStorage.setItem('__p108_seeded', '1');
        }
      `,
    });
    try {
      await upgraded.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(upgraded.page.locator('.im-chat-panel')).toHaveCount(1);
      const upState = await upgraded.page.evaluate(() => ({
        skin: document.documentElement.dataset.ximSkin,
        darkEffective: window.__dingbiliP107State?.()?.darkEffective ?? false,
        colorTheme: window.__dingbiliP107State?.()?.colorTheme || '',
        legacySkin: localStorage.getItem('bilishu-im-skin'),
        legacyColor: localStorage.getItem('bilishu-im-color-theme'),
      }));
      expect(upState.skin).toBe('feishu');
      expect(upState.colorTheme).toBe('dark');
      expect(upState.darkEffective).toBe(true);
      expect(upState.legacySkin).toBe('feishu');
      expect(upState.legacyColor).toBe('dark');

      // Explicit preference change persists in dingbili-prefs-v1 while keeping legacy bilishu-im-* untouched
      await upgraded.page.locator('.xim-skin-btn').first().click();
      await upgraded.page.locator('.xim-skin-menu [data-skin="wecom"]').click();
      await upgraded.page.reload({ waitUntil: 'domcontentloaded' });
      await expect(upgraded.page.locator('.im-chat-panel')).toHaveCount(1);
      const afterSwitch = await upgraded.page.evaluate(() => ({
        skin: document.documentElement.dataset.ximSkin,
        prefs: localStorage.getItem('dingbili-prefs-v1') || '',
        legacySkin: localStorage.getItem('bilishu-im-skin'),
      }));
      expect(afterSwitch.skin).toBe('wecom');
      expect(afterSwitch.prefs).toContain('wecom');
      expect(afterSwitch.legacySkin).toBe('feishu');
      expect(upgraded.pageErrors).toEqual([]);
    } finally {
      await upgraded.context.close();
    }
  });

  test('A08.2-SHORT-STRESS-NO-RELOAD: same-doc switches, full borrow/release cycles, and zero post-F1 leaks', async ({ browser }) => {
    const stressHtml = buildStressFixtureHtml({ cardCount: 100, rootCommentCount: 100, subRepliesPerRoot: 10 });
    const { context, page, pageErrors } = await setupContext(browser, {
      htmlResolver: () => stressHtml,
    });

    const ledger = createEnduranceLedger({
      minDurationMs: 1_000,
      minSwitches: 12,
      minDetailCycles: 6,
      sampleIntervalMs: 60_000,
      detailSampleStep: 10,
      maxLeakDelta: 0,
    });
    let docLoads = 0;

    try {
      await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-chat-panel')).toHaveCount(1);
      await page.waitForFunction(() => document.querySelectorAll('.im-msg').length >= 100, null, { timeout: 10_000 });
      await page.evaluate(() => window.__p108Fixture.ensureMediaReady());

      const initialDocToken = await page.evaluate(() => window.__p108DocToken);
      expect(initialDocToken).toBeTruthy();

      page.on('load', () => {
        docLoads += 1;
        ledger.recordReload('unexpected-load');
      });

      const samplePage = () =>
        page.evaluate(() => {
          const lc = window.__dingbiliLifecycle?.() || null;
          return {
            docToken: window.__p108DocToken || null,
            shells: document.querySelectorAll('.im-chat-panel').length,
            listPanels: document.querySelectorAll('.im-list-panel').length,
            playingMedia: [...document.querySelectorAll('video, audio')].filter((m) => !m.paused && !m.ended).length,
            lifecycleStats: lc?.activeSessionStats || {},
          };
        });

      // Baseline F1 exit -> sample -> remount
      await page.locator('.xim-skin-btn').first().click();
      await page.locator('.xim-skin-menu [data-mode="native"]').click();
      await expect(page.locator('.xim-fab')).toBeVisible();
      await page.waitForTimeout(250);
      const baseSnap = await samplePage();
      ledger.recordSnapshot('baseline-f1', { ...baseSnap, docTokenMatch: baseSnap.docToken === initialDocToken });

      await page.locator('.xim-fab').click();
      await expect(page.locator('.im-chat-panel')).toHaveCount(1);
      ledger.resetClock(Date.now());
      const startSnap = await samplePage();
      ledger.recordSnapshot('start', { ...startSnap, docTokenMatch: startSnap.docToken === initialDocToken });

      const channels = ['/c/music/', '/c/douga/', '/c/game/', '/'];
      for (let i = 1; i <= 6; i += 1) {
        const colA = `fake:${i % 16}`;
        const colB = `fake:${(i + 4) % 16}`;

        const prevId = await page.evaluate(() => window.__dingbiliP107State?.()?.activeConversationId || 'explore');
        await page.locator(`.im-list-body .im-conv[data-id="${colA}"]`).click();
        await expect(page.locator(`.im-colleague-view[data-id="${colA}"]`)).toBeVisible();
        const sigA = await page.locator('.im-colleague-view').innerText();
        ledger.recordSwitch({ fromId: prevId, toId: colA, activeId: colA, contentChanged: sigA.length > 0 });

        await page.locator(`.im-list-body .im-conv[data-id="${colB}"]`).click();
        await expect(page.locator(`.im-colleague-view[data-id="${colB}"]`)).toBeVisible();
        const sigB = await page.locator('.im-colleague-view').innerText();
        ledger.recordSwitch({ fromId: colA, toId: colB, activeId: colB, contentChanged: sigB !== sigA });

        await page.locator('.im-colleague-close').click();
        await expect(page.locator('.im-colleague-view')).toHaveCount(0);

        const ch = channels[i % channels.length];
        await page.evaluate((p) => window.__p108Fixture.goFeed(p), ch);
        await page.waitForTimeout(180);
        const curConv = await page.evaluate(() => window.__dingbiliP107State?.()?.activeConversationId || 'explore');
        ledger.recordSwitch({ fromId: colB, toId: curConv, activeId: curConv, contentChanged: true });

        // Full video detail open -> borrow & play -> close -> verify released & paused
        const bv = `BV1p108a${String(i).padStart(4, '0')}`;
        await page.evaluate((id) => window.__p108Fixture.goVideo(id), bv);
        await expect(page.locator('.im-detail-view.is-open')).toBeVisible();
        await page.waitForFunction(
          (id) =>
            (document.querySelector('.im-detail-view .im-detail-body')?.innerText || '').includes(id) &&
            document.querySelectorAll('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').length > 0,
          bv,
          { timeout: 8_000 },
        );
        await page.locator('.im-detail-view .im-thread-pin .im-video').click();
        await page.waitForFunction(
          () => Boolean(document.querySelector('.im-detail-view .im-video #bilibili-player')),
          null,
          { timeout: 3_000 },
        ).catch(() => {});
        await page.evaluate(async () => {
          const v = document.querySelector('.im-detail-view .im-video #native-video');
          if (v && v.paused) {
            try { await v.play(); } catch {}
          }
        });
        await page.waitForFunction(
          () => {
            const comp = window.__dingbiliNativeComponents?.();
            const v = document.querySelector('.im-detail-view .im-video #native-video');
            return Boolean(comp?.player?.borrowed) && Boolean(v && !v.paused && !v.ended);
          },
          null,
          { timeout: 3_000 },
        ).catch(() => {});
        const borrowed = await page.evaluate(() => {
          const comp = window.__dingbiliNativeComponents?.();
          const v = document.querySelector('.im-detail-view .im-video #native-video');
          return Boolean(
            comp?.player?.borrowed &&
              document.querySelector('.im-detail-view .im-video #bilibili-player') &&
              v &&
              !v.paused &&
              !v.ended,
          );
        });
        ledger.beginDetailCycle({ videoId: bv, opened: true, borrowedMedia: borrowed, commentLoaded: true });

        await page.evaluate((p) => window.__p108Fixture.goFeed(p), channels[(i + 1) % channels.length]);
        await page.waitForFunction(
          () =>
            document.querySelectorAll('.im-detail-view.is-open').length === 0 &&
            Boolean(document.querySelector('#player-origin #bilibili-player')) &&
            Boolean(document.querySelector('#player-origin #native-video')?.paused),
          null,
          { timeout: 5_000 },
        );
        ledger.completeDetailCycle({
          videoId: bv,
          closed: true,
          releasedToOrigin: true,
          mediaPausedAfterClose: true,
        });
      }

      // Hold past 1s if needed then verify final F1 baseline parity
      await page.waitForTimeout(500);
      await page.locator('.xim-skin-btn').first().click();
      await page.locator('.xim-skin-menu [data-mode="native"]').click();
      await expect(page.locator('.xim-fab')).toBeVisible();
      await page.waitForTimeout(300);
      const finalSnap = await samplePage();
      ledger.recordSnapshot('final-f1', { ...finalSnap, docTokenMatch: finalSnap.docToken === initialDocToken });
      ledger.finish(Date.now());

      const report = ledger.evaluateStatus();
      expect(docLoads).toBe(0);
      expect(pageErrors).toEqual([]);
      expect(report.failures).toEqual([]);
      expect(report.pass).toBe(true);
      expect(report.summary.validSwitches).toBeGreaterThanOrEqual(12);
      expect(report.summary.validDetailCycles).toBeGreaterThanOrEqual(6);
    } finally {
      await context.close();
    }
  });

  test('A08.3-PERF-PARITY-3WAY: 300-card T07 scan elimination vs upstream BiliShu 0.6.1', async ({ browser }) => {
    const html = buildPerfCardsHtml(300);
    const runProbe = async (scriptSource) => {
      const { context, page, pageErrors } = await setupContext(browser, {
        scriptSource,
        htmlResolver: () => html,
      });
      try {
        const t0 = Date.now();
        await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-msg')).toHaveCount(300);
        const mountMs = Date.now() - t0;
        await page.waitForTimeout(800);
        const rescan = await page.evaluate(async () => {
          const CARD_SEL = '.bili-video-card, .video-card, .video-card-reco, .video-page-card-small, .rank-item';
          const TITLE_SEL = 'h3 a[href], a.title[href], .info a[href]';
          const origQsa = document.querySelectorAll.bind(document);
          const origElQs = Element.prototype.querySelector;
          let cardQueryCount = 0;
          let titleQueryCount = 0;
          document.querySelectorAll = function (sel) {
            if (sel === CARD_SEL) cardQueryCount += 1;
            return origQsa(sel);
          };
          Element.prototype.querySelector = function (sel) {
            if (sel === TITLE_SEL && this.matches && this.matches('article.bili-video-card')) {
              titleQueryCount += 1;
            }
            return origElQs.call(this, sel);
          };
          try {
            const span = document.createElement('span');
            span.dataset.a083Probe = '1';
            document.getElementById('app').appendChild(span);
            await new Promise((r) => setTimeout(r, 650));
            return { cardQueryCount, titleQueryCount };
          } finally {
            document.querySelectorAll = origQsa;
            Element.prototype.querySelector = origElQs;
          }
        });
        expect(pageErrors).toEqual([]);
        return { mountMs, ...rescan };
      } finally {
        await context.close();
      }
    };

    const candidate = await runProbe(DIST_SOURCE);
    expect(candidate.cardQueryCount).toBe(0);
    expect(candidate.titleQueryCount).toBe(0);

    if (UPSTREAM_SOURCE) {
      const upstream = await runProbe(UPSTREAM_SOURCE);
      expect(upstream.titleQueryCount).toBeGreaterThanOrEqual(300);
    }
  });
});
