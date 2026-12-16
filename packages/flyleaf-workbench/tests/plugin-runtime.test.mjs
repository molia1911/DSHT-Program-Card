import test from "node:test";
import assert from "node:assert/strict";

import {
  V3_PLUGIN_INJECT,
  FLYLEAF_WORKBENCH_PACKAGE_NAME,
  createV3PluginDefinition,
  createV3PluginRuntime,
} from "../src/plugin-runtime.mjs";
import { OPENING_SESSION_HOST_METHODS } from "../src/contracts/opening-session-host-methods.mjs";
import { programStudioHandlerName } from "../src/contracts/program-studio-host-methods.mjs";
import { openingSetupSettingsHandlerName } from "../src/services/opening-setup-gate.mjs";

const GAME_ID = "game-runtime-001";
const PROVIDER_KEY = "owner:life-simulation";

function profileDefinition() {
  return {
    id: "life-simulation",
    version: "1.0.0",
    requiredModules: ["world-state"],
    optionalModules: [],
    initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
  };
}

function catalog(profiles = [profileDefinition()]) {
  return {
    schemaVersion: 1,
    catalogId: "flyleaf.profile-catalog",
    catalogVersion: "1.0.0",
    profiles,
  };
}

function manifest() {
  return {
    schemaVersion: 1,
    manifestId: "flyleaf.adapter-capabilities",
    manifestVersion: "1.0.0",
    runtime: "dsh-game-mode",
    providerKey: PROVIDER_KEY,
    adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
      modules: ["world-state"],
    }],
  };
}

function cardDeclaration() {
  return {
    schemaVersion: 1,
    kind: "program-driven-card",
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      modules: ["world-state"],
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
    }],
    runtime: {
      kind: "dsh-game-mode",
      providerKey: PROVIDER_KEY,
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
  };
}

function createTavernFixture() {
  const stored = new Map();
  const handles = new Map();
  let pluginData = null;
  let descriptor;
  const tavern = {
    capabilities: { gameMode: 1, scriptLibrary: 1 },
    async readGameData({ gameId }) {
      assert.strictEqual(this, tavern);
      const value = stored.get(gameId);
      return value === undefined ? null : structuredClone(value);
    },
    async saveGameData({ gameId, data }) {
      assert.strictEqual(this, tavern);
      stored.set(gameId, structuredClone(data));
    },
    handle(name, handler) {
      handles.set(name, handler);
      return () => handles.delete(name);
    },
    async readPluginData() {
      assert.strictEqual(this, tavern);
      return pluginData === null ? null : structuredClone(pluginData);
    },
    async updatePluginData(update) {
      assert.strictEqual(this, tavern);
      pluginData = structuredClone(await update(
        pluginData === null ? null : structuredClone(pluginData),
      ));
      return structuredClone(pluginData);
    },
    gameMode(value) {
      descriptor = value;
      return () => {
        if (descriptor === value) descriptor = undefined;
      };
    },
    async getGameCardId({ gameId }) {
      assert.strictEqual(this, tavern);
      assert.equal(gameId, GAME_ID);
      return "cards/program-card-001.json";
    },
    async cardRevision({ card }) {
      assert.strictEqual(this, tavern);
      assert.equal(card, "cards/program-card-001.json");
      return 7;
    },
    async readCardRaw({ card }) {
      assert.strictEqual(this, tavern);
      assert.equal(card, "cards/program-card-001.json");
      return {
        data: {
          name: "Runtime Fixture",
          extensions: { flyleaf_workbench: cardDeclaration() },
        },
      };
    },
    async listWorldbooks() {
      assert.strictEqual(this, tavern);
      return [{
        kind: "card",
        cardPath: "cards/program-card-001.json",
        cardName: "Runtime Fixture",
        name: "Runtime Worldbook",
        entryCount: 1,
        enabledCount: 1,
        updatedAt: 100,
      }];
    },
    async readWorldbook({ path }) {
      assert.strictEqual(this, tavern);
      assert.equal(path, "cards/program-card-001.json");
      return {
        source: {
          kind: "card",
          cardPath: "cards/program-card-001.json",
        },
        name: "Runtime Worldbook",
        revision: 9,
        entries: [{
          ref: "entry:0",
          sourceUid: 0,
          title: "Opening Context",
          enabled: true,
          constant: true,
          primaryKeys: [],
          secondaryKeys: [],
          content: "R".repeat(500),
        }],
      };
    },
  };
  return {
    tavern,
    stored,
    handles,
    setPluginData(value) {
      pluginData = value === null ? null : structuredClone(value);
    },
    get descriptor() { return descriptor; },
  };
}

