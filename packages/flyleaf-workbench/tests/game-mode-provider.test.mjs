import test from "node:test";
import assert from "node:assert/strict";

import {
  createOpeningSessionGameModeProvider,
  registerOpeningSessionGameModeProvider,
} from "../src/services/game-mode-provider.mjs";
import { createOpeningSessionGameModeProjectAdapter } from "../src/services/game-mode-project-adapter.mjs";
import { createProfileRuntimeBuilderRegistry } from "../src/services/profile-runtime-builder-registry.mjs";

function pendingState() {
  return {
    openingSessionId: "os-001",
    lifecycle: { phase: "opening_pending" },
    initializationReceipt: null,
    serverSecret: "do-not-project",
  };
}

function playableState() {
  return {
    openingSessionId: "os-001",
    lifecycle: { phase: "playable" },
    initializationReceipt: {
      schemaVersion: 1,
      phase: "playable",
      openingSessionId: "os-001",
      initialization: { initializationRequestId: "init-001" },
    },
    serverSecret: "do-not-project",
    runtime: { world: { name: "Demo World" }, entities: [] },
  };
}

function createProviderDependencies() {
  return {
    lifecycleService: {
      stored: {
        repositoryRevision: 0,
        openingSession: null,
        draft: null,
        resolvedSnapshot: null,
      },
      async getState() {
        return structuredClone(this.stored);
      },
      async createContainerSession() {
        this.stored = {
          repositoryRevision: 1,
          openingSession: {
            openingSessionId: "os-001",
            status: "container_preparing",
            runtimeLink: { gameId: "game-001" },
          },
          draft: null,
          resolvedSnapshot: null,
        };
        return {
          created: true,
          reused: false,
          state: structuredClone(this.stored),
        };
      },
      async markContainerRegistered({ gameId, openingSessionId, expectedRepositoryRevision, gameModeState }) {
        if (this.stored.repositoryRevision !== expectedRepositoryRevision
          || this.stored.openingSession?.openingSessionId !== openingSessionId
          || gameId !== "game-001"
          || gameModeState.openingSessionId !== openingSessionId
          || gameModeState.lifecycle?.phase !== "opening_pending"
          || gameModeState.initializationReceipt !== null) {
          throw Object.assign(new Error("CONTAINER_REGISTRATION_EVIDENCE_INVALID"), { code: "CONTAINER_REGISTRATION_EVIDENCE_INVALID" });
        }
        if (this.stored.openingSession.status === "container_preparing") {
          this.stored.repositoryRevision += 1;
          this.stored.openingSession.status = "editing";
          return { state: structuredClone(this.stored), registered: true };
        }
        return { state: structuredClone(this.stored), registered: false };
      },
      async markInitializationSucceeded() {
        throw new Error("not used by provider factory tests");
      },
    },
    repository: {
      async read() {
        return null;
      },
    },
    resolveCreationContext: async () => ({
      targetCard: { cardId: "card-001" },
      targetCardRevision: "r1",
      eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
      compatibilitySnapshot: {},
      runtimeLink: { gameId: "game-001", providerKey: "flyleaf-program:life-simulation", gameModeVersion: 1 },
    }),
    resolveTargetContext: async () => ({}),
    resolveFrozenConfiguration: async () => ({ configuration: {}, digest: "sha256:" + "a".repeat(64) }),
    buildRuntimeState: async () => ({ state: playableState(), runtimeEntityRegistry: {} }),
    readCommittedRuntimeEntityRegistry: async () => ({}),
    advancePlayableState: async ({ state }) => ({ state, events: [] }),
    projectPlayableState: ({ state }) => ({
      world: state.runtime.world,
      characters: [],
    }),
  };
}

test("project returns only the minimal opening_pending lifecycle view", () => {
  let playableProjectCalls = 0;
  const project = createOpeningSessionGameModeProjectAdapter({
    projectPlayableState() {
      playableProjectCalls += 1;
      return {};
    },
  });

  assert.deepEqual(project({ state: pendingState() }), {
    openingSessionId: "os-001",
    lifecycle: { phase: "opening_pending" },
  });
  assert.equal(playableProjectCalls, 0);
});

