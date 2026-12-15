# 9G 极小范围内部公测发版底座验收

- 日期：2026-12-15
- 阶段：9G 最小内部公测 / Adapter 作者文档底座
- 判定：`technical-preview` + `invited-internal-beta`；不是 production
- 候选立场：`private: true`、`publishable: false`、`publicRelease: false`、
  `licenseStatus: unresolved`
- 后续状态：完整独立 Studio 已在 `rc.64` 落地，配置导入/导出与终端投影契约已在 `rc.65` 完成；`rc.62` 安装记录保留为历史验收，当前候选元数据与构建结果以本文件为准

## 1. 本轮交付范围

本轮不宣称正式发布、公开 Catalog、签名、License 或第三方卡兼容，只落实 9G
继续推进所需的最小底座：

1. 候选构建强制显式语义化版本，隐式默认版本号会导致误构建，已移除；
2. 候选元数据增加发布渠道、公开状态、许可状态、宿主/Node 要求、兼容性范围、
   已知限制和 Digest 范围说明；
3. 包内 README 说明 technical preview、内部试用边界，并给出安装/升级/回滚/卸载
   的最小操作提示；
4. 新增运行手册 [`plugin-lifecycle.md`](../guides/plugin-lifecycle.md)，覆盖备份、
   安装、重启验证、升级、回滚前提（9E 旧数据兼容）、卸载、排障与数据安全；
5. 新增作者指南 [`adapter-authoring-v1.md`](../guides/adapter-authoring-v1.md)，
   汇合 Target Capability v1、Engine Adapter `@1`、宿主 `gameModeHandoff` v1、
   读回证明、失败关闭和当前兼容矩阵；
6. 新增决策 [`0015-9g-internal-beta.md`](../decisions/0015-9g-internal-beta.md)，
   记录所有者授权极小范围公测并保留正式发布/第三方兼容的未决边界。

## 2. 候选元数据（当前实现）

`scripts/build-candidate-package.mjs` 生成的 `candidate.json` 与
`candidate-result.json` 均包含以下字段。本节对应 `rc.65` 当前候选；`rc.62` 的安装结果见第 5 节历史记录：

| 字段 | 当前值 / 含义 |
|---|---|
| `classification` | `technical-preview` |
| `publishable` | `false` |
| `releaseChannel` | `invited-internal-beta` |
| `publicRelease` | `false` |
| `licenseStatus` | `unresolved` |
| `requirements.node` | `>=24` |
| `requirements.host` | `DSH Tavern 3.7.0+ with persistent gameModeHandoff readback` |
| `requirements.hostCapabilities` | `["gameModeHandoff@1"]` |
| `compatibility.ownRuntime` | `scene-core-reference-consumer` |
| `compatibility.hostGameModeHandoff` | `verified-v1-test-only-target` |
| `compatibility.verifiedHostCommit` | `a540d1116a7e3f333fd3d194487e0d0fa66af0ab` |
| `compatibility.thirdPartyAdapters` | `not-verified` |
| `knownLimitations` | 非公开发布、第三方未验证、无 `.dshcard`、无获批 LICENSE；终端投影契约已实现但候选无第三方数据源；配置导入/导出仅处理卡片级草稿；Release 物理删除待后续 |
| `digestScope` | `packageDigest` 覆盖写入 `candidate.json` 前的包负载；`archive.sha256` 覆盖完整 ZIP |

包内 `README.md` 保留以下事实：内部试用、不是公开版本、需备份、升级/回滚/卸载
简式步骤、`scene-core` 只是参考 Consumer、无显式 Adapter 时保持 `unavailable`、
本包不提供 `.dshcard` 导出导入。

候选 CLI 缺少 `--version=<exact-semver>` 时直接以非零状态退出，不创建临时或正式
候选目录。`private: true`、`technical-preview` 和 `publishable: false` 均未放宽。

## 3. 兼容矩阵（当前事实）

