import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import {
  createDSHOpeningMaterialCatalogReader,
} from "../src/services/opening-material-catalog.mjs";

function targetCard(overrides = {}) {
  return {
    gameId: "game-001",
    targetCard: {
      cardId: "cards/current-card",
      path: "cards/current-card",
      name: "Current Card",
      identity: {
        openingOptions: [{
          id: "primary",
          index: 0,
          label: "Opening",
          preview: "The original opening.",
        }],
      },
    },
    targetCardRevision: 7,
    targetFingerprint: null,
    capabilityDeclaration: {},
    ...overrides,
  };
}

function createHarness({
  rows = [{
    kind: "card",
    cardPath: "cards/current-card",
    cardName: "Current Card",
    name: "Current Book",
    entryCount: 2,
    enabledCount: 1,
    updatedAt: 10,
  }, {
    kind: "card",
    cardPath: "cards/other-card",
    cardName: "Other Card",
    name: "Other Book",
    entryCount: 1,
    enabledCount: 1,
    updatedAt: 15,
  }, {
    kind: "standalone",
    path: "worldbooks/world-rules.json",
    name: "World Rules",
    globalEnabled: true,
    entryCount: 1,
    enabledCount: 1,
    updatedAt: 20,
  }],
  records = new Map([[
    "cards/current-card",
    {
      source: { kind: "card", cardPath: "cards/current-card" },
      name: "Current Book",
      revision: 11,
      globalEnabled: false,
      entries: [{
        ref: "entry:0",
        sourceUid: 4,
        title: "Relationship",
        enabled: true,
        constant: true,
        primaryKeys: ["her"],
        secondaryKeys: [],
        content: "A".repeat(500),
      }],
    },
  ]]),
  revisions = [7, 7, 7],
} = {}) {
  const calls = [];
  let revisionIndex = 0;
  const tavern = {
    async listWorldbooks() {
      assert.strictEqual(this, tavern);
      calls.push(["listWorldbooks"]);
      return structuredClone(rows);
    },
    async readWorldbook(args) {
      assert.strictEqual(this, tavern);
      calls.push(["readWorldbook", structuredClone(args)]);
      const record = records.get(args.path);
      if (!record) {
        const error = new Error("missing");
        error.code = "TAVERN_PLUGIN_NOT_FOUND";
        throw error;
      }
      return structuredClone(record);
    },
    async cardRevision(args) {
      assert.strictEqual(this, tavern);
      calls.push(["cardRevision", structuredClone(args)]);
      const value = revisions[Math.min(revisionIndex, revisions.length - 1)];
      revisionIndex += 1;
      return value;
    },
  };
  return {
    tavern,
    calls,
    reader: createDSHOpeningMaterialCatalogReader({
      tavern,
      readTargetCard: async ({ gameId }) => targetCard({ gameId }),
    }),
  };
}

test("opening material catalog lists stable host sources without entry bodies", async () => {
  const { reader, calls } = createHarness();

  const result = await reader.listMaterials({ gameId: "game-001" });

  assert.equal(result.schemaVersion, 1);
  assert.equal(result.targetCard.cardId, "cards/current-card");
  assert.equal(result.targetCardRevision, 7);
  assert.deepEqual(result.openings.map(option => option.id), ["primary"]);
  assert.equal(result.worldbooks.length, 2);
  assert.equal(result.worldbooks[0].name, "Current Book");
  assert.equal(result.worldbooks[0].currentCardEmbedded, true);
  assert.equal(result.worldbooks[1].globalEnabled, true);
  assert.equal(result.worldbooks.some(source => source.name === "Other Book"), false);
  assert.deepEqual(result.defaultSourceIds, result.worldbooks.map(source => source.sourceId));
  assert.equal(JSON.stringify(result).includes("A".repeat(500)), false);
  assert.deepEqual(calls.map(call => call[0]), ["listWorldbooks", "cardRevision"]);
});

test("opening material source returns bounded entries and verifies stable identity", async () => {
  const { reader } = createHarness();
  const catalog = await reader.listMaterials({ gameId: "game-001" });
  const source = catalog.worldbooks[0];

  const result = await reader.readMaterialSource({
    gameId: "game-001",
    sourceId: source.sourceId,
  });

  assert.equal(result.source.sourceId, source.sourceId);
  assert.equal(result.source.revision, 11);
  assert.match(result.source.payloadDigest, /^sha256:[0-9a-f]{64}$/);
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0].title, "Relationship");
  assert.equal(result.entries[0].contentLength, 500);
  assert.equal(result.entries[0].contentOmitted, true);
  assert.equal(result.entries[0].preview.length, 360);
  assert.match(result.entries[0].payloadDigest, /^sha256:[0-9a-f]{64}$/);
  assert.equal("content" in result.entries[0], false);
});

test("opening material source cannot be used to read an arbitrary host path", async () => {
  const { reader } = createHarness();

  await assert.rejects(
    reader.readMaterialSource({
      gameId: "game-001",
      sourceId: "source:not-listed",
    }),
    error => error?.code === "OPENING_MATERIAL_SOURCE_NOT_FOUND",
  );
});

test("opening material source rejects another card's embedded worldbook", async () => {
  const { tavern, reader } = createHarness();
  tavern.listWorldbooks = async () => [{
    kind: "card",
    cardPath: "cards/other-card",
    cardName: "Other Card",
    name: "Other Book",
    entryCount: 1,
    enabledCount: 1,
    updatedAt: 15,
  }];
  const sourceId = "source:" + createHash("sha256")
    .update("card:cards/other-card", "utf8")
    .digest("hex");

  await assert.rejects(
    reader.readMaterialSource({
      gameId: "game-001",
      sourceId,
    }),
    error => error?.code === "OPENING_MATERIAL_SOURCE_NOT_FOUND",
  );
});

test("opening material catalog fails if the target card changes during listing", async () => {
  const { reader } = createHarness({ revisions: [8] });

  await assert.rejects(
    reader.listMaterials({ gameId: "game-001" }),
    error => error?.code === "TARGET_CARD_CHANGED_DURING_MATERIAL_READ",
  );
});

test("opening material catalog respects cancellation between host calls", async () => {
  const { tavern, reader } = createHarness();
  const controller = new AbortController();
  tavern.listWorldbooks = async function () {
    assert.strictEqual(this, tavern);
    controller.abort(new Error("cancelled"));
    return [];
  };

  await assert.rejects(
    reader.listMaterials({
      gameId: "game-001",
      signal: controller.signal,
    }),
    /cancelled/,
  );
});

test("opening material catalog rejects a malformed host catalog", async () => {
  const { tavern } = createHarness();
  tavern.listWorldbooks = async () => ({ rows: [] });
  const reader = createDSHOpeningMaterialCatalogReader({
    tavern,
    readTargetCard: async ({ gameId }) => targetCard({ gameId }),
  });

  await assert.rejects(
    reader.listMaterials({ gameId: "game-001" }),
    error => error?.code === "OPENING_MATERIAL_CATALOG_INVALID",
  );
});
