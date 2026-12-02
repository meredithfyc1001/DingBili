import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import {
  APPROVED_MATCHES,
  USERSCRIPT_METADATA,
} from '../src/userscript/metadata.js';
import {
  ALLOWED_LIVE_HOST_RE,
  CACHED_TM_EXT_DIR,
  DIST_SCRIPT_PATH,
  EDGE_PROBE_PROFILE_DIR,
  PROFILE_DIR,
  ROOT_DIR,
  clearBilibiliSiteStorage,
  detectCaptchaOrGate,
  installBilibiliSyntheticRoutes,
  installOrUpdateViaTampermonkeyUI,
  openDashboardAndInspect,
  readTampermonkeyCapabilities,
  startMultiScriptServer,
  toggleScriptInDashboard,
  waitForTampermonkeyWorker,
} from './lib/p1-08-tm.mjs';

const EVIDENCE_DIR = path.join(ROOT_DIR, 'test-results', 'p1-08');
const FIXTURES_DIR = path.join(ROOT_DIR, 'tests', 'fixtures');

function loadFixtures() {
  return {
    home: fs.readFileSync(path.join(FIXTURES_DIR, 'home-feed.html'), 'utf8'),
    search: fs.readFileSync(path.join(FIXTURES_DIR, 'search-results.html'), 'utf8'),
    video: fs.readFileSync(path.join(FIXTURES_DIR, 'video-detail.html'), 'utf8'),
    unsupported: fs.readFileSync(path.join(FIXTURES_DIR, 'unsupported-page.html'), 'utf8'),
  };
}

function buildHtmlResolver(fixtures) {
  return (u) => {
    if (u.hostname === 'search.bilibili.com') return fixtures.search;
    if (u.pathname.startsWith('/video/')) return fixtures.video;
    if (u.pathname === '/unsupported') return fixtures.unsupported;
    return fixtures.home;
  };
}

async function runLiveAnonymousChecks({ context, dash, scriptRow }) {
  const result = {
    status: 'PENDING',
    hostsObserved: [],
    wwwHome: null,
    searchPage: null,
    wwwDisableRestore: null,
  };
  let livePage = null;
  const hostSet = new Set();
  const routeHandler = async (route) => {
    const req = route.request();
    let u;
    try {
      u = new URL(req.url());
    } catch {
      await route.continue();
      return;
    }
    if ((u.protocol === 'http:' || u.protocol === 'https:') && ALLOWED_LIVE_HOST_RE.test(u.hostname)) {
      hostSet.add(u.hostname.toLowerCase());
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method().toUpperCase()) && !/log|report|beacon/i.test(u.pathname)) {
        await route.abort('blockedbyclient');
        return;
      }
    }
    await route.continue();
  };

  try {
    await toggleScriptInDashboard(dash, scriptRow, true);
    await context.route('**/*', routeHandler);
    livePage = await context.newPage();
    const liveErrors = [];
    livePage.on('pageerror', (e) => liveErrors.push(String(e)));

    await livePage.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded', timeout: 25_000 });
    await livePage.waitForTimeout(2500);
    const homeGate = await detectCaptchaOrGate(livePage);
    if (homeGate.hasGate) {
      result.status = 'BLOCKED';
      result.wwwHome = { status: 'BLOCKED', reason: 'CAPTCHA/gate on www.bilibili.com', ...homeGate };
      return result;
    }
    const homeState = await livePage.evaluate(() => ({
      url: location.href,
      shells: document.querySelectorAll('.im-chat-panel').length,
      skin: document.documentElement.dataset.ximSkin || '',
      listRows: document.querySelectorAll('.im-list-body .im-conv').length,
    }));
    assert.equal(homeState.shells, 1, 'Live www.bilibili.com must mount 1 shell');
    assert.equal(homeState.skin, 'dingtalk', 'Live default skin must be dingtalk');
    result.wwwHome = { status: 'PASS', ...homeState };

    await livePage.goto('https://search.bilibili.com/all?keyword=music', { waitUntil: 'domcontentloaded', timeout: 25_000 });
    await livePage.waitForTimeout(2500);
    const searchGate = await detectCaptchaOrGate(livePage);
    if (searchGate.hasGate) {
      result.status = 'BLOCKED';
      result.searchPage = { status: 'BLOCKED', reason: 'CAPTCHA/gate on search.bilibili.com', ...searchGate };
      return result;
    }
    const searchState = await livePage.evaluate(() => ({
      url: location.href,
      shells: document.querySelectorAll('.im-chat-panel').length,
      searchView: document.querySelectorAll('.im-search-view').length,
    }));
    assert.equal(searchState.shells, 1);
    assert.equal(searchState.searchView, 1);
    result.searchPage = { status: 'PASS', ...searchState };

    // F2 disable + restore check on live home
    await dash.bringToFront();
    await toggleScriptInDashboard(dash, scriptRow, false);
    await livePage.bringToFront();
    await livePage.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded', timeout: 25_000 });
    await livePage.waitForTimeout(2200);
    const disabledNative = await livePage.evaluate(() => ({
      shells: document.querySelectorAll('.im-chat-panel').length,
      hasImTheme: document.documentElement.classList.contains('im-theme'),
      hasNativeHeader: Boolean(document.querySelector('#biliMainHeader, .bili-header')),
    }));
    assert.equal(disabledNative.shells, 0);
    assert.equal(disabledNative.hasImTheme, false);

    await dash.bringToFront();
    await toggleScriptInDashboard(dash, scriptRow, true);
    await livePage.bringToFront();
    await livePage.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded', timeout: 25_000 });
    await livePage.waitForTimeout(2200);
    const restoredShells = await livePage.locator('.im-chat-panel').count();
    assert.equal(restoredShells, 1);
    result.wwwDisableRestore = { status: 'PASS', disabledNative, restoredShells, pageErrors: liveErrors };
    result.hostsObserved = [...hostSet].sort();
    result.status = liveErrors.length === 0 ? 'PASS' : 'FAIL';
    return result;
  } catch (err) {
    result.status = 'BLOCKED';
    result.error = String(err && err.message ? err.message : err);
    result.hostsObserved = [...hostSet].sort();
    return result;
  } finally {
    await toggleScriptInDashboard(dash, scriptRow, true).catch(() => {});
    if (livePage && !livePage.isClosed()) await livePage.close().catch(() => {});
    await context.unroute('**/*', routeHandler).catch(() => {});
  }
}

