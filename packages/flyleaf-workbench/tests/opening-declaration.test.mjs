import test from "node:test";
import assert from "node:assert/strict";

import { parseOpeningCardDeclaration } from "../src/opening/declaration.mjs";
import {
  OPENING_CORE_MODULE_CATALOG,
  createOpeningModuleCatalog,
} from "../src/opening/module-catalog.mjs";

function declarationWith(profilePatch = {}) {
  return {
    schemaVersion: 2,
    kind: "program-driven-card",
    opening: {
      consumer: { id: "flyleaf.opening-consumer", version: 1 },
      profiles: [{
        id: "arrival",
        version: "1.0.0",
        title: "抵达",
        sourceSelection: "optional",
        modules: {
          required: ["world-state"],
          optional: ["relationship"],
        },
        fields: [
          { key: "player_name", type: "name", label: "称呼", maxLength: 40 },
          {
            key: "relationship",
            type: "choice",
            label: "关系",
            options: [
              { value: "new", label: "初见" },
              { value: "known", label: "旧识" },
            ],
            default: "new",
            binding: {
              target: "module",
              module: "relationship",
              path: "standing",
            },
          },
        ],
        initialConditions: { location: "station" },
        ...profilePatch,
      }],
    },
  };
}

test("declaration parser accepts a minimal declarative Profile", () => {
  const parsed = parseOpeningCardDeclaration(declarationWith(), {
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
  });
  assert.equal(parsed.profiles[0].id, "arrival");
  assert.equal(parsed.profiles[0].fields.length, 2);
  assert.match(parsed.fingerprint, /^sha256:[0-9a-f]{64}$/);
});

test("declaration fingerprint is stable across object key order", () => {
  const first = declarationWith();
  const second = declarationWith();
  const profile = second.opening.profiles[0];
  second.opening.profiles[0] = {
    fields: profile.fields,
    modules: profile.modules,
    sourceSelection: profile.sourceSelection,
    title: profile.title,
    version: profile.version,
    id: profile.id,
    initialConditions: profile.initialConditions,
  };
  assert.equal(
    parseOpeningCardDeclaration(first, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }).fingerprint,
    parseOpeningCardDeclaration(second, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }).fingerprint,
  );
});

test("declaration rejects an unknown module", () => {
  const value = declarationWith({
    modules: { required: ["unknown-module"], optional: [] },
  });
  assert.throws(
    () => parseOpeningCardDeclaration(value, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }),
    error => error.code === "OPENING_MODULE_NOT_SUPPORTED",
  );
});

test("declaration rejects duplicate field keys", () => {
  const value = declarationWith();
  value.opening.profiles[0].fields.push({
    key: "player_name",
    type: "text",
    label: "重复",
  });
  assert.throws(
    () => parseOpeningCardDeclaration(value, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }),
    error => error.code === "OPENING_DECLARATION_INVALID",
  );
});

test("declaration rejects more than one name field", () => {
  const value = declarationWith();
  value.opening.profiles[0].fields.push({
    key: "alias",
    type: "name",
    label: "别名",
  });
  assert.throws(
    () => parseOpeningCardDeclaration(value, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }),
    error => error.code === "OPENING_DECLARATION_INVALID",
  );
});

test("declaration rejects defaults that do not match their field", () => {
  const value = declarationWith();
  value.opening.profiles[0].fields[0].default = 1;
  assert.throws(
    () => parseOpeningCardDeclaration(value, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }),
    error => error.code === "OPENING_DECLARATION_INVALID",
  );
});

test("declaration rejects option objects without an explicit value", () => {
  const value = declarationWith();
  value.opening.profiles[0].fields[1].options[0] = { label: "缺少值" };
  assert.throws(
    () => parseOpeningCardDeclaration(value, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }),
    error => error.code === "OPENING_DECLARATION_INVALID",
  );
});

test("declaration rejects a binding to an undeclared module", () => {
  const value = declarationWith();
  value.opening.profiles[0].fields[1].binding.module = "route";
  assert.throws(
    () => parseOpeningCardDeclaration(value, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }),
    error => error.code === "OPENING_DECLARATION_INVALID",
  );
});

test("declaration rejects prototype segments in bindings", () => {
  const value = declarationWith();
  value.opening.profiles[0].fields[1].binding.path = "standing.__proto__";
  assert.throws(
    () => parseOpeningCardDeclaration(value, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }),
    error => error.code === "OPENING_DECLARATION_INVALID",
  );
});

test("declaration rejects forward references in when conditions", () => {
  const value = declarationWith();
  value.opening.profiles[0].fields[0].when = { relationship: "known" };
  assert.throws(
    () => parseOpeningCardDeclaration(value, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }),
    error => error.code === "OPENING_DECLARATION_INVALID",
  );
});

test("declaration rejects executable or custom renderer surfaces", () => {
  for (const key of ["renderer", "script", "html", "css", "runtime"]) {
    const value = declarationWith({ [key]: "forbidden" });
    assert.throws(
      () => parseOpeningCardDeclaration(value, { moduleCatalog: OPENING_CORE_MODULE_CATALOG }),
      error => error.code === "OPENING_DECLARATION_INVALID",
      key,
    );
  }
});

test("module catalog rejects duplicate module IDs", () => {
  assert.throws(
    () => createOpeningModuleCatalog([
      {
        id: "world-state",
        version: "1.0.0",
        title: "A",
        properties: { location: { title: "地点", type: "string" } },
      },
      {
        id: "world-state",
        version: "1.0.1",
        title: "B",
        properties: { location: { title: "地点", type: "string" } },
      },
    ]),
    error => error.code === "OPENING_MODULE_CATALOG_INVALID",
  );
});
