import test from "node:test";
import assert from "node:assert/strict";

import {
  createOpeningSetupGate,
  openingSetupSettingsHandlerName,
} from "../src/services/opening-setup-gate.mjs";
import {
  createTargetCapabilityRegistry,
} from "../src/services/target-capability-registry.mjs";
import {
  OPENING_HANDOFF_FIELDS,
} from "../src/services/opening-engine-handoff.mjs";

const PLUGIN_NAME = "flyleaf-workbench";
const HANDLER = openingSetupSettingsHandlerName(PLUGIN_NAME);
const STUDIO_HANDLER = PLUGIN_NAME + "/studio";
const SCENE_RUNTIME_HANDLER = PLUGIN_NAME + "/scene-runtime";
const SUPPORTED_CARD = {
  cardId: "cards/program-card.json",
  name: "Program Card",
  fileName: "program-card.json",
  imageUrl: "",
  linked: false,
  available: true,
  supported: true,
  openingSetupState: "unlinked",
  status: "unlinked",
  revision: 1,
  error: null,
};
const LINKED_CARD = {
  ...SUPPORTED_CARD,
  linked: true,
  openingSetupState: "ready",
  status: "ready",
};

async function selectPublishedRelease(studio, cardId, published) {
  return studio({
    op: "select-binding",
    cardId,
    expectedRevision: published.record.revision,
    releaseId: published.release.releaseId,
  });
}

function expectedSnapshot({
  openingSetupEnabled,
  active,
  persisted,
  error = null,
  cards = [SUPPORTED_CARD],
}) {
  return {
    openingSetupEnabled,
    active,
    persisted,
    error,
    cards,
    cardsError: null,
    studioAvailable: true,
    studioError: null,
    runtimeAvailable: true,
    runtimeError: null,
  };
}

function createHarness({
  data = null,
  updatePluginData = true,
  gameModeHandoff = null,
  gameIds = ["game-001"],
} = {}) {
  let stored = data === null ? null : structuredClone(data);
  const gameData = new Map();
  const supportedGameIds = new Set(gameIds);
  let cardRevision = 1;
  const handlers = new Map();
  let featureStarts = 0;
  let featureStops = 0;
  let lastStartArgs = null;
  const gameRemovedHandlers = new Set();
  const tavern = {
    async readPluginData() {
      return stored === null ? null : structuredClone(stored);
    },
    async savePluginData({ data: next }) {
      stored = structuredClone(next);
    },
    async listCards() {
      return [{
        id: "cards/program-card.json",
        name: "Program Card",
        fileName: "program-card.json",
        imageUrl: "",
      }];
    },
    async cardRevision() {
      return cardRevision;
    },
    async readCardRaw() {
      return {
        data: {
          name: "Program Card",
          extensions: {
            flyleaf_workbench: {
              schemaVersion: 1,
              kind: "program-driven-card",
            },
          },
        },
      };
    },
    async getGameCardId({ gameId }) {
      return supportedGameIds.has(gameId)
        ? "cards/program-card.json"
        : null;
    },
    async readGameData({ gameId }) {
      return gameData.has(gameId) ? structuredClone(gameData.get(gameId)) : null;
    },
    async saveGameData({ gameId, data: next }) {
      gameData.set(gameId, structuredClone(next));
    },
    async runTask() {
      return { text: "继续叙事" };
    },
    handle(name, handler) {
      handlers.set(name, handler);
      return () => handlers.delete(name);
    },
    onGameRemoved(handler) {
      gameRemovedHandlers.add(handler);
      return () => gameRemovedHandlers.delete(handler);
    },
  };
  if (updatePluginData) {
    tavern.updatePluginData = async update => {
      stored = structuredClone(await update(stored === null ? null : structuredClone(stored)));
      return stored;
    };
  }
  if (gameModeHandoff !== null) {
    tavern.capabilities = { gameModeHandoff: 1 };
    tavern.gameModeHandoff = gameModeHandoff;
  }
  return {
    tavern,
    handlers,
    get stored() { return stored === null ? null : structuredClone(stored); },
    get gameData() { return gameData; },
    setCardRevision(value) { cardRevision = value; },
    get featureStarts() { return featureStarts; },
    get featureStops() { return featureStops; },
    get lastStartArgs() { return lastStartArgs; },
    async emitGameRemoved(gameId) {
      for (const handler of gameRemovedHandlers) {
        await handler({ gameId });
      }
      await new Promise(resolve => setImmediate(resolve));
    },
    startFeature(args) {
      featureStarts += 1;
      lastStartArgs = args;
      return () => { featureStops += 1; };
    },
  };
}

test("disabled opening setup keeps its settings endpoint and starts no gameplay runtime", async () => {
  const harness = createHarness();
  const effects = [];
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const dispose = await gate.apply({
    effect(callback, label) {
      effects.push({ dispose: callback(), label });
    },
  });

  assert.equal(typeof dispose, "function");
  assert.deepEqual(
    [...harness.handlers.keys()],
    [SCENE_RUNTIME_HANDLER, HANDLER, STUDIO_HANDLER],
  );
  assert.equal(harness.featureStarts, 0);
  assert.deepEqual(
    await harness.handlers.get(HANDLER)({ op: "get" }),
    expectedSnapshot({
      openingSetupEnabled: false,
      active: false,
      persisted: false,
    }),
  );
  assert.equal(effects.length, 1);
  assert.equal(effects[0].label, PLUGIN_NAME + ": opening setup gate");

  effects[0].dispose();
  assert.equal(harness.handlers.size, 0);
});

