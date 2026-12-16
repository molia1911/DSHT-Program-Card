# 8D–8F 选中开场、叙事投影与 Repository v3

- 日期：2026-12-13
- 状态：已实现
- 依据：[`0009`](../../decisions/0009-opening-presets-and-state-seeds.md)
- 契约：[`opening-preset-v1.md`](../../contracts/opening-preset-v1.md)

## 1. 目标

8D–8F 把 Page 2 的作者开场选择变成单局事实源，而不是只改变详情预览：

```text
Page 2 选中 presetId + contentDigest
  → analyzeOpening 校验当前卡 revision 与开场 Digest
  → openingExtraction 只读取该开场的受限完整正文
  → Page 3 保存 openingPresetRef
  → Page 4 默认使用同一开场
  → Page 5/6 的 sourceDigest 和冻结快照绑定该选择
```

## 2. 服务端契约

`analyzeOpening` 增加两个可选参数：

- `selectedOpeningId`
- `selectedOpeningDigest`

服务端从当前 `openingCatalog` 查找 `presetId`，并核对 `contentDigest`。开场不存在或 Digest 变化时失败关闭。

返回的 `analysis.selectedOpening` 包含：

- `presetId`
- `openingId`
- 分类、影响等级和新局资格
- `contentDigest` 与 `presetDigest`
- 有界 `initialBindings`
- 状态种子摘要
- `usableForFacts`

`analysisId` 包含选中开场 ID 和 Digest。只改未选中的其他开场不会改变当前局绑定。

## 3. 事实抽取

事实优先级：

1. 选中开场的完整受限正文；
2. 开场正文命中的世界书人物、地点和依赖；
3. 玩家角色条目中的明确姓名；
4. 卡内 `scenario` 仅在没有出场正文事实时作为次级来源；
5. 玩家确认。

只有 `narrative` 和 `midstory` 可以作为舞台事实来源。`cover`、`interview`、`workshop`、`empty` 和无法分类的开场：

- 不生成地点、时间、情境、在场人物或关系；
- 不保存 `<initvar>` 或 HTML 展示中的伪状态；
- 页面明确提示需要重新选择或手动填写。

HTML 安全占位文案不再进入 `scene.situation`。

## 4. 人物与地点识别

- 玩家称呼从 `User`、玩家或主角条目中的“姓名/名字/称呼”提取；
- 在场人物只取选中正文中实际出现的世界书人物别名；
- 主角不会同时进入 NPC 在场人物；
- 地点优先取正文命中的世界书地点条目，其次取明确地点短语；
- HTML、脚本、样式和 `{{ADDRESS_*}}` 占位符不会作为地点。

## 5. Page 2 与 Page 3

Page 2：

- 默认选择首个可新开叙事开场，而不是首个 HTML 封面；
- 行选择成为本局开场候选；
- 搜索包含状态种子类型、路径和值；
- 非叙事条目不生成绑定事实；
- 只改本地 UI 时不写 Repository。

Page 3：

- 请求携带同一 `selectedOpeningId` 和 Digest；
- 顶部显示当前绑定的开场、分类、影响和状态种子；
- 切换开场会得到新的 `analysisId`；
- 已有草稿不会被静默覆盖，而是显示 opening stale；
- 缺失字段显示“未检测到”或“需你填写”，不再统一叫“资料不足”。

## 6. Repository v3

Scene Draft v2 和 Starting Package Draft v3 增加 `openingPresetRef`：

```text
presetId
contentDigest
presetDigest
label
kind
impactLevel
newGameEligibility
stateSeed:
  kind
  status
  valueCount
  rawDigest
```

不保存完整开场正文，不建立第二套开场历史库。

v1 Scene Draft 和 v2 Starting Package Draft 继续可读；新保存使用当前版本。

## 7. Page 4–6

- Page 4 无草稿时默认选中当前绑定开场，而不是 `openings[0]`；
- Page 5 增加地点、时间和最终正文来源的非阻断叙事提示；
- 冻结快照的 `sourceDigest` 包含选中开场引用；
- Page 6 仍只承认显式适配器和读回证明，不因开场绑定更新而伪造 Receipt。

## 8. 身份宏投影

卡内开场使用宿主约定的身份宏：`{{user}}`、`{{char}}` 以及旧式 `<user>`、
`<char>`。开场分析在读取原始卡并校验 revision 后，构造只用于投影的卡副本：

- 游戏内分析通过宿主 `getPlayerName({ gameId })` 读取当前玩家称呼；
- 卡级分析使用默认玩家称呼；无可用名称时回退 `你`；
- `{{char}}` 解析为当前卡名；双花括号允许空白与大小写，单次替换不再递归；
- 单花括号 `{user}`、`{user}…{/user}` 自定义包裹标签和其他未知宏保持原样；
- 原始卡、卡片 revision、`sourceRef` 与来源锁定不被修改。

解析发生在 `openingsFromCard` 与 `buildOpeningCatalog` 之前，因此开场预览、
选中开场 Digest、Stage 4 默认草稿、冻结快照和后续 Runtime 使用同一份解析后
正文。已有冻结快照不原地改写；需要修正的旧局应重新冻结或新建 Session。

## 9. 明确边界

- 不复制完整卡片或世界书；
- 不把 54 个开场全文发送给模型；
- 不让 AI 决定开场分类或权威起始状态；
- 不自动切换世界书；
- 不把非叙事开场当成叙事起点；
- 不把 `openingPresetRef` 当成目标引擎已接收状态。
