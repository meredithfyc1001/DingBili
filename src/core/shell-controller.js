import {
  createActionResult,
  normalizeSiteCapabilities,
  validateSiteAdapter,
} from './contracts.js';
import { createDocumentOwnership, createSessionScope } from './ownership.js';
import {
  createVirtualChatStore,
  MAX_LOCAL_MESSAGES,
  MAX_LOCAL_TEXT_UNITS,
} from './virtual-chat-store.js';

const INTENT_TO_CAPABILITY = Object.freeze({
  selectConversation: null,
  openItem: null,
  search: 'search',
  searchTab: 'search',
  searchPage: 'search',
  refresh: 'feed',
  loadMore: 'feed',
  like: 'like',
  bookmark: 'bookmark',
  follow: 'follow',
  reply: 'commentEditorBorrow',
  cancelReply: 'commentEditorBorrow',
  openAccount: 'account',
});

const DEFAULT_LOCAL_PRESETS = Object.freeze([
  { id: 'fake:0', name: '产品需求评审', author: '李磊', text: 'OK，我这边明天出初稿。', preview: '李磊：OK，我这边明天出初稿。', time: '09:32' },
  { id: 'fake:1', name: '前端样式对齐', author: '王芳', text: '收到，已同步测试同学。', preview: '王芳：收到，已同步测试同学。', time: '昨天' },
  { id: 'fake:2', name: '线上问题排查', author: '张伟', text: '问题已定位，等修复上线。', preview: '张伟：问题已定位，等修复上线。', time: '昨天' },
]);

function createDefaultLocalConversations({ win = null, storage = undefined, siteId = 'default', origin = '', presets = DEFAULT_LOCAL_PRESETS } = {}) {
  const store = createVirtualChatStore({
    ...(storage !== undefined ? { storage } : {}),
    win,
    siteId,
    origin,
    maxMessages: MAX_LOCAL_MESSAGES,
    maxTextUnits: MAX_LOCAL_TEXT_UNITS,
    presets,
  });
  return {
    list() {
      return store.listConversations(presets);
    },
    getMessages(id) {
      return store.getMessages(id).map((m) => ({
        id: m.id,
        author: '我',
        text: m.text,
        time: m.time,
        createdAt: m.createdAt,
        role: m.role,
        source: m.source,
        me: true,
      }));
    },
    getStorageStatus(id) {
      return store.getStorageStatus(id);
    },
    getSummary(id) {
      return store.getSummary(id);
    },
    subscribeStorageSync(targetWin, onChange) {
      return store.subscribeStorageSync(targetWin, onChange);
    },
    getDiagnostics() {
      return store.getDiagnostics();
    },
    send(id, text) {
      const res = store.appendMessage(id, text);
      if (!res.ok) {
        return createActionResult('unavailable', { reason: res.reason || 'empty-local-message' });
      }
      return createActionResult('confirmed', {
        data: {
          id,
          count: res.messages.length,
          persisted: res.persisted,
          storageStatus: res.storageStatus,
          reason: res.reason,
          truncated: res.truncated,
          message: res.message,
        },
      });
    },
  };
}

/**
 * Coordinates a SiteAdapter, ThemeRegistry, Preferences store, and DocumentOwnership without coupling themes to site DOM.
 */
