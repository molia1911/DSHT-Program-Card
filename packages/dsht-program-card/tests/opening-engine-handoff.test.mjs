import test from "node:test";
import assert from "node:assert/strict";

import {
  OPENING_ENGINE_ADAPTER_VERSION,
  OPENING_HANDOFF_FIELDS,
  createOpeningEngineAdapterRegistry,
  handoffFrozenStartingPackage,
  handoffFrozenOpening,
  openingHandoffStaleReason,
  validateStartingPackageHandoffReceipt,
  validateOpeningHandoffReceipt,
} from "../src/services/opening-engine-handoff.mjs";

const SNAPSHOT_DIGEST = "sha256:" + "a".repeat(64);
const STATE_DIGEST = "sha256:" + "b".repeat(64);

function analysis(overrides = {}) {
  return {
    analysisId: "analysis:handoff",
    card: {
      cardId: "cards/handoff.json",
      revision: 4,
    },
    ...overrides,
  };
}

function frozenOpening() {
  return {
    frozenOpeningId: "frozen-opening:test",
    frozenRevision: 2,
    snapshotDigest: SNAPSHOT_DIGEST,
    analysisId: "analysis:handoff",
    card: {
      cardId: "cards/handoff.json",
      revision: 4,
    },
  };
}

function adapter({
  slotIds = OPENING_HANDOFF_FIELDS,
  unsupportedFields = [],
  accepted = true,
  readbackSnapshotDigest = SNAPSHOT_DIGEST,
  supported = true,
} = {}) {
  return {
    adapterId: "fake-engine",
    version: "1.0.0",
    contractVersion: OPENING_ENGINE_ADAPTER_VERSION,
    async supports() {
      return { supported, reason: supported ? null : "not this card" };
    },
    async initialize() {
      return {
        accepted,
        reason: accepted ? null : "engine rejected input",
        engine: {
          providerKey: "fake.provider",
          gameMode: "fake-mode",
          version: "1.2.0",
        },
        unsupportedFields,
      };
    },
    async readback() {
      return {
        snapshotDigest: readbackSnapshotDigest,
        stateDigest: STATE_DIGEST,
        slotIds,
      };
    },
  };
}

test("handoff requires an explicit target-engine adapter", async () => {
  const registry = createOpeningEngineAdapterRegistry();
  await assert.rejects(
    handoffFrozenOpening({
      registry,
      gameId: "game:handoff",
      analysis: analysis(),
      frozenOpening: frozenOpening(),
      createdAt: 100,
    }),
    error => error?.code === "OPENING_HANDOFF_UNAVAILABLE",
  );
});

test("an explicit target block cannot be bypassed by a later fallback adapter", async () => {
  const fallback = {
    ...adapter(),
    adapterId: "scene-core-fallback",
  };
  const blocking = {
    ...adapter({ supported: false }),
    adapterId: "explicit-target",
    async supports() {
      return {
        supported: false,
        blocking: true,
        reason: "目标 GameMode 不存在或未加载。",
      };
    },
  };
  for (const adapters of [
    [blocking, fallback],
    [fallback, blocking],
  ]) {
    const registry = createOpeningEngineAdapterRegistry({ adapters });
    const resolved = await registry.resolveAdapter({
      analysis: analysis(),
      frozenOpening: frozenOpening(),
    });
    assert.equal(resolved?.blocked, true);
    assert.equal(resolved?.adapterId, "explicit-target");
    assert.equal(resolved?.adapter, null);
    assert.match(resolved.reason, /目标 GameMode 不存在/);
    await assert.rejects(
      handoffFrozenOpening({
        registry,
        gameId: "game:handoff",
        analysis: analysis(),
        frozenOpening: frozenOpening(),
        createdAt: 100,
      }),
      error => error?.code === "OPENING_HANDOFF_UNAVAILABLE"
        && /目标 GameMode 不存在/.test(error.message),
    );
  }
});

test("handoff receipt is generated only from explicit engine readback", async () => {
  const registry = createOpeningEngineAdapterRegistry({
    adapters: [adapter()],
  });
  const receipt = await handoffFrozenOpening({
    registry,
    gameId: "game:handoff",
    analysis: analysis(),
    frozenOpening: frozenOpening(),
    handoffRevision: 1,
    createdAt: 100,
  });
  assert.equal(receipt.status, "consumed");
  assert.equal(receipt.snapshotDigest, SNAPSHOT_DIGEST);
  assert.equal(receipt.readback.stateDigest, STATE_DIGEST);
  assert.deepEqual(receipt.appliedSlotIds, OPENING_HANDOFF_FIELDS);
  assert.deepEqual(receipt.unsupportedFields, []);
  assert.match(receipt.receiptId, /^opening-handoff:/);
  assert.equal(validateOpeningHandoffReceipt(receipt, {
    gameId: "game:handoff",
    frozenOpening: frozenOpening(),
  }), true);
});

