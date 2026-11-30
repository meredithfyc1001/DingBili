import {
  DEFAULT_SKIN_ID as PREF_DEFAULT_SKIN_ID,
  LEGACY_KEYS,
  PREFERENCES_KEY,
} from '../core/preferences.js';
import { CARD, CHANNELS, CHANNEL_ENTRIES, COLLEAGUES, PINNED } from '../sites/bilibili/config.js';
import { THEME_DEFINITIONS, THEME_ORDER } from '../themes/index.js';

export { CARD, CHANNELS, CHANNEL_ENTRIES, COLLEAGUES, PINNED, PREFERENCES_KEY };

export const ROOT_CLASS = 'im-theme';
export const DARK_CLASS = 'im-dark';
export const LOCK_CLASS = 'im-skin-lock';
export const STYLE_ID = 'bilishu-im-theme';
export const FAVICON_ID = 'bilishu-favicon';

export const SKIN_KEY = LEGACY_KEYS.skin;
export const VIEW_KEY = LEGACY_KEYS.viewMode;
export const COLOR_THEME_KEY = LEGACY_KEYS.colorTheme;
export const MASK_AVATAR_KEY = LEGACY_KEYS.maskAvatar;
export const MASK_TITLE_KEY = LEGACY_KEYS.maskTitle;
export const CHAT_KEY = LEGACY_KEYS.chatId;
export const ORG_NAME_KEY = LEGACY_KEYS.orgName;
export const HIDE_MEDIA_KEY = LEGACY_KEYS.hideMedia;

export const SKIN_ORDER = [...THEME_ORDER];
export const RAIL_MSG = [{ key: 'explore', label: '消息', icon: 'msg', path: 'https://www.bilibili.com/' }];
export const RAIL_XHS = [{ key: 'explore', label: '消息', icon: 'msg', path: 'https://www.bilibili.com/' }];
export const STRIP_XHS = [];

function materializeNavItems(items) {
  return (items || []).map((item) => {
    const out = { key: item.key, label: item.label, icon: item.icon };
    if (item.dot) out.dot = true;
    if (item.routeTarget === 'home') out.path = 'https://www.bilibili.com/';
    else if (item.routeTarget) out.path = item.routeTarget;
    return out;
  });
}

function materializeSkin(def) {
  return {
    label: def.label,
    orgName: def.orgName,
    letter: def.letter,
    ...def.layout,
    accent: def.accent,
    groups: Boolean(def.groups || def.layout?.groups),
    real: materializeNavItems(def.nav.real),
    strip: materializeNavItems(def.nav.strip),
    deco: materializeNavItems(def.nav.deco),
    colors: def.colors,
  };
}

export const XHS_SKINS = Object.fromEntries(
  THEME_ORDER.map((id) => [id, materializeSkin(THEME_DEFINITIONS[id])]),
);

export const SKINS = XHS_SKINS;
export const DEFAULT_SKIN_ID = PREF_DEFAULT_SKIN_ID;
