import test from "node:test";
import assert from "node:assert/strict";

import {
  RUNTIME_PROFILE_PACK_SCHEMA_VERSION,
  createRuntimeProfilePackOptions,
} from "../src/runtime-profile-pack.mjs";
import { createFlyleafWorkbenchPluginDefinition } from "../src/production-plugin.mjs";
import { FLYLEAF_WORKBENCH_PACKAGE_NAME } from "../src/plugin-runtime.mjs";
import { openingSetupSettingsHandlerName } from "../src/services/opening-setup-gate.mjs";

const PROFILE_REF = { id: "life-simulation", version: "1.0.0" };
const PROVIDER_KEY = FLYLEAF_WORKBENCH_PACKAGE_NAME + ":life-simulation";

function catalog() {
  return {
    schemaVersion: 1,
    catalogId: "flyleaf.profile-catalog",
    catalogVersion: "1.0.0",
    profiles: [{
      ...PROFILE_REF,
      requiredModules: ["world-state", "character-state"],
      optionalModules: ["relationship"],
      initialization: {
        contractId: "flyleaf.opening-config",
        contractVersion: 1,
      },
    }],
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
      ...PROFILE_REF,
      modules: ["world-state", "character-state", "relationship"],
      initialization: {
        contractId: "flyleaf.opening-config",
        contractVersion: 1,
      },
    }],
  };
}

function profileRegistration(overrides = {}) {
  return {
    profileRef: { ...PROFILE_REF },
    async validateConfiguration({ configuration }) {
      return configuration.profile.id === PROFILE_REF.id
        ? []
        : ["PROFILE_MISMATCH"];
    },
    async buildRuntimeState() {
      throw new Error("not used");
    },
    async readCommittedRuntimeEntityRegistry() {
      return {};
    },
    async advancePlayableState({ state }) {
      return { state, events: [] };
    },
    projectPlayableState({ state }) {
      return {
        phase: state.lifecycle.phase,
        profile: state.initializationReceipt.profile.id,
      };
    },
    ...overrides,
  };
}

function pack(overrides = {}) {
  return {
    schemaVersion: RUNTIME_PROFILE_PACK_SCHEMA_VERSION,
    gameMode: {
      name: "life-simulation",
      title: "Life Simulation",
      version: 1,
    },
    manifest: manifest(),
    profileCatalog: catalog(),
    profiles: [profileRegistration()],
    ...overrides,
  };
}

function createGateHost(onGameMode = () => {}) {
  let pluginData = null;
  const handlers = new Map();
  return {
    handlers,
    setPluginData(value) {
      pluginData = value === null ? null : structuredClone(value);
    },
    tavern: {
      async readPluginData() {
        return pluginData === null ? null : structuredClone(pluginData);
      },
      async updatePluginData(update) {
        pluginData = structuredClone(await update(
          pluginData === null ? null : structuredClone(pluginData),
        ));
        return structuredClone(pluginData);
      },
      handle(name, handler) {
        handlers.set(name, handler);
        return () => handlers.delete(name);
      },
      gameMode(value) {
        onGameMode(value);
        return () => {};
      },
    },
  };
}

test("a complete Runtime Pack produces exact production runtime options", async () => {
  const options = createRuntimeProfilePackOptions({
    packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
    pack: pack(),
  });

  assert.equal(options.gameModeName, "life-simulation");
  assert.equal(options.providerKey, PROVIDER_KEY);
  assert.deepEqual(options.profileRuntimeBuilders[0].profileRef, PROFILE_REF);
  assert.deepEqual(
    await options.validateProfileConfiguration({
      profileDefinition: catalog().profiles[0],
      configuration: { profile: { ...PROFILE_REF } },
    }),
    [],
  );
  assert.deepEqual(options.projectPlayableState({
    state: {
      lifecycle: { phase: "playable" },
      initializationReceipt: { profile: { ...PROFILE_REF } },
    },
  }), {
    phase: "playable",
    profile: "life-simulation",
  });
  assert.deepEqual(
    await options.advancePlayableState({
      state: {
        lifecycle: { phase: "playable" },
        initializationReceipt: { profile: { ...PROFILE_REF } },
      },
      input: { kind: "playable-action" },
    }),
    {
      state: {
        lifecycle: { phase: "playable" },
        initializationReceipt: { profile: { ...PROFILE_REF } },
      },
      events: [],
    },
  );
});

test("production plugin is disabled by default before validating or registering its Pack", async () => {
  let hostTouched = false;
  const host = createGateHost(() => { hostTouched = true; });
  const definition = createFlyleafWorkbenchPluginDefinition({
    profilePack: null,
  });

  const dispose = await definition.apply({
    tavern: host.tavern,
    logger: { warn() {} },
  });
  assert.equal(typeof dispose, "function");
  assert.deepEqual([...host.handlers.keys()], [
    openingSetupSettingsHandlerName(FLYLEAF_WORKBENCH_PACKAGE_NAME),
  ]);
  assert.equal(hostTouched, false);
  dispose();
});

