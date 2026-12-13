# 文档目录

本目录只保存当前有效的项目文档。

- `architecture/`：当前架构、边界和决策。
- `acceptance/`：各阶段的必测场景和验收矩阵。
- `contracts/`：跨组件协议、数据模型和兼容规则。
- `codex-rules/`：Codex 规则的来源、版本和部署说明。
- `decisions/`：已经确认、需要长期追溯的仓库和架构决策。
- `migrations/`：已执行迁移的来源、路径映射和验证记录。
- `research/`：影响设计取舍的外部比较和调研，不直接构成规范。
- `roadmap.md`：通用开局设定第一阶段的 4A–4E 路线、门禁和完成状态。
- `roadmap-5x.md`：5A 之后的 5X 产品化路线，覆盖设计收口、基础入口、场景开局、沙盘开局和发布验收。
- `roadmap-6x.md`：本地确定性解析、AI 残差候选、Page 5 审核冻结和 Page 6 引擎交接路线。
- `roadmap-7x.md`：Page 3 Starting Package v2、目标卡变量 Schema、适配器能力和生命周期闭环路线。
- `roadmap-8x.md`：作者开场预设、状态种子、完整开场索引和单局装配路线。
- `acceptance/ui-quality-gate.md`：项目通用的视觉、键盘、触控、状态恢复和 AI 人工控制 UI 门禁。

4A 已批准。4B 已实现声明式共享入口、Card Declaration v2 语义校验、通用字段 UI、Opening Session 和 Draft 保存/恢复。4C 已接入世界书来源与条目选择、审核页和服务端来源证据重建。4D 已实现冻结 Snapshot、最小 Consumer、`opening_ready` Receipt、幂等和重入。4E 已完成隔离宿主安装、交互、卸载/重装和发布判定，结论为 `technical-preview`。六个旧 v1 Schema、旧运行期和两个 test-only fixture 继续作为迁移基线与回归材料保留。

5B 设计已批准。5C 已实现关联任意可读卡、按局三选一、原生退出、场景决定恢复和旧存档迁移，并在隔离 DSH `3382` 通过基础交互、刷新和进程重启验收。5D 已完成 Page 2 世界风格与资料范围检测、Page 3 场景起始包与草稿持久化、Page 4 独立开场白，并把 Page 1–4 收口到同一个连续工作台：阶段递进、允许返回、检测结果和编辑状态保持挂载，未保存修改在关闭或切换阶段前要求确认。工作台使用深海/晨雾双主题极光玻璃，主题选择可持久化；Stage 3 使用注册式分节折叠，Stage 4 使用独立 `openingDraft` 并支持原开场、改写和自定义。桌面和 390px 窄屏已通过隔离宿主验收。

6A 已实现通用字段、关键词和本地规则语义的 `openingExtraction` 契约；6B 已把它接入 Page 2–4。6C 新增宿主后台任务调用、`6000/3000` 字符预算、单局单请求、缓存、中止和 AI 候选审核；本地 Gemma4-26B 已真实返回通过校验的候选，接受候选只填入编辑器，仍需手动保存。6D 新增 Page 5 服务端审核、技术阻断、叙事提示、唯一冻结快照和 stale 判定；AI provenance 已实际进入冻结 revision `2`。6E 新增显式目标引擎适配器、服务端读回校验、持久化 Receipt 和无适配器失败关闭；隔离宿主的 unavailable 状态已通过，但当前公开宿主 API 不能跨插件调用或读回任意 GameMode，真实程序式卡闭环仍阻塞。

7A 已冻结 Starting Package v2 契约和 Schema。7B 已在现有单局 Repository 中实现 `startingPackageDraft`、v1 `sceneDraft` 只读映射、按局 revision CAS、target/modules 存储和 core-only 窄 RPC；7C 已扩展沙盘目标能力、服务端 target 绑定和模块校验；7D 已把沙盘 Page 3 接到 v2 草稿、自动目标绑定和动态模块，场景 Page 3 继续使用 v1 兼容流程。

7C 已新增 Target Capability v1：适配器按精确 `cardId` 声明目标变量 Schema、可写模块、字段类型和读回字段。服务端生成 target 绑定，场景开局仍只保存共同核心；7D 的沙盘 Page 3 不提供适配器选择，唯一目标自动只读绑定，多目标失败关闭。7E 已继续接通沙盘开场白、v2 模块冻结、target 交接和字段级读回；7F 已接通解除关联确认、原生返回提醒、归档语义和宿主删除事件清理。7G 已把 7D–7F 打入 `rc.28` 并在隔离宿主完成安装、解除关联、归档/恢复、彻底删除、删卡后的对局清理、390px 和重启验收。

8A 已定义 Opening Preset v1、状态种子、影响等级 A–D、新局资格和世界书依赖契约；8B 已实现纯本地开场索引，支持最多 256 个开场、封面/问询/工坊/正式开场/中途场景分类、`<initvar>`/`<stat_data>` 有界状态种子、禁用世界书依赖和确定性摘要。

8C 已在连续工作台 Stage 2 接通作者开场目录：紧凑可滚动列表、独立详情、人物/地点/时间/关系/世界书搜索、五类筛选和 D 级风险提示。`rc.32` 已用 54 开场真实卡完成自动化和隔离宿主技术验收：48 个可新开、6 个需复查，搜索、筛选和 390px 通过；复杂 HTML 首开场已归类为“封面 / 展示”。

8D 已把 Stage 2 选择变成 `selectedOpeningId + contentDigest` 单局绑定，Stage 3 只从选中开场的完整受限正文提取事实；封面、问询、工坊和 HTML 安全占位不再生成舞台事实。玩家角色条目、命中世界书人物和地点进入候选，`资料不足` 拆分为未检测、待确认、需填写和未支持。8E 让 Page 4 默认使用绑定开场，并在 Page 5 对地点、时间和最终正文来源差异给出非阻断叙事提示。8F 新增 Scene Draft v2 / Starting Package Draft v3 的 `openingPresetRef`，v1/v2 继续可读，选中开场 Digest 变化会使旧草稿 stale。

文档只保存当前有效事实。迁移批次记录负责追溯来源，不反向构成规范；旧仓库链接或文件存在也不自动代表其内容仍然有效。
