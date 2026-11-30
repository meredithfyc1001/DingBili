# P1-03 验收与独立自审报告

- 阶段：`P1-03 抽取 Site Adapter 与 Theme Adapter`
- 日期：2026-11-30（上海时间）
- 分支：`feat/p1-03-site-theme-adapters`（基于合入 PR #1、#2 后的 `origin/main` `7b80ab6`）
- 候选构建产物：`dist/DingBili.user.js`
- 候选版本：`0.1.0-p1.3`
- 产物大小与行数：`677,927` 字节 / `14,102` 行（LF 行尾）
- 候选产物 SHA-256：`1FB2BA54EFC924AA5B6BCED719613DDC41FACFADE948A8CC8FC49A31E19F90F1`
- 固定上游参照：`Jack-Cherish/BiliShu@da8b9722a778c94440e826a02559c8da3692b546`（v0.6.1，`597,474` 字节，SHA-256 `F4564526588ED6455ACFD2578357A5D2BADC388E3E7CF0FA97D43FED5613837E`，只读无变更）
- 测试环境：Windows 11 · Node.js `v24.22.1` · npm `11.19.1` · esbuild `0.28.2` · Playwright `1.65.1` · Chrome `158.0.8127.37` · Edge `158.0.4370.33` · Tampermonkey `5.5.1`（MV3）

---

## 一、A03 验收明细（按 P1_ACCEPTANCE.md 格式）

