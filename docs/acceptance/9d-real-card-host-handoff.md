# 9D 真实卡首尾闭环、质量矩阵与双 Session 隔离验收

- 状态：自动化、隔离宿主与真实卡首尾验收通过（技术预览）
- 更新日期：2026-12-14
- 候选：`dsht-program-card@0.1.0-rc.56`
- 宿主：DSH Tavern 3.6.0，`a540d1116a7e3f333fd3d194487e0d0fa66af0ab`，隔离 `3382`
- 判定：`technical-preview`；9G 正式发布与第三方兼容暂缓

## 1. 结论

9D 在真实卡上打通了
`Studio → Release → Binding → Opening → Session → 宿主 GameMode handoff → 目标引擎读回 → 通用入口恢复`，
并建立了真实卡解析质量矩阵、冻结/读回校验和同卡双 Session 隔离门禁。

使用的目标引擎是隔离 Profile 中的 **test-only 显式 handoff 目标插件**，不是 Linwei、Newport
等真实第三方卡引擎。该验收证明宿主中介交接通路、失败关闭和恢复行为成立，不证明第三方
GameMode 兼容，也不把 `scene-core` 参考 Consumer 冒充宿主或第三方引擎。该测试目标插件
只在验收期间临时安装，验收完成后已通过宿主 `removeUserPlugin` 卸载并重启 3382；它不在
仓库、候选包或当前活动插件列表中。

## 2. 自动化门禁

最终代码实际运行通过：

- `npm run check`：Node 核心 `714` 项、fixture `51` 项、Python 契约 `263` 项；
- 生产 Schema：`22` 个；
- 生产边界：`78` 个锁定源文件、`3` 个入口文件；
- `git diff --check`：通过。

本轮补充或覆盖的定向门禁包括：

- `tavern-game-mode-handoff-adapter.test.mjs`：宿主 `resolve / initialize / readback` 映射、稳定 Request ID、宿主读回证明校验、缺目标阻断和拒绝回退；
- `opening-engine-handoff.test.mjs`：显式目标阻断优先于后续 Adapter，禁止用自有 `scene-core` 绕过未声明 handoff 的目标；
- `opening-setup-gate.test.mjs`：宿主交接、同卡双宿主 Session、停用/清空关联时释放自动启动抑制、`openingEntry` 与模式选择串行化、恢复期在线读回、缺目标不改写 Receipt；
- `opening-flow-view.test.mjs`：宿主对局重新打开 C2 回执而非 Stage 1–3；分析失败时进入独立恢复错误层，不退回开局设定；
- `opening-setup-gate-view.test.mjs`：原生入口区分“继续开局设定”与“继续游玩”；
- `session-isolation.test.mjs`：同卡两个自有 Runtime Session 使用不同开场和起始包，状态、回合、冻结与恢复均不串值；
- `acceptance-9d-quality.test.mjs`：质量矩阵分类、真值比较、无正文输出、`<initvar>` / `<stat_data>` / MVU / 封面 / 问询 / 工坊 / 加密占位 / 超长世界书覆盖；
- `opening-extraction.test.mjs`：title-only 世界书条目生成长度合规的非空公开证据。

## 3. 真实卡首尾纵向切片

### 3.1 上游与真实卡

在隔离 4E Profile 中，使用同一张 54 开场真实卡完成上游：

| 项目 | 实际结果 |
|---|---|
| 人物卡真实文件 | 只读引用，未复制到仓库 |
| Program Model | `model:1059765c08405f8ddf18b0f8`，revision 1 |
| Build / Release | `release:ade045f93bea8de00420c578`，版本 `0.1.0`，已发布 |
| Binding | 执行 `active` |
| 宿主 3382 更新 | 4E 宿主从旧复制件更新至 `a540d11`，卡片目录哈希前后一致 |

### 3.2 冻结、交接与目标读回

在真实宿主局 `session-1e5d2cde-7a63-4ba4-bf0b-c0e7db67a50d`
（`chat-mxnpd2j2-kgrzc4`）中完成：

