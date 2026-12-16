# 7C 目标卡能力验收

- 状态：自动化通过；7G 已将实现打入 `rc.28`，真实沙盘能力和适配器仍未注册
- 日期：2026-12-13
- 架构：[`7c-target-capability.md`](../architecture/7c-target-capability.md)
- 契约：[`target-capability-v1.md`](../../contracts/target-capability-v1.md)

## 1. 范围

本验收证明：

- 能力描述能按精确 `cardId` 绑定变量 Schema；
- 同一引擎的不同卡不能串用模块；
- 多适配器时后端返回 `ambiguous`；7D 页面失败关闭，不暴露选择器；
- 模块版本、字段、类型、范围和必需项校验有效；
- 沙盘 RPC 由服务端生成 target，浏览器不能伪造绑定；
- 场景开局仍只保存共同核心。

不证明：

- 7D 页面已显示动态模块；
- 真实 `.dshcard` 已注册能力；
- 目标引擎已初始化或读回；
- Page 5 已冻结 v2 模块；
- Page 6 已生成 Receipt。

## 2. 门禁矩阵

| ID | 场景 | 期望 | 证据 |
|---|---|---|---|
| 7C-01 | 单卡单能力 | 生成唯一 target 和 capabilityDigest | `target-capability-registry.test.mjs` |
| 7C-02 | 同引擎不同卡 | 模块和变量 Schema 不串用 | 能力注册测试 |
| 7C-03 | 多适配器 | 未选择时 `ambiguous`，选择后唯一绑定 | 能力、Gate 测试 |
| 7C-04 | 未知模块 | 失败关闭 | 能力、Gate 测试 |
| 7C-05 | 模块版本不匹配 | 失败关闭 | 能力测试 |
| 7C-06 | 未知字段/类型/范围 | 失败关闭 | 能力测试 |
| 7C-07 | 必需模块或字段缺失 | 草稿记录 `validation.missing` | 能力、Gate 测试 |
| 7C-08 | 读回字段 | 只接受显式 `readbackFields`，不推断 | 能力测试 |
| 7C-09 | 重复卡绑定/读回字段 | 描述校验失败 | 能力测试 |
| 7C-10 | 沙盘 RPC | 服务端生成 target，保存模块 | Gate 测试 |
| 7C-11 | 浏览器伪造 target | `STARTING_PACKAGE_TARGET_SERVER_OWNED` | Gate 测试 |
| 7C-12 | 场景开局 | target/modules 失败关闭 | Gate 测试 |
| 7C-13 | 生产边界 | 新服务、Schema 和插件入口进入来源锁 | `npm run check` |
| 7C-14 | 适配器拒绝初始化/读回 | 6E 显式适配器继续失败关闭，不伪造 Receipt | `opening-engine-handoff.test.mjs` |

## 3. 自动化结果

| 检查 | 结果 |
|---|---|
| `npm run check` | 通过 |
| 生产 Schema | 12 个 |
| 生产包边界 | 66 个源文件、3 个入口文件 |
| Node 核心测试 | 603 项通过 |
| fixture 测试 | 51 项通过 |
| Python 契约测试 | 222 项通过 |

## 4. 隔离宿主

7C 没有生成候选包，也没有在隔离 DSH 安装。原因是 7C 当时 Page 3 尚未显示模块分节、真实目标卡尚未注册 Target Capability 描述，沙盘 UI 仍处于后续 7D/7E 范围。

## 5. 后续

7D 已把能力描述、模块分节和失败关闭接到沙盘 Page 3，并统一不提供适配器选择。7E 已把模块冻结并交给 6E 进行字段级读回；真实目标能力仍未注册。
