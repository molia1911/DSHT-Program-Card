# 变更记录

本文件只保留当前技术预览阶段的关键版本记录；逐条开发与验收流水已归档到 [`docs/archive/changelog-history.md`](./docs/archive/changelog-history.md)。

## 0.1.0

- 将仓库版本收口为 `0.1.0`（`technical-preview` / `invited-internal-beta`）；根工作区与插件包清单同步更新。
- 产品显示名与 package identity 切换为 **扉页 / Flyleaf** 与 `flyleaf-workbench`：同步 Host RPC、Provider key、卡片声明扩展、Schema 命名、配置格式、浏览器样式命名与候选包输出。
- 新增身份切换决策 `0018-flyleaf-identity.md`；历史验收与早期决策保留旧名用于审计。当前内部预览不做双身份兼容或旧测试数据自动迁移。
- 重写根 [`README.md`](./README.md)，增加产品定位、核心功能、技术设计、已知缺陷与两幅 SVG 图示。
- 重新整理项目文档与相关 README：移除根 README 中的内部流水，修正测试统计、版本说明和决策索引。
- 将 4X–9C 阶段路线图、架构说明、验收记录、迁移记录、研究资料、交接文档与已关闭 Issue 归档到 [`docs/archive/`](./docs/archive/README.md)。
- 将 `STATUS.md` 与 `CHANGELOG.md` 收口为当前态摘要，完整历史流水保留在归档中。

## 0.1.0-rc.66

- 9D 多视角提取与当前状态锚定：按开场区分主角，过滤禁用世界书并保留核心人物/时间线条目，锚定末尾 `〔状态〕` 块的地点、时间与在场人物，清理地点候选中的对话/动作片段，冲突时钟降级为 `ambiguous`。
- Studio `generateModel` 显式校验并传递 `openingId` / `openingDigest`；仅显式选择时生成作用域默认模板。
- 全套真实卡质量矩阵与隔离宿主复验通过；最新候选装入隔离 `3382`。

## 0.1.0-rc.65

- 9E 配置导入/导出：仅交换卡片级 Program Model 草稿，预览不落库，显式保存才生成新草稿，不创建宿主对局、不改旧 Release/Binding/Session。
- 9F 受控终端通讯投影契约：只读白名单投影，无内置第三方数据源，无发送入口，区分未声明/不可用/空记录/真实消息。

## 0.1.0-rc.64

- 9F 完整独立 Studio 工作区：浅色五步流程、只读目标解析、只读试读、受控展示、显式 Build/Publish/Binding/Archive/Revoke。
- 9F 受控展示与目标能力：主题/背景/立绘白名单槽位、Target Capability 快照、目标能力过期失败关闭。

## 0.1.0-rc.62

- 9E 生命周期：发布不自动改 Binding、显式选择/回滚、Archive/Revoke、冻结锁定 Release、UsageLedger 引用保护、fork 异主 sidecar 清理。
- 9E 同卡双 Session 与旧数据升级恢复验证通过。

## 0.1.0-rc.60

- 修复开场 `{{user}}` / `{{char}}` 身份宏投影；原始卡与 revision 保持不变，未知宏不替换，旧冻结快照不原地改写。

## 0.1.0-rc.59

- 9F Runtime 书脊双栏工作台：书脊、手稿正文、默认收起工作台、世界/人物/状态/脉络/终端五页签与受控拟物终端。
- 装饰文案与真实服务端投影分层；桌面拖拽/键盘调宽、窄屏抽屉与焦点归还通过验收。

## 0.1.0-rc.56

- 9D 真实卡首尾纵向切片：`Studio → Release → Binding → Opening → Session → 宿主交接 → 读回 → 恢复`。
- 真实卡质量矩阵、显式 handoff 适配器、三态失败关闭与同卡双 Session 隔离门禁。

## 0.1.0-rc.52

- 9C 自有 `scene-core` 最小参考 Runtime、Program Session sidecar、有界回合、D1 游玩页、刷新/重启恢复与宿主生命周期处理。

## 0.1.0-rc.49

- 9B 最小 Studio：卡片级 Program Model、确定性 Build、不可变 Release、Binding 与卡片级插件存储。

## 0.1.0-rc.41

- 8G 真实卡与 54 开场复杂卡隔离验收；Opening Preset、状态种子、开场目录、起始包与开场白主链路收口。

## 更早记录

- [`docs/archive/changelog-history.md`](./docs/archive/changelog-history.md)