function runtimeOptions(tavern, overrides = {}) {
  return {
    openingSetupEnabled: true,
    tavern,
    gameModeName: "life-simulation",
    gameModeTitle: "Life Simulation",
    gameModeVersion: 1,
    providerKey: PROVIDER_KEY,
    manifest: manifest(),
    profileCatalog: catalog(),
    profileRuntimeBuilders: [{
      profileRef: { id: "life-simulation", version: "1.0.0" },
      async buildRuntimeState() {
        throw new Error("Runtime Builder is not exercised by this host-flow test");
      },
      async readCommittedRuntimeEntityRegistry() {
        return {};
      },
    }],
    validateProfileConfiguration: async () => [],
    advancePlayableState: async ({ state }) => ({ state, events: [] }),
    projectPlayableState: () => ({}),
    idFactory: () => "opening-session-runtime-001",
    clock: () => 100,
    ...overrides,
  };
}

test("plugin definition is disabled by default while keeping the settings endpoint", async () => {
  const fixture = createTavernFixture();
  const definition = createV3PluginDefinition({
    tavern: fixture.tavern,
  });
  const effects = [];
  const ctx = {
    tavern: fixture.tavern,
    effect(callback, label) {
      effects.push({ dispose: callback(), label });
    },
  };

  const dispose = await definition.apply(ctx);
  assert.equal(typeof dispose, "function");
  assert.deepEqual([...fixture.handles.keys()], [
    openingSetupSettingsHandlerName(FLYLEAF_WORKBENCH_PACKAGE_NAME),
    programStudioHandlerName(FLYLEAF_WORKBENCH_PACKAGE_NAME),
  ]);
  assert.equal(fixture.descriptor, undefined);
  assert.equal(effects.length, 1);
  dispose();
  assert.equal(fixture.handles.size, 0);
});

test("plugin definition rejects a non-boolean opening feature switch", () => {
  assert.throws(
    () => createV3PluginDefinition({
      openingSetupEnabled: "true",
    }),
    /openingSetupEnabled must be a boolean/,
  );
});

test("plugin definition accepts an explicit runtime config switch", async () => {
  const fixture = createTavernFixture();
  fixture.setPluginData({
    openingSetupEnabled: true,
    openingSetupCardLinks: [{
      cardId: "cards/program-card-001.json",
      name: "Runtime Fixture",
      revision: 7,
    }],
  });
  const definition = createV3PluginDefinition({
    tavern: fixture.tavern,
    gameModeName: "life-simulation",
    gameModeTitle: "Life Simulation",
    gameModeVersion: 1,
    providerKey: PROVIDER_KEY,
    manifest: manifest(),
    profileCatalog: catalog(),
    profileRuntimeBuilders: [{
      profileRef: { id: "life-simulation", version: "1.0.0" },
      async buildRuntimeState() {
        throw new Error("not used");
      },
      async readCommittedRuntimeEntityRegistry() {
        return {};
      },
    }],
    validateProfileConfiguration: async () => [],
    advancePlayableState: async ({ state }) => ({ state, events: [] }),
    projectPlayableState: () => ({}),
  });

  const dispose = await definition.apply(
    { tavern: fixture.tavern },
    { openingSetupEnabled: true },
  );
  assert.equal(typeof dispose, "function");
  assert.equal(fixture.handles.size, 8);
  assert.equal(typeof fixture.descriptor.advance, "function");
  dispose();
  assert.equal(fixture.handles.size, 0);
});

