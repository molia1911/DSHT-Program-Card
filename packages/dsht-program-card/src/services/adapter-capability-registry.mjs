import { isAdapterCapabilityManifestValid } from "./profile-compatibility-resolver.mjs";

const PROVIDER_KEY = /^([^\s:]{1,128}):([a-z][a-z0-9._-]{0,63})$/;

function registryError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function clone(value) {
  return structuredClone(value);
}

/**
 * In-memory trust registry for adapters whose DSH GameMode registration
 * actually succeeded. The registry is intentionally populated only by the
 * registration helper, after ctx.tavern.gameMode() returns its disposer.
 */
export function createAdapterCapabilityRegistry() {
  const entries = new Map();

  function registerAfterHostSuccess({
    providerKey,
    providerName,
    gameModeVersion,
    manifest,
    hostRegistrationCleanup,
  } = {}) {
    if (typeof providerKey !== "string" || !PROVIDER_KEY.test(providerKey)) {
      throw registryError("PROVIDER_KEY_INVALID", "A complete providerKey is required");
    }
    if (typeof providerName !== "string" || !/^[a-z][a-z0-9._-]{0,63}$/.test(providerName)) {
      throw registryError("PROVIDER_NAME_INVALID", "A valid GameMode Provider name is required");
    }
    if (providerKey.split(":")[1] !== providerName) {
      throw registryError("PROVIDER_IDENTITY_MISMATCH", "Provider key suffix must match the actual registered GameMode name");
    }
    if (!Number.isSafeInteger(gameModeVersion) || gameModeVersion < 1) {
      throw registryError("GAME_MODE_VERSION_INVALID", "GameMode version must be a positive integer");
    }
    if (!isAdapterCapabilityManifestValid(manifest)) {
      throw registryError("ADAPTER_MANIFEST_INVALID", "A structurally valid v1 Adapter Manifest is required");
    }
    if (manifest.runtime !== "dsh-game-mode" || manifest.providerKey !== providerKey) {
      throw registryError("ADAPTER_MANIFEST_PROVIDER_MISMATCH", "Manifest runtime/providerKey must match the successful DSH registration");
    }
    if (typeof hostRegistrationCleanup !== "function") {
      throw registryError("HOST_REGISTRATION_CLEANUP_REQUIRED", "The DSH gameMode registration must return its cleanup function");
    }
    if (entries.has(providerKey)) {
      throw registryError("ADAPTER_PROVIDER_ALREADY_REGISTERED", "This providerKey is already registered in the trusted adapter registry");
    }

    const entry = Object.freeze({
      registered: true,
      runtime: "dsh-game-mode",
      providerKey,
      providerName,
      gameModeVersion,
      manifest: clone(manifest),
    });
    entries.set(providerKey, entry);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      if (entries.get(providerKey) === entry) entries.delete(providerKey);
    };
  }

  function resolveRegisteredAdapter({ providerKey } = {}) {
    const entry = entries.get(providerKey);
    if (!entry) return null;
    return {
      registered: true,
      runtime: entry.runtime,
      providerKey: entry.providerKey,
      providerName: entry.providerName,
      gameModeVersion: entry.gameModeVersion,
      manifest: clone(entry.manifest),
    };
  }

  function list() {
    return Array.from(entries.values())
      .map(entry => ({
        providerKey: entry.providerKey,
        providerName: entry.providerName,
        runtime: entry.runtime,
        gameModeVersion: entry.gameModeVersion,
        manifestVersion: entry.manifest.manifestVersion,
      }))
      .sort((a, b) => a.providerKey.localeCompare(b.providerKey));
  }

  return Object.freeze({
    registerAfterHostSuccess,
    resolveRegisteredAdapter,
    list,
  });
}
