# 0003B：隔离真实宿主验收

- 状态：已完成
- 执行日期：2026-12-11
- 宿主：DSH Tavern 3.5.0 / DSH 0.2.2-rc.5
- 环境：原测试根的独立克隆，端口 `3282`
- 产物：test-only `dsht-program-card@0.0.0-test.1`

## 目的

3B 在隔离 DSH 克隆中安装 3A 生成的单插件包，验证真实宿主加载、合成卡绑定、开局初始化、模型回合、刷新重入和 DSH 重启重入。原测试根和端口 `3182` 未改动。

## 隔离要求

- 克隆目录与 profile 依赖全部指向克隆自身，不通过符号链接逃逸到原环境。
- 只使用合成 V3 测试卡 `acceptance-card.json`。
- 模型只使用本地可用的 Magpie 路由，不记录端点凭据。
- 本记录不包含访问 token、卡片正文、世界书正文、模型原始日志或用户数据。

## 验收包修正

首轮隔离安装暴露两个包级问题，均在验收包生成链路中修复：

1. 浏览器端曾装备 `openingSetupEnabled: false`，而宿主端默认开启，导致入口未注册。生成器现固定为 `true`，并加入生成物回归断言。
2. 包内曾声明两个 Profile，却只打包 `journey-minimal` 浏览器视图，选择另一个测试 Profile 会产生未定义渲染函数。验收包现只声明、打包和暴露唯一基线 `journey-minimal@1.2.0`；服务端 Catalog、Manifest、卡片声明和 `acceptance.json` 保持一致。

修正后的包为 `161999` 字节，SHA-256：

```text
531a684c9768426ecb980dc4fdd1b3ab8862bdb19d425efbabf331c20c38c62a
```

## 已执行验收

1. 使用 Tavern 自身 ZIP 上传安装并重启 DSH。
2. 新会话实际选择本地 Magpie `Hy4 flash · routing group`。
3. 合成卡仅显示一个可选 Profile：`journey-minimal`。
4. 通用开局入口可达；选择标准范围、主开场，并填写玩家称呼、身份和关系。
5. 选择卡内 3 条合成世界书，确认本局资料摘要正确。
6. 进入 `playable`：显示原卡开场、第 1 天、行动区、剧情历史和右侧程序状态。
7. 执行“推进当前场景”：真实模型完成一轮叙事，程序记录显示对应场景动作；状态切换到“剧情推进”。
8. 刷新页面：宿主回到普通对话页并保留“通用开局入口”；重入后恢复同一局，未重复初始化。第 1 天、两段历史、玩家字段和关系设定均保留。
9. 终止并重启 DSH 进程：再次从入口重入，仍恢复同一局和相同历史。
10. 插件目录中只有一个 `dsht-program-card` 产品安装；未发现同 package 的重复加载。

刷新或进程重启不会自动展开专用游戏页，而是保留显式“通用开局入口”。这是当前宿主集成行为，用于避免普通人物卡被自动切到玩法视图；重入后读取同一持久化状态。

## 验证结果

```text
journey-minimal fixture tests: 33 passed
acceptance package: installed and loaded
playable initialization: passed
real model advance: passed
refresh + explicit re-entry: passed
DSH restart + explicit re-entry: passed
duplicate product plugin load: none observed
```

## 未验证或未执行

- 没有获批 production Profile、公开 Catalog 或生产发行版。
- 没有执行多卡并发、长会话性能、移动端和跨设备验收。
- 旧插件和探针尚未清理；按 `docs/decisions/0002-plugin-consolidation.md` 在后续清理批次处理。
- 本记录不把 test-only 验收描述为生产完成。
