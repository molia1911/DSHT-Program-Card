# 9B 最小 Studio 验收

- 状态：自动化与真实卡上游验收通过
- 更新日期：2026-12-14
- 候选：`dsht-program-card@0.1.0-rc.49`
- 判定：`technical-preview`

## 1. 自动化验收

完整 `npm run check` 通过：

- Node 核心：`670` 项；
- fixture：`51` 项；
- Python 契约：`262` 项；
- 生产 Schema：`21` 个；
- 生产边界：`74` 个源文件、`3` 个入口文件。

新增 Studio 专项测试：

- `program-studio.test.mjs`：9 项；
- `program-studio-host-handlers.test.mjs`：4 项；
- `opening-setup-gate-view.test.mjs` 新增 Studio 对话框测试：1 项。

覆盖：

- 卡片级分析不依赖 gameId；
- 模型生成和 Digest 确定性；
- 玩家修改后 revision 递增；
- Build 失败不能发布；
- Release 不可变；
- 模型变化后旧 Release 保留，Binding 进入 `needs_review`；
- 卡片 revision 变化后 Binding 投影为 `needs_review`；
- 仓库 revision CAS；
- 不复制完整卡正文；
- Host RPC 字段校验和错误关闭；
- 右侧面板打开卡片级 Studio。

## 2. 真实卡上游验收

验收命令：

```bash
node scripts/acceptance-9b-real-card.mjs \
  --card="/path/to/妓院窑姐儿v1.3.json"
```

结果：

| 项目 | 结果 |
|---|---|
| 卡片 | 妓院窑姐儿v1.3 |
| 卡片文件 | 1,063,138 bytes |
| 内嵌世界书条目 | 25 |
| 模型 revision | 1 |
| 玩家称呼 | 已识别 |
| 身份 | 未识别，保留为空 |
| 地点 | 已识别 |
| 时间 | 已识别 |
| 情境长度 | 68 字 |
| 在场人物 | 4 |
| 初始关系 | 3 |
| Build | `succeeded` |
| Build 警告 | 2（身份缺失、仅 scene-core） |
| Release | `0.1.0` |
| Binding | `active` |
| Release artifact | 2 |
| 插件数据 | 14,206 bytes |
| 是否复制完整卡 | 否 |

该卡在不修改原卡、不复制正文的情况下完成：

```text
Program Model
  → Build
  → Release 0.1.0
  → Binding active
```

## 3. 多卡抽检

对隔离宿主中的其他真实卡执行同一脚本：

| 卡片 | 初始模型 | Build | 结论 |
|---|---|---|---|
| 猎笼计划 0.9 | 无正式叙事开场事实 | `failed` | 纯问询/沙盘型卡，需要玩家填写场景；不静默转换 |
| 真实世界模拟器 | 无正式叙事开场事实 | `failed` | 模拟器/工坊型卡，需要玩家填写场景；不静默转换 |
| 未婚妻的旅行 | 地点、时间、情境可用 | `failed` | 缺少玩家称呼，需要玩家确认 |
| 为你而生 | 地点、时间、情境可用 | `failed` | 缺少玩家称呼，需要玩家确认 |
| 鹿知予 ver2.3 | 地点、时间、情境可用 | `failed` | 缺少玩家称呼，需要玩家确认 |
| 岁岁年年 | 地点、时间、情境、1 个在场人物 | `failed` | 缺少玩家称呼，需要玩家确认 |

这些失败是 Build 的预期失败关闭，不是 Studio 崩溃：

- 有叙事开场的卡可以先生成模型；
- 玩家在 Studio 中补齐称呼后可重新保存、Build 和发布；
- 没有正式叙事开场的卡不会被伪装成程序式卡；
- 不会自动把 `{{user}}` 或占位符猜成玩家姓名。

## 4. 隔离宿主

- 安装方式：宿主自身 `installFromZipFile`；
- 版本：`0.1.0-rc.49`；
- Package Digest：`sha256:9a6c739aa4872a92b6456d30bdfb908c1f48c1c79bf5e3d9e2527d6d19875a45`；
- ZIP SHA-256：`d32bea9ce125c00c1d2353dd5eb4ee31cc2da0c614ecd2812daed9ee735e54ac`；
- 重启后服务：`ready`；
- 端口：`3382`；
- 插件入口未出现新的导入错误。

`rc.48` 实机首次点击 Build 时暴露了返回结构不一致：服务端返回
`{ studio, build }`，客户端按 Studio 顶层读取 `revision`。`rc.49` 已修复为
稳定的扁平返回结构，并保留客户端兼容读取；真实页面已重新确认：

- 打开 Studio：`Studio revision 2`；
- Build：`succeeded`，Build Digest 以 `sha256:4aadf8ae8a95497d` 开头；
- 发布：`Studio revision 3`，Binding 为 `active · 0.1.0`；
- Release：`0.1.0 · sha256:a8a06c950a9b48ae · published`。

Studio 入口和对话框已由客户端渲染测试覆盖；真实页面视觉和操作体验由玩家在 `rc.49` 上确认。

## 5. 门禁结论

| 门禁 | 结果 |
|---|---|
| 不修改宿主原卡和世界书 | 通过 |
| 不复制完整卡或世界书正文 | 通过 |
| 未通过 Build 不能发布 Release | 通过 |
| 普通叙事卡不被伪装成完整程序式卡 | 通过 |
| 至少一张真实卡生成可被 Opening 引用的 Release | 通过 |
| Build 可丢弃、Release 不可原地修改 | 通过 |
| Release 记录源卡、模型、Runtime、模块和校验结果 | 通过 |
| 刷新和重启后 Studio 数据可读 | 通过 |
| 9C Runtime 可游玩 | 未开始，不在 9B 范围 |

9B 可以视为完成；9X 整体仍未完成，因为 9C Runtime 和 9D 真实卡首尾闭环尚未实现。
