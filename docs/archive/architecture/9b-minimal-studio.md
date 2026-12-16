# 9B 最小 Studio

- 状态：已实现，`technical-preview`
- 更新日期：2026-12-14
- 范围：卡片级 Program Model、Build、Release 和最小 Studio 入口
- 不包含：9C Runtime、9E Release 回滚/物理删除、9F 完整 Studio

## 1. 目标

9B 完成第一条上游闭环：

```text
宿主卡
  → 读取卡与受限世界书
  → 选择正式叙事开场
  → 生成最小场景 Program Model
  → 玩家审核/修改
  → 确定性校验和最小模拟
  → Build
  → 发布不可变 Release
  → 卡片 Binding
```

Studio 只保存派生模型和版本引用，不复制完整人物卡、世界书或开场正文。

## 2. 对象

### Program Model

按 `schemas/dsht-program-model-v1.schema.json` 保存：

- 精确卡片身份和 revision；
- 来源集合和来源 Digest；
- 玩家主体、场景、人物、关系、基础状态变量；
- 允许行动、最小规则、限制和必须确认项；
- 证据引用和模型 Digest。

`modelDigest` 不包含时间戳，因此相同模型内容在不同构建时刻得到相同摘要。

### Build

按 `schemas/dsht-program-build-v1.schema.json` 保存：

- 精确 `modelId + modelRevision + modelDigest`；
- 编译器身份和版本；
- 确定性诊断；
- 最小模拟输出摘要；
- 模块摘要和 Runtime 要求。

Build 是可丢弃产物；重复构建同一模型得到相同 `buildDigest` 和 `outputDigest`。

### Release

按 `schemas/dsht-program-release-v1.schema.json` 保存：

- 不可变 Release 身份、版本和摘要；
- 精确卡片、模型、Build、来源和 Runtime 契约引用；
- `scene-core` 模块和兼容要求；
- 模型与 Runtime manifest 两个 artifact 引用。

已发布 Release 不原地修改。模型变化后必须重新 Build 和发布新的 Release。

### Binding

按 `schemas/dsht-program-binding-v1.schema.json` 保存下一局默认使用的 Release：

- `active`：Release 与当前来源匹配；
- `needs_review`：模型变化、Build 失败或卡片 revision 变化；
- `blocked`：保留给后续兼容失败；
- `unbound`：没有 Release。

Binding 变化不影响已经开始的 Session。

## 3. 存储

Studio 数据位于插件数据对象的 `programStudioV1` 键：

```text
pluginData
  ├─ openingSetupEnabled
  ├─ openingSetupVersion
  ├─ openingSetupCardLinks
  └─ programStudioV1
       ├─ schemaVersion
       ├─ revision
       └─ cards[cardId]
            ├─ model
            ├─ builds[]
            ├─ releases[]
            ├─ artifacts{}
            └─ binding
```

约束：

- 不建立第二套人物卡库、世界书库或对局历史库；
- 只保存模型、Build、Release 和 artifact 引用；
- artifact 内容只包含有界模型和 Runtime manifest；
- 写入使用卡片级 revision CAS；
- 插件数据总大小上限为 2 MiB；
- 保留最近 10 个 Build 和 10 个 Release，并清理不再被 Release 引用的 artifact。

## 4. 模型生成

Studio 复用 A2–A3 的卡片级分析：

1. 读取当前卡和卡片 revision；
2. 读取当前卡内嵌世界书和宿主已启用的独立世界书；
3. 建立完整开场目录；
4. 优先选择正式叙事开场，不使用封面、问询或工坊文本作为场景事实；
5. 从选中开场、受限世界书和卡内字段生成最小模型；
6. 将世界书人物占位符解析为可读别名（如果条目提供了别名）。

玩家可以修改：

- 玩家称呼和身份；
- 开场地点、时间和情境；
- 在场人物；
- 初始关系。

服务端保留状态变量、模块、允许行动、最小规则、限制和确认项，不允许浏览器自行增加未声明模块。

## 5. 校验和最小模拟

Build 至少检查：

- 玩家称呼非空；
- 开场地点非空；
- 开场情境非空；
- 至少一个允许行动；
- 启用 `scene-core`；
- `scene.turn` 如存在必须是 `integer`；
- 来源、模型、Build 和 Release Digest 一致。

最小模拟只执行一次确定性 `observe` 行动：

- 回合从 0 到 1；
- 地点和在场人物保持模型值；
- 不调用模型、不写宿主卡、不写世界书。

普通叙事卡只生成 `scene-core` Release，并记录 `SCENE_ONLY_RELEASE` 警告。它不会被标记为完整沙盘、经济或第三方 GameMode。

## 6. Host RPC

Studio 使用单一窄接口：

```text
dsht-program-card/studio
```

操作：

| 操作 | 作用 |
|---|---|
| `read` | 读取卡片级 Studio 状态 |
| `generate` | 读取卡片并生成模型 |
| `save` | 保存玩家修改 |
| `build` | 构建当前模型 |
| `publish` | 从成功 Build 发布 Release |
| `read-release` | 读取 Release 和 artifact |

每个操作都要求非空 `cardId`，拒绝未知字段、非法 revision 和超过 1 MiB 的浏览器投影。

## 7. 最小界面

右侧“通用开局”面板的每张可见人物卡增加 `Studio` 按钮。对话框提供：

- 生成模型；
- 编辑玩家、场景、人物和关系；
- 保存、构建、发布；
- 查看模型 Digest、来源、限制、Build 诊断、Binding 和 Release 历史。

界面只做功能入口，不承担 9F 的完整视觉和模块编辑。

## 8. 边界和已知限制

- 不修改宿主原卡或世界书；
- 不复制完整卡或世界书正文；
- 未通过 Build 的模型不能发布；
- 没有正式叙事开场的卡需要玩家填写场景字段；
- 身份、时间和关系可能仍需玩家确认；
- 9B 只生成 `scene-core`，不冒充完整程序式卡；
- 9C 尚未实现，因此发布 Release 后还没有自有下游游玩；
- 第三方 `.dshcard` GameMode 的跨插件调用和读回仍受宿主公开 API 阻塞。
