# 9X：统一生命周期、Studio 上游与 Runtime 下游

- 状态：9A、9A.1、9B、9C、9D 已完成技术预览验收；9E 核心不变量与扉页配置导入/导出已完成，仅 Release 物理删除后置；9F 已完成 Runtime 书脊工作台、受控终端通讯投影契约、受控展示槽位、目标能力/模块契约和完整独立 Studio 工作区，真实第三方 Adapter 仍待后续；9G 极小范围内部公测发版底座已完成（`rc.65`）；保持 `technical-preview`
- 当前版本：`0.1.0`
- 说明：文中的隔离宿主、端口和 `rc.*` 候选均为当时验收记录；当前仓库不保留本地隔离宿主。
- 当前源码身份：产品 **扉页 / Flyleaf**，package identity `flyleaf-workbench`；历史隔离环境中的旧身份候选与数据不自动迁移，详见 [`0018-flyleaf-identity.md`](./decisions/0018-flyleaf-identity.md)
- 更新日期：2026-12-16
- 前置基线：8A–8G 已完成；Page 1–6、起始包、开场预设、审核冻结和生命周期清理已通过隔离环境技术验收
- 现有产品状态：`technical-preview`，不是 production，不宣称已经具备持续游玩能力
- 规划性质：新增 Studio、最小 Runtime 和版本生命周期，不替换现有 Opening 实现

## 1. 结论

9X 不再把早期“产品一”和“产品二”作为两个独立产品。

它们调整为同一个 `扉页 / Flyleaf` 的不同生命周期阶段：

```text
宿主卡
  → Studio：分析并生成程序模型，编译可运行版本
  → Opening：为某一局配置起始包、开场白并冻结
  → Runtime：使用冻结结果实际游玩
  → Lifecycle：管理版本、兼容、升级、回滚、归档和删除
```

其中：

- 早期“产品一”的设想进入 `Studio` 上游；
- 当前已经基本可用的 Page 1–5 保留为 `Opening` 中游；
- 缺失的实际游玩体验由新增的最小 `Runtime` 下游承接；
- 版本、兼容和旧局保留由 `Lifecycle` 横向承接；
- “关联”继续保留，是玩家控制是否启用本产品的卡片级总开关。

9X 的核心不是重写 Opening，而是补齐 Opening 之前和之后的生命周期，并防止新增能力破坏现有数据。

## 2. 统一术语

| 术语 | 含义 |
|---|---|
| 扉页 / Flyleaf | 整个产品，不再拆分“产品一/产品二” |
| Studio | 上游工作区，负责卡分析、程序建模、编译、测试和发布 Release |
| Opening | 中游开局工作区，对应现有 Page 1–5 |
| Runtime | 下游游玩运行时，消费冻结后的 Release 与 Session |
| Lifecycle | 贯穿全流程的版本、兼容、迁移、回滚和清理机制 |
| 关联 | 玩家是否允许本产品为某张宿主卡提供入口和数据能力 |
| Program Model | 某张卡如何程序化运行的版本化设计模型 |
| Build | 从 Program Model 编译出的临时验证产物，可丢弃、可重建 |
| Release | 不可变的可运行版本，可被多局复用 |
| Binding | 宿主卡当前选择哪个 Release，以及兼容状态 |
| Session | 某一局游玩，锁定 Release、起始包、开场快照和运行状态 |

“产品一/产品二”只作为历史讨论用词，不再出现在新架构、页面文案或新契约名称中。

## 3. 目标生命周期

```text
导入或选择宿主卡
  → 玩家关联卡，启用扉页 / Flyleaf
  → Studio 读取卡与世界书引用，生成 Program Model 草稿
  → 校验、模拟并 Build
  → 发布不可变 Release
  → 卡片 Binding 到某个 Release
  → 玩家新开一局
  → Opening 配置本局起始包和开场白
  → Page 5 冻结为本局 Session
  → Runtime 开始并持续推进该 Session
  → 新版本发布新 Release，旧 Session 保持锁定
  → 归档或彻底删除，并跟随宿主生命周期清理
```

同一条生命周期中必须区分：

```text
Release = 程序版本
起始包 = 这一局的初始条件
开场白 = 这一局起始条件的叙事投影
Session = 锁定上述内容并保存运行状态的存档
```

同一张卡可以拥有多个 Release；同一个 Release 可以开启多个不同起始包的 Session；不同 Session 不得互相继承或覆盖数据。

## 4. 核心对象

### 4.1 Program Model

`Program Model` 是项目侧维护的设计事实，不是第二套人物卡库或世界书库。

最小内容：

- 对宿主 `cardId`、卡片 revision 和世界书来源的引用；
- 引擎 Profile、模型版本和支持范围；
- 玩家主体、场景、地点、时间和初始人物；
- 状态变量、模块、允许动作和最小推进规则；
- 已知限制、必需的人工确认项和兼容性信息；
- 来源 Digest、模型 revision 和校验结果。

允许保存从源内容提取出的结构化事实，但不得复制完整人物卡、完整世界书或完整开场正文作为第二套内容库。

### 4.2 Build 与 Release

- `Build` 是 Program Model 的编译和验证结果，是可丢弃产物。
- `Release` 是从通过验证的 Build 固化的不可变版本。
- 已发布 Release 不原地修改；任何变化都生成新 Release。
- Release 必须记录源卡 Digest、模型版本、Runtime 版本、模块集合、校验结果和发布摘要。
- Release 的物理打包、导出或 `.dshcard` 兼容格式在后续阶段单独决定，9X 首轮不预设必须修改原卡。

### 4.3 Binding

`Binding` 表示某张宿主卡当前选择使用哪个 Release：

