# P1-08 人工发布评审包（Release Review）

**候选版本**：`v0.1.0-p1.8`（构建标识 `0.1.0-p1.8`）  
**评审结论建议**：**READY FOR HUMAN RELEASE DECISION**（未自动发布 Tag / GitHub Release / GreasyFork；Edge 真实管理器需手动确认环境策略，Firefox 与实站已登录写评论标记为 `NOT TESTED`）

---

## 1. 单文件交付产物与可复现构建校验

| 字段 | 实测值 |
|---|---|
| 唯一交付文件 | [dist/DingBili.user.js](../../dist/DingBili.user.js)（`dist/` 目录仅此 1 文件） |
| 文件体积 / 行数 | `952,142` 字节 / `20,914` 物理行 |
| 工作区 `SHA-256` | `F362CCB82CE20709F5B63A94949303FD10D529500B3DA2863F8497AA67D9BFDA` |
| `verify:repro` 双洁净目录 `SHA-256` | `buildA === buildB === workspace === F362CCB82CE20709F5B63A94949303FD10D529500B3DA2863F8497AA67D9BFDA` |
| 上游只读快照完整性 | `F4564526588ED6455ACFD2578357A5D2BADC388E3E7CF0FA97D43FED5613837E`（`upstreamSnapshotVerified: true`，`P0-audit/upstream/` 零改动） |

---

## 2. 许可协议、上游归因与权限范围静态审计

由 [auditReleaseBundle](../../scripts/lib/p1-08-metrics.mjs)（`17/17 PASS`）与 [provenance-and-header.test.mjs](../../tests/unit/provenance-and-header.test.mjs) 共同验证：

- **许可证与上游署名**：完整保留 `MIT` 协议正文、祖先项目 `czm15053/linuxdo-idea-ui`（提交 `88653fc24432f6dfc61b26d488afc74f05eb230c`）与直接上游 `Jack-Cherish/BiliShu` `0.6.1`（提交 `da8b9722a778c94440e826a02559c8da3692b546`）的著作权与出处注释，并与 [PROVENANCE.json](../../baseline/PROVENANCE.json) 一致。
- **元数据与最小权限原则**：
  - `@name`: `DingBili · B站钉钉皮肤`
  - `@version`: `0.1.0-p1.8`
  - `@match`: `https://www.bilibili.com/*`、`https://search.bilibili.com/*`
  - `@grant`: `none`
  - `@run-at`: `document-start`
  - `@noframes`: 开启（且运行时具有 `window.top !== window.self` 顶层保护）
  - 禁用外部加载指令（`@require` / `@resource` / `@connect` / `@eval`）：全部不存在。
- **静态安全检查**：打包体正文零 `fetch(`、`XMLHttpRequest`、`GM_xmlhttpRequest`、`navigator.sendBeacon`、`eval(`、`new Function(` 调用；零本地用户路径或 B 站 Cookie/凭据字符串泄漏；静态资源仅含上游已审计 18 个内联 PNG，上游 3 个未用 GIF 未打包且未入库。

---

## 3. 浏览器与脚本管理器兼容矩阵

| 环境组合 | 实际注入方式 | 状态 | 实测细项 |
|---|---|---|---|
| **Windows Chrome `158.0.8127.37` + Tampermonkey `5.5.1`（MV3, `userScripts=true`）** | 真实 Tampermonkey 注入（无 `addInitScript`） | **PASS** | `0.1.0-p1.7 -> 0.1.0-p1.8` 对话框覆盖升级（「更新」）仅保留 1 条记录；新档默认 `dingtalk`；旧键 `bilishu-im-*` 只读不覆盖回退与新键共存；`F1–F4`（含关闭重开进程）与 `test:tm:chrome` 匿名只读 `www`/`search` + 停用/恢复均 PASS；`verify:p1-08:matrix` 严格门禁选择器在首页命中常驻被动登录弹窗 `.login-panel-popover` 记 `BLOCKED`（两项如实并列呈现）。 |
| **Windows Edge `158.0.4370.45` + Tampermonkey `5.5.1`（MV3 侧载扩展目录）** | 真实 Edge 扩展加载 | **BLOCKED** | 扩展加载成功但默认未开启“允许用户脚本”（`hasUserScriptsApi: false`），如实记为 **BLOCKED**。 |
| **Windows Edge `158.0.4370.45`（Playwright 注入层）** | `addInitScript`（非脚本管理器） | **PASS** | 新档默认 `dingtalk`、旧键迁移 `wecom + dark`、`F1`、`F3`、持久化上下文重启 `F4` 及全量 `36/36` E2E 用例全部 PASS（`F2` 管理器切换在无扩展 UI 下记 `NOT TESTED`）。 |
| **Firefox + Tampermonkey / Violentmonkey** | — | **NOT TESTED** | 本机未安装 Firefox，需人工或独立测试机补充验收。 |

---

## 4. 同机三方性能对比（Chrome 无头同机基准）

