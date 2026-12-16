# 6C AI 残差候选验收

- 状态：自动化、隔离失败关闭、真实 Gemma 返回、缓存复用和真实 cache miss 取消通过
- 日期：2026-12-12
- 架构：[`6c-ai-residual-candidates.md`](../architecture/6c-ai-residual-candidates.md)

## 1. 自动化门禁

| ID | 场景 | 期望 | 证据 |
|---|---|---|---|
| 6C-01 | 本地 `ready` 槽位 | 不进入 AI 请求 | `opening-ai-candidates.test.mjs` |
| 6C-02 | 输入超过 6000 字符 | 请求前失败关闭 | `opening-ai-candidates.test.mjs` |
| 6C-03 | 输出超过 3000 字符 | 不解析、不写候选集 | `opening-ai-candidates.test.mjs` |
| 6C-04 | 伪造证据或未知槽位 | 整批拒绝 | `opening-ai-candidates.test.mjs` |
| 6C-05 | 超长文本或非法置信度 | 整批拒绝 | `opening-ai-candidates.test.mjs` |
| 6C-06 | 候选接受 | 只改编辑器，不自动保存 | `opening-flow-view.test.mjs` |
| 6C-07 | 取消后的迟到结果 | 不进入候选集 | `opening-setup-gate.test.mjs` |
| 6C-08 | 已接受并保存的候选 | 最终冻结保留 candidate ID | `opening-setup-gate.test.mjs` |
| 6C-09 | 候选状态并发更新 | repository revision 冲突失败关闭 | `opening-session-repository.test.mjs` |
| 6C-10 | 模型使用槽位映射输出 | 规范化为候选数组后逐项执行同等校验 | `opening-ai-candidates.test.mjs` |

## 2. 当前结果

- Node 核心测试 `584` 项通过。
- 6C 专项覆盖请求预算、证据绑定、候选解析、取消和 provenance。
- 页面测试证明接受候选后不会隐式调用 `saveSceneDraft`。

## 3. 隔离宿主验收

- 候选包：`dsht-program-card@0.1.0-rc.27`。
- 宿主：隔离 DSH `3382`，插件状态 `ok: true`。
- 模型：本地 Gemma4-26B，宿主 provider `gemma26b-local`。
- Stage 3 点击“AI 补足剩余字段”后，真实请求耗时约 `92` 秒并返回 `3` 个候选。
- 候选集 revision `1`，提示词版本 `opening-ai-residual-v3`；返回 `protagonist.identity`、`scene.time` 和 `cast.present`。
- 接受 `1` 个候选后只更新编辑器，草稿仍为 revision `7`，没有自动保存或冻结。
- 再次点击请求时，同一输入摘要、草稿 revision 和提示词版本直接命中缓存，没有重复调用模型。
- `rc.24` 的端点不可用失败关闭仍保留历史记录：请求报错后不写入候选，页面恢复可操作状态。
- 真实模型首轮暴露跨槽位证据、数组/字符串混用和槽位映射输出三类不兼容；最终通过显式证据/类型契约和受控映射解析修正。
- 在全新临时局 `session-7ed6b428-2f37-4539-b03f-f4e4c226e997` 中保存唯一输入和草稿 revision `1`，确认没有历史候选集后发起真实 cache miss 请求。
- 宿主记录请求于 `2026-12-13T07:35:35.603Z` 启动，`07:35:37.262Z` 收到首个输出；玩家于 `07:35:47.500Z` 取消，宿主于 `07:35:47.546Z` 标记 `interrupted`，取消到停止约 `46 ms`。
- 模型请求实际持续 `11,943 ms`，中断原因为 `MODEL_STREAM_ABORTED`，响应文本为空，没有形成可写入的候选。
- 取消后页面恢复“AI 补足剩余字段”，并显示“后台任务已停止”；草稿仍为 revision `1`。
- 等待 `190` 秒后再次核对，`aiCandidateSet` 仍为 `null`，草稿 revision 仍为 `1`，插件数据文件 SHA-256 和 mtime 均未变化。

## 4. 尚未证明

- 复杂真实卡上的模型返回结构稳定性；
- 复杂真实卡上的 candidate UI 密度和人工确认体验。
