import test from "node:test";
import assert from "node:assert/strict";

import { createOpeningWorkspaceController } from "../src/client/opening-workspace-controller.mjs";
import { registerOpeningWorkspaceView } from "../src/client/opening-workspace-view.mjs";
import { OPENING_WORKSPACE_HOST_METHODS } from "../src/contracts/opening-workspace-host-methods.mjs";

function clientState({
  revision = 1,
  draftRevision = null,
  selected = true,
  status = "editing",
  resolved = null,
  receipt = null,
} = {}) {
  return {
    schemaVersion: 1,
    gameId: "game-1",
    repositoryRevision: revision,
    binding: { state: "current", reason: null },
    openingSession: {
      openingSessionId: "session-1",
      status,
      targetCard: { cardId: "card-1", name: "Card" },
      targetCardRevision: 1,
      profileRef: selected ? { id: "arrival", version: "1.0.0" } : null,
      draftRef: draftRevision === null ? null : { draftId: "draft-1", revision: draftRevision },
      createdAt: 1,
      updatedAt: 1,
    },
    profiles: [{
      id: "arrival",
      version: "1.0.0",
      title: "抵达",
      intro: "",
      sourceSelection: "optional",
      fieldCount: 1,
    }],
    selectedProfile: selected ? {
      id: "arrival",
      version: "1.0.0",
      title: "抵达",
      sourceSelection: "optional",
      modules: { required: [], optional: [] },
      fields: [{ key: "player_name", type: "name", label: "称呼" }],
      initialConditions: {},
    } : null,
    modules: [],
    draft: draftRevision === null ? null : {
      draftId: "draft-1",
      revision: draftRevision,
      profileRef: { id: "arrival", version: "1.0.0" },
      values: { player_name: "A" },
      selectedOptionalModules: [],
      enabledModules: [],
      modules: {},
      initialConditions: {},
      sources: [],
      updatedAt: 1,
    },
    resolved,
    receipt,
  };
}

test("controller reads, selects a Profile, and saves a Draft through narrow host methods", async () => {
  const calls = [];
  let state = clientState({ selected: false });
  const callHost = async (method, input) => {
    calls.push({ method, input });
    if (method === OPENING_WORKSPACE_HOST_METHODS.read) return state;
    if (method === OPENING_WORKSPACE_HOST_METHODS.selectProfile) {
      state = clientState();
      return state;
    }
    if (method === OPENING_WORKSPACE_HOST_METHODS.saveDraft) {
      state = clientState({ revision: 3, draftRevision: 1 });
      return state;
    }
    throw new Error("unexpected method");
  };
  const controller = createOpeningWorkspaceController({ callHost });
  const initial = await controller.initialize({
    gameId: "game-1",
    gameModeState: {
      openingSessionId: "session-1",
      lifecycle: { phase: "opening_pending" },
    },
  });
  assert.equal(initial.openingSession.status, "editing");
  const selected = await controller.selectProfile({
    id: "arrival",
    version: "1.0.0",
  });
  assert.equal(selected.selectedProfile.id, "arrival");
  const saved = await controller.saveDraft({
    draftId: "draft-1",
    values: { player_name: "A" },
    sources: [{
      sourceId: "source:world-1",
      entryIds: ["sha256:entry-1"],
    }],
  });
  assert.equal(saved.draft.revision, 1);
  assert.deepEqual(calls[2].input.draft.sources, [{
    sourceId: "source:world-1",
    entryIds: ["sha256:entry-1"],
  }]);
  assert.deepEqual(
    calls.map(call => call.method),
    [
      OPENING_WORKSPACE_HOST_METHODS.read,
      OPENING_WORKSPACE_HOST_METHODS.selectProfile,
      OPENING_WORKSPACE_HOST_METHODS.saveDraft,
    ],
  );
});

