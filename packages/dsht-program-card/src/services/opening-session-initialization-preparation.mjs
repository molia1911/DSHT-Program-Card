import { randomUUID } from "node:crypto";

import {
  computeResolvedOpeningConfigurationDigest,
} from "./resolved-opening-configuration-resolver.mjs";

const RESOLVER_VERSION = 1;
const ZERO_DIGEST = "sha256:" + "0".repeat(64);

function preparationError(code, message, details) {
  const error = new Error(message || code);
  error.code = code;
  if (details !== undefined) error.details = details;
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
    throw new TypeError(
      "Opening Session initialization preparation requires " + name,
    );
  }
}

function requestFromAttempt(attempt) {
  return {
    kind: attempt.kind,
    schemaVersion: attempt.schemaVersion,
    openingSessionId: attempt.openingSessionId,
    initializationRequestId: attempt.initializationRequestId,
    gameModeActionId: attempt.gameModeActionId,
    resolvedSnapshotId: attempt.resolvedSnapshotId,
    resolvedRevision: attempt.resolvedRevision,
    draftId: attempt.draftId,
    draftRevision: attempt.draftRevision,
    resolverVersion: attempt.resolverVersion,
    resolvedDigest: attempt.resolvedDigest,
  };
}

function provisionalRequest({ openingSessionId, snapshotId, draft }) {
  return {
    kind: "initialize-opening-session",
    schemaVersion: 1,
    openingSessionId,
    initializationRequestId: "preflight-request",
    gameModeActionId: "preflight-action",
    resolvedSnapshotId: snapshotId,
    resolvedRevision: 1,
    draftId: draft.draftId,
    draftRevision: draft.revision,
    resolverVersion: RESOLVER_VERSION,
    resolvedDigest: ZERO_DIGEST,
  };
}

function provisionalSnapshot({ snapshotId, draft, resolvedRevision }) {
  return {
    resolvedSnapshotId: snapshotId,
    resolvedRevision,
    resolverVersion: RESOLVER_VERSION,
    resolvedDigest: ZERO_DIGEST,
    status: "frozen",
    sourceDraft: {
      draftId: draft.draftId,
      draftRevision: draft.revision,
    },
  };
}

function provisionalOpeningSession(session, snapshot) {
  return {
    ...clone(session),
    resolvedRef: {
      resolvedSnapshotId: snapshot.resolvedSnapshotId,
      resolvedRevision: snapshot.resolvedRevision,
      resolverVersion: snapshot.resolverVersion,
      resolvedDigest: snapshot.resolvedDigest,
      sourceDraft: clone(snapshot.sourceDraft),
    },
  };
}

/**
 * Prepares a browser-visible initialization Request without trusting any
 * browser-supplied configuration, Digest, Snapshot or entity evidence.
 *
 * The command may resume safely:
 * - editing: compute and freeze the exact saved Draft;
 * - ready: prepare the Request from the frozen Snapshot;
 * - initializing/prepared: mark the existing Request submitting;
 * - initializing/submitting or outcome_unknown: return the same Request.
 */