- 一个宿主卡可以保留多个历史 Release；
- 新 Session 默认使用当前选中的 Release；
- 旧 Session 不因 Binding 改变而自动升级；
- 多 Release 选择由玩家控制，不自动套用“最新版”；
- 源卡 revision 或关键来源变化时，Binding 标记为需要复查。

### 4.4 Session

`Session` 是生命周期中最重要的隔离单位：

- 绑定一个精确 Release；
- 保存本局起始包和开场白快照；
- 保存运行状态、历史、revision 和 provenance；
- 与宿主 `gameId` 或等价对局标识保持一一对应；
- 删除、归档和恢复跟随宿主对局生命周期；
- 旧 Session 必须能在对应 Release 仍可读取时继续加载。

现有 Page 5 冻结结果作为 Session 的开局快照继续有效。9X 只增加 Release 引用和兼容字段，不把旧 `frozenOpening` 原地改写。

## 5. 数据权威

| 数据 | 权威归属 |
|---|---|
| 人物卡、世界书、卡片 revision、原生对局 | DSH-Tavern 宿主 |
| 关联状态、Program Model、Build、Release、Binding | 扉页 / Flyleaf |
| Program Model 中的结构化提取事实 | 扉页 / Flyleaf，但必须保留宿主来源引用 |
| 当前局起始包、开场快照和审核状态 | 扉页 / Flyleaf 的单局 Session |
| Runtime 状态、历史和对局进度 | 对应 Session |
| 第三方程序式卡的引擎状态 | 第三方 GameMode 或适配器 |
| Receipt 或运行交接证明 | 目标 Runtime 的服务端读回结果 |

浏览器只能持有派生投影和短期 UI 状态，不能自行声明 Release 已发布、Session 已冻结或 Runtime 已成功启动。

## 6. 关联与入口

“关联”继续保留，并作为卡片级总开关；不自动关联导入卡。

建议状态：

| 状态 | 行为 |
|---|---|
| 未关联 | 完全使用宿主原生流程，不显示本产品入口 |
| 已关联、无 Release | 保留现有 Opening 能力；Page 6 无目标时继续失败关闭 |
| 已关联、有 Release | 可选择 Release，进入 Opening，完成后交给对应 Runtime |
| 取消关联 | 回到宿主原生入口；默认保留历史 Session 和冻结数据 |

关联只管理“是否启用”，不承载卡片、世界书、人物目录或 Release 内容。

## 7. 卡片类型与准入

Studio 必须先判断卡片的实际能力，不能把所有卡强行转成同一种程序式卡：

- 普通叙事卡：可以继续使用现有 Opening 的场景配置；
- MVU 或 LLM 文字记录变量卡：作为源内容分析，不自动等同于程序式 Runtime；
- 可程序化卡：由 Studio 生成最小 Program Model 和 Release；
- 第三方程序式卡：继续使用显式目标适配器和读回证明；
- 无法验证的卡：明确显示限制，不伪造能力。

普通卡、MVU 卡和程序式卡不得因为文件扩展名相同而共用同一运行假设。

## 8. 非破坏性兼容原则

9X 对现有 Opening 采用增量扩展，不进行推倒式重构。

必须遵守：

- Page 1–5 的现有入口、字段、草稿和冻结流程继续可用；
- 现有 Repository、Draft、Snapshot 和 Receipt 只增字段，不原地改名或重写；
- 没有 Release 的卡保持当前行为，不强制迁移；
- 旧 Session 缺少 Release 字段时按既有兼容路径读取；
- 新增能力通过显式入口或能力门控启用，可关闭并回退；
- 不自动关联卡、不自动发布 Release、不自动把旧局升级到新 Release；
- 卡片 revision 变化只把相关模型或 Binding 标记为 stale，不静默改写已运行 Session；
- 所有新增状态必须可导出、可恢复、可清理，并有回滚路径；
- 完整回归必须覆盖 4X–8X 的旧草稿、旧冻结和旧对局读取。

9X 的发布判断不是“新页面已经出现”，而是“旧数据没有变化，新数据能够闭环”。

### 8.1 旧规划与新规划的冲突处理

早期决策记录和路线图是当时的兼容基线、实现证据和风险记录，不是不能修改的绝对准绳。

发生冲突时采用以下顺序：

1. 最新批准的产品方向优先；
2. 现有用户数据、旧 Session、旧 Draft 和冻结结果的可用性优先受保护；
3. 不通过静默改名、原地重写或强制迁移实现新方向；
4. 旧接口可以停止新增使用，但在替代方案和回退路径完成前不得直接删除；
5. 新行为使用新版本对象、增量字段、能力门控或显式迁移；
6. 被修订的旧决策保留原文，在新决策中写明“修订/替代了哪一条”，不篡改历史；
7. 数据兼容与界面兼容分开处理：旧数据必须继续可读，旧页面结构可以按新信息架构演进。

因此，`0004`、`0005`、`0007`、`0009` 等旧决策继续作为数据兼容和既有实现的依据；若其页面流程或产品边界与 9X 最新方向冲突，由新决策明确修订，不把旧文档当作阻止产品演进的硬约束。

### 8.2 8X 遗留问题对照

9X 不能把“首尾链路已经打通”等同于“8X 的全部问题已经解决”。以下事项必须持续跟踪：

