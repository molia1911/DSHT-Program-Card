# 项目状态

## 当前里程碑

保留 4A–4E 技术预览与隔离宿主成果；5A 的旧入口假设已被 5X 设计修订。5B 已批准，5C 基础入口已完成，5D 已完成 A1–B2。6A 已实现本地 `openingExtraction`；6B 已接入 A2–B2；6C 已接通并实测宿主 AI 残差候选、预算、缓存、真实 cache miss 取消和人工审核；6D 已实现并实测 C1 服务端审核、冻结与 stale；6E 已实现显式适配器、读回校验、持久化 Receipt 和无适配器失败关闭。7A 已冻结 Starting Package v2 契约；7B 已实现按局 Repository、v1 只读映射和 core-only RPC；7C 已实现 Target Capability v1、按卡变量 Schema 和沙盘模块校验；7D 已实现沙盘 B1 v2、自动只读目标绑定、动态模块和失败关闭；7E 已实现沙盘 v2 审核、冻结、target 交接和字段级读回；7F 已实现解除关联确认、原生返回提醒、归档语义和宿主删除事件清理。8A–8F 已实现 Opening Preset v1、最多 256 个开场的本地索引、A2–A3 预检、B1 选中开场绑定、B2 开场白投影和 Repository v3。`rc.41` 已用 13 张真实卡和 54 开场复杂卡完成 8G 隔离验收。9A 已形成 Program Lifecycle v1 决策、八份机器 Schema 和 33 项契约测试。9A.1 已完成 A2–A3 唯一作者开场选择、B2 只读绑定开场、恢复完整 Digest 和“来源 / 装配 / 审核”三段式初始分组。9B 已实现卡片级 Program Model、确定性 Build、不可变 Release、Binding 和最小 Studio 入口。9C 已实现自有 `scene-core` 的最小场景 Runtime、Program Session sidecar、D1 游玩页、真实模型回合、刷新/重启恢复以及关联/删除生命周期。真实 `.dshcard` 第三方 GameMode 初始化仍因宿主缺少跨插件调用/读回接口而阻塞。

9C 当前实机候选为 `0.1.0-rc.52`。9B 的 Studio 已完成真实卡《妓院窑姐儿v1.3》上游闭环；9C 在真实卡《猎笼计划 0.9》上完成 `Program Model → Build → Release → Binding → Opening → Session → Runtime`，连接本机 Gemma 模型完成一次真实回合，Runtime revision 从 `1` 推进到 `2`，`scene.turn` 从 `0` 推进到 `1`。刷新页面和重启宿主后，仍恢复同一 Session、Release、冻结开场和回合历史；取消关联会立即释放产品覆层并回到宿主原生输入区，但保留 Runtime sidecar、冻结快照和回合；重新关联后恢复 D1 和同一回合；宿主删除对局时会取消在途模型响应，单局数据跟随宿主生命周期清理。`rc.52` 同时通过 390px 窄屏检查，没有页面级横向溢出。包内 Node 核心测试 686 项、fixture 测试 51 项、Python 契约测试 263 项通过；生产边界为 77 个源文件和 3 个入口文件。

## 已完成

