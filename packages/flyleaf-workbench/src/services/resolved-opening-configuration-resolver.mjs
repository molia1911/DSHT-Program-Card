import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import { isProfileCatalogValid } from "./profile-compatibility-resolver.mjs";

const PROFILE_ID = /^[a-z][a-z0-9._-]{0,63}$/;
const MODULE_ID = /^[a-z][a-z0-9._-]{0,95}$/;
const ENTITY_KIND = /^[a-z][a-z0-9._-]{0,63}$/;
const CONTRACT_ID = /^[a-z][a-z0-9._-]{0,95}$/;

function resolverError(code, message, details) {
  const error = new Error(message || code);
  error.code = code;
  if (details !== undefined) error.details = details;
  return error;
}

function fail(code, message, details) {
  throw resolverError(code, message, details);
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clone(value) {
  return structuredClone(value);
}

function abortIfNeeded(signal) {
  if (signal?.aborted) signal.throwIfAborted?.();
}

function hasExactKeys(value, required, optional = []) {
  if (!isPlainObject(value)) return false;
  const allowed = new Set([...required, ...optional]);
  const keys = Object.keys(value);
  return required.every(key => Object.hasOwn(value, key))
    && keys.every(key => allowed.has(key));
}

function validOpaqueString(value, max = 256) {
  return typeof value === "string" && value.length > 0 && value.length <= max;
}

function validRevision(value) {
  return (typeof value === "string" && value.length > 0 && value.length <= 256)
    || (typeof value === "number" && Number.isFinite(value) && value >= 0);
}

function wellFormedUnicode(value) {
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return false;
    }
  }
  return true;
}

/** RFC 8785-compatible serialization for JSON data held in plain JS values. */
export function canonicalizeJson(value) {
  const active = new WeakSet();

  function visit(current, path) {
    if (current === null) return "null";
    if (typeof current === "string") {
      if (!wellFormedUnicode(current)) fail("JSON_CANONICALIZATION_INVALID", "Invalid Unicode string at " + path);
      return JSON.stringify(current);
    }
    if (typeof current === "boolean") return current ? "true" : "false";
    if (typeof current === "number") {
      if (!Number.isFinite(current)) fail("JSON_CANONICALIZATION_INVALID", "Non-finite number at " + path);
      return JSON.stringify(current);
    }
    if (typeof current !== "object") {
      fail("JSON_CANONICALIZATION_INVALID", "Non-JSON value at " + path);
    }
    if (active.has(current)) fail("JSON_CANONICALIZATION_INVALID", "Circular JSON value at " + path);
    active.add(current);
    try {
      if (Array.isArray(current)) {
        const ownKeys = Reflect.ownKeys(current);
        if (ownKeys.some(key => key !== "length"
          && !(typeof key === "string" && /^(0|[1-9][0-9]*)$/.test(key) && Number(key) < current.length))) {
          fail("JSON_CANONICALIZATION_INVALID", "Array has non-index properties at " + path);
        }
        const values = [];
        for (let index = 0; index < current.length; index += 1) {
          if (!Object.hasOwn(current, index)) fail("JSON_CANONICALIZATION_INVALID", "Sparse array at " + path);
          values.push(visit(current[index], path + "[" + index + "]"));
        }
        return "[" + values.join(",") + "]";
      }
      if (!isPlainObject(current)) fail("JSON_CANONICALIZATION_INVALID", "Non-plain object at " + path);
      const ownKeys = Reflect.ownKeys(current);
      if (ownKeys.some(key => typeof key !== "string")) {
        fail("JSON_CANONICALIZATION_INVALID", "Symbol key at " + path);
      }
      const keys = ownKeys;
      for (const key of keys) {
        if (!wellFormedUnicode(key)) fail("JSON_CANONICALIZATION_INVALID", "Invalid Unicode key at " + path);
        const descriptor = Object.getOwnPropertyDescriptor(current, key);
        if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) {
          fail("JSON_CANONICALIZATION_INVALID", "Non-data property at " + path + "." + key);
        }
      }
      keys.sort();
      return "{" + keys.map(key => JSON.stringify(key) + ":" + visit(current[key], path + "." + key)).join(",") + "}";
    } finally {
      active.delete(current);
    }
  }

  return visit(value, "$");
}

