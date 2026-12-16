# 单插件合并与探针归档决策

- 状态：已确认并已执行（3C/3D）
- 日期：2026-12-11
- 决策者：项目所有者
- 影响范围：隔离 DSH 插件目录、后续验收、发布边界

## 决策

最终只保留一个产品插件：`dsht-program-card`。

所有获批 Profile、Profile Catalog、Runtime Builder 和前端投影都进入这一个插件的 Runtime Profile Pack，不为不同玩法拆成多个 DSH 插件。多个插件会重复 Plugin Data Owner、Host handler 命名空间、设置入口和安装生命周期，也会让卡片声明中的 Provider 归属更难审计。

## 决策时的插件分类

| 当前插件或目录 | 性质 | 处置 |
|---|---|---|
| `dsht-program-card` | 唯一产品插件 | 保留并继续验收 |
| `dsht-program-card-v3` | 旧产品骨架 | 新插件验收通过后归档 |
| `dsht-program-card-v3-stage5-test` | 旧 test-only 安装夹具 | 新插件验收通过后归档 |
| `dsht-host-probe` | 宿主契约探针 | 不合并进产品；验收后归档 |
| `dsht-native-session-probe` | 原生会话探针 | 不合并进产品；验收后归档 |
| `dsht-stage5-adapter-probe` | 随机身份封装的 Adapter 探针 | 不合并进产品；验收后归档 |

探针只证明当时的宿主 API、GameMode 或持久化行为。它们不是产品能力，也不应成为第二个长期安装入口。需要保留的探针结论应写入验收报告；需要重复执行的探针代码应移出仓库和插件目录，作为仓库外开发工具保存。

## 清理门禁

旧插件不能在生成验收包后立即删除。只有同时满足以下条件才进入清理：

1. 在隔离 DSH 的克隆根目录中只安装新的 `dsht-program-card` 验收包；
2. 完成入口、卡片绑定、Profile 初始化、普通回合、刷新和重启回读验收；
3. 确认旧插件停用不会改变当前测试卡、世界书、存档或设置数据；
4. 导出脱敏验收记录，并确认记录不含卡片正文、世界书正文、模型日志或 token。

清理时先保留目录备份和插件清单，再停用和移除旧插件。原始隔离根目录不得在未克隆的情况下直接清理。

## 执行结果

2026-12-11 的 3C 已在隔离 DSH 克隆中执行该门禁：13 个旧插件或历史目录、原 `plugin-backups` 和三份配置快照已归档；活动插件目录最终只保留 `dsht-program-card`。归档清单、归档包摘要、干净重启和退役后重入证据见 [`../migrations/0003c-plugin-retirement.md`](../archive/migrations/0003c-plugin-retirement.md)。

同日的 3D 随后对主隔离 DSH 执行冷备份和同样的旧插件归档，并从端口 `3182` 的活动中移除全部旧 DSHT 插件。证据见 [`../migrations/0003d-production-retirement.md`](../archive/migrations/0003d-production-retirement.md)。

两次清理都只处理活动插件目录，没有主动删除卡片、世界书、会话、存档或 `plugin-data` 中的历史引用。

## 不采用的方案

- 不把探针合并进产品插件；
- 不把每个 Profile 拆成一个独立插件；
- 不为了兼容旧随机 package identity 增加第二套长期数据 Owner；
- 不在真实宿主验收前删除旧插件。