- 9C 新增最小场景 Runtime：消费冻结 Session，锁定精确 Release，接收行动并调用宿主模型，保存有界回合和状态；真实卡《猎笼计划 0.9》完成一回合，刷新和宿主重启后可恢复。
- 9C 新增 D1 游玩页、Runtime sidecar 和宿主生命周期处理；取消关联回到宿主原生输入区但不删除单局数据，删除事件会取消在途响应并跟随宿主清理。
- 9C 生成并安装 `dsht-program-card@0.1.0-rc.52`：Package Digest `sha256:86093efc816ff3108e326ee36ae01115e2271c52656ab0336002b6db3f9e0037`，ZIP SHA-256 `c26013530d106e88ad9d1e85cb77c4220b40193d8bbd07088ba4c4f496ac1a37`，隔离 DSH `3382` 重启后正常。
- 9C 完整检查通过：686 项 Node 核心测试、51 项 fixture 测试、263 项 Python 契约测试、22 个生产 Schema、77 个生产源文件和 3 个入口文件。
- 8A 新增 `dsht-opening-preset-v1` Schema、Opening Preset v1 契约、`0009` 决策和 7 项 Python 契约测试。
- 8B 新增 `opening-presets.mjs`：最多 256 个开场、完整正文 Digest、320 字预览、六类分类、A–D 影响等级、新局资格和稳定目录摘要。
- 8B 支持 `<initvar>`、`<stat_data>` 和 `<opening_state>` 的有界扁平状态种子；非法 JSON 保留 `review` 和原文 Digest，不丢弃开场。
- 8B 将开场与受限世界书条目联动，命中禁用条目时生成 C 级影响和 warning；不自动切换世界书。
- 真实卡只读验证：`猎笼计划` 识别问询，`岁岁年年` 的 6 个备选均解析 `initvar`，`鹿知予` 的 3 个阶段开场均携带 `initvar`，`脂粉丛中养玉郎` 的 54 个开场全部索引且未截断。
- 完整 `npm run check` 通过：13 个生产 Schema、70 个生产源文件、3 个入口文件、650 项 Node 核心测试、51 项 fixture 测试和 229 项 Python 契约测试。
- 8C 修复开场标签/预览上限不一致造成的复杂卡阻断，并新增回归测试：证据标签支持契约上限 `160`，候选预览支持 `320`。
- 8C 将整段 fenced HTML `first_mes` 识别为“封面 / 展示”，不再把 CSS/HTML 正文展示为正式叙事；预览使用安全说明文本。
- `rc.41` 在隔离 DSH `3382` 完成 13 张真实卡抽检：`猎笼计划` 问询 fail closed，`真实世界模拟器` 加密工坊不生成情境，`鹿知予` 教室地点与情境可用，`妓院窑姐儿` 54 开场和同卡双局均正常。
- 修复 120 字证据截断的尾空格校验问题，`未婚妻的旅行` 两份资产不再报 `Evidence excerpt`；人物 `【名称】角色档案` 标题清洗为名称，问句不再成为身份。
- 54 开场卡第 6 开场 Stage 3 显示天赐、凤来楼、3/3 必填；保存草稿 revision 1 后刷新仍保留。同卡默认开场局与第 6 开场局的情境、地点、人物和关系数量不同，未串值。
- 初始关系改为只接受带玩家指向的明确亲属或角色关系；真实卡输出“亲生母亲、姐姐、贴身丫鬟、姐姐”，不再把人物背景传记当成关系。
- Stage 4 沿用卡内原开场，Stage 5 技术检查通过并冻结 revision 1，Stage 6 在 0 个适配器时明确 unavailable；刷新后继续入口保留。
- 54 开场真实卡在 390px 下 `innerWidth`、`scrollWidth` 和 `clientWidth` 均为 `390`，未出现页面级横向溢出。
- 生成并安装 `dsht-program-card@0.1.0-rc.41`：Package Digest `sha256:d21a5060141b246113c9e4992566a968c52b5a9f1b4f3e040bb221c71cf320cb`，ZIP SHA-256 `5d78d6c739083cb293a156079051185b0a3d7d2ba2004114d1d9995ff769ee4e`，重启后 `.tavern-status.json` 为 `ok: true`。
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
- 记录 8 类世界基底骨架；调研确认题材分类应保持软标签，条目类型、来源证据和 revision 才是解析主结构。
- 完成沙盘开局比较调研：游戏作品普遍把世界条件、开局模板、角色创建、关系/队伍、落点、资源、世界状态和叙事入口分层；公开程序式卡多数仍是固定开场或单卡自定义表单。
- 记录 5X 产品化路线和决策草案 `0005`：关联为唯一卡片管理动作；Page 2 先检测世界风格与资料范围；起始包、开场白和审核冻结分离；叙事冲突只提示，技术错误才阻止。
- 完成 5B 设计产出：六阶段页面数据模型、5B 设计验收矩阵和宿主能力可行性检查；公开 API 可读取卡与世界书，但当前不能枚举任意 GameMode 的初始化和字段能力。
- 修正 5X 引擎与变量边界：程序式引擎由 `.dshcard` 卡内 GameMode 提供；产品二只生成/交接引擎变量和扩展值，不写 MVU；通用前端可完全替换但不修改引擎；场景开局先于沙盘，沙盘 MVP 使用最小变量组。
- 完整 `npm run check` 通过：10 个规则文件、10 个生产 Schema、两个 fixture、54 个生产源文件和 3 个入口文件、514 项 Node 核心测试、51 项 fixture 测试及 222 项 Python 契约测试。
- 5C 实现关联任意可读卡，不再以旧 marker 作为关联前提；保留 `cardId / name / revision` 校验。
- 5C 实现按 `gameId` 持久化的三选一开局决定：宿主原生、场景、沙盘。
- 选择宿主原生后写入本局 `native-opt-out`，当前局入口消失，卡片关联保留，新局重新提供三选一。
- 直接关闭三选一不写决定；场景决定在同一局刷新、重启和重入后恢复。
- 沙盘选项保留但禁用并说明原因，不保存虚假沙盘配置。
- 开局决定与 Opening Session 共用插件单局 Game Data 信封；旧存档自动补 `openingDecision: null`，避免新增第二份争写存储。
- 普通卡选择场景方式时会保存本局决定，但不启动仍要求旧声明的技术预览工作台；Page 2–5 在 5D 接通。
- 场景或沙盘决定绑定当前卡片 revision；卡片更新并重新关联后，旧决定失效并要求重新选择。
- 5C 自动化验收见 [`docs/acceptance/5c-opening-entry.md`](./docs/acceptance/5c-opening-entry.md)。
- 生成并安装 `dsht-program-card@0.1.0-rc.5` 到隔离 DSH `3382`，安装前完成整目录和插件设置备份。
- 隔离宿主确认三选一、直接关闭、场景决定、刷新恢复和进程重启恢复；插件状态为 `ok: true`。
- 5D Page 2 新增泛化分析服务，普通可读卡不再依赖程序卡 marker 即可分析当前卡和世界书。
- Page 2 通过宿主 `openOverlay` 打开独立覆层，场景开局决定保存后直接进入资料检测，关闭后可从“继续场景开局”恢复。
- Page 2 先展示世界基底、特征、语气和玩法重心，再展示资料范围与开局线索；题材只是软标签，不自动开放沙盘。
- 服务端 `analyzeOpening` 只接受 `gameId` 和受限来源 ID；默认读取 4 个来源、总上限 6 个、每来源最多分析 120 个条目、输出最多 8 个相关条目。
- Page 2 支持玩家取消来源并重新检测；空选择降级为卡内元数据与开场分析。
- Page 2 在卡片 revision 变化、来源身份不符和未知来源时失败关闭；结果标记为不持久化，不复制完整卡或世界书。
- 5D Page 2 验收见 [`docs/acceptance/5d-page-2-analysis.md`](./docs/acceptance/5d-page-2-analysis.md)。
- 完整 Node 核心测试增至 526 项；生产包边界校验通过 56 个生产源文件和 3 个入口文件。
- 生成 `dsht-program-card@0.1.0-rc.7`，备份后安装到隔离 DSH `3382`；Page 2 打开、来源取消与重检、关闭恢复、刷新和进程重启通过。
- Page 3 已实现最小场景起始包、服务端重新验证的 `readSceneDraft` / `saveSceneDraft`、按局 revision 校验和刷新/重启恢复；设计仍明确不复制世界书正文、不提前编辑开场白、不伪造程序变量。
- Page 3 当前保存玩家称呼、身份、地点、时间、情境摘要、在场人物和初始关系，并短引用来源条目。
- Page 3 验收见 [`docs/acceptance/5d-page-3-scene-draft.md`](./docs/acceptance/5d-page-3-scene-draft.md)。
- 完整 `npm run check` 通过：533 项 Node 核心测试、51 项 fixture 测试、222 项 Python 契约测试，以及 58 个生产源文件和 3 个入口文件边界校验。
- 生成 `dsht-program-card@0.1.0-rc.9`，备份后安装到隔离 DSH `3382`；Page 3 保存 revision 1、刷新/重启恢复、revision 2 递增和 `analysisId` 读取绑定均通过。
- 将 Page 1–3 收口为同一个全屏故事工作台：顶部持续显示人物卡身份和五阶段轨道，后一阶段在前进后才开放，Stage 2–3 可返回。
- Stage 2 使用世界基底、语气、玩法重心和证据 Bento 面板；Stage 3 使用起始包实时摘要和注册式分节折叠，人物、场景、关系按统一元数据渲染状态、摘要和编辑区。
- 返回 Stage 2 或通过阶段轨道重入 Stage 3 时，检测结果和编辑状态保持挂载，不重复读取卡或草稿。
- Stage 3 增加未保存修改保护：返回、切换阶段或返回酒馆前显示确认；选择继续编辑保留输入，确认放弃后恢复服务器上次保存的草稿。
- 完成桌面与 390px 窄屏验收：表单单列、阶段名称保留、阶段轨道内部横向滚动、页面没有横向溢出。
- 完整 `npm run check` 通过：542 项 Node 核心测试、51 项 fixture 测试、222 项 Python 契约测试，以及 59 个生产源文件和 3 个入口文件边界校验。
- 新增仓库专用 [`docs/acceptance/ui-quality-gate.md`](./docs/acceptance/ui-quality-gate.md)，把色彩语义、对比度、键盘焦点、44px 热区、状态恢复、减弱动效、极光玻璃、分节折叠和 AI 人工控制收敛为 32 条门禁。
- 将“纸感编辑式”视觉替换为深海/晨雾两套极光玻璃主题：极光先作为背景承载，再叠加单层玻璃；支持无 `backdrop-filter` 回退、`prefers-reduced-motion` 和主题刷新保持。
- 将品牌强调色与错误色分离：冰蓝到暮紫用于主操作和阶段焦点，红色只保留给错误；两套主题分别检查正文、辅助文字、主按钮和错误状态。
- 确认层新增焦点陷阱、Escape 关闭和焦点归还；交互元素热区统一不小于 `44×44px`，并补充完整的 `prefers-reduced-motion` 降级。
- Stage 3 支持多节独立展开，节头持续显示必填状态和实时摘要；默认打开第一个缺失必填节，切换 Stage 后保留展开状态，折叠不修改草稿或 dirty 状态。
- 生成并安装 `dsht-program-card@0.1.0-rc.20` 到隔离 DSH `3382`；完成深海/晨雾切换、刷新保持、Stage 2–3 返回、分节折叠、确认层键盘路径和 390px 无页面横向溢出检查，插件状态为 `ok: true`。
- 连续工作台验收见 [`docs/acceptance/5d-continuous-opening-workspace.md`](./docs/acceptance/5d-continuous-opening-workspace.md)。
- Stage 4 新增独立 `openingDraft`：只保存原开场、改写或完全自定义中的一个最终开场，绑定卡 revision、`analysisId`、来源摘要、`sceneDraftRef`、正文摘要和自身 revision。
- 新增 `readOpeningDraft` / `saveOpeningDraft`：服务端重新读取卡和来源，要求起始包完整，拒绝伪造正文摘要、旧 opening revision 和旧 `sceneDraftRef`。
- Page 4 新增原开场只读预览、改写编辑器、自定义编辑器、开场方式切换和未保存修改保护。
- 修复起始包更新后 Stage 4 复用旧上下文的问题；底部“继续到开场白”和顶部阶段轨道现在都重新读取最新 `sceneDraft`，并显示“开场草稿需要复查”。
- 新增 Stage 4 服务端、仓储、页面和构建测试；完整 `npm run check` 通过 549 项 Node 核心测试、51 项 fixture 测试、222 项 Python 契约测试，以及 60 个生产源文件和 3 个入口文件边界校验。
- 生成并安装 `dsht-program-card@0.1.0-rc.22` 到隔离 DSH `3382`；Stage 4 三种模式、保存、刷新恢复、进程重启恢复、起始包变化后的 stale 提示、阶段轨道重入、深海/晨雾主题和 390px 无页面横向溢出均通过，插件状态为 `ok: true`。
- Stage 4 验收见 [`docs/acceptance/5d-stage4-opening-text.md`](./docs/acceptance/5d-stage4-opening-text.md)。
- 新增 [`docs/decisions/0006-local-extraction-ai-residual-and-freeze.md`](./docs/decisions/0006-local-extraction-ai-residual-and-freeze.md)，确认本地规则解析优先、AI 只处理残差、Page 5 冻结产品二快照、Page 6 再交接目标引擎。
- 新增 [`docs/roadmap-6x.md`](./docs/roadmap-6x.md)，把后续工作拆为 6A 本地解析契约、6B Page 2–4 接入、6C AI 残差候选、6D Page 5 审核冻结、6E Page 6 引擎交接。
- 6A 新增纯本地 `opening-extraction.mjs`：9 个通用槽位、`ready / ambiguous / missing / unsupported` 四态、候选证据、覆盖度和不超过 6000 字符的 AI 待补计划。
- 本地抽取复用受限卡片字段、开场和分析条目，不调用模型或网络，不复制完整卡或世界书；相同输入重复分析得到完全相同的摘要和结果。
- 新增未知槽位、非法 origin、超长候选、伪造证据、计划不一致和诊断不一致的失败关闭校验。
- 新增 6A 架构契约与验收记录；Node 核心测试增至 556 项，生产包边界通过 61 个源文件和 3 个入口文件。
- 6B 在 Page 2 新增本地覆盖度、必填缺口、字段候选、origin 和短证据展示，并保留旧 `slotCandidates` 降级路径。
- Page 3 新草稿只自动预填 `ready` 且单一候选的字段；`ambiguous/missing` 保留手动选择，程序变量不预填。
- Page 3 已有草稿不被本地候选覆盖；玩家可显式选择替代候选或点击“填入空缺字段”，保存仍走现有草稿 RPC 和玩家 origin。
- Page 4 标注开场候选的本地来源与置信度，仍只保存最终选择的一个开场；页面打开和阶段切换不调用模型。
- 新增 6B 架构与验收记录；Node 核心测试增至 560 项，连续工作台专项测试 16 项，完整 `npm run check` 通过。
- 生成并安装 `dsht-program-card@0.1.0-rc.23` 到隔离 DSH `3382`；Page 2 本地覆盖度、Page 3 候选与已有 revision 7 草稿恢复、深海/晨雾主题和 390px 无横向溢出均通过。
- 6B 隔离验收没有调用模型、没有覆盖已有草稿，也没有保存新的起始包 revision；插件状态为 `ok: true`。
- 6C 新增 `opening-ai-candidates.mjs`：只向宿主后台任务发送 `requiresAi=true` 的残差槽位和最高分证据，输入/输出硬上限为 `6000/3000` 字符。
- AI 候选绑定 `analysisId`、卡 revision、草稿 revision、抽取摘要和提示词版本；同一摘要与 revision 复用缓存，同一局只允许一个在途请求。
- 取消会中止宿主任务，迟到结果不能写入候选集；接受候选只填入编辑器，不自动保存，失败后仍可手动开局。
- 6D 新增 `opening-review.mjs` 和 Page 5：技术错误阻止冻结，叙事提示只提示；冻结生成唯一 `frozenOpening`，不启动引擎、不生成 Receipt。
- 6E 新增显式引擎适配器协议、读回 Digest/必需字段校验、持久化 Receipt 和 Page 6；无适配器时明确 `unavailable`，不伪造成功。
- 接受并保存后的 AI 候选可在最终冻结构成 provenance；旧草稿 revision 仍禁止继续接受新候选。
- 新增 6C–6E 架构与验收文档；Node 核心测试增至 `583` 项，生产包边界通过 `64` 个源文件和 `3` 个入口文件。
- 生成并安装 `dsht-program-card@0.1.0-rc.24` 到隔离 DSH `3382`；ZIP SHA-256 为 `41786eafe8678c004b39e0fe0a605779524d44d95eadfe75cbf1db01947a4a11`，插件状态为 `ok: true`。
- 6C 在隔离宿主实际发起 AI 残差任务；本地端点 `127.0.0.1:18080` 返回 `ECONNREFUSED`，页面恢复按钮状态且没有写入候选，失败关闭成立。
- 6D 实际冻结 revision `1`，快照 Digest 为 `sha256:45922b581fa6c622c508968d2aabfb55d84ed1fbb8d5bd55831a5e18711f300c`；刷新并重新进入后仍保留该快照。
- 6E 在隔离宿主显示“当前无法交接”和 0 个适配器，冻结 revision `1` 保留但不生成 Receipt；重入后结论不变。
- 390px 复验页面 `scrollWidth` 与 `clientWidth` 均为 `390px`，没有页面级横向溢出。
- 启动本地 Gemma4-26B 后，`rc.25` 至 `rc.27` 依次修正跨槽位证据、字段类型和模型输出形状兼容；最终保留严格证据与字段校验。
- 生成并安装 `dsht-program-card@0.1.0-rc.27` 到隔离 DSH `3382`；Gemma 返回 `3` 个通过校验的候选，候选集 revision 为 `1`。
- 接受 `1` 个候选后只更新编辑器，没有自动保存；同一输入摘要再次请求时直接复用缓存，没有重复调用模型。
- Page 5 重新冻结 revision `2`，Digest 为 `sha256:a6ae8822b5cdd19055dbe9c0b2c78ef9c1cf6a1ebf38ef700f5e169d0327166b`，采用 AI 候选 `1` 个。
- Page 6 保留冻结 revision `2`、注册适配器 `0` 个，并继续显示“当前无法交接”；没有生成 Receipt。
- 在全新临时局完成 6C 真实 cache miss 取消：请求运行 `11,943 ms`，玩家取消后宿主约 `46 ms` 标记 `MODEL_STREAM_ABORTED`；等待 `190` 秒后候选集仍为 `null`、草稿 revision 仍为 `1`，插件数据文件哈希和 mtime 未变化。
- 7A 新增 `dsht-starting-package-draft-v2` Schema、Starting Package v2 契约、目标绑定、模块、provenance 和 v1 映射验收矩阵。
- 7B 新增 `starting-package-draft.mjs`，严格规范化 v2 core/target/modules/provenance/validation，并从当前 analysis 生成来源摘要和字段 provenance。
- 7B 在单局 Repository 中新增 `startingPackageDraft`，复用按局队列、revision CAS、写入读回和字节上限；旧信封自动补 `null`。
- 7B 新增 v1 `sceneDraft` 到 v2 core 的只读映射；首次保存 v2 生成独立 `draftId` 和 revision 1，不原地改写 v1。
- 7B 新增 `readStartingPackageDraft` / `saveStartingPackageDraft`；读取返回 `v2 / sceneDraft-v1 / empty`，保存返回 `draft / unchanged`。
- 7B 阶段 RPC 只开放共同核心；7C 已扩展为沙盘能力解析和服务端 target 绑定。
- 7B 未修改 Page 3 前端，未生成候选包，也未在隔离 DSH 执行 v2 交互验收。
- 7C 新增 `target-capability-registry.mjs`，按精确 `cardId` 解析变量 Schema、模块、字段和读回字段。
- 7C 新增 `dsht-target-capability-v1` 生产 Schema；同一引擎不同卡不能串用模块，多适配器在底层 RPC 显式选择，7D 页面失败关闭。
- 7C 新增 `readStartingPackageTargets`；沙盘 RPC 由服务端生成 target，浏览器不能提交 target。
- 7C 场景开局提交 target/modules 失败关闭；沙盘未知模块、版本不匹配、未知字段、类型/范围错误失败关闭，必需项缺失写入 `validation.missing`。
- 7C 未修改 Page 3 前端，未注册真实 `.dshcard` 能力，未生成候选包，也未在隔离 DSH 执行沙盘验收。
- 7D 新增沙盘 Page 3 v2：目标由服务端自动只读绑定，不显示适配器选择；多目标或只有核心时失败关闭。
- 7D 将共同核心拆为 `PROTAGONIST / SCENE / CAST / RELATIONSHIPS` 四个可折叠分节，并按能力描述动态显示模块和字段。
- 7D 保存只提交 `core`、`modules` 和 `expectedRevision`，不提交 `target`；页面打开、折叠和保存不调用 AI。
- 7D 保持场景 Page 3 的 `sceneDraft v1` 兼容路径，既有 Stage 4 回归测试继续通过。
- 7D 未接通沙盘 Stage 4、Page 5 模块冻结/Page 6 读回，也未生成候选包或执行隔离宿主沙盘验收。
- 7E 新增 `opening-package-review.mjs`：沙盘 v2 审核重新校验 target、能力摘要、共同核心、必需模块、字段类型/范围、开场绑定和 stale。
- 7E 让 Page 5 按开局决定分流 v1/v2；沙盘冻结保存 core、modules、target、provenance、opening、handoff 字段声明和 `snapshotDigest`。
- 7E 新增 `handoffFrozenStartingPackage` 和 Receipt v2：只有目标引擎读回证明的字段进入 `appliedFieldPaths`，未读回字段写入 `unsupportedFields.path`，必需字段缺失时失败关闭。
- 7E 已接通沙盘 Stage 4 开场白、Page 5 冻结和 Page 6 字段级交接；真实 Target Capability 与适配器尚未注册，不能宣称真实引擎闭环。
- 7F 在单局信封新增 `unlinkReminder`，按 `gameId` 保存解除关联阶段、卡片身份和关闭状态，不复制卡或世界书正文。
- 7F 将取消关联改为确认流程；当前局解除关联后关闭产品二覆层，由宿主原生流程继续。
- 7F 注册状态页提醒，支持重新关联、查看管理页和关闭提醒；重新关联清除提醒但保留数据。
- 7F 注册 `tavern.onGameRemoved`：取消在途 AI、在按局队列建立墓碑，并让后续读写返回 `GAME_REMOVED`。
- 删除后不调用 `saveGameData` 写空值；单局草稿、冻结、Receipt 和提醒由宿主 Game Data 生命周期移除。
- 归档不触发删除事件，产品二数据保持不变；重复删除事件幂等，插件卸载时注销监听。
- 完整 `npm run check` 通过：618 项 Node 核心测试、51 项 fixture 测试和 222 项 Python 契约测试；生产包边界为 67 个源文件和 3 个入口文件。
- 生成 `dsht-program-card@0.1.0-rc.28`，分类为 `technical-preview`、`publishable: false`；Package Digest 为 `sha256:3276d1186f91c113a1adaef81765b2e7a01157cc5707bfbfc525b8552c793eca`，ZIP SHA-256 为 `123e9af09c3fb6af98b1e0e2218c05714cbf443fd1f63e010ac49ec697fc2e54`。
- 通过隔离 DSH `3382` 插件页上传 `rc.28`，重启后版本、启用状态和 `ok: true` 均正确。
- 取消关联首次点击只显示确认；确认后产品二入口消失、状态页显示 `draft` 提醒；关闭提醒在刷新后保持关闭，重新关联后入口和 Stage 2 既有草稿恢复。
- 临时对局归档与恢复前后，plugin-data 文件的摘要、mtime、Repository revision 和 sceneDraft revision 完全一致。
- 彻底删除临时对局后，chat 目录、索引和 plugin-data 均删除；刷新与宿主重启后没有复活。
- 宿主删卡只删除卡片文件并保留历史对局；随后批量彻底删除对局，对应 plugin-data 被移除，三张基线卡保持不变。
- 390px 下宿主、通用开局管理页和提醒条无页面级横向溢出；`scrollWidth` 与 `clientWidth` 均为 `390`。
- 最终宿主重启后 PID 为 `108121`，插件 `rc.28` 正常加载，`.tavern-status.json` 为 `ok: true`。
- 在 `127.0.0.1:8190` 拉起本地 Gemma4-26B，真实发起 4 个槽位残差请求；请求运行 `62,362 ms` 后被取消，宿主标记 `MODEL_STREAM_ABORTED`，页面约 `372 ms` 恢复空闲。
- 取消后再等待 `221 s`，plugin-data 文件摘要与 mtime、`repositoryRevision = 3`、`aiCandidates = null`、`sceneDraft.revision = 1` 均未变化，迟到结果没有写回。
- 在请求仍运行时尝试彻底删除对局，宿主以 `workspace/session-active` 和“active (subagent)”拒绝；取消后再次删除成功，chat、plugin-data 和 model-request 目录均移除。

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
- 全局启停仍是总开关，逐卡关联决定当前会话是否显示入口；5C 只完成入口决定和恢复，检索、抓取、手动 AI 解析与转译仍在后续阶段。
- 当前只可靠支持宿主启用的全局独立世界书；逐卡独立世界书绑定尚未在公共宿主插件 API 中确认，不能宣称已完整支持。
- 没有获批 production Profile、公开 Catalog、License 或正式升级/回滚策略。
- Page 2 当前使用确定性关键词和结构证据，不调用模型；置信度是提示，不是卡片准入或权威状态。
- Page 1–4 已完成极光玻璃视觉、返回、未保存保护和窄屏技术验收；产品所有者对最终视觉、复杂世界书卡和实际游玩体验的反馈仍待补充。
- Page 5 审核冻结已完成；目标 `.dshcard` 初始化、真实读回和通用游玩前端仍未完成。
- 当前公开宿主 API 不能跨插件枚举/调用/读回任意 GameMode；现有真实程序式卡也不接受起始包注入，因此 Page 6 真实闭环阻塞。
- 6C 的真实模型成功返回、缓存复用、cache miss 取消、候选接受、6D 的冻结/刷新和 6E 的 unavailable 已点验；复杂真实卡上的候选密度、返回结构稳定性和人工确认体验仍待验收。
- 7C–7E 已能按卡注册目标变量 Schema、模块和读回字段，在沙盘 Page 3 编辑、Page 5 冻结并向 Page 6 交接；真实 `.dshcard` 能力描述和真实适配器尚未注册。
- `rc.28` 已包含 7D–7F，但它仍是隔离技术预览，不是生产发行版。
- 7E 的冻结和 Receipt v2 只有合成能力与测试适配器证据；真实目标卡拒绝初始化、字段读回或部分支持仍未在真实引擎验证。
- 7F/7G 已覆盖归档恢复、批量彻底删除、删卡后的对局清理、提醒实机视觉和真实 Gemma 长响应取消；宿主禁止在活动子代理未结束时直接删除会话，`onGameRemoved` 期间的任务取消仍只有自动化覆盖。
- 5C 三选一的浏览器视觉、交互和重启恢复已基础验收；场景开局的完整页面体验与本地模型实玩仍待 5D 后续阶段。

