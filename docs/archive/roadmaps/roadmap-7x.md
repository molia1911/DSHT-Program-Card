# 7X：Page 3 起始包、目标卡变量 Schema 与生命周期

- 状态：7A–7F 已实现；7G 已完成 `rc.28` 隔离宿主与技术预览候选验收
- 更新日期：2026-12-13
- 前置基线：6X 已完成；0007 暂行草案已记录
- 决策依据：[`0007-page-3-starting-package.md`](../../decisions/0007-page-3-starting-package.md)
- 后端审查：[`6x-backend-review.md`](../architecture/6x-backend-review.md)

## 1. 目标

7X 不继续增加平行页面，而是把现有 Page 3 从“场景最小草稿”升级为**按对局保存的 Starting Package**：

```text
共同核心 core
  + 目标卡变量 Schema 投影出的 modules
  + 目标绑定 target
  + 字段来源 provenance
  + 生命周期与迁移
```

7X 要解决四件事：

1. 同一张卡的不同对局可以启用不同模块，但产品二不建立第二套开局历史。
2. 程序式引擎架构共通，变量 Schema 按卡定制；产品二绑定的是“引擎 + GameMode + 卡变量 Schema + 适配器”。
3. 模块字段只在目标卡 Schema 明确支持时出现，并且必须经过 Page 5 冻结、Page 6 读回。
4. 解除关联、归档、彻底删除对局、删除人物卡都跟随宿主生命周期，不删除卡片本身，也不留下孤立数据。

## 2. 阶段总览

| 阶段 | 目标 | 主要产物 | 当前状态 |
|---|---|---|---|
| 7A | 冻结契约与 Schema | 0007 批准、Starting Package v2 Schema、验收矩阵 | 已完成 |
| 7B | Repository v2 与 v1 迁移 | 按局草稿、target、modules、provenance、迁移测试 | 已完成（RPC 仅 core） |
| 7C | 目标卡变量 Schema 与适配器能力 | capability descriptor、模块注册、唯一绑定 | 已完成（服务端） |
| 7D | Page 3 UI v2 | 核心分节、模块分节、禁用原因、绑定显示 | 已完成（沙盘路径；场景 v1 兼容） |
| 7E | 审核、冻结与交接 v2 | 模块校验、冻结快照、Receipt、读回 | 已完成（协议与测试适配器） |
| 7F | 解除关联、归档与删除 | 原生返回、提醒条、`onGameRemoved` 清理 | 已完成（自动化与实机） |
| 7G | 隔离验收与技术预览候选 | 复杂卡、同引擎多 Schema、生命周期、RC | 已完成（技术预览） |

依赖顺序：

```text
7A
  → 7B + 7C
  → 7D
  → 7E
  → 7F
  → 7G
```

7B 和 7C 可以在 7A 契约冻结后并行设计；7D 必须等两者都稳定。

## 3. 7A：冻结契约与 Schema

### 工作项

- 批准或修订 `0007`，把“暂行”变成可执行契约。
- 定义 `startingPackageDraft v2` 的 JSON Schema：
  - `core`
  - `modules`
  - `target`
  - `provenance`
  - `validation`
- 定义 `target` 绑定：
  - `engineFamily`
  - `engineVersion`
  - `gameMode`
  - `variableSchemaId`
  - `variableSchemaVersion`
  - `adapterId`
  - `adapterVersion`
  - `capabilityDigest`
- 定义 `fieldProvenance`：
  - `suggestedBy`
  - `confirmedBy`
  - `sourceRefs`
  - `confidence`
  - `aiCandidateId?`
- 定义 v1 `sceneDraft` 到 v2 核心字段的映射。
- 建立 7X 验收矩阵。

### 门禁

- 共同核心仍只有 7 个场景字段。
- 模块字段不能进入全局核心。
- `background` / `motivation` 默认属于 `protagonist.profile` 模块。
- Schema 能表达“未支持模块”和“模块版本不匹配”。
- 不修改运行代码。

## 4. 7B：Repository v2 与 v1 迁移

### 工作项