| 指标 | Native（无脚本） | BiliShu `0.6.1`（上游基线） | DingBili `0.1.0-p1.8`（候选版本） |
|---|---:|---:|---:|
| 300 卡样本挂载耗时（`perf300MountMs`） | `92 ms` | `348 ms` | **`283 ms`**（较上游 `-18.7%`） |
| 300 卡无关 `span` 变更：全卡 `querySelectorAll` / 标题重读 | `0 / 0` | `1 / 300` | **`0 / 0`**（100% 消除重复扫描） |
| 300 卡静置 JS Heap | `1.66 MB` (`1,737,970 B`) | `6.09 MB` (`6,388,326 B`) | `6.89 MB` (`7,225,531 B`) |
| 100 卡 + 100 根评论×10 子评：Feed 挂载 | `86 ms` | `227 ms` | **`187 ms`**（较上游 `-17.6%`） |
| 100 卡 + 100 根评论×10 子评：详情打开 | `716 ms` | `813 ms` | `816 ms`（渲染 `100` 根评论，`playerBorrowed: true`） |
| 重负载页面 JS Heap / LongTask（数量 · 峰值） | `1.92 MB` · `0` / `0 ms` | `7.32 MB` · `2` / `112 ms` | `10.45 MB` · `2` / `128 ms` |

---

## 5. 30 分钟真实 Chrome + Tampermonkey 单文档耐力压测与恢复结果

- **总体指标**（[verify-p1-08-stress.mjs](../../scripts/verify-p1-08-stress.mjs)）：实际持续 **`1,801,660 ms`（`30m01.66s`）**；有效会话切换 **`378`** 次（要求 `>= 100`，`raw=567`，严格过滤 189 次同源标题摘要未变事件）；完整视频详情闭环 **`189`** 次（要求 `>= 50`，`rejected=0`）；混合动作：`search` **47/47**、`pagination` **63/63**、`local-chat` **63/63**、`comment-thread` **94/94**、`mid-f1-recover` **13/13**；页面重载 **`0`** 次（`__p108DocToken` 全程不变）；控制台 `pageerror` **`0`** 条。
- **关键采样时间线**（来自 `test-results/p1-08/stress-evidence.json` 27 条采样）：

| 采样点 | 耗时 (`ms`) | 有效切换 | 完整详情闭环 | `.im-chat-panel` | 播放中媒体 | JS Heap (`MB`) | `listeners` | `observers` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `baseline-f1`（初始 F1 退出后） | `9,650` | `0` | `0` | `0` | `0` | `33.30` | `0` | `0` |
| `start`（`t=0` 重新挂载后） | `5` | `0` | `0` | `1` | `0` | `10.45` | `7` | `3` |
| `detail #10` | `54,826` | `20` | `10` | `1` | `0` | `30.61` | `7` | `106` |
| `interval 5m` | `300,184` | `88` | `44` | `1` | `0` | `35.16` | `7` | `106` |
| `detail #50` | `345,403` | `100` | `50` | `1` | `0` | `22.84` | `7` | `106` |
| `interval 10m` | `603,964` | `150` | `75` | `1` | `0` | `32.22` | `7` | `107` |
| `detail #100` | `862,874` | `200` | `100` | `1` | `0` | `38.02` | `7` | `106` |
| `interval 15m` | `906,658` | `208` | `104` | `1` | `0` | `40.30` | `7` | `106` |
| `interval 20m` | `1,204,739` | `264` | `132` | `1` | `0` | `26.89` | `7` | `107` |
| `interval 25m` | `1,501,981` | `322` | `161` | `1` | `0` | `34.01` | `7` | `106` |
| `interval 30m` | `1,800,850` | `378` | `189` | `1` | `0` | `15.67` | `7` | `107` |
| **`final-f1`（末次 F1 退出后）** | **`1,801,660`** | **`378`** | **`189`** | **`0`** | **`0`** | **`19.15`** | **`0`** | **`0`** |

- **F1 退出前后泄漏差值（`final-f1 - baseline-f1`）**：`listeners = 0`、`observers = 0`、`timeouts = 0`、`intervals = 0`、`rafs = 0`。
- **F1–F4 四路独立恢复**：`f1FinalExit: PASS`、`f2ManagerDisableRestore: PASS`、`f3UnsupportedRouteRecovery: PASS`、`f4FullBrowserRestart: PASS`。

---

## 6. 残余风险、未测边界与人工发布检查清单

1. **未自动化覆盖或环境阻塞项（需人工知情评审）**：
   - Edge 扩展侧载需用户主动开启“允许用户脚本”（`edge://extensions/`）方可由 Tampermonkey 注入；当前隔离自动环境记 `BLOCKED`。
   - Firefox（Tampermonkey / Violentmonkey）因本机未安装而为 `NOT TESTED`。
   - B 站真实已登录账号态下发表公开评论与真实账户菜单导航未执行写测试（`NOT TESTED`，严禁脚本自动化代发/登录绕过）。
   - 官方指定钉钉桌面客户端参考版本号的逐屏视觉对比签收尚未收到人工参考图（`NOT TESTED`）。
2. **人工发布执行前核对项**：
   - [ ] 确认 `P1-07`（`feat/p1-07-dingtalk-desktop-narrow`）与 `P1-08`（`feat/p1-08-install-perf-release`）合并至 `main` 后 GitHub Actions `CI / build-and-verify` 绿灯。
   - [ ] 确认发布说明中保留 `MIT` 许可与 `czm15053/linuxdo-idea-ui`、`Jack-Cherish/BiliShu` 上游致谢。
   - [ ] 若面向 Edge / Firefox 分发，应在独立具备权限/环境机器上补齐真实管理器人工冒烟后再正式对外公告。
   - [ ] 由人类确认后手动打 Tag / 发布 GitHub Release 并附单文件 [dist/DingBili.user.js](../../dist/DingBili.user.js) 与 `SHA-256: F362CCB82CE20709F5B63A94949303FD10D529500B3DA2863F8497AA67D9BFDA`。
