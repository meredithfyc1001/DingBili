import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  APPROVED_GRANTS,
  APPROVED_MATCHES,
  UPSTREAM_PROVENANCE,
  USERSCRIPT_METADATA,
} from '../../src/userscript/metadata.js';

export const DEFAULT_ENDURANCE_THRESHOLDS = Object.freeze({
  minDurationMs: 1_800_000,
  minSwitches: 100,
  minDetailCycles: 50,
  maxLeakDelta: 0,
  sampleIntervalMs: 300_000,
  detailSampleStep: 10,
});

export function formatDurationMs(ms) {
  const safe = Math.max(0, Math.round(Number(ms) || 0));
  const totalSec = Math.floor(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m${String(secs).padStart(2, '0')}s`;
}

export function sha256HexUpper(bufOrText) {
  return crypto.createHash('sha256').update(bufOrText).digest('hex').toUpperCase();
}

export function parseUserscriptHeaderBlock(source) {
  const normalized = String(source || '').replace(/\r\n/g, '\n');
  const startMarker = '// ==UserScript==\n';
  const endMarker = '\n// ==/UserScript==';
  const hasStart = normalized.startsWith(startMarker);
  const endIdx = normalized.indexOf(endMarker);
  const entries = new Map();
  let headerBlock = '';

  if (hasStart && endIdx > 0) {
    headerBlock = normalized.slice(0, endIdx + endMarker.length);
    for (const line of headerBlock.split('\n')) {
      const m = line.match(/^\/\/\s+@([\w-]+)(?:\s+(.*))?$/);
      if (!m) continue;
      const key = m[1];
      const val = (m[2] ?? '').trim();
      if (!entries.has(key)) entries.set(key, []);
      entries.get(key).push(val);
    }
  }

  return { hasStart, hasEnd: endIdx > 0, headerBlock, entries };
}

/**
 * Create a strict endurance accounting ledger that rejects no-op clicks,
 * incomplete detail cycles, page reloads, pageerrors, and post-F1 leaks.
 */
export function createEnduranceLedger(options = {}) {
  const cfg = {
    ...DEFAULT_ENDURANCE_THRESHOLDS,
    ...options,
  };
  const nowFn = typeof cfg.now === 'function' ? cfg.now : () => Date.now();

  let startedAtMs = Number.isFinite(cfg.startedAtMs) ? cfg.startedAtMs : nowFn();
  let endedAtMs = null;
  let validSwitches = 0;
  let rawSwitchAttempts = 0;
  let validDetailCycles = 0;
  let rawDetailAttempts = 0;
  let reloads = 0;
  const pageErrors = [];
  const rejectedSwitches = [];
  const rejectedDetailCycles = [];
  const snapshots = [];
  const actionCounts = {
    search: { attempted: 0, passed: 0, failed: 0 },
    pagination: { attempted: 0, passed: 0, failed: 0 },
    'local-chat': { attempted: 0, passed: 0, failed: 0 },
    'comment-thread': { attempted: 0, passed: 0, failed: 0 },
    'mid-f1-recover': { attempted: 0, passed: 0, failed: 0 },
  };
  const activeDetailById = new Map();

  function cloneStats(stats = {}) {
    return {
      listeners: Number(stats.listeners || 0),
      observers: Number(stats.observers || 0),
      timeouts: Number(stats.timeouts || 0),
      intervals: Number(stats.intervals || 0),
      rafs: Number(stats.rafs || 0),
      nodes: Number(stats.nodes || 0),
      disposed: Boolean(stats.disposed),
    };
  }

  return {
    thresholds: { ...cfg },

    resetClock(ts = nowFn()) {
      startedAtMs = ts;
      endedAtMs = null;
    },

    finish(ts = nowFn()) {
      endedAtMs = ts;
    },

    recordSwitch({ fromId, toId, contentChanged, activeId = null } = {}) {
      rawSwitchAttempts += 1;
      const from = String(fromId || '').trim();
      const to = String(toId || '').trim();
      const observedActive = activeId == null ? null : String(activeId).trim();

      let rejectReason = '';
      if (!from || !to) rejectReason = 'missing-conversation-id';
      else if (from === to) rejectReason = 'same-conversation-id';
      else if (!contentChanged) rejectReason = 'content-unchanged';
      else if (observedActive !== null && observedActive !== to) rejectReason = 'active-id-mismatch';

      if (rejectReason) {
        rejectedSwitches.push({ fromId: from, toId: to, reason: rejectReason, atMs: nowFn() });
        return { counted: false, reason: rejectReason, validSwitches };
      }

      validSwitches += 1;
      return { counted: true, reason: '', validSwitches };
    },

    beginDetailCycle({ videoId, opened, borrowedMedia, commentLoaded } = {}) {
      const id = String(videoId || '').trim();
      if (!id) return false;
      activeDetailById.set(id, {
        videoId: id,
        opened: Boolean(opened),
        borrowedMedia: Boolean(borrowedMedia),
        commentLoaded: Boolean(commentLoaded),
        startedAtMs: nowFn(),
      });
      return true;
    },

    completeDetailCycle({ videoId, closed, releasedToOrigin, mediaPausedAfterClose } = {}) {
      const id = String(videoId || '').trim();
      const pending = activeDetailById.get(id) || null;
      activeDetailById.delete(id);
      return this.recordDetailCycle({
        videoId: id,
        opened: pending ? pending.opened : false,
        borrowedMedia: pending ? pending.borrowedMedia : false,
        commentLoaded: pending ? pending.commentLoaded : false,
        closed,
        releasedToOrigin,
        mediaPausedAfterClose,
      });
    },

    recordDetailCycle({
      videoId,
      opened,
      borrowedMedia,
      commentLoaded,
      closed,
      releasedToOrigin,
      mediaPausedAfterClose,
    } = {}) {
      rawDetailAttempts += 1;
      const id = String(videoId || '').trim();
      let rejectReason = '';
      if (!id) rejectReason = 'missing-video-id';
      else if (!opened) rejectReason = 'not-opened';
      else if (!borrowedMedia) rejectReason = 'player-not-borrowed';
      else if (!commentLoaded) rejectReason = 'comments-not-loaded';
      else if (!closed) rejectReason = 'not-closed';
      else if (!releasedToOrigin) rejectReason = 'player-not-released';
      else if (!mediaPausedAfterClose) rejectReason = 'media-still-playing';

      if (rejectReason) {
        rejectedDetailCycles.push({ videoId: id, reason: rejectReason, atMs: nowFn() });
        return { counted: false, reason: rejectReason, validDetailCycles };
      }

      validDetailCycles += 1;
      return { counted: true, reason: '', validDetailCycles };
    },

    recordAction(kind, ok, detail = '') {
      if (!actionCounts[kind]) {
        actionCounts[kind] = { attempted: 0, passed: 0, failed: 0 };
      }
      actionCounts[kind].attempted += 1;
      if (ok) actionCounts[kind].passed += 1;
      else actionCounts[kind].failed += 1;
      return { kind, ok: Boolean(ok), detail };
    },

    recordReload(reason = 'unexpected-navigation') {
      reloads += 1;
      return { reloads, reason };
    },

    recordPageError(err) {
      pageErrors.push(String(err || 'unknown-pageerror'));
      return pageErrors.length;
    },

    recordSnapshot(kind, sample = {}) {
      const ts = Number.isFinite(sample.timestampMs) ? sample.timestampMs : nowFn();
      const entry = {
        kind: String(kind || 'manual'),
        label: String(sample.label || kind || 'sample'),
        timestampMs: ts,
        elapsedMs: Math.max(0, ts - startedAtMs),
        validSwitches,
        validDetailCycles,
        shells: Number(sample.shells ?? 0),
        listPanels: Number(sample.listPanels ?? 0),
        playingMedia: Number(sample.playingMedia ?? 0),
        heapUsedBytes: Number(sample.heapUsedBytes ?? 0),
        longTaskCount: Number(sample.longTaskCount ?? 0),
        longTaskMaxMs: Number(sample.longTaskMaxMs ?? 0),
        lifecycleStats: cloneStats(sample.lifecycleStats),
        p107State: sample.p107State || null,
        docTokenMatch: sample.docTokenMatch !== false,
      };
      snapshots.push(entry);
      return entry;
    },

    evaluateStatus({ nowMs = null } = {}) {
      const effectiveEnd = endedAtMs ?? nowMs ?? nowFn();
      const durationMs = Math.max(0, effectiveEnd - startedAtMs);
      const baseline = snapshots.find((s) => s.kind === 'baseline-f1') || null;
      const startSample = snapshots.find((s) => s.kind === 'start') || null;
      const finalF1 = [...snapshots].reverse().find((s) => s.kind === 'final-f1') || null;
      const intervalSamples = snapshots.filter((s) => s.kind === 'interval-5m');
      const detailSamples = snapshots.filter((s) => s.kind === 'detail-10');

      const failures = [];
      if (durationMs < cfg.minDurationMs) {
        failures.push(`durationMs ${durationMs} < minDurationMs ${cfg.minDurationMs}`);
      }
      if (validSwitches < cfg.minSwitches) {
        failures.push(`validSwitches ${validSwitches} < minSwitches ${cfg.minSwitches}`);
      }
      if (validDetailCycles < cfg.minDetailCycles) {
        failures.push(`validDetailCycles ${validDetailCycles} < minDetailCycles ${cfg.minDetailCycles}`);
      }
      if (reloads > 0) {
        failures.push(`unexpected doc reloads: ${reloads}`);
      }
      if (pageErrors.length > 0) {
        failures.push(`pageerrors detected: ${pageErrors.length}`);
      }

      if (!baseline) {
        failures.push('missing baseline-f1 snapshot');
      }
      if (!startSample) {
        failures.push('missing start snapshot');
      }
      if (!finalF1) {
        failures.push('missing final-f1 snapshot');
      }

      const expected5mSamples = Math.floor(durationMs / cfg.sampleIntervalMs);
      if (expected5mSamples > 0 && intervalSamples.length < expected5mSamples) {
        failures.push(`interval-5m snapshots ${intervalSamples.length} < expected ${expected5mSamples}`);
      }
      const expectedDetailSamples = Math.floor(validDetailCycles / cfg.detailSampleStep);
      if (expectedDetailSamples > 0 && detailSamples.length < expectedDetailSamples) {
        failures.push(`detail-10 snapshots ${detailSamples.length} < expected ${expectedDetailSamples}`);
      }

      let leakDeltas = null;
      if (baseline && finalF1) {
        leakDeltas = {};
        if (finalF1.shells !== 0 || finalF1.listPanels !== 0) {
          failures.push(`final-f1 leftover shells=${finalF1.shells} listPanels=${finalF1.listPanels}`);
        }
        if (finalF1.playingMedia !== 0) {
          failures.push(`final-f1 playingMedia=${finalF1.playingMedia} != 0`);
        }
        if (!finalF1.docTokenMatch) {
          failures.push('final-f1 docToken mismatch');
        }
        for (const metric of ['listeners', 'observers', 'timeouts', 'intervals', 'rafs']) {
          const delta = finalF1.lifecycleStats[metric] - baseline.lifecycleStats[metric];
          leakDeltas[metric] = delta;
          if (delta > cfg.maxLeakDelta) {
            failures.push(
              `post-F1 ${metric} leak: final=${finalF1.lifecycleStats[metric]} baseline=${baseline.lifecycleStats[metric]} delta=${delta}`,
            );
          }
        }
      }

      return {
        pass: failures.length === 0,
        failures,
        summary: {
          startedAtMs,
          endedAtMs: effectiveEnd,
          durationMs,
          minDurationMs: cfg.minDurationMs,
          validSwitches,
          rawSwitchAttempts,
          rejectedSwitchCount: rejectedSwitches.length,
          minSwitches: cfg.minSwitches,
          validDetailCycles,
          rawDetailAttempts,
          rejectedDetailCount: rejectedDetailCycles.length,
          minDetailCycles: cfg.minDetailCycles,
          reloads,
          pageErrorCount: pageErrors.length,
          actionCounts: structuredClone(actionCounts),
          leakDeltas,
          snapshotCount: snapshots.length,
          intervalSampleCount: intervalSamples.length,
          detailSampleCount: detailSamples.length,
        },
        baseline,
        finalF1,
        snapshots: [...snapshots],
        rejectedSwitches: [...rejectedSwitches],
        rejectedDetailCycles: [...rejectedDetailCycles],
        pageErrors: [...pageErrors],
      };
    },
  };
}

/**
 * Audit dist/DingBili.user.js for A08.3 static distribution & license requirements.
 */
export function auditReleaseBundle({ rootDir, distRelativePath = 'dist/DingBili.user.js' } = {}) {
  const checks = [];
  const addCheck = (id, pass, detail) => checks.push({ id, pass: Boolean(pass), detail: String(detail || '') });

  const distPath = path.resolve(rootDir, distRelativePath);
  const distDir = path.dirname(distPath);
  const exists = fs.existsSync(distPath);
  addCheck('bundle-exists', exists, exists ? distPath : `Missing ${distPath}`);
  if (!exists) {
    return { pass: false, checks, stats: null };
  }

  const distFiles = fs.readdirSync(distDir);
  addCheck(
    'single-file-dist',
    distFiles.length === 1 && distFiles[0] === 'DingBili.user.js',
    `dist files: ${distFiles.join(', ')}`,
  );

  const buf = fs.readFileSync(distPath);
  const text = buf.toString('utf8');
  const lines = text.split('\n').length;
  const sha256 = sha256HexUpper(buf);

  const parsed = parseUserscriptHeaderBlock(text);
  addCheck('userscript-header-bounds', parsed.hasStart && parsed.hasEnd, 'Starts with ==UserScript== and closes properly');

  const e = parsed.entries;
  const exactArrayMatch = (actual, expected) =>
    Array.isArray(actual) &&
    actual.length === expected.length &&
    actual.every((v, idx) => v === expected[idx]);

  addCheck('header-name', exactArrayMatch(e.get('name'), [USERSCRIPT_METADATA.name]), String(e.get('name')));
  addCheck('header-version', exactArrayMatch(e.get('version'), [USERSCRIPT_METADATA.version]), String(e.get('version')));
  addCheck('header-match', exactArrayMatch(e.get('match'), APPROVED_MATCHES), String(e.get('match')));
  addCheck('header-grant', exactArrayMatch(e.get('grant'), APPROVED_GRANTS), String(e.get('grant')));
  addCheck('header-run-at', exactArrayMatch(e.get('run-at'), ['document-start']), String(e.get('run-at')));
  addCheck('header-noframes', exactArrayMatch(e.get('noframes'), ['']), String(e.get('noframes')));
  addCheck('header-license', exactArrayMatch(e.get('license'), ['MIT']), String(e.get('license')));

  const forbiddenDirectives = ['require', 'resource', 'connect', 'eval'].filter((d) => e.has(d));
  addCheck(
    'no-external-directives',
    forbiddenDirectives.length === 0,
    forbiddenDirectives.length === 0 ? 'none' : `Forbidden directives: ${forbiddenDirectives.join(', ')}`,
  );

  addCheck(
    'license-mit-banner',
    text.includes('The MIT License (MIT)') && text.includes('Permission is hereby granted, free of charge'),
    'MIT banner present',
  );
  addCheck(
    'provenance-commits',
    text.includes(UPSTREAM_PROVENANCE.ancestorCopyright) &&
      text.includes(UPSTREAM_PROVENANCE.ancestorCommit) &&
      text.includes(UPSTREAM_PROVENANCE.directUpstreamCommit) &&
      text.includes('Jack-Cherish/BiliShu'),
    'Ancestor & BiliShu 0.6.1 provenance attributed',
  );

  // Zero unauthorized network APIs or dynamic code execution in the built runtime
  const bodyAfterHeader = parsed.hasEnd ? text.slice(parsed.headerBlock.length) : text;
  const forbiddenCodeMatches = [];
  const runtimeGuards = [
    ['fetch-call', /\bfetch\s*\(/],
    ['xhr-call', /\bXMLHttpRequest\b/],
    ['gm-xhr', /\bGM_xmlhttpRequest\b/],
    ['send-beacon', /\bsendBeacon\s*\(/],
    ['eval-call', /\beval\s*\(/],
    ['new-function', /\bnew\s+Function\s*\(/],
  ];
  for (const [label, re] of runtimeGuards) {
    if (re.test(bodyAfterHeader)) forbiddenCodeMatches.push(label);
  }
  addCheck(
    'zero-network-or-eval-apis',
    forbiddenCodeMatches.length === 0,
    forbiddenCodeMatches.length === 0 ? 'clean' : `Matched: ${forbiddenCodeMatches.join(', ')}`,
  );

  const leakPattern = /(C:\\Users\\|\/Users\/|BEGIN [A-Z ]*PRIVATE KEY|SESSDATA=|bili_jct=)/i;
  addCheck('zero-local-path-or-cookie-leaks', !leakPattern.test(text), 'No local user paths or cookies');

  const provenancePath = path.join(rootDir, 'baseline', 'PROVENANCE.json');
  if (fs.existsSync(provenancePath)) {
    const prov = JSON.parse(fs.readFileSync(provenancePath, 'utf8'));
    addCheck(
      'provenance-json-aligned',
      prov.directUpstream?.commit === UPSTREAM_PROVENANCE.directUpstreamCommit &&
        prov.directUpstream?.sha256 === UPSTREAM_PROVENANCE.directUpstreamSha256 &&
        prov.ancestor?.commit === UPSTREAM_PROVENANCE.ancestorCommit,
      `PROVENANCE.json commit=${prov.directUpstream?.commit}`,
    );
  }

  const upstreamSnapshot = path.join(rootDir, 'P0-audit', 'upstream', 'bilishu.user.js');
  if (fs.existsSync(upstreamSnapshot)) {
    const actualUpstreamSha = sha256HexUpper(fs.readFileSync(upstreamSnapshot));
    addCheck(
      'upstream-snapshot-intact',
      actualUpstreamSha === UPSTREAM_PROVENANCE.directUpstreamSha256,
      actualUpstreamSha,
    );
  }

  const pass = checks.every((c) => c.pass);
  return {
    pass,
    checks,
    stats: {
      version: USERSCRIPT_METADATA.version,
      bytes: buf.length,
      lines,
      sha256,
      matches: [...APPROVED_MATCHES],
      grants: [...APPROVED_GRANTS],
    },
  };
}

/**
 * Generate a self-contained single-document SPA Bilibili fixture with:
 * - 100 unique video cards in feed (switchable channels via pushState, no reload)
 * - Video detail view with #bilibili-player (single-init synthetic WebM video)
 * - Open Shadow DOM <bili-comments> containing 100 root comments x 10 sub-replies + pagination
 */
export function buildStressFixtureHtml({
  cardCount = 100,
  rootCommentCount = 100,
  subRepliesPerRoot = 10,
} = {}) {
  const safeCards = Math.max(10, Number(cardCount) || 100);
  const safeRoots = Math.max(10, Number(rootCommentCount) || 100);
  const safeSubs = Math.max(1, Number(subRepliesPerRoot) || 10);

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta property="og:image" content="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='180'%3E%3Crect width='320' height='180' fill='%230f172a'/%3E%3Ctext x='16' y='96' fill='%2338bdf8' font-size='20'%3EBV1p108a0001%3C/text%3E%3C/svg%3E" />
  <title>哔哩哔哩 (゜-゜)つロ 干杯~-bilibili</title>
  <link rel="icon" id="orig-stress" href="data:,native-p108" />
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; }
    #p108-feed-view { display: grid; grid-template-columns: repeat(4, minmax(180px, 1fr)); gap: 8px; padding: 12px; }
    .bili-video-card { border: 1px solid #ddd; padding: 8px; border-radius: 6px; }
  </style>
</head>
<body>
  <header id="biliMainHeader" class="bili-header">
    <div class="bili-header__bar">
      <a class="header-entry-mini" href="https://www.bilibili.com/">首页</a>
      <button id="native-header-action" type="button">原生按钮</button>
    </div>
    <button type="button" class="header-login-entry login-btn">登录</button>
  </header>
  <main id="app">
    <section id="p108-feed-view" aria-label="P1-08 Stress Feed"></section>
    <section id="p108-video-view" hidden aria-label="P1-08 Stress Video">
      <section id="viewbox_report">
        <h1 class="video-title" title="P108 压测视频 1">P108 压测视频 1</h1>
        <div class="video-info-detail">
          <a class="up-name" href="https://space.bilibili.com/90001">压测UP主1</a>
          <span class="pubdate-text">2026-12-01 12:00:00</span>
          <span class="view-text">1.2万</span>
        </div>
      </section>
      <section id="player-origin">
        <div id="bilibili-player" style="height:188px;background:#111;color:#fff;">
          <video id="native-video" muted loop playsinline preload="auto" width="128" height="72"></video>
        </div>
        <div id="player-sibling">player-sibling</div>
      </section>
      <section id="comment-origin"></section>
    </section>
    <section id="p108-unsupported-view" hidden aria-label="Unsupported Route">
      <h1>Unsupported Native Route</h1>
      <button id="native-unsupported-btn" type="button">Native Unsupported Action</button>
    </section>
  </main>
  <script>
    (function initP108StressFixture() {
      const cfg = ${JSON.stringify({ cardCount: safeCards, rootCommentCount: safeRoots, subRepliesPerRoot: safeSubs })};
      const feedEl = document.getElementById('p108-feed-view');
      const videoEl = document.getElementById('p108-video-view');
      const unsupportedEl = document.getElementById('p108-unsupported-view');
      const playerOriginEl = document.getElementById('player-origin');
      const bilibiliPlayerEl = document.getElementById('bilibili-player');
      const nativeVideoEl = document.getElementById('native-video');
      const commentOriginEl = document.getElementById('comment-origin');
      const titleH1 = document.querySelector('#viewbox_report h1.video-title');
      const upNameEl = document.querySelector('#viewbox_report .up-name');
      const viewTextEl = document.querySelector('#viewbox_report .view-text');
      const ogMetaEl = document.querySelector('meta[property="og:image"]');

      window.__p108DocToken = 'p108-' + Math.random().toString(36).slice(2) + '-' + Date.now();
      window.__p108NativeHeaderClicks = 0;
      window.__p108UnsupportedClicks = 0;
      window.__p108LongTasks = [];

      document.getElementById('native-header-action').addEventListener('click', () => {
        window.__p108NativeHeaderClicks += 1;
      });
      document.getElementById('native-unsupported-btn').addEventListener('click', () => {
        window.__p108UnsupportedClicks += 1;
      });

      if (typeof PerformanceObserver === 'function') {
        try {
          const obs = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (window.__p108LongTasks.length >= 2000) window.__p108LongTasks.shift();
              window.__p108LongTasks.push({
                startTime: Math.round(entry.startTime),
                duration: Math.round(entry.duration),
              });
            }
          });
          obs.observe({ type: 'longtask', buffered: true });
        } catch {}
      }

      function makeBvId(index) {
        return 'BV1p108a' + String(index).padStart(4, '0');
      }

      let mediaInitPromise = null;
      function ensureSyntheticMediaOnce() {
        if (mediaInitPromise) return mediaInitPromise;
        mediaInitPromise = (async () => {
          if (window.__p108MediaUrl) {
            if (!nativeVideoEl.src) {
              nativeVideoEl.src = window.__p108MediaUrl;
              nativeVideoEl.load();
            }
            return true;
          }
          nativeVideoEl.muted = true;
          nativeVideoEl.loop = true;
          const canvas = document.createElement('canvas');
          canvas.width = 96;
          canvas.height = 64;
          const ctx = canvas.getContext('2d');
          let frame = 0;
          const draw = () => {
            ctx.fillStyle = frame % 2 === 0 ? '#0f172a' : '#1e293b';
            ctx.fillRect(0, 0, 96, 64);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect((frame * 6) % 72, 16, 20, 32);
            frame += 1;
          };
          draw();
          if (typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
            return false;
          }
          const interval = setInterval(draw, 45);
          const stream = canvas.captureStream(20);
          const mimeCandidates = ['video/webm;codecs=vp8', 'video/webm'];
          const mime = mimeCandidates.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
          if (mime) {
            const chunks = [];
            const recorder = new MediaRecorder(stream, { mimeType: mime });
            recorder.ondataavailable = (ev) => {
              if (ev.data && ev.data.size > 0) chunks.push(ev.data);
            };
            const stopped = new Promise((resolve) => {
              recorder.onstop = resolve;
            });
            recorder.start(100);
            await new Promise((r) => setTimeout(r, 650));
            recorder.stop();
            await stopped;
            const blob = new Blob(chunks, { type: mime });
            if (blob.size > 0) {
              clearInterval(interval);
              for (const tr of stream.getTracks()) tr.stop();
              canvas.remove();
              window.__p108MediaUrl = URL.createObjectURL(blob);
              nativeVideoEl.src = window.__p108MediaUrl;
              nativeVideoEl.load();
              await new Promise((resolve) => {
                if (nativeVideoEl.readyState >= 1) return resolve();
                const timer = setTimeout(resolve, 2500);
                const onReady = () => {
                  clearTimeout(timer);
                  resolve();
                };
                nativeVideoEl.addEventListener('loadeddata', onReady, { once: true });
                nativeVideoEl.addEventListener('loadedmetadata', onReady, { once: true });
              });
              return true;
            }
          }
          // Fallback live canvas MediaStream if MediaRecorder emits 0 bytes
          window.__p108StreamCleanup = () => {
            clearInterval(interval);
            for (const tr of stream.getTracks()) tr.stop();
            canvas.remove();
          };
          nativeVideoEl.srcObject = stream;
          return true;
        })();
        return mediaInitPromise;
      }

      const CHANNEL_TITLES = new Map([
        ['/', '首页推荐'],
        ['/c/douga/', '动画频道'],
        ['/c/music/', '音乐频道'],
        ['/c/kichiku/', '鬼畜频道'],
        ['/c/dance/', '舞蹈频道'],
        ['/c/game/', '游戏频道'],
        ['/c/knowledge/', '知识频道'],
        ['/c/tech/', '科技频道'],
      ]);

      function renderFeedCards(channelPath = '/', round = 0) {
        const label = CHANNEL_TITLES.get(channelPath) || '推荐频道';
        const cards = [];
        for (let i = 1; i <= cfg.cardCount; i += 1) {
          const offset = round * cfg.cardCount + i;
          const bv = makeBvId(((offset - 1) % 9000) + 1);
          cards.push(
            '<article class="bili-video-card" data-av="av' + (200000 + offset) + '">' +
              '<h3><a href="https://www.bilibili.com/video/' + bv + '/" title="' + label + ' 压测视频 #' + offset + '">' + label + ' 压测视频 #' + offset + '</a></h3>' +
              '<a href="https://space.bilibili.com/' + (60000 + i) + '" class="bili-video-card__author">UP主' + i + ' · ' + label + '</a>' +
              '<span class="bili-video-card__stats--text">' + (offset * 12) + '</span>' +
            '</article>',
          );
        }
        feedEl.innerHTML = cards.join('');
      }

      function buildShadowTextNode(text) {
        const div = document.createElement('div');
        div.id = 'contents';
        div.textContent = text;
        return div;
      }

      function createCommentBox(onPublish) {
        const box = document.createElement('bili-comment-box');
        const bsr = box.attachShadow({ mode: 'open' });
        const body = document.createElement('div');
        body.id = 'body';
        const ta = document.createElement('textarea');
        ta.id = 'editor-textarea';
        ta.placeholder = '发一条友善的评论';
        body.appendChild(ta);
        const footer = document.createElement('div');
        footer.id = 'footer';
        const pub = document.createElement('div');
        pub.id = 'pub';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '发布';
        btn.addEventListener('click', () => onPublish(ta.value, box));
        pub.appendChild(btn);
        footer.appendChild(pub);
        bsr.append(body, footer);
        return box;
      }

      function renderCommentsTree(bvId, cycleNum) {
        commentOriginEl.innerHTML = '';
        const host = document.createElement('bili-comments');
        host.id = 'native-comments';
        host.dataset.videoId = bvId;
        const sr = host.attachShadow({ mode: 'open' });
        const state = { published: [], rootLoadClicks: 0, subLoadClicks: 0 };
        window.__p108CommentState = state;

        const header = document.createElement('bili-comments-header-renderer');
        const hsr = header.attachShadow({ mode: 'open' });
        hsr.appendChild(createCommentBox((val, box) => {
          state.published.push({ target: 'top', text: val });
          box.setAttribute('data-publish-status', 'confirmed');
        }));
        sr.appendChild(header);

        const feed = document.createElement('div');
        feed.id = 'feed';
        const frag = document.createDocumentFragment();

        for (let r = 1; r <= cfg.rootCommentCount; r += 1) {
          const rootRpid = String(cycleNum * 100000 + r);
          const thread = document.createElement('bili-comment-thread-renderer');
          const tsr = thread.attachShadow({ mode: 'open' });

          const commentEl = document.createElement('bili-comment-renderer');
          commentEl.setAttribute('rpid', rootRpid);
          const csr = commentEl.attachShadow({ mode: 'open' });
          const userLink = document.createElement('a');
          userLink.id = 'user-name';
          userLink.href = 'https://space.bilibili.com/' + (70000 + r);
          userLink.textContent = '评论用户_' + cycleNum + '_' + r;
          const body = buildShadowTextNode('视频 ' + bvId + ' 第 ' + r + ' 条主评论（周期 ' + cycleNum + '）');
          const replyBtn = document.createElement('button');
          replyBtn.type = 'button';
          replyBtn.textContent = '回复';
          csr.append(userLink, body, replyBtn);

          const repliesWrap = document.createElement('div');
          repliesWrap.id = 'replies';
          for (let s = 1; s <= cfg.subRepliesPerRoot; s += 1) {
            const subEl = document.createElement('bili-comment-reply-renderer');
            subEl.setAttribute('rpid', rootRpid + '_' + s);
            const ssr = subEl.attachShadow({ mode: 'open' });
            const sUser = document.createElement('a');
            sUser.id = 'user-name';
            sUser.href = 'https://space.bilibili.com/' + (80000 + s);
            sUser.textContent = '子评_' + r + '_' + s;
            const sBody = buildShadowTextNode('回复 #' + r + '.' + s + ' @评论用户_' + cycleNum + '_' + r);
            ssr.append(sUser, sBody);
            repliesWrap.appendChild(subEl);
          }

          tsr.append(commentEl, repliesWrap);
          if (r === 1) {
            const subPag = document.createElement('div');
            subPag.id = 'pagination-body';
            const subBtn = document.createElement('button');
            subBtn.type = 'button';
            subBtn.setAttribute('data-load-more-sub', '1');
            subBtn.textContent = '加载更多';
            subBtn.addEventListener('click', () => {
              state.subLoadClicks += 1;
              const extra = document.createElement('bili-comment-reply-renderer');
              extra.setAttribute('rpid', rootRpid + '_extra_' + state.subLoadClicks);
              const esr = extra.attachShadow({ mode: 'open' });
              const eu = document.createElement('a');
              eu.id = 'user-name';
              eu.href = 'https://space.bilibili.com/89999';
              eu.textContent = '追加子评_' + state.subLoadClicks;
              esr.append(eu, buildShadowTextNode('分页追加子回复 #' + state.subLoadClicks));
              repliesWrap.appendChild(extra);
            });
            subPag.appendChild(subBtn);
            tsr.appendChild(subPag);
          }
          frag.appendChild(thread);
        }

        feed.appendChild(frag);
        sr.appendChild(feed);

        const cont = document.createElement('div');
        cont.id = 'continuations';
        const rootMore = document.createElement('button');
        rootMore.type = 'button';
        rootMore.setAttribute('data-load-more-root', '1');
        rootMore.textContent = '加载更多';
        rootMore.addEventListener('click', () => {
          state.rootLoadClicks += 1;
          const extra = document.createElement('bili-comment-thread-renderer');
          const tsr = extra.attachShadow({ mode: 'open' });
          const ce = document.createElement('bili-comment-renderer');
          ce.setAttribute('rpid', String(cycleNum * 100000 + cfg.rootCommentCount + state.rootLoadClicks));
          const csr = ce.attachShadow({ mode: 'open' });
          const u = document.createElement('a');
          u.id = 'user-name';
          u.href = 'https://space.bilibili.com/79999';
          u.textContent = '分页主评论用户_' + state.rootLoadClicks;
          csr.append(u, buildShadowTextNode('分页追加主评论 #' + state.rootLoadClicks + '（周期 ' + cycleNum + '）'));
          tsr.appendChild(ce);
          feed.appendChild(extra);
        });
        cont.appendChild(rootMore);
        sr.appendChild(cont);
        commentOriginEl.appendChild(host);
      }

      let routeRound = 0;
      let videoCycleCount = 0;
      renderFeedCards('/', 0);

      window.__p108Fixture = {
        config: { ...cfg },
        ensureMediaReady: () => ensureSyntheticMediaOnce(),
        goFeed(channelPath = '/') {
          routeRound += 1;
          const targetPath = channelPath || '/';
          commentOriginEl.innerHTML = '';
          videoEl.hidden = true;
          unsupportedEl.hidden = true;
          renderFeedCards(targetPath, routeRound);
          feedEl.hidden = false;
          document.title = (CHANNEL_TITLES.get(targetPath) || '首页') + '_哔哩哔哩';
          history.pushState({ p108: 'feed', round: routeRound }, '', targetPath);
          document.dispatchEvent(new CustomEvent('bilishu-native-update'));
          return { path: location.pathname, round: routeRound };
        },
        async goVideo(bvId, options = {}) {
          videoCycleCount += 1;
          const safeBv = bvId || makeBvId(videoCycleCount);
          const rootCt = options.fullComments === false ? Math.min(cfg.rootCommentCount, 20) : cfg.rootCommentCount;
          await ensureSyntheticMediaOnce();
          const label = 'P108 压测视频 ' + videoCycleCount + ' (' + safeBv + ')';
          titleH1.title = label;
          titleH1.textContent = label;
          upNameEl.textContent = '压测UP主_' + videoCycleCount;
          upNameEl.href = 'https://space.bilibili.com/' + (90000 + videoCycleCount);
          viewTextEl.textContent = String(1000 + videoCycleCount);
          ogMetaEl.content = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='180'%3E%3Crect width='320' height='180' fill='%230f172a'/%3E%3Ctext x='16' y='96' fill='%2338bdf8' font-size='20'%3E" + encodeURIComponent(safeBv) + "%3C/text%3E%3C/svg%3E";
          document.title = label + '_哔哩哔哩';

          feedEl.hidden = true;
          unsupportedEl.hidden = true;
          videoEl.hidden = false;
          if (rootCt === cfg.rootCommentCount) {
            renderCommentsTree(safeBv, videoCycleCount);
          } else {
            const saved = cfg.rootCommentCount;
            cfg.rootCommentCount = rootCt;
            renderCommentsTree(safeBv, videoCycleCount);
            cfg.rootCommentCount = saved;
          }
          history.pushState({ p108: 'video', bvId: safeBv, cycle: videoCycleCount }, '', '/video/' + safeBv + '/');
          document.dispatchEvent(new CustomEvent('bilishu-native-update'));
          return { bvId: safeBv, cycle: videoCycleCount, rootComments: rootCt, subRepliesPerRoot: cfg.subRepliesPerRoot };
        },
        goUnsupported() {
          commentOriginEl.innerHTML = '';
          feedEl.hidden = true;
          videoEl.hidden = true;
          unsupportedEl.hidden = false;
          document.title = 'Unsupported_哔哩哔哩';
          history.pushState({ p108: 'unsupported' }, '', '/unsupported');
          return { path: location.pathname };
        },
        appendUnrelatedSpan() {
          const span = document.createElement('span');
          span.dataset.p108Unrelated = String(Date.now());
          document.getElementById('app').appendChild(span);
          return true;
        },
      };
    })();
  </script>
</body>
</html>`;
}
