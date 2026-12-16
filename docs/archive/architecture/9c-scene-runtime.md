# 9C 最小场景 Runtime

- 状态：已实现，`technical-preview`
- 更新日期：2026-12-15
- 范围：自有 `scene-core` Release 的冻结后游玩、单局状态、回合推进和恢复
- 不包含：完整沙盘、经济、地图、长线事件、第三方 GameMode 兼容、Release 物理删除和正式发布；9E 生命周期约束见 [`9e-release-lifecycle.md`](../../acceptance/9e-release-lifecycle.md)

## 1. 目标

9C 补齐冻结之后的第一个真实下游闭环：

```text
C1 冻结的起始包与开场白
  → C2 目标交接
  → D1 最小场景 Runtime
  → 宿主模型续写一个回合
  → 保存确定性状态与有界历史
  → 刷新或重启后恢复同一 Session
```

Runtime 只消费已经冻结的单局事实，不重新解释 Page 2–4 草稿，不把作者开场、世界书或 Studio 模型再次当成可变输入。

## 2. 权威与对象

| 对象 | 权威 |
|---|---|
| 人物卡、世界书、对局删除和宿主模型 | DSH-Tavern 宿主 |
| Program Model、Build、Release、Binding | Studio 插件数据 |
| 冻结起始包、最终开场白和冻结摘要 | 当前宿主的单局 Game Data |
| Program Session 与场景运行状态 | 当前对局的 Runtime sidecar |
| 浏览器 D1 投影 | 服务端读回后的短期视图 |

同一对局只允许一个 Program Runtime sidecar。冻结阶段可以只有 `programSession(status=frozen)`，
Runtime 启动后变为 `programSession(runtime_linked) + sceneRuntime`；Runtime 不得脱离 Program Session 单独存在。

Program Session 记录：

- 精确 `gameId`、`sessionId` 和 `sessionRevision`；
- 锁定的卡片 revision、Release 和 Opening Selection 引用；
- 冻结开场引用和生成该 Session 的 Binding revision；
- `runtime_linked` 状态、Runtime Link、readback Digest 和 usage 引用；
- Runtime 状态的 revision 与 Digest。

## 3. 启动与 Release 锁定

初始化顺序：

1. 读取当前对局的冻结开场；
2. 校验冻结起始包与开场白是场景 Runtime v1 支持的结构；
3. 若存在冻结阶段写入的 Program Session，使用其中锁定的 `releaseRef`（不再读取当前 Binding）；否则兼容旧数据，读取卡级 Studio Binding 并要求 `active`；
4. 读取精确 Release 和 artifacts（旧局在 Archived 状态下仍可读，Revoked 失败关闭）；
5. 校验 Release 的卡片 revision、Runtime contract、`scene-core` 模块和模型 artifact；
6. 建立/转入 `runtime_linked` Program Session，初始化 `scene.turn = 0`、`scene.lastAction = ""` 及模型声明的状态变量；
7. 持久化到当前对局的 Runtime sidecar；
8. UsageLedger 确认 `reserved → live`；
9. 通过读回投影返回 D1（含可选受控 presentation，展示槽位不进入 Session/Digest/Prompt）。

约束：

- Session 在冻结时锁定精确 Release；Runtime 首次初始化不读取后续 Binding，Binding 回滚只影响新局；
- 同一对局再次进入时复用原 Session，不重新初始化；
- Release Digest、冻结开场或卡片修订不一致时失败关闭；
- 不建立插件级全局对局索引，也不复制宿主对局历史。

## 4. 回合推进

每次推进只接受：

- `gameId`；
- 当前 `expectedRevision`；
- 一个有界玩家行动。

服务端重新读取当前对局、冻结开场和锁定 Release，再用以下内容构造宿主模型提示：

- 冻结的玩家、身份、地点、时间、情境、在场人物和关系；
- 唯一开场正文；
- 最近最多 4 个回合的有界摘要；
- Release 允许行动和最小规则；
- 玩家本次行动。

模型只负责输出行动之后的叙事正文。成功后才进行一次状态写入：

- `sceneRuntime.revision + 1`；
- `scene.turn + 1`；
- 更新 `scene.lastAction`；
- 追加一个回合；
- 更新 Program Session 的 revision、Runtime Link 和状态 Digest。

模型失败、空响应、超长响应、取消、revision 冲突或状态写入失败时不追加回合，也不修改冻结起始包。

## 5. 有界状态

首版 Runtime 采用刻意收紧的上限：

| 项目 | 上限或规则 |
|---|---|
| 玩家行动 | 2,000 字符 |
| 单回合叙事 | 6,000 字符 |
| 保留回合 | 最近 8 个 |
| Runtime 提示词 | 40,000 字符 |
| 提示词最近回合 | 4 个 |
| Runtime sidecar | 256 KiB |
| 状态变量 | 仅 Release 已声明的类型与路径 |

