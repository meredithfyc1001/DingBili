/**
 * Responsive desktop/narrow-window state machine and honest decorative-control helpers.
 * Keeps 1000px breakpoint transitions, conversation ownership, and focus targets site-agnostic.
 */

export const NARROW_BREAKPOINT_PX = 1000;

/**
 * Returns true when the viewport CSS width falls within the narrow-window breakpoint (<= 1000px).
 */
export function isNarrowViewportWidth(width) {
  const w = Number(width);
  return Number.isFinite(w) && w > 0 && w <= NARROW_BREAKPOINT_PX;
}

/**
 * Returns an explicit non-success descriptor for decorative desktop shell controls.
 */
export function resolveDecorativeAction({ key = '', label = '', category = 'nav' } = {}) {
  const safeKey = String(key || '').trim() || 'decorative';
  const safeLabel = String(label || '').trim() || safeKey;
  const safeCategory = String(category || 'nav').trim() || 'nav';
  return Object.freeze({
    isDecorative: true,
    key: safeKey,
    label: safeLabel,
    category: safeCategory,
    status: 'decorative-noop',
    notice: `「${safeLabel}」仅为桌面外观装饰，未接入真实企业 IM 服务`,
  });
}

const AUTO_OPEN_ROUTE_KINDS = new Set([
  'status',
  'note',
  'search',
  'channel',
  'dm',
  'profile',
  'bookmark',
  'notify',
  'msg',
]);

function isAutoOpenRouteKind(kind) {
  return AUTO_OPEN_ROUTE_KINDS.has(String(kind || ''));
}

/**
 * Creates a session-scoped responsive layout controller synchronized with DocumentOwnership.
 */