export function createShellController({
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : globalThis,
  siteAdapter,
  themeRegistry,
  preferences,
  ownership = null,
  localConversations = null,
} = {}) {
  validateSiteAdapter(siteAdapter);

  const docOwnership = ownership || (doc ? createDocumentOwnership(doc) : null);
  const localRepo =
    localConversations ||
    createDefaultLocalConversations({
      win,
      siteId: siteAdapter.id,
      origin: win?.location?.origin || '',
    });

  let sessionScope = null;
  let unobserveSite = null;
  let unobserveLocalStorage = null;
  let activeThemeHandle = null;
  let activeThemeId = preferences ? preferences.getSkin() : themeRegistry?.getDefaultThemeId?.() || 'dingtalk';
  let activeLocalChatId = '';
  let activePlayerBorrow = null;
  let activeEditorBorrow = null;
  let mounted = false;

  const telemetry = {
    siteActionCount: 0,
    localActionCount: 0,
    lastIntent: null,
    lastResult: null,
    fallbackNotice: '',
  };

  function releaseBorrowedHandles() {
    if (activePlayerBorrow) {
      try {
        activePlayerBorrow.release?.();
      } finally {
        activePlayerBorrow = null;
      }
    }
    if (activeEditorBorrow) {
      try {
        activeEditorBorrow.release?.();
      } finally {
        activeEditorBorrow = null;
      }
    }
  }

  function readModel() {
    const prefSnap = preferences ? preferences.getSnapshot() : {
      skin: activeThemeId,
      viewMode: 'im',
      colorTheme: 'light',
      maskAvatar: false,
      maskTitle: false,
      hideMedia: false,
      orgName: '',
      chatId: 'home',
      storageAvailable: false,
    };
    const route = siteAdapter.resolveRoute(win?.location || 'https://www.bilibili.com/');
    const capabilities = normalizeSiteCapabilities(siteAdapter.getCapabilities(route));
    const snapshot = siteAdapter.readSnapshot(route);
    const localList = localRepo.list();
    const isLocalChat = Boolean(activeLocalChatId && activeLocalChatId.startsWith('fake:'));

    const allConvs = [
      ...(snapshot?.conversations || []),
      ...localList.map((c) => ({ ...c, isLocal: true })),
    ];

    return {
      siteId: siteAdapter.id,
      siteName: siteAdapter.displayName,
      route,
      capabilities,
      preferences: prefSnap,
      account: snapshot?.account || { name: '未登录', avatar: '', profileUrl: '', signedIn: false },
      conversations: allConvs,
      activeConversationId: isLocalChat
        ? activeLocalChatId
        : snapshot?.activeConversationId || allConvs[0]?.id || 'home',
      localChat: isLocalChat
        ? {
            id: activeLocalChatId,
            title: localList.find((c) => c.id === activeLocalChatId)?.name || activeLocalChatId,
            messages: localRepo.getMessages(activeLocalChatId),
            storageStatus: localRepo.getStorageStatus?.(activeLocalChatId) || null,
          }
        : null,
      items: snapshot?.items || [],
      detail: snapshot?.detail || null,
      search: snapshot?.search || null,
      snapshotStatus: snapshot?.status || 'ready',
      snapshotReason: snapshot?.reason || '',
      fallbackNotice: telemetry.fallbackNotice,
      hostCss: typeof siteAdapter.getHostCss === 'function' ? siteAdapter.getHostCss() : '',
    };
  }

  function renderCurrentModel() {
    if (!mounted || !activeThemeHandle || typeof activeThemeHandle.update !== 'function') return;
    activeThemeHandle.update(readModel());
  }

  function unmount({ preserveNativeMode = false } = {}) {
    releaseBorrowedHandles();
    if (unobserveLocalStorage) {
      try {
        unobserveLocalStorage();
      } catch {
        // ignore
      }
      unobserveLocalStorage = null;
    }
    if (unobserveSite) {
      try {
        unobserveSite();
      } catch {
        // ignore
      }
      unobserveSite = null;
    }
    if (activeThemeHandle) {
      try {
        activeThemeHandle.destroy?.();
      } catch {
        // ignore
      }
      activeThemeHandle = null;
    }
    if (sessionScope) {
      sessionScope.dispose();
      sessionScope = null;
    }
    if (docOwnership) {
      docOwnership.restoreAll([]);
    }
    mounted = false;
    if (!preserveNativeMode && telemetry.fallbackNotice) {
      telemetry.fallbackNotice = '';
    }
  }

  function mount() {
    const prefSnap = preferences ? preferences.getSnapshot() : { skin: activeThemeId, viewMode: 'im' };
    if (prefSnap.viewMode === 'native') {
      unmount({ preserveNativeMode: true });
      return null;
    }
    const route = siteAdapter.resolveRoute(win?.location || 'https://www.bilibili.com/');
    if (!route?.supported || route.kind === 'unsupported') {
      unmount();
      return null;
    }

    unmount();
    docOwnership?.captureFocus?.('.im-titlebar,.im-rail,.im-strip,.im-list-panel,.im-chat-panel,.im-detail,.xim-skin-menu,.im-colleague-view');
    sessionScope = createSessionScope(win);
    activeThemeId = prefSnap.skin;

    const theme = themeRegistry.getTheme(activeThemeId);
    if (!theme) {
      throw new Error(`No ThemeAdapter registered for "${activeThemeId}"`);
    }

    mounted = true;
    const model = readModel();
    activeThemeHandle = theme.mount({
      doc,
      root: doc?.body || doc?.documentElement || null,
      ownership: docOwnership,
      sessionScope,
      model,
      themes: themeRegistry.listThemes().map((t) => ({ id: t.id, label: t.label })),
      onIntent: (intent) => dispatchIntent(intent),
      onBorrowPlayer: (slotEl) => {
        if (activePlayerBorrow) activePlayerBorrow.release?.();
        activePlayerBorrow = siteAdapter.borrowPlayer(route, slotEl);
        return activePlayerBorrow;
      },
      onBorrowEditor: (slotEl) => {
        if (activeEditorBorrow) activeEditorBorrow.release?.();
        activeEditorBorrow = siteAdapter.borrowEditor(route, slotEl);
        return activeEditorBorrow;
      },
    });

    unobserveSite = siteAdapter.observe(
      route,
      () => {
        if (mounted) renderCurrentModel();
      },
      sessionScope,
    );

    if (typeof localRepo.subscribeStorageSync === 'function') {
      unobserveLocalStorage = localRepo.subscribeStorageSync(win, () => {
        if (mounted) renderCurrentModel();
      });
    }

    return activeThemeHandle;
  }

  function switchTheme(nextThemeId) {
    if (!themeRegistry.hasTheme(nextThemeId)) {
      return createActionResult('unavailable', { reason: 'unknown-theme', data: { themeId: nextThemeId } });
    }
    activeThemeId = nextThemeId;
    preferences?.setSkin?.(nextThemeId);
    telemetry.fallbackNotice = '';
    if (mounted) {
      mount();
    }
    return createActionResult('confirmed', { data: { themeId: nextThemeId } });
  }

  function dispatchIntent(intent) {
    if (!intent || typeof intent !== 'object' || !intent.type) {
      return createActionResult('unavailable', { reason: 'invalid-intent' });
    }
    telemetry.lastIntent = intent;

    if (intent.type === 'switchTheme') {
      const res = switchTheme(intent.themeId);
      telemetry.lastResult = res;
      return res;
    }
    if (intent.type === 'switchColorTheme') {
      const cur = preferences?.getColorTheme?.() || 'auto';
      const next = intent.colorTheme || (cur === 'auto' ? 'dark' : cur === 'dark' ? 'light' : 'auto');
      preferences?.setColorTheme?.(next);
      renderCurrentModel();
      const res = createActionResult('confirmed', { data: { colorTheme: next } });
      telemetry.lastResult = res;
      return res;
    }
    if (intent.type === 'enterNativeMode') {
      preferences?.setViewMode?.('native');
      unmount({ preserveNativeMode: true });
      const res = createActionResult('confirmed', { data: { viewMode: 'native' } });
      telemetry.lastResult = res;
      return res;
    }
    if (intent.type === 'enterImMode') {
      preferences?.setViewMode?.('im');
      mount();
      const res = createActionResult('confirmed', { data: { viewMode: 'im' } });
      telemetry.lastResult = res;
      return res;
    }
    if (intent.type === 'selectConversation' && String(intent.id || '').startsWith('fake:')) {
      activeLocalChatId = String(intent.id);
      telemetry.localActionCount += 1;
      telemetry.fallbackNotice = '';
      renderCurrentModel();
      const res = createActionResult('confirmed', { data: { id: activeLocalChatId, local: true } });
      telemetry.lastResult = res;
      return res;
    }
    if (intent.type === 'closeLocalConversation') {
      activeLocalChatId = '';
      telemetry.localActionCount += 1;
      renderCurrentModel();
      const res = createActionResult('confirmed');
      telemetry.lastResult = res;
      return res;
    }
    if (intent.type === 'sendLocalMessage') {
      const targetId = String(intent.id || activeLocalChatId || 'fake:0');
      const res = localRepo.send(targetId, intent.text);
      telemetry.localActionCount += 1;
      telemetry.lastResult = res;
      renderCurrentModel();
      return res;
    }

    const capKey = Object.prototype.hasOwnProperty.call(INTENT_TO_CAPABILITY, intent.type)
      ? INTENT_TO_CAPABILITY[intent.type]
      : null;
    if (capKey) {
      const route = siteAdapter.resolveRoute(win?.location || 'https://www.bilibili.com/');
      const caps = normalizeSiteCapabilities(siteAdapter.getCapabilities(route));
      if (!caps[capKey]) {
        const res = createActionResult('unavailable', {
          reason: `capability-unavailable:${capKey}`,
          data: { capability: capKey },
        });
        telemetry.fallbackNotice = `当前站点未启用「${capKey}」能力，可切换至原版页面完成操作`;
        telemetry.lastResult = res;
        renderCurrentModel();
        return res;
      }
    }

    if (intent.type === 'selectConversation' && !String(intent.id || '').startsWith('fake:')) {
      activeLocalChatId = '';
    }

    const resolvedIntent =
      intent.routeTarget != null && !intent.targetUrl
        ? { ...intent, targetUrl: siteAdapter.resolveNavTarget(intent.routeTarget) }
        : intent;

    telemetry.siteActionCount += 1;
    const result = siteAdapter.act(resolvedIntent);
    telemetry.lastResult = result;
    if (result?.status === 'unavailable' || result?.status === 'nativeFallback') {
      telemetry.fallbackNotice = result.reason || '该操作在当前站点不可用，可点击原版入口继续';
    } else {
      telemetry.fallbackNotice = '';
    }
    renderCurrentModel();
    return result;
  }

  return {
    mount,
    unmount,
    refresh: renderCurrentModel,
    switchTheme,
    dispatchIntent,
    getState: () => ({
      mounted,
      siteId: siteAdapter.id,
      themeId: activeThemeId,
      activeLocalChatId,
      hasBorrowedPlayer: Boolean(activePlayerBorrow),
      hasBorrowedEditor: Boolean(activeEditorBorrow),
      sessionStats: sessionScope ? sessionScope.stats() : null,
      telemetry: { ...telemetry },
    }),
  };
}