test("optional fields may remain unproven but required fields block success", async () => {
  const registry = createOpeningEngineAdapterRegistry({
    adapters: [adapter({
      slotIds: [
        "protagonist.displayName",
        "scene.location",
        "scene.situation",
      ],
      unsupportedFields: [{
        slotId: "cast.present",
        reason: "当前引擎只保存玩家、地点和情境。",
      }],
    })],
  });
  const receipt = await handoffFrozenOpening({
    registry,
    gameId: "game:handoff",
    analysis: analysis(),
    frozenOpening: frozenOpening(),
    createdAt: 100,
  });
  assert.equal(receipt.appliedSlotIds.length, 3);
  assert.equal(receipt.unsupportedFields.length, 4);
  assert.ok(receipt.unsupportedFields.some(item =>
    item.slotId === "cast.present"
    && item.reason.includes("只保存")));

  const incomplete = createOpeningEngineAdapterRegistry({
    adapters: [adapter({
      slotIds: ["protagonist.displayName", "scene.location"],
    })],
  });
  await assert.rejects(
    handoffFrozenOpening({
      registry: incomplete,
      gameId: "game:handoff",
      analysis: analysis(),
      frozenOpening: frozenOpening(),
      createdAt: 100,
    }),
    error => error?.code === "OPENING_HANDOFF_READBACK_MISMATCH",
  );
});

test("forged readback, rejected engines, and duplicate adapters fail closed", async () => {
  const registry = createOpeningEngineAdapterRegistry({
    adapters: [adapter({
      readbackSnapshotDigest: "sha256:" + "c".repeat(64),
    })],
  });
  await assert.rejects(
    handoffFrozenOpening({
      registry,
      gameId: "game:handoff",
      analysis: analysis(),
      frozenOpening: frozenOpening(),
      createdAt: 100,
    }),
    error => error?.code === "OPENING_HANDOFF_READBACK_INVALID",
  );

  const rejected = createOpeningEngineAdapterRegistry({
    adapters: [adapter({ accepted: false })],
  });
  await assert.rejects(
    handoffFrozenOpening({
      registry: rejected,
      gameId: "game:handoff",
      analysis: analysis(),
      frozenOpening: frozenOpening(),
      createdAt: 100,
    }),
    error => error?.code === "OPENING_HANDOFF_REJECTED",
  );

  assert.throws(
    () => createOpeningEngineAdapterRegistry({
      adapters: [adapter(), adapter()],
    }),
    error => error?.code === "OPENING_ENGINE_ADAPTER_DUPLICATE",
  );
});

test("handoff receipts become stale when the frozen snapshot changes", () => {
  const receipt = {
    snapshotDigest: SNAPSHOT_DIGEST,
    frozenOpeningId: "frozen-opening:test",
    frozenRevision: 2,
    analysisId: "analysis:handoff",
    card: {
      cardId: "cards/handoff.json",
      revision: 4,
    },
  };
  assert.equal(openingHandoffStaleReason(receipt, {
    analysis: analysis(),
    frozenOpening: frozenOpening(),
  }), null);
  assert.match(openingHandoffStaleReason(receipt, {
    analysis: analysis(),
    frozenOpening: {
      ...frozenOpening(),
      frozenRevision: 3,
      snapshotDigest: "sha256:" + "d".repeat(64),
    },
  }), /冻结快照/);
  assert.match(openingHandoffStaleReason(receipt, {
    analysis: analysis({
      card: {
        cardId: "cards/handoff.json",
        revision: 5,
      },
    }),
    frozenOpening: frozenOpening(),
  }), /人物卡/);
});

