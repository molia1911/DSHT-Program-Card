import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import {
  createJourneyNarrativeContextReader,
} from "../journey-narrative-context.mjs";

function card(overrides = {}) {
  return {
    name: "Travel Card",
    data: {
      name: "Travel Card",
      first_mes: "She watched the road without speaking.",
      description: "A quiet roadside opening.",
      personality: "Restrained",
      scenario: "A journey after an unresolved conversation.",
      character_book: {
        entries: [
          {
            comment: "Core",
            content: "Core relationship context.",
            enabled: true,
          },
          {
            comment: "Later",
            content: "Later story context.",
            enabled: true,
          },
          {
            comment: "Disabled",
            content: "Must not be included.",
            enabled: false,
          },
        ],
      },
      ...overrides,
    },
  };
}

function tavern({
  boundCardId = "card-001",
  revisions = [3, 3],
  rawCard = card(),
  worldbooks = new Map(),
} = {}) {
  const revisionQueue = [...revisions];
  return {
    async getGameCardId({ gameId }) {
      assert.equal(gameId, "game-001");
      return boundCardId;
    },
    async cardRevision({ card: cardId }) {
      assert.equal(cardId, "card-001");
      const value = revisionQueue.shift();
      if (value instanceof Error) throw value;
      return value;
    },
    async readCardRaw({ card: cardId }) {
      assert.equal(cardId, "card-001");
      return rawCard;
    },
    async readWorldbook({ path }) {
      const result = worldbooks.get(path);
      if (!result) throw new Error("missing worldbook");
      return structuredClone(result);
    },
  };
}

