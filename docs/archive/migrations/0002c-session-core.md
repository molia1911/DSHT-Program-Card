# 0002C：Opening Session 持久化与生命周期

- 状态：已完成
- 执行日期：2026-12-11
- 来源仓库：`molia1911/DSHT-Program-Card-Issue`（私密）
- 来源提交：`38e03270559ef3bbd0111d37c4c8f81491044b27`

## 生产源码

3 个模块均逐字节迁移：

| 新路径 | 原始 SHA-256 |
|---|---|
| `src/storage/opening-session-repository.mjs` | `68f319d04c7ae6a84254dedaff5cbfb17e251b44ec80beb308442a0b6fa74b7b` |
| `src/services/opening-session-lifecycle-service.mjs` | `f1a3a5d0f0c3a857d3f2d5d574fcbe912b99a9d3ceb2732f624ceced3c978926` |
| `src/services/opening-session-initialization-preparation.mjs` | `1ad0a955bb25c67024f1adb25a7e7fb4afb9848a66c15b73b581b71dd58c915b` |

`packages/dsht-program-card/source-lock.json` 现锁定 11 个生产源码文件。

## 包内测试

| 测试 | 数量 | 模式 |
|---|---:|---|
| `opening-session-repository.test.mjs` | 32 | 逐字节迁移 |
| `opening-session-lifecycle-service.test.mjs` | 48 | 逐字节迁移 |

迁移后 Node 核心测试总数为 208 项。

## test-only fixture

初始化准备的 3 项测试依赖 `ordinary-life` 业务校验，因此不放入生产包：

| 新路径 | 模式 |
|---|---|
| `fixtures/ordinary-life/tests/opening-session-initialization-preparation.test.mjs` | 调整导入路径 |
| `fixtures/ordinary-life/profile/constants.mjs` | 逐字节迁移 |
| `fixtures/ordinary-life/profile/configuration-validator.mjs` | 逐字节迁移 |

fixture 代码摘要：

- `constants.mjs`：`ff3315cb2ea0a57a7973f5f6b7056014d17cbe5833514ad26dc04769b6349f26`
- `configuration-validator.mjs`：`9284f31065ba563dc382d17bdf592a17eafe2e91b5ca96c4a5ed3647134c947f`

测试只修改导入路径，保留原有断言、业务数据和 placeholder。生产包源码不引用 fixture。

## 验证结果

```bash
npm run test:core
```

```text
tests 208
pass 208
fail 0
```

```bash
npm run test:fixtures
```

```text
tests 3
pass 3
fail 0
```

```bash
npm run validate:package
npm run validate:fixtures
```

```text
Package boundary validation passed: 11 locked production source files
Fixture validation passed: 3 locked test-only asset(s) in fixtures/ordinary-life
```

## 本批未验证

- GameMode Provider、Adapters、Host RPC 和插件入口；
- `ordinary-life` 完整 Profile Pack、Playable Engine 和 Projector；
- `journey-minimal`、真实 DSH、浏览器、模型和重启回读。

208 项核心测试和 3 项 fixture 测试通过，不证明插件可安装或产品完成。
