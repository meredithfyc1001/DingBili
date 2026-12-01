import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildVirtualChatKey,
  createVirtualChatStore,
  isValidVirtualChatId,
  LOCAL_MESSAGE_ROLE,
  LOCAL_MESSAGE_SOURCE,
  MAX_LOCAL_MESSAGES,
  MAX_LOCAL_TEXT_UNITS,
  normalizeLocalMessageText,
  parseVirtualChatKey,
  STORAGE_STATUS_MEMORY_ONLY,
  STORAGE_STATUS_PERSISTED,
  subscribeStorageSync,
  VIRTUAL_CHAT_KEY_PREFIX,
  VIRTUAL_CHAT_SCHEMA_VERSION,
} from '../../src/core/virtual-chat-store.js';
import { COLLEAGUES } from '../../src/sites/bilibili/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

function hasLoneSurrogate(str) {
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = str.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function createFakeWindow(origin = 'https://www.bilibili.com') {
  const listeners = new Map();
  return {
    location: { origin, href: `${origin}/` },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(event) {
      const set = listeners.get(event.type);
      if (!set) return;
      for (const fn of Array.from(set)) {
        fn(event);
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    },
  };
}

function createMemoryStorage(
  initial = {},
  {
    throwOnRead = false,
    throwOnWrite = false,
    readError = null,
    writeError = null,
    peers = [],
  } = {},
) {
  const map = new Map(Object.entries(initial));
  const writes = [];
  const reads = [];
  const deletes = [];
  let failRead = throwOnRead;
  let failWrite = throwOnWrite;
  let customReadErr = readError;
  let customWriteErr = writeError;

  const emitPeerStorageEvent = (sourceWin, key, oldValue, newValue) => {
    for (const peerWin of peers) {
      if (peerWin === sourceWin) continue;
      peerWin.dispatchEvent({
        type: 'storage',
        key,
        oldValue,
        newValue,
        storageArea: api,
      });
    }
  };

  const api = {
    get length() {
      if (failRead) {
        throw customReadErr || Object.assign(new Error('SecurityError: storage denied'), { name: 'SecurityError' });
      }
      return map.size;
    },
    key(index) {
      if (failRead) {
        throw customReadErr || Object.assign(new Error('SecurityError: storage denied'), { name: 'SecurityError' });
      }
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k) {
      reads.push(k);
      if (failRead) {
        throw customReadErr || Object.assign(new Error('SecurityError: storage denied'), { name: 'SecurityError' });
      }
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v, sourceWin = null) {
      if (failWrite) {
        throw customWriteErr || Object.assign(new Error('QuotaExceededError: storage full'), { name: 'QuotaExceededError', code: 22 });
      }
      const prev = map.has(k) ? map.get(k) : null;
      const next = String(v);
      writes.push([k, next]);
      map.set(k, next);
      emitPeerStorageEvent(sourceWin, k, prev, next);
    },
    removeItem(k, sourceWin = null) {
      if (failWrite) {
        throw customWriteErr || Object.assign(new Error('QuotaExceededError: storage full'), { name: 'QuotaExceededError', code: 22 });
      }
      const prev = map.has(k) ? map.get(k) : null;
      deletes.push(k);
      map.delete(k);
      emitPeerStorageEvent(sourceWin, k, prev, null);
    },
    clear(sourceWin = null) {
      map.clear();
      emitPeerStorageEvent(sourceWin, null, null, null);
    },
    setFailureMode({ read = failRead, write = failWrite, readErr = customReadErr, writeErr = customWriteErr } = {}) {
      failRead = read;
      failWrite = write;
      customReadErr = readErr;
      customWriteErr = writeErr;
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
    reads,
    writes,
    deletes,
  };

  return api;
}

describe('P1-06 Virtual Colleague Chat Store — Constants, Schema & Boundary Guards', () => {
  it('exports required constants and validates/parses versioned per-conversation keys', () => {
    assert.equal(VIRTUAL_CHAT_SCHEMA_VERSION, 1);
    assert.equal(VIRTUAL_CHAT_KEY_PREFIX, 'dingbili-vchat-v1');
    assert.equal(MAX_LOCAL_MESSAGES, 100);
    assert.equal(MAX_LOCAL_TEXT_UNITS, 5000);
    assert.equal(LOCAL_MESSAGE_ROLE, 'self');
    assert.equal(LOCAL_MESSAGE_SOURCE, 'local-simulated');
    assert.equal(STORAGE_STATUS_PERSISTED, 'persisted');
    assert.equal(STORAGE_STATUS_MEMORY_ONLY, 'memory-only');

    assert.equal(COLLEAGUES.length, 16);
    for (let i = 0; i < 16; i += 1) {
      const chatId = `fake:${i}`;
      assert.equal(isValidVirtualChatId(chatId), true);
      const key = buildVirtualChatKey({ siteId: 'bilibili', chatId });
      assert.equal(key, `dingbili-vchat-v1:bilibili:${chatId}`);
      assert.deepEqual(parseVirtualChatKey(key), {
        prefix: 'dingbili-vchat-v1',
        siteId: 'bilibili',
        chatId,
      });
    }

    // Rejects non-virtual / real site conversation or video IDs
    for (const badId of ['', '   ', 'home', 'explore', 'channel:music', 'BV1ab1234567', 'av12345', 'fake: 0', ' fake:0', null, 123]) {
      assert.equal(isValidVirtualChatId(badId), false, `Expected invalid chatId: ${String(badId)}`);
      assert.equal(buildVirtualChatKey({ siteId: 'bilibili', chatId: badId }), '');
    }

    assert.equal(parseVirtualChatKey('dingbili-prefs-v1'), null);
    assert.equal(parseVirtualChatKey('dingbili-vchat-v1:bilibili:channel:music'), null);
    assert.equal(parseVirtualChatKey('dingbili-vchat-v1:bilibili:'), null);
  });

  it('maintains strict architectural boundaries (no network calls, no Bilibili DOM selectors, no site/theme imports)', () => {
    const srcPath = path.join(rootDir, 'src', 'core', 'virtual-chat-store.js');
    const src = fs.readFileSync(srcPath, 'utf8');

    const forbidden = [
      /\bfetch\s*\(/,
      /\bXMLHttpRequest\b/,
      /\bGM_xmlhttpRequest\b/,
      /bili-comments/i,
      /bili-video-card/i,
      /#bilibili-player/i,
      /\.reply-item\b/,
      /from\s+['"][^'"]*sites\//,
      /from\s+['"][^'"]*themes\//,
    ];

    for (const rx of forbidden) {
      assert.equal(rx.test(src), false, `src/core/virtual-chat-store.js must not match ${rx}`);
    }
  });
});

describe('P1-06 Virtual Colleague Chat Store — 16 Colleagues Isolation, Presets & Reload (A06.4)', () => {
  it('isolates all 16 colleagues in separate versioned keys and persists across reload/reopen without duplicating presets', () => {
    const storage = createMemoryStorage();
    const win = createFakeWindow('https://www.bilibili.com');
    let clock = 1_700_000_000_000;

    const store1 = createVirtualChatStore({
      storage,
      win,
      siteId: 'bilibili',
      presets: COLLEAGUES,
      now: () => {
        clock += 1000;
        return clock;
      },
    });

    // Send distinct messages to all 16 colleagues
    for (let i = 0; i < COLLEAGUES.length; i += 1) {
      const c = COLLEAGUES[i];
      const res = store1.appendMessage(c.id, `同事-${i}-标记消息`);
      assert.equal(res.ok, true);
      assert.equal(res.persisted, true);
      assert.equal(res.storageStatus, 'persisted');
      assert.equal(res.reason, '');
      assert.equal(res.message.text, `同事-${i}-标记消息`);
      assert.equal(res.message.role, 'self');
      assert.equal(res.message.source, 'local-simulated');
      assert.ok(res.message.id.length > 0);
      assert.ok(typeof res.message.time === 'string' && res.message.time.length > 0);
      assert.equal(typeof res.message.createdAt, 'number');
    }

    // Verify 16 independent per-conversation storage keys and ZERO preset texts written to storage
    const dumped = storage.dump();
    assert.equal(Object.keys(dumped).length, 16);
    for (let i = 0; i < COLLEAGUES.length; i += 1) {
      const c = COLLEAGUES[i];
      const key = `dingbili-vchat-v1:bilibili:${c.id}`;
      assert.ok(Object.prototype.hasOwnProperty.call(dumped, key));
      const parsed = JSON.parse(dumped[key]);
      assert.equal(parsed.schemaVersion, 1);
      assert.equal(parsed.siteId, 'bilibili');
      assert.equal(parsed.origin, 'https://www.bilibili.com');
      assert.equal(parsed.chatId, c.id);
      assert.equal(parsed.messages.length, 1);
      assert.equal(parsed.messages[0].text, `同事-${i}-标记消息`);
      assert.equal(parsed.messages[0].role, 'self');
      assert.equal(parsed.messages[0].source, 'local-simulated');
      // Preset opening text must NEVER be stored in localStorage
      assert.equal(dumped[key].includes(c.text), false);
    }

    // Simulate reload / tab reopen / browser restart with a brand new store instance on same storage
    const store2 = createVirtualChatStore({
      storage,
      win: createFakeWindow('https://www.bilibili.com'),
      siteId: 'bilibili',
      presets: COLLEAGUES,
    });

    for (let i = 0; i < COLLEAGUES.length; i += 1) {
      const c = COLLEAGUES[i];
      const userMsgs = store2.getMessages(c.id);
      assert.equal(userMsgs.length, 1);
      assert.equal(userMsgs[0].text, `同事-${i}-标记消息`);
      assert.equal(userMsgs[0].role, 'self');
      assert.equal(userMsgs[0].source, 'local-simulated');

      // Display messages compose 1 static preset opening + persisted self messages (never duplicated)
      const display1 = store2.getDisplayMessages(c.id);
      const display2 = store2.getDisplayMessages(c.id);
      assert.equal(display1.length, 2);
      assert.equal(display2.length, 2);
      assert.equal(display1[0].isPreset, true);
      assert.equal(display1[0].role, 'preset');
      assert.equal(display1[0].text, c.text);
      assert.equal(display1[1].text, `同事-${i}-标记消息`);
      assert.equal(display1.filter((m) => m.isPreset).length, 1);
    }

    // Verify listConversations reflects latest self preview without mutating COLLEAGUES
    const listed = store2.listConversations();
    assert.equal(listed.length, 16);
    assert.equal(listed[0].preview, '同事-0-标记消息');
    assert.equal(listed[0].userMessageCount, 1);
    assert.equal(COLLEAGUES[0].preview, '李磊：OK，我这边明天出初稿。');
  });

  it('isolates data across site origins and browser profiles via separate storage instances and payload origin checks', () => {
    const wwwProfileAStorage = createMemoryStorage();
    const searchProfileAStorage = createMemoryStorage();
    const wwwProfileBStorage = createMemoryStorage();

    const wwwStoreA = createVirtualChatStore({
      storage: wwwProfileAStorage,
      win: createFakeWindow('https://www.bilibili.com'),
      siteId: 'bilibili',
    });
    const searchStoreA = createVirtualChatStore({
      storage: searchProfileAStorage,
      win: createFakeWindow('https://search.bilibili.com'),
      siteId: 'bilibili',
    });
    const wwwStoreB = createVirtualChatStore({
      storage: wwwProfileBStorage,
      win: createFakeWindow('https://www.bilibili.com'),
      siteId: 'bilibili',
    });

    wwwStoreA.appendMessage('fake:0', 'WWW-ProfileA-SecretMarker');
    searchStoreA.appendMessage('fake:0', 'Search-ProfileA-Marker');

    // Cross-origin isolation
    assert.deepEqual(
      wwwStoreA.getMessages('fake:0').map((m) => m.text),
      ['WWW-ProfileA-SecretMarker'],
    );
    assert.deepEqual(
      searchStoreA.getMessages('fake:0').map((m) => m.text),
      ['Search-ProfileA-Marker'],
    );

    // Cross-profile isolation
    assert.deepEqual(wwwStoreB.getMessages('fake:0'), []);

    // Defense-in-depth: even if storage were accidentally shared, origin mismatch in payload is ignored
    const mismatchedOriginReader = createVirtualChatStore({
      storage: wwwProfileAStorage,
      win: createFakeWindow('https://search.bilibili.com'),
      siteId: 'bilibili',
    });
    assert.deepEqual(mismatchedOriginReader.getMessages('fake:0'), []);
  });

  it('never mixes in real comments, editor drafts, credentials, or corrupted/foreign records', () => {
    const storage = createMemoryStorage({
      'dingbili-vchat-v1:bilibili:fake:0': JSON.stringify({
        schemaVersion: 1,
        siteId: 'bilibili',
        origin: 'https://www.bilibili.com',
        chatId: 'fake:0',
        updatedAt: 1000,
        messages: [
          {
            id: 'ok-1',
            text: '合法本地消息',
            time: '10:00',
            createdAt: 1000,
            role: 'self',
            source: 'local-simulated',
            cookie: 'SESSDATA=secret',
            rpid: '999999',
            draft: 'real comment draft',
          },
          {
            id: 'preset-injected',
            text: '伪造预置消息',
            time: '09:32',
            createdAt: 900,
            role: 'preset',
            source: 'static-template',
          },
          {
            id: 'real-comment-injected',
            text: '真实评论不得混入',
            time: '10:01',
            createdAt: 1001,
            role: 'self',
            source: 'bilibili-comment',
          },
        ],
      }),
      'dingbili-vchat-v1:bilibili:fake:1': '{corrupted-json',
      'dingbili-vchat-v1:bilibili:fake:2': JSON.stringify({
        schemaVersion: 99,
        siteId: 'bilibili',
        chatId: 'fake:2',
        messages: [{ id: 'future', text: 'v99', time: '10:00', createdAt: 1, role: 'self', source: 'local-simulated' }],
      }),
    });

    const store = createVirtualChatStore({
      storage,
      win: createFakeWindow('https://www.bilibili.com'),
      siteId: 'bilibili',
    });

    const msgs0 = store.getMessages('fake:0');
    assert.equal(msgs0.length, 1);
    assert.equal(msgs0[0].id, 'ok-1');
    assert.equal(msgs0[0].text, '合法本地消息');
    assert.deepEqual(Object.keys(msgs0[0]).sort(), ['createdAt', 'id', 'role', 'source', 'text', 'time']);

    // Corrupted JSON and unsupported schema version degrade safely to empty array without crashing
    assert.deepEqual(store.getMessages('fake:1'), []);
    assert.deepEqual(store.getMessages('fake:2'), []);

    // Writing to corrupted chat cleanly replaces with valid v1 payload
    const writeAfterCorrupt = store.appendMessage('fake:1', '恢复写入', {
      cookie: 'must-be-dropped',
      rpid: 'must-be-dropped',
      role: 'other',
      source: 'public',
    });
    assert.equal(writeAfterCorrupt.ok, true);
    assert.equal(writeAfterCorrupt.persisted, true);
    const storedFake1 = JSON.parse(storage.getItem('dingbili-vchat-v1:bilibili:fake:1'));
    assert.equal(storedFake1.schemaVersion, 1);
    assert.equal(storedFake1.messages[0].role, 'self');
    assert.equal(storedFake1.messages[0].source, 'local-simulated');
    assert.equal('cookie' in storedFake1.messages[0], false);
    assert.equal('rpid' in storedFake1.messages[0], false);

    // Rejects non-virtual conversation IDs without writing
    const writesBefore = storage.writes.length;
    const badRes = store.appendMessage('channel:music', '不应该写入');
    assert.equal(badRes.ok, false);
    assert.equal(badRes.reason, 'invalid-chat-id');
    assert.equal(storage.writes.length, writesBefore);
  });
});

describe('P1-06 Virtual Colleague Chat Store — Normalization, Truncation & 100-Message Cap (A06.4)', () => {
  it('rejects empty/whitespace-only text without writing and trims valid text preserving internal newlines', () => {
    const storage = createMemoryStorage();
    const store = createVirtualChatStore({ storage, win: createFakeWindow() });

    for (const empty of ['', '   ', '\t\n\r  ', '\u3000\u00A0', null, undefined]) {
      assert.equal(normalizeLocalMessageText(empty), '');
      const res = store.appendMessage('fake:0', empty);
      assert.equal(res.ok, false);
      assert.equal(res.persisted, false);
      assert.equal(res.reason, 'empty-message');
      assert.equal(res.message, null);
    }
    assert.equal(storage.writes.length, 0);

    const multiline = store.appendMessage('fake:0', '  第一行\n第二行  ');
    assert.equal(multiline.ok, true);
    assert.equal(multiline.message.text, '第一行\n第二行');
  });

  it('truncates >5000 UTF-16 code units accurately for ASCII, Chinese BMP, and surrogate pairs without lone surrogates', () => {
    // 1. Exact 5000 ASCII
    const exact5000 = 'A'.repeat(5000);
    assert.equal(normalizeLocalMessageText(exact5000).length, 5000);

    // 2. Over 5000 ASCII
    const overAscii = 'X'.repeat(5050);
    assert.equal(normalizeLocalMessageText(overAscii).length, 5000);

    // 3. Over 5000 Chinese BMP chars (1 UTF-16 code unit each)
    const overChinese = '中'.repeat(5015);
    const normChinese = normalizeLocalMessageText(overChinese);
    assert.equal(normChinese.length, 5000);
    assert.equal(normChinese, '中'.repeat(5000));
    assert.equal(hasLoneSurrogate(normChinese), false);

    // 4. Surrogate pairs aligned evenly at 5000 (2500 emojis = 5000 UTF-16 code units)
    const alignedEmojis = '😀'.repeat(2501);
    assert.equal(alignedEmojis.length, 5002);
    const normAligned = normalizeLocalMessageText(alignedEmojis);
    assert.equal(normAligned.length, 5000);
    assert.equal(normAligned, '😀'.repeat(2500));
    assert.equal(hasLoneSurrogate(normAligned), false);

    // 5. Surrogate pair straddling boundary (4999 + 2 = 5001 code units -> backs off to 4999)
    const straddleEmoji = `${'a'.repeat(4999)}😀`;
    assert.equal(straddleEmoji.length, 5001);
    const normStraddleEmoji = normalizeLocalMessageText(straddleEmoji);
    assert.equal(normStraddleEmoji.length, 4999);
    assert.equal(normStraddleEmoji, 'a'.repeat(4999));
    assert.equal(hasLoneSurrogate(normStraddleEmoji), false);

    // 6. CJK Extension B supplementary ideograph ('𠀀' = 2 UTF-16 code units) straddling 4999/5000
    const straddleCjkExtB = `${'汉'.repeat(4999)}𠀀`;
    assert.equal(straddleCjkExtB.length, 5001);
    const normCjkExtB = normalizeLocalMessageText(straddleCjkExtB);
    assert.equal(normCjkExtB.length, 4999);
    assert.equal(hasLoneSurrogate(normCjkExtB), false);

    // 7. Store reports truncated: true and persists valid UTF-16 <= 5000 units
    const storage = createMemoryStorage();
    const store = createVirtualChatStore({ storage, win: createFakeWindow() });
    const res = store.appendMessage('fake:3', `  ${straddleCjkExtB}  `);
    assert.equal(res.ok, true);
    assert.equal(res.truncated, true);
    assert.equal(res.message.text.length, 4999);
    assert.equal(hasLoneSurrogate(res.message.text), false);
  });

  it('bounds history to latest 100 user messages and evicts the oldest on the 101st message (even in same-ms burst)', () => {
    const storage = createMemoryStorage();
    const fixedClock = 1_700_000_123_456;
    const store = createVirtualChatStore({
      storage,
      win: createFakeWindow(),
      now: () => fixedClock,
    });

    for (let i = 1; i <= 100; i += 1) {
      const r = store.appendMessage('fake:0', `local-msg-${i}`);
      assert.equal(r.ok, true);
      assert.equal(r.evictedCount, 0);
      assert.equal(r.messages.length, i);
    }

    // 101st message evicts local-msg-1 and keeps local-msg-2..local-msg-101
    const r101 = store.appendMessage('fake:0', 'local-msg-101');
    assert.equal(r101.ok, true);
    assert.equal(r101.persisted, true);
    assert.equal(r101.evictedCount, 1);
    assert.equal(r101.messages.length, 100);
    assert.equal(r101.messages[0].text, 'local-msg-2');
    assert.equal(r101.messages[99].text, 'local-msg-101');

    // Fresh reload confirms exact 100 bounded messages survived in chronological order
    const reloaded = createVirtualChatStore({ storage, win: createFakeWindow() });
    const persisted = reloaded.getMessages('fake:0');
    assert.equal(persisted.length, 100);
    assert.equal(persisted[0].text, 'local-msg-2');
    assert.equal(persisted[99].text, 'local-msg-101');

    // Defensive clone: mutating returned message does not affect store state
    persisted[0].text = 'mutated';
    persisted.push({ id: 'injected', text: 'bad' });
    assert.equal(reloaded.getMessages('fake:0').length, 100);
    assert.equal(reloaded.getMessages('fake:0')[0].text, 'local-msg-2');
  });
});

describe('P1-06 Virtual Colleague Chat Store — Multi-Tab Concurrency & Storage Sync (A06.5)', () => {
  it('performs live read-merge-write across two tabs without losing either confirmed message or duplicating presets on restart', () => {
    const winA = createFakeWindow('https://www.bilibili.com');
    const winB = createFakeWindow('https://www.bilibili.com');
    const sharedStorage = createMemoryStorage({}, { peers: [winA, winB] });

    const tabA = createVirtualChatStore({
      storage: sharedStorage,
      win: winA,
      siteId: 'bilibili',
      presets: COLLEAGUES,
      now: () => 1_700_000_010_000,
    });
    const tabB = createVirtualChatStore({
      storage: sharedStorage,
      win: winB,
      siteId: 'bilibili',
      presets: COLLEAGUES,
      now: () => 1_700_000_011_000,
    });

    // Both tabs initially read empty state (simulating two open tabs before either sends)
    assert.deepEqual(tabA.getMessages('fake:0'), []);
    assert.deepEqual(tabB.getMessages('fake:0'), []);

    // Tab A appends msgA; Tab B appends msgB WITHOUT subscribing to storage events first
    const resA = tabA.appendMessage('fake:0', '标签页A确认消息');
    const resB = tabB.appendMessage('fake:0', '标签页B确认消息');

    assert.equal(resA.ok, true);
    assert.equal(resA.persisted, true);
    assert.equal(resB.ok, true);
    assert.equal(resB.persisted, true);
    assert.notEqual(resA.message.id, resB.message.id);
    assert.deepEqual(
      resB.messages.map((m) => m.text),
      ['标签页A确认消息', '标签页B确认消息'],
    );

    // Tab A writes another message and merges Tab B's message seamlessly
    const resA2 = tabA.appendMessage('fake:0', '标签页A第二条', { createdAt: 1_700_000_012_000 });
    assert.deepEqual(
      resA2.messages.map((m) => m.text),
      ['标签页A确认消息', '标签页B确认消息', '标签页A第二条'],
    );

    // Simulate full browser restart: brand new store on persisted storage
    const afterRestart = createVirtualChatStore({
      storage: sharedStorage,
      win: createFakeWindow('https://www.bilibili.com'),
      siteId: 'bilibili',
      presets: COLLEAGUES,
    });
    const restored = afterRestart.getMessages('fake:0');
    assert.deepEqual(
      restored.map((m) => m.text),
      ['标签页A确认消息', '标签页B确认消息', '标签页A第二条'],
    );
    // Display view has strictly 1 static preset + 3 restored user messages
    const display = afterRestart.getDisplayMessages('fake:0');
    assert.equal(display.length, 4);
    assert.equal(display.filter((m) => m.isPreset).length, 1);
  });

  it('caps multi-tab concurrent writes to latest 100 and deduplicates identical message IDs', () => {
    const sharedStorage = createMemoryStorage();
    let tA = 1_700_000_000_000;
    let tB = 1_700_000_000_000;
    const tabA = createVirtualChatStore({ storage: sharedStorage, win: createFakeWindow(), now: () => (tA += 2) });
    const tabB = createVirtualChatStore({ storage: sharedStorage, win: createFakeWindow(), now: () => (tB += 2) + 1 });

    for (let i = 1; i <= 60; i += 1) {
      tabA.appendMessage('fake:4', `A-${i}`);
      tabB.appendMessage('fake:4', `B-${i}`);
    }

    const merged = tabA.getMessages('fake:4');
    assert.equal(merged.length, 100);
    // Oldest 20 (A-1..A-10 and B-1..B-10) evicted; newest 100 preserved in chronological order
    assert.equal(merged[0].text, 'A-11');
    assert.equal(merged[1].text, 'B-11');
    assert.equal(merged[98].text, 'A-60');
    assert.equal(merged[99].text, 'B-60');

    // Explicit duplicate ID does not duplicate entry
    const dup1 = tabA.appendMessage('fake:5', '重复ID测试', { id: 'fixed-id-1', createdAt: 5000 });
    const dup2 = tabB.appendMessage('fake:5', '重复ID测试', { id: 'fixed-id-1', createdAt: 5000 });
    assert.equal(dup1.messages.length, 1);
    assert.equal(dup2.messages.length, 1);
  });

  it('syncs open tabs via storage events, ignores unrelated keys, and unsubscribes cleanly without leaks', () => {
    const winA = createFakeWindow('https://www.bilibili.com');
    const winB = createFakeWindow('https://www.bilibili.com');
    const sharedStorage = createMemoryStorage();

    const tabA = createVirtualChatStore({ storage: sharedStorage, win: winA, siteId: 'bilibili' });
    const tabB = createVirtualChatStore({ storage: sharedStorage, win: winB, siteId: 'bilibili' });

    const eventsB = [];
    const unsubB = tabB.subscribeStorageSync(winB, (detail) => {
      eventsB.push(detail);
    });
    assert.equal(winB.listenerCount('storage'), 1);

    // Tab A writes and simulates browser storage event broadcast to Tab B
    tabA.appendMessage('fake:2', '同步测试消息');
    const key = tabA.getStorageKey('fake:2');
    const rawValue = sharedStorage.getItem(key);

    // Unrelated keys must be ignored
    winB.dispatchEvent({ type: 'storage', key: 'dingbili-prefs-v1', newValue: '{"version":1}', storageArea: sharedStorage });
    winB.dispatchEvent({ type: 'storage', key: 'dingbili-vchat-v1:other_site:fake:2', newValue: rawValue, storageArea: sharedStorage });
    assert.equal(eventsB.length, 0);

    // Matching key triggers sync callback with latest messages and summary
    winB.dispatchEvent({ type: 'storage', key, newValue: rawValue, storageArea: sharedStorage });
    assert.equal(eventsB.length, 1);
    assert.equal(eventsB[0].type, 'update');
    assert.equal(eventsB[0].chatId, 'fake:2');
    assert.deepEqual(eventsB[0].messages.map((m) => m.text), ['同步测试消息']);
    assert.equal(eventsB[0].summary.messageCount, 1);
    assert.equal(eventsB[0].summary.lastText, '同步测试消息');

    // Removal event notifies with type 'remove' and empty messages
    sharedStorage.removeItem(key);
    winB.dispatchEvent({ type: 'storage', key, newValue: null, storageArea: sharedStorage });
    assert.equal(eventsB.length, 2);
    assert.equal(eventsB[1].type, 'remove');
    assert.deepEqual(eventsB[1].messages, []);

    // Standalone subscribeStorageSync works and filters cleanly too
    const standaloneEvents = [];
    const unsubStandalone = subscribeStorageSync(winA, (ev) => standaloneEvents.push(ev), { siteId: 'bilibili' });
    assert.equal(winA.listenerCount('storage'), 1);
    winA.dispatchEvent({ type: 'storage', key, newValue: rawValue });
    assert.equal(standaloneEvents.length, 1);
    assert.equal(standaloneEvents[0].chatId, 'fake:2');

    // Clean idempotent unsubscribe removes listeners completely
    unsubB();
    unsubB();
    unsubStandalone();
    unsubStandalone();
    assert.equal(winB.listenerCount('storage'), 0);
    assert.equal(winA.listenerCount('storage'), 0);

    // Further events after unsubscribe trigger 0 callbacks
    winB.dispatchEvent({ type: 'storage', key, newValue: rawValue, storageArea: sharedStorage });
    assert.equal(eventsB.length, 2);
  });
});

describe('P1-06 Virtual Colleague Chat Store — Graceful Storage Failure & Quota Degradation (A06.5)', () => {
  it('degrades cleanly to memory-only when storage is unavailable or window.localStorage getter throws SecurityError', () => {
    // 1. Explicit null storage
    const nullStore = createVirtualChatStore({ storage: null, win: createFakeWindow() });
    const initialStatus = nullStore.getStorageStatus('fake:0');
    assert.equal(initialStatus.status, 'memory-only');
    assert.equal(initialStatus.persisted, false);
    assert.equal(initialStatus.available, false);
    assert.equal(initialStatus.reason, 'storage-unavailable');

    const res = nullStore.appendMessage('fake:0', '无存储环境继续聊天');
    assert.equal(res.ok, true);
    assert.equal(res.persisted, false);
    assert.equal(res.storageStatus, 'memory-only');
    assert.equal(res.reason, 'storage-unavailable');
    assert.equal(res.message.text, '无存储环境继续聊天');
    assert.equal(res.messages.length, 1);
    assert.deepEqual(nullStore.getMessages('fake:0').map((m) => m.text), ['无存储环境继续聊天']);

    const summary = nullStore.getSummary('fake:0');
    assert.equal(summary.messageCount, 1);
    assert.equal(summary.storageStatus, 'memory-only');
    assert.equal(summary.persisted, false);
    assert.equal(summary.reason, 'storage-unavailable');

    // 2. Window whose localStorage getter throws SecurityError
    const blockedWin = createFakeWindow();
    Object.defineProperty(blockedWin, 'localStorage', {
      get() {
        throw Object.assign(new Error('Access to localStorage is denied'), { name: 'SecurityError' });
      },
    });
    const blockedStore = createVirtualChatStore({ win: blockedWin });
    assert.equal(blockedStore.getStorageStatus().status, 'memory-only');
    assert.equal(blockedStore.getStorageStatus().reason, 'storage-unavailable');
    const blockedRes = blockedStore.appendMessage('fake:1', '隐私模式内存消息');
    assert.equal(blockedRes.ok, true);
    assert.equal(blockedRes.persisted, false);
    assert.equal(blockedRes.storageStatus, 'memory-only');
    assert.equal(blockedRes.reason, 'storage-unavailable');
    assert.deepEqual(blockedStore.getMessages('fake:1').map((m) => m.text), ['隐私模式内存消息']);
  });

  it('handles mid-session QuotaExceededError without losing in-memory chat or falsely claiming restart persistence, and recovers when space frees', () => {
    const storage = createMemoryStorage();
    const store = createVirtualChatStore({ storage, win: createFakeWindow() });

    // Message 1 succeeds and persists
    const r1 = store.appendMessage('fake:0', '配额满前已保存');
    assert.equal(r1.ok, true);
    assert.equal(r1.persisted, true);
    assert.equal(r1.storageStatus, 'persisted');

    // Simulate QuotaExceededError on setItem (reads still succeed, just like real browsers)
    storage.setFailureMode({
      read: false,
      write: true,
      writeErr: Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError', code: 22 }),
    });

    const r2 = store.appendMessage('fake:0', '配额满后仅内存');
    assert.equal(r2.ok, true);
    assert.equal(r2.persisted, false);
    assert.equal(r2.storageStatus, 'memory-only');
    assert.equal(r2.reason, 'quota-exceeded');
    assert.equal(r2.message.text, '配额满后仅内存');
    assert.deepEqual(
      r2.messages.map((m) => m.text),
      ['配额满前已保存', '配额满后仅内存'],
    );

    // Subsequent getMessages and getStorageStatus remain accurate & honest
    assert.deepEqual(
      store.getMessages('fake:0').map((m) => m.text),
      ['配额满前已保存', '配额满后仅内存'],
    );
    const st = store.getStorageStatus('fake:0');
    assert.equal(st.status, 'memory-only');
    assert.equal(st.persisted, false);
    assert.equal(st.reason, 'quota-exceeded');
    assert.equal(st.memoryFallbackCount, 1);

    const summary = store.getSummary('fake:0');
    assert.equal(summary.messageCount, 2);
    assert.equal(summary.lastText, '配额满后仅内存');
    assert.equal(summary.storageStatus, 'memory-only');
    assert.equal(summary.persisted, false);
    assert.equal(summary.reason, 'quota-exceeded');

    // Simulated restart on same storage only has the truly persisted message (never falsely claimed msg2 persisted)
    const restarted = createVirtualChatStore({ storage, win: createFakeWindow() });
    assert.deepEqual(restarted.getMessages('fake:0').map((m) => m.text), ['配额满前已保存']);

    // Also test Firefox NS_ERROR_DOM_QUOTA_REACHED error classification
    storage.setFailureMode({
      read: false,
      write: true,
      writeErr: Object.assign(new Error('Persistent storage maximum size reached'), {
        name: 'NS_ERROR_DOM_QUOTA_REACHED',
        code: 1014,
      }),
    });
    const r2b = store.appendMessage('fake:0', '火狐配额错误测试');
    assert.equal(r2b.ok, true);
    assert.equal(r2b.persisted, false);
    assert.equal(r2b.reason, 'quota-exceeded');

    // When quota clears, next append flushes pending memory messages and recovers to persisted
    storage.setFailureMode({ read: false, write: false });
    const r3 = store.appendMessage('fake:0', '空间释放后恢复');
    assert.equal(r3.ok, true);
    assert.equal(r3.persisted, true);
    assert.equal(r3.storageStatus, 'persisted');
    assert.equal(r3.reason, '');
    assert.deepEqual(
      r3.messages.map((m) => m.text),
      ['配额满前已保存', '配额满后仅内存', '火狐配额错误测试', '空间释放后恢复'],
    );
    assert.equal(store.getStorageStatus('fake:0').status, 'persisted');

    const afterRecoveryRestart = createVirtualChatStore({ storage, win: createFakeWindow() });
    assert.deepEqual(
      afterRecoveryRestart.getMessages('fake:0').map((m) => m.text),
      ['配额满前已保存', '配额满后仅内存', '火狐配额错误测试', '空间释放后恢复'],
    );
  });

  it('enforces the 100-message cap even while degraded in memory-only mode', () => {
    const store = createVirtualChatStore({ storage: null, win: createFakeWindow(), now: () => 1_700_000_000_000 });
    for (let i = 1; i <= 105; i += 1) {
      const r = store.appendMessage('fake:7', `mem-${i}`);
      assert.equal(r.ok, true);
      assert.equal(r.persisted, false);
      assert.equal(r.storageStatus, 'memory-only');
    }
    const msgs = store.getMessages('fake:7');
    assert.equal(msgs.length, 100);
    assert.equal(msgs[0].text, 'mem-6');
    assert.equal(msgs[99].text, 'mem-105');

    const diag = store.getDiagnostics();
    assert.equal(diag.schemaVersion, 1);
    assert.equal(diag.storageStatus, 'memory-only');
    assert.equal(diag.chats['fake:7'].count, 100);
    assert.equal(diag.chats['fake:7'].persisted, false);
  });
});
