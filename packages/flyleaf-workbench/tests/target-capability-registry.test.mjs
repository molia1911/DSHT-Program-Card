import test from "node:test";
import assert from "node:assert/strict";

import {
  buildTargetBinding,
  createTargetCapabilityRegistry,
  normalizeTargetCapabilityDescriptor,
  targetCapabilityStaleReason,
  validateTargetModules,
} from "../src/services/target-capability-registry.mjs";

function analysis(cardId = "card-001", revision = 2) {
  return {
    analysisId: "analysis:test",
    card: {
      cardId,
      revision,
    },
  };
}

function descriptor({
  adapterId = "adapter-a",
  adapterVersion = "1.0.0",
  cardId = "card-001",
  variableSchemaId = "linwei.variables",
  moduleId = "party",
  moduleVersion = "1.0.0",
  required = false,
  readbackFields = ["members"],
  fields = [
    {
      path: "members",
      type: "array",
      required: true,
      maxItems: 12,
    },
    {
      path: "note",
      type: "string",
      required: false,
      maxLength: 120,
    },
  ],
} = {}) {
  return {
    schemaVersion: 1,
    adapterId,
    adapterVersion,
    contractVersion: 1,
    engineFamily: "tavern:program-card",
    engineVersion: "1.0.0",
    gameMode: "program-card",
    variableSchemas: [{
      variableSchemaId,
      variableSchemaVersion: "1.0.0",
      cardIds: [cardId],
      modules: [{
        moduleId,
        moduleVersion,
        required,
        targetKind: "extension",
        fields,
        readbackFields,
      }],
    }],
  };
}

test("target capability resolves one exact card schema and a stable binding", () => {
  const registry = createTargetCapabilityRegistry({
    descriptors: [descriptor()],
  });
  const resolution = registry.resolve({ analysis: analysis() });

  assert.equal(resolution.status, "available");
  assert.equal(resolution.selected.adapterId, "adapter-a");
  assert.equal(resolution.selected.variableSchemaId, "linwei.variables");
  assert.equal(resolution.selected.target.cardId, "card-001");
  assert.equal(resolution.selected.target.cardRevision, 2);
  assert.equal(resolution.selected.modules[0].moduleId, "party");
  assert.match(resolution.selected.capabilityDigest, /^sha256:[0-9a-f]{64}$/);
  assert.deepEqual(
    buildTargetBinding({
      analysis: analysis(),
      capability: resolution.selected,
    }),
    resolution.selected.target,
  );
  assert.equal(
    targetCapabilityStaleReason(
      resolution.selected.target,
      resolution.selected,
    ),
    null,
  );
});

test("same engine cards with different schemas cannot cross-use modules", () => {
  const first = descriptor({
    adapterId: "adapter-a",
    cardId: "card-001",
    variableSchemaId: "linwei.variables",
    moduleId: "party",
  });
  const second = descriptor({
    adapterId: "adapter-b",
    cardId: "card-002",
    variableSchemaId: "dafeiyu.variables",
    moduleId: "inventory",
    readbackFields: ["money"],
    fields: [{
      path: "money",
      type: "integer",
      required: true,
      minimum: 0,
    }],
  });
  const registry = createTargetCapabilityRegistry({
    descriptors: [first, second],
  });

  const firstResolution = registry.resolve({ analysis: analysis("card-001") });
  const secondResolution = registry.resolve({ analysis: analysis("card-002") });
  assert.equal(firstResolution.selected.variableSchemaId, "linwei.variables");
  assert.equal(secondResolution.selected.variableSchemaId, "dafeiyu.variables");
  assert.equal(firstResolution.selected.modules[0].moduleId, "party");
  assert.equal(secondResolution.selected.modules[0].moduleId, "inventory");

  assert.throws(
    () => validateTargetModules({
      capability: firstResolution.selected,
      modules: [{
        moduleId: "inventory",
        enabled: true,
        values: { money: 10 },
      }],
    }),
    error => error?.code === "TARGET_MODULE_UNSUPPORTED",
  );
});

test("multiple adapters require an explicit selection", () => {
  const registry = createTargetCapabilityRegistry({
    descriptors: [
      descriptor({ adapterId: "adapter-a" }),
      descriptor({ adapterId: "adapter-b", moduleId: "inventory" }),
    ],
  });

  const ambiguous = registry.resolve({ analysis: analysis() });
  assert.equal(ambiguous.status, "ambiguous");
  assert.equal(ambiguous.selected, null);
  assert.equal(ambiguous.candidates.length, 2);

  const selected = registry.resolve({
    analysis: analysis(),
    selectedAdapterId: "adapter-b",
  });
  assert.equal(selected.status, "available");
  assert.equal(selected.selected.adapterId, "adapter-b");
  assert.throws(
    () => registry.resolve({
      analysis: analysis(),
      selectedAdapterId: "adapter-missing",
    }),
    error => error?.code === "TARGET_CAPABILITY_SELECTION_INVALID",
  );
});

