# 4E 隔离验收与发布判定

- 验收日期：2026-12-12
- 结论：技术预览通过
- 发布等级：`technical-preview`
- `publishable`：`false`
- 正式环境：未修改

## 1. 判定摘要

通用开局第一阶段已经完成可安装、可交互、可恢复的隔离验收。插件能够从共享入口读取卡片声明，完成 Draft、审核、冻结、最小消费和 `opening_ready` Receipt，并在刷新和宿主进程重启后保留结果。

本结论只证明第一阶段技术预览可以使用，不证明：

- 已经具备持续游玩能力；
- 已有 production Profile、公开 Catalog 或正式 License；
- 已完整支持逐卡独立世界书绑定；
- 当前候选包可以直接作为 production 发行版发布。

## 2. 隔离环境

| 项目 | 值 |
|---|---|
| 宿主 | DSH Tavern 3.6.0 |
| DSH | 0.2.2-rc.5 |
| 访问端口 | `3382` |
| 环境性质 | 独立 Profile，不修改正式 `3182` 环境 |
| 验收模型 | 本地 `Gemma4-26B` 可用于后续体验测试 |

4E 的确定性验收不依赖模型输出。模型实玩与视觉、交互反馈属于技术预览体验验证，不作为候选包确定性门禁。

## 3. 候选包

| 字段 | 值 |
|---|---|
| package identity | `dsht-program-card` |
| version | `0.1.0-rc.1` |
| classification | `technical-preview` |
| publishable | `false` |
| default runtime | `declarative-opening` |
| production Profile | 无 |
| profiles included | 无 |
| source commit | `524b233117b71c65ede4429fc11b9a15bb283b2a` |
| source dirty | `true` |
| ZIP SHA-256 | `8fc7d5389239bd69ca6d9c363885be913d08e6d30b3c2cc01d12ed3da1b6d610` |
| package Digest | `sha256:93c3e7786c9563a9d61a17178ae4dda547051135b1828815132bb0a1ca8147a2` |

来源树为 dirty，说明该构件是受控验收候选，不是可追溯的正式 release 构件。正式发布前必须从干净提交重新构建并再次验收。

## 4. 完整检查

`npm run check` 通过：

| 检查 | 结果 |
|---|---|
| Codex 规则快照 | 10 个文件通过 |
| 生产 Schema | 10 个通过 |
| `journey-minimal` fixture | 7 个锁定资产通过 |
| `ordinary-life` fixture | 9 个锁定资产通过 |
| 生产包边界 | 54 个生产源文件和 3 个入口文件通过 |
| Node 核心测试 | 505 项通过 |
| fixture 测试 | 51 项通过 |
| Python 契约测试 | 222 项通过 |

## 5. 隔离宿主验收

| 场景 | 结果 |
|---|---|
| Web UI 上传候选 ZIP | 通过，安装摘要与候选包一致 |
| 刷新后入口恢复 | 通过 |
| 默认关闭 | 通过，不注册专用入口 |
| 显式启用 | 通过，设置持久化 |
| Card A 全路径 | 通过：Profile、条件字段、Draft、审核、冻结、消费和 Receipt |
| Card A 刷新恢复 | 通过 |
| Card A 进程重启恢复 | 通过，Receipt 保留 |
| Card B 世界书与条目选择 | 通过 |
| Card B Draft 恢复 | 通过 |
| Card B 卡片变化 | 通过，Draft 只读并阻止冻结 |
| Card B 世界书变化 | 通过，失败关闭 |
| 脱敏真实卡结构冒烟 | 通过 |
| 未声明真实卡入口 | 通过，中文失败关闭，无崩溃 |
| 插件卸载 | 通过，入口消失 |
| 插件重装 | 通过，刷新和重启后入口恢复 |
| 返回宿主原流程 | 通过 |

真实卡冒烟只读取结构和必要声明，没有把卡片正文、世界书正文或模型日志写入仓库。

## 6. 缺陷与修复

真实卡冒烟发现：旧卡没有 v2 开局声明时，浏览器曾暴露内部英文错误：

```text
The card does not opt in to dsht-program-card:opening
```

现已改为用户可理解的中文失败关闭：

```text
这张人物卡没有启用通用开局。请选择支持通用开局的人物卡，或返回酒馆继续原流程。
```

底层 `code` 和 `cause` 仍保留在服务端诊断中。相关运行时测试已补充，并随 505 项 Node 核心测试通过。

## 7. 已知限制

- 第一阶段只交付冻结配置和最小 Consumer Receipt，不进入持续游玩。
- 当前可靠支持宿主启用的全局独立世界书；逐卡独立世界书绑定尚未在公共插件 API 中确认。
- 包根开发入口仍保留旧 v1 运行期；候选构建使用声明式开局运行期，正式发布前必须收敛。
- 没有 production Profile、Catalog、License 和正式升级策略。
- 当前候选包的来源树为 dirty，不能作为最终正式 release 构件。
- 视觉、交互和本地模型实玩仍需产品所有者体验反馈；自动化与结构验收不能替代实际使用判断。

## 8. 后续自动化游玩测试

DSH Tavern 的 CLI 自动化游玩测试可用于下一层回归：

- `dsh-tavern play run <scenario> --check` 只校验配置、卡片和资源引用，不调用模型；
- YAML/JSON 场景可以驱动选卡开新局、发送输入、重生成、回退、配置切换和轨迹读取；
- `expect` 可断言最少字数、禁止片段、前台错误、会话状态、后台任务数量和工具调用；
- 可输出 JSON 与独立 HTML 报告，适合开局之后的服务端游玩回归；
- 测试会话使用 `test-<uuid>`，不会修改用户全局默认设置。

该能力不能替代本阶段的浏览器开局 UI 验收：

- `play new` 从宿主现有选卡开局链路开始，不能操作插件的声明式开局页面；
- `skipBrowserScripts` 会关闭需要浏览器脚本的运行期能力；
- CLI 报告不能证明 Draft、审核、冻结和 Receipt 的视觉与交互正确性。

建议采用两层测试：

1. 浏览器验收继续覆盖通用开局 UI、Draft、审核、冻结、禁用和重入；
2. CLI 自动化游玩覆盖 Receipt 之后的最小消费与真实游戏链路，并对输出做脱敏，不把完整请求、模型日志和真实卡正文提交到仓库。

当前仅完成能力评估，尚未把 `dsh-tavern play run` 接入仓库门禁。

## 9. 发布判定

第一阶段结论为 **技术预览可用**：

- 可以继续在隔离宿主进行体验测试和小范围技术试用；
- 不应标记为 production；
- 不应宣称持续游玩、逐卡独立世界书完整支持或已替代 `openingSetup v2`；
- 正式发布前必须先确定 production Profile、License、Catalog、干净构建、升级与回滚策略。