export function createViewportLayoutController({
  win = typeof window !== 'undefined' ? window : globalThis,
  doc = typeof document !== 'undefined' ? document : null,
  ownership = null,
  getActiveConversationKey = () => '',
  getRouteKind = () => 'explore',
  getRouteKey = () => '',
  onStateChange = null,
} = {}) {
  let viewportWidth = 0;
  let isNarrow = false;
  let userOpenedConversation = false;
  let topicOpen = false;
  let activeConversationKey = '';
  let lastListTriggerId = '';
  let lastSyncedRouteKey = '';
  let resizeCount = 0;
  let lastTransition = 'init';
  let attached = false;
  let removeResizeListener = null;

  function readViewportWidth() {
    const winW = Number(win?.innerWidth);
    if (Number.isFinite(winW) && winW > 0) return Math.round(winW);
    const docW = Number(doc?.documentElement?.clientWidth);
    if (Number.isFinite(docW) && docW > 0) return Math.round(docW);
    return 0;
  }

  function syncDomTopicOpen(nextOpen) {
    const flag = Boolean(nextOpen);
    if (ownership && typeof ownership.toggleRootClass === 'function') {
      ownership.toggleRootClass('im-topic-open', flag);
    } else if (doc?.documentElement?.classList) {
      doc.documentElement.classList.toggle('im-topic-open', flag);
    }
  }

  function getState() {
    return {
      breakpointPx: NARROW_BREAKPOINT_PX,
      viewportWidth,
      isNarrow,
      topicOpen,
      userOpenedConversation,
      activeConversationKey,
      lastListTriggerId,
      resizeCount,
      lastTransition,
    };
  }

  function emitChange(reason) {
    lastTransition = reason;
    if (typeof onStateChange === 'function') {
      onStateChange(getState());
    }
  }

  function applyMetrics() {
    viewportWidth = readViewportWidth();
    isNarrow = isNarrowViewportWidth(viewportWidth);
  }

  function handleResize() {
    const prevWidth = viewportWidth;
    const prevNarrow = isNarrow;
    applyMetrics();
    resizeCount += 1;
    // Preserve activeConversationKey and userOpenedConversation across breakpoint crossings
    // so 1001px <-> 1000px <-> 999px never drops or switches the open conversation.
    topicOpen = Boolean(userOpenedConversation);
    syncDomTopicOpen(topicOpen);
    if (prevWidth !== viewportWidth || prevNarrow !== isNarrow) {
      emitChange(isNarrow ? 'resize-narrow' : 'resize-wide');
    } else {
      emitChange('resize-noop');
    }
  }

  function attach(sessionScope = null) {
    applyMetrics();
    const routeKind = String(getRouteKind?.() || 'explore');
    const routeKey = String(getRouteKey?.() || '');
    const convKey = String(getActiveConversationKey?.() || '');
    if (convKey) {
      activeConversationKey = convKey;
    }
    lastSyncedRouteKey = routeKey;
    const autoOpen = isAutoOpenRouteKind(routeKind);
    userOpenedConversation = autoOpen;
    topicOpen = autoOpen;
    syncDomTopicOpen(topicOpen);

    if (!attached) {
      attached = true;
      if (sessionScope && typeof sessionScope.addListener === 'function') {
        removeResizeListener = sessionScope.addListener(win, 'resize', handleResize);
      } else if (win && typeof win.addEventListener === 'function') {
        win.addEventListener('resize', handleResize);
        removeResizeListener = () => win.removeEventListener('resize', handleResize);
      }
    }
    emitChange('attach');
    return getState();
  }

  function detach() {
    if (removeResizeListener) {
      try {
        removeResizeListener();
      } catch {
        // ignore
      }
      removeResizeListener = null;
    }
    attached = false;
    userOpenedConversation = false;
    topicOpen = false;
    activeConversationKey = '';
    lastListTriggerId = '';
    lastSyncedRouteKey = '';
    emitChange('detach');
  }

  function openConversation(convKey, { triggerId = '', kind = 'chat' } = {}) {
    applyMetrics();
    const normalized = String(convKey || '').trim() || activeConversationKey;
    activeConversationKey = normalized;
    if (triggerId || normalized) {
      lastListTriggerId = String(triggerId || normalized);
    }
    userOpenedConversation = true;
    topicOpen = true;
    syncDomTopicOpen(true);
    emitChange(`open-${String(kind || 'chat')}`);
    return getState();
  }

  function returnToList() {
    applyMetrics();
    userOpenedConversation = false;
    topicOpen = false;
    syncDomTopicOpen(false);
    const focusTargetId = lastListTriggerId || activeConversationKey;
    emitChange('return-to-list');
    return {
      focusTargetId,
      state: getState(),
    };
  }

  function syncRoute(routeKind, convKey = '', routeKey = '') {
    applyMetrics();
    const nextKind = String(routeKind || '');
    const nextRouteKey = String(routeKey || '');
    const nextConv = String(convKey || '').trim();
    const routeChanged = Boolean(nextRouteKey && nextRouteKey !== lastSyncedRouteKey);

    if (routeChanged) {
      lastSyncedRouteKey = nextRouteKey;
      if (nextConv) {
        activeConversationKey = nextConv;
        if (!lastListTriggerId || !nextConv.startsWith('video:')) {
          lastListTriggerId = nextConv;
        }
      }
      if (isAutoOpenRouteKind(nextKind)) {
        userOpenedConversation = true;
        topicOpen = true;
        syncDomTopicOpen(true);
        emitChange(`route-auto-open-${nextKind}`);
        return getState();
      }
    } else if (!activeConversationKey && nextConv) {
      activeConversationKey = nextConv;
      if (!lastListTriggerId) {
        lastListTriggerId = nextConv;
      }
    }

    if (isAutoOpenRouteKind(nextKind) && !lastSyncedRouteKey && nextRouteKey) {
      lastSyncedRouteKey = nextRouteKey;
      userOpenedConversation = true;
      topicOpen = true;
      syncDomTopicOpen(true);
      emitChange(`route-auto-open-${nextKind}`);
      return getState();
    }

    syncDomTopicOpen(topicOpen);
    return getState();
  }

  return {
    attach,
    detach,
    openConversation,
    returnToList,
    syncRoute,
    onResize: handleResize,
    getState,
  };
}
