# 9G 极小范围内部公测与 Adapter 作者文档

- 状态：项目所有者已授权启动 9G 最小内部公测底座；正式发布与第三方兼容仍未批准
- 日期：2026-12-15
- 影响范围：候选包元数据、安装与回滚运行手册、通用 Adapter 契约与作者文档、兼容矩阵
- 前置记录：[`0013-confirmed-9d-9f-scope.md`](./0013-confirmed-9d-9f-scope.md)、[`0014-runtime-book-workspace.md`](./0014-runtime-book-workspace.md)

## 1. 新授权与修订范围

项目所有者已要求执行 9G，并明确当前只面向极小范围内部公测，不立即扩大发布；
同时再次确认本产品负责宿主引擎适配，不自建通用游戏引擎。因此，`0013` 中
“9G 暂不推进”的排期结论由本决策修订，数据集边界、9D–9F 口径和既有实现不变。

9G 分两段推进：

1. 当前先交付**最小内部公测发版底座**：可核对的候选元数据、安装/升级/回滚/卸载
   运行手册、通用 Adapter 契约与作者文档、明确兼容矩阵和失败关闭说明；
2. 正式发布 Profile、Catalog、License、签名、`.dshcard` 导出导入、具体第三方卡
   兼容顺序与公开分发渠道继续单独决策，不得提前宣称完成。

## 2. 候选包与发布标签

- 候选包继续保持 `private: true`、`classification: technical-preview`、
  `publishable: false`；
- 新增 `releaseChannel: invited-internal-beta`、`publicRelease: false` 与
  `licenseStatus: unresolved`，清楚区分“允许极小范围内部试用”与“正式公开版本”；
- 不自行选择、添加或声称已批准任何开源/商业 `LICENSE`；在没有发布许可前不得
  公开再分发；
- 候选构建必须显式提供精确语义化版本，不再隐式回退到旧版号；
- `candidate.json` 记录最低 Node/宿主要求、兼容范围、已知限制、来源 commit 与
  dirty 状态，以及 `packageDigest` 的覆盖范围；ZIP SHA-256 用于核对完整归档。
- dirty 工作树构建只能作为隔离验收或内部试用候选，不能冒充可追溯的正式发行物。

## 3. 兼容与责任边界

- 自有 `scene-core` 只是最小参考 Consumer，不是宿主引擎或第三方引擎兼容证据；
- DSH Tavern `a540d11` 的 `gameModeHandoff` v1 已通过显式 test-only 目标完成
  宿主中介初始化、读回与恢复验证；这不等于真实第三方卡已经兼容；
- 通用第三方接入先交付 Adapter 契约和作者文档，不优先承诺 Linwei、Newport、
  Genshin、Pokemon 等指定卡；
- 真实第三方 Adapter 尚未接入或验证。没有目标能力声明、没有显式 Adapter、
  目标拒绝或读回失败时必须保持 `unavailable`，不伪造 Receipt；
- 插件内不建立规则引擎、不写 MVU/`<initvar>`/`<stat_data>`、不修改目标卡规则，
  也不用 `openingSetup`、`setVariables` 或任意跨插件调用冒充引擎交接；
- 第三方自定义游玩界面仍归各自 Adapter/GameMode；通用 Runtime 只消费受控投影。

## 4. 运行与安全口径

- 安装、升级、回滚和卸载统一遵循 [`plugin-lifecycle.md`](../guides/plugin-lifecycle.md)；
- 任何升级和回滚前都要备份插件目录、插件设置并记录人物卡/plugin-data 的只读摘要；
- 回滚旧插件代码前必须确认 9E 的旧数据兼容与 Release 锁定语义，不能用降级代码
  静默破坏较新版本写入的数据；
- 卸载插件不删除人物卡或宿主历史对局数据；不得把真实卡正文、世界书或开场复制
  到仓库、候选包或备份说明中；
- 内部 Release 格式仍是当前格式；`.dshcard` 导出和第三方兼容认证不在本轮范围。

## 5. 验收与后续决策

本轮验收记录见 [`9g-internal-beta-readiness.md`](../acceptance/9g-internal-beta-readiness.md)。
正式公开发布前仍需项目所有者另行确定：

- License、版权归属、再分发与隐私政策；
- 发布渠道、签名、Catalog、版本节奏和回滚责任；
- `.dshcard` 导出/导入是否纳入产品；
- 是否以及优先兼容哪些真实第三方卡；
- 公测反馈渠道与实际受邀范围。