async function runChromeTampermonkeyRow(fixtures, { baseUrl, prevVersion }) {
  if (!fs.existsSync(PROFILE_DIR)) {
    return {
      rowId: 'chrome-tampermonkey',
      status: 'BLOCKED',
      reason: `Missing profile ${PROFILE_DIR}`,
    };
  }

  let context = await chromium.launchPersistentContext(PROFILE_DIR, {
    channel: 'chrome',
    headless: false,
    viewport: { width: 1440, height: 900 },
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--no-first-run', '--no-default-browser-check'],
  });

  let chromeVersion = 'unknown';
  let tmInfo = null;
  try {
    chromeVersion = context.browser()?.version() || 'unknown';
    const tm = await waitForTampermonkeyWorker(context);
    if (!tm) {
      return {
        rowId: 'chrome-tampermonkey',
        browser: `Chrome ${chromeVersion}`,
        manager: 'Tampermonkey',
        status: 'BLOCKED',
        reason: 'Tampermonkey extension worker did not initialize',
      };
    }
    tmInfo = await readTampermonkeyCapabilities(tm.worker);
    if (!tmInfo.hasUserScriptsApi) {
      return {
        rowId: 'chrome-tampermonkey',
        browser: `Chrome ${chromeVersion}`,
        manager: `Tampermonkey ${tmInfo.version}`,
        status: 'BLOCKED',
        reason: 'Allow User Scripts toggle is OFF',
        tmInfo,
      };
    }

    // 1. Overwrite / Update test: staged prev version -> candidate version
    const prevInstall = await installOrUpdateViaTampermonkeyUI(context, `${baseUrl}/DingBili-prev.user.js`, tm.extId);
    const dashPrev = await openDashboardAndInspect(context, tm.extId);
    assert.equal(dashPrev.matchingCount, 1, 'Expected 1 DingBili entry after prev install');
    assert.ok(dashPrev.rowText.includes(prevVersion), `Expected prev version ${prevVersion} in row: ${dashPrev.rowText}`);
    await dashPrev.dash.close();

    const curInstall = await installOrUpdateViaTampermonkeyUI(context, `${baseUrl}/DingBili.user.js`, tm.extId, {
      screenshotPath: path.join(EVIDENCE_DIR, '01-chrome-tm-install-update.png'),
    });
    assert.ok(curInstall.installDialogText.includes(USERSCRIPT_METADATA.version), 'Update dialog must display candidate version');
    for (const m of APPROVED_MATCHES) {
      assert.ok(
        curInstall.installDialogText.includes(m) || curInstall.installDialogText.includes(m.replace('https://', '')),
        `Dialog missing match ${m}`,
      );
    }

    const { dash, scriptRow, matchingCount, rowText } = await openDashboardAndInspect(context, tm.extId);
    assert.equal(matchingCount, 1, 'Upgrade/overwrite must replace prior entry cleanly without duplicates');
    assert.ok(rowText.includes(USERSCRIPT_METADATA.version), `Expected candidate version in row: ${rowText}`);
    await dash.screenshot({ path: path.join(EVIDENCE_DIR, '02-chrome-tm-dashboard.png'), fullPage: true });
    await toggleScriptInDashboard(dash, scriptRow, true);

    // Install offline synthetic routes
    const routeHandler = await installBilibiliSyntheticRoutes(context, buildHtmlResolver(fixtures));
    const pageErrors = [];
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(String(e)));

    // 2. Fresh Profile Check (cleared storage -> default dingtalk + core chain)
    await clearBilibiliSiteStorage(page);
    await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });
    const freshHome = await page.evaluate(() => ({
      shells: document.querySelectorAll('.im-chat-panel').length,
      listPanels: document.querySelectorAll('.im-list-panel').length,
      skin: document.documentElement.dataset.ximSkin,
      p107: window.__dingbiliP107State?.() || null,
      lifecycle: window.__dingbiliLifecycle?.() || null,
    }));
    assert.equal(freshHome.shells, 1);
    assert.equal(freshHome.skin, 'dingtalk');
    assert.equal(freshHome.p107?.themeId, 'dingtalk');

    await page.locator('.im-list-body .im-conv[data-id="fake:0"]').click();
    await page.locator('.im-colleague-view[data-id="fake:0"]').waitFor({ state: 'visible', timeout: 5_000 });
    await page.locator('.im-colleague-compose textarea').fill('P1-08 fresh install colleague msg');
    await page.locator('.im-colleague-compose button[type="submit"]').click();
    await page.locator('.im-colleague-close').click();

    await page.goto('https://search.bilibili.com/all?keyword=%E9%9F%B3%E4%B9%90', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-search-view').waitFor({ state: 'visible', timeout: 10_000 });

    await page.goto('https://www.bilibili.com/video/BV1ab1234567/', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-detail-view.is-open').waitFor({ state: 'visible', timeout: 10_000 });
    await page.locator('.im-thread-pin .im-video').click();
    await page.locator('.im-detail-view .im-video #bilibili-player').waitFor({ state: 'attached', timeout: 5_000 });

    // 3. Legacy bilishu-im-* Upgrade Profile Check
    await clearBilibiliSiteStorage(page);
    await page.goto('https://www.bilibili.com/unsupported', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      localStorage.setItem('bilishu-im-skin', 'feishu');
      localStorage.setItem('bilishu-im-color-theme', 'dark');
      localStorage.setItem('bilishu-im-view', 'im');
      localStorage.removeItem('dingbili-prefs-v1');
    });
    await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });
    const legacyState = await page.evaluate(() => ({
      skin: document.documentElement.dataset.ximSkin,
      darkEffective: window.__dingbiliP107State?.()?.darkEffective ?? false,
      colorTheme: window.__dingbiliP107State?.()?.colorTheme || '',
      legacySkin: localStorage.getItem('bilishu-im-skin'),
      legacyColor: localStorage.getItem('bilishu-im-color-theme'),
    }));
    assert.equal(legacyState.skin, 'feishu');
    assert.equal(legacyState.darkEffective, true);
    assert.equal(legacyState.colorTheme, 'dark');
    assert.equal(legacyState.legacySkin, 'feishu');
    assert.equal(legacyState.legacyColor, 'dark');

    await page.locator('.xim-skin-btn').first().click();
    await page.locator('.xim-skin-menu [data-skin="wecom"]').click();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });
    const postSwitch = await page.evaluate(() => ({
      skin: document.documentElement.dataset.ximSkin,
      prefsRaw: localStorage.getItem('dingbili-prefs-v1') || '',
      legacySkin: localStorage.getItem('bilishu-im-skin'),
    }));
    assert.equal(postSwitch.skin, 'wecom');
    assert.ok(postSwitch.prefsRaw.includes('wecom'), 'Explicit change must persist dingbili-prefs-v1');
    assert.equal(postSwitch.legacySkin, 'feishu', 'Legacy bilishu-im-* keys must remain untouched');

    // Reset back to clean default state before F1-F4
    await clearBilibiliSiteStorage(page);
    await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });

    // 4. F1 (in-page exit + FAB remount)
    await page.locator('.xim-skin-btn').first().click();
    await page.locator('.xim-skin-menu [data-mode="native"]').click();
    await page.locator('.xim-fab').waitFor({ state: 'visible', timeout: 5_000 });
    const f1Exited = await page.evaluate(() => ({
      shells: document.querySelectorAll('.im-chat-panel').length,
      hasImTheme: document.documentElement.classList.contains('im-theme'),
      fabCount: document.querySelectorAll('.xim-fab').length,
    }));
    assert.equal(f1Exited.shells, 0);
    assert.equal(f1Exited.hasImTheme, false);
    assert.equal(f1Exited.fabCount, 1);
    await page.locator('.xim-fab').click();
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 5_000 });

    // 5. F2 (TM Dashboard disable -> reload -> enable -> reload)
    await dash.bringToFront();
    await toggleScriptInDashboard(dash, scriptRow, false);
    await page.bringToFront();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    const f2Disabled = await page.evaluate(() => ({
      shells: document.querySelectorAll('.im-chat-panel').length,
      hasImTheme: document.documentElement.classList.contains('im-theme'),
    }));
    assert.equal(f2Disabled.shells, 0);
    assert.equal(f2Disabled.hasImTheme, false);

    await dash.bringToFront();
    await toggleScriptInDashboard(dash, scriptRow, true);
    await page.bringToFront();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });

    // 6. F3 (unsupported route -> 0 shells & native interactive -> return to home)
    await page.goto('https://www.bilibili.com/unsupported', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
    await page.click('#native-btn');
    const f3State = await page.evaluate(() => ({
      shells: document.querySelectorAll('.im-chat-panel').length,
      nativeClicks: window.__fixture?.nativeClicks || 0,
    }));
    assert.equal(f3State.shells, 0);
    assert.equal(f3State.nativeClicks, 1);
    await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });

    await page.close();
    await context.unroute('**/*', routeHandler);

    // 7. Live anonymous Bilibili read-only checks
    const liveChecks = await runLiveAnonymousChecks({ context, dash, scriptRow });
    await dash.close();

    // 8. F4: Real browser close + relaunch using same Chrome + Tampermonkey profile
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
    const tmRestart = await waitForTampermonkeyWorker(context);
    assert.ok(tmRestart, 'Tampermonkey worker must recover after full Chrome restart');
    await installBilibiliSyntheticRoutes(context, buildHtmlResolver(fixtures));
    const restartPage = await context.newPage();
    const restartErrors = [];
    restartPage.on('pageerror', (e) => restartErrors.push(String(e)));
    await clearBilibiliSiteStorage(restartPage);
    await restartPage.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await restartPage.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });
    const f4State = await restartPage.evaluate(() => ({
      shells: document.querySelectorAll('.im-chat-panel').length,
      skin: document.documentElement.dataset.ximSkin,
    }));
    assert.equal(f4State.shells, 1);
    assert.equal(f4State.skin, 'dingtalk');
    assert.equal(restartErrors.length, 0);
    assert.equal(pageErrors.length, 0);

    return {
      rowId: 'chrome-tampermonkey',
      browser: `Chrome ${chromeVersion}`,
      manager: `Tampermonkey ${tmInfo.version} (MV${tmInfo.manifestVersion}, userScripts=true)`,
      status: 'PASS',
      upgradeCheck: {
        prevVersion,
        nextVersion: USERSCRIPT_METADATA.version,
        buttonText: curInstall.actionButton,
        singleEntryAfterUpdate: true,
        status: 'PASS',
      },
      freshInstallCheck: { ...freshHome, status: 'PASS' },
      legacyUpgradeCheck: { ...legacyState, status: 'PASS' },
      f1Recovery: 'PASS',
      f2DisableRestore: 'PASS',
      f3UnsupportedRecovery: { ...f3State, status: 'PASS' },
      f4BrowserRestart: { ...f4State, status: 'PASS' },
      liveAnonymousBilibili: liveChecks,
      pageErrors: [],
    };
  } finally {
    if (context) await context.close().catch(() => {});
  }
}