- 保留现有 `sceneDraft` v1 的只读兼容。
- 新增 v2 草稿结构；内部键名可以暂不迁移。
- 按 `gameId` 保存独立的 Starting Package。
- 保存 target、module selection、module values 和 field provenance。
- 复用现有按局串行队列、revision CAS、写入读回和大小上限。
- 增加 v1 → v2 的读取映射和首次保存迁移。
- 为相同内容保存增加可选的 `unchanged` 短路。

### 门禁

- 同一张卡的两个 `gameId` 不共享草稿、模块选择或值。
- v1 草稿仍能读取和完成现有场景开局。
- v2 草稿不能绕过 revision 冲突和来源 stale。
- 目标绑定变化时，受影响模块失效，核心字段保留但重新校验。
- 迟到写入不能覆盖新 revision。

### 实现结果

- 新增 `starting-package-draft.mjs`，负责 v2 严格规范化、服务端 provenance、v1 映射和 stale 判定。
- 单局 Repository 新增 `startingPackageDraft` 字段，复用按局队列、revision CAS、写入读回和字节上限。
- 新增 `readStartingPackageDraft` / `saveStartingPackageDraft`；读取返回 `v2 / sceneDraft-v1 / empty`，保存返回 `draft / unchanged`。
- v1 `sceneDraft` 不原地改写；首次保存 v2 生成独立 `draftId` 和 revision 1。
- Repository 已能严格保存 target/modules，但 7B RPC 只接受共同核心；非空 target/modules 在 7C 前失败关闭。
- Page 3 UI、Page 5 冻结和 Page 6 交接没有改动。
- 详见 [`7b-starting-package-repository.md`](../architecture/7b-starting-package-repository.md) 和 [`7b-starting-package-repository.md`](../acceptance/7b-starting-package-repository.md)。

## 5. 7C：目标卡变量 Schema 与适配器能力

### 工作项

- 定义适配器能力描述：
  - 引擎家族和版本；
  - GameMode；
  - 卡变量 Schema ID/version；
  - 模块列表、字段、类型、必填和校验；
  - 目标路径类型 `core | extension`；
  - 支持读回的字段集合。
- 同一适配器可以服务多张同架构卡，但必须按卡 Schema 分开解析模块。
- 多个适配器支持同一目标时，7D 页面失败关闭；底层 RPC 可保留受信任的显式选择，但不能按注册顺序静默选择。
- 增加测试适配器：
  - 同引擎、不同变量 Schema；
  - 缺少模块；
  - 模块版本不匹配；
  - 字段只写不读；
  - 适配器拒绝初始化。

### 门禁

- 目标卡 Schema 不明确时，只能使用共同核心。
- 沙盘模块不适配时显示禁用原因，不生成空表单。
- 同一引擎的两张卡不能串用模块值。
- 适配器不能修改目标引擎核心结构。
- 没有真实引擎时只能验证协议和失败关闭，不能宣称闭环完成。

### 实现结果

- 新增 `target-capability-registry.mjs`，按精确 `cardId` 解析变量 Schema、模块、字段和读回字段。
- 新增 `dsht-target-capability-v1` Schema，并把能力描述加入生产 Schema 集合。
- 同一引擎的不同卡可以绑定不同变量 Schema；同一适配器不能把一张卡绑定到多个 Schema。
- 多个适配器支持同一张卡时返回 `ambiguous`；底层测试可显式提交 `selectedAdapterId`，7D 页面不向玩家暴露该选择。
- 新增 `readStartingPackageTargets`；`readStartingPackageDraft` 同时返回 `capabilities`。
- 沙盘 RPC 由服务端生成 target；7D 浏览器只提交模块值和核心值，不提交 target 或 `selectedAdapterId`；场景开局提交 target/modules 失败关闭。
- 模块未知、版本不匹配、未知字段、类型/范围错误失败关闭；必需字段缺失写入 `validation.missing`。
- 7C 未修改 Page 3 前端，未注册真实 `.dshcard` 能力，也未生成候选包或执行隔离宿主沙盘验收。
- 详见 [`7c-target-capability.md`](../architecture/7c-target-capability.md) 和 [`7c-target-capability.md`](../acceptance/7c-target-capability.md)。

