import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { buildPerfCardsHtml } from '../tests/fixtures/perf-cards.js';
import { USERSCRIPT_METADATA } from '../src/userscript/metadata.js';
import {
  buildStressFixtureHtml,
  createEnduranceLedger,
  formatDurationMs,
} from './lib/p1-08-metrics.mjs';
import {
  DIST_SCRIPT_PATH,
  PROFILE_DIR,
  ROOT_DIR,
  UPSTREAM_SCRIPT_PATH,
  clearBilibiliSiteStorage,
  collectRuntimeSample,
  installBilibiliSyntheticRoutes,
  installOrUpdateViaTampermonkeyUI,
  openDashboardAndInspect,
  readTampermonkeyCapabilities,
  startMultiScriptServer,
  toggleScriptInDashboard,
  waitForTampermonkeyWorker,
} from './lib/p1-08-tm.mjs';

function parseArgs(argv) {
  const opts = {
    durationMinutes: 30,
    minSwitches: 100,
    minDetailCycles: 50,
    skipPerf: false,
    out: path.join(ROOT_DIR, 'test-results', 'p1-08', 'stress-evidence.json'),
  };
  for (const raw of argv) {
    if (raw === '--skip-perf') {
      opts.skipPerf = true;
    } else if (raw.startsWith('--duration-minutes=')) {
      const val = Number(raw.split('=')[1]);
      if (Number.isFinite(val) && val > 0) opts.durationMinutes = val;
    } else if (raw.startsWith('--min-switches=')) {
      const val = Number(raw.split('=')[1]);
      if (Number.isFinite(val) && val >= 0) opts.minSwitches = Math.floor(val);
    } else if (raw.startsWith('--min-detail-cycles=')) {
      const val = Number(raw.split('=')[1]);
      if (Number.isFinite(val) && val >= 0) opts.minDetailCycles = Math.floor(val);
    } else if (raw.startsWith('--out=')) {
      opts.out = path.resolve(ROOT_DIR, raw.slice('--out='.length));
    }
  }
  return opts;
}

