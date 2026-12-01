# P1-06 验收报告：评论、楼中楼与模拟会话

**验收日期**：2026-12-01（上海时间）  
**分支**：`feat/p1-06-comments-virtual-chat`（基于 `main` 提交 `9fe41a7`）  
**交付版本**：`0.1.0-p1.6`  
**构建产物**：`dist/DingBili.user.js`（`925,536` 字节 / `20,302` 行）  
**构建产物 SHA-256**：`1F0DCE687514F537F077047DB5B67FCECF96AFE2BF88DF728263D7744B4146C8`

---

## 1. 验收项总览（P1-06）

| 验收项 | 关联基线 / 判据 | 状态 | 核心证据摘要 |
|---|---|---|---|
| **A06.1** 真实评论结构化标识与双层独立分页（关闭 `KF-11`） | `KF-11` / `PB-07` | **PASS** | `comments-manager.js`（单元测试 15/15 PASS）及 Chrome+Edge E2E 验证主楼（`.im-comments-pagination`）与各楼层子回复（`.im-comment-thread`）独立维护 `idle/loading/done/error/timeout`；未知总数显示 `已加载 N 条` 不伪造站方总数；单次点击/重试严格触发 1 次原生动作；覆盖同名、重复文本、缺失 `rpid`（`WeakMap` 宿主绑定，不按姓名误关联）、图片/emoji、历史引用保留及虚拟滚动回收保留已确认条目。 |
| **A06.2 × F1–F4** 快速回复/取消、跨视频竞态与四路恢复（彻底关闭 `KF-08`） | `KF-08` / `F1`–`F4` | **PASS** | Chrome+Edge 验证视频甲草稿与回复目标选中、快速 `选择 → 取消 → 再选 → 取消` 后 `data-bilishu-reply` / `data-dingbili-reply` / `data-bilishu-active-reply` / `data-dingbili-active-reply` 残留数均为 `0` 且监听无增长、历史楼层引用与同视频顶层草稿保留；延迟的视频甲楼层回包在切换视频乙或退壳后由单调 `videoToken`/`sessionToken` 彻底丢弃，视频乙零串改；F1–F4 四路恢复全通。 |
| **A06.3** 公开互动三阶段委托与结果诚实判定（合成宿主） | `A06.3` | **PASS（合成）；实站已登录发表 `NOT TESTED`** | 合成 Chrome+Edge 分别判定 `enteredEditor` / `clickedNativeAction` / `siteConfirmedPublish`：覆盖顶层评论发布、子楼回复、取消后顶层发布（零错误收件楼层）、宿主拒绝/失败绝不显示已发布、失败后重试，以及不可确认取消时阻断皮肤发送（`0` 次原生点击）。无已授权测试账号，真实 B 站已登录公开评论发表按规程记为 **`NOT TESTED`**。 |
| **A06.4** 16 个模拟同事持久化与来源/配置隔离（关闭 `KF-10`） | `KF-10` / `PB-08` | **PASS** | `virtual-chat-store.js`（单元测试 14/14 PASS）及 Chrome+Edge E2E 验证 16 个模拟同事按浏览器配置 + 站点 origin + 会话 ID 版本化持久化（`dingbili-vchat-v1:<siteId>:<chatId>`）；刷新与重开标签后恢复且不重复预置开场；`search.bilibili.com` 跨域与独立浏览器配置均不可见；第 101 条淘汰最早记录（保留 100 条）、超 5000 UTF-16 码元截断、空消息与中文 IME 合成态 `Enter` 防误发；消息标注 `.im-local-badge[data-local-simulated="1"]`，触发公开写动作恒为 `0`。 |
| **A06.5** 浏览器重启、双标签并发、存储失败降级与编辑器隔离 | `A06.5` | **PASS** | Chrome+Edge 验证同配置同 origin 双标签并发向同一同事追加不同消息后，读合并写均确认保存，完全关闭并重启持久化浏览器上下文后两条记录均无损恢复且不重复预置；模拟 `localStorage` 不可用及 `QuotaExceededError` 时显示内存降级横幅（`.im-colleague-storage-banner[data-storage-mode="memory"]`）且聊天可在内存继续；真实评论草稿存在时切同事发送再返回，原生草稿与回复目标完全不受干扰（公开写动作 `0`）。 |
| **A06-UNIT** 模块契约与状态机单元测试 | P1-06 工程约束 | **PASS** | `npm.cmd run test:unit`：**57/57 PASS**（22 suites，0 fail，0 skipped，`667.27ms`），含新增 [p1-06-virtual-chat-store.test.mjs](../../tests/unit/p1-06-virtual-chat-store.test.mjs)（14 项）与 [p1-06-comments-manager.test.mjs](../../tests/unit/p1-06-comments-manager.test.mjs)（15 项）。 |
| **A06-REPRO-BUILD** 单文件构建与双目录可重复构建校验 | P1-01 延续契约 | **PASS** | `npm.cmd run verify:repro`：双洁净临时目录构建 SHA-256 均为 `1F0DCE687514F537F077047DB5B67FCECF96AFE2BF88DF728263D7744B4146C8`，与工作区 `dist/DingBili.user.js` 逐字节一致，`upstreamSnapshotVerified: true`。 |
| **A06-E2E-ALL** 全量 Playwright `addInitScript` 回归（Chrome + Edge） | `A01`–`A06` | **PASS** | `npm.cmd run test:e2e`：**56/56 PASS**（Chrome 28 + Edge 28，`3.3m`，0 `pageerror`），含新增 [p1-06-comments-virtual-chat.spec.mjs](../../tests/e2e/p1-06-comments-virtual-chat.spec.mjs)（10 项）与闭环后的 `T02`（`KF-10`）。 |
| **A06-REAL-TM-SYNTHETIC** 真实 Chrome + Tampermonkey 合成样本 | 真实脚本管理器 | **PASS** | 隔离 Chrome `158.0.8127.37` + 篡改猴 `5.5.1`（MV3，SHA-256 精确一致）执行 `npm.cmd run test:tm:chrome`：元信息解析、主/搜索匹配、iframe 隔离、不支持路由与停用/启用恢复均 **PASS**，`pageErrors: []`。 |
| **A06-REAL-TM-LIVE** 真实 Chrome + Tampermonkey 匿名只读 B 站 | 真实站点兼容 | **PASS** | 同次 `test:tm:chrome`：`wwwEnabled`（`shells: 1, msgCount: 8, title: "推荐流 - 钉钉"`）、`searchEnabled`（`searchViews: 1, title: "搜索 - 钉钉"`）、`wwwDisabledNative`（`shells: 0, hasNativeHeader: true`）均 **PASS**。 |
| **A06-FIREFOX** Firefox 浏览器验证 | `P1-08` 安装矩阵 | **NOT TESTED** | 本机无 Firefox，按依赖规划在 P1-08 统一验收。 |
| **A06-CI-LOCAL** 本地 CI 等价流水线 | `.github/workflows/ci.yml` | **PASS** | 本地执行 `npm.cmd test`（含 `build`、`test:unit` 57/57、`verify:repro`、`test:e2e` 56/56）、`git diff --exit-code dist/DingBili.user.js` 与 `git -C P0-audit/upstream status --porcelain`（空输出）全部退出码 `0`。 |
| **A06-CI-GITHUB** GitHub Actions 云端 CI | Public Repo Runner | **PASS** | PR [#6](https://github.com/meredithfyc1001/DingBili/pull/6)（`head_sha: a82110666f870df1abe14e633ead5f62504933a6`）：`push` Run `#29`（ID `46590775412`，Job `142447802297`，标准 `ubuntu-latest`）与 `pull_request` Run `#30`（ID `46591015378`，Job `142448564987`，标准 `ubuntu-latest`）均为 **`conclusion: success`**。 |

---

## 2. 本阶段核心架构与代码变更

1. **版本化模拟同事持久化存储（关闭 `KF-10`）**（[virtual-chat-store.js](../../src/core/virtual-chat-store.js)、[shell-controller.js](../../src/core/shell-controller.js)、[legacy-runtime.js](../../src/baseline/legacy-runtime.js)）：
   - `createVirtualChatStore` 按 `dingbili-vchat-v1:<siteId>:<chatId>` 在同 origin `localStorage` 中持久化自发消息（预置开场保持静态模板永不重复落库）；支持 `100` 条淘汰、`5000` UTF-16 码元截断、空消息与中文 IME 防误发、多标签读合并写与 `storage` 事件实时同步，以及 `localStorage` 不可用/配额满时的内存降级横幅。
2. **真实评论结构化标识、双层分页、竞态防护与三阶段委托（关闭 `KF-11` 与 `KF-08` 剩余部分）**（[comments-manager.js](../../src/sites/bilibili/comments-manager.js)、[comment-editor.js](../../src/sites/bilibili/comment-editor.js)、[adapter.js](../../src/sites/bilibili/adapter.js)、[legacy-runtime.js](../../src/baseline/legacy-runtime.js)、[styles.js](../../src/themes/shared/styles.js)）：
   - `createCommentsManager` 以 `videoId + rpid/WeakMap hostId` 标识根评与子回复，替换原 stub `expandAllComments()` 为独立主楼/子楼分页状态机；通过单调 `videoToken`/`sessionToken` 拦截跨视频与退壳陈旧回调；通过 `submitPublicComment` 分阶段诚实判定公开评论发布结果。
3. **测试脚手架卫生修复**（[verify-tampermonkey-chrome.mjs](../../scripts/verify-tampermonkey-chrome.mjs)）：
   - 在隔离配置合成检查前清理可能由前序 `test:p1-05:live` 残留的 `dingbili-prefs-v1` / `bilishu-im-view`（`viewMode: "native"`），确保 `test:tm:chrome` 可稳定复现。

---

## 3. 验证命令实录（本地）

- `npm.cmd run test:tm:chrome`（退出码 `0`）：
  - `"status": "PASS"`, `"candidateVersion": "0.1.0-p1.6"`, `"candidateSha256": "1F0DCE687514F537F077047DB5B67FCECF96AFE2BF88DF728263D7744B4146C8"`, `"chromeVersion": "158.0.8127.37"`, `"dashboardRow": "1 DingBili · B站钉钉皮肤 0.1.0-p1.6 909 KB 0 min"`, `syntheticChecks` 全部 **PASS**（`pageErrors: []`），`liveAnonymousChecks` **PASS**。
- `npm.cmd test`（退出码 `0`）：
  - `build`: `bytes=925536 lines=20302 sha256=1F0DCE687514F537F077047DB5B67FCECF96AFE2BF88DF728263D7744B4146C8`
  - `test:unit`: `tests 57, suites 22, pass 57, fail 0, skipped 0`（`667.2666ms`）
  - `verify:repro`: `status: "PASS", version: "0.1.0-p1.6", upstreamSnapshotVerified: true`
  - `test:e2e`: `56 passed (3.3m)`（Chrome `28/28` + Edge `28/28`）
- `git diff --exit-code dist/DingBili.user.js`：退出码 `0`。
- `git -C P0-audit/upstream status --porcelain`：空输出（只读快照保持不变）。
