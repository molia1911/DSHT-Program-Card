# 9A / 9A.1 验收记录

- 日期：2026-12-14
- 候选：`dsht-program-card@0.1.0-rc.46`
- 结论：9A 生命周期契约与 9A.1 单一开场事实源通过；完整视觉优化延期到 9F

## 1. 9A 生命周期契约

已落盘并校验：

- `0010-unified-lifecycle-and-authority.md`
- `0011-opening-information-architecture-v2.md`
- `0012-release-storage-and-reference-safety.md`
- `program-lifecycle-v1.md`
- 八份 Program Lifecycle v1 Schema，包含 ReleaseTombstone 和 ReleaseUsageRef
- 33 项 Python 生命周期契约测试

关键门禁：

- Program Model、Build、Release、Binding、Session 分层；
- Release 不可原地修改；
- Session 锁定精确 Release；
- 旧 Session 不因 Binding 变化自动升级；
- Release 物理删除前必须有引用账本和 Tombstone；
- 无完整覆盖和活引用证明时，不开放物理删除。

## 2. 9A.1 单一开场事实源

- A2–A3 是唯一作者开场选择入口；
- B2 只接收 `boundOpening`，不再返回全部作者开场；
- `card` 和 `rewrite` 必须引用同一 `presetId + contentDigest`；
- `custom` 不引用作者开场，也不修改 B1 起始包事实；
- 跨源草稿在服务端和 C1 审核阶段失败关闭；
- 旧冻结记录不被追溯改写；
- 恢复携带完整 `resumeOpeningPresetRef`。

## 3. rc.46 页面验收

已在实际隔离 DSH `3382` 检查：

- 顶部阶段条为“来源 / 装配 / 审核”两行分组；
- `A2–A3` 多字符编号自适应宽度；
- A2–A3 标题栏只显示“已选”，左侧标题恢复合理宽度；
- 开场目录与详情等高，各自滚动；
- Stage 2 证据卡填满整行，不再留下空网格；
- B2 绑定开场只保留短标题和 Digest，完整正文只在 Opening Text 出现一次；
- 切换到“完全自定义”后正文为 0 字，来源为空；
- 刷新后起始包和开场草稿仍可恢复；
- 390px 无页面级横向溢出。

## 4. 验证

- Node 核心测试：656 项通过
- fixture 测试：51 项通过
- Python 契约测试：262 项通过
- 生产 Schema：21 个
- 生产边界：70 个源文件、3 个入口文件

## 5. 延期项

- A2–A3 的轻量 `scanOpening` 和换源差异预览；
- B3 来源、差异与冲突共享视图；
- 完整视觉密度、颜色和移动端体验；
- 9B 最小 Studio、9C 薄 Runtime、9D 真实卡首尾闭环。
