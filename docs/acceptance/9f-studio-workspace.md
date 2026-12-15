# 9F 完整独立 Studio 工作区验收

- 阶段：9F 完整 Studio 工作区（浅色合稿实施）
- 日期：2026-12-15
- 候选：`dsht-program-card@0.1.0-rc.64`
- 判定：`technical-preview`；完整 Studio 工作区已实现并完成隔离宿主只读实测，不代表正式发布或第三方 Adapter 兼容完成
- 后续完成：配置导入/导出 UI 与显式保存流程在 `rc.65` 补齐，见 [`9e-config-import-export.md`](./9e-config-import-export.md)
- 相关决策：[`0016-studio-workspace.md`](../decisions/0016-studio-workspace.md)

## 1. 范围与门禁

- Studio 使用已确认的浅色 B 五步工作流，吸收 A 的审阅/发布检查栏和 C 的 Runtime 只读试读；
- 不改动宿主人物卡编辑区，不把 Runtime 深色皮肤扩展到整个 Studio；
- 真实卡目录保持只读；实现只在卡片级 Studio 插件数据中保存有界模型、Release 与设置；
- 未注册目标 Adapter 时保持 `unavailable`；无 Adapter 不伪造 Receipt、模块或引擎能力；
- 沙盘字段 Schema 由显式 Adapter 声明，Studio 不冒充规则引擎；模块单局初始值仍由 Opening 冻结。

## 2. 服务端契约

- `program-studio.mjs` 新增只读 `readTargets` 与 `previewStudio`；
- 窄 RPC 新增：
  - `read-targets`：返回当前卡可解析的目标候选、必需模块、能力 Digest 与当前目标快照状态，不写 Record；
  - `preview`：只读草稿或指定 Release，返回有界场景摘要、模块字段、受控展示解析结果与 `previewOnly: true` 边界；不创建 Session、不写 sidecar、不调用模型、不生成 Receipt；
- 试读在解析宿主素材前通过 `getGameCardId` 校验当前对局确实绑定所编辑卡；不匹配或缺失时保持 `unavailable`；
- `saveModel` 修复受控展示清除 bug：显式提交空的 `inherit/none/无立绘` 配置会删除旧展示；
- 目标模型保存时强制校验 `stateVariables` 与启用目标模块派生字段一致，拒绝篡改；
- 目标模型构建前重新解析当前 Adapter 能力并比对 `capabilityDigest`，失效时以 `PROGRAM_STUDIO_TARGET_STALE` 失败关闭；
- `readStudio` 增加只读 `usageSummary`，只暴露每 Release 的 `reserved/live/removed/protected` 计数，不暴露 `gameId/sessionId/usageRefId`。

## 3. 前端入口与结构

- 保留右侧“通用开局”面板中的卡片级 `Studio` 按钮；
- `openProgramStudioWorkspace` 通过宿主公开 `tavernUi.openOverlay` 打开独立全屏层；
- 使用 `dismissible: false`，由 Studio 自己处理 Esc、未保存关闭确认和焦点回收；
- 重复打开会关闭旧工作区，插件卸载会关闭活动 Studio overlay；
- 旧的内嵌 Studio 模态框不再作为活动入口。

五步流程：

1. **卡片与来源**：展示宿主卡名、revision、模型 Digest、受限来源集合与已知限制；提供生成/重新生成确认；
2. **程序模型**：编辑默认模板、允许行动、最小规则、限制、必须确认项；显式保存，保留 revision 冲突提示；
3. **模块与字段**：只读展示 Adapter 字段 Schema 与读回声明；显式选择目标 Adapter/模块；未保存时阻止切换目标；`unavailable` 时保持失败关闭；
4. **外观与试读**：受控主题/背景/立绘编辑；调用只读 `preview`；试读窗明确标注未创建 Session、未写 sidecar、未调用模型，输入区不可提交；
5. **构建与发布**：Build、Publish、Release 详情/差异、显式 Binding、Archive 与 Revoke 确认；禁止在未保存或过期 Build 上发布。

