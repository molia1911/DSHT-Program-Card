# 历史文档归档

> **状态：历史快照，不代表当前规范或当前完成度。**
>
> 当前事实、当前契约与当前验收以 [`../README.md`](../README.md)、[`../../STATUS.md`](../../STATUS.md)、[`../roadmap-9x.md`](../roadmap-9x.md) 和 [`../acceptance/README.md`](../acceptance/README.md) 为准。本目录文档保留原始内容与日期，仅修正相对链接；不再作为开发或发布的直接依据。

## 归档内容

### 路线图与交接

- [`roadmaps/roadmap.md`](./roadmaps/roadmap.md)：4A–4E 早期生产化路线
- [`roadmaps/roadmap-5x.md`](./roadmaps/roadmap-5x.md)：5X 场景开局与产品化路线
- [`roadmaps/roadmap-6x.md`](./roadmaps/roadmap-6x.md)：本地解析、AI 残差、审核冻结与交接路线
- [`roadmaps/roadmap-7x.md`](./roadmaps/roadmap-7x.md)：Starting Package v2、目标能力与生命周期路线
- [`roadmaps/roadmap-8x.md`](./roadmaps/roadmap-8x.md)：开场预设、状态种子与单局装配路线
- [`handoffs/9d-handoff.md`](./handoffs/9d-handoff.md)：9D 接管前的交接快照

### 阶段架构

- [`architecture/`](./architecture/)：5X–9C 阶段实现说明、后端审查、早期 AIRP 与产品边界背景、世界设定分类骨架

### 阶段验收

- [`acceptance/`](./acceptance/)：4A–9C 阶段验收记录，以及已被 v4 取代的 v3 解析质量回归

### 迁移与研究

- [`migrations/README.md`](./migrations/README.md)：旧仓库到本仓库的迁移批次与验证记录
- [`research/README.md`](./research/README.md)：设计阶段的外部比较与调研，不构成规范
- [`legacy-repository-index.md`](./legacy-repository-index.md)：旧仓库、迁移批次与规则来源的历史索引

### 上游 Issue 历史

- [`issues/dsh-tavern-gamemode-handoff-api.md`](./issues/dsh-tavern-gamemode-handoff-api.md)：已实现并关闭的 `gameModeHandoff` 需求（#1960）
- [`issues/dsh-tavern-3.7-handoff-window.md`](./issues/dsh-tavern-3.7-handoff-window.md)：已修复并关闭的 3.7 长局读回问题（#1989）

### 过程流水

- [`status-history.md`](./status-history.md)：归档前的完整 `STATUS.md`
- [`changelog-history.md`](./changelog-history.md)：归档前的完整 `CHANGELOG.md`

## 使用原则

1. 需要引用当前架构、协议或测试结论时，不要引用本目录，先查当前文档和对应 Schema/测试。
2. 历史文档中的“当前”“待完成”“受阻”等措辞只代表当时状态，不代表现在。
3. 旧阶段文档包含当时的设计背景和已修正问题，保留是为了审计与追溯，不是为了继续沿用过时结论。