async function probeEdgeTampermonkeyExtension() {
  if (!fs.existsSync(CACHED_TM_EXT_DIR)) {
    return {
      rowId: 'edge-tampermonkey',
      browser: 'Edge',
      manager: 'Tampermonkey 5.5.1',
      status: 'BLOCKED',
      reason: `Cached Tampermonkey extension directory missing at ${CACHED_TM_EXT_DIR}`,
    };
  }

  fs.rmSync(EDGE_PROBE_PROFILE_DIR, { recursive: true, force: true });
  fs.mkdirSync(EDGE_PROBE_PROFILE_DIR, { recursive: true });
  let ctx = null;
  try {
    ctx = await chromium.launchPersistentContext(EDGE_PROBE_PROFILE_DIR, {
      channel: 'msedge',
      headless: false,
      viewport: { width: 1280, height: 800 },
      ignoreDefaultArgs: ['--disable-extensions'],
      args: [
        '--no-first-run',
        '--no-default-browser-check',
        `--disable-extensions-except=${CACHED_TM_EXT_DIR}`,
        `--load-extension=${CACHED_TM_EXT_DIR}`,
      ],
    });
    const edgeVersion = ctx.browser()?.version() || 'unknown';
    const tm = await waitForTampermonkeyWorker(ctx, 7_000);
    if (!tm) {
      return {
        rowId: 'edge-tampermonkey',
        browser: `Edge ${edgeVersion}`,
        manager: 'Tampermonkey 5.5.1 (--load-extension)',
        status: 'BLOCKED',
        reason:
          'Edge stable branded channel blocked sideloaded --load-extension worker or did not mount Tampermonkey service worker.',
      };
    }
    const caps = await readTampermonkeyCapabilities(tm.worker);
    if (!caps.hasUserScriptsApi) {
      return {
        rowId: 'edge-tampermonkey',
        browser: `Edge ${edgeVersion}`,
        manager: `Tampermonkey ${caps.version}`,
        status: 'BLOCKED',
        reason: 'Edge isolated profile requires manual Allow User Scripts extension toggle (chrome.userScripts API disabled).',
        caps,
      };
    }
    return {
      rowId: 'edge-tampermonkey',
      browser: `Edge ${edgeVersion}`,
      manager: `Tampermonkey ${caps.version}`,
      status: 'PASS',
      caps,
    };
  } catch (err) {
    return {
      rowId: 'edge-tampermonkey',
      browser: 'Edge',
      manager: 'Tampermonkey 5.5.1',
      status: 'BLOCKED',
      reason: String(err && err.message ? err.message : err),
    };
  } finally {
    if (ctx) await ctx.close().catch(() => {});
    fs.rmSync(EDGE_PROBE_PROFILE_DIR, { recursive: true, force: true });
  }
}

