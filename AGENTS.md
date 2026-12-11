# DSHT Program Card 项目开发规则

> 规则来源：`codex-rules@v1.0.0`
> 规则快照：`docs/codex-rules/v1.0.0/`
> 本文件是当前仓库唯一直接生效的项目级规则。

## 项目概览

- 产品目标：为 DSH-Tavern 建立可复用的程序式人物卡能力，包括开局设定、目标卡能力声明、初始化交付、运行期状态和前端投影。
- 当前阶段：生产外壳、test-only fixture、隔离真实宿主验收，以及克隆和主隔离环境的单插件退役基线；插件入口、442 项 Node 核心测试和 51 项 fixture 测试已建立，3B、3C、3D 已完成，但仍无获批 production Profile。
- 默认分支：`main`。
- 运行时：Node.js 24 或更高版本。
- 契约测试运行时：Python 3.13，依赖固定于 `requirements-test.txt`。
- 生产入口：test-only 验收包可以生成，但没有 production Profile 或生产发行版，不得描述为可发布。
- test-only Profile：不得进入生产包，不得作为生产 Catalog 发布。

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

- 产品一、产品二和运行期职责必须保持分离，具体边界以 `docs/architecture/` 和 `docs/contracts/` 中的当前规范为准。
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
