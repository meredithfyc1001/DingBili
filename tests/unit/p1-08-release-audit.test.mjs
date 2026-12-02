import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  auditReleaseBundle,
  buildStressFixtureHtml,
  createEnduranceLedger,
} from '../../scripts/lib/p1-08-metrics.mjs';
import { createSessionScope } from '../../src/core/ownership.js';
import { USERSCRIPT_METADATA } from '../../src/userscript/metadata.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

describe('P1-08 metrics ledger & release bundle audit (A08.2 / A08.3)', () => {
  it('rejects no-op conversation switches, incomplete detail cycles, reloads, and post-F1 leaks', () => {
    let fakeNow = 1_000_000;
    const ledger = createEnduranceLedger({
      minDurationMs: 60_000,
      minSwitches: 2,
      minDetailCycles: 2,
      sampleIntervalMs: 30_000,
      detailSampleStep: 1,
      now: () => fakeNow,
    });

    assert.equal(
      ledger.recordSwitch({ fromId: 'fake:0', toId: 'fake:0', contentChanged: true }).counted,
      false,
    );
    assert.equal(
      ledger.recordSwitch({ fromId: 'fake:0', toId: 'fake:1', contentChanged: false }).counted,
      false,
    );
    assert.equal(
      ledger.recordSwitch({ fromId: 'fake:0', toId: 'fake:1', contentChanged: true, activeId: 'fake:2' }).counted,
      false,
    );
    assert.equal(
      ledger.recordSwitch({ fromId: 'fake:0', toId: 'fake:1', contentChanged: true, activeId: 'fake:1' }).counted,
      true,
    );

    // Incomplete detail cycles must never count toward validDetailCycles
    assert.equal(
      ledger.recordDetailCycle({
        videoId: 'BV1p108a0001',
        opened: true,
        borrowedMedia: true,
        commentLoaded: true,
        closed: false,
        releasedToOrigin: false,
        mediaPausedAfterClose: false,
      }).counted,
      false,
    );
    assert.equal(
      ledger.recordDetailCycle({
        videoId: 'BV1p108a0002',
        opened: true,
        borrowedMedia: true,
        commentLoaded: true,
        closed: true,
        releasedToOrigin: true,
        mediaPausedAfterClose: false,
      }).counted,
      false,
    );
    assert.equal(
      ledger.recordDetailCycle({
        videoId: 'BV1p108a0003',
        opened: true,
        borrowedMedia: true,
        commentLoaded: true,
        closed: true,
        releasedToOrigin: true,
        mediaPausedAfterClose: true,
      }).counted,
      true,
    );

    const baseStats = { listeners: 2, observers: 0, timeouts: 0, intervals: 0, rafs: 0 };
    ledger.recordSnapshot('baseline-f1', { shells: 0, listPanels: 0, playingMedia: 0, lifecycleStats: baseStats });
    ledger.recordSnapshot('start', { shells: 1, listPanels: 1, playingMedia: 0, lifecycleStats: { listeners: 9, observers: 2 } });

    fakeNow += 30_000;
    ledger.recordSnapshot('interval-5m', { shells: 1, listPanels: 1, playingMedia: 0, lifecycleStats: { listeners: 9, observers: 2 } });
    fakeNow += 30_000;
    ledger.recordReload('unexpected-location-assign');
    ledger.recordPageError('TypeError: boom');
    ledger.recordSnapshot('detail-10', { shells: 1, listPanels: 1, playingMedia: 0, lifecycleStats: { listeners: 9, observers: 2 } });
    ledger.recordSnapshot('final-f1', {
      shells: 0,
      listPanels: 0,
      playingMedia: 0,
      lifecycleStats: { listeners: 4, observers: 1, timeouts: 0, intervals: 0, rafs: 0 },
    });
    ledger.finish(fakeNow);

    const report = ledger.evaluateStatus();
    assert.equal(report.pass, false);
    assert.equal(report.summary.validSwitches, 1);
    assert.equal(report.summary.rejectedSwitchCount, 3);
    assert.equal(report.summary.validDetailCycles, 1);
    assert.equal(report.summary.rejectedDetailCount, 2);
    assert.ok(report.failures.some((f) => f.includes('unexpected doc reloads')));
    assert.ok(report.failures.some((f) => f.includes('pageerrors detected')));
    assert.ok(report.failures.some((f) => f.includes('post-F1 listeners leak')));
    assert.ok(report.failures.some((f) => f.includes('post-F1 observers leak')));
  });

  it('passes a full synthetic 30-minute run when thresholds, snapshots, and F1 baseline parity hold', () => {
    let fakeNow = 10_000_000;
    const ledger = createEnduranceLedger({ now: () => fakeNow });
    const baseStats = { listeners: 2, observers: 0, timeouts: 0, intervals: 0, rafs: 0 };

    ledger.recordSnapshot('baseline-f1', { shells: 0, listPanels: 0, playingMedia: 0, lifecycleStats: baseStats });
    ledger.recordSnapshot('start', { shells: 1, listPanels: 1, playingMedia: 0, lifecycleStats: { listeners: 12, observers: 2 } });

    for (let i = 1; i <= 105; i += 1) {
      ledger.recordSwitch({
        fromId: `fake:${(i - 1) % 16}`,
        toId: `fake:${i % 16}`,
        contentChanged: true,
        activeId: `fake:${i % 16}`,
      });
    }

    for (let c = 1; c <= 52; c += 1) {
      const bv = `BV1p108a${String(c).padStart(4, '0')}`;
      ledger.beginDetailCycle({ videoId: bv, opened: true, borrowedMedia: true, commentLoaded: true });
      ledger.completeDetailCycle({
        videoId: bv,
        closed: true,
        releasedToOrigin: true,
        mediaPausedAfterClose: true,
      });
      if (c % 10 === 0) {
        ledger.recordSnapshot('detail-10', { shells: 1, listPanels: 1, playingMedia: 0, lifecycleStats: { listeners: 12, observers: 2 } });
      }
    }

    for (let m = 1; m <= 6; m += 1) {
      fakeNow += 300_000;
      ledger.recordSnapshot('interval-5m', { shells: 1, listPanels: 1, playingMedia: 0, lifecycleStats: { listeners: 12, observers: 2 } });
    }

    ledger.recordSnapshot('final-f1', { shells: 0, listPanels: 0, playingMedia: 0, lifecycleStats: baseStats });
    ledger.finish(fakeNow);

    const report = ledger.evaluateStatus();
    assert.equal(report.pass, true, `Unexpected failures: ${report.failures.join('; ')}`);
    assert.equal(report.summary.durationMs, 1_800_000);
    assert.equal(report.summary.validSwitches, 105);
    assert.equal(report.summary.validDetailCycles, 52);
    assert.deepEqual(report.summary.leakDeltas, {
      listeners: 0,
      observers: 0,
      timeouts: 0,
      intervals: 0,
      rafs: 0,
    });
  });

  it('builds self-contained 100-card + 100x10 comment SPA fixture HTML without secrets', () => {
    const html = buildStressFixtureHtml({ cardCount: 100, rootCommentCount: 100, subRepliesPerRoot: 10 });
    assert.ok(html.includes('__p108DocToken'));
    assert.ok(html.includes('__p108Fixture'));
    assert.ok(html.includes('cardCount":100'));
    assert.ok(html.includes('rootCommentCount":100'));
    assert.ok(html.includes('subRepliesPerRoot":10'));
    assert.ok(html.includes('id="bilibili-player"'));
    assert.ok(html.includes('id="comment-origin"'));
    assert.equal(/SESSDATA=|bili_jct=/.test(html), false);
  });

  it('passes auditReleaseBundle on built dist/DingBili.user.js and catches tampered headers or fetch calls', () => {
    const audit = auditReleaseBundle({ rootDir });
    assert.equal(
      audit.pass,
      true,
      `Bundle audit failed: ${audit.checks.filter((c) => !c.pass).map((c) => `${c.id}: ${c.detail}`).join('; ')}`,
    );
    assert.equal(audit.stats.version, USERSCRIPT_METADATA.version);
    assert.ok(audit.stats.bytes > 0);
    assert.equal(audit.stats.sha256.length, 64);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dingbili-audit-neg-'));
    try {
      const distDir = path.join(tmpDir, 'dist');
      fs.mkdirSync(distDir, { recursive: true });
      const orig = fs.readFileSync(path.join(rootDir, 'dist', 'DingBili.user.js'), 'utf8');
      const tampered = orig
        .replace('// ==/UserScript==\n', '// @connect      example.com\n// ==/UserScript==\n')
        + '\nfetch("https://evil.invalid");\n';
      fs.writeFileSync(path.join(distDir, 'DingBili.user.js'), tampered);
      const bad = auditReleaseBundle({ rootDir: tmpDir });
      assert.equal(bad.pass, false);
      assert.equal(bad.checks.find((c) => c.id === 'no-external-directives')?.pass, false);
      assert.equal(bad.checks.find((c) => c.id === 'zero-network-or-eval-apis')?.pass, false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('removes disconnected observers from SessionScope without leaks', () => {
    const scope = createSessionScope();
    let disconnectCount = 0;
    const obsA = { disconnect() { disconnectCount += 1; } };
    const obsB = { disconnect() { disconnectCount += 1; } };
    scope.addObserver(obsA);
    scope.addObserver(obsB);
    assert.equal(scope.stats().observers, 2);

    scope.removeObserver(obsA);
    assert.equal(disconnectCount, 1);
    assert.equal(scope.stats().observers, 1);

    scope.removeObserver(obsB);
    assert.equal(disconnectCount, 2);
    assert.equal(scope.stats().observers, 0);

    scope.dispose();
    assert.equal(disconnectCount, 2);
  });
});
