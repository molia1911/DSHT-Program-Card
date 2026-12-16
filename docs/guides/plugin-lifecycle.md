# 扉页 / Flyleaf 插件生命周期运行手册

- 适用范围：`flyleaf-workbench@0.1.0` 的极小范围内部公测与隔离验收
- 当前判定：`technical-preview`、`invited-internal-beta`；不是 production
- 相关记录：[`0015-9g-internal-beta.md`](../decisions/0015-9g-internal-beta.md)、
  [`9g-internal-beta-readiness.md`](../acceptance/9g-internal-beta-readiness.md)

## 1. 开始前必须知道

- 本手册只覆盖宿主已有插件安装器、重启和备份流程；不要直接改写宿主内部数据库或
  `plugin-data` 文件；
- 人物卡、世界书与开场原文归 DSH Tavern 所有，插件只读访问；不要把真实卡内容、
  模型日志或用户隐私写入仓库、工单或公开发布物；
- 候选包仍是 `private: true`、`publishable: false`、`licenseStatus: unresolved`。
  在没有获批 License 与分发策略前，只能按所有者确认的极小范围内部试用，不得公开
  再分发；
- 候选包至少要求 Node.js `>=24`、DSH Tavern `3.7.0+` 且包含持久化
  `gameModeHandoff` 读回修复（或等价能力构建）；已验证宿主提交
  `a540d1116a7e3f333fd3d194487e0d0fa66af0ab`；
- 当前候选 ZIP 的目标路径仍不包含真实第三方适配器或 `.dshcard` 导出。

## 2. 变动前备份与基线

任何安装、升级、回滚或卸载前，先完成以下只读核对与仓库外备份：

1. 记录宿主版本、DSH Tavern 提交（若可读）、待安装插件版本、ZIP 文件名与 SHA-256、
   当前插件版本和来源 commit；
2. 记录当前 `.tavern-status.json` 的状态、插件启动日志和插件注册情况；
3. 备份活动插件目录、插件设置与宿主配置到仓库外的受限目录，保留此前已验证的 ZIP
   或插件目录快照；
4. 对人物卡目录、`plugin-data` 目录和必要的对局数据做只读摘要清单，记录安装前后
   预期不变的基线；
5. 如需验证完整对局恢复，同时备份宿主 Profile 或整个隔离 Profile；不要只备份插件
   代码却假定对局数据也能随代码回退；
6. 备份仅保留在宿主维护的隔离位置，不复制卡片正文到仓库或测试报告。

建议在清单中记录：

```text
host version / commit
plugin version / source commit / dirty
archive filename / SHA-256 / packageDigest
previous plugin backup path / plugin-backup path
cards checksum before / after
plugin-data checksum before / after
```

## 3. 安装

1. 确认候选 ZIP 的 SHA-256 与发布记录一致；候选元数据中的 `source.dirty` 若为
   `true`，只能视为受控内部候选，不能当作可追溯正式发行物；
2. 通过 DSH Tavern 的插件管理页 ZIP 上传功能，或宿主公开的
   `createUserPluginInstaller().installFromZipFile(...)` 安装；不要手工拼装插件
   目录绕过宿主安装器；
3. 按宿主提示重启 DSH Tavern，使新插件版本生效；
4. 重启后核对：
   - 插件管理页显示的版本与安装包一致；
   - 插件目录中的 `.tavern-status.json` 为预期状态且 `ok: true`；
   - 启动日志没有新插件加载错误；
   - 卡片文件与基线摘要一致，未被安装流程修改；
   - 插件默认关闭时没有注册专用入口；显式启用后入口与预期一致；
   - 不包含真实第三方卡兼容声明，也没有伪造的 handoff Receipt。

如果宿主启动失败、版本不符、`ok` 非 `true` 或出现未预期数据改动，停止继续测试，
按第 6 节处理。

## 4. 升级

1. 先按第 2 节备份当前插件、设置和数据；
2. 保持 package identity 为 `flyleaf-workbench`，通过宿主 ZIP 安装器替换安装新版本；
3. 重启宿主并确认新版本、`.tavern-status.json`、日志和入口正常；
4. 只读检查已有数据：
   - 旧 Session 是否仍锁定原 Release 并可恢复；
   - 旧冻结快照、Runtime sidecar、Receipt 是否可读且未被原地改写；
   - 卡片目录、旧 `plugin-data` 是否有未预期变化；
   - 新 Release 是否只影响新 Session，而不是静默切换旧局；
