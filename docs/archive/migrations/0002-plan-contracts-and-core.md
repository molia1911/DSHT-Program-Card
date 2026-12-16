# 0002：契约与确定性核心迁移计划

- 状态：2A–2E 已完成
- 制定日期：2026-12-11
- 来源仓库：`molia1911/DSHT-Program-Card-Issue`（私密）
- 来源提交：`38e03270559ef3bbd0111d37c4c8f81491044b27`
- 制定基线：`3b356d606b47a12df9a82b2ba3459252d00fed00`

## 目标

下一步不整体复制 `v3-program-card-plugin/`。先把可以独立验证的协议一致性、确定性决策和存储生命周期迁入新仓库，再处理宿主装配、测试 Profile 和真实卡证据。

完成本计划后，新仓库应具备：

- 可以在 CI 独立运行的 Python 契约测试；
- 可以独立运行的 Node 纯逻辑、持久化和生命周期测试；
- 最终插件包目录与 test-only fixture 目录的清晰边界；
- 每批源文件都有来源提交、摘要、修改类别和复验结果；
- 仍然没有生产 Profile、可发布安装包或真实宿主完成声明。

## 迁移顺序

### 2A：契约一致性测试

状态：已完成。执行记录见 [`0002a-contract-tests.md`](./0002a-contract-tests.md)。

先迁入 `通用开局模块插件设计/tests/` 下的 5 个 Python 测试：

| 测试 | 主要覆盖 |
|---|---|
| `test_capability_contracts.py` | 目标卡声明、Catalog、Manifest 与 Provider 注册的三方兼容 |
| `test_initialization_request_receipt.py` | 初始化 Request／Receipt、幂等和恢复决策 |
| `test_initialization_fault_injection.py` | 分离 Owner、写入失败、未知结果和并发 |
| `test_opening_session_repository.py` | Repository revision、冻结、尺寸和写后回读 |
| `test_resolved_opening_configuration.py` | Resolved Configuration 结构和跨字段语义 |

目标路径：

```text
tests/contracts/python/
  test_capability_contracts.py
  test_initialization_request_receipt.py
  test_initialization_fault_injection.py
  test_opening_session_repository.py
  test_resolved_opening_configuration.py
fixtures/ordinary-life/
  schema/dsht-life-simulation-sample-profile-v1.schema.json
```

`dsht-life-simulation-sample-profile-v1.schema.json` 必须放在 test-only fixture 目录，不进入根目录 `schemas/`。Python 测试只调整路径常量和必要的导入，不改变测试语义。

同时迁入 `requirements-test.txt`，固定 `jsonschema==4.26.0`，并在 CI 增加 Python 测试任务。旧提交记录为 188 个 Python 测试；必须在新仓库实际重跑，不能引用旧结果。

出口条件：

- `python -m unittest discover -s tests/contracts/python -p 'test_*.py'` 全部通过；
- 六个生产 Schema 的文件和摘要保持不变；
- test-only Schema 排除在 `npm run validate:schemas` 的生产集合之外；
- 测试中的 `test-product-two` 等值只作为通用 fixture 身份，不出现真实卡、世界书或 token。

### 2B：纯决策与解析核心

状态：已完成。执行记录见 [`0002b-core-modules.md`](./0002b-core-modules.md)。

建立最终插件包路径 `packages/dsht-program-card/`，但暂不迁入 DSH 入口、浏览器包或任何测试 Profile。

首批候选源码：

```text
src/services/profile-compatibility-resolver.mjs
src/services/adapter-capability-registry.mjs
src/services/initialization-decision.mjs
src/services/initialization-receipt-validation.mjs
src/services/resolved-opening-configuration-builder.mjs
src/services/resolved-opening-configuration-resolver.mjs
src/services/profile-runtime-builder-registry.mjs
src/services/opening-session-client-projection.mjs
```

对应测试随源码一起迁入，但不得依赖 `test-plugin/`、浏览器或真实 DSH。若测试内嵌 fixture，保持其为通用测试数据；若需要 `ordinary-life` 常量，则先把最小定义移入 `fixtures/ordinary-life/`，由测试显式导入。

本批允许的修改只有：

- 调整相对导入路径；
- 适配最终包目录；
- 清除旧 package identity 的注释或错误信息；
- 删除明确无法在独立测试中成立的宿主依赖。

任何逻辑修改必须单独列出原因并增加回归测试，不能以“迁移方便”为由重写。

出口条件：

- 迁入模块的原有测试全部通过；
- `packages/dsht-program-card` 不依赖 `fixtures/`；
- 本批不注册 GameMode、不提供插件入口、不读取真实卡；
- 旧测试数量只作为定位参考，以新仓库实际结果为唯一证据。

