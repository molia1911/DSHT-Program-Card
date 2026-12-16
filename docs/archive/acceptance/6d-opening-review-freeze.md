# 6D Page 5 审核与冻结验收

- 状态：自动化、隔离视觉与刷新验收通过
- 日期：2026-12-12
- 架构：[`6d-opening-review-freeze.md`](../architecture/6d-opening-review-freeze.md)

## 1. 门禁矩阵

| ID | 场景 | 期望 | 证据 |
|---|---|---|---|
| 6D-01 | 缺少起始包或开场 | 技术阻断，不能冻结 | `opening-review.test.mjs` |
| 6D-02 | 时间或引擎能力提示 | 只产生 narrative warning | `opening-review.test.mjs` |
| 6D-03 | 冻结 | 只保存一个最终开场 | `opening-review.test.mjs` |
| 6D-04 | AI 候选接受状态变化 | 旧快照 stale | `opening-review.test.mjs` |
| 6D-05 | 起始包或开场更新 | 旧快照 stale | `opening-review.test.mjs` |
| 6D-06 | 重复冻结同一快照 | 返回相同 revision 和 Digest | `opening-setup-gate.test.mjs` |
| 6D-07 | Page 5 技术项 | 只能定向返回编辑，不出现第二套表单 | `opening-flow-view.test.mjs` |
| 6D-08 | Page 5 冻结 | 页面显示快照 Digest，但不显示引擎成功 | `opening-flow-view.test.mjs` |

## 2. 当前结果

- Node 核心测试 `584` 项通过。
- 页面测试覆盖 Page 5 冻结后再进入 Page 6 失败关闭路径。
- 冻结不调用 `tavern.runTask`，也不产生引擎 Receipt。

## 3. 隔离宿主验收

- `rc.24` 基线：候选包 `dsht-program-card@0.1.0-rc.24`，技术检查通过并冻结 revision `1`，Digest 为 `sha256:45922b581fa6c622c508968d2aabfb55d84ed1fbb8d5bd55831a5e18711f300c`，采用 AI 候选 `0` 个。
- `rc.27` 当前基线：接受 `1` 个真实 Gemma 候选后，Page 5 显示 `1` 个已接受、`0` 个已拒绝、`2` 个未处理，并提示旧冻结快照 stale。
- 重新冻结 revision `2`，Digest 为 `sha256:a6ae8822b5cdd19055dbe9c0b2c78ef9c1cf6a1ebf38ef700f5e169d0327166b`，采用 AI 候选 `1` 个。
- Stage 5 技术检查通过，显示 `1` 条叙事提示 `OPENING_NARRATIVE_CAST_NOT_MENTIONED`，提示不阻止冻结。
- 冻结没有启动引擎，也没有生成 Receipt。
- 刷新并重新进入后，冻结 revision 和 Digest 保持不变。
- 390px 复验页面 `scrollWidth` 与 `clientWidth` 均为 `390px`，没有页面级横向溢出。

## 4. 尚未证明

- 复杂卡的 narrative warning 是否足够可理解；
- 12000 字上限附近的长开场在桌面与窄屏下的滚动和阅读体验；
- 产品所有者对最终视觉密度和交互节奏的验收。