test("enabling without a linked card persists the switch without registering gameplay", async () => {
  const harness = createHarness({
    data: {
      openingSetupVersion: 2,
      futureSetting: "kept",
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);

  assert.deepEqual(await settings({
    op: "set",
    openingSetupEnabled: true,
  }), expectedSnapshot({
    openingSetupEnabled: true,
    active: false,
    persisted: true,
  }));
  assert.equal(harness.featureStarts, 0);
  assert.equal(harness.featureStops, 0);
  assert.deepEqual(harness.stored, {
    openingSetupVersion: 2,
    futureSetting: "kept",
    openingSetupEnabled: true,
    openingSetupCardLinks: [],
  });

  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  assert.equal(harness.featureStarts, 1);
  assert.deepEqual(await settings({ op: "get" }), expectedSnapshot({
    openingSetupEnabled: true,
    active: true,
    persisted: true,
    cards: [LINKED_CARD],
  }));

  assert.deepEqual(await settings({
    op: "set",
    openingSetupEnabled: false,
  }), expectedSnapshot({
    openingSetupEnabled: false,
    active: false,
    persisted: true,
    cards: [LINKED_CARD],
  }));
  assert.equal(harness.featureStops, 1);
  assert.equal(harness.stored.openingSetupEnabled, false);
  assert.equal(harness.stored.futureSetting, "kept");
});

test("a persisted enabled preference starts gameplay only when a card is linked", async () => {
  const harness = createHarness({
    data: {
      openingSetupEnabled: true,
      openingSetupCardLinks: [{
        cardId: SUPPORTED_CARD.cardId,
        name: SUPPORTED_CARD.name,
        revision: 1,
      }],
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});

  assert.equal(harness.featureStarts, 1);
  assert.deepEqual(await harness.handlers.get(HANDLER)({ op: "get" }), expectedSnapshot({
    openingSetupEnabled: true,
    active: true,
    persisted: true,
    cards: [LINKED_CARD],
  }));
});

test("a persisted enabled switch with no linked cards leaves gameplay unregistered", async () => {
  const harness = createHarness({
    data: { openingSetupEnabled: true },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});

  assert.equal(harness.featureStarts, 0);
  assert.deepEqual(await harness.handlers.get(HANDLER)({ op: "get" }), expectedSnapshot({
    openingSetupEnabled: true,
    active: false,
    persisted: true,
  }));
});

test("a stored-on runtime failure leaves the settings page available to turn it off", async () => {
  const harness = createHarness({
    data: {
      openingSetupEnabled: true,
      openingSetupCardLinks: [{
        cardId: SUPPORTED_CARD.cardId,
        name: SUPPORTED_CARD.name,
        revision: 1,
      }],
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    logger: { warn() {} },
    startFeature() {
      throw Object.assign(new Error("Runtime dependencies are incomplete"), {
        code: "RUNTIME_PACK_MISSING",
      });
    },
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  assert.deepEqual(await settings({ op: "get" }), expectedSnapshot({
    openingSetupEnabled: true,
    active: false,
    persisted: true,
    cards: [LINKED_CARD],
    error: {
      code: "RUNTIME_PACK_MISSING",
      message: "Runtime dependencies are incomplete",
    },
  }));

  assert.deepEqual(await settings({
    op: "set",
    openingSetupEnabled: false,
  }), expectedSnapshot({
    openingSetupEnabled: false,
    active: false,
    persisted: true,
    cards: [LINKED_CARD],
  }));
  assert.equal(harness.stored.openingSetupEnabled, false);
});

test("invalid settings input and invalid stored values are rejected", async () => {
  const harness = createHarness();
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);

  await assert.rejects(
    settings({ op: "set", openingSetupEnabled: "true" }),
    error => error?.code === "OPENING_SETUP_SETTING_INVALID",
  );
  await assert.rejects(
    settings({ op: "remove" }),
    error => error?.code === "OPENING_SETUP_SETTING_OPERATION_INVALID",
  );
  assert.equal(harness.featureStarts, 0);

  const invalid = createHarness({
    data: { openingSetupEnabled: "true" },
  });
  await assert.rejects(
    createOpeningSetupGate({
      tavern: invalid.tavern,
      pluginName: PLUGIN_NAME,
      startFeature: invalid.startFeature,
    }).apply({}),
    error => error?.code === "OPENING_SETUP_STORAGE_INVALID",
  );
  assert.equal(invalid.handlers.size, 0);
});

test("older storage without updatePluginData still writes a complete preference object", async () => {
  const harness = createHarness({
    data: { futureSetting: 7 },
    updatePluginData: false,
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  await harness.handlers.get(HANDLER)({
    op: "set",
    openingSetupEnabled: true,
  });

  assert.deepEqual(harness.stored, {
    futureSetting: 7,
    openingSetupVersion: 2,
    openingSetupEnabled: true,
    openingSetupCardLinks: [],
  });
});

test("linking and unlinking a supported card changes only the plugin preference", async () => {
  const harness = createHarness();
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);

  const linked = await settings({
    op: "linkCard",
    cardId: SUPPORTED_CARD.cardId,
  });
  assert.equal(linked.cards[0].linked, true);
  assert.deepEqual(harness.stored.openingSetupCardLinks, [{
    cardId: SUPPORTED_CARD.cardId,
    name: SUPPORTED_CARD.name,
    revision: 1,
  }]);
  assert.equal(harness.featureStarts, 0);

  const unlinked = await settings({
    op: "unlinkCard",
    cardId: SUPPORTED_CARD.cardId,
  });
  assert.equal(unlinked.cards[0].linked, false);
  assert.deepEqual(harness.stored.openingSetupCardLinks, []);
});

test("a stale game hint cannot fail a successful card relink", async () => {
  const harness = createHarness();
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  harness.tavern.getGameCardId = async () => {
    throw new Error("这一局不存在或不是游玩对话");
  };
  const settings = harness.handlers.get(HANDLER);
  const linked = await settings({
    op: "linkCard",
    cardId: SUPPORTED_CARD.cardId,
    gameId: "stale-game",
  });

  assert.equal(linked.cards[0].linked, true);
  assert.deepEqual(harness.stored.openingSetupCardLinks, [{
    cardId: SUPPORTED_CARD.cardId,
    name: SUPPORTED_CARD.name,
    revision: 1,
  }]);
});

test("unlinking the current card retains game data and exposes one dismissible reminder", async () => {
  const harness = createHarness({
    data: {
      openingSetupEnabled: true,
      openingSetupCardLinks: [{
        cardId: SUPPORTED_CARD.cardId,
        name: SUPPORTED_CARD.name,
        revision: 1,
      }],
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);

  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  const beforeUnlink = structuredClone(harness.gameData.get("game-001"));
  await settings({
    op: "unlinkCard",
    cardId: SUPPORTED_CARD.cardId,
    gameId: "game-001",
  });

  assert.deepEqual(harness.stored.openingSetupCardLinks, []);
  assert.deepEqual(
    harness.gameData.get("game-001").openingDecision,
    beforeUnlink.openingDecision,
  );
  const reminder = await settings({
    op: "readUnlinkReminder",
    gameId: "game-001",
  });
  assert.equal(reminder.cardId, SUPPORTED_CARD.cardId);
  assert.equal(reminder.cardName, SUPPORTED_CARD.name);
  assert.equal(reminder.phase, "draft");
  assert.equal(reminder.dismissedAt, null);

  const dismissed = await settings({
    op: "dismissUnlinkReminder",
    gameId: "game-001",
  });
  assert.ok(Number.isSafeInteger(dismissed.dismissedAt));
  assert.equal(await settings({
    op: "readUnlinkReminder",
    gameId: "game-001",
  }), null);

  await settings({
    op: "linkCard",
    cardId: SUPPORTED_CARD.cardId,
    gameId: "game-001",
  });
  assert.equal(harness.gameData.get("game-001").unlinkReminder, null);
  assert.deepEqual(
    harness.gameData.get("game-001").openingDecision,
    beforeUnlink.openingDecision,
  );
});

test("current-card lookup exposes gameplay only for a linked ready card", async () => {
  const harness = createHarness({
    data: {
      openingSetupEnabled: true,
      openingSetupCardLinks: [{
        cardId: SUPPORTED_CARD.cardId,
        name: SUPPORTED_CARD.name,
        revision: 1,
      }],
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);

  assert.deepEqual(await settings({
    op: "currentCard",
    gameId: "game-001",
  }), {
    gameId: "game-001",
    cardId: SUPPORTED_CARD.cardId,
    linked: true,
    openingSetupState: "ready",
    supported: true,
  });

  await settings({
    op: "unlinkCard",
    cardId: SUPPORTED_CARD.cardId,
  });
  assert.deepEqual(await settings({
    op: "currentCard",
    gameId: "game-001",
  }), {
    gameId: "game-001",
    cardId: SUPPORTED_CARD.cardId,
    linked: false,
    openingSetupState: "unlinked",
    supported: true,
  });
});

test("current-card lookup fails closed for another or missing card", async () => {
  const harness = createHarness({
    data: {
      openingSetupEnabled: true,
      openingSetupCardLinks: [{
        cardId: SUPPORTED_CARD.cardId,
        name: SUPPORTED_CARD.name,
        revision: 1,
      }],
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);

  assert.deepEqual(await settings({
    op: "currentCard",
    gameId: "game-without-card",
  }), {
    gameId: "game-without-card",
    cardId: null,
    linked: false,
    openingSetupState: "missing",
    supported: false,
  });
  await assert.rejects(
    settings({ op: "currentCard", gameId: "" }),
    error => error?.code === "OPENING_SETUP_GAME_ID_INVALID",
  );
});

test("ordinary imported cards can be linked without an opening capability marker", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    data: { name: "Plain card", extensions: {} },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});

  const linked = await harness.handlers.get(HANDLER)({
    op: "linkCard",
    cardId: SUPPORTED_CARD.cardId,
  });
  assert.equal(linked.cards[0].linked, true);
  assert.equal(linked.cards[0].openingSetupState, "ready");
  assert.deepEqual(harness.stored.openingSetupCardLinks, [{
    cardId: SUPPORTED_CARD.cardId,
    name: "Program Card",
    revision: 1,
  }]);
});

test("opening mode is persisted per game and native opt-out hides this game only", async () => {
  const harness = createHarness({
    data: {
      openingSetupEnabled: true,
      openingSetupCardLinks: [{
        cardId: SUPPORTED_CARD.cardId,
        name: SUPPORTED_CARD.name,
        revision: 1,
      }],
    },
  });
  harness.tavern.getGameCardId = async ({ gameId }) =>
    gameId === "game-001" || gameId === "game-002"
      ? SUPPORTED_CARD.cardId
      : null;
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);

  const before = await settings({ op: "openingEntry", gameId: "game-001" });
  assert.equal(before.entryVisible, true);
  assert.equal(before.entryState, "choose");
  assert.equal(before.decision, null);
  assert.deepEqual(before.modeOptions.map(option => [option.mode, option.available]), [
    ["native", true],
    ["scene", true],
    ["sandbox", false],
  ]);

  const optedOut = await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "native",
  });
  assert.equal(optedOut.entryVisible, false);
  assert.equal(optedOut.entryState, "native-opt-out");
  assert.equal(optedOut.decision.mode, "native");
  assert.equal(optedOut.decision.status, "native-opt-out");
  assert.equal(optedOut.decision.cardId, SUPPORTED_CARD.cardId);
  assert.equal(optedOut.decision.cardRevision, 1);

  await assert.rejects(
    settings({ op: "selectOpeningMode", gameId: "game-001", mode: "scene" }),
    error => error?.code === "OPENING_DECISION_FINAL",
  );

  const otherGame = await settings({ op: "openingEntry", gameId: "game-002" });
  assert.equal(otherGame.entryVisible, true);
  assert.equal(otherGame.entryState, "choose");
  assert.equal(otherGame.decision, null);

  const reopened = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await reopened.apply({});
  const afterRestart = await harness.handlers.get(HANDLER)({
    op: "openingEntry",
    gameId: "game-001",
  });
  assert.equal(afterRestart.entryState, "native-opt-out");
  assert.equal(afterRestart.entryVisible, false);
});

test("scene and sandbox decisions keep a resumable draft, sandbox remains gated", async () => {
  const harness = createHarness({
    data: {
      openingSetupEnabled: true,
      openingSetupCardLinks: [{
        cardId: SUPPORTED_CARD.cardId,
        name: SUPPORTED_CARD.name,
        revision: 1,
      }],
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);

  const scene = await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  assert.equal(scene.entryVisible, true);
  assert.equal(scene.entryState, "resume");
  assert.equal(scene.decision.mode, "scene");
  assert.equal(scene.decision.status, "draft");

  await assert.rejects(
    settings({ op: "selectOpeningMode", gameId: "game-001", mode: "sandbox" }),
    error => error?.code === "OPENING_SETUP_SANDBOX_UNAVAILABLE",
  );

  const stored = structuredClone(harness.gameData.get("game-001"));
  assert.equal(stored.openingDecision.mode, "scene");
  assert.equal(stored.openingSession, null);
  assert.equal(stored.draft, null);

  harness.setCardRevision(2);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  const stale = await settings({ op: "openingEntry", gameId: "game-001" });
  assert.equal(stale.entryVisible, true);
  assert.equal(stale.entryState, "choose");
  assert.equal(stale.decision, null);
  assert.equal(stale.decisionStale, true);

  const refreshed = await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  assert.equal(refreshed.decisionStale, false);
  assert.equal(refreshed.decision.cardRevision, 2);
});

test("a linked ordinary card can run bounded Page 2 analysis", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        description: "当代小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "清晨，旅店刚刚开门。",
        extensions: {},
      },
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });

  const analysis = await settings({
    op: "analyzeOpening",
    gameId: "game-001",
  });
  assert.equal(analysis.schemaVersion, 1);
  assert.equal(analysis.card.name, "Plain Story");
  assert.equal(analysis.styleProfile.worldBases[0].id, "realistic");
  assert.equal(analysis.sourceScope.selectedSources.length, 0);
  assert.equal(analysis.capabilityHypothesis.sandbox.status, "unsupported");

  const entry = await settings({
    op: "openingEntry",
    gameId: "game-001",
  });
  assert.equal(entry.analysisAvailable, true);
});

test("Page 3 v2 starting package saves the common core through narrow RPC", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        description: "海边小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "清晨，旅店刚刚开门。",
        extensions: {},
      },
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  const analysis = await analyzeBoundOpening(settings);

  const empty = await settings({
    op: "readStartingPackageDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(empty.draft, null);
  assert.equal(empty.source, "empty");

  const saved = await settings({
    op: "saveStartingPackageDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: null,
    core: sceneValues(),
  });
  assert.equal(saved.draft.schemaVersion, 3);
  assert.equal(saved.draft.revision, 1);
  assert.equal(saved.draft.target, null);
  assert.deepEqual(saved.draft.modules, []);
  assert.equal(saved.draft.core.scene.location, "海边旅店");
  assert.equal(
    saved.draft.provenance.fields["core.scene.location"].suggestedBy,
    "player",
  );
  assert.equal(saved.capabilities.status, "core-only");
  assert.equal(saved.staleReason, null);

  const reopened = await settings({
    op: "readStartingPackageDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(reopened.source, "v2");
  assert.equal(reopened.draft.revision, 1);
  assert.equal(reopened.draft.core.protagonist.displayName, "林");
  assert.equal(reopened.capabilities.status, "core-only");

  const targets = await settings({
    op: "readStartingPackageTargets",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(targets.capabilities.status, "core-only");
  assert.deepEqual(targets.capabilities.candidates, []);

  await assert.rejects(
    settings({
      op: "saveStartingPackageDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      expectedRevision: 1,
      core: sceneValues(),
      target: {
        cardId: SUPPORTED_CARD.cardId,
      },
    }),
    error => error?.code === "STARTING_PACKAGE_TARGET_SERVER_OWNED",
  );
  await assert.rejects(
    settings({
      op: "saveStartingPackageDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      expectedRevision: 1,
      core: sceneValues(),
      modules: [{
        moduleId: "party",
      }],
    }),
    error => error?.code === "STARTING_PACKAGE_SCENE_MODULES_NOT_ALLOWED",
  );
  await assert.rejects(
    settings({
      op: "saveStartingPackageDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      expectedRevision: null,
      core: sceneValues(),
    }),
    error => error?.code === "STARTING_PACKAGE_REVISION_CONFLICT",
  );
  await assert.rejects(
    settings({
      op: "readStartingPackageDraft",
      gameId: "game-001",
      analysisId: "analysis:stale",
      selectedSourceIds: [],
    }),
    error => error?.code === "OPENING_SETUP_STARTING_PACKAGE_STALE",
  );
});

test("Page 3 reads a saved scene draft through the current schema", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        description: "海边小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "清晨，旅店刚刚开门。",
        extensions: {},
      },
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  const analysis = await analyzeBoundOpening(settings);
  await settings({
    op: "saveSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: null,
    values: sceneValues(),
  });

  const migrated = await settings({
    op: "readStartingPackageDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(migrated.source, "sceneDraft-v1");
  assert.equal(migrated.draft.revision, 1);
  assert.equal(migrated.draft.core.scene.location, "海边旅店");
  assert.deepEqual(migrated.draft.modules, []);
  assert.equal(
    (await settings({
      op: "readSceneDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
    })).draft.schemaVersion,
    2,
  );
});

test("B1 reads active Release defaults without writing back to Studio", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        description: "海边小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "清晨，旅店刚刚开门。",
        extensions: {},
      },
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const studio = harness.handlers.get(STUDIO_HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  const analysis = await analyzeBoundOpening(settings);

  let stored = await studio({
    op: "generate",
    cardId: SUPPORTED_CARD.cardId,
  });
  stored = await studio({
    op: "save",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: stored.record.revision,
    body: {
      defaultTemplate: {
        protagonist: { identity: "默认旅人" },
        scene: {
          location: "默认旅店",
          time: "清晨",
          situation: "默认情境",
        },
      },
      stateVariables: stored.record.model.model.stateVariables,
      allowedActions: stored.record.model.model.allowedActions,
      minimumRules: stored.record.model.model.minimumRules,
      limitations: stored.record.model.model.limitations,
      requiredConfirmations: stored.record.model.model.requiredConfirmations,
    },
  });
  const built = await studio({
    op: "build",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: stored.record.revision,
  });
  const published = await studio({
    op: "publish",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  await selectPublishedRelease(studio, SUPPORTED_CARD.cardId, published);
  const studioBefore = JSON.stringify(
    harness.stored.programStudioV1.cards[SUPPORTED_CARD.cardId],
  );

  const context = await settings({
    op: "readSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(
    context.programDefaults.release.releaseId,
    published.release.releaseId,
  );
  assert.deepEqual(
    context.programDefaults.values.protagonist,
    { identity: "默认旅人" },
  );
  assert.deepEqual(context.programDefaults.values.scene, {
    location: "默认旅店",
    time: "清晨",
    situation: "默认情境",
  });

  await settings({
    op: "saveSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: null,
    values: sceneValues({
      protagonist: { displayName: "林", identity: "这一局自己的身份" },
    }),
  });
  assert.equal(
    JSON.stringify(harness.stored.programStudioV1.cards[SUPPORTED_CARD.cardId]),
    studioBefore,
  );
});

test("9C scene Runtime handoff uses the active Release, preserves opening data, and resumes after restart", async () => {
  const harness = createHarness();
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const dispose = await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const studio = harness.handlers.get(STUDIO_HANDLER);
  const runtime = harness.handlers.get(SCENE_RUNTIME_HANDLER);
  const analysis = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues(),
  );

  const generated = await studio({
    op: "generate",
    cardId: SUPPORTED_CARD.cardId,
  });
  const built = await studio({
    op: "build",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: generated.record.revision,
  });
  const published = await studio({
    op: "publish",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  const bound = await selectPublishedRelease(
    studio,
    SUPPORTED_CARD.cardId,
    published,
  );
  assert.equal(bound.record.binding.status, "active");

  await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });
  assert.equal(
    harness.gameData.get("game-001").programRuntime.programSession.status,
    "frozen",
  );
  assert.equal(
    harness.gameData.get("game-001").programRuntime.programSession.releaseRef
      .releaseId,
    published.release.releaseId,
  );
  const handoff = await settings({
    op: "readOpeningHandoff",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(handoff.status, "ready");
  assert.equal(handoff.adapter.adapterId, "flyleaf.scene-runtime");

  const consumed = await settings({
    op: "handoffOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(consumed.status, "consumed");
  assert.equal(consumed.receipt.engine.gameMode, "scene-runtime");

  const initial = await runtime({
    op: "sceneRuntime.read",
    gameId: "game-001",
  });
  assert.equal(initial.available, true);
  assert.equal(initial.session.revision, 1);
  assert.equal(initial.session.release.releaseId, published.release.releaseId);
  assert.equal(initial.session.scene.scene.location, "海边旅店");

  const advanced = await runtime({
    op: "sceneRuntime.advance",
    gameId: "game-001",
    expectedRevision: 1,
    action: "推门进去",
  });
  assert.equal(advanced.session.revision, 2);
  assert.equal(advanced.session.variables.scene.turn, 1);
  assert.equal(advanced.session.turns[0].narrative, "继续叙事");

  const stored = harness.gameData.get("game-001");
  assert.equal(stored.openingDecision.mode, "scene");
  assert.ok(stored.frozenOpening);
  assert.ok(stored.openingHandoff);
  assert.equal(stored.programRuntime.sceneRuntime.revision, 2);

  dispose();
  const restartedGate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await restartedGate.apply({});
  const resumed = await harness.handlers.get(SCENE_RUNTIME_HANDLER)({
    op: "sceneRuntime.read",
    gameId: "game-001",
  });
  assert.equal(resumed.available, true);
  assert.equal(resumed.session.revision, 2);
  assert.equal(resumed.session.variables.scene.turn, 1);
  assert.equal(resumed.session.turns[0].narrative, "继续叙事");
});

function createHostGameModeHandoffTarget({
  mode = "supported",
  pluginId = "third-party-target",
  gameMode = "life-sim",
  version = 2,
} = {}) {
  const engine = { pluginId, gameMode, version };
  const gameModeKey = pluginId + ":" + gameMode;
  const adapter = { contractVersion: 1 };
  const calls = {
    resolve: [],
    initialize: [],
    readback: [],
    reserve: [],
    release: [],
  };
  const documents = new Map();
  let activeHolds = 0;
  let readbackFails = false;

  function proof(gameId) {
    const document = documents.get(gameId);
    return {
      accepted: true,
      gameModeKey,
      engine: { ...engine },
      adapter: { ...adapter },
      snapshotDigest: document.snapshotDigest,
      stateDigest: document.stateDigest,
      revision: 1,
      currentRevision: 1,
      slotIds: [...OPENING_HANDOFF_FIELDS],
      unsupportedFields: [],
    };
  }

  return {
    service: {
      async resolve(input) {
        calls.resolve.push(structuredClone(input));
        if (mode === "missing-target") {
          return {
            supported: false,
            reason: "NO_GAME_MODE",
            gameModeKey,
            engine: null,
            adapter: null,
          };
        }
        if (mode === "unsupported" || mode === "own-opening") {
          return {
            supported: false,
            reason: "HANDOFF_UNSUPPORTED",
            gameModeKey,
            engine: { ...engine },
            adapter: null,
          };
        }
        return {
          supported: true,
          reason: null,
          gameModeKey,
          engine: { ...engine },
          adapter: { ...adapter },
        };
      },
      async initialize(input) {
        calls.initialize.push(structuredClone(input));
        const existing = documents.get(input.gameId);
        if (existing) {
          assert.equal(input.snapshot.snapshotDigest, existing.snapshotDigest);
        } else {
          documents.set(input.gameId, {
            snapshotDigest: input.snapshot.snapshotDigest,
            stateDigest: input.snapshot.snapshotDigest,
            requestId: input.requestId,
          });
        }
        return proof(input.gameId);
      },
      async readback(input) {
        calls.readback.push(structuredClone(input));
        if (readbackFails) {
          throw new Error("target GameMode is temporarily unavailable");
        }
        const document = documents.get(input.gameId);
        assert.ok(document);
        assert.equal(input.gameModeKey, gameModeKey);
        assert.equal(input.snapshotDigest, document.snapshotDigest);
        return proof(input.gameId);
      },
      reserve({ gameId }) {
        calls.reserve.push(gameId);
        activeHolds += 1;
        let active = true;
        return () => {
          if (!active) return;
          active = false;
          calls.release.push(gameId);
          activeHolds -= 1;
        };
      },
    },
    calls,
    get activeHolds() { return activeHolds; },
    get document() {
      const last = [...documents.values()].at(-1);
      return last ? structuredClone(last) : null;
    },
    get documents() {
      return [...documents.values()].map(item => structuredClone(item));
    },
    setReadbackFails(value) {
      readbackFails = value === true;
    },
  };
}

test("9D host GameMode handoff maps resolve/initialize/readback into a third-party receipt", async () => {
  const target = createHostGameModeHandoffTarget();
  const harness = createHarness({ gameModeHandoff: target.service });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const dispose = await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const studio = harness.handlers.get(STUDIO_HANDLER);
  const runtime = harness.handlers.get(SCENE_RUNTIME_HANDLER);
  const analysis = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues(),
  );
  assert.equal(target.activeHolds, 1);

  const generated = await studio({
    op: "generate",
    cardId: SUPPORTED_CARD.cardId,
  });
  const built = await studio({
    op: "build",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: generated.record.revision,
  });
  const published = await studio({
    op: "publish",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  const bound = await selectPublishedRelease(
    studio,
    SUPPORTED_CARD.cardId,
    published,
  );
  assert.equal(bound.record.binding.status, "active");
  await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });

  const argumentsForHandoff = {
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  };
  const ready = await settings({
    op: "readOpeningHandoff",
    ...argumentsForHandoff,
  });
  assert.equal(ready.status, "ready");
  assert.equal(ready.hostHandoffAvailable, true);
  assert.equal(ready.adapter.adapterId, "tavern.game-mode-handoff");
  assert.ok(ready.availableAdapters.some(adapter =>
    adapter.adapterId === "tavern.game-mode-handoff"));
  assert.ok(ready.availableAdapters.some(adapter =>
    adapter.adapterId === "flyleaf.scene-runtime"));

  const consumed = await settings({
    op: "handoffOpeningSetup",
    ...argumentsForHandoff,
  });
  assert.equal(consumed.status, "consumed");
  assert.equal(consumed.receipt.adapter.adapterId, "tavern.game-mode-handoff");
  assert.deepEqual(consumed.receipt.engine, {
    providerKey: "third-party-target:life-sim",
    gameMode: "life-sim",
    version: "2",
  });
  assert.deepEqual(consumed.receipt.appliedSlotIds, OPENING_HANDOFF_FIELDS);
  assert.deepEqual(consumed.receipt.unsupportedFields, []);
  assert.deepEqual(consumed.receipt.readback.hostProof, {
    protocol: "tavern-game-mode-handoff@1",
    gameModeKey: "third-party-target:life-sim",
    revision: 1,
    currentRevision: 1,
    contractVersion: 1,
  });
  assert.equal(target.calls.initialize.length, 1);
  assert.match(target.calls.initialize[0].requestId,
    /^flyleaf-handoff:[0-9a-f]{32}$/);
  assert.equal(target.calls.reserve.length, 1);
  assert.equal(target.calls.release.length, 1);
  assert.equal(target.activeHolds, 0);

  const entry = await settings({
    op: "openingEntry",
    gameId: "game-001",
  });
  assert.equal(entry.runtimeState, "host-game-mode");
  assert.equal(target.calls.reserve.length, 1);

  const ownRuntime = await runtime({
    op: "sceneRuntime.read",
    gameId: "game-001",
  });
  assert.equal(ownRuntime.available, false);

  const repeated = await settings({
    op: "handoffOpeningSetup",
    ...argumentsForHandoff,
  });
  assert.equal(repeated.status, "consumed");
  assert.equal(repeated.receipt.receiptId, consumed.receipt.receiptId);
  assert.equal(target.calls.initialize.length, 1);
  dispose();
});

test("9D host GameMode handoffs isolate two sessions on the same card", async () => {
  const target = createHostGameModeHandoffTarget();
  const harness = createHarness({
    gameModeHandoff: target.service,
    gameIds: ["game-001", "game-002"],
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const dispose = await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const studio = harness.handlers.get(STUDIO_HANDLER);
  const analysisA = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues(),
  );
  const analysisB = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues({
      protagonist: {
        displayName: "乙旅人",
        identity: "码头信使",
      },
      scene: {
        location: "南湾码头",
        time: "黄昏",
        situation: "薄雾漫过栈桥。",
      },
      cast: { present: ["阿乙"] },
      relationships: [{
        person: "阿乙",
        relation: "旧识",
      }],
    }),
    { gameId: "game-002", link: false },
  );

  const generated = await studio({
    op: "generate",
    cardId: SUPPORTED_CARD.cardId,
  });
  const built = await studio({
    op: "build",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: generated.record.revision,
  });
  const published = await studio({
    op: "publish",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  await selectPublishedRelease(studio, SUPPORTED_CARD.cardId, published);

  async function handoff(gameId, analysis) {
    const args = {
      gameId,
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      ...openingSelectionArgs(analysis),
    };
    await settings({
      op: "freezeOpeningSetup",
      ...args,
      expectedFrozenRevision: null,
    });
    return settings({
      op: "handoffOpeningSetup",
      ...args,
    });
  }

  const receiptA = await handoff("game-001", analysisA);
  const receiptB = await handoff("game-002", analysisB);
  assert.equal(receiptA.status, "consumed");
  assert.equal(receiptB.status, "consumed");
  assert.notEqual(
    receiptA.receipt.receiptId,
    receiptB.receipt.receiptId,
  );
  assert.notEqual(
    receiptA.receipt.snapshotDigest,
    receiptB.receipt.snapshotDigest,
  );
  assert.notEqual(
    receiptA.receipt.readback.stateDigest,
    receiptB.receipt.readback.stateDigest,
  );
  assert.equal(target.documents.length, 2);
  assert.notEqual(
    target.documents[0].snapshotDigest,
    target.documents[1].snapshotDigest,
  );
  assert.notEqual(
    target.calls.initialize[0].requestId,
    target.calls.initialize[1].requestId,
  );

  const storedA = harness.gameData.get("game-001").frozenOpening;
  const storedB = harness.gameData.get("game-002").frozenOpening;
  assert.equal(storedA.scene.values.scene.location, "海边旅店");
  assert.equal(storedB.scene.values.scene.location, "南湾码头");
  assert.equal(JSON.stringify(storedA).includes("南湾码头"), false);
  assert.equal(JSON.stringify(storedB).includes("海边旅店"), false);
  for (const [gameId, analysis, receiptId] of [
    ["game-001", analysisA, receiptA.receipt.receiptId],
    ["game-002", analysisB, receiptB.receipt.receiptId],
  ]) {
    const entry = await settings({ op: "openingEntry", gameId });
    assert.equal(entry.runtimeState, "host-game-mode");
    const handoffContext = await settings({
      op: "readOpeningHandoff",
      gameId,
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      ...openingSelectionArgs(analysis),
    });
    assert.equal(handoffContext.status, "consumed");
    assert.equal(handoffContext.receipt.receiptId, receiptId);
  }
  dispose();
});

test("9D missing card-declared GameMode blocks the scene-core fallback", async () => {
  const target = createHostGameModeHandoffTarget({ mode: "missing-target" });
  const harness = createHarness({ gameModeHandoff: target.service });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const dispose = await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const studio = harness.handlers.get(STUDIO_HANDLER);
  const analysis = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues(),
  );
  const generated = await studio({
    op: "generate",
    cardId: SUPPORTED_CARD.cardId,
  });
  const built = await studio({
    op: "build",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: generated.record.revision,
  });
  const published = await studio({
    op: "publish",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  await selectPublishedRelease(studio, SUPPORTED_CARD.cardId, published);
  await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });
  const args = {
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  };

  const handoff = await settings({ op: "readOpeningHandoff", ...args });
  assert.equal(handoff.status, "unavailable");
  assert.equal(handoff.receipt, null);
  assert.match(handoff.reason, /不存在或未加载/);
  assert.equal(handoff.adapter, null);
  assert.equal(target.calls.initialize.length, 0);
  await assert.rejects(
    () => settings({ op: "handoffOpeningSetup", ...args }),
    error => error?.code === "OPENING_HANDOFF_UNAVAILABLE",
  );
  dispose();
});

test("9D completed host handoff is revalidated through live host readback", async () => {
  const target = createHostGameModeHandoffTarget();
  const harness = createHarness({ gameModeHandoff: target.service });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const dispose = await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const studio = harness.handlers.get(STUDIO_HANDLER);
  const analysis = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues(),
  );
  const generated = await studio({
    op: "generate",
    cardId: SUPPORTED_CARD.cardId,
  });
  const built = await studio({
    op: "build",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: generated.record.revision,
  });
  const published = await studio({
    op: "publish",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  await selectPublishedRelease(studio, SUPPORTED_CARD.cardId, published);
  await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });
  const args = {
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  };
  const consumed = await settings({
    op: "handoffOpeningSetup",
    ...args,
  });
  assert.equal(consumed.status, "consumed");

  target.setReadbackFails(true);
  const missingEntry = await settings({
    op: "openingEntry",
    gameId: "game-001",
  });
  assert.equal(missingEntry.runtimeState, "none");
  const missingHandoff = await settings({
    op: "readOpeningHandoff",
    ...args,
  });
  assert.equal(missingHandoff.status, "unavailable");
  assert.equal(missingHandoff.receipt, null);
  assert.match(missingHandoff.reason, /无法读回/);
  await assert.rejects(
    () => settings({ op: "handoffOpeningSetup", ...args }),
    error => error?.code === "OPENING_HANDOFF_UNAVAILABLE"
      && /无法读回/.test(error.message),
  );
  assert.equal(target.calls.initialize.length, 1);

  target.setReadbackFails(false);
  const restored = await settings({
    op: "openingEntry",
    gameId: "game-001",
  });
  assert.equal(restored.runtimeState, "host-game-mode");
  const readable = await settings({
    op: "readOpeningHandoff",
    ...args,
  });
  assert.equal(readable.status, "consumed");
  assert.equal(readable.receipt.receiptId, consumed.receipt.receiptId);
  dispose();
});

test("9D disabling or unlinking releases held GameMode auto-start suppression", async () => {
  const target = createHostGameModeHandoffTarget();
  const harness = createHarness({ gameModeHandoff: target.service });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const dispose = await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({
    op: "linkCard",
    cardId: SUPPORTED_CARD.cardId,
  });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  assert.equal(target.activeHolds, 1);

  await settings({ op: "set", openingSetupEnabled: false });
  assert.equal(target.activeHolds, 0);
  assert.deepEqual(target.calls.release, ["game-001"]);

  await settings({ op: "set", openingSetupEnabled: true });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  assert.equal(target.activeHolds, 1);
  await settings({
    op: "unlinkCard",
    cardId: SUPPORTED_CARD.cardId,
    gameId: "game-001",
  });
  assert.equal(target.activeHolds, 0);
  assert.equal(target.calls.release.length, 2);
  dispose();
});

test("9D openingEntry and mode selection serialize auto-start holds", async () => {
  const target = createHostGameModeHandoffTarget();
  const harness = createHarness({ gameModeHandoff: target.service });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const dispose = await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({
    op: "linkCard",
    cardId: SUPPORTED_CARD.cardId,
  });

  let releaseRead;
  let blockFirstRead = true;
  const readGameData = harness.tavern.readGameData;
  harness.tavern.readGameData = async args => {
    if (blockFirstRead) {
      blockFirstRead = false;
      await new Promise(resolve => { releaseRead = resolve; });
    }
    return readGameData(args);
  };

  const entryPromise = settings({
    op: "openingEntry",
    gameId: "game-001",
  });
  await new Promise(resolve => setImmediate(resolve));
  const selectionPromise = settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof releaseRead, "function");
  releaseRead();

  const [entry, selected] = await Promise.all([
    entryPromise,
    selectionPromise,
  ]);
  assert.equal(entry.decision, null);
  assert.equal(selected.decision.mode, "scene");
  assert.equal(target.activeHolds, 1);
  dispose();
});

test("9D host GameMode target without handoff blocks fallback and never fabricates a receipt", async () => {
  const target = createHostGameModeHandoffTarget({ mode: "unsupported" });
  const harness = createHarness({ gameModeHandoff: target.service });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const dispose = await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const analysis = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues(),
  );
  await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });
  const args = {
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  };

  const handoff = await settings({ op: "readOpeningHandoff", ...args });
  assert.equal(handoff.status, "unavailable");
  assert.equal(handoff.receipt, null);
  assert.match(handoff.reason, /未声明 gameModeHandoff/);
  assert.equal(target.calls.initialize.length, 0);
  await assert.rejects(
    () => settings({ op: "handoffOpeningSetup", ...args }),
    error => error?.code === "OPENING_HANDOFF_UNAVAILABLE",
  );
  assert.equal(
    harness.gameData.get("game-001").openingHandoff,
    null,
  );
  dispose();
});

test("9D owner opening GameMode does not block the scene-core reference Consumer", async () => {
  const target = createHostGameModeHandoffTarget({
    mode: "own-opening",
    pluginId: PLUGIN_NAME,
    gameMode: "opening",
    version: 1,
  });
  const harness = createHarness({ gameModeHandoff: target.service });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const dispose = await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const studio = harness.handlers.get(STUDIO_HANDLER);
  const analysis = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues(),
  );
  const generated = await studio({
    op: "generate",
    cardId: SUPPORTED_CARD.cardId,
  });
  const built = await studio({
    op: "build",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: generated.record.revision,
  });
  const published = await studio({
    op: "publish",
    cardId: SUPPORTED_CARD.cardId,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  await selectPublishedRelease(studio, SUPPORTED_CARD.cardId, published);
  await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });

  const ready = await settings({
    op: "readOpeningHandoff",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(ready.status, "ready");
  assert.equal(ready.adapter.adapterId, "flyleaf.scene-runtime");
  assert.equal(target.calls.initialize.length, 0);
  dispose();
});

test("sandbox v2 resolves a target capability and saves declared modules", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        description: "海边小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "清晨，旅店刚刚开门。",
        extensions: {},
      },
    },
  });
  const registry = createTargetCapabilityRegistry({
    descriptors: [targetDescriptor()],
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    sandboxModeAvailable: true,
    targetCapabilityRegistry: registry,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "sandbox",
  });
  const analysis = await settings({
    op: "analyzeOpening",
    gameId: "game-001",
    selectedSourceIds: [],
  });

  const targets = await settings({
    op: "readStartingPackageTargets",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(targets.capabilities.status, "available");
  assert.equal(targets.capabilities.selected.adapterId, "adapter-a");
  assert.equal(
    targets.capabilities.selected.target.variableSchemaId,
    "linwei.variables",
  );
  assert.equal(targets.capabilities.selected.modules[0].moduleId, "party");

  const saved = await settings({
    op: "saveStartingPackageDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: null,
    core: sceneValues(),
    modules: [{
      moduleId: "party",
      enabled: true,
      values: {
        members: ["店主"],
      },
    }],
  });
  assert.equal(saved.draft.mode, "sandbox");
  assert.equal(saved.draft.target.adapterId, "adapter-a");
  assert.equal(saved.draft.modules[0].moduleId, "party");
  assert.equal(saved.draft.modules[0].moduleVersion, "1.0.0");
  assert.deepEqual(saved.draft.modules[0].values.members, ["店主"]);
  assert.deepEqual(saved.draft.validation.missing, []);
  assert.equal(saved.capabilities.status, "available");
  assert.equal(saved.capabilities.selected.adapterId, "adapter-a");

  const reopened = await settings({
    op: "readStartingPackageDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(reopened.draft.target.adapterId, "adapter-a");
  assert.equal(reopened.capabilities.selected.adapterId, "adapter-a");

  const incomplete = await settings({
    op: "saveStartingPackageDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: 1,
    core: sceneValues(),
    modules: [{
      moduleId: "party",
      enabled: true,
      values: {},
    }],
  });
  assert.equal(incomplete.draft.revision, 2);
  assert.equal(
    incomplete.draft.validation.missing.includes("modules.party.members"),
    true,
  );

  await assert.rejects(
    settings({
      op: "saveStartingPackageDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      expectedRevision: 2,
      core: sceneValues(),
      modules: [{
        moduleId: "inventory",
        enabled: true,
        values: {
          money: 100,
        },
      }],
    }),
    error => error?.code === "TARGET_MODULE_UNSUPPORTED",
  );
  await assert.rejects(
    settings({
      op: "saveStartingPackageDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      expectedRevision: 2,
      core: sceneValues(),
      target: {
        adapterId: "adapter-a",
      },
    }),
    error => error?.code === "STARTING_PACKAGE_TARGET_SERVER_OWNED",
  );
});

test("7E freezes a sandbox starting package and reads back target modules", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        description: "海边小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "清晨，旅店刚刚开门。",
        extensions: {},
      },
    },
  });
  const registry = createTargetCapabilityRegistry({
    descriptors: [targetDescriptor()],
  });
  const adapter = {
    adapterId: "adapter-a",
    version: "1.0.0",
    contractVersion: 1,
    async supports() {
      return { supported: true };
    },
    async initialize({ frozenOpening }) {
      assert.equal(frozenOpening.schemaVersion, 2);
      return {
        accepted: true,
        engine: {
          providerKey: "fake.provider",
          gameMode: "program-card",
          version: "2.0.0",
        },
        unsupportedFields: [],
      };
    },
    async readback({ frozenOpening }) {
      return {
        snapshotDigest: frozenOpening.snapshotDigest,
        stateDigest: "sha256:" + "8".repeat(64),
        slotIds: [
          "protagonist.displayName",
          "protagonist.identity",
          "scene.location",
          "scene.time",
          "scene.situation",
          "cast.present",
          "relationships",
          "modules.party.members",
        ],
      };
    },
  };
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    sandboxModeAvailable: true,
    targetCapabilityRegistry: registry,
    startFeature: harness.startFeature,
    engineAdapters: [adapter],
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "sandbox",
  });
  const analysis = await settings({
    op: "analyzeOpening",
    gameId: "game-001",
    selectedSourceIds: [],
  });
  await settings({
    op: "saveStartingPackageDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: null,
    core: sceneValues(),
    modules: [{
      moduleId: "party",
      enabled: true,
      values: {
        members: ["店主"],
      },
    }],
  });
  await settings({
    op: "saveOpeningDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: null,
    values: openingValues(analysis, {
      content: "清晨，旅店刚刚开门，店主正在擦杯子。",
    }),
  });

  const review = await settings({
    op: "readOpeningReview",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(review.openingMode, "sandbox");
  assert.equal(review.openingReview.schemaVersion, 2);
  assert.equal(review.openingReview.canFreeze, true);
  assert.equal(review.startingPackageDraft.target.adapterId, "adapter-a");

  const frozen = await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });
  assert.equal(frozen.frozenOpening.schemaVersion, 2);
  assert.equal(frozen.frozenOpening.target.gameMode, "program-card");
  assert.equal(frozen.frozenOpening.modules[0].values.members[0], "店主");
  assert.ok(frozen.frozenOpening.handoff.requiredFields.includes(
    "modules.party.members",
  ));
  const repeatedFreeze = await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedFrozenRevision: null,
  });
  assert.equal(
    repeatedFreeze.frozenOpening.frozenRevision,
    frozen.frozenOpening.frozenRevision,
  );
  assert.equal(
    repeatedFreeze.frozenOpening.snapshotDigest,
    frozen.frozenOpening.snapshotDigest,
  );

  const ready = await settings({
    op: "readOpeningHandoff",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(ready.status, "ready");
  const consumed = await settings({
    op: "handoffOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(consumed.status, "consumed");
  assert.equal(consumed.receipt.schemaVersion, 2);
  assert.ok(consumed.receipt.appliedFieldPaths.includes(
    "modules.party.members",
  ));
  assert.equal(consumed.receipt.target.gameMode, "program-card");
  const repeatedHandoff = await settings({
    op: "handoffOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(repeatedHandoff.receipt.receiptId, consumed.receipt.receiptId);
});

test("sandbox v2 requires an explicit adapter when multiple targets match", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        description: "海边小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "清晨，旅店刚刚开门。",
        extensions: {},
      },
    },
  });
  const registry = createTargetCapabilityRegistry({
    descriptors: [
      targetDescriptor({ adapterId: "adapter-a" }),
      targetDescriptor({
        adapterId: "adapter-b",
        variableSchemaId: "dafeiyu.variables",
        moduleId: "inventory",
        fields: [{
          path: "money",
          type: "integer",
          required: true,
          minimum: 0,
        }],
        readbackFields: ["money"],
      }),
    ],
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    sandboxModeAvailable: true,
    targetCapabilityRegistry: registry,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "sandbox",
  });
  const analysis = await settings({
    op: "analyzeOpening",
    gameId: "game-001",
    selectedSourceIds: [],
  });

  const targets = await settings({
    op: "readStartingPackageTargets",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(targets.capabilities.status, "ambiguous");
  assert.equal(targets.capabilities.candidates.length, 2);

  await assert.rejects(
    settings({
      op: "saveStartingPackageDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      expectedRevision: null,
      core: sceneValues(),
      modules: [{
        moduleId: "party",
        enabled: true,
        values: {
          members: ["店主"],
        },
      }],
    }),
    error => error?.code === "STARTING_PACKAGE_TARGET_AMBIGUOUS",
  );

  const selected = await settings({
    op: "saveStartingPackageDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: null,
    selectedAdapterId: "adapter-b",
    core: sceneValues(),
    modules: [{
      moduleId: "inventory",
      enabled: true,
      values: {
        money: 100,
      },
    }],
  });
  assert.equal(selected.draft.target.adapterId, "adapter-b");
  assert.equal(selected.draft.target.variableSchemaId, "dafeiyu.variables");
  assert.equal(selected.draft.modules[0].moduleId, "inventory");
  assert.equal(selected.capabilities.selected.adapterId, "adapter-b");
});

function sceneValues(overrides = {}) {
  return {
    protagonist: {
      displayName: "林",
      identity: "旅人",
    },
    scene: {
      location: "海边旅店",
      time: "清晨",
      situation: "旅店刚刚开门。",
    },
    cast: {
      present: ["店主"],
    },
    relationships: [{
      person: "店主",
      relation: "初次见面",
    }],
    ...overrides,
  };
}

function targetDescriptor({
  adapterId = "adapter-a",
  moduleId = "party",
  variableSchemaId = "linwei.variables",
  fields = [{
    path: "members",
    type: "array",
    required: true,
    maxItems: 12,
  }],
  readbackFields = ["members"],
} = {}) {
  return {
    schemaVersion: 1,
    adapterId,
    adapterVersion: "1.0.0",
    contractVersion: 1,
    engineFamily: "tavern:program-card",
    engineVersion: "1.0.0",
    gameMode: "program-card",
    variableSchemas: [{
      variableSchemaId,
      variableSchemaVersion: "1.0.0",
      cardIds: [SUPPORTED_CARD.cardId],
      modules: [{
        moduleId,
        moduleVersion: "1.0.0",
        required: false,
        targetKind: "extension",
        fields,
        readbackFields,
      }],
    }],
  };
}

function openingValues(analysis, overrides = {}) {
  const source = analysis.openings.find(opening =>
    opening.openingId === analysis.selectedOpening?.presetId)
    || analysis.openings[0];
  return {
    mode: "card",
    sourceOpeningId: source.openingId,
    content: source.content,
    ...overrides,
  };
}

async function analyzeBoundOpening(
  settings,
  selectedSourceIds = [],
  gameId = "game-001",
) {
  const catalog = await settings({
    op: "analyzeOpening",
    gameId,
    selectedSourceIds,
  });
  const selected = catalog.openings.find(opening =>
    opening.kind === "narrative"
    && opening.newGameEligibility === "eligible")
    || catalog.openings.find(opening => opening.kind === "narrative")
    || catalog.openings[0];
  assert.ok(selected, "fixture must expose an opening to bind");
  return settings({
    op: "analyzeOpening",
    gameId,
    selectedSourceIds,
    selectedOpeningId: selected.openingId,
    selectedOpeningDigest: selected.contentDigest,
  });
}

function openingSelectionArgs(analysis) {
  return {
    selectedOpeningId: analysis.selectedOpening.presetId,
    selectedOpeningDigest: analysis.selectedOpening.contentDigest,
  };
}

test("Page 3 saves and reopens a server-validated scene draft", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        description: "海边小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "清晨，旅店刚刚开门。",
        extensions: {},
      },
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  const analysis = await analyzeBoundOpening(settings);

  const empty = await settings({
    op: "readSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(empty.draft, null);
  assert.equal(empty.analysisId, analysis.analysisId);
  assert.equal(empty.staleReason, null);

  const first = await settings({
    op: "saveSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: null,
    values: sceneValues(),
  });
  assert.equal(first.draft.revision, 1);
  assert.equal(first.draft.cardRevision, 1);
  assert.equal(first.draft.analysisId, analysis.analysisId);
  assert.equal(first.draft.values.scene.location, "海边旅店");
  assert.equal(first.draft.origins["scene.location"], "player");
  assert.equal(first.staleReason, null);

  const reopened = await settings({
    op: "readSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
  });
  assert.equal(reopened.draft.revision, 1);
  assert.equal(reopened.draft.values.protagonist.displayName, "林");

  const second = await settings({
    op: "saveSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: 1,
    values: sceneValues({
      scene: {
        location: "海边旅店 · 二楼",
        time: "清晨",
        situation: "旅店刚刚开门，玩家已经走上二楼。",
      },
    }),
  });
  assert.equal(second.draft.revision, 2);

  await assert.rejects(
    settings({
      op: "readSceneDraft",
      gameId: "game-001",
      analysisId: "analysis:stale",
      selectedSourceIds: [],
    }),
    error => error?.code === "OPENING_SETUP_SCENE_DRAFT_STALE",
  );
  await assert.rejects(
    settings({
      op: "saveSceneDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      expectedRevision: 1,
      values: sceneValues(),
    }),
    error => error?.code === "SCENE_DRAFT_REVISION_CONFLICT",
  );
  await assert.rejects(
    settings({
      op: "saveSceneDraft",
      gameId: "game-001",
      analysisId: "analysis:stale",
      selectedSourceIds: [],
      expectedRevision: 2,
      values: sceneValues(),
    }),
    error => error?.code === "OPENING_SETUP_SCENE_DRAFT_STALE",
  );
});

test("Page 3 fails closed when the card changes or values are malformed", async () => {
  const harness = createHarness();
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  const analysis = await settings({
    op: "analyzeOpening",
    gameId: "game-001",
    selectedSourceIds: [],
  });

  await assert.rejects(
    settings({
      op: "saveSceneDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      expectedRevision: null,
      values: {
        ...sceneValues(),
        engine: { programVariables: { money: 100 } },
      },
    }),
    error => error?.code === "INVALID_SCENE_DRAFT_VALUES",
  );

  harness.setCardRevision(2);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await assert.rejects(
    settings({
      op: "saveSceneDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      expectedRevision: null,
      values: sceneValues(),
    }),
    error => error?.code === "OPENING_SETUP_SCENE_DRAFT_STALE",
  );
});

test("Stage 4 saves one validated opening after a complete scene draft", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        description: "海边小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "清晨，旅店刚刚开门。",
        alternate_greetings: ["傍晚，旧友站在门外。"],
        extensions: {},
      },
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  const analysis = await analyzeBoundOpening(settings);
  await settings({
    op: "saveSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedRevision: null,
    values: sceneValues(),
  });

  const empty = await settings({
    op: "readOpeningDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(empty.draft, null);
  assert.equal(empty.sceneDraft.revision, 1);
  assert.equal(Object.hasOwn(empty, "openings"), false);
  assert.equal(empty.boundOpening.openingId, analysis.selectedOpening.presetId);
  assert.equal(empty.boundOpening.content, "清晨，旅店刚刚开门。");
  assert.deepEqual(
    {
      presetId: empty.boundOpening.openingId,
      contentDigest: empty.boundOpening.contentDigest,
      presetDigest: empty.boundOpening.presetDigest,
    },
    {
      presetId: analysis.selectedOpening.presetId,
      contentDigest: analysis.selectedOpening.contentDigest,
      presetDigest: analysis.selectedOpening.digest,
    },
  );

  const first = await settings({
    op: "saveOpeningDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedRevision: null,
    values: openingValues(analysis),
  });
  assert.equal(first.draft.revision, 1);
  assert.equal(first.draft.mode, "card");
  assert.equal(first.draft.content, "清晨，旅店刚刚开门。");
  assert.equal(first.draft.sceneDraftRef.revision, 1);

  const resumed = await settings({
    op: "openingEntry",
    gameId: "game-001",
  });
  assert.deepEqual(
    {
      presetId: resumed.resumeOpeningPresetRef.presetId,
      contentDigest: resumed.resumeOpeningPresetRef.contentDigest,
      presetDigest: resumed.resumeOpeningPresetRef.presetDigest,
    },
    {
      presetId: analysis.selectedOpening.presetId,
      contentDigest: analysis.selectedOpening.contentDigest,
      presetDigest: analysis.selectedOpening.digest,
    },
  );

  const rewritten = await settings({
    op: "saveOpeningDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedRevision: 1,
    values: openingValues(analysis, {
      mode: "rewrite",
      content: "清晨，你推开旅店的门，旧友已经站在门外。",
    }),
  });
  assert.equal(rewritten.draft.revision, 2);
  assert.equal(rewritten.draft.mode, "rewrite");
  assert.equal(
    rewritten.draft.sourceOpeningId,
    analysis.selectedOpening.presetId,
  );

  const custom = await settings({
    op: "saveOpeningDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedRevision: 2,
    values: {
      mode: "custom",
      sourceOpeningId: null,
      content: "你在海风里醒来，旅店还没有开门。",
    },
  });
  assert.equal(custom.draft.revision, 3);
  assert.equal(custom.draft.mode, "custom");
  assert.equal(custom.draft.sourceOpeningId, null);

  const other = analysis.openings.find(opening =>
    opening.openingId !== analysis.selectedOpening.presetId);
  await assert.rejects(
    settings({
      op: "saveOpeningDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      ...openingSelectionArgs(analysis),
      expectedRevision: 3,
      values: {
        mode: "rewrite",
        sourceOpeningId: other.openingId,
        content: "另一段开场不能被静默拼接。",
      },
    }),
    error => error?.code === "OPENING_DRAFT_SOURCE_NOT_BOUND",
  );

  await assert.rejects(
    settings({
      op: "saveOpeningDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      ...openingSelectionArgs(analysis),
      expectedRevision: 2,
      values: openingValues(analysis),
    }),
    error => error?.code === "OPENING_DRAFT_REVISION_CONFLICT",
  );
});

test("Stage 4 resolves opening identity macros before draft and freeze", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "雾港",
        description: "海边小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "{{user}}在{{char}}醒来，<user>听见潮声。"
          + "{user}仍是标签{/user}",
        alternate_greetings: [],
        extensions: {},
      },
    },
  });
  harness.tavern.getPlayerName = async ({ gameId }) =>
    gameId === "game-001" ? "阿澈" : "你";
  harness.tavern.getDefaultPlayerName = async () => "默认旅人";
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  const analysis = await analyzeBoundOpening(settings);
  const resolved = "阿澈在雾港醒来，阿澈听见潮声。{user}仍是标签{/user}";
  assert.equal(
    analysis.openings.find(opening =>
      opening.openingId === analysis.selectedOpening.presetId).content,
    resolved,
  );
  await settings({
    op: "saveSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedRevision: null,
    values: sceneValues(),
  });
  const draftContext = await settings({
    op: "readOpeningDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(draftContext.boundOpening.content, resolved);
  const saved = await settings({
    op: "saveOpeningDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedRevision: null,
    values: openingValues(analysis),
  });
  assert.equal(saved.draft.content, resolved);
  assert.equal(saved.draft.content.includes("{{user}}"), false);
  assert.equal(saved.draft.content.includes("{{char}}"), false);
  const frozen = await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });
  assert.equal(frozen.openingReview.canFreeze, true);
  assert.equal(frozen.frozenOpening.opening.content, resolved);
  assert.equal(
    JSON.stringify(frozen.frozenOpening).includes("{{user}}"),
    false,
  );
});