test("runtime composition builds the real store, resolvers and Provider callbacks", async () => {
  const fixture = createTavernFixture();
  const runtime = createV3PluginRuntime(runtimeOptions(fixture.tavern));
  const dispose = runtime.apply();

  assert.strictEqual(runtime.apply(), dispose);
  assert.deepEqual([...fixture.handles.keys()], [
    OPENING_SESSION_HOST_METHODS.read,
    OPENING_SESSION_HOST_METHODS.selectProfile,
    OPENING_SESSION_HOST_METHODS.saveDraft,
    OPENING_SESSION_HOST_METHODS.listMaterials,
    OPENING_SESSION_HOST_METHODS.readMaterial,
    OPENING_SESSION_HOST_METHODS.prepareInitialization,
  ]);
  assert.equal(fixture.descriptor.name, "life-simulation");

  const materials = await fixture.handles.get(
    OPENING_SESSION_HOST_METHODS.listMaterials,
  )({ gameId: GAME_ID });
  assert.equal(materials.targetCard.cardId, "cards/program-card-001.json");
  assert.equal(materials.worldbooks.length, 1);
  assert.equal(materials.worldbooks[0].name, "Runtime Worldbook");
  const material = await fixture.handles.get(
    OPENING_SESSION_HOST_METHODS.readMaterial,
  )({
    gameId: GAME_ID,
    sourceId: materials.worldbooks[0].sourceId,
  });
  assert.equal(material.entries.length, 1);
  assert.equal(material.entries[0].title, "Opening Context");
  assert.equal("content" in material.entries[0], false);
  assert.equal(material.entries[0].contentOmitted, true);

  const created = await fixture.descriptor.create({
    gameId: GAME_ID,
    input: { requestedMode: "life-simulation" },
    signal: new AbortController().signal,
  });
  assert.deepEqual(created.state, {
    openingSessionId: "opening-session-runtime-001",
    lifecycle: { phase: "opening_pending" },
    initializationReceipt: null,
  });

  const registered = await fixture.descriptor.advance({
    gameId: GAME_ID,
    state: created.state,
    input: { kind: "register-opening-session", schemaVersion: 1 },
    signal: new AbortController().signal,
  });
  assert.deepEqual(registered.state, created.state);
  assert.equal(
    fixture.stored.get(GAME_ID).openingSession.status,
    "editing",
  );

  dispose();
  dispose();
  assert.deepEqual([...fixture.handles.keys()], []);
  assert.equal(fixture.descriptor, undefined);

  const secondDispose = runtime.apply();
  assert.notStrictEqual(secondDispose, dispose);
  secondDispose();
});

test("runtime composition rejects a new game when its card is not linked", async () => {
  const fixture = createTavernFixture();
  const runtime = createV3PluginRuntime(runtimeOptions(fixture.tavern, {
    isOpeningSetupCardLinked: () => false,
  }));
  const dispose = runtime.apply();

  await assert.rejects(
    fixture.descriptor.create({
      gameId: GAME_ID,
      input: { requestedMode: "life-simulation" },
      signal: new AbortController().signal,
    }),
    error => error?.code === "OPENING_SETUP_CARD_NOT_LINKED",
  );
  assert.equal(fixture.stored.has(GAME_ID), false);
  dispose();
});

test("DSH plugin definition scopes cleanup through ctx.effect", async () => {
  const fixture = createTavernFixture();
  fixture.setPluginData({
    openingSetupEnabled: true,
    openingSetupCardLinks: [{
      cardId: "cards/program-card-001.json",
      name: "Runtime Fixture",
      revision: 7,
    }],
  });
  const effects = [];
  const definition = createV3PluginDefinition(runtimeOptions(fixture.tavern));
  const ctx = {
    tavern: fixture.tavern,
    effect(callback, label) {
      effects.push({ label, dispose: callback() });
      return () => {};
    },
  };

  assert.equal(definition.name, FLYLEAF_WORKBENCH_PACKAGE_NAME);
  assert.deepEqual(definition.inject, V3_PLUGIN_INJECT);
  const dispose = await definition.apply(ctx);
  assert.equal(typeof dispose, "function");
  assert.equal(effects.length, 1);
  assert.equal(effects[0].label, FLYLEAF_WORKBENCH_PACKAGE_NAME + ": opening setup gate");
  assert.equal(fixture.handles.size, 8);
  assert.equal(typeof fixture.descriptor.advance, "function");

  effects[0].dispose();
  dispose();
  assert.equal(fixture.handles.size, 0);
  assert.equal(fixture.descriptor, undefined);
});

