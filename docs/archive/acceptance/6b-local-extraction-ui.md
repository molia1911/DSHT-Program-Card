# 6B 本地解析页面接入验收

- 状态：自动化与隔离宿主验收通过
- 日期：2026-12-12
- 架构：[`6b-local-extraction-integration.md`](../architecture/6b-local-extraction-integration.md)
- 路线：[`roadmap-6x.md`](../roadmaps/roadmap-6x.md)

## 1. 范围

本验收只证明 Page 2–4 已使用 6A 的本地抽取结果，并保持现有草稿、revision、页面阶段和“无 AI 调用”边界。

不证明：

- 6C 的 AI 残差候选已经实现；
- Page 5 审核冻结已经实现；
- 复杂真实卡的最终视觉和交互已经由产品所有者接受。

## 2. 门禁矩阵

| ID | 场景 | 期望 | 自动化证据 |
|---|---|---|---|
| 6B-01 | Page 2 有新抽取结果 | 显示已解析、待确认、需要 AI 和未支持数量 | `opening-flow-view.test.mjs` |
| 6B-02 | Page 2 必填字段缺失 | 显示缺失字段清单，不伪造候选 | `opening-flow-view.test.mjs` |
| 6B-03 | Page 2 字段展开 | 显示状态、候选、origin 和短证据 | `opening-flow-view.test.mjs` |
| 6B-04 | Page 2 无新抽取结果 | 回退到旧 `slotCandidates` | 现有 Page 2/分析页面测试 |
| 6B-05 | 新起始包 | 只预填 `ready` 且单一候选的字段 | `opening-flow-view.test.mjs` |
| 6B-06 | `ambiguous/missing` 字段 | 不自动填入，保留手动入口 | `opening-flow-view.test.mjs` |
| 6B-07 | 已有草稿 | 本地候选不得覆盖保存值 | `opening-flow-view.test.mjs` |
| 6B-08 | 玩家选择替代候选 | 当前编辑值变化，但不自动保存 | `opening-flow-view.test.mjs` |
| 6B-09 | 玩家保存候选值 | 使用现有草稿 RPC，服务端记录玩家 origin | `opening-flow-view.test.mjs`、`opening-setup-gate.test.mjs` |
| 6B-10 | Page 4 开场候选 | 显示本地来源和置信度，只保存最终选择 | `opening-flow-view.test.mjs` |
| 6B-11 | 页面打开与切换 | 不调用模型，不生成 AI 候选 | `opening-flow-view.test.mjs` |
| 6B-12 | 复杂世界书 | 页面不铺开完整条目，证据保持短摘要 | 6A 抽取上限测试 |

## 3. 自动化结果

| 检查 | 结果 |
|---|---|
| 连续工作台专项测试 | 16 项通过 |
| 6A 本地抽取测试 | 7 项通过 |
| Node 核心测试 | 560 项通过 |
| fixture 测试 | 51 项通过 |
| Python 契约测试 | 222 项通过 |
| 完整 `npm run check` | 通过 |
| 生产包边界 | 61 个生产源文件和 3 个入口文件通过 |

## 4. 隔离宿主验收

| 字段 | 值 |
|---|---|
| 宿主 | DSH Tavern 3.6.0 / DSH 0.2.2-rc.5 / 端口 `3382` |
| 候选版本 | `dsht-program-card@0.1.0-rc.23` |
| package Digest | `sha256:807f702bab7544c1da22fa5e12bf3101fa1f930075e6664f55a73a2c2fe1746b` |
| ZIP SHA-256 | `683ff9701d88fd56fba968353defc780be24adae11ea2d0928390af916866139` |
| 候选目录 | `/home/molia/AGENT/Test_Profile/DSHT-Program-Card-6B-Artifacts-20261212` |
| 回滚 | `rollback/rc22-before-rc23-20261212-133442/` |
| 插件状态 | `.tavern-status.json` 为 `ok: true` |

已检查：

- Page 2 显示本地解析卡片：`3` 个已解析、`0` 个待确认、`4` 个需要 AI、`1` 个未支持；
- Page 2 明确显示仍缺必填“玩家称呼”，本地抽取卡没有变成完整资料浏览器；
- Page 3 恢复已有 `revision 7` 草稿，玩家称呼、身份、地点、时间和情境保持原值；
- 本地地点候选显示世界书来源、`80%`、已填入状态和短证据；
- 本地情境候选显示卡内来源、`90%` 和短证据，修改仍需玩家保存；
- 时间字段保持资料不足，并明确“本阶段不会自动调用 AI”；
- 深海与晨雾两套主题下，候选面板、证据文字和状态徽标可读；
- `390px` 视口下 `innerWidth`、页面 `scrollWidth` 和 Body `scrollWidth` 均为 `390`，没有页面级横向溢出。

本次没有调用模型，没有修改已有草稿，也没有保存新的起始包 revision。

## 5. 当前边界

6B 视觉与交互门禁已通过。6C 后续已增加 AI 按钮、预算、缓存、中止和候选审核；6B 的“页面不调用 AI”验收仍按当时范围保留。
