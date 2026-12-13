# 7G 隔离验收与技术预览候选

- 状态：通过；真实 Gemma 长响应取消已验证，活动会话删除由宿主安全拒绝
- 日期：2026-12-13
- 前置：[`7f-lifecycle-cleanup.md`](./7f-lifecycle-cleanup.md)

## 1. 候选包

| 项目 | 结果 |
|---|---|
| Package | `dsht-program-card@0.1.0-rc.28` |
| 分类 | `technical-preview` |
| Publishable | `false` |
| Package Digest | `sha256:3276d1186f91c113a1adaef81765b2e7a01157cc5707bfbfc525b8552c793eca` |
| ZIP SHA-256 | `123e9af09c3fb6af98b1e0e2218c05714cbf443fd1f63e010ac49ec697fc2e54` |

产物位于仓库外的：

```text
/home/molia/AGENT/Test_Profile/DSHT-Program-Card-7F-Artifacts-20261213
```

候选包通过隔离宿主插件页上传安装，宿主提示重启后生效。重启完成后，插件管理页显示 `0.1.0-rc.28 / 已启用`，`.tavern-status.json` 为 `ok: true`。

## 2. 环境

| 项目 | 值 |
|---|---|
| 宿主 | DSH Tavern 3.6.0 / DSH 0.2.2-rc.5 |
| 隔离目录 | `/home/molia/AGENT/Test_Profile/Dsht-Program-Card-4E-20261211` |
| 地址 | `http://127.0.0.1:3382/` |
| 最终进程 | PID `108121` |
| 安装前备份 | `backups/dsht-program-card-rc27-20261213-050015` |
| 本地模型 | `gemma26b-local`，`127.0.0.1:8190`，Gemma4-26B GGUF |

## 3. 验收矩阵

| ID | 场景 | 实测结果 | 证据 |
|---|---|---|---|
| 7G-01 | 候选包安装与加载 | 通过 | 插件版本 `rc.28`，状态 `ok: true` |
| 7G-02 | 取消关联确认 | 通过 | 首次点击只展开说明；“保留关联”不产生写入 |
| 7G-03 | 取消关联后原生返回 | 通过 | 产品二入口消失，当前正文和输入区继续可用 |
| 7G-04 | 草稿提醒 | 通过 | 状态页显示“起始包草稿已保留”和三项操作 |
| 7G-05 | 查看保留数据 | 通过 | 打开“通用开局”管理页 |
| 7G-06 | 关闭提醒 | 通过 | 刷新后提醒仍关闭，产品二入口仍按未关联状态隐藏 |
| 7G-07 | 重新关联 | 通过 | 提醒清空，入口恢复，Stage 2 检测和既有草稿仍可继续 |
| 7G-08 | 归档与恢复 | 通过 | 归档、恢复前后插件数据文件 `sha256:eebe6d...c42dbb`、mtime 和 revision 3 完全一致 |
| 7G-09 | 彻底删除对局 | 通过 | 宿主 chat 目录、索引和产品二 plugin-data 均删除；人物卡保留 |
| 7G-10 | 删除后刷新与重启 | 通过 | 删除记录、chat 目录和 plugin-data 没有复活；插件继续为 `ok: true` |
| 7G-11 | 删除人物卡 | 通过并确认宿主语义 | 宿主删卡只删除卡片文件；对局仍在历史中，需再彻底删除对局才触发产品二清理 |
| 7G-12 | 批量彻底删除 | 通过 | 删卡后的临时对局批量删除成功，对应 plugin-data 被移除 |
| 7G-13 | 390px 窄屏 | 通过 | 宿主、管理页和提醒条页面 `scrollWidth = clientWidth = 390` |
| 7G-14 | 重启持久性 | 通过 | 重启后入口恢复，`rc.28` 正常加载，临时删除记录未复活 |
| 7G-15 | 真实长响应取消与迟到写入 | 通过 | Gemma 实际运行 `62,362 ms`，取消后宿主标记 `MODEL_STREAM_ABORTED`；等待 `221 s` 后草稿和候选集均未变化 |

