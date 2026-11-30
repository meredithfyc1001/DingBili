import { startBaselineRuntime } from '../baseline/legacy-runtime.js';
import {
  createPreferenceStore,
  parseSourceSkinFromHash,
  stripSourceSkinFromHash,
} from '../core/preferences.js';
import { createAdapterRegistry } from '../core/registry.js';
import { createBilibiliSiteAdapter } from '../sites/bilibili/adapter.js';
import { DEFAULT_THEME_ID, registerDefaultThemes } from '../themes/index.js';

function safeLocalStorage(win) {
  try {
    return win?.localStorage || null;
  } catch {
    return null;
  }
}

function bootstrapDingBili() {
  const win = typeof window !== 'undefined' ? window : globalThis;
  const doc = typeof document !== 'undefined' ? document : null;
  if (win.top !== win.self) return;

  const registry = createAdapterRegistry({ defaultThemeId: DEFAULT_THEME_ID });
  registerDefaultThemes(registry);
  registry.registerSite(createBilibiliSiteAdapter({ win, doc }));

  const siteAdapter = registry.matchSite(win.location);
  if (!siteAdapter) return;

  let origin = '';
  try {
    origin = win.location?.origin || '';
  } catch {
    origin = '';
  }

  const rawHash = win.location?.hash || '';
  const sourceSkin = parseSourceSkinFromHash(rawHash);

  const preferences = createPreferenceStore({
    storage: safeLocalStorage(win),
    origin,
    sourceSkin,
    defaultSkin: DEFAULT_THEME_ID,
  });

  const prefSnap = preferences.getSnapshot();
  if (sourceSkin) {
    if (!prefSnap.skinExplicit && prefSnap.skinSource === 'source') {
      preferences.persistInheritedSkin(sourceSkin);
    }
    if (preferences.isStorageAvailable() || prefSnap.skinExplicit || prefSnap.viewModeExplicit) {
      try {
        const cleanedHash = stripSourceSkinFromHash(rawHash);
        const nextUrl = (win.location?.pathname || '/') + (win.location?.search || '') + cleanedHash;
        win.history?.replaceState?.(win.history.state ?? null, '', nextUrl);
      } catch {
        // Ignore history restriction on restricted documents
      }
    }
  }

  startBaselineRuntime({ registry, siteAdapter, preferences });
}

bootstrapDingBili();
