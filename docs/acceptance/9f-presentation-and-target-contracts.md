# 9F 受控展示槽位与目标能力契约验收

- 阶段：9F 非视觉底座验收（Runtime 书脊工作台见 `9f-runtime-book-workspace.md`）
- 日期：2026-12-15
- 候选：`dsht-program-card@0.1.0-rc.62`
- 判定：`technical-preview`；本轮记录非视觉底座与三份方案草稿，完整 Studio 工作区已在后续 `rc.64` 完成并见 [`9f-studio-workspace.md`](./9f-studio-workspace.md)
- 相关决策：[`0013-confirmed-9d-9f-scope.md`](../decisions/0013-confirmed-9d-9f-scope.md)、[`0014-runtime-book-workspace.md`](../decisions/0014-runtime-book-workspace.md)

## 1. 边界

- 本产品是宿主引擎适配层，不是通用游戏引擎；
- 通用 Runtime 只接受产品白名单中的主题、背景、立绘槽位，不接受任意可执行卡片 HTML、CSS、JavaScript、内联样式或任意 URL；
- 第三方自定义界面继续由各自 Adapter/GameMode 承载；
- 沙盘只处理模块、字段、变量 Schema、初始值、交接与投影，不在插件内执行动作、事件、经济、战斗或公式结算；
- 普通卡、MVU、`<initvar>`、`<stat_data>` 只作为源内容分析，不自动转译成程序式 Runtime；
- 完整 Studio 与沙盘 UI 动工前必须先给 2–3 个具体方案并等待项目所有者选择。

## 2. 受控展示槽位

### 2.1 抽象契约

新增 [`dsht-runtime-presentation-v1.schema.json`](../../schemas/flyleaf-runtime-presentation-v1.schema.json)，
并在 Program Model v2 的 `model.presentation` 中可选保存：

```json
{
  "schemaVersion": 1,
  "themeId": "inherit | deep | mist",
  "background": { "kind": "none | card-cover" },
  "portraits": [
    {
      "slotId": "portrait-1",
      "characterName": "示意角色",
      "source": "none | cast-asset"
    }
  ]
}
```

- Release 只保存抽象槽位声明；URL、媒体类型、字节内容和任何可执行样式都不进入模型/Release；
- `characterName` 拒绝控制字符与 `<`/`>`，`slotId` 使用受限标识符；未知字段全部失败关闭；
- Studio 最小管理模态框允许编辑主题、背景槽位与最多 8 个立绘槽位；完整 Studio 视觉方案仍待选型。

### 2.2 服务端解析与 Runtime 投影

- `runtime-presentation.mjs` 在读取时通过插件注入的宿主资产解析器，仅接受宿主返回的
  `/api/dsh-tavern/...` 资源 URL，并拒绝 `http(s)`、`data:`、`javascript:`、相对路径穿越、反斜杠和超长 URL；
- 宿主没有封面或没有匹配角色时，槽位保持 `unavailable`；`source: "none"` 保持 `disabled`；
- `scene-runtime` 校验 Release 中的 abstract presentation，再把解析后的只读 `presentation` 附加到客户端投影；
- 解析结果不进入 Program Session、Runtime sidecar、State Digest、回合历史或模型 Prompt；
- Runtime 界面按白名单主题设置 `data-theme` / `data-presentation-theme`，背景图只在状态为
  `available` 且 URL 通过前端二次校验时渲染；立绘只在“人物”工作台页签中显示已解析的宿主资产，
  缺失槽位显示“暂无立绘”，不伪造图片或名称。

## 3. Studio 的目标能力与模块契约

### 3.1 Program Model

Program Model v2 增加可选 `model.targetCapability` 快照与目标模块列表，来源只能是服务端显式
Target Capability Registry：

- 绑定 `adapterId / adapterVersion / engineFamily / engineVersion / gameMode`；
- 固定 `variableSchemaId / variableSchemaVersion / capabilityDigest` 与当前 `cardRef`；
- 保存目标声明的模块、字段类型/范围、必填项和 `readbackFields`；
- 不复制目标卡正文，也不保存任何执行规则或公式。

### 3.2 Studio 服务与 RPC

- `createProgramStudioService` 可注入 `targetCapabilityRegistry` 与 `sandboxModeAvailable`；
- `readStudio` 返回目标能力摘要；生产组装保持 `sandboxModeAvailable: false`，结果显示
  `unavailable` 与原因，不泄露或伪造可用目标；
