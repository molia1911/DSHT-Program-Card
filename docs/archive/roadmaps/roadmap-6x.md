# 6X：本地解析、AI 残差、审核冻结与引擎交接

- 状态：6A–6C 已完成；6D 完成；6E 适配器协议与失败关闭完成，真实目标引擎闭环受阻
- 更新日期：2026-12-12
- 前置基线：5D Page 1–4 连续开局工作台已完成
- 决策依据：[`0006-local-extraction-ai-residual-and-freeze.md`](../../decisions/0006-local-extraction-ai-residual-and-freeze.md)

## 1. 目标

6X 在已完成的 Page 1–4 上补完：

- 通用字段、关键词和规则语义的本地确定性解析；
- 仅针对残差字段的可选 AI 候选；
- Page 5 的来源审核、技术错误、叙事提示和冻结；
- Page 6 的目标程序式引擎交接、读回核对和 Receipt。

调整后的顺序是：先用本地脚本解析降低成本，再让 AI 处理真正的语义缺口。AI 不是默认解析入口。

```text
Page 1–2 关联与资料范围
  → 本地字段/关键词/规则语义抽取
  → Page 3–4 使用本地候选并允许玩家修改
  → 只对 missing/ambiguous 槽位请求 AI 残差
  → Page 5 审核和冻结
  → Page 6 目标引擎交接
```

## 2. 阶段总览

| 阶段 | 目标 | 当前状态 |
|---|---|---|
| 6A | 通用字段与本地解析契约 | 已完成 |
| 6B | Page 2–4 本地解析接入 | 已完成 |
| 6C | AI 残差候选与 Token 控制 | 自动化、真实 Gemma、缓存、cache miss 取消与候选审核完成 |
| 6D | Page 5 审核与冻结 | 自动化、隔离视觉与刷新完成 |
| 6E | Page 6 引擎交接与 Receipt | 适配器、隔离 unavailable 与失败关闭完成；真实引擎闭环阻塞 |

## 3. 6A：通用字段与本地解析契约

当前状态：已完成。实现见 [`6a-opening-extraction.md`](../architecture/6a-opening-extraction.md)，自动化门禁见 [`6a-local-extraction.md`](../acceptance/6a-local-extraction.md)。本阶段只新增分析输出，不调用模型、不修改 Page 2–4 草稿，也不执行冻结。

### 工作项

- 定义版本化 `openingExtraction`、字段候选、证据和覆盖度结构。
- 建立通用槽位目录，覆盖 Page 2/3/4 所需字段，而不是按单卡硬编码。
- 实现文本规范化、CJK/英文别名、关键词词典和短语规则。
- 复用并扩展现有世界基底、语气、玩法重心和条目类型规则。
- 为卡片直接字段和世界书结构证据建立确定性提取。
- 对每个字段输出 `ready / ambiguous / missing / unsupported`、规则 ID 和 `requiresAi`。
- 生成 `aiRequestPlan`，只列需要 AI 的槽位和估算输入字符数。
- 增加普通卡、复杂世界书卡、同义关键词、冲突证据和无证据场景测试。

### 门禁

- 测试过程中不调用模型或网络。
- 同一来源摘要和规则版本得到相同输出。
- 不返回完整世界书正文，不复制卡片或世界书。
- 没有证据的槽位保持缺失或模糊，不臆造权威值。
- 未知槽位、非法规则输出和超长候选失败关闭。

## 4. 6B：Page 2–4 本地解析接入

当前状态：页面接入、自动化门禁和隔离宿主视觉验收均已完成。实现见 [`6b-local-extraction-integration.md`](../architecture/6b-local-extraction-integration.md)，验收见 [`6b-local-extraction-ui.md`](../acceptance/6b-local-extraction-ui.md)。

### 工作项

- Page 2 首屏先展示本地解析出的世界风格、资料覆盖度和证据。
- Page 3 使用本地候选预填玩家称呼、地点、时间和情境，并标明来源。
- Page 4 展示已识别的开场候选和与起始状态明显冲突的提示。
- 增加“已解析 / 待确认 / 需要 AI”的字段统计和证据展开。
- 玩家修改后的值必须转为 `player` 来源，不被后台重算静默覆盖。
- 来源、卡片或草稿 revision 变化时，旧解析结果标记 stale。
- 返回阶段时保留本地解析和当前编辑状态。

### 门禁

- 页面打开和阶段切换不调用 AI。
- 本地解析不覆盖玩家已确认值。
- Page 2–4 仍只通过现有草稿和窄 RPC 写入。
- 390px、深海/晨雾主题和键盘路径继续保持可用。
- 复杂卡不出现全量条目平铺或页面级横向溢出。

## 5. 6C：AI 残差候选与 Token 控制

当前状态：自动化、真实 Gemma4-26B 返回、缓存复用、cache miss 长响应取消和候选审核完成。实现见 [`6c-ai-residual-candidates.md`](../architecture/6c-ai-residual-candidates.md)，验收见 [`6c-ai-residual-candidates.md`](../acceptance/6c-ai-residual-candidates.md)。

### 工作项

