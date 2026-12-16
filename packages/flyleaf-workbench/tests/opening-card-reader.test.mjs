import test from "node:test";
import assert from "node:assert/strict";

import { createOpeningCardReader } from "../src/opening/card-reader.mjs";
import { OPENING_CORE_MODULE_CATALOG } from "../src/opening/module-catalog.mjs";

function declaration() {
  return {
    schemaVersion: 2,
    kind: "program-driven-card",
    opening: {
      consumer: { id: "flyleaf.opening-consumer", version: 1 },
      profiles: [{
        id: "arrival",
        version: "1.0.0",
        title: "抵达方式",
        fields: [
          { key: "player_name", type: "name", label: "称呼" },
        ],
      }],
    },
  };
}

function rawCard(description = "Synthetic card") {
  return {
    data: {
      name: "Card A",
      description,
      extensions: {
        dsh_qfguhq: { oqziXdls: "flyleaf-workbench:opening" },
        flyleaf_workbench: declaration(),
      },
    },
  };
}

function readerFor(current) {
  const tavern = {
    async getGameCardId() { return "cards/card-a.json"; },
    async cardRevision() { return 0; },
    async readCardRaw() { return structuredClone(current.value); },
  };
  return {
    current,
    read: createOpeningCardReader({
      tavern,
      moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    }),
  };
}

test("opening card fingerprint covers the raw card even when revision is unchanged", async () => {
  const current = { value: rawCard("Original") };
  const { read } = readerFor(current);
  const first = await read({ gameId: "game-1" });

  current.value = rawCard("Changed");
  const second = await read({ gameId: "game-1" });

  assert.equal(first.targetCardRevision, 0);
  assert.equal(second.targetCardRevision, 0);
  assert.notEqual(first.targetFingerprint, second.targetFingerprint);
  assert.match(first.targetFingerprint, /^sha256:[0-9a-f]{64}$/);
});

test("opening card fingerprint is stable across object key order", async () => {
  const current = { value: rawCard() };
  const { read } = readerFor(current);
  const first = await read({ gameId: "game-1" });

  const reordered = rawCard();
  reordered.data.extensions = {
    flyleaf_workbench: reordered.data.extensions.flyleaf_workbench,
    dsh_qfguhq: reordered.data.extensions.dsh_qfguhq,
  };
  reordered.data = {
    extensions: reordered.data.extensions,
    description: reordered.data.description,
    name: reordered.data.name,
  };
  current.value = reordered;
  const second = await read({ gameId: "game-1" });

  assert.equal(first.targetFingerprint, second.targetFingerprint);
});
