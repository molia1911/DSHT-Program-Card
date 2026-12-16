# 6D Page 5 审核与冻结

- 状态：已实现并通过自动化验收
- 日期：2026-12-12
- 前置：[`6C AI 残差候选`](./6c-ai-residual-candidates.md)

## 1. 服务端重算

Page 5 不信任浏览器提交的审核结论。`buildOpeningReview` 每次读取当前：

- 卡片身份与 revision；
- `analysisId` 与来源摘要；
- 已保存 `sceneDraft`；
- 已保存 `openingDraft`；
- 已接受且值仍匹配的 AI 候选。

审核项分为：

| 类型 | 行为 |
|---|---|
| `technical` | 阻止冻结 |
| `narrative` | 只提示，不阻止冻结 |
| `info` | 解释当前上下文 |

技术阻断包括草稿缺失、必填值缺失、卡片/来源/revision 不匹配、开场草稿失效和 draft 引用失效。

## 2. 冻结快照

`buildFrozenOpening` 生成唯一 `frozenOpening`：

```text
冻结 revision
卡片 { cardId, revision }
analysisId / sourceDigest
最终 sceneDraft values 与 origins
最终一个 opening
usedCandidateIds
sources / entries
technical / narrative / info 代码
snapshotDigest
```

冻结只保存产品二快照，不启动目标引擎、不写 MVU、不生成 Receipt。

## 3. 幂等与 stale

- 相同 summary 且旧快照仍有效时重复冻结返回同一快照。
- 起始包、开场、卡 revision、来源摘要或 AI 候选接受状态变化后，旧快照标记 stale。
- 旧快照 stale 后再次冻结会增加 `frozenRevision`。
- repository 只接受与服务端计算一致的冻结 revision 和摘要结构。

## 4. 页面边界

Page 5 只展示最终状态和问题，不提供第二套完整编辑表单。技术项提供返回 Page 3/4 的定向按钮；叙事提示允许保留原文并继续。

## 5. AI provenance

AI 候选绑定旧 `sceneDraft` revision 时不能继续接受新候选；但已接受且保存后的值仍可被 Page 5 识别。冻结只记录值仍与最终草稿一致的 candidate ID。
