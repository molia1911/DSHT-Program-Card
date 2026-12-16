# 5D 连续开局工作台视觉与交互验收

- 状态：本记录验证 Page 1–4 连续工作台基线（`rc.22`）；Page 5 和 Page 6 unavailable 后续已由 `rc.24` 的 6D–6E 验收覆盖；最终视觉体验仍待产品所有者反馈
- 日期：2026-12-12
- 决策依据：[`0005`](../../decisions/0005-associated-card-opening-flow.md)
- 数据模型：[`5x-opening-page-data.md`](../architecture/5x-opening-page-data.md)
- 路线：[`roadmap-5x.md`](../roadmaps/roadmap-5x.md)

## 1. 范围

本记录验证开局入口是否从“多个测试式页面”收口为一个连续工作台：

```text
当前人物卡
  → Stage 1 开局方式
  → Stage 2 世界与资料检测
  → Stage 3 场景起始包
  → Stage 4 开场白
  → Stage 5 审核（后续由 6D 接通）
  → Stage 6 交接（后续由 6E 接通）
```

Stage 1–5 始终位于同一外壳内，按阶段递进并允许返回。Stage 2–4 返回后不得丢失已加载的检测结果或当前草稿编辑状态。

本记录只证明 5D 基线，不证明目标引擎真实接收和通用游玩前端。Page 4 的独立数据边界见 [`5d-stage4-opening-text.md`](./5d-stage4-opening-text.md)；Page 5/6 的后续状态见 [`6d-opening-review-freeze.md`](./6d-opening-review-freeze.md) 和 [`6e-engine-handoff.md`](./6e-engine-handoff.md)。

## 2. 视觉与交互约束

- 使用全屏应用式故事工作台，而不是测试工具表单或杂志式排版；
- 顶部持续显示人物卡身份与五阶段轨道；
- 默认使用“深海极光玻璃”，并提供“晨雾极光玻璃”浅色主题；主题选择在刷新后保持；
- 极光或渐变必须先为玻璃提供可感知的承载色，不使用无背景的灰色玻璃盒；
- 玻璃只在页面级容器和内容卡上使用，不嵌套玻璃，也不叠加多层高成本模糊；
- 阶段标题、说明、结论和操作有明确主次层级；
- 桌面标题限制在约 `30–40px`，390px 窄屏限制在约 `28–34px`；
- Stage 2 先呈现世界风格与证据，再呈现受限资料来源；
- Stage 3 先呈现起始包实时摘要，再编辑人物、场景和关系；
- Stage 3 使用注册式分节：节头显示完成状态和实时摘要，节体可独立折叠；
- 默认展开第一个缺失必填节，允许多节同时展开；折叠状态不写入服务器草稿；
- 操作按钮只在当前阶段末尾出现，不使用并列测试面板；
- 桌面与窄屏都不得出现页面横向溢出；390px 的阶段轨道保留名称并允许内部横向滚动；
- 不支持 `backdrop-filter` 时回退为不透明表面；减弱动效时不播放极光漂移；
- 视觉可以替换，但不得改变服务端草稿契约和阶段职责。

## 3. 已验证场景

