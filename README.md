# DSHT Program Card

DSHT 程序式人物卡的独立后续仓库，用于重新建立产品边界、契约、实现和验证体系。

## 当前状态

> **阶段：8A–8G 已实现并验收；9A 生命周期契约、9A.1 Opening 单一事实源、9B 最小 Studio 与 9C 最小场景 Runtime 已完成；最新候选为 `dsht-program-card@0.1.0-rc.52`，真实 `.dshcard` 引擎闭环仍阻塞；判定为 `technical-preview`。**
> A1–C2 连续工作台、本地解析、宿主 AI 残差候选、C1 审核冻结和 C2 显式适配器交接已接通。7D 新增沙盘 B1，7E 继续接通沙盘 B2、v2 模块冻结、target 交接和字段级读回，7F 增加解除关联确认、原生返回提醒和宿主删除事件清理。8A–8F 新增 Opening Preset v1、最多 256 个开场的本地索引、A2–A3 预检、B1 选中开场绑定、B2 开场白投影和 Repository v3 引用。8G 验证了问询/工坊、MVU、加密开场器、多开场、超长世界书和同卡双局：无意义问询不会生成舞台事实，加密占位不会成为情境，人物档案标题与问句身份被清洗，学校/办公楼地点可识别，同卡不同开局保存后互不串值。9A.1 已在隔离宿主确认 A2–A3 是唯一作者开场选择入口，B2 只读取本局绑定开场，恢复时带完整 `presetId + contentDigest`，顶部阶段条收口为两行“来源 / 装配 / 审核”。`rc.46` 又收口了多字符阶段编号宽度、A2–A3 标题栏比例、开场列表与详情等高、Stage 2 网格空位、B2 绑定标题截断和“完全自定义”正文隔离。9B 新增卡片级 Studio：读取当前卡和受限世界书，生成最小场景 Program Model，允许玩家修改关键事实，执行确定性 Build 和最小模拟，并发布不可变 Release。真实卡《妓院窑姐儿v1.3》已完成 `Program Model → Build → Release 0.1.0 → Binding active`，插件数据约 14 KiB，没有复制 1 MiB 原卡正文。9C 新增最小场景 Runtime：消费冻结 Session，锁定 Release，接收行动并调用宿主模型，保存有界回合和状态；真实卡《猎笼计划 0.9》完成一回合，刷新和宿主重启后恢复同一 Session、Release、冻结开场和回合历史。取消关联会回到宿主原生输入区但不删除单局数据，删除对局时在途模型响应会被取消，单局数据跟随宿主生命周期清理。Node 核心测试 686 项、fixture 测试 51 项、Python 契约测试 263 项全部通过；生产边界为 77 个源文件和 3 个入口文件；390px 下无页面级横向溢出。最终视觉和部分真实卡字段仍需人工补全确认。真实 Target Capability 与第三方适配器尚未注册。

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

当前已包含 4A–4E 技术预览基线、5B–5D A1–B2 连续开局、6A–6E 本地解析与交接实现、7A Starting Package v2 契约、7B 按局 Repository 与 v1 映射、7C 目标卡能力注册与沙盘模块校验、7D 沙盘 B1 v2、7E 沙盘审核冻结与字段级交接、7F 解除关联与删除生命周期、7G `rc.28` 隔离验收、8A–8F Opening Preset v1、完整本地开场索引、A2–A3 预检、B1 选中开场绑定、B2 开场白投影和 Repository v3，8G `rc.41` 13 张真实卡与 54 开场卡技术验收，9A Program Lifecycle v1 决策与八份契约 Schema，9A.1 Opening 单一事实源和三段式初始分组，9B 最小 Studio，以及 9C 自有 `scene-core` Runtime；同时保留二十二个生产 Schema、263 项 Python 契约测试、`ordinary-life` 与脱敏后的 `journey-minimal` test-only 资产，以及 `packages/dsht-program-card/` 下的生产候选入口。

## 验证

```bash
npm run check
```

该命令检查：

- `codex-rules@v1.0.0` 快照是否与 `rules.lock.json` 完全一致；
- 二十二个生产 Schema 的文件集合、摘要、Draft 标识、`$id` 和本地 `$ref` 是否合法；
- test-only Schema 的文件集合和摘要是否与独立来源锁一致；
- 生产核心源码是否与来源锁一致（77 个源文件、3 个入口文件），且没有引用 fixtures、test-plugin 或旧身份；
- Markdown 相对链接是否有效；
- 两个 fixture 的逐文件来源与摘要模式是否合法；
- 项目文本中是否出现常见密钥模式；
- 根规则是否保留关键边界；
- 263 项 Python 契约测试、686 项 Node 核心测试和 51 项 fixture 测试是否全部通过。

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

最新 9C 实机候选为 `0.1.0-rc.52`，Package Digest 为 `sha256:86093efc816ff3108e326ee36ae01115e2271c52656ab0336002b6db3f9e0037`，ZIP SHA-256 为 `c26013530d106e88ad9d1e85cb77c4220b40193d8bbd07088ba4c4f496ac1a37`。该候选已由宿主 ZIP 安装器装入隔离 DSH `3382`，重启后服务正常；真实卡《猎笼计划 0.9》完成 `Program Model → Build → Release → Binding → Opening → Session → Runtime`，并完成一次本地模型回合。`rc.52` 验证了刷新、宿主重启、取消关联、重新关联、删除对局和 390px 窄屏；取消关联和删除均按宿主生命周期保留或清理对应单局数据。上一轮 9B 的 Studio 和 9A.1 的单一开场来源继续保留。

## 下一步

9A、9A.1、9B 与 9C 已完成。下一步进入 9X 的真实卡质量与隔离门禁：

1. **9D 真实卡首尾闭环**：执行人物、地点、时间、关系和在场人物的真实卡质量矩阵，并验证同一张卡的双 Session 完全隔离。
2. **9E 版本与回滚**：Release 历史、Binding 兼容、旧 Session 锁定和显式迁移。
3. **9F/9G**：完整 Studio、沙盘扩展、正式发布和第三方适配器兼容；前端深度视觉优化延后。

真实 `.dshcard` 的跨插件 GameMode 调用/读回仍受宿主公开 API 阻塞；没有适配器或读回证明时继续失败关闭，不伪造 Receipt。

完整门禁与当前阶段状态见 [`docs/roadmap.md`](./docs/roadmap.md)。

4E 候选包、通过项、限制和发布判定见 [`docs/acceptance/4e-isolated-acceptance.md`](./docs/acceptance/4e-isolated-acceptance.md)。

完整迁移计划见 [`docs/migrations/0002-plan-contracts-and-core.md`](./docs/migrations/0002-plan-contracts-and-core.md)。