async function runSinglePerfArm({ label, scriptSource, perf300Html, stressHtml }) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];
  try {
    // 1. 300-card T07 benchmark
    const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx1.route('**/*', async (route) => {
      const req = route.request();
      if (req.resourceType() === 'document') {
        await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: perf300Html });
        return;
      }
      await route.abort('blockedbyclient');
    });
    if (scriptSource) await ctx1.addInitScript({ content: scriptSource });
    const p1 = await ctx1.newPage();
    p1.on('pageerror', (e) => errors.push(`300card:${String(e)}`));

    const t0 = Date.now();
    await p1.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    if (scriptSource) {
      await p1.waitForFunction(() => document.querySelectorAll('.im-msg').length >= 300, null, { timeout: 15_000 });
    } else {
      await p1.waitForFunction(() => document.querySelectorAll('.bili-video-card').length >= 300, null, { timeout: 15_000 });
    }
    const perf300MountMs = Date.now() - t0;
    await p1.waitForTimeout(800);

    const t07Probe = await p1.evaluate(async () => {
      const CARD_SEL = '.bili-video-card, .video-card, .video-card-reco, .video-page-card-small, .rank-item';
      const TITLE_SEL = 'h3 a[href], a.title[href], .info a[href]';
      const origQsa = document.querySelectorAll.bind(document);
      const origElQs = Element.prototype.querySelector;
      let cardQueryCount = 0;
      let titleQueryCount = 0;
      document.querySelectorAll = function patchedQsa(sel) {
        if (sel === CARD_SEL) cardQueryCount += 1;
        return origQsa(sel);
      };
      Element.prototype.querySelector = function patchedQs(sel) {
        if (sel === TITLE_SEL && this.matches && this.matches('article.bili-video-card')) {
          titleQueryCount += 1;
        }
        return origElQs.call(this, sel);
      };
      try {
        await new Promise((r) => setTimeout(r, 500));
        const idle = { cardQueryCount, titleQueryCount };
        cardQueryCount = 0;
        titleQueryCount = 0;
        const span = document.createElement('span');
        span.dataset.perfProbe = '1';
        document.getElementById('app').appendChild(span);
        await new Promise((r) => setTimeout(r, 650));
        const heapUsedBytes = performance.memory ? Number(performance.memory.usedJSHeapSize || 0) : 0;
        return {
          idle,
          afterMutation: { cardQueryCount, titleQueryCount },
          heapUsedBytes,
          shells: document.querySelectorAll('.im-chat-panel').length,
          cardsRendered: document.querySelectorAll('.im-msg').length,
        };
      } finally {
        document.querySelectorAll = origQsa;
        Element.prototype.querySelector = origElQs;
      }
    });
    await ctx1.close();

    // 2. 100-card + 100x10-comment heavy SPA benchmark
    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx2.route('**/*', async (route) => {
      const req = route.request();
      if (req.resourceType() === 'document') {
        await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: stressHtml });
        return;
      }
      await route.abort('blockedbyclient');
    });
    if (scriptSource) await ctx2.addInitScript({ content: scriptSource });
    const p2 = await ctx2.newPage();
    p2.on('pageerror', (e) => errors.push(`stress:${String(e)}`));

    const f0 = Date.now();
    await p2.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    if (scriptSource) {
      await p2.waitForFunction(() => document.querySelectorAll('.im-msg').length >= 100, null, { timeout: 15_000 });
    } else {
      await p2.waitForFunction(() => document.querySelectorAll('.bili-video-card').length >= 100, null, { timeout: 15_000 });
    }
    const stressFeedMountMs = Date.now() - f0;

    let videoDetailMs = null;
    let renderedCommentNodes = 0;
    let playerBorrowed = false;
    try {
      const v0 = Date.now();
      await p2.evaluate(() => window.__p108Fixture.goVideo('BV1p108a0001'));
      if (scriptSource) {
        await p2.waitForFunction(
          () =>
            Boolean(document.querySelector('.im-detail-view.is-open')) &&
            document.querySelectorAll('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').length > 0,
          null,
          { timeout: 6_000 },
        ).catch(() => {});
        videoDetailMs = Date.now() - v0;
        renderedCommentNodes = await p2.evaluate(
          () => document.querySelectorAll('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').length,
        );
        const hasPinVideo = (await p2.locator('.im-detail-view .im-thread-pin .im-video').count()) > 0;
        if (hasPinVideo) {
          await p2.locator('.im-detail-view .im-thread-pin .im-video').click().catch(() => {});
          await p2.waitForTimeout(300);
          playerBorrowed = await p2.evaluate(() => Boolean(document.querySelector('.im-detail-view .im-video #bilibili-player')));
        }
      } else {
        await p2.waitForFunction(
          () => Boolean(document.querySelector('#comment-origin bili-comments')?.shadowRoot?.querySelectorAll('bili-comment-thread-renderer').length === 100),
          null,
          { timeout: 6_000 },
        );
        videoDetailMs = Date.now() - v0;
        renderedCommentNodes = await p2.evaluate(
          () => document.querySelector('#comment-origin bili-comments')?.shadowRoot?.querySelectorAll('bili-comment-thread-renderer').length || 0,
        );
      }
    } catch (err) {
      errors.push(`detail:${String(err && err.message ? err.message : err)}`);
    }

    const heavyStats = await p2.evaluate(() => ({
      heapUsedBytes: performance.memory ? Number(performance.memory.usedJSHeapSize || 0) : 0,
      longTaskCount: (window.__p108LongTasks || []).length,
      longTaskMaxMs: (window.__p108LongTasks || []).reduce((m, x) => Math.max(m, x.duration || 0), 0),
    }));
    await ctx2.close();

    return {
      label,
      perf300MountMs,
      perf300T07: t07Probe,
      stressFeedMountMs,
      videoDetailMs,
      renderedCommentNodes,
      playerBorrowed,
      heavyStats,
      pageErrors: errors,
    };
  } finally {
    await browser.close().catch(() => {});
  }
}

