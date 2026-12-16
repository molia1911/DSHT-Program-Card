import { OPENING_SESSION_HOST_METHODS } from "../contracts/opening-session-host-methods.mjs";

function clientError(code, message, cause) {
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
    throw clientError("OPENING_SESSION_CLIENT_STATE_INVALID", "Host returned a value that cannot be cloned", cause);
  }
}

function validateGameId(gameId) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw clientError("INVALID_GAME_ID", "A non-empty gameId is required");
  }
}

function validateProjectedState(value, gameId, openingSessionId) {
  if (!isPlainObject(value)
    || value.gameId !== gameId
    || !Number.isSafeInteger(value.repositoryRevision)
    || value.repositoryRevision < 0
    || !isPlainObject(value.openingSession)
    || value.openingSession.openingSessionId !== openingSessionId
    || typeof value.openingSession.status !== "string") {
    throw clientError(
      "OPENING_SESSION_CLIENT_STATE_INVALID",
      "Host projection must include the matching gameId, Repository revision, and Opening Session identity",
    );
  }
  if (!Array.isArray(value.openingSession.eligibleProfiles)) {
    throw clientError("OPENING_SESSION_CLIENT_STATE_INVALID", "Host projection must include eligibleProfiles");
  }
  return clone(value);
}

function exactProfile(candidate, profileRef) {
  return isPlainObject(candidate)
    && isPlainObject(profileRef)
    && candidate.id === profileRef.id
    && candidate.version === profileRef.version;
}

/**
 * Browser-side Stage 1 workflow controller.
 *
 * It uses only three narrow Host RPC methods. It never accesses Repository
 * storage, full GameMode state, private Owner data, Snapshot freeze, or
 * initialization commands directly.
 */
