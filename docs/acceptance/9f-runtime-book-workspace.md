# 9F Runtime 书脊工作台与终端投影验收

- 阶段：9F Runtime 前端技术预览（延续 9D 的 Runtime/真实卡数据路径）
- 日期：2026-12-14
- 候选：`dsht-program-card@0.1.0-rc.59`
- 判定：`technical-preview`；不是 production，不代表 9F 完整 Studio/沙盘或 9G 已完成
- 确认依据：[`docs/decisions/0014-runtime-book-workspace.md`](../decisions/0014-runtime-book-workspace.md)
- 后续修正：开场身份宏投影修复见 [`9f-opening-identity-macros.md`](./9f-opening-identity-macros.md)（`rc.60`）
- 后续完成：完整独立 Studio 工作区见 [`9f-studio-workspace.md`](./9f-studio-workspace.md)（`rc.64`）
- 后续完成：受控终端通讯投影契约见 [`9f-terminal-projection.md`](./9f-terminal-projection.md)（`rc.65`）

## 1. 范围与口径

本轮按项目所有者批准的“书脊 + 手稿正文 + 局内工作台”方向落地 Runtime D1：

- 左侧 72px 书脊显示固定装饰印章、真实回合标签与五个工作台快捷入口；
- 主区保留书页/舞台双模式和手稿式正文，底部固定自由行动输入；
- 右侧工作台默认收起，右缘快捷入口可按页签打开；桌面可拖拽或用方向键调宽；
- 工作台固定为“世界 / 人物 / 状态 / 脉络 / 终端”五个页签；
- 终端页采用受控拟物手机，提供主屏、通讯、手记和版本投影；
- 960px 及以下为抽屉，390px 下控制台占满宽度，关闭时正文与右缘入口不重叠。

书脊与背景中的纯装饰内容不进入 Program Session、冻结快照、Runtime state /
Digest、回合历史或模型 Prompt。所有像本局事实的文字、数值和终端内容均来自
服务端校验后的 Session、`frozenOpening` 或显式 Adapter 投影；没有通讯投影时
显示“尚未声明通讯投影”，不展示模拟消息或发送入口。

本轮不推进 9G，也没有开始完整 Studio、沙盘模块 UI 或受控主题/背景/立绘素材槽位。

## 2. 实现摘要

- `opening-flow-view.mjs` 重构 D1：新增书脊、手稿头、段首装饰、页边事实、
  工作台页签、宽度拖拽、右缘快捷入口、移动抽屉与拟物终端。
- 原有选择器与行为保持兼容：`data-runtime-workspace`、双模式、旧的 Runtime
  tabs 选择器、`flow-runtime-action`、`dsht-runtime__composer`、返回酒馆及错误重试。
- `renderRuntimeConsoleBody` 扩展“世界 / 人物 / 状态 / 脉络 / 终端”：
  - 世界：当前场景、真实统计摘要和进度；
  - 人物：玩家、在场人物和初始关系；
  - 状态：运行变量和确定性边界；
  - 脉络：冻结与版本、真实回合记录和说明；
  - 终端：主屏、通讯空态、手记真实投影、版本真实摘要。
- 窄屏焦点陷阱沿用 `installDialogFocusTrap`，Escape/关闭后把焦点显式归还触发入口；
  桌面打开工作台后焦点进入关闭按钮，关闭后回到触发按钮。
- 终端版本页 Digest 可在手机内任意断行；顶栏、手稿摘要、手机时间/地点限制行数并保留完整
  `title`/工作台投影，长字段不会产生横向溢出或撑高页面头部。
- `source-lock.json` 已同步 `client.js` 与 `opening-flow-view.mjs` 摘要。

## 3. 自动化验证

直接运行：

```bash
node --test --test-name-pattern='Runtime' \
  packages/dsht-program-card/tests/opening-flow-view.test.mjs
```

结果：10 项 Runtime 测试通过，覆盖：

- 独立 D1 恢复、双模式和返回酒馆；
- 默认收起、五页签切换、关闭后右缘入口恢复；
- 书脊与手稿仅使用真实 Session 投影，不出现草稿中的固定人物/雨夜文案；
- 右缘快捷入口、键盘调宽和工作台页签联动；
- 终端手机主屏、通讯空态、手记中的真实开场与回合投影、版本页真实 Digest，且没有输入/伪造消息；
- 长地点/时间/情境在界面头部受限，但完整内容仍保存在手稿/工作台投影中；
- unavailable 重试、读取失败失败关闭、提交行动不覆盖冻结开场。

最终仓库级校验记录见第 6 节。

## 4. 隔离 3382 实机复验

环境：DSH Tavern 3.6.0 / DSH 0.2.2-rc.5 / `a540d11`，隔离 Profile
`Dsht-Program-Card-4E-20261211`，端口 `3382`，PID `988219`。

`rc.59` 安装并重启后：

- `dsht-program-card@0.1.0-rc.59`，`.tavern-status.json.ok = true`；
- 服务就绪后日志无本插件错误；
- 卡片目录 16 个文件与 `plugin-data` 51 个文件的哈希与本轮开始前完全一致；
- 当前真实卡 Runtime 会话只读恢复为 `active`、revision `2`、`book` 模式。

