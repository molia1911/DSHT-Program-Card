import test from "node:test";
import assert from "node:assert/strict";

import { createAdapterCapabilityRegistry } from "../src/services/adapter-capability-registry.mjs";
import {
  createTrustedHostTargetCardCreationResolver,
  createTrustedHostTargetCardResolvers,
} from "../src/services/trusted-target-card-creation-resolver.mjs";

function cardDeclaration() {
  return {
    schemaVersion: 1,
    kind: "program-driven-card",
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      modules: ["world-state", "character-state", "relationship"],
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
    }],
    runtime: {
      kind: "dsh-game-mode",
      providerKey: "flyleaf-program:life-simulation",
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
  };
}

function catalog() {
  return {
    schemaVersion: 1,
    catalogId: "flyleaf.profile-catalog",
    catalogVersion: "1.0.0",
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      requiredModules: ["world-state", "character-state"],
      optionalModules: ["relationship"],
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
    }],
  };
}

function manifest() {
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

function createTavern({
  cardId = "cards/current-import",
  revisions = [12, 12],
  declaration = cardDeclaration(),
} = {}) {
  let revisionCalls = 0;
  const calls = [];
  const rawCard = {
    data: {
      name: "Current Bound Character",
      extensions: { flyleaf_workbench: structuredClone(declaration) },
    },
  };
  const tavern = {
    capabilities: { scriptLibrary: 1 },
    async getGameCardId({ gameId }) {
      assert.strictEqual(this, tavern);
      calls.push(["getGameCardId", gameId]);
      return cardId;
    },
    async cardRevision({ card }) {
      assert.strictEqual(this, tavern);
      calls.push(["cardRevision", card]);
      const value = revisions[Math.min(revisionCalls, revisions.length - 1)];
      revisionCalls += 1;
      return value;
    },
    async readCardRaw({ card }) {
      assert.strictEqual(this, tavern);
      calls.push(["readCardRaw", card]);
      return structuredClone(rawCard);
    },
  };
  return { tavern, calls };
}

function createRegistry() {
  const registry = createAdapterCapabilityRegistry();
  registry.registerAfterHostSuccess({
    providerKey: "flyleaf-program:life-simulation",
    providerName: "life-simulation",
    gameModeVersion: 1,
    manifest: manifest(),
    hostRegistrationCleanup() {},
  });
  return registry;
}

test("composition resolves the DSH-bound Card against the trusted Catalog and registered Manifest", async () => {
  const { tavern, calls } = createTavern();
  const registry = createRegistry();
  const catalogCalls = [];
  const resolve = createTrustedHostTargetCardCreationResolver({
    tavern,
    adapterRegistry: registry,
    loadProfileCatalog: async context => {
      catalogCalls.push(context.gameId);
      return catalog();
    },
    clock: () => new Date("2026-12-09T12:00:00.000Z"),
  });

  const result = await resolve({
    gameId: "game-001",
    input: { cardId: "caller-forged-card" },
  });

  assert.deepEqual(result.eligibleProfiles, [{ id: "life-simulation", version: "1.0.0" }]);
  assert.deepEqual(result.targetCard, {
    cardId: "cards/current-import",
    path: "cards/current-import",
    name: "Current Bound Character",
  });
  assert.equal(result.targetCardRevision, 12);
  assert.deepEqual(result.runtimeLink, {
    gameId: "game-001",
    providerKey: "flyleaf-program:life-simulation",
    gameModeVersion: 1,
  });
  assert.deepEqual(catalogCalls, ["game-001"]);
  assert.deepEqual(calls.map(call => call[0]), [
    "getGameCardId", "cardRevision", "readCardRaw", "cardRevision",
  ]);
});

test("composition fails closed when the Manifest has not been registered with DSH", async () => {
  const { tavern } = createTavern();
  const registry = createAdapterCapabilityRegistry();
  const resolve = createTrustedHostTargetCardCreationResolver({
    tavern,
    adapterRegistry: registry,
    loadProfileCatalog: async () => catalog(),
  });

  await assert.rejects(
    resolve({ gameId: "game-001" }),
    error => error?.code === "ADAPTER_PROVIDER_UNAVAILABLE",
  );
});

test("composition uses only the Provider key declared by the DSH-bound target card", async () => {
  const card = cardDeclaration();
  card.runtime.providerKey = "other-owner:life-simulation";
  const { tavern } = createTavern({ declaration: card });
  const resolve = createTrustedHostTargetCardCreationResolver({
    tavern,
    adapterRegistry: createRegistry(),
    loadProfileCatalog: async () => catalog(),
  });

  await assert.rejects(
    resolve({ gameId: "game-001" }),
    error => error?.code === "ADAPTER_PROVIDER_UNAVAILABLE",
  );
});

test("composition rejects a target card changed during the compatibility read", async () => {
  const { tavern } = createTavern({ revisions: [12, 13] });
  const resolve = createTrustedHostTargetCardCreationResolver({
    tavern,
    adapterRegistry: createRegistry(),
    loadProfileCatalog: async () => catalog(),
  });

  await assert.rejects(
    resolve({ gameId: "game-001" }),
    error => error?.code === "TARGET_CARD_CHANGED_DURING_READ",
  );
});

test("composition does not accept Catalog content from caller input", async () => {
  const { tavern } = createTavern();
  const registry = createRegistry();
  let calls = 0;
  const resolve = createTrustedHostTargetCardCreationResolver({
    tavern,
    adapterRegistry: registry,
    loadProfileCatalog: async () => {
      calls += 1;
      return catalog();
    },
  });

  await resolve({
    gameId: "game-001",
    input: { profileCatalog: { schemaVersion: 999 }, catalog: "caller-data" },
  });

  assert.equal(calls, 1);
});

test("composition constructor requires a real registry and a trusted Catalog loader", () => {
  const { tavern } = createTavern();
  assert.throws(
    () => createTrustedHostTargetCardCreationResolver({
      tavern,
      loadProfileCatalog: async () => catalog(),
    }),
    /Adapter Manifest registry/,
  );
  assert.throws(
    () => createTrustedHostTargetCardCreationResolver({
      tavern,
      adapterRegistry: createRegistry(),
    }),
    /Profile Catalog loader/,
  );
});

test("composition respects cancellation before loading the Catalog", async () => {
  const { tavern, calls } = createTavern();
  const registry = createRegistry();
  let catalogCalls = 0;
  const resolve = createTrustedHostTargetCardCreationResolver({
    tavern,
    adapterRegistry: registry,
    loadProfileCatalog: async () => {
      catalogCalls += 1;
      return catalog();
    },
  });
  const controller = new AbortController();
  const reason = new Error("cancelled");
  controller.abort(reason);

  await assert.rejects(
    resolve({ gameId: "game-001", signal: controller.signal }),
    /cancelled/,
  );
  assert.equal(catalogCalls, 0);
  assert.deepEqual(calls, []);
});

async function createOpeningSessionForResolvers(resolvers, gameId = "game-001") {
  const created = await resolvers.resolveCreationContext({ gameId });
  return {
    targetCard: created.targetCard,
    targetCardRevision: created.targetCardRevision,
    compatibilitySnapshot: created.compatibilitySnapshot,
    runtimeLink: created.runtimeLink,
    profileRef: created.eligibleProfiles[0],
  };
}

test("paired resolvers reuse the trusted Card/Catalog/Manifest rules for initialization revalidation", async () => {
  const { tavern } = createTavern();
  const resolve = createTrustedHostTargetCardResolvers({
    tavern,
    adapterRegistry: createRegistry(),
    loadProfileCatalog: async () => catalog(),
    clock: () => new Date("2026-12-09T12:00:00.000Z"),
  });
  const openingSession = await createOpeningSessionForResolvers(resolve);

  const trusted = await resolve.resolveTargetContext({
    gameId: "game-001",
    openingSession,
  });

  assert.deepEqual(trusted, {
    cardId: "cards/current-import",
    cardRevision: 12,
    runtime: {
      kind: "dsh-game-mode",
      providerKey: "flyleaf-program:life-simulation",
      gameModeVersion: 1,
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
    compatibilitySnapshot: openingSession.compatibilitySnapshot,
    eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
    profileCompatibility: {
      profile_id: "life-simulation",
      version: "1.0.0",
      available: true,
      reason_codes: [],
      modules: ["character-state", "relationship", "world-state"],
      optional_modules: ["relationship"],
      diagnostics: [],
    },
    capabilitySchemaVersion: 1,
    profileRef: { id: "life-simulation", version: "1.0.0" },
    targetFingerprint: null,
  });
});

test("initialization revalidation rejects a changed target-card work revision", async () => {
  const { tavern } = createTavern({ revisions: [12, 12, 13, 13] });
  const resolve = createTrustedHostTargetCardResolvers({
    tavern,
    adapterRegistry: createRegistry(),
    loadProfileCatalog: async () => catalog(),
  });
  const openingSession = await createOpeningSessionForResolvers(resolve);

  await assert.rejects(
    resolve.resolveTargetContext({ gameId: "game-001", openingSession }),
    error => error?.code === "CARD_REVISION_CHANGED",
  );
});

test("initialization revalidation rejects a target Card identity that differs from the Session", async () => {
  const { tavern } = createTavern();
  const resolve = createTrustedHostTargetCardResolvers({
    tavern,
    adapterRegistry: createRegistry(),
    loadProfileCatalog: async () => catalog(),
  });
  const openingSession = await createOpeningSessionForResolvers(resolve);
  openingSession.targetCard.cardId = "cards/another-card";

  await assert.rejects(
    resolve.resolveTargetContext({ gameId: "game-001", openingSession }),
    error => error?.code === "CARD_CONTEXT_CHANGED",
  );
});

test("initialization revalidation rejects Catalog version changes after Session creation", async () => {
  const { tavern } = createTavern();
  let loadCount = 0;
  const resolve = createTrustedHostTargetCardResolvers({
    tavern,
    adapterRegistry: createRegistry(),
    loadProfileCatalog: async () => {
      loadCount += 1;
      const value = catalog();
      if (loadCount > 1) value.catalogVersion = "1.0.1";
      return value;
    },
  });
  const openingSession = await createOpeningSessionForResolvers(resolve);

  await assert.rejects(
    resolve.resolveTargetContext({ gameId: "game-001", openingSession }),
    error => error?.code === "COMPATIBILITY_CONTEXT_CHANGED",
  );
});

test("initialization revalidation rejects a changed registered GameMode version", async () => {
  const { tavern } = createTavern();
  const registry = createAdapterCapabilityRegistry();
  const firstDispose = registry.registerAfterHostSuccess({
    providerKey: "flyleaf-program:life-simulation",
    providerName: "life-simulation",
    gameModeVersion: 1,
    manifest: manifest(),
    hostRegistrationCleanup() {},
  });
  const resolve = createTrustedHostTargetCardResolvers({
    tavern,
    adapterRegistry: registry,
    loadProfileCatalog: async () => catalog(),
  });
  const openingSession = await createOpeningSessionForResolvers(resolve);
  firstDispose();
  registry.registerAfterHostSuccess({
    providerKey: "flyleaf-program:life-simulation",
    providerName: "life-simulation",
    gameModeVersion: 2,
    manifest: manifest(),
    hostRegistrationCleanup() {},
  });

  await assert.rejects(
    resolve.resolveTargetContext({ gameId: "game-001", openingSession }),
    error => error?.code === "COMPATIBILITY_CONTEXT_CHANGED",
  );
});

test("initialization revalidation fails closed when the Session has no compatibility snapshot", async () => {
  const { tavern } = createTavern();
  const resolve = createTrustedHostTargetCardResolvers({
    tavern,
    adapterRegistry: createRegistry(),
    loadProfileCatalog: async () => catalog(),
  });
  const openingSession = await createOpeningSessionForResolvers(resolve);
  openingSession.compatibilitySnapshot = null;

  await assert.rejects(
    resolve.resolveTargetContext({ gameId: "game-001", openingSession }),
    error => error?.code === "TARGET_CARD_SESSION_CONTEXT_INVALID",
  );
});