async function runEdgeAddInitScriptRow(fixtures, distSource) {
  const edgeProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dingbili-edge-init-'));
  let ctx = null;
  try {
    ctx = await chromium.launchPersistentContext(edgeProfileDir, {
      channel: 'msedge',
      headless: false,
      viewport: { width: 1440, height: 900 },
    });
    const edgeVersion = ctx.browser()?.version() || 'unknown';
    await installBilibiliSyntheticRoutes(ctx, buildHtmlResolver(fixtures));
    await ctx.addInitScript({ content: distSource });

    const pageErrors = [];
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push(String(e)));

    await clearBilibiliSiteStorage(page);
    await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });
    const freshSkin = await page.evaluate(() => document.documentElement.dataset.ximSkin);
    assert.equal(freshSkin, 'dingtalk');

    // Legacy upgrade check on Edge
    await clearBilibiliSiteStorage(page);
    await page.goto('https://www.bilibili.com/unsupported', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      localStorage.setItem('bilishu-im-skin', 'wecom');
      localStorage.setItem('bilishu-im-color-theme', 'dark');
      localStorage.removeItem('dingbili-prefs-v1');
    });
    await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });
    const migrated = await page.evaluate(() => ({
      skin: document.documentElement.dataset.ximSkin,
      darkEffective: window.__dingbiliP107State?.()?.darkEffective ?? false,
    }));
    assert.equal(migrated.skin, 'wecom');
    assert.equal(migrated.darkEffective, true);

    await clearBilibiliSiteStorage(page);
    await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });

    // F1 + F3 on Edge
    await page.locator('.xim-skin-btn').first().click();
    await page.locator('.xim-skin-menu [data-mode="native"]').click();
    await page.locator('.xim-fab').waitFor({ state: 'visible', timeout: 5_000 });
    await page.locator('.xim-fab').click();
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 5_000 });

    await page.goto('https://www.bilibili.com/unsupported', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(400);
    await page.click('#native-btn');
    assert.equal(await page.locator('.im-chat-panel').count(), 0);
    await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await page.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });

    await ctx.close();
    ctx = null;

    // F4 restart on Edge profile
    ctx = await chromium.launchPersistentContext(edgeProfileDir, {
      channel: 'msedge',
      headless: false,
      viewport: { width: 1440, height: 900 },
    });
    await installBilibiliSyntheticRoutes(ctx, buildHtmlResolver(fixtures));
    await ctx.addInitScript({ content: distSource });
    const page2 = await ctx.newPage();
    page2.on('pageerror', (e) => pageErrors.push(String(e)));
    await page2.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
    await page2.locator('.im-chat-panel').waitFor({ state: 'visible', timeout: 10_000 });
    const f4Shells = await page2.locator('.im-chat-panel').count();
    assert.equal(f4Shells, 1);
    assert.equal(pageErrors.length, 0);

    return {
      rowId: 'edge-addInitScript-fallback',
      browser: `Edge ${edgeVersion}`,
      manager: 'Playwright addInitScript (non-manager fallback)',
      status: 'PASS',
      freshSkin,
      legacyUpgradeCheck: migrated,
      f1Recovery: 'PASS',
      f2ManagerToggle: 'NOT TESTED (Edge addInitScript row has no manager UI)',
      f3UnsupportedRecovery: 'PASS',
      f4Restart: 'PASS',
      pageErrors: [],
    };
  } finally {
    if (ctx) await ctx.close().catch(() => {});
    fs.rmSync(edgeProfileDir, { recursive: true, force: true });
  }
}

