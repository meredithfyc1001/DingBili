import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createNativeCommentEditorController,
  HOST_REPLY_ATTRS,
  THREAD_REPLY_ATTRS,
} from '../../src/sites/bilibili/comment-editor.js';
import {
  buildCommentKey,
  createCommentsManager,
  defaultDeepQueryAll,
  extractCommentImages,
  extractCommentRecordsFromHost,
  extractEmojiTokens,
  formatPaginationLabel,
  formatPaginationStatus,
  getStableHostId,
  parseHistoricalQuote,
} from '../../src/sites/bilibili/comments-manager.js';

function createMiniDomEnv(href = 'https://www.bilibili.com/video/BV1ab1234567/') {
  const listenersByNode = new WeakMap();

  function parseSimpleSelector(sel) {
    return sel
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function matchSingleToken(el, token) {
    if (!el || el.nodeType !== 1) return false;
    if (token === '*') return true;
    const parts = [];
    let rest = token;
    const tagMatch = rest.match(/^[a-zA-Z0-9_-]+/);
    if (tagMatch) {
      parts.push({ type: 'tag', val: tagMatch[0].toUpperCase() });
      rest = rest.slice(tagMatch[0].length);
    }
    while (rest.length) {
      if (rest[0] === '#') {
        const m = rest.slice(1).match(/^[a-zA-Z0-9_-]+/);
        parts.push({ type: 'id', val: m[0] });
        rest = rest.slice(1 + m[0].length);
      } else if (rest[0] === '.') {
        const m = rest.slice(1).match(/^[a-zA-Z0-9_-]+/);
        parts.push({ type: 'class', val: m[0] });
        rest = rest.slice(1 + m[0].length);
      } else if (rest[0] === '[') {
        const end = rest.indexOf(']');
        const inner = rest.slice(1, end);
        const eqIdx = inner.indexOf('=');
        if (eqIdx === -1) {
          parts.push({ type: 'attr', key: inner.trim(), op: null, val: null });
        } else if (inner[eqIdx - 1] === '*') {
          parts.push({
            type: 'attr',
            key: inner.slice(0, eqIdx - 1).trim(),
            op: '*=',
            val: inner.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, ''),
          });
        } else {
          parts.push({
            type: 'attr',
            key: inner.slice(0, eqIdx).trim(),
            op: '=',
            val: inner.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, ''),
          });
        }
        rest = rest.slice(end + 1);
      } else {
        return false;
      }
    }
    return parts.every((p) => {
      if (p.type === 'tag') return el.tagName === p.val;
      if (p.type === 'id') return el.id === p.val;
      if (p.type === 'class') return el.classList.contains(p.val);
      if (p.type === 'attr') {
        const actual = el.getAttribute(p.key);
        if (actual == null) return false;
        if (p.op === '=') return actual === p.val;
        if (p.op === '*=') return actual.includes(p.val);
        return true;
      }
      return false;
    });
  }

  function matchesSelector(el, sel) {
    if (!el || el.nodeType !== 1 || !sel) return false;
    return parseSimpleSelector(sel).some((branch) => {
      const tokens = branch.trim().split(/\s+/);
      if (tokens.length === 1) {
        if (tokens[0].includes('>') || tokens[0].includes(':')) return false;
        return matchSingleToken(el, tokens[0]);
      }
      if (!matchSingleToken(el, tokens[tokens.length - 1])) return false;
      let cur = el.parentNode;
      let idx = tokens.length - 2;
      while (cur && idx >= 0) {
        if (matchSingleToken(cur, tokens[idx])) idx -= 1;
        cur = cur.parentNode;
      }
      return idx < 0;
    });
  }

  function makeTextNode(text) {
    return {
      nodeType: 3,
      parentNode: null,
      textContent: String(text ?? ''),
      remove() {
        if (!this.parentNode) return;
        const idx = this.parentNode.childNodes.indexOf(this);
        if (idx !== -1) this.parentNode.childNodes.splice(idx, 1);
        this.parentNode = null;
      },
    };
  }

  function makeNode(nodeType, tagName = '') {
    const childNodes = [];
    const attrs = new Map();
    const classes = new Set();
    const listeners = new Map();
    let _text = '';
    const docRef = () => doc;

    const node = {
      nodeType,
      tagName: tagName ? tagName.toUpperCase() : undefined,
      parentNode: null,
      get parentElement() {
        return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
      },
      childNodes,
      get children() {
        return childNodes.filter((n) => n.nodeType === 1);
      },
      get childElementCount() {
        return this.children.length;
      },
      get nextSibling() {
        if (!this.parentNode) return null;
        const arr = this.parentNode.childNodes;
        const idx = arr.indexOf(this);
        return idx >= 0 && idx + 1 < arr.length ? arr[idx + 1] : null;
      },
      get isConnected() {
        let cur = this;
        while (cur) {
          if (cur === doc.documentElement || cur === doc.head || cur === doc.body) return true;
          cur = cur.host || cur.parentNode;
        }
        return false;
      },
      dataset: {},
      style: {
        cssText: '',
        display: '',
        visibility: '',
      },
      shadowRoot: null,
      host: null,
      hidden: false,
      disabled: false,
      value: '',
      get id() {
        return attrs.get('id') || '';
      },
      set id(v) {
        attrs.set('id', String(v));
      },
      get href() {
        return attrs.get('href') || '';
      },
      set href(v) {
        attrs.set('href', String(v));
      },
      get src() {
        return attrs.get('src') || '';
      },
      set src(v) {
        attrs.set('src', String(v));
      },
      get className() {
        return [...classes].join(' ');
      },
      set className(v) {
        classes.clear();
        String(v || '')
          .split(/\s+/)
          .filter(Boolean)
          .forEach((c) => classes.add(c));
      },
      classList: {
        add(...cs) {
          cs.filter(Boolean).forEach((c) => classes.add(c));
        },
        remove(...cs) {
          cs.forEach((c) => classes.delete(c));
        },
        contains(c) {
          return classes.has(c);
        },
      },
      setAttribute(k, v) {
        if (k === 'class') this.className = v;
        else if (k === 'style') this.style.cssText = String(v);
        else attrs.set(k, String(v));
      },
      getAttribute(k) {
        if (k === 'class') return classes.size ? this.className : null;
        if (k === 'style') return this.style.cssText || null;
        return attrs.has(k) ? attrs.get(k) : null;
      },
      hasAttribute(k) {
        if (k === 'style') return Boolean(this.style.cssText);
        return attrs.has(k);
      },
      removeAttribute(k) {
        if (k === 'style') this.style.cssText = '';
        else attrs.delete(k);
      },
      set innerHTML(html) {
        childNodes.length = 0;
        _text = '';
        const s = String(html || '');
        if (!s) return;
        const tagRx = /<(div|span|button)([^>]*)>([^<]*)<\/\1>/g;
        let m;
        while ((m = tagRx.exec(s))) {
          const child = makeNode(1, m[1]);
          const attrStr = m[2];
          const cls = attrStr.match(/class="([^"]*)"/);
          if (cls) child.className = cls[1];
          const dt = [...attrStr.matchAll(/(data-[\w-]+)="([^"]*)"/g)];
          for (const d of dt) child.setAttribute(d[1], d[2]);
          if (/\bhidden\b/.test(attrStr)) child.hidden = true;
          child.textContent = m[3] || '';
          child.parentNode = node;
          childNodes.push(child);
        }
      },
      get textContent() {
        if (childNodes.length === 0) return _text;
        return childNodes.map((c) => c.textContent || '').join('');
      },
      set textContent(v) {
        childNodes.length = 0;
        _text = String(v ?? '');
      },
      appendChild(child) {
        if (!child) return child;
        if (child.parentNode) {
          const idx = child.parentNode.childNodes.indexOf(child);
          if (idx !== -1) child.parentNode.childNodes.splice(idx, 1);
        }
        child.parentNode = node;
        childNodes.push(child);
        return child;
      },
      append(...nodes) {
        for (const n of nodes) this.appendChild(typeof n === 'string' ? makeTextNode(n) : n);
      },
      insertBefore(newNode, refNode) {
        if (!refNode) return this.appendChild(newNode);
        if (newNode.parentNode) {
          const oldIdx = newNode.parentNode.childNodes.indexOf(newNode);
          if (oldIdx !== -1) newNode.parentNode.childNodes.splice(oldIdx, 1);
        }
        const idx = childNodes.indexOf(refNode);
        newNode.parentNode = node;
        if (idx === -1) childNodes.push(newNode);
        else childNodes.splice(idx, 0, newNode);
        return newNode;
      },
      replaceWith(replacement) {
        if (!this.parentNode || !replacement) return;
        const p = this.parentNode;
        p.insertBefore(replacement, this);
        this.remove();
      },
      remove() {
        if (!this.parentNode) return;
        const idx = this.parentNode.childNodes.indexOf(this);
        if (idx !== -1) this.parentNode.childNodes.splice(idx, 1);
        this.parentNode = null;
      },
      attachShadow() {
        const sr = makeNode(11, '');
        sr.host = node;
        sr.getRootNode = () => sr;
        node.shadowRoot = sr;
        return sr;
      },
      getRootNode() {
        let cur = node;
        while (cur.parentNode) cur = cur.parentNode;
        return cur;
      },
      matches(sel) {
        return matchesSelector(node, sel);
      },
      closest(sel) {
        let cur = node;
        while (cur && cur.nodeType === 1) {
          if (matchesSelector(cur, sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      contains(other) {
        let cur = other;
        while (cur) {
          if (cur === node) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (root) => {
          for (const c of root.childNodes) {
            if (c.nodeType === 1) {
              if (matchesSelector(c, sel)) out.push(c);
              walk(c);
            }
          }
        };
        walk(node);
        return out;
      },
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      },
      addEventListener(type, fn, opts) {
        const cap = Boolean(typeof opts === 'boolean' ? opts : opts?.capture);
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push({ fn, capture: cap });
        listenersByNode.set(node, listeners);
      },
      removeEventListener(type, fn, opts) {
        const cap = Boolean(typeof opts === 'boolean' ? opts : opts?.capture);
        const list = listeners.get(type);
        if (!list) return;
        const idx = list.findIndex((e) => e.fn === fn && e.capture === cap);
        if (idx !== -1) list.splice(idx, 1);
      },
      dispatchEvent(ev) {
        const path = [];
        let cur = node;
        while (cur) {
          path.push(cur);
          cur = cur.parentNode || cur.host || null;
        }
        let stopped = false;
        let immStopped = false;
        let defaultPrevented = false;
        const eventObj = {
          type: ev.type,
          target: node,
          currentTarget: node,
          defaultPrevented: false,
          composedPath: () => path,
          preventDefault() {
            defaultPrevented = true;
            this.defaultPrevented = true;
          },
          stopPropagation() {
            stopped = true;
          },
          stopImmediatePropagation() {
            immStopped = true;
            stopped = true;
          },
        };
        for (let i = path.length - 1; i >= 0 && !stopped; i -= 1) {
          const t = path[i];
          const entries = [...(listenersByNode.get(t)?.get(ev.type) || [])].filter((e) => e.capture);
          for (const entry of entries) {
            eventObj.currentTarget = t;
            entry.fn.call(t, eventObj);
            if (immStopped) break;
          }
        }
        for (let i = 0; i < path.length && !stopped; i += 1) {
          const t = path[i];
          const entries = [...(listenersByNode.get(t)?.get(ev.type) || [])].filter((e) => !e.capture);
          for (const entry of entries) {
            eventObj.currentTarget = t;
            entry.fn.call(t, eventObj);
            if (immStopped) break;
          }
        }
        return !defaultPrevented;
      },
      click() {
        this.dispatchEvent({ type: 'click' });
      },
      focus() {
        docRef().activeElement = node;
      },
    };
    return node;
  }

  const doc = {
    activeElement: null,
    documentElement: makeNode(1, 'html'),
    head: makeNode(1, 'head'),
    body: makeNode(1, 'body'),
    createElement(tag) {
      return makeNode(1, tag);
    },
    createTextNode(txt) {
      return makeTextNode(txt);
    },
    createComment(txt) {
      const c = makeNode(8, '');
      c.textContent = txt;
      return c;
    },
    getElementById(id) {
      return doc.documentElement.querySelector(`#${id}`);
    },
    querySelector(sel) {
      return doc.documentElement.querySelector(sel);
    },
    querySelectorAll(sel) {
      return doc.documentElement.querySelectorAll(sel);
    },
  };
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.disconnected = false;
    }
    observe() {}
    disconnect() {
      this.disconnected = true;
    }
  }

  const win = {
    location: new URL(href),
    MutationObserver: FakeMutationObserver,
    setTimeout,
    clearTimeout,
    scrollY: 0,
    innerHeight: 800,
    scrollCalls: 0,
    scrollTo() {
      this.scrollCalls += 1;
    },
  };
  return { doc, win };
}

