# P1-04 验收报告：修复推荐、分区、导航与搜索

**验收日期**：2026-11-30（上海时间）  
**分支**：`feat/p1-04-feed-channels-search`（基于 `main` 提交 `f9a31de`）  
**交付版本**：`0.1.0-p1.4`  
**构建产物**：`dist/DingBili.user.js`（`716,331` 字节 / `15,047` 行）  
**构建产物 SHA-256**：`CF8440A2D331194E96797BD10873E509B5C765CBCE165CFAE1C155928FE1A8E2`

---

## 1. 验收项总览（P1-04）

| 验收项 | 关联基线 / 判据 | 状态 | 核心证据摘要 |
|---|---|---|---|
| **A04.1** 推荐流同步、目标识别、安全回退与防串扰 | `KF-05` / `KF-06` | **PASS** | `src/sites/bilibili/urls.js` 与 `feed-sync.js` 区分 `contentId` 与完整 `targetUrl`（`?p=`、`?t=`、`#hash`）、番剧 `ep` 识别、拒绝 `javascript:` / 非法协议或跨站链接；去重、改题、晚到作者/统计更新、主动“换一换”单次批刷新、虚拟滚动 `data-card-state="recycled"` 回收与重挂复原、`VIDEO_ORIGIN_KEY` 回退全部通过单元测试及 Chrome+Edge E2E。 |
| **A04.2** 21 分区统一安全 URL、中文输入法防误触、单飞分页排序与超时重试 | `KF-04` | **PASS** | 全部 21 个分区（含 `music -> https://www.bilibili.com/c/music/`）在侧栏 `.im-list-body` 与搜索“群组”标签统一经 `resolveChannelUrl` 解析，契合精确 scheme/hostname/pathname/query；特殊字符无损编码；`.im-list-search-input` 与 `.im-search-query` 均拦截中文输入法 `compositionstart` 期间回车；排序/翻页单飞门控；超时展示错误并支持 `[data-search-retry]` 恢复，不误标旧结果为新鲜。 |
| **A04.3** 推荐流增量 DOM 扫描性能与零全量重扫 | `KF-07` | **PASS** | Chrome 与 Edge 在 30 与 300 张卡片样本下均验证：插入无关 `<span>` 触发 `cardQueryCount: 0`、`titleQueryCount: 0`、`extractedDelta: 0`；插入 `+1` 卡片及单卡改题仅提取 `1` 次、全卡查询始终为 `0`。 |
| **A04.4** 跨域外观传递、默认钉钉与搜索页 `F1`–`F4` 恢复 | `KF-03` / `F1`–`F4` | **PASS** | 未显式设置的 `www` 与 `search` 默认 `dingtalk`；从 `www` 首次发起搜索经 `#dingbili_skin=` 白名单传递 `dingtalk`/`feishu`/`wecom` 并在目标端清除该 hash；显式目标 `feishu` 或 `native` 覆盖来源；忽略伪造 `#dingbili_skin=native`；搜索工具栏 `.im-search-toolbar [data-search-native]` 支持就地切回原版；首绘、`F1`、`F2`、`F3`、`F4` 全通过 Chrome+Edge。 |
| **A04-UNIT** 模块契约与状态机单元测试 | P1-04 工程约束 | **PASS** | `npm.cmd run test:unit`：**24/24 PASS**（9 suites，0 fail，0 skipped，218.59ms），覆盖 P1-01–P1-04 全部单测。 |
| **A04-REPRO-BUILD** 单文件构建与双目录可重复构建校验 | P1-01 延续契约 | **PASS** | `npm.cmd run verify:repro`：双洁净临时目录构建 SHA-256 一致且与工作区 `dist/DingBili.user.js`（`CF8440A2D331194E96797BD10873E509B5C765CBCE165CFAE1C155928FE1A8E2`）逐字节匹配，`upstreamSnapshotVerified: true`。 |
| **A04-P101-P103-REGRESSION** 前序基线、路由恢复与适配器回归 | `A01`–`A03` | **PASS** | Playwright `addInitScript` **38/38 PASS**（Chrome 19 + Edge 19，`1.4m`，0 `pageerror`），含 `A01.1` 上游只读对等、`P1-02 F1–F4`、`P1-03` 三主题同文档切换、`MemoryFakeSiteAdapter` 与 `A03.2` 偏好存储。 |
| **A04-REAL-TM-SYNTHETIC** 真实 Chrome + Tampermonkey 合成样本 | 真实脚本管理器 | **PASS** | 隔离 Chrome `158.0.8127.37` + 篡改猴 `5.5.1`（MV3，SHA-256 精确一致）执行 `npm.cmd run test:tm:chrome`：`metadataParsedInInstallDialog: PASS`、`mainSiteMatch` (`shells: 1, msgCount: 1`)、`searchSubdomainMatch` (`searchViews: 1`)、`iframeNoframes` (`topShells: 1, childShells: 0`)、`unsupportedRouteNative`、`disabledRestoresNative`、`reenabledRemountsSingleShell` 全部 **PASS**，`pageErrors: []`。 |
| **A04-REAL-TM-LIVE** 真实 Chrome + Tampermonkey 匿名只读 B 站 | 真实站点兼容 | **PASS** | 同次 `test:tm:chrome`：`wwwEnabled`（`shells: 1`, `msgCount: 8`, `title: "推荐流 - 钉钉"`）、`searchEnabled`（`searchViews: 1`, `title: "搜索 - 钉钉"`）、`wwwDisabledNative`（`shells: 0`, `hasNativeHeader: true`）均 **PASS**。（注：B 站匿名第三方网络请求自发报错 `Failed to fetch` 共 6 条已独立记录，未计入合成页零报错结果。） |
| **A04-FIREFOX** Firefox 浏览器验证 | `P1-08` 安装矩阵 | **NOT TESTED** | 本机无 Firefox，按依赖规划在 P1-08 统一验收。 |
| **A04-CI-LOCAL** 本地 CI 等价流水线 | `.github/workflows/ci.yml` | **PASS** | 基于提交 `e2b6b4f`（代码冻结面）执行 `npm.cmd run build`、`git diff --exit-code dist/DingBili.user.js`、`npm.cmd run test:unit`（24/24 PASS）与 `npm.cmd run verify:repro`（PASS）全部退出码 `0`。 |
| **A04-CI-GITHUB** GitHub Actions 云端 CI | Public Repo Runner | **PASS** | PR [#4](https://github.com/meredithfyc1001/DingBili/pull/4)（`head_sha: e2b6b4f1dd0adc44ad8e9fe52f02d4a30d789569`）：`push` Run `#19`（ID `46352158090`，Job `141627915557`，标准 `ubuntu-latest`）与 `pull_request` Run `#20`（ID `46352664224`，Job `141629497131`，标准 `ubuntu-latest`）均为 **`conclusion: success`**。 |

---

## 2. 本阶段闭合问题（`KF-03`–`KF-07`）与主要变更

已在 `baseline/BASELINE_BEHAVIOR.md` 将 `KF-03`、`KF-04`、`KF-05`、`KF-06`、`KF-07` 状态更新为在 P1-04 闭合（`KF-08`–`KF-12` 保留待 P1-05–P1-07 处理）：

1. **统一 URL 解析与安全校验**（[urls.js](../../src/sites/bilibili/urls.js)、[parsers.js](../../src/sites/bilibili/parsers.js)、[adapter.js](../../src/sites/bilibili/adapter.js)）：
   - 新增 `resolveChannelUrl`、`parseVideoTarget`、`parseSeasonTarget`、`isSamePlaybackTarget`、`buildSearchUrl`、`resolveSafeBilibiliUrl`。
   - 统一 21 个分区链接生成；区分 `contentId`（`BV`/`av`/`ep`）与带 `?p=`/`?t=`/`#hash` 的完整 `targetUrl`；保持 `TITLE_SEL = 'h3 a[href], a.title[href], .info a[href]'` 原样用于 `T07`/`A04.3` 探针，仅在其首个链接非视频地址时提供回退解析。
2. **推荐流增量同步与生命周期兼容**（[feed-sync.js](../../src/sites/bilibili/feed-sync.js)、[legacy-runtime.js](../../src/baseline/legacy-runtime.js)）：
   - 通过 `createFeedSyncEngine`、`SHELL_IGNORE_SELECTOR` 与 `computeFeedFieldSig` 精确分类增/删/改 DOM 变更，无关节点零扫卡。
   - 区分主动“换一换”批刷新、虚拟滚动回收（`data-card-state="recycled"`）及直接移卡，支持重复 ID 去重、改题与晚到元数据更新，并借助 `VIDEO_ORIGIN_KEY = 'dingbili-video-origin-v1'` 与安全 `document.referrer` 记录来源页返回入口。
3. **搜索状态机、输入法防护与就地切回原版**（[search-state.js](../../src/sites/bilibili/search-state.js)、[legacy-runtime.js](../../src/baseline/legacy-runtime.js)、[styles.js](../../src/themes/shared/styles.js)）：
   - `DEFAULT_SEARCH_TIMEOUT_MS = 6000`、`createSearchActionState` 提供单飞排序/翻页门控、超时报错视图与 `[data-search-retry]` 重试；`.im-list-search-input` 与 `.im-search-query` 拦截中文输入法组合期回车；`.im-search-toolbar` 新增 `.im-search-native-btn[data-search-native]` 原版切回按钮。
4. **跨域首次搜索外观传递**（[preferences.js](../../src/core/preferences.js)、[main.js](../../src/userscript/main.js)）：
   - 定义 `SOURCE_SKIN_HASH_KEY = 'dingbili_skin'`、`parseSourceSkinFromHash`、`stripSourceSkinFromHash`、`persistInheritedSkin`；五层优先级为 `显式 v1 > 有效旧版偏好 > 有效 sourceSkin（仅允许 dingtalk/feishu/wecom） > 已持久化的非显式 inherited v1 > 默认 dingtalk`，切勿写入 `viewMode`。

---

## 3. 代码自审发现与已修复缺陷

1. **并发增删/改卡期间 `processedIds` 污染**：自审与测试发现 `flushIncremental()` 中同名重复卡片（`addedCandidates`）若先于存活卡片的 `mutatedCandidates` 处理，会提前将 `id` 写入 `processedIds` 导致紧随其后的改题/晚到作者更新被跳过；已调整为先处理 `mutatedCandidates`，且仅在卡片实际被接收后记录 `processedIds`。
2. **短信息流自动补卡误触发虚拟滚动回收模式**：`loadMoreFeed()` 被动短列表自动触发曾写入同一滚动时间戳，导致 `isVirtualScrollContext()` 误判直接删卡场景；已拆分为显式滚动触发标记 `userScrollLoadMoreAt`。
3. **搜索结果页有结果时缺少顶部“原版”切回按钮**：非空搜索结果态仅在空态/超时视图提供 `[data-search-native]`，而背景面板此时 `inert=true` 不可点击；已在 `.im-search-toolbar` 补充 `.im-search-native-btn[data-search-native]` 并补充样式（且满足零站内词汇边界单测）。
4. **测试夹具规格与状态口径校准**：将测试中误写为 11 位字符的 BV 号 `BV8new8888888` 修正为合法 10 位 `BV8new123456`，并对冷启动 `native` 模式的 `LifecycleCoordinator.activeSessionStats` 按实际契约 `{ disposed: true, listeners: 0, observers: 0, timeouts: 0, intervals: 0, rafs: 0, nodes: 0 }` 断言。
5. **只读基线与边界核验**：`git -C P0-audit/upstream status --porcelain` 输出为空；`dist/DingBili.user.js` 头部元数据（`@match`、`@grant none`、`@run-at document-start`、`@noframes`、MIT 许可证与原作者归属）完整保留。

---

## 4. 验证命令实录（本地）

- `npm.cmd test`（退出码 `0`）：
  - `build`: `bytes=716331 lines=15047 sha256=CF8440A2D331194E96797BD10873E509B5C765CBCE165CFAE1C155928FE1A8E2`
  - `test:unit`: `tests 24, suites 9, pass 24, fail 0, skipped 0`
  - `verify:repro`: `status: "PASS", version: "0.1.0-p1.4", upstreamSnapshotVerified: true`
  - `test:e2e`: `38 passed (1.4m)`（Chrome `19/19` + Edge `19/19`）
- `npm.cmd run test:tm:chrome`（退出码 `0`）：
  - `"status": "PASS"`, `"candidateVersion": "0.1.0-p1.4"`, `"candidateSha256": "CF8440A2D331194E96797BD10873E509B5C765CBCE165CFAE1C155928FE1A8E2"`, `"chromeVersion": "158.0.8127.37"`, `"dashboardRow": "1 DingBili · B站钉钉皮肤 0.1.0-p1.4 701 KB 0 min"`, `syntheticChecks` 全部 **PASS**（`pageErrors: []`），`liveAnonymousChecks` **PASS**。
- `git -C P0-audit/upstream status --porcelain`：空输出（只读目录未改动）。
