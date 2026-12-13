# DSHT Program Card

DSHT 程序式人物卡的独立后续仓库，用于重新建立产品边界、契约、实现和验证体系。

## 当前状态

> **阶段：6C–6D 隔离验收通过，6E 协议与失败关闭完成；真实 `.dshcard` 引擎闭环仍阻塞；判定为 `technical-preview`。**
> Page 1–4 连续工作台、本地解析、宿主 AI 残差候选、Page 5 审核冻结和 Page 6 显式适配器交接已接通。AI 只处理 `missing/ambiguous` 槽位，接受候选后仍需手动保存；冻结只生成产品二快照，不启动目标引擎。无适配器时 Page 6 明确失败关闭，不伪造 Receipt。Node 核心测试 584 项、fixture 测试 51 项、Python 契约测试 222 项全部通过。最新隔离候选为 `dsht-program-card@0.1.0-rc.27`，`publishable: false`；Gemma 真实返回、候选审核、AI provenance、cache miss 取消、Page 5 冻结/刷新和 Page 6 unavailable 已实测。

旧仓库 `molia1911/DSHT-Program-Card-Issue` 已转为私密，保持为历史来源，不再作为新开发的默认入口。审查与迁移基线为 `38e03270559ef3bbd0111d37c4c8f81491044b27`。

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
schemas/          JSON Schema 等机器可验证协议
packages/         生产插件及可交付代码
fixtures/         test-only Profile、测试卡和假宿主
tests/            跨包测试与仓库级验证
scripts/          仓库级校验脚本
```

当前已包含 4A–4E 技术预览基线、5B–5D Page 1–4 连续开局、6A–6E 本地解析与交接实现、十个生产 Schema、222 项 Python 契约测试、`ordinary-life` 与脱敏后的 `journey-minimal` test-only 资产，以及 `packages/dsht-program-card/` 下的生产候选入口。旧 v1 运行期继续作为迁移与回归材料保留，但不再是候选包默认入口。

## 验证

```bash
npm run check
```

该命令检查：

- `codex-rules@v1.0.0` 快照是否与 `rules.lock.json` 完全一致；
- 十个生产 Schema 的文件集合、摘要、Draft 标识、`$id` 和本地 `$ref` 是否合法；
- test-only Schema 的文件集合和摘要是否与独立来源锁一致；
- 生产核心源码是否与来源锁一致，且没有引用 fixtures、test-plugin 或旧身份；
- Markdown 相对链接是否有效；
- 两个 fixture 的逐文件来源与摘要模式是否合法；
- 项目文本中是否出现常见密钥模式；
- 根规则是否保留关键边界；
- 222 项 Python 契约测试、584 项 Node 核心测试和 51 项 fixture 测试是否全部通过。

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

`0.1.0-rc.27` 已安装到隔离 DSH `3382`。Page 1–4、Gemma4-26B 真实残差候选、候选接受与缓存复用、cache miss 长响应取消、Page 5 审核冻结和 Page 6 unavailable 均已验收。真实请求返回 `3` 个通过校验的候选；接受 `1` 个后冻结 revision `2`，Digest 为 `sha256:a6ae8822b5cdd19055dbe9c0b2c78ef9c1cf6a1ebf38ef700f5e169d0327166b`，采用 AI 候选 `1` 个。另在全新临时局验证真实 cache miss 请求取消，宿主约 `46 ms` 停止，等待 `190` 秒后候选集仍为空且草稿 revision 未变化。Page 6 保留冻结 revision `2`，没有适配器时不生成 Receipt。相关证据见 6C–6E 验收文档。

## 下一步

1. 在复杂真实卡上验收 AI 候选密度、人工确认体验和返回结构稳定性。
2. 等待宿主公开跨插件 GameMode 调用/读回 API，或让目标 `.dshcard` 显式注册 6E 适配器；完成真实读回后再宣称引擎闭环完成。
3. 在没有 production Profile、License、Catalog 和发布策略前，保持 `technical-preview`，不扩大发布声明。

完整门禁与当前阶段状态见 [`docs/roadmap.md`](./docs/roadmap.md)。

4E 候选包、通过项、限制和发布判定见 [`docs/acceptance/4e-isolated-acceptance.md`](./docs/acceptance/4e-isolated-acceptance.md)。

完整迁移计划见 [`docs/migrations/0002-plan-contracts-and-core.md`](./docs/migrations/0002-plan-contracts-and-core.md)。
