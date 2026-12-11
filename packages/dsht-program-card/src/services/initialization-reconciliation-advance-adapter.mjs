import {
  initializationDecisionIdentityFields,
} from "./initialization-decision.mjs";
import {
  trustedTargetMatchesCompletedReceipt,
  trustedTargetMatchesResolvedConfiguration,
  validateInitializationRequestBindings,
} from "./initialization-advance-adapter.mjs";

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
  try {
    return structuredClone(value);
  } catch (cause) {
    throw adapterError("INITIALIZATION_RECONCILIATION_DATA_INVALID", "Committed initialization data must be cloneable JSON", cause);
  }
}

function requireFunction(value, name) {
  if (typeof value !== "function") {
    throw new TypeError("Initialization Reconciliation Adapter requires " + name);
  }
}

function isReconciliationInput(input) {
  return isPlainObject(input)
    && input.kind === "reconcile-opening-session"
    && input.schemaVersion === 1
    && Object.keys(input).length === 2
    && Object.hasOwn(input, "kind")
    && Object.hasOwn(input, "schemaVersion");
}

function requestFromAttempt(attempt) {
  if (!isPlainObject(attempt)
    || attempt.kind !== "initialize-opening-session"
    || attempt.schemaVersion !== 1
    || initializationDecisionIdentityFields.some(field =>
      typeof attempt[field] !== "string" && !Number.isSafeInteger(attempt[field]),
    )) {
    throw adapterError(
      "INITIALIZATION_ATTEMPT_INVALID",
      "The persisted Attempt does not contain the exact Initialization Request identity",
    );
  }
  return {
    kind: attempt.kind,
    schemaVersion: attempt.schemaVersion,
    ...Object.fromEntries(
      initializationDecisionIdentityFields.map(field => [field, attempt[field]]),
    ),
  };
}

/**
 * Reconciles Product Owner success only from a later trusted GameMode callback
 * whose state argument is already committed by DSH as playable.
 *
 * The browser supplies only the action marker. Request identity, configuration,
 * trusted target context, runtime entity registry, and success evidence are
 * reconstructed from persisted server-side state. Product Owner changes happen
 * through the existing Lifecycle Service after all evidence has been validated.
 */
