import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { OPENING_PROVIDER_KEY } from "./card-reader.mjs";
import { openingProfileSummaries } from "./declaration.mjs";
import { normalizeOpeningDraft } from "./field-engine.mjs";
import {
  buildOpeningConsumerRequest,
  buildOpeningReceipt,
  buildResolvedOpeningConfiguration,
  OPENING_RESOLVER_VERSION,
  resolvedOpeningConfigurationDigest,
  validateConsumerReadyResult,
} from "./completion.mjs";
import { createDeterministicOpeningConsumer } from "./consumer.mjs";
import {
  cloneJsonValue,
  isPlainObject,
} from "./json-value.mjs";

export const OPENING_SESSION_CONTRACT = Object.freeze({
  id: "flyleaf.opening-session",
  version: 2,
});

function serviceError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function profileKey(profile) {
  return JSON.stringify([profile.id, profile.version]);
}

function profileReference(profile) {
  return { id: profile.id, version: profile.version };
}

function exactProfile(left, right) {
  return isPlainObject(left)
    && isPlainObject(right)
    && left.id === right.id
    && left.version === right.version;
}

function assertContract(session) {
  if (!isPlainObject(session)
    || session.openingContract?.id !== OPENING_SESSION_CONTRACT.id
    || session.openingContract?.version !== OPENING_SESSION_CONTRACT.version) {
    throw serviceError(
      "OPENING_SESSION_SCHEMA_UNSUPPORTED",
      "This Opening Session was created by another opening contract",
    );
  }
}

function cardBindingState(session, cardContext) {
  if (!cardContext) {
    return { stale: true, reason: "CARD_UNAVAILABLE" };
  }
  if (session.targetCard?.cardId !== cardContext.targetCard?.cardId) {
    return { stale: true, reason: "CARD_ID_CHANGED" };
  }
  if (session.targetCardRevision !== cardContext.targetCardRevision) {
    return { stale: true, reason: "CARD_REVISION_CHANGED" };
  }
  if (session.targetFingerprint !== cardContext.targetFingerprint) {
    return { stale: true, reason: "CARD_DECLARATION_CHANGED" };
  }
  return { stale: false, reason: null };
}

function assertCurrentBinding(session, cardContext) {
  const state = cardBindingState(session, cardContext);
  if (state.stale) {
    throw serviceError(
      "OPENING_SESSION_STALE",
      "The card no longer matches this Opening Session: " + state.reason,
    );
  }
}

function storedProfiles(session) {
  const profiles = session?.openingDeclaration?.opening?.profiles;
  if (!Array.isArray(profiles)) {
    throw serviceError(
      "OPENING_SESSION_INVALID",
      "Opening Session does not contain a valid declarative Profile snapshot",
    );
  }
  return profiles;
}

function selectedProfile(session) {
  if (!isPlainObject(session.profileRef)) return null;
  const profile = storedProfiles(session).find(candidate =>
    exactProfile(candidate, session.profileRef));
  if (!profile) {
    throw serviceError(
      "OPENING_PROFILE_NOT_FOUND",
      "The selected Profile is missing from the Session declaration snapshot",
    );
  }
  return profile;
}

function projectModuleCatalog(profile, moduleCatalog, draft) {
  if (!profile) return [];
  const selectedModules = new Set(draft?.enabledModules ?? profile.modules.required);
  const required = new Set(profile.modules.required);
  return [...profile.modules.required, ...profile.modules.optional].map(id => {
    const module = moduleCatalog.require(id);
    return {
      id: module.id,
      version: module.version,
      title: module.title,
      description: module.description,
      required: required.has(id),
      selected: selectedModules.has(id),
    };
  });
}