| 8X 遗留问题 | 9X 对应处理 | 当前判断 |
|---|---|---|
| 冻结之后没有持续游玩出口 | 9C 自有薄 Runtime、9D 真实卡纵向切片 | 自有参考 Consumer 与显式宿主 handoff 通路均已闭合；不扩展为通用引擎 |
| Page 6 第三方 GameMode 初始化与读回阻塞 | 宿主 `a540d11` 提供窄 handoff v1；9D 使用显式 test-only 目标验收 | 已证明宿主中介初始化/读回；通用 Adapter/作者文档已交付，真实第三方卡仍未验收 |
| 作者开场在 Page 2 和 Page 4 重复选择 | 8.2 统一开场事实源，9A.1 实施 Opening 信息架构 v2 | 必须收口，否则 Page 3 起始包与最终正文可能来自不同开场 |
| 人物、地点、关系和在场人物的解析准确度 | 9D 增加真实卡质量回归门禁与纯 JS 召回/高精度规则 | 解析 v4 主卡库 17/17、隔离 4E 16/16 可分析，102/102 与 96/96 字段 grounding 通过；历史 v3 10 卡真值子集自动准确 40.0%，本轮无可用真值文件，仍需玩家审核，不能宣称高准确率 |
| 同一张卡不同对局的隔离 | 9D 双 Session 回归，9E Release 锁定 | 自有 Runtime 与宿主 GameMode 自动化隔离、同卡实机多 Session 均已验证；冻结时锁定 Release，回滚只影响新局 |
| 版本升级、回滚和旧对局兼容 | 9E | Binding 显式选择/回滚、Archive/Revoke、UsageLedger、fork 隔离、升级恢复和扉页配置导入/导出已验收；物理删除后置 |
| 最终视觉、交互和游玩体验 | 9D 最小可玩验证，9F Runtime 书脊工作台与完整独立 Studio | Runtime 书脊、受控终端通讯投影契约、受控展示槽位和浅色完整 Studio 工作区已落地；真实第三方 Adapter 仍待后续 |
| 正式发布、Catalog、License、签名和发布渠道 | 9G | 极小范围内部公测底座与候选元数据已交付；正式公开分发、License 和 `.dshcard` 仍待决定 |
| 第三方目标能力声明和适配器注册 | 宿主显式 handoff 契约、9G 第三方兼容 | 测试目标已完成首尾验收，通用 Adapter 契约与作者文档已交付；真实第三方卡未接入 |

这张表必须随实现更新：每一项都要从“规划覆盖”变为“已验证”“仍阻塞”或“明确不做”，不能只靠阶段编号推定已经解决。

### 8.3 Opening 信息架构 v2

当前六个 Page 在视觉上像六个平级步骤，但实际依赖不是这样：

```text
Page 2：选择作者开场
Page 3：基于开场生成起始包
Page 4：再次展示并允许选择开场
Page 5：审核
```

这会让 Page 3 像是夹在两个开场页面之间，也会造成“Page 2 的开场决定 Page 3，Page 4 的开场决定最终正文”的双事实源风险。

新的信息架构采用：

> 链式主干 + 本局装配复合节点 + 节点内部平行视图

```text
A. 来源
  A1 关联卡与选择开局方式
  A2 扫描卡片、世界书和作者开场目录
  A3 选择本局使用的作者开场

B. 本局装配
  B1 起始包
  B2 开场白
  B3 来源、差异与冲突

C. 审核与开始
  C1 审核与冻结
  C2 Runtime 或目标引擎交接
```

这里的“平行”是界面视图平行，不是平行事实源：

- `B1`、`B2`、`B3` 共享同一个 Session Draft；
- 三个视图共享同一个 `presetId + contentDigest`；
- 不建立三套独立状态，也不在 Page 4 重新选择开场；
- 更换作者开场属于来源分叉，必须回到 A3，再重新核对整个 B 节点。

建议的交互结构：

- 首次进入保持线性引导，先完成来源选择，再进入本局装配；
- 进入工作台时只做卡片、世界书和开场目录的轻量扫描；
- 玩家选中开场后，才针对该开场做深度本局解析；
- Page 3 负责确认这一局是什么状态；
- Page 4 只负责这一局如何开口，提供原开场、改写和自定义；
- Page 4 如需更换作者开场，返回 Page 2 重新选择并核对差异；
- 玩家返回已完成的 Session 时，可把 B 节点显示为可跳转的工作台，但来源变更仍触发依赖检查；
- Page 5 冻结 `开场来源 + 起始包 + 最终正文` 的同一组 Digest。

这一结构不要求立即重做全部视觉，只要求先收口信息层级和事实来源。详细视觉仍放在 9F 由玩家评审。

## 9. 阶段规划

### 9A：生命周期与核心契约

#### 目标

先把对象、版本和兼容规则定清楚，不改运行代码。

#### 工作项

- 形成统一生命周期决策记录，替代“产品一/产品二”二分法；
- 定义 Program Model、Build、Release、Binding、Session 的职责和关系；
- 定义源卡 revision、来源 Digest、模型 revision、Release 和 Session 的失效规则；
- 定义关联、无 Release、有 Release、取消关联和删卡时的状态迁移；
- 定义旧 Session、旧 Draft 和旧 Snapshot 的读取兼容策略；
- 固化 8.3 的 Opening 信息架构 v2：来源、本局装配、审核与开始三段式，以及单一开场事实源；
- 定义 9X 完成前继续维持 `technical-preview` 的发布边界。

#### 门禁

- 任何对象都能明确回答“谁拥有、何时变化、旧局是否受影响”；
- 不引入第二套人物卡、世界书或完整开场内容库；
- 不把 Release 与 Session 混为同一对象；
- Page 3 和 Page 4 不得各自拥有独立的开场事实源；
- 不要求修改现有 Page 1–5 才能完成 9A。

#### 当前产出

- [`0010-unified-lifecycle-and-authority.md`](./decisions/0010-unified-lifecycle-and-authority.md)
- [`0011-opening-information-architecture-v2.md`](./decisions/0011-opening-information-architecture-v2.md)
- [`0012-release-storage-and-reference-safety.md`](./decisions/0012-release-storage-and-reference-safety.md)
- [`program-lifecycle-v1.md`](./contracts/program-lifecycle-v1.md)

以上决策已由项目所有者确认。对应的八份 Program Lifecycle v1 机器 Schema（含 ReleaseTombstone）和 33 项 Python 契约测试已落盘并通过。9A 契约闭合；运行代码接入从 9A.1 开始。

