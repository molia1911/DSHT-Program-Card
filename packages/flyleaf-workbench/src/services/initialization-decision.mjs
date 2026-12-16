const REQUEST_IDENTITY_FIELDS = Object.freeze([
  "openingSessionId",
  "initializationRequestId",
  "gameModeActionId",
  "resolvedSnapshotId",
  "resolvedRevision",
  "draftId",
  "draftRevision",
  "resolverVersion",
  "resolvedDigest",
]);

const REQUEST_FIELDS = Object.freeze([
  "kind",
  "schemaVersion",
  ...REQUEST_IDENTITY_FIELDS,
]);

const RECEIPT_IDENTITY_FIELDS = Object.freeze(REQUEST_IDENTITY_FIELDS.slice(1));

const RECEIPT_FIELDS = Object.freeze([
  "schemaVersion",
  "phase",
  "openingSessionId",
  "target",
  "provider",
  "profile",
  "initialization",
  "enabledModules",
  "entityBindings",
  "initializedAt",
]);

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasExactKeys(value, keys) {
  return isPlainObject(value)
    && Object.keys(value).length === keys.length
    && keys.every(key => Object.hasOwn(value, key));
}

function isOpaqueId(value) {
  return typeof value === "string" && value.length >= 1 && value.length <= 128;
}

function isPositiveSafeInteger(value) {
  return Number.isSafeInteger(value) && value >= 1;
}

function hasRequestIdentity(value) {
  return isPlainObject(value)
    && value.kind === "initialize-opening-session"
    && value.schemaVersion === 1
    && isOpaqueId(value.openingSessionId)
    && isOpaqueId(value.initializationRequestId)
    && isOpaqueId(value.gameModeActionId)
    && isOpaqueId(value.resolvedSnapshotId)
    && isPositiveSafeInteger(value.resolvedRevision)
    && isOpaqueId(value.draftId)
    && isPositiveSafeInteger(value.draftRevision)
    && isPositiveSafeInteger(value.resolverVersion)
    && typeof value.resolvedDigest === "string"
    && /^sha256:[0-9a-f]{64}$/i.test(value.resolvedDigest);
}

function isInitializationRequest(value) {
  return hasExactKeys(value, REQUEST_FIELDS) && hasRequestIdentity(value);
}

function sameFields(left, right, fields) {
  return isPlainObject(left)
    && isPlainObject(right)
    && fields.every(field => left[field] === right[field]);
}

function hasValidEntityBinding(binding) {
  return hasExactKeys(binding, ["localId", "runtimeEntityId", "kind"])
    && typeof binding.localId === "string"
    && /^[a-z][a-z0-9._-]{0,95}$/.test(binding.localId)
    && typeof binding.runtimeEntityId === "string"
    && binding.runtimeEntityId.length >= 1
    && binding.runtimeEntityId.length <= 256
    && typeof binding.kind === "string"
    && /^[a-z][a-z0-9._-]{0,63}$/.test(binding.kind);
}

