import { CHANNELS } from './config.js';
import { escapeHtml, formatCount, hashStr, parseCountValue, stripText } from '../../core/format.js';
import {
  buildSearchUrl,
  isSamePlaybackTarget,
  parseSeasonTarget,
  parseVideoTarget,
  resolveChannelUrl,
  resolveSafeBilibiliUrl,
} from './urls.js';

export {
  buildSearchUrl,
  escapeHtml,
  formatCount,
  hashStr,
  isSamePlaybackTarget,
  parseCountValue,
  parseSeasonTarget,
  parseVideoTarget,
  resolveChannelUrl,
  resolveSafeBilibiliUrl,
  stripText,
};

export function channelFromPath(pathname = typeof location !== 'undefined' ? location.pathname : '') {
  const path = String(pathname || '').replace(/\/+$/, '');
  return CHANNELS.find((c) => c.pathname.replace(/\/+$/, '') === path) || null;
}

export function routeKind(
  pathname = typeof location !== 'undefined' ? location.pathname : '',
  hostname = typeof location !== 'undefined' ? location.hostname : '',
) {
  if (/^\/video\/(BV[0-9A-Za-z]{10}|av\d+)(\/|$)/.test(pathname)) return 'note';
  if (hostname === 'search.bilibili.com' || pathname === '/all') return 'search';
  if (channelFromPath(pathname)) return 'channel';
  if (pathname === '/' || pathname.startsWith('/v/popular')) return 'explore';
  return 'other';
}

export function seasonId(href) {
  return parseSeasonTarget(href)?.contentId || '';
}

export const text = (root, selector) => root?.querySelector(selector)?.textContent?.trim() || '';

export function videoId(href) {
  return parseVideoTarget(href)?.contentId || '';
}

export function safeImage(src) {
  if (!src) return '';
  try {
    const u = new URL(src, 'https://www.bilibili.com');
    if (/(^|\.)hdslb\.com$/.test(u.hostname)) u.pathname = u.pathname.split('@')[0];
    return u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}

export function extractTweet(article, { getCurrentVideo, getSeasonCardData, sourceLabel = '' } = {}) {
  if (!article) return null;
  if (article.id === 'viewbox_report') return getCurrentVideo ? getCurrentVideo() : null;
  if (typeof article.matches === 'function' && article.matches('a[href*="/bangumi/"]')) {
    return getSeasonCardData ? getSeasonCardData(article) : null;
  }
  const primaryLink = article.querySelector('h3 a[href], a.title[href], .info a[href]');
  let target = parseVideoTarget(primaryLink?.getAttribute?.('href') || primaryLink?.href || '');
  let a = target ? primaryLink : null;
  if (!target) {
    for (const cand of article.querySelectorAll('a[href]')) {
      const parsedTarget = parseVideoTarget(cand.getAttribute?.('href') || cand.href || '');
      if (parsedTarget) {
        target = parsedTarget;
        a = cand;
        break;
      }
    }
  }
  if (!target || !a) return null;
  const titleNode = article.querySelector('h3, .title, .bili-video-card__info--tit, .bili-video-card__title, .video-name');
  const title =
    titleNode?.getAttribute?.('title')?.trim() ||
    titleNode?.textContent?.trim() ||
    a.getAttribute?.('title')?.trim() ||
    a.textContent?.trim() ||
    '';
  if (!title) return null;
  const profile = resolveSafeBilibiliUrl(article.querySelector('a[href*="space.bilibili.com"]')?.href || '');
  const img = article.querySelector('.bili-video-card__cover img, .picture img, .pic img, img');
  const stat = article.querySelector('.bili-video-card__stats--text');
  const channelAuthor = text(article, '.bili-video-card__author');
  const channelDate = channelAuthor.match(
    /^(.*?)\s*·\s*(\d{2}-\d{2}|\d{4}-\d{2}-\d{2}|\d+小时前|\d+分钟前|昨天|刚刚)$/,
  );
  return {
    id: target.contentId,
    contentId: target.contentId,
    href: target.targetUrl,
    targetUrl: target.targetUrl,
    part: target.part,
    startTime: target.startTime,
    hash: target.hash,
    sourceLabel: String(sourceLabel || ''),
    text: title,
    name:
      channelDate?.[1].trim() ||
      text(article, '.bili-video-card__info--author, .bili-video-card__author, .upname, .up-name, .name') ||
      article.querySelector('a[href*="space.bilibili.com"]')?.textContent.trim() ||
      'UP主',
    handle: profile.match(/\/([0-9]+)(?:\/|$)/)?.[1] || '',
    profileHref: profile,
    avatar: '',
    photos: [],
    time: channelDate?.[2] || text(article, '.bili-video-card__info--date').replace(/^·\s*/, ''),
    video: {
      hasVideo: true,
      poster: safeImage(
        img?.currentSrc || img?.getAttribute('src') || img?.getAttribute('data-src') || '',
      ),
    },
    viewCount:
      stat?.textContent.trim() ||
      text(article, '.bili-cover-card__stat span, .playinfo .play, .play, .play-text'),
    replyCount: '',
  };
}
