# 0018 扉页 / Flyleaf 产品与包身份切换

- 确认日期：2026-12-16
- 状态：源码、Schema、生成客户端与文档已切换；隔离宿主未重装
- 关联：[`0001-repository-and-fixtures.md`](./0001-repository-and-fixtures.md)、[`0002-plugin-consolidation.md`](./0002-plugin-consolidation.md)

## 决定

项目所有者确认：

- 产品显示名为 **扉页 / Flyleaf**；
- 插件 package identity 为 `flyleaf-workbench`。

该身份统一用于 npm package、DSH 插件 `name`、Host RPC 命名空间、Provider key、卡片声明和本地产物命名：

- Host RPC：`flyleaf-workbench/<scope>/<action>`；
- Provider / 卡片入口：`flyleaf-workbench:opening`；
- 卡片声明：`data.extensions.flyleaf_workbench`；
- 配置格式：`flyleaf-program-config`；
- Schema 文件前缀与 URN：`flyleaf-*`、`urn:flyleaf:*`；
- 浏览器 DOM/CSS 命名空间与候选包输出：`flyleaf-*`、`flyleaf-workbench-*`；
- 交接请求前缀：`flyleaf-handoff:`。

产品领域名 `Program Model`、`Program Studio`、`Program Session` 和 `scene-core` 表示职责或对象，不随产品名改写。

## 历史记录与数据边界

- 本仓库 URL、Git 历史、历史来源锁和迁移记录中的旧仓库路径保留原值，不伪造历史。
- 9D–9G 历史验收与早期决策保留当时实际使用的 `dsht-program-card`、`DSHT Program Card` 及旧路径；它们只作审计记录，不代表当前身份。
- 本轮处于 `technical-preview` / `invited-internal-beta`。按项目所有者决定，不做双身份兼容、不自动迁移旧包名下的内部测试数据，也不因改名字自动重装隔离宿主 `3382`。
- 新身份不静默读取旧包名下的数据。若未来公开发布前需要保留旧数据，应另建显式迁移方案并单独验收。
- 旧候选在隔离宿主中的实际安装状态与当前源码身份分开记录；未重新构建并安装新身份候选前，不把新包写成“已在隔离宿主验证”。

## 验证要求

- `client.js` 必须由 `src/client/` 源文件重新生成，不能手改；
- 生产源、入口文件、fixture 与 Schema 的来源锁必须在同一变更中更新；
- `npm run check` 与仓库边界检查通过后，才能宣称源码身份切换完成。
