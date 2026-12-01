export const HOST_REPLY_ATTRS = Object.freeze(['data-bilishu-reply', 'data-dingbili-reply']);
export const THREAD_REPLY_ATTRS = Object.freeze(['data-bilishu-active-reply', 'data-dingbili-active-reply']);

const EDITOR_CSS = {
  'BILI-COMMENTS': `:host{display:block!important;min-height:72px;--bg1:#fff;--bg2:#f7f8fa;--text1:#1f2329;--text2:#646a73;--brand_blue:#4e6ef2;color:#1f2329;color-scheme:light} #feed,#new,#continuations{display:none!important} #contents{display:none!important} :host([data-bilishu-reply]) #header{display:none!important} :host([data-bilishu-reply]) #contents,:host([data-bilishu-reply]) #feed,:host([data-bilishu-reply]) #new{display:block!important} #feed>:not([data-bilishu-active-reply]),#new>:not([data-bilishu-active-reply]){display:none!important} #reply-commentbox{padding:0!important} #reply-commentbox>bili-comment-box{padding:0!important} :host([data-dingbili-send-blocked="1"]) #pub button{opacity:.38!important;cursor:not-allowed!important}`,
  'BILI-COMMENT-THREAD-RENDERER': `bili-comment-renderer,bili-comment-replies-renderer,#replies,#div{display:none!important}#reply-container{display:block!important;padding:0!important}bili-comment-box{padding:0!important}`,
  'BILI-COMMENTS-HEADER-RENDERER': `#navbar{display:none!important}.bili-comments-bottom-fixed-wrapper{position:static!important;inset:auto!important;width:100%!important;z-index:auto!important}.bili-comments-bottom-fixed-wrapper>div{padding:0!important;border:0!important}#commentbox{height:auto!important;min-height:0!important}`,
  'BILI-COMMENT-BOX': `
    :host{width:100%;--bili-comment-box-display:flex;color:#1f2329;color-scheme:light}
    #user-avatar{display:none!important}
    #comment-area{position:relative;display:flex!important;align-items:center;flex-wrap:wrap;gap:0 16px;box-sizing:border-box;width:100%!important;min-width:0!important;border:1px solid #bfc1c7!important;border-radius:11px!important;background:#fff!important;padding:12px 17px!important;min-height:64px}
    #comment-area:focus-within{border-color:#8093eb!important}
    #body{flex:1;min-width:100px;background:#fff!important;border:0!important;border-radius:0!important}
    #editor{background:#fff!important;border:0!important;padding:4px 0!important;min-height:28px!important}
    #footer{display:flex!important;visibility:visible!important;align-items:center!important;flex-wrap:wrap;gap:12px!important;position:static!important;margin:0!important;padding:0!important;height:auto!important;min-width:0}
    #footer>.tool-btn,#footer>.bilishu-editor-tool{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px;height:28px;padding:0!important;margin:0!important;border:0!important;background:transparent!important;color:#70757f!important;font:23px/1 sans-serif;cursor:pointer}
    #footer>.tool-btn bili-icon{width:23px!important;height:23px!important;font-size:23px!important}
    #footer>.bilishu-editor-tool svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    #footer>.bilishu-editor-tool:disabled{cursor:default;opacity:.55}
    #footer>.bilishu-editor-tool:focus-visible{outline:2px solid #8093eb;outline-offset:3px;border-radius:3px}
    #optional{display:none!important;order:10;flex-basis:100%;font-size:12px;color:#8f959e;min-height:22px}
    :host([data-bilishu-options-open]) #optional,#optional:has(bili-checkbox[checked="true"]),#optional:has(input:checked){display:block!important}
    #pub{margin:0 0 0 6px!important;padding:0!important;flex:none}
    #pub button{display:flex!important;align-items:center;justify-content:center;width:32px!important;height:30px!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;color:#4e6ef2!important;font-size:0!important;border-radius:4px!important;cursor:pointer}
    #pub button::after{content:'';display:block;width:27px;height:27px;background:currentColor;clip-path:polygon(7% 4%,96% 50%,7% 96%,18% 58%,63% 50%,18% 42%)}
    #pub button:disabled{color:#bbbfc5!important;cursor:default}
    :host([data-bilishu-expanded]) #body{flex-basis:100%}
    :host([data-bilishu-expanded]) #editor{min-height:128px!important}
    :host([data-bilishu-expanded]) #footer{margin-left:auto!important;margin-top:8px!important}
    @media(max-width:1100px){#body{flex-basis:100%}#footer{margin-left:auto!important;margin-top:6px!important}}
  `,
  'BILI-COMMENT-RICH-TEXTAREA': `.brt-editor{min-height:28px!important;max-height:150px!important;overflow:auto!important;color:#1f2329!important;background:#fff!important;font:15px/28px -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif!important}.brt-placeholder{color:#95999f!important;font-size:0!important;line-height:28px!important}.brt-placeholder::after{content:attr(data-bilishu-placeholder);font-size:15px}`,
};

const iconSvg = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;

function fallbackDeepAll(selector, root) {
  const out = [];
  if (!root?.querySelectorAll) return out;
  for (const el of root.querySelectorAll(selector)) out.push(el);
  for (const el of root.querySelectorAll('*')) {
    if (el.shadowRoot) out.push(...fallbackDeepAll(selector, el.shadowRoot));
  }
  return out;
}

function isBoxVisible(box) {
  if (!box || !box.isConnected || box.hidden) return false;
  if (box.getAttribute?.('aria-hidden') === 'true') return false;
  if (box.style?.display === 'none') return false;
  return true;
}

function findOwningThread(el) {
  let cur = el;
  while (cur) {
    if (cur.matches?.('bili-comment-thread-renderer, .reply-item')) return cur;
    cur = cur.parentElement || cur.getRootNode?.()?.host || null;
  }
  return null;
}

function isNativeCancelButton(btn) {
  if (!btn || !btn.isConnected || btn.hidden || btn.disabled) return false;
  if (btn.classList?.contains('im-cancel-reply') || btn.classList?.contains('bilishu-editor-tool')) return false;
  if (btn.style?.display === 'none') return false;
  if (
    btn.matches?.(
      '[data-cancel-reply], .cancel-reply, .reply-cancel, .reply-box-cancel, button[aria-label*="取消回复"], button[aria-label*="关闭回复"]',
    )
  ) {
    return true;
  }
  const txt = (btn.textContent || '').replace(/\s+/g, '');
  return txt === '取消回复' || txt === '取消';
}

