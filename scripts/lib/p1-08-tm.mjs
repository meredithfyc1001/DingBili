import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..', '..');
export const PROFILE_DIR = path.join(ROOT_DIR, '.cache', 'chrome-tampermonkey-profile');
export const EDGE_PROBE_PROFILE_DIR = path.join(ROOT_DIR, '.cache', 'edge-tampermonkey-probe');
export const CACHED_TM_EXT_DIR = path.join(
  PROFILE_DIR,
  'Default',
  'Extensions',
  'dhdgffkkebhmkfjojejmpbldmpobfkfo',
  '5.5.1_0',
);
export const DIST_SCRIPT_PATH = path.join(ROOT_DIR, 'dist', 'DingBili.user.js');
export const UPSTREAM_SCRIPT_PATH = path.join(ROOT_DIR, 'P0-audit', 'upstream', 'bilishu.user.js');

export const ALLOWED_LIVE_HOST_RE =
  /(^|\.)(bilibili\.com|hdslb\.com|biliapi\.net|biliapi\.com|bilivideo\.com)$/i;

export async function startMultiScriptServer(routeBuffers) {
  const routes = new Map(Object.entries(routeBuffers));
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const payload = routes.get(reqUrl.pathname);
    if (payload) {
      res.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Content-Length': String(payload.length),
        'Cache-Control': 'no-store',
      });
      res.end(payload);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return { server, baseUrl };
}

const TAMPERMONKEY_IDS = new Set([
  'dhdgffkkebhmkfjojejmpbldmpobfkfo',
  'gcalenpjmijncebpfijmoaglllgpjagf',
  'iikmkjmpaadaobahmlepeloendndfphd',
]);

export async function waitForTampermonkeyWorker(context, timeoutMs = 15_000) {
  const findTm = async () => {
    const candidates = [...context.serviceWorkers(), ...context.backgroundPages()];
    for (const w of candidates) {
      const m = w.url().match(/^chrome-extension:\/\/([a-z]{32})\//);
      if (m && TAMPERMONKEY_IDS.has(m[1])) return { worker: w, extId: m[1] };
    }
    for (const w of candidates) {
      const m = w.url().match(/^chrome-extension:\/\/([a-z]{32})\//);
      if (!m) continue;
      try {
        const info = await w.evaluate(() => ({
          name: chrome.runtime.getManifest().name,
          shortName: chrome.runtime.getManifest().short_name,
        }));
        if (/tampermonkey|篡改猴/i.test(`${info.name || ''} ${info.shortName || ''}`)) {
          return { worker: w, extId: m[1] };
        }
      } catch {
        // ignore transient startup errors
      }
    }
    return null;
  };

  const immediate = await findTm();
  if (immediate) return immediate;

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 300));
    const found = await findTm();
    if (found) return found;
  }
  return null;
}

export async function readTampermonkeyCapabilities(worker) {
  return worker.evaluate(() => {
    const manifest = chrome.runtime.getManifest();
    return {
      extId: chrome.runtime.id,
      name: manifest.name,
      version: manifest.version,
      manifestVersion: manifest.manifest_version,
      hasUserScriptsApi: typeof chrome.userScripts === 'object' && chrome.userScripts !== null,
    };
  });
}

