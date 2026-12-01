# P1-08 验收报告：安装、兼容、性能与发布评审

**验收日期**：2026-12-01（上海时间）  
**分支**：`feat/p1-08-install-perf-release`（基于 `feat/p1-07-dingtalk-desktop-narrow` 提交 `9bc3b57`）  
**候选发布版本**：`0.1.0-p1.8`  
**构建产物**：[dist/DingBili.user.js](../../dist/DingBili.user.js)（`952,142` 字节 / `20,914` 行）  
**构建产物 SHA-256**：`F362CCB82CE20709F5B63A94949303FD10D529500B3DA2863F8497AA67D9BFDA`

---

## 1. 验收项总览（P1-08 / `A08`）

| 验收项 | 关联判据 | 状态 | 实测结果与核心证据 |
|---|---|---|---|
| **A08.1-CHROME-TM** Chrome + 篡改猴真实安装/覆盖升级/新档/旧键迁移/`F1–F4` | `A08.1` / `F1–F4` | **PASS** | `npm.cmd run verify:p1-08:matrix`（Chrome `158.0.8127.37` + Tampermonkey `5.5.1` MV3，`userScripts=true`）：`0.1.0-p1.7 -> 0.1.0-p1.8` 触发真实安装对话（点击「更新」）且 Dashboard 保持唯一条目无重复；清零新档默认 `dingtalk`（`colorTheme: "auto"`, `darkEffective: false`），首页/搜索/视频借还/模拟同事全链路 PASS；旧版 `bilishu-im-skin="feishu"` + `bilishu-im-color-theme="dark"` 只读回退生效且不覆盖旧键，随后切 `wecom` 持久化至 `dingbili-prefs-v1`；`F1`、`F2`、`F3` 与真实进程重启 `F4` 均 PASS，`pageErrors: []`。 |
| **A08.1-LIVE-ANON** 真实 Chrome + TM 匿名只读 B 站实站校验 | `A08.1` | **PASS / 含门禁说明** | `npm.cmd run test:tm:chrome` 在重建后的 `0.1.0-p1.8` 上实时访问匿名 `https://www.bilibili.com/`（`shells=1, msgCount=8, title="推荐流 - 钉钉"`）、`https://search.bilibili.com/all?keyword=%E9%9F%B3%E4%B9%90`（`searchViews=1, title="搜索 - 钉钉"`）与 Dashboard 停用/恢复均 **PASS**；`verify:p1-08:matrix` 中更严格的门禁选择器命中了首页常驻被动登录弹窗节点 `.login-panel-popover` 而按保守策略记 `BLOCKED`，未作任何绕过或账号写操作。 |
| **A08.1-EDGE-TM** Edge + Tampermonkey `5.5.1` 真实扩展加载 | `A08.1` | **BLOCKED** | 在 Edge `158.0.4370.45` 上通过 `--load-extension` 加载扩展目录，检测到「篡改猴 `5.5.1`（MV3）」，但隔离环境 Edge 未手动开启“允许用户脚本”（`chrome.userScripts` API 禁用，`hasUserScriptsApi: false`），如实记为 **BLOCKED**（不以 `addInitScript` 冒充扩展管理器）。 |
| **A08.1-EDGE-PLAYWRIGHT** Edge Playwright `addInitScript` + `F1/F3/F4` 独立兼容行 | `A08.1` | **PASS** | Edge `158.0.4370.45` 独立行：`freshSkin="dingtalk"`、旧键 `wecom + dark` 只读迁移、`F1`、`F3` 与 Edge 持久化上下文重启 `F4` 均 **PASS**，`pageErrors: []`；全量 `test:e2e` Edge `36/36` **PASS**（该行无扩展 UI，Dashboard `F2` 开关标 `NOT TESTED`）。 |
| **A08.1-FIREFOX** Firefox 浏览器与脚本管理器兼容 | `A08.1` | **NOT TESTED** | 本机 Windows 环境未安装 Firefox，按约束如实记录 `NOT TESTED`（待人工/后续具备 Firefox 环境补充）。 |
| **A08.2-ENDURANCE-30M** 真实 Chrome + TM >= 30 分钟连续单文档耐力压测 | `A08.2` | **PASS** | `npm.cmd run verify:p1-08:stress`（`test-results/p1-08/stress-evidence.json`）：单文档无刷新持续运行 `1,801,660 ms`（`30m01.66s >= 30m`），`__p108DocToken` 全程一致（`reloads=0`），`pageErrorCount=0`；严格账本计数 `validSwitches=378`（>=100）、`validDetailCycles=189`（>=50，完整「打开 -> 借用播放 -> 评论校验 -> 同文档关闭 -> 归还且暂停」，`rejectedDetailCount=0`）；混合动作 `search 47/47`、`pagination 63/63`、`local-chat 63/63`、`comment-thread 94/94`、`mid-f1-recover 13/13` 全部成功；压测中 `listeners=7`、`observers=106..107`（修复前为 `1206`），末次 `F1` 退出后 `leakDeltas` 全部归 `0`（堆内存 `19.15 MB < 33.30 MB` 初始 F1 基线），随后独立 `F2`/`F3`/`F4` 全部 **PASS**。 |
| **A08.2-3WAY-PERF** 同机 3 方性能基线对比（Native vs BiliShu `0.6.1` vs DingBili `0.1.0-p1.8`） | `A08.2` | **PASS** | 300 卡 `T07` 负载：DingBili 挂载 `283 ms`（上游 BiliShu `348 ms`），无关 `span` 变更全卡扫描 `0 / 0`（上游 BiliShu `1 / 300`）；100 卡 + 100 根评论×10 子评重负载：DingBili Feed 挂载 `187 ms`（上游 `227 ms`）、详情首开 `816 ms`（上游 `813 ms`）、渲染根评论均 `100` 条且正确借用播放器。 |
| **A08.3-BUNDLE-AUDIT** 单文件构建、可复现性、开源协议与静态安全审计 | `A08.3` | **PASS** | `auditReleaseBundle` **17/17 PASS**、`npm.cmd run test:unit` **67/67 PASS**、`npm.cmd run verify:repro` **PASS**、`npm.cmd run test:e2e` **72/72 PASS**、上游快照 `git -C P0-audit/upstream status --porcelain` 为空。 |

