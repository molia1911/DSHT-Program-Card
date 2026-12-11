# DSHT Program Card 包

本目录是最终插件包 `dsht-program-card` 的生产代码路径。当前包含完整服务端装配、GameMode、Host RPC、Runtime Pack、服务端入口和浏览器管理客户端；不包含获批 Profile 或测试夹具。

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
  opening-session-stage1-controller.mjs
  opening-session-stage1-view.mjs
  opening-setup-gate-view.mjs
src/contracts/
  opening-session-host-methods.mjs
src/storage/
  opening-session-repository.mjs
index.mjs
client.js
```

## 边界

- 不依赖 `fixtures/`、`test-plugin/` 或真实 DSH；浏览器兼容逻辑由独立生成入口承载；
- 默认关闭时不注册 GameMode、RPC 或浏览器专用页面；
- 不包含任何 Profile 定义；
- 不因本包测试通过而声称产品可安装或已完成。

## 验证

```bash
npm run test:core
```

当前 Node 核心测试为 442 项；两个 test-only fixture 共 48 项测试，由根目录 `npm run test:fixtures` 执行。`client.js` 由 `npm --prefix packages/dsht-program-card run build:client` 生成。
