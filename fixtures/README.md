# 测试夹具目录

本目录只存放 test-only Profile、测试卡、假宿主和浏览器夹具。

当前内容：

- `ordinary-life/`：`ordinary-life@1.0.0` 的 Schema、最小常量、配置校验器和初始化准备集成测试；完整 Profile Pack 和运行期代码待后续迁入。

夹具可以从旧仓库迁入，但必须明确：

- 不进入生产安装包；
- 不代表批准的 Catalog 或 Profile；
- 不包含真实卡片正文、世界书正文、模型对话或访问 token；
- 依赖隔离 DSH 的测试必须提供可重复的启动和清理方式。
