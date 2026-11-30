/**
 * Versioned per-origin preference resolution and safe storage wrapper.
 * - Both empty www and empty search origins default to "dingtalk".
 * - Explicit target-origin theme/native choices always win over sourceSkin.
 * - Legacy bilishu-im-* keys are read-only fallbacks and are never overwritten or deleted.
 */

export const PREFERENCES_KEY = 'dingbili-prefs-v1';
export const PREFERENCES_SCHEMA_VERSION = 1;
export const DEFAULT_SKIN_ID = 'dingtalk';
export const SOURCE_SKIN_HASH_KEY = 'dingbili_skin';

export const VALID_SKIN_IDS = Object.freeze(['dingtalk', 'feishu', 'wecom']);
export const VALID_VIEW_MODES = Object.freeze(['im', 'native']);
export const VALID_COLOR_THEMES = Object.freeze(['auto', 'light', 'dark']);

export const LEGACY_KEYS = Object.freeze({
  skin: 'bilishu-im-skin',
  viewMode: 'bilishu-im-view',
  colorTheme: 'bilishu-im-color-theme',
  maskAvatar: 'bilishu-im-mask-avatar',
  maskTitle: 'bilishu-im-mask-title',
  hideMedia: 'bilishu-im-hide-media',
  orgName: 'bilishu-im-org-name',
  chatId: 'bilishu-im-chat',
});

export function isValidSkinId(value) {
  return VALID_SKIN_IDS.includes(value);
}

export function isValidViewMode(value) {
  return VALID_VIEW_MODES.includes(value);
}

export function isValidColorTheme(value) {
  return VALID_COLOR_THEMES.includes(value);
}

/**
 * Strictly parses an allowlisted theme enum passed via URL hash handoff.
 * Rejects 'native', unknown values, and any non-theme parameters.
 */
export function parseSourceSkinFromHash(hash = '') {
  const raw = String(hash || '').replace(/^#/, '');
  if (!raw) return null;
  for (const part of raw.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const key = eq >= 0 ? part.slice(0, eq) : part;
    if (key !== SOURCE_SKIN_HASH_KEY) continue;
    const rawVal = eq >= 0 ? part.slice(eq + 1) : '';
    let decoded = rawVal;
    try {
      decoded = decodeURIComponent(rawVal);
    } catch {
      return null;
    }
    return isValidSkinId(decoded) ? decoded : null;
  }
  return null;
}

/**
 * Strips only dingbili_skin=... from a URL hash while preserving unrelated fragment parts.
 */
export function stripSourceSkinFromHash(hash = '') {
  const raw = String(hash || '');
  if (!raw) return '';
  const body = raw.startsWith('#') ? raw.slice(1) : raw;
  if (!body) return '';
  const kept = [];
  for (const part of body.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const key = eq >= 0 ? part.slice(0, eq) : part;
    if (key === SOURCE_SKIN_HASH_KEY) continue;
    kept.push(part);
  }
  return kept.length ? `#${kept.join('&')}` : '';
}

function safeReadKey(storage, key, warnings) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { ok: false, value: null };
  }
  try {
    return { ok: true, value: storage.getItem(key) };
  } catch (err) {
    warnings.push(`storage-read-failed:${key}:${err?.message || 'error'}`);
    return { ok: false, value: null };
  }
}

function parseBoolString(raw) {
  if (raw === '1' || raw === true) return true;
  if (raw === '0' || raw === false) return false;
  return null;
}

/**
 * Pure appearance & preference resolver for an origin.
 */
