# 7C 目标卡能力与模块注册

- 状态：服务端已实现；7D 已接通沙盘 Page 3
- 日期：2026-12-13
- 契约：[`target-capability-v1.md`](../../contracts/target-capability-v1.md)
- 前置：[`7b-starting-package-repository.md`](./7b-starting-package-repository.md)

## 1. 实现范围

7C 新增 `target-capability-registry.mjs`，负责：

- 校验 Target Capability v1 描述；
- 按 `cardId` 精确解析能力；
- 生成 Starting Package v2 的 target 绑定；
- 对模块值做版本、字段和类型校验；
- 识别多个适配器冲突、未知模块、版本不匹配和必需字段缺失；
- 提供能力摘要和 stale 判定。

## 2. 注册模型

```text
createTargetCapabilityRegistry({ descriptors })
  register(descriptor)
  resolve({ analysis, selectedAdapterId })
  list()
```

注册表只接受经过严格规范化的描述。重复 `adapterId`、同一适配器内重复卡绑定、未知读回字段和重复模块均失败关闭。

解析结果：

| 状态 | 含义 |
|---|---|
| `available` | 唯一目标能力已绑定 |
| `ambiguous` | 多个适配器支持同一张卡；7D 页面失败关闭，不提供玩家选择 |
| `core-only` | 当前卡没有变量 Schema，只能使用共同核心 |

## 3. RPC 扩展

新增：

```text
readStartingPackageTargets
```

返回当前 analysis 对应的能力候选、选中项、模块目录和 stale 状态。

`readStartingPackageDraft` 现在同时返回 `capabilities`。

`saveStartingPackageDraft` 的信任边界：

- 浏览器不能提交 `target`；提交后返回 `STARTING_PACKAGE_TARGET_SERVER_OWNED`；
- 底层 RPC 仍保留 `selectedAdapterId` 作为受信任测试/未来绑定接口；7D 页面不提交该字段；
- 服务端重新分析当前卡，重新解析能力并生成完整 target；
- 场景开局只允许共同核心，提交 target/modules 会失败关闭；
- 沙盘开局必须解析到可用能力；没有能力、多个适配器未选择或模块不匹配都失败关闭。

## 4. 沙盘保存流程

```text
沙盘开局决定
  → 服务端重新分析当前卡
  → 解析唯一 target capability
  → 校验 selectedAdapterId
  → 校验模块版本、字段和类型
  → 生成 target 绑定和 capabilityDigest
  → 写入 startingPackageDraft
```

必需模块或字段缺失时可以保存草稿，但写入 `validation.missing`；7E 已在冻结前阻止不完整模块进入 v2 快照。

## 5. 同一引擎、不同卡

能力描述以 `cardId` 精确绑定。相同 `engineFamily` 下的不同卡可以有不同的 `variableSchemaId`、模块和字段。适配器不能因为引擎家族相同就复用另一张卡的模块。

## 6. 失败关闭

| 代码 | 条件 |
|---|---|
| `TARGET_CAPABILITY_INVALID` | 描述结构、字段、模块或读回声明非法 |
| `TARGET_CAPABILITY_ADAPTER_DUPLICATE` | 同一适配器重复注册 |
| `TARGET_CAPABILITY_SELECTION_INVALID` | 显式选择的适配器不支持当前卡 |
| `TARGET_CAPABILITY_REQUIRED` | 有模块值但没有可用能力 |
| `TARGET_MODULE_UNSUPPORTED` | 模块不在当前卡 Schema |
| `TARGET_MODULE_VERSION_MISMATCH` | 模块版本不匹配 |
| `TARGET_MODULE_FIELD_UNKNOWN` | 模块值包含未声明字段 |
| `TARGET_MODULE_FIELD_TYPE` | 字段类型错误 |
| `TARGET_MODULE_FIELD_RANGE` | 长度、数值或数组越界 |
| `TARGET_MODULE_FIELD_ENUM` | 值不在枚举范围 |
| `TARGET_MODULE_INCOMPLETE` | 禁止不完整时缺少必需模块或字段 |
| `STARTING_PACKAGE_TARGET_AMBIGUOUS` | 多个适配器支持当前卡且未显式选择 |
| `STARTING_PACKAGE_TARGET_UNAVAILABLE` | 沙盘开局没有可用能力 |
| `STARTING_PACKAGE_SCENE_TARGET_NOT_ALLOWED` | 场景开局提交 target |
| `STARTING_PACKAGE_SCENE_MODULES_NOT_ALLOWED` | 场景开局提交模块 |

## 7. 后续边界

- 真实 `.dshcard` 能力描述注册；
- 7E 的模块冻结和字段级 Receipt 读回已完成协议与测试适配器验证；
- 真实目标卡的 Target Capability 描述和适配器仍未注册；
- 7F 的生命周期清理。

7C 没有生成新候选包；7D 已用合成能力描述完成沙盘 Page 3 自动化验收，7E 又完成 v2 冻结和交接自动化验收，但仍未在隔离 DSH 执行真实能力交互验收。
