import test from "node:test";
import assert from "node:assert/strict";

import {
  compatibilitySnapshotReason,
  createProfileCompatibilityResolver,
  getSelectableProfiles,
  getSelectedProfile,
  isCompatibilityResultCurrent,
  isGameModeAvailableForNewGame,
  resolveProfileCompatibility,
} from "../src/services/profile-compatibility-resolver.mjs";

function cardProfile(id = "life-simulation", version = "1.0.0", modules = [
  "world-state", "character-state", "relationship",
]) {
  return {
    id,
    version,
    modules: [...modules],
    initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
  };
}

function baseCard() {
  return {
    schemaVersion: 1,
    kind: "program-driven-card",
    profiles: [cardProfile()],
    runtime: {
      kind: "dsh-game-mode",
      providerKey: "flyleaf-program:life-simulation",
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
  };
}

function baseCatalog() {
  return {
    schemaVersion: 1,
    catalogId: "flyleaf.profile-catalog",
    catalogVersion: "1.0.0",
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      requiredModules: ["world-state", "character-state"],
      optionalModules: ["relationship", "economy"],
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
    }],
  };
}

function baseManifest() {
  return {
    schemaVersion: 1,
    manifestId: "flyleaf.adapter-capabilities",
    manifestVersion: "1.0.0",
    runtime: "dsh-game-mode",
    providerKey: "flyleaf-program:life-simulation",
    adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      modules: ["world-state", "character-state", "relationship"],
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
    }],
  };
}

function registeredAdapter() {
  return {
    registered: true,
    runtime: "dsh-game-mode",
    providerKey: "flyleaf-program:life-simulation",
    gameModeVersion: 1,
    manifest: baseManifest(),
  };
}

function resolve(overrides = {}) {
  return resolveProfileCompatibility({
    cardDeclaration: overrides.cardDeclaration ?? baseCard(),
    profileCatalog: overrides.profileCatalog ?? baseCatalog(),
    registeredAdapter: overrides.registeredAdapter ?? registeredAdapter(),
    cardId: overrides.cardId ?? "card-123",
    cardRevision: overrides.cardRevision ?? "rev-7",
    computedAt: overrides.computedAt ?? new Date("2026-12-09T12:00:00.000Z"),
  });
}

test("valid Profile uses required modules plus the three-way optional intersection", () => {
  const result = resolve();
  assert.equal(result.valid, true);
  assert.deepEqual(result.profiles["life-simulation"].modules, [
    "character-state", "relationship", "world-state",
  ]);
  assert.deepEqual(result.profiles["life-simulation"].optional_modules, ["relationship"]);
});

test("unknown Card module is diagnosed but never granted", () => {
  const card = baseCard();
  card.profiles[0].modules.push("unknown-module");
  const profile = resolve({ cardDeclaration: card }).profiles["life-simulation"];
  assert.deepEqual(profile.diagnostics, ["MODULE_UNSUPPORTED_OR_UNUSED:unknown-module"]);
  assert.equal(profile.modules.includes("unknown-module"), false);
});

test("duplicate Card Profile ID invalidates the whole declaration", () => {
  const card = baseCard();
  card.profiles.push(cardProfile("life-simulation", "2.0.0"));
  assert.deepEqual(resolve({ cardDeclaration: card }).fatal_errors, ["CARD_CAPABILITY_INVALID"]);
});

test("duplicate Catalog Profile ID and version invalidates the Catalog", () => {
  const catalog = baseCatalog();
  catalog.profiles.push(structuredClone(catalog.profiles[0]));
  assert.deepEqual(resolve({ profileCatalog: catalog }).fatal_errors, ["PROFILE_CATALOG_INVALID"]);
});

test("Catalog allows the same Profile ID at different exact versions", () => {
  const catalog = baseCatalog();
  catalog.profiles.push({ ...structuredClone(catalog.profiles[0]), version: "2.0.0" });
  const card = baseCard();
  card.profiles[0].version = "2.0.0";
  const manifest = baseManifest();
  manifest.profiles[0].version = "2.0.0";
  assert.equal(resolve({ profileCatalog: catalog, cardDeclaration: card, registeredAdapter: {
    ...registeredAdapter(), manifest,
  }}).profiles["life-simulation"].available, true);
});

test("Catalog required and optional module overlap invalidates the Catalog", () => {
  const catalog = baseCatalog();
  catalog.profiles[0].optionalModules.push("world-state");
  assert.deepEqual(resolve({ profileCatalog: catalog }).fatal_errors, ["PROFILE_CATALOG_INVALID"]);
});

test("duplicate Manifest Profile ID and version invalidates the Manifest", () => {
  const manifest = baseManifest();
  manifest.profiles.push(structuredClone(manifest.profiles[0]));
  assert.deepEqual(resolve({ registeredAdapter: { ...registeredAdapter(), manifest } }).fatal_errors, ["ADAPTER_MANIFEST_INVALID"]);
});

