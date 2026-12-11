# 项目状态

## 当前里程碑

建立独立仓库的生产外壳、test-only fixture、隔离真实宿主验收基线，以及克隆和主隔离环境的单插件退役基线。

## 已完成

- 创建独立公开仓库 `molia1911/DSHT-Program-Card`。
- 部署 `codex-rules@v1.0.0` 不可变快照。
- 建立项目级 `AGENTS.md`，替换通用模板占位符。
- 建立规则来源锁 `rules.lock.json`。
- 建立规则、链接和基本敏感信息校验。
- 建立迁移前的目录职责说明。
- 旧仓库及公开 Fork 已转为私密，避免继续公开旧历史和未筛选内容。
- 重写 AIRP、产品职责边界和跨产品接入规范。
- 逐字节迁入六个生产 JSON Schema，并建立来源锁和完整性校验。
- 建立迁移批次记录，区分正文重写、协议精确迁移和历史保留。
- 逐字节迁入 `ordinary-life` test-only Profile Schema，并建立 fixture 来源锁。
- 迁入 5 个 Python 契约测试，共 188 项；在固定 `jsonschema==4.26.0` 环境中全部通过。
- 新增 Python CI 任务、test-only fixture 校验和统一本地检查命令 `npm run check`。
- 建立最终包路径 `packages/dsht-program-card/`，使用最终身份 `dsht-program-card`。
- 逐字节迁入 8 个纯决策、解析和兼容源模块，并建立源码摘要锁。
- 迁入 128 项 Node 核心测试，全部通过。
- 新增生产包边界校验，阻止核心源码依赖 fixtures、test-plugin、测试 Profile 或旧身份。
- 逐字节迁入 Opening Session Repository、Lifecycle Service 和初始化准备模块。
- 迁入 Repository／Lifecycle 的 80 项包内测试，Node 核心测试总数达到 208 项。
- 将最小 `ordinary-life` 常量、配置校验器和 3 项初始化准备测试迁入 test-only fixture。
- 迁入 GameMode create／advance／project、初始化 Adapter、Host RPC、目标卡上下文和 Runtime Pack。
- 迁入插件入口、生产定义和管理型浏览器客户端。
- 将插件身份、Host 方法、设置 handler、Provider key 和生成客户端统一为 `dsht-program-card`。
- Node 核心测试增至 442 项，全部通过。
- 生产入口默认关闭；没有获批 Profile 时保持 fail closed。
- 迁入 `ordinary-life` 完整 Profile Pack、Runtime Builder、Playable Engine、Projector 和浏览器视图。
- 迁入脱敏后的 `journey-minimal` Profile、叙事上下文读取器、视图和确定性逻辑测试。
- 两个 fixture 改为逐文件来源锁；测试数据、身份和导入路径显式适配。
- fixture 测试增至 48 项，全部通过。
- 新增 3A 验收包生成器，把生产源码、`journey-minimal` Profile、客户端和合成 V3 测试卡组合为仓库外单插件构件。
- 验收包固定最终 package identity、test-only 版本和测试 Provider，封闭 workspace 相对导入。
- fixture 测试增至 51 项，全部通过。
- 3B 在隔离 DSH 克隆中完成 ZIP 安装、单 Profile 卡绑定、真实模型普通回合、刷新重入和进程重启重入验收。
- 验收包修正为唯一基线 `journey-minimal@1.2.0`，消除未打包 Profile 导致的浏览器端未定义渲染函数。
- 3C 在隔离 DSH 克隆中归档 13 个旧插件或历史目录、旧插件缓存和三份配置快照，活动目录最终只保留 `dsht-program-card`。
- 退役后隔离宿主干净重启，无旧插件导入或重复加载；显式重入恢复同一验收局，并通过一次真实模型普通推进。
- 3D 在主隔离 DSH 的 `3182` 环境中完成整目录冷备份，并归档 13 个旧插件或历史目录、754 个文件和 3 份配置快照。
- 主环境清理后没有旧 DSHT 活动目录或激活项；干净重启、插件设置页和浏览器刷新通过，Tavern 内置与社区插件保持存在。

## 当前限制

- 已迁入完整生产外壳和测试夹具，但没有获批 production Profile。
- 没有生产 Profile、公开 Catalog 或生产插件入口。
- 默认关闭时不会注册 GameMode、Host RPC 或浏览器专用页面。
- 没有生产安装包或发行版本。
- 没有批准 License 和最终发布策略。
- 专用游戏页在刷新或重启后需要从“通用开局入口”显式重入；重入读取同一局，不重复初始化。
- 主隔离 DSH 当前不再安装任何 DSHT 产品插件；新插件包仍只有 test-only 验收版本。
- 旧卡片、会话和 `plugin-data` 中的历史 Provider 或 GameMode 引用仍保留；它们不是活动插件注册。
- 插件 package identity、Host 方法、设置 handler 和 Provider key 已完成 `dsht-program-card` 替换。

## 下一阶段

1. 建立获批 production Profile、公开 Catalog 与发布策略。
2. 设计旧历史 Provider 或 GameMode 引用的兼容或迁移方案。
3. 重新评估首个可发布里程碑。

## 禁止事项

- 不复制旧仓库完整 Git 历史。
- 不把旧状态流水账作为新仓库权威文档。
- 不把 test-only `journey-minimal` 或 `ordinary-life` 描述为生产 Profile。
- 不在没有迁移方案时修改插件身份或已有存储 Owner。
- 不以测试数量或 CI 成功替代可安装与真实宿主验收。
