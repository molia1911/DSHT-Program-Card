# 通用开局第一阶段契约

> 状态：4A 已批准；4B–4E 实现与隔离验收完成
> 适用版本：卡片声明 v2、Opening Configuration v2、Request/Receipt v1
> 机器协议：`schemas/flyleaf-opening-*.schema.json`

## 1. 范围

本契约定义一个共享插件如何为不同的程序式人物卡提供统一开局入口、保存 Draft、冻结配置并把配置交给最小 Consumer。

它不定义持续游玩、模型调用、行动循环、时间推进或运行期状态机。

## 2. 入口

卡片通过宿主 GameMode 声明进入：

```text
data.extensions.dsh_tavern.gameMode = "flyleaf-workbench:opening"
```

同一个共享 GameMode 从 `gameId` 读取当前绑定卡。插件不得用卡片名称、路径前缀或题材分支选择实现。

开局 Session 与 `gameId` 一一绑定。一个已冻结 Session 不能转移到另一局或另一张卡。

## 3. 卡片声明

卡片在 `data.extensions.flyleaf_workbench` 中声明：

- 协议版本 `schemaVersion: 2`；
- 类型 `kind: "program-driven-card"`；
- 最小 Consumer 身份；
- 一个或多个声明式 Opening Profile。

不得声明：

- JavaScript 模块或入口；
- Renderer、HTML 模板或 CSS；
- Provider、Adapter 或运行期代码；
- 网络地址；
- 任意可执行回调。

结构不符合 Schema、Profile ID 重复、字段类型未知或模块未知时，整张卡 fail closed。

## 4. Opening Profile

Profile 是“这张卡如何设置开局”的声明，不是可执行扩展包。

### 4.1 身份

- `id`：小写稳定标识；
- `version`：精确 SemVer；
- `title`、`intro`：玩家可见说明；
- 同一卡片内 Profile ID 必须唯一。

第一阶段不按 SemVer 范围自动升级，必须精确匹配。

### 4.2 字段

支持以下字段：

| 类型 | 用途 | 关键约束 |
|---|---|---|
| `name` | 本局玩家称呼 | 每个 Profile 至多一个，不能为空 |
| `text` | 文本与短描述 | 有长度上限 |
| `choice` | 单项选择 | 选项值唯一 |
| `multi` | 多项选择 | 支持 `min`/`max` |
| `slider` | 数值 | `min`、`max`、`step` |
| `toggle` | 布尔开关 | 默认关闭 |
| `note` | 纯展示 | 不进入配置值 |
| `group` | 分组标题 | 可声明属性点预算 |

约束：

- 字段 `key` 在 Profile 内唯一；
- `choice`/`multi` 的每个选项对象必须显式提供稳定 `value`，选项值不得重复；
- `when` 只能引用前面的字段；
- 被隐藏字段不进入配置；
- `note`、`group` 不产生值；
- 字段值只能是 JSON 标量或 JSON 数组；
- 不接受 HTML、脚本、表达式、URL 或远程资源。

### 4.3 模块

Profile 分别声明必需模块和可选模块：

- 模块 ID 必须存在于插件拥有的受信任模块目录；
- 必需模块自动启用，不能由玩家关闭；
- 可选模块可以在兼容集合内选择；
- 必需和可选集合不得重叠；
- 未知模块、版本不支持或缺少参数校验都阻止继续；
- 模块只提供参数 Schema、规范化与校验，不拥有独立 UI。

冻结配置中的模块数据键必须与启用模块集合完全一致。

### 4.4 资料策略

Profile 声明 `sourceSelection`：

- `none`：不选择世界书条目；
- `optional`：默认可不选；
- `required`：至少要选择一条可用资料。

第一阶段资料仅来自：

- 当前卡内嵌世界书；
- 宿主已绑定到当前卡的独立世界书。

来源记录至少包括 `sourceId`、`kind`、revision 和所选条目引用。内容或 revision 在冻结前变化时，Draft 失效。

### 4.5 初始条件

Profile 可以声明 JSON 形式的初始条件默认值。字段通过受控 binding 写入：

- `values`：仅参与配置，不映射到运行期字段；
- `modules.<moduleId>`：写入指定模块数据；
- `initialConditions.<path>`：写入 Profile 初始条件。

路径只能使用点分段标识，不允许原型键、函数、数组索引表达式或代码执行。

## 5. Opening Session

生命周期：

```text
created
  → editing
  → frozen
  → consuming
  → ready
```

另有：

- `cancelled`：玩家明确取消；
- `stale`：卡片或资料在冻结前变化；
- `outcome_unknown`：消费请求结果不确定，等待 reconciliation。

规则：

- 一个 `gameId` 只有一个活动 Session；
- Draft 每次写入必须带期望 revision；
- 只有已保存 Draft 才能冻结；
- Snapshot 一旦冻结不可修改；
- 冻结 Snapshot 绑定卡片 revision、Profile、模块集合、来源和规范化 Digest；
- 卡片或资料在冻结后变化时，禁止首次消费；已 ready 的历史不被静默改写；
- 同一局刷新或重启读取原 Session，不重新创建。

