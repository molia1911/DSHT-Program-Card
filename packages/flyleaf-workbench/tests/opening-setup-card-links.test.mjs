import test from "node:test";
import assert from "node:assert/strict";

import {
  OPENING_SETUP_CARD_STATES,
  createOpeningSetupCardReader,
  normalizeOpeningSetupCardLinks,
} from "../src/services/opening-setup-card-links.mjs";

function supportedRaw(name = "Program Card") {
  return {
    data: {
      name,
      extensions: {
        flyleaf_workbench: {
          schemaVersion: 1,
          kind: "program-driven-card",
        },
      },
    },
  };
}

test("card links are normalized without accepting duplicate or malformed entries", () => {
  assert.deepEqual(normalizeOpeningSetupCardLinks(undefined), []);
  assert.deepEqual(normalizeOpeningSetupCardLinks([
    { cardId: "cards/b.json", name: "B", revision: 2 },
    { cardId: "cards/a.json", name: "A", revision: 1 },
  ]), [
    { cardId: "cards/a.json", name: "A", revision: 1 },
    { cardId: "cards/b.json", name: "B", revision: 2 },
  ]);
  assert.throws(
    () => normalizeOpeningSetupCardLinks([
      { cardId: "cards/a.json", name: "A", revision: 1 },
      { cardId: "cards/a.json", name: "Again" },
    ]),
    error => error?.code === "OPENING_SETUP_CARD_LINKS_INVALID",
  );
});

test("card reader lists imported cards, support state and missing links", async () => {
  const calls = [];
  const tavern = {
    async listCards() {
      return [{
        id: "cards/program.json",
        name: "Program Card",
        fileName: "program.json",
        imageUrl: "/image/program",
      }, {
        id: "cards/plain.json",
        name: "Plain Card",
        fileName: "plain.json",
        imageUrl: "",
      }];
    },
    async cardRevision({ card }) {
      calls.push({ method: "cardRevision", card });
      return 3;
    },
    async readCardRaw({ card }) {
      calls.push({ method: "readCardRaw", card });
      return card === "cards/program.json"
        ? supportedRaw()
        : { data: { name: "Plain Card", extensions: {} } };
    },
  };
  const reader = createOpeningSetupCardReader({ tavern });
  const cards = await reader.list({
    linkedCards: [
      { cardId: "cards/program.json", name: "Program Card", revision: 3 },
      { cardId: "cards/deleted.json", name: "Deleted Card", revision: 1 },
    ],
  });

  assert.deepEqual(cards.map(card => ({
    cardId: card.cardId,
    linked: card.linked,
    available: card.available,
    supported: card.supported,
    openingSetupState: card.openingSetupState,
  })), [{
    cardId: "cards/deleted.json",
    linked: true,
    available: false,
    supported: false,
    openingSetupState: OPENING_SETUP_CARD_STATES.MISSING,
  }, {
    cardId: "cards/program.json",
    linked: true,
    available: true,
    supported: true,
    openingSetupState: OPENING_SETUP_CARD_STATES.READY,
  }, {
    cardId: "cards/plain.json",
    linked: false,
    available: true,
    supported: false,
    openingSetupState: OPENING_SETUP_CARD_STATES.UNLINKED,
  }]);
  assert.equal(calls.filter(call => call.method === "cardRevision").length, 4);
});

test("card reader fails closed when a card changes during the capability read", async () => {
  let revision = 0;
  const reader = createOpeningSetupCardReader({
    tavern: {
      async listCards() {
        return [{ id: "cards/program.json", name: "Program Card" }];
      },
      async cardRevision() {
        revision += 1;
        return revision;
      },
      async readCardRaw() {
        return supportedRaw();
      },
    },
  });
  const [card] = await reader.list();
  assert.equal(card.available, false);
  assert.equal(card.supported, false);
  assert.equal(card.openingSetupState, OPENING_SETUP_CARD_STATES.INCOMPATIBLE);
  assert.equal(card.error.code, "OPENING_SETUP_CARD_CHANGED_DURING_READ");
});

test("card reader marks explicit test fixtures as hidden from the product panel", async () => {
  const rawCards = {
    "cards/product.json": supportedRaw("Product Card"),
    "cards/test.json": {
      data: {
        name: "Internal Test Card",
        description: "Isolated end-to-end test card",
        creator_notes: "test-only",
        tags: ["test-only"],
        extensions: supportedRaw().data.extensions,
      },
    },
    "cards/e2e.json": {
      data: {
        name: "Ordinary Life E2E",
        description: "A named product fixture",
        extensions: supportedRaw().data.extensions,
      },
    },
    "cards/journey-isolated.json": {
      data: {
        name: "Fixture Journey Test Card",
        description: "Isolated end-to-end test card",
        extensions: supportedRaw().data.extensions,
      },
    },
  };
  const reader = createOpeningSetupCardReader({
    tavern: {
      async listCards() {
        return Object.keys(rawCards).map(id => ({ id, name: rawCards[id].data.name }));
      },
      async cardRevision() {
        return 1;
      },
      async readCardRaw({ card }) {
        return rawCards[card];
      },
    },
  });
  const cards = await reader.list();

  const visibility = Object.fromEntries(cards.map(card => [
    card.cardId,
    card.productVisible,
  ]));
  assert.equal(visibility["cards/test.json"], false);
  assert.equal(visibility["cards/e2e.json"], false);
  assert.equal(visibility["cards/journey-isolated.json"], false);
  assert.equal(visibility["cards/product.json"], undefined);
});

test("card reader derives association state independently of capability metadata", async () => {
  const rawCards = {
    "cards/ready.json": supportedRaw("Ready"),
    "cards/unlinked.json": supportedRaw("Unlinked"),
    "cards/plain.json": { data: { name: "Plain", extensions: {} } },
    "cards/bad.json": {
      data: {
        name: "Bad",
        extensions: {
          flyleaf_workbench: { schemaVersion: 2, kind: "program-driven-card" },
        },
      },
    },
    "cards/changed.json": supportedRaw("Changed"),
  };
  const reader = createOpeningSetupCardReader({
    tavern: {
      async listCards() {
        return Object.keys(rawCards).map(id => ({ id, name: rawCards[id].data.name }));
      },
      async cardRevision({ card }) {
        return card === "cards/changed.json" ? 3 : 1;
      },
      async readCardRaw({ card }) {
        return rawCards[card];
      },
    },
  });
  const cards = await reader.list({
    linkedCards: [
      { cardId: "cards/ready.json", name: "Ready", revision: 1 },
      { cardId: "cards/changed.json", name: "Changed", revision: 2 },
      { cardId: "cards/missing.json", name: "Missing", revision: 1 },
    ],
  });
  const states = Object.fromEntries(cards.map(card => [card.cardId, card.openingSetupState]));

  assert.deepEqual(states, {
    "cards/bad.json": OPENING_SETUP_CARD_STATES.UNLINKED,
    "cards/changed.json": OPENING_SETUP_CARD_STATES.CHANGED,
    "cards/missing.json": OPENING_SETUP_CARD_STATES.MISSING,
    "cards/plain.json": OPENING_SETUP_CARD_STATES.UNLINKED,
    "cards/ready.json": OPENING_SETUP_CARD_STATES.READY,
    "cards/unlinked.json": OPENING_SETUP_CARD_STATES.UNLINKED,
  });
  assert.equal(cards.find(card => card.cardId === "cards/plain.json").supported, false);
  assert.equal(cards.find(card => card.cardId === "cards/bad.json").supported, false);
});
