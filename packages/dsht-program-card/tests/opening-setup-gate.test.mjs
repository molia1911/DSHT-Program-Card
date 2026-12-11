import test from "node:test";
import assert from "node:assert/strict";

import {
  createOpeningSetupGate,
  openingSetupSettingsHandlerName,
} from "../src/services/opening-setup-gate.mjs";

const PLUGIN_NAME = "dsht-program-card";
const HANDLER = openingSetupSettingsHandlerName(PLUGIN_NAME);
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
  };
}

function createHarness({ data = null, updatePluginData = true } = {}) {
  let stored = data === null ? null : structuredClone(data);
  const handlers = new Map();
  let featureStarts = 0;
  let featureStops = 0;
  let lastStartArgs = null;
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
      return 1;
    },
    async readCardRaw() {
      return {
        data: {
          name: "Program Card",
          extensions: {
            dsht_program_card: {
              schemaVersion: 1,
              kind: "program-driven-card",
            },
          },
        },
      };
    },
    async getGameCardId({ gameId }) {
      if (gameId !== "game-001") return null;
      return "cards/program-card.json";
    },
    handle(name, handler) {
      handlers.set(name, handler);
      return () => handlers.delete(name);
    },
  };
  if (updatePluginData) {
    tavern.updatePluginData = async update => {
      stored = structuredClone(await update(stored === null ? null : structuredClone(stored)));
      return stored;
    };
  }
  return {
    tavern,
    handlers,
    get stored() { return stored === null ? null : structuredClone(stored); },
    get featureStarts() { return featureStarts; },
    get featureStops() { return featureStops; },
    get lastStartArgs() { return lastStartArgs; },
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
  assert.deepEqual([...harness.handlers.keys()], [HANDLER]);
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
  });
  await assert.rejects(
    settings({ op: "currentCard", gameId: "" }),
    error => error?.code === "OPENING_SETUP_GAME_ID_INVALID",
  );
});

test("unsupported imported cards cannot be linked", async () => {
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

  await assert.rejects(
    harness.handlers.get(HANDLER)({
      op: "linkCard",
      cardId: SUPPORTED_CARD.cardId,
    }),
    error => error?.code === "OPENING_SETUP_CARD_UNSUPPORTED",
  );
  assert.equal(harness.stored, null);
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