test("unregistered Provider blocks every Profile", () => {
  assert.deepEqual(resolve({ registeredAdapter: { ...registeredAdapter(), registered: false } }).fatal_errors, ["ADAPTER_PROVIDER_UNAVAILABLE"]);
});

test("Provider identity mismatch blocks every Profile", () => {
  assert.deepEqual(resolve({
    registeredAdapter: { ...registeredAdapter(), providerKey: "other:provider" },
  }).fatal_errors, ["RUNTIME_PROVIDER_MISMATCH"]);
});

test("Adapter contract comparison is independent of JSON object key order", () => {
  const card = baseCard();
  card.runtime.adapterContract = { version: 1, id: "flyleaf.runtime-adapter" };
  const adapter = registeredAdapter();
  adapter.manifest.adapterContract = { version: 1, id: "flyleaf.runtime-adapter" };
  assert.equal(resolve({ cardDeclaration: card, registeredAdapter: adapter }).valid, true);
});

test("Profile initialization comparison is independent of JSON object key order", () => {
  const card = baseCard();
  card.profiles[0].initialization = { contractVersion: 1, contractId: "flyleaf.opening-config" };
  const catalog = baseCatalog();
  catalog.profiles[0].initialization = { contractVersion: 1, contractId: "flyleaf.opening-config" };
  const adapter = registeredAdapter();
  adapter.manifest.profiles[0].initialization = { contractVersion: 1, contractId: "flyleaf.opening-config" };
  assert.equal(resolve({ cardDeclaration: card, profileCatalog: catalog, registeredAdapter: adapter }).valid, true);
});

test("Adapter contract mismatch blocks every Profile", () => {
  const card = baseCard();
  card.runtime.adapterContract.version = 2;
  assert.deepEqual(resolve({ cardDeclaration: card }).fatal_errors, ["ADAPTER_CONTRACT_UNSUPPORTED"]);
});

test("unsupported Profile version disables only that Profile", () => {
  const card = baseCard();
  card.profiles.push(cardProfile("life-simulation", "2.0.0"));
  // Card Profile IDs are unique across the declaration; use a second ID for this branch.
  card.profiles[1].id = "life-simulation-alt";
  const result = resolve({ cardDeclaration: card });
  assert.equal(result.profiles["life-simulation"].available, true);
  assert.deepEqual(result.profiles["life-simulation-alt"].reason_codes, ["PROFILE_NOT_IN_CATALOG", "PROFILE_NOT_SUPPORTED_BY_ADAPTER"]);
});

test("missing required Card module disables its Profile", () => {
  const card = baseCard();
  card.profiles[0].modules = ["world-state", "relationship"];
  assert.deepEqual(resolve({ cardDeclaration: card }).profiles["life-simulation"].reason_codes, ["REQUIRED_MODULE_UNAVAILABLE"]);
});

test("missing required Adapter module disables its Profile", () => {
  const adapter = registeredAdapter();
  adapter.manifest.profiles[0].modules = ["world-state", "relationship"];
  assert.deepEqual(resolve({ registeredAdapter: adapter }).profiles["life-simulation"].reason_codes, ["REQUIRED_MODULE_UNAVAILABLE"]);
});

test("optional module missing from Adapter is not opened", () => {
  const adapter = registeredAdapter();
  adapter.manifest.profiles[0].modules = ["world-state", "character-state"];
  const profile = resolve({ registeredAdapter: adapter }).profiles["life-simulation"];
  assert.equal(profile.available, true);
  assert.deepEqual(profile.optional_modules, []);
});

test("initialization contract mismatch disables only the corresponding Profile", () => {
  const card = baseCard();
  card.profiles[0].initialization.contractVersion = 2;
  assert.deepEqual(resolve({ cardDeclaration: card }).profiles["life-simulation"].reason_codes, ["OPENING_CONTRACT_UNSUPPORTED"]);
});

test("Catalog schema rejects missing Catalog version", () => {
  const catalog = baseCatalog();
  delete catalog.catalogVersion;
  assert.deepEqual(resolve({ profileCatalog: catalog }).fatal_errors, ["PROFILE_CATALOG_INVALID"]);
});

test("Catalog schema rejects duplicate module items", () => {
  const catalog = baseCatalog();
  catalog.profiles[0].requiredModules.push("world-state");
  assert.deepEqual(resolve({ profileCatalog: catalog }).fatal_errors, ["PROFILE_CATALOG_INVALID"]);
});

test("Manifest schema rejects missing Provider key", () => {
  const manifest = baseManifest();
  delete manifest.providerKey;
  assert.deepEqual(resolve({ registeredAdapter: { ...registeredAdapter(), manifest } }).fatal_errors, ["ADAPTER_MANIFEST_INVALID"]);
});