export function resolveAppearanceSelection({
  storage = null,
  origin = '',
  sourceSkin = null,
  defaultSkin = DEFAULT_SKIN_ID,
} = {}) {
  const warnings = [];
  const resolvedDefault = isValidSkinId(defaultSkin) ? defaultSkin : DEFAULT_SKIN_ID;
  let storageAvailable = Boolean(
    storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function',
  );
  if (!storageAvailable) {
    warnings.push('storage-unavailable');
  }

  let v1 = null;
  if (storageAvailable) {
    const rawV1 = safeReadKey(storage, PREFERENCES_KEY, warnings);
    if (!rawV1.ok) {
      storageAvailable = false;
    } else if (rawV1.value != null && rawV1.value !== '') {
      try {
        const parsed = JSON.parse(rawV1.value);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          if (parsed.version === PREFERENCES_SCHEMA_VERSION) {
            v1 = parsed;
          } else {
            warnings.push(`unsupported-v1-version:${String(parsed.version)}`);
          }
        } else {
          warnings.push('invalid-v1-shape');
        }
      } catch {
        warnings.push('corrupted-v1-json');
      }
    }
  }

  const readLegacy = (key) => {
    if (!storageAvailable) return null;
    const res = safeReadKey(storage, key, warnings);
    if (!res.ok) {
      storageAvailable = false;
      return null;
    }
    return res.value;
  };

  const legacyView = readLegacy(LEGACY_KEYS.viewMode);
  const legacySkin = readLegacy(LEGACY_KEYS.skin);
  const legacyColor = readLegacy(LEGACY_KEYS.colorTheme);
  const legacyMaskAvatar = readLegacy(LEGACY_KEYS.maskAvatar);
  const legacyMaskTitle = readLegacy(LEGACY_KEYS.maskTitle);
  const legacyHideMedia = readLegacy(LEGACY_KEYS.hideMedia);
  const legacyOrgName = readLegacy(LEGACY_KEYS.orgName);
  const legacyChatId = readLegacy(LEGACY_KEYS.chatId);

  let migratedFromLegacy = false;

  // 1. View mode resolution: explicit v1 > legacy > default ('im')
  let viewMode = 'im';
  let viewModeExplicit = false;
  let viewModeSource = 'default';
  if (v1 && v1.viewModeExplicit !== false) {
    if (isValidViewMode(v1.viewMode)) {
      viewMode = v1.viewMode;
      viewModeExplicit = true;
      viewModeSource = 'v1';
    } else if (v1.viewMode != null) {
      warnings.push(`invalid-v1-viewMode:${String(v1.viewMode)}`);
    }
  }
  if (!viewModeExplicit) {
    if (isValidViewMode(legacyView)) {
      viewMode = legacyView;
      viewModeExplicit = true;
      viewModeSource = 'legacy';
      migratedFromLegacy = true;
    } else if (legacyView != null && legacyView !== '') {
      warnings.push(`invalid-legacy-viewMode:${String(legacyView)}`);
    }
  }

  // 2. Skin resolution: explicit v1 > valid legacy > valid sourceSkin > defaultSkin ('dingtalk')
  let skin = resolvedDefault;
  let skinExplicit = false;
  let skinSource = 'default';
  if (v1 && v1.skinExplicit !== false) {
    if (isValidSkinId(v1.skin)) {
      skin = v1.skin;
      skinExplicit = true;
      skinSource = 'v1';
    } else if (v1.skin != null) {
      warnings.push(`invalid-v1-skin:${String(v1.skin)}`);
    }
  }
  if (!skinExplicit) {
    if (isValidSkinId(legacySkin)) {
      skin = legacySkin;
      skinExplicit = true;
      skinSource = 'legacy';
      migratedFromLegacy = true;
    } else if (legacySkin != null && legacySkin !== '') {
      warnings.push(`invalid-legacy-skin:${String(legacySkin)}`);
    }
  }
  if (!skinExplicit && isValidSkinId(sourceSkin)) {
    skin = sourceSkin;
    skinSource = 'source';
  } else if (!skinExplicit && v1 && v1.skinExplicit === false) {
    if (isValidSkinId(v1.skin)) {
      skin = v1.skin;
      skinSource = 'inherited';
    } else if (v1.skin != null) {
      warnings.push(`invalid-v1-inherited-skin:${String(v1.skin)}`);
    }
  }

  // 3. Color theme resolution
  let colorTheme = 'auto';
  let colorThemeExplicit = false;
  let colorThemeSource = 'default';
  if (v1 && v1.colorThemeExplicit !== false && isValidColorTheme(v1.colorTheme)) {
    colorTheme = v1.colorTheme;
    colorThemeExplicit = true;
    colorThemeSource = 'v1';
  } else if (isValidColorTheme(legacyColor)) {
    colorTheme = legacyColor;
    colorThemeExplicit = true;
    colorThemeSource = 'legacy';
    migratedFromLegacy = true;
  }

  // 4. Boolean & string presentation flags
  const resolveFlag = (v1Val, v1Exp, legacyVal, fallback = false) => {
    if (v1 && v1Exp !== false && typeof v1Val === 'boolean') {
      return { value: v1Val, explicit: true };
    }
    const parsedLegacy = parseBoolString(legacyVal);
    if (parsedLegacy !== null) {
      migratedFromLegacy = true;
      return { value: parsedLegacy, explicit: true };
    }
    return { value: fallback, explicit: false };
  };

  const maskAvatarRes = resolveFlag(v1?.maskAvatar, v1?.maskAvatarExplicit, legacyMaskAvatar, false);
  const maskTitleRes = resolveFlag(v1?.maskTitle, v1?.maskTitleExplicit, legacyMaskTitle, false);
  const hideMediaRes = resolveFlag(v1?.hideMedia, v1?.hideMediaExplicit, legacyHideMedia, false);

  let orgName = null;
  let orgNameExplicit = false;
  if (v1 && v1.orgNameExplicit !== false && typeof v1.orgName === 'string' && v1.orgName.trim()) {
    orgName = v1.orgName.trim();
    orgNameExplicit = true;
  } else if (typeof legacyOrgName === 'string' && legacyOrgName.trim()) {
    orgName = legacyOrgName.trim();
    orgNameExplicit = true;
    migratedFromLegacy = true;
  }

  let chatId = 'home';
  let chatIdExplicit = false;
  if (v1 && v1.chatIdExplicit !== false && typeof v1.chatId === 'string' && v1.chatId) {
    chatId = v1.chatId;
    chatIdExplicit = true;
  } else if (typeof legacyChatId === 'string' && legacyChatId) {
    chatId = legacyChatId;
    chatIdExplicit = true;
    migratedFromLegacy = true;
  }

  return Object.freeze({
    schemaVersion: PREFERENCES_SCHEMA_VERSION,
    origin: String(origin || ''),
    storageAvailable,
    viewMode,
    viewModeExplicit,
    viewModeSource,
    skin,
    skinExplicit,
    skinSource,
    colorTheme,
    colorThemeExplicit,
    colorThemeSource,
    maskAvatar: maskAvatarRes.value,
    maskAvatarExplicit: maskAvatarRes.explicit,
    maskTitle: maskTitleRes.value,
    maskTitleExplicit: maskTitleRes.explicit,
    hideMedia: hideMediaRes.value,
    hideMediaExplicit: hideMediaRes.explicit,
    orgName,
    orgNameExplicit,
    chatId,
    chatIdExplicit,
    migratedFromLegacy,
    warnings: Object.freeze(warnings),
  });
}