export function computeResolvedOpeningConfigurationDigest(configuration) {
  const canonical = canonicalizeJson(configuration);
  const hex = createHash("sha256").update(Buffer.from(canonical, "utf8")).digest("hex");
  return "sha256:" + hex;
}

function assertOuterStructure(configuration) {
  if (!hasExactKeys(configuration, [
    "contract", "openingSession", "target", "profile", "modules", "entities",
    "initialConditions", "custom", "sources",
  ])) fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration must match the v1 top-level schema");

  if (!hasExactKeys(configuration.contract, ["id", "version"])
    || configuration.contract.id !== "flyleaf.opening-config"
    || configuration.contract.version !== 1) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration contract must be flyleaf.opening-config@1");
  }
  const session = configuration.openingSession;
  if (!hasExactKeys(session, ["openingSessionId", "draftId", "draftRevision"])
    || !validOpaqueString(session.openingSessionId, 128)
    || !validOpaqueString(session.draftId, 128)
    || !Number.isSafeInteger(session.draftRevision) || session.draftRevision < 1) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration Session/Draft identity is invalid");
  }

  const target = configuration.target;
  if (!hasExactKeys(target, ["cardId", "cardRevision", "runtime", "compatibility"], ["cardFingerprint"])
    || !validOpaqueString(target.cardId)
    || !validRevision(target.cardRevision)
    || (target.cardFingerprint !== undefined && !/^sha256:[0-9a-f]{64}$/.test(target.cardFingerprint))) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration target is invalid");
  }
  const runtime = target.runtime;
  if (!hasExactKeys(runtime, ["kind", "providerKey", "gameModeVersion", "adapterContract"])
    || runtime.kind !== "dsh-game-mode"
    || !/^[^\s:]{1,128}:[a-z][a-z0-9._-]{0,63}$/.test(runtime.providerKey)
    || !Number.isSafeInteger(runtime.gameModeVersion) || runtime.gameModeVersion < 1
    || !hasExactKeys(runtime.adapterContract, ["id", "version"])
    || typeof runtime.adapterContract.id !== "string" || !CONTRACT_ID.test(runtime.adapterContract.id)
    || !Number.isSafeInteger(runtime.adapterContract.version) || runtime.adapterContract.version < 1) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration runtime identity is invalid");
  }
  const compatibility = target.compatibility;
  if (!hasExactKeys(compatibility, ["catalogVersion", "manifestVersion", "capabilitySchemaVersion"])
    || typeof compatibility.catalogVersion !== "string"
    || typeof compatibility.manifestVersion !== "string"
    || !Number.isSafeInteger(compatibility.capabilitySchemaVersion)
    || compatibility.capabilitySchemaVersion < 1) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration compatibility versions are invalid");
  }

  if (!hasExactKeys(configuration.profile, ["id", "version"])
    || typeof configuration.profile.id !== "string" || !PROFILE_ID.test(configuration.profile.id)
    || !validOpaqueString(configuration.profile.version, 128)) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration Profile identity is invalid");
  }
  const modules = configuration.modules;
  if (!hasExactKeys(modules, ["enabled", "data"])
    || !Array.isArray(modules.enabled) || modules.enabled.length < 1
    || modules.enabled.some(id => typeof id !== "string" || !MODULE_ID.test(id))
    || new Set(modules.enabled).size !== modules.enabled.length
    || !isPlainObject(modules.data)) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration module envelope is invalid");
  }
  if (modules.enabled.some((id, index) => index > 0 && modules.enabled[index - 1] > id)) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Enabled module IDs must use stable lexical order");
  }
  const dataKeys = Object.keys(modules.data);
  if (dataKeys.some(key => !MODULE_ID.test(key))
    || dataKeys.length !== modules.enabled.length
    || modules.enabled.some(id => !Object.hasOwn(modules.data, id))) {
    fail("MODULE_DATA_KEYS_MUST_MATCH_ENABLED", "Module data keys must exactly match enabled module IDs");
  }
  if (modules.enabled.some(id => !isPlainObject(modules.data[id]))) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Each enabled module payload must be an object");
  }

  const entities = configuration.entities;
  if (!hasExactKeys(entities, ["instantiate", "referenceOnly"])
    || !Array.isArray(entities.instantiate) || !Array.isArray(entities.referenceOnly)) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration entity groups are invalid");
  }
  const localIds = [];
  for (const entity of [...entities.instantiate, ...entities.referenceOnly]) {
    if (!hasExactKeys(entity, ["localId", "kind", "schemaVersion", "data"])
      || typeof entity.localId !== "string" || !/^[a-z][a-z0-9._-]{0,95}$/.test(entity.localId)
      || typeof entity.kind !== "string" || !ENTITY_KIND.test(entity.kind)
      || !Number.isSafeInteger(entity.schemaVersion) || entity.schemaVersion < 1
      || !isPlainObject(entity.data)) {
      fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration entity is invalid");
    }
    localIds.push(entity.localId);
  }
  if (new Set(localIds).size !== localIds.length) {
    fail("ENTITY_LOCAL_IDS_MUST_BE_GLOBALLY_UNIQUE", "Entity localId values must be globally unique");
  }

  if (!isPlainObject(configuration.initialConditions)
    || !hasExactKeys(configuration.custom, ["textReferences", "structuredReferences"])
    || !Array.isArray(configuration.custom.textReferences)
    || !Array.isArray(configuration.custom.structuredReferences)
    || [...configuration.custom.textReferences, ...configuration.custom.structuredReferences].some(value => !isPlainObject(value))
    || !Array.isArray(configuration.sources)) {
    fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration conditions, custom data, or sources are invalid");
  }
  for (const source of configuration.sources) {
    if (!isPlainObject(source)
      || !validOpaqueString(source.sourceId)
      || !validOpaqueString(source.kind, 96)
      || (source.revision !== undefined && !validRevision(source.revision))
      || (source.payloadDigest !== undefined && !/^sha256:[0-9a-f]{64}$/.test(source.payloadDigest))
      || (source.entryRefs !== undefined && (!Array.isArray(source.entryRefs) || source.entryRefs.some(ref => !isPlainObject(ref))))) {
      fail("RESOLVED_CONFIGURATION_INVALID", "Resolved Configuration source evidence is invalid");
    }
  }
  canonicalizeJson(configuration);
}

