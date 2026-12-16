import test from "node:test";
import assert from "node:assert/strict";

import { createV3ServerPlugin } from "../src/server-plugin.mjs";
import { createAdapterCapabilityRegistry } from "../src/services/adapter-capability-registry.mjs";
import { OPENING_SESSION_HOST_METHODS } from "../src/contracts/opening-session-host-methods.mjs";

function manifest() {
  return {
    schemaVersion: 1,
    manifestId: "flyleaf.adapter-capabilities",
    manifestVersion: "1.0.0",
    runtime: "dsh-game-mode",
    providerKey: "owner:life-simulation",
    adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
      modules: ["world-state", "character-state"],
    }],
  };
}

function options(overrides = {}) {
  const calls = { handles: [], gameModes: [] };
  const tavern = {
    capabilities: { gameMode: 1 },
    handle(name, handler) {
      calls.handles.push(name);
      return () => {
        const index = calls.handles.indexOf(name);
        if (index >= 0) calls.handles.splice(index, 1);
      };
    },
    gameMode(descriptor) {
      calls.gameModes.push(descriptor);
      return () => {
        const index = calls.gameModes.indexOf(descriptor);
        if (index >= 0) calls.gameModes.splice(index, 1);
      };
    },
  };
  const lifecycleService = {
    getState() {},
    createContainerSession() {},
    markContainerRegistered() {},
    markInitializationSucceeded() {},
    selectProfile() {},
    saveDraft() {},
  };
  return {
    calls,
    options: {
      gameModeName: "life-simulation",
      gameModeTitle: "Life Simulation",
      gameModeVersion: 1,
      providerKey: "owner:life-simulation",
      manifest: manifest(),
      tavern,
      repository: { read() {} },
      lifecycleService,
      resolveCreationContext() {},
      resolveTargetContext() {},
      resolveFrozenConfiguration() {},
      prepareInitialization() {},
      runtimeBuilderRegistry: {
        buildRuntimeState() {},
        readCommittedRuntimeEntityRegistry() {},
      },
      advancePlayableState() {},
      projectPlayableState() {},
      adapterRegistry: createAdapterCapabilityRegistry(),
      ...overrides,
    },
  };
}

test("server assembly registers narrow host handlers and one GameMode provider", () => {
  const fixture = options();
  const plugin = createV3ServerPlugin(fixture.options);
  const dispose = plugin.apply();

  assert.deepEqual(fixture.calls.handles, [
    OPENING_SESSION_HOST_METHODS.read,
    OPENING_SESSION_HOST_METHODS.selectProfile,
    OPENING_SESSION_HOST_METHODS.saveDraft,
    OPENING_SESSION_HOST_METHODS.prepareInitialization,
  ]);
  assert.equal(fixture.calls.gameModes.length, 1);
  assert.equal(fixture.calls.gameModes[0].name, "life-simulation");
  assert.equal(typeof fixture.calls.gameModes[0].advance, "function");
  assert.deepEqual(fixture.options.adapterRegistry.list(), [{
    providerKey: "owner:life-simulation",
    providerName: "life-simulation",
    runtime: "dsh-game-mode",
    gameModeVersion: 1,
    manifestVersion: "1.0.0",
  }]);

  dispose();
  assert.deepEqual(fixture.calls.handles, []);
  assert.deepEqual(fixture.calls.gameModes, []);
  assert.deepEqual(fixture.options.adapterRegistry.list(), []);
});

test("server assembly rolls back registrations when the host rejects GameMode", () => {
  const fixture = options();
  fixture.options.tavern.gameMode = () => {
    const error = new Error("registration denied");
    error.code = "GAME_MODE_REGISTRATION_DENIED";
    throw error;
  };
  const plugin = createV3ServerPlugin(fixture.options);

  assert.throws(() => plugin.apply(), error => error?.code === "GAME_MODE_REGISTRATION_DENIED");
  assert.deepEqual(fixture.calls.handles, []);
  assert.deepEqual(fixture.options.adapterRegistry.list(), []);
});

test("server assembly fails closed without GameMode capability", () => {
  const fixture = options();
  fixture.options.tavern.capabilities = { gameMode: 0 };
  const plugin = createV3ServerPlugin(fixture.options);

  assert.throws(() => plugin.apply(), error => error?.code === "GAME_MODE_CAPABILITY_UNAVAILABLE");
  assert.deepEqual(fixture.calls.handles, []);
});

test("server assembly rejects a Provider key that does not match the GameMode", () => {
  const fixture = options({ providerKey: "owner:other-mode" });
  assert.throws(
    () => createV3ServerPlugin(fixture.options),
    error => error?.code === "PROVIDER_KEY_GAME_MODE_MISMATCH",
  );
});

test("server assembly requires trusted dependencies instead of inventing them", () => {
  const fixture = options({ resolveFrozenConfiguration: undefined });
  assert.throws(
    () => createV3ServerPlugin(fixture.options),
    error => error?.code === "PLUGIN_DEPENDENCY_MISSING"
      && /resolveFrozenConfiguration/.test(error.message),
  );
});
