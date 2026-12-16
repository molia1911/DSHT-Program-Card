# 7D Page 3 沙盘起始包验收

- 状态：自动化通过；7G 已将实现打入 `rc.28`，真实沙盘能力和适配器仍未注册
- 日期：2026-12-13
- 架构：[`7d-page-3-v2-ui.md`](../architecture/7d-page-3-v2-ui.md)
- 前置：[`7b-starting-package-repository.md`](./7b-starting-package-repository.md)、[`7c-target-capability.md`](./7c-target-capability.md)

## 1. 范围

本验收证明：

- 沙盘 Stage 3 读取 v2 起始包和能力描述；
- 目标由服务端自动绑定，前端没有适配器选择；
- 共同核心按四个分节编辑；
- 模块按目标卡变量 Schema 动态显示；
- 模块字段类型可转换为服务端期望的 JSON 值；
- 保存只提交 core、modules 和 revision，不提交 target；
- 目标不唯一或只有核心时失败关闭；
- 场景 Stage 3 的 v1 流程仍通过既有回归测试。

不证明：

- 沙盘 Stage 4、Page 5 冻结或 Page 6 Receipt 在 7D 当时尚未完成；
- 真实 `.dshcard` 已注册能力；
- 隔离 DSH 中已完成沙盘视觉、交互或重启验收；
- 生产 Profile 或正式发行版已存在。

## 2. 门禁矩阵

| ID | 场景 | 期望 | 证据 |
|---|---|---|---|
| 7D-01 | 沙盘决定进入 Stage 3 | 显示 v2 起始包工作台 | `opening-flow-view.test.mjs` |
| 7D-02 | 唯一目标能力 | 只读显示自动绑定，不显示适配器选择 | 前端测试 |
| 7D-03 | 共同核心 | `PROTAGONIST / SCENE / CAST / RELATIONSHIPS` 四节可折叠 | 前端测试 |
| 7D-04 | 动态模块 | 只显示能力描述声明的模块 | 前端测试 |
| 7D-05 | 模块字段 | 字符串、数字、数组等按声明转换 | 前端测试 |
| 7D-06 | 保存 | 只提交 core/modules，不提交 target | 前端测试 |
| 7D-07 | 刷新恢复 | 同一 `gameId` 读取已保存 revision | 前端测试和既有 Repository 测试 |
| 7D-08 | 目标不唯一 | 显示失败关闭，无适配器选择，保存禁用 | 前端测试 |
| 7D-09 | 只有核心 | 显示模块不适配，不生成空模块表单 | 前端测试 |
| 7D-10 | 页面副作用 | 打开、折叠和保存不调用 AI | 前端测试 |
| 7D-11 | 场景兼容 | v1 场景草稿、Stage 4 和既有保护测试继续通过 | 既有 `opening-flow-view.test.mjs` |
| 7D-12 | 生产边界 | 修改后的客户端和来源锁通过构建与边界校验 | `npm run check` |

## 3. 自动化结果

本次实现实际运行：

| 检查 | 结果 |
|---|---|
| 前端专项测试 | 20 项通过 |
| Node 包内测试 | 605 项通过 |
| fixture 测试 | 51 项通过 |
| Python 契约测试 | 222 项通过 |
| 生产包边界 | 66 个源文件、3 个入口文件通过 |
| 生产 Schema | 12 个通过 |

## 4. 尚未执行的隔离验收

7D 没有生成新的技术预览候选包，也没有在隔离 DSH 安装。原因是：

- 生产插件默认没有注册真实 Target Capability 描述；
- 7D 当时沙盘 Stage 4 和 Page 5/6 尚未接通，无法完成端到端沙盘开局；
- 当前自动化使用合成能力描述验证页面行为，不能替代真实宿主视觉和交互验收。

7E 后续已完成 v2 开场白、冻结和交接协议；7G 已将 7D 打入 `rc.28`。由于没有真实 `.dshcard` Target Capability，真实沙盘交互仍未完成。
