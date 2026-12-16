# 通用开局工作台实现

- 状态：4B–4E 实现与隔离 DSH 验收完成，发布等级为 `technical-preview`
- 日期：2026-12-12
- 范围：共享入口、声明式 Profile、通用字段 UI、Opening Session/Draft、资料与审核、冻结/消费/Receipt

## 1. 入口映射

| 层 | 标识 |
|---|---|
| 卡片 opt-in | `data.extensions.dsh_tavern.gameMode = "dsht-program-card:opening"` |
| GameMode name | `opening` |
| Provider key | `dsht-program-card:opening` |
| 包身份 | `dsht-program-card` |

DSH 的 Provider name 不允许冒号，因此卡片 marker 和 Provider key 使用完整 `dsht-program-card:opening`，实际 GameMode name 为 `opening`。

## 2. 服务端组成

| 模块 | 职责 |
|---|---|
| `opening/card-reader.mjs` | 读取 DSH 绑定卡、revision 和两份 extension；拒绝无 marker、双表单和读取期间变更 |
| `opening/declaration.mjs` | 校验 Card Declaration v2、Profile、字段、默认值、条件、模块和 binding |
| `opening/module-catalog.mjs` | 插件拥有的受信任模块目录 |
| `opening/field-engine.mjs` | 条件显示、默认值、字段校验、模块选择和 binding 写入 |
| `opening/materials.mjs` | 校验浏览器来源选择，重新读取世界书并生成权威 revision、摘要和条目证据 |
| `opening/completion.mjs` | 从已保存 Draft 重建配置、计算 Digest、生成 Request 和 Receipt |
| `opening/consumer.mjs` | 第一阶段最小 Consumer，只验证冻结配置并返回确定性 ready 摘要 |
| `opening/session-service.mjs` | 创建/恢复 Session、选择 Profile、保存 Draft、卡片变化失效 |
| `opening/host-handlers.mjs` | 只暴露 read、selectProfile、saveDraft、freeze、consume、listMaterials、readMaterial |
| `opening/provider.mjs` | 唯一共享 GameMode 的 create/advance/project |
| `opening/gate.mjs` | 技术预览中的全局启停设置；未实现获批的逐条目管理模型 |
| `opening/runtime.mjs` | 组合 Card Reader、Repository、Service、Host RPC 和 Provider |

浏览器不能提交 Profile、enabled module 集合、卡片 revision 或权威摘要。服务端只接收字段值、可选模块选择和来源引用，并从 Session 中的声明快照重建 Draft。

## 3. 客户端组成

| 模块 | 职责 |
|---|---|
| `client/opening-workspace-controller.mjs` | 七个窄 Host RPC 调用和状态校验 |
| `client/opening-workspace-view.mjs` | 唯一通用 Schema Renderer，含填写、资料、审核和 opening_ready 回执 |
| `client/opening-workspace-client.mjs` | 全局设置面板和 GameMode view 注册 |

字段类型 `name`、`text`、`choice`、`multi`、`slider`、`toggle`、`note`、`group` 共用一套 React 渲染，不存在 Profile 专属工作台。

## 4. Session 与 Draft

新 Session 使用独立契约：

```text
dsht.opening-session v2
```

它与旧 v1 Profile/Catalog/Adapter Session 不混用。Session 保存：

- 规范化后的卡片声明快照；
- 卡片 ID、revision 和声明 SHA-256；
- Profile 引用；
- Draft 引用；
- 最小 Runtime Link。

Draft 保存：

- 字段值；
- 可选模块选择；
- 服务端计算后的 enabled modules；
- 模块数据；
- 初始条件；
- 来源引用。

卡片 revision 或声明 fingerprint 变化时，读操作返回 `stale` 只读投影；Profile 选择和 Draft 写入被拒绝。

## 5. 冻结与最小消费

冻结与消费均从服务器已持久化状态重建，不信任浏览器提交：

```text
saved Draft
  → strict field/module normalization
  → re-read selected worldbooks
  → Resolved Opening Configuration v2
  → SHA-256 Digest + frozen Snapshot
  → durable Consumer Request
  → minimal Consumer
  → opening_ready Receipt
```

- 浏览器只发送 `gameId`、`openingSessionId` 和期望 Repository revision；
- Configuration、Snapshot、Digest、Request 和 Receipt 全部由服务端生成；
- 冻结前，来源 revision、payload digest 或条目证据变化会阻止冻结；
- Request 在 Consumer 执行前持久化；
- Consumer 异常时 Session 进入 `outcome_unknown`，重试复用同一 Request；
- 重复消费返回同一 Receipt，新 request ID 不能替换已冻结 Snapshot 的请求；
- `ready` 是历史状态，卡片之后变化不会静默改写既有 Receipt；
- 最小 Consumer 不创建 playable 状态，也不推进持续游玩。

## 6. 当前边界

已实现：

- 卡片 marker 准入；
- 声明式 Profile；
- 条件字段和默认值；
- 必需/可选模块；
- Session 创建、恢复和并发 revision；
- Draft 保存与刷新恢复；
- 卡内嵌与宿主绑定世界书目录；
- 按来源和条目选择资料，保存后恢复同一选择；
- 服务端重新读取来源并记录 revision、摘要与条目证据；
- 必需资料缺失时阻止保存；
- 填写、资料和审核三页统一工作台；
- 服务端严格重建配置并冻结 Snapshot；
- Consumer Request 在调用 Consumer 前持久化；
- 最小 Consumer 返回 `opening_ready` Receipt；
- 重复提交返回同一回执，异常结果使用原 Request 重试；
- 进程重启后读取同一 Receipt，不重新消费；
- Card A/B 同运行时验证；
- 技术预览使用全局启停，尚未提供玩家选择的检索、抓取、AI 解析与转译入口。

后续工作：

- 按 `0004` 实现玩家选择的检索、抓取、手动 AI 解析和程序式转译；
- 不建立第二套人物卡或世界书库，也不把完整资料复制进开局记录；
- 让世界背景、人物卡和世界书资料在解析与转译中联动；
- 收集产品所有者的视觉、交互和本地模型实玩反馈；
- 评估开局之后的 CLI 自动化游玩回归；
- 收敛包根旧 v1 开发入口与技术预览候选使用的声明式运行期；
- 在 production Profile、License、Catalog、干净构建和升级/回滚策略获批后再决定正式发布。

新的声明式插件工厂和浏览器 bundle 生成器已经提供；技术预览候选构建使用声明式运行期，包根开发入口仍保留旧验收路径。