test("Runtime Pack dispatch rejects an unregistered Profile", async () => {
  const options = createRuntimeProfilePackOptions({
    packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
    pack: pack(),
  });

  await assert.rejects(
    options.validateProfileConfiguration({
      profileDefinition: { id: "other-profile", version: "1.0.0" },
      configuration: { profile: { id: "other-profile", version: "1.0.0" } },
    }),
    error => error?.code === "RUNTIME_PACK_PROFILE_NOT_REGISTERED",
  );
  assert.throws(
    () => options.projectPlayableState({
      state: {
        lifecycle: { phase: "playable" },
        initializationReceipt: {
          profile: { id: "other-profile", version: "1.0.0" },
        },
      },
    }),
    error => error?.code === "RUNTIME_PACK_PLAYABLE_PROFILE_INVALID",
  );
});

test("Runtime Pack playable dispatch cannot rewrite host identity or Receipt", async () => {
  const options = createRuntimeProfilePackOptions({
    packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
    pack: pack({
      profiles: [profileRegistration({
        async advancePlayableState({ state }) {
          const changed = structuredClone(state);
          changed.openingSessionId = "os-other";
          return { state: changed, events: [] };
        },
      })],
    }),
  });
  await assert.rejects(
    options.advancePlayableState({
      state: {
        openingSessionId: "os-001",
        lifecycle: { phase: "playable" },
        initializationReceipt: { profile: { ...PROFILE_REF } },
      },
      input: { kind: "playable-action" },
    }),
    error => error?.code === "RUNTIME_PACK_PLAYABLE_ADVANCE_BINDING_INVALID",
  );
});

test("Runtime Pack forwards the host Agent through the Narrative Director", async () => {
  let receivedAgent;
  let receivedGameId;
  let receivedNarrativeDirector;
  const options = createRuntimeProfilePackOptions({
    packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
    pack: pack({
      profiles: [profileRegistration({
        async advancePlayableState({
          gameId,
          state,
          agent,
          narrativeDirector,
        }) {
          receivedGameId = gameId;
          receivedAgent = agent;
          receivedNarrativeDirector = narrativeDirector;
          return { state, events: [] };
        },
      })],
    }),
  });
  const agent = async () => ({ text: "model response" });
  await options.advancePlayableState({
    gameId: "game-agent-001",
    state: {
      openingSessionId: "os-001",
      lifecycle: { phase: "playable" },
      initializationReceipt: { profile: { ...PROFILE_REF } },
    },
    input: { kind: "playable-action" },
    agent,
  });
  assert.equal(receivedGameId, "game-agent-001");
  assert.equal(receivedAgent, agent);
  assert.equal(typeof receivedNarrativeDirector?.narrate, "function");
  assert.equal(typeof receivedNarrativeDirector?.suggestChoices, "function");
  assert.equal(
    await receivedNarrativeDirector.narrate({
      id: "test-director",
      system: "system",
      prompt: "prompt",
    }),
    "model response",
  );
});

test("Runtime Pack refuses missing, mismatched, or incomplete production data", () => {
  assert.throws(
    () => createRuntimeProfilePackOptions({
      packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
      pack: null,
    }),
    error => error?.code === "RUNTIME_PROFILE_PACK_REQUIRED",
  );

  const wrongProvider = pack();
  wrongProvider.manifest = {
    ...wrongProvider.manifest,
    providerKey: "other-owner:life-simulation",
  };
  assert.throws(
    () => createRuntimeProfilePackOptions({
      packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
      pack: wrongProvider,
    }),
    error => error?.code === "RUNTIME_PACK_PROVIDER_MISMATCH",
  );

  assert.throws(
    () => createRuntimeProfilePackOptions({
      packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
      pack: pack({ profiles: [] }),
    }),
    error => error?.code === "RUNTIME_PACK_PROFILES_REQUIRED",
  );

  const missingFunction = profileRegistration();
  delete missingFunction.projectPlayableState;
  assert.throws(
    () => createRuntimeProfilePackOptions({
      packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
      pack: pack({ profiles: [missingFunction] }),
    }),
    error => error?.code === "RUNTIME_PACK_PROFILE_INVALID",
  );

  const missingAdvance = profileRegistration();
  delete missingAdvance.advancePlayableState;
  assert.throws(
    () => createRuntimeProfilePackOptions({
      packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
      pack: pack({ profiles: [missingAdvance] }),
    }),
    error => error?.code === "RUNTIME_PACK_PROFILE_INVALID",
  );
});

