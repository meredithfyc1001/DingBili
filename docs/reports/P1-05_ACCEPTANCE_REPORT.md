# P1-05 验收报告：原生视频、账户与编辑器

**验收日期**：2026-12-01（上海时间）  
**分支**：`feat/p1-05-player-account-editor`（基于 `main` 提交 `b68db26`）  
**交付版本**：`0.1.0-p1.5`  
**构建产物**：`dist/DingBili.user.js`（`775,225` 字节 / `16,529` 行）  
**构建产物 SHA-256**：`1D7CEF3F1F0313FE8C6A0F15B05D7142BC0FEECA5F19272D61CBBF0BE58E0981`

---

## 1. 验收项总览（P1-05）

| 验收项 | 关联基线 / 判据 | 状态 | 核心证据摘要 |
|---|---|---|---|
| **A05.1** 原生播放器独占借还、原生控件透传与缺失退路（合成 Chrome+Edge） | `PB-06` | **PASS** | `player-borrow.js` 通过 `<!-- dingbili-player-anchor -->` 独占搬运 `#bilibili-player` 并阻断双音轨（`playingVideoCount === 1`）；Chrome+Edge 验证同一对象播放合成 WebM、暂停/续播、倍速 `1.5x`、全屏切换、弹幕开关、1080p 清晰度切换与 VIP 受限标记、音量静音切换、分 P 切换（`?p=1 -> ?p=2`）、`?t=23` 传递，以及缺失 `#bilibili-player` 时不克隆虚假 `<video>` 而显示 `.im-player-fallback-bar` 原版播放入口。 |
| **A05.1-LIVE** 匿名实站 `#bilibili-player` 实测能力分项记录 | P1-05 实站边界 | **PASS（能力分项记实）** | 隔离 Chrome `158.0.8127.37` + 篡改猴 `5.5.1` 匿名访问真实视频 `BV18AsQ6bEs6`（`npm.cmd run test:p1-05:live`）：借用前后 `#bilibili-player` 同一对象（`sameIdentity: true, insideSlot: true`）、实测播放推进 `currentTime=3.606227s` / `113` 帧（`duration=500`, `muted=false`）；**`pauseResume: PASS`**、**`playbackRate: PASS (1.5)`**、**`fullscreen: PASS (data-screen="web")`**、**`?t=10` 起播定位 `videoTime=10.014958s` (`PASS`)**、原版退回后 `shells=0, playerConnectedInNative=true, playerPaused=true`；高码率清晰度记为 **`RESTRICTED`**（480P–1080P60 受登录/大会员限制，默认 `360P 流畅`）；该单 P 样本分 P 记 **`NOT_AVAILABLE`**；实站弹幕与音量按钮选择器 DOM 状态在匿名探测未见变化，诚实记为 **`UNCONFIRMED`**（合成样本已验 `PASS`）。 |
| **A05.2 × F1–F4** 原版恢复、晚到宿主与父替换回收 | `F1`–`F4` | **PASS** | Chrome+Edge 验证播放态/暂停态/详情展开/草稿已输入条件下 `F1`（`pushState`/`replaceState` 同文档还原 `#bilibili-player` 与 `bili-comments` 原父/原兄弟顺序与草稿）、`F2`（重载）、`F3`（前进后退与 `pageshow.persisted`）、`F4`（冷启动）；另验证晚到 `#bilibili-player` / `bili-comments` 自动接管，以及站点替换 `#player-origin`/`#comment-origin` 为 `v2` 容器后丢弃失效旧节点且绝不复活已脱离父节点。 |
| **A05.3** 原生账户入口（匿名实站与合成登录态，关闭 `KF-09`） | `KF-09` | **PASS（匿名）；已登录直播 `NOT TESTED`** | `account-entry.js` 零 Cookie/凭据读取。合成 Chrome+Edge 通过钉钉 `.im-titlebar .me-chip` 与飞书/企微侧栏 `.im-rail-avatar`/`.im-rail-me` 验证匿名触发原生登录按钮、无登录按钮回退原版、合成 `space.bilibili.com/424242` 个人空间跳转及晚到昵称刷新；匿名实站 `test:p1-05:live` 验证点击钉钉 `.me-chip` 唤起 B 站原生登录弹窗（`hasLoginModal: true`）。无已授权账号，真实已登录线上跳转按规程记为 **`NOT TESTED`**。 |
| **A05.4 × F1–F4** 原生取消确认、皮肤代发阻断与资源释放（关闭 `KF-08`） | `KF-08` / `F1`–`F4` | **PASS** | `comment-editor.js` 与单元测试及 Chrome+Edge E2E 覆盖双输入框（`#header` + `#reply-container`）与单输入框（`data-reply-rpid` + `[data-cancel-reply]`）：实现“保留草稿 → 回复 A → 切换 B → 取消两次（原生取消仅委托 1 次）→ 顶层输入发布”，全部 `data-bilishu-reply`、`data-dingbili-reply`、`data-bilishu-active-reply`、`data-dingbili-active-reply` 与 `targetListenerCount` 均清零，且保留顶层草稿；不可确认取消的宿主（含冻结 `T06` 夹具及粘性宿主）在清除标记同时置位 `data-dingbili-send-blocked="1"` 阻断皮肤 `#pub` 发送（`publishClicks === 0`）并显示 `.im-native-comment-warning` 原版入口；`F1`–`F4` 回复中途退壳全部清零无残留。 |
| **A05-UNIT** 模块契约与状态机单元测试 | P1-05 工程约束 | **PASS** | `npm.cmd run test:unit`：**28/28 PASS**（12 suites，0 fail，0 skipped，331.49ms），含新增 [p1-05-player-account-editor.test.mjs](../../tests/unit/p1-05-player-account-editor.test.mjs) 与零网络/边界校验。 |
| **A05-REPRO-BUILD** 单文件构建与双目录可重复构建校验 | P1-01 延续契约 | **PASS** | `npm.cmd run verify:repro`：双洁净临时目录构建 SHA-256 均为 `1D7CEF3F1F0313FE8C6A0F15B05D7142BC0FEECA5F19272D61CBBF0BE58E0981`，与工作区 `dist/DingBili.user.js` 逐字节一致，`upstreamSnapshotVerified: true`。 |
| **A05-P101-P104-REGRESSION** 全量 E2E 回归（Chrome + Edge） | `A01`–`A04` | **PASS** | Playwright `addInitScript` **46/46 PASS**（Chrome 23 + Edge 23，`1.8m`，0 `pageerror`），含更新后闭环的 `T01`（`KF-09`）、`T06`（`KF-08`）以及 P1-01–P1-04 全部基线。 |
| **A05-REAL-TM-SYNTHETIC** 真实 Chrome + Tampermonkey 合成样本 | 真实脚本管理器 | **PASS** | 隔离 Chrome `158.0.8127.37` + 篡改猴 `5.5.1`（MV3，SHA-256 精确一致）执行 `npm.cmd run test:tm:chrome`：元信息解析、主/搜索匹配、iframe 隔离、不支持路由与停用/启用恢复均 **PASS**，`pageErrors: []`。 |
| **A05-REAL-TM-LIVE** 真实 Chrome + Tampermonkey 匿名只读 B 站 | 真实站点兼容 | **PASS** | 同次 `test:tm:chrome`：`wwwEnabled`（`shells: 1, msgCount: 8, title: "推荐流 - 钉钉"`）、`searchEnabled`（`searchViews: 1, title: "搜索 - 钉钉"`）、`wwwDisabledNative`（`shells: 0, hasNativeHeader: true`）均 **PASS**。 |
| **A05-FIREFOX** Firefox 浏览器验证 | `P1-08` 安装矩阵 | **NOT TESTED** | 本机无 Firefox，按依赖规划在 P1-08 统一验收。 |
| **A05-CI-LOCAL** 本地 CI 等价流水线 | `.github/workflows/ci.yml` | **PASS** | 基于提交 `ba394db`（代码冻结面）执行 `npm.cmd run build`、`git diff --exit-code dist/DingBili.user.js`、`npm.cmd run test:unit`（28/28 PASS）与 `npm.cmd run verify:repro`（PASS）全部退出码 `0`。 |
| **A05-CI-GITHUB** GitHub Actions 云端 CI | Public Repo Runner | **PASS** | PR [#5](https://github.com/meredithfyc1001/DingBili/pull/5)（`head_sha: ba394db5e8428f29ae6232491290365aac82c3aa`）：`push` Run `#24`（ID `46561165158`，Job `142348698784`，标准 `ubuntu-latest`）与 `pull_request` Run `#25`（ID `46561327408`，Job `142349256313`，标准 `ubuntu-latest`）均为 **`conclusion: success`**。 |

---

## 2. 本阶段核心架构与代码变更

1. **原生播放器独占借还管理**（[player-borrow.js](../../src/sites/bilibili/player-borrow.js)、[legacy-runtime.js](../../src/baseline/legacy-runtime.js)、[host-styles.js](../../src/sites/bilibili/host-styles.js)、[styles.js](../../src/themes/shared/styles.js)）：
   - `createPlayerBorrowManager` 通过注释锚点 `<!-- dingbili-player-anchor -->` 借用并精确归位 `#bilibili-player`、防止双视频同时出声（`pauseOtherMedia`）、支持晚到容器等待（`waitForHost`）、父容器替换检测与旧节点安全丢弃（`reconcileReplacement`）、以及多 P 目录解析（`readMultiPartList`）。
   - 收敛 `.xim-video-lifted > div` 为 `:not([data-native-player="1"])` 避免误伤 `#bilibili-player` 原生控制条/菜单，补充 `:fullscreen` 与 `[data-screen="full"/"web"]` 全视口规则。
2. **零凭据原生账户入口（关闭 `KF-09`）**（[account-entry.js](../../src/sites/bilibili/account-entry.js)、[adapter.js](../../src/sites/bilibili/adapter.js)、[legacy-runtime.js](../../src/baseline/legacy-runtime.js)）：
   - `readNativeAccountState` 与 `openNativeAccountEntry` 仅从宿主公开 DOM 读取显示名、头像、合法 `space.bilibili.com` 主页或登录触发按钮（不读取任何 Cookie/凭据）。
   - 修复钉钉顶栏 `.im-titlebar button.me-chip[data-act="account"]` 及飞书/企微侧栏 `.im-rail-me`、`.im-rail-avatar` 点击与键盘回车响应。
3. **原生评论编辑器与可确认取消契约（关闭 `KF-08`）**（[comment-editor.js](../../src/sites/bilibili/comment-editor.js)、[feed-sync.js](../../src/sites/bilibili/feed-sync.js)、[adapter.js](../../src/sites/bilibili/adapter.js)）：
   - 实现 `inspectNativeReplyState` 与 `createNativeCommentEditorController`，交付 `enterReplyTarget`、`cancelReply`、`confirmReplyTarget` 与 `subscribeTargetChange` 契约供 P1-06 接入。
   - 同时覆盖双框模式与单框复用模式；支持晚到 `bili-comments` 等待占位（`data-editor-waiting="1"`）、父容器替换丢弃旧节点、重复取消幂等（不重复点击）、以及无法确认取消时阻断皮肤发送并退回原版。

---

## 3. 代码自审发现与已修复缺陷

1. **`doPlayInlineVideo()` 中 `closeImVideoModal()` 调用时机冲突**：自审发现 `closeImVideoModal()` 内部会调用 `restoreParkedVideo()` → `playerBorrow.release()`，原先置于 `playerBorrow.borrow()` 之后导致借用瞬间被释放、`T05`/`A05.1` 超时；已修正为仅当 `activeVideoModal || parkedVideo` 存在时于 `playerBorrow.borrow()` **之前**关闭旧弹窗。
2. **`inspectNativeReplyState()` 属性读取优先级偏差**：原本 `attrSources` 将 `host` 排在 `inlineBox` 之前，在快速切换线程时宿主级旧标记可能遮蔽新内联框属性；已调整为 `[inlineBox, threadEl, topBox, host]`，确保活跃内联框优先。
3. **预览节点严格模式与全屏控件定位**：将 `.im-reply-preview` 置于 `.im-native-comment-caption` 外部，避免多 `<span>` 破坏 `T06` 唯一标题定位与提示语义；为 `#bilibili-player` 全屏态控件补充布局与样式规则，保证控件在全屏切换后保持在视口可点击区域内。
4. **只读基线与边界核验**：`git -C P0-audit/upstream status --porcelain` 输出为空；`dist/DingBili.user.js` 头部元数据（`@match`、`@grant none`、`@run-at document-start`、`@noframes`、MIT 许可证及原作者署名）完整不变，且通过静态边界测试（Zero `fetch`/`XMLHttpRequest`、主题零站内选择器）。

---

## 4. 验证命令实录（本地）

- `npm.cmd test`（退出码 `0`）：
  - `build`: `bytes=775225 lines=16529 sha256=1D7CEF3F1F0313FE8C6A0F15B05D7142BC0FEECA5F19272D61CBBF0BE58E0981`
  - `test:unit`: `tests 28, suites 12, pass 28, fail 0, skipped 0`（`331.488ms`）
  - `verify:repro`: `status: "PASS", version: "0.1.0-p1.5", upstreamSnapshotVerified: true`
  - `test:e2e`: `46 passed (1.8m)`（Chrome `23/23` + Edge `23/23`）
- `npm.cmd run test:tm:chrome`（退出码 `0`）：
  - `"status": "PASS"`, `"candidateVersion": "0.1.0-p1.5"`, `"candidateSha256": "1D7CEF3F1F0313FE8C6A0F15B05D7142BC0FEECA5F19272D61CBBF0BE58E0981"`, `"chromeVersion": "158.0.8127.37"`, `"dashboardRow": "1 DingBili · B站钉钉皮肤 0.1.0-p1.5 760 KB 0 min"`, `syntheticChecks` 全部 **PASS**（`pageErrors: []`），`liveAnonymousChecks` **PASS**。
- `npm.cmd run test:p1-05:live`（退出码 `0`）：
  - `"status": "PASS"`, `videoNavigation: BV18AsQ6bEs6`, `playerBorrow.sameIdentity: true`, `playerBorrow.currentTime: 3.606227`, `totalVideoFrames: 113`, `pauseResume: PASS`, `playbackRate: PASS (1.5)`, `fullscreen: PASS (data-screen="web")`, `quality: RESTRICTED`, `startTimeSeek (?t=10): videoTime=10.014958`, `accountEntryAnon: PASS (hasLoginModal: true)`, `nativeRestore: shells=0, playerConnectedInNative=true, playerPaused=true`。
- `git -C P0-audit/upstream status --porcelain`：空输出（只读快照保持不变）。
