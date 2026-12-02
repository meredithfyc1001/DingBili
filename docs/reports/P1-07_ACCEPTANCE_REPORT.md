# P1-07 验收报告：钉钉桌面交互与小窗

**验收日期**：2026-12-01（上海时间）  
**分支**：`feat/p1-07-dingtalk-desktop-narrow`（基于 `main` 提交 `4f083a8`）  
**交付版本**：`0.1.0-p1.7`  
**构建产物**：`dist/DingBili.user.js`（`950,540` 字节 / `20,867` 行）  
**构建产物 SHA-256**：`4B6C2293833D1794D93E71B436889610AF423A0C0730907C78D7D258192B42E7`

---

## 1. 验收项总览（P1-07）

| 验收项 | 关联基线 / 判据 | 状态 | 核心证据摘要 |
|---|---|---|---|
| **A07.1-1** 多视口桌面与窄窗鼠标+键盘双路交互（关闭 `KF-12`） | `KF-12` / `PB-01` | **PASS** | Chrome+Edge 在 `1440×900`、`1280×720`、`900×800` 三档视口下以真实鼠标与键盘（`ArrowDown`/`Enter`/`Space`/`Escape`）依次完成：打开同事 `fake:0`/`fake:1`、打开分区 `channel:music`、进入推荐视频详情、打开 `.im-comment-thread` 楼中楼并返回列表。各操作区与 `.im-colleague-view`/`.im-chat-panel`/`.im-detail-view`/`.im-comment-thread` 尺寸均非零，头部标题与动作栏重叠面积 `0`，`T01` 中 `KF-12` 基线断言翻转验证 PASS；代表截图落盘于 `test-results/p1-07-evidence/`。 |
| **A07.1-2** `1000px` 断点连续缩放会话保持 | `A07.1` | **PASS** | 在 `1001×800` 打开同事 `fake:2` 与分区 `channel:tech` 后依次缩放 `1001 → 1000 → 999 → 1001`，全程 `activeConversationId` 保持一致不串会话；`<= 1000px` 时 `im-topic-open === true`、主会话全宽可见、`.im-narrow-back-btn` 可点击回列表并正确回焦，回到 `1001px` 恢复三栏且保留原会话。 |
| **A07.1-3** 浅/深色、选中态、IME、菜单焦点、媒体开关与装饰诚实性 | `A07.1` | **PASS** | 浅/深色切换同步 `.im-dark-toggle[aria-pressed]` 与 `.im-colleague-view` 深色样式（背景非 `#fff`）；当前列表项带 `aria-current="true"`；列表搜索框与同事输入框 `compositionstart/end` 不误发；`.xim-skin-menu` 支持 `Esc` 关闭并回焦触发按钮；`.im-hide-media-toggle` 经 `ownership.toggleRootClass` 接管并在退回原版后清零；顶栏 `cast`/`create` 与侧栏装饰项标注 `data-decorative="1"`，点击后显示「仅外观装饰，未接入真实企业 IM 服务」，URL、活动会话均无变化且公开写动作为 `0`。 |
| **A07.1-VISUAL-REF** 官方指定钉钉参考版本逐屏视觉签收 | `A07.1` / `P1_DEPENDENCIES.md` | **NOT TESTED** | 尚未提供人工指定的官方钉钉桌面客户端参考版本号与对照截图；本轮已完成结构布局、间距非重叠、浅/深色及非零可见面积自检，官方参考图逐屏签收记为 `NOT TESTED` 待人工提供参考画面。 |
| **A07.2-1** 三主题核心路径与窄窗回归 | `A07.2` / `PB-01` | **PASS** | `dingtalk`、`feishu`、`wecom` 三主题分别完成首页 → 搜索 → 视频详情 → `.im-comment-thread` 楼中楼（`样本甲`/`样本乙`），且 `900×800` 下三主题同事会话开闭均正常、`0` `pageerror`、`1440×900` 几何尺寸不回退。 |
| **A07.2-2 × F1–F4** 钉钉 `900×800` 小窗回列表与退回原版四路恢复 | `A07.2` / `F1`–`F4` | **PASS** | Chrome+Edge 在 `900×800` 下完成以下四路独立恢复验收，详见下表。 |
| **A07-UNIT** 视口断点与装饰提示模块单元测试 | P1-07 核心模块 | **PASS** | `npm.cmd run test:unit`：**62/62 PASS**（23 suites，0 fail，0 skipped，`499.35ms`），含新增 [p1-07-viewport-layout.test.mjs](../../tests/unit/p1-07-viewport-layout.test.mjs)（5 项）。 |
| **A07-REPRO-BUILD** 单文件构建与双目录可重复构建校验 | P1-01 延续契约 | **PASS** | `npm.cmd run verify:repro`：双洁净临时目录构建 SHA-256 均为 `4B6C2293833D1794D93E71B436889610AF423A0C0730907C78D7D258192B42E7`，与工作区 `dist/DingBili.user.js` 一致，`upstreamSnapshotVerified: true`。 |
| **A07-E2E-ALL** 全量 Playwright `addInitScript` 回归（Chrome + Edge） | `A01`–`A07` | **PASS** | `npm.cmd run test:e2e`：**66/66 PASS**（Chrome 33 + Edge 33，`3.0m`，0 `pageerror`），含新增 [p1-07-dingtalk-desktop-narrow.spec.mjs](../../tests/e2e/p1-07-dingtalk-desktop-narrow.spec.mjs)（10 项）与翻转后的 `KF-12` 用例。 |
| **A07-REAL-TM** 真实 Chrome + Tampermonkey 合成与匿名只读实站验收 | 真实脚本管理器 | **PASS** | 隔离 Chrome `158.0.8127.37` + 篡改猴 `5.5.1` 执行 `npm.cmd run test:tm:chrome`：新增 `narrow900Check`（`hasTopicOpen: true, chatDisplay: "flex", colleagueWidth: 844, returnedToList: true`）以及主/搜索/iframe/停用/匿名只读 B 站（`wwwEnabled`、`searchEnabled`、`wwwDisabledNative`）全部 **PASS**。 |
| **A07-FIREFOX** Firefox 浏览器验证 | `P1-08` 安装矩阵 | **NOT TESTED** | 本机未安装 Firefox，按规划留待 P1-08 统一测试。 |

