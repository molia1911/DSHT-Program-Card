# 扉页 / Flyleaf

**运行在 DSH-Tavern 内的卡片开局与运行工作台。**

> 当前版本：`0.1.0`（`technical-preview` / `invited-internal-beta`）。尚未正式发行，License 未定；本项目不提供可直接公开分发的安装包。

## 产品定位

扉页 / Flyleaf 是安装在 [DSH-Tavern](https://github.com/flizzywine/dsh-tavern) 中的配套插件，不是通用游戏引擎，也不是第二套人物卡或世界书编辑器。

它读取宿主持有的真实人物卡、世界书和开场内容，把可确认的开局事实整理成卡片级 **Program Model**，经确定性校验构建不可变 **Release**；玩家新开一局时，再为这一局装配起始包、开场白并冻结 **Session**。进入游玩后，插件消费冻结 Session，向自有 `scene-core` 参考 Runtime 或显式目标 Adapter 交接，并保存有界的回合、状态与恢复数据。

它主要解决三个问题：

- **开场事实有来源**：玩家、身份、地点、时间、在场人物与关系来自卡内证据和可复核候选，不靠固定模板拼接；
- **版本与对局不互相污染**：同一张卡可以保留多个 Release，旧 Session 永久锁定创建时的 Release 与冻结快照；
- **目标能力不冒充成功**：没有显式 Adapter、能力不足或服务端读回失败时保持 `unavailable`，不伪造 Receipt，也不把 `scene-core` 当作第三方兼容证据。

![扉页 / Flyleaf 职责边界与运行链路](./docs/assets/flyleaf-architecture.svg)

## 核心能力

### 卡片分析与开场索引

- 通过宿主只读访问当前卡、卡片 revision 与受限世界书；真实卡目录保持只读，不把卡片、世界书或开场正文复制进仓库；
- 建立最多 256 个开场的本地目录，区分正式叙事、中途场景、封面/展示、问询、工坊和未知内容，并记录影响等级、世界书依赖与新局资格；
- 识别 `<initvar>`、`<stat_data>`、`<opening_state>` 等状态种子，仅用于源内容分析和种子展示，不自动转换成程序式 Runtime；
- 使用纯 JavaScript 的本地候选召回（引号感知切句、Aho-Corasick 词典、字段 BM25 与受限 top-K），默认不调用模型、embedding 或网络推理；
- 为玩家称呼与身份、地点、时间、情境、在场人物、关系和程序变量输出 `ready / ambiguous / missing / unsupported` 四态候选，并保留原文证据、版本与摘要；
- 可选 AI 残差只处理本地规则无法确认的字段，由玩家手动发起，限定输入输出预算并保留审核与 provenance；候选不会自动写入草稿。

### Studio 工作区

Studio 是宿主 `openOverlay` 打开的独立全屏浅色工作区，不是游玩页，也不复制宿主人物卡编辑区。它采用五步流程：

1. **卡片与来源**：查看当前卡、revision、来源摘要与已知限制，导入或导出配置；
2. **程序模型**：编辑卡片级默认模板、允许行动、最小规则、限制与确认项；
3. **模块与字段**：只读查看显式 Adapter 声明的字段 Schema、类型约束、模块与读回字段；没有目标能力时保持 `unavailable`；
4. **外观与试读**：编辑受控主题、背景和立绘槽位；试读不创建 Session、不写 Runtime sidecar、不调用模型、不生成 Receipt；
5. **构建与发布**：显式 Build、Publish、Release 详情、Binding 选择、回滚、归档与撤回。

配置导入/导出只交换扉页自有的卡片级 Program Model 草稿：预览不落库，明确保存后才生成新草稿，不创建宿主对局，也不覆盖旧 Release、Binding 或既有 Session。

### Opening 与冻结 Session

Opening 按“来源 → 本局装配 → 审核冻结”组织，保证一局只有一个开场事实源：

- 选定作者开场后，后续装配共享同一个 `openingId + contentDigest`，不在多个页面重复选择；
- 起始包保存本局的玩家、场景、人物、关系，以及显式 Adapter 声明的目标模块初始值；
- 开场白支持原开场、改写和完全自定义，并保留来源差异与冲突提示；
- 冻结时把精确 Release、起始包、最终开场白、来源与快照摘要写入 Session；
- `{{user}}`、`{{char}}`、`<user>`、`<char>` 等已知身份宏按当前玩家称呼和角色名投影到展示，原始卡与 revision 保持不变。

游玩状态界面与开局设定界面属于不同层级，不会并行显示；已冻结快照不会被后续规则或新 Release 原地改写。

### 不可变版本与单局隔离

- **Program Model → Build → Release**：Build 是可丢弃的校验产物；Release 不可变，绑定模型、来源、模块、Runtime 契约与摘要；
- **Binding**：Publish 不自动修改 Binding；切换或回滚必须显式执行，只影响之后的新局；
- **Session**：每个 Session 锁定创建时的精确 `releaseId + releaseDigest`、冻结开场与运行状态，新 Release 不升级旧局；
- **引用保护**：被 Session 引用的 Release 不允许静默删除；当前支持 Archive 与 Revoke，Archived 版本的旧局可继续读取，Revoked 版本失败关闭；
- **同卡多局隔离**：同一张卡的两个 Session 不共享开场、快照、回合、变量或 sidecar，宿主 fork 不继承源局的扉页运行状态；
- **生命周期跟随**：单局数据保存在宿主 Game Data 生命周期中，不建立插件级全局对局索引。

### Runtime 与受控前端

自有 `scene-core` 是最小参考 Runtime，用于验证冻结 Session、宿主模型推进、有界回合、状态恢复和前端投影的闭环，不承担完整游戏引擎职责。

Runtime 采用“书脊 + 手稿正文 + 局内工作台”的一体化界面，并提供书页/舞台双模式：

- 书脊显示真实回合与工作台入口，中间是手稿式正文和固定行动输入区；
- 右侧工作台默认收起，包含“世界 / 人物 / 状态 / 脉络 / 终端”五个页签，桌面可拖拽或键盘调宽，窄屏使用抽屉；
- 装饰文案只属于展示层，不进入 Session、冻结快照、Runtime state、Digest、回合历史或模型 Prompt；
- 地点、时间、人物、状态与终端内容只来自服务端校验后的投影；
- 受控展示只接受白名单主题、背景和最多 8 个宿主资产立绘槽位，不接受任意 HTML、CSS、JavaScript 或 URL；
- 终端是只读通讯投影，不提供输入框、发送入口或插件内消息库。

### 显式 Adapter 与失败关闭

通用 Runtime 与第三方自定义界面保持分离。第三方程序式卡由各自的 Adapter 或 GameMode 承接，扉页只负责能力声明、交接与读回协议。

| 状态 | 含义 |
|---|---|
| 自有 `scene-core` 参考 Consumer | 验证冻结、推进、恢复和同卡隔离的最小场景闭环，不代表宿主或第三方兼容 |
| 显式宿主 GameMode / Adapter | 目标声明 `Target Capability` 与 `gameModeHandoff`，由服务端完成初始化并读回证明 |
| `unavailable` | 缺少目标、未声明 handoff、能力不足、Adapter 缺失或读回不一致；失败关闭，不生成 Receipt |

## 主链路与核心对象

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
| Runtime sidecar | 单局 `gameId` | 保存有界回合、运行状态与恢复信息；不汇总到全局索引 |

## 技术设计

### 职责边界

| 责任域 | 持有与负责 | 不负责 |
|---|---|---|
| DSH-Tavern 宿主 | 人物卡、世界书、卡片 revision、`gameId`、原生对局、对话分支、完整存档导入/导出、宿主资产、原生 GameMode 与模型能力 | 理解某张卡的开局语义、维护扉页版本模型 |
| 扉页 / Flyleaf 插件 | 卡片关联、分析与开场目录、Program Model、Build、Release、Binding、Opening Session、配置交换、Runtime sidecar、Studio/Runtime 前端 | 复制卡库/世界书/完整开场、执行通用规则引擎、新建宿主对局 |
| 显式目标 Adapter / GameMode | 声明目标变量 Schema 与模块、执行目标规则或自定义界面、管理自身状态、提供服务端读回证明 | 冒充通用 Runtime 或绕过宿主 handoff 契约 |

### 两个独立前端

| 界面 | 视觉与用途 | 数据边界 |
|---|---|---|
| Studio | 浅色、全屏、五步制作与发布工作区 | 只操作已保存草稿与显式 Release；试读不创建 Session、不写 sidecar、不调用模型 |
| Runtime | 书脊、手稿正文与收起式工作台，强调沉浸与状态查看 | 只渲染服务端投影出的冻结快照、回合、状态与受控展示；装饰文案不进入游玩上下文 |

### 数据与安全原则

- 默认解析链路是确定性的：规则版本、召回版本与来源摘要进入结果，同一输入重复分析保持稳定；
- 每个字段候选保留来源证据与 SHA-256 摘要；Schema、证据 grounding 与字段质量门禁失败时阻断，不用看似合理的文本补空；
- 结构与叙事分离：控制块、状态块、HTML 封面、问询/工坊与正式叙事不会混成伪事实；
- 外部卡片和世界书视为不可信输入；宿主 RPC 校验当前 `gameId` 作用域、revision、摘要和容量；
- 目标能力必须来自显式注册表；快照过期、字段被篡改、模块不匹配或读回失败都会失败关闭；
- 浏览器不能自行声明 Release 已发布、Session 已冻结或 Runtime 已成功。

## 边界与当前限制

### 设计上不提供

- **不是通用游戏引擎**：不内置战斗、经济、事件、时间线或长期规则结算；这些逻辑属于目标 GameMode 或显式 Adapter；
- **不执行任意卡片前端**：不接受卡片 HTML、CSS、JavaScript、内联样式或任意 URL；
- **不建立第二套内容库**：不复制人物卡、世界书、完整开场正文或对话历史；
- **不替代宿主对局与存档**：新建对局、对话分支、完整存档导入/导出归 DSH-Tavern；扉页只提供卡片级配置导入/导出；
- **不自动识别并转成沙盘**：普通卡、MVU、`<initvar>` 与 `<stat_data>` 只作为源内容分析，只有玩家显式选择且目标引擎能力满足时才装配模块。

### 当前限制

- 尚无正式发行版、公开 Catalog、签名或稳定发布流程；License 状态未定；
- 真实第三方 Adapter 尚未接入，未验证的目标路径保持 `unavailable`；
- 本地解析仍可能在地点多义、关系缺失、多视角主角、时钟冲突和世界书宏等场景需要人工复核；
- Release 物理删除尚未开放，目前只提供 Archive/Revoke 与引用保护；
- 受控终端没有内置真实数据源，没有服务端投影时保持 `undeclared`；
- Studio 配置交换仅覆盖卡片级 Program Model 草稿，不包含宿主存档、Opening 草稿或 Runtime 状态。

详细状态、验收证据与待办请查看 [`STATUS.md`](./STATUS.md) 和 [`docs/README.md`](./docs/README.md)。

## 开发与验证

环境要求：Node.js 24+；Python 3.13（契约测试）。无需安装额外 npm 依赖。

```bash
# 完整检查：规则、Schema、fixture、生产边界、Node、fixture 与 Python 契约测试
npm run check

# 仅运行核心测试
npm run test:core

# 仅运行 Python 契约测试
npm run test:python

# 在仓库外生成内部候选包；必须显式指定精确语义化版本
npm run build:candidate -- \
  --output=/tmp/flyleaf-workbench-candidate \
  --version=0.1.0
```

候选构建、运行与回滚流程见 [`docs/guides/plugin-lifecycle.md`](./docs/guides/plugin-lifecycle.md)。

### 仓库结构

```text
packages/flyleaf-workbench/
  src/services/     解析、Studio、生命周期、Runtime、Adapter 与服务端 RPC
  src/client/       Studio、Opening 与 Runtime 前端视图
  src/storage/      单局与卡片级存储 Repository
  src/contracts/    Host RPC 契约
  tests/            Node 核心与前端回归测试
  client.js         由构建脚本生成的浏览器客户端入口
schemas/            生产 JSON Schema 与协议契约
docs/               当前架构、契约、决策、指南、验收与历史归档
fixtures/           test-only Profile、合成卡与假宿主
tests/contracts/    Python 契约测试
scripts/            校验、质量矩阵与候选包构建脚本
```

## 文档导航

- **产品与架构**：[产品职责边界](./docs/architecture/product-boundaries.md)、[架构目录](./docs/architecture/README.md)
- **协议与实现**：[Schema 说明](./schemas/README.md)、[生命周期契约](./docs/contracts/program-lifecycle-v1.md)、[插件包说明](./packages/flyleaf-workbench/README.md)
- **指南**：[插件生命周期](./docs/guides/plugin-lifecycle.md)、[Adapter 作者指南](./docs/guides/adapter-authoring-v1.md)
- **状态与记录**：[当前状态](./STATUS.md)、[变更记录](./CHANGELOG.md)、[9X 路线图](./docs/roadmap-9x.md)、[验收矩阵](./docs/acceptance/README.md)
- **完整文档索引**：[docs/README.md](./docs/README.md)
