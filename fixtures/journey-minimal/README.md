# Journey Minimal 测试夹具

`journey-minimal@1.2.0` 只是真实卡集成流程的脱敏测试资产，不是生产 Profile，也不会进入生产安装包。

本目录保留三类内容：

- `journey-minimal-profile.mjs`：可控的旅程状态、关系变化、场景推进和模型叙事接口；
- `journey-narrative-context.mjs`：从宿主读取目标卡与所选世界书条目的边界校验；
- `journey-minimal-profile-view.mjs`：只依赖传入 React 的实现无关视图。

测试中的卡名、开场、世界书标题、世界书内容、人物名和模型输出均为显式 fixture 文本，不来自真实卡片、模型会话或访问日志。`card-declaration.json` 只用于验证能力声明形状，不是可导入人物卡。

## 使用限制

- 仅运行无模型、无真实 DSH 的确定性逻辑与视图测试；
- 完整浏览器旅程必须在隔离 DSH 中手工执行，报告和截图写到仓库外；
- 手工证据不得包含卡正文、世界书正文、模型日志或访问 token；
- `npm run test:fixtures` 只验证本地 fixture，不证明真实卡集成完成。

## 验收包

验收包可以把生产源码、本目录 Profile、生成客户端和合成 V3 测试卡组合到仓库外：

```bash
npm run build:acceptance -- \
  --output=/tmp/flyleaf-workbench-3a-acceptance \
  --force
```

输出包名固定为 `flyleaf-workbench`，仅用于 test-only 验收的版本为 `0.0.0-test.1`，标记 `private: true`；验收包只声明并打包唯一基线 Profile `journey-minimal@1.2.0`。合成卡 `acceptance-card.json` 只包含显式 fixture 文本，不是真实人物卡。

## 来源

| 项目 | 记录 |
|---|---|
| 旧仓库 | `molia1911/DSHT-Program-Card-Issue` |
| 提交 | `38e03270559ef3bbd0111d37c4c8f81491044b27` |
| 旧路径 | `v3-program-card-plugin/test-plugin/` |
| 迁移模式 | 源码路径适配；身份、数据与测试文本脱敏 |
| 机器锁 | [`source-lock.json`](./source-lock.json) |