---

## 2. F1–F4 四路独立恢复记账表（`900×800` 小窗）

| 路径 | 输入与操作 | 独立核对实测结果 | 状态 |
|---|---|---|---|
| **F1 · 同文档 SPA** | `900×800` 开启 `im-hide-media`、打开 `fake:0` 并关闭、进入 `channel:music`、点击 `.im-narrow-back-btn` 回列表、通过外观菜单切回原版；点击 `.xim-fab` 恢复后依次 `pushState('/unsupported')` 与 `replaceState('/')` | 原版态 `hasImTheme=false`、`hasTopicOpen=false`、`hasHideMedia=false`、`hasSkinLock=false`、`shellCount=0`、`title="Fixture Native"`、`origId="orig"`、`origHref="data:,native"`、`nativeButtonClicks=1`；同文档恢复与路由往返始终最多 1 套有效壳。 | **PASS** |
| **F2 · 整页刷新** | `900×800` 在打开 `fake:0` 后整页 `reload`（IM 态）；切原版后再 `reload`（原版态） | IM 刷新后重建单套壳且 `Explore` 首页落回列表（`hasTopicOpen=false`）；原版刷新后 `shellCount=0`、`hasImTheme=false`、`hasTopicOpen=false`，`.xim-fab` 可用。 | **PASS** |
| **F3 · 浏览器后退及前进** | `900×800` 跨文档导航 `/` → `/video/BV1ab1234567/?p=2&t=23` → `/unsupported` 后逐次 `goBack()` 与 `goForward()` 并记录 `pageshow.persisted`；补测同文档 `pushState` 后退/前进及 `pagehide`/`pageshow (persisted: true)` | 跨文档后退/前进均严格保持支持页 `shellCount=1`、未支持页 `shellCount=0`；`pageshow` 历史记录完整（合成路由环境 `persisted=false`，同文档模拟 BFCache `pagehide/pageshow (persisted: true)` 挂卸单壳无残留）。 | **PASS** |
| **F4 · 冷启动** | `900×800` 以独立持久化偏好上下文冷启动原版模式，另以全新隔离无偏好上下文冷启动默认钉钉态 | 已保存原版偏好冷启动 `shellCount=0`、`hasTopicOpen=false`、`nativeButtonClicks=1`；全新隔离配置默认挂载钉钉（`themeId="dingtalk"`, `isNarrow=true`, `topicOpen=false`），点击 `fake:0` 正常进入可见会话。 | **PASS** |

