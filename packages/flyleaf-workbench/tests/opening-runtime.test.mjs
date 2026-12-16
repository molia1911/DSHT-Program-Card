import test from "node:test";
import assert from "node:assert/strict";

import { OPENING_WORKSPACE_HOST_METHODS } from "../src/contracts/opening-workspace-host-methods.mjs";
import { createDeclarativeOpeningPluginDefinition } from "../src/declarative-opening-plugin.mjs";
import packageRootPlugin from "../index.mjs";
import { createDeclarativeOpeningRuntime } from "../src/opening/runtime.mjs";
import { OPENING_CORE_MODULE_CATALOG } from "../src/opening/module-catalog.mjs";

function declarationA() {
  return {
    schemaVersion: 2,
    kind: "program-driven-card",
    opening: {
      consumer: { id: "flyleaf.opening-consumer", version: 1 },
      profiles: [{
        id: "arrival",
        version: "1.0.0",
        title: "抵达方式",
        intro: "决定身份、关系与起点。",
        sourceSelection: "optional",
        modules: {
          required: ["world-state"],
          optional: ["relationship"],
        },
        fields: [
          { key: "player_name", type: "name", label: "称呼" },
          {
            key: "identity",
            type: "choice",
            label: "身份",
            options: [
              { value: "traveler", label: "旅人" },
              { value: "resident", label: "本地人" },
            ],
          },
          {
            key: "relationship",
            type: "choice",
            label: "关系",
            options: ["new", "known"],
            binding: {
              target: "module",
              module: "relationship",
              path: "standing",
            },
          },
          {
            key: "location",
            type: "text",
            label: "地点",
            binding: {
              target: "module",
              module: "world-state",
              path: "location",
            },
          },
        ],
      }],
    },
  };
}

function declarationB() {
  return {
    schemaVersion: 2,
    kind: "program-driven-card",
    opening: {
      consumer: { id: "flyleaf.opening-consumer", version: 1 },
      profiles: [{
        id: "expedition",
        version: "1.0.0",
        title: "出发准备",
        intro: "决定路线、资源与同行方式。",
        sourceSelection: "required",
        modules: {
          required: ["route"],
          optional: ["resources"],
        },
        fields: [
          {
            key: "path",
            type: "choice",
            label: "路线",
            options: [
              { value: "north", label: "北线" },
              { value: "south", label: "南线" },
            ],
            binding: { target: "module", module: "route", path: "path" },
          },
          {
            key: "loadout",
            type: "multi",
            label: "补给",
            options: ["food", "rope", "lamp"],
            binding: { target: "module", module: "resources", path: "loadout" },
          },
          {
            key: "reserve",
            type: "slider",
            label: "储备",
            min: 0,
            max: 10,
            step: 1,
            binding: { target: "module", module: "resources", path: "reserve" },
          },
        ],
      }],
    },
  };
}

function rawCard(name, declaration) {
  return {
    data: {
      name,
      description: name + " description",
      extensions: {
        dsh_qfguhq: { oqziXdls: "flyleaf-workbench:opening" },
        flyleaf_workbench: declaration,
      },
    },
  };
}

