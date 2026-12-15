# 开场身份宏投影修正验收

- 日期：2026-12-14
- 关联阶段：9D/9F 开场白与 Runtime 上游
- 候选：`dsht-program-card@0.1.0-rc.60`
- 判定：`technical-preview`

## 1. 问题与口径

标准卡内身份宏为 `{{user}}`、`{{char}}` 以及宿主的旧式 `<user>`、`<char>`。
单花括号 `{user}` 不是标准宏；当前真实卡里出现的 `{user}…{/user}` 属于个别
世界书条目的自定义包裹标签，不能全局替换。

修复前的实现直接读取原始卡 `first_mes` / `alternate_greetings`，并在开场目录、
Stage 4 草稿与冻结快照中原样保存。因此卡内 `{{user}}` 会在 Program Card 的
开场预览和后续正文中残留，属于上游投影缺陷，而不是产品希望展示的文本。

## 2. 修复范围

- `opening-analysis.mjs` 在读取原始卡并校验 revision 后，构造只用于投影的卡副本；
  原始卡对象、源文件与 revision 保持不变。
- 游戏内分析通过宿主公开 API `getPlayerName({ gameId })` 读取当前玩家称呼，
  取不到时回退 `getDefaultPlayerName()`，再回退 `你`；
- 卡级分析（Studio）使用 `getDefaultPlayerName()`，缺失时回退 `你`；
- 仅替换 `{{user}}`、`{{char}}`、`<user>`、`<char>`（双花括号允许空白与大小写），
  `{{char}}` 使用卡名；
- 单花括号 `{user}`、`{user}…{/user}` 包裹标签、`{{PERSON_*}}`、`{{ADDRESS_*}}`
  及其他未知宏保持原样；
- 解析后的开场正文参与开场目录、Stage 4 绑定、冻结快照与 Runtime 的现有链路；
- 已有冻结快照不原地改写，避免破坏 `snapshotDigest` 与既有读回证明；旧局需
  新建或重新冻结才会采用身份宏投影；
- 受影响开场的 `contentDigest` 与 `analysisId` 会随身份宏投影更新，既有未冻结
  草稿会按 stale 提示重新确认，不会静默覆盖或写入。

## 3. 自动化验证

```text
opening-analysis.test.mjs
  - opening identity macros resolve from the game player and card name
  - card-scoped opening analysis uses the default player name and fallback
  - opening analysis does not lookup player names without identity macros

opening-setup-gate.test.mjs
  - Stage 4 resolves opening identity macros before draft and freeze
```

`npm --prefix packages/dsht-program-card test`：722 项通过。

断言覆盖：

- `{{user}}`、`{{char}}`、`<user>`、`<char>`、大小写和空白变体均被解析；
- 原始卡文本仍保留宏，未被服务写入或修改；
- 无身份宏时不调用玩家名 API；
- 游戏级与卡级回退顺序正确；
- 开场目录 `openings` / `openingCatalog.presets` 不含身份宏；
- Stage 4 草稿与冻结快照保存解析后的正文；
- `{user}…{/user}` 包裹标签不被替换。

## 4. 隔离 3382 实机复验

- 宿主：DSH Tavern 3.6.0 / DSH 0.2.2-rc.5 / `a540d11`；
- 插件：`dsht-program-card@0.1.0-rc.60`，`.tavern-status.json.ok = true`；
- 只读打开 `为你而生` 既有场景设定页（Stage 02），不保存任何修改；
- 3 个开场候选的列表与详情文本均不含 `{{user}}`、`{{char}}`、`<user>`、`<char>`；
- 原本包含 `{{user}}` 的正式叙事候选在详情中显示为当前玩家称呼 `你`；
- 修改前后 16 个卡片文件与 51 个 `plugin-data` 文件哈希一致；
- 浏览器插件错误为 0。

说明：该 Stage 02 页面的“世界书证据”区仍可能展示世界书条目标题中的原始
`{{user}}` 字样；本轮只投影开场正文与开场列表，不对世界书原文/摘要做全局替换。

## 5. 候选包

- 目录：`/home/molia/AGENT/Test_Profile/DSHT-Program-Card-9D-Artifacts-20261214-rc60`
- ZIP：`dsht-program-card-0.1.0-rc.60.zip`
- Package Digest：`sha256:da610db661650ca740e76ea5b3dd78390656449adfce43b66682bf9b629de2e4`
- ZIP SHA-256：`4f6462fa3a36e609d22888c2cdd821bef393b5850281f9ec3d936830eba98ef0`
- 分类：`technical-preview`、`publishable = false`

## 6. 仓库检查

- `npm run check`：通过（Node 722、fixture 51、Python 263、Schema 22、生产边界 78/3）；
- `git diff --check`：通过。

## 7. 边界

- 9G 在本轮仍暂缓（后续内部公测底座与候选状态见 [`9g-internal-beta-readiness.md`](./9g-internal-beta-readiness.md)）；
- 不解析任意自定义卡片脚本、表达式宏、`{{PERSON_*}}`、`{{ADDRESS_*}}` 或
  `{user}…{/user}` 包裹标签；
- 不修改已有冻结快照、Receipt 或目标引擎状态；
- 不把该修正表述为第三方引擎兼容或 production 完成。
