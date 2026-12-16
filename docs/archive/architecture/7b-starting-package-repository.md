# 7B Starting Package Repository 与 v1 迁移

- 状态：已实现；7C 已扩展沙盘目标能力，Page 3 UI 仍未接通
- 日期：2026-12-13
- 契约：[`starting-package-v2.md`](../../contracts/starting-package-v2.md)
- 决策：[`0007-page-3-starting-package.md`](../../decisions/0007-page-3-starting-package.md)

## 1. 范围

7B 在现有按局 Repository 中新增 `startingPackageDraft`，不建立第二套存储、卡片目录、世界书目录或开局历史。

已实现：

- 按 `gameId` 保存 v2 起始包；
- v2 顶层、core、target、modules、provenance 和 validation 的严格校验；
- v1 `sceneDraft` 到 v2 core 的只读映射；
- 首次 v2 保存生成独立 `draftId` 和 `revision: 1`；
- revision CAS、写入读回、按局串行队列和大小上限复用现有 Repository；
- `readStartingPackageDraft` / `saveStartingPackageDraft` 窄 Host RPC；
- 7B RPC 只接受共同核心，非空 target 和 modules 在 7C 前失败关闭。

未实现：

- 目标卡变量 Schema 与适配器能力注册；
- Page 3 模块分节和 target 选择界面；
- Page 5 对 v2 modules 的冻结；
- Page 6 对 v2 target 的交接；
- 解除关联、归档和删除生命周期。

## 2. 存储信封

现有单局信封新增可选字段：

```text
startingPackageDraft: null | starting-package-draft-v2
```

旧信封没有该字段时，读取会自动补 `null`，不提升 `storageSchemaVersion`。v1 `sceneDraft`、`openingDraft`、AI 候选、冻结快照和交接 Receipt 保持原字段和原 API。

## 3. Repository API

### 3.1 读取

```text
readStartingPackageDraft({ gameId })
  → { draft, source }
```

`source`：

| 值 | 含义 |
|---|---|
| `v2` | 已保存的 v2 草稿 |
| `sceneDraft-v1` | 由 v1 `sceneDraft` 只读映射 |
| `empty` | 当前局没有起始包 |

v1 映射不会原地改写 `sceneDraft`。首次保存 v2 时，Repository 才写入新的 `startingPackageDraft`。

### 3.2 保存

```text
saveStartingPackageDraft({
  gameId,
  draft,
  expectedRevision
})
  → { draft, unchanged }
```

规则：

- `expectedRevision: null` 表示首次保存 v2；
- 已有 v2 时必须提交当前 revision；
- 内容完全相同且 revision 一致时返回 `unchanged: true`，不增加 Repository revision；
- `draftId` 一旦写入不可替换；
- 已绑定 target 的对局不能切换到另一张人物卡；
- target 卡必须与当前 opening decision 和 v1 scene draft 的卡一致；
- 所有写入继续经过写入后读回，不能把未确认的写入当作成功。

## 4. 服务端数据构造

`starting-package-draft.mjs` 负责：

- 严格规范化 v2 顶层字段；
- 从当前 analysis 生成 `analysisId`、`sourceDigest`、来源引用和条目引用；
- 为共同核心和模块生成基础字段 provenance；
- 计算缺失核心字段和本地 ambiguous 槽位；
- 判断 analysis、card revision 和 source digest 是否 stale；
- 映射 v1 origins：
  - `player` → `player`
  - `card` → `card`
  - `worldbook` → `worldbook`
  - `derived / preset / random / ai-confirmed` → `derived`

v1 的 `ai-confirmed` 没有候选 ID，不能证明 AI 来源，因此 7B 不把它升级为 `suggestedBy: ai`。

## 5. 窄 Host RPC

7B 新增：

```text
readStartingPackageDraft
saveStartingPackageDraft
```

请求仍必须提供：

- `gameId`
- 当前 `analysisId`
- 可选 `selectedSourceIds`
- 保存时提供 `expectedRevision` 和 `core`

服务端会重新读取人物卡、revision 和世界书资料，重新计算 analysis，并比较客户端提交的 `analysisId`。客户端不能提交可信的 `analysisId`、来源摘要、卡 revision、draftId 或 provenance 作为权威事实。

7B RPC 的边界：

- `target` 只允许省略或为 `null`；
- `modules` 只允许省略或为空数组；
- 非空 target 返回 `STARTING_PACKAGE_TARGET_NOT_READY`；
- 非空 modules 返回 `STARTING_PACKAGE_MODULES_NOT_READY`。

Repository 本身已经可以校验和保存 target/modules，供 7C 的服务端能力注册接入；但浏览器入口在 7C 前不能提交这些字段。

7C 已把这一边界扩展为 Target Capability 解析：沙盘开局可以由服务端生成 target，并校验声明模块；场景开局仍保持 core-only。

## 6. 失败关闭

| 代码 | 条件 |
|---|---|
| `INVALID_STARTING_PACKAGE_DRAFT` | 顶层、core、module、provenance 或 validation 结构非法 |
| `INVALID_STARTING_PACKAGE_TARGET` | sandbox 没有 target，或 target 不完整 |
| `INVALID_STARTING_PACKAGE_MODULES` | target 为 null 却包含模块 |
| `INVALID_STARTING_PACKAGE_MODULE_CONTENT` | 模块值包含 HTML、脚本或可执行 URL |
| `INVALID_STARTING_PACKAGE_PROVENANCE` | provenance 路径不存在或来源字段非法 |
| `UNSUPPORTED_STARTING_PACKAGE_DRAFT_SCHEMA` | 不支持的 schemaVersion |
| `STARTING_PACKAGE_REVISION_CONFLICT` | expectedRevision 与当前 v2 revision 不一致 |
| `STARTING_PACKAGE_REVISION_INVALID` | 候选 revision 不是下一个值 |
| `STARTING_PACKAGE_ID_CONFLICT` | 试图替换已有 draftId |
| `STARTING_PACKAGE_CARD_CONFLICT` | 试图切换到另一张卡 |
| `STARTING_PACKAGE_TARGET_CARD_MISMATCH` | target 与当前 analysis 的卡或 revision 不一致 |
| `OPENING_SETUP_STARTING_PACKAGE_STALE` | 卡、资料范围或来源摘要已变化 |

## 7. 验证

自动化覆盖：

- v2 core 保存和重新读取；
- 同一张卡的两个 `gameId` 不共享草稿；
- v1 scene draft 只读映射；
- 首次 v2 保存 revision 1；
- 相同内容 `unchanged`；
- revision 冲突和 draftId 冲突；
- target/modules 持久化；
- 切换人物卡失败；
- 未知 provenance 路径和 sandbox 缺少 target 失败；
- RPC 拒绝非空 target/modules；
- 卡或 analysis 变化返回 stale。

7B 没有生成新候选包，也没有在隔离 DSH 中安装或点验。
