import test from "node:test";
import assert from "node:assert/strict";

import { createOpeningSessionLifecycleService } from "../src/services/opening-session-lifecycle-service.mjs";
import { createOpeningSessionRepository } from "../src/storage/opening-session-repository.mjs";
import {
  OPENING_SESSION_HOST_METHODS,
  registerOpeningSessionHostHandlers,
} from "../src/services/opening-session-host-handlers.mjs";

function clone(value) {
  return value === null ? null : structuredClone(value);
}

function createHarness() {
  let stored = null;
  let writes = 0;
  const tavern = {
    handlers: new Map(),
    handle(name, handler) {
      assert.strictEqual(this, tavern);
      assert.equal(tavern.handlers.has(name), false);
      tavern.handlers.set(name, handler);
      return () => tavern.handlers.delete(name);
    },
    async readGameData({ gameId }) {
      assert.equal(gameId, "game-001");
      return clone(stored);
    },
    async saveGameData({ gameId, data }) {
      assert.equal(gameId, "game-001");
      stored = clone(data);
      writes += 1;
    },
  };
  const repository = createOpeningSessionRepository({ tavern });
  const lifecycleService = createOpeningSessionLifecycleService({
    repository,
    idFactory: () => "os-host-001",
    clock: () => 100,
  });
  const projectClientState = ({ operation, gameId, state }) => ({
    operation,
    gameId,
    repositoryRevision: state.repositoryRevision,
    openingSession: state.openingSession
      ? {
          openingSessionId: state.openingSession.openingSessionId,
          status: state.openingSession.status,
          eligibleProfiles: state.openingSession.eligibleProfiles,
          profileRef: state.openingSession.profileRef,
          draftRef: state.openingSession.draftRef,
        }
      : null,
    draft: state.draft ? structuredClone(state.draft) : null,
  });
  const dispose = registerOpeningSessionHostHandlers({
    ctx: { tavern },
    lifecycleService,
    projectClientState,
  });
  return {
    tavern,
    repository,
    lifecycleService,
    dispose,
    get writes() { return writes; },
    async createContainer() {
      return lifecycleService.createContainerSession({
        gameId: "game-001",
        expectedRepositoryRevision: 0,
        targetCard: { cardId: "card-001", path: "cards/card-001" },
        targetCardRevision: "r1",
        targetFingerprint: "sha256:" + "a".repeat(64),
        eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
        compatibilitySnapshot: {
          catalogVersion: "1.0.0",
          manifestVersion: "1.0.0",
          providerKey: "flyleaf-program:life-simulation",
          computedAt: 100,
        },
        runtimeLink: {
          gameId: "game-001",
          providerKey: "flyleaf-program:life-simulation",
          gameModeVersion: 1,
        },
      });
    },
  };
}

function handler(harness, key) {
  const method = OPENING_SESSION_HOST_METHODS[key];
  assert.ok(method);
  return harness.tavern.handlers.get(method);
}

test("host handler registration exposes only read, selectProfile, and saveDraft", () => {
  const harness = createHarness();
  assert.deepEqual([...harness.tavern.handlers.keys()].sort(), [
    OPENING_SESSION_HOST_METHODS.read,
    OPENING_SESSION_HOST_METHODS.saveDraft,
    OPENING_SESSION_HOST_METHODS.selectProfile,
  ].sort());
  assert.equal(harness.tavern.handlers.has("flyleaf-workbench/opening-session/freeze"), false);
});

test("host handler registration can expose a separate read-only material catalog", async () => {
  const handlers = new Map();
  const calls = [];
  const materialCatalogReader = {
    async listMaterials(input) {
      calls.push(["listMaterials", input]);
      return {
        schemaVersion: 1,
        gameId: input.gameId,
        targetCard: { cardId: "card-001", name: "Card" },
        targetCardRevision: 3,
        openings: [],
        worldbooks: [],
        defaultSourceIds: [],
        diagnostics: [],
      };
    },
    async readMaterialSource(input) {
      calls.push(["readMaterialSource", input]);
      return {
        schemaVersion: 1,
        gameId: input.gameId,
        targetCardRevision: 3,
        source: {
          sourceId: input.sourceId,
          kind: "card",
          path: "cards/card-001",
          name: "Card Book",
        },
        entries: [],
        returnedEntryCount: 0,
        totalEntryCount: 0,
        truncated: false,
        diagnostics: [],
      };
    },
  };
  registerOpeningSessionHostHandlers({
    ctx: {
      tavern: {
        handle(name, handler) {
          handlers.set(name, handler);
          return () => handlers.delete(name);
        },
      },
    },
    lifecycleService: {
      async getState() {},
      async selectProfile() {},
      async saveDraft() {},
    },
    materialCatalogReader,
  });

  assert.equal(
    typeof handlers.get(OPENING_SESSION_HOST_METHODS.listMaterials),
    "function",
  );
  assert.equal(
    typeof handlers.get(OPENING_SESSION_HOST_METHODS.readMaterial),
    "function",
  );
  const catalog = await handlers.get(OPENING_SESSION_HOST_METHODS.listMaterials)({
    gameId: "game-001",
  });
  const source = await handlers.get(OPENING_SESSION_HOST_METHODS.readMaterial)({
    gameId: "game-001",
    sourceId: "source:001",
  });
  assert.equal(catalog.worldbooks.length, 0);
  assert.equal(source.source.sourceId, "source:001");
  assert.deepEqual(calls, [
    ["listMaterials", { gameId: "game-001" }],
    ["readMaterialSource", {
      gameId: "game-001",
      sourceId: "source:001",
    }],
  ]);
});