export async function installOrUpdateViaTampermonkeyUI(
  context,
  installUrl,
  extId,
  { screenshotPath = null } = {},
) {
  const beforePages = new Set(context.pages());
  const triggerPage = await context.newPage();
  let optPage = null;
  let askPage = null;

  const findAskPage = () =>
    context
      .pages()
      .find(
        (p) =>
          !p.isClosed() &&
          (p.url().startsWith(`chrome-extension://${extId}/ask.html`) ||
            (!beforePages.has(p) && p !== triggerPage && p !== optPage && p.url().includes('ask.html'))),
      ) || null;

  try {
    // Allow cold MV3 Tampermonkey service worker to finish registering its .user.js interceptor
    await new Promise((r) => setTimeout(r, 1200));

    for (let attempt = 1; attempt <= 3 && !askPage; attempt += 1) {
      await triggerPage.goto(installUrl, { waitUntil: 'domcontentloaded', timeout: 8_000 }).catch(() => {});
      const pollDeadline = Date.now() + 4_000;
      while (Date.now() < pollDeadline) {
        askPage = findAskPage();
        if (askPage) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      if (!askPage && attempt < 3 && triggerPage.url().startsWith('http://127.0.0.1:')) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }

    if (!askPage) {
      optPage = await context.newPage();
      await optPage.goto(`chrome-extension://${extId}/options.html#nav=utils`, {
        waitUntil: 'domcontentloaded',
      });
      await optPage.waitForTimeout(1200);
      const urlInput = optPage.locator('input[type="text"], input[type="url"]').last();
      if (await urlInput.isVisible().catch(() => false)) {
        await urlInput.fill(installUrl);
        const importBtn = optPage
          .locator('button, input[type="button"]')
          .filter({ hasText: /install|安装|import|导入/i })
          .first();
        if (await importBtn.isVisible().catch(() => false)) {
          await importBtn.click();
          await optPage.waitForTimeout(1800);
        }
      }
      askPage = findAskPage();
    }

    if (!askPage) {
      throw new Error(`Tampermonkey did not open ask.html install/update dialog for ${installUrl}`);
    }

    await askPage.waitForLoadState('domcontentloaded');
    await askPage.waitForTimeout(1200);

    const installDialogText = await askPage.evaluate(() => document.body.innerText || '');
    if (screenshotPath) {
      fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
      await askPage.screenshot({ path: screenshotPath, fullPage: true });
    }

    const btnRe = /^(Install|Reinstall|Update|Overwrite|Downgrade|Confirm|安装|重新安装|更新|覆盖|覆盖安装|降级|确认)$/i;
    const actionBtn = askPage
      .locator('input[type="button"], input[type="submit"], button')
      .filter({ hasText: btnRe })
      .first();
    const hasActionBtn = (await actionBtn.count()) > 0;
    const targetBtn = hasActionBtn
      ? actionBtn
      : askPage
          .getByRole('button', { name: btnRe })
          .first();
    await targetBtn.waitFor({ state: 'visible', timeout: 10_000 });
    const buttonText = (
      (await targetBtn.getAttribute('value').catch(() => '')) ||
      (await targetBtn.innerText().catch(() => '')) ||
      ''
    ).trim();
    await targetBtn.click();
    await new Promise((r) => setTimeout(r, 1800));

    return { installDialogText, actionButton: buttonText };
  } finally {
    if (askPage && !askPage.isClosed()) await askPage.close().catch(() => {});
    if (optPage && !optPage.isClosed()) await optPage.close().catch(() => {});
    if (!triggerPage.isClosed()) await triggerPage.close().catch(() => {});
    for (const p of context.pages()) {
      if (!beforePages.has(p) && !p.isClosed() && p.url().includes('tampermonkey.net/script_installation.php')) {
        await p.close().catch(() => {});
      }
    }
  }
}

export async function openDashboardAndInspect(context, extId, { filterText = 'DingBili' } = {}) {
  const dash = await context.newPage();
  await dash.goto(`chrome-extension://${extId}/options.html#nav=dashboard`, {
    waitUntil: 'domcontentloaded',
  });
  await dash.waitForTimeout(1200);

  const rows = dash.locator('tr.scripttr').filter({ hasText: filterText });
  const scriptRow = rows.first();
  await scriptRow.waitFor({ state: 'visible', timeout: 10_000 });
  const matchingCount = await rows.count();
  const rowText = (await scriptRow.innerText()).replace(/\s+/g, ' ').trim();
  return { dash, scriptRow, matchingCount, rowText };
}

export async function toggleScriptInDashboard(dash, scriptRow, targetEnabled) {
  const enabler = scriptRow.locator('.enabler').first();
  await enabler.waitFor({ state: 'visible', timeout: 10_000 });
  const readEnabled = () =>
    enabler.evaluate(
      (el) => el.classList.contains('enabler_enabled') && !el.classList.contains('enabler_disabled'),
    );

  if ((await readEnabled()) !== targetEnabled) {
    await enabler.click();
    const deadline = Date.now() + 6_000;
    while (Date.now() < deadline) {
      if ((await readEnabled()) === targetEnabled) break;
      await dash.waitForTimeout(200);
    }
    const finalEnabled = await readEnabled();
    assert.equal(
      finalEnabled,
      targetEnabled,
      `Failed to toggle DingBili enabled state to ${targetEnabled} in Tampermonkey dashboard`,
    );
    await dash.waitForTimeout(400);
  }
}

export async function installBilibiliSyntheticRoutes(context, htmlResolver) {
  const handler = async (route) => {
    const req = route.request();
    let u;
    try {
      u = new URL(req.url());
    } catch {
      await route.continue();
      return;
    }
    if (u.hostname === 'www.bilibili.com' || u.hostname === 'search.bilibili.com') {
      if (req.resourceType() === 'document') {
        const body = htmlResolver(u);
        await route.fulfill({
          status: 200,
          contentType: 'text/html; charset=utf-8',
          body,
        });
        return;
      }
      await route.abort('blockedbyclient');
      return;
    }
    await route.continue();
  };
  await context.route('**/*', handler);
  return handler;
}

export async function clearBilibiliSiteStorage(page, urls = ['https://www.bilibili.com/unsupported', 'https://search.bilibili.com/unsupported']) {
  for (const url of urls) {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      try { localStorage.clear(); } catch {}
      try { sessionStorage.clear(); } catch {}
    });
  }
}

