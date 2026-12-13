# 8D–8G 选中开场与单局装配验收

- 日期：2026-12-13
- 状态：自动化通过；54 开场真实卡隔离验收通过
- 依据：[`8D–8F 架构`](../architecture/8d-selected-opening-binding.md)

## 1. 自动化矩阵

| ID | 场景 | 结果 | 测试 |
|---|---|---|---|
| 8D-01 | 点击第二段开场后进入 Stage 3 | 请求携带该 `presetId` 和 `contentDigest` | `opening-flow-view.test.mjs` |
| 8D-02 | 54 开场卡选择非首段 | 分析 ID、抽取字段和页面绑定使用同一开场 | `opening-extraction.test.mjs`、`opening-analysis.test.mjs` |
| 8D-03 | 首段为 HTML 封面，次段为正式叙事 | HTML 占位不进入情境；选中次段后提取其事实 | `opening-extraction.test.mjs` |
| 8D-04 | 选中封面、问询或工坊 | 不生成舞台事实和伪状态 | `opening-extraction.test.mjs`、`opening-presets.test.mjs` |
| 8D-05 | 玩家角色条目明确写“姓名” | 玩家称呼进入候选，不要求 AI | `opening-extraction.test.mjs` |
| 8D-06 | 正文明确出现人物和地点 | 在场人物与地点从该正文和命中世界书生成 | `opening-extraction.test.mjs` |
| 8D-07 | 长篇叙事重复“节奏” | 仍分类为正式叙事，不误判问询 | `opening-presets.test.mjs` |
| 8D-08 | 人物条目只有背景传记 | 传记不成为玩家初始关系 | `opening-extraction.test.mjs` |
| 8D-09 | 人物条目含明确玩家亲属关系 | 只保留“亲生母亲 / 姐姐 / 贴身丫鬟”等关系 | `opening-extraction.test.mjs` |
| 8E-01 | Page 4 没有开场草稿 | 默认选中 Stage 3 绑定开场 | `opening-flow-view.test.mjs` |
| 8E-02 | 起始包地点或时间与作者开场不同 | Page 5 产生非阻断叙事提示 | `opening-review.test.mjs` |
| 8F-01 | 新 Scene Draft | 保存 `openingPresetRef`，不复制正文 | `opening-session-repository.test.mjs` |
| 8F-02 | 新 Starting Package | 保存 v3 opening 引用 | `starting-package-draft.test.mjs` |
| 8F-03 | 选中开场 Digest 变化 | 旧草稿返回明确 stale | `starting-package-draft.test.mjs` |
| 8F-04 | v1 Scene Draft / v2 Starting Package | 继续可读，不被原地改写 | 现有兼容测试 |

## 2. 当前自动化结果

- Node 核心测试：`648` 项通过。
- fixture 测试：`51` 项通过。
- Python 契约测试：`229` 项通过。
- Package boundary：`70` 个生产源文件、`3` 个入口文件。

## 3. 隔离宿主验收结果

- 候选：`dsht-program-card@0.1.0-rc.38`，由宿主 ZIP 安装器替换安装。
- 宿主：隔离 DSH `3382`，重启后 `.tavern-status.json` 为 `ok: true`。
- 真实卡：`脂粉丛中养玉郎 玉郎长成入洞房`，共 54 个开场。
- Page 2 首次分析后自动绑定首个正式叙事开场，不再要求玩家先点“继续”才获得必填事实。
- 默认叙事详情显示地点“凤来楼”、时间“正午”，不再把“大厅 / 房间”当成开场地点。
- 选择第 6 个正式叙事开场后，Stage 3 显示玩家称呼“天赐”、地点“凤来楼”，情境限制在前两短句。
- 在场人物从选中正文和引用世界书派生；关系输出修正为“亲生母亲、姐姐、贴身丫鬟、姐姐”，人物背景传记已剔除。
- Stage 4 默认沿用卡内原开场；Stage 5 技术检查通过并允许冻结；Stage 6 在 0 个适配器时明确 unavailable，不生成 Receipt。
- Stage 5 冻结生成 revision 1；动态地址与起始包“凤来楼”的粒度差异作为非阻断叙事提示保留。
- 页面刷新后“继续开局设定”入口仍存在；390px 下 `innerWidth = scrollWidth = 390`，无页面级横向溢出。

## 4. 仍需人工体验确认

- 本地规则对更多真实卡的开场、人物和关系准确度；当前先以 54 开场卡作为确定回归基线。
- 同一张卡在两个对局选择不同开场时的长期可读性。
- Page 2 长目录的浏览密度、滚动手感和详情信息层级。
- 最终视觉、动效与交互节奏。
