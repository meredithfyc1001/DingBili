import { escapeHtml } from '../../core/format.js';
import { getThemeIcon } from './icons.js';
import { buildThemeCss } from './styles.js';

export function svgFaviconHref(theme) {
  const accent = theme?.accent || '#1A87FF';
  const letter = theme?.letter || '钉';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${accent}"/><text x="32" y="42" text-anchor="middle" font-size="28" fill="#fff" font-family="sans-serif">${letter}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function resolveDarkEffective(win, colorTheme) {
  if (colorTheme === 'dark') return true;
  if (colorTheme === 'light') return false;
  try {
    return Boolean(win?.matchMedia?.('(prefers-color-scheme: dark)').matches);
  } catch {
    return false;
  }
}

/**
 * Site-agnostic ThemeAdapter factory backed by shared icons, layout CSS, and declarative theme definition.
 */
export function createThemeAdapter(definition) {
  const iconMap = {};
  const navItems = [...(definition.nav?.real || []), ...(definition.nav?.deco || [])];
  for (const item of navItems) {
    if (item?.icon) {
      iconMap[item.icon] = getThemeIcon(definition.id, item.icon);
    }
  }
  for (const key of ['msg', 'search', 'sun', 'moon', 'swap', 'more', 'check', 'refresh', 'heart', 'bookmark', 'reply', 'back', 'video']) {
    if (!iconMap[key]) iconMap[key] = getThemeIcon(definition.id, key);
  }

  function getCss(tokens = {}) {
    return buildThemeCss(definition, tokens);
  }

  function getFaviconHref() {
    return svgFaviconHref(definition);
  }

  function mount({
    doc = typeof document !== 'undefined' ? document : null,
    root = null,
    ownership = null,
    sessionScope = null,
    model = {},
    themes = [],
    onIntent = () => {},
    onBorrowPlayer = null,
    onBorrowEditor = null,
  } = {}) {
    if (!doc) {
      throw new Error(`ThemeAdapter "${definition.id}" requires a Document instance`);
    }
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : globalThis);
    const hostRoot = root || doc.body || doc.documentElement;
    let currentModel = model;
    let skinMenuOpen = false;
    let currentBorrowPlayer = null;
    let currentBorrowEditor = null;

    const styleEl = doc.createElement('style');
    styleEl.id = 'dingbili-im-theme';
    styleEl.dataset.themeId = definition.id;
    styleEl.textContent =
      getCss({
        rootClass: 'im-theme',
        darkClass: 'im-dark',
        lockClass: 'im-skin-lock',
      }) + (currentModel?.hostCss ? `\n${currentModel.hostCss}` : '');
    (doc.head || doc.documentElement).appendChild(styleEl);
    sessionScope?.trackNode?.(styleEl);

    const container = doc.createElement('div');
    container.className = 'dingbili-theme-shell';
    container.dataset.themeId = definition.id;
    hostRoot.appendChild(container);
    sessionScope?.trackNode?.(container);

    function applyDocumentTokens(m) {
      const dark = resolveDarkEffective(win, m?.preferences?.colorTheme || 'auto');
      if (ownership) {
        ownership.addRootClass('im-theme');
        ownership.addRootClass('im-skin-lock');
        ownership.toggleRootClass('im-dark', dark);
        ownership.toggleRootClass('im-hide-media', Boolean(m?.preferences?.hideMedia));
        if (m && 'viewportTopicOpen' in m) {
          ownership.toggleRootClass('im-topic-open', Boolean(m.viewportTopicOpen));
        }
        ownership.setRootAttr('data-xim-skin', definition.id);
        ownership.setRootAttr('data-xim-dark', dark ? '1' : '0');
        ownership.setRootAttr('data-xim-mask', m?.preferences?.maskAvatar ? '1' : '0');
        ownership.setRootColorScheme(dark ? 'dark' : 'light');
        ownership.setRootStyleProp('--im-nav', `${definition.layout.railWidth}px`);
        ownership.setRootStyleProp('--im-list', `${definition.layout.listWidth}px`);
        ownership.setRootStyleProp('--im-header-h', `${definition.layout.titlebarHeight}px`);
        ownership.setRootStyleProp('--im-strip', `${definition.layout.stripWidth || 0}px`);
        ownership.setRootStyleProp('--im-nav2w', '0px');
        ownership.applyFavicon(getFaviconHref(), { injectedId: 'dingbili-favicon' });

        const conv = (m?.conversations || []).find((c) => c.id === m?.activeConversationId);
        const heading = m?.localChat?.title || conv?.name || m?.detail?.pin?.text || definition.orgName;
        ownership.setTitle(`${heading} - ${definition.label}`);
      }
    }

    function renderIcon(key) {
      return iconMap[key] || getThemeIcon(definition.id, key);
    }

    function render(m) {
      currentModel = m || {};
      applyDocumentTokens(currentModel);

      if (currentBorrowPlayer) {
        currentBorrowPlayer.release?.();
        currentBorrowPlayer = null;
      }
      if (currentBorrowEditor) {
        currentBorrowEditor.release?.();
        currentBorrowEditor = null;
      }

      const layout = definition.layout;
      const dark = resolveDarkEffective(win, currentModel?.preferences?.colorTheme || 'auto');
      const convs = currentModel.conversations || [];
      const activeId = currentModel.activeConversationId || convs[0]?.id || 'home';
      const activeConv = convs.find((c) => c.id === activeId) || convs[0] || { id: activeId, name: definition.orgName };
      const caps = currentModel.capabilities || {};
      const account = currentModel.account || {};
      const items = currentModel.items || [];
      const detail = currentModel.detail || null;
      const localChat = currentModel.localChat || null;
      const searchState = currentModel.search || null;

      const skinMenuHtml = skinMenuOpen
        ? `<div class="xim-skin-menu" role="menu">
            ${(themes.length ? themes : [{ id: definition.id, label: definition.label }])
              .map(
                (t) =>
                  `<button type="button" class="xim-skin-item${t.id === definition.id ? ' active' : ''}" data-skin="${escapeHtml(t.id)}"><span>${escapeHtml(t.label)}</span></button>`,
              )
              .join('')}
            <div class="xim-skin-sep"></div>
            <button type="button" class="xim-skin-item" data-mode="native"><span>原版页面</span></button>
          </div>`
        : '';

      const titlebarHtml =
        layout.titlebarHeight > 0
          ? `<header class="im-titlebar" data-theme="${escapeHtml(definition.id)}">
              <div class="im-titlebar-left">
                <button type="button" class="me-chip" data-action="open-account" title="${escapeHtml(account.name || '账号')}">
                  <span>${escapeHtml((account.name || definition.letter).slice(0, 1))}</span>
                </button>
                <span class="im-titlebar-org">${escapeHtml(currentModel?.preferences?.orgName || definition.orgName)}</span>
              </div>
              <div class="im-titlebar-right">
                <button type="button" class="im-titlebar-btn im-dark-toggle" data-action="toggle-color">${dark ? '浅色' : '深色'}</button>
                <button type="button" class="im-titlebar-btn xim-skin-btn" data-action="toggle-skin-menu">切换外观</button>
                <button type="button" class="im-titlebar-btn" data-mode="native">原版</button>
              </div>
            </header>`
          : '';

      const realNav = (definition.nav?.real || [])
        .map(
          (it) =>
            `<button type="button" class="im-rail-item${it.key === 'explore' ? ' active' : ''}" data-key="${escapeHtml(it.key)}" data-route-target="${escapeHtml(it.routeTarget || '')}">${renderIcon(it.icon)}<span>${escapeHtml(it.label)}</span></button>`,
        )
        .join('');
      const decoNav = (definition.nav?.deco || [])
        .map((it) => {
          const isDeco = !it.routeTarget;
          const attrs = isDeco
            ? ' data-decorative="1" title="仅外观装饰，未接入真实企业 IM 服务"'
            : '';
          return `<button type="button" class="im-rail-item" data-key="${escapeHtml(it.key)}" data-route-target="${escapeHtml(it.routeTarget || '')}"${attrs}>${renderIcon(it.icon)}<span>${escapeHtml(it.label)}</span></button>`;
        })
        .join('');
      const bottomActionsHtml =
        layout.actions === 'rail-bottom'
          ? `<div class="im-rail-bottom">
              <button type="button" class="im-rail-item im-dark-toggle" data-action="toggle-color">${renderIcon(dark ? 'sun' : 'moon')}<span>${dark ? '浅色' : '深色'}</span></button>
              <button type="button" class="im-rail-item xim-skin-btn" data-action="toggle-skin-menu">${renderIcon('swap')}<span>切换外观</span></button>
              <button type="button" class="im-rail-item" data-mode="native"><span>原版</span></button>
            </div>`
          : '';

      const railHtml = `<nav class="im-rail${layout.compact ? ' im-rail-compact' : ''}" aria-label="IM 导航">
        <div class="im-rail-head">
          <button type="button" class="im-rail-me" data-action="open-account">${escapeHtml(account.name || '我')}</button>
        </div>
        ${layout.compact ? '' : `<button type="button" class="im-search-launcher" data-open-search="1">${renderIcon('search')}<span>搜索</span></button>`}
        <div class="im-rail-items">${realNav}${decoNav}</div>
        ${bottomActionsHtml}
      </nav>`;

      const stripHtml =
        layout.stripWidth > 0 ? `<nav class="im-strip" aria-label="快捷"></nav>` : '';

      const listHtml = `<aside class="im-list-panel">
        <header class="im-list-head">
          <strong>${escapeHtml(definition.label)} · 会话</strong>
        </header>
        <div class="im-list-body">
          ${convs
            .map(
              (c) => `<button type="button" class="im-conv${c.id === activeId ? ' active' : ''}"${c.id === activeId ? ' aria-current="true"' : ''} data-id="${escapeHtml(c.id)}" data-route-target="${escapeHtml(c.routeTarget || c.path || '')}">
                <span class="im-conv-title">${escapeHtml(c.name || c.id)}</span>
                <span class="im-conv-preview">${escapeHtml(c.preview || '')}</span>
                <span class="im-conv-time">${escapeHtml(c.time || '')}</span>
              </button>`,
            )
            .join('')}
        </div>
      </aside>`;

      const fallbackBannerHtml = currentModel.fallbackNotice
        ? `<div class="im-fallback-banner" role="status">
            <span>${escapeHtml(currentModel.fallbackNotice)}</span>
            <button type="button" data-action="native-fallback">切到原版页面</button>
          </div>`
        : '';

      let bodyHtml = '';
      if (localChat) {
        const msgs = (localChat.messages || [])
          .map(
            (msg) => `<div class="im-colleague-message${msg.me ? ' me' : ''}">
              <div class="im-colleague-author">${escapeHtml(msg.author || '同事')} <time>${escapeHtml(msg.time || '')}</time></div>
              <div class="im-colleague-bubble">${escapeHtml(msg.text || '')}</div>
            </div>`,
          )
          .join('');
        bodyHtml = `<section class="im-colleague-view" data-id="${escapeHtml(localChat.id)}">
          <header>
            <strong>${escapeHtml(localChat.title || localChat.id)}</strong>
            <button type="button" class="im-colleague-close" data-action="close-local">关闭</button>
          </header>
          <div class="im-colleague-history">${msgs || '<div class="im-chat-empty">暂无本地消息</div>'}</div>
          <form class="im-colleague-compose">
            <textarea class="im-local-input" placeholder="发送本地模拟消息（仅本地保存）"></textarea>
            <button type="submit">发送</button>
          </form>
        </section>`;
      } else if (searchState) {
        const rows = (searchState.results || items)
          .map(
            (it) => `<div class="im-msg" data-item-id="${escapeHtml(it.id)}">
              <a class="im-item-open" href="${escapeHtml(it.targetUrl || '#')}" data-item-id="${escapeHtml(it.id)}" data-target-url="${escapeHtml(it.targetUrl || '')}">${escapeHtml(it.title || it.text || it.id)}</a>
              <span class="im-msg-author">${escapeHtml(it.author || '')}</span>
            </div>`,
          )
          .join('');
        bodyHtml = `<section class="im-search-view is-open">
          <div class="im-search-bar">
            <input type="search" class="im-search-input" value="${escapeHtml(searchState.keyword || '')}" placeholder="搜索内容" />
            <button type="button" data-action="search-submit">搜索</button>
            <button type="button" data-page="next" ${caps.search ? '' : 'disabled'}>下一页</button>
          </div>
          <div class="im-search-results">${rows || '<div class="im-chat-empty">暂无搜索结果</div>'}</div>
        </section>`;
      } else if (detail && detail.pin) {
        const pin = detail.pin;
        const replies = (detail.replies || [])
          .map(
            (rep) => `<div class="im-comment-row" data-comment-id="${escapeHtml(rep.id)}">
              <div class="im-comment-meta">${escapeHtml(rep.author || '用户')} · ${escapeHtml(rep.time || '')}</div>
              <div class="im-comment-text">${escapeHtml(rep.text || '')}</div>
              ${
                caps.commentEditorBorrow
                  ? `<button type="button" class="im-inline-reply" data-reply-id="${escapeHtml(rep.id)}" data-reply-author="${escapeHtml(rep.author || '')}">回复</button>`
                  : `<button type="button" class="im-inline-reply is-disabled" data-action="native-fallback">原版回复</button>`
              }
            </div>`,
          )
          .join('');
        bodyHtml = `<section class="im-detail-view is-open">
          <div class="im-thread-pin" data-item-id="${escapeHtml(pin.id)}">
            <h2 class="im-detail-title">${escapeHtml(pin.title || pin.text || pin.id)}</h2>
            <div class="im-detail-sub">${escapeHtml(pin.author || '')}</div>
            <div class="im-video-slot"></div>
            <div class="im-thread-pin-actions">
              <button type="button" data-action="like-item" data-item-id="${escapeHtml(pin.id)}" ${caps.like ? '' : 'data-capability-missing="like"'}>点赞</button>
              <button type="button" data-action="bookmark-item" data-item-id="${escapeHtml(pin.id)}" ${caps.bookmark ? '' : 'data-capability-missing="bookmark"'}>收藏</button>
              <button type="button" data-action="native-fallback">原版详情</button>
            </div>
          </div>
          <div class="im-detail-comments">${replies || '<div class="im-chat-empty">暂无评论</div>'}</div>
          <div class="im-editor-slot"></div>
        </section>`;
      } else {
        const feedHtml = items.length
          ? items
              .map(
                (it) => `<article class="im-msg" data-item-id="${escapeHtml(it.id)}">
                  <div class="im-msg-head">
                    <span class="im-msg-author">${escapeHtml(it.author || '')}</span>
                    <span class="im-msg-time">${escapeHtml(it.time || '')}</span>
                  </div>
                  <div class="im-msg-bubble">
                    <a class="im-item-open" href="${escapeHtml(it.targetUrl || '#')}" data-item-id="${escapeHtml(it.id)}" data-target-url="${escapeHtml(it.targetUrl || '')}">${escapeHtml(it.title || it.text || it.id)}</a>
                  </div>
                  <div class="im-msg-tools">
                    <button type="button" data-action="like-item" data-item-id="${escapeHtml(it.id)}">赞</button>
                    <button type="button" data-action="bookmark-item" data-item-id="${escapeHtml(it.id)}">收藏</button>
                  </div>
                </article>`,
              )
              .join('')
          : `<div class="im-chat-empty"><p>${escapeHtml(currentModel.snapshotStatus === 'loading' ? '正在同步内容…' : '暂无内容')}</p><button type="button" data-action="native-fallback">切回原版页面</button></div>`;
        bodyHtml = `<div class="im-feed-col">${feedHtml}</div>`;
      }

      const mainHtml = `<main class="im-chat-panel" data-site="${escapeHtml(currentModel.siteId || '')}" data-theme="${escapeHtml(definition.id)}">
        <header class="im-chat-head">
          <div class="im-chat-head-main">
            <button type="button" class="im-icon-btn im-narrow-back-btn" data-action="narrow-back" aria-label="返回会话列表" title="返回会话列表">${renderIcon('back')}</button>
            <div class="im-chat-title">${escapeHtml(activeConv?.name || definition.orgName)}</div>
          </div>
          <div class="im-chat-actions">
            ${caps.feed ? '<button type="button" class="im-refresh-btn" data-action="refresh">刷新</button>' : ''}
            ${caps.search ? '<button type="button" class="im-search-btn" data-open-search="1">搜索</button>' : ''}
            <button type="button" class="im-native-btn" data-action="native-fallback">原版页</button>
          </div>
        </header>
        ${fallbackBannerHtml}
        <div class="im-chat-body">${bodyHtml}</div>
      </main>`;

      container.innerHTML = `${titlebarHtml}${railHtml}${stripHtml}${listHtml}${mainHtml}${skinMenuHtml}`;

      if (detail?.pin) {
        const videoSlot = container.querySelector('.im-video-slot');
        if (videoSlot && caps.playerBorrow && typeof onBorrowPlayer === 'function') {
          currentBorrowPlayer = onBorrowPlayer(videoSlot);
        }
        const editorSlot = container.querySelector('.im-editor-slot');
        if (editorSlot && caps.commentEditorBorrow && typeof onBorrowEditor === 'function') {
          currentBorrowEditor = onBorrowEditor(editorSlot);
        }
      }
    }

    function handleClick(e) {
      const target = e.target;
      if (!target || !container.contains(target)) return;

      const skinToggle = target.closest('[data-action="toggle-skin-menu"], .xim-skin-btn');
      if (skinToggle) {
        e.preventDefault();
        skinMenuOpen = !skinMenuOpen;
        render(currentModel);
        return;
      }

      const skinChoice = target.closest('.xim-skin-menu [data-skin]');
      if (skinChoice) {
        e.preventDefault();
        skinMenuOpen = false;
        onIntent({ type: 'switchTheme', themeId: skinChoice.dataset.skin });
        return;
      }

      const nativeTrigger = target.closest('[data-mode="native"], [data-action="native-fallback"]');
      if (nativeTrigger) {
        e.preventDefault();
        skinMenuOpen = false;
        onIntent({ type: 'enterNativeMode' });
        return;
      }

      const colorBtn = target.closest('[data-action="toggle-color"]');
      if (colorBtn) {
        e.preventDefault();
        onIntent({ type: 'switchColorTheme' });
        return;
      }

      const accountBtn = target.closest('[data-action="open-account"]');
      if (accountBtn) {
        e.preventDefault();
        onIntent({ type: 'openAccount' });
        return;
      }

      const closeLocal = target.closest('[data-action="close-local"]');
      if (closeLocal) {
        e.preventDefault();
        onIntent({ type: 'closeLocalConversation' });
        return;
      }

      const narrowBack = target.closest('[data-action="narrow-back"]');
      if (narrowBack) {
        e.preventDefault();
        onIntent({ type: 'narrowBack' });
        return;
      }

      const convBtn = target.closest('.im-conv');
      if (convBtn) {
        e.preventDefault();
        onIntent({
          type: 'selectConversation',
          id: convBtn.dataset.id,
          routeTarget: convBtn.dataset.routeTarget || '',
        });
        return;
      }

      const navBtn = target.closest('.im-rail-item[data-key]');
      if (navBtn) {
        if (navBtn.dataset.routeTarget) {
          e.preventDefault();
          onIntent({
            type: 'selectConversation',
            id: navBtn.dataset.key,
            routeTarget: navBtn.dataset.routeTarget,
          });
          return;
        }
        if (navBtn.dataset.decorative === '1') {
          e.preventDefault();
          onIntent({
            type: 'decorativeControl',
            key: navBtn.dataset.key,
            label: navBtn.textContent?.trim() || navBtn.dataset.key,
          });
          return;
        }
      }

      const openItemLink = target.closest('.im-item-open');
      if (openItemLink) {
        e.preventDefault();
        onIntent({
          type: 'openItem',
          id: openItemLink.dataset.itemId,
          targetUrl: openItemLink.dataset.targetUrl || '',
        });
        return;
      }

      const refreshBtn = target.closest('[data-action="refresh"]');
      if (refreshBtn) {
        e.preventDefault();
        onIntent({ type: 'refresh' });
        return;
      }

      const likeBtn = target.closest('[data-action="like-item"]');
      if (likeBtn) {
        e.preventDefault();
        onIntent({ type: 'like', id: likeBtn.dataset.itemId });
        return;
      }

      const bmBtn = target.closest('[data-action="bookmark-item"]');
      if (bmBtn) {
        e.preventDefault();
        onIntent({ type: 'bookmark', id: bmBtn.dataset.itemId });
        return;
      }

      const replyBtn = target.closest('[data-reply-id]');
      if (replyBtn) {
        e.preventDefault();
        onIntent({
          type: 'reply',
          commentId: replyBtn.dataset.replyId,
          author: replyBtn.dataset.replyAuthor || '',
        });
        return;
      }

      const nextPageBtn = target.closest('[data-page="next"]');
      if (nextPageBtn) {
        e.preventDefault();
        onIntent({ type: 'searchPage', direction: 'next' });
        return;
      }

      const searchSubmit = target.closest('[data-action="search-submit"]');
      if (searchSubmit) {
        e.preventDefault();
        const input = container.querySelector('.im-search-input');
        onIntent({ type: 'search', keyword: input ? input.value : '' });
        return;
      }
    }

    function handleSubmit(e) {
      const form = e.target?.closest?.('.im-colleague-compose');
      if (!form || !container.contains(form)) return;
      e.preventDefault();
      const ta = form.querySelector('.im-local-input');
      const val = ta ? ta.value : '';
      if (ta) ta.value = '';
      onIntent({
        type: 'sendLocalMessage',
        id: currentModel?.localChat?.id || 'fake:0',
        text: val,
      });
    }

    if (sessionScope) {
      sessionScope.addListener(container, 'click', handleClick);
      sessionScope.addListener(container, 'submit', handleSubmit);
    } else {
      container.addEventListener('click', handleClick);
      container.addEventListener('submit', handleSubmit);
    }

    render(currentModel);

    return {
      id: definition.id,
      getElement: () => container,
      update: (nextModel) => render(nextModel),
      destroy: () => {
        if (currentBorrowPlayer) {
          currentBorrowPlayer.release?.();
          currentBorrowPlayer = null;
        }
        if (currentBorrowEditor) {
          currentBorrowEditor.release?.();
          currentBorrowEditor = null;
        }
        if (!sessionScope) {
          container.removeEventListener('click', handleClick);
          container.removeEventListener('submit', handleSubmit);
        }
        if (container.isConnected) container.remove();
        if (styleEl.isConnected) styleEl.remove();
      },
    };
  }

  return Object.freeze({
    id: definition.id,
    label: definition.label,
    orgName: definition.orgName,
    letter: definition.letter,
    accent: definition.accent,
    layout: Object.freeze({ ...definition.layout }),
    nav: definition.nav,
    colors: definition.colors,
    icons: Object.freeze(iconMap),
    getCss,
    getFaviconHref,
    mount,
  });
}
