# DSHT Program Card

DSHT 程序式人物卡的独立后续仓库，用于重新建立产品边界、契约、实现和验证体系。

## 当前状态

> **阶段：8A–8F 已实现；8G 已在 54 开场真实卡完成隔离宿主技术验收；最新候选为 `dsht-program-card@0.1.0-rc.38`，真实 `.dshcard` 引擎闭环仍阻塞；判定为 `technical-preview`。**
> Page 1–6 连续工作台、本地解析、宿主 AI 残差候选、Page 5 审核冻结和 Page 6 显式适配器交接已接通。7D 新增沙盘 Page 3，7E 继续接通沙盘开场白、v2 模块冻结、target 交接和字段级读回，7F 增加解除关联确认、原生返回提醒和宿主删除事件清理。8A–8F 新增 Opening Preset v1、最多 256 个开场的本地索引、Stage 2 预检、Stage 3 选中开场绑定、Stage 4 开场白投影和 Repository v3 引用。`rc.38` 在 54 开场真实卡上完成 Stage 2–6 实机验收：正式叙事开场自动绑定，天赐、凤来楼和前两短句情境正确解析；人物传记不再冒充初始关系；Stage 4 沿用卡内开场，Stage 5 可冻结 revision 1，Stage 6 在无适配器时明确失败关闭且不生成 Receipt。Node 核心测试 648 项、fixture 测试 51 项、Python 契约测试 229 项全部通过；生产边界为 70 个源文件和 3 个入口文件；390px 下无页面级横向溢出。其他真实样本、最终视觉与交互体验仍待产品所有者确认。真实 Target Capability 与适配器尚未注册。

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
schemas/          JSON Schema 等机器可验证协议
packages/         生产插件及可交付代码
fixtures/         test-only Profile、测试卡和假宿主
tests/            跨包测试与仓库级验证
scripts/          仓库级校验脚本
```

当前已包含 4A–4E 技术预览基线、5B–5D Page 1–4 连续开局、6A–6E 本地解析与交接实现、7A Starting Package v2 契约、7B 按局 Repository 与 v1 映射、7C 目标卡能力注册与沙盘模块校验、7D 沙盘 Page 3 v2、7E 沙盘审核冻结与字段级交接、7F 解除关联与删除生命周期、7G `rc.28` 隔离验收、8A–8F Opening Preset v1、完整本地开场索引、Stage 2 预检、Stage 3 选中开场绑定、Stage 4 开场白投影和 Repository v3，以及 8G `rc.38` 54 开场卡技术验收；同时保留十三个生产 Schema、229 项 Python 契约测试、`ordinary-life` 与脱敏后的 `journey-minimal` test-only 资产，以及 `packages/dsht-program-card/` 下的生产候选入口。

## 验证

```bash
npm run check
```

该命令检查：

- `codex-rules@v1.0.0` 快照是否与 `rules.lock.json` 完全一致；
- 十三个生产 Schema 的文件集合、摘要、Draft 标识、`$id` 和本地 `$ref` 是否合法；
- test-only Schema 的文件集合和摘要是否与独立来源锁一致；
- 生产核心源码是否与来源锁一致（70 个源文件、3 个入口文件），且没有引用 fixtures、test-plugin 或旧身份；
- Markdown 相对链接是否有效；
- 两个 fixture 的逐文件来源与摘要模式是否合法；
- 项目文本中是否出现常见密钥模式；
- 根规则是否保留关键边界；
- 229 项 Python 契约测试、648 项 Node 核心测试和 51 项 fixture 测试是否全部通过。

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

`0.1.0-rc.38` 已由宿主 ZIP 安装器装入隔离 DSH `3382`，ZIP SHA-256 为 `8cffe1dec7e2d194e0a575bf21d33d6ea279b5997b5d7536e77e27c2f18cee4d`，Package Digest 为 `sha256:2e9ee20491665274025643e1e4ae57401ecf306cb0d78118422a9b8b1c45a91a`，重启后 `.tavern-status.json` 为 `ok: true`。Page 2–6、Stage 4 沿用卡内开场、Stage 5 冻结 revision 1、Stage 6 unavailable、刷新入口保留和 390px 已实测。该卡包含 54 个开场和超长 HTML 首开场；首开场正确归类为“封面 / 展示”，选中第 6 个正式叙事开场后 Stage 3 推导出天赐、凤来楼和前两短句情境。相关证据见 8C、8D–8G 验收文档。

## 下一步

1. 为真实 `.dshcard` 注册 Target Capability 描述与 6E 适配器，验证真实字段读回。
2. 在复杂真实卡上验收 AI 候选密度、人工确认体验和返回结构稳定性。
3. 与宿主确认是否提供可审计的“停止活动任务并立即删除”路径；当前宿主会拒绝删除带活动子代理的会话。
4. 等待宿主公开跨插件 GameMode 调用/读回 API，或让目标 `.dshcard` 显式注册适配器；完成真实读回后再宣称引擎闭环完成。
5. 在没有 production Profile、License、Catalog 和发布策略前，保持 `technical-preview`，不扩大发布声明。

完整门禁与当前阶段状态见 [`docs/roadmap.md`](./docs/roadmap.md)。

4E 候选包、通过项、限制和发布判定见 [`docs/acceptance/4e-isolated-acceptance.md`](./docs/acceptance/4e-isolated-acceptance.md)。

完整迁移计划见 [`docs/migrations/0002-plan-contracts-and-core.md`](./docs/migrations/0002-plan-contracts-and-core.md)。
