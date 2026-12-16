# 4A–4E：通用开局设定第一阶段路线图

- 更新日期：2026-12-12
- 当前阶段：4A–4E 技术预览收尾完成，等待产品所有者体验反馈与后续发布决策
- 产品定义：基于程序式引擎的、卡片无关的通用开局设定入口
- 第一阶段终点：冻结开局配置，由最小 Opening Consumer 接收并返回 Receipt
- 明确不包含：持续游玩、时间推进、日程、经济、战斗、候选项和长线叙事

> 5A 后的入口、世界检测和六阶段开局流程已重新收口，后续计划见 [`roadmap-5x.md`](./roadmap-5x.md) 和决策记录 [`0005`](../../decisions/0005-associated-card-opening-flow.md)。本文件保留 4A–4E 的技术基线与历史边界。

## 1. 结论

第一阶段交付一个共享插件，不交付某张卡的专属插件，也不交付完整的程序式游戏运行期。

```text
人物卡声明共享开局能力
  → 卡启动新局时进入同一个通用 GameMode
  → 读取当前卡、Profile 和可用资料
  → 玩家填写开局并选择模块
  → 保存 Draft、校验并冻结
  → 最小 Opening Consumer 接收配置
  → 返回可验证的 Receipt
  → 第二阶段再进入持续游玩
```

第一阶段必须证明“开局配置真的被接收”，但不能把“进入 playable 并持续游玩”作为完成条件。

## 2. 设计原则

旧仓库的复杂设计有其原因：不同卡片的开局语义和运行期不同，通用层不能理解具体卡片；配置交接又必须可验证、可重试、可恢复。因此本路线保留以下原则：

- 一个插件承载多个 Profile，不为每个 Profile 拆装一个插件；
- 通用层不硬编码某张卡、某类故事或某套世界设定；
- 卡片只声明能力和开局资料，不复制完整插件、运行期和前端；
- 浏览器不是权威，Draft、Snapshot 和 Receipt 由宿主侧服务验证；
- 初始化必须绑定卡片 revision、Profile/模块版本和冻结摘要；
- 刷新、重试、重入和并发写入不得重复初始化；
- 未启用、声明不兼容、资料变化或消费失败时 fail closed；
- 普通人物卡和宿主现有流程保持可用。

同时，本路线对旧仓库做三项收窄：

1. 第一阶段只定义和验证“开局”；
2. 第一阶段只允许一套通用前端，不允许 Profile 自定义完整界面；
3. 第一阶段只实现最小 Opening Consumer，不实现持续游玩引擎。

## 3. 阶段边界

| 范围 | 第一阶段：Opening Setup | 第二阶段：Playable |
|---|---|---|
| 入口 | 共享 GameMode 的开局首屏 | 接收已完成开局并进入游戏 |
| 卡片 | 内容、能力声明、声明式 Profile | 可由共享运行期或卡片适配器接入 |
| 配置 | 字段、模块、资料、实体声明和初始条件 | 按冻结配置建立持续状态 |
| 状态 | Opening Session、Draft、冻结 Snapshot | 世界状态、历史、行动和回退 |
| 交付 | Resolved Opening Configuration 和 Receipt | 保存并推进 playable 状态 |
| LLM | 第一阶段不需要 AI 生成 | Director、候选项、叙事和工具写回 |
| 明确不做 | 时间、日程、经济、战斗、手机和长线事件 | 不重新定义已冻结的开局 |

第一阶段可以定义“要交给今后的运行期什么”，但不设计运行期如何持续结算。

## 4. 术语和职责

| 名称 | 职责 |
|---|---|
| Card Declaration | 卡片在 `data.extensions` 中声明共享开局能力和 Profile |
| Opening Profile | 声明本卡的开局字段、模块选择、资料来源和初始条件映射；第一阶段为纯数据，不执行任意代码 |
| Module Catalog | 插件提供的受信任模块 ID、参数 Schema 和校验规则 |
| Opening Session | 一局开局的持久化身份、状态和并发 revision |
| Draft | 玩家尚未冻结的开局选择 |
| Resolved Opening Configuration | 服务端根据 Draft 和受信任定义生成的完整开局配置 |
| Opening Consumer | 第一阶段的最小接收器：验证并持久化 Resolved Opening Configuration，建立最小 ready 状态 |
| Receipt | 证明某一份冻结配置已被 Consumer 接收的权威记录 |
| Playable Runtime | 第二阶段维护持续游戏状态和历史的部分 |

