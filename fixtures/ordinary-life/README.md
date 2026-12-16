# Ordinary Life 测试夹具

`ordinary-life@1.0.0` 是确定性回归基线，不是生产 Profile，也不得进入生产包或公开 Catalog。

当前内容：

```text
schema/flyleaf-life-simulation-sample-profile-v1.schema.json
profile/constants.mjs
profile/configuration-validator.mjs
profile/profile-data.mjs
profile/runtime-builder.mjs
profile/playable-engine.mjs
profile/playable-projector.mjs
profile/profile-pack.mjs
client/ordinary-life-profile-view.mjs
tests/opening-session-initialization-preparation.test.mjs
tests/ordinary-life-profile.test.mjs
tests/ordinary-life-profile-view.test.mjs
tests/server-plugin-game-mode-journal.test.mjs
```

Schema 明确标记为 test-only。完整 Profile Pack、Session、GameMode 和视图测试都只用于确定性回归，不属于生产包。

## 来源

| 项目 | 记录 |
|---|---|
| 旧仓库 | `molia1911/DSHT-Program-Card-Issue` |
| 提交 | `38e03270559ef3bbd0111d37c4c8f81491044b27` |
| 旧路径 | `通用开局模块插件设计/schemas/dsht-life-simulation-sample-profile-v1.schema.json` |
| Profile 旧路径 | `v3-program-card-plugin/src/profiles/ordinary-life/` |
| 迁移模式 | Schema 与 Profile 代码逐字节迁移；Profile Pack 重构；测试与浏览器视图适配仓库路径 |
| 机器锁 | [`source-lock.json`](./source-lock.json) |

## 使用限制

- 仅供 Python 契约测试、初始化准备、GameMode 和确定性回归测试使用；
- 不写入根目录 `schemas/`，不计入生产 Schema 集合；
- 不复制真实卡正文、世界书正文、模型对话或访问 token；
- 迁移完整 fixture 时必须继续执行“生产包不得依赖 fixtures”的边界检查。
