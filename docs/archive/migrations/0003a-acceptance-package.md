# 0003A：独立验收包桥接

- 状态：已完成
- 执行日期：2026-12-11
- 目标产物：仓库外可安装的 test-only `dsht-program-card` 验收包
- 后续批次：3B 在隔离 DSH 克隆中安装和验收

## 目的

3A 把生产源码和 `journey-minimal` test-only Profile 组合成一个不在仓库内、不依赖 workspace 相对路径的安装包。验收包使用最终 package identity，验证插件能在独立目录中加载，同时不把任何 Profile 或测试卡内容合入生产源码。

## 生成命令

```bash
npm run build:acceptance -- \
  --output=/tmp/dsht-program-card-3a-acceptance \
  --force
```

输出位置必须显式位于仓库外。生成器拒绝仓库目录、仓库祖先、文件系统根目录、用户主目录和临时目录根本身；拒绝覆盖其他非空目录，除非调用方传入 `force`。

## 包内容

验收包固定包含：

- `packages/dsht-program-card/src/` 的生产源码副本；
- `journey-minimal-profile.mjs` 与 `journey-narrative-context.mjs`；
- 生成的服务端入口 `index.mjs`；
- 内联生产客户端和 Profile 视图的 `client.js`；
- `card-declaration.json`；
- 合成 V3 测试卡 `acceptance-card.json`；
- `package.json`、`acceptance.json` 和 `README.md`。

生成时执行两类路径封闭：

1. 服务端入口的 `packages/dsht-program-card/` 导入改写为包内 `./src/`；
2. Runtime Profile 的 `../../packages/dsht-program-card/` 导入改写为包内 `./src/`。

客户端由现有 browser bundler 生成，测试断言其中没有 workspace 相对导入。

## 身份与分类

验收包是 test-only 构件：

- package name：`dsht-program-card`；
- version：`0.0.0-test.1`；
- `private: true`；
- GameMode：`journey-fixture`；
- Provider key：`dsht-program-card:journey-fixture`。

Package identity 与 Provider owner 来自同一常量，避免测试 Profile 引入第二个产品命名空间。验收包不是生产发行版，不进入 npm 发布，也不代表已有获批 production Profile。

## 合成测试卡

`acceptance-card.json` 是显式合成的 `chara_card_v3` 卡，仅用于隔离验收。它包含：

- 一个主开场和一个备用开场；
- `Fixture Rules`、`Fixture Companion`、`Fixture Story State` 三个内嵌世界书条目；
- `data.extensions.dsht_program_card` 能力声明；
- 指向 `dsht-program-card:journey-fixture` 的 Profile、模块和 Adapter 声明。

该卡不包含真实卡正文、真实世界书正文、模型输出、用户数据或本地路径。

## 验证结果

已实际运行：

```bash
node --test fixtures/journey-minimal/tests/*.test.mjs
```

```text
tests 33
pass 33
fail 0
```

已在 `/tmp` 生成验收包并从仓库外成功导入 `index.mjs`。生成产物检查结果：

- 插件入口名称为 `dsht-program-card`；
- 注入项包含 `tavern`；
- 无 `../../packages`、旧 package identity、`stage5`、`fixture-owner` 或模板密钥残留；
- 验收包约 `744 KiB`；
- 合成卡包含 2 个开场、3 个世界书标题和正确 Provider；
- 合成卡通过生产 `createDSHTargetCardContextReader` 读取，声明为 schema v1 的 `program-driven-card`。

## 未验证

- 在克隆 DSH 根目录中安装验收包；
- 浏览器入口、卡片绑定、Profile 初始化和普通回合；
- 真实模型调用、刷新和重启回读；
- 清理或停用旧插件；
- 生产 Profile、发布包、License 和公开 Catalog。

3A 只证明验收包能够自包含生成和加载。它不证明插件已经在 DSH 中通过端到端验收。
