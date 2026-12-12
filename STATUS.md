# 项目状态

## 当前里程碑

完成 4A–4E 技术预览与隔离宿主成果，并完成 5A 单卡关联入口隔离验收：未关联原流程、关联后专用入口、取消关联和重启持久化均已验证。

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
- 新增四个 `dsht-opening-*` 生产 Schema，覆盖卡片声明、冻结配置、最小消费请求和 `opening_ready` Receipt。
- 建立迁移批次记录，区分正文重写、协议精确迁移和历史保留。
- 逐字节迁入 `ordinary-life` test-only Profile Schema，并建立 fixture 来源锁。
- 迁入 5 个 Python 契约测试共 188 项；新增 34 项 4A 开局契约测试后，共 222 项，在固定 `jsonschema==4.26.0` 环境中全部通过。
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
- 完成 4A 产物：共享 GameMode 入口决策、声明式 Profile/模块边界、最小 Consumer 契约、冻结配置与 Receipt Schema、多卡验收矩阵。
- 4A 批准后新增声明式 Card Declaration v2 解析、模块目录、条件字段、默认值、字段校验和 binding。
- 新增共享 `opening` GameMode、`dsht-program-card:opening` Provider key 和三个窄 Host RPC。
- 新增通用 Schema Renderer，支持 `name`、`text`、`choice`、`multi`、`slider`、`toggle`、`note`、`group`。
- 新增声明式 Opening Session、Profile 选择、Draft 保存/恢复和卡片 revision/fingerprint 失效保护。
- 技术预览恢复逐卡关联作为单卡总入口；关联只保存卡片身份和 revision，未关联卡继续走宿主原流程。
- 两张结构不同合成卡通过同一运行时、同一入口和同一 UI 完成 Draft 保存。
- Node 核心测试增至 481 项，全部通过；新增声明式浏览器 bundle 生成器。
- 新增卡内嵌与宿主绑定世界书目录，浏览器只提交来源 ID、条目 ID、字段值和可选模块。
- 新增填写设定、基础资料和审核三个页内步骤，支持来源展开、条目多选、缺失项汇总和保存前校验。
- 保存 Draft 时由服务端重新读取世界书，生成权威 revision、payload digest 和条目引用；浏览器不能提交这些证据。
- 必需资料未选择时阻止保存；资料加载、条目过期和卡片变化继续 fail closed。
- 新增资料链路与客户端投影测试。
- 新增冻结服务：从已保存 Draft 严格重建 Resolved Opening Configuration，计算 SHA-256 Digest 并冻结 Snapshot。
- 新增最小 Consumer、持久化 Consumer Request 和 `opening_ready` Receipt。
- 冻结前重新读取所选世界书并核对 revision、摘要和条目证据；资料变化时阻止冻结。
- Consumer 异常进入 `outcome_unknown`，使用同一 Request 重试；重复消费返回同一 Receipt。
- 浏览器只调用冻结和消费命令，不能提交配置、Digest、Snapshot、Request 或 Receipt。
- 新增确定性配置、幂等消费、异常恢复、卡片历史回执和进程重启测试，Node 核心测试增至 497 项，全部通过。
- 新增 4E 合成夹具、最终候选包结构和安装回归测试，Node 核心测试增至 505 项，全部通过。
- 生成 `dsht-program-card@0.1.0-rc.1` 技术预览候选包，固定 ZIP、package Digest、来源提交和 `publishable: false`。
- 在 DSH Tavern 3.6.0 / DSH 0.2.2-rc.5 隔离宿主中通过 Web UI 完成安装、刷新、禁用、卸载、重装和进程重启验收。
- Card A 完成 Profile、条件字段、Draft、审核、冻结、消费、`opening_ready` Receipt 和重启保留全路径。
- Card B 完成必需世界书、条目选择、Draft 恢复，以及卡片变化和世界书变化失败关闭。
- 使用脱敏真实卡完成结构冒烟；旧卡未声明通用开局时显示中文失败关闭，不崩溃、不输出真实正文。
- 验证默认关闭、显式启用、设置持久化和共享入口恢复；没有启用时不会注册专用入口。
- 修复真实卡冒烟暴露的英文失败关闭文案，并补充运行时测试。
- 恢复逐卡关联和会话输入区入口，移除独立启动分组；“通用开局”归入宿主“插件”分组。
- 修复声明式运行期 gate 名称不一致，并为通用开局补充 v2 卡片声明支持。
- 修复首次关联后宿主尚未观察到新 Provider 时的临时页面错误，页面会自动重试一次。
- 生成 `dsht-program-card@0.1.0-rc.4` 技术预览包，完成未关联、关联、取消关联和重启持久化验收。
- 完整 `npm run check` 通过：10 个规则文件、10 个生产 Schema、两个 fixture、54 个生产源文件和 3 个入口文件、506 项 Node 核心测试、51 项 fixture 测试及 222 项 Python 契约测试。

## 当前限制

- 已迁入完整生产外壳和测试夹具，但没有获批 production Profile。
- 没有生产 Profile、公开 Catalog 或生产插件入口。
- 默认关闭时不会注册 GameMode、Host RPC 或浏览器专用页面。
- 没有生产安装包或发行版本。
- 没有批准 License 和最终发布策略。
- 专用游戏页在刷新或重启后需要从“通用开局入口”显式重入；重入读取同一局，不重复初始化。
- 4E 候选插件只安装在 3382 隔离宿主，不进入正式环境；候选包仍是技术预览，不是生产发行版。
- 旧卡片、会话和 `plugin-data` 中的历史 Provider 或 GameMode 引用仍保留；它们不是活动插件注册。
- 插件 package identity、Host 方法、设置 handler 和 Provider key 已完成 `dsht-program-card` 替换。
- 包根开发入口仍保留旧 v1 运行期；技术预览候选构建使用声明式开局运行期，两者在正式发布前仍需收敛。
- 全局启停仍是总开关，逐卡关联决定当前会话是否显示入口；检索、抓取、手动 AI 解析与转译属于下一阶段。
- 当前只可靠支持宿主启用的全局独立世界书；逐卡独立世界书绑定尚未在公共宿主插件 API 中确认，不能宣称已完整支持。
- 没有获批 production Profile、公开 Catalog、License 或正式升级/回滚策略。
- 浏览器内开局 UI 的视觉、交互和本地模型实玩仍需产品所有者体验反馈；自动化测试不能替代该验收。

## 下一阶段

1. 收集隔离宿主的视觉、交互、BUG 和本地模型实玩反馈，只修阻塞第一阶段体验的问题。
2. 评估 `dsh-tavern play run` 在开局之后的自动化游玩回归，区分浏览器 UI 验收与服务端游玩验收。
3. 再决定 production Profile、License、Catalog、正式版本和升级/回滚策略；在获批前保持 `technical-preview`。

4A–4E 技术基线见 [`docs/roadmap.md`](./docs/roadmap.md)。

## 禁止事项

- 不复制旧仓库完整 Git 历史。
- 不把旧状态流水账作为新仓库权威文档。
- 不把 test-only `journey-minimal` 或 `ordinary-life` 描述为生产 Profile。
- 不在没有迁移方案时修改插件身份或已有存储 Owner。
- 不以测试数量或 CI 成功替代可安装与真实宿主验收。