function hasPlayableReceipt(receipt, openingSessionId) {
  if (!hasExactKeys(receipt, RECEIPT_FIELDS)
    || receipt.schemaVersion !== 1
    || receipt.phase !== "playable"
    || receipt.openingSessionId !== openingSessionId
    || !isOpaqueId(receipt.openingSessionId)
    || !isPlainObject(receipt.target)
    || !isPlainObject(receipt.provider)
    || !isPlainObject(receipt.profile)
    || !isPlainObject(receipt.initialization)
    || !Array.isArray(receipt.enabledModules)
    || !Array.isArray(receipt.entityBindings)
    || !Number.isSafeInteger(receipt.initializedAt)
    || receipt.initializedAt < 0) {
    return false;
  }

  const target = receipt.target;
  const provider = receipt.provider;
  const contract = provider.adapterContract;
  const profile = receipt.profile;
  const initialization = receipt.initialization;

  if (!hasExactKeys(target, ["cardId", "cardRevision"])
    || typeof target.cardId !== "string"
    || target.cardId.length < 1
    || target.cardId.length > 256
    || !(typeof target.cardRevision === "string"
      && target.cardRevision.length >= 1
      && target.cardRevision.length <= 256)
      && !(Number.isSafeInteger(target.cardRevision) && target.cardRevision >= 0)) {
    return false;
  }

  if (!hasExactKeys(provider, ["providerKey", "gameModeVersion", "adapterContract"])
    || typeof provider.providerKey !== "string"
    || !/^[^\s:]{1,128}:[a-z][a-z0-9._-]{0,63}$/.test(provider.providerKey)
    || !isPositiveSafeInteger(provider.gameModeVersion)
    || !hasExactKeys(contract, ["id", "version"])
    || typeof contract.id !== "string"
    || !/^[a-z][a-z0-9._-]{0,95}$/.test(contract.id)
    || !isPositiveSafeInteger(contract.version)) {
    return false;
  }

  if (!hasExactKeys(profile, ["id", "version"])
    || typeof profile.id !== "string"
    || !/^[a-z][a-z0-9._-]{0,63}$/.test(profile.id)
    || typeof profile.version !== "string"
    || profile.version.length < 1
    || profile.version.length > 128) {
    return false;
  }

  if (!hasExactKeys(initialization, RECEIPT_IDENTITY_FIELDS)
    || !isOpaqueId(initialization.initializationRequestId)
    || !isOpaqueId(initialization.gameModeActionId)
    || !isOpaqueId(initialization.resolvedSnapshotId)
    || !isPositiveSafeInteger(initialization.resolvedRevision)
    || !isOpaqueId(initialization.draftId)
    || !isPositiveSafeInteger(initialization.draftRevision)
    || !isPositiveSafeInteger(initialization.resolverVersion)
    || typeof initialization.resolvedDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/i.test(initialization.resolvedDigest)) {
    return false;
  }

  const enabled = receipt.enabledModules;
  if (enabled.length < 1
    || enabled.some(value => typeof value !== "string" || !/^[a-z][a-z0-9._-]{0,95}$/.test(value))
    || new Set(enabled).size !== enabled.length
    || receipt.entityBindings.some(binding => !hasValidEntityBinding(binding))) {
    return false;
  }

  const runtimeIds = receipt.entityBindings.map(binding => binding.runtimeEntityId);
  return new Set(runtimeIds).size === runtimeIds.length;
}

function hasReceiptField(gameModeState) {
  return isPlainObject(gameModeState)
    && Object.hasOwn(gameModeState, "initializationReceipt");
}

function blocked(reason) {
  return { decision: "BLOCKED", reason, shouldApply: false };
}

function attemptMatchesRequest(attempt, request) {
  return hasRequestIdentity(attempt)
    && sameFields(attempt, request, REQUEST_IDENTITY_FIELDS);
}

/**
 * Pure dispatch decision. gameModeState must be the authoritative state
 * supplied to the server-side GameMode provider callback, never a browser
 * projection or a Session mirror. Receipt is read only from its canonical
 * state.initializationReceipt field.
 */
export function decideInitializationRequest({
  gameModeState,
  attempt,
  request,
  snapshotFrozen,
} = {}) {
  if (!isPlainObject(gameModeState)) return blocked("GAME_MODE_STATE_UNAVAILABLE");
  if (!isInitializationRequest(request)) return blocked("INITIALIZATION_REQUEST_INVALID");
  if (!hasReceiptField(gameModeState)) return blocked("INITIALIZATION_RECEIPT_FIELD_MISSING");

  const phase = gameModeState.lifecycle?.phase;
  const sessionId = gameModeState.openingSessionId;
  const receipt = gameModeState.initializationReceipt;

  if (phase !== "opening_pending" && phase !== "playable") {
    return blocked("INITIALIZATION_STATE_CONFLICT");
  }
  if (sessionId !== request.openingSessionId) {
    return blocked("OPENING_SESSION_MISMATCH");
  }

  if (phase === "playable") {
    if (!hasPlayableReceipt(receipt, sessionId)) {
      return blocked("INITIALIZATION_STATE_CONFLICT");
    }
    if (receipt.initialization.initializationRequestId === request.initializationRequestId) {
      return receiptMatchesRequest(receipt, request)
        ? { decision: "ALREADY_COMPLETED", reason: null, shouldApply: false }
        : blocked("INITIALIZATION_REQUEST_CONFLICT");
    }
    return blocked("INITIALIZATION_ALREADY_APPLIED");
  }

  if (receipt !== null) return blocked("INITIALIZATION_STATE_CONFLICT");
  if (snapshotFrozen !== true) return blocked("RESOLVED_SNAPSHOT_NOT_FOUND");
  if (attempt === null || attempt === undefined) {
    return { decision: "DISPATCH_NEW", reason: null, shouldApply: true };
  }
  if (!attemptMatchesRequest(attempt, request)) {
    return blocked("INITIALIZATION_REQUEST_CONFLICT");
  }

  switch (attempt.status) {
    case "prepared":
      return { decision: "DISPATCH_PREPARED", reason: null, shouldApply: true };
    case "submitting":
    case "outcome_unknown":
      return { decision: "RETRY_SAME_REQUEST", reason: null, shouldApply: true };
    case "rejected":
      return blocked("INITIALIZATION_ATTEMPT_REJECTED");
    default:
      return blocked("INITIALIZATION_STATE_CONFLICT");
  }
}

