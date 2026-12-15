# 架构文档

本目录保存现行 DSHT Program Card 架构说明与带阶段标记的历史设计记录。

> 现行状态和产品边界以 [`9X 路线`](../roadmap-9x.md)、[`决策 0013`](../decisions/0013-confirmed-9d-9f-scope.md) 和 [`决策 0015`](../decisions/0015-9g-internal-beta.md) 为准；标有历史阶段说明的文档只保留当时的设计背景，不代表当时的阻塞仍然存在。

当前文档：

- [`airp-and-program-card.md`](./airp-and-program-card.md)：AIRP、第一阶段通用开局、最小 Consumer 和早期第二阶段 Playable Runtime 分层；9X 已统一生命周期，保留作历史背景。
- [`product-boundaries.md`](./product-boundaries.md)：宿主、共享开局插件、最小 Consumer 和早期第二阶段运行期的职责边界；9X 修订以本文顶部说明和决策 0013 为准。
- [`opening-workspace-implementation.md`](./opening-workspace-implementation.md)：4B 共享入口、声明式 Profile、Session/Draft 和通用 UI 的实现状态。
- [`world-foundation-taxonomy.md`](./world-foundation-taxonomy.md)：8 个世界基底、独立特征维度和结构化条目类型。
- [`5x-opening-page-data.md`](./5x-opening-page-data.md)：5X 的 Page 2 世界与资料检测、Page 3 场景草稿与起始包、Page 4 开场输入数据模型。
- [`5x-host-capability-feasibility.md`](./5x-host-capability-feasibility.md)：宿主公开 API 对卡片、世界书、开场和 GameMode 能力的支持范围与缺口。
- [`6a-opening-extraction.md`](./6a-opening-extraction.md)：6A 的本地 `openingExtraction`、槽位目录、证据、覆盖度和 AI 待补计划。
- [`6b-local-extraction-integration.md`](./6b-local-extraction-integration.md)：6B 的 Page 2 覆盖度、Page 3 候选预填与保护、Page 4 开场来源展示。
- [`6c-ai-residual-candidates.md`](./6c-ai-residual-candidates.md)：6C 的宿主任务调用、Token 预算、缓存、取消和候选 provenance。
- [`6d-opening-review-freeze.md`](./6d-opening-review-freeze.md)：6D 的服务端审核、技术/叙事分级和冻结快照。
- [`6e-engine-handoff.md`](./6e-engine-handoff.md)：6E 的显式引擎适配器、读回校验、Receipt 和当时宿主能力阻塞；公开跨插件 handoff 已由 DSH Tavern `a540d11` 提供，保留作历史基线。
- [`6x-backend-review.md`](./6x-backend-review.md)：6X 开局后端的数据所有权、并发、读回、适配器和 Page 3 扩展风险审查。
- [`7b-starting-package-repository.md`](./7b-starting-package-repository.md)：7B 按局 Starting Package Repository、v1 映射和 core-only 窄 RPC。
- [`7c-target-capability.md`](./7c-target-capability.md)：7C 目标卡变量 Schema、模块注册、精确卡绑定和沙盘 RPC。
- [`7d-page-3-v2-ui.md`](./7d-page-3-v2-ui.md)：7D 沙盘 Page 3、自动目标绑定、动态模块和场景 v1 兼容。
- [`7e-sandbox-freeze-handoff.md`](./7e-sandbox-freeze-handoff.md)：7E 沙盘 v2 审核、冻结、target 交接和字段级读回。
- [`7f-lifecycle-cleanup.md`](./7f-lifecycle-cleanup.md)：7F 解除关联、原生返回提醒、归档、宿主删除事件和迟到写入失败关闭。
- [`8b-opening-preset-index.md`](./8b-opening-preset-index.md)：8B 的完整开场索引、分类、状态种子、世界书依赖和确定性摘要。
- [`8c-page-2-opening-catalog.md`](./8c-page-2-opening-catalog.md)：8C 的 Stage 2 开场搜索、筛选、紧凑列表和证据详情。
- [`8d-selected-opening-binding.md`](./8d-selected-opening-binding.md)：8D–8F 的选中开场契约、舞台事实抽取、叙事提示和 Repository v3。
- [`9a1-opening-source-unification.md`](./9a1-opening-source-unification.md)：9A.1 的单一开场事实源、Page 4 只读绑定、恢复 Digest 和三段式初始分组。
- [`9b-minimal-studio.md`](./9b-minimal-studio.md)：9B 的卡片级 Program Model、Build、不可变 Release、插件级存储和最小 Studio 入口。
- [`9c-scene-runtime.md`](./9c-scene-runtime.md)：9C 的冻结 Session、Release 锁定、有界回合状态、D1 最小游玩和宿主生命周期。

区分规则：

- 当前规范与迁移记录分开；
- 设计意图、已验证实现和真实宿主验收分开；
- 历史研究和已废弃方案只留在私密旧仓库或迁移索引中；
- 不把旧实现自动视为当前架构。