test("v2 sandbox handoff proves target modules and records field-level readback", async () => {
  const target = {
    cardId: "cards/handoff.json",
    cardRevision: 4,
    engineFamily: "tavern:program-card",
    engineVersion: "1.0.0",
    gameMode: "life-sim",
    variableSchemaId: "package.variables",
    variableSchemaVersion: "1.0.0",
    adapterId: "fake-engine",
    adapterVersion: "1.0.0",
    capabilityDigest: "sha256:" + "d".repeat(64),
  };
  const frozen = {
    schemaVersion: 2,
    frozenOpeningId: "frozen-starting-package:test",
    frozenRevision: 1,
    snapshotDigest: SNAPSHOT_DIGEST,
    analysisId: "analysis:handoff",
    card: {
      cardId: "cards/handoff.json",
      revision: 4,
    },
    startingPackage: {
      draftId: "starting-package:test",
      revision: 3,
    },
    target,
    handoff: {
      fields: [
        "protagonist.displayName",
        "scene.location",
        "scene.situation",
        "modules.party.members",
        "modules.party.note",
      ],
      requiredFields: [
        "protagonist.displayName",
        "scene.location",
        "scene.situation",
        "modules.party.members",
      ],
    },
  };
  const registry = createOpeningEngineAdapterRegistry({
    adapters: [{
      adapterId: "fake-engine",
      version: "1.0.0",
      contractVersion: OPENING_ENGINE_ADAPTER_VERSION,
      async supports() {
        return { supported: true };
      },
      async initialize({ frozenOpening }) {
        assert.equal(frozenOpening.target.gameMode, "life-sim");
        return {
          accepted: true,
          engine: {
            providerKey: "fake.provider",
            gameMode: "life-sim",
            version: "2.0.0",
          },
          unsupportedFields: [{
            slotId: "modules.party.note",
            reason: "目标引擎不保存备注。",
          }],
        };
      },
      async readback({ frozenOpening }) {
        return {
          snapshotDigest: frozenOpening.snapshotDigest,
          stateDigest: STATE_DIGEST,
          slotIds: [
            "protagonist.displayName",
            "scene.location",
            "scene.situation",
            "modules.party.members",
          ],
        };
      },
    }],
  });
  const receipt = await handoffFrozenStartingPackage({
    registry,
    gameId: "game:handoff",
    analysis: analysis(),
    frozenOpening: frozen,
    handoffRevision: 1,
    createdAt: 100,
  });
  assert.equal(receipt.schemaVersion, 2);
  assert.deepEqual(receipt.target, target);
  assert.deepEqual(receipt.startingPackage, frozen.startingPackage);
  assert.deepEqual(receipt.appliedFieldPaths, [
    "protagonist.displayName",
    "scene.location",
    "scene.situation",
    "modules.party.members",
  ]);
  assert.deepEqual(receipt.unsupportedFields, [{
    path: "modules.party.note",
    reason: "目标引擎不保存备注。",
  }]);
  assert.equal(validateStartingPackageHandoffReceipt(receipt, {
    gameId: "game:handoff",
    frozenOpening: frozen,
  }), true);
  assert.equal(openingHandoffStaleReason(receipt, {
    analysis: analysis(),
    frozenOpening: frozen,
  }), null);
});

test("v2 sandbox handoff blocks a receipt when a required module field is not read back", async () => {
  const frozen = {
    schemaVersion: 2,
    frozenOpeningId: "frozen-starting-package:test",
    frozenRevision: 1,
    snapshotDigest: SNAPSHOT_DIGEST,
    analysisId: "analysis:handoff",
    card: {
      cardId: "cards/handoff.json",
      revision: 4,
    },
    startingPackage: {
      draftId: "starting-package:test",
      revision: 3,
    },
    target: {
      adapterId: "fake-engine",
      engineFamily: "tavern:program-card",
      gameMode: "life-sim",
      capabilityDigest: "sha256:" + "d".repeat(64),
    },
    handoff: {
      fields: [
        "protagonist.displayName",
        "scene.location",
        "scene.situation",
        "modules.party.members",
      ],
      requiredFields: [
        "protagonist.displayName",
        "scene.location",
        "scene.situation",
        "modules.party.members",
      ],
    },
  };
  const registry = createOpeningEngineAdapterRegistry({
    adapters: [{
      adapterId: "fake-engine",
      version: "1.0.0",
      contractVersion: OPENING_ENGINE_ADAPTER_VERSION,
      async supports() {
        return { supported: true };
      },
      async initialize() {
        return {
          accepted: true,
          engine: {
            providerKey: "fake.provider",
            gameMode: "life-sim",
            version: "2.0.0",
          },
        };
      },
      async readback({ frozenOpening }) {
        return {
          snapshotDigest: frozenOpening.snapshotDigest,
          stateDigest: STATE_DIGEST,
          slotIds: [
            "protagonist.displayName",
            "scene.location",
            "scene.situation",
          ],
        };
      },
    }],
  });
  await assert.rejects(
    handoffFrozenStartingPackage({
      registry,
      gameId: "game:handoff",
      analysis: analysis(),
      frozenOpening: frozen,
      createdAt: 100,
    }),
    error => error?.code === "STARTING_PACKAGE_HANDOFF_READBACK_MISMATCH",
  );
});
