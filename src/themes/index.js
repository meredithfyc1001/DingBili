import { dingtalkTheme, DINGTALK_THEME_DEF } from './dingtalk.js';
import { feishuTheme, FEISHU_THEME_DEF } from './feishu.js';
import { wecomTheme, WECOM_THEME_DEF } from './wecom.js';

export const DEFAULT_THEME_ID = 'dingtalk';
export const THEME_ORDER = Object.freeze(['dingtalk', 'feishu', 'wecom']);

export const THEME_DEFINITIONS = Object.freeze({
  dingtalk: DINGTALK_THEME_DEF,
  feishu: FEISHU_THEME_DEF,
  wecom: WECOM_THEME_DEF,
});

export const THEMES = Object.freeze({
  dingtalk: dingtalkTheme,
  feishu: feishuTheme,
  wecom: wecomTheme,
});

export function registerDefaultThemes(registry) {
  for (const id of THEME_ORDER) {
    registry.registerTheme(THEMES[id]);
  }
  return registry;
}

export { dingtalkTheme, feishuTheme, wecomTheme };