### 9A.1：Opening 信息架构 v2 收口

#### 目标

在不破坏现有草稿和冻结数据的前提下，把六个平级 Page 收口为三个工作阶段，并落实单一开场事实源。

#### 工作项

- Page 2 只承担资料范围、开场目录和作者开场选择；
- 进入工作台时只做轻量上下文扫描，不生成权威起始包；
- 选中开场后才针对该开场执行本局深度解析；
- 把起始包、开场白和冲突检查归入同一个“本局装配”节点；
- Page 4 不再展示全部开场选择器，只处理当前绑定开场的原开场、改写和自定义；
- Page 4 提供“返回 Page 2 更换作者开场”，切换后重新核对起始包；
- Page 3 与 Page 4 共享 Session Draft、开场 ID、Digest 和来源证据；
- 保留旧草稿、旧冻结和旧对局的读取兼容。

#### 门禁

- 全链路只能存在一个作者开场选择入口；
- Page 2、Page 3、Page 4 使用的 `presetId + contentDigest` 必须一致；
- Page 4 改写或自定义不能静默修改 Page 3 的起始包事实；
- 更换开场必须能报告保留、重算、冲突和需要复查的字段；
- 8X 既有测试、旧数据读取和冻结流程不得回归；
- 页面收敛先保证语义和状态正确，不把完整视觉重做混入 9A.1。

#### 当前产出

- Page 2 已是唯一作者开场选择入口；
- Page 4 只读取 `boundOpening`，不再返回或展示全部开场；
- card/rewrite 必须引用同一 `presetId + contentDigest`；
- `resumeOpeningPresetRef` 随恢复携带完整 Digest；
- 跨源新草稿在服务端和审核阶段失败关闭；
- 顶部阶段条已按“来源 / 装配 / 审核”分组并显示 A1/B1/C1；
- `rc.44` 已在隔离 DSH `3382` 完成桌面和 390px 检查，无页面级横向溢出；
- 顶部阶段条改为两行布局，Page 4 绑定卡片不再重复正文；
- 开场或资料变化会同步未人工修改的来源字段，并保留人工值；
- 相对日期和时段组合、角色短语候选、群像未定义关系入口已加入；
- 实现记录见 [`9a1-opening-source-unification.md`](./archive/architecture/9a1-opening-source-unification.md)。

9A.1 的语义闭环和 `rc.46` 基础视觉修复已通过；完整视觉密度和移动端体验延期到 9F。A2–A3 的轻量 `scanOpening`、换源差异预览和 B3 共享视图属于后续优化，不阻塞 9B。

### 9B：最小 Studio 上游（已完成）

#### 目标

完成“宿主卡 → 最小场景 Program Model → Build → Release”的首个闭环。

#### 工作项

- 提供卡片级 Studio 入口，可从插件管理或卡片上下文进入；
- 读取宿主卡和受限世界书引用，判断可程序化范围；
- 生成最小场景模型：玩家主体、地点、时间、初始人物和基础状态；
- 允许玩家审核和修改关键模型事实；
- 运行确定性校验和最小模拟；
- 将通过的模型 Build 成不可变 Release；
- 展示源引用、模型 Digest、校验结果和不支持项。

#### 门禁

- 不修改宿主原卡和世界书；
- 不复制完整卡片或世界书正文；
- 未通过校验的模型不能发布 Release；
- 普通叙事卡不能被伪装成完整程序式卡；
- 至少一张真实卡能生成可被 Opening 引用的 Release。

#### 实现结果

- 卡片级 Studio 入口位于右侧“通用开局”面板；
- 新增卡片级 `Program Model / Build / Release / Binding` 服务和插件数据存储；
- 复用 A2–A3 卡片分析，优先选择正式叙事开场；
- 玩家可修改玩家称呼、身份、地点、时间、情境、在场人物和初始关系；
- Build 包含确定性校验、最小 `observe` 模拟和 `scene-only` 警告；
- 真实卡《妓院窑姐儿v1.3》完成 `Program Model → Build → Release 0.1.0 → Binding active`；
- 插件数据约 14 KiB，不复制 1 MiB 原卡正文；
- 详见 [`9b-minimal-studio.md`](./archive/acceptance/9b-minimal-studio.md) 和 [`9b-minimal-studio.md`](./archive/architecture/9b-minimal-studio.md)。

### 9C：最小 Runtime 下游（已完成）

#### 目标

为自有 Release 提供一个可验证的最小场景游玩运行时，打通冻结后的实际游玩。

#### 工作项

- 从 Session 读取精确 Release、起始包和开场快照；
- 显示当前玩家、地点、时间、人物和最小状态；
- 接收玩家行动，调用宿主现有模型能力生成叙事；
- 只允许由受支持规则修改确定性状态；
- 保存回合、revision 和对局状态；
- 支持刷新、进程重启和继续游玩；
- 提供明确的失败关闭和错误诊断。

#### 门禁

- Runtime 必须消费已冻结 Session，不重新解释 Draft；
- 不修改已冻结起始包；
- 不能写入目标 Schema 不支持的状态；
- 不支持保存恢复时不能宣称可持续游玩；
- 首轮只做场景 Runtime，不做完整沙盘、经济、地图或长线事件系统。

#### 边界说明

当前公开宿主 API 不能跨插件枚举、调用和读回任意 GameMode，因此 9C 推荐由本产品提供“薄 Runtime”作为自有 Release 的默认目标，而不是尝试伪造第三方引擎启动。

第三方程序式卡仍使用显式 Adapter 和读回证明；无适配器时继续 `unavailable`。如果项目所有者不批准自有 Runtime，9C 只能保留适配器契约，真实下游体验仍然阻塞。

