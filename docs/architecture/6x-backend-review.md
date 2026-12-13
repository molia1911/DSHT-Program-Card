# 6X 开局后端边界审查

- 状态：只读审查完成；未修改运行行为
- 日期：2026-12-13
- 范围：Opening Session Repository、Page 3 场景草稿、Page 5 冻结、6E 引擎适配器与 Receipt
- 参考：[`同类项目后端调研`](../research/0003-backend-data-ownership.md)

## 1. 结论

现有 6X 后端方向正确，不需要推倒重来：

- 宿主仍拥有卡片、世界书和开场；
- 产品二只保存本局起始包、冻结快照和交接回执；
- 同局写入已经串行化；
- revision 冲突和读回失败已经失败关闭；
- 6E 没有适配器时不会伪造 Receipt。

当前最大的未完成项不是并发，而是 **Page 3 的数据模型仍然只是场景开局的最小集合**。它还没有承载沙盘模块、字段所有权、目标引擎扩展变量和历史冻结版本。

## 2. 已验证的实现边界

| 边界 | 当前实现 | 评价 |
|---|---|---|
| 同局单写者 | `createPerGameQueue()` 在 `opening-session-repository.mjs:751` 按 `gameId` 串行执行读改写 | 已有，继续保留 |
| 宿主读写 | 通过 `tavern.readGameData/saveGameData`，并在 `opening-session-repository.mjs:779` 校验信封 | 正确，不直写宿主文件 |
| revision CAS | `transact()` 校验 `expectedRepositoryRevision`，见 `opening-session-repository.mjs:1254` | 已有，冲突会失败关闭 |
| 读回证明 | 写入后重新读取并深比较，见 `opening-session-repository.mjs:845` | 已有，能识别未知写入结果 |
| 冻结快照 | `frozenOpening` 有 schema、revision 和 digest，见 `opening-session-repository.mjs:452` | 已有，Page 5 不启动引擎 |
| 6E 读回 | 适配器必须 `supports/initialize/readback`，见 `opening-engine-handoff.mjs:72` | 已有，无适配器不会伪造成功 |
| Receipt 绑定 | Receipt 绑定 snapshotDigest、card、adapter、engine 和 appliedSlotIds，见 `opening-engine-handoff.mjs:262` | 已有，字段范围仍受当前 7 个槽位限制 |
| 数据容量 | `persistCandidate()` 在提交前测量并限制字节数，见 `opening-session-repository.mjs:811` | 已有，避免无限增长 |

## 3. 审查发现

### 3.1 已正确解决

1. **没有第二套卡片或世界书库**：Page 2 的 `sourceScope` 只保存来源身份、revision、摘要和短引用。
2. **写操作有明确提交点**：草稿、AI 候选、冻结和交接都经过 Repository。
3. **冲突不是静默覆盖**：Repository 和对象 revision 不匹配时直接报错。
4. **失败关闭**：写入读回不一致返回 `WRITE_OUTCOME_UNKNOWN`；Page 6 无适配器返回 `unavailable`。
5. **候选与权威状态分离**：AI 候选接受只进入编辑器，仍需玩家保存。

### 3.2 需要后续处理的风险

#### R1：Page 3 仍只有场景最小字段

当前 `opening-scene-draft.mjs` 只保存：

- `protagonist.displayName`
- `protagonist.identity`
- `scene.location`
- `scene.time`
- `scene.situation`
- `cast.present`
- `relationships`

这适合场景开局，但不足以承载沙盘开局的资源、队伍、势力、地图、规则、生理状态和目标引擎扩展变量。

结论：Page 3 下一版应扩展为“共同核心 + 目标引擎模块”，不能继续向扁平字段里硬塞。

#### R2：6E 的字段白名单只有 7 个槽位

`OPENING_HANDOFF_FIELDS` 目前是固定 7 个场景字段，见 `opening-engine-handoff.mjs:7`。这意味着未来沙盘字段即使进入 Page 3，也没有办法进入 Receipt 的 applied 证明。

结论：适配器需要声明“本引擎支持哪些模块/字段”，并由 Page 3 动态生成模块区；不能只扩展一个全局数组。

#### R3：适配器选择依赖注册顺序

`resolveAdapter()` 遍历注册顺序，返回第一个 `supported === true` 的适配器。若两个适配器都声称支持同一目标，结果会依赖插件注册顺序。

结论：后续应要求目标引擎身份唯一，或让上层显式选择适配器；至少要在诊断中报告多个候选。

#### R4：草稿没有内容级 `unchanged`

冻结和交接有 digest 幂等短路，但场景草稿、开场草稿和 AI 候选保存仍会递增 revision，即使内容完全相同。

结论：这不是当前阻断项；后续可增加 canonical digest，相同内容返回 `unchanged`，减少无意义写入和 UI 重渲染。

#### R5：旧冻结版本没有显式归档

当前 Repository 保存一个 `frozenOpening`。同一 snapshotDigest 会幂等返回；不同 digest 需要新的 revision，但没有单独的归档列表或 `trash/` 语义。

结论：当前可以先保持单冻结版本；若后续支持“解冻后重新配置”，应保留旧冻结版本或至少保留审计摘要，避免无法追溯。

#### R6：Receipt 的幂等判断只看 snapshotDigest 和 status

`saveOpeningHandoff()` 在 snapshotDigest 和 status 相同时直接返回已有 Receipt，见 `opening-session-repository.mjs:1199`。如果适配器版本或读回内容发生变化，可能掩盖差异。

结论：至少应把 adapter version、engine version 和 readback.stateDigest 纳入幂等比较，或在诊断中标记变化。

#### R7：Page 3 没有记录目标引擎绑定

当前 Page 3 只保存卡片、分析来源和场景值；6E 在冻结之后才通过 `resolveAdapter()` 选择适配器。对场景最小包还可以工作，但沙盘模块必须在 Page 3 就知道目标引擎支持哪些字段，否则会出现“页面能填、冻结后才发现引擎不接收”的错位。

结论：Page 3 应记录目标引擎/适配器身份，或至少记录 Page 2 产出的受信任能力快照。冻结和交接必须使用同一绑定，不能重新按注册顺序猜一次。

#### R8：字段来源在草稿层被折叠成玩家

`originsFor()` 对任何非空值都标记为 `player`。玩家确认本身是正确事实，但它没有区分“玩家原创”和“玩家接受了一个 AI 候选”。虽然冻结快照的 `usedCandidateIds` 仍能追溯部分 AI 使用，Page 3 的字段级来源已经丢失。

结论：Page 3 应分别记录 `suggestedBy`（card / worldbook / derived / ai）和 `confirmedBy`（player），而不是只保留一个 origin。

## 4. 验证结果

2026-12-13 实际运行：

| 检查 | 结果 |
|---|---|
| `npm run check` | 通过 |
| Node 核心测试 | 585 项通过 |
| fixture 测试 | 51 项通过 |
| Python 契约测试 | 222 项通过 |
| 生产 Schema | 10 个通过 |
| 生产包边界 | 64 个生产源文件、3 个入口文件通过 |
| 规则快照 | 10 个 vendored 文件通过 |

本轮只审查和记录，没有修改 Repository、Page 3、Page 5 或 Page 6 的运行行为。

## 5. 建议顺序

1. 先确定 Page 3 的“共同核心 + 引擎模块”数据模型；
2. 再扩展适配器能力描述和字段白名单；
3. 再决定是否需要草稿 `unchanged` 和旧冻结归档；
4. 最后才考虑独立索引服务或数据库；当前没有证据表明需要。