test("Manifest schema rejects duplicate module items", () => {
  const manifest = baseManifest();
  manifest.profiles[0].modules.push("world-state");
  assert.deepEqual(resolve({ registeredAdapter: { ...registeredAdapter(), manifest } }).fatal_errors, ["ADAPTER_MANIFEST_INVALID"]);
});

test("future Card schema version has a distinct compatibility reason", () => {
  const card = baseCard();
  card.schemaVersion = 2;
  assert.deepEqual(resolve({ cardDeclaration: card }).fatal_errors, ["CARD_CAPABILITY_SCHEMA_UNSUPPORTED"]);
});

test("Catalog may have no required modules when optional modules exist", () => {
  const catalog = baseCatalog();
  catalog.profiles[0].requiredModules = [];
  assert.equal(resolve({ profileCatalog: catalog }).profiles["life-simulation"].available, true);
});

test("Catalog rejects a Profile with no required or optional modules", () => {
  const catalog = baseCatalog();
  catalog.profiles[0].requiredModules = [];
  catalog.profiles[0].optionalModules = [];
  assert.deepEqual(resolve({ profileCatalog: catalog }).fatal_errors, ["PROFILE_CATALOG_INVALID"]);
});

test("Manifest rejects a Profile with no modules", () => {
  const manifest = baseManifest();
  manifest.profiles[0].modules = [];
  assert.deepEqual(resolve({ registeredAdapter: { ...registeredAdapter(), manifest } }).fatal_errors, ["ADAPTER_MANIFEST_INVALID"]);
});

test("unsupported Catalog Profile version has a precise reason", () => {
  const card = baseCard();
  card.profiles[0].version = "2.0.0";
  assert.deepEqual(resolve({ cardDeclaration: card }).profiles["life-simulation"].reason_codes, ["PROFILE_VERSION_UNSUPPORTED", "PROFILE_NOT_SUPPORTED_BY_ADAPTER"]);
});

test("Profile absent from Catalog has a distinct reason", () => {
  const card = baseCard();
  card.profiles[0].id = "unlisted-profile";
  assert.deepEqual(resolve({ cardDeclaration: card }).profiles["unlisted-profile"].reason_codes, ["PROFILE_NOT_IN_CATALOG", "PROFILE_NOT_SUPPORTED_BY_ADAPTER"]);
});

test("Profile absent from Manifest is not supported by Adapter", () => {
  const manifest = baseManifest();
  manifest.profiles = [];
  // An empty Manifest profile list is a structural error; use another exact Profile instead.
  const card = baseCard();
  card.profiles[0].id = "not-in-adapter";
  assert.deepEqual(resolve({ cardDeclaration: card }).profiles["not-in-adapter"].reason_codes, ["PROFILE_NOT_IN_CATALOG", "PROFILE_NOT_SUPPORTED_BY_ADAPTER"]);
});

test("extra Adapter module is not granted without Catalog definition", () => {
  const adapter = registeredAdapter();
  adapter.manifest.profiles[0].modules.push("future-module");
  const profile = resolve({ registeredAdapter: adapter }).profiles["life-simulation"];
  assert.equal(profile.modules.includes("future-module"), false);
});

test("optional module missing from Card is not opened", () => {
  const card = baseCard();
  card.profiles[0].modules = ["world-state", "character-state"];
  assert.deepEqual(resolve({ cardDeclaration: card }).profiles["life-simulation"].optional_modules, []);
});

test("new-game filter rejects Cards with no compatible Profile", () => {
  const card = baseCard();
  card.profiles[0].version = "9.9.9";
  const result = resolve({ cardDeclaration: card });
  assert.equal(isGameModeAvailableForNewGame(result), false);
});

test("new-game filter allows a Card when any one Profile is compatible", () => {
  const card = baseCard();
  card.profiles.push(cardProfile("other-profile", "1.0.0"));
  const catalog = baseCatalog();
  catalog.profiles.push({
    id: "other-profile",
    version: "1.0.0",
    requiredModules: ["world-state"],
    optionalModules: [],
    initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
  });
  const manifest = baseManifest();
  manifest.profiles.push({
    id: "other-profile",
    version: "1.0.0",
    modules: ["world-state"],
    initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
  });
  assert.equal(isGameModeAvailableForNewGame(resolve({ cardDeclaration: card, profileCatalog: catalog, registeredAdapter: {
    ...registeredAdapter(), manifest,
  }})), true);
});

