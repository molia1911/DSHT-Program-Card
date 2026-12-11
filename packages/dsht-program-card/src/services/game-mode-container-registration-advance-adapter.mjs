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
    throw adapterError("INVALID_GAME_MODE_STATE", "GameMode state must be structured-cloneable", cause);
  }
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : adapterError("GAME_MODE_ADVANCE_ABORTED", "GameMode registration advance was aborted");
  }
}

function isRegistrationInput(input) {
  return isPlainObject(input)
    && input.kind === "register-opening-session"
    && input.schemaVersion === 1
    && Object.keys(input).length === 2
    && Object.hasOwn(input, "kind")
    && Object.hasOwn(input, "schemaVersion");
}

/**
 * Handles the first post-create GameMode advance handshake.
 *
 * DSH commits the initial opening_pending state only after create() returns.
 * Therefore this callback—not create(), project(), or browser RPC—performs the
 * Product Owner container_preparing -> editing transition. Its state argument
 * is the authoritative already-committed GameMode state supplied by DSH.
 *
 * This handshake returns the same GameMode state. DSH may append a small no-op
 * journal frame; that is intentional because the public API has no
 * post-create/post-commit hook. Product Owner registration is idempotent, so a
 * lost response can be retried safely.
 */
export function createOpeningSessionContainerRegistrationAdvanceAdapter({
  lifecycleService,
} = {}) {
  if (!lifecycleService
    || typeof lifecycleService.getState !== "function"
    || typeof lifecycleService.markContainerRegistered !== "function") {
    throw new TypeError("Container registration Adapter requires getState/markContainerRegistered lifecycle commands");
  }

  return async function advanceContainerRegistration({ gameId, state, input, signal } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw adapterError("INVALID_GAME_ID", "DSH GameMode advance requires a non-empty gameId");
    }
    throwIfAborted(signal);
    if (!isRegistrationInput(input)) {
      throw adapterError(
        "GAME_MODE_REGISTRATION_INPUT_INVALID",
        "Container registration requires exactly { kind: 'register-opening-session', schemaVersion: 1 }",
      );
    }
    if (!isPlainObject(state)
      || typeof state.openingSessionId !== "string"
      || !state.openingSessionId.trim()
      || state.lifecycle?.phase !== "opening_pending"
      || state.initializationReceipt !== null) {
      throw adapterError(
        "GAME_MODE_CONTAINER_EVIDENCE_INVALID",
        "The first Session registration requires committed matching opening_pending state with explicit null Receipt",
      );
    }

    const current = await lifecycleService.getState({ gameId });
    throwIfAborted(signal);
    if (!isPlainObject(current) || !Number.isSafeInteger(current.repositoryRevision)) {
      throw adapterError("REPOSITORY_STATE_INVALID", "Lifecycle Service returned an invalid Repository state");
    }
    const session = current.openingSession;
    if (!isPlainObject(session)
      || session.openingSessionId !== state.openingSessionId
      || session.runtimeLink?.gameId !== gameId) {
      throw adapterError(
        "OPENING_SESSION_CONTAINER_MISMATCH",
        "Persisted Product Owner Session must match the committed GameMode identity and gameId",
      );
    }
    if (!["container_preparing", "editing"].includes(session.status)) {
      throw adapterError(
        "OPENING_SESSION_NOT_PREPARING",
        "Only container_preparing or its already registered editing state can complete this handshake",
      );
    }

    const result = await lifecycleService.markContainerRegistered({
      gameId,
      openingSessionId: state.openingSessionId,
      expectedRepositoryRevision: current.repositoryRevision,
      gameModeState: clone(state),
    });
    throwIfAborted(signal);

    if (!isPlainObject(result?.state?.openingSession)
      || result.state.openingSession.openingSessionId !== state.openingSessionId
      || result.state.openingSession.status !== "editing") {
      throw adapterError("OPENING_SESSION_REGISTRATION_RESULT_INVALID", "Lifecycle Service did not confirm the Session is editing");
    }

    return {
      state: clone(state),
      events: [{
        type: "opening-session-container-registered",
        openingSessionId: state.openingSessionId,
        alreadyRegistered: result.registered === false,
      }],
    };
  };
}
