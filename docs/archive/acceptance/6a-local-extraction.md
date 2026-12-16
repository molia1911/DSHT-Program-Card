# 6A 本地抽取验收

- 状态：自动化门禁通过
- 日期：2026-12-12
- 补验：2026-12-13 增加结构标题和元开场防污染用例
- 契约：[`6a-opening-extraction.md`](../architecture/6a-opening-extraction.md)
- 路线：[`roadmap-6x.md`](../roadmaps/roadmap-6x.md)

## 1. 验证范围

本验收只证明产品二可以在不调用模型和网络的情况下，从当前卡、开场和受限世界书条目生成确定性的 `openingExtraction`。

不证明：

- Page 2–4 已经展示或采用这些候选；
- AI 残差请求已经实现；
- Page 5 冻结或 Page 6 引擎交接已经完成；
- 任意复杂卡都能得到完整或高置信度字段。

## 2. 门禁矩阵

| ID | 场景 | 期望 | 自动化证据 |
|---|---|---|---|
| 6A-01 | 普通卡有显式身份、地点、时间和人物 | 生成有来源证据的候选 | `opening-extraction.test.mjs` |
| 6A-02 | 复杂世界书 | 只输出受限摘录，不复制完整条目 | `opening-extraction.test.mjs` |
| 6A-03 | 中英文关键词 | `You are`、`Location`、`dusk` 与中文规则共用槽位契约 | `opening-extraction.test.mjs` |
| 6A-04 | 两个冲突地点 | 保持 `ambiguous`，不自动选择 | `opening-extraction.test.mjs` |
| 6A-05 | 无叙事证据 | 保持 `missing`，AI 计划为空 | `opening-extraction.test.mjs` |
| 6A-06 | 规则类世界书条目 | 程序变量保持 `unsupported`，不进入 AI | `opening-extraction.test.mjs` |
| 6A-07 | 相同输入重复分析 | 字段、摘要、覆盖度和 AI 计划完全一致 | `opening-extraction.test.mjs` |
| 6A-08 | AI 计划 | 只包含 `requiresAi=true` 且有证据的槽位 | `opening-extraction.test.mjs` |
| 6A-09 | 未知槽位 | 校验失败关闭 | `opening-extraction.test.mjs` |
| 6A-10 | 伪造 origin | 校验失败关闭 | `opening-extraction.test.mjs` |
| 6A-11 | 超长候选 | 校验失败关闭 | `opening-extraction.test.mjs` |
| 6A-12 | 分析过程 | 宿主 `runTask` 从未被调用 | `opening-extraction.test.mjs` |
| 6A-13 | 结构标题、规则标题和元开场 | 不进入人物、关系、地点或情境候选 | `opening-extraction.test.mjs` |

## 3. 当前输出

- 9 个版本化槽位，覆盖 Page 3 场景字段、Page 4 开场引用和后续程序变量占位；
- `ready / ambiguous / missing / unsupported` 四态；
- 每条候选的规则 ID、置信度、来源和最多 120 字符证据；
- `coverage` 与字段状态严格对应；
- `aiRequestPlan` 不包含已就绪、未支持、玩家专属或无证据字段；
- `sourceDigest` 与 `extractionId` 对相同输入保持稳定；
- `validateOpeningExtraction()` 对未知槽位、非法 origin、超长值、伪造证据和计划不一致失败关闭。

## 4. 验证结果

| 检查 | 结果 |
|---|---|
| 6A 专项测试 | 8 项通过 |
| 现有 Page 2 分析测试 | 7 项通过 |
| Node 核心测试 | 585 项通过 |
| 生产包边界 | 64 个生产源文件和 3 个入口文件通过 |
| 完整 `npm run check` | 10 个规则文件、10 个生产 Schema、两个 fixture、585 项 Node、51 项 fixture、222 项 Python 全部通过 |

该记录对应 2026-12-12 的 6A 执行结果，以及 2026-12-13 的结构标题/元开场防污染补验。

## 5. 后续

6A 完成后进入 6B：

1. Page 2 展示本地覆盖度、证据和缺口；
2. Page 3 把本地候选作为可确认的预填值，不覆盖玩家已保存值；
3. Page 4 复用受限开场引用；
4. 卡片、来源或草稿 revision 变化时标记本地解析 stale；
5. 6B 页面接入完成前，不开始 6C 的 AI 调用。