function receiptMatchesRequest(receipt, request) {
  return hasPlayableReceipt(receipt, request.openingSessionId)
    && sameFields(receipt, request, ["openingSessionId"])
    && sameFields(receipt.initialization, request, RECEIPT_IDENTITY_FIELDS);
}

/**
 * Pure Session index-recovery decision. The GameMode state and Receipt must
 * come from the trusted server-side provider/runtime inspection path.
 * This function never writes Session data or changes a Request.
 */
export function decideInitializationRecovery({
  gameModeState,
  sessionRecord,
  currentGameId,
} = {}) {
  if (!isPlainObject(gameModeState)) {
    return { decision: "WAIT_FOR_GAME_MODE", reason: "GAME_MODE_STATE_UNAVAILABLE" };
  }
  if (!isPlainObject(sessionRecord)) {
    return { decision: "FAIL_CLOSED", reason: "OPENING_SESSION_RECORD_INVALID" };
  }
  if (!hasReceiptField(gameModeState)) {
    return { decision: "FAIL_CLOSED", reason: "INITIALIZATION_RECEIPT_FIELD_MISSING" };
  }

  const gameSessionId = gameModeState.openingSessionId;
  const receipt = gameModeState.initializationReceipt;
  if (sessionRecord.openingSessionId !== gameSessionId) {
    return { decision: "FAIL_CLOSED", reason: "OPENING_SESSION_MISMATCH" };
  }

  const phase = gameModeState.lifecycle?.phase;
  const attempt = sessionRecord.initializationAttempt;
  const runtimeLink = sessionRecord.runtimeLink;

  if (phase === "opening_pending") {
    if (receipt !== null) {
      return { decision: "FAIL_CLOSED", reason: "INITIALIZATION_STATE_CONFLICT" };
    }
    if (sessionRecord.status === "runtime_linked" || runtimeLink !== null && runtimeLink !== undefined) {
      return { decision: "FAIL_CLOSED", reason: "RUNTIME_LINK_WITHOUT_RECEIPT" };
    }
    if (attempt === null || attempt === undefined) {
      return { decision: "NO_ACTION", reason: null };
    }
    if (!hasRequestIdentity(attempt) || attempt.openingSessionId !== gameSessionId) {
      return { decision: "FAIL_CLOSED", reason: "INITIALIZATION_REQUEST_CONFLICT" };
    }
    if (["prepared", "submitting", "outcome_unknown"].includes(attempt.status)) {
      return { decision: "RESUME_SAME_REQUEST", reason: null };
    }
    if (attempt.status === "rejected") {
      return { decision: "KEEP_REJECTED", reason: null };
    }
    return { decision: "FAIL_CLOSED", reason: "INITIALIZATION_STATE_CONFLICT" };
  }

  if (phase === "playable") {
    if (!hasPlayableReceipt(receipt, gameSessionId)) {
      return { decision: "FAIL_CLOSED", reason: "INITIALIZATION_RECEIPT_MISSING_OR_INVALID" };
    }
    if (!isPlainObject(attempt)
      || !hasRequestIdentity(attempt)
      || !sameFields(attempt, receipt.initialization, RECEIPT_IDENTITY_FIELDS)) {
      return { decision: "FAIL_CLOSED", reason: "INITIALIZATION_RECEIPT_MISMATCH" };
    }
    if (attempt.openingSessionId !== gameSessionId) {
      return { decision: "FAIL_CLOSED", reason: "OPENING_SESSION_MISMATCH" };
    }
    if (!["prepared", "submitting", "outcome_unknown", "succeeded"].includes(attempt.status)) {
      return { decision: "FAIL_CLOSED", reason: "INITIALIZATION_STATE_CONFLICT" };
    }

    if (attempt.status === "succeeded"
      && isPlainObject(runtimeLink)
      && runtimeLink.gameId === currentGameId
      && runtimeLink.providerKey === receipt.provider.providerKey
      && runtimeLink.gameModeVersion === receipt.provider.gameModeVersion) {
      return { decision: "NO_OP_ALREADY_LINKED", reason: null };
    }
    return { decision: "REPAIR_RUNTIME_LINK", reason: null };
  }

  return { decision: "FAIL_CLOSED", reason: "INITIALIZATION_STATE_CONFLICT" };
}

export const initializationDecisionIdentityFields = REQUEST_IDENTITY_FIELDS;
