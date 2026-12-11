# DSHT Program Card

DSHT 程序式人物卡的独立后续仓库，用于重新建立产品边界、契约、实现和验证体系。

## 当前状态

> **阶段：隔离真实宿主验收基线。**
> 插件入口、GameMode、Host RPC、浏览器管理客户端、442 项 Node 核心测试和 51 项 fixture 测试已建立，3B 已在隔离 DSH 克隆中通过，3C/3D 已完成克隆与主隔离环境的旧插件退役。当前仍没有获批 production Profile，入口默认关闭并 fail closed；仓库不是可发布或可生产使用的插件。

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
schemas/          JSON Schema 等机器可验证协议
packages/         生产插件及可交付代码
fixtures/         test-only Profile、测试卡和假宿主
tests/            跨包测试与仓库级验证
scripts/          仓库级校验脚本
```

当前已包含产品边界文档、六个生产 Schema、Python 契约测试、`ordinary-life` 与脱敏后的 `journey-minimal` test-only 资产，以及 `packages/dsht-program-card/` 下的完整生产外壳、GameMode 适配、Host RPC 和浏览器管理客户端。尚无获批 production Profile，因此开启功能时仍会 fail closed。

## 验证

```bash
npm run check
```

该命令检查：

- `codex-rules@v1.0.0` 快照是否与 `rules.lock.json` 完全一致；
- 六个生产 Schema 的文件集合、摘要、Draft 标识、`$id` 和本地 `$ref` 是否合法；
- test-only Schema 的文件集合和摘要是否与独立来源锁一致；
- 生产核心源码是否与来源锁一致，且没有引用 fixtures、test-plugin 或旧身份；
- Markdown 相对链接是否有效；
- 两个 fixture 的逐文件来源与摘要模式是否合法；
- 项目文本中是否出现常见密钥模式；
- 根规则是否保留关键边界；
- 188 项 Python 契约测试、442 项 Node 核心测试和 51 项 fixture 测试是否全部通过。

仅运行 Node 侧的仓库校验可执行 `npm test`；Python 测试单独执行 `npm run test:python`。

## 隔离验收包

3A 提供仓库外生成命令，把生产源码和唯一基线 `journey-minimal` test-only Profile 组合成一个可独立加载的单插件验收包：

```bash
npm run build:acceptance -- \
  --output=/tmp/dsht-program-card-3a-acceptance \
  --force
```

该包固定使用 `dsht-program-card`、版本 `0.0.0-test.1`、`private: true` 和 `journey-fixture` Provider，并包含合成 V3 测试卡 `acceptance-card.json`。它不是生产发行版。3B 已在隔离 DSH 克隆中完成安装、入口、绑定、Profile 初始化、真实模型普通回合、刷新重入和进程重启重入验收；详见 [`docs/migrations/0003b-isolated-host-acceptance.md`](./docs/migrations/0003b-isolated-host-acceptance.md)。3C 随后归档旧插件与探针，并验证干净重启、同局重入和退役后真实模型推进；详见 [`docs/migrations/0003c-plugin-retirement.md`](./docs/migrations/0003c-plugin-retirement.md)。3D 在完整冷备份后清理主隔离 DSH，详见 [`docs/migrations/0003d-production-retirement.md`](./docs/migrations/0003d-production-retirement.md)。

## 下一步

1. 建立获批 production Profile、Catalog 与发布策略。
2. 设计旧历史 Provider 或 GameMode 引用的兼容或迁移方案。
3. 重新评估首个可发布里程碑。

完整迁移计划见 [`docs/migrations/0002-plan-contracts-and-core.md`](./docs/migrations/0002-plan-contracts-and-core.md)。