---

## 2. 压测发现并最小化修复的两个真实缺陷

1. **`MutationObserver` 跨视频切页累积问题（修复前后：`1206` → `106..107`，`final-f1=0`）**
   - **现象**：1 分钟冒烟压测第 4 次视频详情循环后，`activeSessionStats.observers` 飙升至 `1206`（若运行 50 轮将产生约 `60,000+` 观察器）。
   - **根因**：[legacy-runtime.js](../../src/baseline/legacy-runtime.js) 中 `installSearchCapture` 会对 `<bili-comments>` 下每个叶子自定义元素（含 `1,000` 个 `bili-comment-reply-renderer`）绑定 `MutationObserver` 并在离开视频时长期滞留于 `observers[]` 与 `SessionScope`，同时 `clearPending`/`waitForSearchChange` 断开 `contentObserver` 时未从 `SessionScope` 注销。
   - **最小修复**：在 [ownership.js](../../src/core/ownership.js) 为 `createSessionScope` 补充 `removeObserver(observer)`；在 [legacy-runtime.js](../../src/baseline/legacy-runtime.js) 中将 Shadow DOM 观察限制为评论容器与编辑框白名单（`bili-comments`、`bili-comments-header-renderer`、`bili-comment-thread-renderer`、`bili-comment-replies-renderer`、`bili-comment-box`），在宿主销毁或切换时断开并调用 `removeObserver` 清理，并在 `clearPending`/`waitForSearchChange` 同步注销 `contentObserver`。
2. **封面图加载失败/中止时 `.im-video` 高度塌缩导致不可点击问题**
   - **根因**：[styles.js](../../src/themes/shared/styles.js) 中 `html.im-theme .im-video` 缺少 `min-height`，离线或封面图请求被中止时节点塌缩为 `0px`，造成 `.im-thread-pin .im-video` 不可见超时；压测夹具中 `og:image` 也使用了外部站点 URL。
   - **最小修复**：为 `html.im-theme .im-video` 补充 `min-height: 180px;`，并将 [p1-08-metrics.mjs](../../scripts/lib/p1-08-metrics.mjs) 压测夹具 `og:image` 改为内联 `data:image/svg+xml` 安全封面。

---

## 3. 本阶段验证命令汇总

1. `npm.cmd run build`（`exit 0`）：`dist/DingBili.user.js`（`bytes=952142`，`lines=20914`，`SHA-256=F362CCB82CE20709F5B63A94949303FD10D529500B3DA2863F8497AA67D9BFDA`）。
2. `npm.cmd run test:unit`（`exit 0`）：**67/67 PASS**（24 suites，0 fail，0 skipped），含 [p1-08-release-audit.test.mjs](../../tests/unit/p1-08-release-audit.test.mjs)（5 项）。
3. `npm.cmd run verify:repro`（`exit 0`）：`status="PASS"`, `version="0.1.0-p1.8"`, `buildASha256 === buildBSha256 === workspaceSha256`, `upstreamSnapshotVerified: true`。
4. `npm.cmd run test:e2e`（`exit 0`）：**72/72 PASS**（Chrome `36/36` + Edge `36/36`，`3.7m`，0 `pageerror`），含 [p1-08-install-compat-perf.spec.mjs](../../tests/e2e/p1-08-install-compat-perf.spec.mjs)（6 项）。
5. `npm.cmd run verify:p1-08:matrix`（`exit 0`）：Chrome+TM `PASS`，Edge+TM `BLOCKED`（`hasUserScriptsApi: false`），Edge `addInitScript` `PASS`，Firefox `NOT TESTED`。
6. `node scripts/verify-p1-08-stress.mjs --duration-minutes=1 --min-switches=12 --min-detail-cycles=6 --out=test-results/p1-08/stress-smoke.json`（`exit 0`）：**PASS**（`63,986 ms`, `26` switches, `13` detail cycles, 全部混合动作 `100%` PASS）。
7. `npm.cmd run verify:p1-08:stress`（`exit 0`）：**PASS**（`1,801,660 ms` / `30m01.66s`, `378` switches, `189` detail cycles, `0` reloads, `0` pageerrors, `leakDeltas` 全 `0`, `F1–F4` 全部 **PASS**）。
8. `npm.cmd run test:tm:chrome`（`exit 0`）：**PASS**（真实 Chrome `158.0.8127.37` + Tampermonkey `5.5.1` 全量合成与匿名只读 B 站实站校验均 **PASS**）。
9. 详细发布评审资料见 [P1-08 发布评审报告](./P1-08_RELEASE_REVIEW.md)。
