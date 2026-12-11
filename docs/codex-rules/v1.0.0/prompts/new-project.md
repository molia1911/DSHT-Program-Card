# 新项目初始化提示词

把下面内容发给 Codex：

```text
这是新项目初始化任务。

请先读取当前仓库的结构、README、依赖清单和现有脚本，再读取以下模板：

https://raw.githubusercontent.com/molia1911/codex-rules/main/templates/project-AGENTS.md
https://raw.githubusercontent.com/molia1911/codex-rules/main/templates/frontend-AGENTS.md
https://raw.githubusercontent.com/molia1911/codex-rules/main/templates/backend-AGENTS.md

根据当前项目实际情况，生成：

1. 根目录 AGENTS.md
2. 如果存在独立前端目录，生成对应 AGENTS.md
3. 如果存在独立后端目录，生成对应 AGENTS.md

要求：

- 只写当前项目真实存在的目录、命令和限制。
- 无法确认的命令保留 TODO，不要猜测。
- 不复制个人沟通偏好和本机环境规则。
- 不创建 Fork，不创建长期分支。
- 先输出计划和将要创建的文件，等待确认后再写入。
```