function readBoxDraft(box) {
  if (!box) return '';
  const root = box.shadowRoot || box;
  const ta = root.querySelector?.('textarea');
  if (ta && typeof ta.value === 'string') return ta.value;
  const ce = root.querySelector?.('.brt-editor, [contenteditable="true"]');
  if (ce) return (ce.textContent || '').trimEnd();
  return '';
}

function focusBoxInput(box) {
  if (!box || !box.isConnected) return false;
  const root = box.shadowRoot || box;
  const input = root.querySelector?.('textarea, .brt-editor, [contenteditable="true"], [tabindex]');
  if (input && typeof input.focus === 'function') {
    input.focus({ preventScroll: true });
    return true;
  }
  if (typeof box.focus === 'function') {
    box.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function readExplicitReplyAttrs(el) {
  if (!el?.getAttribute) return { rpid: '', name: '' };
  const rpid =
    el.getAttribute('data-reply-rpid') ||
    el.getAttribute('data-active-reply-rpid') ||
    el.getAttribute('data-target-rpid') ||
    '';
  const target = el.getAttribute('data-reply-target') || el.getAttribute('data-reply-to') || '';
  return { rpid: String(rpid).trim(), name: String(target).trim() };
}

/**
 * Inspects observable native reply state on bili-comments and its open shadow DOM.
 * Ignores our own data-bilishu-* and data-dingbili-* wrapper markers.
 */
export function inspectNativeReplyState(host, { deepAll = fallbackDeepAll } = {}) {
  if (!host || !host.isConnected) {
    return {
      hasActiveTarget: false,
      mode: 'top-level',
      targetRpid: '',
      targetName: '',
      threadEl: null,
      inlineBox: null,
      topBox: null,
      nativeCancelBtn: null,
      activeReplyBtn: null,
      quotePreviewText: '',
      draftText: '',
      signals: [],
    };
  }

  const root = host.shadowRoot || host;
  const boxes = deepAll('bili-comment-box', root);
  let topBox = null;
  let inlineBox = null;
  for (const box of boxes) {
    const ownerThread = findOwningThread(box);
    if (ownerThread) {
      if (!inlineBox && isBoxVisible(box)) inlineBox = box;
    } else if (!topBox) {
      topBox = box;
    }
  }

  let activeReplyBtn = null;
  for (const btn of deepAll(
    'button[aria-pressed="true"], bili-text-button[aria-pressed="true"], [data-reply-active="1"], .reply-btn--active, .is-replying',
    root,
  )) {
    if (btn.closest?.('.im-native-comment-caption, .im-native-comment-dock > :not(.im-native-comment-slot)')) continue;
    activeReplyBtn = btn;
    break;
  }

  const threadEl =
    (inlineBox && findOwningThread(inlineBox)) || (activeReplyBtn && findOwningThread(activeReplyBtn)) || null;

  let nativeCancelBtn = null;
  const cancelScopes = [inlineBox, threadEl, topBox, root].filter(Boolean);
  for (const scopeNode of cancelScopes) {
    const scopeRoot = scopeNode.shadowRoot || scopeNode;
    const found = deepAll(
      '[data-cancel-reply], .cancel-reply, .reply-cancel, .reply-box-cancel, button, bili-text-button',
      scopeRoot,
    ).find(isNativeCancelButton);
    if (found) {
      nativeCancelBtn = found;
      break;
    }
  }

  const attrSources = [inlineBox, threadEl, topBox, host].filter(Boolean);
  let explicitRpid = '';
  let explicitName = '';
  for (const el of attrSources) {
    const { rpid, name } = readExplicitReplyAttrs(el);
    if (!explicitRpid && rpid) explicitRpid = rpid;
    if (!explicitName && name) explicitName = name;
  }

  const activeBox = inlineBox || topBox;
  let placeholderName = '';
  let quotePreviewText = '';
  if (activeBox) {
    const boxRoot = activeBox.shadowRoot || activeBox;
    const rawPlaceholder =
      boxRoot.querySelector?.('textarea')?.getAttribute?.('placeholder') ||
      boxRoot.querySelector?.('.brt-placeholder')?.textContent ||
      '';
    const phMatch = String(rawPlaceholder).trim().match(/^回复\s*@?(.+?)(?:\s*[:：]|$)/);
    if (phMatch) placeholderName = phMatch[1].trim();

    const previewEl = boxRoot.querySelector?.('[data-reply-preview], .reply-target-preview, .reply-quote-preview');
    if (previewEl && !previewEl.hidden && previewEl.style?.display !== 'none') {
      quotePreviewText = (previewEl.textContent || '').trim();
    }
  }

  const signals = [];
  if (inlineBox) signals.push('inline-box');
  if (explicitRpid) signals.push('explicit-rpid');
  if (explicitName) signals.push('explicit-target');
  if (placeholderName) signals.push('native-placeholder');
  if (quotePreviewText) signals.push('native-preview');
  if (activeReplyBtn) signals.push('active-reply-btn');

  const hasActiveTarget = signals.length > 0;
  const targetName = explicitName || placeholderName || '';
  const draftText = readBoxDraft(activeBox);

  return {
    hasActiveTarget,
    mode: hasActiveTarget ? 'reply' : 'top-level',
    targetRpid: explicitRpid,
    targetName,
    threadEl,
    inlineBox,
    topBox,
    nativeCancelBtn,
    activeReplyBtn,
    quotePreviewText,
    draftText,
    signals,
  };
}

/**
 * Exclusive controller for native bili-comments borrowing, confirmable reply target entry & cancel,
 * submit blocking when cancel cannot be confirmed, host replacement handling, and leak-free release.
 */
export function createNativeCommentEditorController({
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : globalThis,
  deepAll = fallbackDeepAll,
  onNativeFallback = null,
  onStateChange = null,
  onCancelReply = null,
  onPublishEvent = null,
  onPublishRetry = null,
} = {}) {
  let mounted = null;
  let waitingDock = null;
  let activeReply = null;
  let cancelConfirmed = false;
  let cancelUnconfirmed = false;
  let sendBlocked = false;
  let cancelDelegationCount = 0;
  let parentReplacedCount = 0;
  let lastParentReplaced = false;
  let lastCancelResult = null;
  let lastPublishUiState = null;
  let cancelConfirmTimer = 0;
  let currentChatTitle = '当前会话';

  const editorListeners = [];
  const replyListeners = [];
  const targetChangeListeners = new Set();
  const handledPublishEvents = new WeakSet();

  function isTargetConnected(target) {
    if (!target) return false;
    if (typeof target.isConnected === 'boolean') return target.isConnected;
    if (target.host && typeof target.host.isConnected === 'boolean') return target.host.isConnected;
    return true;
  }

  function pruneDisconnectedEditorListeners() {
    for (let i = editorListeners.length - 1; i >= 0; i -= 1) {
      const entry = editorListeners[i];
      if (!isTargetConnected(entry.target)) {
        try {
          entry.target.removeEventListener?.(entry.type, entry.fn, entry.options);
        } catch {
          // ignore
        }
        if (entry.disconnect) {
          try {
            entry.disconnect();
          } catch {
            // ignore
          }
        }
        editorListeners.splice(i, 1);
      }
    }
  }

  function addTrackedListener(bucket, target, type, fn, options) {
    if (!target || typeof target.addEventListener !== 'function') return () => {};
    target.addEventListener(type, fn, options);
    const entry = { target, type, fn, options };
    bucket.push(entry);
    return () => {
      const idx = bucket.indexOf(entry);
      if (idx !== -1) {
        bucket.splice(idx, 1);
        target.removeEventListener?.(type, fn, options);
      }
    };
  }

  function clearTrackedListeners(bucket) {
    for (let i = bucket.length - 1; i >= 0; i -= 1) {
      const entry = bucket[i];
      try {
        entry.target.removeEventListener?.(entry.type, entry.fn, entry.options);
      } catch {
        // ignore
      }
      if (entry.disconnect) {
        try {
          entry.disconnect();
        } catch {
          // ignore
        }
      }
    }
    bucket.length = 0;
  }

  function clearCancelTimer() {
    if (cancelConfirmTimer) {
      win.clearTimeout?.(cancelConfirmTimer);
      cancelConfirmTimer = 0;
    }
  }

  function clearReplyAttributes(host) {
    if (!host) return;
    for (const attr of HOST_REPLY_ATTRS) host.removeAttribute?.(attr);
    const root = host.shadowRoot || host;
    for (const attr of THREAD_REPLY_ATTRS) {
      for (const el of deepAll(`[${attr}]`, root)) {
        el.removeAttribute?.(attr);
      }
    }
  }

  function decorateAttr(el, name, value) {
    if (!mounted || !el) return;
    if (!mounted.attrs.has(el)) mounted.attrs.set(el, new Map());
    const before = mounted.attrs.get(el);
    if (!before.has(name)) before.set(name, el.getAttribute?.(name) ?? null);
    if (el.getAttribute?.(name) !== value) el.setAttribute?.(name, value);
  }

  function addTool(root, attr, label, html, handler) {
    if (!mounted || !root || root.querySelector?.(`[${attr}]`)) return;
    const footer = root.querySelector?.('#footer');
    if (!footer) return;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'bilishu-editor-tool';
    button.setAttribute(attr, '');
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = html;
    if (handler) button.onclick = handler;
    else button.disabled = true;
    const pub = footer.querySelector?.('#pub');
    footer.insertBefore(button, attr === 'data-bilishu-format' ? footer.firstChild : pub || null);
    mounted.nodes.add(button);
  }

  function attachPublishGuardToRoot(root) {
    if (!mounted || !root || mounted.guardedRoots.has(root)) return;
    mounted.guardedRoots.add(root);
    const guardClick = (e) => {
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
      const hitPub = path.some(
        (n) =>
          n &&
          n.nodeType === 1 &&
          (n.matches?.('#pub button, #pub bili-text-button, [data-pub-btn]') || n.id === 'pub'),
      );
      if (!hitPub) return;
      if (handledPublishEvents.has(e)) return;
      handledPublishEvents.add(e);

      const preState = mounted ? inspectNativeReplyState(mounted.host, { deepAll }) : null;
      const isTopLevel = !activeReply && !preState?.hasActiveTarget;
      const targetRpid = isTopLevel ? '' : String(activeReply?.rpid || preState?.targetRpid || '');

      if (sendBlocked) {
        e.preventDefault();
        e.stopImmediatePropagation?.();
        e.stopPropagation();
        updateDockUi();
        onPublishEvent?.({
          stage: 'blocked',
          reason: 'editor-send-blocked',
          isTopLevel,
          targetRpid,
          nativeState: preState,
        });
        return;
      }

      if (onPublishEvent && mounted) {
        const checkHost = mounted.host;
        const activeBox = isTopLevel ? preState?.topBox : preState?.inlineBox || preState?.topBox;
        Promise.resolve().then(() => {
          if (!mounted || mounted.host !== checkHost) return;
          const hostStatus =
            activeBox?.getAttribute?.('data-publish-status') ||
            checkHost.getAttribute?.('data-publish-status') ||
            '';
          const hostReason =
            activeBox?.getAttribute?.('data-publish-reason') ||
            checkHost.getAttribute?.('data-publish-reason') ||
            '';
          onPublishEvent({
            stage: 'delegated',
            isTopLevel,
            targetRpid,
            hostStatus: String(hostStatus || '').trim(),
            hostReason: String(hostReason || '').trim(),
            activeBox,
            host: checkHost,
            nativeState: preState,
          });
        });
      }
    };
    const guardKeydown = (e) => {
      if (!sendBlocked) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation?.();
        e.stopPropagation();
        updateDockUi();
        const preState = mounted ? inspectNativeReplyState(mounted.host, { deepAll }) : null;
        onPublishEvent?.({
          stage: 'blocked',
          reason: 'editor-send-blocked',
          isTopLevel: !activeReply && !preState?.hasActiveTarget,
          targetRpid: String(activeReply?.rpid || preState?.targetRpid || ''),
          nativeState: preState,
        });
      }
    };
    addTrackedListener(editorListeners, root, 'click', guardClick, true);
    addTrackedListener(editorListeners, root, 'keydown', guardKeydown, true);
  }

  function observePublishStatusOnElement(el) {
    if (!mounted || !el || mounted.observedStatusEls.has(el)) return;
    const MutationObs = win?.MutationObserver || globalThis.MutationObserver;
    if (typeof MutationObs !== 'function') return;
    mounted.observedStatusEls.add(el);
    const checkHost = mounted.host;
    const obs = new MutationObs(() => {
      if (!mounted || mounted.host !== checkHost) return;
      const hostStatus = String(el.getAttribute?.('data-publish-status') || '').trim();
      if (!hostStatus) return;
      const hostReason = String(el.getAttribute?.('data-publish-reason') || '').trim();
      onPublishEvent?.({
        stage: 'status-update',
        hostStatus,
        hostReason,
        host: checkHost,
        sourceElement: el,
      });
    });
    obs.observe(el, { attributes: true, attributeFilter: ['data-publish-status', 'data-publish-reason'] });
    editorListeners.push({ disconnect: () => obs.disconnect(), target: el, type: 'publish-status-observer', fn: null });
  }

  function skinNative(host) {
    if (!mounted || !host) return;
    pruneDisconnectedEditorListeners();
    const shadowEls = [
      host,
      ...deepAll('bili-comments-header-renderer,bili-comment-box,bili-comment-rich-textarea,bili-comment-thread-renderer', host.shadowRoot || host),
    ];
    for (const el of shadowEls) {
      if (el.tagName === 'BILI-COMMENT-BOX' || el.tagName === 'BILI-COMMENTS') {
        observePublishStatusOnElement(el);
      }
      if (!el.shadowRoot || !EDITOR_CSS[el.tagName]) continue;
      if (!el.shadowRoot.querySelector?.('style[data-bilishu-editor]')) {
        const style = doc.createElement('style');
        style.dataset.bilishuEditor = '1';
        style.textContent = `${EDITOR_CSS[el.tagName]}\n[data-bilishu-end-hint]{display:none!important}`;
        el.shadowRoot.append(style);
        mounted.styles.add(style);
      }
      if (el.tagName === 'BILI-COMMENT-BOX' || el.tagName === 'BILI-COMMENTS') {
        attachPublishGuardToRoot(el.shadowRoot);
      }
      const chromeHints = ['BILI-COMMENTS', 'BILI-COMMENT-THREAD-RENDERER'].includes(el.tagName)
        ? el.shadowRoot.querySelectorAll?.('div,p,span') || []
        : [];
      for (const hint of chromeHints) {
        const isEnd = hint.children?.length === 0 && (hint.textContent || '').trim() === '没有更多评论';
        if (isEnd) decorateAttr(hint, 'data-bilishu-end-hint', '');
        else if (hint.hasAttribute?.('data-bilishu-end-hint')) hint.removeAttribute('data-bilishu-end-hint');
      }
      if (el.tagName === 'BILI-COMMENT-RICH-TEXTAREA') {
        const hint = el.shadowRoot.querySelector?.('.brt-placeholder');
        if (hint) {
          const placeholderLabel = activeReply?.name
            ? `回复 ${activeReply.name}`
            : `发送给 ${currentChatTitle || '当前会话'}`;
          decorateAttr(hint, 'data-bilishu-placeholder', placeholderLabel);
        }
      }
      if (el.tagName === 'BILI-COMMENT-BOX') {
        const root = el.shadowRoot;
        addTool(root, 'data-bilishu-format', 'B 站评论暂不支持富文本格式', 'Aa');
        addTool(
          root,
          'data-bilishu-options',
          '更多发送选项',
          iconSvg('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'),
          (e) => {
            const open = !el.hasAttribute('data-bilishu-options-open');
            if (open) decorateAttr(el, 'data-bilishu-options-open', '');
            else el.removeAttribute('data-bilishu-options-open');
            e.currentTarget?.setAttribute?.('aria-expanded', String(open));
          },
        );
        addTool(
          root,
          'data-bilishu-expand',
          '展开输入框',
          iconSvg('<path d="M14 3h7v7M21 3l-7 7M10 21H3v-7M3 21l7-7"/>'),
          (e) => {
            const open = !el.hasAttribute('data-bilishu-expanded');
            if (open) decorateAttr(el, 'data-bilishu-expanded', '');
            else el.removeAttribute('data-bilishu-expanded');
            e.currentTarget?.setAttribute?.('aria-expanded', String(open));
            if (e.currentTarget) e.currentTarget.title = open ? '收起输入框' : '展开输入框';
          },
        );
        const send = root.querySelector?.('#pub button');
        if (send) {
          decorateAttr(send, 'aria-label', '发送评论');
          decorateAttr(send, 'title', '发送评论');
        }
      }
    }
  }

  function updateDockUi() {
    if (!mounted) return;
    const { dock, host } = mounted;
    const caption = dock.querySelector?.('.im-native-comment-caption span');
    const preview = dock.querySelector?.('.im-reply-preview');
    const cancelBtn = dock.querySelector?.('.im-cancel-reply');
    const warning = dock.querySelector?.('.im-native-comment-warning');

    const ready = Boolean(deepAll('bili-comment-box', host.shadowRoot || host).length);
    const captionText = activeReply?.name
      ? `回复 ${activeReply.name}`
      : ready
        ? '评论到当前视频'
        : '正在加载 B 站评论编辑器…';
    if (caption && caption.textContent !== captionText) {
      caption.textContent = captionText;
    }

    if (cancelBtn) {
      const shouldHide = !activeReply;
      if (cancelBtn.hidden !== shouldHide) cancelBtn.hidden = shouldHide;
    }

    if (preview) {
      if (activeReply) {
        preview.hidden = false;
        preview.setAttribute('data-reply-rpid', activeReply.rpid || '');
        const label = activeReply.snippet
          ? `回复 @${activeReply.name}：${activeReply.snippet}`
          : `回复 @${activeReply.name}`;
        preview.textContent = label;
      } else {
        preview.hidden = true;
        preview.removeAttribute('data-reply-rpid');
        preview.textContent = '';
      }
    }

    if (sendBlocked) {
      dock.setAttribute('data-dingbili-send-blocked', '1');
      host.setAttribute('data-dingbili-send-blocked', '1');
      if (warning) {
        warning.hidden = false;
        if (!warning.querySelector?.('[data-act="comment-cancel-fallback"]')) {
          warning.innerHTML =
            '<span>未能确认原站已取消回复目标，已暂停皮肤内发送，请切回原版评论确认。</span>' +
            '<button type="button" class="im-warning-fallback-btn" data-act="comment-cancel-fallback">切回原版评论</button>';
        }
      }
    } else {
      dock.removeAttribute('data-dingbili-send-blocked');
      host.removeAttribute('data-dingbili-send-blocked');
      if (warning) {
        warning.hidden = true;
        warning.innerHTML = '';
      }
    }

    renderPublishStatus(dock);
  }

  function renderPublishStatus(dock) {
    const statusBar = dock?.querySelector?.('.im-native-publish-status');
    if (!statusBar) return;
    const st = lastPublishUiState;
    if (!st || !st.siteConfirmedPublish) {
      statusBar.hidden = true;
      statusBar.removeAttribute?.('data-publish-status');
      statusBar.removeAttribute?.('data-entered-editor');
      statusBar.removeAttribute?.('data-clicked-native');
      statusBar.removeAttribute?.('data-is-top-level');
      statusBar.removeAttribute?.('data-target-rpid');
      statusBar.innerHTML = '';
      return;
    }

    const phase = String(st.siteConfirmedPublish);
    const reason = String(st.reason || '').trim();
    statusBar.hidden = false;
    statusBar.setAttribute?.('data-publish-status', phase);
    statusBar.setAttribute?.('data-entered-editor', st.enteredEditor ? '1' : '0');
    statusBar.setAttribute?.('data-clicked-native', st.clickedNativeAction ? '1' : '0');
    statusBar.setAttribute?.('data-is-top-level', st.isTopLevel ? '1' : '0');
    statusBar.setAttribute?.('data-target-rpid', String(st.targetRpid || ''));

    let msg = '';
    let showRetry = false;
    if (phase === 'confirmed') {
      msg = st.isTopLevel ? '原站已确认发表顶层评论' : '原站已确认发表回复';
    } else if (phase === 'pending') {
      msg = '已委托原站提交，等待原站确认结果';
    } else if (phase === 'rejected') {
      msg = `原站拒绝本次发表${reason ? `（${reason}）` : ''}，未发布`;
      showRetry = true;
    } else if (phase === 'failed') {
      msg = `评论提交失败${reason ? `（${reason}）` : ''}，未发布`;
      showRetry = true;
    } else if (phase === 'blocked') {
      msg = `已暂停皮肤内发送${reason ? `（${reason}）` : ''}，未触发原站写入`;
    } else {
      msg = '正在等待原站反馈';
    }

    statusBar.innerHTML = '';
    const textSpan = doc.createElement('span');
    textSpan.textContent = msg;
    statusBar.append(textSpan);
    if (showRetry) {
      const retryBtn = doc.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'im-publish-retry-btn';
      retryBtn.setAttribute('data-act', 'publish-retry');
      retryBtn.textContent = '重试发送';
      statusBar.append(retryBtn);
    }
  }

  function setPublishStatus(result) {
    lastPublishUiState = result ? { ...result } : null;
    if (mounted) {
      renderPublishStatus(mounted.dock);
    }
  }

  function emitTargetChange(eventType, detail = {}) {
    const snapshot = getState();
    for (const fn of [...targetChangeListeners]) {
      try {
        fn({ eventType, ...detail, state: snapshot });
      } catch {
        // isolate subscriber errors
      }
    }
    onStateChange?.(snapshot);
  }

  function notifyHostObserver() {
    if (!mounted) return;
    const state = inspectNativeReplyState(mounted.host, { deepAll });
    if (activeReply && state.hasActiveTarget) {
      activeReply.targetConfirmed = true;
      if (!activeReply.rpid && state.targetRpid) activeReply.rpid = state.targetRpid;
      skinNative(mounted.host);
      updateDockUi();
      return;
    }
    if (!activeReply && sendBlocked && !state.hasActiveTarget) {
      clearCancelTimer();
      cancelConfirmed = true;
      cancelUnconfirmed = false;
      sendBlocked = false;
      lastCancelResult = {
        ok: true,
        confirmed: true,
        mechanism: lastCancelResult?.mechanism || 'async-native-cancel',
        delegatedCount: lastCancelResult?.delegatedCount || 0,
        nativeState: state,
      };
      skinNative(mounted.host);
      updateDockUi();
      emitTargetChange('cancel-confirmed-async', lastCancelResult);
    }
  }

  function bindReplyListeners() {
    clearTrackedListeners(replyListeners);
    if (!mounted) return;
    const { host } = mounted;
    const MutationObs = win?.MutationObserver || globalThis.MutationObserver;
    const roots = [host];
    if (host.shadowRoot) roots.push(host.shadowRoot);
    if (activeReply?.threadContainer?.shadowRoot) roots.push(activeReply.threadContainer.shadowRoot);
    const nativeState = inspectNativeReplyState(host, { deepAll });
    if (nativeState.inlineBox?.shadowRoot) roots.push(nativeState.inlineBox.shadowRoot);

    if (typeof MutationObs === 'function') {
      for (const r of roots) {
        const obs = new MutationObs(notifyHostObserver);
        obs.observe(r, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-reply-rpid', 'data-reply-target', 'data-active-reply-rpid', 'data-reply-to', 'aria-pressed', 'data-reply-active', 'placeholder', 'hidden', 'style'],
        });
        replyListeners.push({ disconnect: () => obs.disconnect(), target: r, type: 'observer', fn: notifyHostObserver });
      }
    }

    if (nativeState.nativeCancelBtn) {
      addTrackedListener(replyListeners, nativeState.nativeCancelBtn, 'click', () => {
        win.setTimeout?.(() => {
          notifyHostObserver();
        }, 0);
      });
    }
  }

  function clearWaitingDock() {
    if (waitingDock?.isConnected) waitingDock.remove();
    waitingDock = null;
  }

  function mount(panel, { key = '', chatTitle = '当前会话', sessionScope = null } = {}) {
    if (!doc || !panel || !panel.isConnected) {
      return { mounted: false, waiting: false, state: getState() };
    }
    currentChatTitle = chatTitle || currentChatTitle;

    if (mounted) {
      const strayHost = [...(doc.querySelectorAll?.('bili-comments') || [])].find((el) => el !== mounted.host);
      const needsRelease =
        mounted.key !== key ||
        mounted.panel !== panel ||
        !mounted.host.isConnected ||
        !mounted.dock.isConnected ||
        (!mounted.anchor.isConnected && !mounted.origParent?.isConnected) ||
        Boolean(strayHost);
      if (needsRelease) {
        release({ reason: strayHost ? 'host-replaced' : 'remount' });
      }
    }

    if (!mounted) {
      const host = doc.querySelector?.('bili-comments');
      if (!host || !host.isConnected) {
        if (!waitingDock || !waitingDock.isConnected || waitingDock.parentNode !== panel) {
          clearWaitingDock();
          waitingDock = doc.createElement('div');
          waitingDock.className = 'im-native-comment-dock';
          waitingDock.setAttribute('data-editor-waiting', '1');
          waitingDock.innerHTML =
            '<div class="im-native-comment-caption"><span>正在等待原站评论编辑器加载…</span><button type="button" class="im-native-comment-fallback">原版评论</button></div>';
          waitingDock.querySelector('.im-native-comment-fallback').onclick = () => {
            clearWaitingDock();
            onNativeFallback?.('comment-waiting-fallback');
          };
          panel.append(waitingDock);
        }
        return { mounted: false, waiting: true, state: getState() };
      }

      clearWaitingDock();
      const anchor = doc.createComment ? doc.createComment('dingbili-comment-editor-anchor') : null;
      const origParent = host.parentNode;
      const origNextSibling = host.nextSibling;
      const origStyle = host.getAttribute?.('style') ?? null;
      if (anchor && origParent) origParent.insertBefore(anchor, host);

      const dock = doc.createElement('div');
      dock.className = 'im-native-comment-dock';
      dock.innerHTML =
        '<div class="im-native-comment-caption"><span>评论到当前视频</span><button type="button" class="im-cancel-reply" hidden>取消回复</button><button type="button" class="im-native-comment-fallback">原版评论</button></div>' +
        '<div class="im-reply-preview" hidden></div>' +
        '<div class="im-native-comment-warning" role="alert" hidden></div>' +
        '<div class="im-native-publish-status" role="status" hidden></div>' +
        '<div class="im-native-comment-slot"></div>';
      panel.append(dock);
      dock.querySelector('.im-native-comment-slot').append(host);
      panel.classList?.add?.('im-has-native-editor');

      mounted = {
        key,
        host,
        anchor,
        origParent,
        origNextSibling,
        origStyle,
        dock,
        panel,
        styles: new Set(),
        attrs: new Map(),
        nodes: new Set(),
        guardedRoots: new WeakSet(),
        observedStatusEls: new WeakSet(),
      };
      lastParentReplaced = false;

      const cancelBtn = dock.querySelector('.im-cancel-reply');
      const fallbackBtn = dock.querySelector('.im-native-comment-fallback');
      addTrackedListener(editorListeners, cancelBtn, 'click', (e) => {
        e.preventDefault();
        if (typeof onCancelReply === 'function') onCancelReply();
        else cancelReply();
      });
      addTrackedListener(editorListeners, fallbackBtn, 'click', (e) => {
        e.preventDefault();
        release({ reason: 'native-fallback' });
        onNativeFallback?.('comment-fallback');
      });
      addTrackedListener(editorListeners, dock, 'click', (e) => {
        const warnFallback = e.target?.closest?.('[data-act="comment-cancel-fallback"]');
        if (warnFallback) {
          e.preventDefault();
          release({ reason: 'cancel-unconfirmed-fallback' });
          onNativeFallback?.('cancel-unconfirmed-fallback');
          return;
        }
        const retryBtn = e.target?.closest?.('[data-act="publish-retry"]');
        if (retryBtn) {
          e.preventDefault();
          onPublishRetry?.();
        }
      });
      attachPublishGuardToRoot(dock);
      attachPublishGuardToRoot(host);
      sessionScope?.onDispose?.(() => release({ reason: 'session-dispose' }));
    }

    skinNative(mounted.host);
    updateDockUi();
    return { mounted: true, waiting: false, state: getState() };
  }

  function enterReplyTarget({ commentId = '', rpid = '', name = '', snippet = '', threadContainer = null, replyButton = null } = {}) {
    if (!mounted || !replyButton || !replyButton.isConnected) {
      return { ok: false, reason: 'editor-or-button-unavailable', delegatedCount: 0, state: getState() };
    }

    clearCancelTimer();

    if (
      activeReply &&
      activeReply.commentId === commentId &&
      activeReply.rpid === rpid &&
      !sendBlocked
    ) {
      const curState = inspectNativeReplyState(mounted.host, { deepAll });
      focusBoxInput(curState.inlineBox || curState.topBox);
      return { ok: true, reused: true, delegatedCount: 0, activeReply, nativeState: curState };
    }

    const prevReply = activeReply;
    lastPublishUiState = null;
    clearTrackedListeners(replyListeners);
    clearReplyAttributes(mounted.host);
    pruneDisconnectedEditorListeners();

    mounted.host.setAttribute('data-bilishu-reply', '1');
    mounted.host.setAttribute('data-dingbili-reply', '1');
    if (threadContainer?.setAttribute) {
      threadContainer.setAttribute('data-bilishu-active-reply', '1');
      threadContainer.setAttribute('data-dingbili-active-reply', '1');
    }

    replyButton.click();
    let delegatedCount = 1;

    // If switching threads in a multi-box host where previous thread still shows its own inline box,
    // close the orphaned previous inline box cleanly once without trusting unverified hidden state.
    if (prevReply?.threadContainer && prevReply.threadContainer !== threadContainer && prevReply.threadContainer.isConnected) {
      const prevRoot = prevReply.threadContainer.shadowRoot || prevReply.threadContainer;
      const leftoverInline = deepAll('bili-comment-box', prevRoot).find(isBoxVisible);
      if (leftoverInline) {
        const prevCancel = deepAll(
          '[data-cancel-reply], .cancel-reply, .reply-cancel, button, bili-text-button',
          leftoverInline.shadowRoot || leftoverInline,
        ).find(isNativeCancelButton);
        if (prevCancel) {
          prevCancel.click();
        } else if (prevReply.replyButton?.isConnected) {
          prevReply.replyButton.click();
        }
      }
    }

    const observed = inspectNativeReplyState(mounted.host, { deepAll });
    activeReply = {
      commentId: String(commentId || ''),
      rpid: String(rpid || observed.targetRpid || ''),
      name: String(name || observed.targetName || ''),
      snippet: String(snippet || '').slice(0, 80),
      threadContainer,
      replyButton,
      targetConfirmed: observed.hasActiveTarget,
    };

    cancelConfirmed = false;
    cancelUnconfirmed = false;
    if (observed.hasActiveTarget) {
      sendBlocked = false;
    }

    bindReplyListeners();
    skinNative(mounted.host);
    updateDockUi();
    focusBoxInput(observed.inlineBox || observed.topBox);
    emitTargetChange('enter-reply', { delegatedCount, activeReply, nativeState: observed });

    return {
      ok: true,
      reused: false,
      delegatedCount,
      activeReply,
      nativeState: observed,
    };
  }

  function cancelReply() {
    clearCancelTimer();
    if (!mounted) {
      return { ok: true, confirmed: !sendBlocked, alreadyClear: true, delegatedCount: 0, sendBlocked };
    }

    const before = inspectNativeReplyState(mounted.host, { deepAll });
    const hasMarkers =
      HOST_REPLY_ATTRS.some((a) => mounted.host.hasAttribute?.(a)) ||
      THREAD_REPLY_ATTRS.some((a) => deepAll(`[${a}]`, mounted.host.shadowRoot || mounted.host).length > 0);

    if (!activeReply && !before.hasActiveTarget && !hasMarkers) {
      return {
        ok: true,
        confirmed: !sendBlocked,
        alreadyClear: true,
        delegatedCount: 0,
        sendBlocked,
        nativeState: before,
      };
    }

    const prevReply = activeReply;
    activeReply = null;
    lastPublishUiState = null;
    clearTrackedListeners(replyListeners);
    clearReplyAttributes(mounted.host);
    pruneDisconnectedEditorListeners();

    let delegated = 0;
    let mechanism = 'none';
    if (before.nativeCancelBtn?.isConnected) {
      before.nativeCancelBtn.click();
      delegated = 1;
      cancelDelegationCount += 1;
      mechanism = 'native-cancel-button';
    } else if (before.inlineBox || before.activeReplyBtn) {
      const toggleBtn = before.activeReplyBtn?.isConnected
        ? before.activeReplyBtn
        : prevReply?.replyButton?.isConnected
          ? prevReply.replyButton
          : null;
      if (toggleBtn) {
        toggleBtn.click();
        delegated = 1;
        cancelDelegationCount += 1;
        mechanism = 'native-reply-toggle';
      }
    }

    const after = inspectNativeReplyState(mounted.host, { deepAll });
    pruneDisconnectedEditorListeners();

    if (before.hasActiveTarget && !after.hasActiveTarget) {
      cancelConfirmed = true;
      cancelUnconfirmed = false;
      sendBlocked = false;
      skinNative(mounted.host);
      updateDockUi();
      focusBoxInput(after.topBox || after.inlineBox);
      lastCancelResult = {
        ok: true,
        confirmed: true,
        alreadyClear: false,
        mechanism,
        delegatedCount: delegated,
        sendBlocked: false,
        nativeState: after,
      };
      emitTargetChange('cancel-confirmed', lastCancelResult);
      return lastCancelResult;
    }

    if (before.hasActiveTarget && after.hasActiveTarget && delegated > 0) {
      // Wait briefly in case native custom element updates asynchronously before declaring unconfirmed.
      sendBlocked = true;
      cancelConfirmed = false;
      cancelUnconfirmed = false;
      skinNative(mounted.host);
      updateDockUi();
      const checkHost = mounted.host;
      cancelConfirmTimer = win.setTimeout?.(() => {
        cancelConfirmTimer = 0;
        if (!mounted || mounted.host !== checkHost) return;
        const settled = inspectNativeReplyState(mounted.host, { deepAll });
        if (!settled.hasActiveTarget) {
          cancelConfirmed = true;
          cancelUnconfirmed = false;
          sendBlocked = false;
          lastCancelResult = {
            ok: true,
            confirmed: true,
            alreadyClear: false,
            mechanism,
            delegatedCount: delegated,
            sendBlocked: false,
            nativeState: settled,
          };
          skinNative(mounted.host);
          updateDockUi();
          focusBoxInput(settled.topBox);
          emitTargetChange('cancel-confirmed-async', lastCancelResult);
        } else {
          cancelConfirmed = false;
          cancelUnconfirmed = true;
          sendBlocked = true;
          lastCancelResult = {
            ok: false,
            confirmed: false,
            alreadyClear: false,
            mechanism,
            delegatedCount: delegated,
            sendBlocked: true,
            nativeState: settled,
          };
          skinNative(mounted.host);
          updateDockUi();
          emitTargetChange('cancel-unconfirmed', lastCancelResult);
        }
      }, 120) || 0;

      lastCancelResult = {
        ok: false,
        confirmed: false,
        pending: true,
        alreadyClear: false,
        mechanism,
        delegatedCount: delegated,
        sendBlocked: true,
        nativeState: after,
      };
      return lastCancelResult;
    }

    // Cannot verify native cancel (e.g., host didn't reflect target or target remained stuck without confirmable cancel)
    cancelConfirmed = false;
    cancelUnconfirmed = true;
    sendBlocked = true;
    skinNative(mounted.host);
    updateDockUi();
    lastCancelResult = {
      ok: false,
      confirmed: false,
      alreadyClear: false,
      mechanism,
      delegatedCount: delegated,
      sendBlocked: true,
      nativeState: after,
    };
    emitTargetChange('cancel-unconfirmed', lastCancelResult);
    return lastCancelResult;
  }

  function confirmReplyTarget() {
    if (!mounted) {
      return { matches: false, expected: activeReply, nativeState: null };
    }
    const nativeState = inspectNativeReplyState(mounted.host, { deepAll });
    if (!activeReply) {
      return { matches: !nativeState.hasActiveTarget, expected: null, nativeState };
    }
    const matches =
      nativeState.hasActiveTarget &&
      (!activeReply.rpid || !nativeState.targetRpid || activeReply.rpid === nativeState.targetRpid) &&
      (!activeReply.name || !nativeState.targetName || activeReply.name === nativeState.targetName);
    return { matches, expected: { ...activeReply }, nativeState };
  }

  function subscribeTargetChange(fn) {
    if (typeof fn !== 'function') return () => {};
    targetChangeListeners.add(fn);
    return () => {
      targetChangeListeners.delete(fn);
    };
  }

  function release({ reason = 'release' } = {}) {
    clearCancelTimer();
    clearWaitingDock();
    clearTrackedListeners(replyListeners);
    clearTrackedListeners(editorListeners);
    targetChangeListeners.clear();
    lastPublishUiState = null;

    if (!mounted) {
      activeReply = null;
      cancelConfirmed = false;
      cancelUnconfirmed = false;
      sendBlocked = false;
      return { released: false, reason, restoredToOrigin: false, parentReplaced: lastParentReplaced };
    }

    const record = mounted;
    mounted = null;
    activeReply = null;
    cancelConfirmed = false;
    cancelUnconfirmed = false;
    sendBlocked = false;

    const { host, anchor, origParent, origNextSibling, origStyle, styles, dock, panel, attrs, nodes } = record;
    const dockHadFocus = Boolean(doc?.activeElement && dock?.contains?.(doc.activeElement));

    for (const node of nodes) {
      try {
        node.remove?.();
      } catch {
        // ignore
      }
    }
    for (const [node, before] of attrs) {
      for (const [name, value] of before) {
        try {
          if (value === null) node.removeAttribute?.(name);
          else node.setAttribute?.(name, value);
        } catch {
          // ignore
        }
      }
    }
    for (const s of styles) {
      try {
        s.remove?.();
      } catch {
        // ignore
      }
    }
    for (const tool of deepAll('.bilishu-editor-tool', host.shadowRoot || host)) {
      tool.remove?.();
    }
    for (const s of deepAll('style[data-bilishu-editor]', host.shadowRoot || host)) {
      s.remove?.();
    }

    clearReplyAttributes(host);
    host.removeAttribute?.('data-dingbili-send-blocked');
    if (origStyle == null) host.removeAttribute?.('style');
    else host.setAttribute?.('style', origStyle);

    const strayHost = [...(doc?.querySelectorAll?.('bili-comments') || [])].find((el) => el !== host);
    let restoredToOrigin = false;
    let parentReplaced = false;

    if (strayHost) {
      parentReplaced = true;
      parentReplacedCount += 1;
      if (host.isConnected) host.remove?.();
    } else if (anchor?.isConnected) {
      try {
        anchor.replaceWith(host);
        restoredToOrigin = true;
      } catch {
        restoredToOrigin = false;
      }
    } else if (origParent?.isConnected) {
      try {
        origParent.insertBefore(host, origNextSibling?.parentNode === origParent ? origNextSibling : null);
        restoredToOrigin = true;
      } catch {
        restoredToOrigin = false;
      }
    } else {
      parentReplaced = true;
      parentReplacedCount += 1;
      if (host.isConnected) host.remove?.();
    }

    if (anchor?.isConnected) anchor.remove?.();
    if (dock?.isConnected) dock.remove?.();
    panel?.classList?.remove?.('im-has-native-editor');
    lastParentReplaced = parentReplaced;

    if (dockHadFocus && restoredToOrigin && host.isConnected) {
      const box = deepAll('bili-comment-box', host.shadowRoot || host)[0];
      focusBoxInput(box);
    }

    onStateChange?.(getState());
    return { released: true, reason, restoredToOrigin, parentReplaced };
  }

  function getState() {
    const liveNative = mounted ? inspectNativeReplyState(mounted.host, { deepAll }) : null;
    const injectedStyleCount = mounted ? deepAll('style[data-bilishu-editor]', mounted.host.shadowRoot || mounted.host).length : 0;
    const injectedToolCount = mounted ? deepAll('.bilishu-editor-tool', mounted.host.shadowRoot || mounted.host).length : 0;
    return {
      borrowed: Boolean(mounted),
      waiting: Boolean(waitingDock?.isConnected),
      key: mounted ? mounted.key : '',
      anchorConnected: Boolean(mounted?.anchor?.isConnected),
      parentReplaced: lastParentReplaced,
      parentReplacedCount,
      activeReply: activeReply ? { commentId: activeReply.commentId, rpid: activeReply.rpid, name: activeReply.name, snippet: activeReply.snippet, targetConfirmed: activeReply.targetConfirmed } : null,
      nativeState: liveNative
        ? {
            hasActiveTarget: liveNative.hasActiveTarget,
            mode: liveNative.mode,
            targetRpid: liveNative.targetRpid,
            targetName: liveNative.targetName,
            quotePreviewText: liveNative.quotePreviewText,
            draftText: liveNative.draftText,
            signals: liveNative.signals,
          }
        : null,
      cancelConfirmed,
      cancelUnconfirmed,
      sendBlocked,
      targetListenerCount: replyListeners.length,
      editorListenerCount: editorListeners.length,
      targetChangeSubscriberCount: targetChangeListeners.size,
      injectedStyleCount,
      injectedToolCount,
      cancelDelegationCount,
      lastCancelResult: lastCancelResult ? { ...lastCancelResult, nativeState: undefined } : null,
    };
  }

  return Object.freeze({
    mount,
    enterReplyTarget,
    cancelReply,
    confirmReplyTarget,
    subscribeTargetChange,
    setPublishStatus,
    release,
    getState,
    inspectNativeState: () => inspectNativeReplyState(mounted?.host || null, { deepAll }),
  });
}
