# 0002D：宿主适配与生产外壳

- 状态：已完成
- 执行日期：2026-12-11
- 来源仓库：`molia1911/DSHT-Program-Card-Issue`（私密）
- 来源提交：`38e03270559ef3bbd0111d37c4c8f81491044b27`

## 生产源码

2D 后生产包共有 36 个锁定源码文件。新增模块覆盖：

- GameMode create、advance router、container registration、project 和 Provider；
- 初始化 Advance／Reconciliation Adapter；
- Host RPC、目标卡上下文、材料目录、Profile Catalog Loader；
- Opening Setup Gate、卡关联、Runtime Pack 和 Narrative Director；
- 服务端入口、生产定义和浏览器 Stage 1／管理客户端。

`packages/dsht-program-card/source-lock.json` 是当前目标文件集合和摘要是唯一机器锁。多数文件逐字节迁移；以下文件进行了明确适配：

| 文件 | 修改 |
|---|---|
| `src/package-identity.mjs` | 新增最终身份常量 |
| `src/plugin-runtime.mjs` | 使用 `dsht-program-card`，移除无语义旧常量 |
| `src/production-plugin.mjs` | 使用最终身份 |
| `src/server-plugin.mjs` | 使用最终身份 |
| `src/contracts/opening-session-host-methods.mjs` | Host 方法前缀改为最终身份 |
| `src/services/opening-setup-gate.mjs` | 诊断日志前缀改为最终身份 |
| `src/services/opening-session-host-handlers.mjs` | 清除 3 处无意义行尾空格 |
| `src/client/opening-session-stage1-view.mjs` | 移除 `journey-minimal` 生产特判 |
| `build-client.mjs` | 移除 test Profile 硬依赖，Profile 渲染器改由调用方显式注入 |
| `client.js` | 由 `build-client.mjs` 重新生成 |
| `index.mjs` | 无测试 Pack 的生产入口 |

`packages/dsht-program-card/package.json` 使用最终身份 `dsht-program-card`，提供 `index.mjs`、`client.js` 和 `src/` allowlist，并保持 `private: true`。

## 测试

迁入并适配后，Node 核心测试为 442 项：

- Adapter Registry 补回 3 项宿主注册集成测试；
- GameMode 与初始化 Adapter、Host RPC、Runtime Pack、服务端装配和客户端测试全部通过；
- `build-client` 测试改为验证调用方注入的通用 Profile 渲染器，不再读取 `ordinary-life` 视图；
- `ordinary-life` Profile Pack 导入断言从生产包测试中移除，留待 2E。

旧仓库仍有 45 项 test-only 测试，留给后续批次：

- `ordinary-life-profile.test.mjs`：9；
- `ordinary-life-profile-view.test.mjs`：4；
- `journey-narrative-context.test.mjs`：12；
- `test-plugin.test.mjs`：18；
- `server-plugin-game-mode-journal.test.mjs`：2。

## 身份替换

生产包源码、测试、入口和生成客户端中不再使用旧身份 `dsht-program-card-v3`。迁移和决策文档仍保留该字符串作为历史追溯，不算生产依赖。

## 验证结果

```bash
npm run test:core
```

```text
tests 442
pass 442
fail 0
```

```bash
npm run validate:package
```

```text
Package boundary validation passed: 36 locked production source files and 3 entry files
```

```bash
npm --prefix packages/dsht-program-card run build:client
```

生成的管理型客户端不包含 Stage 1、Host RPC 或 Profile 渲染器，并明确在开启功能时报告没有获批 production Profile。

## 本批未验证

- `ordinary-life` 完整 Profile Pack、Playable Engine、Projector 和浏览器视图；
- `journey-minimal` 和旧 test-plugin；
- 隔离 DSH 安装、真实卡、模型、浏览器、刷新和重启回读；
- 正常用户发行和生产安装。

442 项测试通过只证明当前仓库内的契约与装配，不证明插件已可安装或产品完成。