export function createInitializationReconciliationAdvanceAdapter({
  repository,
  lifecycleService,
  resolveTargetContext,
  resolveFrozenConfiguration,
  readCommittedRuntimeEntityRegistry,
} = {}) {
  if (!repository || typeof repository.read !== "function") {
    throw new TypeError("Initialization Reconciliation Adapter requires a Repository read interface");
  }
  if (!lifecycleService
    || typeof lifecycleService.markInitializationSucceeded !== "function") {
    throw new TypeError("Initialization Reconciliation Adapter requires Lifecycle markInitializationSucceeded");
  }
  requireFunction(resolveTargetContext, "resolveTargetContext");
  requireFunction(resolveFrozenConfiguration, "resolveFrozenConfiguration");
  requireFunction(readCommittedRuntimeEntityRegistry, "readCommittedRuntimeEntityRegistry");

  return async function reconcileInitialization({ gameId, state, input, signal } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw adapterError("INVALID_GAME_ID", "GameMode gameId is required");
    }
    signal?.throwIfAborted?.();
    if (!isReconciliationInput(input)) {
      throw adapterError(
        "INITIALIZATION_RECONCILIATION_INPUT_INVALID",
        "Success reconciliation requires exactly { kind: 'reconcile-opening-session', schemaVersion: 1 }",
      );
    }
    if (!isPlainObject(state)
      || typeof state.openingSessionId !== "string"
      || !state.openingSessionId.trim()
      || state.lifecycle?.phase !== "playable"
      || !isPlainObject(state.initializationReceipt)
      || state.initializationReceipt.phase !== "playable"
      || state.initializationReceipt.openingSessionId !== state.openingSessionId) {
      throw adapterError(
        "INITIALIZATION_RECONCILIATION_EVIDENCE_INVALID",
        "Success reconciliation requires the already-committed playable state and matching Receipt",
      );
    }

    const record = await repository.read({ gameId });
    signal?.throwIfAborted?.();
    if (!isPlainObject(record)
      || !isPlainObject(record.openingSession)
      || !isPlainObject(record.draft)
      || !isPlainObject(record.resolvedSnapshot)
      || !Number.isSafeInteger(record.repositoryRevision)) {
      throw adapterError(
        "OPENING_SESSION_NOT_FOUND",
        "The persisted Opening Session, Draft, and frozen Snapshot are required for success reconciliation",
      );
    }
    const session = record.openingSession;
    const attempt = session.initializationAttempt;
    const request = requestFromAttempt(attempt);
    validateInitializationRequestBindings({
      session,
      attempt,
      draft: record.draft,
      snapshot: record.resolvedSnapshot,
      state,
      request,
    });
    signal?.throwIfAborted?.();

    const trustedTargetContext = await resolveTargetContext({
      gameId,
      gameModeState: clone(state),
      openingSession: clone(session),
      signal,
    });
    signal?.throwIfAborted?.();
    if (!trustedTargetMatchesCompletedReceipt(
      trustedTargetContext,
      state.initializationReceipt,
    )) {
      throw adapterError(
        "COMPLETED_RECEIPT_CONTEXT_MISMATCH",
        "Committed Receipt must match the current trusted target-card and Provider context",
      );
    }

    const resolved = await resolveFrozenConfiguration({
      gameId,
      request: clone(request),
      openingSession: clone(session),
      draft: clone(record.draft),
      snapshot: clone(record.resolvedSnapshot),
      trustedTargetContext: clone(trustedTargetContext),
      signal,
    });
    signal?.throwIfAborted?.();
    if (!isPlainObject(resolved)
      || !isPlainObject(resolved.configuration)
      || typeof resolved.digest !== "string") {
      throw adapterError(
        "RESOLVED_CONFIGURATION_INVALID",
        "Success reconciliation requires the exact frozen configuration and Digest",
      );
    }
    const resolvedOpeningSession = resolved.configuration.openingSession;
    if (!isPlainObject(resolvedOpeningSession)
      || resolvedOpeningSession.openingSessionId !== request.openingSessionId
      || resolvedOpeningSession.draftId !== request.draftId
      || resolvedOpeningSession.draftRevision !== request.draftRevision) {
      throw adapterError(
        "RESOLVED_SOURCE_DRAFT_MISMATCH",
        "Reconstructed configuration must preserve the exact persisted Session and Draft identity",
      );
    }
    if (!isPlainObject(resolved.configuration.profile)
      || resolved.configuration.profile.id !== session.profileRef?.id
      || resolved.configuration.profile.version !== session.profileRef?.version
      || resolved.configuration.profile.id !== state.initializationReceipt.profile?.id
      || resolved.configuration.profile.version !== state.initializationReceipt.profile?.version) {
      throw adapterError(
        "RESOLVED_PROFILE_MISMATCH",
        "Reconstructed configuration Profile must match the Selection and committed Receipt",
      );
    }
    if (resolved.digest !== request.resolvedDigest
      || resolved.digest !== record.resolvedSnapshot.resolvedDigest) {
      throw adapterError(
        "RESOLVED_DIGEST_MISMATCH",
        "Reconstructed configuration Digest does not match the Request and frozen Snapshot",
      );
    }
    if (!trustedTargetMatchesResolvedConfiguration(
      trustedTargetContext,
      resolved.configuration,
    )) {
      throw adapterError(
        "TRUSTED_TARGET_CONTEXT_MISMATCH",
        "Reconstructed configuration target and runtime identity must match the current trusted host context",
      );
    }

    const runtimeEntityRegistry = await readCommittedRuntimeEntityRegistry({
      gameId,
      request: clone(request),
      gameModeState: clone(state),
      resolvedConfiguration: clone(resolved.configuration),
      trustedTargetContext: clone(trustedTargetContext),
      signal,
    });
    signal?.throwIfAborted?.();
    if (!isPlainObject(runtimeEntityRegistry)) {
      throw adapterError(
        "RUNTIME_ENTITY_READER_OUTPUT_INVALID",
        "Committed runtime entity reader must return a plain registry object",
      );
    }

    const result = await lifecycleService.markInitializationSucceeded({
      gameId,
      openingSessionId: state.openingSessionId,
      expectedRepositoryRevision: record.repositoryRevision,
      gameModeState: clone(state),
      resolvedConfiguration: clone(resolved.configuration),
      runtimeEntityRegistry: clone(runtimeEntityRegistry),
    });
    signal?.throwIfAborted?.();
    if (!isPlainObject(result)
      || typeof result.reconciled !== "boolean"
      || result.state?.openingSession?.openingSessionId !== state.openingSessionId
      || result.state?.openingSession?.status !== "runtime_linked"
      || !isPlainObject(result.receipt?.initialization)
      || typeof result.receipt.initialization.initializationRequestId !== "string") {
      throw adapterError(
        "INITIALIZATION_RECONCILIATION_RESULT_INVALID",
        "Lifecycle Service did not confirm the runtime-linked Session",
      );
    }

    return {
      state: clone(state),
      events: [{
        type: result.reconciled
          ? "opening-session-initialization-reconciled"
          : "opening-session-initialization-already-reconciled",
        openingSessionId: state.openingSessionId,
        initializationRequestId: result.receipt.initialization.initializationRequestId,
      }],
    };
  };
}
