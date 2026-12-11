# Schema 目录

本目录是机器可验证协议的单一来源。当前六个生产 Schema 从旧仓库精确迁移，来源与摘要记录在 [`source-lock.json`](./source-lock.json)。

| Schema | 用途 |
|---|---|
| `dsht-program-card-capability-v1.schema.json` | 人物卡中的静态能力声明 |
| `dsht-profile-catalog-v1.schema.json` | 产品二拥有的受信任 Profile 集合 |
| `dsht-adapter-capability-manifest-v1.schema.json` | 已注册运行适配器的能力清单 |
| `dsht-resolved-opening-configuration-v1.schema.json` | 冻结后的本局初始化信封 |
| `dsht-initialization-request-v1.schema.json` | 服务端创建的最小初始化请求 |
| `dsht-initialization-receipt-v1.schema.json` | 运行期成功初始化的权威回执 |

## 迁移边界

旧仓库中的 `dsht-life-simulation-sample-profile-v1.schema.json` 是 test-only fixture，不属于生产协议。2A 已将它迁入 [`fixtures/ordinary-life/schema/`](../fixtures/ordinary-life/schema/)，由独立来源锁和 fixture 校验管理，不进入本目录的生产集合。

Schema 结构合法不等于业务兼容。模块交集、实体引用、Digest、Provider 注册和运行期应用仍需服务端语义校验。

## 维护规则

- 不直接修改已发布版本的 Schema；破坏性变化创建新版本。
- Schema、契约说明和共享 conformance fixtures 必须同步更新。
- Node 和 Python 不得各自维护一套语义不同的手写协议。
- 修改文件后更新 `source-lock.json` 并在 `CHANGELOG.md` 记录。
- `npm test` 检查 JSON、协议标识、文件摘要和本地 `$ref`。
