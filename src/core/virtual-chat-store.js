/**
 * Versioned localStorage persistence for local simulated colleague conversations (P1-06 / KF-10).
 *
 * Isolation & safety boundaries:
 * - Native localStorage isolates data by browser profile + site origin.
 * - Per-conversation versioned keys (`dingbili-vchat-v1:<siteId>:<chatId>`) isolate sites and
 *   conversations so concurrent writes across different colleagues never collide.
 * - Multi-tab writes to the same colleague perform live read-merge-write deduplicated by unique
 *   message id, preserving chronological order and capping to the latest 100 self messages.
 * - Preset opening messages remain static templates and are never written to storage.
 * - Real public comments, native editor drafts, and credentials are never accepted or stored.
 * - Unavailable or quota-exceeded storage degrades cleanly to an honest in-memory fallback.
 */

export const VIRTUAL_CHAT_SCHEMA_VERSION = 1;
export const VIRTUAL_CHAT_KEY_PREFIX = 'dingbili-vchat-v1';
export const MAX_LOCAL_MESSAGES = 100;
export const MAX_LOCAL_TEXT_UNITS = 5000;

export const LOCAL_MESSAGE_ROLE = 'self';
export const LOCAL_MESSAGE_SOURCE = 'local-simulated';
export const STORAGE_STATUS_PERSISTED = 'persisted';
export const STORAGE_STATUS_MEMORY_ONLY = 'memory-only';

const DEFAULT_SITE_ID = 'bilibili';
const VIRTUAL_CHAT_ID_PATTERN = /^(?:fake|vchat|local):[^\s]+$/;

function isHighSurrogate(code) {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code) {
  return code >= 0xdc00 && code <= 0xdfff;
}

function normalizeSiteId(siteId) {
  const raw = String(siteId ?? '').trim().toLowerCase().replace(/[:\s]+/g, '_');
  return raw || DEFAULT_SITE_ID;
}

function normalizeOrigin(origin) {
  const raw = String(origin ?? '').trim();
  if (!raw || raw === 'null') return '';
  return raw;
}

function resolvePositiveInt(value, fallback) {
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

function defaultFormatTime(timestamp) {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
}

function createInstanceToken() {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    }
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const bytes = new Uint8Array(6);
      globalThis.crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // Fallback below
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function classifyStorageError(err, fallbackReason = 'storage-unavailable') {
  const name = String(err?.name || '');
  const message = String(err?.message || '');
  const code = Number(err?.code);
  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014 ||
    /quota/i.test(message)
  ) {
    return 'quota-exceeded';
  }
  if (
    name === 'SecurityError' ||
    /security|denied|disabled|unavailable|blocked/i.test(message)
  ) {
    return 'storage-unavailable';
  }
  return fallbackReason;
}

/**
 * Validates that a conversation identifier belongs to the virtual/local simulated namespace.
 */
export function isValidVirtualChatId(chatId) {
  if (typeof chatId !== 'string') return false;
  const trimmed = chatId.trim();
  if (!trimmed || trimmed !== chatId) return false;
  return VIRTUAL_CHAT_ID_PATTERN.test(trimmed);
}

/**
 * Normalizes a local simulated message text:
 * - trims leading/trailing whitespace
 * - rejects empty/whitespace-only text by returning ''
 * - truncates to at most `maxTextUnits` UTF-16 code units without splitting a surrogate pair
 */
export function normalizeLocalMessageText(text, maxTextUnits = MAX_LOCAL_TEXT_UNITS) {
  const limit = Number.isInteger(maxTextUnits) && maxTextUnits >= 0
    ? maxTextUnits
    : MAX_LOCAL_TEXT_UNITS;
  if (limit === 0) return '';
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= limit) return trimmed;

  let end = limit;
  if (
    end > 0 &&
    isHighSurrogate(trimmed.charCodeAt(end - 1)) &&
    isLowSurrogate(trimmed.charCodeAt(end))
  ) {
    end -= 1;
  }
  return trimmed.slice(0, end);
}

/**
 * Builds the per-conversation versioned localStorage key:
 * `dingbili-vchat-v1:<siteId>:<chatId>`
 */
export function buildVirtualChatKey({
  siteId = DEFAULT_SITE_ID,
  chatId = '',
  prefix = VIRTUAL_CHAT_KEY_PREFIX,
} = {}) {
  const cleanPrefix = String(prefix || VIRTUAL_CHAT_KEY_PREFIX).trim() || VIRTUAL_CHAT_KEY_PREFIX;
  const cleanSiteId = normalizeSiteId(siteId);
  if (!isValidVirtualChatId(chatId)) {
    return '';
  }
  return `${cleanPrefix}:${cleanSiteId}:${chatId}`;
}

