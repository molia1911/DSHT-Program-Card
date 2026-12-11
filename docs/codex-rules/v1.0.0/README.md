# Codex 规则库

这个仓库集中存放 ChatGPT/Codex 客户端的通用指令，以及前端、后端项目可复用的 `AGENTS.md` 模板。

## 先说结论

- Codex **不会自动读取**本仓库。
- 真正生效的，是复制到客户端或项目里的文件。
- 本仓库是“规则模板库”，不是远程自动加载器。
- 每个项目保留一份自己的 `AGENTS.md`，以后不用再复制聊天内容。

## 文件放哪里

| 文件 | 用途 | 放到哪里 |
|---|---|---|
| `global/AGENTS.md` | 通用工作方式 | Codex 客户端的“Codex”编辑框，或本机 `~/.codex/AGENTS.md` |
| `templates/project-AGENTS.md` | 项目总规则 | GitHub 仓库根目录 `AGENTS.md` |
| `templates/frontend-AGENTS.md` | 前端局部规则 | `apps/web/AGENTS.md` 或其他前端目录 |
| `templates/backend-AGENTS.md` | 后端局部规则 | `services/api/AGENTS.md` 或其他后端目录 |
| `prompts/new-project.md` | 新项目初始化提示词 | 直接发给 Codex |
| `prompts/adopt-existing-repo.md` | 已有仓库接入提示词 | 直接发给 Codex |

## 最简单的使用方式

### 1. 客户端

打开 Codex 客户端的自定义指令，把 `global/AGENTS.md` 的内容放进去。

它负责所有对话通用的部分：

- 默认中文
- 工作方式
- 验证要求
- Git 安全
- 前后端通用约定

### 2. 新项目

把 `templates/project-AGENTS.md` 复制到新仓库根目录，改名为 `AGENTS.md`。

然后让 Codex 根据仓库实际结构补全：

- 技术栈
- 启动、测试、构建命令
- 目录职责
- 前端和后端边界

### 3. 已有项目

把 `prompts/adopt-existing-repo.md` 发给 Codex，让它先分析仓库，再生成项目级 `AGENTS.md`。

不要直接把本仓库的模板当成项目规则使用，模板里的 `[占位]` 必须替换。

### 4. 前后端拆分

只有仓库确实有独立的前端和后端目录时，才使用：

```text
apps/web/AGENTS.md
services/api/AGENTS.md
```

子文件只写局部差异，不重复根目录规则。

## 关于远程引用

可以在客户端指令里写：

```text
开始任务前先读取某个 GitHub 规则链接。
```

但这是“让 Codex 主动去读”，不是自动导入。网络失败、私有仓库权限不足时都会读不到。

所以默认方案是：

```text
本仓库保存模板
    ↓ 复制一次
项目里保存本地 AGENTS.md
    ↓
Codex 自动读取本地文件
```

不要把“每次访问远程规则”写进全局指令，否则普通聊天也会做不必要的网络操作。

## 规则怎么更新

- 本仓库的规则修改通过提交和 PR 进行。
- 使用版本标签记录稳定版本，例如 `v1.0.0`。
- 项目里的 `AGENTS.md` 是本地副本，需要时再同步。
- 不需要给每个项目创建 Fork。
- 不需要给每条规则创建长期分支。

## 参考来源

- [OpenAI Codex AGENTS.md 文档](https://learn.chatgpt.com/docs/agent-configuration/agents-md)
- [Microsoft VS Code](https://github.com/microsoft/vscode/blob/main/AGENTS.md)
- [PostHog](https://github.com/PostHog/posthog/blob/master/AGENTS.md)
- [Supabase](https://github.com/supabase/supabase/blob/master/AGENTS.md)
- [tRPC](https://github.com/trpc/trpc/blob/main/AGENTS.md)
- [TanStack Query](https://github.com/TanStack/query/blob/main/AGENTS.md)
- [Svelte](https://github.com/sveltejs/svelte/blob/main/AGENTS.md)

这些仓库的共同点是：写清楚命令、目录、边界、验证和 PR 要求，而不是堆砌空泛的风格口号。