| 目标 | 状态 | 证据与限制 |
|---|---|---|
| 自有 `scene-core` | 参考 Consumer | 9C/9D 自动化与真实卡场景闭环；不能替代宿主/第三方引擎 |
| 宿主 DSH Tavern `3.7.0+`（含持久化读回修复）/ `a540d11` + `gameModeHandoff` v1 | 宿主桥接已验证 | 9D 显式 test-only 目标完成初始化、读回、重启恢复；不是指定第三方卡兼容 |
| Linwei | 未接入、未验证 | 无显式 Adapter / Target Capability / 读回证明 |
| Newport 2038 | 未接入、未验证 | 无显式 Adapter / Target Capability / 读回证明 |
| Genshin | 未接入、未验证 | 现有入口不属于统一 handoff 契约 |
| Pokemon | 未接入、未验证 | MVU/专用 handler 不是统一读回证明 |
| 无 Adapter / 无目标能力 | `unavailable` | 失败关闭，保留冻结快照，不伪造 Receipt |

当前候选包默认只自动桥接宿主 handoff；没有内置第三方 Target Capability，沙盘默认
装配状态仍关闭。真实第三方接入需要服务端显式 Adapter / 能力装配与读回验收。

## 4. 当前验证与 rc.65 内部候选

| 检查 | 命令 | 结果 |
|---|---|---|
| 候选构建与元数据 | `node --test packages/dsht-program-card/tests/candidate-package.test.mjs` | 4 项通过：自包含构建与元数据、仓库目录保护、显式版本要求、CLI 缺失版本拒绝 |
| 规则、链接与敏感信息 | `npm run validate:rules` | 通过：10 个规则快照文件，新增本地 Markdown 链接全部有效 |
| 生产 Schema | `npm run validate:schemas` | 通过：25 个生产 Schema |
| test-only fixtures | `npm run validate:fixtures` | 通过：`journey-minimal` 7 项、`ordinary-life` 9 项 |
| 生产边界 | `node scripts/validate-package-boundaries.mjs` | 通过：82 个生产源文件、3 个入口文件；无 fixtures / test-only / 旧身份 |
| 完整仓库校验 | `npm run check` | 通过：Node 780 项、fixture 51 项、Python 263 项、Schema 25 项、规则 10 项 |
| 空白与生成文件 | `git diff --check` | 通过 |

最终内部候选：

- 版本：`dsht-program-card@0.1.0-rc.65`
- 输出目录：`/home/molia/AGENT/Test_Profile/DSHT-Program-Card-9D-Artifacts-20261215-rc65`
- ZIP：`dsht-program-card-0.1.0-rc.65.zip`
- Package Digest：`sha256:1a2cbc1acec702c6a9faadd6e2c9989e7efd3b383dce2ab194288d4f5116f07e`
- ZIP SHA-256：`a74f898dc5e438b4d60be6a8182d4668a51bb4477df941d5bd80b45c8a17f8ba`
- 来源：HEAD `fc2c148412d2aa99b08497229b8bc97a94804a54`，工作树 `dirty: false`
- 分类：`technical-preview`、`private: true`、`publishable: false`、`publicRelease: false`、
  `releaseChannel: invited-internal-beta`、`licenseStatus: unresolved`
- 构建位置在仓库外；本轮没有创建 Git tag/GitHub Release，没有公开分发候选 ZIP，也没有替换
  隔离 3382 上用于前序验收的 `rc.64` 安装；`rc.65` 是待安装/待后续实测的内部候选。

## 5. 历史验收：rc.62 公测底座

| 检查 | 命令 | 结果 |
|---|---|---|
| 候选构建与元数据 | `node --test packages/dsht-program-card/tests/candidate-package.test.mjs` | 4 项通过：自包含构建与元数据、仓库目录保护、显式版本要求、CLI 缺失版本拒绝 |
| 规则、链接与敏感信息 | `npm run validate:rules` | 通过：10 个规则快照文件，新增本地 Markdown 链接全部有效 |
| 生产 Schema | `npm run validate:schemas` | 通过：23 个生产 Schema |
| test-only fixtures | `npm run validate:fixtures` | 通过：`journey-minimal` 7 项、`ordinary-life` 9 项 |
| 生产边界 | `node scripts/validate-package-boundaries.mjs` | 通过：80 个生产源文件、3 个入口文件；无 fixtures / test-only / 旧身份 |
| 完整仓库校验 | `npm run check` | 通过：Node 752 项、fixture 51 项、Python 263 项、Schema 23 项、规则 10 项 |
| 空白与生成文件 | `git diff --check` | 通过（不提交、不推送） |

