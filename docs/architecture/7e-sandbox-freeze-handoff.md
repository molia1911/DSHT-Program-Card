# 7E 沙盘审核、冻结与交接

- 状态：沙盘 v2 审核、冻结和字段级读回已实现；真实引擎适配器仍未注册
- 日期：2026-12-13
- 前置：[`7d-page-3-v2-ui.md`](./7d-page-3-v2-ui.md)

## 1. 目标

7E 让沙盘路径从 Page 3 起始包继续走到 Page 4 开场白、Page 5 审核冻结和 Page 6 目标引擎交接。场景路径继续使用既有 `sceneDraft v1`、`frozenOpening v1` 和 `openingHandoff v1`，不原地改写旧数据。

```text
沙盘 Page 3
  → startingPackageDraft v2
  → openingDraft（共用开场白草稿）
  → startingPackageReview v2
  → frozenStartingPackage v2
  → startingPackageHandoffReceipt v2
```

## 2. 开场白绑定

沙盘 Page 4 仍使用现有 `openingDraft` 格式，但 `sceneDraftRef` 指向 v2 起始包的 `draftId/revision`。服务端从 v2 draft 派生共同的 `values` 视图供现有 Stage 4 页面使用，不复制第二套开场白页面。

沙盘起始包更新会使开场白草稿失效；只保存最终选中的一个开场。

## 3. 审核与冻结

`opening-package-review.mjs` 新增：

- `buildStartingPackageReview`
- `buildFrozenStartingPackage`
- `frozenStartingPackageStaleReason`
- `validateFrozenStartingPackage`

审核技术门禁包括：

- v2 起始包存在且结构有效；
- 当前 analysis、卡 revision 和来源摘要未变化；
- 共同核心必填项完整；
- 目标绑定和 capability digest 未变化；
- 模块版本、字段类型、范围和必需项通过 `validateTargetModules`；
- 最终开场白存在并绑定当前起始包 revision。

叙事提示沿用 v1 规则，不阻止冻结。冻结生成独立 `schemaVersion: 2` 快照，保存：

```text
target
core
modules
provenance
handoff.fields
handoff.requiredFields
opening
snapshotDigest
```

冻结快照的 `handoff.fields` 包括共同核心字段和所有已启用模块字段；`handoff.requiredFields` 包括共同核心必填字段和已启用模块中的必填字段。

## 4. Page 6 交接

`handoffFrozenStartingPackage` 使用现有显式适配器注册表，但对 v2 快照执行字段级校验：

1. 适配器 `supports` 当前 v2 快照；
2. `initialize` 接受目标、核心或模块值；
3. `readback` 返回快照 Digest、状态摘要和已应用字段路径；
4. 必需核心字段和必需模块字段必须被读回；
5. 未读回字段写入 `unsupportedFields`；
6. 只有满足门禁时才生成 `startingPackageHandoffReceipt v2`。

Receipt v2 保存目标、起始包 ref、适配器、引擎身份、`appliedFieldPaths`、未支持字段和读回摘要。无适配器、拒绝初始化、伪造快照 Digest 或缺少必需读回字段时继续失败关闭。

## 5. 兼容与边界

- v1 场景起始包、开场白、审核、冻结和 Receipt 保持可读、可写和幂等；
- Repository 同时接受 v1 `frozenOpening/openingHandoff` 和 v2 快照；
- 浏览器仍不能提交 target、冻结快照、Receipt 或读回证据；
- 产品二不写 MVU、不修改目标 `.dshcard` 源码、不内置引擎；
- 真实目标卡尚未注册适配器，不能宣称真实引擎闭环已完成。