test("controller exposes validated material catalog and source reads", async () => {
  const calls = [];
  const catalog = {
    schemaVersion: 1,
    gameId: "game-1",
    targetCard: { cardId: "card-1", name: "Card" },
    targetCardRevision: 1,
    openings: [],
    worldbooks: [{
      sourceId: "source:world-1",
      kind: "standalone",
      name: "World",
      globalEnabled: true,
      entryCount: 1,
      enabledCount: 1,
      updatedAt: 1,
    }],
    defaultSourceIds: [],
    diagnostics: [],
  };
  const source = {
    schemaVersion: 1,
    gameId: "game-1",
    targetCardRevision: 1,
    source: catalog.worldbooks[0],
    entries: [{
      entryId: "sha256:entry-1",
      title: "Entry",
      preview: "Preview",
    }],
    returnedEntryCount: 1,
    totalEntryCount: 1,
    truncated: false,
    diagnostics: [],
  };
  const controller = createOpeningWorkspaceController({
    callHost: async (method, input) => {
      calls.push({ method, input });
      if (method === OPENING_WORKSPACE_HOST_METHODS.read) return clientState();
      if (method === OPENING_WORKSPACE_HOST_METHODS.listMaterials) return catalog;
      if (method === OPENING_WORKSPACE_HOST_METHODS.readMaterial) return source;
      throw new Error("unexpected method");
    },
  });
  await controller.initialize({
    gameId: "game-1",
    gameModeState: {
      openingSessionId: "session-1",
      lifecycle: { phase: "opening_pending" },
    },
  });

  const listed = await controller.listMaterials();
  const read = await controller.readMaterial("source:world-1");

  assert.equal(listed.worldbooks[0].name, "World");
  assert.equal(read.entries[0].title, "Entry");
  assert.deepEqual(calls.slice(1), [{
    method: OPENING_WORKSPACE_HOST_METHODS.listMaterials,
    input: { gameId: "game-1" },
  }, {
    method: OPENING_WORKSPACE_HOST_METHODS.readMaterial,
    input: { gameId: "game-1", sourceId: "source:world-1" },
  }]);
  await assert.rejects(
    controller.readMaterial(""),
    error => error.code === "OPENING_MATERIAL_SOURCE_ID_INVALID",
  );
});

test("controller rejects malformed material host projections", async () => {
  const controller = createOpeningWorkspaceController({
    callHost: async method => {
      if (method === OPENING_WORKSPACE_HOST_METHODS.read) return clientState();
      if (method === OPENING_WORKSPACE_HOST_METHODS.listMaterials) {
        return { schemaVersion: 1, gameId: "game-1", worldbooks: null };
      }
      if (method === OPENING_WORKSPACE_HOST_METHODS.readMaterial) {
        return {
          schemaVersion: 1,
          gameId: "game-1",
          source: { sourceId: "source:other" },
          entries: [],
        };
      }
      throw new Error("unexpected method");
    },
  });
  await controller.initialize({
    gameId: "game-1",
    gameModeState: {
      openingSessionId: "session-1",
      lifecycle: { phase: "opening_pending" },
    },
  });
  await assert.rejects(
    controller.listMaterials(),
    error => error.code === "OPENING_MATERIAL_CATALOG_INVALID",
  );
  await assert.rejects(
    controller.readMaterial("source:world-1"),
    error => error.code === "OPENING_MATERIAL_SOURCE_INVALID",
  );
});