## 4. 归档证据

归档目标为临时对局 `chat-mxlj39qj-chnfu4`。归档前的产品二数据：

```text
repositoryRevision: 3
openingDecision.mode: scene
sceneDraft.revision: 1
file sha256: eebe6d64043e4649fb6ed7ab07d109ace3f438c5137ce83deddecbc4cfc42dbb
mtime: 2026-12-12 23:35:23.781 -0800
```

宿主完成“归档所选”和“恢复所选”后，上述文件字节、mtime 和 revision 均未变化。归档没有被误当成删除。

## 5. 删除证据

同一对局彻底删除后：

- `chats/chat-mxlj39qj-chnfu4` 不存在；
- `index.json` 不再包含该 chat；
- `plugin-data/977d2d54...081afb4.json` 不存在；
- `4E Card A - Arrival.json` 人物卡仍存在；
- 刷新和宿主重启后没有重新创建 chat 或 plugin-data。

另创建 `Lifecycle Delete Test` 副本卡和临时对局：

1. 关联该卡并进入“编排场景起始包”，生成 `unlinkReminder = null` 的 scene decision；
2. 宿主删除卡片文件成功；
3. 宿主保留其历史对局，没有自动触发 `onGameRemoved`；
4. 在“游玩历史”中批量彻底删除该对局后，chat 目录和 plugin-data 均被移除；
5. `4E Card A / 4E Card B / 猎笼计划 0.9` 三张基线卡保持不变。

这说明产品二遵循宿主的“删卡不等于删对局”语义；真正的单局数据清理发生在宿主彻底删除对局时。

## 6. 真实长响应与活动会话删除

### 真实请求

临时对局 `chat-mxlvtx3g-bmu2j9` 发起 4 个残差槽位请求：

```text
provider: gemma26b-local
endpoint: http://127.0.0.1:8190/v1
request: mxlvvens-29389ff8-de47-44cd-bb6e-1ee90cef9ce8
firstOutputAt: 13:32:31.969Z
completedAt: 13:33:32.690Z
durationMs: 62362
status: interrupted
interruption: MODEL_STREAM_ABORTED
```

取消按钮触发后，页面约 `372 ms` 恢复空闲。请求结果只记录未完成的部分文本，没有生成候选集。

取消完成后继续等待 `221 s`，再次核对：

- plugin-data 文件仍为 `sha256:110f1bda...fefad2e`；
- `mtime` 仍为 `2026-12-13T13:32:21.922Z`；
- `repositoryRevision` 仍为 `3`；
- `aiCandidates` 仍为 `null`；
- `sceneDraft.revision` 仍为 `1`。

因此真实长响应的迟到结果没有写回草稿或候选集。

### 宿主并发边界

在同一个请求仍在运行时，从另一个标签页尝试彻底删除对局，宿主明确拒绝：

```text
workspace/session-active
cannot archive session '...': the session is active (subagent)
```

宿主不允许删除带活动子代理的会话。取消请求后再次彻底删除成功，chat 目录、索引、plugin-data 和 model-request 目录均被移除。

因此本轮实机验证的是：

- 真实模型长响应可以通过现有取消路径中止；
- 迟到输出不会写回；
- 宿主禁止“活动子代理仍在运行时直接删局”。

`onGameRemoved` 期间取消在途任务的边界继续由 7F 自动化测试覆盖；不能绕过宿主保护直接制造活动会话删除。

## 7. 结论

`rc.28` 是第一个包含 7D–7F 用户可操作能力的隔离技术预览包。解除关联、提醒、重新关联、归档、彻底删除、删卡后的对局清理、390px、重启持久性和真实 Gemma 长响应取消均通过实机验收。

它仍不是生产发行版：

- 没有真实 `.dshcard` Target Capability 和适配器；
- 没有真实目标引擎读回闭环；
- 没有 production Profile、Catalog、License 和正式升级策略；
- Page 6 在无适配器时继续失败关闭。
