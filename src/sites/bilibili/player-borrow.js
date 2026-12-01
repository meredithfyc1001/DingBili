import { parseVideoTarget } from './urls.js';

export const PLAYER_HOST_SELECTOR = '#bilibili-player';

function isNodeVisible(el) {
  return Boolean(el && el.nodeType === 1 && !el.hidden);
}

/**
 * Manages exclusive borrowing, placement anchor restoration, dual-audio prevention,
 * multi-P detection, late host waiting, and parent-replacement cleanup for #bilibili-player.
 */
export function createPlayerBorrowManager({
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : globalThis,
  onStateChange = null,
} = {}) {
  let active = null;
  let waitCleanup = null;
  let borrowCount = 0;
  let releaseCount = 0;
  let parentReplacedCount = 0;
  let lastParentReplaced = false;
  let fallbackReason = '';

  function notify() {
    onStateChange?.(getState());
  }

  function countPlayingVideos() {
    if (!doc?.querySelectorAll) return 0;
    let count = 0;
    for (const v of doc.querySelectorAll('video')) {
      if (v && !v.paused && !v.ended) count += 1;
    }
    return count;
  }

  function pauseHostMedia(host) {
    if (!host?.querySelectorAll) return;
    for (const media of host.querySelectorAll('video, audio')) {
      try {
        if (!media.paused && typeof media.pause === 'function') media.pause();
      } catch {
        // ignore media pause error
      }
    }
  }

  function pauseOtherMedia(exceptHost) {
    if (!doc?.querySelectorAll) return;
    for (const media of doc.querySelectorAll('video, audio')) {
      if (exceptHost && (media === exceptHost || exceptHost.contains?.(media))) continue;
      try {
        if (!media.paused && typeof media.pause === 'function') media.pause();
      } catch {
        // ignore media pause error
      }
    }
  }

  function findStrayHosts(currentHost) {
    if (!doc?.querySelectorAll) return [];
    const found = [...doc.querySelectorAll(PLAYER_HOST_SELECTOR)];
    return found.filter((el) => el !== currentHost);
  }

  function cancelWait() {
    if (!waitCleanup) return;
    const fn = waitCleanup;
    waitCleanup = null;
    try {
      fn();
    } catch {
      // ignore wait cleanup error
    }
  }

  /**
   * Detects when the host page replaced or detached the borrowed player's original parent or host.
   * Never revives a detached parent container.
   */
  function reconcileReplacement() {
    if (!active) return { replaced: false };
    const anchorConnected = Boolean(active.anchor && active.anchor.isConnected);
    const parentConnected = Boolean(active.parent && active.parent.isConnected);
    const hostConnected = Boolean(active.host && active.host.isConnected);
    const slotConnected = Boolean(active.slot && active.slot.isConnected);
    const strayHosts = findStrayHosts(active.host);

    const replaced =
      (!anchorConnected && !parentConnected) ||
      !hostConnected ||
      strayHosts.length > 0 ||
      (!slotConnected && !parentConnected && !anchorConnected);

    if (!replaced) return { replaced: false };

    const stale = active;
    active = null;
    parentReplacedCount += 1;
    lastParentReplaced = true;

    pauseHostMedia(stale.host);
    try {
      stale.host?.classList?.remove?.('xim-video-lifted', 'xim-video-inline');
      stale.host?.removeAttribute?.('data-native-player');
      if (stale.host?.isConnected && (strayHosts.length > 0 || !parentConnected)) {
        stale.host.remove();
      }
    } catch {
      // ignore
    }
    try {
      if (stale.anchor?.isConnected) stale.anchor.remove();
    } catch {
      // ignore
    }
    try {
      if (stale.slot?.isConnected) stale.slot.classList?.remove?.('is-playing');
    } catch {
      // ignore
    }
    notify();
    return { replaced: true };
  }

  function release({ pauseMedia = true, reason = 'release' } = {}) {
    cancelWait();
    if (!active) {
      return { released: false, reason, restoredToOrigin: false, parentReplaced: lastParentReplaced };
    }

    const record = active;
    active = null;
    releaseCount += 1;

    if (pauseMedia) {
      pauseHostMedia(record.host);
    }

    try {
      record.host.classList?.remove?.('xim-video-lifted', 'xim-video-inline');
      record.host.removeAttribute?.('data-native-player');
      if (record.origStyle == null) record.host.removeAttribute?.('style');
      else record.host.setAttribute?.('style', record.origStyle);
    } catch {
      // ignore
    }

    let restoredToOrigin = false;
    let parentReplaced = false;

    const strayHosts = findStrayHosts(record.host);
    const anchorConnected = Boolean(record.anchor?.isConnected);
    const parentConnected = Boolean(record.parent?.isConnected);

    if (strayHosts.length > 0) {
      parentReplaced = true;
      parentReplacedCount += 1;
      try {
        if (record.host?.isConnected) record.host.remove();
      } catch {
        // ignore
      }
    } else if (anchorConnected) {
      try {
        record.anchor.replaceWith(record.host);
        restoredToOrigin = true;
      } catch {
        restoredToOrigin = false;
      }
    } else if (parentConnected) {
      try {
        const beforeNode = record.nextSibling?.parentNode === record.parent ? record.nextSibling : null;
        record.parent.insertBefore(record.host, beforeNode);
        restoredToOrigin = true;
      } catch {
        restoredToOrigin = false;
      }
    } else {
      parentReplaced = true;
      parentReplacedCount += 1;
      try {
        if (record.host?.isConnected) record.host.remove();
      } catch {
        // ignore
      }
    }

    try {
      if (record.anchor?.isConnected) record.anchor.remove();
    } catch {
      // ignore
    }
    try {
      if (record.slot?.isConnected) record.slot.classList?.remove?.('is-playing');
    } catch {
      // ignore
    }

    lastParentReplaced = parentReplaced;
    notify();
    return { released: true, reason, restoredToOrigin, parentReplaced };
  }

  function borrow(slot, { targetUrl = '', contentId = '', autoPlay = true } = {}) {
    if (!doc || !slot || !slot.isConnected) {
      fallbackReason = 'slot-unavailable';
      notify();
      return { ok: false, reason: fallbackReason, host: null, sameIdentity: false };
    }

    reconcileReplacement();

    if (
      active &&
      active.slot === slot &&
      active.host?.isConnected &&
      slot.contains?.(active.host) &&
      (active.anchor?.isConnected || active.parent?.isConnected)
    ) {
      active.targetUrl = targetUrl || active.targetUrl;
      active.contentId = contentId || active.contentId;
      pauseOtherMedia(active.host);
      if (autoPlay) {
        const vid = active.host.querySelector?.('video');
        if (vid?.paused && typeof vid.play === 'function') {
          try {
            vid.play()?.catch?.(() => {});
          } catch {
            // ignore
          }
        }
      }
      notify();
      return { ok: true, reused: true, host: active.host, sameIdentity: true };
    }

    if (active) {
      release({ pauseMedia: true, reason: 'reborrow' });
    }

    const host = doc.getElementById?.('bilibili-player') || doc.querySelector?.(PLAYER_HOST_SELECTOR);
    if (!host || !host.isConnected || !host.parentNode) {
      fallbackReason = 'player-host-missing';
      notify();
      return { ok: false, reason: fallbackReason, host: null, sameIdentity: false };
    }

    const parent = host.parentNode;
    const nextSibling = host.nextSibling;
    const origStyle = host.getAttribute?.('style') ?? null;
    const anchor = doc.createComment ? doc.createComment('dingbili-player-anchor') : null;
    if (anchor) {
      parent.insertBefore(anchor, host);
    }

    slot.innerHTML = '';
    slot.classList?.add?.('is-playing');
    slot.appendChild(host);

    host.classList?.add?.('xim-video-lifted', 'xim-video-inline');
    host.setAttribute?.('data-native-player', '1');
    if (host.style) {
      host.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:1;pointer-events:auto;background:#000;';
    }

    active = {
      host,
      anchor,
      parent,
      nextSibling,
      origStyle,
      slot,
      targetUrl,
      contentId,
    };
    borrowCount += 1;
    fallbackReason = '';
    lastParentReplaced = false;

    pauseOtherMedia(host);
    if (autoPlay) {
      const vid = host.querySelector?.('video');
      if (vid && typeof vid.play === 'function') {
        try {
          vid.play()?.catch?.(() => {});
        } catch {
          // ignore
        }
      }
    }

    notify();
    return { ok: true, reused: false, host, sameIdentity: true };
  }

  function waitForHost({ timeoutMs = 2500, sessionScope = null, isActive = null } = {}) {
    cancelWait();
    const existing = doc?.getElementById?.('bilibili-player') || doc?.querySelector?.(PLAYER_HOST_SELECTOR);
    if (existing && existing.isConnected) {
      return Promise.resolve(existing);
    }
    const root = doc?.body || doc?.documentElement;
    const MutationObs = win?.MutationObserver || globalThis.MutationObserver;
    if (!root || typeof MutationObs !== 'function') {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      let settled = false;
      let timerId = 0;
      const setT = sessionScope?.setTimeout ? sessionScope.setTimeout : win.setTimeout.bind(win);
      const clrT = sessionScope?.clearTimeout ? sessionScope.clearTimeout : win.clearTimeout.bind(win);

      let obs = null;
      const finish = (host) => {
        if (settled) return;
        settled = true;
        if (waitCleanup === cleanup) waitCleanup = null;
        if (timerId) {
          clrT(timerId);
          timerId = 0;
        }
        try {
          obs?.disconnect?.();
        } catch {
          // ignore
        }
        resolve(host || null);
      };

      const cleanup = () => finish(null);
      waitCleanup = cleanup;

      const check = () => {
        if (settled) return;
        if (isActive && !isActive()) {
          finish(null);
          return;
        }
        const host = doc.getElementById?.('bilibili-player') || doc.querySelector?.(PLAYER_HOST_SELECTOR);
        if (host && host.isConnected) {
          finish(host);
        }
      };

      obs = new MutationObs(check);
      obs.observe(root, { childList: true, subtree: true });
      sessionScope?.addObserver?.(obs);
      sessionScope?.onDispose?.(cleanup);
      timerId = setT(() => finish(null), timeoutMs);
    });
  }

  function readMultiPartList() {
    if (!doc?.querySelectorAll) return [];
    const baseHref = win?.location?.href || 'https://www.bilibili.com/';
    const curTarget = parseVideoTarget(baseHref);
    const candidates = [
      ...doc.querySelectorAll(
        '.video-pod__list .pod-item a[href], #multi_page .list-box li a[href], [data-part-list] a[href], .video-pod__list .pod-item[data-part], #multi_page .list-box li[data-part]',
      ),
    ];
    const items = [];
    const seenParts = new Set();

    for (const el of candidates) {
      if (!isNodeVisible(el) || el.closest?.('.dingbili-theme-shell')) continue;
      const rawHref = el.getAttribute?.('href') || el.dataset?.href || '';
      let parsed = rawHref ? parseVideoTarget(rawHref, baseHref) : null;
      const explicitPart = el.dataset?.part || el.dataset?.p || '';
      if (!parsed && explicitPart && curTarget) {
        try {
          const u = new URL(curTarget.targetUrl);
          u.searchParams.set('p', explicitPart);
          parsed = parseVideoTarget(u.href, baseHref);
        } catch {
          parsed = null;
        }
      }
      if (!parsed) continue;
      const part = parsed.part || explicitPart || String(items.length + 1);
      if (seenParts.has(part)) continue;
      seenParts.add(part);
      const isCurrent =
        el.classList?.contains('on') ||
        el.classList?.contains('active') ||
        el.closest?.('.on, .active') !== null ||
        el.getAttribute?.('aria-current') === 'page' ||
        el.getAttribute?.('aria-current') === 'true' ||
        (curTarget?.part ? curTarget.part === part : part === '1' && items.length === 0);

      items.push({
        part,
        title: (el.getAttribute?.('title') || el.textContent || `P${part}`).trim(),
        href: parsed.targetUrl,
        active: Boolean(isCurrent),
        element: el,
      });
    }
    return items;
  }

  function getState() {
    return {
      borrowed: Boolean(active),
      hostId: active ? active.host.id || 'bilibili-player' : '',
      targetUrl: active ? active.targetUrl : '',
      contentId: active ? active.contentId : '',
      anchorConnected: Boolean(active?.anchor?.isConnected),
      parentReplaced: lastParentReplaced,
      parentReplacedCount,
      borrowCount,
      releaseCount,
      fallbackReason,
      playingVideoCount: countPlayingVideos(),
    };
  }

  return Object.freeze({
    borrow,
    release,
    reconcileReplacement,
    waitForHost,
    readMultiPartList,
    getState,
  });
}