test("new-game filtering does not select a Profile automatically", () => {
  const card = baseCard();
  card.profiles.push(cardProfile("other-profile"));
  const catalog = baseCatalog();
  catalog.profiles.push({
    id: "other-profile",
    version: "1.0.0",
    requiredModules: ["world-state"],
    optionalModules: [],
    initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
  });
  const manifest = baseManifest();
  manifest.profiles.push({
    id: "other-profile",
    version: "1.0.0",
    modules: ["world-state"],
    initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
  });
  const result = resolve({ cardDeclaration: card, profileCatalog: catalog, registeredAdapter: {
    ...registeredAdapter(), manifest,
  }});
  assert.equal(getSelectableProfiles(result).length, 2);
  assert.equal(result.selectedProfile, undefined);
});

test("undeclared Profile selection returns PROFILE_NOT_DECLARED", () => {
  assert.deepEqual(getSelectedProfile(resolve(), "not-declared"), {
    available: false, reason_codes: ["PROFILE_NOT_DECLARED"],
  });
});

test("structurally invalid Card is rejected before semantic resolution", () => {
  const card = baseCard();
  card.profiles[0].modules = [];
  assert.deepEqual(resolve({ cardDeclaration: card }).fatal_errors, ["CARD_CAPABILITY_INVALID"]);
});

test("compatibility Snapshot records its calculation time", () => {
  const result = resolve({ computedAt: new Date("2026-12-09T00:00:00.000Z") });
  assert.equal(result.snapshot.computedAt, "2026-12-09T00:00:00.000Z");
});

test("Card revision change invalidates a compatibility Snapshot", () => {
  const result = resolve();
  assert.equal(compatibilitySnapshotReason(result, {
    cardId: "card-123",
    cardRevision: "rev-8",
    catalogVersion: "1.0.0",
    manifestVersion: "1.0.0",
    providerKey: "flyleaf-program:life-simulation",
  }), "CARD_REVISION_CHANGED");
});

test("target Card identity change invalidates a compatibility Snapshot", () => {
  const result = resolve();
  assert.equal(compatibilitySnapshotReason(result, {
    cardId: "card-other",
    cardRevision: "rev-7",
    catalogVersion: "1.0.0",
    manifestVersion: "1.0.0",
    providerKey: "flyleaf-program:life-simulation",
  }), "CARD_CONTEXT_CHANGED");
});

test("Catalog, Manifest and Provider changes invalidate a compatibility Snapshot", () => {
  const result = resolve();
  assert.equal(compatibilitySnapshotReason(result, {
    cardId: "card-123",
    cardRevision: "rev-7",
    catalogVersion: "1.0.1",
    manifestVersion: "1.0.0",
    providerKey: "flyleaf-program:life-simulation",
  }), "COMPATIBILITY_CONTEXT_CHANGED");
  assert.equal(compatibilitySnapshotReason(result, {
    cardId: "card-123",
    cardRevision: "rev-7",
    catalogVersion: "1.0.0",
    manifestVersion: "1.0.1",
    providerKey: "flyleaf-program:life-simulation",
  }), "COMPATIBILITY_CONTEXT_CHANGED");
  assert.equal(compatibilitySnapshotReason(result, {
    cardId: "card-123",
    cardRevision: "rev-7",
    catalogVersion: "1.0.0",
    manifestVersion: "1.0.0",
    providerKey: "different:provider",
  }), "COMPATIBILITY_CONTEXT_CHANGED");
});

test("creation-context resolver supplies only candidates and trusted host identity", async () => {
  const resolver = createProfileCompatibilityResolver({
    loadProfileCatalog: async () => baseCatalog(),
    resolveRegisteredAdapter: async () => registeredAdapter(),
    clock: () => new Date("2026-12-09T00:00:00.000Z"),
  });

  const result = await resolver({
    gameId: "game-123",
    targetCardContext: {
      gameId: "game-123",
      targetCard: { cardId: "card-123", path: "card-123" },
      targetCardRevision: "rev-7",
      capabilityDeclaration: baseCard(),
    },
  });

  assert.deepEqual(result.eligibleProfiles, [{ id: "life-simulation", version: "1.0.0" }]);
  assert.deepEqual(result.runtimeLink, {
    gameId: "game-123",
    providerKey: "flyleaf-program:life-simulation",
    gameModeVersion: 1,
  });
  assert.equal(result.compatibilitySnapshot.cardRevision, "rev-7");
});

test("creation-context resolver fails closed when no registered Adapter exists", async () => {
  const resolver = createProfileCompatibilityResolver({
    loadProfileCatalog: async () => baseCatalog(),
    resolveRegisteredAdapter: async () => null,
  });

  await assert.rejects(
    resolver({
      gameId: "game-123",
      targetCardContext: {
        gameId: "game-123",
        targetCard: { cardId: "card-123" },
        targetCardRevision: "rev-7",
        capabilityDeclaration: baseCard(),
      },
    }),
    error => error?.code === "ADAPTER_PROVIDER_UNAVAILABLE",
  );
});
