# 6C AI 残差候选

- 状态：已实现，并通过自动化、真实 Gemma4-26B 隔离验收和真实 cache miss 取消验收
- 日期：2026-12-12
- 前置：[`6A 本地抽取`](./6a-opening-extraction.md)、[`6B 页面接入`](./6b-local-extraction-integration.md)
- 决策：[`0006`](../../decisions/0006-local-extraction-ai-residual-and-freeze.md)

## 1. 目标

6C 只处理本地规则仍标为 `requiresAi=true` 的槽位。页面打开、刷新、阶段切换和本地候选点击都不会调用模型；只有玩家在已保存起始包后明确点击“AI 补足剩余字段”才发起一次请求。

## 2. 调用链

```text
已保存 sceneDraft
  → buildOpeningAiRequest
  → 只选择 requiresAi=true 的槽位
  → 最多 8 个槽位、每槽 3 条最短证据
  → tavern.member + tavern.runTask
  → 严格解析标准 candidates[] 或槽位映射 JSON
  → aiCandidateSet
  → 玩家逐项接受或拒绝
  → 接受只填入当前编辑器
  → 玩家再次保存 sourceDraft
```

AI 使用宿主当前对局模型，不接入产品二自己的模型账户，不读取完整卡片或整本世界书。

## 3. 预算与请求

| 项目 | 限制 |
|---|---|
| 输入 | `6000` 字符 |
| 输出 | `3000` 字符 |
| 槽位 | `8` |
| 候选总数 | `12` |
| 单槽候选 | `3` |
| 并发 | 同一局 `1` 个 |
| 自动重试 | 无 |

请求摘要绑定 `analysisId`、卡 revision、`sceneDraft` revision、抽取摘要和提示词版本。提示词 `opening-ai-residual-v3` 显式提供每个槽位的 `allowedEvidenceRefIds` 和 `valueShape`。同一摘要、草稿 revision 和提示词版本命中缓存时直接复用，不重复调用模型。

## 4. 候选校验

服务端拒绝：

- 未知或非残差槽位；
- 伪造的 `evidenceRefIds`；
- 非法 JSON、空响应或超长响应；
- 超长文本、列表、关系或非法置信度；
- 重复候选、超过单槽或总数限制；
- 不在当前允许集合内的来源引用。

模型可以返回标准 `{ candidates: [...] }`，也可以返回 `{ "slotId": [candidate, ...] }` 映射；后者只允许使用本次请求的槽位键，并在展开后执行完全相同的逐项校验。其他额外字段仍失败关闭。

候选默认 `pending`。接受后只变更浏览器编辑器，不自动保存、冻结或启动引擎。`candidateSet` 由服务端规范化并以 revision 保护写入单局信封。

## 5. 取消与迟到结果

同一局只允许一个在途请求。取消会中止宿主任务并移除活动令牌；迟到结果即使返回，也不能写入候选集。失败后本地草稿和手动编辑仍完整可用。

`rc.27` 已在全新隔离临时局完成真实 cache miss 取消：请求运行约 `11.9` 秒后由玩家取消，宿主在约 `46 ms` 内标记 `MODEL_STREAM_ABORTED`。等待 `190` 秒后，候选集仍为空、草稿 revision 未变化，插件数据文件也未发生写入。

## 6. 跨草稿 provenance

AI 候选绑定发起时的草稿 revision。玩家接受候选并保存后，草稿 revision 会前进，因此旧候选集不再允许继续接受新候选；但已经接受且值仍与最终草稿一致的候选，可以在 Page 5 冻结时作为来源 provenance 保留。

该规则只用于保留已确认候选，不放宽 `updateResidualCandidate` 的严格 stale 检查。

## 7. 边界

- 不发送完整卡或整本世界书；
- 不让 AI 生成玩家称呼或程序变量；
- 不让 AI 直接冻结、启动引擎或生成 Receipt；
- 不保存模型隐藏推理或完整原始响应；
- 不新增第二套卡库、世界书库或能力管理页。