function assertContextBindings({ configuration, request, openingSession, draft, snapshot, trustedTargetContext, profileDefinition }) {
  const resolvedProfile = configuration.profile;
  const expectedProfile = openingSession.profileRef;
  if (!isPlainObject(expectedProfile)
    || resolvedProfile.id !== expectedProfile.id
    || resolvedProfile.version !== expectedProfile.version
    || !isDeepStrictEqual(draft.profileRef, expectedProfile)
    || !isDeepStrictEqual(trustedTargetContext.profileRef, expectedProfile)) {
    fail("RESOLVED_PROFILE_MISMATCH", "Resolved Profile must match the Session selection and current trusted compatibility context");
  }
  if (!trustedTargetContext.eligibleProfiles.some(candidate =>
    candidate.id === expectedProfile.id && candidate.version === expectedProfile.version,
  )) {
    fail("PROFILE_NOT_SUPPORTED_BY_ADAPTER", "Selected Profile is no longer eligible in the current Card/Adapter context");
  }
  if (profileDefinition.id !== resolvedProfile.id || profileDefinition.version !== resolvedProfile.version) {
    fail("PROFILE_NOT_IN_CATALOG", "Selected Profile is not in the current trusted Catalog");
  }
  if (configuration.contract.id !== profileDefinition.initialization.contractId
    || configuration.contract.version !== profileDefinition.initialization.contractVersion) {
    fail("RESOLVED_CONTRACT_MISMATCH", "Resolved contract must match the selected Catalog Profile");
  }
  const allowedModules = new Set(trustedTargetContext.profileCompatibility.modules);
  const requiredModules = new Set(profileDefinition.requiredModules);
  const catalogModules = new Set([...profileDefinition.requiredModules, ...profileDefinition.optionalModules]);
  if (configuration.modules.enabled.some(id => !catalogModules.has(id) || !allowedModules.has(id))) {
    fail("PROFILE_NOT_SUPPORTED_BY_ADAPTER", "Enabled modules must be allowed by the Catalog and current Card/Adapter compatibility result");
  }
  if (Array.from(requiredModules).some(id => !configuration.modules.enabled.includes(id))) {
    fail("REQUIRED_MODULE_UNAVAILABLE", "All required Profile modules must be enabled");
  }

  if (configuration.openingSession.openingSessionId !== request.openingSessionId
    || configuration.openingSession.openingSessionId !== openingSession.openingSessionId
    || configuration.openingSession.draftId !== request.draftId
    || configuration.openingSession.draftId !== draft.draftId
    || configuration.openingSession.draftRevision !== request.draftRevision
    || configuration.openingSession.draftRevision !== draft.revision) {
    fail("RESOLVED_SOURCE_DRAFT_MISMATCH", "Resolved Configuration must identify the exact Request Session and saved Draft");
  }
  if (openingSession.draftRef?.draftId !== draft.draftId
    || openingSession.draftRef?.revision !== draft.revision
    || openingSession.resolvedRef?.resolvedSnapshotId !== snapshot.resolvedSnapshotId
    || openingSession.resolvedRef?.resolvedRevision !== snapshot.resolvedRevision
    || openingSession.resolvedRef?.resolverVersion !== snapshot.resolverVersion
    || openingSession.resolvedRef?.resolvedDigest !== snapshot.resolvedDigest
    || snapshot.sourceDraft?.draftId !== draft.draftId
    || snapshot.sourceDraft?.draftRevision !== draft.revision
    || snapshot.status !== "frozen"
    || snapshot.resolvedSnapshotId !== request.resolvedSnapshotId
    || snapshot.resolvedRevision !== request.resolvedRevision
    || snapshot.resolverVersion !== request.resolverVersion
    || snapshot.resolvedDigest !== request.resolvedDigest) {
    fail("RESOLVED_SNAPSHOT_BINDING_MISMATCH", "Request, Session, Draft, and frozen Snapshot references must agree");
  }

  const context = trustedTargetContext;
  const target = configuration.target;
  if (target.cardId !== context.cardId) fail("CARD_CONTEXT_CHANGED", "Resolved target card differs from the current DSH-bound card");
  if (target.cardRevision !== context.cardRevision) fail("CARD_REVISION_CHANGED", "Resolved target card revision is stale");
  const expectedRuntime = {
    kind: context.runtime.kind,
    providerKey: context.runtime.providerKey,
    gameModeVersion: context.runtime.gameModeVersion,
    adapterContract: context.runtime.adapterContract,
  };
  if (!isDeepStrictEqual(target.runtime, expectedRuntime)) {
    fail("RUNTIME_PROVIDER_MISMATCH", "Resolved target runtime must match the currently registered Provider");
  }
  if (target.compatibility.catalogVersion !== context.compatibilitySnapshot.catalogVersion
    || target.compatibility.manifestVersion !== context.compatibilitySnapshot.manifestVersion
    || target.compatibility.capabilitySchemaVersion !== context.capabilitySchemaVersion) {
    fail("COMPATIBILITY_CONTEXT_CHANGED", "Resolved compatibility versions are stale");
  }
  if ((context.targetFingerprint === null && target.cardFingerprint !== undefined)
    || (context.targetFingerprint !== null && target.cardFingerprint !== context.targetFingerprint)) {
    fail("CARD_CONTEXT_CHANGED", "Resolved target fingerprint differs from the current DSH-bound card");
  }
}

