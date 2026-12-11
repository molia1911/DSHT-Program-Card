# 仓库边界与测试夹具决策

- 状态：已确认
- 日期：2026-12-11
- 决策者：项目所有者
- 影响范围：仓库迁移、插件身份、测试 fixtures、发布边界

## 1. Git 历史

**决定：不保留旧仓库完整 Git 历史。**

新仓库从全新根提交开始，只导入经过筛选的当前有效文件。旧仓库转为私密，仅作为历史追溯来源。

这样做的原因：

- 旧历史包含冗余文档、旧方案和需要进一步核查的敏感内容；
- 新产品边界需要清晰的初始基线；
- 测试和设计证据可以通过来源提交号与迁移索引追溯，不需要复制全部历史。

## 2. 仓库可见性

**决定：新仓库公开，旧仓库和旧 Fork 私密。**

| 仓库 | 可见性 |
|---|---|
| `molia1911/DSHT-Program-Card` | Public |
| `molia1911/DSHT-Program-Card-Issue` | Private |
| `aratle2001-byte/DSHT-Program-Card-Issue` | Private |

新仓库公开前不得迁入真实卡片正文、世界书正文、模型对话、token 或旧仓库完整历史。

## 3. Package identity

**决定：最终插件身份使用 `dsht-program-card`。**

Package identity 不只等于 package.json 中的显示名称，还可能决定：

- `readPluginData` / `savePluginData` 的数据归属；
- `readGameData` / `saveGameData` 的插件 Owner；
- 右侧栏设置 handler 名称；
- Host RPC 方法名前缀；
- GameMode Provider key；
- Opening Session 的 Runtime Link、兼容快照和已保存游戏引用。

旧身份为 `dsht-program-card-v3`。该名称只保留在迁移与决策历史中，生产包源码、测试、入口和生成客户端已完成替换。

选择 `dsht-program-card` 的原因：

- 可读且与仓库产品名称一致；
- 符合现有运行时对无 Scope、小写 package identity 的约束；
- 与公开仓库名称一致，便于后续实现和文档使用同一术语。

由于旧插件没有生产 Profile 或普通用户发行，当前数据都应视为隔离测试数据。迁移代码时应一次性替换身份，并接受旧测试数据需要重新关联或重建，而不是引入兼容层。

根工作区清单中的 `dsht-program-card-workspace` 只是私有 monorepo 名称，不是插件 package identity。最终改名必须同时覆盖：

- package manifest；
- 服务端和浏览器入口；
- Host handler 名称；
- Provider key；
- 设置 endpoint；
- 测试和生成客户端；
- 文档中的示例输出。

2D 已完成 package manifest、服务端和浏览器入口、Host handler、Provider key、设置 endpoint、测试与生成客户端的全量替换。npm registry 的可用性仍不等于名称已保留，发布前必须重新复核。

## 4. 测试 fixtures

**决定：迁移阶段先保留两个 fixture，但只把 `ordinary-life` 作为确定性测试基线。**

### `ordinary-life@1.0.0`

可以作为确定性回归夹具保留：

- Profile Pack、Runtime Builder、Playable Engine 和 Projector 均在仓库内；
- Node 测试不依赖真实 DSH、真实卡或模型服务；
- 适合验证 Repository、初始化、Receipt、GameMode 和状态投影；
- 不进入生产入口，不代表批准 Profile。

### `journey-minimal@1.2.0`

应定位为“真实卡集成证据”，不是通用确定性基线：

- Profile 代码和部分逻辑测试在仓库内，可以复现；
- 完整浏览器旅程需要隔离 DSH、tokenized URL、DSH 根目录和 Playwright；
- 旧证据曾依赖一张真实测试卡及其特定世界书；公开仓库只保留脱敏后的逻辑，不复制其正文或测试实例身份；
- 两轮真实模型输出不可确定性复现，只能验证流程和结果性质；
- 仓库记录证明该切片曾通过，但新仓库必须重新执行后才能声称已复现。

结论是“部分可复现”：Profile 源码和确定性逻辑测试可以复现；完整浏览器旅程不能仅凭技术记录复现，需要当时的环境、卡片绑定、Worldbook 和模型条件。

2E 已按上述边界完成：公开仓库保留脱敏后的 Profile、上下文读取器、视图和确定性逻辑测试；真实卡名、世界书标题与正文、模型输出和实例身份均已替换为显式 fixture 文本。完整浏览器旅程不进入普通 CI，必须重新在隔离 DSH 中执行并记录。

具体安排：

1. 迁移时保留 `journey-minimal` 源码、测试和脱敏验证说明。
2. 不把真实卡正文、世界书正文、模型日志或 token 提交到公开仓库。
3. 当前只把脱敏后的源码和确定性逻辑测试列为 CI 必过项，完整浏览器旅程不列为 CI 必过项。
4. 完成真实宿主复验后，再决定继续保留还是移入历史 fixtures。

## 不再需要讨论的问题

- 不从旧仓库复制完整 Git 历史；
- 不为旧仓库保留公开副本；
- 不让两个 test-only Profile 进入生产包；
- 不在迁移后继续沿用无说明的 package identity 变更。
