import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import {
  decideInitializationRequest,
  initializationDecisionIdentityFields,
} from "./initialization-decision.mjs";
import { initializationReceiptSemanticErrors } from "./initialization-receipt-validation.mjs";

function adapterError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clone(value) {
  return structuredClone(value);
}

function requireFunction(value, name) {
  if (typeof value !== "function") {
    throw new TypeError("Initialization Advance Adapter requires " + name);
  }
}

function fail(code, message) {
  throw adapterError(code, message);
}

export function validateInitializationRequestBindings({
  session,
  attempt,
  draft,
  snapshot,
  state,
  request,
}) {
  if (!isPlainObject(session)
    || session.openingSessionId !== request.openingSessionId
    || session.openingSessionId !== state.openingSessionId) {
    fail("OPENING_SESSION_MISMATCH", "Product Session, Request, and GameMode identities must match");
  }

  if (!isPlainObject(attempt)
    || attempt.kind !== request.kind
    || attempt.schemaVersion !== request.schemaVersion
    || initializationDecisionIdentityFields.some(field => attempt[field] !== request[field])) {
    fail("INITIALIZATION_ATTEMPT_BINDING_MISMATCH", "The saved Attempt must identify the exact incoming Request");
  }

  const phase = state.lifecycle?.phase;
  const allowedSessionStatuses = phase === "opening_pending"
    ? ["initializing"]
    : phase === "playable"
      ? ["initializing", "runtime_linked"]
      : [];
  const allowedAttemptStatuses = phase === "opening_pending"
    ? ["prepared", "submitting", "outcome_unknown"]
    : phase === "playable"
      ? ["submitting", "outcome_unknown", "succeeded"]
      : [];
  if (!allowedSessionStatuses.includes(session.status)
    || !allowedAttemptStatuses.includes(attempt.status)) {
    fail("INITIALIZATION_SESSION_STATE_CONFLICT", "Product Session and Attempt statuses do not match the authoritative GameMode phase");
  }

  if (!isPlainObject(draft)
    || draft.openingSessionId !== request.openingSessionId
    || !isPlainObject(session.draftRef)
    || session.draftRef.draftId !== draft.draftId
    || session.draftRef.revision !== draft.revision
    || request.draftId !== draft.draftId
    || request.draftRevision !== draft.revision
    || !isPlainObject(session.profileRef)
    || !isPlainObject(draft.profileRef)
    || session.profileRef.id !== draft.profileRef.id
    || session.profileRef.version !== draft.profileRef.version
    || !Array.isArray(session.eligibleProfiles)
    || !session.eligibleProfiles.some(candidate =>
      candidate.id === session.profileRef.id && candidate.version === session.profileRef.version,
    )) {
    fail("INITIALIZATION_DRAFT_BINDING_MISMATCH", "Saved Draft, Session references, and selected eligible Profile must agree");
  }

  if (!isPlainObject(snapshot)
    || snapshot.status !== "frozen"
    || snapshot.resolvedSnapshotId !== request.resolvedSnapshotId
    || snapshot.resolvedRevision !== request.resolvedRevision
    || snapshot.resolverVersion !== request.resolverVersion
    || snapshot.resolvedDigest !== request.resolvedDigest
    || !isPlainObject(snapshot.sourceDraft)
    || snapshot.sourceDraft.draftId !== draft.draftId
    || snapshot.sourceDraft.draftRevision !== draft.revision
    || !isPlainObject(session.resolvedRef)
    || session.resolvedRef.resolvedSnapshotId !== snapshot.resolvedSnapshotId
    || session.resolvedRef.resolvedRevision !== snapshot.resolvedRevision
    || session.resolvedRef.resolverVersion !== snapshot.resolverVersion
    || session.resolvedRef.resolvedDigest !== snapshot.resolvedDigest
    || !isPlainObject(session.resolvedRef.sourceDraft)
    || session.resolvedRef.sourceDraft.draftId !== draft.draftId
    || session.resolvedRef.sourceDraft.draftRevision !== draft.revision) {
    fail("INITIALIZATION_SNAPSHOT_BINDING_MISMATCH", "Session and Request must identify the exact frozen Snapshot derived from the current saved Draft");
  }
}

export function trustedTargetMatchesResolvedConfiguration(trusted, configuration) {
  const target = configuration?.target;
  const trustedRuntime = trusted?.runtime;
  const runtime = target?.runtime;
  return isPlainObject(trusted)
    && typeof trusted.cardId === "string"
    && trusted.cardId.length > 0
    && ((typeof trusted.cardRevision === "string" && trusted.cardRevision.length > 0)
      || (Number.isSafeInteger(trusted.cardRevision) && trusted.cardRevision >= 0))
    && isPlainObject(trustedRuntime)
    && target?.cardId === trusted.cardId
    && target?.cardRevision === trusted.cardRevision
    && isPlainObject(runtime)
    && runtime.kind === trustedRuntime.kind
    && runtime.providerKey === trustedRuntime.providerKey
    && runtime.gameModeVersion === trustedRuntime.gameModeVersion
    && isDeepStrictEqual(runtime.adapterContract, trustedRuntime.adapterContract);
}

