import test from "node:test";
import assert from "node:assert/strict";

import { parseOpeningCardDeclaration } from "../src/opening/declaration.mjs";
import {
  initialOpeningValues,
  normalizeOpeningDraft,
  visibleOpeningFields,
} from "../src/opening/field-engine.mjs";
import { OPENING_CORE_MODULE_CATALOG } from "../src/opening/module-catalog.mjs";

function profile({ pathRequired = false, pathDefault = true } = {}) {
  const declaration = {
    schemaVersion: 2,
    kind: "program-driven-card",
    opening: {
      consumer: { id: "flyleaf.opening-consumer", version: 1 },
      profiles: [{
        id: "route",
        version: "1.0.0",
        title: "路线",
        sourceSelection: "none",
        modules: { required: ["route"], optional: ["resources"] },
        fields: [
          {
            key: "path",
            type: "choice",
            label: "路线",
            options: [
              { value: "north", label: "北线" },
              { value: "south", label: "南线" },
            ],
            ...(pathRequired ? { required: true } : {}),
            ...(pathDefault ? { default: "north" } : {}),
            binding: { target: "module", module: "route", path: "path" },
          },
          {
            key: "reserve",
            type: "slider",
            label: "储备",
            min: 0,
            max: 10,
            step: 1,
            default: 3,
            when: { path: "north" },
            binding: { target: "module", module: "resources", path: "reserve" },
          },
          {
            key: "note",
            type: "text",
            label: "备注",
            maxLength: 40,
          },
        ],
      }],
    },
  };
  return parseOpeningCardDeclaration(declaration, {
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
  }).profiles[0];
}

test("initial values apply declared defaults", () => {
  assert.deepEqual(initialOpeningValues(profile()), {
    path: "north",
    reserve: 3,
  });
});

test("conditional fields disappear when their condition is false", () => {
  const visible = visibleOpeningFields(profile(), { path: "south" });
  assert.deepEqual(
    visible.visibleFields.map(field => field.key),
    ["path", "note"],
  );
});

test("hidden fields do not enter the normalized Draft", () => {
  const normalized = normalizeOpeningDraft({
    profile: profile(),
    values: {
      path: "south",
      reserve: 8,
      note: "hidden reserve must be ignored",
    },
    selectedOptionalModules: ["resources"],
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
  });
  assert.deepEqual(normalized.values, {
    path: "south",
    note: "hidden reserve must be ignored",
  });
  assert.deepEqual(normalized.modules.resources, {});
});

test("bindings populate enabled module data", () => {
  const normalized = normalizeOpeningDraft({
    profile: profile(),
    values: {
      path: "north",
      reserve: 6,
      note: "",
    },
    selectedOptionalModules: ["resources"],
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
  });
  assert.deepEqual(normalized.enabledModules, ["route", "resources"]);
  assert.deepEqual(normalized.modules, {
    route: { path: "north" },
    resources: { reserve: 6 },
  });
});

test("unknown values are rejected", () => {
  assert.throws(
    () => normalizeOpeningDraft({
      profile: profile(),
      values: { unknown: true },
      moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    }),
    error => error.code === "OPENING_FIELD_UNKNOWN",
  );
});

test("required fields may remain incomplete while saving a Draft", () => {
  assert.doesNotThrow(() => normalizeOpeningDraft({
    profile: profile({ pathRequired: true }),
    values: {},
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    allowIncomplete: true,
  }));
});

test("strict normalization rejects a missing required field", () => {
  assert.throws(
    () => normalizeOpeningDraft({
      profile: profile({ pathRequired: true, pathDefault: false }),
      values: {},
      moduleCatalog: OPENING_CORE_MODULE_CATALOG,
      allowIncomplete: false,
    }),
    error => error.code === "OPENING_FIELD_REQUIRED",
  );
});

test("optional module selection cannot include an undeclared module", () => {
  assert.throws(
    () => normalizeOpeningDraft({
      profile: profile(),
      values: { path: "north" },
      selectedOptionalModules: ["world-state"],
      moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    }),
    error => error.code === "OPENING_MODULE_SELECTION_INVALID",
  );
});

test("multi fields reject duplicate or unknown option values", () => {
  const declaration = {
    schemaVersion: 2,
    kind: "program-driven-card",
    opening: {
      consumer: { id: "flyleaf.opening-consumer", version: 1 },
      profiles: [{
        id: "multi",
        version: "1.0.0",
        title: "多选",
        modules: { required: ["resources"], optional: [] },
        fields: [{
          key: "loadout",
          type: "multi",
          label: "资源",
          options: ["food", "rope"],
          binding: { target: "module", module: "resources", path: "loadout" },
        }],
      }],
    },
  };
  const parsed = parseOpeningCardDeclaration(declaration, {
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
  }).profiles[0];
  assert.throws(
    () => normalizeOpeningDraft({
      profile: parsed,
      values: { loadout: ["food", "food"] },
      moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    }),
    error => error.code === "OPENING_FIELD_CHOICE_INVALID",
  );
});