test("plugin definition rolls back registrations when ctx.effect refuses cleanup", async () => {
  const fixture = createTavernFixture();
  const definition = createV3PluginDefinition(runtimeOptions(fixture.tavern));
  const ctx = {
    tavern: fixture.tavern,
    effect() {
      throw new Error("effect registration failed");
    },
  };

  await assert.rejects(
    definition.apply(ctx),
    /effect registration failed/,
  );
  assert.equal(fixture.handles.size, 0);
  assert.equal(fixture.descriptor, undefined);
});

test("runtime composition requires complete exact Profile Runtime Builders", () => {
  const fixture = createTavernFixture();

  assert.throws(
    () => createV3PluginRuntime(runtimeOptions(fixture.tavern, {
      profileRuntimeBuilders: [],
    })),
    error => error?.code === "PROFILE_RUNTIME_BUILDERS_REQUIRED",
  );

  assert.throws(
    () => createV3PluginRuntime(runtimeOptions(fixture.tavern, {
      profileRuntimeBuilders: [{
        profileRef: { id: "other-profile", version: "1.0.0" },
        buildRuntimeState: async () => ({}),
        readCommittedRuntimeEntityRegistry: async () => ({}),
      }],
    })),
    error => error?.code === "PROFILE_RUNTIME_BUILDER_NOT_IN_CATALOG",
  );
  assert.throws(
    () => createV3PluginRuntime(runtimeOptions(fixture.tavern, {
      profileRuntimeBuilders: [{
        profileRef: { id: "life-simulation", version: "1.0.0" },
        buildRuntimeState: async () => ({}),
      }],
    })),
    error => error?.code === "PROFILE_RUNTIME_BUILDER_INVALID"
      && /readCommittedRuntimeEntityRegistry/.test(error.message),
  );

  const builder = {
    profileRef: { id: "life-simulation", version: "1.0.0" },
    buildRuntimeState: async () => ({}),
    readCommittedRuntimeEntityRegistry: async () => ({}),
  };
  assert.throws(
    () => createV3PluginRuntime(runtimeOptions(fixture.tavern, {
      profileRuntimeBuilders: [builder, builder],
    })),
    error => error?.code === "PROFILE_RUNTIME_BUILDER_DUPLICATE",
  );

  const secondProfile = {
    ...profileDefinition(),
    id: "second-profile",
  };
  assert.throws(
    () => createV3PluginRuntime(runtimeOptions(fixture.tavern, {
      profileCatalog: catalog([profileDefinition(), secondProfile]),
    })),
    error => error?.code === "PROFILE_RUNTIME_BUILDER_INCOMPLETE"
      && error.profiles.length === 1
      && error.profiles[0].id === "second-profile",
  );
});

test("runtime composition fails before host mutation without trusted projections", () => {
  const fixture = createTavernFixture();

  assert.throws(
    () => createV3PluginRuntime(runtimeOptions(fixture.tavern, {
      validateProfileConfiguration: undefined,
    })),
    error => error?.code === "PLUGIN_RUNTIME_DEPENDENCY_MISSING"
      && /validateProfileConfiguration/.test(error.message),
  );
  assert.throws(
    () => createV3PluginRuntime(runtimeOptions(fixture.tavern, {
      projectPlayableState: undefined,
    })),
    error => error?.code === "PLUGIN_RUNTIME_DEPENDENCY_MISSING"
      && /projectPlayableState/.test(error.message),
  );
  assert.throws(
    () => createV3PluginRuntime(runtimeOptions(fixture.tavern, {
      advancePlayableState: undefined,
    })),
    error => error?.code === "PLUGIN_RUNTIME_DEPENDENCY_MISSING"
      && /advancePlayableState/.test(error.message),
  );
  assert.equal(fixture.handles.size, 0);
  assert.equal(fixture.descriptor, undefined);
});
