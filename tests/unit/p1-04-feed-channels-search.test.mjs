import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createPreferenceStore,
  DEFAULT_SKIN_ID,
  LEGACY_KEYS,
  parseSourceSkinFromHash,
  PREFERENCES_KEY,
  resolveAppearanceSelection,
  stripSourceSkinFromHash,
} from '../../src/core/preferences.js';
import { CHANNEL_ENTRIES, CHANNELS, PINNED } from '../../src/sites/bilibili/config.js';
import { createFeedSyncEngine } from '../../src/sites/bilibili/feed-sync.js';
import { extractTweet } from '../../src/sites/bilibili/parsers.js';
import {
  createSearchActionState,
  matchChannelsByKeyword,
  readSearchKeyword,
} from '../../src/sites/bilibili/search-state.js';
import {
  buildSearchUrl,
  isSamePlaybackTarget,
  parseSeasonTarget,
  parseVideoTarget,
  resolveChannelUrl,
  resolveSafeBilibiliUrl,
} from '../../src/sites/bilibili/urls.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  const writes = [];
  const deletes = [];
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      writes.push([k, String(v)]);
      map.set(k, String(v));
    },
    removeItem(k) {
      deletes.push(k);
      map.delete(k);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
    writes,
    deletes,
  };
}

describe('P1-04 Canonical URLs, 21 Channels, and Cross-Origin Search Handoff', () => {
  it('resolves all 21 channels consistently with exact scheme, hostname, pathname, and query', () => {
    assert.equal(CHANNELS.length, 21);
    assert.equal(PINNED.length, 22);

    for (const [key, label, pathname] of CHANNEL_ENTRIES) {
      const ch = CHANNELS.find((c) => c.id === `channel:${key}`);
      assert.ok(ch, `missing channel:${key}`);
      const urlStr = resolveChannelUrl(ch);
      const u = new URL(urlStr);
      assert.equal(u.protocol, 'https:');
      assert.equal(u.hostname, 'www.bilibili.com');
      assert.equal(u.pathname, pathname);
      assert.equal(u.search, '');
      assert.equal(urlStr, resolveChannelUrl(pathname));
      assert.ok(ch.name.includes(label));
    }

    const matchedMusic = matchChannelsByKeyword(CHANNELS, '音乐');
    assert.equal(matchedMusic.length, 1);
    assert.equal(matchedMusic[0].href, 'https://www.bilibili.com/c/music/');
    assert.equal(resolveChannelUrl('https://www.bilibili.comhttps://www.bilibili.com/c/music/'), '');
  });

  it('preserves playback target params (?p=, ?t=, #hash), handles fallback card links, and rejects unsafe targets', () => {
    const t1 = parseVideoTarget('https://www.bilibili.com/video/BV1ab1234567/?p=2&t=23#player-top');
    const t2 = parseVideoTarget('https://www.bilibili.com/video/BV1ab1234567/?p=3&t=88#reply');
    assert.ok(t1 && t2);
    assert.equal(t1.contentId, 'BV1ab1234567');
    assert.equal(t1.part, '2');
    assert.equal(t1.startTime, '23');
    assert.equal(t1.hash, '#player-top');
    assert.equal(t2.part, '3');
    assert.equal(t2.startTime, '88');
    assert.equal(isSamePlaybackTarget(t1.targetUrl, t2.targetUrl), false);
    assert.equal(
      isSamePlaybackTarget(t1.targetUrl, 'https://www.bilibili.com/video/BV1ab1234567/?p=2&t=23#player-top'),
      true,
    );

    assert.equal(parseVideoTarget('http://www.bilibili.com/video/BV1ab1234567/'), null);
    assert.equal(parseVideoTarget('javascript:alert(1)'), null);
    assert.equal(parseVideoTarget('https://evil.example/video/BV1ab1234567/'), null);

    const ep = parseSeasonTarget('https://www.bilibili.com/bangumi/play/ep123?from_spmid=666#top');
    assert.ok(ep);
    assert.equal(ep.contentId, 'ep123');
    assert.equal(ep.targetUrl, 'https://www.bilibili.com/bangumi/play/ep123?from_spmid=666#top');
    assert.equal(resolveSafeBilibiliUrl('https://search.bilibili.com/all?keyword=test'), 'https://search.bilibili.com/all?keyword=test');
    assert.equal(resolveSafeBilibiliUrl('https://www.bilibili.comhttps://www.bilibili.com/c/music/'), '');

    // Card whose h3 anchor is invalid falls back cleanly to another valid video anchor in the card
    const badPrimary = { getAttribute: () => 'javascript:void(0)', href: 'javascript:void(0)', textContent: 'bad' };
    const goodSecondary = {
      getAttribute: () => 'https://www.bilibili.com/video/BV9zy9876543/?p=4&t=99',
      href: 'https://www.bilibili.com/video/BV9zy9876543/?p=4&t=99',
      textContent: '次选标题',
    };
    const article = {
      id: '',
      matches: () => false,
      querySelector(sel) {
        if (sel === 'h3 a[href], a.title[href], .info a[href]') return badPrimary;
        if (sel.includes('h3,')) return { getAttribute: () => '合法标题', textContent: '合法标题' };
        return null;
      },
      querySelectorAll(sel) {
        if (sel === 'a[href]') return [badPrimary, goodSecondary];
        return [];
      },
    };
    const parsed = extractTweet(article, { sourceLabel: '推荐流' });
    assert.ok(parsed);
    assert.equal(parsed.id, 'BV9zy9876543');
    assert.equal(parsed.href, 'https://www.bilibili.com/video/BV9zy9876543/?p=4&t=99');
    assert.equal(parsed.part, '4');
    assert.equal(parsed.startTime, '99');
    assert.equal(parsed.sourceLabel, '推荐流');
  });

  it('encodes special characters losslessly and restricts cross-origin search handoff to allowlisted theme enum', () => {
    const rawKw = '音乐 & 舞蹈 #1 + 100%';
    const searchUrl = buildSearchUrl(rawKw, {
      sourceSkin: 'wecom',
      currentOrigin: 'https://www.bilibili.com',
    });
    const parsed = new URL(searchUrl);
    assert.equal(parsed.origin, 'https://search.bilibili.com');
    assert.equal(readSearchKeyword(parsed.search), rawKw);
    assert.equal(parseSourceSkinFromHash(parsed.hash), 'wecom');
    assert.equal(stripSourceSkinFromHash(parsed.hash), '');

    // Disallows native, invalid values, or arbitrary payload tokens
    assert.equal(parseSourceSkinFromHash('#dingbili_skin=native'), null);
    assert.equal(parseSourceSkinFromHash('#dingbili_skin=<script>'), null);
    assert.equal(stripSourceSkinFromHash('#keep=1&dingbili_skin=wecom&tail=2'), '#keep=1&tail=2');

    // Non-destructive inherited precedence: source -> inherited -> explicit target v1 always wins
    const storage = createMemoryStorage({
      [LEGACY_KEYS.skin]: 'dingtalk',
    });
    // Without explicit target override when storage is clean on search
    const cleanSearchStorage = createMemoryStorage();
    const store = createPreferenceStore({
      storage: cleanSearchStorage,
      origin: 'https://search.bilibili.com',
      sourceSkin: 'wecom',
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(store.getSkin(), 'wecom');
    assert.equal(store.getSnapshot().skinSource, 'source');
    store.persistInheritedSkin('wecom');
    assert.equal(store.getSnapshot().skinExplicit, false);
    assert.equal(store.getSnapshot().skinSource, 'inherited');
    store.setChatId('search');
    assert.equal(JSON.parse(cleanSearchStorage.dump()[PREFERENCES_KEY]).skin, 'wecom');
    assert.equal(JSON.parse(cleanSearchStorage.dump()[PREFERENCES_KEY]).skinExplicit, false);

    // Explicit target choice overrides any later incoming sourceSkin
    const explicitTarget = resolveAppearanceSelection({
      storage: createMemoryStorage({
        [PREFERENCES_KEY]: JSON.stringify({ version: 1, skin: 'feishu', skinExplicit: true }),
      }),
      origin: 'https://search.bilibili.com',
      sourceSkin: 'wecom',
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(explicitTarget.skin, 'feishu');
    assert.equal(explicitTarget.skinSource, 'v1');
    assert.equal(storage.deletes.length, 0);
  });
});

describe('P1-04 Incremental Feed Sync & Search Action State Machines', () => {
  it('syncs deduplication, renames, late metadata, batch refresh, virtual recycling, and zero-work unrelated mutations', () => {
    const makeEl = (id, attrs = {}) => ({
      nodeType: 1,
      id,
      isConnected: true,
      childElementCount: 1,
      dataset: { id, ...attrs },
      matches: (sel) => sel.includes('.bili-video-card'),
      closest: (sel) => (sel.includes('.im-chat-panel') ? null : null),
      querySelectorAll: () => [],
      ...attrs,
    });

    const cards = new Map([
      ['BV1', makeEl('BV1', { title: '标题一', author: '', stats: '' })],
      ['BV2', makeEl('BV2', { title: '标题二', author: '作者二', stats: '100' })],
    ]);

    const doc = {
      querySelectorAll: () => [...cards.values()],
    };

    const engine = createFeedSyncEngine({
      cardSelector: '.bili-video-card',
      extractCard: (el) => ({
        id: el.id,
        href: `https://www.bilibili.com/video/${el.id}/`,
        text: el.title,
        name: el.author || 'UP主',
        time: '刚刚',
        viewCount: el.stats || '',
        video: { hasVideo: true, poster: '' },
      }),
    });

    const initial = engine.runFullScan(doc, { routeKind: 'explore', includeCurrentVideo: false });
    assert.equal(initial.added.length, 2);
    const extractedAfterInit = engine.getMetrics().extractedCardCount;
    assert.equal(extractedAfterInit, 2);

    // Unrelated span mutation causes zero card extractions and zero dirty flags
    const unrelatedSpan = {
      nodeType: 1,
      childElementCount: 0,
      matches: () => false,
      closest: () => null,
      querySelectorAll: () => [],
    };
    const deltaUnrelated = engine.classifyMutations([
      {
        type: 'childList',
        target: { nodeType: 1, closest: () => null },
        addedNodes: [unrelatedSpan],
        removedNodes: [],
      },
    ]);
    assert.deepEqual(deltaUnrelated, {
      hasFeedDirty: false,
      hasHeaderDirty: false,
      hasDetailDirty: false,
      hasSearchDirty: false,
    });
    assert.equal(engine.getMetrics().extractedCardCount, extractedAfterInit);

    // Late author/viewCount & rename on BV1 touches only 1 card
    cards.get('BV1').title = '标题一（已更新）';
    cards.get('BV1').author = '晚到UP主';
    cards.get('BV1').stats = '2.4万';
    const deltaEdit = engine.classifyMutations([
      {
        type: 'characterData',
        target: {
          nodeType: 3,
          parentElement: {
            nodeType: 1,
            closest: (sel) => (sel.includes('.bili-video-card') ? cards.get('BV1') : null),
          },
        },
        addedNodes: [],
        removedNodes: [],
      },
    ]);
    assert.equal(deltaEdit.hasFeedDirty, true);
    const flushedEdit = engine.flushIncremental({ virtualScrollActive: false });
    assert.equal(flushedEdit.updated.length, 1);
    assert.equal(flushedEdit.updated[0].item.text, '标题一（已更新）');
    assert.equal(flushedEdit.updated[0].item.name, '晚到UP主');
    assert.equal(engine.getMetrics().extractedCardCount, extractedAfterInit + 1);

    // Virtual recycling keeps BV1 in history marked 'recycled', and re-attaching transitions back to 'live'
    const bv1 = cards.get('BV1');
    bv1.isConnected = false;
    engine.classifyMutations([
      {
        type: 'childList',
        target: { nodeType: 1, closest: () => null },
        addedNodes: [],
        removedNodes: [bv1],
      },
    ]);
    const recycledFlush = engine.flushIncremental({ virtualScrollActive: true });
    assert.deepEqual(recycledFlush.recycled, ['BV1']);
    assert.deepEqual(recycledFlush.removed, []);

    // Direct removal (non-virtual) removes BV2 cleanly
    const bv2 = cards.get('BV2');
    bv2.isConnected = false;
    engine.classifyMutations([
      {
        type: 'childList',
        target: { nodeType: 1, closest: () => null },
        addedNodes: [],
        removedNodes: [bv2],
      },
    ]);
    const removedFlush = engine.flushIncremental({ virtualScrollActive: false });
    assert.deepEqual(removedFlush.removed, ['BV2']);
    assert.equal(engine.hasId('BV2'), false);
  });

  it('enforces single-flight search action gating, timeout detection, and targeted retry recovery', () => {
    const state = createSearchActionState({ timeoutMs: 5000 });
    assert.equal(state.canStartAction(), true);

    const started = state.startAction({
      kind: 'page',
      direction: 'next',
      beforeSig: 'sig-1',
      beforePage: '1',
      now: 1000,
    });
    assert.ok(started);
    // Duplicate click blocked while in flight
    assert.equal(state.canStartAction(), false);
    assert.equal(state.startAction({ kind: 'page', direction: 'next', now: 1200 }), null);

    // Same signature and same page stays pending, then times out at 6000ms
    assert.equal(state.evaluate({ sig: 'sig-1', page: '1', rowCount: 1, now: 2000 }).state, 'pending');
    const timedOut = state.evaluate({ sig: 'sig-1', page: '1', rowCount: 1, now: 6001 });
    assert.equal(timedOut.state, 'timeout');
    assert.equal(timedOut.pending.timedOut, true);

    // Retry re-arms the exact failed action and confirms once page 2 arrives
    const retry = state.prepareRetry(7000);
    assert.equal(retry.kind, 'page');
    assert.equal(retry.direction, 'next');
    assert.equal(retry.retryCount, 1);

    const done = state.evaluate({ sig: 'sig-2', page: '2', rowCount: 1, now: 7300 });
    assert.equal(done.state, 'confirmed');
    assert.equal(state.canStartAction(), true);
  });
});
