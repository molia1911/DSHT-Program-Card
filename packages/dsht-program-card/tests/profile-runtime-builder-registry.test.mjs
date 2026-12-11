import test from "node:test";
import assert from "node:assert/strict";

import { createProfileRuntimeBuilderRegistry } from "../src/services/profile-runtime-builder-registry.mjs";

const profileRef = { id: "life-simulation", version: "1.0.0" };

function input(profile = profileRef) {
  const trustedProfile = structuredClone(profile);
  return {
    gameId: "game-1",
    request: {
      kind: "initialize-opening-session",
      schemaVersion: 1,
      openingSessionId: "session-1",
      initializationRequestId: "init-1",
      gameModeActionId: "action-1",
      resolvedSnapshotId: "snapshot-1",
      resolvedRevision: 1,
      draftId: "draft-1",
      draftRevision: 1,
      resolverVersion: 1,
      resolvedDigest: "sha256:" + "a".repeat(64),
    },
    currentState: {
      openingSessionId: "session-1",
      lifecycle: { phase: "opening_pending" },
      runtime: { entities: {} },
    },
    resolvedConfiguration: {
      openingSession: { openingSessionId: "session-1", draftId: "draft-1", draftRevision: 1 },
      profile,
    },
    trustedTargetContext: { cardId: "card-1", profileRef: trustedProfile },
  };
}

function output(args, profile = profileRef) {
  const request = args.request;
  return {
    state: {
      openingSessionId: request.openingSessionId,
      lifecycle: { phase: "playable" },
      initializationReceipt: {
        openingSessionId: request.openingSessionId,
        profile,
        initialization: {
          initializationRequestId: request.initializationRequestId,
          gameModeActionId: request.gameModeActionId,
          resolvedDigest: request.resolvedDigest,
          draftId: request.draftId,
          draftRevision: request.draftRevision,
        },
      },
      runtime: { entities: {} },
    },
    runtimeEntityRegistry: {},
  };
}

function outputWithoutProfileMutation(args) {
  const request = args.request;
  args.resolvedConfiguration.profile.id = "mutated-by-builder";
  args.currentState.runtime.entities = [];
  args.trustedTargetContext.profileRef.id = "mutated-by-builder";
  return output({ request }, { id: profileRef.id, version: profileRef.version });
}

test("registry dispatches only to the exact Profile ID and version", async () => {
  const registry = createProfileRuntimeBuilderRegistry();
  let calls = 0;
  registry.register({ profileRef, async buildRuntimeState(args) {
    calls += 1;
    assert.equal(args.gameId, "game-1");
    return outputWithoutProfileMutation(args);
  } });

  const source = input();
  await registry.buildRuntimeState(source);
  assert.equal(source.resolvedConfiguration.profile.id, profileRef.id);
  assert.deepEqual(source.currentState.runtime.entities, {});
  assert.equal(source.trustedTargetContext.profileRef.id, profileRef.id);
  assert.equal(calls, 1);
  await assert.rejects(
    registry.buildRuntimeState(input({ id: profileRef.id, version: "2.0.0" })),
    error => error?.code === "RUNTIME_PROFILE_BUILDER_NOT_REGISTERED",
  );
});

test("registry accepts the minimal create state before a runtime container exists", async () => {
  const registry = createProfileRuntimeBuilderRegistry();
  registry.register({ profileRef, buildRuntimeState: args => output(args) });
  const source = input();
  delete source.currentState.runtime;

  const result = await registry.buildRuntimeState(source);
  assert.deepEqual(result.state.runtime, { entities: {} });
});

test("registry rejects duplicate registrations and unregister is idempotent", () => {
  const registry = createProfileRuntimeBuilderRegistry();
  const unregister = registry.register({ profileRef, buildRuntimeState: args => output(args) });
  const callerProfile = { id: profileRef.id, version: profileRef.version };
  callerProfile.id = "mutated-after-registration";
  assert.deepEqual(registry.list(), [{ id: "life-simulation", version: "1.0.0" }]);
  assert.throws(
    () => registry.register({ profileRef: { id: "life-simulation", version: "1.0.0" }, buildRuntimeState() {} }),
    error => error?.code === "RUNTIME_PROFILE_BUILDER_ALREADY_REGISTERED",
  );
  assert.deepEqual(registry.list(), [{ id: "life-simulation", version: "1.0.0" }]);
  assert.equal(unregister(), true);
  assert.equal(unregister(), false);
  assert.deepEqual(registry.list(), []);
});

test("registry rejects malformed Profile refs and invalid builder results", async () => {
  const registry = createProfileRuntimeBuilderRegistry();
  assert.throws(
    () => registry.register({ profileRef: { id: "life-simulation" }, buildRuntimeState() {} }),
    error => error?.code === "RUNTIME_PROFILE_REF_INVALID",
  );
  registry.register({ profileRef, buildRuntimeState: () => ({ state: {}, runtimeEntityRegistry: [] }) });
  await assert.rejects(
    registry.buildRuntimeState(input()),
    error => error?.code === "RUNTIME_STATE_BUILD_INVALID",
  );
});

