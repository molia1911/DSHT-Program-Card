# codex-rules 维护规则

## 仓库目的

本仓库只维护可复用的 Codex 指令和 `AGENTS.md` 模板，不包含具体业务代码。

## 编辑原则

- 模板保持通用，不写入某个项目的内部目录、域名、表名或人员信息。
- 不在模板中放真实密钥、token、cookie、私有地址和用户数据。
- 不把个人沟通偏好写进项目模板；个人偏好放在 `global/AGENTS.md`。
- 不复制长篇 README、完整代码规范或框架教程，只保留代理需要知道的内容。
- 命令必须标明是示例，使用前先检查项目实际依赖和脚本。
- 规则必须可执行、可验证，避免“写干净代码”“注意安全”这类空话。
- 前后端局部规则只写差异，不重复根模板。
- 修改模板后检查引用路径、标题和 Markdown 链接。

## 文件职责

- `global/AGENTS.md`：跨项目通用的工作方式。
- `templates/project-AGENTS.md`：项目根规则模板。
- `templates/frontend-AGENTS.md`：前端目录局部规则。
- `templates/backend-AGENTS.md`：后端目录局部规则。
- `prompts/`：给 Codex 的初始化提示词。
- `.github/PULL_REQUEST_TEMPLATE.md`：本仓库的 PR 检查项。

## 提交要求

- 一个 PR 只处理一类规则修改。
- 不提交真实项目配置和敏感信息。
- 修改规则时说明适用场景和不适用场景。
- 新增规则前先确认不会与现有规则冲突。
