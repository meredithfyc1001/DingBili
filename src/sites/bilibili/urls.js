import { isValidSkinId, SOURCE_SKIN_HASH_KEY } from '../../core/preferences.js';

export const BILIBILI_WWW_ORIGIN = 'https://www.bilibili.com';
export const BILIBILI_SEARCH_ORIGIN = 'https://search.bilibili.com';

const VIDEO_PATH_RE = /^\/video\/(BV[0-9A-Za-z]{10}|av\d+)(?:\/|$)/;
const SEASON_PATH_RE = /^\/bangumi\/(?:play\/(ss\d+|ep\d+)|media\/(md\d+))(?:\/|$)/;
const VALID_HOSTNAME_RE = /^[a-z0-9.-]+$/i;

/**
 * Resolves any channel descriptor or path into a canonical https://www.bilibili.com/... URL.
 * Single source of truth for both sidebar navigation and search group links.
 */
export function resolveChannelUrl(channelOrPath) {
  if (!channelOrPath) return '';
  const raw =
    typeof channelOrPath === 'string'
      ? channelOrPath
      : channelOrPath.pathname || channelOrPath.path || '';
  if (!raw) return '';
  try {
    const u = new URL(String(raw), `${BILIBILI_WWW_ORIGIN}/`);
    if (u.protocol !== 'https:' || u.hostname !== 'www.bilibili.com') return '';
    return u.href;
  } catch {
    return '';
  }
}

/**
 * Parses and validates a Bilibili video playback link, preserving query params (e.g. p, t) and fragment.
 */
export function parseVideoTarget(rawHref, base = `${BILIBILI_WWW_ORIGIN}/`) {
  if (!rawHref || typeof rawHref !== 'string') return null;
  try {
    const u = new URL(rawHref.trim(), base);
    if (u.protocol !== 'https:' || u.hostname !== 'www.bilibili.com') return null;
    const match = u.pathname.match(VIDEO_PATH_RE);
    if (!match) return null;
    return Object.freeze({
      contentId: match[1],
      targetUrl: u.href,
      pathname: u.pathname,
      part: u.searchParams.get('p') || '',
      startTime: u.searchParams.get('t') || '',
      hash: u.hash || '',
    });
  } catch {
    return null;
  }
}

/**
 * Parses and validates a Bilibili bangumi / season target URL.
 */
export function parseSeasonTarget(rawHref, base = `${BILIBILI_WWW_ORIGIN}/`) {
  if (!rawHref || typeof rawHref !== 'string') return null;
  try {
    const u = new URL(rawHref.trim(), base);
    if (u.protocol !== 'https:' || u.hostname !== 'www.bilibili.com') return null;
    const match = u.pathname.match(SEASON_PATH_RE);
    const contentId = match ? match.slice(1).find(Boolean) || '' : '';
    if (!contentId) return null;
    return Object.freeze({
      contentId,
      targetUrl: u.href,
      pathname: u.pathname,
      hash: u.hash || '',
    });
  } catch {
    return null;
  }
}

/**
 * Compares two video URLs by content ID, part (?p=), start time (?t=), and hash fragment.
 */
export function isSamePlaybackTarget(urlA, urlB) {
  const a = parseVideoTarget(urlA);
  const b = parseVideoTarget(urlB);
  if (!a || !b) return false;
  return (
    a.contentId === b.contentId &&
    a.part === b.part &&
    a.startTime === b.startTime &&
    a.hash === b.hash
  );
}

/**
 * Builds a canonical search URL on search.bilibili.com, passing only allowlisted theme enum on cross-origin exit.
 */
export function buildSearchUrl(keyword, { sourceSkin = null, currentOrigin = '' } = {}) {
  const trimmed = String(keyword || '').trim();
  if (!trimmed) return '';
  const url = `${BILIBILI_SEARCH_ORIGIN}/all?keyword=${encodeURIComponent(trimmed)}`;
  if (isValidSkinId(sourceSkin) && currentOrigin !== BILIBILI_SEARCH_ORIGIN) {
    return `${url}#${SOURCE_SKIN_HASH_KEY}=${sourceSkin}`;
  }
  return url;
}

/**
 * Validates that a URL is an HTTPS *.bilibili.com destination with a well-formed hostname.
 */
export function resolveSafeBilibiliUrl(rawHref, base = `${BILIBILI_WWW_ORIGIN}/`) {
  if (!rawHref || typeof rawHref !== 'string') return '';
  try {
    const u = new URL(rawHref.trim(), base);
    if (u.protocol !== 'https:') return '';
    if (!VALID_HOSTNAME_RE.test(u.hostname)) return '';
    if (u.hostname !== 'bilibili.com' && !u.hostname.endsWith('.bilibili.com')) return '';
    return u.href;
  } catch {
    return '';
  }
}