export function createOpeningSessionInitializationPreparation({
  repository,
  lifecycleService,
  resolveTargetContext,
  loadProfileCatalog,
  buildConfiguration,
  validateProfileConfiguration,
  idFactory = randomUUID,
  clock = Date.now,
} = {}) {
  if (!repository || typeof repository.read !== "function") {
    throw new TypeError(
      "Opening Session initialization preparation requires repository.read",
    );
  }
  for (const method of [
    "freezeSnapshot",
    "prepareInitialization",
    "markInitializationSubmitting",
  ]) {
    requireFunction(lifecycleService?.[method], "lifecycleService." + method);
  }
  requireFunction(resolveTargetContext, "resolveTargetContext");
  requireFunction(loadProfileCatalog, "loadProfileCatalog");
  requireFunction(buildConfiguration, "buildConfiguration");
  requireFunction(
    validateProfileConfiguration,
    "validateProfileConfiguration",
  );
  requireFunction(idFactory, "idFactory");
  requireFunction(clock, "clock");

  async function prepare({
    gameId,
    openingSessionId,
    expectedRepositoryRevision,
    signal,
  } = {}) {
    signal?.throwIfAborted?.();
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw preparationError("INVALID_GAME_ID", "A non-empty gameId is required");
    }
    if (typeof openingSessionId !== "string" || !openingSessionId.trim()) {
      throw preparationError(
        "INVALID_OPENING_SESSION_ID",
        "A non-empty Opening Session ID is required",
      );
    }
    if (!Number.isSafeInteger(expectedRepositoryRevision)
      || expectedRepositoryRevision < 0) {
      throw preparationError(
        "EXPECTED_REPOSITORY_REVISION_REQUIRED",
        "A non-negative Repository revision is required",
      );
    }

    const record = await repository.read({ gameId });
    signal?.throwIfAborted?.();
    if (!isPlainObject(record)
      || !isPlainObject(record.openingSession)
      || record.openingSession.openingSessionId !== openingSessionId) {
      throw preparationError(
        "OPENING_SESSION_NOT_FOUND",
        "The Opening Session does not exist",
      );
    }
    if (record.repositoryRevision !== expectedRepositoryRevision) {
      throw preparationError(
        "REPOSITORY_REVISION_CONFLICT",
        "Repository changed before initialization preparation",
      );
    }

    const session = record.openingSession;
    const attempt = session.initializationAttempt ?? null;
    if (session.status === "initializing") {
      if (!isPlainObject(attempt)) {
        throw preparationError(
          "INITIALIZATION_ATTEMPT_MISSING",
          "Initializing Session has no Initialization Attempt",
        );
      }
      if (["submitting", "outcome_unknown"].includes(attempt.status)) {
        return {
          state: structuredClone(record),
          request: requestFromAttempt(attempt),
        };
      }
      if (attempt.status === "prepared") {
        const submitting = await lifecycleService.markInitializationSubmitting({
          gameId,
          openingSessionId,
          expectedRepositoryRevision: record.repositoryRevision,
          initializationRequestId: attempt.initializationRequestId,
        });
        return {
          state: clone(submitting.state),
          request: clone(submitting.request),
        };
      }
      throw preparationError(
        "INITIALIZATION_STATE_CONFLICT",
        "Initializing Session has an unsupported Attempt status",
      );
    }
    if (session.status === "runtime_linked") {
      throw preparationError(
        "OPENING_SESSION_ALREADY_PLAYABLE",
        "The Opening Session has already completed initialization",
      );
    }

    let readyState = structuredClone(record);
    if (session.status === "editing") {
      const draft = record.draft;
      if (!isPlainObject(draft)
        || draft.openingSessionId !== openingSessionId
        || draft.profileRef?.id !== session.profileRef?.id
        || draft.profileRef?.version !== session.profileRef?.version) {
        throw preparationError(
          "INITIALIZATION_DRAFT_REQUIRED",
          "Initialization requires a saved Draft bound to the selected Profile",
        );
      }
      const trustedTargetContext = await resolveTargetContext({
        gameId,
        openingSession: clone(session),
        signal,
      });
      signal?.throwIfAborted?.();
      const catalog = await loadProfileCatalog({ gameId, signal });
      const profileDefinition = catalog?.profiles?.find(profile =>
        profile.id === session.profileRef.id
        && profile.version === session.profileRef.version);
      if (!profileDefinition) {
        throw preparationError(
          "PROFILE_NOT_IN_CATALOG",
          "The selected Profile is absent from the trusted Catalog",
        );
      }

      const snapshotId = idFactory();
      if (typeof snapshotId !== "string" || !snapshotId.trim()) {
        throw preparationError(
          "INVALID_RESOLVED_SNAPSHOT_ID",
          "Snapshot ID factory must return a non-empty string",
        );
      }
      const snapshot = provisionalSnapshot({
        snapshotId,
        draft,
        resolvedRevision: record.resolvedRevisionCounter + 1,
      });
      const request = provisionalRequest({
        openingSessionId,
        snapshotId,
        draft,
      });
      const provisionalSession = provisionalOpeningSession(session, snapshot);
      const configuration = await buildConfiguration({
        gameId,
        request,
        openingSession: provisionalSession,
        draft: clone(draft),
        snapshot: clone(snapshot),
        profileDefinition: clone(profileDefinition),
        trustedTargetContext: clone(trustedTargetContext),
        signal,
      });
      const validationErrors = await validateProfileConfiguration({
        profileDefinition: clone(profileDefinition),
        configuration: clone(configuration),
        signal,
      });
      signal?.throwIfAborted?.();
      if (!Array.isArray(validationErrors)
        || validationErrors.some(error =>
          typeof error !== "string" || !error.trim())) {
        throw preparationError(
          "PROFILE_VALIDATOR_INVALID",
          "Profile validator must return an array of error codes",
        );
      }
      if (validationErrors.length) {
        throw preparationError(
          "PROFILE_SCHEMA_INVALID",
          "Opening configuration failed Profile validation",
          validationErrors,
        );
      }
      const digest = computeResolvedOpeningConfigurationDigest(configuration);
      const confirmedAt = clock();
      if (!Number.isSafeInteger(confirmedAt) || confirmedAt < 0) {
        throw preparationError(
          "INVALID_CLOCK_VALUE",
          "Clock must return a non-negative integer timestamp",
        );
      }
      const frozen = await lifecycleService.freezeSnapshot({
        gameId,
        openingSessionId,
        expectedRepositoryRevision: record.repositoryRevision,
        expectedResolvedRevision: record.resolvedRevisionCounter,
        snapshot: {
          ...snapshot,
          resolvedDigest: digest,
          confirmedAt,
        },
      });
      readyState = clone(frozen);
    }

    if (readyState.openingSession?.status !== "ready"
      || !isPlainObject(readyState.resolvedSnapshot)
      || readyState.resolvedSnapshot.status !== "frozen") {
      throw preparationError(
        "OPENING_SESSION_NOT_READY",
        "Initialization requires a ready Session with a frozen Snapshot",
      );
    }

    const prepared = await lifecycleService.prepareInitialization({
      gameId,
      openingSessionId,
      expectedRepositoryRevision: readyState.repositoryRevision,
    });
    const submitting = await lifecycleService.markInitializationSubmitting({
      gameId,
      openingSessionId,
      expectedRepositoryRevision: prepared.state.repositoryRevision,
      initializationRequestId: prepared.request.initializationRequestId,
    });
    return {
      state: clone(submitting.state),
      request: clone(submitting.request),
    };
  }

  return Object.freeze({ prepare });
}
