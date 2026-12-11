# 0001：规范文档与生产 Schema

- 执行日期：2026-12-11
- 来源仓库：`molia1911/DSHT-Program-Card-Issue`（私密）
- 来源提交：`38e03270559ef3bbd0111d37c4c8f81491044b27`
- 迁移原则：规范正文重写；机器协议逐字节迁移；历史正文不迁入

## 文档

三份旧文档只作为事实和设计来源。新路径下的正文已按当前仓库边界重新组织，删除状态流水账、实现偶然性和未确认承诺，因此不是逐字复制。

| 旧路径 | 新路径 | 模式 |
|---|---|---|
| `通用开局模块插件设计/产品设计/DSHT_AIRP核心与程序式卡联动设计基线.md` | `docs/architecture/airp-and-program-card.md` | 重写 |
| `通用开局模块插件设计/产品设计/DSHT_两条产品线定位与职责边界.md` | `docs/architecture/product-boundaries.md` | 重写 |
| `通用开局模块插件设计/产品设计/DSHT_产品一产品二与目标卡能力契约及接入边界设计.md` | `docs/contracts/cross-product-access.md` | 重写 |

旧产品设计目录中其余文档本次不迁入本仓库。它们继续作为私密历史来源保留，不等同于已废弃，也不因仍存在而自动成为当前规范。

## Schema

以下六个文件从 `通用开局模块插件设计/schemas/` 原字节迁入根目录 `schemas/`。来源提交和 SHA-256 摘要记录在 `schemas/source-lock.json`。

| Schema | 用途 |
|---|---|
| `dsht-program-card-capability-v1.schema.json` | 目标卡静态能力声明 |
| `dsht-profile-catalog-v1.schema.json` | 受信任 Profile Catalog |
| `dsht-adapter-capability-manifest-v1.schema.json` | 已注册适配器能力清单 |
| `dsht-resolved-opening-configuration-v1.schema.json` | 冻结后的开局配置 |
| `dsht-initialization-request-v1.schema.json` | 初始化业务请求 |
| `dsht-initialization-receipt-v1.schema.json` | 初始化成功回执 |

`dsht-life-simulation-sample-profile-v1.schema.json` 是 test-only fixture 契约片段，本次不进入生产 Schema。它应与 `ordinary-life` 夹具在后续批次单独迁移。

## 未迁入内容

- 旧仓库完整 Git 历史；
- 旧状态流水账和过时方案正文；
- 真实人物卡、世界书和模型对话正文；
- 测试访问 token、真实实例身份和本地运行目录；
- 尚未审查的生产实现和测试夹具。

## 验证结果

2026-12-11 在新仓库实际执行并得到以下结果：

```bash
npm test
# Rules validation passed: 10 vendored files at v1.0.0
# Schema validation passed: 6 production schemas

node --check scripts/validate-schemas.mjs
# passed

git diff --check
# passed
```

- Python `jsonschema` 4.10.3 的 `Draft202012Validator.check_schema`：六个 Schema 全部通过。
- GitHub 旧提交原始 blob 与本地文件逐文件 SHA-256 对照：六个 Schema 全部一致。

以上验证证明文件完整性和 Schema 结构合法，不证明生产实现、业务兼容或真实宿主初始化已经完成。
