# [Bug] DSH Tavern 3.7 `gameModeHandoff` 超过 30 轮后读回失败

> 类型：Bug 反馈
> 宿主变更级别：L2（修复已有公开 `gameModeHandoff` 的长局读回缺陷）
> 上游状态：历史记录；已提交并关闭（#1989）

> 状态（2026-12-15）：只读调查完成；已向上游提交 issue
> [#1989](https://github.com/flizzywine/dsh-tavern/issues/1989)。
> 未同步隔离宿主、未修改或重启宿主、未修改 DSHT 运行代码。
> DSHT 继续按失败关闭处理，不保存伪造的 Receipt。

> 适用宿主：DSH Tavern 3.7.0（官方 `v3.7` tag）
> 相关前置：[`dsh-tavern-gamemode-handoff-api.md`](./dsh-tavern-gamemode-handoff-api.md) /
> 上游 issue [#1960](https://github.com/flizzywine/dsh-tavern/issues/1960)
> 相关能力：`ctx.tavern.gameMode`、`ctx.tavern.gameModeHandoff`
> 官方接口版本：宿主侧 API v8 / 浏览器侧 `tavernUi` v13（与 v3.6 相同）

## 1. 结论

DSH Tavern 3.7 正式公开了 `capabilities.gameModeHandoff === 1`，提供
`resolve / initialize / readback / reserve`，方向与 DSHT 既定的
“宿主引擎 / 显式 Adapter / `unavailable` 三态”一致，不要求 DSHT 自建引擎，
也不改变 `scene-core` 只作参考证据的定位。

但 3.7 引入了一个会破坏长局恢复的回归：

- 3.7 的 GameMode 回退窗口只保留当前轮和之前 30 轮，共 31 帧；
- `gameModeHandoff` 仍把交接证明绑定在初始帧上，并在 `readback()` 时从当前
  `frames` 中按 `frameId` 查找初始帧；
- 交接后推进 31 次、到第 32 轮时，初始帧被窗口裁掉，`readback()` 返回
  `TAVERN_GAME_MODE_HANDOFF_NOT_FOUND`；同快照 / 同 `requestId` 的幂等
  `initialize()` 重试也失败。

因此在宿主修复前，不建议把隔离 4E 宿主同步到 3.7，也不应通过信任旧 Receipt
来绕过读回校验。

## 2. 现场核实

| 项目 | 核实结果 |
|---|---|
| 本地主宿主 | `dsh-profile-tavern` **3.7.0** |
| 隔离 4E 宿主 | `dsh-profile-tavern` **3.6.0** |
| 本地 3.7 与官方 `v3.7` | 关键源码和参考文档哈希一致 |
| 官方 `v3.6` | 没有 `gameModeHandoff` |
| 上游 `main` | 3.7 后仅有 GameMode `seek` 修复 `c78b01e`，首帧读回问题仍在 |
| DSHT 工作区 | 既有未提交改动保留；本轮仅新增本调查文档 |

官方入口：

- 官网（产品介绍页）：<https://flizzywine.github.io/dsh-tavern/>
- 3.7 Release：<https://github.com/flizzywine/dsh-tavern/releases/tag/v3.7>
- 插件接口总览：<https://github.com/flizzywine/dsh-tavern/blob/v3.7/presets/tavern/skills/tavern-plugin/references/plugin-api.md>
- GameMode 与 handoff：<https://github.com/flizzywine/dsh-tavern/blob/v3.7/presets/tavern/skills/tavern-plugin/references/plugin-api-game.md>
- 浏览器插件接口：<https://github.com/flizzywine/dsh-tavern/blob/v3.7/presets/tavern/skills/tavern-plugin/references/plugin-api-ui.md>
- Wiki 接口总览（导航到仓库文档）：<https://github.com/flizzywine/dsh-tavern/wiki/插件开发：接口总览>

## 3. 根因与代码证据

### 3.1 交接首帧只存在 `doc.frames` 中

`initializeHandoff()` 把目标引擎返回的初始 state 写成 `turn: 1` 的首帧，
在 `doc.handoff` 中记录 `frameId`、`snapshotDigest`、`stateDigest` 等元数据：

- [`plugin-game-mode.js#L497-L521`](https://github.com/flizzywine/dsh-tavern/blob/v3.7/tavern-plugin/lib/domain/plugin-game-mode.js#L497-L521)
- 本地路径：`/home/molia/.dsh-tavern/apps/dsh-tavern/tavern-plugin/lib/domain/plugin-game-mode.js:497`

### 3.2 3.7 的回退窗口会裁掉首帧

3.7 定义 `UNDO_TURNS = 30, MAX_FRAMES = 31`，`fitWindow()` 在推进时丢弃更早的帧：

- [`plugin-game-mode.js#L17`](https://github.com/flizzywine/dsh-tavern/blob/v3.7/tavern-plugin/lib/domain/plugin-game-mode.js#L17)
- [`plugin-game-mode.js#L31-L36`](https://github.com/flizzywine/dsh-tavern/blob/v3.7/tavern-plugin/lib/domain/plugin-game-mode.js#L31-L36)
- 文档说明：[`plugin-api-game.md#L44`](https://github.com/flizzywine/dsh-tavern/blob/v3.7/presets/tavern/skills/tavern-plugin/references/plugin-api-game.md#L44)

### 3.3 读回只查当前窗口中的首帧

`verifyDocReadback()` 只做：

```js
const start = doc.handoff.frameId
  ? doc.frames.find(frame => frame.id === doc.handoff.frameId)
  : doc.frames[0].turn > 1 ? null : doc.frames[0]
if (!start) throw fail('交接起始节点已超出可回退范围，无法再核对',
  'TAVERN_GAME_MODE_HANDOFF_NOT_FOUND')
```

`doc.handoff` 虽然保留了永久的 `stateDigest`，但没有保存可重新校验的初始
state 或独立交接锚点：

- [`plugin-game-mode.js#L394-L414`](https://github.com/flizzywine/dsh-tavern/blob/v3.7/tavern-plugin/lib/domain/plugin-game-mode.js#L394-L414)
- `readbackHandoff()`：同文件 `#L547-L560`
- 幂等 `initializeHandoff()` 重试：同文件 `#L445-L462`

这与文档承诺的“从已持久化文档重新读取并重新计算首帧 `stateDigest`”和
“相同 `requestId` / `snapshotDigest` 的幂等重试”形成冲突：
[`plugin-api-game.md#L121-L124`](https://github.com/flizzywine/dsh-tavern/blob/v3.7/presets/tavern/skills/tavern-plugin/references/plugin-api-game.md#L121-L124)。

## 4. 最小复现结果

使用 3.7.0 安装包中的 `createPluginGameModes()` 与内存存储，不修改宿主源码，
不启动服务，不写任何用户数据：

| 操作 | 结果 |
|---|---|
| `initializeHandoff()` | 成功，`revision=1`，初始 `turn=1` |
| `advance()` 30 次 | `turn=31`，`frames=31`，`readback` 成功（`currentRevision=31`） |
| 再 `advance()` 1 次 | `turn=32`，`frames=31`，`readback` 抛 `TAVERN_GAME_MODE_HANDOFF_NOT_FOUND` |
| 同 `requestId` / snapshot 调 `initialize()` | 抛 `TAVERN_GAME_MODE_HANDOFF_NOT_FOUND`（幂等重试失效） |
| 同快照调 `resolve()` | 仍返回 `supported: true`、目标 engine 与 adapter |

`resolve()` 只检查目标插件注册和支持声明，不读取对局状态文档，因此不能证明
当前对局仍绑定原快照，不能替代 `readback`。

## 5. 不改宿主源码的替代路径核查

| 方案 | 结果与判断 |
|---|---|
| 继续使用 `gameModeHandoff.readback()` | 第 32 轮起必失败，不可用 |
| 依赖幂等 `initialize()` 重试 | 内部同样调用 `verifyDocReadback()`，会失败 |
| 用 `resolve()` 证明仍然存在 | 仅探测能力，不读状态文档，不能证明当前对局仍是同一交接 |
| 通过 `listGames` / `readGameSnapshot` / `getTurn` / `readGameData` 读取目标状态 | 公开返回值不含目标 GameMode 的 `snapshotDigest` / `stateDigest` / 状态文档 |
| `saveGameData` / `readGameData` | 按插件 owner 隔离，不能读取目标卡插件的数据 |
| 跳过再次 `readback`，直接信任首次成功后的 Receipt | 无法验证当前对局仍存在且仍绑定原快照；删除、重建或状态丢失时会把“历史成功”误判成“当前有效”，破坏失败关闭，不采用 |
| 解析 `exportGameSave()` 的 `.dshsave` 内部结构 | 内部格式不是公开的 GameMode 读回契约，会把 DSHT 耦合到宿主私有存档格式，不采用 |
| 调用 `ctx.tavernUi.forkGame()` | 这是浏览器侧会话分叉，不是 GameMode 状态读回，也不能按 DSHT Release / Binding 创建新局 |
| 让目标 GameMode 总是返回 `turnEnd: false` 以避免裁帧 | 由目标卡插件控制，Opening 插件无法强制；且会让回退点失效，不是通用方案 |

结论：**没有不改宿主源码、又满足公开 API 与现有读回强度语义的替代方案。**
需要宿主修复 `gameModeHandoff` 的首帧保留或读回语义；DSHT 保持失败关闭。

## 6. 3.7 对 DSHT 的影响与同步检查项

### 6.1 9D 宿主交接适配器

- DSHT 现有 `tavern-game-mode-handoff-adapter.mjs` 已调用
  `resolve / initialize / readback`，字段与 3.7 proof 基本匹配；
- 现有 `opening-setup-gate.mjs` 会在重新进入、刷新、路由恢复时用
  `hostHandoffAdapter.readback()` 重新校验 Receipt；
- 若 3.7 的读回问题不修，超过 31 轮后 DSHT 会把 `completedHandoffActive`
  降为 `false`，界面显示 `unavailable`，`runtimeState` 变为 `none`；
  宿主对局本身不会被删除，但 DSHT 无法再确认它；
- `gameModeHandoff` 仍只覆盖首次启动交接与只读读回，不提供跨插件
  `advance / project / selectGameMode`，不建立全局对局索引；既定产品方向不变。

### 6.2 DSHT 自有 GameMode Provider

- DSHT 自己注册的 GameMode 当前返回值没有显式 `turnEnd`（例如
  `runtime-profile-pack.mjs:259-301`）；3.7 下每个 `advance` 都会按“一轮结束”
  处理，只保留 31 帧；
- 注册、初始化、对账等内部握手步骤可能被算成独立轮次，消耗窗口并影响宿主
  `view.turn` / 回退；同步前需要长局回归，并评估给内部步骤使用
  `turnEnd: false` 或与宿主轮次语义对齐；
- 这项属于 DSHT 适配工作，不阻塞上游先修 `gameModeHandoff`。

### 6.3 9E 复制为新局

- `ctx.tavernUi.forkGame()` 是浏览器侧会话分叉，不是服务端按 DSHT
  Release / Binding 创建新局的通用 API；
- 宿主 `plugin-data.js:77,101` 中的 `copyForFork()` 会把包含
  `@tavern/game-mode` 在内的插件整局数据复制到新会话，不能替代 DSHT 自己的
  “复制为新局 / 旧 Session 锁旧 Release / 新局用新 Release”流程；
- 9E 继续走 DSHT 自己的显式 Session 流程，若接入宿主分叉需另做映射设计。

### 6.4 9F Studio 与接口文档缺口

- 9F 独立 Studio 方向不变；`registerGameModeView` / `lobby` 是目标
  GameMode 自己的界面入口，不要求把 Studio 嵌入宿主卡片区；
- 3.7 `lobby.start(input?)` 支持透传 JSON 给 `create({ input })`，且
  `reserve()` / `deferAutoStart: true` / handoff 期间抑制自动 `create(null)`；
- 源码中存在 `ctx.tavern.generateCandidates`（`plugin-api.js:1835`）和
  `registerWorldbookGate`（`plugin-api.js:2209`），但当前参考文档没有完整
  公开章节，暂按待验证、不要先依赖；
- `getGameSettings({ gameId, raw: true })` 可区分显式覆盖值与 schema 默认值。

### 6.5 候选包元数据

当前候选构建仍记录：

- `requirements.host = DSH Tavern 3.6.0`
- `requirements.hostCapabilities = ["gameModeHandoff@1"]`
- `verifiedHostCommit = a540d1116a7e3f333fd3d194487e0d0fa66af0ab`

官方 `v3.6` 本身没有 `gameModeHandoff`，该记录对应的是之前的定制提交。
后续同步宿主时应改为按 capability 声明最低要求，并记录真实验证过的 3.7
构建 / 提交，不能继续把 `3.6.0` 写成官方最低版本。

## 7. 建议的上游修复

1. 在 `doc.handoff` 下保存永久可校验的交接锚点（例如初始 state 的受限副本
   或等价 proof），不随 `frames` 回退窗口裁剪；
2. `readback()` 和幂等 `initialize()` 重试改为校验该持久锚点，仍只返回摘要，
   不暴露原始 state；
3. 补充“交接后推进超过 31 轮 → 读回 → 重启 → 幂等重试”的回归测试；
4. 若宿主有意限制读回有效期，应在 `plugin-api-game.md` 明示，让消费方能做
   明确的产品降级而不是静默失败。

## 8. 已提交 Issue #1989 的三栏内容

### 你在做什么插件

插件：**DSHT Program Card**

仓库：<https://github.com/molia1911/DSHT-Program-Card>

使用对象：使用程序式人物卡的 DSH Tavern 玩家；目前是自用 / 技术预览，尚未正式发布。

这个插件是可选的 Studio / Opening 前置层，不提供游戏规则引擎。它负责把玩家
确认并冻结的开局起始包交给目标卡自己的 GameMode，并在玩家重新进入、刷新或
重启恢复时核对“已交接的目标引擎状态仍和这份冻结快照绑定”。此前 issue #1960
提出的 `gameModeHandoff` v1 已合入，本插件也已经接入
`resolve / initialize / readback / reserve`：只有目标 GameMode 显式声明
`handoff` 且 `readback` 返回匹配证明时，才会保存 Receipt 并允许进入宿主玩法。

### 卡在哪一步

时机：交接已经成功完成，对局继续进行了一段时间；玩家重新进入、刷新页面或
重启宿主后，Opening 插件再次调用 `ctx.tavern.gameModeHandoff.readback()`
核对已保存的 Receipt。

在 DSH Tavern 3.7.0（官方 `v3.7` tag）中，长局会在第 32 轮稳定失败：

1. `gameModeHandoff.initialize()` 会把交接首帧保存为 `turn: 1`，并在
   `doc.handoff.frameId` 记录该帧 ID。
2. 3.7 把 GameMode 回退窗口改为“当前轮 + 之前 30 轮”，最多保留 31 帧
   （`plugin-api-game.md#L44`；`plugin-game-mode.js#L17` 的
   `UNDO_TURNS = 30, MAX_FRAMES = 31`）。
3. 每次 `advance()` 结束一轮时，`fitWindow()` 会裁掉更早的帧
   （`plugin-game-mode.js#L31-L36`）。从初始 `turn: 1` 推进 31 次后对局到
   第 32 轮，初始帧被移除，`doc.frames` 只剩最近 31 帧。
4. 但 `verifyDocReadback()` 仍只在当前 `doc.frames` 中按
   `doc.handoff.frameId` 查找首帧，找不到就抛出
   `TAVERN_GAME_MODE_HANDOFF_NOT_FOUND`（“交接起始节点已超出可回退范围，
   无法再核对”），见 `plugin-game-mode.js#L394-L414`。
5. 因此 `readback()` 在 30 次推进内正常，到第 32 轮开始失败；已有状态下同
   `requestId` / `snapshotDigest` 的幂等 `initialize()` 重试也走同一个首帧
   校验而失败（`plugin-game-mode.js#L445-L462`）。

最小复现使用 3.7.0 安装包里的 `createPluginGameModes()` 和内存 store，
不修改宿主源码：初始化成功后 `advance()` 30 次，当前 `turn=31`、
`frames=31`，`readback()` 成功；再推进 1 次，当前 `turn=32`、`frames=31`，
`readback()` 返回 `TAVERN_GAME_MODE_HANDOFF_NOT_FOUND`；同 `requestId` /
snapshot 再调幂等 `initialize()` 同样返回该错误；此时 `resolve()` 仍返回
`supported: true`，因为它只检查目标插件和声明，不读取对局状态，不能替代
持久化读回证明。

期望：交接证明不依赖会被回退窗口裁掉的临时帧。把首帧快照或经过校验的交接
锚点保存在 `doc.handoff` 下（或采用宿主保证永久可验证的等价方式），让
`readback()` 在长局与重启后仍返回相同的 `snapshotDigest` / `stateDigest`，
并更新 `currentRevision`；幂等 `initialize()` 重试同样不应失败。若宿主确实
希望交接证明只在有限轮次内可读，请明确写入接口契约。建议补“交接后推进超过
31 轮再 `readback` / 重启 / 幂等重试”的回归测试（现有
`tests/game-mode-handoff.test.mjs#L266-L294` 只推进了 1 轮）。

不需要新增任意跨插件 `advance / project / view` 或原始 state 读写接口；
只需修好现有 `gameModeHandoff` 在 3.7 回退窗口下的持久读回语义。

### 试过什么办法

没有修改 Tavern 源码、没有打补丁、没有直接读取 Tavern 数据目录；只用公开
插件 API 和 3.7 官方模块做了只读 / 内存验证。

已核对并排除的替代方案：

1. `gameModeHandoff.readback()`：唯一公开的持久化交接证明读取入口；3.7
   中初始帧被裁后必失败。
2. `gameModeHandoff.initialize()` 幂等重试：内部同样调用
   `verifyDocReadback()`，31 轮后也失败。
3. `gameModeHandoff.resolve()`：31 轮后仍返回 `supported: true`，但只做
   目标插件能力探测（源码不读取状态文档），不能证明当前对局仍是同一交接，
   不能替代 `readback`。
4. 其它公开 `ctx.tavern` 接口：`listGames / readGameSnapshot / getTurn /
   readGameData / saveGameData` 等都不暴露目标 GameMode 的
   `snapshotDigest / stateDigest` 或首帧状态；`saveGameData / readGameData`
   按插件 owner 隔离，不能读取目标卡插件的数据；公共 API 也没有跨插件
   `gameModes.view / execute / seek`。
5. 跳过后续 `readback`、直接信任首次成功后的历史 Receipt：这样无法验证
   当前对局仍存在且仍绑定原来的 `snapshotDigest / stateDigest`。对局被删除、
   重建或目标状态丢失时会把“历史成功”误当成“当前仍有效”，会破坏“无证明时
   失败关闭、不伪造 Receipt”的约定，因此没有采用。
6. 读取 `exportGameSave()` 的 `.dshsave` 内部结构或调用
   `ctx.tavernUi.forkGame()`：`.dshsave` 的内部插件数据结构不是公开的
   GameMode 契约；`forkGame` 只是会话分叉。两者都不能作为当前实现所要求的
   持久化证明。
7. 让目标 GameMode 一直返回 `turnEnd: false` 以避免帧被裁：`turnEnd` 属于
   目标卡插件代码，Opening 插件无法控制；而且会让回退点失效，不能作为通用
   方案。

结论：在不修改宿主源码的前提下，没有既能继续使用公开 API、又能保持现有读回
强度的替代方案。当前插件保持失败关闭，不写假 Receipt；宿主修复后现有调用
路径即可直接恢复。

## 9. 本轮验证边界

- 只读核对宿主源码、官方 `v3.7` tag、上游 `main`、DSHT 现有适配代码与公开文档；
- 只执行纯内存模块复现验证，没有启动或修改任何宿主服务与用户对局；
- 未修改 `STATUS.md`、`README.md`、`CHANGELOG.md` 或路线文档；这些应在宿主
  修复并实际完成同步验收后再更新；
- 未 commit、未 push。