/**
 * Parses a versioned localStorage key back into `{ prefix, siteId, chatId }`, or null if unrelated.
 */
export function parseVirtualChatKey(key, { prefix = VIRTUAL_CHAT_KEY_PREFIX } = {}) {
  if (typeof key !== 'string') return null;
  const cleanPrefix = String(prefix || VIRTUAL_CHAT_KEY_PREFIX).trim() || VIRTUAL_CHAT_KEY_PREFIX;
  const head = `${cleanPrefix}:`;
  if (!key.startsWith(head)) return null;
  const rest = key.slice(head.length);
  const sep = rest.indexOf(':');
  if (sep <= 0) return null;
  const siteId = rest.slice(0, sep);
  const chatId = rest.slice(sep + 1);
  if (!siteId || !isValidVirtualChatId(chatId)) return null;
  return { prefix: cleanPrefix, siteId, chatId };
}

function cloneMessage(msg) {
  return {
    id: msg.id,
    text: msg.text,
    time: msg.time,
    createdAt: msg.createdAt,
    role: LOCAL_MESSAGE_ROLE,
    source: LOCAL_MESSAGE_SOURCE,
  };
}

function sanitizeStoredMessage(raw, maxTextUnits, formatTimeFn) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.role !== LOCAL_MESSAGE_ROLE || raw.source !== LOCAL_MESSAGE_SOURCE) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;

  const text = normalizeLocalMessageText(raw.text, maxTextUnits);
  if (!text) return null;

  const createdAt = Number.isFinite(raw.createdAt) && raw.createdAt >= 0 ? raw.createdAt : 0;
  const time =
    typeof raw.time === 'string' && raw.time.trim()
      ? raw.time.trim()
      : formatTimeFn(createdAt);

  return {
    id: raw.id.trim(),
    text,
    time,
    createdAt,
    role: LOCAL_MESSAGE_ROLE,
    source: LOCAL_MESSAGE_SOURCE,
  };
}

function mergeAndBoundMessages(baseList, incomingList, maxMessages) {
  const byId = new Map();
  let order = 0;

  const pushAll = (list) => {
    for (const item of list) {
      if (!item || !item.id) continue;
      if (byId.has(item.id)) continue;
      byId.set(item.id, { item: cloneMessage(item), order });
      order += 1;
    }
  };

  pushAll(baseList);
  pushAll(incomingList);

  const combined = Array.from(byId.values());
  combined.sort((a, b) => {
    if (a.item.createdAt !== b.item.createdAt) {
      return a.item.createdAt - b.item.createdAt;
    }
    return a.order - b.order;
  });

  const totalBeforeCap = combined.length;
  const sliced = totalBeforeCap > maxMessages ? combined.slice(totalBeforeCap - maxMessages) : combined;
  return {
    messages: sliced.map((entry) => entry.item),
    evictedCount: Math.max(0, totalBeforeCap - sliced.length),
  };
}

function parsePersistedRecord(rawValue, {
  expectedSiteId = '',
  expectedChatId = '',
  expectedOrigin = '',
  maxMessages = MAX_LOCAL_MESSAGES,
  maxTextUnits = MAX_LOCAL_TEXT_UNITS,
  formatTime = defaultFormatTime,
} = {}) {
  if (rawValue == null || rawValue === '') {
    return { valid: true, empty: true, updatedAt: null, messages: [] };
  }
  let parsed = null;
  try {
    parsed = JSON.parse(rawValue);
  } catch {
    return { valid: false, empty: false, reason: 'corrupted-json', updatedAt: null, messages: [] };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, empty: false, reason: 'invalid-shape', updatedAt: null, messages: [] };
  }
  const version = parsed.schemaVersion ?? parsed.version;
  if (version !== VIRTUAL_CHAT_SCHEMA_VERSION) {
    return { valid: false, empty: false, reason: 'unsupported-schema-version', updatedAt: null, messages: [] };
  }
  if (expectedSiteId && parsed.siteId && normalizeSiteId(parsed.siteId) !== expectedSiteId) {
    return { valid: false, empty: false, reason: 'site-mismatch', updatedAt: null, messages: [] };
  }
  if (expectedChatId && parsed.chatId && parsed.chatId !== expectedChatId) {
    return { valid: false, empty: false, reason: 'chat-mismatch', updatedAt: null, messages: [] };
  }
  const recordOrigin = normalizeOrigin(parsed.origin);
  if (expectedOrigin && recordOrigin && recordOrigin !== expectedOrigin) {
    return { valid: false, empty: false, reason: 'origin-mismatch', updatedAt: null, messages: [] };
  }
  if (!Array.isArray(parsed.messages)) {
    return { valid: false, empty: false, reason: 'invalid-messages', updatedAt: null, messages: [] };
  }

  const clean = [];
  for (const rawMsg of parsed.messages) {
    const sanitized = sanitizeStoredMessage(rawMsg, maxTextUnits, formatTime);
    if (sanitized) clean.push(sanitized);
  }
  const { messages } = mergeAndBoundMessages([], clean, maxMessages);
  const updatedAt = Number.isFinite(parsed.updatedAt) ? parsed.updatedAt : null;

  return {
    valid: true,
    empty: false,
    updatedAt,
    messages,
  };
}

