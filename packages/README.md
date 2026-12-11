# 生产包目录

本目录只存放准备交付的插件和共享生产代码。

当前内容：

- `dsht-program-card/`：最终插件包路径；当前包含决策、解析、兼容、Opening Session Repository 和 Lifecycle 核心。

当前没有插件入口、GameMode 注册、浏览器包、Host RPC 或可用 Profile。后续必须保证：

- 不依赖 `fixtures/`；
- 不把测试 Profile 打入生产包；
- package manifest 使用明确的 `files` allowlist；
- 插件身份变更提供存储和设置迁移方案。