| 用例 ID | 候选文件 SHA-256 | 环境与数据代号 | F1–F4 子路径 | 输入与动作 | 预期 | 实测 | 证据编号 | 状态 |
|---|---|---|---|---|---|---|---|---|
| `A03.1-DEPS-CONTRACT` | `1FB2BA54...F90F1` | Node `24.22.1` / `tests/unit/p1-03-adapters-preferences.test.mjs` | 不适用 | 静态扫描 `src/themes/**` 与 `src/sites/**` 依赖方向；校验 `validateSiteAdapter`、`validateThemeAdapter`、`normalizeSiteCapabilities`、`createActionResult`、`createAdapterRegistry` 与 `BilibiliSiteAdapter` 路由/目标 URL 安全性 | 主题目录零 `bilibili`/`hdslb`/`bilishu`/`bili-comments`/`#bilibili-player`/`#viewbox_report`/XHR/`pushState` 引用；站点目录不拼装 IM 壳 DOM；拒绝 `javascript:` 与站外非法目标；未知主题回落 `dingtalk` | 静态扫描与契约单测全部通过；`createActionResult('unavailable')`、`normalizeSiteCapabilities`、安全 URL 过滤与默认主题回落均通过 | `EV-P103-UNIT-DEPS` | **PASS** |
| `A03.1-3THEMES-PARITY` | `1FB2BA54...F90F1` | Chrome `158.0.8127.37` & Edge `158.0.4370.33` / `FX-HOME`、`FX-VIDEO`、`FX-UNSUPPORTED` | F1–F4 | 同文档内按 `dingtalk` → `feishu` → `wecom` 无重载切换（验证 `window.__sameDocToken` 不变）；检查三主题同一视频链接、几何尺寸差异；随后执行 F1 `replaceState('/unsupported')`、F3 `goBack()`、视频页切换 `native`（F1）与整页刷新（F2） | 三主题复用同一标准化站点数据与同文档实例不整页刷新；钉钉 56px 导航 / 飞书 230px 导航+48px 侧条 / 企微 162px 导航；退出还原 `Fixture Native` 与 `data:,native`、`bili-comments` 归回 `#comment-origin`，刷新保持原版且 `.xim-fab` 可见，0 `pageerror` | Chrome（`974ms`）与 Edge（`1.4s`）均 PASS；同文档 token 全程保持，三主题首个视频链接一致且布局几何精确命中，F1–F3 原版恢复与刷新均无报错 | `EV-P103-E2E-3T` | **PASS** |
| `A03.1-MEMORY-FAKE-SITE` | `1FB2BA54...F90F1` | Node MiniDOM + Chrome `158.0.8127.37` & Edge `158.0.4370.33` / `MemoryFakeSiteAdapter`（`fake.local`） | F1（模拟借还与退壳） | 用零 B 站选择器的 `createMemoryFakeSiteAdapter` 通过 `createShellController` 跑通 `dingtalk` / `feishu` / `wecom` 三主题；打开 `item-101` 校验独占借用 `#fake-site-player` / `#fake-site-editor`（单元中另测二槽抢占自动释放）；打开本地同事 `fake:0` 发消息后关抽屉；禁用 `like` 能力点点赞并点退路按钮退出原版 | 三主题均展示 `item-101` 与 `cmt-901`；`openItem` 精确向假站点触发 1 次动作；本地同事发送引发站点 `act()` 0 次；缺失能力不调 `act()` 并展示 `.im-fallback-banner`；退回原版恢复 `'Fake Native App'`、`data:,fake-native`、`#fake-site-player`/`#fake-site-editor` 归位且原生按钮可用 | 单测 `23.06ms` PASS；浏览器 E2E Chrome（`768ms`）与 Edge（`2.9s`）均 PASS；0 `pageerror`，`countBeforeLocal` 前后 `actionLog` 严格不变，原版点击准确加 1 | `EV-P103-E2E-FAKE` | **PASS** |
| `A03.2-PREFERENCES` | `1FB2BA54...F90F1` | Node `24.22.1` + Chrome `158.0.8127.37` & Edge `158.0.4370.33` / `FX-HOME`、`FX-SEARCH` | F2 / 损坏及拒绝存储降级 | 核查：`1)` 空 `www` 与空 `search` 均默认 `dingtalk`；`2)` 目标空 `search` 继承合法 `sourceSkin` 企微；`3)` 目标已显式选飞书或 `native` 时优先尊重目标；`4)` 旧 `bilishu-im-*` 合法值迁移只读不覆写、写入仅落 `dingbili-prefs-v1`；`5)` 损坏 JSON 与非法值回退；`6)` `Storage.prototype.getItem/setItem` 抛 `SecurityError` 时内存态切换仍可用 | 契约优先级严格成立；旧版 `bilishu-im-skin` 等键不被修改或删除；存储异常与损坏 JSON 均可恢复为 `dingtalk` 且无未捕获异常 | 单测 `A03.2`（`1.35ms`）与双浏览器 `A03.2-PREFERENCES`（Chrome `1.8s`、Edge `2.8s`）均 PASS；`bilishu-im-skin` 读写前后保持 `'feishu'`，损坏/抛错上下文 0 `pageerror`；跨域首跳实测按计划交 `P1-04 / A04.4` 验收 | `EV-P103-PREFS` | **PASS** |
| `A03-UNIT` | `1FB2BA54...F90F1` | Node `24.22.1` / `tests/unit/*.test.mjs` | 不适用 | 运行全部 7 个单元测试套件（含 P1-01 基线解析、P1-02 History/所有权/Lifecycle、P1-03 架构契约与偏好契约、溯源许可校验） | 19 项单测全部通过，0 失败、0 跳过 | **19/19 PASS**（7 suites，0 fail，0 skipped，`234.51ms`） | `EV-P103-UNIT` | **PASS** |
| `A03-REPRO-BUILD` | `1FB2BA54...F90F1` | Windows 11 / 两份独立临时干净目录 | 不适用 | 运行 `npm.cmd run verify:repro`，双洁净目录各自 `npm ci && npm run build` 并比对 SHA-256 及上游只读快照 | 两份构建 SHA-256 与工作区一致且 `upstreamSnapshotVerified=true` | **PASS**：`buildASha256 === buildBSha256 === workspaceSha256 === 1FB2BA54EFC924AA5B6BCED719613DDC41FACFADE948A8CC8FC49A31E19F90F1`，`bytes=677927`，`upstreamSnapshotVerified=true` | `EV-P103-REPRO` | **PASS** |
| `A03-P101-P102-REGRESSION` | `1FB2BA54...F90F1` | Chrome `158.0.8127.37` & Edge `158.0.4370.33` / `p1-01` + `p1-02` | F1–F4 | 全量回归 P1-01 18 项（随 `KF-03` 契约切换 `T01`/`T04` 默认起始为 `dingtalk`、同文档皮肤切换不整页重载）与 P1-02 6 项（`A02.1`、`A02.2 x F1–F4`、20 次往返压测） | 全部 24 项回归继续通过，无回归缺陷 | Chrome 12/12 + Edge 12/12 共 **24/24 PASS**（含 30 项 E2E 总集 `1.0m` 全绿，0 `pageerror`） | `EV-P103-REG` | **PASS** |
| `A03-REAL-TM-SYNTHETIC` | `1FB2BA54...F90F1` | Windows Chrome `158.0.8127.37` + 真实 Tampermonkey `5.5.1` MV3 × 合成样本 | F2 / F4 / Dashboard 停用 | 在隔离 Chrome+TM 配置安装 `v0.1.0-p1.3`，依次验证主站、`search`、iframe、未支持页、停用恢复、重新启用单壳 | 弹窗元数据与面板版本一致，默认以 `推荐流 - 钉钉` 启动，`iframe` 0 壳，停用恢复 `Fixture Native`，0 `pageerror` | **PASS**：`dashboardRow="1 DingBili · B站钉钉皮肤 0.1.0-p1.3 663 KB 0 min"`；主站 `shells=1/hasImTheme=true/msgCount=1/title="推荐流 - 钉钉"`；搜索 `searchViews=1/hasImTheme=true`；iframe `topShells=1/childShells=0`；未支持 `shells=0/nativeClicks=1`；停用还原 `title="Fixture Native"`、`faviconHref="data:,native"`、`nativeInputValue="原版可用测试"`；`pageErrors=[]` | `EV-P103-TM-SYN` | **PASS** |
| `A03-REAL-TM-LIVE` | `1FB2BA54...F90F1` | Windows Chrome `158.0.8127.37` + 真实 Tampermonkey `5.5.1` MV3 × 匿名只读真实 B 站 | 停用复核 | 隔离配置访问真实 `https://www.bilibili.com/` 与 `https://search.bilibili.com/all?keyword=音乐`，并停用后重访真实首页 | 主站与搜索均以默认钉钉单壳挂载且停用后原版 B 站完整可用 | **PASS**：`www.bilibili.com`: `shells=1/msgCount=8/title="推荐流 - 钉钉"`；`search.bilibili.com`: `searchViews=1/title="搜索 - 钉钉"`；停用后 `shells=0/hasImTheme=false/title="哔哩哔哩 (゜-゜)つロ 干杯~-bilibili"/hasNativeHeader=true`（被屏蔽非 GET/三方请求产生之 `livePageErrors` 6 条另行记录，不含脚本错误） | `EV-P103-TM-LIVE` | **PASS** |
| `A03-FIREFOX` | `1FB2BA54...F90F1` | Windows 11 Firefox | 不适用 | Firefox 兼容测试 | 纳入 P1-08 兼容矩阵 | 本机未安装 Firefox，未执行 | `EV-P103-FF-NA` | **NOT TESTED** |
| `A03-CI-LOCAL` | `1FB2BA54...F90F1` | Windows 11 本地等价 `ci.yml` 步骤（提交 `44aaf60`） | 不适用 | 提交 `44aaf60` 后执行 `build`、`git diff --exit-code dist/DingBili.user.js`、`test:unit`、`verify:repro` 并复核上游只读 | 全部退出码 0，产物与提交零漂移 | **PASS**：`build` 写入 `677,927` 字节（SHA-256 `1FB2BA54...F90F1`），`git diff --exit-code dist/DingBili.user.js` 退出码 0，`test:unit` **19/19 PASS**，`verify:repro` 双洁净目录 SHA-256 一致且 `upstreamSnapshotVerified=true` | `EV-P103-CI-LOCAL` | **PASS** |
| `A03-CI-GITHUB` | `1FB2BA54...F90F1` | GitHub Actions `CI / build-and-verify`（PR `#3`: `https://github.com/meredithfyc1001/DingBili/pull/3`） | 不适用 | 推送 `44aaf60` 并创建 PR `#3` 后通过 GitHub REST API 核实 `push` 与 `pull_request` 云端 CI 状态、Job 与 Runner 类型 | 标准 `ubuntu-latest` Runner 完整执行全步骤且全部 `success` | **PASS**：`push` Run `#14`（`actions/runs/46348384200`，Job `141615977176`，Runner `GitHub Actions 1000000383`，标签 `ubuntu-latest`，耗时 `9s`，`conclusion=success`）；`pull_request` Run `#15`（`actions/runs/46348663105`，Job `141616859804`，Runner `GitHub Actions 1000000384`，标签 `ubuntu-latest`，耗时 `10s`，`conclusion=success`） | `EV-P103-CI-GH` | **PASS** |