当前确定性字段只有：

```text
scene.turn
scene.lastAction
```

其他声明变量只初始化和保存，不因模型正文自动改写。模型不能直接写回任意状态路径。

## 6. Host RPC 与 D1

新增窄接口：

```text
dsht-program-card/scene-runtime
  sceneRuntime.read
  sceneRuntime.advance
```

只接受 `gameId`、`expectedRevision` 和 `action` 等明确字段，拒绝未知字段和非 JSON 投影。

D1 是独立的 Runtime 工作区，不显示开局阶段条、Stage 07 或 A1–C2 流程入口。页面结构为：

- 左侧书脊：固定装饰印章、真实回合标签（`卷首` 或 `第 N 回`）与五个工作台快捷入口；
- 顶栏：真实地点、时间与 Runtime revision、书页/舞台模式切换、本局状态和返回酒馆；
- 手稿正文主区：冻结开场、真实回合正文与页边事实，底部直接贴近自由行动输入；
- 局内工作台：默认收起，右缘保留快捷入口；展开后分为“世界 / 人物 / 状态 / 脉络 / 终端”
  五个模块，桌面可拖拽或用左右方向键在 360–560px 间调宽；
- 窄屏（≤960px）：工作台改为带遮罩的抽屉，Escape 可关闭并归还焦点；390px 下占满宽度，
  收起时正文与右缘入口不重叠；
- 书页模式：默认的简洁手稿阅读结构；
- 舞台模式：正文保持居中，背景层预留卡片舞台与素材槽位；当前没有美术资源时使用结构占位，
  不阻塞双模式切换。

终端页是受控的拟物手机槽位：主屏只显示真实时间、地点与回合；手记只读展示冻结开场与
已提交回合；版本只读展示 Release、冻结开场与 Digest。通讯页只消费服务端校验后的
`terminalProjection`：没有注入投影时明确显示 `尚未声明通讯投影`，投影读取或校验失败时显示
`通讯投影暂不可用`，空投影显示 `暂无通讯记录`，有数据时只读展示联系人与消息；始终不展示
模拟消息，也不提供发送入口。该投影不进入 Release、Session、Runtime sidecar、State Digest、
回合历史或模型 Prompt，具体契约见
[`dsht-runtime-terminal-projection-v1.schema.json`](../../../schemas/flyleaf-runtime-terminal-projection-v1.schema.json)。

书脊和背景中的纯装饰文案属于展示层，不进入 Program Session、冻结快照、Runtime state /
Digest、回合历史或模型 Prompt。看起来像本局事实的卡名、章节、地点、时间、人物、状态数值
和终端内容，必须来自服务端校验后的 Session、`frozenOpening` 或显式 Adapter 投影。

快捷行动方向按钮不进入 D1，避免行动提示脱离正文。工作台展示的是服务端读回的只读投影，
不提供直接改写状态的入口；状态更新只能通过 Runtime 回合提交。Runtime 不会因页面重开而
重新解释上游草稿，也不会因模式切换、工作台开关或调宽改变 Session。

## 7. 生命周期

- **刷新**：从同一单局 sidecar 恢复同一 Session 和回合。
- **宿主进程重启**：Runtime 服务重新构造后读取同一 sidecar。
- **取消关联**：当前局立即回到宿主原生流程，Runtime 数据保留。
- **重新关联**：D1 入口恢复，仍读取同一 Release、冻结开场和回合。
- **彻底删除对局**：`onGameRemoved` 先取消在途模型请求；随后宿主删除单局 Game Data，sidecar 一并移除。
- **归档**：不触发删除，数据保持。

不调用宿主原生删除接口，不把 Runtime 数据另存为插件级历史库。

## 8. 失败关闭

Runtime 至少区分：

- 没有冻结开场；
- 卡片没有 active Release；
- Release 或模型 artifact 损坏；
- Runtime contract 或必需模块不支持；
- Release、卡片、冻结开场或 Digest 变化；
- Program Session 与场景状态不匹配；
- 对局已删除或正在被其他 Runtime 操作占用；
- revision 冲突；
- 宿主模型不可用、取消、空响应或超长响应。

错误只返回诊断，不生成虚假 Receipt，不把失败回合写入历史。

## 9. 边界

9C 的自有 Runtime 成功不代表：

- 第三方 `.dshcard` GameMode 已兼容；
- 完整沙盘、经济、地图或事件系统已经成立；
- 9E 已支持显式 Binding 回滚和 Archive/Revoke，Release 物理删除仍后置；
- 真实卡解析质量已经完成 9D 矩阵；
- 产品已达到 production。

第三方目标仍需要显式适配器和读回证明；宿主公开 API 不足时继续 `unavailable`。
