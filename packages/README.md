# 生产包目录

本目录只存放准备交付的插件和共享生产代码。

当前内容：

- `flyleaf-workbench/`：当前插件包路径（`0.1.0`）；包含解析、Studio、Opening、Runtime、GameMode、Host RPC、服务端入口和浏览器客户端。

当前入口默认关闭，且没有获批 Profile。后续必须保证：

- 不依赖 `fixtures/`；
- 不把测试 Profile 打入生产包；
- package manifest 使用明确的 `files` allowlist；
- 当前内部预览阶段不做双身份兼容或旧测试数据自动迁移；未来公开发布前如确需保留旧数据，再单独提供显式迁移方案。
