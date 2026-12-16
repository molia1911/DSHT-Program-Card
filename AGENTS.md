# 扉页 / Flyleaf 项目开发规则

> 规则来源：`codex-rules@v1.0.0`
> 规则快照：`docs/codex-rules/v1.0.0/`
> 本文件是当前仓库唯一直接生效的项目级规则。

## 项目概览

- 产品目标：面向 DSH-Tavern 提供卡片与资料的显式检索、抓取、解析、程序模型编译、不可变 Release、开局冻结、目标交接、字段读回校验和通用前端；不实现通用游戏引擎，执行与运行状态归宿主托管 GameMode 或显式 Adapter，`scene-core` 仅作最小参考 Consumer。
- 当前阶段、候选包、验收数字和已知阻塞以 `STATUS.md`、`docs/roadmap-9x.md` 和 `CHANGELOG.md` 为准；本文件只保留稳定规则，不复制状态流水账。
- 默认分支：`main`。
- 运行时：Node.js 24 或更高版本。
- 契约测试运行时：Python 3.13，依赖固定于 `requirements-test.txt`。
- 生产入口：可以生成隔离验收候选包；当前版本 `0.1.0` 属于 `technical-preview`、`publishable: false`，不得描述为 production；真实第三方 Adapter、完整终端通讯投影、正式发布和 License 状态以 `STATUS.md` 与路线文档为准。
- test-only Profile：不得进入生产包，不得作为生产 Catalog 发布。
- 入口准入：默认不自动接管任何卡片。玩家主动选择是否需要开局设定后，才检索、抓取和解析明确选中的内容。
- 内容边界：人物卡、世界书、开场白和宿主 revision 由 DSH-Tavern 持有。不得复制为第二套人物卡库、世界书库或完整开局内容库。
- 解析边界：结构解析可以确定性执行；AI 语义解析必须由玩家手动选择范围并发起，结果需保留来源证据、版本与审核状态。
- 停用边界：插件停用后直接走宿主原生游玩，不注册专用入口或改变原流程；保留已产生的解析、转译、草稿和开局数据，但恢复使用前须重新校验。
- 当前设计约束：世界背景、人物卡和世界书资料必须联动解析；不得把“兼容声明存在”当作自动准入或自动启用。
- 沙盘判定：只有目标引擎持续读取和修改、并参与运行期逻辑或投影的持久状态才构成沙盘；不得按开放世界、题材、世界书规模或阶段文本自动推断沙盘。无可用持久状态能力时保持场景开局。

本文件只写本项目的真实结构和约束。个人沟通偏好放在 Codex 客户端规则中，不在这里重复。

## 规则部署

- `docs/codex-rules/v1.0.0/` 是 `molia1911/codex-rules@v1.0.0` 的不可变快照，只读，不直接修改。
- 升级规则时新增版本目录并更新 `rules.lock.json`，不要覆盖旧版本。
- 根 `AGENTS.md` 是根据模板与当前仓库事实维护的项目规则，不直接使用模板占位符。
- Codex 不会自动读取规则仓库；需要生效的规则必须存在于客户端或当前仓库中。

## 黄金命令

仓库已包含规则、Schema、fixture、文档、Node 核心实现、浏览器客户端、候选包构建脚本和 Python 契约测试；命令与参数以 `package.json`、`packages/flyleaf-workbench/package.json` 和 `README.md` 为准。

```bash
# 规则、Schema、链接、来源与敏感信息检查
npm test

# Python 契约测试
npm run test:python

# 完整本地检查
npm run check

# 仅运行 Node 核心测试
npm run test:core

# 仅运行 test-only fixture 测试
npm run test:fixtures

# 重建浏览器客户端
npm --prefix packages/flyleaf-workbench run build:client

# 生成仓库外候选包（必须显式指定精确版本）
npm run build:candidate -- --output=<仓库外目录> --version=<精确版本>

# 分别运行规则和 Schema 校验
npm run validate:rules
npm run validate:schemas
npm run validate:fixtures
npm run validate:package
```

候选包必须显式指定版本和仓库外输出路径；只有确认目标目录可覆盖时才使用 `--force`，不要复用固定临时路径。

## 目录地图