| 项目 | 实际结果 |
|---|---|
| Frozen Opening | `frozen-opening:2f8715f9e7912909dfeb03dd` |
| Snapshot Digest | `sha256:7edc031eb1bb19831fd3ab14ccc519479386b5cf625a91541cebee0197f077e8` |
| Receipt | `opening-handoff:d99564aaa12c684c94271907`，`consumed` |
| Adapter | `tavern.game-mode-handoff@1.0.0` |
| 目标引擎 | `dsht-9d-target-adapter:life-sim`，version `1` |
| 字段读回 | `7 / 7` 字段证明生效，`unsupportedFields = []` |
| 初始 State Digest | `sha256:fc095b312c84b6dcf89b9994aae980c64961d199dc06751bf8d4c21ccf71b5cd` |
| 宿主 Proof | `revision = 1`、`currentRevision = 1`、`contractVersion = 1`（初始 Receipt） |
| 目标 GameMode 当前状态 | `revision = 2`、`cursor = 1`、`frames = 2`、`turns = 1` |

独立复算确认：冻结 Opening、Program Card Receipt、宿主 handoff 元数据和目标首帧的
`snapshotDigest`、`stateDigest` 一致；目标第二帧记录了实际推进结果，说明目标引擎确实推进了自身状态。

`rc.56` 安装并重启 3382 后，再次读取该局：

- 宿主实时 `readback` 校验通过；
- `openingEntry` 返回 `runtimeState = host-game-mode`、`entryVisible = true`；
- `readOpeningHandoff` 返回 `consumed`，仍绑定原 Receipt；
- C2 展示 `tavern.game-mode-handoff` 的宿主读回版本，不展示开局 Stage 01/02；
- 点击“继续游玩”打开 C2 回执，点击“进入宿主玩法”关闭覆层，宿主“返回游戏页面”打开目标页；
- 目标页显示同一 `snapshotDigest` 和 `turns: 1`；
- 页面刷新后再次进入目标页，`snapshotDigest` 和 `turns: 1` 保持不变。

### 3.3 目标兼容性边界

本次上游 Release manifest 仍指向自有 `dsht.scene-runtime` 参考 Consumer。实际 C2 交接由
显式 test-only 目标插件接收，该插件没有校验 Program Release 与目标变量 Schema 的兼容性。
因此本次证明了“宿主 handoff 通路、真实卡冻结包传递、目标引擎读回和状态推进”，不证明
Release 与第三方 GameMode 的版本/变量 Schema 兼容；后者仍属 9G，当前不推进。

## 4. 三种执行状态与失败关闭

| 状态 | 实现与验证 |
|---|---|
| 自有 `scene-core` 参考 Consumer | 真实卡既有 Session 与自动化双 Session 均验证；仅证明产品自有最小场景闭合，不代表第三方兼容 |
| 显式第三方 / 宿主 GameMode | 通过 `a540d11` 宿主 handoff + test-only 显式目标插件完成真实卡首尾验收 |
| `unavailable` | 自动化覆盖无宿主 handoff 能力、目标 GameMode 未声明 handoff、卡声明目标不存在，均返回 `unavailable` 且不生成 Receipt |

本轮重启后也对真实宿主局做了失效恢复检查：

- 当宿主读回被模拟为不可用时，历史 Receipt 保留在存储中，但 `openingEntry` 不再报告
  `host-game-mode`，`readOpeningHandoff` 返回 `unavailable` 且不下发 Receipt，避免把历史成功误报为当前可游玩；
- 宿主读回恢复后，同一局的 `host-game-mode` 与 `consumed` 恢复；
- 验收期间 4E 临时安装了泛化 test-only 目标插件；验收完成后已卸载该插件并重启 3382，
  只保留 `dsht-program-card`。历史 test-only 目标 Session 在目标插件不存在时会按失败关闭
  处理，不再显示目标玩法页；第三态另由服务端 gate、UI 与适配器测试覆盖。

自动启动抑制仅在待配置阶段持有；交接成功、切到原生、停用插件、清空最后一张关联卡、
宿主删除对局和 Gate 卸载时都会释放。显式目标被声明但不可用时，后续 `scene-core` Adapter
不能绕过该阻断。

## 5. 真实卡解析质量矩阵

新增 `scripts/acceptance-9d-quality.mjs`，只读扫描卡片目录并调用现有本地分析服务：

- 不调用模型、不写卡片目录、不复制人物卡/世界书/开场正文；
- 报告仅包含文件路径、Digest、分类、计数、状态和错误码；
- 真值文件保持在仓库外，仓库只保留脚本与合成测试。

