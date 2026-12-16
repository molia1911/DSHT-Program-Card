import test from "node:test";
import assert from "node:assert/strict";

import { createInitializationAdvanceAdapter } from "../src/services/initialization-advance-adapter.mjs";
import {
  computeDraftResolvedOpeningConfigurationDigest,
  createResolvedOpeningConfigurationBuilder,
} from "../src/services/resolved-opening-configuration-builder.mjs";
import { createResolvedOpeningConfigurationResolver } from "../src/services/resolved-opening-configuration-resolver.mjs";
import { createPackageOwnedProfileCatalogLoader } from "../src/services/profile-catalog-loader.mjs";

function clone(value) {
  return structuredClone(value);
}

function validRequest() {
  return {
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
  };
}

function pendingState() {
  return {
    openingSessionId: "os-001",
    lifecycle: { phase: "opening_pending" },
    initializationReceipt: null,
  };
}

function validConfiguration() {
  return {
    openingSession: { openingSessionId: "os-001", draftId: "draft-001", draftRevision: 1 },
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
    modules: { enabled: ["world-state"], data: { "world-state": {} } },
    entities: {
      instantiate: [{
        localId: "player-character",
        kind: "person",
        schemaVersion: 1,
        data: {},
      }],
      referenceOnly: [],
    },
  };
}

function validReceipt(request = validRequest()) {
  const {
    initializationRequestId, gameModeActionId, resolvedSnapshotId,
    resolvedRevision, draftId, draftRevision, resolverVersion, resolvedDigest,
  } = request;
  return {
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
      initializationRequestId, gameModeActionId, resolvedSnapshotId,
      resolvedRevision, draftId, draftRevision, resolverVersion, resolvedDigest,
    },
    enabledModules: ["world-state"],
    entityBindings: [{
      localId: "player-character",
      runtimeEntityId: "person-001",
      kind: "person",
    }],
    initializedAt: 100,
  };
}

function validRecord(request = validRequest(), attemptStatus = "submitting") {
  return {
    repositoryRevision: 5,
    openingSession: {
      openingSessionId: request.openingSessionId,
      status: "initializing",
      eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
      profileRef: { id: "life-simulation", version: "1.0.0" },
      draftRef: { draftId: "draft-001", revision: 1 },
      resolvedRef: {
        resolvedSnapshotId: "roc-001",
        resolvedRevision: 1,
        sourceDraft: { draftId: "draft-001", draftRevision: 1 },
        resolverVersion: 1,
        resolvedDigest: request.resolvedDigest,
      },
      initializationAttempt: { ...request, status: attemptStatus },
      runtimeLink: { providerKey: "flyleaf-program:life-simulation", gameModeVersion: 1, gameId: "game-001" },
    },
    draft: {
      draftId: "draft-001",
      openingSessionId: "os-001",
      revision: 1,
      profileRef: { id: "life-simulation", version: "1.0.0" },
    },
    resolvedSnapshot: {
      resolvedSnapshotId: "roc-001",
      resolvedRevision: 1,
      sourceDraft: { draftId: "draft-001", draftRevision: 1 },
      resolverVersion: 1,
      resolvedDigest: request.resolvedDigest,
      status: "frozen",
    },
  };
}

function profileDefinition() {
  return {
    id: "life-simulation",
    version: "1.0.0",
    requiredModules: ["world-state"],
    optionalModules: [],
    initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
  };
}

