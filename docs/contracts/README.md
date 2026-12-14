# 契约文档

本目录保存共享开局插件、最小 Consumer、目标卡和第二阶段运行期之间的当前契约，并保留旧 v1 接入边界作为迁移与回归材料。

当前文档：

- [`opening-stage-1.md`](./opening-stage-1.md)：第一阶段共享开局入口、声明式 Profile、冻结配置、最小 Consumer 和 Receipt 契约。
- [`cross-product-access.md`](./cross-product-access.md)：目标卡能力声明、Profile Catalog、Adapter Manifest、Opening Configuration 和初始化回执的接入边界。
- [`starting-package-v2.md`](./starting-package-v2.md)：Page 3 按对局保存的 Starting Package v2、目标绑定、模块和字段来源。
- [`target-capability-v1.md`](./target-capability-v1.md)：目标卡变量 Schema、可写模块、字段类型、读回字段和多适配器失败关闭。
- [`opening-preset-v1.md`](./opening-preset-v1.md)：作者开场预设的分类、影响等级、隐含绑定、状态种子、世界书依赖和新局资格。
- [`program-lifecycle-v1.md`](./program-lifecycle-v1.md)：9A 的 Program Model、Build、Release、Binding、Session、ReleaseUsageLedger 和 OpeningSelectionRef 逻辑契约。

机器可验证协议放入根目录 `schemas/`，本目录负责解释数据归属、兼容规则、错误边界和版本迁移。协议说明与 JSON Schema 必须同步更新。

7E 的冻结快照和 Receipt v2 是运行时协议产物，不新增独立顶层 Schema；其字段边界由 `opening-package-review.mjs`、`opening-engine-handoff.mjs` 及对应测试约束。开放给真实引擎前，仍需把稳定字段提升为 Schema 或显式适配器契约。
