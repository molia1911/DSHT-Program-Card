# 7B Starting Package Repository 验收

- 状态：自动化通过；7G 已将实现打入 `rc.28`，真实沙盘 Target Capability 仍未注册
- 日期：2026-12-13
- 架构：[`7b-starting-package-repository.md`](../architecture/7b-starting-package-repository.md)
- 契约：[`starting-package-v2.md`](../../contracts/starting-package-v2.md)

## 1. 范围

本验收证明：

- Repository 能按 `gameId` 保存和读取 v2 Starting Package；
- v1 `sceneDraft` 能只读映射为 v2 共同核心；
- revision、draftId、卡片和 target 冲突会失败关闭；
- 窄 Host RPC 能保存 core-only v2 草稿；
- 7B 不会把 target/modules 的未实现能力伪装成已接通。

本验收不证明：

- 目标卡变量 Schema 已解析；
- 适配器能力已注册；
- Page 3 已展示模块；
- Page 5 已冻结 v2 modules；
- Page 6 已向真实引擎交接；
- 解除关联、归档或删除已完成。

## 2. 门禁矩阵

| ID | 场景 | 期望 | 证据 |
|---|---|---|---|
| 7B-01 | v2 首次保存 | revision 1，写入后读回一致 | `starting-package-draft.test.mjs`、Repository 测试 |
| 7B-02 | 按局隔离 | 同一张卡的两个 `gameId` 不共享草稿 | Repository 测试 |
| 7B-03 | v1 读取 | `sceneDraft` 映射为 v2 core，原 v1 不变 | Repository、Gate 测试 |
| 7B-04 | v1 首次保存 | 生成独立 v2 `draftId` 和 revision 1 | Repository、Gate 测试 |
| 7B-05 | revision CAS | 旧 revision 被拒绝，不覆盖新值 | Repository、Gate 测试 |
| 7B-06 | 相同内容 | 返回 `unchanged: true`，不增加 Repository revision | Repository 测试 |
| 7B-07 | draftId 不可替换 | 同一局切换 draftId 失败 | Repository 测试 |
| 7B-08 | 卡片绑定 | 已有 target 的对局不能切换到另一张卡 | Repository 测试 |
| 7B-09 | target/modules | Repository 能严格保存；非空模块必须绑定 target | Service、Repository 测试 |
| 7B-10 | provenance | 未知路径、非法来源和 `confirmedBy` 非玩家失败 | Service 测试 |
| 7B-11 | stale | analysis、card revision 或 source digest 变化可识别 | Service、Gate 测试 |
| 7B-12 | RPC core-only | 非空 target/modules 在 7C 前失败关闭 | Gate 测试 |
| 7B-13 | 旧存储 | 无 `startingPackageDraft` 的旧信封自动补 null | Repository 兼容测试 |
| 7B-14 | 生产边界 | 新源文件进入来源锁，生产包不引用 fixtures | `npm run check` |

## 3. 自动化结果

| 检查 | 结果 |
|---|---|
| `npm run check` | 通过 |
| 生产 Schema | 11 个，摘要与本地 `$ref` 通过 |
| 生产包边界 | 65 个源文件、3 个入口文件 |
| Node 核心测试 | 594 项通过 |
| fixture 测试 | 51 项通过 |
| Python 契约测试 | 222 项通过 |
| 规则快照 | `codex-rules@v1.0.0` 10 个文件通过 |

7B 专项新增测试覆盖：

- core-only v2 构造与 provenance；
- v1 映射；
- sandbox target/modules；
- 未知 provenance 路径；
- 按局隔离；
- revision、draftId 和卡片冲突；
- RPC core-only 门禁。

## 4. 隔离宿主

7B 没有生成新候选包，也没有在隔离 DSH 中安装。原因：

- 7B 不修改 Page 3 前端；
- 现有 Page 3 仍使用 v1 `sceneDraft`；
- target/modules 的服务端能力已在 7C 接通，浏览器入口仍要等 7D UI。

因此不能用隔离宿主页面证明 v2 已完成用户可操作闭环。

## 5. 后续

7C 已定义目标卡变量 Schema、适配器能力描述和模块注册，并把沙盘 target/modules 输入接入窄 RPC。7D 才会修改 Page 3 前端。