/**
 * Subscribes to cross-tab `storage` events on `win` for virtual chat keys scoped to `siteId`.
 * Returns an idempotent unsubscribe function.
 */
export function subscribeStorageSync(
  win,
  onChange,
  {
    siteId = DEFAULT_SITE_ID,
    origin = '',
    prefix = VIRTUAL_CHAT_KEY_PREFIX,
    storage = null,
    maxMessages = MAX_LOCAL_MESSAGES,
    maxTextUnits = MAX_LOCAL_TEXT_UNITS,
    formatTime = defaultFormatTime,
  } = {},
) {
  if (
    !win ||
    typeof win.addEventListener !== 'function' ||
    typeof win.removeEventListener !== 'function' ||
    typeof onChange !== 'function'
  ) {
    return () => {};
  }

  const normalizedSiteId = normalizeSiteId(siteId);
  const resolvedOrigin = normalizeOrigin(origin || win?.location?.origin || '');
  const resolvedMaxMessages = resolvePositiveInt(maxMessages, MAX_LOCAL_MESSAGES);
  const resolvedMaxTextUnits = resolvePositiveInt(maxTextUnits, MAX_LOCAL_TEXT_UNITS);

  const handler = (event) => {
    if (!event || typeof event !== 'object') return;
    if (storage && event.storageArea != null && event.storageArea !== storage) return;

    if (event.key === null) {
      try {
        onChange({
          type: 'clear',
          key: null,
          chatId: null,
          siteId: normalizedSiteId,
          messages: [],
          event,
        });
      } catch {
        // Isolate subscriber errors
      }
      return;
    }

    const parsedKey = parseVirtualChatKey(event.key, { prefix });
    if (!parsedKey || parsedKey.siteId !== normalizedSiteId) return;

    const isRemoved = event.newValue === null || event.newValue === undefined;
    const record = isRemoved
      ? { valid: true, empty: true, updatedAt: null, messages: [] }
      : parsePersistedRecord(event.newValue, {
          expectedSiteId: normalizedSiteId,
          expectedChatId: parsedKey.chatId,
          expectedOrigin: resolvedOrigin,
          maxMessages: resolvedMaxMessages,
          maxTextUnits: resolvedMaxTextUnits,
          formatTime,
        });

    if (
      !isRemoved &&
      !record.valid &&
      (record.reason === 'origin-mismatch' ||
        record.reason === 'site-mismatch' ||
        record.reason === 'chat-mismatch')
    ) {
      return;
    }

    try {
      onChange({
        type: isRemoved ? 'remove' : 'update',
        key: event.key,
        chatId: parsedKey.chatId,
        siteId: normalizedSiteId,
        valid: record.valid,
        messages: record.messages.map(cloneMessage),
        updatedAt: record.updatedAt,
        event,
      });
    } catch {
      // Isolate subscriber errors
    }
  };

  let active = true;
  win.addEventListener('storage', handler);
  return () => {
    if (!active) return;
    active = false;
    try {
      win.removeEventListener('storage', handler);
    } catch {
      // Ignore detach errors on torn-down windows
    }
  };
}

/**
 * Pure factory creating a versioned, multi-tab-safe virtual colleague chat store with
 * graceful memory-only fallback on storage failure or quota exhaustion.
 */
