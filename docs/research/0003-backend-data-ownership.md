# 同类项目后端数据所有权与并发调研

- 日期：2026-12-13
- 问题：DSH Tavern、SillyTavern 生态中的同类项目如何设计后端？哪些做法适合产品二的“开局转接层”，哪些不应照搬？
- 结论影响：[`6X 开局后端边界审查`](../architecture/6x-backend-review.md)、Page 3 起始包设计，以及后续目标引擎适配器

## 1. 结论摘要

1. 同类项目真正解决的问题不是“再做一个表单后端”，而是四个边界：谁拥有数据、谁可以写、写入冲突如何发现、失败后如何恢复。
2. 可以归纳为四种模式：
   - 外部存储 + 跨插件适配器；
   - 同域内存同步；
   - 插件自持文件存储；
   - 独立服务 + 数据库 + 同步协议。
3. 产品二应组合第一种和第三种：宿主继续拥有卡片、世界书和开场；产品二只拥有本局起始包、冻结快照和交接回执；目标程序式引擎拥有运行期状态。
4. 当前阶段不需要独立数据库或常驻 HTTP 服务。插件内的按局串行写队列、revision CAS、读回校验和 digest 已足够覆盖当前数据量。
5. 最值得补的不是更多表，而是更清楚的字段所有权、目标引擎能力描述和可证明的交接读回。

## 2. 样本与许可

