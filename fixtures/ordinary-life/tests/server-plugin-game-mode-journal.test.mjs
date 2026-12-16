import test from "node:test";
import assert from "node:assert/strict";

import {
  createV3ServerPlugin,
} from "../../../packages/flyleaf-workbench/src/server-plugin.mjs";
import {
  createAdapterCapabilityRegistry,
} from "../../../packages/flyleaf-workbench/src/services/adapter-capability-registry.mjs";
import {
  OPENING_SESSION_HOST_METHODS,
} from "../../../packages/flyleaf-workbench/src/contracts/opening-session-host-methods.mjs";
import {
  advanceOrdinaryLifeState,
} from "../profile/playable-engine.mjs";
import {
  projectOrdinaryLifePlayableState,
} from "../profile/playable-projector.mjs";

const GAME_ID = "game-001";
const PROVIDER_KEY = "owner:life-simulation";

function clone(value) {
  return structuredClone(value);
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
      modules: ["world-state", "character-state"],
    }],
  };
}

function createLifecycleService() {
  const stored = {
    repositoryRevision: 0,
    openingSession: null,
    draft: null,
    resolvedSnapshot: null,
  };
  return {
    stored,
    async getState() {
      return clone(stored);
    },
    async createContainerSession(input) {
      if (stored.openingSession) {
        return { reused: true, state: clone(stored) };
      }
      if (input.expectedRepositoryRevision !== stored.repositoryRevision) {
        throw new Error("stale repository revision");
      }
      stored.repositoryRevision += 1;
      stored.openingSession = {
        openingSessionId: "os-001",
        status: "container_preparing",
        runtimeLink: { gameId: GAME_ID },
      };
      return { reused: false, state: clone(stored) };
    },
    async markContainerRegistered(input) {
      if (input.expectedRepositoryRevision !== stored.repositoryRevision
        || input.gameId !== GAME_ID
        || input.openingSessionId !== "os-001") {
        throw new Error("stale or mismatched container evidence");
      }
      if (stored.openingSession.status === "editing") {
        return { registered: false, state: clone(stored) };
      }
      stored.repositoryRevision += 1;
      stored.openingSession.status = "editing";
      return { registered: true, state: clone(stored) };
    },
    async markInitializationSucceeded() {
      throw new Error("not used in container journal test");
    },
    async selectProfile() {},
    async saveDraft() {},
  };
}