### 2C：Opening Session 持久化与生命周期

状态：已完成。执行记录见 [`0002c-session-core.md`](./0002c-session-core.md)。

在 2B 稳定后迁入：

```text
src/storage/opening-session-repository.mjs
src/services/opening-session-lifecycle-service.mjs
src/services/opening-session-initialization-preparation.mjs
```

以及对应的 Repository、Lifecycle 和初始化准备测试。重点保持：

- Owner 分区与 `ctx.tavern.readGameData/saveGameData` 契约；
- Repository／Draft／Resolved revision；
- Snapshot 冻结、失败后保留、未知结果和写后回读；
- 最小 Request、幂等关联键和初始化状态机；
- 224 KiB 上限和 fail-closed 行为。

如果初始化准备测试需要 `ordinary-life` 校验器，则该校验器和常量只能进入 `fixtures/ordinary-life/`。不得为了测试方便把 test-only Profile 留在生产包。

出口条件：

- 假宿主持久化与故障注入测试全部通过；
- 不出现第二套浏览器权威状态；
- 不复用旧仓库运行目录、日志、token 或本地 DSH 路径；
- 失败、未知结果和成功三种终态都有测试。

### 2D：宿主适配与生产外壳

状态：已完成。执行记录见 [`0002d-production-shell.md`](./0002d-production-shell.md)。

核心稳定后再迁入 GameMode Provider、create／advance／project 适配器、Host RPC、初始化对齐、目标卡上下文、Runtime Pack 和插件入口。

本批必须同时完成最终身份替换：

- package manifest：`dsht-program-card`；
- 服务端和浏览器入口；
- `readPluginData`／`savePluginData` 和 GameMode Owner；
- Host handler、设置 endpoint、BroadcastChannel 和 Provider key；
- 测试、生成脚本和文档示例。

生产入口继续保持默认关闭和没有获批 Profile 时 fail closed。不得把旧测试 Profile 作为默认生产体验。

出口条件：

- 生产包源码、测试、入口和生成客户端搜索不到旧身份 `dsht-program-card-v3`；
- 默认关闭时不注册 GameMode、RPC 或浏览器专用页面；
- 没有获批 Runtime Pack 时不暴露可用开局入口；
- fake-host、构建和包清单测试通过；
- 不以隔离测试通过声称普通安装或公开发行已完成。

### 2E：测试夹具与真实卡证据

状态：已完成。执行记录见 [`0002e-test-fixtures.md`](./0002e-test-fixtures.md)。

最后迁入两个 test-only 资产：

```text
fixtures/ordinary-life/
fixtures/journey-minimal/
```

`ordinary-life@1.0.0` 作为确定性回归基线，包含 Profile Pack、Validator、Runtime Builder、Playable Engine、Projector 和测试。

`journey-minimal@1.2.0` 只作为真实卡集成证据。迁移前必须逐文件审查：

- 删除真实卡正文、真实世界书正文、模型对话和访问 token；
- 不提交真实测试卡名称、实例身份或可直接复用的本地路径；
- 浏览器脚本改为环境变量或显式 fixture 输入；
- 保留可复现的流程说明和脱敏断言，不保留不可公开的原始证据；
- 不把完整旅程设为普通 CI 必过项。

出口条件：

- `ordinary-life` 测试可在无模型、无真实 DSH 条件下运行；
- `journey-minimal` 的源码和确定性逻辑测试可运行；
- 完整浏览器旅程只在隔离 DSH 中手工执行并记录结果；
- 公开仓库通过敏感信息、真实内容和外链检查。

## 暂不迁入

- 旧仓库完整 Git 历史；
- `历史归档/opening-setup-mvp/`；
- V3 补遗链和早期研究正文；
- 真实 `.dshcard`、Worldbook、模型日志和测试截图；
- 没有对应测试或文档解释的生成产物；
- 旧 `test-plugin/card.json` 原文件；只迁入人工合成、无卡片正文的声明样例。

## 每批验证门槛

每个迁移 PR 至少执行：

```bash
npm test
python -m unittest discover -s tests/contracts/python -p 'test_*.py'
git diff --check
```

并记录：

- 旧路径、新路径、来源提交和原始 SHA-256；
- `verbatim`、`path-adapted` 或 `refactored` 模式；
- 实际运行的测试；
- 未运行的真实宿主、浏览器、模型和发布检查。

任何一批未通过时，不开始下一批。测试数量、CI 成功、GameMode 提交成功和页面打开均不能单独证明 AIRP 体验完成。
