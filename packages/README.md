# 生产包目录

本目录只存放准备交付的插件和共享生产代码。

当前没有迁入生产实现。后续必须保证：

- 不依赖 `fixtures/`；
- 不把测试 Profile 打入生产包；
- package manifest 使用明确的 `files` allowlist；
- 插件身份变更提供存储和设置迁移方案。
