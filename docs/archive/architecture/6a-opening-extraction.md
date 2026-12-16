# 6A 通用开局字段本地抽取

- 状态：已实现并通过自动化门禁
- 日期：2026-12-12
- 前置决策：[`0006`](../../decisions/0006-local-extraction-ai-residual-and-freeze.md)
- 路线：[`roadmap-6x.md`](../roadmaps/roadmap-6x.md)
- 验收：[`6a-local-extraction.md`](../acceptance/6a-local-extraction.md)

## 1. 目标与边界

6A 在 Page 2–4 与 AI 之间建立一个纯本地、可复现的 `openingExtraction`：

```text
已选择的卡片字段、开场和受限世界书条目
  → 文本规范化与关键词/短语规则
  → 字段候选、短证据、覆盖度和 AI 待补计划
```

本阶段不调用模型、不访问网络、不写入宿主，也不修改 Page 2–4 的现有草稿。抽取结果只作为候选；玩家仍是权威输入的来源。

明确不做：

- 不建立第二套卡片库、世界书目录或资料管理页；
- 不复制完整人物卡或整本世界书；
- 不自动冻结、不生成 Receipt、不启动目标引擎；
- 不把本地规则命中当成已确认或已消费的程序变量。

## 2. 契约

```text
openingExtraction:
  schemaVersion          1
  extractionId           extraction:<deterministic digest>
  analysisId             当前 Page 2 分析
  sourceDigest           卡片、来源、条目、开场和规则版本摘要
  fields[]
  coverage
  aiRequestPlan
  diagnostics[]
```

### 2.1 Field

```text
field:
  slotId
  label
  required
  valueCandidates[]
  evidenceRefs[]
  origin                 card | worldbook | derived | player
  ruleId
  confidence             0..1
  status                 ready | ambiguous | missing | unsupported
  requiresAi
```

状态含义：

| 状态 | 含义 |
|---|---|
| `ready` | 有一个受证据支持的候选，仍需在页面中确认 |
| `ambiguous` | 有多个不同候选，必须由玩家选择或修改 |
| `missing` | 当前证据不足，不臆造值 |
| `unsupported` | 当前阶段没有受支持的目标引擎入口，不生成候选 |

### 2.2 Value Candidate 与证据

每个候选包含：

```text
candidate:
  candidateId
  value
  origin
  ruleId
  confidence
  evidenceRefs[]
```

证据只允许以下三类：

| 类型 | 必填身份 | 内容上限 |
|---|---|---|
| `card-field` | 卡片字段名 | 120 字符短证据 |
| `card-opening` | `openingId` | 120 字符短证据 |
| `worldbook-entry` | `sourceId` + `entryId` | 120 字符短证据 |

每个候选最多 3 条证据，每个字段最多 6 条证据。候选值按槽位类型限长；世界书条目正文不会进入输出。

### 2.3 Coverage

```text
coverage:
  readySlots[]
  ambiguousSlots[]
  missingSlots[]
  unsupportedSlots[]
```

四个数组必须刚好覆盖全部槽位，顺序与槽位目录一致。

### 2.4 AI 待补计划

```text
aiRequestPlan:
  neededSlotIds[]
  estimatedInputChars
  inputDigest
```

只有同时满足以下条件的槽位才进入 `neededSlotIds`：

- 槽位允许 AI 补足；
- 当前状态为 `missing`，或低置信度的 `ambiguous`；
- 已经有至少一条可用本地证据。

`ready`、`unsupported`、玩家专属字段和无证据字段不会进入 AI 计划。`estimatedInputChars` 硬上限为 `6000`；6A 只生成计划和摘要，不发送请求。

## 3. 槽位目录