#### 实现结果

- 新增 `scene-runtime.mjs`，消费 active Release 与 C1 冻结开场，建立 Program Session 和场景 sidecar；
- 新增 `sceneRuntime.read` / `sceneRuntime.advance` 窄 Host RPC 和 D1 最小游玩页；
- Session 锁定精确 Release；刷新和宿主重启后继续同一 Session；
- 真实卡《猎笼计划 0.9》完成 `Release 0.1.0 → C1 冻结 → C2 读回 → D1 初始化`；
- 本地 Gemma 完成真实一回合，`scene.turn` 从 `0` 推进到 `1`，回合历史和 Runtime Digest 同步保存；
- 取消关联回到宿主原生流程，重新关联后恢复同一 Release、冻结开场和回合；删除对局跟随宿主生命周期清理；
- 390px 下 D1 无页面级横向溢出；
- `rc.52` 已通过隔离宿主安装、重启和生命周期复验；
- 详见 [`9c-scene-runtime.md`](./archive/acceptance/9c-scene-runtime.md) 和 [`9c-scene-runtime.md`](./archive/architecture/9c-scene-runtime.md)。

9C 只闭合自有 `scene-core` Release 的下游，不代表第三方 GameMode、完整沙盘或正式发布已经完成。

### 9D：首尾纵向切片

- 状态：已完成技术预览验收（基础闭环 `0.1.0-rc.56`；解析与隔离升级 `0.1.0-rc.66`）
- 验收记录：[`docs/acceptance/9d-real-card-host-handoff.md`](./acceptance/9d-real-card-host-handoff.md)
- 解析强化：[`docs/acceptance/9d-lexical-recall-and-field-gate.md`](./acceptance/9d-lexical-recall-and-field-gate.md)
- 多视角/当前状态验收：[`docs/acceptance/9d-multiview-current-anchor.md`](./acceptance/9d-multiview-current-anchor.md)
- 宿主能力：DSH Tavern `a540d11` 提供 `capabilities.gameModeHandoff = 1` 的 `resolve / initialize / readback / reserve` 受控交接 v1；不向消费插件开放通用 `advance / project / view`
- 验收边界：真实卡通过显式 test-only handoff 目标完成宿主读回与恢复；`scene-core` 仅作参考 Consumer；第三方真实卡兼容与正式公开版本仍未验收

#### 目标

用真实卡完成从 Studio 到目标 Runtime 的第一条完整生命周期链路，重点验证冻结、变量交接、读回和同卡多 Session 隔离。

9D 不自建通用游戏引擎，也不扩展自有规则系统。执行引擎和运行状态归 DSH-Tavern 托管的 GameMode 或显式目标适配器；本产品负责解析、编译、冻结、交接、读回校验和通用游玩前端。9C 的 `scene-core` 薄 Runtime 只作为自有 Release 的最小参考 Consumer，不是 9D 要扩大的引擎范围。

#### 目标链路

```text
真实宿主卡
  → Studio 生成 Program Model 与目标变量需求
  → Build 并发布 Release
  → 关联卡并绑定 Release
  → 现有 Page 2–5 配置起始包和开场
  → Page 5 冻结 Session
  → 把冻结起始包、初始变量与扩展值交给宿主托管的 GameMode 或显式 Adapter
  → 目标引擎执行并返回读回 Receipt / 投影
  → 通用 Runtime 前端消费投影并提交行动
  → 刷新或重启后继续同一 Session
```

#### 引擎与责任边界

| 角色 | 责任 |
|---|---|
| DSH-Tavern 宿主 | 人物卡、世界书、GameMode 托管、模型、持久化和单局生命周期 |
| 目标 GameMode / 显式 Adapter | 规则、状态变量、行动结算、状态投影和读回 |
| 扉页 / Flyleaf | Studio、Release、Binding、Opening、Session、变量与扩展值交接、通用前端和读回校验 |
| 运行模型 | 只生成叙事正文，不计算或写回状态变量 |
| `scene-core` 薄 Runtime | 自有 Release 的最小参考 Consumer，仅用于最小场景闭合，不发展为沙盘、经济、地图或通用规则引擎 |

- 目标变量以目标引擎声明的 Schema、模块和能力为准，不能由产品、模型或浏览器自行推断。
- 产品只负责交接，不复制或争抢目标引擎的实时状态；Session 保存冻结快照、Runtime 链接、revision、Digest 和读回证明。
- MVU 或带 `<initvar>`、`<stat_data>` 的卡先作为源内容分析；只有目标引擎明确接受时，才作为程序变量交接，不自动等同于程序式 Runtime。
- 无宿主引擎、无适配器或读回失败时保持 `unavailable`，不伪造 Receipt。

#### 真实卡质量回归门禁

9D 不能只验证“一张普通卡能跑通”，还必须证明关闭的是现有 Opening 和解析链路，而不是绕开它们。

至少覆盖：

- 单开场普通叙事卡；
- 多开场且开场影响绑定不同的卡；
- MVU 或带 `<initvar>`、`<stat_data>` 的卡；
- 加密占位、HTML 封面、问询或工坊开场；
- 超长世界书和长开场正文；
- 同一张卡建立两个 Session 并使用不同起始包。

至少记录：

- 人物身份、地点、时间、在场人物和初始关系的候选准确率；
- 误报、漏报、歧义和需要人工补全的比例；
- 开启 Studio 和 Runtime 前后的旧字段结果差异；
- 冻结快照、变量交接、读回证明、Session 隔离和刷新/重启恢复是否保持不变。

质量基线未建立前，不得用单张卡通过代替质量结论，也不得把真实卡正文写入公开仓库。

