# 0002A：Python 契约测试与 test-only Schema

- 状态：已完成
- 执行日期：2026-12-11
- 来源仓库：`molia1911/DSHT-Program-Card-Issue`（私密）
- 来源提交：`38e03270559ef3bbd0111d37c4c8f81491044b27`
- 旧测试目录：`通用开局模块插件设计/tests/`
- 新测试目录：`tests/contracts/python/`

## 测试迁移

5 个测试文件均保留原有断言和测试方法。除仓库根路径常量外，没有修改测试语义。

| 文件 | 迁移模式 | 原始 SHA-256 |
|---|---|---|
| `test_capability_contracts.py` | 路径适配 | `7be04670ecb9a48f81ee9ebaf1ea1ebdcb8a78ecdc756ee16d5ac484848ac069` |
| `test_initialization_fault_injection.py` | 逐字节迁移 | `68ad6f97bd81641d28730adc26e43ba4ac8891885930e626815b1a1454dec60b` |
| `test_initialization_request_receipt.py` | 路径适配 | `e743783caa127f2a0a5f46f148980cef102263e1618b21b5d4e75f531fddbce9` |
| `test_opening_session_repository.py` | 清除一处行尾空格 | `2fe33dabaefc2ddc074b3af0932fcda252318bf3038c47df36ba505278dae348` |
| `test_resolved_opening_configuration.py` | 路径适配 | `aba2e3f4bbf00c90301656eeefb949990b35f3ebf7674df5f99f0b62f5ecfb2b` |

路径适配只包含：

- 将旧设计目录根替换为新仓库根；
- 将生产 Schema 定位到根目录 `schemas/`；
- 将 test-only Profile Schema 定位到 `fixtures/ordinary-life/schema/`。

`test_opening_session_repository.py` 另清除了一处无意义的行尾空格，未修改代码或断言。

新增 `requirements-test.txt`，固定 `jsonschema==4.26.0`。CI 使用 Python 3.13 独立执行契约测试。

## test-only Schema

来源路径：

```text
通用开局模块插件设计/schemas/dsht-life-simulation-sample-profile-v1.schema.json
```

新路径：

```text
fixtures/ordinary-life/schema/dsht-life-simulation-sample-profile-v1.schema.json
```

- 迁移模式：逐字节迁移
- SHA-256：`005e65d2584ffe17be06846ff21663897d53b3412acd1dd43799147b2cc12fc4`
- 分类：test-only，不属于生产 Schema 集合
- 来源锁：`fixtures/ordinary-life/source-lock.json`

## 验证结果

在独立临时虚拟环境中安装固定依赖后运行：

```bash
python -m unittest discover -s tests/contracts/python -p 'test_*.py'
```

结果：

```text
Ran 188 tests in 0.065s
OK
```

仓库校验：

```bash
npm test
```

结果：

- 10 个 Codex 规则快照文件校验通过；
- 6 个生产 Schema 校验通过；
- 1 个 test-only Schema 的来源锁与完整性校验通过。

## 本批未验证

- Node 核心模块和宿主适配器；
- `ordinary-life` 完整 Profile Pack；
- `journey-minimal` 真实卡流程；
- 真实 DSH 安装、浏览器、模型和重启回读。

188 项通过只证明当前契约参考测试与 Schema 一致，不证明生产实现或产品完成。
