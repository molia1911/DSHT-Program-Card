import test from "node:test";
import assert from "node:assert/strict";

import { createOpeningSessionRepository } from "../src/storage/opening-session-repository.mjs";
import { createOpeningSessionLifecycleService } from "../src/services/opening-session-lifecycle-service.mjs";

function clone(value) {
  return value === null ? null : structuredClone(value);
}

function createFakeTavern() {
  let stored = null;
  let saveCalls = 0;
  let failAfterWriteOnce = false;
  let failReadAfterWriteOnce = false;

  const tavern = {
    async readGameData({ gameId }) {
      assert.strictEqual(this, tavern);
      assert.equal(gameId, "game-001");
      if (failReadAfterWriteOnce) {
        failReadAfterWriteOnce = false;
        throw new Error("FAKE_READBACK_UNAVAILABLE");
      }
      return clone(stored);
    },
    async saveGameData({ gameId, data }) {
      assert.strictEqual(this, tavern);
      assert.equal(gameId, "game-001");
      stored = clone(data);
      saveCalls += 1;
      if (failAfterWriteOnce) {
        failAfterWriteOnce = false;
        failReadAfterWriteOnce = true;
        throw new Error("FAKE_RESPONSE_LOST_AFTER_COMMIT");
      }
    },
  };

  return {
    tavern,
    get stored() { return clone(stored); },
    get saveCalls() { return saveCalls; },
    simulateUnknownWriteOutcome() {
      failAfterWriteOnce = true;
    },
  };
}