export function createOpeningSessionStage1Controller({
  callHost,
  advance,
  methods = OPENING_SESSION_HOST_METHODS,
} = {}) {
  if (typeof callHost !== "function") {
    throw new TypeError("Stage 1 controller requires tavernUi.callHost");
  }
  if (typeof advance !== "function") {
    throw new TypeError("Stage 1 controller requires the GameMode advance callback");
  }
  if (!isPlainObject(methods)
    || typeof methods.read !== "string"
    || typeof methods.selectProfile !== "string"
    || typeof methods.saveDraft !== "string"
    || typeof methods.prepareInitialization !== "string") {
    throw new TypeError("Stage 1 controller requires the read/selectProfile/saveDraft/prepareInitialization Host method names");
  }
  if (methods.listMaterials !== undefined
    && typeof methods.listMaterials !== "string") {
    throw new TypeError("Stage 1 controller listMaterials method name must be a string");
  }
  if (methods.readMaterial !== undefined
    && typeof methods.readMaterial !== "string") {
    throw new TypeError("Stage 1 controller readMaterial method name must be a string");
  }

  let currentGameId = null;
  let currentOpeningSessionId = null;
  let currentState = null;

  async function readState(gameId = currentGameId) {
    validateGameId(gameId);
    if (!currentOpeningSessionId) {
      throw clientError("OPENING_SESSION_ID_REQUIRED", "Initialize the controller with the current GameMode state first");
    }
    const result = await callHost(methods.read, { gameId });
    currentState = validateProjectedState(result, gameId, currentOpeningSessionId);
    currentGameId = gameId;
    return clone(currentState);
  }

  async function initialize({ gameId, gameModeState } = {}) {
    validateGameId(gameId);
    if (!isPlainObject(gameModeState)
      || typeof gameModeState.openingSessionId !== "string"
      || !gameModeState.openingSessionId.trim()
      || gameModeState.lifecycle?.phase !== "opening_pending") {
      throw clientError(
        "OPENING_SESSION_GAME_MODE_STATE_INVALID",
        "Stage 1 can only initialize from an opening_pending GameMode projection",
      );
    }

    currentGameId = gameId;
    currentOpeningSessionId = gameModeState.openingSessionId;
    currentState = null;

    let state = await readState(gameId);
    if (state.openingSession.status === "container_preparing") {
      const accepted = await advance({
        kind: "register-opening-session",
        schemaVersion: 1,
      });
      if (accepted !== true) {
        throw clientError(
          "OPENING_SESSION_REGISTRATION_FAILED",
          "The host did not accept the post-create Session registration handshake",
        );
      }
      state = await readState(gameId);
    }

    if (!["editing", "ready", "initializing"].includes(
      state.openingSession.status,
    )) {
      throw clientError(
        "OPENING_SESSION_NOT_EDITABLE",
        "The Opening Session has not reached a preparable lifecycle state",
      );
    }
    return clone(state);
  }

  async function readPlayableState({ gameId, gameModeState } = {}) {
    validateGameId(gameId);
    if (!isPlainObject(gameModeState)
      || typeof gameModeState.openingSessionId !== "string"
      || !gameModeState.openingSessionId.trim()
      || gameModeState.lifecycle?.phase !== "playable") {
      throw clientError(
        "OPENING_SESSION_GAME_MODE_STATE_INVALID",
        "Stage 1 can only inspect persisted state from a playable GameMode projection",
      );
    }

    currentGameId = gameId;
    currentOpeningSessionId = gameModeState.openingSessionId;
    currentState = null;
    return readState(gameId);
  }

  async function selectProfile(profileRef) {
    if (!currentState || !currentGameId || !currentOpeningSessionId) {
      throw clientError("OPENING_SESSION_NOT_INITIALIZED", "Initialize the Stage 1 controller before selecting a Profile");
    }
    if (currentState.openingSession.status !== "editing") {
      throw clientError("OPENING_SESSION_NOT_EDITABLE", "Profile selection is only available while editing");
    }
    if (!currentState.openingSession.eligibleProfiles.some(candidate => exactProfile(candidate, profileRef))) {
      throw clientError("PROFILE_NOT_ELIGIBLE", "Select an exact Profile ID and version from the eligible candidates");
    }

    const result = await callHost(methods.selectProfile, {
      gameId: currentGameId,
      openingSessionId: currentOpeningSessionId,
      expectedRepositoryRevision: currentState.repositoryRevision,
      profileRef: clone(profileRef),
    });
    currentState = validateProjectedState(result, currentGameId, currentOpeningSessionId);
    if (!exactProfile(currentState.openingSession.profileRef, profileRef)) {
      throw clientError("PROFILE_SELECTION_RESULT_INVALID", "Host did not persist the requested Profile selection");
    }
    return clone(currentState);
  }

  async function saveDraft({ draft, expectedDraftRevision } = {}) {
    if (!currentState || !currentGameId || !currentOpeningSessionId) {
      throw clientError("OPENING_SESSION_NOT_INITIALIZED", "Initialize the Stage 1 controller before saving a Draft");
    }
    if (currentState.openingSession.status !== "editing") {
      throw clientError("OPENING_SESSION_NOT_EDITABLE", "Draft saving is only available while editing");
    }
    const selectedProfile = currentState.openingSession.profileRef;
    if (!isPlainObject(selectedProfile)) {
      throw clientError("PROFILE_NOT_SELECTED", "Select a compatible Profile before saving a Draft");
    }
    if (!isPlainObject(draft)
      || typeof draft.draftId !== "string"
      || !draft.draftId.trim()) {
      throw clientError("INVALID_DRAFT", "Draft must have a non-empty draftId");
    }
    if (draft.openingSessionId !== undefined && draft.openingSessionId !== currentOpeningSessionId) {
      throw clientError("DRAFT_SESSION_MISMATCH", "Draft belongs to a different Opening Session");
    }
    if (draft.profileRef !== undefined && !exactProfile(selectedProfile, draft.profileRef)) {
      throw clientError("DRAFT_PROFILE_MISMATCH", "Draft Profile must match the selected Profile");
    }

    const expected = expectedDraftRevision === undefined
      ? (Number.isSafeInteger(currentState.draft?.revision)
        ? currentState.draft.revision
        : currentState.openingSession.draftRef?.revision ?? null)
      : expectedDraftRevision;
    if (expected !== null && (!Number.isSafeInteger(expected) || expected < 1)) {
      throw clientError("INVALID_EXPECTED_DRAFT_REVISION", "Expected Draft revision must be null or a positive integer");
    }

    const payload = {
      ...clone(draft),
      openingSessionId: currentOpeningSessionId,
      profileRef: clone(selectedProfile),
    };
    const result = await callHost(methods.saveDraft, {
      gameId: currentGameId,
      openingSessionId: currentOpeningSessionId,
      expectedRepositoryRevision: currentState.repositoryRevision,
      expectedDraftRevision: expected,
      draft: payload,
    });
    currentState = validateProjectedState(result, currentGameId, currentOpeningSessionId);
    if (!isPlainObject(currentState.draft)
      || currentState.draft.draftId !== payload.draftId
      || currentState.draft.revision !== (expected === null ? 1 : expected + 1)
      || !exactProfile(currentState.draft.profileRef, selectedProfile)) {
      throw clientError("DRAFT_SAVE_RESULT_INVALID", "Host did not return the newly committed Draft revision and Profile binding");
    }
    return clone(currentState);
  }

  async function listMaterials() {
    if (!currentState || !currentGameId) {
      throw clientError(
        "OPENING_SESSION_NOT_INITIALIZED",
        "Initialize the Stage 1 controller before reading opening materials",
      );
    }
    if (typeof methods.listMaterials !== "string") {
      throw clientError(
        "OPENING_MATERIAL_METHOD_UNAVAILABLE",
        "This host does not expose the opening material catalog",
      );
    }
    const result = await callHost(methods.listMaterials, {
      gameId: currentGameId,
    });
    if (!isPlainObject(result)
      || result.schemaVersion !== 1
      || result.gameId !== currentGameId
      || !Array.isArray(result.worldbooks)) {
      throw clientError(
        "OPENING_MATERIAL_CATALOG_INVALID",
        "Host returned an invalid opening material catalog",
      );
    }
    return clone(result);
  }

  async function readMaterialSource(sourceId) {
    if (!currentState || !currentGameId) {
      throw clientError(
        "OPENING_SESSION_NOT_INITIALIZED",
        "Initialize the Stage 1 controller before reading a worldbook",
      );
    }
    if (typeof methods.readMaterial !== "string") {
      throw clientError(
        "OPENING_MATERIAL_METHOD_UNAVAILABLE",
        "This host does not expose worldbook entry reading",
      );
    }
    if (typeof sourceId !== "string" || !sourceId.trim()) {
      throw clientError(
        "OPENING_MATERIAL_SOURCE_ID_INVALID",
        "A non-empty worldbook sourceId is required",
      );
    }
    const result = await callHost(methods.readMaterial, {
      gameId: currentGameId,
      sourceId,
    });
    if (!isPlainObject(result)
      || result.schemaVersion !== 1
      || result.gameId !== currentGameId
      || !isPlainObject(result.source)
      || result.source.sourceId !== sourceId
      || !Array.isArray(result.entries)) {
      throw clientError(
        "OPENING_MATERIAL_SOURCE_INVALID",
        "Host returned an invalid worldbook source",
      );
    }
    return clone(result);
  }

  async function prepareInitialization() {
    if (!currentState || !currentGameId || !currentOpeningSessionId) {
      throw clientError(
        "OPENING_SESSION_NOT_INITIALIZED",
        "Initialize the Stage 1 controller before preparing initialization",
      );
    }
    if (!["editing", "ready", "initializing"].includes(
      currentState.openingSession.status,
    )) {
      throw clientError(
        "OPENING_SESSION_NOT_PREPARABLE",
        "Initialization can only be prepared from the editing lifecycle",
      );
    }
    const result = await callHost(methods.prepareInitialization, {
      gameId: currentGameId,
      openingSessionId: currentOpeningSessionId,
      expectedRepositoryRevision: currentState.repositoryRevision,
    });
    if (!isPlainObject(result)
      || !isPlainObject(result.request)
      || result.request.kind !== "initialize-opening-session"
      || result.request.schemaVersion !== 1
      || result.request.openingSessionId !== currentOpeningSessionId) {
      throw clientError(
        "INITIALIZATION_PREPARATION_RESULT_INVALID",
        "Host did not return the exact Initialization Request",
      );
    }
    currentState = validateProjectedState(
      result.state,
      currentGameId,
      currentOpeningSessionId,
    );
    return {
      state: clone(currentState),
      request: clone(result.request),
    };
  }

  async function startInitialization() {
    const prepared = await prepareInitialization();
    const accepted = await advance(prepared.request);
    if (accepted !== true) {
      throw clientError(
        "INITIALIZATION_ADVANCE_REJECTED",
        "The host did not accept the Initialization Request",
      );
    }
    return {
      prepared,
      accepted,
    };
  }

  async function reconcileInitialization() {
    const accepted = await advance({
      kind: "reconcile-opening-session",
      schemaVersion: 1,
    });
    if (accepted !== true) {
      throw clientError(
        "INITIALIZATION_RECONCILIATION_REJECTED",
        "The host did not accept Initialization success reconciliation",
      );
    }
    return true;
  }

  function getState() {
    return currentState === null ? null : clone(currentState);
  }

  return Object.freeze({
    initialize,
    readPlayableState,
    readState,
    selectProfile,
    saveDraft,
    listMaterials,
    readMaterialSource,
    prepareInitialization,
    startInitialization,
    reconcileInitialization,
    getState,
  });
}
