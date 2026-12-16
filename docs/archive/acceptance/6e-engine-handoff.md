# 6E 目标引擎交接验收

- 状态：适配器自动化、隔离 unavailable 和失败关闭通过；真实程序式卡闭环阻塞
- 日期：2026-12-12
- 架构：[`6e-engine-handoff.md`](../architecture/6e-engine-handoff.md)

## 1. 门禁矩阵

| ID | 场景 | 期望 | 证据 |
|---|---|---|---|
| 6E-01 | 没有注册适配器 | 返回 unavailable，不生成 Receipt | `opening-engine-handoff.test.mjs`、`opening-setup-gate.test.mjs` |
| 6E-02 | 适配器拒绝 | 不持久化 Receipt | `opening-engine-handoff.test.mjs` |
| 6E-03 | 读回 Digest 不属于当前快照 | 失败关闭 | `opening-engine-handoff.test.mjs` |
| 6E-04 | 缺少必需字段 | 失败关闭 | `opening-engine-handoff.test.mjs` |
| 6E-05 | 可选字段未读回 | Receipt 明确列为未生效 | `opening-engine-handoff.test.mjs` |
| 6E-06 | 重复交接同一快照 | 返回相同 Receipt | `opening-setup-gate.test.mjs` |
| 6E-07 | 冻结快照变化 | 旧 Receipt stale | `opening-engine-handoff.test.mjs` |
| 6E-08 | Page 6 无适配器 | 明确说明宿主 API 缺口，无成功按钮 | `opening-flow-view.test.mjs` |

## 2. 当前结果

- Node 核心测试 `584` 项通过。
- 适配器注册、拒绝、伪造读回、部分字段和幂等 receipt 已覆盖。
- 无适配器时页面和服务端均明确失败关闭。

## 3. 隔离宿主验收

- 候选包：`dsht-program-card@0.1.0-rc.27`。
- Stage 6 显示“当前无法交接”、`0` 个已注册适配器和“没有伪造 Receipt”。
- 已冻结快照 revision `2` 保留；该快照采用 `1` 个真实 Gemma 候选，页面没有可伪造成功的交接按钮，也没有生成 Receipt。
- 刷新后重新进入，仍保持 unavailable 和冻结 revision `2`。
- 页面同时说明目标是读取适配器结果、产品二不内置引擎、不修改目标 `.dshcard` 源码。

## 4. 阻塞事实

- 公开宿主 API 不能枚举任意 GameMode；
- 不能调用目标卡 GameMode 的 `create()`；
- 不能写入或读回任意 GameMode 状态；
- 现有真实程序式卡不提供起始包注入入口。

## 5. 验收结论

6E-01 至 6E-08 通过，隔离宿主的 unavailable 表现也已验证；真实 `.dshcard` 初始化与 Receipt 链路未通过，不能宣称 6E 端到端完成。
