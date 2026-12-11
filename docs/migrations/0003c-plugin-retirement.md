# 0003C：隔离宿主旧插件退役

- 状态：已完成
- 执行日期：2026-12-11
- 宿主：DSH Tavern 3.5.0 / DSH 0.2.2-rc.5
- 环境：3B 隔离克隆，端口 `3282`
- 产物：旧插件与探针的隔离归档、单插件活动目录和重入验收记录

## 目的

3C 按 `docs/decisions/0002-plugin-consolidation.md` 执行旧插件退役：在 3B 隔离克隆中保留旧插件完整备份，再移出活动插件目录，最终只保留一个 DSHT 产品插件 `dsht-program-card`。

本批次只处理隔离克隆。原测试根、其端口 `3182` 和对应进程未改动；真实卡片、世界书、会话、存档和 plugin data 也未删除。

## 执行原则

- 先打包并记录摘要，再从活动目录移除旧插件，不做无备份销毁。
- 只退役旧 DSHT 产品骨架、Stage5 测试插件和宿主探针。
- 不修改 Tavern 内置插件或社区插件。
- 不修改 `dsht-program-card` 包内容、真实游戏数据或历史会话。
- 不把归档二进制、真实卡片、世界书或模型日志提交到本仓库。

## 归档位置

归档位于隔离克隆的：

```text
archive/3c-plugin-retirement-20261211/
```

其中包含：

- `originals/`：13 个旧插件或历史插件目录；
- `plugin-backups/`：原有 `plugin-backups`，共 2 个目录、96 个文件；
- `config-snapshots/`：`@tavern.json`、`cordis.patch.yml` 和 `tavern-extension-settings.json` 三份退役前快照；
- `manifest.json`：插件身份、状态、文件数、字节数、树摘要和配置摘要；
- `active-plugins-after.json`：退役后的活动目录清单；
- `plugin-retirement.tar.gz`：可恢复归档包；
- `archive-integrity.txt`：归档包 SHA-256。

13 个目录为：

```text
.previous-stage5-opening-entry-20261211-060336
.previous-stage5-opening-entry-20261211-063500
.previous-stage5-test-0.2.0
.previous-stage5-test-0.2.3-20261211-001423
.previous-stage5-test-0.2.4-20261211-005147
.previous-stage5-test-0.2.5-opening-choice-20261211-020316
.previous-stage5-test-layout-fix-20261211-005533
.removed-dsht-program-card-v3-unconfigured
dsht-host-probe-prev
dsht-native-session-probe
dsht-program-card-v3
dsht-program-card-v3-stage5-test
dsht-stage5-adapter-probe
```

归档统计：

```text
archived plugin directories: 13
archived plugin files: 754
archived plugin bytes: 8296059
plugin-backup files: 96
plugin-backup bytes: 1293319
config snapshots: 3
```

归档包大小为 `2022101` 字节，包含 977 个 tar 条目，SHA-256：

```text
ea20fc19adad5d15acbc8ed56ef33fea0b8f9966c7ad0180dc98c53cee9d15aa
```

## 保留插件

活动插件目录中唯一的 DSHT 插件为：

```text
name: dsht-program-card
version: 0.0.0-test.1
files: 48
bytes: 641290
symlinks: 0
treeSha256: a739224d30346d669427e65327b62a6d674c5025132ba7a53c6c7008938fa45c
status: ok
```

该包仍是 test-only 验收构件，不是生产发行版。

## 退役后验证

1. 活动插件目录中只剩一个 `dsht-*` 目录：`dsht-program-card`。
2. Tavern 设置页只显示一个 DSHT 产品插件；其他内置和社区插件保持存在。
3. `cordis.patch.yml` 自动生成区只剩一个 DSHT 条目。
4. 重启隔离 DSH 后，最终启动日志没有旧插件导入失败、缺失模块、重复加载或 “entries did not activate” 警告。
5. 从通用开局入口显式重入 3B 验收局，恢复同一局：第 1 天、原卡开场、既有“推进当前场景”历史、玩家称呼/身份/关系和“剧情推进”状态均保留。
6. 重入后再次执行真实模型普通推进，成功生成新回合，证明归档未破坏模型与程序状态链路。
7. 原测试根继续监听 `127.0.0.1:3182`，隔离宿主监听 `127.0.0.1:3282`；原环境未参与本次退役操作。

最终验证结果：

```text
active DSHT product plugins: 1
stale activation entries: 0
clean restart: passed
explicit same-session re-entry: passed
real model advance after retirement: passed
original environment at 3182: unchanged
```

## 未删除的数据

- 原有卡片和世界书仍保留。
- 原有会话、存档和 `plugin-data` 仍保留。
- 历史会话或卡片配置中可能仍出现旧 Provider、GameMode 或插件身份；这些是历史数据，不是活动插件注册。
- 本次没有迁移、重写或清理上述历史数据。

## 未验证或未执行

- 没有获批 production Profile、公开 Catalog 或生产发行版。
- 没有执行旧历史数据的批量迁移或清理。
- 没有验证多卡并发、长会话性能、移动端和跨设备。
- 本记录不把 test-only 验收描述为生产完成。
