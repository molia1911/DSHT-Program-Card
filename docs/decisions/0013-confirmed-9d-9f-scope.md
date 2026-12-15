# 9D–9F 已确认口径与 9G 暂缓

- 状态：9D–9F 口径已确认；9G 暂缓
- 日期：2026-12-14
- 确认来源：项目所有者提供的旧会话审批截图与本轮补充说明
- 影响范围：9D 宿主交接路径、9E 版本策略、9F Studio 与前端边界，以及 9G 排期
- 前置记录：[`0010-unified-lifecycle-and-authority.md`](./0010-unified-lifecycle-and-authority.md)、[`0012-release-storage-and-reference-safety.md`](./0012-release-storage-and-reference-safety.md)

> 后续修订：项目所有者随后授权推进 9G 极小范围内部公测，9G 状态由
> [`0015-9g-internal-beta.md`](./0015-9g-internal-beta.md) 修订。
> 项目所有者随后否定“由插件新建宿主对局”的方向，9E 的复制为新局改由 DSHT 自有
> 配置导入/导出承接，见 [`0017-config-import-export-and-issue-process.md`](./0017-config-import-export-and-issue-process.md)；
> 本文件其余已确认口径继续有效。

## 1. 9D：宿主引擎与参考 Consumer

真实卡目标路径继续坚持宿主托管 GameMode 或显式目标 Adapter。
`scene-core` 只作为自有 Release 的最小参考 Consumer，不能替代宿主 GameMode
或第三方 Adapter 兼容证据。

DSH Tavern `a540d1116a7e3f333fd3d194487e0d0fa66af0ab` 已提供目标显式声明、
宿主中介的 `gameModeHandoff` 能力。它只覆盖首次初始化、幂等重试与只读读回，
不开放通用 `advance` / `project`。目标卡未声明 `handoff` 时必须失败关闭，
不能通过扩展自有引擎绕过。

## 2. 9E：旧局、复制与清理

- 旧 Session 永久锁定旧 Release，新 Release 只影响新局；
- 不原地升级旧局；不增加插件内“新建宿主对局”入口，也不请求宿主提供创建对局接口；
- 如需复用旧配置并微调，由 DSHT 自己的配置导入/导出生成新的可编辑草稿，导入不覆盖旧 Release、Binding 或 Session；
- 被 Session 引用的 Release 不允许静默删除，只能归档或阻断删除；
- 回滚只改变 Binding，对之后的新局生效；
- 产品尚未面向外部用户发布，早期测试数据可以在保持上述不变量和服务端
  可读诊断的前提下，按实现者判断采取更简单、可回退的处理方式。

## 3. 9F：Studio 入口

Studio 作为独立工作区，不先嵌入宿主卡片功能区。后续确有需要时再单独讨论
嵌入形态，不把嵌入作为 9F 的前置条件。

## 4. 9F：前端能力边界

- 通用 Runtime 接受受控的主题、背景和立绘槽位；
- 不接受任意可执行卡片 HTML 或前端代码；
- 第三方自定义游玩界面继续由各自 Adapter 或 GameMode 承接；
- 完整 Studio 和沙盘 UI 开始前，先提供 2–3 个具体界面方案供项目所有者选择，
  不直接施工。

## 5. 9F：沙盘与 MVU

- 沙盘扩展只做模块、字段、变量 Schema、初始值、交接和投影，不在插件内另造
  规则引擎；
- 普通卡和 MVU / `<initvar>` / `<stat_data>` 卡只作为源内容分析，不自动转成
  程序式 Runtime；
- 只有玩家显式选择并满足目标引擎能力时才转译；
- 不提供“自动识别成沙盘”的隐式转换。

## 6. 9G：暂缓

9G 暂不推进。内部 Release 格式、通用 Adapter 契约与作者文档、指定第三方卡
兼容顺序、以及 9G 是否作为独立收尾轨道，均留待项目所有者后续决定。
9G 的未决项不阻塞 9D 与后续 9E 技术验证，但不得宣称正式发布或第三方兼容完成。
