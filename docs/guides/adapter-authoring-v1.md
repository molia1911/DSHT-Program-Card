# Adapter 与目标卡作者指南 v1

- 状态：9G 极小范围内部公测阶段的服务端适配契约与作者说明
- 日期：2026-12-15
- 适用对象：目标 GameMode 作者、显式 Engine Adapter 作者、维护 Target Capability 描述的集成作者
- 相关决策：[`0015-9g-internal-beta.md`](../decisions/0015-9g-internal-beta.md)

## 1. 先明确分工

DSHT Program Card 是宿主引擎的适配层，不是通用游戏引擎。它负责：

```text
解析与来源证据 → Program Model → Build → 不可变 Release
→ Opening / Starting Package 草稿与审核冻结
→ 显式 Adapter / 宿主 GameMode handoff
→ 持久化读回证明与 Receipt
```

目标游戏引擎负责自己的规则、行动结算、事件、数值、存档和自定义游玩界面。产品二
不得复制这些规则，也不得用 `scene-core` 冒充宿主或第三方引擎。

当前概念上存在三层接口，分别回答不同问题：

| 层 | 回答的问题 | 时机 | 当前实现 |
|---|---|---|---|
| Target Capability v1 | 这张卡允许写哪些模块和字段、哪些字段可读回 | 冻结前 | [`target-capability-v1.md`](../contracts/target-capability-v1.md) |
| Engine Adapter `@1` | 冻结后如何初始化、如何读回证明 | 冻结后 handoff | `opening-engine-handoff.mjs` |
| 宿主 GameMode `gameModeHandoff` v1 | 插件如何经宿主调用目标 GameMode 的受控初始化与读回 | 宿主运行时 | DSH Tavern `3.7.0+` 持久化读回修复 / `a540d11` |

## 2. Target Capability v1：冻结前声明

Target Capability 是**受信任的服务端注册描述**，不是卡内标签推断，也不是浏览器
提交的表单。机器 Schema 见
[`dsht-target-capability-v1.schema.json`](../../schemas/dsht-target-capability-v1.schema.json)。

最小结构：

```json
{
  "schemaVersion": 1,
  "adapterId": "example.engine",
  "adapterVersion": "1.0.0",
  "contractVersion": 1,
  "engineFamily": "example:life-sim",
  "engineVersion": "1.0.0",
  "gameMode": "life-sim",
  "variableSchemas": [
    {
      "variableSchemaId": "example-life",
      "variableSchemaVersion": "1.0.0",
      "cardIds": ["card-example-id"],
      "modules": [
        {
          "moduleId": "economy",
          "moduleVersion": "1.0.0",
          "required": false,
          "targetKind": "extension",
          "fields": [
            {
              "path": "coins",
              "type": "integer",
              "required": true,
              "minimum": 0,
              "maximum": 999999
            }
          ],
          "readbackFields": ["coins"]
        }
      ]
    }
  ]
}
```

作者必须遵守：

- `cardIds` 精确绑定当前卡；同一引擎家族的不同卡不能自动复用另一张卡的模块 Schema；
- `moduleId`、字段 `path`、枚举、长度、数值范围与数组上限都写入能力描述；服务端据此
  重新校验浏览器输入，浏览器不能提交完整 `target`、摘要或能力描述；
- `readbackFields` 必须是同模块 `fields` 的子集；空数组表示没有可证明的读回，不能
  靠猜测补全；
- 模块只接受 JSON 值；不得声明 HTML、脚本或可执行内容；
- `targetKind: "core"` 只能写入目标引擎已有核心状态，`extension` 只能写入明确支持的
  扩展区；
- 多个适配器支持同一张卡时必须由服务端显式选择；页面不能按注册顺序自动挑选；
- 没有目标能力时，沙盘路径保持不可用，不自动把普通卡、MVU、`<initvar>` 或
  `<stat_data>` 转成程序式 Runtime。