function createHost() {
  const cards = new Map();
  const games = new Map();
  const gameData = new Map();
  const handlers = new Map();
  const gameModes = new Map();
  const worldbookRows = [{
    kind: "card",
    cardPath: "card-a",
    cardName: "Card A",
    name: "Card A Book",
    entryCount: 1,
    enabledCount: 1,
    updatedAt: 10,
  }, {
    kind: "standalone",
    path: "worldbooks/expedition.json",
    name: "Expedition Book",
    globalEnabled: true,
    entryCount: 1,
    enabledCount: 1,
    updatedAt: 20,
  }];
  const worldbookRecords = new Map([[
    "worldbooks/expedition.json",
    {
      source: { kind: "standalone", path: "worldbooks/expedition.json" },
      name: "Expedition Book",
      revision: 21,
      globalEnabled: true,
      entries: [{
        ref: "entry:0",
        sourceUid: 1,
        title: "North Road",
        enabled: true,
        constant: true,
        primaryKeys: ["north"],
        secondaryKeys: [],
        content: "The north road is open.",
      }],
    },
  ]]);
  const tavern = {
    capabilities: { gameMode: 1, scriptLibrary: 1 },
    bindGameCard(gameId, cardId) {
      games.set(gameId, cardId);
    },
    putCard(cardId, card) {
      cards.set(cardId, {
        revision: 1,
        raw: structuredClone(card),
      });
    },
    updateCard(cardId, card) {
      const current = cards.get(cardId);
      cards.set(cardId, {
        revision: current.revision + 1,
        raw: structuredClone(card),
      });
    },
    async getGameCardId({ gameId }) {
      assert.strictEqual(this, tavern);
      return games.get(gameId) ?? null;
    },
    async cardRevision({ card }) {
      assert.strictEqual(this, tavern);
      return cards.get(card)?.revision;
    },
    async readCardRaw({ card }) {
      assert.strictEqual(this, tavern);
      return structuredClone(cards.get(card)?.raw);
    },
    async listCards() {
      assert.strictEqual(this, tavern);
      return [...cards].map(([id, item]) => ({
        id,
        name: item.raw?.data?.name || id,
        fileName: id + ".json",
        imageUrl: "",
      }));
    },
    async readGameData({ gameId }) {
      assert.strictEqual(this, tavern);
      return structuredClone(gameData.get(gameId) ?? null);
    },
    async saveGameData({ gameId, data }) {
      assert.strictEqual(this, tavern);
      gameData.set(gameId, structuredClone(data));
    },
    async listWorldbooks() {
      assert.strictEqual(this, tavern);
      return structuredClone(worldbookRows);
    },
    async readWorldbook({ path }) {
      assert.strictEqual(this, tavern);
      return structuredClone(worldbookRecords.get(path));
    },
    handle(name, handler) {
      assert.strictEqual(this, tavern);
      handlers.set(name, handler);
      return () => handlers.delete(name);
    },
    gameMode(descriptor) {
      assert.strictEqual(this, tavern);
      gameModes.set(descriptor.name, descriptor);
      return () => gameModes.delete(descriptor.name);
    },
  };
  return {
    tavern,
    putCard(cardId, card) {
      tavern.putCard(cardId, card);
    },
    updateCard(cardId, card) {
      tavern.updateCard(cardId, card);
    },
    bindGameCard(gameId, cardId) {
      tavern.bindGameCard(gameId, cardId);
    },
    cards,
    games,
    gameData,
    handlers,
    gameModes,
  };
}

