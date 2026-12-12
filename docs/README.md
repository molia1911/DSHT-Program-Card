# 文档目录

本目录只保存当前有效的项目文档。

- `architecture/`：当前架构、边界和决策。
- `acceptance/`：各阶段的必测场景和验收矩阵。
- `contracts/`：跨组件协议、数据模型和兼容规则。
- `codex-rules/`：Codex 规则的来源、版本和部署说明。
- `decisions/`：已经确认、需要长期追溯的仓库和架构决策。
- `migrations/`：已执行迁移的来源、路径映射和验证记录。
- `roadmap.md`：通用开局设定第一阶段的 4A–4E 路线、门禁和完成状态。

4A 已批准。4B 已实现声明式共享入口、Card Declaration v2 语义校验、通用字段 UI、Opening Session 和 Draft 保存/恢复。4C 已接入世界书来源与条目选择、审核页和服务端来源证据重建。4D 已实现冻结 Snapshot、最小 Consumer、`opening_ready` Receipt、幂等和重入。4E 已完成隔离宿主安装、交互、卸载/重装和发布判定，结论为 `technical-preview`。六个旧 v1 Schema、旧运行期和两个 test-only fixture 继续作为迁移基线与回归材料保留。

文档只保存当前有效事实。迁移批次记录负责追溯来源，不反向构成规范；旧仓库链接或文件存在也不自动代表其内容仍然有效。
