# 验收矩阵

本目录保留通用 UI 门禁和当前技术预览阶段（9D–9G）的验收证据。4A–9C 的阶段验收以及被规则 v4 取代的 v3 解析回归已归档到 [`../archive/acceptance/`](../archive/acceptance/)。

当前源码版本：`0.1.0`。

> 身份说明：9D–9G 验收执行于旧包身份 `dsht-program-card`；文中的包名、路径、归档名和配置格式保留当时实际值，用于追溯，不改写为当前的 `flyleaf-workbench`。当前身份切换与数据边界见 [`0018-flyleaf-identity.md`](../decisions/0018-flyleaf-identity.md)。

## 通用门禁

- [`ui-quality-gate.md`](./ui-quality-gate.md)：视觉、键盘、触控、状态恢复与人工控制门禁

## 9D：真实卡首尾闭环与解析质量

- [`9d-real-card-host-handoff.md`](./9d-real-card-host-handoff.md)：54 开场真实卡首尾切片、宿主读回、双 Session 隔离与三态失败关闭
- [`9d-lexical-recall-and-field-gate.md`](./9d-lexical-recall-and-field-gate.md)：纯 JS 候选召回、高精度字段规则与字段级 P/R/F1/grounding 门禁
- [`9d-multiview-current-anchor.md`](./9d-multiview-current-anchor.md)：多开场多视角主角、禁用世界书过滤、末尾状态块锚定与冲突时钟歧义化
- 历史 v3 回归：[`9d-parsing-quality-regression.md`](../archive/acceptance/9d-parsing-quality-regression.md)（已归档）

## 9E：生命周期与配置交换

- [`9e-release-lifecycle.md`](./9e-release-lifecycle.md)：Binding 选择/回滚、Archive/Revoke、冻结锁 Release、UsageLedger、fork 隔离
- [`9e-config-import-export.md`](./9e-config-import-export.md)：卡片级 Program Model 配置导入/导出与白名单校验

## 9F：Runtime、展示与 Studio

- [`9f-opening-identity-macros.md`](./9f-opening-identity-macros.md)：`{{user}}` / `{{char}}` 身份宏投影与原始卡只读边界
- [`9f-presentation-and-target-contracts.md`](./9f-presentation-and-target-contracts.md)：受控主题/背景/立绘槽位与目标能力契约
- [`9f-runtime-book-workspace.md`](./9f-runtime-book-workspace.md)：书脊/手稿/五页签 Runtime 工作台与拟物终端
- [`9f-terminal-projection.md`](./9f-terminal-projection.md)：受控终端通讯只读投影与三态失败关闭
- [`9f-studio-workspace.md`](./9f-studio-workspace.md)：浅色独立 Studio、五步流程、只读试读与发布管理

## 9G：内部公测底座

- [`9g-internal-beta-readiness.md`](./9g-internal-beta-readiness.md)：候选元数据、安装/升级/回滚/卸载、Adapter 作者文档与兼容矩阵

## 历史归档

- [`../archive/acceptance/`](../archive/acceptance/)：4A–9C 阶段验收记录

验收结论必须与实际执行记录一致；历史阶段验收不再作为当前完成度依据。