当前解析 v4 已落地纯 JS 候选句召回（引号感知切句、Aho-Corasick 词典、字段 BM25、可选 `semanticScores` 接口）、显式主角/人物枚举/关系规则与字段级 P/R/F1、候选命中率、证据 grounding 和 Schema 门禁；未引入模型或新依赖。主卡库 17/17、隔离 4E 16/16 分析成功，0 Schema 失败；本轮未找到可读取人工真值文件，不更新也不伪造准确率结论。

`0.1.0-rc.66` 进一步在隔离 3382 的真实多开场多视角卡上验收：禁用世界书不再进入分析，人物基础与时间线核心条目保留；主角称呼/身份按开场分别解析；当前地点、时间、情境和在场人物锚定末尾状态块与当前窗口；叙事时钟逆序降级为 `ambiguous`；Studio 显式校验 `openingId`/`openingDigest` 并在显式选择时生成作用域默认模板。该样本关系字段仍保持 `missing`，不补造。

#### 门禁

- 至少一张真实普通叙事卡通过宿主托管引擎或显式 Adapter 完成首尾闭环；
- 冻结起始包、变量和扩展值只交给目标引擎或显式 Adapter，本产品不自行计算目标规则；
- 服务端读回证明与冻结快照、目标引擎身份、变量槽位和 Digest 一致；
- 同一张卡建立两个 Session，使用不同起始包时不串值；
- Page 6 明确区分自有 `scene-core` 参考 Consumer、第三方 Adapter 和不可用三种状态；
- 若走自有 `scene-core` 参考 Consumer，只能证明产品自有最小场景闭合，不能替代宿主 GameMode 或第三方适配器兼容；
- 任何失败都不生成虚假 Receipt；
- 宿主仍缺少跨插件 GameMode 调用或读回能力时，明确记录外部阻塞，不通过扩展自有引擎绕过；
- 8X 既有测试和旧数据读取继续通过。

### 9E：版本、回滚与兼容

- 状态：核心不变量与扉页配置导入/导出已完成技术预览验收；Release 物理删除后置；详见 [`docs/acceptance/9e-release-lifecycle.md`](./acceptance/9e-release-lifecycle.md) 与 [`docs/acceptance/9e-config-import-export.md`](./acceptance/9e-config-import-export.md)

#### 目标

让程序版本可以演进，同时保证旧对局不被破坏。

#### 工作项

- Release 历史与 Binding 选择；
- 卡片 revision、来源 Digest 和 Release 兼容检查；
- 新 Session 使用新 Release，旧 Session 保持锁定；
- 显式迁移、继续旧版与扉页配置导入/导出策略（新局、分支和完整存档仍归 DSH-Tavern，不新增插件内新建对局入口）；
- Release 回滚、Archive、删除和孤儿清理；
- 对旧 Draft、旧 Snapshot 和旧 Session 的兼容读取；
- 生命周期页面只展示必要状态，不建立第二套对局历史。

#### 门禁

- 发布新 Release 不得改变旧 Session；
- 卡片更新后不能静默把旧局切到新版本；
- 删除 Release 前必须说明受影响的 Session；
- 旧版仍被 Session 引用时，不得被普通清理静默删除；
- 兼容失败必须保留可读诊断和回退路径。

#### 当前产出

- `publishRelease` 只追加不可变 Release，Binding 必须显式 `select-binding`；
- Archive/Revoke 保持 Digest 不变；Archived 旧局可继续，Revoked 与未发布版本禁止新局；
- 冻结时写入 frozen Program Session 并锁定 Release；UsageLedger 执行 reserve/live/removed；
- Release 历史不静默裁剪，fork 异主 sidecar 被忽略/清除；
- DSH-Tavern 负责新开对局、分支与完整存档；扉页不请求宿主增加新局创建接口，也不在插件内另造“新建对局”入口；复用旧配置的需求由扉页自有配置 `export-config / preview-config-import / apply-config-import` 承接：导出白名单卡片级模型配置，预览不落库，只有玩家显式保存才生成新草稿，不覆盖旧 Release、Binding 的指向或 Session。

### 9F：完整 Studio 与沙盘扩展

- 状态：主要 UI 与契约施工完成；Runtime 书脊工作台、五页签与受控终端手机已完成 `rc.59`/`rc.60`；受控展示槽位、目标能力模块契约与测试已完成 `rc.62`；完整独立 Studio 工作区已完成 `rc.64`；扉页配置导入/导出 UI 与受控终端通讯投影契约已完成 `rc.65`；真实第三方 Adapter 仍未接入
- 已确认方案与前序记录：[`docs/decisions/0014-runtime-book-workspace.md`](./decisions/0014-runtime-book-workspace.md)
- Studio 方案与验收：[`docs/decisions/0016-studio-workspace.md`](./decisions/0016-studio-workspace.md)、[`docs/acceptance/9f-studio-workspace.md`](./acceptance/9f-studio-workspace.md)
- Runtime 验收：[`docs/acceptance/9f-runtime-book-workspace.md`](./acceptance/9f-runtime-book-workspace.md)
- 受控展示与目标能力验收：[`docs/acceptance/9f-presentation-and-target-contracts.md`](./acceptance/9f-presentation-and-target-contracts.md)

#### 目标

在 9D 和 9E 已通过真实体验后，再扩展完整工作台和沙盘能力。

#### 已落地（Runtime 前端预览）

- 左侧书脊 + 中间手稿正文 + 默认收起的右侧局内工作台；
- “世界 / 人物 / 状态 / 脉络 / 终端”五页签、右缘快捷入口、桌面拖拽/键盘调宽；
- 受控拟物手机：主屏、通讯空态、手记真实投影和版本摘要，只读且不伪造消息；
- 书页/舞台双模式、≤960px 抽屉与 390px 无重叠布局；
- 纯装饰文案不进入 Session/快照/状态/Digest/回合/Prompt；像事实的内容只取服务端投影。

#### 已落地（受控展示与目标能力底座）

