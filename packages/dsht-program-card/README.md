# DSHT Program Card 包

本目录是最终插件包 `dsht-program-card` 的生产代码路径。当前只包含 2B 迁移的纯决策、解析和兼容核心，不包含 DSH 插件入口、浏览器包、Profile 或测试夹具。

当前模块：

```text
src/services/
  adapter-capability-registry.mjs
  initialization-decision.mjs
  initialization-receipt-validation.mjs
  opening-session-client-projection.mjs
  profile-compatibility-resolver.mjs
  profile-runtime-builder-registry.mjs
  resolved-opening-configuration-builder.mjs
  resolved-opening-configuration-resolver.mjs
```

## 边界

- 不依赖 `fixtures/`、`test-plugin/`、浏览器或真实 DSH；
- 不注册 GameMode、RPC 或插件入口；
- 不包含任何 Profile 定义；
- 不因本包测试通过而声称产品可安装或已完成。

## 验证

```bash
npm --workspace dsht-program-card test
```

Adapter Registry 的 3 项宿主注册集成测试延后到 2D，与 GameMode Provider 一起迁移。