### 5.1 解析覆盖（主卡目录）

主目录 `16 / 16` 张真实卡全部分析成功，`failedCount = 0`：

| 特征 | 数量 |
|---|---:|
| 单开场普通卡 | 6 |
| 多开场卡 | 10 |
| `<initvar>` | 4 |
| MVU | 7 |
| HTML 封面 | 1 |
| 问询 | 2 |
| 工坊 | 2 |
| 加密占位 | 4 |
| 超长世界书 | 6 |
| 超长开场 | 5 |
| 世界书读取截断 | 1 |
| 开场正文截断 | 1 |
| `<stat_data>` 标签 | 0（当前真实样本未检出） |

开场分类共 `106` 条：narrative `90`、midstory `6`、cover `1`、interview `2`、
workshop `2`、unknown `5`。状态种子为 `<initvar>` `14`、prose-hint `1`、none `91`。
`<stat_data>` 的显式标签解析与质量矩阵分类由合成夹具回归测试覆盖，报告不把缺失的
真实样本写成已覆盖。

### 5.2 人工真值子集

4E 目录中 `10 / 10` 张带真值卡全部匹配，特征和开场数不一致均为 `0`，未匹配真值 `0`；
共比较 `60` 个字段。真值文件摘要：
`sha256:f7cf95080ce6b5936beaca3bb501c55007cc91529085098ac9a11403fe4dbcf5`。

| 指标 | 结果 |
|---|---:|
| 精确匹配 | 22 / 60（36.7%） |
| 自动准确（非歧义且值集一致） | 21 / 60（35.0%） |
| 误报值 | 35 |
| 漏报值 | 39 |
| 歧义字段 | 17 / 96 |
| 需关注（非 ready 或需 AI） | 81 / 96（84.4%） |
| 人工补全 | 54 / 60 |

分字段自动准确率：

| 字段 | 自动准确 | 精确匹配 |
|---|---:|---:|
| 玩家称呼 | 8 / 10（80%） | 8 / 10 |
| 玩家身份 | 3 / 10（30%） | 3 / 10 |
| 开场地点 | 3 / 10（30%） | 3 / 10 |
| 开场时间 | 2 / 10（20%） | 3 / 10 |
| 在场人物 | 3 / 10（30%） | 3 / 10 |
| 初始关系 | 2 / 10（20%） | 2 / 10 |

质量基线结论：本地解析能够稳定产出有证据候选并避免把不存在的能力伪装成 ready，
但整体自动准确率较低、误报/漏报和人工补全比例较高。9D 不以单卡跑通替代质量结论；
真实卡仍需玩家审核和人工补全，不能宣称已具备高准确率自动开局。

## 6. 同卡双 Session 与旧字段回归

### 6.1 自动化隔离门禁

- 自有 `scene-core`：同卡 `game-isolation-a` / `game-isolation-b` 使用不同开场与不同
  起始包，分别推进一回合后，Session、Release、冻结快照、运行变量、回合历史和恢复结果互不串值；
- 宿主 GameMode：通过同一 Gate 为同卡建立 `game-001` / `game-002` 两个 Session，
  使用不同起始包，Receipt、Snapshot Digest、State Digest、Request ID 和目标持久化文档均不同，
  互不串值；
- 插件级 `plugin-data` 不保存对局索引或会话值；单局数据保存在宿主按 `gameId` 隔离的存储中；
- 同一卡在完成 Studio 与 Runtime 后，重新计算的旧 `extraction.fields` 与开启前完全一致，
  证明生命周期闭环没有回归既有 Opening 解析结果。

### 6.2 隔离 4E 实机数据

同一张 54 开场真实卡在 4E 中保留了 4 个已完成交接的 Session：

| 路径 | Frozen Snapshot | Runtime / 目标状态 |
|---|---|---|
| `scene-core` | `sha256:0c92b5de…` | revision 2，turn 1 |
| `scene-core` | `sha256:e47c76b7…` | revision 4，turn 3 |
| `scene-core` | `sha256:a77ed3fa…` | revision 2，turn 1 |
| 宿主 GameMode | `sha256:7edc031e…` | 目标 revision 2，turns 1 |