function assertPersistedBindings({ request, openingSession, draft, snapshot }) {
  if (!["initializing", "runtime_linked"].includes(openingSession.status)
    || openingSession.openingSessionId !== request.openingSessionId
    || draft.openingSessionId !== request.openingSessionId
    || openingSession.draftRef?.draftId !== draft.draftId
    || openingSession.draftRef?.revision !== draft.revision
    || request.draftId !== draft.draftId
    || request.draftRevision !== draft.revision
    || snapshot.status !== "frozen"
    || snapshot.resolvedSnapshotId !== request.resolvedSnapshotId
    || snapshot.resolvedRevision !== request.resolvedRevision
    || snapshot.resolverVersion !== request.resolverVersion
    || snapshot.resolvedDigest !== request.resolvedDigest
    || snapshot.sourceDraft?.draftId !== draft.draftId
    || snapshot.sourceDraft?.draftRevision !== draft.revision
    || openingSession.resolvedRef?.resolvedSnapshotId !== snapshot.resolvedSnapshotId
    || openingSession.resolvedRef?.resolvedRevision !== snapshot.resolvedRevision
    || openingSession.resolvedRef?.resolverVersion !== snapshot.resolverVersion
    || openingSession.resolvedRef?.resolvedDigest !== snapshot.resolvedDigest
    || openingSession.resolvedRef?.sourceDraft?.draftId !== draft.draftId
    || openingSession.resolvedRef?.sourceDraft?.draftRevision !== draft.revision) {
    fail("RESOLVED_SNAPSHOT_BINDING_MISMATCH", "Request, Session, Draft, and frozen Snapshot references must agree before rebuilding");
  }
}

