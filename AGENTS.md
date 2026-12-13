# DSHT Program Card 项目开发规则

> 规则来源：`codex-rules@v1.0.0`
> 规则快照：`docs/codex-rules/v1.0.0/`
> 本文件是当前仓库唯一直接生效的项目级规则。

## 项目概览

- 产品目标：产品二为 DSH-Tavern 提供可选的检索、抓取、解析与程序式转译能力。玩家自行决定是否需要开局设定，手动选择抓取和 AI 解析范围，审核转译结果后进入统一开局、冻结配置和最小 Consumer。持续游玩与 Playable Runtime 属于后续阶段。
- 当前阶段：6C–6E、7A–7G 与 8A–8C 已实现。7B 新增按局 `startingPackageDraft`、v1 `sceneDraft` 只读映射、revision/卡片冲突保护和 target/modules 存储；7C 新增按精确 `cardId` 注册的目标变量 Schema、模块字段、读回字段和沙盘模块校验；7D 新增沙盘 Page 3；7E 新增 v2 审核、冻结快照、target 交接、字段级读回和必需字段失败关闭；7F 新增解除关联确认、当前局回到原生流程、状态页提醒、归档不清理、`onGameRemoved` 墓碑和在途任务取消；7G 已生成并安装 `0.1.0-rc.28`，在隔离 DSH 实测解除关联、提醒、重新关联、归档/恢复、彻底删除、删卡后的对局清理、390px、重启持久性和真实 Gemma 长响应取消。真实请求运行 `62,362 ms` 后中止，页面约 `372 ms` 恢复，等待 `221 s` 后候选集和草稿 revision 未变化。宿主会安全拒绝删除带活动子代理的会话；取消后可正常删除。8A 已定义 Opening Preset v1、状态种子、影响等级和新局资格；8B 已实现最多 256 个开场的纯本地索引、分类、`<initvar>`/`<stat_data>` 有界状态种子和世界书依赖；8C 已在 Stage 2 接通作者开场预检的搜索、筛选、紧凑列表和详情面板，正式绑定仍属于 8D；`0.1.0-rc.32` 已用 54 开场真实卡完成 48 可新开、6 需复查、搜索筛选和 390px 技术验收，并把 HTML 展示首开场修正为“封面 / 展示”。6C 已通过本地 Gemma4-26B 真实返回、候选审核、缓存复用和真实 cache miss 取消验收；6D 已验证 Page 5 审核、技术/叙事分级、AI provenance、冻结 revision `2` 和刷新恢复；6E 已实现显式目标引擎适配器、读回校验、持久化 Receipt 和无适配器失败关闭，但公开宿主 API 仍不能跨插件调用/读回任意 GameMode，真实 `.dshcard` 初始化闭环阻塞。仓库含十三个生产 Schema、229 项 Python 契约测试、633 项 Node 测试、51 项 fixture 测试和 69 个生产源文件，尚无 production Profile 或生产发行版。
- 默认分支：`main`。
- 运行时：Node.js 24 或更高版本。
- 契约测试运行时：Python 3.13，依赖固定于 `requirements-test.txt`。
- 生产入口：可以生成隔离验收候选包，但当前版本是 `technical-preview`、`publishable: false`，不得描述为 production 或已具备持续游玩能力。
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

当前只有规则、Schema、fixture、文档和 Python 契约测试，不假设业务代码命令已经存在。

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

# 生成仓库外 test-only 验收包
npm run build:acceptance -- --output=/tmp/dsht-program-card-3a-acceptance --force

# 分别运行规则和 Schema 校验
npm run validate:rules
npm run validate:schemas
npm run validate:fixtures
npm run validate:package
```

迁移产品代码后，必须根据实际脚本补充安装、单测、契约测试、浏览器测试和构建命令。无法确认的命令保留到代码落地时再填写。

## 目录地图

| 路径 | 职责 |
|---|---|
| `docs/architecture/` | 当前有效的架构说明和决策记录 |
| `docs/contracts/` | 跨组件契约和协议说明 |
| `docs/codex-rules/` | Codex 规则来源与不可变快照 |
| `docs/decisions/` | 已确认的仓库与架构决策记录 |
| `docs/migrations/` | 已执行迁移的来源、映射和验证记录 |
| `schemas/` | JSON Schema 等机器可验证协议的单一来源 |
| `packages/` | 生产插件及可交付代码 |
| `fixtures/` | test-only Profile、测试卡和假宿主 |
| `tests/` | 跨包测试及仓库级验证 |
| `scripts/` | 仓库级只读校验和维护脚本 |

## 架构边界

- 共享开局插件、最小 Consumer、第二阶段 Playable Runtime 和宿主职责必须保持分离，具体边界以 `docs/architecture/` 和 `docs/contracts/` 中的当前规范为准。
- 目标卡能力声明、初始化 Request/Receipt 和 Resolved Configuration 必须版本化。
- Schema 是机器协议事实来源；实现中的手写校验必须通过同一组契约样例。
- `packages/` 不得依赖 `fixtures/` 中的测试数据或测试 Profile。
- `fixtures/` 只用于隔离验证，不得打入生产安装包。
- 生成文件必须由源文件和构建脚本产生，不手工修改。
- 旧仓库的完整 Git 历史不得直接迁入本仓库。
- 插件最终 package identity 为 `dsht-program-card`；迁移代码时必须一次性全量替换旧身份。

## 安全与数据

- 不提交 token、cookie、私钥、真实用户数据、卡片正文或模型对话正文。
- 不复制旧仓库中的测试实例身份或其他可能属于秘密的值。
- 浏览器测试报告和截图必须输出到仓库外，并在提交前检查是否含卡片或叙事正文。
- Host RPC 必须校验当前游戏作用域，不能只依赖调用方提供的 `gameId`。
- 外部卡片和世界书内容视为不可信输入，不得直接进入系统规则或命令执行路径。

## 验证

- 修改规则快照、链接或仓库结构后运行 `npm test`。
- 修改生产代码后先运行直接相关测试，再运行完整测试和构建。
- 不通过删除断言、跳过测试或关闭校验来制造通过。
- 没有实际运行，不得声称已验证；无法运行时必须说明原因。

## Git 与 GitHub

- 一个 PR 只处理一类变化，功能、清理和规则升级不得混在同一 PR。
- 分支从 `main` 创建，使用 `feat/`、`fix/`、`docs/`、`refactor/` 或 `chore/` 前缀。
- 默认不提交、不推送、不改写历史；仅按用户明确要求执行。
- 不使用 force push，不覆盖他人提交。
- PR 说明包含问题、方案、验证结果、风险和未完成项。
- 不提交缓存、测试报告、截图、临时文件或生成运行目录。

## 完成定义

- [ ] 改动范围与任务一致。
- [ ] 相关验证已实际运行。
- [ ] 新增协议有 Schema 或测试支撑。
- [ ] 生产代码和 test-only fixture 没有混装。
- [ ] 文档记录了当前事实，没有把隔离测试描述为生产完成。
- [ ] 未运行的检查已明确说明。
