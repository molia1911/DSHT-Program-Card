# Release 存储、容量与引用安全

- 状态：9A 已确认；首版采用 archive-only，物理删除后置
- 日期：2026-12-13
- 影响范围：卡级制品存储、Release 删除、Session 引用、插件数据容量和 7F 清理边界
- 前置记录：[`0010-unified-lifecycle-and-authority.md`](./0010-unified-lifecycle-and-authority.md)

## 1. 问题

Release 是卡级不可变制品，Session 是单局数据。若 Release 可以被物理删除，系统必须知道是否仍有 Session 引用它。

宿主当前没有公开“枚举全部对局”的能力；7F 又明确不建立插件级对局索引。因此需要区分：

- 不允许可浏览、可恢复的第二套对局目录；
- 是否允许最小、只用于引用完整性和删除保护的反向引用 sidecar。

## 2. 决策

采用最小例外：

> 不建立可浏览、可恢复的第二套对局目录；允许保存仅用于 Release 引用安全和删除保护的 `ReleaseUsageLedger`。

该 ledger：

- 按 `releaseId` 分片；
- 从 Release 删除入口查询；
- 不提供全局对局浏览；
- 不保存正文或 Session 内容；
- 不用于恢复 Session；
- 不进入 Release 不可变 payload 或 `releaseDigest`。

## 3. 数据形态

```text
ReleaseUsageLedger
  schemaVersion
  releaseId
  releaseDigest
  usageProtocolVersion
  coverage:
    state: complete | partial | unknown
    trackedFromPublishedAt
    coverageStartedAt
    legacySessionsMayExist
  refsRevision
  refs[]:
    usageRefId
    sessionId
    gameId
    state: reserved | live | removed
    reservedAt
    updatedAt
  lastReconciledAt
```

删除判断必须读取 refs 和 coverage；不能只依赖计数或空数组。

## 4. 写入顺序

创建带 Release 的 Session：

```text
1. 校验 Release 可用于新 Session
2. 生成 usageRefId
3. 在 ReleaseUsageLedger 写入 reserved
4. 提交 Game Data，Session 内含同一 releaseRef + usageRefId
5. 读回 Session 成功后标 live
6. 任一步失败，只能让 Release 更不可删
```

删除或归档：

- 归档不改 ledger；
- `onGameRemoved` 将已知引用标记 `removed`；
- 不对已删除游戏调用 `saveGameData`；
- `onGameRemoved` 失败时保留旧引用；
- 读取失败、ledger 损坏或版本未知时阻止物理删除。

## 5. 物理删除门禁

Release 物理删除必须同时满足：

1. 所有 Session 都由带 ledger 的版本创建；
2. ledger 可读、版本已知、Digest 对齐；
3. `coverage.state=complete`，覆盖起点不晚于 Release 发布，且不存在协议启用前的旧 Session；
4. 所有 `reserved/live` 引用都能精确按 `gameId` 对账归零或确认删除；
5. Release 不是当前 Binding 目标；
6. 不存在未完成交接；
7. 删除后不能复活；
8. 所有失败均失败关闭。

如果无法满足，只允许 `revoke/archive`。

## 6. 9E 首版策略

首版只开放：

- `revoked`
- `archived`

物理删除作为后续能力，必须等待：

- ledger Schema 和容量门禁；
- 跨存储对账；
- 删除回放测试；
- 旧 Session 兼容；
- 插件数据容量实测。

## 7. 容量

卡级 Program Model/Release 保存在卡级程序制品区，Session 只保存引用。

容量门禁必须在 9B 前实测：

- plugin data 总上限；
- 单卡制品上限；
- 单 Release 上限；
- Release 历史数量；
- ledger 上限和压缩；
- 单局 Envelope 的 224 KiB 限制；
- Runtime 历史不进入 Envelope。

在容量未知或不足时，不得复制 Release 到 Session，也不得截断 Digest 或引用伪造成功。

首版容量规则：单个 Release 最多登记 `4096` 个引用；达到上限时第 `4097` 个新 Session 失败关闭，不得静默丢弃引用。

## 8. 7F 边界修订

7F 的“不建立插件级对局索引”细化为：

> 不建立可浏览、可恢复、可管理全部对局的第二套目录；允许保存仅用于 Release 引用完整性和删除保护的最小反向引用 sidecar。

该 sidecar 不能被 UI 当作游戏历史，也不能替代宿主 `onGameRemoved`。

## 9. 门禁

- Session 的 `releaseRef` 与 `usageRefId` 同一次 Game Data 提交写入；
- `reserved → live → removed` 幂等；
- `usageRefId`、`sessionId` 和当前活动 `gameId` 在服务端校验中唯一；
- `removed` 后不得回到 `live`；
- 归档不改 ledger；
- 删除对局只更新已知引用；
- Release payload Digest 不因 ledger 变化；
- ledger 缺失或损坏时只能阻止删除；
- `coverage` 不是 `complete` 时只能阻止物理删除；
- 不扫描或猜 `gameId`；
- 删除预览只读取 ledger 已记录的引用；
- archive-only 路径始终可用。
