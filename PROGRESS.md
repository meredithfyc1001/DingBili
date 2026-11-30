# DingBili 项目进度

更新日期：2026-11-30（上海时间）

| 阶段 | 状态 | 记录 |
|---|---|---|
| P0 源码审计 | 已完成 | BiliShu 0.6.1 只读快照、八份审计报告和运行基线完整保留。[P0 总结](P0-audit/reports/AUDIT_REPORT.md) |
| 人工架构评审 & P1 规划 | 已批准 | 保留 P1-01 至 P1-08 八项任务及 F1–F4 恢复判据。[开发计划](P1_PLAN.md) · [验收用例](P1_ACCEPTANCE.md) · [依赖标准](P1_DEPENDENCIES.md) |
| 项目交接与环境检查 | 已完成 | 完成本地 Git 初始化并关联远程 `meredithfyc1001/DingBili`；核验 Node 24.22.1、npm 11.19.1、Chrome 158、Edge 158 及上游只读快照无变更；登记缺失工具（本机无 `gh` CLI 与 Firefox）。 |
| **P1-01 冻结行为基线与单文件构建** | **已完成（PR #1 已合入 `main`）** | PR [#1](https://github.com/meredithfyc1001/DingBili/pull/1)（提交 `b3cca94` → `main` 合并提交 `e756318`）；候选产物 `dist/DingBili.user.js`（`v0.1.0-p1.1`，`598,782` 字节，SHA-256 `0C3F0ACC6E680B6DB10ADBF8BE8357DF2703F85B11904A986C0E763EBC1558A6`）。单元测试 8/8 PASS；双洁净目录可复现构建与本地 CI 等价检查 PASS；Playwright `addInitScript` Chrome+Edge 18/18 PASS；真实 Windows Chrome 158 + Tampermonkey `5.5.1`（合成样本 + 匿名只读真实 B 站）PASS；仓库转为 Public 后 GitHub Actions `CI / build-and-verify` Run `#6`/`#10` 全部 **PASS**，Firefox 留待 P1-08（`NOT TESTED`）。[验收报告](docs/reports/P1-01_ACCEPTANCE_REPORT.md) · [行为基线](baseline/BASELINE_BEHAVIOR.md) · [PR 说明](docs/pr/P1-01_PR.md) |
| **P1-02 路由、生命周期与切回原版** | **已完成（PR #2 已合入 `main`）** | PR [#2](https://github.com/meredithfyc1001/DingBili/pull/2)（改基至 `main` 并通过合并，合并提交 `7b80ab6`，`main` 云端 CI Run `#13` `45973924158` **PASS**）；产物 `dist/DingBili.user.js`（`v0.1.0-p1.2`，`627,828` 字节 / `12,513` 行，SHA-256 `CB74868A33F85178CE8FDF43457A0D0D2AC9E87D83C93A349A790E0B60FF263C`）。新增 `src/core/{history,ownership,lifecycle}.js`，关闭 `KF-01`/`KF-02` 并实现无重载原生切换；单元测试 14/14、双洁净可复现构建、Chrome+Edge E2E 24/24 与真实 Chrome 158 + Tampermonkey `5.5.1`（合成 + 匿名只读真实 B 站）均 PASS；Firefox 留待 P1-08（`NOT TESTED`）。[验收报告](docs/reports/P1-02_ACCEPTANCE_REPORT.md) · [PR 说明](docs/pr/P1-02_PR.md) |
| **P1-03 抽取 Site Adapter 与 Theme Adapter** | **验收全绿（PR [#3](https://github.com/meredithfyc1001/DingBili/pull/3) 准备合入 `main`）** | 依赖 P1-01、P1-02 已满足；提交 `44aaf60`，PR [#3](https://github.com/meredithfyc1001/DingBili/pull/3) 云端 CI Run `#14`（`46348384200`）/ Run `#15`（`46348663105`）全部 **PASS**；候选产物 `dist/DingBili.user.js`（`v0.1.0-p1.3`，`677,927` 字节 / `14,102` 行，SHA-256 `1FB2BA54EFC924AA5B6BCED719613DDC41FACFADE948A8CC8FC49A31E19F90F1`）。抽取 `src/core/{contracts,registry,preferences,shell-controller,format}.js`、`src/themes/**` 与 `src/sites/bilibili/**`，以 `MemoryFakeSiteAdapter` 验证三主题解耦、独占借用、本地同事 0 站内调用、缺失能力退路与 `dingbili-prefs-v1`（默认 `dingtalk`、旧版 `bilishu-im-*` 只读不覆盖）；单元测试 19/19、双洁净可复现构建、Chrome+Edge E2E 30/30、真实 Chrome 158 + Tampermonkey `5.5.1`（合成 + 匿名只读真实 B 站）均 PASS；Firefox 留待 P1-08（`NOT TESTED`）。[验收报告](docs/reports/P1-03_ACCEPTANCE_REPORT.md) · [PR 说明](docs/pr/P1-03_PR.md) |
| P1-04 修复推荐、分区、导航和搜索 | 未开始 | 依赖 P1-02、P1-03。 |
| P1-05 原生视频、账户与编辑器 | 未开始 | 依赖 P1-02、P1-04。 |
| P1-06 评论、楼中楼与模拟会话 | 未开始 | 依赖 P1-03、P1-05。 |
| P1-07 钉钉桌面交互与小窗 | 未开始 | 依赖 P1-03 至 P1-06。 |
| P1-08 安装、兼容、性能与发布评审 | 未开始 | 依赖 P1-01 至 P1-07。 |

**当前进展**：P1-01（PR [#1](https://github.com/meredithfyc1001/DingBili/pull/1)，`e756318`）与 P1-02（PR [#2](https://github.com/meredithfyc1001/DingBili/pull/2)，`7b80ab6`）已合入 `main`；PR [#3](https://github.com/meredithfyc1001/DingBili/pull/3) 全部本地与云端验收及自审均已通过，按授权执行合并至 `main` 并核验 `main` CI 后即可依依赖推进 P1-04。
