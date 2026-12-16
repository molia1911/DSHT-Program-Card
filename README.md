# 扉页 / Flyleaf

> 给 DSH-Tavern 人物卡提供可审计的解析、可版本化的程序模型、可冻结的开局，以及可恢复的一局运行投影。

**当前状态：** `technical-preview` / `invited-internal-beta`，不是 production，也不是公开发行版。仓库源码与协议身份已切换为 `flyleaf-workbench`；隔离宿主 `3382` 仍运行上一验收候选 `dsht-program-card@0.1.0-rc.66`（本轮未重装，也未迁移旧内部测试数据）。尚未创建 Git tag 或 GitHub Release，License 状态为 `unresolved`。精确版本、摘要与验收数字以 [`STATUS.md`](./STATUS.md) 为准。

## 产品定位

扉页 / Flyleaf 是安装在 [DSH-Tavern](https://github.com/flizzywine/dsh-tavern) 中的配套插件，不是通用游戏引擎，也不是第二套人物卡或世界书编辑器。

它读取宿主持有的真实人物卡、世界书和开场内容，生成卡片级 **Program Model**，通过确定性校验形成不可变 **Release**；玩家新开一局时，再为这一局装配起始包、开场白并冻结 **Session**。进入游玩后，插件消费冻结 Session，向自有 `scene-core` 参考 Runtime 或显式目标 Adapter 交接，并保存有界的回合、状态与恢复数据。

这套设计主要解决三个问题：

- **开场事实有来源**：玩家、身份、地点、时间、在场人物与关系来自卡内证据和可复核候选，不靠固定模板拼接。
- **版本与对局不互相污染**：同一张卡可以保留多个 Release，旧 Session 永久锁定创建时的 Release 与冻结快照。
- **目标能力不冒充成功**：没有显式 Adapter、目标能力不足或服务端读回失败时保持 `unavailable`，不伪造 Receipt，也不把 `scene-core` 当作第三方兼容证据。

![扉页 / Flyleaf 职责边界与运行链路](./docs/assets/flyleaf-architecture.svg)

## 核心功能

### 1. 真实卡分析与开场索引

- 通过宿主只读读取当前卡、卡片 revision 与受限世界书；真实卡目录保持只读，不把卡片、世界书或开场正文复制进仓库。
- 建立最多 256 个开场的本地目录，区分正式叙事、中途场景、封面/展示、问询、工坊和未知内容，并记录影响等级、世界书依赖与新局资格。
- 识别 `<initvar>`、`<stat_data>`、`<opening_state>` 等状态种子；这些内容只用于源内容分析与种子展示，不自动转换成程序式 Runtime。
- 使用纯 JavaScript 的本地候选召回：引号感知切句、Aho-Corasick 实体词典、字段 BM25 与受限 top-K；默认不调用模型、embedding 或网络推理。
- 针对玩家称呼与身份、地点、时间、情境、在场人物、关系和程序变量输出 `ready / ambiguous / missing / unsupported` 四态候选，并保留原文证据、版本与摘要。
- 对超长开场采用有界扫描和尾部状态窗口，保留完整内容摘要与有界状态提示；安全上限用于防止 DoS、存储和模型预算失控。
- 可选 AI 残差只处理本地规则无法确认的字段：由玩家手动发起，限定输入输出预算，支持缓存与取消；候选需人工审核后才会进入草稿，不自动保存。

### 2. 独立 Studio 工作区

Studio 是宿主公开 `openOverlay` 打开的独立全屏浅色工作区，不是游玩页，也不复制宿主人物卡编辑区。它采用已确认的五步流程：

1. **卡片与来源**：展示当前卡、revision、来源摘要与已知限制，提供配置导入/导出；
2. **程序模型**：编辑卡片级默认模板、允许行动、最小规则、限制与必须确认项；
3. **模块与字段**：只读查看显式 Adapter 声明的字段 Schema、类型约束、必需模块与读回字段；没有目标能力时保持 `unavailable`；
4. **外观与只读试读**：编辑受控主题、背景和立绘槽位；试读不创建 Session、不写 Runtime sidecar、不调用模型、不生成 Receipt；
5. **构建与发布**：显式 Build、Publish、Release 详情、Binding 选择、回滚、归档与撤回。

Studio 采用显式保存与 revision 冲突提示，不声称自动保存。卡片级配置导入/导出只交换扉页自有 Program Model 草稿：预览阶段不写库，玩家明确保存后才生成新草稿，不创建宿主对局，不覆盖旧 Release、Binding 或既有 Session。

### 3. Opening 开局装配

Opening 以“来源 → 本局装配 → 审核冻结”为结构，保证一场开局只有一个事实源：

- 玩家选定作者开场后，后续装配共享同一个 `openingId + contentDigest`，不在多个页面重复选择不一致的开场；
- 起始包保存本局的玩家、场景、人物、关系以及显式 Adapter 声明的目标模块初始值；
- 开场白支持原开场、改写和完全自定义，并保留来源差异与冲突提示；
- 冻结时把精确 Release、起始包、最终开场白、来源与快照摘要一起写入 Session；
- 已知身份宏 `{{user}}`、`{{char}}`、`<user>`、`<char>` 按当前玩家称呼和角色名投影到展示，原始卡和 revision 保持不变。

游玩状态界面与开局设定界面属于不同层级，不会并行显示。当前冻结快照不会被后续提取规则或新 Release 原地改写。

### 4. 不可变版本与单局隔离

- **Program Model → Build → Release**：Build 是可丢弃的校验产物；Release 是不可变版本，记录卡片、模型、来源、Runtime 契约、模块与摘要。
- **Binding 选择**：Publish 不会自动改动 Binding；切换或回滚 Binding 必须显式执行，并且只影响之后的新局。
- **Session 锁定**：每个 Session 永久锁定创建时的精确 `releaseId + releaseDigest`、冻结开场与运行状态；新 Release 不会升级旧局。
- **引用保护**：被 Session 引用的 Release 不允许静默删除；当前只支持 Archive 与 Revoke，旧局读取 Archived 版本仍可继续，Revoked 版本失败关闭。
- **同卡多局隔离**：同一张卡的两个 Session 不共享开场、冻结快照、回合、变量或 sidecar；宿主 fork 不会继承源局的扉页运行状态。
- **生命周期跟随**：单局数据保存在宿主 Game Data 生命周期中，不建立插件级全局对局索引；宿主删除对局、取消关联和归档恢复均按宿主语义处理。

### 5. Runtime 工作台与受控投影

自有 `scene-core` 是最小参考 Runtime，用来验证冻结 Session、宿主模型推进、有界回合、状态恢复和前端投影的完整闭环，不承担完整游戏引擎职责。

Runtime 前端采用“书脊 + 手稿正文 + 局内工作台”的一体化工作区，并提供书页/舞台双模式：

- 左侧书脊显示真实回合与工作台入口；中间是手稿式正文和固定行动输入区；
- 右侧工作台默认收起，包含“世界 / 人物 / 状态 / 脉络 / 终端”五个页签，桌面可拖拽或键盘调宽，窄屏改为带焦点陷阱的抽屉；
- 书脊和背景的纯装饰文案属于展示层，不进入 Session、冻结快照、Runtime state、Digest、回合历史或模型 Prompt；
- 地点、时间、人物、状态与终端内容只来自服务端校验后的投影；
- 受控展示只接受 `inherit / deep / mist` 主题、`none / card-cover` 背景，以及最多 8 个 `cast-asset` 立绘槽位；只解析宿主内部资产 URL，不接受任意 HTML、CSS、JavaScript 或任意 URL；
- 拟物手机终端是只读通讯投影，支持 `undeclared / unavailable / empty / available` 状态，不提供输入框或发送入口，不建立插件内消息库。

### 6. 显式 Adapter 与失败关闭

通用 Runtime 与第三方自定义界面保持分离。第三方程序式卡继续由各自的 Adapter 或 GameMode 承接，插件只提供能力声明、交接与读回协议。

| 状态 | 含义 | 当前证据 |
|---|---|---|
| 自有 `scene-core` 参考 Consumer | 自有最小场景闭环，用于验证冻结、推进、恢复和同卡隔离 | 自动化与真实卡场景闭环；不代表宿主或第三方兼容 |
| 显式宿主 GameMode / Adapter | 目标声明 `Target Capability` 与 `gameModeHandoff`，由服务端完成初始化并读回证明 | 使用隔离环境中的 test-only 目标验证了宿主中介交接、字段读回与恢复 |
| `unavailable` | 缺少目标、目标未声明 handoff、能力不足、Adapter 缺失或读回不一致 | 失败关闭，保留冻结快照，不生成 Receipt，后续 Adapter 也不能绕过显式阻断 |

宿主 DSH-Tavern `a540d11` 起提供的 `gameModeHandoff` v1 只覆盖 `resolve / initialize / readback / reserve`，不向消费插件开放通用 `advance / project / view`。完整目标推进仍由目标 GameMode 或显式 Adapter 自己完成。

### 7. 内部公测打包与运维底座

- 候选构建强制显式语义化版本，区分 `technical-preview`、`invited-internal-beta`、`publicRelease` 与 `licenseStatus`；
- 输出 Package Digest、ZIP SHA-256、Node/宿主要求、兼容范围、已知限制与来源状态；
- 仓库提供备份、安装、升级、回滚、卸载和排障手册，以及通用 Adapter 契约与作者文档；
- 无获批 License 前不公开再分发候选包，也不把它描述为 production。

## 主链路与生命周期

```text
真实人物卡（宿主只读）
  → Studio：读取来源 → Program Model → Build → 不可变 Release
  → Binding：为之后的新局选择默认 Release
  → Opening：唯一开场 → 起始包 → 开场白 → 审核冻结
  → Session：按 gameId 锁定 Release、起始包、开场快照与来源
  → Runtime：自有 scene-core / 显式目标 Adapter / unavailable
  → 有界回合、状态 sidecar、受控投影、刷新与重启恢复
```

![扉页 / Flyleaf 主链路与生命周期](./docs/assets/flyleaf-lifecycle.svg)

| 对象 | 粒度 | 作用与不变量 |
|---|---|---|
| Program Model | 卡片级 | 保存卡片如何程序化运行的结构化设计与默认模板；不复制完整卡、世界书或开场正文 |
| Build | 卡片级 | 从模型编译出的临时验证产物，可丢弃、可重建，失败 Build 不能发布 |
| Release | 卡片级 | 不可变运行版本，绑定模型、来源、模块、Runtime 契约与摘要 |
| Binding | 卡片级 | 记录之后的新局默认使用哪个 Release；切换或回滚不修改既有 Session |
| Opening / Session | 单局 `gameId` | 锁定 Release、起始包、最终开场白、来源摘要与冻结快照，同卡多局互不串值 |
| Runtime sidecar | 单局 `gameId` | 保存有界回合、运行状态与恢复信息；跟随宿主对局生命周期，不汇总到全局索引 |

## 技术设计

### 职责与数据权威

| 责任域 | 持有与负责 | 不负责 |
|---|---|---|
| DSH-Tavern 宿主 | 人物卡、世界书、卡片 revision、`gameId`、原生对局、对话分支、完整存档导入/导出、宿主资产、原生 GameMode 与模型能力 | 理解某张卡的开局语义、维护扉页版本模型 |
| 扉页 / Flyleaf 插件 | 卡片关联、分析与开场目录、Program Model、Build、Release、Binding、Opening Session、配置交换、扉页 Runtime sidecar、Studio/Runtime 前端 | 复制卡库/世界书/完整开场、执行通用规则引擎、新建宿主对局 |
| 显式目标 Adapter / GameMode | 声明目标变量 Schema 与模块、执行目标规则或自定义界面、管理目标自身状态、提供服务端读回证明 | 冒充通用 Runtime 或绕过宿主 handoff 契约 |

### 受控解析与证据链

- 默认链路是确定性本地解析：规则版本、召回版本与来源摘要一起写入结果，同一输入重复分析得到稳定结果。
- 每个候选保留来源证据与 SHA-256 摘要；Schema 校验、证据 grounding 和字段级 P/R/F1 组成独立门禁，失败即阻断而不是用“看似合理”的文本补空。
- 结构和叙事分离：控制块、状态块、HTML 封面、问询/工坊与正式叙事不会混成伪事实；未解析模板、未确认称呼和不可靠关系子串不会冒充已识别字段。
- 可选 AI 残差是独立路径，只处理明确缺口的槽位，具有预算、证据绑定、缓存、取消和人工审核 provenance；它不是默认解析器，也不会绕过本地证据与人工确认。
- 真实卡质量报告只写仓库外的计数、摘要和错误码，不把卡片正文或真值样本带进仓库。

### 两个独立前端

| 界面 | 视觉与用途 | 数据边界 |
|---|---|---|
| Studio | 浅色、全屏、五步制作与发布工作区，强调清晰阅读与频繁操作 | 只操作已保存草稿与显式 Release；试读不创建 Session、不写 sidecar、不调用模型 |
| Runtime | 深海书卷感的书脊、手稿正文与收起式工作台，强调沉浸与状态查看 | 只渲染服务端投影出的冻结快照、回合、状态与受控展示；装饰文案不进入游玩上下文 |

两者在响应式与可访问性上共用同一质量口径：桌面展开后焦点进入关闭按钮、关闭后归还触发入口；窄屏使用抽屉与焦点陷阱；长地点、时间、情境与 Digest 可换行，390px 宽度下不产生页面级横向溢出。

### 协议、版本与安全

- 插件身份为 `flyleaf-workbench`，运行时要求 Node.js 24 或更高；完整宿主 handoff 需要支持 `gameModeHandoff@1` 与服务端持久读回的 DSH-Tavern（内部候选声明 `3.7.0+`）。
- `schemas/` 中的 25 个生产 JSON Schema 是机器协议单一来源；`packages/flyleaf-workbench/source-lock.json` 锁定生产源文件和构建入口，`client.js` 由源码构建产生。
- 外部卡片和世界书视为不可信输入；宿主 RPC 校验当前 `gameId` 作用域、revision、摘要和容量，浏览器不能自行声明 Release 已发布、Session 已冻结或 Runtime 已成功。
- 目标能力必须来自显式注册表；模型中的目标能力快照过期、字段被篡改、模块不匹配或读回失败都会失败关闭。
- 测试夹具、真实卡内容、模型日志和截图不进入生产候选包；受控展示与终端投影均执行服务端与客户端双重白名单校验。

## 当前验证结果

| 验证面 | 当前结果 |
|---|---|
| 仓库完整检查 | `npm run check` 通过：797 项 Node 核心测试、51 项 fixture 测试、263 项 Python 契约测试、25 个生产 Schema、83 个生产源文件与 3 个入口文件 |
| 隔离宿主 | `0.1.0-rc.66` 已装入隔离 DSH `3382` 并重启恢复；插件状态为 `loaded`、`enabled: true`，16 张卡片文件哈希保持不变 |
| 9D 真实卡首尾切片 | 使用 54 开场真实卡完成 `Studio → Release → Binding → Opening → Session → 宿主交接 → 读回 → 恢复`；通过宿主 `a540d11` 与临时 test-only 目标完成 7/7 字段读回，重启后仍恢复；该临时目标不是第三方兼容证据 |
| 解析质量矩阵 | 主卡库 17/17、隔离 4E 16/16 张卡分析成功；102/102 与 96/96 字段证据 grounding 通过，Schema 失败 0，默认链路模型调用 0；覆盖单开场、多开场、`<initvar>`、MVU、HTML 封面、问询/工坊、加密占位与超长世界书，`<stat_data>` 由合成回归覆盖 |
| 隔离与生命周期 | 同卡双 Session、冻结快照、Runtime sidecar、刷新与重启恢复、Binding 回滚只影响新局、fork 清理、Release Archive/Revoke 与引用保护均有自动化验收 |
| Studio 与 Runtime 前端 | 独立浅色 Studio 五步流程、只读试读、完整 Runtime 书脊工作台、五页签、受控终端投影与 1440/390 视口检查通过；操作不写入真实卡目录 |
| 内部公测底座 | `rc.65`/`rc.66` 候选元数据、运行手册、Adapter 作者文档与兼容矩阵已交付；没有公开发布、tag/GitHub Release 或获批 License |

真实卡质量矩阵证明的是分析链路稳定、证据可追溯与门禁有效，不等于高语义准确率。人工真值基线、当前缺陷和证据区间以 [`docs/acceptance/`](./docs/acceptance/README.md) 为准。

## 当前缺陷与边界

### 设计上不提供

- **不是通用游戏引擎**：插件不内置战斗、经济、事件、时间线或长期规则结算引擎；这些执行逻辑属于目标 GameMode 或显式 Adapter。
- **不执行任意卡片前端**：不接受卡片 HTML、CSS、JavaScript、内联样式或任意 URL；第三方自定义游玩界面由各自 Adapter/GameMode 承载，通用 Runtime 只消费受控槽位与投影。
- **不建立第二套内容库**：不复制人物卡、世界书、完整开场正文或对话历史，不建立插件级全局对局索引，也不把扉页 Session 当成宿主存档。
- **不提供插件内新建宿主对局**：新建对局、对话分支和完整存档导入/导出归 DSH-Tavern 宿主；玩家复用配置时使用扉页自己的卡片级 Program Model 导入/导出，而不是要求插件克隆宿主对话。
- **不自动识别并转成沙盘**：普通卡、MVU、`<initvar>` 与 `<stat_data>` 只作为源内容分析；只有玩家显式选择且目标 Adapter 声明能力时才装配对应模块，不在插件内伪造变量执行引擎。

### 尚未完成或质量仍受限

1. **还不是正式发行版**：当前为 `technical-preview` 与极小范围内部公测，候选包 `private: true`、`publishable: false`、`publicRelease: false`、`licenseStatus: unresolved`；没有公开 Catalog、签名、正式发布流程或获批 License。
2. **真实第三方 Adapter 尚未接入**：Linwei、Newport、Genshin、Pokemon 等卡均没有在本项目中完成显式 Adapter、Target Capability 与服务端读回验证；生产候选装配的沙盘目标路径为 `unavailable`。宿主 `gameModeHandoff` v1 不提供通用 `advance / project / view`，`scene-core` 只作参考 Consumer，不能宣称第三方兼容。
3. **解析准确率仍需人工审核**：默认链路只有纯 JS 候选召回与确定性规则，没有启用语义模型或 embedding。初始关系仍可能长期返回 `missing`，多视角主角、叙事时钟冲突、世界书宏和复杂地点句仍可能出现歧义或需要复核；世界书条目中的宏并非全部展开。旧 v3 的 10 卡人工真值子集自动准确率 40.0%、精确匹配 41.7% 仅作为历史基线；规则 v4 本轮未取得可读人工真值文件，不宣称准确率提升。`<stat_data>` 目前由合成测试覆盖，真实卡样本尚未检出该标签。
4. **Studio 仍有交互边界**：Studio 前端保持卡片级入口，尚未提供开场选择器；`openingId` / `openingDigest` 只有通过 API 显式传入时才生成作用域默认模板。每张卡当前只有一个可编辑 Program Model 槽位，导入配置会生成新的模型 revision 而非并行多草稿；目标模块的单局初始值仍由 Opening 填写与冻结，不在 Studio 制造卡片级字段值。
5. **Release 物理删除与完整性复核尚未闭环**：当前只开放 Archive/Revoke，不开放 Release 物理删除；需要等待完整 UsageLedger 对账、跨存储恢复与容量门禁。旧数据 UsageLedger coverage 可能是 `partial`。此外，`readRelease` 尚未重新计算 artifact 正文摘要，读取成功不能单独等同于内容完整性复验。
6. **受控终端没有内置真实数据源**：终端通讯投影契约、校验与前端三态已实现，但生产候选装配没有内置第三方 `terminalProjector`；没有投影时保持 `undeclared` 空态。终端不提供真实发送、消息持久化模型或输入入口，也不能把客户端数据或 Release 静态字段当作通讯投影。
7. **配置交换范围有限**：导入/导出仅处理卡片级 Program Model，不包含 Opening 草稿、开场正文、沙盘初始值、Runtime 回合、Receipt 或宿主存档；旧版 v1 场景快照模型需先重新生成或迁移后才能导出。

## 开发与验证

仓库测试基于 Node.js 24+ 与 Python 3.13，不需要额外安装 npm 依赖：

```bash
# 完整仓库检查：规则、Schema、链接、生产边界、Node、fixture 与 Python 契约测试
npm run check

# 仅运行核心测试
npm run test:core

# 仅运行 Python 契约测试
npm run test:python

# 在仓库外构建内部候选包，必须显式指定精确语义化版本
npm run build:candidate -- \
  --output=/tmp/flyleaf-workbench-candidate \
  --version=<exact-semver>
```

`build:candidate` 的输出版本、ZIP SHA-256 与 Package Digest 需记录到验收文档；不得把测试夹具、真实卡内容、截图或临时目录带入仓库或候选包。

### 仓库结构

```text
packages/flyleaf-workbench/
  src/services/     解析、Studio、生命周期、Runtime、Adapter 与服务端 RPC
  src/client/       Studio、Opening 工作台与 Runtime 前端视图
  src/storage/      按局与卡片级存储 Repository
  src/contracts/    Host RPC 契约
  tests/            Node 核心与前端回归测试
  client.js         由构建脚本生成的浏览器客户端入口
schemas/            25 个生产 JSON Schema（机器协议单一来源）
docs/
  architecture/     当前架构与边界
  contracts/        生命周期、目标能力、开场预设等协议说明
  decisions/        已确认的产品与技术决策
  acceptance/       当前 9D–9G 验收证据与通用 UI 门禁
  guides/           插件生命周期与 Adapter 作者指南
  issues/           上游 Issue 流程；已关闭记录在 archive/issues/
  archive/          历史路线、阶段架构/验收、迁移、研究、交接与旧 Issue
  assets/           README 图示
fixtures/           test-only Profile、合成卡与假宿主，不进入生产包
tests/contracts/    Python 契约测试
scripts/            校验、质量矩阵与候选包构建脚本
```

### 文档导航

- **文档总索引与历史归档**：[`docs/README.md`](./docs/README.md)、[`docs/archive/README.md`](./docs/archive/README.md)
- **状态与路线**：[`STATUS.md`](./STATUS.md)、[`CHANGELOG.md`](./CHANGELOG.md)、[`docs/roadmap-9x.md`](./docs/roadmap-9x.md)
- **产品与职责边界**：[`docs/architecture/product-boundaries.md`](./docs/architecture/product-boundaries.md)、[`docs/decisions/0013-confirmed-9d-9f-scope.md`](./docs/decisions/0013-confirmed-9d-9f-scope.md)
- **版本、Studio 与 Runtime 决策**：[`docs/decisions/0014-runtime-book-workspace.md`](./docs/decisions/0014-runtime-book-workspace.md)、[`docs/decisions/0016-studio-workspace.md`](./docs/decisions/0016-studio-workspace.md)、[`docs/decisions/0017-config-import-export-and-issue-process.md`](./docs/decisions/0017-config-import-export-and-issue-process.md)
- **协议与实现**：[`schemas/README.md`](./schemas/README.md)、[`docs/contracts/program-lifecycle-v1.md`](./docs/contracts/program-lifecycle-v1.md)、[`packages/flyleaf-workbench/README.md`](./packages/flyleaf-workbench/README.md)
- **验收记录**：[`docs/acceptance/README.md`](./docs/acceptance/README.md)、[`9d 真实卡首尾闭环`](./docs/acceptance/9d-real-card-host-handoff.md)、[`9d 多视角与当前状态`](./docs/acceptance/9d-multiview-current-anchor.md)、[`9e 生命周期`](./docs/acceptance/9e-release-lifecycle.md)、[`9f Studio`](./docs/acceptance/9f-studio-workspace.md)、[`9f Runtime 工作台`](./docs/acceptance/9f-runtime-book-workspace.md)、[`9g 内部公测底座`](./docs/acceptance/9g-internal-beta-readiness.md)
- **运行与适配器指南**：[`docs/guides/plugin-lifecycle.md`](./docs/guides/plugin-lifecycle.md)、[`docs/guides/adapter-authoring-v1.md`](./docs/guides/adapter-authoring-v1.md)
- **上游 Issue 流程**：[`docs/issues/README.md`](./docs/issues/README.md)；任何发往宿主或其他上游的 Issue 都需先经项目所有者审阅并明确同意。
