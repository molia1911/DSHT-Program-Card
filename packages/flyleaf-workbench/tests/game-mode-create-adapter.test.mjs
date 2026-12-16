import test from "node:test";
import assert from "node:assert/strict";

import { createOpeningSessionLifecycleService } from "../src/services/opening-session-lifecycle-service.mjs";
import { createOpeningSessionRepository } from "../src/storage/opening-session-repository.mjs";
import { createOpeningSessionGameModeCreateAdapter } from "../src/services/game-mode-create-adapter.mjs";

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
    get stored() { return clone(stored); },
  };
}

function sampleCreationContext() {
  return {
    targetCard: { cardId: "trusted-card-001", path: "cards/card-001" },
    targetCardRevision: "trusted-r1",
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

function createHarness({ contextResolver, idFactory } = {}) {
  const host = createFakeHost();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  let generated = 0;
  const service = createOpeningSessionLifecycleService({
    repository,
    idFactory: idFactory || (() => "os-create-" + (++generated)),
    clock: () => 100,
  });
  const resolveCreationContext = contextResolver || (async () => sampleCreationContext());
  const create = createOpeningSessionGameModeCreateAdapter({
    lifecycleService: service,
    resolveCreationContext,
  });
  return { host, repository, service, create, resolveCreationContext };
}

test("GameMode create persists container_preparing before returning opening_pending state", async () => {
  const { host, service, create } = createHarness();

  const result = await create({
    gameId: "game-001",
    input: { requestedMode: "life-simulation" },
  });

  assert.deepEqual(result.state, {
    openingSessionId: "os-create-1",
    lifecycle: { phase: "opening_pending" },
    initializationReceipt: null,
  });
  assert.deepEqual(result.events, [{
    type: "opening-session-container-prepared",
    openingSessionId: "os-create-1",
    reused: false,
  }]);
  const saved = await service.getState({ gameId: "game-001" });
  assert.equal(saved.openingSession.status, "container_preparing");
  assert.equal(saved.openingSession.openingSessionId, result.state.openingSessionId);
  assert.equal(host.saveCalls, 1);
});

test("identical GameMode create retry reuses the same Session ID and does not write again", async () => {
  let resolverCalls = 0;
  const { host, create, service } = createHarness({
    contextResolver: async () => {
      resolverCalls += 1;
      return sampleCreationContext();
    },
  });

  const first = await create({ gameId: "game-001", input: { mode: "life-simulation" } });
  const writesAfterFirst = host.saveCalls;
  const second = await create({ gameId: "game-001", input: { mode: "life-simulation" } });

  assert.equal(second.state.openingSessionId, first.state.openingSessionId);
  assert.equal(second.state.lifecycle.phase, "opening_pending");
  assert.equal(second.events[0].reused, true);
  assert.equal(host.saveCalls, writesAfterFirst);
  assert.equal(resolverCalls, 2);
  assert.equal((await service.getState({ gameId: "game-001" })).openingSession.status, "container_preparing");
});

test("GameMode create retry rejects a changed trusted creation context", async () => {
  let calls = 0;
  const { host, create } = createHarness({
    contextResolver: async () => {
      calls += 1;
      const context = sampleCreationContext();
      if (calls > 1) context.targetCardRevision = "trusted-r2";
      return context;
    },
  });

  await create({ gameId: "game-001", input: null });
  const before = host.saveCalls;
  await assert.rejects(
    create({ gameId: "game-001", input: null }),
    error => error?.code === "OPENING_SESSION_CREATE_CONFLICT",
  );
  assert.equal(host.saveCalls, before);
});

test("GameMode create uses trusted resolver context instead of caller target fields", async () => {
  let resolverInput;
  const { create, service } = createHarness({
    contextResolver: async ({ input }) => {
      resolverInput = input;
      return sampleCreationContext();
    },
  });

  const result = await create({
    gameId: "game-001",
    input: {
      targetCard: { cardId: "forged-card", cardRevision: "attacker-r99" },
      profileRef: { id: "forged-profile", version: "99.0.0" },
    },
  });

  assert.equal(result.state.openingSessionId, "os-create-1");
  assert.equal(resolverInput.targetCard.cardId, "forged-card");
  const saved = await service.getState({ gameId: "game-001" });
  assert.equal(saved.openingSession.targetCard.cardId, "trusted-card-001");
  assert.equal(saved.openingSession.targetCardRevision, "trusted-r1");
  assert.deepEqual(saved.openingSession.eligibleProfiles, [
    { id: "life-simulation", version: "1.0.0" },
  ]);
});

test("GameMode create fails without returning a pending state when Session persistence fails", async () => {
  const repository = createOpeningSessionRepository({
    tavern: {
      async readGameData({ gameId }) {
        assert.equal(gameId, "game-001");
        return null;
      },
      async saveGameData() {
        throw new Error("FAKE_PERSISTENCE_FAILED");
      },
    },
  });
  const service = createOpeningSessionLifecycleService({
    repository,
    idFactory: () => "os-create-failed",
    clock: () => 100,
  });
  const create = createOpeningSessionGameModeCreateAdapter({
    lifecycleService: service,
    resolveCreationContext: async () => sampleCreationContext(),
  });

  await assert.rejects(create({ gameId: "game-001", input: null }));
});

test("GameMode create abort after Product Owner save leaves a recoverable pending Session", async () => {
  const controller = new AbortController();
  const base = createHarness();
  const lifecycleService = {
    getState: base.service.getState.bind(base.service),
    async createContainerSession(args) {
      const result = await base.service.createContainerSession(args);
      controller.abort(new Error("HOST_CANCELLED_AFTER_OWNER_COMMIT"));
      return result;
    },
  };
  const create = createOpeningSessionGameModeCreateAdapter({
    lifecycleService,
    resolveCreationContext: async () => sampleCreationContext(),
  });

  await assert.rejects(
    create({ gameId: "game-001", input: null, signal: controller.signal }),
    /HOST_CANCELLED_AFTER_OWNER_COMMIT/,
  );

  const recovered = await base.service.getState({ gameId: "game-001" });
  assert.equal(recovered.openingSession.status, "container_preparing");
  assert.equal(recovered.openingSession.openingSessionId, "os-create-1");
  assert.equal(base.host.saveCalls, 1);
  const retried = await createHarnessWithExistingService(base.service)({
    gameId: "game-001",
    input: null,
  });
  assert.equal(retried.state.openingSessionId, "os-create-1");
  assert.equal(retried.events[0].reused, true);
  assert.equal(base.host.saveCalls, 1);
});

function createHarnessWithExistingService(service) {
  return createOpeningSessionGameModeCreateAdapter({
    lifecycleService: service,
    resolveCreationContext: async () => sampleCreationContext(),
  });
}

test("GameMode create fails closed instead of resetting an already registered editing Session", async () => {
  const { host, service, create } = createHarness();

  const first = await create({ gameId: "game-001", input: null });
  const pending = await service.getState({ gameId: "game-001" });
  await service.markContainerRegistered({
    gameId: "game-001",
    openingSessionId: first.state.openingSessionId,
    expectedRepositoryRevision: pending.repositoryRevision,
    gameModeState: {
      openingSessionId: first.state.openingSessionId,
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
  });
  const writesBeforeRetry = host.saveCalls;

  await assert.rejects(
    create({ gameId: "game-001", input: null }),
    error => error?.code === "OPENING_SESSION_CREATE_RESULT_INVALID",
  );
  assert.equal(host.saveCalls, writesBeforeRetry);
  assert.equal(
    (await service.getState({ gameId: "game-001" })).openingSession.status,
    "editing",
  );
});

test("GameMode create validates dependencies and callback gameId", async () => {
  const { service } = createHarness();
  assert.throws(
    () => createOpeningSessionGameModeCreateAdapter({ lifecycleService: service }),
    /resolveCreationContext/,
  );
  const create = createOpeningSessionGameModeCreateAdapter({
    lifecycleService: service,
    resolveCreationContext: async () => sampleCreationContext(),
  });
  await assert.rejects(
    create({ gameId: "", input: null }),
    error => error?.code === "INVALID_GAME_ID",
  );
});