test("project delegates playable state to the trusted projector and strips the Receipt", () => {
  const original = playableState();
  let received;
  const project = createOpeningSessionGameModeProjectAdapter({
    projectPlayableState({ state }) {
      received = state;
      state.serverSecret = "mutated-copy";
      return {
        world: state.runtime.world,
        internalDebug: false,
        initializationReceipt: state.initializationReceipt,
      };
    },
  });

  const result = project({ state: original });

  assert.deepEqual(result, {
    world: { name: "Demo World" },
    internalDebug: false,
    openingSessionId: "os-001",
    lifecycle: { phase: "playable" },
  });
  assert.equal(received.serverSecret, "mutated-copy");
  assert.equal(original.serverSecret, "do-not-project");
  assert.equal("initializationReceipt" in result, false);
});

test("project rejects an invalid playable Receipt before calling the public projector", () => {
  let calls = 0;
  const project = createOpeningSessionGameModeProjectAdapter({
    projectPlayableState() {
      calls += 1;
      return {};
    },
  });
  const state = playableState();
  state.initializationReceipt.openingSessionId = "os-other";

  assert.throws(
    () => project({ state }),
    error => error?.code === "GAME_MODE_PROJECTION_RECEIPT_INVALID",
  );
  assert.equal(calls, 0);
});

test("project rejects unknown lifecycle phases", () => {
  const project = createOpeningSessionGameModeProjectAdapter({ projectPlayableState: () => ({}) });
  assert.throws(
    () => project({ state: { ...pendingState(), lifecycle: { phase: "initializing" } } }),
    error => error?.code === "GAME_MODE_PROJECTION_PHASE_UNSUPPORTED",
  );
});

test("project must be synchronous and return a JSON object", () => {
  const asyncProject = createOpeningSessionGameModeProjectAdapter({
    projectPlayableState: async () => ({}),
  });
  assert.throws(
    () => asyncProject({ state: playableState() }),
    error => error?.code === "GAME_MODE_PROJECTOR_MUST_BE_SYNCHRONOUS",
  );

  const invalidProject = createOpeningSessionGameModeProjectAdapter({
    projectPlayableState: () => undefined,
  });
  assert.throws(
    () => invalidProject({ state: playableState() }),
    error => error?.code === "GAME_MODE_PROJECTION_INVALID",
  );
});

test("project rejects non-JSON output", () => {
  const project = createOpeningSessionGameModeProjectAdapter({
    projectPlayableState: () => ({ bad: undefined }),
  });
  assert.throws(
    () => project({ state: playableState() }),
    error => error?.code === "GAME_MODE_PROJECTION_NOT_JSON",
  );
});

test("Provider factory composes three callbacks but does not register or invoke dependencies", () => {
  const dependencies = createProviderDependencies();
  let creationResolverCalls = 0;
  const provider = createOpeningSessionGameModeProvider({
    name: "life-simulation",
    title: "Life Simulation",
    version: 1,
    ...dependencies,
    async resolveCreationContext(args) {
      creationResolverCalls += 1;
      return dependencies.resolveCreationContext(args);
    },
  });

  assert.equal(provider.name, "life-simulation");
  assert.equal(provider.title, "Life Simulation");
  assert.equal(provider.version, 1);
  assert.equal(typeof provider.create, "function");
  assert.equal(typeof provider.advance, "function");
  assert.equal(typeof provider.project, "function");
  assert.equal(creationResolverCalls, 0);
});

