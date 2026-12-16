import test from "node:test";
import assert from "node:assert/strict";

import { createAdapterCapabilityRegistry } from "../src/services/adapter-capability-registry.mjs";
import { registerOpeningSessionGameModeProvider } from "../src/services/game-mode-provider.mjs";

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
      modules: ["world-state", "character-state"],
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
    }],
  };
}

function provider() {
  return {
    name: "life-simulation",
    title: "Life Simulation",
    version: 1,
    create() {},
    advance() {},
    project() {},
  };
}

test("a Manifest becomes trusted only after the DSH host registration returns", () => {
  const registry = createAdapterCapabilityRegistry();
  const order = [];
  const ctx = {
    tavern: {
      capabilities: { gameMode: 1 },
      gameMode() {
        order.push("host-registered");
        return () => order.push("host-unregistered");
      },
    },
  };

  const dispose = registerOpeningSessionGameModeProvider({
    ctx,
    provider: provider(),
    providerKey: "flyleaf-program:life-simulation",
    manifest: manifest(),
    manifestRegistry: registry,
  });

  assert.deepEqual(order, ["host-registered"]);
  assert.deepEqual(registry.list(), [{
    providerKey: "flyleaf-program:life-simulation",
    providerName: "life-simulation",
    runtime: "dsh-game-mode",
    gameModeVersion: 1,
    manifestVersion: "1.0.0",
  }]);
  dispose();
  assert.deepEqual(order, ["host-registered", "host-unregistered"]);
  assert.deepEqual(registry.list(), []);
});

test("registry resolves a detached registered Manifest for compatibility checks", () => {
  const registry = createAdapterCapabilityRegistry();
  registry.registerAfterHostSuccess({
    providerKey: "flyleaf-program:life-simulation",
    providerName: "life-simulation",
    gameModeVersion: 1,
    manifest: manifest(),
    hostRegistrationCleanup() {},
  });

  const first = registry.resolveRegisteredAdapter({ providerKey: "flyleaf-program:life-simulation" });
  assert.equal(first.registered, true);
  assert.equal(first.manifest.profiles[0].id, "life-simulation");
  first.manifest.profiles[0].modules.push("tampered");
  const second = registry.resolveRegisteredAdapter({ providerKey: "flyleaf-program:life-simulation" });
  assert.deepEqual(second.manifest.profiles[0].modules, ["world-state", "character-state"]);
});

test("registry refuses registration without actual host cleanup evidence", () => {
  const registry = createAdapterCapabilityRegistry();
  assert.throws(
    () => registry.registerAfterHostSuccess({
      providerKey: "flyleaf-program:life-simulation",
      providerName: "life-simulation",
      gameModeVersion: 1,
      manifest: manifest(),
    }),
    error => error?.code === "HOST_REGISTRATION_CLEANUP_REQUIRED",
  );
  assert.deepEqual(registry.list(), []);
});

test("registry rejects a Manifest bound to another provider key", () => {
  const registry = createAdapterCapabilityRegistry();
  const wrong = manifest();
  wrong.providerKey = "other:life-simulation";
  assert.throws(
    () => registry.registerAfterHostSuccess({
      providerKey: "flyleaf-program:life-simulation",
      providerName: "life-simulation",
      gameModeVersion: 1,
      manifest: wrong,
      hostRegistrationCleanup() {},
    }),
    error => error?.code === "ADAPTER_MANIFEST_PROVIDER_MISMATCH",
  );
});

test("registry rejects a provider key whose suffix differs from the registered name", () => {
  const registry = createAdapterCapabilityRegistry();
  assert.throws(
    () => registry.registerAfterHostSuccess({
      providerKey: "flyleaf-program:another-game",
      providerName: "life-simulation",
      gameModeVersion: 1,
      manifest: { ...manifest(), providerKey: "flyleaf-program:another-game" },
      hostRegistrationCleanup() {},
    }),
    error => error?.code === "PROVIDER_IDENTITY_MISMATCH",
  );
});

test("registry does not allow duplicate registrations for one provider key", () => {
  const registry = createAdapterCapabilityRegistry();
  const input = {
    providerKey: "flyleaf-program:life-simulation",
    providerName: "life-simulation",
    gameModeVersion: 1,
    manifest: manifest(),
    hostRegistrationCleanup() {},
  };
  const dispose = registry.registerAfterHostSuccess(input);
  assert.throws(
    () => registry.registerAfterHostSuccess(input),
    error => error?.code === "ADAPTER_PROVIDER_ALREADY_REGISTERED",
  );
  dispose();
});

test("registry cleanup is idempotent and removes only its own registration", () => {
  const registry = createAdapterCapabilityRegistry();
  const dispose = registry.registerAfterHostSuccess({
    providerKey: "flyleaf-program:life-simulation",
    providerName: "life-simulation",
    gameModeVersion: 1,
    manifest: manifest(),
    hostRegistrationCleanup() {},
  });
  dispose();
  dispose();
  assert.equal(registry.resolveRegisteredAdapter({ providerKey: "flyleaf-program:life-simulation" }), null);
});

test("Provider registration rolls back host registration when trusted Manifest registration fails", () => {
  const order = [];
  const ctx = {
    tavern: {
      capabilities: { gameMode: 1 },
      gameMode() {
        order.push("host-register");
        return () => order.push("host-unregister");
      },
    },
  };
  const manifestRegistry = {
    registerAfterHostSuccess() {
      throw Object.assign(new Error("simulated trusted registry failure"), {
        code: "SIMULATED_REGISTRY_FAILURE",
      });
    },
  };

  assert.throws(
    () => registerOpeningSessionGameModeProvider({
      ctx,
      provider: provider(),
      providerKey: "flyleaf-program:life-simulation",
      manifest: manifest(),
      manifestRegistry,
    }),
    error => error?.code === "SIMULATED_REGISTRY_FAILURE",
  );
  assert.deepEqual(order, ["host-register", "host-unregister"]);
});

test("Provider registration still supports host registration without publishing a trusted Manifest", () => {
  const registry = createAdapterCapabilityRegistry();
  const ctx = {
    tavern: {
      capabilities: { gameMode: 1 },
      gameMode() { return () => {}; },
    },
  };
  registerOpeningSessionGameModeProvider({ ctx, provider: provider() });
  assert.deepEqual(registry.list(), []);
});
