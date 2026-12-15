# 9E 版本锁定、回滚、归档与引用保护验收

- 阶段：9E 生命周期技术验收
- 日期：2026-12-15
- 候选：`dsht-program-card@0.1.0-rc.62`
- 判定：`technical-preview`；9E 核心不变量与 DSHT 配置导入/导出已闭合，Release 物理删除仍按边界后置
- 相关记录：[`0010-unified-lifecycle-and-authority.md`](../decisions/0010-unified-lifecycle-and-authority.md)、[`0012-release-storage-and-reference-safety.md`](../decisions/0012-release-storage-and-reference-safety.md)、[`0013-confirmed-9d-9f-scope.md`](../decisions/0013-confirmed-9d-9f-scope.md)、[`0017-config-import-export-and-issue-process.md`](../decisions/0017-config-import-export-and-issue-process.md)

## 1. 已确认口径

- 旧 Session 永久锁定创建时的精确 `releaseId + releaseDigest`；
- 发布新 Release 不自动改变 Binding，也不修改既有 Session；
- Binding 切换/回滚只影响之后的新局，且必须显式选择；
- 旧局不原地升级；不增加插件内“新建宿主对局”入口，复用旧配置并微调改由 DSHT 自有配置导入/导出生成新的可编辑草稿；
- 被 Session 引用的 Release 不允许静默删除；首版只开放 Archive/Revoke，物理删除继续保持后置；
- 系统不建立插件级全局对局索引；
- `scene-core` 是自有参考 Consumer，不是宿主 GameMode 或第三方引擎。

## 2. 实现结果

### 2.1 Studio Release 与 Binding

- `publishRelease` 只追加不可变 Release 与 artifacts，不再自动改 Binding；
- 新增 `select-binding`：校验 Release 属于当前卡、处于 `published` 且卡 revision 匹配，然后显式更新 Binding；
- Binding 回滚是对历史 Release 再次执行 `select-binding`，只增加 `bindingRevision`，不改变任何 Release payload 或 Session；
- Release 历史不再按“最近 10 个”静默裁剪；现有数据存储超限时写入失败关闭，不丢弃被引用 Release；
- 新增 `archive-release` / `revoke-release`：只改 `lifecycleStatus`，`releaseDigest` 保持不变；归档/撤回会把指向它的 Binding 投影为需复核/阻断；
- Studio 最小管理界面补充“设为下一局默认 / 归档 / 撤回”，旧局继续读取锁定 Release，其中 Archived 可读、Revoked 失败关闭；
- 新增卡片级 `UsageLedger` 分片，字段严格遵循 `dsht-release-usage-ref-v1`：仅用于引用保护，不提供对局浏览、恢复或第二套历史；容量上限 4096 引用，达到上限时新引用失败关闭。

### 2.2 冻结时锁定与 Session

- `freezeOpeningSetup` 在保存冻结快照后调用 `lockFrozenSession`：
  - 读取当前 active Binding 与精确 Release；
  - 写入 `programSession.status = "frozen"` 的 sidecar；
  - 先写 UsageLedger 的 `reserved`，再保存 Session sidecar；
- 首次 Runtime `initialize`：
  - 如已有 frozen Program Session，使用其中锁定的 `releaseRef`，不再读取可能已经改变的 Binding；
  - 写入 Runtime sidecar 后确认 `reserved → live`；
  - 无 frozen sidecar 的旧数据保留兼容路径；
- 重新冻结且尚未进入 Runtime 时，旧 `reserved` 引用被标记 `removed`，新快照写入新的引用，不向陈旧状态静默复用；
- `onGameRemoved` 对已知引用标记 `removed`，不向已删除对局调用 `saveGameData`；插件重启后无法对账的引用保持保守不删。

### 2.3 生命周期语义

| 场景 | 行为 |
|---|---|
| 新 Release 发布 | 不自动改变 Binding；仅新 Release 可被显式选中 |
| Binding 切换/回滚 | 只影响之后的新 Session；旧 Session 仍读取原锁定 Release |
| Release Archived | 旧 Session 继续读取/推进；不能用于新建 Binding 或首次 Runtime 初始化 |
| Release Revoked | 所有读取/推进失败关闭并保留原数据；不能新建 Binding |
| Session 冻结后、Runtime 启动前改 Binding | 首次 Runtime 仍使用冻结时 Release |
| 物理解除/删除 Release | 本版不开放；Archive/Revoke 始终可用 |
| 宿主 fork | 复制的异主 per-game 数据（含 `programRuntime` / `openingSession` / 冻结快照）被整体清空；新 game 不沿用源局 runtime、turns、`usageRefId` 或开场状态，源局不受影响 |

