# 5D Page 3 场景起始包与草稿验收

- 状态：Page 3 场景草稿已实现，自动化与隔离宿主验收通过；Page 4 已作为独立阶段接续
- 日期：2026-12-12
- 现行页面入口：本记录继续作为 Page 3 服务端契约与草稿持久化基线；连续工作台视觉和交互以 [`5d-continuous-opening-workspace.md`](./5d-continuous-opening-workspace.md) 为准
- 决策依据：[`0005`](../../decisions/0005-associated-card-opening-flow.md)
- 数据模型：[`5x-opening-page-data.md`](../architecture/5x-opening-page-data.md)
- 路线：[`roadmap-5x.md`](../roadmaps/roadmap-5x.md)

## 1. 范围

本记录验证 5D 的第二段：玩家从 Page 2 继续进入 Page 3，填写场景开局所需的最小人物、地点、情境和关系，并把结果保存为与当前卡 revision、分析结果和来源摘要绑定的本局草稿。

Page 3 不处理开场白，不启动目标引擎，不创建第二套人物卡或世界书目录，也不把未验证的程序变量显示为已生效。

## 2. 当前链路

```text
Page 2 检测结果
  → 继续配置场景起始包
  → Page 3 读取本局已有场景草稿
  → 服务端重新读取当前卡和选定来源
  → 校验 analysisId、卡 revision 和来源摘要
  → 玩家填写最小场景槽位
  → 保存本局场景草稿
  → 刷新、重启或重入后恢复同一草稿
```

Page 2 与 Page 3 共用同一个全页覆层。返回 Page 2 不会取消本局场景选择，也不会创建 Opening Session。

## 3. 最小槽位

```text
protagonist.displayName    必填
protagonist.identity       可选
scene.location             必填
scene.time                 可选
scene.situation            必填，只写状态摘要
cast.present[]             可空
relationships[]            可选
```

Page 3 不提供程序变量编辑。当前普通卡或尚未证明支持扩展变量的目标卡只显示风险说明，不生成虚构字段。

## 4. 服务端边界

`opening-settings` 新增两个窄操作：

- `readSceneDraft`：只接受 `gameId` 和受限 `selectedSourceIds`；
- `saveSceneDraft`：只接受 `gameId`、当前 `analysisId`、受限 `selectedSourceIds`、预期草稿 revision 和最小槽位值。

服务端行为：

- 重新解析当前宿主绑定卡，不接受浏览器提交卡正文、revision、证据或 AI 状态；
- 重新执行受限来源分析，并比较当前 `analysisId`；
- 要求本局已有 `scene` 开局决定，且决定绑定的卡 revision 与当前卡一致；
- 只保存短来源引用、条目摘要和玩家确认值，不复制世界书正文；
- 首次保存从 revision 1 开始，后续保存进行乐观 revision 校验；
- 旧信封自动补 `sceneDraft: null`，不影响既有 Opening Session、Draft、Snapshot 或 Receipt。

## 5. 已验证场景

| ID | 场景 | 期望 | 自动化证据 |
|---|---|---|---|
| 5D-P3-01 | 无旧草稿 | 返回空草稿而不写入默认值 | `opening-setup-gate.test.mjs` |
| 5D-P3-02 | 保存最小场景值 | 保存 revision 1，并绑定 analysisId、卡 revision 和来源摘要 | `opening-setup-gate.test.mjs`、`opening-session-repository.test.mjs` |
| 5D-P3-03 | 再次保存 | revision 增加，旧 expectedRevision 被拒绝 | `opening-setup-gate.test.mjs`、`opening-session-repository.test.mjs` |
| 5D-P3-04 | 浏览器提交过期 analysisId | 失败关闭，不覆盖草稿 | `opening-setup-gate.test.mjs` |
| 5D-P3-04b | Page 3 读取使用过期 analysisId | 返回 stale，要求回到 Page 2 重新检测 | `opening-setup-gate.test.mjs`、`opening-scene-view.test.mjs` |
| 5D-P3-05 | 卡片 revision 变化 | 旧决定或旧草稿不能继续保存 | `opening-setup-gate.test.mjs` |
| 5D-P3-06 | 注入程序变量字段 | 场景值 schema 拒绝未知字段 | `opening-setup-gate.test.mjs`、`opening-session-repository.test.mjs` |
| 5D-P3-07 | 旧草稿来源变化 | 返回 staleReason，仍允许玩家基于当前检测重新保存 | `opening-scene-view.test.mjs` |
| 5D-P3-08 | 页面内编辑 | 只提交人物、地点、时间、情境、在场人物和关系 | `opening-scene-view.test.mjs` |
| 5D-P3-09 | 必填不完整 | 允许保存草稿，“下一阶段”保持禁用 | `opening-scene-view.test.mjs` |
| 5D-P3-10 | 开场白 | Page 3 不出现开场白编辑控件 | `opening-scene-view.test.mjs` |
| 5D-P3-11 | Page 2 继续 | 在同一覆层进入 Page 3，不关闭覆层 | `opening-analysis-view.test.mjs` |
| 5D-P3-12 | 浏览器刷新 | 重入后恢复 revision 1 和全部字段 | 隔离宿主手工验收 |
| 5D-P3-13 | 宿主进程重启 | 重启后重入仍恢复同一草稿 | 隔离宿主手工验收 |

## 6. 隔离宿主验收

| 字段 | 值 |
|---|---|
| 宿主 | DSH Tavern 3.6.0 / DSH 0.2.2-rc.5 / 端口 `3382` |
| 候选版本 | `dsht-program-card@0.1.0-rc.9` |
| package Digest | `sha256:717a44d6f9cc4752f0d276acdc7d23a6098a9ad95c2767b6fe1a27aa36a9f253` |
| ZIP SHA-256 | `be4c7caf57249e2411f12b5ca8066a5632072858f32a02c3e5fd492db728154f` |
| 候选目录 | `/home/molia/AGENT/Test_Profile/DSHT-Program-Card-5D-Page3-Artifacts-20261212/candidate-rc9` |
| 回滚 | `/home/molia/AGENT/Test_Profile/DSHT-Program-Card-5D-Page3-Artifacts-20261212/rollback/rc8-before-rc9-20261212-094713` |

已手工验证：

- 从“继续场景开局”进入 Page 2，再进入 Page 3；
- 填写玩家称呼、地点、时间和情境后保存为 revision 1；
- 浏览器刷新后重新进入 Page 3，字段与 revision 1 完整恢复；
- 宿主进程重启后再次进入 Page 3，字段与 revision 1 仍完整恢复；
- 再次保存后 revision 从 1 增加到 2，旧草稿没有被覆盖；
- 该次验收时页面显示“下一阶段：开场白（待接通）”，没有提前出现开场白编辑器；Page 4 后续已单独实现并接入；
- 当前卡显示“未证明支持程序式变量”，没有生成或写入虚假引擎字段；
- 插件 `.tavern-status.json` 为 `ok: true`。

## 7. 尚未完成

- Page 5 来源与风险审核、技术阻塞和冻结；
- 目标 `.dshcard` 引擎的受支持初始化与程序变量写入；
- Receipt 读回和通用游玩前端；
- 沙盘开局扩展。