test("two structurally different cards share one runtime and one generic field surface", async () => {
  const host = createHost();
  host.putCard("card-a", rawCard("Card A", declarationA()));
  host.putCard("card-b", rawCard("Card B", declarationB()));
  host.tavern.bindGameCard("game-a", "card-a");
  host.tavern.bindGameCard("game-b", "card-b");
  const runtime = createDeclarativeOpeningRuntime({
    tavern: host.tavern,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    idFactory: (() => {
      let index = 0;
      return () => "session-" + (++index);
    })(),
    clock: () => 100,
  });
  const dispose = runtime.apply();
  assert.ok(host.gameModes.has("opening"));

  const provider = host.gameModes.get("opening");
  const createdA = await provider.create({ gameId: "game-a" });
  const createdB = await provider.create({ gameId: "game-b" });
  assert.equal(createdA.state.lifecycle.phase, "opening_pending");
  assert.equal(createdB.state.lifecycle.phase, "opening_pending");

  const read = host.handlers.get(OPENING_WORKSPACE_HOST_METHODS.read);
  const stateA = await read({ gameId: "game-a" });
  const stateB = await read({ gameId: "game-b" });
  assert.equal(stateA.profiles[0].id, "arrival");
  assert.equal(stateB.profiles[0].id, "expedition");

  const select = host.handlers.get(OPENING_WORKSPACE_HOST_METHODS.selectProfile);
  const selectedA = await select({
    gameId: "game-a",
    openingSessionId: stateA.openingSession.openingSessionId,
    expectedRepositoryRevision: stateA.repositoryRevision,
    profileRef: { id: "arrival", version: "1.0.0" },
  });
  const selectedB = await select({
    gameId: "game-b",
    openingSessionId: stateB.openingSession.openingSessionId,
    expectedRepositoryRevision: stateB.repositoryRevision,
    profileRef: { id: "expedition", version: "1.0.0" },
  });
  assert.deepEqual(
    selectedA.selectedProfile.fields.map(field => field.key),
    ["player_name", "identity", "relationship", "location"],
  );
  assert.deepEqual(
    selectedB.selectedProfile.fields.map(field => field.key),
    ["path", "loadout", "reserve"],
  );

  const listMaterials = host.handlers.get(OPENING_WORKSPACE_HOST_METHODS.listMaterials);
  const materialsB = await listMaterials({ gameId: "game-b" });
  const expedition = materialsB.worldbooks.find(source => source.name === "Expedition Book");
  const readMaterial = host.handlers.get(OPENING_WORKSPACE_HOST_METHODS.readMaterial);
  const sourceB = await readMaterial({
    gameId: "game-b",
    sourceId: expedition.sourceId,
  });

  const save = host.handlers.get(OPENING_WORKSPACE_HOST_METHODS.saveDraft);
  const savedA = await save({
    gameId: "game-a",
    openingSessionId: selectedA.openingSession.openingSessionId,
    expectedRepositoryRevision: selectedA.repositoryRevision,
    expectedDraftRevision: null,
    draft: {
      draftId: "draft-a",
      values: {
        player_name: "林",
        identity: "traveler",
        relationship: "known",
        location: "车站",
      },
      selectedOptionalModules: ["relationship"],
    },
  });
  const savedB = await save({
    gameId: "game-b",
    openingSessionId: selectedB.openingSession.openingSessionId,
    expectedRepositoryRevision: selectedB.repositoryRevision,
    expectedDraftRevision: null,
    draft: {
      draftId: "draft-b",
      values: {
        path: "north",
        loadout: ["food", "lamp"],
        reserve: 6,
      },
      selectedOptionalModules: ["resources"],
      sources: [{
        sourceId: expedition.sourceId,
        entryIds: [sourceB.entries[0].entryId],
      }],
    },
  });
  assert.deepEqual(savedA.draft.modules, {
    "world-state": { location: "车站" },
    relationship: { standing: "known" },
  });
  assert.deepEqual(savedB.draft.modules, {
    route: { path: "north" },
    resources: { loadout: ["food", "lamp"], reserve: 6 },
  });
  assert.equal(savedB.draft.sources[0].kind, "standalone-worldbook");
  assert.equal(savedB.draft.sources[0].revision, 21);
  assert.equal(savedB.draft.sources[0].entryRefs[0].title, "North Road");

  const freeze = host.handlers.get(OPENING_WORKSPACE_HOST_METHODS.freeze);
  const frozenB = await freeze({
    gameId: "game-b",
    openingSessionId: savedB.openingSession.openingSessionId,
    expectedRepositoryRevision: savedB.repositoryRevision,
  });
  assert.equal(frozenB.openingSession.status, "frozen");
  assert.equal(frozenB.resolved.status, "frozen");
  assert.match(frozenB.resolved.resolvedDigest, /^sha256:[0-9a-f]{64}$/);

  const consume = host.handlers.get(OPENING_WORKSPACE_HOST_METHODS.consume);
  const readyB = await consume({
    gameId: "game-b",
    openingSessionId: frozenB.openingSession.openingSessionId,
    expectedRepositoryRevision: frozenB.repositoryRevision,
  });
  assert.equal(readyB.openingSession.status, "ready");
  assert.equal(readyB.receipt.phase, "opening_ready");
  assert.equal(readyB.receipt.resolvedDigest, frozenB.resolved.resolvedDigest);
  assert.equal(readyB.receipt.enabledModules.length, 2);

  const retriedB = await consume({
    gameId: "game-b",
    openingSessionId: frozenB.openingSession.openingSessionId,
    expectedRepositoryRevision: null,
  });
  assert.deepEqual(retriedB.receipt, readyB.receipt);
  dispose();
  assert.equal(host.gameModes.size, 0);
  assert.equal(host.handlers.size, 0);
});

test("a card without the marker cannot create the shared GameMode", async () => {
  const host = createHost();
  host.putCard("card-a", {
    data: {
      name: "Plain Card",
      extensions: {
        flyleaf_workbench: declarationA(),
      },
    },
  });
  host.tavern.bindGameCard("game-a", "card-a");
  const runtime = createDeclarativeOpeningRuntime({
    tavern: host.tavern,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
  });
  runtime.apply();
  await assert.rejects(
    host.gameModes.get("opening").create({ gameId: "game-a" }),
    error => {
      assert.equal(error.code, "OPENING_CARD_MARKER_MISSING");
      assert.match(error.message, /没有启用通用开局/);
      return true;
    },
  );
});

test("a card that also declares the host openingSetup form fails closed", async () => {
  const host = createHost();
  const card = rawCard("Card A", declarationA());
  card.data.extensions.openingSetup = { version: 2 };
  host.putCard("card-a", card);
  host.tavern.bindGameCard("game-a", "card-a");
  const runtime = createDeclarativeOpeningRuntime({
    tavern: host.tavern,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
  });
  runtime.apply();
  await assert.rejects(
    host.gameModes.get("opening").create({ gameId: "game-a" }),
    error => error.code === "OPENING_SETUP_CONFLICT",
  );
});