function projectDraft(draft) {
  if (draft === null) return null;
  return {
    draftId: draft.draftId,
    revision: draft.revision,
    profileRef: cloneJsonValue(draft.profileRef),
    values: cloneJsonValue(draft.values),
    selectedOptionalModules: [...draft.selectedOptionalModules],
    enabledModules: [...draft.enabledModules],
    modules: cloneJsonValue(draft.modules),
    initialConditions: cloneJsonValue(draft.initialConditions),
    sources: cloneJsonValue(draft.sources),
    updatedAt: draft.updatedAt,
  };
}

function projectResolvedSnapshot(snapshot) {
  if (snapshot === null) return null;
  return {
    snapshotId: snapshot.resolvedSnapshotId,
    resolvedRevision: snapshot.resolvedRevision,
    resolverVersion: snapshot.resolverVersion,
    resolvedDigest: snapshot.resolvedDigest,
    status: snapshot.status,
    sourceDraft: cloneJsonValue(snapshot.sourceDraft),
    confirmedAt: snapshot.confirmedAt,
  };
}

export function projectOpeningSessionState({
  gameId,
  state,
  moduleCatalog,
  cardContext = null,
} = {}) {
  const session = state?.openingSession;
  assertContract(session);
  const binding = cardBindingState(session, cardContext);
  const projectedStatus = session.status === "ready"
    ? "ready"
    : binding.stale
      ? "stale"
      : session.status;
  const profiles = storedProfiles(session);
  const profile = selectedProfile(session);
  const projectedProfile = profile === null ? null : cloneJsonValue(profile);
  if (projectedProfile) delete projectedProfile.status;
  return {
    schemaVersion: 1,
    gameId,
    repositoryRevision: state.repositoryRevision,
    binding: {
      state: binding.stale ? "stale" : "current",
      reason: binding.reason,
    },
    openingSession: {
      openingSessionId: session.openingSessionId,
      status: projectedStatus,
      targetCard: cloneJsonValue(session.targetCard),
      targetCardRevision: session.targetCardRevision,
      profileRef: session.profileRef === null ? null : cloneJsonValue(session.profileRef),
      draftRef: session.draftRef === null ? null : cloneJsonValue(session.draftRef),
      resolvedRef: session.resolvedRef === null ? null : cloneJsonValue(session.resolvedRef),
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    },
    profiles: openingProfileSummaries(profiles),
    selectedProfile: projectedProfile,
    modules: projectModuleCatalog(profile, moduleCatalog, state.draft),
    draft: projectDraft(state.draft),
    resolved: projectResolvedSnapshot(state.resolvedSnapshot ?? null),
    receipt: session.consumerReceipt
      ? cloneJsonValue(session.consumerReceipt)
      : null,
  };
}

function cloneState(record) {
  return {
    repositoryRevision: record.repositoryRevision,
    openingSession: cloneJsonValue(record.openingSession),
    draft: cloneJsonValue(record.draft),
    resolvedSnapshot: cloneJsonValue(record.resolvedSnapshot ?? null),
  };
}

function assertCardContext(cardContext) {
  if (!isPlainObject(cardContext)
    || !isPlainObject(cardContext.targetCard)
    || typeof cardContext.targetCard.cardId !== "string"
    || !cardContext.targetCard.cardId.trim()
    || !isPlainObject(cardContext.declaration)
    || !Array.isArray(cardContext.profiles)
    || cardContext.profiles.length === 0
    || typeof cardContext.targetFingerprint !== "string") {
    throw serviceError(
      "OPENING_CARD_CONTEXT_INVALID",
      "A trusted card context with a declarative Profile is required",
    );
  }
}

