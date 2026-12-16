# 9D 多开场多视角提取与当前状态锚定验收

- 阶段：9D 解析质量强化（技术预览）
- 日期：2026-12-15
- 判定：`technical-preview`；不引入模型、embedding 或第三方运行时依赖
- 关联实现：`opening-analysis.mjs`、`opening-extraction.mjs`、`opening-state-hints.mjs`、`program-studio.mjs`

## 1. 验收对象与边界

本次验收使用隔离 DSH `3382` 中已经导入的目标真实卡，通过宿主 `getCard`/插件
`analyzeOpening` 只读读取；没有读取本地卡目录，没有把人物卡、世界书或开场正文复制进
仓库，也没有调用模型或 embedding。

目标卡的结构只记录可公开统计：

- 3 个互斥开场；
- 13 个世界书条目，其中 12 个启用、1 个禁用；
- 无 `<initvar>`、`<stat_data>` 或 MVU 状态种子；
- 每个开场末尾含人类可读的 `〔状态〕` 块；
- 三个开场的主视角不统一，第二个开场正文存在内部时钟逆序。

## 2. 已落地的修正

1. **禁用条目与核心条目选择**：`opening-analysis.mjs` 在进入信号、槽位和提取前过滤
   `enabled=false` 的条目；`buildOpeningExtraction` 也做防御性过滤。相关排序优先保留
   人物、事件与地点类条目，再按开局相关性和分数填充，避免核心人物/时间线被常驻条目
   挤出。
2. **多视角开场分别识别主角**：第二人称开场通过引号内直接称呼与“叫你/称你为”证据
   匹配世界书人物；第三人称限知开场通过主导人称与开头人物主语匹配。主角身份从匹配到
   的人物条目读取，不再假定整张卡只有固定主角。
3. **当前状态锚定末尾状态块**：解析 `她在`/`他在` 状态行。主角为女性或状态明确写
   “和你一起”时，用当前状态地点作为 `scene.location`；`scene.situation` 从正文末尾
   选取当前句并拼入当前场景/时间，不再截取开场第一句作为当前情境。
4. **在场人物锚定当前窗口**：`cast.present` 只在正文末尾窗口、状态块、明确的同处
   描述和启用世界书中的人物列表里取人名；当前条目名称优先取显式 `姓名:`，不再把
   “第三者”等世界书角色标签当成人物名。不会自动把已经离场或只在电话/对话中出现的人
   当作在场者。
5. **地点清洗与时钟冲突**：提取地点前移除引号对话，拒绝动作短语、带“有家/就在”的
   片段和未解析模板；状态块时间与叙事时钟明显逆序时，保留 `ambiguous` 并生成冲突
   候选，不静默覆盖。
6. **关系误报收紧**：世界书关系只接受明确的“某人的关系”或直接角色关系句式，避免把
   “有男朋友”中的“朋友”子串误判为人物关系。
7. **Studio 显式开场参数**：`generateModel` 现在校验并传递 `openingId` /
   `openingDigest`；不传时仍保持卡片级模型与原行为，不自动选择任一开场。显式传入
   合法开场时，才用该开场 `ready` 字段生成有作用域的 `defaultTemplate`；未知开场、
   错误 Digest、仅给 Digest 均失败关闭。Studio 前端仍保持卡片级入口，不替玩家隐式
   绑定单场事实。

## 3. 质量对比（同一真实卡，只读）

| 字段 | 修正前 v4 | 修正后（隔离宿主 `rc.66`） |
|---|---|---|
| `protagonist.displayName` | 0/3 命中 | 3/3 `ready` |
| `protagonist.identity` | 0/3 命中 | 3/3 `ready` |
| `scene.location` | 3/3 `ambiguous`，混入动作/对话片段 | 3/3 `ready` |
| `scene.time` | 3/3 `ready`，逆序开场未降级 | 2/3 `ready` + 1/3 `ambiguous`（冲突候选） |
| `scene.situation` | 3/3 截取开场前两句 | 3/3 锚定当前末尾与状态块 |
| `cast.present` | 1/3 正确，出现角色标签误判 | 2/3 有正确在场候选 + 1/3 正确为空 |
| `relationships` | 3/3 `missing` | 3/3 `missing`（未补造） |
| `engine.programVariables` | 3/3 `unsupported` | 3/3 `unsupported` |

世界书选择结果中，禁用条目 0 个进入分析；8 个选中条目包含人物基础与时间线证据。
全部 3 个开场仍通过 Schema 校验，证据摘要与引文 grounding 通过，0 次模型调用。

需要明确保留的限制：

- 目标卡的关系语义仍以 `missing` 返回；本次没有用不可靠的关系词子串冒充结果；
- 当前第三人称视角推断是确定性启发式，不替代玩家审核；复杂叙事仍需保留候选选择；
- Studio 前端尚未提供开场选择器，显式开场默认模板目前由 API/宿主持有者调用触发。

## 4. 自动化与隔离宿主验证

### 自动化

| 检查 | 结果 |
|---|---|
| `npm run check` | 通过：797 项 Node 核心测试、51 项 fixture 测试、263 项 Python 契约测试、25 个生产 Schema、83 个源文件与 3 个入口文件 |
| `git diff --check` | 通过 |
| 新增回归 | 禁用世界书过滤、核心人物/时间线保留、多视角主角、状态块地点/时间/情境、当前在场人物、时钟冲突、引号/动作地点清洗、Studio 显式开场参数 |

### 隔离宿主

- 候选：`dsht-program-card@0.1.0-rc.66`（技术预览、内部公测，`private: true`）；
- Package Digest：`sha256:e1782937cf023ce50f35fa0aae35ec6cbe4ac473b29951a4aeef2b0d373f4ff0`；
- ZIP SHA-256：`3037be654b204b44f295f604821e81d8e3c8f2aa1d798122f504347970a27646`；
- 来源 HEAD：`be8894e`，工作树 `dirty: true`（包含本轮未提交改动）；
- 升级前备份：`/home/molia/AGENT/Test_Profile/DSHT-Program-Card-9D-Artifacts-20261215-rc66/plugin-backup-rc64`；
- 安装方式：隔离宿主 `createUserPluginInstaller().installFromZipFile(...)`；
- 重启：仅重启隔离 3382（PID `107577` → `219932`），未触碰主宿主 3081；
- 加载结果：`listUserPlugins` 返回 `version: 0.1.0-rc.66`、`state: loaded`、`enabled: true`；`.tavern-status.json` 为 `ok: true`；
- 只读复验：通过宿主 `callPluginHandler("dsht-program-card/opening-settings", { op: "analyzeOpening", ... })` 对 3 个开场分别验证字段状态，与本地离线结果一致；
- 卡片保护：16 个卡片文件哈希升级前后一致；未把卡正文写入仓库或候选包。

## 5. 后续项

- 关系抽取需要独立的高精度规则或显式人工/模型审核流程；
- Studio UI 若需要开场选择器，应先提供可选界面草案并由所有者确认；
- Release 读取时的 artifact 正文摘要复核仍未纳入本轮；
- 真实第三方 Adapter、Release 物理删除与 9G 正式公开发布保持原路线边界，本轮不推进；
- 本轮不 commit、不 push。
