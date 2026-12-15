# 9F 完整独立 Studio 工作区

- 状态：已确认并完成技术预览实现
- 日期：2026-12-15
- 确认来源：项目所有者对三份草稿的评审，以及“B 更符合 Studio”“浅色更适合频繁使用”“先出合稿并开始推进”的补充决定
- 影响范围：独立 Studio 入口、五步流程、模块与字段展示、受控外观、只读试读、发布与版本管理
- 前置记录：[`0013-confirmed-9d-9f-scope.md`](./0013-confirmed-9d-9f-scope.md)、[`0014-runtime-book-workspace.md`](./0014-runtime-book-workspace.md)

## 1. 形态与入口

Studio 是宿主插件提供的独立全屏工作区，不是游玩页，也不是宿主人物卡编辑区的重复实现。
入口保留在右侧“通用开局”面板的卡片按钮，通过宿主公开
`tavernUi.openOverlay({ dismissible: false })` 打开。宿主现有公开 API 没有跨卡全局面板；
不伪造新的宿主入口，也不在卡片未打开时绕开宿主作用域。

Studio 外壳保持浅色，使用暖白/浅灰纸面、清晰边框和稳定对比度；Runtime 的深海书卷感只存在于
第 4 步的只读试读窗内。两者是有意的视觉分层：前者用于制作、审阅和发布，后者用于试读。

## 2. 五步结构

Studio 采用已批准合稿结构：

1. 卡片与来源；
2. 程序模型；
3. 模块与字段；
4. 外观与试读；
5. 构建与发布。

右侧检查栏随步骤切换显示草稿摘要、发布前检查、试读隔离检查和 Release 保护统计。
界面不声称“自动保存”：未保存修改、已同步 revision、显式保存和冲突失败都分别显示。

## 3. 数据与能力边界

- 目标 Adapter 的字段 Schema、类型约束与读回声明由显式注册的能力描述提供；
  Studio 只选择启用的声明模块和查看字段契约，不通过浏览器改写 Adapter Schema；
- 未注册显式 Adapter 或生产组装关闭沙盘能力时，目标能力显示 `unavailable`，不伪造模块或
  回退成目标引擎成功；
- 卡片级通用默认模板仍归 Program Model；目标模块的单局初始值属于 Opening Starting Package，
  Studio 不新增“卡片级训练目标模块初始值”的假输入框，也不覆盖已有 Session；
- Build、Publish、Binding、Archive 与 Revoke 继续使用服务端 revision 和失败关闭校验；
  发布不自动改 Binding，回滚只影响之后的新局；
- 受控展示只接受 `inherit/deep/mist`、`none/card-cover` 与最多 8 个 `cast-asset` 立绘槽位，
  不接受任意 HTML/CSS/JS 或任意 URL。

## 4. 只读试读

试读通过独立只读 `preview` RPC 读取已保存草稿或指定历史 Release，不创建 Session、不调用模型、
不写 Runtime sidecar、不占用 UsageLedger、不生成 Receipt。

- 无 `gameId`、宿主资产缺失或当前对局并不是被编辑的卡片时，背景/立绘保持 `unavailable`；
- 只有服务端解析并二次过滤为 `/api/dsh-tavern/...` 的宿主内部 URL 才可进入前端；
- 目标 Adapter 模型只显示“契约预览”，不执行目标规则，也不声称目标引擎已验证；
- 未保存草稿不会进入试读，界面明确提示先保存。

## 5. 实现与验收

- 实现：`packages/dsht-program-card/src/client/program-studio-view.mjs`、
  `src/client/opening-setup-gate-view.mjs`、`src/services/program-studio.mjs`、
  `src/services/program-studio-host-handlers.mjs`；
- 验收：[`../acceptance/9f-studio-workspace.md`](../acceptance/9f-studio-workspace.md)；
- 当前候选：`dsht-program-card@0.1.0-rc.64`（`technical-preview`）。