test("a card update after Session creation produces a stale read-only projection", async () => {
  const host = createHost();
  host.putCard("card-a", rawCard("Card A", declarationA()));
  host.tavern.bindGameCard("game-a", "card-a");
  const runtime = createDeclarativeOpeningRuntime({
    tavern: host.tavern,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    idFactory: () => "session-1",
    clock: () => 100,
  });
  runtime.apply();
  await host.gameModes.get("opening").create({ gameId: "game-a" });
  host.updateCard("card-a", rawCard("Card A updated", declarationA()));
  const read = host.handlers.get(OPENING_WORKSPACE_HOST_METHODS.read);
  const projection = await read({ gameId: "game-a" });
  assert.equal(projection.binding.state, "stale");
  assert.equal(projection.binding.reason, "CARD_REVISION_CHANGED");
  assert.equal(projection.openingSession.status, "stale");
});

test("the plugin gate starts only after the player links a supported card", async () => {
  const host = createHost();
  host.putCard("card-a", rawCard("Card A", declarationA()));
  let pluginData = { openingSetupEnabled: false };
  host.tavern.readPluginData = async function () {
    assert.strictEqual(this, host.tavern);
    return structuredClone(pluginData);
  };
  host.tavern.updatePluginData = async function (update) {
    assert.strictEqual(this, host.tavern);
    pluginData = update(structuredClone(pluginData));
  };
  const definition = createDeclarativeOpeningPluginDefinition();
  const dispose = await definition.apply({ tavern: host.tavern });
  assert.equal(host.gameModes.size, 0);
  const settings = host.handlers.get("flyleaf-workbench/opening-settings");
  const enabled = await settings({ op: "set", openingSetupEnabled: true });
  assert.equal(enabled.openingSetupEnabled, true);
  assert.equal(enabled.active, false);
  assert.equal(enabled.cards[0].openingSetupState, "unlinked");
  assert.equal(host.gameModes.size, 0);
  const linked = await settings({ op: "linkCard", cardId: "card-a" });
  assert.equal(linked.active, true);
  assert.equal(linked.cards[0].linked, true);
  assert.equal(linked.cards[0].openingSetupState, "ready");
  assert.ok(host.gameModes.has("opening"));
  await assert.rejects(
    settings({ op: "linkCard", cardId: "missing-card" }),
    error => error.code === "OPENING_SETUP_CARD_NOT_FOUND",
  );
  const unlinked = await settings({ op: "unlinkCard", cardId: "card-a" });
  assert.equal(unlinked.cards[0].linked, false);
  assert.equal(unlinked.cards[0].openingSetupState, "unlinked");
  assert.equal(host.gameModes.size, 0);
  await settings({ op: "linkCard", cardId: "card-a" });
  assert.ok(host.gameModes.has("opening"));
  await settings({ op: "set", openingSetupEnabled: false });
  assert.equal(host.gameModes.size, 0);
  assert.equal((await settings({ op: "get" })).cards[0].linked, true);
  dispose();
});

test("unlinked cards retain the host flow and cannot create the shared opening", async () => {
  const host = createHost();
  host.putCard("card-a", rawCard("Card A", declarationA()));
  host.putCard("card-b", rawCard("Card B", declarationB()));
  host.bindGameCard("game-a", "card-a");
  host.bindGameCard("game-b", "card-b");
  let pluginData = { openingSetupEnabled: false };
  host.tavern.readPluginData = async function () {
    assert.strictEqual(this, host.tavern);
    return structuredClone(pluginData);
  };
  host.tavern.updatePluginData = async function (update) {
    assert.strictEqual(this, host.tavern);
    pluginData = update(structuredClone(pluginData));
  };

  const dispose = await packageRootPlugin.apply({ tavern: host.tavern });
  assert.equal(packageRootPlugin.name, "flyleaf-workbench");
  assert.deepEqual([...packageRootPlugin.inject], ["tavern"]);
  assert.equal(host.gameModes.size, 0);
  assert.ok(host.handlers.has("flyleaf-workbench/opening-settings"));
  const settings = host.handlers.get("flyleaf-workbench/opening-settings");
  await settings({ op: "set", openingSetupEnabled: true });
  await settings({ op: "linkCard", cardId: "card-a" });
  assert.ok(host.gameModes.has("opening"));
  await host.gameModes.get("opening").create({ gameId: "game-a" });
  await assert.rejects(
    host.gameModes.get("opening").create({ gameId: "game-b" }),
    error => error.code === "OPENING_CARD_NOT_LINKED",
  );
  const current = await settings({ op: "currentCard", gameId: "game-b" });
  assert.equal(current.linked, false);
  assert.equal((await settings({ op: "currentCard", gameId: "game-a" })).linked, true);
  host.updateCard("card-a", rawCard("Card A updated", declarationA()));
  assert.equal((await settings({ op: "currentCard", gameId: "game-a" })).linked, false);
  const relinked = await settings({ op: "linkCard", cardId: "card-a" });
  assert.equal(relinked.cards[0].revision, 2);
  assert.equal((await settings({ op: "currentCard", gameId: "game-a" })).linked, true);
  dispose();
});
