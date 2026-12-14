# 9C 最小场景 Runtime

- 状态：已实现，`technical-preview`
- 更新日期：2026-12-14
- 范围：自有 `scene-core` Release 的冻结后游玩、单局状态、回合推进和恢复
- 不包含：完整沙盘、经济、地图、长线事件、第三方 GameMode 兼容、Release 回滚和正式发布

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

同一对局只允许一个 `programSession + sceneRuntime` 信封。Runtime 与 Program Session 必须同时存在或同时为空。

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
3. 读取卡级 Studio Binding，要求状态为 `active`；
4. 读取 Binding 指向的精确 Release 和 artifact；
5. 校验 Release 的卡片 revision、Runtime contract、`scene-core` 模块和模型 artifact；
6. 建立 Program Session，初始化 `scene.turn = 0`、`scene.lastAction = ""` 及模型声明的状态变量；
7. 持久化到当前对局的 Runtime sidecar；
8. 通过读回投影返回 D1。

约束：

- Session 一旦创建，就锁定精确 Release；Binding 后续变化只影响新局；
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

D1 显示：

- 本局开场和冻结 revision；
- 最近回合历史；
- 玩家行动输入和快捷行动方向；
- 玩家、地点、时间、在场人物与 Release；
- 当前回合、上次行动和确定性边界。

玩家仍可通过阶段条返回 A1–C2 查看或重新核对上游，但 Runtime 不会因页面重开而重新解释上游草稿。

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
- Release 已支持回滚、归档和物理删除；
- 真实卡解析质量已经完成 9D 矩阵；
- 产品已达到 production。

第三方目标仍需要显式适配器和读回证明；宿主公开 API 不足时继续 `unavailable`。