- 新增 `flyleaf-runtime-presentation-v1` Schema：白名单主题、宿主卡片封面背景、宿主 `cast-asset` 立绘槽位；
- Release 只保存抽象槽位，Runtime 读取时由宿主资产解析并二次校验内部 URL；缺失保持 `unavailable`；
- Program Model 增加显式 `targetCapability` 快照；Studio 新增 `select-target`，仅接受注册的 Target Capability，校验必需模块、字段和读回声明；
- 目标 Adapter Release 写入目标 `runtimeContractRef`，自有 `scene-core` 不接受并冒充目标引擎；
- 生产组装 `sandboxModeAvailable = false` 且无目标能力时失败关闭；
- 三份静态界面草稿经所有者评审后，确定以浅色 B 五步流程为主壳、吸收 A 的审阅/发布检查器与 C 的 Runtime 只读试读；已施工为独立全屏 Studio 工作区。

#### 已落地（完整 Studio 工作区）

- 独立全屏浅色工作区通过宿主 `openOverlay({ dismissible: false })` 打开，不复用宿主人物卡编辑区；
- 五步流程覆盖卡片与来源、程序模型、模块与字段、外观与试读、构建与发布；
- 只读 `read-targets` 与 `preview` RPC：目标能力选择失败关闭，试读不创建 Session、不写 sidecar、不调用模型、不生成 Receipt；
- 试读资产先校验对局绑定卡，再仅接受宿主内部 URL；无匹配时保持 `unavailable`；
- 受控展示可显式清除；目标字段 `stateVariables` 防篡改；Build 前重新校验目标能力 Digest；UI 不声称自动保存；
- 1440×900 与 390×844 无横向溢出，真实隔离 3382 只读实测通过。

#### 已落地（配置导入/导出与终端投影契约，`rc.65`）

- 新增 `flyleaf-program-config-v1` Schema 与 Studio 的 `export-config / preview-config-import / apply-config-import`：
  只交换卡片级 Program Model 配置，不含卡片/世界书/开场正文、Release 或运行状态；导入预览不写库，
  玩家明确保存后才创建新的模型 revision；
- 导入重新校验卡片 revision、来源 Digest、Engine Profile、目标 Adapter 能力、模块与派生状态字段；
  文件中的完整 `targetCapability` 不被信任，由当前注册表重建；
- 不创建宿主对局，不替代宿主存档，不改写旧 Release 引用或既有 Session；Release 物理删除仍后置；
- 新增 `flyleaf-runtime-terminal-projection-v1` Schema、服务端白名单校验与可选 `terminalProjector`
  注入点（默认无内置数据源）：有界只读联系人与消息，不进入 Release、Session、Runtime sidecar、
  Digest 或 Prompt；无投影时终端保持 `undeclared` 空态，失败时为 `unavailable`；
- 终端 UI 只读渲染合法投影，不展示 HTML/脚本，不提供输入框或发送入口。

#### 候选工作项

- 旧局 Release 差异详情增强、多 Profile/多目标作者工具；
- 沙盘状态模块、动作、事件和选择界面的后续增强；
- 真实第三方 Adapter 接入 `terminalProjector` 与服务端读回证明（本轮只完成契约与校验）；

#### 门禁

- 不得早于首尾纵向切片；完整 Studio 与沙盘不得早于版本兼容，Runtime 前端预览按项目所有者批准先行实施，但不能替代 9E；
- 前端和游玩体验方案必须由玩家实际评审；
- 沙盘必须有目标引擎持续读取和修改的持久状态，并有运行期投影证明；
- 完整 Studio 不能变成宿主卡片功能区的重复实现。

### 9G：正式发布与第三方兼容

- 状态：极小范围内部公测底座已完成（`rc.65`）；正式发布、License、`.dshcard` 与指定第三方卡兼容仍未决定
- 决策：[`docs/decisions/0015-9g-internal-beta.md`](./decisions/0015-9g-internal-beta.md)
- 验收：[`docs/acceptance/9g-internal-beta-readiness.md`](./acceptance/9g-internal-beta-readiness.md)
- 作者文档：[`docs/guides/adapter-authoring-v1.md`](./guides/adapter-authoring-v1.md)、[`docs/guides/plugin-lifecycle.md`](./guides/plugin-lifecycle.md)

#### 目标

把“技术闭环”与“正式发布”分开处理，并给第三方程序式卡保留独立兼容路径。

#### 工作项

- 正式发布 Profile、Catalog、License、版本节奏和回滚责任；
- 安装、升级、卸载、旧版本迁移和故障恢复；
- Release 导出、导入和可选 `.dshcard` 兼容格式（与 9E 的扉页用户配置包分开）；
- 第三方 Adapter 注册、作者说明和兼容矩阵；
- 继续跟踪宿主是否提供跨插件 GameMode 初始化、调用或读回能力；
- 无法获得读回证明时保持 `unavailable`，不生成虚假 Receipt。

#### 门禁

- 自有 `scene-core` 参考 Consumer 的成功不能替代宿主 GameMode 或第三方兼容验证；
- 正式发布必须能回滚，并能读取已存在的旧 Session；
- 第三方卡只有在适配器和读回证明都成立时才能标记为兼容；
- 宿主 API 仍不提供能力时，明确记录外部阻塞，不通过修改目标卡或伪造状态绕过。

#### 当前产出

- 候选构建强制显式语义化版本；元数据区分 `invited-internal-beta` 与 `publicRelease: false`，License 保持未决；
- 包内 README 与仓库运行手册覆盖备份、安装、升级、回滚和卸载；
- 通用 Adapter 作者文档汇合 Target Capability、Engine Adapter 与宿主 `gameModeHandoff`，兼容矩阵明确第三方卡均未验证；
- `rc.64` 已在隔离 3382 升级验证；`rc.65` 补齐配置导入/导出与终端投影契约并构建为内部候选；卡片与 plugin-data 只读保护继续执行，真实第三方兼容仍未验收。

