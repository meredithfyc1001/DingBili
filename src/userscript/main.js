import { startBaselineRuntime } from '../baseline/legacy-runtime.js';
import { createPreferenceStore } from '../core/preferences.js';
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

  const preferences = createPreferenceStore({
    storage: safeLocalStorage(win),
    origin,
    defaultSkin: DEFAULT_THEME_ID,
  });

  startBaselineRuntime({ registry, siteAdapter, preferences });
}

bootstrapDingBili();
