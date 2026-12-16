# [Feature] 为 GameMode 增加受控的跨插件初始化与读回交接契约

> 类型：功能增加
> 宿主变更级别：L3（新增受控的跨插件 GameMode 初始化与读回接口）
> 上游状态：历史记录；已提交并在实现后关闭（#1960）

> **状态更新（2026-12-14）**：DSH Tavern `a540d1116a7e3f333fd3d194487e0d0fa66af0ab`
> 已实现受控交接 v1：`capabilities.gameModeHandoff = 1`，提供 `resolve / initialize /
> readback / reserve`。它仍不开放任意 `advance / project / view` 或原始 state 读写。
> 9D 已用显式 test-only 目标完成真实卡交接验收；真实第三方卡适配与正式发布属于 9G，
> 当前暂缓。下文保留为最初提出该能力需求时的历史说明。

> 适用宿主：DSH Tavern 3.6.0（`dsh-profile-tavern`，commit `0bf2c32fa6b2f38a30ffd0d3b470bc4573c356fc`）
> 相关能力：`ctx.tavern.gameMode()`、宿主内部 `gameModes`、`ctx.tavernUi.registerGameModeView()`
> 已核对：[插件接口总览（main，API v8 / tavernUi v13）](https://github.com/flizzywine/dsh-tavern/blob/main/presets/tavern/skills/tavern-plugin/references/plugin-api.md)

## 背景

DSH 生态里已经有多张独立的程序式人物卡，例如：

- [`flizzywine/dshcard-linwei`](https://github.com/flizzywine/dshcard-linwei)
- [`flizzywine/dshcard-newport-2038-engine`](https://github.com/flizzywine/dshcard-newport-2038-engine)
- [`weixinlll/dshcard-genshin`](https://github.com/weixinlll/dshcard-genshin)
- [`weixinlll/dshcard-pokemon`](https://github.com/weixinlll/dshcard-pokemon)

通用的 Opening / Studio 类插件（例如 DSHT Program Card）负责：

1. 分析人物卡和世界书，生成 Program Model；
2. 发布不可变 Release，并绑定到当前卡；
3. 配置并冻结本局起始包、开场白和变量/扩展值；
4. 把冻结后的起始包交给目标卡的引擎；
5. 读取目标引擎的接收证明，再让玩家继续游玩。

执行规则和运行状态应继续归目标卡自己的程序引擎（GameMode）。通用插件只负责生命周期、冻结、交接、读回和通用前端，不复制或重写目标引擎。

目前卡在这一步：**宿主允许插件注册自己的 GameMode，但没有公开接口让另一个插件把冻结起始包交给目标 GameMode 并读回证明。**

> **与 Tavern 接口边界的关系**
>
> 本请求不要求开放通用的正文、消息变量、MVU `stat_data` 或已有存档修改能力，也不要求跨插件任意调用/读写 GameMode。这里只询问是否可以为“目标 GameMode 主动声明、仅在首次启动时执行、由宿主中介”的初始化与读回提供一条窄契约；目标 GameMode 自己生成初始 state，调用方只拿只读读回证明。如果这仍属于 Tavern 明确不开放的核心/变量/存档接口范围，请直接拒绝；本插件会继续失败关闭，不绕过宿主边界。

## 当前宿主已有能力

宿主 3.6.0 已经具备 GameMode 托管框架：

- 插件通过 `ctx.tavern.gameMode({ name, title, version, create, advance, project })` 注册自己的 GameMode，注册 key 由宿主组装为 `<plugin-id>:<mode-name>`。见 [`plugin-api.js#L653`](https://github.com/flizzywine/dsh-tavern/blob/0bf2c32fa6b2f38a30ffd0d3b470bc4573c356fc/tavern-plugin/lib/plugin-api.js#L653)。
- 宿主内部通过 [`plugin-game-mode.js`](https://github.com/flizzywine/dsh-tavern/blob/0bf2c32fa6b2f38a30ffd0d3b470bc4573c356fc/tavern-plugin/lib/domain/plugin-game-mode.js#L15-L55) 管理每局 GameMode 状态、快照帧、revision、回退和执行超时。
- 宿主前端通过 `tavernUi.registerGameModeView()` 渲染当前 GameMode 所属插件的界面。
- 宿主官方文档也明确：规则与 UI 由人物卡维护，宿主只提供通用接口。见 [`plugin-api-game.md#L44`](https://github.com/flizzywine/dsh-tavern/blob/0bf2c32fa6b2f38a30ffd0d3b470bc4573c356fc/presets/tavern/skills/tavern-plugin/references/plugin-api-game.md#L44)。

## 当前缺口

### 1. 公共 API 只有注册，没有跨插件调用与读回

公开的 `ctx.tavern` 服务只有 `gameMode(input)` 注册入口，没有 `gameModes.view / execute / list` 一类方法，也没有跨插件初始化接口。宿主内部的 `gameModes` 只在宿主内部服务中使用，对外由宿主自己的 RPC / UI 调度：

- 公共 `service` 定义：[`plugin-api.js#L614`](https://github.com/flizzywine/dsh-tavern/blob/0bf2c32fa6b2f38a30ffd0d3b470bc4573c356fc/tavern-plugin/lib/plugin-api.js#L614)
- 内部返回对象包含 `gameModes`：[`plugin-api.js#L2515`](https://github.com/flizzywine/dsh-tavern/blob/0bf2c32fa6b2f38a30ffd0d3b470bc4573c356fc/tavern-plugin/lib/plugin-api.js#L2515)
- 仅宿主 RPC 暴露 `gameMode` 操作：[`rpc/plugins.js#L12-L22`](https://github.com/flizzywine/dsh-tavern/blob/0bf2c32fa6b2f38a30ffd0d3b470bc4573c356fc/tavern-plugin/lib/rpc/plugins.js#L12-L22)

因此另一个插件无法：

- 查询当前局目标卡有哪些可接收起始包的 GameMode 适配器；
- 调用目标 GameMode 用指定起始包初始化本局；
- 读回“目标引擎确实接收了这份快照”的结构化证明。

### 2. GameMode 启动入口不接收自定义起始包

宿主文档说明：

- 玩法大厅的 `start()` 当前不接收自定义开局参数；
- 服务端 `create()` 收到的 `input` 是 `null`。

见 [`plugin-api-ui.md#L15`](https://github.com/flizzywine/dsh-tavern/blob/0bf2c32fa6b2f38a30ffd0d3b470bc4573c356fc/presets/tavern/skills/tavern-plugin/references/plugin-api-ui.md#L15)。

即使目标 GameMode 的 `create({ input })` 签名里已经有 `input`，当前也没有受支持的宿主路径把外部冻结包传进去。

### 3. 四张真实卡的现状

| 卡 | 当前引擎/状态方式 | 是否接受外部起始包 |
|---|---|---|
| Linwei | `tavern.gameMode`，`async create()` 无参数，直接返回硬编码初态（[`plugin/index.mjs#L1726-L1735`](https://github.com/flizzywine/dshcard-linwei/blob/00d083e4039b05cb57a470c517feb3bd7ea3348c/plugin/index.mjs#L1726-L1735)） | 否 |
| Newport 2038 | `tavern.gameMode`，`async create()` 无参数，直接返回硬编码初态（[`plugin/index.mjs#L1027-L1039`](https://github.com/flizzywine/dshcard-newport-2038-engine/blob/a8a977658e323997ab72217eef06727420fe1772/plugin/index.mjs#L1027-L1039)） | 否 |
| Genshin | 不注册 GameMode，使用自己的 `readGameData/saveGameData` 和作者预置开场；`openingSetup` 仅是卡自己声明的宿主表单（[`plugin/index.mjs#L13-L35`](https://github.com/weixinlll/dshcard-genshin/blob/fcc2ce52255a783e1600b1136c4bff9f2bd0101b/plugin/index.mjs#L13-L35)） | 否，只有卡专用 handler |
| Pokemon | 不注册 GameMode，使用 MVU 的 `stat_data` 和卡内专用 handler / `setVariables`（[`pokemon-kanto/index.mjs#L27-L29`](https://github.com/weixinlll/dshcard-pokemon/blob/9f609fef7585f065542b8d3358231c0de231c962/pokemon-kanto/index.mjs#L27-L29)） | 否，只有卡专用创建/写入路由 |

这说明缺口不只是“某一张卡没写初始化参数”，而是宿主层也没有一个通用的、受控的交接契约。

## 为什么现有接口不能替代

- **`tavernUi.callHost` + `tavern.handle`**：浏览器侧可以按名字调用其他插件注册的 handler，见 [`plugin-api-ui.md#L209-L220`](https://github.com/flizzywine/dsh-tavern/blob/0bf2c32fa6b2f38a30ffd0d3b470bc4573c356fc/presets/tavern/skills/tavern-plugin/references/plugin-api-ui.md#L209-L220)。但这是插件自定义 RPC，不是 GameMode 契约；Linwei/Newport 没有 handler，Genshin/Pokemon 的 handler 也是各自 UI 专用，没有统一初始化/读回格式。
- **`openingSetup` v2**：它是人物卡自己声明的宿主开局表单，可以把字段映射到变量，但外部插件无法把冻结起始包自动注入这份表单，也不能据此获得目标引擎读回证明。
- **`setVariables`**：它替换消息变量（MVU 的 `stat_data`），不是 GameMode 状态初始化；对 Linwei/Newport 这类 GameMode 卡无效，也会绕过卡自己的结算规则。宿主文档也明确要求不要用 `setVariables` 模拟 MVU 结算。
- **`saveGameData` / `readGameData`**：按调用插件 owner 隔离，只能读写自己插件的数据，不能直接读写目标卡的状态。
- **消费方自建一个 GameMode 包装目标卡**：会复制或托管目标卡引擎逻辑，违背“规则和 UI 归目标卡维护”，也会产生两套状态主权。

## 期望的宿主改动

建议增加一个**显式 opt-in、宿主中介、只覆盖初始化与读回**的 GameMode Handoff 契约。它不是开放任意跨插件 GameMode 调用，而是让目标卡主动声明“我可以接收冻结起始包”。

初始化只允许发生在本局还没有目标 GameMode 状态时；已有对局不能被外部重新初始化或改写。宿主不向调用方暴露原始 state，也不提供通用的已有局状态修改接口。

接口名和数据形状可以由宿主决定；下面的草案只用于说明期望能力。

### 1. 目标卡插件：为 GameMode 声明 handoff 适配器

```js
ctx.tavern.gameMode({
  name: "roommate-gf",
  title: "同居女友",
  version: 1,
  create,
  advance,
  project,
  handoff: {
    contractVersion: 1,
    supports({ gameId, snapshot }) {
      // 只接受自己声明支持的人物卡/Schema/模块
      return { supported: true, reason: null };
    },
    async initialize({ gameId, snapshot, signal }) {
      // snapshot 对宿主保持不透明；目标引擎负责校验并映射成自己的初始 state
      return {
        state: createInitialStateFromSnapshot(snapshot),
        events: [],
        slotIds: ["protagonist", "scene", "variables"],
        unsupportedFields: [],
      };
    },
  },
});
```

这里：

- `handoff` 是可选能力；没有声明 `handoff` 的 GameMode 保持现有行为，拒绝任何外部初始化；
- `initialize` 返回目标引擎自己的权威初始 state，宿主负责校验、提交到该局 GameMode 文档并走正常的 `project/advance` 生命周期；
- 快照是一个带 `snapshotDigest` 的不透明 JSON，不要求宿主理解消费方的 Opening/Program Model 细节；
- 目标卡实现自己的 `supports`，因此旧卡不需要被自动修改或强行接管。

### 2. 消费方插件：由宿主中介调用并读回

```js
const resolved = await ctx.tavern.gameModeHandoff.resolve({ gameId });
// { supported, reason, gameModeKey, engine, adapter }

const accepted = await ctx.tavern.gameModeHandoff.initialize({
  gameId,
  gameModeKey: resolved.gameModeKey,
  snapshot: {
    schemaVersion: 1,
    snapshotDigest: "sha256:...",
    payload: frozenStartingPackage,
  },
  requestId: "handoff:...",
  signal,
});

const proof = await ctx.tavern.gameModeHandoff.readback({
  gameId,
  gameModeKey: resolved.gameModeKey,
  snapshotDigest: accepted.snapshotDigest,
  signal,
});
```

期望的返回证明至少包含：

```js
{
  accepted: true,
  engine: { pluginId, gameMode, version },
  adapter: { contractVersion },
  snapshotDigest: "sha256:...",
  stateDigest: "sha256:...",
  revision: 1,
  slotIds: ["protagonist", "scene", "variables"],
  unsupportedFields: []
}
```

`readback` 必须重新读取已经提交的 GameMode 状态，而不是直接回显 `initialize` 的参数；这样消费方才能判断目标状态确实持久化并和冻结快照绑定。

### 3. 最小范围与可选扩展

最小 v1 只需要：

1. `resolve`：按当前 `gameId` 找到目标卡声明了 handoff 的 GameMode；
2. `initialize`：把冻结快照交给目标适配器，并在目标 GameMode 存储中原子创建初始状态；
3. `readback`：从已提交状态重新读回引擎身份、快照摘要、状态摘要和字段证明。

如果后续要让通用前端直接驱动目标引擎，可再增加受控的 `advance` / `project` 转发；但不应在 v1 中开放任意 `view / seek / execute` 或读取原始内部 state。

## 安全、幂等与失败边界

- **显式授权**：只有目标卡插件主动声明了 `handoff`，宿主才允许消费方初始化；不能按 GameMode key 任意调用未声明的引擎。
- **作用域**：宿主校验 `gameId`、卡片、目标插件归属和当前启用状态；停用或卸载的目标插件不能接收交接。
- **单局单次初始化**：没有已有 GameMode 时允许创建；已有 GameMode 时，只有相同 `requestId`/`snapshotDigest` 的重试可以幂等返回，不同快照必须拒绝，不能覆盖已有对局。
- **状态校验**：宿主在提交前校验初始 state 的 JSON 合法性、大小上限，并调用目标 `project({ state })`，坏状态不能落盘。
- **读回由宿主绑定**：`snapshotDigest`、state/状态摘要、revision、引擎身份必须绑定到已持久化的状态；适配器失败或不匹配时失败关闭，不生成成功结果。
- **生命周期**：取消、超时、游戏删除、插件卸载时中止或拒绝交接；不能留下半成品 GameMode。
- **不开放危险能力**：消费方不能读取原始秘密 state、不能 `seek`、不能绕过目标卡规则直接写变量；不替代 `mvuSettlementProvider`，也不以写 `setVariables` 冒充引擎初始化。
- **兼容**：没有 `handoff` 的普通 GameMode 和现有 `create/advance/project/render` 流程保持不变，不要求已有卡立刻迁移。

## 验收建议

1. 目标插件注册带 `handoff` 的 GameMode 后，消费方可以按 `gameId` 解析到它；没有适配器时 `resolve` 明确返回 `supported: false` 和原因。
2. 消费方传入冻结快照，宿主调用目标适配器并提交初始状态；返回包含引擎身份、`snapshotDigest`、`stateDigest`、revision 和字段读回的结果。
3. 新实例调用 `readback` 仍得到同一 `snapshotDigest`、`stateDigest` 和 revision，且不会重新执行初始化或调用模型。
4. 相同 `requestId`/`snapshotDigest` 重试幂等；不同摘要冲突；已有对局不能被外部重新初始化。
5. 缺适配器、版本不兼容、`project({ state })` 失败、插件停用、取消或游戏删除时失败关闭，目标状态和消费方 Receipt 都不被伪造。
6. 已有不带 `handoff` 的 GameMode 行为与测试保持不变。

## 非目标

- 不要求开放任意的跨插件 `gameModes.execute/view/seek`。
- 不要求宿主接管人物卡的规则、剧情、数值或前端渲染。
- 不要求宿主导入或理解 DSHT Program Card 的 Opening/Program Model Schema。
- 不要求修改已有四张卡的实现；它们可以由各自作者逐步选择是否接入 `handoff`。
- 不把 MVU `stat_data`、`openingSetup` 表单或 `setVariables` 包装成 GameMode 初始化证明。

## 可确认的设计项

如果方向可行，想确认宿主作者更偏好哪种形态：

1. 在现有 `tavern.gameMode({...})` 上增加可选 `handoff`，还是单独提供 `tavern.gameModeHandoffAdapter({...})`？
2. 宿主要不要把 `snapshotDigest`、`requestId` 和适配器版本保存进 GameMode 文档，以支持严格幂等和重启后 `readback`？
3. 最小 v1 是否只做 `resolve / initialize / readback`，把通用前端的 `advance / project` 留到后续？

如果宿主内部已有更适合复用的机制，也可以按宿主现有架构调整接口；关键是让“冻结快照 → 目标引擎初始化 → 持久化读回证明”成为受控、可验证、可失败关闭的公共能力。
