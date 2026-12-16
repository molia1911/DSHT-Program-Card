# 0002B：纯决策、解析与兼容核心

- 状态：已完成
- 执行日期：2026-12-11
- 来源仓库：`molia1911/DSHT-Program-Card-Issue`（私密）
- 来源提交：`38e03270559ef3bbd0111d37c4c8f81491044b27`
- 旧源码目录：`v3-program-card-plugin/src/services/`
- 新包目录：`packages/dsht-program-card/`

## 生产源码

8 个源文件均逐字节迁移。包身份使用最终值 `dsht-program-card`，包保持 `private: true`，暂不提供导出、DSH 入口或浏览器包。

| 模块 | 原始 SHA-256 |
|---|---|
| `profile-compatibility-resolver.mjs` | `905520e4eb5182448a6a9faeda4ad0c98fb348ff80aa48d6d24e3dda097f9939` |
| `adapter-capability-registry.mjs` | `b67f1581af964d61c7d7c6232e75fe3baf6dc59c9e871f082931b3c0e97c616a` |
| `initialization-decision.mjs` | `71f9637d8e1819b551c7c85253c74bfe2aad19b51dfa01be674df684ba5cf70a` |
| `initialization-receipt-validation.mjs` | `39901dacb75e797823bddca65bf89bcb1b853c1c1a41ee16edf0c030a783aebe` |
| `resolved-opening-configuration-builder.mjs` | `d03a7762a75f79a6555e4148c5051cd7a898ab8b942862e6f1b67174d32179b6` |
| `resolved-opening-configuration-resolver.mjs` | `9cda82dd104683f9681e462d4f64c812a1098b22b958bdc7b8e8817d5c049e16` |
| `profile-runtime-builder-registry.mjs` | `d14c8adedae3dc6703d61134106b5001ed9cc3d8cccc5ac728f1ee689adef987` |
| `opening-session-client-projection.mjs` | `929fc4c4ec4efaa4ac0da9e0f94c9938596fc219f2a72926eba29b8273ed25fa` |

机器摘要记录在 `packages/dsht-program-card/source-lock.json`。

## 测试

8 个测试文件共迁入 128 项：

| 测试 | 数量 | 模式 |
|---|---:|---|
| `profile-compatibility-resolver.test.mjs` | 41 | 逐字节迁移 |
| `adapter-capability-registry.test.mjs` | 6 | 裁剪宿主集成项 |
| `initialization-decision.test.mjs` | 28 | 逐字节迁移 |
| `initialization-receipt-validation.test.mjs` | 14 | 逐字节迁移 |
| `resolved-opening-configuration-builder.test.mjs` | 6 | 逐字节迁移 |
| `resolved-opening-configuration-resolver.test.mjs` | 12 | 逐字节迁移 |
| `profile-runtime-builder-registry.test.mjs` | 11 | 逐字节迁移 |
| `opening-session-client-projection.test.mjs` | 10 | 逐字节迁移 |

`adapter-capability-registry.test.mjs` 原文件有 9 项，其中 3 项依赖 `game-mode-provider.mjs` 和 DSH 宿主注册。这 3 项不进入 2B，必须与 GameMode Provider 在 2D 一并迁入；本批保留其余 6 项纯 Registry 测试。

## 包边界

新增 `scripts/validate-package-boundaries.mjs`，检查：

- package name 必须为 `dsht-program-card`；
- package 在发行批准前必须保持 `private: true`；
- 生产源码文件集合和 SHA-256 必须与 `source-lock.json` 一致；
- 生产源码不得引用 `fixtures/`、`test-plugin`、`ordinary-life`、`journey-minimal` 或旧身份。

## 验证结果

```bash
npm run test:core
```

结果：

```text
tests 128
pass 128
fail 0
```

```bash
npm run validate:package
```

结果：

```text
Package boundary validation passed: 8 locked production source files
```

## 本批未验证

- GameMode Provider 和 3 项延后的宿主注册集成测试；
- Opening Session Repository 和 Lifecycle Service；
- 插件入口、浏览器包和 Host RPC；
- `ordinary-life`、`journey-minimal`、真实 DSH 和模型流程。

128 项通过只证明纯核心在 Node 24 中符合现有测试，不证明插件可安装或产品完成。