浏览器复验（Playwright，无修改 Session 的推进操作）：

| 视口 | 检查结果 |
|---|---|
| `1440×900` 默认收起 | 书脊 72px；手稿 730px；右缘入口 53px；`scrollWidth = clientWidth = 1440` |
| `1440×900` 展开工作台 | 面板宽 438px；五页签存在；`scrollWidth = clientWidth = 1440` |
| `1440×900` 拖拽后 | 面板宽 510px；无横向溢出 |
| `1024×768` / `961×900` / `960×900` | 展开后无横向溢出；1024/961 顶栏在窄主区自动换行；960 切为 460px 抽屉 |
| `390×844` 抽屉 | 面板 `x=0, width=390`；Escape 关闭后焦点回到 `dock-terminal` 按钮；无横向溢出 |
| `390×844` 收起 | 手稿右边界 330，右缘入口从 343 开始；无重叠；`innerWidth / scrollWidth / bodyScrollWidth / clientWidth` 均为 390 |
| `390×844` 终端版本页 | 手机宽 348，`phone-body` 为 332/332，列表 312/312，卡片 310/310；Digest 断行，无内部横向溢出 |
| `390×844` 长字段注入 | `documentScrollWidth = clientWidth = 390`；2000 字情境摘要高度 91px，顶栏时间高度 32px |

交互检查：

- 书页/舞台切换与返回酒馆正常；
- 工作台五个页签均可切换；
- 桌面打开工作台后焦点在关闭按钮，关闭后回到顶栏触发按钮；
- 窄屏从右缘“终端”入口打开后，Escape 关闭并把焦点归还同一触发按钮；
- 终端“通讯”显示“尚未声明通讯投影”，不含草稿假消息或输入框；
- 终端“手记”显示真实的冻结开场、开场 id/revision 和已提交回合；
- 终端“版本”展示真实 Release/冻结/Digest 投影，在 390px 内完整折行；
- 刷新页面并再次进入后恢复同一 Session（revision `2`、默认收起、`book` 模式）；
- 浏览器插件错误为 0。

## 5. 候选包与现场保护

- 目录：`/home/molia/AGENT/Test_Profile/DSHT-Program-Card-9D-Artifacts-20261214-rc59`
- ZIP：`dsht-program-card-0.1.0-rc.59.zip`
- Package Digest：`sha256:8d9a57ada963e00761a5128b9b307aeb010f311d03410d62efc8cde2911a5cc4`
- ZIP SHA-256：`e6bcfac5b8fc949ddfd20dcb1b627f4d4467c743c41f46e5dff7fe9e43959c5f`
- 候选分类：`technical-preview`、`publishable = false`、`productionProfile = null`、`profilesIncluded = []`
- 安装前已备份旧插件；`rc.56`、`rc.57`、`rc.58` 制品与 `rc.59` 均保留，不回退、不覆盖历史验收记录
- 独立只读审查发现的长 Digest 溢出和抽屉关闭焦点丢失已在 `rc.59` 修复并复验
- 本轮未执行 commit 或 push

## 6. 仓库检查

- `npm run test:core`：718 项通过；
- `npm run check`：通过（Node 718、fixture 51、Python 263、Schema 22、生产边界 78/3）；
- `git diff --check`：通过。

## 7. 边界与未完成

- 9G 仍暂缓：没有正式发布、`.dshcard` 导出、通用 Adapter 作者文档或指定第三方卡兼容结论；
- 真实第三方引擎尚未接入；当前自有 Runtime 只消费服务端投影，不能冒充第三方兼容；
- 终端通讯已有受控只读投影契约（`rc.65`）；没有投影时仍为显式空态，不提供真实收发、持久化消息模型或发送入口；
- 完整独立 Studio、受控主题/背景/立绘素材槽位已在后续 `rc.64` 完成；终端通讯投影契约已在 `rc.65` 完成，见 [`9f-terminal-projection.md`](./9f-terminal-projection.md)；
- 本轮验证的是布局、投影、失败关闭与恢复，不代表长期游玩体验或 production 完成。

## 8. 门禁结论

| 门禁 | 结果 |
|---|---|
| 默认收起与右缘入口 | 通过 |
| 书脊/手稿/工作台全屏一体化 | 通过 |
| 五页签与真实只读投影 | 通过 |
| 拟物终端无假消息、无伪造入口 | 通过 |
| 终端版本页长 Digest 在 390px 无溢出 | 通过 |
| 桌面/抽屉焦点进入与归还 | 通过 |
| 长地点/时间/情境显示边界 | 通过 |
| 桌面拖拽/键盘调宽 | 通过 |
| 390px 无重叠、无横向溢出 | 通过 |
| 刷新恢复与数据哈希保护 | 通过 |
| 完整 Studio / 受控展示 | `rc.64` 已完成；终端通讯投影契约 `rc.65` 已完成；正式发布仍待后续 |