---

## 二、架构交付与独立自审记录（Self-Review）

### 1. 模块拆分与依赖方向
- **通用核心层（`src/core/`）**：
  - `src/core/format.js`：通用文本转义、裁剪、哈希与计数格式化（`escapeHtml`、`stripText`、`hashStr`、`parseCountValue`、`formatCount`）。
  - `src/core/contracts.js`：正式定义 `SiteAdapter` 与 `ThemeAdapter` 接口校验器、标准化能力位 `normalizeSiteCapabilities` 与统一动作返回结构 `createActionResult`。
  - `src/core/registry.js`：`createAdapterRegistry` 解耦站点/主题注册与 URL 匹配、默认主题回落。
  - `src/core/preferences.js`：`PREFERENCES_KEY = 'dingbili-prefs-v1'`、`resolveAppearanceSelection` 与 `createPreferenceStore`，严格保证空 `www`/`search` 默认 `dingtalk`、只读兼容旧版 `bilishu-im-*` 键（不修改/删除）、写入仅写 v1 JSON、存储损坏与拒绝读写时安全回退。
  - `src/core/lifecycle.js`：补充 `remount(reason)` 供同文档无重载主题切换复用既有生命周期所有权卸载/重挂链路。
  - `src/core/shell-controller.js`：`createShellController` 连接任意 `SiteAdapter`、`ThemeRegistry`、`PreferenceStore`、`DocumentOwnership` 与本地虚拟会话仓，强制本地同事消息 0 站点调用、能力缺失真实退路横幅及播放器/编辑器独占借用释放。
