# 统一产品生命周期与数据权威

- 状态：9A 已确认；作为 Program Lifecycle v1 的当前设计依据
- 日期：2026-12-13
- 影响范围：Studio、Opening、Runtime、Lifecycle、卡级制品、单局 Session 和旧数据兼容
- 相关记录：[`0011-opening-information-architecture-v2.md`](./0011-opening-information-architecture-v2.md)、[`0012-release-storage-and-reference-safety.md`](./0012-release-storage-and-reference-safety.md)
- 契约：[`program-lifecycle-v1.md`](../contracts/program-lifecycle-v1.md)

## 1. 决策摘要

`DSHT Program Card` 是一个产品，不再使用“产品一/产品二”作为新的产品结构。

产品分为四个责任层：

```text
Studio
  → Opening
  → Runtime
  → Lifecycle
```

其中：

- Studio 负责卡分析、程序建模、Build 和 Release；
- Opening 负责单局起始包、开场选择和冻结；
- Runtime 负责消费已冻结 Session 的持续游玩；
- Lifecycle 横向管理版本、兼容、迁移、回滚、归档和清理。

早期决策中与这四个责任层冲突的表述，由本记录修订；旧记录保留，不篡改历史。

## 2. 两个聚合边界

### 2.1 卡级程序制品

按宿主 `cardId` 聚集：

- 关联状态；
- Program Model；
- 临时 Build；
- Release 历史；
- Binding；
- Release 引用安全 sidecar。

卡级制品只保存结构化设计、引用、Digest 和生命周期元数据，不保存第二套人物卡、世界书、人物目录或完整开场正文。

### 2.2 单局 Session

按宿主 `gameId` 聚集：

- 一个 Session；
- Opening Draft 与 frozen opening；
- 精确 Release 引用；
- Runtime 状态或第三方 Runtime Receipt；
- Session revision。

同一 `gameId` 最多一个 Session；同一 `cardId` 可以有多个 Session；不同 Session 不共享可变草稿或运行状态。

## 3. 核心对象

| 对象 | 职责 | 不属于 |
|---|---|---|
| Association | 是否允许产品为某张卡提供入口和数据能力 | Release、Session 或内容库 |
| Program Model | 可见、可修改的程序化设计 | Release、Build 或单局状态 |
| Build | 对精确 Model revision 执行校验、模拟和编译 | 长期运行依赖或 Session 引用 |
| Release | 通过 Build 固化的不可变运行契约 | 卡片副本或可原地修改的草稿 |
| Binding | 下一次新局默认使用哪个 Release，记录兼容状态 | 修改已有 Session |
| Session | 某一局锁定 Release、Opening 和 Runtime 状态；作为新旁路 sidecar，不改写旧 `openingSession` | 第二套可浏览对局历史 |
| ReleaseUsageLedger | 只服务 Release 删除安全的反向引用 sidecar | 对局浏览、备份或恢复 |
| ReleaseTombstone | 物理删除后保留的最小身份与删除原因 | 可读取的 Release payload |
| Receipt / Runtime State | 交接证明或对应 Session 的运行状态 | 第二套 Release 或 Session |

### 3.1 Program Model

- 可修改，每次实质变化增加 `modelRevision`；
- 记录 `cardId`、`cardRevision`、来源 Digest、模型正文、校验要求和已知限制；
- 不保存完整卡、完整世界书或完整开场正文；
- 不是 Release，不是 Session，不保存单局进度。

### 3.2 Build

- 从精确 Program Model revision 生成；
- 可重建、可丢弃；
- 不进入 Binding，不被 Session 运行期读取；
- Release 可以记录 `buildId/buildDigest` 作为 provenance，但 Build 删除后 Release 仍可独立验证和读取。

### 3.3 Release

- 由通过校验的 Build 固化；
- payload 不可原地修改；
- 源卡、来源、模型、Runtime contract 或模块变化只能生成新 Release；
- `releaseId + releaseDigest` 必须同时存在；
- payload 不得依赖已删除 Build 才能读取；
- 生命周期状态变化不改变 payload Digest。

建议状态：

```text
published → revoked
published → archived
```

物理删除后不再保留 Release 对象，而生成独立的 ReleaseTombstone；9E 首版只开放 `revoked/archived`。

### 3.4 Binding

- 每张宿主卡只有一个当前 Binding；
- 记录下一局默认 Release 和兼容状态；
- `releaseRef` 可以为空，表示已关联但未绑定程序版本；
- 不改变任何已有 Session；
- 不自动采用“最新 Release”；
- 不复制 Release payload；
- 兼容状态变化增加 `bindingRevision`。

### 3.5 Session