当前默认候选包没有内置任何真实第三方 Target Capability 描述，`sandboxModeAvailable`
也保持默认关闭；第三方沙盘接入需要显式的服务端装配和注册，不能只写一份卡内说明。

9F 的 Studio 目标能力底座已经可以把注册成功的 Target Capability 快照到卡片级
Program Model：`select-target` 只在显式注册且启用时接受 `adapterId` 与
`enabledModuleIds`，保存模块、字段约束和 `readbackFields`，不得由浏览器伪造；
目标 Release 写入目标 `runtimeContractRef`，自有 `scene-core` 会拒绝执行目标
Adapter 的 Release。快照只描述契约，不包含任何业务规则、动作结算或执行代码。

## 3. Engine Adapter `@1`：冻结后的初始化与读回

Engine Adapter 是服务端显式注册对象，契约名为 `dsht-opening-engine-adapter@1`。
它不注册到浏览器，也不能从卡片文本自动发现。接口要求：

```text
adapterId
version
contractVersion = 1
supports({ analysis, frozenOpening, signal }) →
  { supported, reason?, blocking? }

initialize({ gameId, analysis, frozenOpening, signal }) →
  { accepted: true, engine, unsupportedFields? }

readback({ gameId, analysis, frozenOpening, engine, signal }) →
  { snapshotDigest, stateDigest, slotIds, hostProof? }
```

`engine` 必须包含：

```json
{
  "providerKey": "example.plugin:life-sim",
  "gameMode": "life-sim",
  "version": "1.0.0"
}
```

最小示意（仅说明形状，不代替实际目标引擎实现）：

```js
export const exampleAdapter = {
  adapterId: "example.engine",
  version: "1.0.0",
  contractVersion: 1,

  async supports({ analysis, frozenOpening }) {
    // 必须检查精确卡身份、目标能力和己方 schema；
    // 明确拒绝时返回 blocking: true，避免后续 Adapter 覆盖阻断结果。
    return { supported: true, reason: null, blocking: false };
  },

  async initialize({ gameId, frozenOpening }) {
    return {
      accepted: true,
      engine: {
        providerKey: "example.plugin:life-sim",
        gameMode: "life-sim",
        version: "1.0.0",
      },
      unsupportedFields: [],
    };
  },

  async readback({ frozenOpening, engine }) {
    return {
      // 必须从已持久化的目标状态重新读取并核对，不能直接回显输入。
      snapshotDigest: frozenOpening.snapshotDigest,
      stateDigest: "sha256:0000000000000000000000000000000000000000000000000000000000000000",
      slotIds: ["protagonist.displayName", "scene.location", "scene.situation"],
      // hostProof 仅由宿主 handoff 桥接层生成时提供。
    };
  },
};
```

上面 `stateDigest` 是占位符，真实实现必须返回目标引擎权威状态的 SHA-256。读回
校验要求：

- `snapshotDigest` 必须与冻结快照完全相等；
- `stateDigest` 必须是合法 `sha256:` 摘要，且绑定已提交状态；
- `slotIds` / `appliedFieldPaths` 只能引用当前快照声明的字段，且不能重复；
- v1 场景快照使用固定共同字段集合，必需字段
  `protagonist.displayName`、`scene.location`、`scene.situation` 必须被读回；
- v2 沙盘快照使用 `frozenOpening.handoff.fields` / `requiredFields`，所有必需核心
  字段和模块字段必须被读回；未声明的字段不能伪报为已应用；
- 初始化返回 `accepted: false`、缺少必需读回字段、摘要错配、目标拒绝或取消时均
  失败关闭，不产生 Receipt；
- `supports` 返回 `blocking: true` 是不可绕过的显式阻断，后续其他 Adapter 不能
  将其降级为成功。

## 4. 宿主 `gameModeHandoff` v1：目标 GameMode 作者如何接入

