import test from "node:test";
import assert from "node:assert/strict";

import { createOpeningSessionLifecycleService } from "../src/services/opening-session-lifecycle-service.mjs";
import { createOpeningSessionRepository } from "../src/storage/opening-session-repository.mjs";
import { createOpeningSessionGameModeCreateAdapter } from "../src/services/game-mode-create-adapter.mjs";
import { createOpeningSessionContainerRegistrationAdvanceAdapter } from "../src/services/game-mode-container-registration-advance-adapter.mjs";

function clone(value) {
  return value === null ? null : structuredClone(value);
}

function createFakeHost() {
  let stored = null;
  let saveCalls = 0;
  const tavern = {
    async readGameData({ gameId }) {
      assert.strictEqual(this, tavern);
      assert.equal(gameId, "game-001");
      return clone(stored);
    },
    async saveGameData({ gameId, data }) {
      assert.strictEqual(this, tavern);
      assert.equal(gameId, "game-001");
      stored = clone(data);
      saveCalls += 1;
    },
  };
  return {
    tavern,
    get saveCalls() { return saveCalls; },
  };
}

function sampleCreationContext() {
  return {
    targetCard: { cardId: "card-001", path: "cards/card-001" },
    targetCardRevision: "r1",
    targetFingerprint: "sha256:" + "a".repeat(64),
    eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
    compatibilitySnapshot: {
      catalogVersion: "1.0.0",
      manifestVersion: "1.0.0",
      providerKey: "flyleaf-program:life-simulation",
      computedAt: 100,
    },
    runtimeLink: {
      gameId: "game-001",
      providerKey: "flyleaf-program:life-simulation",
      gameModeVersion: 1,
    },
  };
}

async function createPendingHarness() {
  const host = createFakeHost();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const lifecycleService = createOpeningSessionLifecycleService({
    repository,
    idFactory: () => "os-registration-001",
    clock: () => 100,
  });
  const create = createOpeningSessionGameModeCreateAdapter({
    lifecycleService,
    resolveCreationContext: async () => sampleCreationContext(),
  });
  const created = await create({ gameId: "game-001", input: null });
  return {
    host,
    lifecycleService,
    created,
    gameModeState: created.state,
    advance: createOpeningSessionContainerRegistrationAdvanceAdapter({ lifecycleService }),
  };
}

const input = { kind: "register-opening-session", schemaVersion: 1 };

test("post-create advance registers only after opening_pending is committed", async () => {
  const { host, lifecycleService, created, gameModeState, advance } = await createPendingHarness();
  assert.equal((await lifecycleService.getState({ gameId: "game-001" })).openingSession.status, "container_preparing");
  const writesBeforeHandshake = host.saveCalls;

  const result = await advance({
    gameId: "game-001",
    state: clone(gameModeState),
    input,
  });

  const registered = await lifecycleService.getState({ gameId: "game-001" });
  assert.equal(registered.openingSession.openingSessionId, created.state.openingSessionId);
  assert.equal(registered.openingSession.status, "editing");
  assert.equal(host.saveCalls, writesBeforeHandshake + 1);
  assert.deepEqual(result.state, gameModeState);
  assert.deepEqual(result.events, [{
    type: "opening-session-container-registered",
    openingSessionId: "os-registration-001",
    alreadyRegistered: false,
  }]);
});

test("repeated post-create handshake is idempotent after a lost response", async () => {
  const { host, lifecycleService, gameModeState, advance } = await createPendingHarness();
  await advance({ gameId: "game-001", state: gameModeState, input });
  const writesAfterFirst = host.saveCalls;

  const retry = await advance({ gameId: "game-001", state: gameModeState, input });

  assert.equal(retry.events[0].alreadyRegistered, true);
  assert.equal((await lifecycleService.getState({ gameId: "game-001" })).openingSession.status, "editing");
  assert.equal(host.saveCalls, writesAfterFirst);
  assert.deepEqual(retry.state, gameModeState);
});

test("browser-provided Session identity cannot replace the authoritative GameMode state identity", async () => {
  const { host, advance, gameModeState } = await createPendingHarness();
  await assert.rejects(
    advance({
      gameId: "game-001",
      state: { ...gameModeState, openingSessionId: "forged-session" },
      input,
    }),
    error => error?.code === "OPENING_SESSION_CONTAINER_MISMATCH",
  );
  assert.equal(host.saveCalls, 1);
});

test("registration refuses missing or non-null Receipt and non-pending phases", async () => {
  const { host, advance, gameModeState } = await createPendingHarness();
  const invalidStates = [
    { openingSessionId: gameModeState.openingSessionId, lifecycle: { phase: "opening_pending" } },
    { ...gameModeState, initializationReceipt: { phase: "playable" } },
    { ...gameModeState, lifecycle: { phase: "playable" } },
  ];
  for (const state of invalidStates) {
    await assert.rejects(
      advance({ gameId: "game-001", state, input }),
      error => error?.code === "GAME_MODE_CONTAINER_EVIDENCE_INVALID",
    );
  }
  assert.equal(host.saveCalls, 1);
});

test("registration rejects caller input with an extra or altered field", async () => {
  const { host, advance, gameModeState } = await createPendingHarness();
  for (const invalidInput of [
    { ...input, openingSessionId: "another-id" },
    { kind: "register-opening-session", schemaVersion: 2 },
    { kind: "initialize-opening-session", schemaVersion: 1 },
    null,
  ]) {
    await assert.rejects(
      advance({ gameId: "game-001", state: gameModeState, input: invalidInput }),
      error => error?.code === "GAME_MODE_REGISTRATION_INPUT_INVALID",
    );
  }
  assert.equal(host.saveCalls, 1);
});

test("registration callback is cancellable before the Product Owner transition", async () => {
  const { host, advance, gameModeState } = await createPendingHarness();
  const controller = new AbortController();
  controller.abort(new Error("STOPPED"));
  await assert.rejects(
    advance({ gameId: "game-001", state: gameModeState, input, signal: controller.signal }),
    /STOPPED/,
  );
  assert.equal(host.saveCalls, 1);
});

test("repeated registration after Profile selection is a no-op and preserves progress", async () => {
  const { host, lifecycleService, advance, gameModeState } = await createPendingHarness();
  await advance({ gameId: "game-001", state: gameModeState, input });
  const afterRegistration = await lifecycleService.getState({ gameId: "game-001" });
  const selected = await lifecycleService.selectProfile({
    gameId: "game-001",
    openingSessionId: gameModeState.openingSessionId,
    expectedRepositoryRevision: afterRegistration.repositoryRevision,
    profileRef: { id: "life-simulation", version: "1.0.0" },
  });
  const writesBeforeRetry = host.saveCalls;

  const retry = await advance({ gameId: "game-001", state: gameModeState, input });

  assert.equal(retry.events[0].alreadyRegistered, true);
  assert.equal(host.saveCalls, writesBeforeRetry);
  const recovered = await lifecycleService.getState({ gameId: "game-001" });
  assert.equal(recovered.openingSession.status, "editing");
  assert.deepEqual(recovered.openingSession.profileRef, selected.openingSession.profileRef);
});