## 10. 最短实施顺序

```text
9A 生命周期与核心契约
  → 9A.1 Opening 信息架构 v2 收口
  → 9B 最小 Studio
  → 9C 最小场景 Runtime（参考 Consumer）
  → 9D 真实卡首尾闭环
  → 9E 版本、回滚与兼容
  → 9F 完整 Studio 与沙盘
  → 9G 正式发布与第三方兼容
```

9A 之前不开始运行代码改造。9A.1 完成前不进入 Studio 实现，因为 Studio 不能建立在重复的开场事实源之上。9B 和 9C 可以分别开发，但只有 9D 通过后才能宣称 9X 的纵向链路成立。9F 和 9G 可以并行规划，但都不能替代 9D 的真实卡质量门禁。

9X 当前剩余收尾顺序：

1. **已完成（rc.65）**：扉页自有配置导入/导出、显式保存新草稿、白名单校验与 Studio UI；
2. **已完成（rc.65）**：受控终端通讯投影 Schema、服务端注入点、失败关闭与只读终端渲染；
3. **后续**：真实第三方 Adapter 接入终端投影与能力读回证明；Release 物理删除继续等待完整 ledger 对账、跨存储恢复与容量门禁；
4. **9G**：是否继续推进正式发布、License、`.dshcard` 和指定第三方卡兼容，由项目所有者后续决定。

## 11. 首轮明确不做

- 不重写现有 Page 1–5；
- 不取消“关联”；
- 不建立第二套卡片、世界书、人物或对局历史库；
- 不把所有普通卡或 MVU 卡自动转成程序式 Runtime；
- 不优先做完整沙盘、经济、地图、势力或长线事件；
- 不先做完整新前端；
- 不通过插件热插拔或伪造读回绕过目标能力；
- 不在首次纵向闭环前宣称 production。
- 不用自有 `scene-core` 参考 Consumer 的成功冒充宿主 GameMode 或第三方兼容；
- 不用单张真实卡通过冒充完整解析质量。
- 不在扉页内提供新建宿主对局入口，也不向宿主请求创建 Session/新局的通用 API；对局新建、分支与完整存档导入/导出归 DSH-Tavern；
- 不把扉页配置导入/导出当作宿主存档，也不借此复制旧 Release、旧 Session 或运行状态；
- 不把扉页用户配置包与 9G 的 Release 分发格式或 `.dshcard` 混为一谈。

## 12. 已确认口径与未决项

项目所有者已确认的口径记录于
[`docs/decisions/0013-confirmed-9d-9f-scope.md`](./decisions/0013-confirmed-9d-9f-scope.md)，
Runtime 具体布局与装饰/真实事实分层另见
[`docs/decisions/0014-runtime-book-workspace.md`](./decisions/0014-runtime-book-workspace.md)，
配置复用与 Issue 流程的修订见
[`docs/decisions/0017-config-import-export-and-issue-process.md`](./decisions/0017-config-import-export-and-issue-process.md)：

1. 9D 真实路径坚持宿主托管 GameMode 或显式 Adapter；`scene-core` 只作最小参考 Consumer；
2. 9E 采用旧 Session 永久锁定旧 Release、不原地升级、被引用 Release 阻断静默删除和回滚只改 Binding；复用旧配置并微调由扉页自有配置导入/导出生成新草稿，不新增宿主新局创建接口（原“复制为新局”表述由 0017 修订）；
3. 9F Studio 作为独立工作区，不先嵌入宿主卡片功能区；
4. 9F 通用 Runtime 只接受受控主题/背景/立绘槽位，不接受任意可执行卡片 HTML 或前端代码；Runtime 采用已批准的 1+3 书脊工作台方案与受控终端手机，纯装饰文案不入上下文，真实卡事实只取服务端投影；完整 Studio 采用已评审合稿（浅色五步流程 + 审阅检查栏 + 只读试读），不改宿主卡片编辑区；
5. 9F 沙盘只做模块/字段/Schema/初始值/交接/投影，不在插件内造规则引擎，MVU/`<initvar>`/`<stat_data>` 只作源内容分析且不隐式自动转译；
6. 项目所有者已授权 9G 极小范围内部公测底座；正式公开分发、License、`.dshcard` 与指定第三方卡优先级留待后续决定；
7. 发往宿主或其他上游的 Issue 必须先完成职责/现有能力自检，按 Bug 反馈、体验优化或功能增加分类并标明宿主变更级别；L2/L3 才形成本地 Issue 文件和建议修改方案，且必须经项目所有者审阅并明确同意后才能发送。

9G 的未决项不阻塞 9E、9F 技术验证，但不得宣称正式发布或第三方兼容完成。

## 13. 9X 完成标准

9X 完成至少需要同时满足：

- 一张真实卡完成 `Program Model → Release → Binding → Opening → Session → 宿主引擎/显式 Adapter → 通用 Runtime 前端`；
- 9D 的真实卡质量矩阵完成并通过，旧 Opening 结果没有回归；
- Opening 信息架构 v2 已完成，Page 2、Page 3 和 Page 4 使用同一开场事实源；
- 同一张卡的不同 Session 起始包和运行状态互不串用；
- 刷新和进程重启后可恢复；
- 新 Release 不改变旧 Session；
- 扉页配置导入/导出只生成当前卡片的新草稿，不覆盖旧 Release/Session，也不承担宿主新建对局或完整存档职责；
- 旧 Opening 数据和 8X 验收继续通过；
- 无适配器或能力不足时仍失败关闭；
- 文档明确区分已验证实现、技术预览和生产发布；
- 玩家实际体验并确认下游游玩链路可用。
