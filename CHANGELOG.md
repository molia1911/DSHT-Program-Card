# 变更记录

## Unreleased

- 创建独立仓库 `DSHT-Program-Card`。
- 部署 `codex-rules@v1.0.0` 不可变快照。
- 新增项目级 `AGENTS.md`、迁移状态和目录职责。
- 新增规则快照、Markdown 链接和基础敏感信息自动校验。
- 新仓库转为公开；旧仓库及其公开 Fork 转为私密。
- 记录不继承旧 Git 历史、package identity 迁移时机和 fixture 保留原则。
- 重写 AIRP、两条产品线职责边界和跨产品接入规范。
- 逐字节迁入六个生产 JSON Schema，并新增来源锁和完整性校验。
- 新增迁移批次记录，明确正文重写、协议迁移和历史保留的边界。
- 确认最终插件 package identity 为 `dsht-program-card`。
- 逐字节迁入 `ordinary-life` test-only Profile Schema。
- 迁入 5 个 Python 契约测试和 188 项测试基线，并接入独立 Python CI。
- 新增 test-only fixture 来源锁、完整性校验和 `npm run check`。
- 建立最终包 `packages/dsht-program-card/`，使用 package identity `dsht-program-card`。
- 逐字节迁入 8 个纯决策、解析和兼容核心模块，并新增源码摘要锁。
- 迁入 128 项 Node 核心测试，并新增生产包边界 CI。
- 逐字节迁入 Opening Session Repository、Lifecycle Service 和初始化准备模块。
- 新增 80 项包内核测试与 3 项 test-only fixture 集成测试。
- 将最小 `ordinary-life` 常量、配置校验器和测试移入 fixtures，保持生产包边界。
- 迁入 GameMode、初始化 Adapter、Host RPC、Runtime Pack、插件入口和浏览器管理客户端。
- 完成 `dsht-program-card` 身份、Host 方法、设置 handler、Provider key 和生成客户端的全量替换。
- 恢复 Adapter Registry 的 3 项宿主集成测试，Node 核心测试达到 442 项。
- 生产入口保持默认关闭，无获批 Profile 时 fail closed。
- 迁入 `ordinary-life` 完整 Profile Pack、Runtime Builder、Playable Engine、Projector、视图和回归测试。
- 迁入 `journey-minimal` 脱敏 Profile、叙事上下文读取器、视图和确定性逻辑测试。
- 将 fixture 来源锁升级为逐文件摘要与迁移模式，并动态校验所有 fixture 目录。
- fixture 测试达到 48 项；完整浏览器旅程仍只允许在隔离 DSH 中手工执行。
- 清除生产测试中遗留的旧卡名、开场和备用开场示例，统一改为合成 fixture 文本。
- 新增仓库外验收包生成器，封闭生产源码与 test-only Profile 的 workspace 相对导入。
- 验收包使用最终 `dsht-program-card` identity，并生成合成 V3 测试卡、卡片声明和验收元数据。
- 确认单产品插件与探针归档路线；旧插件清理以隔离 DSH 克隆验收为门禁。
- fixture 测试达到 51 项；3A 收尾时验收包尚未在 DSH 中安装。
- 隔离 DSH 安装验收通过：单 Profile、真实模型普通回合、刷新重入和进程重启重入均恢复同一状态。
- 验收包收窄为唯一基线 `journey-minimal@1.2.0`，修复双 Profile 声明与单 Profile 浏览器视图不一致。
- 在隔离 DSH 克隆中归档 13 个旧插件或历史目录、旧插件缓存和配置快照，保留可恢复归档包与摘要清单。
- 活动插件目录最终只保留 `dsht-program-card`；干净重启、同局显式重入和退役后真实模型推进均通过。