test("Stage 4 requires a complete scene draft and fails closed on stale analysis", async () => {
  const harness = createHarness();
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        first_mes: "清晨，旅店刚刚开门。",
        extensions: {},
      },
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  await settings({
    op: "selectOpeningMode",
    gameId: "game-001",
    mode: "scene",
  });
  const analysis = await analyzeBoundOpening(settings);

  await assert.rejects(
    settings({
      op: "readOpeningDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
    }),
    error => error?.code === "OPENING_SETUP_SCENE_DRAFT_REQUIRED",
  );

  await settings({
    op: "saveSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    expectedRevision: null,
    values: sceneValues({
      scene: {
        location: "",
        time: "",
        situation: "",
      },
    }),
  });
  await assert.rejects(
    settings({
      op: "saveOpeningDraft",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      expectedRevision: null,
      values: openingValues(analysis),
    }),
    error => error?.code === "OPENING_SETUP_SCENE_DRAFT_INCOMPLETE",
  );

  await assert.rejects(
    settings({
      op: "readOpeningDraft",
      gameId: "game-001",
      analysisId: "analysis:stale",
      selectedSourceIds: [],
    }),
    error => error?.code === "OPENING_SETUP_OPENING_DRAFT_STALE",
  );
});

test("Page 2 analysis fails closed for an unlinked card", async () => {
  const harness = createHarness();
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});

  await assert.rejects(
    harness.handlers.get(HANDLER)({
      op: "analyzeOpening",
      gameId: "game-001",
    }),
    error => error?.code === "OPENING_SETUP_CARD_NOT_READY",
  );
});