## 6. Resolved Opening Configuration

冻结配置是服务端从 Draft 和受信任 Profile/模块定义重建的完整 JSON 文档，包含：

- 契约版本；
- Session、Draft 与 revision 身份；
- 目标卡 ID 和 revision；
- Profile 精确 ID/version；
- Consumer 精确 ID/version；
- 玩家字段值；
- 启用模块及模块数据；
- 资料证据；
- 初始条件。

它不包含：

- Provider 或 Adapter 注册声明；
- 浏览器提交的成功状态；
- 运行期实体 ID；
- 模型输出；
- 持续游玩状态；
- `playable` Receipt。

配置按规范化 JSON 计算 SHA-256 Digest。Digest 必须由服务端从冻结 Snapshot 重建后核对，不能信任浏览器值。

## 7. Opening Request

Request 只包含身份和幂等关联：

- `kind: "consume-opening-configuration"`；
- Session、Request、Snapshot 和 Draft 身份；
- resolved revision；
- resolver version；
- resolved Digest。

Request 不携带卡片正文、字段正文、模块正文、世界书正文或初始条件。Consumer 必须从宿主侧持久化状态重建并重新校验。

## 8. Opening Consumer

第一阶段 Consumer 固定为受信任的插件内最小 Consumer：

- 验证 Request 与当前 Session/Snapshot；
- 重建并校验配置与 Digest；
- 核对卡片 revision、Profile、模块和来源；
- 在一次持久化操作中写入最小 ready 状态；
- 返回 Receipt；
- 不调用模型，不创建长线历史，不注册 Director 或候选项。

最小 ready 状态至少包含：

- Session、Snapshot 和 Request 身份；
- Profile 与 Consumer 版本；
- 启用模块；
- 规范化 ready-state Digest。

## 9. Receipt

Receipt 必须绑定：

- `phase: "opening_ready"`；
- Session、Request、Snapshot 和 resolved revision；
- resolved Digest；
- 目标卡 ID 和 revision；
- Profile 与 Consumer 版本；
- 启用模块；
- ready-state Digest；
- 消费时间。

Receipt 只证明冻结配置被最小 Consumer 接收，不证明：

- 已进入 playable；
- 已完成开场正文；
- 已建立时间、日程、经济或剧情状态；
- 已具备持续交互能力。

## 10. 语义校验门禁

JSON Schema 只校验结构和值域。4B 的服务端实现必须在冻结和消费前执行以下跨字段校验，不能把 Schema 通过当作业务有效：

- Profile ID、字段 key 在同一作用域内唯一，每个 Profile 至多一个 `name` 字段；
- `choice`/`multi` 的选项值唯一，`default` 与字段类型的值域一致；
- `when` 只引用前面且会产生值的字段，隐藏字段不产生配置值；
- `module` binding 只能引用当前 Profile 已启用或可选的模块，不能写入保留键；
- `sourceSelection: "required"` 时至少选择一个有效来源和条目；
- Configuration 的 `modules.data` 键集合与 `modules.enabled` 完全一致；
- `values` 只包含可见、会产值的字段，不包含 `note`、`group` 或隐藏字段；
- Request 必须绑定当前 Session、已保存 Draft、冻结 Snapshot 和 resolved revision；
- Receipt 必须重新核对完整配置摘要、ready-state 摘要、卡片 revision、Profile、Consumer 和模块集合；
- 卡片或来源在冻结、首次消费期间发生变化时，整个操作失败关闭，不产生成功 Receipt。

上述规则需要有独立的语义校验测试；只验证 JSON Schema 不足以完成 4D 门禁。

## 11. 幂等与失败

- 同一 Request 重复提交返回原 Receipt；
- 同一 Request ID 携带不同 Digest 必须冲突；
- 不同 Request 针对同一 Snapshot 不得重复消费；
- 冻结失败、Consumer 不可用或状态提交失败不得返回成功 Receipt；
- 结果不确定时进入 `outcome_unknown`，只允许按原 Request 核对；
- 浏览器刷新、进程重启和插件重新启用后必须恢复同一 Session/Snapshot/Receipt；
- 卡片、资料或模块版本变化不得通过自动修补继续旧 Snapshot。

## 12. 明确边界

以下能力不属于本契约：

- LLM 生成开场或候选；
- Director、候选 Agent 和工具写回；
- 持续叙事历史；
- 时间、日程、地图、经济、物品、手机和剧情阶段；
- Profile 自定义 Renderer；
- Adapter Manifest；
- 第三方可执行模块；
- 外部资料导入或素材库绑定。

第二阶段可以建立新的运行期契约，但不得重新定义或绕过已经冻结的第一阶段 Snapshot。