function buildCommentNode(
  doc,
  {
    tagName = 'bili-comment-renderer',
    rpid = '',
    parentRpid = '',
    userName = '评论用户',
    uid = '40001',
    content = '测试评论',
    emojiImgAlts = [],
    pictureSrcs = [],
    includeReplyButton = true,
    onReplyClick = null,
    explicitQuote = '',
    ambiguous = false,
  } = {},
) {
  const el = doc.createElement(tagName);
  if (rpid) el.setAttribute('rpid', String(rpid));
  if (parentRpid) el.setAttribute('data-parent-rpid', String(parentRpid));
  if (ambiguous) el.setAttribute('data-ambiguous', '1');
  const sr = el.attachShadow();

  const user = doc.createElement('a');
  user.id = 'user-name';
  user.href = `https://space.bilibili.com/${uid}`;
  user.textContent = userName;
  sr.appendChild(user);

  if (explicitQuote) {
    const q = doc.createElement('div');
    q.className = 'historical-quote';
    q.textContent = explicitQuote;
    sr.appendChild(q);
  }

  const body = doc.createElement('div');
  body.id = 'contents';
  if (emojiImgAlts.length > 0) {
    body.appendChild(doc.createTextNode(content));
    for (const alt of emojiImgAlts) {
      const img = doc.createElement('img');
      img.className = 'emoji';
      img.setAttribute('alt', alt);
      img.src = 'https://i0.hdslb.com/bfs/emote/mock.png';
      body.appendChild(img);
    }
  } else {
    body.textContent = content;
  }
  sr.appendChild(body);

  if (pictureSrcs.length > 0) {
    const pics = doc.createElement('bili-comment-pictures-renderer');
    const picSr = pics.attachShadow();
    for (const src of pictureSrcs) {
      const img = doc.createElement('img');
      img.src = src;
      picSr.appendChild(img);
    }
    sr.appendChild(pics);
  }

  let replyBtn = null;
  if (includeReplyButton) {
    const footer = doc.createElement('div');
    footer.id = 'footer';
    replyBtn = doc.createElement('button');
    replyBtn.textContent = '回复';
    if (onReplyClick) replyBtn.addEventListener('click', onReplyClick);
    footer.appendChild(replyBtn);
    sr.appendChild(footer);
  }

  return { el, body, replyBtn };
}

