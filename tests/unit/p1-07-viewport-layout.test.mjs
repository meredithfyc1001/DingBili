import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDocumentOwnership, createSessionScope } from '../../src/core/ownership.js';
import {
  NARROW_BREAKPOINT_PX,
  createViewportLayoutController,
  isNarrowViewportWidth,
  resolveDecorativeAction,
} from '../../src/core/viewport-layout.js';

function createFakeEnvironment({ initialWidth = 1440 } = {}) {
  const listeners = new Map();
  let width = initialWidth;

  const rootClasses = new Set();
  const rootAttrs = new Map();
  const styleProps = new Map();

  const html = {
    classList: {
      add(c) {
        rootClasses.add(c);
      },
      remove(c) {
        rootClasses.delete(c);
      },
      toggle(c, force) {
        const next = force === undefined ? !rootClasses.has(c) : Boolean(force);
        if (next) rootClasses.add(c);
        else rootClasses.delete(c);
        return next;
      },
      contains(c) {
        return rootClasses.has(c);
      },
    },
    hasAttribute: (k) => rootAttrs.has(k),
    getAttribute: (k) => (rootAttrs.has(k) ? rootAttrs.get(k) : null),
    setAttribute: (k, v) => rootAttrs.set(k, String(v)),
    removeAttribute: (k) => rootAttrs.delete(k),
    style: {
      getPropertyValue: (p) => styleProps.get(p)?.val || '',
      getPropertyPriority: (p) => styleProps.get(p)?.prio || '',
      setProperty: (p, v, prio = '') => styleProps.set(p, { val: String(v), prio }),
      removeProperty: (p) => styleProps.delete(p),
    },
  };

  const doc = {
    title: '原生页面',
    documentElement: html,
    body: { tagName: 'BODY' },
    head: { querySelectorAll: () => [], appendChild: () => {} },
    activeElement: null,
  };

  const win = {
    get innerWidth() {
      return width;
    },
    setWidth(nextW) {
      width = nextW;
      for (const fn of [...(listeners.get('resize') || [])]) {
        fn({ type: 'resize' });
      }
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };

  return { win, doc, rootClasses };
}

describe('P1-07 viewport-layout core module', () => {
  it('evaluates 1000px breakpoint boundaries accurately', () => {
    assert.equal(NARROW_BREAKPOINT_PX, 1000);
    assert.equal(isNarrowViewportWidth(1001), false);
    assert.equal(isNarrowViewportWidth(1000), true);
    assert.equal(isNarrowViewportWidth(999), true);
    assert.equal(isNarrowViewportWidth(900), true);
    assert.equal(isNarrowViewportWidth(0), false);
    assert.equal(isNarrowViewportWidth(-100), false);
    assert.equal(isNarrowViewportWidth(Number.NaN), false);
  });

  it('starts on conversation list for explore at 1440px and 900px, and auto-opens for status/search', () => {
    for (const width of [1440, 900]) {
      const { win, doc, rootClasses } = createFakeEnvironment({ initialWidth: width });
      const ownership = createDocumentOwnership(doc);
      const scope = createSessionScope(win);
      const ctrl = createViewportLayoutController({
        win,
        doc,
        ownership,
        getRouteKind: () => 'explore',
        getRouteKey: () => '/',
        getActiveConversationKey: () => 'explore',
      });

      const state = ctrl.attach(scope);
      assert.equal(state.topicOpen, false);
      assert.equal(state.isNarrow, width <= 1000);
      assert.equal(rootClasses.has('im-topic-open'), false);
      scope.dispose();
      ownership.restoreAll();
    }

    for (const kind of ['status', 'search', 'channel']) {
      const { win, doc, rootClasses } = createFakeEnvironment({ initialWidth: 900 });
      const ownership = createDocumentOwnership(doc);
      const scope = createSessionScope(win);
      const ctrl = createViewportLayoutController({
        win,
        doc,
        ownership,
        getRouteKind: () => kind,
        getRouteKey: () => (kind === 'status' ? '/video/BV1test' : kind === 'channel' ? '/c/music/' : '/all?keyword=test'),
        getActiveConversationKey: () => (kind === 'status' ? 'video:BV1test' : kind === 'channel' ? 'channel:music' : 'search'),
      });

      const state = ctrl.attach(scope);
      assert.equal(state.topicOpen, true);
      assert.equal(state.isNarrow, true);
      assert.equal(rootClasses.has('im-topic-open'), true);
      scope.dispose();
      ownership.restoreAll();
    }
  });

  it('preserves active conversation across 1001px -> 1000px -> 999px -> 1001px resizes without cross-talk', () => {
    const { win, doc, rootClasses } = createFakeEnvironment({ initialWidth: 1001 });
    const ownership = createDocumentOwnership(doc);
    const scope = createSessionScope(win);
    const ctrl = createViewportLayoutController({
      win,
      doc,
      ownership,
      getRouteKind: () => 'explore',
      getRouteKey: () => '/',
      getActiveConversationKey: () => 'explore',
    });

    ctrl.attach(scope);
    assert.equal(ctrl.getState().isNarrow, false);
    assert.equal(ctrl.getState().topicOpen, false);

    ctrl.openConversation('fake:2', { triggerId: 'fake:2', kind: 'colleague' });
    assert.equal(ctrl.getState().activeConversationKey, 'fake:2');
    assert.equal(ctrl.getState().topicOpen, true);
    assert.equal(rootClasses.has('im-topic-open'), true);

    win.setWidth(1000);
    assert.equal(ctrl.getState().isNarrow, true);
    assert.equal(ctrl.getState().topicOpen, true);
    assert.equal(ctrl.getState().activeConversationKey, 'fake:2');
    assert.equal(rootClasses.has('im-topic-open'), true);

    win.setWidth(999);
    assert.equal(ctrl.getState().isNarrow, true);
    assert.equal(ctrl.getState().topicOpen, true);
    assert.equal(ctrl.getState().activeConversationKey, 'fake:2');
    assert.equal(rootClasses.has('im-topic-open'), true);

    win.setWidth(1001);
    assert.equal(ctrl.getState().isNarrow, false);
    assert.equal(ctrl.getState().topicOpen, true);
    assert.equal(ctrl.getState().activeConversationKey, 'fake:2');

    // Return to list in narrow mode clears im-topic-open while keeping focus target and conversation key
    win.setWidth(900);
    const ret = ctrl.returnToList();
    assert.equal(ret.focusTargetId, 'fake:2');
    assert.equal(ctrl.getState().topicOpen, false);
    assert.equal(ctrl.getState().activeConversationKey, 'fake:2');
    assert.equal(rootClasses.has('im-topic-open'), false);

    // Unmount cleans all listeners and root classes
    ctrl.detach();
    scope.dispose();
    ownership.restoreAll();
    assert.equal(win.listenerCount('resize'), 0);
    assert.equal(rootClasses.has('im-topic-open'), false);
  });

  it('does not re-open topic on same-route mutation sync after explicit returnToList', () => {
    const { win, doc, rootClasses } = createFakeEnvironment({ initialWidth: 900 });
    const ownership = createDocumentOwnership(doc);
    const ctrl = createViewportLayoutController({
      win,
      doc,
      ownership,
      getRouteKind: () => 'status',
      getRouteKey: () => '/video/BV1abc',
      getActiveConversationKey: () => 'explore',
    });

    ctrl.attach();
    assert.equal(ctrl.getState().topicOpen, true);

    ctrl.returnToList();
    assert.equal(ctrl.getState().topicOpen, false);
    assert.equal(rootClasses.has('im-topic-open'), false);

    // Same routeKey re-sync must not override explicit return-to-list
    ctrl.syncRoute('status', 'explore', '/video/BV1abc');
    assert.equal(ctrl.getState().topicOpen, false);
    assert.equal(rootClasses.has('im-topic-open'), false);

    // Navigating to a genuinely new video route auto-opens
    ctrl.syncRoute('status', 'video:BV1xyz', '/video/BV1xyz');
    assert.equal(ctrl.getState().topicOpen, true);
    assert.equal(ctrl.getState().activeConversationKey, 'video:BV1xyz');
    assert.equal(rootClasses.has('im-topic-open'), true);
  });

  it('resolves decorative controls honestly as non-success no-ops', () => {
    const titleCast = resolveDecorativeAction({ key: 'cast', label: '投屏', category: 'titlebar' });
    assert.equal(titleCast.isDecorative, true);
    assert.equal(titleCast.status, 'decorative-noop');
    assert.match(titleCast.notice, /装饰/);
    assert.match(titleCast.notice, /未接入真实企业 IM 服务/);

    const railMore = resolveDecorativeAction({ key: 'more', label: '更多', category: 'rail' });
    assert.equal(railMore.isDecorative, true);
    assert.equal(railMore.status, 'decorative-noop');
    assert.match(railMore.notice, /更多/);
  });
});