test("the runtime is registered on the first linked card and removed with the last link", async () => {
  const harness = createHarness();
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);

  await settings({ op: "set", openingSetupEnabled: true });
  assert.equal(harness.featureStarts, 0);

  await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  assert.equal(harness.lastStartArgs.isCardLinked(SUPPORTED_CARD.cardId), true);
  assert.equal(harness.featureStarts, 1);

  await settings({ op: "unlinkCard", cardId: SUPPORTED_CARD.cardId });
  assert.equal(harness.featureStops, 1);
  assert.equal((await settings({ op: "get" })).active, false);
});

test("a changed card can be relinked with its current revision", async () => {
  const harness = createHarness({
    data: {
      openingSetupEnabled: true,
      openingSetupCardLinks: [{
        cardId: SUPPORTED_CARD.cardId,
        name: SUPPORTED_CARD.name,
        revision: 0,
      }],
    },
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);

  const before = await settings({ op: "get" });
  assert.equal(before.cards[0].openingSetupState, "changed");

  const relinked = await settings({
    op: "linkCard",
    cardId: SUPPORTED_CARD.cardId,
  });
  assert.equal(relinked.cards[0].openingSetupState, "ready");
  assert.deepEqual(harness.stored.openingSetupCardLinks, [{
    cardId: SUPPORTED_CARD.cardId,
    name: SUPPORTED_CARD.name,
    revision: 1,
  }]);
});

async function prepareReviewableOpening(
  harness,
  settings,
  draftValues = sceneValues(),
  {
    gameId = "game-001",
    link = true,
  } = {},
) {
  harness.tavern.readCardRaw = async () => ({
    raw: {
      data: {
        name: "Plain Story",
        description: "海边小镇里的生活流故事。",
        tags: ["现代", "生活流"],
        first_mes: "旅店刚刚开门。",
        alternate_greetings: ["旧友站在门外。"],
        extensions: {},
      },
    },
  });
  if (link) {
    await settings({ op: "linkCard", cardId: SUPPORTED_CARD.cardId });
  }
  await settings({
    op: "selectOpeningMode",
    gameId,
    mode: "scene",
  });
  const analysis = await analyzeBoundOpening(settings, [], gameId);
  await settings({
    op: "saveSceneDraft",
    gameId,
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedRevision: null,
    values: draftValues,
  });
  await settings({
    op: "saveOpeningDraft",
    gameId,
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedRevision: null,
    values: openingValues(analysis),
  });
  return analysis;
}

test("6C residual AI uses the host task, binds evidence, and preserves accepted provenance", async () => {
  const harness = createHarness();
  harness.tavern.runTask = async options => {
    assert.equal(options.gameId, "game-001");
    assert.match(options.prompt, /只补全残差开场字段/);
    const inputText = options.prompt.slice(options.prompt.indexOf("输入：") + 3);
    const input = JSON.parse(inputText);
    assert.ok(input.slots.length >= 1);
    const slot = input.slots.find(item => item.slotId === "scene.time")
      || input.slots[0];
    return {
      text: JSON.stringify({
        candidates: [{
          slotId: slot.slotId,
          value: slot.slotId === "scene.time" ? "清晨" : "本地补充",
          evidenceRefIds: [slot.evidence[0].refId],
          confidence: 0.86,
          rationale: "来自卡内开场的明确证据。",
          warnings: [],
        }],
      }),
    };
  };
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const analysis = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues({
      scene: {
        location: "海边旅店",
        time: "",
        situation: "旅店刚刚开门。",
      },
    }),
  );

  const empty = await settings({
    op: "readResidualCandidates",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(empty.candidateSet, null);
  assert.equal(empty.limits.inputChars, 6000);

  const generated = await settings({
    op: "generateResidualCandidates",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(generated.candidateSet.candidates.length, 1);
  assert.equal(generated.candidateSet.sceneDraftRevision, 1);
  const candidate = generated.candidateSet.candidates[0];
  assert.equal(candidate.targetSlotId, "scene.time");

  const accepted = await settings({
    op: "updateResidualCandidate",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    candidateId: candidate.candidateId,
    status: "accepted",
  });
  assert.equal(accepted.candidateSet.candidates[0].status, "accepted");

  await settings({
    op: "saveSceneDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedRevision: 1,
    values: sceneValues({
      scene: {
        location: "海边旅店",
        time: "清晨",
        situation: "旅店刚刚开门。",
      },
    }),
  });
  await settings({
    op: "saveOpeningDraft",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedRevision: 1,
    values: openingValues(analysis),
  });
  const frozen = await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });
  assert.equal(frozen.openingReview.canFreeze, true);
  assert.equal(frozen.frozenOpening.frozenRevision, 1);
  assert.deepEqual(
    frozen.frozenOpening.usedCandidateIds,
    [candidate.candidateId],
  );
});

test("6C cancellation prevents a late AI result from being stored", async () => {
  const harness = createHarness();
  let rejectTask;
  harness.tavern.runTask = ({ signal }) => new Promise((resolve, reject) => {
    rejectTask = reject;
    signal.addEventListener("abort", () => {
      reject(signal.reason || Object.assign(new Error("cancelled"), {
        code: "OPENING_AI_CANCELLED",
      }));
    }, { once: true });
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const analysis = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues({
      scene: {
        location: "海边旅店",
        time: "",
        situation: "旅店刚刚开门。",
      },
    }),
  );

  const pending = settings({
    op: "generateResidualCandidates",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  await new Promise(resolve => setImmediate(resolve));
  const cancelled = await settings({
    op: "cancelResidualCandidates",
    gameId: "game-001",
  });
  assert.equal(cancelled.cancelled, true);
  assert.match(cancelled.requestId, /^ai-request:/);
  rejectTask(Object.assign(new Error("late response"), {
    code: "OPENING_AI_CANCELLED",
  }));
  await assert.rejects(
    pending,
    error => error?.code === "OPENING_AI_CANCELLED",
  );
  assert.equal((await settings({
    op: "readResidualCandidates",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  })).candidateSet, null);
});

test("host game removal cancels AI work and tombstones all later repository access", async () => {
  const harness = createHarness();
  harness.tavern.runTask = ({ signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => {
      reject(signal.reason || Object.assign(new Error("cancelled"), {
        code: "OPENING_AI_CANCELLED",
      }));
    }, { once: true });
  });
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  const disposeGate = await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const analysis = await prepareReviewableOpening(
    harness,
    settings,
    sceneValues({
      scene: {
        location: "海边旅店",
        time: "",
        situation: "旅店刚刚开门。",
      },
    }),
  );
  const pending = settings({
    op: "generateResidualCandidates",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  const pendingResult = pending.then(
    () => null,
    error => error,
  );
  await new Promise(resolve => setImmediate(resolve));

  await harness.emitGameRemoved("game-001");
  await harness.emitGameRemoved("game-001");
  assert.equal((await pendingResult)?.code, "OPENING_AI_CANCELLED");
  await assert.rejects(
    settings({
      op: "readUnlinkReminder",
      gameId: "game-001",
    }),
    error => error?.code === "GAME_REMOVED",
  );
  disposeGate();
  await harness.emitGameRemoved("game-001");
});

test("6D review freezes one snapshot and 6E fails closed without an adapter", async () => {
  const harness = createHarness();
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const analysis = await prepareReviewableOpening(harness, settings);

  const review = await settings({
    op: "readOpeningReview",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(review.openingReview.canFreeze, true);
  assert.ok(review.openingReview.narrative.some(item =>
    item.code === "OPENING_NARRATIVE_ENGINE_UNPROVEN"));
  assert.equal(review.frozenOpening, null);

  const frozen = await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });
  assert.equal(frozen.frozenOpening.frozenRevision, 1);
  assert.equal(frozen.frozenOpening.opening.content, "旅店刚刚开门。");
  assert.equal(frozen.frozenOpening.usedCandidateIds.length, 0);

  const repeat = await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: 1,
  });
  assert.equal(repeat.frozenOpening.frozenRevision, 1);
  assert.equal(repeat.frozenOpening.snapshotDigest, frozen.frozenOpening.snapshotDigest);

  const handoff = await settings({
    op: "readOpeningHandoff",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(handoff.status, "unavailable");
  assert.equal(handoff.receipt, null);
  assert.match(handoff.reason, /不会伪造/);
  await assert.rejects(
    settings({
      op: "handoffOpeningSetup",
      gameId: "game-001",
      analysisId: analysis.analysisId,
      selectedSourceIds: [],
      ...openingSelectionArgs(analysis),
    }),
    error => error?.code === "OPENING_HANDOFF_UNAVAILABLE",
  );
});

test("6E persists a receipt only after an explicit adapter readback", async () => {
  const harness = createHarness();
  const adapter = {
    adapterId: "fake-engine",
    version: "1.0.0",
    contractVersion: 1,
    async supports() {
      return { supported: true };
    },
    async initialize() {
      return {
        accepted: true,
        engine: {
          providerKey: "fake.provider",
          gameMode: "fake-mode",
          version: "2.0.0",
        },
        unsupportedFields: [],
      };
    },
    async readback({ frozenOpening }) {
      return {
        snapshotDigest: frozenOpening.snapshotDigest,
        stateDigest: "sha256:" + "8".repeat(64),
        slotIds: [
          "protagonist.displayName",
          "protagonist.identity",
          "scene.location",
          "scene.time",
          "scene.situation",
          "cast.present",
          "relationships",
        ],
      };
    },
  };
  const gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: harness.startFeature,
    engineAdapters: [adapter],
  });
  await gate.apply({});
  const settings = harness.handlers.get(HANDLER);
  const analysis = await prepareReviewableOpening(harness, settings);
  await settings({
    op: "freezeOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
    expectedFrozenRevision: null,
  });
  const ready = await settings({
    op: "readOpeningHandoff",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(ready.status, "ready");
  assert.equal(ready.adapter.adapterId, "fake-engine");

  const consumed = await settings({
    op: "handoffOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(consumed.status, "consumed");
  assert.equal(consumed.receipt.adapter.adapterId, "fake-engine");
  assert.equal(consumed.receipt.readback.stateDigest, "sha256:" + "8".repeat(64));
  assert.equal(consumed.receipt.appliedSlotIds.length, 7);

  const repeated = await settings({
    op: "handoffOpeningSetup",
    gameId: "game-001",
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...openingSelectionArgs(analysis),
  });
  assert.equal(
    repeated.receipt.receiptId,
    consumed.receipt.receiptId,
  );
});
