// ==UserScript==
// @name         DingBili · B站钉钉皮肤
// @namespace    https://github.com/meredithfyc1001/DingBili
// @version      0.1.0-p1.8
// @author       DingBili contributors (derived from Jack-Cherish/BiliShu 0.6.1 & czm15053/linuxdo-idea-ui)
// @description  基于 Jack-Cherish/BiliShu (0.6.1) 二次开发的钉钉风格 B 站浏览器增强脚本，保留钉钉、飞书与企业微信三套主题及 B 站原生视频、搜索与评论能力。
// @match        https://www.bilibili.com/*
// @match        https://search.bilibili.com/*
// @grant        none
// @run-at       document-start
// @noframes
// @license      MIT
// ==/UserScript==

/*! DingBili — DingTalk-style Bilibili Userscript
 * Project repository: https://github.com/meredithfyc1001/DingBili
 * Direct upstream: Jack-Cherish/BiliShu v0.6.1 (commit da8b9722a778c94440e826a02559c8da3692b546)
 * Original upstream: Derived from czm15053/linuxdo-idea-ui (xhs/ + x/ video styles)
 * Upstream commit: 88653fc24432f6dfc61b26d488afc74f05eb230c
 * DingBili changes: Modular single-file build pipeline, frozen baseline harness, and subsequent P1 architecture/bugfix iterations.
 *
The MIT License (MIT)

Copyright (c) 2026 czm15053
Copyright (c) 2026 Jack-Cherish/BiliShu contributors
Copyright (c) 2026 DingBili contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

(() => {
  // src/core/preferences.js
  var PREFERENCES_KEY = "dingbili-prefs-v1";
  var PREFERENCES_SCHEMA_VERSION = 1;
  var DEFAULT_SKIN_ID = "dingtalk";
  var SOURCE_SKIN_HASH_KEY = "dingbili_skin";
  var VALID_SKIN_IDS = Object.freeze(["dingtalk", "feishu", "wecom"]);
  var VALID_VIEW_MODES = Object.freeze(["im", "native"]);
  var VALID_COLOR_THEMES = Object.freeze(["auto", "light", "dark"]);
  var LEGACY_KEYS = Object.freeze({
    skin: "bilishu-im-skin",
    viewMode: "bilishu-im-view",
    colorTheme: "bilishu-im-color-theme",
    maskAvatar: "bilishu-im-mask-avatar",
    maskTitle: "bilishu-im-mask-title",
    hideMedia: "bilishu-im-hide-media",
    orgName: "bilishu-im-org-name",
    chatId: "bilishu-im-chat"
  });
  function isValidSkinId(value) {
    return VALID_SKIN_IDS.includes(value);
  }
  function isValidViewMode(value) {
    return VALID_VIEW_MODES.includes(value);
  }
  function isValidColorTheme(value) {
    return VALID_COLOR_THEMES.includes(value);
  }
  function parseSourceSkinFromHash(hash = "") {
    const raw = String(hash || "").replace(/^#/, "");
    if (!raw) return null;
    for (const part of raw.split("&")) {
      if (!part) continue;
      const eq = part.indexOf("=");
      const key = eq >= 0 ? part.slice(0, eq) : part;
      if (key !== SOURCE_SKIN_HASH_KEY) continue;
      const rawVal = eq >= 0 ? part.slice(eq + 1) : "";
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
  function stripSourceSkinFromHash(hash = "") {
    const raw = String(hash || "");
    if (!raw) return "";
    const body = raw.startsWith("#") ? raw.slice(1) : raw;
    if (!body) return "";
    const kept = [];
    for (const part of body.split("&")) {
      if (!part) continue;
      const eq = part.indexOf("=");
      const key = eq >= 0 ? part.slice(0, eq) : part;
      if (key === SOURCE_SKIN_HASH_KEY) continue;
      kept.push(part);
    }
    return kept.length ? `#${kept.join("&")}` : "";
  }
  function safeReadKey(storage, key, warnings) {
    if (!storage || typeof storage.getItem !== "function") {
      return { ok: false, value: null };
    }
    try {
      return { ok: true, value: storage.getItem(key) };
    } catch (err) {
      warnings.push(`storage-read-failed:${key}:${err?.message || "error"}`);
      return { ok: false, value: null };
    }
  }
  function parseBoolString(raw) {
    if (raw === "1" || raw === true) return true;
    if (raw === "0" || raw === false) return false;
    return null;
  }
  function resolveAppearanceSelection({
    storage = null,
    origin = "",
    sourceSkin = null,
    defaultSkin = DEFAULT_SKIN_ID
  } = {}) {
    const warnings = [];
    const resolvedDefault = isValidSkinId(defaultSkin) ? defaultSkin : DEFAULT_SKIN_ID;
    let storageAvailable = Boolean(
      storage && typeof storage.getItem === "function" && typeof storage.setItem === "function"
    );
    if (!storageAvailable) {
      warnings.push("storage-unavailable");
    }
    let v1 = null;
    if (storageAvailable) {
      const rawV1 = safeReadKey(storage, PREFERENCES_KEY, warnings);
      if (!rawV1.ok) {
        storageAvailable = false;
      } else if (rawV1.value != null && rawV1.value !== "") {
        try {
          const parsed = JSON.parse(rawV1.value);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            if (parsed.version === PREFERENCES_SCHEMA_VERSION) {
              v1 = parsed;
            } else {
              warnings.push(`unsupported-v1-version:${String(parsed.version)}`);
            }
          } else {
            warnings.push("invalid-v1-shape");
          }
        } catch {
          warnings.push("corrupted-v1-json");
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
    let viewMode = "im";
    let viewModeExplicit = false;
    let viewModeSource = "default";
    if (v1 && v1.viewModeExplicit !== false) {
      if (isValidViewMode(v1.viewMode)) {
        viewMode = v1.viewMode;
        viewModeExplicit = true;
        viewModeSource = "v1";
      } else if (v1.viewMode != null) {
        warnings.push(`invalid-v1-viewMode:${String(v1.viewMode)}`);
      }
    }
    if (!viewModeExplicit) {
      if (isValidViewMode(legacyView)) {
        viewMode = legacyView;
        viewModeExplicit = true;
        viewModeSource = "legacy";
        migratedFromLegacy = true;
      } else if (legacyView != null && legacyView !== "") {
        warnings.push(`invalid-legacy-viewMode:${String(legacyView)}`);
      }
    }
    let skin = resolvedDefault;
    let skinExplicit = false;
    let skinSource = "default";
    if (v1 && v1.skinExplicit !== false) {
      if (isValidSkinId(v1.skin)) {
        skin = v1.skin;
        skinExplicit = true;
        skinSource = "v1";
      } else if (v1.skin != null) {
        warnings.push(`invalid-v1-skin:${String(v1.skin)}`);
      }
    }
    if (!skinExplicit) {
      if (isValidSkinId(legacySkin)) {
        skin = legacySkin;
        skinExplicit = true;
        skinSource = "legacy";
        migratedFromLegacy = true;
      } else if (legacySkin != null && legacySkin !== "") {
        warnings.push(`invalid-legacy-skin:${String(legacySkin)}`);
      }
    }
    if (!skinExplicit && isValidSkinId(sourceSkin)) {
      skin = sourceSkin;
      skinSource = "source";
    } else if (!skinExplicit && v1 && v1.skinExplicit === false) {
      if (isValidSkinId(v1.skin)) {
        skin = v1.skin;
        skinSource = "inherited";
      } else if (v1.skin != null) {
        warnings.push(`invalid-v1-inherited-skin:${String(v1.skin)}`);
      }
    }
    let colorTheme = "auto";
    let colorThemeExplicit = false;
    let colorThemeSource = "default";
    if (v1 && v1.colorThemeExplicit !== false && isValidColorTheme(v1.colorTheme)) {
      colorTheme = v1.colorTheme;
      colorThemeExplicit = true;
      colorThemeSource = "v1";
    } else if (isValidColorTheme(legacyColor)) {
      colorTheme = legacyColor;
      colorThemeExplicit = true;
      colorThemeSource = "legacy";
      migratedFromLegacy = true;
    }
    const resolveFlag = (v1Val, v1Exp, legacyVal, fallback = false) => {
      if (v1 && v1Exp !== false && typeof v1Val === "boolean") {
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
    if (v1 && v1.orgNameExplicit !== false && typeof v1.orgName === "string" && v1.orgName.trim()) {
      orgName = v1.orgName.trim();
      orgNameExplicit = true;
    } else if (typeof legacyOrgName === "string" && legacyOrgName.trim()) {
      orgName = legacyOrgName.trim();
      orgNameExplicit = true;
      migratedFromLegacy = true;
    }
    let chatId = "home";
    let chatIdExplicit = false;
    if (v1 && v1.chatIdExplicit !== false && typeof v1.chatId === "string" && v1.chatId) {
      chatId = v1.chatId;
      chatIdExplicit = true;
    } else if (typeof legacyChatId === "string" && legacyChatId) {
      chatId = legacyChatId;
      chatIdExplicit = true;
      migratedFromLegacy = true;
    }
    return Object.freeze({
      schemaVersion: PREFERENCES_SCHEMA_VERSION,
      origin: String(origin || ""),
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
      warnings: Object.freeze(warnings)
    });
  }
  function createPreferenceStore({
    storage = null,
    origin = "",
    sourceSkin = null,
    defaultSkin = DEFAULT_SKIN_ID
  } = {}) {
    let currentSourceSkin = isValidSkinId(sourceSkin) ? sourceSkin : null;
    const resolvedDefault = isValidSkinId(defaultSkin) ? defaultSkin : DEFAULT_SKIN_ID;
    const listeners = /* @__PURE__ */ new Set();
    let state = {
      ...resolveAppearanceSelection({
        storage,
        origin,
        sourceSkin: currentSourceSkin,
        defaultSkin: resolvedDefault
      })
    };
    function serializeV1(s) {
      const payload = { version: PREFERENCES_SCHEMA_VERSION };
      if (s.skinExplicit && s.skinSource === "v1") {
        payload.skin = s.skin;
        payload.skinExplicit = true;
      } else if (!s.skinExplicit && s.skinSource === "inherited" && isValidSkinId(s.skin)) {
        payload.skin = s.skin;
        payload.skinExplicit = false;
      }
      if (s.viewModeExplicit && s.viewModeSource === "v1") {
        payload.viewMode = s.viewMode;
        payload.viewModeExplicit = true;
      }
      if (s.colorThemeExplicit && s.colorThemeSource === "v1") {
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
      if (!storage || typeof storage.setItem !== "function") {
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
        }
      }
    }
    function getSnapshot() {
      return Object.freeze({
        ...state,
        warnings: Object.freeze([...state.warnings || []])
      });
    }
    function setSkin(id) {
      if (!isValidSkinId(id)) return false;
      state.skin = id;
      state.skinExplicit = true;
      state.skinSource = "v1";
      persist();
      notify();
      return true;
    }
    function persistInheritedSkin(id) {
      if (state.skinExplicit || !isValidSkinId(id)) return false;
      state.skin = id;
      state.skinExplicit = false;
      state.skinSource = "inherited";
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
      state.viewModeSource = "v1";
      persist();
      notify();
      return true;
    }
    function setColorTheme(theme) {
      if (!isValidColorTheme(theme)) return false;
      state.colorTheme = theme;
      state.colorThemeExplicit = true;
      state.colorThemeSource = "v1";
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
      const trimmed = String(name || "").trim();
      state.orgName = trimmed || null;
      state.orgNameExplicit = Boolean(trimmed);
      persist();
      notify();
    }
    function setChatId(chatId) {
      const next = String(chatId || "").trim() || "home";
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
        defaultSkin: resolvedDefault
      });
      state = { ...next };
      notify();
      return getSnapshot();
    }
    function subscribe(fn) {
      if (typeof fn !== "function") return () => {
      };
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
      getOrgName: (fallback = "") => state.orgName || fallback,
      setOrgName,
      getChatId: () => state.chatId || "home",
      setChatId,
      isStorageAvailable: () => Boolean(state.storageAvailable),
      reResolve,
      subscribe
    };
  }

  // src/sites/bilibili/config.js
  var BILIBILI_HOSTS = Object.freeze(["www.bilibili.com", "search.bilibili.com"]);
  var COLLEAGUES = [
    {
      id: "fake:0",
      name: "产品需求评审",
      preview: "李磊：OK，我这边明天出初稿。",
      time: "09:32",
      author: "李磊",
      text: "OK，我这边明天出初稿。"
    },
    {
      id: "fake:1",
      name: "前端样式对齐",
      preview: "王芳：收到，已同步测试同学。",
      time: "昨天",
      author: "王芳",
      text: "收到，已同步测试同学。"
    },
    {
      id: "fake:2",
      name: "线上问题排查",
      preview: "张伟：问题已定位，等修复上线。",
      time: "昨天",
      author: "张伟",
      text: "问题已定位，等修复上线。"
    },
    {
      id: "fake:3",
      name: "早会纪要",
      preview: "系统：3 条新消息已折叠",
      time: "周一",
      author: "系统",
      text: "3 条新消息已折叠"
    },
    {
      id: "fake:4",
      name: "排期表同步",
      preview: "赵敏：[链接] 排期表 v2.3",
      time: "上周",
      author: "赵敏",
      text: "[链接] 排期表 v2.3"
    },
    {
      id: "fake:5",
      name: "灰度发布值班",
      preview: "陈静：@所有人 下午三点对齐",
      time: "09:12",
      author: "陈静",
      text: "@所有人 下午三点对齐"
    },
    {
      id: "fake:6",
      name: "回归范围确认",
      preview: "刘洋：灰度比例先调到 10%",
      time: "08:45",
      author: "刘洋",
      text: "灰度比例先调到 10%"
    },
    {
      id: "fake:7",
      name: "设计走查",
      preview: "孙悦：图片 2 张",
      time: "周日",
      author: "孙悦",
      text: "图片 2 张"
    },
    {
      id: "fake:8",
      name: "踩坑备忘录",
      preview: "周杰：这个坑我踩过，别走老路",
      time: "周六",
      author: "周杰",
      text: "这个坑我踩过，别走老路"
    },
    {
      id: "fake:9",
      name: "文档更新中心",
      preview: "吴迪：文档已更新",
      time: "周五",
      author: "吴迪",
      text: "文档已更新"
    },
    {
      id: "fake:10",
      name: "发版窗口确认",
      preview: "郑爽：明天发版窗口确认一下",
      time: "周四",
      author: "郑爽",
      text: "明天发版窗口确认一下"
    },
    {
      id: "fake:11",
      name: "故障复盘",
      preview: "冯刚：告警已恢复，复盘跟进中",
      time: "周三",
      author: "冯刚",
      text: "告警已恢复，复盘跟进中"
    },
    {
      id: "fake:12",
      name: "方案选型",
      preview: "何娟：方案 B 整体成本更低",
      time: "周二",
      author: "何娟",
      text: "方案 B 整体成本更低"
    },
    {
      id: "fake:13",
      name: "测试用例补充",
      preview: "罗强：测试用例已补完，可回归",
      time: "10:03",
      author: "罗强",
      text: "测试用例已补完，可回归"
    },
    {
      id: "fake:14",
      name: "Merge 合并",
      preview: "林琳：PR 已合并，主干绿了",
      time: "周一",
      author: "林琳",
      text: "PR 已合并，主干绿了"
    },
    {
      id: "fake:15",
      name: "需求回溯",
      preview: "许峰：回溯会安排在下周一",
      time: "上周五",
      author: "许峰",
      text: "回溯会安排在下周一"
    }
  ];
  var CHANNEL_ENTRIES = [
    ["anime", "番剧", "/anime/"],
    ["guochuang", "国创", "/guochuang/"],
    ["variety", "综艺", "/variety/"],
    ["douga", "动画", "/c/douga/"],
    ["kichiku", "鬼畜", "/c/kichiku/"],
    ["dance", "舞蹈", "/c/dance/"],
    ["ent", "娱乐", "/c/ent/"],
    ["tech", "科技数码", "/c/tech/"],
    ["food", "美食", "/c/food/"],
    ["car", "汽车", "/c/car/"],
    ["sports", "体育运动", "/c/sports/"],
    ["movie", "电影", "/movie/"],
    ["tv", "电视剧", "/tv/"],
    ["documentary", "纪录片", "/documentary/"],
    ["game", "游戏", "/c/game/"],
    ["music", "音乐", "/c/music/"],
    ["cinephile", "影视", "/c/cinephile/"],
    ["knowledge", "知识", "/c/knowledge/"],
    ["information", "资讯", "/c/information/"],
    ["shortplay", "小剧场", "/c/shortplay/"],
    ["fashion", "时尚美妆", "/c/fashion/"]
  ];
  var CHANNELS = CHANNEL_ENTRIES.map(([key, label, pathname]) => ({
    id: `channel:${key}`,
    label,
    pathname,
    name: `${label}交流群`,
    path: `https://www.bilibili.com${pathname}`,
    preview: `${label}专区 · 视频推送`,
    handle: `${label}专区`,
    tag: "群聊",
    bio: `B 站${label}专区推荐`
  }));
  var PINNED = [
    {
      id: "explore",
      name: "推荐流",
      handle: "For You",
      path: "https://www.bilibili.com/",
      tab: "explore",
      preview: "推荐信息流同步中",
      tag: "工作台",
      bio: "B 站推荐流，按 IM 会话展示。"
    },
    ...CHANNELS
  ];
  var CARD = ".bili-video-card, .video-card, .video-card-reco, .video-page-card-small, .rank-item";

  // src/core/format.js
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(
      /[&<>"']/g,
      (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]
    );
  }
  function stripText(value) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  }
  function hashStr(value) {
    let h = 0;
    const str = String(value || "");
    for (let i = 0; i < str.length; i += 1) {
      h = h * 31 + str.charCodeAt(i) | 0;
    }
    return Math.abs(h);
  }
  function parseCountValue(raw) {
    if (!raw) return 0;
    const s = String(raw).trim();
    if (!s) return 0;
    if (s.endsWith("万")) {
      const v = parseFloat(s.slice(0, -1));
      return Number.isNaN(v) ? 0 : Math.round(v * 1e4);
    }
    if (/k$/i.test(s)) {
      const v = parseFloat(s.slice(0, -1));
      return Number.isNaN(v) ? 0 : Math.round(v * 1e3);
    }
    if (/m$/i.test(s)) {
      const v = parseFloat(s.slice(0, -1));
      return Number.isNaN(v) ? 0 : Math.round(v * 1e6);
    }
    const clean = s.replace(/,/g, "");
    const n = parseInt(clean, 10);
    return Number.isNaN(n) ? 0 : n;
  }
  function formatCount(num) {
    if (num === null || num === void 0 || num === "") return "";
    const n = typeof num === "number" ? num : parseInt(String(num).replace(/,/g, ""), 10);
    if (Number.isNaN(n) || n <= 0) return "";
    if (n >= 1e4) return `${(n / 1e4).toFixed(1).replace(/\.0$/, "")}万`;
    if (n >= 1e3) return n.toLocaleString("en-US");
    return String(n);
  }

  // src/themes/shared/icons.js
  var ICONS$1 = {
    msg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7A2.5 2.5 0 0 1 16.5 16H10l-4.2 3.2A.8.8 0 0 1 4.5 18.6V6.5Z" stroke="currentColor" stroke-width="1.7"/></svg>`,
    doc: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M7 4.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V6A1.5 1.5 0 0 1 7 4.5Z" stroke="currentColor" stroke-width="1.7"/><path d="M14 4.5V9h4.5" stroke="currentColor" stroke-width="1.7"/></svg>`,
    work: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="7" height="7" rx="1.4" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="4" width="7" height="7" rx="1.4" stroke="currentColor" stroke-width="1.7"/><rect x="4" y="13" width="7" height="7" rx="1.4" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="13" width="7" height="7" rx="1.4" stroke="currentColor" stroke-width="1.7"/></svg>`,
    book: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="5" y="4" width="14" height="16" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M9 9h6M9 13h6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    meet: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M4.5 8.5A2.5 2.5 0 0 1 7 6h6.5A2.5 2.5 0 0 1 16 8.5v7A2.5 2.5 0 0 1 13.5 18H7A2.5 2.5 0 0 1 4.5 15.5v-7Z" stroke="currentColor" stroke-width="1.7"/><path d="M16 10.2l4-2.2v8l-4-2.2" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
    disk: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M4 8.5L12 4l8 4.5v7L12 20 4 15.5v-7Z" stroke="currentColor" stroke-width="1.7"/><path d="M12 20v-7.5M4 8.5l8 4 8-4" stroke="currentColor" stroke-width="1.7"/></svg>`,
    cal: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="4.5" y="5.5" width="15" height="14" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M8 4v3M16 4v3M4.5 10h15" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    todo: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="5" y="4" width="14" height="16" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M8 9h8M8 13h5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    ding: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 4v3M8 8a4 4 0 1 1 8 0c0 3-4 4.5-4 7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="12" cy="18.5" r="1.3" fill="currentColor"/></svg>`,
    proj: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M5 8h14v10.5A1.5 1.5 0 0 1 17.5 20h-11A1.5 1.5 0 0 1 5 18.5V8Z" stroke="currentColor" stroke-width="1.7"/><path d="M9 8V6.5A1.5 1.5 0 0 1 10.5 5h3A1.5 1.5 0 0 1 15 6.5V8" stroke="currentColor" stroke-width="1.7"/></svg>`,
    mail: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="4" y="6" width="16" height="12" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M5 8l7 5 7-5" stroke="currentColor" stroke-width="1.7"/></svg>`,
    bookmark: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
    link: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M10.5 13.5a4.2 4.2 0 0 0 6.34.46l2.4-2.4a4.2 4.2 0 0 0-5.94-5.94l-1.4 1.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M13.5 10.5a4.2 4.2 0 0 0-6.34-.46l-2.4 2.4a4.2 4.2 0 0 0 5.94 5.94l1.4-1.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    flag: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M5 20V5s1.2-1 3.5-1 4 1.2 6 1.2 3-.7 3-.7v9.5s-.8.7-3 .7-3.7-1.2-6-1.2S5 14.5 5 14.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    smile: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.7"/><path d="M8.5 14s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="9.2" cy="9.8" r="1" fill="currentColor"/><circle cx="14.8" cy="9.8" r="1" fill="currentColor"/></svg>`,
    apps: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><circle cx="7" cy="7" r="2.1" stroke="currentColor" stroke-width="1.7"/><circle cx="17" cy="7" r="2.1" stroke="currentColor" stroke-width="1.7"/><circle cx="7" cy="17" r="2.1" stroke="currentColor" stroke-width="1.7"/><circle cx="17" cy="17" r="2.1" stroke="currentColor" stroke-width="1.7"/></svg>`,
    build: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M7 19V9l5-4 5 4v10" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M10 19v-5h4v5" stroke="currentColor" stroke-width="1.7"/></svg>`,
    more: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><circle cx="6" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="18" cy="12" r="1.4" fill="currentColor"/></svg>`,
    clock: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.7"/><path d="M12 8v4l3 2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    grid: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="5" y="5" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="5" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.7"/><rect x="5" y="13" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="13" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.7"/></svg>`,
    spark: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 3l1.6 5.2L19 10l-5.4 1.8L12 17l-1.6-5.2L5 10l5.4-1.8L12 3Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
    phone: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M7 4.5h3.2l1 3.2-2 1.4a11 11 0 0 0 5.7 5.7l1.4-2 3.2 1V17a2 2 0 0 1-2.2 2A15 15 0 0 1 5 6.7 2 2 0 0 1 7 4.5Z" stroke="currentColor" stroke-width="1.6"/></svg>`,
    plus: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 6v12M6 12h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    mute: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M10 8H7v8h3l5 3V5l-5 3Z" stroke="currentColor" stroke-width="1.6"/><path d="M18 9l3 3-3 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    bell: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M6 16h12l-1.2-2.2a6.5 6.5 0 0 1-.8-3.3V9a4 4 0 1 0-8 0v1.5c0 1.16-.28 2.3-.8 3.3L6 16Z" stroke="currentColor" stroke-width="1.6"/><path d="M10 18a2 2 0 0 0 4 0" stroke="currentColor" stroke-width="1.6"/></svg>`,
    users: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="9" r="3" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 18a4.5 4.5 0 0 1 9 0" stroke="currentColor" stroke-width="1.6"/><circle cx="16.5" cy="9.5" r="2.3" stroke="currentColor" stroke-width="1.6"/><path d="M15 18c.4-1.6 1.6-2.8 3.4-3.2" stroke="currentColor" stroke-width="1.6"/></svg>`,
    win: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="5" y="6" width="14" height="12" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M5 10h14" stroke="currentColor" stroke-width="1.6"/></svg>`,
    gear: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6"/><path d="M12 4.5v2M12 17.5v2M4.5 12h2M17.5 12h2M6.4 6.4l1.4 1.4M16.2 16.2l1.4 1.4M17.6 6.4l-1.4 1.4M7.8 16.2l-1.4 1.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    emoji: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 14.2c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="9" cy="10" r="1" fill="currentColor"/><circle cx="15" cy="10" r="1" fill="currentColor"/></svg>`,
    like: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M8 11V20H6a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h2Zm0 0 3.2-6.2A2 2 0 0 1 13 3.6V8h5.2a2 2 0 0 1 1.96 2.4l-1.2 6A2 2 0 0 1 17 18h-9" stroke="currentColor" stroke-width="1.6"/></svg>`,
    cut: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="7" cy="17" r="2.2" stroke="currentColor" stroke-width="1.6"/><circle cx="17" cy="17" r="2.2" stroke="currentColor" stroke-width="1.6"/><path d="M8.8 15.4L16 5M15.2 15.4L8 5" stroke="currentColor" stroke-width="1.6"/></svg>`,
    folder: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 8h6l2 2h8v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" stroke="currentColor" stroke-width="1.6"/></svg>`,
    pic: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="4" y="5" width="16" height="14" rx="2" stroke="currentColor" stroke-width="1.6"/><circle cx="9" cy="10" r="1.4" stroke="currentColor" stroke-width="1.4"/><path d="M5 16l4.5-4 3 3 2-2L19 16" stroke="currentColor" stroke-width="1.6"/></svg>`,
    collect: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 5l1.7 4.4H18l-3.5 2.7 1.3 4.4L12 14.6 8.2 16.5l1.3-4.4L6 9.4h4.3L12 5Z" stroke="currentColor" stroke-width="1.6"/></svg>`,
    file: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M7 4h7l4 4v12H7V4Z" stroke="currentColor" stroke-width="1.6"/><path d="M14 4v4h4" stroke="currentColor" stroke-width="1.6"/></svg>`,
    bolt: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M13 3L6 14h6l-1 7 7-11h-6l1-7Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    cam: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="3.5" y="7" width="12" height="10" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M15.5 10.5l5-2.5v8l-5-2.5" stroke="currentColor" stroke-width="1.6"/></svg>`,
    redpack: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="6" y="4" width="12" height="16" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M6 9h12" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="9" r="1.6" fill="currentColor"/></svg>`,
    dots: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/></svg>`,
    expand: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M14 6h4v4M10 18H6v-4M18 6l-5 5M6 18l5-5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    search: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.8"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    refresh: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M20 12a8 8 0 1 1-2.3-5.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M20 4v5h-5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    external: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M14 5h5v5M19 5l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 7H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-4" stroke="currentColor" stroke-width="1.6"/></svg>`,
    reply: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M9 14L4 9l5-5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h10a6 6 0 0 1 0 12h-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    menu: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M7 12h10M10 17h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    chevronDown: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    chevronUp: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M6 15l6-6 6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    chevronsLeft: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M11 7l-5 5 5 5M18 7l-5 5 5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    compose: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 17.5V20h2.5L18 8.5 15.5 6 4 17.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M13.8 7.7l2.5 2.5" stroke="currentColor" stroke-width="1.6"/></svg>`,
    filter: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M4 6h16M4 12h11M4 18h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    disguise: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" stroke-width="1.6"/><path d="M8 14c1.2 1.4 2.5 2 4 2s2.8-.6 4-2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="9" cy="10" r="1" fill="currentColor"/><circle cx="15" cy="10" r="1" fill="currentColor"/></svg>`,
    aitable: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="4" y="4.5" width="16" height="15" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M4 9.5h16M9.6 9.5v10M15.4 9.5v10" stroke="currentColor" stroke-width="1.7"/></svg>`,
    aimic: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="9" y="3.5" width="6" height="11" rx="3" stroke="currentColor" stroke-width="1.7"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    monitor: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="3.5" y="5" width="17" height="12" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M9 20.5h6M12 17v3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    at: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="1.6"/><path d="M15.2 8.8v4.4a2.4 2.4 0 0 0 4.8 0V12a8 8 0 1 0-3.4 6.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    rocket: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2.5c0 0-7 4.5-7 11.5 0 2.5 1.5 5 3 6.5l4-3 4 3c1.5-1.5 3-4 3-6.5 0-7-7-11.5-7-11.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="11" r="1.5" fill="currentColor"/></svg>`,
    trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14Z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    moon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 1 0 9.5 9.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.6"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    heartOutline: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M8 11V20H6a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h2Zm0 0 3.2-6.2A2 2 0 0 1 13 3.6V8h5.2a2 2 0 0 1 1.96 2.4l-1.2 6A2 2 0 0 1 17 18h-9" stroke="currentColor" stroke-width="1.6"/></svg>`,
    heartFilled: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 14.36 2 11.28 2 7.5 2 4.42 4.42 2 7.5 2c1.74 0 3.41.81 4.5 2.09C13.09 2.81 14.76 2 16.5 2 19.58 2 22 4.42 22 7.5c0 3.78-3.4 6.86-8.55 12.54L12 21.35Z"/></svg>`,
    scrollTop: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M6 15l6-6 6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    bookmarkFill: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 3.5h10A1.2 1.2 0 0 1 18.2 4.7v14.8c0 .9-1 1.4-1.7.9L12 16.9l-4.5 3.5c-.7.5-1.7 0-1.7-.9V4.7A1.2 1.2 0 0 1 7 3.5Z"/></svg>`
  };
  ICONS$1.chat = ICONS$1.msg;
  ICONS$1.list = ICONS$1.msg;
  ICONS$1.calendar = ICONS$1.cal;
  ICONS$1.worktable = ICONS$1.work;
  ICONS$1.cloud = ICONS$1.doc;
  ICONS$1.wiki = ICONS$1.doc;
  ICONS$1.task = ICONS$1.todo;
  ICONS$1.contacts = ICONS$1.book;
  ICONS$1.project = ICONS$1.proj;
  ICONS$1.chat = ICONS$1.msg;
  ICONS$1.list = ICONS$1.msg;
  ICONS$1.calendar = ICONS$1.cal;
  ICONS$1.worktable = ICONS$1.work;
  ICONS$1.cloud = ICONS$1.doc;
  ICONS$1.wiki = ICONS$1.doc;
  ICONS$1.task = ICONS$1.todo;
  ICONS$1.contacts = ICONS$1.book;
  ICONS$1.project = ICONS$1.proj;
  ICONS$1.msgFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 4c-4.7 0-8.4 3-8.4 7 0 2.2 1.1 4.2 2.9 5.5l-.6 3 3.5-1.7c.8.2 1.7.3 2.6.3 4.7 0 8.4-3 8.4-7S16.7 4 12 4Z"/></svg>`;
  ICONS$1.bellFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a6.2 6.2 0 0 0-6.2 6.2v2.9l-1.5 2.8c-.4.7.1 1.6 1 1.6h13.4c.9 0 1.4-.9 1-1.6l-1.5-2.8V9.2A6.2 6.2 0 0 0 12 3Z"/><path d="M9.7 18.6a2.4 2.4 0 0 0 4.6 0h-4.6Z"/></svg>`;
  ICONS$1.mailFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M4 7A2.5 2.5 0 0 1 6.5 4.5h11A2.5 2.5 0 0 1 20 7v.5l-8 4.4-8-4.4V7Z"/><path d="M4 9.9v7.1a2.5 2.5 0 0 0 2.5 2.5h11a2.5 2.5 0 0 0 2.5-2.5V9.9l-7.5 4.1a1 1 0 0 1-1 0L4 9.9Z"/></svg>`;
  ICONS$1.usersFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8.4" r="3.3"/><path d="M3.3 18.6c.4-3 2.8-5 5.7-5s5.3 2 5.7 5l.1.7H3.2l.1-.7Z"/><circle cx="16.9" cy="9.2" r="2.5"/><path d="M16.6 13.8c2.3.3 4 2 4.3 4.3l.1.7h-4.4l-.1-.7c-.2-1.7-1-3.2-2.2-4.1.5-.2 1-.2 1.6-.2h.7Z"/></svg>`;
  ICONS$1.docFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 3h7.3L19 8.2V20a1 1 0 0 1-1 1H6.5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M13.8 3.4V8.2h4.8L13.8 3.4Z" fill="#FFFFFF" opacity=".4"/></svg>`;
  ICONS$1.aitableFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/></svg>`;
  ICONS$1.aimicFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="9.2" y="3.2" width="5.6" height="10.2" rx="2.8"/><path d="M6 11.6a6 6 0 0 0 12 0h-1.9a4.1 4.1 0 0 1-8.2 0H6Z"/><rect x="11.1" y="17.6" width="1.8" height="3.2" rx=".9"/></svg>`;
  ICONS$1.workFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M9.2 5.4c0-.8.6-1.4 1.4-1.4h2.8c.8 0 1.4.6 1.4 1.4V7h3.7A1.5 1.5 0 0 1 20 8.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18V8.5A1.5 1.5 0 0 1 5.5 7h3.7V5.4ZM10.9 7h2.2V5.7h-2.2V7Z"/></svg>`;
  ICONS$1.bookFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M5 4.2A1.7 1.7 0 0 1 6.7 2.5h10.6A1.7 1.7 0 0 1 19 4.2v15.6a1.7 1.7 0 0 1-1.7 1.7H6.7A1.7 1.7 0 0 1 5 19.8V4.2Z"/><circle cx="12" cy="9.4" r="2.1" fill="#FFFFFF" opacity=".92"/><path d="M8.6 16.6c.4-1.7 1.8-2.7 3.4-2.7s3 1 3.4 2.7l.1.4H8.5l.1-.4Z" fill="#FFFFFF" opacity=".92"/></svg>`;
  ICONS$1.meetFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="3.4" y="6.4" width="12.2" height="11.2" rx="2"/><path d="M15.6 10.6l3.9-2.3a.8.8 0 0 1 1.2.7v6a.8.8 0 0 1-1.2.7l-3.9-2.3v-2.8Z"/></svg>`;
  ICONS$1.calFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 3.6c0-.6.4-1 1-1s1 .4 1 1V5h6V3.6c0-.6.4-1 1-1s1 .4 1 1V5h.5A1.5 1.5 0 0 1 20 6.5V9H4V6.5A1.5 1.5 0 0 1 5.5 5H7V3.6Z"/><path d="M4 10.5h16v8A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-8Z"/></svg>`;
  ICONS$1.todoFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="16" height="16" rx="3.2"/><path d="M8.4 12.2l2.5 2.5 4.9-5" stroke="#FFFFFF" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  ICONS$1.plusFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="8.6"/><path d="M12 8.2v7.6M8.2 12h7.6" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  ICONS$1.fileFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 3h7.3L19 8.2V20a1 1 0 0 1-1 1H6.5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M13.8 3.4V8.2h4.8L13.8 3.4Z" fill="#FFFFFF" opacity=".4"/><path d="M8.6 12.4h6.8M8.6 15.6h6.8" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round"/></svg>`;
  ICONS$1.sparkFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l1.7 5.1L19 9.8l-5.3 1.7L12 16.6l-1.7-5.1L5 9.8l5.3-1.7L12 3Z"/><path d="M18.6 14.6l.9 2.5 2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9.9-2.5Z"/></svg>`;
  ICONS$1.diskFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7.2 18.5a4.4 4.4 0 0 1-.7-8.7 5.4 5.4 0 0 1 10.5-1 4.7 4.7 0 0 1-.6 9.7H7.2Z"/></svg>`;
  ICONS$1.appsFill = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="7" cy="7" r="2.4"/><circle cx="17" cy="7" r="2.4"/><circle cx="7" cy="17" r="2.4"/><circle cx="17" cy="17" r="2.4"/></svg>`;
  var X_EXTRAS = {
    eyes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8" fill="currentColor" stroke="none"/></svg>',
    swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h11M4 7l3-3M4 7l3 3"/><path d="M20 17H9M20 17l-3-3M20 17l-3 3"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="6.5" width="12" height="11" rx="2"/><path d="m15.5 10 5-2.5v9L15.5 14"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m6 17 4-4 3 3 3-4 4 5"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 12h14M12 5l7 7-7 7"/></svg>',
    chevrons: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 6 5 12l6 6M19 6l-6 6 6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 12.5l5 5L20 6.5"/></svg>',
    repost: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l3 3-3 3"/><path d="M3 13V9a2 2 0 0 1 2-2h15"/><path d="M7 21l-3-3 3-3"/><path d="M21 11v4a2 2 0 0 1-2 2H4"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.5 6.5l9 5.5-9 5.5z"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z"/></svg>',
    verified: '<svg class="im-verified" viewBox="0 0 24 24" fill="currentColor" aria-label="已认证"><path d="M12 2l2.4 1.8 2.6-.5.9 2.4 2.6.8-1 2.5 1.5 3-1.5 3 1 2.5-2.6.8-.9 2.4-2.6-.5L12 22l-2.4-1.8-2.6.5-.9-2.4-2.6-.8 1-2.5L3 12l1.5-3-1-2.5 2.6-.8.9-2.4 2.6.5z"/><path d="M9.5 12l1.8 1.8 3.4-3.6" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    sortDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5v11M4 11l4 5 4-5"/><path d="M16 19V8M12 13l4-5 4 5"/></svg>',
    imageOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"/><path d="M10.41 10.41a2 2 0 1 0 2.83 2.83"/><path d="M13.5 13.5 6 21h12a2 2 0 0 0 2-2V9.5"/><path d="M4 16.5 4 5a2 2 0 0 1 2-2h10.5"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
  };
  var ICONS = { ...ICONS$1, ...X_EXTRAS };
  if (!ICONS.wiki) ICONS.wiki = ICONS.doc;
  if (!("user" in ICONS)) ICONS.user = ICONS.users;
  if (!ICONS.mic) ICONS.mic = ICONS.aimic;
  if (!ICONS.video) ICONS.video = ICONS.cam;
  var FEISHU_ICONS = {
    // 飞书消息：经典双向圆角气泡
    msg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5C4 7.4 7.6 4 12 4s8 3.4 8 7.5c0 4.1-3.6 7.5-8 7.5-1.2 0-2.3-.3-3.4-.8L4 19.5l1.2-4.1C4.5 14.3 4 12.9 4 11.5Z"/></svg>`,
    // 飞书云文档：带折角的 Docs 蓝调风格文档
    doc: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h8.5L19 8v12a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V5A1.5 1.5 0 0 1 6 3.5Z"/><path d="M14 3.5V8h4.5"/><path d="M8.5 12.5h7M8.5 16.5h4.5"/></svg>`,
    // 飞书 Pin：45度斜角金属大头针图钉
    pin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4.5l4.5 4.5-1.8 1.8-1.2-.5-3.5 3.5.5 2.5-1.5 1.5-3.5-3.5-3.5 3.5-1-1 3.5-3.5-3.5-3.5 1.5-1.5 2.5.5 3.5-3.5-.5-1.2L15 4.5Z"/><path d="M14 10l-4-4"/></svg>`,
    // 飞书通知：圆润铃铛
    bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16.5h12l-1.2-2.5a6 6 0 0 1-.8-3V9a5 5 0 1 0-10 0v2c0 1.1-.3 2.1-.8 3L6 16.5Z"/><path d="M10 18.5a2 2 0 0 0 4 0"/></svg>`,
    // 飞书提及 @
    at: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.5"/><path d="M15.5 8.5v4.5a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.6 7"/></svg>`,
    // 飞书书签 / 收藏
    bookmark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h12a1 1 0 0 1 1 1v15.5l-7-4-7 4V5a1 1 0 0 1 1-1Z"/></svg>`,
    // 飞书工作台：4个大小圆点
    work: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="7" cy="7" r="3.2"/><circle cx="17" cy="7" r="3.2"/><circle cx="7" cy="17" r="3.2"/><circle cx="17" cy="17" r="3.2"/></svg>`,
    // 飞书日历
    cal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v3.5M16 3v3.5M3.5 10h17"/></svg>`,
    // 飞书任务
    todo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>`,
    // 飞书通讯录
    user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.8"/><path d="M4.5 19.5a7.5 7.5 0 0 1 15 0"/></svg>`,
    // 飞书知识库
    wiki: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg>`,
    grid: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="5" r="2"/><circle cx="12" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="12" cy="19" r="2"/><circle cx="19" cy="19" r="2"/></svg>`
  };
  var DINGTALK_ICONS = {
    // 钉钉消息：方圆角气泡，左下带尖嘴
    msg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6A2.5 2.5 0 0 1 7 3.5h10A2.5 2.5 0 0 1 19.5 6v8a2.5 2.5 0 0 1-2.5 2.5H9.5L5 20v-4.5A2.5 2.5 0 0 1 4.5 14V6Z"/></svg>`,
    // 钉钉文档：折角带横线
    doc: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h7.5l5 5V20a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V5A1.5 1.5 0 0 1 6 3.5Z"/><path d="M13.5 3.5V8.5h5"/><path d="M8 13h8M8 16.5h5"/></svg>`,
    // 钉钉 DING / Pin：大头针与闪电结合体
    pin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3.5M8 7.5a4.5 4.5 0 1 1 9 0c0 3.2-4.5 4.8-4.5 7.5"/><circle cx="12" cy="19.5" r="1.5" fill="currentColor"/></svg>`,
    // 钉钉通知
    bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16.5h12l-1.2-2.2a6.5 6.5 0 0 1-.8-3.3V9a4 4 0 1 0-8 0v1.5c0 1.16-.28 2.3-.8 3.3L6 16.5Z"/><path d="M10 18.5a2 2 0 0 0 4 0"/></svg>`,
    // 钉钉提及 @
    at: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M15.2 8.8v4.4a2.4 2.4 0 0 0 4.8 0V12a8 8 0 1 0-3.4 6.6"/></svg>`,
    // 钉钉收藏
    bookmark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z"/></svg>`,
    // 钉钉工作台：4个带圆角的小方块
    work: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>`,
    // 钉钉通讯录：名片夹
    book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 8.5h6M9 12.5h4"/></svg>`,
    cal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3.5v3M16 3.5v3M4 9.5h16"/></svg>`,
    todo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="4.5" width="15" height="15" rx="2"/><path d="M8 12l2.8 2.8 5.4-5.6"/></svg>`
  };
  var WECOM_ICONS = {
    // 企微消息：饱满实心双气泡
    msg: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.8C6.8 3.8 2.6 7.4 2.6 11.8c0 2.5 1.4 4.8 3.5 6.2l-.8 3.3 3.9-1.7c.9.2 1.8.3 2.8.3 5.2 0 9.4-3.6 9.4-8.1s-4.2-8-9.4-8Z"/></svg>`,
    // 企微文档：实心折角白边文档
    doc: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5.5 3h8.3L19.5 8.5V20a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 20V4.5A1.5 1.5 0 0 1 5.5 3Z"/><path d="M13.8 3.5v5h5L13.8 3.5Z" fill="#FFFFFF" opacity=".4"/><path d="M7.5 12h7a1 1 0 1 1 0 2h-7a1 1 0 1 1 0-2Zm0 3.5h5a1 1 0 1 1 0 2h-5a1 1 0 1 1 0-2Z" fill="#FFFFFF" opacity=".6"/></svg>`,
    // 企微 Pin / 图钉
    pin: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 4.5l3.5 3.5-1.5 1.5-1-.4-2.8 2.8.4 2-1.2 1.2-3-3-3 3-1-1 3-3-3-3 1.2-1.2 2 .4 2.8-2.8-.4-1L16 4.5Z"/><circle cx="7" cy="17" r="1.5"/></svg>`,
    // 企微通知：实心铃铛
    bell: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a6.2 6.2 0 0 0-6.2 6.2v2.9l-1.5 2.8c-.4.7.1 1.6 1 1.6h13.4c.9 0 1.4-.9 1-1.6l-1.5-2.8V9.2A6.2 6.2 0 0 0 12 3Z"/><path d="M9.7 18.6a2.4 2.4 0 0 0 4.6 0h-4.6Z"/></svg>`,
    // 企微提及 @
    at: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M15.2 8.8v4.4a2.4 2.4 0 0 0 4.8 0V12a8 8 0 1 0-3.4 6.6"/></svg>`,
    // 企微收藏
    bookmark: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 3.5h10A1.2 1.2 0 0 1 18.2 4.7v14.8c0 .9-1 1.4-1.7.9L12 16.9l-4.5 3.5c-.7.5-1.7 0-1.7-.9V4.7A1.2 1.2 0 0 1 7 3.5Z"/></svg>`,
    // 企微工作台：实心公文包
    work: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.2 4.8c0-.8.6-1.4 1.4-1.4h2.8c.8 0 1.4.6 1.4 1.4V6.5h4.2A1.5 1.5 0 0 1 20.5 8V18a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 18V8A1.5 1.5 0 0 1 5 6.5h4.2V4.8ZM11 6.5h2V5.2h-2V6.5Z"/><rect x="8.5" y="11" width="7" height="2" rx="1" fill="#FFFFFF" opacity=".6"/></svg>`,
    // 企微通讯录：经典双人实心剪影
    book: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8.2" r="3.2"/><path d="M3.2 18.5c.4-3 2.8-5 5.8-5s5.4 2 5.8 5l.1.5H3.1l.1-.5Z"/><circle cx="16.8" cy="9" r="2.4"/><path d="M16.5 13.8c2.2.3 3.9 2 4.2 4.2l.1.7h-4.2l-.1-.7c-.2-1.7-1-3.2-2.2-4.1.5-.2 1-.2 1.5-.2h.7Z"/></svg>`,
    // 企微微盘
    disk: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.5L3.8 8v8l8.2 4.5 8.2-4.5V8L12 3.5ZM5.8 9l6.2 3.4L18.2 9 12 5.6 5.8 9Z"/></svg>`,
    file: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 3h7.3L19 8.2V20a1 1 0 0 1-1 1H6.5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M13.8 3.4V8.2h4.8L13.8 3.4Z" fill="#FFFFFF" opacity=".4"/></svg>`,
    spark: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l1.8 5.4L19 10.2l-5.2 1.8L12 17.5l-1.8-5.5L5 10.2l5.2-1.8L12 3Z"/></svg>`,
    apps: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="7" cy="7" r="2.2"/><circle cx="17" cy="7" r="2.2"/><circle cx="7" cy="17" r="2.2"/><circle cx="17" cy="17" r="2.2"/></svg>`
  };
  function getThemeIcon(themeId, key) {
    if (themeId === "feishu" && FEISHU_ICONS[key]) {
      return FEISHU_ICONS[key];
    }
    if (themeId === "wecom" && (WECOM_ICONS[key] || ICONS[`${key}Fill`])) {
      return WECOM_ICONS[key] || ICONS[`${key}Fill`];
    }
    if (themeId === "dingtalk" && DINGTALK_ICONS[key]) {
      return DINGTALK_ICONS[key];
    }
    return ICONS[key] || ICONS.doc;
  }

  // src/themes/shared/styles.js
  var CSS_CONVERSATION = `
html.im-theme .im-has-native-editor>.im-composer{display:none!important}
html.im-theme .im-native-comment-dock{flex:none;position:relative;z-index:45;background:#fff;color:#1f2329;padding:8px 20px 16px;min-height:76px;overflow:visible;color-scheme:light;}
.im-native-comment-caption{display:flex;align-items:center;gap:12px;font:12px/20px "Microsoft YaHei",sans-serif;color:#8f959e;margin-bottom:7px}
.im-native-comment-caption>span{flex:1}.im-native-comment-caption button{border:0;background:none;color:#4e6ef2;cursor:pointer;font:inherit;padding:0}
.im-reply-preview{font:12px/18px "Microsoft YaHei",sans-serif;color:#4e6ef2;background:#f0f4ff;border-left:2px solid #4e6ef2;padding:4px 8px;border-radius:4px;margin:2px 0 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.im-native-comment-warning{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff2f0;border:1px solid #ffccc7;color:#cf1322;border-radius:6px;padding:6px 10px;margin:0 0 8px;font:12px/18px "Microsoft YaHei",sans-serif}
.im-warning-fallback-btn{border:1px solid #ff7875;background:#fff;color:#cf1322;border-radius:4px;padding:2px 8px;cursor:pointer;font:inherit;flex:none}
.im-native-publish-status{display:flex;align-items:center;justify-content:space-between;gap:10px;border-radius:6px;padding:5px 10px;margin:0 0 8px;font:12px/18px "Microsoft YaHei",sans-serif;border:1px solid #d6e4ff;background:#f0f5ff;color:#1d39c4}
.im-native-publish-status[hidden]{display:none!important}
.im-native-publish-status[data-publish-status="confirmed"]{border-color:#b7eb8f;background:#f6ffed;color:#389e0d}
.im-native-publish-status[data-publish-status="rejected"],.im-native-publish-status[data-publish-status="failed"],.im-native-publish-status[data-publish-status="blocked"]{border-color:#ffccc7;background:#fff2f0;color:#cf1322}
.im-publish-retry-btn{border:1px solid currentColor;background:#fff;color:inherit;border-radius:4px;padding:2px 8px;cursor:pointer;font:inherit;flex:none}
.im-comments-pagination{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin:10px 14px 16px;padding:8px 12px;border-radius:8px;border:1px solid var(--im-border,#e6e8eb);background:var(--im-card,#fff);font:12px/18px "Microsoft YaHei",sans-serif;color:var(--im-text-2,#4a4f5c)}
.im-pagination-meta{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0}
.im-pagination-label{font-weight:500;color:var(--im-text,#1a1d24)}
.im-pagination-status{color:var(--im-text-3,#8a8f99)}
.im-comments-pagination[data-pagination-status="error"] .im-pagination-status,.im-comments-pagination[data-pagination-status="timeout"] .im-pagination-status{color:#cf1322}
.im-pagination-btn,.im-comment-thread-more{border:1px solid #4e6ef2;background:#f0f4ff;color:#4e6ef2;border-radius:6px;padding:4px 12px;cursor:pointer;font:12px/18px "Microsoft YaHei",sans-serif;flex:none}
.im-pagination-btn:disabled,.im-comment-thread-more:disabled{opacity:.5;cursor:default}
.im-root-retry-btn,.im-comment-thread-more.im-retry-btn{border-color:#ff7875;background:#fff2f0;color:#cf1322}
.im-comment-quote{font-size:12px;line-height:1.5;color:var(--im-text-2,#646a73);background:var(--im-hover,#f2f3f5);border-left:2px solid var(--im-accent,#4e6ef2);padding:4px 8px;border-radius:0 6px 6px 0;margin-bottom:6px;overflow-wrap:anywhere}
.im-part-switcher{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:8px}
.im-part-btn{border:1px solid #dcdfe5;background:#f7f8fa;color:#1f2329;border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer}
.im-part-btn.is-active{border-color:#4e6ef2;background:#eef2ff;color:#4e6ef2;font-weight:500}
.im-player-fallback-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;background:#1f2329;color:#fff;font-size:12px;border-radius:8px;margin-top:8px}
.im-player-fallback-bar button{border:0;border-radius:4px;background:#4e6ef2;color:#fff;padding:4px 10px;cursor:pointer;font:inherit}
html.im-theme .im-colleague-view{position:absolute;inset:0;z-index:90;display:flex;flex-direction:column;background:#fff;color:#1f2329;min-height:0;color-scheme:light}
.im-colleague-view>header{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #eff0f2;padding:14px 24px;min-height:66px;flex:none}
.im-colleague-view>header>div{display:flex;align-items:center;gap:12px}.im-colleague-view>header strong{font-size:16px;font-weight:500}
.im-local-badge{display:inline-flex;align-items:center;padding:1px 6px;border-radius:4px;font-size:11px;line-height:16px;font-weight:500;color:#4e6ef2;background:#eef2ff;border:1px solid #d6e4ff;vertical-align:middle}
.im-colleague-author .im-local-badge{margin:0 6px}
.im-colleague-storage-banner{display:flex;align-items:center;gap:8px;padding:8px 20px;background:#fffbe6;border-bottom:1px solid #ffe58f;color:#ad6800;font:12px/18px "Microsoft YaHei",sans-serif;flex:none}
.im-colleague-storage-banner[hidden]{display:none!important}
.im-colleague-close{border:0;background:transparent;font-size:28px;color:#767d87;cursor:pointer}
.im-colleague-history{flex:1;min-height:0;overflow:auto;padding:24px}
.im-colleague-message{display:flex;gap:12px;align-items:flex-start;margin-bottom:22px}.im-colleague-message>div{max-width:78%;min-width:0}
.im-colleague-author{font-size:13px;line-height:22px;color:#8f959e;margin-bottom:6px}.im-colleague-author time{margin-left:8px;font-size:12px}
.im-colleague-bubble{border-radius:3px 12px 12px 12px;background:#eeefee;padding:12px 16px;line-height:1.65;overflow-wrap:anywhere;font-size:15px}
.im-colleague-message.me{flex-direction:row-reverse}.im-colleague-message.me .im-colleague-author{text-align:right}.im-colleague-message.me .im-colleague-bubble{background:#d6e4ff;border-radius:12px 3px 12px 12px}
.im-colleague-compose{border:1px solid #dcdfe5;border-radius:12px;margin:0 20px 18px;padding:14px;flex:none}
.im-colleague-compose textarea{display:block;box-sizing:border-box;width:100%;min-height:72px;max-height:180px;resize:vertical;border:0;outline:0;background:#fff;color:#1f2329;font:14px/1.65 "Microsoft YaHei",sans-serif}
.im-colleague-compose>div{display:flex;align-items:center;justify-content:space-between}.im-colleague-compose small{font-size:12px;color:#a2a7af}
.im-colleague-compose button{border:0;border-radius:6px;background:#4e6ef2;color:#fff;padding:7px 19px;cursor:pointer}
.im-colleague-close{min-width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px}
.im-colleague-close:hover{background:var(--im-hover,#f2f3f5)}
.im-narrow-back-btn{display:none;flex-shrink:0}
.im-chat-head-main{flex:1;min-width:0}
.im-chat-titles{flex:1;min-width:0}
.im-chat-title-row{min-width:0;overflow:hidden}
.im-titlebar-left{display:flex;align-items:center;gap:8px;min-width:0}
.im-titlebar-right{display:flex;align-items:center;gap:6px;margin-left:auto}
.im-titlebar-btn{height:26px;padding:0 8px;border:1px solid var(--im-border,#e6e8eb);border-radius:6px;background:transparent;color:var(--im-text-2,#4a4f5c);font-size:12px;cursor:pointer}
html.im-theme.im-dark .im-colleague-view{background:var(--im-bg,#14161b);color:var(--im-text,#e8eaed);color-scheme:dark}
html.im-theme.im-dark .im-colleague-view>header{background:var(--im-bg,#14161b);border-bottom-color:var(--im-border,#2a2e36)}
html.im-theme.im-dark .im-colleague-close{color:var(--im-text-2,#b0b4be)}
html.im-theme.im-dark .im-colleague-close:hover{background:var(--im-hover,#22262e);color:var(--im-text,#e8eaed)}
html.im-theme.im-dark .im-colleague-history{background:var(--im-chat-bg,#0f1115)}
html.im-theme.im-dark .im-colleague-author{color:var(--im-text-3,#8a8f99)}
html.im-theme.im-dark .im-colleague-bubble{background:var(--im-bubble-other,#1e222a);color:var(--im-text,#e8eaed)}
html.im-theme.im-dark .im-colleague-message.me .im-colleague-bubble{background:var(--im-bubble-me,#1a3358);color:var(--im-text,#e8eaed)}
html.im-theme.im-dark .im-colleague-compose{border-color:var(--im-border,#2a2e36);background:var(--im-bg,#14161b)}
html.im-theme.im-dark .im-colleague-compose textarea{background:transparent;color:var(--im-text,#e8eaed)}
html.im-theme.im-dark .im-colleague-compose small{color:var(--im-text-3,#8a8f99)}
html.im-theme.im-dark .im-colleague-storage-banner{background:#2b2310;border-bottom-color:#614700;color:#ffd666}
html.im-theme.im-dark .im-local-badge{color:#8ab4ff;background:#1b2a4a;border-color:#2f4b82}
html.im-theme .im-conv:focus-visible,
html.im-theme .im-rail-item:focus-visible,
html.im-theme .im-icon-btn:focus-visible,
html.im-theme .im-titlebar .t-btn:focus-visible,
html.im-theme .im-titlebar-btn:focus-visible,
html.im-theme .im-chip:focus-visible,
html.im-theme .im-colleague-close:focus-visible,
html.im-theme .im-narrow-back-btn:focus-visible,
html.im-theme .im-detail-back:focus-visible,
html.im-theme .xim-skin-item:focus-visible,
html.im-theme .im-comment-thread-close:focus-visible,
html.im-theme .im-msg-bubble a:focus-visible,
html.im-theme .im-item-open:focus-visible{outline:2px solid var(--im-accent,#1a87ff);outline-offset:-2px}
@media(max-width:1000px){
  html.im-theme.im-skin-lock.im-topic-open .im-narrow-back-btn{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px}
  html.im-theme.im-skin-lock .im-chat-panel{left:var(--im-nav)!important;right:0!important;width:calc(100% - var(--im-nav))!important}
  html.im-theme.im-skin-lock .im-chat-header,
  html.im-theme.im-skin-lock .im-chat-head{padding:0 12px;gap:8px}
  html.im-theme.im-skin-lock .im-colleague-view>header{padding:12px 14px;min-height:56px}
  html.im-theme.im-skin-lock .im-list-resizer{display:none!important}
}
`;
  var CSS_SEARCH = `
html.im-theme .im-rail-head {position:relative;}
html.im-theme .im-create-trigger {position:absolute;right:16px;top:8px;width:28px;height:28px;border:2px solid #5b6068;border-radius:50%;background:transparent;color:#454a52;font:26px/22px Arial;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;}
html.im-theme .im-create-trigger:hover,html.im-theme .im-create-trigger[aria-expanded="true"]{background:#c7d0df;}
html.im-theme .im-search-launcher{display:flex;align-items:center;gap:9px;box-sizing:border-box;width:calc(100% - 24px);margin:2px 12px 14px;padding:10px 12px;min-height:40px;border:1px solid #bcc5d2;border-radius:10px;background:rgba(108,126,152,.16);box-shadow:inset 0 1px 2px #00000006;color:#24272d;font-family:inherit;font-size:14px;line-height:20px;text-align:left;cursor:pointer;white-space:nowrap;}
html.im-theme [data-open-search]{padding:10px 18px;border:1px solid #dce1ee;background:#f3f6ff;border-radius:8px;color:#4e6ef2;font:inherit;cursor:pointer;}
html.im-theme .im-search-launcher svg{width:20px;height:20px;flex-shrink:0;}
.im-create-menu{position:fixed;z-index:100060;min-width:230px;padding:8px;background:#fff;border:1px solid #e4e5e8;border-radius:10px;box-shadow:0 7px 28px #1f232922;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;color:#1f2329;}
.im-create-menu a{display:flex;align-items:center;gap:14px;padding:12px 16px;border-radius:6px;color:inherit;text-decoration:none;}
.im-create-menu a:hover,.im-create-menu a:focus-visible{background:#f2f3f5;outline:none;}
.im-create-menu svg{height:23px;width:23px;color:#686d77;}
.im-search-view{position:fixed;inset:0;z-index:100050;display:flex;flex-direction:column;background:#f6f7f9;color:#1f2329;color-scheme:light;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;}
.im-search-view *{box-sizing:border-box;}
.im-search-view button,.im-search-view input{font:inherit;}
.im-search-view button{cursor:pointer;color:inherit;background:transparent;border:0;padding:7px 14px;}
.im-search-view button:disabled{opacity:.4;cursor:default;}
.im-search-view button:focus-visible,.im-search-result:focus-visible{outline:2px solid #4e6ef2;outline-offset:-2px;}
.im-search-top{background:#fff;padding:24px 24px 18px;flex-shrink:0;}
.im-search-form{display:flex;align-items:center;gap:16px;}
.im-search-input-wrap{border:1px solid #d9dce1;border-radius:30px;display:flex;align-items:center;gap:12px;padding:6px 18px;flex:1;min-width:0;height:52px;}
.im-search-input-wrap:focus-within{border-color:#7890ef;}
.im-search-input-wrap svg{width:24px;height:24px;color:#8f959e;flex-shrink:0;}
.im-search-query{min-width:0;width:100%;border:0;outline:0!important;background:transparent;color:inherit;font-size:19px!important;}
.im-search-input-wrap button{color:#8f959e;white-space:nowrap;padding:4px;}
.im-search-view .im-search-close{font:32px/1 Arial;color:#777d86;padding:4px 10px;}
.im-search-view .im-search-submit{color:#4e6ef2;padding:8px;}
.im-search-toolbar{display:flex;align-items:center;gap:12px;margin-top:16px;}
.im-search-tabs{display:flex;gap:10px;flex:1;}
.im-search-tabs button{border-radius:24px;background:#f3f4f5;padding:8px 18px;}
.im-search-tabs button[aria-selected="true"]{color:#345eea;background:#eaf0ff;}
.im-search-filter{display:flex;align-items:center;gap:5px;color:#747b86!important;}
.im-search-filter svg{width:20px;height:20px;}
.im-search-native-btn{color:#747b86!important;padding:6px 10px;border-radius:6px;white-space:nowrap;}.im-search-native-btn:hover{background:#f3f4f5;color:#1f2329!important;}
.im-search-filters{margin-top:14px;padding-top:12px;border-top:1px solid #eff0f2;}
.im-search-filters[hidden]{display:none;}
.im-search-filters button.active,.im-search-filters button:hover{background:#edf1ff;color:#4e6ef2;border-radius:6px;}
.im-search-results{overflow-y:auto;flex:1;min-height:0;padding:20px 24px 28px;scrollbar-gutter:stable;}
.im-search-results h2{font-size:16px;font-weight:500;margin:0 0 14px;}
.im-search-section{display:flex;flex-direction:column;gap:10px;margin-bottom:24px;}
.im-search-result{display:flex;align-items:flex-start;gap:22px;padding:19px 24px;background:#fff;border-radius:12px;text-decoration:none!important;color:inherit!important;min-width:0;}
.im-search-result:hover{box-shadow:inset 0 0 0 1px #d6dff5;background:#fefeff;}
.im-search-document-icon,.im-search-group-icon{display:flex;align-items:center;justify-content:center;flex:0 0 32px;margin-top:3px;color:#4d6cf4;}
.im-search-document-icon svg{width:28px;height:34px;}
.im-search-group-icon svg{width:30px;height:30px;}
.im-search-result-copy{min-width:0;display:flex;flex-direction:column;gap:5px;}
.im-search-result-title{font-size:18px;line-height:1.55;overflow-wrap:anywhere;}
.im-search-result-meta{color:#9096a0;font-size:15px;line-height:1.6;overflow-wrap:anywhere;}
.im-search-view mark{background:#f8e8a9;color:inherit;padding:0;}
.im-search-pages{display:flex;gap:20px;align-items:center;justify-content:center;color:#737984;}
.im-search-pages button{background:#fff;border-radius:8px;}
.im-search-empty{padding:60px 20px;text-align:center;color:#8f959e;}
.im-search-empty button{color:#4e6ef2;margin-top:16px;}
.im-search-footer{background:#fff;border-top:1px solid #eff0f2;display:flex;justify-content:flex-end;gap:24px;color:#969ca5;padding:8px 26px;font-size:12px;}
html[data-xim-dark="1"] .im-create-menu{background:#292c31;color:#e2e5e9;}
@media(max-width:700px){.im-search-top{padding:16px 12px;}.im-search-results{padding:16px 12px;}.im-search-result{padding:16px;gap:12px;}.im-search-result-title{font-size:16px;}.im-search-result-meta{font-size:13px;}.im-search-form{gap:4px;}.im-search-tabs{gap:6px;}.im-search-tabs button{padding:7px 12px;}}
`;
  var CSS_DD = String.raw`
  /* ---------- Token ---------- */
  .__ROOT_CLASS__ {
    color-scheme: light !important;
    --im-blue: #1A87FF;
    --im-blue-hover: #0A6FE0;
    --im-blue-soft: #E8F3FF;
    --im-blue-chip: #D6EBFF;
    --im-title: #1A87FF;
    --im-accent: #1A87FF;
    --im-accent-soft: #E8F3FF;
    --im-nav2-bg: #FFFFFF;
    --im-nav2-border: #E6E8EB;
    --im-text: #1A1D24;
    --im-text-2: #4A4F5C;
    --im-text-3: #8A8F99;
    --im-text-4: #B0B4BE;
    --im-bg: #FFFFFF;
    --im-chat-bg: #F5F7FB;
    --im-hover: #ECF0F7;
    --im-active: #E4EAF5;
    --im-bubble-other: #FFFFFF;
    --im-bubble-me: #D4E5FF;
    --im-border: #E6E8EB;
    --im-border-strong: #D5D8DE;
    --im-danger: #FF4D4F;
    --im-rail-bg: #F3F4F6;
    --im-strip-bg: transparent;
    --im-nav: __RAIL_WIDTH__px;
    --im-nav2w: 0px;
    --im-strip: __STRIP_WIDTH__px;
    --im-list: __LIST_WIDTH__px;
    --im-header-h: __TITLEBAR_HEIGHT__px;
    --im-font: "PingFang SC", "Microsoft YaHei", "Helvetica Neue", Inter, -apple-system, BlinkMacSystemFont, sans-serif;
    --radius: 8px;

    --primary: var(--im-text);
    --primary-medium: var(--im-text-2);
    --primary-low: var(--im-text-3);
    --secondary: var(--im-bg);
    --tertiary: var(--im-accent);
    --header_background: #FFFFFF;
    --header_primary: var(--im-text);
    --d-hover: var(--im-hover);
  }

  /* 整站写死光明：覆盖系统/站点暗色偏好 */
  html.__ROOT_CLASS__,
  html.__ROOT_CLASS__ body {
    color-scheme: light !important;
  }

  /* ---------- 字体与基础 ---------- */
  .__ROOT_CLASS__ body { font-family: var(--im-font) !important; }

  /* 站点无全局 border-box：自绘面板统一盒模型，否则 padding 会加宽导致互相堆叠 */
  .im-rail, .im-rail *,
  .im-strip, .im-strip *,
  .im-list-panel, .im-list-panel *,
  .im-chat-panel, .im-chat-panel *,
  .im-mode-fab { box-sizing: border-box; }

  /* ---------- 顶栏视觉隐藏（保留 DOM，供 user-menu 挂载/点击） ---------- */
  .__ROOT_CLASS__ .d-header-wrap,
  .__ROOT_CLASS__ .d-header {
    position: fixed !important;
    left: 0 !important; top: 0 !important;
    width: 0 !important; height: 0 !important;
    max-width: 0 !important; max-height: 0 !important;
    overflow: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
    margin: 0 !important; padding: 0 !important;
    border: none !important;
    clip: rect(0, 0, 0, 0) !important;
    z-index: -1 !important;
  }
  /* 允许脚本对用户按钮做 programmatic click */
  .__ROOT_CLASS__ #current-user,
  .__ROOT_CLASS__ #toggle-current-user,
  .__ROOT_CLASS__ .header-dropdown-toggle.current-user {
    pointer-events: auto !important;
  }
  .__ROOT_CLASS__ #main-outlet-wrapper {
    padding-top: var(--im-header-h) !important;
    margin-left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip)) !important;
  }

  /* ---------- 展开栏：原生侧栏原样搬入（内容与文案不变，≡ 滑出） ---------- */
  .__ROOT_CLASS__.im-nav2-open { --im-nav2w: __NAV2_WIDTH__px; }
  html.__ROOT_CLASS__ body .sidebar-wrapper {
    display: block !important;
    position: fixed;
    left: var(--im-nav); top: 0; bottom: 0;
    width: __NAV2_WIDTH__px !important;
    background-color: #FFFFFF !important;
    background-image: none !important;
    backdrop-filter: none !important;
    box-shadow: none !important;
    border-right: 1px solid var(--im-border);
    z-index: 600;
    transform: translateX(-105%);
    visibility: hidden;
    transition: transform 0.18s ease, visibility 0.18s;
    /* 站点可能是深色方案：强制钉钉浅色调色板 */
    --primary: var(--im-text);
    --primary-medium: var(--im-text-2);
    --primary-low: var(--im-text-3);
    --primary-low-mid: #BBBFC4;
    --primary-very-low: #F0F2F5;
    --primary-50: #F5F6F7;
    --primary-100: #EBEDEF;
    --primary-200: #E8E9EB;
    --primary-300: #DEE0E3;
    --secondary: #FFFFFF;
    --tertiary: var(--im-accent);
    --quaternary: var(--im-accent);
    --d-hover: var(--im-hover);
    --d-sidebar-background: #FFFFFF;
    --d-sidebar-border-color: var(--im-border);
    color: var(--im-text);
  }
  /* 可能盖住白底的子层/伪层一律透明 */
  html.__ROOT_CLASS__ body .sidebar-wrapper *,
  html.__ROOT_CLASS__ body .sidebar-wrapper *::before,
  html.__ROOT_CLASS__ body .sidebar-wrapper *::after {
    background-color: transparent !important;
    background-image: none !important;
    backdrop-filter: none !important;
  }
  .__ROOT_CLASS__.im-nav2-open .sidebar-wrapper {
    transform: none;
    visibility: visible;
  }
  /*
   * 锁定态把 #main-outlet-wrapper 设成 pointer-events:none，
   * 而 Discourse 的 .sidebar-wrapper 在其内部 → 展开后只能看不能点。
   * 侧栏自身及子元素显式恢复点击。
   */
  .__ROOT_CLASS__ .sidebar-wrapper,
  .__ROOT_CLASS__ .sidebar-wrapper * {
    pointer-events: auto !important;
  }
  html.__ROOT_CLASS__ body .sidebar-wrapper .sidebar-container {
    height: 100%;
    border-right: none;
  }
  /* 侧栏内部元素统一到钉钉浅色观感 */
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-header,
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-header-text {
    color: var(--im-text-3) !important;
  }
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-link {
    color: var(--im-text-2) !important;
    border-radius: 8px;
    transition: background-color 0.15s;
  }
  html.__ROOT_CLASS__ body .sidebar-wrapper .sidebar-section-link:hover {
    background-color: var(--im-hover) !important;
    color: var(--im-text) !important;
  }
  html.__ROOT_CLASS__ body .sidebar-wrapper .sidebar-section-link.active {
    background-color: var(--im-active) !important;
    color: var(--im-accent) !important;
  }
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-content svg,
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-link-prefix {
    color: var(--im-text-3);
  }
  /* 底部黑色聊天抽屉与侧栏底栏（用户栏）会破坏三栏观感，隐藏（不限于 sidebar 内部） */
  .__ROOT_CLASS__ .chat-drawer-container,
  .__ROOT_CLASS__ #chat-drawer,
  .__ROOT_CLASS__ .chat-drawer,
  .__ROOT_CLASS__ [class*="sidebar-footer"],
  .__ROOT_CLASS__ [id*="chat-drawer"] {
    display: none !important;
  }

  /* ---------- 窄图标条：通知类型筛选 ---------- */
  .im-strip {
    position: fixed;
    left: calc(var(--im-nav) + var(--im-nav2w));
    top: var(--im-header-h); bottom: 0;
    width: var(--im-strip);
    background: var(--im-strip-bg);
    border-right: 1px solid var(--im-border);
    display: flex; flex-direction: column; align-items: center;
    gap: 6px; padding: 14px 0;
    z-index: 250;
    font-family: var(--im-font);
    transition: left 0.18s ease;
  }
  .im-strip-item {
    width: 32px; height: 32px; border-radius: 8px;
    border: 0; padding: 0; background: transparent;
    display: flex; align-items: center; justify-content: center;
    color: var(--im-text-2);
    position: relative; flex-shrink: 0;
    cursor: pointer; user-select: none;
    font-family: var(--im-font);
    transition: background 0.12s ease, color 0.12s ease;
  }
  .im-strip-item:hover {
    background: var(--im-hover);
    color: var(--im-text);
  }
  .im-strip-item.active {
    background: var(--im-accent-soft);
    color: var(--im-accent);
  }
  .im-strip-item svg { width: 17px; height: 17px; }
  .im-strip-badge {
    position: absolute; top: -4px; right: -10px;
    min-width: 14px; height: 14px; padding: 0 4px;
    background: var(--im-danger); color: #fff;
    font-size: 9px; line-height: 14px; text-align: center;
    border-radius: 7px; font-weight: 500;
  }
  /* 左侧栏头像通知：仅在 html.im-notif-open 时显示，避免关不掉 */
  .__ROOT_CLASS__ .user-menu.im-user-menu-float,
  .__ROOT_CLASS__ .user-menu.revamped.menu-panel.im-user-menu-float,
  .__ROOT_CLASS__ .user-menu.menu-panel.im-user-menu-float {
    display: none !important;
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
  .__ROOT_CLASS__.im-notif-open .user-menu.im-user-menu-float,
  .__ROOT_CLASS__.im-notif-open .user-menu.revamped.menu-panel.im-user-menu-float,
  .__ROOT_CLASS__.im-notif-open .user-menu.menu-panel.im-user-menu-float {
    display: block !important;
    position: fixed !important;
    left: 8px !important;
    top: calc(var(--im-header-h) + 4px) !important;
    right: auto !important;
    bottom: auto !important;
    width: 320px !important;
    max-width: min(320px, calc(100vw - 20px)) !important;
    max-height: calc(100vh - 28px) !important;
    margin: 0 !important;
    z-index: 450 !important;
    box-shadow: 0 8px 28px rgba(31, 35, 41, 0.18) !important;
    border-radius: 8px !important;
    overflow: auto !important;
    pointer-events: auto !important;
    opacity: 1 !important;
    visibility: visible !important;
    background: #fff !important;
    color: var(--im-text) !important;
    clip: auto !important;
  }

  /* ---------- 最左：钉钉文字导航栏（浅色渐变；仅「更多」可点，展开原生侧栏） ---------- */

  /* ---------- 顶部浅色 titlebar ---------- */
  .im-titlebar {
    position: fixed; left: 0; right: 0; top: 0;
    height: var(--im-header-h);
    background: linear-gradient(90deg, #D5E0F8 0%, #DCE4F9 100%);
    color: var(--im-text);
    display: flex; align-items: center;
    padding: 0 10px;
    z-index: 500;
    font-family: var(--im-font);
    user-select: none;
    gap: 8px;
  }
  /* 顶栏左侧：当前用户头像（沿用 rail-avatar 类名，复用通知菜单逻辑） */
  .im-titlebar .me-chip { position: relative; width: 26px; height: 26px; flex-shrink: 0; }
  .im-titlebar button.me-chip { border: 0; background: transparent; padding: 0; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px; }
  .im-titlebar button.me-chip:focus-visible { outline: 2px solid var(--im-accent, #1A87FF); outline-offset: 2px; }
  .im-titlebar .im-rail-avatar {
    width: 26px; height: 26px; border-radius: 6px; font-size: 11px;
  }
  .im-titlebar .im-rail-avatar-badge {
    top: -5px; right: -7px; min-width: 14px; height: 14px; padding: 0 3px;
    font-size: 9px; line-height: 14px; border-radius: 7px;
  }
  .im-titlebar .title-actions { display: flex; align-items: center; gap: 6px; margin-left: 8px; flex-shrink: 0; }
  .im-titlebar .t-btn {
    width: 28px; height: 28px; border: 0; background: transparent; color: var(--im-text-2);
    border-radius: 6px; cursor: pointer; display: grid; place-items: center; padding: 0;
    position: relative;
  }
  .im-titlebar .t-btn:hover { background: rgba(0,0,0,.05); }
  .im-titlebar .t-btn.im-dark-toggle.is-on {
    color: var(--im-accent); background: var(--im-accent-soft);
  }
  .im-titlebar .t-btn .dot {
    position: absolute; top: 4px; right: 4px; width: 6px; height: 6px;
    background: var(--im-danger); border-radius: 50%;
  }
  .im-titlebar .t-btn.ai {
    width: 24px; height: 24px; border-radius: 50%; color: #fff;
    background: conic-gradient(from 210deg, #7C5CFF, #1A87FF, #00C56C, #FFB020, #7C5CFF);
  }
  .im-titlebar .t-btn.ai svg { width: 12px; height: 12px; }
  .im-titlebar .t-btn svg { width: 16px; height: 16px; }

  .im-rail {
    position: fixed; left: 0; top: var(--im-header-h); bottom: 0;
    width: var(--im-nav);
    background: linear-gradient(180deg, #D5E0F8 0%, #DCE4F9 100%);
    display: flex; flex-direction: column; align-items: center;
    padding: 6px 0 8px;
    z-index: 350;
    font-family: var(--im-font);
    /* 不能 overflow:hidden：顶部组织 chip 的名称要溢出到中栏头部区 */
    overflow: visible;
  }
  .im-rail-head {
    width: 100%; flex-shrink: 0;
    padding: 2px 8px 8px;
    position: relative; z-index: 360;
  }
  .im-rail-org-chip {
    display: flex; align-items: center; gap: 6px;
    white-space: nowrap; cursor: pointer;
    border-radius: 8px; padding: 2px 4px; margin-left: -4px;
  }
  .im-rail-org-chip:hover { background: rgba(255,255,255,.6); }
  .im-rail-org-chip:hover .im-rail-org-name { color: var(--im-blue); }
  .im-rail-org-logo img { width: 100%; height: 100%; object-fit: cover; border-radius: 6px; }
  .im-rail-org-logo {
    width: 24px; height: 24px; border-radius: 6px; flex-shrink: 0;
    background: #2F88FF; color: #fff;
    display: grid; place-items: center; font-size: 12px; font-weight: 700;
  }
  .im-rail-org-name { font-size: 13px; font-weight: 600; color: var(--im-text); }
  .im-rail-org-chip > svg { width: 10px; height: 10px; color: var(--im-text-3); flex-shrink: 0; }
  /* 头像基础样式（现挂在 titlebar 左侧，类名保留以复用通知逻辑） */
  .im-rail-avatar {
    width: 36px; height: 36px; border-radius: 8px;
    overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 13px; font-weight: 700;
    background: #F3A23A;
    cursor: pointer;
  }
  .im-rail-avatar img { width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
  .im-rail-avatar.is-notif-pinned {
    box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--im-accent);
  }
  .im-rail-avatar-badge {
    position: absolute; top: -4px; right: -6px;
    min-width: 16px; height: 16px; padding: 0 4px;
    background: var(--im-danger); color: #fff;
    font-size: 10px; font-weight: 700; line-height: 16px; text-align: center;
    border-radius: 8px;
    box-shadow: 0 0 0 2px #fff;
  }
  .im-rail-items {
    flex: 1; width: 100%; overflow: auto;
    display: flex; flex-direction: column; align-items: center;
    padding: 0 8px;
  }
  .im-rail-items::-webkit-scrollbar { width: 0; }
  .im-rail-item {
    width: 100%; border: 0; background: transparent; border-radius: 10px;
    display: flex; flex-direction: row; align-items: center; justify-content: flex-start;
    gap: 8px;
    padding: 9px 10px; color: var(--im-text-2); cursor: pointer; position: relative;
    font-size: 16px; line-height: 1; text-align: left;
  }
  .im-rail-item svg { width: 20px; height: 20px; color: #5B616C; flex-shrink: 0; }
  .im-rail-item span { white-space: nowrap; }
  .im-rail-item:hover { background: rgba(255,255,255,.65); }
  .im-rail-item.active { color: var(--im-blue); background: #FFFFFF; box-shadow: 0 1px 4px rgba(31,35,41,.06); }
  .im-rail-item.active svg { color: var(--im-blue); }
  .im-rail-bottom { width: 100%; flex-shrink: 0; padding: 4px 8px 0; }
  .im-rail-more.is-on { color: var(--im-blue); background: #FFFFFF; box-shadow: 0 1px 4px rgba(31,35,41,.06); }
  .im-rail-more.is-on svg { color: var(--im-blue); }
  /* 右边缘拖拽柄：左右拉伸 rail */
  .im-rail-resizer {
    position: fixed; top: var(--im-header-h); bottom: 0;
    left: calc(var(--im-nav) - 3px); width: 6px;
    cursor: col-resize; z-index: 400;
    touch-action: none;
  }
  .im-rail-resizer:hover,
  .im-rail-resizer.dragging { background: rgba(26,135,255,.3); }
  /* 窄宽度 → 纯图标模式 */
  .im-rail-compact .im-rail-item { justify-content: center; padding: 8px 0; }
  .im-rail-compact .im-rail-item span { display: none; }
  .im-rail-compact .im-rail-head { padding: 2px 0 8px; display: flex; justify-content: center; }
  .im-rail-compact .im-rail-org-name,
  .im-rail-compact .im-rail-org-chip > svg { display: none; }
  .im-rail-compact .im-rail-badge { top: 1px; left: calc(50% + 4px); right: auto; transform: none; } /* 窄条：压居中图标右上角 */
  /* 窄条态收起钮图标转 180°（chevronsLeft→指向右 = 展开）；宽条态保持指向左 = 收起 */
  .im-rail-compact .im-rail-collapse svg { transform: rotate(180deg); }
  .im-rail-badge {
    position: absolute; top: 50%; left: auto; right: 10px; transform: translateY(-50%);
    min-width: 16px; height: 16px; padding: 0 4px;
    background: var(--im-danger); color: #fff; border-radius: 8px;
    font-size: 10px; font-weight: 700; line-height: 16px; text-align: center;
  }

  .im-nav2-cat-dot {
    width: 10px; height: 10px; border-radius: 3px;
    flex-shrink: 0; margin: 0 4px;
  }

  /* ---------- 聊天 header 头像与标题行 ---------- */
  .im-chat-head-main { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .im-chat-avatar {
    width: 28px; height: 28px; border-radius: 6px;
    flex-shrink: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 13px; font-weight: 600;
  }
  /* 头像图占满容器：无此规则 img 按原尺寸渲染，会在小容器里被裁成局部放大 */
  .im-chat-avatar img { display: block; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
  /* ---------- 聊天头：标题行（人数 + 分类 chip） ---------- */
  .im-chat-title-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .im-chat-count {
    display: inline-flex; align-items: center; gap: 2px;
    font-size: 12px; color: var(--im-text-3); font-weight: 400; flex-shrink: 0;
  }
  .im-chat-count svg { width: 13px; height: 13px; }
  .im-chat-chips { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .im-chat-chip {
    display: inline-flex; align-items: center; gap: 3px;
    height: 18px; padding: 0 5px; border-radius: 4px;
    font-size: 11px; line-height: 1; white-space: nowrap;
    color: var(--im-blue) !important; background: var(--im-blue-soft);
    border: 1px solid #C9E2FF !important;
    text-decoration: none !important; cursor: pointer;
  }
  .im-chat-chip .im-nav2-cat-dot { width: 8px; height: 8px; border-radius: 2px; margin: 0; }

  /* ---------- 隐藏原生主内容（三栏路由） ---------- */
  .__ROOT_CLASS__.__LOCK_CLASS__ body { overflow: hidden !important; }
  .__ROOT_CLASS__.__LOCK_CLASS__ #main-outlet > * {
    visibility: hidden !important;
    height: 0 !important;
    overflow: hidden !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
  }

  /* ---------- 中栏右边缘拖拽柄 ---------- */
  .im-list-resizer {
    position: fixed; top: var(--im-header-h); bottom: 0;
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-list) - 3px); width: 6px;
    cursor: col-resize; z-index: 400; touch-action: none;
  }
  .im-list-resizer:hover,
  .im-list-resizer.dragging { background: rgba(26,135,255,.25); }
  .__ROOT_CLASS__.__LOCK_CLASS__.im-nav2-open .im-list-resizer { left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-list) - 3px); }

  /* ---------- 中栏：会话列表 ---------- */
  .im-list-panel {
    position: fixed;
    top: var(--im-header-h);
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip));
    width: var(--im-list);
    bottom: 0;
    background: #F5F7FB;
    border-right: 1px solid var(--im-border);
    display: flex;
    flex-direction: column;
    z-index: 200;
    font-family: var(--im-font);
  }
  .im-list-header {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 44px;
    padding: 0 10px;
    flex-shrink: 0;
    border-bottom: 1px solid transparent;
  }
  .im-list-title { display: none !important; }
  /* 消息/未读：分段控件胶囊 */
  .im-list-chips {
    display: inline-flex; align-items: center; gap: 2px;
    background: #E7EAF1; border-radius: 14px; padding: 2px;
    flex-shrink: 0;
  }
  .im-chip {
    height: 24px; padding: 0 12px; border: 0; border-radius: 12px;
    background: transparent; color: var(--im-text-2); font-size: 13px; cursor: pointer;
    font-family: var(--im-font);
    display: inline-flex; align-items: center; gap: 3px;
    white-space: nowrap; flex-shrink: 0;
  }
  .im-chip .n { font-weight: 600; }
  .im-chip.active { background: #FFFFFF; color: var(--im-text); font-weight: 600; box-shadow: 0 1px 3px rgba(31,35,41,.12); }
  .im-list-actions { display: flex; gap: 6px; margin-left: auto; align-items: center; }
  .im-chip-icon {
    width: 26px; height: 26px; border-radius: 50%; background: #E7EAF1;
    border: 0; display: grid; place-items: center; color: var(--im-text-2); cursor: pointer; padding: 0;
  }
  .im-chip-icon:hover { background: #DCE1EA; }
  .im-chip-icon.is-on, .im-list-nav-toggle[aria-expanded="true"] { color: var(--im-accent); background: var(--im-accent-soft); }
  .im-chip-icon svg { width: 14px; height: 14px; }
  .im-list-nav-toggle[aria-expanded="true"] { color: var(--im-accent); background: var(--im-accent-soft); }
  .im-list-nav {
    display: none !important;
    flex-wrap: wrap;
    gap: 6px;
    padding: 10px 12px 10px;
    flex-shrink: 0;
    border-bottom: 1px solid var(--im-border);
  }
  .im-list-nav.open,
  .im-list-panel.im-list-nav-open .im-list-nav {
    display: flex !important;
  }
  .im-list-nav a {
    display: inline-flex; align-items: center;
    height: 28px; padding: 0 10px;
    border-radius: 14px;
    font-size: 12px; line-height: 1;
    color: var(--im-text-2) !important;
    text-decoration: none !important;
    border: 1px solid var(--im-border) !important;
    background: var(--im-bg);
    transition: background 0.15s, color 0.15s, border-color 0.15s;
  }
  .im-list-nav a:hover {
    background: var(--im-hover);
    color: var(--im-text) !important;
  }
  .im-list-nav a.active {
    background: var(--im-accent-soft);
    color: var(--im-accent) !important;
    border-color: #C2D4FF !important;
    font-weight: 500;
  }
  .im-icon-btn {
    width: 32px; height: 32px;
    border: none; border-radius: 8px;
    background: transparent; color: var(--im-text-2);
    cursor: pointer; display: inline-flex;
    align-items: center; justify-content: center;
    transition: background 0.15s;
    padding: 0;
  }
  .im-icon-btn:hover { background: var(--im-hover); }
  .im-icon-btn svg { width: 18px; height: 18px; }
  .im-list-body { flex: 1; overflow-y: auto; overscroll-behavior: contain; }
  .im-list-body::-webkit-scrollbar { width: 6px; }
  .im-list-body::-webkit-scrollbar-thumb { background: var(--im-border-strong); border-radius: 3px; }

  .im-conv {
    display: flex; gap: 8px;
    padding: 7px 10px;
    position: relative;
    text-decoration: none !important;
    cursor: pointer;
    transition: background 0.15s;
    border: none !important;
  }
  .im-conv:hover { background: var(--session-hover, var(--im-hover)); }
  .im-conv.active { background: var(--session-active, var(--im-active)); }
  .im-conv-avatar {
    width: 44px; height: 44px; border-radius: 8px;
    flex-shrink: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 15px; font-weight: 600;
  }
  /* 头像模板返回的图片通常是 96px；必须约束到头像框，否则会按原始尺寸溢出并被裁成放大的局部。 */
  .im-conv-avatar img,
  .im-chat-avatar img { display: block; width: 100%; height: 100%; max-width: 100%; max-height: 100%; object-fit: cover; border-radius: inherit; }
  /* 伪装文字头像：保持圆形；实心 / 空心；字数 3～5 */
  .im-conv-avatar.is-text-avatar {
    box-sizing: border-box;
    padding: 3px;
    letter-spacing: 0;
    text-align: center;
  }
  .im-conv-avatar .im-avatar-text {
    line-height: 1; font-weight: 700;
    font-size: 13px;
  }
  .im-conv-avatar .im-avatar-text[data-len="1"] { font-size: 14px; }
  .im-conv-avatar.is-grid-mask {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(3, 1fr);
    gap: 0;
    background: #C9E7FF;
    padding: 0;
    overflow: hidden;
  }
  .im-conv-avatar.is-grid-mask > span {
    display: flex; align-items: center; justify-content: center;
    width: 100%; height: 100%;
    color: #fff; font-size: 7px; font-weight: 700; line-height: 1;
  }
  .im-mask-avatar-toggle.is-on {
    color: var(--im-accent); background: var(--im-accent-soft);
  }
  .im-conv-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .im-conv-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .im-conv-avatar.is-group {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(3, 1fr);
    gap: 0;
    background: #C9E7FF;
    padding: 0;
    overflow: hidden;
  }
  .im-conv-avatar.is-group img,
  .im-conv-avatar.is-group span {
    width: 100%; height: 100%; object-fit: cover; background: #D4E5FF;
  }
  .im-conv-title {
    display: flex; align-items: center; gap: 6px;
    min-width: 0; flex: 1;
  }
  .im-conv-name {
    font-size: 14px; font-weight: 500; color: var(--im-text);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    flex: 1; min-width: 0;
  }
  .im-conv-tag {
    display: inline-flex; align-items: center;
    height: 16px; padding: 0 5px; border-radius: 4px;
    font-size: 10px; line-height: 1; white-space: nowrap; flex-shrink: 0;
    color: #2F88FF; background: #E8F3FF;
    border: 1px solid #A8CFFF;
  }
  .im-conv-time { font-size: 12px; color: var(--im-text-3); flex-shrink: 0; }
  .im-conv-bottom { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .im-conv-msg {
    font-size: 13px; color: var(--im-text-3);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .im-conv-badge {
    /* 未读数压头像右上角（行 padding 10/7 + 头像 44 → 压角） */
    position: absolute; top: 3px; left: 44px; right: auto; bottom: auto;
    min-width: 16px; height: 16px; padding: 0 4px;
    background: var(--im-danger); color: #fff;
    font-size: 10px; font-weight: 700; line-height: 16px; text-align: center;
    border-radius: 8px; flex-shrink: 0;
  }
  .im-list-status {
    padding: 14px; text-align: center;
    font-size: 12px; color: var(--im-text-3);
  }

  /* ---------- 右栏：聊天详情 ---------- */
  .im-chat-panel {
    position: fixed;
    top: var(--im-header-h);
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip) + var(--im-list));
    right: 0; bottom: 0;
    background: var(--im-chat-bg);
    display: flex; flex-direction: column;
    z-index: 420;
    font-family: var(--im-font);
  }
  .im-chat-header {
    height: 52px; flex-shrink: 0;
    background: #F5F7FB;
    border-bottom: 1px solid var(--im-border);
    display: flex; align-items: center;
    justify-content: space-between;
    padding: 0 20px; gap: 12px;
  }
  .im-chat-titles { min-width: 0; }
  .im-chat-title {
    font-size: 16px; font-weight: 600; color: var(--im-text);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .im-chat-sub { font-size: 12px; color: var(--im-text-3); margin-top: 1px; }
  .im-chat-actions { display: flex; gap: 4px; flex-shrink: 0; }
  .im-chat-body {
    flex: 1; overflow-y: auto;
    padding: 20px 24px;
    display: flex; flex-direction: column; gap: 16px;
    overscroll-behavior: contain;
  }
  .im-chat-body::-webkit-scrollbar { width: 6px; }
  .im-chat-body::-webkit-scrollbar-thumb { background: var(--im-border-strong); border-radius: 3px; }

  .im-msg { display: flex; gap: 10px; max-width: 78%; }
  .im-msg-other { align-self: flex-start; }
  .im-msg-me { align-self: flex-end; flex-direction: row-reverse; }
  .im-msg-avatar {
    width: 36px; height: 36px; border-radius: 8px;
    flex-shrink: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 14px; font-weight: 600;
  }
  .im-msg-avatar img { width: 100%; height: 100%; object-fit: cover; }
  .im-msg-content { min-width: 0; display: flex; flex-direction: column; position: relative; }
  .im-msg-me .im-msg-content { align-items: flex-end; }
  .im-msg-name { font-size: 12px; color: var(--im-text-3); margin-bottom: 4px; }
  .im-msg-me .im-msg-name { display: none; }
  .im-msg-bubble {
    padding: 10px 14px;
    font-size: 14px; line-height: 1.6;
    color: var(--im-text);
    word-break: break-word;
    overflow-wrap: anywhere;
  }
  .im-msg-other .im-msg-bubble {
    background: var(--im-bubble-other);
    border-radius: 8px;
    box-shadow: 0 1px 0 rgba(0,0,0,.03);
  }
  .im-msg-me .im-msg-bubble {
    background: var(--im-bubble-me);
    border-radius: 8px;
  }
  .im-msg-bubble p { margin: 0 0 8px; }
  .im-msg-bubble p:last-child { margin-bottom: 0; }
  .im-msg-bubble img { max-width: 100%; border-radius: 6px; }
  .im-msg-bubble pre {
    background: rgba(127,127,127,0.12);
    padding: 8px 10px; border-radius: 6px;
    overflow-x: auto; font-size: 13px;
  }
  .im-msg-bubble code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .im-msg-bubble blockquote {
    margin: 0 0 8px; padding: 4px 10px;
    border-left: 3px solid var(--im-accent);
    background: rgba(51,112,255,0.06);
    border-radius: 0 6px 6px 0;
  }
  .im-msg-bubble a { color: var(--im-accent); }
  .im-msg-meta {
    font-size: 11px; color: var(--im-text-3);
    margin-top: 4px; display: flex; gap: 8px; align-items: center;
  }
  .im-msg-time-sep {
    align-self: center;
    font-size: 12px; color: var(--im-text-3);
    padding: 2px 10px;
  }
  .im-msg-tools {
    position: absolute; top: -14px; right: 0; z-index: 5;
    display: flex; align-items: center; gap: 2px;
    background: var(--im-bg);
    border: 1px solid var(--im-border);
    border-radius: 8px;
    padding: 2px;
    box-shadow: 0 2px 8px rgba(31, 35, 41, 0.1);
    opacity: 0; visibility: hidden;
    transition: opacity 0.15s ease;
  }
  .im-msg:hover .im-msg-tools { opacity: 1; visibility: visible; }
  .im-msg-me .im-msg-tools { right: auto; left: 0; }
  .im-msg-tool {
    width: 26px; height: 26px;
    display: flex; align-items: center; justify-content: center;
    border: none; background: transparent; cursor: pointer;
    border-radius: 6px; color: var(--im-text-2);
    padding: 0;
  }
  .im-msg-tool svg { width: 15px; height: 15px; }
  .im-msg-tool:hover { background: var(--im-hover); color: var(--im-accent); }
  .im-msg-tool.liked { color: var(--im-accent); }

  .im-chat-empty, .im-chat-error, .im-chat-loading {
    margin: auto;
    display: flex; flex-direction: column;
    align-items: center; gap: 10px;
    color: var(--im-text-3); font-size: 14px;
    text-align: center; padding: 40px 20px;
  }
  .im-chat-empty svg, .im-chat-error svg {
    width: 56px; height: 56px; opacity: 0.5;
  }
  .im-empty-btn {
    margin-top: 6px;
    border: 1px solid var(--im-border-strong);
    background: var(--im-bg); color: var(--im-text-2);
    border-radius: 6px; height: 32px; padding: 0 14px;
    font-size: 13px; cursor: pointer; font-family: var(--im-font);
  }
  .im-empty-btn:hover { background: var(--im-hover); }

  /* ---------- 钉钉 composer：白卡片，输入区 + 下方工具行 + 发送钮 ---------- */
  .im-chat-tools { margin-left: auto; display: flex; gap: 2px; }
  .im-chat-tools .im-icon-btn { width: 32px; height: 32px; position: relative; }
  .im-chat-tools .dot,

  /* ---------- 输入区：IM 直接输入 ---------- */

  /* 锁定态：原生主区不要抢走点击；关闭态 composer 直接隐藏 */
  .__ROOT_CLASS__.__LOCK_CLASS__ #main-outlet-wrapper,
  .__ROOT_CLASS__.__LOCK_CLASS__ #main-outlet {
    pointer-events: none !important;
  }
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control:not(.open):not(.fullscreen):not(.edit-title) {
    display: none !important;
    pointer-events: none !important;
    z-index: 0 !important;
  }
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control.open,
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control.edit-title,
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control.fullscreen {
    display: block !important;
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip) + var(--im-list)) !important;
    right: 0 !important;
    width: auto !important;
    max-width: none !important;
    z-index: 600 !important;
    visibility: visible !important;
    pointer-events: auto !important;
    border-radius: 12px 12px 0 0 !important;
    box-shadow: 0 -8px 28px rgba(0,0,0,0.12) !important;
  }
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control .reply-area {
    max-width: none !important;
    padding-left: 20px !important;
    padding-right: 20px !important;
  }

  /* ---------- native 模式悬浮恢复钮 ---------- */
  .im-mode-fab {
    position: fixed; right: 20px; bottom: 20px; z-index: 10000;
    width: 44px; height: 44px; border-radius: 50%;
    background: #1A87FF; color: #fff; border: none; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 4px 14px rgba(51,112,255,0.4);
  }
  .im-mode-fab svg { width: 22px; height: 22px; }

  /* ---------- splash ---------- */
  .__ROOT_CLASS__ #d-splash { background: var(--im-bg) !important; }
  .__ROOT_CLASS__ #d-splash .preloader-image { display: none !important; }
  .__ROOT_CLASS__ #d-splash .splash-logo-container {
    width: 96px !important; height: 96px !important;
    background-image: var(--im-splash-logo) !important;
    background-size: contain !important;
    background-repeat: no-repeat !important;
    animation: none !important;
  }
  .__ROOT_CLASS__ #d-splash .dots { background-color: #1A87FF !important; filter: none !important; }

  /* ---------- 窄屏降级 ---------- */
  @media (max-width: 1280px) {
    .__ROOT_CLASS__ { --im-list: 250px; }
  }
  @media (max-width: 1000px) {
    .__ROOT_CLASS__ { --im-nav2w: 0px !important; --im-strip: 0px !important; }
    .im-strip { display: none; }
    .__ROOT_CLASS__.__LOCK_CLASS__ .im-list-panel { width: calc(100% - var(--im-nav)); left: var(--im-nav); }
    .__ROOT_CLASS__.__LOCK_CLASS__.im-topic-open .im-list-panel { display: none; }
    .__ROOT_CLASS__.__LOCK_CLASS__:not(.im-topic-open) .im-chat-panel { display: none; }
    .__ROOT_CLASS__.__LOCK_CLASS__ .im-chat-panel { left: var(--im-nav); }
    .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control { left: calc(var(--im-nav) + 12px) !important; right: 12px !important; }
  }

  /* ---------- 深色模式 token + 硬编码覆盖 ---------- */
  .__ROOT_CLASS__.__DARK_CLASS__ {
    color-scheme: dark !important;
    --im-blue: #3B92FF;
    --im-blue-hover: #5BA3FF;
    --im-blue-soft: #1A2F4D;
    --im-blue-chip: #1E3558;
    --im-title: #3B92FF;
    --im-accent: #3B92FF;
    --im-accent-soft: #1A2F4D;
    --im-nav2-bg: #1B1E24;
    --im-nav2-border: #2A2E36;
    --im-text: #E8EAED;
    --im-text-2: #B0B4BE;
    --im-text-3: #8A8F99;
    --im-text-4: #6B707A;
    --im-bg: #14161B;
    --im-chat-bg: #0F1115;
    --im-hover: #22262E;
    --im-active: #2A3140;
    --im-bubble-other: #1E222A;
    --im-bubble-me: #1A3358;
    --im-border: #2A2E36;
    --im-border-strong: #3A404C;
    --im-danger: #FF6B6B;
    --im-rail-bg: #171A22;
    --im-strip-bg: transparent;
    --header_background: #14161B;
    --header_primary: var(--im-text);
    --secondary: var(--im-bg);
    --primary: var(--im-text);
    --primary-medium: var(--im-text-2);
    --primary-low: var(--im-text-3);
    --d-hover: var(--im-hover);
  }
  html.__ROOT_CLASS__.__DARK_CLASS__,
  html.__ROOT_CLASS__.__DARK_CLASS__ body {
    color-scheme: dark !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-titlebar {
    background: linear-gradient(90deg, #1A2233 0%, #1E2738 100%);
    color: var(--im-text);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-titlebar .t-btn:hover {
    background: rgba(255,255,255,.08);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-titlebar .t-btn.im-dark-toggle.is-on {
    color: var(--im-accent);
    background: var(--im-accent-soft);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail {
    background: linear-gradient(180deg, #1A2233 0%, #1E2738 100%);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-org-chip:hover {
    background: rgba(255,255,255,.08);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-item svg {
    color: var(--im-text-2);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-item.active,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-more.is-on {
    background: #252B38;
    box-shadow: none;
    color: var(--im-accent);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chip.active {
    background: #252B38;
    color: var(--im-text);
    box-shadow: none;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-header {
    background: var(--im-bg);
    border-bottom-color: var(--im-border);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-chips {
    background: #1E222A;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chip-icon {
    background: #1E222A;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chip-icon:hover {
    background: #2A3140;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-body,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-panel {
    background: var(--im-bg);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chat-panel {
    background: var(--im-chat-bg);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chat-header {
    background: var(--im-bg);
    border-bottom-color: var(--im-border);
  }
  html.__ROOT_CLASS__.__DARK_CLASS__ body .sidebar-wrapper {
    background-color: var(--im-nav2-bg) !important;
    --primary: var(--im-text);
    --primary-medium: var(--im-text-2);
    --primary-low: var(--im-text-3);
    --primary-low-mid: #6B707A;
    --primary-very-low: #22262E;
    --primary-50: #1B1E24;
    --primary-100: #22262E;
    --primary-200: #2A2E36;
    --primary-300: #3A404C;
    --secondary: var(--im-nav2-bg);
    --tertiary: var(--im-accent);
    --quaternary: var(--im-accent);
    --d-hover: var(--im-hover);
    --d-sidebar-background: var(--im-nav2-bg);
    --d-sidebar-border-color: var(--im-border);
    color: var(--im-text);
  }
  .__ROOT_CLASS__.__DARK_CLASS__.im-notif-open .user-menu.im-user-menu-float,
  .__ROOT_CLASS__.__DARK_CLASS__.im-notif-open .user-menu.revamped.menu-panel.im-user-menu-float,
  .__ROOT_CLASS__.__DARK_CLASS__.im-notif-open .user-menu.menu-panel.im-user-menu-float {
    background: var(--im-bg) !important;
    color: var(--im-text) !important;
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-topic-chip {
    color: var(--im-accent);
    background: var(--im-accent-soft);
    border-color: #2F4F7A;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-avatar.is-notif-pinned,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-titlebar .im-rail-avatar.is-notif-pinned {
    box-shadow: 0 0 0 2px var(--im-bg), 0 0 0 4px var(--im-accent);
  }

  /* ============================== 投票组件 ============================== */
  .__ROOT_CLASS__ .im-poll-options {
    display: flex !important;
    flex-direction: column !important;
    gap: 8px !important;
    margin-bottom: 10px !important;
  }
  .__ROOT_CLASS__ .im-poll-option {
    position: relative !important;
    display: flex !important;
    align-items: center !important;
    padding: 10px 14px !important;
    border-radius: 8px !important;
    border: 1.5px solid transparent !important;
    cursor: pointer !important;
    overflow: hidden !important;
    transition: all 0.18s ease !important;
  }
  .__ROOT_CLASS__ .im-poll-option:hover {
    background: rgba(26, 135, 255, 0.06) !important;
  }
  .__ROOT_CLASS__ .im-poll-radio {
    width: 18px !important;
    height: 18px !important;
    min-width: 18px !important;
    margin-right: 12px !important;
    flex-shrink: 0 !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    box-sizing: border-box !important;
  }
  .__ROOT_CLASS__ .im-poll-title {
    flex: 1 !important;
    font-size: 13.5px !important;
    font-weight: 500 !important;
    line-height: 1.4 !important;
    z-index: 1 !important;
  }
  .__ROOT_CLASS__ .im-poll-count {
    font-size: 12px !important;
    font-weight: 600 !important;
    margin-left: 10px !important;
    z-index: 1 !important;
    white-space: nowrap !important;
  }
  .__ROOT_CLASS__ .im-poll-bar {
    position: absolute !important;
    left: 0 !important;
    top: 0 !important;
    bottom: 0 !important;
    pointer-events: none !important;
    z-index: 0 !important;
    transition: width 0.35s ease !important;
  }
  .__ROOT_CLASS__ .im-poll-actions {
    display: flex !important;
    align-items: center !important;
    gap: 12px !important;
    margin-top: 12px !important;
    padding-top: 10px !important;
    border-top: 1px dashed rgba(0,0,0,0.08) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-poll-actions {
    border-top-color: rgba(255,255,255,0.1) !important;
  }
  .__ROOT_CLASS__ .im-poll-submit-btn,
  .__ROOT_CLASS__ .im-poll-undo-btn {
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    height: 32px !important;
    padding: 0 16px !important;
    border-radius: 6px !important;
    font-size: 13px !important;
    font-weight: 500 !important;
    border: none !important;
    cursor: pointer !important;
    box-sizing: border-box !important;
  }
  .__ROOT_CLASS__ .im-poll-submit-btn {
    background: #1A87FF !important;
    color: #FFFFFF !important;
  }
  .__ROOT_CLASS__ .im-poll-submit-btn:disabled {
    opacity: 0.5 !important;
    cursor: not-allowed !important;
  }
  .__ROOT_CLASS__ .im-poll-undo-btn {
    background: transparent !important;
    border: 1px solid rgba(0,0,0,0.15) !important;
    color: #646A73 !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-poll-undo-btn {
    border-color: rgba(255,255,255,0.2) !important;
    color: #A0A5B2 !important;
  }
  .__ROOT_CLASS__ .im-poll-status-tip {
    font-size: 12px !important;
    color: #8F959E !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-poll-status-tip {
    color: #8A8F99 !important;
  }

  /* ============================== 小火箭跟评 ============================== */
  .__ROOT_CLASS__ .im-rocket-bar {
    display: flex !important;
    flex-wrap: wrap !important;
    align-items: center !important;
    gap: 6px !important;
    margin-top: 6px !important;
    padding: 0 4px !important;
  }
  .__ROOT_CLASS__ .im-rocket-chip {
    display: inline-flex !important;
    align-items: center !important;
    gap: 5px !important;
    padding: 4px 10px 4px 4px !important;
    border-radius: 14px !important;
    background: rgba(0,0,0,0.04) !important;
    border: 1px solid rgba(0,0,0,0.06) !important;
    font-size: 12px !important;
    color: #1F2329 !important;
    cursor: pointer !important;
    transition: all 0.15s ease !important;
    max-width: 100% !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rocket-chip {
    background: rgba(255,255,255,0.06) !important;
    border-color: rgba(255,255,255,0.08) !important;
    color: #E6E8EB !important;
  }
  .__ROOT_CLASS__ .im-rocket-chip:hover {
    background: rgba(0,0,0,0.08) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rocket-chip:hover {
    background: rgba(255,255,255,0.1) !important;
  }
  .__ROOT_CLASS__ .im-rocket-chip.is-my-boost {
    padding-right: 4px !important;
  }
  .__ROOT_CLASS__ .im-rocket-chip.is-my-boost:hover .im-rocket-trash {
    display: inline-flex !important;
  }
  .__ROOT_CLASS__ .im-rocket-avatar-box {
    width: 18px !important;
    height: 18px !important;
    min-width: 18px !important;
    border-radius: 50% !important;
    overflow: hidden !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    background: #E5E6EB !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rocket-avatar-box {
    background: #3A3F4B !important;
  }
  .__ROOT_CLASS__ .im-rocket-avatar-box img {
    width: 100% !important;
    height: 100% !important;
    object-fit: cover !important;
  }
  .__ROOT_CLASS__ .im-rocket-avatar-box .fallback-letter {
    width: 100% !important;
    height: 100% !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    font-size: 10px !important;
    color: #fff !important;
  }
  .__ROOT_CLASS__ .im-rocket-text {
    max-width: 200px !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    white-space: nowrap !important;
    line-height: 1.3 !important;
  }
  .__ROOT_CLASS__ .im-rocket-trash {
    display: none !important;
    width: 18px !important;
    height: 18px !important;
    align-items: center !important;
    justify-content: center !important;
    padding: 0 !important;
    margin-left: 2px !important;
    border: none !important;
    background: transparent !important;
    color: #8A8F99 !important;
    cursor: pointer !important;
    border-radius: 50% !important;
  }
  .__ROOT_CLASS__ .im-rocket-trash:hover {
    color: #EF4444 !important;
    background: rgba(239, 68, 68, 0.1) !important;
  }
  .__ROOT_CLASS__ .im-rocket-btn {
    width: 22px !important;
    height: 22px !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    padding: 0 !important;
    border: none !important;
    border-radius: 50% !important;
    background: rgba(26, 135, 255, 0.1) !important;
    color: #1A87FF !important;
    cursor: pointer !important;
    transition: all 0.15s ease !important;
  }
  .__ROOT_CLASS__ .im-rocket-btn:hover {
    background: rgba(26, 135, 255, 0.2) !important;
    transform: scale(1.05) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rocket-btn {
    background: rgba(26, 135, 255, 0.18) !important;
  }

  /* 小火箭输入条 */
  .__ROOT_CLASS__ .im-boost-composer {
    display: flex !important;
    align-items: center !important;
    gap: 8px !important;
    margin: 8px 0 4px !important;
    padding: 8px 10px !important;
    border-radius: 10px !important;
    background: rgba(0,0,0,0.03) !important;
    border: 1px solid rgba(0,0,0,0.06) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-boost-composer {
    background: rgba(255,255,255,0.04) !important;
    border-color: rgba(255,255,255,0.08) !important;
  }
  .__ROOT_CLASS__ .im-boost-avatar {
    width: 26px !important;
    height: 26px !important;
    min-width: 26px !important;
    border-radius: 50% !important;
    overflow: hidden !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    background: #E5E6EB !important;
    font-size: 11px !important;
    color: #1F2329 !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-boost-avatar {
    background: #3A3F4B !important;
    color: #E6E8EB !important;
  }
  .__ROOT_CLASS__ .im-boost-avatar img {
    width: 100% !important;
    height: 100% !important;
    object-fit: cover !important;
  }
  .__ROOT_CLASS__ .im-boost-input {
    flex: 1 !important;
    min-width: 0 !important;
    height: 32px !important;
    padding: 0 10px !important;
    border: 1px solid rgba(0,0,0,0.1) !important;
    border-radius: 16px !important;
    background: #FFFFFF !important;
    color: #1F2329 !important;
    font-size: 13px !important;
    outline: none !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-boost-input {
    background: #23262E !important;
    border-color: rgba(255,255,255,0.12) !important;
    color: #E6E8EB !important;
  }
  .__ROOT_CLASS__ .im-boost-input:focus {
    border-color: #1A87FF !important;
  }
  .__ROOT_CLASS__ .im-boost-emojis {
    display: flex !important;
    gap: 4px !important;
    flex-shrink: 0 !important;
  }
  .__ROOT_CLASS__ .im-quick-emoji {
    width: 24px !important;
    height: 24px !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    font-size: 14px !important;
    cursor: pointer !important;
    border-radius: 50% !important;
    transition: all 0.12s ease !important;
  }
  .__ROOT_CLASS__ .im-quick-emoji:hover {
    background: rgba(0,0,0,0.06) !important;
    transform: scale(1.15) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-quick-emoji:hover {
    background: rgba(255,255,255,0.08) !important;
  }
  .__ROOT_CLASS__ .im-boost-btn {
    width: 28px !important;
    height: 28px !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    padding: 0 !important;
    border: none !important;
    border-radius: 50% !important;
    cursor: pointer !important;
    flex-shrink: 0 !important;
  }
  .__ROOT_CLASS__ .im-boost-submit {
    background: #1A87FF !important;
    color: #FFFFFF !important;
  }
  .__ROOT_CLASS__ .im-boost-submit:hover {
    background: #0A6FE0 !important;
  }
  .__ROOT_CLASS__ .im-boost-cancel {
    background: transparent !important;
    color: #8A8F99 !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-boost-cancel {
    color: #A0A5B2 !important;
  }
  .__ROOT_CLASS__ .im-boost-btn svg {
    width: 16px !important;
    height: 16px !important;
  }

  /* ============================== 引用返回按钮 ============================== */
  .__ROOT_CLASS__ .im-jump-back-btn {
    position: absolute !important;
    left: 50% !important;
    bottom: 72px !important;
    transform: translateX(-50%) !important;
    z-index: 435 !important;
    display: inline-flex !important;
    align-items: center !important;
    gap: 6px !important;
    height: 34px !important;
    padding: 0 14px !important;
    border-radius: 17px !important;
    border: none !important;
    background: #1A87FF !important;
    color: #FFFFFF !important;
    font-size: 13px !important;
    font-weight: 500 !important;
    box-shadow: 0 4px 14px rgba(26, 135, 255, 0.35) !important;
    cursor: pointer !important;
    transition: all 0.2s ease !important;
  }
  .__ROOT_CLASS__ .im-jump-back-btn:hover {
    background: #0A6FE0 !important;
    transform: translateX(-50%) translateY(-1px) !important;
  }
  .__ROOT_CLASS__ .im-jump-back-close {
    margin-left: 4px !important;
    width: 18px !important;
    height: 18px !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    border-radius: 50% !important;
    font-size: 12px !important;
    color: rgba(255,255,255,0.85) !important;
  }
  .__ROOT_CLASS__ .im-jump-back-close:hover {
    background: rgba(255,255,255,0.2) !important;
    color: #FFFFFF !important;
  }
  .__ROOT_CLASS__ .im-msg-highlight {
    animation: im-msg-pulse 1.2s ease !important;
  }
  @keyframes im-msg-pulse {
    0% { background-color: transparent; }
    40% { background-color: rgba(26, 135, 255, 0.18); }
    100% { background-color: transparent; }
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-msg-highlight {
    animation-name: im-msg-pulse-dark !important;
  }
  @keyframes im-msg-pulse-dark {
    0% { background-color: transparent; }
    40% { background-color: rgba(26, 135, 255, 0.28); }
    100% { background-color: transparent; }
  }

  /* ============================== 分类标签隐藏 ============================== */
  .__ROOT_CLASS__.im-hide-cat-tags .im-conv-tag,
  .__ROOT_CLASS__.im-hide-cat-tags .im-chat-chips {
    display: none !important;
  }

  /* ---------- 钉钉风格跟随气泡 Toast ---------- */
  .__ROOT_CLASS__ .im-toast {
    position: fixed;
    z-index: 100000;
    background: rgba(33, 36, 44, 0.96);
    color: #FFFFFF;
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 6px;
    padding: 6px 12px;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.4;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
    pointer-events: none;
    transition: opacity 0.2s ease, transform 0.2s ease;
    transform: translateY(0);
    opacity: 1;
    white-space: nowrap;
    box-sizing: border-box;
  }
  .__ROOT_CLASS__ .im-toast.fade-out {
    opacity: 0;
    transform: translateY(-6px);
  }

  /* ---------- 点赞胶囊徽章与心形动效 ---------- */
  .__ROOT_CLASS__ .im-like-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 20px;
    padding: 0 7px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.04);
    border: 1px solid rgba(0, 0, 0, 0.05);
    color: var(--im-text-3);
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    user-select: none;
    transition: all 0.18s ease;
    margin-left: 6px;
    vertical-align: middle;
    box-sizing: border-box;
  }
  .__ROOT_CLASS__ .im-like-badge:hover {
    background: rgba(245, 74, 69, 0.08);
    color: #F54A45;
    border-color: rgba(245, 74, 69, 0.2);
  }
  .__ROOT_CLASS__ .im-like-badge.liked {
    background: rgba(245, 74, 69, 0.1) !important;
    border-color: rgba(245, 74, 69, 0.25) !important;
    color: #F54A45 !important;
  }
  .__ROOT_CLASS__ .im-like-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .__ROOT_CLASS__ .im-like-icon svg {
    width: 12px;
    height: 12px;
    display: block;
  }
  .__ROOT_CLASS__ .im-like-badge.pop .im-like-icon,
  .__ROOT_CLASS__ .im-msg-tool.pop svg {
    animation: im-heart-pop 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275);
  }
  @keyframes im-heart-pop {
    0% { transform: scale(1); }
    50% { transform: scale(1.45); }
    100% { transform: scale(1); }
  }
  .__ROOT_CLASS__ .im-msg-tool.liked {
    color: #F54A45 !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-like-badge {
    background: #23262E !important;
    border-color: rgba(255, 255, 255, 0.08) !important;
    color: #A0A5B2 !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-like-badge:hover {
    background: rgba(245, 74, 69, 0.15) !important;
    color: #FF6B66 !important;
    border-color: rgba(245, 74, 69, 0.3) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-like-badge.liked {
    background: rgba(245, 74, 69, 0.2) !important;
    border-color: rgba(245, 74, 69, 0.4) !important;
    color: #FF6B66 !important;
  }

  /* ---------- 钉钉式引用回复卡片 ---------- */
  .__ROOT_CLASS__ .im-quote-reply {
    border-left: 2px solid rgba(0, 0, 0, 0.28);
    padding: 3px 0 3px 8px;
    margin-bottom: 6px;
    cursor: pointer;
    border-radius: 1px;
    transition: background 0.15s, border-color 0.15s;
    user-select: none;
    max-width: 100%;
    overflow: hidden;
  }
  .__ROOT_CLASS__ .im-quote-reply:hover {
    background: rgba(0, 0, 0, 0.04);
    border-left-color: var(--im-blue);
  }
  .__ROOT_CLASS__ .im-quote-name {
    font-size: 12px;
    font-weight: 600;
    color: var(--im-text-2);
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .__ROOT_CLASS__ .im-quote-text {
    font-size: 12px;
    color: var(--im-text-3);
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 2px;
  }
  .__ROOT_CLASS__ .im-msg-me .im-quote-reply {
    border-left-color: rgba(26, 135, 255, 0.6);
  }
  .__ROOT_CLASS__ .im-msg-me .im-quote-name {
    color: #0A6FE0;
  }
  .__ROOT_CLASS__ .im-msg-me .im-quote-text {
    color: #4A6E9B;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-quote-reply {
    border-left-color: rgba(255, 255, 255, 0.25);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-quote-reply:hover {
    background: rgba(255, 255, 255, 0.05);
    border-left-color: var(--im-blue);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-quote-name {
    color: #B0B5BE;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-quote-text {
    color: #8A8F99;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-msg-me .im-quote-reply {
    border-left-color: rgba(26, 135, 255, 0.7);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-msg-me .im-quote-name {
    color: #4AA2FF;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-msg-me .im-quote-text {
    color: #7AA3D6;
  }
`;
  var CSS_FS = String.raw`
  /* ---------- Token ---------- */
  .__ROOT_CLASS__ {
    color-scheme: light !important;
    --im-accent: #3370FF;
    --im-accent-soft: #E8F0FF;
    --im-nav2-bg: #EBF0F4;
    --im-nav2-border: #DFE5EC;
    --im-text: #1F2329;
    --im-text-2: #646A73;
    --im-text-3: #8F959E;
    --im-bg: #FFFFFF;
    --im-chat-bg: #FFFFFF;
    --im-hover: #F5F6F7;
    --im-active: #E4EDFB;
    --im-bubble-other: #EEEFEE;
    --im-bubble-me: #E8F0FF;
    --im-border: #E8E9EB;
    --im-border-strong: #DEE0E3;
    --im-danger: #F54840;
    --im-rail-bg: #D2E0F1;
    --im-strip-bg: #FDFDFB;
    --im-nav: __RAIL_WIDTH__px;
    --im-nav2w: 0px;
    --im-strip: __STRIP_WIDTH__px;
    --im-list: __LIST_WIDTH__px;
    --im-header-h: 0px;
    --im-font: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif;

    --primary: var(--im-text);
    --primary-medium: var(--im-text-2);
    --primary-low: var(--im-text-3);
    --secondary: var(--im-bg);
    --tertiary: var(--im-accent);
    --header_background: #FFFFFF;
    --header_primary: var(--im-text);
    --d-hover: var(--im-hover);
  }

  /* 整站写死光明：覆盖系统/站点暗色偏好 */
  html.__ROOT_CLASS__,
  html.__ROOT_CLASS__ body {
    color-scheme: light !important;
  }

  /* ---------- 字体与基础 ---------- */
  .__ROOT_CLASS__ body { font-family: var(--im-font) !important; }

  /* 站点无全局 border-box：自绘面板统一盒模型，否则 padding 会加宽导致互相堆叠 */
  .im-rail, .im-rail *,
  .im-strip, .im-strip *,
  .im-list-panel, .im-list-panel *,
  .im-chat-panel, .im-chat-panel *,
  .im-mode-fab { box-sizing: border-box; }

  /* ---------- 顶栏视觉隐藏（保留 DOM，供 user-menu 挂载/点击） ---------- */
  .__ROOT_CLASS__ .d-header-wrap,
  .__ROOT_CLASS__ .d-header {
    position: fixed !important;
    left: 0 !important; top: 0 !important;
    width: 0 !important; height: 0 !important;
    max-width: 0 !important; max-height: 0 !important;
    overflow: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
    margin: 0 !important; padding: 0 !important;
    border: none !important;
    clip: rect(0, 0, 0, 0) !important;
    z-index: -1 !important;
  }
  /* 允许脚本对用户按钮做 programmatic click */
  .__ROOT_CLASS__ #current-user,
  .__ROOT_CLASS__ #toggle-current-user,
  .__ROOT_CLASS__ .header-dropdown-toggle.current-user {
    pointer-events: auto !important;
  }
  .__ROOT_CLASS__ #main-outlet-wrapper {
    padding-top: 0 !important;
    margin-left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip)) !important;
  }

  /* ---------- 展开栏：原生侧栏原样搬入（内容与文案不变，≡ 滑出） ---------- */
  .__ROOT_CLASS__.im-nav2-open { --im-nav2w: __NAV2_WIDTH__px; }
  html.__ROOT_CLASS__ body .sidebar-wrapper {
    display: block !important;
    position: fixed;
    left: var(--im-nav); top: 0; bottom: 0;
    width: __NAV2_WIDTH__px !important;
    background-color: #FFFFFF !important;
    background-image: none !important;
    backdrop-filter: none !important;
    box-shadow: none !important;
    border-right: 1px solid var(--im-border);
    z-index: 300;
    transform: translateX(-105%);
    visibility: hidden;
    transition: transform 0.18s ease, visibility 0.18s;
    /* 站点可能是深色方案：强制飞书浅色调色板 */
    --primary: var(--im-text);
    --primary-medium: var(--im-text-2);
    --primary-low: var(--im-text-3);
    --primary-low-mid: #BBBFC4;
    --primary-very-low: #F0F2F5;
    --primary-50: #F5F6F7;
    --primary-100: #EBEDEF;
    --primary-200: #E8E9EB;
    --primary-300: #DEE0E3;
    --secondary: #FFFFFF;
    --tertiary: var(--im-accent);
    --quaternary: var(--im-accent);
    --d-hover: var(--im-hover);
    --d-sidebar-background: #FFFFFF;
    --d-sidebar-border-color: var(--im-border);
    color: var(--im-text);
  }
  /* 可能盖住白底的子层/伪层一律透明 */
  html.__ROOT_CLASS__ body .sidebar-wrapper *,
  html.__ROOT_CLASS__ body .sidebar-wrapper *::before,
  html.__ROOT_CLASS__ body .sidebar-wrapper *::after {
    background-color: transparent !important;
    background-image: none !important;
    backdrop-filter: none !important;
  }
  .__ROOT_CLASS__.im-nav2-open .sidebar-wrapper {
    transform: none;
    visibility: visible;
  }
  /*
   * 锁定态把 #main-outlet-wrapper 设成 pointer-events:none，
   * 而 Discourse 的 .sidebar-wrapper 在其内部 → 展开后只能看不能点。
   * 侧栏自身及子元素显式恢复点击。
   */
  .__ROOT_CLASS__ .sidebar-wrapper,
  .__ROOT_CLASS__ .sidebar-wrapper * {
    pointer-events: auto !important;
  }
  html.__ROOT_CLASS__ body .sidebar-wrapper .sidebar-container {
    height: 100%;
    border-right: none;
  }
  /* 侧栏内部元素统一到飞书浅色观感 */
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-header,
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-header-text {
    color: var(--im-text-3) !important;
  }
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-link {
    color: var(--im-text-2) !important;
    border-radius: 8px;
    transition: background-color 0.15s;
  }
  html.__ROOT_CLASS__ body .sidebar-wrapper .sidebar-section-link:hover {
    background-color: var(--im-hover) !important;
    color: var(--im-text) !important;
  }
  html.__ROOT_CLASS__ body .sidebar-wrapper .sidebar-section-link.active {
    background-color: var(--im-active) !important;
    color: var(--im-accent) !important;
  }
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-content svg,
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-link-prefix {
    color: var(--im-text-3);
  }
  /* 底部黑色聊天抽屉与侧栏底栏（用户栏）会破坏三栏观感，隐藏（不限于 sidebar 内部） */
  .__ROOT_CLASS__ .chat-drawer-container,
  .__ROOT_CLASS__ #chat-drawer,
  .__ROOT_CLASS__ .chat-drawer,
  .__ROOT_CLASS__ [class*="sidebar-footer"],
  .__ROOT_CLASS__ [id*="chat-drawer"] {
    display: none !important;
  }

  /* ---------- 窄图标条：通知类型筛选 ---------- */
  .im-strip {
    position: fixed;
    left: calc(var(--im-nav) + var(--im-nav2w));
    top: 0; bottom: 0;
    width: var(--im-strip);
    background: var(--im-strip-bg);
    border-right: 1px solid var(--im-border);
    display: flex; flex-direction: column; align-items: center;
    gap: 6px; padding: 14px 0;
    z-index: 250;
    font-family: var(--im-font);
    transition: left 0.18s ease;
  }
  .im-strip-item {
    width: 32px; height: 32px; border-radius: 8px;
    border: 0; padding: 0; background: transparent;
    display: flex; align-items: center; justify-content: center;
    color: var(--im-text-2);
    position: relative; flex-shrink: 0;
    cursor: pointer; user-select: none;
    font-family: var(--im-font);
    transition: background 0.12s ease, color 0.12s ease;
  }
  .im-strip-item:hover {
    background: var(--im-hover);
    color: var(--im-text);
  }
  .im-strip-item.active {
    background: var(--im-accent-soft);
    color: var(--im-accent);
  }
  .im-strip-item svg { width: 17px; height: 17px; }
  .im-strip-badge {
    position: absolute; top: -4px; right: -10px;
    min-width: 14px; height: 14px; padding: 0 4px;
    background: var(--im-danger); color: #fff;
    font-size: 9px; line-height: 14px; text-align: center;
    border-radius: 7px; font-weight: 500;
  }
  /* 左侧栏头像通知：仅在 html.im-notif-open 时显示，避免关不掉 */
  .__ROOT_CLASS__ .user-menu.im-user-menu-float,
  .__ROOT_CLASS__ .user-menu.revamped.menu-panel.im-user-menu-float,
  .__ROOT_CLASS__ .user-menu.menu-panel.im-user-menu-float {
    display: none !important;
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
  .__ROOT_CLASS__.im-notif-open .user-menu.im-user-menu-float,
  .__ROOT_CLASS__.im-notif-open .user-menu.revamped.menu-panel.im-user-menu-float,
  .__ROOT_CLASS__.im-notif-open .user-menu.menu-panel.im-user-menu-float {
    display: block !important;
    position: fixed !important;
    left: var(--im-nav) !important;
    top: 14px !important;
    right: auto !important;
    bottom: auto !important;
    width: 320px !important;
    max-width: min(320px, calc(100vw - var(--im-nav) - 12px)) !important;
    max-height: calc(100vh - 28px) !important;
    margin: 0 !important;
    z-index: 450 !important;
    box-shadow: 0 8px 28px rgba(31, 35, 41, 0.18) !important;
    border-radius: 8px !important;
    overflow: auto !important;
    pointer-events: auto !important;
    opacity: 1 !important;
    visibility: visible !important;
    background: #fff !important;
    color: var(--im-text) !important;
    clip: auto !important;
  }

  /* ---------- 最左：飞书文字导航栏（复刻飞书，除展开钮外纯装饰） ---------- */
  .im-rail {
    position: fixed; left: 0; top: 0; bottom: 0;
    width: var(--im-nav);
    background: var(--im-rail-bg);
    border-right: 1px solid var(--im-nav2-border);
    display: flex; flex-direction: column;
    padding: 26px 12px 14px;
    z-index: 400;
    font-family: var(--im-font);
  }
  .im-rail-head {
    display: flex; align-items: center; justify-content: space-between;
    padding: 2px 4px 12px;
  }
  .im-rail-avatar-wrap {
    position: relative; flex-shrink: 0;
    width: 40px; height: 40px;
  }
  .im-rail-avatar {
    width: 40px; height: 40px; border-radius: 50%;
    overflow: hidden; cursor: pointer; border: none; padding: 0;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 15px; font-weight: 600;
    flex-shrink: 0; position: relative;
  }
  .im-rail-avatar img { width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
  .im-rail-avatar.is-notif-pinned {
    box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--im-accent);
  }
  .im-rail-avatar-badge {
    position: absolute; top: -4px; right: -6px;
    min-width: 18px; height: 18px; padding: 0 5px;
    background: var(--im-danger); color: #fff;
    font-size: 11px; line-height: 18px; text-align: center;
    border-radius: 9px; font-weight: 600;
    box-shadow: 0 0 0 2px var(--im-rail-bg);
    pointer-events: none; z-index: 2;
  }
  .im-rail-toggle {
    width: 28px; height: 28px; border-radius: 50%;
    border: 1.5px solid var(--im-text-2); background: transparent;
    color: var(--im-text-2); cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    padding: 0; transition: background 0.15s; flex-shrink: 0;
  }
  .im-rail-toggle:hover { background: rgba(255,255,255,0.7); }
  .im-rail-toggle svg { width: 15px; height: 15px; }
  .__ROOT_CLASS__.im-nav2-open .im-rail-toggle { background: #fff; }
  .im-rail-items { display: flex; flex-direction: column; gap: 4px; overflow-y: auto; flex: 1; min-height: 0; }
  .im-rail-items::-webkit-scrollbar { display: none; }
  .im-rail-bottom {
    margin-top: auto; flex-shrink: 0; padding-top: 8px;
    display: flex; flex-direction: column; gap: 4px;
  }
  .im-dark-toggle {
    cursor: pointer !important;
    width: 100%; border: none; background: transparent;
    font: inherit; text-align: left;
  }
  .im-dark-toggle:hover { background: rgba(255,255,255,0.55); }
  .im-dark-toggle.is-on {
    color: var(--im-accent); background: var(--im-accent-soft); font-weight: 600;
  }
  .im-dark-toggle.is-on svg { color: var(--im-accent); }
  .im-rail-item {
    display: flex; align-items: center; gap: 12px;
    height: 44px; padding: 0 12px;
    border-radius: 10px;
    color: var(--im-text); font-size: 15px;
    position: relative; flex-shrink: 0;
    cursor: default; user-select: none;
  }
  .im-rail-item svg { width: 20px; height: 20px; color: var(--im-text-2); flex-shrink: 0; }
  .im-rail-item.active {
    background: #fff; font-weight: 600;
    box-shadow: 0 1px 2px rgba(0,0,0,0.05);
  }
  .im-rail-item.active svg { color: var(--im-accent); }
  .im-rail-badge {
    margin-left: auto;
    min-width: 18px; height: 18px; padding: 0 5px;
    background: var(--im-danger); color: #fff;
    font-size: 11px; line-height: 18px; text-align: center;
    border-radius: 9px; font-weight: 500;
  }

  /* ---------- 分类色点（右栏分类 tab 使用） ---------- */
  .im-nav2-cat-dot {
    width: 10px; height: 10px; border-radius: 3px;
    flex-shrink: 0; margin: 0 4px;
  }

  /* ---------- 中栏置顶横排 ---------- */
  .im-list-pins {
    display: flex; gap: 14px;
    padding: 4px 16px 12px;
    overflow-x: auto; flex-shrink: 0;
  }
  .im-list-pins::-webkit-scrollbar { display: none; }
  .im-pin {
    display: flex; flex-direction: column; align-items: center; gap: 5px;
    text-decoration: none !important; border: none !important;
    width: 52px; flex-shrink: 0; cursor: pointer;
  }
  .im-pin-avatar {
    width: 44px; height: 44px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 13px; font-weight: 600;
    overflow: hidden;
  }
  .im-pin-avatar.is-text-avatar {
    box-sizing: border-box;
    padding: 2px;
    text-align: center;
  }
  .im-pin-avatar .im-avatar-text {
    line-height: 1.05; font-weight: 600;
    overflow: hidden; word-break: break-all;
    font-size: 9px;
  }
  .im-pin-avatar .im-avatar-text[data-len="3"] { font-size: 11px; }
  .im-pin-avatar .im-avatar-text[data-len="4"] {
    font-size: 10px; line-height: 1.15;
    width: 2.2em; text-align: center;
  }
  .im-pin-avatar .im-avatar-text[data-len="5"] { font-size: 8px; }
  .im-pin-avatar img { width: 100%; height: 100%; object-fit: cover; }
  .im-pin-name {
    font-size: 11px; color: var(--im-text-2);
    max-width: 52px; overflow: hidden;
    white-space: nowrap; text-overflow: ellipsis;
  }

  /* ---------- 聊天 header 头像与 tab 条（飞书：药丸 tab + 标题旁元信息） ---------- */
  .im-chat-head-main { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .im-chat-avatar {
    width: 38px; height: 38px; border-radius: 50%;
    flex-shrink: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 13px; font-weight: 600;
  }
  /* 头像图占满容器：无此规则 img 按原尺寸渲染，会在小容器里被裁成局部放大 */
  .im-chat-avatar img { display: block; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
  .im-chat-tabs {
    height: 38px; flex-shrink: 0;
    background: var(--im-bg);
    display: flex; align-items: center; gap: 6px;
    padding: 0 20px 6px;
  }
  .im-chat-tab {
    font-size: 13px; color: var(--im-text-2);
    text-decoration: none !important; border: none !important;
    cursor: pointer; position: relative;
    height: 28px; padding: 0 10px; border-radius: 8px;
    display: inline-flex; align-items: center; gap: 5px;
  }
  .im-chat-tab svg { width: 15px; height: 15px; flex-shrink: 0; }
  .im-chat-tab:hover { background: var(--im-hover); }
  .im-chat-tab.active {
    background: var(--im-accent-soft);
    color: var(--im-accent); font-weight: 500;
  }
  .im-chat-tab .im-nav2-cat-dot { width: 8px; height: 8px; border-radius: 2px; margin: 0; }

  /* ---------- 栏间拖拽调宽 ---------- */
  .im-list-resizer,
  .im-rail-resizer {
    position: fixed;
    top: 0; bottom: 0;
    width: 9px;
    transform: translateX(-50%);
    cursor: col-resize;
    touch-action: none;
  }
  .im-list-resizer {
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip) + var(--im-list));
    z-index: 440; /* 高于聊天面板(420)，低于通知浮层 */
  }
  .im-rail-resizer {
    left: var(--im-nav);
    z-index: 405; /* 高于导航栏(400)，低于通知浮层 */
  }
  html.im-nav2-open .im-rail-resizer { display: none; } /* 抽屉展开时避免与原生侧栏重叠 */
  .im-list-resizer::after,
  .im-rail-resizer::after {
    content: "";
    position: absolute;
    top: 0; bottom: 0; left: 50%;
    width: 2px;
    transform: translateX(-50%);
    background: var(--im-border);
    transition: background 0.15s;
  }
  .im-list-resizer:hover::after,
  .im-list-resizer.dragging::after,
  .im-rail-resizer:hover::after,
  .im-rail-resizer.dragging::after { background: var(--im-accent); }
  html:not(.__ROOT_CLASS__) .im-list-resizer,
  html:not(.__ROOT_CLASS__) .im-rail-resizer { display: none; }
  body.im-col-resizing,
  body.im-col-resizing * {
    cursor: col-resize !important;
    user-select: none !important;
  }
  @media (max-width: 1000px) {
    .im-list-resizer { display: none; }
  }

  /* ---------- 隐藏原生主内容（三栏路由） ---------- */
  .__ROOT_CLASS__.__LOCK_CLASS__ body { overflow: hidden !important; }
  .__ROOT_CLASS__.__LOCK_CLASS__ #main-outlet > * {
    visibility: hidden !important;
    height: 0 !important;
    overflow: hidden !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
  }

  /* ---------- 中栏：会话列表 ---------- */
  .im-list-panel {
    position: fixed;
    top: var(--im-header-h);
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip));
    width: var(--im-list);
    bottom: 0;
    background: var(--im-bg);
    border-right: 1px solid var(--im-border);
    display: flex;
    flex-direction: column;
    z-index: 200;
    font-family: var(--im-font);
  }
  .im-list-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px 8px;
    flex-shrink: 0;
  }
  .im-list-title {
    font-size: 16px;
    font-weight: 600;
    color: var(--im-text);
    display: flex; align-items: center; gap: 8px;
  }
  .im-list-title svg { width: 17px; height: 17px; color: var(--im-text-2); }
  .im-list-actions { display: flex; gap: 6px; }
  .im-list-nav-toggle[aria-expanded="true"] { color: var(--im-accent); background: var(--im-accent-soft); }
  .im-list-nav {
    display: none !important;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0 12px 10px;
    flex-shrink: 0;
    border-bottom: 1px solid var(--im-border);
  }
  .im-list-nav.open,
  .im-list-panel.im-list-nav-open .im-list-nav {
    display: flex !important;
  }
  .im-list-nav a {
    display: inline-flex; align-items: center;
    height: 28px; padding: 0 10px;
    border-radius: 14px;
    font-size: 12px; line-height: 1;
    color: var(--im-text-2) !important;
    text-decoration: none !important;
    border: 1px solid var(--im-border) !important;
    background: var(--im-bg);
    transition: background 0.15s, color 0.15s, border-color 0.15s;
  }
  .im-list-nav a:hover {
    background: var(--im-hover);
    color: var(--im-text) !important;
  }
  .im-list-nav a.active {
    background: var(--im-accent-soft);
    color: var(--im-accent) !important;
    border-color: #C2D4FF !important;
    font-weight: 500;
  }
  .im-icon-btn {
    width: 32px; height: 32px;
    border: none; border-radius: 8px;
    background: transparent; color: var(--im-text-2);
    cursor: pointer; display: inline-flex;
    align-items: center; justify-content: center;
    transition: background 0.15s;
    padding: 0;
  }
  .im-icon-btn:hover { background: var(--im-hover); }
  .im-icon-btn svg { width: 18px; height: 18px; }
  .im-list-body { flex: 1; overflow-y: auto; overscroll-behavior: contain; }
  .im-list-body::-webkit-scrollbar { width: 6px; }
  .im-list-body::-webkit-scrollbar-thumb { background: var(--im-border-strong); border-radius: 3px; }

  .im-conv {
    display: flex; gap: 12px;
    padding: 12px 16px;
    position: relative;
    text-decoration: none !important;
    cursor: pointer;
    transition: background 0.15s;
    border: none !important;
  }
  .im-conv:hover { background: var(--im-hover); }
  .im-conv.active { background: var(--im-active); }
  .im-conv-avatar {
    width: 40px; height: 40px; border-radius: 50%;
    flex-shrink: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 15px; font-weight: 600;
  }
  /* 伪装文字头像：保持圆形；实心 / 空心；字数 3～5 */
  .im-conv-avatar.is-text-avatar {
    box-sizing: border-box;
    padding: 3px;
    letter-spacing: 0;
    text-align: center;
  }
  .im-conv-avatar .im-avatar-text {
    line-height: 1.05; font-weight: 600;
    overflow: hidden;
    word-break: break-all;
    max-width: 100%;
    font-size: 10px;
  }
  .im-conv-avatar .im-avatar-text[data-len="3"] { font-size: 12px; }
  /* 四字：两行，每行 2 个 */
  .im-conv-avatar .im-avatar-text[data-len="4"] {
    font-size: 11px;
    line-height: 1.15;
    width: 2.2em;
    text-align: center;
  }
  .im-conv-avatar .im-avatar-text[data-len="5"] { font-size: 9px; }
  .im-conv-avatar img { width: 100%; height: 100%; object-fit: cover; }
  .im-mask-avatar-toggle.is-on {
    color: var(--im-accent); background: var(--im-accent-soft);
  }
  .im-conv-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .im-conv-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .im-conv-name {
    font-size: 14px; font-weight: 500; color: var(--im-text);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .im-conv-time { font-size: 12px; color: var(--im-text-3); flex-shrink: 0; }
  .im-conv-bottom { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .im-conv-msg {
    font-size: 13px; color: var(--im-text-3);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .im-conv-badge {
    /* 未读数压头像右上角（行 padding 16/12 + 头像 40 → 压角） */
    position: absolute; top: 7px; left: 48px; right: auto;
    min-width: 18px; height: 18px; padding: 0 5px;
    background: var(--im-danger); color: #fff;
    font-size: 11px; line-height: 18px; text-align: center;
    border-radius: 9px; flex-shrink: 0;
  }
  .im-list-status {
    padding: 14px; text-align: center;
    font-size: 12px; color: var(--im-text-3);
  }

  /* ---------- 右栏：聊天详情 ---------- */
  .im-chat-panel {
    position: fixed;
    top: var(--im-header-h);
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip) + var(--im-list));
    right: 0; bottom: 0;
    background: var(--im-chat-bg);
    display: flex; flex-direction: column;
    z-index: 420;
    font-family: var(--im-font);
  }
  .im-chat-header {
    height: 56px; flex-shrink: 0;
    background: var(--im-bg);
    border-bottom: 1px solid var(--im-border);
    display: flex; align-items: center;
    justify-content: space-between;
    padding: 0 20px; gap: 12px;
  }
  .im-chat-titles { min-width: 0; }
  .im-chat-title {
    font-size: 16px; font-weight: 600; color: var(--im-text);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .im-chat-sub { font-size: 12px; color: var(--im-text-3); margin-top: 1px; }
  .im-chat-actions { display: flex; gap: 4px; flex-shrink: 0; }
  .im-chat-body {
    flex: 1; overflow-y: auto;
    padding: 20px 24px;
    display: flex; flex-direction: column; gap: 16px;
    overscroll-behavior: contain;
  }
  .im-chat-body::-webkit-scrollbar { width: 6px; }
  .im-chat-body::-webkit-scrollbar-thumb { background: var(--im-border-strong); border-radius: 3px; }

  .im-msg { display: flex; gap: 10px; max-width: 78%; }
  .im-msg-other { align-self: flex-start; }
  .im-msg-me { align-self: flex-end; flex-direction: row-reverse; }
  .im-msg-avatar {
    width: 36px; height: 36px; border-radius: 50%;
    flex-shrink: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 14px; font-weight: 600;
  }
  .im-msg-avatar img { width: 100%; height: 100%; object-fit: cover; }
  .im-msg-me .im-msg-avatar { display: none; }
  .im-msg-content { min-width: 0; display: flex; flex-direction: column; position: relative; }
  .im-msg-me .im-msg-content { align-items: flex-end; }
  .im-msg-name { font-size: 12px; color: var(--im-text-3); margin-bottom: 4px; }
  .im-msg-me .im-msg-name { display: none; }
  .im-msg-bubble {
    padding: 10px 14px;
    font-size: 14px; line-height: 1.6;
    color: var(--im-text);
    word-break: break-word;
    overflow-wrap: anywhere;
  }
  .im-msg-other .im-msg-bubble {
    background: var(--im-bubble-other);
    border-radius: 2px 8px 8px 8px;
  }
  .im-msg-me .im-msg-bubble {
    background: var(--im-bubble-me);
    border-radius: 8px 2px 8px 8px;
  }
  .im-msg-bubble p { margin: 0 0 8px; }
  .im-msg-bubble p:last-child { margin-bottom: 0; }
  .im-msg-bubble img { max-width: 100%; border-radius: 6px; }
  .im-msg-bubble pre {
    background: rgba(127,127,127,0.12);
    padding: 8px 10px; border-radius: 6px;
    overflow-x: auto; font-size: 13px;
  }
  .im-msg-bubble code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .im-msg-bubble blockquote {
    margin: 0 0 8px; padding: 4px 10px;
    border-left: 3px solid var(--im-accent);
    background: rgba(51,112,255,0.06);
    border-radius: 0 6px 6px 0;
  }
  .im-msg-bubble a { color: var(--im-accent); }
  .im-msg-meta {
    font-size: 11px; color: var(--im-text-3);
    margin-top: 4px; display: flex; gap: 8px; align-items: center;
  }
  .im-msg-time-sep {
    align-self: center;
    font-size: 12px; color: var(--im-text-3);
    padding: 2px 10px;
  }
  .im-msg-tools {
    position: absolute; top: -14px; right: 0; z-index: 5;
    display: flex; align-items: center; gap: 2px;
    background: var(--im-bg);
    border: 1px solid var(--im-border);
    border-radius: 8px;
    padding: 2px;
    box-shadow: 0 2px 8px rgba(31, 35, 41, 0.1);
    opacity: 0; visibility: hidden;
    transition: opacity 0.15s ease;
  }
  .im-msg:hover .im-msg-tools { opacity: 1; visibility: visible; }
  .im-msg-me .im-msg-tools { right: auto; left: 0; }
  .im-msg-tool {
    width: 26px; height: 26px;
    display: flex; align-items: center; justify-content: center;
    border: none; background: transparent; cursor: pointer;
    border-radius: 6px; color: var(--im-text-2);
    padding: 0;
  }
  .im-msg-tool svg { width: 15px; height: 15px; }
  .im-msg-tool:hover { background: var(--im-hover); color: var(--im-accent); }
  .im-msg-tool.liked { color: var(--im-accent); }

  .im-chat-empty, .im-chat-error, .im-chat-loading {
    margin: auto;
    display: flex; flex-direction: column;
    align-items: center; gap: 10px;
    color: var(--im-text-3); font-size: 14px;
    text-align: center; padding: 40px 20px;
  }
  .im-chat-empty svg, .im-chat-error svg {
    width: 56px; height: 56px; opacity: 0.5;
  }
  .im-empty-btn {
    margin-top: 6px;
    border: 1px solid var(--im-border-strong);
    background: var(--im-bg); color: var(--im-text-2);
    border-radius: 6px; height: 32px; padding: 0 14px;
    font-size: 13px; cursor: pointer; font-family: var(--im-font);
  }
  .im-empty-btn:hover { background: var(--im-hover); }

  /* ---------- 右栏底部：IM 输入框 ---------- */

  /* 锁定态：原生主区不要抢走点击；关闭态 composer 直接隐藏 */
  .__ROOT_CLASS__.__LOCK_CLASS__ #main-outlet-wrapper,
  .__ROOT_CLASS__.__LOCK_CLASS__ #main-outlet {
    pointer-events: none !important;
  }
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control:not(.open):not(.fullscreen):not(.edit-title) {
    display: none !important;
    pointer-events: none !important;
    z-index: 0 !important;
  }
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control.open,
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control.edit-title,
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control.fullscreen {
    display: block !important;
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip) + var(--im-list)) !important;
    right: 0 !important;
    width: auto !important;
    max-width: none !important;
    z-index: 600 !important;
    visibility: visible !important;
    pointer-events: auto !important;
    border-radius: 12px 12px 0 0 !important;
    box-shadow: 0 -8px 28px rgba(0,0,0,0.12) !important;
  }
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control .reply-area {
    max-width: none !important;
    padding-left: 20px !important;
    padding-right: 20px !important;
  }

  /* ---------- native 模式悬浮恢复钮 ---------- */
  .im-mode-fab {
    position: fixed; right: 20px; bottom: 20px; z-index: 10000;
    width: 44px; height: 44px; border-radius: 50%;
    background: #3370FF; color: #fff; border: none; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 4px 14px rgba(51,112,255,0.4);
  }
  .im-mode-fab svg { width: 22px; height: 22px; }

  /* ---------- splash ---------- */
  .__ROOT_CLASS__ #d-splash { background: var(--im-bg) !important; }
  .__ROOT_CLASS__ #d-splash .preloader-image { display: none !important; }
  .__ROOT_CLASS__ #d-splash .splash-logo-container {
    width: 96px !important; height: 96px !important;
    background-image: var(--im-splash-logo) !important;
    background-size: contain !important;
    background-repeat: no-repeat !important;
    animation: none !important;
  }
  .__ROOT_CLASS__ #d-splash .dots { background-color: #3370FF !important; filter: none !important; }

  /* ---------- 窄屏降级 ---------- */
  @media (max-width: 1280px) {
    .__ROOT_CLASS__ { --im-list: 320px; }
  }
  @media (max-width: 1000px) {
    .__ROOT_CLASS__ { --im-nav2w: 0px !important; --im-strip: 0px !important; }
    .im-strip { display: none; }
    .__ROOT_CLASS__.__LOCK_CLASS__ .im-list-panel { width: calc(100% - var(--im-nav)); left: var(--im-nav); }
    .__ROOT_CLASS__.__LOCK_CLASS__.im-topic-open .im-list-panel { display: none; }
    .__ROOT_CLASS__.__LOCK_CLASS__:not(.im-topic-open) .im-chat-panel { display: none; }
    .__ROOT_CLASS__.__LOCK_CLASS__ .im-chat-panel { left: var(--im-nav); }
    .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control { left: calc(var(--im-nav) + 12px) !important; right: 12px !important; }
  }

  /* ---------- 深色模式 token + 硬编码覆盖 ---------- */
  .__ROOT_CLASS__.__DARK_CLASS__ {
    color-scheme: dark !important;
    --im-accent: #4C82FF;
    --im-accent-soft: #1A2A4D;
    --im-nav2-bg: #1B1F26;
    --im-nav2-border: #2A3038;
    --im-text: #E5E6EB;
    --im-text-2: #A0A6B0;
    --im-text-3: #7B828C;
    --im-bg: #171A1F;
    --im-chat-bg: #12151A;
    --im-hover: #22272E;
    --im-active: #243148;
    --im-bubble-other: #2A2F36;
    --im-bubble-me: #1A2F55;
    --im-border: #2A3038;
    --im-border-strong: #3A424C;
    --im-danger: #F54840;
    --im-rail-bg: #1B2230;
    --im-strip-bg: #171A1F;
    --header_background: #171A1F;
    --header_primary: var(--im-text);
    --secondary: var(--im-bg);
    --primary: var(--im-text);
    --primary-medium: var(--im-text-2);
    --primary-low: var(--im-text-3);
    --d-hover: var(--im-hover);
  }
  html.__ROOT_CLASS__.__DARK_CLASS__,
  html.__ROOT_CLASS__.__DARK_CLASS__ body {
    color-scheme: dark !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-toggle:hover {
    background: rgba(255,255,255,0.08);
  }
  .__ROOT_CLASS__.__DARK_CLASS__.im-nav2-open .im-rail-toggle {
    background: #2A3140;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-dark-toggle:hover {
    background: rgba(255,255,255,0.08);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-item.active {
    background: #2A3140;
    box-shadow: none;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-panel,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-header,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-body {
    background: var(--im-bg);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chat-panel,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chat-header {
    background: var(--im-chat-bg);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chat-header {
    border-bottom-color: var(--im-border);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-header {
    border-bottom-color: var(--im-border);
  }
  html.__ROOT_CLASS__.__DARK_CLASS__ body .sidebar-wrapper {
    background-color: var(--im-nav2-bg) !important;
    --primary: var(--im-text);
    --primary-medium: var(--im-text-2);
    --primary-low: var(--im-text-3);
    --primary-low-mid: #6B7280;
    --primary-very-low: #22272E;
    --primary-50: #1B1F26;
    --primary-100: #22272E;
    --primary-200: #2A3038;
    --primary-300: #3A424C;
    --secondary: var(--im-nav2-bg);
    --tertiary: var(--im-accent);
    --quaternary: var(--im-accent);
    --d-hover: var(--im-hover);
    --d-sidebar-background: var(--im-nav2-bg);
    --d-sidebar-border-color: var(--im-border);
    color: var(--im-text);
  }
  .__ROOT_CLASS__.__DARK_CLASS__.im-notif-open .user-menu.im-user-menu-float,
  .__ROOT_CLASS__.__DARK_CLASS__.im-notif-open .user-menu.revamped.menu-panel.im-user-menu-float,
  .__ROOT_CLASS__.__DARK_CLASS__.im-notif-open .user-menu.menu-panel.im-user-menu-float {
    background: var(--im-bg) !important;
    color: var(--im-text) !important;
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-avatar.is-notif-pinned {
    box-shadow: 0 0 0 2px var(--im-rail-bg), 0 0 0 4px var(--im-accent);
  }
`;
  var CSS_WECOM = String.raw`
  /* ---------- Token（企业微信 5.x 展开导航版基准） ---------- */
  .__ROOT_CLASS__ {
    color-scheme: light !important;
    --wc-blue: #4389F5;
    --wc-blue-hover: #2F78E8;
    --wc-blue-soft: #DCEBFF;
    --wc-blue-chip: #DCEBFF;
    --wc-title: #4389F5;
    --wc-accent: #4389F5;
    --wc-accent-soft: #DCEBFF;
    --wc-accent-strong: #2D78E7;
    --wc-nav2-bg: #FFFFFF;
    --wc-nav2-border: #D6DEE8;
    --wc-text: #172033;
    --wc-text-2: #526175;
    --wc-text-3: #8B98AA;
    --wc-text-4: #B5BFCC;
    --wc-bg: #FFFFFF;
    --wc-chat-bg: #F5F7FA;
    --wc-hover: #E7EEF8;
    --wc-active: #4B8FF7;
    --wc-bubble-other: #E4E7EC;
    --wc-bubble-me: #BDE4FF;
    --wc-border: #D9E0E9;
    --wc-border-strong: #C5CFDB;
    --wc-danger: #FA5151;
    --wc-rail-bg: #D6E4F4;
    --im-strip-bg: transparent;
    --im-nav: __RAIL_WIDTH__px;
    --im-nav2w: 0px;
    --im-strip: __STRIP_WIDTH__px;
    --im-list: __LIST_WIDTH__px;
    --im-header-h: __TITLEBAR_HEIGHT__px;
    --wc-font: "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Helvetica Neue", Inter, -apple-system, BlinkMacSystemFont, sans-serif;
    --radius: 6px;

    --primary: var(--wc-text);
    --primary-medium: var(--wc-text-2);
    --primary-low: var(--wc-text-3);
    --secondary: var(--wc-bg);
    --tertiary: var(--wc-accent);
    --header_background: #FFFFFF;
    --header_primary: var(--wc-text);
    --d-hover: var(--wc-hover);
  }

  /* 整站颜色模式：由运行时同步 html/body 与站点 stylesheet */
  html.__ROOT_CLASS__,
  html.__ROOT_CLASS__ body {
    color-scheme: light !important;
  }

  /* ---------- 字体与基础 ---------- */
  .__ROOT_CLASS__ body { font-family: var(--wc-font) !important; }

  /* 站点无全局 border-box：自绘面板统一盒模型，否则 padding 会加宽导致互相堆叠 */
  .im-rail, .im-rail *,
  .im-strip, .im-strip *,
  .im-list-panel, .im-list-panel *,
  .im-chat-panel, .im-chat-panel *,
  .im-mode-fab { box-sizing: border-box; }

  /* ---------- 顶栏视觉隐藏（保留 DOM，供 user-menu 挂载/点击） ---------- */
  .__ROOT_CLASS__ .d-header-wrap,
  .__ROOT_CLASS__ .d-header {
    position: fixed !important;
    left: 0 !important; top: 0 !important;
    width: 0 !important; height: 0 !important;
    max-width: 0 !important; max-height: 0 !important;
    overflow: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
    margin: 0 !important; padding: 0 !important;
    border: none !important;
    clip: rect(0, 0, 0, 0) !important;
    z-index: -1 !important;
  }
  /* 允许脚本对用户按钮做 programmatic click */
  .__ROOT_CLASS__ #current-user,
  .__ROOT_CLASS__ #toggle-current-user,
  .__ROOT_CLASS__ .header-dropdown-toggle.current-user {
    pointer-events: auto !important;
  }
  .__ROOT_CLASS__ #main-outlet-wrapper {
    padding-top: var(--im-header-h) !important;
    margin-left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip)) !important;
  }

  /* ---------- 展开栏：原生侧栏原样搬入（内容与文案不变，≡ 滑出） ---------- */
  .__ROOT_CLASS__.im-nav2-open { --im-nav2w: __NAV2_WIDTH__px; }
  html.__ROOT_CLASS__ body .sidebar-wrapper {
    display: block !important;
    position: fixed;
    left: var(--im-nav); top: 0; bottom: 0;
    width: __NAV2_WIDTH__px !important;
    background-color: #FFFFFF !important;
    background-image: none !important;
    backdrop-filter: none !important;
    box-shadow: none !important;
    border-right: 1px solid var(--wc-border);
    z-index: 600;
    transform: translateX(-105%);
    visibility: hidden;
    transition: transform 0.18s ease, visibility 0.18s;
    /* 站点可能是深色方案：强制企业微信浅色调色板 */
    --primary: var(--wc-text);
    --primary-medium: var(--wc-text-2);
    --primary-low: var(--wc-text-3);
    --primary-low-mid: #BBBFC4;
    --primary-very-low: #F0F2F5;
    --primary-50: #F5F6F7;
    --primary-100: #EBEDEF;
    --primary-200: #E8E9EB;
    --primary-300: #DEE0E3;
    --secondary: #FFFFFF;
    --tertiary: var(--wc-accent);
    --quaternary: var(--wc-accent);
    --d-hover: var(--wc-hover);
    --d-sidebar-background: #FFFFFF;
    --d-sidebar-border-color: var(--wc-border);
    color: var(--wc-text);
  }
  /* 可能盖住白底的子层/伪层一律透明 */
  html.__ROOT_CLASS__ body .sidebar-wrapper *,
  html.__ROOT_CLASS__ body .sidebar-wrapper *::before,
  html.__ROOT_CLASS__ body .sidebar-wrapper *::after {
    background-color: transparent !important;
    background-image: none !important;
    backdrop-filter: none !important;
  }
  .__ROOT_CLASS__.im-nav2-open .sidebar-wrapper {
    transform: none;
    visibility: visible;
  }
  /*
   * 锁定态把 #main-outlet-wrapper 设成 pointer-events:none，
   * 而 Discourse 的 .sidebar-wrapper 在其内部 → 展开后只能看不能点。
   * 侧栏自身及子元素显式恢复点击。
   */
  .__ROOT_CLASS__ .sidebar-wrapper,
  .__ROOT_CLASS__ .sidebar-wrapper * {
    pointer-events: auto !important;
  }
  html.__ROOT_CLASS__ body .sidebar-wrapper .sidebar-container {
    height: 100%;
    border-right: none;
  }
  /* 侧栏内部元素统一到企业微信浅色观感 */
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-header,
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-header-text {
    color: var(--wc-text-3) !important;
  }
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-link {
    color: var(--wc-text-2) !important;
    border-radius: 8px;
    transition: background-color 0.15s;
  }
  html.__ROOT_CLASS__ body .sidebar-wrapper .sidebar-section-link:hover {
    background-color: var(--wc-hover) !important;
    color: var(--wc-text) !important;
  }
  html.__ROOT_CLASS__ body .sidebar-wrapper .sidebar-section-link.active {
    background-color: var(--wc-accent-soft) !important;
    color: var(--wc-accent-strong, var(--wc-accent)) !important;
  }
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-content svg,
  .__ROOT_CLASS__ .sidebar-wrapper .sidebar-section-link-prefix {
    color: var(--wc-text-3);
  }
  /* 底部黑色聊天抽屉与侧栏底栏（用户栏）会破坏三栏观感，隐藏（不限于 sidebar 内部） */
  .__ROOT_CLASS__ .chat-drawer-container,
  .__ROOT_CLASS__ #chat-drawer,
  .__ROOT_CLASS__ .chat-drawer,
  .__ROOT_CLASS__ [class*="sidebar-footer"],
  .__ROOT_CLASS__ [id*="chat-drawer"] {
    display: none !important;
  }

  /* ---------- 窄图标条：假 icon（纯装饰） ---------- */
  .im-strip {
    display: none !important;
  }
  .im-strip-item {
    width: 32px; height: 32px; border-radius: 8px;
    display: flex; align-items: center; justify-content: center;
    color: var(--wc-text-2);
    position: relative; flex-shrink: 0;
    cursor: default; user-select: none;
  }
  .im-strip-item svg { width: 17px; height: 17px; }
  .im-strip-badge {
    position: absolute; top: -4px; right: -10px;
    min-width: 14px; height: 14px; padding: 0 4px;
    background: var(--wc-danger); color: #fff;
    font-size: 9px; line-height: 14px; text-align: center;
    border-radius: 7px; font-weight: 500;
  }
  /* 左侧栏头像通知：仅在 html.im-notif-open 时显示，避免关不掉 */
  .__ROOT_CLASS__ .user-menu.im-user-menu-float,
  .__ROOT_CLASS__ .user-menu.revamped.menu-panel.im-user-menu-float,
  .__ROOT_CLASS__ .user-menu.menu-panel.im-user-menu-float {
    display: none !important;
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
  .__ROOT_CLASS__.im-notif-open .user-menu.im-user-menu-float,
  .__ROOT_CLASS__.im-notif-open .user-menu.revamped.menu-panel.im-user-menu-float,
  .__ROOT_CLASS__.im-notif-open .user-menu.menu-panel.im-user-menu-float {
    display: block !important;
    position: fixed !important;
    left: 8px !important;
    top: calc(var(--im-header-h) + 4px) !important;
    right: auto !important;
    bottom: auto !important;
    width: 320px !important;
    max-width: min(320px, calc(100vw - 20px)) !important;
    max-height: calc(100vh - 28px) !important;
    margin: 0 !important;
    z-index: 450 !important;
    box-shadow: 0 8px 28px rgba(31, 35, 41, 0.18) !important;
    border-radius: 8px !important;
    overflow: auto !important;
    pointer-events: auto !important;
    opacity: 1 !important;
    visibility: visible !important;
    background: #fff !important;
    color: var(--wc-text) !important;
    clip: auto !important;
  }

  /* ---------- 最左：企业微信文字导航栏（浅色渐变；仅「更多」可点，展开原生侧栏） ---------- */

  /* ---------- 顶部浅色 titlebar ---------- */
  .im-titlebar {
    position: fixed; left: 0; right: 0; top: 0;
    height: var(--im-header-h);
    background: linear-gradient(90deg, #D5E0F8 0%, #DCE4F9 100%);
    color: var(--wc-text);
    display: flex; align-items: center;
    padding: 0 10px;
    z-index: 500;
    font-family: var(--wc-font);
    user-select: none;
    gap: 8px;
  }
  /* 顶栏左侧：当前用户头像（沿用 rail-avatar 类名，复用通知菜单逻辑） */
  .im-titlebar .me-chip { position: relative; width: 26px; height: 26px; flex-shrink: 0; }
  .im-titlebar button.me-chip { border: 0; background: transparent; padding: 0; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px; }
  .im-titlebar button.me-chip:focus-visible { outline: 2px solid var(--im-accent, #1A87FF); outline-offset: 2px; }
  .im-titlebar .im-rail-avatar {
    width: 26px; height: 26px; border-radius: 6px; font-size: 11px;
  }
  .im-titlebar .im-rail-avatar-badge {
    top: -5px; right: -7px; min-width: 14px; height: 14px; padding: 0 3px;
    font-size: 9px; line-height: 14px; border-radius: 7px;
  }
  .im-titlebar .title-actions { display: flex; align-items: center; gap: 6px; margin-left: 8px; flex-shrink: 0; }
  .im-titlebar .t-btn {
    width: 28px; height: 28px; border: 0; background: transparent; color: var(--wc-text-2);
    border-radius: 6px; cursor: pointer; display: grid; place-items: center; padding: 0;
    position: relative;
  }
  .im-titlebar .t-btn:hover { background: rgba(0,0,0,.05); }
  .im-titlebar .t-btn .dot {
    position: absolute; top: 4px; right: 4px; width: 6px; height: 6px;
    background: var(--wc-danger); border-radius: 50%;
  }
  .im-titlebar .t-btn.ai {
    width: 24px; height: 24px; border-radius: 50%; color: #fff;
    background: conic-gradient(from 210deg, #7C5CFF, #1A87FF, #00C56C, #FFB020, #7C5CFF);
  }
  .im-titlebar .t-btn.ai svg { width: 12px; height: 12px; }
  .im-titlebar .t-btn svg { width: 16px; height: 16px; }

  .im-rail {
    position: fixed; left: 0; top: var(--im-header-h); bottom: 0;
    width: var(--im-nav);
    background: var(--wc-rail-bg);
    border-right: 1px solid #C9D9EB;
    color: #47617E;
    display: flex; flex-direction: column; align-items: stretch;
    padding: 10px 0 8px;
    z-index: 350;
    font-family: var(--wc-font);
    /* 不能 overflow:hidden：顶部组织 chip 的名称要溢出到中栏头部区 */
    overflow: visible;
  }
  .im-rail-head {
    width: 100%; flex-shrink: 0;
    height: 56px; display: flex; flex-direction: row; align-items: center;
    gap: 10px; padding: 0 14px;
    position: relative; z-index: 360;
  }
  /* wecom：顶部当前用户块（头像 + 用户名），复用 .im-rail-avatar 通知逻辑 */
  .im-rail-me, .im-rail-me-ava {
    width: 34px !important;
    height: 34px !important;
    border-radius: 4px !important;
    overflow: hidden !important;
    flex-shrink: 0 !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    position: relative;
  }
  .im-rail-me-ava img {
    width: 100% !important;
    height: 100% !important;
    object-fit: cover !important;
    border-radius: 4px !important;
    display: block !important;
  }
  .im-rail .im-rail-avatar-badge { top: -3px; right: -5px; box-shadow: 0 0 0 2px var(--wc-rail-bg); }
  .im-rail-user-name {
    min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: 14px; font-weight: 600; line-height: 1;
    color: #26384E;
  }
  .im-rail-org-chip {
    display: flex; align-items: center; gap: 6px;
    white-space: nowrap; cursor: pointer;
    border-radius: 6px; padding: 2px 4px; margin-left: -4px;
  }
  .im-rail-org-chip:hover { background: rgba(79,143,234,.09); }
  .im-rail-org-chip:hover .im-rail-org-name { color: var(--wc-accent-strong); }
  .im-rail-org-logo img { width: 100%; height: 100%; object-fit: cover; border-radius: 6px; }
  .im-rail-org-logo {
    width: 26px; height: 26px; border-radius: 6px; flex-shrink: 0;
    background: #2F88FF; color: #fff;
    display: grid; place-items: center; font-size: 12px; font-weight: 700;
  }
  .im-rail-org-name {
    min-width: 0; overflow: hidden; text-overflow: ellipsis;
    font-size: 12px; font-weight: 500; line-height: 1;
    color: #26384E;
  }
  .im-rail-org-chip > svg { width: 10px; height: 10px; color: #7B8CA1; flex-shrink: 0; }
  /* 头像基础样式（现挂在 titlebar 左侧，类名保留以复用通知逻辑） */
  .im-rail-avatar {
    width: 36px; height: 36px; border-radius: 8px;
    overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 13px; font-weight: 700;
    background: #F3A23A;
    cursor: pointer;
  }
  .im-rail-avatar img { width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
  .im-rail-avatar.is-notif-pinned {
    box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--wc-accent);
  }
  .im-rail-avatar-badge {
    position: absolute; top: -4px; right: -6px;
    min-width: 16px; height: 16px; padding: 0 4px;
    background: var(--wc-danger); color: #fff;
    font-size: 10px; font-weight: 700; line-height: 16px; text-align: center;
    border-radius: 8px;
    box-shadow: 0 0 0 2px #fff;
  }
  .im-rail-items {
    flex: 1; width: 100%; overflow: auto;
    display: flex; flex-direction: column; align-items: stretch;
    gap: 1px;
    padding: 4px 12px 8px;
  }
  .im-rail-items::-webkit-scrollbar { width: 0; }
  .im-rail-item {
    width: 100%; height: 40px; flex: 0 0 40px;
    border: 0; background: transparent; border-radius: 8px;
    display: flex; flex-direction: row; align-items: center; justify-content: flex-start;
    gap: 10px;
    padding: 0 10px; color: #3E5166; cursor: pointer; position: relative;
    font-size: 14px; line-height: 40px; text-align: left;
  }
  .im-rail-item svg { width: 18px; height: 18px; color: #5A6E86; flex-shrink: 0; }
  .im-rail-item span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .im-rail-item:hover { background: rgba(79,143,234,.09); }
  .im-rail-item.active {
    color: var(--wc-accent-strong);
    background: #CFE4FF;
    box-shadow: none;
  }
  .im-rail-item.active svg { color: var(--wc-accent-strong); }
  .im-rail-bottom { width: 100%; flex-shrink: 0; padding: 2px 12px 0; }
  .im-rail-bottom .im-rail-item { color: #536A84; }
  .im-rail-bottom .im-rail-item svg { color: #7187A0; }
  .im-theme-controls { position: relative; display: flex; flex-direction: column; gap: 1px; }
  .im-theme-toggle,
  .im-theme-options { position: relative; }
  .im-theme-toggle .im-theme-icon,
  .im-theme-options .im-theme-icon { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; }
  .im-theme-options { opacity: .82; }
  .im-theme-options:hover { opacity: 1; }
  .im-theme-menu[hidden] { display: none !important; }
  .im-theme-menu {
    position: fixed;
    left: calc(var(--im-nav) + 10px);
    bottom: 12px;
    z-index: 1200;
    width: 190px;
    padding: 7px;
    border: 1px solid var(--wc-border);
    border-radius: 10px;
    background: var(--wc-bg);
    box-shadow: 0 12px 30px rgba(31, 35, 41, .18);
    font-family: var(--wc-font);
  }
  .im-theme-menu-title { padding: 5px 8px 7px; color: var(--wc-text-3); font-size: 11px; }
  .im-theme-menu button {
    width: 100%; height: 34px; display: flex; align-items: center; gap: 8px;
    padding: 0 8px; border: 0; border-radius: 7px; background: transparent;
    color: var(--wc-text-2); font: 13px var(--wc-font); text-align: left; cursor: pointer;
  }
  .im-theme-menu button:hover { background: var(--wc-hover); color: var(--wc-text); }
  .im-theme-menu button.is-active { background: var(--wc-accent-soft); color: var(--wc-accent); font-weight: 600; }
  .im-theme-menu button svg { width: 16px; height: 16px; flex: 0 0 auto; }
  .im-rail-more.is-on { color: var(--wc-accent-strong); background: #CFE4FF; box-shadow: none; }
  .im-rail-more.is-on svg { color: var(--wc-accent-strong); }
  /* 右边缘拖拽柄：左右拉伸 rail */
  .im-rail-resizer {
    position: fixed; top: var(--im-header-h); bottom: 0;
    left: calc(var(--im-nav) - 3px); width: 6px;
    cursor: col-resize; z-index: 400;
    touch-action: none;
  }
  .im-rail-resizer:hover,
  .im-rail-resizer.dragging { background: rgba(67,137,245,.24); }
  /* 窄宽度 → 纯图标模式 */
  .im-rail-compact .im-rail-item { justify-content: center; padding: 0; gap: 0; }
  .im-rail-compact .im-rail-item span { display: none; }
  .im-rail-compact .im-rail-head { padding: 0; display: flex; justify-content: center; }
  .im-rail-compact .im-rail-org-name,
  .im-rail-compact .im-rail-org-chip > svg,
  .im-rail-compact .im-rail-user-name,
  .im-rail-compact .im-rail-group-title { display: none; }
  .im-rail-compact .im-rail-badge { left: auto; right: 6px; top: 6px; }
  /* 收起态共享规则在 core-extra（图标右上压角）；宽条徽标在行右侧垂直居中 */
  .im-rail-badge {
    position: absolute; top: 50%; left: auto; right: 10px; transform: translateY(-50%);
    min-width: 18px; height: 18px; padding: 0 5px;
    background: var(--wc-danger); color: #fff; border-radius: 9px;
    font-size: 10px; font-weight: 700; line-height: 18px; text-align: center;
  }
  .im-rail-dot {
    position: absolute; top: 50%; right: 10px; transform: translateY(-50%);
    width: 7px; height: 7px; border-radius: 50%;
    background: #FF574F;
  }
  /* wecom：分组区（官方 5.x「分组」列表） */
  .im-rail-groups { display: flex; flex-direction: column; margin-top: 10px; }
  .im-rail-group-title {
    height: 28px; display: flex; align-items: center; justify-content: space-between;
    padding: 0 10px; font-size: 12px; color: #8293A8;
    user-select: none;
  }
  .im-rail-group-title svg { width: 14px; height: 14px; color: #8293A8; }
  .im-rail-group-item { color: #536A84; }
  .im-rail-group-item svg { width: 16px; height: 16px; color: #6E829B; }
  .im-rail-count {
    margin-left: auto; flex-shrink: 0;
    min-width: 18px; height: 18px; padding: 0 5px;
    background: rgba(38,56,78,.08); color: #66788C;
    font-size: 11px; font-weight: 600; line-height: 18px; text-align: center;
    border-radius: 9px;
  }

  .im-nav2-cat-dot {
    width: 10px; height: 10px; border-radius: 3px;
    flex-shrink: 0; margin: 0 4px;
  }

  /* ---------- 聊天 header 头像与标题行 ---------- */
  .im-chat-head-main { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .im-chat-avatar {
    width: 28px; height: 28px; border-radius: 6px;
    flex-shrink: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 13px; font-weight: 600;
  }
  /* ---------- 聊天头：标题行（人数 + 分类 chip） ---------- */
  .im-chat-title-row { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .im-chat-count {
    display: inline-flex; align-items: center; gap: 2px;
    font-size: 12px; color: #8795A7; font-weight: 400; flex-shrink: 0;
  }
  .im-chat-count svg { width: 13px; height: 13px; }
  .im-chat-chips { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .im-chat-chip {
    display: inline-flex; align-items: center; gap: 3px;
    height: 18px; padding: 0 5px; border-radius: 3px;
    font-size: 11px; line-height: 1; white-space: nowrap;
    color: var(--wc-blue) !important; background: var(--wc-blue-soft);
    border: 1px solid #C9E2FF !important;
    text-decoration: none !important; cursor: pointer;
  }
  .im-chat-chip .im-nav2-cat-dot { width: 8px; height: 8px; border-radius: 2px; margin: 0; }

  /* ---------- 隐藏原生主内容（三栏路由） ---------- */
  .__ROOT_CLASS__.__LOCK_CLASS__ body { overflow: hidden !important; }
  .__ROOT_CLASS__.__LOCK_CLASS__ #main-outlet > * {
    visibility: hidden !important;
    height: 0 !important;
    overflow: hidden !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
  }

  /* ---------- 中栏右边缘拖拽柄 ---------- */
  .im-list-resizer {
    position: fixed; top: var(--im-header-h); bottom: 0;
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-list) - 3px); width: 6px;
    cursor: col-resize; z-index: 400; touch-action: none;
  }
  .im-list-resizer:hover,
  .im-list-resizer.dragging { background: rgba(67,137,245,.25); }
  .__ROOT_CLASS__.__LOCK_CLASS__.im-nav2-open .im-list-resizer { left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-list) - 3px); }

  /* ---------- 中栏：会话列表 ---------- */
  .im-list-panel {
    position: fixed;
    top: var(--im-header-h);
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip));
    width: var(--im-list);
    bottom: 0;
    background: #F0F3F7;
    border-right: 1px solid #D6DEE8;
    display: flex;
    flex-direction: column;
    z-index: 200;
    font-family: var(--wc-font);
  }
  .im-list-header {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    padding: 0 12px;
    flex-shrink: 0;
    box-sizing: border-box;
    border-bottom: 1px solid transparent;
  }
  .im-list-title { display: none !important; }
  /* 官方 5.x 隐藏 chips 行（未读入口在 rail 分组；chips 节点保留供 rail 点击联动） */
  .im-list-chips { display: none !important; }
  /* 企业微信没有分类标识：列表行分类 chip、详情头部分类 chips 一律隐藏 */
  .im-conv-tag { display: none !important; }
  .im-chat-chips { display: none !important; }
  /* 右上角只保留有用的功能钮：隐藏装饰假工具排（cam/mute/folder/menu/dots/gear） */
  .im-chat-tools { display: none !important; }
  /* 消息/未读：分段控件胶囊 */
  .im-list-chips {
    display: inline-flex; align-items: center; gap: 2px;
    background: #E5EAF0; border-radius: 14px; padding: 2px;
    flex-shrink: 0;
  }
  .im-chip {
    height: 24px; padding: 0 12px; border: 0; border-radius: 12px;
    background: transparent; color: var(--wc-text-2); font-size: 13px; cursor: pointer;
    font-family: var(--wc-font);
    display: inline-flex; align-items: center; gap: 3px;
    white-space: nowrap; flex-shrink: 0;
  }
  .im-chip .n { font-weight: 600; }
  .im-chip.active { background: #FFFFFF; color: var(--wc-text); font-weight: 600; box-shadow: 0 1px 3px rgba(31,35,41,.12); }
  .im-list-actions { display: flex; gap: 6px; margin-left: auto; align-items: center; }
  .im-chip-icon {
    width: 26px; height: 26px; border-radius: 7px; background: #E5EAF0;
    border: 0; display: grid; place-items: center; color: var(--wc-text-2); cursor: pointer; padding: 0;
  }
  .im-chip-icon:hover { background: #D8DFE8; }
  .im-chip-icon.is-on, .im-list-nav-toggle[aria-expanded="true"] { color: var(--wc-accent); background: var(--wc-accent-soft); }
  .im-chip-icon svg { width: 14px; height: 14px; }
  .im-list-nav-toggle[aria-expanded="true"] { color: var(--wc-accent); background: var(--wc-accent-soft); }
  .im-list-nav {
    display: none !important;
    position: absolute;
    top: 58px; left: 10px; right: 10px;
    z-index: 5;
    flex-wrap: wrap;
    gap: 6px;
    padding: 10px 12px;
    border: 1px solid #DCE3EC;
    border-radius: 8px;
    background: var(--wc-bg);
    box-shadow: 0 8px 24px rgba(44, 71, 105, .16);
  }
  .im-list-nav.open,
  .im-list-panel.im-list-nav-open .im-list-nav {
    display: flex !important;
  }
  .im-list-nav a {
    display: inline-flex; align-items: center;
    height: 28px; padding: 0 10px;
    border-radius: 6px;
    font-size: 12px; line-height: 1;
    color: var(--wc-text-2) !important;
    text-decoration: none !important;
    border: 0 !important;
    background: transparent;
    transition: background 0.15s, color 0.15s;
  }
  .im-list-nav a:hover {
    background: var(--wc-hover);
    color: var(--wc-text) !important;
  }
  .im-list-nav a.active {
    background: #CFE4FF;
    color: var(--wc-accent-strong) !important;
    font-weight: 500;
  }
  .im-list-nav .im-nav-period {
    display: inline-flex; align-items: center; gap: 2px;
    padding-left: 6px; margin-left: 2px;
    border-left: 1px solid var(--wc-border);
  }
      .im-icon-btn {
    width: 32px; height: 32px;
    border: none; border-radius: 8px;
    background: transparent; color: var(--wc-text-2);
    cursor: pointer; display: inline-flex;
    align-items: center; justify-content: center;
    transition: background 0.15s;
    padding: 0;
  }
  .im-icon-btn:hover { background: var(--wc-hover); }
  .im-icon-btn svg { width: 18px; height: 18px; }
  .im-list-body { flex: 1; overflow-y: auto; overscroll-behavior: contain; }
  .im-list-body::-webkit-scrollbar { width: 6px; }
  .im-list-body::-webkit-scrollbar-thumb { background: var(--wc-border-strong); border-radius: 3px; }

  .im-conv {
    display: flex; gap: 10px;
    min-height: 62px;
    padding: 8px 13px;
    position: relative;
    text-decoration: none !important;
    cursor: pointer;
    transition: background 0.15s;
    border: none !important;
  }
  .im-conv:hover { background: #E8EEF6; }
  .im-conv.active { background: var(--wc-active); }
  .im-conv-avatar {
    width: 42px; height: 42px; border-radius: 6px;
    flex-shrink: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 15px; font-weight: 600;
  }
  /* 头像模板返回的图片通常是 96px；必须约束到头像框，否则会按原始尺寸溢出并被裁成放大的局部。 */
  .im-conv-avatar img,
  .im-chat-avatar img {
    display: block;
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    object-fit: cover;
  }
  /* 伪装文字头像：保持圆形；实心 / 空心；字数 3～5 */
  .im-conv-avatar.is-text-avatar {
    box-sizing: border-box;
    padding: 3px;
    letter-spacing: 0;
    text-align: center;
  }
  .im-conv-avatar .im-avatar-text {
    line-height: 1; font-weight: 700;
    font-size: 13px;
  }
  .im-conv-avatar .im-avatar-text[data-len="1"] { font-size: 14px; }
  .im-conv-avatar.is-grid-mask {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(3, 1fr);
    gap: 0;
    background: #C9E7FF;
    padding: 0;
    overflow: hidden;
  }
  .im-conv-avatar.is-grid-mask > span {
    display: flex; align-items: center; justify-content: center;
    width: 100%; height: 100%;
    color: #fff; font-size: 7px; font-weight: 700; line-height: 1;
  }
  .im-mask-avatar-toggle.is-on {
    color: var(--wc-accent); background: var(--wc-accent-soft);
  }
  .im-conv-info { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 4px; }
  .im-conv-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .im-conv-avatar.is-group {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(3, 1fr);
    gap: 0;
    background: #C9E7FF;
    padding: 0;
    overflow: hidden;
  }
  .im-conv-avatar.is-group img,
  .im-conv-avatar.is-group span {
    width: 100%; height: 100%; object-fit: cover; background: #D4E5FF;
  }
  .im-conv-title {
    display: flex; align-items: center; gap: 6px;
    min-width: 0; flex: 1;
  }
  .im-conv-name {
    font-size: 13px; font-weight: 500; color: #1B2A3B;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    flex: 1; min-width: 0;
  }
  .im-conv-tag {
    display: inline-flex; align-items: center;
    height: 16px; padding: 0 5px; border-radius: 4px;
    font-size: 10px; line-height: 1; white-space: nowrap; flex-shrink: 0;
    color: #2C79E9; background: #E8F2FF;
    border: 1px solid #B8D5FA;
  }
  .im-conv-time { font-size: 11px; color: #8A98AA; flex-shrink: 0; }
  .im-conv-bottom { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .im-conv-msg {
    font-size: 11px; color: #8A98AA;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .im-conv.active .im-conv-name,
  .im-conv.active .im-conv-msg,
  .im-conv.active .im-conv-time { color: #FFFFFF !important; }
  .im-conv.active .im-conv-tag {
    color: #FFFFFF;
    border-color: rgba(255,255,255,.45);
    background: rgba(255,255,255,.18);
  }
  /* 未读徽标贴头像右上角（行 padding 13/8 + 头像 42 → 压角定位），官方 5.x 样式 */
  .im-conv-badge {
    position: absolute; top: 4px; left: 47px; right: auto; bottom: auto; z-index: 1;
    min-width: 16px; height: 16px; padding: 0 4px;
    background: var(--wc-danger); color: #fff;
    font-size: 10px; font-weight: 700; line-height: 16px; text-align: center;
    border-radius: 8px; flex-shrink: 0;
  }
  .im-list-status {
    padding: 14px; text-align: center;
    font-size: 12px; color: var(--wc-text-3);
  }

  /* ---------- 右栏：聊天详情 ---------- */
  .im-chat-panel {
    position: fixed;
    top: var(--im-header-h);
    left: calc(var(--im-nav) + var(--im-nav2w) + var(--im-strip) + var(--im-list));
    right: 0; bottom: 0;
    background: var(--wc-chat-bg);
    display: flex; flex-direction: column;
    z-index: 420;
    font-family: var(--wc-font);
  }
  .im-chat-header {
    height: 80px; flex-shrink: 0;
    background: #F5F7FA;
    border-bottom: 1px solid #DCE3EB;
    display: flex; align-items: center;
    justify-content: space-between;
    padding: 0 17px; gap: 12px;
  }
  /* 官方 5.x 头部只留标题 + 工具位，不放大头像 */
  .im-chat-avatar { display: none !important; }
  .im-chat-titles { min-width: 0; }
  .im-chat-title {
    font-size: 17px; font-weight: 700; color: #111827;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .im-chat-sub { font-size: 11px; color: #75849A; margin-top: 4px; }
  .im-chat-actions { display: flex; gap: 4px; flex-shrink: 0; }
  .im-chat-body {
    flex: 1; overflow-y: auto;
    padding: 18px 17px 24px;
    display: flex; flex-direction: column; gap: 15px;
    overscroll-behavior: contain;
    background-color: var(--wc-chat-bg);
  }
  .im-chat-body::-webkit-scrollbar { width: 6px; }
  .im-chat-body::-webkit-scrollbar-thumb { background: var(--wc-border-strong); border-radius: 3px; }

  .im-msg { display: flex; gap: 9px; max-width: 82%; }
  .im-msg-other { align-self: flex-start; }
  .im-msg-me { align-self: flex-end; flex-direction: row-reverse; }
  .im-msg-avatar {
    width: 34px; height: 34px; border-radius: 5px;
    flex-shrink: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 13px; font-weight: 600;
  }
  .im-msg-avatar img { width: 100%; height: 100%; object-fit: cover; }
  .im-msg-content { min-width: 0; display: flex; flex-direction: column; position: relative; }
  .im-msg-me .im-msg-content { align-items: flex-end; }
  .im-msg-name { font-size: 11px; color: #7F8EA2; margin-bottom: 4px; }
  .im-msg-me .im-msg-name { display: none; }
  .im-msg-bubble {
    position: relative;
    padding: 8px 11px;
    font-size: 13px; line-height: 1.55;
    color: var(--wc-text);
    word-break: break-word;
    overflow-wrap: anywhere;
  }
  .im-msg-other .im-msg-bubble {
    background: var(--wc-bubble-other);
    border-radius: 5px;
  }
  .im-msg-me .im-msg-bubble {
    background: var(--wc-bubble-me);
    border-radius: 5px;
  }
  /* 气泡小尾巴（颜色随明暗主题走 bubble token） */
  .im-msg-other .im-msg-bubble::before,
  .im-msg-me .im-msg-bubble::before {
    content: "";
    position: absolute;
    top: 12px;
    width: 0; height: 0;
    border-top: 6px solid transparent;
    border-bottom: 6px solid transparent;
  }
  .im-msg-other .im-msg-bubble::before {
    left: -7px;
    border-right: 8px solid var(--wc-bubble-other);
  }
  .im-msg-me .im-msg-bubble::before {
    right: -7px;
    border-left: 8px solid var(--wc-bubble-me);
  }
  .im-msg-bubble p { margin: 0 0 8px; }
  .im-msg-bubble p:last-child { margin-bottom: 0; }
  .im-msg-bubble img { max-width: 100%; border-radius: 6px; }
  .im-msg-bubble img:not(.emoji):not(.site-icon) { cursor: zoom-in; }
  .im-msg-bubble pre {
    background: rgba(127,127,127,0.12);
    padding: 8px 10px; border-radius: 6px;
    overflow-x: auto; font-size: 13px;
  }
  .im-msg-bubble code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .im-msg-bubble blockquote {
    margin: 0 0 8px; padding: 4px 10px;
    border-left: 3px solid var(--wc-accent);
    background: rgba(67,137,245,.06);
    border-radius: 0 5px 5px 0;
  }
  .im-msg-bubble a { color: var(--wc-accent); }
  .im-msg-meta {
    font-size: 11px; color: var(--wc-text-3);
    margin-top: 4px; display: flex; gap: 8px; align-items: center;
  }
  .im-msg-time-sep {
    align-self: center;
    font-size: 12px; color: var(--wc-text-3);
    padding: 2px 10px;
  }
  .im-msg-tools {
    position: absolute; top: -14px; right: 0; z-index: 5;
    display: flex; align-items: center; gap: 2px;
    background: var(--wc-bg);
    border: 1px solid var(--wc-border);
    border-radius: 8px;
    padding: 2px;
    box-shadow: 0 2px 8px rgba(31, 35, 41, 0.1);
    opacity: 0; visibility: hidden;
    transition: opacity 0.15s ease;
  }
  .im-msg:hover .im-msg-tools { opacity: 1; visibility: visible; }
  .im-msg-me .im-msg-tools { right: auto; left: 0; }
  .im-msg-tool {
    width: 26px; height: 26px;
    display: flex; align-items: center; justify-content: center;
    border: none; background: transparent; cursor: pointer;
    border-radius: 6px; color: var(--wc-text-2);
    padding: 0;
  }
  .im-msg-tool svg { width: 15px; height: 15px; }
  .im-msg-tool:hover { background: var(--wc-hover); color: var(--wc-accent); }
  .im-msg-tool.liked { color: var(--wc-accent); }

  .im-chat-empty, .im-chat-error, .im-chat-loading {
    margin: auto;
    display: flex; flex-direction: column;
    align-items: center; gap: 10px;
    color: var(--wc-text-3); font-size: 14px;
    text-align: center; padding: 40px 20px;
  }
  .im-chat-empty svg, .im-chat-error svg {
    width: 56px; height: 56px; opacity: 0.5;
  }
  .im-empty-btn {
    margin-top: 6px;
    border: 1px solid var(--wc-border-strong);
    background: var(--wc-bg); color: var(--wc-text-2);
    border-radius: 6px; height: 32px; padding: 0 14px;
    font-size: 13px; cursor: pointer; font-family: var(--wc-font);
  }
  .im-empty-btn:hover { background: var(--wc-hover); }

  /* ---------- 企业微信 5.x composer：灰底上的白色圆角卡片 ---------- */
  .im-image-input {
    position: absolute !important;
    width: 1px !important;
    height: 1px !important;
    opacity: 0 !important;
    overflow: hidden !important;
    pointer-events: none !important;
  }
  .im-chat-tools { margin-left: auto; display: flex; gap: 2px; }
  .im-chat-tools .im-icon-btn { width: 32px; height: 32px; position: relative; }
  .im-chat-tools .dot,
  /* 回复引用条：官方左竖线 + 浅底 */

  /* ---------- 输入区：企微外观，内容同步给后台原生 composer ---------- */

  /* 锁定态：原生主区不要抢走点击；原生 composer 仅作为后台提交引擎 */
  .__ROOT_CLASS__.__LOCK_CLASS__ #main-outlet-wrapper,
  .__ROOT_CLASS__.__LOCK_CLASS__ #main-outlet {
    pointer-events: none !important;
  }
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control:not(.open):not(.fullscreen):not(.edit-title) {
    display: none !important;
    pointer-events: none !important;
    z-index: 0 !important;
  }
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control.open,
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control.edit-title,
  .__ROOT_CLASS__.__LOCK_CLASS__ #reply-control.fullscreen {
    display: block !important;
    position: fixed !important;
    inset: 0 auto auto -10000px !important;
    width: 2px !important;
    min-width: 0 !important;
    max-width: 2px !important;
    height: 2px !important;
    min-height: 0 !important;
    max-height: 2px !important;
    overflow: hidden !important;
    opacity: 0 !important;
    visibility: hidden !important;
    user-select: none !important;
    clip-path: inset(50%) !important;
    pointer-events: none !important;
    box-shadow: none !important;
  }
  /* 原生编辑器可能把补全菜单挂到 body；IM 输入框不应被这些浮层打断。 */
  .__ROOT_CLASS__.__LOCK_CLASS__ .autocomplete,
  .__ROOT_CLASS__.__LOCK_CLASS__ .autocomplete-container,
  .__ROOT_CLASS__.__LOCK_CLASS__ .d-editor-popup,
  .__ROOT_CLASS__.__LOCK_CLASS__ .emoji-picker,
  .__ROOT_CLASS__.__LOCK_CLASS__ .tag-chooser {
    display: none !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }

  /* ---------- native 模式悬浮恢复钮 ---------- */
  .im-mode-fab {
    position: fixed; right: 20px; bottom: 20px; z-index: 10000;
    width: 44px; height: 44px; border-radius: 8px;
    background: var(--wc-accent); color: #fff; border: none; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 5px 18px rgba(67,137,245,.32);
  }
  .im-mode-fab svg { width: 22px; height: 22px; }

  /* ---------- 聊天图片预览 ---------- */
  html.im-image-viewer-open,
  html.im-image-viewer-open body { overflow: hidden !important; }
  .im-image-viewer,
  .im-image-viewer * { box-sizing: border-box; }
  .im-image-viewer[hidden] { display: none !important; }
  .im-image-viewer {
    position: fixed;
    inset: 0;
    z-index: 2147483000;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(10, 18, 29, .88);
    backdrop-filter: blur(3px);
    font-family: var(--wc-font);
  }
  .im-image-viewer-stage {
    position: absolute;
    inset: 70px 32px 56px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .im-image-viewer-image {
    display: block;
    max-width: 100%;
    max-height: 100%;
    border-radius: 6px;
    object-fit: contain;
    box-shadow: 0 18px 60px rgba(0, 0, 0, .42);
    transform: scale(var(--im-image-viewer-scale, 1));
    transform-origin: center;
    transition: transform 80ms ease-out;
    user-select: none;
    -webkit-user-drag: none;
    will-change: transform;
  }
  .im-image-viewer-close {
    position: fixed;
    top: 20px;
    right: 24px;
    z-index: 2;
    height: 40px;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 0 14px;
    border: 1px solid rgba(255, 255, 255, .28);
    border-radius: 8px;
    background: rgba(255, 255, 255, .13);
    color: #FFFFFF;
    font: 13px var(--wc-font);
    cursor: pointer;
  }
  .im-image-viewer-close:hover,
  .im-image-viewer-close:focus-visible {
    outline: none;
    background: rgba(255, 255, 255, .24);
  }
  .im-image-viewer-close b { font-size: 24px; font-weight: 300; line-height: 1; }
  .im-image-viewer-zoom {
    position: fixed;
    top: 20px;
    left: 24px;
    z-index: 2;
    height: 40px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 0 13px;
    border: 1px solid rgba(255, 255, 255, .18);
    border-radius: 8px;
    background: rgba(0, 0, 0, .28);
    color: rgba(255, 255, 255, .68);
    font-size: 12px;
    pointer-events: none;
  }
  .im-image-viewer-zoom strong {
    min-width: 38px;
    color: #FFFFFF;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .im-image-viewer-caption {
    position: fixed;
    left: 24px;
    right: 24px;
    bottom: 18px;
    overflow: hidden;
    color: rgba(255, 255, 255, .78);
    font-size: 12px;
    text-align: center;
    white-space: nowrap;
    text-overflow: ellipsis;
    pointer-events: none;
  }

  /* ---------- splash ---------- */
  .__ROOT_CLASS__ #d-splash { background: var(--wc-bg) !important; }
  .__ROOT_CLASS__ #d-splash .preloader-image { display: none !important; }
  .__ROOT_CLASS__ #d-splash .splash-logo-container {
    width: 96px !important; height: 96px !important;
    background-image: var(--wc-splash-logo) !important;
    background-size: contain !important;
    background-repeat: no-repeat !important;
    animation: none !important;
  }
  .__ROOT_CLASS__ #d-splash .dots { background-color: #4389F5 !important; filter: none !important; }

  /* ---------- 深色模式：官方深色配色（分层灰阶 + #338CFF 强调色） ---------- */
  .__ROOT_CLASS__.__DARK_CLASS__ {
    color-scheme: dark !important;
    --wc-blue: #338CFF;
    --wc-blue-hover: #4D9CFF;
    --wc-blue-soft: rgba(51,140,255,.16);
    --wc-blue-chip: #173153;
    --wc-title: #338CFF;
    --wc-accent: #338CFF;
    --wc-accent-soft: rgba(51,140,255,.16);
    --wc-accent-strong: #4D9CFF;
    --wc-nav2-bg: #101011;
    --wc-nav2-border: #2A2C2E;
    --wc-text: #F7F7F7;
    --wc-text-2: rgba(250,252,255,.72);
    --wc-text-3: rgba(250,252,255,.55);
    --wc-text-4: rgba(250,252,255,.4);
    --wc-bg: #101011;
    --wc-chat-bg: #202021;
    --wc-hover: #272829;
    --wc-active: #338CFF;
    --wc-bubble-other: #303031;
    --wc-bubble-me: #093159;
    --wc-border: rgba(255,255,255,.1);
    --wc-border-strong: rgba(255,255,255,.2);
    --wc-danger: #FF5962;
    --wc-rail-bg: #1B1B1C;
  }
  html.__ROOT_CLASS__.__DARK_CLASS__,
  html.__ROOT_CLASS__.__DARK_CLASS__ body {
    color-scheme: dark !important;
  }
  /* 左侧主导航区 */
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail {
    background: var(--wc-rail-bg);
    border-right-color: #2A2C2E;
    color: #9AA3AD;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-org-name { color: #F7F7F7; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-org-chip:hover { background: rgba(255,255,255,.07); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-org-chip > svg { color: #6B7683; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-item { color: #A6ADB5; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-item svg { color: #8A929B; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-item:hover { background: rgba(255,255,255,.07); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-item.active,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-more.is-on {
    color: var(--wc-accent);
    background: var(--wc-accent-soft);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-item.active svg,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-more.is-on svg { color: var(--wc-accent); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-bottom .im-rail-item { color: #9AA3AD; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-bottom .im-rail-item svg { color: #8A929B; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-badge { box-shadow: none; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-dot { background: var(--wc-danger); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail .im-rail-avatar-badge { box-shadow: 0 0 0 2px var(--wc-rail-bg); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-user-name { color: #F7F7F7; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-group-title,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-group-title svg { color: #6B7683; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-group-item { color: #9AA3AD; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-group-item svg { color: #8A929B; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-rail-count { background: rgba(255,255,255,.08); color: #A6ADB5; }
  /* 中栏 */
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-panel {
    background: #181819;
    border-right-color: #2A2C2E;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-chips { background: #2C2C2D; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chip.active {
    background: #383839; color: var(--wc-text); box-shadow: none;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chip-icon { background: #2C2C2D; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chip-icon:hover { background: #383839; }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-nav {
    background: #202021;
    border-color: #2A2C2E;
    box-shadow: 0 8px 24px rgba(0,0,0,.5);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-nav a:hover { background: var(--wc-hover); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-list-nav a.active {
    background: var(--wc-accent-soft);
    color: var(--wc-accent) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-conv:hover { background: var(--wc-hover); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-conv.active { background: var(--wc-active); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-conv-name { color: var(--wc-text); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-conv-msg,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-conv-time { color: var(--wc-text-3); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-conv-tag {
    color: var(--wc-accent);
    background: #173153;
    border-color: rgba(51,140,255,.4);
  }
  /* 聊天区 */
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chat-header {
    background: #202021;
    border-bottom-color: #2A2C2E;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chat-title { color: var(--wc-text); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-chat-sub { color: var(--wc-text-3); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-msg-name { color: var(--wc-text-3); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-mode-fab { background: var(--wc-accent); }
  /* 原生侧栏（nav2）深色化 */
  .__ROOT_CLASS__.__DARK_CLASS__ .sidebar-wrapper {
    background-color: #181819 !important;
    border-right-color: #2A2C2E;
    --primary: #F7F7F7;
    --primary-medium: rgba(250,252,255,.72);
    --primary-low: rgba(250,252,255,.55);
    --primary-low-mid: rgba(250,252,255,.4);
    --primary-very-low: #202021;
    --primary-50: #181819;
    --primary-100: #202021;
    --primary-200: #2C2C2D;
    --primary-300: #383839;
    --secondary: #181819;
    --d-hover: #272829;
    --d-sidebar-background: #181819;
    --d-sidebar-border-color: #2A2C2E;
    color: #F7F7F7;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .sidebar-wrapper .sidebar-section-header,
  .__ROOT_CLASS__.__DARK_CLASS__ .sidebar-wrapper .sidebar-section-header-text {
    color: var(--wc-text-3) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .sidebar-wrapper .sidebar-section-link {
    color: var(--wc-text-2) !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .sidebar-wrapper .sidebar-section-link:hover {
    background-color: #272829 !important;
    color: #F7F7F7 !important;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .sidebar-wrapper .sidebar-section-link.active {
    background-color: var(--wc-accent-soft) !important;
    color: var(--wc-accent) !important;
  }

  /* ---------- 窄屏降级 ---------- */
  @media (max-width: 1280px) {
    .__ROOT_CLASS__ { --im-list: 250px; }
  }
  @media (max-width: 1000px) {
    .__ROOT_CLASS__ { --im-nav2w: 0px !important; --im-strip: 0px !important; }
    .im-strip { display: none; }
    .__ROOT_CLASS__.__LOCK_CLASS__ .im-list-panel { width: calc(100% - var(--im-nav)); left: var(--im-nav); }
    .__ROOT_CLASS__.__LOCK_CLASS__.im-topic-open .im-list-panel { display: none; }
    .__ROOT_CLASS__.__LOCK_CLASS__:not(.im-topic-open) .im-chat-panel { display: none; }
    .__ROOT_CLASS__.__LOCK_CLASS__ .im-chat-panel { left: var(--im-nav); }
    .im-image-viewer-stage { inset: 68px 12px 44px; }
    .im-image-viewer-close { top: 14px; right: 14px; }
    .im-image-viewer-zoom { top: 14px; left: 14px; }
  }
` + "\n" + String.raw`/* im-* 变量补齐（映射自 --wc-*） */
html.im-theme {
--im-blue: var(--wc-blue, #1A87FF);
--im-blue-hover: var(--wc-blue-hover, #0A6FE0);
--im-blue-soft: var(--wc-blue-soft, #E8F3FF);
--im-blue-chip: var(--wc-blue-chip, #D6EBFF);
--im-title: var(--wc-title, #1A87FF);
--im-accent: var(--wc-accent, #1A87FF);
--im-accent-soft: var(--wc-accent-soft, #E8F3FF);
--im-nav2-bg: var(--wc-nav2-bg, #FFFFFF);
--im-nav2-border: var(--wc-nav2-border, #E6E8EB);
--im-text: var(--wc-text, #1A1D24);
--im-text-2: var(--wc-text-2, #4A4F5C);
--im-text-3: var(--wc-text-3, #8A8F99);
--im-text-4: var(--wc-text-4, #B0B4BE);
--im-bg: var(--wc-bg, #FFFFFF);
--im-chat-bg: var(--wc-chat-bg, #F5F7FB);
--im-hover: var(--wc-hover, #ECF0F7);
--im-active: var(--wc-active, #E4EAF5);
--im-bubble-other: var(--wc-bubble-other, #FFFFFF);
--im-bubble-me: var(--wc-bubble-me, #D4E5FF);
--im-border: var(--wc-border, #E6E8EB);
--im-border-strong: var(--wc-border-strong, #D5D8DE);
--im-danger: var(--wc-danger, #FF4D4F);
--im-rail-bg: var(--wc-rail-bg, #F3F4F6);
--im-strip-bg: var(--wc-strip-bg, transparent);
--im-font: var(--wc-font, "PingFang SC", "Microsoft YaHei", "Helvetica Neue", Inter, -apple-system, BlinkMacSystemFont, sans-serif)
}
`;
  var CSS_CORE_EXTRA = String.raw`.im-nav2-cat-dot {
width: 10px; height: 10px; border-radius: 3px;
    flex-shrink: 0; margin: 0 4px;
}

.im-chat-title-row {
display: flex; align-items: center; gap: 8px; min-width: 0;
}

.im-chat-count {
display: inline-flex; align-items: center; gap: 2px;
    font-size: 12px; color: var(--im-text-3); font-weight: 400; flex-shrink: 0;
}

.im-chat-count svg {
width: 13px; height: 13px;
}

/* 头部第二组元信息（楼层数：当前位置/总楼数），点击弹出选择楼层 */
.im-chat-metrics {
display: inline-flex; align-items: center; gap: 2px;
    font-size: 12px; color: var(--im-text-3); font-weight: 400; flex-shrink: 0;
    cursor: pointer; user-select: none;
}
.im-chat-metrics:hover { color: var(--im-text-2); }
.im-metrics-sep { margin: 0 1px; opacity: .6; }

.im-chat-metrics svg {
width: 13px; height: 13px;
}

.im-chat-count + .im-chat-metrics {
padding-left: 8px;
    border-left: 1px solid var(--im-border);
    margin-left: 0;
}

.im-chat-chips {
display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;
}

.im-chat-chip {
display: inline-flex; align-items: center; gap: 3px;
    height: 18px; padding: 0 5px; border-radius: 4px;
    font-size: 11px; line-height: 1; white-space: nowrap;
    color: var(--im-blue) !important; background: var(--im-blue-soft);
    border: 1px solid #C9E2FF !important;
    text-decoration: none !important; cursor: pointer;
}

.im-chat-chip .im-nav2-cat-dot {
width: 8px; height: 8px; border-radius: 2px; margin: 0;
}

/* 列表顶部搜索框：三皮肤通用，独占一行置于 chips 之上 */
.__ROOT_CLASS__ .im-list-header {
flex-wrap: wrap;
    height: auto;
    min-height: 44px;
}

.im-list-search {
order: -1;
    flex: 1 0 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    margin: 8px 0 2px;
    padding: 0 10px;
    background: #E7EAF1;
    border-radius: 15px;
    color: var(--im-text-2);
}

.im-list-search svg {
width: 14px;
    height: 14px;
    flex-shrink: 0;
}

.im-list-search input {
flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    font-size: 13px;
    color: var(--im-text);
    font-family: var(--im-font);
}

/* 宽 rail（飞书/企微）「发现」上方的搜索框 */
.im-rail-search {
display: flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    margin: 4px 10px 8px;
    padding: 0 10px;
    background: #E7EAF1;
    border-radius: 15px;
    color: var(--im-text-2);
    flex-shrink: 0;
}

.im-rail-search svg {
width: 14px;
    height: 14px;
    flex-shrink: 0;
}

.im-rail-search input {
flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    font-size: 13px;
    color: var(--im-text);
    font-family: var(--im-font);
}

.im-list-chips {
display: inline-flex; align-items: center; gap: 2px;
    background: #E7EAF1; border-radius: 14px; padding: 2px;
    flex-shrink: 0;
}

.im-list-chips:empty {
display: none;
}

/* /new（新）列表顶部「所有/话题/回复」筛选条（吸附原生 toggle）：
 独立一行挂在 header 下方；默认隐藏，非空内容（syncNewToggle）才显示 */
.im-new-toggle {
display: flex; align-items: center; gap: 2px;
padding: 2px 10px 6px;
flex-shrink: 0;
min-height: 0;
}
.im-new-toggle-btn {
height: 24px; padding: 0 12px; border: 0; border-radius: 12px;
background: #E7EAF1; color: var(--im-text-2); font-size: 13px; cursor: pointer;
font-family: var(--im-font);
display: inline-flex; align-items: center; gap: 3px;
white-space: nowrap; flex-shrink: 0;
}
.im-new-toggle-btn + .im-new-toggle-btn { margin-left: 2px; }
.im-new-toggle-btn .n { font-weight: 600; }
.im-new-toggle-btn.active {
background: #FFFFFF; color: var(--im-text); font-weight: 600;
box-shadow: 0 1px 3px rgba(31,35,41,.12);
}

.im-chip {
height: 24px; padding: 0 12px; border: 0; border-radius: 12px;
    background: transparent; color: var(--im-text-2); font-size: 13px; cursor: pointer;
    font-family: var(--im-font);
    display: inline-flex; align-items: center; gap: 3px;
    white-space: nowrap; flex-shrink: 0;
}

.im-chip .n {
font-weight: 600;
}

.im-chip.active {
background: #FFFFFF; color: var(--im-text); font-weight: 600; box-shadow: 0 1px 3px rgba(31,35,41,.12);
}

.im-chip-icon {
width: 26px; height: 26px; border-radius: 50%; background: #E7EAF1;
    border: 0; display: grid; place-items: center; color: var(--im-text-2); cursor: pointer; padding: 0;
}

.im-chip-icon:hover {
background: #DCE1EA;
}

.im-chip-icon svg {
width: 14px; height: 14px;
}

.im-conv-tag {
display: inline-flex; align-items: center;
    height: 16px; padding: 0 5px; border-radius: 4px;
    font-size: 10px; line-height: 1; white-space: nowrap; flex-shrink: 0;
    color: #2F88FF; background: #E8F3FF;
    border: 1px solid #A8CFFF;
}

.im-msg-bubble blockquote {
margin: 0 0 8px; padding: 4px 10px;
    border-left: 3px solid var(--im-accent);
    background: rgba(51,112,255,0.06);
    border-radius: 0 6px 6px 0;
}

.im-msg-meta {
font-size: 11px; color: var(--im-text-3);
    margin-top: 4px; display: flex; gap: 8px; align-items: center;
}

.im-msg-tools {
position: absolute; top: -14px; right: 0; z-index: 5;
    display: flex; align-items: center; gap: 2px;
    background: var(--im-bg);
    border: 1px solid var(--im-border);
    border-radius: 8px;
    padding: 2px;
    box-shadow: 0 2px 8px rgba(31, 35, 41, 0.1);
    opacity: 0; visibility: hidden;
    transition: opacity 0.15s ease;
}

.im-msg:hover .im-msg-tools {
opacity: 1; visibility: visible;
}

.im-msg-me .im-msg-tools {
right: auto; left: 0;
}

.im-msg-tool {
width: 26px; height: 26px;
    display: flex; align-items: center; justify-content: center;
    border: none; background: transparent; cursor: pointer;
    border-radius: 6px; color: var(--im-text-2);
    padding: 0;
}

.im-msg-tool svg {
width: 15px; height: 15px;
}

.im-msg-tool:hover {
background: var(--im-hover); color: var(--im-accent);
}

.im-msg-tool.liked {
color: var(--im-accent);
}

.im-empty-btn {
margin-top: 6px;
    border: 1px solid var(--im-border-strong);
    background: var(--im-bg); color: var(--im-text-2);
    border-radius: 6px; height: 32px; padding: 0 14px;
    font-size: 13px; cursor: pointer; font-family: var(--im-font);
}

.im-empty-btn:hover {
background: var(--im-hover);
}

.im-chat-tools {
margin-left: auto; display: flex; gap: 2px;
}

.im-chat-tools .dot,
  .im-composer-tools .dot {
position: absolute; top: 6px; right: 6px; width: 6px; height: 6px;
    background: var(--im-danger); border-radius: 50%;
}

.im-composer {
background: var(--im-composer-bg, transparent); border-top: none;
    padding: 4px 12px 12px; flex-shrink: 0;
}

.im-composer-card {
background: #FFFFFF;
    border: 1px solid var(--im-border);
    border-radius: 12px;
    transition: border-color 0.15s, box-shadow 0.15s;
}

.im-composer-card:hover {
border-color: #C2D4FF;
    box-shadow: 0 2px 10px rgba(26,135,255,.08);
}

.im-composer-tools {
display: flex; align-items: center; gap: 0; padding: 4px 10px 8px;
}

.im-composer-tools .spacer {
flex: 1;
}

.im-send-btn {
height: 26px; padding: 0 14px; border: 0; border-radius: 5px;
    background: #C5C9D0; color: #fff; font-size: 12px; cursor: pointer;
    font-family: var(--im-font);
    transition: background 0.15s;
}

.im-send-btn:not(:disabled) {
background: var(--im-accent);
}

.im-send-btn:disabled {
cursor: not-allowed;
}

.im-chat-compose {
position: relative;
    z-index: 430;
    flex-shrink: 0;
    margin: 0;
    min-height: 44px;
    height: auto;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--im-text);
    display: block;
    padding: 8px 14px 10px;
    font-size: 14px;
    font-family: var(--im-font);
    pointer-events: auto !important;
    width: 100%;
    text-align: left;
    outline: none;
    overflow-y: auto;
    max-height: 160px;
    cursor: text;
    word-break: break-word;
    white-space: pre-wrap;
}

/* contenteditable 占位符（容器有块级子元素，用 has-content 类控制）；
 绝对定位浮层：内联 ::before 会被块级子元素挤成独立一行 */
.im-chat-compose:not(.has-content)::before {
content: attr(data-placeholder);
    position: absolute;
    color: var(--im-text-4);
    pointer-events: none;
}

/* 块级实时渲染：聚焦块显示原文，其余块渲染为富文本 */
.im-md-block {
min-height: 1.5em;
}
.im-md-block p { margin: 0; }
.im-md-block h2, .im-md-block h3, .im-md-block h4, .im-md-block h5 {
margin: 3px 0 2px;
    line-height: 1.35;
}
.im-md-block h2 { font-size: 1.35em; }
.im-md-block h3 { font-size: 1.2em; }
.im-md-block h4, .im-md-block h5 { font-size: 1.05em; }
.im-md-block blockquote {
margin: 2px 0;
    padding: 1px 0 1px 8px;
    border-left: 3px solid var(--im-border, rgba(127,127,127,0.35));
    color: var(--im-text-3, inherit);
}
.im-md-block pre {
margin: 3px 0;
    padding: 8px;
    border-radius: 6px;
    background: rgba(127,127,127,0.12);
    overflow-x: auto;
    font-size: 12px;
}
.im-md-block code {
font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.im-md-block :not(pre) > code {
background: rgba(127,127,127,0.15);
    border-radius: 4px;
    padding: 1px 4px;
}
.im-md-block ul, .im-md-block ol {
margin: 2px 0;
    padding-left: 20px;
}
.im-md-block a { color: var(--im-accent); text-decoration: none; }
.im-md-block a:hover { text-decoration: underline; }

/* 常用语法扩展：图片 / emoji / 表格 / 分割线 / 任务列表 / 剧透 / details / 引用块 / 投票占位 / 脚注 / 日期 */
.im-md-block img.im-md-img {
max-width: 100%;
    max-height: 140px;
    border-radius: 6px;
    vertical-align: middle;
}
.im-md-block img.emoji {
width: 1.25em;
    height: 1.25em;
    vertical-align: -0.2em;
}
.im-md-block table.im-md-table {
border-collapse: collapse;
    margin: 3px 0;
    font-size: 12px;
}
.im-md-table th, .im-md-table td {
border: 1px solid var(--im-border, rgba(127,127,127,0.35));
    padding: 2px 8px;
}
.im-md-block hr {
border: 0;
    border-top: 1px solid var(--im-border, rgba(127,127,127,0.35));
    margin: 6px 0;
}
.im-md-block .im-md-task {
list-style: none;
    margin-left: -18px;
}
.im-md-block .im-md-blur {
filter: blur(4px);
    cursor: pointer;
    transition: filter 0.15s;
}
.im-md-block .im-md-blur:hover {
filter: none;
}
.im-md-block .im-md-details summary {
cursor: pointer;
    color: var(--im-accent);
}
.im-md-block .im-md-quote-head {
font-size: 12px;
    color: var(--im-text-4);
    margin-bottom: 2px;
}
.im-md-block .im-md-poll {
border: 1px solid var(--im-border, rgba(127,127,127,0.35));
    border-radius: 6px;
    padding: 4px 10px;
    margin: 3px 0;
}
.im-md-block .im-md-poll-title {
font-size: 12px;
    color: var(--im-text-4);
}
.im-md-block .im-md-footnote {
font-size: 12px;
    color: var(--im-text-3, inherit);
}
.im-md-block .im-md-date {
background: rgba(127,127,127,0.15);
    border-radius: 4px;
    padding: 1px 4px;
    font-size: 12px;
}

/* 预览条：开关式实时渲染，内容复用 .im-md-block 渲染样式 */
.im-compose-preview {
display: none;
    max-height: 120px;
    overflow-y: auto;
    padding: 8px 14px 2px;
    font-size: 13px;
    line-height: 1.5;
    color: var(--im-text-3, inherit);
    border-bottom: 1px dashed var(--im-border, rgba(127,127,127,0.35));
    word-break: break-word;
}

.im-compose-preview.active {
display: block;
}

.im-compose-preview.is-empty::before {
content: "预览";
    color: var(--im-text-4);
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-chip.active {
background: #252B38;
    color: var(--im-text);
    box-shadow: none;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-list-chips {
background: #1E222A;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-list-search {
background: #1E222A;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-rail-search {
background: #1E222A;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-chip-icon {
background: #1E222A;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-chip-icon:hover {
background: #2A3140;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-composer,
  .__ROOT_CLASS__.__DARK_CLASS__ .im-composer-card {
background: var(--im-composer-bg, var(--im-bg)) !important;
    border-color: var(--im-border) !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-composer-card:hover {
border-color: #3B5F8A !important;
    box-shadow: 0 2px 10px rgba(0,0,0,.35);
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-send-btn {
background: #4A5160;
    color: #fff;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-send-btn:not(:disabled) {
background: var(--im-accent);
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-topic-chip {
color: var(--im-accent);
    background: var(--im-accent-soft);
    border-color: #2F4F7A;
}

.__ROOT_CLASS__ .im-poll-options {
display: flex !important;
    flex-direction: column !important;
    gap: 8px !important;
    margin-bottom: 10px !important;
}

.__ROOT_CLASS__ .im-poll-option {
position: relative !important;
    display: flex !important;
    align-items: center !important;
    padding: 10px 14px !important;
    border-radius: 8px !important;
    border: 1.5px solid transparent !important;
    cursor: pointer !important;
    overflow: hidden !important;
    transition: all 0.18s ease !important;
}

.__ROOT_CLASS__ .im-poll-option:hover {
background: rgba(26, 135, 255, 0.06) !important;
}

.__ROOT_CLASS__ .im-poll-radio {
width: 18px !important;
    height: 18px !important;
    min-width: 18px !important;
    margin-right: 12px !important;
    flex-shrink: 0 !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    box-sizing: border-box !important;
}

.__ROOT_CLASS__ .im-poll-title {
flex: 1 !important;
    font-size: 13.5px !important;
    font-weight: 500 !important;
    line-height: 1.4 !important;
    z-index: 1 !important;
}

.__ROOT_CLASS__ .im-poll-count {
font-size: 12px !important;
    font-weight: 600 !important;
    margin-left: 10px !important;
    z-index: 1 !important;
    white-space: nowrap !important;
}

.__ROOT_CLASS__ .im-poll-bar {
position: absolute !important;
    left: 0 !important;
    top: 0 !important;
    bottom: 0 !important;
    pointer-events: none !important;
    z-index: 0 !important;
    transition: width 0.35s ease !important;
}

.__ROOT_CLASS__ .im-poll-actions {
display: flex !important;
    align-items: center !important;
    gap: 12px !important;
    margin-top: 12px !important;
    padding-top: 10px !important;
    border-top: 1px dashed rgba(0,0,0,0.08) !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-poll-actions {
border-top-color: rgba(255,255,255,0.1) !important;
}

.__ROOT_CLASS__ .im-poll-submit-btn,
  .__ROOT_CLASS__ .im-poll-undo-btn {
display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    height: 32px !important;
    padding: 0 16px !important;
    border-radius: 6px !important;
    font-size: 13px !important;
    font-weight: 500 !important;
    border: none !important;
    cursor: pointer !important;
    box-sizing: border-box !important;
}

.__ROOT_CLASS__ .im-poll-submit-btn {
background: #1A87FF !important;
    color: #FFFFFF !important;
}

.__ROOT_CLASS__ .im-poll-submit-btn:disabled {
opacity: 0.5 !important;
    cursor: not-allowed !important;
}

.__ROOT_CLASS__ .im-poll-undo-btn {
background: transparent !important;
    border: 1px solid rgba(0,0,0,0.15) !important;
    color: #646A73 !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-poll-undo-btn {
border-color: rgba(255,255,255,0.2) !important;
    color: #A0A5B2 !important;
}

.__ROOT_CLASS__ .im-poll-status-tip {
font-size: 12px !important;
    color: #8F959E !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-poll-status-tip {
color: #8A8F99 !important;
}

.__ROOT_CLASS__ .im-rocket-bar {
display: flex !important;
    flex-wrap: wrap !important;
    align-items: center !important;
    gap: 6px !important;
    margin-top: 6px !important;
    padding: 0 4px !important;
}

.__ROOT_CLASS__ .im-rocket-chip {
display: inline-flex !important;
    align-items: center !important;
    gap: 5px !important;
    padding: 4px 10px 4px 4px !important;
    border-radius: 14px !important;
    background: rgba(0,0,0,0.04) !important;
    border: 1px solid rgba(0,0,0,0.06) !important;
    font-size: 12px !important;
    color: #1F2329 !important;
    cursor: pointer !important;
    transition: all 0.15s ease !important;
    max-width: 100% !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-rocket-chip {
background: rgba(255,255,255,0.06) !important;
    border-color: rgba(255,255,255,0.08) !important;
    color: #E6E8EB !important;
}

.__ROOT_CLASS__ .im-rocket-chip:hover {
background: rgba(0,0,0,0.08) !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-rocket-chip:hover {
background: rgba(255,255,255,0.1) !important;
}

.__ROOT_CLASS__ .im-rocket-chip.is-my-boost {
padding-right: 4px !important;
}

.__ROOT_CLASS__ .im-rocket-chip.is-my-boost:hover .im-rocket-trash {
display: inline-flex !important;
}

.__ROOT_CLASS__ .im-rocket-avatar-box {
width: 18px !important;
    height: 18px !important;
    min-width: 18px !important;
    border-radius: 50% !important;
    overflow: hidden !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    background: #E5E6EB !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-rocket-avatar-box {
background: #3A3F4B !important;
}

.__ROOT_CLASS__ .im-rocket-avatar-box img {
width: 100% !important;
    height: 100% !important;
    object-fit: cover !important;
}

.__ROOT_CLASS__ .im-rocket-avatar-box .fallback-letter {
width: 100% !important;
    height: 100% !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    font-size: 10px !important;
    color: #fff !important;
}

.__ROOT_CLASS__ .im-rocket-text {
max-width: 200px !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    white-space: nowrap !important;
    line-height: 1.3 !important;
}

.__ROOT_CLASS__ .im-rocket-trash {
display: none !important;
    width: 18px !important;
    height: 18px !important;
    align-items: center !important;
    justify-content: center !important;
    padding: 0 !important;
    margin-left: 2px !important;
    border: none !important;
    background: transparent !important;
    color: #8A8F99 !important;
    cursor: pointer !important;
    border-radius: 50% !important;
}

.__ROOT_CLASS__ .im-rocket-trash:hover {
color: #EF4444 !important;
    background: rgba(239, 68, 68, 0.1) !important;
}

.__ROOT_CLASS__ .im-rocket-btn {
width: 22px !important;
    height: 22px !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    padding: 0 !important;
    border: none !important;
    border-radius: 50% !important;
    background: rgba(26, 135, 255, 0.1) !important;
    color: #1A87FF !important;
    cursor: pointer !important;
    transition: all 0.15s ease !important;
}

.__ROOT_CLASS__ .im-rocket-btn:hover {
background: rgba(26, 135, 255, 0.2) !important;
    transform: scale(1.05) !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-rocket-btn {
background: rgba(26, 135, 255, 0.18) !important;
}

.__ROOT_CLASS__ .im-boost-composer {
display: flex !important;
    align-items: center !important;
    gap: 8px !important;
    margin: 8px 0 4px !important;
    padding: 8px 10px !important;
    border-radius: 10px !important;
    background: rgba(0,0,0,0.03) !important;
    border: 1px solid rgba(0,0,0,0.06) !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-boost-composer {
background: rgba(255,255,255,0.04) !important;
    border-color: rgba(255,255,255,0.08) !important;
}

.__ROOT_CLASS__ .im-boost-avatar {
width: 26px !important;
    height: 26px !important;
    min-width: 26px !important;
    border-radius: 50% !important;
    overflow: hidden !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    background: #E5E6EB !important;
    font-size: 11px !important;
    color: #1F2329 !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-boost-avatar {
background: #3A3F4B !important;
    color: #E6E8EB !important;
}

.__ROOT_CLASS__ .im-boost-avatar img {
width: 100% !important;
    height: 100% !important;
    object-fit: cover !important;
}

.__ROOT_CLASS__ .im-boost-input {
flex: 1 !important;
    min-width: 0 !important;
    height: 32px !important;
    padding: 0 10px !important;
    border: 1px solid rgba(0,0,0,0.1) !important;
    border-radius: 16px !important;
    background: #FFFFFF !important;
    color: #1F2329 !important;
    font-size: 13px !important;
    outline: none !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-boost-input {
background: #23262E !important;
    border-color: rgba(255,255,255,0.12) !important;
    color: #E6E8EB !important;
}

.__ROOT_CLASS__ .im-boost-input:focus {
border-color: #1A87FF !important;
}

.__ROOT_CLASS__ .im-boost-emojis {
display: flex !important;
    gap: 4px !important;
    flex-shrink: 0 !important;
}

.__ROOT_CLASS__ .im-boost-btn {
width: 28px !important;
    height: 28px !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    padding: 0 !important;
    border: none !important;
    border-radius: 50% !important;
    cursor: pointer !important;
    flex-shrink: 0 !important;
}

.__ROOT_CLASS__ .im-boost-submit {
background: #1A87FF !important;
    color: #FFFFFF !important;
}

.__ROOT_CLASS__ .im-boost-submit:hover {
background: #0A6FE0 !important;
}

.__ROOT_CLASS__ .im-boost-cancel {
background: transparent !important;
    color: #8A8F99 !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-boost-cancel {
color: #A0A5B2 !important;
}

.__ROOT_CLASS__ .im-boost-btn svg {
width: 16px !important;
    height: 16px !important;
}

.__ROOT_CLASS__ .im-jump-back-btn {
position: absolute !important;
    left: 50% !important;
    bottom: 72px !important;
    transform: translateX(-50%) !important;
    z-index: 435 !important;
    display: inline-flex !important;
    align-items: center !important;
    gap: 6px !important;
    height: 34px !important;
    padding: 0 14px !important;
    border-radius: 17px !important;
    border: none !important;
    background: #1A87FF !important;
    color: #FFFFFF !important;
    font-size: 13px !important;
    font-weight: 500 !important;
    box-shadow: 0 4px 14px rgba(26, 135, 255, 0.35) !important;
    cursor: pointer !important;
    transition: all 0.2s ease !important;
}

.__ROOT_CLASS__ .im-jump-back-btn:hover {
background: #0A6FE0 !important;
    transform: translateX(-50%) translateY(-1px) !important;
}

.__ROOT_CLASS__ .im-jump-back-close {
margin-left: 4px !important;
    width: 18px !important;
    height: 18px !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    border-radius: 50% !important;
    font-size: 12px !important;
    color: rgba(255,255,255,0.85) !important;
}

.__ROOT_CLASS__ .im-jump-back-close:hover {
background: rgba(255,255,255,0.2) !important;
    color: #FFFFFF !important;
}

@keyframes im-msg-pulse {
0% { background-color: transparent; }
    40% { background-color: rgba(26, 135, 255, 0.18); }
    100% { background-color: transparent; }
}

@keyframes im-msg-pulse-dark {
0% { background-color: transparent; }
    40% { background-color: rgba(26, 135, 255, 0.28); }
    100% { background-color: transparent; }
}

.__ROOT_CLASS__ .im-toast {
position: fixed;
    z-index: 100000;
    background: rgba(33, 36, 44, 0.96);
    color: #FFFFFF;
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 6px;
    padding: 6px 12px;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.4;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
    pointer-events: none;
    transition: opacity 0.2s ease, transform 0.2s ease;
    transform: translateY(0);
    opacity: 1;
    white-space: nowrap;
    box-sizing: border-box;
}

.__ROOT_CLASS__ .im-toast.fade-out {
opacity: 0;
    transform: translateY(-6px);
}

.__ROOT_CLASS__ .im-like-badge {
display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 20px;
    padding: 0 7px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.04);
    border: 1px solid rgba(0, 0, 0, 0.05);
    color: var(--im-text-3);
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    user-select: none;
    transition: all 0.18s ease;
    margin-left: 6px;
    vertical-align: middle;
    box-sizing: border-box;
}

.__ROOT_CLASS__ .im-like-badge:hover {
background: rgba(245, 74, 69, 0.08);
    color: #F54A45;
    border-color: rgba(245, 74, 69, 0.2);
}

.__ROOT_CLASS__ .im-like-badge.liked {
background: rgba(245, 74, 69, 0.1) !important;
    border-color: rgba(245, 74, 69, 0.25) !important;
    color: #F54A45 !important;
}

.__ROOT_CLASS__ .im-like-icon {
display: inline-flex;
    align-items: center;
    justify-content: center;
}

.__ROOT_CLASS__ .im-like-icon svg {
width: 12px;
    height: 12px;
    display: block;
}

.__ROOT_CLASS__ .im-like-badge.pop .im-like-icon,
  .__ROOT_CLASS__ .im-msg-tool.pop svg {
animation: im-heart-pop 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}

@keyframes im-heart-pop {
0% { transform: scale(1); }
    50% { transform: scale(1.45); }
    100% { transform: scale(1); }
}

.__ROOT_CLASS__ .im-msg-tool.liked {
color: #F54A45 !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-like-badge {
background: #23262E !important;
    border-color: rgba(255, 255, 255, 0.08) !important;
    color: #A0A5B2 !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-like-badge:hover {
background: rgba(245, 74, 69, 0.15) !important;
    color: #FF6B66 !important;
    border-color: rgba(245, 74, 69, 0.3) !important;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-like-badge.liked {
background: rgba(245, 74, 69, 0.2) !important;
    border-color: rgba(245, 74, 69, 0.4) !important;
    color: #FF6B66 !important;
}

.__ROOT_CLASS__ .im-quote-reply {
border-left: 2px solid rgba(0, 0, 0, 0.28);
    padding: 3px 0 3px 8px;
    margin-bottom: 6px;
    cursor: pointer;
    border-radius: 1px;
    transition: background 0.15s, border-color 0.15s;
    user-select: none;
    max-width: 100%;
    overflow: hidden;
}

.__ROOT_CLASS__ .im-quote-reply:hover {
background: rgba(0, 0, 0, 0.04);
    border-left-color: var(--im-blue);
}

.__ROOT_CLASS__ .im-quote-name {
font-size: 12px;
    font-weight: 600;
    color: var(--im-text-2);
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.__ROOT_CLASS__ .im-quote-text {
font-size: 12px;
    color: var(--im-text-3);
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 2px;
}

.__ROOT_CLASS__ .im-msg-me .im-quote-reply {
border-left-color: rgba(26, 135, 255, 0.6);
}

.__ROOT_CLASS__ .im-msg-me .im-quote-name {
color: #0A6FE0;
}

.__ROOT_CLASS__ .im-msg-me .im-quote-text {
color: #4A6E9B;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-quote-reply {
border-left-color: rgba(255, 255, 255, 0.25);
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-quote-reply:hover {
background: rgba(255, 255, 255, 0.05);
    border-left-color: var(--im-blue);
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-quote-name {
color: #B0B5BE;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-quote-text {
color: #8A8F99;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-msg-me .im-quote-reply {
border-left-color: rgba(26, 135, 255, 0.7);
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-msg-me .im-quote-name {
color: #4AA2FF;
}

.__ROOT_CLASS__.__DARK_CLASS__ .im-msg-me .im-quote-text {
color: #7AA3D6;
}

  /* ---------- 钉钉式图片浮窗灯箱 ---------- */
  .__ROOT_CLASS__ .im-img-modal {
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    width: 100vw !important;
    height: 100vh !important;
    z-index: 100000 !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    user-select: none !important;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s ease !important;
  }
  .__ROOT_CLASS__ .im-img-modal.is-active {
    opacity: 1 !important;
    pointer-events: auto !important;
  }
  .__ROOT_CLASS__ .im-img-modal.is-closing {
    opacity: 0 !important;
    pointer-events: none !important;
  }
  .__ROOT_CLASS__ .im-img-modal-backdrop {
    position: absolute !important;
    top: 0 !important;
    left: 0 !important;
    width: 100% !important;
    height: 100% !important;
    background: rgba(0, 0, 0, 0.78) !important;
    backdrop-filter: blur(12px) !important;
    -webkit-backdrop-filter: blur(12px) !important;
    z-index: 1 !important;
  }
  .__ROOT_CLASS__ .im-img-modal-toolbar {
    position: absolute !important;
    top: 24px !important;
    left: 50% !important;
    transform: translateX(-50%) !important;
    z-index: 10 !important;
    display: flex !important;
    align-items: center !important;
    gap: 8px !important;
    background: rgba(30, 32, 38, 0.85) !important;
    backdrop-filter: blur(16px) !important;
    -webkit-backdrop-filter: blur(16px) !important;
    border: 1px solid rgba(255, 255, 255, 0.12) !important;
    padding: 6px 12px !important;
    border-radius: 24px !important;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5) !important;
  }
  .__ROOT_CLASS__ .im-img-btn {
    width: 34px !important;
    height: 34px !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    border: none !important;
    background: transparent !important;
    color: #D3D6DC !important;
    border-radius: 50% !important;
    cursor: pointer !important;
    transition: all 0.15s ease !important;
    text-decoration: none !important;
    padding: 0 !important;
    box-sizing: border-box !important;
  }
  .__ROOT_CLASS__ .im-img-btn:hover {
    background: rgba(255, 255, 255, 0.15) !important;
    color: #FFFFFF !important;
  }
  .__ROOT_CLASS__ .im-img-btn.im-img-close:hover {
    background: #E02424 !important;
    color: #FFFFFF !important;
  }
  .__ROOT_CLASS__ .im-img-modal-stage {
    position: relative !important;
    z-index: 5 !important;
    width: 100% !important;
    height: 100% !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    overflow: hidden !important;
  }
  .__ROOT_CLASS__ .im-img-modal-img {
    max-width: 90vw !important;
    max-height: 86vh !important;
    object-fit: contain !important;
    border-radius: 6px !important;
    box-shadow: 0 16px 48px rgba(0, 0, 0, 0.6) !important;
    cursor: zoom-in;
    transform-origin: center center;
  }

  /* ---------- 原生编辑器嵌入：原地重锚（composer/index.js 切状态类，几何全 CSS 变量驱动） ----------
     不搬 Ember DOM；#reply-control 留在原地由 Glimmer 自管，仅重定位 + 皮肤化。
     :has 门控：IM 面板不在场（或浏览器不支持 :has）时自动退回原生全宽面板。 */
  .__ROOT_CLASS__.im-native-compose body:has(> .im-chat-panel) #reply-control {
    /* var 全带 fallback：任一皮肤变量缺失时 calc 不至于整条失效退化成右下角收缩 */
    left: calc(var(--im-nav, 0px) + var(--im-nav2w, 0px) + var(--im-strip, 0px) + var(--im-list, 0px) + 16px) !important;
    right: 16px !important;
    width: auto !important;
    min-width: min(640px, 55vw) !important;
    top: auto !important;
    bottom: 12px !important;
    height: auto !important;
    max-height: calc(100vh - var(--im-header-h, 40px) - 40px) !important;
    display: flex !important;
    flex-direction: column; /* 纵向列布局：让 .reply-area 撑满卡片高度 */
    visibility: visible !important;
    opacity: 1 !important;
    pointer-events: auto !important;
    border-radius: 12px !important;
    border: 1px solid var(--im-border) !important;
    background: var(--im-bg) !important;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.16) !important;
    overflow: hidden !important;
    z-index: 950 !important;
    /* transform/translate 不改 left 计算值但会挪视觉位置：一并钉死，防祖先级主题动画位移 */
    transform: none !important;
    translate: none !important;
  }
  /* 发帖（含标题输入框）给足高度：新话题卡片按内容收缩时太矮，没有编辑器观感 */
  .__ROOT_CLASS__.im-native-compose #reply-control:has(#reply-title) {
    min-height: min(520px, calc(100vh - var(--im-header-h, 40px) - 40px)) !important;
  }
  /* 全屏按钮：铺满右侧聊天区（左缘钉在 IM 面板右缘，不盖 IM 列），几何由 composer/index.js 行内校准 */
  .__ROOT_CLASS__.im-native-compose #reply-control.fullscreen {
    border-radius: 0 !important;
    border: none !important;
    box-shadow: none !important;
    max-height: none !important;
  }
  /* 全屏时主题可能在编辑器层挂白色遮罩（伪元素/背景层，活在编辑器 950 层叠上下文里），
     会把 z 更低的左侧两栏整片盖白 —— 关掉编辑器伪元素，并把侧栏/列表抬到编辑器层之上
     压制遮罩。注意聊天面板不能抬：全屏编辑器铺的区域正是它的区域，抬高会把编辑器整个盖住；
     聊天区即使有遮罩也无所谓——编辑器本体是不透明卡片，恰好全盖住该区域 */
  .__ROOT_CLASS__.im-native-compose #reply-control::before,
  .__ROOT_CLASS__.im-native-compose #reply-control::after {
    content: none !important;
    display: none !important;
  }
  .__ROOT_CLASS__.im-native-compose:has(#reply-control.fullscreen) .im-rail,
  .__ROOT_CLASS__.im-native-compose:has(#reply-control.fullscreen) .im-list-panel {
    z-index: 960 !important;
  }
  /* 纵向撑满链：字段行固定高，编辑器吃掉卡片剩余高度（不再在卡片底部留大片空白） */
  .__ROOT_CLASS__.im-native-compose #reply-control .reply-area {
    display: flex !important;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
  }
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor {
    display: flex !important;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
  }
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor-textarea-wrapper {
    display: flex !important;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 180px;
  }
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor-input { flex: 1 1 auto; min-height: 0; height: 100%; }
  /* 非全屏回复卡：输入区紧凑（空态工具条下不留大片空白；标题卡/全屏仍靠 flex 撑满） */
  .__ROOT_CLASS__.im-native-compose #reply-control:not(.fullscreen) .d-editor-textarea-wrapper {
    min-height: 96px;
  }
  /* 输入卡收起，让位给嵌入态编辑器（回复/兜底路径打开原生编辑器时） */
  /* 编辑器内部和谐化：透明化 + --im-* 变量着色（暗色模式根级翻转变量，自动适配） */
  .__ROOT_CLASS__.im-native-compose #reply-control .reply-area,
  .__ROOT_CLASS__.im-native-compose #reply-control .composer-fields { background: transparent !important; }
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor { background: transparent; border: none; }
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor-textarea-wrapper {
    background: transparent; border: none; border-radius: 0;
  }
  /* 输入区兼容两种形态：旧 textarea.d-editor-input 与新版 ProseMirror div.d-editor-input（contenteditable） */
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor-input {
    background: transparent !important;
    color: var(--im-text) !important;
    font-family: var(--im-font) !important;
    font-size: 14px !important;
    line-height: 1.5 !important;
    border: none !important;
    box-shadow: none !important;
  }
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor-input::placeholder { color: var(--im-text-3) !important; }
  .__ROOT_CLASS__.im-native-compose #reply-control .ProseMirror-container { flex: 1 1 auto; min-height: 0; }
  /* 工具条：轻量化为 IM 图标行观感 */
  .__ROOT_CLASS__.im-native-compose #reply-control .d-overflow-controls { background: transparent; border: none; }
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor-button-bar {
    background: transparent !important;
    border-bottom: 1px solid var(--im-border) !important;
    padding: 4px 8px !important;
    gap: 2px;
  }
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor-button-bar button {
    background: transparent !important;
    border: none !important;
    color: var(--im-text-3) !important;
    border-radius: 6px;
  }
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor-button-bar button:hover {
    background: var(--im-hover) !important;
    color: var(--im-text) !important;
  }
  /* 底部按钮行：提交键换皮肤主色 */
  .__ROOT_CLASS__.im-native-compose #reply-control .save-or-cancel .create {
    background: var(--im-accent) !important;
    border: none !important;
    color: #fff !important;
    border-radius: 8px !important;
    font-size: 13px !important;
    font-weight: 500;
  }
  .__ROOT_CLASS__.im-native-compose #reply-control .save-or-cancel .create:hover { filter: brightness(1.05); }
  .__ROOT_CLASS__.im-native-compose #reply-control .save-or-cancel .cancel {
    background: transparent !important;
    border: none !important;
    color: var(--im-text-3) !important;
  }
  /* 预览窗格 */
  .__ROOT_CLASS__.im-native-compose #reply-control .d-editor-preview-wrapper { background: var(--im-chat-bg) !important; }

  /* ---------- 快捷输入框表情弹层 ---------- */
  .__ROOT_CLASS__ .im-emoji-pop {
    position: fixed;
    z-index: 980;
    display: grid;
    grid-template-columns: repeat(8, 28px);
    gap: 2px;
    padding: 8px;
    border-radius: 12px;
    border: 1px solid var(--im-border);
    background: var(--im-bg);
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.16);
  }
  .__ROOT_CLASS__ .im-emoji-pop .im-emoji-item {
    width: 28px; height: 28px; padding: 0;
    border: none; border-radius: 6px; background: transparent;
    font-size: 17px; line-height: 1;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer;
  }
  .__ROOT_CLASS__ .im-emoji-pop .im-emoji-item:hover { background: var(--im-hover); }
  /* 更多（+）弹层：模板 / 表格 / wrap，纵向菜单 */
  .__ROOT_CLASS__ .im-plus-pop {
    position: fixed;
    z-index: 980;
    display: flex;
    flex-direction: column;
    min-width: 200px;
    max-height: min(60vh, 460px);
    overflow-y: auto;
    padding: 6px;
    border-radius: 12px;
    border: 1px solid var(--im-border);
    background: var(--im-bg);
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.16);
  }
  .__ROOT_CLASS__ .im-plus-pop .im-plus-item {
    display: flex; align-items: center; gap: 8px;
    padding: 7px 10px; border: none; border-radius: 8px;
    background: transparent; color: var(--im-text);
    font-size: 13px; text-align: left; cursor: pointer;
  }
  .__ROOT_CLASS__ .im-plus-pop .im-plus-item:hover { background: var(--im-hover); }
  .__ROOT_CLASS__ .im-plus-pop .im-plus-item .ico { font-size: 15px; line-height: 1; }
  /* ===== rail 多源内容区（§5.2）：非 chat 源隐藏会话专属控件（profile 的 pins 除外） ===== */
  .__ROOT_CLASS__ .im-list-panel:not([data-rail-key="chat"]):not([data-rail-key="profile"]) .im-list-pins,
  .__ROOT_CLASS__ .im-list-panel:not([data-rail-key="chat"]) .im-list-nav,
  .__ROOT_CLASS__ .im-list-panel:not([data-rail-key="chat"]) .im-mask-avatar-toggle,
  .__ROOT_CLASS__ .im-list-panel:not([data-rail-key="chat"]) .im-mask-title-toggle,
  .__ROOT_CLASS__ .im-list-panel:not([data-rail-key="chat"]) .im-cat-tag-toggle {
    display: none !important;
  }
  /* 通知类型 chips：数量多，允许横向滚动 */
  .__ROOT_CLASS__ .im-list-panel[data-rail-key="notifications"] .im-list-chips {
    max-width: calc(100% - 76px); overflow-x: auto; scrollbar-width: none;
  }
  .__ROOT_CLASS__ .im-list-panel[data-rail-key="notifications"] .im-list-chips::-webkit-scrollbar { display: none; }
  .__ROOT_CLASS__ .im-ntype-chip { height: 22px; padding: 0 8px; font-size: 12px; }
  /* 通知行 */
  .__ROOT_CLASS__ .im-notif-row {
    display: flex; align-items: flex-start; gap: 10px;
    padding: 10px 14px; text-decoration: none !important;
    color: inherit; cursor: pointer;
  }
  .__ROOT_CLASS__ .im-notif-row:hover { background: var(--im-hover); }
  .__ROOT_CLASS__ .im-notif-row.dead { cursor: default; }
  .__ROOT_CLASS__ .im-notif-row.dead:hover { background: transparent; }
  .__ROOT_CLASS__ .im-notif-row.unread { background: var(--im-blue-soft, rgba(51, 112, 255, 0.07)); }
  .__ROOT_CLASS__ .im-notif-row.dead.unread:hover { background: var(--im-blue-soft, rgba(51, 112, 255, 0.07)); }
  .__ROOT_CLASS__ .im-notif-avatar { position: relative; width: 36px; height: 36px; flex-shrink: 0; }
  .__ROOT_CLASS__ .im-notif-avatar img,
  .__ROOT_CLASS__ .im-notif-avatar .is-text-avatar {
    width: 36px; height: 36px; border-radius: 50%; object-fit: cover;
  }
  .__ROOT_CLASS__ .im-notif-avatar .is-text-avatar {
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 15px; font-weight: 600;
  }
  .__ROOT_CLASS__ .im-notif-type {
    position: absolute; right: -2px; bottom: -2px;
    width: 15px; height: 15px; border-radius: 50%;
    background: var(--im-bg); border: 1px solid var(--im-border);
    font-size: 9px; line-height: 13px; text-align: center; color: var(--im-text-2);
  }
  .__ROOT_CLASS__ .im-notif-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .__ROOT_CLASS__ .im-notif-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .__ROOT_CLASS__ .im-notif-name {
    font-size: 13px; font-weight: 600; color: var(--im-text);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .__ROOT_CLASS__ .im-notif-time { font-size: 11px; color: var(--im-text-3); flex-shrink: 0; }
  .__ROOT_CLASS__ .im-notif-msg {
    font-size: 12px; color: var(--im-text-2); line-height: 1.45;
    overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  }
  .__ROOT_CLASS__ .im-notif-row.unread .im-notif-msg { color: var(--im-text); font-weight: 500; }
  /* 暗色三态兜底：feishu/wecom 未覆盖 --im-blue-soft，统一用半透明蓝 */
  .__ROOT_CLASS__.__DARK_CLASS__ .im-notif-row.unread { background: rgba(64, 120, 255, 0.14); }
  /* 静态源标签 chip（私信/书签/装饰项）与占位面板 */
  .__ROOT_CLASS__ .im-src-label { cursor: default; }
  .__ROOT_CLASS__ .im-src-placeholder {
    height: 100%; min-height: 240px;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 6px; padding: 32px 20px; text-align: center; color: var(--im-text-3);
  }
  .__ROOT_CLASS__ .im-src-placeholder .ico {
    width: 44px; height: 44px; border-radius: 12px;
    display: flex; align-items: center; justify-content: center;
    background: var(--im-hover); color: var(--im-text-2); margin-bottom: 6px;
  }
  .__ROOT_CLASS__ .im-src-placeholder .ico svg { width: 22px; height: 22px; }
  .__ROOT_CLASS__ .im-src-placeholder .t { margin: 0; font-size: 14px; font-weight: 600; color: var(--im-text-2); }
  .__ROOT_CLASS__ .im-src-placeholder .d { margin: 0; font-size: 12px; }
  /* ===== 资料页中栏（§5.4）：头部卡 + tab 子导航 + 总结/活动行 ===== */
  .__ROOT_CLASS__ .im-list-panel[data-rail-key="profile"] .im-list-pins {
    display: block !important;
    padding: 14px 14px 12px;
    border-bottom: 1px solid var(--im-border);
  }
  .__ROOT_CLASS__ .im-profile-head { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .__ROOT_CLASS__ .im-profile-avatar { width: 52px; height: 52px; flex-shrink: 0; }
  .__ROOT_CLASS__ .im-profile-avatar img,
  .__ROOT_CLASS__ .im-profile-avatar .is-text-avatar { width: 52px; height: 52px; border-radius: 50%; object-fit: cover; }
  .__ROOT_CLASS__ .im-profile-avatar .is-text-avatar {
    display: flex; align-items: center; justify-content: center; color: #fff; font-size: 20px; font-weight: 600;
  }
  .__ROOT_CLASS__ .im-profile-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .__ROOT_CLASS__ .im-profile-meta .row1 { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .__ROOT_CLASS__ .im-profile-meta .name {
    font-size: 15px; font-weight: 600; color: var(--im-text);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .__ROOT_CLASS__ .im-profile-meta .title-badge {
    flex-shrink: 0; height: 16px; padding: 0 5px; border-radius: 4px;
    font-size: 10px; line-height: 1; display: inline-flex; align-items: center;
    color: var(--im-blue); background: var(--im-blue-soft); border: 1px solid var(--im-blue-chip, var(--im-border));
  }
  .__ROOT_CLASS__ .im-profile-meta .bio {
    font-size: 12px; color: var(--im-text-3); line-height: 1.4;
    overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  }
  .__ROOT_CLASS__ .im-profile-meta .row2 { font-size: 11.5px; color: var(--im-text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .__ROOT_CLASS__ .im-profile-avatar { position: relative; }
  .__ROOT_CLASS__ .im-profile-avatar .flair {
    position: absolute; right: -2px; bottom: -2px; width: 20px; height: 20px;
    border-radius: 50%; overflow: hidden; border: 2px solid var(--im-bg);
    background: var(--im-hover); display: flex; align-items: center; justify-content: center;
  }
  .__ROOT_CLASS__ .im-profile-avatar .flair img { width: 100%; height: 100%; object-fit: cover; border-radius: 0; }
  .__ROOT_CLASS__ .im-profile-follow {
    flex-shrink: 0; cursor: pointer; height: 24px; padding: 0 10px; border-radius: 999px;
    border: 1px solid var(--im-accent); background: transparent; color: var(--im-accent);
    font-size: 11.5px; line-height: 1; font-family: var(--im-font);
    display: inline-flex; align-items: center;
  }
  .__ROOT_CLASS__ .im-profile-follow.on { border-color: var(--im-border); color: var(--im-text-3); }
  .__ROOT_CLASS__ .im-profile-follow:hover { background: var(--im-accent-soft); }
  .__ROOT_CLASS__ .im-profile-follow:disabled { opacity: 0.5; }
  .__ROOT_CLASS__ .im-profile-metrics {
    display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 14px;
    padding: 4px 14px 8px; font-size: 11px; color: var(--im-text-3);
  }
  .__ROOT_CLASS__ .im-profile-metrics .m { display: inline-flex; align-items: baseline; gap: 3px; }
  .__ROOT_CLASS__ .im-profile-metrics .v { font-size: 12.5px; font-weight: 600; color: var(--im-text); }
  .__ROOT_CLASS__ .im-badge-row .im-prow-avatar { display: flex; align-items: center; justify-content: center; }
  .__ROOT_CLASS__ .im-badge-row .bicon { width: 30px; height: 30px; border-radius: 50%; object-fit: cover; }
  .__ROOT_CLASS__ .im-badge-row .medal {
    width: 28px; height: 28px; border-radius: 50%; border: 1.6px solid currentColor;
    display: inline-flex; align-items: center; justify-content: center; font-size: 13px; flex-shrink: 0;
  }
  /* 用户卡片（点头像/昵称/@提及弹出）：皮肤 accent 渐变 banner + 左对齐信息卡 */
  .__ROOT_CLASS__ .im-ucard-mask { position: fixed; inset: 0; z-index: 1290; background: transparent; }
  .__ROOT_CLASS__ .im-ucard {
    position: fixed; z-index: 1291; width: 340px; max-width: calc(100vw - 24px);
    padding: 18px 18px 14px; border-radius: 12px; background: var(--im-bg);
    border: 1px solid var(--im-border); box-shadow: 0 12px 40px rgba(0, 0, 0, 0.18);
    display: flex; flex-direction: column; overflow: hidden;
  }
  .__ROOT_CLASS__ .im-ucard-banner {
    height: 56px; margin: -18px -18px 0;
    background: linear-gradient(120deg, var(--im-accent-soft), transparent 75%);
  }
  .__ROOT_CLASS__ .im-ucard-head { display: flex; align-items: flex-end; gap: 12px; min-width: 0; margin-top: -28px; }
  .__ROOT_CLASS__ .im-ucard-ava {
    position: relative; width: 56px; height: 56px; flex-shrink: 0;
    border-radius: 50%; border: 3px solid var(--im-bg); box-sizing: content-box; margin-bottom: 2px;
  }
  .__ROOT_CLASS__ .im-ucard-ava img,
  .__ROOT_CLASS__ .im-ucard-ava .is-text-avatar { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; display: block; }
  .__ROOT_CLASS__ .im-ucard-ava .is-text-avatar {
    font-size: 22px; color: #fff; display: inline-flex; align-items: center; justify-content: center;
  }
  .__ROOT_CLASS__ .im-ucard-ava .flair {
    position: absolute; right: -4px; bottom: -4px; width: 20px; height: 20px;
    border-radius: 50%; overflow: hidden; border: 2px solid var(--im-bg);
    background: var(--im-hover); display: flex; align-items: center; justify-content: center;
  }
  .__ROOT_CLASS__ .im-ucard-ava .flair img { width: 100%; height: 100%; object-fit: cover; border-radius: 0; }
  .__ROOT_CLASS__ .im-ucard-hmain { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .__ROOT_CLASS__ .im-ucard-name {
    font-size: 16px; font-weight: 600; color: var(--im-text);
    display: flex; align-items: center; gap: 6px; min-width: 0;
  }
  .__ROOT_CLASS__ .im-ucard-name .title-badge {
    flex-shrink: 1; min-width: 0; height: 16px; padding: 0 5px; border-radius: 4px; overflow: hidden;
    font-size: 10px; font-weight: 400; line-height: 1; display: inline-flex; align-items: center;
    color: var(--im-blue); background: var(--im-blue-soft); border: 1px solid var(--im-blue-chip, var(--im-border));
  }
  .__ROOT_CLASS__ .im-ucard-sub { font-size: 12px; color: var(--im-text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .__ROOT_CLASS__ .im-ucard-bio {
    margin-top: 10px; font-size: 12.5px; line-height: 1.55; color: var(--im-text-2);
    overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical;
  }
  .__ROOT_CLASS__ .im-ucard-stats {
    margin-top: 10px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px;
  }
  .__ROOT_CLASS__ .im-ucard-stats .m {
    display: flex; flex-direction: column; align-items: center; gap: 1px;
    padding: 7px 4px; border-radius: 8px; background: var(--im-hover);
  }
  .__ROOT_CLASS__ .im-ucard-stats .v { font-size: 14px; font-weight: 700; color: var(--im-text); line-height: 1.1; }
  .__ROOT_CLASS__ .im-ucard-stats .k { font-size: 10.5px; color: var(--im-text-3); }
  .__ROOT_CLASS__ .im-ucard-info {
    margin-top: 10px; padding-top: 2px; border-top: 1px solid var(--im-border);
    display: flex; flex-direction: column;
  }
  .__ROOT_CLASS__ .im-ucard-info .row {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 4.5px 0; font-size: 12.5px;
  }
  .__ROOT_CLASS__ .im-ucard-info .k { color: var(--im-text-3); flex-shrink: 0; }
  .__ROOT_CLASS__ .im-ucard-info .v { color: var(--im-text); font-weight: 500; text-align: right; }
  .__ROOT_CLASS__ .im-ucard-actions { margin-top: 10px; display: flex; gap: 8px; }
  .__ROOT_CLASS__ .im-ucard-btn {
    flex: 1; height: 30px; border-radius: 8px; cursor: pointer; justify-content: center;
    border: 1px solid var(--im-border); background: transparent; color: var(--im-text-2);
    font-size: 12.5px; line-height: 1; font-family: var(--im-font);
    display: inline-flex; align-items: center;
  }
  .__ROOT_CLASS__ .im-ucard-btn:hover { background: var(--im-hover); }
  .__ROOT_CLASS__ .im-ucard-btn.primary { background: var(--im-accent); border-color: var(--im-accent); color: #fff; }
  .__ROOT_CLASS__ .im-ucard-btn.primary:hover { opacity: 0.9; background: var(--im-accent); }
  .__ROOT_CLASS__ .im-ucard-btn:disabled { opacity: 0.5; cursor: default; }
  .__ROOT_CLASS__ .im-ucard-status { padding: 18px 10px; font-size: 12.5px; color: var(--im-text-3); }
  /* 「查看主页」：右栏内嵌原生 summary 页（iframe 覆盖层） */
  .__ROOT_CLASS__ .im-prof-frame {
    position: absolute; inset: 0; z-index: 440; /* 高于聊天头/输入框(430)，盖住整个右栏 */
    background: var(--im-bg);
    display: flex; flex-direction: column;
  }
  .__ROOT_CLASS__ .im-prof-frame-bar {
    height: 40px; flex-shrink: 0; display: flex; align-items: center; gap: 8px;
    padding: 0 12px; border-bottom: 1px solid var(--im-border); background: var(--im-bg);
  }
  .__ROOT_CLASS__ .im-prof-frame-bar .t {
    flex: 1; font-size: 13px; font-weight: 600; color: var(--im-text);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .__ROOT_CLASS__ .im-prof-frame-close {
    width: 28px; height: 28px; border: none; background: transparent; color: var(--im-text-3);
    border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .__ROOT_CLASS__ .im-prof-frame-close:hover { background: var(--im-hover); color: var(--im-text); }
  .__ROOT_CLASS__ .im-prof-frame-view {
    flex: 1; width: 100%; border: 0; background: var(--im-bg);
    opacity: 0; transition: opacity 0.15s ease;
  }
  .__ROOT_CLASS__ .im-prof-frame-view.ready { opacity: 1; }
  /* 皮肤切换下拉（列表头 ⇄ 按钮）—— xim- 为实际类名，im- 保留兼容 */
  .__ROOT_CLASS__ .xim-skin-menu,
  .__ROOT_CLASS__ .im-skin-menu {
    position: fixed; z-index: 1300; min-width: 132px; padding: 5px;
    border-radius: 10px; background: var(--im-bg); border: 1px solid var(--im-border);
    box-shadow: 0 10px 32px rgba(0, 0, 0, 0.16);
    display: flex; flex-direction: column;
  }
  .__ROOT_CLASS__ .xim-skin-item,
  .__ROOT_CLASS__ .im-skin-item {
    height: 32px; padding: 0 12px; border-radius: 7px; border: 0; cursor: pointer;
    background: transparent; color: var(--im-text-2); font-size: 13px; font-family: var(--im-font);
    display: flex; align-items: center; justify-content: space-between; gap: 10px; text-align: left;
  }
  .__ROOT_CLASS__ .xim-skin-item:hover,
  .__ROOT_CLASS__ .im-skin-item:hover { background: var(--im-hover); color: var(--im-text); }
  .__ROOT_CLASS__ .xim-skin-item.active,
  .__ROOT_CLASS__ .im-skin-item.active { color: var(--im-accent); font-weight: 500; }
  .__ROOT_CLASS__ .xim-skin-sep,
  .__ROOT_CLASS__ .im-skin-sep { height: 1px; margin: 5px 8px; background: var(--im-border); }
  .__ROOT_CLASS__ .im-prof-frame-loading {
    position: absolute; inset: 40px 0 0; display: flex; align-items: center; justify-content: center;
    font-size: 12.5px; color: var(--im-text-3); pointer-events: none;
  }
  .__ROOT_CLASS__ .im-profile-subbar {
    display: flex; align-items: center; gap: 6px;
    padding: 10px 14px; overflow-x: auto; scrollbar-width: none;
    border-bottom: 1px solid var(--im-border);
    position: sticky; top: 0; z-index: 2; background: var(--im-bg);
  }
  .__ROOT_CLASS__ .im-profile-subbar::-webkit-scrollbar { display: none; }
  .__ROOT_CLASS__ .im-pfilter-chip { height: 24px; padding: 0 10px; font-size: 12px; flex-shrink: 0; }
  .__ROOT_CLASS__ .im-profile-stats {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;
    padding: 12px 14px 4px;
  }
  .__ROOT_CLASS__ .im-stat-chip {
    display: flex; flex-direction: column; align-items: center; gap: 2px;
    padding: 10px 4px; border-radius: 10px; background: var(--im-hover);
  }
  .__ROOT_CLASS__ .im-stat-chip .v { font-size: 16px; font-weight: 700; color: var(--im-text); line-height: 1.1; }
  .__ROOT_CLASS__ .im-stat-chip .k { font-size: 11px; color: var(--im-text-3); }
  .__ROOT_CLASS__ .im-profile-section-title {
    padding: 10px 14px 4px; font-size: 12px; font-weight: 600; color: var(--im-text-3);
  }
  .__ROOT_CLASS__ .im-prow {
    display: flex; align-items: flex-start; gap: 10px;
    padding: 10px 14px; text-decoration: none !important; color: inherit; cursor: pointer;
  }
  .__ROOT_CLASS__ .im-prow:hover { background: var(--im-hover); }
  .__ROOT_CLASS__ .im-prow-avatar { width: 32px; height: 32px; flex-shrink: 0; }
  .__ROOT_CLASS__ .im-prow-avatar img,
  .__ROOT_CLASS__ .im-prow-avatar .is-text-avatar { width: 32px; height: 32px; border-radius: 50%; object-fit: cover; }
  .__ROOT_CLASS__ .im-prow-avatar .is-text-avatar {
    display: flex; align-items: center; justify-content: center; color: #fff; font-size: 13px; font-weight: 600;
  }
  .__ROOT_CLASS__ .im-prow-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .__ROOT_CLASS__ .im-prow-main .t {
    font-size: 13px; color: var(--im-text); line-height: 1.4;
    overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  }
  .__ROOT_CLASS__ .im-prow-main .s { font-size: 11px; color: var(--im-text-3); }
  /* ===== /top 周期 + 原生分类入口（p2-odds） ===== */
  .__ROOT_CLASS__ .im-list-nav .im-nav-period {
    display: flex; flex-wrap: wrap; gap: 4px 6px;
    margin: 6px 10px 0; padding: 8px 0 4px;
    border-top: 1px dashed var(--im-border);
  }
  .__ROOT_CLASS__ .im-list-nav .im-nav-period a {
    padding: 3px 8px; border-radius: 6px; font-size: 12px;
    background: var(--im-hover); color: var(--im-text-2);
  }
  .__ROOT_CLASS__ .im-list-nav .im-nav-period a.active {
    background: var(--im-blue-soft); color: var(--im-blue); font-weight: 600;
  }
      /* ===== 原生弹层融合：用户卡片（§5.5 方案 A，变量化适配三皮肤三态） ===== */
  .__ROOT_CLASS__ .user-card {
    border: 1px solid var(--im-border);
    border-radius: 16px;
    box-shadow: 0 16px 48px rgba(0, 0, 0, 0.18);
    overflow: hidden;
    font-family: var(--im-font);
  }
  .__ROOT_CLASS__ .user-card .card-content { background: var(--im-bg); color: var(--im-text); }
  .__ROOT_CLASS__ .user-card .names h1,
  .__ROOT_CLASS__ .user-card .names .username,
  .__ROOT_CLASS__ .user-card h3 { color: var(--im-text); }
  .__ROOT_CLASS__ .user-card .names h2,
  .__ROOT_CLASS__ .user-card .names h1 a { color: var(--im-text-2); }
  .__ROOT_CLASS__ .user-card .bio,
  .__ROOT_CLASS__ .user-card .bio p { color: var(--im-text-2); }
  .__ROOT_CLASS__ .user-card .metadata,
  .__ROOT_CLASS__ .user-card .metadata a,
  .__ROOT_CLASS__ .user-card .metadata .d-label { color: var(--im-text-3); }
  .__ROOT_CLASS__ .user-card .btn {
    border-radius: 8px;
    font-family: var(--im-font);
  }
  .__ROOT_CLASS__ .user-card .btn-primary {
    background: var(--im-accent); border-color: var(--im-accent); color: #fff;
  }
  .__ROOT_CLASS__ .user-card .btn-primary:hover { background: var(--im-blue-hover, var(--im-accent)); }
  .__ROOT_CLASS__ .user-card .btn:not(.btn-primary) {
    background: var(--im-hover); border-color: var(--im-border); color: var(--im-text-2);
  }
  .__ROOT_CLASS__ .user-card .user-stat .digit,
  .__ROOT_CLASS__ .user-card .stats-section h3,
  .__ROOT_CLASS__ .user-card .top-sub-section h3 { color: var(--im-text); }
  .__ROOT_CLASS__ .user-card .user-stat .label,
  .__ROOT_CLASS__ .user-card .stats-section .desc,
  .__ROOT_CLASS__ .user-card .stat-value { color: var(--im-text-3); }
  .__ROOT_CLASS__ .user-card .badge-section .user-badge,
  .__ROOT_CLASS__ .user-card .badge-section .badge-card,
  .__ROOT_CLASS__ .user-card .user-badge {
    border-radius: 8px;
    background: var(--im-hover);
    border: 1px solid var(--im-border);
    color: var(--im-text-2);
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .user-card { box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5); }

  /* ===== 飞书同款弹出搜索（rail/titlebar 入口 + ⌘K） ===== */
  .im-search-pop-overlay {
    position: fixed; inset: 0; z-index: 1200;
    background: rgba(0, 0, 0, 0.24);
    display: none;
    font-family: var(--im-font);
  }
  .im-search-pop-overlay.open { display: block; }
  .im-search-pop {
    position: absolute; left: 50%; top: 9vh;
    transform: translateX(-50%);
    width: min(760px, 92vw); max-height: 74vh;
    background: var(--im-bg); color: var(--im-text);
    border-radius: 12px;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.28);
    display: flex; flex-direction: column;
    overflow: hidden;
  }
  .im-search-head {
    display: flex; align-items: center; gap: 12px;
    padding: 16px 20px 8px;
    flex-shrink: 0;
  }
  .im-search-field {
    flex: 1; min-width: 0;
    display: flex; align-items: center; gap: 10px;
    height: 42px; padding: 0 14px;
    border: 1px solid var(--im-border); border-radius: 10px;
    color: var(--im-text-3);
  }
  .im-search-field:focus-within { border-color: var(--im-accent); }
  .im-search-field svg { width: 18px; height: 18px; flex-shrink: 0; }
  .im-search-input {
    flex: 1; min-width: 0;
    border: 0; outline: 0; background: transparent;
    font-size: 15px; color: var(--im-text);
    font-family: var(--im-font);
  }
  .im-search-input::placeholder { color: var(--im-text-3); }
  .im-search-input::-webkit-search-cancel-button { -webkit-appearance: none; }
  .im-search-clear {
    flex-shrink: 0; cursor: pointer;
    border: 0; background: transparent;
    color: var(--im-text-3); font-size: 13px;
    padding: 4px 6px; border-radius: 6px;
    font-family: var(--im-font);
  }
  .im-search-clear:hover { color: var(--im-text); }
  .im-search-close {
    flex-shrink: 0; cursor: pointer;
    width: 32px; height: 32px;
    display: flex; align-items: center; justify-content: center;
    border: 0; background: transparent;
    color: var(--im-text-2); border-radius: 8px;
  }
  .im-search-close:hover { background: var(--im-hover); color: var(--im-text); }
  .im-search-close svg { width: 18px; height: 18px; }
  .im-search-chips {
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
    padding: 4px 20px 12px;
    flex-shrink: 0;
  }
  .im-search-chip {
    cursor: pointer;
    height: 30px; padding: 0 13px; border-radius: 999px;
    border: 1px solid var(--im-border); background: transparent;
    color: var(--im-text-2); font-size: 13px;
    font-family: var(--im-font);
    display: inline-flex; align-items: center;
  }
  .im-search-chip:hover { background: var(--im-hover); }
  .im-search-chip.active {
    background: var(--im-accent-soft); border-color: transparent;
    color: var(--im-accent); font-weight: 500;
  }
  .im-search-body { flex: 1; overflow-y: auto; padding: 4px 12px 12px; }
  .im-search-group {
    padding: 10px 8px 6px;
    font-size: 12px; color: var(--im-text-3);
    user-select: none;
  }
  .im-search-item {
    position: relative;
    display: flex; align-items: flex-start; gap: 12px;
    padding: 12px 14px; border-radius: 10px;
    cursor: pointer; text-decoration: none !important;
    color: var(--im-text);
  }
  .im-search-item:hover, .im-search-item.active { background: var(--im-hover); }
  .im-search-item .ava {
    width: 40px; height: 40px; border-radius: 10px; flex-shrink: 0;
    object-fit: cover;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 16px; font-weight: 600;
  }
  .im-search-item .ava.is-letter { border-radius: 50%; }
  .im-search-item .ava.is-dot { width: 18px; height: 18px; border-radius: 50%; margin: 11px; }
  .im-search-item-main { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px; }
  .im-search-item .tt {
    font-size: 15px; font-weight: 500; line-height: 1.4;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .im-search-item .meta {
    font-size: 12.5px; color: var(--im-text-3);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .im-search-item .sb {
    font-size: 13px; color: var(--im-text-2); line-height: 1.5;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .im-search-item .search-hl {
    background: rgba(255, 213, 79, 0.4);
    border-radius: 2px; padding: 0 1px;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-search-item .search-hl { background: rgba(255, 213, 79, 0.24); }
  .im-search-copy {
    position: absolute; top: 10px; right: 10px;
    width: 26px; height: 26px; border-radius: 6px;
    display: flex; align-items: center; justify-content: center;
    color: var(--im-text-3);
    opacity: 0; transition: opacity 0.15s;
  }
  .im-search-copy svg { width: 15px; height: 15px; }
  .im-search-item:hover .im-search-copy, .im-search-copy.done { opacity: 1; }
  .im-search-copy.done, .im-search-copy:hover { color: var(--im-accent); }
  .im-search-status { padding: 24px 12px; text-align: center; color: var(--im-text-3); font-size: 13px; }
  .im-search-foot {
    display: flex; align-items: center; gap: 14px;
    padding: 10px 20px;
    border-top: 1px solid var(--im-border);
    color: var(--im-text-3); font-size: 12px;
    flex-shrink: 0;
  }
  .im-search-tips { margin-left: auto; display: flex; align-items: center; }
  .im-search-tips > span { display: inline-flex; align-items: center; white-space: nowrap; }
  .im-search-tips > span + span {
    margin-left: 12px; padding-left: 12px;
    border-left: 1px solid var(--im-border);
  }
  .im-search-foot kbd {
    display: inline-block; min-width: 14px; text-align: center;
    background: var(--im-hover); border: 1px solid var(--im-border);
    border-radius: 4px; padding: 1px 4px;
    font-size: 11px; line-height: 1.4;
    color: var(--im-text-2);
    font-family: var(--im-font);
    margin-right: 3px;
  }
  .im-search-more {
    cursor: pointer; min-width: 0; flex-shrink: 1;
    color: var(--im-accent); text-decoration: none;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-search-pop { box-shadow: 0 24px 64px rgba(0, 0, 0, 0.6); }
  /* ---------- 选择楼层弹层 ---------- */
  .im-floor-pop {
    position: absolute; inset: 0; z-index: 60;
    display: none; align-items: center; justify-content: center;
    background: rgba(0, 0, 0, 0.24);
    font-family: var(--im-font);
  }
  .im-floor-pop.open { display: flex; }
  .im-floor-pop-card {
    width: 248px;
    background: var(--im-bg); color: var(--im-text);
    border: 1px solid var(--im-border);
    border-radius: 12px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
    padding: 14px 14px 12px;
  }
  .im-floor-pop-title { font-size: 12px; color: var(--im-text-3); margin-bottom: 10px; }
  .im-floor-pop-row { display: flex; align-items: center; gap: 8px; }
  .im-floor-pop-input {
    flex: 1; min-width: 0; height: 30px;
    border: 1px solid var(--im-border); border-radius: 7px;
    padding: 0 9px; font-size: 13px; color: var(--im-text);
    background: transparent; outline: none;
    font-family: var(--im-font);
  }
  .im-floor-pop-input:focus { border-color: var(--im-accent); }
  .im-floor-pop-input.error { border-color: var(--im-danger); }
  .im-floor-pop-input::-webkit-outer-spin-button,
  .im-floor-pop-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .im-floor-pop-total { font-size: 11px; color: var(--im-text-4); white-space: nowrap; }
  .im-floor-pop-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
  .im-floor-pop-actions button {
    height: 28px; padding: 0 12px;
    border: 1px solid var(--im-border); border-radius: 7px;
    background: transparent; color: var(--im-text-2);
    font-size: 12px; cursor: pointer; font-family: var(--im-font);
  }
  .im-floor-pop-actions button:hover { background: var(--im-hover); }
  .im-floor-pop-go { background: var(--im-accent); border-color: var(--im-accent); color: #fff; }
  .im-floor-pop-go:hover { background: var(--im-accent); filter: brightness(1.06); }
  .__ROOT_CLASS__.__DARK_CLASS__ .im-floor-pop-card { box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6); }

  /* ============================== rail 收起态（wecom / feishu 窄条大图标） ============================== */
  /* 本块在皮肤 CSS 之后注入，(0,2,0) 特异性压过各皮肤 .im-rail-item 布局；颜色沿用各皮肤变量 */

  .__ROOT_CLASS__.im-rail-collapsed { --im-nav: 68px !important; }
  .im-rail-collapsed .im-rail-resizer { display: none; }
  /* 纵向堆叠：飞书顶部是头像+展开小圆钮两件套，横向会挤（wecom 单头像不受影响） */
  .im-rail-collapsed .im-rail-head { flex-direction: column; justify-content: center; gap: 6px; }
  .im-rail-collapsed .im-rail-user-name,
  .im-rail-collapsed .im-rail-org-name,
  .im-rail-collapsed .im-rail-org-chip > svg { display: none; }
  .im-rail-collapsed .im-rail-items { padding: 4px 8px 8px; }
  .im-rail-collapsed .im-rail-bottom { padding: 2px 8px 0; }
  .im-rail-collapsed .im-rail-item {
    flex-direction: column; justify-content: center; gap: 4px;
    height: 52px; flex: 0 0 52px; padding: 0;
    line-height: 1.2; font-size: 11px; text-align: center;
  }
  /* 三字标签（工作台/云文档/联系人…）禁止折行 */
  .im-rail-collapsed .im-rail-item span { white-space: nowrap; }
  .im-rail-collapsed .im-rail-item svg { width: 22px; height: 22px; }
  .im-rail-collapsed .im-rail-count,
  .im-rail-collapsed .im-rail-group-title { display: none; }
  .im-rail-collapsed .im-rail-badge {
    /* 图标 22px 居中：徽标压住图标右上角，而非贴格右缘 */
    position: absolute; top: 1px; left: calc(50% + 4px); right: auto; transform: none;
    min-width: 16px; height: 16px; line-height: 16px; font-size: 9px;
  }
  /* 收起钮是 button，飞书 rail 项为 div：重置 UA 按钮外观（边框/底色/字体） */
  .im-rail .im-rail-collapse {
    border: none; background: transparent;
    font: inherit; color: inherit; cursor: pointer;
  }
  .im-rail-collapsed .im-rail-dot { top: 5px; right: 8px; transform: none; }
  .im-rail-collapsed .im-rail-collapse svg { transform: rotate(180deg); }

  /* ============ 等级徽章 + 升级进度浮层 ============ */
  .__ROOT_CLASS__ .im-level-btn {
    border: none; cursor: pointer; border-radius: 6px; padding: 0 8px; height: 24px;
    background: var(--im-accent-soft); color: var(--im-accent);
    font-size: 12px; font-weight: 600; font-family: var(--im-font);
    letter-spacing: 0.2px; white-space: nowrap;
  }
  .__ROOT_CLASS__ .im-level-btn:hover { filter: brightness(0.95); }
  .__ROOT_CLASS__ .im-level-pop {
    position: fixed; z-index: 1300; width: 300px; max-height: min(72vh, 520px); overflow-y: auto;
    border-radius: 12px; background: var(--im-bg); border: 1px solid var(--im-border);
    box-shadow: 0 12px 36px rgba(0, 0, 0, 0.18); padding: 14px 16px;
    color: var(--im-text); font-size: 12.5px; font-family: var(--im-font);
  }
  .__ROOT_CLASS__ .im-level-head { display: flex; align-items: center; gap: 8px; }
  .__ROOT_CLASS__ .im-level-cur { font-size: 16px; font-weight: 700; color: var(--im-accent); }
  .__ROOT_CLASS__ .im-level-name { font-size: 13px; font-weight: 600; }
  .__ROOT_CLASS__ .im-level-pill {
    margin-left: auto; font-size: 10.5px; font-weight: 600; white-space: nowrap;
    padding: 2px 8px; border-radius: 999px;
    background: var(--im-hover); color: var(--im-text-2); border: 1px solid var(--im-border);
  }
  .__ROOT_CLASS__ .im-level-pill.ok {
    background: var(--im-accent-soft); color: var(--im-accent); border-color: transparent;
  }
  .__ROOT_CLASS__ .im-level-sub { margin-top: 6px; color: var(--im-text-2); font-size: 12px; line-height: 1.5; }
  .__ROOT_CLASS__ .im-level-sec { margin-top: 12px; }
  .__ROOT_CLASS__ .im-level-sec-title {
    font-size: 11px; font-weight: 600; color: var(--im-text-3); margin-bottom: 8px;
  }
  /* 环形（活跃程度） */
  .__ROOT_CLASS__ .im-level-rings { display: flex; gap: 4px; justify-content: space-between; }
  .__ROOT_CLASS__ .im-level-ring { position: relative; width: 80px; text-align: center; }
  .__ROOT_CLASS__ .im-level-ring svg {
    width: 56px; height: 56px; display: block; margin: 0 auto; transform: rotate(-90deg);
  }
  .__ROOT_CLASS__ .im-level-ring .track { fill: none; stroke: var(--im-accent-soft); stroke-width: 5; }
  .__ROOT_CLASS__ .im-level-ring .fill {
    fill: none; stroke: var(--im-accent); stroke-width: 5; stroke-linecap: round;
    transition: stroke-dashoffset 0.3s ease;
  }
  .__ROOT_CLASS__ .im-level-ring-num {
    position: absolute; top: 0; left: 0; right: 0; height: 56px;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    line-height: 1.15; pointer-events: none;
  }
  .__ROOT_CLASS__ .im-level-ring-num b {
    font-size: 12px; font-weight: 700; color: var(--im-text); font-variant-numeric: tabular-nums;
  }
  .__ROOT_CLASS__ .im-level-ring.done .im-level-ring-num b { color: var(--im-accent); }
  .__ROOT_CLASS__ .im-level-ring-num span {
    font-size: 9.5px; color: var(--im-text-3); font-variant-numeric: tabular-nums;
  }
  .__ROOT_CLASS__ .im-level-ring-label { margin-top: 3px; font-size: 10.5px; color: var(--im-text-2); }
  /* 条形（互动参与） */
  .__ROOT_CLASS__ .im-level-row { margin-bottom: 9px; }
  .__ROOT_CLASS__ .im-level-row-head {
    display: flex; align-items: center; justify-content: space-between;
    margin-bottom: 4px; color: var(--im-text-2);
  }
  .__ROOT_CLASS__ .im-level-row.done .im-level-row-head { color: var(--im-accent); }
  .__ROOT_CLASS__ .im-level-num { font-variant-numeric: tabular-nums; color: var(--im-text-3); }
  .__ROOT_CLASS__ .im-level-row.done .im-level-num { color: var(--im-accent); }
  .__ROOT_CLASS__ .im-level-approx {
    font-style: normal; font-size: 10px; color: var(--im-text-3);
    border: 1px solid var(--im-border); border-radius: 4px; padding: 0 3px; margin-left: 4px;
    vertical-align: 1px; cursor: help;
  }
  .__ROOT_CLASS__ .im-level-bar {
    height: 5px; border-radius: 3px; background: var(--im-accent-soft); overflow: hidden;
  }
  .__ROOT_CLASS__ .im-level-bar > i {
    display: block; height: 100%; border-radius: 3px; background: var(--im-accent);
    transition: width 0.3s ease;
  }
  /* 合规：配额超标（坏）与否决项 */
  .__ROOT_CLASS__ .im-level-row.bad .im-level-row-head,
  .__ROOT_CLASS__ .im-level-row.bad .im-level-num { color: var(--im-danger); }
  .__ROOT_CLASS__ .im-level-row.bad .im-level-bar > i { background: var(--im-danger); }
  .__ROOT_CLASS__ .im-level-veto {
    display: flex; align-items: center; justify-content: space-between;
    background: var(--im-hover); border: 1px solid var(--im-border); border-radius: 8px;
    padding: 6px 10px; font-size: 12px; margin-top: 6px; color: var(--im-text-2);
  }
  .__ROOT_CLASS__ .im-level-veto b { font-variant-numeric: tabular-nums; color: var(--im-text); }
  .__ROOT_CLASS__ .im-level-veto.ok span { color: var(--im-accent); }
  .__ROOT_CLASS__ .im-level-veto.ok b { color: var(--im-accent); }
  .__ROOT_CLASS__ .im-level-veto.bad span,
  .__ROOT_CLASS__ .im-level-veto.bad b { color: var(--im-danger); }
  /* 说明与合规 */
  .__ROOT_CLASS__ .im-level-tip { color: var(--im-text-3); font-size: 11.5px; line-height: 1.5; margin-top: 2px; }
  .__ROOT_CLASS__ .im-level-note-box {
    background: var(--im-hover); border: 1px solid var(--im-border); border-radius: 8px;
    padding: 8px 10px;
  }
  .__ROOT_CLASS__ .im-level-note-box .im-level-tip { margin-top: 0; }
  .__ROOT_CLASS__ .im-level-max { color: var(--im-text-2); line-height: 1.6; padding: 6px 0 2px; }
  .__ROOT_CLASS__ .im-level-foot {
    margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--im-border);
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    font-size: 11px; color: var(--im-text-3);
  }
  .__ROOT_CLASS__ .im-level-foot a { color: var(--im-accent); text-decoration: none; white-space: nowrap; }
  .__ROOT_CLASS__ .im-level-foot a:hover { text-decoration: underline; }
`;
  var CSS_X_VIDEO = `html.im-theme .im-video {
position: relative; margin-top: 8px; border-radius: 10px; overflow: hidden;
min-height: 180px; max-height: 320px; background: #000; cursor: pointer; line-height: 0;
}
html.im-theme .im-msg-me .im-video { background: #000; }
html.im-theme .im-video img { width: 100% !important; max-height: 320px !important; object-fit: cover; display: block; }
html.im-theme .im-video-play {
position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
width: 44px; height: 44px; border-radius: 50%;
background: rgba(0, 0, 0, .55); color: #fff; backdrop-filter: blur(2px);
display: flex; align-items: center; justify-content: center; pointer-events: none;
}
html.im-theme .im-video-play svg { width: 20px; height: 20px; }
html.im-theme .im-video.is-playing {
aspect-ratio: 16 / 9;
width: 100%;
max-height: 360px;
min-height: 180px;
height: auto;
cursor: default;
overflow: hidden;
}
html.im-theme .im-video.is-playing .im-video-play { display: none !important; }
html.im-theme .im-video.is-playing video { cursor: pointer; }
html.im-theme .im-video.is-playing .xim-video-lifted,
html.im-theme .im-video.is-playing .xim-video-inline {
position: absolute !important;
inset: 0 !important;
width: 100% !important;
height: 100% !important;
max-height: none !important;
border-radius: 0;
}
html.im-theme .im-video.is-playing .xim-video-lifted:not([data-native-player="1"]) > div,
html.im-theme .im-video.is-playing .xim-video-lifted:not([data-native-player="1"]) video {
position: absolute !important;
inset: 0 !important;
width: 100% !important;
height: 100% !important;
max-height: none !important;
object-fit: contain;
}
html.im-theme .im-video.is-playing:has([data-native-player="1"]:fullscreen),
html.im-theme .im-video.is-playing .xim-video-lifted[data-native-player="1"] {
overflow: visible;
}
html.im-theme .im-video.is-playing .xim-video-lifted[data-native-player="1"]:fullscreen {
position: fixed !important;
inset: 0 !important;
width: 100vw !important;
height: 100vh !important;
max-width: none !important;
max-height: none !important;
z-index: 2147483647 !important;
}
html.im-theme .im-chat-actions [data-act="refresh"][hidden] { display: none !important; }
html.im-theme .im-video-fallback { width: 100%; height: 180px; background: #111; }

html.im-theme .im-msg-head { display: flex; align-items: baseline; gap: 8px; }
`;
  var CSS_COMMENT_THREAD = `
html.im-theme .im-comment-replies-link {
display:flex; align-items:center; gap:6px; padding:0; margin:9px 0 5px;
border:0; background:transparent; color:#465eff; font:inherit; font-size:14px; cursor:pointer;
}
html.im-theme .im-comment-replies-link svg,
html.im-theme .im-comment-thread-count svg {width:17px;height:17px;flex:none;}
html.im-theme .im-comment-replies-link:hover {text-decoration:underline;}
html.im-theme .im-comment-replies-link:focus-visible {outline:2px solid #465eff;outline-offset:4px;}
html.im-theme .im-detail-view.has-comment-thread {--comment-pane-w:43%;}
html.im-theme .has-comment-thread > .im-detail-body,
html.im-theme .has-comment-thread > .im-detail-head {margin-right:var(--comment-pane-w);}
html.im-theme .im-comment-thread {
position:absolute; top:0; right:0; bottom:0; width:var(--comment-pane-w);
box-sizing:border-box; border-left:1px solid var(--im-border,#dcdfe3);
background:var(--im-chat-bg,#f7f8fa); color:var(--im-text,#1f2329);
display:flex;flex-direction:column; z-index:32; min-width:0;
}
html.im-theme .im-comment-thread > header {
display:flex;align-items:center;justify-content:space-between;flex:none;
padding:18px 24px;font-size:20px;line-height:28px;
}
html.im-theme .im-comment-thread-close {
background:transparent;border:0;color:var(--im-text-2,#646a73);font-size:30px;
line-height:30px;width:32px;height:32px;cursor:pointer;border-radius:6px;
}
html.im-theme .im-comment-thread-close:hover {background:var(--im-hover,#eef0f3);}
html.im-theme .im-comment-thread-scroll {flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;}
html.im-theme .im-comment-thread-root {padding:14px 0 28px;border-bottom:1px solid var(--im-border,#dcdfe3);}
html.im-theme .im-comment-thread-count {display:flex;align-items:center;gap:6px;margin:12px 24px 0;color:#465eff;font-size:14px;}
html.im-theme .im-comment-thread-replies {padding:22px 0 6px;}
html.im-theme .im-comment-thread .im-msg {display:grid;grid-template-columns:40px minmax(0,1fr);padding:0 24px;margin:0 0 26px;gap:10px 12px;}
html.im-theme .im-comment-thread .im-msg-content {display:contents;}
html.im-theme .im-comment-thread .im-msg-bubble {grid-column:1/-1;grid-row:2;background:transparent!important;padding:8px 0!important;box-shadow:none;border:0;border-radius:0;max-width:100%;}
html.im-theme .im-comment-thread .im-msg-tools {display:none;}
html.im-theme .im-inline-reply {display:none;}
html.im-theme .im-comment-thread .im-inline-reply {display:block;grid-column:1/-1;grid-row:3;justify-self:start;border:0;background:transparent;padding:0;color:#465eff;font-family:inherit;font-size:14px;line-height:24px;cursor:pointer;}
html.im-theme .im-comment-thread .im-inline-reply:hover {text-decoration:underline;}
html.im-theme .im-comment-thread .im-inline-reply:focus-visible {outline:2px solid #465eff;outline-offset:3px;}
html.im-theme .im-comment-thread .im-msg-head {display:block;grid-column:2;grid-row:1;padding-bottom:20px;}
html.im-theme .im-comment-thread .im-msg-meta {display:block;grid-column:2;grid-row:1;align-self:end;font-size:12px;margin:0;}
html.im-theme .im-comment-thread .im-msg-avatar {grid-column:1;grid-row:1;width:40px;height:40px;flex:none;}
html.im-theme .im-comment-quote {border-left:3px solid #b9bec7;padding-left:8px;margin:0 0 10px;color:var(--im-text-2,#646a73);font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;}
html.im-theme .im-comment-thread-status {padding:6px 24px;font-size:12px;color:var(--im-text-3,#8f959e);}
html.im-theme .im-comment-thread-more {display:block;margin:12px auto 28px;padding:7px 14px;background:transparent;border:1px solid var(--im-border,#dcdfe3);border-radius:6px;color:#465eff;cursor:pointer;}
html.im-theme .im-comment-thread-more:disabled {opacity:.55;cursor:wait;}
@media(max-width:1200px){html.im-theme .im-detail-view.has-comment-thread {--comment-pane-w:52%;}}
@media(max-width:900px){html.im-theme .im-detail-view.has-comment-thread {--comment-pane-w:100%;}html.im-theme .has-comment-thread>.im-detail-body,html.im-theme .has-comment-thread>.im-detail-head {margin-right:0;}}
`;
  var THEME_CSS_MAP = Object.freeze({
    dingtalk: CSS_DD,
    feishu: CSS_FS,
    wecom: CSS_WECOM
  });
  var DEFAULT_LAYOUTS = Object.freeze({
    dingtalk: { railWidth: 56, nav2Width: 0, stripWidth: 0, listWidth: 320, titlebarHeight: 40 },
    feishu: { railWidth: 230, nav2Width: 0, stripWidth: 48, listWidth: 360, titlebarHeight: 0 },
    wecom: { railWidth: 162, nav2Width: 0, stripWidth: 0, listWidth: 320, titlebarHeight: 0 }
  });
  function interpolateThemeCss(css, layout = {}, tokens = {}) {
    const rootClass = tokens.rootClass || "im-theme";
    const darkClass = tokens.darkClass || "im-dark";
    const lockClass = tokens.lockClass || "im-skin-lock";
    return String(css || "").replace(/__ROOT_CLASS__/g, rootClass).replace(/__DARK_CLASS__/g, darkClass).replace(/__LOCK_CLASS__/g, lockClass).replace(/__RAIL_WIDTH__/g, String(layout.railWidth ?? 56)).replace(/__NAV2_WIDTH__/g, String(layout.nav2Width ?? 0)).replace(/__STRIP_WIDTH__/g, String(layout.stripWidth ?? 0)).replace(/__LIST_WIDTH__/g, String(layout.listWidth ?? 320)).replace(/__TITLEBAR_HEIGHT__/g, String(layout.titlebarHeight ?? 0));
  }
  function buildThemeCss(themeOrId, tokens = {}) {
    const id = typeof themeOrId === "string" ? themeOrId : themeOrId?.id || "dingtalk";
    const layout = typeof themeOrId === "object" && themeOrId?.layout || DEFAULT_LAYOUTS[id] || DEFAULT_LAYOUTS.dingtalk;
    const skinCss = THEME_CSS_MAP[id] || CSS_DD;
    const coreAndSkin = interpolateThemeCss(skinCss + "\n" + CSS_CORE_EXTRA, layout, tokens);
    return [coreAndSkin, CSS_X_VIDEO, CSS_COMMENT_THREAD, CSS_SEARCH, CSS_CONVERSATION].join("\n");
  }

  // src/themes/shared/renderer.js
  function svgFaviconHref(theme) {
    const accent = theme?.accent || "#1A87FF";
    const letter = theme?.letter || "钉";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${accent}"/><text x="32" y="42" text-anchor="middle" font-size="28" fill="#fff" font-family="sans-serif">${letter}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  function resolveDarkEffective(win, colorTheme) {
    if (colorTheme === "dark") return true;
    if (colorTheme === "light") return false;
    try {
      return Boolean(win?.matchMedia?.("(prefers-color-scheme: dark)").matches);
    } catch {
      return false;
    }
  }
  function createThemeAdapter(definition) {
    const iconMap = {};
    const navItems = [...definition.nav?.real || [], ...definition.nav?.deco || []];
    for (const item of navItems) {
      if (item?.icon) {
        iconMap[item.icon] = getThemeIcon(definition.id, item.icon);
      }
    }
    for (const key of ["msg", "search", "sun", "moon", "swap", "more", "check", "refresh", "heart", "bookmark", "reply", "back", "video"]) {
      if (!iconMap[key]) iconMap[key] = getThemeIcon(definition.id, key);
    }
    function getCss(tokens = {}) {
      return buildThemeCss(definition, tokens);
    }
    function getFaviconHref() {
      return svgFaviconHref(definition);
    }
    function mount({
      doc = typeof document !== "undefined" ? document : null,
      root = null,
      ownership = null,
      sessionScope = null,
      model = {},
      themes = [],
      onIntent = () => {
      },
      onBorrowPlayer = null,
      onBorrowEditor = null
    } = {}) {
      if (!doc) {
        throw new Error(`ThemeAdapter "${definition.id}" requires a Document instance`);
      }
      const win = doc.defaultView || (typeof window !== "undefined" ? window : globalThis);
      const hostRoot = root || doc.body || doc.documentElement;
      let currentModel = model;
      let skinMenuOpen = false;
      let currentBorrowPlayer = null;
      let currentBorrowEditor = null;
      const styleEl = doc.createElement("style");
      styleEl.id = "dingbili-im-theme";
      styleEl.dataset.themeId = definition.id;
      styleEl.textContent = getCss({
        rootClass: "im-theme",
        darkClass: "im-dark",
        lockClass: "im-skin-lock"
      }) + (currentModel?.hostCss ? `
${currentModel.hostCss}` : "");
      (doc.head || doc.documentElement).appendChild(styleEl);
      sessionScope?.trackNode?.(styleEl);
      const container = doc.createElement("div");
      container.className = "dingbili-theme-shell";
      container.dataset.themeId = definition.id;
      hostRoot.appendChild(container);
      sessionScope?.trackNode?.(container);
      function applyDocumentTokens(m) {
        const dark = resolveDarkEffective(win, m?.preferences?.colorTheme || "auto");
        if (ownership) {
          ownership.addRootClass("im-theme");
          ownership.addRootClass("im-skin-lock");
          ownership.toggleRootClass("im-dark", dark);
          ownership.toggleRootClass("im-hide-media", Boolean(m?.preferences?.hideMedia));
          if (m && "viewportTopicOpen" in m) {
            ownership.toggleRootClass("im-topic-open", Boolean(m.viewportTopicOpen));
          }
          ownership.setRootAttr("data-xim-skin", definition.id);
          ownership.setRootAttr("data-xim-dark", dark ? "1" : "0");
          ownership.setRootAttr("data-xim-mask", m?.preferences?.maskAvatar ? "1" : "0");
          ownership.setRootColorScheme(dark ? "dark" : "light");
          ownership.setRootStyleProp("--im-nav", `${definition.layout.railWidth}px`);
          ownership.setRootStyleProp("--im-list", `${definition.layout.listWidth}px`);
          ownership.setRootStyleProp("--im-header-h", `${definition.layout.titlebarHeight}px`);
          ownership.setRootStyleProp("--im-strip", `${definition.layout.stripWidth || 0}px`);
          ownership.setRootStyleProp("--im-nav2w", "0px");
          ownership.applyFavicon(getFaviconHref(), { injectedId: "dingbili-favicon" });
          const conv = (m?.conversations || []).find((c) => c.id === m?.activeConversationId);
          const heading = m?.localChat?.title || conv?.name || m?.detail?.pin?.text || definition.orgName;
          ownership.setTitle(`${heading} - ${definition.label}`);
        }
      }
      function renderIcon(key) {
        return iconMap[key] || getThemeIcon(definition.id, key);
      }
      function render(m) {
        currentModel = m || {};
        applyDocumentTokens(currentModel);
        if (currentBorrowPlayer) {
          currentBorrowPlayer.release?.();
          currentBorrowPlayer = null;
        }
        if (currentBorrowEditor) {
          currentBorrowEditor.release?.();
          currentBorrowEditor = null;
        }
        const layout = definition.layout;
        const dark = resolveDarkEffective(win, currentModel?.preferences?.colorTheme || "auto");
        const convs = currentModel.conversations || [];
        const activeId = currentModel.activeConversationId || convs[0]?.id || "home";
        const activeConv = convs.find((c) => c.id === activeId) || convs[0] || { id: activeId, name: definition.orgName };
        const caps = currentModel.capabilities || {};
        const account = currentModel.account || {};
        const items = currentModel.items || [];
        const detail = currentModel.detail || null;
        const localChat = currentModel.localChat || null;
        const searchState = currentModel.search || null;
        const skinMenuHtml = skinMenuOpen ? `<div class="xim-skin-menu" role="menu">
            ${(themes.length ? themes : [{ id: definition.id, label: definition.label }]).map(
          (t) => `<button type="button" class="xim-skin-item${t.id === definition.id ? " active" : ""}" data-skin="${escapeHtml(t.id)}"><span>${escapeHtml(t.label)}</span></button>`
        ).join("")}
            <div class="xim-skin-sep"></div>
            <button type="button" class="xim-skin-item" data-mode="native"><span>原版页面</span></button>
          </div>` : "";
        const titlebarHtml = layout.titlebarHeight > 0 ? `<header class="im-titlebar" data-theme="${escapeHtml(definition.id)}">
              <div class="im-titlebar-left">
                <button type="button" class="me-chip" data-action="open-account" title="${escapeHtml(account.name || "账号")}">
                  <span>${escapeHtml((account.name || definition.letter).slice(0, 1))}</span>
                </button>
                <span class="im-titlebar-org">${escapeHtml(currentModel?.preferences?.orgName || definition.orgName)}</span>
              </div>
              <div class="im-titlebar-right">
                <button type="button" class="im-titlebar-btn im-dark-toggle" data-action="toggle-color">${dark ? "浅色" : "深色"}</button>
                <button type="button" class="im-titlebar-btn xim-skin-btn" data-action="toggle-skin-menu">切换外观</button>
                <button type="button" class="im-titlebar-btn" data-mode="native">原版</button>
              </div>
            </header>` : "";
        const realNav = (definition.nav?.real || []).map(
          (it) => `<button type="button" class="im-rail-item${it.key === "explore" ? " active" : ""}" data-key="${escapeHtml(it.key)}" data-route-target="${escapeHtml(it.routeTarget || "")}">${renderIcon(it.icon)}<span>${escapeHtml(it.label)}</span></button>`
        ).join("");
        const decoNav = (definition.nav?.deco || []).map((it) => {
          const isDeco = !it.routeTarget;
          const attrs = isDeco ? ' data-decorative="1" title="仅外观装饰，未接入真实企业 IM 服务"' : "";
          return `<button type="button" class="im-rail-item" data-key="${escapeHtml(it.key)}" data-route-target="${escapeHtml(it.routeTarget || "")}"${attrs}>${renderIcon(it.icon)}<span>${escapeHtml(it.label)}</span></button>`;
        }).join("");
        const bottomActionsHtml = layout.actions === "rail-bottom" ? `<div class="im-rail-bottom">
              <button type="button" class="im-rail-item im-dark-toggle" data-action="toggle-color">${renderIcon(dark ? "sun" : "moon")}<span>${dark ? "浅色" : "深色"}</span></button>
              <button type="button" class="im-rail-item xim-skin-btn" data-action="toggle-skin-menu">${renderIcon("swap")}<span>切换外观</span></button>
              <button type="button" class="im-rail-item" data-mode="native"><span>原版</span></button>
            </div>` : "";
        const railHtml = `<nav class="im-rail${layout.compact ? " im-rail-compact" : ""}" aria-label="IM 导航">
        <div class="im-rail-head">
          <button type="button" class="im-rail-me" data-action="open-account">${escapeHtml(account.name || "我")}</button>
        </div>
        ${layout.compact ? "" : `<button type="button" class="im-search-launcher" data-open-search="1">${renderIcon("search")}<span>搜索</span></button>`}
        <div class="im-rail-items">${realNav}${decoNav}</div>
        ${bottomActionsHtml}
      </nav>`;
        const stripHtml = layout.stripWidth > 0 ? `<nav class="im-strip" aria-label="快捷"></nav>` : "";
        const listHtml = `<aside class="im-list-panel">
        <header class="im-list-head">
          <strong>${escapeHtml(definition.label)} · 会话</strong>
        </header>
        <div class="im-list-body">
          ${convs.map(
          (c) => `<button type="button" class="im-conv${c.id === activeId ? " active" : ""}"${c.id === activeId ? ' aria-current="true"' : ""} data-id="${escapeHtml(c.id)}" data-route-target="${escapeHtml(c.routeTarget || c.path || "")}">
                <span class="im-conv-title">${escapeHtml(c.name || c.id)}</span>
                <span class="im-conv-preview">${escapeHtml(c.preview || "")}</span>
                <span class="im-conv-time">${escapeHtml(c.time || "")}</span>
              </button>`
        ).join("")}
        </div>
      </aside>`;
        const fallbackBannerHtml = currentModel.fallbackNotice ? `<div class="im-fallback-banner" role="status">
            <span>${escapeHtml(currentModel.fallbackNotice)}</span>
            <button type="button" data-action="native-fallback">切到原版页面</button>
          </div>` : "";
        let bodyHtml = "";
        if (localChat) {
          const msgs = (localChat.messages || []).map(
            (msg) => `<div class="im-colleague-message${msg.me ? " me" : ""}">
              <div class="im-colleague-author">${escapeHtml(msg.author || "同事")} <time>${escapeHtml(msg.time || "")}</time></div>
              <div class="im-colleague-bubble">${escapeHtml(msg.text || "")}</div>
            </div>`
          ).join("");
          bodyHtml = `<section class="im-colleague-view" data-id="${escapeHtml(localChat.id)}">
          <header>
            <strong>${escapeHtml(localChat.title || localChat.id)}</strong>
            <button type="button" class="im-colleague-close" data-action="close-local">关闭</button>
          </header>
          <div class="im-colleague-history">${msgs || '<div class="im-chat-empty">暂无本地消息</div>'}</div>
          <form class="im-colleague-compose">
            <textarea class="im-local-input" placeholder="发送本地模拟消息（仅本地保存）"></textarea>
            <button type="submit">发送</button>
          </form>
        </section>`;
        } else if (searchState) {
          const rows = (searchState.results || items).map(
            (it) => `<div class="im-msg" data-item-id="${escapeHtml(it.id)}">
              <a class="im-item-open" href="${escapeHtml(it.targetUrl || "#")}" data-item-id="${escapeHtml(it.id)}" data-target-url="${escapeHtml(it.targetUrl || "")}">${escapeHtml(it.title || it.text || it.id)}</a>
              <span class="im-msg-author">${escapeHtml(it.author || "")}</span>
            </div>`
          ).join("");
          bodyHtml = `<section class="im-search-view is-open">
          <div class="im-search-bar">
            <input type="search" class="im-search-input" value="${escapeHtml(searchState.keyword || "")}" placeholder="搜索内容" />
            <button type="button" data-action="search-submit">搜索</button>
            <button type="button" data-page="next" ${caps.search ? "" : "disabled"}>下一页</button>
          </div>
          <div class="im-search-results">${rows || '<div class="im-chat-empty">暂无搜索结果</div>'}</div>
        </section>`;
        } else if (detail && detail.pin) {
          const pin = detail.pin;
          const replies = (detail.replies || []).map(
            (rep) => `<div class="im-comment-row" data-comment-id="${escapeHtml(rep.id)}">
              <div class="im-comment-meta">${escapeHtml(rep.author || "用户")} · ${escapeHtml(rep.time || "")}</div>
              <div class="im-comment-text">${escapeHtml(rep.text || "")}</div>
              ${caps.commentEditorBorrow ? `<button type="button" class="im-inline-reply" data-reply-id="${escapeHtml(rep.id)}" data-reply-author="${escapeHtml(rep.author || "")}">回复</button>` : `<button type="button" class="im-inline-reply is-disabled" data-action="native-fallback">原版回复</button>`}
            </div>`
          ).join("");
          bodyHtml = `<section class="im-detail-view is-open">
          <div class="im-thread-pin" data-item-id="${escapeHtml(pin.id)}">
            <h2 class="im-detail-title">${escapeHtml(pin.title || pin.text || pin.id)}</h2>
            <div class="im-detail-sub">${escapeHtml(pin.author || "")}</div>
            <div class="im-video-slot"></div>
            <div class="im-thread-pin-actions">
              <button type="button" data-action="like-item" data-item-id="${escapeHtml(pin.id)}" ${caps.like ? "" : 'data-capability-missing="like"'}>点赞</button>
              <button type="button" data-action="bookmark-item" data-item-id="${escapeHtml(pin.id)}" ${caps.bookmark ? "" : 'data-capability-missing="bookmark"'}>收藏</button>
              <button type="button" data-action="native-fallback">原版详情</button>
            </div>
          </div>
          <div class="im-detail-comments">${replies || '<div class="im-chat-empty">暂无评论</div>'}</div>
          <div class="im-editor-slot"></div>
        </section>`;
        } else {
          const feedHtml = items.length ? items.map(
            (it) => `<article class="im-msg" data-item-id="${escapeHtml(it.id)}">
                  <div class="im-msg-head">
                    <span class="im-msg-author">${escapeHtml(it.author || "")}</span>
                    <span class="im-msg-time">${escapeHtml(it.time || "")}</span>
                  </div>
                  <div class="im-msg-bubble">
                    <a class="im-item-open" href="${escapeHtml(it.targetUrl || "#")}" data-item-id="${escapeHtml(it.id)}" data-target-url="${escapeHtml(it.targetUrl || "")}">${escapeHtml(it.title || it.text || it.id)}</a>
                  </div>
                  <div class="im-msg-tools">
                    <button type="button" data-action="like-item" data-item-id="${escapeHtml(it.id)}">赞</button>
                    <button type="button" data-action="bookmark-item" data-item-id="${escapeHtml(it.id)}">收藏</button>
                  </div>
                </article>`
          ).join("") : `<div class="im-chat-empty"><p>${escapeHtml(currentModel.snapshotStatus === "loading" ? "正在同步内容…" : "暂无内容")}</p><button type="button" data-action="native-fallback">切回原版页面</button></div>`;
          bodyHtml = `<div class="im-feed-col">${feedHtml}</div>`;
        }
        const mainHtml = `<main class="im-chat-panel" data-site="${escapeHtml(currentModel.siteId || "")}" data-theme="${escapeHtml(definition.id)}">
        <header class="im-chat-head">
          <div class="im-chat-head-main">
            <button type="button" class="im-icon-btn im-narrow-back-btn" data-action="narrow-back" aria-label="返回会话列表" title="返回会话列表">${renderIcon("back")}</button>
            <div class="im-chat-title">${escapeHtml(activeConv?.name || definition.orgName)}</div>
          </div>
          <div class="im-chat-actions">
            ${caps.feed ? '<button type="button" class="im-refresh-btn" data-action="refresh">刷新</button>' : ""}
            ${caps.search ? '<button type="button" class="im-search-btn" data-open-search="1">搜索</button>' : ""}
            <button type="button" class="im-native-btn" data-action="native-fallback">原版页</button>
          </div>
        </header>
        ${fallbackBannerHtml}
        <div class="im-chat-body">${bodyHtml}</div>
      </main>`;
        container.innerHTML = `${titlebarHtml}${railHtml}${stripHtml}${listHtml}${mainHtml}${skinMenuHtml}`;
        if (detail?.pin) {
          const videoSlot = container.querySelector(".im-video-slot");
          if (videoSlot && caps.playerBorrow && typeof onBorrowPlayer === "function") {
            currentBorrowPlayer = onBorrowPlayer(videoSlot);
          }
          const editorSlot = container.querySelector(".im-editor-slot");
          if (editorSlot && caps.commentEditorBorrow && typeof onBorrowEditor === "function") {
            currentBorrowEditor = onBorrowEditor(editorSlot);
          }
        }
      }
      function handleClick(e) {
        const target = e.target;
        if (!target || !container.contains(target)) return;
        const skinToggle = target.closest('[data-action="toggle-skin-menu"], .xim-skin-btn');
        if (skinToggle) {
          e.preventDefault();
          skinMenuOpen = !skinMenuOpen;
          render(currentModel);
          return;
        }
        const skinChoice = target.closest(".xim-skin-menu [data-skin]");
        if (skinChoice) {
          e.preventDefault();
          skinMenuOpen = false;
          onIntent({ type: "switchTheme", themeId: skinChoice.dataset.skin });
          return;
        }
        const nativeTrigger = target.closest('[data-mode="native"], [data-action="native-fallback"]');
        if (nativeTrigger) {
          e.preventDefault();
          skinMenuOpen = false;
          onIntent({ type: "enterNativeMode" });
          return;
        }
        const colorBtn = target.closest('[data-action="toggle-color"]');
        if (colorBtn) {
          e.preventDefault();
          onIntent({ type: "switchColorTheme" });
          return;
        }
        const accountBtn = target.closest('[data-action="open-account"]');
        if (accountBtn) {
          e.preventDefault();
          onIntent({ type: "openAccount" });
          return;
        }
        const closeLocal = target.closest('[data-action="close-local"]');
        if (closeLocal) {
          e.preventDefault();
          onIntent({ type: "closeLocalConversation" });
          return;
        }
        const narrowBack = target.closest('[data-action="narrow-back"]');
        if (narrowBack) {
          e.preventDefault();
          onIntent({ type: "narrowBack" });
          return;
        }
        const convBtn = target.closest(".im-conv");
        if (convBtn) {
          e.preventDefault();
          onIntent({
            type: "selectConversation",
            id: convBtn.dataset.id,
            routeTarget: convBtn.dataset.routeTarget || ""
          });
          return;
        }
        const navBtn = target.closest(".im-rail-item[data-key]");
        if (navBtn) {
          if (navBtn.dataset.routeTarget) {
            e.preventDefault();
            onIntent({
              type: "selectConversation",
              id: navBtn.dataset.key,
              routeTarget: navBtn.dataset.routeTarget
            });
            return;
          }
          if (navBtn.dataset.decorative === "1") {
            e.preventDefault();
            onIntent({
              type: "decorativeControl",
              key: navBtn.dataset.key,
              label: navBtn.textContent?.trim() || navBtn.dataset.key
            });
            return;
          }
        }
        const openItemLink = target.closest(".im-item-open");
        if (openItemLink) {
          e.preventDefault();
          onIntent({
            type: "openItem",
            id: openItemLink.dataset.itemId,
            targetUrl: openItemLink.dataset.targetUrl || ""
          });
          return;
        }
        const refreshBtn = target.closest('[data-action="refresh"]');
        if (refreshBtn) {
          e.preventDefault();
          onIntent({ type: "refresh" });
          return;
        }
        const likeBtn = target.closest('[data-action="like-item"]');
        if (likeBtn) {
          e.preventDefault();
          onIntent({ type: "like", id: likeBtn.dataset.itemId });
          return;
        }
        const bmBtn = target.closest('[data-action="bookmark-item"]');
        if (bmBtn) {
          e.preventDefault();
          onIntent({ type: "bookmark", id: bmBtn.dataset.itemId });
          return;
        }
        const replyBtn = target.closest("[data-reply-id]");
        if (replyBtn) {
          e.preventDefault();
          onIntent({
            type: "reply",
            commentId: replyBtn.dataset.replyId,
            author: replyBtn.dataset.replyAuthor || ""
          });
          return;
        }
        const nextPageBtn = target.closest('[data-page="next"]');
        if (nextPageBtn) {
          e.preventDefault();
          onIntent({ type: "searchPage", direction: "next" });
          return;
        }
        const searchSubmit = target.closest('[data-action="search-submit"]');
        if (searchSubmit) {
          e.preventDefault();
          const input = container.querySelector(".im-search-input");
          onIntent({ type: "search", keyword: input ? input.value : "" });
          return;
        }
      }
      function handleSubmit(e) {
        const form = e.target?.closest?.(".im-colleague-compose");
        if (!form || !container.contains(form)) return;
        e.preventDefault();
        const ta = form.querySelector(".im-local-input");
        const val = ta ? ta.value : "";
        if (ta) ta.value = "";
        onIntent({
          type: "sendLocalMessage",
          id: currentModel?.localChat?.id || "fake:0",
          text: val
        });
      }
      if (sessionScope) {
        sessionScope.addListener(container, "click", handleClick);
        sessionScope.addListener(container, "submit", handleSubmit);
      } else {
        container.addEventListener("click", handleClick);
        container.addEventListener("submit", handleSubmit);
      }
      render(currentModel);
      return {
        id: definition.id,
        getElement: () => container,
        update: (nextModel) => render(nextModel),
        destroy: () => {
          if (currentBorrowPlayer) {
            currentBorrowPlayer.release?.();
            currentBorrowPlayer = null;
          }
          if (currentBorrowEditor) {
            currentBorrowEditor.release?.();
            currentBorrowEditor = null;
          }
          if (!sessionScope) {
            container.removeEventListener("click", handleClick);
            container.removeEventListener("submit", handleSubmit);
          }
          if (container.isConnected) container.remove();
          if (styleEl.isConnected) styleEl.remove();
        }
      };
    }
    return Object.freeze({
      id: definition.id,
      label: definition.label,
      orgName: definition.orgName,
      letter: definition.letter,
      accent: definition.accent,
      layout: Object.freeze({ ...definition.layout }),
      nav: definition.nav,
      colors: definition.colors,
      icons: Object.freeze(iconMap),
      getCss,
      getFaviconHref,
      mount
    });
  }

  // src/themes/dingtalk.js
  var DINGTALK_THEME_DEF = {
    id: "dingtalk",
    label: "钉钉",
    orgName: "工作台",
    letter: "钉",
    accent: "#1A87FF",
    layout: {
      railWidth: 56,
      nav2Width: 0,
      stripWidth: 0,
      listWidth: 320,
      titlebarHeight: 40,
      railMin: 64,
      railMax: 200,
      listMin: 220,
      listMax: 460,
      chatHeadHeight: 56,
      composerHeight: 64,
      compact: true,
      actions: "titlebar"
    },
    nav: {
      real: [{ key: "explore", label: "消息", icon: "msg", routeTarget: "home" }],
      strip: [],
      deco: [
        { key: "doc", label: "文档", icon: "doc" },
        { key: "aitable", label: "AI表格", icon: "grid" },
        { key: "aimic", label: "AI听记", icon: "mic" },
        { key: "work", label: "工作台", icon: "work", routeTarget: "home" },
        { key: "book", label: "通讯录", icon: "book" },
        { key: "meet", label: "会议", icon: "meet" },
        { key: "cal", label: "日历", icon: "cal" },
        { key: "todo", label: "待办", icon: "todo" }
      ]
    },
    colors: {
      light: {
        accent: "#1A87FF",
        accentSoft: "#E8F3FF",
        railBg: "linear-gradient(180deg,#D5E0F8 0%,#DCE4F9 100%)",
        titlebarBg: "linear-gradient(90deg,#D5E0F8 0%,#DCE4F9 100%)",
        page: "#F5F7FB",
        card: "#FFFFFF",
        listBg: "#F5F7FB",
        chatBg: "#F5F7FB",
        line: "#E6E8EB",
        text: "#1A1D24",
        text2: "#4A4F5C",
        text3: "#8A8F99",
        hover: "#ECF0F7",
        active: "#E4EAF5",
        bubbleOther: "#FFFFFF",
        bubbleMe: "#D4E5FF",
        danger: "#FF4D4F",
        chipBg: "#E7EAF1"
      },
      dark: {
        accent: "#4AA0FF",
        accentSoft: "#1B2A4A",
        railBg: "#1C2433",
        titlebarBg: "#1C2433",
        page: "#12161D",
        card: "#1C2433",
        listBg: "#161C27",
        chatBg: "#12161D",
        line: "#2A3344",
        text: "#E8EDF5",
        text2: "#A8B3C4",
        text3: "#8B97A8",
        hover: "#222B3A",
        active: "#1E334F",
        bubbleOther: "#1C2433",
        bubbleMe: "#1A3A66",
        danger: "#FF4D4F",
        chipBg: "#2A3344"
      }
    }
  };
  var dingtalkTheme = createThemeAdapter(DINGTALK_THEME_DEF);

  // src/themes/feishu.js
  var FEISHU_THEME_DEF = {
    id: "feishu",
    label: "飞书",
    orgName: "工作台",
    letter: "飞",
    accent: "#3370FF",
    layout: {
      railWidth: 230,
      nav2Width: 0,
      stripWidth: 48,
      listWidth: 360,
      titlebarHeight: 0,
      railMin: 180,
      railMax: 480,
      listMin: 280,
      listMax: 640,
      chatHeadHeight: 94,
      composerHeight: 108,
      compact: false,
      actions: "rail-bottom"
    },
    nav: {
      real: [{ key: "explore", label: "消息", icon: "msg", routeTarget: "home" }],
      strip: [],
      deco: [
        { key: "calendar", label: "日历", icon: "cal" },
        { key: "worktable", label: "工作台", icon: "work", routeTarget: "home" },
        { key: "cloud", label: "云文档", icon: "doc" },
        { key: "wiki", label: "知识库", icon: "wiki" },
        { key: "task", label: "任务", icon: "todo" },
        { key: "contacts", label: "联系人", icon: "user" },
        { key: "project", label: "项目", icon: "grid" }
      ]
    },
    colors: {
      light: {
        accent: "#3370FF",
        accentSoft: "#E8F0FF",
        railBg: "#D2E0F1",
        titlebarBg: "#D2E0F1",
        page: "#FFFFFF",
        card: "#FFFFFF",
        listBg: "#FFFFFF",
        chatBg: "#FFFFFF",
        line: "#E8E9EB",
        text: "#1F2329",
        text2: "#646A73",
        text3: "#8F959E",
        hover: "#F5F6F7",
        active: "#E4EDFB",
        bubbleOther: "#EEEFEE",
        bubbleMe: "#E8F0FF",
        danger: "#F54840",
        chipBg: "#F0F2F5"
      },
      dark: {
        accent: "#4C83FF",
        accentSoft: "#1B2A4A",
        railBg: "#1F2329",
        titlebarBg: "#1F2329",
        page: "#17181A",
        card: "#2B2F36",
        listBg: "#1B1F26",
        chatBg: "#17181A",
        line: "#3A3F47",
        text: "#E8EAED",
        text2: "#C0C4CC",
        text3: "#8B919A",
        hover: "#2B2F36",
        active: "#223A63",
        bubbleOther: "#2B2F36",
        bubbleMe: "#1B2A4A",
        danger: "#F54840",
        chipBg: "#2A3140"
      }
    }
  };
  var feishuTheme = createThemeAdapter(FEISHU_THEME_DEF);

  // src/themes/wecom.js
  var WECOM_THEME_DEF = {
    id: "wecom",
    label: "企业微信",
    orgName: "企业微信",
    letter: "企",
    accent: "#4389F5",
    groups: true,
    layout: {
      railWidth: 162,
      nav2Width: 0,
      stripWidth: 0,
      listWidth: 320,
      titlebarHeight: 0,
      railMin: 100,
      railMax: 260,
      listMin: 240,
      listMax: 480,
      chatHeadHeight: 80,
      composerHeight: 72,
      compact: false,
      actions: "rail-bottom",
      groups: true
    },
    nav: {
      real: [{ key: "explore", label: "消息", icon: "msg", routeTarget: "home" }],
      strip: [],
      deco: [
        { key: "smartdoc", label: "智能文档", icon: "file", dot: true },
        { key: "summary", label: "智能总结", icon: "spark" },
        { key: "work", label: "工作台", icon: "work", routeTarget: "home" },
        { key: "book", label: "通讯录", icon: "book" },
        { key: "disk", label: "微盘", icon: "disk" },
        { key: "advanced", label: "高级功能", icon: "apps" }
      ]
    },
    colors: {
      light: {
        accent: "#4389F5",
        accentSoft: "#DCEBFF",
        railBg: "#D6E4F4",
        titlebarBg: "#D6E4F4",
        page: "#F5F7FA",
        card: "#FFFFFF",
        listBg: "#FFFFFF",
        chatBg: "#F5F7FA",
        line: "#D9E0E9",
        text: "#172033",
        text2: "#526175",
        text3: "#8B98AA",
        hover: "#E7EEF8",
        active: "#CFE4FF",
        bubbleOther: "#E4E7EC",
        bubbleMe: "#BDE4FF",
        danger: "#FA5151",
        chipBg: "#E7EEF8"
      },
      dark: {
        accent: "#338CFF",
        accentSoft: "#1A2F4A",
        railBg: "#111111",
        titlebarBg: "#111111",
        page: "#111111",
        card: "#1C1C1C",
        listBg: "#1C1C1C",
        chatBg: "#111111",
        line: "#2C2C2C",
        text: "#EAEAEA",
        text2: "#B0B0B0",
        text3: "#8A8A8A",
        hover: "#222222",
        active: "#1A2F4A",
        bubbleOther: "#2A2A2A",
        bubbleMe: "#163A5C",
        danger: "#FA5151",
        chipBg: "#2C2C2C"
      }
    }
  };
  var wecomTheme = createThemeAdapter(WECOM_THEME_DEF);

  // src/themes/index.js
  var DEFAULT_THEME_ID = "dingtalk";
  var THEME_ORDER = Object.freeze(["dingtalk", "feishu", "wecom"]);
  var THEME_DEFINITIONS = Object.freeze({
    dingtalk: DINGTALK_THEME_DEF,
    feishu: FEISHU_THEME_DEF,
    wecom: WECOM_THEME_DEF
  });
  var THEMES = Object.freeze({
    dingtalk: dingtalkTheme,
    feishu: feishuTheme,
    wecom: wecomTheme
  });
  function registerDefaultThemes(registry) {
    for (const id of THEME_ORDER) {
      registry.registerTheme(THEMES[id]);
    }
    return registry;
  }

  // src/baseline/config.js
  var ROOT_CLASS = "im-theme";
  var DARK_CLASS = "im-dark";
  var LOCK_CLASS = "im-skin-lock";
  var STYLE_ID = "bilishu-im-theme";
  var FAVICON_ID = "bilishu-favicon";
  var SKIN_KEY = LEGACY_KEYS.skin;
  var VIEW_KEY = LEGACY_KEYS.viewMode;
  var COLOR_THEME_KEY = LEGACY_KEYS.colorTheme;
  var MASK_AVATAR_KEY = LEGACY_KEYS.maskAvatar;
  var MASK_TITLE_KEY = LEGACY_KEYS.maskTitle;
  var CHAT_KEY = LEGACY_KEYS.chatId;
  var ORG_NAME_KEY = LEGACY_KEYS.orgName;
  var HIDE_MEDIA_KEY = LEGACY_KEYS.hideMedia;
  var SKIN_ORDER = [...THEME_ORDER];
  function materializeNavItems(items) {
    return (items || []).map((item) => {
      const out = { key: item.key, label: item.label, icon: item.icon };
      if (item.dot) out.dot = true;
      if (item.routeTarget === "home") out.path = "https://www.bilibili.com/";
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
      colors: def.colors
    };
  }
  var XHS_SKINS = Object.fromEntries(
    THEME_ORDER.map((id) => [id, materializeSkin(THEME_DEFINITIONS[id])])
  );
  var SKINS = XHS_SKINS;
  var DEFAULT_SKIN_ID2 = DEFAULT_SKIN_ID;

  // src/sites/bilibili/urls.js
  var BILIBILI_WWW_ORIGIN = "https://www.bilibili.com";
  var BILIBILI_SEARCH_ORIGIN = "https://search.bilibili.com";
  var VIDEO_PATH_RE = /^\/video\/(BV[0-9A-Za-z]{10}|av\d+)(?:\/|$)/;
  var SEASON_PATH_RE = /^\/bangumi\/(?:play\/(ss\d+|ep\d+)|media\/(md\d+))(?:\/|$)/;
  var VALID_HOSTNAME_RE = /^[a-z0-9.-]+$/i;
  function resolveChannelUrl(channelOrPath) {
    if (!channelOrPath) return "";
    const raw = typeof channelOrPath === "string" ? channelOrPath : channelOrPath.pathname || channelOrPath.path || "";
    if (!raw) return "";
    try {
      const u = new URL(String(raw), `${BILIBILI_WWW_ORIGIN}/`);
      if (u.protocol !== "https:" || u.hostname !== "www.bilibili.com") return "";
      return u.href;
    } catch {
      return "";
    }
  }
  function parseVideoTarget(rawHref, base = `${BILIBILI_WWW_ORIGIN}/`) {
    if (!rawHref || typeof rawHref !== "string") return null;
    try {
      const u = new URL(rawHref.trim(), base);
      if (u.protocol !== "https:" || u.hostname !== "www.bilibili.com") return null;
      const match = u.pathname.match(VIDEO_PATH_RE);
      if (!match) return null;
      return Object.freeze({
        contentId: match[1],
        targetUrl: u.href,
        pathname: u.pathname,
        part: u.searchParams.get("p") || "",
        startTime: u.searchParams.get("t") || "",
        hash: u.hash || ""
      });
    } catch {
      return null;
    }
  }
  function parseSeasonTarget(rawHref, base = `${BILIBILI_WWW_ORIGIN}/`) {
    if (!rawHref || typeof rawHref !== "string") return null;
    try {
      const u = new URL(rawHref.trim(), base);
      if (u.protocol !== "https:" || u.hostname !== "www.bilibili.com") return null;
      const match = u.pathname.match(SEASON_PATH_RE);
      const contentId = match ? match.slice(1).find(Boolean) || "" : "";
      if (!contentId) return null;
      return Object.freeze({
        contentId,
        targetUrl: u.href,
        pathname: u.pathname,
        hash: u.hash || ""
      });
    } catch {
      return null;
    }
  }
  function isSamePlaybackTarget(urlA, urlB) {
    const a = parseVideoTarget(urlA);
    const b = parseVideoTarget(urlB);
    if (!a || !b) return false;
    return a.contentId === b.contentId && a.part === b.part && a.startTime === b.startTime && a.hash === b.hash;
  }
  function buildSearchUrl(keyword, { sourceSkin = null, currentOrigin = "" } = {}) {
    const trimmed = String(keyword || "").trim();
    if (!trimmed) return "";
    const url = `${BILIBILI_SEARCH_ORIGIN}/all?keyword=${encodeURIComponent(trimmed)}`;
    if (isValidSkinId(sourceSkin) && currentOrigin !== BILIBILI_SEARCH_ORIGIN) {
      return `${url}#${SOURCE_SKIN_HASH_KEY}=${sourceSkin}`;
    }
    return url;
  }
  function resolveSafeBilibiliUrl(rawHref, base = `${BILIBILI_WWW_ORIGIN}/`) {
    if (!rawHref || typeof rawHref !== "string") return "";
    try {
      const u = new URL(rawHref.trim(), base);
      if (u.protocol !== "https:") return "";
      if (!VALID_HOSTNAME_RE.test(u.hostname)) return "";
      if (u.hostname !== "bilibili.com" && !u.hostname.endsWith(".bilibili.com")) return "";
      return u.href;
    } catch {
      return "";
    }
  }

  // src/sites/bilibili/parsers.js
  function channelFromPath(pathname = typeof location !== "undefined" ? location.pathname : "") {
    const path = String(pathname || "").replace(/\/+$/, "");
    return CHANNELS.find((c) => c.pathname.replace(/\/+$/, "") === path) || null;
  }
  function routeKind(pathname = typeof location !== "undefined" ? location.pathname : "", hostname = typeof location !== "undefined" ? location.hostname : "") {
    if (/^\/video\/(BV[0-9A-Za-z]{10}|av\d+)(\/|$)/.test(pathname)) return "note";
    if (hostname === "search.bilibili.com" || pathname === "/all") return "search";
    if (channelFromPath(pathname)) return "channel";
    if (pathname === "/" || pathname.startsWith("/v/popular")) return "explore";
    return "other";
  }
  var text = (root, selector) => root?.querySelector(selector)?.textContent?.trim() || "";
  function videoId(href) {
    return parseVideoTarget(href)?.contentId || "";
  }
  function safeImage(src) {
    if (!src) return "";
    try {
      const u = new URL(src, "https://www.bilibili.com");
      if (/(^|\.)hdslb\.com$/.test(u.hostname)) u.pathname = u.pathname.split("@")[0];
      return u.protocol === "https:" ? u.href : "";
    } catch {
      return "";
    }
  }
  function extractTweet(article, { getCurrentVideo, getSeasonCardData, sourceLabel = "" } = {}) {
    if (!article) return null;
    if (article.id === "viewbox_report") return getCurrentVideo ? getCurrentVideo() : null;
    if (typeof article.matches === "function" && article.matches('a[href*="/bangumi/"]')) {
      return getSeasonCardData ? getSeasonCardData(article) : null;
    }
    const primaryLink = article.querySelector("h3 a[href], a.title[href], .info a[href]");
    let target = parseVideoTarget(primaryLink?.getAttribute?.("href") || primaryLink?.href || "");
    let a = target ? primaryLink : null;
    if (!target) {
      for (const cand of article.querySelectorAll("a[href]")) {
        const parsedTarget = parseVideoTarget(cand.getAttribute?.("href") || cand.href || "");
        if (parsedTarget) {
          target = parsedTarget;
          a = cand;
          break;
        }
      }
    }
    if (!target || !a) return null;
    const titleNode = article.querySelector("h3, .title, .bili-video-card__info--tit, .bili-video-card__title, .video-name");
    const title = titleNode?.getAttribute?.("title")?.trim() || titleNode?.textContent?.trim() || a.getAttribute?.("title")?.trim() || a.textContent?.trim() || "";
    if (!title) return null;
    const profile = resolveSafeBilibiliUrl(article.querySelector('a[href*="space.bilibili.com"]')?.href || "");
    const img = article.querySelector(".bili-video-card__cover img, .picture img, .pic img, img");
    const stat = article.querySelector(".bili-video-card__stats--text");
    const channelAuthor = text(article, ".bili-video-card__author");
    const channelDate = channelAuthor.match(
      /^(.*?)\s*·\s*(\d{2}-\d{2}|\d{4}-\d{2}-\d{2}|\d+小时前|\d+分钟前|昨天|刚刚)$/
    );
    return {
      id: target.contentId,
      contentId: target.contentId,
      href: target.targetUrl,
      targetUrl: target.targetUrl,
      part: target.part,
      startTime: target.startTime,
      hash: target.hash,
      sourceLabel: String(sourceLabel || ""),
      text: title,
      name: channelDate?.[1].trim() || text(article, ".bili-video-card__info--author, .bili-video-card__author, .upname, .up-name, .name") || article.querySelector('a[href*="space.bilibili.com"]')?.textContent.trim() || "UP主",
      handle: profile.match(/\/([0-9]+)(?:\/|$)/)?.[1] || "",
      profileHref: profile,
      avatar: "",
      photos: [],
      time: channelDate?.[2] || text(article, ".bili-video-card__info--date").replace(/^·\s*/, ""),
      video: {
        hasVideo: true,
        poster: safeImage(
          img?.currentSrc || img?.getAttribute("src") || img?.getAttribute("data-src") || ""
        )
      },
      viewCount: stat?.textContent.trim() || text(article, ".bili-cover-card__stat span, .playinfo .play, .play, .play-text"),
      replyCount: ""
    };
  }

  // src/sites/bilibili/account-entry.js
  var SHELL_EXCLUDE_SELECTOR = ".dingbili-theme-shell,.im-titlebar,.im-rail,.im-list-panel,.im-chat-panel,.im-search-view,.im-detail-view";
  function firstNonShell(doc, selector) {
    if (!doc?.querySelectorAll) return null;
    for (const el of doc.querySelectorAll(selector)) {
      if (!el.closest?.(SHELL_EXCLUDE_SELECTOR)) return el;
    }
    return null;
  }
  function findNativeProfileLink(doc = typeof document !== "undefined" ? document : null) {
    if (!doc?.querySelectorAll) return null;
    const selectors = [
      '.header-avatar-wrap[href*="space.bilibili.com"]',
      '.header-avatar-wrap a[href*="space.bilibili.com"]',
      '.header-entry-mini[href*="space.bilibili.com"]',
      '.header-entry-mini a[href*="space.bilibili.com"]',
      '.v-popover-wrap a[href*="space.bilibili.com"]',
      '#biliMainHeader a[href*="space.bilibili.com/"]',
      '.bili-header a[href*="space.bilibili.com/"]'
    ];
    for (const sel of selectors) {
      for (const el of doc.querySelectorAll(sel)) {
        if (el.closest?.(SHELL_EXCLUDE_SELECTOR)) continue;
        const safe = resolveSafeBilibiliUrl(el.getAttribute?.("href") || el.href || "");
        if (!safe) continue;
        try {
          const u = new URL(safe);
          if (u.hostname === "space.bilibili.com") {
            return { element: el, href: u.href };
          }
        } catch {
        }
      }
    }
    return null;
  }
  function findNativeLoginTrigger(doc = typeof document !== "undefined" ? document : null) {
    const selectors = [
      ".header-login-entry",
      ".go-login-btn",
      "#biliMainHeader .login-btn",
      ".bili-header .login-btn",
      ".login-btn",
      '[class*="login-btn"]',
      'a[href*="passport.bilibili.com"]'
    ];
    for (const sel of selectors) {
      const el = firstNonShell(doc, sel);
      if (el && !el.hidden) return el;
    }
    return null;
  }
  function readNativeAccountState(doc = typeof document !== "undefined" ? document : null) {
    const profileLink = findNativeProfileLink(doc);
    const profileUrl = profileLink ? profileLink.href : "";
    const signedIn = Boolean(profileUrl);
    const imgEl = firstNonShell(doc, ".header-avatar-wrap img, .header-entry-mini img, .bili-avatar img");
    const avatarSrc = safeImage(imgEl?.getAttribute?.("src") || imgEl?.src || "");
    const nickEl = firstNonShell(
      doc,
      ".header-avatar-wrap .nickname, .header-entry-mini .nickname, .header-entry-mini .name, .bili-header .user-name"
    );
    const nickname = (nickEl?.textContent || "").trim();
    const displayName = nickname || (signedIn ? "我" : "未登录");
    const loginTrigger = signedIn ? null : findNativeLoginTrigger(doc);
    const hasLoginTrigger = Boolean(loginTrigger);
    const targetType = signedIn ? "space" : hasLoginTrigger ? "native-login" : "native-fallback";
    return Object.freeze({
      signedIn,
      displayName,
      avatarSrc,
      profileUrl,
      profileHost: signedIn ? "space.bilibili.com" : "",
      hasLoginTrigger,
      targetType
    });
  }
  function openNativeAccountEntry({
    doc = typeof document !== "undefined" ? document : null,
    navigate = null,
    onNativeMode = null
  } = {}) {
    const profileLink = findNativeProfileLink(doc);
    if (profileLink?.href) {
      const navOk = typeof navigate === "function" ? navigate(profileLink.href) !== false : false;
      return {
        ok: navOk,
        action: "navigate-profile",
        targetType: "space",
        targetUrl: profileLink.href,
        signedIn: true
      };
    }
    const loginTrigger = findNativeLoginTrigger(doc);
    if (loginTrigger) {
      if (typeof loginTrigger.click === "function") {
        loginTrigger.click();
      }
      return {
        ok: true,
        action: "trigger-native-login",
        targetType: "native-login",
        targetUrl: "",
        signedIn: false
      };
    }
    onNativeMode?.("account-login");
    return {
      ok: true,
      action: "fallback-native-mode",
      targetType: "native-fallback",
      targetUrl: "",
      signedIn: false
    };
  }

  // src/sites/bilibili/comment-editor.js
  var HOST_REPLY_ATTRS = Object.freeze(["data-bilishu-reply", "data-dingbili-reply"]);
  var THREAD_REPLY_ATTRS = Object.freeze(["data-bilishu-active-reply", "data-dingbili-active-reply"]);
  var EDITOR_CSS = {
    "BILI-COMMENTS": `:host{display:block!important;min-height:72px;--bg1:#fff;--bg2:#f7f8fa;--text1:#1f2329;--text2:#646a73;--brand_blue:#4e6ef2;color:#1f2329;color-scheme:light} #feed,#new,#continuations{display:none!important} #contents{display:none!important} :host([data-bilishu-reply]) #header{display:none!important} :host([data-bilishu-reply]) #contents,:host([data-bilishu-reply]) #feed,:host([data-bilishu-reply]) #new{display:block!important} #feed>:not([data-bilishu-active-reply]),#new>:not([data-bilishu-active-reply]){display:none!important} #reply-commentbox{padding:0!important} #reply-commentbox>bili-comment-box{padding:0!important} :host([data-dingbili-send-blocked="1"]) #pub button{opacity:.38!important;cursor:not-allowed!important}`,
    "BILI-COMMENT-THREAD-RENDERER": `bili-comment-renderer,bili-comment-replies-renderer,#replies,#div{display:none!important}#reply-container{display:block!important;padding:0!important}bili-comment-box{padding:0!important}`,
    "BILI-COMMENTS-HEADER-RENDERER": `#navbar{display:none!important}.bili-comments-bottom-fixed-wrapper{position:static!important;inset:auto!important;width:100%!important;z-index:auto!important}.bili-comments-bottom-fixed-wrapper>div{padding:0!important;border:0!important}#commentbox{height:auto!important;min-height:0!important}`,
    "BILI-COMMENT-BOX": `
    :host{width:100%;--bili-comment-box-display:flex;color:#1f2329;color-scheme:light}
    #user-avatar{display:none!important}
    #comment-area{position:relative;display:flex!important;align-items:center;flex-wrap:wrap;gap:0 16px;box-sizing:border-box;width:100%!important;min-width:0!important;border:1px solid #bfc1c7!important;border-radius:11px!important;background:#fff!important;padding:12px 17px!important;min-height:64px}
    #comment-area:focus-within{border-color:#8093eb!important}
    #body{flex:1;min-width:100px;background:#fff!important;border:0!important;border-radius:0!important}
    #editor{background:#fff!important;border:0!important;padding:4px 0!important;min-height:28px!important}
    #footer{display:flex!important;visibility:visible!important;align-items:center!important;flex-wrap:wrap;gap:12px!important;position:static!important;margin:0!important;padding:0!important;height:auto!important;min-width:0}
    #footer>.tool-btn,#footer>.bilishu-editor-tool{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px;height:28px;padding:0!important;margin:0!important;border:0!important;background:transparent!important;color:#70757f!important;font:23px/1 sans-serif;cursor:pointer}
    #footer>.tool-btn bili-icon{width:23px!important;height:23px!important;font-size:23px!important}
    #footer>.bilishu-editor-tool svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    #footer>.bilishu-editor-tool:disabled{cursor:default;opacity:.55}
    #footer>.bilishu-editor-tool:focus-visible{outline:2px solid #8093eb;outline-offset:3px;border-radius:3px}
    #optional{display:none!important;order:10;flex-basis:100%;font-size:12px;color:#8f959e;min-height:22px}
    :host([data-bilishu-options-open]) #optional,#optional:has(bili-checkbox[checked="true"]),#optional:has(input:checked){display:block!important}
    #pub{margin:0 0 0 6px!important;padding:0!important;flex:none}
    #pub button{display:flex!important;align-items:center;justify-content:center;width:32px!important;height:30px!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;color:#4e6ef2!important;font-size:0!important;border-radius:4px!important;cursor:pointer}
    #pub button::after{content:'';display:block;width:27px;height:27px;background:currentColor;clip-path:polygon(7% 4%,96% 50%,7% 96%,18% 58%,63% 50%,18% 42%)}
    #pub button:disabled{color:#bbbfc5!important;cursor:default}
    :host([data-bilishu-expanded]) #body{flex-basis:100%}
    :host([data-bilishu-expanded]) #editor{min-height:128px!important}
    :host([data-bilishu-expanded]) #footer{margin-left:auto!important;margin-top:8px!important}
    @media(max-width:1100px){#body{flex-basis:100%}#footer{margin-left:auto!important;margin-top:6px!important}}
  `,
    "BILI-COMMENT-RICH-TEXTAREA": `.brt-editor{min-height:28px!important;max-height:150px!important;overflow:auto!important;color:#1f2329!important;background:#fff!important;font:15px/28px -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif!important}.brt-placeholder{color:#95999f!important;font-size:0!important;line-height:28px!important}.brt-placeholder::after{content:attr(data-bilishu-placeholder);font-size:15px}`
  };
  var iconSvg = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  function fallbackDeepAll(selector, root) {
    const out = [];
    if (!root?.querySelectorAll) return out;
    for (const el of root.querySelectorAll(selector)) out.push(el);
    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) out.push(...fallbackDeepAll(selector, el.shadowRoot));
    }
    return out;
  }
  function isBoxVisible(box) {
    if (!box || !box.isConnected || box.hidden) return false;
    if (box.getAttribute?.("aria-hidden") === "true") return false;
    if (box.style?.display === "none") return false;
    return true;
  }
  function findOwningThread(el) {
    let cur = el;
    while (cur) {
      if (cur.matches?.("bili-comment-thread-renderer, .reply-item")) return cur;
      cur = cur.parentElement || cur.getRootNode?.()?.host || null;
    }
    return null;
  }
  function isNativeCancelButton(btn) {
    if (!btn || !btn.isConnected || btn.hidden || btn.disabled) return false;
    if (btn.classList?.contains("im-cancel-reply") || btn.classList?.contains("bilishu-editor-tool")) return false;
    if (btn.style?.display === "none") return false;
    if (btn.matches?.(
      '[data-cancel-reply], .cancel-reply, .reply-cancel, .reply-box-cancel, button[aria-label*="取消回复"], button[aria-label*="关闭回复"]'
    )) {
      return true;
    }
    const txt = (btn.textContent || "").replace(/\s+/g, "");
    return txt === "取消回复" || txt === "取消";
  }
  function readBoxDraft(box) {
    if (!box) return "";
    const root = box.shadowRoot || box;
    const ta = root.querySelector?.("textarea");
    if (ta && typeof ta.value === "string") return ta.value;
    const ce = root.querySelector?.('.brt-editor, [contenteditable="true"]');
    if (ce) return (ce.textContent || "").trimEnd();
    return "";
  }
  function focusBoxInput(box) {
    if (!box || !box.isConnected) return false;
    const root = box.shadowRoot || box;
    const input = root.querySelector?.('textarea, .brt-editor, [contenteditable="true"], [tabindex]');
    if (input && typeof input.focus === "function") {
      input.focus({ preventScroll: true });
      return true;
    }
    if (typeof box.focus === "function") {
      box.focus({ preventScroll: true });
      return true;
    }
    return false;
  }
  function readExplicitReplyAttrs(el) {
    if (!el?.getAttribute) return { rpid: "", name: "" };
    const rpid = el.getAttribute("data-reply-rpid") || el.getAttribute("data-active-reply-rpid") || el.getAttribute("data-target-rpid") || "";
    const target = el.getAttribute("data-reply-target") || el.getAttribute("data-reply-to") || "";
    return { rpid: String(rpid).trim(), name: String(target).trim() };
  }
  function inspectNativeReplyState(host, { deepAll = fallbackDeepAll } = {}) {
    if (!host || !host.isConnected) {
      return {
        hasActiveTarget: false,
        mode: "top-level",
        targetRpid: "",
        targetName: "",
        threadEl: null,
        inlineBox: null,
        topBox: null,
        nativeCancelBtn: null,
        activeReplyBtn: null,
        quotePreviewText: "",
        draftText: "",
        signals: []
      };
    }
    const root = host.shadowRoot || host;
    const boxes = deepAll("bili-comment-box", root);
    let topBox = null;
    let inlineBox = null;
    for (const box of boxes) {
      const ownerThread = findOwningThread(box);
      if (ownerThread) {
        if (!inlineBox && isBoxVisible(box)) inlineBox = box;
      } else if (!topBox) {
        topBox = box;
      }
    }
    let activeReplyBtn = null;
    for (const btn of deepAll(
      'button[aria-pressed="true"], bili-text-button[aria-pressed="true"], [data-reply-active="1"], .reply-btn--active, .is-replying',
      root
    )) {
      if (btn.closest?.(".im-native-comment-caption, .im-native-comment-dock > :not(.im-native-comment-slot)")) continue;
      activeReplyBtn = btn;
      break;
    }
    const threadEl = inlineBox && findOwningThread(inlineBox) || activeReplyBtn && findOwningThread(activeReplyBtn) || null;
    let nativeCancelBtn = null;
    const cancelScopes = [inlineBox, threadEl, topBox, root].filter(Boolean);
    for (const scopeNode of cancelScopes) {
      const scopeRoot = scopeNode.shadowRoot || scopeNode;
      const found = deepAll(
        "[data-cancel-reply], .cancel-reply, .reply-cancel, .reply-box-cancel, button, bili-text-button",
        scopeRoot
      ).find(isNativeCancelButton);
      if (found) {
        nativeCancelBtn = found;
        break;
      }
    }
    const attrSources = [inlineBox, threadEl, topBox, host].filter(Boolean);
    let explicitRpid = "";
    let explicitName = "";
    for (const el of attrSources) {
      const { rpid, name } = readExplicitReplyAttrs(el);
      if (!explicitRpid && rpid) explicitRpid = rpid;
      if (!explicitName && name) explicitName = name;
    }
    const activeBox = inlineBox || topBox;
    let placeholderName = "";
    let quotePreviewText = "";
    if (activeBox) {
      const boxRoot = activeBox.shadowRoot || activeBox;
      const rawPlaceholder = boxRoot.querySelector?.("textarea")?.getAttribute?.("placeholder") || boxRoot.querySelector?.(".brt-placeholder")?.textContent || "";
      const phMatch = String(rawPlaceholder).trim().match(/^回复\s*@?(.+?)(?:\s*[:：]|$)/);
      if (phMatch) placeholderName = phMatch[1].trim();
      const previewEl = boxRoot.querySelector?.("[data-reply-preview], .reply-target-preview, .reply-quote-preview");
      if (previewEl && !previewEl.hidden && previewEl.style?.display !== "none") {
        quotePreviewText = (previewEl.textContent || "").trim();
      }
    }
    const signals = [];
    if (inlineBox) signals.push("inline-box");
    if (explicitRpid) signals.push("explicit-rpid");
    if (explicitName) signals.push("explicit-target");
    if (placeholderName) signals.push("native-placeholder");
    if (quotePreviewText) signals.push("native-preview");
    if (activeReplyBtn) signals.push("active-reply-btn");
    const hasActiveTarget = signals.length > 0;
    const targetName = explicitName || placeholderName || "";
    const draftText = readBoxDraft(activeBox);
    return {
      hasActiveTarget,
      mode: hasActiveTarget ? "reply" : "top-level",
      targetRpid: explicitRpid,
      targetName,
      threadEl,
      inlineBox,
      topBox,
      nativeCancelBtn,
      activeReplyBtn,
      quotePreviewText,
      draftText,
      signals
    };
  }
  function createNativeCommentEditorController({
    doc = typeof document !== "undefined" ? document : null,
    win = typeof window !== "undefined" ? window : globalThis,
    deepAll = fallbackDeepAll,
    onNativeFallback = null,
    onStateChange = null,
    onCancelReply = null,
    onPublishEvent = null,
    onPublishRetry = null
  } = {}) {
    let mounted = null;
    let waitingDock = null;
    let activeReply = null;
    let cancelConfirmed = false;
    let cancelUnconfirmed = false;
    let sendBlocked = false;
    let cancelDelegationCount = 0;
    let parentReplacedCount = 0;
    let lastParentReplaced = false;
    let lastCancelResult = null;
    let lastPublishUiState = null;
    let cancelConfirmTimer = 0;
    let currentChatTitle = "当前会话";
    const editorListeners = [];
    const replyListeners = [];
    const targetChangeListeners = /* @__PURE__ */ new Set();
    const handledPublishEvents = /* @__PURE__ */ new WeakSet();
    function isTargetConnected(target) {
      if (!target) return false;
      if (typeof target.isConnected === "boolean") return target.isConnected;
      if (target.host && typeof target.host.isConnected === "boolean") return target.host.isConnected;
      return true;
    }
    function pruneDisconnectedEditorListeners() {
      for (let i = editorListeners.length - 1; i >= 0; i -= 1) {
        const entry = editorListeners[i];
        if (!isTargetConnected(entry.target)) {
          try {
            entry.target.removeEventListener?.(entry.type, entry.fn, entry.options);
          } catch {
          }
          if (entry.disconnect) {
            try {
              entry.disconnect();
            } catch {
            }
          }
          editorListeners.splice(i, 1);
        }
      }
    }
    function addTrackedListener(bucket, target, type, fn, options) {
      if (!target || typeof target.addEventListener !== "function") return () => {
      };
      target.addEventListener(type, fn, options);
      const entry = { target, type, fn, options };
      bucket.push(entry);
      return () => {
        const idx = bucket.indexOf(entry);
        if (idx !== -1) {
          bucket.splice(idx, 1);
          target.removeEventListener?.(type, fn, options);
        }
      };
    }
    function clearTrackedListeners(bucket) {
      for (let i = bucket.length - 1; i >= 0; i -= 1) {
        const entry = bucket[i];
        try {
          entry.target.removeEventListener?.(entry.type, entry.fn, entry.options);
        } catch {
        }
        if (entry.disconnect) {
          try {
            entry.disconnect();
          } catch {
          }
        }
      }
      bucket.length = 0;
    }
    function clearCancelTimer() {
      if (cancelConfirmTimer) {
        win.clearTimeout?.(cancelConfirmTimer);
        cancelConfirmTimer = 0;
      }
    }
    function clearReplyAttributes(host) {
      if (!host) return;
      for (const attr of HOST_REPLY_ATTRS) host.removeAttribute?.(attr);
      const root = host.shadowRoot || host;
      for (const attr of THREAD_REPLY_ATTRS) {
        for (const el of deepAll(`[${attr}]`, root)) {
          el.removeAttribute?.(attr);
        }
      }
    }
    function decorateAttr(el, name, value) {
      if (!mounted || !el) return;
      if (!mounted.attrs.has(el)) mounted.attrs.set(el, /* @__PURE__ */ new Map());
      const before = mounted.attrs.get(el);
      if (!before.has(name)) before.set(name, el.getAttribute?.(name) ?? null);
      if (el.getAttribute?.(name) !== value) el.setAttribute?.(name, value);
    }
    function addTool(root, attr, label, html, handler) {
      if (!mounted || !root || root.querySelector?.(`[${attr}]`)) return;
      const footer = root.querySelector?.("#footer");
      if (!footer) return;
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "bilishu-editor-tool";
      button.setAttribute(attr, "");
      button.title = label;
      button.setAttribute("aria-label", label);
      button.innerHTML = html;
      if (handler) button.onclick = handler;
      else button.disabled = true;
      const pub = footer.querySelector?.("#pub");
      footer.insertBefore(button, attr === "data-bilishu-format" ? footer.firstChild : pub || null);
      mounted.nodes.add(button);
    }
    function attachPublishGuardToRoot(root) {
      if (!mounted || !root || mounted.guardedRoots.has(root)) return;
      mounted.guardedRoots.add(root);
      const guardClick = (e) => {
        const path = typeof e.composedPath === "function" ? e.composedPath() : [e.target];
        const hitPub = path.some(
          (n) => n && n.nodeType === 1 && (n.matches?.("#pub button, #pub bili-text-button, [data-pub-btn]") || n.id === "pub")
        );
        if (!hitPub) return;
        if (handledPublishEvents.has(e)) return;
        handledPublishEvents.add(e);
        const preState = mounted ? inspectNativeReplyState(mounted.host, { deepAll }) : null;
        const isTopLevel = !activeReply && !preState?.hasActiveTarget;
        const targetRpid = isTopLevel ? "" : String(activeReply?.rpid || preState?.targetRpid || "");
        if (sendBlocked) {
          e.preventDefault();
          e.stopImmediatePropagation?.();
          e.stopPropagation();
          updateDockUi();
          onPublishEvent?.({
            stage: "blocked",
            reason: "editor-send-blocked",
            isTopLevel,
            targetRpid,
            nativeState: preState
          });
          return;
        }
        if (onPublishEvent && mounted) {
          const checkHost = mounted.host;
          const activeBox = isTopLevel ? preState?.topBox : preState?.inlineBox || preState?.topBox;
          Promise.resolve().then(() => {
            if (!mounted || mounted.host !== checkHost) return;
            const hostStatus = activeBox?.getAttribute?.("data-publish-status") || checkHost.getAttribute?.("data-publish-status") || "";
            const hostReason = activeBox?.getAttribute?.("data-publish-reason") || checkHost.getAttribute?.("data-publish-reason") || "";
            onPublishEvent({
              stage: "delegated",
              isTopLevel,
              targetRpid,
              hostStatus: String(hostStatus || "").trim(),
              hostReason: String(hostReason || "").trim(),
              activeBox,
              host: checkHost,
              nativeState: preState
            });
          });
        }
      };
      const guardKeydown = (e) => {
        if (!sendBlocked) return;
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          e.stopImmediatePropagation?.();
          e.stopPropagation();
          updateDockUi();
          const preState = mounted ? inspectNativeReplyState(mounted.host, { deepAll }) : null;
          onPublishEvent?.({
            stage: "blocked",
            reason: "editor-send-blocked",
            isTopLevel: !activeReply && !preState?.hasActiveTarget,
            targetRpid: String(activeReply?.rpid || preState?.targetRpid || ""),
            nativeState: preState
          });
        }
      };
      addTrackedListener(editorListeners, root, "click", guardClick, true);
      addTrackedListener(editorListeners, root, "keydown", guardKeydown, true);
    }
    function observePublishStatusOnElement(el) {
      if (!mounted || !el || mounted.observedStatusEls.has(el)) return;
      const MutationObs = win?.MutationObserver || globalThis.MutationObserver;
      if (typeof MutationObs !== "function") return;
      mounted.observedStatusEls.add(el);
      const checkHost = mounted.host;
      const obs = new MutationObs(() => {
        if (!mounted || mounted.host !== checkHost) return;
        const hostStatus = String(el.getAttribute?.("data-publish-status") || "").trim();
        if (!hostStatus) return;
        const hostReason = String(el.getAttribute?.("data-publish-reason") || "").trim();
        onPublishEvent?.({
          stage: "status-update",
          hostStatus,
          hostReason,
          host: checkHost,
          sourceElement: el
        });
      });
      obs.observe(el, { attributes: true, attributeFilter: ["data-publish-status", "data-publish-reason"] });
      editorListeners.push({ disconnect: () => obs.disconnect(), target: el, type: "publish-status-observer", fn: null });
    }
    function skinNative(host) {
      if (!mounted || !host) return;
      pruneDisconnectedEditorListeners();
      const shadowEls = [
        host,
        ...deepAll("bili-comments-header-renderer,bili-comment-box,bili-comment-rich-textarea,bili-comment-thread-renderer", host.shadowRoot || host)
      ];
      for (const el of shadowEls) {
        if (el.tagName === "BILI-COMMENT-BOX" || el.tagName === "BILI-COMMENTS") {
          observePublishStatusOnElement(el);
        }
        if (!el.shadowRoot || !EDITOR_CSS[el.tagName]) continue;
        if (!el.shadowRoot.querySelector?.("style[data-bilishu-editor]")) {
          const style = doc.createElement("style");
          style.dataset.bilishuEditor = "1";
          style.textContent = `${EDITOR_CSS[el.tagName]}
[data-bilishu-end-hint]{display:none!important}`;
          el.shadowRoot.append(style);
          mounted.styles.add(style);
        }
        if (el.tagName === "BILI-COMMENT-BOX" || el.tagName === "BILI-COMMENTS") {
          attachPublishGuardToRoot(el.shadowRoot);
        }
        const chromeHints = ["BILI-COMMENTS", "BILI-COMMENT-THREAD-RENDERER"].includes(el.tagName) ? el.shadowRoot.querySelectorAll?.("div,p,span") || [] : [];
        for (const hint of chromeHints) {
          const isEnd = hint.children?.length === 0 && (hint.textContent || "").trim() === "没有更多评论";
          if (isEnd) decorateAttr(hint, "data-bilishu-end-hint", "");
          else if (hint.hasAttribute?.("data-bilishu-end-hint")) hint.removeAttribute("data-bilishu-end-hint");
        }
        if (el.tagName === "BILI-COMMENT-RICH-TEXTAREA") {
          const hint = el.shadowRoot.querySelector?.(".brt-placeholder");
          if (hint) {
            const placeholderLabel = activeReply?.name ? `回复 ${activeReply.name}` : `发送给 ${currentChatTitle || "当前会话"}`;
            decorateAttr(hint, "data-bilishu-placeholder", placeholderLabel);
          }
        }
        if (el.tagName === "BILI-COMMENT-BOX") {
          const root = el.shadowRoot;
          addTool(root, "data-bilishu-format", "B 站评论暂不支持富文本格式", "Aa");
          addTool(
            root,
            "data-bilishu-options",
            "更多发送选项",
            iconSvg('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'),
            (e) => {
              const open = !el.hasAttribute("data-bilishu-options-open");
              if (open) decorateAttr(el, "data-bilishu-options-open", "");
              else el.removeAttribute("data-bilishu-options-open");
              e.currentTarget?.setAttribute?.("aria-expanded", String(open));
            }
          );
          addTool(
            root,
            "data-bilishu-expand",
            "展开输入框",
            iconSvg('<path d="M14 3h7v7M21 3l-7 7M10 21H3v-7M3 21l7-7"/>'),
            (e) => {
              const open = !el.hasAttribute("data-bilishu-expanded");
              if (open) decorateAttr(el, "data-bilishu-expanded", "");
              else el.removeAttribute("data-bilishu-expanded");
              e.currentTarget?.setAttribute?.("aria-expanded", String(open));
              if (e.currentTarget) e.currentTarget.title = open ? "收起输入框" : "展开输入框";
            }
          );
          const send = root.querySelector?.("#pub button");
          if (send) {
            decorateAttr(send, "aria-label", "发送评论");
            decorateAttr(send, "title", "发送评论");
          }
        }
      }
    }
    function updateDockUi() {
      if (!mounted) return;
      const { dock, host } = mounted;
      const caption = dock.querySelector?.(".im-native-comment-caption span");
      const preview = dock.querySelector?.(".im-reply-preview");
      const cancelBtn = dock.querySelector?.(".im-cancel-reply");
      const warning = dock.querySelector?.(".im-native-comment-warning");
      const ready = Boolean(deepAll("bili-comment-box", host.shadowRoot || host).length);
      const captionText = activeReply?.name ? `回复 ${activeReply.name}` : ready ? "评论到当前视频" : "正在加载 B 站评论编辑器…";
      if (caption && caption.textContent !== captionText) {
        caption.textContent = captionText;
      }
      if (cancelBtn) {
        const shouldHide = !activeReply;
        if (cancelBtn.hidden !== shouldHide) cancelBtn.hidden = shouldHide;
      }
      if (preview) {
        if (activeReply) {
          preview.hidden = false;
          preview.setAttribute("data-reply-rpid", activeReply.rpid || "");
          const label = activeReply.snippet ? `回复 @${activeReply.name}：${activeReply.snippet}` : `回复 @${activeReply.name}`;
          preview.textContent = label;
        } else {
          preview.hidden = true;
          preview.removeAttribute("data-reply-rpid");
          preview.textContent = "";
        }
      }
      if (sendBlocked) {
        dock.setAttribute("data-dingbili-send-blocked", "1");
        host.setAttribute("data-dingbili-send-blocked", "1");
        if (warning) {
          warning.hidden = false;
          if (!warning.querySelector?.('[data-act="comment-cancel-fallback"]')) {
            warning.innerHTML = '<span>未能确认原站已取消回复目标，已暂停皮肤内发送，请切回原版评论确认。</span><button type="button" class="im-warning-fallback-btn" data-act="comment-cancel-fallback">切回原版评论</button>';
          }
        }
      } else {
        dock.removeAttribute("data-dingbili-send-blocked");
        host.removeAttribute("data-dingbili-send-blocked");
        if (warning) {
          warning.hidden = true;
          warning.innerHTML = "";
        }
      }
      renderPublishStatus(dock);
    }
    function renderPublishStatus(dock) {
      const statusBar = dock?.querySelector?.(".im-native-publish-status");
      if (!statusBar) return;
      const st = lastPublishUiState;
      if (!st || !st.siteConfirmedPublish) {
        statusBar.hidden = true;
        statusBar.removeAttribute?.("data-publish-status");
        statusBar.removeAttribute?.("data-entered-editor");
        statusBar.removeAttribute?.("data-clicked-native");
        statusBar.removeAttribute?.("data-is-top-level");
        statusBar.removeAttribute?.("data-target-rpid");
        statusBar.innerHTML = "";
        return;
      }
      const phase = String(st.siteConfirmedPublish);
      const reason = String(st.reason || "").trim();
      statusBar.hidden = false;
      statusBar.setAttribute?.("data-publish-status", phase);
      statusBar.setAttribute?.("data-entered-editor", st.enteredEditor ? "1" : "0");
      statusBar.setAttribute?.("data-clicked-native", st.clickedNativeAction ? "1" : "0");
      statusBar.setAttribute?.("data-is-top-level", st.isTopLevel ? "1" : "0");
      statusBar.setAttribute?.("data-target-rpid", String(st.targetRpid || ""));
      let msg = "";
      let showRetry = false;
      if (phase === "confirmed") {
        msg = st.isTopLevel ? "原站已确认发表顶层评论" : "原站已确认发表回复";
      } else if (phase === "pending") {
        msg = "已委托原站提交，等待原站确认结果";
      } else if (phase === "rejected") {
        msg = `原站拒绝本次发表${reason ? `（${reason}）` : ""}，未发布`;
        showRetry = true;
      } else if (phase === "failed") {
        msg = `评论提交失败${reason ? `（${reason}）` : ""}，未发布`;
        showRetry = true;
      } else if (phase === "blocked") {
        msg = `已暂停皮肤内发送${reason ? `（${reason}）` : ""}，未触发原站写入`;
      } else {
        msg = "正在等待原站反馈";
      }
      statusBar.innerHTML = "";
      const textSpan = doc.createElement("span");
      textSpan.textContent = msg;
      statusBar.append(textSpan);
      if (showRetry) {
        const retryBtn = doc.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "im-publish-retry-btn";
        retryBtn.setAttribute("data-act", "publish-retry");
        retryBtn.textContent = "重试发送";
        statusBar.append(retryBtn);
      }
    }
    function setPublishStatus(result) {
      lastPublishUiState = result ? { ...result } : null;
      if (mounted) {
        renderPublishStatus(mounted.dock);
      }
    }
    function emitTargetChange(eventType, detail = {}) {
      const snapshot = getState();
      for (const fn of [...targetChangeListeners]) {
        try {
          fn({ eventType, ...detail, state: snapshot });
        } catch {
        }
      }
      onStateChange?.(snapshot);
    }
    function notifyHostObserver() {
      if (!mounted) return;
      const state = inspectNativeReplyState(mounted.host, { deepAll });
      if (activeReply && state.hasActiveTarget) {
        activeReply.targetConfirmed = true;
        if (!activeReply.rpid && state.targetRpid) activeReply.rpid = state.targetRpid;
        skinNative(mounted.host);
        updateDockUi();
        return;
      }
      if (!activeReply && sendBlocked && !state.hasActiveTarget) {
        clearCancelTimer();
        cancelConfirmed = true;
        cancelUnconfirmed = false;
        sendBlocked = false;
        lastCancelResult = {
          ok: true,
          confirmed: true,
          mechanism: lastCancelResult?.mechanism || "async-native-cancel",
          delegatedCount: lastCancelResult?.delegatedCount || 0,
          nativeState: state
        };
        skinNative(mounted.host);
        updateDockUi();
        emitTargetChange("cancel-confirmed-async", lastCancelResult);
      }
    }
    function bindReplyListeners() {
      clearTrackedListeners(replyListeners);
      if (!mounted) return;
      const { host } = mounted;
      const MutationObs = win?.MutationObserver || globalThis.MutationObserver;
      const roots = [host];
      if (host.shadowRoot) roots.push(host.shadowRoot);
      if (activeReply?.threadContainer?.shadowRoot) roots.push(activeReply.threadContainer.shadowRoot);
      const nativeState = inspectNativeReplyState(host, { deepAll });
      if (nativeState.inlineBox?.shadowRoot) roots.push(nativeState.inlineBox.shadowRoot);
      if (typeof MutationObs === "function") {
        for (const r of roots) {
          const obs = new MutationObs(notifyHostObserver);
          obs.observe(r, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["data-reply-rpid", "data-reply-target", "data-active-reply-rpid", "data-reply-to", "aria-pressed", "data-reply-active", "placeholder", "hidden", "style"]
          });
          replyListeners.push({ disconnect: () => obs.disconnect(), target: r, type: "observer", fn: notifyHostObserver });
        }
      }
      if (nativeState.nativeCancelBtn) {
        addTrackedListener(replyListeners, nativeState.nativeCancelBtn, "click", () => {
          win.setTimeout?.(() => {
            notifyHostObserver();
          }, 0);
        });
      }
    }
    function clearWaitingDock() {
      if (waitingDock?.isConnected) waitingDock.remove();
      waitingDock = null;
    }
    function mount(panel, { key = "", chatTitle = "当前会话", sessionScope = null } = {}) {
      if (!doc || !panel || !panel.isConnected) {
        return { mounted: false, waiting: false, state: getState() };
      }
      currentChatTitle = chatTitle || currentChatTitle;
      if (mounted) {
        const strayHost = [...doc.querySelectorAll?.("bili-comments") || []].find((el) => el !== mounted.host);
        const needsRelease = mounted.key !== key || mounted.panel !== panel || !mounted.host.isConnected || !mounted.dock.isConnected || !mounted.anchor.isConnected && !mounted.origParent?.isConnected || Boolean(strayHost);
        if (needsRelease) {
          release({ reason: strayHost ? "host-replaced" : "remount" });
        }
      }
      if (!mounted) {
        const host = doc.querySelector?.("bili-comments");
        if (!host || !host.isConnected) {
          if (!waitingDock || !waitingDock.isConnected || waitingDock.parentNode !== panel) {
            clearWaitingDock();
            waitingDock = doc.createElement("div");
            waitingDock.className = "im-native-comment-dock";
            waitingDock.setAttribute("data-editor-waiting", "1");
            waitingDock.innerHTML = '<div class="im-native-comment-caption"><span>正在等待原站评论编辑器加载…</span><button type="button" class="im-native-comment-fallback">原版评论</button></div>';
            waitingDock.querySelector(".im-native-comment-fallback").onclick = () => {
              clearWaitingDock();
              onNativeFallback?.("comment-waiting-fallback");
            };
            panel.append(waitingDock);
          }
          return { mounted: false, waiting: true, state: getState() };
        }
        clearWaitingDock();
        const anchor = doc.createComment ? doc.createComment("dingbili-comment-editor-anchor") : null;
        const origParent = host.parentNode;
        const origNextSibling = host.nextSibling;
        const origStyle = host.getAttribute?.("style") ?? null;
        if (anchor && origParent) origParent.insertBefore(anchor, host);
        const dock = doc.createElement("div");
        dock.className = "im-native-comment-dock";
        dock.innerHTML = '<div class="im-native-comment-caption"><span>评论到当前视频</span><button type="button" class="im-cancel-reply" hidden>取消回复</button><button type="button" class="im-native-comment-fallback">原版评论</button></div><div class="im-reply-preview" hidden></div><div class="im-native-comment-warning" role="alert" hidden></div><div class="im-native-publish-status" role="status" hidden></div><div class="im-native-comment-slot"></div>';
        panel.append(dock);
        dock.querySelector(".im-native-comment-slot").append(host);
        panel.classList?.add?.("im-has-native-editor");
        mounted = {
          key,
          host,
          anchor,
          origParent,
          origNextSibling,
          origStyle,
          dock,
          panel,
          styles: /* @__PURE__ */ new Set(),
          attrs: /* @__PURE__ */ new Map(),
          nodes: /* @__PURE__ */ new Set(),
          guardedRoots: /* @__PURE__ */ new WeakSet(),
          observedStatusEls: /* @__PURE__ */ new WeakSet()
        };
        lastParentReplaced = false;
        const cancelBtn = dock.querySelector(".im-cancel-reply");
        const fallbackBtn = dock.querySelector(".im-native-comment-fallback");
        addTrackedListener(editorListeners, cancelBtn, "click", (e) => {
          e.preventDefault();
          if (typeof onCancelReply === "function") onCancelReply();
          else cancelReply();
        });
        addTrackedListener(editorListeners, fallbackBtn, "click", (e) => {
          e.preventDefault();
          release({ reason: "native-fallback" });
          onNativeFallback?.("comment-fallback");
        });
        addTrackedListener(editorListeners, dock, "click", (e) => {
          const warnFallback = e.target?.closest?.('[data-act="comment-cancel-fallback"]');
          if (warnFallback) {
            e.preventDefault();
            release({ reason: "cancel-unconfirmed-fallback" });
            onNativeFallback?.("cancel-unconfirmed-fallback");
            return;
          }
          const retryBtn = e.target?.closest?.('[data-act="publish-retry"]');
          if (retryBtn) {
            e.preventDefault();
            onPublishRetry?.();
          }
        });
        attachPublishGuardToRoot(dock);
        attachPublishGuardToRoot(host);
        sessionScope?.onDispose?.(() => release({ reason: "session-dispose" }));
      }
      skinNative(mounted.host);
      updateDockUi();
      return { mounted: true, waiting: false, state: getState() };
    }
    function enterReplyTarget({ commentId = "", rpid = "", name = "", snippet = "", threadContainer = null, replyButton = null } = {}) {
      if (!mounted || !replyButton || !replyButton.isConnected) {
        return { ok: false, reason: "editor-or-button-unavailable", delegatedCount: 0, state: getState() };
      }
      clearCancelTimer();
      if (activeReply && activeReply.commentId === commentId && activeReply.rpid === rpid && !sendBlocked) {
        const curState = inspectNativeReplyState(mounted.host, { deepAll });
        focusBoxInput(curState.inlineBox || curState.topBox);
        return { ok: true, reused: true, delegatedCount: 0, activeReply, nativeState: curState };
      }
      const prevReply = activeReply;
      lastPublishUiState = null;
      clearTrackedListeners(replyListeners);
      clearReplyAttributes(mounted.host);
      pruneDisconnectedEditorListeners();
      mounted.host.setAttribute("data-bilishu-reply", "1");
      mounted.host.setAttribute("data-dingbili-reply", "1");
      if (threadContainer?.setAttribute) {
        threadContainer.setAttribute("data-bilishu-active-reply", "1");
        threadContainer.setAttribute("data-dingbili-active-reply", "1");
      }
      replyButton.click();
      let delegatedCount = 1;
      if (prevReply?.threadContainer && prevReply.threadContainer !== threadContainer && prevReply.threadContainer.isConnected) {
        const prevRoot = prevReply.threadContainer.shadowRoot || prevReply.threadContainer;
        const leftoverInline = deepAll("bili-comment-box", prevRoot).find(isBoxVisible);
        if (leftoverInline) {
          const prevCancel = deepAll(
            "[data-cancel-reply], .cancel-reply, .reply-cancel, button, bili-text-button",
            leftoverInline.shadowRoot || leftoverInline
          ).find(isNativeCancelButton);
          if (prevCancel) {
            prevCancel.click();
          } else if (prevReply.replyButton?.isConnected) {
            prevReply.replyButton.click();
          }
        }
      }
      const observed = inspectNativeReplyState(mounted.host, { deepAll });
      activeReply = {
        commentId: String(commentId || ""),
        rpid: String(rpid || observed.targetRpid || ""),
        name: String(name || observed.targetName || ""),
        snippet: String(snippet || "").slice(0, 80),
        threadContainer,
        replyButton,
        targetConfirmed: observed.hasActiveTarget
      };
      cancelConfirmed = false;
      cancelUnconfirmed = false;
      if (observed.hasActiveTarget) {
        sendBlocked = false;
      }
      bindReplyListeners();
      skinNative(mounted.host);
      updateDockUi();
      focusBoxInput(observed.inlineBox || observed.topBox);
      emitTargetChange("enter-reply", { delegatedCount, activeReply, nativeState: observed });
      return {
        ok: true,
        reused: false,
        delegatedCount,
        activeReply,
        nativeState: observed
      };
    }
    function cancelReply() {
      clearCancelTimer();
      if (!mounted) {
        return { ok: true, confirmed: !sendBlocked, alreadyClear: true, delegatedCount: 0, sendBlocked };
      }
      const before = inspectNativeReplyState(mounted.host, { deepAll });
      const hasMarkers = HOST_REPLY_ATTRS.some((a) => mounted.host.hasAttribute?.(a)) || THREAD_REPLY_ATTRS.some((a) => deepAll(`[${a}]`, mounted.host.shadowRoot || mounted.host).length > 0);
      if (!activeReply && !before.hasActiveTarget && !hasMarkers) {
        return {
          ok: true,
          confirmed: !sendBlocked,
          alreadyClear: true,
          delegatedCount: 0,
          sendBlocked,
          nativeState: before
        };
      }
      const prevReply = activeReply;
      activeReply = null;
      lastPublishUiState = null;
      clearTrackedListeners(replyListeners);
      clearReplyAttributes(mounted.host);
      pruneDisconnectedEditorListeners();
      let delegated = 0;
      let mechanism = "none";
      if (before.nativeCancelBtn?.isConnected) {
        before.nativeCancelBtn.click();
        delegated = 1;
        cancelDelegationCount += 1;
        mechanism = "native-cancel-button";
      } else if (before.inlineBox || before.activeReplyBtn) {
        const toggleBtn = before.activeReplyBtn?.isConnected ? before.activeReplyBtn : prevReply?.replyButton?.isConnected ? prevReply.replyButton : null;
        if (toggleBtn) {
          toggleBtn.click();
          delegated = 1;
          cancelDelegationCount += 1;
          mechanism = "native-reply-toggle";
        }
      }
      const after = inspectNativeReplyState(mounted.host, { deepAll });
      pruneDisconnectedEditorListeners();
      if (before.hasActiveTarget && !after.hasActiveTarget) {
        cancelConfirmed = true;
        cancelUnconfirmed = false;
        sendBlocked = false;
        skinNative(mounted.host);
        updateDockUi();
        focusBoxInput(after.topBox || after.inlineBox);
        lastCancelResult = {
          ok: true,
          confirmed: true,
          alreadyClear: false,
          mechanism,
          delegatedCount: delegated,
          sendBlocked: false,
          nativeState: after
        };
        emitTargetChange("cancel-confirmed", lastCancelResult);
        return lastCancelResult;
      }
      if (before.hasActiveTarget && after.hasActiveTarget && delegated > 0) {
        sendBlocked = true;
        cancelConfirmed = false;
        cancelUnconfirmed = false;
        skinNative(mounted.host);
        updateDockUi();
        const checkHost = mounted.host;
        cancelConfirmTimer = win.setTimeout?.(() => {
          cancelConfirmTimer = 0;
          if (!mounted || mounted.host !== checkHost) return;
          const settled = inspectNativeReplyState(mounted.host, { deepAll });
          if (!settled.hasActiveTarget) {
            cancelConfirmed = true;
            cancelUnconfirmed = false;
            sendBlocked = false;
            lastCancelResult = {
              ok: true,
              confirmed: true,
              alreadyClear: false,
              mechanism,
              delegatedCount: delegated,
              sendBlocked: false,
              nativeState: settled
            };
            skinNative(mounted.host);
            updateDockUi();
            focusBoxInput(settled.topBox);
            emitTargetChange("cancel-confirmed-async", lastCancelResult);
          } else {
            cancelConfirmed = false;
            cancelUnconfirmed = true;
            sendBlocked = true;
            lastCancelResult = {
              ok: false,
              confirmed: false,
              alreadyClear: false,
              mechanism,
              delegatedCount: delegated,
              sendBlocked: true,
              nativeState: settled
            };
            skinNative(mounted.host);
            updateDockUi();
            emitTargetChange("cancel-unconfirmed", lastCancelResult);
          }
        }, 120) || 0;
        lastCancelResult = {
          ok: false,
          confirmed: false,
          pending: true,
          alreadyClear: false,
          mechanism,
          delegatedCount: delegated,
          sendBlocked: true,
          nativeState: after
        };
        return lastCancelResult;
      }
      cancelConfirmed = false;
      cancelUnconfirmed = true;
      sendBlocked = true;
      skinNative(mounted.host);
      updateDockUi();
      lastCancelResult = {
        ok: false,
        confirmed: false,
        alreadyClear: false,
        mechanism,
        delegatedCount: delegated,
        sendBlocked: true,
        nativeState: after
      };
      emitTargetChange("cancel-unconfirmed", lastCancelResult);
      return lastCancelResult;
    }
    function confirmReplyTarget() {
      if (!mounted) {
        return { matches: false, expected: activeReply, nativeState: null };
      }
      const nativeState = inspectNativeReplyState(mounted.host, { deepAll });
      if (!activeReply) {
        return { matches: !nativeState.hasActiveTarget, expected: null, nativeState };
      }
      const matches = nativeState.hasActiveTarget && (!activeReply.rpid || !nativeState.targetRpid || activeReply.rpid === nativeState.targetRpid) && (!activeReply.name || !nativeState.targetName || activeReply.name === nativeState.targetName);
      return { matches, expected: { ...activeReply }, nativeState };
    }
    function subscribeTargetChange(fn) {
      if (typeof fn !== "function") return () => {
      };
      targetChangeListeners.add(fn);
      return () => {
        targetChangeListeners.delete(fn);
      };
    }
    function release({ reason = "release" } = {}) {
      clearCancelTimer();
      clearWaitingDock();
      clearTrackedListeners(replyListeners);
      clearTrackedListeners(editorListeners);
      targetChangeListeners.clear();
      lastPublishUiState = null;
      if (!mounted) {
        activeReply = null;
        cancelConfirmed = false;
        cancelUnconfirmed = false;
        sendBlocked = false;
        return { released: false, reason, restoredToOrigin: false, parentReplaced: lastParentReplaced };
      }
      const record = mounted;
      mounted = null;
      activeReply = null;
      cancelConfirmed = false;
      cancelUnconfirmed = false;
      sendBlocked = false;
      const { host, anchor, origParent, origNextSibling, origStyle, styles, dock, panel, attrs, nodes } = record;
      const dockHadFocus = Boolean(doc?.activeElement && dock?.contains?.(doc.activeElement));
      for (const node of nodes) {
        try {
          node.remove?.();
        } catch {
        }
      }
      for (const [node, before] of attrs) {
        for (const [name, value] of before) {
          try {
            if (value === null) node.removeAttribute?.(name);
            else node.setAttribute?.(name, value);
          } catch {
          }
        }
      }
      for (const s of styles) {
        try {
          s.remove?.();
        } catch {
        }
      }
      for (const tool of deepAll(".bilishu-editor-tool", host.shadowRoot || host)) {
        tool.remove?.();
      }
      for (const s of deepAll("style[data-bilishu-editor]", host.shadowRoot || host)) {
        s.remove?.();
      }
      clearReplyAttributes(host);
      host.removeAttribute?.("data-dingbili-send-blocked");
      if (origStyle == null) host.removeAttribute?.("style");
      else host.setAttribute?.("style", origStyle);
      const strayHost = [...doc?.querySelectorAll?.("bili-comments") || []].find((el) => el !== host);
      let restoredToOrigin = false;
      let parentReplaced = false;
      if (strayHost) {
        parentReplaced = true;
        parentReplacedCount += 1;
        if (host.isConnected) host.remove?.();
      } else if (anchor?.isConnected) {
        try {
          anchor.replaceWith(host);
          restoredToOrigin = true;
        } catch {
          restoredToOrigin = false;
        }
      } else if (origParent?.isConnected) {
        try {
          origParent.insertBefore(host, origNextSibling?.parentNode === origParent ? origNextSibling : null);
          restoredToOrigin = true;
        } catch {
          restoredToOrigin = false;
        }
      } else {
        parentReplaced = true;
        parentReplacedCount += 1;
        if (host.isConnected) host.remove?.();
      }
      if (anchor?.isConnected) anchor.remove?.();
      if (dock?.isConnected) dock.remove?.();
      panel?.classList?.remove?.("im-has-native-editor");
      lastParentReplaced = parentReplaced;
      if (dockHadFocus && restoredToOrigin && host.isConnected) {
        const box = deepAll("bili-comment-box", host.shadowRoot || host)[0];
        focusBoxInput(box);
      }
      onStateChange?.(getState());
      return { released: true, reason, restoredToOrigin, parentReplaced };
    }
    function getState() {
      const liveNative = mounted ? inspectNativeReplyState(mounted.host, { deepAll }) : null;
      const injectedStyleCount = mounted ? deepAll("style[data-bilishu-editor]", mounted.host.shadowRoot || mounted.host).length : 0;
      const injectedToolCount = mounted ? deepAll(".bilishu-editor-tool", mounted.host.shadowRoot || mounted.host).length : 0;
      return {
        borrowed: Boolean(mounted),
        waiting: Boolean(waitingDock?.isConnected),
        key: mounted ? mounted.key : "",
        anchorConnected: Boolean(mounted?.anchor?.isConnected),
        parentReplaced: lastParentReplaced,
        parentReplacedCount,
        activeReply: activeReply ? { commentId: activeReply.commentId, rpid: activeReply.rpid, name: activeReply.name, snippet: activeReply.snippet, targetConfirmed: activeReply.targetConfirmed } : null,
        nativeState: liveNative ? {
          hasActiveTarget: liveNative.hasActiveTarget,
          mode: liveNative.mode,
          targetRpid: liveNative.targetRpid,
          targetName: liveNative.targetName,
          quotePreviewText: liveNative.quotePreviewText,
          draftText: liveNative.draftText,
          signals: liveNative.signals
        } : null,
        cancelConfirmed,
        cancelUnconfirmed,
        sendBlocked,
        targetListenerCount: replyListeners.length,
        editorListenerCount: editorListeners.length,
        targetChangeSubscriberCount: targetChangeListeners.size,
        injectedStyleCount,
        injectedToolCount,
        cancelDelegationCount,
        lastCancelResult: lastCancelResult ? { ...lastCancelResult, nativeState: void 0 } : null
      };
    }
    return Object.freeze({
      mount,
      enterReplyTarget,
      cancelReply,
      confirmReplyTarget,
      subscribeTargetChange,
      setPublishStatus,
      release,
      getState,
      inspectNativeState: () => inspectNativeReplyState(mounted?.host || null, { deepAll })
    });
  }

  // src/sites/bilibili/comments-manager.js
  var PAGINATION_STATUSES = Object.freeze(["idle", "loading", "done", "error", "timeout"]);
  var PUBLISH_STATUSES = Object.freeze(["confirmed", "pending", "failed", "rejected", "blocked"]);
  var IDENTITY_CONFIDENCE = Object.freeze(["rpid", "host-only", "ambiguous"]);
  var DEFAULT_PAGINATION_TIMEOUT_MS = 5e3;
  var DEFAULT_PUBLISH_TIMEOUT_MS = 5e3;
  var ROOT_COMMENT_SELECTOR = "bili-comment-renderer, .reply-item";
  var SUB_COMMENT_SELECTOR = "bili-comment-reply-renderer, .sub-reply-item";
  var THREAD_CONTAINER_SELECTOR = "bili-comment-thread-renderer, .reply-item";
  var SHELL_IGNORE_SELECTOR = ".im-chat-panel, .dingbili-theme-shell";
  var ROOT_CONTROL_SELECTOR = "[data-load-more-root], .load-more-comments, #continuations button, #continuations bili-text-button, .bottom-page .next, .reply-page-root .next";
  var SUB_CONTROL_SELECTOR = "#view-more bili-text-button, #view-more button, .view-more .view-more-btn, [data-load-more-sub], #pagination-body bili-text-button, #pagination-body button, .reply-page .next";
  var globalHostIdMap = /* @__PURE__ */ new WeakMap();
  var globalHostIdSeq = 0;
  function defaultDeepQueryAll(selector, root) {
    const out = [];
    if (!root?.querySelectorAll) return out;
    for (const el of root.querySelectorAll(selector)) out.push(el);
    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) out.push(...defaultDeepQueryAll(selector, el.shadowRoot));
    }
    return out;
  }
  function getStableHostId(element) {
    if (!element || typeof element !== "object") return "";
    let id = globalHostIdMap.get(element);
    if (!id) {
      globalHostIdSeq += 1;
      id = `host-${globalHostIdSeq}`;
      globalHostIdMap.set(element, id);
    }
    return id;
  }
  function safeCommentImage(src) {
    const raw = String(src || "").trim();
    if (!raw) return "";
    if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml)(;|,)/i.test(raw)) {
      return raw;
    }
    return safeImage(raw);
  }
  function isElementVisibleAndEnabled(el) {
    if (!el || el.isConnected === false || el.hidden || el.disabled) return false;
    if (el.hasAttribute?.("disabled") || el.getAttribute?.("aria-disabled") === "true") return false;
    if (el.getAttribute?.("aria-hidden") === "true") return false;
    if (el.classList?.contains?.("disabled")) return false;
    if (el.style?.display === "none" || el.style?.visibility === "hidden") return false;
    return true;
  }
  function isInsideShell(el) {
    if (!el?.closest) return false;
    if (el.closest("bili-comments, .im-native-comment-slot")) return false;
    return Boolean(el.closest(SHELL_IGNORE_SELECTOR));
  }
  function isInsideThread(el) {
    let cur = el;
    while (cur) {
      if (cur.matches?.("bili-comment-thread-renderer, #replies, .sub-reply-list")) return true;
      cur = cur.parentElement || cur.getRootNode?.()?.host || null;
    }
    return false;
  }
  function findOwningThreadContainer(el) {
    let cur = el;
    while (cur) {
      if (cur.matches?.(THREAD_CONTAINER_SELECTOR)) return cur;
      cur = cur.parentElement || cur.getRootNode?.()?.host || null;
    }
    return el || null;
  }
  function isEmojiImgNode(node) {
    if (!node || node.tagName !== "IMG") return false;
    const alt = String(node.getAttribute?.("alt") || "").trim();
    if (node.classList?.contains?.("emoji") || node.hasAttribute?.("data-emoji")) return true;
    if (/^\[[^[\]\s]{1,20}\]$/.test(alt)) return true;
    const src = String(node.getAttribute?.("src") || node.src || "");
    if (/\/bfs\/emote\//i.test(src)) return true;
    return false;
  }
  function walkBodyTextAndEmojis(node, outText, outEmojis) {
    if (!node) return;
    if (node.nodeType === 3) {
      const val = String(node.textContent || "");
      outText.push(val);
      const matches = val.match(/\[[^[\]\s]{1,20}\]/g);
      if (matches) {
        for (const token of matches) outEmojis.push(token);
      }
      return;
    }
    if (node.nodeType !== 1) return;
    if (node.tagName === "IMG") {
      const alt = String(node.getAttribute?.("alt") || "").trim();
      if (alt) {
        outText.push(alt);
        if (isEmojiImgNode(node)) {
          outEmojis.push(alt);
        }
      }
      return;
    }
    if (node.tagName === "BR") {
      outText.push("\n");
      return;
    }
    if (node.hasAttribute?.("data-emoji") && (!node.childNodes || node.childNodes.length === 0)) {
      const token = String(node.getAttribute("data-emoji") || node.textContent || "").trim();
      if (token) {
        outText.push(token);
        outEmojis.push(token);
      }
      return;
    }
    const root = node.shadowRoot || node;
    const children = root.childNodes || [];
    if (children.length === 0) {
      const val = String(node.textContent || "");
      if (val) {
        outText.push(val);
        const matches = val.match(/\[[^[\]\s]{1,20}\]/g);
        if (matches) {
          for (const token of matches) outEmojis.push(token);
        }
      }
      return;
    }
    for (const child of children) {
      walkBodyTextAndEmojis(child, outText, outEmojis);
    }
  }
  function extractEmojiTokens(bodyElement, fallbackText = "") {
    const textParts = [];
    const emojiTokens = [];
    if (bodyElement) {
      walkBodyTextAndEmojis(bodyElement, textParts, emojiTokens);
    } else if (fallbackText) {
      const raw = String(fallbackText);
      textParts.push(raw);
      const matches = raw.match(/\[[^[\]\s]{1,20}\]/g);
      if (matches) {
        for (const token of matches) emojiTokens.push(token);
      }
    }
    return {
      text: textParts.join("").trim(),
      emojis: emojiTokens
    };
  }
  function extractCommentImages(commentEl, { deepQueryAll = defaultDeepQueryAll } = {}) {
    if (!commentEl) return [];
    const root = commentEl.shadowRoot || commentEl;
    const seen = /* @__PURE__ */ new Set();
    const images = [];
    const pushImg = (img) => {
      if (!img || isEmojiImgNode(img)) return;
      if (img.closest?.("#user-avatar, .user-avatar, .sub-user-avatar")) return;
      if (commentEl.matches?.(".reply-item") && img.closest?.(".sub-reply-list, .sub-reply-item")) return;
      const url = safeCommentImage(img.getAttribute?.("src") || img.src || img.getAttribute?.("data-src") || "");
      if (url && !seen.has(url)) {
        seen.add(url);
        images.push(url);
      }
    };
    for (const picHost of deepQueryAll(
      "bili-comment-pictures-renderer, .comment-pictures, .reply-pictures, [data-comment-pictures]",
      root
    )) {
      if (commentEl.matches?.(".reply-item") && picHost.closest?.(".sub-reply-list, .sub-reply-item")) continue;
      for (const img of deepQueryAll("img", picHost.shadowRoot || picHost)) {
        pushImg(img);
      }
    }
    for (const img of deepQueryAll("img[data-comment-image], img.comment-image, img.reply-image", root)) {
      pushImg(img);
    }
    return images;
  }
  function parseHistoricalQuote(rawText = "", explicitQuoteText = "") {
    const text2 = String(rawText || "").trim();
    const domQuote = String(explicitQuoteText || "").trim();
    const match = text2.match(/^(回复\s*@?([^:：\n]+?)\s*[:：])\s*([\s\S]*)$/);
    if (!match && !domQuote) return null;
    if (match) {
      const rawPrefix = match[1];
      const targetName = match[2].trim();
      const bodyText = match[3].trim();
      return {
        rawPrefix,
        targetName,
        bodyText,
        quoteText: domQuote || rawPrefix,
        explicitDomQuote: Boolean(domQuote)
      };
    }
    const domMatch = domQuote.match(/^回复\s*@?([^:：\n]+?)(?:\s*[:：]|$)/);
    return {
      rawPrefix: domQuote,
      targetName: domMatch ? domMatch[1].trim() : "",
      bodyText: text2,
      quoteText: domQuote,
      explicitDomQuote: true
    };
  }
  function buildCommentKey({
    videoId: videoId2 = "",
    level = "root",
    rpid = "",
    rootRpid = "",
    rootKey = "",
    hostId = "",
    floorIndex = 0,
    replyIndex = 0
  } = {}) {
    const v = String(videoId2 || "").trim() || "unknown-video";
    const cleanRpid = String(rpid || "").trim();
    const cleanHostId = String(hostId || "").trim();
    if (level !== "sub") {
      if (cleanRpid) return `${v}:root:rpid:${cleanRpid}`;
      if (cleanHostId) return `${v}:root:host:${cleanHostId}`;
      return `${v}:root:pos:${floorIndex}`;
    }
    const cleanRootRpid = String(rootRpid || "").trim();
    let rootPart = "";
    if (cleanRootRpid) {
      rootPart = `rpid:${cleanRootRpid}`;
    } else if (rootKey) {
      const prefix = `${v}:root:`;
      rootPart = String(rootKey).startsWith(prefix) ? String(rootKey).slice(prefix.length) : String(rootKey);
    } else {
      rootPart = `floor:${floorIndex}`;
    }
    if (cleanRpid) return `${v}:sub:${rootPart}:rpid:${cleanRpid}`;
    if (cleanHostId) return `${v}:sub:${rootPart}:host:${cleanHostId}`;
    return `${v}:sub:${rootPart}:pos:${replyIndex}`;
  }
  function formatPaginationLabel(paginationState, { unit = "条", includeStatus = false } = {}) {
    const loaded = Math.max(0, Number(paginationState?.loadedCount) || 0);
    const hasKnownTotal = typeof paginationState?.knownTotal === "number" && Number.isFinite(paginationState.knownTotal) && paginationState.knownTotal >= 0;
    const base = hasKnownTotal ? `已加载 ${loaded} / ${paginationState.knownTotal} ${unit}` : `已加载 ${loaded} ${unit}`;
    if (!includeStatus) return base;
    const statusText = formatPaginationStatus(paginationState);
    return statusText ? `${base}（${statusText}）` : base;
  }
  function formatPaginationStatus(paginationState) {
    const status = paginationState?.status || "idle";
    if (status === "loading") return "加载中…";
    if (status === "done") return "已加载全部";
    if (status === "timeout") return "加载超时，可重试";
    if (status === "error") return paginationState?.errorReason ? `加载失败：${paginationState.errorReason}` : "加载失败，可重试";
    return "";
  }
  function readOwnAttr(el, names) {
    if (!el?.getAttribute) return "";
    for (const name of names) {
      const v = el.getAttribute(name);
      if (v != null && String(v).trim() !== "") return String(v).trim();
    }
    return "";
  }
  function parseNonNegativeInt(raw) {
    if (raw == null || raw === "") return null;
    if (typeof raw === "number") {
      return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : null;
    }
    const str = String(raw).trim();
    if (!str) return null;
    if (/^\d[\d,]*$/.test(str)) {
      const n = Number(str.replace(/,/g, ""));
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
    }
    return null;
  }
  function findOwnReplyButton(commentEl, { deepQueryAll = defaultDeepQueryAll } = {}) {
    if (!commentEl) return null;
    const root = commentEl.shadowRoot || commentEl;
    const isLegacyRoot = Boolean(commentEl.matches?.(".reply-item"));
    const filterOwn = (el) => {
      if (!el || !isElementVisibleAndEnabled(el)) return false;
      if (isInsideShell(el)) return false;
      if (isLegacyRoot && el.closest?.(".sub-reply-list, .sub-reply-item")) return false;
      if (commentEl.tagName === "BILI-COMMENT-RENDERER") {
        let cur = el;
        while (cur && cur !== root && cur !== commentEl) {
          if (cur.tagName === "BILI-COMMENT-REPLY-RENDERER") return false;
          cur = cur.parentElement || cur.getRootNode?.()?.host || null;
        }
      }
      return true;
    };
    const explicit = deepQueryAll('[data-reply-btn], [data-action="reply"], #reply button, #reply bili-text-button, .reply-btn', root).find(
      (el) => filterOwn(el)
    );
    if (explicit) return explicit;
    const byText = deepQueryAll("button, bili-text-button, #reply", root).find(
      (el) => filterOwn(el) && String(el.textContent || "").trim() === "回复"
    );
    return byText || null;
  }
  function queryFirstOwn(commentEl, selector, { deepQueryAll = defaultDeepQueryAll } = {}) {
    if (!commentEl) return null;
    const root = commentEl.shadowRoot || commentEl;
    const isLegacyRoot = Boolean(commentEl.matches?.(".reply-item"));
    const candidates = deepQueryAll(selector, root);
    for (const el of candidates) {
      if (isInsideShell(el)) continue;
      if (isLegacyRoot && el.closest?.(".sub-reply-list, .sub-reply-item")) continue;
      return el;
    }
    return null;
  }
  function findRootPaginationControl(host, { deepQueryAll = defaultDeepQueryAll } = {}) {
    if (!host) return null;
    const root = host.shadowRoot || host;
    const candidates = deepQueryAll(ROOT_CONTROL_SELECTOR, root);
    for (const el of candidates) {
      if (isInsideShell(el) || !isElementVisibleAndEnabled(el)) continue;
      if (isInsideThread(el)) continue;
      const text2 = String(el.textContent || "").trim();
      if (el.hasAttribute?.("data-load-more-root") || el.classList?.contains?.("load-more-comments") || el.classList?.contains?.("next") || /^(加载更多|查看更多|更多评论|下一页|下页)/.test(text2)) {
        return el;
      }
    }
    return null;
  }
  function findSubPaginationControl(threadContainer, { deepQueryAll = defaultDeepQueryAll } = {}) {
    if (!threadContainer) return null;
    const root = threadContainer.shadowRoot || threadContainer;
    const candidates = deepQueryAll(SUB_CONTROL_SELECTOR, root);
    for (const el of candidates) {
      if (isInsideShell(el) || !isElementVisibleAndEnabled(el)) continue;
      const text2 = String(el.textContent || "").trim();
      if (el.hasAttribute?.("data-load-more-sub") || el.closest?.("#view-more, .view-more") || /^(下一页|下页|查看更多|展开更多|加载更多|共\s*[\d,]+\s*条回复)/.test(text2)) {
        return el;
      }
    }
    return null;
  }
  function readRootHostMeta(host, { deepQueryAll = defaultDeepQueryAll } = {}) {
    if (!host) {
      return {
        knownTotal: null,
        hasMore: null,
        control: null,
        hasEndHint: false,
        errorReason: ""
      };
    }
    const root = host.shadowRoot || host;
    let knownTotal = parseNonNegativeInt(
      readOwnAttr(host, ["data-total-count", "data-comment-total", "data-root-total"])
    );
    if (knownTotal === null) {
      const countEl = deepQueryAll(
        "bili-comments-header-renderer #count, #comment-count, .total-reply, [data-comment-count]",
        root
      ).find((el) => !isInsideShell(el));
      if (countEl) {
        const attrCount = parseNonNegativeInt(countEl.getAttribute?.("data-comment-count"));
        if (attrCount !== null) {
          knownTotal = attrCount;
        } else {
          const txt = String(countEl.textContent || "").trim();
          const m = txt.match(/(?:共\s*)?([\d,]+)(?:\s*条评论)?/);
          if (m && !/[万亿kKmM+]/.test(txt)) {
            knownTotal = parseNonNegativeInt(m[1]);
          }
        }
      }
    }
    const control = findRootPaginationControl(host, { deepQueryAll });
    const explicitHasMore = readOwnAttr(host, ["data-has-more", "data-root-has-more"]);
    const explicitNoMore = readOwnAttr(host, ["data-no-more", "data-comments-end"]);
    let hasEndHint = explicitHasMore === "false" || explicitHasMore === "0" || explicitNoMore === "1" || explicitNoMore === "true";
    if (!hasEndHint) {
      const endEl = deepQueryAll('[data-comments-end="1"], .reply-end, #end, #continuations div, #continuations span, #continuations p, div, span, p', root).find(
        (el) => {
          if (isInsideShell(el) || el.hidden || el.style?.display === "none") return false;
          if (isInsideThread(el)) return false;
          if (el.getAttribute?.("data-comments-end") === "1" || el.classList?.contains?.("reply-end")) return true;
          if ((el.children?.length || 0) === 0) {
            const t = String(el.textContent || "").trim();
            return t === "没有更多评论" || t === "没有更多了";
          }
          return false;
        }
      );
      hasEndHint = Boolean(endEl);
    }
    let errorReason = readOwnAttr(host, ["data-comments-error", "data-root-error"]);
    if (!errorReason) {
      const errEl = deepQueryAll("[data-comments-error], .comment-load-error, .comments-error", root).find(
        (el) => !isInsideShell(el) && !isInsideThread(el) && !el.hidden && el.style?.display !== "none"
      );
      if (errEl) {
        errorReason = errEl.getAttribute?.("data-comments-error") || String(errEl.textContent || "").trim() || "host-error";
      }
    }
    let hasMore = null;
    if (hasEndHint) {
      hasMore = false;
    } else if (explicitHasMore === "true" || explicitHasMore === "1" || Boolean(control)) {
      hasMore = true;
    } else if (knownTotal === 0) {
      hasMore = false;
    }
    return {
      knownTotal,
      hasMore,
      control,
      hasEndHint,
      errorReason
    };
  }
  function readSubFloorMeta(threadContainer, subCount, { deepQueryAll = defaultDeepQueryAll } = {}) {
    if (!threadContainer) {
      return {
        knownTotal: null,
        hasMore: false,
        control: null,
        hasEndHint: false,
        errorReason: ""
      };
    }
    const root = threadContainer.shadowRoot || threadContainer;
    let knownTotal = parseNonNegativeInt(readOwnAttr(threadContainer, ["data-reply-total", "data-total-replies"]));
    if (knownTotal === null) {
      const viewMore = deepQueryAll("#view-more, .view-more, [data-reply-total]", root).find((el) => !isInsideShell(el));
      if (viewMore) {
        const attrVal = parseNonNegativeInt(viewMore.getAttribute?.("data-reply-total"));
        if (attrVal !== null) {
          knownTotal = attrVal;
        } else {
          const m = String(viewMore.textContent || "").match(/共\s*([\d,]+)\s*条回复/);
          if (m) knownTotal = parseNonNegativeInt(m[1]);
        }
      }
    }
    const control = findSubPaginationControl(threadContainer, { deepQueryAll });
    const explicitHasMore = readOwnAttr(threadContainer, ["data-sub-has-more", "data-has-more-replies"]);
    const explicitNoMore = readOwnAttr(threadContainer, ["data-no-more-replies", "data-sub-end"]);
    let hasEndHint = explicitHasMore === "false" || explicitHasMore === "0" || explicitNoMore === "1" || explicitNoMore === "true";
    if (!hasEndHint) {
      const endEl = deepQueryAll('[data-sub-end="1"], .sub-reply-end, #replies div, #replies span', root).find((el) => {
        if (isInsideShell(el) || el.hidden || el.style?.display === "none") return false;
        if (el.getAttribute?.("data-sub-end") === "1" || el.classList?.contains?.("sub-reply-end")) return true;
        if ((el.children?.length || 0) === 0 && String(el.textContent || "").trim() === "没有更多回复") return true;
        return false;
      });
      hasEndHint = Boolean(endEl);
    }
    let errorReason = readOwnAttr(threadContainer, ["data-sub-error", "data-replies-error"]);
    if (!errorReason) {
      const errEl = deepQueryAll("[data-sub-error], .sub-reply-error, .reply-load-error", root).find(
        (el) => !isInsideShell(el) && !el.hidden && el.style?.display !== "none"
      );
      if (errEl) {
        errorReason = errEl.getAttribute?.("data-sub-error") || String(errEl.textContent || "").trim() || "sub-host-error";
      }
    }
    let hasMore = null;
    if (hasEndHint) {
      hasMore = false;
    } else if (explicitHasMore === "true" || explicitHasMore === "1" || Boolean(control)) {
      hasMore = true;
    } else if (knownTotal !== null) {
      hasMore = subCount < knownTotal;
    } else {
      hasMore = false;
    }
    return {
      knownTotal,
      hasMore,
      control,
      hasEndHint,
      errorReason
    };
  }
  function extractSingleCommentElement(el, {
    videoId: videoId2 = "",
    isRoot = true,
    floorIndex = 0,
    replyIndex = null,
    rootRpid = "",
    rootKey = "",
    threadContainer = null,
    deepQueryAll = defaultDeepQueryAll,
    getHostId = getStableHostId
  } = {}) {
    if (!el || isInsideShell(el)) return null;
    const nameEl = queryFirstOwn(el, "#user-name, .user-name, .sub-user-name", { deepQueryAll });
    const authorName = String(nameEl?.textContent || "").trim();
    const bodyEl = queryFirstOwn(el, "#contents, #content, .reply-content, .sub-reply-content", { deepQueryAll });
    const quoteEl = queryFirstOwn(el, "[data-historical-quote], .historical-quote, .reply-quote, blockquote", { deepQueryAll });
    const images = extractCommentImages(el, { deepQueryAll });
    const { text: rawBodyText, emojis } = extractEmojiTokens(bodyEl);
    if (!authorName || !rawBodyText && images.length === 0) {
      return null;
    }
    const contentText = rawBodyText || "[图片]";
    const explicitQuoteText = quoteEl && !bodyEl?.contains?.(quoteEl) ? String(quoteEl.textContent || "").trim() : "";
    const historicalQuote = parseHistoricalQuote(rawBodyText, explicitQuoteText);
    const bodyText = historicalQuote ? historicalQuote.bodyText : contentText;
    const container = threadContainer || findOwningThreadContainer(el);
    let rpid = readOwnAttr(el, ["rpid", "data-rpid", "data-id"]);
    if (!rpid && isRoot && container && container !== el) {
      rpid = readOwnAttr(container, ["rpid", "data-rpid", "data-root-rpid"]);
    }
    const resolvedRootRpid = isRoot ? rpid : readOwnAttr(el, ["data-root-rpid", "root-rpid"]) || String(rootRpid || "").trim();
    const parentRpid = isRoot ? "" : readOwnAttr(el, ["data-parent-rpid", "parent-rpid", "data-reply-parent-rpid", "data-target-rpid"]);
    const hostId = getHostId(el);
    const replyButton = findOwnReplyButton(el, { deepQueryAll });
    const explicitAmbiguous = el.getAttribute?.("data-ambiguous") === "1" || el.getAttribute?.("data-identity-ambiguous") === "true";
    let identityConfidence = "ambiguous";
    if (!explicitAmbiguous) {
      if (rpid) {
        identityConfidence = "rpid";
      } else if (hostId && replyButton) {
        identityConfidence = "host-only";
      }
    }
    const commentKey = buildCommentKey({
      videoId: videoId2,
      level: isRoot ? "root" : "sub",
      rpid,
      rootRpid: resolvedRootRpid,
      rootKey,
      hostId,
      floorIndex,
      replyIndex: replyIndex ?? 0
    });
    const avatarContainer = queryFirstOwn(el, "#user-avatar, .user-avatar", { deepQueryAll });
    const avatarImg = avatarContainer ? queryFirstOwn(avatarContainer, "img", { deepQueryAll }) : null;
    const profileLink = nameEl?.tagName === "A" ? nameEl : nameEl?.querySelector?.("a") || avatarContainer;
    const profileHref = String(profileLink?.getAttribute?.("href") || profileLink?.href || "").trim();
    const handleMatch = profileHref.match(/space\.bilibili\.com\/(\d+)/);
    const timeEl = queryFirstOwn(el, "#pubdate, .reply-time, .sub-reply-time", { deepQueryAll });
    return {
      videoId: String(videoId2 || "").trim(),
      commentKey,
      id: commentKey,
      rpid,
      rootRpid: resolvedRootRpid,
      parentRpid,
      rootKey: isRoot ? commentKey : String(rootKey || ""),
      floorIndex,
      replyIndex: isRoot ? null : replyIndex,
      isRoot,
      isComment: true,
      authorName,
      authorHandle: handleMatch ? handleMatch[1] : "",
      profileHref,
      avatar: safeCommentImage(avatarImg?.getAttribute?.("src") || avatarImg?.src || ""),
      time: String(timeEl?.textContent || "").trim(),
      contentText,
      bodyText,
      images,
      emojis,
      historicalQuote,
      hostElement: el,
      threadContainer: container,
      replyButton,
      hostId,
      identityConfidence,
      domConnected: el.isConnected !== false,
      recycled: false
    };
  }
  function extractCommentRecordsFromHost(host, { videoId: videoId2 = "", deepQueryAll = defaultDeepQueryAll, getHostId = getStableHostId } = {}) {
    const cleanVideoId = String(videoId2 || "").trim();
    const roots = [];
    const subRepliesByRootKey = /* @__PURE__ */ new Map();
    const allRecords = [];
    const seenRootKeys = /* @__PURE__ */ new Set();
    if (!host) {
      return {
        videoId: cleanVideoId,
        roots,
        subRepliesByRootKey,
        allRecords,
        rootMeta: readRootHostMeta(null, { deepQueryAll })
      };
    }
    const scanRoot = host.shadowRoot || host;
    const rootElements = deepQueryAll(ROOT_COMMENT_SELECTOR, scanRoot);
    let floorIdx = 0;
    for (const rootEl of rootElements) {
      if (isInsideShell(rootEl) || rootEl.matches?.(".sub-reply-item")) continue;
      const container = findOwningThreadContainer(rootEl);
      const rootRecord = extractSingleCommentElement(rootEl, {
        videoId: cleanVideoId,
        isRoot: true,
        floorIndex: floorIdx,
        threadContainer: container,
        deepQueryAll,
        getHostId
      });
      if (!rootRecord) continue;
      if (seenRootKeys.has(rootRecord.commentKey)) continue;
      seenRootKeys.add(rootRecord.commentKey);
      const subRoot = container?.shadowRoot || container;
      const subElements = subRoot ? deepQueryAll(SUB_COMMENT_SELECTOR, subRoot) : [];
      const subList = [];
      const seenSubKeys = /* @__PURE__ */ new Set();
      let subIdx = 0;
      for (const subEl of subElements) {
        if (isInsideShell(subEl) || subEl === rootEl) continue;
        const subRecord = extractSingleCommentElement(subEl, {
          videoId: cleanVideoId,
          isRoot: false,
          floorIndex: floorIdx,
          replyIndex: subIdx,
          rootRpid: rootRecord.rpid,
          rootKey: rootRecord.commentKey,
          threadContainer: container,
          deepQueryAll,
          getHostId
        });
        if (!subRecord) continue;
        if (seenSubKeys.has(subRecord.commentKey)) continue;
        seenSubKeys.add(subRecord.commentKey);
        subList.push(subRecord);
        subIdx += 1;
      }
      const subMeta = readSubFloorMeta(container, subList.length, { deepQueryAll });
      rootRecord.subReplies = subList;
      rootRecord.subMeta = subMeta;
      roots.push(rootRecord);
      subRepliesByRootKey.set(rootRecord.commentKey, subList);
      allRecords.push(rootRecord, ...subList);
      floorIdx += 1;
    }
    const rootMeta = readRootHostMeta(host, { deepQueryAll });
    if (rootMeta.hasMore === null && rootMeta.knownTotal !== null && roots.length < rootMeta.knownTotal) {
      rootMeta.hasMore = true;
    }
    const replyBtnOwners = /* @__PURE__ */ new Map();
    for (const rec of allRecords) {
      if (!rec.replyButton) continue;
      const owners = replyBtnOwners.get(rec.replyButton) || [];
      owners.push(rec);
      replyBtnOwners.set(rec.replyButton, owners);
    }
    for (const owners of replyBtnOwners.values()) {
      if (owners.length > 1) {
        for (const rec of owners) {
          if (!rec.rpid) rec.identityConfidence = "ambiguous";
        }
      }
    }
    return {
      videoId: cleanVideoId,
      roots,
      subRepliesByRootKey,
      allRecords,
      rootMeta
    };
  }
  function createInitialPaginationState() {
    return {
      status: "idle",
      loadedCount: 0,
      knownTotal: null,
      hasMore: null,
      pageCount: 0,
      actionCount: 0,
      retryCount: 0,
      errorReason: ""
    };
  }
  function clonePaginationState(state) {
    if (!state) return createInitialPaginationState();
    return {
      status: state.status,
      loadedCount: state.loadedCount,
      knownTotal: state.knownTotal,
      hasMore: state.hasMore,
      pageCount: state.pageCount,
      actionCount: state.actionCount,
      retryCount: state.retryCount,
      errorReason: state.errorReason
    };
  }
  function cloneCommentRecord(rec) {
    if (!rec) return null;
    return {
      ...rec,
      images: [...rec.images || []],
      emojis: [...rec.emojis || []],
      historicalQuote: rec.historicalQuote ? { ...rec.historicalQuote } : null
    };
  }
  function findNativePublishButton(box, deepQueryAll) {
    if (!box) return null;
    const root = box.shadowRoot || box;
    const explicit = deepQueryAll("#pub button, #pub bili-text-button, [data-pub-btn]", root).find(
      (el) => !isInsideShell(el) && el.isConnected !== false
    );
    if (explicit) return explicit;
    return deepQueryAll("button, bili-text-button", root).find((el) => {
      if (isInsideShell(el) || el.isConnected === false) return false;
      const t = String(el.textContent || "").trim();
      return t === "发布" || t === "发送";
    }) || null;
  }
  function createCommentsManager({
    doc = typeof document !== "undefined" ? document : null,
    win = typeof window !== "undefined" ? window : globalThis,
    deepQueryAll = defaultDeepQueryAll,
    editorController = null,
    defaultTimeoutMs = DEFAULT_PAGINATION_TIMEOUT_MS,
    publishTimeoutMs = DEFAULT_PUBLISH_TIMEOUT_MS,
    getHost = null
  } = {}) {
    let boundEditorController = editorController || null;
    let sessionToken = 1;
    let videoToken = 0;
    let floorToken = 0;
    let activeVideoId = "";
    let activeFloorKey = "";
    let publishInFlight = false;
    const videoBuckets = /* @__PURE__ */ new Map();
    const activeTimers = /* @__PURE__ */ new Set();
    const activeFlightAborters = /* @__PURE__ */ new Set();
    const metrics = {
      scanCount: 0,
      staleCallbackDiscardCount: 0,
      dedupHitCount: 0,
      recycledPreservedCount: 0,
      publishAttemptCount: 0,
      publishConfirmedCount: 0,
      publishBlockedCount: 0,
      publishFailedCount: 0,
      publishRejectedCount: 0
    };
    function resolveHost(explicitHost = null) {
      if (explicitHost) return explicitHost;
      if (typeof getHost === "function") return getHost() || null;
      return doc?.querySelector?.("bili-comments") || null;
    }
    function scheduleTimer(fn, ms) {
      const setT = win?.setTimeout || globalThis.setTimeout;
      const clearT = win?.clearTimeout || globalThis.clearTimeout;
      let id = null;
      const cancel = () => {
        if (id !== null) {
          clearT(id);
          id = null;
          activeTimers.delete(cancel);
        }
      };
      id = setT(() => {
        id = null;
        activeTimers.delete(cancel);
        fn();
      }, ms);
      activeTimers.add(cancel);
      return cancel;
    }
    function cancelAllTimers() {
      for (const cancel of [...activeTimers]) {
        try {
          cancel();
        } catch {
        }
      }
      activeTimers.clear();
    }
    function abortStaleFlights() {
      for (const checkAndAbort of [...activeFlightAborters]) {
        try {
          checkAndAbort();
        } catch {
        }
      }
    }
    function createVideoBucket(videoId2) {
      return {
        videoId: videoId2,
        rootOrder: [],
        rootsByKey: /* @__PURE__ */ new Map(),
        subOrderByRoot: /* @__PURE__ */ new Map(),
        subsByKey: /* @__PURE__ */ new Map(),
        allByKey: /* @__PURE__ */ new Map(),
        mainPagination: createInitialPaginationState(),
        subPagination: /* @__PURE__ */ new Map(),
        inFlightMain: null,
        inFlightSub: /* @__PURE__ */ new Map(),
        activeReplyTarget: null,
        draftText: "",
        lastPublishResult: null,
        rootHadControl: false,
        subHadControl: /* @__PURE__ */ new Set()
      };
    }
    function getOrCreateBucket(videoId2) {
      const key = String(videoId2 || activeVideoId || "").trim();
      if (!key) return null;
      let bucket = videoBuckets.get(key);
      if (!bucket) {
        bucket = createVideoBucket(key);
        videoBuckets.set(key, bucket);
      }
      return bucket;
    }
    function getBucket(videoId2 = activeVideoId) {
      const key = String(videoId2 || activeVideoId || "").trim();
      return key ? videoBuckets.get(key) || null : null;
    }
    function getTokens() {
      return {
        sessionToken,
        videoToken,
        floorToken,
        activeVideoId,
        activeFloorKey
      };
    }
    function isTokenCurrent(expected = {}) {
      if (expected.sessionToken !== void 0 && expected.sessionToken !== sessionToken) return false;
      if (expected.videoToken !== void 0 && expected.videoToken !== videoToken) return false;
      if (expected.floorToken !== void 0 && expected.floorToken !== floorToken) return false;
      if (expected.videoId !== void 0 && String(expected.videoId).trim() !== activeVideoId) return false;
      return true;
    }
    function isStale(reqSessionToken, reqVideoToken, reqFloorToken = void 0) {
      if (reqSessionToken !== sessionToken) return true;
      if (reqVideoToken !== videoToken) return true;
      if (reqFloorToken !== void 0 && reqFloorToken !== floorToken) return true;
      return false;
    }
    function clearHostReplyMarkers(host) {
      if (!host) return;
      for (const attr of HOST_REPLY_ATTRS) host.removeAttribute?.(attr);
      const root = host.shadowRoot || host;
      for (const attr of THREAD_REPLY_ATTRS) {
        for (const el of deepQueryAll(`[${attr}]`, root)) {
          el.removeAttribute?.(attr);
        }
      }
    }
    function setActiveVideo(nextVideoId, { editorController: ctrl = null, preserveCache = true } = {}) {
      const cleanId = String(nextVideoId || "").trim();
      if (cleanId && cleanId === activeVideoId && videoToken > 0) {
        return { changed: false, ...getTokens() };
      }
      const prevBucket = getBucket(activeVideoId);
      if (prevBucket) {
        prevBucket.activeReplyTarget = null;
        prevBucket.inFlightMain = null;
        prevBucket.inFlightSub.clear();
        if (prevBucket.mainPagination.status === "loading") {
          prevBucket.mainPagination.status = "idle";
        }
        for (const subPg of prevBucket.subPagination.values()) {
          if (subPg.status === "loading") subPg.status = "idle";
        }
      }
      const activeCtrl = ctrl || boundEditorController;
      if (activeCtrl) {
        try {
          const st = activeCtrl.getState?.();
          if (st?.borrowed && (st?.activeReply || st?.nativeState?.hasActiveTarget)) {
            activeCtrl.cancelReply?.();
          }
        } catch {
        }
      }
      const host = resolveHost();
      if (host && activeVideoId && cleanId !== activeVideoId) {
        clearHostReplyMarkers(host);
      }
      publishInFlight = false;
      videoToken += 1;
      floorToken += 1;
      activeVideoId = cleanId;
      activeFloorKey = "";
      abortStaleFlights();
      cancelAllTimers();
      if (cleanId) {
        if (!preserveCache || !videoBuckets.has(cleanId)) {
          videoBuckets.set(cleanId, createVideoBucket(cleanId));
        }
      }
      return { changed: true, ...getTokens() };
    }
    function resetSession({ editorController: ctrl = null, clearCache = true, releaseEditor = false } = {}) {
      const activeCtrl = ctrl || boundEditorController;
      if (activeCtrl) {
        try {
          if (releaseEditor) {
            activeCtrl.release?.({ reason: "comments-session-reset" });
          } else if (activeCtrl.getState?.()?.borrowed) {
            activeCtrl.cancelReply?.();
          }
        } catch {
        }
      }
      const host = resolveHost();
      if (host) clearHostReplyMarkers(host);
      publishInFlight = false;
      sessionToken += 1;
      videoToken += 1;
      floorToken += 1;
      activeVideoId = "";
      activeFloorKey = "";
      abortStaleFlights();
      cancelAllTimers();
      if (clearCache) {
        videoBuckets.clear();
      } else {
        for (const bucket of videoBuckets.values()) {
          bucket.activeReplyTarget = null;
          bucket.inFlightMain = null;
          bucket.inFlightSub.clear();
        }
      }
      return getTokens();
    }
    function resetPreviousFloorLoading(prevFloorKey) {
      if (!prevFloorKey) return;
      const bucket = getBucket(activeVideoId);
      if (!bucket) return;
      const subPg = bucket.subPagination.get(prevFloorKey);
      if (subPg && subPg.status === "loading") {
        subPg.status = "idle";
      }
      bucket.inFlightSub.delete(prevFloorKey);
    }
    function setActiveFloor(commentKey) {
      const cleanKey = String(commentKey || "").trim();
      const prevKey = activeFloorKey;
      floorToken += 1;
      activeFloorKey = cleanKey;
      abortStaleFlights();
      if (prevKey && prevKey !== cleanKey) resetPreviousFloorLoading(prevKey);
      return getTokens();
    }
    function leaveFloor() {
      const prevKey = activeFloorKey;
      floorToken += 1;
      activeFloorKey = "";
      abortStaleFlights();
      resetPreviousFloorLoading(prevKey);
      return getTokens();
    }
    function bindEditorController(controller) {
      boundEditorController = controller || null;
    }
    function guardAsyncCallback(fn, tokens = null) {
      const captured = tokens ? {
        sessionToken: tokens.sessionToken ?? sessionToken,
        videoToken: tokens.videoToken ?? videoToken,
        floorToken: tokens.floorToken
      } : { sessionToken, videoToken };
      return (...args) => {
        if (isStale(captured.sessionToken, captured.videoToken, captured.floorToken)) {
          metrics.staleCallbackDiscardCount += 1;
          return { stale: true, applied: false, value: void 0 };
        }
        const value = typeof fn === "function" ? fn(...args) : void 0;
        return { stale: false, applied: true, value };
      };
    }
    async function runGuardedAsync(asyncFn, { scope = "video" } = {}) {
      const reqSessionToken = sessionToken;
      const reqVideoToken = videoToken;
      const reqFloorToken = scope === "floor" ? floorToken : void 0;
      try {
        const value = await asyncFn({
          sessionToken: reqSessionToken,
          videoToken: reqVideoToken,
          floorToken: reqFloorToken,
          isCurrent: () => !isStale(reqSessionToken, reqVideoToken, reqFloorToken)
        });
        if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
          metrics.staleCallbackDiscardCount += 1;
          return { ok: false, stale: true, discarded: true, value: void 0 };
        }
        return { ok: true, stale: false, discarded: false, value };
      } catch (err) {
        if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
          metrics.staleCallbackDiscardCount += 1;
          return { ok: false, stale: true, discarded: true, error: null };
        }
        return { ok: false, stale: false, discarded: false, error: err };
      }
    }
    function ensureSubPagination(bucket, rootKey) {
      let st = bucket.subPagination.get(rootKey);
      if (!st) {
        st = createInitialPaginationState();
        bucket.subPagination.set(rootKey, st);
      }
      return st;
    }
    function scanComments({ host = null, videoId: videoId2 = activeVideoId } = {}) {
      const cleanVideoId = String(videoId2 || activeVideoId || "").trim();
      if (!cleanVideoId) {
        return {
          videoId: "",
          roots: [],
          subRepliesByRootKey: /* @__PURE__ */ new Map(),
          mainPagination: createInitialPaginationState(),
          subPagination: {},
          stats: { addedRoots: 0, addedSubs: 0, recycledRoots: 0, recycledSubs: 0 }
        };
      }
      if (!activeVideoId) {
        setActiveVideo(cleanVideoId);
      }
      if (cleanVideoId !== activeVideoId) {
        metrics.staleCallbackDiscardCount += 1;
        return {
          videoId: cleanVideoId,
          stale: true,
          roots: [],
          subRepliesByRootKey: /* @__PURE__ */ new Map(),
          mainPagination: createInitialPaginationState(),
          subPagination: {},
          stats: { addedRoots: 0, addedSubs: 0, recycledRoots: 0, recycledSubs: 0 }
        };
      }
      const bucket = getOrCreateBucket(cleanVideoId);
      const resolvedHost = resolveHost(host);
      metrics.scanCount += 1;
      const extracted = extractCommentRecordsFromHost(resolvedHost, {
        videoId: cleanVideoId,
        deepQueryAll,
        getHostId: getStableHostId
      });
      const seenRootKeys = /* @__PURE__ */ new Set();
      let addedRoots = 0;
      let addedSubs = 0;
      for (const liveRoot of extracted.roots) {
        const rootKey = liveRoot.commentKey;
        seenRootKeys.add(rootKey);
        const existingRoot = bucket.rootsByKey.get(rootKey);
        let floorIndex;
        if (existingRoot) {
          floorIndex = existingRoot.floorIndex;
          metrics.dedupHitCount += 1;
        } else {
          floorIndex = bucket.rootOrder.length;
          bucket.rootOrder.push(rootKey);
          addedRoots += 1;
        }
        const storedRoot = {
          ...liveRoot,
          floorIndex,
          domConnected: Boolean(liveRoot.hostElement?.isConnected !== false),
          recycled: false
        };
        delete storedRoot.subReplies;
        delete storedRoot.subMeta;
        bucket.rootsByKey.set(rootKey, storedRoot);
        bucket.allByKey.set(rootKey, storedRoot);
        if (!bucket.subOrderByRoot.has(rootKey)) {
          bucket.subOrderByRoot.set(rootKey, []);
        }
        const subOrder = bucket.subOrderByRoot.get(rootKey);
        const seenSubKeys = /* @__PURE__ */ new Set();
        for (const liveSub of liveRoot.subReplies || []) {
          const subKey = liveSub.commentKey;
          seenSubKeys.add(subKey);
          const existingSub = bucket.subsByKey.get(subKey);
          let replyIndex;
          if (existingSub) {
            replyIndex = existingSub.replyIndex;
            metrics.dedupHitCount += 1;
          } else {
            replyIndex = subOrder.length;
            subOrder.push(subKey);
            addedSubs += 1;
          }
          const storedSub = {
            ...liveSub,
            floorIndex,
            replyIndex,
            domConnected: Boolean(liveSub.hostElement?.isConnected !== false),
            recycled: false
          };
          bucket.subsByKey.set(subKey, storedSub);
          bucket.allByKey.set(subKey, storedSub);
        }
        for (const cachedSubKey of subOrder) {
          if (!seenSubKeys.has(cachedSubKey)) {
            const cachedSub = bucket.subsByKey.get(cachedSubKey);
            if (cachedSub && !cachedSub.recycled) {
              cachedSub.domConnected = false;
              cachedSub.recycled = true;
              metrics.recycledPreservedCount += 1;
            }
          }
        }
        const subPg = ensureSubPagination(bucket, rootKey);
        const subMeta = liveRoot.subMeta;
        subPg.loadedCount = subOrder.length;
        if (subMeta.knownTotal !== null) {
          subPg.knownTotal = subMeta.knownTotal;
        }
        if (subMeta.control) {
          bucket.subHadControl.add(rootKey);
        }
        if (subPg.loadedCount > 0 && subPg.pageCount === 0) {
          subPg.pageCount = 1;
        }
        if (subMeta.hasEndHint) {
          subPg.hasMore = false;
          if (subPg.status === "idle") subPg.status = "done";
        } else if (subMeta.control) {
          subPg.hasMore = true;
        } else if (subPg.knownTotal !== null) {
          subPg.hasMore = subPg.loadedCount < subPg.knownTotal;
          if (!subPg.hasMore && subPg.status === "idle") {
            subPg.status = "done";
          }
        } else if (subMeta.hasMore !== null) {
          subPg.hasMore = subMeta.hasMore;
          if (subPg.hasMore === false && subPg.status === "idle" && bucket.subHadControl.has(rootKey)) {
            subPg.status = "done";
          }
        }
      }
      let recycledRoots = 0;
      let recycledSubs = 0;
      for (const cachedRootKey of bucket.rootOrder) {
        const cachedRoot = bucket.rootsByKey.get(cachedRootKey);
        if (!cachedRoot) continue;
        if (!seenRootKeys.has(cachedRootKey)) {
          if (!cachedRoot.recycled) {
            cachedRoot.domConnected = false;
            cachedRoot.recycled = true;
            metrics.recycledPreservedCount += 1;
          }
          recycledRoots += 1;
          for (const cachedSubKey of bucket.subOrderByRoot.get(cachedRootKey) || []) {
            const cachedSub = bucket.subsByKey.get(cachedSubKey);
            if (cachedSub && !cachedSub.recycled) {
              cachedSub.domConnected = false;
              cachedSub.recycled = true;
              metrics.recycledPreservedCount += 1;
            }
            if (cachedSub?.recycled) recycledSubs += 1;
          }
        } else {
          for (const cachedSubKey of bucket.subOrderByRoot.get(cachedRootKey) || []) {
            if (bucket.subsByKey.get(cachedSubKey)?.recycled) recycledSubs += 1;
          }
        }
      }
      const mainPg = bucket.mainPagination;
      const rootMeta = extracted.rootMeta;
      mainPg.loadedCount = bucket.rootOrder.length;
      if (rootMeta.knownTotal !== null) {
        mainPg.knownTotal = rootMeta.knownTotal;
      }
      if (rootMeta.control) {
        bucket.rootHadControl = true;
      }
      if (mainPg.loadedCount > 0 && mainPg.pageCount === 0) {
        mainPg.pageCount = 1;
      }
      if (rootMeta.hasEndHint) {
        mainPg.hasMore = false;
        if (mainPg.status === "idle") mainPg.status = "done";
      } else if (rootMeta.control || rootMeta.hasMore === true) {
        mainPg.hasMore = true;
      } else if (rootMeta.knownTotal !== null) {
        if (mainPg.loadedCount < rootMeta.knownTotal) {
          mainPg.hasMore = true;
        } else if (rootMeta.knownTotal === 0) {
          mainPg.hasMore = false;
          if (mainPg.status === "idle") mainPg.status = "done";
        }
      }
      return {
        videoId: cleanVideoId,
        roots: getComments(cleanVideoId),
        subRepliesByRootKey: buildSubMapSnapshot(bucket),
        mainPagination: clonePaginationState(mainPg),
        subPagination: buildSubPaginationSnapshot(bucket),
        stats: {
          addedRoots,
          addedSubs,
          recycledRoots,
          recycledSubs
        },
        _rootMeta: rootMeta
      };
    }
    function buildSubMapSnapshot(bucket) {
      const out = /* @__PURE__ */ new Map();
      if (!bucket) return out;
      for (const rootKey of bucket.rootOrder) {
        const subKeys = bucket.subOrderByRoot.get(rootKey) || [];
        out.set(
          rootKey,
          subKeys.map((k) => cloneCommentRecord(bucket.subsByKey.get(k))).filter(Boolean)
        );
      }
      return out;
    }
    function buildSubPaginationSnapshot(bucket) {
      const out = {};
      if (!bucket) return out;
      for (const [rootKey, pg] of bucket.subPagination.entries()) {
        out[rootKey] = clonePaginationState(pg);
      }
      return out;
    }
    function getComments(videoId2 = activeVideoId) {
      const bucket = getBucket(videoId2);
      if (!bucket) return [];
      return bucket.rootOrder.map((rootKey) => {
        const root = bucket.rootsByKey.get(rootKey);
        if (!root) return null;
        const subKeys = bucket.subOrderByRoot.get(rootKey) || [];
        return {
          ...cloneCommentRecord(root),
          subReplies: subKeys.map((k) => cloneCommentRecord(bucket.subsByKey.get(k))).filter(Boolean),
          subPagination: clonePaginationState(bucket.subPagination.get(rootKey))
        };
      }).filter(Boolean);
    }
    function getSubReplies(rootCommentKey, videoId2 = activeVideoId) {
      const bucket = getBucket(videoId2);
      if (!bucket) return [];
      const subKeys = bucket.subOrderByRoot.get(String(rootCommentKey || "")) || [];
      return subKeys.map((k) => cloneCommentRecord(bucket.subsByKey.get(k))).filter(Boolean);
    }
    function getCommentByKey(commentKey, videoId2 = activeVideoId) {
      const bucket = getBucket(videoId2);
      if (!bucket) return null;
      const rec = bucket.allByKey.get(String(commentKey || ""));
      return rec ? cloneCommentRecord(rec) : null;
    }
    function getCommentByRpid(rpid, videoId2 = activeVideoId) {
      const target = String(rpid || "").trim();
      if (!target) return null;
      const bucket = getBucket(videoId2);
      if (!bucket) return null;
      for (const rec of bucket.allByKey.values()) {
        if (rec.rpid && rec.rpid === target) {
          return cloneCommentRecord(rec);
        }
      }
      return null;
    }
    function getThread(rootCommentKey, videoId2 = activeVideoId) {
      const bucket = getBucket(videoId2);
      const key = String(rootCommentKey || "");
      if (!bucket || !bucket.rootsByKey.has(key)) return null;
      const root = cloneCommentRecord(bucket.rootsByKey.get(key));
      const replies = getSubReplies(key, videoId2);
      const pagination = clonePaginationState(bucket.subPagination.get(key));
      return {
        root,
        replies,
        pagination,
        paginationLabel: formatPaginationLabel(pagination)
      };
    }
    function getRootPaginationState(videoId2 = activeVideoId) {
      const bucket = getBucket(videoId2);
      return clonePaginationState(bucket?.mainPagination);
    }
    function getSubPaginationState(commentKey, videoId2 = activeVideoId) {
      const bucket = getBucket(videoId2);
      return clonePaginationState(bucket?.subPagination.get(String(commentKey || "")));
    }
    function getPaginationState(videoId2 = activeVideoId) {
      const bucket = getBucket(videoId2);
      return {
        main: clonePaginationState(bucket?.mainPagination),
        sub: buildSubPaginationSnapshot(bucket)
      };
    }
    function evaluateExplicitTriggerResult(rawResult) {
      if (!rawResult || typeof rawResult !== "object") return null;
      if (rawResult.status === "error" || rawResult.ok === false && rawResult.status !== "timeout") {
        return { kind: "error", reason: String(rawResult.errorReason || rawResult.reason || rawResult.error || "host-error") };
      }
      if (rawResult.status === "timeout" || rawResult.timedOut === true) {
        return { kind: "timeout", reason: String(rawResult.errorReason || rawResult.reason || "load-timeout") };
      }
      if (rawResult.status === "done" || rawResult.done === true || rawResult.hasMore === false) {
        return {
          kind: "done",
          knownTotal: parseNonNegativeInt(rawResult.knownTotal),
          addedCount: typeof rawResult.addedCount === "number" ? rawResult.addedCount : null
        };
      }
      if (rawResult.waitForDom === false || typeof rawResult.addedCount === "number") {
        return {
          kind: "loaded",
          addedCount: Number(rawResult.addedCount) || 0,
          hasMore: typeof rawResult.hasMore === "boolean" ? rawResult.hasMore : null,
          knownTotal: parseNonNegativeInt(rawResult.knownTotal)
        };
      }
      return null;
    }
    async function runPaginationRequest({
      level,
      commentKey = "",
      trigger = null,
      timeoutMs = defaultTimeoutMs,
      pollIntervalMs = 40,
      host = null,
      isRetry = false,
      bindToFloorToken = false
    }) {
      const bucket = getBucket(activeVideoId);
      if (!bucket) {
        return {
          ok: false,
          stale: false,
          inFlight: false,
          actionTriggered: false,
          reason: "no-active-video",
          state: createInitialPaginationState()
        };
      }
      const reqSessionToken = sessionToken;
      const reqVideoToken = videoToken;
      const reqFloorToken = level === "sub" && (bindToFloorToken || activeFloorKey && activeFloorKey === commentKey) ? floorToken : void 0;
      let pgState;
      let floorRecord = null;
      if (level === "main") {
        pgState = bucket.mainPagination;
        if (bucket.inFlightMain || pgState.status === "loading") {
          return {
            ok: false,
            stale: false,
            inFlight: true,
            actionTriggered: false,
            reason: "already-loading",
            state: clonePaginationState(pgState)
          };
        }
        if (!isRetry && pgState.status === "done" && pgState.hasMore === false) {
          return {
            ok: true,
            done: true,
            stale: false,
            inFlight: false,
            actionTriggered: false,
            reason: "already-done",
            state: clonePaginationState(pgState)
          };
        }
      } else {
        const cleanKey = String(commentKey || "").trim();
        floorRecord = bucket.rootsByKey.get(cleanKey) || null;
        if (!floorRecord) {
          return {
            ok: false,
            stale: false,
            inFlight: false,
            actionTriggered: false,
            reason: "floor-not-found",
            state: createInitialPaginationState()
          };
        }
        pgState = ensureSubPagination(bucket, cleanKey);
        if (bucket.inFlightSub.has(cleanKey) || pgState.status === "loading") {
          return {
            ok: false,
            stale: false,
            inFlight: true,
            actionTriggered: false,
            reason: "already-loading",
            state: clonePaginationState(pgState)
          };
        }
        if (!isRetry && pgState.status === "done" && pgState.hasMore === false) {
          return {
            ok: true,
            done: true,
            stale: false,
            inFlight: false,
            actionTriggered: false,
            reason: "already-done",
            state: clonePaginationState(pgState)
          };
        }
      }
      const resolvedHost = resolveHost(host);
      let actionFn = typeof trigger === "function" ? trigger : null;
      if (!actionFn) {
        if (level === "main") {
          const rootCtrl = findRootPaginationControl(resolvedHost, { deepQueryAll });
          if (rootCtrl) {
            actionFn = () => {
              rootCtrl.click();
            };
          } else if (resolvedHost && win) {
            actionFn = () => {
              if (typeof win.scrollTo === "function") {
                const targetY = Math.max(
                  doc?.documentElement?.scrollHeight || 0,
                  doc?.body?.scrollHeight || 0,
                  (win.scrollY || 0) + (win.innerHeight || 800)
                );
                win.scrollTo(0, targetY);
              } else if (typeof resolvedHost.scrollIntoView === "function") {
                resolvedHost.scrollIntoView({ block: "end" });
              }
              if (typeof win.dispatchEvent === "function" && typeof globalThis.Event === "function") {
                win.dispatchEvent(new globalThis.Event("scroll"));
              }
            };
          } else {
            pgState.status = "error";
            pgState.errorReason = "native-root-control-missing";
            return {
              ok: false,
              stale: false,
              inFlight: false,
              actionTriggered: false,
              reason: "native-root-control-missing",
              state: clonePaginationState(pgState)
            };
          }
        } else {
          const container = floorRecord.threadContainer;
          if (!container || container.isConnected === false) {
            pgState.status = "error";
            pgState.errorReason = "floor-host-disconnected";
            return {
              ok: false,
              stale: false,
              inFlight: false,
              actionTriggered: false,
              reason: "floor-host-disconnected",
              state: clonePaginationState(pgState)
            };
          }
          const subCtrl = findSubPaginationControl(container, { deepQueryAll });
          if (!subCtrl) {
            if (pgState.knownTotal !== null && pgState.loadedCount < pgState.knownTotal) {
              pgState.status = "error";
              pgState.errorReason = "native-sub-control-missing";
              return {
                ok: false,
                stale: false,
                inFlight: false,
                actionTriggered: false,
                reason: "native-sub-control-missing",
                state: clonePaginationState(pgState)
              };
            }
            pgState.status = "done";
            pgState.hasMore = false;
            pgState.errorReason = "";
            return {
              ok: true,
              done: true,
              stale: false,
              inFlight: false,
              actionTriggered: false,
              reason: "no-more-sub-replies",
              state: clonePaginationState(pgState)
            };
          }
          actionFn = () => {
            subCtrl.click();
          };
        }
      }
      const beforeCount = pgState.loadedCount;
      const hadSubControlBefore = level === "sub" ? Boolean(findSubPaginationControl(floorRecord.threadContainer, { deepQueryAll })) : false;
      pgState.status = "loading";
      pgState.errorReason = "";
      pgState.actionCount += 1;
      if (isRetry) pgState.retryCount += 1;
      const flightMarker = { reqSessionToken, reqVideoToken, reqFloorToken };
      if (level === "main") bucket.inFlightMain = flightMarker;
      else bucket.inFlightSub.set(commentKey, flightMarker);
      const releaseFlight = () => {
        if (level === "main") {
          if (bucket.inFlightMain === flightMarker) bucket.inFlightMain = null;
        } else if (bucket.inFlightSub.get(commentKey) === flightMarker) {
          bucket.inFlightSub.delete(commentKey);
        }
      };
      const checkDomProgress = () => {
        if (!resolvedHost) return { progressed: false, done: false, error: "", addedCount: 0 };
        const scanRes = scanComments({ host: resolvedHost, videoId: bucket.videoId });
        if (scanRes.stale) return { stale: true };
        if (level === "main") {
          const afterCount2 = bucket.rootOrder.length;
          const addedCount2 = Math.max(0, afterCount2 - beforeCount);
          const rootMeta = scanRes._rootMeta || readRootHostMeta(resolvedHost, { deepQueryAll });
          if (rootMeta.errorReason) {
            return { progressed: false, done: false, error: rootMeta.errorReason, addedCount: addedCount2 };
          }
          if (addedCount2 > 0) {
            return {
              progressed: true,
              done: rootMeta.hasEndHint || rootMeta.hasMore === false,
              error: "",
              addedCount: addedCount2,
              hasMore: rootMeta.hasEndHint ? false : rootMeta.hasMore
            };
          }
          if (rootMeta.hasEndHint || rootMeta.hasMore === false) {
            return { progressed: false, done: true, error: "", addedCount: 0, hasMore: false };
          }
          return { progressed: false, done: false, error: "", addedCount: 0 };
        }
        const subOrder = bucket.subOrderByRoot.get(commentKey) || [];
        const afterCount = subOrder.length;
        const addedCount = Math.max(0, afterCount - beforeCount);
        const container = bucket.rootsByKey.get(commentKey)?.threadContainer || floorRecord.threadContainer;
        const subMeta = readSubFloorMeta(container, afterCount, { deepQueryAll });
        if (subMeta.errorReason) {
          return { progressed: false, done: false, error: subMeta.errorReason, addedCount };
        }
        if (addedCount > 0) {
          const isDone = subMeta.hasEndHint || subMeta.hasMore === false || pgState.knownTotal !== null && afterCount >= pgState.knownTotal && !subMeta.control;
          return {
            progressed: true,
            done: isDone,
            error: "",
            addedCount,
            hasMore: isDone ? false : subMeta.hasMore
          };
        }
        const controlVanished = hadSubControlBefore && !subMeta.control;
        if (subMeta.hasEndHint || controlVanished && (pgState.knownTotal === null || afterCount >= pgState.knownTotal)) {
          return { progressed: false, done: true, error: "", addedCount: 0, hasMore: false };
        }
        return { progressed: false, done: false, error: "", addedCount: 0 };
      };
      const effectiveTimeout = Math.max(10, Number(timeoutMs) || defaultTimeoutMs);
      const effectivePoll = Math.max(5, Math.min(Number(pollIntervalMs) || 40, effectiveTimeout));
      return new Promise((resolve) => {
        let settled = false;
        let cancelTimeout = null;
        let cancelPoll = null;
        const abortIfStale = () => {
          if (settled) return;
          if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
            finishStale();
          }
        };
        activeFlightAborters.add(abortIfStale);
        const finish = (result) => {
          if (settled) return;
          settled = true;
          activeFlightAborters.delete(abortIfStale);
          if (cancelTimeout) cancelTimeout();
          if (cancelPoll) cancelPoll();
          releaseFlight();
          resolve(result);
        };
        const finishStale = () => {
          if (settled) return;
          metrics.staleCallbackDiscardCount += 1;
          finish({
            ok: false,
            stale: true,
            inFlight: false,
            actionTriggered: true,
            reason: reqFloorToken !== void 0 && reqFloorToken !== floorToken && reqVideoToken === videoToken && reqSessionToken === sessionToken ? "stale-floor-token" : "stale-callback",
            state: null
          });
        };
        cancelTimeout = scheduleTimer(() => {
          if (settled) return;
          if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
            finishStale();
            return;
          }
          const finalCheck = checkDomProgress();
          if (finalCheck.stale) {
            finishStale();
            return;
          }
          if (finalCheck.error) {
            pgState.status = "error";
            pgState.errorReason = finalCheck.error;
            finish({
              ok: false,
              stale: false,
              timedOut: false,
              actionTriggered: true,
              reason: finalCheck.error,
              state: clonePaginationState(pgState)
            });
            return;
          }
          if (finalCheck.progressed) {
            pgState.pageCount += 1;
            pgState.errorReason = "";
            if (finalCheck.done) {
              pgState.status = "done";
              pgState.hasMore = false;
            } else {
              pgState.status = "idle";
              if (typeof finalCheck.hasMore === "boolean") pgState.hasMore = finalCheck.hasMore;
            }
            finish({
              ok: true,
              done: pgState.status === "done",
              stale: false,
              addedCount: finalCheck.addedCount,
              actionTriggered: true,
              state: clonePaginationState(pgState)
            });
            return;
          }
          if (finalCheck.done) {
            pgState.status = "done";
            pgState.hasMore = false;
            pgState.errorReason = "";
            finish({
              ok: true,
              done: true,
              stale: false,
              addedCount: 0,
              actionTriggered: true,
              state: clonePaginationState(pgState)
            });
            return;
          }
          pgState.status = "timeout";
          pgState.errorReason = "load-timeout";
          finish({
            ok: false,
            stale: false,
            timedOut: true,
            actionTriggered: true,
            reason: "load-timeout",
            state: clonePaginationState(pgState)
          });
        }, effectiveTimeout);
        const pollForDom = () => {
          if (settled) return;
          if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
            finishStale();
            return;
          }
          const check = checkDomProgress();
          if (check.stale) {
            finishStale();
            return;
          }
          if (check.error) {
            pgState.status = "error";
            pgState.errorReason = check.error;
            finish({
              ok: false,
              stale: false,
              timedOut: false,
              actionTriggered: true,
              reason: check.error,
              state: clonePaginationState(pgState)
            });
            return;
          }
          if (check.progressed) {
            pgState.pageCount += 1;
            pgState.errorReason = "";
            if (check.done) {
              pgState.status = "done";
              pgState.hasMore = false;
            } else {
              pgState.status = "idle";
              if (typeof check.hasMore === "boolean") pgState.hasMore = check.hasMore;
            }
            finish({
              ok: true,
              done: pgState.status === "done",
              stale: false,
              addedCount: check.addedCount,
              actionTriggered: true,
              state: clonePaginationState(pgState)
            });
            return;
          }
          if (check.done) {
            pgState.status = "done";
            pgState.hasMore = false;
            pgState.errorReason = "";
            finish({
              ok: true,
              done: true,
              stale: false,
              addedCount: 0,
              actionTriggered: true,
              state: clonePaginationState(pgState)
            });
            return;
          }
          cancelPoll = scheduleTimer(pollForDom, effectivePoll);
        };
        let rawPromise;
        try {
          rawPromise = Promise.resolve(
            actionFn({
              host: resolvedHost,
              threadContainer: floorRecord?.threadContainer || null,
              videoId: bucket.videoId,
              commentKey,
              state: clonePaginationState(pgState),
              isRetry
            })
          );
        } catch (err) {
          rawPromise = Promise.reject(err);
        }
        rawPromise.then((rawResult) => {
          if (settled) return;
          if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
            finishStale();
            return;
          }
          const explicit = evaluateExplicitTriggerResult(rawResult);
          if (explicit) {
            if (explicit.kind === "error") {
              pgState.status = "error";
              pgState.errorReason = explicit.reason;
              finish({
                ok: false,
                stale: false,
                actionTriggered: true,
                reason: explicit.reason,
                state: clonePaginationState(pgState)
              });
              return;
            }
            if (explicit.kind === "timeout") {
              pgState.status = "timeout";
              pgState.errorReason = explicit.reason;
              finish({
                ok: false,
                stale: false,
                timedOut: true,
                actionTriggered: true,
                reason: explicit.reason,
                state: clonePaginationState(pgState)
              });
              return;
            }
            if (resolvedHost) {
              scanComments({ host: resolvedHost, videoId: bucket.videoId });
            }
            if (explicit.knownTotal !== null) {
              pgState.knownTotal = explicit.knownTotal;
            }
            const domAdded = Math.max(0, pgState.loadedCount - beforeCount);
            const addedCount = explicit.addedCount !== null ? Math.max(domAdded, explicit.addedCount) : domAdded;
            if (addedCount > 0) {
              pgState.pageCount += 1;
            }
            if (explicit.kind === "done") {
              pgState.status = "done";
              pgState.hasMore = false;
              pgState.errorReason = "";
              finish({
                ok: true,
                done: true,
                stale: false,
                addedCount,
                actionTriggered: true,
                state: clonePaginationState(pgState)
              });
              return;
            }
            pgState.status = explicit.hasMore === false ? "done" : "idle";
            if (explicit.hasMore !== null) pgState.hasMore = explicit.hasMore;
            pgState.errorReason = "";
            finish({
              ok: true,
              done: pgState.status === "done",
              stale: false,
              addedCount,
              actionTriggered: true,
              state: clonePaginationState(pgState)
            });
            return;
          }
          pollForDom();
        }).catch((err) => {
          if (settled) return;
          if (isStale(reqSessionToken, reqVideoToken, reqFloorToken)) {
            finishStale();
            return;
          }
          const msg = err?.message || String(err || "host-error");
          pgState.status = "error";
          pgState.errorReason = msg;
          finish({
            ok: false,
            stale: false,
            actionTriggered: true,
            reason: msg,
            state: clonePaginationState(pgState)
          });
        });
      });
    }
    function loadMoreRoot(options = {}) {
      return runPaginationRequest({ ...options, level: "main", isRetry: Boolean(options.isRetry) });
    }
    function retryRoot(options = {}) {
      return runPaginationRequest({ ...options, level: "main", isRetry: true });
    }
    function loadMoreSub(commentKey, options = {}) {
      return runPaginationRequest({ ...options, level: "sub", commentKey, isRetry: Boolean(options.isRetry) });
    }
    function retrySub(commentKey, options = {}) {
      return runPaginationRequest({ ...options, level: "sub", commentKey, isRetry: true });
    }
    function selectReplyTarget({
      videoId: videoId2 = activeVideoId,
      commentKey = "",
      rpid = "",
      editorController: ctrl = null
    } = {}) {
      const cleanVideoId = String(videoId2 || activeVideoId || "").trim();
      if (!activeVideoId || cleanVideoId && cleanVideoId !== activeVideoId) {
        return {
          ok: false,
          stale: true,
          reason: "video-mismatch",
          delegatedCount: 0,
          target: null
        };
      }
      const bucket = getBucket(activeVideoId);
      if (!bucket) {
        return {
          ok: false,
          stale: false,
          reason: "video-cache-empty",
          delegatedCount: 0,
          target: null
        };
      }
      const cleanKey = String(commentKey || "").trim();
      const cleanRpid = String(rpid || "").trim();
      if (!cleanKey && !cleanRpid) {
        return {
          ok: false,
          stale: false,
          reason: "ambiguous-target-no-key",
          delegatedCount: 0,
          target: null
        };
      }
      let record = cleanKey ? bucket.allByKey.get(cleanKey) || null : null;
      if (!record && cleanRpid) {
        for (const candidate of bucket.allByKey.values()) {
          if (candidate.rpid && candidate.rpid === cleanRpid) {
            record = candidate;
            break;
          }
        }
      }
      if (!record) {
        return {
          ok: false,
          stale: false,
          reason: "comment-not-found",
          delegatedCount: 0,
          target: null
        };
      }
      if (record.identityConfidence === "ambiguous") {
        return {
          ok: false,
          stale: false,
          reason: "ambiguous-identity",
          delegatedCount: 0,
          target: null
        };
      }
      if (record.identityConfidence === "rpid" && (!record.replyButton || record.replyButton.isConnected === false)) {
        scanComments({ videoId: activeVideoId });
        record = bucket.allByKey.get(record.commentKey) || record;
      }
      if (!record.hostElement || record.hostElement.isConnected === false) {
        return {
          ok: false,
          stale: false,
          reason: "host-disconnected",
          delegatedCount: 0,
          target: null
        };
      }
      if (!record.replyButton || record.replyButton.isConnected === false) {
        return {
          ok: false,
          stale: false,
          reason: "reply-button-disconnected",
          delegatedCount: 0,
          target: null
        };
      }
      const activeCtrl = ctrl || boundEditorController;
      if (!activeCtrl || !activeCtrl.getState?.()?.borrowed) {
        return {
          ok: false,
          stale: false,
          reason: "editor-not-mounted",
          delegatedCount: 0,
          target: null
        };
      }
      const enterRes = activeCtrl.enterReplyTarget({
        commentId: record.commentKey,
        rpid: record.rpid || "",
        name: record.authorName,
        snippet: record.bodyText || record.contentText,
        threadContainer: record.threadContainer,
        replyButton: record.replyButton
      });
      if (!enterRes?.ok) {
        return {
          ok: false,
          stale: false,
          reason: enterRes?.reason || "editor-enter-reply-failed",
          delegatedCount: enterRes?.delegatedCount || 0,
          target: null,
          editorResult: enterRes
        };
      }
      const target = {
        videoId: activeVideoId,
        videoToken,
        sessionToken,
        commentKey: record.commentKey,
        rpid: record.rpid || enterRes.nativeState?.targetRpid || "",
        rootRpid: record.rootRpid || "",
        parentRpid: record.parentRpid || "",
        floorIndex: record.floorIndex,
        authorName: record.authorName,
        isRoot: record.isRoot,
        identityConfidence: record.identityConfidence,
        hostId: record.hostId,
        threadContainer: record.threadContainer
      };
      bucket.activeReplyTarget = target;
      return {
        ok: true,
        stale: false,
        reused: Boolean(enterRes.reused),
        delegatedCount: enterRes.delegatedCount || 0,
        target: { ...target, threadContainer: void 0 },
        editorResult: enterRes
      };
    }
    function cancelReplyTarget({ editorController: ctrl = null } = {}) {
      const bucket = getBucket(activeVideoId);
      if (bucket) {
        bucket.activeReplyTarget = null;
      }
      const activeCtrl = ctrl || boundEditorController;
      if (!activeCtrl) {
        const host2 = resolveHost();
        if (host2) clearHostReplyMarkers(host2);
        return {
          ok: true,
          confirmed: true,
          alreadyClear: true,
          sendBlocked: false,
          delegatedCount: 0
        };
      }
      const cancelRes = activeCtrl.cancelReply();
      const host = resolveHost();
      if (host) clearHostReplyMarkers(host);
      return {
        ok: Boolean(cancelRes?.ok),
        confirmed: Boolean(cancelRes?.confirmed),
        alreadyClear: Boolean(cancelRes?.alreadyClear),
        sendBlocked: Boolean(cancelRes?.sendBlocked),
        delegatedCount: cancelRes?.delegatedCount || 0,
        editorResult: cancelRes
      };
    }
    function getActiveReplyTarget(videoId2 = activeVideoId) {
      const bucket = getBucket(videoId2);
      if (!bucket?.activeReplyTarget) return null;
      return { ...bucket.activeReplyTarget, threadContainer: void 0 };
    }
    function recordVideoDraft(videoId2, draftText) {
      const cleanId = String(videoId2 || "").trim();
      if (!cleanId || cleanId !== activeVideoId) {
        metrics.staleCallbackDiscardCount += 1;
        return { ok: false, stale: true };
      }
      const bucket = getOrCreateBucket(cleanId);
      bucket.draftText = String(draftText ?? "");
      return { ok: true, stale: false, videoId: cleanId, draftText: bucket.draftText };
    }
    function getVideoDraft(videoId2 = activeVideoId) {
      const cleanId = String(videoId2 || "").trim();
      if (!cleanId) return "";
      return videoBuckets.get(cleanId)?.draftText || "";
    }
    async function submitPublicComment({
      editorController: ctrl = null,
      expectedTarget = void 0,
      expectedVideoId = void 0,
      expectedVideoToken = void 0,
      expectedSessionToken = void 0,
      triggerSubmit = null,
      waitForConfirmation = null,
      timeoutMs = publishTimeoutMs
    } = {}) {
      metrics.publishAttemptCount += 1;
      const activeCtrl = ctrl || boundEditorController;
      const editorState = activeCtrl?.getState?.() || null;
      const host = resolveHost();
      const liveNative = activeCtrl?.inspectNativeState?.() || (host ? inspectNativeReplyState(host, { deepAll: deepQueryAll }) : null);
      const enteredEditor = Boolean(
        activeCtrl ? editorState?.borrowed && liveNative && (liveNative.inlineBox || liveNative.topBox) : host && liveNative && (liveNative.inlineBox || liveNative.topBox)
      );
      const bucket = getBucket(activeVideoId);
      const currentReply = bucket?.activeReplyTarget || null;
      let isTopLevel;
      let expectedRpid = "";
      let expectedCommentKey = "";
      let expectedThreadContainer = null;
      if (expectedTarget === null || expectedTarget?.isTopLevel === true) {
        isTopLevel = true;
      } else if (expectedTarget && typeof expectedTarget === "object") {
        expectedRpid = String(expectedTarget.rpid || "").trim();
        expectedCommentKey = String(expectedTarget.commentKey || "").trim();
        expectedThreadContainer = expectedTarget.threadContainer || null;
        isTopLevel = !expectedRpid && !expectedCommentKey && expectedTarget.isTopLevel !== false;
      } else if (currentReply || editorState?.activeReply) {
        isTopLevel = false;
        expectedRpid = String(currentReply?.rpid || editorState?.activeReply?.rpid || "").trim();
        expectedCommentKey = String(currentReply?.commentKey || editorState?.activeReply?.commentId || "").trim();
        expectedThreadContainer = currentReply?.threadContainer || null;
      } else {
        isTopLevel = true;
      }
      const makeBlocked = (reason2, targetRpid = expectedRpid) => {
        metrics.publishBlockedCount += 1;
        const res = {
          enteredEditor,
          clickedNativeAction: false,
          siteConfirmedPublish: "blocked",
          targetRpid: String(targetRpid || ""),
          isTopLevel,
          callbackCount: 0,
          reason: reason2
        };
        if (bucket) bucket.lastPublishResult = res;
        return res;
      };
      if (expectedSessionToken !== void 0 && expectedSessionToken !== sessionToken) {
        metrics.staleCallbackDiscardCount += 1;
        return makeBlocked("stale-session-token");
      }
      if (expectedVideoToken !== void 0 && expectedVideoToken !== videoToken) {
        metrics.staleCallbackDiscardCount += 1;
        return makeBlocked("stale-video-token");
      }
      if (expectedVideoId !== void 0 && String(expectedVideoId).trim() !== activeVideoId) {
        metrics.staleCallbackDiscardCount += 1;
        return makeBlocked("stale-video-id");
      }
      if (!enteredEditor) {
        return makeBlocked("editor-not-ready");
      }
      const domSendBlocked = host?.getAttribute?.("data-dingbili-send-blocked") === "1" || Boolean(doc?.querySelector?.('.im-native-comment-dock[data-dingbili-send-blocked="1"]'));
      if (editorState?.sendBlocked || domSendBlocked) {
        return makeBlocked("editor-send-blocked", expectedRpid || liveNative?.targetRpid || "");
      }
      if (publishInFlight) {
        return makeBlocked("publish-in-flight");
      }
      if (isTopLevel) {
        if (liveNative?.hasActiveTarget || editorState?.activeReply || currentReply) {
          return makeBlocked("target-mismatch-expected-top-level", liveNative?.targetRpid || "");
        }
      } else {
        if (!liveNative?.hasActiveTarget) {
          return makeBlocked("target-mismatch-no-native-target");
        }
        if (expectedRpid && liveNative.targetRpid && expectedRpid !== liveNative.targetRpid) {
          return makeBlocked("target-mismatch-rpid");
        }
        if (expectedCommentKey && editorState?.activeReply?.commentId && expectedCommentKey !== editorState.activeReply.commentId) {
          return makeBlocked("target-mismatch-comment-key");
        }
        if (expectedThreadContainer && liveNative.threadEl && expectedThreadContainer !== liveNative.threadEl) {
          return makeBlocked("target-mismatch-thread");
        }
        if (activeCtrl?.confirmReplyTarget) {
          const confirmed = activeCtrl.confirmReplyTarget();
          if (!confirmed.matches) {
            return makeBlocked("target-mismatch");
          }
        }
      }
      const resolvedTargetRpid = isTopLevel ? "" : String(expectedRpid || liveNative?.targetRpid || "");
      const activeBox = isTopLevel ? liveNative?.topBox : liveNative?.inlineBox || liveNative?.topBox;
      let nativeTrigger = typeof triggerSubmit === "function" ? triggerSubmit : null;
      if (!nativeTrigger) {
        const pubBtn = findNativePublishButton(activeBox, deepQueryAll);
        if (!pubBtn || pubBtn.disabled || pubBtn.hasAttribute?.("disabled")) {
          return makeBlocked("native-publish-button-unavailable", resolvedTargetRpid);
        }
        nativeTrigger = () => {
          pubBtn.click();
          return { clicked: true, callbackCount: 1 };
        };
      }
      const reqSessionToken = sessionToken;
      const reqVideoToken = videoToken;
      publishInFlight = true;
      let callbackCount = 0;
      let triggerOutcome = null;
      try {
        triggerOutcome = await nativeTrigger({
          host,
          activeBox,
          targetRpid: resolvedTargetRpid,
          isTopLevel,
          videoId: activeVideoId
        });
        callbackCount = typeof triggerOutcome?.callbackCount === "number" && triggerOutcome.callbackCount >= 0 ? triggerOutcome.callbackCount : 1;
      } catch (err) {
        publishInFlight = false;
        metrics.publishFailedCount += 1;
        const failRes = {
          enteredEditor: true,
          clickedNativeAction: true,
          siteConfirmedPublish: "failed",
          targetRpid: resolvedTargetRpid,
          isTopLevel,
          callbackCount: Math.max(1, callbackCount),
          reason: err?.message || String(err || "native-submit-error")
        };
        if (!isStale(reqSessionToken, reqVideoToken) && bucket) {
          bucket.lastPublishResult = failRes;
        }
        return failRes;
      }
      if (isStale(reqSessionToken, reqVideoToken)) {
        publishInFlight = false;
        metrics.staleCallbackDiscardCount += 1;
        return {
          enteredEditor: true,
          clickedNativeAction: true,
          siteConfirmedPublish: "failed",
          stale: true,
          targetRpid: resolvedTargetRpid,
          isTopLevel,
          callbackCount,
          reason: "stale-after-submit"
        };
      }
      if (triggerOutcome && typeof triggerOutcome === "object") {
        if (triggerOutcome.rejected === true || triggerOutcome.status === "rejected") {
          publishInFlight = false;
          metrics.publishRejectedCount += 1;
          const rejRes = {
            enteredEditor: true,
            clickedNativeAction: true,
            siteConfirmedPublish: "rejected",
            targetRpid: resolvedTargetRpid,
            isTopLevel,
            callbackCount,
            reason: String(triggerOutcome.reason || "host-rejected")
          };
          if (bucket) bucket.lastPublishResult = rejRes;
          return rejRes;
        }
        if (triggerOutcome.ok === false || triggerOutcome.status === "failed" || triggerOutcome.status === "error") {
          publishInFlight = false;
          metrics.publishFailedCount += 1;
          const failRes = {
            enteredEditor: true,
            clickedNativeAction: true,
            siteConfirmedPublish: "failed",
            targetRpid: resolvedTargetRpid,
            isTopLevel,
            callbackCount,
            reason: String(triggerOutcome.reason || "host-failed")
          };
          if (bucket) bucket.lastPublishResult = failRes;
          return failRes;
        }
      }
      let siteConfirmedPublish = "pending";
      let reason = "awaiting-site-confirmation";
      let timedOut = false;
      if (typeof waitForConfirmation === "function") {
        const effectiveTimeout = Math.max(10, Number(timeoutMs) || publishTimeoutMs);
        const confirmOutcome = await new Promise((resolve) => {
          let settled = false;
          let cancelTimer = null;
          const abortIfStale = () => {
            if (settled) return;
            if (isStale(reqSessionToken, reqVideoToken)) {
              settled = true;
              activeFlightAborters.delete(abortIfStale);
              if (cancelTimer) cancelTimer();
              resolve({ status: "failed", stale: true, reason: "stale-during-confirmation" });
            }
          };
          activeFlightAborters.add(abortIfStale);
          cancelTimer = scheduleTimer(() => {
            if (settled) return;
            settled = true;
            activeFlightAborters.delete(abortIfStale);
            resolve({ status: "failed", timedOut: true, reason: "confirmation-timeout" });
          }, effectiveTimeout);
          Promise.resolve().then(
            () => waitForConfirmation({
              host,
              activeBox,
              targetRpid: resolvedTargetRpid,
              isTopLevel,
              videoId: activeVideoId,
              triggerOutcome
            })
          ).then((val) => {
            if (settled) return;
            settled = true;
            activeFlightAborters.delete(abortIfStale);
            if (cancelTimer) cancelTimer();
            resolve(val);
          }).catch((err) => {
            if (settled) return;
            settled = true;
            activeFlightAborters.delete(abortIfStale);
            if (cancelTimer) cancelTimer();
            resolve({ status: "failed", reason: err?.message || String(err || "confirmation-error") });
          });
        });
        if (isStale(reqSessionToken, reqVideoToken)) {
          publishInFlight = false;
          metrics.staleCallbackDiscardCount += 1;
          return {
            enteredEditor: true,
            clickedNativeAction: true,
            siteConfirmedPublish: "failed",
            stale: true,
            targetRpid: resolvedTargetRpid,
            isTopLevel,
            callbackCount,
            reason: "stale-during-confirmation"
          };
        }
        if (confirmOutcome === true) {
          siteConfirmedPublish = "confirmed";
          reason = "site-confirmed";
        } else if (confirmOutcome === false || confirmOutcome == null) {
          siteConfirmedPublish = "failed";
          reason = "site-not-confirmed";
        } else if (typeof confirmOutcome === "object") {
          timedOut = Boolean(confirmOutcome.timedOut);
          if (confirmOutcome.status === "confirmed" || confirmOutcome.confirmed === true) {
            siteConfirmedPublish = "confirmed";
            reason = String(confirmOutcome.reason || "site-confirmed");
          } else if (confirmOutcome.status === "rejected" || confirmOutcome.rejected === true) {
            siteConfirmedPublish = "rejected";
            reason = String(confirmOutcome.reason || "site-rejected");
          } else if (confirmOutcome.status === "pending") {
            siteConfirmedPublish = "pending";
            reason = String(confirmOutcome.reason || "awaiting-site-confirmation");
          } else {
            siteConfirmedPublish = "failed";
            reason = String(confirmOutcome.reason || (timedOut ? "confirmation-timeout" : "site-failed"));
          }
        }
      } else {
        const hostPubStatus = readOwnAttr(activeBox, ["data-publish-status"]) || readOwnAttr(host, ["data-publish-status"]);
        if (hostPubStatus === "confirmed") {
          siteConfirmedPublish = "confirmed";
          reason = "host-status-confirmed";
        } else if (hostPubStatus === "rejected") {
          siteConfirmedPublish = "rejected";
          reason = readOwnAttr(activeBox, ["data-publish-reason"]) || readOwnAttr(host, ["data-publish-reason"]) || "host-rejected";
        } else if (hostPubStatus === "failed" || hostPubStatus === "error") {
          siteConfirmedPublish = "failed";
          reason = readOwnAttr(activeBox, ["data-publish-reason"]) || readOwnAttr(host, ["data-publish-reason"]) || "host-failed";
        } else {
          siteConfirmedPublish = "pending";
          reason = "awaiting-site-confirmation";
        }
      }
      publishInFlight = false;
      if (siteConfirmedPublish === "confirmed") metrics.publishConfirmedCount += 1;
      else if (siteConfirmedPublish === "rejected") metrics.publishRejectedCount += 1;
      else if (siteConfirmedPublish === "failed") metrics.publishFailedCount += 1;
      const finalResult = {
        enteredEditor: true,
        clickedNativeAction: true,
        siteConfirmedPublish,
        targetRpid: resolvedTargetRpid,
        isTopLevel,
        callbackCount,
        reason,
        ...timedOut ? { timedOut: true } : {}
      };
      if (bucket) {
        bucket.lastPublishResult = finalResult;
      }
      return finalResult;
    }
    function getState() {
      const bucket = getBucket(activeVideoId);
      const mainPg = clonePaginationState(bucket?.mainPagination);
      const subPg = buildSubPaginationSnapshot(bucket);
      const subLabels = {};
      for (const [k, st] of Object.entries(subPg)) {
        subLabels[k] = formatPaginationLabel(st);
      }
      let recycledCount = 0;
      let totalSubReplyCount = 0;
      if (bucket) {
        for (const r of bucket.rootsByKey.values()) {
          if (r.recycled) recycledCount += 1;
        }
        for (const s of bucket.subsByKey.values()) {
          totalSubReplyCount += 1;
          if (s.recycled) recycledCount += 1;
        }
      }
      return {
        activeVideoId,
        activeFloorKey,
        sessionToken,
        videoToken,
        floorToken,
        rootCount: bucket ? bucket.rootOrder.length : 0,
        totalSubReplyCount,
        recycledCount,
        pagination: {
          main: mainPg,
          sub: subPg
        },
        paginationLabels: {
          main: formatPaginationLabel(mainPg),
          sub: subLabels
        },
        activeReplyTarget: getActiveReplyTarget(activeVideoId),
        lastPublishResult: bucket?.lastPublishResult ? { ...bucket.lastPublishResult } : null,
        publishInFlight,
        metrics: { ...metrics }
      };
    }
    return Object.freeze({
      setActiveVideo,
      resetSession,
      setActiveFloor,
      leaveFloor,
      bindEditorController,
      getTokens,
      isTokenCurrent,
      guardAsyncCallback,
      runGuardedAsync,
      scanComments,
      getComments,
      getSubReplies,
      getCommentByKey,
      getCommentByRpid,
      getThread,
      getRootPaginationState,
      getSubPaginationState,
      getPaginationState,
      loadMoreRoot,
      retryRoot,
      loadMoreSub,
      retrySub,
      selectReplyTarget,
      cancelReplyTarget,
      getActiveReplyTarget,
      recordVideoDraft,
      getVideoDraft,
      submitPublicComment,
      getState
    });
  }

  // src/sites/bilibili/feed-sync.js
  var SHELL_IGNORE_SELECTOR2 = ".im-chat-panel,.im-list-panel,.im-rail,.im-strip,.im-titlebar,.xim-skin-menu,.im-search-view,.im-create-menu,.im-img-modal,.im-video-modal,.im-colleague-view";
  var HEADER_SELECTOR = "#biliMainHeader, .bili-header, .header-avatar-wrap, .header-entry-mini, .header-login-entry, .go-login-btn, .login-btn";
  var DETAIL_SELECTOR = "#viewbox_report, h1.video-title, .up-info-container, .video-toolbar-left, #bilibili-player, #player-origin, #comment-origin, bili-comments, .video-pod__list, #multi_page";
  function computeFeedFieldSig(t) {
    if (!t) return "";
    return JSON.stringify([
      t.id || "",
      t.href || t.targetUrl || "",
      t.text || "",
      t.name || "",
      t.handle || "",
      t.profileHref || "",
      t.time || "",
      t.video?.poster || "",
      t.viewCount || "",
      t.likeCount || "",
      t.rtCount || "",
      Boolean(t.liked),
      Boolean(t.retweeted),
      t.nativeContent ? "1" : "0",
      t.sourceLabel || ""
    ]);
  }
  function createFeedSyncEngine({
    cardSelector,
    extractCard,
    getSeasonNodes = () => [],
    getCurrentVideoNode = () => null,
    seasonSelector = 'a[href*="/bangumi/"]'
  } = {}) {
    const recordsById = /* @__PURE__ */ new Map();
    const elToId = /* @__PURE__ */ new WeakMap();
    const dirtyAdded = /* @__PURE__ */ new Set();
    const dirtyMutated = /* @__PURE__ */ new Set();
    const dirtyRemoved = /* @__PURE__ */ new Set();
    let dirtySeason = false;
    let initialized = false;
    let batchRefresh = { active: false, startedAt: 0, timedOut: false };
    const metrics = {
      fullScanCount: 0,
      incrementalScanCount: 0,
      extractedCardCount: 0,
      addedCardCount: 0,
      updatedCardCount: 0,
      removedCardCount: 0,
      recycledCardCount: 0,
      ignoredMutationCount: 0
    };
    function isIgnoredNode(node) {
      const el = node?.nodeType === 1 ? node : node?.parentElement;
      return Boolean(el?.closest?.(SHELL_IGNORE_SELECTOR2));
    }
    function clearDirty() {
      dirtyAdded.clear();
      dirtyMutated.clear();
      dirtyRemoved.clear();
      dirtySeason = false;
    }
    function reset({ keepBatch = false } = {}) {
      recordsById.clear();
      clearDirty();
      initialized = false;
      if (!keepBatch) {
        batchRefresh = { active: false, startedAt: 0, timedOut: false };
      }
    }
    function startBatchRefresh(now = Date.now()) {
      reset({ keepBatch: true });
      batchRefresh = { active: true, startedAt: now, timedOut: false };
    }
    function finishBatchRefresh({ timedOut = false } = {}) {
      batchRefresh = {
        active: false,
        startedAt: batchRefresh.startedAt,
        timedOut: Boolean(timedOut)
      };
    }
    function bindCardRecord(el, data, status = "live") {
      const prev = recordsById.get(data.id);
      if (prev?.el && prev.el !== el) {
        elToId.delete(prev.el);
      }
      const rec = {
        id: data.id,
        el,
        data,
        fieldSig: computeFeedFieldSig(data),
        status
      };
      recordsById.set(data.id, rec);
      if (el) elToId.set(el, data.id);
      return rec;
    }
    function classifyMutations(records, { routeKind: routeKind2 = "explore" } = {}) {
      let hasFeedDirty = false;
      let hasHeaderDirty = false;
      let hasDetailDirty = false;
      let hasSearchDirty = false;
      let ignoredInBatch = 0;
      for (const rec of records || []) {
        const targetEl = rec.target?.nodeType === 1 ? rec.target : rec.target?.parentElement;
        if (!targetEl || isIgnoredNode(targetEl)) {
          ignoredInBatch += 1;
          continue;
        }
        if (targetEl.closest(HEADER_SELECTOR)) {
          hasHeaderDirty = true;
        }
        if (targetEl.closest(DETAIL_SELECTOR)) {
          hasDetailDirty = true;
        }
        if (rec.type === "childList") {
          const parentCard = cardSelector ? targetEl.closest?.(cardSelector) : null;
          if (parentCard) {
            dirtyMutated.add(parentCard);
            hasFeedDirty = true;
          }
          for (const n of rec.addedNodes || []) {
            if (n.nodeType !== 1 || isIgnoredNode(n)) continue;
            if (cardSelector && n.matches?.(cardSelector)) {
              dirtyAdded.add(n);
              hasFeedDirty = true;
              if (routeKind2 === "search") hasSearchDirty = true;
            } else if (cardSelector && n.closest?.(cardSelector)) {
              dirtyMutated.add(n.closest(cardSelector));
              hasFeedDirty = true;
            } else if (n.childElementCount > 0 && cardSelector) {
              const nested = n.querySelectorAll(cardSelector);
              if (nested.length > 0) {
                for (const c of nested) dirtyAdded.add(c);
                hasFeedDirty = true;
                if (routeKind2 === "search") hasSearchDirty = true;
              }
            }
            if (n.matches?.(DETAIL_SELECTOR) || n.childElementCount > 0 && n.querySelector?.(DETAIL_SELECTOR)) {
              hasDetailDirty = true;
            }
            if (n.matches?.(HEADER_SELECTOR) || n.childElementCount > 0 && n.querySelector?.(HEADER_SELECTOR)) {
              hasHeaderDirty = true;
            }
            if (routeKind2 === "channel" && seasonSelector) {
              if (n.matches?.(seasonSelector) || n.childElementCount > 0 && n.querySelector?.(seasonSelector)) {
                dirtySeason = true;
                hasFeedDirty = true;
              }
            }
          }
          for (const n of rec.removedNodes || []) {
            if (n.nodeType !== 1) continue;
            if (elToId.has(n)) {
              dirtyRemoved.add(n);
              hasFeedDirty = true;
            } else if (parentCard) {
              dirtyMutated.add(parentCard);
              hasFeedDirty = true;
            } else if (n.childElementCount > 0 || recordsById.size > 0) {
              for (const tracked of recordsById.values()) {
                if (tracked.el && tracked.el.isConnected === false && !dirtyRemoved.has(tracked.el)) {
                  dirtyRemoved.add(tracked.el);
                  hasFeedDirty = true;
                }
              }
            }
            if (routeKind2 === "search" && cardSelector && (n.matches?.(cardSelector) || n.childElementCount > 0)) {
              hasSearchDirty = true;
            }
          }
        } else if (rec.type === "characterData" || rec.type === "attributes") {
          const card = cardSelector ? targetEl.closest?.(cardSelector) : null;
          if (card) {
            dirtyMutated.add(card);
            hasFeedDirty = true;
            if (routeKind2 === "search") hasSearchDirty = true;
          }
        }
      }
      if (!hasFeedDirty && !hasHeaderDirty && !hasDetailDirty && !hasSearchDirty && ignoredInBatch > 0) {
        metrics.ignoredMutationCount += ignoredInBatch;
      }
      return { hasFeedDirty, hasHeaderDirty, hasDetailDirty, hasSearchDirty };
    }
    function extractOne(el) {
      metrics.extractedCardCount += 1;
      return extractCard(el);
    }
    function upsertCardElement(el, added, updated, processedIds) {
      const t = extractOne(el);
      if (!t || !t.id) return;
      if (processedIds.has(t.id)) return;
      const existing = recordsById.get(t.id);
      if (!existing) {
        processedIds.add(t.id);
        bindCardRecord(el, t, "live");
        added.push(t);
        metrics.addedCardCount += 1;
        return;
      }
      if (existing.el && existing.el !== el && existing.el.isConnected && existing.status === "live") {
        return;
      }
      processedIds.add(t.id);
      const nextSig = computeFeedFieldSig(t);
      const prevItem = existing.data;
      const prevStatus = existing.status;
      const changed = nextSig !== existing.fieldSig || prevStatus !== "live";
      bindCardRecord(el, t, "live");
      if (changed) {
        updated.push({ item: t, prevItem, reborn: prevStatus !== "live" });
        metrics.updatedCardCount += 1;
      }
    }
    function runFullScan(doc, { routeKind: routeKind2 = "explore", includeCurrentVideo = true } = {}) {
      metrics.fullScanCount += 1;
      clearDirty();
      initialized = true;
      const added = [];
      const updated = [];
      const removed = [];
      const seenThisScan = /* @__PURE__ */ new Set();
      const cards = cardSelector ? [...doc?.querySelectorAll?.(cardSelector) || []].filter((el) => !isIgnoredNode(el)) : [];
      const seasonNodes = routeKind2 === "channel" ? getSeasonNodes() || [] : [];
      const currentNode = includeCurrentVideo ? getCurrentVideoNode() : null;
      const allNodes = [...currentNode ? [currentNode] : [], ...cards, ...seasonNodes];
      for (const el of allNodes) {
        upsertCardElement(el, added, updated, seenThisScan);
      }
      for (const [id, rec] of [...recordsById.entries()]) {
        if (!seenThisScan.has(id) && (!rec.el || !rec.el.isConnected)) {
          recordsById.delete(id);
          removed.push(id);
          metrics.removedCardCount += 1;
        }
      }
      if (batchRefresh.active && seenThisScan.size > 0) {
        finishBatchRefresh({ timedOut: false });
      }
      return {
        added,
        updated,
        removed,
        recycled: [],
        seasonDirty: false,
        liveCount: liveRecordCount(),
        batchCompleted: batchRefresh.active === false && seenThisScan.size > 0
      };
    }
    function flushIncremental({ routeKind: routeKind2 = "explore", virtualScrollActive = false } = {}) {
      metrics.incrementalScanCount += 1;
      const added = [];
      const updated = [];
      const removed = [];
      const recycled = [];
      const processedIds = /* @__PURE__ */ new Set();
      const addedCandidates = [...dirtyAdded];
      const mutatedCandidates = [...dirtyMutated];
      const removedCandidates = [...dirtyRemoved];
      const hadSeasonDirty = dirtySeason;
      clearDirty();
      const addedSet = new Set(addedCandidates);
      for (const el of mutatedCandidates) {
        if (!el?.isConnected || isIgnoredNode(el)) continue;
        const oldId = elToId.get(el);
        const t = extractOne(el);
        if (!t || !t.id) continue;
        if (processedIds.has(t.id)) continue;
        if (oldId && oldId !== t.id) {
          const oldRec = recordsById.get(oldId);
          if (oldRec?.el === el) {
            recordsById.delete(oldId);
            removed.push(oldId);
            metrics.removedCardCount += 1;
          }
        }
        const existing = recordsById.get(t.id);
        if (!existing) {
          processedIds.add(t.id);
          bindCardRecord(el, t, "live");
          added.push(t);
          metrics.addedCardCount += 1;
        } else if (existing.el === el || !existing.el?.isConnected || existing.status !== "live") {
          processedIds.add(t.id);
          const nextSig = computeFeedFieldSig(t);
          const prevItem = existing.data;
          const prevStatus = existing.status;
          bindCardRecord(el, t, "live");
          if (nextSig !== existing.fieldSig || prevStatus !== "live") {
            updated.push({ item: t, prevItem, reborn: prevStatus !== "live" });
            metrics.updatedCardCount += 1;
          }
        }
        addedSet.delete(el);
      }
      for (const el of addedCandidates) {
        if (!addedSet.has(el) || !el?.isConnected || isIgnoredNode(el)) continue;
        upsertCardElement(el, added, updated, processedIds);
      }
      if (routeKind2 === "channel" && hadSeasonDirty) {
        for (const el of getSeasonNodes() || []) {
          if (!el?.isConnected || isIgnoredNode(el)) continue;
          upsertCardElement(el, added, updated, processedIds);
        }
      }
      const removalTargets = [];
      for (const removedEl of removedCandidates) {
        const id = elToId.get(removedEl);
        if (!id) continue;
        const rec = recordsById.get(id);
        if (!rec || rec.el !== removedEl || rec.el.isConnected) continue;
        removalTargets.push({ id, rec });
      }
      for (const [id, rec] of recordsById.entries()) {
        if (rec.status === "live" && rec.el && !rec.el.isConnected && !removalTargets.some((x) => x.id === id)) {
          removalTargets.push({ id, rec });
        }
      }
      const candidateDeleteIds = new Set(removalTargets.map((x) => x.id));
      const remainingConnectedCount = [...recordsById.values()].filter(
        (rec) => !candidateDeleteIds.has(rec.id) && rec.status === "live" && rec.el?.isConnected
      ).length;
      for (const { id, rec } of removalTargets) {
        if (remainingConnectedCount > 0 && virtualScrollActive && !batchRefresh.active) {
          if (rec.status !== "recycled") {
            rec.status = "recycled";
            recycled.push(id);
            metrics.recycledCardCount += 1;
          }
        } else {
          elToId.delete(rec.el);
          recordsById.delete(id);
          removed.push(id);
          metrics.removedCardCount += 1;
        }
      }
      let batchCompleted = false;
      if (batchRefresh.active && (added.length > 0 || updated.length > 0)) {
        finishBatchRefresh({ timedOut: false });
        batchCompleted = true;
      }
      return {
        added,
        updated,
        removed,
        recycled,
        seasonDirty: hadSeasonDirty,
        liveCount: liveRecordCount(),
        batchCompleted
      };
    }
    function liveRecordCount() {
      let count = 0;
      for (const rec of recordsById.values()) {
        if (rec.status === "live") count += 1;
      }
      return count;
    }
    function getMetrics() {
      let recycledCount = 0;
      for (const rec of recordsById.values()) {
        if (rec.status === "recycled") recycledCount += 1;
      }
      return Object.freeze({
        ...metrics,
        trackedCount: recordsById.size,
        liveCount: liveRecordCount(),
        recycledCount,
        initialized,
        batchActive: batchRefresh.active,
        batchTimedOut: batchRefresh.timedOut
      });
    }
    return {
      classifyMutations,
      runFullScan,
      flushIncremental,
      reset,
      startBatchRefresh,
      finishBatchRefresh,
      hasId: (id) => recordsById.has(id),
      getRecord: (id) => recordsById.get(id) || null,
      getAllItems: () => [...recordsById.values()].map((r) => r.data),
      isInitialized: () => initialized,
      isBatchActive: () => batchRefresh.active,
      getBatchState: () => ({ ...batchRefresh }),
      getMetrics
    };
  }

  // src/sites/bilibili/player-borrow.js
  var PLAYER_HOST_SELECTOR = "#bilibili-player";
  function isNodeVisible(el) {
    return Boolean(el && el.nodeType === 1 && !el.hidden);
  }
  function createPlayerBorrowManager({
    doc = typeof document !== "undefined" ? document : null,
    win = typeof window !== "undefined" ? window : globalThis,
    onStateChange = null
  } = {}) {
    let active = null;
    let waitCleanup = null;
    let borrowCount = 0;
    let releaseCount = 0;
    let parentReplacedCount = 0;
    let lastParentReplaced = false;
    let fallbackReason = "";
    function notify() {
      onStateChange?.(getState());
    }
    function countPlayingVideos() {
      if (!doc?.querySelectorAll) return 0;
      let count = 0;
      for (const v of doc.querySelectorAll("video")) {
        if (v && !v.paused && !v.ended) count += 1;
      }
      return count;
    }
    function pauseHostMedia(host) {
      if (!host?.querySelectorAll) return;
      for (const media of host.querySelectorAll("video, audio")) {
        try {
          if (!media.paused && typeof media.pause === "function") media.pause();
        } catch {
        }
      }
    }
    function pauseOtherMedia(exceptHost) {
      if (!doc?.querySelectorAll) return;
      for (const media of doc.querySelectorAll("video, audio")) {
        if (exceptHost && (media === exceptHost || exceptHost.contains?.(media))) continue;
        try {
          if (!media.paused && typeof media.pause === "function") media.pause();
        } catch {
        }
      }
    }
    function findStrayHosts(currentHost) {
      if (!doc?.querySelectorAll) return [];
      const found = [...doc.querySelectorAll(PLAYER_HOST_SELECTOR)];
      return found.filter((el) => el !== currentHost);
    }
    function cancelWait() {
      if (!waitCleanup) return;
      const fn = waitCleanup;
      waitCleanup = null;
      try {
        fn();
      } catch {
      }
    }
    function reconcileReplacement() {
      if (!active) return { replaced: false };
      const anchorConnected = Boolean(active.anchor && active.anchor.isConnected);
      const parentConnected = Boolean(active.parent && active.parent.isConnected);
      const hostConnected = Boolean(active.host && active.host.isConnected);
      const slotConnected = Boolean(active.slot && active.slot.isConnected);
      const strayHosts = findStrayHosts(active.host);
      const replaced = !anchorConnected && !parentConnected || !hostConnected || strayHosts.length > 0 || !slotConnected && !parentConnected && !anchorConnected;
      if (!replaced) return { replaced: false };
      const stale = active;
      active = null;
      parentReplacedCount += 1;
      lastParentReplaced = true;
      pauseHostMedia(stale.host);
      try {
        stale.host?.classList?.remove?.("xim-video-lifted", "xim-video-inline");
        stale.host?.removeAttribute?.("data-native-player");
        if (stale.host?.isConnected && (strayHosts.length > 0 || !parentConnected)) {
          stale.host.remove();
        }
      } catch {
      }
      try {
        if (stale.anchor?.isConnected) stale.anchor.remove();
      } catch {
      }
      try {
        if (stale.slot?.isConnected) stale.slot.classList?.remove?.("is-playing");
      } catch {
      }
      notify();
      return { replaced: true };
    }
    function release({ pauseMedia = true, reason = "release" } = {}) {
      cancelWait();
      if (!active) {
        return { released: false, reason, restoredToOrigin: false, parentReplaced: lastParentReplaced };
      }
      const record = active;
      active = null;
      releaseCount += 1;
      if (pauseMedia) {
        pauseHostMedia(record.host);
      }
      try {
        record.host.classList?.remove?.("xim-video-lifted", "xim-video-inline");
        record.host.removeAttribute?.("data-native-player");
        if (record.origStyle == null) record.host.removeAttribute?.("style");
        else record.host.setAttribute?.("style", record.origStyle);
      } catch {
      }
      let restoredToOrigin = false;
      let parentReplaced = false;
      const strayHosts = findStrayHosts(record.host);
      const anchorConnected = Boolean(record.anchor?.isConnected);
      const parentConnected = Boolean(record.parent?.isConnected);
      if (strayHosts.length > 0) {
        parentReplaced = true;
        parentReplacedCount += 1;
        try {
          if (record.host?.isConnected) record.host.remove();
        } catch {
        }
      } else if (anchorConnected) {
        try {
          record.anchor.replaceWith(record.host);
          restoredToOrigin = true;
        } catch {
          restoredToOrigin = false;
        }
      } else if (parentConnected) {
        try {
          const beforeNode = record.nextSibling?.parentNode === record.parent ? record.nextSibling : null;
          record.parent.insertBefore(record.host, beforeNode);
          restoredToOrigin = true;
        } catch {
          restoredToOrigin = false;
        }
      } else {
        parentReplaced = true;
        parentReplacedCount += 1;
        try {
          if (record.host?.isConnected) record.host.remove();
        } catch {
        }
      }
      try {
        if (record.anchor?.isConnected) record.anchor.remove();
      } catch {
      }
      try {
        if (record.slot?.isConnected) record.slot.classList?.remove?.("is-playing");
      } catch {
      }
      lastParentReplaced = parentReplaced;
      notify();
      return { released: true, reason, restoredToOrigin, parentReplaced };
    }
    function borrow(slot, { targetUrl = "", contentId = "", autoPlay = true } = {}) {
      if (!doc || !slot || !slot.isConnected) {
        fallbackReason = "slot-unavailable";
        notify();
        return { ok: false, reason: fallbackReason, host: null, sameIdentity: false };
      }
      reconcileReplacement();
      if (active && active.slot === slot && active.host?.isConnected && slot.contains?.(active.host) && (active.anchor?.isConnected || active.parent?.isConnected)) {
        active.targetUrl = targetUrl || active.targetUrl;
        active.contentId = contentId || active.contentId;
        pauseOtherMedia(active.host);
        if (autoPlay) {
          const vid = active.host.querySelector?.("video");
          if (vid?.paused && typeof vid.play === "function") {
            try {
              vid.play()?.catch?.(() => {
              });
            } catch {
            }
          }
        }
        notify();
        return { ok: true, reused: true, host: active.host, sameIdentity: true };
      }
      if (active) {
        release({ pauseMedia: true, reason: "reborrow" });
      }
      const host = doc.getElementById?.("bilibili-player") || doc.querySelector?.(PLAYER_HOST_SELECTOR);
      if (!host || !host.isConnected || !host.parentNode) {
        fallbackReason = "player-host-missing";
        notify();
        return { ok: false, reason: fallbackReason, host: null, sameIdentity: false };
      }
      const parent = host.parentNode;
      const nextSibling = host.nextSibling;
      const origStyle = host.getAttribute?.("style") ?? null;
      const anchor = doc.createComment ? doc.createComment("dingbili-player-anchor") : null;
      if (anchor) {
        parent.insertBefore(anchor, host);
      }
      slot.innerHTML = "";
      slot.classList?.add?.("is-playing");
      slot.appendChild(host);
      host.classList?.add?.("xim-video-lifted", "xim-video-inline");
      host.setAttribute?.("data-native-player", "1");
      if (host.style) {
        host.style.cssText = "position:absolute;inset:0;width:100%;height:100%;opacity:1;pointer-events:auto;background:#000;";
      }
      active = {
        host,
        anchor,
        parent,
        nextSibling,
        origStyle,
        slot,
        targetUrl,
        contentId
      };
      borrowCount += 1;
      fallbackReason = "";
      lastParentReplaced = false;
      pauseOtherMedia(host);
      if (autoPlay) {
        const vid = host.querySelector?.("video");
        if (vid && typeof vid.play === "function") {
          try {
            vid.play()?.catch?.(() => {
            });
          } catch {
          }
        }
      }
      notify();
      return { ok: true, reused: false, host, sameIdentity: true };
    }
    function waitForHost({ timeoutMs = 2500, sessionScope = null, isActive = null } = {}) {
      cancelWait();
      const existing = doc?.getElementById?.("bilibili-player") || doc?.querySelector?.(PLAYER_HOST_SELECTOR);
      if (existing && existing.isConnected) {
        return Promise.resolve(existing);
      }
      const root = doc?.body || doc?.documentElement;
      const MutationObs = win?.MutationObserver || globalThis.MutationObserver;
      if (!root || typeof MutationObs !== "function") {
        return Promise.resolve(null);
      }
      return new Promise((resolve) => {
        let settled = false;
        let timerId = 0;
        const setT = sessionScope?.setTimeout ? sessionScope.setTimeout : win.setTimeout.bind(win);
        const clrT = sessionScope?.clearTimeout ? sessionScope.clearTimeout : win.clearTimeout.bind(win);
        let obs = null;
        const finish = (host) => {
          if (settled) return;
          settled = true;
          if (waitCleanup === cleanup) waitCleanup = null;
          if (timerId) {
            clrT(timerId);
            timerId = 0;
          }
          try {
            obs?.disconnect?.();
          } catch {
          }
          resolve(host || null);
        };
        const cleanup = () => finish(null);
        waitCleanup = cleanup;
        const check = () => {
          if (settled) return;
          if (isActive && !isActive()) {
            finish(null);
            return;
          }
          const host = doc.getElementById?.("bilibili-player") || doc.querySelector?.(PLAYER_HOST_SELECTOR);
          if (host && host.isConnected) {
            finish(host);
          }
        };
        obs = new MutationObs(check);
        obs.observe(root, { childList: true, subtree: true });
        sessionScope?.addObserver?.(obs);
        sessionScope?.onDispose?.(cleanup);
        timerId = setT(() => finish(null), timeoutMs);
      });
    }
    function readMultiPartList() {
      if (!doc?.querySelectorAll) return [];
      const baseHref = win?.location?.href || "https://www.bilibili.com/";
      const curTarget = parseVideoTarget(baseHref);
      const candidates = [
        ...doc.querySelectorAll(
          ".video-pod__list .pod-item a[href], #multi_page .list-box li a[href], [data-part-list] a[href], .video-pod__list .pod-item[data-part], #multi_page .list-box li[data-part]"
        )
      ];
      const items = [];
      const seenParts = /* @__PURE__ */ new Set();
      for (const el of candidates) {
        if (!isNodeVisible(el) || el.closest?.(".dingbili-theme-shell")) continue;
        const rawHref = el.getAttribute?.("href") || el.dataset?.href || "";
        let parsed = rawHref ? parseVideoTarget(rawHref, baseHref) : null;
        const explicitPart = el.dataset?.part || el.dataset?.p || "";
        if (!parsed && explicitPart && curTarget) {
          try {
            const u = new URL(curTarget.targetUrl);
            u.searchParams.set("p", explicitPart);
            parsed = parseVideoTarget(u.href, baseHref);
          } catch {
            parsed = null;
          }
        }
        if (!parsed) continue;
        const part = parsed.part || explicitPart || String(items.length + 1);
        if (seenParts.has(part)) continue;
        seenParts.add(part);
        const isCurrent = el.classList?.contains("on") || el.classList?.contains("active") || el.closest?.(".on, .active") !== null || el.getAttribute?.("aria-current") === "page" || el.getAttribute?.("aria-current") === "true" || (curTarget?.part ? curTarget.part === part : part === "1" && items.length === 0);
        items.push({
          part,
          title: (el.getAttribute?.("title") || el.textContent || `P${part}`).trim(),
          href: parsed.targetUrl,
          active: Boolean(isCurrent),
          element: el
        });
      }
      return items;
    }
    function getState() {
      return {
        borrowed: Boolean(active),
        hostId: active ? active.host.id || "bilibili-player" : "",
        targetUrl: active ? active.targetUrl : "",
        contentId: active ? active.contentId : "",
        anchorConnected: Boolean(active?.anchor?.isConnected),
        parentReplaced: lastParentReplaced,
        parentReplacedCount,
        borrowCount,
        releaseCount,
        fallbackReason,
        playingVideoCount: countPlayingVideos()
      };
    }
    return Object.freeze({
      borrow,
      release,
      reconcileReplacement,
      waitForHost,
      readMultiPartList,
      getState
    });
  }

  // src/sites/bilibili/search-state.js
  var DEFAULT_SEARCH_TIMEOUT_MS = 6e3;
  var SEARCH_SORTS = Object.freeze(["综合排序", "最多播放", "最新发布", "最多弹幕", "最多收藏"]);
  function readSearchKeyword(searchString = "") {
    const params = new URLSearchParams(String(searchString || ""));
    return params.get("keyword") || params.get("q") || "";
  }
  function matchChannelsByKeyword(channels, keyword) {
    const clean = String(keyword || "").trim().toLocaleLowerCase();
    if (!clean) return [];
    const matches = [];
    for (const c of channels || []) {
      if (!c) continue;
      const hay = `${c.name || ""} ${c.handle || ""} ${c.label || ""} ${c.id || ""}`.toLocaleLowerCase();
      if (!hay.includes(clean)) continue;
      const href = resolveChannelUrl(c);
      if (!href) continue;
      matches.push({ ...c, href });
    }
    return matches;
  }
  function createSearchActionState({ timeoutMs = DEFAULT_SEARCH_TIMEOUT_MS } = {}) {
    let pending = null;
    function canStartAction() {
      return !(pending && !pending.timedOut);
    }
    function startAction({
      kind,
      label = "",
      direction = "",
      beforeSig = "",
      beforePage = "1",
      beforeSort = "",
      now = Date.now()
    } = {}) {
      if (!canStartAction()) return null;
      pending = {
        kind: kind === "sort" ? "sort" : "page",
        label: String(label || ""),
        direction: String(direction || ""),
        beforeSig: String(beforeSig || ""),
        beforePage: String(beforePage || "1"),
        beforeSort: String(beforeSort || ""),
        startedAt: now,
        until: now + timeoutMs,
        timedOut: false,
        retryCount: 0
      };
      return { ...pending };
    }
    function evaluate({ sig = "", page = "1", activeSort = "", rowCount = 0, now = Date.now() } = {}) {
      if (!pending) return { state: "idle", pending: null };
      const confirmed = pending.kind === "page" ? rowCount > 0 && (String(page || "1") !== pending.beforePage || String(sig || "") !== pending.beforeSig) : rowCount > 0 && (String(sig || "") !== pending.beforeSig || Boolean(activeSort) && activeSort === pending.label && activeSort !== pending.beforeSort);
      if (confirmed) {
        pending = null;
        return { state: "confirmed", pending: null };
      }
      if (now >= pending.until) {
        pending.timedOut = true;
        return { state: "timeout", pending: { ...pending } };
      }
      return { state: "pending", pending: { ...pending } };
    }
    function prepareRetry(now = Date.now()) {
      if (!pending || !pending.timedOut) return null;
      pending.timedOut = false;
      pending.retryCount += 1;
      pending.startedAt = now;
      pending.until = now + timeoutMs;
      return { ...pending };
    }
    function clear() {
      pending = null;
    }
    return {
      canStartAction,
      startAction,
      evaluate,
      prepareRetry,
      clear,
      getState: () => pending ? { ...pending } : null
    };
  }

  // src/userscript/metadata.js
  var UPSTREAM_PROVENANCE = Object.freeze({
    directUpstreamRepo: "https://github.com/Jack-Cherish/BiliShu",
    directUpstreamVersion: "0.6.1",
    directUpstreamCommit: "da8b9722a778c94440e826a02559c8da3692b546",
    directUpstreamFile: "bilishu.user.js",
    directUpstreamSha256: "F4564526588ED6455ACFD2578357A5D2BADC388E3E7CF0FA97D43FED5613837E",
    directUpstreamBytes: 597474,
    directUpstreamLines: 11586,
    ancestorRepo: "https://github.com/czm15053/linuxdo-idea-ui",
    ancestorCommit: "88653fc24432f6dfc61b26d488afc74f05eb230c",
    ancestorCopyright: "Copyright (c) 2026 czm15053",
    license: "MIT"
  });
  var APPROVED_MATCHES = Object.freeze([
    "https://www.bilibili.com/*",
    "https://search.bilibili.com/*"
  ]);
  var APPROVED_GRANTS = Object.freeze(["none"]);
  var USERSCRIPT_METADATA = Object.freeze({
    name: "DingBili · B站钉钉皮肤",
    namespace: "https://github.com/meredithfyc1001/DingBili",
    version: "0.1.0-p1.8",
    author: "DingBili contributors (derived from Jack-Cherish/BiliShu 0.6.1 & czm15053/linuxdo-idea-ui)",
    description: "基于 Jack-Cherish/BiliShu (0.6.1) 二次开发的钉钉风格 B 站浏览器增强脚本，保留钉钉、飞书与企业微信三套主题及 B 站原生视频、搜索与评论能力。",
    match: APPROVED_MATCHES,
    grant: APPROVED_GRANTS,
    runAt: "document-start",
    noframes: true,
    license: "MIT"
  });
  var LICENSE_BANNER = `/*! DingBili — DingTalk-style Bilibili Userscript
 * Project repository: https://github.com/meredithfyc1001/DingBili
 * Direct upstream: Jack-Cherish/BiliShu v${UPSTREAM_PROVENANCE.directUpstreamVersion} (commit ${UPSTREAM_PROVENANCE.directUpstreamCommit})
 * Original upstream: Derived from czm15053/linuxdo-idea-ui (xhs/ + x/ video styles)
 * Upstream commit: ${UPSTREAM_PROVENANCE.ancestorCommit}
 * DingBili changes: Modular single-file build pipeline, frozen baseline harness, and subsequent P1 architecture/bugfix iterations.
 *
The MIT License (MIT)

Copyright (c) 2026 czm15053
Copyright (c) 2026 Jack-Cherish/BiliShu contributors
Copyright (c) 2026 DingBili contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/`;

  // src/core/history.js
  function installHistoryBridge(win, onRouteChange, { ownerId = "dingbili-document-router" } = {}) {
    const historyObj = win.history;
    const prevPush = historyObj.pushState;
    const prevReplace = historyObj.replaceState;
    let active = true;
    let installed = true;
    let dispatching = false;
    let lastTickHref = "";
    let inSameTick = false;
    const notify = (source) => {
      if (!active || dispatching) return;
      const currentHref = String(win.location?.href ?? "");
      if (inSameTick && currentHref === lastTickHref) {
        return;
      }
      lastTickHref = currentHref;
      inSameTick = true;
      queueMicrotask(() => {
        inSameTick = false;
      });
      dispatching = true;
      try {
        onRouteChange({ source, href: currentHref });
      } finally {
        dispatching = false;
      }
    };
    const wrappedPush = function pushState(...args) {
      const out = prevPush.apply(this, args);
      if (active) notify("pushState");
      return out;
    };
    const wrappedReplace = function replaceState(...args) {
      const out = prevReplace.apply(this, args);
      if (active) notify("replaceState");
      return out;
    };
    const onPopState = () => notify("popstate");
    const onHashChange = () => notify("hashchange");
    historyObj.pushState = wrappedPush;
    historyObj.replaceState = wrappedReplace;
    win.addEventListener("popstate", onPopState);
    win.addEventListener("hashchange", onHashChange);
    return {
      ownerId,
      isOwnedPushState: () => active && historyObj.pushState === wrappedPush,
      isOwnedReplaceState: () => active && historyObj.replaceState === wrappedReplace,
      uninstall() {
        if (!installed && !active) return;
        active = false;
        installed = false;
        win.removeEventListener("popstate", onPopState);
        win.removeEventListener("hashchange", onHashChange);
        if (historyObj.pushState === wrappedPush) {
          historyObj.pushState = prevPush;
        }
        if (historyObj.replaceState === wrappedReplace) {
          historyObj.replaceState = prevReplace;
        }
      }
    };
  }

  // src/core/ownership.js
  function createSessionScope(win = typeof window !== "undefined" ? window : globalThis) {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const listeners = [];
    const observers = /* @__PURE__ */ new Set();
    const timeouts = /* @__PURE__ */ new Set();
    const intervals = /* @__PURE__ */ new Set();
    const rafs = /* @__PURE__ */ new Set();
    const nodes = /* @__PURE__ */ new Set();
    const disposers = [];
    let disposed = false;
    const setTimeoutFn = typeof win.setTimeout === "function" ? win.setTimeout.bind(win) : setTimeout;
    const clearTimeoutFn = typeof win.clearTimeout === "function" ? win.clearTimeout.bind(win) : clearTimeout;
    const setIntervalFn = typeof win.setInterval === "function" ? win.setInterval.bind(win) : setInterval;
    const clearIntervalFn = typeof win.clearInterval === "function" ? win.clearInterval.bind(win) : clearInterval;
    const rafFn = typeof win.requestAnimationFrame === "function" ? win.requestAnimationFrame.bind(win) : (cb) => setTimeoutFn(cb, 16);
    const cancelRafFn = typeof win.cancelAnimationFrame === "function" ? win.cancelAnimationFrame.bind(win) : (id) => clearTimeoutFn(id);
    function addListener(target, type, fn, options) {
      if (disposed || !target || typeof target.addEventListener !== "function") return () => {
      };
      target.addEventListener(type, fn, options);
      const entry = { target, type, fn, options };
      listeners.push(entry);
      return () => {
        const idx = listeners.indexOf(entry);
        if (idx !== -1) {
          listeners.splice(idx, 1);
          target.removeEventListener(type, fn, options);
        }
      };
    }
    function addObserver(observer) {
      if (disposed) {
        observer?.disconnect?.();
        return observer;
      }
      if (observer) observers.add(observer);
      return observer;
    }
    function removeObserver(observer) {
      if (!observer) return;
      observers.delete(observer);
      try {
        observer.disconnect?.();
      } catch {
      }
    }
    function scheduleTimeout(fn, ms) {
      if (disposed) return 0;
      const id = setTimeoutFn(() => {
        timeouts.delete(id);
        if (!disposed) fn();
      }, ms);
      timeouts.add(id);
      return id;
    }
    function cancelTimeout(id) {
      if (!id) return;
      timeouts.delete(id);
      clearTimeoutFn(id);
    }
    function scheduleInterval(fn, ms) {
      if (disposed) return 0;
      const id = setIntervalFn(() => {
        if (!disposed) fn();
      }, ms);
      intervals.add(id);
      return id;
    }
    function cancelInterval(id) {
      if (!id) return;
      intervals.delete(id);
      clearIntervalFn(id);
    }
    function scheduleRaf(fn) {
      if (disposed) return 0;
      const id = rafFn((ts) => {
        rafs.delete(id);
        if (!disposed) fn(ts);
      });
      rafs.add(id);
      return id;
    }
    function cancelRaf(id) {
      if (!id) return;
      rafs.delete(id);
      cancelRafFn(id);
    }
    function trackNode(node) {
      if (disposed) {
        node?.remove?.();
        return node;
      }
      if (node) nodes.add(node);
      return node;
    }
    function onDispose(fn) {
      if (typeof fn !== "function") return;
      if (disposed) {
        try {
          fn();
        } catch {
        }
        return;
      }
      disposers.push(fn);
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      try {
        controller?.abort();
      } catch {
      }
      for (let i = disposers.length - 1; i >= 0; i -= 1) {
        try {
          disposers[i]();
        } catch {
        }
      }
      disposers.length = 0;
      for (const obs of observers) {
        try {
          obs.disconnect();
        } catch {
        }
      }
      observers.clear();
      for (const entry of listeners) {
        try {
          entry.target.removeEventListener(entry.type, entry.fn, entry.options);
        } catch {
        }
      }
      listeners.length = 0;
      for (const id of timeouts) clearTimeoutFn(id);
      timeouts.clear();
      for (const id of intervals) clearIntervalFn(id);
      intervals.clear();
      for (const id of rafs) cancelRafFn(id);
      rafs.clear();
      for (const node of nodes) {
        try {
          if (node?.isConnected) node.remove();
        } catch {
        }
      }
      nodes.clear();
    }
    function stats() {
      return {
        listeners: listeners.length,
        observers: observers.size,
        timeouts: timeouts.size,
        intervals: intervals.size,
        rafs: rafs.size,
        nodes: nodes.size,
        disposed
      };
    }
    return {
      get signal() {
        return controller ? controller.signal : void 0;
      },
      get isDisposed() {
        return disposed;
      },
      addListener,
      addObserver,
      removeObserver,
      setTimeout: scheduleTimeout,
      clearTimeout: cancelTimeout,
      setInterval: scheduleInterval,
      clearInterval: cancelInterval,
      requestAnimationFrame: scheduleRaf,
      cancelAnimationFrame: cancelRaf,
      trackNode,
      onDispose,
      dispose,
      stats
    };
  }
  function createDocumentOwnership(doc = document) {
    let titleState = { owned: false, origTitle: "", lastWrittenTitle: null };
    let applyingTitle = false;
    const ownedIcons = /* @__PURE__ */ new Map();
    let injectedIcon = null;
    let injectedIconId = "bilishu-favicon";
    let applyingFavicon = false;
    const ownedClasses = /* @__PURE__ */ new Map();
    const ownedAttrs = /* @__PURE__ */ new Map();
    const ownedStyles = /* @__PURE__ */ new Map();
    const ownedInert = /* @__PURE__ */ new Map();
    let focusState = { captured: false, origFocus: null };
    function setTitle(nextTitle) {
      const target = String(nextTitle ?? "");
      if (!titleState.owned) {
        titleState = { owned: true, origTitle: doc.title, lastWrittenTitle: target };
      } else if (doc.title !== titleState.lastWrittenTitle) {
        titleState.origTitle = doc.title;
        titleState.lastWrittenTitle = target;
      } else {
        titleState.lastWrittenTitle = target;
      }
      if (doc.title !== target) {
        applyingTitle = true;
        try {
          doc.title = target;
        } finally {
          applyingTitle = false;
        }
      }
    }
    function notifyHostTitleMutation() {
      if (applyingTitle || !titleState.owned) return;
      if (doc.title !== titleState.lastWrittenTitle) {
        titleState.origTitle = doc.title;
      }
    }
    function restoreTitle() {
      if (!titleState.owned) return;
      if (doc.title === titleState.lastWrittenTitle) {
        applyingTitle = true;
        try {
          doc.title = titleState.origTitle;
        } finally {
          applyingTitle = false;
        }
      }
      titleState = { owned: false, origTitle: "", lastWrittenTitle: null };
    }
    function applyFavicon(href, { injectedId = "bilishu-favicon" } = {}) {
      const head = doc.head;
      if (!head || applyingFavicon) return;
      injectedIconId = injectedId;
      applyingFavicon = true;
      try {
        const iconLinks = [...head.querySelectorAll("link[rel='icon'], link[rel~='icon']")];
        for (const link2 of iconLinks) {
          if (link2 === injectedIcon || link2.dataset?.dingbiliFavicon === "1") continue;
          const curId = link2.getAttribute("id");
          const curHref = link2.getAttribute("href");
          let rec = ownedIcons.get(link2);
          if (!rec) {
            rec = {
              hadId: link2.hasAttribute("id"),
              origId: curId,
              removedId: false,
              hadHref: link2.hasAttribute("href"),
              origHref: curHref,
              writtenHref: null
            };
            ownedIcons.set(link2, rec);
          } else {
            if (curHref !== rec.writtenHref && curHref !== href) {
              rec.hadHref = link2.hasAttribute("href");
              rec.origHref = curHref;
            }
            if (curId && curId !== injectedId && curId !== rec.origId) {
              rec.hadId = true;
              rec.origId = curId;
              rec.removedId = false;
            }
          }
          if (curId === injectedId) {
            link2.removeAttribute("id");
            rec.removedId = true;
          }
          if (curHref !== href) {
            link2.setAttribute("href", href);
          }
          rec.writtenHref = href;
        }
        let link = injectedIcon && injectedIcon.isConnected ? injectedIcon : doc.getElementById(injectedId);
        if (link && link.dataset?.dingbiliFavicon !== "1") {
          link = null;
        }
        if (!link) {
          link = doc.createElement("link");
          link.id = injectedId;
          link.rel = "icon";
          link.type = "image/svg+xml";
          if (link.dataset) link.dataset.dingbiliFavicon = "1";
          link.setAttribute("href", href);
          head.appendChild(link);
        } else if (link.getAttribute("href") !== href) {
          link.setAttribute("href", href);
        }
        injectedIcon = link;
      } finally {
        applyingFavicon = false;
      }
    }
    function restoreFavicons() {
      applyingFavicon = true;
      try {
        if (injectedIcon?.isConnected) injectedIcon.remove();
        const stray = doc.getElementById?.(injectedIconId);
        if (stray && stray.dataset?.dingbiliFavicon === "1") {
          stray.remove();
        }
        injectedIcon = null;
        for (const [link, rec] of ownedIcons.entries()) {
          if (!link.isConnected) continue;
          if (link.getAttribute("href") === rec.writtenHref) {
            if (rec.hadHref && rec.origHref !== null) {
              link.setAttribute("href", rec.origHref);
            } else {
              link.removeAttribute("href");
            }
          }
          if (rec.removedId && !link.hasAttribute("id") && rec.hadId && rec.origId !== null) {
            link.setAttribute("id", rec.origId);
          }
        }
        ownedIcons.clear();
      } finally {
        applyingFavicon = false;
      }
    }
    function addRootClass(cls) {
      const html = doc.documentElement;
      if (!html) return;
      if (!ownedClasses.has(cls)) {
        ownedClasses.set(cls, html.classList.contains(cls));
      }
      html.classList.add(cls);
    }
    function toggleRootClass(cls, force) {
      const html = doc.documentElement;
      if (!html) return;
      if (!ownedClasses.has(cls)) {
        ownedClasses.set(cls, html.classList.contains(cls));
      }
      html.classList.toggle(cls, Boolean(force));
    }
    function setRootAttr(name, value) {
      const html = doc.documentElement;
      if (!html) return;
      const next = String(value);
      const cur = html.getAttribute(name);
      let rec = ownedAttrs.get(name);
      if (!rec) {
        rec = { hadAttr: html.hasAttribute(name), origValue: cur, writtenValue: next };
        ownedAttrs.set(name, rec);
      } else if (cur !== rec.writtenValue) {
        rec.hadAttr = html.hasAttribute(name);
        rec.origValue = cur;
        rec.writtenValue = next;
      } else {
        rec.writtenValue = next;
      }
      if (cur !== next) html.setAttribute(name, next);
    }
    function setRootStyleProp(prop, value) {
      const html = doc.documentElement;
      if (!html) return;
      const next = String(value).trim();
      const cur = html.style.getPropertyValue(prop).trim();
      const curPrio = html.style.getPropertyPriority(prop);
      let rec = ownedStyles.get(prop);
      if (!rec) {
        rec = { origValue: cur, origPriority: curPrio, writtenValue: next };
        ownedStyles.set(prop, rec);
      } else if (cur !== rec.writtenValue) {
        rec.origValue = cur;
        rec.origPriority = curPrio;
        rec.writtenValue = next;
      } else {
        rec.writtenValue = next;
      }
      if (cur !== next) html.style.setProperty(prop, next);
    }
    function setRootColorScheme(value) {
      setRootStyleProp("color-scheme", value);
    }
    function restoreRoot() {
      const html = doc.documentElement;
      if (!html) return;
      for (const [cls, origHad] of ownedClasses.entries()) {
        if (origHad) html.classList.add(cls);
        else html.classList.remove(cls);
      }
      ownedClasses.clear();
      for (const [name, rec] of ownedAttrs.entries()) {
        if (html.getAttribute(name) === rec.writtenValue) {
          if (rec.hadAttr && rec.origValue !== null) {
            html.setAttribute(name, rec.origValue);
          } else {
            html.removeAttribute(name);
          }
        }
      }
      ownedAttrs.clear();
      for (const [prop, rec] of ownedStyles.entries()) {
        if (html.style.getPropertyValue(prop).trim() === rec.writtenValue) {
          if (rec.origValue) {
            html.style.setProperty(prop, rec.origValue, rec.origPriority || "");
          } else {
            html.style.removeProperty(prop);
          }
        }
      }
      ownedStyles.clear();
    }
    function setInert(el, value) {
      if (!el) return;
      if (!ownedInert.has(el)) {
        ownedInert.set(el, Boolean(el.inert));
      }
      el.inert = Boolean(value);
    }
    function restoreInert() {
      for (const [el, origVal] of ownedInert.entries()) {
        if (el.isConnected) el.inert = origVal;
      }
      ownedInert.clear();
    }
    function captureFocus(shellSelector) {
      if (focusState.captured) return;
      const active = doc.activeElement;
      const inShell = Boolean(shellSelector && active && typeof active.closest === "function" && active.closest(shellSelector));
      const isNativeControl = Boolean(active && active !== doc.body && active !== doc.documentElement && !inShell);
      focusState = {
        captured: true,
        origFocus: isNativeControl ? active : null
      };
    }
    function restoreFocus(removedContainers = []) {
      const active = doc.activeElement;
      const activeInRemoved = Boolean(
        active && removedContainers.some((c) => c && (c === active || c.contains?.(active)))
      );
      const activeLost = !active || active === doc.body || active === doc.documentElement || activeInRemoved;
      if (activeLost && focusState.origFocus && focusState.origFocus.isConnected && typeof focusState.origFocus.focus === "function") {
        try {
          focusState.origFocus.focus({ preventScroll: true });
        } catch {
          try {
            focusState.origFocus.focus();
          } catch {
          }
        }
      } else if (activeInRemoved && typeof active?.blur === "function") {
        try {
          active.blur();
        } catch {
        }
      }
      focusState = { captured: false, origFocus: null };
    }
    return {
      setTitle,
      notifyHostTitleMutation,
      restoreTitle,
      applyFavicon,
      restoreFavicons,
      get isApplyingFavicon() {
        return applyingFavicon;
      },
      addRootClass,
      toggleRootClass,
      setRootAttr,
      setRootStyleProp,
      setRootColorScheme,
      restoreRoot,
      setInert,
      restoreInert,
      captureFocus,
      restoreFocus,
      restoreAll(removedContainers = []) {
        restoreInert();
        restoreFavicons();
        restoreTitle();
        restoreRoot();
        restoreFocus(removedContainers);
      }
    };
  }

  // src/core/lifecycle.js
  var COORDINATOR_KEY = /* @__PURE__ */ Symbol.for("dingbili.lifecycle.coordinator");
  function createLifecycleCoordinator({
    win = typeof window !== "undefined" ? window : globalThis,
    doc = typeof document !== "undefined" ? document : null,
    getRouteKind,
    getRouteKey,
    getViewMode,
    setViewMode,
    onMountSession,
    onUnmountSession,
    onRouteSync,
    onEnsureNativeFab,
    onRemoveNativeFab
  } = {}) {
    if (win[COORDINATOR_KEY] && typeof win[COORDINATOR_KEY].destroy === "function") {
      win[COORDINATOR_KEY].destroy();
    }
    let destroyed = false;
    let generation = 0;
    let active = false;
    let suspended = false;
    let activeRouteKey = "";
    let activeSession = null;
    let syncScheduled = false;
    let scheduledHandle = 0;
    let syncing = false;
    let resyncRequested = false;
    const scheduleFrame = (cb) => typeof win.requestAnimationFrame === "function" ? win.requestAnimationFrame(cb) : win.setTimeout(cb, 0);
    const cancelFrame = (id) => {
      if (!id) return;
      if (typeof win.cancelAnimationFrame === "function") win.cancelAnimationFrame(id);
      else win.clearTimeout(id);
    };
    function isGenerationActive(gen) {
      return !destroyed && active && gen === generation;
    }
    function unmountSession(reason, details = {}) {
      if (!active && !activeSession) return;
      generation += 1;
      const prevSession = activeSession;
      activeSession = null;
      active = false;
      activeRouteKey = "";
      try {
        onUnmountSession?.({ reason, generation, sessionScope: prevSession, ...details });
      } finally {
        prevSession?.dispose();
      }
    }
    function syncNow(reason = "sync") {
      if (destroyed) return;
      if (syncScheduled) {
        cancelFrame(scheduledHandle);
        syncScheduled = false;
        scheduledHandle = 0;
      }
      if (syncing) {
        resyncRequested = true;
        return;
      }
      syncing = true;
      try {
        let currentReason = reason;
        do {
          resyncRequested = false;
          if (destroyed || suspended) break;
          const kind = getRouteKind();
          const key = getRouteKey();
          const mode = getViewMode();
          if (kind === "other") {
            unmountSession(`route-other:${currentReason}`);
            onRemoveNativeFab?.();
            continue;
          }
          if (mode !== "im") {
            unmountSession(`mode-native:${currentReason}`);
            if (doc?.body) onEnsureNativeFab?.();
            continue;
          }
          onRemoveNativeFab?.();
          if (!active) {
            generation += 1;
            const gen = generation;
            active = true;
            activeRouteKey = key;
            activeSession = createSessionScope(win);
            onMountSession?.({
              generation: gen,
              sessionScope: activeSession,
              routeKind: kind,
              routeKey: key,
              reason: currentReason
            });
          } else if (activeRouteKey !== key) {
            generation += 1;
            const gen = generation;
            activeRouteKey = key;
            onRouteSync?.({
              generation: gen,
              sessionScope: activeSession,
              routeKind: kind,
              routeKey: key,
              reason: currentReason,
              routeChanged: true
            });
          } else {
            onRouteSync?.({
              generation,
              sessionScope: activeSession,
              routeKind: kind,
              routeKey: key,
              reason: currentReason,
              routeChanged: false
            });
          }
          currentReason = "resync";
        } while (resyncRequested && !destroyed);
      } finally {
        syncing = false;
      }
    }
    function scheduleSync(reason = "scheduled") {
      if (destroyed || syncScheduled) return;
      syncScheduled = true;
      scheduledHandle = scheduleFrame(() => {
        syncScheduled = false;
        scheduledHandle = 0;
        syncNow(reason);
      });
    }
    function enterNativeMode(reason = "enter-native") {
      if (destroyed) return;
      setViewMode?.("native");
      syncNow(reason);
    }
    function enterImMode(reason = "enter-im") {
      if (destroyed) return;
      setViewMode?.("im");
      syncNow(reason);
    }
    function remount(reason = "remount") {
      if (destroyed) return;
      unmountSession(reason);
      syncNow(reason);
    }
    const historyBridge = installHistoryBridge(win, () => scheduleSync("history"), {
      ownerId: "dingbili-document-router"
    });
    const onPageHide = (e) => {
      if (destroyed) return;
      suspended = true;
      unmountSession("pagehide", { persisted: Boolean(e?.persisted) });
      onRemoveNativeFab?.();
    };
    const onPageShow = (e) => {
      if (destroyed) return;
      suspended = false;
      syncNow(e?.persisted ? "pageshow-bfcache" : "pageshow");
    };
    win.addEventListener("pagehide", onPageHide);
    win.addEventListener("pageshow", onPageShow);
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (syncScheduled) {
        cancelFrame(scheduledHandle);
        syncScheduled = false;
        scheduledHandle = 0;
      }
      unmountSession("destroy");
      onRemoveNativeFab?.();
      win.removeEventListener("pagehide", onPageHide);
      win.removeEventListener("pageshow", onPageShow);
      historyBridge.uninstall();
      if (win[COORDINATOR_KEY] === api) {
        delete win[COORDINATOR_KEY];
      }
    }
    function getState() {
      return {
        destroyed,
        generation,
        active,
        suspended,
        mode: getViewMode(),
        routeKind: getRouteKind(),
        routeKey: getRouteKey(),
        activeRouteKey,
        routerOwner: historyBridge.ownerId,
        historyOwned: {
          pushState: historyBridge.isOwnedPushState(),
          replaceState: historyBridge.isOwnedReplaceState()
        },
        activeSessionStats: activeSession ? activeSession.stats() : { listeners: 0, observers: 0, timeouts: 0, intervals: 0, rafs: 0, nodes: 0, disposed: true }
      };
    }
    const api = {
      getGeneration: () => generation,
      isGenerationActive,
      getActiveSession: () => activeSession,
      syncNow,
      scheduleSync,
      enterNativeMode,
      enterImMode,
      remount,
      destroy,
      getState
    };
    win[COORDINATOR_KEY] = api;
    return api;
  }

  // src/core/contracts.js
  var ROUTE_KINDS = Object.freeze(["home", "channel", "search", "video", "unsupported"]);
  var SNAPSHOT_STATUSES = Object.freeze(["loading", "ready", "empty", "unavailable"]);
  var ACTION_STATUSES = Object.freeze(["confirmed", "pending", "unavailable", "nativeFallback"]);
  var CAPABILITY_KEYS = Object.freeze([
    "feed",
    "channels",
    "search",
    "videoDetail",
    "playerBorrow",
    "comments",
    "commentEditorBorrow",
    "like",
    "bookmark",
    "follow",
    "account",
    "nativeFallback"
  ]);
  var THEME_INTENT_TYPES = Object.freeze([
    "selectConversation",
    "openItem",
    "search",
    "searchTab",
    "searchPage",
    "refresh",
    "loadMore",
    "like",
    "bookmark",
    "follow",
    "reply",
    "cancelReply",
    "openAccount",
    "switchTheme",
    "switchColorTheme",
    "enterNativeMode",
    "enterImMode",
    "sendLocalMessage",
    "closeDetail"
  ]);
  function normalizeSiteCapabilities(caps = {}) {
    const out = {};
    for (const key of CAPABILITY_KEYS) {
      out[key] = Boolean(caps?.[key]);
    }
    return Object.freeze(out);
  }
  function createActionResult(status, { reason = "", targetUrl = "", data = null } = {}) {
    if (!ACTION_STATUSES.includes(status)) {
      throw new TypeError(`Invalid ActionResult status: ${String(status)}`);
    }
    return Object.freeze({
      status,
      ok: status === "confirmed" || status === "pending",
      reason: String(reason || ""),
      targetUrl: String(targetUrl || ""),
      data: data ?? null
    });
  }
  function assertMethods(obj, methods, label) {
    for (const fn of methods) {
      if (typeof obj?.[fn] !== "function") {
        throw new TypeError(`${label} missing required method "${fn}"`);
      }
    }
  }
  function validateSiteAdapter(adapter) {
    if (!adapter || typeof adapter !== "object") {
      throw new TypeError("SiteAdapter must be an object");
    }
    if (!adapter.id || typeof adapter.id !== "string") {
      throw new TypeError('SiteAdapter requires string "id"');
    }
    if (!adapter.displayName || typeof adapter.displayName !== "string") {
      throw new TypeError(`SiteAdapter "${adapter.id}" requires string "displayName"`);
    }
    assertMethods(
      adapter,
      [
        "match",
        "resolveRoute",
        "resolveNavTarget",
        "getCapabilities",
        "readSnapshot",
        "observe",
        "act",
        "borrowPlayer",
        "borrowEditor",
        "getHostCss"
      ],
      `SiteAdapter "${adapter.id}"`
    );
    return adapter;
  }
  function validateThemeAdapter(theme) {
    if (!theme || typeof theme !== "object") {
      throw new TypeError("ThemeAdapter must be an object");
    }
    for (const field of ["id", "label", "orgName", "letter", "accent"]) {
      if (!theme[field] || typeof theme[field] !== "string") {
        throw new TypeError(`ThemeAdapter "${theme?.id || "unknown"}" requires string "${field}"`);
      }
    }
    if (!theme.layout || typeof theme.layout !== "object") {
      throw new TypeError(`ThemeAdapter "${theme.id}" requires "layout" object`);
    }
    if (!theme.nav || !Array.isArray(theme.nav.real) || !Array.isArray(theme.nav.deco)) {
      throw new TypeError(`ThemeAdapter "${theme.id}" requires "nav.real" and "nav.deco" arrays`);
    }
    if (!theme.colors || !theme.colors.light || !theme.colors.dark) {
      throw new TypeError(`ThemeAdapter "${theme.id}" requires light and dark color tokens`);
    }
    if (!theme.icons || typeof theme.icons !== "object") {
      throw new TypeError(`ThemeAdapter "${theme.id}" requires "icons" object`);
    }
    assertMethods(theme, ["getCss", "getFaviconHref", "mount"], `ThemeAdapter "${theme.id}"`);
    return theme;
  }

  // src/core/registry.js
  function createAdapterRegistry({ defaultThemeId = "dingtalk" } = {}) {
    const sites = /* @__PURE__ */ new Map();
    const themes = /* @__PURE__ */ new Map();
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
      getDefaultThemeId: () => defaultThemeId
    };
  }

  // src/core/viewport-layout.js
  var NARROW_BREAKPOINT_PX = 1e3;
  function isNarrowViewportWidth(width) {
    const w = Number(width);
    return Number.isFinite(w) && w > 0 && w <= NARROW_BREAKPOINT_PX;
  }
  function resolveDecorativeAction({ key = "", label = "", category = "nav" } = {}) {
    const safeKey = String(key || "").trim() || "decorative";
    const safeLabel = String(label || "").trim() || safeKey;
    const safeCategory = String(category || "nav").trim() || "nav";
    return Object.freeze({
      isDecorative: true,
      key: safeKey,
      label: safeLabel,
      category: safeCategory,
      status: "decorative-noop",
      notice: `「${safeLabel}」仅为桌面外观装饰，未接入真实企业 IM 服务`
    });
  }
  var AUTO_OPEN_ROUTE_KINDS = /* @__PURE__ */ new Set([
    "status",
    "note",
    "search",
    "channel",
    "dm",
    "profile",
    "bookmark",
    "notify",
    "msg"
  ]);
  function isAutoOpenRouteKind(kind) {
    return AUTO_OPEN_ROUTE_KINDS.has(String(kind || ""));
  }
  function createViewportLayoutController({
    win = typeof window !== "undefined" ? window : globalThis,
    doc = typeof document !== "undefined" ? document : null,
    ownership = null,
    getActiveConversationKey = () => "",
    getRouteKind = () => "explore",
    getRouteKey = () => "",
    onStateChange = null
  } = {}) {
    let viewportWidth = 0;
    let isNarrow = false;
    let userOpenedConversation = false;
    let topicOpen = false;
    let activeConversationKey = "";
    let lastListTriggerId = "";
    let lastSyncedRouteKey = "";
    let resizeCount = 0;
    let lastTransition = "init";
    let attached = false;
    let removeResizeListener = null;
    function readViewportWidth() {
      const winW = Number(win?.innerWidth);
      if (Number.isFinite(winW) && winW > 0) return Math.round(winW);
      const docW = Number(doc?.documentElement?.clientWidth);
      if (Number.isFinite(docW) && docW > 0) return Math.round(docW);
      return 0;
    }
    function syncDomTopicOpen(nextOpen) {
      const flag = Boolean(nextOpen);
      if (ownership && typeof ownership.toggleRootClass === "function") {
        ownership.toggleRootClass("im-topic-open", flag);
      } else if (doc?.documentElement?.classList) {
        doc.documentElement.classList.toggle("im-topic-open", flag);
      }
    }
    function getState() {
      return {
        breakpointPx: NARROW_BREAKPOINT_PX,
        viewportWidth,
        isNarrow,
        topicOpen,
        userOpenedConversation,
        activeConversationKey,
        lastListTriggerId,
        resizeCount,
        lastTransition
      };
    }
    function emitChange(reason) {
      lastTransition = reason;
      if (typeof onStateChange === "function") {
        onStateChange(getState());
      }
    }
    function applyMetrics() {
      viewportWidth = readViewportWidth();
      isNarrow = isNarrowViewportWidth(viewportWidth);
    }
    function handleResize() {
      const prevWidth = viewportWidth;
      const prevNarrow = isNarrow;
      applyMetrics();
      resizeCount += 1;
      topicOpen = Boolean(userOpenedConversation);
      syncDomTopicOpen(topicOpen);
      if (prevWidth !== viewportWidth || prevNarrow !== isNarrow) {
        emitChange(isNarrow ? "resize-narrow" : "resize-wide");
      } else {
        emitChange("resize-noop");
      }
    }
    function attach(sessionScope = null) {
      applyMetrics();
      const routeKind2 = String(getRouteKind?.() || "explore");
      const routeKey = String(getRouteKey?.() || "");
      const convKey = String(getActiveConversationKey?.() || "");
      if (convKey) {
        activeConversationKey = convKey;
      }
      lastSyncedRouteKey = routeKey;
      const autoOpen = isAutoOpenRouteKind(routeKind2);
      userOpenedConversation = autoOpen;
      topicOpen = autoOpen;
      syncDomTopicOpen(topicOpen);
      if (!attached) {
        attached = true;
        if (sessionScope && typeof sessionScope.addListener === "function") {
          removeResizeListener = sessionScope.addListener(win, "resize", handleResize);
        } else if (win && typeof win.addEventListener === "function") {
          win.addEventListener("resize", handleResize);
          removeResizeListener = () => win.removeEventListener("resize", handleResize);
        }
      }
      emitChange("attach");
      return getState();
    }
    function detach() {
      if (removeResizeListener) {
        try {
          removeResizeListener();
        } catch {
        }
        removeResizeListener = null;
      }
      attached = false;
      userOpenedConversation = false;
      topicOpen = false;
      activeConversationKey = "";
      lastListTriggerId = "";
      lastSyncedRouteKey = "";
      emitChange("detach");
    }
    function openConversation(convKey, { triggerId = "", kind = "chat" } = {}) {
      applyMetrics();
      const normalized = String(convKey || "").trim() || activeConversationKey;
      activeConversationKey = normalized;
      if (triggerId || normalized) {
        lastListTriggerId = String(triggerId || normalized);
      }
      userOpenedConversation = true;
      topicOpen = true;
      syncDomTopicOpen(true);
      emitChange(`open-${String(kind || "chat")}`);
      return getState();
    }
    function returnToList() {
      applyMetrics();
      userOpenedConversation = false;
      topicOpen = false;
      syncDomTopicOpen(false);
      const focusTargetId = lastListTriggerId || activeConversationKey;
      emitChange("return-to-list");
      return {
        focusTargetId,
        state: getState()
      };
    }
    function syncRoute(routeKind2, convKey = "", routeKey = "") {
      applyMetrics();
      const nextKind = String(routeKind2 || "");
      const nextRouteKey = String(routeKey || "");
      const nextConv = String(convKey || "").trim();
      const routeChanged = Boolean(nextRouteKey && nextRouteKey !== lastSyncedRouteKey);
      if (routeChanged) {
        lastSyncedRouteKey = nextRouteKey;
        if (nextConv) {
          activeConversationKey = nextConv;
          if (!lastListTriggerId || !nextConv.startsWith("video:")) {
            lastListTriggerId = nextConv;
          }
        }
        if (isAutoOpenRouteKind(nextKind)) {
          userOpenedConversation = true;
          topicOpen = true;
          syncDomTopicOpen(true);
          emitChange(`route-auto-open-${nextKind}`);
          return getState();
        }
      } else if (!activeConversationKey && nextConv) {
        activeConversationKey = nextConv;
        if (!lastListTriggerId) {
          lastListTriggerId = nextConv;
        }
      }
      if (isAutoOpenRouteKind(nextKind) && !lastSyncedRouteKey && nextRouteKey) {
        lastSyncedRouteKey = nextRouteKey;
        userOpenedConversation = true;
        topicOpen = true;
        syncDomTopicOpen(true);
        emitChange(`route-auto-open-${nextKind}`);
        return getState();
      }
      syncDomTopicOpen(topicOpen);
      return getState();
    }
    return {
      attach,
      detach,
      openConversation,
      returnToList,
      syncRoute,
      onResize: handleResize,
      getState
    };
  }

  // src/core/virtual-chat-store.js
  var VIRTUAL_CHAT_SCHEMA_VERSION = 1;
  var VIRTUAL_CHAT_KEY_PREFIX = "dingbili-vchat-v1";
  var MAX_LOCAL_MESSAGES = 100;
  var MAX_LOCAL_TEXT_UNITS = 5e3;
  var LOCAL_MESSAGE_ROLE = "self";
  var LOCAL_MESSAGE_SOURCE = "local-simulated";
  var STORAGE_STATUS_PERSISTED = "persisted";
  var STORAGE_STATUS_MEMORY_ONLY = "memory-only";
  var DEFAULT_SITE_ID = "bilibili";
  var VIRTUAL_CHAT_ID_PATTERN = /^(?:fake|vchat|local):[^\s]+$/;
  function isHighSurrogate(code) {
    return code >= 55296 && code <= 56319;
  }
  function isLowSurrogate(code) {
    return code >= 56320 && code <= 57343;
  }
  function normalizeSiteId(siteId) {
    const raw = String(siteId ?? "").trim().toLowerCase().replace(/[:\s]+/g, "_");
    return raw || DEFAULT_SITE_ID;
  }
  function normalizeOrigin(origin) {
    const raw = String(origin ?? "").trim();
    if (!raw || raw === "null") return "";
    return raw;
  }
  function resolvePositiveInt(value, fallback) {
    return Number.isInteger(value) && value > 0 ? value : fallback;
  }
  function defaultFormatTime(timestamp) {
    const d = new Date(timestamp);
    if (Number.isNaN(d.getTime())) return "";
    try {
      return d.toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      });
    } catch {
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      return `${hh}:${mm}`;
    }
  }
  function createInstanceToken() {
    try {
      if (typeof globalThis.crypto?.randomUUID === "function") {
        return globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 12);
      }
      if (typeof globalThis.crypto?.getRandomValues === "function") {
        const bytes = new Uint8Array(6);
        globalThis.crypto.getRandomValues(bytes);
        return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      }
    } catch {
    }
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  }
  function classifyStorageError(err, fallbackReason = "storage-unavailable") {
    const name = String(err?.name || "");
    const message = String(err?.message || "");
    const code = Number(err?.code);
    if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" || code === 22 || code === 1014 || /quota/i.test(message)) {
      return "quota-exceeded";
    }
    if (name === "SecurityError" || /security|denied|disabled|unavailable|blocked/i.test(message)) {
      return "storage-unavailable";
    }
    return fallbackReason;
  }
  function isValidVirtualChatId(chatId) {
    if (typeof chatId !== "string") return false;
    const trimmed = chatId.trim();
    if (!trimmed || trimmed !== chatId) return false;
    return VIRTUAL_CHAT_ID_PATTERN.test(trimmed);
  }
  function normalizeLocalMessageText(text2, maxTextUnits = MAX_LOCAL_TEXT_UNITS) {
    const limit = Number.isInteger(maxTextUnits) && maxTextUnits >= 0 ? maxTextUnits : MAX_LOCAL_TEXT_UNITS;
    if (limit === 0) return "";
    const trimmed = String(text2 ?? "").trim();
    if (!trimmed) return "";
    if (trimmed.length <= limit) return trimmed;
    let end = limit;
    if (end > 0 && isHighSurrogate(trimmed.charCodeAt(end - 1)) && isLowSurrogate(trimmed.charCodeAt(end))) {
      end -= 1;
    }
    return trimmed.slice(0, end);
  }
  function buildVirtualChatKey({
    siteId = DEFAULT_SITE_ID,
    chatId = "",
    prefix = VIRTUAL_CHAT_KEY_PREFIX
  } = {}) {
    const cleanPrefix = String(prefix || VIRTUAL_CHAT_KEY_PREFIX).trim() || VIRTUAL_CHAT_KEY_PREFIX;
    const cleanSiteId = normalizeSiteId(siteId);
    if (!isValidVirtualChatId(chatId)) {
      return "";
    }
    return `${cleanPrefix}:${cleanSiteId}:${chatId}`;
  }
  function parseVirtualChatKey(key, { prefix = VIRTUAL_CHAT_KEY_PREFIX } = {}) {
    if (typeof key !== "string") return null;
    const cleanPrefix = String(prefix || VIRTUAL_CHAT_KEY_PREFIX).trim() || VIRTUAL_CHAT_KEY_PREFIX;
    const head = `${cleanPrefix}:`;
    if (!key.startsWith(head)) return null;
    const rest = key.slice(head.length);
    const sep = rest.indexOf(":");
    if (sep <= 0) return null;
    const siteId = rest.slice(0, sep);
    const chatId = rest.slice(sep + 1);
    if (!siteId || !isValidVirtualChatId(chatId)) return null;
    return { prefix: cleanPrefix, siteId, chatId };
  }
  function cloneMessage(msg) {
    return {
      id: msg.id,
      text: msg.text,
      time: msg.time,
      createdAt: msg.createdAt,
      role: LOCAL_MESSAGE_ROLE,
      source: LOCAL_MESSAGE_SOURCE
    };
  }
  function sanitizeStoredMessage(raw, maxTextUnits, formatTimeFn) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    if (raw.role !== LOCAL_MESSAGE_ROLE || raw.source !== LOCAL_MESSAGE_SOURCE) return null;
    if (typeof raw.id !== "string" || !raw.id.trim()) return null;
    const text2 = normalizeLocalMessageText(raw.text, maxTextUnits);
    if (!text2) return null;
    const createdAt = Number.isFinite(raw.createdAt) && raw.createdAt >= 0 ? raw.createdAt : 0;
    const time = typeof raw.time === "string" && raw.time.trim() ? raw.time.trim() : formatTimeFn(createdAt);
    return {
      id: raw.id.trim(),
      text: text2,
      time,
      createdAt,
      role: LOCAL_MESSAGE_ROLE,
      source: LOCAL_MESSAGE_SOURCE
    };
  }
  function mergeAndBoundMessages(baseList, incomingList, maxMessages) {
    const byId = /* @__PURE__ */ new Map();
    let order = 0;
    const pushAll = (list) => {
      for (const item of list) {
        if (!item || !item.id) continue;
        if (byId.has(item.id)) continue;
        byId.set(item.id, { item: cloneMessage(item), order });
        order += 1;
      }
    };
    pushAll(baseList);
    pushAll(incomingList);
    const combined = Array.from(byId.values());
    combined.sort((a, b) => {
      if (a.item.createdAt !== b.item.createdAt) {
        return a.item.createdAt - b.item.createdAt;
      }
      return a.order - b.order;
    });
    const totalBeforeCap = combined.length;
    const sliced = totalBeforeCap > maxMessages ? combined.slice(totalBeforeCap - maxMessages) : combined;
    return {
      messages: sliced.map((entry) => entry.item),
      evictedCount: Math.max(0, totalBeforeCap - sliced.length)
    };
  }
  function parsePersistedRecord(rawValue, {
    expectedSiteId = "",
    expectedChatId = "",
    expectedOrigin = "",
    maxMessages = MAX_LOCAL_MESSAGES,
    maxTextUnits = MAX_LOCAL_TEXT_UNITS,
    formatTime = defaultFormatTime
  } = {}) {
    if (rawValue == null || rawValue === "") {
      return { valid: true, empty: true, updatedAt: null, messages: [] };
    }
    let parsed = null;
    try {
      parsed = JSON.parse(rawValue);
    } catch {
      return { valid: false, empty: false, reason: "corrupted-json", updatedAt: null, messages: [] };
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { valid: false, empty: false, reason: "invalid-shape", updatedAt: null, messages: [] };
    }
    const version = parsed.schemaVersion ?? parsed.version;
    if (version !== VIRTUAL_CHAT_SCHEMA_VERSION) {
      return { valid: false, empty: false, reason: "unsupported-schema-version", updatedAt: null, messages: [] };
    }
    if (expectedSiteId && parsed.siteId && normalizeSiteId(parsed.siteId) !== expectedSiteId) {
      return { valid: false, empty: false, reason: "site-mismatch", updatedAt: null, messages: [] };
    }
    if (expectedChatId && parsed.chatId && parsed.chatId !== expectedChatId) {
      return { valid: false, empty: false, reason: "chat-mismatch", updatedAt: null, messages: [] };
    }
    const recordOrigin = normalizeOrigin(parsed.origin);
    if (expectedOrigin && recordOrigin && recordOrigin !== expectedOrigin) {
      return { valid: false, empty: false, reason: "origin-mismatch", updatedAt: null, messages: [] };
    }
    if (!Array.isArray(parsed.messages)) {
      return { valid: false, empty: false, reason: "invalid-messages", updatedAt: null, messages: [] };
    }
    const clean = [];
    for (const rawMsg of parsed.messages) {
      const sanitized = sanitizeStoredMessage(rawMsg, maxTextUnits, formatTime);
      if (sanitized) clean.push(sanitized);
    }
    const { messages } = mergeAndBoundMessages([], clean, maxMessages);
    const updatedAt = Number.isFinite(parsed.updatedAt) ? parsed.updatedAt : null;
    return {
      valid: true,
      empty: false,
      updatedAt,
      messages
    };
  }
  function subscribeStorageSync(win, onChange, {
    siteId = DEFAULT_SITE_ID,
    origin = "",
    prefix = VIRTUAL_CHAT_KEY_PREFIX,
    storage = null,
    maxMessages = MAX_LOCAL_MESSAGES,
    maxTextUnits = MAX_LOCAL_TEXT_UNITS,
    formatTime = defaultFormatTime
  } = {}) {
    if (!win || typeof win.addEventListener !== "function" || typeof win.removeEventListener !== "function" || typeof onChange !== "function") {
      return () => {
      };
    }
    const normalizedSiteId = normalizeSiteId(siteId);
    const resolvedOrigin = normalizeOrigin(origin || win?.location?.origin || "");
    const resolvedMaxMessages = resolvePositiveInt(maxMessages, MAX_LOCAL_MESSAGES);
    const resolvedMaxTextUnits = resolvePositiveInt(maxTextUnits, MAX_LOCAL_TEXT_UNITS);
    const handler = (event) => {
      if (!event || typeof event !== "object") return;
      if (storage && event.storageArea != null && event.storageArea !== storage) return;
      if (event.key === null) {
        try {
          onChange({
            type: "clear",
            key: null,
            chatId: null,
            siteId: normalizedSiteId,
            messages: [],
            event
          });
        } catch {
        }
        return;
      }
      const parsedKey = parseVirtualChatKey(event.key, { prefix });
      if (!parsedKey || parsedKey.siteId !== normalizedSiteId) return;
      const isRemoved = event.newValue === null || event.newValue === void 0;
      const record = isRemoved ? { valid: true, empty: true, updatedAt: null, messages: [] } : parsePersistedRecord(event.newValue, {
        expectedSiteId: normalizedSiteId,
        expectedChatId: parsedKey.chatId,
        expectedOrigin: resolvedOrigin,
        maxMessages: resolvedMaxMessages,
        maxTextUnits: resolvedMaxTextUnits,
        formatTime
      });
      if (!isRemoved && !record.valid && (record.reason === "origin-mismatch" || record.reason === "site-mismatch" || record.reason === "chat-mismatch")) {
        return;
      }
      try {
        onChange({
          type: isRemoved ? "remove" : "update",
          key: event.key,
          chatId: parsedKey.chatId,
          siteId: normalizedSiteId,
          valid: record.valid,
          messages: record.messages.map(cloneMessage),
          updatedAt: record.updatedAt,
          event
        });
      } catch {
      }
    };
    let active = true;
    win.addEventListener("storage", handler);
    return () => {
      if (!active) return;
      active = false;
      try {
        win.removeEventListener("storage", handler);
      } catch {
      }
    };
  }
  function createVirtualChatStore({
    storage,
    win = typeof window !== "undefined" ? window : null,
    siteId = DEFAULT_SITE_ID,
    origin = "",
    maxMessages = MAX_LOCAL_MESSAGES,
    maxTextUnits = MAX_LOCAL_TEXT_UNITS,
    allowedChatIds = null,
    presets = null,
    now = () => Date.now(),
    idGenerator = null,
    formatTime = defaultFormatTime
  } = {}) {
    const hasExplicitStorage = storage !== void 0;
    const normalizedSiteId = normalizeSiteId(siteId);
    const resolvedOrigin = normalizeOrigin(origin || win?.location?.origin || "");
    const resolvedMaxMessages = resolvePositiveInt(maxMessages, MAX_LOCAL_MESSAGES);
    const resolvedMaxTextUnits = resolvePositiveInt(maxTextUnits, MAX_LOCAL_TEXT_UNITS);
    const allowedSet = allowedChatIds ? new Set(Array.from(allowedChatIds, (id) => String(id))) : null;
    const presetMap = /* @__PURE__ */ new Map();
    if (Array.isArray(presets)) {
      for (const p of presets) {
        if (p && typeof p.id === "string" && isValidVirtualChatId(p.id)) {
          presetMap.set(p.id, { ...p });
        }
      }
    }
    const instanceToken = createInstanceToken();
    let localSeq = 0;
    const cacheMap = /* @__PURE__ */ new Map();
    const pendingMemoryMap = /* @__PURE__ */ new Map();
    const updatedAtMap = /* @__PURE__ */ new Map();
    const chatStatusMap = /* @__PURE__ */ new Map();
    let globalStorageError = "";
    function isChatAllowed(chatId) {
      if (!isValidVirtualChatId(chatId)) return false;
      if (allowedSet && !allowedSet.has(chatId)) return false;
      return true;
    }
    function getStorageKey(chatId) {
      if (!isChatAllowed(chatId)) return "";
      return buildVirtualChatKey({
        siteId: normalizedSiteId,
        chatId,
        prefix: VIRTUAL_CHAT_KEY_PREFIX
      });
    }
    function getLiveStorage() {
      if (hasExplicitStorage) {
        if (storage && typeof storage.getItem === "function" && typeof storage.setItem === "function") {
          return { ok: true, storage, reason: "" };
        }
        return { ok: false, storage: null, reason: "storage-unavailable" };
      }
      if (!win) {
        return { ok: false, storage: null, reason: "storage-unavailable" };
      }
      try {
        const candidate = win.localStorage;
        if (candidate && typeof candidate.getItem === "function" && typeof candidate.setItem === "function") {
          return { ok: true, storage: candidate, reason: "" };
        }
        return { ok: false, storage: null, reason: "storage-unavailable" };
      } catch (err) {
        return { ok: false, storage: null, reason: classifyStorageError(err, "storage-unavailable") };
      }
    }
    function markChatDegraded(chatId, reason) {
      globalStorageError = reason;
      if (chatId) {
        chatStatusMap.set(chatId, {
          status: STORAGE_STATUS_MEMORY_ONLY,
          persisted: false,
          available: false,
          reason
        });
      }
    }
    function markChatPersisted(chatId) {
      if (chatId) {
        chatStatusMap.set(chatId, {
          status: STORAGE_STATUS_PERSISTED,
          persisted: true,
          available: true,
          reason: ""
        });
      }
      if (pendingMemoryMap.size === 0) {
        globalStorageError = "";
      }
    }
    function readLivePersisted(chatId) {
      const key = getStorageKey(chatId);
      if (!key) {
        return { ok: false, key: "", raw: null, messages: [], updatedAt: null, reason: "invalid-chat-id" };
      }
      const handle = getLiveStorage();
      if (!handle.ok) {
        markChatDegraded(chatId, handle.reason);
        return { ok: false, key, raw: null, messages: [], updatedAt: null, reason: handle.reason };
      }
      let raw = null;
      try {
        raw = handle.storage.getItem(key);
      } catch (err) {
        const reason = classifyStorageError(err, "storage-read-failed");
        markChatDegraded(chatId, reason);
        return { ok: false, key, raw: null, messages: [], updatedAt: null, reason };
      }
      const parsed = parsePersistedRecord(raw, {
        expectedSiteId: normalizedSiteId,
        expectedChatId: chatId,
        expectedOrigin: resolvedOrigin,
        maxMessages: resolvedMaxMessages,
        maxTextUnits: resolvedMaxTextUnits,
        formatTime
      });
      return {
        ok: true,
        key,
        raw,
        messages: parsed.messages,
        updatedAt: parsed.updatedAt,
        reason: parsed.valid ? "" : parsed.reason || ""
      };
    }
    function generateMessageId(createdAt) {
      localSeq += 1;
      if (typeof idGenerator === "function") {
        const custom = String(idGenerator({ createdAt, seq: localSeq, instanceToken }) || "").trim();
        if (custom) return custom;
      }
      return `vchat-${createdAt}-${instanceToken}-${localSeq}`;
    }
    function buildStatusObject(chatId) {
      const key = chatId ? getStorageKey(chatId) : null;
      if (chatId) {
        const pending = pendingMemoryMap.get(chatId) || [];
        const existing = chatStatusMap.get(chatId);
        if (existing && existing.status === STORAGE_STATUS_MEMORY_ONLY) {
          return {
            status: STORAGE_STATUS_MEMORY_ONLY,
            persisted: false,
            available: false,
            reason: existing.reason,
            key,
            chatId,
            siteId: normalizedSiteId,
            origin: resolvedOrigin,
            schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
            memoryFallbackCount: pending.length
          };
        }
        const handle2 = getLiveStorage();
        if (!handle2.ok) {
          markChatDegraded(chatId, handle2.reason);
          return {
            status: STORAGE_STATUS_MEMORY_ONLY,
            persisted: false,
            available: false,
            reason: handle2.reason,
            key,
            chatId,
            siteId: normalizedSiteId,
            origin: resolvedOrigin,
            schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
            memoryFallbackCount: pending.length
          };
        }
        if (!existing && key) {
          try {
            handle2.storage.getItem(key);
          } catch (err) {
            const reason = classifyStorageError(err, "storage-read-failed");
            markChatDegraded(chatId, reason);
            return {
              status: STORAGE_STATUS_MEMORY_ONLY,
              persisted: false,
              available: false,
              reason,
              key,
              chatId,
              siteId: normalizedSiteId,
              origin: resolvedOrigin,
              schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
              memoryFallbackCount: pending.length
            };
          }
        }
        return {
          status: STORAGE_STATUS_PERSISTED,
          persisted: true,
          available: true,
          reason: "",
          key,
          chatId,
          siteId: normalizedSiteId,
          origin: resolvedOrigin,
          schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
          memoryFallbackCount: pending.length
        };
      }
      let totalFallback = 0;
      let firstDegradedReason = globalStorageError;
      for (const [cid, list] of pendingMemoryMap.entries()) {
        totalFallback += list.length;
        if (!firstDegradedReason) {
          firstDegradedReason = chatStatusMap.get(cid)?.reason || "storage-write-failed";
        }
      }
      const handle = getLiveStorage();
      if (!handle.ok) {
        firstDegradedReason = firstDegradedReason || handle.reason;
      } else if (!firstDegradedReason) {
        try {
          handle.storage.getItem(`${VIRTUAL_CHAT_KEY_PREFIX}:${normalizedSiteId}:__probe__`);
        } catch (err) {
          firstDegradedReason = classifyStorageError(err, "storage-read-failed");
          globalStorageError = firstDegradedReason;
        }
      }
      const isDegraded = Boolean(!handle.ok || totalFallback > 0 || firstDegradedReason);
      return {
        status: isDegraded ? STORAGE_STATUS_MEMORY_ONLY : STORAGE_STATUS_PERSISTED,
        persisted: !isDegraded,
        available: Boolean(handle.ok && !isDegraded),
        reason: isDegraded ? firstDegradedReason : "",
        key: null,
        chatId: null,
        siteId: normalizedSiteId,
        origin: resolvedOrigin,
        schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
        memoryFallbackCount: totalFallback
      };
    }
    function getMessages(chatId) {
      if (!isChatAllowed(chatId)) return [];
      const live = readLivePersisted(chatId);
      const pending = pendingMemoryMap.get(chatId) || [];
      if (!live.ok) {
        const fallback = cacheMap.get(chatId) || pending;
        return fallback.map(cloneMessage);
      }
      const { messages } = mergeAndBoundMessages(live.messages, pending, resolvedMaxMessages);
      cacheMap.set(chatId, messages);
      if (live.updatedAt !== null) {
        const lastCreated = messages.length ? messages[messages.length - 1].createdAt : null;
        updatedAtMap.set(chatId, lastCreated != null ? Math.max(live.updatedAt, lastCreated) : live.updatedAt);
      } else if (messages.length) {
        updatedAtMap.set(chatId, messages[messages.length - 1].createdAt);
      }
      if (pending.length === 0 && chatStatusMap.get(chatId)?.status !== STORAGE_STATUS_MEMORY_ONLY) {
        markChatPersisted(chatId);
      }
      return messages.map(cloneMessage);
    }
    function appendMessage(chatId, text2, meta = {}) {
      if (!isChatAllowed(chatId)) {
        const st = buildStatusObject(null);
        return {
          ok: false,
          persisted: false,
          storageStatus: st.status,
          reason: "invalid-chat-id",
          message: null,
          messages: [],
          truncated: false,
          evictedCount: 0
        };
      }
      const trimmed = String(text2 ?? "").trim();
      const normalizedText = normalizeLocalMessageText(trimmed, resolvedMaxTextUnits);
      if (!normalizedText) {
        const currentMessages = getMessages(chatId);
        const st = buildStatusObject(chatId);
        return {
          ok: false,
          persisted: false,
          storageStatus: st.status,
          reason: "empty-message",
          message: null,
          messages: currentMessages,
          truncated: false,
          evictedCount: 0
        };
      }
      const truncated = normalizedText.length < trimmed.length;
      const rawNow = Number.isFinite(meta?.createdAt) && meta.createdAt >= 0 ? meta.createdAt : Number(now());
      const createdAt = Number.isFinite(rawNow) ? rawNow : Date.now();
      const msgId = typeof meta?.id === "string" && meta.id.trim() ? meta.id.trim() : generateMessageId(createdAt);
      const msgTime = typeof meta?.time === "string" && meta.time.trim() ? meta.time.trim() : formatTime(createdAt);
      const newMessage = {
        id: msgId,
        text: normalizedText,
        time: msgTime,
        createdAt,
        role: LOCAL_MESSAGE_ROLE,
        source: LOCAL_MESSAGE_SOURCE
      };
      const key = getStorageKey(chatId);
      const pending = pendingMemoryMap.get(chatId) || [];
      const live = readLivePersisted(chatId);
      if (!live.ok) {
        const base = cacheMap.get(chatId) || pending;
        const { messages, evictedCount: evictedCount2 } = mergeAndBoundMessages(base, [newMessage], resolvedMaxMessages);
        const nextPending = mergeAndBoundMessages(pending, [newMessage], resolvedMaxMessages).messages;
        cacheMap.set(chatId, messages);
        pendingMemoryMap.set(chatId, nextPending);
        updatedAtMap.set(chatId, createdAt);
        markChatDegraded(chatId, live.reason);
        return {
          ok: true,
          persisted: false,
          storageStatus: STORAGE_STATUS_MEMORY_ONLY,
          reason: live.reason,
          message: cloneMessage(newMessage),
          messages: messages.map(cloneMessage),
          truncated,
          evictedCount: evictedCount2
        };
      }
      const { messages: merged, evictedCount } = mergeAndBoundMessages(
        live.messages,
        [...pending, newMessage],
        resolvedMaxMessages
      );
      const payload = {
        schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
        version: VIRTUAL_CHAT_SCHEMA_VERSION,
        siteId: normalizedSiteId,
        origin: resolvedOrigin,
        chatId,
        updatedAt: createdAt,
        messages: merged
      };
      const handle = getLiveStorage();
      if (!handle.ok) {
        const nextPending = mergeAndBoundMessages(pending, [newMessage], resolvedMaxMessages).messages;
        cacheMap.set(chatId, merged);
        pendingMemoryMap.set(chatId, nextPending);
        updatedAtMap.set(chatId, createdAt);
        markChatDegraded(chatId, handle.reason);
        return {
          ok: true,
          persisted: false,
          storageStatus: STORAGE_STATUS_MEMORY_ONLY,
          reason: handle.reason,
          message: cloneMessage(newMessage),
          messages: merged.map(cloneMessage),
          truncated,
          evictedCount
        };
      }
      try {
        handle.storage.setItem(key, JSON.stringify(payload));
        cacheMap.set(chatId, merged);
        pendingMemoryMap.delete(chatId);
        updatedAtMap.set(chatId, createdAt);
        markChatPersisted(chatId);
        return {
          ok: true,
          persisted: true,
          storageStatus: STORAGE_STATUS_PERSISTED,
          reason: "",
          message: cloneMessage(newMessage),
          messages: merged.map(cloneMessage),
          truncated,
          evictedCount
        };
      } catch (err) {
        const reason = classifyStorageError(err, "storage-write-failed");
        const nextPending = mergeAndBoundMessages(pending, [newMessage], resolvedMaxMessages).messages;
        cacheMap.set(chatId, merged);
        pendingMemoryMap.set(chatId, nextPending);
        updatedAtMap.set(chatId, createdAt);
        markChatDegraded(chatId, reason);
        return {
          ok: true,
          persisted: false,
          storageStatus: STORAGE_STATUS_MEMORY_ONLY,
          reason,
          message: cloneMessage(newMessage),
          messages: merged.map(cloneMessage),
          truncated,
          evictedCount
        };
      }
    }
    function getStorageStatus(chatId = null) {
      if (chatId != null && !isChatAllowed(chatId)) {
        return {
          status: STORAGE_STATUS_MEMORY_ONLY,
          persisted: false,
          available: false,
          reason: "invalid-chat-id",
          key: null,
          chatId: String(chatId),
          siteId: normalizedSiteId,
          origin: resolvedOrigin,
          schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
          memoryFallbackCount: 0
        };
      }
      return buildStatusObject(chatId);
    }
    function getSummary(chatId) {
      const key = getStorageKey(chatId);
      const messages = getMessages(chatId);
      const st = getStorageStatus(chatId);
      const last = messages.length ? messages[messages.length - 1] : null;
      const updatedAt = updatedAtMap.get(chatId) ?? (last ? last.createdAt : null);
      return {
        chatId: String(chatId ?? ""),
        key: key || null,
        siteId: normalizedSiteId,
        origin: resolvedOrigin,
        schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
        messageCount: messages.length,
        maxMessages: resolvedMaxMessages,
        maxTextUnits: resolvedMaxTextUnits,
        lastMessage: last ? cloneMessage(last) : null,
        lastText: last ? last.text : "",
        lastTime: last ? last.time : "",
        updatedAt,
        storageStatus: st.status,
        persisted: st.persisted,
        reason: st.reason
      };
    }
    function getDisplayMessages(chatId, presetOverride = null) {
      if (!isChatAllowed(chatId)) return [];
      const preset = presetOverride || presetMap.get(chatId) || null;
      const userMessages = getMessages(chatId);
      if (!preset) return userMessages;
      const opening = {
        id: `preset:${chatId}`,
        author: String(preset.author || preset.name || ""),
        text: String(preset.text ?? ""),
        time: String(preset.time ?? ""),
        role: "preset",
        source: "static-template",
        isPreset: true
      };
      return [opening, ...userMessages];
    }
    function clearConversation(chatId) {
      if (!isChatAllowed(chatId)) {
        return { ok: false, clearedStorage: false, reason: "invalid-chat-id" };
      }
      cacheMap.delete(chatId);
      pendingMemoryMap.delete(chatId);
      updatedAtMap.delete(chatId);
      const key = getStorageKey(chatId);
      const handle = getLiveStorage();
      if (!handle.ok) {
        markChatDegraded(chatId, handle.reason);
        return { ok: true, clearedStorage: false, reason: handle.reason };
      }
      try {
        if (typeof handle.storage.removeItem === "function") {
          handle.storage.removeItem(key);
        } else {
          handle.storage.setItem(
            key,
            JSON.stringify({
              schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
              version: VIRTUAL_CHAT_SCHEMA_VERSION,
              siteId: normalizedSiteId,
              origin: resolvedOrigin,
              chatId,
              updatedAt: Number(now()),
              messages: []
            })
          );
        }
        markChatPersisted(chatId);
        return { ok: true, clearedStorage: true, reason: "" };
      } catch (err) {
        const reason = classifyStorageError(err, "storage-write-failed");
        markChatDegraded(chatId, reason);
        return { ok: true, clearedStorage: false, reason };
      }
    }
    function listKnownChatIds() {
      const ids = /* @__PURE__ */ new Set();
      for (const id of cacheMap.keys()) ids.add(id);
      for (const id of pendingMemoryMap.keys()) ids.add(id);
      for (const id of presetMap.keys()) ids.add(id);
      const handle = getLiveStorage();
      if (handle.ok) {
        try {
          const len = Number(handle.storage.length);
          if (Number.isInteger(len) && len > 0 && typeof handle.storage.key === "function") {
            for (let i = 0; i < len; i += 1) {
              const k = handle.storage.key(i);
              const parsed = parseVirtualChatKey(k, { prefix: VIRTUAL_CHAT_KEY_PREFIX });
              if (parsed && parsed.siteId === normalizedSiteId && isChatAllowed(parsed.chatId)) {
                ids.add(parsed.chatId);
              }
            }
          }
        } catch {
        }
      }
      return Array.from(ids).sort();
    }
    function listConversations(presetsOverride = null) {
      const sourcePresets = Array.isArray(presetsOverride) ? presetsOverride : Array.from(presetMap.values());
      return sourcePresets.filter((p) => p && isChatAllowed(p.id)).map((p) => {
        const summary = getSummary(p.id);
        return {
          ...p,
          isLocal: true,
          preview: summary.lastMessage ? summary.lastText : p.preview,
          time: summary.lastMessage ? summary.lastTime : p.time,
          userMessageCount: summary.messageCount,
          storageStatus: summary.storageStatus,
          persisted: summary.persisted
        };
      });
    }
    function storeSubscribeStorageSync(winOrOnChange, maybeOnChange) {
      const targetWin = typeof winOrOnChange === "function" ? win : winOrOnChange || win;
      const onChange = typeof winOrOnChange === "function" ? winOrOnChange : maybeOnChange;
      if (typeof onChange !== "function") return () => {
      };
      const handle = getLiveStorage();
      return subscribeStorageSync(
        targetWin,
        (detail) => {
          if (detail.type === "clear") {
            for (const cid of Array.from(cacheMap.keys())) {
              const pending2 = pendingMemoryMap.get(cid) || [];
              if (pending2.length) {
                cacheMap.set(cid, pending2.map(cloneMessage));
              } else {
                cacheMap.delete(cid);
                updatedAtMap.delete(cid);
              }
            }
            onChange({
              ...detail,
              storageStatus: getStorageStatus()
            });
            return;
          }
          const { chatId } = detail;
          if (!isChatAllowed(chatId)) return;
          const pending = pendingMemoryMap.get(chatId) || [];
          let syncedMessages = [];
          let syncedUpdatedAt = detail.updatedAt ?? null;
          if (detail.type === "remove") {
            syncedMessages = pending.map(cloneMessage);
          } else {
            const live = readLivePersisted(chatId);
            const base = live.ok && live.raw !== null ? live.messages : detail.messages;
            syncedMessages = mergeAndBoundMessages(base, pending, resolvedMaxMessages).messages;
            if (live.ok && live.updatedAt !== null) {
              syncedUpdatedAt = live.updatedAt;
            }
          }
          cacheMap.set(chatId, syncedMessages);
          if (syncedUpdatedAt !== null) {
            updatedAtMap.set(chatId, syncedUpdatedAt);
          } else if (syncedMessages.length) {
            updatedAtMap.set(chatId, syncedMessages[syncedMessages.length - 1].createdAt);
          } else {
            updatedAtMap.delete(chatId);
          }
          const chatStatus = getStorageStatus(chatId);
          const summary = {
            chatId,
            key: detail.key,
            siteId: normalizedSiteId,
            origin: resolvedOrigin,
            schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
            messageCount: syncedMessages.length,
            maxMessages: resolvedMaxMessages,
            maxTextUnits: resolvedMaxTextUnits,
            lastMessage: syncedMessages.length ? cloneMessage(syncedMessages[syncedMessages.length - 1]) : null,
            lastText: syncedMessages.length ? syncedMessages[syncedMessages.length - 1].text : "",
            lastTime: syncedMessages.length ? syncedMessages[syncedMessages.length - 1].time : "",
            updatedAt: updatedAtMap.get(chatId) ?? null,
            storageStatus: chatStatus.status,
            persisted: chatStatus.persisted,
            reason: chatStatus.reason
          };
          onChange({
            ...detail,
            messages: syncedMessages.map(cloneMessage),
            summary,
            storageStatus: chatStatus
          });
        },
        {
          siteId: normalizedSiteId,
          origin: resolvedOrigin,
          prefix: VIRTUAL_CHAT_KEY_PREFIX,
          storage: handle.ok ? handle.storage : null,
          maxMessages: resolvedMaxMessages,
          maxTextUnits: resolvedMaxTextUnits,
          formatTime
        }
      );
    }
    function getDiagnostics() {
      const overall = buildStatusObject(null);
      const chats = {};
      for (const cid of listKnownChatIds()) {
        const s = getSummary(cid);
        chats[cid] = {
          count: s.messageCount,
          storageStatus: s.storageStatus,
          persisted: s.persisted,
          reason: s.reason,
          updatedAt: s.updatedAt
        };
      }
      return {
        schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
        keyPrefix: VIRTUAL_CHAT_KEY_PREFIX,
        siteId: normalizedSiteId,
        origin: resolvedOrigin,
        maxMessages: resolvedMaxMessages,
        maxTextUnits: resolvedMaxTextUnits,
        storageStatus: overall.status,
        persisted: overall.persisted,
        reason: overall.reason,
        memoryFallbackCount: overall.memoryFallbackCount,
        chats
      };
    }
    return {
      schemaVersion: VIRTUAL_CHAT_SCHEMA_VERSION,
      keyPrefix: VIRTUAL_CHAT_KEY_PREFIX,
      siteId: normalizedSiteId,
      origin: resolvedOrigin,
      maxMessages: resolvedMaxMessages,
      maxTextUnits: resolvedMaxTextUnits,
      getStorageKey,
      appendMessage,
      getMessages,
      getDisplayMessages,
      getStorageStatus,
      getSummary,
      clearConversation,
      listKnownChatIds,
      listConversations,
      subscribeStorageSync: storeSubscribeStorageSync,
      getDiagnostics
    };
  }

  // src/sites/bilibili/host-styles.js
  var CSS_XHS_HOST = `
/* 小红书宿主：藏原生壳，信息流移入后台当数据源，聊天用 IM 自绘三栏面板 */
html.im-theme, html.im-theme body {
overflow-x: hidden !important;
overflow-y: auto !important;
background: var(--im-chat-bg, #fff) !important;
padding: 0 !important;
margin: 0 !important;
scrollbar-width: none;
}
html.im-theme::-webkit-scrollbar, html.im-theme body::-webkit-scrollbar { width: 0; height: 0; }

html.im-theme .im-chat-body {
position: relative !important;
display: flex !important;
align-items: stretch !important;
overflow: hidden !important;
overscroll-behavior: contain !important;
}
html.im-theme .im-chat-body > .im-feed-col {
flex: 1 1 auto;
min-width: 0;
overflow-x: hidden;
overflow-y: auto;
overscroll-behavior: contain !important;
}
html.im-theme .im-detail-body {
overscroll-behavior: contain !important;
}

/* 彻底移除顶部冗余的伪装 Tab 条，保证纯正 IM 聊天窗外观 */
html.im-theme .im-chat-tabs {
display: none !important;
}

/* —— 详情抽屉：中栏右侧覆盖层，展示完整图文与评论树 —— */
html.im-theme .im-detail-view {
position: absolute;
top: 0;
bottom: 0;
right: 0;
width: 100%;
min-width: 160px;
z-index: 30;
display: flex;
flex-direction: column;
background: var(--im-chat-bg, var(--im-bg, #fff));
border-left: 1px solid var(--im-border, #e8e9eb);
box-shadow: -4px 0 16px rgba(15, 23, 42, .08);
opacity: 0;
visibility: hidden;
pointer-events: none;
transition: opacity .1s ease;
}
html.im-theme .im-detail-view.is-open {
opacity: 1 !important;
visibility: visible !important;
pointer-events: auto !important;
}
html.im-theme .im-detail-gutter {
position: absolute;
top: 0;
bottom: 0;
left: -5px;
width: 10px;
z-index: 31;
cursor: col-resize;
}
html.im-theme .im-detail-gutter:hover {
background: rgba(26, 135, 255, .12);
}
html.im-theme .im-detail-loading,
html.im-theme .im-detail-loadmore {
margin: 10px 0 4px;
padding: 8px 0 16px;
font-size: 12.5px;
color: var(--im-text-3, #8f959e);
text-align: center;
}
html.im-theme .im-detail-head {
flex: none;
display: flex;
align-items: center;
gap: 6px;
height: 46px;
padding: 0 12px;
border-bottom: 1px solid var(--im-border, #e8e9eb);
background: var(--im-chat-bg, var(--im-bg, #fff));
}
html.im-theme .im-detail-back {
flex: none;
display: flex;
align-items: center;
justify-content: center;
width: 28px;
height: 28px;
border-radius: 6px;
color: var(--im-text-2, #646a73);
background: transparent;
border: 0;
cursor: pointer;
}
html.im-theme .im-detail-back:hover { background: var(--im-hover, #f5f6f7); color: var(--im-text, #1f2329); }
html.im-theme .im-detail-back svg { width: 18px; height: 18px; }
html.im-theme .im-detail-titles {
min-width: 0;
flex: 1;
display: flex;
flex-direction: column;
margin-left: 4px;
}
html.im-theme .im-detail-actions {
margin-left: auto;
display: flex;
align-items: center;
gap: 2px;
flex: none;
}
html.im-theme .im-detail-actions .im-icon-btn {
width: 28px;
height: 28px;
}
html.im-theme .im-detail-title {
font-size: 14px;
font-weight: 600;
color: var(--im-text, #1f2329);
white-space: nowrap;
overflow: hidden;
text-overflow: ellipsis;
}
html.im-theme .im-detail-sub {
font-size: 11.5px;
color: var(--im-text-3, #8f959e);
white-space: nowrap;
overflow: hidden;
text-overflow: ellipsis;
}
html.im-theme .im-detail-body {
flex: 1;
min-height: 0;
overflow-y: auto;
overscroll-behavior: auto;
padding: 4px 0 16px;
}
html.im-theme .im-detail-body .im-msg { margin-top: 6px; margin-bottom: 16px; }
html.im-theme .im-detail-body .im-msg.is-sub {
margin-left: 36px;
margin-top: 2px;
margin-bottom: 8px;
}
html.im-theme .im-detail-body .im-msg.is-sub .im-msg-avatar {
width: 22px !important;
height: 22px !important;
}
html.im-theme .im-reply-quote {
display: flex;
gap: 6px;
margin: 0 0 6px;
padding: 6px 8px;
border-left: 2px solid var(--im-accent, #3370ff);
background: var(--im-hover, #f5f6f7);
border-radius: 0 6px 6px 0;
font-size: 12px;
color: var(--im-text-2, #646a73);
}
html.im-theme .im-reply-quote-tag {
flex: none;
color: var(--im-accent, #3370ff);
font-weight: 600;
}
html.im-theme .im-quote-name { font-weight: 600; margin-right: 4px; }

/* 卡片/胶囊底色变量：深色下引用各皮肤已有的暗色变量，避免 fallback 白底穿帮 */
html.im-theme {
--im-card: #fff;
--im-chip-bg: #f2f3f5;
}
html.im-theme.im-dark {
--im-card: var(--im-bubble-other, #1e222a);
--im-chip-bg: var(--im-hover, #22262e);
}

/* 详情卡片：主笔记卡片 */
html.im-theme .im-thread-pin {
margin: 8px 14px 10px; padding: 12px;
background: var(--im-card, #fff);
border: 1px solid var(--im-border, #e8e9eb);
border-radius: 10px;
box-shadow: 0 1px 2px rgba(0, 0, 0, .04);
}
html.im-theme .im-thread-pin-head { display: flex; align-items: center; gap: 10px; }
html.im-theme .im-thread-pin-avatar {
flex: none; width: 36px; height: 36px; border-radius: 50%; overflow: hidden;
display: flex; align-items: center; justify-content: center;
color: #fff; font-size: 14px; font-weight: 600;
cursor: pointer;
}
html.im-theme .im-thread-pin-name { cursor: pointer; }

/* 个人主页卡 */
html.im-theme .im-profile-card {
background: var(--im-card, #fff);
border: 1px solid var(--im-border, #e5e6eb);
border-radius: 8px;
padding: 16px 18px 12px;
margin: 12px 16px 16px;
box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
}
html.im-theme .im-profile-head {
display: flex;
align-items: center;
gap: 14px;
}
html.im-theme .im-profile-avatar {
width: 56px;
height: 56px;
flex-shrink: 0;
border-radius: 50%;
overflow: hidden;
}
html.im-theme .im-profile-avatar img,
html.im-theme .im-profile-avatar .is-text-avatar {
width: 100%;
height: 100%;
object-fit: cover;
border-radius: 50%;
}
html.im-theme .im-profile-meta {
flex: 1;
min-width: 0;
display: flex;
flex-direction: column;
gap: 3px;
}
html.im-theme .im-profile-name {
font-size: 16px;
font-weight: 600;
color: var(--im-text, #1f2329);
}
html.im-theme .im-profile-sub {
font-size: 12px;
color: var(--im-text-3, #8f959e);
}
html.im-theme .im-profile-bio {
margin-top: 4px;
font-size: 12.5px;
line-height: 1.45;
color: var(--im-text-2, #646a73);
white-space: pre-wrap;
word-break: break-word;
}
html.im-theme .im-profile-stats {
display: flex;
gap: 16px;
margin-top: 12px;
padding-top: 10px;
border-top: 1px solid var(--im-border, #e5e6eb);
}
html.im-theme .im-profile-stats .im-stat-chip {
display: flex;
align-items: baseline;
gap: 4px;
}
html.im-theme .im-profile-stats .im-stat-chip .v {
font-size: 15px;
font-weight: 600;
color: var(--im-text, #1f2329);
}
html.im-theme .im-profile-stats .im-stat-chip .k {
font-size: 12px;
color: var(--im-text-3, #8f959e);
}
html.im-theme .im-profile-subbar {
display: flex;
gap: 8px;
margin-top: 10px;
padding-top: 10px;
border-top: 1px solid var(--im-border, #e5e6eb);
}
html.im-theme .im-profile-tab-btn {
cursor: pointer;
padding: 4px 14px;
font-size: 12px;
border-radius: 6px;
border: 1px solid var(--im-border, #e5e6eb);
background: var(--im-chip-bg, #f2f3f5);
color: var(--im-text-2, #646a73);
font-family: inherit;
transition: all 0.15s;
}
html.im-theme .im-profile-tab-btn:hover {
background: var(--im-hover, #e5e6eb);
}
html.im-theme .im-profile-tab-btn.active {
background: var(--im-accent, #1a87ff);
color: #fff;
border-color: var(--im-accent, #1a87ff);
}

html.im-theme .im-thread-pin-avatar img { width: 100%; height: 100%; object-fit: cover; }
html.im-theme .im-thread-pin-names { min-width: 0; display: flex; flex-direction: column; }
html.im-theme .im-thread-pin-name { font-size: 14px; font-weight: 600; color: var(--im-text, #1f2329); }
html.im-theme .im-thread-pin-handle { font-size: 12px; color: var(--im-text-3, #8f959e); }
html.im-theme .im-thread-pin-body {
margin-top: 10px; font-size: 14px; line-height: 1.55; color: var(--im-text, #1f2329);
white-space: normal; word-break: break-word;
}

/* 详情卡片图片：紧凑小图九宫格附件排版（彻底告别大图，严防摸鱼穿帮） */
html.im-theme .im-thread-pin-photos {
margin-top: 8px;
display: flex;
flex-wrap: wrap;
gap: 6px;
}
html.im-theme .im-thread-pin-photos img {
width: 80px !important;
height: 80px !important;
max-width: 80px !important;
max-height: 80px !important;
object-fit: cover !important;
border-radius: 6px;
margin: 0 !important;
display: block;
cursor: zoom-in;
border: 1px solid var(--im-border, rgba(0, 0, 0, .08));
background: var(--im-hover, #f5f6f7);
transition: transform .12s ease, opacity .12s ease;
}
html.im-theme .im-thread-pin-photos img:hover {
opacity: .88;
transform: scale(1.03);
}

/* 聊天消息流图片：紧凑 IM 缩略图模式 */
html.im-theme .im-msg-photos {
margin-top: 6px;
display: flex;
flex-wrap: wrap;
gap: 6px;
max-width: 270px;
}
html.im-theme .im-photo {
position: relative;
width: 76px;
height: 76px;
overflow: hidden;
border-radius: 6px;
background: var(--im-hover, #f5f6f7);
border: 1px solid var(--im-border, rgba(0, 0, 0, .06));
}
html.im-theme .im-photo img {
width: 100% !important;
height: 100% !important;
max-height: none !important;
object-fit: cover !important;
display: block;
cursor: zoom-in;
}
html.im-theme .im-photo img:hover {
opacity: .88;
}
/* 单图：严控在 120px 小图方块内 */
html.im-theme .im-photos-1 {
display: block;
max-width: 120px;
}
html.im-theme .im-photos-1 .im-photo {
width: 110px;
height: 110px;
max-width: 110px;
max-height: 110px;
border-radius: 8px;
}

/* 气泡及正文兜底内嵌图：严控尺寸 */
html.im-theme .im-msg-bubble img:not(.im-photo img),
html.im-theme .im-tw-body img {
max-width: 110px !important;
max-height: 110px !important;
width: auto;
height: auto;
object-fit: cover !important;
border-radius: 6px;
margin-top: 4px;
display: block;
cursor: zoom-in;
}

/* 视频封面：缩略图卡片 */
html.im-theme .im-video {
position: relative;
max-width: 130px;
max-height: 130px;
border-radius: 8px;
overflow: hidden;
margin-top: 6px;
cursor: pointer;
}
html.im-theme .im-video img {
width: 100% !important;
height: 100% !important;
max-width: 130px !important;
max-height: 130px !important;
object-fit: cover !important;
display: block;
}

html.im-theme .im-thread-pin-actions {
margin-top: 10px; padding-top: 10px;
border-top: 1px solid var(--im-border, #e8e9eb);
display: flex; align-items: center; gap: 22px;
}
html.im-theme .im-thread-pin-act {
display: flex; align-items: center; gap: 5px;
font-size: 12px; color: var(--im-text-3, #8f959e);
background: none; border: 0; cursor: pointer; padding: 2px 0;
}
html.im-theme .im-thread-pin-act:hover { color: var(--im-accent, #3370ff); }
html.im-theme .im-thread-pin-act svg { width: 16px; height: 16px; }
html.im-theme .im-thread-pin-act.is-liked { color: #f91880 !important; }
html.im-theme .im-thread-pin-act.is-retweeted { color: #00ba7c !important; }
html.im-theme .im-thread-pin-act.is-bookmarked { color: #1d9bf0 !important; }

/* 原生小红书根容器 #app：保留文档流与滚动计算，透明置于底层作为数据源 */
html.im-theme #app,
html.im-theme #global {
position: relative !important;
opacity: 0.01 !important;
pointer-events: none !important;
z-index: 0 !important;
max-width: none !important;
margin: 0 !important;
border: 0 !important;
}

/* 原生详情 overlay：必须留在视口且不能 visibility:hidden，否则评论 IntersectionObserver 不触发、评论 DOM 永不渲染 */
html.im-theme #noteContainer,
html.im-theme .note-container,
html.im-theme .note-detail-mask {
opacity: 0.01 !important;
pointer-events: none !important;
visibility: visible !important;
position: fixed !important;
left: 0 !important;
top: 0 !important;
width: 100vw !important;
height: 100vh !important;
z-index: 1 !important;
}

/* 原生顶栏/侧栏：强制不接收点击（原生 header 常自带 pointer-events:auto，会盖住 IM 顶栏按钮） */
html.im-theme .header-container,
html.im-theme header.mask-paper,
html.im-theme .mask-paper,
html.im-theme .side-bar,
html.im-theme .channel-container,
html.im-theme .floating-btn,
html.im-theme .back-top,
html.im-theme .reds-popover,
html.im-theme .reds-mask,
html.im-theme .reds-modal {
opacity: 0 !important;
pointer-events: none !important;
visibility: hidden !important;
}

/* 仅真正的登录/验证码弹窗穿透；不要把所有 reds-mask 抬到最顶层 */
html.im-theme :is(.login-container, .login-box, [class*="login-container"], .geetest_panel, .captcha-modal, .reds-alert-mask, .reds-alert-wrapper) {
opacity: 1 !important;
pointer-events: auto !important;
z-index: 999999 !important;
visibility: visible !important;
}

/* IM 界面层级锁定：置于顶层覆盖原生界面，并强制可点 */
html.im-theme .im-shell,
html.im-theme .im-rail,
html.im-theme .im-strip,
html.im-theme .im-list-panel,
html.im-theme .im-chat-panel,
html.im-theme .im-titlebar,
html.im-theme .xim-skin-menu {
pointer-events: auto !important;
}
html.im-theme .im-shell { z-index: 8000 !important; }
html.im-theme .im-rail { z-index: 8500 !important; }
html.im-theme .im-strip { z-index: 8600 !important; }
html.im-theme .im-list-panel { z-index: 8700 !important; }
html.im-theme .im-chat-panel { z-index: 8800 !important; }
html.im-theme .im-titlebar { z-index: 9000 !important; }
html.im-theme .xim-skin-menu { z-index: 9500 !important; }
html.im-theme .im-lightbox { z-index: 99999 !important; }

/* 纯文本摸鱼模式：隐藏所有缩略图、封面图、画廊、消息图、评论图与视频封面 */
html.im-theme.im-hide-media .im-msg-thumb,
html.im-theme.im-hide-media .im-detail-gallery,
html.im-theme.im-hide-media .im-detail-video,
html.im-theme.im-hide-media .im-thread-pin-photos,
html.im-theme.im-hide-media .im-msg-photos,
html.im-theme.im-hide-media .im-photo,
html.im-theme.im-hide-media .im-video,
html.im-theme.im-hide-media .im-quote-video,
html.im-theme.im-hide-media .im-msg-bubble img,
html.im-theme.im-hide-media .im-tw-body img,
html.im-theme.im-hide-media .im-conv-avatar img,
html.im-theme.im-hide-media .im-msg-avatar img {
display: none !important;
}

/* 头部当前用户头像（企微/飞书）：强制约束尺寸，防止头像图片溢出爆格 */
html.im-theme .im-rail-me,
html.im-theme .im-rail-me-ava {
width: 36px !important;
height: 36px !important;
overflow: hidden !important;
flex-shrink: 0 !important;
display: flex !important;
align-items: center !important;
justify-content: center !important;
}
html.im-theme[data-xim-skin="wecom"] .im-rail-me,
html.im-theme[data-xim-skin="wecom"] .im-rail-me-ava {
width: 34px !important;
height: 34px !important;
border-radius: 4px !important;
}

/* 飞书：正圆头像，图裁切填满 */
html.im-theme[data-xim-skin="feishu"] .im-msg-avatar,
html.im-theme[data-xim-skin="feishu"] .im-conv-avatar,
html.im-theme[data-xim-skin="feishu"] .im-chat-avatar,
html.im-theme[data-xim-skin="feishu"] .im-rail-avatar,
html.im-theme[data-xim-skin="feishu"] .im-dm-ava,
html.im-theme[data-xim-skin="feishu"] .im-rail-me,
html.im-theme[data-xim-skin="feishu"] .im-rail-me-ava,
html.im-theme[data-xim-skin="feishu"] .im-rail-me-img {
border-radius: 50% !important;
overflow: hidden !important;
}

html.im-theme .im-msg-avatar,
html.im-theme .im-msg-name { cursor: pointer; }
html.im-theme .im-msg-avatar img,
html.im-theme .im-conv-avatar img,
html.im-theme .im-chat-avatar img,
html.im-theme .im-rail-avatar img,
html.im-theme .im-rail-me-ava img,
html.im-theme .im-rail-me-img img {
width: 100% !important;
height: 100% !important;
object-fit: cover !important;
display: block !important;
border-radius: inherit !important;
}

html.im-theme .im-conv-avatar.is-group {
display: grid !important;
grid-template-columns: repeat(3, 1fr);
grid-template-rows: repeat(3, 1fr);
gap: 1px;
padding: 0 !important;
overflow: hidden;
background: var(--im-line, #e8e9eb);
}

html.im-theme .im-conv-avatar.is-group img,
html.im-theme .im-conv-avatar.is-group > span {
width: 100% !important;
height: 100% !important;
object-fit: cover !important;
border-radius: 0 !important;
display: block;
}

/* 个人主页头像 */
html.im-theme .im-rail-me-img {
width: 26px !important;
height: 26px !important;
border-radius: 50% !important;
object-fit: cover !important;
background: var(--im-hover, #eef0f3) !important;
}
html.im-theme .im-me-btn { cursor: pointer; }
`;
  var CSS_BILI_HOST = `
html.im-theme #app, html.im-theme #i_cecream, html.im-theme #biliMainHeader {
opacity: .01 !important; pointer-events: none !important; z-index: 0 !important;
}
html.im-theme body { min-width: 0 !important; }
html.im-theme .im-video.is-playing {
width: 100%; max-width: none; max-height: none; min-height: 240px; aspect-ratio: 16 / 9;
background: #000;
}
html.im-theme .im-thread-pin > .im-video { margin-top: 12px; }
html.im-theme .im-video.is-playing #bilibili-player,
html.im-theme .im-video.is-playing .bpx-docker,
html.im-theme .im-video.is-playing .bpx-player-container,
html.im-theme .im-video.is-playing .bpx-player-primary-area {
width: 100% !important; height: 100% !important; min-height: 0 !important;
}
html.im-theme .im-video.is-playing #bilibili-player { opacity: 1 !important; pointer-events: auto !important; }
html.im-theme .im-video.is-playing #bilibili-player video,
html.im-theme .im-video.is-playing .bpx-player-video-wrap video { width: 100%; height: 100%; object-fit: contain; }
html.im-theme .im-video.is-playing:has(.bpx-player-container[data-screen="full"]),
html.im-theme .im-video.is-playing:has(.bpx-player-container[data-screen="web"]),
html.im-theme .im-video.is-playing:has(#bilibili-player:fullscreen) {
overflow: visible !important;
}
html.im-theme #bilibili-player:fullscreen,
html.im-theme .bpx-player-container[data-screen="full"],
html.im-theme .bpx-player-container[data-screen="web"] {
position: fixed !important;
inset: 0 !important;
width: 100vw !important;
height: 100vh !important;
max-width: none !important;
max-height: none !important;
z-index: 2147483647 !important;
}
html.im-theme .im-thread-pin .im-video.is-playing { min-width: 0; }
html.im-theme .im-thread-pin .im-thread-pin-act { flex-shrink: 0; }
html.im-theme .im-thread-pin-actions { flex-wrap: wrap; }
/* Login/verification always remain the real native UI. */
html.im-theme .bili-mini-mask, html.im-theme .bili-mini-login,
html.im-theme .geetest_panel { z-index: 100000 !important; pointer-events: auto !important; opacity: 1 !important; }
`;
  var CSS_BILI_COMMENT_SLOT = ".im-native-comment-slot>bili-comments{display:block!important;margin:0!important;padding:0!important;min-height:72px!important;width:100%!important}";
  function getBilibiliHostCss() {
    return CSS_XHS_HOST + "\n" + CSS_BILI_HOST + "\n" + CSS_BILI_COMMENT_SLOT;
  }

  // src/sites/bilibili/adapter.js
  function toUrl(input, base = "https://www.bilibili.com/") {
    if (input instanceof URL) return input;
    const raw = typeof input === "string" ? input : input && typeof input.href === "string" ? input.href : input && typeof input.pathname === "string" ? `https://${input.hostname || "www.bilibili.com"}${input.pathname}${input.search || ""}` : "";
    try {
      return new URL(raw, base);
    } catch {
      return null;
    }
  }
  function collectShadowReplies(doc, videoIdStr = "") {
    const host = doc?.querySelector?.("bili-comments");
    if (!host) return [];
    const extracted = extractCommentRecordsFromHost(host, { videoId: videoIdStr });
    return extracted.roots.map((r) => ({
      id: r.commentKey,
      commentKey: r.commentKey,
      rpid: r.rpid,
      author: r.authorName,
      text: r.bodyText || r.contentText,
      contentText: r.contentText,
      time: r.time,
      images: r.images,
      emojis: r.emojis,
      historicalQuote: r.historicalQuote,
      identityConfidence: r.identityConfidence,
      subReplies: r.subReplies || []
    }));
  }
  function createBilibiliSiteAdapter({
    win = typeof window !== "undefined" ? window : globalThis,
    doc = typeof document !== "undefined" ? document : null,
    onNativeMode = null
  } = {}) {
    let revision = 0;
    let activePlayerRecord = null;
    let activeEditorRecord = null;
    const commentsManager = createCommentsManager({
      doc,
      win,
      getHost: () => doc?.querySelector?.("bili-comments") || null
    });
    function match(urlOrLocation) {
      const u = toUrl(urlOrLocation);
      if (!u) return false;
      return u.protocol === "https:" && (u.hostname === "www.bilibili.com" || u.hostname === "search.bilibili.com");
    }
    function resolveRoute(urlOrLocation) {
      const u = toUrl(urlOrLocation);
      if (!u || !match(u)) {
        return {
          siteId: "bilibili",
          kind: "unsupported",
          legacyKind: "other",
          routeKey: u ? u.pathname + u.search : "",
          rawUrl: u ? u.href : "",
          contentId: "",
          channelId: "",
          query: "",
          supported: false
        };
      }
      const legacyKind = routeKind(u.pathname, u.hostname);
      let kind = "unsupported";
      let contentId = "";
      let channelId = "";
      let query = "";
      let part = "";
      let startTime = "";
      let hash = "";
      if (legacyKind === "explore") {
        kind = "home";
      } else if (legacyKind === "channel") {
        kind = "channel";
        channelId = channelFromPath(u.pathname)?.id || "";
      } else if (legacyKind === "search") {
        kind = "search";
        query = u.searchParams.get("keyword") || u.searchParams.get("q") || "";
      } else if (legacyKind === "note") {
        kind = "video";
        const vt = parseVideoTarget(u.href);
        contentId = vt?.contentId || videoId(u.href);
        part = vt?.part || "";
        startTime = vt?.startTime || "";
        hash = vt?.hash || "";
      }
      return {
        siteId: "bilibili",
        kind,
        legacyKind,
        routeKey: u.pathname + u.search,
        rawUrl: u.href,
        contentId,
        channelId,
        query,
        part,
        startTime,
        hash,
        supported: kind !== "unsupported"
      };
    }
    function resolveNavTarget(target) {
      if (!target) return "";
      if (target === "home") return "https://www.bilibili.com/";
      if (target === "search") return "https://search.bilibili.com/";
      if (String(target).startsWith("channel:")) {
        const found = CHANNELS.find((c) => c.id === target);
        return found ? resolveChannelUrl(found) : "";
      }
      return resolveSafeBilibiliUrl(target, win?.location?.href || "https://www.bilibili.com/");
    }
    function getCapabilities(route = resolveRoute(win?.location || "https://www.bilibili.com/")) {
      const kind = route?.kind || "unsupported";
      return normalizeSiteCapabilities({
        feed: kind === "home" || kind === "channel",
        channels: true,
        search: Boolean(doc),
        videoDetail: kind === "video" || Boolean(doc?.querySelector?.("#viewbox_report")),
        playerBorrow: Boolean(doc?.querySelector?.("#bilibili-player")),
        comments: Boolean(doc?.querySelector?.("bili-comments")),
        commentEditorBorrow: Boolean(doc?.querySelector?.("bili-comments")),
        like: Boolean(doc?.querySelector?.(".video-like")),
        bookmark: Boolean(doc?.querySelector?.(".video-fav")),
        follow: Boolean(doc?.querySelector?.(".follow-btn, .bili-follow-btn")),
        account: Boolean(
          doc?.querySelector?.(".header-avatar-wrap, .header-entry-mini, .header-login-entry, .go-login-btn, .login-btn")
        ),
        nativeFallback: true
      });
    }
    function readCurrentVideo() {
      if (!doc) return null;
      const id = videoId(win?.location?.href || "");
      const title = doc.querySelector("h1.video-title, #viewbox_report h1");
      if (!id || !title) return null;
      const author = doc.querySelector(".up-name, .staff-name");
      const profile = author?.href || "";
      return {
        id,
        href: win?.location?.href || `https://www.bilibili.com/video/${id}/`,
        text: title.getAttribute("title") || title.textContent.trim(),
        name: author?.textContent?.trim() || "UP主",
        handle: profile.match(/\/([0-9]+)(?:\/|$)/)?.[1] || "",
        profileHref: profile,
        avatar: safeImage(doc.querySelector(".up-avatar img, .up-face img, .staff-face img")?.src || ""),
        time: text(doc, ".pubdate-text"),
        photos: [],
        video: {
          hasVideo: true,
          poster: safeImage(doc.querySelector('meta[property="og:image"]')?.content || "")
        },
        viewCount: text(doc, ".view-text"),
        likeCount: text(doc, ".video-like-info"),
        rtCount: text(doc, ".video-fav-info"),
        replyCount: "",
        liked: Boolean(doc.querySelector(".video-like")?.classList.contains("on")),
        retweeted: Boolean(doc.querySelector(".video-fav")?.classList.contains("on"))
      };
    }
    function readSeasonCardData(a) {
      const target = parseSeasonTarget(a?.href);
      if (!target) return null;
      const container = a.closest?.(".hot-item,.horizontal-ratio-item-inner,.vertical-ratio-item-inner") || a;
      const titleEl = container.querySelector?.(".season-cover-title,.home-cell-desc-title,.title,.hover-title");
      const title = titleEl?.getAttribute?.("title")?.trim() || titleEl?.textContent?.trim() || a.getAttribute?.("title")?.trim();
      if (!title) return null;
      return {
        id: target.contentId,
        href: target.targetUrl,
        text: title,
        name: `${channelFromPath(win?.location?.pathname)?.label || "剧集"}推荐`,
        handle: "",
        avatar: "",
        photos: [],
        time: "专区推荐",
        nativeContent: true,
        replyCount: ""
      };
    }
    function readSnapshot(route = resolveRoute(win?.location || "https://www.bilibili.com/")) {
      revision += 1;
      const accountState = readNativeAccountState(doc);
      const account = {
        name: accountState.displayName,
        avatar: accountState.avatarSrc,
        profileUrl: accountState.profileUrl,
        signedIn: accountState.signedIn,
        targetType: accountState.targetType
      };
      const conversations = PINNED.map((p) => ({
        id: p.id,
        name: p.name,
        preview: p.preview,
        time: p.tab === "explore" ? "刚刚" : "",
        tag: p.tag,
        routeTarget: p.path
      }));
      const items = [];
      const seenIds = /* @__PURE__ */ new Set();
      if (doc) {
        const current = readCurrentVideo();
        const cards = [...doc.querySelectorAll(CARD)].filter(
          (el) => !el.closest?.(".dingbili-theme-shell,.im-chat-panel,.im-list-panel")
        );
        for (const el of cards) {
          const parsed = extractTweet(el, {
            getCurrentVideo: readCurrentVideo,
            getSeasonCardData: readSeasonCardData
          });
          if (parsed && !seenIds.has(parsed.id)) {
            seenIds.add(parsed.id);
            items.push({
              id: parsed.id,
              contentId: parsed.id,
              targetUrl: parsed.href,
              title: parsed.text,
              text: parsed.text,
              author: parsed.name,
              authorHandle: parsed.handle,
              profileUrl: parsed.profileHref,
              time: parsed.time,
              poster: parsed.video?.poster || "",
              viewCount: parsed.viewCount || "",
              likeCount: parsed.likeCount || "",
              bookmarkCount: parsed.rtCount || "",
              replyCount: parsed.replyCount || ""
            });
          }
        }
        if (current && !seenIds.has(current.id)) {
          seenIds.add(current.id);
          items.unshift({
            id: current.id,
            contentId: current.id,
            targetUrl: current.href,
            title: current.text,
            text: current.text,
            author: current.name,
            authorHandle: current.handle,
            profileUrl: current.profileHref,
            time: current.time,
            poster: current.video?.poster || "",
            viewCount: current.viewCount || "",
            likeCount: current.likeCount || "",
            bookmarkCount: current.rtCount || "",
            replyCount: ""
          });
        }
      }
      const pin = route?.kind === "video" ? readCurrentVideo() : null;
      let detail = null;
      if (pin) {
        commentsManager.setActiveVideo(pin.id);
        const scanned = commentsManager.scanComments({ videoId: pin.id });
        const replies = scanned.roots.length ? scanned.roots.map((r) => ({
          id: r.commentKey,
          commentKey: r.commentKey,
          rpid: r.rpid,
          author: r.authorName,
          text: r.bodyText || r.contentText,
          contentText: r.contentText,
          time: r.time,
          images: r.images,
          emojis: r.emojis,
          historicalQuote: r.historicalQuote,
          identityConfidence: r.identityConfidence,
          recycled: r.recycled,
          subReplies: r.subReplies || [],
          subPagination: r.subPagination
        })) : collectShadowReplies(doc, pin.id);
        detail = {
          pin: {
            id: pin.id,
            contentId: pin.id,
            targetUrl: pin.href,
            title: pin.text,
            text: pin.text,
            author: pin.name,
            viewCount: pin.viewCount
          },
          replies,
          pagination: {
            main: scanned.mainPagination,
            sub: scanned.subPagination,
            mainLabel: formatPaginationLabel(scanned.mainPagination)
          }
        };
      }
      let activeConversationId = "explore";
      if (route?.kind === "channel" && route.channelId) activeConversationId = route.channelId;
      else if (route?.kind === "search") activeConversationId = "search";
      const status = !route?.supported ? "unavailable" : items.length > 0 || detail?.pin ? "ready" : "empty";
      return {
        siteId: "bilibili",
        routeKey: route?.routeKey || "/",
        revision,
        status,
        reason: status === "unavailable" ? "unsupported-route" : "",
        account,
        conversations,
        activeConversationId,
        items,
        detail,
        search: route?.kind === "search" ? { keyword: route.query || "", results: items } : null
      };
    }
    function observe(route, onChange, sessionScope = null) {
      const MutationObs = win?.MutationObserver || globalThis.MutationObserver;
      if (!doc?.body || typeof MutationObs !== "function") return () => {
      };
      const mo = new MutationObs(() => {
        onChange?.();
      });
      mo.observe(doc.body, { childList: true, subtree: true });
      sessionScope?.addObserver?.(mo);
      return () => {
        mo.disconnect();
      };
    }
    function navigateTo(rawTarget) {
      const url = resolveNavTarget(rawTarget);
      if (!url) return createActionResult("unavailable", { reason: "unsafe-or-invalid-url" });
      win?.location?.assign?.(url);
      return createActionResult("confirmed", { targetUrl: url });
    }
    function clickNative(selector, reasonUnavailable) {
      const btn = doc?.querySelector?.(selector);
      if (!btn) {
        return createActionResult("nativeFallback", { reason: reasonUnavailable });
      }
      btn.click();
      return createActionResult("confirmed");
    }
    function act(intent) {
      if (!intent || typeof intent !== "object") {
        return createActionResult("unavailable", { reason: "invalid-intent" });
      }
      if (intent.type === "enterNativeMode") {
        onNativeMode?.();
        return createActionResult("confirmed");
      }
      if (intent.type === "openItem") {
        return navigateTo(intent.targetUrl || (intent.id ? `/video/${intent.id}/` : ""));
      }
      if (intent.type === "selectConversation") {
        const target = intent.targetUrl || intent.routeTarget || intent.id;
        return navigateTo(target === "explore" ? "home" : target);
      }
      if (intent.type === "search") {
        const searchUrl = buildSearchUrl(intent.keyword || "");
        if (!searchUrl) return createActionResult("unavailable", { reason: "empty-keyword" });
        return navigateTo(searchUrl);
      }
      if (intent.type === "searchPage") {
        const sel = intent.direction === "prev" ? ".vui_pagenation--btn-side:first-child" : '.vui_pagenation--btn-side:last-child, [data-page="next"]';
        return clickNative(sel, "pagination-control-missing");
      }
      if (intent.type === "refresh") {
        const btn = [...doc?.querySelectorAll?.("button") || []].find(
          (b) => !b.closest?.(".dingbili-theme-shell") && b.textContent?.trim() === "换一换"
        );
        if (btn) {
          btn.click();
          return createActionResult("confirmed");
        }
        return createActionResult("nativeFallback", { reason: "refresh-control-missing" });
      }
      if (intent.type === "like") return clickNative(".video-like", "native-like-unavailable");
      if (intent.type === "bookmark") return clickNative(".video-fav", "native-bookmark-unavailable");
      if (intent.type === "follow") return clickNative(".follow-btn, .bili-follow-btn", "native-follow-unavailable");
      if (intent.type === "openAccount") {
        const outcome = openNativeAccountEntry({
          doc,
          navigate: (url) => navigateTo(url).status === "confirmed",
          onNativeMode
        });
        if (outcome.targetType === "native-fallback") {
          return createActionResult("nativeFallback", { reason: "account-login-required-native" });
        }
        return createActionResult("confirmed", { action: outcome.action, targetType: outcome.targetType, targetUrl: outcome.targetUrl });
      }
      if (intent.type === "reply" || intent.type === "cancelReply") {
        return createActionResult("pending", { reason: "delegated-to-native-editor" });
      }
      if (intent.type === "loadMoreComments" || intent.type === "retryComments") {
        const fn = intent.type === "retryComments" ? commentsManager.retryRoot : commentsManager.loadMoreRoot;
        fn();
        return createActionResult("pending", { reason: "comment-root-pagination-started" });
      }
      if (intent.type === "loadMoreSubReplies" || intent.type === "retrySubReplies") {
        const fn = intent.type === "retrySubReplies" ? commentsManager.retrySub : commentsManager.loadMoreSub;
        fn(intent.commentKey || intent.id || "");
        return createActionResult("pending", { reason: "comment-sub-pagination-started" });
      }
      return createActionResult("unavailable", { reason: `unsupported-intent:${intent.type}` });
    }
    function borrowNodeExclusive(slotEl, selector, getRec, setRec, missingReason) {
      if (!doc || !slotEl) return null;
      const prev = getRec();
      if (prev) {
        prev.release();
      }
      const host = doc.querySelector(selector);
      if (!host) {
        return {
          ok: false,
          reason: missingReason,
          host: null,
          release() {
          }
        };
      }
      const parent = host.parentNode;
      const nextSibling = host.nextSibling;
      const origStyle = host.getAttribute("style");
      const anchor = doc.createComment ? doc.createComment(`dingbili-anchor:${selector}`) : null;
      if (anchor && parent) parent.insertBefore(anchor, host);
      slotEl.appendChild(host);
      let released = false;
      const handle = {
        ok: true,
        host,
        release() {
          if (released) return;
          released = true;
          if (getRec() === handle) setRec(null);
          for (const media of host.querySelectorAll?.("video, audio") || []) {
            try {
              if (!media.paused && typeof media.pause === "function") media.pause();
            } catch {
            }
          }
          if (origStyle == null) host.removeAttribute("style");
          else host.setAttribute("style", origStyle);
          const stray = [...doc.querySelectorAll?.(selector) || []].some((el) => el !== host);
          if (stray) {
            if (host.isConnected) host.remove();
          } else if (anchor?.isConnected) {
            anchor.replaceWith(host);
          } else if (parent?.isConnected) {
            parent.insertBefore(host, nextSibling?.parentNode === parent ? nextSibling : null);
          } else if (host.isConnected) {
            host.remove();
          }
          if (anchor?.isConnected) anchor.remove();
        }
      };
      setRec(handle);
      return handle;
    }
    function borrowPlayer(route, slotEl) {
      return borrowNodeExclusive(
        slotEl,
        "#bilibili-player",
        () => activePlayerRecord,
        (v) => {
          activePlayerRecord = v;
        },
        "player-host-missing"
      );
    }
    function borrowEditor(route, slotEl) {
      return borrowNodeExclusive(
        slotEl,
        "bili-comments",
        () => activeEditorRecord,
        (v) => {
          activeEditorRecord = v;
        },
        "comment-editor-host-missing"
      );
    }
    return Object.freeze({
      id: "bilibili",
      displayName: "Bilibili",
      match,
      resolveRoute,
      resolveNavTarget,
      getCapabilities,
      readSnapshot,
      observe,
      act,
      borrowPlayer,
      borrowEditor,
      getHostCss: getBilibiliHostCss
    });
  }

  // src/baseline/legacy-runtime.js
  function startBaselineRuntime(options = {}) {
    const safeStorage = (() => {
      try {
        return localStorage;
      } catch {
        return null;
      }
    })();
    const currentOrigin = (() => {
      try {
        return location.origin || "";
      } catch {
        return "";
      }
    })();
    const activeRegistry = options.registry || (() => {
      const reg = createAdapterRegistry({ defaultThemeId: DEFAULT_THEME_ID });
      registerDefaultThemes(reg);
      reg.registerSite(createBilibiliSiteAdapter({ win: window, doc: document }));
      return reg;
    })();
    const activeSiteAdapter = options.siteAdapter || activeRegistry.getSite("bilibili") || createBilibiliSiteAdapter({ win: window, doc: document });
    const prefs = options.preferences || createPreferenceStore({
      storage: safeStorage,
      origin: currentOrigin,
      defaultSkin: DEFAULT_SKIN_ID2
    });
    const virtualChatStore = createVirtualChatStore({
      win: window,
      siteId: activeSiteAdapter.id,
      origin: currentOrigin,
      allowedChatIds: COLLEAGUES.map((c) => c.id),
      presets: COLLEAGUES
    });
    let localSendCount = 0;
    let lastLocalSendResult = null;
    let publicWriteCount = 0;
    let lastObservedPublishResult = null;
    let delegatingPublishFromManager = false;
    const ownership = createDocumentOwnership(document);
    let decorativeClickCount = 0;
    let lastDecorativeAction = null;
    let viewportLayout = null;
    let lifecycle = null;
    let activeSessionScope = null;
    let activeImgModalClose = null;
    let activeVideoModalClose = null;
    function isHideMedia() {
      return prefs.isHideMedia();
    }
    function setHideMedia(on) {
      prefs.setHideMedia(on);
    }
    function isMaskAvatar() {
      return prefs.isMaskAvatar();
    }
    function setMaskAvatar(on) {
      prefs.setMaskAvatar(on);
    }
    function isMaskTitle() {
      return prefs.isMaskTitle();
    }
    function setMaskTitle(on) {
      prefs.setMaskTitle(on);
    }
    function getChatId() {
      return prefs.getChatId();
    }
    function setChatId(id) {
      prefs.setChatId(id);
    }
    function currentSkinId() {
      const id = prefs.getSkin();
      return SKINS[id] ? id : DEFAULT_SKIN_ID2;
    }
    function setSkinId(id) {
      if (!SKINS[id]) return;
      prefs.setSkin(id);
    }
    function getOrgName() {
      return prefs.getOrgName(SKINS[currentSkinId()].orgName);
    }
    function setOrgName(name) {
      prefs.setOrgName(name);
    }
    const PIN_AVATARS = [
      "data:image/png;base64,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",
      "data:image/png;base64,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",
      "data:image/png;base64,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",
      "data:image/png;base64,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",
      "data:image/png;base64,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"
    ];
    const CHAT_ICONS = [
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAATfSURBVHgB7VrdbhtFFP42dvMnkhiFpiL8ZKMiICYVMeUCuMG+aROERCKuuIp5gjhPkDUvEOcJ4jwBuYtoL2yJi16U1BYJhLRCcQgtImpFhNXWdmMPZ+x1ZO/Orne9sxZIfDfezM/ufDNnZr5zToD/OBT4hLkECwXphz+fA/l8SjmDD5BOgAY+FwDW6TFqqEpXgSQRKUAipBHgM94HrNELEzbNCoyI3EspSUiCFALXV9kKGDR6DDnsUqAva7vryhY8whOBDxMsSjO6SY8qusM2mdWqF7MKoguQuahk55vMbOdusRhoTOIiuoQrArqdr9AXNcjDGDygz2lDbuc0W0eSB2/G3k4Uv9z+wmnzjiug2/kabdIoeoEA4qjVlvHTrTQq1SQiCwW75pYEuJ1XhyrrT4eLi8/HiwhUghh6MoKB4hB6AoXFMdAXx8FtDaXzLSsiQgLq+uncH1ceZB7PnISqA+dtdcNEYmJvCmPHEwiWuzoD3IHVtDqR3E5MRMI8gtyOeoK9DA1ceKY/o9UoRPfRTysx8uhlvHrvai9WRSUSGeS+jSCy1CZJzJv4Up9mNfhWVEae48k7j7D/1feF8mg5wfjl5C/UyR9nTbe8mYCiODsBGIkzVksifHN6/5vBDZIH00Tiaz+JvBh+8amxrJ3AwY5Km6ezHKixDVSeTuO9Ba21mEik/SQSLPWrxjLH90ADLItqLYbZ+YTRFlvBidSAGN0Z0kQbx0uno6YypwQKQHUJ4fkYri1kWyv47SzqwPXNDylFI60zTX96Fm39xUGMnlw2ldsTaNp5+VkE4c+2jdXXE4xrmdwHCaZZvYIT2U0pca9Exu+/Jiy3PsgVloZCg58xn70Xt7MLMacrzjiRzaLhN6hO+44fTmJy96qwrp1AafAMA5VtsvMNo6lwNJ0WZu+02ILvD/pJE5E4GkRsMbH3Jt64865lfTuBSIxvzCVRQ/pg09ty6rTYghOZa6yGEAG65fkleYVufTs4FXNenBZLWDkyfMO+dStS116dYCvmJDktrqBm3h8L/Xa5vgJOYGrl0DlvA7Wdgkc0JwwP3E1Y0PCSEHdaIMnOncLL/jKuQAg9HLyM/dUDQW+GjOO4iZ4T6CKGZIueEfDLt5ZFQLWqkGkuIvi6ArJvbxGkEGCCAZJS5cexCp/RJqf1q911HF8RECBSSR+8soKxoE/wYc/OB0fTvdS9MjnJDQVpY5GJALmCqS4+qOLn7454SMZYoXtlEXicGL6aonC8iQA3IyqMuV1+El88dnNEIcFNI5FWr6wbs+J9uI8tqhO6lHdTSl7v4HjWApVLjYdGSDBHIcE1YxtOxE3UgtqccROksUSspHfHBMeFSuwgq3+9kceZemosrmdiMHNzS/BengRM6K6pCGk9+WFrzo4zNC0uoCqqP/n4EKfXjq26b6NcWxXFNvUJ0uhxWS/K8lmnvZOFA7hOMZEk0GjWVmA4Ov+cPcbvnxzad2aKZci8LjUUTLnNm3WVIxPMWj3oe/DlHSfdLc2qG3hK8nEidApkmmZ1//O7KE7+5bC3kkf4RgQe4TK02A7jqfI6hT8c+rJ5VKurkACpiW5+qjx+++Ea39DGxEgdPNLHg2Xh+RQkwY9/NVBLr/ytPfzocPnCnPjAUaWIdillFxT+14GnqkTy4n+04B+I8OzOFbfhrAAAAABJRU5ErkJggg==",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAJiSURBVHgB7Zi/btNAHMe/l1S0RUXyI/gBQApvQBYGJgYYGJCcB6B1noCyMDthY3HCwoIEExJTi8SGBJVgYoo6ILFFQEMikhy/ny9J7Sa2z46NUuk+S07n+/30+eX++BLAYDAYDAaDwXBpESgZ6e7Y9GELb3iMHEjXsoAzm9vC+3ty8XlpBcj93QMIcUhNa9bVh4Qn2oMnWvEsLkc+Kd4NdffIuCm8wZt5RykFyP2rjynzYczjjmgNGonxPGtSHJGevXqAcET7rMvNwgtIkZ8TW0Sq/GKgKqLQAjTl5ywVoS2/CBBOBQWRUZ65NdvgKj6rPFOR9UJmIIc8bcZpnU6mXhCfR16gS5vZiRQgX7sWxtMDSOnQAD49Tugk6Yh77S42UF41z+VtjCeUCPZyRMUT91tNbJh8YIZUeWbqylePfKwjv30NuH67VaR80JUuH0lAy+lZI5f8jTvAzh7lEA4+PH9fhDyzRfL8zdrQQcKRT2s1/PhWgy5heebPzw6qu32MR5Z2jhh5poJxtUFiPehw+hlryQ9/AV/eoih59ZiQL2kZVWkZiYSZYPnTT9AmTn70Wz9HirwaMiOxiA2VZxZvYvHA62FSrS8tp6zyW1f6/0ueiVwllorIKs/n/GR4E9t76o5TsrwavoJgOX3/eEQF2NAn+pJ68dDB13d+mfIqJIaML5qIfCiHA1nxoUMOeRWWgGYRK+VDOdKLyCmvQlNIKSJRPpQjvog15JnU3wOBnJC8sS/cSOWxjvwsR4fHgm+35/Qpb3Md+cxI37V4RtQ/BTlzUGz4h4zBYDAYDAaDIT//ACBTYGoECbndAAAAAElFTkSuQmCC",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADgAAAA4CAYAAACohjseAAAAAXNSR0IArs4c6QAABF9JREFUaIHtml1sFFUYhp/Z2e3PdrsttkW60lqIbROSIqbSaEshEYUY/ItB64WJ8e/CaIzGCxL1wkRvgEQjkQSl0RhjvMEEIVpStEZBAqJe1JZgikqo0rVSWku7pd3ujBcTXIY5s8yc7lnZpk8ySc/7fd19387MmTMz1SYTUybzmMD/bUA1CwHznaDXRs2YIJD4GbSUSj/eMXWMcBNmIJKx7aoB9fFuQvHtBBI/Zc1bNjHCzSRjr5CKrBPWtUyzaOhcJ6E/tigzl02SS7eRrHzSobsG1CcPUTjwgHJj2eRifRdGSYtNc51kgvEdyg1lm+DwTofmGlC/0KPUjAqCAs/CgIHp35SbUYKRQJsZtEniPTg7kgs7StBmh21j4WVCHzwGP5TkxFC20cPfYzQ0/zcWXwcnR2A0lCtP2WXyvG3oMsnk8w2GYRsJA2poObGiAs207xxhQPOKv0I+caX3eX83sRAw3/F8P+ggEII7tsCKTRBZDH8PwLdvwi/d4v6ypXD361Cz2hoPHoeuV+GfP8X9jRth7YtQVQ8Tw9C/H77eDkbSl035gPdshVUd6XF1E3R8AB91wO+H7b2FpfDU51BSmdYaNli/885aSCbs/cvWQMf76XF5LbQ9C+EK2P+SL5tyh6heYA93Oasfd2r16+3hLlFaDY0bnHrLE+LPvuUR0PxZlgsYWexeiy4RaLEM/YJatNpffwbkAk4Mu9fG4wLtbIZ+QW18yF9/BuQCpmbg5AFx7cQ+p/brN87zDCxt4Cun3i/4DICTXWD6W4TITzJfvAwXx6Cu1Tpkz52C3j3Q95mzd2oUPnkM1jwPsSYwTTjbC4d3wPQFZ3/fXohUwcrNUHmTdcScPgI923zblA848Rfs8zGjnT5ibV45utva5si8v9AvBMx35h4wGoPYKijI/Ajd+rYgVDVaW0D+9PeD/LdEY/BwJ8RuTmtHd0P3a+L+hrvg/regeJE1nhqFvS/AwJfSFrwgvwcf3GkPB3Db09AiWKqV18LmXelwYP380LtQdoO0BS/IBQyFobZFXKu/06kta4NgkVMPFsHydikLXpELWFzuXisqc2qFpe79hVEpC16RCzg+BKlpcW1E8FRcpHmpZQHJc9CE4x+KS8c6ndqpHvEieeyMVVOI/Cx68A2I90Pd7ZetRT+FeJ+z1zTgvY3Q/ChUr7TGQ73w48e+F89+kQ9opqzFde8eb/2J83Ao96/kxA9+c3QRVoGm2b2LH/wqPmxUYmr2p/LiScbnc49rCk23DcVJQuFcWFFDyL4mFh+ixdfnxIsKjLDduzCgEV2eEzMqMEvt3sUBq1pBz8N3hEEwKpptkutsYtSoXeWrwLixzqG5Bky2u9zXXcPMrNvq0FwDppasJ9W2SamhbJJqvw+j4laHnvF/1QBCJ94m+N0utLEZZebmgrmoiNnWZ0iueE5Yv2rASwSm4+hnDoDp7/WVMgIFJGvuhcLrMrZ5Dpiv5PGazBsLAfOdfwERgySziOtzQQAAAABJRU5ErkJggg==",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAHnSURBVHgB7ZaxS0JBHMe/zxRFIV0KAkuhoCgyaQsS8j+o3aWpoaWpoeYcWmpIqK2hoKYaGtoqjNaMoKlIUVIQIgPBUN911+PhO5XePXs9h/qAenf+5Pfxd787Bf46knZCbjwr9HkL5pGCJG2jUr+SopV0uwAbPyVhmEsYhOzDabsg146wgMCvEYTN0VbCKgGGj0qcoIsCjCBJuubQRQHa9j3z6KpAD/Fqp3ahD82UIcxHBigeAtkNoXAxAZVKRj/GFQD8a/RE03FOX0JcgH2z23H9uN4IMHEODCwLCZjfA+9J5dXuFQo3tgUq7hDgmWzM6yWgfK9UySCdCYwdAc4Av1Y8AB6XlPHzatOvjNkCLwlagRC/lk80xoUEROlMQC8Ba0AmmKaVqJW+DTW/CQfpEQxuAn0xeun4dMN/JsCa0R3ik/vXlXE2LtSUnW2BysguLfUU8ESbzznEJ8+ZeROyfWTlZJ2v/VavZ4rA8F5jzUByhtgW5HeUi2X6QXmMHivruTh/5xtMzhCrAEvE6I+1nn/2HqsQO/d58eNnTEBNpIo0UzCeWIXfAll6g8XwAqR+CovhBKRI5ZJapGEhradAri3QPxOWbUWLgDRbTYFUo1ZVou098CUhkShkeZFWIwUzIeQO/2j4BI7JiFs+USz6AAAAAElFTkSuQmCC",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAATdSURBVHgB1ZpNbBNHFMffzNohURNkcis9dJFob21MXDVH3CNSkKA3xIFWaqEHCEGt1GPMnVbgcGihUt1Dm1upRNQcax9p69jALVSqkWhzo1YTFPB6d3hvnNmsvev1ftjB/kmRvbO72ffe/N/smxkz6APpxf9S3NROMcbSIPibAkSagUgBsJS6RgDUGP4BE/exvWI2jFL1m0M1iAmDiEijrbHLTIgsHmYhAoJBFQ24HseZ0A7sGW4tOiPcBwqmYVwN60goB2YXni0NwPA2BGO59fxrV4NeH8gBjLqesJJ3hIA07A817I0PgvQG73VBZmHnnGYmKvtoPKFryWQlc/H/U70u9HWAJAPCLAxSMj6kgPE70gYfukqopXeRgyHALy88HZBdh97DMMG0j8r5iR9czZ0NlLCk+VckGz/qmNjHOhPblQOamfxtCI0nUnws6VJFmwO7CaPDkMJwJJy9uJVra1NfWtJJ/g3DT93UjCPV64fqdGD3gNbUcjAapHgzsagOZA/Ejf7UBIOls2OQfTchj+/ea8LXPzdga0fAgLB7QfYAlsJZiMHnH+4ZT5ycS0iHBojdCy0JCX4ZInJ4msH8XMLVnnlLg0GCc4/j9MlJPoxFr3POn/CONMlqwGRlaR9HPt2iT1AeOJ2g7+dPJOHbS+NSYv2AZoEJLDTSUedl8z6G3F5ryNz4ajeZf/pyAl6fbj1IyYucjAXazlFLMxCRk3NJz3ZlGDl4JpuAzFFuG684/k78HEHp6xRCHSJAxnUapVhFB1RuzKOTmaNuY7d29r7TCDb/vgblv0xYKYbpFTYT2YELXZK3/MiEzaeWLRPKk8PTbgdIYtQzm08FXPvkgGwjRzaeCOlIQFKRsqlX9GfR+G7nCSWxa5+OQ+lBu7FTExCGVM8ppRdT497G/YvRvPt7s2vvKFaKDSkxGpmcAwHdX3wYOPoSupuKolDl80rJgI1/LDkcOg24/WtDysAv+iSx7R3vEWw1wqgU2oEz2SS8/QbHhxmQ+/EF3FprRZOMpuj3eoHdWjO6vvzof4akhg6IKmazHvweISNPfxTNVTSaHFHQmE/tXqUESYR6ziv6lBd0PhQCahyXSx6Huaf8yLK/k5FLZw/Yo4ii+NBbCiQxcpCccJ3DngwLrsHe5zjNqYa5iR7uLJOLD1qls5PVe6arlFYJru5xEin6COOswi3N/AVCsvHEkjK5kH8OX3z3wvVwMp7Obe6207Wf5ffeXPSyUk7QuSjRJ2hRWGZc5tI2TuSjrTC/Kmhlez0/eUy+B4QQJRgxaFmePqUDVqJJB3UYIUg+9CkdoLkl9sINGB0KaoHLLiVGqRdoI0R9tx0YlV7ABee2XRzXe392YbvC9ncvIDC0Ubi+PHnE2eaqRi1unIYhlBK+desW7tp0trscQCnVBFhXYMhA6XzsteXkOR9YXz5YIK3BkEC2lG8e9KwYfGvf93AlGHdHfLd4Bg0Z/+fNqVzX89CD3d2a7yHkpCcupHkN2JU/licLftcF3mbluPHB9mnvgOocq2GcDrLNGmpJa9CSoqhzATf8JNNJlJ8a6HIvgfFz0CeU4U2sBtTGRVDi/NhDl+uquLIdeXEYFyEYiFIUwxV9WUJWzsif21hsBjWsO/OFIoyPqjPBqsCtx1iyVGkiFdVoJy8BXGo4WsdBinMAAAAASUVORK5CYII=",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAARGSURBVHgBzZnLbtNAFIb/SQOJWpCCeIGwY4fLRYIVqcQKFoQlu/IEhCdoKrFveALgCQAhLhJIzQ4kLgkgQVkgTAsCRIVCL6HpxcM5Tp26qWPPjCcSn+TWssf2+c+cOefYERgypyuyuAE4Amjx9qImmrCIwJA4UZFl+neVtlLfKZeeWn01I27DAkMRcLwiZ+jGlbgxEmh6wESzJlpIQQaWIeOnkoxnaIwzAtxBSqzOgEPxTkZ91rpIYDJNOFmdATK+Cl0kJpECqwIoro9BnxLNXAGGWBXAcQ0z/g8BhGlGMc5EtgVoFykKOzdNKs3CImTMPbG3cMVC4+vKg988vgrpUYGULuT6NMYvuVZn4HVN1NijquN57BYwrTT4zcMZMr4G30FiEiJ3kw9bnQGGqyt5ZZY8W0waS2OuUfi4sYMadwq+sRLlvjMl/mO9ErNBLCJuJrY9P/6qJu7G3qzxqAixf5b2yhFn6/xnaM0cc7IiS7L78KA+uLTdSzScaTxwIAS3GsXI81TBcez87dQCuF0mbxastsndxVrF4PrQguwcoUXc0hZwqiIdT+AsxQEXrXLoIZwRLqUSwvGeyU3RvROaQXkLzoUrvBcrgEs8rXJHCgqB7iJyEF81WzQbR4zyelLIhOl63+XdbKTBO3HL+wVedYoUMt1rb0GH5JAJUw+MZ3oCgpcQdVsHot4P+VlGUor0SsrXiN3O8QWovoQocjZxhB/refK6rEIPlzNP+EBQB8qwBHekse1x436JClPDwHguIDf6D2W3H2rczkaR7YZRfddB3/CRKWj2Srvp7Kkf/gxwEwaLeOF1wHHefDhLxnNFLcEYSp2hxRuQ3X5gjZRcVOlfVPA70sb9JhlNn1WknfDk7jP6WV34hVy1CYtjq7WEzuICPlyfhz12Clc/vWZOpQkbePvNTWx8+Yq/z16i8+498H0Z+xYt9okDvM/sekogwltedtmoOLy1Dja//cDa2/e+4RvzXxG+ZvSjrU49OvYDIluJo86zoshQOB0YLYpsFiKf653zVlYpGawjSeDvcx38vNxGakJtQxSR8zzXPONKj8Jppe16f5aw9fNXb5Or7UTjmfzCCNIT731mYKAGIijHujAgZ0NATOwHxK60NCJG2iKliGTvM4mpIo2IsTnjhdxS8T6jlOtMRRjPgJQ3VLzPKCdrExFjH/fBABfjF6qqg7Wqja4ILmaZtuZbq9D7wq1dLnVFaK6DPf1+Ekb1XkdEfkFDgOxMQBPjhkVVxOinHNRQS5v9pOq4VETk1H5wclXTZj+pW8YkEVzQEjtTXrgG3mes9LxJIhI607ruwg1jrWmPE5GfjxEgO1eQAqtfpweJGBs0A1JOm4ZOgPXP61EiuKWIKGhaFXcQ1gUwUSIOP8mHh7RMcn4UQxHA9ESg+1vAoac5HHzt90Z1Cp2JtKETMNQfOAL4FZU+4PDmzj0/48Ii/wCI4f2ufZuHfAAAAABJRU5ErkJggg==",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAQMSURBVHgB7ZhNbBNHFMf/s+vabZo02xKJSlWFK6RKVRLJKe2lQqpdVa3SS8mpR5pDK3Fic+QUhwsXpJgDBz4EOXA3iEMEF5uPAxIfjkS4cMkeIAQJSxtihSTYO7y3sS1iYrO7MyFC8k9ara2d3Xn/N+/Nvn1Aly5duuwmItCoUt5C7NMUdCFMF0N/zEEDwQTMX0/BkHn6lYQ+HKx7GYyMOlDACDSKvSVoMsgi9JFEwshDkWAr8DaPZrMQxiR0ITGFwT+ziEh4AYxuEZ4YiZoTwUKolcHRLDxvHLowMI2IRFuBBg9n0zDMPIS0oEqNcmx4tIiQRFuBBjyhRAZSuFDFNCOFpJoAhmNX1iagjEz723VI1AUwQ6Mz8DSIEPIQQqJHADP0Vw7Sm4IKAocRkmYSH7DloRowN5cTDlSYvzZDbgltiG/Mqof+E0u2sfQ6ZQikJG8OUiTpkkuGOpLOEvKGB6Po3v6v6N/TuPlHW2bpz2ESkVESUSpYSGyUEKLsMMpV9Mwuu/F7qxaLCISEU6vVMq0hlDSBQsqWSURlJOP6ZUfAnemzq8v48thTJG5WghvPCFxx7xxxtssBdRE/UIEmqx3zgb1uHX+Gnqvhd2BJ3i/f/t/2n9NmDIso/WTT1hYVTuo2xR8b33/yOcwnG4iCR6HTfFaHcRYlTYFyI3rNI+R4ayg1jOdzJCRmOHSaz3vfeErsLK1EtFqlJZSUjScocbeEZqD3AK2ETdvsQqS88EMJjg7jW73PhHmRcV4sUEjZCEn81sqEsvF41/tM6DcxhdQ0hVQp6GpYv5xO9V0qT6sav533mUilBIVUqr4ak52EfHXw7FHT+KRQf5sqsZ33GaVaiBOc3xkHJuSW0sFKX7T2HDyTp+sc/+rfCm28z8SgTpInoCSnz0xkF+6eT4rqa8oToW44uAOTcKvrq21fijoENPCFfDv8D9zFB1hbWUR1owIVDDOOvft/PzV/4Run3RidAjYfmOjDwHe/+r8rLx6jUn5MYp4hLLF4Lwb2/zY3f+7rbMdx2EF6B773j+r6ii8iiBj2+hd7h+kYdKSZGHvfHDsqoDkJrUovHyTGq65jrbKEtZeL2HhV9q+z0bF4H+Kf70FP/z6IWMKlunQsSFn/QQS8jRFLoMfa5x8dGCfjA/WJ9H1SaoC/uOg0dj8nLge954OvQDvIeKceNqE6dM0VoJtnsOmB3aDobX7Khm4vbunMcVlAigpCbxu9LRwyNN/UvZzIISLbthapxvmXTpM7JaRu+Ckq73LkdaVV79gbZSHcqaCfaWhAp+ENAjV3ObRMgb/JAu6cpRECTk6a5AodlylUitBMpO70z7ZMUdIluayuP6SxqS/Xt0JudzjVzUbZbm0MXbp0+Rh4A1fpjlaw3V0EAAAAAElFTkSuQmCC",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAPmSURBVHgB7ZnNUtNQFMfPuWlxITBldOUquvBrVFLQjRvbnTvZuxB2jiNfTwA8AaCM447yBOITtK75qiMzLonjDDM6w1C+p7Q3x3NTCqVN26SENoz9bZrce5P8T3LOyTkpQJs2/zcIPvH0/V6MAHoBBf+SgUARPn2kMEsZQjSR0ASyUnzR78tzXSnwgQsZYIxtR4TVMYpkjZ2JdY3JRiWs4+OF9OceExqkIQMuKLwCNmTSEsez6ZmeDHjEswG2qyDO86YO/sIuRkNeXUt4Wdw3cjDB4pPgv3iFrs6truHlINdPQJ2Y79AkNAHlUqsfrk+5WevKgGaKL+LWiLoG9I8cjnLqm4EWwGl5fPVjZ81r1zSAs42uydCaH5mmQTIyl4vWSrM1g1iTHdMtFK+IaOHwfK0FVQ3oG94d5Ic4AK0nplJ3tcnqT4DEKAQEDmg7tfa/3x0w3m7rpXOOMWC82zY0LbwGAYKzYJwQ+Kai8ooUx8aQig3HJ6AJbQwChgUwICROcWYyeTfGsbGhnoijAQSiFwIGIr5a+tSZ5vpr/GxQTFe4kCrUNBnehgAitVwPp/X5EzeyCZUvCuVDBvnWJfiLsMKqDjNOBwhSFS5kIekQUJBKxDMynxuqjAFCHa4AnJWmqmahoKPEc98wqbZDcIXgXjujAY4vzXUlimPnDFAZCCSZPvb6/nFrDyC6ObX0sj9ROnxqgN0J5WgH0TIDpf9aHuD5b4D7WyCE2Ciftg0oNiyENCtDMqHJAISGEv7kL8DjP7wtC2M5uVO+TDx7t28Uuy2WnTn5MmBCq1DCn20CvP7BXxA2z8Qzy4/jqfLlIUuD6dM9IewCjoi+8qu7udWo8vHbXADc2zonuoSU06ByoVhxh4Uv9g8fLJ7swaWj7vZdFnwnUzCgBqztm9O4MsCEc59JLrmJ8SC6FEtAwmk8BKq6Q/EFLgsl+MZRwT1uHnkSXUIq/SBuOk3YCdNu3vPce+KZOzVMV5ZF7rPYg4LgG4fVfNo9iIMrD14sOE6V7ihDhNRiHMAGV3W9HAUR7M4aFUd1sKDu48KvEtydLYjtzF5cbBmsIb36MBatNl//u9B6MgEC30CLkEi3q7mPou4bS+ZgjFr0XrArzhri7TXgAuNnUheESbycj7rOWDS78ihetzd3XfU01whaWHkYH3Sz0lPZ1hwj3ItXeKralD9aWYqqi4DPEEGG/1cb9yJe0XDh3LeeHOTsNOHT00hxthmqF7BOXLjyV4ZgIc3GvBxn33GiBW7UF52qTLf41rrY8SEhxsa8YnE6D+mIECmK5Suxi0Cas8svJTqfh3Q6Gvf8p16bNm3O8w/QYYm8d9oDggAAAABJRU5ErkJggg==",
      "data:image/png;base64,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",
      "data:image/png;base64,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",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADgAAAA4CAYAAACohjseAAAAAXNSR0IArs4c6QAAA3JJREFUaIHt2ttP01AAx/Hv6WAUEO+iiaBGEx8U0D/ByG2IQyX+Bz4ZCQ8a/wojJgajL/4V8qBPJhoTMWICJt6dTLzFYNDo3I21PpTKxrpLu9OtJfs9rqc759PTnp6eVsT+xnXWcZRaN8Dt1IF+Tx3o99SBXsvCZ3vlG9xphvx8iMKt2xpLv2D7Njh/TqFzd+n9hB9u9JF5nWs3dJKp1d/UJrg8LujsEEX39fwpaoUDSCThynWd+Wjx/vE0sBDOTCIJVyeLIz0LLIUzk0wZyPcfrJGeBJaLM5NMwcQNa6TngHZxZtJpA/n6bS7SU0CnODPpNNy8rZNKrSI9A4xEqQhn5m8cpmdWbx1FgUufBV9fCrRMZZWWSmRe59qkVjEOQAg4eGC1BwvOZD7NKkSeGEfi+3udrkGNQGPlDVgbWT1nZnREsLO9RA9Gn4n/OIBfXwVzUwEyaTmNMCOz5wDOhAWDx3NnNnnAyLQgOpPv/r0Ic1MBliU1ptIBZW3OhAVDffnTthxJZFrwaa7wZfl7EWYlIKuFgyzgu0dKUZyZ2A8DmU46a0w1cbACfPdI4cuL4rPy7MR+wNwd+8joQnVxAMqbh/ZwZmJLK8h4eeWjCzoTk9XFASjfXtnHmYktwfO7AfQST5QmLp5wXFVOysWBhJnMn0WI/yxcWS1xIAHYqELTBusurDUOQGnb4bzCQAN0hTKWMxwv4ACU7hMZWrfar1BpgJ7hDFYHyCs4AKUhaDTUDlIJQPeQRlt7/jYv4WDlGmxUDWTL5tILbEoADg9qbNqVX9ZrOMgaZBpV6Dmp0byxMFIoBm7Lbn/gYM0oGmyGI2EN1WJUFAK6BvyFA4vbRLAFjozkIoWAQ/0aWzr9hYMiK9vLSfg4K0jFBB1dGhs8PloWiuOle9m4cEgQHpKLA4czGdm4UC+u4MDB26V4QjAxmSGekNOg4QHBqWF3cOCgB+8/0KThQr24igMHwGBQTsWhXhgdcX9Z1nYNfccEHWW8eCyWE/2iKjhwOMhcGnOODPXC6ZPunpbZcQRsbRFcHrePrNZpmR3HtTWrBnLvnvLK1wIHFT7RN6uCS2OlkbXCgYQlC7XJQO7fZ729ljiQ9PpMbRJcvJCPrDUOXPiMZOqezuOnOmdHFI52y/xnZ/HFdzKVxDNveN1KHej31IF+z7oH/gP0WMA7tCLfCgAAAABJRU5ErkJggg==",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADgAAAA4CAYAAACohjseAAAAAXNSR0IArs4c6QAAAlFJREFUaIHtmk1LG0EYx//7EuM2URJsSQk5SGmjqdVSKLF4L3goCrYUeij0UPALeNOjn0IoFPwKFq0ePImhHsRSsbTQFxvSILWV2Ljdms16jpN9BtwdzCzzO+7szDw/dvaZZ1+0+ontIcLolx2AaJSg7ChB2Ym8oCly8Nqxh4XXdex8OIVtt7ZZFnB3OIbpFwn0JDVhMQi9ghslB6UtVg4AbBsovTvF5tZ/kSGIFdz73OCes7vHPycIQgU9l7/0mk2xhVTkk4wSlB0lKDtKUHaElmrQwtnjDn97qB64Lcd0DbjRbyAep/dasYIhMDd/jI+f/Kudl8+vYPxh3Ldd7BL1ghXR33+4pBwArK47ZHtH34PlSpN7zn7ZJds7WjAMlKDscLOo43j48s3F+aea6xkDfWlOEgm4TeghPOiTgstrDl4tnvi23xsxMTvTEzwKgZBL9M3bf2Tn7fcN/KwSWSzgNhHGszApWD3gp+mv+3Savmwin2SUoOwoQdlRgrKjBGVHCfIwiJJfM/jFpE70N40LhdQ6PtU4NMh/JzVU8I+ikI9x+98m5sjf5BveKdAxkoJTE90YuNV+kkxGx7MnFpIJ/yHGil0YvR+D1c1eJcsCHhRjGCt2+fZPp3Q8nbJw7Wr7OQbyJh5PWpQCNPWnk+QoQdnxTUF/6x5qNTluz95eDclE++2mreDSioNyRezfD2GTy5p4NM5+o2CW6K/DpnRyAFCuNPDniH2HxAgaIVQPnQQjmE7pyGU7/qsaQy5rIp1ic6bvRh+VJKMqGdlRgrJzBmOQlRYgS3AiAAAAAElFTkSuQmCC",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADgAAAA4CAYAAACohjseAAAAAXNSR0IArs4c6QAAA1BJREFUaIHtmstPE1EUh3/zgGmphIrVECmIBo00Gl8haEww7nxEF42JW9ka/wAWxgULNyZqojujSxcmNmwscSExdkEAE1goIJrQBU0l0ge0tNMpM9cFqdLMo/NoaWfSb3ln5vZ+mdNzztwZaiuXJ3AwdL0XUGscL8gqDRZ5ILYgYT0q7vV6AAAMR8HjBdoP0DjYR4N1mZ9LUTD8jEd8STI/a5Xx9VEYDHI4csZ4wMmu4DNoKDkAWI8STDzl8fFlAULO2LUywdxGY8ntZmVWxLuHeaTj+tdouySTTRCExnikf+uTlAnSNlAWcsCHJwUUtiqfK9ORGjdCy8isE8y+FyqeZ8s7WOLbp21s/tFuxGx7B0v8iGxrHrfR/VJm5at2M2J7wWRMgritHqa2FwSA/KbDBYW8+jFHCGqh2GzrZWC4FYFhDgxL/RtLrIqYDuWRTZanY85D4fJdN3y9lX+SSMDClwK+fy5YWR4AC4IeL4XrD/bJxv0BFkQimHxT3hWfv+nC2Wv6n3t6TrFYXSxiY81a3TIdokb3OYiJdVaj6TB9B3NpgtDjDLr6WVD/IxR8lmB5Sh5ac2EeRAJoRt/8qbiIlIGnBjUs/Qej80VE54u6zi3kCKZDGumuRjg+izYF7Y7jBate6JOxnUKfSTi40Etis9Drou6FfuJFFoEr8l50ZpyXnT8X5tHWQcPXU7nSl0K07oV+MSJgMVJ54wfYKfSTr3Vsg1UZx2fRpqDdcbygpSTj7aJx4hIHZtcsyZiIn9MCJIXdvONDrfD16siiBFieEpCMWX8/aVrQ1U5h5LkXlEIMzI7ziLwtL/Tnbrhw9V6b7vmHgm68up9CLm3tEwLTIUozUJQDgBaFhoVro+SDGjAswLmNXaNEs9Br0Sz0DYBMsLUKcd9IyATdHfVYRu2QCTIshf2HnRO5iiY9px0ueHLYUnJtKBQFO/00jl5whqRqLA4GW8Bye7kU81AaiV9VsNNP4fYoZwtJotGuamaTQ8cYBB+50O6zb22smC47/TTujLnRf1Hna6E64PGqa1BGPmneXCOYDwv4NSMa/uqvVnQP0Lg1qr7fakhwN/ElCZmEhK0Ugaiv3646vj4G3QFa8fGshGlBu+CclkUFxwv+BXSjPwsXks5lAAAAAElFTkSuQmCC"
    ];
    const PALETTE = ["#1A87FF", "#2F88FF", "#F3A23A", "#8B6CFF", "#00C56C", "#FF9F0A", "#5B4BFF", "#EF4444"];
    const SURNAMES = ["赵", "钱", "孙", "李", "周", "吴", "郑", "王", "冯", "陈", "褚", "卫", "蒋", "沈", "韩", "杨", "朱", "秦", "尤", "许", "何", "吕", "施", "张", "孔", "曹", "严", "华", "金", "魏", "陶", "姜"];
    const MASK_GRID_BLUES = ["#0A6FE0", "#1A87FF", "#2F88FF", "#3B92FF", "#4B7CFF", "#5B8FFF", "#6BA0FF", "#7CB1FF", "#8DC2FF"];
    const MASK_WORK_ORGS = ["产品", "研发", "前端", "后端", "客户端", "测试", "QA", "运维", "架构", "中台", "数据", "平台"];
    const MASK_WORK_OBJS = ["需求", "接口", "契约", "用例", "缺陷", "分支", "版本", "变更", "工单", "告警", "故障", "发布"];
    const MASK_WORK_ACTS = ["评审群", "联调群", "值班群", "提测群", "发布群", "复盘群", "迭代群", "排期群", "需求池", "对齐会", "跟进群", "项目组"];
    const MASK_WORK_TITLES = [
      "需求评审排期",
      "技术方案讨论",
      "接口联调对齐",
      "代码评审意见",
      "主干合并冲突",
      "发版窗口确认",
      "灰度比例调整",
      "回归范围确认",
      "提测准入检查",
      "缺陷定级讨论",
      "线上告警跟进",
      "监控大盘调整",
      "值班交接记录",
      "故障复盘纪要",
      "降级预案演练",
      "容量水位评估",
      "慢查询治理",
      "配置变更同步",
      "依赖版本升级",
      "循环依赖治理",
      "单测覆盖率达标",
      "Mock 数据联调",
      "冒烟用例执行",
      "压测结果同步",
      "埋点方案评审",
      "SDK 版本对齐",
      "网关路由变更",
      "缓存命中率排查",
      "队列积压处理",
      "日志脱敏改造"
    ];
    function avatarColor(name) {
      return PALETTE[hashStr(name) % PALETTE.length];
    }
    function avatarLetter(name) {
      const s = String(name || "?").trim();
      const ch = [...s][0] || "?";
      return /[a-z]/i.test(ch) ? ch.toUpperCase() : ch;
    }
    function disguiseTitle(seed) {
      const tid = hashStr(seed);
      const n = tid * 2654435761 >>> 0;
      if (n % 2 === 0) {
        const org = MASK_WORK_ORGS[n % MASK_WORK_ORGS.length];
        const obj = MASK_WORK_OBJS[(n >>> 3) % MASK_WORK_OBJS.length];
        const act = MASK_WORK_ACTS[(n >>> 7) % MASK_WORK_ACTS.length];
        const mode = (n >>> 11) % 3;
        if (mode === 0) return `${org}${obj}${act}`;
        if (mode === 1) return `${org}·${obj}${act}`;
        return `【${org}】${obj}${act}`;
      }
      return MASK_WORK_TITLES[n % MASK_WORK_TITLES.length];
    }
    function displayTitle(id, real) {
      return isMaskTitle() ? disguiseTitle(id) : real;
    }
    function feishuText(key) {
      const title = disguiseTitle(key);
      const cleaned = [...String(title || "?")].filter((c) => !/[\s#【】《》*·.,，。!！?？\-_/\\]/.test(c));
      const src = cleaned.length ? cleaned : ["?"];
      let h = 0;
      for (const ch of src) h = h * 31 + ch.charCodeAt(0) | 0;
      const n = Math.min(src.length, Math.abs(h) % 3 + 3);
      const text2 = src.slice(0, n).join("");
      if (/^[a-zA-Z0-9]+$/.test(text2)) return text2.toUpperCase();
      return text2;
    }
    function fsIconHtml(cls, icon2, bg = "transparent") {
      return `<span class="${cls} is-fs-icon" style="background:${bg}"><img src="${icon2}" alt="" loading="lazy"></span>`;
    }
    function feishuTextHtml(cls, key, hollow) {
      const text2 = feishuText(key);
      const chars = [...text2];
      const len = chars.length;
      const color = avatarColor(key);
      const label = len === 4 ? `${escapeHtml(chars[0] + chars[1])}<br>${escapeHtml(chars[2] + chars[3])}` : escapeHtml(text2);
      const inner = `<span class="im-avatar-text" data-len="${len}">${label}</span>`;
      if (hollow) {
        return `<span class="${cls} is-text-avatar is-hollow" style="background:#fff;color:${color};border:1.5px solid ${color}">${inner}</span>`;
      }
      return `<span class="${cls} is-text-avatar is-solid" style="background:${color};border:1.5px solid ${color}">${inner}</span>`;
    }
    function seededShuffle(arr, seed) {
      const a = arr.slice();
      let s = seed >>> 0;
      for (let i = a.length - 1; i > 0; i--) {
        s = Math.imul(s ^ s >>> 16, 2146121005) >>> 0;
        s = Math.imul(s ^ s >>> 15, 2221713035) >>> 0 || 1;
        const j = s % (i + 1);
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
      }
      return a;
    }
    const LIST_MASK_IDS = PINNED.map((p) => p.id).concat(Array.from({ length: 16 }, (_, i) => "fake:" + i));
    const LIST_MASK_MODES = seededShuffle(LIST_MASK_IDS.map((_, i) => i % 4), 1597463007);
    function feishuMaskMode(key) {
      const idx = LIST_MASK_IDS.indexOf(String(key));
      if (idx >= 0) return LIST_MASK_MODES[idx];
      const n = hashStr(key) >>> 0;
      return (Math.imul(n ^ n >>> 16, 2654435769) >>> 0) % 4;
    }
    function solidMaskHtml(cls, name, seed) {
      const key = seed || name || "";
      const n = hashStr(key);
      if (currentSkinId() === "feishu") {
        const mode = feishuMaskMode(key);
        const tid = n >>> 0;
        if (mode === 0) return fsIconHtml(cls, CHAT_ICONS[Math.abs(tid * 31) % CHAT_ICONS.length]);
        if (mode === 1) return fsIconHtml(cls, PIN_AVATARS[tid % PIN_AVATARS.length]);
        return feishuTextHtml(cls, key, mode === 3);
      }
      if (n % 2 === 0) {
        const cells = [];
        for (let i = 0; i < 9; i++) {
          const ch2 = SURNAMES[(n + i * 17) % SURNAMES.length];
          const color = MASK_GRID_BLUES[(n + i) % MASK_GRID_BLUES.length];
          cells.push(`<span style="background:${color}">${escapeHtml(ch2)}</span>`);
        }
        return `<span class="${cls} is-grid-mask">${cells.join("")}</span>`;
      }
      const ch = SURNAMES[n % SURNAMES.length];
      return `<span class="${cls} is-text-avatar is-solid" style="background:${avatarColor(ch + key)}"><span class="im-avatar-text" data-len="1">${escapeHtml(ch)}</span></span>`;
    }
    function personAvatarHtml(cls, name, src, seed, forceReal) {
      if (!forceReal && isMaskAvatar()) return solidMaskHtml(cls, name, seed || name);
      if (src) return `<span class="${cls}"><img src="${escapeHtml(upgradeAvatar(src))}" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer"></span>`;
      return `<span class="${cls} is-text-avatar is-solid" style="background:${avatarColor(seed || name)}"><span class="im-avatar-text" data-len="1">${escapeHtml(avatarLetter(seed || name))}</span></span>`;
    }
    function groupAvatarHtml(cls, srcs) {
      const pics = (srcs || []).filter(Boolean);
      if (!pics.length) return "";
      if (pics.length === 1) {
        return `<span class="${cls}"><img src="${escapeHtml(upgradeAvatar(pics[0]))}" alt=""></span>`;
      }
      const cells = [];
      for (let i = 0; i < 9; i++) {
        cells.push(`<img src="${escapeHtml(upgradeAvatar(pics[i % pics.length]))}" alt="">`);
      }
      return `<span class="${cls} is-group">${cells.join("")}</span>`;
    }
    function convAvatarHtml(id, name, src, forceMask) {
      if (Array.isArray(src) && src.length && currentSkinId() !== "feishu") return groupAvatarHtml("im-conv-avatar", src);
      if (isMaskAvatar() || forceMask) return solidMaskHtml("im-conv-avatar", name, id);
    }
    function upgradeAvatar(src) {
      return String(src || "").replace(/_normal(\.[a-zA-Z]+)?(\?|$)/, "_bigger$1$2").replace(/_mini(\.[a-zA-Z]+)?(\?|$)/, "_bigger$1$2");
    }
    function getSkinIcon(key, skinId = currentSkinId()) {
      return getThemeIcon(skinId, key);
    }
    function getViewMode() {
      return prefs.getViewMode();
    }
    function setViewMode(m) {
      prefs.setViewMode(m);
    }
    function seasonCardData(a) {
      var _a, _b, _c;
      const target = parseSeasonTarget(a == null ? void 0 : a.href, location.href);
      if (!target) return null;
      const id = target.contentId;
      const container = a.closest(".hot-item,.horizontal-ratio-item-inner,.vertical-ratio-item-inner") || a;
      const titleEl = container.querySelector(".season-cover-title,.home-cell-desc-title,.title,.hover-title");
      const title = ((_a = titleEl == null ? void 0 : titleEl.getAttribute("title")) == null ? void 0 : _a.trim()) || (titleEl == null ? void 0 : titleEl.textContent.trim()) || ((_b = a.getAttribute("title")) == null ? void 0 : _b.trim());
      if (!title) return null;
      const img = container.querySelector("img");
      let cover = "";
      const rawImage = (img == null ? void 0 : img.getAttribute("src")) || (img == null ? void 0 : img.getAttribute("data-src"));
      try {
        if (rawImage) {
          const u = new URL(rawImage, location.href);
          if (u.protocol === "https:") cover = u.href;
        }
      } catch {
      }
      const chLabel = (_c = channelFromPath()) == null ? void 0 : _c.label;
      return {
        id,
        contentId: id,
        href: target.targetUrl,
        targetUrl: target.targetUrl,
        sourceLabel: (chLabel || "剧集") + "专区剧集",
        text: title,
        name: (chLabel || "剧集") + "推荐",
        handle: "",
        avatar: "",
        photos: [],
        time: "专区推荐",
        nativeContent: true,
        linkCard: { href: target.targetUrl, title: "在 B 站打开剧集", domain: "B站原生播放页", img: cover },
        replyCount: ""
      };
    }
    function seasonCards() {
      if (!channelFromPath()) return [];
      const seen2 = /* @__PURE__ */ new Set(), out = [];
      for (const a of document.querySelectorAll('a[href*="/bangumi/play/"],a[href*="/bangumi/media/"]')) {
        if (a.closest(".im-chat-panel,.im-list-panel,.bili-header,#biliMainHeader")) continue;
        const data = seasonCardData(a);
        if (data && !seen2.has(data.id)) {
          seen2.add(data.id);
          out.push(a);
        }
      }
      return out;
    }
    function currentVideo() {
      var _a, _b, _c, _d, _e, _f;
      const target = parseVideoTarget(location.href);
      const id = target == null ? void 0 : target.contentId;
      const title = document.querySelector("h1.video-title, #viewbox_report h1");
      if (!id || !title) return null;
      const author = document.querySelector(".up-name, .staff-name");
      const profile = resolveSafeBilibiliUrl((author == null ? void 0 : author.href) || "", location.href);
      const retOrigin = readVideoReturnOrigin();
      return {
        id,
        contentId: id,
        href: target.targetUrl,
        targetUrl: target.targetUrl,
        part: target.part,
        startTime: target.startTime,
        hash: target.hash,
        sourceLabel: (retOrigin == null ? void 0 : retOrigin.fromRouteKind) === "search" ? "搜索结果" : "当前视频",
        text: title.getAttribute("title") || title.textContent.trim(),
        name: ((_a = author == null ? void 0 : author.textContent) == null ? void 0 : _a.trim()) || "UP主",
        handle: ((_b = profile.match(/\/([0-9]+)(?:\/|$)/)) == null ? void 0 : _b[1]) || "",
        profileHref: profile,
        avatar: safeImage(((_c = document.querySelector(".up-avatar img, .up-face img, .staff-face img")) == null ? void 0 : _c.src) || ""),
        time: text(document, ".pubdate-text"),
        photos: [],
        video: { hasVideo: true, poster: safeImage(((_d = document.querySelector('meta[property="og:image"]')) == null ? void 0 : _d.content) || "") },
        viewCount: text(document, ".view-text"),
        likeCount: text(document, ".video-like-info"),
        rtCount: text(document, ".video-fav-info"),
        replyCount: "",
        liked: (_e = document.querySelector(".video-like")) == null ? void 0 : _e.classList.contains("on"),
        retweeted: (_f = document.querySelector(".video-fav")) == null ? void 0 : _f.classList.contains("on")
      };
    }
    function allTweetArticles() {
      const cards = [...document.querySelectorAll(CARD)].filter((el) => !el.closest(".im-chat-panel,.im-list-panel"));
      const current = document.querySelector("#viewbox_report");
      return current && currentVideo() ? [current, ...cards] : [...cards, ...seasonCards()];
    }
    function activeSourceLabel() {
      const ch = channelFromPath();
      if (ch) return `${ch.label}专区`;
      if (routeKind() === "search") return "搜索结果";
      return "推荐流";
    }
    function extractTweet2(article) {
      return extractTweet(article, {
        getCurrentVideo: currentVideo,
        getSeasonCardData: seasonCardData,
        sourceLabel: activeSourceLabel()
      });
    }
    function findTweetArticle(id) {
      return allTweetArticles().find((n) => {
        var _a;
        return ((_a = extractTweet2(n)) == null ? void 0 : _a.id) === id;
      }) || null;
    }
    function accountState() {
      return readNativeAccountState(document);
    }
    function nativeProfilePath() {
      return accountState().profileUrl;
    }
    function nativeAvatarSrc() {
      return accountState().avatarSrc;
    }
    function nativeDisplayName() {
      return accountState().displayName;
    }
    const VIDEO_ORIGIN_KEY = "dingbili-video-origin-v1";
    function saveVideoReturnOrigin(target) {
      try {
        const payload = {
          chatId: chatIdFromRoute(),
          returnUrl: resolveSafeBilibiliUrl(location.href) || resolveChannelUrl(pinnedById(chatIdFromRoute())),
          fromRouteKind: routeKind(),
          contentId: (target == null ? void 0 : target.contentId) || "",
          targetUrl: (target == null ? void 0 : target.targetUrl) || "",
          part: (target == null ? void 0 : target.part) || "",
          startTime: (target == null ? void 0 : target.startTime) || "",
          hash: (target == null ? void 0 : target.hash) || ""
        };
        window.sessionStorage.setItem(VIDEO_ORIGIN_KEY, JSON.stringify(payload));
      } catch {
      }
    }
    function readVideoReturnOrigin() {
      try {
        const raw = window.sessionStorage.getItem(VIDEO_ORIGIN_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") return parsed;
        }
      } catch {
      }
      const refUrl = resolveSafeBilibiliUrl(document.referrer || "");
      if (refUrl) {
        try {
          const u = new URL(refUrl);
          if (u.hostname === "search.bilibili.com") {
            return { chatId: "search", returnUrl: u.href, fromRouteKind: "search" };
          }
          const ch = channelFromPath(u.pathname);
          if (ch) {
            return { chatId: ch.id, returnUrl: resolveChannelUrl(ch), fromRouteKind: "channel" };
          }
        } catch {
        }
      }
      return null;
    }
    function navigateX(path) {
      const safeUrl = resolveSafeBilibiliUrl(path, location.href);
      if (!safeUrl) {
        toast("目标链接无效或不在允许域名内");
        return false;
      }
      location.assign(safeUrl);
      return true;
    }
    function navigateSearch(keyword) {
      try {
        window.sessionStorage.removeItem("bilishu-im-feed-origin");
      } catch {
      }
      const url = buildSearchUrl(keyword, {
        sourceSkin: currentSkinId(),
        currentOrigin
      });
      if (!url) return false;
      return navigateX(url);
    }
    function openUserProfile(href, id) {
      const p = href || (/^\d+$/.test(id || "") ? "https://space.bilibili.com/" + id : "");
      if (!p) return false;
      return navigateX(p);
    }
    function nativeMode() {
      if (lifecycle) {
        lifecycle.enterNativeMode("native-mode");
        return;
      }
      setViewMode("native");
    }
    function clickNativeAccount() {
      return openNativeAccountEntry({
        doc: document,
        navigate: navigateX,
        onNativeMode: () => nativeMode()
      });
    }
    function clickNativeLogin() {
      return clickNativeAccount();
    }
    let batchFallbackTimer = 0;
    function clearBatchFallbackTimer() {
      if (batchFallbackTimer) {
        clearTimeout(batchFallbackTimer);
        batchFallbackTimer = 0;
      }
    }
    function refreshHomeFeed({ allowReloadFallback = false } = {}) {
      const btn = [...document.querySelectorAll("button")].find(
        (b) => !b.closest(SHELL_IGNORE_SELECTOR2) && b.textContent.replace(/\s+/g, "") === "换一换"
      );
      clearBatchFallbackTimer();
      const feedCol = document.querySelector(".im-feed-col");
      if (!btn) {
        if (allowReloadFallback) {
          location.reload();
          return;
        }
        toast("未检测到原生“换一换”按钮，可切回原版页面操作");
        if (feedCol && !feedCol.querySelector(".im-msg")) {
          feedCol.innerHTML = `<div class="im-chat-empty" data-batch-missing="1"><p>当前页面未提供原生换一换控件</p><div style="display:flex;gap:8px;justify-content:center;margin-top:8px;"><button type="button" class="im-guide-btn" data-act="refresh-reload">整页刷新</button><button type="button" class="im-guide-btn" data-act="refresh-native">切回原版页面</button></div></div>`;
        }
        return;
      }
      if (feedEngine.isBatchActive()) return;
      closeDetailDrawer();
      closeImVideoModal();
      seen.clear();
      feedEngine.startBatchRefresh(Date.now());
      if (feedCol) {
        feedCol.scrollTop = 0;
        feedCol.innerHTML = '<div class="im-chat-empty" data-batch-loading="1"><p>正在换一批推荐…</p></div>';
      }
      const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
      const setT = activeSessionScope ? activeSessionScope.setTimeout : window.setTimeout;
      batchFallbackTimer = setT(() => {
        batchFallbackTimer = 0;
        if (lifecycle && !lifecycle.isGenerationActive(reqGen)) return;
        if (!feedEngine.isBatchActive()) return;
        feedEngine.finishBatchRefresh({ timedOut: true });
        const col = document.querySelector(".im-feed-col");
        if (col && !col.querySelector(".im-msg")) {
          col.innerHTML = `<div class="im-chat-empty" data-batch-timeout="1"><p>未获取到新的推荐内容，请重试或查看原版页面</p><div style="display:flex;gap:8px;justify-content:center;margin-top:8px;"><button type="button" class="im-guide-btn" data-act="refresh-feed">重试换一换</button><button type="button" class="im-guide-btn" data-act="refresh-native">切回原版页面</button></div></div>`;
        }
      }, 4500);
      btn.click();
    }
    let lastLoad = 0;
    let userScrollLoadMoreAt = 0;
    function loadMoreFeed(fromUserScroll = false) {
      if (Date.now() - lastLoad < 900) return;
      lastLoad = Date.now();
      if (fromUserScroll) userScrollLoadMoreAt = lastLoad;
      window.scrollBy(0, Math.max(400, window.innerHeight * 0.8));
    }
    function badgeCount() {
      return "";
    }
    function deepAll(selector, root = document) {
      const found = [...root.querySelectorAll(selector)];
      for (const el of root.querySelectorAll("*")) if (el.shadowRoot) found.push(...deepAll(selector, el.shadowRoot));
      return found;
    }
    let activeImgModal = null;
    function openImImageModal(src, photos = []) {
      if (!src) return;
      closeImVideoModal();
      closeImImageModal();
      const list = Array.isArray(photos) && photos.length ? [...photos].filter(Boolean) : [src];
      let idx = list.indexOf(src);
      if (idx < 0) idx = 0;
      const multi = list.length > 1;
      let scale = 1;
      let rotate = 0;
      let isDragging = false;
      let startX = 0, startY = 0;
      let translateX = 0, translateY = 0;
      const modal = document.createElement("div");
      modal.className = "im-img-modal";
      modal.tabIndex = -1;
      modal.innerHTML = `
    <div class="im-img-modal-backdrop"></div>
    <div class="im-img-modal-toolbar">
      <button type="button" class="im-img-btn" data-action="zoom-in" title="放大">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
      </button>
      <button type="button" class="im-img-btn" data-action="zoom-out" title="缩小">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
      </button>
      <button type="button" class="im-img-btn" data-action="reset" title="还原">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="3"/></svg>
      </button>
      <button type="button" class="im-img-btn" data-action="rotate" title="旋转">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
      </button>
      <a href="${escapeHtml(list[idx])}" target="_blank" rel="noopener noreferrer" class="im-img-btn im-img-open" title="在新标签页打开原图">${ICONS.external}</a>
      ${multi ? `<span class="im-img-count"></span>` : ""}
      <button type="button" class="im-img-btn im-img-close" data-action="close" title="关闭 (Esc)">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    </div>
    <div class="im-img-modal-stage">
      ${multi ? `<button type="button" class="im-img-nav im-img-prev" title="上一张 (←)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>` : ""}
      <img class="im-img-modal-img" src="${escapeHtml(list[idx])}" alt="预览图片" draggable="false">
      ${multi ? `<button type="button" class="im-img-nav im-img-next" title="下一张 (→)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button>` : ""}
    </div>`;
      document.body.appendChild(modal);
      activeImgModal = modal;
      const img = modal.querySelector(".im-img-modal-img");
      const backdrop = modal.querySelector(".im-img-modal-backdrop");
      const stage = modal.querySelector(".im-img-modal-stage");
      function updateTransform(smooth = false) {
        if (!img) return;
        img.style.transition = smooth ? "transform 0.2s cubic-bezier(0.2, 0, 0.2, 1)" : "none";
        img.style.transform = `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale}) rotate(${rotate}deg)`;
        img.style.cursor = scale > 1.05 ? isDragging ? "grabbing" : "grab" : "zoom-in";
      }
      requestAnimationFrame(() => {
        modal.classList.add("is-active");
        updateTransform(true);
      });
      function close2() {
        if (activeImgModalClose === close2) activeImgModalClose = null;
        document.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        if (!modal.isConnected) {
          if (activeImgModal === modal) activeImgModal = null;
          return;
        }
        modal.classList.remove("is-active");
        modal.classList.add("is-closing");
        setTimeout(() => {
          modal.remove();
          if (activeImgModal === modal) activeImgModal = null;
        }, 200);
      }
      activeImgModalClose = close2;
      function onKeyDown(e) {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close2();
          return;
        }
        if (multi && img) {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            if (idx > 0) show(idx - 1);
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            if (idx < list.length - 1) show(idx + 1);
          }
        }
      }
      document.addEventListener("keydown", onKeyDown);
      modal.addEventListener("click", (e) => {
        const navBtn = e.target.closest(".im-img-nav");
        if (navBtn && multi) {
          const dir = navBtn.classList.contains("im-img-next") ? 1 : -1;
          const next = idx + dir;
          if (next >= 0 && next < list.length) show(next);
          return;
        }
        const btn = e.target.closest(".im-img-btn");
        if (btn) {
          const action = btn.dataset.action;
          if (action === "close") close2();
          else if (action === "zoom-in") {
            scale = Math.min(scale * 1.3, 5);
            updateTransform(true);
          } else if (action === "zoom-out") {
            scale = Math.max(scale / 1.3, 0.3);
            updateTransform(true);
          } else if (action === "reset") {
            scale = 1;
            translateX = 0;
            translateY = 0;
            rotate = 0;
            updateTransform(true);
          } else if (action === "rotate") {
            rotate = (rotate + 90) % 360;
            updateTransform(true);
          }
          return;
        }
        if (e.target === backdrop || e.target === stage) close2();
      });
      modal.addEventListener("wheel", (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 1.15 : 0.88;
        scale = Math.min(Math.max(scale * delta, 0.3), 6);
        updateTransform(false);
      }, { passive: false });
      img.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        isDragging = true;
        startX = e.clientX - translateX;
        startY = e.clientY - translateY;
        img.style.cursor = "grabbing";
      });
      function onMove(e) {
        if (!isDragging) return;
        translateX = e.clientX - startX;
        translateY = e.clientY - startY;
        updateTransform(false);
      }
      function onUp() {
        if (!isDragging) return;
        isDragging = false;
        updateTransform(false);
      }
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      img.addEventListener("dblclick", (e) => {
        e.preventDefault();
        if (scale > 1.2) {
          scale = 1;
          translateX = 0;
          translateY = 0;
        } else {
          scale = 2;
        }
        updateTransform(true);
      });
      function show(i, smooth = true) {
        idx = Math.max(0, Math.min(list.length - 1, i));
        if (img) img.src = list[idx];
        const open = modal.querySelector(".im-img-open");
        if (open) open.setAttribute("href", list[idx]);
        const count = modal.querySelector(".im-img-count");
        if (count) count.textContent = `${idx + 1} / ${list.length}`;
        const prev = modal.querySelector(".im-img-prev");
        const next = modal.querySelector(".im-img-next");
        if (prev) prev.disabled = idx === 0;
        if (next) next.disabled = idx === list.length - 1;
        scale = 1;
        rotate = 0;
        translateX = 0;
        translateY = 0;
        updateTransform(smooth);
      }
      if (multi) show(idx, false);
    }
    function closeImImageModal() {
      if (activeImgModalClose) {
        const fn = activeImgModalClose;
        activeImgModalClose = null;
        fn();
      }
      if (activeImgModal) {
        activeImgModal.remove();
        activeImgModal = null;
      }
    }
    let activeVideoModal = null;
    let parkedVideo = null;
    const playerBorrow = createPlayerBorrowManager({ doc: document, win: window });
    function restoreParkedVideo() {
      var _a;
      playerBorrow.release({ pauseMedia: true, reason: "restore-parked-video" });
      if (!parkedVideo) return;
      const { host, parent, next, style } = parkedVideo;
      parkedVideo = null;
      try {
        (_a = host.querySelector("video")) == null ? void 0 : _a.pause();
        host.classList.remove("xim-video-lifted", "xim-video-inline");
        if (style == null) host.removeAttribute("style");
        else host.setAttribute("style", style);
        if (parent == null ? void 0 : parent.isConnected) {
          parent.insertBefore(host, (next == null ? void 0 : next.parentNode) === parent ? next : null);
        } else if (host.isConnected) {
          host.remove();
        }
      } catch {
      }
    }
    function closeImVideoModal() {
      if (activeVideoModalClose) {
        const fn = activeVideoModalClose;
        activeVideoModalClose = null;
        fn();
      }
      restoreParkedVideo();
      if (activeVideoModal) {
        activeVideoModal.remove();
        activeVideoModal = null;
      }
    }
    function bindHoverControls(host, vid) {
      if (vid.__ximHover) return;
      vid.__ximHover = true;
      vid.controls = false;
      let timer2 = 0;
      host.addEventListener("mouseenter", () => {
        window.clearTimeout(timer2);
        vid.controls = true;
      });
      host.addEventListener("mouseleave", () => {
        window.clearTimeout(timer2);
        timer2 = window.setTimeout(() => {
          vid.controls = false;
        }, 500);
      });
    }
    function playNativeHost(host, hoverControls = false) {
      var _a, _b;
      if (host.id === "bilibili-player") {
        (_b = (_a = host.querySelector("video")) == null ? void 0 : _a.play()) == null ? void 0 : _b.catch(() => {
        });
        return;
      }
      const vid = host.querySelector("video");
      if (vid) {
        vid.playsInline = true;
        vid.setAttribute("playsinline", "");
        if (hoverControls) bindHoverControls(host, vid);
        else vid.controls = true;
      }
      const tryPlay = () => {
        var _a2;
        return (_a2 = vid == null ? void 0 : vid.play) == null ? void 0 : _a2.call(vid).catch(() => {
        });
      };
      tryPlay();
      const btn = host.querySelector(
        '[aria-label="Play"], [aria-label="Play video"], [aria-label="Play Gif"], [aria-label="播放"], [aria-label="播放视频"], [aria-label="播放 Gif"], [data-testid="play"]'
      );
      if (btn) btn.click();
      else if (vid && vid.paused) host.click();
      setTimeout(tryPlay, 80);
    }
    function waitForNativeVideo(root, ms = 2500) {
      return new Promise((resolve) => {
        const t0 = Date.now();
        const tick = () => {
          const vid = root == null ? void 0 : root.querySelector("video");
          if (vid && (vid.currentSrc || vid.src || vid.readyState >= 1)) {
            resolve(vid);
            return;
          }
          if (Date.now() - t0 > ms) {
            resolve(vid || null);
            return;
          }
          requestAnimationFrame(tick);
        };
        tick();
      });
    }
    function liftHostInto(stage, host, inline, hoverControls = false) {
      if (!host) return false;
      if (host === stage || stage.contains(host) || host.contains(stage)) {
        stage.classList.add("is-playing");
        const v = stage.querySelector("video");
        if (v) {
          bindHoverControls(stage, v);
          v.play().catch(() => {
          });
        }
        return true;
      }
      if (!host.isConnected) return false;
      restoreParkedVideo();
      parkedVideo = {
        host,
        parent: host.parentNode,
        next: host.nextSibling,
        style: host.getAttribute("style")
      };
      host.classList.add("xim-video-lifted");
      if (inline) host.classList.add("xim-video-inline");
      host.style.cssText = inline ? "position:absolute;inset:0;width:100%;height:100%;opacity:1;pointer-events:auto;background:#000;" : "position:relative;width:min(960px,92vw);max-height:80vh;opacity:1;pointer-events:auto;background:#000;";
      stage.classList.add("is-playing");
      stage.innerHTML = "";
      stage.appendChild(host);
      playNativeHost(host, hoverControls);
      return true;
    }
    const cleanVideoUrl = (u) => u && typeof u === "string" && !u.startsWith("blob:") ? u : "";
    async function playInlineVideo(container, { src = "", poster = "", tweetId = "", href = "" } = {}) {
      if (!container) return;
      if (container.__ximBusy) return;
      container.__ximBusy = true;
      try {
        await doPlayInlineVideo(container, { src, poster, tweetId, href });
      } finally {
        container.__ximBusy = false;
      }
    }
    async function doPlayInlineVideo(container, { src = "", poster = "", tweetId = "", href = "" }) {
      var _a;
      const rawTargetHref = href || (tweetId ? `https://www.bilibili.com/video/${tweetId}/` : "");
      const target = rawTargetHref ? parseVideoTarget(rawTargetHref) : null;
      if (!target) {
        toast("视频链接无效，请在原版页面查看");
        return;
      }
      if (!isSamePlaybackTarget(location.href, target.targetUrl)) {
        saveVideoReturnOrigin(target);
        navigateX(target.targetUrl);
        return;
      }
      const resolvedId = target.contentId || tweetId;
      if (resolvedId === ((_a = currentVideo()) == null ? void 0 : _a.id)) {
        const playBtn2 = container.querySelector(".im-video-play");
        if (activeVideoModal || parkedVideo) closeImVideoModal();
        playerBorrow.reconcileReplacement();
        const firstTry = playerBorrow.borrow(container, {
          targetUrl: target.targetUrl,
          contentId: resolvedId,
          autoPlay: true
        });
        if (firstTry.ok) {
          const fbBar = container.parentElement?.querySelector(".im-player-fallback-bar");
          fbBar?.remove();
          return;
        }
        if (firstTry.reason === "player-host-missing") {
          const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
          playBtn2?.setAttribute("hidden", "");
          const lateHost = await playerBorrow.waitForHost({
            timeoutMs: 2500,
            sessionScope: activeSessionScope,
            isActive: () => container.isConnected && (!lifecycle || lifecycle.isGenerationActive(reqGen)) && isSamePlaybackTarget(location.href, target.targetUrl)
          });
          if (!container.isConnected || lifecycle && !lifecycle.isGenerationActive(reqGen) || !isSamePlaybackTarget(location.href, target.targetUrl)) {
            return;
          }
          if (lateHost) {
            const retryBorrow = playerBorrow.borrow(container, {
              targetUrl: target.targetUrl,
              contentId: resolvedId,
              autoPlay: true
            });
            if (retryBorrow.ok) {
              const fbBar = container.parentElement?.querySelector(".im-player-fallback-bar");
              fbBar?.remove();
              return;
            }
          }
          playBtn2?.removeAttribute("hidden");
          const hostWrap = container.parentElement;
          if (hostWrap && !hostWrap.querySelector(".im-player-fallback-bar")) {
            hostWrap.insertAdjacentHTML(
              "beforeend",
              '<div class="im-player-fallback-bar"><span>原站播放器未就绪，可在原版页面播放</span><button type="button" data-act="player-native-fallback">原版播放</button></div>'
            );
          }
          toast("原站播放器尚未就绪，可点击原版播放");
          return;
        }
        return;
      }
      if (container.classList.contains("is-playing")) {
        const v = container.querySelector("video");
        if (v) {
          if (v.paused) v.play().catch(() => {
          });
          else v.pause();
          return;
        }
        container.classList.remove("is-playing");
      }
      closeImVideoModal();
      const article = findTweetArticle(tweetId);
      let vid = null;
      if (article) {
        vid = await waitForNativeVideo(article, 2800);
      }
      const playable = cleanVideoUrl(src) || cleanVideoUrl(vid == null ? void 0 : vid.currentSrc) || cleanVideoUrl(vid == null ? void 0 : vid.src) || "";
      const playBtn = container.querySelector(".im-video-play");
      playBtn == null ? void 0 : playBtn.setAttribute("hidden", "");
      if (vid) {
        const host = vid.closest('[data-testid="videoPlayer"], [data-testid="videoComponent"]') || vid.parentElement || vid;
        if (liftHostInto(container, host, true, true)) return;
        container.classList.remove("is-playing");
      }
      if (playable) {
        restoreParkedVideo();
        const v = document.createElement("video");
        v.autoplay = true;
        v.playsInline = true;
        v.setAttribute("playsinline", "");
        if (poster) v.poster = poster;
        v.src = playable;
        container.innerHTML = "";
        container.appendChild(v);
        container.classList.add("is-playing");
        bindHoverControls(container, v);
        return;
      }
      playBtn == null ? void 0 : playBtn.removeAttribute("hidden");
    }
    async function openImVideoModal({ src = "", poster = "", tweetId = "" } = {}) {
      closeImImageModal();
      closeImVideoModal();
      const article = findTweetArticle(tweetId);
      const marked = tweetId ? document.querySelector(`[data-xim-video="${tweetId}"]`) : null;
      let host = marked || (article == null ? void 0 : article.querySelector('[data-testid="videoPlayer"], [data-testid="videoComponent"]')) || null;
      const nativeVid = (host == null ? void 0 : host.querySelector("video")) || (article == null ? void 0 : article.querySelector("video"));
      const playable = cleanVideoUrl(src) || cleanVideoUrl(nativeVid == null ? void 0 : nativeVid.currentSrc) || cleanVideoUrl(nativeVid == null ? void 0 : nativeVid.src) || "";
      const modal = document.createElement("div");
      modal.className = "im-img-modal im-video-modal";
      modal.tabIndex = -1;
      modal.innerHTML = `
    <div class="im-img-modal-backdrop"></div>
    <div class="im-img-modal-toolbar">
      <button type="button" class="im-img-btn im-img-close" data-action="close" title="关闭 (Esc)">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    </div>
    <div class="im-img-modal-stage"></div>`;
      const stage = modal.querySelector(".im-img-modal-stage");
      if (poster && !playable) {
        const img = document.createElement("img");
        img.className = "im-video-modal-el";
        img.src = poster;
        img.alt = "视频加载中";
        stage.appendChild(img);
      }
      document.body.appendChild(modal);
      activeVideoModal = modal;
      requestAnimationFrame(() => modal.classList.add("is-active"));
      function close2() {
        if (activeVideoModalClose === close2) activeVideoModalClose = null;
        document.removeEventListener("keydown", onKeyDown);
        restoreParkedVideo();
        if (!modal.isConnected) {
          if (activeVideoModal === modal) activeVideoModal = null;
          return;
        }
        modal.classList.remove("is-active");
        modal.classList.add("is-closing");
        setTimeout(() => {
          modal.remove();
          if (activeVideoModal === modal) activeVideoModal = null;
        }, 200);
      }
      activeVideoModalClose = close2;
      function onKeyDown(e) {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close2();
        }
      }
      document.addEventListener("keydown", onKeyDown);
      modal.addEventListener("click", (e) => {
        if (e.target.closest("[data-action='close']") || e.target === modal.querySelector(".im-img-modal-backdrop")) close2();
      });
      const vid = await waitForNativeVideo(article || host, 2800);
      if (activeVideoModal !== modal) return;
      if (vid) {
        host = vid.closest('[data-testid="videoPlayer"], [data-testid="videoComponent"]') || vid.parentElement || host;
        if (host && liftHostInto(stage, host)) return;
        vid.controls = true;
        vid.autoplay = true;
        vid.muted = false;
        vid.classList.add("im-video-modal-el");
        stage.innerHTML = "";
        stage.appendChild(vid);
        vid.play().catch(() => {
        });
        return;
      }
      if (playable) {
        const v = document.createElement("video");
        v.className = "im-video-modal-el";
        v.controls = true;
        v.autoplay = true;
        v.playsInline = true;
        v.setAttribute("playsinline", "");
        if (poster) v.poster = poster;
        v.src = playable;
        stage.innerHTML = "";
        stage.appendChild(v);
        return;
      }
      if (!stage.childElementCount) {
        stage.innerHTML = `<div class="im-video-miss">视频未就绪，请再点一次</div>`;
      }
    }
    let active$1 = null;
    function changed() {
      document.dispatchEvent(new Event("bilishu-colleague-change"));
    }
    function activeColleagueId() {
      return (active$1 == null ? void 0 : active$1.pane.isConnected) ? active$1.id : "";
    }
    function syncColleagueIsolation() {
      if (!(active$1 == null ? void 0 : active$1.pane.isConnected)) return;
      for (const el of active$1.pane.parentElement.children) {
        if (el === active$1.pane) continue;
        if (!active$1.inert.some(([old]) => old === el)) active$1.inert.push([el, el.inert]);
        el.inert = true;
      }
    }
    function closeColleagueChat({ restoreFocus = false } = {}) {
      if (!active$1) return;
      const old = active$1;
      active$1 = null;
      old.pane.remove();
      for (const [el, inert] of old.inert) if (el.isConnected) el.inert = inert;
      if (restoreFocus && viewportLayout?.getState?.().isNarrow) {
        viewportLayout.returnToList();
      }
      changed();
      if (restoreFocus) {
        const row = document.querySelector(`.im-list-body .im-conv[data-id="${CSS.escape(String(old.id))}"]`);
        const target = row && row.offsetParent !== null && row || old.originFocus?.isConnected && old.originFocus.offsetParent !== null && old.originFocus || document.querySelector(".im-list-body .im-conv.active");
        if (target && typeof target.focus === "function") {
          try {
            target.focus({ preventScroll: true });
          } catch {
            target.focus();
          }
        }
      }
    }
    function formatStorageDegradeReason(reason) {
      if (reason === "quota-exceeded") return "存储配额已满";
      if (reason === "storage-unavailable") return "浏览器存储不可用";
      if (reason === "storage-write-failed") return "本地写入失败";
      if (reason === "storage-read-failed") return "本地读取失败";
      return reason || "本地存储不可用";
    }
    function renderColleagueStorageBanner(pane, status) {
      const banner = pane.querySelector(".im-colleague-storage-banner");
      const note = pane.querySelector(".im-colleague-compose small");
      const isMemoryOnly = Boolean(status && status.status === "memory-only");
      if (banner) {
        banner.dataset.storageStatus = isMemoryOnly ? "memory-only" : "persisted";
        if (isMemoryOnly) {
          banner.hidden = false;
          banner.dataset.storageReason = status.reason || "storage-unavailable";
          banner.textContent = `本地存储降级（${formatStorageDegradeReason(status.reason)}）：当前聊天记录仅在本次页面内存可见，刷新或重启后无法恢复，不会发送至 B 站。`;
        } else {
          banner.hidden = true;
          banner.removeAttribute("data-storage-reason");
          banner.textContent = "";
        }
      }
      if (note) {
        note.textContent = isMemoryOnly ? "本地模拟 · 仅本次内存可见（存储降级，不触发原站写入）" : "本地模拟会话 · 仅保存在当前浏览器与站点，不触发原站写入";
      }
    }
    function colleagueRow({ id = "", name, text: text2, time, self = false, isPreset = false }) {
      const badge = '<span class="im-local-badge" data-local-simulated="1">本地模拟</span>';
      const authorMeta = self ? `${badge}${escapeHtml(name)} <time>${escapeHtml(time)}</time>` : `${escapeHtml(name)} <time>${escapeHtml(time)}</time>${badge}`;
      return `<div class="im-colleague-message${self ? " me" : ""}" data-local-simulated="1"${isPreset ? ' data-preset="1"' : ' data-source="local-simulated"'} data-msg-id="${escapeHtml(id)}">${personAvatarHtml("im-msg-avatar", name, "", name, true)}<div><div class="im-colleague-author">${authorMeta}</div><div class="im-colleague-bubble">${escapeHtml(text2).replace(/\n/g, "<br>")}</div></div></div>`;
    }
    function openColleagueChat(id) {
      const data = COLLEAGUES.find((c) => c.id === id), panel = document.querySelector(".im-chat-panel");
      if (!data || !panel) return;
      if ((active$1 == null ? void 0 : active$1.id) === id) return;
      const originFocus2 = document.activeElement;
      closeColleagueChat({ restoreFocus: false });
      if (activeVideoModal) closeImVideoModal();
      viewportLayout?.openConversation(id, { triggerId: id, kind: "colleague" });
      const pane = document.createElement("section");
      pane.className = "im-colleague-view";
      pane.dataset.id = id;
      pane.dataset.localSimulated = "1";
      pane.setAttribute("aria-label", data.name);
      pane.innerHTML = `<header><div>${personAvatarHtml("im-msg-avatar", data.author, "", id, true)}<strong>${escapeHtml(displayTitle(id, data.name))}</strong><span class="im-local-badge" data-local-simulated="1">本地模拟</span></div><button type="button" class="im-colleague-close" aria-label="返回视频会话">×</button></header><div class="im-colleague-storage-banner" role="status" data-storage-status="persisted" hidden></div><div class="im-colleague-history"></div><form class="im-colleague-compose"><textarea aria-label="本地会话输入" placeholder="发送给 ${escapeHtml(data.name)}"></textarea><div><small>本地模拟会话 · 仅保存在当前浏览器与站点，不触发原站写入</small><button type="submit">发送</button></div></form>`;
      const inert = [...panel.children].map((el) => [el, el.inert]);
      inert.forEach(([el]) => {
        el.inert = true;
      });
      panel.append(pane);
      let imeComposing = false;
      function render() {
        const body = pane.querySelector(".im-colleague-history");
        const userMsgs = virtualChatStore.getMessages(id);
        const storageStatus = virtualChatStore.getStorageStatus(id);
        const presetHtml = colleagueRow({
          id: `preset:${id}`,
          name: data.author,
          text: data.text,
          time: data.time,
          self: false,
          isPreset: true
        });
        const userHtml = userMsgs.map(
          (m) => colleagueRow({
            id: m.id,
            name: "我",
            text: m.text,
            time: m.time,
            self: true,
            isPreset: false
          })
        ).join("");
        body.innerHTML = presetHtml + userHtml;
        body.scrollTop = body.scrollHeight;
        renderColleagueStorageBanner(pane, storageStatus);
      }
      active$1 = { id, pane, inert, render, originFocus: originFocus2 };
      pane.querySelector(".im-colleague-close").onclick = () => closeColleagueChat({ restoreFocus: true });
      pane.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          closeColleagueChat({ restoreFocus: true });
        }
      });
      const textarea = pane.querySelector("textarea");
      textarea.addEventListener("compositionstart", () => {
        imeComposing = true;
      });
      textarea.addEventListener("compositionend", () => {
        imeComposing = false;
      });
      textarea.addEventListener("blur", () => {
        imeComposing = false;
      });
      pane.querySelector("form").onsubmit = (e) => {
        e.preventDefault();
        if (imeComposing) return;
        const text2 = textarea.value;
        if (!text2.trim()) return;
        const res = virtualChatStore.appendMessage(id, text2);
        if (!res.ok) return;
        localSendCount += 1;
        lastLocalSendResult = {
          chatId: id,
          persisted: res.persisted,
          storageStatus: res.storageStatus,
          reason: res.reason,
          truncated: res.truncated,
          evictedCount: res.evictedCount,
          messageCount: res.messages.length
        };
        textarea.value = "";
        render();
        changed();
      };
      textarea.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          if (imeComposing || e.isComposing || e.keyCode === 229) {
            return;
          }
          e.preventDefault();
          pane.querySelector("form").requestSubmit();
        }
      });
      render();
      changed();
      textarea.focus();
    }
    function skinCss() {
      const id = currentSkinId();
      const s = SKINS[id] || SKINS[DEFAULT_SKIN_ID2];
      const themeObj = activeRegistry?.getTheme?.(id);
      const themeCss = buildThemeCss(themeObj || { id, layout: s }, {
        rootClass: ROOT_CLASS,
        darkClass: DARK_CLASS,
        lockClass: LOCK_CLASS
      });
      const hostCss = activeSiteAdapter?.getHostCss?.() || getBilibiliHostCss();
      return `${themeCss}
${hostCss}`;
    }
    const listeners = [];
    function onColorThemeChange(fn) {
      listeners.push(fn);
    }
    function getColorTheme() {
      return prefs.getColorTheme();
    }
    function setColorTheme(v) {
      prefs.setColorTheme(v);
      applyColorMode();
    }
    function toggleColorTheme() {
      const cur = getColorTheme();
      setColorTheme(cur === "auto" ? "dark" : cur === "dark" ? "light" : "auto");
    }
    function systemDark() {
      var _a;
      return ((_a = window.matchMedia) == null ? void 0 : _a.call(window, "(prefers-color-scheme: dark)").matches) ?? false;
    }
    function isDarkEffective() {
      const t = getColorTheme();
      if (t === "dark") return true;
      if (t === "light") return false;
      return systemDark();
    }
    function applyColorMode() {
      const html = document.documentElement;
      if (!html) return;
      if (getViewMode() !== "im" || routeKind() === "other") return;
      const dark = isDarkEffective();
      ownership.toggleRootClass(DARK_CLASS, dark);
      ownership.setRootAttr("data-xim-dark", dark ? "1" : "0");
      ownership.setRootColorScheme(dark ? "dark" : "light");
      ownership.addRootClass(ROOT_CLASS);
      for (const fn of listeners) fn();
    }
    let observer = null;
    function svgHref(skin) {
      const themeObj = activeRegistry?.getTheme?.(skin);
      return themeObj ? themeObj.getFaviconHref() : svgFaviconHref(SKINS[skin] || SKINS[DEFAULT_SKIN_ID2]);
    }
    function makeFavicon() {
      const head = document.head;
      if (!head || ownership.isApplyingFavicon) return;
      const href = svgHref(currentSkinId());
      ownership.applyFavicon(href, { injectedId: FAVICON_ID });
      if (!observer) {
        observer = new MutationObserver(() => {
          if (ownership.isApplyingFavicon) return;
          ownership.notifyHostTitleMutation();
          if (document.getElementById(STYLE_ID)) makeFavicon();
        });
        observer.observe(head, { childList: true, subtree: true, attributes: true, attributeFilter: ["href", "id"] });
        activeSessionScope?.addObserver(observer);
      }
    }
    function removeFavicon() {
      observer == null ? void 0 : observer.disconnect();
      observer = null;
      ownership.restoreFavicons();
    }
    let entryChecked = false;
    function chatIdFromRoute() {
      if (!entryChecked) {
        entryChecked = true;
        try {
          if (new URL(document.referrer).hostname === "search.bilibili.com") window.sessionStorage.removeItem("bilishu-im-feed-origin");
        } catch {
        }
      }
      const channel = channelFromPath(), kind = routeKind();
      if (channel) {
        try {
          window.sessionStorage.setItem("bilishu-im-feed-origin", channel.id);
        } catch {
        }
        return channel.id;
      }
      if (kind === "note") {
        try {
          const id = window.sessionStorage.getItem("bilishu-im-feed-origin");
          if (PINNED.some((p) => p.id === id)) return id;
        } catch {
        }
        return "explore";
      }
      if (kind === "search") {
        try {
          window.sessionStorage.removeItem("bilishu-im-feed-origin");
        } catch {
        }
        return "search";
      }
      if (kind === "explore") try {
        window.sessionStorage.setItem("bilishu-im-feed-origin", "explore");
      } catch {
      }
      return "explore";
    }
    function pinnedById(id) {
      return PINNED.find((p) => p.id === id) || PINNED[0];
    }
    function scheduleResetChatMessages(delays = [600, 1500]) {
      const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
      const setT = activeSessionScope ? activeSessionScope.setTimeout : window.setTimeout;
      for (const ms of delays) {
        setT(() => {
          if (lifecycle && !lifecycle.isGenerationActive(reqGen)) return;
          resetChatMessages();
        }, ms);
      }
    }
    let activeShadowScanHost = null;
    function toUiComment(rec, { includeSubSummary = false } = {}) {
      if (!rec) return null;
      const subReplies = Array.isArray(rec.subReplies) ? rec.subReplies.map((s) => toUiComment(s)) : [];
      const subPagination = rec.subPagination || null;
      const subLabel = subPagination ? formatPaginationLabel(subPagination, { unit: "条回复" }) : "";
      return {
        id: rec.commentKey,
        commentKey: rec.commentKey,
        rpid: rec.rpid || "",
        rootRpid: rec.rootRpid || "",
        parentRpid: rec.parentRpid || "",
        floorIndex: rec.floorIndex,
        replyIndex: rec.replyIndex,
        identityConfidence: rec.identityConfidence || "host-only",
        recycled: Boolean(rec.recycled),
        domConnected: Boolean(rec.domConnected),
        name: rec.authorName,
        handle: rec.authorHandle || "",
        profileHref: rec.profileHref || "",
        avatar: rec.avatar || "",
        time: rec.time || "",
        text: rec.bodyText || rec.contentText || "",
        contentText: rec.contentText || "",
        photos: [...rec.images || []],
        emojis: [...rec.emojis || []],
        historicalQuote: rec.historicalQuote ? { ...rec.historicalQuote } : null,
        isComment: true,
        isRoot: Boolean(rec.isRoot),
        replies: subReplies,
        subPagination,
        subPaginationLabel: subLabel,
        replyCount: subPagination ? String(subPagination.knownTotal !== null ? subPagination.knownTotal : subPagination.loadedCount) : String(subReplies.length),
        replyCountKnown: subPagination ? subPagination.knownTotal !== null : false,
        hasMore: Boolean(subPagination && subPagination.hasMore),
        showRepliesLink: includeSubSummary && Boolean(
          subReplies.length > 0 || subPagination && subPagination.hasMore || subPagination && subPagination.knownTotal !== null && subPagination.knownTotal > 0 || subPagination && (subPagination.status === "error" || subPagination.status === "timeout")
        )
      };
    }
    function handleEditorPublishEvent(ev) {
      if (!ev || delegatingPublishFromManager) return;
      if (ev.stage === "blocked") {
        lastObservedPublishResult = {
          enteredEditor: true,
          clickedNativeAction: false,
          siteConfirmedPublish: "blocked",
          targetRpid: String(ev.targetRpid || ""),
          isTopLevel: Boolean(ev.isTopLevel),
          callbackCount: 0,
          reason: ev.reason || "editor-send-blocked"
        };
        commentEditor.setPublishStatus(lastObservedPublishResult);
        return;
      }
      if (ev.stage === "delegated") {
        publicWriteCount += 1;
        const rawStatus = String(ev.hostStatus || "").trim();
        let siteConfirmedPublish = "pending";
        if (rawStatus === "confirmed") siteConfirmedPublish = "confirmed";
        else if (rawStatus === "rejected") siteConfirmedPublish = "rejected";
        else if (rawStatus === "failed" || rawStatus === "error") siteConfirmedPublish = "failed";
        const reason = ev.hostReason || (siteConfirmedPublish === "confirmed" ? "host-status-confirmed" : siteConfirmedPublish === "pending" ? "awaiting-site-confirmation" : rawStatus);
        lastObservedPublishResult = {
          enteredEditor: true,
          clickedNativeAction: true,
          siteConfirmedPublish,
          targetRpid: String(ev.targetRpid || ""),
          isTopLevel: Boolean(ev.isTopLevel),
          callbackCount: 1,
          reason
        };
        commentEditor.setPublishStatus(lastObservedPublishResult);
        return;
      }
      if (ev.stage === "status-update" && lastObservedPublishResult && lastObservedPublishResult.clickedNativeAction) {
        const rawStatus = String(ev.hostStatus || "").trim();
        let nextPhase = lastObservedPublishResult.siteConfirmedPublish;
        if (rawStatus === "confirmed") nextPhase = "confirmed";
        else if (rawStatus === "rejected") nextPhase = "rejected";
        else if (rawStatus === "failed" || rawStatus === "error") nextPhase = "failed";
        else if (rawStatus === "pending") nextPhase = "pending";
        lastObservedPublishResult = {
          ...lastObservedPublishResult,
          siteConfirmedPublish: nextPhase,
          reason: ev.hostReason || lastObservedPublishResult.reason
        };
        commentEditor.setPublishStatus(lastObservedPublishResult);
      }
    }
    async function handleEditorPublishRetry() {
      delegatingPublishFromManager = true;
      try {
        const res = await commentsManager.submitPublicComment({ editorController: commentEditor });
        if (res.clickedNativeAction) {
          publicWriteCount += 1;
        }
        lastObservedPublishResult = res;
        commentEditor.setPublishStatus(res);
        return res;
      } finally {
        delegatingPublishFromManager = false;
      }
    }
    const commentEditor = createNativeCommentEditorController({
      doc: document,
      win: window,
      deepAll,
      onNativeFallback: () => nativeMode(),
      onCancelReply: () => {
        lastObservedPublishResult = null;
        commentEditor.setPublishStatus(null);
        return commentsManager.cancelReplyTarget({ editorController: commentEditor });
      },
      onPublishEvent: handleEditorPublishEvent,
      onPublishRetry: handleEditorPublishRetry
    });
    const commentsManager = createCommentsManager({
      doc: document,
      win: window,
      deepQueryAll: deepAll,
      editorController: commentEditor,
      getHost: () => document.querySelector("bili-comments")
    });
    function syncCommentsVideoScope({ preserveCache = true } = {}) {
      const vid = (statusInfo() == null ? void 0 : statusInfo().id) || (currentVideo() == null ? void 0 : currentVideo().id) || "";
      const cur = commentsManager.getTokens().activeVideoId;
      if (vid !== cur) {
        commentsManager.setActiveVideo(vid, { editorController: commentEditor, preserveCache });
        lastObservedPublishResult = null;
        commentEditor.setPublishStatus(null);
      }
      return vid;
    }
    function harvestCommentThreads(targetVideoId = "") {
      const vid = targetVideoId || syncCommentsVideoScope({ preserveCache: true });
      if (!vid) return [];
      if (commentsManager.getTokens().activeVideoId !== vid) {
        commentsManager.setActiveVideo(vid, { editorController: commentEditor, preserveCache: true });
      }
      const scan = commentsManager.scanComments({ videoId: vid });
      if (scan.stale) return [];
      return (scan.roots || []).map((r) => toUiComment(r, { includeSubSummary: true }));
    }
    function getCommentThread(id) {
      const vid = syncCommentsVideoScope({ preserveCache: true });
      if (!vid) return null;
      commentsManager.scanComments({ videoId: vid });
      const thread = commentsManager.getThread(id, vid);
      if (!thread || !thread.root) return null;
      const uiRoot = toUiComment(
        { ...thread.root, subReplies: thread.replies, subPagination: thread.pagination },
        { includeSubSummary: true }
      );
      uiRoot.subPaginationLabel = thread.paginationLabel;
      return uiRoot;
    }
    function pinFromNoteObject(note) {
      return note;
    }
    function getCachedNoteFromState(id) {
      var _a;
      return ((_a = currentVideo()) == null ? void 0 : _a.id) === id ? currentVideo() : allTweetArticles().map(extractTweet2).find((t) => (t == null ? void 0 : t.id) === id);
    }
    function collectNoteComments(id) {
      var _a;
      const curId = (_a = currentVideo()) == null ? void 0 : _a.id;
      if (!id || curId !== id) return [];
      return harvestCommentThreads(id);
    }
    async function fetchTweetDetail(id) {
      const pin = getCachedNoteFromState(id);
      if (!pin) return null;
      return { pin, replies: collectNoteComments(id), commentsPending: false, commentsPaging: false };
    }
    function renderRootPaginationHtml(mainPg) {
      const pg = mainPg || commentsManager.getRootPaginationState();
      const label = formatPaginationLabel(pg, { unit: "条评论" });
      let statusText = "";
      if (pg.status === "loading") statusText = "正在加载更多主楼评论…";
      else if (pg.status === "done") statusText = "已加载全部主楼评论";
      else if (pg.status === "timeout") statusText = "主楼评论加载超时，已保留已加载内容，请重试";
      else if (pg.status === "error") statusText = `主楼评论加载失败${pg.errorReason ? `（${pg.errorReason}）` : ""}，已保留已加载内容，请重试`;
      else if (pg.hasMore === false) statusText = "没有更多主楼评论";
      let btnHtml = "";
      if (pg.status === "loading") {
        btnHtml = '<button type="button" class="im-pagination-btn im-root-more-btn" data-comment-action="load-more-root" disabled>加载中…</button>';
      } else if (pg.status === "error" || pg.status === "timeout") {
        btnHtml = '<button type="button" class="im-pagination-btn im-root-retry-btn" data-comment-action="retry-root">重试加载评论</button>';
      } else if (pg.status !== "done" && pg.hasMore !== false) {
        btnHtml = '<button type="button" class="im-pagination-btn im-root-more-btn" data-comment-action="load-more-root">加载更多评论</button>';
      }
      return `<div class="im-comments-pagination" data-pagination-level="main" data-pagination-status="${escapeHtml(pg.status)}" data-loaded-count="${pg.loadedCount}" data-known-total="${pg.knownTotal === null ? "" : escapeHtml(String(pg.knownTotal))}" data-has-more="${pg.hasMore === null ? "unknown" : String(pg.hasMore)}" data-action-count="${pg.actionCount}" data-retry-count="${pg.retryCount}"><div class="im-pagination-meta"><span class="im-pagination-label">${escapeHtml(label)}</span>${statusText ? `<span class="im-pagination-status" role="status">${escapeHtml(statusText)}</span>` : '<span class="im-pagination-status" role="status"></span>'}</div>${btnHtml}</div>`;
    }
    function updateRootPaginationBar() {
      const bar = detailView == null ? void 0 : detailView.querySelector(".im-comments-pagination");
      if (!bar) return;
      bar.outerHTML = renderRootPaginationHtml(commentsManager.getRootPaginationState());
    }
    async function requestLoadMoreRoot({ isRetry = false } = {}) {
      const vid = (lastThreadDetail == null ? void 0 : lastThreadDetail.id) || (statusInfo() == null ? void 0 : statusInfo().id) || "";
      if (!vid) return { ok: false, stale: false, actionTriggered: false, reason: "no-active-video" };
      syncCommentsVideoScope({ preserveCache: true });
      commentsManager.scanComments({ videoId: vid });
      const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
      const tokens = commentsManager.getTokens();
      const task = isRetry ? commentsManager.retryRoot() : commentsManager.loadMoreRoot();
      updateRootPaginationBar();
      const res = await task;
      if (lifecycle && !lifecycle.isGenerationActive(reqGen) || !commentsManager.isTokenCurrent(tokens) || res.stale) {
        return res;
      }
      const refreshed = commentsManager.getComments(vid).map((r) => toUiComment(r, { includeSubSummary: true }));
      if (lastThreadDetail && lastThreadDetail.id === vid && lastThreadDetail.detail) {
        lastThreadDetail.detail.replies = refreshed;
        renderDetailThread(lastThreadDetail.detail);
      } else {
        updateRootPaginationBar();
      }
      return res;
    }
    async function loadMoreComments(id) {
      const res = await requestLoadMoreRoot({ isRetry: false });
      if (res && res.stale) return [];
      return collectNoteComments(id);
    }
    async function expandAllComments() {
      const pg = commentsManager.getRootPaginationState();
      const isRetry = pg.status === "error" || pg.status === "timeout";
      return requestLoadMoreRoot({ isRetry });
    }
    function downloadNoteCommentsAsTxt(pin, replies) {
      const blob = new Blob([pin.text + "\n\n" + replies.map((r) => `${r.name}：${r.text}`).join("\n\n")], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${pin.id}-comments.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1e3);
    }
    function installSearchCapture(sessionScope) {
      const SHADOW_OBSERVE_TAGS = /* @__PURE__ */ new Set([
        "bili-comments",
        "bili-comments-header-renderer",
        "bili-comment-thread-renderer",
        "bili-comment-replies-renderer",
        "bili-comment-box"
      ]);
      let activeHost = null;
      const hostObservers = /* @__PURE__ */ new Map();
      const changed2 = () => document.dispatchEvent(new Event("bilishu-native-update"));
      const clearHostObservers = () => {
        for (const obs of hostObservers.values()) {
          try {
            obs.disconnect();
          } catch {
          }
          sessionScope == null ? void 0 : sessionScope.removeObserver?.(obs);
        }
        hostObservers.clear();
        activeHost = null;
      };
      const scanElement = (el, stats) => {
        if (!el || !el.shadowRoot) return;
        const sr = el.shadowRoot;
        const tag = String(el.localName || el.tagName || "").toLowerCase();
        if (SHADOW_OBSERVE_TAGS.has(tag) && !hostObservers.has(sr)) {
          const observer2 = new MutationObserver(changed2);
          observer2.observe(sr, { childList: true, subtree: true, characterData: true });
          hostObservers.set(sr, observer2);
          sessionScope == null ? void 0 : sessionScope.addObserver(observer2);
          stats.added += 1;
        }
        for (const child of sr.querySelectorAll("*")) {
          if (child.shadowRoot) scanElement(child, stats);
        }
      };
      const scanHost = () => {
        const host = document.querySelector("bili-comments");
        if (!host || !document.documentElement.classList.contains(ROOT_CLASS)) {
          clearHostObservers();
          return;
        }
        if (activeHost && activeHost !== host) {
          clearHostObservers();
        }
        activeHost = host;
        for (const [sr, obs] of hostObservers.entries()) {
          if (!sr.host || !sr.host.isConnected) {
            try {
              obs.disconnect();
            } catch {
            }
            sessionScope == null ? void 0 : sessionScope.removeObserver?.(obs);
            hostObservers.delete(sr);
          }
        }
        const stats = { added: 0 };
        scanElement(host, stats);
        if (stats.added > 0) changed2();
      };
      activeShadowScanHost = scanHost;
      scanHost();
      if (sessionScope) {
        sessionScope.setInterval(scanHost, 1e3);
        sessionScope.onDispose(() => {
          if (activeShadowScanHost === scanHost) activeShadowScanHost = null;
          clearHostObservers();
        });
      } else {
        const timer2 = window.setInterval(scanHost, 1e3);
        window.addEventListener("pagehide", () => {
          if (activeShadowScanHost === scanHost) activeShadowScanHost = null;
          clearInterval(timer2);
          clearHostObservers();
        }, { once: true });
      }
    }
    function posterVideoSrc() {
      return "";
    }
    async function requestXTranslation() {
      return "";
    }
    function toast(text2) {
      let el = document.getElementById("xim-toast");
      if (!el) {
        el = document.createElement("div");
        el.id = "xim-toast";
        (document.body || document.documentElement).appendChild(el);
      }
      el.textContent = text2;
      el.classList.add("on");
      clearTimeout(toast._t);
      toast._t = setTimeout(() => el.classList.remove("on"), 1400);
    }
    function restoreNativeCommentEditor() {
      lastObservedPublishResult = null;
      commentEditor.release({ reason: "restore-editor" });
    }
    function syncNativeCommentEditor() {
      var _a;
      const panel = document.querySelector(".im-chat-panel"), key = location.pathname + location.search;
      if (getViewMode() !== "im" || !currentVideo() || !panel) {
        restoreNativeCommentEditor();
        return;
      }
      syncCommentsVideoScope({ preserveCache: true });
      const chatTitle = ((_a = document.querySelector(".im-chat-title")) == null ? void 0 : _a.textContent.trim()) || "当前会话";
      commentEditor.mount(panel, { key, chatTitle, sessionScope: activeSessionScope });
      activeShadowScanHost == null ? void 0 : activeShadowScanHost();
      syncColleagueIsolation();
    }
    function replyInSkin(id) {
      syncNativeCommentEditor();
      if (!commentEditor.getState().borrowed) {
        toast("评论编辑器尚未就绪");
        return;
      }
      const vid = syncCommentsVideoScope({ preserveCache: true });
      if (!vid) {
        toast("当前视频尚未就绪");
        return;
      }
      commentsManager.scanComments({ videoId: vid });
      const res = commentsManager.selectReplyTarget({
        videoId: vid,
        commentKey: id,
        editorController: commentEditor
      });
      if (!res.ok) {
        if (res.reason === "ambiguous-identity" || res.reason === "ambiguous-target-no-key") {
          toast("该评论缺少唯一标识，已避免误关联回复，请切回原版操作");
        } else if (res.reason === "host-disconnected" || res.reason === "reply-button-disconnected") {
          toast("这条评论已离开原站当前视图，请重新加载或切回原版回复");
        } else {
          toast("这条回复已离开原站当前页，请重新展开后回复");
        }
        return;
      }
      lastObservedPublishResult = null;
      commentEditor.setPublishStatus(null);
      syncColleagueIsolation();
    }
    const docIcon = '<svg viewBox="0 0 32 36" fill="none"><path d="M5 1h17l8 8v24a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3Z" fill="currentColor"/><path d="M10 12h13M10 18h13M10 24h8" stroke="white" stroke-width="2" stroke-linecap="round"/></svg>';
    const sorts = SEARCH_SORTS;
    const searchActionState = createSearchActionState({ timeoutMs: DEFAULT_SEARCH_TIMEOUT_MS });
    let view = null, lastRoute = "", closedRoute = "", activeTab = "综合", rendered = "", timer = 0, originFocus = null;
    let bound$2 = false, emptySince = 0, contentObserver = null, lastContent = "", searchImeComposing = false, searchImeEndedAt = 0;
    const routeKey = () => location.pathname + location.search;
    const query = () => readSearchKeyword(location.search);
    const nativeButtons = () => [...document.querySelectorAll("button, [role='button'], [role='tab']")].filter((b) => !b.closest(SHELL_IGNORE_SELECTOR2));
    const currentSearchPage = () => {
      var _a;
      return ((_a = document.querySelector('.vui_pagenation [aria-current="page"]')) == null ? void 0 : _a.textContent.trim()) || new URLSearchParams(location.search).get("page") || "1";
    };
    const currentActiveSort = () => {
      const activeNative = nativeButtons().find(
        (b) => sorts.includes(b.textContent.replace(/\s+/g, "")) && (b.classList.contains("vui_button--active") || b.getAttribute("aria-pressed") === "true" || b.getAttribute("aria-selected") === "true")
      );
      return activeNative ? activeNative.textContent.replace(/\s+/g, "") : "";
    };
    function highlight(text2, keyword) {
      text2 = String(text2 || "");
      keyword = keyword.trim();
      if (!keyword) return escapeHtml(text2);
      const low = text2.toLocaleLowerCase(), needle = keyword.toLocaleLowerCase();
      let result = "", pos = 0, i;
      while ((i = low.indexOf(needle, pos)) >= 0) {
        result += escapeHtml(text2.slice(pos, i)) + "<mark>" + escapeHtml(text2.slice(i, i + keyword.length)) + "</mark>";
        pos = i + keyword.length;
      }
      return result + escapeHtml(text2.slice(pos));
    }
    function backgroundInert(on) {
      document.querySelectorAll(".im-rail,.im-strip,.im-titlebar,.im-list-panel,.im-chat-panel").forEach((el) => {
        el.inert = on;
      });
    }
    function resultRows() {
      const seen2 = /* @__PURE__ */ new Set();
      return allTweetArticles().map(extractTweet2).filter((t) => t && !seen2.has(t.id) && seen2.add(t.id));
    }
    function signature(rows) {
      return JSON.stringify(rows.map((t) => [t.id, t.text, t.name, t.time, t.href]));
    }
    function clearPending() {
      searchActionState.clear();
      contentObserver == null ? void 0 : contentObserver.disconnect();
      activeSessionScope == null ? void 0 : activeSessionScope.removeObserver?.(contentObserver);
      contentObserver = null;
      clearTimeout(timer);
      timer = 0;
    }
    function waitForSearchChange() {
      contentObserver == null ? void 0 : contentObserver.disconnect();
      activeSessionScope == null ? void 0 : activeSessionScope.removeObserver?.(contentObserver);
      contentObserver = null;
      const cards = ".bili-video-card,.video-card,.video-card-reco,.video-page-card-small,.rank-item";
      const mo = new MutationObserver((records2) => {
        if (searchActionState.canStartAction()) return;
        if (records2.some((r) => {
          const target = r.target.nodeType === 1 ? r.target : r.target.parentElement;
          if (target == null ? void 0 : target.closest(SHELL_IGNORE_SELECTOR2)) return false;
          return !!(target == null ? void 0 : target.closest(cards)) || [...r.addedNodes].some((n) => n.nodeType === 1 && (n.matches(cards) || n.querySelector(cards))) || Boolean(target == null ? void 0 : target.closest(".vui_pagenation, #sort-bar"));
        })) {
          renderResults();
        }
      });
      mo.observe(document.querySelector("#app") || document.body, { childList: true, subtree: true, characterData: true, attributes: true });
      contentObserver = mo;
      activeSessionScope == null ? void 0 : activeSessionScope.addObserver(mo);
    }
    function replaceResults(html) {
      if (rendered === html) return;
      rendered = html;
      view.querySelector(".im-search-results").innerHTML = html;
    }
    function scheduleRefresh(delayMs = 500) {
      clearTimeout(timer);
      const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
      const setT = activeSessionScope ? activeSessionScope.setTimeout : window.setTimeout;
      timer = setT(() => {
        timer = 0;
        if (lifecycle && !lifecycle.isGenerationActive(reqGen)) return;
        if (view) renderResults();
      }, delayMs);
    }
    function renderResults() {
      var _a;
      if (!view) return;
      const keyword = view.querySelector(".im-search-query").value.trim();
      const groups = matchChannelsByKeyword(CHANNELS, keyword);
      const groupHTML = groups.length ? '<h2>群组</h2><div class="im-search-section">' + groups.map((p) => `<a class="im-search-result" data-search-group="1" href="${escapeHtml(p.href)}"><span class="im-search-group-icon">${ICONS.msg}</span><span class="im-search-result-copy"><span class="im-search-result-title">${highlight(p.name, keyword)}</span><span class="im-search-result-meta">${escapeHtml(p.handle)} · 分区视频推送</span></span></a>`).join("") + "</div>" : "";
      if (!keyword) {
        replaceResults('<div class="im-search-empty">输入关键词，按 Enter 搜索</div>');
        return;
      }
      if (activeTab === "群组") {
        replaceResults(groupHTML || '<div class="im-search-empty">没有匹配的分区群组</div>');
        return;
      }
      if (routeKind() !== "search" || keyword !== query().trim()) {
        replaceResults((activeTab === "综合" ? groupHTML : "") + '<div class="im-search-empty">按 Enter 搜索 “' + escapeHtml(keyword) + "”</div>");
        return;
      }
      const rows = resultRows(), sig = signature(rows), page = currentSearchPage(), activeSort = currentActiveSort();
      const actionStatus = searchActionState.evaluate({ sig, page, activeSort, rowCount: rows.length, now: Date.now() });
      if (actionStatus.state === "confirmed") {
        contentObserver == null ? void 0 : contentObserver.disconnect();
        contentObserver = null;
        clearTimeout(timer);
        timer = 0;
      } else if (actionStatus.state === "pending") {
        view.querySelectorAll("[data-sort], [data-page]").forEach((b) => {
          b.disabled = true;
        });
        replaceResults('<div class="im-search-empty" role="status">正在更新搜索结果…</div>');
        const remaining = Math.max(120, Math.min(400, actionStatus.pending.until - Date.now() + 20));
        scheduleRefresh(remaining);
        return;
      } else if (actionStatus.state === "timeout") {
        contentObserver == null ? void 0 : contentObserver.disconnect();
        contentObserver = null;
        clearTimeout(timer);
        timer = 0;
        replaceResults('<div class="im-search-empty" role="status" data-search-timeout="1">搜索结果尚未更新，未将旧结果标记为最新，请重试或查看原始结果。<div><button type="button" data-search-retry>重试</button><button type="button" data-search-native>查看原始结果</button></div></div>');
        view.querySelectorAll("[data-sort]").forEach((b) => {
          const native = nativeButtons().find((n) => n.textContent.replace(/\s+/g, "") === b.dataset.sort);
          b.disabled = !native;
        });
        return;
      }
      if (!rows.length) {
        if (!emptySince) emptySince = Date.now();
        const nativeText = ((_a = document.querySelector("#app")) == null ? void 0 : _a.textContent) || "";
        const empty = /没有找到|暂无结果|无搜索结果/.test(nativeText);
        const message = empty ? "未找到相关视频" : Date.now() - emptySince < DEFAULT_SEARCH_TIMEOUT_MS ? "正在加载搜索结果…" : "未能读取搜索结果，请刷新或查看 B 站原始结果";
        replaceResults((activeTab === "综合" ? groupHTML : "") + `<div class="im-search-empty" role="status">${message}<div><button type="button" data-search-retry>刷新结果</button><button type="button" data-search-native>查看原始结果</button></div></div>`);
        if (!empty && Date.now() - emptySince < DEFAULT_SEARCH_TIMEOUT_MS) scheduleRefresh(500);
        return;
      }
      emptySince = 0;
      lastContent = sig;
      const videos = rows.map((t) => `<a class="im-search-result" data-search-video="1" href="${escapeHtml(t.href)}"><span class="im-search-document-icon">${docIcon}</span><span class="im-search-result-copy"><span class="im-search-result-title">${highlight(t.text, keyword)}</span><span class="im-search-result-meta">${escapeHtml([t.sourceLabel || "搜索结果", t.name, t.time, t.viewCount ? t.viewCount + " 播放" : ""].filter(Boolean).join(" ｜ "))}</span></span></a>`).join("");
      const prev = document.querySelector('.vui_pagenation button[aria-label="上一页"]'), next = document.querySelector('.vui_pagenation button[aria-label="下一页"]');
      const pages = prev || next ? `<div class="im-search-pages"><button type="button" data-page="prev" ${!prev || prev.disabled ? "disabled" : ""}>上一页</button><span>第 ${escapeHtml(page)} 页</span><button type="button" data-page="next" ${!next || next.disabled ? "disabled" : ""}>下一页</button></div>` : "";
      replaceResults((activeTab === "综合" ? groupHTML : "") + '<h2>视频</h2><div class="im-search-section">' + videos + "</div>" + pages);
    }
    function findNativeSearchButton(kind, labelOrDir) {
      if (kind === "page") {
        return document.querySelector(`.vui_pagenation button[aria-label="${labelOrDir === "prev" ? "上一页" : "下一页"}"]`);
      }
      return nativeButtons().find((b) => b.textContent.replace(/\s+/g, "") === labelOrDir) || null;
    }
    function nativeAction(button, meta = {}) {
      if (!button || button.disabled) return;
      if (!searchActionState.canStartAction()) return;
      const beforeRows = resultRows();
      const started = searchActionState.startAction({
        kind: meta.kind || "page",
        label: meta.label || "",
        direction: meta.direction || "",
        beforeSig: signature(beforeRows),
        beforePage: currentSearchPage(),
        beforeSort: currentActiveSort(),
        now: Date.now()
      });
      if (!started) return;
      waitForSearchChange();
      rendered = "";
      view.querySelector(".im-search-results").scrollTop = 0;
      renderResults();
      button.click();
    }
    function retryPendingOrSearch() {
      const st = searchActionState.getState();
      if (st && st.timedOut) {
        const retrySpec = searchActionState.prepareRetry(Date.now());
        const btn = retrySpec ? findNativeSearchButton(retrySpec.kind, retrySpec.kind === "page" ? retrySpec.direction : retrySpec.label) : null;
        if (btn && !btn.disabled) {
          waitForSearchChange();
          rendered = "";
          renderResults();
          btn.click();
          return;
        }
        searchActionState.clear();
      }
      navigateSearch(view.querySelector("input").value.trim() || query().trim());
    }
    function closeSearchView() {
      var _a;
      if (!view) return;
      closedRoute = routeKind() === "search" ? routeKey() : "";
      searchImeComposing = false;
      view.remove();
      view = null;
      rendered = "";
      clearPending();
      backgroundInert(false);
      if (originFocus == null ? void 0 : originFocus.isConnected) originFocus.focus();
      else (_a = document.querySelector(".im-search-launcher")) == null ? void 0 : _a.focus();
    }
    function openSearchView() {
      if (getViewMode() !== "im" || !document.documentElement.classList.contains(ROOT_CLASS)) return;
      if (view) {
        view.querySelector(".im-search-query").focus();
        return;
      }
      originFocus = document.activeElement;
      closedRoute = "";
      rendered = "";
      activeTab = "综合";
      emptySince = 0;
      searchImeComposing = false;
      searchImeEndedAt = 0;
      view = document.createElement("section");
      view.className = "im-search-view";
      view.setAttribute("role", "dialog");
      view.setAttribute("aria-modal", "true");
      view.setAttribute("aria-label", "搜索");
      view.innerHTML = `<div class="im-search-top"><form class="im-search-form" role="search"><div class="im-search-input-wrap">${ICONS.search}<input class="im-search-query" aria-label="搜索关键词" placeholder="搜索" autocomplete="off" value="${escapeHtml(routeKind() === "search" ? query() : "")}"/><button type="button" data-search-clear>清除</button></div><button class="im-search-submit" type="submit">搜索</button><button type="button" class="im-search-close" data-search-close aria-label="关闭搜索">×</button></form><div class="im-search-toolbar"><div class="im-search-tabs" role="tablist" aria-label="搜索类型">${["综合", "视频", "群组"].map((t, i) => `<button role="tab" aria-selected="${i === 0}" data-search-tab="${t}">${t}</button>`).join("")}</div><button class="im-search-filter" aria-expanded="false">${ICONS.sortDown} 筛选</button><button type="button" class="im-search-native-btn" data-search-native title="在原版页面查看全部搜索结果">原版</button></div><div class="im-search-filters" hidden>${sorts.map((s) => `<button data-sort="${s}">${s}</button>`).join("")}</div></div><div class="im-search-results" aria-live="polite"></div><footer class="im-search-footer"><span>Enter 搜索</span><span>Esc 退出搜索</span></footer>`;
      document.body.append(view);
      backgroundInert(true);
      const searchInput = view.querySelector(".im-search-query");
      searchInput.addEventListener("compositionstart", () => {
        searchImeComposing = true;
      });
      searchInput.addEventListener("compositionend", () => {
        searchImeComposing = false;
        searchImeEndedAt = Date.now();
      });
      searchInput.addEventListener("blur", () => {
        searchImeComposing = false;
      });
      searchInput.addEventListener("input", renderResults);
      searchInput.addEventListener("keydown", (e) => {
        if ((e.isComposing || e.keyCode === 229 || searchImeComposing || Date.now() - searchImeEndedAt < 40) && e.key === "Enter") {
          e.preventDefault();
        }
      });
      view.querySelector("form").addEventListener("submit", (e) => {
        e.preventDefault();
        if (searchImeComposing || Date.now() - searchImeEndedAt < 40) return;
        const val = searchInput.value.trim();
        if (val) navigateSearch(val);
      });
      view.addEventListener("click", (e) => {
        if (e.target.closest("[data-search-close]")) {
          closeSearchView();
          return;
        }
        if (e.target.closest("[data-search-clear]")) {
          searchInput.value = "";
          searchInput.focus();
          renderResults();
          return;
        }
        const tab = e.target.closest("[data-search-tab]");
        if (tab) {
          activeTab = tab.dataset.searchTab;
          view.querySelectorAll("[data-search-tab]").forEach((b) => b.setAttribute("aria-selected", String(b === tab)));
          renderResults();
          return;
        }
        if (e.target.closest(".im-search-filter")) {
          const filters = view.querySelector(".im-search-filters");
          filters.hidden = !filters.hidden;
          view.querySelector(".im-search-filter").setAttribute("aria-expanded", String(!filters.hidden));
          return;
        }
        const sort = e.target.closest("[data-sort]");
        if (sort) {
          if (routeKind() !== "search" || searchInput.value.trim() !== query().trim()) return;
          if (!searchActionState.canStartAction()) return;
          const native = findNativeSearchButton("sort", sort.dataset.sort);
          if (native) {
            if (native.classList.contains("vui_button--active") || native.getAttribute("aria-pressed") === "true" || native.getAttribute("aria-selected") === "true") return;
            view.querySelectorAll("[data-sort]").forEach((b) => b.classList.toggle("active", b === sort));
            nativeAction(native, { kind: "sort", label: sort.dataset.sort });
          }
          return;
        }
        const page = e.target.closest("[data-page]");
        if (page) {
          if (!searchActionState.canStartAction()) return;
          const nativePageBtn = findNativeSearchButton("page", page.dataset.page);
          if (nativePageBtn) {
            nativeAction(nativePageBtn, { kind: "page", direction: page.dataset.page });
          }
          return;
        }
        if (e.target.closest("[data-search-retry]")) {
          retryPendingOrSearch();
          return;
        }
        if (e.target.closest("[data-search-native]")) {
          nativeMode();
          return;
        }
        const resultAnchor = e.target.closest("a.im-search-result[href]");
        if (resultAnchor && resultAnchor.dataset.searchVideo === "1") {
          const target = parseVideoTarget(resultAnchor.getAttribute("href"));
          if (target) saveVideoReturnOrigin(target);
        }
      });
      view.addEventListener("keydown", (e) => {
        if (e.key !== "Tab") return;
        const focusable = [...view.querySelectorAll("button:not(:disabled),input,a[href]")].filter((el) => !el.closest("[hidden]"));
        const first2 = focusable[0], last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first2) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first2.focus();
        }
      });
      renderResults();
      view.querySelector("input").focus();
    }
    function bindSearchHotkeys(sessionScope = activeSessionScope) {
      if (bound$2) return;
      bound$2 = true;
      const onKeydown = (e) => {
        if (!document.documentElement.classList.contains(ROOT_CLASS)) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          openSearchView();
        } else if (e.key === "Escape" && view) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeSearchView();
        }
      };
      if (sessionScope) sessionScope.addListener(document, "keydown", onKeydown, true);
      else document.addEventListener("keydown", onKeydown, true);
    }
    function syncSearchView() {
      if (getViewMode() !== "im" || !document.documentElement.classList.contains(ROOT_CLASS)) {
        removeSearchView();
        return;
      }
      bindSearchHotkeys();
      const key = routeKind() === "search" ? routeKey() : "";
      if (key !== lastRoute) {
        const wasSearch = !!lastRoute;
        lastRoute = key;
        closedRoute = "";
        emptySince = 0;
        if (key) {
          if (view) {
            view.querySelector("input").value = query();
            if (wasSearch && searchActionState.canStartAction() && lastContent && signature(resultRows()) === lastContent) {
              searchActionState.startAction({
                kind: "page",
                beforeSig: lastContent,
                beforePage: currentSearchPage(),
                now: Date.now()
              });
              waitForSearchChange();
            }
          } else openSearchView();
        } else if (view) closeSearchView();
      }
      if (key && !view && closedRoute !== key) openSearchView();
      if (view) {
        backgroundInert(true);
        const isPending = !searchActionState.canStartAction();
        view.querySelectorAll("[data-sort]").forEach((b) => {
          const native = findNativeSearchButton("sort", b.dataset.sort);
          b.disabled = isPending || !native || routeKind() !== "search" || view.querySelector("input").value.trim() !== query().trim();
          b.classList.toggle("active", !!(native == null ? void 0 : native.classList.contains("vui_button--active")) || (native == null ? void 0 : native.getAttribute("aria-pressed")) === "true" || (native == null ? void 0 : native.getAttribute("aria-selected")) === "true");
        });
        renderResults();
      }
    }
    function removeSearchView() {
      closeSearchView();
      lastRoute = "";
      closedRoute = "";
    }
    const entries = [
      ["专栏投稿", "https://member.bilibili.com/platform/upload/text/apply", "doc"],
      ["视频投稿", "https://member.bilibili.com/platform/upload/video/frame", "video"],
      ["投稿管理", "https://member.bilibili.com/platform/upload-manager/article", "folder"]
    ];
    let menu$1 = null, trigger = null, bound$1 = false;
    function closeCreateMenu() {
      menu$1 == null ? void 0 : menu$1.remove();
      menu$1 = null;
      trigger == null ? void 0 : trigger.setAttribute("aria-expanded", "false");
    }
    function bindCreateMenuListeners(sessionScope = activeSessionScope) {
      if (bound$1) return;
      bound$1 = true;
      const onDocCreateClick = (e) => {
        if (menu$1 && !menu$1.contains(e.target) && !e.target.closest(".im-create-trigger")) closeCreateMenu();
      };
      const onDocCreateKey = (e) => {
        if (e.key === "Escape" && menu$1) {
          e.preventDefault();
          closeCreateMenu();
          trigger == null ? void 0 : trigger.focus();
        }
      };
      if (sessionScope) {
        sessionScope.addListener(document, "click", onDocCreateClick);
        sessionScope.addListener(document, "keydown", onDocCreateKey, true);
        sessionScope.addListener(window, "resize", closeCreateMenu);
      } else {
        document.addEventListener("click", onDocCreateClick);
        document.addEventListener("keydown", onDocCreateKey, true);
        window.addEventListener("resize", closeCreateMenu);
      }
    }
    function toggleCreateMenu(button) {
      if (menu$1) {
        closeCreateMenu();
        return;
      }
      trigger = button;
      menu$1 = document.createElement("div");
      menu$1.className = "im-create-menu";
      menu$1.setAttribute("role", "menu");
      menu$1.setAttribute("aria-label", "投稿入口");
      menu$1.innerHTML = entries.map(([label, href, icon2]) => `<a role="menuitem" href="${href}" target="_blank" rel="noopener noreferrer">${ICONS[icon2] || ICONS.msg}<span>${label}</span></a>`).join("");
      document.body.append(menu$1);
      const rect = button.getBoundingClientRect();
      menu$1.style.left = Math.max(8, Math.min(window.innerWidth - 246, rect.right + 8)) + "px";
      menu$1.style.top = Math.max(8, Math.min(window.innerHeight - 180, rect.top)) + "px";
      button.setAttribute("aria-expanded", "true");
      menu$1.querySelector("a").focus();
      menu$1.addEventListener("click", () => closeCreateMenu());
      menu$1.addEventListener("keydown", (e) => {
        const links = [...menu$1.querySelectorAll("a")], i = links.indexOf(document.activeElement);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          links[(i + (e.key === "ArrowDown" ? 1 : links.length - 1)) % links.length].focus();
        }
        if (e.key === "Tab") closeCreateMenu();
      });
      bindCreateMenuListeners();
    }
    function bindTitlebarOnce(bar) {
      if (bar.dataset.bound === "1") return;
      bar.dataset.bound = "1";
      bar.addEventListener("click", (e) => {
        if (e.target.closest(".im-dark-toggle")) {
          toggleColorTheme();
          return;
        }
        if (e.target.closest('[data-act="account"]')) {
          clickNativeAccount();
          return;
        }
        const act = e.target.closest("[data-act]");
        if (!act || !bar.contains(act)) return;
        const label = act.dataset.act === "create" ? "创建" : "投屏";
        const info = resolveDecorativeAction({ key: act.dataset.act, label, category: "titlebar" });
        decorativeClickCount += 1;
        lastDecorativeAction = info;
        toast(info.notice);
      });
    }
    function ensureTitlebar() {
      const skin = SKINS[currentSkinId()];
      let bar = document.querySelector(".im-titlebar");
      if (skin.titlebarHeight === 0) {
        bar == null ? void 0 : bar.remove();
        return null;
      }
      if (!bar) {
        bar = document.createElement("header");
        bar.className = "im-titlebar";
        (document.body || document.documentElement).appendChild(bar);
      }
      bindTitlebarOnce(bar);
      const acc = accountState();
      const src = acc.avatarSrc;
      const name = acc.displayName;
      const accountTitle = acc.signedIn ? `${name} · 点击进入个人空间` : `${name} · 点击打开 B 站登录`;
      const darkOn = isDarkEffective();
      const html = `
    <button type="button" class="me-chip" data-act="account" title="${escapeHtml(accountTitle)}" aria-label="${escapeHtml(accountTitle)}">
      <div class="im-rail-avatar">${personAvatarHtml("im-rail-me-ava", name, src, "me", true)}</div>
    </button>
    <div class="title-actions">
      <button type="button" class="t-btn im-dark-toggle${darkOn ? " is-on" : ""}" aria-pressed="${darkOn}" title="${darkOn ? "切换浅色模式" : "切换深色模式"}" aria-label="${darkOn ? "切换浅色模式" : "切换深色模式"}">${darkOn ? ICONS.sun : ICONS.moon}</button>
      <button type="button" class="t-btn" data-act="cast" data-decorative="1" title="投屏（仅外观装饰，未接入真实企业 IM 服务）" aria-label="投屏（仅外观装饰，未接入真实企业 IM 服务）"><span class="dot"></span>${ICONS.monitor}</button>
      <button type="button" class="t-btn" data-act="create" data-decorative="1" title="创建（仅外观装饰，未接入真实企业 IM 服务）" aria-label="创建（仅外观装饰，未接入真实企业 IM 服务）">${ICONS.plus}</button>
    </div>`;
      if (bar.dataset.sig === html) return bar;
      bar.dataset.sig = html;
      bar.innerHTML = html;
      return bar;
    }
    async function toggleLike(id) {
      var _a, _b;
      const btn = document.querySelector(".video-like");
      if (((_a = currentVideo()) == null ? void 0 : _a.id) !== id || !btn) return { ok: false, msg: "请在该视频的原版页面操作" };
      const before = btn.classList.contains("on");
      btn.click();
      await new Promise((r) => setTimeout(r, 700));
      const liked = btn.classList.contains("on");
      return { ok: liked !== before, liked, count: (_b = document.querySelector(".video-like-info")) == null ? void 0 : _b.textContent.trim() };
    }
    async function toggleRetweet() {
      nativeMode();
      return { ok: false };
    }
    const toggleBookmark = toggleRetweet;
    async function toggleFollowOnProfile() {
      nativeMode();
      return { ok: false, msg: "请在原版页面操作" };
    }
    let active = null, generation = 0;
    function updateExpanded(id) {
      document.querySelectorAll(".im-comment-replies-link").forEach((el) => el.setAttribute("aria-expanded", String(el.dataset.commentId === id)));
    }
    function closeCommentThread() {
      var _a;
      generation++;
      commentsManager.leaveFloor();
      if (!active) return;
      const id = active.id, parent = active.parent;
      active.pane.remove();
      parent.classList.remove("has-comment-thread");
      active = null;
      updateExpanded("");
      (_a = [...parent.querySelectorAll(".im-comment-replies-link")].find((el) => el.dataset.commentId === id)) == null ? void 0 : _a.focus({ preventScroll: true });
    }
    function syncCommentThread() {
      if (!active) return;
      if (!active.pane.isConnected) {
        closeCommentThread();
        return;
      }
      const data = getCommentThread(active.id);
      if (!data) {
        closeCommentThread();
        return;
      }
      updateExpanded(active.id);
      const subPg = data.subPagination || commentsManager.getSubPaginationState(active.id);
      const countLabel = data.subPaginationLabel || formatPaginationLabel(subPg, { unit: "条回复" });
      const isLoading = subPg.status === "loading";
      const isError = subPg.status === "error" || subPg.status === "timeout";
      const statusText = isLoading ? "正在加载这一楼的回复…" : subPg.status === "timeout" ? "回复加载超时，已保留已加载内容，请重试" : subPg.status === "error" ? `回复加载失败${subPg.errorReason ? `（${subPg.errorReason}）` : ""}，已保留已加载内容，请重试` : subPg.status === "done" ? data.replies.length ? "已加载全部回复" : "这一楼暂无回复" : !data.replies.length ? "这一楼暂无已加载的回复" : "";
      const sig = JSON.stringify([data, subPg, statusText]);
      if (sig === active.signature) return;
      active.signature = sig;
      const { pane, render } = active, body = pane.querySelector(".im-comment-thread-scroll"), top = body.scrollTop;
      pane.dataset.floorKey = active.id;
      pane.dataset.paginationLevel = "sub";
      pane.dataset.paginationStatus = subPg.status;
      pane.dataset.loadedCount = String(subPg.loadedCount);
      pane.dataset.knownTotal = subPg.knownTotal === null ? "" : String(subPg.knownTotal);
      pane.dataset.hasMore = subPg.hasMore === null ? "unknown" : String(subPg.hasMore);
      pane.dataset.actionCount = String(subPg.actionCount);
      pane.dataset.retryCount = String(subPg.retryCount);
      const root = { ...data, replies: [], showRepliesLink: false, replyCount: "", replyRef: null };
      let moreBtnHtml = "";
      if (isLoading) {
        moreBtnHtml = '<button class="im-comment-thread-more" type="button" data-comment-action="load-more-sub" disabled>加载中…</button>';
      } else if (isError) {
        moreBtnHtml = '<button class="im-comment-thread-more im-retry-btn" type="button" data-comment-action="retry-sub">重试加载回复</button>';
      } else if (subPg.hasMore === true) {
        moreBtnHtml = '<button class="im-comment-thread-more" type="button" data-comment-action="load-more-sub">加载更多回复</button>';
      }
      body.innerHTML = `<div class="im-comment-thread-root">${render(root, true)}<div class="im-comment-thread-count">${ICONS.msg} <span>${escapeHtml(countLabel)}</span></div></div>
    <div class="im-comment-thread-replies">${data.replies.map((reply) => render(reply, true)).join("")}</div>
    <div class="im-comment-thread-status" role="status">${escapeHtml(statusText)}</div>
    ${moreBtnHtml}`;
      body.scrollTop = top;
    }
    async function loadSubFloor({ isRetry = false } = {}) {
      if (!active) return;
      const selected = active, token = generation;
      const curPg = commentsManager.getSubPaginationState(selected.id);
      if (curPg.status === "loading") return;
      const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
      const tokens = commentsManager.getTokens();
      const task = isRetry ? commentsManager.retrySub(selected.id, { bindToFloorToken: true }) : commentsManager.loadMoreSub(selected.id, { bindToFloorToken: true });
      syncCommentThread();
      const res = await task;
      if (lifecycle && !lifecycle.isGenerationActive(reqGen) || active !== selected || generation !== token || !commentsManager.isTokenCurrent(tokens) || res && res.stale) {
        return;
      }
      syncCommentThread();
      const vid = (lastThreadDetail == null ? void 0 : lastThreadDetail.id) || "";
      if (vid && lastThreadDetail.detail) {
        const refreshed = commentsManager.getComments(vid).map((r) => toUiComment(r, { includeSubSummary: true }));
        applyCommentBatch(vid, refreshed);
      }
    }
    function openCommentThread(parent, id, render, onMessageClick) {
      if (!parent || !getCommentThread(id)) return;
      if ((active == null ? void 0 : active.id) === id) {
        active.pane.querySelector(".im-comment-thread-close").focus();
        return;
      }
      closeCommentThread();
      commentsManager.setActiveFloor(id);
      const pane = document.createElement("aside");
      pane.className = "im-comment-thread";
      pane.dataset.floorKey = id;
      pane.dataset.paginationLevel = "sub";
      pane.setAttribute("aria-label", "评论详情页");
      pane.innerHTML = '<header><span>详情页</span><button type="button" class="im-comment-thread-close" aria-label="关闭回复详情">×</button></header><div class="im-comment-thread-scroll"></div>';
      parent.classList.add("has-comment-thread");
      parent.append(pane);
      active = { id, pane, parent, render, signature: "" };
      pane.querySelector(".im-comment-thread-close").onclick = closeCommentThread;
      pane.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          closeCommentThread();
        }
      });
      pane.addEventListener("click", (e) => {
        const moreBtn = e.target.closest(".im-comment-thread-more");
        if (moreBtn) {
          loadSubFloor({ isRetry: moreBtn.dataset.commentAction === "retry-sub" });
          return;
        }
        if (!e.target.closest(".im-comment-thread-close")) onMessageClick(e);
      });
      syncCommentThread();
      pane.querySelector(".im-comment-thread-close").focus({ preventScroll: true });
      const threadInfo = commentsManager.getThread(id);
      const subCtrl = (threadInfo == null ? void 0 : threadInfo.root?.threadContainer) ? findSubPaginationControl(threadInfo.root.threadContainer, { deepQueryAll: deepAll }) : null;
      const isInitialViewMore = Boolean(
        subCtrl && subCtrl.closest?.("#view-more, .view-more") && !subCtrl.hasAttribute?.("data-load-more-sub")
      );
      if (isInitialViewMore && threadInfo?.pagination?.hasMore && threadInfo.pagination.status === "idle") {
        loadSubFloor({ isRetry: false });
      }
    }
    const seen = /* @__PURE__ */ new Set();
    const feedEngine = createFeedSyncEngine({
      cardSelector: CARD,
      extractCard: extractTweet2,
      getSeasonNodes: () => seasonCards(),
      getCurrentVideoNode: () => {
        const curEl = document.querySelector("#viewbox_report");
        return curEl && currentVideo() ? curEl : null;
      }
    });
    function isVirtualScrollContext() {
      return window.scrollY > 0 || Date.now() - userScrollLoadMoreAt < 2500 || Boolean(document.querySelector("[data-virtual-list], .virtual-list, [data-virtual-scroll]"));
    }
    function fmtXTime(dt, fallback) {
      if (!dt && fallback && fallback !== "刚刚") return fallback;
      const d = dt ? new Date(dt) : null;
      if (!d || Number.isNaN(d.getTime())) return fallback || "刚刚";
      const now = /* @__PURE__ */ new Date();
      const diffSec = Math.floor((now - d) / 1e3);
      if (diffSec >= 0 && diffSec < 60) return "刚刚";
      if (diffSec >= 60 && diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      if (d.toDateString() === now.toDateString()) return `${hh}:${mm}`;
      const yest = new Date(now);
      yest.setDate(now.getDate() - 1);
      if (d.toDateString() === yest.toDateString()) return `昨天 ${hh}:${mm}`;
      const qst = new Date(now);
      qst.setDate(now.getDate() - 2);
      if (d.toDateString() === qst.toDateString()) return `前天 ${hh}:${mm}`;
      if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
      return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    }
    function statusInfo() {
      const id = videoId(location.href);
      return id ? { id } : null;
    }
    function profileCardHtml(prof) {
      return "";
    }
    function linkifyText(text2) {
      return escapeHtml(text2 || "").replace(/(https?:\/\/[^\s<&]+(?:(?:&amp;)[^\s<]*)*)/g, (m) => {
        const href = m.replace(/&amp;/g, "&");
        return `<a href="${href}" target="_blank" rel="noopener">${m}</a>`;
      }).replace(/\n/g, "<br>");
    }
    async function toggleTranslation(box, id) {
      const body = box.querySelector(".im-thread-pin-body") || box.querySelector(".im-tw-body");
      if (!body) return;
      const btn = box.querySelector('[data-action="trans"], [data-act="trans"]');
      const setLang = (lang, html) => {
        box.dataset.transLang = lang;
        if (html !== void 0) body.innerHTML = html;
        if (btn) btn.textContent = lang === "zh" ? "原文" : "译文";
      };
      if (box.dataset.transLang === "zh") {
        setLang("orig", box.dataset.transOrig || "");
        return;
      }
      if (box.dataset.transOrig === void 0) box.dataset.transOrig = body.innerHTML;
      if (btn) btn.textContent = "翻译中…";
      let p = transReqCache.get(String(id));
      if (!p) {
        p = requestXTranslation();
        transReqCache.set(String(id), p);
      }
      const s = await p.catch(() => "");
      if (!s) {
        if (btn) btn.textContent = "译文";
        toast("X 翻译没能用（接口受限或该推文不可译）");
        return;
      }
      setLang("zh", linkifyText(s));
    }
    const transReqCache = /* @__PURE__ */ new Map();
    function threadPinHtml(t) {
      const ava = personAvatarHtml("im-thread-pin-avatar", t.name, t.avatar, t.id, true);
      const photos = (t.photos || []).map((src) => `<img src="${escapeHtml(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join("");
      const body = linkifyText(t.text || "");
      const quote = t.quote ? quoteHtml(t.quote) : "";
      const transAct = "";
      const me = (nativeProfilePath() || "").replace(/^\//, "").toLowerCase();
      me && t.handle && me === t.handle.toLowerCase();
      const followBtnHtml = "";
      const parts = playerBorrow.readMultiPartList();
      const partSwitcherHtml = parts.length > 1 ? `<div class="im-part-switcher">${parts.map(
        (p) => `<button type="button" class="im-part-btn${p.active ? " is-active" : ""}" data-href="${escapeHtml(p.href)}" data-part="${escapeHtml(p.part)}">P${escapeHtml(p.part)} · ${escapeHtml(p.title)}</button>`
      ).join("")}</div>` : "";
      const playbackMeta = t.part || t.startTime ? `<span class="im-msg-source">${escapeHtml([t.part ? `P${t.part}` : "", t.startTime ? `起播 ${t.startTime}s` : ""].filter(Boolean).join(" · "))}</span>` : "";
      return `<div class="im-thread-pin" data-pin-id="${escapeHtml(t.id || "")}" data-href="${escapeHtml(t.href || "")}" data-part="${escapeHtml(t.part || "")}" data-start-time="${escapeHtml(t.startTime || "")}" data-profile="${escapeHtml(t.profileHref || "")}" data-handle="${escapeHtml(t.handle || "")}" data-lang="orig">
    <div class="im-thread-pin-head">
      ${ava}
      <div class="im-thread-pin-names">
        <span class="im-thread-pin-name">${escapeHtml(t.name)}</span>
        <span class="im-thread-pin-handle">${playbackMeta}@${escapeHtml(t.handle || "")} · ${escapeHtml(t.time || "")}</span>
      </div>
      ${followBtnHtml}
    </div>
    <div class="im-thread-pin-body">${body}</div>
    ${quote}
    ${extrasHtml(t)}
    ${partSwitcherHtml}
    ${photos ? `<div class="im-thread-pin-photos">${photos}</div>` : ""}
    <div class="im-thread-pin-actions">
      ${transAct}
      <button type="button" class="im-thread-pin-act${t.retweeted ? " is-retweeted" : ""}" data-act="repost" data-count="${escapeHtml(t.rtCount || "")}" title="切回原版选择收藏夹">${ICONS.repost}<span>${t.rtCount ? `收藏 ${escapeHtml(t.rtCount)}` : "收藏"}</span></button>
      <button type="button" class="im-thread-pin-act${t.liked ? " is-liked" : ""}" data-act="like" data-count="${escapeHtml(t.likeCount || "")}" title="点赞">${t.liked ? ICONS.heartFilled : ICONS.plus}<span>${t.likeCount ? `点赞 ${escapeHtml(t.likeCount)}` : "点赞"}</span></button>
      <button type="button" class="im-thread-pin-act${t.bookmarked ? " is-bookmarked" : ""}" data-act="bookmark" data-count="${escapeHtml(t.bookmarkCount || "")}" title="书签">${t.bookmarked ? ICONS.bookmarkFill : ICONS.bookmark}<span>${t.bookmarkCount ? `书签 ${escapeHtml(t.bookmarkCount)}` : "书签"}</span></button>
      ${t.viewCount ? `<span class="im-thread-pin-act im-thread-pin-stat" title="浏览量">${ICONS.chart}<span>${escapeHtml(t.viewCount)} 次浏览</span></span>` : ""}
      <button type="button" class="im-thread-pin-act" data-act="open" title="在B 站打开">${ICONS.swap}<span>查看原文</span></button>
    </div>
  </div>`;
    }
    function focusListRow(targetId) {
      let row = null;
      if (targetId) {
        row = [...document.querySelectorAll(".im-list-body .im-conv")].find(
          (el) => el.dataset.id === String(targetId)
        ) || null;
      }
      const target = row || document.querySelector(".im-list-body .im-conv.active") || document.querySelector(".im-list-body .im-conv");
      if (target && typeof target.focus === "function") {
        try {
          target.focus({ preventScroll: true });
        } catch {
          target.focus();
        }
      }
    }
    function returnToListInNarrowView({ focusList = true } = {}) {
      if (activeColleagueId()) {
        closeColleagueChat({ restoreFocus: false });
      }
      if (detailView && detailView.classList.contains("is-open")) {
        closeDetailTo({ returnToList: true });
      }
      const ret = viewportLayout ? viewportLayout.returnToList() : { focusTargetId: "" };
      if (focusList) {
        focusListRow(ret?.focusTargetId);
      }
      return ret;
    }
    function ensureChatPanel() {
      var _a, _b, _c, _d;
      let panel = document.querySelector(".im-chat-panel");
      if (!panel) {
        panel = document.createElement("div");
        panel.className = "im-chat-panel";
        panel.innerHTML = `
      <div class="im-chat-header">
        <div class="im-chat-head-main">
          <button type="button" class="im-icon-btn im-narrow-back-btn" data-act="narrow-back" aria-label="返回会话列表" title="返回会话列表">${ICONS.chevrons}</button>
          <span class="im-chat-avatar"></span>
          <div class="im-chat-titles">
            <div class="im-chat-title-row">
              <span class="im-chat-title"></span>
              <span class="im-chat-chips"></span>
            </div>
            <div class="im-chat-sub"></div>
          </div>
        </div>
        <div class="im-chat-tools"></div>
        <div class="im-chat-actions">
          <button type="button" class="im-icon-btn" data-act="refresh" title="刷新">${ICONS.refresh}</button>
          <button type="button" class="im-icon-btn im-hide-media-toggle${isHideMedia() ? " is-on" : ""}" data-act="hide-media" aria-pressed="${isHideMedia()}" title="${isHideMedia() ? "显示媒体（图片/视频）" : "隐藏媒体：纯文本摸鱼模式"}">${isHideMedia() ? ICONS.imageOff : ICONS.image}</button>
        </div>
      </div>
      <div class="im-chat-body"><div class="im-feed-col"></div></div>
      <div class="im-composer">
        <div class="im-composer-card">
          <div class="im-chat-compose" contenteditable="false" role="textbox" aria-multiline="true" data-placeholder="在原版页面评论"></div>
          <div class="im-composer-tools"><div class="spacer"></div><button type="button" class="im-send-btn">原版评论</button></div>
        </div>
      </div>`;
        (document.body || document.documentElement).appendChild(panel);
        bindComposer(panel);
        (_d = panel.querySelector('[data-act="narrow-back"]')) == null ? void 0 : _d.addEventListener("click", (e) => {
          e.stopPropagation();
          returnToListInNarrowView({ focusList: true });
        });
        panel.addEventListener("keydown", (e) => {
          if (e.key !== "Escape") return;
          if (e.isComposing || e.keyCode === 229) return;
          if (activeColleagueId() || detailView && detailView.classList.contains("is-open") || active || menu || document.querySelector(".im-search-view, .im-img-modal, .im-video-modal")) {
            return;
          }
          const vp = viewportLayout?.getState?.();
          if (vp && vp.isNarrow && vp.topicOpen) {
            e.preventDefault();
            e.stopPropagation();
            returnToListInNarrowView({ focusList: true });
          }
        });
        (_a = panel.querySelector('[data-act="hide-media"]')) == null ? void 0 : _a.addEventListener("click", (e) => {
          e.stopPropagation();
          const on = !isHideMedia();
          setHideMedia(on);
          ownership.toggleRootClass("im-hide-media", on);
          syncChatHeader(panel);
          const listBtn = document.querySelector(".im-list-panel .im-hide-media-toggle");
          if (listBtn) {
            listBtn.classList.toggle("is-on", on);
            listBtn.setAttribute("aria-pressed", String(on));
            listBtn.innerHTML = on ? ICONS.imageOff : ICONS.image;
            listBtn.title = on ? "显示媒体（图片/视频）" : "隐藏媒体：纯文本摸鱼模式";
          }
          toast(on ? "已开启纯文本摸鱼模式（隐藏图片与视频）" : "已恢复显示图片与视频");
        });
        (_b = panel.querySelector('[data-act="refresh"]')) == null ? void 0 : _b.addEventListener("click", (e) => {
          e.stopPropagation();
          refreshHomeFeed();
        });
        const body = panel.querySelector(".im-chat-body");
        const feed = body == null ? void 0 : body.querySelector(".im-feed-col");
        feed == null ? void 0 : feed.addEventListener("click", (e) => {
          if (e.target.closest('[data-act="relogin"]')) {
            clickNativeLogin();
            return;
          }
          if (e.target.closest('[data-act="refresh-feed"]')) {
            refreshHomeFeed();
            return;
          }
          if (e.target.closest('[data-act="refresh-native"]')) {
            nativeMode();
            return;
          }
          if (e.target.closest('[data-act="refresh-reload"]')) {
            location.reload();
          }
        });
        feed == null ? void 0 : feed.addEventListener("scroll", onChatScroll);
        feed == null ? void 0 : feed.addEventListener("wheel", onChatWheel, { passive: true });
        feed == null ? void 0 : feed.addEventListener("click", onMsgClick);
        feed == null ? void 0 : feed.addEventListener("pointerover", (e) => {
          const q = e.target.closest(".im-quote");
          if (q) showQuoteFloat(q);
        });
        feed == null ? void 0 : feed.addEventListener("pointerout", (e) => {
          const q = e.target.closest(".im-quote");
          if (!q) return;
          if (e.relatedTarget && (q.contains(e.relatedTarget) || (quoteFloat == null ? void 0 : quoteFloat.contains(e.relatedTarget)))) return;
          quoteFloatHide = setTimeout(hideQuoteFloat, 120);
        });
        (_c = panel.querySelector(".im-chat-avatar")) == null ? void 0 : _c.addEventListener("click", () => {
          var _a2;
          const h = (_a2 = panel.querySelector(".im-chat-avatar")) == null ? void 0 : _a2.dataset.handle;
          if (h) navigateX("/" + h);
        });
      }
      if (!panel.querySelector(".im-composer")) {
        panel.insertAdjacentHTML("beforeend", `
      <div class="im-composer">
        <div class="im-composer-card">
          <div class="im-chat-compose" contenteditable="false" role="textbox" aria-multiline="true" data-placeholder="在原版页面评论"></div>
          <div class="im-composer-tools"><div class="spacer"></div><button type="button" class="im-send-btn">原版评论</button></div>
        </div>
      </div>`);
        bindComposer(panel);
      }
      syncChatHeader(panel);
      syncChatMessages();
      return panel;
    }
    function syncComposerPlaceholder(panel) {
      const box = (panel || document).querySelector(".im-chat-compose");
      if (!box) return;
      box.dataset.placeholder = "在原版页面评论";
    }
    function bindComposer(panel) {
      var _a;
      if (!panel || panel.dataset.composeBound) return;
      panel.dataset.composeBound = "1";
      (_a = panel.querySelector(".im-send-btn")) == null ? void 0 : _a.addEventListener("click", () => {
        if (currentVideo()) nativeMode();
        else toast("先打开一个视频");
      });
    }
    function syncChatHeader(panel) {
      var _a, _b, _c, _d, _e, _f, _g;
      const id = chatIdFromRoute();
      const ava = panel.querySelector(".im-chat-avatar");
      const title = panel.querySelector(".im-chat-title");
      const chips = panel.querySelector(".im-chat-chips");
      const sub = panel.querySelector(".im-chat-sub");
      const refreshBtn = panel.querySelector("[data-act='refresh']");
      if (refreshBtn) refreshBtn.hidden = !(routeKind() === "explore" || routeKind() === "channel" || routeKind() === "following" || id === "explore" || id === "following");
      const mediaBtn = panel.querySelector(".im-hide-media-toggle");
      if (mediaBtn) {
        const on = isHideMedia();
        mediaBtn.classList.toggle("is-on", on);
        mediaBtn.setAttribute("aria-pressed", String(on));
        mediaBtn.innerHTML = on ? ICONS.imageOff : ICONS.image;
        mediaBtn.title = on ? "显示媒体（图片/视频）" : "隐藏媒体：纯文本摸鱼模式";
      }
      (_a = panel.querySelector(".im-chat-tabs")) == null ? void 0 : _a.remove();
      (_b = panel.querySelector(".im-channel-bar")) == null ? void 0 : _b.remove();
      syncComposerPlaceholder(panel);
      if (routeKind() === "search") {
        const q = new URLSearchParams(location.search).get("keyword") || new URLSearchParams(location.search).get("q") || "";
        const name2 = `搜索: “${q}”`;
        if (ava) {
          ava.style.display = "";
          delete ava.dataset.handle;
          ava.innerHTML = personAvatarHtml("im-chat-avatar", "搜索", "", "search");
        }
        if (title) title.textContent = name2;
        if (chips) chips.innerHTML = isMaskTitle() ? "" : `<a class="im-chat-chip">搜索</a>`;
        if (sub) sub.textContent = "全网视频";
        return;
      } else if (routeKind() === "bookmark" || id === "bookmark") {
        const isLikes = location.pathname.startsWith("/i/history/likes");
        const name2 = isLikes ? "我的喜欢" : "我的书签";
        if (ava) {
          ava.style.display = "";
          delete ava.dataset.handle;
          ava.innerHTML = personAvatarHtml("im-chat-avatar", name2, "", "bookmark");
        }
        if (title) title.textContent = "收藏中心";
        if (chips) chips.innerHTML = isMaskTitle() ? "" : `<a class="im-chat-chip">${isLikes ? "喜欢" : "书签"}</a>`;
        if (sub) sub.textContent = isLikes ? "已点赞的视频" : "已收藏的视频";
        return;
      }
      if (routeKind() === "profile" || id === "profile" || id.startsWith("user:")) {
        const handle = id.startsWith("user:") ? id.slice(5) : ((_c = location.pathname.match(/\/user\/profile\/([^/?#]+)/)) == null ? void 0 : _c[1]) || "";
        const name2 = handle || "个人主页";
        const tools = panel.querySelector(".im-chat-tools");
        const status = statusInfo();
        if (status) {
          const pinEl = panel.querySelector(".im-thread-pin");
          const headName = ((_d = pinEl == null ? void 0 : pinEl.querySelector(".im-thread-pin-name")) == null ? void 0 : _d.textContent) || name2;
          const headSub = ((_e = pinEl == null ? void 0 : pinEl.querySelector(".im-thread-pin-handle")) == null ? void 0 : _e.textContent) || "@" + handle;
          if (ava) {
            ava.style.display = "";
            delete ava.style.cursor;
            ava.dataset.handle = handle;
            ava.innerHTML = personAvatarHtml("im-chat-avatar", headName, "", handle);
          }
          if (title) title.textContent = headName;
          if (chips) chips.innerHTML = isMaskTitle() ? "" : `<a class="im-chat-chip">评论区</a>`;
          if (sub) sub.textContent = headSub.replace(/·\s*$/, "") || "@" + handle;
          if (tools) {
            tools.innerHTML = `<button type="button" class="im-icon-btn xim-back-btn" title="返回">${ICONS.chevrons}</button>`;
            (_f = tools.querySelector(".xim-back-btn")) == null ? void 0 : _f.addEventListener("click", () => {
              if (history.length > 1) history.back();
              else navigateX("/explore");
            });
          }
        } else {
          if (ava) {
            ava.style.display = "";
            delete ava.style.cursor;
            ava.dataset.handle = handle;
            ava.innerHTML = personAvatarHtml("im-chat-avatar", name2, "", handle);
          }
          if (title) title.textContent = name2;
          if (chips) chips.innerHTML = isMaskTitle() ? "" : `<a class="im-chat-chip">个人主页</a>`;
          const subInfo = handle ? "@" + handle : "B 站主页";
          if (sub) sub.textContent = subInfo.slice(0, 80);
          if (tools) {
            const me = (nativeProfilePath() || "").replace(/^\//, "").toLowerCase();
            const isMe = me && (me === handle.toLowerCase() || me.endsWith(handle.toLowerCase()));
            if (!isMe && handle) {
              tools.innerHTML = `<button type="button" class="im-profile-follow${""}" data-act="profile-follow" data-handle="${escapeHtml(handle)}">${"+ 关注"}</button>`;
              (_g = tools.querySelector('[data-act="profile-follow"]')) == null ? void 0 : _g.addEventListener("click", async (e) => {
                const btn = e.currentTarget;
                btn.disabled = true;
                const res = await toggleFollowOnProfile();
                btn.disabled = false;
                if (res.ok) {
                  btn.classList.toggle("on", res.following);
                  btn.textContent = res.following ? "已关注" : "+ 关注";
                  toast(res.following ? `已关注 @${handle}` : `已取消关注 @${handle}`);
                } else {
                  toast(res.msg || "操作失败，请重试");
                }
              });
            } else {
              tools.innerHTML = "";
            }
          }
        }
        return;
      }
      const pin = PINNED.find((p) => p.id === id) || PINNED[0];
      const name = displayTitle("pin:" + pin.id, pin.name);
      if (ava) {
        ava.style.display = "";
        ava.style.cursor = "";
        delete ava.dataset.handle;
        ava.innerHTML = personAvatarHtml("im-chat-avatar", name, "", pin.id);
      }
      if (title) title.textContent = name;
      if (chips) {
        if (isMaskTitle()) chips.innerHTML = "";
        else chips.innerHTML = `<a class="im-chat-chip">${escapeHtml(pin.tag || "工作台")}</a>`;
      }
      if (sub) sub.textContent = pin.handle || "";
    }
    function quoteHtml(q) {
      var _a, _b;
      const isVideo = !!(q.video && (q.video.src || q.video.hasVideo));
      const photos = (isVideo ? [] : q.photos && q.photos.length ? q.photos : q.cover ? [q.cover] : []).slice(0, 4);
      const cover = isVideo ? ((_a = q.video) == null ? void 0 : _a.poster) || q.cover || "" : photos[0] || "";
      const body = q.text || (isVideo ? "[视频]" : cover ? "[图片]" : "");
      const mediaHtml = isVideo ? `<div class="im-quote-video" data-href="${escapeHtml(q.href || "")}" data-src="${escapeHtml(((_b = q.video) == null ? void 0 : _b.src) || "")}">
        ${cover ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="im-video-fallback"></div>`}
        <span class="im-video-play">${ICONS.play}</span>
      </div>` : photos.length ? `<img class="im-quote-thumb" src="${escapeHtml(photos[0])}" alt="" loading="lazy" referrerpolicy="no-referrer">` : "";
      const photoHtml = photos.length ? `<div class="im-quote-pop-photos im-photos-${photos.length}">${photos.map((src) => `<img src="${escapeHtml(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join("")}</div>` : "";
      return `<div class="im-quote" role="link" tabindex="0" data-href="${escapeHtml(q.href || "")}" data-quote-key="${escapeHtml(q.key || "")}">
    <div class="im-quote-main">
      <span class="im-quote-name">${escapeHtml(q.name || "引用")}</span>
      <span class="im-quote-body">${linkifyText(body)}</span>
    </div>
    ${mediaHtml}
    <div class="im-quote-pop">
      <div class="im-quote-pop-name">${escapeHtml(q.name || "引用")}</div>
      <div class="im-quote-pop-body">${linkifyText(body)}</div>
      ${isVideo && cover ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : photoHtml}
    </div>
  </div>`;
    }
    async function playQuoteVideo(el) {
      var _a, _b;
      const quote = el.closest(".im-quote");
      const msg = el.closest(".im-msg");
      const body = el.closest(".im-detail-body");
      const poster = ((_a = (quote == null ? void 0 : quote.querySelector("img")) || el.querySelector("img")) == null ? void 0 : _a.src) || "";
      const postMatch = (v, poster2) => !poster2 || !(v == null ? void 0 : v.poster) || v.poster.split("?")[0] === poster2.split("?")[0];
      const pickV = (d) => {
        var _a2;
        const arr = (d == null ? void 0 : d.pin) ? [d.pin, ...d.replies || []] : [];
        let exact = null, fallback = null;
        for (const it of arr) {
          if (!it) continue;
          for (const v of [(_a2 = it.quote) == null ? void 0 : _a2.video, it.video]) {
            if (!(v == null ? void 0 : v.src)) continue;
            if (postMatch(v, poster)) {
              exact = v;
              break;
            }
            if (!fallback) fallback = v;
          }
          if (exact) break;
        }
        return exact || fallback;
      };
      const qHref = (quote == null ? void 0 : quote.dataset.href) || el.dataset.href || "";
      let statusId = ((_b = String(qHref).match(/status\/(\d+)/)) == null ? void 0 : _b[1]) || "";
      let src = el.dataset.src || posterVideoSrc();
      let p = poster || el.dataset.poster || "";
      const applyV = (v) => {
        if (v == null ? void 0 : v.src) {
          src = v.src;
          if (v.poster) p = v.poster;
        }
      };
      if (!src && statusId) {
        try {
          const detail = await fetchTweetDetail(statusId);
          applyV(pickV(detail));
        } catch {
        }
      }
      if (!src && (msg == null ? void 0 : msg.dataset.id)) {
        try {
          const detail = await fetchTweetDetail(msg.dataset.id);
          applyV(pickV(detail));
        } catch {
        }
      }
      if (!src && lastThreadDetail && body && body.dataset.pinId === lastThreadDetail.id) {
        applyV(pickV(lastThreadDetail.detail));
      }
      if (!src) {
        toast("视频未就绪，请重试");
        return;
      }
      openImVideoModal({ src, poster: p, tweetId: "" });
    }
    function openQuotedTweet(el) {
      var _a, _b;
      const href = (_a = el == null ? void 0 : el.dataset) == null ? void 0 : _a.href;
      if (href) {
        navigateX(href);
        return;
      }
      const key = (_b = el == null ? void 0 : el.dataset) == null ? void 0 : _b.quoteKey;
      if (!key) return;
      for (const card of document.querySelectorAll(".im-quote")) {
        if (card === el) continue;
        if (card.dataset.quoteKey === key) {
          openQuotedTweet(card);
          return;
        }
      }
    }
    let quoteFloat = null;
    let quoteFloatHide = 0;
    function hideQuoteFloat() {
      clearTimeout(quoteFloatHide);
      if (quoteFloat) quoteFloat.hidden = true;
    }
    function showQuoteFloat(anchor) {
      clearTimeout(quoteFloatHide);
      const src = anchor.querySelector(".im-quote-pop");
      if (!src) return;
      if (quoteFloat && !quoteFloat.hidden && quoteFloat.dataset.href === (anchor.dataset.href || "") && quoteFloat.dataset.quoteKey === (anchor.dataset.quoteKey || "")) return;
      if (!quoteFloat) {
        quoteFloat = document.createElement("div");
        quoteFloat.className = "im-quote-float";
        quoteFloat.addEventListener("pointerenter", () => clearTimeout(quoteFloatHide));
        quoteFloat.addEventListener("pointerleave", () => {
          quoteFloatHide = setTimeout(hideQuoteFloat, 120);
        });
        quoteFloat.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          hideQuoteFloat();
          openQuotedTweet(quoteFloat);
        });
        document.body.appendChild(quoteFloat);
      }
      quoteFloat.innerHTML = src.innerHTML;
      quoteFloat.dataset.href = anchor.dataset.href || "";
      quoteFloat.dataset.quoteKey = anchor.dataset.quoteKey || "";
      quoteFloat.hidden = false;
      const r = anchor.getBoundingClientRect();
      const w = Math.min(360, window.innerWidth - 16);
      quoteFloat.style.cssText = `position:fixed;left:${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px;top:${r.bottom + 6}px;width:${w}px;z-index:10050;`;
      const pr = quoteFloat.getBoundingClientRect();
      if (pr.bottom > window.innerHeight - 8) {
        quoteFloat.style.top = `${Math.max(8, r.top - pr.height - 6)}px`;
      }
    }
    function extrasHtml(t) {
      var _a, _b, _c;
      let h = "";
      if (t.video) {
        const poster = t.video.poster || "";
        h += `<div class="im-video" data-src="${escapeHtml(t.video.src || "")}" data-href="${escapeHtml(t.href || "")}" data-tweet="${escapeHtml(t.id || "")}">${poster ? `<img src="${escapeHtml(poster)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="im-video-fallback"></div>`}<span class="im-video-play">${ICONS.play}</span></div>`;
      } else if (((_a = t.linkCard) == null ? void 0 : _a.href) || ((_b = t.linkCard) == null ? void 0 : _b.title)) {
        const c = t.linkCard;
        h += `<div class="im-link-card" data-href="${escapeHtml(c.href || "")}">${c.img ? `<img class="im-link-thumb" src="${escapeHtml(c.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}<div class="im-link-main"><span class="im-link-title">${escapeHtml(c.title || c.href || "")}</span><span class="im-link-domain">${escapeHtml(c.domain || "")}</span></div></div>`;
      }
      if ((_c = t.poll) == null ? void 0 : _c.length) {
        h += `<div class="im-poll"><div class="im-poll-hint">投票 · 只读</div><div class="im-poll-opts">${t.poll.map((o) => `<div class="im-poll-opt"><span class="im-poll-check">${ICONS.check}</span><span>${escapeHtml(o)}</span></div>`).join("")}</div></div>`;
      }
      return h;
    }
    function snip(s) {
      const t = String(s || "").replace(/\s+/g, " ").trim();
      return t.length > 64 ? [...t].slice(0, 64).join("") + "…" : t;
    }
    function photosOf(t) {
      const filtered = (t.photos || []).filter((src) => !(t.video && (src === t.video.poster || /video_thumb|amplify_video/.test(src))));
      return t.isComment ? filtered : filtered.slice(0, 4);
    }
    function msgHtml(t, forceReal) {
      const side = t.mine ? "me" : "other";
      const ava = personAvatarHtml("im-msg-avatar", t.name, t.avatar, t.id || t.handle, !!forceReal);
      const ps = photosOf(t);
      const as = t.alts || [];
      const photos = ps.length ? `<div class="im-msg-photos im-photos-${Math.min(4, ps.length)}">${ps.map((src, i) => `<div class="im-photo">${as[i] ? '<span class="im-alt-badge">ALT</span>' : ""}<img src="${escapeHtml(src)}" alt="" loading="lazy" referrerpolicy="no-referrer"></div>`).join("")}</div>` : "";
      const quote = t.quote ? quoteHtml(t.quote) : "";
      const replyQuote = t.isComment && t.historicalQuote ? `<div class="im-comment-quote" data-historical-quote="1">${escapeHtml(t.historicalQuote.quoteText || `回复 @${t.historicalQuote.targetName}`)}</div>` : t.isComment && t.replyRef ? `<div class="im-comment-quote" data-historical-quote="1">回复 ${escapeHtml(t.replyRef.name)}${t.replyRef.snippet ? "：" + escapeHtml(t.replyRef.snippet) : ""}</div>` : t.replyRef ? `<div class="im-reply-quote" role="link" tabindex="0" data-href="${escapeHtml(t.replyRef.href || "")}" data-handle="@${escapeHtml(t.replyRef.handle || "")}">
        <span class="im-reply-quote-tag">回复</span>
        <span class="im-reply-quote-main">
          <span class="im-quote-name">@${escapeHtml(t.replyRef.handle || "")}</span>
          <span class="im-quote-body">${escapeHtml(t.replyRef.snippet || "")}</span>
        </span>
      </div>` : "";
      const long = t.isNote || (t.text || "").length > 240;
      const body = `<div class="im-tw-body${long ? " im-longtext" : ""}"${long ? ' title="点击展开全部"' : ""}>${t.html ? t.html : escapeHtml(t.text || "").replace(/\n/g, "<br>")}</div>`;
      const extras = extrasHtml(t);
      const handle = t.handle || "";
      const context = t.reposter ? `<div class="im-repost-tag">${ICONS.repost}<span><b>${escapeHtml(t.reposter)}</b> 转发了</span></div>` : "";
      const livetag = t.live ? `<div class="im-live-tag"><span class="im-live-dot"></span><span>LIVE · 实时音频</span></div>` : "";
      const nameMark = t.verified ? ICONS.verified : "";
      const sourceTag = t.sourceLabel ? `<span class="im-msg-source">${escapeHtml(t.sourceLabel)}</span>` : "";
      const metaHtml = `<span class="im-msg-meta">${sourceTag}<span>${escapeHtml(fmtXTime(t.datetime, t.time))}${t.threadIdx ? ` · 线程 ${t.threadIdx}` : ""}</span></span>`;
      const translated = t.translated ?? "";
      const transBtnHtml = "";
      const statsSummary = [
        t.replyCount ? `评论 ${t.replyCount}` : "",
        t.rtCount ? `收藏 ${t.rtCount}` : "",
        t.likeCount ? `点赞 ${t.likeCount}` : "",
        t.bookmarkCount ? `书签 ${t.bookmarkCount}` : "",
        t.viewCount ? `浏览 ${t.viewCount}` : ""
      ].filter(Boolean).join(" · ");
      const bubbleTitle = statsSummary ? ` title="${escapeHtml(statsSummary)}"` : long ? ' title="点击展开全部"' : "";
      const followTag = t.canFollow && !t.mine && handle ? `<button type="button" class="im-msg-follow${t.isFollowing ? " on" : ""}" data-id="${escapeHtml(t.id)}" data-handle="${escapeHtml(handle)}" title="${t.isFollowing ? "已关注" : "关注"} @${escapeHtml(handle)}">${t.isFollowing ? "已关注" : "+ 关注"}</button>` : "";
      const fieldSig = computeFeedFieldSig(t);
      const commentAttrs = t.isComment ? ` data-comment-key="${escapeHtml(t.commentKey || t.id)}" data-rpid="${escapeHtml(t.rpid || "")}" data-identity-confidence="${escapeHtml(t.identityConfidence || "")}" data-recycled="${t.recycled ? "1" : "0"}"${(t.emojis || []).length ? ` data-emojis="${escapeHtml(t.emojis.join(","))}"` : ""}` : "";
      const repliesLinkText = t.subPaginationLabel || `${t.replyCount}${t.replyCountKnown === false ? "+" : ""} 条回复`;
      return `<div class="im-msg im-msg-${side}${t.isSub || t.repliedTo ? " is-sub" : ""}" data-native-content="${t.nativeContent ? "true" : "false"}" data-comment="${t.isComment ? "true" : "false"}"${commentAttrs} data-id="${escapeHtml(t.id)}" data-href="${escapeHtml(t.href || "")}" data-part="${escapeHtml(t.part || "")}" data-start-time="${escapeHtml(t.startTime || "")}" data-source="${escapeHtml(t.sourceLabel || "")}" data-card-state="live" data-field-sig="${escapeHtml(fieldSig)}" data-handle="${escapeHtml(handle)}" data-profile="${escapeHtml(t.profileHref || "")}" data-translated="${escapeHtml(String(translated))}">
    ${ava}
    <div class="im-msg-content">
      <span class="im-msg-head">
        <span class="im-msg-name" title="@${escapeHtml(handle)}" style="cursor:pointer">${escapeHtml(t.name)}${nameMark}</span>${followTag}${forceReal ? "" : metaHtml}
      </span>
      <div class="im-msg-bubble"${bubbleTitle}>${context}${livetag}${replyQuote}${quote}${body}${extras}${photos}</div>
      ${t.isComment && t.showRepliesLink ? `<button type="button" class="im-comment-replies-link" data-comment-id="${escapeHtml(t.id)}" aria-expanded="false">${ICONS.msg}<span>${escapeHtml(repliesLinkText)}</span></button>` : ""}
      ${forceReal ? metaHtml : ""}
      ${t.isComment ? `<button type="button" class="im-inline-reply" data-action="native-reply" title="回复 ${escapeHtml(t.name)}">回复</button>` : ""}
      <div class="im-msg-tools">
        ${t.nativeContent ? `<button type="button" class="im-msg-tool" data-action="native-open">打开剧集</button>` : `
        ${transBtnHtml}
        ${t.isComment ? `<button type="button" class="im-msg-tool" data-action="native-reply" data-name="回复" title="回复这条评论">${ICONS.send}</button>` : ""}
        <button type="button" class="im-msg-tool" data-action="thread" data-name="评论" data-count="${escapeHtml(t.replyCount || "")}">${ICONS.msg}${t.replyCount ? `<span class="im-tool-num">${escapeHtml(t.replyCount)}</span>` : ""}</button>
        <button type="button" class="im-msg-tool${t.retweeted ? " is-retweeted" : ""}" data-action="repost" data-name="收藏" data-count="${escapeHtml(t.rtCount || "")}">${ICONS.repost}${t.rtCount ? `<span class="im-tool-num">${escapeHtml(t.rtCount)}</span>` : ""}</button>
        <button type="button" class="im-msg-tool${t.liked ? " is-liked" : ""}" data-action="like" data-name="点赞" data-count="${escapeHtml(t.likeCount || "")}">${t.liked ? ICONS.heartFilled : ICONS.plus}${t.likeCount ? `<span class="im-tool-num">${escapeHtml(t.likeCount)}</span>` : ""}</button>
        ${t.viewCount ? `<button type="button" class="im-msg-tool" data-action="analytics" data-name="浏览" data-count="${escapeHtml(t.viewCount)}">${ICONS.chart}<span class="im-tool-num">${escapeHtml(t.viewCount)}</span></button>` : ""}
`}
      </div>
    </div>
  </div>`;
    }
    function emptyFeedPlaceholderHtml() {
      const hasLoginBtn = !!document.querySelector(".login-btn, [class*='login-btn']");
      return `<div class="im-chat-empty">
      <p>正在同步${escapeHtml(pinnedById(chatIdFromRoute()).handle || "B站推荐流")}…</p>
      ${hasLoginBtn ? '<p style="font-size:12px;color:var(--im-text-3);margin-top:6px;">检测到未登录状态，点击下方按钮唤起登录：</p><button type="button" class="im-guide-btn" data-act="relogin" style="margin-top:8px;">呼起登录</button>' : '<p style="font-size:12px;color:var(--im-text-3);margin-top:6px;">如果一直无内容，可刷新重试或切回原版页面检查</p><div style="display:flex;gap:8px;justify-content:center;margin-top:8px;"><button type="button" class="im-guide-btn" data-act="refresh-feed">刷新信息流</button><button type="button" class="im-guide-btn" data-act="refresh-native">切回原版页面</button></div>'}
    </div>`;
    }
    function patchFeedMsgEl(oldEl, t) {
      if (!oldEl || !t) return;
      const nextSig = computeFeedFieldSig(t);
      oldEl.setAttribute("data-card-state", "live");
      if (oldEl.dataset.fieldSig === nextSig) {
        syncMsgToolStates(oldEl, t);
        return;
      }
      const me = nativeProfilePath();
      if (me && t.handle && me.replace(/^\//, "") === t.handle) t.mine = true;
      oldEl.outerHTML = msgHtml(t);
    }
    function syncChatMessages({ fullScan = false } = {}) {
      syncNativeCommentEditor();
      syncSearchView();
      if (syncDetailDrawer()) return;
      const panel = document.querySelector(".im-chat-panel");
      if (panel) syncChatHeader(panel);
      const body = document.querySelector(".im-feed-col");
      if (!body) return;
      if (routeKind() === "search") {
        if (!body.querySelector("[data-open-search]")) {
          body.innerHTML = '<div class="im-chat-empty"><button data-open-search>打开搜索结果</button></div>';
          body.querySelector("[data-open-search]").addEventListener("click", openSearchView);
        }
        return;
      }
      if (routeKind() === "profile" || getChatId() === "profile") {
        syncSceneCards(body);
        syncProfileFeed(body);
        return;
      }
      syncSceneCards(body);
      const shouldFull = fullScan || !feedEngine.isInitialized();
      const res = shouldFull ? feedEngine.runFullScan(document, { routeKind: routeKind(), includeCurrentVideo: true }) : feedEngine.flushIncremental({
        routeKind: routeKind(),
        virtualScrollActive: isVirtualScrollContext()
      });
      if (res.batchCompleted) {
        clearBatchFallbackTimer();
      }
      const me = nativeProfilePath();
      const escId = (id) => typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : String(id).replace(/"/g, '\\"');
      if (res.added.length || res.updated.length) {
        const emptyEl = body.querySelector(".im-chat-empty");
        if (emptyEl) emptyEl.remove();
      }
      for (const ch of res.updated) {
        const t = ch.item;
        seen.add(t.id);
        const oldEl = body.querySelector(`.im-msg[data-id="${escId(t.id)}"]`);
        if (oldEl) {
          patchFeedMsgEl(oldEl, t);
        } else {
          if (me && t.handle && me.replace(/^\//, "") === t.handle) t.mine = true;
          body.insertAdjacentHTML("beforeend", msgHtml(t));
        }
      }
      for (const t of res.added) {
        seen.add(t.id);
        if (me && t.handle && me.replace(/^\//, "") === t.handle) t.mine = true;
        if (!body.querySelector(`.im-msg[data-id="${escId(t.id)}"]`)) {
          body.insertAdjacentHTML("beforeend", msgHtml(t));
        }
      }
      for (const recycledId of res.recycled) {
        const oldEl = body.querySelector(`.im-msg[data-id="${escId(recycledId)}"]`);
        if (oldEl) oldEl.setAttribute("data-card-state", "recycled");
      }
      for (const removedId of res.removed) {
        seen.delete(removedId);
        const oldEl = body.querySelector(`.im-msg[data-id="${escId(removedId)}"]`);
        if (oldEl) oldEl.remove();
      }
      if (!body.querySelector(".im-msg")) {
        if (!feedEngine.isBatchActive() && !body.querySelector(".im-chat-empty")) {
          body.innerHTML = emptyFeedPlaceholderHtml();
        }
        return;
      }
      if (res.added.length && body.scrollHeight <= body.clientHeight + 120) loadMoreFeed();
    }
    function nearBottom(el) {
      return el.scrollTop + el.clientHeight >= el.scrollHeight - 320;
    }
    let _feedSyncTimer = 0;
    function scheduleFeedSync() {
      if (_feedSyncTimer) return;
      const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
      const setT = activeSessionScope ? activeSessionScope.setTimeout : window.setTimeout;
      _feedSyncTimer = setT(() => {
        _feedSyncTimer = 0;
        if (lifecycle && !lifecycle.isGenerationActive(reqGen)) return;
        syncChatMessages();
      }, 700);
    }
    function onChatScroll(e) {
      hideQuoteFloat();
      if (nearBottom(e.currentTarget)) {
        loadMoreFeed(e.currentTarget.scrollTop > 0);
        scheduleFeedSync();
      }
    }
    function onChatWheel(e) {
      if (e.deltaY <= 0) return;
      if (nearBottom(e.currentTarget)) {
        loadMoreFeed(true);
        scheduleFeedSync();
      }
    }
    let detailRenderedHref = "";
    let lastThreadDetail = null;
    function computeCommentBatchSig(list, pg) {
      return JSON.stringify([
        pg || null,
        (list || []).map((t) => [t.id, t.text, t.avatar, t.time, t.subPaginationLabel, t.hasMore, t.recycled, t.photos, t.emojis, t.historicalQuote, t.replies])
      ]);
    }
    function applyCommentBatch(noteId, replies) {
      var _a, _b;
      if (!(replies == null ? void 0 : replies.length)) return 0;
      if (!commentsManager.isTokenCurrent({ videoId: noteId })) return 0;
      const detail = (lastThreadDetail == null ? void 0 : lastThreadDetail.id) === noteId ? lastThreadDetail.detail : { pin: ((_a = lastThreadDetail == null ? void 0 : lastThreadDetail.detail) == null ? void 0 : _a.pin) || null, replies: [] };
      if (!detail.pin && ((_b = lastThreadDetail == null ? void 0 : lastThreadDetail.detail) == null ? void 0 : _b.pin)) detail.pin = lastThreadDetail.detail.pin;
      const prevList = detail.replies || [];
      const mainPg = commentsManager.getRootPaginationState(noteId);
      const prevSig = detail._renderSig || computeCommentBatchSig(prevList, mainPg);
      const nextSig = computeCommentBatchSig(replies, mainPg);
      if (nextSig === prevSig && prevList.length === replies.length) {
        detail._renderSig = nextSig;
        syncCommentThread();
        return prevList.length;
      }
      detail._renderSig = nextSig;
      detail.replies = replies;
      lastThreadDetail = { id: noteId, detail };
      renderDetailThread(detail);
      return replies.length;
    }
    async function fillCommentsLater(noteId, el, loadedHref) {
      const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
      const tokens = commentsManager.getTokens();
      for (let i = 0; i < 15; i++) {
        await new Promise((r) => activeSessionScope ? activeSessionScope.setTimeout(r, 260) : setTimeout(r, 260));
        if (lifecycle && !lifecycle.isGenerationActive(reqGen)) return;
        if (!commentsManager.isTokenCurrent({ ...tokens, videoId: noteId })) return;
        if (detailView !== el || !el.classList.contains("is-open") || !(detailRenderedHref == null ? void 0 : detailRenderedHref.includes(noteId))) return;
        const replies = collectNoteComments(noteId);
        if (replies.length) {
          applyCommentBatch(noteId, replies);
          const allHaveAvatar = replies.every((r) => !!r.avatar);
          if (allHaveAvatar && i >= 2) break;
        }
      }
      if (lifecycle && !lifecycle.isGenerationActive(reqGen)) return;
      if (!commentsManager.isTokenCurrent({ ...tokens, videoId: noteId })) return;
      if ((lastThreadDetail == null ? void 0 : lastThreadDetail.id) === noteId) {
        lastThreadDetail.detail.commentsPending = false;
        if (!(lastThreadDetail.detail.replies || []).length) renderDetailThread(lastThreadDetail.detail);
      }
    }
    let commentPaging = false;
    function onDetailBodyScroll() {
      hideQuoteFloat();
    }
    function renderDetailThread(detail) {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i;
      const el = detailView;
      if (!el) return;
      const dbody = el.querySelector(".im-detail-body");
      if (!dbody) return;
      let pt = detail.pin;
      const existingPin = dbody.querySelector(".im-thread-pin");
      if (existingPin) {
        const exName = ((_b = (_a = existingPin.querySelector(".im-thread-pin-name")) == null ? void 0 : _a.textContent) == null ? void 0 : _b.trim()) || "";
        const exText = ((_d = (_c = existingPin.querySelector(".im-thread-pin-body")) == null ? void 0 : _c.textContent) == null ? void 0 : _d.trim()) || "";
        const exAva = ((_e = existingPin.querySelector(".im-thread-pin-avatar img")) == null ? void 0 : _e.getAttribute("src")) || "";
        const exPhotos = Array.from(existingPin.querySelectorAll(".im-thread-pin-photos img")).map((i) => i.src).filter(Boolean);
        if (!pt) {
          pt = {
            name: exName,
            text: exText,
            avatar: exAva,
            photos: exPhotos,
            handle: existingPin.dataset.handle || ""
          };
        } else {
          if ((!pt.name || pt.name === "UP主") && exName && exName !== "UP主") pt.name = exName;
          if ((!pt.text || pt.text === "分享了一篇视频") && exText && exText !== "分享了一篇视频") pt.text = exText;
          if (!pt.avatar && exAva) pt.avatar = exAva;
          if (!((_f = pt.photos) == null ? void 0 : _f.length) && exPhotos.length) pt.photos = exPhotos;
        }
      }
      const title = el.querySelector(".im-detail-title");
      const sub = el.querySelector(".im-detail-sub");
      if (title) title.textContent = (pt == null ? void 0 : pt.name) || "视频详情";
      if (sub) sub.textContent = (pt == null ? void 0 : pt.handle) ? `@${pt.handle} · 评论区` : "评论区";
      const ownerLast = /* @__PURE__ */ new Map();
      let html = pt ? threadPinHtml(pt) : `<div class="im-chat-empty"><p>未找到该视频</p></div>`;
      let prevT = null;
      let threadRun = 0;
      for (const t of detail.replies || []) {
        if (!t.isComment) {
          const target = t.replyTo || t.repliedTo;
          if (target) {
            const ref = ownerLast.get(target);
            t.replyRef = {
              handle: target,
              href: (ref == null ? void 0 : ref.href) || "",
              snippet: ((_g = t.replyRef) == null ? void 0 : _g.snippet) || (ref == null ? void 0 : ref.snippet) || ""
            };
          }
          const last = ownerLast.get(t.handle || "");
          ownerLast.set(t.handle || "", { href: t.href || "", snippet: (last == null ? void 0 : last.snippet) || snip(t.text || "") });
          t.threadIdx = 0;
          if (prevT && t.handle && t.handle === prevT.handle) {
            const d0 = prevT.datetime ? new Date(prevT.datetime).getTime() : 0;
            const d1 = t.datetime ? new Date(t.datetime).getTime() : 0;
            if (d0 && d1 && d1 >= d0 && d1 - d0 < 9e4) threadRun += 1;
            else threadRun = 0;
          } else {
            threadRun = 0;
          }
          if (threadRun > 0) t.threadIdx = threadRun + 1;
        }
        html += msgHtml(t, true);
        prevT = t;
      }
      const mainPg = commentsManager.getRootPaginationState((pt == null ? void 0 : pt.id) || void 0);
      detail._renderSig = computeCommentBatchSig(detail.replies || [], mainPg);
      if (!(detail.replies || []).length) {
        html += detail.commentsPending ? `<div class="im-detail-loading">正在加载评论区…</div>` : `<div class="im-chat-empty"><p>尚未读取到原站评论，可点击加载更多或切回原版查看</p></div>`;
        if (mainPg.status !== "idle" || mainPg.hasMore === true || mainPg.knownTotal !== null) {
          html += renderRootPaginationHtml(mainPg);
        }
      } else {
        html += renderRootPaginationHtml(mainPg);
      }
      const keepTop = dbody.dataset.pinId && pt && dbody.dataset.pinId === pt.id ? dbody.scrollTop : 0;
      dbody.dataset.sig = pt ? pt.id : html;
      playerBorrow.reconcileReplacement();
      const nativeHost = dbody.querySelector("#bilibili-player");
      const keepMedia = nativeHost && pt && playerBorrow.getState().borrowed && playerBorrow.getState().contentId === pt.id;
      const oldMedia = keepMedia ? nativeHost.closest(".im-video") : null;
      if (oldMedia) oldMedia.remove();
      else if (playerBorrow.getState().borrowed) {
        playerBorrow.release({ pauseMedia: true, reason: "detail-re-render" });
      }
      dbody.innerHTML = html;
      if (oldMedia) (_h = dbody.querySelector(".im-thread-pin .im-video")) == null ? void 0 : _h.replaceWith(oldMedia);
      if (pt) {
        dbody.dataset.pinId = pt.id;
        (_i = dbody.querySelector(".im-thread-pin")) == null ? void 0 : _i.setAttribute("data-pin-id", pt.id);
      }
      if (keepTop) dbody.scrollTop = keepTop;
      syncCommentThread();
    }
    function openTweetDetail(href, contextEl) {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p;
      const target = parseVideoTarget(href);
      if (!target) {
        toast("视频链接无效或不受支持，请切回原版页面查看");
        return;
      }
      if (!isSamePlaybackTarget(location.href, target.targetUrl)) {
        saveVideoReturnOrigin(target);
        navigateX(target.targetUrl);
        return;
      }
      const statusId = target.contentId;
      const host = document.querySelector(".im-chat-body");
      const el = host && ensureDetailView();
      if (!el) return;
      const ctx = contextEl == null ? void 0 : contextEl.closest(".im-msg");
      let pt = null;
      if (ctx) {
        const avaImg = ctx.querySelector(".im-msg-avatar img, img");
        const photos = Array.from(ctx.querySelectorAll(".im-msg-photos img")).map((i) => i.src).filter(Boolean);
        const likeBtn = ctx.querySelector("[data-action='like']");
        const repostBtn = ctx.querySelector("[data-action='repost']");
        const replyBtn = ctx.querySelector("[data-action='thread']");
        pt = {
          id: statusId || ctx.dataset.id,
          name: ((_b = (_a = ctx.querySelector(".im-msg-name")) == null ? void 0 : _a.textContent) == null ? void 0 : _b.trim()) || "视频",
          handle: ctx.dataset.handle || "",
          profileHref: ctx.dataset.profile || "",
          avatar: (avaImg == null ? void 0 : avaImg.getAttribute("src")) || (avaImg == null ? void 0 : avaImg.src) || "",
          text: ((_d = (_c = ctx.querySelector(".im-tw-body")) == null ? void 0 : _c.textContent) == null ? void 0 : _d.trim()) || "",
          photos,
          images: photos,
          likeCount: ((_e = likeBtn == null ? void 0 : likeBtn.querySelector(".im-tool-num")) == null ? void 0 : _e.textContent) || "",
          rtCount: ((_f = repostBtn == null ? void 0 : repostBtn.querySelector(".im-tool-num")) == null ? void 0 : _f.textContent) || "",
          replyCount: ((_g = replyBtn == null ? void 0 : replyBtn.querySelector(".im-tool-num")) == null ? void 0 : _g.textContent) || "",
          liked: (likeBtn == null ? void 0 : likeBtn.classList.contains("is-liked")) || false,
          retweeted: (repostBtn == null ? void 0 : repostBtn.classList.contains("is-retweeted")) || false,
          href: ctx.dataset.href || target.targetUrl,
          part: ctx.dataset.part || target.part,
          startTime: ctx.dataset.startTime || target.startTime,
          time: ((_i = (_h = ctx.querySelector(".im-msg-meta")) == null ? void 0 : _h.textContent) == null ? void 0 : _i.trim()) || ""
        };
      }
      if (statusId) {
        const art = findTweetArticle(statusId);
        const fromArt = art && extractTweet2(art);
        if (fromArt) {
          if (!pt) {
            pt = fromArt;
          } else {
            if (!pt.name || pt.name === "UP主") pt.name = fromArt.name;
            if (!pt.avatar) pt.avatar = fromArt.avatar;
            if (!pt.handle || pt.handle === "UP主") pt.handle = fromArt.handle;
            if (!pt.profileHref) pt.profileHref = fromArt.profileHref;
            if (!((_j = pt.photos) == null ? void 0 : _j.length) && ((_k = fromArt.photos) == null ? void 0 : _k.length)) pt.photos = fromArt.photos;
            if ((!pt.text || pt.text === "分享了一篇视频") && fromArt.text) pt.text = fromArt.text;
          }
        }
        const cached = getCachedNoteFromState(statusId);
        if (cached) {
          const fromCached = pinFromNoteObject(cached);
          if (fromCached) {
            if (!pt) {
              pt = fromCached;
            } else {
              if (fromCached.text && fromCached.text.length > (((_l = pt.text) == null ? void 0 : _l.length) || 0)) pt.text = fromCached.text;
              if (((_m = fromCached.photos) == null ? void 0 : _m.length) && fromCached.photos.length > (((_n = pt.photos) == null ? void 0 : _n.length) || 0)) pt.photos = fromCached.photos;
              if (!pt.avatar && fromCached.avatar) pt.avatar = fromCached.avatar;
            }
          }
        }
      }
      setDetailOpen(true);
      detailRenderedHref = (pt == null ? void 0 : pt.href) || target.targetUrl;
      console.info(`[xhs-im:detail-open] path=${location.pathname} href=${detailRenderedHref} statusId=${statusId} pt=${!!pt}`);
      const dbody = el.querySelector(".im-detail-body");
      const title = el.querySelector(".im-detail-title");
      const sub = el.querySelector(".im-detail-sub");
      if (title) title.textContent = (pt == null ? void 0 : pt.name) || ((_o = pt == null ? void 0 : pt.author) == null ? void 0 : _o.name) || "视频详情";
      if (sub) sub.textContent = ((_p = pt == null ? void 0 : pt.author) == null ? void 0 : _p.name) ? `@${pt.author.name} · 评论区` : (pt == null ? void 0 : pt.handle) ? `@${pt.handle} · 评论区` : "评论区";
      dbody.dataset.sig = target.targetUrl;
      dbody.innerHTML = (pt ? threadPinHtml(pt) : `<div class="im-chat-empty"><p>正在加载视频…</p></div>`) + `<div class="im-detail-loading">正在加载评论区…</div>`;
      if (statusId) {
        const loadedHref = detailRenderedHref;
        const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
        syncCommentsVideoScope({ preserveCache: true });
        const reqTokens = commentsManager.getTokens();
        const failView = (what) => {
          if (lifecycle && !lifecycle.isGenerationActive(reqGen)) return;
          if (!commentsManager.isTokenCurrent({ ...reqTokens, videoId: statusId })) return;
          console.warn(`[xhs-im:detail] 加载失败(${what}) id=${statusId}`);
          const loading = dbody.querySelector(".im-detail-loading");
          if (loading) {
            loading.outerHTML = `<div class="im-chat-empty"><p>评论区加载失败（${escapeHtml(what)}）</p></div>`;
            return;
          }
          dbody.innerHTML = `<div class="im-chat-empty"><p>该视频加载失败（${escapeHtml(what)}）</p>
        <a class="im-native-open" href="${escapeHtml(target.targetUrl)}" target="_blank" rel="noopener">在B 站打开</a></div>`;
        };
        fetchTweetDetail(statusId).then((detail) => {
          if (lifecycle && !lifecycle.isGenerationActive(reqGen)) return;
          if (!commentsManager.isTokenCurrent({ ...reqTokens, videoId: statusId })) return;
          if (detailView !== el || !el.classList.contains("is-open") || !isSamePlaybackTarget(detailRenderedHref, loadedHref)) return;
          if (detail) {
            try {
              lastThreadDetail = { id: statusId, detail };
              renderDetailThread(detail);
              if (!(detail.replies || []).length) fillCommentsLater(statusId, el, loadedHref);
            } catch (err) {
              console.error("[xhs-im:detail] 渲染评论抛异常:", err);
              failView("渲染异常");
            }
          } else {
            failView("接口未返回");
          }
        }).catch((err) => {
          console.error("[xhs-im:detail] fetch 评论抛异常:", err && err.message);
          failView("网络/接口错误");
        });
      }
    }
    function syncMsgToolStates(el, t) {
      if (!el || !t) return;
      const likeBtn = el.querySelector('[data-action="like"]');
      if (likeBtn && t.liked !== void 0) {
        const isLiked = !!t.liked;
        if (likeBtn.classList.contains("is-liked") !== isLiked) {
          likeBtn.classList.toggle("is-liked", isLiked);
          likeBtn.innerHTML = (isLiked ? ICONS.heartFilled : ICONS.plus) + (t.likeCount ? `<span class="im-tool-num">${escapeHtml(t.likeCount)}</span>` : "");
        }
        if (t.likeCount && likeBtn.dataset.count !== t.likeCount) {
          likeBtn.dataset.count = t.likeCount;
          const num = likeBtn.querySelector(".im-tool-num");
          if (num) num.textContent = t.likeCount;
        }
      }
      const rtBtn = el.querySelector('[data-action="repost"]');
      if (rtBtn && t.retweeted !== void 0) {
        rtBtn.classList.toggle("is-retweeted", !!t.retweeted);
        if (t.rtCount && rtBtn.dataset.count !== t.rtCount) {
          rtBtn.dataset.count = t.rtCount;
          const num = rtBtn.querySelector(".im-tool-num");
          if (num) num.textContent = t.rtCount;
        }
      }
      const bmBtn = el.querySelector('[data-action="bookmark"]');
      if (bmBtn && t.bookmarked !== void 0) {
        const isBm = !!t.bookmarked;
        if (bmBtn.classList.contains("is-bookmarked") !== isBm) {
          bmBtn.classList.toggle("is-bookmarked", isBm);
          bmBtn.innerHTML = (isBm ? ICONS.bookmarkFill : ICONS.bookmark) + (t.bookmarkCount ? `<span class="im-tool-num">${escapeHtml(t.bookmarkCount)}</span>` : "");
        }
        if (t.bookmarkCount && bmBtn.dataset.count !== t.bookmarkCount) {
          bmBtn.dataset.count = t.bookmarkCount;
          const num = bmBtn.querySelector(".im-tool-num");
          if (num) num.textContent = t.bookmarkCount;
        }
      }
    }
    async function handleToolLike(btn, id, art) {
      var _a;
      if (!id) return;
      const wasLiked = btn.classList.contains("is-liked");
      const nextLiked = !wasLiked;
      const prevCount = btn.dataset.count || "";
      btn.classList.toggle("is-liked", nextLiked);
      const curVal = parseCountValue(prevCount);
      const optVal = Math.max(0, curVal + (nextLiked ? 1 : -1));
      const optCount = optVal > 0 ? curVal > 0 ? formatCount(optVal) : "1" : "";
      btn.dataset.count = optCount;
      btn.innerHTML = (nextLiked ? ICONS.heartFilled : ICONS.plus) + (optCount ? `<span class="im-tool-num">${escapeHtml(optCount)}</span>` : "");
      const res = await toggleLike(id);
      if (res.ok) {
        if (res.count !== void 0 && res.count !== "") {
          btn.dataset.count = res.count;
          const numSpan = btn.querySelector(".im-tool-num");
          if (numSpan) numSpan.textContent = res.count;
          else btn.insertAdjacentHTML("beforeend", `<span class="im-tool-num">${escapeHtml(res.count)}</span>`);
        }
        if (res.liked !== void 0) {
          btn.classList.toggle("is-liked", res.liked);
          (_a = btn.querySelector("svg")) == null ? void 0 : _a.remove();
          btn.insertAdjacentHTML("afterbegin", res.liked ? ICONS.heartFilled : ICONS.plus);
        }
      } else {
        btn.classList.toggle("is-liked", wasLiked);
        btn.dataset.count = prevCount;
        btn.innerHTML = (wasLiked ? ICONS.heartFilled : ICONS.plus) + (prevCount ? `<span class="im-tool-num">${escapeHtml(prevCount)}</span>` : "");
        toast("未确认点赞成功，请在原版页面检查");
      }
    }
    async function handleToolRetweet(btn, id, art) {
      if (!id) return;
      const wasRt = btn.classList.contains("is-retweeted");
      const nextRt = !wasRt;
      const prevCount = btn.dataset.count || "";
      btn.classList.toggle("is-retweeted", nextRt);
      const curVal = parseCountValue(prevCount);
      const optVal = Math.max(0, curVal + (nextRt ? 1 : -1));
      const optCount = optVal > 0 ? curVal > 0 ? formatCount(optVal) : "1" : "";
      btn.dataset.count = optCount;
      btn.innerHTML = ICONS.repost + (optCount ? `<span class="im-tool-num">${escapeHtml(optCount)}</span>` : "");
      const res = await toggleRetweet();
      if (res.ok) {
        if (res.count !== void 0 && res.count !== "") {
          btn.dataset.count = res.count;
          const numSpan = btn.querySelector(".im-tool-num");
          if (numSpan) numSpan.textContent = res.count;
          else btn.insertAdjacentHTML("beforeend", `<span class="im-tool-num">${escapeHtml(res.count)}</span>`);
        }
        if (res.retweeted !== void 0) {
          btn.classList.toggle("is-retweeted", res.retweeted);
        }
      } else {
        btn.classList.toggle("is-retweeted", wasRt);
        btn.dataset.count = prevCount;
        btn.innerHTML = ICONS.repost + (prevCount ? `<span class="im-tool-num">${escapeHtml(prevCount)}</span>` : "");
        toast("请在原版页面选择收藏夹");
      }
    }
    async function handleToolBookmark(btn, id, art) {
      var _a;
      if (!id) return;
      const wasBm = btn.classList.contains("is-bookmarked");
      const nextBm = !wasBm;
      const prevCount = btn.dataset.count || "";
      btn.classList.toggle("is-bookmarked", nextBm);
      const curVal = parseCountValue(prevCount);
      const optVal = Math.max(0, curVal + (nextBm ? 1 : -1));
      const optCount = optVal > 0 ? curVal > 0 ? formatCount(optVal) : "1" : "";
      btn.dataset.count = optCount;
      btn.innerHTML = (nextBm ? ICONS.bookmarkFill : ICONS.bookmark) + (optCount ? `<span class="im-tool-num">${escapeHtml(optCount)}</span>` : "");
      const res = await toggleBookmark();
      if (res.ok) {
        if (res.count !== void 0 && res.count !== "") {
          btn.dataset.count = res.count;
          const numSpan = btn.querySelector(".im-tool-num");
          if (numSpan) numSpan.textContent = res.count;
          else btn.insertAdjacentHTML("beforeend", `<span class="im-tool-num">${escapeHtml(res.count)}</span>`);
        }
        if (res.bookmarked !== void 0) {
          btn.classList.toggle("is-bookmarked", res.bookmarked);
          (_a = btn.querySelector("svg")) == null ? void 0 : _a.remove();
          btn.insertAdjacentHTML("afterbegin", res.bookmarked ? ICONS.bookmarkFill : ICONS.bookmark);
        }
      } else {
        btn.classList.toggle("is-bookmarked", wasBm);
        btn.dataset.count = prevCount;
        btn.innerHTML = (wasBm ? ICONS.bookmarkFill : ICONS.bookmark) + (prevCount ? `<span class="im-tool-num">${escapeHtml(prevCount)}</span>` : "");
      }
    }
    async function handlePinLike(btn, id, art) {
      var _a, _b, _c;
      if (!id) return;
      const wasLiked = btn.classList.contains("is-liked");
      const nextLiked = !wasLiked;
      const prevCount = btn.dataset.count || "";
      btn.classList.toggle("is-liked", nextLiked);
      const curVal = parseCountValue(prevCount);
      const optVal = Math.max(0, curVal + (nextLiked ? 1 : -1));
      const optCount = optVal > 0 ? curVal > 0 ? formatCount(optVal) : "1" : "";
      btn.dataset.count = optCount;
      const span = btn.querySelector("span");
      if (span) span.textContent = optCount ? `点赞 ${optCount}` : "点赞";
      (_a = btn.querySelector("svg")) == null ? void 0 : _a.remove();
      btn.insertAdjacentHTML("afterbegin", nextLiked ? ICONS.heartFilled : ICONS.plus);
      const res = await toggleLike(id);
      if (res.ok) {
        if (res.count !== void 0 && res.count !== "") {
          btn.dataset.count = res.count;
          if (span) span.textContent = `点赞 ${res.count}`;
        }
        if (res.liked !== void 0) {
          btn.classList.toggle("is-liked", res.liked);
          (_b = btn.querySelector("svg")) == null ? void 0 : _b.remove();
          btn.insertAdjacentHTML("afterbegin", res.liked ? ICONS.heartFilled : ICONS.plus);
        }
      } else {
        btn.classList.toggle("is-liked", wasLiked);
        btn.dataset.count = prevCount;
        if (span) span.textContent = prevCount ? `点赞 ${prevCount}` : "点赞";
        (_c = btn.querySelector("svg")) == null ? void 0 : _c.remove();
        btn.insertAdjacentHTML("afterbegin", wasLiked ? ICONS.heartFilled : ICONS.plus);
        toast("未确认点赞成功，请在原版页面检查");
      }
    }
    async function handlePinRetweet(btn, id, art) {
      if (!id) return;
      const wasRt = btn.classList.contains("is-retweeted");
      const nextRt = !wasRt;
      const prevCount = btn.dataset.count || "";
      btn.classList.toggle("is-retweeted", nextRt);
      const curVal = parseCountValue(prevCount);
      const optVal = Math.max(0, curVal + (nextRt ? 1 : -1));
      const optCount = optVal > 0 ? curVal > 0 ? formatCount(optVal) : "1" : "";
      btn.dataset.count = optCount;
      const span = btn.querySelector("span");
      if (span) span.textContent = optCount ? `收藏 ${optCount}` : "转推";
      const res = await toggleRetweet();
      if (res.ok) {
        if (res.count !== void 0 && res.count !== "") {
          btn.dataset.count = res.count;
          if (span) span.textContent = `收藏 ${res.count}`;
        }
        if (res.retweeted !== void 0) {
          btn.classList.toggle("is-retweeted", res.retweeted);
        }
      } else {
        btn.classList.toggle("is-retweeted", wasRt);
        btn.dataset.count = prevCount;
        if (span) span.textContent = prevCount ? `收藏 ${prevCount}` : "转推";
        toast("请在原版页面选择收藏夹");
      }
    }
    async function handlePinBookmark(btn, id, art) {
      var _a, _b, _c;
      if (!id) return;
      const wasBm = btn.classList.contains("is-bookmarked");
      const nextBm = !wasBm;
      const prevCount = btn.dataset.count || "";
      btn.classList.toggle("is-bookmarked", nextBm);
      const curVal = parseCountValue(prevCount);
      const optVal = Math.max(0, curVal + (nextBm ? 1 : -1));
      const optCount = optVal > 0 ? curVal > 0 ? formatCount(optVal) : "1" : "";
      btn.dataset.count = optCount;
      const span = btn.querySelector("span");
      if (span) span.textContent = optCount ? `书签 ${optCount}` : "书签";
      (_a = btn.querySelector("svg")) == null ? void 0 : _a.remove();
      btn.insertAdjacentHTML("afterbegin", nextBm ? ICONS.bookmarkFill : ICONS.bookmark);
      const res = await toggleBookmark();
      if (res.ok) {
        if (res.count !== void 0 && res.count !== "") {
          btn.dataset.count = res.count;
          if (span) span.textContent = `书签 ${res.count}`;
        }
        if (res.bookmarked !== void 0) {
          btn.classList.toggle("is-bookmarked", res.bookmarked);
          (_b = btn.querySelector("svg")) == null ? void 0 : _b.remove();
          btn.insertAdjacentHTML("afterbegin", res.bookmarked ? ICONS.bookmarkFill : ICONS.bookmark);
        }
      } else {
        btn.classList.toggle("is-bookmarked", wasBm);
        btn.dataset.count = prevCount;
        if (span) span.textContent = prevCount ? `书签 ${prevCount}` : "书签";
        (_c = btn.querySelector("svg")) == null ? void 0 : _c.remove();
        btn.insertAdjacentHTML("afterbegin", wasBm ? ICONS.bookmarkFill : ICONS.bookmark);
      }
    }
    function onMsgClick(e) {
      var _a;
      const commentAction = e.target.closest("[data-comment-action]");
      if (commentAction) {
        e.preventDefault();
        e.stopPropagation();
        const act = commentAction.dataset.commentAction;
        if (act === "load-more-root") {
          requestLoadMoreRoot({ isRetry: false });
        } else if (act === "retry-root") {
          requestLoadMoreRoot({ isRetry: true });
        }
        return;
      }
      const nativeReply = e.target.closest('[data-action="native-reply"]');
      if (nativeReply) {
        e.preventDefault();
        e.stopPropagation();
        replyInSkin(nativeReply.closest(".im-msg").dataset.id);
        return;
      }
      const nativeContent = e.target.closest('.im-msg[data-native-content="true"]');
      if (nativeContent && e.target.closest(".im-msg-bubble,.im-msg-tool")) {
        e.preventDefault();
        e.stopPropagation();
        navigateX(nativeContent.dataset.href);
        return;
      }
      const repliesLink = e.target.closest(".im-comment-replies-link");
      const commentTool = e.target.closest('.im-msg[data-comment="true"] .im-msg-tool[data-action="thread"]');
      if (repliesLink || commentTool) {
        e.preventDefault();
        e.stopPropagation();
        const id = (repliesLink == null ? void 0 : repliesLink.dataset.commentId) || commentTool.closest(".im-msg").dataset.id;
        openCommentThread(detailView, id, msgHtml, onMsgClick);
        return;
      }
      const profTab = e.target.closest(".im-profile-tab-btn");
      if (profTab) {
        e.preventDefault();
        e.stopPropagation();
        const idx = parseInt(profTab.dataset.tabIdx, 10);
        const nativeTabs = document.querySelectorAll(".xhs-user-page-primary-tabs .reds-tab-item, .user-page-sticky .reds-tab-item");
        if (nativeTabs[idx]) {
          nativeTabs[idx].click();
          const body = document.querySelector(".im-chat-body");
          if (body) {
            body.querySelectorAll(".im-msg, .im-chat-empty").forEach((el) => el.remove());
          }
        }
        return;
      }
      const nativeLink = e.target.closest(".im-tw-body a");
      if (nativeLink) return;
      const extLink = e.target.closest(".im-thread-pin-body a, .im-quote-body a, .im-quote-pop-body a");
      if (extLink) return;
      const guideAct = e.target.closest("[data-guide]");
      if (guideAct) {
        navigateX(guideAct.dataset.guide);
        return;
      }
      const media = e.target.closest(".im-msg-photos img, .im-msg-bubble > img, .im-thread-pin-photos img");
      if (media) {
        const group = media.closest(".im-msg-photos, .im-thread-pin-photos");
        const photos = group ? [...group.querySelectorAll("img")].map((i) => i.src || "").filter(Boolean) : [];
        openImImageModal(media.src, photos);
        return;
      }
      const longtext = e.target.closest(".im-longtext");
      if (longtext) {
        longtext.classList.toggle("is-open");
        return;
      }
      const fallbackAct = e.target.closest('[data-act="player-native-fallback"]');
      if (fallbackAct) {
        e.preventDefault();
        e.stopPropagation();
        nativeMode();
        return;
      }
      const partBtn = e.target.closest(".im-part-btn");
      if (partBtn && partBtn.dataset.href) {
        e.preventDefault();
        e.stopPropagation();
        const ptTarget = parseVideoTarget(partBtn.dataset.href);
        if (ptTarget) saveVideoReturnOrigin(ptTarget);
        navigateX(partBtn.dataset.href);
        return;
      }
      const video = e.target.closest(".im-video");
      if (video) {
        var _vMsg;
        e.stopPropagation();
        if (video.classList.contains("is-playing") && (e.target.closest("#bilibili-player") || e.target.closest("button, [role='button'], [role='slider'], input, select, li"))) {
          return;
        }
        playInlineVideo(video, {
          src: video.dataset.src || "",
          poster: ((_a = video.querySelector("img")) == null ? void 0 : _a.src) || "",
          tweetId: video.dataset.tweet || "",
          href: video.dataset.href || ((_vMsg = video.closest(".im-msg, .im-thread-pin")) == null ? void 0 : _vMsg.dataset.href) || ""
        });
        return;
      }
      const linkCard = e.target.closest(".im-link-card");
      if (linkCard) {
        const href = linkCard.dataset.href;
        if (href) {
          window.open(href, "_blank", "noopener");
          return;
        }
        e.stopPropagation();
        return;
      }
      const replyQuote = e.target.closest(".im-reply-quote");
      if (replyQuote) {
        e.preventDefault();
        e.stopPropagation();
        const href = replyQuote.dataset.href || "";
        openTweetDetail(href, replyQuote);
        return;
      }
      const qVideo = e.target.closest(".im-quote-video");
      if (qVideo) {
        e.preventDefault();
        e.stopPropagation();
        hideQuoteFloat();
        playQuoteVideo(qVideo);
        return;
      }
      const quote = e.target.closest(".im-quote");
      if (quote) {
        e.preventDefault();
        e.stopPropagation();
        hideQuoteFloat();
        openQuotedTweet(quote);
        return;
      }
      const pinFollow = e.target.closest(".im-pin-follow-btn");
      if (pinFollow) {
        const handle = pinFollow.dataset.handle;
        pinFollow.disabled = true;
        toggleFollowOnProfile().then((res) => {
          pinFollow.disabled = false;
          if (res.ok) {
            pinFollow.classList.toggle("on", res.following);
            pinFollow.textContent = res.following ? "已关注" : "+ 关注";
            toast(res.following ? `已关注 @${handle}` : `已取消关注 @${handle}`);
          } else {
            toast(res.msg || "操作失败，请重试");
          }
        });
        return;
      }
      const pinAct = e.target.closest(".im-thread-pin-act");
      if (pinAct) {
        const pinEl = pinAct.closest(".im-thread-pin");
        const pinId = (pinEl == null ? void 0 : pinEl.dataset.pinId) || "";
        const art = findTweetArticle(pinId) || pinId && allTweetArticles().find((n) => (n.innerHTML || "").includes(pinId));
        if (pinAct.dataset.act === "open") {
          art == null ? void 0 : art.querySelector('a[href*="/explore/"], a[href*="/discovery/item/"]');
          nativeMode();
        } else if (pinAct.dataset.act === "trans") {
          toggleTranslation(pinAct.closest(".im-thread-pin") || pinEl, pinId);
        } else if (pinAct.dataset.act === "like") {
          handlePinLike(pinAct, pinId);
        } else if (pinAct.dataset.act === "repost") {
          handlePinRetweet(pinAct, pinId);
        } else if (pinAct.dataset.act === "bookmark") {
          handlePinBookmark(pinAct, pinId);
        }
        return;
      }
      const msgFollow = e.target.closest(".im-msg-follow");
      if (msgFollow) {
        e.preventDefault();
        e.stopPropagation();
        const handle = msgFollow.dataset.handle;
        msgFollow.disabled = true;
        toggleFollowOnProfile().then((res) => {
          msgFollow.disabled = false;
          if (res.ok) {
            msgFollow.classList.toggle("on", res.following);
            msgFollow.textContent = res.following ? "已关注" : "+ 关注";
            if (res.already) {
              toast(`已在关注列表中 (@${handle})`);
            } else {
              toast(res.following ? `已关注 @${handle}` : `已取消关注 @${handle}`);
            }
          } else {
            toast(res.msg || "关注失败，请重试");
          }
        });
        return;
      }
      const person = e.target.closest(".im-msg-avatar, .im-msg-name, .im-thread-pin-avatar, .im-thread-pin-name");
      if (person) {
        const host = person.closest(".im-msg, .im-thread-pin");
        const ok = openUserProfile(host == null ? void 0 : host.dataset.profile, host == null ? void 0 : host.dataset.handle);
        if (!ok) toast("未找到用户主页链接");
        return;
      }
      const tool = e.target.closest(".im-msg-tool");
      if (tool) {
        const msg = tool.closest(".im-msg");
        const id = msg == null ? void 0 : msg.dataset.id;
        findTweetArticle(id) || allTweetArticles().find((n) => (n.innerHTML || "").includes(id || ""));
        if (tool.dataset.action === "thread") {
          const href = (msg == null ? void 0 : msg.dataset.href) || (id ? `/video/${id}/` : "");
          openTweetDetail(href, msg);
        } else if (tool.dataset.action === "repost") {
          handleToolRetweet(tool, id);
        } else if (tool.dataset.action === "like") {
          handleToolLike(tool, id);
        } else if (tool.dataset.action === "bookmark") {
          handleToolBookmark(tool, id);
        } else if (tool.dataset.action === "trans") {
          toggleTranslation(tool.closest(".im-msg") || msg, id);
        } else if (tool.dataset.action === "analytics") {
          const href = msg == null ? void 0 : msg.dataset.href;
          if (href) navigateX(href);
        }
        return;
      }
      const notifSnippet = e.target.closest(".im-notify-snippet");
      if (notifSnippet && notifSnippet.dataset.href) {
        openTweetDetail(notifSnippet.dataset.href);
        return;
      }
      const userCell = e.target.closest(".im-user-cell");
      if (userCell && userCell.dataset.handle) {
        navigateX("/" + userCell.dataset.handle);
        return;
      }
      const bubbleHit = e.target.closest(".im-msg");
      if (bubbleHit && !e.target.closest("button, a, .im-msg-tools, .im-msg-name, .im-msg-avatar, .im-msg-meta")) {
        openTweetDetail(bubbleHit.dataset.href, bubbleHit);
      }
    }
    function syncSceneCards(body) {
      var _a;
      const kind = routeKind();
      let profEl = body.querySelector(".im-profile-card");
      if (kind === "profile") {
        const html = profileCardHtml();
        if (profEl) {
          if (profEl.dataset.sig !== html) {
            profEl.dataset.sig = html;
            profEl.innerHTML = html;
          }
        } else {
          profEl = document.createElement("div");
          profEl.className = "im-profile-card";
          profEl.dataset.sig = html;
          profEl.innerHTML = html;
          body.prepend(profEl);
        }
      } else if (profEl) {
        profEl.remove();
      }
      (_a = body.querySelector(".im-chat-guide")) == null ? void 0 : _a.remove();
    }
    function syncProfileFeed(body) {
      var _a;
      const profileArticles = Array.from(
        document.querySelectorAll("#userPostedFeeds .note-item, #userPageContainer .note-item, .user-page .note-item, .profile-container .note-item, .user-tab .note-item, [class*='user-page'] .note-item, [class*='profile'] .note-item")
      ).filter((n) => !n.closest("#exploreFeeds"));
      const source = profileArticles.length ? profileArticles : Array.from(document.querySelectorAll(".note-item")).filter(
        (n) => !n.closest("#exploreFeeds")
      );
      const me = nativeProfilePath() || "";
      let renderedCount = 0;
      for (const art of source) {
        const t = extractTweet2(art);
        if (!t || !t.id) continue;
        if (me && t.handle && me.replace(/^\//, "") === t.handle) t.mine = true;
        const oldEl = body.querySelector(`.im-msg[data-id="${t.id}"]`);
        if (oldEl) {
          renderedCount++;
          continue;
        }
        body.insertAdjacentHTML("beforeend", msgHtml(t, true));
        renderedCount++;
      }
      const existingEmpty = body.querySelector(".im-chat-empty");
      if (renderedCount === 0 && !source.length) {
        const emptyMsg = "该分类下暂无视频";
        if (!existingEmpty) {
          body.insertAdjacentHTML("beforeend", `<div class="im-chat-empty"><p>${escapeHtml(emptyMsg)}</p></div>`);
        } else if (((_a = existingEmpty.querySelector("p")) == null ? void 0 : _a.textContent) !== emptyMsg) {
          existingEmpty.innerHTML = `<p>${escapeHtml(emptyMsg)}</p>`;
        }
      } else if (existingEmpty && renderedCount > 0) {
        existingEmpty.remove();
      }
    }
    let detailView = null;
    function setDetailOpen(open) {
      detailView == null ? void 0 : detailView.classList.toggle("is-open", open);
      syncComposerPlaceholder();
    }
    function closeDetailTo({ returnToList = false } = {}) {
      const curTargetId = activeColleagueId() || chatIdFromRoute();
      closeDetailDrawer();
      if (statusInfo()) {
        const ret = readVideoReturnOrigin();
        const target = resolveSafeBilibiliUrl(ret == null ? void 0 : ret.returnUrl) || resolveChannelUrl(pinnedById(chatIdFromRoute()));
        if (target) navigateX(target);
      }
      if (returnToList) {
        const retInfo = viewportLayout ? viewportLayout.returnToList() : { focusTargetId: curTargetId };
        focusListRow(retInfo?.focusTargetId || curTargetId);
      } else if (viewportLayout?.getState?.().isNarrow) {
        const narrowBack = document.querySelector(".im-narrow-back-btn");
        if (narrowBack && narrowBack.offsetParent !== null) {
          try {
            narrowBack.focus({ preventScroll: true });
          } catch {
            narrowBack.focus();
          }
        } else {
          focusListRow(curTargetId);
        }
      } else {
        focusListRow(curTargetId);
      }
    }
    function ensureDetailView() {
      var _a, _b, _c;
      if (detailView && detailView.isConnected) return detailView;
      const host = document.querySelector(".im-chat-body");
      if (!host) return null;
      const el = document.createElement("div");
      el.className = "im-detail-view";
      el.innerHTML = `
    <div class="im-detail-head">
      <button type="button" class="im-icon-btn im-detail-back" aria-label="返回" title="返回">${ICONS.chevrons}</button>
      <div class="im-detail-titles">
        <span class="im-detail-title"></span>
        <span class="im-detail-sub"></span>
      </div>
      <span class="im-detail-actions">
        <button type="button" class="im-icon-btn im-detail-expand" title="加载更多原站评论">${ICONS.expand}</button>
        <button type="button" class="im-icon-btn im-detail-export" title="导出评论">${ICONS.download || ICONS.file}</button>
      </span>
    </div>
    <div class="im-detail-body"></div>`;
      host.appendChild(el);
      detailView = el;
      const gutter = document.createElement("div");
      gutter.className = "im-detail-gutter";
      el.appendChild(gutter);
      el.style.setProperty("--detail-w", "0px");
      let dragging = 0;
      gutter.addEventListener("pointerdown", (e) => {
        var _a2;
        dragging = 1;
        (_a2 = gutter.setPointerCapture) == null ? void 0 : _a2.call(gutter, e.pointerId);
        e.preventDefault();
      });
      gutter.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const hr = host.getBoundingClientRect();
        const w = hr.right - e.clientX;
        el.style.width = `${Math.round(Math.max(120, Math.min(hr.width - 220, w)))}px`;
      });
      gutter.addEventListener("pointerup", () => {
        dragging = 0;
      });
      (_a = el.querySelector(".im-detail-back")) == null ? void 0 : _a.addEventListener("click", () => closeDetailTo());
      el.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        if (active) return;
        if (e.isComposing || e.keyCode === 229) return;
        const t = e.target;
        if (t && t.closest?.("bili-comments, input, textarea, [contenteditable]")) return;
        e.preventDefault();
        e.stopPropagation();
        closeDetailTo();
      });
      (_b = el.querySelector(".im-detail-expand")) == null ? void 0 : _b.addEventListener("click", async (e) => {
        e.stopPropagation();
        const btn = e.currentTarget;
        if (btn.disabled) return;
        btn.disabled = true;
        btn.title = "加载更多评论中…";
        try {
          const res = await expandAllComments();
          if (res && !res.stale) {
            if (res.addedCount > 0) toast(`已加载新增 ${res.addedCount} 条评论`);
            else if (res.done) toast("已加载全部评论");
            else if (res.timedOut) toast("评论加载超时，已保留已加载内容，请重试");
            else if (!res.ok && !res.inFlight) toast("评论加载失败，已保留已加载内容，请重试");
          }
        } finally {
          btn.disabled = false;
          btn.title = "加载更多原站评论";
        }
      });
      (_c = el.querySelector(".im-detail-export")) == null ? void 0 : _c.addEventListener("click", (e) => {
        var _a2, _b2;
        e.stopPropagation();
        const pin = (_a2 = lastThreadDetail == null ? void 0 : lastThreadDetail.detail) == null ? void 0 : _a2.pin;
        const replies = ((_b2 = lastThreadDetail == null ? void 0 : lastThreadDetail.detail) == null ? void 0 : _b2.replies) || harvestCommentThreads();
        if (!pin) {
          toast("请先打开一篇视频");
          return;
        }
        downloadNoteCommentsAsTxt(pin, replies);
        toast("评论已导出");
      });
      const dbody = el.querySelector(".im-detail-body");
      dbody == null ? void 0 : dbody.addEventListener("scroll", onDetailBodyScroll);
      dbody == null ? void 0 : dbody.addEventListener("click", onMsgClick);
      dbody == null ? void 0 : dbody.addEventListener("pointerover", (e) => {
        const q = e.target.closest(".im-quote");
        if (q) showQuoteFloat(q);
      });
      dbody == null ? void 0 : dbody.addEventListener("pointerout", (e) => {
        const q = e.target.closest(".im-quote");
        if (!q) return;
        if (e.relatedTarget && (q.contains(e.relatedTarget) || (quoteFloat == null ? void 0 : quoteFloat.contains(e.relatedTarget)))) return;
        quoteFloatHide = setTimeout(hideQuoteFloat, 120);
      });
      return el;
    }
    function syncDetailDrawer() {
      var _a;
      const status = statusInfo();
      if ((detailView == null ? void 0 : detailView.classList.contains("is-open")) && detailRenderedHref) {
        if (!status) {
          closeDetailDrawer();
          return false;
        }
        if (!isSamePlaybackTarget(detailRenderedHref, location.href)) {
          closeDetailDrawer();
        } else {
          const current = currentVideo();
          if ((lastThreadDetail == null ? void 0 : lastThreadDetail.id) === (current == null ? void 0 : current.id)) {
            const old = lastThreadDetail.detail.pin;
            if (["text", "name", "avatar", "time", "viewCount", "likeCount", "rtCount", "href"].some((k) => current[k] !== (old == null ? void 0 : old[k]))) {
              lastThreadDetail.detail.pin = current;
              renderDetailThread(lastThreadDetail.detail);
            }
            applyCommentBatch(lastThreadDetail.id, collectNoteComments(lastThreadDetail.id));
          }
          return true;
        }
      }
      if (status && !currentVideo()) return false;
      if (!status) {
        if (detailView == null ? void 0 : detailView.classList.contains("is-open")) console.info(`[xhs-im:drawer] closing: path=${location.pathname} statusInfo=null detailHref=${detailRenderedHref}`);
        closeDetailDrawer();
        return false;
      }
      if ((detailView == null ? void 0 : detailView.classList.contains("is-open")) && detailRenderedHref && isSamePlaybackTarget(detailRenderedHref, location.href)) return true;
      const host = document.querySelector(".im-chat-body");
      if (!host) return true;
      const el = ensureDetailView();
      if (!el) return true;
      setDetailOpen(true);
      viewportLayout?.openConversation("video:" + status.id, { kind: "detail" });
      const dbody = el.querySelector(".im-detail-body");
      const art = findTweetArticle(status.id);
      let pt = art && extractTweet2(art);
      if (!pt) {
        const cached = getCachedNoteFromState(status.id);
        if (cached) pt = pinFromNoteObject(cached, status.id);
      }
      const curTarget = parseVideoTarget(location.href);
      detailRenderedHref = (curTarget == null ? void 0 : curTarget.targetUrl) || (pt == null ? void 0 : pt.href) || `/video/${status.id}/`;
      if (pt && curTarget) {
        pt.href = curTarget.targetUrl;
        pt.targetUrl = curTarget.targetUrl;
        pt.part = curTarget.part;
        pt.startTime = curTarget.startTime;
        pt.hash = curTarget.hash;
      }
      const title = el.querySelector(".im-detail-title");
      const sub = el.querySelector(".im-detail-sub");
      if (title) title.textContent = (pt == null ? void 0 : pt.name) || "视频详情";
      if (sub) sub.textContent = (pt == null ? void 0 : pt.handle) ? `@${pt.handle} · 评论区` : "评论区";
      if (dbody && (dbody.dataset.sig || "") !== String(detailRenderedHref)) {
        dbody.dataset.sig = String(detailRenderedHref);
        dbody.innerHTML = (pt ? threadPinHtml(pt) : `<div class="im-chat-empty"><p>正在加载视频…</p></div>`) + `<div class="im-detail-loading">正在加载评论区…</div>`;
        if (pt) (_a = dbody.querySelector(".im-thread-pin")) == null ? void 0 : _a.setAttribute("data-pin-id", status.id);
        const loadedHref = detailRenderedHref;
        const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
        syncCommentsVideoScope({ preserveCache: true });
        const reqTokens = commentsManager.getTokens();
        fetchTweetDetail(status.id).then((detail) => {
          if (lifecycle && !lifecycle.isGenerationActive(reqGen)) return;
          if (!commentsManager.isTokenCurrent({ ...reqTokens, videoId: status.id })) return;
          if (detailView !== el || !el.classList.contains("is-open") || !isSamePlaybackTarget(detailRenderedHref, loadedHref)) return;
          if (detail) {
            try {
              lastThreadDetail = { id: String(status.id), detail };
              renderDetailThread(detail);
              if (!(detail.replies || []).length) fillCommentsLater(status.id, el, loadedHref);
            } catch (err) {
              console.error("[xhs-im:detail] 兜底渲染评论抛异常:", err);
              dbody.innerHTML = `<div class="im-chat-empty"><p>该视频渲染失败</p>
              <a class="im-native-open" href="/video/${status.id}/" target="_blank" rel="noopener">在B 站打开</a></div>`;
            }
          } else {
            dbody.innerHTML = `<div class="im-chat-empty"><p>该视频加载失败</p>
            <a class="im-native-open" href="/video/${status.id}/" target="_blank" rel="noopener">在B 站打开</a></div>`;
          }
        }).catch((err) => {
          if (lifecycle && !lifecycle.isGenerationActive(reqGen)) return;
          console.error("[xhs-im:detail] 兜底 fetch 评论抛异常:", err && err.message);
          dbody.innerHTML = `<div class="im-chat-empty"><p>该视频加载失败（网络/接口错误）</p>
          <a class="im-native-open" href="/video/${status.id}/" target="_blank" rel="noopener">在B 站打开</a></div>`;
        });
      }
      return true;
    }
    function closeDetailDrawer() {
      playerBorrow.release({ pauseMedia: true, reason: "close-detail-drawer" });
      closeCommentThread();
      closeImVideoModal();
      setDetailOpen(false);
      detailRenderedHref = "";
    }
    function removeChatPanel() {
      var _a;
      clearBatchFallbackTimer();
      closeColleagueChat();
      restoreNativeCommentEditor();
      closeCommentThread();
      (_a = document.querySelector(".im-chat-panel")) == null ? void 0 : _a.remove();
      detailView == null ? void 0 : detailView.remove();
      detailView = null;
      seen.clear();
      feedEngine.reset();
    }
    function resetChatMessages() {
      clearBatchFallbackTimer();
      closeDetailDrawer();
      closeImVideoModal();
      seen.clear();
      feedEngine.reset();
      const feed = document.querySelector(".im-feed-col");
      if (feed) feed.innerHTML = "";
      syncChatMessages({ fullScan: true });
    }
    function railIcon(key) {
      return getSkinIcon(key);
    }
    function itemHtml(it, active2) {
      const icon2 = railIcon(it.icon);
      const isDeco = !it.path;
      const decoAttrs = isDeco ? ` data-decorative="1" title="${escapeHtml(it.label)}（仅外观装饰，未接入真实企业 IM 服务）" aria-label="${escapeHtml(it.label)}（仅外观装饰，未接入真实企业 IM 服务）"` : "";
      return `<div class="im-rail-item${active2 ? " active" : ""}" data-key="${it.key}" data-path="${it.path || ""}" role="button" tabindex="0"${decoAttrs}>
    ${icon2}<span>${it.label}</span>
    ${it.dot ? '<i class="im-rail-dot"></i>' : ""}
    <span class="im-rail-badge" hidden></span>
  </div>`;
    }
    function activeKey() {
      return "explore";
    }
    function ensureRail() {
      var _a, _b, _c, _d, _e, _f;
      const skin = SKINS[currentSkinId()];
      let rail = document.querySelector(".im-rail");
      if (!rail) {
        rail = document.createElement("nav");
        rail.className = "im-rail";
        rail.setAttribute("aria-label", "IM 导航");
        (document.body || document.documentElement).appendChild(rail);
      }
      rail.classList.toggle("im-rail-compact", !!skin.compact);
      const src = nativeAvatarSrc();
      const uname = nativeDisplayName();
      const org = getOrgName();
      const on = activeKey();
      const meHeadAva = personAvatarHtml("im-rail-me-ava", uname, src, "me", true);
      const head = skin.groups ? `<div class="im-rail-head">
        <span class="im-rail-me">${meHeadAva}<span class="im-rail-avatar-badge" hidden></span></span>
        <span class="im-rail-user-name">${escapeHtml(uname)}</span>
      </div>` : currentSkinId() === "feishu" ? `<div class="im-rail-head">
        <div class="im-rail-avatar-wrap">
          <div class="im-rail-avatar">${meHeadAva}</div>
          <span class="im-rail-avatar-badge" hidden></span>
        </div>
        <button class="im-create-trigger" aria-label="创建" aria-haspopup="menu" aria-expanded="false">+</button>
      </div>` : `<div class="im-rail-head">
        <div class="im-rail-org-chip" title="点击修改团队名称">
          <span class="im-rail-org-logo">${escapeHtml(skin.letter)}</span>
          <span class="im-rail-org-name">${escapeHtml(org)}</span>
        </div>
      </div>`;
      const real = skin.real.map((it) => itemHtml(it, it.key === on)).join("");
      const deco = skin.deco.map((it) => itemHtml(it, false)).join("");
      const search = skin.compact ? "" : `<button class="im-search-launcher" type="button" aria-label="搜索 (Ctrl + K)">${ICONS.search}<span>搜索 (Ctrl + K)</span></button>`;
      const groups = skin.groups ? `<div class="im-rail-groups"><div class="im-rail-group-title"><span>分组</span></div>
        ${[["unread", "未读", "mail"], ["at", "@我", "at"], ["single", "单聊", "user"], ["group", "群聊", "msg"], ["marked", "标记", "bookmark"]].map(
        ([k, l, i]) => `<div class="im-rail-item" data-group="${k}" data-decorative="1" role="button" tabindex="0" title="${l}（仅外观装饰，未接入真实企业 IM 服务）" aria-label="${l}（仅外观装饰，未接入真实企业 IM 服务）">${ICONS[i] || ICONS.msg}<span>${l}</span></div>`
      ).join("")}
      </div>` : "";
      const darkOn = isDarkEffective();
      const bottomActions = skin.actions === "rail-bottom" ? `<div class="im-rail-item im-dark-toggle${darkOn ? " is-on" : ""}" role="button" tabindex="0" aria-pressed="${darkOn}" title="${darkOn ? "切换浅色模式" : "切换深色模式"}">${darkOn ? ICONS.sun : ICONS.moon}<span>${darkOn ? "浅色" : "深色"}</span></div>
       <div class="im-rail-item xim-skin-btn" role="button" tabindex="0">${ICONS.swap}<span>切换外观</span></div>` : "";
      rail.innerHTML = `${head}${search}<div class="im-rail-items">${real}${deco}${groups}</div>
    <div class="im-rail-bottom">${bottomActions}<div class="im-rail-item" data-key="more" data-decorative="1" role="button" tabindex="0" title="更多（仅外观装饰，未接入真实企业 IM 服务）" aria-label="更多（仅外观装饰，未接入真实企业 IM 服务）">${ICONS.more}<span>更多</span></div></div>`;
      (_a = rail.querySelector(".im-rail-org-chip")) == null ? void 0 : _a.addEventListener("click", () => {
        const v = window.prompt("团队名称", getOrgName());
        if (v == null) return;
        setOrgName(v.trim() || skin.orgName);
        ensureRail();
      });
      const meEl = rail.querySelector(".im-rail-me");
      if (meEl) {
        meEl.setAttribute("role", "button");
        meEl.setAttribute("tabindex", "0");
        meEl.addEventListener("click", (e) => {
          e.stopPropagation();
          clickNativeAccount();
        });
        meEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            clickNativeAccount();
          }
        });
      }
      const avatarEl = rail.querySelector(".im-rail-avatar");
      if (avatarEl) {
        avatarEl.setAttribute("role", "button");
        avatarEl.setAttribute("tabindex", "0");
        avatarEl.addEventListener("click", () => {
          clickNativeAccount();
        });
        avatarEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            clickNativeAccount();
          }
        });
      }
      (_d = rail.querySelector(".im-search-launcher")) == null ? void 0 : _d.addEventListener("click", openSearchView);
      (_e = rail.querySelector(".im-create-trigger")) == null ? void 0 : _e.addEventListener("click", (e) => toggleCreateMenu(e.currentTarget));
      (_f = rail.querySelector(".im-dark-toggle")) == null ? void 0 : _f.addEventListener("click", () => toggleColorTheme());
      if (rail.dataset.bound !== "1") {
        rail.dataset.bound = "1";
        rail.addEventListener("keydown", (e) => {
          const input = e.target.closest(".im-rail-search-input");
          if (input && e.key === "Enter") {
            const v = input.value.trim();
            if (!v) return;
            e.preventDefault();
            input.blur();
            setChatId("search");
            navigateSearch(v);
            resetChatMessages();
            return;
          }
          if (e.key === "Enter" || e.key === " ") {
            const item = e.target.closest(".im-rail-item");
            if (!item || !rail.contains(item)) return;
            e.preventDefault();
            item.click();
          }
        });
        rail.addEventListener("click", (e) => {
          const btn = e.target.closest(".im-rail-item");
          if (!btn || !rail.contains(btn)) return;
          if (btn.classList.contains("im-dark-toggle") || btn.classList.contains("xim-skin-btn")) return;
          const path = btn.dataset.path;
          if (path) {
            navigateX(path);
            return;
          }
          const label = btn.querySelector("span")?.textContent?.trim() || btn.dataset.key || btn.dataset.group || "功能";
          const info = resolveDecorativeAction({
            key: btn.dataset.key || btn.dataset.group || "deco",
            label,
            category: "rail"
          });
          decorativeClickCount += 1;
          lastDecorativeAction = info;
          toast(info.notice);
        });
      }
      refreshMe(rail);
      return rail;
    }
    function highlightRail() {
      const on = activeKey();
      document.querySelectorAll(".im-rail-item[data-key]").forEach((b) => {
        b.classList.toggle("active", b.dataset.key === on);
      });
    }
    function refreshMe(rail) {
      const acc = accountState();
      const uname = acc.displayName;
      const src = acc.avatarSrc;
      const accountTitle = acc.signedIn ? `${uname} · 点击进入个人空间` : `${uname} · 点击打开 B 站登录`;
      const bar = document.querySelector(".im-titlebar");
      if (bar) {
        const chip = bar.querySelector(".me-chip");
        if (chip) {
          chip.title = accountTitle;
          chip.setAttribute("aria-label", accountTitle);
        }
        const nextChipAva = personAvatarHtml("im-rail-me-ava", uname, src, "me", true);
        const chipAvatarWrap = bar.querySelector(".im-rail-avatar");
        if (chipAvatarWrap && chipAvatarWrap.dataset.ximMeSig !== nextChipAva) {
          chipAvatarWrap.dataset.ximMeSig = nextChipAva;
          chipAvatarWrap.innerHTML = nextChipAva;
        }
      }
      rail = rail || document.querySelector(".im-rail");
      if (!rail) return;
      const headWrap = rail.querySelector(".im-rail-avatar, .im-rail-me");
      if (headWrap) {
        const next = personAvatarHtml("im-rail-me-ava", uname, src, "me", true);
        if (headWrap.dataset.ximMeSig !== next) {
          headWrap.dataset.ximMeSig = next;
          const old = headWrap.querySelector(".im-rail-me-ava");
          if (old) {
            const temp = document.createElement("div");
            temp.innerHTML = next;
            if (temp.firstElementChild) old.replaceWith(temp.firstElementChild);
          } else {
            headWrap.insertAdjacentHTML("afterbegin", next);
          }
        }
      }
      const nameEl = rail.querySelector(".im-rail-user-name");
      if (nameEl && nameEl.textContent !== uname) {
        nameEl.textContent = uname;
      }
    }
    let filterUnread = false;
    let listImeComposing = false;
    let listImeEndedAt = 0;
    function ensureListPanel() {
      let panel = document.querySelector(".im-list-panel");
      if (!panel) {
        panel = document.createElement("section");
        panel.className = "im-list-panel";
        (document.body || document.documentElement).appendChild(panel);
        panel.addEventListener("click", onListClick);
        panel.addEventListener("keydown", onListKeydown);
        panel.addEventListener("compositionstart", (e) => {
          if (e.target.closest(".im-list-search-input")) listImeComposing = true;
        });
        panel.addEventListener("compositionend", (e) => {
          if (e.target.closest(".im-list-search-input")) {
            listImeComposing = false;
            listImeEndedAt = Date.now();
          }
        });
        panel.addEventListener("focusout", (e) => {
          if (e.target.closest(".im-list-search-input")) listImeComposing = false;
        });
      }
      renderListHeader(panel);
      renderListBody(panel);
      return panel;
    }
    function renderListHeader(panel) {
      const skin = SKINS[currentSkinId()];
      let head = panel.querySelector(".im-list-header");
      if (!head) {
        head = document.createElement("div");
        head.className = "im-list-header";
        panel.appendChild(head);
      }
      const kw = skin.compact && routeKind() === "search" ? new URLSearchParams(location.search).get("keyword") || new URLSearchParams(location.search).get("q") || "" : "";
      const searchHtml = skin.compact ? `<div class="im-list-search">${ICONS.search}<input class="im-list-search-input" type="text" placeholder="搜索视频" value="${escapeHtml(kw)}" /></div>` : "";
      const titleOrChips = `<div class="im-list-chips">
      <button type="button" class="im-chip${filterUnread ? "" : " active"}" data-chip="all">消息</button>
      <button type="button" class="im-chip${filterUnread ? " active" : ""}" data-chip="unread">未读</button>
    </div>`;
      const html = `
    ${searchHtml}
    ${titleOrChips}
    <div class="im-list-actions">
      <button type="button" class="im-icon-btn im-mask-anon-toggle${isMaskAvatar() && isMaskTitle() ? " is-on" : ""}" data-act="mask-anon" title="匿名模式：一键开关头像与标题伪装">${ICONS.disguise}</button>
      <button type="button" class="im-icon-btn im-mask-avatar-toggle${isMaskAvatar() ? " is-on" : ""}" data-act="mask-ava" title="伪装头像">${ICONS.eyes}</button>
      <button type="button" class="im-icon-btn im-mask-title-toggle${isMaskTitle() ? " is-on" : ""}" data-act="mask-title" title="伪装标题">${ICONS.win}</button>
      <button type="button" class="im-icon-btn im-hide-media-toggle${isHideMedia() ? " is-on" : ""}" data-act="hide-media" aria-pressed="${isHideMedia()}" title="${isHideMedia() ? "显示媒体（图片/视频）" : "隐藏媒体：纯文本摸鱼模式"}">${isHideMedia() ? ICONS.imageOff : ICONS.image}</button>
      <button type="button" class="im-icon-btn xim-skin-btn" title="切换外观">${ICONS.swap}</button>
    </div>`;
      if (head.dataset.sig === html) return;
      head.dataset.sig = html;
      head.innerHTML = html;
    }
    const FAKE_TEMPLATES = [
      ["产品需求评审", "李磊：OK，我这边明天出初稿。"],
      ["前端样式对齐", "王芳：收到，已同步测试同学。"],
      ["线上问题排查", "张伟：问题已定位，等修复上线。"],
      ["早会纪要", "系统：3 条新消息已折叠"],
      ["排期表同步", "赵敏：[链接] 排期表 v2.3"],
      ["灰度发布值班", "陈静：@所有人 下午三点对齐"],
      ["回归范围确认", "刘洋：灰度比例先调到 10%"],
      ["设计走查", "孙悦：图片 2 张"],
      ["踩坑备忘录", "周杰：这个坑我踩过，别走老路"],
      ["文档更新中心", "吴迪：文档已更新"],
      ["发版窗口确认", "郑爽：明天发版窗口确认一下"],
      ["故障复盘", "冯刚：告警已恢复，复盘跟进中"],
      ["方案选型", "何娟：方案 B 整体成本更低"],
      ["测试用例补充", "罗强：测试用例已补完，可回归"],
      ["Merge 合并", "林琳：PR 已合并，主干绿了"],
      ["需求回溯", "许峰：回溯会安排在下周一"]
    ];
    const FAKE_UNREAD = [3, 0, 5, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0];
    const FAKE_TIMES = ["09:32", "昨天", "昨天", "周一", "上周", "09:12", "08:45", "周日", "周六", "周五", "周四", "周三", "周二", "10:03", "周一", "上周五"];
    function fakeRows(active2) {
      const out = [];
      for (let i = 0; i < FAKE_TEMPLATES.length; i++) {
        const [nm, prev] = FAKE_TEMPLATES[i];
        const unread = FAKE_UNREAD[i];
        if (filterUnread && !unread) continue;
        const id = "fake:" + i;
        const summary = virtualChatStore.getSummary(id);
        const previewText = summary.lastMessage ? `我：${summary.lastText}` : prev;
        const timeText = summary.lastMessage ? summary.lastTime || FAKE_TIMES[i] : FAKE_TIMES[i];
        out.push(convRow({
          id,
          href: "#",
          name: isMaskTitle() ? disguiseTitle("fake:" + i) : nm,
          preview: previewText,
          time: timeText,
          unread,
          avatar: "",
          active: id === active2
        }));
      }
      return out;
    }
    function renderListBody(panel) {
      let body = panel.querySelector(".im-list-body");
      if (!body) {
        body = document.createElement("div");
        body.className = "im-list-body";
        panel.appendChild(body);
      }
      const active2 = activeColleagueId() || chatIdFromRoute();
      const rows = [];
      {
        for (const p of filterUnread ? [] : PINNED) {
          const name = displayTitle("pin:" + p.id, p.name);
          const targetHref = resolveChannelUrl(p) || resolveSafeBilibiliUrl(p.path) || p.path;
          rows.push(convRow({
            id: p.id,
            href: targetHref,
            name,
            preview: p.preview,
            time: p.id === active2 ? "现在" : "",
            unread: 0,
            tag: isMaskTitle() ? "" : p.tag,
            avatar: "",
            active: p.id === active2
          }));
          if (p.id === "explore") rows.push(...fakeRows(active2));
        }
        if (filterUnread) rows.push(...fakeRows(active2));
      }
      const html = rows.join("") || `<div class="im-list-status">${filterUnread ? "暂无未读消息" : "暂无会话"}</div>`;
      if (body.dataset.sig === html) return;
      body.dataset.sig = html;
      body.innerHTML = html;
    }
    function convRow(it) {
      return `<a class="im-conv${it.active ? " active" : ""}"${it.active ? ' aria-current="true"' : ""} href="${escapeHtml(it.href || "#")}" data-id="${escapeHtml(it.id)}">
    ${convAvatarHtml(it.id, it.name, it.avatar, true)}
    <span class="im-conv-info">
      <span class="im-conv-top">
        <span class="im-conv-name">${escapeHtml(it.name)}</span>
        <span class="im-conv-time">${escapeHtml(it.time || "")}</span>
      </span>
      <span class="im-conv-bottom">
        <span class="im-conv-msg">${escapeHtml(stripText(it.preview))}</span>
        ${it.unread ? `<span class="im-conv-badge">${it.unread > 99 ? "99+" : it.unread}</span>` : ""}
      </span>
    </span>
  </a>`;
    }
    function onListKeydown(e) {
      const conv = e.target.closest(".im-conv");
      if (conv) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const rows = [...document.querySelectorAll(".im-list-body .im-conv")];
          const idx = rows.indexOf(conv);
          if (idx !== -1 && rows.length > 0) {
            const nextIdx = (idx + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length;
            rows[nextIdx]?.focus();
          }
          return;
        }
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          conv.click();
          return;
        }
      }
      const input = e.target.closest(".im-list-search-input");
      if (!input || e.key !== "Enter") return;
      if (e.isComposing || e.keyCode === 229 || listImeComposing || Date.now() - listImeEndedAt < 40) {
        e.preventDefault();
        return;
      }
      const kw = input.value.trim();
      if (!kw) return;
      e.preventDefault();
      input.blur();
      setChatId("search");
      navigateSearch(kw);
    }
    function onListClick(e) {
      var _a;
      const chip = e.target.closest("[data-chip]");
      if (chip) {
        filterUnread = chip.dataset.chip === "unread";
        ensureListPanel();
        return;
      }
      const act = e.target.closest("[data-act]");
      if (act) {
        const a = act.dataset.act;
        if (a === "mask-anon") {
          const on = !(isMaskAvatar() && isMaskTitle());
          setMaskAvatar(on);
          setMaskTitle(on);
          refreshMaskedChrome();
        } else if (a === "mask-ava") {
          setMaskAvatar(!isMaskAvatar());
          refreshMaskedChrome();
        } else if (a === "mask-title") {
          setMaskTitle(!isMaskTitle());
          refreshMaskedChrome();
        } else if (a === "hide-media") {
          const on = !isHideMedia();
          setHideMedia(on);
          ownership.toggleRootClass("im-hide-media", on);
          ensureListPanel();
          const chatBtn = document.querySelector(".im-chat-panel .im-hide-media-toggle");
          if (chatBtn) {
            chatBtn.classList.toggle("is-on", on);
            chatBtn.setAttribute("aria-pressed", String(on));
            chatBtn.innerHTML = on ? ICONS.imageOff : ICONS.image;
            chatBtn.title = on ? "显示媒体（图片/视频）" : "隐藏媒体：纯文本摸鱼模式";
          }
          toast(on ? "已开启纯文本摸鱼模式（隐藏图片与视频）" : "已恢复显示图片与视频");
        }
        return;
      }
      const conv = e.target.closest(".im-conv");
      if (!conv) return;
      e.preventDefault();
      const id = conv.dataset.id;
      if (id.startsWith("fake:")) {
        const idx = Number(id.slice(5));
        if (Number.isFinite(idx) && FAKE_UNREAD[idx] > 0) {
          FAKE_UNREAD[idx] = 0;
          ensureListPanel();
        }
        openColleagueChat(id);
        ensureListPanel();
        return;
      }
      closeColleagueChat({ restoreFocus: false });
      setChatId(id);
      viewportLayout?.openConversation(id, {
        triggerId: id,
        kind: id.startsWith("dm:") ? "dm" : "channel"
      });
      const focusAfterNarrowSwitch = () => {
        if (viewportLayout?.getState?.().isNarrow) {
          const backBtn = document.querySelector(".im-narrow-back-btn");
          if (backBtn && backBtn.offsetParent !== null) {
            try {
              backBtn.focus({ preventScroll: true });
            } catch {
              backBtn.focus();
            }
          }
        }
      };
      const markPendingNarrowNav = (targetHref = "") => {
        try {
          window.sessionStorage.setItem(
            "dingbili-narrow-nav",
            JSON.stringify({
              id,
              targetHref: String(targetHref || ""),
              fromHref: location.href,
              narrow: Boolean(viewportLayout?.getState?.().isNarrow),
              ts: Date.now()
            })
          );
        } catch {
        }
      };
      if (id.startsWith("dm:")) {
        const dmHref = conv.getAttribute("href") || `/messages/${id.slice(3)}`;
        markPendingNarrowNav(resolveSafeBilibiliUrl(dmHref, location.href) || dmHref);
        navigateX(dmHref);
        resetChatMessages();
        focusAfterNarrowSwitch();
        return;
      }
      const pin = PINNED.find((p) => p.id === id);
      if (pin) {
        const targetHref = resolveChannelUrl(pin) || pin.path;
        if (pin.id === "profile") {
          const p = nativeProfilePath();
          const dest = p || targetHref;
          markPendingNarrowNav(resolveSafeBilibiliUrl(dest, location.href) || dest);
          navigateX(dest);
        } else if (pin.id === chatIdFromRoute() && (routeKind() === "explore" || routeKind() === "channel")) {
          refreshHomeFeed({ allowReloadFallback: true });
        } else {
          markPendingNarrowNav(resolveSafeBilibiliUrl(targetHref, location.href) || targetHref);
          navigateX(targetHref);
        }
        focusAfterNarrowSwitch();
        return;
      }
    }
    function refreshMaskedChrome() {
      ensureListPanel();
      ensureRail();
      ensureTitlebar();
      resetChatMessages();
    }
    function syncListFromFeed() {
      const panel = document.querySelector(".im-list-panel");
      if (panel) renderListBody(panel);
    }
    function ensureStrip() {
      var _a;
      const skin = SKINS[currentSkinId()];
      const items = skin.strip || [];
      if (!skin.stripWidth) {
        (_a = document.querySelector(".im-strip")) == null ? void 0 : _a.remove();
        return null;
      }
      let strip = document.querySelector(".im-strip");
      if (!strip) {
        strip = document.createElement("nav");
        strip.className = "im-strip";
        strip.setAttribute("aria-label", "快捷");
        (document.body || document.documentElement).appendChild(strip);
        strip.addEventListener("click", (e) => {
          const btn = e.target.closest(".im-strip-item");
          if (!(btn == null ? void 0 : btn.dataset.path)) return;
          navigateX(btn.dataset.path);
        });
      }
      const kind = routeKind();
      const on = kind === "notify" ? "notify" : kind === "msg" ? "msg" : kind === "bookmark" ? "bookmark" : kind === "explore" ? "explore" : "";
      strip.innerHTML = items.map((it) => {
        it.path ? badgeCount(it.path) : 0;
        return `<button type="button" class="im-strip-item${it.key === on ? " active" : ""}" data-key="${it.key}" data-path="${it.path || ""}" title="${it.label}">
      ${getSkinIcon(it.icon)}
      ${""}
    </button>`;
      }).join("");
      return strip;
    }
    let menu = null;
    let skinMenuAnchor = null;
    let menuDocKeyHandler = null;
    let bound = false;
    function close({ restoreFocus = false } = {}) {
      if (menuDocKeyHandler) {
        document.removeEventListener("keydown", menuDocKeyHandler, true);
        menuDocKeyHandler = null;
      }
      const anchor = skinMenuAnchor;
      skinMenuAnchor = null;
      menu == null ? void 0 : menu.remove();
      menu = null;
      if (restoreFocus && anchor && anchor.isConnected && anchor.offsetParent !== null) {
        try {
          anchor.focus({ preventScroll: true });
        } catch {
          anchor.focus();
        }
      }
    }
    function toggleSkinMenu(anchor) {
      if (menu) {
        close({ restoreFocus: true });
        return;
      }
      const el = document.createElement("div");
      el.className = "xim-skin-menu";
      el.setAttribute("role", "menu");
      el.setAttribute("aria-label", "切换外观");
      el.innerHTML = `<button type="button" role="menuitemradio" aria-checked="${currentSkinId() === DEFAULT_SKIN_ID2}" class="xim-skin-item${currentSkinId() === DEFAULT_SKIN_ID2 ? " active" : ""}" data-mode="default">
      <span>切回默认 · ${SKINS[DEFAULT_SKIN_ID2].label}</span>${currentSkinId() === DEFAULT_SKIN_ID2 ? `<span class="ok">${ICONS.check}</span>` : ""}
    </button>
    <div class="xim-skin-sep"></div>` + SKIN_ORDER.map(
        (id) => `<button type="button" role="menuitemradio" aria-checked="${id === currentSkinId()}" class="xim-skin-item${id === currentSkinId() ? " active" : ""}" data-skin="${id}">
        <span>${SKINS[id].label}</span>${id === currentSkinId() ? `<span class="ok">${ICONS.check}</span>` : ""}
      </button>`
      ).join("") + `<div class="xim-skin-sep"></div><button type="button" role="menuitemradio" aria-checked="false" class="xim-skin-item" data-mode="native"><span>原版 B 站</span></button>`;
      el.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close({ restoreFocus: true });
          return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          const items = [...el.querySelectorAll(".xim-skin-item")];
          if (!items.length) return;
          e.preventDefault();
          const cur = items.indexOf(document.activeElement);
          const next = cur === -1 ? 0 : (cur + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length;
          items[next]?.focus();
        }
      });
      el.addEventListener("click", (e) => {
        const def = e.target.closest("[data-mode='default']");
        if (def) {
          prefs.resetSkinToDefault();
          close();
          if (lifecycle) lifecycle.remount("skin-default");
          else location.reload();
          return;
        }
        const nat = e.target.closest("[data-mode='native']");
        if (nat) {
          close();
          if (lifecycle) lifecycle.enterNativeMode("skin-menu");
          else setViewMode("native");
          return;
        }
        const item = e.target.closest("[data-skin]");
        if (!item) return;
        setSkinId(item.dataset.skin);
        close();
        if (lifecycle) lifecycle.remount("skin-switch");
        else location.reload();
      });
      document.body.appendChild(el);
      const r = anchor.getBoundingClientRect();
      const w = el.offsetWidth || 160;
      const h = el.offsetHeight || 180;
      let left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8));
      let top = r.bottom + 6;
      if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
      menu = el;
      skinMenuAnchor = anchor;
      menuDocKeyHandler = (e) => {
        if (e.key === "Escape" && menu) {
          e.preventDefault();
          e.stopPropagation();
          close({ restoreFocus: true });
        }
      };
      document.addEventListener("keydown", menuDocKeyHandler, true);
      const focusTarget = el.querySelector(`.xim-skin-item[data-skin="${currentSkinId()}"]`) || el.querySelector(".xim-skin-item");
      focusTarget == null ? void 0 : focusTarget.focus({ preventScroll: true });
    }
    function onDocClick(e) {
      const btn = e.target.closest(".xim-skin-btn");
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        toggleSkinMenu(btn);
        return;
      }
      if (menu && !menu.contains(e.target)) close();
    }
    function bindSkinButtons(sessionScope = activeSessionScope) {
      if (bound) return;
      bound = true;
      if (sessionScope) sessionScope.addListener(document, "click", onDocClick, true);
      else document.addEventListener("click", onDocClick, true);
    }
    function removeNativeFab() {
      var _a;
      (_a = document.querySelector(".xim-fab")) == null ? void 0 : _a.remove();
    }
    function ensureNativeFab() {
      if (getViewMode() !== "native" || routeKind() === "other") {
        removeNativeFab();
        return;
      }
      if (document.querySelector(".xim-fab")) return;
      if (!document.body) return;
      const fab = document.createElement("button");
      fab.type = "button";
      fab.className = "xim-fab";
      fab.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:10001;height:38px;padding:0 16px;border-radius:19px;border:none;background:#1A87FF;color:#fff;font:700 14px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.22);display:flex;align-items:center;gap:6px;";
      fab.textContent = "⇄ 切回 IM";
      fab.title = "切回 IM 三合一界面";
      fab.addEventListener("mousedown", (e) => e.preventDefault());
      fab.addEventListener("click", () => {
        if (lifecycle) lifecycle.enterImMode("native-fab");
        else setViewMode("im");
      });
      document.body.appendChild(fab);
    }
    function applyRootAttrs() {
      if (getViewMode() !== "im" || routeKind() === "other") return;
      const html = document.documentElement;
      if (!html) return;
      const skin = currentSkinId();
      ownership.addRootClass(ROOT_CLASS);
      ownership.addRootClass(LOCK_CLASS);
      ownership.setRootAttr("data-xim-skin", skin);
      ownership.setRootAttr("data-xim-mask", isMaskAvatar() ? "1" : "0");
      ownership.toggleRootClass("im-hide-media", isHideMedia());
      applyColorMode();
      const s = SKINS[skin];
      ownership.setRootStyleProp("--im-nav", s.railWidth + "px");
      ownership.setRootStyleProp("--im-list", s.listWidth + "px");
      ownership.setRootStyleProp("--im-header-h", s.titlebarHeight + "px");
      ownership.setRootStyleProp("--im-strip", (s.stripWidth || 0) + "px");
      ownership.setRootStyleProp("--im-nav2w", "0px");
    }
    function clearRootAttrs() {
      ownership.restoreRoot();
    }
    function ensureShell() {
      applyRootAttrs();
      ensureTitlebar();
      ensureRail();
      ensureStrip();
      highlightRail();
      ensureListPanel();
      ensureChatPanel();
      bindSkinButtons();
      makeFavicon();
      syncTitle();
    }
    function removeShell() {
      var _a, _b, _c, _d, _e, _f, _g, _h;
      const removedContainers = [".im-titlebar", ".im-rail", ".im-strip", ".im-list-panel", ".im-chat-panel", ".im-search-view", ".im-create-menu", ".xim-skin-menu", ".im-detail", ".im-img-modal", ".im-video-modal"].map((s) => document.querySelector(s)).filter(Boolean);
      playerBorrow.release({ pauseMedia: true, reason: "remove-shell" });
      close();
      closeColleagueChat({ restoreFocus: false });
      restoreNativeCommentEditor();
      removeSearchView();
      removeChatPanel();
      closeCreateMenu();
      closeImImageModal();
      closeImVideoModal();
      hideQuoteFloat();
      if (quoteFloat) {
        quoteFloat.remove();
        quoteFloat = null;
      }
      (_a = document.querySelector(".im-titlebar")) == null ? void 0 : _a.remove();
      (_b = document.querySelector(".im-rail")) == null ? void 0 : _b.remove();
      (_c = document.querySelector(".im-strip")) == null ? void 0 : _c.remove();
      (_d = document.querySelector(".im-list-panel")) == null ? void 0 : _d.remove();
      (_e = document.querySelector(".im-chat-panel")) == null ? void 0 : _e.remove();
      (_f = document.querySelector(".xim-skin-menu")) == null ? void 0 : _f.remove();
      (_g = document.getElementById("xim-toast")) == null ? void 0 : _g.remove();
      clearTimeout(toast._t);
      toast._t = 0;
      (_h = document.getElementById(STYLE_ID)) == null ? void 0 : _h.remove();
      removeFavicon();
      ownership.restoreAll(removedContainers);
    }
    function syncTitle() {
      if (!document.documentElement.classList.contains(ROOT_CLASS)) return;
      const skin = SKINS[currentSkinId()];
      const id = chatIdFromRoute();
      if (id === "search") {
        ownership.setTitle(`搜索 - ${skin.label}`);
        return;
      }
      if (String(id).startsWith("user:")) {
        ownership.setTitle(`${id.slice(5)} - ${skin.label}`);
        return;
      }
      const pin = pinnedById(id.startsWith("note:") ? "explore" : id);
      const name = displayTitle("pin:" + pin.id, pin.name);
      ownership.setTitle(`${name} - ${skin.label}`);
    }
    function run() {
      if (!document.documentElement) {
        requestAnimationFrame(run);
        return;
      }
      if (window.top !== window.self) return;
      const version = USERSCRIPT_METADATA.version;
      console.info(`[dingbili] v${version} (P1-06 comments/virtual-chat) loaded, skin=${currentSkinId()}`);
      function injectStyle() {
        let style = document.getElementById(STYLE_ID);
        if (!style) {
          style = document.createElement("style");
          style.id = STYLE_ID;
          (document.head || document.documentElement).appendChild(style);
        }
        style.textContent = skinCss();
        activeSessionScope?.trackNode(style);
      }
      let lastMountedPath = "";
      let bodyObserverStarted = false;
      let bodyWaitScheduled = false;
      function startSessionObservers(sessionScope) {
        const pauseBlockedVideos = () => {
          if (getViewMode() !== "im" || !document.documentElement.classList.contains(ROOT_CLASS)) return;
          document.querySelectorAll("video").forEach((v) => {
            if (document.documentElement.classList.contains("im-hide-media") || !v.closest(".xim-video-lifted")) {
              if (!v.paused) v.pause();
            }
          });
        };
        sessionScope.addListener(
          document,
          "play",
          (e) => {
            if (getViewMode() === "im" && document.documentElement.classList.contains(ROOT_CLASS) && e.target && e.target.tagName === "VIDEO" && (document.documentElement.classList.contains("im-hide-media") || !e.target.closest(".xim-video-lifted"))) {
              e.target.pause();
            }
          },
          true
        );
        const classMo = new MutationObserver(pauseBlockedVideos);
        classMo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        sessionScope.addObserver(classMo);
        installSearchCapture(sessionScope);
        let shadowSyncTimer = 0;
        const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
        sessionScope.addListener(document, "bilishu-native-update", () => {
          if (shadowSyncTimer || getViewMode() !== "im") return;
          shadowSyncTimer = sessionScope.setTimeout(() => {
            shadowSyncTimer = 0;
            if (!lifecycle || !lifecycle.isGenerationActive(reqGen)) return;
            syncChatMessages();
          }, 100);
        });
        sessionScope.addListener(document, "bilishu-colleague-change", syncListFromFeed);
        const unsubVchatSync = virtualChatStore.subscribeStorageSync(window, (detail) => {
          if (active$1 && active$1.pane.isConnected && (!detail.chatId || detail.chatId === active$1.id)) {
            active$1.render == null ? void 0 : active$1.render();
          }
          syncListFromFeed();
        });
        sessionScope.onDispose(() => unsubVchatSync());
        if (typeof window !== "undefined" && window.matchMedia) {
          try {
            const mq = window.matchMedia("(prefers-color-scheme: dark)");
            sessionScope.addListener(mq, "change", () => lifecycle?.scheduleSync("color-scheme"));
          } catch {
          }
        }
        bindSkinButtons(sessionScope);
        bindSearchHotkeys(sessionScope);
      }
      function ensureBodyObserver(sessionScope) {
        if (bodyObserverStarted || !document.body) return;
        bodyObserverStarted = true;
        let moTimer = 0;
        let pendingDelta = { feed: false, header: false, detail: false, search: false };
        const reqGen = lifecycle ? lifecycle.getGeneration() : 0;
        const mo = new MutationObserver((records2) => {
          const kind = routeKind();
          if (getViewMode() !== "im" || kind === "other") return;
          const delta = feedEngine.classifyMutations(records2, { routeKind: kind });
          if (!delta.hasFeedDirty && !delta.hasHeaderDirty && !delta.hasDetailDirty && !delta.hasSearchDirty) {
            return;
          }
          pendingDelta.feed = pendingDelta.feed || delta.hasFeedDirty;
          pendingDelta.header = pendingDelta.header || delta.hasHeaderDirty;
          pendingDelta.detail = pendingDelta.detail || delta.hasDetailDirty;
          pendingDelta.search = pendingDelta.search || delta.hasSearchDirty;
          if (moTimer) return;
          moTimer = sessionScope.setTimeout(() => {
            moTimer = 0;
            const work = pendingDelta;
            pendingDelta = { feed: false, header: false, detail: false, search: false };
            if (!lifecycle || !lifecycle.isGenerationActive(reqGen)) return;
            if (work.feed) {
              syncChatMessages({ fullScan: false });
            } else if (work.detail) {
              playerBorrow.reconcileReplacement();
              syncDetailDrawer();
              syncNativeCommentEditor();
            } else if (work.search) {
              syncSearchView();
            }
            if (work.header) {
              refreshMe();
              syncListFromFeed();
            }
          }, 120);
        });
        mo.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ["href", "title", "src", "data-src"]
        });
        sessionScope.addObserver(mo);
      }
      function waitForBody(sessionScope) {
        if (document.body || bodyWaitScheduled || sessionScope.isDisposed) return;
        bodyWaitScheduled = true;
        sessionScope.requestAnimationFrame(() => {
          bodyWaitScheduled = false;
          if (sessionScope.isDisposed) return;
          if (document.body) {
            lifecycle?.syncNow("body-ready");
          } else {
            waitForBody(sessionScope);
          }
        });
      }
      function renderActiveShell(sessionScope) {
        injectStyle();
        applyRootAttrs();
        if (!document.body) {
          waitForBody(sessionScope);
          return;
        }
        ensureBodyObserver(sessionScope);
        const kind = routeKind();
        if (kind === "compose" || kind === "other") return;
        setChatId(chatIdFromRoute());
        const pathKey = location.pathname + location.search;
        if (lastMountedPath !== pathKey) {
          const prev = lastMountedPath;
          lastMountedPath = pathKey;
          setChatId(chatIdFromRoute());
          if (prev !== pathKey) {
            closeColleagueChat({ restoreFocus: false });
            closeDetailDrawer();
            closeImVideoModal();
            seen.clear();
            feedEngine.reset();
            lastThreadDetail = null;
            lastObservedPublishResult = null;
            const nextVid = (statusInfo() == null ? void 0 : statusInfo().id) || "";
            commentsManager.setActiveVideo(nextVid, { editorController: commentEditor, preserveCache: false });
          }
        }
        ensureShell();
        highlightRail();
        syncTitle();
        viewportLayout?.syncRoute(kind, activeColleagueId() || chatIdFromRoute(), pathKey);
        try {
          const rawNav = window.sessionStorage.getItem("dingbili-narrow-nav");
          if (rawNav) {
            const nav = JSON.parse(rawNav);
            const stillOnSource = nav && nav.fromHref && nav.fromHref === location.href && nav.targetHref && nav.targetHref !== location.href;
            if (!stillOnSource) {
              window.sessionStorage.removeItem("dingbili-narrow-nav");
              if (nav && Date.now() - Number(nav.ts || 0) < 1e4 && nav.narrow) {
                const curId = activeColleagueId() || chatIdFromRoute();
                if (nav.id === curId || nav.targetHref && nav.targetHref === location.href) {
                  viewportLayout?.openConversation(curId || nav.id, { triggerId: curId || nav.id, kind: "nav" });
                  const backBtn = document.querySelector(".im-narrow-back-btn");
                  if (backBtn && backBtn.offsetParent !== null) {
                    try {
                      backBtn.focus({ preventScroll: true });
                    } catch {
                      backBtn.focus();
                    }
                  }
                }
              }
            }
          }
        } catch {
        }
      }
      onColorThemeChange(() => {
        if (!document.body || getViewMode() !== "im" || routeKind() === "other") return;
        ensureTitlebar();
        ensureRail();
        bindSkinButtons();
      });
      viewportLayout = createViewportLayoutController({
        win: window,
        doc: document,
        ownership,
        getActiveConversationKey: () => activeColleagueId() || chatIdFromRoute(),
        getRouteKind: () => routeKind(),
        getRouteKey: () => location.pathname + location.search
      });
      lifecycle = createLifecycleCoordinator({
        win: window,
        doc: document,
        getRouteKind: () => routeKind(),
        getRouteKey: () => location.pathname + location.search,
        getViewMode: () => getViewMode(),
        setViewMode: (m) => setViewMode(m),
        onMountSession({ sessionScope }) {
          activeSessionScope = sessionScope;
          bodyObserverStarted = false;
          bodyWaitScheduled = false;
          lastMountedPath = "";
          ownership.captureFocus(".im-titlebar,.im-rail,.im-strip,.im-list-panel,.im-chat-panel,.im-search-view,.im-create-menu,.xim-skin-menu,.im-detail,.im-img-modal,.im-video-modal");
          viewportLayout.attach(sessionScope);
          startSessionObservers(sessionScope);
          renderActiveShell(sessionScope);
        },
        onRouteSync({ sessionScope }) {
          if (!sessionScope || sessionScope.isDisposed) return;
          activeSessionScope = sessionScope;
          renderActiveShell(sessionScope);
        },
        onUnmountSession() {
          viewportLayout?.detach();
          close();
          commentsManager.resetSession({ editorController: commentEditor, clearCache: true, releaseEditor: false });
          removeShell();
          clearPending();
          clearBatchFallbackTimer();
          feedEngine.reset();
          bound = false;
          bound$1 = false;
          bound$2 = false;
          listImeComposing = false;
          searchImeComposing = false;
          lastMountedPath = "";
          bodyObserverStarted = false;
          bodyWaitScheduled = false;
          detailRenderedHref = "";
          lastThreadDetail = null;
          lastObservedPublishResult = null;
          commentPaging = false;
          _feedSyncTimer = 0;
          quoteFloatHide = 0;
          activeSessionScope = null;
        },
        onEnsureNativeFab: ensureNativeFab,
        onRemoveNativeFab: removeNativeFab
      });
      Object.defineProperty(window, "__dingbiliLifecycle", {
        value: () => lifecycle.getState(),
        configurable: true
      });
      Object.defineProperty(window, "__dingbiliAdapters", {
        value: () => ({
          siteId: activeSiteAdapter.id,
          themeId: currentSkinId(),
          registeredSites: activeRegistry.listSites().map((s) => s.id),
          registeredThemes: activeRegistry.listThemes().map((t) => t.id),
          capabilities: activeSiteAdapter.getCapabilities(activeSiteAdapter.resolveRoute(window.location)),
          preferences: prefs.getSnapshot()
        }),
        configurable: true
      });
      Object.defineProperty(window, "__dingbiliNavigation", {
        value: () => ({
          route: activeSiteAdapter.resolveRoute(window.location),
          currentTarget: parseVideoTarget(window.location.href),
          returnOrigin: readVideoReturnOrigin(),
          feedMetrics: feedEngine.getMetrics(),
          searchState: searchActionState.getState()
        }),
        configurable: true
      });
      Object.defineProperty(window, "__dingbiliNativeComponents", {
        value: () => ({
          player: playerBorrow.getState(),
          editor: commentEditor.getState(),
          account: readNativeAccountState(document)
        }),
        configurable: true
      });
      Object.defineProperty(window, "__dingbiliP106State", {
        value: () => {
          const commentsState = commentsManager.getState();
          const editorState = commentEditor.getState();
          const vchatDiag = virtualChatStore.getDiagnostics();
          return {
            version: USERSCRIPT_METADATA.version,
            comments: {
              ...commentsState,
              lastPublishResult: lastObservedPublishResult || commentsState.lastPublishResult || null,
              publicWriteCount
            },
            editor: editorState,
            virtualChat: {
              ...vchatDiag,
              activeChatId: activeColleagueId(),
              localSendCount,
              publicWriteTriggeredByLocalChat: 0,
              lastLocalSendResult
            }
          };
        },
        configurable: true
      });
      Object.defineProperty(window, "__dingbiliP107State", {
        value: () => ({
          version: USERSCRIPT_METADATA.version,
          themeId: currentSkinId(),
          colorTheme: getColorTheme(),
          darkEffective: isDarkEffective(),
          hideMedia: isHideMedia(),
          viewport: viewportLayout ? viewportLayout.getState() : null,
          activeConversationId: activeColleagueId() || chatIdFromRoute(),
          activeColleagueId: activeColleagueId(),
          detailOpen: Boolean(detailView && detailView.classList.contains("is-open")),
          commentThreadOpen: Boolean(active && active.pane && active.pane.isConnected),
          decorativeClickCount,
          lastDecorativeAction
        }),
        configurable: true
      });
      lifecycle.syncNow("init");
      if (document.readyState === "loading") {
        document.addEventListener(
          "DOMContentLoaded",
          () => {
            lifecycle.syncNow("domcontentloaded");
          },
          { once: true }
        );
      }
    }
    run();
  }

  // src/userscript/main.js
  function safeLocalStorage(win) {
    try {
      return win?.localStorage || null;
    } catch {
      return null;
    }
  }
  function bootstrapDingBili() {
    const win = typeof window !== "undefined" ? window : globalThis;
    const doc = typeof document !== "undefined" ? document : null;
    if (win.top !== win.self) return;
    const registry = createAdapterRegistry({ defaultThemeId: DEFAULT_THEME_ID });
    registerDefaultThemes(registry);
    registry.registerSite(createBilibiliSiteAdapter({ win, doc }));
    const siteAdapter = registry.matchSite(win.location);
    if (!siteAdapter) return;
    let origin = "";
    try {
      origin = win.location?.origin || "";
    } catch {
      origin = "";
    }
    const rawHash = win.location?.hash || "";
    const sourceSkin = parseSourceSkinFromHash(rawHash);
    const preferences = createPreferenceStore({
      storage: safeLocalStorage(win),
      origin,
      sourceSkin,
      defaultSkin: DEFAULT_THEME_ID
    });
    const prefSnap = preferences.getSnapshot();
    if (sourceSkin) {
      if (!prefSnap.skinExplicit && prefSnap.skinSource === "source") {
        preferences.persistInheritedSkin(sourceSkin);
      }
      if (preferences.isStorageAvailable() || prefSnap.skinExplicit || prefSnap.viewModeExplicit) {
        try {
          const cleanedHash = stripSourceSkinFromHash(rawHash);
          const nextUrl = (win.location?.pathname || "/") + (win.location?.search || "") + cleanedHash;
          win.history?.replaceState?.(win.history.state ?? null, "", nextUrl);
        } catch {
        }
      }
    }
    startBaselineRuntime({ registry, siteAdapter, preferences });
  }
  bootstrapDingBili();
})();
