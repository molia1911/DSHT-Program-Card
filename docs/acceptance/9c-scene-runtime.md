# 9C 最小场景 Runtime 验收

- 状态：自动化、真实卡上游和隔离宿主下游验收通过
- 更新日期：2026-12-14
- 候选：`dsht-program-card@0.1.0-rc.52`
- 判定：`technical-preview`

## 1. 自动化验收

完整 `npm run check` 通过：

- Node 核心：`686` 项；
- fixture：`51` 项；
- Python 契约：`263` 项；
- 生产 Schema：`22` 个；
- 生产边界：`77` 个源文件、`3` 个入口文件。

9C 新增测试覆盖：

- 从 active Release 和冻结开场初始化一次；
- Program Session 与场景状态同时持久化；
- 稳定的服务端读回投影；
- 真实行动推进一个回合；
- stale revision 被拒绝；
- 模型异常、空响应和取消不写入回合；
- 冻结开场、卡片 revision 或 Release 变化时失败关闭；
- 同一对局重新构造服务实例后仍恢复同一 sidecar；
- Host RPC 字段校验和未知操作失败关闭；
- 服务端装配注册 Runtime handler 和 GameMode Provider；
- 宿主删除时取消在途模型响应；
- 取消关联、重新关联和过期提醒不阻断成功关联的回归测试。

## 2. 真实卡上游

隔离宿主中使用真实卡《猎笼计划 0.9》：

| 项目 | 结果 |
|---|---|
| Studio Program Model | revision 1 |
| Build | `succeeded` |
| Release | `0.1.0` |
| Binding | `active` |
| B1 默认模板 | 可读取 Release 的 `defaultTemplate` |
| B2 | 使用完全自定义开场，初始正文为空 |
| C1 | 冻结起始包和最终开场 |
| C2 | 自有 Runtime 适配器读回成功 |
| D1 | 使用冻结 Session 初始化 |

未修改宿主原卡或世界书，也未把真实卡正文写入本仓库。

## 3. 真实模型回合

隔离宿主连接到本机 `127.0.0.1:8190` 的 Gemma 模型后，D1 完成一次真实回合：

- Runtime revision：`1 → 2`；
- 回合：`0 → 1`；
- 模型叙事成功写入；
- `scene.turn = 1`；
- `scene.lastAction` 与保存的行动一致；
- `turns[0]` 保存同一回合的行动、叙事和时间；
- Program Session 的 Runtime Link、revision 和 Digest 同步更新。

本局只使用隔离测试值，不复用真实卡正文：

- 玩家：`测试旅人`
- 身份：`旅店新来的住客`
- 地点：`测试大厅`
- 时间：`清晨`
- 情境：测试场景摘要
- 在场：`测试同伴`
- 关系：`测试同伴 | 同行者`

## 4. 刷新、重启和生命周期

已在隔离 DSH `3382` 验证：

- 页面刷新后恢复同一 Session、同一 Release、同一冻结开场和第 1 回合历史；
- 宿主进程重启后再次进入仍恢复同一状态；
- 从“卡片 → 通用开局”取消关联后，当前局立即回到宿主原生输入区；
- 取消关联不删除 Runtime sidecar、冻结快照和回合；
- 重新关联后 D1 入口恢复，仍指向同一 Release、冻结开场和回合；
- 重新关联不再被过期对局提醒阻断；
- 宿主删除事件会取消在途 Runtime 模型响应，后续单局数据由宿主生命周期清理；
- 未建立插件级全局对局索引。

## 5. 窄屏

`rc.52` 的 D1 在 390px 视口检查通过：

```text
bodyScrollWidth     = 390
documentScrollWidth = 390
innerWidth          = 390
```

页面没有整体横向溢出；回合历史、行动输入和状态区在窄屏下保持可操作。

## 6. 候选包

- 目录：
  `/home/molia/AGENT/Test_Profile/DSHT-Program-Card-9C-Artifacts-20261214-rc52`
- ZIP：
  `/home/molia/AGENT/Test_Profile/DSHT-Program-Card-9C-Artifacts-20261214-rc52/dsht-program-card-0.1.0-rc.52.zip`
- Package Digest：
  `sha256:86093efc816ff3108e326ee36ae01115e2271c52656ab0336002b6db3f9e0037`
- ZIP SHA-256：
  `c26013530d106e88ad9d1e85cb77c4220b40193d8bbd07088ba4c4f496ac1a37`

已通过宿主自带 `createUserPluginInstaller().installFromZipFile(...)` 安装，并完成重启后读回。

## 7. 门禁结论

| 门禁 | 结果 |
|---|---|
| Runtime 消费冻结 Session，不重新解释 Draft | 通过 |
| 不修改冻结起始包 | 通过 |
| Session 锁定精确 Release | 通过 |
| 只更新受支持状态字段 | 通过 |
| 刷新和进程重启后可继续 | 通过 |
| 模型失败或取消不写入虚假回合 | 通过 |
| 关联开关不删除单局数据 | 通过 |
| 删除对局跟随宿主生命周期 | 通过 |
| 390px 无页面级横向溢出 | 通过 |
| 第三方 GameMode 兼容 | 未完成，保持显式阻塞 |
| 完整沙盘、经济、地图和长线事件 | 不在 9C 范围 |

9C 可以视为完成；9X 整体仍未完成，因为 9D 的真实卡质量矩阵、双 Session 隔离和首尾体验门禁尚未执行。
