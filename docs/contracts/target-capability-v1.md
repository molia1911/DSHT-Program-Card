# Target Capability v1 契约

- 状态：7C 已定义并实现服务端注册与窄 RPC；7E 已使用它约束冻结和字段级读回
- 日期：2026-12-13
- Schema：[`flyleaf-target-capability-v1.schema.json`](../../schemas/flyleaf-target-capability-v1.schema.json)
- 前置契约：[`starting-package-v2.md`](./starting-package-v2.md)

## 1. 目的

`Target Capability v1` 描述“某张目标卡的程序式引擎可以接收哪些起始包模块和字段”，并把它们绑定到唯一的目标引擎、GameMode、变量 Schema 和适配器。

它不是第二套卡片库、世界书库或运行期状态库。它只保存能力描述和精确卡绑定。

## 2. 顶层结构

```text
targetCapability:
  schemaVersion          1
  adapterId
  adapterVersion
  contractVersion        1
  engineFamily
  engineVersion
  gameMode
  variableSchemas[]
```

`variableSchemas` 中的每一项：

```text
variableSchema:
  variableSchemaId
  variableSchemaVersion
  cardIds[]
  modules[]
```

同一个适配器可以服务多张同架构卡，但每张卡必须绑定到唯一的变量 Schema。同一个 `cardId` 不能在一个适配器内同时映射到两个变量 Schema。

## 3. 模块

```text
module:
  moduleId
  moduleVersion
  required
  targetKind             core | extension
  fields[]
  readbackFields[]
```

字段：

```text
field:
  path
  type                   string | number | integer | boolean | object | array
  required
  enum?                  finite JSON primitives
  minLength? / maxLength?
  minimum? / maximum?
  maxItems?
```

约束：

- `moduleId`、`variableSchemaId`、`adapterId` 使用稳定 identifier；
- `moduleVersion`、`variableSchemaVersion`、`adapterVersion` 使用 semver；
- `readbackFields` 必须引用同模块已声明字段；
- `readbackFields` 为空表示该模块没有可证明的读回字段，不能由产品二推断；
- `targetKind: core` 只能写入目标引擎已有核心状态，`extension` 只能写入目标引擎明确支持的扩展区；
- 模块字段只接受 JSON 值，不允许 HTML、脚本或可执行内容。

## 4. 目标绑定

服务端从能力描述生成 Starting Package v2 的 `target`：

```text
target:
  cardId
  cardRevision
  engineFamily
  engineVersion
  gameMode
  variableSchemaId
  variableSchemaVersion
  adapterId
  adapterVersion
  capabilityDigest
```

`capabilityDigest` 对能力描述中的适配器身份、引擎身份、GameMode 和当前变量 Schema 做稳定 SHA-256。卡 revision 来自当前 analysis，不由浏览器提交。

## 5. 解析规则

```text
cardId 没有匹配能力
  → core-only：target = null，modules = []

只有一个适配器匹配
  → available：自动绑定该适配器

多个适配器匹配
  → ambiguous：7D 页面失败关闭；底层受信任 RPC 可显式提交 selectedAdapterId，但不能按注册顺序自动选择

selectedAdapterId 不匹配当前卡
  → 失败关闭
```

## 6. 模块写入规则

- 浏览器只提交 `moduleId`、可选 `moduleVersion`、`enabled` 和 `values`；
- 服务端从当前能力描述填充 `moduleVersion` 和完整 `target`；
- 未知模块、模块版本不匹配、未知字段、类型错误和越界值失败关闭；
- 必需字段缺失可以保存为草稿，但会进入 `validation.missing`；
- `allowIncomplete: false` 时，必需模块或必需字段缺失直接失败；
- 7C 本身不冻结、不初始化目标引擎，也不生成 Receipt。

## 7. 与 6E 的关系

6E 的引擎适配器负责“冻结快照已经确认后，如何初始化并读回”。7C 的能力描述负责“冻结前，本卡有哪些可写模块和字段”。

两者不能互相替代：

- 7C 不证明真实引擎已经接受数据；
- 6E 没有能力描述时不能推断模块字段；
- 7E 已把 7C 模块与 6E 读回结果合成 Receipt；真实目标适配器仍未注册。

## 8. 不属于本契约

- Page 3 模块 UI；
- 目标引擎初始化；
- Page 5 冻结；
- Page 6 Receipt；
- 产品二自己的卡库或世界书库；
- 任意卡片脚本或自定义渲染器。
