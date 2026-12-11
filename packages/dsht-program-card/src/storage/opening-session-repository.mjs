import { isDeepStrictEqual } from "node:util";

export const STORAGE_SCHEMA_VERSION = 1;
export const DEFAULT_OPENING_DATA_MAX_BYTES = 224 * 1024;

const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function repositoryError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function cloneJsonValue(value) {
  return structuredClone(value);
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertJsonValue(value, path = "$", active = new WeakSet()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw repositoryError("INVALID_JSON_DATA", "Non-finite number at " + path);
    }
    return;
  }
  if (typeof value !== "object") {
    throw repositoryError("INVALID_JSON_DATA", "Unsupported JSON value at " + path);
  }
  if (active.has(value)) {
    throw repositoryError("INVALID_JSON_DATA", "Circular value at " + path);
  }

  active.add(value);
  try {
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) {
        if (!hasOwn(value, index)) {
          throw repositoryError("INVALID_JSON_DATA", "Sparse array at " + path);
        }
        assertJsonValue(value[index], path + "[" + index + "]", active);
      }
      const extraKeys = Reflect.ownKeys(value).filter(
        key => key !== "length" && !(typeof key === "string" && /^(0|[1-9][0-9]*)$/.test(key) && Number(key) < value.length)
      );
      if (extraKeys.length) {
        throw repositoryError("INVALID_JSON_DATA", "Non-index array properties at " + path);
      }
      return;
    }

    if (!isPlainObject(value)) {
      throw repositoryError("INVALID_JSON_DATA", "Non-plain object at " + path);
    }
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== "string") {
        throw repositoryError("INVALID_JSON_DATA", "Symbol object key at " + path);
      }
      assertJsonValue(value[key], path + "." + key, active);
    }
  } finally {
    active.delete(value);
  }
}

function serializedByteLength(value) {
  assertJsonValue(value);
  let serialized;
  try {
    serialized = JSON.stringify(value);
  } catch (cause) {
    throw repositoryError("INVALID_JSON_DATA", "JSON serialization failed", cause);
  }
  if (typeof serialized !== "string") {
    throw repositoryError("INVALID_JSON_DATA", "Value did not serialize to JSON");
  }
  return Buffer.byteLength(serialized, "utf8");
}

export function createEmptyOpeningSessionEnvelope() {
  return {
    storageSchemaVersion: STORAGE_SCHEMA_VERSION,
    repositoryRevision: 0,
    resolvedRevisionCounter: 0,
    openingSession: null,
    draft: null,
    resolvedSnapshot: null,
  };
}

function draftReference(draft) {
  return { draftId: draft.draftId, revision: draft.revision };
}

function resolvedReference(snapshot) {
  return {
    resolvedSnapshotId: snapshot.resolvedSnapshotId,
    resolvedRevision: snapshot.resolvedRevision,
    sourceDraft: cloneJsonValue(snapshot.sourceDraft),
    resolverVersion: snapshot.resolverVersion,
    resolvedDigest: snapshot.resolvedDigest,
    status: snapshot.status,
    confirmedAt: snapshot.confirmedAt,
  };
}