- 新增 `select-target` 窄 RPC：
  - 仅在显式启用且注册了目标能力时可用；
  - 以 `adapterId` 和可选 `enabledModuleIds` 选择模块；必需模块不能被关闭；
  - 未知模块、卡 revision 不匹配、未选模块、字段路径无法投影均失败关闭；
  - `adapterId: null` 可显式回到 `scene-core` 参考模型；
- `buildModel` 对目标绑定校验必需模块与字段，不再强制要求 `scene-core`；
- `publishRelease` 对目标绑定写入目标 `runtimeContractRef`、模块与 `requiredModuleIds`，但所有规则执行仍归目标 Adapter；
- `scene-runtime` 对目标 Adapter Release 以 `SCENE_RUNTIME_CONTRACT_UNAVAILABLE` 拒绝，不能冒充目标引擎；
- 默认 `targetCapabilityRegistry` 为空时，沙盘目标选择与构建路径失败关闭，不隐式转换普通卡。

## 4. 三份界面草稿（仓库外）

为满足“完整 Studio/沙盘 UI 开工前先给 2–3 个具体方案”的门禁，本轮只提供静态草稿，
尚未把这些草稿施工成产品页面：

- **方案 A · 三栏工坊**：左侧卡片/Release 卷架、中间模块与字段表、右侧审阅/发布/回滚检查器；
  面向密集技术操作与多版本管理。
- **方案 B · 卷宗工作流**：五步向导（来源 → 模型 → 模块与字段 → 外观 → 发布），右侧实时草稿摘要；
  面向首次使用与非开发用户，降低单屏信息量。
- **方案 C · 舞台与控台**：左侧稿本、中间字段/外观编辑、右侧 Runtime 书卷 + 手机试读窗，底部版本时间线；
  强调 Studio 与 Runtime 的沉浸一致性和即时预览。

三份草稿均为自包含 HTML 与 1440×900 截图，不属于生产包，也不写入真实卡内容。是否采用
某一方案、或组合其局部，等待项目所有者明确选择后再开始完整 UI 施工。

## 5. 自动化验证

- `packages/dsht-program-card/tests/runtime-presentation.test.mjs`
  - 白名单主题/背景/立绘；拒绝可执行标记、任意 URL 与未知字段；
  - 宿主资产解析成功/缺失/禁用；
  - 恶意宿主 URL 被二次过滤；
- `packages/dsht-program-card/tests/program-studio.test.mjs`
  - 受控 presentation 持久化、Release manifest 与非法标记拒绝；
  - 显式目标能力选择、必需/可选模块、状态变量投影、Release 目标契约、清除目标；
  - 生产组装无沙盘能力时失败关闭；
- `packages/dsht-program-card/tests/program-studio-host-handlers.test.mjs`
  - `select-target` 参数白名单与失败关闭；
- `packages/dsht-program-card/tests/scene-runtime.test.mjs`
  - Release presentation 解析后进入只读投影、不进入 Runtime/Session/Digest；
  - `scene-core` 拒绝目标 Adapter Release；
- `packages/dsht-program-card/tests/opening-flow-view.test.mjs`
  - Runtime 主题属性、背景宿主 URL 与立绘槽位渲染；
  - 非可信 URL 不渲染。

## 6. 尚未开始 / 后续门禁

- 后续 `rc.64` 已完成通过宿主 `openOverlay` 打开的独立全屏 Studio 工作区；`registerPanel({ id: "studio" })` 不作为本次入口，因为宿主侧栏面板依赖当前 `gameId`；
- 受控外观编辑与只读预览已并入完整 Studio；沙盘字段 Schema 由显式 Adapter 声明，Studio 提供只读展示与模块选择，目标模块单局初始值仍由 Opening 冻结；
- 三份草稿已由所有者评审并合并为浅色 B 流程 + A 审阅侧栏 + C 只读试读；
- 后续仍待：多 Profile/多目标作者工具增强、真实第三方 Adapter 与读回证明、Release 物理删除；
- 真实第三方卡 Adapter 与读回证明仍未接入；
- 终端通讯受控投影契约与 DSHT 配置导入/导出已在 `rc.65` 完成，分别见 [`9f-terminal-projection.md`](./9f-terminal-projection.md) 与 [`9e-config-import-export.md`](./9e-config-import-export.md)；生产装配未内置第三方通讯数据源，没有 projector 时仍显示明确空态；
- 不在本轮声称 9F 全部完成或具备正式发布质量。