| `slotId` | Page 用途 | 当前本地策略 |
|---|---|---|
| `protagonist.displayName` | Page 3 称呼 | 玩家专属，不从卡内猜名 |
| `protagonist.identity` | Page 3 身份 | 识别“你是/你是一名/You are”等显式语句 |
| `scene.location` | Page 3 地点 | 地点条目标题、明确地点短语和受限开场短语 |
| `scene.time` | Page 3 时间 | 中英文时间关键词 |
| `scene.situation` | Page 3 情境 | 卡内 `scenario`；缺失时取首个开场短句 |
| `cast.present` | Page 3 在场人物 | 人物条目名称集合 |
| `relationships` | Page 3 初始关系 | 人物条目中的关系短语 |
| `opening.text` | Page 4 开场选择 | 卡内主/备用开场的受限引用和预览 |
| `engine.programVariables` | 后续引擎能力 | 6A 保持 `unsupported` |

世界基底、语气、玩法重心和世界特征继续由现有 `styleProfile` 输出；6A 不复制它们，也不把题材当成准入条件。

## 4. 确定性与失败关闭

`extractionId` 和 `sourceDigest` 只由当前规则版本、卡片字段、来源 ID、条目摘要、开场摘要和 `analysisId` 计算。相同输入重复分析必须得到完全相同的输出。

实现会失败关闭：

- 未知槽位；
- 非法 origin 或 status；
- 伪造候选 ID、证据来源或开场 ID；
- 超长或结构不完整的候选值；
- 重复候选、字段目录乱序或 Coverage 不一致；
- AI 计划与字段的 `requiresAi` 不一致，或估算超过 `6000`；
- Diagnostics 与字段状态不一致。

## 5. 当前接入点

`opening-analysis.mjs` 在完成现有 Page 2 分析后，把受限的相关条目、开场和来源传给 6A，并在返回值新增：

```text
analysis.extraction
```

现有 `styleProfile`、`sourceScope`、`capabilityHypothesis`、`slotCandidates` 和页面投影保持兼容。6A 本身不把 `extraction` 写入 Page 3/4 草稿；6B 已在页面中读取该输出，但仍需玩家显式选择并保存。

## 6. 当前限制

- 规则语义仍是可解释的关键词和短语权重，不等同于通用语言理解；
- 只分析 Page 2 已选择和排序的受限条目，不扫描整本世界书；
- `cast.present` 和 `relationships` 依赖人物条目分类与标题结构；
- 没有可靠证据时保持 `missing`，不会为了填满页面而生成候选；
- Page 2–4 的候选展示和手动接受已由 6B 实现；stale 仍复用现有 `analysisId`、来源摘要和草稿 revision。

## 7. 9D 纯 JS 召回与字段门禁强化

9D 将本地提取规则升级为 `opening-extraction-rules-v4`，不引入模型或新依赖：

- `opening-candidate-recall.mjs` 负责标点/引号感知切句并保留原文 span、Aho-Corasick 实体词典和字段 BM25 候选排序；预留 `semanticScores` 接口供后续独立 sidecar 使用；
- `opening-extraction.mjs` 在候选句窗口内强化显式开局句、主角身份/称呼、在场人物枚举与玩家指向关系，同时保留原有无证据不填充、同句时间组合和引号去噪边界；
- 多开场多视角卡按所选开场分别推断主角（第二人称直接称呼与第三人称限知），不建立整卡唯一主角；禁用世界书在进入分析前过滤，核心人物/事件/地点条目优先保留；
- 当前场景优先使用末尾状态块的当前地点和时间，情境取叙事末尾并拼接当前状态；在场人物限于末尾窗口、状态块与启用世界书人物列表；叙事时钟逆序时保留 `ambiguous` 候选；
- Studio 的 `generateModel` 显式校验并传递 `openingId`/`openingDigest`；只有显式指定开场时才从该开场 `ready` 字段生成作用域 `defaultTemplate`，不自动把单场事实写进卡级模型；
- 公开 `openingExtraction` Schema 和页面契约不变；规则版本与 `sourceDigest` 改变只作用于新分析，不原地改写旧快照；
- `scripts/acceptance-9d-quality.mjs` 增加每字段 P/R/F1、候选命中率、状态分布、证据 grounding、Schema 校验失败率和字段级门禁。

验收与真实卡只读结果见 [`9d-lexical-recall-and-field-gate.md`](../../acceptance/9d-lexical-recall-and-field-gate.md) 与 [`9d-multiview-current-anchor.md`](../../acceptance/9d-multiview-current-anchor.md)。
