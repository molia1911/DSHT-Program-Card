import { Buffer } from "node:buffer";

import { MAX_OPENINGS } from "./opening-presets.mjs";

function projectionError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function cloneSafeJson(value, maxBytes = 4 * 1024 * 1024) {
  const active = new Set();

  function visit(item, path) {
    if (item === null || typeof item === "string" || typeof item === "boolean") return;
    if (typeof item === "number") {
      if (!Number.isFinite(item)) throw new TypeError("Non-finite number at " + path);
      return;
    }
    if (typeof item !== "object") throw new TypeError("Unsupported JSON value at " + path);
    if (active.has(item)) throw new TypeError("Circular reference at " + path);

    if (Array.isArray(item)) {
      active.add(item);
      const keys = Reflect.ownKeys(item).filter(key => key !== "length");
      for (const key of keys) {
        if (typeof key !== "string" || !/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= item.length) {
          throw new TypeError("Extra array property at " + path);
        }
        const descriptor = Object.getOwnPropertyDescriptor(item, key);
        if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) {
          throw new TypeError("Invalid array property at " + path);
        }
      }
      for (let index = 0; index < item.length; index += 1) {
        if (!Object.hasOwn(item, index)) throw new TypeError("Sparse array at " + path);
        visit(item[index], path + "[" + index + "]");
      }
      active.delete(item);
      return;
    }

    const prototype = Object.getPrototypeOf(item);
    if (prototype !== Object.prototype && prototype !== null) throw new TypeError("Non-plain object at " + path);
    active.add(item);
    for (const key of Reflect.ownKeys(item)) {
      if (typeof key !== "string") throw new TypeError("Symbol property at " + path);
      const descriptor = Object.getOwnPropertyDescriptor(item, key);
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) {
        throw new TypeError("Invalid object property at " + path + "." + key);
      }
      visit(descriptor.value, path + "." + key);
    }
    active.delete(item);
  }

  let encoded;
  try {
    visit(value, "$");
    encoded = JSON.stringify(value);
    if (typeof encoded !== "string" || Buffer.byteLength(encoded, "utf8") > maxBytes) {
      throw new TypeError("Projection exceeds its JSON byte budget");
    }
    return JSON.parse(encoded);
  } catch (cause) {
    throw projectionError(
      "OPENING_SESSION_CLIENT_PROJECTION_INVALID",
      "Opening Session client state must be lossless JSON within 4 MiB",
      cause,
    );
  }
}

function optionalOwn(source, key, target, targetKey = key) {
  if (Object.hasOwn(source, key) && source[key] !== undefined) target[targetKey] = source[key];
}

function projectTargetCard(targetCard) {
  if (targetCard === null || targetCard === undefined) return null;
  if (!isPlainObject(targetCard)
    || typeof targetCard.cardId !== "string"
    || !targetCard.cardId.trim()) {
    throw projectionError("OPENING_SESSION_CLIENT_STATE_INVALID", "Session targetCard requires a non-empty cardId");
  }
  const result = { cardId: targetCard.cardId };
  if (typeof targetCard.name === "string" && targetCard.name) result.name = targetCard.name;
  if (targetCard.identity !== undefined) {
    if (!isPlainObject(targetCard.identity)) {
      throw projectionError(
        "OPENING_SESSION_CLIENT_STATE_INVALID",
        "Session targetCard identity must be an object",
      );
    }
    const identity = {};
    for (const field of ["description", "personality", "scenario"]) {
      const value = targetCard.identity[field];
      if (value === undefined) continue;
      if (typeof value !== "string" || value.length > 1_500) {
        throw projectionError(
          "OPENING_SESSION_CLIENT_STATE_INVALID",
          "Session targetCard identity text is invalid",
        );
      }
      if (value) identity[field] = value;
    }
    const titles = targetCard.identity.worldbookTitles;
    if (titles !== undefined) {
      if (!Array.isArray(titles)
        || titles.length > 20
        || titles.some(title => typeof title !== "string" || !title || title.length > 120)) {
        throw projectionError(
          "OPENING_SESSION_CLIENT_STATE_INVALID",
          "Session targetCard worldbook titles are invalid",
        );
      }
      identity.worldbookTitles = [...titles];
    }
    const openingOptions = targetCard.identity.openingOptions;
    if (openingOptions !== undefined) {
      if (!Array.isArray(openingOptions)
        || openingOptions.length === 0
        || openingOptions.length > MAX_OPENINGS
        || openingOptions.some((option, index) =>
          !isPlainObject(option)
          || option.id !== (index === 0 ? "primary" : "alternate-" + index)
          || option.index !== index
          || typeof option.label !== "string"
          || !option.label.trim()
          || option.label.length > 64
          || typeof option.preview !== "string"
          || !option.preview.trim()
          || option.preview.length > 400)) {
        throw projectionError(
          "OPENING_SESSION_CLIENT_STATE_INVALID",
          "Session targetCard opening options are invalid",
        );
      }
      identity.openingOptions = openingOptions.map(option => ({
        id: option.id,
        index: option.index,
        label: option.label,
        preview: option.preview,
      }));
    }
    if (Object.keys(identity).length) result.identity = identity;
  }
  return result;
}