test("Runtime Pack rejects duplicate registrations and Catalog/Manifest drift", () => {
  assert.throws(
    () => createRuntimeProfilePackOptions({
      packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
      pack: pack({
        profiles: [profileRegistration(), profileRegistration()],
      }),
    }),
    error => error?.code === "RUNTIME_PACK_PROFILE_DUPLICATE",
  );

  const driftedManifest = manifest();
  driftedManifest.profiles[0] = {
    ...driftedManifest.profiles[0],
    id: "other-profile",
  };
  assert.throws(
    () => createRuntimeProfilePackOptions({
      packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
      pack: pack({ manifest: driftedManifest }),
    }),
    error => error?.code === "RUNTIME_PACK_MANIFEST_PROFILE_MISMATCH",
  );

  const missingRequiredModule = manifest();
  missingRequiredModule.profiles[0].modules = ["world-state", "relationship"];
  assert.throws(
    () => createRuntimeProfilePackOptions({
      packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
      pack: pack({ manifest: missingRequiredModule }),
    }),
    error => error?.code === "RUNTIME_PACK_REQUIRED_MODULE_MISSING"
      && error.modules.includes("character-state"),
  );

  const wrongContract = manifest();
  wrongContract.profiles[0].initialization = {
    contractId: "other.contract",
    contractVersion: 1,
  };
  assert.throws(
    () => createRuntimeProfilePackOptions({
      packageName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
      pack: pack({ manifest: wrongContract }),
    }),
    error => error?.code === "RUNTIME_PACK_INITIALIZATION_MISMATCH",
  );
});

test("enabled production definition keeps settings available when the Pack fails", async () => {
  const host = createGateHost();
  host.setPluginData({
    openingSetupEnabled: true,
    openingSetupCardLinks: [{
      cardId: "card-ordinary-001",
      name: "Ordinary Life Card",
      revision: 1,
    }],
  });
  const definition = createFlyleafWorkbenchPluginDefinition({
    profilePack: null,
    runtimeOptions: {
      openingSetupEnabled: true,
    },
  });
  assert.equal(definition.name, FLYLEAF_WORKBENCH_PACKAGE_NAME);
  const dispose = await definition.apply({
    tavern: host.tavern,
    logger: { warn() {} },
  });
  const state = await host.handlers.get(
    openingSetupSettingsHandlerName(FLYLEAF_WORKBENCH_PACKAGE_NAME),
  )({ op: "get" });
  assert.equal(state.openingSetupEnabled, true);
  assert.equal(state.active, false);
  assert.equal(state.error.code, "RUNTIME_PROFILE_PACK_REQUIRED");
  dispose();
});

test("context-bound Profile Pack factories receive DSH context only when enabled", async () => {
  const host = createGateHost();
  host.setPluginData({
    openingSetupEnabled: true,
    openingSetupCardLinks: [{
      cardId: "card-ordinary-001",
      name: "Ordinary Life Card",
      revision: 1,
    }],
  });
  let factoryCalls = 0;
  const definition = createFlyleafWorkbenchPluginDefinition({
    createProfilePack({ ctx, packageName, runtimeOptions }) {
      factoryCalls += 1;
      assert.equal(ctx.tavern, host.tavern);
      assert.equal(packageName, FLYLEAF_WORKBENCH_PACKAGE_NAME);
      assert.equal(runtimeOptions.openingSetupEnabled, true);
      return null;
    },
    runtimeOptions: {
      openingSetupEnabled: true,
    },
  });

  const dispose = await definition.apply({
    tavern: host.tavern,
    logger: { warn() {} },
  });
  assert.equal(factoryCalls, 1);
  const state = await host.handlers.get(
    openingSetupSettingsHandlerName(FLYLEAF_WORKBENCH_PACKAGE_NAME),
  )({ op: "get" });
  assert.equal(state.error.code, "RUNTIME_PROFILE_PACK_REQUIRED");
  dispose();
});

test("production definition rejects ambiguous Profile Pack inputs", () => {
  assert.throws(
    () => createFlyleafWorkbenchPluginDefinition({
      profilePack: pack(),
      createProfilePack() {
        return pack();
      },
    }),
    /either profilePack or createProfilePack/,
  );
  assert.throws(
    () => createFlyleafWorkbenchPluginDefinition({
      createProfilePack: true,
    }),
    /createProfilePack must be a function/,
  );
});

test("production definition rejects a non-boolean opening feature switch", () => {
  assert.throws(
    () => createFlyleafWorkbenchPluginDefinition({
      profilePack: pack(),
      runtimeOptions: {
        openingSetupEnabled: "true",
      },
    }),
    /openingSetupEnabled must be a boolean/,
  );
});

test("production definition reads the explicit profile config switch", async () => {
  const host = createGateHost();
  host.setPluginData({
    openingSetupEnabled: true,
    openingSetupCardLinks: [{
      cardId: "card-ordinary-001",
      name: "Ordinary Life Card",
      revision: 1,
    }],
  });
  const definition = createFlyleafWorkbenchPluginDefinition({
    profilePack: null,
  });

  const dispose = await definition.apply(
    { tavern: host.tavern, logger: { warn() {} } },
    { openingSetupEnabled: true },
  );
  const state = await host.handlers.get(
    openingSetupSettingsHandlerName(FLYLEAF_WORKBENCH_PACKAGE_NAME),
  )({ op: "get" });
  assert.equal(state.error.code, "RUNTIME_PROFILE_PACK_REQUIRED");
  dispose();
});

test("package root keeps the legacy runtime available without an approved production Profile Pack", async () => {
  const module = await import("../index.mjs");
  assert.equal(module.profilePackStatus, "unconfigured");
  assert.equal(module.defaultRuntime, "declarative-opening");
  assert.equal(module.default.name, FLYLEAF_WORKBENCH_PACKAGE_NAME);
  assert.equal(module.default.inject[0], "tavern");
});
