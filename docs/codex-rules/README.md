# Codex 规则部署

## 当前版本

本仓库部署了 `molia1911/codex-rules@v1.0.0`，来源提交为 `ea8adecfbb532f4366a3de524b77f480c13b3ea0`。

目录关系：

- 根 [`AGENTS.md`](../../AGENTS.md)：本项目真实生效的规则。
- `v1.0.0/`：上游规则的不可变快照，用于审计和后续升级。
- [`rules.lock.json`](../../rules.lock.json)：记录来源、版本和每个文件的 SHA-256。
- [`scripts/validate-rules.mjs`](../../scripts/validate-rules.mjs)：校验快照未被修改并检查项目文本。

## 部署原则

Codex 不会自动读取远程规则仓库。将规则放入本仓库不会自动改变客户端行为；根 `AGENTS.md` 才是仓库级规则入口。

规则库中的 `global/AGENTS.md` 是跨项目个人规则模板，应部署到 Codex 客户端或本机 `~/.codex/AGENTS.md`。项目规则不得复制个人沟通偏好。

## 升级流程

1. 在 `codex-rules` 合并规则变更并创建新 Tag。
2. 在本仓库新增 `docs/codex-rules/<version>/` 快照，不覆盖旧目录。
3. 重新生成 `rules.lock.json` 中对应版本的来源和文件摘要。
4. 仅在项目适用范围实际变化时修改根 `AGENTS.md`。
5. 运行 `npm test`。
6. 在 `CHANGELOG.md` 记录规则版本升级和项目规则变化。

不要在快照内直接修改文件，否则自动校验会失败。