- 与宿主 `gameId` 一一对应；
- 创建时锁定 `sessionId`、`lockedCardRef`、`gameId` 和精确 `releaseRef`；
- 同一逻辑 Session 贯穿 Draft、冻结、交接和 Runtime；
- 不复制 Release payload；
- 不保存完整卡片、世界书、对话正文或第三方 Runtime 全量状态；
- 删除跟随宿主对局生命周期，不建立第二套可浏览对局历史。

现有物理字段 `openingSession` 保持原样，不由新 Schema 原地改写。Release 会话使用独立的 Program Session sidecar，只保存 Release、Opening 选择引用、冻结物和 Runtime 链接；旧 Opening 字段仍只存在于原 `openingSession`。两者按 `gameId` 关联，但不是同一对象的两个副本。

### 3.6 ReleaseUsageLedger

- 只在需要物理删除 Release 时启用；
- 按 `releaseId` 分片；
- 保存 `usageRefId/sessionId/gameId/state` 等最小引用信息；
- 保存 `usageProtocolVersion` 和 `coverage`，证明从何时起覆盖全部带 Release 的 Session；
- 不保存叙事正文或 Session 内容；
- 不提供“列出全部对局”的浏览或恢复能力；
- 删除判断必须读取 refs 和 coverage；没有完整覆盖证明时只能 archive/revoke；
- ledger 缺失、损坏或版本未知时阻止物理删除。

详细边界见 [`0012-release-storage-and-reference-safety.md`](./0012-release-storage-and-reference-safety.md)。

## 4. 数据权威

| 数据 | 权威归属 |
|---|---|
| 人物卡、世界书、卡片 revision、原生对局 | DSH-Tavern 宿主 |
| 关联状态、Program Model、Build、Release、Binding | DSHT Program Card 卡级制品 |
| Session、Opening Draft、起始包、冻结快照 | DSHT Program Card 单局数据 |
| Runtime 状态 | 自有 Runtime 对应对局；第三方卡由目标 GameMode 持有 |
| Receipt 和读回证明 | 目标 Runtime 的服务端结果 |
| ReleaseUsageLedger | DSHT Program Card，仅作为保守引用安全证据 |

浏览器只持有派生投影和短期 UI 状态，不能自行声明 Release 已发布、Session 已冻结或 Runtime 已启动。

## 5. 不可破坏的不变量

- `I-01`：Session 只能引用精确 `releaseId + releaseDigest`，不得引用“latest”。
- `I-02`：Binding 改变不影响任何已存在 Session。
- `I-03`：Release 发布后 payload 不可原地修改。
- `I-04`：Session 不引用 Build。
- `I-05`：Session 创建后 `gameId/sessionId/releaseRef` 不可静默替换。
- `I-06`：Page 3 和 Page 4 只能共享一个作者开场来源。
- `I-07`：取消关联不删除 Binding、Release、Session 或 frozen opening。
- `I-08`：浏览器不能声明服务端权威状态。
- `I-09`：没有 Release 的旧数据保持 legacy 行为，不伪造 Release。
- `I-10`：Release 物理删除前必须证明没有活 Session 引用，否则失败关闭。
- `I-11`：归档不修改 Session；删除对局清理 Session；删卡不得删除仍被合法 Session 引用的 Release。
- `I-12`：ReleaseUsageLedger 不能成为第二套对局历史或恢复入口。

## 6. 生命周期状态

### 6.1 关联入口

```text
unassociated
  → associated_unbound
  → associated_ready
  → associated_needs_review
  → associated_blocked
  → unassociated
```

| 状态 | 含义 | 产品入口 |
|---|---|---|
| `unassociated` | 未关联 | 不显示 |
| `associated_unbound` | 已关联但没有 Release | 保留现有 Opening/legacy 路径 |
| `associated_ready` | 有兼容 Release | 可选择 Release 并进入 Opening |
| `associated_needs_review` | 源卡、来源或兼容状态变化 | 显示复查，不自动开始新局 |
| `associated_blocked` | Release/Runtime 不兼容 | 禁止新程序式局，保留旧数据 |

### 6.2 Program Model / Build / Release

```text
Model draft
  → Model validated
  → Build succeeded
  → Release published
  → Release revoked / archived
  → Release payload deleted + ReleaseTombstone（仅满足引用安全门禁）
```

- Build 成功不等于 Release 已发布；
- Release 发布不等于 Binding 已改变；
- Binding 改变不等于已有 Session 已改变。

### 6.3 Session

建议逻辑状态：

```text
session_draft
  → frozen
  → runtime_linked
```

允许的诊断状态：

- `source_changed`
- `release_unavailable`
- `runtime_unavailable`
- `orphaned`

规则：

- 未冻结 Draft 遇源卡、来源或模型变化时标记 stale；
- 已冻结但尚未首次交接的 Session，在相关 Digest 或 Release 变化后禁止首次交接并要求复查；
- 已 `runtime_linked` 的 Session 不自动升级 Release；
- 归档是宿主视图，不作为 Session 主状态；
- 交接尝试的未知结果属于 receipt/attempt 子状态，不把整个 Session 宣称为成功。