export function trustedTargetMatchesCompletedReceipt(trusted, receipt) {
  const target = receipt?.target;
  const provider = receipt?.provider;
  const trustedRuntime = trusted?.runtime;
  return isPlainObject(trusted)
    && typeof trusted.cardId === "string"
    && trusted.cardId.length > 0
    && ((typeof trusted.cardRevision === "string" && trusted.cardRevision.length > 0)
      || (Number.isSafeInteger(trusted.cardRevision) && trusted.cardRevision >= 0))
    && target?.cardId === trusted.cardId
    && target?.cardRevision === trusted.cardRevision
    && isPlainObject(trustedRuntime)
    && provider?.providerKey === trustedRuntime.providerKey
    && provider?.gameModeVersion === trustedRuntime.gameModeVersion
    && isDeepStrictEqual(provider?.adapterContract, trustedRuntime.adapterContract);
}

/**
 * Builds the server-side GameMode advance callback for initialization.
 *
 * Dependencies are injected deliberately:
 * - repository.read() loads this plugin's owner-scoped per-game record.
 * - resolveTargetContext() re-reads trusted target card / Provider / manifest
 *   information from server-side host bindings, never from Request input.
 * - resolveFrozenConfiguration() is the configuration-resolution seam. It
 *   must rebuild and validate the frozen Draft with a trusted Profile
 *   definition; the package includes a pure Draft builder, while approved
 *   production Catalog data and Profile-specific validators remain external.
 * - buildRuntimeState() constructs a candidate GameMode state and runtime
 *   entity registry without external side effects.
 *
 * The returned function is suitable for the registered GameMode advance()
 * callback, but it is not itself registered with DSH.
 */
