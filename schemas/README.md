# Schema 目录

本目录是机器可验证协议的单一来源。当前包含六个从旧仓库精确迁移的 v1 Schema、四个 4A 新定义的通用开局第一阶段 Schema、一个 7A Starting Package v2 Schema、一个 7C Target Capability v1 Schema、一个 8A Opening Preset v1 Schema，以及十二个 9A–9F 生命周期、配置交换与受控投影 Schema（含 Program Model v1 兼容基线与 v2、Runtime Presentation v1、Program Config v1 和 Runtime Terminal Projection v1）。来源、生成方式与摘要记录在 [`source-lock.json`](./source-lock.json)。

| Schema | 用途 |
|---|---|
| `flyleaf-workbench-capability-v1.schema.json` | 人物卡中的静态能力声明 |
| `flyleaf-profile-catalog-v1.schema.json` | 旧版受信任 Profile 集合；只作迁移与回归基线 |
| `flyleaf-adapter-capability-manifest-v1.schema.json` | 已注册运行适配器的能力清单 |
| `flyleaf-resolved-opening-configuration-v1.schema.json` | 冻结后的本局初始化信封 |
| `flyleaf-initialization-request-v1.schema.json` | 服务端创建的最小初始化请求 |
| `flyleaf-initialization-receipt-v1.schema.json` | 运行期成功初始化的权威回执 |
| `flyleaf-opening-card-declaration-v2.schema.json` | 卡片对共享开局入口的声明式支持与 Profile |
| `flyleaf-opening-configuration-v2.schema.json` | 第一阶段冻结后的开局配置 |
| `flyleaf-opening-request-v1.schema.json` | 最小 Consumer 的无正文消费请求 |
| `flyleaf-opening-receipt-v1.schema.json` | 冻结配置已被最小 Consumer 接收的权威回执 |
| `flyleaf-starting-package-draft-v2.schema.json` | Page 3 按对局保存的 Starting Package v2/v3；v3 增加 `openingPresetRef`，保留 v2 读取兼容 |
| `flyleaf-target-capability-v1.schema.json` | 目标卡变量 Schema、可写模块、字段类型和读回字段的适配器能力描述 |
| `flyleaf-opening-preset-v1.schema.json` | 作者开场的分类、隐含绑定、状态种子、世界书依赖和新局资格 |
| `flyleaf-program-model-v1.schema.json` | 9A 卡级 Program Model；引用宿主来源，不复制完整卡或世界书 |
| `flyleaf-program-model-v2.schema.json` | 9B/9C/9F 卡级 Program Model；单局事实留在 Opening，模型可选保存默认模板、受控展示槽位和显式目标能力模块快照 |
| `flyleaf-program-config-v1.schema.json` | 9E/9F 扉页自有卡片级配置交换；包含来源引用、Profile、目标摘要与模型草稿，不包含卡片/世界书/开场正文、Release 或运行状态 |
| `flyleaf-program-build-v1.schema.json` | 9A 一次性 Build；校验、编译和诊断，不进入 Binding/Session |
| `flyleaf-program-release-v1.schema.json` | 9A 不可变 Release；版本、摘要、Runtime contract 和制品引用 |
| `flyleaf-program-binding-v1.schema.json` | 9A 卡级 Binding；只决定下一局默认 Release，不修改旧 Session |
| `flyleaf-program-session-v1.schema.json` | 9A 单局 Session；锁定 Release、Opening 选择与 Runtime 链接 |
| `flyleaf-release-usage-ref-v1.schema.json` | 按 Release 分片的删除安全引用 sidecar，不提供对局浏览或恢复 |
| `flyleaf-opening-selection-v1.schema.json` | 单一作者/自定义开场选择；Page 3 与 Page 4 共享同一引用 |
| `flyleaf-program-release-tombstone-v1.schema.json` | Release 物理删除后的最小 tombstone；不保留 payload |
| `flyleaf-runtime-presentation-v1.schema.json` | 通用 Runtime 的受控主题、背景与立绘槽位；不保存 URL、CSS、HTML 或可执行内容 |
| `flyleaf-runtime-terminal-projection-v1.schema.json` | 通用 Runtime 终端通讯只读投影；有界联系人/消息白名单，不进入 Release、Session、Digest 或 Prompt |

旧 v1 初始化和运行适配协议继续作为迁移基线与第二阶段研究材料保留，不再定义第一阶段的新实现边界。第一阶段以 `flyleaf-opening-*` 契约为准。

## 迁移边界

旧仓库中的 `dsht-life-simulation-sample-profile-v1.schema.json` 是 test-only fixture，不属于生产协议。2A 已将它迁入 [`fixtures/ordinary-life/schema/flyleaf-life-simulation-sample-profile-v1.schema.json`](../fixtures/ordinary-life/schema/flyleaf-life-simulation-sample-profile-v1.schema.json)，由独立来源锁和 fixture 校验管理，不进入本目录的生产集合。

Schema 结构合法不等于业务兼容。模块交集、实体引用、Digest、Provider 注册和运行期应用仍需服务端语义校验。

## 维护规则

- 不直接修改已发布版本的 Schema；破坏性变化创建新版本。
- Schema、契约说明和共享 conformance fixtures 必须同步更新。
- Node 和 Python 不得各自维护一套语义不同的手写协议。
- 修改文件后更新 `source-lock.json` 并在 `CHANGELOG.md` 记录。
- 旧仓库迁入文件记录在 `files`，本仓库新定义文件记录在 `authoredFiles`。
- `npm test` 检查 JSON、协议标识、文件摘要和本地 `$ref`。