Profile 可以由卡片提供声明式数据，但只能引用插件支持的字段类型、模块 ID 和映射语法。卡内数据不能注册 JavaScript、Renderer、网络请求或任意可执行逻辑。

## 5. 第一阶段用户路径

1. 玩家导入一张已声明共享开局能力的程序式人物卡。
2. 玩家开始该卡的新局。
3. 卡片通过共享 GameMode 声明进入 `dsht-program-card:opening`。
4. 插件读取当前卡、卡片 revision、Profile 和可用世界书。
5. 通用首屏显示这张卡真正影响剧情的选择，而不是固定的生活模拟数值。
6. 玩家填写字段、选择模块与资料，保存 Draft。
7. 玩家确认后，服务端校验并冻结 Snapshot。
8. 最小 Opening Consumer 接收配置，返回 Receipt。
9. 刷新或重启后，同一局读取同一份冻结配置和 Receipt，不重复消费。
10. 完整游戏运行期由第二阶段接入；不属于本阶段完成条件。

普通人物卡、未启用插件、未声明能力或声明不兼容时，不显示本入口，继续使用宿主原有流程。

## 6. 第一阶段完成的定义

第一阶段完成必须同时满足：

- 两张结构不同的合成卡通过同一个插件、同一个 GameMode 和同一套通用 UI 完成开局；
- 两张卡具有不同字段、不同模块和不同初始条件，而不是同一张卡改名字；
- Draft 可保存、恢复、冲突检测和取消；
- 冻结配置具有稳定摘要，并绑定卡片 revision、Profile/模块版本和来源；
- 最小 Consumer 只接收冻结配置，不允许浏览器直接写入；
- 同一配置重复提交不会重复消费；
- 刷新、进程重启和同一局重入后仍能读取同一 Receipt；
- 生产包中没有任何卡片名称、题材常量、Profile 专用前端或真实卡正文；
- 第一阶段不注册持续游玩所需的 Director、候选项和长线状态机。

“页面能打开”“表单能提交”“测试数量增加”均不能单独证明完成。

## 7. 4A：确定第一阶段边界与契约

### 目标

批准“共享开局入口 + 声明式 Profile + 最小 Consumer”的产品边界，形成后续实现可以独立执行的契约。

### 工作项

1. **入口**
   - 使用共享 GameMode 的首屏作为统一开局页面；
   - 卡片通过 `data.extensions.dsh_tavern.gameMode = "dsht-program-card:opening"` 进入；
   - 玩家自行选择是否需要开局设定，再检索、抓取并解析明确选择的内容（由 `0004` 修订）；
   - 卡片同时声明宿主 `openingSetup` 时阻止双表单，并给出可读诊断。

2. **卡片声明**
   - 定义 `dsht_program_card` 的新版本或兼容扩展；
   - 声明支持的 Opening Profile、模块和 Consumer 契约版本；
   - 声明不产生可执行 Profile 代码；
   - 校验重复 Profile、未知模块、错误版本和缺失契约。

3. **Profile 与模块**
   - Profile 只描述字段、模块选择、资料来源和初始条件映射；
   - 插件拥有受支持的字段类型和模块 ID；
   - 第一阶段不允许 Profile 自带完整 Renderer；
   - 模块只定义参数和校验，不拥有独立页面。

4. **开局流程**
   - 固定“卡片信息 → 世界来源 → 开局字段 → 模块/资料 → 审核 → 冻结”顺序；
   - 明确哪些字段可留空，哪些选择会阻止继续；
   - 明确卡片 revision 或来源变化时的失效规则。

5. **资料**
   - 第一阶段只读取当前卡内嵌世界书和宿主已绑定的独立世界书；
   - 记录来源 ID、revision、标题和所选条目；
   - 不接素材库、外部文档、网络抓取或模型分析。