test("Provider factory wires the exact Profile Runtime Builder registry into initialization", async () => {
  const dependencies = createProviderDependencies();
  const registry = createProfileRuntimeBuilderRegistry();
  registry.register({
    profileRef: { id: "life-simulation", version: "1.0.0" },
    async buildRuntimeState() {
      return { state: playableState(), runtimeEntityRegistry: {} };
    },
    async readCommittedRuntimeEntityRegistry() {
      return {};
    },
  });
  delete dependencies.buildRuntimeState;
  const provider = createOpeningSessionGameModeProvider({
    name: "life-simulation",
    title: "Life Simulation",
    version: 1,
    ...dependencies,
    runtimeBuilderRegistry: registry,
  });
  assert.equal(typeof provider.advance, "function");
  assert.throws(() => createOpeningSessionGameModeProvider({
    name: "life-simulation",
    title: "Life Simulation",
    version: 1,
    ...createProviderDependencies(),
    runtimeBuilderRegistry: registry,
  }), /either buildRuntimeState or runtimeBuilderRegistry/);
});

test("Provider factory refuses initialization without a committed entity reader", () => {
  const dependencies = createProviderDependencies();
  delete dependencies.readCommittedRuntimeEntityRegistry;
  assert.throws(
    () => createOpeningSessionGameModeProvider({
      name: "life-simulation",
      title: "Life Simulation",
      version: 1,
      ...dependencies,
    }),
    /readCommittedRuntimeEntityRegistry/,
  );
});

test("Provider factory refuses to construct without a trusted playable projector", () => {
  const dependencies = createProviderDependencies();
  delete dependencies.projectPlayableState;
  assert.throws(
    () => createOpeningSessionGameModeProvider({
      name: "life-simulation",
      title: "Life Simulation",
      version: 1,
      ...dependencies,
    }),
    /projectPlayableState/,
  );
});

test("Provider factory refuses to construct without a trusted playable advance", () => {
  const dependencies = createProviderDependencies();
  delete dependencies.advancePlayableState;
  assert.throws(
    () => createOpeningSessionGameModeProvider({
      name: "life-simulation",
      title: "Life Simulation",
      version: 1,
      ...dependencies,
    }),
    /advancePlayableState/,
  );
});

test("Provider registration checks capability and passes the exact callback descriptor to DSH", () => {
  const provider = createOpeningSessionGameModeProvider({
    name: "life-simulation",
    title: "Life Simulation",
    version: 1,
    ...createProviderDependencies(),
  });
  let received;
  const dispose = () => "disposed";
  const ctx = {
    tavern: {
      capabilities: { gameMode: 1 },
      gameMode(definition) {
        received = definition;
        return dispose;
      },
    },
  };

  assert.strictEqual(registerOpeningSessionGameModeProvider({ ctx, provider }), dispose);
  assert.deepEqual(Object.keys(received).sort(), ["advance", "create", "name", "project", "title", "version"]);
  assert.equal(received.name, "life-simulation");
  assert.equal(received.version, 1);
  assert.strictEqual(received.create, provider.create);
  assert.strictEqual(received.advance, provider.advance);
  assert.strictEqual(received.project, provider.project);
});

test("Provider registration fails closed when the host lacks GameMode capability", () => {
  let called = false;
  const ctx = { tavern: { capabilities: { gameMode: 0 }, gameMode() { called = true; } } };
  assert.throws(
    () => registerOpeningSessionGameModeProvider({
      ctx,
      provider: {
        name: "life-simulation",
        title: "Life Simulation",
        version: 1,
        create() {},
        advance() {},
        project() {},
      },
    }),
    error => error?.code === "GAME_MODE_CAPABILITY_UNAVAILABLE",
  );
  assert.equal(called, false);
});

test("Provider registration fails closed when capability exists without registration method", () => {
  assert.throws(
    () => registerOpeningSessionGameModeProvider({
      ctx: { tavern: { capabilities: { gameMode: 1 } } },
      provider: {
        name: "life-simulation",
        title: "Life Simulation",
        version: 1,
        create() {},
        advance() {},
        project() {},
      },
    }),
    error => error?.code === "GAME_MODE_REGISTRATION_API_UNAVAILABLE",
  );
});