/**
 * Creates the deterministic server-side rebuild hook consumed by
 * createInitializationAdvanceAdapter. The Draft-to-envelope mapping and
 * Profile-specific payload validation remain explicit package dependencies.
 */
export function createResolvedOpeningConfigurationResolver({
  loadProfileCatalog,
  buildConfiguration,
  validateProfileConfiguration,
} = {}) {
  for (const [value, name] of [
    [loadProfileCatalog, "loadProfileCatalog"],
    [buildConfiguration, "buildConfiguration"],
    [validateProfileConfiguration, "validateProfileConfiguration"],
  ]) {
    if (typeof value !== "function") {
      throw new TypeError("Resolved Configuration Resolver requires " + name);
    }
  }

  return async function resolveFrozenConfiguration({
    gameId,
    request,
    openingSession,
    draft,
    snapshot,
    trustedTargetContext,
    signal,
  } = {}) {
    abortIfNeeded(signal);
    if (typeof gameId !== "string" || !gameId.trim()
      || !isPlainObject(request) || !isPlainObject(openingSession)
      || !isPlainObject(draft) || !isPlainObject(snapshot)
      || !isPlainObject(trustedTargetContext)
      || !isPlainObject(trustedTargetContext.compatibilitySnapshot)
      || !Array.isArray(trustedTargetContext.eligibleProfiles)
      || !isPlainObject(trustedTargetContext.profileCompatibility)
      || !Array.isArray(trustedTargetContext.profileCompatibility.modules)
      || !Array.isArray(trustedTargetContext.profileCompatibility.optional_modules)
      || trustedTargetContext.profileCompatibility.available !== true
      || trustedTargetContext.profileCompatibility.version !== openingSession.profileRef?.version) {
      fail("RESOLVED_CONFIGURATION_INPUT_INVALID", "Resolver requires the authoritative Request, Session, Draft, Snapshot, and trusted target context");
    }
    assertPersistedBindings({ request, openingSession, draft, snapshot });

    const catalog = await loadProfileCatalog({ gameId, signal });
    abortIfNeeded(signal);
    if (!isProfileCatalogValid(catalog)
      || catalog.catalogVersion !== trustedTargetContext.compatibilitySnapshot.catalogVersion) {
      fail("COMPATIBILITY_CONTEXT_CHANGED", "Trusted Profile Catalog is invalid or changed since compatibility was resolved");
    }
    const profileDefinition = catalog.profiles.find(profile =>
      profile.id === openingSession.profileRef?.id
        && profile.version === openingSession.profileRef?.version,
    );
    if (!profileDefinition) fail("PROFILE_NOT_IN_CATALOG", "Selected Profile is absent from the current trusted Catalog");

    const configuration = await buildConfiguration({
      gameId,
      request: clone(request),
      openingSession: clone(openingSession),
      draft: clone(draft),
      snapshot: clone(snapshot),
      profileDefinition: clone(profileDefinition),
      trustedTargetContext: clone(trustedTargetContext),
      signal,
    });
    abortIfNeeded(signal);
    assertOuterStructure(configuration);
    assertContextBindings({
      configuration,
      request,
      openingSession,
      draft,
      snapshot,
      trustedTargetContext,
      profileDefinition,
    });

    const profileErrors = await validateProfileConfiguration({
      profileDefinition: clone(profileDefinition),
      configuration: clone(configuration),
      signal,
    });
    abortIfNeeded(signal);
    if (!Array.isArray(profileErrors)
      || profileErrors.some(error => typeof error !== "string" || !error.trim())) {
      fail("PROFILE_VALIDATOR_INVALID", "Profile validator must return an array of error codes");
    }
    if (profileErrors.length > 0) {
      fail("PROFILE_SCHEMA_INVALID", "Resolved Configuration failed Profile-specific validation", profileErrors);
    }

    const digest = computeResolvedOpeningConfigurationDigest(configuration);
    if (digest !== snapshot.resolvedDigest || digest !== request.resolvedDigest) {
      fail("RESOLVED_DIGEST_MISMATCH", "Rebuilt Resolved Configuration does not match the frozen Request Digest");
    }
    return { configuration: clone(configuration), digest };
  };
}
