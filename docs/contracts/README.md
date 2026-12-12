# 契约文档

本目录保存共享开局插件、最小 Consumer、目标卡和第二阶段运行期之间的当前契约，并保留旧 v1 接入边界作为迁移与回归材料。

当前文档：

- [`opening-stage-1.md`](./opening-stage-1.md)：第一阶段共享开局入口、声明式 Profile、冻结配置、最小 Consumer 和 Receipt 契约。
- [`cross-product-access.md`](./cross-product-access.md)：目标卡能力声明、Profile Catalog、Adapter Manifest、Opening Configuration 和初始化回执的接入边界。

机器可验证协议放入根目录 `schemas/`，本目录负责解释数据归属、兼容规则、错误边界和版本迁移。协议说明与 JSON Schema 必须同步更新。