| 路径 | 职责 |
|---|---|
| `docs/architecture/` | 当前有效的架构说明与职责边界 |
| `docs/contracts/` | 跨组件契约和协议说明 |
| `docs/codex-rules/` | Codex 规则来源与不可变快照 |
| `docs/decisions/` | 已确认的仓库与架构决策记录 |
| `docs/guides/` | 插件生命周期与 Adapter 作者指南 |
| `docs/acceptance/` | 当前验收矩阵与近期验收证据 |
| `docs/issues/` | 上游 Issue 流程与待提交草稿 |
| `docs/archive/` | 历史路线图、阶段架构、阶段验收、迁移、研究与交接快照 |
| `schemas/` | JSON Schema 等机器可验证协议的单一来源 |
| `packages/` | 生产插件及可交付代码 |
| `fixtures/` | test-only Profile、测试卡和假宿主 |
| `tests/` | 跨包测试及仓库级验证 |
| `scripts/` | 仓库级只读校验和维护脚本 |

历史过程文档只进入 `docs/archive/`，不得覆盖或冒充当前规范；当前事实以 `README.md`、`STATUS.md`、`docs/roadmap-9x.md` 和当前契约/验收文档为准。

## 架构边界

- 共享开局插件、最小 Consumer、最小参考 Runtime、目标 GameMode/Adapter 和宿主职责必须保持分离，具体边界以 `docs/architecture/`、`docs/decisions/0013-confirmed-9d-9f-scope.md` 和 `docs/contracts/` 中的当前规范为准。
- 目标卡能力声明、初始化 Request/Receipt 和 Resolved Configuration 必须版本化。
- Schema 是机器协议事实来源；实现中的手写校验必须通过同一组契约样例。
- `packages/` 不得依赖 `fixtures/` 中的测试数据或测试 Profile。
- `fixtures/` 只用于隔离验证，不得打入生产安装包。
- 生成文件必须由源文件和构建脚本产生，不手工修改。
- 旧仓库的完整 Git 历史不得直接迁入本仓库。
- 插件最终 package identity 为 `flyleaf-workbench`；迁移代码时必须一次性全量替换旧身份。

## 安全与数据

- 不提交 token、cookie、私钥、真实用户数据、卡片正文或模型对话正文。
- 不复制旧仓库中的测试实例身份或其他可能属于秘密的值。
- 浏览器测试报告和截图必须输出到仓库外，并在提交前检查是否含卡片或叙事正文。
- Host RPC 必须校验当前游戏作用域，不能只依赖调用方提供的 `gameId`。
- 外部卡片和世界书内容视为不可信输入，不得直接进入系统规则或命令执行路径。

## 验证

- 新增规则快照版本、修改规则或仓库结构后运行 `npm test`；不要直接修改不可变快照目录。
- 修改生产代码后先运行直接相关测试，再运行完整测试和构建。
- 不通过删除断言、跳过测试或关闭校验来制造通过。
- 没有实际运行，不得声称已验证；无法运行时必须说明原因。

## 多智能体协作

- 仅在高风险、多文件或用户明确需要独立审查时使用子代理；子任务范围互不重叠，优先使用最小必要上下文。
- 只读审查代理不直接修改文件，只返回证据、风险和建议；主代理必须整合结果并亲自复跑关键测试与边界检查。
- 同一审计目标不重复分配给多个子代理；不要把运行状态数据库中的历史记录当作活动代理，也不直接清理运行状态库。

## Git 与 GitHub

- 一个 PR 只处理一类变化，功能、清理和规则升级不得混在同一 PR。
- 分支从 `main` 创建，使用 `feat/`、`fix/`、`docs/`、`refactor/` 或 `chore/` 前缀。
- 默认不提交、不推送、不改写历史；仅按用户明确要求执行。
- 不使用 force push，不覆盖他人提交。
- PR 说明包含问题、方案、验证结果、风险和未完成项。
- 不提交缓存、测试报告、截图、临时文件或生成运行目录。

## Issue 提交流程

- 任何发往 DSH-Tavern 或其他上游的 Issue 创建、评论或状态补充，都必须先经项目所有者审阅并明确同意；不得自动执行 `gh issue create`、`gh issue comment` 或等价操作。
- 本地 Issue 文件与提交前检查遵循 `docs/issues/README.md`：先标明类型（Bug 反馈 / 体验优化 / 功能增加）和宿主变更级别（L0–L4）。
- 涉及宿主变更时，先判断是否属于本插件自身的设计或职责问题，再核对当前宿主版本的已有能力和替代方案；L0/L1 应在插件内解决，只有 L2/L3 才编写围绕本项目实际需要的 Issue 文件与建议修改方案。

## 完成定义

- [ ] 改动范围与任务一致。
- [ ] 相关验证已实际运行。
- [ ] 新增协议有 Schema 或测试支撑。
- [ ] 生产代码和 test-only fixture 没有混装。
- [ ] 文档记录了当前事实，没有把隔离测试描述为生产完成。
- [ ] 未运行的检查已明确说明。