另有一个仅冻结未交接的 Session，Snapshot 为 `sha256:ad087bb1…`。各 Snapshot 与
Receipt 均不同；未发现跨 Session 值或插件级对局索引。

## 7. 自有 Runtime、刷新与窄屏

`rc.56` 重启 3382 后复验真实卡既有 `scene-core` Session：

- `openingEntry` 返回 `runtimeState = own-runtime`；
- `sceneRuntime.read` 返回 `available = true`、revision `2`、turn `1`；
- 页面进入独立 Runtime 工作区，不显示开局阶段条，状态台默认收起；
- 宿主目标局与自有 Runtime 分别走不同界面层级，游玩态不并行显示开局设定；
- 390px 下 `innerWidth = scrollWidth = bodyScrollWidth = clientWidth = 390`。

## 8. 候选包与现场保护

- 目录：`/home/molia/AGENT/Test_Profile/DSHT-Program-Card-9D-Artifacts-20261214-rc56`
- ZIP：`dsht-program-card-0.1.0-rc.56.zip`
- Package Digest：`sha256:d517b852836b6bb77e958c27a65e24ceef2bb66c21354de9f71357106cefc703`
- ZIP SHA-256：`4d1d84d6d50adec070be5f772f9b7240790afaf128793d020a70065ee5b506c9`
- 隔离插件：`dsht-program-card@0.1.0-rc.56`，`state = loaded`，`.tavern-status.json.ok = true`
- 3382：PID `945436`，监听 `127.0.0.1:3382`；test-only 目标插件已卸载，当前仅加载
  `dsht-program-card`（以及其他非 9D 宿主插件）
- 安装与重启前后：16 个卡片文件哈希一致；原有 51 个 `plugin-data` 文件哈希一致
- test-only 目标插件备份保留在
  `/home/molia/AGENT/Test_Profile/Dsht-Program-Card-4E-20261211/profile-data/tavern/data/plugin-backups/dsht-9d-target-adapter-2026-12-15T04-44-13-553Z`，
  不再处于活动插件目录或加载状态
- 候选元数据：`classification = technical-preview`、`publishable = false`、
  `productionProfile = null`、`profilesIncluded = []`

本轮没有执行 commit 或 push。

## 9. 未完成与边界

- 9G 暂缓：没有通用 Adapter 作者文档、`.dshcard` 导出、正式发布策略或指定第三方卡兼容结论；
- 当前 test-only 目标不是 Linwei / Newport / Genshin / Pokemon 的兼容证据；
- 真实第三方卡仍未声明或实现 `gameModeHandoff`；宿主也不向消费插件转发通用 `advance / project / view`；
- 上游 Release 的 `runtimeId` 仍为自有参考 Consumer，未验证与目标引擎变量 Schema、模块或 Release 的兼容性；
- 当前真实样本没有 `<stat_data>` 标签实例，只有合成回归覆盖；
- 解析质量基线显示自动准确率有限、人工补全比例高，不能将 9D 解读为解析质量已经达标；
- 所有现场验收均在隔离 Profile 完成，不构成 production 发布或持续游玩体验验收。

## 10. 门禁结论

| 门禁 | 结果 |
|---|---|
| 真实卡完成 Studio → Release → Binding → Opening → Session → 显式目标 handoff | 通过（test-only 目标） |
| 冻结快照、读回证明、目标身份和字段 Digest 一致 | 通过 |
| 同卡双 Session 隔离（自有 Runtime + 宿主 GameMode 自动化；同卡实机多 Session） | 通过 |
| 自重开、刷新、宿主重启恢复 | 通过 |
| 自有 Runtime / 显式目标 / unavailable 三态与失败关闭 | 通过（unavailable 为自动化与失败组合覆盖） |
| 无适配器或读回失效不伪造 Receipt | 通过 |
| 真实卡解析质量矩阵与无正文报告 | 通过（含人工真值基线） |
| Studio / Runtime 前后旧 Opening 字段不变 | 通过 |
| 真实卡目录只读、未复制正文、未建全局对局索引 | 通过 |
| 第三方真实引擎兼容 / 正式发布 | 未完成，9G 暂缓 |

9D 可视为完成技术预览验收，9X 整体仍未完成；下一阶段是 9E 版本、回滚与兼容。
