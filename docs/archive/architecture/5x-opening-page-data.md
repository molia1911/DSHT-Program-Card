# 5X 开局页面数据模型

- 状态：数据边界已批准；Page 2–4 已实现并通过自动化与隔离宿主验收
- 日期：2026-12-12
- 依据：[`0005`](../../decisions/0005-associated-card-opening-flow.md)
- 范围：Page 2 世界与资料检测、Page 3 起始包、Page 4 开场白输入

## 1. 原则

1. 页面先说明“检测到了什么”，再让玩家填写“这一局怎么开始”。
2. Page 2 是世界与资料分析，不是资料浏览器，也不是最终起始包。
3. Page 3 只处理目标引擎实际能消费的起始状态。
4. Page 4 只处理叙事开场，不修改 Page 3 的机器状态。
5. 所有派生记录只保存来源引用、摘要、候选值和玩家确认结果，不复制完整人物卡或世界书。
6. 世界风格只影响提示、排序和候选，不决定开机模式。
7. 起始包的输出目标是 `.dshcard` 程序式引擎的状态变量，不是 MVU 变量。
8. 程序式引擎的核心结构不可由产品二修改；只能使用其初始化入口和受支持扩展区。

### 1.1 当前实现

Page 2 已由 `opening-analysis.mjs` 和 `opening-analysis-view.mjs` 实现：

- 入口使用宿主 `openOverlay`，普通叙事卡不要求程序式 GameMode；
- 服务端只接受 `gameId` 和受限 `selectedSourceIds`；
- 默认读取 4 个相关来源，总上限 6 个；
- 每个来源最多分析 120 个条目，输出最多 8 个相关条目；
- 输出短摘要和短语级匹配证据，不返回完整条目；
- 结果是临时派生数据，`persisted: false`；
- 确定性关键词检测只生成候选，不作为权威状态或自动准入。
- 6A 已在分析结果新增 [`openingExtraction`](./6a-opening-extraction.md)，提供字段候选、证据、覆盖度和 AI 待补计划；Page 2–4 尚未展示或采用该输出，页面接入属于 6B。

Page 3 已由以下模块实现：

- `opening-scene-draft.mjs`：最小场景值规范化、来源摘要和 stale 判断；
- `opening-scene-view.mjs`：场景草稿编辑页；
- `opening-setup-gate.mjs` 的 `readSceneDraft` / `saveSceneDraft`；
- `opening-session-repository.mjs` 的单局 `sceneDraft` 信封和 revision 校验。

Page 3 当前保存：

- 玩家称呼和可选身份；
- 开场地点、可选时间和必填情境摘要；
- 在场人物和初始关系；
- 卡 revision、analysisId、来源摘要和短条目引用；
- 每个已保存值的最小来源标记。

当前不保存完整卡、完整世界书或未验证的程序变量。开场白由独立的 `openingDraft` 保存。

Page 4 已由以下模块实现：

- `opening-draft.mjs`：开场模式、来源绑定、正文上限、摘要和 stale 判断；
- `opening-flow-view.mjs` 的 `OpeningStage`：原开场、改写和自定义编辑；
- `opening-setup-gate.mjs` 的 `readOpeningDraft` / `saveOpeningDraft`；
- `opening-session-repository.mjs` 的独立 `openingDraft` 信封、schema 和 revision 校验。

Page 4 当前只保存：

- 三种模式之一：`card`、`rewrite` 或 `custom`；
- 原开场 ID、标签和摘要；
- 最终正文和正文摘要；
- 当前卡 revision、`analysisId`、来源摘要和 `sceneDraftRef`；
- 自身 revision 和保存时间。

未选中的其他原开场候选不会进入运行期草稿。

## 2. Page 2：开局分析与范围

Page 2 的输出是“分析结果与工作范围”，不是玩家最终配置。

### 2.1 Style Profile

用于告诉玩家从当前卡片和世界书中检测到的整体风格：

```text
styleProfile:
  worldBases[]          世界基底候选，一主一辅或不确定
  traits[]              低科技、高魔、资源稀缺等世界特征
  tone[]                生活流、严肃、浪漫、悬疑等叙事语气
  playFocus[]           探索、生存、经营、社交等玩法重心
  summary               简短中文概览
  evidenceRefs[]        支撑摘要的来源引用
  confidence            0..1
```

约束：

- 世界基底允许混合和未知；
- 没有足够证据时明确显示“不确定”；
- 不因题材候选为奇幻/科幻而直接开放沙盘；
- 不把完整条目正文写入 Style Profile。

### 2.2 Source Scope

表示本次开局实际使用的资料工作集：

