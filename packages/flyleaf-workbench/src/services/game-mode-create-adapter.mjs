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

function clone(value, code = "INVALID_GAME_MODE_CREATE_INPUT") {
  try {
    return structuredClone(value);
  } catch (cause) {
    throw adapterError(code, "GameMode create input/context must be structured-cloneable", cause);
  }
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : adapterError("GAME_MODE_CREATE_ABORTED", "GameMode creation was aborted");
  }
}

function validateCreationContext(value) {
  if (!isPlainObject(value)) {
    throw adapterError("GAME_MODE_CREATION_CONTEXT_INVALID", "Trusted creation resolver must return an object");
  }
  for (const field of [
    "targetCard",
    "targetCardRevision",
    "eligibleProfiles",
    "compatibilitySnapshot",
    "runtimeLink",
  ]) {
    if (!Object.hasOwn(value, field)) {
      throw adapterError(
        "GAME_MODE_CREATION_CONTEXT_INCOMPLETE",
        "Trusted creation context is missing " + field,
      );
    }
  }
}

/**
 * Creates the DSH GameMode create({ gameId, input, signal, agent }) callback.
 *
 * resolveCreationContext is a trusted server-side dependency. It must resolve
 * the currently bound target card, its revision, compatible Profile candidates,
 * compatibility evidence, and Provider identity from authoritative host data.
 * Values supplied by the caller in input are options only and must not be
 * treated as proof of target-card identity or Provider registration.
 *
 * The adapter first persists a container_preparing Product Owner Session.
 * Only then does it return the initial opening_pending GameMode state. DSH
 * persists that state frame after this callback succeeds. A retry therefore
 * reuses the same Session ID instead of creating another container.
 */
export function createOpeningSessionGameModeCreateAdapter({
  lifecycleService,
  resolveCreationContext,
} = {}) {
  if (!lifecycleService
    || typeof lifecycleService.getState !== "function"
    || typeof lifecycleService.createContainerSession !== "function") {
    throw new TypeError("GameMode create Adapter requires getState/createContainerSession lifecycle commands");
  }
  if (typeof resolveCreationContext !== "function") {
    throw new TypeError("GameMode create Adapter requires a trusted resolveCreationContext function");
  }

  return async function createOpeningSessionGameMode({ gameId, input, signal, agent } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw adapterError("INVALID_GAME_ID", "DSH GameMode create requires a non-empty gameId");
    }
    throwIfAborted(signal);

    const safeInput = input === undefined ? null : clone(input);
    const current = await lifecycleService.getState({ gameId });
    throwIfAborted(signal);
    if (!isPlainObject(current) || !Number.isSafeInteger(current.repositoryRevision)) {
      throw adapterError("REPOSITORY_STATE_INVALID", "Lifecycle Service did not return a valid Repository state");
    }

    const resolvedContext = await resolveCreationContext({
      gameId,
      input: clone(safeInput),
      signal,
      agent,
    });
    throwIfAborted(signal);
    validateCreationContext(resolvedContext);

    // The adapter owns gameId/revision. Resolver output cannot redirect the
    // write into another game or bypass the revision observed above.
    const prepared = await lifecycleService.createContainerSession({
      ...clone(resolvedContext),
      gameId,
      expectedRepositoryRevision: current.repositoryRevision,
    });
    throwIfAborted(signal);

    const openingSession = prepared?.state?.openingSession;
    if (!isPlainObject(openingSession)
      || typeof openingSession.openingSessionId !== "string"
      || !openingSession.openingSessionId.trim()
      || openingSession.status !== "container_preparing"
      || openingSession.runtimeLink?.gameId !== gameId) {
      throw adapterError(
        "OPENING_SESSION_CREATE_RESULT_INVALID",
        "Lifecycle Service did not return a reusable Session bound to this DSH gameId",
      );
    }

    return {
      state: {
        openingSessionId: openingSession.openingSessionId,
        lifecycle: { phase: "opening_pending" },
        initializationReceipt: null,
      },
      events: [{
        type: "opening-session-container-prepared",
        openingSessionId: openingSession.openingSessionId,
        reused: prepared.reused === true,
      }],
    };
  };
}
