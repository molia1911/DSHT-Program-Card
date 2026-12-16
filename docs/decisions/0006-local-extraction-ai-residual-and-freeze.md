# 本地规则解析优先、AI 残差候选与开局冻结

- 状态：已确认；6A–6D 已完成，6E 适配器与失败关闭完成、真实目标引擎闭环阻塞
- 日期：2026-12-12
- 影响范围：Page 2–6、通用字段解析、关键词与语义规则、AI 候选、Token 预算、审核冻结和目标引擎交接
- 前置决策：[`0005-associated-card-opening-flow.md`](./0005-associated-card-opening-flow.md)
- 对应路线：[`roadmap-6x.md`](../archive/roadmaps/roadmap-6x.md)

项目所有者确认：在接入 AI 候选之前，先完成产品二的通用字段、关键词和规则语义解析，尽可能在本地解决可确定内容，减少模型上下文和 Token 消耗。

## 1. 决策摘要

6X 采用两层解析和两段交接：

```text
玩家选择资料范围
  → 本地确定性抽取、关键词匹配和规则语义候选
  → 玩家确认本地候选
  → 仅对仍缺失或模糊的字段请求 AI 残差候选
  → 玩家逐项接受或拒绝
  → Page 5 重算技术错误与叙事提示
  → 冻结为一个 opening snapshot
  → Page 6 交给目标引擎并读取 Receipt
```

核心原则：

1. 本地规则解析优先，AI 只处理残差。
2. 本地解析和 AI 候选都只生成候选，不直接修改权威草稿。
3. AI 不读取完整卡片或整本世界书，只读取本次确有需要的最小证据集。
4. 叙事提示不阻止冻结；卡片、来源、字段和技术交接错误才阻止。
5. Page 5 冻结的是产品二的一份起始包快照，不是目标引擎运行结果。
6. Page 6 才负责目标 `.dshcard` 引擎的初始化、读回核对和 Receipt。
7. 不增加卡片声明、能力管理页、第二套卡片库或第二套世界书目录。

## 2. 本地确定性解析

### 2.1 统一结果

本地解析输出一个版本化、可复现的 `openingExtraction`：

```text
openingExtraction:
  schemaVersion
  extractionId
  analysisId
  sourceDigest
  fields[]:
    slotId
    valueCandidates[]
    evidenceRefs[]
    origin               card | worldbook | derived | player
    ruleId
    confidence
    status               ready | ambiguous | missing | unsupported
    requiresAi
  coverage:
    readySlots[]
    ambiguousSlots[]
    missingSlots[]
    unsupportedSlots[]
  aiRequestPlan:
    neededSlotIds[]
    estimatedInputChars
    inputDigest
  diagnostics[]
```

每个候选至少保留 `sourceId`、`entryId` 或卡片字段、短证据、规则 ID 和置信度。不能只返回一个没有来源的字符串。

### 2.2 解析层级

按成本从低到高执行：

1. 卡片直接字段：名称、标签、简介、场景、性格、主开场和备用开场。
2. 世界书结构：标题、关键词、目录类型、启用状态和摘要。
3. 规范化和关键词：CJK/英文别名、同义词、地点/时间/人物/关系/资源的短语级规则。
4. 规则语义：世界基底、语气、玩法重心、世界特征和引擎能力提示。
5. 冲突与缺口：同一槽位多候选、来源冲突、证据不足和无法验证的字段。

这里的“语义”是可解释的规则权重和证据排序，不是让脚本假装理解一切。没有足够证据时保留 `ambiguous` 或 `missing`，交给玩家或后续 AI。

### 2.3 边界

- 本地解析不调用模型、不发网络请求、不读取宿主私有存储。
- 不执行卡片正文中的脚本、HTML 或任意动态正则。
- 不复制完整世界书；只使用当前选择和受限摘录。
- 同一输入、规则版本和来源摘要必须得到同一结果。
- 规则命中不能自动创建目标引擎变量，也不能自动冻结。

## 3. AI 残差候选

### 3.1 调用方式

- 使用宿主已有的后台 Agent，不接入产品二自己的模型账户。
- 注册专用成员，通过 `ctx.tavern.runTask()` 发起明确的一次性任务。
- 只有玩家点击“AI 补足剩余字段”才调用。
- 模型不可用、没有后台模型或调用失败时，保留本地结果并回到手动编辑。

### 3.2 上下文与预算

