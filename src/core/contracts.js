/**
 * Formal SiteAdapter and ThemeAdapter contracts, capability normalization, and action results.
 */

export const ADAPTER_CONTRACT_VERSION = 1;

export const ROUTE_KINDS = Object.freeze(['home', 'channel', 'search', 'video', 'unsupported']);

export const SNAPSHOT_STATUSES = Object.freeze(['loading', 'ready', 'empty', 'unavailable']);

export const ACTION_STATUSES = Object.freeze(['confirmed', 'pending', 'unavailable', 'nativeFallback']);

export const CAPABILITY_KEYS = Object.freeze([
  'feed',
  'channels',
  'search',
  'videoDetail',
  'playerBorrow',
  'comments',
  'commentEditorBorrow',
  'like',
  'bookmark',
  'follow',
  'account',
  'nativeFallback',
]);

export const THEME_INTENT_TYPES = Object.freeze([
  'selectConversation',
  'openItem',
  'search',
  'searchTab',
  'searchPage',
  'refresh',
  'loadMore',
  'like',
  'bookmark',
  'follow',
  'reply',
  'cancelReply',
  'openAccount',
  'switchTheme',
  'switchColorTheme',
  'enterNativeMode',
  'enterImMode',
  'sendLocalMessage',
  'closeDetail',
]);

/**
 * Normalizes partial site capability flags into a frozen boolean map.
 */
export function normalizeSiteCapabilities(caps = {}) {
  const out = {};
  for (const key of CAPABILITY_KEYS) {
    out[key] = Boolean(caps?.[key]);
  }
  return Object.freeze(out);
}

/**
 * Builds a typed action result object returned by SiteAdapter.act() and ShellController.
 */
export function createActionResult(status, { reason = '', targetUrl = '', data = null } = {}) {
  if (!ACTION_STATUSES.includes(status)) {
    throw new TypeError(`Invalid ActionResult status: ${String(status)}`);
  }
  return Object.freeze({
    status,
    ok: status === 'confirmed' || status === 'pending',
    reason: String(reason || ''),
    targetUrl: String(targetUrl || ''),
    data: data ?? null,
  });
}

function assertMethods(obj, methods, label) {
  for (const fn of methods) {
    if (typeof obj?.[fn] !== 'function') {
      throw new TypeError(`${label} missing required method "${fn}"`);
    }
  }
}

/**
 * Validates that an object conforms to the SiteAdapter contract.
 */
export function validateSiteAdapter(adapter) {
  if (!adapter || typeof adapter !== 'object') {
    throw new TypeError('SiteAdapter must be an object');
  }
  if (!adapter.id || typeof adapter.id !== 'string') {
    throw new TypeError('SiteAdapter requires string "id"');
  }
  if (!adapter.displayName || typeof adapter.displayName !== 'string') {
    throw new TypeError(`SiteAdapter "${adapter.id}" requires string "displayName"`);
  }
  assertMethods(
    adapter,
    [
      'match',
      'resolveRoute',
      'resolveNavTarget',
      'getCapabilities',
      'readSnapshot',
      'observe',
      'act',
      'borrowPlayer',
      'borrowEditor',
      'getHostCss',
    ],
    `SiteAdapter "${adapter.id}"`,
  );
  return adapter;
}

/**
 * Validates that an object conforms to the ThemeAdapter contract.
 */
export function validateThemeAdapter(theme) {
  if (!theme || typeof theme !== 'object') {
    throw new TypeError('ThemeAdapter must be an object');
  }
  for (const field of ['id', 'label', 'orgName', 'letter', 'accent']) {
    if (!theme[field] || typeof theme[field] !== 'string') {
      throw new TypeError(`ThemeAdapter "${theme?.id || 'unknown'}" requires string "${field}"`);
    }
  }
  if (!theme.layout || typeof theme.layout !== 'object') {
    throw new TypeError(`ThemeAdapter "${theme.id}" requires "layout" object`);
  }
  if (!theme.nav || !Array.isArray(theme.nav.real) || !Array.isArray(theme.nav.deco)) {
    throw new TypeError(`ThemeAdapter "${theme.id}" requires "nav.real" and "nav.deco" arrays`);
  }
  if (!theme.colors || !theme.colors.light || !theme.colors.dark) {
    throw new TypeError(`ThemeAdapter "${theme.id}" requires light and dark color tokens`);
  }
  if (!theme.icons || typeof theme.icons !== 'object') {
    throw new TypeError(`ThemeAdapter "${theme.id}" requires "icons" object`);
  }
  assertMethods(theme, ['getCss', 'getFaviconHref', 'mount'], `ThemeAdapter "${theme.id}"`);
  return theme;
}
