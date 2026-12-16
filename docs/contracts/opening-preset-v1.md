# Opening Preset v1 契约

- 状态：8A 已定义
- 日期：2026-12-13
- 决策：[`0009`](../decisions/0009-opening-presets-and-state-seeds.md)
- Schema：[`flyleaf-opening-preset-v1.schema.json`](../../schemas/flyleaf-opening-preset-v1.schema.json)

## 1. 目的

`OpeningPreset` 是当前卡片中一个作者开场入口的**派生、只读解释结果**。它把叙事入口、隐含绑定、状态种子、资料依赖和新局风险放在同一对象中，但不复制完整卡片、世界书或全部开场正文。

它不是新的卡片库，也不是运行期状态对象。

## 2. 顶层结构

```text
openingPreset:
  schemaVersion          1
  presetId
  revision
  sourceRef:
    cardId
    cardRevision
    source
    sourceIndex
  label
  preview
  contentLength
  contentDigest
  kind
  impactLevel
  newGameEligibility
  requiresUserReview
  reasonCodes[]
  confidence
  initialBindings
  stateSeed
  worldbookRefs[]
  dependencyChecks[]
  implicitRequirements
  ruleVersion
  digest
```

所有字段都是索引结果。原始开场正文仍由宿主卡片持有。

## 3. 来源

`sourceRef.source`：

- `first_mes`
- `alternate_greetings`
- `group_only_greetings`
- `dshcard_preset`
- `player_custom`

`sourceIndex` 是同一来源中的稳定序号。`cardRevision` 必须与本次读取一致。

顶层 `contentDigest` 覆盖规范化后的完整开场文本。正文超过单篇上限时仍对完整原文计算 Digest，但索引只使用受限文本。

## 4. 分类与新局

`kind`：

- `narrative`
- `cover`
- `interview`
- `workshop`
- `midstory`
- `empty`
- `unknown`

`impactLevel`：

- `A`：仅叙事变化；
- `B`：隐含绑定或状态种子变化；
- `C`：需要同步世界书或玩法开关；
- `D`：可能不是干净的新局起点。

`newGameEligibility`：

- `eligible`
- `review`
- `ineligible`
- `unknown`

`requiresUserReview` 与资格独立。`eligible` 仍可能需要玩家检查低置信度字段。

## 5. 初始绑定

```text
initialBindings:
  protagonist:
    identity?
    age?
  scene:
    location?
    time?
  cast[]
  relationships[]
```

这些值是作者开场提供的建议，不是 Page 3 的权威起始包值。它们必须带有整体置信度，并允许缺失。

## 6. 状态种子

```text
stateSeed:
  kind          none | initvar | stat-data | embedded-json | prose-hint
  status        absent | explicit | implicit | review
  confidence
  values        flat path → scalar or scalar[]
  valueCount
  rawDigest
  diagnostics[]
```

约束：

- `values` 只保存扁平路径值；
- 标量限字符串、有限数字、布尔或 `null`；
- 数组只允许标量，且有数量上限；
- 路径、单项字符串和总字段数有上限；
- `rawDigest` 绑定抽取到的原始状态块；
- 解析失败时使用 `status: review`，但不丢失开场。

状态种子不是运行期权威状态，也不能绕过目标能力直接写入引擎。

## 7. 世界书依赖

```text
worldbookRefs[]:
  sourceId
  entryId
  title
  enabled
  matchedKeys[]
  constant
```

`dependencyChecks[]`：

```text
code
severity          info | warning | blocking-review
messageCode
openingId?
sourceId?
entryId?
```

依赖检查不得自动切换世界书。`blocking-review` 只阻止“无提示直接开始”，不是永久删除。

## 8. 隐含要求

```text
implicitRequirements:
  priorStoryRisk       none | possible | strong | unknown
  protagonistAgeHints[]
  relationshipStageHints[]
  worldbookSwitchRisk  none | possible | strong | unknown
  explicitConsentRisk  none | possible | unknown
```

这些字段用于 Page 2/3 的提示和差异比较，不替代目标卡或宿主的安全策略。

## 9. 稳定性和 Digest

- `presetId` 由卡、revision、来源、序号和内容 Digest 决定；
- 同一输入重复索引必须得到相同 `presetId`、顺序和 `digest`；
- 卡片 revision 改变后，旧索引不能继续作为当前草稿的有效来源；
- `revision` 表示索引对象版本，不表示运行期变量 revision；
- `digest` 覆盖规范化后的预设索引内容，不包含 `digest` 自身。

## 10. 失败处理

- 开场缺失：返回 `empty`，不生成可新局资格；
- 状态块非法：保留 `review` 和原文 Digest；
- 世界书条目已禁用：记录 `warning`，不自动启用；
- 分类证据不足：`unknown` + `review`；
- 超过索引上限：目录标记截断，但不静默改变已有 ID；
- 无法读取卡 revision：整次分析失败，不生成临时预设。

## 11. 不属于本契约

- 完整开场正文的长期存储；
- 完整世界书或人物卡副本；
- 玩家编辑后的起始包值；
- 目标引擎运行期状态；
- 冻结快照和交接 Receipt；
- 产品二自带的状态推进逻辑。