export function createInitializationAdvanceAdapter({
  repository,
  resolveTargetContext,
  resolveFrozenConfiguration,
  buildRuntimeState,
  idFactory = randomUUID,
  clock = Date.now,
} = {}) {
  if (!repository || typeof repository.read !== "function") {
    throw new TypeError("Initialization Advance Adapter requires a Repository read interface");
  }
  requireFunction(resolveTargetContext, "resolveTargetContext");
  requireFunction(resolveFrozenConfiguration, "resolveFrozenConfiguration");
  requireFunction(buildRuntimeState, "buildRuntimeState");
  requireFunction(idFactory, "idFactory");
  requireFunction(clock, "clock");

  return async function advanceInitialization({ gameId, state, input, signal } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw adapterError("INVALID_GAME_ID", "GameMode gameId is required");
    }
    if (!isPlainObject(state)) {
      throw adapterError("GAME_MODE_STATE_UNAVAILABLE", "Authoritative GameMode state is required");
    }
    if (!isPlainObject(input)) {
      throw adapterError("INITIALIZATION_REQUEST_INVALID", "GameMode input must be the minimal Initialization Request object");
    }
    signal?.throwIfAborted?.();

    const record = await repository.read({ gameId });
    if (!isPlainObject(record) || !isPlainObject(record.openingSession)) {
      throw adapterError("OPENING_SESSION_NOT_FOUND", "The per-game Opening Session record is missing");
    }
    const session = record.openingSession;
    const attempt = session.initializationAttempt ?? null;
    const snapshot = record.resolvedSnapshot ?? null;
    const draft = record.draft ?? null;

    validateInitializationRequestBindings({
      session,
      attempt,
      draft,
      snapshot,
      state,
      request: input,
    });

    const decision = decideInitializationRequest({
      gameModeState: state,
      attempt,
      request: input,
      snapshotFrozen: isPlainObject(snapshot) && snapshot.status === "frozen",
    });

    if (decision.decision === "ALREADY_COMPLETED") {
      const trustedTargetContext = await resolveTargetContext({
        gameId,
        gameModeState: clone(state),
        openingSession: clone(session),
      });
      signal?.throwIfAborted?.();
      if (!trustedTargetMatchesCompletedReceipt(trustedTargetContext, state.initializationReceipt)) {
        throw adapterError(
          "COMPLETED_RECEIPT_CONTEXT_MISMATCH",
          "Completed Receipt must match the current trusted card and Provider context",
        );
      }
      return {
        state: clone(state),
        events: [{
          type: "initialization-already-completed",
          initializationRequestId: input.initializationRequestId,
          resolvedDigest: input.resolvedDigest,
        }],
      };
    }
    if (decision.decision === "BLOCKED") {
      throw adapterError(decision.reason, "Initialization request was blocked: " + decision.reason);
    }

    // The two-phase product record must be fully persisted before the host
    // advance callback is allowed to apply anything. A merely prepared attempt
    // is useful to the pure decision API, but is never a valid dispatch
    // boundary for the real GameMode adapter.
    if (!attempt || !["submitting", "outcome_unknown"].includes(attempt.status)) {
      throw adapterError(
        "INITIALIZATION_NOT_MARKED_SUBMITTING",
        "The matching Request must be durably marked submitting before GameMode advance",
      );
    }
    const trustedTargetContext = await resolveTargetContext({
      gameId,
      gameModeState: clone(state),
      openingSession: clone(session),
    });
    signal?.throwIfAborted?.();
    if (!isPlainObject(trustedTargetContext)) {
      throw adapterError("TRUSTED_TARGET_CONTEXT_UNAVAILABLE", "Trusted target-card and Provider context could not be loaded");
    }

    const resolved = await resolveFrozenConfiguration({
      gameId,
      request: clone(input),
      openingSession: clone(session),
      draft: clone(draft),
      snapshot: clone(snapshot),
      trustedTargetContext: clone(trustedTargetContext),
      signal,
    });
    signal?.throwIfAborted?.();
    if (!isPlainObject(resolved)
      || !isPlainObject(resolved.configuration)
      || typeof resolved.digest !== "string") {
      throw adapterError("RESOLVED_CONFIGURATION_INVALID", "Resolver must return a configuration and its canonical digest");
    }
    const resolvedOpeningSession = resolved.configuration.openingSession;
    if (!isPlainObject(resolvedOpeningSession)
      || resolvedOpeningSession.openingSessionId !== input.openingSessionId
      || resolvedOpeningSession.draftId !== input.draftId
      || resolvedOpeningSession.draftRevision !== input.draftRevision) {
      throw adapterError("RESOLVED_SOURCE_DRAFT_MISMATCH", "Resolved configuration must preserve the exact Request Session and Draft identity");
    }
    if (!isDeepStrictEqual(resolved.configuration.profile, session.profileRef)) {
      throw adapterError("RESOLVED_PROFILE_MISMATCH", "Resolved configuration Profile must match the Session's exact selected Profile");
    }
    if (!trustedTargetMatchesResolvedConfiguration(trustedTargetContext, resolved.configuration)) {
      throw adapterError("TRUSTED_TARGET_CONTEXT_MISMATCH", "Resolved configuration target card and runtime identity must match the current trusted host context");
    }
    if (resolved.digest !== input.resolvedDigest) {
      throw adapterError("RESOLVED_DIGEST_MISMATCH", "Resolved configuration Digest does not match the frozen Request");
    }
    if (resolved.digest !== snapshot.resolvedDigest) {
      throw adapterError("RESOLVED_SNAPSHOT_DIGEST_MISMATCH", "Resolved configuration Digest does not match the frozen Snapshot");
    }

    const built = await buildRuntimeState({
      gameId,
      currentState: clone(state),
      request: clone(input),
      resolvedConfiguration: clone(resolved.configuration),
      trustedTargetContext: clone(trustedTargetContext),
      signal,
    });
    signal?.throwIfAborted?.();
    if (!isPlainObject(built)
      || !isPlainObject(built.state)
      || !isPlainObject(built.runtimeEntityRegistry)) {
      throw adapterError(
        "RUNTIME_STATE_BUILD_INVALID",
        "Runtime builder must return a candidate state and its entity registry",
      );
    }

    const nextState = clone(built.state);
    if (nextState.openingSessionId !== input.openingSessionId
      || nextState.lifecycle?.phase !== "playable"
      || !isPlainObject(nextState.initializationReceipt)) {
      throw adapterError(
        "RUNTIME_STATE_NOT_PLAYABLE",
        "Candidate state must preserve Session identity and atomically contain playable phase plus Receipt",
      );
    }

    const receiptErrors = initializationReceiptSemanticErrors({
      receipt: nextState.initializationReceipt,
      request: input,
      resolvedConfiguration: resolved.configuration,
      gameModeState: nextState,
      runtimeEntityRegistry: built.runtimeEntityRegistry,
    });
    if (state.lifecycle?.phase !== "opening_pending"
      || state.initializationReceipt !== null) {
      receiptErrors.push("GAME_MODE_SOURCE_INVALID");
    }
    if (receiptErrors.length > 0) {
      throw adapterError(
        "INITIALIZATION_RECEIPT_SEMANTIC_INVALID",
        "Candidate Initialization Receipt failed semantic validation: " + receiptErrors.join(", "),
      );
    }

    const appliedAt = clock();
    if (!Number.isSafeInteger(appliedAt) || appliedAt < 0) {
      throw adapterError("INVALID_CLOCK_VALUE", "Clock must return a non-negative integer timestamp");
    }

    // No Product Owner write occurs here. The full runtime state and Receipt
    // are returned together as a candidate. Host persistence and readback must
    // be proven separately before claiming a committed initialization.
    return {
      state: nextState,
      events: [{
        type: "opening-session-initialized",
        openingSessionId: input.openingSessionId,
        initializationRequestId: input.initializationRequestId,
        gameModeActionId: input.gameModeActionId,
        resolvedSnapshotId: input.resolvedSnapshotId,
        resolvedRevision: input.resolvedRevision,
        resolvedDigest: input.resolvedDigest,
        initializedAt: appliedAt,
      }],
    };
  };
}
