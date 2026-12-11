# DSHT Program Card

DSHT 程序式人物卡的独立后续仓库，用于重新建立产品边界、契约、实现和验证体系。

## 当前状态

> **阶段：仓库初始化。**
> 规则库已部署并具备自动校验；旧仓库的产品代码和权威文档尚未迁入。当前仓库不是可安装、可发布或可生产使用的插件。

旧仓库 [DSHT-Program-Card-Issue](https://github.com/molia1911/DSHT-Program-Card-Issue) 保持为历史来源，不再作为新开发的默认入口。旧仓库当前基线为 `38e03270559ef3bbd0111d37c4c8f81491044b27`。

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
schemas/          JSON Schema 等机器可验证协议
packages/         生产插件及可交付代码
fixtures/         test-only Profile、测试卡和假宿主
tests/            跨包测试与仓库级验证
scripts/          仓库级校验脚本
```

当前只建立了结构入口，不包含从旧仓库复制来的业务实现。

## 验证

```bash
npm test
```

该命令检查：

- `codex-rules@v1.0.0` 快照是否与 `rules.lock.json` 完全一致；
- Markdown 相对链接是否有效；
- 项目文本中是否出现常见密钥模式；
- 根规则是否保留关键边界。

## 下一步

1. 审查并迁移最小权威产品文档。
2. 迁移协议 Schema 与契约测试。
3. 建立生产包与 test-only fixture 的目录边界。
4. 只迁移已确认有效的运行期核心模块和测试。
5. 建立迁入来源清单和新的首个可验证里程碑。

完整迁移计划见 [`ARCHIVE_INDEX.md`](./ARCHIVE_INDEX.md) 与 [`STATUS.md`](./STATUS.md)。