export async function detectCaptchaOrGate(page) {
  return page.evaluate(() => {
    const title = String(document.title || '');
    const text = String(document.body?.innerText || '').slice(0, 2000);
    const hasCaptchaEl = Boolean(
      document.querySelector(
        '.geetest_holder, .geetest_widget, .bili-mini-login, .login-panel-popover, iframe[src*="geetest"], iframe[src*="captcha"]',
      ),
    );
    const blockedRe = /(安全验证|人机验证|行为验证|请完成验证|访问过于频繁|请求被拦截|风控)/;
    return {
      hasGate: hasCaptchaEl || blockedRe.test(title) || blockedRe.test(text),
      title,
      url: location.href,
    };
  });
}

export async function collectRuntimeSample(page) {
  return page.evaluate(() => {
    const lc = typeof window.__dingbiliLifecycle === 'function' ? window.__dingbiliLifecycle() : null;
    const p107 = typeof window.__dingbiliP107State === 'function' ? window.__dingbiliP107State() : null;
    const longTasks = Array.isArray(window.__p108LongTasks) ? window.__p108LongTasks : [];
    const maxLongTask = longTasks.reduce((acc, item) => Math.max(acc, Number(item?.duration || 0)), 0);
    const playingMedia = [...document.querySelectorAll('video, audio')].filter(
      (m) => !m.paused && !m.ended,
    ).length;
    const heapUsedBytes =
      typeof performance !== 'undefined' && performance.memory
        ? Number(performance.memory.usedJSHeapSize || 0)
        : 0;
    return {
      url: location.href,
      docToken: window.__p108DocToken || null,
      shells: document.querySelectorAll('.im-chat-panel').length,
      listPanels: document.querySelectorAll('.im-list-panel').length,
      hasImTheme: document.documentElement.classList.contains('im-theme'),
      playingMedia,
      heapUsedBytes,
      longTaskCount: longTasks.length,
      longTaskMaxMs: maxLongTask,
      lifecycleStats: lc?.activeSessionStats || {
        listeners: 0,
        observers: 0,
        timeouts: 0,
        intervals: 0,
        rafs: 0,
        nodes: 0,
        disposed: true,
      },
      lifecycleMode: lc?.mode || null,
      lifecycleGeneration: lc?.generation ?? null,
      p107State: p107,
    };
  });
}
