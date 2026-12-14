# Opening 信息架构 v2

- 状态：方向已确认；作为 9A.1 实施依据
- 日期：2026-12-13
- 影响范围：Page 1–6 信息架构、作者开场选择、起始包、开场白、审核和恢复
- 前置记录：[`0005-associated-card-opening-flow.md`](./0005-associated-card-opening-flow.md)、[`0009-opening-presets-and-state-seeds.md`](./0009-opening-presets-and-state-seeds.md)
- 生命周期依据：[`0010-unified-lifecycle-and-authority.md`](./0010-unified-lifecycle-and-authority.md)

## 1. 决策

Opening 不再表现为六个平级 Page，而采用：

> 链式主干 + 本局装配复合节点 + 节点内部平行视图

```text
A. 来源
  A1 关联卡和选择开局方式
  A2 扫描卡片、世界书和作者开场目录
  A3 选择本局作者开场

B. 本局装配
  B1 起始包
  B2 开场白
  B3 来源、差异与冲突

C. 审核与开始
  C1 审核与冻结
  C2 Runtime 或第三方交接
```

内部可以继续保留六个兼容 stage id：

```text
mode      → A1
analysis  → A2–A3
scene     → B1
opening   → B2
review    → C1
handoff   → C2
```

B3 是 scene/opening 共享的派生视图，不新增 Repository 顶层对象。

## 2. 单一作者开场事实源

全链路必须满足：

```text
analysis.selectedOpening.presetId
  === sceneDraft.openingPresetRef.presetId
  === startingPackageDraft.openingPresetRef.presetId
  === boundOpening.openingId
```

```text
analysis.selectedOpening.contentDigest
  === assembly.openingPresetRef.contentDigest
  === boundOpening.contentDigest
```

规则：

- Page 2 是唯一作者开场选择入口；
- Page 3 只用该开场生成起始包；
- Page 4 只处理该开场的叙事呈现；
- Page 4 不再返回或展示全部开场供二次选择；
- Page 4 的 `card` 和 `rewrite` 必须从同一绑定正文起稿；
- `custom` 明确解除作者正文绑定，但不修改 Page 3 的起始包事实；
- 要更换作者开场，必须回到 A3；
- 新草稿跨源时技术阻断，旧冻结保持原样读取。

## 3. 识别时机

### 3.1 进入工作台

只做轻量 `scanOpening`：

- 确认卡片 revision 和来源范围；
- 生成作者开场目录；
- 分类封面、问询、工坊、正式叙事和中途场景；
- 计算 `presetId/contentDigest/presetDigest`；
- 显示简短预览、状态种子摘要和依赖；
- 不生成权威起始包字段；
- 不自动把默认行写入 Session Draft。

### 3.2 玩家选择作者开场

玩家确认后执行一次 `analyzeOpening`：

- 只读取被选中的受限正文；
- 匹配必要世界书条目；
- 生成这一局的起始包候选、证据、歧义和冲突；
- 输出权威 `selectedOpening` 和 `analysisId`。

### 3.3 Page 3

- 只使用选中开场的事实；
- 保存 `openingPresetRef`、`sourceDigest` 和来源证据；
- 玩家确认或修改字段；
- 不因 Page 4 的改写或自定义重新解析开场。

### 3.4 Page 4

- 只接收一个 `boundOpening`；
- 提供原开场、改写、自定义；
- 不重新显示开场目录；
- 提供“返回 Page 2 更换作者开场”；
- 正文与起始包冲突时只给提示或阻断，不静默修改 Page 3。

### 3.5 Page 5

- 重新读取同一 `openingPresetRef`、起始包和最终正文；
- 技术错误阻止冻结；
- 叙事提示不阻止，但必须可解释；
- 冻结 `开场来源 + 起始包 + 最终正文` 的同一组 Digest。

## 4. 换源流程

```text
点击更换作者开场
  → 回到 Page 2
  → 选择新的 pendingOpeningRef
  → 若已有本局草稿，调用只读 previewOpeningSwitch
  → 展示保留 / 重算 / 冲突 / 需复查
  → 玩家确认
  → 重新 analyzeOpening
  → 保存新的 openingPresetRef
  → Page 3/4 跟随同一来源
```

取消换源不写 Repository。原始选择保持不变。

## 5. 恢复规则

- `openingEntry` 返回完整 `resumeOpeningPresetRef`，不能只返回 `presetId`；
- `contentDigest` 或 `presetDigest` 变化时进入来源复查；
- 不静默使用新版正文；
- 旧 Draft 可以读取，但新冻结前必须确认：
  - 使用当前绑定开场重新起稿；
  - 或保留正文并显式改为 custom；
- 已冻结快照不因新分析追溯改写。

## 6. 服务端门禁

- `readOpeningDraft` 只返回 `boundOpening` 和必要来源，不返回全部 `analysis.openings`；
- `saveOpeningDraft` 强制校验绑定 `presetId` 和正文 Digest；
- `card/rewrite` 不得引用另一作者开场；
- 跨源的新 Opening Draft 在审核阶段是技术阻断；
- `analysisId` 不能单独作为换源依据，应以 `presetId + contentDigest + presetDigest` 判断实际来源变化；
- 未选中的其他开场正文变化，不应无理由使当前局草稿失效。

## 7. 兼容

- 保留现有 stage id、深链、dirty guard 和测试选择器；
- B1/B2/B3 暂不合并物理 Repository；
- `sceneDraft`、`startingPackageDraft` 和 `openingDraft` 继续可读；
- 旧跨源 Opening Draft 保留读取；
- 旧冻结记录不追溯改写；
- 新写入才执行单一来源约束。

## 8. 实施门禁

- 全链路只有一个作者开场选择入口；
- Page 2、Page 3、Page 4 的开启来源 Digest 一致；
- Page 4 不返回全部开场；
- 恢复路径包含完整来源引用；
- 换源有差异预览和取消路径；
- 新跨源草稿被阻断；
- 旧 v1/v2/v3 数据和冻结快照继续通过；
- 390px、键盘和 dirty guard 不回归。

详细改造位置和测试清单见 9A.1 实施记录。
