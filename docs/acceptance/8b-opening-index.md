# 8B 本地开场索引验收

- 日期：2026-12-13
- 实现：[`8b-opening-preset-index.md`](../architecture/8b-opening-preset-index.md)
- 自动化：`packages/dsht-program-card/tests/opening-presets.test.mjs`

## 验收矩阵

| 编号 | 场景 | 预期 | 证据 |
|---|---|---|---|
| 8B-01 | 1 个主开场 + 54 个备选 | 55 个全部索引，不截断 | `opening-presets.test.mjs` |
| 8B-02 | 相同输入重复构建 | 目录和全部 Digest 完全一致 | 同上 |
| 8B-03 | 封面、问询、工坊、正式开场、中途场景 | 分类和影响等级稳定 | 同上 |
| 8B-04 | 开场携带 `<initvar>` JSON | 扁平状态种子、路径数、原文 Digest 正确 | 同上 |
| 8B-05 | `<initvar>` JSON 非法 | 保留开场，状态种子为 `review` | 同上 |
| 8B-06 | 开场命中禁用世界书条目 | C 级影响和 warning 依赖 | 同上 |
| 8B-07 | 旧 Page 4 开场引用 | `openingId`、来源序号、320 字预览稳定 | 同上 |
| 8B-08 | 伪造预设或目录内容 | 预设或目录 Digest 校验失败 | 同上 |
| 8B-09 | 超过 256 个开场 | 显式标记截断，不静默伪装完整 | 同上 |
| 8B-10 | 本地索引 | 不调用宿主模型，不写 Repository | 模块无 `runTask` 依赖 |

## 当前验证

- 8 项 `opening-presets` 专项测试通过。
- Node 核心测试由 618 项增至 626 项，全部通过。
- 7 项 Opening Preset Schema 契约测试通过。
- 2026-12-13 对 4 张本地真实卡做了只读内存验证，字段元数据解码到 `/tmp`，没有写入仓库：
  - `猎笼计划 0.9`：1 个开场，识别为 `interview`；
  - `岁岁年年`：7 个开场，1 个 `cover`、5 个 `narrative`、1 个 `unknown`，6 个携带 `initvar`；
  - `鹿知予`：3 个开场，全部为 `narrative` 且各自携带 `initvar`；
  - `脂粉丛中养玉郎`：54 个开场全部索引，未截断，49 个 `narrative`、4 个 `interview`、1 个 `midstory`。
- 上述真实卡验证只证明索引、分类和状态种子抽取可运行；尚未在 8G 隔离宿主做页面交互验收。
