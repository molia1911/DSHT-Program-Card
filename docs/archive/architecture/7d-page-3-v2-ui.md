# 7D Page 3 沙盘起始包工作台

- 状态：沙盘 Page 3 v2 已实现；7E 已接通后续冻结与交接，场景 Page 3 继续使用 v1 兼容流程
- 日期：2026-12-13
- 前置：[`7b-starting-package-repository.md`](./7b-starting-package-repository.md)、[`7c-target-capability.md`](./7c-target-capability.md)
- 决策：[`0007-page-3-starting-package.md`](../../decisions/0007-page-3-starting-package.md)

## 1. 范围

7D 在连续开局工作台的 Stage 3 增加沙盘路径。沙盘决定使用 `startingPackageDraft v2`，场景决定仍使用既有 `sceneDraft v1`，以免在 7E 完成前破坏 Stage 4 对 `sceneDraft` 的依赖。

```text
场景开局
  → sceneDraft v1
  → Stage 4 开场白

沙盘开局
  → startingPackageDraft v2
  → Page 3 保存起始包
  → 7E 已接通开场白、冻结和交接
```

## 2. 页面结构

沙盘 Page 3 使用同一套连续工作台外壳和极光玻璃样式：

1. `TARGET BINDING`：显示当前对局自动绑定的目标、变量 Schema 和能力摘要；
2. `PROTAGONIST`：玩家称呼和身份；
3. `SCENE`：地点、时间和开局情境；
4. `CAST`：开场在场人物；
5. `RELATIONSHIPS`：少量初始关系；
6. `目标卡模块`：按当前卡变量 Schema 动态注册的模块分节。

核心分节和模块分节都支持独立折叠、实时摘要和状态标签。模块只显示声明过的字段；未支持模块只显示原因，不生成空表单。

## 3. 目标绑定

页面不提供适配器选择器。目标绑定由服务端根据当前 `gameId`、`cardId`、`cardRevision` 和已注册能力自动生成：

- 唯一可用能力：只读显示 `engineFamily / gameMode / variableSchemaId / adapterId / capabilityDigest`；
- 多个候选：显示“目标不明确”并失败关闭；
- 只有核心：显示“仅核心”，沙盘保存按钮禁用；
- 能力不可用：显示原因，不伪造 target。

浏览器保存时只提交：

```text
analysisId
selectedSourceIds
expectedRevision
core
modules[]
```

浏览器不提交 `target`。服务端重新分析、重新解析目标并生成完整绑定。

## 4. 模块编辑

模块来自 `capabilities.selected.modules`。每个模块声明：

- `moduleId` / `moduleVersion`
- `required`
- `targetKind`
- `fields[]`
- `readbackFields[]`

前端按字段类型渲染：

| 类型 | 控件 |
|---|---|
| `string` | 单行输入或文本域 |
| `number` / `integer` | 数字输入 |
| `boolean` | 未填写 / 是 / 否 |
| `enum` | 下拉选择 |
| `array` | 每行一项或 JSON 数组 |
| `object` | JSON 对象 |

模块停用不会删除已保存值；必需模块不能停用。字段值在保存前转换为 JSON 值，最终仍由服务端 `validateTargetModules` 校验。

## 5. 数据与副作用

- 读取使用 `readStartingPackageDraft`，同时返回当前草稿和能力描述；
- 保存使用 `saveStartingPackageDraft`，按 `gameId` 和 revision CAS 写入；
- 页面打开、折叠、切换模块和保存都不调用 AI；
- 不自动冻结、不启动目标引擎、不写 MVU 或运行期状态；
- 本地解析候选只在空缺字段上提供显式填入操作，不覆盖已有草稿；
- 刷新后从同一 `gameId` 恢复已保存的 core 和 modules。

## 6. 失败关闭

| 条件 | 页面行为 |
|---|---|
| 目标不唯一 | 显示“目标不唯一，已失败关闭”，不显示适配器选择 |
| 只有核心 | 显示模块不适配原因，禁用沙盘保存 |
| 能力不可用 | 显示失败原因，禁用保存 |
| 草稿 stale | 显示需要复查，禁用保存 |
| 模块字段类型/JSON 非法 | 保存前提示，不发送 RPC |
| 服务端拒绝 | 保留编辑器内容，显示服务端错误 |

## 7. 后续状态

- 7E 已接通沙盘 Stage 4 开场白、Page 5 v2 冻结和 Page 6 字段级读回交接；
- 真实 `.dshcard` 能力描述与适配器仍未注册，真实引擎闭环保持阻塞；
- 隔离宿主沙盘视觉、交互和重启验收仍待候选包阶段执行；
- 7F 在后续阶段接通解除关联、归档和删除生命周期；真实沙盘目标仍未注册。
