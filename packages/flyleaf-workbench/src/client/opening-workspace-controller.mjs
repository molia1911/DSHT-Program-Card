import { OPENING_WORKSPACE_HOST_METHODS } from "../contracts/opening-workspace-host-methods.mjs";
import { isPlainObject } from "../opening/json-value.mjs";

function clientError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function validateGameId(gameId) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw clientError("INVALID_GAME_ID", "A non-empty gameId is required");
  }
}

function validateState(value, gameId, openingSessionId) {
  if (!isPlainObject(value)
    || value.gameId !== gameId
    || value.schemaVersion !== 1
    || value.openingSession?.openingSessionId !== openingSessionId
    || !Array.isArray(value.profiles)
    || typeof value.binding?.state !== "string") {
    throw clientError(
      "OPENING_WORKSPACE_STATE_INVALID",
      "Host returned an invalid opening workspace state",
    );
  }
  return structuredClone(value);
}

export function createOpeningWorkspaceController({
  callHost,
  methods = OPENING_WORKSPACE_HOST_METHODS,
} = {}) {
  if (typeof callHost !== "function") {
    throw new TypeError("Opening workspace controller requires tavernUi.callHost");
  }
  let gameId = null;
  let openingSessionId = null;
  let state = null;

  async function read(targetGameId = gameId) {
    validateGameId(targetGameId);
    if (!openingSessionId) {
      throw clientError("OPENING_SESSION_REQUIRED", "Initialize the controller first");
    }
    const result = await callHost(methods.read, { gameId: targetGameId });
    state = validateState(result, targetGameId, openingSessionId);
    gameId = targetGameId;
    return structuredClone(state);
  }

  async function initialize({ gameId: targetGameId, gameModeState } = {}) {
    validateGameId(targetGameId);
    if (!isPlainObject(gameModeState)
      || typeof gameModeState.openingSessionId !== "string"
      || gameModeState.lifecycle?.phase !== "opening_pending") {
      throw clientError(
        "OPENING_GAME_MODE_STATE_INVALID",
        "Opening workspace requires a pending GameMode state",
      );
    }
    gameId = targetGameId;
    openingSessionId = gameModeState.openingSessionId;
    state = null;
    return read(targetGameId);
  }

  async function selectProfile(profileRef) {
    if (!state || !gameId) {
      throw clientError("OPENING_WORKSPACE_NOT_INITIALIZED", "Read the workspace before selecting a Profile");
    }
    if (state.binding.state !== "current") {
      throw clientError("OPENING_SESSION_STALE", "The card changed; this Session can no longer be edited");
    }
    if (!isPlainObject(profileRef)
      || !state.profiles.some(profile =>
        profile.id === profileRef.id && profile.version === profileRef.version)) {
      throw clientError("OPENING_PROFILE_NOT_ELIGIBLE", "Profile is not available");
    }
    const result = await callHost(methods.selectProfile, {
      gameId,
      openingSessionId,
      expectedRepositoryRevision: state.repositoryRevision,
      profileRef: { id: profileRef.id, version: profileRef.version },
    });
    state = validateState(result, gameId, openingSessionId);
    return structuredClone(state);
  }

  async function saveDraft({
    draftId,
    values,
    selectedOptionalModules = [],
    sources = [],
  } = {}) {
    if (!state || !gameId) {
      throw clientError("OPENING_WORKSPACE_NOT_INITIALIZED", "Read the workspace before saving");
    }
    if (state.binding.state !== "current") {
      throw clientError("OPENING_SESSION_STALE", "The card changed; this Session can no longer be saved");
    }
    if (!state.selectedProfile) {
      throw clientError("OPENING_PROFILE_NOT_SELECTED", "Select a Profile before saving");
    }
    if (typeof draftId !== "string" || !draftId.trim()) {
      throw clientError("OPENING_DRAFT_INVALID", "A Draft ID is required");
    }
    if (!Array.isArray(selectedOptionalModules) || !Array.isArray(sources)) {
      throw clientError(
        "OPENING_DRAFT_INVALID",
        "Draft modules and sources must be arrays",
      );
    }
    const expectedDraftRevision = Number.isSafeInteger(state.draft?.revision)
      ? state.draft.revision
      : null;
    const result = await callHost(methods.saveDraft, {
      gameId,
      openingSessionId,
      expectedRepositoryRevision: state.repositoryRevision,
      expectedDraftRevision,
      draft: {
        draftId,
        values: structuredClone(values ?? {}),
        selectedOptionalModules: [...selectedOptionalModules],
        sources: structuredClone(sources),
      },
    });
    state = validateState(result, gameId, openingSessionId);
    return structuredClone(state);
  }

  async function listMaterials() {
    if (!state || !gameId) {
      throw clientError(
        "OPENING_WORKSPACE_NOT_INITIALIZED",
        "Read the workspace before loading materials",
      );
    }
    if (typeof methods.listMaterials !== "string") {
      throw clientError(
        "OPENING_MATERIAL_METHOD_UNAVAILABLE",
        "This host does not expose opening materials",
      );
    }
    const result = await callHost(methods.listMaterials, { gameId });
    if (!isPlainObject(result)
      || result.schemaVersion !== 1
      || result.gameId !== gameId
      || !Array.isArray(result.worldbooks)) {
      throw clientError(
        "OPENING_MATERIAL_CATALOG_INVALID",
        "Host returned an invalid opening material catalog",
      );
    }
    return structuredClone(result);
  }

  async function freeze() {
    if (!state || !gameId) {
      throw clientError(
        "OPENING_WORKSPACE_NOT_INITIALIZED",
        "Read the workspace before freezing",
      );
    }
    if (state.binding.state !== "current") {
      throw clientError(
        "OPENING_SESSION_STALE",
        "The card changed; this Session can no longer be frozen",
      );
    }
    if (typeof methods.freeze !== "string") {
      throw clientError(
        "OPENING_FREEZE_METHOD_UNAVAILABLE",
        "This host does not expose opening freeze",
      );
    }
    const result = await callHost(methods.freeze, {
      gameId,
      openingSessionId: state.openingSession.openingSessionId,
      expectedRepositoryRevision: state.repositoryRevision,
    });
    state = validateState(result, gameId, state.openingSession.openingSessionId);
    return structuredClone(state);
  }

  async function consume() {
    if (!state || !gameId) {
      throw clientError(
        "OPENING_WORKSPACE_NOT_INITIALIZED",
        "Read the workspace before consuming the opening",
      );
    }
    if (typeof methods.consume !== "string") {
      throw clientError(
        "OPENING_CONSUME_METHOD_UNAVAILABLE",
        "This host does not expose opening consumption",
      );
    }
    const result = await callHost(methods.consume, {
      gameId,
      openingSessionId: state.openingSession.openingSessionId,
      expectedRepositoryRevision: state.repositoryRevision,
    });
    state = validateState(result, gameId, state.openingSession.openingSessionId);
    return structuredClone(state);
  }

  async function readMaterial(sourceId) {
    if (!state || !gameId) {
      throw clientError(
        "OPENING_WORKSPACE_NOT_INITIALIZED",
        "Read the workspace before loading a material source",
      );
    }
    if (typeof sourceId !== "string" || !sourceId.trim()) {
      throw clientError(
        "OPENING_MATERIAL_SOURCE_ID_INVALID",
        "A non-empty material sourceId is required",
      );
    }
    if (typeof methods.readMaterial !== "string") {
      throw clientError(
        "OPENING_MATERIAL_METHOD_UNAVAILABLE",
        "This host does not expose opening material entries",
      );
    }
    const result = await callHost(methods.readMaterial, {
      gameId,
      sourceId,
    });
    if (!isPlainObject(result)
      || result.schemaVersion !== 1
      || result.gameId !== gameId
      || result.source?.sourceId !== sourceId
      || !Array.isArray(result.entries)) {
      throw clientError(
        "OPENING_MATERIAL_SOURCE_INVALID",
        "Host returned an invalid opening material source",
      );
    }
    return structuredClone(result);
  }

  return Object.freeze({
    initialize,
    read,
    selectProfile,
    saveDraft,
    freeze,
    consume,
    listMaterials,
    readMaterial,
    getState() {
      return state === null ? null : structuredClone(state);
    },
  });
}