6. **冻结与消费**
   - 定义 Resolved Opening Configuration 的稳定结构；
   - 定义最小 Consumer 的输入、输出和最小 ready 状态；
   - 定义 Receipt 必须绑定的身份、摘要和版本；
   - 定义重复提交、刷新、重启和失败恢复。

7. **安全与权限**
   - 浏览器只能提交 Draft；
   - 冻结、消费和 Receipt 由宿主侧生成；
   - 卡片文本不能成为可执行代码；
   - 不把真实卡正文、世界书正文、密钥或模型日志写入公开测试资产。

8. **验收矩阵**
   - 卡片 A：身份/关系/起点类字段；
   - 卡片 B：路线/模块/资源类字段；
   - 至少一张脱敏真实卡冒烟；
   - 未声明卡、坏声明、缺模块、卡更新和并发写入均失败关闭。

### 推荐决策

- 逐卡关联作为单卡总入口；插件入口仍在插件层级，不单独置顶启动分组；
- 第一阶段使用一套通用 Schema Renderer；
- Profile 不提供完整自定义工作台；
- 第一阶段终点是“冻结 Snapshot + Consumer Receipt”，不是 `playable`；
- 第一阶段不使用 AI 生成开局候选；
- `journey-minimal` 降级为最小开局/消费基线，`ordinary-life` 的完整可玩引擎不进入第一阶段验收。

### 产出

- 产品边界决策记录；
- 卡片声明与 Profile/模块契约；
- 入口和用户路径说明；
- Resolved Opening Configuration 与 Receipt 契约；
- 第一阶段非目标清单；
- 多卡验收矩阵。

### 门禁

项目所有者批准上述边界前，不开始 4B 编码。

## 8. 4B：实现共享入口与通用开局编排

### 工作项

- 建立唯一共享插件和唯一 `dsht-program-card:opening` GameMode；
- 从当前 `gameId` 读取绑定卡、revision、Profile 和资料目录；
- 恢复逐卡关联：玩家显式关联后，当前会话输入区才显示进入通用开局的入口；
- 未关联卡、未声明卡和插件停用状态继续走宿主原流程；
- 实现通用首屏、动态字段、条件显示和分组；
- 复用 Opening Session、Draft revision、保存恢复和冲突保护；
- 实现卡片 A/B 的声明式 Profile，不增加 Profile 专用前端；
- 增加未启用、未声明、坏声明、卡变化和重复入口的失败关闭测试。

### 完成门禁

同一个插件只改卡片声明，就能为两张结构不同的卡显示不同开局字段，并完成 Draft 保存与恢复。

### 当前完成情况

- 已建立唯一共享 `opening` GameMode 和 `dsht-program-card:opening` Provider key；
- 已实现 Card Declaration v2、模块目录、字段条件、默认值和 binding；
- 已实现 Opening Session、Profile 选择、Draft 保存与恢复；
- 已用 Card A/B 验证同一运行时、同一入口和同一通用 UI；
- 已恢复逐卡关联作为单卡总入口，只保存 `cardId / name / revision`；
- 已确认“通用开局”归入宿主插件分组，不注册独立启动分组；
- 已覆盖无 marker、双表单、卡片变化和并发 revision；
- 4E 候选构建已切换到声明式运行期，并完成隔离安装与发布判定；包根开发入口仍未切换。

## 9. 4C：完成资料、模块与审核体验

### 工作项

- 读取并展示卡内嵌世界书和已绑定世界书；
- 支持按条目选择资料，保留来源、revision 和标题；
- 支持声明式模块参数及校验；
- 支持初始条件和实体的声明式填充；
- 实现审核页，显示最终选择、来源和缺失项；
- 处理空值、冲突、非法资料、版本失效和取消；
- 统一错误文案，不把内部路径、Owner 或宿主私有字段暴露给浏览器。

### 完成门禁

两张卡可以在同一套 UI 中完成不同资料与模块组合，刷新后恢复同一 Draft，卡片变化时阻止旧 Draft 继续冻结。

### 当前完成情况

