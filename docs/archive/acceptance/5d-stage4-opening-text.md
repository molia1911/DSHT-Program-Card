# 5D Stage 4 开场白页验收

- 状态：Stage 4 已实现，自动化与隔离宿主验收通过
- 日期：2026-12-12
- 决策依据：[`0005`](../../decisions/0005-associated-card-opening-flow.md)
- 数据模型：[`5x-opening-page-data.md`](../architecture/5x-opening-page-data.md)
- 路线：[`roadmap-5x.md`](../roadmaps/roadmap-5x.md)

## 1. 范围

本记录验证 Page 4 的独立开场白阶段。玩家必须先在 Page 3 保存完整起始包，之后才能在 Page 4 选择或编写最终开场。

Page 4 只保存叙事入口：

- 不修改 Page 3 的人物、地点、关系和机器状态；
- 不启动目标程序式引擎；
- 不写入 MVU 变量；
- 不自动调用模型生成开场；
- 不保存未选中的另外两个候选。

## 2. 当前链路

```text
Page 3 完整起始包
  → 保存并进入 Stage 4
  → 服务端重新读取卡、来源和已完成起始包
  → 玩家选择原开场、改写或完全自定义
  → 只保存一个最终开场
  → 返回并刷新时恢复本次草稿
```

顶部阶段轨道和 Stage 3 底部“继续到开场白”使用同一刷新路径。起始包 revision 变化后，无论从哪个入口重入 Stage 4，都必须重新读取当前上下文。

## 3. 三种开场方式

| 模式 | 服务端值 | 行为 |
|---|---|---|
| 沿用卡内原开场 | `card` | 从当前分析结果选择一个原开场；正文由服务端重新读取并校验，浏览器不能伪造正文 |
| 基于原开场改写 | `rewrite` | 必须绑定一个原开场；玩家手动编辑最终正文 |
| 完全自定义 | `custom` | 不绑定原开场；玩家自行编辑正文，不受原开场结构限制 |

最多保存 `12000` 个字符。当前版本不自动生成 AI 候选，也不把未确认候选写入草稿。

## 4. 草稿边界

Stage 4 使用独立 `openingDraft`，不写入 `sceneDraft`。记录至少包含：

```text
schemaVersion
draftId
revision
cardId / cardRevision
analysisId
sourceDigest
sceneDraftRef { draftId, revision }
mode
sourceOpeningId / sourceOpeningLabel / sourceOpeningDigest
content / contentDigest
savedAt
```

服务端行为：

- `readOpeningDraft` 只接受 `gameId`、当前 `analysisId` 和受限来源 ID；
- `saveOpeningDraft` 追加预期 revision 和三种最小开场值；
- 重新执行受限分析，并比较 `analysisId`、当前绑定卡和卡 revision；
- 要求当前 `sceneDraft` 已存在，且玩家称呼、开场地点和开局情境完整；
- `card` 模式正文由服务端从当前原开场派生，不接受浏览器替代正文；
- 重新计算正文摘要，拒绝伪造摘要；
- 草稿绑定当前 `sceneDraft.draftId/revision`，起始包更新后显示需要复查，不静默沿用；
- 仓储使用独立 revision 校验，不覆盖旧草稿或并发写入。

## 5. 已验证场景