async function runThreeWayPerfComparison(distText, stressHtml) {
  const perf300Html = buildPerfCardsHtml(300);
  const upstreamText = fs.existsSync(UPSTREAM_SCRIPT_PATH)
    ? fs.readFileSync(UPSTREAM_SCRIPT_PATH, 'utf8')
    : null;

  const arms = [{ label: 'Native (no userscript)', scriptSource: null }];
  if (upstreamText) {
    arms.push({ label: 'BiliShu 0.6.1 (upstream baseline)', scriptSource: upstreamText });
  }
  arms.push({ label: `DingBili ${USERSCRIPT_METADATA.version} (candidate)`, scriptSource: distText });

  const results = [];
  for (const arm of arms) {
    results.push(await runSinglePerfArm({ ...arm, perf300Html, stressHtml }));
  }
  return results;
}

async function runEnduranceAndPostRecovery({ opts, stressHtml, distBuf }) {
  if (!fs.existsSync(PROFILE_DIR)) {
    throw new Error(`Isolated Chrome Tampermonkey profile missing at ${PROFILE_DIR}`);
  }

  const minDurationMs = Math.round(opts.durationMinutes * 60_000);
  const sampleIntervalMs = opts.durationMinutes >= 5 ? 300_000 : 25_000;
  const ledger = createEnduranceLedger({
    minDurationMs,
    minSwitches: opts.minSwitches,
    minDetailCycles: opts.minDetailCycles,
    maxLeakDelta: 0,
    sampleIntervalMs,
    detailSampleStep: 10,
  });

  const { server, baseUrl } = await startMultiScriptServer({ '/DingBili.user.js': distBuf });
  let context = null;
  let postF3 = 'NOT RUN';
  let postF2 = 'NOT RUN';
  let postF4 = 'NOT RUN';

  try {
    context = await chromium.launchPersistentContext(PROFILE_DIR, {
      channel: 'chrome',
      headless: false,
      viewport: { width: 1440, height: 900 },
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--no-first-run', '--no-default-browser-check'],
    });
    const chromeVersion = context.browser()?.version() || 'unknown';
    const tm = await waitForTampermonkeyWorker(context);
    if (!tm) throw new Error('Tampermonkey worker not detected in isolated profile');
    const tmInfo = await readTampermonkeyCapabilities(tm.worker);
    if (!tmInfo.hasUserScriptsApi) throw new Error('Tampermonkey Allow User Scripts toggle is OFF');

    await installOrUpdateViaTampermonkeyUI(context, `${baseUrl}/DingBili.user.js`, tm.extId);
    const { dash, scriptRow } = await openDashboardAndInspect(context, tm.extId);
    await toggleScriptInDashboard(dash, scriptRow, true);

    const routeHandler = await installBilibiliSyntheticRoutes(context, () => stressHtml);
    const page = await context.newPage();
    let enduranceActive = false;
    page.on('pageerror', (err) => {
      if (enduranceActive) ledger.recordPageError(err);
    });
    page.on('load', () => {
      if (enduranceActive) ledger.recordReload('unexpected-page-load-event');
    });

    await clearBilibiliSiteStorage(page);
    await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });
    await page.waitForFunction(() => document.querySelectorAll('.im-msg').length >= 100, null, { timeout: 10_000 });
    await page.evaluate(() => window.__p108Fixture.ensureMediaReady());

    const initialDocToken = await page.evaluate(() => window.__p108DocToken);
    assert.ok(initialDocToken, 'Fixture missing __p108DocToken');
    enduranceActive = true;

    // 1. Baseline F1 exit -> sample -> remount
    await page.locator('.xim-skin-btn').first().click();
    await page.locator('.xim-skin-menu [data-mode="native"]').click();
    await page.locator('.xim-fab').waitFor({ state: 'visible', timeout: 5_000 });
    await page.waitForTimeout(350);
    const baselineSample = await collectRuntimeSample(page);
    assert.equal(baselineSample.shells, 0, 'Baseline F1 exit must leave 0 shells');
    assert.equal(baselineSample.playingMedia, 0, 'Baseline F1 exit must leave 0 playing media');
    ledger.recordSnapshot('baseline-f1', {
      ...baselineSample,
      docTokenMatch: baselineSample.docToken === initialDocToken,
      label: 'initial F1 baseline exit',
    });

    await page.locator('.xim-fab').click();
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 5_000 });
    await page.waitForTimeout(250);

    const startWallMs = Date.now();
    ledger.resetClock(startWallMs);
    const startSample = await collectRuntimeSample(page);
    ledger.recordSnapshot('start', {
      ...startSample,
      docTokenMatch: startSample.docToken === initialDocToken,
      label: 'endurance start (t=0)',
    });
    console.log(
      `[p1-08-stress] started Chrome=${chromeVersion} TM=${tmInfo.version} targetDuration=${formatDurationMs(minDurationMs)} targetSwitches>=${opts.minSwitches} targetDetailCycles>=${opts.minDetailCycles}`,
    );

    const channels = ['/c/douga/', '/c/music/', '/c/kichiku/', '/c/dance/', '/c/game/', '/c/knowledge/', '/c/tech/', '/'];
    const recordedDetailSamples = new Set();
    let nextIntervalMs = sampleIntervalMs;
    let iter = 0;

    const assertSameDoc = async () => {
      const curToken = await page.evaluate(() => window.__p108DocToken || null);
      if (curToken !== initialDocToken) {
        ledger.recordReload(`docToken-changed:${initialDocToken}->${curToken}`);
        return false;
      }
      return true;
    };

    const maybeRecordIntervalSnapshot = async () => {
      const elapsed = Date.now() - startWallMs;
      while (elapsed >= nextIntervalMs) {
        const snap = await collectRuntimeSample(page);
        const minsLabel = Math.round(nextIntervalMs / 60_000 * 10) / 10;
        ledger.recordSnapshot('interval-5m', {
          ...snap,
          docTokenMatch: snap.docToken === initialDocToken,
          label: `interval ${minsLabel}m`,
        });
        const curSummary = ledger.evaluateStatus({ nowMs: Date.now() }).summary;
        console.log(
          `[p1-08-stress] interval=${minsLabel}m elapsed=${formatDurationMs(elapsed)} switches=${curSummary.validSwitches} details=${curSummary.validDetailCycles} heapMB=${Math.round(snap.heapUsedBytes / (1024 * 1024))} listeners=${snap.lifecycleStats.listeners} observers=${snap.lifecycleStats.observers}`,
        );
        nextIntervalMs += sampleIntervalMs;
      }
    };

    while (true) {
      const now = Date.now();
      const elapsed = now - startWallMs;
      const st = ledger.evaluateStatus({ nowMs: now }).summary;
      if (elapsed >= minDurationMs && st.validSwitches >= opts.minSwitches && st.validDetailCycles >= opts.minDetailCycles) {
        break;
      }

      iter += 1;
      await assertSameDoc();

      // Switch 1: channel -> colleague chat A
      const colIdxA = iter % 16;
      const colIdA = `fake:${colIdxA}`;
      const colIdxB = (iter + 5) % 16;
      const colIdB = `fake:${colIdxB}`;

      const preA = await page.evaluate(() => ({
        convId: window.__dingbiliP107State?.()?.activeConversationId || 'explore',
        sig: (document.querySelector('.im-chat-body')?.innerText || '').slice(0, 200),
      }));
      await page.locator(`.im-list-body .im-conv[data-id="${colIdA}"]`).click();
      await page.locator(`.im-colleague-view[data-id="${colIdA}"]`).waitFor({ state: 'visible', timeout: 5_000 });
      const postA = await page.evaluate(() => ({
        convId: window.__dingbiliP107State?.()?.activeConversationId || '',
        sig: (document.querySelector('.im-colleague-view')?.innerText || '').slice(0, 200),
      }));
      ledger.recordSwitch({
        fromId: preA.convId,
        toId: colIdA,
        activeId: postA.convId,
        contentChanged: postA.sig !== preA.sig && postA.sig.length > 0,
      });

      // Local colleague compose periodically (never live site)
      if (iter % 3 === 1) {
        try {
          const msgText = `压测本地消息 #${iter} @同事${colIdxA}`;
          await page.locator('.im-colleague-compose textarea').fill(msgText);
          await page.locator('.im-colleague-compose button[type="submit"]').click();
          const lastBubble = await page.locator('.im-colleague-message.me .im-colleague-bubble').last().innerText();
          ledger.recordAction('local-chat', lastBubble.includes(msgText));
        } catch (err) {
          ledger.recordAction('local-chat', false, String(err));
        }
      }

      // Switch 2: colleague A -> colleague B
      await page.locator(`.im-list-body .im-conv[data-id="${colIdB}"]`).click();
      await page.locator(`.im-colleague-view[data-id="${colIdB}"]`).waitFor({ state: 'visible', timeout: 5_000 });
      const postB = await page.evaluate(() => ({
        convId: window.__dingbiliP107State?.()?.activeConversationId || '',
        sig: (document.querySelector('.im-colleague-view')?.innerText || '').slice(0, 200),
      }));
      ledger.recordSwitch({
        fromId: colIdA,
        toId: colIdB,
        activeId: postB.convId,
        contentChanged: postB.sig !== postA.sig && postB.sig.length > 0,
      });

      // Close colleague chat and switch SPA feed channel cleanly (zero reload)
      await page.locator('.im-colleague-close').click();
      await page.waitForFunction(() => document.querySelectorAll('.im-colleague-view').length === 0, null, { timeout: 5_000 });

      const nextChannel = channels[iter % channels.length];
      const beforeFeedSig = await page.evaluate(() => (document.querySelector('.im-feed-col')?.innerText || '').slice(0, 120));
      await page.evaluate((ch) => window.__p108Fixture.goFeed(ch), nextChannel);
      await page.waitForFunction(
        (prevSig) => {
          const cur = (document.querySelector('.im-feed-col')?.innerText || '').slice(0, 120);
          return cur.length > 0 && cur !== prevSig;
        },
        beforeFeedSig,
        { timeout: 2_500 },
      ).catch(() => {});
      const afterFeed = await page.evaluate(() => ({
        convId: window.__dingbiliP107State?.()?.activeConversationId || 'explore',
        sig: (document.querySelector('.im-feed-col')?.innerText || '').slice(0, 120),
      }));
      ledger.recordSwitch({
        fromId: colIdB,
        toId: afterFeed.convId,
        activeId: afterFeed.convId,
        contentChanged: afterFeed.sig !== beforeFeedSig && afterFeed.sig.length > 0,
      });

      // Search overlay check every 4th iteration
      if (iter % 4 === 0) {
        try {
          await page.keyboard.press('Control+k');
          await page.locator('.im-search-view .im-search-query').waitFor({ state: 'visible', timeout: 5_000 });
          await page.locator('.im-search-view .im-search-query').fill(`压测${iter}`);
          const qVal = await page.locator('.im-search-view .im-search-query').inputValue();
          await page.locator('.im-search-view [data-search-close]').click();
          await page.waitForFunction(() => document.querySelectorAll('.im-search-view').length === 0, null, { timeout: 5_000 });
          ledger.recordAction('search', qVal === `压测${iter}`);
        } catch (err) {
          ledger.recordAction('search', false, String(err));
        }
      }

      // Video detail cycle (full open -> borrow & play -> comment interaction -> SPA close -> release & pause)
      const bvId = `BV1p108a${String(((iter - 1) % 9000) + 1).padStart(4, '0')}`;
      await page.evaluate((id) => window.__p108Fixture.goVideo(id), bvId);
      await page.locator('.im-detail-view.is-open').waitFor({ state: 'visible', timeout: 8_000 });
      await page.waitForFunction(
        (id) => {
          const dbody = document.querySelector('.im-detail-view .im-detail-body');
          const cCount = document.querySelectorAll('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').length;
          return Boolean(dbody && (dbody.innerText || '').includes(id) && cCount > 0);
        },
        bvId,
        { timeout: 10_000 },
      );

      let borrowedMedia = false;
      const pinVideo = page.locator('.im-detail-view .im-thread-pin .im-video').first();
      if ((await pinVideo.count()) > 0) {
        await pinVideo.click();
        await page.waitForFunction(
          () => Boolean(document.querySelector('.im-detail-view .im-video #bilibili-player')),
          null,
          { timeout: 3_000 },
        ).catch(() => {});
        await page.evaluate(async () => {
          const vid = document.querySelector('.im-detail-view .im-video #native-video');
          if (vid && vid.paused) {
            try { await vid.play(); } catch {}
          }
        });
        await page.waitForFunction(
          () => {
            const comp = window.__dingbiliNativeComponents?.();
            const vid = document.querySelector('.im-detail-view .im-video #native-video');
            return Boolean(comp?.player?.borrowed) && Boolean(vid && !vid.paused && !vid.ended);
          },
          null,
          { timeout: 3_000 },
        ).catch(() => {});
        borrowedMedia = await page.evaluate(() => {
          const comp = window.__dingbiliNativeComponents?.();
          const vid = document.querySelector('.im-detail-view .im-video #native-video');
          return Boolean(
            comp?.player?.borrowed &&
              document.querySelector('.im-detail-view .im-video #bilibili-player') &&
              vid &&
              !vid.paused &&
              !vid.ended,
          );
        });
      }

      const commentLoaded = await page.evaluate(
        (id) =>
          document.querySelectorAll('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').length > 0 &&
          (document.querySelector('.im-detail-view .im-detail-body')?.innerText || '').includes(id),
        bvId,
      );

      ledger.beginDetailCycle({
        videoId: bvId,
        opened: true,
        borrowedMedia,
        commentLoaded,
      });

      // Comment thread drawer on even iterations
      if (iter % 2 === 0) {
        try {
          const repLink = page.locator('.im-detail-body .im-comment-replies-link').first();
          if ((await repLink.count()) > 0) {
            await repLink.click();
            await page.locator('.im-comment-thread').waitFor({ state: 'visible', timeout: 5_000 });
            const subCount = await page.locator('.im-comment-thread .im-msg').count();
            await page.locator('.im-comment-thread .im-comment-thread-close').click();
            await page.waitForFunction(() => document.querySelectorAll('.im-comment-thread').length === 0, null, { timeout: 5_000 });
            ledger.recordAction('comment-thread', subCount > 0);
          }
        } catch (err) {
          ledger.recordAction('comment-thread', false, String(err));
        }
      }

      // Root comment pagination on every 3rd iteration
      if (iter % 3 === 0) {
        try {
          const moreBtn = page.locator('.im-comments-pagination [data-comment-action="load-more-root"]').first();
          if ((await moreBtn.count()) > 0 && (await moreBtn.isVisible())) {
            await moreBtn.click();
            await page.waitForFunction(() => (window.__p108CommentState?.rootLoadClicks || 0) >= 1, null, { timeout: 5_000 });
            ledger.recordAction('pagination', true);
          }
        } catch (err) {
          ledger.recordAction('pagination', false, String(err));
        }
      }

      // Close detail via SPA route transition (fixture MUST NOT touch player or pause media itself)
      const returnChannel = channels[(iter + 2) % channels.length];
      await page.evaluate((ch) => window.__p108Fixture.goFeed(ch), returnChannel);
      await page.waitForFunction(
        () =>
          document.querySelectorAll('.im-detail-view.is-open').length === 0 &&
          Boolean(document.querySelector('#player-origin #bilibili-player')) &&
          Boolean(document.querySelector('#player-origin #native-video')?.paused),
        null,
        { timeout: 6_000 },
      ).catch(() => {});

      const closeVerify = await page.evaluate(() => {
        const closed = document.querySelectorAll('.im-detail-view.is-open').length === 0;
        const originPlayer = document.querySelector('#player-origin #bilibili-player');
        const vid = document.querySelector('#native-video');
        return {
          closed,
          releasedToOrigin: Boolean(originPlayer),
          mediaPausedAfterClose: Boolean(vid && vid.paused),
        };
      });

      const cycleRes = ledger.completeDetailCycle({ videoId: bvId, ...closeVerify });
      await assertSameDoc();

      if (cycleRes.counted && cycleRes.validDetailCycles % 10 === 0 && !recordedDetailSamples.has(cycleRes.validDetailCycles)) {
        recordedDetailSamples.add(cycleRes.validDetailCycles);
        const snap = await collectRuntimeSample(page);
        ledger.recordSnapshot('detail-10', {
          ...snap,
          docTokenMatch: snap.docToken === initialDocToken,
          label: `detail cycle #${cycleRes.validDetailCycles}`,
        });
        console.log(
          `[p1-08-stress] detailCycle=${cycleRes.validDetailCycles} switches=${ledger.evaluateStatus().summary.validSwitches} heapMB=${Math.round(snap.heapUsedBytes / (1024 * 1024))} listeners=${snap.lifecycleStats.listeners} observers=${snap.lifecycleStats.observers}`,
        );
      }

      // Mid-run F1 exit + FAB recovery periodically
      if (iter % 15 === 3) {
        try {
          await page.locator('.xim-skin-btn').first().click();
          await page.locator('.xim-skin-menu [data-mode="native"]').click();
          await page.locator('.xim-fab').waitFor({ state: 'visible', timeout: 5_000 });
          const midNativeShells = await page.locator('.im-chat-panel').count();
          await page.locator('.xim-fab').click();
          await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 5_000 });
          const midRestored = await page.locator('.im-chat-panel').count();
          ledger.recordAction('mid-f1-recover', midNativeShells === 0 && midRestored === 1);
        } catch (err) {
          ledger.recordAction('mid-f1-recover', false, String(err));
        }
      }

      if (iter % 5 === 0) {
        await page.evaluate(() => window.__p108Fixture.appendUnrelatedSpan());
      }

      await maybeRecordIntervalSnapshot();

      // Adaptive pacing: brisk when below switch/detail targets or smoke run; measured cadence during 30-min wait
      const cur = ledger.evaluateStatus({ nowMs: Date.now() }).summary;
      const targetsMet = cur.validSwitches >= opts.minSwitches && cur.validDetailCycles >= opts.minDetailCycles;
      const stepDelayMs = opts.durationMinutes < 5 ? 350 : targetsMet ? 5_000 : 1_500;
      await page.waitForTimeout(stepDelayMs);
      await maybeRecordIntervalSnapshot();
    }

    // Final same-doc F1 native exit verification against initial baseline
    await maybeRecordIntervalSnapshot();
    await page.locator('.xim-skin-btn').first().click();
    await page.locator('.xim-skin-menu [data-mode="native"]').click();
    await page.locator('.xim-fab').waitFor({ state: 'visible', timeout: 5_000 });
    await page.waitForTimeout(500);
    await page.click('#native-header-action');
    const nativeHeaderClicks = await page.evaluate(() => window.__p108NativeHeaderClicks || 0);
    const finalSample = await collectRuntimeSample(page);
    assert.equal(nativeHeaderClicks, 1, 'Native header button must be interactive after final F1 exit');
    ledger.recordSnapshot('final-f1', {
      ...finalSample,
      docTokenMatch: finalSample.docToken === initialDocToken,
      label: 'final F1 exit after endurance run',
    });
    ledger.finish(Date.now());
    enduranceActive = false;

    const evaluation = ledger.evaluateStatus();

    // Post-load recovery F3 (unsupported SPA route -> return)
    await page.locator('.xim-fab').click();
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 5_000 });
    await page.evaluate(() => window.__p108Fixture.goUnsupported());
    await page.waitForTimeout(450);
    await page.click('#native-unsupported-btn');
    const unsupportedCheck = await page.evaluate(() => ({
      shells: document.querySelectorAll('.im-chat-panel').length,
      clicks: window.__p108UnsupportedClicks || 0,
    }));
    await page.evaluate(() => window.__p108Fixture.goFeed('/'));
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 5_000 });
    postF3 = unsupportedCheck.shells === 0 && unsupportedCheck.clicks === 1 ? 'PASS' : 'FAIL';

    // Post-load F2 (Tampermonkey Dashboard disable -> native reload -> enable -> reload)
    await dash.bringToFront();
    await toggleScriptInDashboard(dash, scriptRow, false);
    await page.bringToFront();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    const f2OffShells = await page.locator('.im-chat-panel').count();
    await dash.bringToFront();
    await toggleScriptInDashboard(dash, scriptRow, true);
    await page.bringToFront();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });
    const f2OnShells = await page.locator('.im-chat-panel').count();
    postF2 = f2OffShells === 0 && f2OnShells === 1 ? 'PASS' : 'FAIL';

    await dash.close();
    await page.close();
    await context.unroute('**/*', routeHandler);

    // Post-load F4 (full browser close & relaunch same TM profile)
    await context.close();
    context = null;
    await new Promise((r) => setTimeout(r, 700));

    context = await chromium.launchPersistentContext(PROFILE_DIR, {
      channel: 'chrome',
      headless: false,
      viewport: { width: 1440, height: 900 },
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--no-first-run', '--no-default-browser-check'],
    });
    const tmAfter = await waitForTampermonkeyWorker(context);
    assert.ok(tmAfter, 'Tampermonkey worker must recover after full restart (F4)');
    await installBilibiliSyntheticRoutes(context, () => stressHtml);
    const pageRestart = await context.newPage();
    const f4Errors = [];
    pageRestart.on('pageerror', (e) => f4Errors.push(String(e)));
    await clearBilibiliSiteStorage(pageRestart);
    await pageRestart.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await pageRestart.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });
    const f4Shells = await pageRestart.locator('.im-chat-panel').count();
    postF4 = f4Shells === 1 && f4Errors.length === 0 ? 'PASS' : 'FAIL';

    return {
      chromeVersion,
      tampermonkey: tmInfo,
      endurance: evaluation,
      postRecovery: {
        f1FinalExit: evaluation.pass && finalSample.shells === 0 ? 'PASS' : 'FAIL',
        f2ManagerDisableRestore: postF2,
        f3UnsupportedRouteRecovery: postF3,
        f4FullBrowserRestart: postF4,
      },
    };
  } finally {
    if (context) await context.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  }
}

