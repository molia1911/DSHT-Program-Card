# 测试夹具目录

本目录只存放 test-only Profile、测试卡、假宿主和浏览器夹具。

当前内容：

- `ordinary-life/`：`ordinary-life@1.0.0` 的 Schema、Profile Pack、Runtime Builder、Playable Engine、Projector、视图和确定性回归测试。
- `journey-minimal/`：`journey-minimal@1.2.0` 的脱敏 Profile、叙事上下文读取器、视图和确定性逻辑测试。

夹具可以从旧仓库迁入，但必须明确：

- 不进入生产安装包；
- 不代表批准的 Catalog 或 Profile；
- 不包含真实卡片正文、世界书正文、模型对话或访问 token；
- 每个目录通过独立 `source-lock.json` 记录逐文件摘要、迁移模式和旧路径；
- 依赖隔离 DSH 的测试必须提供可重复的启动和清理方式。