function createInteractiveCommentsHost(doc, { rootTotal = null, confirmCancel = true } = {}) {
  const origin = doc.createElement('section');
  origin.id = 'comment-origin';
  const host = doc.createElement('bili-comments');
  if (rootTotal !== null) host.setAttribute('data-total-count', String(rootTotal));
  origin.appendChild(host);
  doc.body.appendChild(origin);

  const sr = host.attachShadow();
  const header = doc.createElement('bili-comments-header-renderer');
  const headerSr = header.attachShadow();
  const topBox = doc.createElement('bili-comment-box');
  const topBoxSr = topBox.attachShadow();
  const topTa = doc.createElement('textarea');
  topTa.id = 'editor-textarea';
  const topFooter = doc.createElement('div');
  topFooter.id = 'footer';
  const topPubWrap = doc.createElement('div');
  topPubWrap.id = 'pub';
  const topPubBtn = doc.createElement('button');
  topPubBtn.textContent = '发布';
  topPubWrap.appendChild(topPubBtn);
  topFooter.appendChild(topPubWrap);
  topBoxSr.append(topTa, topFooter);
  headerSr.appendChild(topBox);
  sr.appendChild(header);

  const feed = doc.createElement('div');
  feed.id = 'feed';
  sr.appendChild(feed);

  const continuations = doc.createElement('div');
  continuations.id = 'continuations';
  sr.appendChild(continuations);

  const published = [];
  const replyClicks = [];
  let cancelClicks = 0;

  topPubBtn.addEventListener('click', () => {
    published.push({
      box: 'top',
      rpid: host.getAttribute('data-reply-rpid') || '',
      text: topTa.value,
    });
  });

  function closeAllInlineBoxes() {
    for (const th of feed.querySelectorAll('bili-comment-thread-renderer')) {
      const rc = th.shadowRoot?.querySelector('#reply-container');
      if (rc) {
        for (const box of rc.querySelectorAll('bili-comment-box')) {
          box.hidden = true;
          box.style.display = 'none';
          box.removeAttribute('data-reply-rpid');
          box.removeAttribute('data-reply-target');
        }
      }
      for (const b of defaultDeepQueryAll('button[aria-pressed="true"]', th.shadowRoot || th)) {
        b.removeAttribute('aria-pressed');
      }
    }
    host.removeAttribute('data-reply-rpid');
    host.removeAttribute('data-reply-target');
  }

  function addThread({
    rpid = '',
    userName = '根评用户',
    content = '一级内容',
    emojiImgAlts = [],
    pictureSrcs = [],
    includeReplyButton = true,
    ambiguous = false,
    subTotalText = '',
    subReplies = [],
    onExpandSub = null,
  } = {}) {
    const th = doc.createElement('bili-comment-thread-renderer');
    const thSr = th.attachShadow();
    const replyContainer = doc.createElement('div');
    replyContainer.id = 'reply-container';

    // Reusable per-thread inline box (mirrors Bilibili's Lit comment-box lifecycle)
    const inlineBox = doc.createElement('bili-comment-box');
    inlineBox.hidden = true;
    inlineBox.style.display = 'none';
    const inlineSr = inlineBox.attachShadow();
    const inlineTa = doc.createElement('textarea');
    const inlineFooter = doc.createElement('div');
    inlineFooter.id = 'footer';
    const inlinePubWrap = doc.createElement('div');
    inlinePubWrap.id = 'pub';
    const inlinePubBtn = doc.createElement('button');
    inlinePubBtn.textContent = '发布';
    inlinePubBtn.addEventListener('click', () => {
      published.push({
        box: 'inline',
        rpid: inlineBox.getAttribute('data-reply-rpid') || '',
        targetName: inlineBox.getAttribute('data-reply-target') || '',
        text: inlineTa.value,
      });
    });
    inlinePubWrap.appendChild(inlinePubBtn);
    inlineFooter.appendChild(inlinePubWrap);

    let activeBtnForThread = null;
    if (confirmCancel) {
      const cancelBtn = doc.createElement('button');
      cancelBtn.className = 'cancel-reply';
      cancelBtn.textContent = '取消回复';
      cancelBtn.addEventListener('click', () => {
        cancelClicks += 1;
        inlineBox.hidden = true;
        inlineBox.style.display = 'none';
        inlineBox.removeAttribute('data-reply-rpid');
        inlineBox.removeAttribute('data-reply-target');
        activeBtnForThread?.removeAttribute('aria-pressed');
        activeBtnForThread = null;
        host.removeAttribute('data-reply-rpid');
        host.removeAttribute('data-reply-target');
      });
      inlineSr.appendChild(cancelBtn);
    }
    inlineSr.append(inlineTa, inlineFooter);
    replyContainer.appendChild(inlineBox);

    const attachReplyActivation = (btn, targetRpid, targetName) => {
      if (!btn) return;
      btn.addEventListener('click', () => {
        replyClicks.push({ rpid: targetRpid, name: targetName });
        closeAllInlineBoxes();
        inlineBox.hidden = false;
        inlineBox.style.display = '';
        if (targetRpid) inlineBox.setAttribute('data-reply-rpid', String(targetRpid));
        else inlineBox.removeAttribute('data-reply-rpid');
        inlineBox.setAttribute('data-reply-target', targetName);
        inlineTa.setAttribute('placeholder', `回复 @${targetName}：`);
        btn.setAttribute('aria-pressed', 'true');
        activeBtnForThread = btn;
        if (targetRpid) host.setAttribute('data-reply-rpid', String(targetRpid));
        else host.removeAttribute('data-reply-rpid');
        host.setAttribute('data-reply-target', targetName);
      });
    };

    const rootNode = buildCommentNode(doc, {
      tagName: 'bili-comment-renderer',
      rpid,
      userName,
      content,
      emojiImgAlts,
      pictureSrcs,
      includeReplyButton,
      ambiguous,
    });
    attachReplyActivation(rootNode.replyBtn, rpid, userName);

    const repliesWrap = doc.createElement('div');
    repliesWrap.id = 'replies';

    const subNodes = [];
    const appendSubReply = (subCfg) => {
      const sub = buildCommentNode(doc, {
        tagName: 'bili-comment-reply-renderer',
        ...subCfg,
      });
      attachReplyActivation(sub.replyBtn, subCfg.rpid || '', subCfg.userName || '子评用户');
      repliesWrap.appendChild(sub.el);
      subNodes.push(sub);
      return sub;
    };

    for (const sc of subReplies) {
      appendSubReply(sc);
    }

    let viewMore = null;
    let expandBtn = null;
    if (subTotalText) {
      viewMore = doc.createElement('div');
      viewMore.id = 'view-more';
      expandBtn = doc.createElement('button');
      expandBtn.textContent = subTotalText;
      if (onExpandSub) {
        expandBtn.addEventListener('click', () => onExpandSub({ thread: th, repliesWrap, viewMore, expandBtn, appendSubReply }));
      }
      viewMore.appendChild(expandBtn);
      repliesWrap.appendChild(viewMore);
    }

    thSr.append(rootNode.el, repliesWrap, replyContainer);
    feed.appendChild(th);

    return { th, rootNode, repliesWrap, replyContainer, viewMore, expandBtn, subNodes, appendSubReply };
  }

  function addRootLoadMoreButton(label = '加载更多评论', onClick = null) {
    const btn = doc.createElement('button');
    btn.setAttribute('data-load-more-root', '1');
    btn.textContent = label;
    if (onClick) btn.addEventListener('click', onClick);
    continuations.appendChild(btn);
    return btn;
  }

  function markRootEnd(text = '没有更多评论') {
    continuations.innerHTML = '';
    const end = doc.createElement('div');
    end.textContent = text;
    continuations.appendChild(end);
  }

  const panel = doc.createElement('div');
  panel.className = 'im-chat-panel';
  doc.body.appendChild(panel);

  return {
    origin,
    host,
    sr,
    feed,
    continuations,
    panel,
    topTa,
    topPubBtn,
    published,
    replyClicks,
    getCancelClicks: () => cancelClicks,
    addThread,
    addRootLoadMoreButton,
    markRootEnd,
    closeAllInlineBoxes,
  };
}

describe('P1-06 Pure Helpers: buildCommentKey, formatPaginationLabel, quotes, emojis, images', () => {
  it('builds deterministic video-scoped keys using rpid or WeakMap hostId without author/text collisions', () => {
    const k1 = buildCommentKey({ videoId: 'BV1aaa111111', level: 'root', rpid: '101' });
    const k2 = buildCommentKey({ videoId: 'BV1bbb222222', level: 'root', rpid: '101' });
    assert.notEqual(k1, k2);
    assert.equal(k1, 'BV1aaa111111:root:rpid:101');

    const s1 = buildCommentKey({ videoId: 'BV1aaa111111', level: 'sub', rpid: '201', rootRpid: '101' });
    assert.equal(s1, 'BV1aaa111111:sub:rpid:101:rpid:201');

    const elA = { nodeType: 1 };
    const elB = { nodeType: 1 };
    const hA = getStableHostId(elA);
    const hA2 = getStableHostId(elA);
    const hB = getStableHostId(elB);
    assert.equal(hA, hA2);
    assert.notEqual(hA, hB);

    const kHostA = buildCommentKey({ videoId: 'BV1aaa111111', level: 'root', hostId: hA });
    const kHostB = buildCommentKey({ videoId: 'BV1aaa111111', level: 'root', hostId: hB });
    assert.notEqual(kHostA, kHostB);
  });

  it('formats honest pagination labels and NEVER reports loadedCount as site total when knownTotal is null', () => {
    assert.equal(formatPaginationLabel({ loadedCount: 5, knownTotal: null }), '已加载 5 条');
    assert.equal(
      formatPaginationLabel({ loadedCount: 5, knownTotal: null, status: 'done', hasMore: false }),
      '已加载 5 条',
    );
    assert.equal(
      formatPaginationLabel({ loadedCount: 5, knownTotal: null, status: 'done' }, { includeStatus: true }),
      '已加载 5 条（已加载全部）',
    );
    assert.equal(formatPaginationLabel({ loadedCount: 5, knownTotal: 20 }), '已加载 5 / 20 条');
    assert.equal(formatPaginationStatus({ status: 'loading' }), '加载中…');
    assert.equal(formatPaginationStatus({ status: 'timeout' }), '加载超时，可重试');
    assert.equal(formatPaginationStatus({ status: 'error', errorReason: '网络错误' }), '加载失败：网络错误');
  });

  it('extracts historical quotes, emoji tokens, and safe images without mixing emoji or unsafe URLs', () => {
    const q1 = parseHistoricalQuote('回复 @样本甲：二级样本');
    assert.deepEqual(q1, {
      rawPrefix: '回复 @样本甲：',
      targetName: '样本甲',
      bodyText: '二级样本',
      quoteText: '回复 @样本甲：',
      explicitDomQuote: false,
    });
    assert.equal(parseHistoricalQuote('普通评论文本'), null);

    const { doc } = createMiniDomEnv();
    const { el, body } = buildCommentNode(doc, {
      rpid: '99',
      userName: '表情达人',
      content: '回复 @样本甲：哈哈 [滑稽] ',
      emojiImgAlts: ['[doge]'],
      pictureSrcs: [
        'https://i0.hdslb.com/bfs/new_dyn/pic1.jpg@100w.webp',
        'data:image/png;base64,iVBORw0KGgo=',
        'javascript:alert(1)',
      ],
    });
    doc.body.appendChild(el);

    const { text, emojis } = extractEmojiTokens(body);
    assert.equal(text, '回复 @样本甲：哈哈 [滑稽] [doge]');
    assert.deepEqual(emojis, ['[滑稽]', '[doge]']);

    const imgs = extractCommentImages(el, { deepQueryAll: defaultDeepQueryAll });
    assert.deepEqual(imgs, [
      'https://i0.hdslb.com/bfs/new_dyn/pic1.jpg',
      'data:image/png;base64,iVBORw0KGgo=',
    ]);
  });
});

