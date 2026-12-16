import test from "node:test";
import assert from "node:assert/strict";

import { createOpeningSessionLifecycleService } from "../src/services/opening-session-lifecycle-service.mjs";
import { createOpeningSessionRepository } from "../src/storage/opening-session-repository.mjs";
import { registerOpeningSessionHostHandlers } from "../src/services/opening-session-host-handlers.mjs";
import { createOpeningSessionContainerRegistrationAdvanceAdapter } from "../src/services/game-mode-container-registration-advance-adapter.mjs";
import { createOpeningSessionStage1Controller } from "../src/client/opening-session-stage1-controller.mjs";

function clone(value) {
  return value === null ? null : structuredClone(value);
}

function createHarness({
  projectedGameId = "game-001",
  prepareInitialization,
  initializationAdvance,
  materialCatalogReader,
} = {}) {
  let stored = null;
  let saveCalls = 0;
  const handlers = new Map();
  const tavern = {
    handle(name, handler) {
      if (handlers.has(name)) throw new Error("DUPLICATE_HANDLER");
      handlers.set(name, handler);
      return () => handlers.delete(name);
    },
    async readGameData({ gameId }) {
      assert.equal(gameId, "game-001");
      return clone(stored);
    },
    async saveGameData({ gameId, data }) {
      assert.equal(gameId, "game-001");
      stored = clone(data);
      saveCalls += 1;
    },
  };
  const repository = createOpeningSessionRepository({ tavern });
  const lifecycleService = createOpeningSessionLifecycleService({
    repository,
    idFactory: () => "os-client-001",
    clock: () => 100,
  });
  const hostMethods = registerOpeningSessionHostHandlers({
    ctx: { tavern },
    lifecycleService,
    materialCatalogReader,
    prepareInitialization,
    projectClientState: ({ operation, gameId, state }) => ({
      operation,
      gameId: projectedGameId,
      repositoryRevision: state.repositoryRevision,
      openingSession: state.openingSession ? {
        openingSessionId: state.openingSession.openingSessionId,
        status: state.openingSession.status,
        eligibleProfiles: state.openingSession.eligibleProfiles,
        profileRef: state.openingSession.profileRef,
        draftRef: state.openingSession.draftRef,
      } : null,
      draft: state.draft ? clone(state.draft) : null,
    }),
  });
  const callHost = async (method, input) => {
    const handler = handlers.get(method);
    if (!handler) throw new Error("HOST_METHOD_NOT_FOUND");
    return handler(input);
  };
  let currentGameModeState = null;
  const registrationAdvance = createOpeningSessionContainerRegistrationAdvanceAdapter({
    lifecycleService,
  });
  const advanceCalls = [];
  const advance = async input => {
    advanceCalls.push(clone(input));
    if (input?.kind !== "register-opening-session") {
      if (typeof initializationAdvance === "function") {
        return initializationAdvance(input);
      }
      throw new Error("INITIALIZATION_ADVANCE_NOT_CONFIGURED");
    }
    const result = await registrationAdvance({
      gameId: "game-001",
      state: currentGameModeState,
      input,
    });
    return Boolean(result?.state);
  };
  const controller = createOpeningSessionStage1Controller({ callHost, advance });

  async function createContainer() {
    const result = await lifecycleService.createContainerSession({
      gameId: "game-001",
      expectedRepositoryRevision: 0,
      targetCard: { cardId: "card-001", path: "cards/card-001" },
      targetCardRevision: "r1",
      targetFingerprint: "sha256:" + "a".repeat(64),
      eligibleProfiles: [
        { id: "life-simulation", version: "1.0.0" },
        { id: "story-sandbox", version: "2.0.0" },
      ],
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
    currentGameModeState = {
      openingSessionId: result.state.openingSession.openingSessionId,
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    };
    return currentGameModeState;
  }

  return {
    controller,
    lifecycleService,
    repository,
    createContainer,
    get advanceCalls() { return clone(advanceCalls); },
    get saveCalls() { return saveCalls; },
    dispose: hostMethods,
  };
}

test("initialize completes the post-create registration handshake, then reads editing Session", async () => {
  const h = createHarness();
  const gameModeState = await h.createContainer();

  const state = await h.controller.initialize({ gameId: "game-001", gameModeState });

  assert.equal(state.openingSession.status, "editing");
  assert.equal(state.openingSession.openingSessionId, gameModeState.openingSessionId);
  assert.equal(state.repositoryRevision, 2);
  assert.deepEqual(h.advanceCalls, [{
    kind: "register-opening-session",
    schemaVersion: 1,
  }]);
});

test("reopening an already registered Session does not append another GameMode handshake", async () => {
  const h = createHarness();
  const gameModeState = await h.createContainer();
  await h.controller.initialize({ gameId: "game-001", gameModeState });

  const reopened = await h.controller.initialize({ gameId: "game-001", gameModeState });

  assert.equal(reopened.openingSession.status, "editing");
  assert.equal(h.advanceCalls.length, 1);
  assert.equal(h.saveCalls, 2);
});

test("initialize refuses a GameMode projection that is not opening_pending", async () => {
  const h = createHarness();
  await assert.rejects(
    h.controller.initialize({
      gameId: "game-001",
      gameModeState: {
        openingSessionId: "os-client-001",
        lifecycle: { phase: "playable" },
      },
    }),
    error => error?.code === "OPENING_SESSION_GAME_MODE_STATE_INVALID",
  );
});

test("readPlayableState reads the matching persisted Opening Session from a playable projection", async () => {
  const h = createHarness();
  const container = await h.createContainer();

  const state = await h.controller.readPlayableState({
    gameId: "game-001",
    gameModeState: {
      openingSessionId: container.openingSessionId,
      lifecycle: { phase: "playable" },
    },
  });

  assert.equal(state.openingSession.openingSessionId, container.openingSessionId);
  assert.equal(state.openingSession.status, "container_preparing");
});

test("readPlayableState refuses to inspect a non-playable GameMode projection", async () => {
  const h = createHarness();
  const container = await h.createContainer();

  await assert.rejects(
    h.controller.readPlayableState({
      gameId: "game-001",
      gameModeState: container,
    }),
    error => error?.code === "OPENING_SESSION_GAME_MODE_STATE_INVALID",
  );
});

test("initialize rejects a Host projection whose gameId does not match the active game", async () => {
  const h = createHarness({ projectedGameId: "another-game" });
  const gameModeState = await h.createContainer();

  await assert.rejects(
    h.controller.initialize({ gameId: "game-001", gameModeState }),
    error => error?.code === "OPENING_SESSION_CLIENT_STATE_INVALID",
  );
  assert.equal(h.advanceCalls.length, 0);
});

test("selectProfile sends the current Repository revision and updates the controller state", async () => {
  const h = createHarness();
  const gameModeState = await h.createContainer();
  await h.controller.initialize({ gameId: "game-001", gameModeState });

  const state = await h.controller.selectProfile({
    id: "life-simulation",
    version: "1.0.0",
  });

  assert.equal(state.repositoryRevision, 3);
  assert.deepEqual(state.openingSession.profileRef, {
    id: "life-simulation",
    version: "1.0.0",
  });
  assert.equal(h.controller.getState().repositoryRevision, 3);
});

test("selectProfile rejects a Profile outside the exact compatible candidates before Host RPC", async () => {
  const h = createHarness();
  const gameModeState = await h.createContainer();
  await h.controller.initialize({ gameId: "game-001", gameModeState });
  const before = h.saveCalls;

  await assert.rejects(
    h.controller.selectProfile({ id: "life-simulation", version: "9.0.0" }),
    error => error?.code === "PROFILE_NOT_ELIGIBLE",
  );
  assert.equal(h.saveCalls, before);
});

test("saveDraft binds the selected Profile and advances Repository/Draft revisions", async () => {
  const h = createHarness();
  const gameModeState = await h.createContainer();
  await h.controller.initialize({ gameId: "game-001", gameModeState });
  await h.controller.selectProfile({ id: "life-simulation", version: "1.0.0" });

  const first = await h.controller.saveDraft({
    draft: {
      draftId: "draft-001",
      modules: { identity: { label: "Player" } },
    },
  });
  assert.equal(first.repositoryRevision, 4);
  assert.equal(first.draft.revision, 1);
  assert.deepEqual(first.draft.profileRef, { id: "life-simulation", version: "1.0.0" });

  const second = await h.controller.saveDraft({
    draft: {
      draftId: "draft-001",
      modules: { identity: { label: "Updated" } },
    },
  });
  assert.equal(second.repositoryRevision, 5);
  assert.equal(second.draft.revision, 2);
  assert.equal(second.draft.modules.identity.label, "Updated");
});

test("saveDraft refuses a conflicting Profile binding before Host RPC", async () => {
  const h = createHarness();
  const gameModeState = await h.createContainer();
  await h.controller.initialize({ gameId: "game-001", gameModeState });
  await h.controller.selectProfile({ id: "life-simulation", version: "1.0.0" });
  const before = h.saveCalls;

  await assert.rejects(
    h.controller.saveDraft({
      draft: {
        draftId: "draft-001",
        profileRef: { id: "story-sandbox", version: "2.0.0" },
      },
    }),
    error => error?.code === "DRAFT_PROFILE_MISMATCH",
  );
  assert.equal(h.saveCalls, before);
});

test("material catalog methods use the active game and return only bounded host projections", async () => {
  const calls = [];
  const h = createHarness({
    materialCatalogReader: {
      async listMaterials(input) {
        calls.push(["listMaterials", structuredClone(input)]);
        return {
          schemaVersion: 1,
          gameId: input.gameId,
          targetCard: { cardId: "card-001", name: "Card" },
          targetCardRevision: 1,
          openings: [],
          worldbooks: [{
            sourceId: "source:001",
            kind: "card",
            path: "cards/card-001",
            name: "Card Book",
          }],
          defaultSourceIds: ["source:001"],
          diagnostics: [],
        };
      },
      async readMaterialSource(input) {
        calls.push(["readMaterialSource", structuredClone(input)]);
        return {
          schemaVersion: 1,
          gameId: input.gameId,
          targetCardRevision: 1,
          source: {
            sourceId: input.sourceId,
            kind: "card",
            path: "cards/card-001",
            name: "Card Book",
          },
          entries: [{
            entryId: "entry:001",
            title: "Opening rule",
            preview: "Bounded preview",
          }],
          returnedEntryCount: 1,
          totalEntryCount: 1,
          truncated: false,
          diagnostics: [],
        };
      },
    },
  });
  const gameModeState = await h.createContainer();
  await h.controller.initialize({ gameId: "game-001", gameModeState });

  const catalog = await h.controller.listMaterials();
  const source = await h.controller.readMaterialSource("source:001");

  assert.equal(catalog.worldbooks[0].name, "Card Book");
  assert.equal(source.entries[0].preview, "Bounded preview");
  assert.deepEqual(calls, [
    ["listMaterials", { gameId: "game-001" }],
    ["readMaterialSource", {
      gameId: "game-001",
      sourceId: "source:001",
    }],
  ]);
});

test("material source identity returned by Host must match the requested source", async () => {
  const h = createHarness({
    materialCatalogReader: {
      async listMaterials(input) {
        return {
          schemaVersion: 1,
          gameId: input.gameId,
          targetCard: { cardId: "card-001" },
          targetCardRevision: 1,
          openings: [],
          worldbooks: [],
          defaultSourceIds: [],
          diagnostics: [],
        };
      },
      async readMaterialSource(input) {
        return {
          schemaVersion: 1,
          gameId: input.gameId,
          targetCardRevision: 1,
          source: { sourceId: "source:forged" },
          entries: [],
        };
      },
    },
  });
  const gameModeState = await h.createContainer();
  await h.controller.initialize({ gameId: "game-001", gameModeState });

  await assert.rejects(
    h.controller.readMaterialSource("source:001"),
    error => error?.code === "OPENING_MATERIAL_SOURCE_INVALID",
  );
});

test("startInitialization prepares and advances only the exact Initialization Request", async () => {
  let preparedInput;
  const request = {
    kind: "initialize-opening-session",
    schemaVersion: 1,
    openingSessionId: "os-client-001",
    initializationRequestId: "init-client-001",
    gameModeActionId: "action-client-001",
    resolvedSnapshotId: "snapshot-client-001",
    resolvedRevision: 1,
    draftId: "draft-001",
    draftRevision: 1,
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "a".repeat(64),
  };
  const h = createHarness({
    async prepareInitialization(input) {
      preparedInput = input;
      return {
        state: await h.lifecycleService.getState({ gameId: "game-001" }),
        request,
      };
    },
    initializationAdvance(input) {
      return input.kind === "initialize-opening-session";
    },
  });
  const gameModeState = await h.createContainer();
  await h.controller.initialize({ gameId: "game-001", gameModeState });
  await h.controller.selectProfile({
    id: "life-simulation",
    version: "1.0.0",
  });
  await h.controller.saveDraft({
    draft: { draftId: "draft-001" },
  });

  const result = await h.controller.startInitialization();
  assert.equal(result.accepted, true);
  assert.equal(Object.hasOwn(result, "reconciled"), false);
  assert.deepEqual(preparedInput, {
    gameId: "game-001",
    openingSessionId: "os-client-001",
    expectedRepositoryRevision: 4,
  });
  assert.deepEqual(h.advanceCalls.slice(-1), [request]);
});

test("reconcileInitialization is a separate advance after playable is visible", async () => {
  const reconcileRequest = {
    kind: "reconcile-opening-session",
    schemaVersion: 1,
  };
  const h = createHarness({
    initializationAdvance(input) {
      return input.kind === "reconcile-opening-session";
    },
  });

  assert.equal(await h.controller.reconcileInitialization(), true);
  assert.deepEqual(h.advanceCalls, [reconcileRequest]);
});

test("reconcileInitialization rejects a host callback that does not accept success", async () => {
  const h = createHarness({
    initializationAdvance() {
      return false;
    },
  });

  await assert.rejects(
    h.controller.reconcileInitialization(),
    error => error?.code === "INITIALIZATION_RECONCILIATION_REJECTED",
  );
});

test("stale browser Repository revision fails instead of overwriting another writer", async () => {
  const h = createHarness();
  const gameModeState = await h.createContainer();
  await h.controller.initialize({ gameId: "game-001", gameModeState });
  await h.controller.selectProfile({ id: "life-simulation", version: "1.0.0" });
  await h.repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 3,
    expectedOpeningSessionId: "os-client-001",
    change(current) {
      current.openingSession.updatedAt = 200;
    },
  });

  await assert.rejects(
    h.controller.saveDraft({ draft: { draftId: "draft-001" } }),
    error => error?.code === "REPOSITORY_REVISION_CONFLICT",
  );
});

test("Host action returning false does not present an unregistered Session as editable", async () => {
  const calls = [];
  const controller = createOpeningSessionStage1Controller({
    async callHost(method) {
      calls.push(method);
      return {
        gameId: "game-001",
        repositoryRevision: 1,
        openingSession: {
          openingSessionId: "os-001",
          status: "container_preparing",
          eligibleProfiles: [],
          profileRef: null,
        },
        draft: null,
      };
    },
    async advance() { return false; },
  });

  await assert.rejects(
    controller.initialize({
      gameId: "game-001",
      gameModeState: {
        openingSessionId: "os-001",
        lifecycle: { phase: "opening_pending" },
      },
    }),
    error => error?.code === "OPENING_SESSION_REGISTRATION_FAILED",
  );
  assert.equal(calls.length, 1);
});

test("controller getState returns a detached snapshot", async () => {
  const h = createHarness();
  const gameModeState = await h.createContainer();
  await h.controller.initialize({ gameId: "game-001", gameModeState });
  const first = h.controller.getState();
  first.openingSession.status = "tampered";
  assert.equal(h.controller.getState().openingSession.status, "editing");
});
