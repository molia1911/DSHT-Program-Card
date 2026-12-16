# Program Lifecycle v1 契约

- 状态：9A 已确认；机器 Schema 已落盘，运行代码尚未接入
- 日期：2026-12-13
- 决策依据：[`0010`](../decisions/0010-unified-lifecycle-and-authority.md)、[`0011`](../decisions/0011-opening-information-architecture-v2.md)、[`0012`](../decisions/0012-release-storage-and-reference-safety.md)

## 1. 目的

本契约定义 Studio、Opening、Runtime 和 Lifecycle 共用的逻辑对象、身份、引用和不可破坏规则。

本文件是 9A 的设计契约，不代表运行代码已经实现。机器 Schema 将在 9A 契约确认后按同一字段集落地。

## 2. 公共引用

```text
CardRef
  cardId
  cardRevision: string | integer

SourceSetRef
  sourceDigest: sha256
  sources[]
  ruleVersion

ModelRef
  modelId
  modelRevision
  modelDigest

ReleaseRef
  releaseId
  releaseDigest
  releaseVersion

RuntimeContractRef
  runtimeId
  contractId
  contractVersion
  capabilityDigest

OpeningSelectionRef
  selectionId
  selectionRevision
  selectionDigest
```

约束：

- `cardRevision` 保留宿主原类型，比较时类型敏感；
- 所有 Digest 使用规范 JSON 和 SHA-256；
- 引用只保存身份与验证信息，不复制正文；
- `releaseRef` 必须同时包含 ID 和 Digest；
- Bundle、Build、Binding 和 Session 不得引用“latest”。
- 时间戳统一为 Unix epoch 毫秒。

## 3. Program Model v1

逻辑必填字段：

```text
schemaVersion
modelId
modelRevision
cardRef
sourceSetRef
engineProfileRef
model
provenance
modelDigest
createdAt
updatedAt
```

`model` 最小内容：

```text
protagonist
scene
cast
relationships
stateVariables[]
modules[]
allowedActions[]
minimumRules[]
limitations[]
requiredConfirmations[]
```

规则：

- Model 可修订；
- 未知模块不能发布 Release；
- AI 候选与玩家确认分开；
- 不嵌入完整卡、世界书或完整开场正文；
- 已发布 Release 不因 Model 后续变化而改变。

## 4. Program Build v1

必填字段：

```text
schemaVersion
buildId
modelRef
compilerRef
status
inputDigest
diagnostics[]
createdAt
```

成功时增加：

```text
buildDigest
outputDigest
moduleSummary[]
runtimeRequirement
completedAt
```

规则：

- `failed` 只能诊断，不能发布；
- Build 可丢弃；
- Session 和 Binding 不得引用 Build；
- Release 可记录 Build provenance，但不依赖其继续存在。

## 5. Program Release v1

必填字段：

```text
schemaVersion
releaseId
releaseVersion
releaseDigest
cardRef
modelRef
buildProvenance
sourceSetRef
runtimeContractRef
modules[]
compatibilityRequirements
payload
publishedAt
lifecycleStatus
```

生命周期：

```text
published | revoked | archived
```

规则：

- payload 不可原地修改；
- `lifecycleStatus` 变化不进入 payload Digest；
- Release 必须能在 Build 删除后独立读取和验证；
- 不以完整卡或世界书正文作为唯一运行依赖；
- 被活 Session 引用时不得普通删除。
- 物理删除后不保留 Release 对象，改为写入 `ReleaseTombstone`；9E 首版不开放物理删除。

`buildProvenance` 至少包含：

```text
buildId
buildDigest
buildOutputDigest
compilerId
compilerVersion
```

`payload.artifacts` 至少一项，每项包含 `storageKey`、`digest`、`mediaType` 和 `sizeBytes`。

另见 `flyleaf-program-release-tombstone-v1.schema.json`。

## 6. Program Binding v1

必填字段：

```text
schemaVersion
bindingId
cardId
bindingRevision
status
releaseRef
compatibility
checkedSource
selectedAt
updatedAt
```

状态：

```text
unbound | active | needs_review | blocked
```

规则：

- 每张卡只有一个当前 Binding；
- 只影响下一局；
- 不改变已有 Session；
- 不自动采用最新 Release；
- card link 只做总开关和显示缓存，不承载完整 Binding。

## 7. Program Session v1

必填字段：

```text
schemaVersion
sessionId
sessionRevision
gameId
lockedCardRef
status
versioningMode
releaseRef
openingSelectionRef
createdFromBindingRevision
compatibility
createdAt
updatedAt
```

后续字段：

