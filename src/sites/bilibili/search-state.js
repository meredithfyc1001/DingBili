import { resolveChannelUrl } from './urls.js';

export const DEFAULT_SEARCH_TIMEOUT_MS = 6000;
export const SEARCH_SORTS = Object.freeze(['综合排序', '最多播放', '最新发布', '最多弹幕', '最多收藏']);

/**
 * Extracts decoded search keyword (?keyword=... or ?q=...) from a location search string.
 */
export function readSearchKeyword(searchString = '') {
  const params = new URLSearchParams(String(searchString || ''));
  return params.get('keyword') || params.get('q') || '';
}

/**
 * Matches channel groups by keyword and resolves canonical https://www.bilibili.com/... links via a single entry point.
 */
export function matchChannelsByKeyword(channels, keyword) {
  const clean = String(keyword || '').trim().toLocaleLowerCase();
  if (!clean) return [];
  const matches = [];
  for (const c of channels || []) {
    if (!c) continue;
    const hay = `${c.name || ''} ${c.handle || ''} ${c.label || ''} ${c.id || ''}`.toLocaleLowerCase();
    if (!hay.includes(clean)) continue;
    const href = resolveChannelUrl(c);
    if (!href) continue;
    matches.push({ ...c, href });
  }
  return matches;
}

/**
 * Single-flight search sort/pagination state machine with timeout & retry tracking.
 */
export function createSearchActionState({ timeoutMs = DEFAULT_SEARCH_TIMEOUT_MS } = {}) {
  let pending = null;

  function canStartAction() {
    return !(pending && !pending.timedOut);
  }

  function startAction({
    kind,
    label = '',
    direction = '',
    beforeSig = '',
    beforePage = '1',
    beforeSort = '',
    now = Date.now(),
  } = {}) {
    if (!canStartAction()) return null;
    pending = {
      kind: kind === 'sort' ? 'sort' : 'page',
      label: String(label || ''),
      direction: String(direction || ''),
      beforeSig: String(beforeSig || ''),
      beforePage: String(beforePage || '1'),
      beforeSort: String(beforeSort || ''),
      startedAt: now,
      until: now + timeoutMs,
      timedOut: false,
      retryCount: 0,
    };
    return { ...pending };
  }

  function evaluate({ sig = '', page = '1', activeSort = '', rowCount = 0, now = Date.now() } = {}) {
    if (!pending) return { state: 'idle', pending: null };

    const confirmed =
      pending.kind === 'page'
        ? rowCount > 0 && (String(page || '1') !== pending.beforePage || String(sig || '') !== pending.beforeSig)
        : rowCount > 0 &&
          (String(sig || '') !== pending.beforeSig ||
            (Boolean(activeSort) && activeSort === pending.label && activeSort !== pending.beforeSort));

    if (confirmed) {
      pending = null;
      return { state: 'confirmed', pending: null };
    }

    if (now >= pending.until) {
      pending.timedOut = true;
      return { state: 'timeout', pending: { ...pending } };
    }

    return { state: 'pending', pending: { ...pending } };
  }

  function prepareRetry(now = Date.now()) {
    if (!pending || !pending.timedOut) return null;
    pending.timedOut = false;
    pending.retryCount += 1;
    pending.startedAt = now;
    pending.until = now + timeoutMs;
    return { ...pending };
  }

  function clear() {
    pending = null;
  }

  return {
    canStartAction,
    startAction,
    evaluate,
    prepareRetry,
    clear,
    getState: () => (pending ? { ...pending } : null),
  };
}