| 项目 | 形态 | 后端特征 | 许可 |
|---|---|---|---|
| [`gaogzs/tavern-image-people-library`](https://github.com/gaogzs/tavern-image-people-library) | DSH 插件 | 通过另一个插件的 HTTP 接口读写，revision CAS | README 标注 MIT；当前检出目录没有 `LICENSE` 文件 |
| [`WhichWitchWin/character-archives`](https://github.com/WhichWitchWin/character-archives) | DSH 插件 | `plugin-data` 自持文件、快照、串行写队列 | GPL-3.0 |
| [`plokid/dsh-tavern-style-library`](https://github.com/plokid/dsh-tavern-style-library) | DSH 插件 | 全局 `plugin-data` + 每局 `gameData`，容量上限 | MIT |
| [`Arczium/ST-NPC-Book`](https://github.com/Arczium/ST-NPC-Book) | SillyTavern 扩展 | Scanner/Scribe 两阶段 AI、原子 upsert、游标回滚 | AGPL-3.0 |
| [`GalliumWang/ST-Lorebook-Manager`](https://github.com/GalliumWang/ST-Lorebook-Manager) | SillyTavern 扩展 | 无后端，直接改宿主内存并派发更新事件 | MIT |
| [`dmitryplyaskin/SillyInnkeeper`](https://github.com/dmitryplyaskin/SillyInnkeeper) | 独立服务 | Express、SQLite/FTS、chokidar、SSE | AGPL-3.0 |
| [`JL0952/tavern-manager`](https://github.com/JL0952/tavern-manager) | 独立服务 | JSON 库、copy-on-write 事务、canonical hash、同步 CAS | AGPL-3.0 |
| [`weixinlll/dsh-tavern-image`](https://github.com/weixinlll/dsh-tavern-image) | DSH 插件 | 人物库、图片提供方、内部存储与跨插件只读 Provider | MIT |

许可说明：以上项目只用于研究设计模式。GPL/AGPL 项目不能直接复制实现到本仓库；MIT 项目也应逐文件核对来源和许可文件。

## 3. 四种数据所有权模式

### 3.1 A1：外部存储 + 跨插件适配器

代表：`tavern-image-people-library`。

它不直写 `dsh-tavern-image` 的 `definitions.json`，而是：

- 读取对方工作台的 `/api/state`；
- 读取 `characters.revision`；
- 克隆当前人物列表；
- 合并同名或别名记录；
- 带 revision 写回 `/api/save`；
- 遇到 `409` 或 revision 冲突时重新读取、重新合并，最多三次；
- 只补空字段，不覆盖已有值；
- 使用固定字段白名单，非法字段直接报错；
- 对 `characterAutoUpdate` 只读配置，仅用于回执提示。

这套设计的价值是承认“我不是数据所有者”。它没有另建人物库，也没有假装能解决对方的局内状态。

缺点是它依赖端口扫描和另一个插件的 HTTP 服务。产品二不应复制这个发现机制；宿主已经提供插件调用和宿主 RPC。

### 3.2 A2：同域内存缓存 + 事件同步

代表：`ST-Lorebook-Manager`。

它没有独立后端，直接修改 SillyTavern 的世界书缓存，再调用宿主更新函数并派发 `WORLDINFO_UPDATED`。这避免了“插件保存后又被宿主旧内存覆盖”的典型问题。

适用条件很严格：

- 插件与宿主运行在同一页面上下文；
- 宿主公开了可安全修改的缓存和更新事件；
- 数据量小，且不需要跨进程持久化。

产品二目前是 DSH 插件，不应依赖宿主私有内存；这条路线只能作为“宿主写入后要通知/刷新”的参考，不能成为主存储方案。

### 3.3 A3：插件自持文件存储

代表：`character-archives`、`style-library`。

它们的共同做法是：

- 数据放在宿主数据目录的 `plugin-data/<plugin>/`；
- 整局数据通过 `saveGameData` 保存；
- 自持文件使用 `.tmp` 写入后 `rename`；
- 读失败返回空或明确错误，不伪造数据；
- 按轮保存快照；
- 剪枝或替换时把旧文件移入 `trash/`，不直接硬删；
- 整局读改写通过串行队列，避免多个回合同时覆盖；
- `index.json` 可读但不被信任，磁盘扫描才是事实。

`style-library` 还明确承认 Tavern 单插件 JSON 的容量上限，并提供拆库流程；这比静默丢数据更可靠。

### 3.4 A4：独立服务 + 数据库 + 同步协议

代表：`SillyInnkeeper`、`tavern-manager`。

`SillyInnkeeper` 使用 SQLite、FTS、文件监听和 SSE：

- chokidar 监听卡片目录；
- 防抖约 2 秒，等待文件写入稳定；
- 扫描任务用 `running` / `requestedAgain` 合并重复请求；
- SSE 广播扫描开始、进度、完成和重新同步事件；
- 事件带 revision，客户端可以丢弃过期事件；
- 内容哈希用于去重，忽略容易变化的日期字段。

`tavern-manager` 使用更严格的事务和同步协议：

- 整库 copy-on-write 草稿；
- `touched` 集合只标记真正修改的记录；
- 串行 writer 执行读改写；
- 记录级 `sync` 元数据由事务边界管理，调用方不能伪造；
- canonical projection 哈希；
- `baseRevision` CAS；
- 冲突区分“旧 revision”和“未来 revision”；
- 内容相同返回 `unchanged`，不重复写；
- 重复检测按精确哈希、回退哈希、名字+开场、名字+描述、名字分级，并带置信度。

这套能力很强，但前提是存在大量跨局资料、搜索和同步需求。产品二当前是“本局起始包转接”，没有必要先上数据库和常驻服务。

## 4. AI 管线中值得借鉴的部分

`ST-NPC-Book` 的两阶段管线提供了一个很适合产品二的边界：

1. Scanner 只判断哪些实体需要处理；
2. Scribe 只对选中的实体生成或更新内容；
3. 所有 worker 成功后才一次性 upsert；
4. 写入前保存 slice 快照；
5. 只有全部成功后才推进扫描游标；
6. 失败时整个 slice 回滚，不产生半截状态。

产品二的对应关系是：

- Page 2 的本地解析是 Scanner；
- 6C 的 AI 只补 `missing/ambiguous` 槽位；
- 玩家审核后才进入草稿；
- Page 5 冻结前不推进任何运行期状态；
- Page 6 适配器读回成功后才生成 Receipt。

这里最重要的不是“并行调用模型”，而是“提交边界”。候选可以并行生成，但权威状态只能在完整校验后一次性提交。

## 5. 可借鉴的具体机制

### 5.1 单写者与 CAS

- 同一局所有写入进入一条串行队列；
- 写入带 `repositoryRevision` 或对象 revision；
- 冲突时重新读取并重新计算，不盲目覆盖；
- 内容摘要相同可以返回 `unchanged`。

产品二现有 `opening-session-repository.mjs` 已经有按局队列和 revision 校验，方向正确。

### 5.2 原子落盘与读回

- 宿主提供的 `saveGameData` 是提交点；
- 提交后必须读回；
- 读回不一致时返回 `WRITE_OUTCOME_UNKNOWN`，不能声称成功；
- 如果宿主未来支持临时文件和 rename，可进一步做到文件级原子写。

### 5.3 规范哈希与去重

- 对稳定字段做 canonical JSON 哈希；
- 忽略时间戳、导出路径等易变字段；
- 精确哈希优先，其次才是名称、开场、描述等模糊匹配；
- 模糊匹配必须返回置信度和候选，不能自动合并。

这适合产品二的 `sourceDigest`、`snapshotDigest` 和未来的 `unchanged` 判定，但不适合把不同卡片自动归并。

### 5.4 证据与规则分离

`style-library` 的“摘录是证据，风格卡是规则”可以直接映射为：

- 卡片、世界书条目、短摘录是证据；
- 本地抽取和 AI 候选是候选；
- 玩家确认后的起始包才是规则；
- 冻结快照和 Receipt 才是交接事实。

### 5.5 锁定层级

`character-archives` 使用人物锁、栏目锁和值锁，子锁不能比父锁更宽。产品二后续可以对应为：

- 来源锁：整张卡或整本世界书只读；
- 分组锁：场景、人物、资源等分组只读；
- 字段锁：玩家手填值不被 AI 覆盖。

## 6. 不应照搬的设计

- 端口扫描寻找其他插件接口；
- 为每种实体复制一套完整资料库；
- 把同一角色同时维护在卡、世界书和插件私有库三处；
- 为了当前需求引入独立数据库、SSE 和后台守护进程；
- 依赖 256 KB 单文件上限再靠拆库绕过；
- 让 AI 直接写权威状态；
- 复制 AGPL/GPL 项目的代码。

## 7. 对产品二的架构结论

推荐三层所有权：

```text
DSH Tavern
  拥有卡片、世界书、开场、宿主 revision 和原生游玩
        ↓ 只读来源
产品二
  拥有本局起始包、草稿、冻结快照、AI provenance、交接 Receipt
        ↓ 显式适配器
目标 .dshcard 程序式引擎
  拥有运行期状态、规则推进和最终游玩投影
```

产品二的后端逻辑应保持窄接口：

1. `source resolver`：读取宿主来源和 revision，不复制正文；
2. `extractor`：本地规则优先，输出候选和证据；
3. `session repository`：按局单写者、revision CAS、读回；
4. `review/freeze`：技术阻断与叙事提示分级，生成唯一冻结快照；
5. `engine adapter`：目标引擎声明字段、写入并读回；
6. `receipt`：只证明已经读回的事实，不证明运行期后续行为。

## 8. 来源

外部资料均为 2026-12-13 读取或核对：

- <https://github.com/gaogzs/tavern-image-people-library>
- <https://github.com/WhichWitchWin/character-archives>
- <https://github.com/plokid/dsh-tavern-style-library>
- <https://github.com/Arczium/ST-NPC-Book>
- <https://github.com/GalliumWang/ST-Lorebook-Manager>
- <https://github.com/dmitryplyaskin/SillyInnkeeper>
- <https://github.com/JL0952/tavern-manager>
- <https://github.com/weixinlll/dsh-tavern-image>

外部项目会继续更新。本记录只比较架构模式，不把其当前实现当作本项目稳定契约。
