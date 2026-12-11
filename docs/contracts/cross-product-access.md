# 产品一、产品二与目标卡接入边界

> 状态：当前规范
> 来源：旧仓库 `38e03270559ef3bbd0111d37c4c8f81491044b27` 中的目标卡能力与接入边界设计，经过去状态化重写
> 机器协议：`schemas/`

## 目标

产品二处理的是 DSH 已经导入并选定的目标卡，不要求玩家再次导入人物卡。产品二读取当前卡上下文、组织本局开局内容，并把冻结后的初始化配置交给目标卡自己的运行期。

目标卡及其运行期必须可发现、可校验地说明：

- 支持哪些 Profile 和精确版本；
- 可接收哪些模块；
- 初始化契约是什么；
- 使用哪个运行 Provider 和适配器版本；
- 初始化后由谁维护权威状态。

## 静态能力声明

目标卡通过 `data.extensions.dsht_program_card` 保存静态声明。声明只描述能力，不携带可执行 Provider 代码，也不代表运行适配器已经注册。

声明 Schema：

```text
schemas/dsht-program-card-capability-v1.schema.json
```

它包含：

- 协议版本和声明种类；
- 支持的 Profile 列表；
- 每个 Profile 需要的模块；
- 初始化契约；
- 目标运行类型和 Provider 身份。

结构合法不等于兼容。最终兼容性必须同时检查目标卡声明、受信任 Profile Catalog 和实际注册的 Adapter Manifest。

## Profile Catalog

产品二拥有受信任的 Profile Catalog：

```text
schemas/dsht-profile-catalog-v1.schema.json
```

Catalog 由已安装产品包或受信任注册提供，不允许目标卡、浏览器或外部 JSON 自行扩大权威 Profile 集合。

## Adapter Capability Manifest

运行适配能力由实际注册成功的 Provider 证明：

```text
schemas/dsht-adapter-capability-manifest-v1.schema.json
```

Manifest 只有在 Provider 成功注册并返回清理函数后才进入受信任 Registry。自报的 Manifest 不构成运行能力证明。

三方兼容解析必须核对：

- 精确 Profile ID 和版本；
- 初始化契约；
- 必需模块是否全部满足；
- 可选模块是否被声明和实现；
- Provider 身份和运行时；
- Adapter 契约版本；
- 目标卡 revision、Catalog 版本和 Manifest 版本是否在读取期间变化。

## 协作链路

```text
DSH-Tavern
  ├─ 管理人物卡、世界书和原始资源
  ├─ 提供当前目标卡上下文、授权读取和版本保护
  └─ 提供可选的开局功能入口
             ↓
目标卡 / 配套运行期
  ├─ 声明 Profile、模块和初始化要求
  └─ 提供运行期接收和校验入口
             ↓
产品二
  ├─ 确认当前目标卡和本局是否启用
  ├─ 读取已有资源，不重复导入人物卡
  ├─ 调用产品一或宿主通用能力
  ├─ 组织 Draft、候选审核和最终校验
  └─ 生成 Resolved Opening Configuration
             ↓
目标卡运行期
  ├─ 验证初始化契约
  ├─ 应用并持久化初始状态
  └─ 维护运行期权威状态和规则
```

产品一和宿主能力可以并存。产品二依赖稳定契约，不依赖当前测试插件的页面、内部状态或临时 API。

## 初始化协议

冻结后的配置使用：

```text
schemas/dsht-resolved-opening-configuration-v1.schema.json
```

其中包含：

- Opening Session 和 Draft／Snapshot 身份；
- 目标卡 ID、revision 和兼容上下文；
- 单一主 Profile；
- 启用模块和模块数据；
- 实体实例化或仅引用声明；
- 初始条件、自定义内容和来源证据；
- 规范化 Digest。

产品二随后创建一个最小业务请求：

```text
schemas/dsht-initialization-request-v1.schema.json
```

Request 不携带目标卡内容、模块正文、实体数据或运行期实体 ID，只保存身份、revision、Snapshot、Digest 和幂等关联键。服务端从受信任状态重新构建和验证这些内容。

目标运行期在一次持久化状态提交中返回：

```text
schemas/dsht-initialization-receipt-v1.schema.json
```

Receipt 必须绑定：

- Session、Request 和 Snapshot；
- 目标卡和 revision；
- Provider、GameMode 版本和 Adapter 契约；
- Profile 和启用模块；
- 已实例化实体的运行期 ID；
- 初始化时间。

只有 playable 状态和匹配 Receipt 同时存在，初始化才算成功。

## 世界书职责示例

| 工作 | 责任方 |
|---|---|
| 导入人物卡和管理世界书绑定 | DSH-Tavern |
| 提供当前卡、revision 和授权读取 | DSH-Tavern |
| 通用格式识别、解析和来源定位 | 产品一或宿主已有能力 |
| 选择本局使用哪些条目 | 产品二，绑定当前 Opening Session |
| 可选 AI 分析与人工整理 | 产品二发起并审核；执行可调用通用服务 |
| 按 Profile 映射为本局候选 | 产品二 |
| 维护游玩中的世界事实和按需检索 | 目标运行期及可复用知识服务 |

同一本世界书可以被多个开局流程引用，但“本局选择了哪些条目、玩家确认了什么”属于该局业务记录。

## 数据权威

- DSH 持有原始卡片、世界书、卡片 revision 和宿主资源权限。
- 产品二持有 Opening Session、Draft、Snapshot、Request 索引和初始化状态。
- 目标运行期持有 playable 状态、运行期实体、历史和 Receipt。
- 前端只持有投影和短期 UI 状态，不作为成功判断或写入依据。
- 浏览器提交的 `gameId`、卡片 ID、Profile、模块和 Receipt 不能成为权威证据。

## 明确禁止

- 不要求玩家通过产品二重新导入 DSH 已管理的卡片。
- 不建立第二套卡片库或世界书库。
- 不把 `openingSetup v2` 直接当成产品二的 Draft 或业务模型。
- 不把目标卡声明当成 Provider 已注册的证明。
- 不把浏览器投影当成初始化成功证明。
- 不在已有存档恢复时重复执行新局筛选或重新初始化。
- 不把解析成功、候选生成或点击开始写成运行期初始化成功。
- 不把宿主 API 提案描述成现有能力。

## 待宿主确认

- 是否提供逐卡的新局可用性筛选；
- 是否允许初始化屏障阻止 playable 状态回退到 opening；
- 普通剧情回退和历史分叉如何与 GameMode 状态时间线同步；
- 目标卡删除、重导入或复制后，历史 Session 如何恢复；
- 是否存在可替代当前测试入口的正式按卡开局 API。

这些能力在目标 DSH 版本和真实客户端验证前，只能标记为待确认。
