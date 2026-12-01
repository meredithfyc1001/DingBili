import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  findNativeLoginTrigger,
  findNativeProfileLink,
  openNativeAccountEntry,
  readNativeAccountState,
} from '../../src/sites/bilibili/account-entry.js';
import {
  createNativeCommentEditorController,
  HOST_REPLY_ATTRS,
  inspectNativeReplyState,
  THREAD_REPLY_ATTRS,
} from '../../src/sites/bilibili/comment-editor.js';
import { createPlayerBorrowManager } from '../../src/sites/bilibili/player-borrow.js';

function createMiniDomEnv(href = 'https://www.bilibili.com/video/BV1ab1234567/?p=1&t=23') {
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
        if (tokens[0].includes('>') || tokens[0].includes(':')) {
          return false;
        }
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
      get firstElementChild() {
        return this.children[0] || null;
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
        _props: new Map(),
        cssText: '',
        setProperty(k, v) {
          this._props.set(k, String(v));
        },
        getPropertyValue(k) {
          return this._props.get(k) || '';
        },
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
        toggle(c, force) {
          if (force === undefined) {
            if (classes.has(c)) classes.delete(c);
            else classes.add(c);
          } else if (force) {
            classes.add(c);
          } else {
            classes.delete(c);
          }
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
        // Minimal structural parser supporting <tag class="..." ...>...</tag> chunks for dock creation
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
        for (const n of nodes) this.appendChild(n);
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
  };
  return { doc, win };
}

function deepAllMini(sel, root) {
  const out = [];
  if (!root) return out;
  for (const el of root.querySelectorAll(sel)) out.push(el);
  for (const el of root.querySelectorAll('*')) {
    if (el.shadowRoot) out.push(...deepAllMini(sel, el.shadowRoot));
  }
  return out;
}

describe('P1-05 Player Borrow Manager', () => {
  it('borrows exclusively via Comment anchor, prevents dual playback, and handles parent replacement', () => {
    const { doc, win } = createMiniDomEnv();
    const origin = doc.createElement('section');
    origin.id = 'player-origin';
    const player = doc.createElement('div');
    player.id = 'bilibili-player';
    player.style.cssText = 'height:188px';
    const video = doc.createElement('video');
    video.paused = true;
    video.play = () => {
      video.paused = false;
      return Promise.resolve();
    };
    video.pause = () => {
      video.paused = true;
    };
    player.appendChild(video);
    const sibling = doc.createElement('div');
    sibling.id = 'player-sibling';
    origin.appendChild(player);
    origin.appendChild(sibling);
    doc.body.appendChild(origin);

    const otherVideo = doc.createElement('video');
    otherVideo.paused = false;
    otherVideo.pause = () => {
      otherVideo.paused = true;
    };
    doc.body.appendChild(otherVideo);

    const slot = doc.createElement('div');
    doc.body.appendChild(slot);

    const mgr = createPlayerBorrowManager({ doc, win });
    const res1 = mgr.borrow(slot, { targetUrl: win.location.href, contentId: 'BV1ab1234567' });
    assert.equal(res1.ok, true);
    assert.equal(res1.sameIdentity, true);
    assert.equal(res1.host, player);
    assert.equal(player.parentNode, slot);
    assert.equal(video.paused, false);
    assert.equal(otherVideo.paused, true);
    assert.equal(mgr.getState().playingVideoCount, 1);

    // Re-borrow in same slot -> idempotent
    const res2 = mgr.borrow(slot, { targetUrl: win.location.href, contentId: 'BV1ab1234567' });
    assert.equal(res2.reused, true);
    assert.equal(mgr.getState().borrowCount, 1);

    // Release restores exact parent & sibling order and original style
    const rel = mgr.release({ pauseMedia: true });
    assert.equal(rel.restoredToOrigin, true);
    assert.equal(player.parentNode, origin);
    assert.equal(player.nextSibling, sibling);
    assert.equal(player.getAttribute('style'), 'height:188px');
    assert.equal(video.paused, true);

    // Parent replaced by site while borrowed -> discards stale host without reviving detached origin
    mgr.borrow(slot, { targetUrl: win.location.href, contentId: 'BV1ab1234567' });
    const v2Origin = doc.createElement('section');
    v2Origin.id = 'player-origin-v2';
    const v2Player = doc.createElement('div');
    v2Player.id = 'bilibili-player';
    v2Origin.appendChild(v2Player);
    origin.replaceWith(v2Origin);

    const relReplaced = mgr.release({ pauseMedia: true });
    assert.equal(relReplaced.parentReplaced, true);
    assert.equal(player.isConnected, false);
    assert.equal(origin.isConnected, false);
    assert.equal(v2Player.parentNode, v2Origin);
  });
});

describe('P1-05 Zero-Credential Account Entry (KF-09)', () => {
  it('routes signed-in to space.bilibili.com, triggers native login when anonymous, or falls back safely', () => {
    // Signed in
    const signed = createMiniDomEnv('https://www.bilibili.com/');
    const wrap = signed.doc.createElement('a');
    wrap.className = 'header-avatar-wrap';
    wrap.href = 'https://space.bilibili.com/987654';
    const nick = signed.doc.createElement('span');
    nick.className = 'nickname';
    nick.textContent = '测试账号昵称';
    wrap.appendChild(nick);
    signed.doc.body.appendChild(wrap);

    assert.equal(findNativeProfileLink(signed.doc).href, 'https://space.bilibili.com/987654');
    const sState = readNativeAccountState(signed.doc);
    assert.equal(sState.signedIn, true);
    assert.equal(sState.displayName, '测试账号昵称');
    const navCalls = [];
    const out1 = openNativeAccountEntry({ doc: signed.doc, navigate: (u) => navCalls.push(u) > 0 });
    assert.equal(out1.action, 'navigate-profile');
    assert.deepEqual(navCalls, ['https://space.bilibili.com/987654']);

    // Reject off-domain profile link
    wrap.href = 'https://evil.example/space.bilibili.com/987654';
    assert.equal(findNativeProfileLink(signed.doc), null);

    // Anonymous with native login button
    const anonLogin = createMiniDomEnv('https://www.bilibili.com/');
    const loginBtn = anonLogin.doc.createElement('button');
    loginBtn.className = 'login-btn';
    let loginClicks = 0;
    loginBtn.addEventListener('click', () => {
      loginClicks += 1;
    });
    anonLogin.doc.body.appendChild(loginBtn);
    assert.ok(findNativeLoginTrigger(anonLogin.doc));
    const out2 = openNativeAccountEntry({ doc: anonLogin.doc });
    assert.equal(out2.action, 'trigger-native-login');
    assert.equal(loginClicks, 1);

    // Anonymous without login trigger -> fallback to native mode
    const anonEmpty = createMiniDomEnv('https://www.bilibili.com/');
    let nativeCalled = 0;
    const out3 = openNativeAccountEntry({
      doc: anonEmpty.doc,
      onNativeMode: () => {
        nativeCalled += 1;
      },
    });
    assert.equal(out3.action, 'fallback-native-mode');
    assert.equal(nativeCalled, 1);
  });
});

describe('P1-05 Native Comment Editor Controller (KF-08)', () => {
  function setupDualBoxHost(doc) {
    const origin = doc.createElement('section');
    origin.id = 'comment-origin';
    const host = doc.createElement('bili-comments');
    const sibling = doc.createElement('div');
    sibling.id = 'comment-sibling';
    origin.appendChild(host);
    origin.appendChild(sibling);
    doc.body.appendChild(origin);

    const sr = host.attachShadow();
    const header = doc.createElement('bili-comments-header-renderer');
    const headerSr = header.attachShadow();
    const topBox = doc.createElement('bili-comment-box');
    const topBoxSr = topBox.attachShadow();
    const topFooter = doc.createElement('div');
    topFooter.id = 'footer';
    const topPubWrap = doc.createElement('div');
    topPubWrap.id = 'pub';
    const topPubBtn = doc.createElement('button');
    topPubWrap.appendChild(topPubBtn);
    topFooter.appendChild(topPubWrap);
    const topTa = doc.createElement('textarea');
    topBoxSr.append(topTa, topFooter);
    headerSr.appendChild(topBox);
    sr.appendChild(header);

    const published = [];
    topPubBtn.addEventListener('click', () => {
      published.push({ box: 'top', rpid: host.getAttribute('data-reply-rpid') || '', text: topTa.value });
    });

    const threads = [];
    let cancelClicks = 0;
    for (const [rpid, name] of [
      ['101', '用户甲'],
      ['102', '用户乙'],
    ]) {
      const th = doc.createElement('bili-comment-thread-renderer');
      const thSr = th.attachShadow();
      const replyContainer = doc.createElement('div');
      replyContainer.id = 'reply-container';
      const replyBtn = doc.createElement('button');
      replyBtn.textContent = '回复';
      replyBtn.addEventListener('click', () => {
        for (const other of sr.querySelectorAll('bili-comment-thread-renderer')) {
          if (other !== th) {
            other.shadowRoot.querySelector('#reply-container').innerHTML = '';
            other.shadowRoot.querySelector('button')?.removeAttribute('aria-pressed');
          }
        }
        const inlineBox = doc.createElement('bili-comment-box');
        inlineBox.setAttribute('data-reply-rpid', rpid);
        inlineBox.setAttribute('data-reply-target', name);
        const inlineSr = inlineBox.attachShadow();
        const cancelBtn = doc.createElement('button');
        cancelBtn.className = 'cancel-reply';
        cancelBtn.textContent = '取消回复';
        cancelBtn.addEventListener('click', () => {
          cancelClicks += 1;
          inlineBox.remove();
          replyBtn.removeAttribute('aria-pressed');
          host.removeAttribute('data-reply-rpid');
        });
        inlineSr.appendChild(cancelBtn);
        replyContainer.innerHTML = '';
        replyContainer.appendChild(inlineBox);
        replyBtn.setAttribute('aria-pressed', 'true');
        host.setAttribute('data-reply-rpid', rpid);
      });
      thSr.append(replyBtn, replyContainer);
      sr.appendChild(th);
      threads.push({ th, replyBtn, rpid, name });
    }

    const panel = doc.createElement('div');
    panel.className = 'im-chat-panel';
    doc.body.appendChild(panel);
    return {
      origin,
      host,
      sibling,
      panel,
      topTa,
      topPubBtn,
      threads,
      published,
      getCancelClicks: () => cancelClicks,
    };
  }

  it('confirms A -> B -> cancel -> cancel with 0 residual markers and preserves top-level publish', () => {
    const { doc, win } = createMiniDomEnv();
    const fx = setupDualBoxHost(doc);
    fx.topTa.value = '保留顶层草稿';

    const ctrl = createNativeCommentEditorController({ doc, win, deepAll: deepAllMini });
    const m = ctrl.mount(fx.panel, { key: '/video/BV1ab1234567/' });
    assert.equal(m.mounted, true);

    const events = [];
    const unsub = ctrl.subscribeTargetChange((ev) => events.push(ev.eventType));

    // Enter A
    const enterA = ctrl.enterReplyTarget({
      commentId: 'c1',
      rpid: '101',
      name: '用户甲',
      threadContainer: fx.threads[0].th,
      replyButton: fx.threads[0].replyBtn,
    });
    assert.equal(enterA.delegatedCount, 1);
    assert.equal(enterA.nativeState.targetRpid, '101');
    assert.equal(ctrl.confirmReplyTarget().matches, true);

    // Switch A -> B
    ctrl.enterReplyTarget({
      commentId: 'c2',
      rpid: '102',
      name: '用户乙',
      threadContainer: fx.threads[1].th,
      replyButton: fx.threads[1].replyBtn,
    });
    assert.equal(fx.threads[0].th.shadowRoot.querySelectorAll('bili-comment-box').length, 0);
    assert.equal(ctrl.getState().nativeState.targetRpid, '102');

    // First cancel confirms synchronously
    const cancel1 = ctrl.cancelReply();
    assert.equal(cancel1.confirmed, true);
    assert.equal(cancel1.delegatedCount, 1);
    assert.equal(cancel1.sendBlocked, false);
    assert.equal(fx.getCancelClicks(), 1);
    assert.equal(inspectNativeReplyState(fx.host, { deepAll: deepAllMini }).hasActiveTarget, false);

    // Second cancel is idempotent (0 delegations)
    const cancel2 = ctrl.cancelReply();
    assert.equal(cancel2.alreadyClear, true);
    assert.equal(cancel2.delegatedCount, 0);
    assert.equal(fx.getCancelClicks(), 1);

    // Markers & listeners cleared, draft intact
    for (const a of HOST_REPLY_ATTRS) assert.equal(fx.host.getAttribute(a), null);
    for (const th of fx.threads) {
      for (const a of THREAD_REPLY_ATTRS) assert.equal(th.th.getAttribute(a), null);
    }
    assert.equal(ctrl.getState().targetListenerCount, 0);
    assert.equal(fx.topTa.value, '保留顶层草稿');

    // Top-level publish works cleanly
    fx.topPubBtn.click();
    assert.deepEqual(fx.published, [{ box: 'top', rpid: '', text: '保留顶层草稿' }]);

    unsub();
    assert.equal(ctrl.getState().targetChangeSubscriberCount, 0);

    // Release restores exact DOM placement and strips injected styles/tools/listeners
    const rel = ctrl.release();
    assert.equal(rel.restoredToOrigin, true);
    assert.equal(fx.host.parentNode, fx.origin);
    assert.equal(fx.host.nextSibling, fx.sibling);
    assert.equal(deepAllMini('.bilishu-editor-tool', fx.host.shadowRoot).length, 0);
    assert.equal(deepAllMini('style[data-bilishu-editor]', fx.host.shadowRoot).length, 0);
    assert.equal(ctrl.getState().editorListenerCount, 0);
    assert.deepEqual(events.slice(0, 3), ['enter-reply', 'enter-reply', 'cancel-confirmed']);
  });

  it('blocks skin publish when cancel cannot be confirmed by host until released', () => {
    const { doc, win } = createMiniDomEnv();
    const origin = doc.createElement('section');
    const host = doc.createElement('bili-comments');
    const sr = host.attachShadow();
    const box = doc.createElement('bili-comment-box');
    const boxSr = box.attachShadow();
    const pubBtn = doc.createElement('button');
    const pubWrap = doc.createElement('div');
    pubWrap.id = 'pub';
    pubWrap.appendChild(pubBtn);
    boxSr.appendChild(pubWrap);
    sr.appendChild(box);
    const replyBtn = doc.createElement('button');
    replyBtn.textContent = '回复';
    const th = doc.createElement('bili-comment-thread-renderer');
    sr.appendChild(th);
    th.attachShadow().appendChild(replyBtn);
    origin.appendChild(host);
    doc.body.appendChild(origin);

    const panel = doc.createElement('div');
    doc.body.appendChild(panel);

    let pubCount = 0;
    pubBtn.addEventListener('click', () => {
      pubCount += 1;
    });

    const ctrl = createNativeCommentEditorController({ doc, win, deepAll: deepAllMini });
    ctrl.mount(panel, { key: '/video/BV1ab1234567/' });
    ctrl.enterReplyTarget({ commentId: 'c1', name: '样本', threadContainer: th, replyButton: replyBtn });

    const cancelRes = ctrl.cancelReply();
    assert.equal(cancelRes.confirmed, false);
    assert.equal(cancelRes.sendBlocked, true);
    assert.equal(host.getAttribute('data-dingbili-send-blocked'), '1');

    // Publish inside skin must be blocked
    pubBtn.click();
    assert.equal(pubCount, 0);

    // Release to native unblocks native editor
    ctrl.release();
    assert.equal(host.getAttribute('data-dingbili-send-blocked'), null);
    pubBtn.click();
    assert.equal(pubCount, 1);
  });
});
