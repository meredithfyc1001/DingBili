import { HOST_REPLY_ATTRS, THREAD_REPLY_ATTRS, inspectNativeReplyState } from './comment-editor.js';
import { safeImage } from './parsers.js';

export const PAGINATION_STATUSES = Object.freeze(['idle', 'loading', 'done', 'error', 'timeout']);
export const PUBLISH_STATUSES = Object.freeze(['confirmed', 'pending', 'failed', 'rejected', 'blocked']);
export const IDENTITY_CONFIDENCE = Object.freeze(['rpid', 'host-only', 'ambiguous']);
export const DEFAULT_PAGINATION_TIMEOUT_MS = 5000;
export const DEFAULT_PUBLISH_TIMEOUT_MS = 5000;

const ROOT_COMMENT_SELECTOR = 'bili-comment-renderer, .reply-item';
const SUB_COMMENT_SELECTOR = 'bili-comment-reply-renderer, .sub-reply-item';
const THREAD_CONTAINER_SELECTOR = 'bili-comment-thread-renderer, .reply-item';
const SHELL_IGNORE_SELECTOR = '.im-chat-panel, .dingbili-theme-shell';

const ROOT_CONTROL_SELECTOR =
  '[data-load-more-root], .load-more-comments, #continuations button, #continuations bili-text-button, .bottom-page .next, .reply-page-root .next';
const SUB_CONTROL_SELECTOR =
  '#view-more bili-text-button, #view-more button, .view-more .view-more-btn, [data-load-more-sub], #pagination-body bili-text-button, #pagination-body button, .reply-page .next';

const globalHostIdMap = new WeakMap();
let globalHostIdSeq = 0;

/**
 * Fallback shadow-DOM-piercing querySelectorAll.
 */
export function defaultDeepQueryAll(selector, root) {
  const out = [];
  if (!root?.querySelectorAll) return out;
  for (const el of root.querySelectorAll(selector)) out.push(el);
  for (const el of root.querySelectorAll('*')) {
    if (el.shadowRoot) out.push(...defaultDeepQueryAll(selector, el.shadowRoot));
  }
  return out;
}

/**
 * Returns a stable monotonic hostId for a DOM element using a WeakMap so elements without rpid
 * keep identity across rescans without relying on author name or duplicate comment text.
 */
export function getStableHostId(element) {
  if (!element || typeof element !== 'object') return '';
  let id = globalHostIdMap.get(element);
  if (!id) {
    globalHostIdSeq += 1;
    id = `host-${globalHostIdSeq}`;
    globalHostIdMap.set(element, id);
  }
  return id;
}

function safeCommentImage(src) {
  const raw = String(src || '').trim();
  if (!raw) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml)(;|,)/i.test(raw)) {
    return raw;
  }
  return safeImage(raw);
}

function isElementVisibleAndEnabled(el) {
  if (!el || el.isConnected === false || el.hidden || el.disabled) return false;
  if (el.hasAttribute?.('disabled') || el.getAttribute?.('aria-disabled') === 'true') return false;
  if (el.getAttribute?.('aria-hidden') === 'true') return false;
  if (el.classList?.contains?.('disabled')) return false;
  if (el.style?.display === 'none' || el.style?.visibility === 'hidden') return false;
  return true;
}

function isInsideShell(el) {
  if (!el?.closest) return false;
  if (el.closest('bili-comments, .im-native-comment-slot')) return false;
  return Boolean(el.closest(SHELL_IGNORE_SELECTOR));
}

function isInsideThread(el) {
  let cur = el;
  while (cur) {
    if (cur.matches?.('bili-comment-thread-renderer, #replies, .sub-reply-list')) return true;
    cur = cur.parentElement || cur.getRootNode?.()?.host || null;
  }
  return false;
}

function findOwningThreadContainer(el) {
  let cur = el;
  while (cur) {
    if (cur.matches?.(THREAD_CONTAINER_SELECTOR)) return cur;
    cur = cur.parentElement || cur.getRootNode?.()?.host || null;
  }
  return el || null;
}

function isEmojiImgNode(node) {
  if (!node || node.tagName !== 'IMG') return false;
  const alt = String(node.getAttribute?.('alt') || '').trim();
  if (node.classList?.contains?.('emoji') || node.hasAttribute?.('data-emoji')) return true;
  if (/^\[[^[\]\s]{1,20}\]$/.test(alt)) return true;
  const src = String(node.getAttribute?.('src') || node.src || '');
  if (/\/bfs\/emote\//i.test(src)) return true;
  return false;
}

function walkBodyTextAndEmojis(node, outText, outEmojis) {
  if (!node) return;
  if (node.nodeType === 3) {
    const val = String(node.textContent || '');
    outText.push(val);
    const matches = val.match(/\[[^[\]\s]{1,20}\]/g);
    if (matches) {
      for (const token of matches) outEmojis.push(token);
    }
    return;
  }
  if (node.nodeType !== 1) return;
  if (node.tagName === 'IMG') {
    const alt = String(node.getAttribute?.('alt') || '').trim();
    if (alt) {
      outText.push(alt);
      if (isEmojiImgNode(node)) {
        outEmojis.push(alt);
      }
    }
    return;
  }
  if (node.tagName === 'BR') {
    outText.push('\n');
    return;
  }
  if (node.hasAttribute?.('data-emoji') && (!node.childNodes || node.childNodes.length === 0)) {
    const token = String(node.getAttribute('data-emoji') || node.textContent || '').trim();
    if (token) {
      outText.push(token);
      outEmojis.push(token);
    }
    return;
  }
  const root = node.shadowRoot || node;
  const children = root.childNodes || [];
  if (children.length === 0) {
    const val = String(node.textContent || '');
    if (val) {
      outText.push(val);
      const matches = val.match(/\[[^[\]\s]{1,20}\]/g);
      if (matches) {
        for (const token of matches) outEmojis.push(token);
      }
    }
    return;
  }
  for (const child of children) {
    walkBodyTextAndEmojis(child, outText, outEmojis);
  }
}

/**
 * Extracts text (preserving inline emoji alt tokens) and ordered emoji tokens from a comment body element.
 */
export function extractEmojiTokens(bodyElement, fallbackText = '') {
  const textParts = [];
  const emojiTokens = [];
  if (bodyElement) {
    walkBodyTextAndEmojis(bodyElement, textParts, emojiTokens);
  } else if (fallbackText) {
    const raw = String(fallbackText);
    textParts.push(raw);
    const matches = raw.match(/\[[^[\]\s]{1,20}\]/g);
    if (matches) {
      for (const token of matches) emojiTokens.push(token);
    }
  }
  return {
    text: textParts.join('').trim(),
    emojis: emojiTokens,
  };
}

/**
 * Extracts non-emoji comment picture attachment URLs from a comment element.
 */
export function extractCommentImages(commentEl, { deepQueryAll = defaultDeepQueryAll } = {}) {
  if (!commentEl) return [];
  const root = commentEl.shadowRoot || commentEl;
  const seen = new Set();
  const images = [];

  const pushImg = (img) => {
    if (!img || isEmojiImgNode(img)) return;
    if (img.closest?.('#user-avatar, .user-avatar, .sub-user-avatar')) return;
    if (commentEl.matches?.('.reply-item') && img.closest?.('.sub-reply-list, .sub-reply-item')) return;
    const url = safeCommentImage(img.getAttribute?.('src') || img.src || img.getAttribute?.('data-src') || '');
    if (url && !seen.has(url)) {
      seen.add(url);
      images.push(url);
    }
  };

  for (const picHost of deepQueryAll(
    'bili-comment-pictures-renderer, .comment-pictures, .reply-pictures, [data-comment-pictures]',
    root,
  )) {
    if (commentEl.matches?.('.reply-item') && picHost.closest?.('.sub-reply-list, .sub-reply-item')) continue;
    for (const img of deepQueryAll('img', picHost.shadowRoot || picHost)) {
      pushImg(img);
    }
  }

  for (const img of deepQueryAll('img[data-comment-image], img.comment-image, img.reply-image', root)) {
    pushImg(img);
  }

  return images;
}

/**
 * Parses a historical quote belonging to a comment body (e.g. "回复 @xxx：..." or explicit DOM quote).
 * Never mutates or removes historical quote text; never infers rpid from author names.
 */
export function parseHistoricalQuote(rawText = '', explicitQuoteText = '') {
  const text = String(rawText || '').trim();
  const domQuote = String(explicitQuoteText || '').trim();
  const match = text.match(/^(回复\s*@?([^:：\n]+?)\s*[:：])\s*([\s\S]*)$/);

  if (!match && !domQuote) return null;

  if (match) {
    const rawPrefix = match[1];
    const targetName = match[2].trim();
    const bodyText = match[3].trim();
    return {
      rawPrefix,
      targetName,
      bodyText,
      quoteText: domQuote || rawPrefix,
      explicitDomQuote: Boolean(domQuote),
    };
  }

  const domMatch = domQuote.match(/^回复\s*@?([^:：\n]+?)(?:\s*[:：]|$)/);
  return {
    rawPrefix: domQuote,
    targetName: domMatch ? domMatch[1].trim() : '',
    bodyText: text,
    quoteText: domQuote,
    explicitDomQuote: true,
  };
}

/**
 * Builds a deterministic, video-scoped structured comment key.
 * Uses rpid when present; otherwise binds to WeakMap hostId (never author name or text).
 */
export function buildCommentKey({
  videoId = '',
  level = 'root',
  rpid = '',
  rootRpid = '',
  rootKey = '',
  hostId = '',
  floorIndex = 0,
  replyIndex = 0,
} = {}) {
  const v = String(videoId || '').trim() || 'unknown-video';
  const cleanRpid = String(rpid || '').trim();
  const cleanHostId = String(hostId || '').trim();

  if (level !== 'sub') {
    if (cleanRpid) return `${v}:root:rpid:${cleanRpid}`;
    if (cleanHostId) return `${v}:root:host:${cleanHostId}`;
    return `${v}:root:pos:${floorIndex}`;
  }

  const cleanRootRpid = String(rootRpid || '').trim();
  let rootPart = '';
  if (cleanRootRpid) {
    rootPart = `rpid:${cleanRootRpid}`;
  } else if (rootKey) {
    const prefix = `${v}:root:`;
    rootPart = String(rootKey).startsWith(prefix) ? String(rootKey).slice(prefix.length) : String(rootKey);
  } else {
    rootPart = `floor:${floorIndex}`;
  }

  if (cleanRpid) return `${v}:sub:${rootPart}:rpid:${cleanRpid}`;
  if (cleanHostId) return `${v}:sub:${rootPart}:host:${cleanHostId}`;
  return `${v}:sub:${rootPart}:pos:${replyIndex}`;
}

/**
 * Formats an honest pagination count label.
 * NEVER fabricates loadedCount as site total when knownTotal is null/unknown.
 */
export function formatPaginationLabel(paginationState, { unit = '条', includeStatus = false } = {}) {
  const loaded = Math.max(0, Number(paginationState?.loadedCount) || 0);
  const hasKnownTotal =
    typeof paginationState?.knownTotal === 'number' &&
    Number.isFinite(paginationState.knownTotal) &&
    paginationState.knownTotal >= 0;

  const base = hasKnownTotal ? `已加载 ${loaded} / ${paginationState.knownTotal} ${unit}` : `已加载 ${loaded} ${unit}`;
  if (!includeStatus) return base;

  const statusText = formatPaginationStatus(paginationState);
  return statusText ? `${base}（${statusText}）` : base;
}

/**
 * Formats concise human-readable status text for pagination state.
 */
export function formatPaginationStatus(paginationState) {
  const status = paginationState?.status || 'idle';
  if (status === 'loading') return '加载中…';
  if (status === 'done') return '已加载全部';
  if (status === 'timeout') return '加载超时，可重试';
  if (status === 'error') return paginationState?.errorReason ? `加载失败：${paginationState.errorReason}` : '加载失败，可重试';
  return '';
}

function readOwnAttr(el, names) {
  if (!el?.getAttribute) return '';
  for (const name of names) {
    const v = el.getAttribute(name);
    if (v != null && String(v).trim() !== '') return String(v).trim();
  }
  return '';
}

function parseNonNegativeInt(raw) {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : null;
  }
  const str = String(raw).trim();
  if (!str) return null;
  if (/^\d[\d,]*$/.test(str)) {
    const n = Number(str.replace(/,/g, ''));
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  }
  return null;
}

