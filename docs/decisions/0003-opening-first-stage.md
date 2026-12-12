# 通用开局第一阶段边界决策

- 状态：部分修订（入口准入与产品二职责由 `0004` 取代，其他边界继续有效）
- 日期：2026-12-11
- 决策者：项目所有者
- 影响范围：4A 产品边界、4B–4E 实现、既有 Profile/fixture 的定位

## 1. 决策摘要

第一阶段只交付“通用开局设定入口”，不交付完整的程序式游玩运行期。

```text
人物卡声明共享开局能力
  → 共享 GameMode 进入开局首屏
  → Opening Session / Draft
  → 冻结 Resolved Opening Configuration
  → 最小 Opening Consumer 消费并返回 Receipt
  → 第二阶段再接入持续游玩
```

第一阶段完成时，玩家能够为不同结构的人物卡完成同一套开局配置流程，并能证明配置已被宿主侧最小 Consumer 接收。它不要求出现长线对话、程序行动、候选项、时间推进或剧情状态机。

## 2. 为什么保留旧仓库的交付原则

旧仓库引入 Profile、能力声明、版本校验、Opening Session、Draft、Snapshot、Request 和 Receipt，是为了解决真实问题：

- 不同卡片的开局字段和初始条件不同；
- 通用层不能理解任何一张卡的持续玩法；
- 配置交接必须可重试、可恢复且不会重复初始化；
- 卡片、插件和运行版本可能分别变化；
- 浏览器不能成为冻结或成功状态的权威来源。

这些约束仍然成立。本决策不取消它们，只调整第一阶段的产品范围和可执行面。

## 3. 已批准方向

### 3.1 主入口

> 入口准入修订：本节“不再由玩家选择”和“卡片声明自动准入”已由 [`0004-player-selected-content-translation.md`](./0004-player-selected-content-translation.md) 取代。共享 GameMode 和统一开局页的技术边界继续有效。

**决定：使用共享 GameMode 首屏作为统一开局页面。**

- 卡片通过 `data.extensions.dsh_tavern.gameMode = "dsht-program-card:opening"` 进入；
- 插件注册唯一共享 GameMode，不为每张卡创建独立 GameMode；
- 玩家自行判断是否需要开局设定，并明确选择检索、抓取和解析范围；
- 产品二不另建内容库，也不自动接管所有兼容卡；
- 未主动使用产品二时，卡片继续使用宿主原有流程；
- 未声明能力的普通卡继续使用宿主原有流程。

### 3.2 卡片责任

**决定：卡片只提供内容、声明式开局 Profile 和资料来源。**

卡片不得在第一阶段携带：

- Profile 可执行代码；
- 完整 Renderer、HTML 模板或任意脚本；
- 独立 GameMode 注册；
- 初始化 Adapter Manifest；
- 持续游玩状态机。

### 3.3 Profile 与模块

**决定：第一阶段使用卡片内声明式 Profile，加上插件拥有的受信任模块目录。**

- Profile 可声明字段、模块要求、资料来源策略和初始条件默认值；
- Profile 只能引用插件支持的字段类型和模块 ID；
- 字段和模块数据都必须是 JSON，不接受函数、URL、脚本或任意 HTML；
- 第一阶段不建立允许卡片扩大可执行能力的第三方 Profile 包机制；
- 一个插件可以服务多张卡和多个声明式 Profile，但不为每个 Profile 安装第二个插件。

### 3.4 界面

**决定：第一阶段只有一套通用 Schema Renderer。**

- 字段类型限定为 `name`、`text`、`choice`、`multi`、`slider`、`toggle`、`note`、`group`；
- 支持字段顺序、条件显示、分组、默认值和校验；
- 不允许 Profile 自带完整工作台、CSS 注入或自定义组件；
- 视觉主题可以由插件统一提供，不作为 Profile 协议的一部分。

### 3.5 第一阶段终点

