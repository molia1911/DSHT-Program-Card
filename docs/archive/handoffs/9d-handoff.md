# 9D 新会话交接摘要

> 状态归档：本文件保留为 9D 接管前的交接快照；实际执行结果与门禁见
> [`docs/acceptance/9d-real-card-host-handoff.md`](../../acceptance/9d-real-card-host-handoff.md)。

- 基线：9C 已完成并推送（`125241e`，`rc.52`，`technical-preview`）。
- 验证：Node 686、fixture 51、Python 263、Schema 22、生产边界 77/3；隔离宿主 `3382`。
- 必读：`STATUS.md`、`docs/roadmap-9x.md` 的 9D、`docs/acceptance/9c-scene-runtime.md`、`AGENTS.md`。

## 目标

用真实卡跑通 `Studio → Release → Binding → Opening → Session → 宿主引擎/显式 Adapter → 通用 Runtime 前端`，同时建立解析质量、变量交接、读回与双 Session 隔离门禁。

执行引擎和运行状态归 DSH-Tavern 托管的 GameMode 或显式目标适配器；本产品不自建通用游戏引擎，也不扩展自有规则系统。9C 的 `scene-core` 薄 Runtime 仅作为自有 Release 的最小参考 Consumer，用于验证最小场景闭合，不能替代宿主 GameMode 或第三方 Adapter 兼容。

## 覆盖

单开场普通卡；多开场且绑定不同；`<initvar>`/`<stat_data>`/MVU；HTML 封面、问询/工坊、加密占位；超长世界书；同卡两个 Session、不同起始包。

## 记录

人物、地点、时间、在场人物、初始关系的准确/误报/漏报/人工补全比例；开 Studio/Runtime 前后旧字段差异；冻结快照、变量与扩展值交接、读回证明、Session 隔离、刷新/重启恢复。

MVU / `<initvar>` / `<stat_data>` 只按源内容分析，除非目标引擎明确接受，否则不当作程序变量。

## 门禁

至少一张真实普通卡通过宿主托管引擎或显式 Adapter 首尾闭环；冻结起始包、变量和扩展值交给目标引擎，产品不自行计算目标规则；服务端读回证明与冻结快照、目标引擎身份、变量槽位和 Digest 一致；双 Session 不串值；自有 `scene-core` 参考 Consumer、第三方 Adapter、`unavailable` 三态清楚；失败不生成虚假 Receipt；宿主仍缺跨插件 GameMode 调用或读回能力时，记录外部阻塞，不用扩展自有引擎绕过；8X 旧测试和旧数据继续通过。

## 非目标

自建通用游戏引擎、完整沙盘/经济/地图、第三方 `.dshcard` GameMode 兼容、Release 回滚（9E）、深度视觉优化（9F）。

## 顺序

1. 复核 `AGENTS.md`、9C 验收与引擎责任边界；
2. 拉起隔离宿主，只读导入真实卡；
3. 跑解析质量矩阵与同卡双 Session；
4. 验证冻结包、变量与扩展值交给宿主引擎/显式 Adapter，并核对读回 Receipt；
5. 新增 `docs/acceptance/9d-...md`；
6. 通过后再提交/推送。

## 边界

真实卡目录只读；不复制正文到仓库；不建插件级全局对局索引；不复制或争抢目标引擎实时状态；无宿主引擎/适配器时失败关闭，不伪造 Receipt。
