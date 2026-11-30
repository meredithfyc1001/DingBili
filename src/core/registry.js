import { validateSiteAdapter, validateThemeAdapter } from './contracts.js';

/**
 * Registry decouples bootstrap selection from concrete site and theme implementations.
 */
export function createAdapterRegistry({ defaultThemeId = 'dingtalk' } = {}) {
  const sites = new Map();
  const themes = new Map();

  function registerSite(adapter) {
    validateSiteAdapter(adapter);
    sites.set(adapter.id, adapter);
    return adapter;
  }

  function registerTheme(theme) {
    validateThemeAdapter(theme);
    themes.set(theme.id, theme);
    return theme;
  }

  function matchSite(urlOrLocation) {
    for (const adapter of sites.values()) {
      try {
        if (adapter.match(urlOrLocation)) return adapter;
      } catch {
        // Ignore matcher failure on unrelated adapters
      }
    }
    return null;
  }

  function getSite(id) {
    return sites.get(id) || null;
  }

  function listSites() {
    return [...sites.values()];
  }

  function getTheme(id) {
    if (id && themes.has(id)) return themes.get(id);
    if (themes.has(defaultThemeId)) return themes.get(defaultThemeId);
    return themes.values().next().value || null;
  }

  function hasTheme(id) {
    return themes.has(id);
  }

  function listThemes() {
    return [...themes.values()];
  }

  return {
    registerSite,
    registerTheme,
    matchSite,
    getSite,
    listSites,
    getTheme,
    hasTheme,
    listThemes,
    getDefaultThemeId: () => defaultThemeId,
  };
}
