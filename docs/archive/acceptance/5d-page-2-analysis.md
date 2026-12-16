# 5D Page 2 世界风格与资料范围检测验收

- 状态：Page 2 自动化验收通过；5D 场景开局闭环尚未完成
- 日期：2026-12-12
- 决策依据：[`0005`](../../decisions/0005-associated-card-opening-flow.md)
- 数据模型：[`5x-opening-page-data.md`](../architecture/5x-opening-page-data.md)
- 路线：[`roadmap-5x.md`](../roadmaps/roadmap-5x.md)

## 1. 范围

本记录只验证 5D 的第一段：玩家在三选一中选择“使用场景开局”后，能够进入 Page 2，检测当前人物卡与有限世界书来源，看到世界风格、资料范围和开局线索，并收窄本次检测范围。

Page 2 不是资料浏览器，不创建起始包，不冻结配置，也不启动目标引擎。

## 2. 当前链路

```text
已关联卡、本局未开始
  → Page 1 选择“使用场景开局”
  → 保存本局 scene / draft 决定
  → 宿主 openOverlay 打开 Page 2
  → 服务端读取当前卡和已选相关来源
  → 世界风格、资料范围、能力假设和开局线索
  → 玩家勾选来源并重新检测
  → 关闭页面，稍后从“继续场景开局”恢复
```

Page 2 使用宿主 `openOverlay`，不要求当前卡已经运行在程序式 GameMode 中。这样普通叙事卡和程序式卡共享同一入口，不会把旧 marker 或旧声明重新带回准入层。

## 3. 服务端边界

`opening-settings` 新增 `analyzeOpening` 操作：

- 只接受 `gameId` 和可选 `selectedSourceIds`；
- 服务端从宿主重新解析当前卡，不接受浏览器提交卡内容、revision、证据或 AI 状态；
- 只允许当前卡内嵌世界书和宿主已启用的独立世界书；
- 默认最多读取 4 个来源，总来源上限 6 个；
- 每个来源最多分析 120 个条目，输出最多 8 个相关条目；
- 条目输出只包含来源、条目、标题、短摘要、匹配词和 digest；
- 不返回完整人物卡或整本世界书；
- 卡片 revision 在读取期间变化时失败关闭；
- 分析结果标记 `persisted: false`，本页不写入新内容库。

## 4. 已验证场景

| ID | 场景 | 期望 | 自动化证据 |
|---|---|---|---|
| 5D-P2-01 | 普通可读卡，无程序卡 marker | 可以完成 Page 2 分析 | `opening-analysis.test.mjs` |
| 5D-P2-02 | 普通卡选择场景开局 | 打开 Page 2 覆层，不再显示“5D 未接通” | `opening-setup-gate-view.test.mjs` |
| 5D-P2-03 | 复杂世界书 | 输出限长；不返回完整条目和全量目录 | `opening-analysis.test.mjs` |
| 5D-P2-04 | 玩家取消来源 | 只重新分析选定来源，空选择降级为卡内资料 | `opening-analysis-view.test.mjs`、`opening-analysis.test.mjs` |
| 5D-P2-05 | 未知或超量来源 ID | 服务端拒绝，不越权读取任意路径 | `opening-analysis.test.mjs` |
| 5D-P2-06 | 奇幻标签与普通叙事卡 | 世界基底可识别为奇幻，但沙盘不自动开放 | `opening-analysis.test.mjs` |
| 5D-P2-07 | 无世界书读取接口 | 仍可用卡片元数据和开场完成有限分析 | `opening-analysis.test.mjs` |
| 5D-P2-08 | 卡片读取期间 revision 变化 | 分析失效并失败关闭 | `opening-analysis.test.mjs` |
| 5D-P2-09 | 未关联卡 | 不显示入口，也不能调用 Page 2 分析 | `opening-setup-gate.test.mjs` |
| 5D-P2-10 | 页面首屏 | 先显示检测到的世界风格，再显示资料范围和开局线索 | `opening-analysis-view.test.mjs` |
| 5D-P2-11 | 页面关闭 | 不取消本局场景选择，入口显示“继续场景开局” | `opening-setup-gate-view.test.mjs` |
| 5D-P2-12 | 隔离宿主刷新和进程重启 | Page 2 关闭后入口仍显示“继续场景开局”，可重入同一检测页 | `3382` 手工验收 |

## 5. 当前输出

Page 2 当前返回：

- `styleProfile`：世界基底候选、世界特征、叙事语气、玩法重心、摘要、证据和置信度；
- `sourceScope`：当前卡可用来源、玩家选中来源、短证据条目、覆盖度和原因；
- `capabilityHypothesis`：目标卡形态、场景能力和沙盘状态；
- `slotCandidates`：玩家称呼、开场情境、地点、在场人物、初始关系和程序变量的资料准备度；
- `diagnostics`：资料不足、来源不可用、风格不确定和目标引擎初始化未证明等提示；
- `readPolicy`：本页读取和输出上限，明确结果不持久化。

当前检测是确定性关键词与结构证据推断，不调用模型，不把候选当成玩家已确认的事实。

## 6. 隔离宿主验收

| 字段 | 值 |
|---|---|
| 宿主 | DSH Tavern 3.6.0 / DSH 0.2.2-rc.5 / 端口 `3382` |
| 候选版本 | `dsht-program-card@0.1.0-rc.7` |
| package Digest | `sha256:5cec9ecf66534ff82c1a28160ace945947af79cda392114213a69dfdddc143fb` |
| ZIP SHA-256 | `19ba4465c1b30bc10050df1756bd38120cc35a51e9730faf26a3e1b6d93d2c7d` |
| 候选目录 | `/home/molia/AGENT/Test_Profile/DSHT-Program-Card-5D-Page2-Artifacts-20261212/candidate` |
| 回滚 | 安装前插件目录和插件数据已备份并生成 SHA-256 清单 |

已手工验证：

- 普通/程序式测试卡从“继续场景开局”打开 Page 2；
- 首屏先显示世界风格，再显示资料范围；
- 世界风格证据不足时显示“混合/未知”及原因，不留空白卡；
- 取消唯一世界书来源后按钮启用，重新检测后来源数变为 0，证据覆盖降为部分可用；
- 关闭 Page 2 后当前局入口仍显示“继续场景开局”；
- 浏览器刷新后入口保留，进程重启后仍可重入；
- 插件 `.tavern-status.json` 为 `ok: true`。

## 7. 尚未完成

- Page 3 场景起始包编辑和 Draft 持久化；
- Page 4 开场白独立页和原开场事实提取；
- Page 5 审核、技术阻塞与叙事提示分级；
- 场景起始包写入目标 `.dshcard` 引擎的受支持初始化通道；
- 通用游玩状态前端和真实一轮操作；
- 真实复杂卡的较长世界书体验和产品所有者视觉反馈；

因此 5D 只能标记为“Page 2 已完成，场景开局闭环进行中”，不能标记为端到端完成。