test("registry propagates cancellation and requires a complete server build context", async () => {
  const registry = createProfileRuntimeBuilderRegistry();
  registry.register({ profileRef, buildRuntimeState: args => output(args) });
  await assert.rejects(
    registry.buildRuntimeState({ ...input(), signal: AbortSignal.abort() }),
    error => error?.name === "AbortError",
  );
  await assert.rejects(
    registry.buildRuntimeState({ resolvedConfiguration: { profile: profileRef } }),
    error => error?.code === "RUNTIME_BUILDER_INPUT_INVALID",
  );
});

test("registry rejects a builder output bound to another Profile", async () => {
  const registry = createProfileRuntimeBuilderRegistry();
  registry.register({
    profileRef,
    buildRuntimeState: args => output(args, { id: profileRef.id, version: "2.0.0" }),
  });
  await assert.rejects(
    registry.buildRuntimeState(input()),
    error => error?.code === "RUNTIME_BUILDER_PROFILE_BINDING_INVALID",
  );
});

test("registry rejects builder output bound to another Request", async () => {
  const registry = createProfileRuntimeBuilderRegistry();
  registry.register({ profileRef, buildRuntimeState: args => {
    const result = output(args);
    result.state.initializationReceipt.initialization.initializationRequestId = "init-other";
    return result;
  } });
  await assert.rejects(
    registry.buildRuntimeState(input()),
    error => error?.code === "RUNTIME_BUILDER_PROFILE_BINDING_INVALID",
  );
});

test("registry rejects a trusted Profile that differs from the resolved Profile", async () => {
  const registry = createProfileRuntimeBuilderRegistry();
  registry.register({ profileRef, buildRuntimeState: args => output(args) });
  const source = input();
  source.trustedTargetContext.profileRef.version = "2.0.0";
  await assert.rejects(
    registry.buildRuntimeState(source),
    error => error?.code === "RUNTIME_BUILDER_PROFILE_BINDING_INVALID",
  );
});

test("registry dispatches committed runtime entities to the exact Profile reader", async () => {
  const registry = createProfileRuntimeBuilderRegistry();
  const calls = [];
  registry.register({
    profileRef,
    buildRuntimeState: args => output(args),
    readCommittedRuntimeEntityRegistry(args) {
      calls.push(structuredClone(args));
      args.gameModeState.runtime.entities = [];
      args.resolvedConfiguration.profile.id = "mutated-by-reader";
      return { "person-1": { kind: "person" } };
    },
  });
  const source = input();
  source.gameModeState = {
    openingSessionId: "session-1",
    lifecycle: { phase: "playable" },
    runtime: { entities: { "player-character": { id: "person-1", kind: "person" } } },
  };
  source.trustedTargetContext.profileRef = structuredClone(profileRef);

  const result = await registry.readCommittedRuntimeEntityRegistry(source);

  assert.deepEqual(result, { "person-1": { kind: "person" } });
  assert.equal(calls.length, 1);
  assert.equal(source.gameModeState.runtime.entities["player-character"].id, "person-1");
  assert.equal(source.resolvedConfiguration.profile.id, profileRef.id);
});

test("registry fails closed when the committed entity reader is absent or invalid", async () => {
  const registry = createProfileRuntimeBuilderRegistry();
  registry.register({ profileRef, buildRuntimeState: args => output(args) });
  const source = input();
  source.gameModeState = {
    openingSessionId: "session-1",
    lifecycle: { phase: "playable" },
  };
  source.trustedTargetContext.profileRef = structuredClone(profileRef);

  await assert.rejects(
    registry.readCommittedRuntimeEntityRegistry(source),
    error => error?.code === "RUNTIME_ENTITY_READER_NOT_REGISTERED",
  );

  const invalidReaderRegistry = createProfileRuntimeBuilderRegistry();
  invalidReaderRegistry.register({
    profileRef,
    buildRuntimeState: args => output(args),
    readCommittedRuntimeEntityRegistry: async () => ({ "person-1": [] }),
  });
  assert.throws(
    () => invalidReaderRegistry.register({
      profileRef,
      buildRuntimeState: args => output(args),
      readCommittedRuntimeEntityRegistry: "invalid",
    }),
    /readCommittedRuntimeEntityRegistry/,
  );
});

test("committed runtime entity reader propagates cancellation and invalid output", async () => {
  const registry = createProfileRuntimeBuilderRegistry();
  registry.register({
    profileRef,
    buildRuntimeState: args => output(args),
    readCommittedRuntimeEntityRegistry: async () => ({ "person-1": [] }),
  });
  const source = input();
  source.gameModeState = {
    openingSessionId: "session-1",
    lifecycle: { phase: "playable" },
  };
  source.trustedTargetContext.profileRef = structuredClone(profileRef);

  await assert.rejects(
    registry.readCommittedRuntimeEntityRegistry({ ...source, signal: AbortSignal.abort() }),
    error => error?.name === "AbortError",
  );
  await assert.rejects(
    registry.readCommittedRuntimeEntityRegistry(source),
    error => error?.code === "RUNTIME_ENTITY_READER_OUTPUT_INVALID",
  );
});