- 已接入卡内嵌世界书和宿主绑定世界书的来源目录；
- 已实现按来源展开、按条目多选，并在 Draft 中恢复同一选择；
- 浏览器只提交来源 ID 与条目 ID，服务端重新读取并生成 revision、摘要和条目证据；
- 已实现填写设定、基础资料和审核三个页内步骤；
- 必需资料缺失时阻止保存，并在审核页列出缺失项；
- 资料目录、条目读取、必需资料、重名提示和来源证据均有自动化测试；
- 已在 4E 隔离 DSH 中完成卡内嵌世界书、必需条目、Draft 恢复和来源变化失败关闭验收。

## 10. 4D：冻结、最小消费与重入

### 工作项

- 服务端从 Draft 重建 Resolved Opening Configuration；
- 生成规范化摘要并冻结 Snapshot；
- 最小 Consumer 验证卡片 revision、Profile/模块版本、来源和摘要；
- Consumer 建立最小 ready 状态并返回 Receipt；
- 对重复提交、并发提交、超时和结果不确定执行幂等恢复；
- 刷新、进程重启、禁用和重新启用后读取同一结果；
- 明确第一阶段结束状态，不注册持续游玩状态机、Director 或候选项。

### 完成门禁

同一冻结配置最多被消费一次；重复操作返回原 Receipt；任何失败都不会显示为成功，也不会写入半初始化状态。

### 当前完成情况

- 服务端从已保存 Draft 严格重建 Resolved Opening Configuration；
- 冻结前重新读取所选世界书，来源 revision、摘要或条目变化时失败关闭；
- Snapshot、配置 Digest 和 resolved revision 由服务端生成并持久化；
- Consumer Request 在调用 Consumer 前写入 Repository；
- 最小 Consumer 只确认配置已被接收，不建立 playable 状态；
- `opening_ready` Receipt 绑定 Session、Request、Snapshot、Target、Profile 和 Consumer；
- Consumer 异常进入 `outcome_unknown`，重试复用同一 Request；
- 重复消费返回同一 Receipt，进程重启后不重新消费；
- 已在 4E 隔离 DSH 中补齐冻结、消费、Receipt、刷新和进程重启重入证据。

## 11. 4E：隔离验收与第一阶段发布判定

### 工作项

- 用两张结构不同的合成卡完成全路径；
- 用一张脱敏真实卡完成冒烟；
- 覆盖卡更新、资料变化、缺模块、坏 Profile、插件禁用和宿主原流程；
- 验证默认关闭、显式启用、失败关闭和用户可见错误；
- 生成可重复安装包、SHA-256、版本和依赖说明；
- 在隔离 DSH 完成安装、刷新、重启、禁用和卸载回滚；
- 冷备份主隔离环境后安装候选包，再做最终验收；
- 审计真实卡正文、世界书正文、密钥、模型日志和本地路径。

### 发布门禁

只有全部项目通过，才能将版本标记为第一阶段 production release；否则保持 test-only、RC 或 technical preview。

第一阶段发布不得宣称：

- 已具备持续游玩能力；
- 已完成时间、日程、经济、战斗或长线剧情；
- 某个测试 Profile 是生产内容；
- `openingSetup v2` 已替代本产品的 Draft/Snapshot 业务模型。

### 当前完成情况

- 已生成 `dsht-program-card@0.1.0-rc.1` 技术预览候选包，固定 ZIP SHA-256、package Digest、来源提交和 `publishable: false`；
- 已在 DSH Tavern 3.6.0 / DSH 0.2.2-rc.5 隔离宿主中通过 Web UI 完成安装、刷新、禁用、卸载、重装和进程重启；
- Card A 已完成条件字段、Draft、审核、冻结、消费、`opening_ready` Receipt 和重启保留全路径；
- Card B 已完成必需世界书、条目选择、Draft 恢复，以及卡片变化和世界书变化失败关闭；
- 脱敏真实卡已完成结构冒烟，旧卡未声明入口时显示中文失败关闭；
- 默认关闭、显式启用、设置持久化和共享入口恢复通过；
- 完整检查通过：505 项 Node 核心测试、51 项 fixture 测试和 222 项 Python 契约测试；
- 发布判定为 `technical-preview`，不宣称 production、持续游玩或逐卡独立世界书完整支持。

