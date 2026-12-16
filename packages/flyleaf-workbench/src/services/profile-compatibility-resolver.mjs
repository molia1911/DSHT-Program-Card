import { isDeepStrictEqual } from "node:util";

const PROFILE_ID = /^[a-z][a-z0-9._-]{0,63}$/;
const MODULE_ID = /^[a-z][a-z0-9._-]{0,95}$/;
const CONTRACT_ID = /^[a-z][a-z0-9._-]{0,95}$/;
const PROVIDER_KEY = /^[^\s:]{1,128}:[a-z][a-z0-9._-]{0,63}$/;
const SEMVER = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-((?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

function compatibilityError(code, message, details) {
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

function isUnique(values) {
  return new Set(values).size === values.length;
}

function hasOnlyKeys(value, allowed) {
  return Object.keys(value).every(key => allowed.includes(key));
}

function validModuleList(value, { min = 0 } = {}) {
  return Array.isArray(value)
    && value.length >= min
    && value.every(item => typeof item === "string" && MODULE_ID.test(item))
    && isUnique(value);
}

function validInitialization(value, { allowExtra = false } = {}) {
  return isPlainObject(value)
    && (allowExtra || hasOnlyKeys(value, ["contractId", "contractVersion"]))
    && typeof value.contractId === "string"
    && CONTRACT_ID.test(value.contractId)
    && Number.isSafeInteger(value.contractVersion)
    && value.contractVersion >= 1;
}

function validAdapterContract(value, { allowExtra = false } = {}) {
  return isPlainObject(value)
    && (allowExtra || hasOnlyKeys(value, ["id", "version"]))
    && typeof value.id === "string"
    && CONTRACT_ID.test(value.id)
    && Number.isSafeInteger(value.version)
    && value.version >= 1;
}

function validCardDeclaration(card) {
  if (!isPlainObject(card)
    || card.schemaVersion !== 1
    || card.kind !== "program-driven-card"
    || !Array.isArray(card.profiles)
    || card.profiles.length < 1
    || !isPlainObject(card.runtime)) return false;

  const runtime = card.runtime;
  if (runtime.kind !== "dsh-game-mode"
    || typeof runtime.providerKey !== "string"
    || !PROVIDER_KEY.test(runtime.providerKey)
    || !isPlainObject(runtime.adapterContract)
    || !validAdapterContract(runtime.adapterContract, { allowExtra: true })) return false;

  for (const profile of card.profiles) {
    if (!isPlainObject(profile)
      || typeof profile.id !== "string"
      || !PROFILE_ID.test(profile.id)
      || typeof profile.version !== "string"
      || !SEMVER.test(profile.version)
      || !validModuleList(profile.modules, { min: 1 })
      || !validInitialization(profile.initialization, { allowExtra: true })) return false;
  }
  return true;
}

function validCatalog(catalog) {
  if (!isPlainObject(catalog)
    || !hasOnlyKeys(catalog, ["schemaVersion", "catalogId", "catalogVersion", "profiles"])
    || catalog.schemaVersion !== 1
    || catalog.catalogId !== "flyleaf.profile-catalog"
    || typeof catalog.catalogVersion !== "string"
    || !SEMVER.test(catalog.catalogVersion)
    || !Array.isArray(catalog.profiles)
    || catalog.profiles.length < 1) return false;

  for (const profile of catalog.profiles) {
    if (!isPlainObject(profile)
      || !hasOnlyKeys(profile, ["id", "version", "requiredModules", "optionalModules", "initialization"])
      || typeof profile.id !== "string"
      || !PROFILE_ID.test(profile.id)
      || typeof profile.version !== "string"
      || !SEMVER.test(profile.version)
      || !validModuleList(profile.requiredModules)
      || !validModuleList(profile.optionalModules)
      || (!profile.requiredModules.length && !profile.optionalModules.length)
      || !validInitialization(profile.initialization)) return false;
  }
  const keys = catalog.profiles.map(profileKey);
  return isUnique(keys)
    && catalog.profiles.every(profile =>
      profile.requiredModules.every(module => !profile.optionalModules.includes(module)),
    );
}

export function isProfileCatalogValid(catalog) {
  return validCatalog(catalog);
}

function validManifest(manifest) {
  if (!isPlainObject(manifest)
    || !hasOnlyKeys(manifest, ["schemaVersion", "manifestId", "manifestVersion", "runtime", "providerKey", "adapterContract", "profiles"])
    || manifest.schemaVersion !== 1
    || manifest.manifestId !== "flyleaf.adapter-capabilities"
    || typeof manifest.manifestVersion !== "string"
    || !SEMVER.test(manifest.manifestVersion)
    || manifest.runtime !== "dsh-game-mode"
    || typeof manifest.providerKey !== "string"
    || !PROVIDER_KEY.test(manifest.providerKey)
    || !validAdapterContract(manifest.adapterContract)
    || !Array.isArray(manifest.profiles)
    || manifest.profiles.length < 1) return false;

  for (const profile of manifest.profiles) {
    if (!isPlainObject(profile)
      || !hasOnlyKeys(profile, ["id", "version", "modules", "initialization"])
      || typeof profile.id !== "string"
      || !PROFILE_ID.test(profile.id)
      || typeof profile.version !== "string"
      || !SEMVER.test(profile.version)
      || !validModuleList(profile.modules, { min: 1 })
      || !validInitialization(profile.initialization)) return false;
  }
  return true;
}

export function isAdapterCapabilityManifestValid(manifest) {
  return validManifest(manifest);
}

function profileKey(profile) {
  return profile.id + "@" + profile.version;
}

function fatalResult(errors) {
  return {
    valid: false,
    fatal_errors: Array.from(new Set(errors)).sort(),
    profiles: {},
    snapshot: null,
  };
}

function validateCardContext(cardId, cardRevision) {
  if (typeof cardId !== "string" || !cardId.trim() || cardId.length > 512) {
    throw compatibilityError("TARGET_CARD_ID_INVALID", "A stable DSH target card ID is required");
  }
  if (!(typeof cardRevision === "string" && cardRevision.trim())
    && !(Number.isSafeInteger(cardRevision) && cardRevision >= 0)) {
    throw compatibilityError("TARGET_CARD_REVISION_INVALID", "Card revision must be an opaque non-empty string or a non-negative integer");
  }
}

function dateValue(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw compatibilityError("INVALID_CLOCK_VALUE", "Compatibility clock must return a valid Date or timestamp");
  }
  return date.toISOString();
}

/**
 * Pure v1 three-way capability resolution.
 *
 * profileCatalog must come from the installed Product Two package or its
 * trusted registry. registeredAdapter must be produced by the plugin's
 * trusted registry only after ctx.tavern.gameMode registration succeeds.
 */
export function resolveProfileCompatibility({
  cardDeclaration,
  profileCatalog,
  registeredAdapter,
  cardId,
  cardRevision,
  computedAt = new Date(),
} = {}) {
  validateCardContext(cardId, cardRevision);

  const fatal = [];
  if (isPlainObject(cardDeclaration)
    && Number.isSafeInteger(cardDeclaration.schemaVersion)
    && cardDeclaration.schemaVersion > 1) {
    fatal.push("CARD_CAPABILITY_SCHEMA_UNSUPPORTED");
  } else if (!validCardDeclaration(cardDeclaration)) {
    fatal.push("CARD_CAPABILITY_INVALID");
  }

  if (!isProfileCatalogValid(profileCatalog)) fatal.push("PROFILE_CATALOG_INVALID");
  if (!isPlainObject(registeredAdapter) || registeredAdapter.registered !== true) {
    fatal.push("ADAPTER_PROVIDER_UNAVAILABLE");
  }
  if (registeredAdapter?.registered === true) {
    if (!isPlainObject(registeredAdapter.manifest)
      || !validManifest(registeredAdapter.manifest)) {
      fatal.push("ADAPTER_MANIFEST_INVALID");
    }
  }
  if (fatal.length) return fatalResult(fatal);

  const cardProfiles = cardDeclaration.profiles;
  const catalogProfiles = profileCatalog.profiles;
  const manifest = registeredAdapter.manifest;
  const manifestProfiles = manifest.profiles;

  if (!isUnique(cardProfiles.map(profile => profile.id))) {
    fatal.push("CARD_CAPABILITY_INVALID");
  }
  const catalogKeys = catalogProfiles.map(profileKey);
  if (!isUnique(catalogKeys)
    || catalogProfiles.some(profile =>
      profile.requiredModules.some(module => profile.optionalModules.includes(module)),
    )) {
    fatal.push("PROFILE_CATALOG_INVALID");
  }
  const manifestKeys = manifestProfiles.map(profileKey);
  if (!isUnique(manifestKeys)) fatal.push("ADAPTER_MANIFEST_INVALID");

  if (registeredAdapter.registered !== true) {
    fatal.push("ADAPTER_PROVIDER_UNAVAILABLE");
  } else if (
    registeredAdapter.providerKey !== manifest.providerKey
    || registeredAdapter.runtime !== manifest.runtime
    || cardDeclaration.runtime.providerKey !== registeredAdapter.providerKey
    || cardDeclaration.runtime.kind !== registeredAdapter.runtime
    || !Number.isSafeInteger(registeredAdapter.gameModeVersion)
    || registeredAdapter.gameModeVersion < 1
  ) {
    fatal.push("RUNTIME_PROVIDER_MISMATCH");
  }

  if (!isDeepStrictEqual(cardDeclaration.runtime.adapterContract, manifest.adapterContract)) {
    fatal.push("ADAPTER_CONTRACT_UNSUPPORTED");
  }

  if (fatal.length) return fatalResult(fatal);

  const catalogByKey = new Map(catalogProfiles.map(profile => [profileKey(profile), profile]));
  const manifestByKey = new Map(manifestProfiles.map(profile => [profileKey(profile), profile]));
  const results = {};

  for (const cardProfile of cardProfiles) {
    const id = cardProfile.id;
    const key = profileKey(cardProfile);
    const errors = [];
    const diagnostics = [];
    const catalogProfile = catalogByKey.get(key);
    const adapterProfile = manifestByKey.get(key);

    if (!catalogProfile) {
      const otherVersionExists = catalogProfiles.some(profile => profile.id === id);
      errors.push(otherVersionExists ? "PROFILE_VERSION_UNSUPPORTED" : "PROFILE_NOT_IN_CATALOG");
    }
    if (!adapterProfile) errors.push("PROFILE_NOT_SUPPORTED_BY_ADAPTER");

    let availableModules = [];
    let availableOptional = [];
    if (catalogProfile && adapterProfile) {
      if (!isDeepStrictEqual(cardProfile.initialization, catalogProfile.initialization)
        || !isDeepStrictEqual(catalogProfile.initialization, adapterProfile.initialization)) {
        errors.push("OPENING_CONTRACT_UNSUPPORTED");
      }

      const required = new Set(catalogProfile.requiredModules);
      const optional = new Set(catalogProfile.optionalModules);
      const cardModules = new Set(cardProfile.modules);
      const adapterModules = new Set(adapterProfile.modules);
      const missingRequired = Array.from(required).some(module =>
        !cardModules.has(module) || !adapterModules.has(module),
      );
      if (missingRequired) errors.push("REQUIRED_MODULE_UNAVAILABLE");

      availableOptional = Array.from(optional)
        .filter(module => cardModules.has(module) && adapterModules.has(module))
        .sort();
      availableModules = Array.from(new Set([...required, ...availableOptional])).sort();

      for (const module of Array.from(cardModules).filter(item => !required.has(item) && !optional.has(item)).sort()) {
        diagnostics.push("MODULE_UNSUPPORTED_OR_UNUSED:" + module);
      }
    }

    results[id] = {
      profile_id: id,
      version: cardProfile.version,
      available: errors.length === 0,
      reason_codes: errors,
      modules: errors.length ? [] : availableModules,
      optional_modules: errors.length ? [] : availableOptional,
      diagnostics,
    };
  }

  const timestamp = dateValue(computedAt);
  const snapshot = {
    cardId,
    cardRevision,
    catalogVersion: profileCatalog.catalogVersion,
    manifestVersion: manifest.manifestVersion,
    providerKey: registeredAdapter.providerKey,
    computedAt: timestamp,
  };
  return {
    valid: Object.values(results).some(profile => profile.available),
    fatal_errors: [],
    profiles: results,
    snapshot,
  };
}

export function isGameModeAvailableForNewGame(result) {
  return Boolean(result?.valid) && getSelectableProfiles(result).length > 0;
}

export function getSelectableProfiles(result) {
  if (!result?.valid || !isPlainObject(result.profiles)) return [];
  return Object.values(result.profiles)
    .filter(profile => profile?.available === true)
    .map(profile => structuredClone(profile));
}

export function getSelectedProfile(result, selectedProfileId) {
  const profile = result?.profiles?.[selectedProfileId];
  if (!profile) return { available: false, reason_codes: ["PROFILE_NOT_DECLARED"] };
  return structuredClone(profile);
}

export function compatibilitySnapshotReason(result, currentSnapshot) {
  if (!result?.valid || !isPlainObject(result.snapshot)) return "CARD_CAPABILITY_INVALID";
  if (!isPlainObject(currentSnapshot)) return "CARD_CONTEXT_CHANGED";
  if (result.snapshot.cardId !== currentSnapshot.cardId) return "CARD_CONTEXT_CHANGED";
  if (result.snapshot.cardRevision !== currentSnapshot.cardRevision) return "CARD_REVISION_CHANGED";
  for (const field of ["catalogVersion", "manifestVersion", "providerKey"]) {
    if (result.snapshot[field] !== currentSnapshot[field]) return "COMPATIBILITY_CONTEXT_CHANGED";
  }
  return null;
}

export function isCompatibilityResultCurrent(result, currentSnapshot) {
  return compatibilitySnapshotReason(result, currentSnapshot) === null;
}

/**
 * Production dependency adapter for the target-card creation resolver.
 *
 * loadProfileCatalog must read a package-owned/trusted Catalog.
 * resolveRegisteredAdapter must read a registry entry written only after a
 * real DSH GameMode provider registration has succeeded.
 */
export function createProfileCompatibilityResolver({
  loadProfileCatalog,
  resolveRegisteredAdapter,
  clock = () => new Date(),
} = {}) {
  if (typeof loadProfileCatalog !== "function") {
    throw new TypeError("Profile Compatibility Resolver requires loadProfileCatalog");
  }
  if (typeof resolveRegisteredAdapter !== "function") {
    throw new TypeError("Profile Compatibility Resolver requires resolveRegisteredAdapter");
  }
  if (typeof clock !== "function") {
    throw new TypeError("Profile Compatibility Resolver requires clock");
  }

  return async function resolveCompatibilityContext({ gameId, targetCardContext, signal } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw compatibilityError("INVALID_GAME_ID", "Compatibility resolution requires a DSH gameId");
    }
    if (signal?.aborted) signal.throwIfAborted?.();

    const cardId = targetCardContext?.targetCard?.cardId;
    const cardRevision = targetCardContext?.targetCardRevision;
    const cardDeclaration = targetCardContext?.capabilityDeclaration;
    const providerKey = cardDeclaration?.runtime?.providerKey;

    const [catalog, registeredAdapter] = await Promise.all([
      loadProfileCatalog({ gameId, signal }),
      typeof providerKey === "string"
        ? resolveRegisteredAdapter({ gameId, providerKey, signal })
        : Promise.resolve(null),
    ]);
    if (signal?.aborted) signal.throwIfAborted?.();

    const result = resolveProfileCompatibility({
      cardDeclaration,
      profileCatalog: catalog,
      registeredAdapter,
      cardId,
      cardRevision,
      computedAt: clock(),
    });
    if (!result.valid) {
      const code = result.fatal_errors[0] || "NO_COMPATIBLE_PROFILE";
      throw compatibilityError(
        code,
        "The target card has no fully compatible Profile: " + code,
        {
          fatal_errors: result.fatal_errors,
          profiles: structuredClone(result.profiles),
          snapshot: result.snapshot,
        },
      );
    }

    return {
      eligibleProfiles: getSelectableProfiles(result).map(profile => ({
        id: profile.profile_id,
        version: profile.version,
      })),
      compatibilitySnapshot: structuredClone(result.snapshot),
      runtimeLink: {
        gameId,
        providerKey: registeredAdapter.providerKey,
        gameModeVersion: registeredAdapter.gameModeVersion,
      },
      compatibilityResult: structuredClone(result),
    };
  };
}
