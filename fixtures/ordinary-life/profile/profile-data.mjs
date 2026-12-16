import {
  ORDINARY_LIFE_ADAPTER_CONTRACT,
  ORDINARY_LIFE_INITIALIZATION,
  ORDINARY_LIFE_MODULES,
  ORDINARY_LIFE_PROFILE_REF,
} from "./constants.mjs";

function clone(value) {
  return structuredClone(value);
}

export function createOrdinaryLifeProfileCatalog() {
  return {
    schemaVersion: 1,
    catalogId: "flyleaf.profile-catalog",
    catalogVersion: "1.0.0",
    profiles: [{
      ...clone(ORDINARY_LIFE_PROFILE_REF),
      requiredModules: [...ORDINARY_LIFE_MODULES],
      optionalModules: [],
      initialization: clone(ORDINARY_LIFE_INITIALIZATION),
    }],
  };
}

export function createOrdinaryLifeManifest({ providerKey } = {}) {
  if (typeof providerKey !== "string" || !providerKey.trim()) {
    throw new TypeError("Ordinary Life Manifest requires the trusted Provider key");
  }
  return {
    schemaVersion: 1,
    manifestId: "flyleaf.adapter-capabilities",
    manifestVersion: "1.0.0",
    runtime: "dsh-game-mode",
    providerKey,
    adapterContract: clone(ORDINARY_LIFE_ADAPTER_CONTRACT),
    profiles: [{
      ...clone(ORDINARY_LIFE_PROFILE_REF),
      modules: [...ORDINARY_LIFE_MODULES],
      initialization: clone(ORDINARY_LIFE_INITIALIZATION),
    }],
  };
}
