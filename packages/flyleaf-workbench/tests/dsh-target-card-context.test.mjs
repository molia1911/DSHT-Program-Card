import test from "node:test";
import assert from "node:assert/strict";

import {
  createHostTargetCardContextReader,
  createHostTargetCardCreationContextResolver,
} from "../src/services/dsh-target-card-context.mjs";

function declaration(overrides = {}) {
  return {
    schemaVersion: 1,
    kind: "program-driven-card",
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      modules: ["world-state"],
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
    }],
    runtime: {
      kind: "dsh-game-mode",
      providerKey: "flyleaf-program:life-simulation",
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
    ...overrides,
  };
}

function rawCard(capability = declaration()) {
  return {
    data: {
      name: "Example Imported Character",
      extensions: {
        dsh_tavern: { schemaVersion: 1, gameMode: null },
        flyleaf_workbench: capability,
      },
    },
  };
}

function createTavern({
  cardId = "cards/imported-character",
  revisions = [7, 7],
  raw = rawCard(),
  capabilities = { scriptLibrary: 1 },
} = {}) {
  const calls = [];
  let revisionIndex = 0;
  const tavern = {
    capabilities,
    async getGameCardId(args) {
      assert.strictEqual(this, tavern);
      calls.push(["getGameCardId", structuredClone(args)]);
      return cardId;
    },
    async cardRevision(args) {
      assert.strictEqual(this, tavern);
      calls.push(["cardRevision", structuredClone(args)]);
      const result = revisions[Math.min(revisionIndex, revisions.length - 1)];
      revisionIndex += 1;
      return result;
    },
    async readCardRaw(args) {
      assert.strictEqual(this, tavern);
      calls.push(["readCardRaw", structuredClone(args)]);
      return structuredClone(raw);
    },
  };
  return { tavern, calls };
}

test("reader gets the card already bound to the DSH game and the current declaration", async () => {
  const { tavern, calls } = createTavern();
  const readTargetCard = createHostTargetCardContextReader({ tavern });

  const result = await readTargetCard({ gameId: "game-001" });

  assert.deepEqual(result, {
    gameId: "game-001",
    targetCard: {
      cardId: "cards/imported-character",
      path: "cards/imported-character",
      name: "Example Imported Character",
    },
    targetCardRevision: 7,
    targetFingerprint: null,
    capabilityDeclaration: declaration(),
  });
  assert.deepEqual(calls.map(call => call[0]), [
    "getGameCardId",
    "cardRevision",
    "readCardRaw",
    "cardRevision",
  ]);
  assert.equal(calls[0][1].gameId, "game-001");
  assert.equal(calls[1][1].card, "cards/imported-character");
  assert.equal(calls[2][1].card, "cards/imported-character");
  assert.equal(calls[3][1].card, "cards/imported-character");
});

test("reader exposes bounded narrative identity for the opening workspace", async () => {
  const raw = rawCard();
  raw.data.description = "A detailed character description";
  raw.data.personality = "Patient and observant";
  raw.data.scenario = "A summer journey";
  raw.data.first_mes = "Fixture primary opening.\r\n\r\nFixture primary body.";
  raw.data.alternate_greetings = [
    "Fixture alternate opening.\n\nFixture alternate body.",
  ];
  raw.data.character_book = {
    entries: [{
      comment: "World rules",
      content: "private full text",
    }, {
      comment: "Relationship",
      enabled: true,
      content: "private full text",
    }, {
      comment: "World rules",
      content: "duplicate title",
    }],
  };
  const { tavern } = createTavern({ raw });
  const result = await createHostTargetCardContextReader({ tavern })({
    gameId: "game-001",
  });

  assert.deepEqual(result.targetCard.identity, {
    description: "A detailed character description",
    personality: "Patient and observant",
    scenario: "A summer journey",
    worldbookTitles: ["World rules", "Relationship"],
    openingOptions: [{
      id: "primary",
      index: 0,
      label: "Fixture primary opening.",
      preview: "Fixture primary opening.\n\nFixture primary body.",
    }, {
      id: "alternate-1",
      index: 1,
      label: "Fixture alternate opening.",
      preview: "Fixture alternate opening.\n\nFixture alternate body.",
    }],
  });
  assert.equal(JSON.stringify(result.targetCard).includes("private full text"), false);
});

