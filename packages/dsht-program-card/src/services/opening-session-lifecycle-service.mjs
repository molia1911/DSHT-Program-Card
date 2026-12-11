import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  decideInitializationRecovery,
  decideInitializationRequest,
  initializationDecisionIdentityFields,
} from "./initialization-decision.mjs";
import { initializationReceiptSemanticErrors } from "./initialization-receipt-validation.mjs";

function serviceError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function cloneValue(value) {
  try {
    return structuredClone(value);
  } catch (cause) {
    throw serviceError(
      "INVALID_INITIAL_OPENING_SESSION",
      "Opening Session input must be structured-cloneable JSON data",
      cause,
    );
  }
}

function validateInitialSession(session, { expectedStatus = "editing" } = {}) {
  if (!isPlainObject(session)) {
    throw serviceError("INVALID_INITIAL_OPENING_SESSION", "Opening Session must be an object");
  }
  if (typeof session.openingSessionId !== "string" || !session.openingSessionId.trim()) {
    throw serviceError("INVALID_OPENING_SESSION_ID", "Opening Session ID must be a non-empty string");
  }
  if (session.status !== expectedStatus) {
    throw serviceError("INVALID_INITIAL_SESSION_STATUS", "A new Opening Session must start in " + expectedStatus + " status");
  }
  for (const field of ["draftRef", "resolvedRef", "initializationAttempt", "profileRef"]) {
    if (session[field] !== null) {
      throw serviceError(
        "INVALID_INITIAL_SESSION_STATE",
        "A new Opening Session must not contain an existing " + field,
      );
    }
  }
  if (!Array.isArray(session.eligibleProfiles) || session.eligibleProfiles.length === 0) {
    throw serviceError("NO_ELIGIBLE_PROFILES", "A new Opening Session must contain at least one eligible Profile");
  }
  const seenProfiles = new Set();
  for (const candidate of session.eligibleProfiles) {
    if (!isPlainObject(candidate)
      || typeof candidate.id !== "string" || !candidate.id.trim()
      || typeof candidate.version !== "string" || !candidate.version.trim()) {
      throw serviceError("INVALID_ELIGIBLE_PROFILE", "Eligible Profiles require exact non-empty IDs and versions");
    }
    const key = candidate.id + "@" + candidate.version;
    if (seenProfiles.has(key)) {
      throw serviceError("DUPLICATE_ELIGIBLE_PROFILE", "Eligible Profile entries must be unique by ID and version");
    }
    seenProfiles.add(key);
  }
}

function sameContainerCreationContext(existing, candidate) {
  if (!isPlainObject(existing) || !isPlainObject(candidate)) return false;

  const normalizeCompatibility = value => {
    if (!isPlainObject(value)) return value;
    const normalized = cloneValue(value);
    // The timestamp is diagnostic metadata, not a compatibility identity.
    delete normalized.computedAt;
    return normalized;
  };

  const normalize = session => ({
    schemaVersion: session.schemaVersion,
    targetCard: session.targetCard,
    targetCardRevision: session.targetCardRevision,
    targetFingerprint: session.targetFingerprint ?? null,
    eligibleProfiles: session.eligibleProfiles,
    compatibilitySnapshot: normalizeCompatibility(session.compatibilitySnapshot),
    runtimeLink: session.runtimeLink,
  });

  return isDeepStrictEqual(normalize(existing), normalize(candidate));
}

function validateSessionProfileBindings(record) {
  const session = record.openingSession;
  const draft = record.draft;
  if (session === null) return;

  if (!Array.isArray(session.eligibleProfiles)) {
    throw serviceError("INVALID_ELIGIBLE_PROFILES", "Opening Session eligibleProfiles must be an array");
  }

  const selected = session.profileRef;
  if (selected !== null) {
    if (!isPlainObject(selected)
      || typeof selected.id !== "string" || !selected.id.trim()
      || typeof selected.version !== "string" || !selected.version.trim()) {
      throw serviceError("INVALID_PROFILE_REF", "Opening Session Profile reference is invalid");
    }
    const eligible = session.eligibleProfiles.some(candidate =>
      candidate.id === selected.id && candidate.version === selected.version,
    );
    if (!eligible) {
      throw serviceError("PROFILE_NOT_ELIGIBLE", "Stored Profile selection is not in the Session's eligible candidates");
    }
  }

  if (draft !== null) {
    if (selected === null) {
      throw serviceError("PROFILE_NOT_SELECTED", "A persisted Draft cannot exist before Profile selection");
    }
    if (!isPlainObject(draft.profileRef)
      || draft.profileRef.id !== selected.id
      || draft.profileRef.version !== selected.version) {
      throw serviceError("DRAFT_PROFILE_MISMATCH", "Persisted Draft Profile does not match the Session's selected Profile");
    }
  }
}

