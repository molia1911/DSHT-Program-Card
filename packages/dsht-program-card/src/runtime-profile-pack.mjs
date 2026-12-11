import { isDeepStrictEqual } from "node:util";

import {
  isAdapterCapabilityManifestValid,
  isProfileCatalogValid,
} from "./services/profile-compatibility-resolver.mjs";
import { createNarrativeDirector } from "./services/narrative-director.mjs";

export const RUNTIME_PROFILE_PACK_SCHEMA_VERSION = 1;

const PROFILE_ID = /^[a-z][a-z0-9._-]{0,63}$/;
const SEMVER = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-((?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const GAME_MODE_NAME = /^[a-z][a-z0-9._-]{0,63}$/;

function packError(code, message, details) {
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

function hasExactKeys(value, required, optional = []) {
  if (!isPlainObject(value)) return false;
  const allowed = new Set([...required, ...optional]);
  return required.every(key => Object.hasOwn(value, key))
    && Object.keys(value).every(key => allowed.has(key));
}

function profileKey(profile) {
  return String(profile?.id) + "@" + String(profile?.version);
}

function exactProfileRef(value) {
  return isPlainObject(value)
    && hasExactKeys(value, ["id", "version"])
    && typeof value.id === "string"
    && PROFILE_ID.test(value.id)
    && typeof value.version === "string"
    && SEMVER.test(value.version);
}

function assertSameProfileSet(catalogProfiles, manifestProfiles, registrations) {
  const catalog = catalogProfiles.map(profileKey).sort();
  const manifest = manifestProfiles.map(profileKey).sort();
  const runtime = registrations.map(item => profileKey(item.profileRef)).sort();
  const expected = JSON.stringify(catalog);
  if (JSON.stringify(manifest) !== expected) {
    throw packError(
      "RUNTIME_PACK_MANIFEST_PROFILE_MISMATCH",
      "Runtime Pack Manifest Profiles must exactly match its Catalog Profiles",
    );
  }
  const catalogByKey = new Map(catalogProfiles.map(profile => [profileKey(profile), profile]));
  for (const manifestProfile of manifestProfiles) {
    const catalogProfile = catalogByKey.get(profileKey(manifestProfile));
    if (!isDeepStrictEqual(
      manifestProfile.initialization,
      catalogProfile.initialization,
    )) {
      throw packError(
        "RUNTIME_PACK_INITIALIZATION_MISMATCH",
        "Runtime Pack Catalog and Manifest must declare the same initialization contract",
      );
    }
    const adapterModules = new Set(manifestProfile.modules);
    const missingRequired = catalogProfile.requiredModules.filter(
      module => !adapterModules.has(module),
    );
    if (missingRequired.length) {
      const error = packError(
        "RUNTIME_PACK_REQUIRED_MODULE_MISSING",
        "Runtime Pack Manifest must expose every required Catalog module",
      );
      error.modules = missingRequired;
      throw error;
    }
  }
  if (JSON.stringify(runtime) !== expected) {
    const missing = catalog.filter(key => !runtime.includes(key));
    const extra = runtime.filter(key => !catalog.includes(key));
    const error = packError(
      "RUNTIME_PACK_PROFILE_COVERAGE_INVALID",
      "Runtime Pack registrations must exactly cover its Catalog Profiles",
    );
    error.missing = missing;
    error.extra = extra;
    throw error;
  }
}

function validateRegistration(registration, index) {
  if (!hasExactKeys(registration, [
    "profileRef",
    "validateConfiguration",
    "buildRuntimeState",
    "readCommittedRuntimeEntityRegistry",
    "advancePlayableState",
    "projectPlayableState",
  ])
    || !exactProfileRef(registration.profileRef)
    || typeof registration.validateConfiguration !== "function"
    || typeof registration.buildRuntimeState !== "function"
    || typeof registration.readCommittedRuntimeEntityRegistry !== "function"
    || typeof registration.advancePlayableState !== "function"
    || typeof registration.projectPlayableState !== "function") {
    throw packError(
      "RUNTIME_PACK_PROFILE_INVALID",
      "Runtime Pack Profile " + index + " requires an exact Profile reference and five trusted functions",
    );
  }
}

function cloneJson(value) {
  return structuredClone(value);
}

/**
 * Validates one package-owned production Runtime Profile Pack and turns it into
 * the explicit inputs accepted by createV3PluginDefinition.
 *
 * The pack is data plus trusted functions. It cannot introduce a Provider
 * owner, Catalog Profile, Manifest Profile, or GameMode identity outside this
 * package's stable name.
 */
export function createRuntimeProfilePackOptions({
  packageName,
  pack,
} = {}) {
  if (typeof packageName !== "string" || !GAME_MODE_NAME.test(packageName)) {
    throw packError(
      "RUNTIME_PACK_PACKAGE_NAME_INVALID",
      "Runtime Pack requires a stable lowercase package identity",
    );
  }
  if (!hasExactKeys(pack, [
    "schemaVersion",
    "gameMode",
    "manifest",
    "profileCatalog",
    "profiles",
  ], [
    "projectClientState",
    "maxBytes",
    "idFactory",
    "clock",
  ])) {
    throw packError(
      "RUNTIME_PROFILE_PACK_REQUIRED",
      "A complete package-owned Runtime Profile Pack is required before production registration",
    );
  }
  if (pack.schemaVersion !== RUNTIME_PROFILE_PACK_SCHEMA_VERSION) {
    throw packError(
      "RUNTIME_PROFILE_PACK_VERSION_UNSUPPORTED",
      "Runtime Profile Pack schemaVersion must be " + RUNTIME_PROFILE_PACK_SCHEMA_VERSION,
    );
  }
  if (!hasExactKeys(pack.gameMode, ["name", "title", "version"])
    || typeof pack.gameMode.name !== "string"
    || !GAME_MODE_NAME.test(pack.gameMode.name)
    || typeof pack.gameMode.title !== "string"
    || !pack.gameMode.title.trim()
    || !Number.isSafeInteger(pack.gameMode.version)
    || pack.gameMode.version < 1) {
    throw packError(
      "RUNTIME_PACK_GAME_MODE_INVALID",
      "Runtime Pack requires a valid GameMode name, title, and positive integer version",
    );
  }
  if (!isProfileCatalogValid(pack.profileCatalog)) {
    throw packError(
      "RUNTIME_PACK_CATALOG_INVALID",
      "Runtime Pack Catalog must pass the production v1 Catalog validator",
    );
  }
  if (!isAdapterCapabilityManifestValid(pack.manifest)) {
    throw packError(
      "RUNTIME_PACK_MANIFEST_INVALID",
      "Runtime Pack Manifest must pass the production v1 Adapter Manifest validator",
    );
  }
  const providerKey = packageName + ":" + pack.gameMode.name;
  if (pack.manifest.providerKey !== providerKey) {
    throw packError(
      "RUNTIME_PACK_PROVIDER_MISMATCH",
      "Runtime Pack Manifest Provider must be packageName + ':' + GameMode name",
    );
  }
  if (!Array.isArray(pack.profiles) || pack.profiles.length === 0) {
    throw packError(
      "RUNTIME_PACK_PROFILES_REQUIRED",
      "Runtime Pack requires at least one trusted Profile registration",
    );
  }
  pack.profiles.forEach(validateRegistration);
  const seenProfiles = new Set();
  for (const registration of pack.profiles) {
    const key = profileKey(registration.profileRef);
    if (seenProfiles.has(key)) {
      throw packError(
        "RUNTIME_PACK_PROFILE_DUPLICATE",
        "Runtime Pack accepts only one registration per exact Profile version",
      );
    }
    seenProfiles.add(key);
  }
  assertSameProfileSet(
    pack.profileCatalog.profiles,
    pack.manifest.profiles,
    pack.profiles,
  );

  const byProfile = new Map();
  for (const registration of pack.profiles) {
    const key = profileKey(registration.profileRef);
    byProfile.set(key, registration);
  }

  async function validateProfileConfiguration({
    profileDefinition,
    configuration,
    signal,
  } = {}) {
    signal?.throwIfAborted?.();
    const registration = byProfile.get(profileKey(profileDefinition));
    if (!registration) {
      throw packError(
        "RUNTIME_PACK_PROFILE_NOT_REGISTERED",
        "Resolved Configuration selected a Profile absent from the Runtime Pack",
      );
    }
    const result = await registration.validateConfiguration({
      profileDefinition: cloneJson(profileDefinition),
      configuration: cloneJson(configuration),
      signal,
    });
    signal?.throwIfAborted?.();
    return result;
  }

  function projectPlayableState({ state } = {}) {
    const profile = state?.initializationReceipt?.profile;
    const registration = byProfile.get(profileKey(profile));
    if (!registration) {
      throw packError(
        "RUNTIME_PACK_PLAYABLE_PROFILE_INVALID",
        "Playable state requires a Receipt Profile registered in the Runtime Pack",
      );
    }
    return registration.projectPlayableState({ state: cloneJson(state) });
  }

  async function advancePlayableState({ gameId, state, input, signal, agent } = {}) {
    signal?.throwIfAborted?.();
    const profile = state?.initializationReceipt?.profile;
    const registration = byProfile.get(profileKey(profile));
    if (!registration) {
      throw packError(
        "RUNTIME_PACK_PLAYABLE_PROFILE_INVALID",
        "Playable advance requires a Receipt Profile registered in the Runtime Pack",
      );
    }
    const narrativeDirector = typeof agent === "function"
      ? createNarrativeDirector({ agent })
      : undefined;
    const result = await registration.advancePlayableState({
      gameId,
      state: cloneJson(state),
      input: cloneJson(input),
      signal,
      agent,
      narrativeDirector,
    });
    signal?.throwIfAborted?.();
    if (!isPlainObject(result)
      || !isPlainObject(result.state)
      || !Array.isArray(result.events)
      || result.events.some(event => !isPlainObject(event))) {
      throw packError(
        "RUNTIME_PACK_PLAYABLE_ADVANCE_INVALID",
        "Playable advance must return a candidate state and an array of event objects",
      );
    }
    if (result.state.openingSessionId !== state.openingSessionId
      || result.state.lifecycle?.phase !== "playable"
      || !isDeepStrictEqual(
        result.state.initializationReceipt,
        state.initializationReceipt,
      )) {
      throw packError(
        "RUNTIME_PACK_PLAYABLE_ADVANCE_BINDING_INVALID",
        "Playable advance must preserve the Session, playable phase, and Initialization Receipt",
      );
    }
    return cloneJson(result);
  }

  const options = {
    gameModeName: pack.gameMode.name,
    gameModeTitle: pack.gameMode.title.trim(),
    gameModeVersion: pack.gameMode.version,
    providerKey,
    manifest: cloneJson(pack.manifest),
    profileCatalog: cloneJson(pack.profileCatalog),
    profileRuntimeBuilders: pack.profiles.map(registration => ({
      profileRef: cloneJson(registration.profileRef),
      buildRuntimeState: registration.buildRuntimeState,
      readCommittedRuntimeEntityRegistry:
        registration.readCommittedRuntimeEntityRegistry,
    })),
    validateProfileConfiguration,
    advancePlayableState,
    projectPlayableState,
  };
  if (pack.projectClientState !== undefined) {
    if (typeof pack.projectClientState !== "function") {
      throw packError(
        "RUNTIME_PACK_CLIENT_PROJECTOR_INVALID",
        "Runtime Pack projectClientState must be a function when supplied",
      );
    }
    options.projectClientState = pack.projectClientState;
  }
  for (const field of ["maxBytes", "idFactory", "clock"]) {
    if (pack[field] !== undefined) options[field] = pack[field];
  }
  return options;
}