| ID | 场景 | 期望 | 证据 |
|---|---|---|---|
| 5D-P4-01 | 起始包未保存或不完整 | 不创建开场草稿，要求先补全 Page 3 | `opening-setup-gate.test.mjs` |
| 5D-P4-02 | 保存原开场 | 保存 `card` 模式、来源 ID、正文和摘要 | `opening-setup-gate.test.mjs`、`opening-session-repository.test.mjs` |
| 5D-P4-03 | 保存改写与自定义 | 模式、来源绑定和正文按服务端规则保存 | `opening-setup-gate.test.mjs` |
| 5D-P4-04 | 使用过期 opening revision | 返回 revision 冲突，不覆盖新草稿 | `opening-setup-gate.test.mjs`、`opening-session-repository.test.mjs` |
| 5D-P4-05 | 过期 analysisId 或卡 revision 变化 | 失败关闭，要求重新检测 | `opening-setup-gate.test.mjs` |
| 5D-P4-06 | 伪造正文摘要 | 仓储拒绝 | `opening-session-repository.test.mjs` |
| 5D-P4-07 | openingDraft 引用旧 sceneDraft | 仓储拒绝保存 | `opening-session-repository.test.mjs` |
| 5D-P4-08 | Page 3 保存后进入 | Stage 4 读取已保存起始包和一个最终开场草稿 | `opening-flow-view.test.mjs` |
| 5D-P4-09 | 切换三种模式 | 原开场只读；改写和自定义可编辑 | `opening-flow-view.test.mjs`、隔离宿主 |
| 5D-P4-10 | 关闭时有未保存开场 | 显示“继续编辑 / 放弃修改”，不直接关闭 | `opening-flow-view.test.mjs`、隔离宿主 |
| 5D-P4-11 | 从 Stage 3 底部重入 | 使用最新起始包 revision 读取 Stage 4 | `opening-flow-view.test.mjs` |
| 5D-P4-12 | 从顶部阶段轨道重入 | 同样使用最新起始包 revision，不复用旧上下文 | `opening-flow-view.test.mjs`、隔离宿主 |
| 5D-P4-13 | 起始包更新后重入 | 显示“开场草稿需要复查”，再次保存后清除提示 | 隔离宿主 |
| 5D-P4-14 | 浏览器刷新 | 恢复模式、正文、来源和 opening revision | 隔离宿主 |
| 5D-P4-15 | 宿主进程重启 | 重启后仍恢复同一开场草稿 | 隔离宿主 |
| 5D-P4-16 | 桌面与 390px、双主题 | 无页面横向溢出，正文和操作可读 | 隔离宿主截图验收 |

## 6. 自动化结果

完整 `npm run check` 通过：

- 10 个规则文件、10 个生产 Schema；
- `60` 个锁定生产源文件和 `3` 个入口文件；
- Node 核心测试 `549` 项；
- test-only fixture 测试 `51` 项；
- Python 契约测试 `222` 项。

## 7. 隔离宿主验收

| 字段 | 值 |
|---|---|
| 宿主 | DSH Tavern 3.6.0 / DSH 0.2.2-rc.5 / 端口 `3382` |
| 候选版本 | `dsht-program-card@0.1.0-rc.22` |
| package Digest | `sha256:0e6e06db6fc434914cce09e8441906917548ddd5d8236abea4927a2c09ceb886` |
| ZIP SHA-256 | `404904f519c178f7eaa1dfbd9b7f58c73a4b2a018c41599ff86da388ec415eb2` |
| 候选目录 | `/home/molia/AGENT/Test_Profile/DSHT-Program-Card-5D-Aurora-Artifacts-20261212/candidate-rc22` |
| 回滚 | `/home/molia/AGENT/Test_Profile/DSHT-Program-Card-5D-Aurora-Artifacts-20261212/rollback/rc21-before-rc22-20261212-130352` |
| 截图证据 | `/home/molia/AGENT/Test_Profile/DSHT-Program-Card-5D-Aurora-Artifacts-20261212/screenshots/` |

已手工验证：

- Stage 3 完整起始包保存后进入 Stage 4；
- 原开场正文以只读预览展示；
- 改写模式保存 revision 1；
- 自定义模式保存 revision 2；
- 浏览器刷新后恢复同一自定义开场；
- 宿主进程重启后恢复同一开场草稿；
- 修改起始包并重新保存后，Stage 4 显示“开场草稿需要复查”；
- 复查并再次保存后，开场草稿 revision 递增，起始包引用更新；
- 从顶部阶段轨道重入 Stage 4 时显示新的起始包 revision，不复用旧上下文；
- 有未保存改动时关闭工作台会显示确认层；
- 最终候选 `rc.22` 安装后插件 `.tavern-status.json` 为 `ok: true`；
- 桌面宽度 `1411px`、窄屏 `390px` 均满足 `innerWidth == clientWidth == scrollWidth`；
- 深海与晨雾主题下 Stage 4 的正文、辅助文字、输入框和主操作均可读；
- 390px 下阶段名称保留，阶段轨道内部滚动，页面本身没有横向溢出。

## 8. 尚未完成

- Page 5 来源与风险审核、技术阻塞和叙事提示分级；
- 场景草稿与最终开场的冻结、目标 `.dshcard` 引擎接收和 Receipt；
- 通用游玩状态前端；
- AI 候选生成、人工逐项接受和冲突提示；
- 复杂世界书卡的完整 Stage 4 视觉与交互验收。
