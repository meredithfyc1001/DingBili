import { openNativeAccountEntry, readNativeAccountState } from './account-entry.js';
import {
  createCommentsManager,
  extractCommentRecordsFromHost,
  formatPaginationLabel,
} from './comments-manager.js';
import { createActionResult, normalizeSiteCapabilities } from '../../core/contracts.js';
import { CARD, CHANNELS, PINNED } from './config.js';
import { getBilibiliHostCss } from './host-styles.js';
import {
  buildSearchUrl,
  channelFromPath,
  extractTweet,
  parseSeasonTarget,
  parseVideoTarget,
  resolveChannelUrl,
  resolveSafeBilibiliUrl,
  routeKind as legacyRouteKind,
  safeImage,
  text,
  videoId,
} from './parsers.js';

function toUrl(input, base = 'https://www.bilibili.com/') {
  if (input instanceof URL) return input;
  const raw =
    typeof input === 'string'
      ? input
      : input && typeof input.href === 'string'
        ? input.href
        : input && typeof input.pathname === 'string'
          ? `https://${input.hostname || 'www.bilibili.com'}${input.pathname}${input.search || ''}`
          : '';
  try {
    return new URL(raw, base);
  } catch {
    return null;
  }
}

function collectShadowReplies(doc, videoIdStr = '') {
  const host = doc?.querySelector?.('bili-comments');
  if (!host) return [];
  const extracted = extractCommentRecordsFromHost(host, { videoId: videoIdStr });
  return extracted.roots.map((r) => ({
    id: r.commentKey,
    commentKey: r.commentKey,
    rpid: r.rpid,
    author: r.authorName,
    text: r.bodyText || r.contentText,
    contentText: r.contentText,
    time: r.time,
    images: r.images,
    emojis: r.emojis,
    historicalQuote: r.historicalQuote,
    identityConfidence: r.identityConfidence,
    subReplies: r.subReplies || [],
  }));
}

/**
 * Bilibili SiteAdapter encapsulating URL matching, route mapping, DOM extraction, exclusive native borrow, and actions.
 */