test("reader rejects a game that has no imported target card", async () => {
  const { tavern, calls } = createTavern({ cardId: null });
  const readTargetCard = createHostTargetCardContextReader({ tavern });

  await assert.rejects(
    readTargetCard({ gameId: "game-001" }),
    error => error?.code === "TARGET_CARD_NOT_BOUND",
  );
  assert.deepEqual(calls.map(call => call[0]), ["getGameCardId"]);
});

test("reader requires the DSH card-library capability and all three host APIs", async () => {
  const noCapability = createTavern({ capabilities: { scriptLibrary: 0 } });
  const reader = createHostTargetCardContextReader({ tavern: noCapability.tavern });
  await assert.rejects(
    reader({ gameId: "game-001" }),
    error => error?.code === "TARGET_CARD_CAPABILITY_UNAVAILABLE",
  );

  assert.throws(
    () => createHostTargetCardContextReader({ tavern: { capabilities: { scriptLibrary: 1 } } }),
    error => error?.code === "TARGET_CARD_HOST_API_UNAVAILABLE",
  );
});

test("reader rejects cards without the project-owned declaration namespace", async () => {
  const raw = rawCard();
  delete raw.data.extensions.flyleaf_workbench;
  const { tavern } = createTavern({ raw });
  const reader = createHostTargetCardContextReader({ tavern });

  await assert.rejects(
    reader({ gameId: "game-001" }),
    error => error?.code === "TARGET_CARD_DECLARATION_MISSING",
  );
});

test("reader rejects unsupported declaration schema versions and kinds", async () => {
  for (const invalid of [
    declaration({ schemaVersion: 2 }),
    declaration({ kind: "ordinary-card" }),
  ]) {
    const { tavern } = createTavern({ raw: rawCard(invalid) });
    const reader = createHostTargetCardContextReader({ tavern });
    await assert.rejects(
      reader({ gameId: "game-001" }),
      error => error?.code === "TARGET_CARD_DECLARATION_UNSUPPORTED",
    );
  }
});

test("reader rejects a card edited between revision capture and raw-card read", async () => {
  const { tavern, calls } = createTavern({ revisions: [7, 8] });
  const reader = createHostTargetCardContextReader({ tavern });

  await assert.rejects(
    reader({ gameId: "game-001" }),
    error => error?.code === "TARGET_CARD_CHANGED_DURING_READ",
  );
  assert.deepEqual(calls.map(call => call[0]), [
    "getGameCardId",
    "cardRevision",
    "readCardRaw",
    "cardRevision",
  ]);
});

test("reader does not treat a malformed raw card or a non-integer revision as valid", async () => {
  const malformed = createTavern({ raw: { name: "Broken" } });
  const reader1 = createHostTargetCardContextReader({ tavern: malformed.tavern });
  await assert.rejects(
    reader1({ gameId: "game-001" }),
    error => error?.code === "TARGET_CARD_RAW_INVALID",
  );

  const badRevision = createTavern({ revisions: ["7", "7"] });
  const reader2 = createHostTargetCardContextReader({ tavern: badRevision.tavern });
  await assert.rejects(
    reader2({ gameId: "game-001" }),
    error => error?.code === "TARGET_CARD_REVISION_INVALID",
  );
});

test("reader respects cancellation between host API calls", async () => {
  const { tavern, calls } = createTavern();
  const reader = createHostTargetCardContextReader({ tavern });
  const controller = new AbortController();
  tavern.getGameCardId = async function (args) {
    assert.strictEqual(this, tavern);
    calls.push(["getGameCardId", structuredClone(args)]);
    controller.abort(new Error("cancelled"));
    return "cards/imported-character";
  };

  await assert.rejects(
    reader({ gameId: "game-001", signal: controller.signal }),
    /cancelled/,
  );
  assert.deepEqual(calls.map(call => call[0]), ["getGameCardId"]);
});