DSH Tavern `a540d1116a7e3f333fd3d194487e0d0fa66af0ab` 提供受控的
`gameModeHandoff` v1，供宿主外部插件通过宿主中介调用目标 GameMode，而不是开放
任意跨插件调用或原始状态读写。宿主暴露：

```text
capabilities.gameModeHandoff = 1
ctx.tavern.gameModeHandoff.resolve(...)
ctx.tavern.gameModeHandoff.initialize(...)
ctx.tavern.gameModeHandoff.readback(...)
ctx.tavern.gameModeHandoff.reserve(...)
```

目标 GameMode 作者在注册 GameMode 时显式声明 `handoff`：

```js
ctx.tavern.gameMode({
  name: "life-sim",
  title: "示例引擎",
  version: 1,
  create,
  advance,
  project,
  handoff: {
    contractVersion: 1,
    supports({ gameId, snapshot, signal }) {
      // 只接受自己支持的卡和目标 Schema；无把握时返回 false。
      return { supported: true, reason: null };
    },
    async initialize({ gameId, snapshot, signal, agent }) {
      // snapshot 是平台提供的冻结快照副本；由目标引擎自己校验并转换。
      return {
        state: createInitialStateFromSnapshot(snapshot),
        events: [],
        slotIds: ["protagonist.displayName", "scene.location", "scene.situation"],
        unsupportedFields: [],
      };
    },
  },
});
```

宿主侧负责保存快照摘要、请求 ID、状态摘要、revision、slot 列表和初始状态帧，并
在读回时重新计算状态摘要。Program Card 的 `tavern-game-mode-handoff-adapter.mjs`
把这组宿主 API 映射为 Engine Adapter：

- `resolve` / `supports` 只读探测目标与能力；
- `initialize` 使用由 `gameId` 和冻结快照生成的稳定请求 ID，必须幂等；
- 已有对局状态不能被不同快照覆盖；
- `readback` 必须读取已提交状态，不能回显初始化参数；
- `slotIds` 必须与产品二声明的 handoff 字段一致；宿主 handoff 不提供通用
  `advance` / `project` / `view` 转发。

目标卡作者不得通过 `openingSetup`、`setVariables`、`saveGameData` 旁路、修改宿主
源码或伪造读回结果来替代 `handoff` 声明。

## 5. 受控终端投影（可选）

如果作者希望通用 Runtime 的只读终端显示通讯录或消息，不得把 HTML、URL 或脚本塞进
Release 或浏览器输入，也不能直接改写客户端投影。服务端装配可以向 Runtime 注入一个
受信任的 `terminalProjector` 回调：

```js
createSceneRuntimeService({
  // ...
  terminalProjector: async ({ gameId, frozenOpening, release, runtime }) => ({
    schemaVersion: 1,
    contacts: [{ contactId: "contact-1", displayName: "旧友" }],
    messages: [{
      messageId: "message-1",
      contactId: "contact-1",
      direction: "incoming",
      text: "今晚别走远。",
      time: "22:10",
      turn: runtime.variables.scene.turn,
    }],
  }),
});
```

投影必须从该 `gameId` 的权威引擎状态读取，并符合
[`dsht-runtime-terminal-projection-v1.schema.json`](../../schemas/dsht-runtime-terminal-projection-v1.schema.json)：
最多 16 个联系人、32 条消息，文本只允许纯文本且拒绝 `<` / `>` 与控制字符；未知字段、
悬空联系人、重复 ID 或超限都会失败关闭为 `unavailable`。不注入 projector 时保持
`undeclared`，通用终端显示“尚未声明通讯投影”。投影是只读显示层，不写入 Release、
Program Session、Runtime sidecar、State Digest、回合历史或模型 Prompt，也不提供发送入口。

## 6. 失败关闭与稳定错误码

以下场景必须保持失败关闭：

- 没有显式 Adapter、没有 `gameModeHandoff`、没有目标能力或目标插件停用：保持
  `unavailable`；
- 目标声明了 handoff 但拒绝本次快照、版本不匹配或目标冲突：返回阻断，不回退到
  `scene-core` 或其他无关 Adapter；
