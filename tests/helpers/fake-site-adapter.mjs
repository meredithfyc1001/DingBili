import { createActionResult, normalizeSiteCapabilities } from '../../src/core/contracts.js';

/**
 * In-memory fake SiteAdapter (test-only, completely free of any real site selectors or URLs)
 * used to verify A03.1 SiteAdapter / ThemeAdapter decoupling and exclusive borrow contracts.
 */
export function createMemoryFakeSiteAdapter({
  id = 'memory-fake',
  displayName = 'Memory Fake Workspace',
  host = 'fake.local',
  capabilities = {
    feed: true,
    channels: true,
    search: true,
    videoDetail: true,
    playerBorrow: true,
    comments: true,
    commentEditorBorrow: true,
    like: true,
    bookmark: true,
    follow: true,
    account: true,
    nativeFallback: true,
  },
  conversations = [
    { id: 'explore', name: '模拟群组大厅', preview: '内存假站点内容同步中', time: '09:00', tag: '大厅', routeTarget: 'home' },
    { id: 'channel:alpha', name: 'Alpha 研发组', preview: '规范化数据测试群', time: '08:50', tag: '群聊', routeTarget: 'channel:alpha' },
  ],
  items = [
    {
      id: 'item-101',
      contentId: 'item-101',
      targetUrl: 'https://fake.local/item/item-101?part=2&t=45',
      title: '内存假站点测试条目 A（保留查询参数）',
      text: '内存假站点测试条目 A（保留查询参数）',
      author: '假站点作者甲',
      authorHandle: 'fake_user_1',
      profileUrl: 'https://fake.local/user/fake_user_1',
      time: '10:00',
      viewCount: '3.2万',
      likeCount: '120',
      bookmarkCount: '45',
      replyCount: '2',
    },
    {
      id: 'item-102',
      contentId: 'item-102',
      targetUrl: 'https://fake.local/item/item-102',
      title: '内存假站点测试条目 B',
      text: '内存假站点测试条目 B',
      author: '假站点作者乙',
      authorHandle: 'fake_user_2',
      profileUrl: 'https://fake.local/user/fake_user_2',
      time: '09:40',
      viewCount: '980',
      likeCount: '18',
      bookmarkCount: '4',
      replyCount: '0',
    },
  ],
  detail = {
    pin: {
      id: 'item-101',
      contentId: 'item-101',
      targetUrl: 'https://fake.local/item/item-101?part=2&t=45',
      title: '内存假站点详情条目标题',
      text: '内存假站点详情条目标题',
      author: '假站点作者甲',
      viewCount: '3.2万',
    },
    replies: [
      { id: 'cmt-901', author: '评审员一', text: '假站点根评论 A', time: '10:05' },
      { id: 'cmt-902', author: '评审员二', text: '假站点子回复 B', time: '10:06' },
    ],
  },
  account = { name: '假站点账号', avatar: '', profileUrl: 'https://fake.local/account', signedIn: true },
  doc = typeof document !== 'undefined' ? document : null,
} = {}) {
  let currentUrl = `https://${host}/`;
  let revision = 0;
  let currentDetail = null;
  let searchState = null;
  let currentCaps = { ...capabilities };
  let activePlayerBorrow = null;
  let activeEditorBorrow = null;

  const actionLog = [];
  const listeners = new Set();

  function parseUrl(input) {
    try {
      return new URL(typeof input === 'string' ? input : input?.href || currentUrl, `https://${host}/`);
    } catch {
      return null;
    }
  }

  function match(urlOrLocation) {
    const u = parseUrl(urlOrLocation);
    return Boolean(u && u.protocol === 'https:' && u.hostname === host);
  }

  function resolveRoute(urlOrLocation) {
    const u = parseUrl(urlOrLocation);
    if (!u || !match(u)) {
      return {
        siteId: id,
        kind: 'unsupported',
        routeKey: u ? u.pathname + u.search : '',
        rawUrl: u ? u.href : '',
        contentId: '',
        channelId: '',
        query: '',
        supported: false,
      };
    }
    if (u.pathname === '/unsupported') {
      return {
        siteId: id,
        kind: 'unsupported',
        routeKey: u.pathname + u.search,
        rawUrl: u.href,
        contentId: '',
        channelId: '',
        query: '',
        supported: false,
      };
    }
    if (u.pathname.startsWith('/item/')) {
      const contentId = u.pathname.slice('/item/'.length).replace(/\/+$/, '');
      return {
        siteId: id,
        kind: 'video',
        routeKey: u.pathname + u.search,
        rawUrl: u.href,
        contentId,
        channelId: '',
        query: '',
        supported: true,
      };
    }
    if (u.pathname === '/search') {
      return {
        siteId: id,
        kind: 'search',
        routeKey: u.pathname + u.search,
        rawUrl: u.href,
        contentId: '',
        channelId: '',
        query: u.searchParams.get('q') || '',
        supported: true,
      };
    }
    if (u.pathname.startsWith('/channel/')) {
      const ch = u.pathname.slice('/channel/'.length).replace(/\/+$/, '');
      return {
        siteId: id,
        kind: 'channel',
        routeKey: u.pathname + u.search,
        rawUrl: u.href,
        contentId: '',
        channelId: `channel:${ch}`,
        query: '',
        supported: true,
      };
    }
    return {
      siteId: id,
      kind: 'home',
      routeKey: u.pathname + u.search,
      rawUrl: u.href,
      contentId: '',
      channelId: '',
      query: '',
      supported: true,
    };
  }

  function resolveNavTarget(target) {
    if (!target) return '';
    if (target === 'home') return `https://${host}/`;
    if (String(target).startsWith('channel:')) {
      return `https://${host}/channel/${String(target).slice('channel:'.length)}`;
    }
    const u = parseUrl(target);
    return u && u.hostname === host ? u.href : '';
  }

  function getCapabilities() {
    return normalizeSiteCapabilities(currentCaps);
  }

  function readSnapshot(route = resolveRoute(currentUrl)) {
    revision += 1;
    const isDetailRoute = route?.kind === 'video';
    const activeDetail = isDetailRoute ? detail : currentDetail;
    return {
      siteId: id,
      routeKey: route?.routeKey || '/',
      revision,
      status: route?.supported ? (items.length ? 'ready' : 'empty') : 'unavailable',
      reason: route?.supported ? '' : 'unsupported-route',
      account,
      conversations: conversations.map((c) => ({ ...c })),
      activeConversationId: route?.channelId || conversations[0]?.id || 'explore',
      items: items.map((it) => ({ ...it })),
      detail: activeDetail ? { pin: { ...activeDetail.pin }, replies: activeDetail.replies.map((r) => ({ ...r })) } : null,
      search: searchState || (route?.kind === 'search' ? { keyword: route.query || '', results: items } : null),
    };
  }

  function observe(_route, onChange) {
    listeners.add(onChange);
    return () => listeners.delete(onChange);
  }

  function emitChange() {
    for (const fn of listeners) fn();
  }

  function act(intent) {
    actionLog.push({ ...intent });
    if (intent.type === 'openItem') {
      const found = items.find((i) => i.id === intent.id) || detail.pin;
      currentDetail = {
        pin: { ...found },
        replies: detail.replies.map((r) => ({ ...r })),
      };
      currentUrl = found?.targetUrl || currentUrl;
      emitChange();
      return createActionResult('confirmed', { targetUrl: currentUrl, data: { id: intent.id } });
    }
    if (intent.type === 'selectConversation') {
      currentDetail = null;
      searchState = null;
      currentUrl = resolveNavTarget(intent.routeTarget || intent.targetUrl || intent.id) || `https://${host}/`;
      emitChange();
      return createActionResult('confirmed', { targetUrl: currentUrl });
    }
    if (intent.type === 'search' || intent.type === 'searchPage') {
      searchState = { keyword: intent.keyword || 'fake', results: items };
      emitChange();
      return createActionResult('confirmed', { data: { keyword: searchState.keyword } });
    }
    return createActionResult('confirmed', { data: { intentType: intent.type, id: intent.id || '' } });
  }

  function createExclusiveBorrow(slotEl, kind, getter, setter, nodeId) {
    if (!slotEl || !doc) return null;
    const prev = getter();
    if (prev) prev.release();
    const hostNode = doc.getElementById(nodeId) || doc.createElement('div');
    hostNode.id = nodeId;
    const origParent = hostNode.parentNode;
    const origNext = hostNode.nextSibling;
    slotEl.appendChild(hostNode);
    let released = false;
    const handle = {
      ok: true,
      kind,
      host: hostNode,
      release() {
        if (released) return;
        released = true;
        if (getter() === handle) setter(null);
        if (origParent?.isConnected) {
          origParent.insertBefore(hostNode, origNext?.parentNode === origParent ? origNext : null);
        } else if (hostNode.isConnected) {
          hostNode.remove();
        }
      },
    };
    setter(handle);
    return handle;
  }

  return {
    id,
    displayName,
    match,
    resolveRoute,
    resolveNavTarget,
    getCapabilities,
    readSnapshot,
    observe,
    act,
    borrowPlayer: (_route, slotEl) =>
      createExclusiveBorrow(
        slotEl,
        'player',
        () => activePlayerBorrow,
        (v) => {
          activePlayerBorrow = v;
        },
        'fake-site-player',
      ),
    borrowEditor: (_route, slotEl) =>
      createExclusiveBorrow(
        slotEl,
        'editor',
        () => activeEditorBorrow,
        (v) => {
          activeEditorBorrow = v;
        },
        'fake-site-editor',
      ),
    getHostCss: () => '',
    // Test helpers
    getActionLog: () => actionLog.map((a) => ({ ...a })),
    setCapabilities(nextCaps) {
      currentCaps = { ...currentCaps, ...nextCaps };
      emitChange();
    },
    getCurrentUrl: () => currentUrl,
    triggerHostChange: emitChange,
  };
}
