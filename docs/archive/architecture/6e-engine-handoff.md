# 6E 目标引擎交接与 Receipt

- 状态：适配器协议、读回校验与失败关闭已实现；公开宿主 handoff 阻塞已由 DSH Tavern `a540d11` 解除，本文保留 6E 历史基线
- 日期：2026-12-12
- 前置：[`6D Page 5 审核与冻结`](./6d-opening-review-freeze.md)

> 历史阶段说明：本文记录的公开宿主 API 能力阻塞属于 6E 阶段；当前 9D/9F 的产品边界与受控 `gameModeHandoff` 结论以 [`9X 路线`](../../roadmap-9x.md) 和 [`0013`](../../decisions/0013-confirmed-9d-9f-scope.md) 为准。

## 1. 结论

当前 DSH Tavern 公开插件 API 没有提供跨插件枚举、调用或读回任意 GameMode 的接口。现有真实程序式卡也没有向产品二公开可注入起始包的初始化入口。

因此产品二不能直接把任意 `frozenOpening` 写入任意 `.dshcard`，也不能把“冻结成功”描述成“引擎已接收”。

## 2. 显式适配器协议

6E 定义受信任服务端适配器：

```text
adapterId
version
contractVersion = dsht-opening-engine-adapter@1
supports({ analysis, frozenOpening, signal }) → { supported, reason }
initialize({ gameId, analysis, frozenOpening, signal }) → {
  accepted,
  engine { providerKey, gameMode, version },
  unsupportedFields[]
}
readback({ gameId, analysis, frozenOpening, engine, signal }) → {
  snapshotDigest,
  stateDigest,
  slotIds[]
}
```

适配器必须由目标引擎或宿主显式注册，不从卡片标签推断，不由浏览器注册，不修改目标引擎源码。

## 3. 读回与 Receipt

服务端只承认：

1. 读回 `snapshotDigest` 与当前冻结快照完全一致；
2. `protagonist.displayName`、`scene.location`、`scene.situation` 三个必需字段被读回；
3. `stateDigest` 是合法 SHA-256；
4. 每个返回槽位都属于 6E 允许字段。

Receipt 由服务端生成并持久化，包含冻结 revision、snapshot Digest、目标引擎身份、适配器身份、已证明字段、未证明字段和读回状态摘要。浏览器不能提交 Receipt。

## 4. 当前无适配器行为

没有适配器时：

- 冻结快照保留；
- Page 6 显示 `unavailable`；
- 不显示“已接收”；
- 不生成假 Receipt；
- 不启动或伪造目标引擎状态。

## 5. 仍然需要外部能力

要完成真实闭环，至少需要以下之一：

- 宿主公开跨插件 GameMode 调用与读回 API；
- 目标 `.dshcard` 提供受支持的初始化/扩展入口；
- 目标引擎显式注册 6E 适配器。

在这些条件满足前，6E 只能标记为“协议与失败关闭完成”，不能标记为“真实引擎交接完成”。