## 6. 7D：Page 3 UI v2

### 工作项

- 核心分节：`PROTAGONIST`、`SCENE`、`CAST`、`RELATIONSHIPS`。
- 模块分节：按当前卡 Schema 和适配器能力动态注册。
- 目标绑定自动只读显示；多适配器时失败关闭，不提供玩家选择。
- 不支持模块显示禁用分节、原因和“重新关联/更新卡”提示。
- 切换目标绑定或模块版本时，先提示哪些值会失效。
- 保留折叠、摘要、键盘路径和 390px 布局。

### 门禁

- 页面打开、刷新和分节切换不调用 AI。
- 已有玩家值不被本地候选或 AI 候选自动覆盖。
- 同一张卡的不同对局互不继承模块值。
- 复杂卡不出现全量资料平铺或页面级横向溢出。
- v1 场景开局仍能完成。

### 实现结果

- 沙盘决定进入独立的 v2 起始包工作台；场景决定继续使用既有 `sceneDraft` v1，直到 7E 统一接入。
- 目标绑定由服务端自动解析并只读显示；页面不提供适配器选择，多目标时失败关闭。
- 共同核心拆为 `PROTAGONIST / SCENE / CAST / RELATIONSHIPS` 四个可折叠分节。
- 目标卡模块按当前能力描述动态显示，支持字符串、数字、整数、布尔、枚举、数组和对象字段。
- 保存只提交 `core`、`modules` 和 `expectedRevision`，不提交 `target`；页面打开、折叠和保存不调用 AI。
- 目标不唯一、只有核心、能力不可用或草稿 stale 时，保存失败关闭并显示原因。
- 新增前端自动化测试和 [`7d-page-3-v2-ui.md`](../architecture/7d-page-3-v2-ui.md)；未生成候选包，未执行隔离宿主沙盘验收。

## 7. 7E：审核、冻结与交接 v2

### 工作项

- Page 5 校验 target、变量 Schema、模块字段、必填项和 provenance。
- 技术错误与叙事提示继续分级。
- `frozenOpening` 增加 target、modules、field provenance 和 capability digest。
- Page 6 使用冻结快照中的 target，不重新按注册顺序选择适配器。
- Receipt 增加已应用模块/字段和读回摘要。
- 重新冻结时保留旧冻结版本，但只有一个 active 版本。

### 门禁

- 未支持模块不能进入冻结包。
- 目标绑定、Schema 或模块版本变化会使旧冻结快照 stale。
- 只有适配器读回证明的字段才能进入 Receipt。
- 没有适配器或读回失败时明确失败，不伪造成功。
- 当前宿主 API 仍不能跨插件调用/读回任意 GameMode 时，真实引擎闭环保持阻塞。

### 实现结果

- 新增 `opening-package-review.mjs`，对 v2 起始包重新校验目标能力、共同核心、模块版本、字段类型、范围和必需项。
- Page 5 按开局决定分流：场景继续生成 v1 `frozenOpening`，沙盘生成 `frozenStartingPackage v2`；技术错误阻止冻结，叙事提示不阻止。
- 沙盘开场白继续复用 `openingDraft`，其 `sceneDraftRef` 指向 v2 起始包；只保存玩家最终选中的一个开场。
- 冻结快照保存 target、core、modules、provenance、opening、handoff 字段声明和 `snapshotDigest`；目标、Schema、模块版本或来源变化会使旧快照 stale。
- 6E 新增 `handoffFrozenStartingPackage`：从冻结 target 解析显式适配器，并接受字段级 `appliedFieldPaths` 读回。
- Receipt v2 只记录目标引擎读回证明的字段；未读回字段写入 `unsupportedFields.path`，必需字段未读回时失败关闭。
- Page 6 已兼容 v2 target、字段级读回和 `startingPackageHandoffReceipt v2`。
- 未注册真实 Target Capability 或适配器时仍明确 unavailable；不能用测试适配器宣称真实引擎闭环完成。
- 详见 [`7e-sandbox-freeze-handoff.md`](../architecture/7e-sandbox-freeze-handoff.md) 和 [`7e-sandbox-freeze-handoff.md`](../acceptance/7e-sandbox-freeze-handoff.md)。