describe('P1-06 Structured Identity, Duplicate Names/Text, Missing rpid, and Recycled DOM (A06.1)', () => {
  it('keeps distinct identity for duplicate author names, duplicate text, and missing rpid without false inference', () => {
    const { doc, win } = createMiniDomEnv();
    const fx = createInteractiveCommentsHost(doc);

    // Two root comments: SAME authorName, SAME contentText, BOTH missing rpid!
    const t1 = fx.addThread({ rpid: '', userName: '同名路人', content: '完全一样的评论' });
    const t2 = fx.addThread({ rpid: '', userName: '同名路人', content: '完全一样的评论' });
    // Third root comment: missing rpid AND missing replyButton -> ambiguous
    fx.addThread({ rpid: '', userName: '同名路人', content: '无按钮评论', includeReplyButton: false });
    // Fourth root comment: rpid-backed with sub-replies having duplicate names + images + emoji + historical quotes
    fx.addThread({
      rpid: '100',
      userName: '同名路人',
      content: '带图和表情 [滑稽]',
      emojiImgAlts: ['[doge]'],
      pictureSrcs: ['https://i0.hdslb.com/bfs/new_dyn/photoA.jpg'],
      subReplies: [
        { rpid: '101', userName: '同名路人', content: '回复 @同名路人：第一条子回复 [笑哭]' },
        { rpid: '102', userName: '同名路人', content: '回复 @同名路人：第一条子回复 [笑哭]' },
        { rpid: '', userName: '同名路人', content: '缺失rpid子回复' },
      ],
    });

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll });
    mgr.setActiveVideo('BV1dup000001');
    const scan1 = mgr.scanComments();

    // All 4 root comments preserved without collapsing duplicate names/text!
    assert.equal(scan1.roots.length, 4);
    assert.notEqual(scan1.roots[0].commentKey, scan1.roots[1].commentKey);
    assert.equal(scan1.roots[0].identityConfidence, 'host-only');
    assert.equal(scan1.roots[1].identityConfidence, 'host-only');
    assert.equal(scan1.roots[2].identityConfidence, 'ambiguous');
    assert.equal(scan1.roots[3].identityConfidence, 'rpid');

    // Verify all required structured fields on root & sub-replies
    const r3 = scan1.roots[3];
    for (const field of [
      'videoId',
      'commentKey',
      'rpid',
      'rootRpid',
      'parentRpid',
      'floorIndex',
      'authorName',
      'contentText',
      'images',
      'emojis',
      'historicalQuote',
      'hostElement',
      'replyButton',
      'identityConfidence',
    ]) {
      assert.ok(field in r3, `root missing field ${field}`);
    }
    assert.equal(r3.videoId, 'BV1dup000001');
    assert.equal(r3.rpid, '100');
    assert.equal(r3.rootRpid, '100');
    assert.deepEqual(r3.images, ['https://i0.hdslb.com/bfs/new_dyn/photoA.jpg']);
    assert.deepEqual(r3.emojis, ['[滑稽]', '[doge]']);

    // Sub-replies keep distinct keys, preserve historical quotes, and NEVER infer parentRpid from duplicate names!
    assert.equal(r3.subReplies.length, 3);
    assert.notEqual(r3.subReplies[0].commentKey, r3.subReplies[1].commentKey);
    assert.equal(r3.subReplies[0].parentRpid, '');
    assert.equal(r3.subReplies[0].historicalQuote.rawPrefix, '回复 @同名路人：');
    assert.equal(r3.subReplies[0].contentText, '回复 @同名路人：第一条子回复 [笑哭]');
    assert.equal(r3.subReplies[2].identityConfidence, 'host-only');

    // Rescanning identical DOM deduplicates cleanly (still 4 roots, 3 sub-replies)
    const scan2 = mgr.scanComments();
    assert.equal(scan2.roots.length, 4);
    assert.equal(scan2.roots[3].subReplies.length, 3);

    // Selecting reply by authorName alone is REFUSED; selecting ambiguous record is REFUSED;
    // selecting 2nd host-only duplicate clicks ONLY the 2nd element's reply button!
    const ctrl = createNativeCommentEditorController({ doc, win, deepAll: defaultDeepQueryAll });
    ctrl.mount(fx.panel, { key: '/video/BV1dup000001/' });

    const byNameOnly = mgr.selectReplyTarget({ authorName: '同名路人', editorController: ctrl });
    assert.equal(byNameOnly.ok, false);
    assert.equal(byNameOnly.reason, 'ambiguous-target-no-key');
    assert.equal(byNameOnly.delegatedCount, 0);

    const ambigSel = mgr.selectReplyTarget({ commentKey: scan1.roots[2].commentKey, editorController: ctrl });
    assert.equal(ambigSel.ok, false);
    assert.equal(ambigSel.reason, 'ambiguous-identity');
    assert.equal(ambigSel.delegatedCount, 0);

    let btn1Hits = 0;
    let btn2Hits = 0;
    t1.rootNode.replyBtn.addEventListener('click', () => {
      btn1Hits += 1;
    });
    t2.rootNode.replyBtn.addEventListener('click', () => {
      btn2Hits += 1;
    });

    const hostOnlySel = mgr.selectReplyTarget({ commentKey: scan1.roots[1].commentKey, editorController: ctrl });
    assert.equal(hostOnlySel.ok, true);
    assert.equal(btn1Hits, 0);
    assert.equal(btn2Hits, 1);

    // Detaching a host-only element prevents guessing another same-name node
    t2.th.remove();
    mgr.scanComments();
    const detachedSel = mgr.selectReplyTarget({ commentKey: scan1.roots[1].commentKey, editorController: ctrl });
    assert.equal(detachedSel.ok, false);
    assert.equal(detachedSel.reason, 'host-disconnected');
    assert.equal(detachedSel.delegatedCount, 0);

    ctrl.release();
  });

  it('preserves confirmed root and sub comments across virtual-scroll DOM recycling and rebinds cleanly', () => {
    const { doc, win } = createMiniDomEnv();
    const fx = createInteractiveCommentsHost(doc);

    const t1 = fx.addThread({
      rpid: '1',
      userName: '一楼',
      content: '首条确认评论',
      subReplies: [{ rpid: '11', userName: '一楼子评', content: '回复 @一楼：确认子回复' }],
    });
    fx.addThread({ rpid: '2', userName: '二楼', content: '第二条评论' });

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll });
    mgr.setActiveVideo('BV1rec000001');
    mgr.scanComments();
    assert.equal(mgr.getComments().length, 2);
    assert.equal(mgr.getRootPaginationState().loadedCount, 2);

    // Virtual scroll recycles floor 1 out of DOM and appends floor 3
    t1.th.remove();
    fx.addThread({ rpid: '3', userName: '三楼', content: '第三条评论' });
    const afterRecycle = mgr.scanComments();

    assert.equal(afterRecycle.roots.length, 3);
    assert.equal(afterRecycle.roots[0].rpid, '1');
    assert.equal(afterRecycle.roots[0].recycled, true);
    assert.equal(afterRecycle.roots[0].domConnected, false);
    assert.equal(afterRecycle.roots[0].subReplies.length, 1);
    assert.equal(afterRecycle.roots[0].subReplies[0].recycled, true);
    assert.equal(afterRecycle.stats.recycledRoots, 1);
    assert.equal(mgr.getRootPaginationState().loadedCount, 3);

    // Scroll back up: new DOM element for rpid=1 re-mounts -> reconciles cleanly without duplication!
    const t1Reborn = fx.addThread({
      rpid: '1',
      userName: '一楼',
      content: '首条确认评论',
      subReplies: [{ rpid: '11', userName: '一楼子评', content: '回复 @一楼：确认子回复' }],
    });
    const afterReborn = mgr.scanComments();
    assert.equal(afterReborn.roots.length, 3);
    assert.equal(afterReborn.roots[0].rpid, '1');
    assert.equal(afterReborn.roots[0].floorIndex, 0);
    assert.equal(afterReborn.roots[0].recycled, false);
    assert.equal(afterReborn.roots[0].domConnected, true);
    assert.equal(afterReborn.roots[0].hostElement, t1Reborn.rootNode.el);
  });

  it('extractCommentRecordsFromHost extracts from standalone host and detects shared reply buttons', () => {
    const { doc } = createMiniDomEnv();
    const host = doc.createElement('bili-comments');
    const sr = host.attachShadow();
    const sharedBtn = doc.createElement('button');
    sharedBtn.textContent = '回复';

    const makePlain = (text) => {
      const el = doc.createElement('bili-comment-renderer');
      const u = doc.createElement('a');
      u.id = 'user-name';
      u.textContent = '用户';
      const c = doc.createElement('div');
      c.id = 'contents';
      c.textContent = text;
      el.append(u, c);
      return el;
    };
    const rA = makePlain('A');
    const rB = makePlain('B');
    sr.append(rA, rB, sharedBtn);

    const extracted = extractCommentRecordsFromHost(host, { videoId: 'BV1ext000001', deepQueryAll: defaultDeepQueryAll });
    assert.equal(extracted.roots.length, 2);
    // Neither has own reply button -> both ambiguous
    assert.equal(extracted.roots[0].identityConfidence, 'ambiguous');
    assert.equal(extracted.roots[1].identityConfidence, 'ambiguous');
  });
});

