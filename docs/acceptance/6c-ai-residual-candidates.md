# 6C AI 残差候选验收

- 状态：自动化与隔离失败关闭通过；真实本地模型返回仍阻塞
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

## 2. 当前结果

- Node 核心测试 `583` 项通过。
- 6C 专项覆盖请求预算、证据绑定、候选解析、取消和 provenance。
- 页面测试证明接受候选后不会隐式调用 `saveSceneDraft`。

## 3. 隔离宿主验收

- 候选包：`dsht-program-card@0.1.0-rc.24`。
- 宿主：隔离 DSH `3382`，插件状态 `ok: true`。
- Stage 2 显示本地解析、`4` 个 AI 残差槽位和预计 `541` 字符输入。
- Stage 3 点击“AI 补足剩余字段”后，宿主后台任务实际启动。
- 本地端点 `127.0.0.1:18080` 未监听，宿主记录 `ECONNREFUSED`。
- 请求失败后页面恢复按钮状态，没有写入候选集，也没有保存草稿或改变冻结状态。
- 该结果证明真实宿主调用链、错误传播和失败关闭生效，不等于真实模型成功。

## 4. 尚未证明

- 隔离 DSH 中真实本地模型返回结构是否稳定；
- 宿主取消 API 在长响应下的实际时延；
- 复杂真实卡上的 candidate UI 密度和人工确认体验。

当前本地端点、`8190` 和 Ollama 均没有可用模型；这些项目必须在有模型服务后补验，不能以测试替身冒充 6C 完整体验验收。
