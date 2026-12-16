# 文档目录

本目录保留当前规范、当前指南与近期验收证据。历史路线图、阶段架构、阶段验收、迁移、研究、交接与已关闭 Issue 已统一移入 [`archive/`](./archive/README.md)，不再作为当前规范或完成度依据。

当前源码版本：`0.1.0`（`technical-preview` / `invited-internal-beta`）。

## 当前入口

- [`../README.md`](../README.md)：产品定位、核心功能、技术设计、已知缺陷
- [`../STATUS.md`](../STATUS.md)：当前状态与限制摘要
- [`../CHANGELOG.md`](../CHANGELOG.md)：关键版本变更
- [`roadmap-9x.md`](./roadmap-9x.md)：当前 9X 主线与剩余门禁

## 当前规范与实现文档

| 目录 | 内容 |
|---|---|
| [`architecture/`](./architecture/README.md) | 当前产品与职责边界 |
| [`contracts/`](./contracts/README.md) | 跨组件协议、数据模型与兼容规则 |
| [`decisions/`](./decisions/README.md) | 已确认决策及修订关系；历史决策保留追溯 |
| [`guides/`](./guides/) | 插件生命周期运行手册与 Adapter 作者指南 |
| [`acceptance/`](./acceptance/README.md) | 通用 UI 门禁与 9D–9G 当前验收证据 |
| [`issues/`](./issues/README.md) | 上游 Issue 分类、审批与提交流程 |
| [`codex-rules/`](./codex-rules/README.md) | Codex 规则来源与不可变快照 |
| [`assets/`](./assets/) | README 使用的架构图与生命周期图 |

## 历史归档

- [`archive/README.md`](./archive/README.md)：历史文档总说明
- [`archive/roadmaps/`](./archive/roadmaps/)：4X–8X 已完成路线
- [`archive/handoffs/`](./archive/handoffs/)：阶段交接快照
- [`archive/architecture/`](./archive/architecture/)：阶段架构与历史审查
- [`archive/acceptance/`](./archive/acceptance/)：4A–9C 阶段验收与旧版解析回归
- [`archive/migrations/`](./archive/migrations/README.md)：仓库迁移记录
- [`archive/research/`](./archive/research/README.md)：历史调研
- [`archive/issues/`](./archive/issues/)：已关闭的上游 Issue 历史
- [`archive/status-history.md`](./archive/status-history.md)：归档前的完整状态流水
- [`archive/changelog-history.md`](./archive/changelog-history.md)：归档前的完整变更流水

## 文档规则

1. 当前文档只描述已经实现或当前有效的设计，不继承阶段流水账。
2. 历史材料保留原文用于审计，不因为出现在仓库中就自动成为当前规范。
3. 历史文档中的“当前”“待完成”“受阻”等措辞只代表当时状态；判断现状以 `STATUS.md`、`roadmap-9x.md` 和当前验收文档为准。
4. 机器协议以 [`../schemas/`](../schemas/README.md) 为单一来源；说明文档与 Schema 必须同步更新。
5. 真实卡正文、世界书正文、模型日志、截图或人工真值样本不进入文档库。
