# 已有仓库接入提示词

把下面内容发给 Codex：

```text
这是已有仓库接入任务。

请先只读检查当前仓库：

1. 目录结构
2. README 和贡献说明
3. 依赖清单和脚本
4. 现有测试、lint、类型检查和构建命令
5. Git 状态和默认分支

然后读取模板：

https://raw.githubusercontent.com/molia1911/codex-rules/main/templates/project-AGENTS.md

根据真实仓库生成根目录 AGENTS.md，只保留适用于本项目的规则。

要求：

- 不修改业务代码。
- 不复制个人沟通偏好和本机环境规则。
- 不写无法验证的命令。
- 不创建长期分支。
- 先展示草案和需要确认的 TODO，不要直接提交或推送。
```
