# 7A Starting Package 契约验收

- 状态：契约已定义；7B Repository 与 7C 目标能力已实现，UI 尚未实现
- 日期：2026-12-13
- 契约：[`starting-package-v2.md`](../../contracts/starting-package-v2.md)
- Schema：[`dsht-starting-package-draft-v2.schema.json`](../../../schemas/flyleaf-starting-package-draft-v2.schema.json)

## 1. 范围

本验收只证明 Starting Package v2 的机器协议和文档边界已经定义。

不证明：

- Repository 已经能保存 v2；
- Page 3 已经展示模块；
- 目标适配器已经能读写；
- v1 已经完成运行时迁移；
- 真实引擎闭环已经完成。

## 2. 门禁矩阵

| ID | 场景 | 期望 | 证据 |
|---|---|---|---|
| 7A-01 | Schema 文件集合 | 新 Schema 进入生产集合，摘要锁定 | `npm test` |
| 7A-02 | 顶层字段 | 只允许约定字段，未知字段失败 | Schema `additionalProperties: false` |
| 7A-03 | scene 最小包 | `target: null` 时模块为空 | Schema 条件约束 |
| 7A-04 | sandbox | 必须有完整 target | Schema 条件约束 |
| 7A-05 | target | 引擎、GameMode、变量 Schema、适配器全部绑定 | `$defs.target` |
| 7A-06 | core | 只保留 7 个场景核心字段 | `$defs.core` |
| 7A-07 | modules | 模块 ID/版本/值受限，不进入核心 | `$defs.module` |
| 7A-08 | provenance | `suggestedBy` 与 `confirmedBy` 分离 | `$defs.fieldProvenance` |
| 7A-09 | validation | technical / narrative / info 分级 | `$defs.conflict` |
| 7A-10 | v1 映射 | 7 个场景字段和来源元数据有明确映射 | 契约第 8 节 |
| 7A-11 | 运行时边界 | 不修改 Repository、Page 3、Page 5/6 | 本轮无运行代码改动 |

## 3. 验证结果

| 检查 | 结果 |
|---|---|
| `npm test` | 通过 |
| 生产 Schema 文件集合 | 通过 |
| 本地 `$ref` | 通过 |
| 文档相对链接 | 通过 |
| 运行时测试 | 未运行，因为本轮只定义契约 |

## 4. 后续

7B 已实现 Repository v2、v1 读取映射和按局 revision；7C 已实现目标卡变量 Schema、模块注册和适配器能力描述。7D 再实现 Page 3 UI。
