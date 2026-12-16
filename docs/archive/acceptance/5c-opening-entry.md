# 5C 基础入口、退出与恢复验收

- 状态：自动化验收与隔离宿主基础验收通过；Page 2–5 仍待 5D/5E
- 日期：2026-12-12
- 决策依据：[`0005`](../../decisions/0005-associated-card-opening-flow.md)
- 路线：[`roadmap-5x.md`](../roadmaps/roadmap-5x.md)

## 1. 范围

本记录验证产品二在旧工作台之前新增的会话级入口：

```text
已关联卡
  → 三种开局方式
      → 宿主原生开局
      → 场景开局
      → 沙盘开局（保留选项，能力未接通时禁用）
```

5C 只建立入口决定、退出语义、持久化和恢复基础。Page 2–5 的世界检测、起始包、开场白、审核与目标引擎交接仍属于 5D/5E。

## 2. 已验证场景

| ID | 场景 | 期望 | 自动化证据 |
|---|---|---|---|
| 5C-A01 | 宿主已导入普通卡，未关联 | 出现在关联管理列表 | `opening-setup-card-links.test.mjs` |
| 5C-A02 | 普通卡完成关联 | 不以旧 marker 或声明作为关联前提，保存 `cardId / name / revision` | `opening-setup-gate.test.mjs` |
| 5C-A03 | 未关联卡的新局 | 不显示产品二入口，继续宿主原流程 | `opening-setup-gate-view.test.mjs` |
| 5C-A04 | 已关联、可读、未决定的新局 | 显示宿主原生、场景、沙盘三种选项 | `opening-setup-gate.test.mjs`、`opening-setup-gate-view.test.mjs` |
| 5C-A05 | 打开三选一后点“暂不选择” | 不写开局决定，入口继续显示 | `opening-setup-gate-view.test.mjs` |
| 5C-A06 | 选择宿主原生开局 | 当前局写入 `native-opt-out`，入口消失，关联保留 | `opening-setup-gate.test.mjs`、`opening-setup-gate-view.test.mjs` |
| 5C-A07 | 原生退出后开同卡新局 | 新 `gameId` 不继承上一局退出，重新显示三选一 | `opening-setup-gate.test.mjs` |
| 5C-A08 | 选择场景开局 | 当前局保存 `scene / draft`，重入显示“继续场景开局” | `opening-setup-gate.test.mjs`、`opening-setup-gate-view.test.mjs` |
| 5C-A09 | 普通卡选择场景开局 | 保存本局决定；5C 时不启动仍要求旧声明的工作台；5D 已改为打开 Page 2 资料检测 | `opening-setup-gate-view.test.mjs` |
| 5C-A10 | 选择沙盘开局 | 选项保留；未接通时禁用并显示原因，不写虚假配置 | `opening-setup-gate.test.mjs`、`opening-setup-gate-view.test.mjs` |
| 5C-A11 | 刷新或进程重启 | 从同一局 Game Data 恢复开局决定，不写第二份状态 | `opening-session-repository.test.mjs`、`opening-setup-gate.test.mjs` |
| 5C-A12 | 插件总开关关闭 | 不注册本局入口，宿主原流程恢复；管理局仍可管理关联 | `opening-setup-gate-view.test.mjs` |
| 5C-A13 | 一局已存在 Opening Session 后再选原生退出 | 拒绝把已开始配置的局改成原生退出 | `opening-session-repository.test.mjs` |
| 5C-A14 | 旧存档没有开局决定字段 | 读取时迁移为 `openingDecision: null`，下一次写入持久化新字段 | `opening-session-repository.test.mjs` |
| 5C-A15 | 进入不同对局 | 开局决定按 `gameId` 隔离 | `opening-session-repository.test.mjs`、`opening-setup-gate.test.mjs` |
| 5C-A16 | 场景决定后卡片 revision 变化并重新关联 | 旧决定失效，不静默恢复；玩家重新选择后写入新 revision | `opening-setup-gate.test.mjs` |

## 3. 存储边界

开局决定保存在插件自己的单局 Game Data 信封中：

```text
openingDecision:
  schemaVersion
  mode              native | scene | sandbox
  status            native-opt-out | draft
  cardId
  cardRevision
```

约束：

- 不写入 MVU；
- 不创建第二套卡片或世界书存储；
- 不另建与 Opening Session 并列争写的游戏数据文件；
- 读取旧信封时补 `openingDecision: null`，不丢失原 Session、Draft 或 Snapshot；
- 原生退出一旦保存，本局不能被场景或沙盘覆盖；
- 存在 Opening Session 后不能再写入原生退出。

## 4. 尚未完成

- 隔离宿主中的视觉、点击、刷新和进程重启手工验收；
- Page 2 世界风格、资料范围和能力检测；
- Page 3 起始包与真实 Draft 恢复；
- Page 4 开场白；
- Page 5 审核、冻结和冲突分级；
- 场景起始包进入目标 `.dshcard` 引擎；
- 沙盘扩展变量、读回验证和风险提示。

因此本记录只证明 5C 基础入口不是空按钮或假持久化，不代表 5D/5E 已可游玩。

## 5. 隔离宿主基础验收

| 字段 | 值 |
|---|---|
| 宿主 | DSH Tavern 3.6.0 / DSH 0.2.2-rc.5 / 端口 `3382` |
| 候选版本 | `dsht-program-card@0.1.0-rc.5` |
| package Digest | `sha256:fb2e0dddbb425beede26c228715073791c0a72674bf5b61c1647d4ecb5715274` |
| ZIP SHA-256 | `4ffd3858a68032f6124aba4a9565c4605c7f0e0e72907b9c231f6bf6c075896b` |
| 回滚 | 安装前插件目录和插件设置已整目录备份并记录 SHA-256 |

已验证：

| 场景 | 结果 |
|---|---|
| 插件状态 | `.tavern-status.json` 为 `ok: true` |
| 安装版本 | 页面与 `package.json` 均为 `0.1.0-rc.5` |
| 已关联卡入口 | 出现“为《卡片名》选择这一次开局” |
| 三种方式 | 显示宿主原生、场景、沙盘 |
| 沙盘不可用 | 选项保留、按钮禁用并显示“沙盘配置尚未接通” |
| 直接关闭 | 点“暂不选择”后入口继续存在，不写正式选择 |
| 场景开局 | 保存本局场景决定，并打开兼容卡的现有草稿工作台 |
| 返回与刷新 | 刷新后入口显示“继续场景开局” |
| 进程重启 | 重启 `3382` 后仍显示“继续场景开局” |

未在本轮手工覆盖：

- 新局点击“使用宿主原生开局”后的完整视觉路径；该路径已有自动化覆盖；
- 新局重新显示三选一的人工点击回归；该路径已有自动化覆盖；
- Page 2–5 的新世界检测、起始包、开场白和审核页面。
