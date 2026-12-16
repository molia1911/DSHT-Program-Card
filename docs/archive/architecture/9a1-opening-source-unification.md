# 9A.1：Opening 单一事实源与三段式收口

- 日期：2026-12-14
- 状态：语义闭环已实现；基础视觉分组和 `rc.46` 细节修复已在隔离宿主验收；完整视觉优化延期到 9F
- 决策依据：[`0011-opening-information-architecture-v2.md`](../../decisions/0011-opening-information-architecture-v2.md)

## 1. 目标

9A.1 解决两个问题：

1. Page 2 与 Page 4 都可能选择作者开场，导致 Page 3 和最终正文的正文来源可能分离；
2. 六个 Page 在视觉上像六个平级步骤，Page 3 被夹在重复的开场选择之间。

实现采用“语义先收口、视觉先做最小分组”的方式，不推倒现有 Repository 和冻结数据。

## 2. 单一开场事实源

Opening Draft 上下文不再返回全部作者开场，而只返回：

```text
boundOpening:
  openingId
  label
  content
  contentDigest
  presetDigest
```

规则：

- Page 2 是唯一作者开场选择入口；
- Page 3 使用 `openingPresetRef` 解析本局事实；
- Page 4 只使用 `boundOpening`；
- Page 4 的 `card` 和 `rewrite` 必须引用同一 `presetId + contentDigest`；
- `custom` 不依赖作者开场，也不修改 Page 3；
- Page 4 更换作者开场必须返回 Page 2；
- 新草稿跨源时在审核阶段技术阻断；
- 旧冻结记录不被追溯改写。

服务端在保存 Opening Draft 时再次校验绑定来源和正文 Digest，浏览器不能通过旧上下文拼接另一段作者开场。

## 3. 恢复

`openingEntry` 新增：

```text
resumeOpeningPresetRef:
  presetId
  contentDigest
  presetDigest
```

客户端恢复时同时携带 `presetId + contentDigest` 重新分析。旧的 `resumeOpeningPresetId` 继续保留兼容，但不再作为完整恢复依据。

## 4. 三段式信息架构

内部六个 stage id 保持不变：

```text
mode / analysis / scene / opening / review / handoff
```

显示层收口为：

```text
来源
  A1 入口与方式
  A2–A3 资料与开场

装配
  B1 起始包
  B2 开场白

审核
  C1 审核
  C2 开始与交接
```

当前 `B3 来源、差异与冲突` 作为后续共享视图，不新增顶层 Repository 对象。

## 5. 客户端变化

- Page 4 删除全部作者开场单选列表；
- Page 4 新增只读“本局绑定开场”卡片；
- 无绑定开场时提示返回 Page 2；
- `card/rewrite` 只从绑定正文起稿；
- 旧跨源草稿显示警示，不静默套用；
- 顶部阶段条按“来源 / 装配 / 审核”分组；
- 窄屏阶段条只在自身轨道内横向滚动，不造成页面级横向溢出。

## 6. 测试

- `opening-flow-view.test.mjs`：29 项通过；
- `opening-setup-gate.test.mjs`：32 项通过；
- `opening-review.test.mjs` 与 `opening-package-review.test.mjs`：全部通过；
- 包内 Node 核心测试：656 项通过；
- 完整 `npm run check`：通过。

新增覆盖：

- Opening 上下文没有 `openings` 数组；
- Page 4 只显示一个绑定开场；
- Page 4 不再提供第二套作者开场选择；
- `resumeOpeningPresetRef` 带完整 Digest；
- 跨源 card/rewrite 被服务端拒绝；
- 旧跨源草稿不静默进入审核；
- 三段式阶段条和 A1/B1/C1 标识。

## 7. 隔离宿主验收

`dsht-program-card@0.1.0-rc.46` 已由宿主 ZIP 安装器装入隔离 DSH `3382` 并重启。

- Package Digest：`sha256:0f8f0d24d1b7adb32b1988e5b62bbc4412f47a8711f2f0615479dba6d873588e`
- ZIP SHA-256：`d4c0f8e716918d550c6334593f48e320f61d60fe86260e40a271fda0df90e0f3`

实际检查：

- Page 2 显示 54 个作者开场，仍可执行搜索与筛选；
- Page 3 显示绑定的第 7 段开场；
- Page 4 显示“1 个本局绑定开场”和单个只读绑定卡片；
- Page 4 不再出现全部开场单选列表；
- 三段式阶段条显示“来源 / 装配 / 审核”和 A1、A2–A3、B1、B2、C1、C2；
- 阶段条改为两行布局，避免与身份区和右侧操作区重叠；
- Page 4 的绑定开场卡只保留来源摘要，完整正文只在 Opening Text 区出现一次；
- Page 4 绑定标题压缩为单行短标签，不再因作者开场长标题形成视觉重复；
- 多字符阶段编号 `A2–A3` 使用自适应胶囊宽度，不再溢出；
- A2–A3 标题栏右侧只显示“已选”，不再把长开场标题挤入细长横条；
- 开场列表和详情使用同一高度，各自内部滚动；
- Stage 2 的证据卡使用整行网格，不再留下空白网格位；
- 切换到“完全自定义”会清空作者开场正文并断开来源，前两种模式仍绑定 Page 2 来源；
- Page 3 的资料或开场变化会同步未被人工修改的来源字段，人工修改值保留；
- 相对日期和一天时段会组合为“今晚”等更具体候选；
- 卡片明确出现玩家身份线索时，可生成“角色短语”候选；
- 在场但没有初始关系的人物会显示“补充关系”入口，不强迫生成关系；
- 390px 下 `innerWidth=390`、`documentWidth=390`、`bodyWidth=390`；
- 阶段条自身可横向滚动，但不会把页面撑宽。

## 8. 尚未完成

- Page 2 的轻量 `scanOpening` 和 Page 2→3 换源差异预览仍属于后续优化；
- B3 来源/差异/冲突共享视图尚未实体化；
- 完整视觉密度、颜色、阶段条分组方式和移动端呈现仍待玩家实际体验反馈；
- 当前不把数据库/Repository 物理对象合并为新的 Assembly 对象。