describe('P1-06 Independent Two-Level Pagination (KF-11, A06.1)', () => {
  it('handles root pagination normal load, single in-flight guard, error, timeout, retry, natural end, and unknown total', async () => {
    const { doc, win } = createMiniDomEnv();
    const fx = createInteractiveCommentsHost(doc, { rootTotal: null });
    fx.addThread({ rpid: '1', userName: '甲', content: '一楼' });
    fx.addRootLoadMoreButton('加载更多评论');

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll, defaultTimeoutMs: 60 });
    mgr.setActiveVideo('BV1pg0000001');
    mgr.scanComments();

    // Unknown total must stay null (never fabricated as loadedCount)
    assert.equal(mgr.getRootPaginationState().knownTotal, null);
    assert.equal(formatPaginationLabel(mgr.getRootPaginationState()), '已加载 1 条');

    // 1. Single in-flight guard + normal load
    let triggerCount = 0;
    let releaseSlow = null;
    const slowTrigger = () => {
      triggerCount += 1;
      return new Promise((resolve) => {
        releaseSlow = () => {
          fx.addThread({ rpid: '2', userName: '乙', content: '二楼' });
          resolve();
        };
      });
    };

    const p1 = mgr.loadMoreRoot({ trigger: slowTrigger, timeoutMs: 200 });
    const p2 = mgr.loadMoreRoot({ trigger: slowTrigger, timeoutMs: 200 });
    const r2 = await p2;
    assert.equal(r2.inFlight, true);
    assert.equal(r2.actionTriggered, false);
    assert.equal(triggerCount, 1);
    assert.equal(mgr.getRootPaginationState().status, 'loading');
    assert.equal(mgr.getRootPaginationState().actionCount, 1);

    releaseSlow();
    const r1 = await p1;
    assert.equal(r1.ok, true);
    assert.equal(r1.addedCount, 1);
    assert.equal(mgr.getRootPaginationState().status, 'idle');
    assert.equal(mgr.getRootPaginationState().loadedCount, 2);
    assert.equal(mgr.getRootPaginationState().knownTotal, null);
    assert.equal(mgr.getRootPaginationState().pageCount, 2);
    assert.equal(mgr.getRootPaginationState().actionCount, 1);

    // 2. Host error preserves confirmed comments; retry recovers cleanly with exact 1 call
    const errRes = await mgr.loadMoreRoot({
      trigger: async () => {
        triggerCount += 1;
        throw new Error('rate-limited');
      },
      timeoutMs: 100,
    });
    assert.equal(errRes.ok, false);
    assert.equal(mgr.getRootPaginationState().status, 'error');
    assert.equal(mgr.getRootPaginationState().errorReason, 'rate-limited');
    assert.equal(mgr.getRootPaginationState().loadedCount, 2);
    assert.equal(mgr.getComments().length, 2);
    assert.equal(mgr.getRootPaginationState().actionCount, 2);

    // 3. Timeout on retry preserves confirmed comments
    const timeoutRes = await mgr.retryRoot({
      trigger: () => {
        triggerCount += 1;
        // Host never updates DOM
      },
      timeoutMs: 35,
      pollIntervalMs: 10,
    });
    assert.equal(timeoutRes.ok, false);
    assert.equal(timeoutRes.timedOut, true);
    assert.equal(mgr.getRootPaginationState().status, 'timeout');
    assert.equal(mgr.getRootPaginationState().loadedCount, 2);
    assert.equal(mgr.getRootPaginationState().retryCount, 1);
    assert.equal(mgr.getRootPaginationState().actionCount, 3);
    assert.equal(triggerCount, 3);

    // 4. Retry succeeds and hits natural end -> status 'done', hasMore: false, knownTotal STILL null!
    const endRes = await mgr.retryRoot({
      trigger: () => {
        triggerCount += 1;
        fx.addThread({ rpid: '3', userName: '丙', content: '三楼' });
        fx.markRootEnd('没有更多评论');
      },
      timeoutMs: 100,
      pollIntervalMs: 10,
    });
    assert.equal(endRes.ok, true);
    assert.equal(endRes.done, true);
    assert.equal(mgr.getRootPaginationState().status, 'done');
    assert.equal(mgr.getRootPaginationState().hasMore, false);
    assert.equal(mgr.getRootPaginationState().loadedCount, 3);
    assert.equal(mgr.getRootPaginationState().knownTotal, null);
    assert.equal(formatPaginationLabel(mgr.getRootPaginationState()), '已加载 3 条');
    assert.equal(mgr.getRootPaginationState().retryCount, 2);
    assert.equal(mgr.getRootPaginationState().actionCount, 4);
    assert.equal(triggerCount, 4);

    // Clicking loadMoreRoot after natural end does NOT invoke native trigger again
    const noopRes = await mgr.loadMoreRoot({
      trigger: () => {
        triggerCount += 1;
      },
    });
    assert.equal(noopRes.done, true);
    assert.equal(noopRes.actionTriggered, false);
    assert.equal(triggerCount, 4);
  });

  it('keeps main and per-floor sub-reply pagination completely independent with exact 1-call delegation', async () => {
    const { doc, win } = createMiniDomEnv();
    const fx = createInteractiveCommentsHost(doc, { rootTotal: 10 });

    let floor1ExpandClicks = 0;
    fx.addThread({
      rpid: '10',
      userName: '一楼楼主',
      content: '一楼正文',
      subTotalText: '共2条回复',
      subReplies: [{ rpid: '11', userName: '子甲', content: '回复 @一楼楼主：子一' }],
      onExpandSub: ({ viewMore, appendSubReply }) => {
        floor1ExpandClicks += 1;
        appendSubReply({ rpid: '12', userName: '子乙', content: '回复 @子甲：子二' });
        viewMore.remove();
      },
    });

    // Floor 2 has unknown sub total ("查看更多回复")
    fx.addThread({
      rpid: '20',
      userName: '二楼楼主',
      content: '二楼正文',
      subTotalText: '查看更多回复',
      subReplies: [{ rpid: '21', userName: '子丙', content: '回复 @二楼楼主：子三' }],
    });

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll });
    mgr.setActiveVideo('BV1sub000001');
    const initial = mgr.scanComments();
    const floor1Key = initial.roots[0].commentKey;
    const floor2Key = initial.roots[1].commentKey;

    assert.equal(mgr.getRootPaginationState().knownTotal, 10);
    assert.equal(mgr.getSubPaginationState(floor1Key).knownTotal, 2);
    assert.equal(mgr.getSubPaginationState(floor1Key).loadedCount, 1);
    assert.equal(mgr.getSubPaginationState(floor2Key).knownTotal, null);
    assert.equal(formatPaginationLabel(mgr.getSubPaginationState(floor1Key)), '已加载 1 / 2 条');
    assert.equal(formatPaginationLabel(mgr.getSubPaginationState(floor2Key)), '已加载 1 条');

    // Floor 2 errors -> does NOT affect Floor 1 or main!
    const f2Err = await mgr.loadMoreSub(floor2Key, {
      trigger: async () => {
        throw new Error('sub-network-fail');
      },
      timeoutMs: 100,
    });
    assert.equal(f2Err.ok, false);
    assert.equal(mgr.getSubPaginationState(floor2Key).status, 'error');
    assert.equal(mgr.getSubPaginationState(floor2Key).loadedCount, 1);
    assert.equal(mgr.getSubPaginationState(floor1Key).status, 'idle');
    assert.equal(mgr.getRootPaginationState().status, 'idle');

    // Floor 1 expands natively (1 click -> appends rpid=12, removes #view-more -> done with preserved knownTotal=2)
    const f1Res = await mgr.loadMoreSub(floor1Key, { timeoutMs: 100, pollIntervalMs: 10 });
    assert.equal(f1Res.ok, true);
    assert.equal(f1Res.done, true);
    assert.equal(floor1ExpandClicks, 1);
    assert.equal(mgr.getSubPaginationState(floor1Key).status, 'done');
    assert.equal(mgr.getSubPaginationState(floor1Key).hasMore, false);
    assert.equal(mgr.getSubPaginationState(floor1Key).loadedCount, 2);
    assert.equal(mgr.getSubPaginationState(floor1Key).knownTotal, 2);
    assert.equal(mgr.getSubPaginationState(floor1Key).actionCount, 1);
    assert.equal(formatPaginationLabel(mgr.getSubPaginationState(floor1Key)), '已加载 2 / 2 条');

    // Floor 2 retry timeouts while preserving existing sub-reply, and never alters Floor 1 or main
    let f2RetryCalls = 0;
    const f2Timeout = await mgr.retrySub(floor2Key, {
      trigger: () => {
        f2RetryCalls += 1;
      },
      timeoutMs: 30,
      pollIntervalMs: 10,
    });
    assert.equal(f2Timeout.timedOut, true);
    assert.equal(f2RetryCalls, 1);
    assert.equal(mgr.getSubPaginationState(floor2Key).status, 'timeout');
    assert.equal(mgr.getSubPaginationState(floor2Key).retryCount, 1);
    assert.equal(mgr.getSubPaginationState(floor2Key).actionCount, 2);
    assert.equal(mgr.getSubReplies(floor2Key).length, 1);
    assert.equal(mgr.getSubPaginationState(floor1Key).status, 'done');
    assert.equal(mgr.getRootPaginationState().status, 'idle');
  });

  it('enforces single in-flight guard on sub-replies and uses default native root load-more button cleanly', async () => {
    const { doc, win } = createMiniDomEnv();
    const fx = createInteractiveCommentsHost(doc);
    let rootBtnClicks = 0;
    let subTriggerCalls = 0;
    fx.addThread({
      rpid: '50',
      userName: '楼主',
      content: '主评',
      subTotalText: '查看更多回复',
      subReplies: [{ rpid: '51', userName: '子一', content: '回复 @楼主：子评1' }],
    });
    const rootMoreBtn = fx.addRootLoadMoreButton('加载更多评论', () => {
      rootBtnClicks += 1;
      fx.addThread({ rpid: '60', userName: '二楼', content: '新加载的主评' });
      rootMoreBtn.remove();
      fx.markRootEnd('没有更多评论');
    });

    // Borrow <bili-comments> inside .im-chat-panel to ensure scanning works while borrowed
    const ctrl = createNativeCommentEditorController({ doc, win, deepAll: defaultDeepQueryAll });
    ctrl.mount(fx.panel, { key: '/video/BV1flt000001/' });

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll, editorController: ctrl });
    mgr.setActiveVideo('BV1flt000001');
    const scan = mgr.scanComments();
    assert.equal(scan.roots.length, 1);
    const floorKey = scan.roots[0].commentKey;

    // Default native root trigger (no custom trigger option) clicks button exactly once
    const rootRes = await mgr.loadMoreRoot({ timeoutMs: 100, pollIntervalMs: 10 });
    assert.equal(rootRes.ok, true);
    assert.equal(rootRes.done, true);
    assert.equal(rootBtnClicks, 1);
    assert.equal(mgr.getComments().length, 2);
    assert.equal(mgr.getRootPaginationState().actionCount, 1);

    // Sub-reply single in-flight guard: concurrent click does not duplicate trigger
    let releaseSub = null;
    const pSub1 = mgr.loadMoreSub(floorKey, {
      trigger: () => {
        subTriggerCalls += 1;
        return new Promise((resolve) => {
          releaseSub = () => resolve({ waitForDom: false, addedCount: 1, hasMore: true });
        });
      },
      timeoutMs: 200,
    });
    const pSub2 = mgr.loadMoreSub(floorKey, {
      trigger: () => {
        subTriggerCalls += 1;
      },
      timeoutMs: 200,
    });
    const rSub2 = await pSub2;
    assert.equal(rSub2.inFlight, true);
    assert.equal(rSub2.actionTriggered, false);
    assert.equal(subTriggerCalls, 1);
    assert.equal(mgr.getSubPaginationState(floorKey).actionCount, 1);

    releaseSub();
    const rSub1 = await pSub1;
    assert.equal(rSub1.ok, true);
    assert.equal(mgr.getSubPaginationState(floorKey).status, 'idle');

    ctrl.release();
  });
});