export function createOpeningSessionService({
  repository,
  moduleCatalog,
  resolveDraftSources,
  consumer = createDeterministicOpeningConsumer(),
  idFactory = randomUUID,
  clock = Date.now,
} = {}) {
  if (!repository
    || typeof repository.read !== "function"
    || typeof repository.transact !== "function") {
    throw new TypeError("Opening Session Service requires Repository read/transact");
  }
  if (!moduleCatalog || typeof moduleCatalog.require !== "function") {
    throw new TypeError("Opening Session Service requires a module catalog");
  }
  if (resolveDraftSources !== undefined && typeof resolveDraftSources !== "function") {
    throw new TypeError("Opening Session resolveDraftSources must be a function");
  }
  if (!consumer
    || consumer.id !== "flyleaf.opening-consumer"
    || consumer.version !== 1
    || typeof consumer.consume !== "function") {
    throw new TypeError(
      "Opening Session Service requires the supported opening consumer",
    );
  }

  async function getStoredState({ gameId } = {}) {
    const record = await repository.read({ gameId });
    if (record.openingSession === null) {
      throw serviceError("OPENING_SESSION_NOT_FOUND", "No Opening Session exists for this game");
    }
    assertContract(record.openingSession);
    return cloneState(record);
  }

  async function readState({ gameId, cardContext } = {}) {
    const state = await getStoredState({ gameId });
    assertCardContext(cardContext);
    assertCurrentBinding(state.openingSession, cardContext);
    return state;
  }

  async function createOrResume({ gameId, cardContext } = {}) {
    assertCardContext(cardContext);
    const current = await repository.read({ gameId });
    if (current.openingSession !== null) {
      assertContract(current.openingSession);
      return {
        state: cloneState(current),
        created: false,
        reused: true,
      };
    }
    const timestamp = clock();
    if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
      throw serviceError("OPENING_CLOCK_INVALID", "Clock must return a non-negative integer");
    }
    const openingSessionId = idFactory();
    if (typeof openingSessionId !== "string"
      || !openingSessionId.trim()
      || openingSessionId.length > 128) {
      throw serviceError("OPENING_SESSION_ID_INVALID", "Generated Opening Session ID is invalid");
    }
    const eligibleProfiles = cardContext.profiles.map(profileReference);
    const candidate = {
      schemaVersion: 3,
      openingContract: { ...OPENING_SESSION_CONTRACT },
      openingSessionId,
      status: "editing",
      targetCard: cloneJsonValue(cardContext.targetCard),
      targetCardRevision: cloneJsonValue(cardContext.targetCardRevision),
      targetFingerprint: cardContext.targetFingerprint,
      openingDeclaration: cloneJsonValue(cardContext.declaration),
      eligibleProfiles,
      profileRef: null,
      draftRef: null,
      resolvedRef: null,
      initializationAttempt: null,
      consumerRequest: null,
      consumerReceipt: null,
      runtimeLink: {
        gameId,
        providerKey: OPENING_PROVIDER_KEY,
        gameModeVersion: 1,
      },
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    try {
      const record = await repository.transact({
        gameId,
        expectedRepositoryRevision: current.repositoryRevision,
        expectedOpeningSessionId: null,
        change(record) {
          if (record.openingSession !== null) {
            throw serviceError(
              "OPENING_SESSION_CREATE_CONFLICT",
              "An Opening Session was created concurrently",
            );
          }
          record.openingSession = cloneJsonValue(candidate);
        },
      });
      return { state: cloneState(record), created: true, reused: false };
    } catch (error) {
      if (error?.code !== "REPOSITORY_REVISION_CONFLICT") throw error;
      const observed = await repository.read({ gameId });
      if (observed.openingSession !== null) {
        assertContract(observed.openingSession);
        return { state: cloneState(observed), created: false, reused: true };
      }
      throw error;
    }
  }

  async function selectProfile({
    gameId,
    cardContext,
    openingSessionId,
    expectedRepositoryRevision,
    profileRef,
  } = {}) {
    assertCardContext(cardContext);
    if (!isPlainObject(profileRef)) {
      throw serviceError("OPENING_PROFILE_INVALID", "Profile selection requires an exact Profile reference");
    }
    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      change(current) {
        assertContract(current.openingSession);
        assertCurrentBinding(current.openingSession, cardContext);
        if (current.openingSession.status !== "editing") {
          throw serviceError("OPENING_SESSION_NOT_EDITABLE", "Profile can only be selected while editing");
        }
        if (current.draft !== null) {
          throw serviceError("OPENING_PROFILE_LOCKED", "Profile cannot change after a Draft exists");
        }
        const eligible = storedProfiles(current.openingSession).some(profile =>
          exactProfile(profile, profileRef));
        if (!eligible) {
          throw serviceError("OPENING_PROFILE_NOT_ELIGIBLE", "Profile is not available for this card");
        }
        current.openingSession.profileRef = profileReference(profileRef);
        current.openingSession.updatedAt = clock();
      },
    });
    return cloneState(record);
  }

  function buildDraft(current, input, timestamp, sources) {
    const selected = selectedProfile(current.openingSession);
    if (!selected) {
      throw serviceError("OPENING_PROFILE_NOT_SELECTED", "Select a Profile before saving a Draft");
    }
    if (!isPlainObject(input)
      || typeof input.draftId !== "string"
      || !input.draftId.trim()
      || input.draftId.length > 128) {
      throw serviceError("OPENING_DRAFT_INVALID", "Draft requires a non-empty draftId");
    }
    const normalized = normalizeOpeningDraft({
      profile: selected,
      values: input.values ?? {},
      selectedOptionalModules: input.selectedOptionalModules ?? [],
      moduleCatalog,
      allowIncomplete: true,
    });
    return {
      draftId: input.draftId,
      profileRef: profileReference(selected),
      values: cloneJsonValue(normalized.values),
      selectedOptionalModules: [...normalized.selectedOptionalModules],
      enabledModules: [...normalized.enabledModules],
      modules: cloneJsonValue(normalized.modules),
      initialConditions: cloneJsonValue(normalized.initialConditions),
      sources: cloneJsonValue(sources),
      updatedAt: timestamp,
    };
  }

  function strictDraft(current) {
    const profile = selectedProfile(current.openingSession);
    const draft = current.draft;
    if (!profile) {
      throw serviceError(
        "OPENING_PROFILE_NOT_SELECTED",
        "Select a Profile before completing the opening",
      );
    }
    if (!isPlainObject(draft)
      || draft.openingSessionId !== current.openingSession.openingSessionId
      || !exactProfile(draft.profileRef, profile)) {
      throw serviceError(
        "OPENING_DRAFT_REQUIRED",
        "A saved Draft bound to the selected Profile is required",
      );
    }
    const normalized = normalizeOpeningDraft({
      profile,
      values: draft.values,
      selectedOptionalModules: draft.selectedOptionalModules,
      moduleCatalog,
      allowIncomplete: false,
    });
    const stored = {
      values: draft.values,
      selectedOptionalModules: draft.selectedOptionalModules,
      enabledModules: draft.enabledModules,
      modules: draft.modules,
      initialConditions: draft.initialConditions,
    };
    const rebuilt = {
      values: normalized.values,
      selectedOptionalModules: normalized.selectedOptionalModules,
      enabledModules: normalized.enabledModules,
      modules: normalized.modules,
      initialConditions: normalized.initialConditions,
    };
    if (!isDeepStrictEqual(stored, rebuilt)) {
      throw serviceError(
        "OPENING_DRAFT_INVALID",
        "The saved Draft does not match its trusted Profile normalization",
      );
    }
    return { profile, draft };
  }

  function sourceSelections(draft, profile) {
    if (!Array.isArray(draft.sources)) {
      throw serviceError(
        "OPENING_MATERIAL_SELECTION_INVALID",
        "Draft sources must be an array",
      );
    }
    if (profile.sourceSelection === "none" && draft.sources.length > 0) {
      throw serviceError(
        "OPENING_MATERIAL_NOT_ALLOWED",
        "This Profile does not accept opening worldbook sources",
      );
    }
    if (profile.sourceSelection === "required" && draft.sources.length === 0) {
      throw serviceError(
        "OPENING_MATERIAL_REQUIRED",
        "This Profile requires at least one opening worldbook source",
      );
    }
    return draft.sources.map((source, sourceIndex) => {
      if (!isPlainObject(source)
        || typeof source.sourceId !== "string"
        || !Array.isArray(source.entryRefs)
        || source.entryRefs.length === 0
        || source.entryRefs.some(entry =>
          !isPlainObject(entry)
          || typeof entry.id !== "string"
          || !entry.id.trim())) {
        throw serviceError(
          "OPENING_MATERIAL_SELECTION_INVALID",
          "Draft source " + sourceIndex + " is invalid",
        );
      }
      return {
        sourceId: source.sourceId,
        entryIds: source.entryRefs.map(entry => entry?.id),
      };
    });
  }

  async function verifyCurrentSources({ gameId, profile, draft, signal }) {
    const selections = sourceSelections(draft, profile);
    if (!resolveDraftSources || selections.length === 0) return draft.sources;
    const resolved = await resolveDraftSources({
      gameId,
      profile,
      selections,
      signal,
    });
    if (!isDeepStrictEqual(resolved, draft.sources)) {
      throw serviceError(
        "OPENING_MATERIAL_CHANGED",
        "Opening worldbook sources changed after the Draft was saved",
      );
    }
    return resolved;
  }

  function validatedFrozenState(current, snapshot) {
    if (!isPlainObject(snapshot)
      || snapshot.status !== "frozen"
      || !isPlainObject(snapshot.sourceDraft)
      || !isPlainObject(snapshot.configuration)) {
      throw serviceError(
        "OPENING_SNAPSHOT_INVALID",
        "The frozen Opening Snapshot is incomplete",
      );
    }
    const { draft, profile } = strictDraft(current);
    if (snapshot.sourceDraft.draftId !== draft.draftId
      || snapshot.sourceDraft.draftRevision !== draft.revision
      || snapshot.resolverVersion !== OPENING_RESOLVER_VERSION) {
      throw serviceError(
        "OPENING_SNAPSHOT_INVALID",
        "The frozen Snapshot does not bind the current saved Draft",
      );
    }
    const configuration = buildResolvedOpeningConfiguration({
      session: current.openingSession,
      draft,
      profile,
    });
    const digest = resolvedOpeningConfigurationDigest(configuration);
    if (digest !== snapshot.resolvedDigest
      || !isDeepStrictEqual(configuration, snapshot.configuration)) {
      throw serviceError(
        "OPENING_SNAPSHOT_INVALID",
        "The frozen Snapshot does not match its trusted configuration reconstruction",
      );
    }
    return { configuration, draft, profile };
  }

  function assertReceipt(receipt, request, configuration) {
    if (!isPlainObject(receipt)) {
      throw serviceError(
        "OPENING_RECEIPT_INVALID",
        "Opening Session is ready without an Opening Receipt",
      );
    }
    const expected = buildOpeningReceipt({
      request,
      configuration,
      readyStateDigest: receipt.readyStateDigest,
      consumedAt: receipt.consumedAt,
    });
    if (!isDeepStrictEqual(receipt, expected)) {
      throw serviceError(
        "OPENING_RECEIPT_INVALID",
        "Opening Receipt does not match the frozen configuration",
      );
    }
    return receipt;
  }

  async function saveDraft({
    gameId,
    cardContext,
    openingSessionId,
    expectedRepositoryRevision,
    expectedDraftRevision,
    draft,
  } = {}) {
    assertCardContext(cardContext);
    const preflight = await repository.read({ gameId });
    if (preflight.repositoryRevision !== expectedRepositoryRevision) {
      throw serviceError(
        "REPOSITORY_REVISION_CONFLICT",
        "Repository changed before opening Draft source validation",
      );
    }
    if (preflight.openingSession?.openingSessionId !== openingSessionId) {
      throw serviceError("OPENING_SESSION_CONFLICT", "Opening Session ID does not match");
    }
    assertContract(preflight.openingSession);
    assertCurrentBinding(preflight.openingSession, cardContext);
    const profile = selectedProfile(preflight.openingSession);
    if (!profile) {
      throw serviceError("OPENING_PROFILE_NOT_SELECTED", "Select a Profile before saving a Draft");
    }
    const selections = draft?.sources === undefined ? [] : draft.sources;
    let resolvedSources;
    if (resolveDraftSources) {
      resolvedSources = await resolveDraftSources({
        gameId,
        cardContext,
        profile,
        selections,
      });
    } else {
      if (!Array.isArray(selections) || selections.length > 64) {
        throw serviceError("OPENING_DRAFT_INVALID", "Draft sources must be an array");
      }
      resolvedSources = cloneJsonValue(selections);
    }
    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      draftWrite: { expectedRevision: expectedDraftRevision },
      change(current) {
        assertContract(current.openingSession);
        assertCurrentBinding(current.openingSession, cardContext);
        if (current.openingSession.status !== "editing") {
          throw serviceError("OPENING_SESSION_NOT_EDITABLE", "Draft can only be saved while editing");
        }
        if (current.draft !== null && current.draft.draftId !== draft?.draftId) {
          throw serviceError("OPENING_DRAFT_ID_IMMUTABLE", "Draft ID cannot be replaced");
        }
        const timestamp = clock();
        if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
          throw serviceError("OPENING_CLOCK_INVALID", "Clock must return a non-negative integer");
        }
        current.draft = buildDraft(current, draft, timestamp, resolvedSources);
        current.openingSession.updatedAt = timestamp;
      },
    });
    return cloneState(record);
  }

  async function freezeOpening({
    gameId,
    cardContext,
    openingSessionId,
    expectedRepositoryRevision,
    signal,
  } = {}) {
    assertCardContext(cardContext);
    const preflight = await repository.read({ gameId });
    assertContract(preflight.openingSession);
    if (preflight.openingSession.openingSessionId !== openingSessionId) {
      throw serviceError(
        "OPENING_SESSION_CONFLICT",
        "Opening Session ID does not match",
      );
    }
    if (preflight.resolvedSnapshot !== null) {
      validatedFrozenState(preflight, preflight.resolvedSnapshot);
      return cloneState(preflight);
    }
    if (preflight.repositoryRevision !== expectedRepositoryRevision) {
      throw serviceError(
        "REPOSITORY_REVISION_CONFLICT",
        "Repository changed before freezing the opening",
      );
    }
    assertCurrentBinding(preflight.openingSession, cardContext);
    if (preflight.openingSession.status !== "editing") {
      throw serviceError(
        "OPENING_SESSION_NOT_EDITABLE",
        "Only an editing Opening Session can be frozen",
      );
    }
    const { profile, draft } = strictDraft(preflight);
    signal?.throwIfAborted?.();
    await verifyCurrentSources({
      gameId,
      profile,
      draft,
      signal,
    });
    signal?.throwIfAborted?.();

    const snapshotId = idFactory();
    if (typeof snapshotId !== "string"
      || !snapshotId.trim()
      || snapshotId.length > 128) {
      throw serviceError(
        "OPENING_SNAPSHOT_ID_INVALID",
        "Generated Snapshot ID is invalid",
      );
    }
    const timestamp = clock();
    if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
      throw serviceError(
        "OPENING_CLOCK_INVALID",
        "Clock must return a non-negative integer",
      );
    }

    const record = await repository.transact({
      gameId,
      expectedRepositoryRevision: preflight.repositoryRevision,
      expectedOpeningSessionId: openingSessionId,
      resolvedWrite: {
        mode: "freeze",
        expectedRevision: preflight.resolvedRevisionCounter,
      },
      change(current) {
        assertContract(current.openingSession);
        assertCurrentBinding(current.openingSession, cardContext);
        if (current.openingSession.status !== "editing") {
          throw serviceError(
            "OPENING_SESSION_NOT_EDITABLE",
            "Only an editing Opening Session can be frozen",
          );
        }
        const rebuilt = strictDraft(current);
        if (rebuilt.draft.draftId !== draft.draftId
          || rebuilt.draft.revision !== draft.revision) {
          throw serviceError(
            "OPENING_DRAFT_CHANGED",
            "The Draft changed while the opening was being frozen",
          );
        }
        const configuration = buildResolvedOpeningConfiguration({
          session: current.openingSession,
          draft: rebuilt.draft,
          profile: rebuilt.profile,
        });
        const digest = resolvedOpeningConfigurationDigest(configuration);
        current.resolvedSnapshot = {
          resolvedSnapshotId: snapshotId,
          resolvedRevision: 1,
          resolverVersion: OPENING_RESOLVER_VERSION,
          resolvedDigest: digest,
          status: "frozen",
          sourceDraft: {
            draftId: rebuilt.draft.draftId,
            draftRevision: rebuilt.draft.revision,
          },
          configuration,
          confirmedAt: timestamp,
        };
        current.openingSession.status = "frozen";
        current.openingSession.consumerRequest = null;
        current.openingSession.consumerReceipt = null;
        current.openingSession.updatedAt = timestamp;
      },
    });
    return cloneState(record);
  }

  async function consumeOpening({
    gameId,
    cardContext,
    openingSessionId,
    expectedRepositoryRevision,
    signal,
  } = {}) {
    assertCardContext(cardContext);
    let record = await repository.read({ gameId });
    assertContract(record.openingSession);
    if (record.openingSession.openingSessionId !== openingSessionId) {
      throw serviceError(
        "OPENING_SESSION_CONFLICT",
        "Opening Session ID does not match",
      );
    }

    let frozen = validatedFrozenState(record, record.resolvedSnapshot);
    let request = record.openingSession.consumerRequest;
    if (record.openingSession.status === "ready") {
      if (!isPlainObject(request)) {
        throw serviceError(
          "OPENING_REQUEST_MISSING",
          "Ready Opening Session has no Opening Request",
        );
      }
      assertReceipt(
        record.openingSession.consumerReceipt,
        request,
        frozen.configuration,
      );
      return cloneState(record);
    }

    assertCurrentBinding(record.openingSession, cardContext);
    if (record.openingSession.status === "editing") {
      throw serviceError(
        "OPENING_NOT_FROZEN",
        "Freeze the saved Draft before consuming the opening",
      );
    }
    if (!["frozen", "consuming", "outcome_unknown"].includes(
      record.openingSession.status,
    )) {
      throw serviceError(
        "OPENING_SESSION_STATE_CONFLICT",
        "Opening Session cannot be consumed from its current state",
      );
    }

    if (request === null) {
      const consumerRequestId = idFactory();
      request = buildOpeningConsumerRequest({
        session: record.openingSession,
        snapshot: record.resolvedSnapshot,
        consumerRequestId,
      });
    }
    const expectedRequest = buildOpeningConsumerRequest({
      session: record.openingSession,
      snapshot: record.resolvedSnapshot,
      consumerRequestId: request.consumerRequestId,
    });
    if (!isDeepStrictEqual(request, expectedRequest)) {
      throw serviceError(
        "OPENING_REQUEST_INVALID",
        "Stored Opening Request does not match the frozen Snapshot",
      );
    }

    if (record.openingSession.status === "frozen") {
      if (record.repositoryRevision !== expectedRepositoryRevision) {
        throw serviceError(
          "REPOSITORY_REVISION_CONFLICT",
          "Repository changed before consuming the opening",
        );
      }
      const consumingAt = clock();
      if (!Number.isSafeInteger(consumingAt) || consumingAt < 0) {
        throw serviceError(
          "OPENING_CLOCK_INVALID",
          "Clock must return a non-negative integer",
        );
      }
      record = await repository.transact({
        gameId,
        expectedRepositoryRevision: record.repositoryRevision,
        expectedOpeningSessionId: openingSessionId,
        change(current) {
          assertContract(current.openingSession);
          assertCurrentBinding(current.openingSession, cardContext);
          if (current.openingSession.status !== "frozen") {
            throw serviceError(
              "OPENING_SESSION_STATE_CONFLICT",
              "Opening Session stopped being frozen before consumption",
            );
          }
          current.openingSession.status = "consuming";
          current.openingSession.consumerRequest = cloneJsonValue(request);
          current.openingSession.updatedAt = consumingAt;
        },
      });
    } else if (record.openingSession.status !== "outcome_unknown"
      && record.openingSession.status !== "consuming") {
      throw serviceError(
        "OPENING_SESSION_STATE_CONFLICT",
        "Opening Session cannot resume consumption",
      );
    }

    let ready;
    try {
      ready = validateConsumerReadyResult(await consumer.consume({
        request: cloneJsonValue(request),
        configuration: cloneJsonValue(frozen.configuration),
        signal,
      }));
    } catch (error) {
      if (record.openingSession.status !== "outcome_unknown") {
        try {
          await repository.transact({
            gameId,
            expectedRepositoryRevision: record.repositoryRevision,
            expectedOpeningSessionId: openingSessionId,
            change(current) {
              if (current.openingSession.status === "consuming") {
                current.openingSession.status = "outcome_unknown";
                current.openingSession.updatedAt = clock();
              }
            },
          });
        } catch {}
      }
      throw error;
    }

    const consumedAt = clock();
    if (!Number.isSafeInteger(consumedAt) || consumedAt < 0) {
      throw serviceError(
        "OPENING_CLOCK_INVALID",
        "Clock must return a non-negative integer",
      );
    }
    const receipt = buildOpeningReceipt({
      request,
      configuration: frozen.configuration,
      readyStateDigest: ready.readyStateDigest,
      consumedAt,
    });
    try {
      record = await repository.transact({
        gameId,
        expectedRepositoryRevision: record.repositoryRevision,
        expectedOpeningSessionId: openingSessionId,
        change(current) {
          assertContract(current.openingSession);
          if (!["consuming", "outcome_unknown"].includes(
            current.openingSession.status,
          )
            || !isDeepStrictEqual(current.openingSession.consumerRequest, request)) {
            throw serviceError(
              "OPENING_CONSUMPTION_CONFLICT",
              "Opening consumption changed before its Receipt was committed",
            );
          }
          const rebuilt = validatedFrozenState(current, current.resolvedSnapshot);
          if (rebuilt.configuration.contract.id
            !== frozen.configuration.contract.id
            || rebuilt.configuration.consumer.version
            !== frozen.configuration.consumer.version
            || !isDeepStrictEqual(
              rebuilt.configuration,
              frozen.configuration,
            )) {
            throw serviceError(
              "OPENING_SNAPSHOT_CHANGED",
              "Frozen opening configuration changed during consumption",
            );
          }
          current.openingSession.status = "ready";
          current.openingSession.consumerReceipt = receipt;
          current.openingSession.updatedAt = consumedAt;
        },
      });
      return cloneState(record);
    } catch (error) {
      if (error?.code === "REPOSITORY_REVISION_CONFLICT") {
        const observed = await repository.read({ gameId });
        if (observed.openingSession?.status === "ready"
          && isDeepStrictEqual(
            observed.openingSession.consumerReceipt,
            receipt,
          )) {
          return cloneState(observed);
        }
      }
      throw error;
    }
  }

  return Object.freeze({
    idFactory,
    moduleCatalog,
    getStoredState,
    readState,
    createOrResume,
    selectProfile,
    saveDraft,
    freezeOpening,
    consumeOpening,
  });
}