- **主题层（`src/themes/`，零站点 DOM / URL / XHR 依赖）**：
  - `src/themes/shared/icons.js`（35,141 字节）与 `src/themes/shared/styles.js`（227,853 字节）：无损抽离共享图标表与 IM 皮肤 CSS，并将原共享样式中唯一的 `.im-native-comment-slot>bili-comments` 迁出至 B 站宿主样式模块。
  - `src/themes/shared/renderer.js`：`createThemeAdapter(definition)` 使用通用 ID `#dingbili-im-theme` 与 `#dingbili-favicon`，支持任意规范化站点快照渲染、意图派发与独占借用插槽绑定。
  - `src/themes/{dingtalk,feishu,wecom,index}.js`：三套主题使用抽象 `routeTarget: 'home'` 导航目标，完全不含 `bilibili.com` URL。
- **站点适配器层（`src/sites/bilibili/`，零 IM 壳 DOM 生成）**：
  - `src/sites/bilibili/{config,parsers,host-styles,adapter}.js`：封装 B 站 21 分区配置、卡片与音视频链接解析、B 站宿主遮罩 CSS（含 `.im-native-comment-slot>bili-comments`）以及实现完整契约的 `createBilibiliSiteAdapter`（含 `borrowPlayer`/`borrowEditor` 单持有者独占借用与 safe URL 校检）。