/**
 * Stateful per-origin preference store with safe v1 persistence and non-destructive legacy reads.
 */
export function createPreferenceStore({
  storage = null,
  origin = '',
  sourceSkin = null,
  defaultSkin = DEFAULT_SKIN_ID,
} = {}) {
  let currentSourceSkin = isValidSkinId(sourceSkin) ? sourceSkin : null;
  const resolvedDefault = isValidSkinId(defaultSkin) ? defaultSkin : DEFAULT_SKIN_ID;
  const listeners = new Set();

  let state = {
    ...resolveAppearanceSelection({
      storage,
      origin,
      sourceSkin: currentSourceSkin,
      defaultSkin: resolvedDefault,
    }),
  };

  function serializeV1(s) {
    const payload = { version: PREFERENCES_SCHEMA_VERSION };
    if (s.skinExplicit && s.skinSource === 'v1') {
      payload.skin = s.skin;
      payload.skinExplicit = true;
    } else if (!s.skinExplicit && s.skinSource === 'inherited' && isValidSkinId(s.skin)) {
      payload.skin = s.skin;
      payload.skinExplicit = false;
    }
    if (s.viewModeExplicit && s.viewModeSource === 'v1') {
      payload.viewMode = s.viewMode;
      payload.viewModeExplicit = true;
    }
    if (s.colorThemeExplicit && s.colorThemeSource === 'v1') {
      payload.colorTheme = s.colorTheme;
      payload.colorThemeExplicit = true;
    }
    if (s.maskAvatarExplicit) {
      payload.maskAvatar = Boolean(s.maskAvatar);
      payload.maskAvatarExplicit = true;
    }
    if (s.maskTitleExplicit) {
      payload.maskTitle = Boolean(s.maskTitle);
      payload.maskTitleExplicit = true;
    }
    if (s.hideMediaExplicit) {
      payload.hideMedia = Boolean(s.hideMedia);
      payload.hideMediaExplicit = true;
    }
    if (s.orgNameExplicit && s.orgName) {
      payload.orgName = s.orgName;
      payload.orgNameExplicit = true;
    }
    if (s.chatIdExplicit && s.chatId) {
      payload.chatId = s.chatId;
      payload.chatIdExplicit = true;
    }
    return JSON.stringify(payload);
  }

  function persist() {
    if (!storage || typeof storage.setItem !== 'function') {
      state.storageAvailable = false;
      return false;
    }
    try {
      storage.setItem(PREFERENCES_KEY, serializeV1(state));
      state.storageAvailable = true;
      return true;
    } catch {
      state.storageAvailable = false;
      return false;
    }
  }

  function notify() {
    const snap = getSnapshot();
    for (const fn of listeners) {
      try {
        fn(snap);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  function getSnapshot() {
    return Object.freeze({
      ...state,
      warnings: Object.freeze([...(state.warnings || [])]),
    });
  }

  function setSkin(id) {
    if (!isValidSkinId(id)) return false;
    state.skin = id;
    state.skinExplicit = true;
    state.skinSource = 'v1';
    persist();
    notify();
    return true;
  }

  function persistInheritedSkin(id) {
    if (state.skinExplicit || !isValidSkinId(id)) return false;
    state.skin = id;
    state.skinExplicit = false;
    state.skinSource = 'inherited';
    persist();
    notify();
    return true;
  }

  function resetSkinToDefault() {
    return setSkin(resolvedDefault);
  }

  function setViewMode(mode) {
    if (!isValidViewMode(mode)) return false;
    state.viewMode = mode;
    state.viewModeExplicit = true;
    state.viewModeSource = 'v1';
    persist();
    notify();
    return true;
  }

  function setColorTheme(theme) {
    if (!isValidColorTheme(theme)) return false;
    state.colorTheme = theme;
    state.colorThemeExplicit = true;
    state.colorThemeSource = 'v1';
    persist();
    notify();
    return true;
  }

  function setMaskAvatar(on) {
    state.maskAvatar = Boolean(on);
    state.maskAvatarExplicit = true;
    persist();
    notify();
  }

  function setMaskTitle(on) {
    state.maskTitle = Boolean(on);
    state.maskTitleExplicit = true;
    persist();
    notify();
  }

  function setHideMedia(on) {
    state.hideMedia = Boolean(on);
    state.hideMediaExplicit = true;
    persist();
    notify();
  }

  function setOrgName(name) {
    const trimmed = String(name || '').trim();
    state.orgName = trimmed || null;
    state.orgNameExplicit = Boolean(trimmed);
    persist();
    notify();
  }

  function setChatId(chatId) {
    const next = String(chatId || '').trim() || 'home';
    state.chatId = next;
    state.chatIdExplicit = true;
    persist();
    notify();
  }

  function reResolve({ sourceSkin: nextSourceSkin = currentSourceSkin } = {}) {
    currentSourceSkin = isValidSkinId(nextSourceSkin) ? nextSourceSkin : null;
    const next = resolveAppearanceSelection({
      storage,
      origin,
      sourceSkin: currentSourceSkin,
      defaultSkin: resolvedDefault,
    });
    state = { ...next };
    notify();
    return getSnapshot();
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return {
    getSnapshot,
    getSkin: () => state.skin,
    setSkin,
    persistInheritedSkin,
    resetSkinToDefault,
    getViewMode: () => state.viewMode,
    setViewMode,
    getColorTheme: () => state.colorTheme,
    setColorTheme,
    isMaskAvatar: () => Boolean(state.maskAvatar),
    setMaskAvatar,
    isMaskTitle: () => Boolean(state.maskTitle),
    setMaskTitle,
    isHideMedia: () => Boolean(state.hideMedia),
    setHideMedia,
    getOrgName: (fallback = '') => state.orgName || fallback,
    setOrgName,
    getChatId: () => state.chatId || 'home',
    setChatId,
    isStorageAvailable: () => Boolean(state.storageAvailable),
    reResolve,
    subscribe,
  };
}