function toStateView(record) {
  validateSessionProfileBindings(record);
  return {
    repositoryRevision: record.repositoryRevision,
    resolvedRevisionCounter: record.resolvedRevisionCounter,
    openingSession: cloneValue(record.openingSession),
    draft: cloneValue(record.draft),
    resolvedSnapshot: cloneValue(record.resolvedSnapshot),
  };
}

function requestFromAttempt(attempt) {
  const fields = ["kind", "schemaVersion", ...initializationDecisionIdentityFields];
  return Object.fromEntries(fields.map(field => [field, attempt[field]]));
}

function validateReceiptForSucceededReconciliation({
  currentRecord,
  openingSessionId,
  gameModeState,
  resolvedConfiguration,
  runtimeEntityRegistry,
}) {
  const session = currentRecord.openingSession;
  const attempt = session?.initializationAttempt;
  if (!isPlainObject(attempt)
    || !["submitting", "outcome_unknown", "succeeded"].includes(attempt.status)) {
    throw serviceError(
      "INITIALIZATION_ATTEMPT_NOT_SUCCEEDED",
      "Only a dispatched or previously succeeded attempt can be reconciled from a playable Receipt",
    );
  }

  const request = requestFromAttempt(attempt);
  const dispatchDecision = decideInitializationRequest({
    gameModeState,
    attempt,
    request,
    snapshotFrozen: currentRecord.resolvedSnapshot?.status === "frozen",
  });
  if (dispatchDecision.decision !== "ALREADY_COMPLETED") {
    throw serviceError(
      "GAME_MODE_SUCCESS_EVIDENCE_INVALID",
      "The authoritative playable GameMode state does not contain a Receipt for this exact Request",
    );
  }

  if (session?.openingSessionId !== openingSessionId
    || !["initializing", "runtime_linked"].includes(session?.status)
    || !currentRecord.draft
    || !currentRecord.resolvedSnapshot
    || currentRecord.resolvedSnapshot.status !== "frozen"
    || attempt.resolvedSnapshotId !== currentRecord.resolvedSnapshot.resolvedSnapshotId
    || attempt.resolvedRevision !== currentRecord.resolvedSnapshot.resolvedRevision
    || attempt.draftId !== currentRecord.draft.draftId
    || attempt.draftRevision !== currentRecord.draft.revision
    || attempt.resolverVersion !== currentRecord.resolvedSnapshot.resolverVersion
    || attempt.resolvedDigest !== currentRecord.resolvedSnapshot.resolvedDigest) {
    throw serviceError(
      "INITIALIZATION_ATTEMPT_BINDING_MISMATCH",
      "The attempt no longer identifies the current frozen Draft and Snapshot",
    );
  }

  const receipt = gameModeState.initializationReceipt;
  const errors = initializationReceiptSemanticErrors({
    receipt,
    request,
    resolvedConfiguration,
    gameModeState,
    runtimeEntityRegistry,
  });
  if (errors.length) {
    const error = serviceError(
      "INITIALIZATION_RECEIPT_SEMANTIC_MISMATCH",
      "Initialization Receipt failed cross-object or runtime entity validation",
    );
    error.details = errors;
    throw error;
  }
  return { attempt, request, receipt };
}


/**
 * Owns the first narrow set of Opening Session lifecycle commands.
 *
 * This service deliberately exposes no generic transact/save method. Higher
 * layers must use explicit lifecycle commands rather than mutate the envelope.
 */
