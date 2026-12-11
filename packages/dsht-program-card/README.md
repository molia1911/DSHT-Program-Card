# DSHT Program Card 包

本目录是最终插件包 `dsht-program-card` 的生产代码路径。当前包含纯决策、解析、兼容和 Opening Session 会话核心，不包含 DSH 插件入口、浏览器包、Profile 或测试夹具。

当前模块：

```text
src/services/
  adapter-capability-registry.mjs
  initialization-decision.mjs
  initialization-receipt-validation.mjs
  opening-session-client-projection.mjs
  opening-session-initialization-preparation.mjs
  opening-session-lifecycle-service.mjs
  profile-compatibility-resolver.mjs
  profile-runtime-builder-registry.mjs
  resolved-opening-configuration-builder.mjs
  resolved-opening-configuration-resolver.mjs
src/storage/
  opening-session-repository.mjs
```

## 边界

- 不依赖 `fixtures/`、`test-plugin/`、浏览器或真实 DSH；
- 不注册 GameMode、RPC 或插件入口；
- 不包含任何 Profile 定义；
- 不因本包测试通过而声称产品可安装或已完成。

## 验证

```bash
npm run test:core
```

Adapter Registry 的 3 项宿主注册集成测试延后到 2D，与 GameMode Provider 一起迁移。
当前 Node 核心测试为 208 项；test-only fixture 集成测试为 3 项，由根目录 `npm run test:fixtures` 执行。
