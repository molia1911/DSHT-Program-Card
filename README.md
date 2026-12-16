# DSHT Program Card

DSHT 程序式人物卡的独立后续仓库，用于重新建立产品边界、契约、实现和验证体系。

## 当前状态

> **阶段：8A–8G、9A–9D 已完成技术预览验收，9E 核心不变量与 DSHT 配置导入/导出已完成验收（Release 物理删除待后续）；9F 已落地 Runtime 书脊双栏工作台、受控终端通讯投影契约、受控展示/目标能力契约、完整独立 Studio 与配置导入/导出；9G 已完成极小范围内部公测发版底座；最新隔离候选为 `dsht-program-card@0.1.0-rc.66`；判定为 `technical-preview` / `invited-internal-beta`，不是 production。**
> 9D 使用宿主 DSH Tavern `a540d11` 的受控 `gameModeHandoff` v1 和隔离 Profile 中**仅在验收期间临时安装**的 test-only 显式目标，在真实 54 开场卡上完成 `Studio → Release → Binding → Opening → Session → 宿主交接 → 读回 → 恢复`；测试目标验收后已从 3382 卸载，不属于产品页面或规划内容。C2 区分自有 `scene-core` 参考 Consumer、显式目标与 `unavailable`；无适配器或读回失效不生成 Receipt，阻断结果不可被后续 Adapter 绕过。解析 v4 新增纯 JS 候选句召回、高精度显式开局/人物枚举规则、多视角主角、禁用世界书过滤、当前状态锚定与字段级 P/R/F1、证据 grounding、Schema 门禁，不引入模型或新依赖；隔离真实卡 3 个开场已通过多视角/当前状态只读验收，主卡库 17/17、隔离 4E 16/16 分析成功，真实卡正文不进入仓库。此前 v3 的 10 卡人工真值子集自动准确率 40.0%、精确匹配 41.7% 仅保留为历史基线，当前仍需人工审核。9E 已实现显式 Binding/回滚、Archive/Revoke、冻结时锁定 Release、UsageLedger、fork 隔离，以及只交换卡片级 Program Model 的 DSHT 配置导入/导出：预览不落库，确认保存才生成新草稿，不创建宿主对局也不覆盖旧 Release 的指向或 Session。9F 已完成 Runtime 书脊工作台、受控终端通讯投影契约、受控展示和独立全屏 Studio（浅色五步流程、只读目标解析、只读试读与发布管理）；装饰文案不进入游玩上下文，终端只读且无发送入口，Studio 试读不创建 Session。9G 已完成内部公测候选元数据、运行手册、Adapter 作者文档与兼容矩阵；正式公开分发、License、`.dshcard` 和指定第三方卡兼容未决。Node 核心测试 797 项、fixture 测试 51 项、Python 契约测试 263 项全部通过；生产边界为 25 个 Schema、83 个源文件和 3 个入口文件。

旧仓库 `molia1911/DSHT-Program-Card-Issue` 已转为私密，保持为历史来源，不再作为新开发的默认入口。审查与迁移基线为 `38e03270559ef3bbd0111d37c4c8f81491044b27`。

8A–8G 已完成作者开场预设的单局装配主链路：长正文仍可进入 Page 2 地点预检，具体地点优先于“大厅 / 房间”等泛化词；选择开场后，Stage 3 只从该正文和命中世界书提取玩家称呼、地点、时间和前两短句情境。关系候选必须有玩家指向的明确亲属或角色关系，不再把人物背景传记当成初始关系。Stage 4 只保存最终选中的开场，Stage 5 冻结产品二快照，Stage 6 继续对目标引擎交接失败关闭。

## 文档策略

当前规范采用“重写正文、锁定协议、索引历史”的方式迁移：

- 产品与架构正文按当前事实重新组织，不继承旧状态流水账；
- JSON Schema 等机器协议逐字节迁移，并用来源提交和摘要锁定；
- 旧仓库历史正文、真实卡内容、模型日志和未筛选实现不进入本仓库。

具体来源和映射记录在 [`docs/migrations/`](./docs/migrations/)。

## 规则部署