function findOwnReplyButton(commentEl, { deepQueryAll = defaultDeepQueryAll } = {}) {
  if (!commentEl) return null;
  const root = commentEl.shadowRoot || commentEl;
  const isLegacyRoot = Boolean(commentEl.matches?.('.reply-item'));

  const filterOwn = (el) => {
    if (!el || !isElementVisibleAndEnabled(el)) return false;
    if (isInsideShell(el)) return false;
    if (isLegacyRoot && el.closest?.('.sub-reply-list, .sub-reply-item')) return false;
    // Never pick a sub-reply's button when inspecting a root comment
    if (commentEl.tagName === 'BILI-COMMENT-RENDERER') {
      let cur = el;
      while (cur && cur !== root && cur !== commentEl) {
        if (cur.tagName === 'BILI-COMMENT-REPLY-RENDERER') return false;
        cur = cur.parentElement || cur.getRootNode?.()?.host || null;
      }
    }
    return true;
  };

  const explicit = deepQueryAll('[data-reply-btn], [data-action="reply"], #reply button, #reply bili-text-button, .reply-btn', root).find(
    (el) => filterOwn(el),
  );
  if (explicit) return explicit;

  const byText = deepQueryAll('button, bili-text-button, #reply', root).find(
    (el) => filterOwn(el) && String(el.textContent || '').trim() === '回复',
  );
  return byText || null;
}

function queryFirstOwn(commentEl, selector, { deepQueryAll = defaultDeepQueryAll } = {}) {
  if (!commentEl) return null;
  const root = commentEl.shadowRoot || commentEl;
  const isLegacyRoot = Boolean(commentEl.matches?.('.reply-item'));
  const candidates = deepQueryAll(selector, root);
  for (const el of candidates) {
    if (isInsideShell(el)) continue;
    if (isLegacyRoot && el.closest?.('.sub-reply-list, .sub-reply-item')) continue;
    return el;
  }
  return null;
}

/**
 * Finds the native load-more / next-page control for root comments on a <bili-comments> host.
 */
export function findRootPaginationControl(host, { deepQueryAll = defaultDeepQueryAll } = {}) {
  if (!host) return null;
  const root = host.shadowRoot || host;
  const candidates = deepQueryAll(ROOT_CONTROL_SELECTOR, root);
  for (const el of candidates) {
    if (isInsideShell(el) || !isElementVisibleAndEnabled(el)) continue;
    if (isInsideThread(el)) continue;
    const text = String(el.textContent || '').trim();
    if (
      el.hasAttribute?.('data-load-more-root') ||
      el.classList?.contains?.('load-more-comments') ||
      el.classList?.contains?.('next') ||
      /^(加载更多|查看更多|更多评论|下一页|下页)/.test(text)
    ) {
      return el;
    }
  }
  return null;
}

/**
 * Finds the native load-more / next-page control for sub-replies inside a thread container.
 */
export function findSubPaginationControl(threadContainer, { deepQueryAll = defaultDeepQueryAll } = {}) {
  if (!threadContainer) return null;
  const root = threadContainer.shadowRoot || threadContainer;
  const candidates = deepQueryAll(SUB_CONTROL_SELECTOR, root);
  for (const el of candidates) {
    if (isInsideShell(el) || !isElementVisibleAndEnabled(el)) continue;
    const text = String(el.textContent || '').trim();
    if (
      el.hasAttribute?.('data-load-more-sub') ||
      el.closest?.('#view-more, .view-more') ||
      /^(下一页|下页|查看更多|展开更多|加载更多|共\s*[\d,]+\s*条回复)/.test(text)
    ) {
      return el;
    }
  }
  return null;
}

function readRootHostMeta(host, { deepQueryAll = defaultDeepQueryAll } = {}) {
  if (!host) {
    return {
      knownTotal: null,
      hasMore: null,
      control: null,
      hasEndHint: false,
      errorReason: '',
    };
  }
  const root = host.shadowRoot || host;

  // Explicit total count (only when site provides a real numeric count; never fabricated)
  let knownTotal = parseNonNegativeInt(
    readOwnAttr(host, ['data-total-count', 'data-comment-total', 'data-root-total']),
  );
  if (knownTotal === null) {
    const countEl = deepQueryAll(
      'bili-comments-header-renderer #count, #comment-count, .total-reply, [data-comment-count]',
      root,
    ).find((el) => !isInsideShell(el));
    if (countEl) {
      const attrCount = parseNonNegativeInt(countEl.getAttribute?.('data-comment-count'));
      if (attrCount !== null) {
        knownTotal = attrCount;
      } else {
        const txt = String(countEl.textContent || '').trim();
        const m = txt.match(/(?:共\s*)?([\d,]+)(?:\s*条评论)?/);
        if (m && !/[万亿kKmM+]/.test(txt)) {
          knownTotal = parseNonNegativeInt(m[1]);
        }
      }
    }
  }

  const control = findRootPaginationControl(host, { deepQueryAll });

  const explicitHasMore = readOwnAttr(host, ['data-has-more', 'data-root-has-more']);
  const explicitNoMore = readOwnAttr(host, ['data-no-more', 'data-comments-end']);

  let hasEndHint =
    explicitHasMore === 'false' ||
    explicitHasMore === '0' ||
    explicitNoMore === '1' ||
    explicitNoMore === 'true';

  if (!hasEndHint) {
    const endEl = deepQueryAll('[data-comments-end="1"], .reply-end, #end, #continuations div, #continuations span, #continuations p, div, span, p', root).find(
      (el) => {
        if (isInsideShell(el) || el.hidden || el.style?.display === 'none') return false;
        if (isInsideThread(el)) return false;
        if (el.getAttribute?.('data-comments-end') === '1' || el.classList?.contains?.('reply-end')) return true;
        if ((el.children?.length || 0) === 0) {
          const t = String(el.textContent || '').trim();
          return t === '没有更多评论' || t === '没有更多了';
        }
        return false;
      },
    );
    hasEndHint = Boolean(endEl);
  }

  let errorReason = readOwnAttr(host, ['data-comments-error', 'data-root-error']);
  if (!errorReason) {
    const errEl = deepQueryAll('[data-comments-error], .comment-load-error, .comments-error', root).find(
      (el) => !isInsideShell(el) && !isInsideThread(el) && !el.hidden && el.style?.display !== 'none',
    );
    if (errEl) {
      errorReason = errEl.getAttribute?.('data-comments-error') || String(errEl.textContent || '').trim() || 'host-error';
    }
  }

  let hasMore = null;
  if (hasEndHint) {
    hasMore = false;
  } else if (explicitHasMore === 'true' || explicitHasMore === '1' || Boolean(control)) {
    hasMore = true;
  } else if (knownTotal === 0) {
    hasMore = false;
  }

  return {
    knownTotal,
    hasMore,
    control,
    hasEndHint,
    errorReason,
  };
}

function readSubFloorMeta(threadContainer, subCount, { deepQueryAll = defaultDeepQueryAll } = {}) {
  if (!threadContainer) {
    return {
      knownTotal: null,
      hasMore: false,
      control: null,
      hasEndHint: false,
      errorReason: '',
    };
  }
  const root = threadContainer.shadowRoot || threadContainer;

  let knownTotal = parseNonNegativeInt(readOwnAttr(threadContainer, ['data-reply-total', 'data-total-replies']));
  if (knownTotal === null) {
    const viewMore = deepQueryAll('#view-more, .view-more, [data-reply-total]', root).find((el) => !isInsideShell(el));
    if (viewMore) {
      const attrVal = parseNonNegativeInt(viewMore.getAttribute?.('data-reply-total'));
      if (attrVal !== null) {
        knownTotal = attrVal;
      } else {
        const m = String(viewMore.textContent || '').match(/共\s*([\d,]+)\s*条回复/);
        if (m) knownTotal = parseNonNegativeInt(m[1]);
      }
    }
  }

  const control = findSubPaginationControl(threadContainer, { deepQueryAll });

  const explicitHasMore = readOwnAttr(threadContainer, ['data-sub-has-more', 'data-has-more-replies']);
  const explicitNoMore = readOwnAttr(threadContainer, ['data-no-more-replies', 'data-sub-end']);

  let hasEndHint =
    explicitHasMore === 'false' ||
    explicitHasMore === '0' ||
    explicitNoMore === '1' ||
    explicitNoMore === 'true';

  if (!hasEndHint) {
    const endEl = deepQueryAll('[data-sub-end="1"], .sub-reply-end, #replies div, #replies span', root).find((el) => {
      if (isInsideShell(el) || el.hidden || el.style?.display === 'none') return false;
      if (el.getAttribute?.('data-sub-end') === '1' || el.classList?.contains?.('sub-reply-end')) return true;
      if ((el.children?.length || 0) === 0 && String(el.textContent || '').trim() === '没有更多回复') return true;
      return false;
    });
    hasEndHint = Boolean(endEl);
  }

  let errorReason = readOwnAttr(threadContainer, ['data-sub-error', 'data-replies-error']);
  if (!errorReason) {
    const errEl = deepQueryAll('[data-sub-error], .sub-reply-error, .reply-load-error', root).find(
      (el) => !isInsideShell(el) && !el.hidden && el.style?.display !== 'none',
    );
    if (errEl) {
      errorReason = errEl.getAttribute?.('data-sub-error') || String(errEl.textContent || '').trim() || 'sub-host-error';
    }
  }

  let hasMore = null;
  if (hasEndHint) {
    hasMore = false;
  } else if (explicitHasMore === 'true' || explicitHasMore === '1' || Boolean(control)) {
    hasMore = true;
  } else if (knownTotal !== null) {
    hasMore = subCount < knownTotal;
  } else {
    hasMore = false;
  }

  return {
    knownTotal,
    hasMore,
    control,
    hasEndHint,
    errorReason,
  };
}