## 7. 失效矩阵

| 变化 | Model | Build | Release | Binding | Session Draft | 冻结未交接 | Runtime Session |
|---|---|---|---|---|---|---|---|
| 卡片 revision 变化 | stale | 旧 Build 不再匹配 | payload 不变 | needs review | stale | 禁止首次交接 | 不自动升级；来源不可用时诊断 |
| 来源范围/Digest 变化 | stale | 需重建 | 新 Release | needs review | stale | 禁止首次交接 | 保持旧 Release，不再混用新来源 |
| Program Model 编辑 | 新 revision | 旧 Build 不匹配 | 旧 Release 不变 | 不变 | 新 Session 才使用新 Release | 不变 | 不变 |
| 新 Release 发布 | 不变 | 不变 | 新增版本 | 玩家显式选择才变化 | 不变 | 不变 | 不变 |
| Runtime contract 升级 | 可能需要新 Build | 需重建 | 新 Release | needs review | 阻止不兼容新局 | 首次交接前复查 | 不自动升级 |
| Release revoke | 不变 | 不变 | 状态变化 | 禁止新选择 | 禁止新局 | 阻止交接 | 按 Runtime 安全策略处理 |
| Release archive | 不变 | 不变 | 状态变化 | 不作为新局默认 | 不变 | 不变 | 可读取时不变 |
| 删除 Release | 不变 | 不变 | 不再可用 | 需另选 | 阻止 | 阻止 | 不应发生；有活引用时禁止普通删除 |

## 8. 旧数据兼容

| 旧数据 | 9X 处理 |
|---|---|
| `openingSetupCardLinks` | 继续作为关联入口；不自动写 Binding |
| v1 `sceneDraft` | 原样读取并继续映射 Starting Package v2 |
| v2/v3 `startingPackageDraft` | 原样读取 |
| `openingDraft` v1 | 原样读取；新写入必须满足单一开场来源 |
| `frozenOpening` v1/v2 | 原样读取；`snapshotDigest` 不因新字段改变 |
| `openingSession` | 原样读取；Release 路径新增 Program Session sidecar，按 `gameId` 关联，不复制旧字段 |
| `resolvedSnapshot` | 保留既有读取和校验 |
| `openingHandoff` / 初始化 Receipt | 作为 legacy 交接证据，不伪造 Release |
| 无 Release 的旧 Session | `legacy_unversioned`，不要求迁移 |

## 9. 删除、归档与解关联

### 9.1 解除关联

- 只关闭产品入口；
- 不删除 Binding、Release、Session、Draft 或 frozen opening；
- 当前局回到宿主原生流程，或保留当前产品 Runtime 状态；
- 重新关联必须重新校验卡片 revision、来源和 Runtime 兼容性。

### 9.2 归档

- 归档由宿主拥有；
- 不触发 Session 删除；
- 不改变 ReleaseUsageLedger；
- 恢复后重新做运行时兼容检查。

### 9.3 删除对局

- `onGameRemoved` 触发幂等清理；
- 删除后迟到写入必须失败关闭；
- 不对已删除游戏调用 `saveGameData`；
- ReleaseUsageLedger 记录从 `live` 转为 `removed`，但不得成为 Session 备份。

### 9.4 删除卡片

- 当前没有专用 `onCardRemoved` 事件；
- 只有成功、稳定地确认宿主卡缺失后，才进入 `orphaned`；
- 不把临时读取失败误判为删卡；
- 清除孤立入口和可重建缓存；
- Model/Release 作为审计制品先 archive，不静默删除；
- 仍被合法 Session 引用的 Release 不得删除。

## 10. 发布边界

- 9A–9D 完成前保持 `technical-preview`；
- 本文不表示 Playable Runtime、production Catalog 或第三方 GameMode 兼容已经完成；
- 单张真实卡通过不能替代 9D 质量矩阵；
- 任何旧数据迁移都必须有回退路径和可读诊断。

## 11. 9A 已确认处理

1. Session 在创建时锁定精确 Release。
2. Binding 只影响下一局，不自动升级旧 Session。
3. 允许最小 `ReleaseUsageLedger` 例外，但只用于引用完整性和删除保护。
4. 9E 首版只允许 Release `revoke/archive`；物理删除在 ledger、容量和对账门禁完成后再开放。
5. 卡级 Model/Release 继续保存在插件数据区，容量未知或不足时失败关闭。
6. 卡片缺失先进入 `orphaned`，不因瞬时读取失败自动删除关联或制品。
7. 首轮 Studio 限制为每个 `cardId` 一个当前 Program Model。