export function createOpeningSessionLifecycleService({ repository, idFactory = randomUUID, clock = Date.now } = {}) {
  if (!repository
    || typeof repository.read !== "function"
    || typeof repository.transact !== "function") {
    throw new TypeError("Opening Session Lifecycle Service requires a Repository read/transact interface");
  }

  async function getState({ gameId } = {}) {
    const record = await repository.read({ gameId });
    return toStateView(record);
  }

  async function createContainerSession({
    gameId,
    expectedRepositoryRevision,
    targetCard,
    targetCardRevision,
    targetFingerprint = null,
    eligibleProfiles,
    compatibilitySnapshot,
    runtimeLink,
  } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw serviceError("INVALID_GAME_ID", "GameMode gameId is required");
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision) || expectedRepositoryRevision < 0) {
      throw serviceError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
    }
    if (!isPlainObject(targetCard)
      || typeof targetCard.cardId !== "string"
      || !targetCard.cardId.trim()) {
      throw serviceError("INVALID_TARGET_CARD", "Target card requires a non-empty cardId");
    }
    if (!(typeof targetCardRevision === "string" && targetCardRevision.trim())
      && !(Number.isSafeInteger(targetCardRevision) && targetCardRevision >= 0)) {
      throw serviceError("INVALID_TARGET_CARD_REVISION", "Target card revision must be a non-empty string or non-negative integer");
    }
    if (targetFingerprint !== null && typeof targetFingerprint !== "string") {
      throw serviceError("INVALID_TARGET_FINGERPRINT", "Target fingerprint must be a string or null");
    }
    if (!isPlainObject(compatibilitySnapshot)) {
      throw serviceError("INVALID_COMPATIBILITY_SNAPSHOT", "Compatibility snapshot must be an object");
    }
    if (!isPlainObject(runtimeLink)
      || runtimeLink.gameId !== gameId
      || typeof runtimeLink.providerKey !== "string"
      || !runtimeLink.providerKey.trim()
      || !Number.isSafeInteger(runtimeLink.gameModeVersion)
      || runtimeLink.gameModeVersion < 1) {
      throw serviceError("INVALID_INITIAL_RUNTIME_LINK", "Initial Runtime Link must identify this gameId and a valid Provider/version");
    }

    const creationContext = {
      targetCard: cloneValue(targetCard),
      targetCardRevision: cloneValue(targetCardRevision),
      targetFingerprint,
      eligibleProfiles: cloneValue(eligibleProfiles),
      compatibilitySnapshot: cloneValue(compatibilitySnapshot),
      runtimeLink: cloneValue(runtimeLink),
    };

    // Validate the complete initial Session shape before allocating its durable
    // identity. Invalid candidates must not consume an ID or write any data.
    validateInitialSession({
      schemaVersion: 2,
      openingSessionId: "container-preflight",
      status: "container_preparing",
      ...creationContext,
      profileRef: null,
      draftRef: null,
      resolvedRef: null,
      initializationAttempt: null,
      createdAt: 0,
      updatedAt: 0,
    }, { expectedStatus: "container_preparing" });

    const preflight = await repository.read({ gameId });

    // A duplicate DSH create callback must reuse the original Session even
    // when the caller's original expected revision is now stale. Reuse is
    // read-only; an empty record still requires an exact revision to create.
    if (preflight.openingSession !== null) {
      const existing = preflight.openingSession;
      if (!sameContainerCreationContext(existing, {
        schemaVersion: 2,
        ...creationContext,
      }) || !["container_preparing", "editing"].includes(existing.status)) {
        throw serviceError(
          "OPENING_SESSION_CREATE_CONFLICT",
          "This GameMode already has an Opening Session with a different creation context or lifecycle state",
        );
      }
      return {
        state: toStateView(preflight),
        created: false,
        reused: true,
      };
    }

    if (preflight.repositoryRevision !== expectedRepositoryRevision) {
      throw serviceError("REPOSITORY_REVISION_CONFLICT", "Repository changed before container Session preparation");
    }

    if (typeof idFactory !== "function") {
      throw serviceError("INVALID_ID_FACTORY", "Opening Session ID factory must be a function");
    }
    const openingSessionId = idFactory();
    if (typeof openingSessionId !== "string" || !openingSessionId.trim() || openingSessionId.length > 128) {
      throw serviceError("INVALID_GENERATED_ID", "Opening Session ID must be a non-empty opaque ID of at most 128 characters");
    }
    const timestamp = clock();
    if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
      throw serviceError("INVALID_CLOCK_VALUE", "Clock must return a non-negative integer timestamp");
    }

    const candidateSession = {
      schemaVersion: 2,
      openingSessionId,
      status: "container_preparing",
      ...creationContext,
      profileRef: null,
      draftRef: null,
      resolvedRef: null,
      initializationAttempt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    let record;
    try {
      record = await repository.transact({
        gameId,
        expectedRepositoryRevision,
        expectedOpeningSessionId: null,
        change(current) {
          if (current.openingSession !== null) {
            throw serviceError("OPENING_SESSION_CREATE_CONFLICT", "An Opening Session was created while preparing the container");
          }
          current.openingSession = candidateSession;
        },
      });
    } catch (error) {
      if (error?.code !== "REPOSITORY_REVISION_CONFLICT") throw error;
      const observed = await repository.read({ gameId });
      if (observed.openingSession
        && ["container_preparing", "editing"].includes(observed.openingSession.status)
        && sameContainerCreationContext(observed.openingSession, candidateSession)) {
        return {
          state: toStateView(observed),
          created: false,
          reused: true,
        };
      }
      throw error;
    }
    return {
      state: toStateView(record),
      created: true,
      reused: false,
    };
  }

  async function markContainerRegistered({
    gameId,
    openingSessionId,
    expectedRepositoryRevision,
    gameModeState,
  } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw serviceError("INVALID_GAME_ID", "GameMode gameId is required");
    }
    if (typeof openingSessionId !== "string" || !openingSessionId.trim()) {
      throw serviceError("INVALID_OPENING_SESSION_ID", "Opening Session ID must be a non-empty string");
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision) || expectedRepositoryRevision < 0) {
      throw serviceError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
    }
    if (!isPlainObject(gameModeState)
      || gameModeState.openingSessionId !== openingSessionId
      || gameModeState.lifecycle?.phase !== "opening_pending"
      || gameModeState.initializationReceipt !== null) {
      throw serviceError(
        "GAME_MODE_CONTAINER_EVIDENCE_INVALID",
        "Container registration requires matching authoritative opening_pending state with explicit null Receipt",
      );
    }

    const preflight = await repository.read({ gameId });
    if (preflight.repositoryRevision !== expectedRepositoryRevision) {
      throw serviceError("REPOSITORY_REVISION_CONFLICT", "Repository changed before container registration");
    }
    if (preflight.openingSession?.openingSessionId !== openingSessionId) {
      throw serviceError("OPENING_SESSION_CONFLICT", "Opening Session ID does not match the stored Session");
    }
    const session = preflight.openingSession;
    if (session.runtimeLink?.gameId !== gameId) {
      throw serviceError("RUNTIME_LINK_GAME_ID_MISMATCH", "The pending Session Runtime Link belongs to another gameId");
    }
    if (session.status === "editing") {
      return {
        state: toStateView(preflight),
        registered: false,
      };
    }
    if (session.status !== "container_preparing"
      || preflight.draft !== null
      || preflight.resolvedSnapshot !== null
      || session.profileRef !== null
      || session.draftRef !== null
      || session.resolvedRef !== null
      || session.initializationAttempt !== null) {
      throw serviceError(
        "OPENING_SESSION_NOT_PREPARING",
        "Only a pristine container_preparing Session can be registered as editing",
      );
    }

    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      change(current) {
        const currentSession = current.openingSession;
        if (currentSession.status !== "container_preparing"
          || currentSession.runtimeLink?.gameId !== gameId
          || current.draft !== null
          || current.resolvedSnapshot !== null
          || currentSession.profileRef !== null
          || currentSession.draftRef !== null
          || currentSession.resolvedRef !== null
          || currentSession.initializationAttempt !== null) {
          throw serviceError("OPENING_SESSION_NOT_PREPARING", "Session changed before container registration");
        }
        const registeredAt = clock();
        if (!Number.isSafeInteger(registeredAt) || registeredAt < 0) {
          throw serviceError("INVALID_CLOCK_VALUE", "Clock must return a non-negative integer timestamp");
        }
        currentSession.status = "editing";
        currentSession.updatedAt = registeredAt;
      },
    });
    return {
      state: toStateView(record),
      registered: true,
    };
  }


  async function selectProfile({
    gameId,
    openingSessionId,
    expectedRepositoryRevision,
    profileRef,
  } = {}) {
    if (typeof openingSessionId !== "string" || !openingSessionId.trim()) {
      throw serviceError("INVALID_OPENING_SESSION_ID", "Opening Session ID must be a non-empty string");
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision) || expectedRepositoryRevision < 0) {
      throw serviceError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
    }
    const candidateProfile = cloneValue(profileRef);
    if (!isPlainObject(candidateProfile)
      || typeof candidateProfile.id !== "string" || !candidateProfile.id.trim()
      || typeof candidateProfile.version !== "string" || !candidateProfile.version.trim()) {
      throw serviceError("INVALID_PROFILE_REF", "Profile selection requires an exact non-empty ID and version");
    }

    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      change(current) {
        if (current.openingSession?.status !== "editing") {
          throw serviceError("OPENING_SESSION_NOT_EDITING", "Profile can only be selected while the Opening Session is editing");
        }
        if (current.draft !== null || current.openingSession.draftRef !== null) {
          throw serviceError("PROFILE_SELECTION_LOCKED", "Profile selection cannot change after a Draft has been created");
        }
        const eligible = current.openingSession.eligibleProfiles.some(candidate =>
          candidate.id === candidateProfile.id && candidate.version === candidateProfile.version,
        );
        if (!eligible) {
          throw serviceError("PROFILE_NOT_ELIGIBLE", "Selected Profile is not in this Session's eligible Profile candidates");
        }
        current.openingSession.profileRef = candidateProfile;
      },
    });
    return toStateView(record);
  }

  async function saveDraft({
    gameId,
    openingSessionId,
    expectedRepositoryRevision,
    expectedDraftRevision,
    draft,
  } = {}) {
    if (typeof openingSessionId !== "string" || !openingSessionId.trim()) {
      throw serviceError("INVALID_OPENING_SESSION_ID", "Opening Session ID must be a non-empty string");
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision) || expectedRepositoryRevision < 0) {
      throw serviceError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
    }
    if (expectedDraftRevision !== null
      && (!Number.isSafeInteger(expectedDraftRevision) || expectedDraftRevision < 1)) {
      throw serviceError("INVALID_EXPECTED_DRAFT_REVISION", "Expected Draft revision must be null or a positive integer");
    }

    const candidateDraft = cloneValue(draft);
    if (!isPlainObject(candidateDraft)
      || typeof candidateDraft.draftId !== "string"
      || !candidateDraft.draftId.trim()) {
      throw serviceError("INVALID_DRAFT", "Draft must have a non-empty Draft ID");
    }
    if (candidateDraft.openingSessionId !== undefined
      && candidateDraft.openingSessionId !== openingSessionId) {
      throw serviceError("DRAFT_SESSION_MISMATCH", "Draft belongs to a different Opening Session");
    }
    candidateDraft.openingSessionId = openingSessionId;

    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      draftWrite: { expectedRevision: expectedDraftRevision },
      change(current) {
        if (current.openingSession?.status !== "editing") {
          throw serviceError("OPENING_SESSION_NOT_EDITING", "Draft can only be saved while the Opening Session is editing");
        }
        const selectedProfile = current.openingSession.profileRef;
        if (!isPlainObject(selectedProfile)
          || typeof selectedProfile.id !== "string"
          || typeof selectedProfile.version !== "string") {
          throw serviceError("PROFILE_NOT_SELECTED", "A Profile must be selected before creating or saving a Draft");
        }
        if (candidateDraft.profileRef !== undefined
          && (!isPlainObject(candidateDraft.profileRef)
            || candidateDraft.profileRef.id !== selectedProfile.id
            || candidateDraft.profileRef.version !== selectedProfile.version)) {
          throw serviceError("DRAFT_PROFILE_MISMATCH", "Draft Profile must match the Session's selected Profile");
        }
        candidateDraft.profileRef = cloneValue(selectedProfile);
        if (current.draft !== null && current.draft.draftId !== candidateDraft.draftId) {
          throw serviceError("DRAFT_ID_IMMUTABLE", "Draft ID cannot be replaced within an Opening Session");
        }
        current.draft = candidateDraft;
      },
    });
    return toStateView(record);
  }

  async function prepareInitialization({
    gameId,
    openingSessionId,
    expectedRepositoryRevision,
  } = {}) {
    if (typeof openingSessionId !== "string" || !openingSessionId.trim()) {
      throw serviceError("INVALID_OPENING_SESSION_ID", "Opening Session ID must be a non-empty string");
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision) || expectedRepositoryRevision < 0) {
      throw serviceError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
    }
    if (typeof idFactory !== "function") {
      throw serviceError("INVALID_ID_FACTORY", "Initialization ID factory must be a function");
    }

    // Preflight before generating IDs: a known duplicate/invalid command must
    // not consume identifiers. The transaction below repeats all checks and
    // uses expectedRepositoryRevision to protect against changes after preflight.
    const preflight = await repository.read({ gameId });
    if (preflight.repositoryRevision !== expectedRepositoryRevision) {
      throw serviceError("REPOSITORY_REVISION_CONFLICT", "Repository changed before initialization preparation");
    }
    if (preflight.openingSession?.openingSessionId !== openingSessionId) {
      throw serviceError("OPENING_SESSION_CONFLICT", "Opening Session ID does not match");
    }
    validateSessionProfileBindings(preflight);
    if (preflight.openingSession.initializationAttempt !== null) {
      throw serviceError("INITIALIZATION_ATTEMPT_ALREADY_EXISTS", "An initialization attempt already exists");
    }
    if (preflight.openingSession.status !== "ready") {
      throw serviceError("OPENING_SESSION_NOT_READY", "Initialization can only be prepared from a ready Session");
    }
    if (!preflight.draft || !preflight.resolvedSnapshot || preflight.resolvedSnapshot.status !== "frozen") {
      throw serviceError("FROZEN_CONFIGURATION_REQUIRED", "A saved Draft and frozen Resolved Snapshot are required");
    }

    const initializationRequestId = idFactory();
    const gameModeActionId = idFactory();
    for (const [field, value] of [
      ["initializationRequestId", initializationRequestId],
      ["gameModeActionId", gameModeActionId],
    ]) {
      if (typeof value !== "string" || !value.trim() || value.length > 128) {
        throw serviceError("INVALID_GENERATED_ID", field + " must be a non-empty opaque ID of at most 128 characters");
      }
    }
    if (initializationRequestId === gameModeActionId) {
      throw serviceError("DUPLICATE_GENERATED_ID", "Initialization Request ID and GameMode action ID must be distinct");
    }

    let request;
    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      change(current) {
        validateSessionProfileBindings(current);
        if (current.openingSession.initializationAttempt !== null) {
          throw serviceError("INITIALIZATION_ATTEMPT_ALREADY_EXISTS", "An initialization attempt already exists");
        }
        if (current.openingSession.status !== "ready") {
          throw serviceError("OPENING_SESSION_NOT_READY", "Initialization can only be prepared from a ready Session");
        }
        if (!current.draft || !current.resolvedSnapshot || current.resolvedSnapshot.status !== "frozen") {
          throw serviceError("FROZEN_CONFIGURATION_REQUIRED", "A saved Draft and frozen Resolved Snapshot are required");
        }
        const snapshot = current.resolvedSnapshot;
        request = {
          kind: "initialize-opening-session",
          schemaVersion: 1,
          openingSessionId,
          initializationRequestId,
          gameModeActionId,
          resolvedSnapshotId: snapshot.resolvedSnapshotId,
          resolvedRevision: snapshot.resolvedRevision,
          draftId: current.draft.draftId,
          draftRevision: current.draft.revision,
          resolverVersion: snapshot.resolverVersion,
          resolvedDigest: snapshot.resolvedDigest,
        };
        const preparedAt = clock();
        if (!Number.isSafeInteger(preparedAt) || preparedAt < 0) {
          throw serviceError("INVALID_CLOCK_VALUE", "Clock must return a non-negative integer timestamp");
        }
        current.openingSession.initializationAttempt = {
          ...request,
          status: "prepared",
          preparedAt,
          updatedAt: preparedAt,
        };
        current.openingSession.status = "initializing";
      },
    });
    return {
      state: toStateView(record),
      request: cloneValue(request),
    };
  }

  async function markInitializationSubmitting({
    gameId,
    openingSessionId,
    expectedRepositoryRevision,
    initializationRequestId,
  } = {}) {
    if (typeof openingSessionId !== "string" || !openingSessionId.trim()) {
      throw serviceError("INVALID_OPENING_SESSION_ID", "Opening Session ID must be a non-empty string");
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision) || expectedRepositoryRevision < 0) {
      throw serviceError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
    }
    if (typeof initializationRequestId !== "string" || !initializationRequestId.trim()) {
      throw serviceError("INVALID_INITIALIZATION_REQUEST_ID", "Initialization Request ID is required");
    }

    let request;
    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      change(current) {
        const session = current.openingSession;
        const attempt = session?.initializationAttempt;
        if (session?.status !== "initializing"
          || !attempt
          || attempt.status !== "prepared"
          || attempt.initializationRequestId !== initializationRequestId) {
          throw serviceError("INITIALIZATION_ATTEMPT_NOT_PREPARED", "Only the matching prepared attempt can become submitting");
        }
        attempt.status = "submitting";
        attempt.updatedAt = clock();
        if (!Number.isSafeInteger(attempt.updatedAt) || attempt.updatedAt < 0) {
          throw serviceError("INVALID_CLOCK_VALUE", "Clock must return a non-negative integer timestamp");
        }
        const {
          status: _status,
          preparedAt: _preparedAt,
          updatedAt: _updatedAt,
          ...requestFields
        } = attempt;
        request = requestFields;
      },
    });
    return {
      state: toStateView(record),
      request: cloneValue(request),
    };
  }

  /**
   * Reconciles a Session only after a later server-side GameMode provider call
   * has received the already-committed playable state and its canonical Receipt.
   * Do not call this from the same advance() callback that creates the playable
   * candidate state: DSH persists that candidate only after the callback returns.
   */
  async function markInitializationSucceeded({
    gameId,
    openingSessionId,
    expectedRepositoryRevision,
    gameModeState,
    resolvedConfiguration,
    runtimeEntityRegistry,
  } = {}) {
    if (typeof openingSessionId !== "string" || !openingSessionId.trim()) {
      throw serviceError("INVALID_OPENING_SESSION_ID", "Opening Session ID must be a non-empty string");
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision) || expectedRepositoryRevision < 0) {
      throw serviceError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
    }

    const preflight = await repository.read({ gameId });
    if (preflight.repositoryRevision !== expectedRepositoryRevision) {
      throw serviceError("REPOSITORY_REVISION_CONFLICT", "Repository changed before Receipt reconciliation");
    }
    if (preflight.openingSession?.openingSessionId !== openingSessionId) {
      throw serviceError("OPENING_SESSION_CONFLICT", "Opening Session ID does not match");
    }
    validateSessionProfileBindings(preflight);
    const validated = validateReceiptForSucceededReconciliation({
      currentRecord: preflight,
      openingSessionId,
      gameModeState,
      resolvedConfiguration,
      runtimeEntityRegistry,
    });

    const recovery = decideInitializationRecovery({
      gameModeState,
      sessionRecord: preflight.openingSession,
      currentGameId: gameId,
    });
    if (recovery.decision === "NO_OP_ALREADY_LINKED") {
      return {
        state: toStateView(preflight),
        request: cloneValue(validated.request),
        receipt: cloneValue(validated.receipt),
        reconciled: false,
      };
    }
    if (recovery.decision !== "REPAIR_RUNTIME_LINK") {
      throw serviceError(
        "INITIALIZATION_RECOVERY_BLOCKED",
        "The authoritative GameMode state does not permit Session success reconciliation",
      );
    }

    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      change(current) {
        validateSessionProfileBindings(current);
        const currentValidated = validateReceiptForSucceededReconciliation({
          currentRecord: current,
          openingSessionId,
          gameModeState,
          resolvedConfiguration,
          runtimeEntityRegistry,
        });
        const currentRecovery = decideInitializationRecovery({
          gameModeState,
          sessionRecord: current.openingSession,
          currentGameId: gameId,
        });
        if (currentRecovery.decision !== "REPAIR_RUNTIME_LINK") {
          throw serviceError(
            "INITIALIZATION_RECOVERY_BLOCKED",
            "The Session changed before Runtime Link reconciliation",
          );
        }

        const succeededAt = clock();
        if (!Number.isSafeInteger(succeededAt) || succeededAt < 0) {
          throw serviceError("INVALID_CLOCK_VALUE", "Clock must return a non-negative integer timestamp");
        }
        const session = current.openingSession;
        const attempt = session.initializationAttempt;
        attempt.status = "succeeded";
        attempt.succeededAt ??= succeededAt;
        attempt.updatedAt = succeededAt;
        session.status = "runtime_linked";
        session.runtimeLink = {
          ...(isPlainObject(session.runtimeLink) ? session.runtimeLink : {}),
          gameId,
          providerKey: currentValidated.receipt.provider.providerKey,
          gameModeVersion: currentValidated.receipt.provider.gameModeVersion,
        };
        session.updatedAt = succeededAt;
      },
    });

    return {
      state: toStateView(record),
      request: cloneValue(validated.request),
      receipt: cloneValue(validated.receipt),
      reconciled: true,
    };
  }

  async function markInitializationRejected({
    gameId,
    openingSessionId,
    expectedRepositoryRevision,
    initializationRequestId,
    gameModeState,
    rejectionCode,
  } = {}) {
    if (typeof openingSessionId !== "string" || !openingSessionId.trim()) {
      throw serviceError("INVALID_OPENING_SESSION_ID", "Opening Session ID must be a non-empty string");
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision) || expectedRepositoryRevision < 0) {
      throw serviceError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
    }
    if (typeof initializationRequestId !== "string" || !initializationRequestId.trim()) {
      throw serviceError("INVALID_INITIALIZATION_REQUEST_ID", "Initialization Request ID is required");
    }

    const deterministicRejectionCodes = new Set([
      "CARD_REVISION_CHANGED",
      "COMPATIBILITY_CONTEXT_CHANGED",
      "PROFILE_NOT_SUPPORTED_BY_ADAPTER",
      "REQUIRED_MODULE_UNAVAILABLE",
      "RESOLVED_SNAPSHOT_NOT_FOUND",
      "RESOLVED_DIGEST_MISMATCH",
      "PROFILE_SCHEMA_INVALID",
      "ENTITY_REFERENCE_INVALID",
    ]);
    if (!deterministicRejectionCodes.has(rejectionCode)) {
      throw serviceError("NON_DETERMINISTIC_REJECTION_CODE", "Only a documented deterministic configuration error can reject an initialization attempt");
    }

    // This evidence must be the current server-side GameMode state passed to
    // the provider's advance callback. A client projection is not sufficient.
    if (!isPlainObject(gameModeState)
      || gameModeState.openingSessionId !== openingSessionId
      || gameModeState.lifecycle?.phase !== "opening_pending"
      || gameModeState.initializationReceipt !== null) {
      throw serviceError(
        "GAME_MODE_REJECTION_EVIDENCE_INVALID",
        "A deterministic rejection requires the matching opening_pending GameMode state with no Receipt",
      );
    }

    let request;
    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      change(current) {
        const session = current.openingSession;
        const attempt = session?.initializationAttempt;
        if (session?.status !== "initializing"
          || !attempt
          || !["submitting", "outcome_unknown"].includes(attempt.status)
          || attempt.initializationRequestId !== initializationRequestId) {
          throw serviceError(
            "INITIALIZATION_ATTEMPT_NOT_REJECTABLE",
            "Only the matching dispatched or outcome-unknown attempt can be marked rejected",
          );
        }
        const snapshot = current.resolvedSnapshot;
        if (!current.draft
          || !snapshot
          || snapshot.status !== "frozen"
          || attempt.resolvedSnapshotId !== snapshot.resolvedSnapshotId
          || attempt.resolvedRevision !== snapshot.resolvedRevision
          || attempt.draftId !== current.draft.draftId
          || attempt.draftRevision !== current.draft.revision
          || attempt.resolverVersion !== snapshot.resolverVersion
          || attempt.resolvedDigest !== snapshot.resolvedDigest) {
          throw serviceError(
            "INITIALIZATION_ATTEMPT_BINDING_MISMATCH",
            "The attempt no longer identifies the current frozen Draft and Snapshot",
          );
        }
        const rejectedAt = clock();
        if (!Number.isSafeInteger(rejectedAt) || rejectedAt < 0) {
          throw serviceError("INVALID_CLOCK_VALUE", "Clock must return a non-negative integer timestamp");
        }
        attempt.status = "rejected";
        attempt.rejectionCode = rejectionCode;
        attempt.rejectedAt = rejectedAt;
        attempt.updatedAt = rejectedAt;
        session.status = "initialization_failed";
        session.updatedAt = rejectedAt;
        const {
          status: _status,
          preparedAt: _preparedAt,
          updatedAt: _updatedAt,
          rejectedAt: _rejectedAt,
          rejectionCode: _rejectionCode,
          ...requestFields
        } = attempt;
        request = requestFields;
      },
    });
    return {
      state: toStateView(record),
      request: cloneValue(request),
    };
  }

  async function markInitializationOutcomeUnknown({
    gameId,
    openingSessionId,
    expectedRepositoryRevision,
    initializationRequestId,
  } = {}) {
    if (typeof openingSessionId !== "string" || !openingSessionId.trim()) {
      throw serviceError("INVALID_OPENING_SESSION_ID", "Opening Session ID must be a non-empty string");
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision) || expectedRepositoryRevision < 0) {
      throw serviceError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
    }
    if (typeof initializationRequestId !== "string" || !initializationRequestId.trim()) {
      throw serviceError("INVALID_INITIALIZATION_REQUEST_ID", "Initialization Request ID is required");
    }

    let request;
    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      change(current) {
        const session = current.openingSession;
        const attempt = session?.initializationAttempt;
        if (session?.status !== "initializing"
          || !attempt
          || attempt.status !== "submitting"
          || attempt.initializationRequestId !== initializationRequestId) {
          throw serviceError(
            "INITIALIZATION_ATTEMPT_NOT_SUBMITTING",
            "Only the matching submitting attempt can be marked outcome_unknown",
          );
        }
        const updatedAt = clock();
        if (!Number.isSafeInteger(updatedAt) || updatedAt < 0) {
          throw serviceError("INVALID_CLOCK_VALUE", "Clock must return a non-negative integer timestamp");
        }
        attempt.status = "outcome_unknown";
        attempt.updatedAt = updatedAt;
        const {
          status: _status,
          preparedAt: _preparedAt,
          updatedAt: _updatedAt,
          ...requestFields
        } = attempt;
        request = requestFields;
      },
    });
    return {
      state: toStateView(record),
      request: cloneValue(request),
    };
  }

  async function freezeSnapshot({
    gameId,
    openingSessionId,
    expectedRepositoryRevision,
    expectedResolvedRevision,
    snapshot,
  } = {}) {
    if (typeof openingSessionId !== "string" || !openingSessionId.trim()) {
      throw serviceError("INVALID_OPENING_SESSION_ID", "Opening Session ID must be a non-empty string");
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision) || expectedRepositoryRevision < 0) {
      throw serviceError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
    }
    if (!Number.isSafeInteger(expectedResolvedRevision) || expectedResolvedRevision < 0) {
      throw serviceError("EXPECTED_RESOLVED_REVISION_REQUIRED", "Expected Resolved revision must be a non-negative integer");
    }

    const candidateSnapshot = cloneValue(snapshot);
    if (!isPlainObject(candidateSnapshot)
      || typeof candidateSnapshot.resolvedSnapshotId !== "string"
      || !candidateSnapshot.resolvedSnapshotId.trim()) {
      throw serviceError("INVALID_RESOLVED_SNAPSHOT", "Resolved Snapshot must have a non-empty ID");
    }
    const sourceDraft = candidateSnapshot.sourceDraft;
    if (!isPlainObject(sourceDraft)
      || typeof sourceDraft.draftId !== "string"
      || !Number.isSafeInteger(sourceDraft.draftRevision)
      || sourceDraft.draftRevision < 1) {
      throw serviceError("INVALID_RESOLVED_SOURCE_DRAFT", "Resolved Snapshot must identify its source Draft");
    }
    if (!Number.isSafeInteger(candidateSnapshot.resolverVersion) || candidateSnapshot.resolverVersion < 1) {
      throw serviceError("INVALID_RESOLVER_VERSION", "Resolver version must be a positive integer");
    }
    if (typeof candidateSnapshot.resolvedDigest !== "string"
      || !/^sha256:[0-9a-f]{64}$/i.test(candidateSnapshot.resolvedDigest)) {
      throw serviceError("INVALID_RESOLVED_DIGEST", "Resolved Snapshot digest must be SHA-256");
    }
    if (candidateSnapshot.status !== "frozen"
      || !Number.isSafeInteger(candidateSnapshot.confirmedAt)
      || candidateSnapshot.confirmedAt < 0) {
      throw serviceError("INVALID_RESOLVED_STATUS", "Resolved Snapshot must be frozen and confirmed");
    }

    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      resolvedWrite: { mode: "freeze", expectedRevision: expectedResolvedRevision },
      change(current) {
        if (current.openingSession?.status !== "editing") {
          throw serviceError("OPENING_SESSION_NOT_EDITING", "Snapshot can only be frozen while the Opening Session is editing");
        }
        current.resolvedSnapshot = candidateSnapshot;
        current.openingSession.status = "ready";
      },
    });
    return toStateView(record);
  }

  return Object.freeze({
    getState,
    createContainerSession,
    markContainerRegistered,
    selectProfile,
    saveDraft,
    freezeSnapshot,
    prepareInitialization,
    markInitializationSubmitting,
    markInitializationOutcomeUnknown,
    markInitializationRejected,
    markInitializationSucceeded,
  });
}
