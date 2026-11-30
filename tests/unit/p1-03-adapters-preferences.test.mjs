import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  createActionResult,
  normalizeSiteCapabilities,
  validateSiteAdapter,
  validateThemeAdapter,
} from '../../src/core/contracts.js';
import {
  createPreferenceStore,
  DEFAULT_SKIN_ID,
  LEGACY_KEYS,
  PREFERENCES_KEY,
  resolveAppearanceSelection,
} from '../../src/core/preferences.js';
import { createAdapterRegistry } from '../../src/core/registry.js';
import { createShellController } from '../../src/core/shell-controller.js';
import { createBilibiliSiteAdapter } from '../../src/sites/bilibili/adapter.js';
import { DEFAULT_THEME_ID, registerDefaultThemes, THEME_ORDER, THEMES } from '../../src/themes/index.js';
import { createMemoryFakeSiteAdapter } from '../helpers/fake-site-adapter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

function walkJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJsFiles(full));
    else if (/\.(js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function createMemoryStorage(initial = {}, { throwOnRead = false, throwOnWrite = false } = {}) {
  const map = new Map(Object.entries(initial));
  const writes = [];
  const deletes = [];
  return {
    getItem(k) {
      if (throwOnRead) throw new Error('SecurityError: storage denied');
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      if (throwOnWrite) throw new Error('QuotaExceededError');
      writes.push([k, String(v)]);
      map.set(k, String(v));
    },
    removeItem(k) {
      deletes.push(k);
      map.delete(k);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
    writes,
    deletes,
  };
}

function createMiniDom() {
  function makeNode(tag) {
    const children = [];
    const attrs = new Map();
    const listeners = new Map();
    const classes = new Set();
    let _html = '';
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      parentNode: null,
      children,
      dataset: {},
      style: {
        _map: new Map(),
        setProperty(k, v) {
          this._map.set(k, String(v));
        },
        getPropertyValue(k) {
          return this._map.get(k) || '';
        },
        getPropertyPriority() {
          return '';
        },
        removeProperty(k) {
          this._map.delete(k);
        },
      },
      classList: {
        add(c) {
          classes.add(c);
        },
        remove(c) {
          classes.delete(c);
        },
        toggle(c, force) {
          if (force) classes.add(c);
          else classes.delete(c);
        },
        contains(c) {
          return classes.has(c);
        },
      },
      get isConnected() {
        return Boolean(this.parentNode || this === doc.documentElement || this === doc.head || this === doc.body);
      },
      set className(v) {
        classes.clear();
        String(v || '')
          .split(/\s+/)
          .filter(Boolean)
          .forEach((c) => classes.add(c));
      },
      get className() {
        return [...classes].join(' ');
      },
      set innerHTML(v) {
        _html = String(v || '');
      },
      get innerHTML() {
        return _html;
      },
      set textContent(v) {
        _html = String(v || '');
      },
      get textContent() {
        return _html;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      hasAttribute(k) {
        return attrs.has(k);
      },
      removeAttribute(k) {
        attrs.delete(k);
      },
      appendChild(child) {
        child.parentNode = el;
        children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        child.parentNode = el;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx === -1) children.push(child);
        else children.splice(idx, 0, child);
        return child;
      },
      remove() {
        if (!el.parentNode) return;
        const idx = el.parentNode.children.indexOf(el);
        if (idx !== -1) el.parentNode.children.splice(idx, 1);
        el.parentNode = null;
      },
      contains(other) {
        if (other === el) return true;
        return children.some((c) => c === other || c.contains?.(other));
      },
      addEventListener(t, fn) {
        listeners.set(t, [...(listeners.get(t) || []), fn]);
      },
      removeEventListener(t, fn) {
        listeners.set(t, (listeners.get(t) || []).filter((f) => f !== fn));
      },
      querySelector(sel) {
        if (sel === '.im-video-slot' && _html.includes('im-video-slot')) {
          const slot = makeNode('div');
          slot.className = 'im-video-slot';
          el.appendChild(slot);
          return slot;
        }
        if (sel === '.im-editor-slot' && _html.includes('im-editor-slot')) {
          const slot = makeNode('div');
          slot.className = 'im-editor-slot';
          el.appendChild(slot);
          return slot;
        }
        return null;
      },
      querySelectorAll() {
        return [];
      },
    };
    return el;
  }

  const doc = {
    title: 'Fake Native',
    activeElement: null,
    documentElement: null,
    head: null,
    body: null,
    createElement: makeNode,
    getElementById(id) {
      if (id === 'fake-site-player' || id === 'fake-site-editor') {
        const node = makeNode('div');
        node.id = id;
        doc.body.appendChild(node);
        return node;
      }
      return null;
    },
    querySelectorAll() {
      return [];
    },
  };
  doc.documentElement = makeNode('html');
  doc.head = makeNode('head');
  doc.body = makeNode('body');
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  return doc;
}

describe('P1-03 Site & Theme Adapter Architecture Contracts (A03.1)', () => {
  it('enforces strict dependency direction between themes and sites', () => {
    const themeFiles = walkJsFiles(path.join(rootDir, 'src', 'themes'));
    assert.ok(themeFiles.length >= 6);
    const forbiddenInThemes = [
      /bilibili/i,
      /hdslb/i,
      /bilishu/i,
      /\bbili-comments\b/i,
      /#bilibili-player/i,
      /#viewbox_report/i,
      /#i_cecream/i,
      /bili-video-card/i,
      /geetest/i,
      /history\.(pushState|replaceState)/,
      /\bXMLHttpRequest\b/,
    ];
    for (const file of themeFiles) {
      const src = fs.readFileSync(file, 'utf8');
      for (const rx of forbiddenInThemes) {
        assert.equal(
          rx.test(src),
          false,
          `Theme module ${path.relative(rootDir, file)} must not match ${rx}`,
        );
      }
    }

    const siteFiles = walkJsFiles(path.join(rootDir, 'src', 'sites'));
    assert.ok(siteFiles.length >= 4);
    const forbiddenShellCreationInSites = [
      /<(nav|main|aside|header|div)[^>]*class="[^"]*(im-titlebar|im-rail|im-chat-panel|im-list-panel|xim-skin-menu)/i,
    ];
    for (const file of siteFiles) {
      const src = fs.readFileSync(file, 'utf8');
      for (const rx of forbiddenShellCreationInSites) {
        assert.equal(
          rx.test(src),
          false,
          `Site module ${path.relative(rootDir, file)} must not construct IM shell DOM (${rx})`,
        );
      }
    }
  });

  it('validates adapter contracts and registry lookup with default dingtalk fallback', () => {
    const registry = createAdapterRegistry({ defaultThemeId: DEFAULT_THEME_ID });
    registerDefaultThemes(registry);
    const biliSite = createBilibiliSiteAdapter({ win: { location: new URL('https://www.bilibili.com/') }, doc: null });
    registry.registerSite(biliSite);

    assert.equal(DEFAULT_THEME_ID, 'dingtalk');
    assert.deepEqual(THEME_ORDER, ['dingtalk', 'feishu', 'wecom']);
    for (const id of THEME_ORDER) {
      validateThemeAdapter(THEMES[id]);
    }
    validateSiteAdapter(biliSite);

    assert.equal(registry.matchSite('https://www.bilibili.com/')?.id, 'bilibili');
    assert.equal(registry.matchSite('https://search.bilibili.com/all?keyword=test')?.id, 'bilibili');
    assert.equal(registry.matchSite('https://example.com/'), null);
    assert.equal(registry.getTheme('non-existent')?.id, 'dingtalk');

    const res = createActionResult('unavailable', { reason: 'cap-missing' });
    assert.equal(res.ok, false);
    assert.throws(() => createActionResult('bogus'));
    assert.equal(normalizeSiteCapabilities({ feed: 1 }).like, false);
  });

  it('runs a memory fake site through all 3 themes without Bilibili selectors and keeps local colleague sends isolated', () => {
    const doc = createMiniDom();
    const fakeSite = createMemoryFakeSiteAdapter({ doc });
    const registry = createAdapterRegistry({ defaultThemeId: DEFAULT_THEME_ID });
    registerDefaultThemes(registry);
    registry.registerSite(fakeSite);

    const storage = createMemoryStorage();
    const win = {
      location: new URL('https://fake.local/item/item-101?part=2&t=45'),
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
    };
    const prefs = createPreferenceStore({ storage, origin: 'https://fake.local', defaultSkin: DEFAULT_THEME_ID });
    const controller = createShellController({
      doc,
      win,
      siteAdapter: fakeSite,
      themeRegistry: registry,
      preferences: prefs,
    });

    const renderedSummaries = [];
    for (const themeId of THEME_ORDER) {
      controller.switchTheme(themeId);
      const handle = controller.mount();
      assert.ok(handle);
      const html = handle.getElement().innerHTML;
      assert.ok(html.includes('item-101'), `${themeId} must render fake video id`);
      assert.ok(html.includes('cmt-901'), `${themeId} must render fake comment id`);
      renderedSummaries.push({ themeId, hasPlayerSlot: html.includes('im-video-slot') });

      // Dispatches exactly 1 action to fake site for openItem
      const beforeActions = fakeSite.getActionLog().length;
      controller.dispatchIntent({ type: 'openItem', id: 'item-101', targetUrl: 'https://fake.local/item/item-101?part=2&t=45' });
      assert.equal(fakeSite.getActionLog().length, beforeActions + 1);
      assert.equal(fakeSite.getActionLog().at(-1).id, 'item-101');
    }
    assert.equal(renderedSummaries.length, 3);

    // Local colleague chat triggers ZERO calls to fakeSite.act
    const siteCallsBeforeLocal = fakeSite.getActionLog().length;
    controller.dispatchIntent({ type: 'selectConversation', id: 'fake:0' });
    const localRes = controller.dispatchIntent({ type: 'sendLocalMessage', id: 'fake:0', text: '本地测试消息' });
    assert.equal(localRes.status, 'confirmed');
    assert.equal(fakeSite.getActionLog().length, siteCallsBeforeLocal);
    assert.equal(controller.getState().telemetry.localActionCount, 2);

    // Missing capability produces real unavailable/fallback notice and 0 calls to fakeSite.act
    fakeSite.setCapabilities({ like: false });
    const failRes = controller.dispatchIntent({ type: 'like', id: 'item-101' });
    assert.equal(failRes.status, 'unavailable');
    assert.equal(fakeSite.getActionLog().length, siteCallsBeforeLocal);
    assert.ok(controller.getState().telemetry.fallbackNotice.includes('like'));

    // Exclusive borrow check: borrowing in second slot releases first slot automatically
    const slotA = doc.createElement('div');
    const slotB = doc.createElement('div');
    const borrowA = fakeSite.borrowPlayer(null, slotA);
    assert.equal(borrowA.host.parentNode, slotA);
    const borrowB = fakeSite.borrowPlayer(null, slotB);
    assert.equal(borrowB.host.parentNode, slotB);
    assert.notEqual(slotA.children.includes(borrowB.host), true);
    borrowB.release();

    // Clean unmount restores native document metadata
    controller.unmount();
    assert.equal(doc.title, 'Fake Native');
    assert.equal(doc.documentElement.classList.contains('im-theme'), false);
  });

  it('validates BilibiliSiteAdapter URL routing and target safety', () => {
    const adapter = createBilibiliSiteAdapter({ doc: null });
    assert.equal(adapter.resolveRoute('https://www.bilibili.com/').kind, 'home');
    assert.equal(adapter.resolveRoute('https://www.bilibili.com/c/music/').kind, 'channel');
    assert.equal(adapter.resolveRoute('https://search.bilibili.com/all?keyword=test').kind, 'search');
    assert.equal(adapter.resolveRoute('https://www.bilibili.com/video/BV1ab1234567/?p=2&t=23').kind, 'video');
    assert.equal(adapter.resolveRoute('https://www.bilibili.com/video/BV1ab1234567/?p=2&t=23').contentId, 'BV1ab1234567');
    assert.equal(adapter.resolveRoute('https://www.bilibili.com/bangumi/play/ep123').kind, 'unsupported');
    assert.equal(adapter.resolveNavTarget('home'), 'https://www.bilibili.com/');
    assert.equal(adapter.resolveNavTarget('channel:music'), 'https://www.bilibili.com/c/music/');
    assert.equal(adapter.resolveNavTarget('javascript:alert(1)'), '');
    assert.equal(adapter.resolveNavTarget('https://evil.example/video/BV1ab1234567/'), '');
  });
});

describe('P1-03 Versioned Appearance & Preference Resolution Contract (A03.2)', () => {
  it('resolves empty origins to dingtalk and respects explicit target / legacy / sourceSkin precedence', () => {
    // 1. Empty www -> dingtalk
    const emptyWww = resolveAppearanceSelection({
      storage: createMemoryStorage(),
      origin: 'https://www.bilibili.com',
      sourceSkin: null,
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(emptyWww.skin, 'dingtalk');
    assert.equal(emptyWww.skinExplicit, false);
    assert.equal(emptyWww.skinSource, 'default');
    assert.equal(emptyWww.viewMode, 'im');

    // 2. Empty search without source -> dingtalk
    const emptySearch = resolveAppearanceSelection({
      storage: createMemoryStorage(),
      origin: 'https://search.bilibili.com',
      sourceSkin: null,
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(emptySearch.skin, 'dingtalk');
    assert.equal(emptySearch.skinExplicit, false);
    assert.equal(emptySearch.skinSource, 'default');

    // 3. Empty search with valid sourceSkin ('wecom') -> inherits 'wecom'
    const searchFromSource = resolveAppearanceSelection({
      storage: createMemoryStorage(),
      origin: 'https://search.bilibili.com',
      sourceSkin: 'wecom',
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(searchFromSource.skin, 'wecom');
    assert.equal(searchFromSource.skinExplicit, false);
    assert.equal(searchFromSource.skinSource, 'source');

    // 4. Explicit target 'feishu' overrides valid sourceSkin 'wecom'
    const targetExplicitV1 = resolveAppearanceSelection({
      storage: createMemoryStorage({
        [PREFERENCES_KEY]: JSON.stringify({ version: 1, skin: 'feishu', skinExplicit: true }),
      }),
      origin: 'https://search.bilibili.com',
      sourceSkin: 'wecom',
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(targetExplicitV1.skin, 'feishu');
    assert.equal(targetExplicitV1.skinExplicit, true);
    assert.equal(targetExplicitV1.skinSource, 'v1');

    // 5. Explicit native mode in target overrides sourceSkin IM assumption
    const targetNative = resolveAppearanceSelection({
      storage: createMemoryStorage({
        [PREFERENCES_KEY]: JSON.stringify({ version: 1, viewMode: 'native', viewModeExplicit: true }),
      }),
      origin: 'https://search.bilibili.com',
      sourceSkin: 'wecom',
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(targetNative.viewMode, 'native');
    assert.equal(targetNative.viewModeExplicit, true);
    assert.equal(targetNative.skin, 'wecom');

    // 6. Legacy valid bilishu-im-* values honored without overwriting legacy keys
    const legacyStorage = createMemoryStorage({
      [LEGACY_KEYS.skin]: 'feishu',
      [LEGACY_KEYS.viewMode]: 'native',
      [LEGACY_KEYS.colorTheme]: 'dark',
    });
    const store = createPreferenceStore({
      storage: legacyStorage,
      origin: 'https://www.bilibili.com',
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(store.getSkin(), 'feishu');
    assert.equal(store.getViewMode(), 'native');
    assert.equal(store.getColorTheme(), 'dark');
    assert.equal(store.getSnapshot().migratedFromLegacy, true);

    store.setSkin('wecom');
    store.setViewMode('im');
    const afterDump = legacyStorage.dump();
    assert.equal(afterDump[LEGACY_KEYS.skin], 'feishu');
    assert.equal(afterDump[LEGACY_KEYS.viewMode], 'native');
    assert.equal(legacyStorage.deletes.length, 0);
    assert.ok(legacyStorage.writes.every(([key]) => key === PREFERENCES_KEY));

    // 7. Partial v1 (only chatId saved) still inherits unmigrated legacy skin cleanly
    const partialV1 = resolveAppearanceSelection({
      storage: createMemoryStorage({
        [PREFERENCES_KEY]: JSON.stringify({ version: 1, chatId: 'channel:tech', chatIdExplicit: true }),
        [LEGACY_KEYS.skin]: 'feishu',
      }),
      origin: 'https://www.bilibili.com',
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(partialV1.chatId, 'channel:tech');
    assert.equal(partialV1.skin, 'feishu');
    assert.equal(partialV1.skinSource, 'legacy');

    // 8. Corrupted v1 JSON, invalid values, and throwing storage degrade safely
    const corrupted = resolveAppearanceSelection({
      storage: createMemoryStorage({
        [PREFERENCES_KEY]: '{not-valid-json',
        [LEGACY_KEYS.skin]: 'invalid-skin',
        [LEGACY_KEYS.viewMode]: 'invalid-mode',
      }),
      origin: 'https://www.bilibili.com',
      sourceSkin: 'also-invalid',
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(corrupted.skin, 'dingtalk');
    assert.equal(corrupted.viewMode, 'im');
    assert.ok(corrupted.warnings.includes('corrupted-v1-json'));

    const deniedStorage = createMemoryStorage({}, { throwOnRead: true, throwOnWrite: true });
    const degradedStore = createPreferenceStore({
      storage: deniedStorage,
      origin: 'https://www.bilibili.com',
      defaultSkin: DEFAULT_SKIN_ID,
    });
    assert.equal(degradedStore.isStorageAvailable(), false);
    assert.equal(degradedStore.getSkin(), 'dingtalk');
    assert.equal(degradedStore.setSkin('wecom'), true);
    assert.equal(degradedStore.getSkin(), 'wecom');
  });
});