test("controller freezes and consumes through server-owned revisions", async () => {
  const calls = [];
  let state = clientState({ draftRevision: 1 });
  const receipt = {
    schemaVersion: 1,
    phase: "opening_ready",
    openingSessionId: "session-1",
    consumerRequestId: "request-1",
    snapshotId: "snapshot-1",
    resolvedRevision: 1,
    resolvedDigest: "sha256:" + "1".repeat(64),
    target: { cardId: "card-1", cardRevision: 1 },
    profile: { id: "arrival", version: "1.0.0" },
    consumer: { id: "flyleaf.opening-consumer", version: 1 },
    enabledModules: ["world-state"],
    readyStateDigest: "sha256:" + "2".repeat(64),
    consumedAt: 100,
  };
  const controller = createOpeningWorkspaceController({
    callHost: async (method, input) => {
      calls.push({ method, input });
      if (method === OPENING_WORKSPACE_HOST_METHODS.read) return state;
      if (method === OPENING_WORKSPACE_HOST_METHODS.freeze) {
        state = clientState({
          revision: 4,
          draftRevision: 1,
          status: "frozen",
          resolved: {
            snapshotId: "snapshot-1",
            resolvedRevision: 1,
            resolvedDigest: receipt.resolvedDigest,
            status: "frozen",
          },
        });
        return state;
      }
      if (method === OPENING_WORKSPACE_HOST_METHODS.consume) {
        state = clientState({
          revision: 5,
          draftRevision: 1,
          status: "ready",
          resolved: {
            snapshotId: "snapshot-1",
            resolvedRevision: 1,
            resolvedDigest: receipt.resolvedDigest,
            status: "frozen",
          },
          receipt,
        });
        return state;
      }
      throw new Error("unexpected method");
    },
  });
  await controller.initialize({
    gameId: "game-1",
    gameModeState: {
      openingSessionId: "session-1",
      lifecycle: { phase: "opening_pending" },
    },
  });

  const frozen = await controller.freeze();
  const ready = await controller.consume();

  assert.equal(frozen.openingSession.status, "frozen");
  assert.equal(ready.openingSession.status, "ready");
  assert.deepEqual(ready.receipt, receipt);
  assert.deepEqual(
    calls.slice(1).map(call => call.input),
    [{
      gameId: "game-1",
      openingSessionId: "session-1",
      expectedRepositoryRevision: 1,
    }, {
      gameId: "game-1",
      openingSessionId: "session-1",
      expectedRepositoryRevision: 4,
    }],
  );
});

test("controller refuses writes when the Session is stale", async () => {
  const state = clientState();
  state.binding = { state: "stale", reason: "CARD_REVISION_CHANGED" };
  const controller = createOpeningWorkspaceController({
    callHost: async () => state,
  });
  await controller.initialize({
    gameId: "game-1",
    gameModeState: {
      openingSessionId: "session-1",
      lifecycle: { phase: "opening_pending" },
    },
  });
  await assert.rejects(
    controller.saveDraft({ draftId: "draft-1", values: {} }),
    error => error.code === "OPENING_SESSION_STALE",
  );
});

test("view registers one generic GameMode renderer", () => {
  let descriptor;
  const React = {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(value) { return [value, () => {}]; },
    useEffect() {},
    useRef(value) { return { current: value }; },
  };
  const dispose = registerOpeningWorkspaceView({
    tavernUi: {
      callHost() {},
      registerGameModeView(value) {
        descriptor = value;
        return () => { descriptor = null; };
      },
    },
    React,
    gameModeName: "opening",
  });
  assert.equal(descriptor.name, "opening");
  assert.equal(descriptor.presentation, "page");
  const view = descriptor.render({
    gameId: "game-1",
    data: {
      openingSessionId: "session-1",
      lifecycle: { phase: "opening_pending" },
    },
  });
  assert.equal(typeof view.type, "function");
  dispose();
  assert.equal(descriptor, null);
});

test("view retries once when the host has not observed the newly linked provider", async () => {
  let descriptor;
  const effects = [];
  let resumeCalls = 0;
  const React = {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(value) { return [value, () => {}]; },
    useEffect(effect) { effects.push(effect); },
    useRef(value) { return { current: value }; },
  };
  const dispose = registerOpeningWorkspaceView({
    tavernUi: {
      callHost() {
        return clientState();
      },
      registerGameModeView(value) {
        descriptor = value;
        return () => { descriptor = null; };
      },
    },
    React,
    gameModeName: "opening",
  });
  const view = descriptor.render({
    gameId: "game-1",
    data: {
      openingSessionId: "session-1",
      lifecycle: { phase: "opening_pending" },
    },
    error: "玩法插件未加载，请恢复原插件",
    resume() {
      resumeCalls += 1;
    },
  });

  view.type(view.props);
  effects[0]();
  await Promise.resolve();
  assert.equal(resumeCalls, 1);
  effects[0]();
  await Promise.resolve();
  assert.equal(resumeCalls, 1);
  dispose();
});

test("view rejects a host without the GameMode view API", () => {
  assert.throws(
    () => registerOpeningWorkspaceView({
      tavernUi: { callHost() {} },
      React: { createElement() {} },
    }),
    /registerGameModeView/,
  );
});