**决定：终点是冻结配置加最小 Consumer Receipt，不是 `playable`。**

最小 Consumer 只负责：

- 验证 Opening Request 与冻结 Snapshot；
- 验证卡片 revision、Profile、模块、来源和摘要；
- 把最小 ready 状态持久化到 GameMode 状态；
- 返回绑定 Request 和 Snapshot 的 Receipt。

最小 Consumer 不负责：

- 调用模型；
- 建立历史、候选项或行动循环；
- 推进时间、日程、经济、物品或剧情；
- 生成持续游玩页面；
- 把 Receipt 描述成完整游戏初始化。

### 3.6 资料范围

**决定：第一阶段只读取当前卡内嵌世界书和宿主已绑定的独立世界书。**

- 支持不选择、可选和必需三种来源策略；
- 记录来源 ID、revision、标题和所选条目；
- 不接素材库、外部文档、网络抓取、模型分析或 AI 候选生成；
- 来源在 Draft 后变化时必须阻止冻结或消费。

### 3.7 `openingSetup v2`

**决定：宿主 `openingSetup v2` 是兼容参考，不是本产品的 Draft/Snapshot 业务模型。**

- 可以作为字段命名、校验和用户体验的参考；
- 不从它的 MVU 写入结果反推本产品 Session；
- 卡片同时声明宿主 `openingSetup` 和本产品共享 GameMode 时，第一阶段阻止双表单并显示诊断；
- 后续如需导入宿主表单结果，必须建立显式适配契约，不在 4A 中静默兼容。

## 4. 状态与权威

| 数据 | 权威归属 |
|---|---|
| 人物卡、世界书、卡片 revision | DSH-Tavern |
| 卡片声明与声明式 Profile | 人物卡，但作为不可信输入校验 |
| 字段类型和模块 ID 目录 | 共享插件 |
| Opening Session、Draft、Snapshot | 共享插件宿主侧 |
| Resolved Opening Configuration | 服务端从冻结 Draft 重建 |
| 最小 ready 状态与 Receipt | 共享 GameMode 状态 |
| 持续世界状态、历史与行动 | 第二阶段运行期 |

浏览器只提交 Draft 和操作意图，不提交权威 Profile 内容、冻结摘要或成功 Receipt。

## 5. 第一阶段不采用

- 每张卡复制一套 `index.mjs`、`client.js` 和 GameMode；
- Profile 自定义完整前端；
- Profile 可执行 Runtime Builder、Playable Engine 或 Projector；
- 第一阶段的 playable 状态机；
- Director、候选项、程序工具写回和长线状态；
- 多套测试 Profile 同时实现完整可玩链路；
- 在 4A 批准前开始正式实现代码。

## 6. 验收原则

第一阶段至少使用：

- 合成卡 A：身份、关系和剧情起点差异；
- 合成卡 B：路线、模块和资源起点差异；
- 一张脱敏真实卡：验证读取、字段和资料路径；
- 未声明卡、坏声明、缺模块、卡变化、资料变化、并发写入和消费失败用例。

通过标准不是“页面能打开”或“测试数量增加”，而是两张结构不同的卡通过同一插件、同一入口和同一 UI 完成：

```text
Draft 保存与恢复
  → 冻结配置
  → 最小 Consumer Receipt
  → 刷新/重启后读取同一结果
```

## 7. 批准清单

项目所有者需要确认：

- [x] 共享 GameMode 首屏作为统一开局页面；
- [x] 卡片只携带声明式 Profile，不携带运行代码和 Renderer；
- [x] 第一阶段只做一套通用 Schema UI；
- [x] 第一阶段终点是冻结配置和最小 Consumer Receipt；
- [x] 持续游玩、Director、候选项和长线状态全部属于第二阶段；
- [x] `openingSetup v2` 不作为核心业务模型；
- [x] 多卡验收使用两张结构不同的合成卡加一张脱敏真实卡。

4A 已批准，4B 按此边界实现。
