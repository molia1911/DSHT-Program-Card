# 决策记录

本目录保存已经确认、需要长期追溯的仓库和架构决策。

- [`0001-repository-and-fixtures.md`](./0001-repository-and-fixtures.md)：独立仓库、公开边界、package identity 和 fixture 定位。
- [`0002-plugin-consolidation.md`](./0002-plugin-consolidation.md)：单产品插件、Profile 内聚、探针归档和旧插件清理门禁。
- [`0003-opening-first-stage.md`](./0003-opening-first-stage.md)：通用开局第一阶段的共享入口、声明式 Profile、最小 Consumer 和非目标；入口准入部分由 `0004` 修订。
- [`0004-player-selected-content-translation.md`](./0004-player-selected-content-translation.md)：产品二是玩家可选的检索、抓取、手动 AI 解析与程序式转译能力，不另建内容库；待项目所有者确认。
- [`0005-associated-card-opening-flow.md`](./0005-associated-card-opening-flow.md)：关联即管理、六阶段开局流程、世界风格优先、起始包与开场白分离，以及技术错误与叙事提示的分级；已批准，5C–6D 已按该决策实现。
- [`0006-local-extraction-ai-residual-and-freeze.md`](./0006-local-extraction-ai-residual-and-freeze.md)：6X 先做通用字段、关键词和本地规则解析，AI 只补残差；Page 5 冻结产品二快照，Page 6 再交接目标引擎；6A–6E 已实现，真实模型与真实引擎闭环分别受外部端点和宿主 API 阻塞。
- [`0007-page-3-starting-package.md`](./0007-page-3-starting-package.md)：Page 3 采用共同核心、目标引擎模块、目标绑定和字段 provenance；已批准，7A–7C 已落地，7D 已接通沙盘 Page 3。
- [`0008-sandbox-is-persistent-state.md`](./0008-sandbox-is-persistent-state.md)：沙盘按目标引擎持续读取和修改的持久状态判定，不按开放世界、题材或资料规模判定；已批准，作为 `0007` 的细化。
- [`0009-opening-presets-and-state-seeds.md`](./0009-opening-presets-and-state-seeds.md)：作者开场是复合预设，包含隐含绑定、状态种子、世界书依赖和新局风险；已批准并作为 8X 契约基础。
- [`0010-unified-lifecycle-and-authority.md`](./0010-unified-lifecycle-and-authority.md)：9A 建议稿；用 Studio/Opening/Runtime/Lifecycle 统一产品边界，定义 Program Model、Build、Release、Binding、Session 的数据权威、版本锁定和旧数据兼容。
- [`0011-opening-information-architecture-v2.md`](./0011-opening-information-architecture-v2.md)：Opening 收口为来源、本局装配、审核与开始三段式；Page 2 唯一选择作者开场，Page 3/4 共享同一来源，Page 4 仅做叙事投影。
- [`0012-release-storage-and-reference-safety.md`](./0012-release-storage-and-reference-safety.md)：9A 建议稿；允许按 Release 分片的最小引用 sidecar，首版只开放 revoke/archive，物理删除需通过对账和容量门禁。
- [`0013-confirmed-9d-9f-scope.md`](./0013-confirmed-9d-9f-scope.md)：9D–9F 的宿主交接、版本锁定、Studio 入口、前端能力与沙盘边界；9G 排期由 `0015` 修订。
- [`0014-runtime-book-workspace.md`](./0014-runtime-book-workspace.md)：Runtime 书脊工作台、书页/舞台双模式、受控终端与展示层文案边界。
- [`0015-9g-internal-beta.md`](./0015-9g-internal-beta.md)：9G 极小范围内部公测底座、候选元数据、生命周期手册与 Adapter 作者文档；正式发布仍未批准。
- [`0016-studio-workspace.md`](./0016-studio-workspace.md)：独立全屏浅色 Studio、五步流程、只读试读与目标能力边界。
- [`0017-config-import-export-and-issue-process.md`](./0017-config-import-export-and-issue-process.md)：撤回宿主新建对局接口方向，9E 改用扉页配置导入/导出生成新草稿；建立宿主 Issue 分类、变更级别与所有者审批流程。
- [`0018-flyleaf-identity.md`](./0018-flyleaf-identity.md)：产品显示名与 package identity 切换为 **扉页 / Flyleaf** 与 `flyleaf-workbench`；历史验收保留旧名，内部测试阶段不做双身份兼容或自动数据迁移。

## 身份说明

早期决策中的 `DSHT Program Card`、`dsht-program-card` 及旧路径只代表当时命名；当前身份与命名空间以 [`0018-flyleaf-identity.md`](./0018-flyleaf-identity.md) 为准。
