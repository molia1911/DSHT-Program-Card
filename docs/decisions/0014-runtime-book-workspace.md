# Runtime 书脊工作台与受控终端投影

- 状态：已确认并完成技术预览实现
- 日期：2026-12-14
- 确认来源：项目所有者在 1+3 草稿评审与补充讨论中的选择
- 影响范围：Runtime D1 前端、布局、终端槽位、装饰文案与真实投影边界
- 前置记录：[`0013-confirmed-9d-9f-scope.md`](./0013-confirmed-9d-9f-scope.md)

## 1. 布局方向

Runtime D1 采用“书脊 + 手稿正文 + 局内工作台”的一体化工作区，并保留
书页/舞台双模式：

- 左侧书脊提供卷册识别、真实回合状态和五个工作台快捷入口；
- 中间以手稿排版承载冻结开场与 Runtime 回合正文，底部固定自由行动输入；
- 右侧局内工作台默认收起，保留右缘快捷入口；展开后可调宽，窄屏为全屏抽屉；
- 工作台页签固定为“世界 / 人物 / 状态 / 脉络 / 终端”，兼顾密集状态阅读与审计；
- 终端页是受控的拟物手机槽位，不是任意卡片 HTML 容器。

整体参考完整全屏游玩层的沉浸感和信息组织，但不复制 Linwei 的固定人物、
规则字段、宿主 DOM 选择器或全局侧栏宽度存储。

## 2. 装饰文案与真实事实

项目所有者确认：书脊和界面中的纯装饰性文案属于展示层，不是游玩上下文，
不得写入 Program Session、冻结快照、Runtime state / Digest、回合历史或模型
Prompt。

同时保留以下校验边界：

- 看起来像本局事实的卡名、章节、地点、时间、人物、状态数值和终端消息，必须来自
  服务端校验后的 Session、`frozenOpening` 或显式 Adapter 投影；
- 没有服务端投影时不伪造章节、人物、数值或聊天消息，可回退到中性装饰与真实回合信息；
- 终端只读展示真实投影；没有通讯投影时明确显示未声明状态，不提供伪造发送入口。

## 3. 能力边界

- 通用 Runtime 只提供受控的主题、背景和立绘槽位，不接受任意可执行卡片 HTML；
- 第三方自定义游玩界面继续走各自 Adapter / GameMode；
- 工作台展示服务端读回的只读投影，状态更新仍只通过 `sceneRuntime.advance` 提交；
- 该方案不替代完整 Studio、沙盘模块 UI 或 9G 正式发布与第三方兼容。

## 4. 实现与验收

- 实现：`packages/dsht-program-card/src/client/opening-flow-view.mjs`
- 自动化：`packages/dsht-program-card/tests/opening-flow-view.test.mjs`
- 验收：[`../acceptance/9f-runtime-book-workspace.md`](../acceptance/9f-runtime-book-workspace.md)
- 当前候选：`dsht-program-card@0.1.0-rc.60`（`technical-preview`）