test("creation resolver passes the trusted card declaration to compatibility resolution", async () => {
  const { tavern } = createTavern();
  const readTargetCard = createHostTargetCardContextReader({ tavern });
  let received;
  const resolve = createHostTargetCardCreationContextResolver({
    readTargetCard,
    async resolveCompatibilityContext(input) {
      received = input;
      return {
        eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
        compatibilitySnapshot: { providerKey: "flyleaf-program:life-simulation", catalogVersion: "1.0.0" },
        runtimeLink: {
          gameId: input.gameId,
          providerKey: "flyleaf-program:life-simulation",
          gameModeVersion: 1,
        },
      };
    },
  });

  const result = await resolve({ gameId: "game-001", input: null });

  assert.equal(received.targetCardContext.targetCard.cardId, "cards/imported-character");
  assert.deepEqual(received.targetCardContext.capabilityDeclaration, declaration());
  assert.equal(result.targetCard.cardId, "cards/imported-character");
  assert.equal(result.targetCardRevision, 7);
  assert.deepEqual(result.eligibleProfiles, [{ id: "life-simulation", version: "1.0.0" }]);
});

test("compatibility resolver cannot redirect the trusted target card or revision", async () => {
  const { tavern } = createTavern();
  const readTargetCard = createHostTargetCardContextReader({ tavern });
  const resolve = createHostTargetCardCreationContextResolver({
    readTargetCard,
    async resolveCompatibilityContext() {
      return {
        targetCard: { cardId: "cards/forged" },
        targetCardRevision: "r999",
        eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
        compatibilitySnapshot: {},
        runtimeLink: {
          gameId: "game-001",
          providerKey: "flyleaf-program:life-simulation",
          gameModeVersion: 1,
        },
      };
    },
  });

  const result = await resolve({ gameId: "game-001", input: null });

  assert.equal(result.targetCard.cardId, "cards/imported-character");
  assert.equal(result.targetCardRevision, 7);
});

test("creation resolver rejects incompatible or incomplete resolver output", async () => {
  const { tavern } = createTavern();
  const readTargetCard = createHostTargetCardContextReader({ tavern });
  const resolve = createHostTargetCardCreationContextResolver({
    readTargetCard,
    async resolveCompatibilityContext() {
      return { eligibleProfiles: [] };
    },
  });

  await assert.rejects(
    resolve({ gameId: "game-001" }),
    error => error?.code === "TARGET_CARD_COMPATIBILITY_CONTEXT_INVALID",
  );
});

test("creation resolver requires the DSH-bound gameId and a trusted compatibility resolver", async () => {
  assert.throws(
    () => createHostTargetCardCreationContextResolver({ resolveCompatibilityContext() {} }),
    /readTargetCard/,
  );
  assert.throws(
    () => createHostTargetCardCreationContextResolver({ readTargetCard() {} }),
    /resolveCompatibilityContext/,
  );
});

test("creation resolver does not trust card identifiers or revisions from caller input", async () => {
  const { tavern } = createTavern();
  const readTargetCard = createHostTargetCardContextReader({ tavern });
  let seen;
  const resolve = createHostTargetCardCreationContextResolver({
    readTargetCard,
    async resolveCompatibilityContext(input) {
      seen = input;
      return {
        eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
        compatibilitySnapshot: { cardId: "cards/imported-character", cardRevision: 7 },
        runtimeLink: {
          gameId: input.gameId,
          providerKey: "flyleaf-program:life-simulation",
          gameModeVersion: 1,
        },
      };
    },
  });

  const result = await resolve({
    gameId: "game-001",
    input: {
      targetCard: { cardId: "cards/attacker" },
      targetCardRevision: 99,
    },
  });

  assert.equal(result.targetCard.cardId, "cards/imported-character");
  assert.equal(result.targetCardRevision, 7);
  assert.equal(seen.targetCardContext.targetCard.cardId, "cards/imported-character");
});
