import test from "node:test";
import assert from "node:assert/strict";

import { createAdapterCapabilityRegistry } from "../src/services/adapter-capability-registry.mjs";

function manifest() {
  return {
    schemaVersion: 1,
    manifestId: "dsht.adapter-capabilities",
    manifestVersion: "1.0.0",
    runtime: "dsh-game-mode",
    providerKey: "dsht-program:life-simulation",
    adapterContract: { id: "dsht.runtime-adapter", version: 1 },
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      modules: ["world-state", "character-state"],
      initialization: { contractId: "dsht.opening-config", contractVersion: 1 },
    }],
  };
}

test("registry resolves a detached registered Manifest for compatibility checks", () => {
  const registry = createAdapterCapabilityRegistry();
  registry.registerAfterHostSuccess({
    providerKey: "dsht-program:life-simulation",
    providerName: "life-simulation",
    gameModeVersion: 1,
    manifest: manifest(),
    hostRegistrationCleanup() {},
  });

  const first = registry.resolveRegisteredAdapter({ providerKey: "dsht-program:life-simulation" });
  assert.equal(first.registered, true);
  assert.equal(first.manifest.profiles[0].id, "life-simulation");
  first.manifest.profiles[0].modules.push("tampered");
  const second = registry.resolveRegisteredAdapter({ providerKey: "dsht-program:life-simulation" });
  assert.deepEqual(second.manifest.profiles[0].modules, ["world-state", "character-state"]);
});

test("registry refuses registration without actual host cleanup evidence", () => {
  const registry = createAdapterCapabilityRegistry();
  assert.throws(
    () => registry.registerAfterHostSuccess({
      providerKey: "dsht-program:life-simulation",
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
      providerKey: "dsht-program:life-simulation",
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
      providerKey: "dsht-program:another-game",
      providerName: "life-simulation",
      gameModeVersion: 1,
      manifest: { ...manifest(), providerKey: "dsht-program:another-game" },
      hostRegistrationCleanup() {},
    }),
    error => error?.code === "PROVIDER_IDENTITY_MISMATCH",
  );
});

test("registry does not allow duplicate registrations for one provider key", () => {
  const registry = createAdapterCapabilityRegistry();
  const input = {
    providerKey: "dsht-program:life-simulation",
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
    providerKey: "dsht-program:life-simulation",
    providerName: "life-simulation",
    gameModeVersion: 1,
    manifest: manifest(),
    hostRegistrationCleanup() {},
  });
  dispose();
  dispose();
  assert.equal(registry.resolveRegisteredAdapter({ providerKey: "dsht-program:life-simulation" }), null);
});

