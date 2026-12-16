# 架构文档

本目录只保留当前有效的产品与架构边界。早期 AIRP、4X–9C 阶段实现说明与历史审查已归档到 [`../archive/architecture/`](../archive/architecture/)，仅用于追溯。

## 当前架构入口

- [`product-boundaries.md`](./product-boundaries.md)：宿主、共享插件、最小 Consumer 与目标运行期的职责边界
- [`../README.md`](../README.md)：当前产品功能、主链路、技术设计与已知限制
- [`../contracts/program-lifecycle-v1.md`](../contracts/program-lifecycle-v1.md)：Program Model、Build、Release、Binding、Session 与引用保护逻辑契约
- [`../contracts/target-capability-v1.md`](../contracts/target-capability-v1.md)：目标变量 Schema、模块和字段读回契约
- [`../decisions/0010-unified-lifecycle-and-authority.md`](../decisions/0010-unified-lifecycle-and-authority.md)：统一生命周期与数据权威
- [`../decisions/0013-confirmed-9d-9f-scope.md`](../decisions/0013-confirmed-9d-9f-scope.md)：9D–9F 已确认边界
- [`../decisions/0014-runtime-book-workspace.md`](../decisions/0014-runtime-book-workspace.md)：Runtime 书脊工作台与受控终端
- [`../decisions/0016-studio-workspace.md`](../decisions/0016-studio-workspace.md)：独立 Studio 工作区
- [`../decisions/0017-config-import-export-and-issue-process.md`](../decisions/0017-config-import-export-and-issue-process.md)：配置交换与宿主职责修订
- [`../decisions/0018-flyleaf-identity.md`](../decisions/0018-flyleaf-identity.md)：扉页 / Flyleaf 显示名与 `flyleaf-workbench` 包身份
- [`../guides/adapter-authoring-v1.md`](../guides/adapter-authoring-v1.md)：显式 Adapter 接入说明

## 历史架构归档

- [`../archive/architecture/`](../archive/architecture/)：5X–9C 阶段架构说明、后端审查、早期 AIRP 与分类骨架

架构判断以当前 `README.md`、`STATUS.md`、决策记录和机器 Schema 为准；归档文档中的阻塞、状态和接口判断不自动代表当前事实。