- 注册专用后台 Agent 成员，使用宿主 `ctx.tavern.runTask()`。
- 新增 `generateResidualCandidates` 和 `cancelResidualCandidates` 窄操作。
- 只发送 `requiresAi=true` 的槽位、当前草稿必要值和最高分证据。
- 服务端严格解析结构化候选，校验槽位、来源、长度、置信度和数量。
- 增加 `aiCandidateSet`：输入摘要、提示词版本、候选状态和生成时间。
- 玩家逐项接受或拒绝；接受只填入编辑器，不自动保存或冻结。
- 增加取消、超时、空响应、非法 JSON、重复调用和迟到结果处理。

### 默认预算

| 项目 | 默认门禁 |
|---|---|
| AI 输入 | 不超过 `6000` 字符 |
| AI 输出 | 不超过 `3000` 字符 |
| 待补槽位 | 最多 `8` 个 |
| 候选总数 | 最多 `12` 个 |
| 单槽候选 | 最多 `3` 个 |
| 并发 | 同一局同一时间 `1` 个 |
| 自动重试 | 不自动重试 |
| 缓存 | 同输入摘要、草稿 revision、提示词版本复用 |

### 门禁

- AI 输入不包含完整卡片或整本世界书。
- 页面渲染、刷新、阶段返回和缓存命中不重复请求模型。
- 伪造来源、未知槽位、超长输出和非法候选全部拒绝。
- 取消后迟到结果不能进入候选集。
- 本地解析已经 ready 的字段不会再次发送给 AI。
- 失败后玩家仍可完成手动开局。

## 6. 6D：Page 5 审核与冻结

当前状态：自动化、隔离视觉与刷新验收完成。实现见 [`6d-opening-review-freeze.md`](../architecture/6d-opening-review-freeze.md)，验收见 [`6d-opening-review-freeze.md`](../acceptance/6d-opening-review-freeze.md)。

### 工作项

- 新增服务端可重算的 `openingReview`，分 technical、narrative 和 info。
- 技术阻断检查卡片 revision、`analysisId`、来源摘要、完整起始包、opening stale 和交接能力。
- 叙事检查地点、时间、身份、人物、关系和语气冲突；默认只提示。
- Page 5 展示最终起始状态、最终开场、来源证据、技术错误、叙事提示和采用过的 AI 候选。
- 每条问题提供返回 Page 3/4 的定向修改入口，不提供第二次完整编辑。
- 新增 `readOpeningReview` 和 `freezeOpeningSetup`。
- 冻结生成唯一 `frozenOpening` 快照和规范化 Digest。
- 已冻结后再次修改草稿时，旧快照标记 stale，并要求重新冻结。

### 门禁

- 技术阻断存在时不能冻结。
- 叙事 warning 不阻止冻结。
- 冻结不启动目标引擎，不生成 Receipt。
- 旧 revision、旧来源和伪造摘要失败关闭。
- 只保存最终选中的一个开场，不保存全部候选。
- 刷新、重启和重复冻结请求有确定结果。

## 7. 6E：Page 6 引擎交接与 Receipt

当前状态：显式适配器协议、服务端 Receipt、隔离 unavailable 和无适配器失败关闭已完成。实现见 [`6e-engine-handoff.md`](../architecture/6e-engine-handoff.md)，验收见 [`6e-engine-handoff.md`](../acceptance/6e-engine-handoff.md)。

当前公开宿主 API 不能跨插件调用或读回任意 GameMode，现有真实程序式卡也不接受起始包注入，因此“至少一张真实程序式卡完整链路”门禁仍未通过。

### 工作项

- 定义 `frozenOpening` 到目标 `.dshcard` 引擎的适配器接口。
- 只使用目标引擎明确支持的初始化入口或扩展变量区。
- 初始化后读取投影或状态以核对实际接收值。
- 生成可验证 Receipt，并绑定冻结快照 Digest、目标卡 revision 和引擎版本。
- 引擎拒绝、字段未消费、部分写入和超时都必须明确显示。
- 至少在一张真实程序式卡上验证一条完整链路。

### 门禁

- 不修改目标引擎源码。
- 不把 MVU `stat_data` 当作本链路输出。
- 没有受支持入口时明确失败或降级。
- Receipt 不能由浏览器伪造，重复请求必须幂等。
- 只有读回证明的值才显示为已生效。

## 8. 明确不做

- 第二套卡片或世界书管理；
- 额外卡片声明和能力表；
- 让 AI 读取完整卡或整本世界书；
- 页面打开时自动调用 AI；
- 用本地规则或 AI 自动冻结；
- Page 5 变成第二套编辑工作台；
- 在 6X 中提前处理 production Catalog、License 和正式发布。

## 9. 当前下一步

1. 在复杂真实卡上验收 AI 候选的密度、人工确认体验和返回结构稳定性。
2. 等待宿主公开跨插件 GameMode 调用/读回 API，或让目标 `.dshcard` 显式注册 6E 适配器。
3. 在真实程序式卡完成一次“冻结 → 初始化 → 读回 → Receipt”后，才把 6E 标记为完整。