export function validateOpeningSessionEnvelope(record) {
  if (!isPlainObject(record)) {
    throw repositoryError("INVALID_STORAGE_ENVELOPE", "Storage envelope must be an object");
  }

  const expectedKeys = [
    "storageSchemaVersion",
    "repositoryRevision",
    "resolvedRevisionCounter",
    "openingSession",
    "draft",
    "resolvedSnapshot",
  ];
  const actualKeys = Object.keys(record).sort();
  if (!isDeepStrictEqual(actualKeys, [...expectedKeys].sort())) {
    throw repositoryError("INVALID_STORAGE_ENVELOPE", "Unexpected storage envelope fields");
  }
  if (record.storageSchemaVersion !== STORAGE_SCHEMA_VERSION) {
    throw repositoryError("UNSUPPORTED_STORAGE_SCHEMA", "Unsupported storage schema version");
  }
  if (!Number.isSafeInteger(record.repositoryRevision) || record.repositoryRevision < 0) {
    throw repositoryError("INVALID_REPOSITORY_REVISION", "Invalid Repository revision");
  }
  if (!Number.isSafeInteger(record.resolvedRevisionCounter) || record.resolvedRevisionCounter < 0) {
    throw repositoryError("INVALID_RESOLVED_REVISION_COUNTER", "Invalid Resolved Snapshot revision counter");
  }

  const session = record.openingSession;
  const draft = record.draft;
  const snapshot = record.resolvedSnapshot;
  if (session === null) {
    if (draft !== null || snapshot !== null || record.resolvedRevisionCounter !== 0) {
      throw repositoryError("ORPHANED_OPENING_DATA", "Opening data exists without a Session");
    }
    return true;
  }
  if (!isPlainObject(session) || typeof session.openingSessionId !== "string" || !session.openingSessionId) {
    throw repositoryError("INVALID_OPENING_SESSION", "Invalid Opening Session identity");
  }

  if (draft === null) {
    if (session.draftRef !== null) {
      throw repositoryError("DRAFT_REFERENCE_WITHOUT_DRAFT", "Session points to a missing Draft");
    }
  } else {
    if (!isPlainObject(draft)) {
      throw repositoryError("INVALID_DRAFT", "Draft must be an object");
    }
    if (draft.openingSessionId !== session.openingSessionId) {
      throw repositoryError("DRAFT_SESSION_MISMATCH", "Draft belongs to another Session");
    }
    if (typeof draft.draftId !== "string" || !draft.draftId) {
      throw repositoryError("INVALID_DRAFT_ID", "Draft ID is required");
    }
    if (!Number.isSafeInteger(draft.revision) || draft.revision < 1) {
      throw repositoryError("INVALID_DRAFT_REVISION", "Invalid Draft revision");
    }
    if (!isDeepStrictEqual(session.draftRef, draftReference(draft))) {
      throw repositoryError("DRAFT_REFERENCE_MISMATCH", "Session Draft reference is stale");
    }
  }

  if (snapshot === null) {
    if (session.resolvedRef !== null) {
      throw repositoryError("RESOLVED_REFERENCE_WITHOUT_SNAPSHOT", "Session points to a missing Snapshot");
    }
  } else {
    if (!isPlainObject(snapshot)) {
      throw repositoryError("INVALID_RESOLVED_SNAPSHOT", "Resolved Snapshot metadata must be an object");
    }
    if (typeof snapshot.resolvedSnapshotId !== "string" || !snapshot.resolvedSnapshotId) {
      throw repositoryError("INVALID_RESOLVED_SNAPSHOT_ID", "Resolved Snapshot ID is required");
    }
    if (!Number.isSafeInteger(snapshot.resolvedRevision)
      || snapshot.resolvedRevision < 1
      || snapshot.resolvedRevision !== record.resolvedRevisionCounter) {
      throw repositoryError("INVALID_RESOLVED_REVISION", "Resolved Snapshot revision must match the Session counter");
    }
    if (!isPlainObject(snapshot.sourceDraft)
      || typeof snapshot.sourceDraft.draftId !== "string"
      || !Number.isSafeInteger(snapshot.sourceDraft.draftRevision)
      || snapshot.sourceDraft.draftRevision < 1) {
      throw repositoryError("INVALID_RESOLVED_SOURCE_DRAFT", "Resolved Snapshot source Draft is invalid");
    }
    if (!draft
      || snapshot.sourceDraft.draftId !== draft.draftId
      || snapshot.sourceDraft.draftRevision !== draft.revision) {
      throw repositoryError(
        "RESOLVED_SOURCE_DRAFT_MISMATCH",
        "Resolved Snapshot must reference the currently saved Draft ID and revision",
      );
    }
    if (!Number.isSafeInteger(snapshot.resolverVersion) || snapshot.resolverVersion < 1) {
      throw repositoryError("INVALID_RESOLVER_VERSION", "Invalid resolver version");
    }
    if (typeof snapshot.resolvedDigest !== "string" || !/^sha256:[0-9a-f]{64}$/i.test(snapshot.resolvedDigest)) {
      throw repositoryError("INVALID_RESOLVED_DIGEST", "Resolved Snapshot digest must be SHA-256");
    }
    if (snapshot.status !== "frozen" || !Number.isSafeInteger(snapshot.confirmedAt) || snapshot.confirmedAt < 0) {
      throw repositoryError("INVALID_RESOLVED_STATUS", "Resolved Snapshot must be frozen and confirmed");
    }
    if (!isDeepStrictEqual(session.resolvedRef, resolvedReference(snapshot))) {
      throw repositoryError("RESOLVED_REFERENCE_MISMATCH", "Session Resolved reference is stale");
    }
  }

  assertJsonValue(record);
  return true;
}

