# 0003D：主隔离 DSH 旧插件退役

- 状态：已完成
- 执行日期：2026-12-11
- 宿主：DSH Tavern 3.5.0 / DSH 0.2.2-rc.5
- 环境：主隔离 DSH，端口 `3182`
- 产物：主环境完整冷备份、旧插件归档、干净启动和可回滚退役结果

## 目的

3C 已在端口 `3282` 的隔离克隆中验证旧插件可以移出活动目录而不影响 `dsht-program-card`。3D 在此基础上处理主隔离 DSH：先做完整冷备份和独立插件归档，再把旧 DSHT 插件与探针移出 `3182` 的活动插件目录。

本批次不提升任何 test-only Profile，也不产生生产发行版。

## 执行门禁

进入主环境清理前，以下条件均已满足：

- 3C 克隆已完成单插件安装、刷新重入、进程重启重入和真实模型推进。
- 3C 归档包可重新解包，清单与目录结构完整。
- `3182` 主环境已停止，随后执行冷备份。
- 完整备份中的 `cordis.patch.yml`、`@tavern.json` 和插件配置摘要与源环境一致。
- 13 个旧目录已形成独立归档，并保留可恢复 tar 包和 SHA-256。

## 冷备份

在移动任何插件目录之前，已停止 `3182`，并把整个主隔离 DSH 目录复制到仓库外的完整备份目录：

```text
Dsht-General-Initial-Settings-Page-full-3d-20261211/
```

备份包含运行目录、配置、插件目录、卡片、世界书、会话和游戏数据，大小约 `1.3 GiB`。备份前后关键配置摘要一致：

```text
cordis.patch.yml
990d9e5b524c87a37eb936ff22bd9a2b40d285d036c858d4c251c37a04ea239f

plugin-data/@tavern.json
025636f04babd6671fdcae8cc768c8db64adf14ce754432a7ea33ad0912459dc

tavern-extension-settings.json
5252eac1678786e87a427297fcd5882b32bb8efda91a80723541f9d20fb97917
```

## 插件归档

旧插件独立归档位于仓库外：

```text
3d-production-retirement-20261211/
```

归档内容：

- `originals/`：13 个旧 DSHT 插件或历史插件目录；
- `config-snapshots/`：退役前的 `cordis.patch.yml`、`@tavern.json` 和 `tavern-extension-settings.json`；
- `manifest.json`：身份、文件数、字节数、树摘要和退役后活动目录；
- `active-plugins-after.json`：退役后的活动目录清单；
- `plugin-retirement.tar.gz`：可恢复归档包；
- `archive-integrity.txt`：归档包 SHA-256。

归档统计：

```text
archived plugin directories: 13
archived plugin files: 754
archived plugin bytes: 8296074
config snapshots: 3
retired plugin-backups directory: absent
```

13 个目录与 3C 克隆中的退役对象一致：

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

归档包大小为 `1790224` 字节，包含 868 个 tar 条目，SHA-256：

```text
6c43e040712e699150579d78c8b380ce5b468bc817666ecc95f9268927fdf349
```

归档包已解包到临时目录复验：`manifest.json` 可读、13 个目录存在、3 份配置快照存在。完整冷备份仍保留，可同时用于整机目录回滚。

## 主环境清理

执行步骤：

1. 停止 `3182` 宿主进程。
2. 完成整个 DSH 目录的冷备份。
3. 把 13 个旧 DSHT 插件或历史目录移入独立归档。
4. 从 `cordis.patch.yml` 自动维护区移除三条旧激活项。
5. 使用原隔离根、Profile 和端口重启 `3182`。
6. 刷新浏览器页面并检查插件设置页。

清理后，主环境的活动目录只保留 13 个 Tavern 内置插件、卡片插件和社区插件，不再包含任何 `dsht-*` 目录。`cordis.patch.yml` 中也不再包含旧 DSHT 激活项。

## 验证结果

```text
full cold backup: passed
config pre/post backup hashes: matched
retirement archive restore: passed
old DSHT active directories after cleanup: 0
old DSHT activation entries after cleanup: 0
clean 3182 restart: passed
old plugin import errors: 0
settings page DSHT plugins: 0
Tavern built-in/community plugin directories retained: 13
browser refresh: passed
```

启动日志只有既有的 `roommate-gf-demo` 人物卡版本提示，没有旧 DSHT 插件导入失败、缺失模块或重复激活。设置页仍能显示内置与社区插件，说明清理没有误删其他插件。

## 回滚

需要回滚时，先停止 `3182`，然后选择以下任一方式：

1. 用完整冷备份替换主隔离 DSH 目录；
2. 把归档 `originals/` 中的 13 个目录移回活动插件目录，并恢复三份配置快照。

恢复后重启 `3182`，再核对插件设置页、启动日志和旧会话数据。独立归档 tar 包和完整冷备份均在仓库外，未提交到 Git。

## 未删除或未重写的数据

- 本次没有主动删除卡片、世界书、存档或 `plugin-data`。
- 历史会话、卡片或 `plugin-data` 中仍可能引用旧 Provider、GameMode 或插件身份；这些是历史数据，不是活动插件注册。
- Tavern 宿主运行时可能按自身逻辑清理属于已删除游戏的孤儿原生会话；本批次没有额外改写这些历史记录。

## 未验证或未执行

- 主隔离 DSH 当前没有 DSHT 产品插件；下一步仍是建立获批 production Profile 和生产安装包。
- 没有公开 Catalog、版本发布、License、升级策略或生产发行版。
- 没有执行旧历史 Provider 或 GameMode 引用的批量迁移。
- 本记录不把 test-only 验收或主环境清理描述为生产完成。