describe('P1-06 Stale-Callback Race Guard, Rapid Reply/Cancel, and Draft Isolation (A06.2)', () => {
  it('discards delayed cross-video, floor-leave, and shell-exit callbacks with zero mutation to new video', async () => {
    const { doc, win } = createMiniDomEnv();
    const fx = createInteractiveCommentsHost(doc);
    fx.addThread({
      rpid: '1',
      userName: '视频甲楼主',
      content: '视频甲评论',
      subTotalText: '共5条回复',
      subReplies: [{ rpid: '11', userName: '甲子评', content: '回复 @视频甲楼主：甲子' }],
    });

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll });
    const tA = mgr.setActiveVideo('BV1VideoA0001');
    const scanA = mgr.scanComments();
    const floorAKey = scanA.roots[0].commentKey;

    let resolveRootA = null;
    let resolveSubA = null;
    const pRootA = mgr.loadMoreRoot({
      trigger: () =>
        new Promise((resolve) => {
          resolveRootA = resolve;
        }),
      timeoutMs: 500,
    });
    const pSubA = mgr.loadMoreSub(floorAKey, {
      trigger: () =>
        new Promise((resolve) => {
          resolveSubA = resolve;
        }),
      timeoutMs: 500,
    });
    const guardedCbA = mgr.guardAsyncCallback(() => 'should-never-run');

    // Switch to Video B while Video A requests are still in flight!
    const tB = mgr.setActiveVideo('BV1VideoB0002');
    assert.ok(tB.videoToken > tA.videoToken);
    assert.equal(mgr.isTokenCurrent({ videoToken: tA.videoToken }), false);
    assert.equal(mgr.isTokenCurrent({ videoToken: tB.videoToken }), true);

    // Replace host DOM with Video B comments
    fx.feed.innerHTML = '';
    fx.addThread({ rpid: '900', userName: '视频乙楼主', content: '视频乙首评' });
    mgr.scanComments();
    const bBefore = mgr.getState();

    // Now Video A's delayed callbacks resolve AFTER switching to Video B
    resolveRootA({ waitForDom: false, addedCount: 5, knownTotal: 99 });
    resolveSubA({ waitForDom: false, addedCount: 4, knownTotal: 88 });
    const [resRootA, resSubA] = await Promise.all([pRootA, pSubA]);

    assert.equal(resRootA.stale, true);
    assert.equal(resRootA.ok, false);
    assert.equal(resSubA.stale, true);
    assert.equal(resSubA.ok, false);
    assert.equal(guardedCbA().stale, true);

    // Video B state MUST have zero mutation from Video A's stale callbacks
    const bAfter = mgr.getState();
    assert.equal(bAfter.activeVideoId, 'BV1VideoB0002');
    assert.equal(bAfter.rootCount, bBefore.rootCount);
    assert.equal(bAfter.pagination.main.loadedCount, 1);
    assert.equal(bAfter.pagination.main.knownTotal, null);
    assert.equal(bAfter.pagination.main.actionCount, 0);
    assert.equal(bAfter.activeReplyTarget, null);
    assert.ok(bAfter.metrics.staleCallbackDiscardCount >= 3);

    // Floor-leave stale guard: loadMoreSub started on active floor, then user leaves floor
    const floorBKey = mgr.getComments()[0].commentKey;
    mgr.setActiveFloor(floorBKey);
    let resolveFloorB = null;
    const pFloorB = mgr.loadMoreSub(floorBKey, {
      trigger: () =>
        new Promise((resolve) => {
          resolveFloorB = resolve;
        }),
      timeoutMs: 500,
    });
    mgr.leaveFloor();
    resolveFloorB({ waitForDom: false, addedCount: 2 });
    const resFloorB = await pFloorB;
    assert.equal(resFloorB.stale, true);
    assert.equal(resFloorB.reason, 'stale-floor-token');

    // Shell exit (resetSession) discards in-flight runGuardedAsync & clears cache
    let resolveExitTask = null;
    const pExit = mgr.runGuardedAsync(
      () =>
        new Promise((resolve) => {
          resolveExitTask = resolve;
        }),
    );
    const resetTokens = mgr.resetSession();
    assert.ok(resetTokens.sessionToken > tB.sessionToken);
    resolveExitTask('late-payload');
    const exitRes = await pExit;
    assert.equal(exitRes.stale, true);
    assert.equal(exitRes.discarded, true);
    assert.equal(mgr.getComments('BV1VideoB0002').length, 0);
  });

  it('aborts in-flight DOM polling immediately on video switch and cleanly resumes if returning to prior video', async () => {
    const { doc, win } = createMiniDomEnv();
    const fx = createInteractiveCommentsHost(doc);
    fx.addThread({ rpid: '701', userName: '甲', content: '评论甲' });

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll });
    mgr.setActiveVideo('BV1pollA0001');
    mgr.scanComments();

    // Start polling with long timeout, then immediately switch to Video B
    const start = Date.now();
    const pPoll = mgr.loadMoreRoot({ trigger: () => {}, timeoutMs: 5000, pollIntervalMs: 50 });
    mgr.setActiveVideo('BV1pollB0002');
    const pollRes = await pPoll;
    const elapsed = Date.now() - start;

    assert.equal(pollRes.stale, true);
    assert.ok(elapsed < 500, `Expected immediate stale abort, took ${elapsed}ms`);

    // Returning to Video A with preserveCache=true must NOT remain stuck in 'loading'
    mgr.setActiveVideo('BV1pollA0001', { preserveCache: true });
    assert.equal(mgr.getRootPaginationState().status, 'idle');
    assert.equal(mgr.getComments().length, 1);
  });

  it('survives rapid A -> B -> cancel -> select -> cancel with 0 residual markers, 0 listener growth, preserved draft & historical quotes', () => {
    const { doc, win } = createMiniDomEnv();
    const fx = createInteractiveCommentsHost(doc, { confirmCancel: true });

    const tA = fx.addThread({
      rpid: '101',
      userName: '用户甲',
      content: '甲的一级评论',
      subReplies: [{ rpid: '103', userName: '用户丙', content: '回复 @用户甲：历史引用不可被清除' }],
    });
    const tB = fx.addThread({ rpid: '102', userName: '用户乙', content: '乙的一级评论' });

    fx.topTa.value = '视频甲唯一顶层草稿';

    const ctrl = createNativeCommentEditorController({ doc, win, deepAll: defaultDeepQueryAll });
    ctrl.mount(fx.panel, { key: '/video/BV1rapid00001/' });
    const baselineEditorListeners = ctrl.getState().editorListenerCount;

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll, editorController: ctrl });
    mgr.setActiveVideo('BV1rapid00001');
    mgr.recordVideoDraft('BV1rapid00001', '视频甲唯一顶层草稿');
    const scanned = mgr.scanComments();
    const keyA = scanned.roots[0].commentKey;
    const keyB = scanned.roots[1].commentKey;
    const keySub = scanned.roots[0].subReplies[0].commentKey;

    // Rapid sequence: A -> B -> cancel -> select sub -> cancel -> extra cancel
    assert.equal(mgr.selectReplyTarget({ commentKey: keyA }).ok, true);
    assert.equal(mgr.selectReplyTarget({ commentKey: keyB }).ok, true);
    const c1 = mgr.cancelReplyTarget();
    assert.equal(c1.confirmed, true);
    assert.equal(mgr.selectReplyTarget({ commentKey: keySub }).ok, true);
    const c2 = mgr.cancelReplyTarget();
    assert.equal(c2.confirmed, true);
    const c3 = mgr.cancelReplyTarget();
    assert.equal(c3.alreadyClear, true);
    assert.equal(c3.delegatedCount, 0);

    // Zero residual host/thread markers across both legacy and dingbili attrs
    for (const attr of HOST_REPLY_ATTRS) {
      assert.equal(fx.host.getAttribute(attr), null, `residual host attr ${attr}`);
    }
    for (const th of [tA.th, tB.th]) {
      for (const attr of THREAD_REPLY_ATTRS) {
        assert.equal(th.getAttribute(attr), null, `residual thread attr ${attr}`);
      }
    }

    // Zero listener growth
    assert.equal(ctrl.getState().targetListenerCount, 0);
    assert.equal(ctrl.getState().editorListenerCount, baselineEditorListeners);

    // Same-video top-level draft preserved
    assert.equal(fx.topTa.value, '视频甲唯一顶层草稿');
    assert.equal(mgr.getVideoDraft('BV1rapid00001'), '视频甲唯一顶层草稿');

    // Historical quote inside rendered floor preserved intact!
    const subRecord = mgr.getCommentByKey(keySub);
    assert.equal(subRecord.historicalQuote.rawPrefix, '回复 @用户甲：');
    assert.equal(subRecord.contentText, '回复 @用户甲：历史引用不可被清除');
    assert.equal(tA.subNodes[0].body.textContent, '回复 @用户甲：历史引用不可被清除');

    // Cross-video draft isolation: Video B does NOT inherit Video A draft, stale write to A rejected
    mgr.setActiveVideo('BV1rapid00002');
    assert.equal(mgr.getVideoDraft('BV1rapid00002'), '');
    assert.equal(mgr.recordVideoDraft('BV1rapid00001', '串视频草稿').stale, true);
    assert.equal(mgr.getVideoDraft('BV1rapid00002'), '');

    ctrl.release();
  });
});

