# DSHT Program Card 包

本目录是最终插件包 `dsht-program-card` 的生产代码路径。当前同时保留旧 v1 运行期和新的 4B–4E 声明式开局运行期；不包含获批生产 Profile 或测试夹具。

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
  ...
src/client/
  opening-workspace-client.mjs
  opening-workspace-controller.mjs
  opening-workspace-view.mjs
  opening-session-stage1-controller.mjs
  opening-session-stage1-view.mjs
  opening-setup-gate-view.mjs
src/contracts/
  opening-session-host-methods.mjs
  opening-workspace-host-methods.mjs
src/opening/
  card-reader.mjs
  completion.mjs
  consumer.mjs
  declaration.mjs
  field-engine.mjs
  gate.mjs
  host-handlers.mjs
  json-value.mjs
  materials.mjs
  module-catalog.mjs
  provider.mjs
  runtime.mjs
  session-service.mjs
src/storage/
  opening-session-repository.mjs
src/declarative-opening-plugin.mjs
index.mjs
client.js
```

## 边界

- 不依赖 `fixtures/`、`test-plugin/` 或真实 DSH；浏览器兼容逻辑由独立生成入口承载；
- 默认关闭时不注册 GameMode、RPC 或浏览器专用页面；
- 不包含任何 Profile 定义；
- 声明式运行期通过 `createDeclarativeOpeningPluginDefinition` 提供；技术预览候选构建以它作为默认运行期，包根开发入口仍保留旧 v1 运行期；
- 不因本包测试通过而声称产品可安装或已完成。

## 验证

```bash
npm run test:core
```

当前 Node 测试为 505 项；两个 test-only fixture 共 51 项测试，由根目录 `npm run test:fixtures` 执行。旧验收客户端由 `npm --prefix packages/dsht-program-card run build:client` 生成；声明式客户端可用 `npm --prefix packages/dsht-program-card run build:opening-client` 生成。