## 下一阶段

9A、9A.1、9B 和 9C 已完成。下一阶段按 9X 后续门禁推进：

1. `9D`：真实卡首尾纵向切片，执行人物/地点/时间/关系质量矩阵和同卡双 Session 隔离。
2. `9E`：Release 历史、Binding 兼容、旧 Session 锁定、回滚和显式迁移。
3. `9F/9G`：完整 Studio、沙盘扩展、正式发布和第三方适配器兼容；前端深度视觉优化延后。

真实 `.dshcard` 的跨插件 GameMode 调用/读回仍受宿主公开 API 阻塞；没有适配器或读回证明时继续失败关闭，不伪造 Receipt。

4A–4E 技术基线见 [`docs/roadmap.md`](./docs/roadmap.md)，5X 场景入口见 [`docs/roadmap-5x.md`](./docs/roadmap-5x.md)，6X 执行记录见 [`docs/roadmap-6x.md`](./docs/roadmap-6x.md)，7X 路线见 [`docs/roadmap-7x.md`](./docs/roadmap-7x.md)。

## 禁止事项

- 不复制旧仓库完整 Git 历史。
- 不把旧状态流水账作为新仓库权威文档。
- 不把 test-only `journey-minimal` 或 `ordinary-life` 描述为生产 Profile。
- 不在没有迁移方案时修改插件身份或已有存储 Owner。
- 不以测试数量或 CI 成功替代可安装与真实宿主验收。
