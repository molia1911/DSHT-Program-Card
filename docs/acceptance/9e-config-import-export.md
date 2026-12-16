# 9E DSHT 配置导入/导出验收

- 阶段：9E 配置复用与 Studio 导入/导出
- 日期：2026-12-15
- 候选：`dsht-program-card@0.1.0-rc.65`
- 判定：`technical-preview`；实现的是 DSHT 自有卡片级配置交换，不是宿主存档，也不代表第三方 Adapter 兼容完成
- 相关决策：[`0017-config-import-export-and-issue-process.md`](../decisions/0017-config-import-export-and-issue-process.md)

## 1. 目标与边界

- DSH-Tavern 宿主继续负责新建对局、分支和完整存档导入/导出；
- DSHT 只在 Studio 中交换自己的卡片级 Program Model 配置，用于复用旧配置并微调后开启新局；
- 导出不包含人物卡、世界书或开场正文，不包含任何 Opening 草稿、Release、Build、artifact、
  Binding、UsageLedger、Runtime 回合、Receipt、Session 或 `gameId`；
- 导入先只读校验并预览，只有玩家明确点击“保存为新草稿”才写入当前 Studio 记录；
- 导入不创建宿主对局，不 Build、不 Publish、不 Bind、不 Freeze，不修改旧 Release 的
  `releaseRef` 或既有 Session；沿用现有模型变更语义，把已有 Binding 标为 `needs_review`。

## 2. 配置格式

新增机器 Schema [`dsht-program-config-v1.schema.json`](../../schemas/flyleaf-program-config-v1.schema.json)，
顶层严格白名单：

```json
{
  "format": "dsht-program-config",
  "schemaVersion": 1,
  "exportedAt": 0,
  "cardRef": { "cardId": "…", "cardRevision": 0 },
  "sourceSetRef": { "sourceDigest": "sha256:…", "sources": [], "ruleVersion": "…" },
  "engineProfileRef": { "profileId": "…", "profileVersion": "…", "contractVersion": 1 },
  "target": null,
  "model": {
    "defaultTemplate": {},
    "presentation": {},
    "stateVariables": [],
    "modules": [],
    "allowedActions": [],
    "minimumRules": [],
    "limitations": [],
    "requiredConfirmations": []
  }
}
```

- `sourceSetRef` 只保存有界来源 ID、类型、名称、条目数与 Digest，不保存条目正文或开场正文；
- 目标 Adapter 配置只保存 `adapterId / adapterVersion / capabilityDigest / enabledModuleIds`，
  文件中的完整 `targetCapability` 字段会被拒绝；导入时由当前注册表重新解析并重建字段 Schema；
- 文件上限 `256 KiB`，要求无损 JSON、严格顶层/嵌套字段白名单、合法 SHA-256 与受控展示槽位；
- 旧版 v1 场景快照模型不能直接导出，需要先重新生成或迁移为 Program Model v2。

## 3. 服务端与 RPC

`program-studio.mjs` 新增只围绕配置的动作：

1. `exportConfig({ cardId, releaseId? })`：只读导出当前已保存模型或指定 Release 的模型配置；
2. `previewConfigImport({ cardId, config })`：只读校验并返回兼容性摘要与 Build 诊断，绝不写仓库；
3. `applyConfigImport({ cardId, expectedRevision, config })`：仅在用户确认后写入新的 Program Model
   revision，重新执行全部校验并检查 Studio revision 冲突。

校验顺序包括：文件大小与 JSON 结构 → 包格式/版本 → 当前卡片 ID 与 revision → 重新分析来源集合
并与 `sourceSetRef` 比较 → 当前 Engine Profile → 目标 Adapter 能力 Digest → 启用模块与必需模块
→ 由当前目标能力重新派生的 `stateVariables` → Program Model 合法性与 Build 诊断。
不匹配或篡改均失败关闭，已有 Studio 记录保持不变。

窄 RPC 新增：

- `export-config`（允许可选 `releaseId`）；
- `preview-config-import`；
- `apply-config-import`（必须携带 `expectedRevision`）。

## 4. Studio UI

- 第 1 步提供“导入配置”“导出当前配置”；即使当前卡还没有模型，也能在第 1 步直接导入配置；
- 导出为本地 JSON 下载；有未保存修改时阻止“导出当前配置”，避免误导出旧版本；
- Release 详情提供“导出此版本配置”；
- 选择文件后显示只读“导入配置预览”，包含卡片 revision、当前 Studio revision、来源 Digest、
  Engine Profile、目标能力、启用模块、Build 状态与诊断；
- 预览阶段提供“取消导入”和“保存为新草稿”；若当前草稿有未保存修改，保存前会弹出覆盖确认；
- 保存成功后进入普通 Studio 编辑流程；界面明确说明不会创建宿主对局或改写旧 Release/Session。

## 5. 自动化验证

- `program-studio.test.mjs`：
  - 白名单导出，确认不含卡片/世界书/开场正文、Release、Binding、Session 或 Runtime 状态；
  - 预览只读，不改 Studio 数据；显式 apply 才写入并递增模型 revision；
  - 无已有模型时导入创建 `modelRevision: 1`；已有 Release、artifacts 与 Binding 指向保持不变；
  - 版本不匹配、未知字段、注入 `targetCapability`、来源/模块/Profile 不匹配、超限、卡片 revision
    变化均失败关闭且不写库；
  - 显式目标配置可往返，导入时按当前注册表重建能力快照，篡改状态字段或能力 Digest 被拒绝；
- `program-studio-host-handlers.test.mjs`：新增三个 RPC 的白名单、revision 与配置对象校验；
- `program-studio-view.test.mjs`：导出下载、未保存禁止导出、导入预览不写、取消不写、确认保存才写、
  无已有模型时入口可用，以及脏草稿覆盖确认。

本轮仓库校验结果见 `9g-internal-beta-readiness.md` 与 `STATUS.md` 的最终记录。

## 6. 边界与后续

- 当前每张卡只有一个可编辑 Program Model 槽位，因此“导入不覆盖”指预览阶段不写库，只有玩家
  明确保存后才生成新的模型 revision；不保留多个并行草稿；
- Opening 的按局草稿与开场正文不纳入 v1 配置包；若未来需要复用开局/沙盘初始值，应另行设计
  只保存结构化引用与值的配置格式；
- Release 物理删除依旧后置；DSHT 配置导入/导出不承担该职责。
