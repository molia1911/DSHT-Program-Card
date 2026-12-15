import test from "node:test";
import assert from "node:assert/strict";

import {
  OPENING_HANDOFF_FIELDS,
} from "../src/services/opening-engine-handoff.mjs";
import {
  createTavernGameModeHandoffAdapter,
  tavernGameModeHandoffRequestId,
} from "../src/services/tavern-game-mode-handoff-adapter.mjs";

const SNAPSHOT_DIGEST = "sha256:" + "a".repeat(64);
const STATE_DIGEST = "sha256:" + "b".repeat(64);

function frozenOpening(overrides = {}) {
  return {
    schemaVersion: 1,
    gameId: "game-handoff",
    frozenOpeningId: "frozen-opening:test",
    frozenRevision: 1,
    snapshotDigest: SNAPSHOT_DIGEST,
    ...overrides,
  };
}

function hostProof(overrides = {}) {
  return {
    accepted: true,
    gameModeKey: "third-party:life-sim",
    engine: {
      pluginId: "third-party",
      gameMode: "life-sim",
      version: 2,
    },
    adapter: { contractVersion: 1 },
    snapshotDigest: SNAPSHOT_DIGEST,
    stateDigest: STATE_DIGEST,
    revision: 1,
    currentRevision: 1,
    slotIds: [...OPENING_HANDOFF_FIELDS],
    unsupportedFields: [],
    ...overrides,
  };
}

test("host adapter is absent without capability and uses the global request identity when present", () => {
  assert.equal(createTavernGameModeHandoffAdapter({
    tavern: {},
  }), null);
  const first = tavernGameModeHandoffRequestId({
    gameId: "game-handoff",
    frozenOpening: frozenOpening(),
  });
  const second = tavernGameModeHandoffRequestId({
    gameId: "game-handoff",
    frozenOpening: frozenOpening(),
  });
  const changed = tavernGameModeHandoffRequestId({
    gameId: "game-other",
    frozenOpening: frozenOpening(),
  });
  assert.match(first, /^program-card-handoff:[0-9a-f]{32}$/);
  assert.equal(first, second);
  assert.notEqual(first, changed);
});

test("host adapter maps the host target and preserves readback proof", async () => {
  const calls = [];
  const host = {
    async resolve(input) {
      calls.push(["resolve", input]);
      return {
        supported: true,
        reason: null,
        gameModeKey: "third-party:life-sim",
        engine: { pluginId: "third-party", gameMode: "life-sim", version: 2 },
        adapter: { contractVersion: 1 },
      };
    },
    async initialize(input) {
      calls.push(["initialize", input]);
      return hostProof();
    },
    async readback(input) {
      calls.push(["readback", input]);
      return hostProof();
    },
    reserve() {
      throw new Error("reserve should be managed by the gate");
    },
  };
  const adapter = createTavernGameModeHandoffAdapter({
    tavern: {
      capabilities: { gameModeHandoff: 1 },
      gameModeHandoff: host,
    },
  });
  const frozen = frozenOpening();
  const initialized = await adapter.initialize({
    gameId: "game-handoff",
    frozenOpening: frozen,
  });
  assert.deepEqual(initialized, {
    accepted: true,
    engine: {
      providerKey: "third-party:life-sim",
      gameMode: "life-sim",
      version: "2",
    },
    unsupportedFields: [],
  });
  assert.equal(calls[1][1].contractVersion, 1);
  assert.equal(calls[1][1].gameModeKey, "third-party:life-sim");
  assert.match(calls[1][1].requestId, /^program-card-handoff:/);
  assert.equal(
    calls[1][1].requestId,
    tavernGameModeHandoffRequestId({
      gameId: "game-handoff",
      frozenOpening: frozen,
    }),
  );
  assert.deepEqual(calls[1][1].snapshot, {
    schemaVersion: 1,
    snapshotDigest: SNAPSHOT_DIGEST,
    payload: frozen,
  });

  const readback = await adapter.readback({
    gameId: "game-handoff",
    frozenOpening: frozen,
    engine: initialized.engine,
  });
  assert.deepEqual(readback, {
    snapshotDigest: SNAPSHOT_DIGEST,
    stateDigest: STATE_DIGEST,
    slotIds: OPENING_HANDOFF_FIELDS,
    hostProof: {
      protocol: "tavern-game-mode-handoff@1",
      gameModeKey: "third-party:life-sim",
      revision: 1,
      currentRevision: 1,
      contractVersion: 1,
    },
  });
  assert.equal(calls[2][1].gameModeKey, "third-party:life-sim");
});

