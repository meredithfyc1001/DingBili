import { safeImage } from './parsers.js';
import { resolveSafeBilibiliUrl } from './urls.js';

const SHELL_EXCLUDE_SELECTOR = '.dingbili-theme-shell,.im-titlebar,.im-rail,.im-list-panel,.im-chat-panel,.im-search-view,.im-detail-view';

function firstNonShell(doc, selector) {
  if (!doc?.querySelectorAll) return null;
  for (const el of doc.querySelectorAll(selector)) {
    if (!el.closest?.(SHELL_EXCLUDE_SELECTOR)) return el;
  }
  return null;
}

/**
 * Finds a validated https://space.bilibili.com/... native account link in the host DOM.
 */
export function findNativeProfileLink(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc?.querySelectorAll) return null;
  const selectors = [
    '.header-avatar-wrap[href*="space.bilibili.com"]',
    '.header-avatar-wrap a[href*="space.bilibili.com"]',
    '.header-entry-mini[href*="space.bilibili.com"]',
    '.header-entry-mini a[href*="space.bilibili.com"]',
    '.v-popover-wrap a[href*="space.bilibili.com"]',
    '#biliMainHeader a[href*="space.bilibili.com/"]',
    '.bili-header a[href*="space.bilibili.com/"]',
  ];
  for (const sel of selectors) {
    for (const el of doc.querySelectorAll(sel)) {
      if (el.closest?.(SHELL_EXCLUDE_SELECTOR)) continue;
      const safe = resolveSafeBilibiliUrl(el.getAttribute?.('href') || el.href || '');
      if (!safe) continue;
      try {
        const u = new URL(safe);
        if (u.hostname === 'space.bilibili.com') {
          return { element: el, href: u.href };
        }
      } catch {
        // ignore invalid URL
      }
    }
  }
  return null;
}

/**
 * Finds the native login trigger element when the user is anonymous.
 */
export function findNativeLoginTrigger(doc = typeof document !== 'undefined' ? document : null) {
  const selectors = [
    '.header-login-entry',
    '.go-login-btn',
    '#biliMainHeader .login-btn',
    '.bili-header .login-btn',
    '.login-btn',
    '[class*="login-btn"]',
    'a[href*="passport.bilibili.com"]',
  ];
  for (const sel of selectors) {
    const el = firstNonShell(doc, sel);
    if (el && !el.hidden) return el;
  }
  return null;
}

/**
 * Reads sanitized DOM-only native account presentation state without reading cookies or tokens.
 */
export function readNativeAccountState(doc = typeof document !== 'undefined' ? document : null) {
  const profileLink = findNativeProfileLink(doc);
  const profileUrl = profileLink ? profileLink.href : '';
  const signedIn = Boolean(profileUrl);

  const imgEl = firstNonShell(doc, '.header-avatar-wrap img, .header-entry-mini img, .bili-avatar img');
  const avatarSrc = safeImage(imgEl?.getAttribute?.('src') || imgEl?.src || '');

  const nickEl = firstNonShell(
    doc,
    '.header-avatar-wrap .nickname, .header-entry-mini .nickname, .header-entry-mini .name, .bili-header .user-name',
  );
  const nickname = (nickEl?.textContent || '').trim();
  const displayName = nickname || (signedIn ? '我' : '未登录');

  const loginTrigger = signedIn ? null : findNativeLoginTrigger(doc);
  const hasLoginTrigger = Boolean(loginTrigger);
  const targetType = signedIn ? 'space' : hasLoginTrigger ? 'native-login' : 'native-fallback';

  return Object.freeze({
    signedIn,
    displayName,
    avatarSrc,
    profileUrl,
    profileHost: signedIn ? 'space.bilibili.com' : '',
    hasLoginTrigger,
    targetType,
  });
}

/**
 * Delegates avatar/account clicks to the native Bilibili flow (space when signed in,
 * native login trigger when anonymous and available, otherwise native mode fallback).
 */
export function openNativeAccountEntry({
  doc = typeof document !== 'undefined' ? document : null,
  navigate = null,
  onNativeMode = null,
} = {}) {
  const profileLink = findNativeProfileLink(doc);
  if (profileLink?.href) {
    const navOk = typeof navigate === 'function' ? navigate(profileLink.href) !== false : false;
    return {
      ok: navOk,
      action: 'navigate-profile',
      targetType: 'space',
      targetUrl: profileLink.href,
      signedIn: true,
    };
  }

  const loginTrigger = findNativeLoginTrigger(doc);
  if (loginTrigger) {
    if (typeof loginTrigger.click === 'function') {
      loginTrigger.click();
    }
    return {
      ok: true,
      action: 'trigger-native-login',
      targetType: 'native-login',
      targetUrl: '',
      signedIn: false,
    };
  }

  onNativeMode?.('account-login');
  return {
    ok: true,
    action: 'fallback-native-mode',
    targetType: 'native-fallback',
    targetUrl: '',
    signedIn: false,
  };
}
