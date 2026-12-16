import test from "node:test";
import assert from "node:assert/strict";

import {
  createInitializationReconciliationAdvanceAdapter,
} from "../src/services/initialization-reconciliation-advance-adapter.mjs";

const DIGEST = "sha256:" + "a".repeat(64);
const INPUT = Object.freeze({
  kind: "reconcile-opening-session",
  schemaVersion: 1,
});

function clone(value) {
  return structuredClone(value);
}

function request() {
  return {
    kind: "initialize-opening-session",
    schemaVersion: 1,
    openingSessionId: "os-001",
    initializationRequestId: "init-001",
    gameModeActionId: "action-001",
    resolvedSnapshotId: "snapshot-001",
    resolvedRevision: 1,
    draftId: "draft-001",
    draftRevision: 2,
    resolverVersion: 1,
    resolvedDigest: DIGEST,
  };
}

function record() {
  const value = request();
  return {
    storageSchemaVersion: 1,
    repositoryRevision: 6,
    resolvedRevisionCounter: 1,
    openingSession: {
      openingSessionId: value.openingSessionId,
      status: "initializing",
      profileRef: { id: "life-simulation", version: "1.0.0" },
      eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
      draftRef: { draftId: value.draftId, revision: value.draftRevision },
      resolvedRef: {
        resolvedSnapshotId: value.resolvedSnapshotId,
        resolvedRevision: value.resolvedRevision,
        resolverVersion: value.resolverVersion,
        resolvedDigest: value.resolvedDigest,
        sourceDraft: { draftId: value.draftId, draftRevision: value.draftRevision },
      },
      initializationAttempt: {
        ...value,
        status: "submitting",
        preparedAt: 10,
        updatedAt: 20,
      },
      runtimeLink: {
        gameId: "game-001",
        providerKey: "owner:life-simulation",
        gameModeVersion: 1,
      },
    },
    draft: {
      openingSessionId: value.openingSessionId,
      draftId: value.draftId,
      revision: value.draftRevision,
      profileRef: { id: "life-simulation", version: "1.0.0" },
    },
    resolvedSnapshot: {
      resolvedSnapshotId: value.resolvedSnapshotId,
      resolvedRevision: value.resolvedRevision,
      resolverVersion: value.resolverVersion,
      resolvedDigest: value.resolvedDigest,
      status: "frozen",
      sourceDraft: { draftId: value.draftId, draftRevision: value.draftRevision },
    },
  };
}

function state() {
  const value = request();
  const {
    kind: _kind,
    schemaVersion: _schemaVersion,
    openingSessionId,
    ...initialization
  } = value;
  return {
    openingSessionId,
    lifecycle: { phase: "playable" },
    initializationReceipt: {
      schemaVersion: 1,
      phase: "playable",
      openingSessionId,
      target: { cardId: "card-001", cardRevision: 3 },
      provider: {
        providerKey: "owner:life-simulation",
        gameModeVersion: 1,
        adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
      },
      profile: { id: "life-simulation", version: "1.0.0" },
      initialization,
      enabledModules: ["world-state"],
      entityBindings: [{
        localId: "player-character",
        runtimeEntityId: "person-001",
        kind: "person",
      }],
      initializedAt: 30,
    },
    runtime: {
      entities: {
        "player-character": { id: "person-001", kind: "person" },
      },
    },
  };
}