### 2.4 同卡双 Session

- 自动化覆盖两个同卡 Session（不同 gameId、不同冻结快照）锁定不同 Release，Binding 改变后互不影响；
- 另一组隔离宿主实机数据保留同卡 5 个 Session（`scene-core` 交接），升级 `rc.62` 后均可只读恢复；没有全局对局列表被创建。

### 2.5 “复制为新局”的撤回与配置复用边界

此前将“复制为新局”设计成由插件请求宿主创建新对局的路径；复核后确认新建对局属于
DSH-Tavern 宿主的职责，因此撤回该方向，不向宿主请求新局/分支创建接口，也不在 DSHT
内增加新建对局入口。本轮明确处理了：

- 新对局由玩家在 DSH-Tavern 原生入口创建，宿主负责新的宿主 Session、Chat 与 `gameId`；
- fork 事件通过 `resetForkedGame` 清理目标 game 中从源 gameId 复制来的 per-game 数据，不会继承源局的运行状态或开场状态；
- 不把 Session 或 Runtime 状态当作控制台/测试脚本可伪造的对象；
- 复用旧配置并微调改由 DSHT 自己的配置导入/导出完成：导出只包含 DSHT 自有配置，导入生成当前卡片的新可编辑草稿并校验卡片、模块、Profile 与目标能力兼容性，不覆盖旧 Release、Binding 或 Session，不复制 Runtime 回合、Receipt 或 UsageLedger 引用。

该配置导入/导出能力已在 `rc.65` 实现并通过自动化验证，详见
[`9e-config-import-export.md`](./9e-config-import-export.md)。它只处理卡片级 Program Model 配置，
不承担宿主新建对局、分支或完整存档职责。

## 3. 自动化验证

- `packages/dsht-program-card/tests/program-studio.test.mjs`
  - 发布不自动绑定；显式 `selectBinding` 与回滚；
  - Archive/Revoke 保持 Digest、阻断新 Binding、归档/撤回错误码；
  - UsageLedger reserve/confirm/remove 幂等，移除后不可复活，同局冲突失败关闭；
  - 11 个 Release 不静默裁剪，旧 artifact 仍可读。
- `packages/dsht-program-card/tests/program-studio-host-handlers.test.mjs`
  - 新增 `select-binding`、`archive-release`、`revoke-release` 的严格参数校验；
- `packages/dsht-program-card/tests/scene-runtime.test.mjs`
  - 冻结锁 Release、Binding 变化不影响首次初始化；
  - Archived 旧局可读/可推进、Revoked 失败关闭；
  - UsageLedger reserve/confirm/remove；
  - fork 异主 sidecar 忽略并清除；
  - 同卡两个 Session 锁定不同 Release；
  - 目标 Adapter Release 不会被 `scene-core` 冒充执行；
- `packages/dsht-program-card/tests/opening-setup-gate.test.mjs`、`session-isolation.test.mjs`
  - 冻结后 sidecar 已锁定 Release，真实卡交接/恢复通过。

## 4. 隔离宿主升级复验

- 目标：隔离 4E Profile，`http://127.0.0.1:3382/`，DSH Tavern `a540d11`；
- 升级前备份活动插件与插件设置，记录卡片 16 个文件、plugin-data 52 个文件哈希；
- 通过宿主 `card-upload` + `installUserPluginUpload` 安装 `0.1.0-rc.62`（升级前备份 `plugin-backups/dsht-program-card-rc61-before-rc62-20261215-024914`），重启后：
  - `dsht-program-card@0.1.0-rc.62` 状态为 `loaded`，PID `1118470`；
  - `.tavern-status.json.ok = true`，启动后日志无新增插件错误；
  - 卡片 16 个文件与 plugin-data 52 个文件哈希与升级前完全一致；
  - 已有 5 个 `scene-core` Session 均可只读恢复，revision 分别为 `2 / 2 / 2 / 4 / 2`，锁定 Release 均为 `0.1.0`；
  - 既有 Studio 记录仍可读，生产组装下 `targetCapabilities.sandboxModeAvailable = false`。

## 5. 未完成与限制

- 不开放 Release 物理删除；物理删除等待完整 ledger 对账、跨存储恢复测试与容量实测；
- DSHT 配置导入/导出已完成：只导入/导出卡片级 Program Model 配置，预览不落库、确认保存才写入新草稿；不承担宿主新建对局、分支或完整存档导入/导出；
- 现有旧数据的 UsageLedger coverage 保守标记为 `partial`，因此不会为任何旧 Release 开放物理删除；
- 未建立可浏览的全局对局索引，未记录完整对话历史或复制卡正文。