test("host adapter blocks fallback for an unopted target but not for the owner opening provider", async () => {
  const unsupportedHost = {
    async resolve() {
      return {
        supported: false,
        reason: "HANDOFF_UNSUPPORTED",
        gameModeKey: "third-party:life-sim",
        engine: { pluginId: "third-party", gameMode: "life-sim", version: 2 },
        adapter: null,
      };
    },
    initialize: async () => { throw new Error("not called"); },
    readback: async () => { throw new Error("not called"); },
  };
  const adapter = createTavernGameModeHandoffAdapter({
    tavern: {
      capabilities: { gameModeHandoff: 1 },
      gameModeHandoff: unsupportedHost,
    },
  });
  const blocked = await adapter.supports({
    frozenOpening: frozenOpening(),
  });
  assert.equal(blocked.supported, false);
  assert.equal(blocked.blocking, true);
  assert.match(blocked.reason, /未声明 gameModeHandoff/);

  const missingDeclaredTarget = createTavernGameModeHandoffAdapter({
    tavern: {
      capabilities: { gameModeHandoff: 1 },
      gameModeHandoff: {
        ...unsupportedHost,
        async resolve() {
          return {
            supported: false,
            reason: "NO_GAME_MODE",
            gameModeKey: "third-party:missing",
            engine: null,
            adapter: null,
          };
        },
      },
    },
  });
  const missing = await missingDeclaredTarget.supports({
    frozenOpening: frozenOpening(),
  });
  assert.equal(missing.supported, false);
  assert.equal(missing.blocking, true);
  assert.match(missing.reason, /不存在或未加载/);

  const noTarget = createTavernGameModeHandoffAdapter({
    tavern: {
      capabilities: { gameModeHandoff: 1 },
      gameModeHandoff: {
        ...unsupportedHost,
        async resolve() {
          return {
            supported: false,
            reason: "NO_GAME_MODE",
            gameModeKey: null,
            engine: null,
            adapter: null,
          };
        },
      },
    },
  });
  const unassigned = await noTarget.supports({
    frozenOpening: frozenOpening(),
  });
  assert.equal(unassigned.supported, false);
  assert.equal(unassigned.blocking, false);

  const ownOpeningHost = {
    ...unsupportedHost,
    async resolve() {
      return {
        supported: false,
        reason: "HANDOFF_UNSUPPORTED",
        gameModeKey: "dsht-program-card:opening",
        engine: { pluginId: "dsht-program-card", gameMode: "opening", version: 1 },
        adapter: null,
      };
    },
  };
  const ownAdapter = createTavernGameModeHandoffAdapter({
    tavern: {
      capabilities: { gameModeHandoff: 1 },
      gameModeHandoff: ownOpeningHost,
    },
  });
  const fallback = await ownAdapter.supports({
    frozenOpening: frozenOpening(),
  });
  assert.equal(fallback.supported, false);
  assert.equal(fallback.blocking, false);
});

test("host adapter rejects forged or mismatched readback proofs", async () => {
  const baseHost = {
    async resolve() {
      return {
        supported: true,
        reason: null,
        gameModeKey: "third-party:life-sim",
        engine: { pluginId: "third-party", gameMode: "life-sim", version: 2 },
        adapter: { contractVersion: 1 },
      };
    },
    async initialize() {
      return hostProof();
    },
    async readback() {
      return hostProof({
        engine: { pluginId: "other", gameMode: "other", version: 9 },
      });
    },
  };
  const adapter = createTavernGameModeHandoffAdapter({
    tavern: {
      capabilities: { gameModeHandoff: 1 },
      gameModeHandoff: baseHost,
    },
  });
  const frozen = frozenOpening();
  const initialized = await adapter.initialize({
    gameId: "game-handoff",
    frozenOpening: frozen,
  });
  await assert.rejects(
    () => adapter.readback({
      gameId: "game-handoff",
      frozenOpening: frozen,
      engine: initialized.engine,
    }),
    error => error?.code === "TAVERN_GAME_MODE_HANDOFF_PROOF_INVALID",
  );
});