function configurationTrustedContext() {
  return {
    cardId: "card-001",
    cardRevision: "r1",
    targetFingerprint: "sha256:" + "1".repeat(64),
    capabilitySchemaVersion: 1,
    runtime: {
      kind: "dsh-game-mode",
      providerKey: "flyleaf-program:life-simulation",
      gameModeVersion: 1,
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
    compatibilitySnapshot: {
      cardId: "card-001",
      cardRevision: "r1",
      catalogVersion: "1.0.0",
      manifestVersion: "1.0.0",
      providerKey: "flyleaf-program:life-simulation",
    },
    profileRef: { id: "life-simulation", version: "1.0.0" },
    eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
    profileCompatibility: {
      available: true,
      version: "1.0.0",
      modules: ["world-state"],
      optional_modules: [],
    },
  };
}

function resolvedDraftFixture(request = validRequest()) {
  const record = validRecord(request);
  record.draft = {
    draftId: request.draftId,
    openingSessionId: request.openingSessionId,
    revision: request.draftRevision,
    profileRef: { id: "life-simulation", version: "1.0.0" },
    enabledModules: ["world-state"],
    modules: { "world-state": { time: "morning" } },
    entities: {
      instantiate: [{
        localId: "player-character",
        kind: "person",
        schemaVersion: 1,
        data: { displayName: "Lin" },
      }],
      referenceOnly: [],
    },
    initialConditions: {},
    customData: {
      configuration: { textReferences: [], structuredReferences: [] },
    },
    sources: [{ sourceId: "source-001", kind: "worldbook" }],
  };
  const profile = profileDefinition();
  const trustedTargetContext = configurationTrustedContext();
  const digest = computeDraftResolvedOpeningConfigurationDigest({
    gameId: "game-001",
    request,
    openingSession: record.openingSession,
    draft: record.draft,
    snapshot: record.resolvedSnapshot,
    profileDefinition: profile,
    trustedTargetContext,
  });
  request.resolvedDigest = digest;
  record.openingSession.initializationAttempt.resolvedDigest = digest;
  record.openingSession.resolvedRef.resolvedDigest = digest;
  record.resolvedSnapshot.resolvedDigest = digest;
  return {
    record,
    trustedTargetContext,
    catalog: {
      schemaVersion: 1,
      catalogId: "flyleaf.profile-catalog",
      catalogVersion: "1.0.0",
      profiles: [profile],
    },
  };
}

function createHarness({
  record = validRecord(),
  state = pendingState(),
  digest = validRequest().resolvedDigest,
  receiptMutator = () => {},
  configurationMutator = () => {},
  trustedContextMutator = () => {},
  trustedTargetContext = null,
  configurationResolver = null,
  attemptStatus = "submitting",
} = {}) {
  const calls = { repositoryReads: 0, targetContext: 0, resolver: 0, builder: 0, targetInputs: [] };
  let resolverSignal;
  const repository = {
    async read({ gameId }) {
      assert.equal(gameId, "game-001");
      calls.repositoryReads += 1;
      return clone(record);
    },
  };
  const resolveTargetContext = async input => {
    const { gameId, gameModeState } = input;
    calls.targetContext += 1;
    calls.targetInputs.push(clone(input));
    assert.equal(gameId, "game-001");
    assert.equal(gameModeState.openingSessionId, "os-001");
    const context = trustedTargetContext === null
      ? {
          cardId: "card-001",
          cardRevision: "r1",
          runtime: {
            kind: "dsh-game-mode",
            providerKey: "flyleaf-program:life-simulation",
            gameModeVersion: 1,
            adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
          },
        }
      : clone(trustedTargetContext);
    trustedContextMutator(context);
    return context;
  };
  const resolveFrozenConfiguration = async ({ request, signal, ...resolverInputs }) => {
    calls.resolver += 1;
    resolverSignal = signal;
    if (configurationResolver !== null) {
      return configurationResolver({ request, signal, ...resolverInputs });
    }
    const configuration = validConfiguration();
    configurationMutator(configuration);
    return { configuration, digest };
  };
  const buildRuntimeState = async ({ currentState, request }) => {
    calls.builder += 1;
    const receipt = validReceipt(request);
    receiptMutator(receipt);
    return {
      state: {
        ...clone(currentState),
        lifecycle: { phase: "playable" },
        initializationReceipt: receipt,
        runtime: {
          world: {},
          entities: {
            "player-character": { id: "person-001", kind: "person" },
          },
        },
      },
      runtimeEntityRegistry: { "person-001": { kind: "person" } },
    };
  };
  const advance = createInitializationAdvanceAdapter({
    repository,
    resolveTargetContext,
    resolveFrozenConfiguration,
    buildRuntimeState,
    clock: () => 200,
  });
  return { advance, calls, record, state, get resolverSignal() { return resolverSignal; } };
}

test("valid Request builds a playable state and matching Receipt without writing Product Owner data", async () => {
  const harness = createHarness();
  const request = validRequest();
  const controller = new AbortController();

  const result = await harness.advance({
    gameId: "game-001",
    state: pendingState(),
    input: request,
    signal: controller.signal,
  });

  assert.equal(result.state.lifecycle.phase, "playable");
  assert.deepEqual(result.state.initializationReceipt, validReceipt(request));
  assert.equal(result.events[0].type, "opening-session-initialized");
  assert.equal(harness.calls.repositoryReads, 1);
  assert.equal(harness.calls.targetContext, 1);
  assert.equal(harness.calls.resolver, 1);
  assert.equal(harness.resolverSignal, controller.signal);
  assert.equal(harness.calls.builder, 1);
  assert.equal("save" in harness.record, false);
});

test("prepared Request is not dispatched before submitting is durably recorded", async () => {
  const harness = createHarness({ record: validRecord(validRequest(), "prepared") });
  await assert.rejects(
    harness.advance({ gameId: "game-001", state: pendingState(), input: validRequest() }),
    error => error?.code === "INITIALIZATION_NOT_MARKED_SUBMITTING",
  );
  assert.equal(harness.calls.builder, 0);
});

test("same Request resumes from outcome_unknown using the original Request and action IDs", async () => {
  const request = validRequest();
  const harness = createHarness({ record: validRecord(request, "outcome_unknown") });
  const result = await harness.advance({ gameId: "game-001", state: pendingState(), input: request });
  assert.equal(result.state.initializationReceipt.initialization.gameModeActionId, "dsh-action-001");
  assert.equal(harness.calls.builder, 1);
});

test("Request must bind the current frozen Draft and Snapshot", async () => {
  const request = validRequest();
  request.resolvedDigest = "sha256:" + "b".repeat(64);
  const record = validRecord();
  record.openingSession.initializationAttempt.resolvedDigest = request.resolvedDigest;
  const harness = createHarness({ record });
  await assert.rejects(
    harness.advance({ gameId: "game-001", state: pendingState(), input: request }),
    error => error?.code === "INITIALIZATION_SNAPSHOT_BINDING_MISMATCH",
  );
  assert.equal(harness.calls.builder, 0);
});

test("Adapter rejects mismatched Session Draft and Snapshot references before rebuilding", async () => {
  const record = validRecord();
  record.openingSession.resolvedRef.resolvedRevision = 2;
  const harness = createHarness({ record });

  await assert.rejects(
    harness.advance({ gameId: "game-001", state: pendingState(), input: validRequest() }),
    error => error?.code === "INITIALIZATION_SNAPSHOT_BINDING_MISMATCH",
  );
  assert.equal(harness.calls.targetContext, 0);
  assert.equal(harness.calls.builder, 0);
});

test("Adapter rejects a persisted Attempt from another Request before building", async () => {
  const record = validRecord();
  record.openingSession.initializationAttempt.gameModeActionId = "other-action";
  const harness = createHarness({ record });

  await assert.rejects(
    harness.advance({ gameId: "game-001", state: pendingState(), input: validRequest() }),
    error => error?.code === "INITIALIZATION_ATTEMPT_BINDING_MISMATCH",
  );
  assert.equal(harness.calls.targetContext, 0);
  assert.equal(harness.calls.builder, 0);
});

test("Adapter rejects rebuilt target card or Provider identity that differs from host context", async () => {
  const harness = createHarness({
    configurationMutator(configuration) {
      configuration.target.cardRevision = "older-card-revision";
    },
  });

  await assert.rejects(
    harness.advance({ gameId: "game-001", state: pendingState(), input: validRequest() }),
    error => error?.code === "TRUSTED_TARGET_CONTEXT_MISMATCH",
  );
  assert.equal(harness.calls.builder, 0);
});

test("Adapter rejects a rebuilt configuration for a different selected Profile", async () => {
  const harness = createHarness({
    configurationMutator(configuration) {
      configuration.profile.version = "2.0.0";
    },
  });

  await assert.rejects(
    harness.advance({ gameId: "game-001", state: pendingState(), input: validRequest() }),
    error => error?.code === "RESOLVED_PROFILE_MISMATCH",
  );
  assert.equal(harness.calls.builder, 0);
});

test("completed Receipt cannot bypass a mismatched persisted Opening Session", async () => {
  const request = validRequest();
  const state = {
    ...pendingState(),
    lifecycle: { phase: "playable" },
    initializationReceipt: validReceipt(request),
  };
  const record = validRecord(request, "succeeded");
  record.openingSession.openingSessionId = "os-other";
  const harness = createHarness({ state, record });

  await assert.rejects(
    harness.advance({ gameId: "game-001", state, input: request }),
    error => error?.code === "OPENING_SESSION_MISMATCH",
  );
  assert.equal(harness.calls.builder, 0);
});

test("rebuilt configuration Digest must match the Request and Snapshot", async () => {
  const harness = createHarness({ digest: "sha256:" + "b".repeat(64) });
  await assert.rejects(
    harness.advance({ gameId: "game-001", state: pendingState(), input: validRequest() }),
    error => error?.code === "RESOLVED_DIGEST_MISMATCH",
  );
  assert.equal(harness.calls.builder, 0);
});

test("already completed exact Receipt is returned unchanged and never rebuilt", async () => {
  const request = validRequest();
  const state = {
    ...pendingState(),
    lifecycle: { phase: "playable" },
    initializationReceipt: validReceipt(request),
  };
  const harness = createHarness({ state });
  const result = await harness.advance({ gameId: "game-001", state, input: request });
  assert.deepEqual(result.state, state);
  assert.equal(harness.calls.targetContext, 1);
  assert.equal(harness.calls.builder, 0);
  assert.equal(result.events[0].type, "initialization-already-completed");
});

test("already completed Receipt is revalidated against the current trusted card and Provider", async () => {
  const request = validRequest();
  const state = {
    ...pendingState(),
    lifecycle: { phase: "playable" },
    initializationReceipt: validReceipt(request),
  };
  const cardChanged = createHarness({
    state,
    trustedContextMutator(context) {
      context.cardRevision = "new-card-revision";
    },
  });
  await assert.rejects(
    cardChanged.advance({ gameId: "game-001", state, input: request }),
    error => error?.code === "COMPLETED_RECEIPT_CONTEXT_MISMATCH",
  );

  const providerChanged = createHarness({
    state,
    trustedContextMutator(context) {
      context.runtime.providerKey = "owner:replacement-provider";
    },
  });
  await assert.rejects(
    providerChanged.advance({ gameId: "game-001", state, input: request }),
    error => error?.code === "COMPLETED_RECEIPT_CONTEXT_MISMATCH",
  );
});

test("trusted target resolver receives isolated copies of authoritative Session and state", async () => {
  const request = validRequest();
  const state = {
    ...pendingState(),
    lifecycle: { phase: "playable" },
    initializationReceipt: validReceipt(request),
  };
  const harness = createHarness({ state });
  await harness.advance({ gameId: "game-001", state, input: request });
  assert.deepEqual(harness.calls.targetInputs[0].openingSession, harness.record.openingSession);
  assert.deepEqual(harness.calls.targetInputs[0].gameModeState, state);
  assert.notEqual(harness.calls.targetInputs[0].openingSession, harness.record.openingSession);
  assert.notEqual(harness.calls.targetInputs[0].gameModeState, state);
});

test("same Request ID with conflicting Digest is rejected before building", async () => {
  const request = validRequest();
  const receipt = validReceipt(request);
  receipt.initialization.resolvedDigest = "sha256:" + "b".repeat(64);
  const state = {
    ...pendingState(),
    lifecycle: { phase: "playable" },
    initializationReceipt: receipt,
  };
  const harness = createHarness({ state });
  await assert.rejects(
    harness.advance({ gameId: "game-001", state, input: request }),
    error => error?.code === "INITIALIZATION_REQUEST_CONFLICT",
  );
  assert.equal(harness.calls.builder, 0);
});

test("Receipt semantic mismatch prevents the candidate GameMode state from returning", async () => {
  const harness = createHarness({
    receiptMutator(receipt) {
      receipt.provider.providerKey = "other:provider";
    },
  });
  await assert.rejects(
    harness.advance({ gameId: "game-001", state: pendingState(), input: validRequest() }),
    error => error?.code === "INITIALIZATION_RECEIPT_SEMANTIC_INVALID",
  );
});

test("a non-initializable source frame cannot be applied through a new candidate", async () => {
  const request = validRequest();
  const originalReceipt = validReceipt(request);
  originalReceipt.initialization.initializationRequestId = "other-request";
  const state = {
    ...pendingState(),
    lifecycle: { phase: "playable" },
    initializationReceipt: originalReceipt,
  };
  const harness = createHarness({ state });
  await assert.rejects(
    harness.advance({ gameId: "game-001", state, input: request }),
    error => error?.code === "INITIALIZATION_ALREADY_APPLIED",
  );
  assert.equal(harness.calls.builder, 0);
});

test("documented advance callback shape rejects a playable source frame without a Receipt", async () => {
  const request = validRequest();
  const state = {
    ...pendingState(),
    lifecycle: { phase: "playable" },
  };
  const harness = createHarness({ state });
  await assert.rejects(
    harness.advance({
      gameId: "game-001",
      state,
      input: request,
      agent: { mocked: true },
    }),
    error => error?.code === "INITIALIZATION_STATE_CONFLICT",
  );
  assert.equal(harness.calls.targetContext, 0);
  assert.equal(harness.calls.builder, 0);
  assert.equal(state.lifecycle.phase, "playable");
  assert.equal(state.initializationReceipt, null);
});

test("unknown Request ID or invalid GameMode state fails before reading Repository", async () => {
  const harness = createHarness();
  await assert.rejects(
    harness.advance({ gameId: "game-001", state: null, input: validRequest() }),
    error => error?.code === "GAME_MODE_STATE_UNAVAILABLE",
  );
  assert.equal(harness.calls.repositoryReads, 0);
});

test("real Draft builder and existing Resolver reconstruct the authoritative initialization input", async () => {
  const request = validRequest();
  const fixture = resolvedDraftFixture(request);
  const loadProfileCatalog = createPackageOwnedProfileCatalogLoader({ catalog: fixture.catalog });
  const resolveFrozenConfiguration = createResolvedOpeningConfigurationResolver({
    loadProfileCatalog,
    buildConfiguration: createResolvedOpeningConfigurationBuilder(),
    validateProfileConfiguration: async () => [],
  });
  const sourceState = pendingState();
  const sourceCopy = clone(sourceState);
  const harness = createHarness({
    record: fixture.record,
    trustedTargetContext: fixture.trustedTargetContext,
    configurationResolver: resolveFrozenConfiguration,
  });

  const result = await harness.advance({
    gameId: "game-001",
    state: sourceState,
    input: request,
  });

  assert.deepEqual(sourceState, sourceCopy);
  assert.equal(harness.calls.resolver, 1);
  assert.equal(harness.calls.builder, 1);
  assert.equal(result.state.lifecycle.phase, "playable");
  assert.equal(
    result.state.initializationReceipt.initialization.resolvedDigest,
    request.resolvedDigest,
  );
  assert.deepEqual(result.state.runtime.entities, {
    "player-character": { id: "person-001", kind: "person" },
  });
  assert.equal("committed" in result, false);
  assert.equal("save" in fixture.record, false);
});

test("adapter rejects a forged persisted Digest after the real Draft builder recomputes it", async () => {
  const request = validRequest();
  const fixture = resolvedDraftFixture(request);
  const forgedDigest = "sha256:" + "b".repeat(64);
  request.resolvedDigest = forgedDigest;
  fixture.record.openingSession.initializationAttempt.resolvedDigest = forgedDigest;
  fixture.record.openingSession.resolvedRef.resolvedDigest = forgedDigest;
  fixture.record.resolvedSnapshot.resolvedDigest = forgedDigest;
  const resolveFrozenConfiguration = createResolvedOpeningConfigurationResolver({
    loadProfileCatalog: createPackageOwnedProfileCatalogLoader({ catalog: fixture.catalog }),
    buildConfiguration: createResolvedOpeningConfigurationBuilder(),
    validateProfileConfiguration: async () => [],
  });
  const harness = createHarness({
    record: fixture.record,
    trustedTargetContext: fixture.trustedTargetContext,
    configurationResolver: resolveFrozenConfiguration,
  });

  await assert.rejects(
    harness.advance({ gameId: "game-001", state: pendingState(), input: request }),
    error => error?.code === "RESOLVED_DIGEST_MISMATCH",
  );
  assert.equal(harness.calls.resolver, 1);
  assert.equal(harness.calls.builder, 0);
});

test("missing required Adapter dependencies is rejected at construction", () => {
  assert.throws(
    () => createInitializationAdvanceAdapter({ repository: { read() {} } }),
    /resolveTargetContext/,
  );
});
