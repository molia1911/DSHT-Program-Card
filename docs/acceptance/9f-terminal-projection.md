# 9F Runtime 受控终端投影验收

- 阶段：9F 终端通讯只读投影契约
- 日期：2026-12-15
- 候选：`dsht-program-card@0.1.0-rc.65`
- 判定：`technical-preview`；契约与服务端/前端校验已实现，生产装配未内置第三方数据源
- 相关决策：[`0014-runtime-book-workspace.md`](../decisions/0014-runtime-book-workspace.md)

## 1. 设计与边界

- 终端通讯投影是运行时派生的**只读显示层**，不是 Release payload，也不写入 Program Session、
  Runtime sidecar、State Digest、回合历史或模型 Prompt；
- 只有受信任的服务端装配可以注入 `terminalProjector`；浏览器不能提交或篡改投影；
- 没有注入 projector 时返回 `terminalProjectionStatus: "undeclared"` 与
  `terminalProjection: null`，前端继续显示“尚未声明通讯投影”；
- projector 抛错、返回非法数据或超限时降级为 `terminalProjectionStatus: "unavailable"` 与
  `terminalProjection: null`，不伪造消息，也不影响已经提交的 Runtime 回合；
- 通用 Runtime 终端不提供发送入口，不建立插件内消息库，也不把第三方 GameMode 自定义 UI
  伪装成通用终端。

## 2. 机器契约

新增 [`dsht-runtime-terminal-projection-v1.schema.json`](../../schemas/flyleaf-runtime-terminal-projection-v1.schema.json) 与服务端校验器
`runtime-terminal-projection.mjs`：

```json
{
  "schemaVersion": 1,
  "contacts": [
    { "contactId": "contact-1", "displayName": "旧友" }
  ],
  "messages": [
    {
      "messageId": "message-1",
      "contactId": "contact-1",
      "direction": "incoming",
      "text": "今晚别走远。",
      "time": "22:10",
      "turn": 1
    }
  ]
}
```

限制：

- `contacts` 最多 16 项，`messages` 最多 32 项，整体不超过 128 KiB；
- `contactId` / `messageId` 为受限标识符，数组内唯一，消息必须引用已声明联系人；
- `direction` 只允许 `incoming` 或 `outgoing`；`time` 可选、最多 40 字符；`turn` 可选、必须为
  非负安全整数；
- 文本拒绝控制字符与 `<` / `>`，不接受 HTML、CSS、链接、图片、脚本或未知字段；正文允许换行；
- 无投影时字段为 `terminalProjection: null` 且状态为 `undeclared`；空通讯录/空消息是合法的
  `available` 投影，用于区分“已声明但暂无记录”。

## 3. Runtime 接入

- `createSceneRuntimeService` 接受可选、仅服务端使用的 `terminalProjector`；`createOpeningSetupGate`
  透传该注入点，生产默认值为 `null`；
- `initialize`、`read` 与 `advance` 在权威状态保存后统一生成投影；
- 投影不进入 `runtime`、`programSession`、Storage sidecar、`stateDigest` 或 narrator prompt；
- 同一 `gameId` 的投影按该局权威状态生成，不使用跨对局全局缓存。

## 4. 终端 UI

`opening-flow-view.mjs` 在客户端再次执行严格校验，仅接受合法投影：

- `undeclared`：保留“尚未声明通讯投影”空态；
- `unavailable`：显示“通讯投影暂不可用”，保持失败关闭；
- `available` 且空消息：显示“暂无通讯记录”；
- `available` 且有消息：只读展示通讯录、联系人名、来信/发信方向、正文、可选时间与回合；
- 所有文本均经 React 文本节点渲染，不启用任意 HTML；终端内没有输入框、文本域或发送按钮。

## 5. 自动化验证

- `runtime-terminal-projection.test.mjs`：合法/空投影、未知字段、重复 ID、悬空联系人、非法方向、
  非法时间/回合、数量上限、控制字符与可执行标记拒绝；
- `scene-runtime.test.mjs`：无 projector 的 `undeclared`、合法消息在 `initialize/read/advance` 中
  只读投影、不进入 sidecar/state/prompt、projector 失败时 `advance` 仍成功提交回合并降级为
  `unavailable`；
- `opening-flow-view.test.mjs`：真实消息、空投影与不可用三态，无输入框/发送按钮/脚本节点，
  非法投影在 Runtime 读取阶段失败关闭且不渲染原始内容。

## 6. 边界与后续

- 本轮实现的是契约、校验、Runtime 与通用终端接入；候选装配没有内置第三方通讯数据源，
  也没有为 Linwei、Newport、Genshin、Pokemon 等第三方卡接入真实 Adapter；
- 真实第三方 Adapter 后续若需要向通用终端提供通讯投影，必须先实现显式能力声明与受信任的
  服务端读回，再通过 `terminalProjector` 注入；不得用客户端数据或 Release 静态字段伪造；
- 终端投影不证明第三方兼容，也不替代宿主 `gameModeHandoff` 的读回证明。
