# 9D 纯 JS 候选召回、高精度提取与字段级门禁

- 阶段：9D 解析质量强化
- 日期：2026-12-15
- 判定：`technical-preview`；不引入模型、embedding 或第三方运行时依赖
- 相关实现：`opening-candidate-recall.mjs`、`opening-extraction.mjs`、`scripts/acceptance-9d-quality.mjs`

## 1. 本次范围

按改造顺序落地纯 JS 候选召回、高精度字段规则和字段级回归门禁。语义向量召回暂不引入模型，仅预留可插拔的 `semanticScores` 入参；当前生产链路不传入该参数，也不发起任何模型调用。

明确不做：

- 不安装 HanLP、GLiNER、Transformers.js、ONNX、PyTorch 或本地方言/中文模型；
- 不新增运行时依赖，不复制真实卡正文、世界书或开场正文到仓库；
- 不改变 `openingExtraction` 的公开 Schema、页面结构、Release、Session 或 Runtime 行为；
- 不把候选召回结果当作已确认字段，证据不足时仍保持 `missing` 或 `ambiguous`。

## 2. 纯 JS 候选句召回

新增 `opening-candidate-recall.mjs`，规则版本 `opening-recall-lexical-v1`：

- **切句与偏移**：按句末标点、换行和引号/括号深度切句，保留原文字符区间 `start/end`；引号内标点不错误断开外层句子，长句有界再切分。
- **词典匹配**：从人物别名、地点名称、玩家称呼构建有界词典，使用 Aho-Corasick 精确查找；大小写折叠，不把卡片文本拼进动态正则。
- **BM25 排序**：中文采用单字与 bigram 词项，英文按单词词项，实体命中额外提供 `kind` 词项；按字段查询词做确定性 BM25 排序，返回受限 top-K 候选句及 span。
- **资源上限**：最多扫描 12,000 字符、480 句，单句上限 400 字符，词典最多 256 项，每字段最多 8 个候选。
- **可插拔接口**：`semanticScores` 可按字段传入预计算的句子分数数组或 `{ index, score }` 列表，用于后续独立 sidecar；当前不内置模型、不发起网络或推理调用。

## 3. 高精度字段规则

提取规则升级为 `opening-extraction-rules-v4`，`sourceDigest` 同时绑定召回规则版本：

1. **显式开局设定句**：识别 `你将作为 ...，在 ... 的 ... 开始`、`作为「身份」的<称呼>，你...`、`身为...的...，你...`。显式开局句可提供地点、时间和身份；未解析的 `你`、`{{user}}`、`{{PERSON_*}}` 等不冒充玩家称呼。
2. **世界书与候选句协同**：地点与时间先使用候选句排序结果提升置信度，再回退到原有全量扫描；时间仍遵守“同句相对词 + 时段组合、忽略引号对话、不跨句拼接”的原有边界。
3. **显式人物枚举**：支持 `在场人物：A、B`、`身旁站着 A、B` 等明确枚举，并排除主角、代词和明显的动作从句；人物条目仍提供基础别名证据。
4. **开局关系**：从候选句中识别 `<人物>是你的旧友`、`<人物>与你是...` 等玩家指向关系，与人物条目关系合并去重；没有玩家指向的背景传记不产生关系。
5. **情境去噪**：显式开局设定句不作为叙事正文进入 `scene.situation`；成对 Markdown 强调标记在展示文本中剥离。

示例回归：`你将作为 你，在 今天下午 的 别墅客厅 开始。` 现在得到 `scene.location = 别墅客厅`、`scene.time = 今天下午`，不会把 `你` 写成玩家称呼或身份，也不会把 `今天下午 的 别墅客厅` 写成地点。

## 4. 字段级回归门禁

`scripts/acceptance-9d-quality.mjs` 扩展字段级指标，报告仍不包含卡片正文、候选值或真值：

- 每字段与总体：`precision / recall / f1`、`candidateHitRate`、匹配值/预测值/期望值计数；
- 误报、漏报、歧义、缺失、需关注、人工补全比例；
- `groundedCases / groundingFailureCases`：每个候选的证据必须存在于字段证据中且带 SHA-256 摘要；
- `schemaValidation`：再次执行 `validateOpeningExtraction`，统计 Schema 校验失败率；
- `fieldGate.passed` 与总 `gatePassed`：字段 Schema 或证据 grounding 失败会阻断门禁。

## 5. 实际结果

### 自动化

| 检查 | 结果 |
|---|---|
| `node --test packages/dsht-program-card/tests/opening-candidate-recall.test.mjs` | 6/6 通过：切句 span、引号、Aho-Corasick、BM25、边界、可选语义分数 |
| `node --test packages/dsht-program-card/tests/opening-extraction.test.mjs` | 26/26 通过：含显式开局句、角色句、人物枚举、关系、未解析宏去污 |
| `node --test packages/dsht-program-card/tests/acceptance-9d-quality.test.mjs` | 3/3 通过：字段 P/R/F1、候选命中率、Schema/grounding 门禁、无正文输出 |
| `npm run check` | 通过：790 项 Node 核心测试、51 项 fixture 测试、263 项 Python 契约测试；25 个生产 Schema；83 个生产源文件与 3 个入口文件 |
| `git diff --check` | 通过，无输出 |

### 真实卡只读质量矩阵

主卡库（17 张）与隔离 4E 卡库（16 张）均只读扫描，报告写入仓库外 `/tmp`：

| 样本 | 分析成功 | 失败 | 字段数 | 证据 grounding | Schema 失败 | ready / ambiguous / missing |
|---|---:|---:|---:|---:|---:|---|
| 主卡库 | 17 / 17 | 0 | 102 | 102 / 102 | 0 | 29 / 7 / 66 |
| 隔离 4E | 16 / 16 | 0 | 96 | 96 / 96 | 0 | 26 / 7 / 63 |

与 v3 基线对比：

- 主卡库仅 `灰轮行会 · The Ashen Caravan.json` 的 `protagonist.displayName` 和 `protagonist.identity` 从 `missing/0` 变为 `ready/1`；其余字段状态与候选数无变化。
- 隔离 4E 的所有字段状态与候选数无变化，无新增误报、歧义或失败。
- 本轮未找到可读取的人工真值文件；因此不更新旧文档中的 10 卡真值准确率，也不把结构性门禁通过描述为人工准确率提升。旧 v3 真值基线仅保留为历史记录。

## 6. 边界

- 真实卡目录未写入，卡片与 plugin-data 未修改；本轮未安装或重启宿主；
- `openingExtraction` 公开输出字段保持不变，旧冻结快照不原地改写；
- 规则版本变化只影响新分析和新 `sourceDigest`；
- 真实第三方 Adapter、Release 物理删除和 9G 正式发布仍按原有路线处理。