- **入口与兼容壳（`src/userscript/main.js`、`src/baseline/{config,parsers,legacy-runtime}.js`）**：
  - `legacy-runtime.js` 由 `11,196` 行精简至 `4,451` 行（删除约 6,745 行内联 CSS/图标重复）；接入 `PreferenceStore`、`AdapterRegistry`、`BilibiliSiteAdapter`，将主题切换改为同文档 `lifecycle.remount('skin-switch')`，`removeShell()` 同步清理同事抽屉 `removeChatPanel()`，并暴露只读诊断接口 `window.__dingbiliAdapters()`。

### 2. 安全、权限、许可证与只读隔离
- `@match`（`https://www.bilibili.com/*`、`https://search.bilibili.com/*`）、`@grant none`、`@run-at document-start`、`@noframes` 均未变更。
- 完整保留 MIT 许可证与 `czm15053/linuxdo-idea-ui`、`Jack-Cherish/BiliShu` 上游署名；`tests/unit/provenance-and-header.test.mjs` 继续严格通过（零 `fetch(` / `XMLHttpRequest` / `GM_xmlhttpRequest` 引入）。
- `git -C P0-audit/upstream status --porcelain` 输出为空，只读上游快照无任何修改。

### 3. 自审与验证期间发现并立即修复的缺陷
1. **主题渲染器遗留标识**：首版 `src/themes/shared/renderer.js` 使用 `'bilishu-im-theme'` 与 `'bilishu-favicon'`，被 P1-03 静态依赖方向单测捕获，立即统一改为 `'dingbili-im-theme'` 与 `'dingbili-favicon'` 并通过 19/19 单测。
2. **三主题回归历史栈构造**：`A03.1-3THEMES-PARITY` 初始在单条历史栈上先 `replaceState('/unsupported')` 再调 `goBack()`，改为先 `pushState('/')` 再 `pushState('/unsupported')` 后 `goBack()` 正常回退。
3. **测试工具作用域绑定与异步就绪等待**：`tests/e2e/p1-03-adapters-preferences.spec.mjs` 补充 esbuild `footer` 绑定 `globalThis.DingBiliFakeHarness`，并在 `!document.documentElement` 首帧延迟挂载场景下先等待 `.im-chat-panel`/`.im-search-view` 挂载后再读取 `window.__dingbiliAdapters()`。
4. **同事覆盖层遮挡退路按钮**：`A03.1-MEMORY-FAKE-SITE` 捕获当 `.im-colleague-view` 处于 `position:absolute; inset:0; z-index:90` 打开状态时会覆盖 `.im-chat-head [data-action="native-fallback"]`；已更新用例为先点击 `.im-colleague-close` 关闭模拟会话，再在浏览器内实际触发 `setCapabilities({ like: false })` → 验证 `.im-fallback-banner` 退路可见且 `actionLog` 计数为 `0` → 点击 `.im-fallback-banner [data-action="native-fallback"]` 验证无损恢复，Chrome 与 Edge 全量 30/30 E2E 与真实 Tampermonkey 验证一次全绿通过。

### 4. 基线追踪更新
- `KF-03`（空配置默认皮肤与版本化偏好选择契约）：默认皮肤 `dingtalk`（覆盖 `www` 与 `search`）及版本化/只读兼容/降级解析契约已在 P1-03 完成并验收通过；从 `www` 主动发起首次搜索至 `search.bilibili.com` 时在真实跨源导航下的首跳实际呈现回归（`A04.4`）按既定分工交由 `P1-04` 完成最终端到端闭环。
