/**
 * Theme CSS templates and layout token interpolation (site-agnostic).
 */

const CSS_CONVERSATION = `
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

const CSS_SEARCH = `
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

const CSS_DD = String.raw`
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

const CSS_FS = String.raw`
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

const CSS_WECOM = String.raw`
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

const CSS_CORE_EXTRA = String.raw`.im-nav2-cat-dot {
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

const CSS_X_VIDEO = `html.im-theme .im-video {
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

const CSS_COMMENT_THREAD = `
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

export const THEME_CSS_MAP = Object.freeze({
  dingtalk: CSS_DD,
  feishu: CSS_FS,
  wecom: CSS_WECOM,
});

const DEFAULT_LAYOUTS = Object.freeze({
  dingtalk: { railWidth: 56, nav2Width: 0, stripWidth: 0, listWidth: 320, titlebarHeight: 40 },
  feishu: { railWidth: 230, nav2Width: 0, stripWidth: 48, listWidth: 360, titlebarHeight: 0 },
  wecom: { railWidth: 162, nav2Width: 0, stripWidth: 0, listWidth: 320, titlebarHeight: 0 },
});

export function interpolateThemeCss(css, layout = {}, tokens = {}) {
  const rootClass = tokens.rootClass || 'im-theme';
  const darkClass = tokens.darkClass || 'im-dark';
  const lockClass = tokens.lockClass || 'im-skin-lock';
  return String(css || '')
    .replace(/__ROOT_CLASS__/g, rootClass)
    .replace(/__DARK_CLASS__/g, darkClass)
    .replace(/__LOCK_CLASS__/g, lockClass)
    .replace(/__RAIL_WIDTH__/g, String(layout.railWidth ?? 56))
    .replace(/__NAV2_WIDTH__/g, String(layout.nav2Width ?? 0))
    .replace(/__STRIP_WIDTH__/g, String(layout.stripWidth ?? 0))
    .replace(/__LIST_WIDTH__/g, String(layout.listWidth ?? 320))
    .replace(/__TITLEBAR_HEIGHT__/g, String(layout.titlebarHeight ?? 0));
}

export function buildThemeCss(themeOrId, tokens = {}) {
  const id = typeof themeOrId === 'string' ? themeOrId : themeOrId?.id || 'dingtalk';
  const layout =
    (typeof themeOrId === 'object' && themeOrId?.layout) ||
    DEFAULT_LAYOUTS[id] ||
    DEFAULT_LAYOUTS.dingtalk;
  const skinCss = THEME_CSS_MAP[id] || CSS_DD;
  const coreAndSkin = interpolateThemeCss(skinCss + '\n' + CSS_CORE_EXTRA, layout, tokens);
  return [coreAndSkin, CSS_X_VIDEO, CSS_COMMENT_THREAD, CSS_SEARCH, CSS_CONVERSATION].join('\n');
}