| ID | 场景 | 期望 | 证据 |
|---|---|---|---|
| 5D-UI-01 | 进入已关联卡开局入口 | 打开连续工作台，不直接启动游戏 | `opening-setup-gate-view.test.mjs` |
| 5D-UI-02 | Stage 1 选择场景开局 | 保存本局决定并进入 Stage 2 | `opening-flow-view.test.mjs` |
| 5D-UI-03 | Stage 2 继续 | 进入同一外壳中的 Stage 3 | `opening-flow-view.test.mjs` |
| 5D-UI-04 | Stage 3 返回 Stage 2 | Stage 2 结果保持挂载，不重新读取卡片 | `opening-flow-view.test.mjs` |
| 5D-UI-05 | 通过顶部阶段轨道返回 Stage 3 | 复用当前编辑状态，不重复读取草稿 | `opening-flow-view.test.mjs` |
| 5D-UI-06 | Stage 3 修改字段 | 实时摘要同步显示人物、时间、地点和情境 | `opening-flow-view.test.mjs` |
| 5D-UI-07 | 保存起始包 | 使用既有 `saveSceneDraft` 契约并显示 revision | `opening-flow-view.test.mjs` |
| 5D-UI-08 | 有未保存修改时关闭 | 不直接关闭；显示“继续编辑 / 放弃修改”确认 | `opening-flow-view.test.mjs`、隔离宿主 |
| 5D-UI-09 | 有未保存修改时离开 Stage 3 | 返回或切换阶段前确认，不静默丢弃 | `opening-flow-view.test.mjs` |
| 5D-UI-10 | 放弃修改后重入 | 恢复服务器上次保存的草稿，不保留浏览器临时值 | 隔离宿主 |
| 5D-UI-11 | 双主题切换 | 深海/晨雾可切换，阶段和草稿不被重置 | `opening-flow-view.test.mjs`、隔离宿主 |
| 5D-UI-12 | 主题刷新保持 | 刷新后恢复上次选择，不覆盖服务器草稿 | `opening-flow-view.test.mjs`、隔离宿主 |
| 5D-UI-13 | 极光承载玻璃 | 极光先存在，玻璃卡可感知背景色而非灰色空盒 | 隔离宿主截图验收 |
| 5D-UI-14 | 品牌强调色与错误色 | 冰蓝到暮紫用于主操作，红色只表达错误 | 实机视觉与取色验收 |
| 5D-UI-15 | 双主题可读性 | 两套主题的正文、辅助文字、主按钮和错误状态均清晰 | 实机视觉验收 |
| 5D-UI-16 | 无模糊能力回退 | 没有 `backdrop-filter` 时使用不透明可读表面 | 样式门禁 |
| 5D-UI-17 | 确认层键盘路径 | 焦点进入确认层，Tab 不逃逸，Escape 只关闭确认层并归还焦点 | `opening-flow-view.test.mjs`、隔离宿主 |
| 5D-UI-18 | 点击热区 | 按钮、摘要和阶段轨道均不小于 `44×44px` | 隔离宿主尺寸验收 |
| 5D-UI-19 | Stage 4 已接通 | 独立处理原开场、改写和自定义，不修改 Stage 3 状态；Stage 5 仍显示待接通 | `opening-flow-view.test.mjs`、隔离宿主 |
| 5D-UI-20 | 390px 窄屏 | 表单单列、阶段名称可见、阶段轨道内部横向滚动、页面无横向溢出 | 隔离宿主视口验收 |
| 5D-UI-21 | 减弱动效 | 极光漂移和阶段进入动画停止，功能与状态仍完整 | 样式门禁 |
| 5D-UI-22 | Stage 3 注册式分节 | 人物、场景、关系由节定义渲染，不在页面中重复硬编码 | `opening-flow-view.test.mjs` |
| 5D-UI-23 | 分节状态与摘要 | 节头持续显示完成状态和当前值摘要，收起后仍可浏览 | `opening-flow-view.test.mjs`、隔离宿主 |
| 5D-UI-24 | 独立展开 | 多节可同时展开；收起不影响草稿、revision 或未保存状态 | `opening-flow-view.test.mjs`、隔离宿主 |
| 5D-UI-25 | 分节状态恢复 | 默认打开首个缺失必填节；返回 Stage 2 后重入保留展开状态 | `opening-flow-view.test.mjs`、隔离宿主 |

## 4. 自动化结果

完整 `npm run check` 通过：

- 规则、Schema、fixture 和生产包边界校验通过；
- 生产包边界为 `60` 个锁定源文件和 `3` 个入口文件；
- Node 核心测试 `549` 项通过；
- test-only fixture 测试 `51` 项通过；
- Python 契约测试 `222` 项通过。

## 5. 隔离宿主验收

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

- Stage 1–4 在同一全屏工作台中连续进入；
- 桌面画面呈现人物卡身份、阶段轨道、极光背景、玻璃内容卡、起始包实时摘要和编辑卡片；
- 深海主题和晨雾主题均可切换；刷新后仍保持最后选择的主题；
- Stage 3 在 390px 视口下使用单列表单，阶段名称保留，阶段轨道内部可横向滚动；
- 390px 下 `innerWidth=390`、页面 `clientWidth=390`、`scrollWidth=390`，没有页面级横向溢出；
- Stage 3 在桌面和 390px 下均显示注册式节头、完成状态和实时摘要；
- 默认展开第一个缺失必填节；当前已完整草稿展开人物节，场景和人物可以同时展开；
- 返回 Stage 2 后通过阶段轨道重入 Stage 3，已展开的场景节保持展开；
- 修改玩家称呼后关闭工作台，页面先显示未保存确认；
- 选择“继续编辑”后修改仍在；
- 再次关闭并确认放弃后返回酒馆；
- 重新进入并前进到 Stage 3，玩家称呼恢复为上次保存值；
- 确认层打开后焦点进入“继续编辑”，Tab 在两个按钮间循环；
- 按 Escape 只关闭确认层，工作台保持打开，焦点返回“返回酒馆”；
- 极光在玻璃卡背后可见，玻璃卡使用半透明表面、高光边和分层阴影，不是无承载色的灰色盒子；
- 主操作使用冰蓝到暮紫渐变，红色只表示错误；两套主题的正文、辅助文字和表单在实机画面中可辨；
- 静态色值复核：深海辅助文字在基础背景约 `6.77:1`，晨雾辅助文字在基础背景约 `4.69:1`、在玻璃表面约 `5.08:1`；主按钮最弱端点约 `4.92:1`；
- 所有可点击元素的有效热区不小于 `44×44px`；
- Stage 3 保存后可从底部或顶部阶段轨道进入 Stage 4；
- 起始包 revision 更新后，两种 Stage 4 重入路径都会重新读取最新上下文并显示复查提示；
- 插件 `.tavern-status.json` 为 `ok: true`，安装版本为 `0.1.0-rc.22`。

## 6. 本记录未覆盖与后续状态

- Stage 5 来源审核、技术阻塞、叙事提示和冻结已由 6D 完成；
- Page 6 适配器、读回校验和 unavailable 已由 6E 实现；真实 `.dshcard` 引擎接收和 Receipt 仍阻塞；
- 通用游玩状态前端；
- 复杂世界书卡的完整视觉与交互验收；
- 产品所有者对最终视觉风格和交互体验的批准。