默认门禁：

- 只发送 `requiresAi=true` 的槽位和必要证据，不发送完整卡或整本世界书。
- AI 输入硬上限为 `6000` 字符；后续可通过配置降低，不得静默提高。
- AI 输出硬上限为 `3000` 字符。
- 一次最多处理 `8` 个待补槽位，最多返回 `12` 个候选，每个槽位最多 `3` 个。
- 同一 `inputDigest`、草稿 revision 和提示词版本使用缓存；页面重渲染、刷新或返回阶段不重复调用。
- 每次玩家操作最多发起一个请求；同一局同一时间只允许一个在途请求。
- 支持显式中止；取消后不得把迟到结果写入候选集。
- 不自动重试；失败后由玩家重新发起。

### 3.3 候选状态

AI 结果必须经过服务端规范化，记录：

```text
aiCandidate:
  candidateId
  kind                   slot | opening | consistency
  targetSlotId
  value
  sourceRefs[]
  confidence
  rationale
  warnings[]
  inputDigest
  promptVersion
  status                 pending | accepted | rejected
```

约束：

- `targetSlotId` 必须属于当前允许的槽位。
- `sourceRefs` 必须是本次选择证据的子集。
- 未知字段、超长文本、非法置信度和伪造来源全部拒绝。
- 候选默认 `pending`；玩家接受后只能填入当前编辑器，仍需手动保存草稿。
- 不保存模型隐藏推理或完整原始响应。

## 4. Page 5 审核与冻结

审核结果由服务端基于当前卡、来源、`sceneDraft`、`openingDraft` 和已接受候选重新计算，不信任浏览器提交的结论文本。

审核项分为：

| 类型 | 行为 |
|---|---|
| `technical / blocked` | 阻止冻结，要求修复卡片绑定、来源、必填值、stale 草稿或未证明的引擎交接 |
| `narrative / warning` | 展示冲突和处理建议，允许保持原文或返回修改，不阻止冻结 |
| `info` | 解释性信息，不形成确认负担 |

冻结生成一个 `frozenOpening`：

```text
frozenOpening:
  schemaVersion
  frozenOpeningId
  frozenRevision
  card { cardId, revision }
  analysisId
  sourceDigest
  scene:
    draftId
    revision
    values
    origins
  opening:
    mode
    sourceOpeningId
    content
    contentDigest
  usedCandidateIds[]
  sources[]
  checks:
    technical[]
    narrative[]
  snapshotDigest
  frozenAt
```

约束：

- 只保存最终起始状态和最终选中的一个开场，不保存所有候选。
- 冻结是产品二的不可静默修改快照，不是目标引擎运行结果。
- 冻结不启动引擎、不生成初始化 Receipt。
- 冻结后返回 Page 3/4 修改会使旧快照 stale，必须重新审核和冻结。
- 冻结拒绝旧 revision、旧来源摘要和伪造快照摘要。

## 5. Page 6 交接

Page 6 读取当前 `frozenOpening`，通过目标 `.dshcard` 明确支持的初始化或扩展入口交接程序变量：

```text
frozenOpening
  → 目标引擎初始化/扩展入口
  → 读取并核对投影或状态
  → 返回 Receipt
  → 宿主进入游玩
```

如果目标引擎没有受支持的写入路径，产品二必须明确失败或降级，不能伪造初始化成功，也不能修改引擎源码或改写成 MVU 变量绕过。

## 6. 不属于 6X 的内容

- 产品二自有游戏引擎；
- 第二套人物卡、世界书或资料管理系统；
- 额外的卡片能力声明或管理页；
- 自动用 AI 覆盖玩家输入；
- 用 AI 结果直接冻结或直接启动引擎；
- 在 Page 5 再提供一套完整编辑表单；
- 未经验证就宣称任意程序式卡支持完整沙盘。

## 7. 完成门禁

- 普通卡和复杂世界书卡在不调用模型时能产出字段、证据和缺口。
- 相同输入和规则版本得到确定性结果。
- 本地解析能明显减少进入 AI 的字段数、字符数和重复调用。
- AI 只收到允许的最小上下文，非法候选和伪造来源全部失败关闭。
- 技术错误阻止冻结，叙事提示不阻止。
- 刷新、重启、卡片变化、来源变化和冻结后修改都有确定行为。
- Page 6 至少在真实隔离宿主证明一条引擎交接和 Receipt 链路，不接受假成功。
