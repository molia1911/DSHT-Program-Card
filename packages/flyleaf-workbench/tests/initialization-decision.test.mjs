import test from "node:test";
import assert from "node:assert/strict";

import {
  decideInitializationRecovery,
  decideInitializationRequest,
} from "../src/services/initialization-decision.mjs";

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

function pendingGameMode() {
  return {
    openingSessionId: "os-001",
    lifecycle: { phase: "opening_pending" },
    initializationReceipt: null,
  };
}

function playableGameMode() {
  return {
    openingSessionId: "os-001",
    lifecycle: { phase: "playable" },
    initializationReceipt: null,
  };
}

function validReceipt(request = validRequest()) {
  const {
    openingSessionId,
    initializationRequestId,
    gameModeActionId,
    resolvedSnapshotId,
    resolvedRevision,
    draftId,
    draftRevision,
    resolverVersion,
    resolvedDigest,
  } = request;
  return {
    schemaVersion: 1,
    phase: "playable",
    openingSessionId,
    target: { cardId: "card-001", cardRevision: "r1" },
    provider: {
      providerKey: "flyleaf-program:life-simulation",
      gameModeVersion: 1,
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
    profile: { id: "life-simulation", version: "1.0.0" },
    initialization: {
      initializationRequestId,
      gameModeActionId,
      resolvedSnapshotId,
      resolvedRevision,
      draftId,
      draftRevision,
      resolverVersion,
      resolvedDigest,
    },
    enabledModules: ["world-state"],
    entityBindings: [],
    initializedAt: 0,
  };
}

function attemptRecord(request = validRequest(), status = "submitting") {
  return { ...request, status };
}

function sessionRecord(
  request = validRequest(),
  status = "initializing",
  runtimeLink = null,
  attemptStatus = "submitting",
) {
  return {
    openingSessionId: request.openingSessionId,
    status,
    initializationAttempt: attemptRecord(request, attemptStatus),
    runtimeLink,
  };
}

function decide(
  request = validRequest(),
  options = {},
) {
  const {
    gameModeState = pendingGameMode(),
    attempt = null,
    snapshotFrozen = true,
  } = options;
  const state = gameModeState === null ? null : { ...gameModeState };
  if (state && Object.hasOwn(options, "receipt")) {
    state.initializationReceipt = options.receipt;
  }
  return decideInitializationRequest({
    gameModeState: state,
    attempt,
    request,
    snapshotFrozen,
  });
}

function recover({
  gameModeState = pendingGameMode(),
  receipt,
  session = sessionRecord(),
  currentGameId = "game-current",
} = {}) {
  const state = gameModeState === null ? null : { ...gameModeState };
  if (state && Object.hasOwn(arguments[0] ?? {}, "receipt")) {
    state.initializationReceipt = receipt;
  }
  return decideInitializationRecovery({
    gameModeState: state,
    sessionRecord: session,
    currentGameId,
  });
}

test("first dispatch requires a frozen Snapshot and no prior attempt", () => {
  assert.deepEqual(decide(), { decision: "DISPATCH_NEW", reason: null, shouldApply: true });
});

test("Snapshot must be frozen before dispatch", () => {
  assert.deepEqual(decide(validRequest(), { snapshotFrozen: false }), {
    decision: "BLOCKED", reason: "RESOLVED_SNAPSHOT_NOT_FOUND", shouldApply: false,
  });
});

test("Request must match the current Opening Session", () => {
  const request = validRequest();
  request.openingSessionId = "os-other";
  assert.equal(decide(request).reason, "OPENING_SESSION_MISMATCH");
});

test("same Request and Digest can retry after submitting", () => {
  assert.equal(decide(validRequest(), { attempt: attemptRecord(validRequest(), "submitting") }).decision, "RETRY_SAME_REQUEST");
});

test("same Request and Digest can resume after unknown outcome", () => {
  assert.equal(decide(validRequest(), { attempt: attemptRecord(validRequest(), "outcome_unknown") }).decision, "RETRY_SAME_REQUEST");
});

test("same Request ID cannot change Snapshot or Digest", () => {
  const request = validRequest();
  const digestMismatch = attemptRecord(request);
  digestMismatch.resolvedDigest = "sha256:" + "b".repeat(64);
  assert.equal(decide(request, { attempt: digestMismatch }).reason, "INITIALIZATION_REQUEST_CONFLICT");
  const snapshotMismatch = attemptRecord(request);
  snapshotMismatch.resolvedSnapshotId = "roc-other";
  assert.equal(decide(request, { attempt: snapshotMismatch }).reason, "INITIALIZATION_REQUEST_CONFLICT");
});

test("deterministically rejected Request cannot be reused", () => {
  const result = decide(validRequest(), { attempt: attemptRecord(validRequest(), "rejected") });
  assert.deepEqual(result, { decision: "BLOCKED", reason: "INITIALIZATION_ATTEMPT_REJECTED", shouldApply: false });
});

test("playable state with exact Receipt is already complete and must not reapply", () => {
  const request = validRequest();
  assert.deepEqual(decide(request, { gameModeState: playableGameMode(), receipt: validReceipt(request) }), {
    decision: "ALREADY_COMPLETED", reason: null, shouldApply: false,
  });
});

test("same Request ID with different Digest conflicts after playable", () => {
  const request = validRequest();
  const receipt = validReceipt(request);
  receipt.initialization.resolvedDigest = "sha256:" + "b".repeat(64);
  assert.equal(decide(request, { gameModeState: playableGameMode(), receipt }).reason, "INITIALIZATION_REQUEST_CONFLICT");
});

test("new Request after playable is already applied", () => {
  const request = validRequest();
  const receipt = validReceipt(request);
  request.initializationRequestId = "init-new";
  assert.equal(decide(request, { gameModeState: playableGameMode(), receipt }).reason, "INITIALIZATION_ALREADY_APPLIED");
});

test("playable state without Receipt fails closed", () => {
  assert.equal(decide(validRequest(), { gameModeState: playableGameMode() }).reason, "INITIALIZATION_STATE_CONFLICT");
});

test("pending state with a Receipt is inconsistent", () => {
  assert.equal(decide(validRequest(), { receipt: validReceipt() }).reason, "INITIALIZATION_STATE_CONFLICT");
});

test("GameMode state without the canonical Receipt field fails closed", () => {
  const state = pendingGameMode();
  delete state.initializationReceipt;
  assert.equal(decide(validRequest(), { gameModeState: state }).reason, "INITIALIZATION_RECEIPT_FIELD_MISSING");
});

test("unavailable GameMode state does not authorize a new Request", () => {
  assert.deepEqual(decide(validRequest(), { gameModeState: null }), {
    decision: "BLOCKED", reason: "GAME_MODE_STATE_UNAVAILABLE", shouldApply: false,
  });
});

test("malformed Request identity fails closed before comparing GameMode state", () => {
  const request = validRequest();
  request.resolvedDigest = "broken";
  assert.equal(decide(request).reason, "INITIALIZATION_REQUEST_INVALID");
});

test("pending unknown attempt resumes the same Request without new identity", () => {
  const request = validRequest();
  assert.equal(recover({
    gameModeState: pendingGameMode(),
    receipt: null,
    session: sessionRecord(request, "initializing", null, "outcome_unknown"),
  }).decision, "RESUME_SAME_REQUEST");
});

test("pending Session without an attempt needs no initialization recovery", () => {
  const session = sessionRecord();
  session.initializationAttempt = null;
  assert.equal(recover({ session }).decision, "NO_ACTION");
});

test("pending GameMode with Runtime Link but no Receipt fails closed", () => {
  const session = sessionRecord(validRequest(), "runtime_linked", { gameId: "game-current" });
  assert.deepEqual(recover({ session }), { decision: "FAIL_CLOSED", reason: "RUNTIME_LINK_WITHOUT_RECEIPT" });
});

test("playable Receipt repairs a Session left submitting", () => {
  const request = validRequest();
  assert.equal(recover({
    gameModeState: playableGameMode(),
    receipt: validReceipt(request),
    session: sessionRecord(request, "initializing", null, "submitting"),
  }).decision, "REPAIR_RUNTIME_LINK");
});

test("playable Receipt repairs a Runtime Link copied from a source branch", () => {
  const request = validRequest();
  assert.equal(recover({
    gameModeState: playableGameMode(),
    receipt: validReceipt(request),
    session: sessionRecord(request, "runtime_linked", { gameId: "game-source" }, "succeeded"),
  }).decision, "REPAIR_RUNTIME_LINK");
});

test("matching Receipt and current Runtime Link are a no-op", () => {
  const request = validRequest();
  const gameModeState = {
    ...playableGameMode(),
    initializationReceipt: validReceipt(request),
  };
  assert.equal(decideInitializationRecovery({
    gameModeState,
    sessionRecord: sessionRecord(
      request,
      "runtime_linked",
      { gameId: "game-current", providerKey: "flyleaf-program:life-simulation", gameModeVersion: 1 },
      "succeeded",
    ),
    currentGameId: "game-current",
  }).decision, "NO_OP_ALREADY_LINKED");
});

test("same gameId with a mismatched Runtime Link provider or version requires repair", () => {
  const request = validRequest();
  const receipt = validReceipt(request);
  const variants = [
    { gameId: "game-current", providerKey: "other:provider", gameModeVersion: 1 },
    { gameId: "game-current", providerKey: receipt.provider.providerKey, gameModeVersion: 2 },
  ];
  for (const runtimeLink of variants) {
    const result = recover({
      gameModeState: playableGameMode(),
      receipt,
      session: sessionRecord(request, "runtime_linked", runtimeLink, "succeeded"),
    });
    assert.equal(result.decision, "REPAIR_RUNTIME_LINK");
  }
});

test("playable state with Receipt Digest mismatch fails closed", () => {
  const request = validRequest();
  const receipt = validReceipt(request);
  receipt.initialization.resolvedDigest = "sha256:" + "b".repeat(64);
  assert.deepEqual(recover({ gameModeState: playableGameMode(), receipt, session: sessionRecord(request) }), {
    decision: "FAIL_CLOSED", reason: "INITIALIZATION_RECEIPT_MISMATCH",
  });
});

test("playable state without Receipt fails closed", () => {
  assert.deepEqual(recover({
    gameModeState: playableGameMode(),
    receipt: null,
  }), { decision: "FAIL_CLOSED", reason: "INITIALIZATION_RECEIPT_MISSING_OR_INVALID" });
});

test("unreadable GameMode waits without rewriting Session", () => {
  assert.deepEqual(recover({ gameModeState: null }), {
    decision: "WAIT_FOR_GAME_MODE", reason: "GAME_MODE_STATE_UNAVAILABLE",
  });
});

test("rejected attempt is not retried or replaced automatically", () => {
  const result = recover({
    gameModeState: pendingGameMode(),
    receipt: null,
    session: sessionRecord(validRequest(), "initialization_failed", null, "rejected"),
  });
  assert.deepEqual(result, { decision: "KEEP_REJECTED", reason: null });
});

test("recovery fails closed when the Session does not match GameMode", () => {
  const session = sessionRecord();
  session.openingSessionId = "os-other";
  assert.equal(recover({ session }).reason, "OPENING_SESSION_MISMATCH");
});

test("recovery fails closed when the GameMode Receipt field is absent", () => {
  const state = pendingGameMode();
  delete state.initializationReceipt;
  assert.equal(recover({ gameModeState: state }).reason, "INITIALIZATION_RECEIPT_FIELD_MISSING");
});
