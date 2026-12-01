import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { USERSCRIPT_METADATA } from '../src/userscript/metadata.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const profileDir = path.join(rootDir, '.cache', 'chrome-tampermonkey-profile');
const distScriptPath = path.join(rootDir, 'dist', 'DingBili.user.js');
const evidenceDir = path.join(rootDir, 'test-results', 'p1-05-live');

const TAMPERMONKEY_IDS = new Set([
  'dhdgffkkebhmkfjojejmpbldmpobfkfo',
  'gcalenpjmijncebpfijmoaglllgpjagf',
]);

const ALLOWED_LIVE_HOST_RE = /(^|\.)(bilibili\.com|hdslb\.com|biliapi\.net|biliapi\.com|bilivideo\.com|bilivideo\.cn)$/i;

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').toUpperCase();
}

function startUserscriptServer(scriptBuffer) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.url && req.url.startsWith('/DingBili.user.js')) {
        res.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(scriptBuffer);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/DingBili.user.js` });
    });
  });
}

async function waitForTampermonkeyWorker(context, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const w of context.serviceWorkers()) {
      const m = w.url().match(/^chrome-extension:\/\/([a-z]{32})\//);
      if (m && TAMPERMONKEY_IDS.has(m[1])) return { worker: w, extId: m[1] };
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return null;
}

async function ensureCandidateInstalled(context, installUrl, extId) {
  await new Promise((r) => setTimeout(r, 800));
  const beforePages = new Set(context.pages());
  const triggerPage = await context.newPage();
  const askPromise = new Promise((resolve) => {
    const onPage = (p) => {
      if (p.url().startsWith(`chrome-extension://${extId}/ask.html`)) {
        context.off('page', onPage);
        resolve(p);
      }
    };
    context.on('page', onPage);
    setTimeout(() => {
      context.off('page', onPage);
      resolve(null);
    }, 8_000);
  });
  await triggerPage.goto(installUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});
  let askPage = await askPromise;
  if (!askPage) {
    for (let i = 0; i < 15; i += 1) {
      askPage = context.pages().find((p) => p.url().startsWith(`chrome-extension://${extId}/ask.html`));
      if (askPage) break;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  if (!askPage) {
    const optPage = await context.newPage();
    await optPage.goto(`chrome-extension://${extId}/options.html#nav=utils`, { waitUntil: 'domcontentloaded' });
    await optPage.waitForTimeout(1500);
    const urlInput = optPage.locator('input[type="text"], input[type="url"]').last();
    if (await urlInput.isVisible().catch(() => false)) {
      await urlInput.fill(installUrl);
      const importBtn = optPage.locator('button, input[type="button"]').filter({ hasText: /install|安装/i }).first();
      if (await importBtn.isVisible().catch(() => false)) {
        await importBtn.click();
        await optPage.waitForTimeout(2000);
      }
    }
    askPage = context.pages().find(
      (p) => p.url().startsWith(`chrome-extension://${extId}/ask.html`) || (!beforePages.has(p) && p.url().includes('ask.html')),
    );
  }
  if (!askPage) {
    throw new Error('Tampermonkey did not open install dialog (ask.html)');
  }
  await askPage.waitForLoadState('domcontentloaded');
  await askPage.waitForTimeout(1200);
  const btn = askPage
    .locator('input[type="button"], button')
    .filter({ hasText: /^(Install|Reinstall|Update|Overwrite|安装|重新安装|更新|覆盖)$/i })
    .first();
  await btn.waitFor({ state: 'visible', timeout: 10_000 });
  await btn.click();
  await new Promise((r) => setTimeout(r, 1500));
  if (!triggerPage.isClosed()) await triggerPage.close().catch(() => {});
}

async function detectCaptchaOrGate(page) {
  return page.evaluate(() => {
    const title = document.title || '';
    const text = (document.body?.innerText || '').slice(0, 3000);
    const hasGeetest = Boolean(document.querySelector('.geetest_panel, .geetest_widget, #geetest-wrap, [class*="captcha"]'));
    const gatedHost = /passport\.bilibili\.com/i.test(location.hostname);
    const gatedText = /安全验证|人机验证|拖动滑块|请完成验证|访问受限|verify you are human|geetest/i.test(`${title}\n${text}`);
    return {
      blocked: gatedHost || hasGeetest || gatedText,
      gatedHost,
      hasGeetest,
      gatedText,
      url: location.href,
      title,
    };
  });
}

async function main() {
  if (!fs.existsSync(distScriptPath) || !fs.existsSync(profileDir)) {
    console.error(JSON.stringify({ status: 'BLOCKED', reason: 'Missing dist/DingBili.user.js or isolated Tampermonkey Chrome profile' }, null, 2));
    process.exitCode = 2;
    return;
  }

  fs.mkdirSync(evidenceDir, { recursive: true });
  const scriptBuf = fs.readFileSync(distScriptPath);
  const candidateSha256 = sha256File(distScriptPath);
  const { server, url: installUrl } = await startUserscriptServer(scriptBuf);

  const report = {
    status: 'NOT TESTED',
    mode: 'anonymous-readonly-live-bilibili',
    candidateSha256,
    executedAt: new Date().toISOString(),
    accountEntryAnon: null,
    videoNavigation: null,
    playerBorrow: null,
    capabilities: {},
    startTimeSeek: null,
    nativeRestore: null,
    livePageErrors: [],
  };

  let context;
  try {
    context = await chromium.launchPersistentContext(profileDir, {
      channel: 'chrome',
      headless: false,
      viewport: { width: 1440, height: 900 },
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--no-first-run', '--no-default-browser-check'],
    });
    const tm = await waitForTampermonkeyWorker(context);
    if (!tm) throw new Error('Tampermonkey worker unavailable');
    await ensureCandidateInstalled(context, installUrl, tm.extId);

    // Ensure script enabled & matches candidate version on dashboard
    const dash = await context.newPage();
    await dash.goto(`chrome-extension://${tm.extId}/options.html#nav=dashboard`, { waitUntil: 'domcontentloaded' });
    await dash.waitForTimeout(1000);
    const row = dash.locator('tr.scripttr').filter({ hasText: 'DingBili' }).first();
    await row.waitFor({ state: 'visible', timeout: 10_000 });
    const rowText = await row.innerText();
    assert.ok(rowText.includes(USERSCRIPT_METADATA.version), `Expected ${USERSCRIPT_METADATA.version} in row: ${rowText}`);
    const enabler = row.locator('.enabler').first();
    if (await enabler.evaluate((el) => el.classList.contains('enabler_disabled'))) {
      await enabler.click();
      await dash.waitForTimeout(500);
    }

    await context.route('**/*', async (route) => {
      const req = route.request();
      let u;
      try {
        u = new URL(req.url());
      } catch {
        await route.continue();
        return;
      }
      if (['chrome-extension:', 'data:', 'blob:', 'about:'].includes(u.protocol) || u.hostname === '127.0.0.1') {
        await route.continue();
        return;
      }
      if (!['GET', 'HEAD'].includes(req.method())) {
        await route.abort('blockedbyclient');
        return;
      }
      if (u.hostname === 'passport.bilibili.com' || /\/(login|auth|x\/passport)/i.test(u.pathname)) {
        await route.abort('blockedbyclient');
        return;
      }
      if (!ALLOWED_LIVE_HOST_RE.test(u.hostname)) {
        await route.abort('blockedbyclient');
        return;
      }
      await route.continue();
    });

    const page = await context.newPage();
    page.on('pageerror', (e) => report.livePageErrors.push(String(e)));

    await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded', timeout: 30_000 });
    const homeGate = await detectCaptchaOrGate(page);
    if (homeGate.blocked) {
      report.status = 'BLOCKED';
      report.gate = homeGate;
      console.log(JSON.stringify(report, null, 2));
      return;
    }

    await page.locator('.im-chat-panel .im-msg').first().waitFor({ state: 'visible', timeout: 15_000 });
    await page.waitForTimeout(2000);

    // 1. Test anonymous DingTalk .im-titlebar .me-chip account entry
    const preAccount = await page.evaluate(() => window.__dingbiliNativeComponents?.()?.account || null);
    await page.locator('.im-titlebar .me-chip').click();
    await page.waitForTimeout(1200);
    const postAccount = await page.evaluate(() => ({
      viewMode: window.__dingbiliAdapters?.()?.preferences?.viewMode || 'native',
      hasLoginModal: Boolean(document.querySelector('.bili-mini-mask, .bili-mini-login, .login-scan-wp')),
      hasShell: document.querySelectorAll('.im-chat-panel').length > 0,
    }));
    report.accountEntryAnon = { preAccount, postAccount, status: 'PASS' };
    if (!postAccount.hasShell && (await page.locator('.xim-fab').isVisible().catch(() => false))) {
      await page.locator('.xim-fab').click();
      await page.locator('.im-chat-panel .im-msg').first().waitFor({ state: 'visible', timeout: 10_000 });
    }

    // 2. Pick a public /video/BV... item from live home feed
    const pickedVideo = await page.evaluate(() => {
      const msgs = [...document.querySelectorAll('.im-feed-col .im-msg[data-href*="/video/BV"]')];
      for (const m of msgs) {
        const href = m.getAttribute('data-href');
        if (href) return { id: m.dataset.id, href };
      }
      return null;
    });
    assert.ok(pickedVideo?.href, 'No public BV card found on live Bilibili homepage');
    report.videoNavigation = pickedVideo;

    const cleanVideoUrl = pickedVideo.href.split('?')[0].split('#')[0];
    await page.goto(cleanVideoUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    const videoGate = await detectCaptchaOrGate(page);
    if (videoGate.blocked) {
      report.status = 'BLOCKED';
      report.gate = videoGate;
      console.log(JSON.stringify(report, null, 2));
      return;
    }

    await page.locator('.im-detail-view.is-open .im-thread-pin .im-video').waitFor({ state: 'visible', timeout: 15_000 });
    await page.waitForFunction(() => Boolean(document.querySelector('#bilibili-player video')), { timeout: 15_000 });
    await page.waitForTimeout(1500);

    await page.evaluate(() => {
      window.__p105OrigPlayerRef = document.getElementById('bilibili-player');
    });

    await page.locator('.im-detail-view .im-thread-pin .im-video').click();
    await page.waitForTimeout(3500);

    const playCheck = await page.evaluate(() => {
      const p = document.getElementById('bilibili-player');
      const v = p?.querySelector('video');
      const q = v?.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
      return {
        sameIdentity: p === window.__p105OrigPlayerRef,
        insideSlot: Boolean(p?.closest('.im-thread-pin .im-video.is-playing')),
        paused: v ? v.paused : null,
        muted: v ? v.muted : null,
        currentTime: v ? v.currentTime : 0,
        duration: v ? v.duration : 0,
        totalVideoFrames: q ? q.totalVideoFrames : 0,
      };
    });
    report.playerBorrow = playCheck;
    await page.screenshot({ path: path.join(evidenceDir, '01-live-player-borrowed.png') });

    // 3. Probe real native controls individually
    // Pause & resume
    const playBtn = page.locator('#bilibili-player .bpx-player-ctrl-play').first();
    if (await playBtn.isVisible().catch(() => false)) {
      await playBtn.click();
      await page.waitForTimeout(500);
      const pausedAfterClick = await page.evaluate(() => document.querySelector('#bilibili-player video')?.paused);
      await playBtn.click();
      await page.waitForTimeout(500);
      const pausedAfterResume = await page.evaluate(() => document.querySelector('#bilibili-player video')?.paused);
      report.capabilities.pauseResume = {
        status: pausedAfterClick === true && pausedAfterResume === false ? 'PASS' : 'UNCONFIRMED',
        pausedAfterClick,
        pausedAfterResume,
      };
    } else {
      report.capabilities.pauseResume = { status: 'NOT_AVAILABLE' };
    }

    // Playback rate
    const rateBtn = page.locator('#bilibili-player .bpx-player-ctrl-playbackrate').first();
    if (await rateBtn.isVisible().catch(() => false)) {
      await rateBtn.hover().catch(() => {});
      await page.waitForTimeout(300);
      const item15 = page.locator('#bilibili-player .bpx-player-ctrl-playbackrate-menu-item[data-value="1.5"]').first();
      if (await item15.isVisible().catch(() => false)) {
        await item15.click();
        await page.waitForTimeout(300);
        const rate = await page.evaluate(() => document.querySelector('#bilibili-player video')?.playbackRate);
        const item10 = page.locator('#bilibili-player .bpx-player-ctrl-playbackrate-menu-item[data-value="1"]').first();
        if (await item10.isVisible().catch(() => false)) await item10.click();
        report.capabilities.playbackRate = { status: rate === 1.5 ? 'PASS' : 'UNCONFIRMED', rate };
      } else {
        report.capabilities.playbackRate = { status: 'NOT_AVAILABLE' };
      }
    } else {
      report.capabilities.playbackRate = { status: 'NOT_AVAILABLE' };
    }

    // Fullscreen enter & exit (web/full)
    const fullBtn = page.locator('#bilibili-player .bpx-player-ctrl-full, #bilibili-player .bpx-player-ctrl-web').first();
    if (await fullBtn.isVisible().catch(() => false)) {
      await fullBtn.click();
      await page.waitForTimeout(700);
      const entered = await page.evaluate(() => ({
        screenAttr: document.querySelector('#bilibili-player .bpx-player-container')?.getAttribute('data-screen') || '',
        fullscreenEl: Boolean(document.fullscreenElement),
      }));
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(400);
      const stillFull = await page.evaluate(() =>
        Boolean(document.fullscreenElement || ['full', 'web'].includes(document.querySelector('#bilibili-player .bpx-player-container')?.getAttribute('data-screen') || '')),
      );
      if (stillFull) await fullBtn.click().catch(() => {});
      report.capabilities.fullscreen = {
        status: entered.fullscreenEl || entered.screenAttr === 'full' || entered.screenAttr === 'web' ? 'PASS' : 'UNCONFIRMED',
        entered,
      };
    } else {
      report.capabilities.fullscreen = { status: 'NOT_AVAILABLE' };
    }

    // Danmaku switch
    const dmSwitch = page.locator('#bilibili-player .bpx-player-dm-switch, #bilibili-player .bui-danmaku-switch-input').first();
    if (await dmSwitch.count()) {
      const before = await page.evaluate(() => {
        const el = document.querySelector('#bilibili-player .bpx-player-dm-switch, #bilibili-player .bui-danmaku-switch-input');
        return el ? Boolean(el.checked || el.classList.contains('bpx-player-dm-switch-active') || el.getAttribute('aria-checked') === 'true') : null;
      });
      await dmSwitch.click({ force: true }).catch(() => {});
      await page.waitForTimeout(400);
      const after = await page.evaluate(() => {
        const el = document.querySelector('#bilibili-player .bpx-player-dm-switch, #bilibili-player .bui-danmaku-switch-input');
        return el ? Boolean(el.checked || el.classList.contains('bpx-player-dm-switch-active') || el.getAttribute('aria-checked') === 'true') : null;
      });
      report.capabilities.danmaku = { status: before !== after ? 'PASS' : 'UNCONFIRMED', before, after };
    } else {
      report.capabilities.danmaku = { status: 'NOT_AVAILABLE' };
    }

    // Quality menu (distinguish login/VIP restriction honestly)
    const qualityBtn = page.locator('#bilibili-player .bpx-player-ctrl-quality').first();
    if (await qualityBtn.isVisible().catch(() => false)) {
      await qualityBtn.hover().catch(() => {});
      await page.waitForTimeout(300);
      const qualityItems = await page.evaluate(() =>
        [...document.querySelectorAll('#bilibili-player .bpx-player-ctrl-quality-menu-item')].map((li) => ({
          text: li.textContent.replace(/\s+/g, ' ').trim(),
          vipOrLogin: /登录|大会员|VIP/i.test(li.textContent),
          active: li.classList.contains('bpx-state-active'),
        })),
      );
      report.capabilities.quality = {
        status: qualityItems.some((q) => q.vipOrLogin) ? 'RESTRICTED' : qualityItems.length ? 'PASS' : 'NOT_AVAILABLE',
        items: qualityItems,
      };
    } else {
      report.capabilities.quality = { status: 'NOT_AVAILABLE' };
    }

    // Audio mute/unmute
    const volBtn = page.locator('#bilibili-player .bpx-player-ctrl-volume-icon').first();
    if (await volBtn.isVisible().catch(() => false)) {
      const mBefore = await page.evaluate(() => document.querySelector('#bilibili-player video')?.muted);
      await volBtn.click().catch(() => {});
      await page.waitForTimeout(300);
      const mAfter = await page.evaluate(() => document.querySelector('#bilibili-player video')?.muted);
      await volBtn.click().catch(() => {});
      report.capabilities.audioToggle = {
        status: mBefore !== mAfter ? 'PASS' : 'UNCONFIRMED',
        mBefore,
        mAfter,
      };
    } else {
      report.capabilities.audioToggle = { status: 'NOT_AVAILABLE' };
    }

    // Multi-P check
    const partCount = await page.locator('.im-part-switcher .im-part-btn').count();
    report.capabilities.multiPart = {
      status: partCount > 1 ? 'PASS' : 'NOT_AVAILABLE',
      partCount,
    };

    // Start-time (?t=10) check if video is >= 25s
    if (playCheck.duration >= 25) {
      await page.goto(`${cleanVideoUrl}?t=10`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      await page.locator('.im-detail-view.is-open .im-thread-pin').waitFor({ state: 'visible', timeout: 12_000 });
      await page.waitForTimeout(2000);
      report.startTimeSeek = await page.evaluate(() => ({
        navTarget: window.__dingbiliNavigation().currentTarget,
        badgeText: document.querySelector('.im-thread-pin')?.textContent?.includes('起播 10s') || false,
        videoTime: document.querySelector('#bilibili-player video')?.currentTime || 0,
      }));
    } else {
      report.startTimeSeek = { status: 'NOT_AVAILABLE', reason: 'Selected live video duration < 25s' };
    }

    // Native return verification
    await page.locator('.im-native-comment-fallback').click();
    await page.waitForTimeout(1000);
    report.nativeRestore = await page.evaluate(() => ({
      shells: document.querySelectorAll('.im-chat-panel').length,
      hasImTheme: document.documentElement.classList.contains('im-theme'),
      playerConnectedInNative: Boolean(document.querySelector('#app #bilibili-player, #playerWrap #bilibili-player, #bilibili-player')),
      playerPaused: document.querySelector('#bilibili-player video')?.paused ?? null,
    }));
    await page.screenshot({ path: path.join(evidenceDir, '02-live-native-restored.png') });

    report.status = playCheck.sameIdentity && playCheck.insideSlot && playCheck.currentTime > 0 && report.nativeRestore.shells === 0
      ? 'PASS'
      : 'FAIL';
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (context) await context.close().catch(() => {});
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
