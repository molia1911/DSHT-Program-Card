# 迁移记录

本目录保存已经执行的迁移批次。每条记录说明旧仓库来源、路径映射、迁移模式和验证结果，不承担当前规范职责。

- [`0001-docs-and-schemas.md`](./0001-docs-and-schemas.md)：三份规范正文重写与六个生产 Schema 精确迁移。
- [`0002-plan-contracts-and-core.md`](./0002-plan-contracts-and-core.md)：契约、确定性核心和 test-only 资产的迁移顺序；2A–2E 已完成。
- [`0002a-contract-tests.md`](./0002a-contract-tests.md)：5 个 Python 契约测试和 test-only Profile Schema 的已执行迁移。
- [`0002b-core-modules.md`](./0002b-core-modules.md)：8 个纯核心模块和 128 项 Node 测试的已执行迁移。
- [`0002c-session-core.md`](./0002c-session-core.md)：Opening Session 持久化、生命周期、初始化准备和 fixture 拆分。
- [`0002d-production-shell.md`](./0002d-production-shell.md)：GameMode、Host RPC、Runtime Pack、插件入口、客户端和身份替换。
- [`0002e-test-fixtures.md`](./0002e-test-fixtures.md)：`ordinary-life` 完整夹具和 `journey-minimal` 脱敏逻辑证据。
- [`0003a-acceptance-package.md`](./0003a-acceptance-package.md)：最终身份的单插件验收包、路径封闭和合成测试卡。
- [`0003b-isolated-host-acceptance.md`](./0003b-isolated-host-acceptance.md)：隔离 DSH 安装、真实模型回合、刷新重入和重启重入。
- [`0003c-plugin-retirement.md`](./0003c-plugin-retirement.md)：隔离克隆中的旧插件归档、单插件活动目录和退役后重入验收。
- [`0003d-production-retirement.md`](./0003d-production-retirement.md)：主隔离 DSH 的完整冷备份、旧插件归档、清理和回滚验证。

新增迁移批次时：

1. 固定旧仓库提交号，不引用浮动分支；
2. 逐文件记录旧路径、新路径和迁移模式；
3. 区分正文重写、逐字节迁移和历史保留；
4. 在新仓库重新运行验证，不引用旧仓库结果代替；
5. 不复制真实卡正文、世界书正文、模型对话、token 或完整旧 Git 历史。