- 只读回部分可选字段时，未读回字段进入 `unsupportedFields`，不得伪造成功；
- 必需字段缺失、摘要不一致、状态未持久化、模型任务取消或宿主重启失败：不生成
  Receipt，不写入虚假状态；
- `scene-core` 参考 Consumer 的成功只证明自有最小场景链路，不是宿主或第三方
  引擎证明。

既有测试中的错误码可帮助定位问题，例如 `OPENING_HANDOFF_UNAVAILABLE`、
`OPENING_HANDOFF_READBACK_MISMATCH`、`OPENING_HANDOFF_READBACK_INVALID`、
`TARGET_CAPABILITY_INVALID`、`TARGET_MODULE_UNSUPPORTED`。新增 Adapter 不应吞掉
这些错误或把它们包装成成功。

## 7. 当前兼容矩阵

| 目标 | 当前状态 | 证据 | 允许的表述 |
|---|---|---|---|
| 自有 `scene-core` | 参考 Consumer 可用 | 9C/9D 自动化与真实卡场景闭环 | 自有最小参考 Consumer，不是宿主/第三方引擎 |
| 宿主 DSH Tavern `3.7.0+`（含持久化读回修复）/ `a540d11` + `gameModeHandoff` v1 | 宿主桥接已验证 | 9D 显式 test-only 目标：初始化、读回、重启恢复 | 宿主 handoff 协议已验证；不是特定第三方卡兼容 |
| Linwei | 未接入、未验证 | 没有注册的 Adapter / Target Capability / 读回证明 | 只能显示 `unavailable`，不得宣称兼容 |
| Newport 2038 | 未接入、未验证 | 没有注册的 Adapter / Target Capability / 读回证明 | 只能显示 `unavailable`，不得宣称兼容 |
| Genshin | 未接入、未验证 | 其现有入口不是本契约的 handoff 实现 | 只能显示 `unavailable`，不得宣称兼容 |
| Pokemon | 未接入、未验证 | 其 MVU/专用 handler 不是统一 handoff 读回证明 | 只能显示 `unavailable`，不得宣称兼容 |
| 无 Adapter / 无目标能力 | 预期失败关闭 | 6E/7C/9D 失败用例 | `unavailable`，保留冻结快照，不伪造 Receipt |

当前候选包默认只自动桥接宿主 `gameModeHandoff`，不内置上述第三方卡的 Target
Capability 描述，也没有把第三方卡兼容列入本轮公测目标。

## 8. 作者提交前检查表

1. 为目标卡声明精确的 Target Capability（如需要沙盘模块），通过 Schema 校验；
2. 为每个模块声明字段约束与 `readbackFields`，不要把整张卡或任意脚本塞进模块；
3. 实现明确、幂等的 `supports / initialize / readback`，并保证 `snapshotDigest`
   与权威 `stateDigest` 一致；
4. 对不支持、版本不符、禁用、冲突、取消、超时和删除场景做失败关闭测试；
5. 验证同一张卡的两个 Session 不会串值，旧 Session 锁定旧 Release，新 Release
   不影响旧局；
6. 使用仓库现有测试模式覆盖：
   - `opening-engine-handoff.test.mjs`
   - `tavern-game-mode-handoff-adapter.test.mjs`
   - `target-capability-registry.test.mjs`
   - `opening-package-review.test.mjs`
   - `session-isolation.test.mjs`
7. 在验收记录中只写真实测试/读回结果，并明确哪些目标仍未验证。

## 9. 尚未决定或尚未提供

- 真实第三方卡的适配优先级与公开兼容认证；
- 通用 Adapter 的动态插件加载/市场注册方式（当前是受信任的服务端装配）；
- 通用的 `advance` / `project` / 自定义前端代理；
- `.dshcard` 导出/导入；
- License、Catalog、签名与公开分发渠道。

这些未决项不得被作者文档或候选元数据描述为已完成。
