# Starting Package Draft v2 契约

- 状态：7A 已定义；7B Repository、7C 目标能力、7D 沙盘 Page 3 与 7E 冻结/交接已实现
- 日期：2026-12-13
- 决策：[`0007`](../decisions/0007-page-3-starting-package.md)
- Schema：[`flyleaf-starting-package-draft-v2.schema.json`](../../schemas/flyleaf-starting-package-draft-v2.schema.json)

## 1. 目的

`Starting Package Draft v2` 是 Page 3 按 `gameId` 保存的本局起始包草稿。它把稳定核心、目标卡变量模块、目标绑定和字段来源放在同一份数据中，但不包含开场白、运行期状态或复制的人物卡/世界书。

同一张卡的不同对局拥有不同的 `draftId`、模块选择和值。产品二不建立开局历史或 Opening Profile 库。

## 2. 顶层结构

```text
startingPackageDraft:
  schemaVersion          2
  draftId
  revision
  mode                   scene | sandbox
  target                 null | target
  core
  modules[]
  provenance
  validation
  savedAt
```

约束：

- `scene` 可以使用 `target: null`，但此时 `modules` 必须为空。
- `sandbox` 必须有完整 `target`。
- 所有单局数据由 `gameId` 信封持有；Schema 不信任浏览器提交的 `gameId`。
- `mode` 只表示本局配置深度，不表示目标引擎已经支持沙盘。
- `sandbox` 只由目标引擎声明的持久可变状态决定，不由开放世界、题材、世界书规模或阶段文本推断；判定见 [`0008`](../decisions/0008-sandbox-is-persistent-state.md)。

## 3. 共同核心

```text
core:
  protagonist:
    displayName
    identity
  scene:
    location
    time
    situation
  cast:
    present[]
  relationships[]:
    person
    relation
```

这些字段与现有 v1 `sceneDraft` 的 7 个槽位一一对应。`background`、`motivation`、资源、队伍、势力和规则不进入核心，必须由目标卡变量 Schema 声明为模块。

## 4. 目标绑定

```text
target:
  cardId
  cardRevision
  engineFamily
  engineVersion
  gameMode
  variableSchemaId
  variableSchemaVersion
  adapterId
  adapterVersion
  capabilityDigest
```

含义：

- `engineFamily` / `engineVersion` / `gameMode` 描述共通引擎架构；
- `variableSchemaId` / `variableSchemaVersion` 描述当前卡定制的变量结构；
- `adapterId` / `adapterVersion` 描述实际执行写入和读回的集成；
- `capabilityDigest` 绑定 Page 2 检测和适配器声明。

同一适配器可以服务多张同架构卡，但不同卡的变量 Schema 不能互相套用。

## 5. 模块

```text
module:
  moduleId
  moduleVersion
  enabled
  values
```

模块只来自当前卡变量 Schema 和适配器能力，不是产品二固定的一套沙盘字段。未支持模块不写入 `modules`，只在 `validation.unsupported` 中记录原因。

模块值必须通过目标 Schema 校验；`values` 不允许携带任意可执行内容、HTML 或脚本。

## 6. 字段来源

```text
provenance:
  analysisId
  sourceDigest
  sourceRefs[]
  entryRefs[]
  fields:
    core.protagonist.displayName:
      suggestedBy
      confirmedBy
      sourceRefs[]
      confidence
      aiCandidateId?
```

`suggestedBy` 可以是 `card / worldbook / derived / ai / player`。`confirmedBy` 当前固定为 `player`。玩家接受 AI 候选后仍保留 `suggestedBy: ai` 和 `aiCandidateId`。

## 7. 校验

```text
validation:
  missing[]
  ambiguous[]
  conflicts[]:
    path
    severity             technical | narrative | info
    code
    message
  unsupported[]:
    moduleId
    reason
```

`missing`、`ambiguous` 和 `unsupported` 不阻止保存草稿，但会影响 Page 5 冻结。`technical` 冲突阻止冻结；`narrative` 和 `info` 只提示。

## 8. v1 映射

现有 `sceneDraft` v1 映射为：

| v1 | v2 |
|---|---|
| `values.protagonist.displayName` | `core.protagonist.displayName` |
| `values.protagonist.identity` | `core.protagonist.identity` |
| `values.scene.location` | `core.scene.location` |
| `values.scene.time` | `core.scene.time` |
| `values.scene.situation` | `core.scene.situation` |
| `values.cast.present` | `core.cast.present` |
| `values.relationships` | `core.relationships` |
| `origins` | `provenance.fields` 的兼容映射 |
| `cardRevision` / `analysisId` / `sourceDigest` | 同名或 `provenance` 对应字段 |
| `sourceRefs` / `entryRefs` | `provenance` 对应字段 |

迁移规则：

- v1 只读兼容，不原地改写；
- 首次保存 v2 时生成新的 `draftId` 和 `revision: 1`；
- v1 的 `origin` 不能证明 AI 来源，迁移时按 `suggestedBy: player` 或 `derived` 处理；
- 旧 v1 数据没有 `target` 和 `modules`，迁移为 `mode: scene`、`target: null`、`modules: []`。

## 9. 失败关闭

- 顶层字段缺失或未知；
- `sandbox` 没有 target；
- target 缺少变量 Schema 或适配器身份；
- module ID/version 非法；
- module 值不是 JSON；
- provenance 路径未知或 `confirmedBy` 非玩家；
- 冲突 severity 非法；
- 超过大小上限。

## 10. 不属于本契约

- 开场白正文；
- 目标引擎运行期状态；
- 完整人物卡或世界书正文；
- 产品二自己的开局历史；
- 适配器实现或任意卡片脚本。

## 11. 7B–7E 运行时边界

7B 已实现：

- 单局 Repository 的 `startingPackageDraft` 信封字段；
- v2 严格校验、v1 `sceneDraft` 只读映射和 stale 判定；
- 按局 revision CAS、写入读回和 draftId/卡片冲突保护；
- `readStartingPackageDraft` / `saveStartingPackageDraft` 窄 RPC；
- Repository 层的 target/modules 存储能力。

7C 已开放：

- Target Capability v1 注册与按卡解析；
- 沙盘开局的服务端 target 绑定；
- 模块版本、字段、类型、范围和必需项校验；
- 多适配器 `ambiguous`；底层 RPC 保留显式 `selectedAdapterId`，7D 页面失败关闭且不向玩家显示该选择；
- `readStartingPackageTargets` 和 `readStartingPackageDraft.capabilities`。

7E 已接通：

- 沙盘 `openingDraft` 绑定 v2 起始包；
- Page 5 对 target、模块和必需字段重新校验并冻结 v2 快照；
- Page 6 从冻结 target 解析显式适配器；
- Receipt v2 字段级读回、未支持字段记录和必需字段失败关闭。

仍未开放：

- 浏览器直接提交 target、冻结快照或 Receipt；
- 真实 `.dshcard` 能力描述和适配器注册；
- 隔离宿主的真实沙盘引擎闭环。

浏览器不能伪造 target；场景开局提交 target/modules 会失败关闭。沙盘 Page 3 只使用服务端自动解析出的能力，模块值通过 `target-capability-registry.mjs` 校验后才写入；多目标不在页面上做适配器选择。