test("Provider create callback is the composed two-stage container adapter", async () => {
  const provider = createOpeningSessionGameModeProvider({
    name: "life-simulation",
    title: "Life Simulation",
    version: 1,
    ...createProviderDependencies(),
  });

  const result = await provider.create({
    gameId: "game-001",
    input: { requestedMode: "life-simulation" },
  });

  assert.equal(result.state.openingSessionId, "os-001");
  assert.equal(result.state.lifecycle.phase, "opening_pending");
  assert.equal(result.state.initializationReceipt, null);
  assert.equal(result.events[0].type, "opening-session-container-prepared");
});

test("Provider advance registers the container from authoritative opening_pending state", async () => {
  const dependencies = createProviderDependencies();
  const provider = createOpeningSessionGameModeProvider({
    name: "life-simulation",
    title: "Life Simulation",
    version: 1,
    ...dependencies,
  });
  const created = await provider.create({ gameId: "game-001", input: null });
  assert.equal((await dependencies.lifecycleService.getState()).openingSession.status, "container_preparing");

  const registered = await provider.advance({
    gameId: "game-001",
    state: created.state,
    input: { kind: "register-opening-session", schemaVersion: 1 },
  });

  assert.deepEqual(registered.state, created.state);
  assert.equal(registered.events[0].type, "opening-session-container-registered");
  assert.equal((await dependencies.lifecycleService.getState()).openingSession.status, "editing");
});

test("Provider advance keeps Initialization Request delegated to the trusted Advance Adapter", async () => {
  const provider = createOpeningSessionGameModeProvider({
    name: "life-simulation",
    title: "Life Simulation",
    version: 1,
    ...createProviderDependencies(),
  });

  await assert.rejects(
    provider.advance({
      gameId: "game-001",
      state: pendingState(),
      input: {
        kind: "initialize-opening-session",
        schemaVersion: 1,
        openingSessionId: "os-001",
      },
    }),
    error => error?.code === "OPENING_SESSION_NOT_FOUND",
  );
});

test("Provider advance routes committed success reconciliation to the trusted adapter", async () => {
  const provider = createOpeningSessionGameModeProvider({
    name: "life-simulation",
    title: "Life Simulation",
    version: 1,
    ...createProviderDependencies(),
  });

  await assert.rejects(
    provider.advance({
      gameId: "game-001",
      state: playableState(),
      input: {
        kind: "reconcile-opening-session",
        schemaVersion: 1,
      },
    }),
    error => error?.code === "OPENING_SESSION_NOT_FOUND",
  );
});

test("Provider project callback keeps opening_pending minimal and projects playable state through the injected filter", () => {
  const provider = createOpeningSessionGameModeProvider({
    name: "life-simulation",
    title: "Life Simulation",
    version: 1,
    ...createProviderDependencies(),
  });

  assert.deepEqual(provider.project({ state: pendingState() }), {
    openingSessionId: "os-001",
    lifecycle: { phase: "opening_pending" },
  });
  assert.deepEqual(provider.project({ state: playableState() }), {
    world: { name: "Demo World" },
    characters: [],
    openingSessionId: "os-001",
    lifecycle: { phase: "playable" },
  });
});

test("Provider registration rejects a malformed descriptor passed outside the factory", () => {
  const ctx = {
    tavern: {
      capabilities: { gameMode: 1 },
      gameMode() { throw new Error("must not register malformed provider"); },
    },
  };
  for (const provider of [
    { name: "Bad Name", title: "Life", version: 1, create() {}, advance() {}, project() {} },
    { name: "life-simulation", title: " ", version: 1, create() {}, advance() {}, project() {} },
    { name: "life-simulation", title: "Life", version: 0, create() {}, advance() {}, project() {} },
  ]) {
    assert.throws(
      () => registerOpeningSessionGameModeProvider({ ctx, provider }),
      /complete GameMode Provider descriptor/,
    );
  }
});

test("Provider factory validates provider identity and persistence version", () => {
  const dependencies = createProviderDependencies();
  for (const input of [
    { name: "Bad Name", title: "Bad", version: 1 },
    { name: "life-simulation", title: "", version: 1 },
    { name: "life-simulation", title: "Life", version: 0 },
  ]) {
    assert.throws(() => createOpeningSessionGameModeProvider({ ...input, ...dependencies }));
  }
});
