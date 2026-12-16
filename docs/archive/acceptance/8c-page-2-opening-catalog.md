# 8C Page 2 开场预检验收

- 日期：2026-12-13
- 实现：[`8c-page-2-opening-catalog.md`](../architecture/8c-page-2-opening-catalog.md)
- 自动化：`opening-flow-view.test.mjs`、`opening-analysis-view.test.mjs`

## 验收矩阵

| 编号 | 场景 | 预期 | 证据 |
|---|---|---|---|
| 8C-01 | 有 3 个 Opening Preset | Stage 2 显示紧凑列表和默认详情 | `opening-flow-view.test.mjs` |
| 8C-02 | 搜索“多年” | 只剩匹配条目，显示 `1 / 3` | 同上 |
| 8C-03 | 点击“需复查” | 只保留需复查条目，显示 `2 / 3` | 同上 |
| 8C-04 | 点击另一行 | 只切换详情，不发起 Host RPC | 同上 |
| 8C-05 | 详情包含地点和状态种子 | 显示隐含绑定与 `STATE SEED` | 同上 |
| 8C-06 | Page 2 打开目录 | `analyzeOpening` 调用次数仍为 1 | 同上 |
| 8C-07 | 旧入口分析视图 | 相同搜索、筛选和详情交互可用 | `opening-analysis-view.test.mjs` |
| 8C-08 | 浏览器构建 | `client.js` 含 Stage 2 开场预检 | `opening-build-client.test.mjs` |
| 8C-09 | fenced HTML 首开场 | 归类为“封面 / 展示”，预览不含 CSS | `opening-presets.test.mjs` |
| 8C-10 | 开场标签/预览达到契约上限 | 不再触发证据或候选校验截断 | `opening-extraction.test.mjs` |
| 8C-11 | 长篇叙事首句含具体地点 | Page 2 绑定优先具体地点，不被后续“大厅”覆盖 | `opening-presets.test.mjs` |

## 当前验证

- Node 核心测试增至 650 项，全部通过。
- 生产包边界为 70 个源文件、3 个入口文件。
- 7 项 Python Opening Preset 契约测试继续通过。
- `rc.41` 已安装到隔离 DSH `3382`，重启后 `.tavern-status.json` 为 `ok: true`。
- 54 开场真实卡完整加载：`48` 可新开、`6` 需复查、`5` 建档 / 工坊、`1` 中途场景。
- 搜索“白露珠”得到 `7 / 54`；叠加“需复查”后得到 `1 / 54`。
- HTML 首开场显示“封面 / 展示”和安全摘要，不再显示 CSS。
- 默认正式叙事开场的 Page 2 详情显示“凤来楼 / 正午”，不再显示“地点未明确”。
- 第 6 个正式叙事开场沿用作者给出的动态地址；Stage 3 结合世界书将其归到凤来楼，Stage 5 会保留“开场地点与起始包不同”的非阻断提示。
- 390px 下 `innerWidth`、`scrollWidth` 和 `clientWidth` 均为 `390`，无页面级横向溢出。
- 最终视觉、浏览密度和操作手感仍需产品所有者亲自确认。