```text
sourceScope:
  selectedSources[]     当前卡内嵌世界书、已启用独立世界书
  selectedEntries[]     仅保存 sourceId、entryId、title、revision/digest
  excludedSources[]     可选，仅记录玩家明确排除的来源
  scopeReason           为什么这些资料与当前开局有关
  coverage              enough | partial | insufficient
```

`Source Scope` 是一次开局的工作集，不是新的资料目录：

- 不保存完整条目正文；
- 不提供世界书 CRUD；
- 不复制主机已有的标签、目录和启用状态；
- 世界书变化后，仅使引用失效并提示重新读取。

### 2.3 Capability Hypothesis

表示从宿主现有信息中推导出的本局可用能力，不是额外声明：

```text
capabilityHypothesis:
  engine:
    targetKind          dshcard-game-mode | narrative-only | unknown
    initialization      supported | partial | unknown | unsupported
    extensionVariables  supported | partial | unknown | unsupported
    reason
  scene:
    status               available | partial | unknown | unsupported
    supportedSlots[]     仅列实际可用的场景开局槽位
    reason
  sandbox:
    status
    supportedSlots[]
    reason
```

约束：

- 这只是产品侧的运行时推导结果，不要求卡片增加声明；
- 无法可靠推导时必须使用 `unknown` 或 `unsupported`；
- 不得把“题材看起来像沙盘”当成引擎能力；
- 必须依据 `.dshcard` 现有 GameMode/状态事实推断，不要求用户维护能力表；
- 当前宿主是否提供足够的只读信息见 [`5x-host-capability-feasibility.md`](./5x-host-capability-feasibility.md)。

### 2.4 Slot Candidates

Page 2 只列出和本局有关的开局槽位：

```text
slotCandidate:
  slotId
  group                 protagonist | cast | placement | resources | world | rules
  label
  valueSummary
  valueOrigin           card | worldbook | derived | player | unknown
  evidenceRefs[]
  confidence
  requirement           required | optional
  status                ready | needs-choice | insufficient-evidence | unsupported
```

Page 2 不直接生成完整可玩状态；它只说明现有资料能够支持什么，并暴露缺口。

### 2.5 Diagnostics

至少包含：

- 资料不足；
- 来源读取失败或 revision 变化；
- 检测到多套互相冲突的世界设定；
- 卡片没有可用开场；
- 当前卡片的引擎能力无法可靠判断；
- 玩家选择的模式与当前可推导能力不一致。

诊断分为：

- `info`：解释性信息；
- `warning`：可继续；
- `blocked`：当前页无法继续，但不等于永久失败。

## 3. Page 3：起始包

### 3.1 场景开局最小槽位

场景开局默认只显示以下内容：

| 槽位 | 说明 | 默认要求 |
|---|---|---|
| `protagonist.displayName` | 玩家称呼 | 必填，可由宿主玩家名预填 |
| `protagonist.identity` | 身份、职业或与当前场景有关的角色 | 可选或按卡要求 |
| `scene.location` | 开场发生地点 | 必填 |
| `scene.time` | 开场时间、年代或相对时点 | 可选 |
| `cast.present[]` | 开场在场人物 | 可空 |
| `relationships[]` | 玩家与在场人物的初始关系 | 可选 |
| `scene.situation` | 一句话说明开场正在发生什么 | 必填 |
| `engine.programVariables` | 目标程序式引擎明确支持的状态或扩展变量 | 按能力 |

场景开局不要求填写经济、队伍、势力、长期日程和完整生理状态。

### 3.2 分节展示与扩展

Page 3 的表单按注册式分节渲染，不把人物、场景和关系直接写死在页面顺序中。

每个分节至少声明：

| 字段 | 作用 |
|---|---|
| `id` / `groupId` | 稳定节标识和所属分组 |
| `index` | 当前组内的可读顺序 |
| `eyebrow` / `title` / `description` | 节头文字 |
| `requiredFields[]` | 该节的必填槽位及错误摘要 |
| `summary(values)` | 收起后仍可浏览的当前值摘要 |
| `hasData(values)` | 可选节是否已有内容 |

展示规则：

- 默认展开第一个缺失必填节；
- 多节可以同时展开，节头始终显示完成状态与摘要；
- 折叠状态只属于前端临时展示，不写入 `sceneDraft`、revision 或程序变量；
- 返回前一 Stage 再重入时保留当前展开状态；
- 沙盘只在对应能力可用时追加分组和节定义，不为不支持的模块生成空表单。

### 3.3 沙盘开局扩展槽位

仅在可用能力明确支持时增加：