function extractSingleCommentElement(
  el,
  {
    videoId = '',
    isRoot = true,
    floorIndex = 0,
    replyIndex = null,
    rootRpid = '',
    rootKey = '',
    threadContainer = null,
    deepQueryAll = defaultDeepQueryAll,
    getHostId = getStableHostId,
  } = {},
) {
  if (!el || isInsideShell(el)) return null;

  const nameEl = queryFirstOwn(el, '#user-name, .user-name, .sub-user-name', { deepQueryAll });
  const authorName = String(nameEl?.textContent || '').trim();
  const bodyEl = queryFirstOwn(el, '#contents, #content, .reply-content, .sub-reply-content', { deepQueryAll });
  const quoteEl = queryFirstOwn(el, '[data-historical-quote], .historical-quote, .reply-quote, blockquote', { deepQueryAll });
  const images = extractCommentImages(el, { deepQueryAll });
  const { text: rawBodyText, emojis } = extractEmojiTokens(bodyEl);

  if (!authorName || (!rawBodyText && images.length === 0)) {
    return null;
  }

  const contentText = rawBodyText || '[图片]';
  const explicitQuoteText = quoteEl && !bodyEl?.contains?.(quoteEl) ? String(quoteEl.textContent || '').trim() : '';
  const historicalQuote = parseHistoricalQuote(rawBodyText, explicitQuoteText);
  const bodyText = historicalQuote ? historicalQuote.bodyText : contentText;

  const container = threadContainer || findOwningThreadContainer(el);
  let rpid = readOwnAttr(el, ['rpid', 'data-rpid', 'data-id']);
  if (!rpid && isRoot && container && container !== el) {
    rpid = readOwnAttr(container, ['rpid', 'data-rpid', 'data-root-rpid']);
  }

  const resolvedRootRpid = isRoot
    ? rpid
    : readOwnAttr(el, ['data-root-rpid', 'root-rpid']) || String(rootRpid || '').trim();

  // NEVER infer parentRpid from author name or duplicate text — only explicit attributes
  const parentRpid = isRoot
    ? ''
    : readOwnAttr(el, ['data-parent-rpid', 'parent-rpid', 'data-reply-parent-rpid', 'data-target-rpid']);

  const hostId = getHostId(el);
  const replyButton = findOwnReplyButton(el, { deepQueryAll });
  const explicitAmbiguous =
    el.getAttribute?.('data-ambiguous') === '1' || el.getAttribute?.('data-identity-ambiguous') === 'true';

  let identityConfidence = 'ambiguous';
  if (!explicitAmbiguous) {
    if (rpid) {
      identityConfidence = 'rpid';
    } else if (hostId && replyButton) {
      identityConfidence = 'host-only';
    }
  }

  const commentKey = buildCommentKey({
    videoId,
    level: isRoot ? 'root' : 'sub',
    rpid,
    rootRpid: resolvedRootRpid,
    rootKey,
    hostId,
    floorIndex,
    replyIndex: replyIndex ?? 0,
  });

  const avatarContainer = queryFirstOwn(el, '#user-avatar, .user-avatar', { deepQueryAll });
  const avatarImg = avatarContainer ? queryFirstOwn(avatarContainer, 'img', { deepQueryAll }) : null;
  const profileLink = nameEl?.tagName === 'A' ? nameEl : nameEl?.querySelector?.('a') || avatarContainer;
  const profileHref = String(profileLink?.getAttribute?.('href') || profileLink?.href || '').trim();
  const handleMatch = profileHref.match(/space\.bilibili\.com\/(\d+)/);
  const timeEl = queryFirstOwn(el, '#pubdate, .reply-time, .sub-reply-time', { deepQueryAll });

  return {
    videoId: String(videoId || '').trim(),
    commentKey,
    id: commentKey,
    rpid,
    rootRpid: resolvedRootRpid,
    parentRpid,
    rootKey: isRoot ? commentKey : String(rootKey || ''),
    floorIndex,
    replyIndex: isRoot ? null : replyIndex,
    isRoot,
    isComment: true,
    authorName,
    authorHandle: handleMatch ? handleMatch[1] : '',
    profileHref,
    avatar: safeCommentImage(avatarImg?.getAttribute?.('src') || avatarImg?.src || ''),
    time: String(timeEl?.textContent || '').trim(),
    contentText,
    bodyText,
    images,
    emojis,
    historicalQuote,
    hostElement: el,
    threadContainer: container,
    replyButton,
    hostId,
    identityConfidence,
    domConnected: el.isConnected !== false,
    recycled: false,
  };
}

/**
 * Pure extractor: scans a <bili-comments> host (including nested open Shadow DOM)
 * and extracts structured root comments, sub-replies, and host pagination metadata.
 */
export function extractCommentRecordsFromHost(
  host,
  { videoId = '', deepQueryAll = defaultDeepQueryAll, getHostId = getStableHostId } = {},
) {
  const cleanVideoId = String(videoId || '').trim();
  const roots = [];
  const subRepliesByRootKey = new Map();
  const allRecords = [];
  const seenRootKeys = new Set();

  if (!host) {
    return {
      videoId: cleanVideoId,
      roots,
      subRepliesByRootKey,
      allRecords,
      rootMeta: readRootHostMeta(null, { deepQueryAll }),
    };
  }

  const scanRoot = host.shadowRoot || host;
  const rootElements = deepQueryAll(ROOT_COMMENT_SELECTOR, scanRoot);
  let floorIdx = 0;

  for (const rootEl of rootElements) {
    if (isInsideShell(rootEl) || rootEl.matches?.('.sub-reply-item')) continue;
    const container = findOwningThreadContainer(rootEl);
    const rootRecord = extractSingleCommentElement(rootEl, {
      videoId: cleanVideoId,
      isRoot: true,
      floorIndex: floorIdx,
      threadContainer: container,
      deepQueryAll,
      getHostId,
    });
    if (!rootRecord) continue;

    // Avoid duplicate extraction if the exact same key appears twice in one scan pass
    if (seenRootKeys.has(rootRecord.commentKey)) continue;
    seenRootKeys.add(rootRecord.commentKey);

    const subRoot = container?.shadowRoot || container;
    const subElements = subRoot ? deepQueryAll(SUB_COMMENT_SELECTOR, subRoot) : [];
    const subList = [];
    const seenSubKeys = new Set();
    let subIdx = 0;

    for (const subEl of subElements) {
      if (isInsideShell(subEl) || subEl === rootEl) continue;
      const subRecord = extractSingleCommentElement(subEl, {
        videoId: cleanVideoId,
        isRoot: false,
        floorIndex: floorIdx,
        replyIndex: subIdx,
        rootRpid: rootRecord.rpid,
        rootKey: rootRecord.commentKey,
        threadContainer: container,
        deepQueryAll,
        getHostId,
      });
      if (!subRecord) continue;
      if (seenSubKeys.has(subRecord.commentKey)) continue;
      seenSubKeys.add(subRecord.commentKey);
      subList.push(subRecord);
      subIdx += 1;
    }

    const subMeta = readSubFloorMeta(container, subList.length, { deepQueryAll });
    rootRecord.subReplies = subList;
    rootRecord.subMeta = subMeta;

    roots.push(rootRecord);
    subRepliesByRootKey.set(rootRecord.commentKey, subList);
    allRecords.push(rootRecord, ...subList);
    floorIdx += 1;
  }

  const rootMeta = readRootHostMeta(host, { deepQueryAll });
  if (rootMeta.hasMore === null && rootMeta.knownTotal !== null && roots.length < rootMeta.knownTotal) {
    rootMeta.hasMore = true;
  }

  // Detect shared replyButton across multiple rpid-less comments and downgrade to ambiguous
  const replyBtnOwners = new Map();
  for (const rec of allRecords) {
    if (!rec.replyButton) continue;
    const owners = replyBtnOwners.get(rec.replyButton) || [];
    owners.push(rec);
    replyBtnOwners.set(rec.replyButton, owners);
  }
  for (const owners of replyBtnOwners.values()) {
    if (owners.length > 1) {
      for (const rec of owners) {
        if (!rec.rpid) rec.identityConfidence = 'ambiguous';
      }
    }
  }

  return {
    videoId: cleanVideoId,
    roots,
    subRepliesByRootKey,
    allRecords,
    rootMeta,
  };
}

function createInitialPaginationState() {
  return {
    status: 'idle',
    loadedCount: 0,
    knownTotal: null,
    hasMore: null,
    pageCount: 0,
    actionCount: 0,
    retryCount: 0,
    errorReason: '',
  };
}

function clonePaginationState(state) {
  if (!state) return createInitialPaginationState();
  return {
    status: state.status,
    loadedCount: state.loadedCount,
    knownTotal: state.knownTotal,
    hasMore: state.hasMore,
    pageCount: state.pageCount,
    actionCount: state.actionCount,
    retryCount: state.retryCount,
    errorReason: state.errorReason,
  };
}

function cloneCommentRecord(rec) {
  if (!rec) return null;
  return {
    ...rec,
    images: [...(rec.images || [])],
    emojis: [...(rec.emojis || [])],
    historicalQuote: rec.historicalQuote ? { ...rec.historicalQuote } : null,
  };
}

function findNativePublishButton(box, deepQueryAll) {
  if (!box) return null;
  const root = box.shadowRoot || box;
  const explicit = deepQueryAll('#pub button, #pub bili-text-button, [data-pub-btn]', root).find(
    (el) => !isInsideShell(el) && el.isConnected !== false,
  );
  if (explicit) return explicit;
  return (
    deepQueryAll('button, bili-text-button', root).find((el) => {
      if (isInsideShell(el) || el.isConnected === false) return false;
      const t = String(el.textContent || '').trim();
      return t === '发布' || t === '发送';
    }) || null
  );
}

/**
 * Creates a P1-06 Bilibili Comments Manager coordinating:
 * - Structured comment/floor identity & virtual-scroll recycling preservation
 * - Independent two-level pagination (root + per-floor sub-replies) with single in-flight guards
 * - Monotonic videoToken / sessionToken / floorToken stale-callback race guards
 * - Reply target coordination & cross-video draft isolation with P1-05's comment-editor.js
 * - Honest 3-stage public comment publish delegation
 */