```text
openingDraftRef
frozenOpeningRef
handoffAttempt
runtimeLink
runtimeStateRef
receiptRef
usageRefId
```

逻辑状态：

```text
draft | frozen | runtime_linked
```

版本模式：

```text
release_locked | legacy_unversioned
```

规则：

- Program Session 是旁路 sidecar，不改写旧 `openingSession`；
- `gameId/sessionId/lockedCardRef/releaseRef` 创建后不可静默替换；
- `release_locked` 必须有非空 `releaseRef`、`usageRefId` 和非空 `lockedCardRef.cardRevision`；
- `legacy_unversioned` 必须 `releaseRef: null`，且不得带 `usageRefId`；
- `draft` 可以尚无 `openingSelectionRef`；
- `frozen` 必须有 `openingSelectionRef` 和 `frozenOpeningRef`；
- `runtime_linked` 必须有 `frozenOpeningRef` 和 `runtimeLink`；
- 不复制 Release payload；
- 不把完整对话历史或第三方 Runtime 全量状态写入 Session Envelope；
- 冻结后不因 Binding 改变而升级；
- 已 `runtime_linked` 不自动迁移 Runtime contract。

## 8. ReleaseUsageLedger v1

必填字段：

```text
schemaVersion
releaseId
releaseDigest
usageProtocolVersion
coverage
refsRevision
refs[]
lastReconciledAt
```

引用：

```text
usageRefId
sessionId
gameId
state: reserved | live | removed
reservedAt
updatedAt
```

规则：

- 按 Release 分片；
- 不提供全局对局浏览；
- 不作为 Session 备份；
- 不进入 Release payload Digest；
- `coverage` 证明从何时起覆盖全部 Release Session；
- 引用不可对账或 coverage 不完整时阻止 Release 删除。

## 9. OpeningSelectionRef

一个 Session 只能有一个当前 Opening Selection 谱系：

```text
schemaVersion
selectionId
selectionRevision
selectionDigest
authorSource: null | AuthorOpeningSource
finalOpening:
  mode: card | rewrite | custom
  draftId
  draftRevision
  contentDigest
  updatedAt
selectedAt
updatedAt
```

`AuthorOpeningSource`：

```text
presetId
contentDigest
presetDigest
cardRef
sourceRef
selectedAt
```

不变量：

```text
authorSource.contentDigest
  === analysis.selectedOpening.contentDigest
  === assembly.openingPresetRef.contentDigest
```

Page 4 的 `card/rewrite` 必须有作者来源；`custom` 可以保留作者来源谱系，但不得删除 Page 3 已经确认的起始包来源。`finalOpening.contentDigest` 只代表最终正文。

Session 只保存 `{selectionId, selectionRevision, selectionDigest}`，不内嵌第二份 Opening Selection。

## 10. 状态迁移

### 10.1 Association

```text
unassociated
  → associated_unbound
  → associated_ready
  → associated_needs_review
  → associated_blocked
  → unassociated
```

### 10.2 Release

```text
published → revoked
published → archived
```

物理删除后写 ReleaseTombstone，不保留可读取的 Release payload。

### 10.3 Session

```text
draft → frozen → runtime_linked
```

诊断：

```text
source_changed
release_unavailable
runtime_unavailable
orphaned
```

## 11. 兼容

- 旧 `openingSetupCardLinks` 不自动写 Binding；
- 旧 `openingSession` 原样读取，不被 Program Session Schema 原地改名或重写；
- 旧 `sceneDraft`、`startingPackageDraft`、`openingDraft`、`frozenOpening`、`resolvedSnapshot` 和 Receipt 继续可读；
- 旧 Session 无 Release 时使用 `legacy_unversioned`；
- 不把旧冻结自动包装为 Release；
- 不因 schema 升级原地重写旧数据；
- 归档不改 Session；删除对局清理 Session；删卡进入 orphaned 并保守清理。

## 12. 机器 Schema 落地要求

契约确认后新增：

```text
flyleaf-program-model-v1.schema.json
flyleaf-program-build-v1.schema.json
flyleaf-program-release-v1.schema.json
flyleaf-program-release-tombstone-v1.schema.json
flyleaf-program-binding-v1.schema.json
flyleaf-program-session-v1.schema.json
flyleaf-release-usage-ref-v1.schema.json
flyleaf-opening-selection-v1.schema.json
```

每个 Schema 至少包含：

- 合法与非法 fixture；
- 未知字段和未知 major fail closed；
- Digest 向量；
- Node/Python 一致校验；
- 旧数据兼容样例；
- 容量上限样例。