async function main() {
  if (!fs.existsSync(DIST_SCRIPT_PATH)) {
    throw new Error('dist/DingBili.user.js not found. Run npm.cmd run build first.');
  }
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(path.dirname(opts.out), { recursive: true });

  const distText = fs.readFileSync(DIST_SCRIPT_PATH, 'utf8');
  const distBuf = Buffer.from(distText, 'utf8');
  const stressHtml = buildStressFixtureHtml({
    cardCount: 100,
    rootCommentCount: 100,
    subRepliesPerRoot: 10,
  });

  const threeWayPerf = opts.skipPerf
    ? null
    : await runThreeWayPerfComparison(distText, stressHtml);

  const partB = await runEnduranceAndPostRecovery({ opts, stressHtml, distBuf });

  const allPass =
    partB.endurance.pass === true &&
    partB.postRecovery.f1FinalExit === 'PASS' &&
    partB.postRecovery.f2ManagerDisableRestore === 'PASS' &&
    partB.postRecovery.f3UnsupportedRouteRecovery === 'PASS' &&
    partB.postRecovery.f4FullBrowserRestart === 'PASS' &&
    (!threeWayPerf || threeWayPerf.every((arm) => !arm.label.startsWith('DingBili') || arm.pageErrors.length === 0));

  const report = {
    status: allPass ? 'PASS' : 'FAIL',
    generatedAt: new Date().toISOString(),
    candidateVersion: USERSCRIPT_METADATA.version,
    config: opts,
    threeWayPerf,
    ...partB,
  };

  fs.writeFileSync(opts.out, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    status: report.status,
    out: opts.out,
    summary: report.endurance.summary,
    failures: report.endurance.failures,
    postRecovery: report.postRecovery,
  }, null, 2));

  if (!allPass) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
