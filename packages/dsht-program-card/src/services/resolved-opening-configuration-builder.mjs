import { computeResolvedOpeningConfigurationDigest } from "./resolved-opening-configuration-resolver.mjs";

function builderError(code, message, details) {
  const error = new Error(message || code);
  error.code = code;
  if (details !== undefined) error.details = details;
  return error;
}

function fail(code, message, details) {
  throw builderError(code, message, details);
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clone(value) {
  return structuredClone(value);
}

function hasExactKeys(value, required, optional = []) {
  if (!isPlainObject(value)) return false;
  const allowed = new Set([...required, ...optional]);
  return required.every(key => Object.hasOwn(value, key))
    && Object.keys(value).every(key => allowed.has(key));
}

function exactProfile(left, right) {
  return isPlainObject(left)
    && isPlainObject(right)
    && typeof left.id === "string"
    && typeof left.version === "string"
    && left.id === right.id
    && left.version === right.version;
}

function validCardFingerprint(value) {
  return value === undefined || value === null || /^sha256:[0-9a-f]{64}$/.test(value);
}

function requireConfigurationInputs({
  request,
  openingSession,
  draft,
  snapshot,
  profileDefinition,
  trustedTargetContext,
}) {
  if (!isPlainObject(request)
    || typeof request.openingSessionId !== "string"
    || typeof request.draftId !== "string"
    || !Number.isSafeInteger(request.draftRevision)
    || request.draftRevision < 1
    || !isPlainObject(openingSession)
    || !isPlainObject(draft)
    || !isPlainObject(snapshot)
    || !isPlainObject(profileDefinition)
    || !isPlainObject(trustedTargetContext)) {
    fail("RESOLVED_CONFIGURATION_INPUT_INVALID", "Configuration builder requires the exact Request, Session, Draft, Snapshot, Profile, and trusted target context");
  }

  const selectedProfile = openingSession.profileRef;
  if (openingSession.openingSessionId !== request.openingSessionId
    || openingSession.draftRef?.draftId !== request.draftId
    || openingSession.draftRef?.revision !== request.draftRevision
    || openingSession.resolvedRef?.resolvedSnapshotId !== snapshot.resolvedSnapshotId
    || openingSession.resolvedRef?.resolvedRevision !== snapshot.resolvedRevision
    || openingSession.resolvedRef?.resolverVersion !== snapshot.resolverVersion
    || openingSession.resolvedRef?.resolvedDigest !== snapshot.resolvedDigest
    || draft.draftId !== request.draftId
    || draft.openingSessionId !== request.openingSessionId
    || draft.revision !== request.draftRevision
    || snapshot.status !== "frozen"
    || snapshot.sourceDraft?.draftId !== request.draftId
    || snapshot.sourceDraft?.draftRevision !== request.draftRevision
    || !exactProfile(selectedProfile, draft.profileRef)
    || !exactProfile(selectedProfile, profileDefinition)
    || !exactProfile(selectedProfile, trustedTargetContext.profileRef)) {
    fail("RESOLVED_SOURCE_DRAFT_MISMATCH", "Builder inputs must bind the exact current Session, Draft, Snapshot, and selected Profile");
  }
}

function validateDraftFields(draft) {
  if (!Array.isArray(draft.enabledModules)
    || draft.enabledModules.some(id => typeof id !== "string")
    || !isPlainObject(draft.modules)
    || !isPlainObject(draft.entities)
    || !Array.isArray(draft.entities.instantiate)
    || !Array.isArray(draft.entities.referenceOnly)) {
    fail("DRAFT_CONFIGURATION_FIELDS_INVALID", "Draft must contain the v1 module and entity containers");
  }
}

function readEntityEntity(value, groupName) {
  if (!hasExactKeys(value, ["localId", "kind", "schemaVersion", "data"])
    || typeof value.localId !== "string"
    || typeof value.kind !== "string"
    || !Number.isSafeInteger(value.schemaVersion)
    || !isPlainObject(value.data)) {
    fail("DRAFT_ENTITY_INVALID", "Draft entity in " + groupName + " requires localId, kind, schemaVersion, and data objects");
  }
  return clone(value);
}

function readEntities(draft) {
  const localIds = new Set();
  function readGroup(groupName) {
    return Object.fromEntries(draft.entities[groupName].map(source => {
      const entity = readEntityEntity(source, groupName);
      if (localIds.has(entity.localId)) {
        fail("DRAFT_ENTITY_LOCAL_ID_DUPLICATE", "Draft entity localId values must be globally unique");
      }
      localIds.add(entity.localId);
      return [entity.localId, entity];
    }));
  }
  return {
    instantiate: readGroup("instantiate"),
    referenceOnly: readGroup("referenceOnly"),
  };
}

function readCustom(draft) {
  const value = draft.customData?.configuration ?? {
    textReferences: [],
    structuredReferences: [],
  };
  if (!hasExactKeys(value, ["textReferences", "structuredReferences"])
    || !Array.isArray(value.textReferences)
    || !Array.isArray(value.structuredReferences)) {
    fail("DRAFT_CUSTOM_INVALID", "Draft customData.configuration requires the two v1 reference arrays");
  }
  return clone(value);
}

function validRuntimeIdentity(value) {
  return hasExactKeys(value, ["kind", "providerKey", "gameModeVersion", "adapterContract"])
    && value.kind === "dsh-game-mode"
    && typeof value.providerKey === "string"
    && Number.isSafeInteger(value.gameModeVersion)
    && value.gameModeVersion > 0
    && hasExactKeys(value.adapterContract, ["id", "version"]);
}

function createRawConfigurationBuilder() {
  return function buildRawConfiguration({
    gameId,
    signal,
    request,
    openingSession,
    draft,
    snapshot,
    profileDefinition,
    trustedTargetContext,
  } = {}) {
    signal?.throwIfAborted?.();
    if (typeof gameId !== "string" || !gameId.trim()) {
      fail("INVALID_GAME_ID", "Configuration builder requires the DSH gameId");
    }
    requireConfigurationInputs({
      request,
      openingSession,
      draft,
      snapshot,
      profileDefinition,
      trustedTargetContext,
    });
    validateDraftFields(draft);

    const runtime = trustedTargetContext.runtime;
    if (!hasExactKeys(trustedTargetContext, [
      "cardId", "cardRevision", "runtime", "compatibilitySnapshot",
      "profileRef", "eligibleProfiles", "profileCompatibility", "capabilitySchemaVersion",
    ], ["targetFingerprint"])
      || typeof trustedTargetContext.cardId !== "string"
      || !trustedTargetContext.cardId
      || !((typeof trustedTargetContext.cardRevision === "string"
          && trustedTargetContext.cardRevision.length > 0)
        || (Number.isSafeInteger(trustedTargetContext.cardRevision)
          && trustedTargetContext.cardRevision >= 0))
      || !validRuntimeIdentity(runtime)
      || !validCardFingerprint(trustedTargetContext.targetFingerprint)
      || !hasExactKeys(trustedTargetContext.compatibilitySnapshot, [
        "cardId", "cardRevision", "catalogVersion", "manifestVersion", "providerKey",
      ], ["computedAt"])
      || !hasExactKeys(trustedTargetContext.profileCompatibility, [
        "available", "version", "modules", "optional_modules",
      ], ["profile_id", "reason_codes", "diagnostics"])
      || trustedTargetContext.profileCompatibility.available !== true
      || (Object.hasOwn(trustedTargetContext.profileCompatibility, "profile_id")
        && trustedTargetContext.profileCompatibility.profile_id !== profileDefinition.id)
      || (trustedTargetContext.profileCompatibility.reason_codes !== undefined
        && (!Array.isArray(trustedTargetContext.profileCompatibility.reason_codes)
          || trustedTargetContext.profileCompatibility.reason_codes.some(
            reason => typeof reason !== "string",
          )))
      || (trustedTargetContext.profileCompatibility.diagnostics !== undefined
        && !Array.isArray(trustedTargetContext.profileCompatibility.diagnostics))
      || !hasExactKeys(profileDefinition, [
        "id", "version", "requiredModules", "optionalModules", "initialization",
      ])
      || !hasExactKeys(profileDefinition.initialization, [
        "contractId", "contractVersion",
      ])) {
      fail("RESOLVED_CONFIGURATION_INPUT_INVALID", "Trusted target context or Profile definition is incomplete");
    }

    const enabled = draft.enabledModules;
    if (enabled.some((id, index) => index > 0 && enabled[index - 1] >= id)) {
      fail("DRAFT_MODULE_ORDER_INVALID", "Draft enabledModules must be unique and in stable lexical order");
    }
    if (Object.keys(draft.modules).length !== enabled.length
      || enabled.some(id => !Object.hasOwn(draft.modules, id))) {
      fail("MODULE_DATA_KEYS_MUST_MATCH_ENABLED", "Draft module data keys must exactly match enabledModules");
    }
    if (Object.values(draft.modules).some(value => !isPlainObject(value))) {
      fail("DRAFT_MODULE_INVALID", "Every enabled Draft module must be an object");
    }
    const requiredModules = new Set(profileDefinition.requiredModules);
    const catalogModules = new Set([...requiredModules, ...profileDefinition.optionalModules]);
    const availableModules = new Set(trustedTargetContext.profileCompatibility.modules);
    if (enabled.some(id => !catalogModules.has(id) || !availableModules.has(id))) {
      fail("PROFILE_NOT_SUPPORTED_BY_ADAPTER", "Draft enabled modules must be defined by the Catalog and available in the trusted Adapter intersection");
    }
    if ([...requiredModules].some(id => !enabled.includes(id))) {
      fail("REQUIRED_MODULE_UNAVAILABLE", "Draft must enable all required modules of the selected Profile");
    }

    return {
      contract: {
        id: profileDefinition.initialization.contractId,
        version: profileDefinition.initialization.contractVersion,
      },
      openingSession: {
        openingSessionId: request.openingSessionId,
        draftId: request.draftId,
        draftRevision: request.draftRevision,
      },
      target: {
        ...(Object.hasOwn(trustedTargetContext, "targetFingerprint")
          && trustedTargetContext.targetFingerprint !== null
          ? { cardFingerprint: trustedTargetContext.targetFingerprint }
          : {}),
        cardId: trustedTargetContext.cardId,
        cardRevision: trustedTargetContext.cardRevision,
        runtime: clone(runtime),
        compatibility: {
          catalogVersion: trustedTargetContext.compatibilitySnapshot.catalogVersion,
          manifestVersion: trustedTargetContext.compatibilitySnapshot.manifestVersion,
          capabilitySchemaVersion: trustedTargetContext.capabilitySchemaVersion,
        },
      },
      profile: clone(openingSession.profileRef),
      modules: {
        enabled: clone(enabled),
        data: clone(draft.modules),
      },
      entities: Object.fromEntries(Object.entries(readEntities(draft)).map(([name, fields]) => [
        name, Object.values(fields),
      ])),
      initialConditions: clone(draft.initialConditions ?? {}),
      custom: readCustom(draft),
      sources: clone(draft.sources ?? []),
    };
  };
}

/**
 * Deterministically maps a frozen Draft to the v1 config envelope.
 * The caller must pass the server-loaded, exact Catalog Profile definition
 * and current trusted target context. This builder does not add unselected
 * modules, invent defaults, or consult browser input.
 */
export function createResolvedOpeningConfigurationBuilder() {
  const buildRawConfiguration = createRawConfigurationBuilder();
  return function buildConfiguration(args = {}) {
    args.signal?.throwIfAborted?.();
    return buildRawConfiguration(args);
  };
}

/**
 * Computes the digest from the exact Draft and current trusted inputs.
 * Digest equality with the request/snapshot is intentionally checked by the
 * existing Resolver, after its outer and Profile-specific validation.
 */
export function computeDraftResolvedOpeningConfigurationDigest({
  buildConfiguration = createResolvedOpeningConfigurationBuilder(),
  ...args
} = {}) {
  if (typeof buildConfiguration !== "function") {
    throw new TypeError("Draft Resolved Configuration digest requires buildConfiguration");
  }
  const configuration = buildConfiguration(args);
  return computeResolvedOpeningConfigurationDigest(configuration);
}
