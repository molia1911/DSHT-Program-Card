# 7E 沙盘审核、冻结与交接验收

- 状态：自动化通过；7G 已将实现打入 `rc.28`，真实目标适配器仍未注册
- 日期：2026-12-13
- 架构：[`7e-sandbox-freeze-handoff.md`](../architecture/7e-sandbox-freeze-handoff.md)
- 前置：[`7d-page-3-v2-ui.md`](./7d-page-3-v2-ui.md)

## 1. 范围

本验收证明：

- 沙盘 `startingPackageDraft v2` 可以继续进入共用的 Page 4 开场白；
- Page 5 会重新解析目标能力，并校验 target、变量 Schema、必需模块和必需字段；
- 技术错误阻止冻结，叙事提示不阻止冻结；
- 冻结生成独立的 `frozenStartingPackage v2`，保存 core、modules、target、provenance、开场和交接字段声明；
- Page 6 使用冻结快照中的 target 解析显式适配器，不按注册顺序重新选择；
- Receipt v2 只记录目标引擎实际读回的字段；
- 必需核心字段或必需模块字段没有读回时，交接失败关闭；
- 旧冻结、草稿、开场、卡片、来源或目标能力变化会使已有快照 stale；
- 场景 v1 的审核、冻结、交接和失败关闭保持兼容。

不证明：

- 真实 `.dshcard` 已注册能力描述或 6E 适配器；
- 真实目标引擎已经初始化、写入或读回；
- 隔离 DSH 中已完成沙盘 Page 3–6 的视觉、交互、刷新和重启验收；
- 沙盘 AI 残差候选已覆盖全部模块字段；
- production Profile、Catalog、License 或正式发行版已存在。

## 2. 门禁矩阵

| ID | 场景 | 期望 | 证据 |
|---|---|---|---|
| 7E-01 | 沙盘 Page 3 保存 | 保存 v2 core/modules，并可继续到 Stage 4 | `opening-flow-view.test.mjs` |
| 7E-02 | 开场白基座 | 沙盘 `openingDraft` 绑定 v2 draft revision | `opening-setup-gate.test.mjs` |
| 7E-03 | 审核目标 | 重新解析当前卡能力并校验 target/capability digest | `opening-package-review.test.mjs` |
| 7E-04 | 必需模块 | 缺少必需模块或字段时产生技术阻断 | 审核服务、Gate 测试 |
| 7E-05 | 分级 | technical 阻止冻结，narrative/info 只提示 | 审核服务测试 |
| 7E-06 | 冻结结构 | 保存 core、modules、target、provenance、opening 和 handoff | 审核服务测试 |
| 7E-07 | 冻结/交接幂等 | 重复冻结和重复交接返回同一 revision/Digest 与 Receipt | Gate 测试 |
| 7E-08 | stale | 草稿、开场、卡片、来源或 capability 变化可识别 | 审核服务测试 |
| 7E-09 | 目标交接 | 使用冻结 target，不按注册顺序重新选择 | `opening-engine-handoff.test.mjs` |
| 7E-10 | 字段级读回 | Receipt 保存 `appliedFieldPaths` 和 `unsupportedFields.path` | 交接测试 |
| 7E-11 | 必需字段缺失 | 必需模块字段未读回时拒绝 Receipt | 交接测试 |
| 7E-12 | 伪造读回 | 快照 Digest 或读回字段不匹配时失败关闭 | 交接测试 |
| 7E-13 | v1 兼容 | 场景审核、冻结和交接回归继续通过 | 既有 6D/6E 测试 |
| 7E-14 | 生产边界 | 新服务、客户端和来源锁通过完整检查 | `npm run check` |

## 3. 自动化结果

| 检查 | 结果 |
|---|---|
| 沙盘完整冻结/交接专项 | 通过 |
| 必需模块读回失败专项 | 通过 |
| 沙盘 Page 3 继续到 Stage 4 | 通过 |
| Node 核心测试 | 613 项通过 |
| fixture 测试 | 51 项通过 |
| Python 契约测试 | 222 项通过 |
| 生产 Schema | 12 个 |
| 生产包边界 | 67 个源文件、3 个入口文件 |

## 4. 尚未执行的隔离验收

7E 没有生成新的技术预览候选包，也没有在隔离 DSH 安装。原因是：

- 生产插件仍没有注册真实 Target Capability 描述；
- 没有真实 `.dshcard` 注册 6E 适配器；
- 合成能力描述可以证明协议、冻结和失败关闭，但不能证明真实引擎已经接收字段；
- 当前公开宿主 API 不能跨插件枚举、调用或读回任意 GameMode。

因此 7E 的结论是“沙盘 v2 协议和测试适配器闭环完成”，不是“真实引擎闭环完成”。

## 5. 后续

7F 继续处理解除关联、归档、彻底删除、删卡后的对局清理和在途任务清理；7G 已将实现打入 `rc.28` 并完成宿主生命周期验收。真实引擎闭环仍需目标卡显式注册能力描述与适配器，或等待宿主公开跨插件 GameMode 调用/读回接口。
