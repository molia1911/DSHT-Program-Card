# 项目状态

> 当前判定：`technical-preview` / `invited-internal-beta`，不是 production，也不是公开发行版。
> 完整过程记录与历史候选已归档到 [`docs/archive/status-history.md`](./docs/archive/status-history.md)。

## 当前基线

- 当前源码身份：产品 **扉页 / Flyleaf**，插件 package identity **`flyleaf-workbench`**；已完成源码、Schema、浏览器客户端与文档切换
- 隔离宿主现有候选：DSH-Tavern 隔离环境 `3382` 仍运行上一验收候选 `dsht-program-card@0.1.0-rc.66`，插件状态为 `loaded`、`enabled: true`，`.tavern-status.json` 为 `ok: true`；本轮未重装新身份包
- 当前候选元数据：`technical-preview`、`invited-internal-beta`、`private: true`、`publishable: false`、`publicRelease: false`、`licenseStatus: unresolved`
- 完整检查：797 项 Node 核心测试、51 项 fixture 测试、263 项 Python 契约测试；25 个生产 Schema、83 个生产源文件与 3 个入口文件
- 真实卡保护：隔离宿主中的 16 张卡片文件在安装前后哈希保持不变；真实卡正文、世界书与开场正文不进入仓库

## 已实现能力

- **Studio**：卡片级 Program Model、Build、不可变 Release、显式 Binding、配置导入/导出、只读试读与完整浅色五步工作区。
- **Opening**：唯一开场来源绑定、起始包与开场白、身份宏投影、审核冻结及同卡多局隔离。
- **Runtime**：自有 `scene-core` 最小参考 Runtime、书脊/手稿/五页签工作台、受控展示、只读终端投影、刷新与重启恢复。
- **Lifecycle**：发布不自动改 Binding、旧 Session 锁定旧 Release、Archive/Revoke、UsageLedger 引用保护、fork 清理与删除生命周期处理。
- **Adapter 边界**：`Target Capability`、`Engine Adapter`、宿主 `gameModeHandoff` v1 与字段级读回；无适配器或读回失败时保持 `unavailable`，不伪造 Receipt。
- **内部公测底座**：显式版本候选构建、包摘要、生命周期手册、Adapter 作者文档与兼容矩阵。

## 已验证重点

- 9D 使用 54 开场真实卡完成 `Studio → Release → Binding → Opening → Session → 宿主交接 → 读回 → 恢复`；通过隔离 test-only 目标完成 7/7 字段读回，重启后仍可恢复。
- 解析 v4：主卡库 17/17、隔离 4E 16/16 张卡分析成功；102/102 与 96/96 字段证据 grounding 通过，Schema 失败 0，默认链路不调用模型；解析结果仍需要人工审核。
- 9E/9F：同卡双 Session 隔离、冻结快照、Runtime sidecar、Release 回滚只影响新局、扉页配置导入/导出、终端只读投影及 1440/390 视口验收均已通过。
- 9G：`rc.65`/`rc.66` 内部公测候选与运行文档已交付；未创建 Git tag 或 GitHub Release，未公开分发候选包。

## 当前限制

1. **真实第三方 Adapter 未接入**：Linwei、Newport、Genshin、Pokemon 等卡均没有完成显式 Adapter、Target Capability 与服务端读回验证；生产候选的沙盘目标路径保持 `unavailable`。
2. **`scene-core` 仅作参考 Consumer**：它不是宿主或第三方引擎兼容证据；宿主 `gameModeHandoff` v1 不提供通用 `advance / project / view`。
3. **解析准确率仍需人工审核**：默认链路只有纯 JS 候选召回与确定性规则；关系、多视角、时钟冲突和世界书宏仍可能缺失或歧义；真实样本未检出 `<stat_data>`，该路径由合成回归覆盖。
4. **Studio 仍有边界**：前端尚未提供开场选择器；每张卡只有一个可编辑 Program Model 槽位；目标模块的单局初始值仍由 Opening 冻结。
5. **Release 清理未闭环**：物理删除后置，等待完整 ledger 对账、跨存储恢复与容量门禁；`readRelease` 尚未重新计算 artifact 正文摘要。
6. **终端无内置第三方数据源**：受控投影契约已实现，但没有第三方 `terminalProjector` 时保持 `undeclared`；终端无发送入口和插件内消息库。
7. **正式发布未决**：没有公开 Catalog、签名、获批 License、`.dshcard` 导出或正式公开发布策略。

## 待执行事项

- 新身份候选的隔离安装与实机复验：当前 `3382` 仍是旧身份内部候选；按内部预览策略不做双身份兼容或旧测试数据自动迁移，后续如需替换，应显式构建并安装 `flyleaf-workbench` 新候选。
- 历史归档与 9D–9G 验收保留旧名用于审计；身份切换边界见 [`docs/decisions/0018-flyleaf-identity.md`](./docs/decisions/0018-flyleaf-identity.md)。

## 当前真相来源

- 产品与边界：[`README.md`](./README.md)、[`docs/architecture/product-boundaries.md`](./docs/architecture/product-boundaries.md)
- 9X 路线：[`docs/roadmap-9x.md`](./docs/roadmap-9x.md)
- 当前验收矩阵：[`docs/acceptance/README.md`](./docs/acceptance/README.md)
- 运行与适配器指南：[`docs/guides/plugin-lifecycle.md`](./docs/guides/plugin-lifecycle.md)、[`docs/guides/adapter-authoring-v1.md`](./docs/guides/adapter-authoring-v1.md)
- 文档总索引：[`docs/README.md`](./docs/README.md)
- 历史归档：[`docs/archive/README.md`](./docs/archive/README.md)
- 完整历史状态流水：[`docs/archive/status-history.md`](./docs/archive/status-history.md)

DSH-Tavern 负责新建对局、对话分支、完整存档导入/导出以及人物卡、世界书、`gameId` 和宿主资产；扉页不提供插件内新建对局入口，也不以配置包冒充宿主存档。