describe('P1-06 Honest 3-Stage Public Comment Publish Delegation (A06.3)', () => {
  it('verifies top-level, sub-reply, post-cancel top-level, rejection, failure, timeout, pending, and retry', async () => {
    const { doc, win } = createMiniDomEnv();
    const fx = createInteractiveCommentsHost(doc, { confirmCancel: true });
    fx.addThread({
      rpid: '201',
      userName: '楼主甲',
      content: '一楼',
      subReplies: [{ rpid: '202', userName: '子楼乙', content: '回复 @楼主甲：二楼子评' }],
    });

    const ctrl = createNativeCommentEditorController({ doc, win, deepAll: defaultDeepQueryAll });
    ctrl.mount(fx.panel, { key: '/video/BV1pub0000001/' });

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll, editorController: ctrl });
    mgr.setActiveVideo('BV1pub0000001');
    const scanned = mgr.scanComments();
    const subKey = scanned.roots[0].subReplies[0].commentKey;

    // 1. Top-level publish confirmed
    fx.topTa.value = '顶级公开评论';
    const topRes = await mgr.submitPublicComment({
      waitForConfirmation: async () => ({ status: 'confirmed' }),
    });
    assert.equal(topRes.enteredEditor, true);
    assert.equal(topRes.clickedNativeAction, true);
    assert.equal(topRes.siteConfirmedPublish, 'confirmed');
    assert.equal(topRes.isTopLevel, true);
    assert.equal(topRes.targetRpid, '');
    assert.equal(topRes.callbackCount, 1);
    assert.equal(fx.published.length, 1);
    assert.equal(fx.published[0].box, 'top');

    // 2. Sub-reply publish confirmed to exact targetRpid=202
    assert.equal(mgr.selectReplyTarget({ commentKey: subKey }).ok, true);
    const subRes = await mgr.submitPublicComment({
      expectedTarget: { commentKey: subKey, rpid: '202' },
      waitForConfirmation: async () => ({ confirmed: true }),
    });
    assert.equal(subRes.enteredEditor, true);
    assert.equal(subRes.clickedNativeAction, true);
    assert.equal(subRes.siteConfirmedPublish, 'confirmed');
    assert.equal(subRes.isTopLevel, false);
    assert.equal(subRes.targetRpid, '202');
    assert.equal(subRes.callbackCount, 1);
    assert.equal(fx.published[1].box, 'inline');
    assert.equal(fx.published[1].rpid, '202');

    // 3. Target mismatch -> blocked with 0 native clicks!
    const beforePubLen = fx.published.length;
    const mismatchRes = await mgr.submitPublicComment({
      expectedTarget: { rpid: '999' },
      waitForConfirmation: async () => ({ confirmed: true }),
    });
    assert.equal(mismatchRes.clickedNativeAction, false);
    assert.equal(mismatchRes.siteConfirmedPublish, 'blocked');
    assert.equal(mismatchRes.callbackCount, 0);
    assert.equal(mismatchRes.reason, 'target-mismatch-rpid');
    assert.equal(fx.published.length, beforePubLen);

    // 4. Post-cancel top-level publish (zero wrong recipient floor)
    assert.equal(mgr.cancelReplyTarget().confirmed, true);
    const postCancelRes = await mgr.submitPublicComment({
      expectedTarget: null,
      waitForConfirmation: async () => ({ status: 'confirmed' }),
    });
    assert.equal(postCancelRes.isTopLevel, true);
    assert.equal(postCancelRes.targetRpid, '');
    assert.equal(postCancelRes.siteConfirmedPublish, 'confirmed');
    assert.equal(fx.published[2].box, 'top');
    assert.equal(fx.published[2].rpid, '');

    // 5. Host rejection NEVER reports 'confirmed'
    const rejRes = await mgr.submitPublicComment({
      waitForConfirmation: async () => ({ status: 'rejected', reason: 'banned-keyword' }),
    });
    assert.equal(rejRes.enteredEditor, true);
    assert.equal(rejRes.clickedNativeAction, true);
    assert.equal(rejRes.siteConfirmedPublish, 'rejected');
    assert.equal(rejRes.reason, 'banned-keyword');

    // 6. Host failure & confirmation timeout NEVER report 'confirmed'
    const failRes = await mgr.submitPublicComment({
      waitForConfirmation: async () => {
        throw new Error('server-500');
      },
    });
    assert.equal(failRes.siteConfirmedPublish, 'failed');
    assert.equal(failRes.reason, 'server-500');

    const timeoutRes = await mgr.submitPublicComment({
      waitForConfirmation: () => new Promise(() => {}),
      timeoutMs: 30,
    });
    assert.equal(timeoutRes.siteConfirmedPublish, 'failed');
    assert.equal(timeoutRes.timedOut, true);
    assert.equal(timeoutRes.reason, 'confirmation-timeout');

    // 7. No confirmation callback & no host confirmation marker -> honest 'pending' (NEVER 'confirmed')
    const pendingRes = await mgr.submitPublicComment();
    assert.equal(pendingRes.enteredEditor, true);
    assert.equal(pendingRes.clickedNativeAction, true);
    assert.equal(pendingRes.siteConfirmedPublish, 'pending');

    // 8. Explicit retry after failure/rejection succeeds cleanly
    const retryRes = await mgr.submitPublicComment({
      waitForConfirmation: async () => ({ status: 'confirmed' }),
    });
    assert.equal(retryRes.siteConfirmedPublish, 'confirmed');
    assert.equal(retryRes.callbackCount, 1);

    // 9. Stale video token or wrong videoId -> blocked with 0 clicks
    const tokens = mgr.getTokens();
    const pubBeforeStale = fx.published.length;
    const staleTokenRes = await mgr.submitPublicComment({
      expectedVideoToken: tokens.videoToken - 1,
    });
    assert.equal(staleTokenRes.clickedNativeAction, false);
    assert.equal(staleTokenRes.siteConfirmedPublish, 'blocked');
    assert.equal(staleTokenRes.callbackCount, 0);
    assert.equal(staleTokenRes.reason, 'stale-video-token');
    assert.equal(fx.published.length, pubBeforeStale);

    ctrl.release();
  });

  it('refuses delegation with 0 native clicks when editor reports data-dingbili-send-blocked="1"', async () => {
    const { doc, win } = createMiniDomEnv();
    // Host refuses native cancel -> editorController blocks send
    const fx = createInteractiveCommentsHost(doc, { confirmCancel: false });
    fx.addThread({ rpid: '301', userName: '不可取消楼主', content: '测试不可确认取消' });

    const ctrl = createNativeCommentEditorController({ doc, win, deepAll: defaultDeepQueryAll });
    ctrl.mount(fx.panel, { key: '/video/BV1blk0000001/' });

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll, editorController: ctrl });
    mgr.setActiveVideo('BV1blk0000001');
    const scanned = mgr.scanComments();

    assert.equal(mgr.selectReplyTarget({ commentKey: scanned.roots[0].commentKey }).ok, true);
    const cancelRes = mgr.cancelReplyTarget();
    assert.equal(cancelRes.confirmed, false);
    assert.equal(cancelRes.sendBlocked, true);
    assert.equal(fx.host.getAttribute('data-dingbili-send-blocked'), '1');

    let customTriggerCalls = 0;
    const blockedRes = await mgr.submitPublicComment({
      triggerSubmit: () => {
        customTriggerCalls += 1;
      },
    });
    assert.equal(blockedRes.enteredEditor, true);
    assert.equal(blockedRes.clickedNativeAction, false);
    assert.equal(blockedRes.siteConfirmedPublish, 'blocked');
    assert.equal(blockedRes.callbackCount, 0);
    assert.equal(blockedRes.reason, 'editor-send-blocked');
    assert.equal(customTriggerCalls, 0);
    assert.equal(fx.published.length, 0);

    ctrl.release();
  });

  it('enforces single in-flight publish guard and aborts stale confirmation on video switch', async () => {
    const { doc, win } = createMiniDomEnv();
    const fx = createInteractiveCommentsHost(doc, { confirmCancel: true });
    const ctrl = createNativeCommentEditorController({ doc, win, deepAll: defaultDeepQueryAll });
    ctrl.mount(fx.panel, { key: '/video/BV1pubFl0001/' });

    const mgr = createCommentsManager({ doc, win, deepQueryAll: defaultDeepQueryAll, editorController: ctrl });
    mgr.setActiveVideo('BV1pubFl0001');

    let resolveConfirm = null;
    const p1 = mgr.submitPublicComment({
      waitForConfirmation: () =>
        new Promise((resolve) => {
          resolveConfirm = resolve;
        }),
      timeoutMs: 2000,
    });

    // Second concurrent publish while first is awaiting confirmation is blocked with 0 clicks
    const r2 = await mgr.submitPublicComment({
      waitForConfirmation: async () => ({ status: 'confirmed' }),
    });
    assert.equal(r2.clickedNativeAction, false);
    assert.equal(r2.siteConfirmedPublish, 'blocked');
    assert.equal(r2.reason, 'publish-in-flight');
    assert.equal(r2.callbackCount, 0);
    assert.equal(fx.published.length, 1);

    // Switching videos during confirmation aborts cleanly without hanging and unlocks new video
    mgr.setActiveVideo('BV1pubFl0002');
    const r1 = await p1;
    resolveConfirm({ status: 'confirmed' });
    assert.equal(r1.stale, true);
    assert.equal(r1.siteConfirmedPublish, 'failed');
    assert.equal(mgr.getState().publishInFlight, false);

    // Video B can now publish cleanly
    const rB = await mgr.submitPublicComment({
      waitForConfirmation: async () => ({ status: 'confirmed' }),
    });
    assert.equal(rB.siteConfirmedPublish, 'confirmed');
    assert.equal(rB.callbackCount, 1);

    ctrl.release();
  });
});