## 8. 7F：解除关联、归档与删除

### 工作项

- 解除关联确认框：说明数据保留、当前局退出产品二。
- 关闭产品二界面并回到宿主原生页面。
- 使用 `registerStatusSection` 或宿主通知显示提醒条。
- 提醒条提供重新关联、新开一局、查看保留数据和关闭提醒。
- 归档对局不删除产品二数据。
- 彻底删除对局清理该 `gameId` 的草稿、冻结、Receipt、缓存和在途任务。
- 删除人物卡跟随宿主：宿主删除游玩记录时，通过 `onGameRemoved` 清理对应数据。
- 取消在途 AI/后台任务，迟到写入失败关闭。

### 门禁

- 解除关联不删除卡片、世界书或对局数据。
- 解除关联后当前未开始的对局能回到宿主原生流程。
- 已进入产品二运行期的对局不静默转换，不承诺无损恢复。
- 归档不删除数据，彻底删除才清理。
- 重复收到 `onGameRemoved` 幂等。

### 实现结果

- 解除关联改为页内确认；首次点击只展开说明，不写设置。
- 当前局解除关联后，客户端立即释放产品二覆层，入口和当前专用页面回到宿主原生流程。
- 单局信封新增 `unlinkReminder`，记录 `none/draft/frozen/running` 阶段；它不复制卡或世界书正文。
- 注册 `registerStatusSection`：提醒支持重新关联、查看管理页和关闭提醒。
- 重新关联当前卡会清除提醒，但保留所有既有草稿、冻结快照和 Receipt。
- 归档不触发 `onGameRemoved`，产品二不改写该局数据。
- 宿主彻底删除后，产品二注销在途 AI、在按局队列中建立进程级墓碑，并拒绝后续迟到读写。
- 不在删除后调用 `saveGameData` 写空值，避免宿主已删除的游戏被插件复活。
- 删除事件重复到达时幂等；插件卸载时注销事件监听。
- 详见 [`7f-lifecycle-cleanup.md`](../architecture/7f-lifecycle-cleanup.md) 和 [`7f-lifecycle-cleanup.md`](../acceptance/7f-lifecycle-cleanup.md)。

## 9. 7G：隔离验收与技术预览候选

### 验收场景

- v1 场景草稿读取、保存和冻结；
- v2 共同核心保存与恢复；
- 同一张卡两个对局，不同模块选择；
- 同一引擎两张卡，不同变量 Schema；
- 目标模块缺失、版本不匹配和禁用原因；
- 多适配器冲突与页面失败关闭；
- 冻结、旧版本归档和 stale；
- Receipt 读回成功与失败关闭；
- 解除关联、原生返回和提醒条；
- 归档、彻底删除对局、删除人物卡；
- 刷新、重启、390px、键盘和复杂卡性能。

### 门禁

- 完整 `npm run check` 通过。
- 至少一个隔离 DSH 候选包完成 7X 交互验收。
- 文档明确区分“协议完成”“测试适配器完成”和“真实引擎闭环完成”。
- 没有 production Profile、License、Catalog 和正式发布声明前，仍保持 `technical-preview`。

## 10. 明确不做

- 第二套卡片库、世界书库或人物库；
- 产品二自己的开局历史或 Opening Profile 库；
- 每张卡一套任意脚本/HTML 的自定义页面；
- 独立数据库、常驻 HTTP 服务或第二套同步协议；
- 产品二内置程序式引擎；
- 自动把 AI 候选写入权威状态；
- 在 7X 中提前宣称 production 或完整沙盘支持。

## 11. 当前建议

`7G` 已生成并安装 `0.1.0-rc.28`，完成解除关联、归档/恢复、彻底删除、删卡后的对局清理、390px、重启和真实 Gemma 长响应取消验收；证据见 [`acceptance/7g-isolated-acceptance.md`](../acceptance/7g-isolated-acceptance.md)。宿主要求先停止活动子代理才能删除会话。真实 `.dshcard` 能力注册与适配器仍保持外部阻塞。
