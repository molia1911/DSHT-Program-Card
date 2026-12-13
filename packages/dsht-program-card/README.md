# DSHT Program Card 包

本目录是最终插件包 `dsht-program-card` 的生产代码路径。当前同时保留旧 v1 运行期和新的 4B–4E 声明式开局运行期；Page 3 已支持沙盘 Starting Package v2，场景路径继续使用 v1 兼容草稿；不包含获批生产 Profile 或测试夹具。

当前模块：

```text
src/services/
  adapter-capability-registry.mjs
  initialization-decision.mjs
  initialization-receipt-validation.mjs
  opening-ai-candidates.mjs
  opening-engine-handoff.mjs
  opening-extraction.mjs
  opening-package-review.mjs
  opening-presets.mjs
  opening-review.mjs
  opening-session-client-projection.mjs
  opening-session-initialization-preparation.mjs
  opening-session-lifecycle-service.mjs
  profile-compatibility-resolver.mjs
  profile-runtime-builder-registry.mjs
  resolved-opening-configuration-builder.mjs
  resolved-opening-configuration-resolver.mjs
  starting-package-draft.mjs
  target-capability-registry.mjs
  ...
src/client/
  opening-analysis-view.mjs
  opening-flow-view.mjs
  opening-scene-view.mjs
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

当前 Node 测试为 648 项；两个 test-only fixture 共 51 项测试，由根目录 `npm run test:fixtures` 执行。交付用 `client.js` 由 `npm --prefix packages/dsht-program-card run build:client` 从连续开局客户端源文件生成。`build:opening-client` 生成独立命名的声明式客户端文件；`build:legacy-client` 只用于保留旧 v1 回归，不作为候选包默认产物。6C 已通过本地 Gemma4-26B 真实候选验收，6D 已验证 AI provenance 和冻结；6E 的显式适配器和无适配器失败关闭已完成。7B–7E 已实现按局 Starting Package、目标能力、沙盘 Page 3、v2 冻结和字段级交接；7F 已实现解除关联提醒和宿主删除墓碑。8A–8F 已实现 Opening Preset v1、最多 256 个开场的本地索引、Stage 2 预检、Stage 3 选中开场绑定、Stage 4 开场白投影和 Repository v3。`rc.38` 已在隔离宿主用 54 开场真实卡验证正式叙事自动绑定、天赐/凤来楼/前两短句情境、明确关系过滤、Stage 4–6、刷新和 390px；最终玩家视觉与交互体验仍待确认。真实 Target Capability、适配器和真实目标引擎闭环仍未完成。
