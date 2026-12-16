# 共享开局插件与卡片接入边界

> 状态：4A 待批准
> 详细契约：[`opening-stage-1.md`](./opening-stage-1.md)
> 机器协议：`schemas/flyleaf-opening-*.schema.json`

## 1. 目标

卡片只声明自己如何接入共享开局入口，不携带完整插件、运行期或前端。共享插件不硬编码任何卡片、题材或业务字段。

```text
人物卡
  ├─ 内容与世界书
  ├─ 共享 GameMode 启动声明
  └─ 声明式 Opening Profile
             ↓
共享开局插件
  ├─ 识别卡片与 revision
  ├─ 通用字段和资料选择
  ├─ Session / Draft / Snapshot
  └─ 最小 Consumer
             ↓
冻结配置 + opening_ready Receipt
             ↓
第二阶段 Playable Runtime
```

## 2. 卡片准入

必须同时满足：

1. `data.extensions.dsh_tavern.gameMode` 指向 `flyleaf-workbench:opening`；
2. `data.extensions.flyleaf_workbench` 符合声明 v2 Schema；
3. Profile、字段类型、模块和 Consumer 版本均受插件支持；
4. 卡片 revision 在读取期间保持稳定；
5. 没有与第一阶段冲突的宿主 `openingSetup`。

任一条件不满足即 fail closed，不自动猜测字段、不自动选择 Profile，也不回退到某张测试卡。

## 3. 卡片声明

声明只包含：

- Schema 版本和卡片种类；
- 最小 Consumer 身份；
- 一个或多个声明式 Profile。

声明明确禁止：

- JavaScript、HTML、CSS、模板和 Renderer；
- Provider、Adapter 和 GameMode 注册；
- 网络地址；
- 任意函数或执行回调。

Profile 的来源是卡片内容，因此视为不可信输入。插件必须依据自己的字段和模块目录校验，不能因为字段来自卡片就跳过权限与语义检查。

## 4. Profile 与模块

Profile 负责：

- 字段和条件显示；
- 必需/可选模块；
- 来源策略；
- 字段到 `values`、模块或初始条件的受控 binding；
- 初始条件默认值。

插件负责：

- 支持的字段类型；
- 模块 ID、参数 Schema、校验和规范化；
- 用户可见控件；
- 错误码与浏览器投影。

第一阶段不建立第三方可执行模块市场。新增模块必须由插件受信任代码支持。

## 5. 资料

第一阶段只接受：

- 当前卡内嵌世界书；
- 宿主已绑定到当前卡的独立世界书。

本局选择属于 Session/Draft。冻结配置记录：

- 来源 ID；
- 来源类型；
- revision；
- 所选条目 ID、标题和可选摘要。

正文内容不复制进公开测试资产，也不默认进入系统提示词。

## 6. 冻结配置

`Resolved Opening Configuration v2` 由服务端根据冻结 Draft 重建，包含：

- Session 与 draft revision；
- 目标卡 ID 与 revision；
- Profile 精确版本；
- Consumer 精确版本；
- 字段值；
- 启用模块与数据；
- 资料证据；
- 初始条件。

它不包含：

- 运行期 Provider/Adapter；
- 运行期实体 ID；
- `playable` 状态；
- 模型输出；
- 完整人物卡或世界书正文。

## 7. Request 与 Receipt

`Opening Request v1` 是最小消费请求，只包含身份、revision、resolver version 和 Digest。

`Opening Receipt v1` 固定为 `opening_ready`，证明：

- 某份冻结配置被当前最小 Consumer 接收；
- 最小 ready 状态与冻结 Digest 绑定；
- 重复请求不会重复消费。

Receipt 不证明：

- 已进入 `playable`；
- 已生成开场正文；
- 已建立持续状态；
- 已支持自然语言游玩。

## 8. 数据权威

| 数据 | 权威 |
|---|---|
| 卡片、世界书、游戏与卡片 revision | DSH |
| 声明与 Profile | 卡片，校验后使用 |
| 字段和模块支持目录 | 共享插件 |
| Session、Draft、Snapshot、Request | 共享插件宿主侧 |
| 最小 ready 状态与 Receipt | 共享 GameMode |
| Playable 状态与历史 | 第二阶段 |

浏览器只能持有投影和短期 UI 状态。

## 9. 错误与恢复

- 卡片/资料变化：旧 Draft 或未消费 Snapshot 失效；
- 并发写入：revision 冲突，不覆盖；
- 消费结果不确定：进入 `outcome_unknown` 并按原 Request 核对；
- Consumer 不可用：不写成功状态；
- Receipt 语义不匹配：拒绝恢复为成功；
- 刷新、重启、插件停用和重新启用：只恢复既有持久状态，不重新初始化。

## 10. 明确禁止

- 不要求玩家为开局重新导入卡片；
- 不建立第二套卡片或世界书库；
- 不把宿主 `openingSetup v2` 直接当成 Session/Draft 模型；
- 不让卡片声明证明 Consumer 已执行；
- 不让浏览器提交 Receipt 或成功状态；
- 不把 `opening_ready` 写成 `playable`；
- 不把测试 Profile 或真实卡正文复制进生产包。