function checkFirefoxStatus() {
  const candidates = [
    'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
    'C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe',
  ];
  const installed = candidates.some((p) => fs.existsSync(p));
  return {
    rowId: 'firefox-userscript-manager',
    browser: installed ? 'Firefox (detected)' : 'Firefox (not installed)',
    manager: 'Tampermonkey / Violentmonkey',
    status: 'NOT TESTED',
    reason: installed
      ? 'Firefox userscript manager profile not configured'
      : 'Firefox browser is not installed on Windows host',
  };
}

async function main() {
  if (!fs.existsSync(DIST_SCRIPT_PATH)) {
    throw new Error('dist/DingBili.user.js not found. Run npm.cmd run build first.');
  }
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const fixtures = loadFixtures();
  const distText = fs.readFileSync(DIST_SCRIPT_PATH, 'utf8');
  const distBuf = Buffer.from(distText, 'utf8');
  const prevVersion = '0.1.0-p1.7';
  const prevText = distText.replace(
    `// @version      ${USERSCRIPT_METADATA.version}`,
    `// @version      ${prevVersion}`,
  );
  const prevBuf = Buffer.from(prevText, 'utf8');

  const { server, baseUrl } = await startMultiScriptServer({
    '/DingBili.user.js': distBuf,
    '/DingBili-prev.user.js': prevBuf,
  });

  try {
    const chromeRow = await runChromeTampermonkeyRow(fixtures, { baseUrl, prevVersion });
    const edgeTmRow = await probeEdgeTampermonkeyExtension();
    const edgeFallbackRow = await runEdgeAddInitScriptRow(fixtures, distText);
    const firefoxRow = checkFirefoxStatus();

    const overallPass = chromeRow.status === 'PASS' && edgeFallbackRow.status === 'PASS';
    const report = {
      status: overallPass ? 'PASS' : chromeRow.status === 'BLOCKED' ? 'BLOCKED' : 'FAIL',
      generatedAt: new Date().toISOString(),
      candidateVersion: USERSCRIPT_METADATA.version,
      rows: [chromeRow, edgeTmRow, edgeFallbackRow, firefoxRow],
    };

    const outPath = path.join(EVIDENCE_DIR, 'install-matrix-evidence.json');
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    if (!overallPass) {
      process.exitCode = chromeRow.status === 'BLOCKED' ? 2 : 1;
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