function createFixture() {
  const handles = new Map();
  const documents = new Map();
  let descriptor;
  let active = true;
  const tavern = {
    capabilities: { gameMode: 1 },
    handle(name, handler) {
      handles.set(name, handler);
      return () => handles.delete(name);
    },
    gameMode(value) {
      descriptor = value;
      return () => {
        active = false;
        descriptor = undefined;
      };
    },
  };
  const lifecycleService = createLifecycleService();
  const adapterRegistry = createAdapterCapabilityRegistry();
  const plugin = createV3ServerPlugin({
    gameModeName: "life-simulation",
    gameModeTitle: "Life Simulation",
    gameModeVersion: 1,
    providerKey: PROVIDER_KEY,
    manifest: manifest(),
    tavern,
    repository: { async read() { return null; } },
    lifecycleService,
    resolveCreationContext: async () => ({
      targetCard: { cardId: "card-001" },
      targetCardRevision: "r1",
      eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
      compatibilitySnapshot: {},
      runtimeLink: { gameId: GAME_ID, providerKey: PROVIDER_KEY, gameModeVersion: 1 },
    }),
    resolveTargetContext: async () => ({}),
    resolveFrozenConfiguration: async () => ({ configuration: {}, digest: "sha256:" + "a".repeat(64) }),
    prepareInitialization: async () => {
      throw new Error("not used in journal test");
    },
    runtimeBuilderRegistry: {
      async buildRuntimeState() { throw new Error("not used in journal test"); },
      async readCommittedRuntimeEntityRegistry() { throw new Error("not used in journal test"); },
    },
    advancePlayableState: advanceOrdinaryLifeState,
    projectPlayableState: projectOrdinaryLifePlayableState,
    adapterRegistry,
  });
  const dispose = plugin.apply();

  const host = {
    handles,
    documents,
    lifecycleService,
    adapterRegistry,
    get descriptor() { return descriptor; },
    get active() { return active; },
    dispose,
    view({ sessionId = GAME_ID } = {}) {
      const doc = documents.get(sessionId);
      if (!doc) return null;
      if (!descriptor || !active) throw new Error("GameMode provider is not registered");
      const state = clone(doc.frames[doc.cursor].state);
      return {
        key: doc.key,
        revision: doc.revision,
        cursor: doc.cursor,
        length: doc.frames.length,
        data: descriptor.project({ state }),
      };
    },
    seedCurrentState(state, { sessionId = GAME_ID } = {}) {
      const doc = documents.get(sessionId);
      if (!doc) throw new Error("seed requires an existing journal");
      doc.frames[doc.cursor].state = clone(state);
      documents.set(sessionId, doc);
      return host.view({ sessionId });
    },
    async execute({ op, sessionId = GAME_ID, input = null, actionId, revision }) {
      if (!descriptor || !active) throw new Error("GameMode provider is not registered");
      const previous = documents.get(sessionId);
      if (previous && actionId && previous.frames.some(frame => frame.actionId === actionId)) {
        return host.view({ sessionId });
      }
      if (previous && revision !== previous.revision) {
        throw new Error("玩法状态已变化，请刷新后重试");
      }
      if (!previous && op !== "create") throw new Error("请先创建玩法");
      if (previous && op === "create") throw new Error("本局已有玩法");

      const doc = previous ? clone(previous) : {
        key: PROVIDER_KEY,
        version: 1,
        revision: 0,
        cursor: -1,
        frames: [],
      };
      const candidate = await descriptor[op]({
        gameId: sessionId,
        signal: new AbortController().signal,
        input: clone(input),
        state: previous ? clone(previous.frames[previous.cursor].state) : null,
      });
      const state = clone(candidate.state);
      const events = clone(candidate.events ?? []);
      if (!Array.isArray(events)) throw new Error("events must be an array");
      doc.frames.push({ actionId: actionId ?? "host-generated-" + doc.frames.length, state, events });
      doc.cursor += 1;

      // DSH validates the public projection before it writes the new frame.
      descriptor.project({ state: clone(state) });
      doc.revision += 1;
      documents.set(sessionId, doc);
      return host.view({ sessionId });
    },
  };
  return host;
}

test("server assembly commits a journal through the registered GameMode callbacks", async () => {
  const host = createFixture();
  assert.deepEqual([...host.handles.keys()], [
    OPENING_SESSION_HOST_METHODS.read,
    OPENING_SESSION_HOST_METHODS.selectProfile,
    OPENING_SESSION_HOST_METHODS.saveDraft,
    OPENING_SESSION_HOST_METHODS.prepareInitialization,
  ]);
  assert.equal(host.view(), null);

  const created = await host.execute({
    op: "create",
    actionId: "journal-create-1",
    input: { requestedMode: "life-simulation" },
  });
  assert.deepEqual(created, {
    key: PROVIDER_KEY,
    revision: 1,
    cursor: 0,
    length: 1,
    data: { openingSessionId: "os-001", lifecycle: { phase: "opening_pending" } },
  });

  const registered = await host.execute({
    op: "advance",
    actionId: "journal-register-1",
    revision: created.revision,
    input: { kind: "register-opening-session", schemaVersion: 1 },
  });
  assert.equal(registered.revision, 2);
  assert.equal(registered.cursor, 1);
  assert.equal(registered.length, 2);
  assert.deepEqual(registered.data, { openingSessionId: "os-001", lifecycle: { phase: "opening_pending" } });
  assert.equal(host.lifecycleService.stored.openingSession.status, "editing");

  const duplicate = await host.execute({
    op: "advance",
    actionId: "journal-register-1",
    revision: created.revision,
    input: { kind: "untrusted-retry" },
  });
  assert.deepEqual(duplicate, registered);

  await assert.rejects(
    host.execute({
      op: "advance",
      revision: created.revision,
      input: { kind: "untrusted-stale-write" },
    }),
    /玩法状态已变化/,
  );
  assert.equal(host.documents.get(GAME_ID).revision, 2);
  assert.equal(host.documents.get(GAME_ID).frames.length, 2);

  host.dispose();
  assert.equal(host.active, false);
  assert.equal(host.documents.get(GAME_ID).revision, 2);
});

