# 8B 本地开场预设索引

- 日期：2026-12-13
- 状态：已实现
- 决策：[`0009`](../../decisions/0009-opening-presets-and-state-seeds.md)
- 契约：[`opening-preset-v1.md`](../../contracts/opening-preset-v1.md)
- Schema：[`dsht-opening-preset-v1.schema.json`](../../../schemas/flyleaf-opening-preset-v1.schema.json)

## 1. 范围

8B 在 `opening-analysis.mjs` 的现有流程中增加 `openingCatalog`，由纯函数模块 `opening-presets.mjs` 生成。

它不调用模型、不访问网络、不写入 Repository，也不改变页面当前可见布局。

## 2. 数据流

```text
当前 gameId
  → 宿主卡片 cardId / revision / raw card
  → first_mes / alternate_greetings / group_only_greetings / dshcard 扩展预设
  → 单篇规范化、限长和完整正文 Digest
  → 分类：cover / interview / workshop / narrative / midstory / unknown
  → 受限开场正文上的绑定、状态种子和世界书命中检查
  → Opening Preset[]
  → Opening Catalog
```

目录与旧 `analysis.openings[]` 同时返回：

- `analysis.openings[]` 继续作为 Page 4 已有的开场正文引用；
- `analysis.openingCatalog` 提供分类、影响、状态种子和依赖；
- 两者使用同一卡 revision 和同一组开场 Digest。

## 3. 上限

| 项目 | 上限 |
|---|---|
| 开场总数 | 256 |
| 单篇索引正文 | 12,000 字符 |
| 全部索引正文 | 2 MiB |
| 开场预览 | 320 字符 |
| 标题 | 160 字符 |
| 状态种子路径 | 128 |
| 状态字符串 | 1,000 字符 |
| 状态标量数组 | 32 项 |
| 状态嵌套深度 | 8 |
| 世界书引用 | 12 |
| 依赖检查 | 16 |

超过总索引上限时显式标记 `truncated`；单个超长开场仍对完整原文计算 Digest。

## 4. 分类

分类按以下顺序执行，先匹配者生效：

1. 空文本；
2. 版本、社区、链接或 HTML 展示页；
3. 初始化或开局工坊；
4. 玩家建档或问询；
5. 强续篇或时间跳跃；
6. 正式叙事；
7. 无法判断。

分类置信度为固定规则值，不能由模型改变。分类不确定时使用 `unknown`，并要求玩家复查。

## 5. 影响等级

主开场作为基线，其他开场依次比较：

- 强续篇或时间跳跃：D；
- 命中禁用世界书条目：C；
- 隐含绑定或状态种子 Digest 变化：B；
- 仅正文变化：A。

影响等级不用于静默隐藏开场。封面、问询和 D 级场景仍会出现在目录中，只改变新局资格和复查提示。

## 6. 状态种子

当前识别：

- `<initvar>...</initvar>`；
- `<stat_data>...</stat_data>`；
- `<opening_state>...</opening_state>`；
- 结构化正文中的“初始状态/当前变量/资源”等纯文本线索。

JSON 对象和数组会扁平化为路径值：

```text
世界.时间 = "2027-09-01"
主角.标签 = ["学生", "独立"]
关系.祝南枝.好感 = 72
```

解析失败时：

- 保留原文 Digest；
- `status: review`；
- 记录 `OPENING_STATE_SEED_JSON_INVALID`；
- 不丢弃该开场。

## 7. 世界书依赖

只检查本次分析实际读取的受限条目。匹配依据：

- 条目标题；
- 条目的非通用关键词；
- 开场规范化正文。

若命中禁用条目，目录会生成 C 级影响和警告。8B 不启用、禁用或改写世界书条目。

## 8. 确定性

`presetId`、`contentDigest`、`stateSeed.rawDigest`、`preset.digest` 和 `catalog.digest` 均使用稳定输入：

- 不含时间戳；
- 不依赖对象键顺序；
- 空值统一为 `null` 或 `{}`；
- 同一卡 revision、来源和规则版本重复执行得到完全相同的目录。

## 9. 与后续阶段

- 8C 只消费 `openingCatalog`，不重新解析正文；
- 8D 把选中的 `presetId` 和 Digest 写入本局草稿；
- 8E 使用预设摘要检查开场白冲突；
- 8F 持久化稳定的引用和状态种子，不保存完整正文；
- 8G 再用真实卡做只读验收。

## 10. 当前限制

- 分类是规则启发式，不能证明作者意图；
- 没有结构化状态块时只能给出“文本内含状态线索”；
- 世界书互斥组没有统一元数据，当前只能报告禁用条目和命中依赖；
- Page 2 尚未展示目录；
- Page 3 尚未处理切换差异；
- 状态种子尚未经过目标引擎 Schema 或读回证明。