5. 只有以上检查通过后，才进行新会话或新 Release 的体验验证。

升级不得绕过 9E 的版本兼容门禁：如果新版本改变了存储 Schema、Release 引用或
Session 结构，而旧数据读取失败，应保留错误诊断并回滚，不得手动修补数据或在失败
状态下继续写入。

## 5. 回滚

回滚是“恢复已验证的插件版本”，不自动等于“恢复对局数据”。执行前必须确认：

- 拥有此前验证过的旧 ZIP 或完整插件目录备份；
- 当前数据写入方与待恢复版本满足 9E 的旧数据兼容要求，旧 Session/Release 仍可读；
- 如果较新版本已经改写存储结构且旧版本不能读取，先停止写入，按所有者确认的完整
  Profile/数据快照回滚方案处理；不要继续安装旧代码覆盖较新数据；
- 不能通过删除 `plugin-data`、清空对局或修改冻结快照来“制造”回滚成功。

标准回滚步骤：

1. 停止 DSH Tavern，确认没有正在进行的模型请求或写入；
2. 通过宿主安装器安装旧版 ZIP，或在宿主支持时恢复备份的插件目录；保留当前数据
   的独立备份，不要先覆盖唯一副本；
3. 除非明确决定恢复整套 Profile 快照，否则保留人物卡与历史对局数据不变；
4. 重启宿主，核对旧插件版本、`.tavern-status.json`、日志、入口和既有 Session/
   Release 读回；
5. 若旧版本无法读取当前数据，停止操作，保留现场并恢复完整 Profile 备份或报告
   不兼容，而不是删除数据重来。

## 6. 卸载

1. 先备份需要保留的数据与设置；
2. 使用宿主插件管理页或宿主 API 卸载 `flyleaf-workbench`；
3. 卸载会移除插件注册与运行期入口；人物卡文件和历史对局数据仍由宿主保留，插件
   不会自动清理它们，也不会删除真实卡；
4. 重新安装后检查旧数据是否仍可读取；不要把“已卸载”理解为“已删除所有数据”；
5. 如确实需要删除某个对局，使用宿主自己的对局删除流程；不要为了卸载插件而删除
   人物卡目录或手工清空整个 `plugin-data`。

## 7. 排障

| 现象 | 处理 |
|---|---|
| 插件页版本与 ZIP 不一致 | 停止操作，核对 ZIP SHA-256 与候选元数据，重新通过宿主安装器安装 |
| `.tavern-status.json` 非 `ok: true` 或启动日志报错 | 停用插件，保留日志与备份，回滚上一个已验证版本；不要继续写入 |
| 升级后旧 Session/Release 读不回 | 停止写入，记录错误码与版本；按 9E 兼容门禁处理或回滚，不手工编辑数据 |
| 显示 `unavailable` | 先确认是否存在显式 Adapter / 目标 `gameModeHandoff`；这是预期失败关闭，不生成 Receipt |
| 目标拒绝 handoff 或读回字段缺失 | 保留冻结快照与诊断，检查目标引擎能力；不要伪造 Receipt 或降级成 `scene-core` 成功 |
| 卡片或 plugin-data 摘要发生变化 | 立即停止测试，保存差异与哈希清单；不得静默覆盖或清理现场 |
| 浏览器入口空白或旧缓存 | 核对宿主版本、插件启用状态与日志后刷新/重启；仍失败则回滚 |

排障产出只记录版本、错误码、时间、可公开的摘要和复现步骤；不要附带真实卡正文、
世界书原文、用户对局内容或模型完整输出。

## 8. 数据安全与发布门禁

- 真实卡目录保持只读；不复制人物卡、世界书或开场正文到仓库、测试夹具或候选包；
- 不建立插件级全局对局索引；引用安全数据仅用于 Release 保护和删除阻断；
- 不接收任意卡片 HTML/JavaScript/CSS 作为通用 Runtime；第三方界面走自己的
  Adapter/GameMode；
- 不将 `scene-core` 的成功当作宿主或第三方引擎兼容证据；
- 不把 `.dshcard` 导出、第三方兼容矩阵、公开 Catalog 或 production 状态写成已完成；
- 每次发布前运行仓库完整检查，核对候选元数据与 ZIP SHA-256，并把实际结果写入
  9G 验收记录；不提交自动生成的候选包、备份或日志。