---

## 3. 本阶段新增与修改模块

1. **核心状态机与装饰契约**（[viewport-layout.js](../../src/core/viewport-layout.js)）：
   - 导出 `NARROW_BREAKPOINT_PX`（`1000`）、`isNarrowViewportWidth`、`resolveDecorativeAction` 与 `createViewportLayoutController`，统一管理 `im-topic-open`（经 `ownership.toggleRootClass` 受控写入并在卸载时清空）、窗口 `resize` 跨断点会话保留及非成功装饰动作提示。
2. **三主题样式与适配器增强**（[styles.js](../../src/themes/shared/styles.js)、[renderer.js](../../src/themes/shared/renderer.js)）：
   - 补充 `<= 1000px` 窄窗 `.im-narrow-back-btn` 与 `.im-chat-panel`/`.im-chat-header` 自适应规则、`.im-colleague-view` 深色模式 token 覆盖以及高对比 `:focus-visible` 焦点环；为 `.im-conv.active` 补充 `aria-current="true"`，在保证 1440×900 既有三主题几何尺寸完全不变的前提下增强键盘与窄窗可用性。
3. **运行时交互接线**（[legacy-runtime.js](../../src/baseline/legacy-runtime.js)）：
   - 接入 `viewportLayout` 生命周期与 `sessionStorage` 跨文档窄窗交接（防源页提前消费竞态）、`.im-narrow-back-btn` 与 `Escape` 返回列表、`.im-list-body` 方向键与 `Space`/`Enter` 键盘操作、`.im-rail` `Enter`/`Space` 键盘操作、`.xim-skin-menu` `role="menu"` 与 `Esc` 回焦、`im-hide-media` 所有权修复及只读诊断钩子 `window.__dingbiliP107State()`。

---

## 4. 本地验证命令实录

- `npm.cmd run build`（退出码 `0`）：`dist/DingBili.user.js`（`bytes=950540`，`lines=20867`，SHA-256 `4B6C2293833D1794D93E71B436889610AF423A0C0730907C78D7D258192B42E7`）。
- `npm.cmd run test:unit`（退出码 `0`）：`tests 62, suites 23, pass 62, fail 0, skipped 0`（`499.3469ms`）。
- `npm.cmd run verify:repro`（退出码 `0`）：`status: "PASS", version: "0.1.0-p1.7", upstreamSnapshotVerified: true`。
- `npm.cmd run test:e2e`（退出码 `0`）：`66 passed (3.0m)`（Chrome `33/33` + Edge `33/33`）。
- `npm.cmd run test:tm:chrome`（退出码 `0`）：真实 Chrome `158.0.8127.37` + Tampermonkey `5.5.1`（`status: "PASS"`, `narrow900Check` PASS, `liveAnonymousChecks` PASS）。
- `git -C P0-audit/upstream status --porcelain`：空输出（上游只读快照无任何变更）。