function projectProfiles(eligibleProfiles) {
  if (!Array.isArray(eligibleProfiles) || eligibleProfiles.length === 0) {
    throw projectionError(
      "OPENING_SESSION_CLIENT_STATE_INVALID",
      "An editable Opening Session must expose at least one eligible Profile",
    );
  }
  const seen = new Set();
  return eligibleProfiles.map(profile => {
    if (!isPlainObject(profile)
      || typeof profile.id !== "string" || !profile.id.trim()
      || typeof profile.version !== "string" || !profile.version.trim()) {
      throw projectionError(
        "OPENING_SESSION_CLIENT_STATE_INVALID",
        "Eligible Profile candidates require exact non-empty IDs and versions",
      );
    }
    const key = profile.id + "@" + profile.version;
    if (seen.has(key)) {
      throw projectionError("OPENING_SESSION_CLIENT_STATE_INVALID", "Eligible Profile candidates must be unique");
    }
    seen.add(key);
    return { id: profile.id, version: profile.version };
  });
}

function projectProfileRef(profileRef, allowedProfiles) {
  if (profileRef === null || profileRef === undefined) return null;
  if (!isPlainObject(profileRef)
    || typeof profileRef.id !== "string"
    || typeof profileRef.version !== "string"
    || !allowedProfiles.some(item => item.id === profileRef.id && item.version === profileRef.version)) {
    throw projectionError(
      "OPENING_SESSION_CLIENT_STATE_INVALID",
      "Selected Profile must exactly match one of the eligible candidates",
    );
  }
  return { id: profileRef.id, version: profileRef.version };
}

const DRAFT_FIELDS = Object.freeze([
  "draftId",
  "openingSessionId",
  "revision",
  "profileRef",
  "enabledModules",
  "modules",
  "entities",
  "sources",
  "customData",
  "uiState",
  "updatedAt",
]);

function projectDraft(draft, sessionId, selectedProfile) {
  if (draft === null || draft === undefined) return null;
  if (!isPlainObject(draft)
    || typeof draft.draftId !== "string" || !draft.draftId.trim()
    || draft.openingSessionId !== sessionId
    || !Number.isSafeInteger(draft.revision) || draft.revision < 1
    || !isPlainObject(draft.profileRef)
    || !selectedProfile
    || draft.profileRef.id !== selectedProfile.id
    || draft.profileRef.version !== selectedProfile.version) {
    throw projectionError(
      "OPENING_SESSION_CLIENT_STATE_INVALID",
      "Persisted Draft identity, revision, Session, and Profile must be valid before projection",
    );
  }

  const result = {};
  for (const field of DRAFT_FIELDS) optionalOwn(draft, field, result);
  return cloneSafeJson(result);
}

/**
 * Player-visible allowlist projection for the Stage 1 Host RPC boundary.
 *
 * It deliberately excludes compatibilitySnapshot, resolvedSnapshot,
 * initializationAttempt, runtimeLink, provider internals and arbitrary
 * envelope fields. Editable Draft content is limited to the documented Draft
 * contract fields; arbitrary owner/envelope data is never copied to the UI.
 */
export function projectOpeningSessionClientState({ operation, gameId, state } = {}) {
  if (!["read", "selectProfile", "saveDraft", "prepareInitialization"].includes(operation)) {
    throw projectionError("OPENING_SESSION_CLIENT_OPERATION_UNSUPPORTED", "Unsupported Stage 1 client projection operation");
  }
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw projectionError("INVALID_GAME_ID", "A non-empty gameId is required");
  }
  if (!isPlainObject(state)
    || !Number.isSafeInteger(state.repositoryRevision)
    || state.repositoryRevision < 0
    || !isPlainObject(state.openingSession)
    || typeof state.openingSession.openingSessionId !== "string"
    || !state.openingSession.openingSessionId.trim()
    || typeof state.openingSession.status !== "string") {
    throw projectionError("OPENING_SESSION_CLIENT_STATE_INVALID", "A valid persisted Opening Session state is required");
  }

  const session = state.openingSession;
  const eligibleProfiles = projectProfiles(session.eligibleProfiles);
  const profileRef = projectProfileRef(session.profileRef, eligibleProfiles);
  const draft = projectDraft(state.draft, session.openingSessionId, profileRef);

  const openingSession = {
    openingSessionId: session.openingSessionId,
    status: session.status,
    eligibleProfiles,
    profileRef,
    draftRef: null,
    targetCard: projectTargetCard(session.targetCard),
  };
  if (session.draftRef !== null && session.draftRef !== undefined) {
    if (!isPlainObject(session.draftRef)
      || !draft
      || session.draftRef.draftId !== draft.draftId
      || session.draftRef.revision !== draft.revision) {
      throw projectionError("OPENING_SESSION_CLIENT_STATE_INVALID", "Session draftRef must match the persisted Draft");
    }
    openingSession.draftRef = {
      draftId: session.draftRef.draftId,
      revision: session.draftRef.revision,
    };
  }

  for (const field of ["createdAt", "updatedAt"]) {
    if (Object.hasOwn(session, field)) openingSession[field] = session[field];
  }

  return cloneSafeJson({
    gameId,
    repositoryRevision: state.repositoryRevision,
    openingSession,
    draft,
  });
}
