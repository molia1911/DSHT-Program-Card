# 9D 真实卡解析质量回归与字符边界

- 阶段：9D 解析质量回归（延续 `rc.60` 之后的 9D/9E/9F 交接）
- 日期：2026-12-15
- 判定：`technical-preview`；解析仍需玩家审核，不是自动开局准确率承诺
- 相关实现：`opening-extraction.mjs`、`opening-analysis.mjs`、`opening-presets.mjs`、`opening-state-hints.mjs`、`opening-flow-view.mjs`

> 后续更新：2026-12-15 规则已升级为 `opening-extraction-rules-v4`，新增纯 JS 候选句召回、高精度显式角色/人物枚举/关系规则与字段级质量门禁。本文保留 v3 历史回归与当时真值基线；当前验收见 [`9d-lexical-recall-and-field-gate.md`](../../acceptance/9d-lexical-recall-and-field-gate.md)。

## 1. 现场问题

交接前真实卡样本曾生成类似以下摘要：

```text
你将作为 你，在 今天下午 的 <地点> 开始。
<另一段叙事中的前两句>
```

问题不在“摘要句子不好看”，而在不同来源被拼成了伪事实：

- `{{user}}` 标题的玩家条目没有进入玩家条目识别，`姓名：{{user}}` 也未被当作未解析宏；
- 结构化玩家身份（`身份：…`）没有作为候选；
- 开场叙事与 `<UpdateVariable>` / `<JSONPatch>` 状态块混在同一文本中扫描；
- 时间词跨句、跨引号任意拼接，导致对话中的“今天”与另一句的“下午”组成“今天下午”；
- 地点、时间和情境分别取自不同片段，摘要与权威状态不兼容；
- UI 在字段缺失时用“你 / 某个时刻”填句，把“未识别”伪装成了“已识别”。

## 2. 规则修正（`opening-extraction-rules-v3`）

1. **统一玩家条目识别**
   - 支持 `{{user}}`、`{user}`、`<user>`、`{{player}}`、`玩家`、`主角`、`persona` 等标题与键；
   - 主玩家条目优先于 `{{user}}的房间`、角色深度等派生条目；当前开场直接命中的条目次之；
   - `姓名：{{user}}`、`{{PERSON_*}}` 等未解析宏不作为玩家称呼候选；
   - 玩家条目中的结构化 `身份 / 职业 / 角色定位` 可映射到 `protagonist.identity`。
2. **先分叙事与状态，再提取**
   - 解析前移除 `UpdateVariable`、`JSONPatch`、`Analysis`、`StatusPlaceHolderImpl`、`options`、`stat_data`、`initvar`、`opening_state` 控制块；
   - 识别 `当前场景 / 当前地点 / 当前时间 / 时段 / 日期 / 季节 / 情境 / 场景描述`；
   - 结构化当前场景与时间优先于叙事中的泛化地点和时间词；
   - 当结构化地点与叙事摘要不一致时，`scene.situation` 使用状态块摘要，而不是把两段内容拼成矛盾事实。
3. **时间只在同句内组合**
   - 先移除成对引号内的对话文本；
   - 仅在同一句、相对词与时段词距离不超过 28 个字符时组合；
   - 不再跨句组合“今天”和“下午”，也不把相对词与另一句时段词拼在一起；
   - 没有结构化时间时，按出现顺序保留最多 3 个有证据候选。
4. **情境与地点同源**
   - 若结构化地点存在且叙事前两句不含该地点，返回有界的“…当前场景/当前时间…”摘要；
   - 草稿页缺失态不再输出“你将作为 你，在某时刻…”；只展示已确认事实，未确认字段使用“待确认”文案。
5. **字符上限与截断**
   - 保留资源安全上限：开场存储 12,000 字、总开场 2 MiB、最多 256 开场、开场字段 120/240/160/600、世界书 120 条读取上限等；
   - 这些上限用于防 DoS、存储和模型预算，不是示例错配的原因；
   - 对超长开场，最多有界扫描首 48,000 字与尾 16,000 字，把尾部结构化状态与 `<initvar>` / `<stat_data>` 种子以有界 hint 保留；正文仍按 12,000 字保存，完整原文 Digest 不变；
   - 提取摘要上限 240 与玩家可编辑上限 600 的差异保留为“提取摘要 / 手工编辑”语义，不在 JSON 校验中混淆。
6. **冻结边界**
   - 提取规则版本变更会改变新分析的摘要；已有冻结快照不原地改写，不要求回写旧 Session。

## 3. 真实卡质量矩阵

只读目录：隔离 4E Profile 的真实卡目录（16 张样本）。报告只写入仓库外 `/tmp`，不复制卡片正文、世界书或开场文本。

| 指标 | 修正前 | 修正后 |
|---|---:|---:|
| 可分析卡片 | 16 / 16 | 16 / 16 |
| 人工真值字段（10 卡） | 60 | 60 |
| 自动准确 | 21 / 60（35.0%） | 24 / 60（40.0%） |
| 精确匹配（含非歧义） | 22 / 60（36.7%） | 25 / 60（41.7%） |
| 误报值 | 35 | 22 |
| 漏报值 | 39 | 43 |
| 歧义字段 | 17 | 7 |
| 需关注字段 | 81 / 96 | 70 / 96（72.9%） |
| 人工补全字段（真值声明） | 54 / 60 | 54 / 60 |

特征覆盖保持不变：单开场 6、多开场 10、`<initvar>` 4、MVU 6、HTML 封面 1、问询 2、工坊 1、加密占位 5、超长世界书 6、超长开场 5、`worldbook-read-truncated` 1、`opening-text-truncated` 1；真实样本仍未检出 `<stat_data>`，该路径由合成回归覆盖。

漏报增加来自：不再把跨句/跨引号的相对词候选补进时间，宁缺不伪造；地点仍可能被世界书泛化词干扰，关系和在场人物仍有大量需要 AI 残差或人工补全的项。该矩阵的目的在于降低误报和歧义，而不是宣称自动准确率已达到可无人审核的水平。

## 4. 自动化回归

新增/强化测试：

- `packages/dsht-program-card/tests/opening-extraction.test.mjs`
  - 结构化状态覆盖叙事、玩家条目和身份宏去污；
  - 同句时间组合、跨句/引号不拼接；
  - 超长开场尾部状态 hint；
  - 玩家条目与当前开场命中条目保留在 90 条世界书预算内；
- `packages/dsht-program-card/tests/opening-presets.test.mjs`
  - 超长开场尾部 `<initvar>` 状态种子；
- `packages/dsht-program-card/tests/opening-flow-view.test.mjs`
  - 原有 Stage 3/4/5 摘要兼容；Runtime 摘要缺失态不伪造识别结果。

最终 `npm run check` 见 [`STATUS.md`](../../../STATUS.md) 与 [`9g-internal-beta-readiness.md`](../../acceptance/9g-internal-beta-readiness.md)；质量矩阵命令：

```bash
node scripts/acceptance-9d-quality.mjs \
  --cards-dir=<isolated-read-only-card-directory> \
  --truth=<outside-repo-truth-json> \
  --output=<outside-repo-report-json>
```

## 5. 边界

- 不将真实卡正文、世界书正文、开场正文或人工真值写入仓库；
- 不把 `scene-core` 解析规则扩成通用游戏引擎；
- 不自动把 MVU / `<initvar>` / `<stat_data>` 转成程序式 Runtime；这些标签仍只作源内容分析与状态种子显示；
- 无适配器时继续 `unavailable`，解析修正不放宽 9D/9E/9F 的失败关闭门禁。