function configuration() {
  return {
    openingSession: {
      openingSessionId: "os-001",
      draftId: "draft-001",
      draftRevision: 2,
    },
    target: {
      cardId: "card-001",
      cardRevision: 3,
      runtime: {
        kind: "dsh-game-mode",
        providerKey: "owner:life-simulation",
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

function trustedTargetContext() {
  return {
    cardId: "card-001",
    cardRevision: 3,
    profileRef: { id: "life-simulation", version: "1.0.0" },
    runtime: {
      kind: "dsh-game-mode",
      providerKey: "owner:life-simulation",
      gameModeVersion: 1,
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
  };
}

function createHarness(overrides = {}) {
  const calls = {
    repositoryReads: 0,
    target: 0,
    resolve: 0,
    entities: 0,
    succeeded: 0,
  };
  const stored = overrides.record ?? record();
  const committedState = overrides.state ?? state();
  const adapter = createInitializationReconciliationAdvanceAdapter({
    repository: {
      async read() {
        calls.repositoryReads += 1;
        return clone(stored);
      },
    },
    lifecycleService: {
      async markInitializationSucceeded(input) {
        calls.succeeded += 1;
        if (overrides.markInitializationSucceeded) {
          return overrides.markInitializationSucceeded(input);
        }
        return {
          reconciled: true,
          state: {
            openingSession: {
              openingSessionId: input.openingSessionId,
              status: "runtime_linked",
            },
          },
          receipt: clone(committedState.initializationReceipt),
        };
      },
    },
    async resolveTargetContext(input) {
      calls.target += 1;
      if (overrides.resolveTargetContext) return overrides.resolveTargetContext(input, calls);
      return trustedTargetContext();
    },
    async resolveFrozenConfiguration(input) {
      calls.resolve += 1;
      if (overrides.resolveFrozenConfiguration) return overrides.resolveFrozenConfiguration(input, calls);
      return { configuration: configuration(), digest: DIGEST };
    },
    async readCommittedRuntimeEntityRegistry(input) {
      calls.entities += 1;
      if (overrides.readCommittedRuntimeEntityRegistry) {
        return overrides.readCommittedRuntimeEntityRegistry(input, calls);
      }
      return { "person-001": { kind: "person" } };
    },
  });
  return { adapter, calls, record: stored, state: committedState };
}

test("committed playable state reconciles the exact persisted Request without changing GameMode state", async () => {
  const harness = createHarness();
  const controller = new AbortController();
  const before = clone(harness.state);

  const result = await harness.adapter({
    gameId: "game-001",
    state: harness.state,
    input: INPUT,
    signal: controller.signal,
  });

  assert.deepEqual(result.state, harness.state);
  assert.deepEqual(result.state, before);
  assert.deepEqual(result.events, [{
    type: "opening-session-initialization-reconciled",
    openingSessionId: "os-001",
    initializationRequestId: "init-001",
  }]);
  assert.deepEqual(harness.calls, {
    repositoryReads: 1,
    target: 1,
    resolve: 1,
    entities: 1,
    succeeded: 1,
  });
});

test("already-linked success is an idempotent no-write reconciliation", async () => {
  const harness = createHarness({
    markInitializationSucceeded: input => ({
      reconciled: false,
      state: {
        openingSession: {
          openingSessionId: input.openingSessionId,
          status: "runtime_linked",
        },
      },
      receipt: state().initializationReceipt,
    }),
  });

  const result = await harness.adapter({
    gameId: "game-001",
    state: harness.state,
    input: INPUT,
  });

  assert.equal(result.events[0].type, "opening-session-initialization-already-reconciled");
  assert.deepEqual(result.state, harness.state);
  assert.equal(harness.calls.succeeded, 1);
});

test("browser input cannot carry Request, configuration, Receipt, or entity evidence", async () => {
  const harness = createHarness();
  await assert.rejects(
    harness.adapter({
      gameId: "game-001",
      state: harness.state,
      input: {
        ...INPUT,
        initializationRequestId: "forged",
        resolvedDigest: DIGEST,
      },
    }),
    error => error?.code === "INITIALIZATION_RECONCILIATION_INPUT_INVALID",
  );
  assert.deepEqual(harness.calls, {
    repositoryReads: 0,
    target: 0,
    resolve: 0,
    entities: 0,
    succeeded: 0,
  });
});

test("an opening-pending or malformed Receipt cannot trigger success reconciliation", async () => {
  const harness = createHarness();
  const pending = { ...state(), lifecycle: { phase: "opening_pending" }, initializationReceipt: null };
  await assert.rejects(
    harness.adapter({ gameId: "game-001", state: pending, input: INPUT }),
    error => error?.code === "INITIALIZATION_RECONCILIATION_EVIDENCE_INVALID",
  );
  const wrongReceipt = state();
  wrongReceipt.initializationReceipt.openingSessionId = "os-other";
  await assert.rejects(
    harness.adapter({ gameId: "game-001", state: wrongReceipt, input: INPUT }),
    error => error?.code === "INITIALIZATION_RECONCILIATION_EVIDENCE_INVALID",
  );
  assert.equal(harness.calls.succeeded, 0);
});

test("cancellation before or after trusted reads prevents the Product Owner write", async () => {
  const controller = new AbortController();
  const beforeRead = createHarness({
    async resolveTargetContext() {
      throw new Error("SHOULD_NOT_RUN");
    },
  });
  controller.abort(new Error("cancelled-before-read"));
  await assert.rejects(
    beforeRead.adapter({
      gameId: "game-001",
      state: beforeRead.state,
      input: INPUT,
      signal: controller.signal,
    }),
    /cancelled-before-read/,
  );
  assert.equal(beforeRead.calls.repositoryReads, 0);

  const afterTargetController = new AbortController();
  const afterTarget = createHarness({
    resolveTargetContext() {
      afterTargetController.abort(new Error("cancelled-after-target"));
      return trustedTargetContext();
    },
  });
  await assert.rejects(
    afterTarget.adapter({
      gameId: "game-001",
      state: afterTarget.state,
      input: INPUT,
      signal: afterTargetController.signal,
    }),
    /cancelled-after-target/,
  );
  assert.equal(afterTarget.calls.resolve, 0);
  assert.equal(afterTarget.calls.succeeded, 0);
});

test("Digest, trusted context, and runtime entity failures stop before Product Owner write", async () => {
  const digestFailure = createHarness({
    resolveFrozenConfiguration: () => ({
      configuration: configuration(),
      digest: "sha256:" + "b".repeat(64),
    }),
  });
  await assert.rejects(
    digestFailure.adapter({
      gameId: "game-001",
      state: digestFailure.state,
      input: INPUT,
    }),
    error => error?.code === "RESOLVED_DIGEST_MISMATCH",
  );

  const registryFailure = createHarness({
    readCommittedRuntimeEntityRegistry: () => [],
  });
  await assert.rejects(
    registryFailure.adapter({
      gameId: "game-001",
      state: registryFailure.state,
      input: INPUT,
    }),
    error => error?.code === "RUNTIME_ENTITY_READER_OUTPUT_INVALID",
  );
  assert.equal(digestFailure.calls.succeeded, 0);
  assert.equal(registryFailure.calls.succeeded, 0);
});
