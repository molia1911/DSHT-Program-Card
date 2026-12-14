# 产品与职责边界

> 状态：4A 基础边界已批准；产品二职责与入口准入按 `0004` 修订为玩家选择的解析与转译
> 范围：共享开局插件、最小 Consumer、第二阶段运行期和 DSH-Tavern 宿主
> 9X 修订：本文保留既有 Opening/Consumer 边界；新增 Studio/Runtime/Lifecycle、Release/Session 锁定和最小 Release 引用 sidecar 的现行方向，以 `0009` 之后的 [`0010`](../decisions/0010-unified-lifecycle-and-authority.md)、[`0011`](../decisions/0011-opening-information-architecture-v2.md)、[`0012`](../decisions/0012-release-storage-and-reference-safety.md) 为准。

## 1. 四个责任域

| 责任域 | 第一阶段职责 | 不负责 |
|---|---|---|
| DSH-Tavern 宿主 | 人物卡、世界书、当前游戏、卡片 revision、GameMode、持久化和原有游玩流程 | 理解某张卡的开局语义 |
| 共享开局插件 | 识别卡片声明、渲染统一字段、管理 Opening Session/Draft、冻结配置、投影浏览器状态 | 运行长线游戏 |
| 最小 Opening Consumer | 验证冻结配置、写入最小 ready 状态、返回 Receipt | 模型调用、历史、候选项、持续结算 |
| 第二阶段 Playable Runtime | 按冻结配置建立并维护持续世界状态、历史、行动和规则 | 修改已冻结的开局 |

第二阶段运行期可以是独立组件或后续获批的共享运行期，不是第一阶段的隐含交付物。

## 2. 第一阶段范围

第一阶段回答：

> 玩家如何为当前人物卡选择一局有意义的开局，并让宿主侧系统确认这份选择已经被接收？

它包含：

- 卡片声明共享开局能力；
- 共享 GameMode 新局首屏；
- 声明式 Profile、字段、模块和资料来源；
- Opening Session、Draft、revision 与冲突保护；
- Snapshot 冻结与稳定 Digest；
- 最小 Consumer 和 `opening_ready` Receipt；
- 刷新、重试、重入和失败恢复。

它不包含：

- 持续游玩；
- LLM 叙事和人物对话；
- Director、候选项和工具写回；
- 时间、日程、地图、经济、物品、手机和剧情阶段；
- Profile 自定义界面；
- 每张卡复制插件、GameMode 或前端。

## 3. 入口条件

| 条件 | 含义 | 失败行为 |
|---|---|---|
| 插件可用 | `dsht-program-card` 已安装并启用 | 不注册共享 GameMode |
| 卡片已声明 | 卡片指向共享 GameMode 并提供有效声明式 Profile | 不显示产品入口，保留宿主流程 |
| 卡片兼容 | 字段、模块、Consumer 和版本均受支持 | fail closed 并显示诊断 |
| 新局 | 当前 `gameId` 尚无冻结/ready Session | 恢复已有 Session，不重复创建 |

卡片声明只说明内容可能支持通用开局。玩家自行判断是否需要开局设定，再从宿主内容中检索、抓取并解析明确选择的范围。产品二不自动接管所有兼容卡，也不另建人物卡或世界书内容库；插件停用后直接恢复宿主原有流程并保留已产生的数据。

产品二的详细职责见 [`../decisions/0004-player-selected-content-translation.md`](../decisions/0004-player-selected-content-translation.md)。

## 4. 数据权威

| 数据 | 权威归属 |
|---|---|
| 原始卡、世界书、卡片 revision | DSH-Tavern |
| 卡片声明和声明式 Profile | 卡片内容，作为不可信输入校验 |
| 受支持字段类型和模块目录 | 共享插件 |
| Opening Session、Draft、Snapshot | 共享插件宿主侧 |
| Resolved Opening Configuration | 服务端从冻结 Draft 重建 |
| 最小 ready 状态和 Receipt | 共享 GameMode 状态 |
| Playable 世界状态与历史 | 第二阶段运行期 |

浏览器只持有派生投影和短期 UI 状态。浏览器提交的字段值只能形成 Draft，不能直接声明冻结成功、配置 Digest 或 Receipt。

## 5. 兼容与升级

- 卡片声明、Profile、Consumer 和配置均使用精确版本。
- 卡片 revision、来源 revision 或模块版本在冻结前变化时，旧 Draft 失效。
- 已冻结但未消费的配置在相关版本变化后禁止首次消费。
- 已 ready 的历史记录不被静默改写；新版本用于下一次新局。
- 第一阶段不支持 Profile 自动升级、范围版本或可执行适配器热插拔。

## 6. 旧设计保留与收窄

保留：

- 一个插件服务多种卡；
- 能力声明、版本校验、Session/Draft/Snapshot；
- 宿主侧权威、幂等、Receipt 和失败关闭；
- 配置与卡片 revision、来源和 Digest 绑定。

收窄：

- Profile 从可执行扩展包变为声明式数据；
- 自定义 Profile Renderer 移出第一阶段；
- Playable Runtime、Adapter Manifest 和程序式持续状态移入第二阶段；
- 第一阶段只保留最小 Consumer，不以完整游戏初始化作为完成条件。

## 7. 发布边界

第一阶段发布只能描述为：

> 通用开局入口、冻结配置和最小 Consumer 已通过多卡验收。

不得描述为：

- 已完成程序式游戏引擎；
- 已支持持续自然语言游玩；
- 已实现时间、经济、日程或剧情系统；
- 已将测试 Profile 提升为生产内容。