test("module values are typed, version-bound, and incomplete drafts are reportable", () => {
  const registry = createTargetCapabilityRegistry({
    descriptors: [descriptor()],
  });
  const capability = registry.resolve({ analysis: analysis() }).selected;

  const normalized = validateTargetModules({
    capability,
    modules: [{
      moduleId: "party",
      enabled: true,
      values: {
        members: ["店主"],
      },
    }],
  });
  assert.deepEqual(normalized.missing, []);
  assert.equal(normalized.modules[0].moduleVersion, "1.0.0");
  assert.deepEqual(normalized.modules[0].values.members, ["店主"]);

  assert.throws(
    () => validateTargetModules({
      capability,
      modules: [{
        moduleId: "party",
        moduleVersion: "2.0.0",
        enabled: true,
        values: { members: ["店主"] },
      }],
    }),
    error => error?.code === "TARGET_MODULE_VERSION_MISMATCH",
  );
  assert.throws(
    () => validateTargetModules({
      capability,
      modules: [{
        moduleId: "party",
        enabled: true,
        values: { unknown: true },
      }],
    }),
    error => error?.code === "TARGET_MODULE_FIELD_UNKNOWN",
  );
  assert.throws(
    () => validateTargetModules({
      capability,
      modules: [{
        moduleId: "party",
        enabled: true,
        values: { members: "店主" },
      }],
    }),
    error => error?.code === "TARGET_MODULE_FIELD_TYPE",
  );

  const incomplete = validateTargetModules({
    capability,
    modules: [{
      moduleId: "party",
      enabled: true,
      values: {},
    }],
  });
  assert.deepEqual(incomplete.missing, ["modules.party.members"]);

  const requiredRegistry = createTargetCapabilityRegistry({
    descriptors: [descriptor({ required: true })],
  });
  const requiredCapability = requiredRegistry.resolve({ analysis: analysis() }).selected;
  const missingModule = validateTargetModules({
    capability: requiredCapability,
    modules: [],
  });
  assert.deepEqual(missingModule.missing, ["modules.party"]);
  assert.throws(
    () => validateTargetModules({
      capability,
      modules: [{
        moduleId: "party",
        enabled: true,
        values: {},
      }],
      allowIncomplete: false,
    }),
    error => error?.code === "TARGET_MODULE_INCOMPLETE",
  );
});

test("readback fields stay explicit and write-only fields are not invented", () => {
  const registry = createTargetCapabilityRegistry({
    descriptors: [descriptor()],
  });
  const capability = registry.resolve({ analysis: analysis() }).selected;
  assert.deepEqual(capability.modules[0].readbackFields, ["members"]);
  assert.equal(capability.modules[0].readbackFields.includes("note"), false);
});

test("descriptors reject duplicate card bindings, unknown readback fields, and duplicate adapters", () => {
  const duplicateCard = descriptor();
  duplicateCard.variableSchemas.push({
    variableSchemaId: "another.variables",
    variableSchemaVersion: "1.0.0",
    cardIds: ["card-001"],
    modules: duplicateCard.variableSchemas[0].modules,
  });
  assert.throws(
    () => normalizeTargetCapabilityDescriptor(duplicateCard),
    error => error?.code === "TARGET_CAPABILITY_INVALID",
  );

  const unknownReadback = descriptor();
  unknownReadback.variableSchemas[0].modules[0].readbackFields = ["unknown"];
  assert.throws(
    () => normalizeTargetCapabilityDescriptor(unknownReadback),
    error => error?.code === "TARGET_CAPABILITY_INVALID",
  );

  const registry = createTargetCapabilityRegistry({
    descriptors: [descriptor()],
  });
  assert.throws(
    () => registry.register(descriptor()),
    error => error?.code === "TARGET_CAPABILITY_ADAPTER_DUPLICATE",
  );
});

test("removing a capability makes an old target binding stale", () => {
  const registry = createTargetCapabilityRegistry({
    descriptors: [descriptor()],
  });
  const capability = registry.resolve({ analysis: analysis() }).selected;
  assert.match(
    targetCapabilityStaleReason(capability.target, null),
    /目标能力/,
  );
});
