# 测试目录

本目录保存跨包测试和仓库级验证。

当前内容：

- `contracts/python/`：7 个 Python 契约参考测试，共 229 项；
- `packages/flyleaf-workbench/tests/`：633 项 Node 核心、宿主适配、声明式开局、开场索引、候选包与客户端测试；
- `fixtures/ordinary-life/tests/` 与 `fixtures/journey-minimal/tests/`：51 项 test-only Profile 与视图测试；
- 根目录规则、Schema、fixture 来源和 Markdown 校验由 `npm test` 执行。

Python 测试需要：

```bash
python3 -m pip install -r requirements-test.txt
npm run test:python
```

完整本地检查：

```bash
npm run check
```

后续迁入代码时，应分别记录：

- 单元测试；
- Schema 与契约测试；
- fake-host 集成测试；
- 真实 DSH 浏览器验收；
- 发布安装与重启回读。

不同验证等级不得合并表述为“产品已完成”。