test("the host journal commits repeated ordinary-life actions and deduplicates actionId", async () => {
  const host = createFixture();
  const created = await host.execute({
    op: "create",
    actionId: "life-create-1",
    input: { requestedMode: "life-simulation" },
  });
  const registered = await host.execute({
    op: "advance",
    actionId: "life-register-1",
    revision: created.revision,
    input: { kind: "register-opening-session", schemaVersion: 1 },
  });
  const seeded = host.seedCurrentState({
    openingSessionId: "os-001",
    lifecycle: { phase: "playable" },
    initializationReceipt: {
      schemaVersion: 1,
      phase: "playable",
      openingSessionId: "os-001",
      target: {
        cardId: "card-001",
        cardRevision: "r1",
      },
      provider: {
        providerKey: PROVIDER_KEY,
        gameModeVersion: 1,
        adapterContract: {
          id: "flyleaf.runtime-adapter",
          version: 1,
        },
      },
      profile: { id: "ordinary-life", version: "1.0.0" },
      initialization: {
        initializationRequestId: "init-ordinary-001",
        gameModeActionId: "action-init-ordinary-001",
        resolvedSnapshotId: "snapshot-ordinary-001",
        resolvedRevision: 1,
        draftId: "draft-ordinary-001",
        draftRevision: 1,
        resolverVersion: 1,
        resolvedDigest: "sha256:" + "a".repeat(64),
      },
      enabledModules: [
        "character-identity",
        "key-relationship",
        "living-situation",
      ],
      entityBindings: [{
        localId: "player-character",
        runtimeEntityId: "ordinary-life.player-character",
        kind: "person",
      }, {
        localId: "key-relationship",
        runtimeEntityId: "ordinary-life.key-relationship",
        kind: "person",
      }],
      initializedAt: 1,
    },
    runtime: {
      schemaVersion: 1,
      ordinaryLife: {
        day: 1,
        slot: "morning",
        location: "旧城区合租房",
        energy: 6,
        maxEnergy: 10,
        money: 80,
        debt: 0,
        dailyWage: 40,
        dailyCost: 25,
        relationship: {
          entityId: "ordinary-life.key-relationship",
          displayName: "周宁",
          label: "多年朋友",
          closeness: 56,
          strain: 3,
          lastContactDay: 0,
        },
        lastEvent: null,
      },
      entities: {
        "player-character": {
          id: "ordinary-life.player-character",
          kind: "person",
          data: {
            displayName: "林岚",
            occupation: "书店店员",
          },
        },
        "key-relationship": {
          id: "ordinary-life.key-relationship",
          kind: "person",
          data: {
            displayName: "周宁",
            relationship: "多年朋友",
          },
        },
      },
    },
  });
  assert.equal(seeded.revision, registered.revision);

  const worked = await host.execute({
    op: "advance",
    actionId: "life-work-1",
    revision: seeded.revision,
    input: {
      kind: "ordinary-life-action",
      schemaVersion: 1,
      action: "work",
    },
  });
  assert.equal(worked.revision, 3);
  assert.equal(worked.cursor, 2);
  assert.equal(worked.length, 3);
  assert.equal(worked.data.resources.energy, 4);
  assert.equal(worked.data.resources.money, 120);
  assert.equal(worked.data.scene.slot, "afternoon");
  assert.equal(worked.data.lastEvent.action, "work");

  const duplicate = await host.execute({
    op: "advance",
    actionId: "life-work-1",
    revision: seeded.revision,
    input: {
      kind: "ordinary-life-action",
      schemaVersion: 1,
      action: "connect",
    },
  });
  assert.deepEqual(duplicate, worked);
  assert.equal(host.documents.get(GAME_ID).revision, 3);
  assert.equal(host.documents.get(GAME_ID).frames.length, 3);
  host.dispose();
});
