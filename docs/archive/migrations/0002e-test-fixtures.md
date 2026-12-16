# 0002E：测试夹具与真实卡逻辑证据

- 状态：已完成
- 执行日期：2026-12-11
- 来源仓库：`molia1911/DSHT-Program-Card-Issue`（私密）
- 来源提交：`38e03270559ef3bbd0111d37c4c8f81491044b27`
- 目标目录：`fixtures/ordinary-life/`、`fixtures/journey-minimal/`

## `ordinary-life@1.0.0`

本夹具是确定性回归基线，不进入生产包。2E 在原有 Schema、常量和 Validator 基础上迁入：

- Profile Catalog 与 Adapter Manifest；
- Runtime Builder 与 committed entity registry；
- Playable Engine 与 Projector；
- 结构化 Draft workspace 和 playable view；
- Profile、视图、初始化准备和 GameMode journal 测试。

源文件按以下模式处理：

| 类型 | 模式 |
|---|---|
| Schema、常量、Validator、Profile 数据、Runtime、Engine、Projector、视图 | 逐字节迁移 |
| `profile/profile-pack.mjs` | 从旧测试 Pack 重构，改为显式 test-only 组合层 |
| 测试 | 调整仓库路径；断言和测试数据保持确定性 |

## `journey-minimal@1.2.0`

本夹具只保留可复现的 Profile、上下文读取器、视图和确定性逻辑测试，不保留原始真实卡证据。

迁移时执行了以下脱敏：

- 删除或替换真实卡名、开场、人物名和关系叙事文本；
- 将原世界书标题和内容替换为 `Fixture Rules`、`Fixture Companion`、`Fixture Story State` 及显式 fixture 文本；
- 将测试模型输出替换为 `Fixture narration ...` 等合成内容；
- 将测试 Provider 身份改为 `fixture-owner:journey-fixture`；
- 使用合成的 `card-declaration.json` 替代旧 `card.json`；
- 同时清除生产包测试中遗留的旧卡名、开场和备用开场示例；
- 不迁入 token、本地绝对路径、真实实例身份、截图、模型日志或浏览器运行目录。

`journey-minimal-profile.test.mjs` 的生成客户端测试只调用仓库内的 browser bundler 并检查产物，不启动浏览器。完整浏览器旅程仍需在隔离 DSH 中手工执行，普通 CI 不覆盖。

## 机器锁

两个 fixture 目录各自使用 `source-lock.json` schema v2。锁文件为每个非测试文件记录：

- 新路径；
- SHA-256；
- `verbatim`、`path-adapted`、`refactored` 或 `fixture-authored` 模式；
- 可追溯的旧路径。

`scripts/validate-fixtures.mjs` 动态发现所有 fixture 锁，校验文件集合、摘要、来源提交、分类和迁移模式。

## 验证结果

```bash
npm run test:fixtures
```

```text
tests 48
pass 48
fail 0
```

```bash
npm run validate:fixtures
```

```text
Fixture validation passed: 6 locked test-only asset(s) in fixtures/journey-minimal
Fixture validation passed: 9 locked test-only asset(s) in fixtures/ordinary-life
```

生产包仍为 442 项 Node 核心测试和 188 项 Python 契约测试，本批没有把任何 fixture 导入生产入口。

本批新增 45 项测试；加上 2C 已迁入的 3 项初始化准备测试，fixture 层共 48 项。

## 本批未验证

- 隔离 DSH 安装、浏览器入口、刷新和重启回读；
- 真实卡绑定、真实 Worldbook 读取和真实模型调用；
- 正常用户发行、公开 Catalog、License 和发布策略。

48 项 fixture 测试通过只证明脱敏源码和确定性逻辑可运行，不证明真实卡旅程已在新仓库复现。