test("read handler returns only the injected client allowlist projection", async () => {
  const harness = createHarness();
  await harness.createContainer();
  const result = await handler(harness, "read")({ gameId: "game-001" });

  assert.deepEqual(result, {
    operation: "read",
    gameId: "game-001",
    repositoryRevision: 1,
    openingSession: {
      openingSessionId: "os-host-001",
      status: "container_preparing",
      eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
      profileRef: null,
      draftRef: null,
    },
    draft: null,
  });
  assert.equal("compatibilitySnapshot" in result.openingSession, false);
  assert.equal("targetFingerprint" in result.openingSession, false);
});

test("selectProfile host handler delegates exact selection and returns the projected state", async () => {
  const harness = createHarness();
  await harness.createContainer();
  const registered = await harness.lifecycleService.markContainerRegistered({
    gameId: "game-001",
    openingSessionId: "os-host-001",
    expectedRepositoryRevision: 1,
    gameModeState: {
      openingSessionId: "os-host-001",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
  });

  const result = await handler(harness, "selectProfile")({
    gameId: "game-001",
    openingSessionId: "os-host-001",
    expectedRepositoryRevision: registered.state.repositoryRevision,
    profileRef: { id: "life-simulation", version: "1.0.0" },
  });

  assert.equal(result.openingSession.status, "editing");
  assert.deepEqual(result.openingSession.profileRef, {
    id: "life-simulation",
    version: "1.0.0",
  });
  assert.equal(result.repositoryRevision, 3);
});

test("saveDraft host handler delegates expected revisions and keeps selected Profile bound", async () => {
  const harness = createHarness();
  await harness.createContainer();
  await harness.lifecycleService.markContainerRegistered({
    gameId: "game-001",
    openingSessionId: "os-host-001",
    expectedRepositoryRevision: 1,
    gameModeState: {
      openingSessionId: "os-host-001",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
  });
  await handler(harness, "selectProfile")({
    gameId: "game-001",
    openingSessionId: "os-host-001",
    expectedRepositoryRevision: 2,
    profileRef: { id: "life-simulation", version: "1.0.0" },
  });

  const result = await handler(harness, "saveDraft")({
    gameId: "game-001",
    openingSessionId: "os-host-001",
    expectedRepositoryRevision: 3,
    expectedDraftRevision: null,
    draft: {
      draftId: "draft-001",
      profileRef: { id: "life-simulation", version: "1.0.0" },
      modules: { identity: { name: "A" } },
    },
  });

  assert.equal(result.repositoryRevision, 4);
  assert.equal(result.draft.revision, 1);
  assert.deepEqual(result.draft.profileRef, { id: "life-simulation", version: "1.0.0" });
});

test("prepareInitialization host handler returns only projected state and the trusted Request", async () => {
  const handlers = new Map();
  let received;
  const request = {
    kind: "initialize-opening-session",
    schemaVersion: 1,
    openingSessionId: "os-001",
  };
  registerOpeningSessionHostHandlers({
    ctx: {
      tavern: {
        handle(name, handler) {
          handlers.set(name, handler);
          return () => handlers.delete(name);
        },
      },
    },
    lifecycleService: {
      async getState() {},
      async selectProfile() {},
      async saveDraft() {},
    },
    async prepareInitialization(input) {
      received = input;
      return {
        state: {
          repositoryRevision: 9,
          openingSession: {
            openingSessionId: "os-001",
            status: "initializing",
            eligibleProfiles: [],
          },
          draft: null,
        },
        request,
      };
    },
    projectClientState({ operation, gameId, state }) {
      return {
        operation,
        gameId,
        repositoryRevision: state.repositoryRevision,
        openingSession: state.openingSession,
      };
    },
  });

  const result = await handlers.get(
    OPENING_SESSION_HOST_METHODS.prepareInitialization,
  )({
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 8,
  });
  assert.deepEqual(received, {
    gameId: "game-001",
    openingSessionId: "os-001",
    expectedRepositoryRevision: 8,
  });
  assert.deepEqual(result, {
    state: {
      operation: "prepareInitialization",
      gameId: "game-001",
      repositoryRevision: 9,
      openingSession: {
        openingSessionId: "os-001",
        status: "initializing",
        eligibleProfiles: [],
      },
    },
    request,
  });
});

test("host handlers reject missing gameId and unsupported arguments before service calls", async () => {
  const harness = createHarness();
  const before = harness.writes;

  await assert.rejects(
    handler(harness, "read")({}),
    error => error?.code === "INVALID_GAME_ID",
  );
  await assert.rejects(
    handler(harness, "read")({ gameId: "game-001", includePrivateSecrets: true }),
    error => error?.code === "OPENING_SESSION_HOST_ARGUMENTS_INVALID",
  );
  assert.equal(harness.writes, before);
});

test("stale Repository revisions are rejected instead of overwriting another browser's changes", async () => {
  const harness = createHarness();
  await harness.createContainer();
  await harness.lifecycleService.markContainerRegistered({
    gameId: "game-001",
    openingSessionId: "os-host-001",
    expectedRepositoryRevision: 1,
    gameModeState: {
      openingSessionId: "os-host-001",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
  });
  await handler(harness, "selectProfile")({
    gameId: "game-001",
    openingSessionId: "os-host-001",
    expectedRepositoryRevision: 2,
    profileRef: { id: "life-simulation", version: "1.0.0" },
  });

  await assert.rejects(
    handler(harness, "saveDraft")({
      gameId: "game-001",
      openingSessionId: "os-host-001",
      // The current revision is 3 after Profile selection; this is stale.
      expectedRepositoryRevision: 2,
      expectedDraftRevision: null,
      draft: { draftId: "draft-001" },
    }),
    error => error?.code === "REPOSITORY_REVISION_CONFLICT",
  );
});

test("browser client projector must return lossless JSON", async () => {
  const host = {
    handlers: new Map(),
    handle(name, handler) {
      this.handlers.set(name, handler);
      return () => this.handlers.delete(name);
    },
  };
  const lifecycleService = {
    async getState() {
      return { repositoryRevision: 0, openingSession: null, draft: null, resolvedSnapshot: null };
    },
    async selectProfile() {
      throw new Error("SHOULD_NOT_RUN");
    },
    async saveDraft() {
      throw new Error("SHOULD_NOT_RUN");
    },
  };
  registerOpeningSessionHostHandlers({
    ctx: { tavern: host },
    lifecycleService,
    projectClientState: () => ({ lost: undefined }),
  });
  await assert.rejects(
    host.handlers.get(OPENING_SESSION_HOST_METHODS.read)({ gameId: "game-001" }),
    error => error?.code === "OPENING_SESSION_CLIENT_PROJECTION_INVALID",
  );
});

test("Host RPC uses the built-in Stage 1 allowlist when no custom projector is supplied", async () => {
  const harness = createHarness();
  harness.dispose();

  const dispose = registerOpeningSessionHostHandlers({
    ctx: { tavern: harness.tavern },
    lifecycleService: harness.lifecycleService,
  });
  await harness.createContainer();
  const result = await handler(harness, "read")({ gameId: "game-001" });

  assert.equal(result.gameId, "game-001");
  assert.equal(result.openingSession.openingSessionId, "os-host-001");
  assert.equal(result.openingSession.status, "container_preparing");
  assert.deepEqual(result.openingSession.eligibleProfiles, [
    { id: "life-simulation", version: "1.0.0" },
  ]);
  assert.equal("compatibilitySnapshot" in result.openingSession, false);
  assert.equal("runtimeLink" in result.openingSession, false);
  assert.equal("resolvedSnapshot" in result, false);
  assert.equal("initializationAttempt" in result, false);
  dispose();
});

test("partial host handler registration is rolled back when a later method conflicts", () => {
  const handlers = new Map();
  const host = {
    handle(name, handler) {
      if (handlers.has(name)) throw new Error("duplicate handler: " + name);
      handlers.set(name, handler);
      return () => handlers.delete(name);
    },
  };
  const conflict = OPENING_SESSION_HOST_METHODS.selectProfile;
  handlers.set(conflict, () => "existing");
  const lifecycleService = {
    async getState() { return { repositoryRevision: 0, openingSession: null, draft: null, resolvedSnapshot: null }; },
    async selectProfile() { return null; },
    async saveDraft() { return null; },
  };

  assert.throws(
    () => registerOpeningSessionHostHandlers({
      ctx: { tavern: host },
      lifecycleService,
      projectClientState: () => ({}),
    }),
    /duplicate handler/,
  );
  assert.deepEqual([...handlers.keys()], [conflict]);
});

test("handler disposers unregister all methods and cleanup is idempotent", () => {
  const harness = createHarness();
  assert.equal(harness.tavern.handlers.size, 3);
  harness.dispose();
  harness.dispose();
  assert.equal(harness.tavern.handlers.size, 0);
});
