# 9E 配置导入/导出与宿主 Issue 提交流程

- 状态：已由项目所有者确认
- 日期：2026-12-15
- 确认来源：项目所有者指出“在插件内新建宿主对局”不属于 DSHT 职责，并明确所有上游 Issue
  必须先经审阅同意后才能提交
- 影响范围：9E 剩余项、9F Studio 入口、对宿主 Issue 的评估与提交流程
- 前置记录：[`0013-confirmed-9d-9f-scope.md`](./0013-confirmed-9d-9f-scope.md)

## 1. 背景与修正

此前把 9E 的“复制为新局”理解为：由 DSHT 插件请求宿主创建一条新的游玩对话，再把该局
绑定到新的 DSHT Session 与 Release。按此理解曾草拟 `createPlayConversation` 宿主接口。

重新核对职责后确认这是设计偏移：

- DSH-Tavern 是宿主，负责新建对局/对话、分支、完整存档导入导出、宿主 Session 与
  `gameId`；
- DSHT Program Card 是安装在宿主里的插件，负责自己的 Program Model、配置草稿、
  Opening、Release、Binding、DSHT Session 和 Runtime；
- 玩家想新开一局时，应直接使用 DSH-Tavern 的原生入口，不需要先进入 DSHT 插件，
  也不需要 DSHT 再做一个新建对局入口；
- 玩家真正需要的“复用上一局配置，同时微调后再开新局”，本质是 **DSHT 自己的配置数据可
  导出、导入并生成新草稿**，而不是克隆宿主对话或请求宿主创建对局。

因此撤回未提交的 `createPlayConversation` 宿主接口方向，不向宿主发送该需求。

## 2. 9E 的替代方案：DSHT 配置导入/导出

原 9E 的“复制为新局”改为 DSHT 自有配置的导入/导出：

- **导出**：
  - 只导出 DSHT 自有且明确允许的结构化配置，使用带版本的 JSON 格式和严格白名单 Schema；
  - 不包含人物卡、世界书或开场正文，不包含对话历史、Runtime 回合、Receipt、
    UsageLedger 引用或宿主私有数据；
  - 如需绑定来源，只保存有界的来源引用、版本和 Digest，不复制源正文。
- **导入**：
  - 先校验文件结构、版本、大小和目标卡片，再校验卡片 revision、来源引用、模块/Profile
    和目标能力兼容性；
  - 只生成当前卡片的一份**新的可编辑草稿**，由玩家审核、微调并显式保存后再按现有流程
    冻结/使用；
  - 不自动覆盖已有 Program Model、Release、Binding 或 Session，不自动冻结，也不在导入
    时创建宿主对局；
  - 不兼容时失败关闭并保留可读诊断，不静默降级或丢失字段。
- **边界**：
  - 新对局、对话分支和完整存档导入/导出继续归 DSH-Tavern；
  - DSHT 配置导入/导出不是宿主存档，也不建立第二个对局历史库或全局对局索引；
  - Release 分发、`.dshcard` 或正式发布格式仍属于 9G，未决前不混入用户配置包。

该能力已在 `rc.65` 按上述边界实现，验收见
[`docs/acceptance/9e-config-import-export.md`](../acceptance/9e-config-import-export.md)；
实现仍不承担宿主新建对局、分支或完整存档职责。

## 3. 宿主 Issue 提交流程

所有需要提交给 DSH-Tavern 或其他上游的 Issue，必须遵守
[`docs/issues/README.md`](../issues/README.md) 的流程：

1. 先判断是否属于 DSHT 自身设计或职责问题；越界或本可在插件内解决的问题不提交宿主；
2. 标明类型（Bug 反馈 / 体验优化 / 功能增加）和宿主变更级别（L0–L4）；
3. 实际核对当前安装版本、上游最新版本和现有公开能力，记录尝试过的接口、失败原因与替代方案；
4. 只有 L2（宿主既有能力缺陷）或 L3（必要的新增窄接口）才编写本地 Issue 文件；
5. Issue 围绕本项目的具体需要编写，给出最小建议修改方案和测试点，不替宿主扩张成通用平台设计；
6. 创建或发送 Issue 前必须先经项目所有者审阅并明确同意，不得自动执行
   `gh issue create`、`gh issue comment` 或等价操作。

对应项目级规则同时写入根 `AGENTS.md`。

## 4. 对既有文档的影响

- `0013` 中“只提供显式复制为新局”的口径由本决策修订；
- 9E/9F 的计划、当前状态和验收记录中，不再把宿主缺少新局创建 API 写成外部阻塞；
- 原 `createPlayConversation` 本地草稿从 `docs/issues/` 撤下；
- 本次只调整规划和流程，不修改生产代码、不改宿主、不提交或推送。