export function createCommentsManager({
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : globalThis,
  deepQueryAll = defaultDeepQueryAll,
  editorController = null,
  defaultTimeoutMs = DEFAULT_PAGINATION_TIMEOUT_MS,
  publishTimeoutMs = DEFAULT_PUBLISH_TIMEOUT_MS,
  getHost = null,
} = {}) {
  let boundEditorController = editorController || null;
  let sessionToken = 1;
  let videoToken = 0;
  let floorToken = 0;
  let activeVideoId = '';
  let activeFloorKey = '';
  let publishInFlight = false;

  const videoBuckets = new Map();
  const activeTimers = new Set();
  const activeFlightAborters = new Set();

  const metrics = {
    scanCount: 0,
    staleCallbackDiscardCount: 0,
    dedupHitCount: 0,
    recycledPreservedCount: 0,
    publishAttemptCount: 0,
    publishConfirmedCount: 0,
    publishBlockedCount: 0,
    publishFailedCount: 0,
    publishRejectedCount: 0,
  };

  function resolveHost(explicitHost = null) {
    if (explicitHost) return explicitHost;
    if (typeof getHost === 'function') return getHost() || null;
    return doc?.querySelector?.('bili-comments') || null;
  }

  function scheduleTimer(fn, ms) {
    const setT = win?.setTimeout || globalThis.setTimeout;
    const clearT = win?.clearTimeout || globalThis.clearTimeout;
    let id = null;
    const cancel = () => {
      if (id !== null) {
        clearT(id);
        id = null;
        activeTimers.delete(cancel);
      }
    };
    id = setT(() => {
      id = null;
      activeTimers.delete(cancel);
      fn();
    }, ms);
    activeTimers.add(cancel);
    return cancel;
  }

  function cancelAllTimers() {
    for (const cancel of [...activeTimers]) {
      try {
        cancel();
      } catch {
        // ignore
      }
    }
    activeTimers.clear();
  }

  function abortStaleFlights() {
    for (const checkAndAbort of [...activeFlightAborters]) {
      try {
        checkAndAbort();
      } catch {
        // ignore
      }
    }
  }

  function createVideoBucket(videoId) {
    return {
      videoId,
      rootOrder: [],
      rootsByKey: new Map(),
      subOrderByRoot: new Map(),
      subsByKey: new Map(),
      allByKey: new Map(),
      mainPagination: createInitialPaginationState(),
      subPagination: new Map(),
      inFlightMain: null,
      inFlightSub: new Map(),
      activeReplyTarget: null,
      draftText: '',
      lastPublishResult: null,
      rootHadControl: false,
      subHadControl: new Set(),
    };
  }

  function getOrCreateBucket(videoId) {
    const key = String(videoId || activeVideoId || '').trim();
    if (!key) return null;
    let bucket = videoBuckets.get(key);
    if (!bucket) {
      bucket = createVideoBucket(key);
      videoBuckets.set(key, bucket);
    }
    return bucket;
  }

  function getBucket(videoId = activeVideoId) {
    const key = String(videoId || activeVideoId || '').trim();
    return key ? videoBuckets.get(key) || null : null;
  }

  function getTokens() {
    return {
      sessionToken,
      videoToken,
      floorToken,
      activeVideoId,
      activeFloorKey,
    };
  }

  function isTokenCurrent(expected = {}) {
    if (expected.sessionToken !== undefined && expected.sessionToken !== sessionToken) return false;
    if (expected.videoToken !== undefined && expected.videoToken !== videoToken) return false;
    if (expected.floorToken !== undefined && expected.floorToken !== floorToken) return false;
    if (expected.videoId !== undefined && String(expected.videoId).trim() !== activeVideoId) return false;
    return true;
  }

  function isStale(reqSessionToken, reqVideoToken, reqFloorToken = undefined) {
    if (reqSessionToken !== sessionToken) return true;
    if (reqVideoToken !== videoToken) return true;
    if (reqFloorToken !== undefined && reqFloorToken !== floorToken) return true;
    return false;
  }

  function clearHostReplyMarkers(host) {
    if (!host) return;
    for (const attr of HOST_REPLY_ATTRS) host.removeAttribute?.(attr);
    const root = host.shadowRoot || host;
    for (const attr of THREAD_REPLY_ATTRS) {
      for (const el of deepQueryAll(`[${attr}]`, root)) {
        el.removeAttribute?.(attr);
      }
    }
  }

  function setActiveVideo(nextVideoId, { editorController: ctrl = null, preserveCache = true } = {}) {
    const cleanId = String(nextVideoId || '').trim();
    if (cleanId && cleanId === activeVideoId && videoToken > 0) {
      return { changed: false, ...getTokens() };
    }

    const prevBucket = getBucket(activeVideoId);
    if (prevBucket) {
      prevBucket.activeReplyTarget = null;
      prevBucket.inFlightMain = null;
      prevBucket.inFlightSub.clear();
      if (prevBucket.mainPagination.status === 'loading') {
        prevBucket.mainPagination.status = 'idle';
      }
      for (const subPg of prevBucket.subPagination.values()) {
        if (subPg.status === 'loading') subPg.status = 'idle';
      }
    }

    const activeCtrl = ctrl || boundEditorController;
    if (activeCtrl) {
      try {
        const st = activeCtrl.getState?.();
        if (st?.borrowed && (st?.activeReply || st?.nativeState?.hasActiveTarget)) {
          activeCtrl.cancelReply?.();
        }
      } catch {
        // ignore cleanup errors during video transition
      }
    }
    const host = resolveHost();
    if (host && activeVideoId && cleanId !== activeVideoId) {
      clearHostReplyMarkers(host);
    }

    publishInFlight = false;
    videoToken += 1;
    floorToken += 1;
    activeVideoId = cleanId;
    activeFloorKey = '';
    abortStaleFlights();
    cancelAllTimers();

    if (cleanId) {
      if (!preserveCache || !videoBuckets.has(cleanId)) {
        videoBuckets.set(cleanId, createVideoBucket(cleanId));
      }
    }

    return { changed: true, ...getTokens() };
  }

  function resetSession({ editorController: ctrl = null, clearCache = true, releaseEditor = false } = {}) {
    const activeCtrl = ctrl || boundEditorController;
    if (activeCtrl) {
      try {
        if (releaseEditor) {
          activeCtrl.release?.({ reason: 'comments-session-reset' });
        } else if (activeCtrl.getState?.()?.borrowed) {
          activeCtrl.cancelReply?.();
        }
      } catch {
        // ignore
      }
    }
    const host = resolveHost();
    if (host) clearHostReplyMarkers(host);

    publishInFlight = false;
    sessionToken += 1;
    videoToken += 1;
    floorToken += 1;
    activeVideoId = '';
    activeFloorKey = '';
    abortStaleFlights();
    cancelAllTimers();

    if (clearCache) {
      videoBuckets.clear();
    } else {
      for (const bucket of videoBuckets.values()) {
        bucket.activeReplyTarget = null;
        bucket.inFlightMain = null;
        bucket.inFlightSub.clear();
      }
    }

    return getTokens();
  }

  function resetPreviousFloorLoading(prevFloorKey) {
    if (!prevFloorKey) return;
    const bucket = getBucket(activeVideoId);
    if (!bucket) return;
    const subPg = bucket.subPagination.get(prevFloorKey);
    if (subPg && subPg.status === 'loading') {
      subPg.status = 'idle';
    }
    bucket.inFlightSub.delete(prevFloorKey);
  }

  function setActiveFloor(commentKey) {
    const cleanKey = String(commentKey || '').trim();
    const prevKey = activeFloorKey;
    floorToken += 1;
    activeFloorKey = cleanKey;
    abortStaleFlights();
    if (prevKey && prevKey !== cleanKey) resetPreviousFloorLoading(prevKey);
    return getTokens();
  }

  function leaveFloor() {
    const prevKey = activeFloorKey;
    floorToken += 1;
    activeFloorKey = '';
    abortStaleFlights();
    resetPreviousFloorLoading(prevKey);
    return getTokens();
  }

  function bindEditorController(controller) {
    boundEditorController = controller || null;
  }

  function guardAsyncCallback(fn, tokens = null) {
    const captured = tokens
      ? {
          sessionToken: tokens.sessionToken ?? sessionToken,
          videoToken: tokens.videoToken ?? videoToken,
          floorToken: tokens.floorToken,
        }
      : { sessionToken, videoToken };

    return (...args) => {
      if (isStale(captured.sessionToken, captured.videoToken, captured.floorToken)) {
        metrics.staleCallbackDiscardCount += 1;
        return { stale: true, applied: false, value: undefined };
      }
      const value = typeof fn === 'function' ? fn(...args) : undefined;
      return { stale: false, applied: true, value };
    };
  }

  async function runGuardedAsync(asyncFn, { scope = 'video' } = {}) {
    const reqSessionToken = sessionToken;
    const reqVideoToken = videoToken;
    const reqFloorToken = scope === 'floor' ? floorToken : undefined;
    try {
      const value = await asyncFn({
        sessionToken: reqSessionToken,
        videoToken: reqVideoToken,
        floorToken: reqFloorToken,
        isCurrent: () => !isStale(reqSessionToken, reqVideoToken, reqFloorToken),
      });
      if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
        metrics.staleCallbackDiscardCount += 1;
        return { ok: false, stale: true, discarded: true, value: undefined };
      }
      return { ok: true, stale: false, discarded: false, value };
    } catch (err) {
      if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
        metrics.staleCallbackDiscardCount += 1;
        return { ok: false, stale: true, discarded: true, error: null };
      }
      return { ok: false, stale: false, discarded: false, error: err };
    }
  }

  function ensureSubPagination(bucket, rootKey) {
    let st = bucket.subPagination.get(rootKey);
    if (!st) {
      st = createInitialPaginationState();
      bucket.subPagination.set(rootKey, st);
    }
    return st;
  }

  function scanComments({ host = null, videoId = activeVideoId } = {}) {
    const cleanVideoId = String(videoId || activeVideoId || '').trim();
    if (!cleanVideoId) {
      return {
        videoId: '',
        roots: [],
        subRepliesByRootKey: new Map(),
        mainPagination: createInitialPaginationState(),
        subPagination: {},
        stats: { addedRoots: 0, addedSubs: 0, recycledRoots: 0, recycledSubs: 0 },
      };
    }

    if (!activeVideoId) {
      setActiveVideo(cleanVideoId);
    }
    if (cleanVideoId !== activeVideoId) {
      // Do not mutate an inactive video from a stale scan
      metrics.staleCallbackDiscardCount += 1;
      return {
        videoId: cleanVideoId,
        stale: true,
        roots: [],
        subRepliesByRootKey: new Map(),
        mainPagination: createInitialPaginationState(),
        subPagination: {},
        stats: { addedRoots: 0, addedSubs: 0, recycledRoots: 0, recycledSubs: 0 },
      };
    }

    const bucket = getOrCreateBucket(cleanVideoId);
    const resolvedHost = resolveHost(host);
    metrics.scanCount += 1;

    const extracted = extractCommentRecordsFromHost(resolvedHost, {
      videoId: cleanVideoId,
      deepQueryAll,
      getHostId: getStableHostId,
    });

    const seenRootKeys = new Set();
    let addedRoots = 0;
    let addedSubs = 0;

    for (const liveRoot of extracted.roots) {
      const rootKey = liveRoot.commentKey;
      seenRootKeys.add(rootKey);

      const existingRoot = bucket.rootsByKey.get(rootKey);
      let floorIndex;
      if (existingRoot) {
        floorIndex = existingRoot.floorIndex;
        metrics.dedupHitCount += 1;
      } else {
        floorIndex = bucket.rootOrder.length;
        bucket.rootOrder.push(rootKey);
        addedRoots += 1;
      }

      const storedRoot = {
        ...liveRoot,
        floorIndex,
        domConnected: Boolean(liveRoot.hostElement?.isConnected !== false),
        recycled: false,
      };
      delete storedRoot.subReplies;
      delete storedRoot.subMeta;
      bucket.rootsByKey.set(rootKey, storedRoot);
      bucket.allByKey.set(rootKey, storedRoot);

      if (!bucket.subOrderByRoot.has(rootKey)) {
        bucket.subOrderByRoot.set(rootKey, []);
      }
      const subOrder = bucket.subOrderByRoot.get(rootKey);
      const seenSubKeys = new Set();

      for (const liveSub of liveRoot.subReplies || []) {
        const subKey = liveSub.commentKey;
        seenSubKeys.add(subKey);
        const existingSub = bucket.subsByKey.get(subKey);
        let replyIndex;
        if (existingSub) {
          replyIndex = existingSub.replyIndex;
          metrics.dedupHitCount += 1;
        } else {
          replyIndex = subOrder.length;
          subOrder.push(subKey);
          addedSubs += 1;
        }
        const storedSub = {
          ...liveSub,
          floorIndex,
          replyIndex,
          domConnected: Boolean(liveSub.hostElement?.isConnected !== false),
          recycled: false,
        };
        bucket.subsByKey.set(subKey, storedSub);
        bucket.allByKey.set(subKey, storedSub);
      }

      // Preserve confirmed sub-replies that were recycled out of the DOM
      for (const cachedSubKey of subOrder) {
        if (!seenSubKeys.has(cachedSubKey)) {
          const cachedSub = bucket.subsByKey.get(cachedSubKey);
          if (cachedSub && !cachedSub.recycled) {
            cachedSub.domConnected = false;
            cachedSub.recycled = true;
            metrics.recycledPreservedCount += 1;
          }
        }
      }

      // Update per-floor sub pagination metadata independently
      const subPg = ensureSubPagination(bucket, rootKey);
      const subMeta = liveRoot.subMeta;
      subPg.loadedCount = subOrder.length;
      if (subMeta.knownTotal !== null) {
        subPg.knownTotal = subMeta.knownTotal;
      }
      if (subMeta.control) {
        bucket.subHadControl.add(rootKey);
      }
      if (subPg.loadedCount > 0 && subPg.pageCount === 0) {
        subPg.pageCount = 1;
      }

      if (subMeta.hasEndHint) {
        subPg.hasMore = false;
        if (subPg.status === 'idle') subPg.status = 'done';
      } else if (subMeta.control) {
        subPg.hasMore = true;
      } else if (subPg.knownTotal !== null) {
        subPg.hasMore = subPg.loadedCount < subPg.knownTotal;
        if (!subPg.hasMore && subPg.status === 'idle') {
          subPg.status = 'done';
        }
      } else if (subMeta.hasMore !== null) {
        subPg.hasMore = subMeta.hasMore;
        if (subPg.hasMore === false && subPg.status === 'idle' && bucket.subHadControl.has(rootKey)) {
          subPg.status = 'done';
        }
      }
    }

    // Preserve confirmed root comments (and their sub-replies) whose DOM elements were recycled
    let recycledRoots = 0;
    let recycledSubs = 0;
    for (const cachedRootKey of bucket.rootOrder) {
      const cachedRoot = bucket.rootsByKey.get(cachedRootKey);
      if (!cachedRoot) continue;
      if (!seenRootKeys.has(cachedRootKey)) {
        if (!cachedRoot.recycled) {
          cachedRoot.domConnected = false;
          cachedRoot.recycled = true;
          metrics.recycledPreservedCount += 1;
        }
        recycledRoots += 1;
        for (const cachedSubKey of bucket.subOrderByRoot.get(cachedRootKey) || []) {
          const cachedSub = bucket.subsByKey.get(cachedSubKey);
          if (cachedSub && !cachedSub.recycled) {
            cachedSub.domConnected = false;
            cachedSub.recycled = true;
            metrics.recycledPreservedCount += 1;
          }
          if (cachedSub?.recycled) recycledSubs += 1;
        }
      } else {
        for (const cachedSubKey of bucket.subOrderByRoot.get(cachedRootKey) || []) {
          if (bucket.subsByKey.get(cachedSubKey)?.recycled) recycledSubs += 1;
        }
      }
    }

    // Update main (root) pagination metadata — NEVER fabricate knownTotal from loadedCount
    const mainPg = bucket.mainPagination;
    const rootMeta = extracted.rootMeta;
    mainPg.loadedCount = bucket.rootOrder.length;
    if (rootMeta.knownTotal !== null) {
      mainPg.knownTotal = rootMeta.knownTotal;
    }
    if (rootMeta.control) {
      bucket.rootHadControl = true;
    }
    if (mainPg.loadedCount > 0 && mainPg.pageCount === 0) {
      mainPg.pageCount = 1;
    }

    if (rootMeta.hasEndHint) {
      mainPg.hasMore = false;
      if (mainPg.status === 'idle') mainPg.status = 'done';
    } else if (rootMeta.control || rootMeta.hasMore === true) {
      mainPg.hasMore = true;
    } else if (rootMeta.knownTotal !== null) {
      if (mainPg.loadedCount < rootMeta.knownTotal) {
        mainPg.hasMore = true;
      } else if (rootMeta.knownTotal === 0) {
        mainPg.hasMore = false;
        if (mainPg.status === 'idle') mainPg.status = 'done';
      }
    }

    return {
      videoId: cleanVideoId,
      roots: getComments(cleanVideoId),
      subRepliesByRootKey: buildSubMapSnapshot(bucket),
      mainPagination: clonePaginationState(mainPg),
      subPagination: buildSubPaginationSnapshot(bucket),
      stats: {
        addedRoots,
        addedSubs,
        recycledRoots,
        recycledSubs,
      },
      _rootMeta: rootMeta,
    };
  }

  function buildSubMapSnapshot(bucket) {
    const out = new Map();
    if (!bucket) return out;
    for (const rootKey of bucket.rootOrder) {
      const subKeys = bucket.subOrderByRoot.get(rootKey) || [];
      out.set(
        rootKey,
        subKeys.map((k) => cloneCommentRecord(bucket.subsByKey.get(k))).filter(Boolean),
      );
    }
    return out;
  }

  function buildSubPaginationSnapshot(bucket) {
    const out = {};
    if (!bucket) return out;
    for (const [rootKey, pg] of bucket.subPagination.entries()) {
      out[rootKey] = clonePaginationState(pg);
    }
    return out;
  }

  function getComments(videoId = activeVideoId) {
    const bucket = getBucket(videoId);
    if (!bucket) return [];
    return bucket.rootOrder
      .map((rootKey) => {
        const root = bucket.rootsByKey.get(rootKey);
        if (!root) return null;
        const subKeys = bucket.subOrderByRoot.get(rootKey) || [];
        return {
          ...cloneCommentRecord(root),
          subReplies: subKeys.map((k) => cloneCommentRecord(bucket.subsByKey.get(k))).filter(Boolean),
          subPagination: clonePaginationState(bucket.subPagination.get(rootKey)),
        };
      })
      .filter(Boolean);
  }

  function getSubReplies(rootCommentKey, videoId = activeVideoId) {
    const bucket = getBucket(videoId);
    if (!bucket) return [];
    const subKeys = bucket.subOrderByRoot.get(String(rootCommentKey || '')) || [];
    return subKeys.map((k) => cloneCommentRecord(bucket.subsByKey.get(k))).filter(Boolean);
  }

  function getCommentByKey(commentKey, videoId = activeVideoId) {
    const bucket = getBucket(videoId);
    if (!bucket) return null;
    const rec = bucket.allByKey.get(String(commentKey || ''));
    return rec ? cloneCommentRecord(rec) : null;
  }

  function getCommentByRpid(rpid, videoId = activeVideoId) {
    const target = String(rpid || '').trim();
    if (!target) return null;
    const bucket = getBucket(videoId);
    if (!bucket) return null;
    for (const rec of bucket.allByKey.values()) {
      if (rec.rpid && rec.rpid === target) {
        return cloneCommentRecord(rec);
      }
    }
    return null;
  }

  function getThread(rootCommentKey, videoId = activeVideoId) {
    const bucket = getBucket(videoId);
    const key = String(rootCommentKey || '');
    if (!bucket || !bucket.rootsByKey.has(key)) return null;
    const root = cloneCommentRecord(bucket.rootsByKey.get(key));
    const replies = getSubReplies(key, videoId);
    const pagination = clonePaginationState(bucket.subPagination.get(key));
    return {
      root,
      replies,
      pagination,
      paginationLabel: formatPaginationLabel(pagination),
    };
  }

  function getRootPaginationState(videoId = activeVideoId) {
    const bucket = getBucket(videoId);
    return clonePaginationState(bucket?.mainPagination);
  }

  function getSubPaginationState(commentKey, videoId = activeVideoId) {
    const bucket = getBucket(videoId);
    return clonePaginationState(bucket?.subPagination.get(String(commentKey || '')));
  }

  function getPaginationState(videoId = activeVideoId) {
    const bucket = getBucket(videoId);
    return {
      main: clonePaginationState(bucket?.mainPagination),
      sub: buildSubPaginationSnapshot(bucket),
    };
  }

  function evaluateExplicitTriggerResult(rawResult) {
    if (!rawResult || typeof rawResult !== 'object') return null;
    if (rawResult.status === 'error' || rawResult.ok === false && rawResult.status !== 'timeout') {
      return { kind: 'error', reason: String(rawResult.errorReason || rawResult.reason || rawResult.error || 'host-error') };
    }
    if (rawResult.status === 'timeout' || rawResult.timedOut === true) {
      return { kind: 'timeout', reason: String(rawResult.errorReason || rawResult.reason || 'load-timeout') };
    }
    if (rawResult.status === 'done' || rawResult.done === true || rawResult.hasMore === false) {
      return {
        kind: 'done',
        knownTotal: parseNonNegativeInt(rawResult.knownTotal),
        addedCount: typeof rawResult.addedCount === 'number' ? rawResult.addedCount : null,
      };
    }
    if (rawResult.waitForDom === false || typeof rawResult.addedCount === 'number') {
      return {
        kind: 'loaded',
        addedCount: Number(rawResult.addedCount) || 0,
        hasMore: typeof rawResult.hasMore === 'boolean' ? rawResult.hasMore : null,
        knownTotal: parseNonNegativeInt(rawResult.knownTotal),
      };
    }
    return null;
  }

  async function runPaginationRequest({
    level,
    commentKey = '',
    trigger = null,
    timeoutMs = defaultTimeoutMs,
    pollIntervalMs = 40,
    host = null,
    isRetry = false,
    bindToFloorToken = false,
  }) {
    const bucket = getBucket(activeVideoId);
    if (!bucket) {
      return {
        ok: false,
        stale: false,
        inFlight: false,
        actionTriggered: false,
        reason: 'no-active-video',
        state: createInitialPaginationState(),
      };
    }

    const reqSessionToken = sessionToken;
    const reqVideoToken = videoToken;
    const reqFloorToken =
      level === 'sub' && (bindToFloorToken || (activeFloorKey && activeFloorKey === commentKey))
        ? floorToken
        : undefined;

    let pgState;
    let floorRecord = null;
    if (level === 'main') {
      pgState = bucket.mainPagination;
      if (bucket.inFlightMain || pgState.status === 'loading') {
        return {
          ok: false,
          stale: false,
          inFlight: true,
          actionTriggered: false,
          reason: 'already-loading',
          state: clonePaginationState(pgState),
        };
      }
      if (!isRetry && pgState.status === 'done' && pgState.hasMore === false) {
        return {
          ok: true,
          done: true,
          stale: false,
          inFlight: false,
          actionTriggered: false,
          reason: 'already-done',
          state: clonePaginationState(pgState),
        };
      }
    } else {
      const cleanKey = String(commentKey || '').trim();
      floorRecord = bucket.rootsByKey.get(cleanKey) || null;
      if (!floorRecord) {
        return {
          ok: false,
          stale: false,
          inFlight: false,
          actionTriggered: false,
          reason: 'floor-not-found',
          state: createInitialPaginationState(),
        };
      }
      pgState = ensureSubPagination(bucket, cleanKey);
      if (bucket.inFlightSub.has(cleanKey) || pgState.status === 'loading') {
        return {
          ok: false,
          stale: false,
          inFlight: true,
          actionTriggered: false,
          reason: 'already-loading',
          state: clonePaginationState(pgState),
        };
      }
      if (!isRetry && pgState.status === 'done' && pgState.hasMore === false) {
        return {
          ok: true,
          done: true,
          stale: false,
          inFlight: false,
          actionTriggered: false,
          reason: 'already-done',
          state: clonePaginationState(pgState),
        };
      }
    }

    const resolvedHost = resolveHost(host);

    // Prepare native action trigger if caller didn't pass one
    let actionFn = typeof trigger === 'function' ? trigger : null;
    if (!actionFn) {
      if (level === 'main') {
        const rootCtrl = findRootPaginationControl(resolvedHost, { deepQueryAll });
        if (rootCtrl) {
          actionFn = () => {
            rootCtrl.click();
          };
        } else if (resolvedHost && win) {
          actionFn = () => {
            if (typeof win.scrollTo === 'function') {
              const targetY = Math.max(
                doc?.documentElement?.scrollHeight || 0,
                doc?.body?.scrollHeight || 0,
                (win.scrollY || 0) + (win.innerHeight || 800),
              );
              win.scrollTo(0, targetY);
            } else if (typeof resolvedHost.scrollIntoView === 'function') {
              resolvedHost.scrollIntoView({ block: 'end' });
            }
            if (typeof win.dispatchEvent === 'function' && typeof globalThis.Event === 'function') {
              win.dispatchEvent(new globalThis.Event('scroll'));
            }
          };
        } else {
          pgState.status = 'error';
          pgState.errorReason = 'native-root-control-missing';
          return {
            ok: false,
            stale: false,
            inFlight: false,
            actionTriggered: false,
            reason: 'native-root-control-missing',
            state: clonePaginationState(pgState),
          };
        }
      } else {
        const container = floorRecord.threadContainer;
        if (!container || container.isConnected === false) {
          pgState.status = 'error';
          pgState.errorReason = 'floor-host-disconnected';
          return {
            ok: false,
            stale: false,
            inFlight: false,
            actionTriggered: false,
            reason: 'floor-host-disconnected',
            state: clonePaginationState(pgState),
          };
        }
        const subCtrl = findSubPaginationControl(container, { deepQueryAll });
        if (!subCtrl) {
          if (pgState.knownTotal !== null && pgState.loadedCount < pgState.knownTotal) {
            pgState.status = 'error';
            pgState.errorReason = 'native-sub-control-missing';
            return {
              ok: false,
              stale: false,
              inFlight: false,
              actionTriggered: false,
              reason: 'native-sub-control-missing',
              state: clonePaginationState(pgState),
            };
          }
          pgState.status = 'done';
          pgState.hasMore = false;
          pgState.errorReason = '';
          return {
            ok: true,
            done: true,
            stale: false,
            inFlight: false,
            actionTriggered: false,
            reason: 'no-more-sub-replies',
            state: clonePaginationState(pgState),
          };
        }
        actionFn = () => {
          subCtrl.click();
        };
      }
    }

    const beforeCount = pgState.loadedCount;
    const hadSubControlBefore =
      level === 'sub' ? Boolean(findSubPaginationControl(floorRecord.threadContainer, { deepQueryAll })) : false;

    // Enter loading state and increment exact single-action counters
    pgState.status = 'loading';
    pgState.errorReason = '';
    pgState.actionCount += 1;
    if (isRetry) pgState.retryCount += 1;

    const flightMarker = { reqSessionToken, reqVideoToken, reqFloorToken };
    if (level === 'main') bucket.inFlightMain = flightMarker;
    else bucket.inFlightSub.set(commentKey, flightMarker);

    const releaseFlight = () => {
      if (level === 'main') {
        if (bucket.inFlightMain === flightMarker) bucket.inFlightMain = null;
      } else if (bucket.inFlightSub.get(commentKey) === flightMarker) {
        bucket.inFlightSub.delete(commentKey);
      }
    };

    const checkDomProgress = () => {
      if (!resolvedHost) return { progressed: false, done: false, error: '', addedCount: 0 };
      const scanRes = scanComments({ host: resolvedHost, videoId: bucket.videoId });
      if (scanRes.stale) return { stale: true };

      if (level === 'main') {
        const afterCount = bucket.rootOrder.length;
        const addedCount = Math.max(0, afterCount - beforeCount);
        const rootMeta = scanRes._rootMeta || readRootHostMeta(resolvedHost, { deepQueryAll });
        if (rootMeta.errorReason) {
          return { progressed: false, done: false, error: rootMeta.errorReason, addedCount };
        }
        if (addedCount > 0) {
          return {
            progressed: true,
            done: rootMeta.hasEndHint || rootMeta.hasMore === false,
            error: '',
            addedCount,
            hasMore: rootMeta.hasEndHint ? false : rootMeta.hasMore,
          };
        }
        if (rootMeta.hasEndHint || rootMeta.hasMore === false) {
          return { progressed: false, done: true, error: '', addedCount: 0, hasMore: false };
        }
        return { progressed: false, done: false, error: '', addedCount: 0 };
      }

      const subOrder = bucket.subOrderByRoot.get(commentKey) || [];
      const afterCount = subOrder.length;
      const addedCount = Math.max(0, afterCount - beforeCount);
      const container = bucket.rootsByKey.get(commentKey)?.threadContainer || floorRecord.threadContainer;
      const subMeta = readSubFloorMeta(container, afterCount, { deepQueryAll });
      if (subMeta.errorReason) {
        return { progressed: false, done: false, error: subMeta.errorReason, addedCount };
      }
      if (addedCount > 0) {
        const isDone =
          subMeta.hasEndHint ||
          subMeta.hasMore === false ||
          (pgState.knownTotal !== null && afterCount >= pgState.knownTotal && !subMeta.control);
        return {
          progressed: true,
          done: isDone,
          error: '',
          addedCount,
          hasMore: isDone ? false : subMeta.hasMore,
        };
      }
      const controlVanished = hadSubControlBefore && !subMeta.control;
      if (subMeta.hasEndHint || (controlVanished && (pgState.knownTotal === null || afterCount >= pgState.knownTotal))) {
        return { progressed: false, done: true, error: '', addedCount: 0, hasMore: false };
      }
      return { progressed: false, done: false, error: '', addedCount: 0 };
    };

    const effectiveTimeout = Math.max(10, Number(timeoutMs) || defaultTimeoutMs);
    const effectivePoll = Math.max(5, Math.min(Number(pollIntervalMs) || 40, effectiveTimeout));

    return new Promise((resolve) => {
      let settled = false;
      let cancelTimeout = null;
      let cancelPoll = null;

      const abortIfStale = () => {
        if (settled) return;
        if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
          finishStale();
        }
      };
      activeFlightAborters.add(abortIfStale);

      const finish = (result) => {
        if (settled) return;
        settled = true;
        activeFlightAborters.delete(abortIfStale);
        if (cancelTimeout) cancelTimeout();
        if (cancelPoll) cancelPoll();
        releaseFlight();
        resolve(result);
      };

      const finishStale = () => {
        if (settled) return;
        metrics.staleCallbackDiscardCount += 1;
        finish({
          ok: false,
          stale: true,
          inFlight: false,
          actionTriggered: true,
          reason:
            reqFloorToken !== undefined && reqFloorToken !== floorToken && reqVideoToken === videoToken && reqSessionToken === sessionToken
              ? 'stale-floor-token'
              : 'stale-callback',
          state: null,
        });
      };

      cancelTimeout = scheduleTimer(() => {
        if (settled) return;
        if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
          finishStale();
          return;
        }
        // Final check before declaring timeout
        const finalCheck = checkDomProgress();
        if (finalCheck.stale) {
          finishStale();
          return;
        }
        if (finalCheck.error) {
          pgState.status = 'error';
          pgState.errorReason = finalCheck.error;
          finish({
            ok: false,
            stale: false,
            timedOut: false,
            actionTriggered: true,
            reason: finalCheck.error,
            state: clonePaginationState(pgState),
          });
          return;
        }
        if (finalCheck.progressed) {
          pgState.pageCount += 1;
          pgState.errorReason = '';
          if (finalCheck.done) {
            pgState.status = 'done';
            pgState.hasMore = false;
          } else {
            pgState.status = 'idle';
            if (typeof finalCheck.hasMore === 'boolean') pgState.hasMore = finalCheck.hasMore;
          }
          finish({
            ok: true,
            done: pgState.status === 'done',
            stale: false,
            addedCount: finalCheck.addedCount,
            actionTriggered: true,
            state: clonePaginationState(pgState),
          });
          return;
        }
        if (finalCheck.done) {
          pgState.status = 'done';
          pgState.hasMore = false;
          pgState.errorReason = '';
          finish({
            ok: true,
            done: true,
            stale: false,
            addedCount: 0,
            actionTriggered: true,
            state: clonePaginationState(pgState),
          });
          return;
        }

        pgState.status = 'timeout';
        pgState.errorReason = 'load-timeout';
        finish({
          ok: false,
          stale: false,
          timedOut: true,
          actionTriggered: true,
          reason: 'load-timeout',
          state: clonePaginationState(pgState),
        });
      }, effectiveTimeout);

      const pollForDom = () => {
        if (settled) return;
        if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
          finishStale();
          return;
        }
        const check = checkDomProgress();
        if (check.stale) {
          finishStale();
          return;
        }
        if (check.error) {
          pgState.status = 'error';
          pgState.errorReason = check.error;
          finish({
            ok: false,
            stale: false,
            timedOut: false,
            actionTriggered: true,
            reason: check.error,
            state: clonePaginationState(pgState),
          });
          return;
        }
        if (check.progressed) {
          pgState.pageCount += 1;
          pgState.errorReason = '';
          if (check.done) {
            pgState.status = 'done';
            pgState.hasMore = false;
          } else {
            pgState.status = 'idle';
            if (typeof check.hasMore === 'boolean') pgState.hasMore = check.hasMore;
          }
          finish({
            ok: true,
            done: pgState.status === 'done',
            stale: false,
            addedCount: check.addedCount,
            actionTriggered: true,
            state: clonePaginationState(pgState),
          });
          return;
        }
        if (check.done) {
          pgState.status = 'done';
          pgState.hasMore = false;
          pgState.errorReason = '';
          finish({
            ok: true,
            done: true,
            stale: false,
            addedCount: 0,
            actionTriggered: true,
            state: clonePaginationState(pgState),
          });
          return;
        }
        cancelPoll = scheduleTimer(pollForDom, effectivePoll);
      };

      let rawPromise;
      try {
        rawPromise = Promise.resolve(
          actionFn({
            host: resolvedHost,
            threadContainer: floorRecord?.threadContainer || null,
            videoId: bucket.videoId,
            commentKey,
            state: clonePaginationState(pgState),
            isRetry,
          }),
        );
      } catch (err) {
        rawPromise = Promise.reject(err);
      }

      rawPromise
        .then((rawResult) => {
          if (settled) return;
          if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
            finishStale();
            return;
          }

          const explicit = evaluateExplicitTriggerResult(rawResult);
          if (explicit) {
            if (explicit.kind === 'error') {
              pgState.status = 'error';
              pgState.errorReason = explicit.reason;
              finish({
                ok: false,
                stale: false,
                actionTriggered: true,
                reason: explicit.reason,
                state: clonePaginationState(pgState),
              });
              return;
            }
            if (explicit.kind === 'timeout') {
              pgState.status = 'timeout';
              pgState.errorReason = explicit.reason;
              finish({
                ok: false,
                stale: false,
                timedOut: true,
                actionTriggered: true,
                reason: explicit.reason,
                state: clonePaginationState(pgState),
              });
              return;
            }
            if (resolvedHost) {
              scanComments({ host: resolvedHost, videoId: bucket.videoId });
            }
            if (explicit.knownTotal !== null) {
              pgState.knownTotal = explicit.knownTotal;
            }
            const domAdded = Math.max(0, pgState.loadedCount - beforeCount);
            const addedCount = explicit.addedCount !== null ? Math.max(domAdded, explicit.addedCount) : domAdded;
            if (addedCount > 0) {
              pgState.pageCount += 1;
            }
            if (explicit.kind === 'done') {
              pgState.status = 'done';
              pgState.hasMore = false;
              pgState.errorReason = '';
              finish({
                ok: true,
                done: true,
                stale: false,
                addedCount,
                actionTriggered: true,
                state: clonePaginationState(pgState),
              });
              return;
            }
            pgState.status = explicit.hasMore === false ? 'done' : 'idle';
            if (explicit.hasMore !== null) pgState.hasMore = explicit.hasMore;
            pgState.errorReason = '';
            finish({
              ok: true,
              done: pgState.status === 'done',
              stale: false,
              addedCount,
              actionTriggered: true,
              state: clonePaginationState(pgState),
            });
            return;
          }

          // Check DOM immediately after trigger resolves, then poll until change/end/timeout
          pollForDom();
        })
        .catch((err) => {
          if (settled) return;
          if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
            finishStale();
            return;
          }
          const msg = err?.message || String(err || 'host-error');
          pgState.status = 'error';
          pgState.errorReason = msg;
          finish({
            ok: false,
            stale: false,
            actionTriggered: true,
            reason: msg,
            state: clonePaginationState(pgState),
          });
        });
    });
  }

  function loadMoreRoot(options = {}) {
    return runPaginationRequest({ ...options, level: 'main', isRetry: Boolean(options.isRetry) });
  }

  function retryRoot(options = {}) {
    return runPaginationRequest({ ...options, level: 'main', isRetry: true });
  }

  function loadMoreSub(commentKey, options = {}) {
    return runPaginationRequest({ ...options, level: 'sub', commentKey, isRetry: Boolean(options.isRetry) });
  }

  function retrySub(commentKey, options = {}) {
    return runPaginationRequest({ ...options, level: 'sub', commentKey, isRetry: true });
  }

  function selectReplyTarget({
    videoId = activeVideoId,
    commentKey = '',
    rpid = '',
    editorController: ctrl = null,
  } = {}) {
    const cleanVideoId = String(videoId || activeVideoId || '').trim();
    if (!activeVideoId || (cleanVideoId && cleanVideoId !== activeVideoId)) {
      return {
        ok: false,
        stale: true,
        reason: 'video-mismatch',
        delegatedCount: 0,
        target: null,
      };
    }

    const bucket = getBucket(activeVideoId);
    if (!bucket) {
      return {
        ok: false,
        stale: false,
        reason: 'video-cache-empty',
        delegatedCount: 0,
        target: null,
      };
    }

    // NEVER infer a unique reply target by authorName or comment text alone
    const cleanKey = String(commentKey || '').trim();
    const cleanRpid = String(rpid || '').trim();
    if (!cleanKey && !cleanRpid) {
      return {
        ok: false,
        stale: false,
        reason: 'ambiguous-target-no-key',
        delegatedCount: 0,
        target: null,
      };
    }

    let record = cleanKey ? bucket.allByKey.get(cleanKey) || null : null;
    if (!record && cleanRpid) {
      for (const candidate of bucket.allByKey.values()) {
        if (candidate.rpid && candidate.rpid === cleanRpid) {
          record = candidate;
          break;
        }
      }
    }

    if (!record) {
      return {
        ok: false,
        stale: false,
        reason: 'comment-not-found',
        delegatedCount: 0,
        target: null,
      };
    }

    if (record.identityConfidence === 'ambiguous') {
      return {
        ok: false,
        stale: false,
        reason: 'ambiguous-identity',
        delegatedCount: 0,
        target: null,
      };
    }

    // Re-scan if rpid-backed element was re-created in DOM
    if (record.identityConfidence === 'rpid' && (!record.replyButton || record.replyButton.isConnected === false)) {
      scanComments({ videoId: activeVideoId });
      record = bucket.allByKey.get(record.commentKey) || record;
    }

    if (!record.hostElement || record.hostElement.isConnected === false) {
      return {
        ok: false,
        stale: false,
        reason: 'host-disconnected',
        delegatedCount: 0,
        target: null,
      };
    }

    if (!record.replyButton || record.replyButton.isConnected === false) {
      return {
        ok: false,
        stale: false,
        reason: 'reply-button-disconnected',
        delegatedCount: 0,
        target: null,
      };
    }

    const activeCtrl = ctrl || boundEditorController;
    if (!activeCtrl || !activeCtrl.getState?.()?.borrowed) {
      return {
        ok: false,
        stale: false,
        reason: 'editor-not-mounted',
        delegatedCount: 0,
        target: null,
      };
    }

    const enterRes = activeCtrl.enterReplyTarget({
      commentId: record.commentKey,
      rpid: record.rpid || '',
      name: record.authorName,
      snippet: record.bodyText || record.contentText,
      threadContainer: record.threadContainer,
      replyButton: record.replyButton,
    });

    if (!enterRes?.ok) {
      return {
        ok: false,
        stale: false,
        reason: enterRes?.reason || 'editor-enter-reply-failed',
        delegatedCount: enterRes?.delegatedCount || 0,
        target: null,
        editorResult: enterRes,
      };
    }

    const target = {
      videoId: activeVideoId,
      videoToken,
      sessionToken,
      commentKey: record.commentKey,
      rpid: record.rpid || enterRes.nativeState?.targetRpid || '',
      rootRpid: record.rootRpid || '',
      parentRpid: record.parentRpid || '',
      floorIndex: record.floorIndex,
      authorName: record.authorName,
      isRoot: record.isRoot,
      identityConfidence: record.identityConfidence,
      hostId: record.hostId,
      threadContainer: record.threadContainer,
    };
    bucket.activeReplyTarget = target;

    return {
      ok: true,
      stale: false,
      reused: Boolean(enterRes.reused),
      delegatedCount: enterRes.delegatedCount || 0,
      target: { ...target, threadContainer: undefined },
      editorResult: enterRes,
    };
  }

  function cancelReplyTarget({ editorController: ctrl = null } = {}) {
    const bucket = getBucket(activeVideoId);
    if (bucket) {
      bucket.activeReplyTarget = null;
    }

    const activeCtrl = ctrl || boundEditorController;
    if (!activeCtrl) {
      const host = resolveHost();
      if (host) clearHostReplyMarkers(host);
      return {
        ok: true,
        confirmed: true,
        alreadyClear: true,
        sendBlocked: false,
        delegatedCount: 0,
      };
    }

    const cancelRes = activeCtrl.cancelReply();
    const host = resolveHost();
    if (host) clearHostReplyMarkers(host);

    return {
      ok: Boolean(cancelRes?.ok),
      confirmed: Boolean(cancelRes?.confirmed),
      alreadyClear: Boolean(cancelRes?.alreadyClear),
      sendBlocked: Boolean(cancelRes?.sendBlocked),
      delegatedCount: cancelRes?.delegatedCount || 0,
      editorResult: cancelRes,
    };
  }

  function getActiveReplyTarget(videoId = activeVideoId) {
    const bucket = getBucket(videoId);
    if (!bucket?.activeReplyTarget) return null;
    return { ...bucket.activeReplyTarget, threadContainer: undefined };
  }

  function recordVideoDraft(videoId, draftText) {
    const cleanId = String(videoId || '').trim();
    if (!cleanId || cleanId !== activeVideoId) {
      metrics.staleCallbackDiscardCount += 1;
      return { ok: false, stale: true };
    }
    const bucket = getOrCreateBucket(cleanId);
    bucket.draftText = String(draftText ?? '');
    return { ok: true, stale: false, videoId: cleanId, draftText: bucket.draftText };
  }

  function getVideoDraft(videoId = activeVideoId) {
    const cleanId = String(videoId || '').trim();
    if (!cleanId) return '';
    return videoBuckets.get(cleanId)?.draftText || '';
  }

  async function submitPublicComment({
    editorController: ctrl = null,
    expectedTarget = undefined,
    expectedVideoId = undefined,
    expectedVideoToken = undefined,
    expectedSessionToken = undefined,
    triggerSubmit = null,
    waitForConfirmation = null,
    timeoutMs = publishTimeoutMs,
  } = {}) {
    metrics.publishAttemptCount += 1;

    const activeCtrl = ctrl || boundEditorController;
    const editorState = activeCtrl?.getState?.() || null;
    const host = resolveHost();
    const liveNative =
      activeCtrl?.inspectNativeState?.() || (host ? inspectNativeReplyState(host, { deepAll: deepQueryAll }) : null);

    const enteredEditor = Boolean(
      activeCtrl
        ? editorState?.borrowed && liveNative && (liveNative.inlineBox || liveNative.topBox)
        : host && liveNative && (liveNative.inlineBox || liveNative.topBox),
    );

    const bucket = getBucket(activeVideoId);
    const currentReply = bucket?.activeReplyTarget || null;

    let isTopLevel;
    let expectedRpid = '';
    let expectedCommentKey = '';
    let expectedThreadContainer = null;

    if (expectedTarget === null || expectedTarget?.isTopLevel === true) {
      isTopLevel = true;
    } else if (expectedTarget && typeof expectedTarget === 'object') {
      expectedRpid = String(expectedTarget.rpid || '').trim();
      expectedCommentKey = String(expectedTarget.commentKey || '').trim();
      expectedThreadContainer = expectedTarget.threadContainer || null;
      isTopLevel = !expectedRpid && !expectedCommentKey && expectedTarget.isTopLevel !== false;
    } else if (currentReply || editorState?.activeReply) {
      isTopLevel = false;
      expectedRpid = String(currentReply?.rpid || editorState?.activeReply?.rpid || '').trim();
      expectedCommentKey = String(currentReply?.commentKey || editorState?.activeReply?.commentId || '').trim();
      expectedThreadContainer = currentReply?.threadContainer || null;
    } else {
      isTopLevel = true;
    }

    const makeBlocked = (reason, targetRpid = expectedRpid) => {
      metrics.publishBlockedCount += 1;
      const res = {
        enteredEditor,
        clickedNativeAction: false,
        siteConfirmedPublish: 'blocked',
        targetRpid: String(targetRpid || ''),
        isTopLevel,
        callbackCount: 0,
        reason,
      };
      if (bucket) bucket.lastPublishResult = res;
      return res;
    };

    // Guard 1: stale session/video token or videoId mismatch
    if (expectedSessionToken !== undefined && expectedSessionToken !== sessionToken) {
      metrics.staleCallbackDiscardCount += 1;
      return makeBlocked('stale-session-token');
    }
    if (expectedVideoToken !== undefined && expectedVideoToken !== videoToken) {
      metrics.staleCallbackDiscardCount += 1;
      return makeBlocked('stale-video-token');
    }
    if (expectedVideoId !== undefined && String(expectedVideoId).trim() !== activeVideoId) {
      metrics.staleCallbackDiscardCount += 1;
      return makeBlocked('stale-video-id');
    }

    // Guard 2: editor must be entered/borrowed
    if (!enteredEditor) {
      return makeBlocked('editor-not-ready');
    }

    // Guard 3: send-blocked check (unconfirmed cancel or explicit host/dock block marker)
    const domSendBlocked =
      host?.getAttribute?.('data-dingbili-send-blocked') === '1' ||
      Boolean(doc?.querySelector?.('.im-native-comment-dock[data-dingbili-send-blocked="1"]'));
    if (editorState?.sendBlocked || domSendBlocked) {
      return makeBlocked('editor-send-blocked', expectedRpid || liveNative?.targetRpid || '');
    }

    // Guard 4: single in-flight publish guard
    if (publishInFlight) {
      return makeBlocked('publish-in-flight');
    }

    // Guard 5: target confirmation — refuse if native target does not match expected top-level or floor target
    if (isTopLevel) {
      if (liveNative?.hasActiveTarget || editorState?.activeReply || currentReply) {
        return makeBlocked('target-mismatch-expected-top-level', liveNative?.targetRpid || '');
      }
    } else {
      if (!liveNative?.hasActiveTarget) {
        return makeBlocked('target-mismatch-no-native-target');
      }
      if (expectedRpid && liveNative.targetRpid && expectedRpid !== liveNative.targetRpid) {
        return makeBlocked('target-mismatch-rpid');
      }
      if (expectedCommentKey && editorState?.activeReply?.commentId && expectedCommentKey !== editorState.activeReply.commentId) {
        return makeBlocked('target-mismatch-comment-key');
      }
      if (expectedThreadContainer && liveNative.threadEl && expectedThreadContainer !== liveNative.threadEl) {
        return makeBlocked('target-mismatch-thread');
      }
      if (activeCtrl?.confirmReplyTarget) {
        const confirmed = activeCtrl.confirmReplyTarget();
        if (!confirmed.matches) {
          return makeBlocked('target-mismatch');
        }
      }
    }

    const resolvedTargetRpid = isTopLevel ? '' : String(expectedRpid || liveNative?.targetRpid || '');
    const activeBox = isTopLevel ? liveNative?.topBox : liveNative?.inlineBox || liveNative?.topBox;

    // Resolve Stage 2 submit action
    let nativeTrigger = typeof triggerSubmit === 'function' ? triggerSubmit : null;
    if (!nativeTrigger) {
      const pubBtn = findNativePublishButton(activeBox, deepQueryAll);
      if (!pubBtn || pubBtn.disabled || pubBtn.hasAttribute?.('disabled')) {
        return makeBlocked('native-publish-button-unavailable', resolvedTargetRpid);
      }
      nativeTrigger = () => {
        pubBtn.click();
        return { clicked: true, callbackCount: 1 };
      };
    }

    const reqSessionToken = sessionToken;
    const reqVideoToken = videoToken;
    publishInFlight = true;

    let callbackCount = 0;
    let triggerOutcome = null;

    try {
      triggerOutcome = await nativeTrigger({
        host,
        activeBox,
        targetRpid: resolvedTargetRpid,
        isTopLevel,
        videoId: activeVideoId,
      });
      callbackCount =
        typeof triggerOutcome?.callbackCount === 'number' && triggerOutcome.callbackCount >= 0
          ? triggerOutcome.callbackCount
          : 1;
    } catch (err) {
      publishInFlight = false;
      metrics.publishFailedCount += 1;
      const failRes = {
        enteredEditor: true,
        clickedNativeAction: true,
        siteConfirmedPublish: 'failed',
        targetRpid: resolvedTargetRpid,
        isTopLevel,
        callbackCount: Math.max(1, callbackCount),
        reason: err?.message || String(err || 'native-submit-error'),
      };
      if (!isStale(reqSessionToken, reqVideoToken) && bucket) {
        bucket.lastPublishResult = failRes;
      }
      return failRes;
    }

    if (isStale(reqSessionToken, reqVideoToken)) {
      publishInFlight = false;
      metrics.staleCallbackDiscardCount += 1;
      return {
        enteredEditor: true,
        clickedNativeAction: true,
        siteConfirmedPublish: 'failed',
        stale: true,
        targetRpid: resolvedTargetRpid,
        isTopLevel,
        callbackCount,
        reason: 'stale-after-submit',
      };
    }

    // Allow triggerOutcome itself to report immediate host rejection or failure
    if (triggerOutcome && typeof triggerOutcome === 'object') {
      if (triggerOutcome.rejected === true || triggerOutcome.status === 'rejected') {
        publishInFlight = false;
        metrics.publishRejectedCount += 1;
        const rejRes = {
          enteredEditor: true,
          clickedNativeAction: true,
          siteConfirmedPublish: 'rejected',
          targetRpid: resolvedTargetRpid,
          isTopLevel,
          callbackCount,
          reason: String(triggerOutcome.reason || 'host-rejected'),
        };
        if (bucket) bucket.lastPublishResult = rejRes;
        return rejRes;
      }
      if (triggerOutcome.ok === false || triggerOutcome.status === 'failed' || triggerOutcome.status === 'error') {
        publishInFlight = false;
        metrics.publishFailedCount += 1;
        const failRes = {
          enteredEditor: true,
          clickedNativeAction: true,
          siteConfirmedPublish: 'failed',
          targetRpid: resolvedTargetRpid,
          isTopLevel,
          callbackCount,
          reason: String(triggerOutcome.reason || 'host-failed'),
        };
        if (bucket) bucket.lastPublishResult = failRes;
        return failRes;
      }
    }

    // Stage 3: Honest site confirmation
    let siteConfirmedPublish = 'pending';
    let reason = 'awaiting-site-confirmation';
    let timedOut = false;

    if (typeof waitForConfirmation === 'function') {
      const effectiveTimeout = Math.max(10, Number(timeoutMs) || publishTimeoutMs);
      const confirmOutcome = await new Promise((resolve) => {
        let settled = false;
        let cancelTimer = null;
        const abortIfStale = () => {
          if (settled) return;
          if (isStale(reqSessionToken, reqVideoToken)) {
            settled = true;
            activeFlightAborters.delete(abortIfStale);
            if (cancelTimer) cancelTimer();
            resolve({ status: 'failed', stale: true, reason: 'stale-during-confirmation' });
          }
        };
        activeFlightAborters.add(abortIfStale);

        cancelTimer = scheduleTimer(() => {
          if (settled) return;
          settled = true;
          activeFlightAborters.delete(abortIfStale);
          resolve({ status: 'failed', timedOut: true, reason: 'confirmation-timeout' });
        }, effectiveTimeout);

        Promise.resolve()
          .then(() =>
            waitForConfirmation({
              host,
              activeBox,
              targetRpid: resolvedTargetRpid,
              isTopLevel,
              videoId: activeVideoId,
              triggerOutcome,
            }),
          )
          .then((val) => {
            if (settled) return;
            settled = true;
            activeFlightAborters.delete(abortIfStale);
            if (cancelTimer) cancelTimer();
            resolve(val);
          })
          .catch((err) => {
            if (settled) return;
            settled = true;
            activeFlightAborters.delete(abortIfStale);
            if (cancelTimer) cancelTimer();
            resolve({ status: 'failed', reason: err?.message || String(err || 'confirmation-error') });
          });
      });

      if (isStale(reqSessionToken, reqVideoToken)) {
        publishInFlight = false;
        metrics.staleCallbackDiscardCount += 1;
        return {
          enteredEditor: true,
          clickedNativeAction: true,
          siteConfirmedPublish: 'failed',
          stale: true,
          targetRpid: resolvedTargetRpid,
          isTopLevel,
          callbackCount,
          reason: 'stale-during-confirmation',
        };
      }

      if (confirmOutcome === true) {
        siteConfirmedPublish = 'confirmed';
        reason = 'site-confirmed';
      } else if (confirmOutcome === false || confirmOutcome == null) {
        siteConfirmedPublish = 'failed';
        reason = 'site-not-confirmed';
      } else if (typeof confirmOutcome === 'object') {
        timedOut = Boolean(confirmOutcome.timedOut);
        if (confirmOutcome.status === 'confirmed' || confirmOutcome.confirmed === true) {
          siteConfirmedPublish = 'confirmed';
          reason = String(confirmOutcome.reason || 'site-confirmed');
        } else if (confirmOutcome.status === 'rejected' || confirmOutcome.rejected === true) {
          siteConfirmedPublish = 'rejected';
          reason = String(confirmOutcome.reason || 'site-rejected');
        } else if (confirmOutcome.status === 'pending') {
          siteConfirmedPublish = 'pending';
          reason = String(confirmOutcome.reason || 'awaiting-site-confirmation');
        } else {
          siteConfirmedPublish = 'failed';
          reason = String(confirmOutcome.reason || (timedOut ? 'confirmation-timeout' : 'site-failed'));
        }
      }
    } else {
      // Inspect observable host publish status if present; otherwise honestly report 'pending'
      const hostPubStatus =
        readOwnAttr(activeBox, ['data-publish-status']) || readOwnAttr(host, ['data-publish-status']);
      if (hostPubStatus === 'confirmed') {
        siteConfirmedPublish = 'confirmed';
        reason = 'host-status-confirmed';
      } else if (hostPubStatus === 'rejected') {
        siteConfirmedPublish = 'rejected';
        reason = readOwnAttr(activeBox, ['data-publish-reason']) || readOwnAttr(host, ['data-publish-reason']) || 'host-rejected';
      } else if (hostPubStatus === 'failed' || hostPubStatus === 'error') {
        siteConfirmedPublish = 'failed';
        reason = readOwnAttr(activeBox, ['data-publish-reason']) || readOwnAttr(host, ['data-publish-reason']) || 'host-failed';
      } else {
        siteConfirmedPublish = 'pending';
        reason = 'awaiting-site-confirmation';
      }
    }

    publishInFlight = false;

    if (siteConfirmedPublish === 'confirmed') metrics.publishConfirmedCount += 1;
    else if (siteConfirmedPublish === 'rejected') metrics.publishRejectedCount += 1;
    else if (siteConfirmedPublish === 'failed') metrics.publishFailedCount += 1;

    const finalResult = {
      enteredEditor: true,
      clickedNativeAction: true,
      siteConfirmedPublish,
      targetRpid: resolvedTargetRpid,
      isTopLevel,
      callbackCount,
      reason,
      ...(timedOut ? { timedOut: true } : {}),
    };

    if (bucket) {
      bucket.lastPublishResult = finalResult;
    }
    return finalResult;
  }

  function getState() {
    const bucket = getBucket(activeVideoId);
    const mainPg = clonePaginationState(bucket?.mainPagination);
    const subPg = buildSubPaginationSnapshot(bucket);
    const subLabels = {};
    for (const [k, st] of Object.entries(subPg)) {
      subLabels[k] = formatPaginationLabel(st);
    }

    let recycledCount = 0;
    let totalSubReplyCount = 0;
    if (bucket) {
      for (const r of bucket.rootsByKey.values()) {
        if (r.recycled) recycledCount += 1;
      }
      for (const s of bucket.subsByKey.values()) {
        totalSubReplyCount += 1;
        if (s.recycled) recycledCount += 1;
      }
    }

    return {
      activeVideoId,
      activeFloorKey,
      sessionToken,
      videoToken,
      floorToken,
      rootCount: bucket ? bucket.rootOrder.length : 0,
      totalSubReplyCount,
      recycledCount,
      pagination: {
        main: mainPg,
        sub: subPg,
      },
      paginationLabels: {
        main: formatPaginationLabel(mainPg),
        sub: subLabels,
      },
      activeReplyTarget: getActiveReplyTarget(activeVideoId),
      lastPublishResult: bucket?.lastPublishResult ? { ...bucket.lastPublishResult } : null,
      publishInFlight,
      metrics: { ...metrics },
    };
  }

  return Object.freeze({
    setActiveVideo,
    resetSession,
    setActiveFloor,
    leaveFloor,
    bindEditorController,
    getTokens,
    isTokenCurrent,
    guardAsyncCallback,
    runGuardedAsync,
    scanComments,
    getComments,
    getSubReplies,
    getCommentByKey,
    getCommentByRpid,
    getThread,
    getRootPaginationState,
    getSubPaginationState,
    getPaginationState,
    loadMoreRoot,
    retryRoot,
    loadMoreSub,
    retrySub,
    selectReplyTarget,
    cancelReplyTarget,
    getActiveReplyTarget,
    recordVideoDraft,
    getVideoDraft,
    submitPublicComment,
    getState,
  });
}
