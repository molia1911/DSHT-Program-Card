# 扉页 / Flyleaf 插件包

本目录是 `flyleaf-workbench@0.1.0` 的生产代码路径。当前为 `technical-preview` / `invited-internal-beta`，不是 production，也不包含获批生产 Profile 或测试夹具。

## 入口

- `index.mjs`：默认导出声明式开局插件定义，同时导出 `createFlyleafWorkbenchPluginDefinition` 与 Runtime Profile Pack 入口；
- `client.js`：由 `build-client.mjs` 从 `src/client/` 生成的浏览器客户端，不手工编辑；
- `src/services/`：解析、Studio、生命周期、Adapter、Runtime 与服务端逻辑；
- `src/opening/`：卡片读取、声明式 Profile、Opening Session、Consumer 与交接协议；
- `src/contracts/`：Host RPC 方法契约；
- `src/storage/`：单局与卡片级 Repository；
- `tests/`：Node 核心、前端、协议与候选包回归测试。

## 边界

- 不依赖 `fixtures/`、`test-plugin/` 或真实 DSH 实例；
- 默认关闭时不注册 GameMode、Host RPC 或浏览器专用页面；
- 不捆绑生产 Profile，不把 test-only fixture 打入候选包；
- `scene-core` 只作为最小参考 Consumer，不代表宿主或第三方引擎兼容；
- 外部卡片、世界书与开场白由宿主管理，插件只读使用，不复制为内容库；
- 没有显式 Adapter、能力不足或服务端读回失败时保持 `unavailable`，不伪造 Receipt。

## 构建与验证

```bash
# 重新生成浏览器客户端
npm --prefix packages/flyleaf-workbench run build:client

# 运行插件包核心与前端测试
npm run test:core

# 运行仓库完整校验
npm run check

# 在仓库外构建候选包；版本号必须显式指定
npm run build:candidate -- \
  --output=/tmp/flyleaf-workbench-candidate \
  --version=0.1.0
```

`client.js`、生产源文件与入口文件的摘要由 `source-lock.json` 锁定。修改 `src/` 或 `build-client.mjs` 后，需要重建客户端并同步锁文件。
