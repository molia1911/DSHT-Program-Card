# Ordinary Life 测试夹具

`ordinary-life@1.0.0` 是确定性回归基线，不是生产 Profile，也不得进入生产包或公开 Catalog。

当前迁移批次只包含 Profile-specific 契约片段：

```text
schema/dsht-life-simulation-sample-profile-v1.schema.json
```

该 Schema 明确标记为 test-only，由独立于生产 Schema 来源锁的 fixture 来源锁管理。Profile Pack、Runtime Builder、Playable Engine、Projector 和完整测试将在后续批次迁入。

## 来源

| 项目 | 记录 |
|---|---|
| 旧仓库 | `molia1911/DSHT-Program-Card-Issue` |
| 提交 | `38e03270559ef3bbd0111d37c4c8f81491044b27` |
| 旧路径 | `通用开局模块插件设计/schemas/dsht-life-simulation-sample-profile-v1.schema.json` |
| 迁移模式 | 逐字节迁移 |
| 机器锁 | [`source-lock.json`](./source-lock.json) |

## 使用限制

- 仅供 Python 契约测试和后续确定性回归测试使用；
- 不写入根目录 `schemas/`，不计入生产 Schema 集合；
- 不复制真实卡正文、世界书正文、模型对话或访问 token；
- 迁移完整 fixture 时必须继续执行“生产包不得依赖 fixtures”的边界检查。