export function createBilibiliSiteAdapter({
  win = typeof window !== 'undefined' ? window : globalThis,
  doc = typeof document !== 'undefined' ? document : null,
  onNativeMode = null,
} = {}) {
  let revision = 0;
  let activePlayerRecord = null;
  let activeEditorRecord = null;
  const commentsManager = createCommentsManager({
    doc,
    win,
    getHost: () => doc?.querySelector?.('bili-comments') || null,
  });

  function match(urlOrLocation) {
    const u = toUrl(urlOrLocation);
    if (!u) return false;
    return u.protocol === 'https:' && (u.hostname === 'www.bilibili.com' || u.hostname === 'search.bilibili.com');
  }

  function resolveRoute(urlOrLocation) {
    const u = toUrl(urlOrLocation);
    if (!u || !match(u)) {
      return {
        siteId: 'bilibili',
        kind: 'unsupported',
        legacyKind: 'other',
        routeKey: u ? u.pathname + u.search : '',
        rawUrl: u ? u.href : '',
        contentId: '',
        channelId: '',
        query: '',
        supported: false,
      };
    }

    const legacyKind = legacyRouteKind(u.pathname, u.hostname);
    let kind = 'unsupported';
    let contentId = '';
    let channelId = '';
    let query = '';
    let part = '';
    let startTime = '';
    let hash = '';

    if (legacyKind === 'explore') {
      kind = 'home';
    } else if (legacyKind === 'channel') {
      kind = 'channel';
      channelId = channelFromPath(u.pathname)?.id || '';
    } else if (legacyKind === 'search') {
      kind = 'search';
      query = u.searchParams.get('keyword') || u.searchParams.get('q') || '';
    } else if (legacyKind === 'note') {
      kind = 'video';
      const vt = parseVideoTarget(u.href);
      contentId = vt?.contentId || videoId(u.href);
      part = vt?.part || '';
      startTime = vt?.startTime || '';
      hash = vt?.hash || '';
    }

    return {
      siteId: 'bilibili',
      kind,
      legacyKind,
      routeKey: u.pathname + u.search,
      rawUrl: u.href,
      contentId,
      channelId,
      query,
      part,
      startTime,
      hash,
      supported: kind !== 'unsupported',
    };
  }

  function resolveNavTarget(target) {
    if (!target) return '';
    if (target === 'home') return 'https://www.bilibili.com/';
    if (target === 'search') return 'https://search.bilibili.com/';
    if (String(target).startsWith('channel:')) {
      const found = CHANNELS.find((c) => c.id === target);
      return found ? resolveChannelUrl(found) : '';
    }
    return resolveSafeBilibiliUrl(target, win?.location?.href || 'https://www.bilibili.com/');
  }

  function getCapabilities(route = resolveRoute(win?.location || 'https://www.bilibili.com/')) {
    const kind = route?.kind || 'unsupported';
    return normalizeSiteCapabilities({
      feed: kind === 'home' || kind === 'channel',
      channels: true,
      search: Boolean(doc),
      videoDetail: kind === 'video' || Boolean(doc?.querySelector?.('#viewbox_report')),
      playerBorrow: Boolean(doc?.querySelector?.('#bilibili-player')),
      comments: Boolean(doc?.querySelector?.('bili-comments')),
      commentEditorBorrow: Boolean(doc?.querySelector?.('bili-comments')),
      like: Boolean(doc?.querySelector?.('.video-like')),
      bookmark: Boolean(doc?.querySelector?.('.video-fav')),
      follow: Boolean(doc?.querySelector?.('.follow-btn, .bili-follow-btn')),
      account: Boolean(
        doc?.querySelector?.('.header-avatar-wrap, .header-entry-mini, .header-login-entry, .go-login-btn, .login-btn'),
      ),
      nativeFallback: true,
    });
  }

  function readCurrentVideo() {
    if (!doc) return null;
    const id = videoId(win?.location?.href || '');
    const title = doc.querySelector('h1.video-title, #viewbox_report h1');
    if (!id || !title) return null;
    const author = doc.querySelector('.up-name, .staff-name');
    const profile = author?.href || '';
    return {
      id,
      href: win?.location?.href || `https://www.bilibili.com/video/${id}/`,
      text: title.getAttribute('title') || title.textContent.trim(),
      name: author?.textContent?.trim() || 'UP主',
      handle: profile.match(/\/([0-9]+)(?:\/|$)/)?.[1] || '',
      profileHref: profile,
      avatar: safeImage(doc.querySelector('.up-avatar img, .up-face img, .staff-face img')?.src || ''),
      time: text(doc, '.pubdate-text'),
      photos: [],
      video: {
        hasVideo: true,
        poster: safeImage(doc.querySelector('meta[property="og:image"]')?.content || ''),
      },
      viewCount: text(doc, '.view-text'),
      likeCount: text(doc, '.video-like-info'),
      rtCount: text(doc, '.video-fav-info'),
      replyCount: '',
      liked: Boolean(doc.querySelector('.video-like')?.classList.contains('on')),
      retweeted: Boolean(doc.querySelector('.video-fav')?.classList.contains('on')),
    };
  }

  function readSeasonCardData(a) {
    const target = parseSeasonTarget(a?.href);
    if (!target) return null;
    const container = a.closest?.('.hot-item,.horizontal-ratio-item-inner,.vertical-ratio-item-inner') || a;
    const titleEl = container.querySelector?.('.season-cover-title,.home-cell-desc-title,.title,.hover-title');
    const title = titleEl?.getAttribute?.('title')?.trim() || titleEl?.textContent?.trim() || a.getAttribute?.('title')?.trim();
    if (!title) return null;
    return {
      id: target.contentId,
      href: target.targetUrl,
      text: title,
      name: `${channelFromPath(win?.location?.pathname)?.label || '剧集'}推荐`,
      handle: '',
      avatar: '',
      photos: [],
      time: '专区推荐',
      nativeContent: true,
      replyCount: '',
    };
  }

  function readSnapshot(route = resolveRoute(win?.location || 'https://www.bilibili.com/')) {
    revision += 1;
    const accountState = readNativeAccountState(doc);
    const account = {
      name: accountState.displayName,
      avatar: accountState.avatarSrc,
      profileUrl: accountState.profileUrl,
      signedIn: accountState.signedIn,
      targetType: accountState.targetType,
    };

    const conversations = PINNED.map((p) => ({
      id: p.id,
      name: p.name,
      preview: p.preview,
      time: p.tab === 'explore' ? '刚刚' : '',
      tag: p.tag,
      routeTarget: p.path,
    }));

    const items = [];
    const seenIds = new Set();
    if (doc) {
      const current = readCurrentVideo();
      const cards = [...doc.querySelectorAll(CARD)].filter(
        (el) => !el.closest?.('.dingbili-theme-shell,.im-chat-panel,.im-list-panel'),
      );
      for (const el of cards) {
        const parsed = extractTweet(el, {
          getCurrentVideo: readCurrentVideo,
          getSeasonCardData: readSeasonCardData,
        });
        if (parsed && !seenIds.has(parsed.id)) {
          seenIds.add(parsed.id);
          items.push({
            id: parsed.id,
            contentId: parsed.id,
            targetUrl: parsed.href,
            title: parsed.text,
            text: parsed.text,
            author: parsed.name,
            authorHandle: parsed.handle,
            profileUrl: parsed.profileHref,
            time: parsed.time,
            poster: parsed.video?.poster || '',
            viewCount: parsed.viewCount || '',
            likeCount: parsed.likeCount || '',
            bookmarkCount: parsed.rtCount || '',
            replyCount: parsed.replyCount || '',
          });
        }
      }
      if (current && !seenIds.has(current.id)) {
        seenIds.add(current.id);
        items.unshift({
          id: current.id,
          contentId: current.id,
          targetUrl: current.href,
          title: current.text,
          text: current.text,
          author: current.name,
          authorHandle: current.handle,
          profileUrl: current.profileHref,
          time: current.time,
          poster: current.video?.poster || '',
          viewCount: current.viewCount || '',
          likeCount: current.likeCount || '',
          bookmarkCount: current.rtCount || '',
          replyCount: '',
        });
      }
    }

    const pin = route?.kind === 'video' ? readCurrentVideo() : null;
    let detail = null;
    if (pin) {
      commentsManager.setActiveVideo(pin.id);
      const scanned = commentsManager.scanComments({ videoId: pin.id });
      const replies = scanned.roots.length
        ? scanned.roots.map((r) => ({
            id: r.commentKey,
            commentKey: r.commentKey,
            rpid: r.rpid,
            author: r.authorName,
            text: r.bodyText || r.contentText,
            contentText: r.contentText,
            time: r.time,
            images: r.images,
            emojis: r.emojis,
            historicalQuote: r.historicalQuote,
            identityConfidence: r.identityConfidence,
            recycled: r.recycled,
            subReplies: r.subReplies || [],
            subPagination: r.subPagination,
          }))
        : collectShadowReplies(doc, pin.id);
      detail = {
        pin: {
          id: pin.id,
          contentId: pin.id,
          targetUrl: pin.href,
          title: pin.text,
          text: pin.text,
          author: pin.name,
          viewCount: pin.viewCount,
        },
        replies,
        pagination: {
          main: scanned.mainPagination,
          sub: scanned.subPagination,
          mainLabel: formatPaginationLabel(scanned.mainPagination),
        },
      };
    }

    let activeConversationId = 'explore';
    if (route?.kind === 'channel' && route.channelId) activeConversationId = route.channelId;
    else if (route?.kind === 'search') activeConversationId = 'search';

    const status = !route?.supported
      ? 'unavailable'
      : items.length > 0 || detail?.pin
        ? 'ready'
        : 'empty';

    return {
      siteId: 'bilibili',
      routeKey: route?.routeKey || '/',
      revision,
      status,
      reason: status === 'unavailable' ? 'unsupported-route' : '',
      account,
      conversations,
      activeConversationId,
      items,
      detail,
      search: route?.kind === 'search' ? { keyword: route.query || '', results: items } : null,
    };
  }

  function observe(route, onChange, sessionScope = null) {
    const MutationObs = win?.MutationObserver || globalThis.MutationObserver;
    if (!doc?.body || typeof MutationObs !== 'function') return () => {};
    const mo = new MutationObs(() => {
      onChange?.();
    });
    mo.observe(doc.body, { childList: true, subtree: true });
    sessionScope?.addObserver?.(mo);
    return () => {
      mo.disconnect();
    };
  }

  function navigateTo(rawTarget) {
    const url = resolveNavTarget(rawTarget);
    if (!url) return createActionResult('unavailable', { reason: 'unsafe-or-invalid-url' });
    win?.location?.assign?.(url);
    return createActionResult('confirmed', { targetUrl: url });
  }

  function clickNative(selector, reasonUnavailable) {
    const btn = doc?.querySelector?.(selector);
    if (!btn) {
      return createActionResult('nativeFallback', { reason: reasonUnavailable });
    }
    btn.click();
    return createActionResult('confirmed');
  }

  function act(intent) {
    if (!intent || typeof intent !== 'object') {
      return createActionResult('unavailable', { reason: 'invalid-intent' });
    }
    if (intent.type === 'enterNativeMode') {
      onNativeMode?.();
      return createActionResult('confirmed');
    }
    if (intent.type === 'openItem') {
      return navigateTo(intent.targetUrl || (intent.id ? `/video/${intent.id}/` : ''));
    }
    if (intent.type === 'selectConversation') {
      const target = intent.targetUrl || intent.routeTarget || intent.id;
      return navigateTo(target === 'explore' ? 'home' : target);
    }
    if (intent.type === 'search') {
      const searchUrl = buildSearchUrl(intent.keyword || '');
      if (!searchUrl) return createActionResult('unavailable', { reason: 'empty-keyword' });
      return navigateTo(searchUrl);
    }
    if (intent.type === 'searchPage') {
      const sel = intent.direction === 'prev' ? '.vui_pagenation--btn-side:first-child' : '.vui_pagenation--btn-side:last-child, [data-page="next"]';
      return clickNative(sel, 'pagination-control-missing');
    }
    if (intent.type === 'refresh') {
      const btn = [...(doc?.querySelectorAll?.('button') || [])].find(
        (b) => !b.closest?.('.dingbili-theme-shell') && b.textContent?.trim() === '换一换',
      );
      if (btn) {
        btn.click();
        return createActionResult('confirmed');
      }
      return createActionResult('nativeFallback', { reason: 'refresh-control-missing' });
    }
    if (intent.type === 'like') return clickNative('.video-like', 'native-like-unavailable');
    if (intent.type === 'bookmark') return clickNative('.video-fav', 'native-bookmark-unavailable');
    if (intent.type === 'follow') return clickNative('.follow-btn, .bili-follow-btn', 'native-follow-unavailable');
    if (intent.type === 'openAccount') {
      const outcome = openNativeAccountEntry({
        doc,
        navigate: (url) => navigateTo(url).status === 'confirmed',
        onNativeMode,
      });
      if (outcome.targetType === 'native-fallback') {
        return createActionResult('nativeFallback', { reason: 'account-login-required-native' });
      }
      return createActionResult('confirmed', { action: outcome.action, targetType: outcome.targetType, targetUrl: outcome.targetUrl });
    }
    if (intent.type === 'reply' || intent.type === 'cancelReply') {
      return createActionResult('pending', { reason: 'delegated-to-native-editor' });
    }
    if (intent.type === 'loadMoreComments' || intent.type === 'retryComments') {
      const fn = intent.type === 'retryComments' ? commentsManager.retryRoot : commentsManager.loadMoreRoot;
      fn();
      return createActionResult('pending', { reason: 'comment-root-pagination-started' });
    }
    if (intent.type === 'loadMoreSubReplies' || intent.type === 'retrySubReplies') {
      const fn = intent.type === 'retrySubReplies' ? commentsManager.retrySub : commentsManager.loadMoreSub;
      fn(intent.commentKey || intent.id || '');
      return createActionResult('pending', { reason: 'comment-sub-pagination-started' });
    }
    return createActionResult('unavailable', { reason: `unsupported-intent:${intent.type}` });
  }

  function borrowNodeExclusive(slotEl, selector, getRec, setRec, missingReason) {
    if (!doc || !slotEl) return null;
    const prev = getRec();
    if (prev) {
      prev.release();
    }
    const host = doc.querySelector(selector);
    if (!host) {
      return {
        ok: false,
        reason: missingReason,
        host: null,
        release() {},
      };
    }
    const parent = host.parentNode;
    const nextSibling = host.nextSibling;
    const origStyle = host.getAttribute('style');
    const anchor = doc.createComment ? doc.createComment(`dingbili-anchor:${selector}`) : null;
    if (anchor && parent) parent.insertBefore(anchor, host);
    slotEl.appendChild(host);

    let released = false;
    const handle = {
      ok: true,
      host,
      release() {
        if (released) return;
        released = true;
        if (getRec() === handle) setRec(null);
        for (const media of host.querySelectorAll?.('video, audio') || []) {
          try {
            if (!media.paused && typeof media.pause === 'function') media.pause();
          } catch {
            // ignore
          }
        }
        if (origStyle == null) host.removeAttribute('style');
        else host.setAttribute('style', origStyle);
        const stray = [...(doc.querySelectorAll?.(selector) || [])].some((el) => el !== host);
        if (stray) {
          if (host.isConnected) host.remove();
        } else if (anchor?.isConnected) {
          anchor.replaceWith(host);
        } else if (parent?.isConnected) {
          parent.insertBefore(host, nextSibling?.parentNode === parent ? nextSibling : null);
        } else if (host.isConnected) {
          host.remove();
        }
        if (anchor?.isConnected) anchor.remove();
      },
    };
    setRec(handle);
    return handle;
  }

  function borrowPlayer(route, slotEl) {
    return borrowNodeExclusive(
      slotEl,
      '#bilibili-player',
      () => activePlayerRecord,
      (v) => {
        activePlayerRecord = v;
      },
      'player-host-missing',
    );
  }

  function borrowEditor(route, slotEl) {
    return borrowNodeExclusive(
      slotEl,
      'bili-comments',
      () => activeEditorRecord,
      (v) => {
        activeEditorRecord = v;
      },
      'comment-editor-host-missing',
    );
  }

  return Object.freeze({
    id: 'bilibili',
    displayName: 'Bilibili',
    match,
    resolveRoute,
    resolveNavTarget,
    getCapabilities,
    readSnapshot,
    observe,
    act,
    borrowPlayer,
    borrowEditor,
    getHostCss: getBilibiliHostCss,
  });
}