执行证据、已知限制和后续自动化测试入口见 [`acceptance/4e-isolated-acceptance.md`](../acceptance/4e-isolated-acceptance.md)。

## 12. 与上一版 4A–4E 的变化

### 12.1 总览

| 项目 | 上一版 | 本版 |
|---|---|---|
| 产品范围 | 通用开局 + Profile/模块 + 初始化 + 可能进入 playable | 通用开局 + 最小 Consumer + Receipt，不进入 playable |
| 主入口 | 插件启用、逐卡关联、从会话入口打开 | 逐卡关联作为单卡总入口；关联后从会话入口进入统一开局页面 |
| Profile | 可带 Runtime Builder、Playable Engine、Projector 和自定义 Renderer | 第一阶段只保留声明式字段、模块和映射 |
| 前端 | 通用 Stage 1，同时允许 Profile Renderer 扩展 | 只有一套通用 Schema Renderer |
| Catalog | 产品包拥有受信任 Profile Catalog | 插件拥有模块/字段能力目录；卡片可提供经校验的声明式 Profile |
| Adapter | 目标卡/运行期注册 Adapter Manifest | Runtime Adapter/Manifest 延后到第二阶段；第一阶段只有最小 Consumer |
| Receipt | playable 状态与 Receipt 一起作为成功证据 | 只证明冻结配置已被最小 Consumer 接收 |
| 夹具 | `ordinary-life` 和 `journey-minimal` 均包含较完整可玩链路 | `journey-minimal` 收敛为开局/消费基线；`ordinary-life` 完整引擎移出第一阶段 |
| 4B | 建立 Profile Catalog、模块注册、Renderer 扩展点并接 playable | 建立共享入口、声明式 Profile 和通用 UI，不接 playable |
| 4C | 初始化 Request、目标运行期接收和 Receipt | 资料、模块、审核与 Draft 体验；冻结在 4D 完成 |
| 4D | 生产发行与安装回滚 | 冻结、消费、Receipt、幂等和重入；发行移到 4E |
| 4E | 第一阶段发布判定 | 隔离验收与发布判定，覆盖完整安装/卸载 |

### 12.2 保留的旧设计

- 一个插件承载多个 Profile；
- 卡片能力声明与精确版本；
- Opening Session、Draft、Snapshot、revision 和并发冲突处理；
- 服务端权威、浏览器投影和 fail-closed；
- 冻结配置、最小交付、Receipt 和可恢复初始化；
- 资料来源与卡片 revision 绑定；
- 不把真实卡内容合入生产包。

### 12.3 明确移出第一阶段

- Playable Engine、Projector 和长线状态机；
- Director、候选项 Agent 和程序式工具写回；
- 时间、日程、地图、经济、物品、手机和剧情阶段；
- 每张卡复制 `index.mjs`、`client.js` 和完整 GameMode；
- Profile 自定义完整 Renderer；
- `ordinary-life` 的完整可玩链路；
- Runtime Adapter Manifest 作为第一阶段必需合同；
- AI 生成开局候选、外部资料抓取和素材库接入。

### 12.4 变更原因

上一版已经看见了旧仓库的正确问题，但没有真正收窄产品：

- 继续保留 Profile 可执行运行期，等于在插件内部维持多套游戏；
- 继续保留 Profile Renderer，等于保留“每卡一套前端”的入口；
- 把 playable Receipt 当作第一阶段完成条件，会把长线玩法重新拉回范围；
- 逐卡关联必须停留在插件层，只记录卡片身份和 revision，不复制人物卡或世界书内容；
- 关联不能被实现为自动接管所有兼容卡，也不能单独置顶成启动分组；
- 多套测试 Profile 同时覆盖完整游玩，导致验收面远大于第一阶段产品。

本版保留旧仓库的信任边界和交付原则，但把扩展面从“可执行游戏包”收窄为“声明式开局数据 + 受信任模块目录 + 最小 Consumer”。