Codex 规则来自 [`molia1911/codex-rules`](https://github.com/molia1911/codex-rules) 的 `v1.0.0`：

- 项目级生效规则：[`AGENTS.md`](./AGENTS.md)
- 上游不可变快照：[`docs/codex-rules/v1.0.0/`](./docs/codex-rules/v1.0.0/)
- 来源与文件摘要：[`rules.lock.json`](./rules.lock.json)
- 部署与升级说明：[`docs/codex-rules/README.md`](./docs/codex-rules/README.md)

Codex 不会自动加载远程规则仓库。真正控制本仓库开发行为的是根目录 `AGENTS.md`；上游快照用于审计和升级，不是第二份生效规则。

## 仓库结构

```text
docs/
  architecture/   当前有效的架构说明
  contracts/      跨组件协议与契约
  codex-rules/    Codex 规则来源与版本快照
  migrations/     已执行迁移的来源与验证记录
  roadmap.md      4A–4E 生产化路线与门禁
  roadmap-5x.md   5X 产品化路线、场景开局和沙盘计划
  roadmap-6x.md   本地解析、AI 残差、审核冻结与引擎交接
  roadmap-7x.md   Page 3 Starting Package v2、目标模块和生命周期
  roadmap-8x.md   作者开场预设、状态种子和单局装配
  roadmap-9x.md   统一生命周期、Studio 上游与 Runtime 下游
schemas/          JSON Schema 等机器可验证协议
packages/         生产插件及可交付代码
fixtures/         test-only Profile、测试卡和假宿主
tests/            跨包测试与仓库级验证
scripts/          仓库级校验脚本
```

当前已包含 4A–4E 技术预览基线、5B–5D A1–B2 连续开局、6A–6E 本地解析与交接实现、7A Starting Package v2 契约、7B 按局 Repository 与 v1 映射、7C 目标卡能力注册与沙盘模块校验、7D 沙盘 B1 v2、7E 沙盘审核冻结与字段级交接、7F 解除关联与删除生命周期、7G `rc.28` 隔离验收、8A–8G Opening Preset v1、完整本地开场索引、A2–A3 预检、B1 选中开场绑定、B2 开场白投影、Repository v3 与真实卡验收，9A Program Lifecycle v1 决策与八份契约 Schema，9A.1 Opening 单一事实源和三段式初始分组，9B 最小 Studio，9C 自有 `scene-core` Runtime，9D 真实卡宿主 handoff/质量/双 Session 验收，9E 版本锁定、回滚、归档、引用保护与配置导入/导出，9F Runtime 书脊工作台、受控终端通讯投影、展示槽位、目标能力模块契约与完整 Studio，以及 9G 极小范围内部公测发版底座；同时保留 25 个生产 Schema、263 项 Python 契约测试、`ordinary-life` 与脱敏后的 `journey-minimal` test-only 资产，以及 `packages/dsht-program-card/` 下的生产候选入口。

## 验证

```bash
npm run check
```

该命令检查：

- `codex-rules@v1.0.0` 快照是否与 `rules.lock.json` 完全一致；
- 二十五个生产 Schema 的文件集合、摘要、Draft 标识、`$id` 和本地 `$ref` 是否合法；
- test-only Schema 的文件集合和摘要是否与独立来源锁一致；
- 生产核心源码是否与来源锁一致（83 个源文件、3 个入口文件），且没有引用 fixtures、test-plugin 或旧身份；
- Markdown 相对链接是否有效；
- 两个 fixture 的逐文件来源与摘要模式是否合法；
- 项目文本中是否出现常见密钥模式；
- 根规则是否保留关键边界；
- 263 项 Python 契约测试、797 项 Node 核心测试和 51 项 fixture 测试是否全部通过。

仅运行 Node 侧的仓库校验可执行 `npm test`；Python 测试单独执行 `npm run test:python`。

## 隔离验收包

3A 提供仓库外生成命令，把生产源码和唯一基线 `journey-minimal` test-only Profile 组合成一个可独立加载的单插件验收包：

```bash
npm run build:acceptance -- \
  --output=/tmp/dsht-program-card-3a-acceptance \
  --force
```

该包固定使用 `dsht-program-card`、版本 `0.0.0-test.1`、`private: true` 和 `journey-fixture` Provider，并包含合成 V3 测试卡 `acceptance-card.json`。它不是生产发行版。3B 已在隔离 DSH 克隆中完成安装、入口、绑定、Profile 初始化、真实模型普通回合、刷新重入和进程重启重入验收；详见 [`docs/migrations/0003b-isolated-host-acceptance.md`](./docs/migrations/0003b-isolated-host-acceptance.md)。3C 随后归档旧插件与探针，并验证干净重启、同局重入和退役后真实模型推进；详见 [`docs/migrations/0003c-plugin-retirement.md`](./docs/migrations/0003c-plugin-retirement.md)。3D 在完整冷备份后清理主隔离 DSH，详见 [`docs/migrations/0003d-production-retirement.md`](./docs/migrations/0003d-production-retirement.md)。

5D 当前 UI 候选使用独立的候选构建命令，不把 fixture 或测试卡打入生产包：

```bash
npm run build:candidate -- \
  --output=/tmp/dsht-program-card-candidate \
  --version=0.1.0-rc.22
```

`0.1.0-rc.41` 已由宿主 ZIP 安装器装入隔离 DSH `3382`，ZIP SHA-256 为 `5d78d6c739083cb293a156079051185b0a3d7d2ba2004114d1d9995ff769ee4e`，Package Digest 为 `sha256:d21a5060141b246113c9e4992566a968c52b5a9f1b4f3e040bb221c71cf320cb`，重启后 `.tavern-status.json` 为 `ok: true`。13 张真实卡均完成 Stage 2–3 抽检；问询/工坊、MVU、加密开场器、多开场、超长世界书和同卡双局覆盖无崩溃。54 开场卡完成 Stage 4–6：沿用卡内开场、冻结 revision 1、Page 6 无适配器 unavailable。相关证据见 8C、8D–8G 验收文档。

最新隔离候选为 `dsht-program-card@0.1.0-rc.66`（`technical-preview`、`invited-internal-beta`、`private: true`、`publishable: false`、`publicRelease: false`、`licenseStatus: unresolved`），Package Digest 为 `sha256:e1782937cf023ce50f35fa0aae35ec6cbe4ac473b29951a4aeef2b0d373f4ff0`，ZIP SHA-256 为 `3037be654b204b44f295f604821e81d8e3c8f2aa1d798122f504347970a27646`，来自 HEAD `be8894e` 的未提交工作树（`dirty: true`），构建于仓库外；已通过隔离宿主安装器升级 3382 并重启，插件状态为 `loaded`、`enabled: true`，16 张卡片哈希不变；未创建 tag/GitHub Release，也未公开分发候选 ZIP。前序 `rc.65` 记录保留。9E 生命周期与配置导入/导出验收见 [`docs/acceptance/9e-release-lifecycle.md`](./docs/acceptance/9e-release-lifecycle.md)、[`docs/acceptance/9e-config-import-export.md`](./docs/acceptance/9e-config-import-export.md)，解析质量见 [`docs/acceptance/9d-parsing-quality-regression.md`](./docs/acceptance/9d-parsing-quality-regression.md)、[`docs/acceptance/9d-lexical-recall-and-field-gate.md`](./docs/acceptance/9d-lexical-recall-and-field-gate.md) 与 [`docs/acceptance/9d-multiview-current-anchor.md`](./docs/acceptance/9d-multiview-current-anchor.md)，9F 展示/目标能力、终端投影与 Studio 验收见 [`docs/acceptance/9f-presentation-and-target-contracts.md`](./docs/acceptance/9f-presentation-and-target-contracts.md)、[`docs/acceptance/9f-terminal-projection.md`](./docs/acceptance/9f-terminal-projection.md)、[`docs/acceptance/9f-studio-workspace.md`](./docs/acceptance/9f-studio-workspace.md) 与 [`docs/decisions/0016-studio-workspace.md`](./docs/decisions/0016-studio-workspace.md)，9G 发版底座与候选记录见 [`docs/acceptance/9g-internal-beta-readiness.md`](./docs/acceptance/9g-internal-beta-readiness.md)。Runtime 工作台与开场身份宏验收见 [`docs/acceptance/9f-runtime-book-workspace.md`](./docs/acceptance/9f-runtime-book-workspace.md)、[`docs/acceptance/9f-opening-identity-macros.md`](./docs/acceptance/9f-opening-identity-macros.md)。

## 下一步

9A–9E 已完成技术预览验收，9F Runtime/Studio 主体、终端投影契约、配置导入/导出与 9G 极小范围内部公测底座已落地；9X 技术预览主体收口，但仍有以下明确门禁：

1. **9E 后续**：Release 物理删除等待完整 ledger 对账、跨存储恢复与容量门禁；配置导入/导出已完成，不向宿主请求新局创建接口。
2. **9F 后续**：完整 Studio、受控终端投影契约与配置导入/导出已交付；真实第三方 Adapter 接入通信投影与读回证明仍待后续。
3. **9G 正式发布决策**：内部公测底座候选 `rc.65` 已收口（隔离 3382 现行为 9D 的 `rc.66` 迭代）；公开分发、License、`.dshcard` 导出和指定第三方卡兼容顺序仍待项目所有者决定。

DSH-Tavern 宿主负责新建对局、对话分支与完整存档导入/导出；DSHT 插件只管理自己的配置、Release 与 Opening 数据，不以配置导入/导出替代宿主存档。

9D 接管记录见 [`docs/9d-handoff.md`](./docs/9d-handoff.md)，最终验收见 [`docs/acceptance/9d-real-card-host-handoff.md`](./docs/acceptance/9d-real-card-host-handoff.md)；9F Runtime 方案见 [`docs/decisions/0014-runtime-book-workspace.md`](./docs/decisions/0014-runtime-book-workspace.md)，前端验收见 [`docs/acceptance/9f-runtime-book-workspace.md`](./docs/acceptance/9f-runtime-book-workspace.md)。

宿主 `a540d11` 已提供受控的 `gameModeHandoff` v1（`resolve / initialize / readback / reserve`），但未向消费插件开放通用 `advance / project / view`；真实第三方卡仍未声明或实现 handoff，没有适配器或读回证明时继续失败关闭，不伪造 Receipt。

完整门禁与当前阶段状态见 [`docs/roadmap.md`](./docs/roadmap.md)。

4E 候选包、通过项、限制和发布判定见 [`docs/acceptance/4e-isolated-acceptance.md`](./docs/acceptance/4e-isolated-acceptance.md)。

完整迁移计划见 [`docs/migrations/0002-plan-contracts-and-core.md`](./docs/migrations/0002-plan-contracts-and-core.md)。