最终候选：

- 版本：`dsht-program-card@0.1.0-rc.62`
- 输出目录：`/home/molia/AGENT/Test_Profile/DSHT-Program-Card-9D-Artifacts-20261215-rc62`
- ZIP：`dsht-program-card-0.1.0-rc.62.zip`
- Package Digest：`sha256:f34146a4baf751a71fff44f5ecede0071891d8a7f7942413a918fa2e2e726f66`
- ZIP SHA-256：`155ec68b4c422e85912b2215cabf2cdc9472046a153995f215f6531c6ff64497`
- 来源：HEAD `125241ea028be1255bef1d058a5987757aa78529`，工作树 `dirty: true`（受控内部候选，不是干净正式发行物）
- 分类：`technical-preview`、`private: true`、`publishable: false`、`publicRelease: false`、
  `releaseChannel: invited-internal-beta`、`licenseStatus: unresolved`

隔离 3382 安装与复验：

- 安装前备份：`plugin-backups/dsht-program-card-rc61-before-rc62-20261215-024914`（活动插件目录与
  `plugin-data/dsht-program-card.json` 设置副本）；
- 通过宿主 `card-upload` + `installUserPluginUpload` 安装，重启后 PID `1118470`；
- 插件列表为 `dsht-program-card@0.1.0-rc.62`、`state: loaded`、`enabled: true`；
- `.tavern-status.json` 为 `ok: true`，重启后的日志无本插件错误；
- 卡片目录 16 个文件、plugin-data 52 个文件升级前后 SHA-256 清单逐项一致；
- 已有 5 个 `scene-core` Session 均可只读恢复（revision `2 / 2 / 2 / 4 / 2`，锁定 Release `0.1.0`）；
- 既有 Studio 记录可读；生产组装 `targetCapabilities.sandboxModeAvailable = false`；
- Playwright 打开根页面返回 HTTP 200，浏览器 pageerror / console error 为 0。

该 `rc.62` 记录中的“没有执行 commit 或 push”为当时历史状态；后续 `rc.65` 的提交与推送状态以仓库和 `STATUS.md` 为准。

## 6. 安装、升级、回滚与卸载门禁

- 变动前必须备份插件目录、插件设置和必要的数据/Profile，并记录人物卡与
  `plugin-data` 的只读摘要；
- 安装/升级通过宿主 ZIP 安装器与宿主重启完成，并核对版本、`.tavern-status.json`、
  日志和未改动数据；
- 回滚前必须确认 9E 旧数据兼容。旧 Session 永久锁定旧 Release；回滚插件代码不
  自动回滚数据，不得静默删除或改写较新数据；
- 卸载只移除插件注册；人物卡和宿主历史对局数据仍归宿主所有，不得删除卡片目录或
  手工清空 `plugin-data`；
- 无 Adapter 或读回失败时保持 `unavailable`，不生成假 Receipt。

完整步骤见 [`plugin-lifecycle.md`](../guides/plugin-lifecycle.md)。

## 7. 明确未完成

- 正式 License、版权归属、再分发政策、Catalog、签名和发布渠道；
- `.dshcard` 导出/导入；
- 真实 Linwei / Newport / Genshin / Pokemon 或其他第三方卡的 Adapter 与兼容验收；
- 通用 Adapter 的动态加载/市场注册；
- 完整独立 Studio、受控展示编辑、DSHT 配置导入/导出与受控终端投影契约：已在 `rc.64`/`rc.65` 完成；`rc.65` 尚未在隔离 3382 安装实测，多目标/作者工具增强仍可继续；
- 沙盘字段 Schema 由显式 Adapter 声明，完整 Studio 提供只读展示与模块选择；目标模块单局初始值仍由 Opening 冻结；
- 终端投影契约已完成，但候选装配未内置第三方 Adapter 通讯数据源；没有受信任 projector 时继续保持 `undeclared` 空态；
- DSHT 配置导入/导出已完成，但只处理卡片级 Program Model 草稿：预览不落库、确认保存才写入新草稿，不请求宿主新增新局创建接口，不伪造 gameId 或运行状态，也不替代宿主完整存档。
