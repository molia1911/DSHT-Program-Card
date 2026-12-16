# 8A Opening Preset 契约验收

- 日期：2026-12-13
- 决策：[`0009`](../../decisions/0009-opening-presets-and-state-seeds.md)
- 契约：[`opening-preset-v1.md`](../../contracts/opening-preset-v1.md)
- Schema：[`dsht-opening-preset-v1.schema.json`](../../../schemas/flyleaf-opening-preset-v1.schema.json)

## 验收矩阵

| 编号 | 场景 | 预期 | 证据 |
|---|---|---|---|
| 8A-01 | 合法开场预设 | Draft 2020-12 校验通过 | `test_opening_preset_contract.py` |
| 8A-02 | 出现原始开场正文副本字段 | 未知字段失败关闭 | 同上 |
| 8A-03 | 非法 Digest、影响等级或新局资格 | Schema 拒绝 | 同上 |
| 8A-04 | 状态种子值是嵌套对象 | Schema 拒绝；只允许扁平路径 | 同上 |
| 8A-05 | 状态种子超过 128 路径 | Schema 拒绝 | 同上 |
| 8A-06 | 明确无状态种子 | `kind=none`、`status=absent` 可表示 | 同上 |
| 8A-07 | 空开场 | 可表示但 `newGameEligibility=ineligible` | 同上 |
| 8A-08 | 契约字段集合 | 包含来源、分类、影响、绑定、状态种子、依赖和 Digest | Schema + 契约文档 |

## 结论

8A 的契约、Schema 和 7 项 Python 契约测试已完成。它只定义数据边界，不包含页面、Repository 或目标引擎写入。