export function createVirtualChatStore({
  storage,
  win = typeof window !== 'undefined' ? window : null,
  siteId = DEFAULT_SITE_ID,
  origin = '',
  maxMessages = MAX_LOCAL_MESSAGES,
  maxTextUnits = MAX_LOCAL_TEXT_UNITS,
  allowedChatIds = null,
  presets = null,
  now = () => Date.now(),
  idGenerator = null,
  formatTime = defaultFormatTime,
} = {}) {
  const hasExplicitStorage = storage !== undefined;
  const normalizedSiteId = normalizeSiteId(siteId);
  const resolvedOrigin = normalizeOrigin(origin || win?.location?.origin || '');
  const resolvedMaxMessages = resolvePositiveInt(maxMessages, MAX_LOCAL_MESSAGES);
  const resolvedMaxTextUnits = resolvePositiveInt(maxTextUnits, MAX_LOCAL_TEXT_UNITS);
  const allowedSet = allowedChatIds ? new Set(Array.from(allowedChatIds, (id) => String(id))) : null;
  const presetMap = new Map();
  if (Array.isArray(presets)) {
    for (const p of presets) {
      if (p && typeof p.id === 'string' && isValidVirtualChatId(p.id)) {
        presetMap.set(p.id, { ...p });
      }
    }
  }

  const instanceToken = createInstanceToken();
  let localSeq = 0;

  // Per-conversation caches & degradation tracking
  const cacheMap = new Map();          // chatId -> Message[]
  const pendingMemoryMap = new Map();  // chatId -> Message[] (written only in memory while storage failed)
  const updatedAtMap = new Map();      // chatId -> number | null
  const chatStatusMap = new Map();     // chatId -> { status, persisted, available, reason }
  let globalStorageError = '';

  function isChatAllowed(chatId) {
    if (!isValidVirtualChatId(chatId)) return false;
    if (allowedSet && !allowedSet.has(chatId)) return false;
    return true;
  }

  function getStorageKey(chatId) {
    if (!isChatAllowed(chatId)) return '';
    return buildVirtualChatKey({
      siteId: normalizedSiteId,
      chatId,
      prefix: VIRTUAL_CHAT_KEY_PREFIX,
    });
  }

  function getLiveStorage() {
    if (hasExplicitStorage) {
      if (
        storage &&
        typeof storage.getItem === 'function' &&
        typeof storage.setItem === 'function'
      ) {
        return { ok: true, storage, reason: '' };
      }
      return { ok: false, storage: null, reason: 'storage-unavailable' };
    }
    if (!win) {
      return { ok: false, storage: null, reason: 'storage-unavailable' };
    }
    try {
      const candidate = win.localStorage;
      if (
        candidate &&
        typeof candidate.getItem === 'function' &&
        typeof candidate.setItem === 'function'
      ) {
        return { ok: true, storage: candidate, reason: '' };
      }
      return { ok: false, storage: null, reason: 'storage-unavailable' };
    } catch (err) {
      return { ok: false, storage: null, reason: classifyStorageError(err, 'storage-unavailable') };
    }
  }

  function markChatDegraded(chatId, reason) {
    globalStorageError = reason;
    if (chatId) {
      chatStatusMap.set(chatId, {
        status: STORAGE_STATUS_MEMORY_ONLY,
        persisted: false,
        available: false,
        reason,
      });
    }
  }

  function markChatPersisted(chatId) {
    if (chatId) {
      chatStatusMap.set(chatId, {
        status: STORAGE_STATUS_PERSISTED,
        persisted: true,
        available: true,
        reason: '',
      });
    }
    if (pendingMemoryMap.size === 0) {
      globalStorageError = '';
    }
  }

  function readLivePersisted(chatId) {
    const key = getStorageKey(chatId);
    if (!key) {
      return { ok: false, key: '', raw: null, messages: [], updatedAt: null, reason: 'invalid-chat-id' };
    }
    const handle = getLiveStorage();
    if (!handle.ok) {
      markChatDegraded(chatId, handle.reason);
      return { ok: false, key, raw: null, messages: [], updatedAt: null, reason: handle.reason };
    }

    let raw = null;
    try {
      raw = handle.storage.getItem(key);
    } catch (err) {
      const reason = classifyStorageError(err, 'storage-read-failed');
      markChatDegraded(chatId, reason);
      return { ok: false, key, raw: null, messages: [], updatedAt: null, reason };
    }

    const parsed = parsePersistedRecord(raw, {
      expectedSiteId: normalizedSiteId,
      expectedChatId: chatId,
      expectedOrigin: resolvedOrigin,
      maxMessages: resolvedMaxMessages,
      maxTextUnits: resolvedMaxTextUnits,
      formatTime,
    });

    return {
      ok: true,
      key,
      raw,
      messages: parsed.messages,
      updatedAt: parsed.updatedAt,
      reason: parsed.valid ? '' : parsed.reason || '',
    };
  }

  function generateMessageId(createdAt) {
    localSeq += 1;
    if (typeof idGenerator === 'function') {
      const custom = String(idGenerator({ createdAt, seq: localSeq, instanceToken }) || '').trim();
      if (custom) return custom;
    }
    return `vchat-${createdAt}-${instanceToken}-${localSeq}`;
  }

  function buildStatusObject(chatId) {
    const key = chatId ? getStorageKey(chatId) : null;
    if (chatId) {
      const pending = pendingMemoryMap.get(chatId) || [];
      const existing = chatStatusMap.get(chatId);
      if (existing && existing.status === STORAGE_STATUS_MEMORY_ONLY) {
        return {
          status: STORAGE_STATUS_MEMORY_ONLY,
          persisted: false,
          available: false,
          reason: existing.reason,
          key,
          chatId,
          siteId: normalizedSiteId,
          origin: resolvedOrigin,
          schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
          memoryFallbackCount: pending.length,
        };
      }
      const handle = getLiveStorage();
      if (!handle.ok) {
        markChatDegraded(chatId, handle.reason);
        return {
          status: STORAGE_STATUS_MEMORY_ONLY,
          persisted: false,
          available: false,
          reason: handle.reason,
          key,
          chatId,
          siteId: normalizedSiteId,
          origin: resolvedOrigin,
          schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
          memoryFallbackCount: pending.length,
        };
      }
      if (!existing && key) {
        try {
          handle.storage.getItem(key);
        } catch (err) {
          const reason = classifyStorageError(err, 'storage-read-failed');
          markChatDegraded(chatId, reason);
          return {
            status: STORAGE_STATUS_MEMORY_ONLY,
            persisted: false,
            available: false,
            reason,
            key,
            chatId,
            siteId: normalizedSiteId,
            origin: resolvedOrigin,
            schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
            memoryFallbackCount: pending.length,
          };
        }
      }
      return {
        status: STORAGE_STATUS_PERSISTED,
        persisted: true,
        available: true,
        reason: '',
        key,
        chatId,
        siteId: normalizedSiteId,
        origin: resolvedOrigin,
        schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
        memoryFallbackCount: pending.length,
      };
    }

    // Store-wide status
    let totalFallback = 0;
    let firstDegradedReason = globalStorageError;
    for (const [cid, list] of pendingMemoryMap.entries()) {
      totalFallback += list.length;
      if (!firstDegradedReason) {
        firstDegradedReason = chatStatusMap.get(cid)?.reason || 'storage-write-failed';
      }
    }
    const handle = getLiveStorage();
    if (!handle.ok) {
      firstDegradedReason = firstDegradedReason || handle.reason;
    } else if (!firstDegradedReason) {
      try {
        handle.storage.getItem(`${VIRTUAL_CHAT_KEY_PREFIX}:${normalizedSiteId}:__probe__`);
      } catch (err) {
        firstDegradedReason = classifyStorageError(err, 'storage-read-failed');
        globalStorageError = firstDegradedReason;
      }
    }
    const isDegraded = Boolean(!handle.ok || totalFallback > 0 || firstDegradedReason);
    return {
      status: isDegraded ? STORAGE_STATUS_MEMORY_ONLY : STORAGE_STATUS_PERSISTED,
      persisted: !isDegraded,
      available: Boolean(handle.ok && !isDegraded),
      reason: isDegraded ? firstDegradedReason : '',
      key: null,
      chatId: null,
      siteId: normalizedSiteId,
      origin: resolvedOrigin,
      schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
      memoryFallbackCount: totalFallback,
    };
  }

  function getMessages(chatId) {
    if (!isChatAllowed(chatId)) return [];
    const live = readLivePersisted(chatId);
    const pending = pendingMemoryMap.get(chatId) || [];

    if (!live.ok) {
      const fallback = cacheMap.get(chatId) || pending;
      return fallback.map(cloneMessage);
    }

    const { messages } = mergeAndBoundMessages(live.messages, pending, resolvedMaxMessages);
    cacheMap.set(chatId, messages);
    if (live.updatedAt !== null) {
      const lastCreated = messages.length ? messages[messages.length - 1].createdAt : null;
      updatedAtMap.set(chatId, lastCreated != null ? Math.max(live.updatedAt, lastCreated) : live.updatedAt);
    } else if (messages.length) {
      updatedAtMap.set(chatId, messages[messages.length - 1].createdAt);
    }
    if (pending.length === 0 && chatStatusMap.get(chatId)?.status !== STORAGE_STATUS_MEMORY_ONLY) {
      markChatPersisted(chatId);
    }
    return messages.map(cloneMessage);
  }

  function appendMessage(chatId, text, meta = {}) {
    if (!isChatAllowed(chatId)) {
      const st = buildStatusObject(null);
      return {
        ok: false,
        persisted: false,
        storageStatus: st.status,
        reason: 'invalid-chat-id',
        message: null,
        messages: [],
        truncated: false,
        evictedCount: 0,
      };
    }

    const trimmed = String(text ?? '').trim();
    const normalizedText = normalizeLocalMessageText(trimmed, resolvedMaxTextUnits);
    if (!normalizedText) {
      const currentMessages = getMessages(chatId);
      const st = buildStatusObject(chatId);
      return {
        ok: false,
        persisted: false,
        storageStatus: st.status,
        reason: 'empty-message',
        message: null,
        messages: currentMessages,
        truncated: false,
        evictedCount: 0,
      };
    }

    const truncated = normalizedText.length < trimmed.length;
    const rawNow = Number.isFinite(meta?.createdAt) && meta.createdAt >= 0 ? meta.createdAt : Number(now());
    const createdAt = Number.isFinite(rawNow) ? rawNow : Date.now();
    const msgId =
      typeof meta?.id === 'string' && meta.id.trim()
        ? meta.id.trim()
        : generateMessageId(createdAt);
    const msgTime =
      typeof meta?.time === 'string' && meta.time.trim()
        ? meta.time.trim()
        : formatTime(createdAt);

    const newMessage = {
      id: msgId,
      text: normalizedText,
      time: msgTime,
      createdAt,
      role: LOCAL_MESSAGE_ROLE,
      source: LOCAL_MESSAGE_SOURCE,
    };

    const key = getStorageKey(chatId);
    const pending = pendingMemoryMap.get(chatId) || [];
    const live = readLivePersisted(chatId);

    if (!live.ok) {
      const base = cacheMap.get(chatId) || pending;
      const { messages, evictedCount } = mergeAndBoundMessages(base, [newMessage], resolvedMaxMessages);
      const nextPending = mergeAndBoundMessages(pending, [newMessage], resolvedMaxMessages).messages;
      cacheMap.set(chatId, messages);
      pendingMemoryMap.set(chatId, nextPending);
      updatedAtMap.set(chatId, createdAt);
      markChatDegraded(chatId, live.reason);

      return {
        ok: true,
        persisted: false,
        storageStatus: STORAGE_STATUS_MEMORY_ONLY,
        reason: live.reason,
        message: cloneMessage(newMessage),
        messages: messages.map(cloneMessage),
        truncated,
        evictedCount,
      };
    }

    // Live read-merge-write: union live persisted items + unsynced local memory items + new item
    const { messages: merged, evictedCount } = mergeAndBoundMessages(
      live.messages,
      [...pending, newMessage],
      resolvedMaxMessages,
    );

    const payload = {
      schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
      version: VIRTUAL_CHAT_SCHEMA_VERSION,
      siteId: normalizedSiteId,
      origin: resolvedOrigin,
      chatId,
      updatedAt: createdAt,
      messages: merged,
    };

    const handle = getLiveStorage();
    if (!handle.ok) {
      const nextPending = mergeAndBoundMessages(pending, [newMessage], resolvedMaxMessages).messages;
      cacheMap.set(chatId, merged);
      pendingMemoryMap.set(chatId, nextPending);
      updatedAtMap.set(chatId, createdAt);
      markChatDegraded(chatId, handle.reason);
      return {
        ok: true,
        persisted: false,
        storageStatus: STORAGE_STATUS_MEMORY_ONLY,
        reason: handle.reason,
        message: cloneMessage(newMessage),
        messages: merged.map(cloneMessage),
        truncated,
        evictedCount,
      };
    }

    try {
      handle.storage.setItem(key, JSON.stringify(payload));
      cacheMap.set(chatId, merged);
      pendingMemoryMap.delete(chatId);
      updatedAtMap.set(chatId, createdAt);
      markChatPersisted(chatId);

      return {
        ok: true,
        persisted: true,
        storageStatus: STORAGE_STATUS_PERSISTED,
        reason: '',
        message: cloneMessage(newMessage),
        messages: merged.map(cloneMessage),
        truncated,
        evictedCount,
      };
    } catch (err) {
      const reason = classifyStorageError(err, 'storage-write-failed');
      const nextPending = mergeAndBoundMessages(pending, [newMessage], resolvedMaxMessages).messages;
      cacheMap.set(chatId, merged);
      pendingMemoryMap.set(chatId, nextPending);
      updatedAtMap.set(chatId, createdAt);
      markChatDegraded(chatId, reason);

      return {
        ok: true,
        persisted: false,
        storageStatus: STORAGE_STATUS_MEMORY_ONLY,
        reason,
        message: cloneMessage(newMessage),
        messages: merged.map(cloneMessage),
        truncated,
        evictedCount,
      };
    }
  }

  function getStorageStatus(chatId = null) {
    if (chatId != null && !isChatAllowed(chatId)) {
      return {
        status: STORAGE_STATUS_MEMORY_ONLY,
        persisted: false,
        available: false,
        reason: 'invalid-chat-id',
        key: null,
        chatId: String(chatId),
        siteId: normalizedSiteId,
        origin: resolvedOrigin,
        schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
        memoryFallbackCount: 0,
      };
    }
    return buildStatusObject(chatId);
  }

  function getSummary(chatId) {
    const key = getStorageKey(chatId);
    const messages = getMessages(chatId);
    const st = getStorageStatus(chatId);
    const last = messages.length ? messages[messages.length - 1] : null;
    const updatedAt = updatedAtMap.get(chatId) ?? (last ? last.createdAt : null);

    return {
      chatId: String(chatId ?? ''),
      key: key || null,
      siteId: normalizedSiteId,
      origin: resolvedOrigin,
      schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
      messageCount: messages.length,
      maxMessages: resolvedMaxMessages,
      maxTextUnits: resolvedMaxTextUnits,
      lastMessage: last ? cloneMessage(last) : null,
      lastText: last ? last.text : '',
      lastTime: last ? last.time : '',
      updatedAt,
      storageStatus: st.status,
      persisted: st.persisted,
      reason: st.reason,
    };
  }

  /**
   * Composes the static preset opening message (never stored) followed by persisted user messages.
   */
  function getDisplayMessages(chatId, presetOverride = null) {
    if (!isChatAllowed(chatId)) return [];
    const preset = presetOverride || presetMap.get(chatId) || null;
    const userMessages = getMessages(chatId);
    if (!preset) return userMessages;

    const opening = {
      id: `preset:${chatId}`,
      author: String(preset.author || preset.name || ''),
      text: String(preset.text ?? ''),
      time: String(preset.time ?? ''),
      role: 'preset',
      source: 'static-template',
      isPreset: true,
    };
    return [opening, ...userMessages];
  }

  function clearConversation(chatId) {
    if (!isChatAllowed(chatId)) {
      return { ok: false, clearedStorage: false, reason: 'invalid-chat-id' };
    }
    cacheMap.delete(chatId);
    pendingMemoryMap.delete(chatId);
    updatedAtMap.delete(chatId);

    const key = getStorageKey(chatId);
    const handle = getLiveStorage();
    if (!handle.ok) {
      markChatDegraded(chatId, handle.reason);
      return { ok: true, clearedStorage: false, reason: handle.reason };
    }
    try {
      if (typeof handle.storage.removeItem === 'function') {
        handle.storage.removeItem(key);
      } else {
        handle.storage.setItem(
          key,
          JSON.stringify({
            schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
            version: VIRTUAL_CHAT_SCHEMA_VERSION,
            siteId: normalizedSiteId,
            origin: resolvedOrigin,
            chatId,
            updatedAt: Number(now()),
            messages: [],
          }),
        );
      }
      markChatPersisted(chatId);
      return { ok: true, clearedStorage: true, reason: '' };
    } catch (err) {
      const reason = classifyStorageError(err, 'storage-write-failed');
      markChatDegraded(chatId, reason);
      return { ok: true, clearedStorage: false, reason };
    }
  }

  function listKnownChatIds() {
    const ids = new Set();
    for (const id of cacheMap.keys()) ids.add(id);
    for (const id of pendingMemoryMap.keys()) ids.add(id);
    for (const id of presetMap.keys()) ids.add(id);

    const handle = getLiveStorage();
    if (handle.ok) {
      try {
        const len = Number(handle.storage.length);
        if (Number.isInteger(len) && len > 0 && typeof handle.storage.key === 'function') {
          for (let i = 0; i < len; i += 1) {
            const k = handle.storage.key(i);
            const parsed = parseVirtualChatKey(k, { prefix: VIRTUAL_CHAT_KEY_PREFIX });
            if (parsed && parsed.siteId === normalizedSiteId && isChatAllowed(parsed.chatId)) {
              ids.add(parsed.chatId);
            }
          }
        }
      } catch {
        // Ignore enumeration errors on restricted storage
      }
    }
    return Array.from(ids).sort();
  }

  function listConversations(presetsOverride = null) {
    const sourcePresets = Array.isArray(presetsOverride)
      ? presetsOverride
      : Array.from(presetMap.values());
    return sourcePresets
      .filter((p) => p && isChatAllowed(p.id))
      .map((p) => {
        const summary = getSummary(p.id);
        return {
          ...p,
          isLocal: true,
          preview: summary.lastMessage ? summary.lastText : p.preview,
          time: summary.lastMessage ? summary.lastTime : p.time,
          userMessageCount: summary.messageCount,
          storageStatus: summary.storageStatus,
          persisted: summary.persisted,
        };
      });
  }

  function storeSubscribeStorageSync(winOrOnChange, maybeOnChange) {
    const targetWin = typeof winOrOnChange === 'function' ? win : (winOrOnChange || win);
    const onChange = typeof winOrOnChange === 'function' ? winOrOnChange : maybeOnChange;
    if (typeof onChange !== 'function') return () => {};

    const handle = getLiveStorage();
    return subscribeStorageSync(
      targetWin,
      (detail) => {
        if (detail.type === 'clear') {
          for (const cid of Array.from(cacheMap.keys())) {
            const pending = pendingMemoryMap.get(cid) || [];
            if (pending.length) {
              cacheMap.set(cid, pending.map(cloneMessage));
            } else {
              cacheMap.delete(cid);
              updatedAtMap.delete(cid);
            }
          }
          onChange({
            ...detail,
            storageStatus: getStorageStatus(),
          });
          return;
        }

        const { chatId } = detail;
        if (!isChatAllowed(chatId)) return;

        const pending = pendingMemoryMap.get(chatId) || [];
        let syncedMessages = [];
        let syncedUpdatedAt = detail.updatedAt ?? null;

        if (detail.type === 'remove') {
          syncedMessages = pending.map(cloneMessage);
        } else {
          const live = readLivePersisted(chatId);
          const base = live.ok && live.raw !== null ? live.messages : detail.messages;
          syncedMessages = mergeAndBoundMessages(base, pending, resolvedMaxMessages).messages;
          if (live.ok && live.updatedAt !== null) {
            syncedUpdatedAt = live.updatedAt;
          }
        }

        cacheMap.set(chatId, syncedMessages);
        if (syncedUpdatedAt !== null) {
          updatedAtMap.set(chatId, syncedUpdatedAt);
        } else if (syncedMessages.length) {
          updatedAtMap.set(chatId, syncedMessages[syncedMessages.length - 1].createdAt);
        } else {
          updatedAtMap.delete(chatId);
        }

        const chatStatus = getStorageStatus(chatId);
        const summary = {
          chatId,
          key: detail.key,
          siteId: normalizedSiteId,
          origin: resolvedOrigin,
          schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
          messageCount: syncedMessages.length,
          maxMessages: resolvedMaxMessages,
          maxTextUnits: resolvedMaxTextUnits,
          lastMessage: syncedMessages.length ? cloneMessage(syncedMessages[syncedMessages.length - 1]) : null,
          lastText: syncedMessages.length ? syncedMessages[syncedMessages.length - 1].text : '',
          lastTime: syncedMessages.length ? syncedMessages[syncedMessages.length - 1].time : '',
          updatedAt: updatedAtMap.get(chatId) ?? null,
          storageStatus: chatStatus.status,
          persisted: chatStatus.persisted,
          reason: chatStatus.reason,
        };

        onChange({
          ...detail,
          messages: syncedMessages.map(cloneMessage),
          summary,
          storageStatus: chatStatus,
        });
      },
      {
        siteId: normalizedSiteId,
        origin: resolvedOrigin,
        prefix: VIRTUAL_CHAT_KEY_PREFIX,
        storage: handle.ok ? handle.storage : null,
        maxMessages: resolvedMaxMessages,
        maxTextUnits: resolvedMaxTextUnits,
        formatTime,
      },
    );
  }

  function getDiagnostics() {
    const overall = buildStatusObject(null);
    const chats = {};
    for (const cid of listKnownChatIds()) {
      const s = getSummary(cid);
      chats[cid] = {
        count: s.messageCount,
        storageStatus: s.storageStatus,
        persisted: s.persisted,
        reason: s.reason,
        updatedAt: s.updatedAt,
      };
    }
    return {
      schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
      keyPrefix: VIRTUAL_CHAT_KEY_PREFIX,
      siteId: normalizedSiteId,
      origin: resolvedOrigin,
      maxMessages: resolvedMaxMessages,
      maxTextUnits: resolvedMaxTextUnits,
      storageStatus: overall.status,
      persisted: overall.persisted,
      reason: overall.reason,
      memoryFallbackCount: overall.memoryFallbackCount,
      chats,
    };
  }

  return {
    schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
    keyPrefix: VIRTUAL_CHAT_KEY_PREFIX,
    siteId: normalizedSiteId,
    origin: resolvedOrigin,
    maxMessages: resolvedMaxMessages,
    maxTextUnits: resolvedMaxTextUnits,
    getStorageKey,
    appendMessage,
    getMessages,
    getDisplayMessages,
    getStorageStatus,
    getSummary,
    clearConversation,
    listKnownChatIds,
    listConversations,
    subscribeStorageSync: storeSubscribeStorageSync,
    getDiagnostics,
  };
}