function digest(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

test("journey narrative context reads only the bound card and requested entries", async () => {
  const reader = createJourneyNarrativeContextReader({ tavern: tavern() });
  const result = await reader({
    gameId: "game-001",
    expectedCardId: "card-001",
    expectedCardRevision: 3,
    entryTitles: ["Later", "Core"],
  });

  assert.equal(result.cardId, "card-001");
  assert.equal(result.cardRevision, 3);
  assert.equal(result.cardName, "Travel Card");
  assert.equal(result.openingId, "primary");
  assert.equal(result.openingLabel, "She watched the road without speaking.");
  assert.match(result.opening, /without speaking/);
  assert.equal(result.personality, "Restrained");
  assert.deepEqual(result.worldbook, [
    { title: "Later", content: "Later story context." },
    { title: "Core", content: "Core relationship context." },
  ]);
  assert.match(result.fingerprint, /^sha256:[a-f0-9]{64}$/);
});

test("journey narrative context reads the selected alternate greeting", async () => {
  const reader = createJourneyNarrativeContextReader({
    tavern: tavern({
      rawCard: card({
        alternate_greetings: [
          "The train entered the tunnel before she answered.",
        ],
      }),
    }),
  });
  const result = await reader({
    gameId: "game-001",
    expectedCardId: "card-001",
    expectedCardRevision: 3,
    entryTitles: ["Core"],
    openingId: "alternate-1",
  });

  assert.equal(result.openingId, "alternate-1");
  assert.equal(
    result.openingLabel,
    "The train entered the tunnel before she answered.",
  );
  assert.match(result.opening, /^The train entered the tunnel/);
  assert.doesNotMatch(result.opening, /watched the road/);
});

test("journey narrative context produces a stable fingerprint on repeated reads", async () => {
  const reader = createJourneyNarrativeContextReader({
    tavern: tavern({ revisions: [3, 3, 3, 3] }),
  });
  const request = {
    gameId: "game-001",
    expectedCardId: "card-001",
    expectedCardRevision: 3,
    entryTitles: ["Core", "Later"],
  };

  const first = await reader(request);
  const second = await reader(request);

  assert.equal(second.fingerprint, first.fingerprint);
  assert.deepEqual(second.worldbook, first.worldbook);
});

test("journey narrative context fails closed when a required entry is missing or empty", async () => {
  for (const entries of [
    [{
      comment: "Core",
      content: "Core relationship context.",
      enabled: true,
    }],
    [
      {
        comment: "Core",
        content: "Core relationship context.",
        enabled: true,
      },
      {
        comment: "Later",
        content: "   ",
        enabled: true,
      },
    ],
    [
      {
        comment: "Core",
        content: "Core relationship context.",
        enabled: true,
      },
      {
        comment: "Later",
        content: "Disabled content must not be used.",
        enabled: false,
      },
    ],
  ]) {
    const reader = createJourneyNarrativeContextReader({
      tavern: tavern({
        rawCard: card({
          character_book: { entries },
        }),
      }),
    });
    await assert.rejects(
      reader({
        gameId: "game-001",
        expectedCardId: "card-001",
        expectedCardRevision: 3,
        entryTitles: ["Core", "Later"],
      }),
      error => error?.code === "JOURNEY_NARRATIVE_WORLDBOOK_MISSING"
        && error.details?.titles?.includes("Later")
        && error.message.includes("Later"),
    );
  }
});

test("journey narrative context rejects ambiguous duplicate worldbook titles", async () => {
  const reader = createJourneyNarrativeContextReader({
    tavern: tavern({
      rawCard: card({
        character_book: {
          entries: [
            {
              comment: "Core",
              content: "First core context.",
              enabled: true,
            },
            {
              comment: "Core",
              content: "Second core context.",
              enabled: true,
            },
          ],
        },
      }),
    }),
  });

  await assert.rejects(
    reader({
      gameId: "game-001",
      expectedCardId: "card-001",
      expectedCardRevision: 3,
      entryTitles: ["Core"],
    }),
    error => error?.code === "JOURNEY_NARRATIVE_WORLDBOOK_AMBIGUOUS"
      && error.details?.titles?.[0] === "Core"
      && error.message.includes("Core"),
  );
});

test("journey narrative context rejects duplicate requested entry titles", async () => {
  const reader = createJourneyNarrativeContextReader({ tavern: tavern() });
  await assert.rejects(
    reader({
      gameId: "game-001",
      expectedCardId: "card-001",
      expectedCardRevision: 3,
      entryTitles: ["Core", "Core"],
    }),
    error => error?.code === "JOURNEY_NARRATIVE_ENTRY_LIST_INVALID",
  );
});

test("journey narrative context resolves entries selected from card and standalone worldbooks", async () => {
  const standaloneContent = "Standalone world rule.";
  const reader = createJourneyNarrativeContextReader({
    tavern: tavern({
      worldbooks: new Map([[
        "worldbooks/rules.json",
        {
          source: { kind: "standalone", path: "worldbooks/rules.json" },
          entries: [{
            ref: "entry:rule",
            sourceUid: 9,
            title: "World rule",
            content: standaloneContent,
            enabled: true,
          }],
        },
      ]]),
    }),
  });

  const result = await reader({
    gameId: "game-001",
    expectedCardId: "card-001",
    expectedCardRevision: 3,
    entryTitles: [],
    materialSources: [{
      sourceId: "source:card",
      kind: "card",
      path: "card-001",
      entryRefs: [{
        entryId: "entry:core",
        title: "Core",
        payloadDigest: digest("Core relationship context."),
      }],
    }, {
      sourceId: "source:standalone",
      kind: "standalone",
      path: "worldbooks/rules.json",
      entryRefs: [{
        entryId: "entry:rule",
        sourceUid: 9,
        ref: "entry:rule",
        title: "World rule",
        payloadDigest: digest(standaloneContent),
      }],
    }],
  });

  assert.deepEqual(result.worldbook, [
    { title: "Core", content: "Core relationship context." },
    { title: "World rule", content: standaloneContent },
  ]);
});

test("journey narrative context matches a raw card entry id when the host projection adds a ref", async () => {
  const reader = createJourneyNarrativeContextReader({
    tavern: tavern({
      rawCard: card({
        character_book: {
          entries: [{
            id: 0,
            comment: "Core",
            content: "Core relationship context.",
            enabled: true,
          }],
        },
      }),
    }),
  });

  const result = await reader({
    gameId: "game-001",
    expectedCardId: "card-001",
    expectedCardRevision: 3,
    entryTitles: [],
    materialSources: [{
      sourceId: "source:card",
      kind: "card",
      path: "card-001",
      entryRefs: [{
        entryId: "sha256:entry",
        sourceUid: 0,
        ref: "entry:0",
        title: "Core",
        payloadDigest: digest("Core relationship context."),
      }],
    }],
  });

  assert.deepEqual(result.worldbook, [{
    title: "Core",
    content: "Core relationship context.",
  }]);
});

test("journey narrative context rejects a selected entry changed after Draft confirmation", async () => {
  const reader = createJourneyNarrativeContextReader({ tavern: tavern() });

  await assert.rejects(
    reader({
      gameId: "game-001",
      expectedCardId: "card-001",
      expectedCardRevision: 3,
      entryTitles: [],
      materialSources: [{
        sourceId: "source:card",
        kind: "card",
        path: "card-001",
        entryRefs: [{
          entryId: "entry:core",
          title: "Core",
          payloadDigest: digest("old content"),
        }],
      }],
    }),
    error => error?.code === "JOURNEY_NARRATIVE_WORLDBOOK_CHANGED",
  );
});

test("journey narrative context rejects a different game-bound card", async () => {
  const reader = createJourneyNarrativeContextReader({
    tavern: tavern({ boundCardId: "card-other" }),
  });
  await assert.rejects(
    reader({
      gameId: "game-001",
      expectedCardId: "card-001",
      expectedCardRevision: 3,
      entryTitles: ["Core"],
    }),
    error => error?.code === "JOURNEY_NARRATIVE_CARD_CHANGED",
  );
});

test("journey narrative context rejects a card changed during the read", async () => {
  const reader = createJourneyNarrativeContextReader({
    tavern: tavern({ revisions: [3, 4] }),
  });
  await assert.rejects(
    reader({
      gameId: "game-001",
      expectedCardId: "card-001",
      expectedCardRevision: 3,
      entryTitles: ["Core"],
    }),
    error => error?.code === "JOURNEY_NARRATIVE_CARD_CHANGED",
  );
});

test("journey narrative context honors cancellation before the host read", async () => {
  let called = false;
  const reader = createJourneyNarrativeContextReader({
    tavern: {
      async getGameCardId() {
        called = true;
        return "card-001";
      },
      async cardRevision() {
        return 3;
      },
      async readCardRaw() {
        return card();
      },
    },
  });
  const controller = new AbortController();
  controller.abort(new Error("cancelled"));
  await assert.rejects(
    reader({
      gameId: "game-001",
      expectedCardId: "card-001",
      expectedCardRevision: 3,
      entryTitles: ["Core"],
      signal: controller.signal,
    }),
    /cancelled/,
  );
  assert.equal(called, false);
});