## 4. 自动化验证

- `packages/dsht-program-card/tests/program-studio-view.test.mjs`
  - 真实数据展示，不含演示卡硬编码；
  - 显式保存载荷、revision、未保存状态与受控展示清除；
  - 目标能力选择、必需模块约束、`unavailable` 失败关闭与未保存阻断；
  - 试读只调用 `preview`，不调用 scene-runtime 写入接口，过滤不安全资产 URL；
  - Build / Publish / Binding / Archive / Revoke 参数与确认流程；
  - overlay 创建、关闭与 `dismissible: false`；
- `program-studio.test.mjs`：展示清除、目标字段防篡改、目标能力过期阻断、只读目标解析、只读试读、UsageSummary；
- `program-studio-host-handlers.test.mjs`：`read-targets` / `preview` 严格参数校验；
- `opening-setup-gate-view.test.mjs`：Studio 通过宿主 overlay 打开，不创建内嵌模态框，卸载释放；
- 完整 `npm run check` 通过：Node 核心测试 765 项、fixture 51 项、Python 263 项、23 个生产 Schema、81 个生产源文件、3 个入口文件；`git diff --check` 通过。

## 5. 隔离宿主验收（rc.64）

- 宿主：隔离 4E Profile，`http://127.0.0.1:3382/`，DSH Tavern `3.6.0` / 提交 `a540d11`；
- 备份：`plugin-backups/dsht-program-card-rc63-before-rc64-20261215-051500`；
- 安装：通过宿主 `card-upload` + `installUserPluginUpload` 安装 `0.1.0-rc.64`；
- 重启后：
  - `dsht-program-card@0.1.0-rc.64` 为 `loaded`，PID `1182638`；
  - `.tavern-status.json.ok = true`；
  - 16 个卡片文件与 52 个 plugin-data 文件哈希与安装前一致；
  - 没有新增 Studio 相关启动错误；
- 浏览器实测（以隔离 test-only 卡 `4E Card A - Arrival` 为例）：
  - 真实宿主右侧面板 → `Studio` → 全屏浅色工作区打开；
  - 第 3 步正确显示生产组装 `sandboxModeAvailable=false` 对应的目标能力 `unavailable` 与 scene-core 参考契约；
  - 第 4 步渲染只读试读窗，显示“未创建 Session / 未写入 Runtime sidecar / 未调用模型”；受控槽位在未声明时显示“跟随界面 / 未启用 / 未声明”；
  - 第 5 步显示 Build、Binding 与 Release 空态，发布/绑定入口保持显式；
  - 1440×900 下根宽度 1440、无页面级横向溢出；390×844 下根宽/滚动宽均为 390、无横向溢出；
  - Studio 相关 `pageerror` / console error 为 0；
  - 整个只读浏览过程后卡片与 plugin-data 哈希保持不变；
- 候选校验：
  - Package Digest：`sha256:d91ed33fefb9162d21b85bcc258e22ef22c050a14623447ec65640fafda20ec1`
  - ZIP SHA-256：`7d2a59f0e838a22a06365ba41a9ff2873012bc687c04138d6f23109e125f09a4`

## 6. 未完成与边界

- 真实第三方 Adapter 仍未接入；生产候选的沙盘目标路径继续显示 `unavailable`；
- 目标模块字段的本局初始值继续由 Opening 填写和冻结，不在 Studio 制造卡片级字段值；
- 显式 Adapter 的终端通讯投影契约已在 `rc.65` 实现，见 [`9f-terminal-projection.md`](./9f-terminal-projection.md)；候选装配未内置第三方通讯数据源；
- DSHT 配置导入/导出 UI 已在 `rc.65` 实现，只生成卡片级新草稿，不创建宿主对局、不覆盖旧 Release/Session；Release 物理删除仍为后续项；
- 正式公开分发、License、`.dshcard` 与指定第三方卡优先级仍未决定；本轮不宣称 9X 全部收尾完成。