function sampleContainerCreationContext() {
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

function createService(host = createFakeTavern(), options = {}) {
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const generatedIds = ["os-001", "init-001", "dsh-action-001"];
  let generatedIndex = 0;
  const defaultIdFactory = () => generatedIds[generatedIndex++] ?? "test-generated-" + generatedIndex;
  return {
    host,
    repository,
    service: createOpeningSessionLifecycleService({
      repository,
      idFactory: defaultIdFactory,
      ...options,
    }),
  };
}

async function createContainerAndRegister(service, context = sampleContainerCreationContext()) {
  const created = await service.createContainerSession({
    gameId: "game-001",
    expectedRepositoryRevision: 0,
    ...context,
  });
  const registered = await service.markContainerRegistered({
    gameId: "game-001",
    openingSessionId: created.state.openingSession.openingSessionId,
    expectedRepositoryRevision: created.state.repositoryRevision,
    gameModeState: {
      openingSessionId: created.state.openingSession.openingSessionId,
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
  });
  return { created, registered };
}

async function createSessionWithSelectedProfile(service) {
  const { registered } = await createContainerAndRegister(service);
  return service.selectProfile({
    gameId: "game-001",
    openingSessionId: registered.state.openingSession.openingSessionId,
    expectedRepositoryRevision: registered.state.repositoryRevision,
    profileRef: { id: "life-simulation", version: "1.0.0" },
  });
}

async function createReadySession(service) {
  const selected = await createSessionWithSelectedProfile(service);
  const openingSessionId = selected.openingSession.openingSessionId;
  const draft = await service.saveDraft({
    gameId: "game-001",
    openingSessionId,
    expectedRepositoryRevision: selected.repositoryRevision,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001" },
  });
  const frozen = await service.freezeSnapshot({
    gameId: "game-001",
    openingSessionId,
    expectedRepositoryRevision: draft.repositoryRevision,
    expectedResolvedRevision: 0,
    snapshot: {
      resolvedSnapshotId: "roc-001",
      sourceDraft: { draftId: "draft-001", draftRevision: 1 },
      resolverVersion: 1,
      resolvedDigest: "sha256:" + "a".repeat(64),
      status: "frozen",
      confirmedAt: 200,
    },
  });
  return { ...frozen, openingSessionId };
}

async function createSubmittingAttempt(service) {
  const ready = await createReadySession(service);
  const prepared = await service.prepareInitialization({
    gameId: "game-001",
    openingSessionId: ready.openingSessionId,
    expectedRepositoryRevision: ready.repositoryRevision,
  });
  const submitting = await service.markInitializationSubmitting({
    gameId: "game-001",
    openingSessionId: ready.openingSessionId,
    expectedRepositoryRevision: prepared.state.repositoryRevision,
    initializationRequestId: prepared.request.initializationRequestId,
  });
  return { ready, prepared, submitting, openingSessionId: ready.openingSessionId };
}

function successfulResolvedConfiguration(request) {
  return {
    openingSession: {
      openingSessionId: request.openingSessionId,
      draftId: request.draftId,
      draftRevision: request.draftRevision,
    },
    target: {
      cardId: "card-001",
      cardRevision: "r1",
      runtime: {
        kind: "dsh-game-mode",
        providerKey: "flyleaf-program:life-simulation",
        gameModeVersion: 1,
        adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
      },
    },
    profile: { id: "life-simulation", version: "1.0.0" },
    modules: {
      enabled: ["world-state", "character-state"],
      data: { "world-state": {}, "character-state": {} },
    },
    entities: {
      instantiate: [{
        localId: "player-character",
        kind: "person",
        schemaVersion: 1,
        data: {},
      }],
      referenceOnly: [{
        localId: "mentioned-person",
        kind: "person",
        schemaVersion: 1,
        data: {},
      }],
    },
  };
}

function successfulInitializationEvidence(request, overrides = {}) {
  const receipt = {
    schemaVersion: 1,
    phase: "playable",
    openingSessionId: request.openingSessionId,
    target: { cardId: "card-001", cardRevision: "r1" },
    provider: {
      providerKey: "flyleaf-program:life-simulation",
      gameModeVersion: 1,
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
    profile: { id: "life-simulation", version: "1.0.0" },
    initialization: {
      initializationRequestId: request.initializationRequestId,
      gameModeActionId: request.gameModeActionId,
      resolvedSnapshotId: request.resolvedSnapshotId,
      resolvedRevision: request.resolvedRevision,
      draftId: request.draftId,
      draftRevision: request.draftRevision,
      resolverVersion: request.resolverVersion,
      resolvedDigest: request.resolvedDigest,
    },
    enabledModules: ["world-state", "character-state"],
    entityBindings: [{
      localId: "player-character",
      runtimeEntityId: "runtime-person-001",
      kind: "person",
    }],
    initializedAt: 500,
  };
  return {
    gameModeState: {
      openingSessionId: request.openingSessionId,
      lifecycle: { phase: "playable" },
      initializationReceipt: receipt,
    },
    resolvedConfiguration: successfulResolvedConfiguration(request),
    runtimeEntityRegistry: {
      "runtime-person-001": { kind: "person" },
    },
    ...overrides,
  };
}

test("createContainerSession persists a pristine container_preparing Session before GameMode registration", async () => {
  let generated = 0;
  const { host, service } = createService(undefined, {
    idFactory: () => "os-container-" + (++generated),
    clock: () => 100,
  });
  const result = await service.createContainerSession({
    gameId: "game-001",
    expectedRepositoryRevision: 0,
    ...sampleContainerCreationContext(),
  });

  assert.equal(result.created, true);
  assert.equal(result.reused, false);
  assert.equal(result.state.repositoryRevision, 1);
  assert.equal(result.state.openingSession.openingSessionId, "os-container-1");
  assert.equal(result.state.openingSession.status, "container_preparing");
  assert.equal(result.state.openingSession.profileRef, null);
  assert.equal(result.state.openingSession.draftRef, null);
  assert.equal(result.state.openingSession.resolvedRef, null);
  assert.equal(result.state.draft, null);
  assert.equal(result.state.resolvedSnapshot, null);
  assert.equal(host.saveCalls, 1);
});

test("createContainerSession reuses the same pending Session on an identical create retry", async () => {
  let generated = 0;
  const { host, service } = createService(undefined, {
    idFactory: () => "os-container-" + (++generated),
    clock: () => 100,
  });
  const context = sampleContainerCreationContext();
  const first = await service.createContainerSession({
    gameId: "game-001",
    expectedRepositoryRevision: 0,
    ...context,
  });
  // The original expected revision is now stale, and the compatibility
  // snapshot's diagnostic timestamp changed during recomputation. Neither
  // difference should create a second Session or change its immutable IDs.
  const retriedContext = structuredClone(context);
  retriedContext.compatibilitySnapshot.computedAt = 999;
  const second = await service.createContainerSession({
    gameId: "game-001",
    expectedRepositoryRevision: 0,
    ...retriedContext,
  });

  assert.equal(first.state.openingSession.openingSessionId, second.state.openingSession.openingSessionId);
  assert.equal(second.created, false);
  assert.equal(second.reused, true);
  assert.equal(generated, 1);
  assert.equal(host.saveCalls, 1);
});

test("concurrent identical GameMode create calls converge on one persisted Session", async () => {
  const { host, service } = createService(undefined, {
    idFactory: (() => {
      let generated = 0;
      return () => "os-race-" + (++generated);
    })(),
    clock: () => 100,
  });
  const context = sampleContainerCreationContext();

  const [left, right] = await Promise.all([
    service.createContainerSession({
      gameId: "game-001",
      expectedRepositoryRevision: 0,
      ...context,
    }),
    service.createContainerSession({
      gameId: "game-001",
      expectedRepositoryRevision: 0,
      ...context,
    }),
  ]);

  assert.equal(left.state.openingSession.openingSessionId, right.state.openingSession.openingSessionId);
  assert.equal([left, right].filter(result => result.created).length, 1);
  assert.equal([left, right].filter(result => result.reused).length, 1);
  assert.equal(host.saveCalls, 1);
});

test("createContainerSession refuses to replace a pending Session with a different creation context", async () => {
  const { host, service } = createService(undefined, {
    idFactory: () => "os-container-1",
    clock: () => 100,
  });
  const first = await service.createContainerSession({
    gameId: "game-001",
    expectedRepositoryRevision: 0,
    ...sampleContainerCreationContext(),
  });
  const changedContext = sampleContainerCreationContext();
  changedContext.targetCardRevision = "r2";

  await assert.rejects(
    service.createContainerSession({
      gameId: "game-001",
      expectedRepositoryRevision: first.state.repositoryRevision,
      ...changedContext,
    }),
    error => error?.code === "OPENING_SESSION_CREATE_CONFLICT",
  );
  assert.equal(host.saveCalls, 1);
});

test("markContainerRegistered moves only the matching pending Session to editing", async () => {
  const { host, service } = createService(undefined, {
    idFactory: () => "os-container-1",
    clock: () => 100,
  });
  const pending = await service.createContainerSession({
    gameId: "game-001",
    expectedRepositoryRevision: 0,
    ...sampleContainerCreationContext(),
  });
  const registered = await service.markContainerRegistered({
    gameId: "game-001",
    openingSessionId: "os-container-1",
    expectedRepositoryRevision: pending.state.repositoryRevision,
    gameModeState: {
      openingSessionId: "os-container-1",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
  });

  assert.equal(registered.registered, true);
  assert.equal(registered.state.repositoryRevision, pending.state.repositoryRevision + 1);
  assert.equal(registered.state.openingSession.status, "editing");
  assert.equal(registered.state.draft, null);
  assert.equal(registered.state.resolvedSnapshot, null);
  assert.equal(host.saveCalls, 2);
});

test("markContainerRegistered requires explicit matching pending GameMode evidence", async () => {
  const { host, service } = createService(undefined, {
    idFactory: () => "os-container-1",
    clock: () => 100,
  });
  const pending = await service.createContainerSession({
    gameId: "game-001",
    expectedRepositoryRevision: 0,
    ...sampleContainerCreationContext(),
  });
  const invalidEvidence = [
    {
      openingSessionId: "os-other",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
    {
      openingSessionId: "os-container-1",
      lifecycle: { phase: "playable" },
      initializationReceipt: null,
    },
    {
      openingSessionId: "os-container-1",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: { phase: "playable" },
    },
    {
      openingSessionId: "os-container-1",
      lifecycle: { phase: "opening_pending" },
    },
  ];
  for (const gameModeState of invalidEvidence) {
    await assert.rejects(
      service.markContainerRegistered({
        gameId: "game-001",
        openingSessionId: "os-container-1",
        expectedRepositoryRevision: pending.state.repositoryRevision,
        gameModeState,
      }),
      error => error?.code === "GAME_MODE_CONTAINER_EVIDENCE_INVALID",
    );
  }
  assert.equal(host.saveCalls, 1);
});

test("markContainerRegistered and repeated create are idempotent after initial registration", async () => {
  let generated = 0;
  const { host, service } = createService(undefined, {
    idFactory: () => "os-container-" + (++generated),
    clock: () => 100,
  });
  const context = sampleContainerCreationContext();
  const pending = await service.createContainerSession({
    gameId: "game-001",
    expectedRepositoryRevision: 0,
    ...context,
  });
  const gameModeState = {
    openingSessionId: "os-container-1",
    lifecycle: { phase: "opening_pending" },
    initializationReceipt: null,
  };
  const first = await service.markContainerRegistered({
    gameId: "game-001",
    openingSessionId: "os-container-1",
    expectedRepositoryRevision: pending.state.repositoryRevision,
    gameModeState,
  });
  const writesAfterRegistration = host.saveCalls;

  const second = await service.markContainerRegistered({
    gameId: "game-001",
    openingSessionId: "os-container-1",
    expectedRepositoryRevision: first.state.repositoryRevision,
    gameModeState,
  });
  const retriedCreate = await service.createContainerSession({
    gameId: "game-001",
    expectedRepositoryRevision: second.state.repositoryRevision,
    ...context,
  });

  assert.equal(second.registered, false);
  assert.equal(retriedCreate.reused, true);
  assert.equal(retriedCreate.state.openingSession.openingSessionId, "os-container-1");
  assert.equal(generated, 1);
  assert.equal(host.saveCalls, writesAfterRegistration);
});

test("getState reads an empty Opening Session without persisting defaults", async () => {
  const { host, service } = createService();

  const state = await service.getState({ gameId: "game-001" });

  assert.deepEqual(state, {
    repositoryRevision: 0,
    resolvedRevisionCounter: 0,
    openingSession: null,
    draft: null,
    resolvedSnapshot: null,
  });
  assert.equal(host.saveCalls, 0);
});

test("getState returns a detached view and cannot mutate Repository data", async () => {
  const { service } = createService();
  await createSessionWithSelectedProfile(service);

  const first = await service.getState({ gameId: "game-001" });
  first.openingSession.targetCard.cardId = "tampered";
  const second = await service.getState({ gameId: "game-001" });

  assert.equal(second.openingSession.targetCard.cardId, "card-001");
});

test("createContainerSession rejects an invalid Profile candidate before allocating an ID or persisting", async () => {
  let generated = 0;
  const { host, service } = createService(undefined, {
    idFactory: () => {
      generated += 1;
      return "must-not-be-used";
    },
  });
  const context = sampleContainerCreationContext();
  context.eligibleProfiles = [];

  await assert.rejects(
    service.createContainerSession({
      gameId: "game-001",
      expectedRepositoryRevision: 0,
      ...context,
    }),
    error => error?.code === "NO_ELIGIBLE_PROFILES",
  );
  assert.equal(generated, 0);
  assert.equal(host.saveCalls, 0);
});

test("legacy direct Session creation is not exposed", () => {
  const { service } = createService();
  assert.equal("createSession" in service, false);
});

test("selectProfile stores the exact eligible Profile before Draft creation", async () => {
  const { host, service } = createService();
  const { registered } = await createContainerAndRegister(service);

  const selected = await service.selectProfile({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: registered.state.repositoryRevision,
    profileRef: { id: "life-simulation", version: "1.0.0" },
  });

  assert.equal(selected.repositoryRevision, 3);
  assert.deepEqual(selected.openingSession.profileRef, {
    id: "life-simulation",
    version: "1.0.0",
  });
  assert.equal(selected.draft, null);
  assert.equal(host.saveCalls, 3);
});

test("selectProfile rejects a Profile that is not an exact eligible candidate", async () => {
  const { host, service } = createService();
  const { registered } = await createContainerAndRegister(service);

  await assert.rejects(
    service.selectProfile({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: registered.state.repositoryRevision,
      profileRef: { id: "life-simulation", version: "2.0.0" },
    }),
    error => error?.code === "PROFILE_NOT_ELIGIBLE",
  );
  assert.equal(host.saveCalls, 2);
});

test("selectProfile cannot change after a Draft has been created", async () => {
  const { host, service } = createService();
  await createSessionWithSelectedProfile(service);
  await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001" },
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.selectProfile({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 4,
      profileRef: { id: "life-simulation", version: "1.0.0" },
    }),
    error => error?.code === "PROFILE_SELECTION_LOCKED",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("saveDraft requires Profile selection before creating a Draft", async () => {
  const { host, service } = createService();
  const { registered } = await createContainerAndRegister(service);

  await assert.rejects(
    service.saveDraft({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: registered.state.repositoryRevision,
      expectedDraftRevision: null,
      draft: { draftId: "draft-001" },
    }),
    error => error?.code === "PROFILE_NOT_SELECTED",
  );
  assert.equal(host.saveCalls, 2);
});

test("saveDraft binds the selected Profile and rejects a conflicting Draft Profile", async () => {
  const { host, service } = createService();
  await createSessionWithSelectedProfile(service);

  await assert.rejects(
    service.saveDraft({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 3,
      expectedDraftRevision: null,
      draft: {
        draftId: "draft-001",
        profileRef: { id: "life-simulation", version: "2.0.0" },
      },
    }),
    error => error?.code === "DRAFT_PROFILE_MISMATCH",
  );
  assert.equal(host.saveCalls, 3);
});

test("saveDraft creates the first Draft and synchronizes the Session reference", async () => {
  const { service } = createService();
  await createSessionWithSelectedProfile(service);

  const state = await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: {
      draftId: "draft-001",
      openingSessionId: "os-001",
      revision: 0,
      profileRef: { id: "life-simulation", version: "1.0.0" },
      customData: { note: "first" },
    },
  });

  assert.equal(state.repositoryRevision, 4);
  assert.equal(state.draft.revision, 1);
  assert.deepEqual(state.openingSession.draftRef, { draftId: "draft-001", revision: 1 });
});

test("saveDraft updates the same Draft ID and increments only the Draft revision", async () => {
  const { service } = createService();
  await createSessionWithSelectedProfile(service);
  await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001", customData: { note: "first" } },
  });

  const state = await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 4,
    expectedDraftRevision: 1,
    draft: { draftId: "draft-001", customData: { note: "updated" } },
  });

  assert.equal(state.repositoryRevision, 5);
  assert.equal(state.draft.revision, 2);
  assert.equal(state.draft.customData.note, "updated");
  assert.deepEqual(state.openingSession.draftRef, { draftId: "draft-001", revision: 2 });
});

test("saveDraft rejects replacing the Draft ID without writing", async () => {
  const { host, service } = createService();
  await createSessionWithSelectedProfile(service);
  await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001" },
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.saveDraft({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 4,
      expectedDraftRevision: 1,
      draft: { draftId: "draft-replaced" },
    }),
    error => error?.code === "DRAFT_ID_IMMUTABLE",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("saveDraft cannot bypass the frozen Snapshot edit barrier", async () => {
  const { host, repository, service } = createService();
  await createSessionWithSelectedProfile(service);
  await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001" },
  });
  await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 4,
    expectedOpeningSessionId: "os-001",
    resolvedWrite: { mode: "freeze", expectedRevision: 0 },
    change(record) {
      record.resolvedSnapshot = {
        resolvedSnapshotId: "roc-001",
        resolvedRevision: 0,
        sourceDraft: { draftId: "draft-001", draftRevision: 1 },
        resolverVersion: 1,
        resolvedDigest: "sha256:" + "a".repeat(64),
        status: "frozen",
        confirmedAt: 200,
      };
    },
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.saveDraft({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 5,
      expectedDraftRevision: 1,
      draft: { draftId: "draft-001", customData: { note: "not allowed" } },
    }),
    error => error?.code === "DRAFT_FROZEN",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("saveDraft rejects a Draft tagged for a different Session", async () => {
  const { host, service } = createService();
  await createSessionWithSelectedProfile(service);

  await assert.rejects(
    service.saveDraft({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 3,
      expectedDraftRevision: null,
      draft: { draftId: "draft-001", openingSessionId: "os-other" },
    }),
    error => error?.code === "DRAFT_SESSION_MISMATCH",
  );
  assert.equal(host.saveCalls, 3);
});

test("freezeSnapshot freezes only the currently saved Draft revision", async () => {
  const { service } = createService();
  await createSessionWithSelectedProfile(service);
  await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001" },
  });

  const state = await service.freezeSnapshot({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 4,
    expectedResolvedRevision: 0,
    snapshot: {
      resolvedSnapshotId: "roc-001",
      sourceDraft: { draftId: "draft-001", draftRevision: 1 },
      resolverVersion: 1,
      resolvedDigest: "sha256:" + "a".repeat(64),
      status: "frozen",
      confirmedAt: 200,
    },
  });

  assert.equal(state.repositoryRevision, 5);
  assert.equal(state.resolvedRevisionCounter, 1);
  assert.equal(state.resolvedSnapshot.resolvedRevision, 1);
  assert.equal(state.openingSession.status, "ready");
  assert.deepEqual(state.openingSession.resolvedRef.sourceDraft, {
    draftId: "draft-001",
    draftRevision: 1,
  });
});

test("freezeSnapshot rejects a Snapshot derived from a stale Draft revision", async () => {
  const { host, service } = createService();
  await createSessionWithSelectedProfile(service);
  await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001" },
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.freezeSnapshot({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 4,
      expectedResolvedRevision: 0,
      snapshot: {
        resolvedSnapshotId: "roc-001",
        sourceDraft: { draftId: "draft-001", draftRevision: 2 },
        resolverVersion: 1,
        resolvedDigest: "sha256:" + "a".repeat(64),
        status: "frozen",
        confirmedAt: 200,
      },
    }),
    error => error?.code === "RESOLVED_SOURCE_DRAFT_MISMATCH",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("freezeSnapshot rejects incomplete metadata before Repository write", async () => {
  const { host, service } = createService();
  await createSessionWithSelectedProfile(service);
  await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001" },
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.freezeSnapshot({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 4,
      expectedResolvedRevision: 0,
      snapshot: { resolvedSnapshotId: "roc-001" },
    }),
    error => error?.code === "INVALID_RESOLVED_SOURCE_DRAFT",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("freezeSnapshot cannot replace an already frozen Snapshot", async () => {
  const { host, service } = createService();
  await createSessionWithSelectedProfile(service);
  await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001" },
  });
  const snapshot = {
    resolvedSnapshotId: "roc-001",
    sourceDraft: { draftId: "draft-001", draftRevision: 1 },
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "a".repeat(64),
    status: "frozen",
    confirmedAt: 200,
  };
  await service.freezeSnapshot({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 4,
    expectedResolvedRevision: 0,
    snapshot,
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.freezeSnapshot({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 5,
      expectedResolvedRevision: 1,
      snapshot: { ...snapshot, resolvedSnapshotId: "roc-002" },
    }),
    error => error?.code === "OPENING_SESSION_NOT_EDITING",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("getState resolves a prior unknown Draft write without replaying it", async () => {
  const { host, service } = createService();
  await createSessionWithSelectedProfile(service);
  host.simulateUnknownWriteOutcome();

  await assert.rejects(
    service.saveDraft({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 3,
      expectedDraftRevision: null,
      draft: { draftId: "draft-001", customData: { note: "committed-before-response-loss" } },
    }),
    error => error?.code === "WRITE_OUTCOME_UNKNOWN",
  );
  const writesAfterUnknownOutcome = host.saveCalls;

  const recovered = await service.getState({ gameId: "game-001" });

  assert.equal(recovered.repositoryRevision, 4);
  assert.equal(recovered.draft.revision, 1);
  assert.equal(recovered.draft.customData.note, "committed-before-response-loss");
  assert.equal(host.saveCalls, writesAfterUnknownOutcome);
});

test("saveDraft rejects edits after the Session has left editing status", async () => {
  const { host, repository, service } = createService();
  const { registered } = await createContainerAndRegister(service);
  await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: registered.state.repositoryRevision,
    expectedOpeningSessionId: "os-001",
    change(record) {
      record.openingSession.status = "runtime_linked";
    },
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.saveDraft({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: registered.state.repositoryRevision + 1,
      expectedDraftRevision: null,
      draft: { draftId: "draft-001" },
    }),
    error => error?.code === "OPENING_SESSION_NOT_EDITING",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("freezeSnapshot refuses to freeze when the Session is not editing", async () => {
  const { host, repository, service } = createService();
  await createSessionWithSelectedProfile(service);
  await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001" },
  });
  await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 4,
    expectedOpeningSessionId: "os-001",
    change(record) {
      record.openingSession.status = "initialization_failed";
    },
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.freezeSnapshot({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 5,
      expectedResolvedRevision: 0,
      snapshot: {
        resolvedSnapshotId: "roc-001",
        sourceDraft: { draftId: "draft-001", draftRevision: 1 },
        resolverVersion: 1,
        resolvedDigest: "sha256:" + "a".repeat(64),
        status: "frozen",
        confirmedAt: 200,
      },
    }),
    error => error?.code === "OPENING_SESSION_NOT_EDITING",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("getState fails closed when a persisted Draft Profile differs from the Session selection", async () => {
  const { host, repository, service } = createService();
  await createSessionWithSelectedProfile(service);
  await service.saveDraft({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: { draftId: "draft-001" },
  });
  await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 4,
    expectedOpeningSessionId: "os-001",
    draftWrite: { expectedRevision: 1 },
    change(record) {
      record.draft.profileRef.version = "2.0.0";
    },
  });
  const writesBeforeRead = host.saveCalls;

  await assert.rejects(
    service.getState({ gameId: "game-001" }),
    error => error?.code === "DRAFT_PROFILE_MISMATCH",
  );
  assert.equal(host.saveCalls, writesBeforeRead);
});

test("getState fails closed when a persisted Session Profile is no longer eligible", async () => {
  const { host, repository, service } = createService();
  await createSessionWithSelectedProfile(service);
  await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 3,
    expectedOpeningSessionId: "os-001",
    change(record) {
      record.openingSession.profileRef.version = "2.0.0";
    },
  });
  const writesBeforeRead = host.saveCalls;

  await assert.rejects(
    service.getState({ gameId: "game-001" }),
    error => error?.code === "PROFILE_NOT_ELIGIBLE",
  );
  assert.equal(host.saveCalls, writesBeforeRead);
});

test("prepareInitialization persists a schema-shaped Request with stable server IDs", async () => {
  const ids = ["os-001", "init-001", "dsh-action-001"];
  let index = 0;
  const { service } = createService(undefined, {
    idFactory: () => ids[index++],
    clock: () => 300,
  });
  const ready = await createReadySession(service);

  const prepared = await service.prepareInitialization({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: ready.repositoryRevision,
  });

  assert.deepEqual(prepared.request, {
    kind: "initialize-opening-session",
    schemaVersion: 1,
    openingSessionId: "os-001",
    initializationRequestId: "init-001",
    gameModeActionId: "dsh-action-001",
    resolvedSnapshotId: "roc-001",
    resolvedRevision: 1,
    draftId: "draft-001",
    draftRevision: 1,
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "a".repeat(64),
  });
  assert.equal(prepared.state.repositoryRevision, ready.repositoryRevision + 1);
  assert.equal(prepared.state.openingSession.status, "initializing");
  assert.equal(prepared.state.openingSession.initializationAttempt.status, "prepared");
  assert.equal(prepared.state.openingSession.initializationAttempt.preparedAt, 300);
});

test("prepareInitialization rejects a Session that is not ready", async () => {
  const { host, service } = createService();
  await createSessionWithSelectedProfile(service);

  await assert.rejects(
    service.prepareInitialization({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: 3,
    }),
    error => error?.code === "OPENING_SESSION_NOT_READY",
  );
  assert.equal(host.saveCalls, 3);
});

test("prepareInitialization cannot replace an existing attempt", async () => {
  const ids = ["os-001", "init-001", "dsh-action-001", "init-002", "dsh-action-002"];
  let index = 0;
  const { host, service } = createService(undefined, {
    idFactory: () => ids[index++],
    clock: () => 300,
  });
  const ready = await createReadySession(service);
  const prepared = await service.prepareInitialization({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: ready.repositoryRevision,
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.prepareInitialization({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: prepared.state.repositoryRevision,
    }),
    error => error?.code === "INITIALIZATION_ATTEMPT_ALREADY_EXISTS",
  );
  assert.equal(index, 3);
  assert.equal(host.saveCalls, beforeCalls);
});

test("markInitializationSubmitting persists the dispatch intent and reuses the same Request IDs", async () => {
  const ids = ["os-001", "init-001", "dsh-action-001"];
  let index = 0;
  const { service } = createService(undefined, {
    idFactory: () => ids[index++],
    clock: () => 300,
  });
  const ready = await createReadySession(service);
  const prepared = await service.prepareInitialization({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: ready.repositoryRevision,
  });

  const submitting = await service.markInitializationSubmitting({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: prepared.state.repositoryRevision,
    initializationRequestId: prepared.request.initializationRequestId,
  });

  assert.deepEqual(submitting.request, prepared.request);
  assert.equal(submitting.state.openingSession.status, "initializing");
  assert.equal(submitting.state.openingSession.initializationAttempt.status, "submitting");
  assert.equal(submitting.state.openingSession.initializationAttempt.gameModeActionId, "dsh-action-001");
});

test("markInitializationSubmitting rejects a different Request ID without writing", async () => {
  const { host, service } = createService(undefined, {
    idFactory: (() => {
      const ids = ["os-001", "init-001", "dsh-action-001"];
      let index = 0;
      return () => ids[index++];
    })(),
    clock: () => 300,
  });
  const ready = await createReadySession(service);
  const prepared = await service.prepareInitialization({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: ready.repositoryRevision,
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.markInitializationSubmitting({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: prepared.state.repositoryRevision,
      initializationRequestId: "another-request",
    }),
    error => error?.code === "INITIALIZATION_ATTEMPT_NOT_PREPARED",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("markInitializationOutcomeUnknown preserves the original Request IDs without declaring failure", async () => {
  const ids = ["os-001", "init-001", "dsh-action-001"];
  let index = 0;
  const { service } = createService(undefined, {
    idFactory: () => ids[index++],
    clock: () => 300,
  });
  const ready = await createReadySession(service);
  const prepared = await service.prepareInitialization({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: ready.repositoryRevision,
  });
  const submitting = await service.markInitializationSubmitting({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: prepared.state.repositoryRevision,
    initializationRequestId: prepared.request.initializationRequestId,
  });

  const unknown = await service.markInitializationOutcomeUnknown({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: submitting.state.repositoryRevision,
    initializationRequestId: prepared.request.initializationRequestId,
  });

  assert.deepEqual(unknown.request, prepared.request);
  assert.equal(unknown.state.openingSession.status, "initializing");
  assert.equal(unknown.state.openingSession.initializationAttempt.status, "outcome_unknown");
  assert.equal(unknown.state.openingSession.initializationAttempt.gameModeActionId, "dsh-action-001");
  assert.equal(unknown.state.openingSession.initializationAttempt.initializationRequestId, "init-001");
  assert.equal(unknown.state.openingSession.initializationAttempt.updatedAt, 300);
});

test("markInitializationOutcomeUnknown rejects an attempt not yet marked submitting", async () => {
  const ids = ["os-001", "init-001", "dsh-action-001"];
  let index = 0;
  const { host, service } = createService(undefined, {
    idFactory: () => ids[index++],
    clock: () => 300,
  });
  const ready = await createReadySession(service);
  const prepared = await service.prepareInitialization({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: ready.repositoryRevision,
  });
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.markInitializationOutcomeUnknown({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: prepared.state.repositoryRevision,
      initializationRequestId: prepared.request.initializationRequestId,
    }),
    error => error?.code === "INITIALIZATION_ATTEMPT_NOT_SUBMITTING",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("markInitializationRejected records only a deterministic failure against authoritative pending state", async () => {
  const { host, service } = createService(undefined, { clock: () => 500 });
  const { submitting } = await createSubmittingAttempt(service);

  const rejected = await service.markInitializationRejected({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: submitting.state.repositoryRevision,
    initializationRequestId: submitting.request.initializationRequestId,
    gameModeState: {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
    rejectionCode: "RESOLVED_DIGEST_MISMATCH",
  });

  assert.deepEqual(rejected.request, submitting.request);
  assert.equal(rejected.state.openingSession.status, "initialization_failed");
  assert.equal(rejected.state.openingSession.initializationAttempt.status, "rejected");
  assert.equal(rejected.state.openingSession.initializationAttempt.rejectionCode, "RESOLVED_DIGEST_MISMATCH");
  assert.equal(rejected.state.openingSession.initializationAttempt.rejectedAt, 500);
  assert.ok(rejected.state.draft);
  assert.equal(rejected.state.resolvedSnapshot.status, "frozen");
  assert.ok(host.saveCalls > 0);
});

test("markInitializationRejected refuses to infer failure from playable or mismatched GameMode evidence", async () => {
  const { host, service } = createService();
  const { submitting } = await createSubmittingAttempt(service);
  const beforeCalls = host.saveCalls;

  for (const gameModeState of [
    {
      openingSessionId: "os-001",
      lifecycle: { phase: "playable" },
      initializationReceipt: { phase: "playable" },
    },
    {
      openingSessionId: "os-other",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
    {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: { phase: "playable" },
    },
    {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
    },
  ]) {
    await assert.rejects(
      service.markInitializationRejected({
        gameId: "game-001",
        openingSessionId: "os-001",
        expectedRepositoryRevision: submitting.state.repositoryRevision,
        initializationRequestId: submitting.request.initializationRequestId,
        gameModeState,
        rejectionCode: "RESOLVED_DIGEST_MISMATCH",
      }),
      error => error?.code === "GAME_MODE_REJECTION_EVIDENCE_INVALID",
    );
  }
  assert.equal(host.saveCalls, beforeCalls);
});

test("markInitializationRejected rejects non-deterministic errors and prepared attempts", async () => {
  const { host, service } = createService();
  const ready = await createReadySession(service);
  const prepared = await service.prepareInitialization({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: ready.repositoryRevision,
  });
  const evidence = {
    openingSessionId: "os-001",
    lifecycle: { phase: "opening_pending" },
    initializationReceipt: null,
  };
  const beforeCalls = host.saveCalls;

  await assert.rejects(
    service.markInitializationRejected({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: prepared.state.repositoryRevision,
      initializationRequestId: prepared.request.initializationRequestId,
      gameModeState: evidence,
      rejectionCode: "NETWORK_TIMEOUT",
    }),
    error => error?.code === "NON_DETERMINISTIC_REJECTION_CODE",
  );
  await assert.rejects(
    service.markInitializationRejected({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: prepared.state.repositoryRevision,
      initializationRequestId: prepared.request.initializationRequestId,
      gameModeState: evidence,
      rejectionCode: "RESOLVED_DIGEST_MISMATCH",
    }),
    error => error?.code === "INITIALIZATION_ATTEMPT_NOT_REJECTABLE",
  );
  assert.equal(host.saveCalls, beforeCalls);
});

test("markInitializationRejected can resolve outcome_unknown only after authoritative pending state check", async () => {
  const { service } = createService();
  const { submitting } = await createSubmittingAttempt(service);
  const unknown = await service.markInitializationOutcomeUnknown({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: submitting.state.repositoryRevision,
    initializationRequestId: submitting.request.initializationRequestId,
  });

  const rejected = await service.markInitializationRejected({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: unknown.state.repositoryRevision,
    initializationRequestId: unknown.request.initializationRequestId,
    gameModeState: {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
    rejectionCode: "PROFILE_SCHEMA_INVALID",
  });

  assert.equal(rejected.state.openingSession.initializationAttempt.status, "rejected");
  assert.equal(rejected.state.openingSession.initializationAttempt.rejectionCode, "PROFILE_SCHEMA_INVALID");
  assert.equal(rejected.state.openingSession.status, "initialization_failed");
});

test("markInitializationSucceeded reconciles only a matching committed playable Receipt", async () => {
  const { host, service } = createService(undefined, { clock: () => 700 });
  const { submitting } = await createSubmittingAttempt(service);
  const evidence = successfulInitializationEvidence(submitting.request);
  const writesBefore = host.saveCalls;

  const result = await service.markInitializationSucceeded({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: submitting.state.repositoryRevision,
    ...evidence,
  });

  assert.equal(result.reconciled, true);
  assert.deepEqual(result.request, submitting.request);
  assert.deepEqual(result.receipt, evidence.gameModeState.initializationReceipt);
  assert.equal(result.state.repositoryRevision, submitting.state.repositoryRevision + 1);
  assert.equal(result.state.openingSession.status, "runtime_linked");
  assert.equal(result.state.openingSession.initializationAttempt.status, "succeeded");
  assert.equal(result.state.openingSession.initializationAttempt.succeededAt, 700);
  assert.equal(result.state.openingSession.runtimeLink.gameId, "game-001");
  assert.equal(result.state.openingSession.runtimeLink.providerKey, "flyleaf-program:life-simulation");
  assert.equal(result.state.openingSession.runtimeLink.gameModeVersion, 1);
  assert.equal(result.state.resolvedSnapshot.status, "frozen");
  assert.equal(host.saveCalls, writesBefore + 1);
});

test("markInitializationSucceeded fails closed when GameMode state or Receipt does not prove this Request", async () => {
  const { host, service } = createService();
  const { submitting } = await createSubmittingAttempt(service);
  const evidence = successfulInitializationEvidence(submitting.request);
  const writesBefore = host.saveCalls;

  const wrongSession = structuredClone(evidence.gameModeState);
  wrongSession.openingSessionId = "os-other";
  await assert.rejects(
    service.markInitializationSucceeded({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: submitting.state.repositoryRevision,
      ...evidence,
      gameModeState: wrongSession,
    }),
    error => error?.code === "GAME_MODE_SUCCESS_EVIDENCE_INVALID",
  );

  const badReceipt = structuredClone(evidence.gameModeState);
  badReceipt.initializationReceipt.initialization.gameModeActionId = "other-action";
  await assert.rejects(
    service.markInitializationSucceeded({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: submitting.state.repositoryRevision,
      ...evidence,
      gameModeState: badReceipt,
    }),
    error => error?.code === "GAME_MODE_SUCCESS_EVIDENCE_INVALID",
  );
  assert.equal(host.saveCalls, writesBefore);
});

test("markInitializationSucceeded rejects an invalid Resolved Configuration and unregistered entities", async () => {
  const { host, service } = createService();
  const { submitting } = await createSubmittingAttempt(service);
  const evidence = successfulInitializationEvidence(submitting.request);
  const writesBefore = host.saveCalls;

  const badDraftBinding = structuredClone(evidence.resolvedConfiguration);
  badDraftBinding.openingSession.draftRevision += 1;
  await assert.rejects(
    service.markInitializationSucceeded({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: submitting.state.repositoryRevision,
      ...evidence,
      resolvedConfiguration: badDraftBinding,
    }),
    error => error?.code === "INITIALIZATION_RECEIPT_SEMANTIC_MISMATCH"
      && error.details?.includes("RECEIPT_RESOLVED_DRAFT_BINDING_MISMATCH"),
  );

  await assert.rejects(
    service.markInitializationSucceeded({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: submitting.state.repositoryRevision,
      ...evidence,
      runtimeEntityRegistry: {},
    }),
    error => error?.code === "INITIALIZATION_RECEIPT_SEMANTIC_MISMATCH"
      && error.details?.includes("RECEIPT_RUNTIME_ENTITY_NOT_REGISTERED"),
  );
  assert.equal(host.saveCalls, writesBefore);
});

test("markInitializationSucceeded does not write again when the current Session is already linked", async () => {
  const { host, service } = createService(undefined, { clock: () => 700 });
  const { submitting } = await createSubmittingAttempt(service);
  const evidence = successfulInitializationEvidence(submitting.request);
  const first = await service.markInitializationSucceeded({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: submitting.state.repositoryRevision,
    ...evidence,
  });
  const writesAfterFirst = host.saveCalls;

  const second = await service.markInitializationSucceeded({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: first.state.repositoryRevision,
    ...evidence,
  });

  assert.equal(second.reconciled, false);
  assert.equal(second.state.repositoryRevision, first.state.repositoryRevision);
  assert.equal(second.state.openingSession.status, "runtime_linked");
  assert.equal(second.state.openingSession.initializationAttempt.status, "succeeded");
  assert.equal(host.saveCalls, writesAfterFirst);
});

test("markInitializationSucceeded rejects a failed or undispatched attempt", async () => {
  const { host, service } = createService();
  const ready = await createReadySession(service);
  const prepared = await service.prepareInitialization({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: ready.repositoryRevision,
  });
  const evidence = successfulInitializationEvidence(prepared.request);
  const writesBefore = host.saveCalls;

  await assert.rejects(
    service.markInitializationSucceeded({
      gameId: "game-001",
      openingSessionId: "os-001",
      expectedRepositoryRevision: prepared.state.repositoryRevision,
      ...evidence,
    }),
    error => error?.code === "INITIALIZATION_ATTEMPT_NOT_SUCCEEDED",
  );
  assert.equal(host.saveCalls, writesBefore);
});

test("Lifecycle Service exposes explicit commands, not a generic Repository writer", () => {
  const { service } = createService();

  assert.deepEqual(Object.keys(service).sort(), [
    "createContainerSession",
    "freezeSnapshot",
    "getState",
    "markContainerRegistered",
    "markInitializationOutcomeUnknown",
    "markInitializationRejected",
    "markInitializationSubmitting",
    "markInitializationSucceeded",
    "prepareInitialization",
    "saveDraft",
    "selectProfile",
  ]);
  assert.equal("transact" in service, false);
  assert.equal("repository" in service, false);
});

test("constructor rejects a Repository without the required interface", () => {
  assert.throws(
    () => createOpeningSessionLifecycleService({ repository: { read() {} } }),
    /Repository read\/transact interface/,
  );
});