function validateGameId(gameId) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw repositoryError("INVALID_GAME_ID", "gameId must be a non-empty string");
  }
}

function validateExpectedRepositoryRevision(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw repositoryError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
  }
}

function validateExpectedSessionId(value) {
  if (value !== null && (typeof value !== "string" || !value)) {
    throw repositoryError("EXPECTED_SESSION_ID_REQUIRED", "Expected Opening Session ID must be a string or null");
  }
}

function validateExpectedObjectRevision(value, name) {
  if (value !== null && (!Number.isSafeInteger(value) || value < 0)) {
    throw repositoryError("INVALID_EXPECTED_" + name.toUpperCase() + "_REVISION", "Invalid expected " + name + " revision");
  }
}

function createPerGameQueue() {
  const tails = new Map();

  return function run(gameId, operation) {
    const previous = tails.get(gameId) || Promise.resolve();
    const result = previous.catch(() => {}).then(operation);
    const settledTail = result.then(() => undefined, () => undefined);
    tails.set(gameId, settledTail);

    return result.finally(() => {
      if (tails.get(gameId) === settledTail) tails.delete(gameId);
    });
  };
}

export function createOpeningSessionRepository({
  tavern,
  maxBytes = DEFAULT_OPENING_DATA_MAX_BYTES,
} = {}) {
  if (!tavern || typeof tavern.readGameData !== "function" || typeof tavern.saveGameData !== "function") {
    throw new TypeError("Opening Session Repository requires ctx.tavern readGameData/saveGameData methods");
  }
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new TypeError("maxBytes must be a positive safe integer");
  }

  const runInGameQueue = createPerGameQueue();

  async function readStored(gameId) {
    // Keep the method call on tavern: DSH resolves the current plugin Owner from this.
    const stored = await tavern.readGameData({ gameId });
    if (stored === null) return createEmptyOpeningSessionEnvelope();
    validateOpeningSessionEnvelope(stored);
    return cloneJsonValue(stored);
  }

  async function read({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => readStored(gameId));
  }

  async function transact({
    gameId,
    expectedRepositoryRevision,
    expectedOpeningSessionId,
    change,
    draftWrite = null,
    resolvedWrite = null,
  } = {}) {
    validateGameId(gameId);
    validateExpectedRepositoryRevision(expectedRepositoryRevision);
    validateExpectedSessionId(expectedOpeningSessionId);
    if (typeof change !== "function") {
      throw repositoryError("TRUSTED_CHANGE_REQUIRED", "Repository changes must be trusted server-side functions");
    }
    if (draftWrite !== null && resolvedWrite?.mode === "freeze") {
      throw repositoryError("MUTATION_SCOPE_CONFLICT", "Save the Draft before freezing a Resolved Snapshot");
    }
    if (draftWrite !== null) {
      if (!isPlainObject(draftWrite) || !hasOwn(draftWrite, "expectedRevision")) {
        throw repositoryError("EXPECTED_DRAFT_REVISION_REQUIRED", "Draft write requires expectedRevision");
      }
      validateExpectedObjectRevision(draftWrite.expectedRevision, "draft");
    }
    if (resolvedWrite !== null) {
      if (!isPlainObject(resolvedWrite)
        || !hasOwn(resolvedWrite, "expectedRevision")
        || !["freeze", "unfreeze"].includes(resolvedWrite.mode)) {
        throw repositoryError("EXPECTED_RESOLVED_REVISION_REQUIRED", "Resolved Snapshot write requires mode and expectedRevision");
      }
      validateExpectedObjectRevision(resolvedWrite.expectedRevision, "resolved");
    }

    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      if (current.repositoryRevision !== expectedRepositoryRevision) {
        throw repositoryError(
          "REPOSITORY_REVISION_CONFLICT",
          "Expected Repository revision " + expectedRepositoryRevision + ", found " + current.repositoryRevision,
        );
      }

      const actualSessionId = current.openingSession?.openingSessionId ?? null;
      if (actualSessionId !== expectedOpeningSessionId) {
        throw repositoryError("OPENING_SESSION_CONFLICT", "Opening Session ID does not match");
      }

      const actualDraftRevision = current.draft?.revision ?? null;
      if (draftWrite !== null && actualDraftRevision !== draftWrite.expectedRevision) {
        throw repositoryError("DRAFT_REVISION_CONFLICT", "Draft revision does not match");
      }

      const actualResolvedRevision = current.resolvedRevisionCounter;
      if (resolvedWrite !== null && actualResolvedRevision !== resolvedWrite.expectedRevision) {
        throw repositoryError("RESOLVED_REVISION_CONFLICT", "Resolved Snapshot revision does not match");
      }
      if (draftWrite !== null && current.resolvedSnapshot !== null
        && resolvedWrite?.mode !== "unfreeze") {
        throw repositoryError("DRAFT_FROZEN", "A frozen Draft must be explicitly unfrozen before editing");
      }
      const candidate = cloneJsonValue(current);
      const beforeDraft = cloneJsonValue(current.draft);
      const beforeDraftRef = cloneJsonValue(current.openingSession?.draftRef ?? null);
      const beforeSnapshot = cloneJsonValue(current.resolvedSnapshot);
      const beforeResolvedRef = cloneJsonValue(current.openingSession?.resolvedRef ?? null);

      const changeResult = change(candidate);
      if (changeResult && typeof changeResult.then === "function") {
        throw repositoryError("ASYNC_CHANGE_NOT_ALLOWED", "Repository change functions must be synchronous and side-effect free");
      }

      const candidateSession = candidate.openingSession;
      const candidateSessionId = candidateSession?.openingSessionId ?? null;
      if (!isPlainObject(candidateSession) || typeof candidateSessionId !== "string" || !candidateSessionId) {
        throw repositoryError("OPENING_SESSION_REQUIRED", "A committed Repository record must contain an Opening Session");
      }
      if (actualSessionId !== null && candidateSessionId !== actualSessionId) {
        throw repositoryError("OPENING_SESSION_ID_IMMUTABLE", "Opening Session ID cannot be replaced");
      }

      if (draftWrite !== null) {
        if (!isPlainObject(candidate.draft) || typeof candidate.draft.draftId !== "string" || !candidate.draft.draftId) {
          throw repositoryError("DRAFT_REQUIRED", "Draft write must leave a valid Draft object");
        }
        const nextDraftRevision = actualDraftRevision === null ? 1 : actualDraftRevision + 1;
        candidate.draft.revision = nextDraftRevision;
        candidate.draft.openingSessionId = candidateSessionId;
        candidateSession.draftRef = draftReference(candidate.draft);
      } else if (!isDeepStrictEqual(candidate.draft, beforeDraft)
        || !isDeepStrictEqual(candidateSession.draftRef ?? null, beforeDraftRef)) {
        throw repositoryError("DRAFT_WRITE_SCOPE_REQUIRED", "Draft changes require an expected Draft revision");
      }

      if (resolvedWrite?.mode === "freeze") {
        if (current.resolvedSnapshot !== null) {
          throw repositoryError("RESOLVED_SNAPSHOT_ALREADY_FROZEN", "Unfreeze the current Snapshot before freezing another");
        }
        if (!isPlainObject(candidate.resolvedSnapshot)) {
          throw repositoryError("RESOLVED_SNAPSHOT_REQUIRED", "Resolved Snapshot write must leave metadata");
        }
        const sourceDraft = candidate.resolvedSnapshot.sourceDraft;
        if (!candidate.draft
          || sourceDraft?.draftId !== candidate.draft.draftId
          || sourceDraft?.draftRevision !== candidate.draft.revision) {
          throw repositoryError(
            "RESOLVED_SOURCE_DRAFT_MISMATCH",
            "Resolved Snapshot must bind the currently saved Draft ID and revision",
          );
        }
        const nextResolvedRevision = actualResolvedRevision + 1;
        candidate.resolvedRevisionCounter = nextResolvedRevision;
        candidate.resolvedSnapshot.resolvedRevision = nextResolvedRevision;
        candidateSession.resolvedRef = resolvedReference(candidate.resolvedSnapshot);
      } else if (resolvedWrite?.mode === "unfreeze") {
        if (current.resolvedSnapshot === null) {
          throw repositoryError("NO_RESOLVED_SNAPSHOT_TO_UNFREEZE", "No frozen Snapshot exists");
        }
        candidate.resolvedSnapshot = null;
        candidateSession.resolvedRef = null;
        candidate.resolvedRevisionCounter = actualResolvedRevision;
      } else if (resolvedWrite === null
        && (!isDeepStrictEqual(candidate.resolvedSnapshot, beforeSnapshot)
          || !isDeepStrictEqual(candidateSession.resolvedRef ?? null, beforeResolvedRef))) {
        throw repositoryError(
          "RESOLVED_WRITE_SCOPE_REQUIRED",
          "Resolved Snapshot changes require an expected Resolved revision",
        );
      }

      candidate.repositoryRevision = current.repositoryRevision + 1;
      validateOpeningSessionEnvelope(candidate);
      const measuredBytes = serializedByteLength(candidate);
      if (measuredBytes > maxBytes) {
        throw repositoryError(
          "GAME_DATA_TOO_LARGE",
          "Opening Session data uses " + measuredBytes + " bytes; limit is " + maxBytes,
        );
      }

      try {
        // saveGameData replaces only this plugin's owner value; the host merges
        // that value into its shared per-game document with other owner values.
        await tavern.saveGameData({ gameId, data: candidate });
      } catch (writeError) {
        let observed;
        try {
          observed = await tavern.readGameData({ gameId });
        } catch (readError) {
          throw repositoryError(
            "WRITE_OUTCOME_UNKNOWN",
            "Game Data write failed and readback is unavailable",
            readError,
          );
        }
        if (isDeepStrictEqual(observed, candidate)) return cloneJsonValue(candidate);
        if (isDeepStrictEqual(observed, current)) throw writeError;
        throw repositoryError(
          "WRITE_OUTCOME_UNKNOWN",
          "Game Data write outcome differs from both old and candidate values",
          writeError,
        );
      }

      let observed;
      try {
        observed = await tavern.readGameData({ gameId });
      } catch (readError) {
        throw repositoryError(
          "WRITE_OUTCOME_UNKNOWN",
          "Game Data was submitted but readback failed",
          readError,
        );
      }
      if (!isDeepStrictEqual(observed, candidate)) {
        throw repositoryError(
          "WRITE_OUTCOME_UNKNOWN",
          "Game Data readback does not match the submitted Repository revision",
        );
      }
      return cloneJsonValue(observed);
    });
  }

  return Object.freeze({ read, transact, maxBytes });
}