| 分组 | 典型槽位 |
|---|---|
| `cast` | 队伍成员、同行者、初始关系、在场/离场状态 |
| `placement` | 起始区域、具体地点、所属势力、地图落点 |
| `resources` | 金钱、装备、物资、住房、载具 |
| `world` | 时间、势力关系、危机、任务、初始事件 |
| `rules` | 难度、限制、可选规则、随机种子 |
| `protagonist` | 能力倾向、身份背景、动机 |

一个模块的状态必须是：

| 状态 | 行为 |
|---|---|
| `supported` | 可编辑并进入冻结配置 |
| `partial` | 仅可填写已知字段，并显示限制 |
| `unknown` | 不写成权威状态，必要时转成叙事资料 |
| `unsupported` | 不显示可编辑控件，不送入引擎 |

### 3.4 程序变量映射

场景和沙盘的最终值必须转换为目标程序式引擎可消费的程序变量：

```text
programVariableBinding:
  targetPath           引擎状态路径
  targetKind           core | extension
  value                 JSON 值
  type                 目标类型
  sourceRefs[]         开局来源
  consumption          consumed | declared-only | unknown
  risk                 适配风险
```

约束：

- `core` 只允许写入目标引擎现有状态；
- `extension` 只能写入目标引擎明确支持的扩展区；
- `declared-only` 表示值会被保存但引擎没有证明消费，必须提示；
- `unknown` 不得显示为已生效；
- 产品二不写 MVU `stat_data` 作为本链路输出。

### 3.5 值的来源

每个最终值至少保留一种来源：

- `player`：玩家直接填写；
- `card`：来自当前卡；
- `worldbook`：来自明确选择的世界书条目；
- `derived`：按确定性规则推导；
- `ai-confirmed`：AI 提议且玩家确认；
- `preset`：作者预设；
- `random`：可复现随机结果。

未确认的 AI 候选不能进入起始包。

## 4. Page 4：开场白输入

Page 4 接收已保存的完整起始包，但不修改起始包的机器状态。当前实现使用独立的 `openingDraft`：

```text
openingDraft:
  schemaVersion
  draftId
  revision
  cardId / cardRevision
  analysisId
  sourceDigest
  sceneDraftRef { draftId, revision }
  mode                    card | rewrite | custom
  sourceOpeningId         card/rewrite 时必填，custom 时为 null
  sourceOpeningLabel
  sourceOpeningDigest
  content                 最终开场正文，上限 12000 字
  contentDigest
  savedAt
```

约束：

- `card` 模式的正文由服务端从当前分析结果派生，浏览器不能替换；
- `rewrite` 必须绑定当前可用的原开场；
- `custom` 不绑定原开场，允许玩家自行编写；
- 服务端重新读取卡和选定来源，并核对 `analysisId`、卡 revision 和完整 `sceneDraft`；
- `sceneDraftRef` 变化时，旧开场标记为需要复查；
- 正文摘要由服务端重新计算；
- 只保存玩家最终选择的一个开场，不保存未选中的候选。

场景开局：

- 原开场是主要事实来源；
- 修改少量字段后出现冲突，默认提示，不阻止；
- 当前版本先提供原开场、手动改写和自定义，不自动生成 AI 候选。

沙盘开局：

- Page 3 的机器状态是权威；
- 原开场只提供候选事实和叙事风格；
- AI 或原开场不得静默修改资源、关系、地点或世界状态。

## 5. Page 5–6：冻结、引擎与通用前端

冻结后的起始包交给宿主和目标 `.dshcard` 程序式引擎。产品二不启动引擎。

```text
冻结起始包
  → 宿主创建本局
  → 目标 GameMode 初始化/扩展入口
  → 写入程序变量
  → 读取核对
  → 返回 Receipt
  → 宿主进入游玩
```

产品二通用游玩状态前端与卡内 `client.js` 同层级：

- 读取 `project()` 投影；
- 调用 `advance()` 提交操作；
- 可完全替换主题、布局、组件和页面；
- 不维护第二份权威状态；
- 不改变目标引擎状态结构、工具语义和推进规则。

## 6. 冻结边界

冻结时：

- 只保存最终选中的开场；
- 保存起始包的最终机器值；
- 保存每个值的来源引用和 revision/digest；
- 不保存未选中的开场候选；
- 不保存完整世界书正文；
- 不保存未确认的 AI 候选；
- 卡片或来源失效时，按既有 Snapshot/Request/Receipt 规则失败关闭。

## 7. 不属于本设计

- 机器可验证 JSON Schema；
- 宿主 GameMode 枚举接口；
- 产品二自有游戏引擎；
- 对目标 `.dshcard` 引擎源码的修改；
- MVU 变量写入作为本链路输出；
- AI 模型提示词和调用参数；
- 页面视觉和组件树；
- 卡片额外声明；
- 第二套人物卡、世界书或资料目录。
