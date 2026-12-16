import test from "node:test";
import assert from "node:assert/strict";

import {
  createOpeningAnalysisService,
} from "../src/services/opening-analysis.mjs";

function rawCard(overrides = {}) {
  return {
    kind: "dsh-card",
    version: 1,
    raw: {
      data: {
        name: "海边的旅店",
        description: "当代小镇生活，经营旅店，与旧友重逢。",
        tags: ["现代", "生活流"],
        scenario: "旅店刚开门，客人即将到来。",
        first_mes: "清晨，你把旅店的门推开，海风灌了进来。",
        alternate_greetings: [
          "傍晚，旧友拖着一只旅行箱站在门口。",
        ],
        extensions: {},
        character_book: {
          entries: [{
            comment: "登场人物",
            keys: ["旧友", "旅店"],
            content: "旧友在旅行途中来到小镇，与玩家重逢。",
            constant: true,
            enabled: true,
          }],
        },
        ...overrides,
      },
    },
  };
}

function createHarness({
  card = rawCard(),
  rows,
  revisions,
  worldbooks = true,
  playerName,
  defaultPlayerName,
} = {}) {
  const calls = [];
  let revisionIndex = 0;
  const sourceRows = rows ?? [{
    kind: "card",
    cardPath: "cards/current",
    name: "海边的旅店世界书",
    entryCount: 14,
    enabledCount: 14,
    updatedAt: 1,
  }, {
    kind: "standalone",
    path: "worldbooks/other.json",
    name: "未启用来源",
    globalEnabled: false,
    entryCount: 2,
    enabledCount: 2,
    updatedAt: 2,
  }];
  const entries = Array.from({ length: 14 }, (_, index) => ({
    sourceUid: index,
    title: index === 0 ? "人物·旧友" : index === 1 ? "地点·海边旅店" : "常驻资料 " + index,
    primaryKeys: index === 0 ? ["旧友", "重逢"] : index === 1 ? ["旅店", "海边"] : [],
    secondaryKeys: [],
    content: index === 0
      ? "旧友与玩家在旅店里重逢，情感关系仍然暧昧。"
      : index === 1
        ? "海边旅店位于当代小镇，是旅行的起点。"
        : "常驻世界设定正文 " + index + "，用于验证输出必须有界。",
    constant: true,
    enabled: true,
  }));
  const tavern = {
    async getGameCardId({ gameId }) {
      calls.push(["getGameCardId", gameId]);
      return gameId === "game-1" ? "cards/current" : null;
    },
    async cardRevision({ card }) {
      calls.push(["cardRevision", card]);
      const values = revisions ?? [3];
      const value = values[Math.min(revisionIndex, values.length - 1)];
      revisionIndex += 1;
      return value;
    },
    async readCardRaw({ card: cardId }) {
      calls.push(["readCardRaw", cardId]);
      return structuredClone(card);
    },
  };
  if (playerName !== undefined) {
    tavern.getPlayerName = async ({ gameId }) => {
      calls.push(["getPlayerName", gameId]);
      return playerName;
    };
  }
  if (defaultPlayerName !== undefined) {
    tavern.getDefaultPlayerName = async () => {
      calls.push(["getDefaultPlayerName"]);
      return defaultPlayerName;
    };
  }
  if (worldbooks) {
    tavern.listWorldbooks = async () => {
      calls.push(["listWorldbooks"]);
      return structuredClone(sourceRows);
    };
    tavern.readWorldbook = async ({ path }) => {
      calls.push(["readWorldbook", path]);
      return {
        source: path === "worldbooks/global.json"
          ? { kind: "standalone", path }
          : { kind: "card", cardPath: "cards/current" },
        name: path === "worldbooks/global.json"
          ? "全局世界书"
          : "海边的旅店世界书",
        revision: 8,
        globalEnabled: false,
        entries: structuredClone(entries),
      };
    };
  }
  return {
    calls,
    service: createOpeningAnalysisService({ tavern }),
  };
}

test("ordinary cards are analyzed without a program-card marker", async () => {
  const harness = createHarness();
  const result = await harness.service.analyzeOpening({ gameId: "game-1" });

  assert.equal(result.schemaVersion, 1);
  assert.equal(result.card.cardId, "cards/current");
  assert.equal(result.card.revision, 3);
  assert.equal(result.styleProfile.worldBases[0].id, "realistic");
  assert.equal(result.styleProfile.worldBases[0].evidence.length > 0, true);
  assert.equal(result.openings.length, 2);
  assert.equal(result.openingCatalog.presetCount, 2);
  assert.equal(result.openingCatalog.presets[0].sourceRef.cardId, "cards/current");
  assert.equal(result.openingCatalog.presets[0].sourceRef.cardRevision, 3);
  assert.equal(typeof result.openingCatalog.digest, "string");
  assert.equal(
    result.openings[0].content,
    "清晨，你把旅店的门推开，海风灌了进来。",
  );
  assert.equal(result.sourceScope.coverage, "enough");
  assert.equal(result.sourceScope.selectedSources.length, 1);
  assert.equal(
    result.sourceScope.availableSources.some(source => source.name === "未启用来源"),
    false,
  );
  assert.equal(result.slotCandidates.length, 6);
  assert.equal(result.capabilityHypothesis.sandbox.status, "unsupported");
  assert.equal(result.readPolicy.persisted, false);
  assert.equal(JSON.stringify(result).includes("常驻世界设定正文 13"), false);
  assert.equal(JSON.stringify(result).includes("常驻世界设定正文 10"), false);
});

test("opening identity macros resolve from the game player and card name", async () => {
  const original = rawCard({
    first_mes: "{{user}}推开{{char}}的门，<user>回头，{{ USER }}看见"
      + "{user}与{/user}。",
    alternate_greetings: ["{{Char}}说：欢迎回来，{{user}}。"],
    extensions: {
      dshcard: {
        openingPresets: [{
          label: "宏预设",
          content: "{{user}}在{{char}}前停留。",
        }],
      },
    },
  });
  const harness = createHarness({
    card: original,
    playerName: "阿澈",
    defaultPlayerName: "默认旅人",
  });
  const result = await harness.service.analyzeOpening({ gameId: "game-1" });

  assert.equal(
    result.openings[0].content,
    "阿澈推开海边的旅店的门，阿澈回头，阿澈看见{user}与{/user}。",
  );
  assert.equal(
    result.openings[1].content,
    "海边的旅店说：欢迎回来，阿澈。",
  );
  assert.equal(
    result.openings[2].content,
    "阿澈在海边的旅店前停留。",
  );
  const serialized = JSON.stringify({
    openings: result.openings,
    presets: result.openingCatalog.presets,
  });
  assert.equal(serialized.includes("{{user}}"), false);
  assert.equal(serialized.includes("{{char}}"), false);
  assert.equal(serialized.includes("{user}与{/user}"), true);
  assert.deepEqual(
    harness.calls.filter(call => call[0] === "getPlayerName"),
    [["getPlayerName", "game-1"]],
  );
  assert.equal(
    original.raw.data.first_mes.includes("{{user}}"),
    true,
  );
});

test("card-scoped opening analysis uses the default player name and fallback", async () => {
  const card = rawCard({
    first_mes: "{{user}}走进{{char}}。",
    alternate_greetings: [],
  });
  const withDefault = createHarness({
    card,
    defaultPlayerName: "默认旅人",
  });
  const result = await withDefault.service.analyzeCard({
    cardId: "cards/current",
  });
  assert.equal(result.openings[0].content, "默认旅人走进海边的旅店。");
  assert.equal(
    withDefault.calls.some(call => call[0] === "getPlayerName"),
    false,
  );

  const fallback = createHarness({ card });
  const fallbackResult = await fallback.service.analyzeCard({
    cardId: "cards/current",
  });
  assert.equal(fallbackResult.openings[0].content, "你走进海边的旅店。");
});

test("opening analysis does not lookup player names without identity macros", async () => {
  const harness = createHarness({
    playerName: "阿澈",
    defaultPlayerName: "默认旅人",
  });
  const result = await harness.service.analyzeOpening({ gameId: "game-1" });
  assert.equal(
    result.openings[0].content,
    "清晨，你把旅店的门推开，海风灌了进来。",
  );
  assert.equal(
    harness.calls.some(call => call[0] === "getPlayerName"),
    false,
  );
  assert.equal(
    harness.calls.some(call => call[0] === "getDefaultPlayerName"),
    false,
  );
});

test("fantasy labels do not automatically enable a sandbox opening", async () => {
  const harness = createHarness({
    card: rawCard({
      tags: ["奇幻", "魔法"],
      description: "魔法学院里的当代校园生活。",
      extensions: {
        dsh_tavern: { gameMode: "{{GAME_MODE}}" },
      },
    }),
  });
  const result = await harness.service.analyzeOpening({ gameId: "game-1" });

  assert.equal(
    result.styleProfile.worldBases.some(item => item.id === "fantasy"),
    true,
  );
  assert.notEqual(result.capabilityHypothesis.sandbox.status, "available");
  assert.equal(result.capabilityHypothesis.scene.status, "partial");
});

test("analysis binds the selected opening id and digest into the current analysis", async () => {
  const harness = createHarness();
  const initial = await harness.service.analyzeOpening({ gameId: "game-1" });
  const selected = initial.openingCatalog.presets[1];
  const bound = await harness.service.analyzeOpening({
    gameId: "game-1",
    selectedOpeningId: selected.presetId,
    selectedOpeningDigest: selected.contentDigest,
  });

  assert.equal(bound.selectedOpening.presetId, selected.presetId);
  assert.equal(bound.selectedOpening.contentDigest, selected.contentDigest);
  assert.notEqual(bound.analysisId, initial.analysisId);
  assert.equal(
    bound.extraction.fields.find(field =>
      field.slotId === "opening.text").valueCandidates[0].value.openingId,
    initial.openings[1].openingId,
  );
  await assert.rejects(
    harness.service.analyzeOpening({
      gameId: "game-1",
      selectedOpeningId: selected.presetId,
      selectedOpeningDigest: "sha256:" + "0".repeat(64),
    }),
    error => error?.code === "OPENING_ANALYSIS_OPENING_CHANGED",
  );
});

test("the player can narrow the worldbook scope with stable source ids", async () => {
  const harness = createHarness({
    rows: [{
      kind: "card",
      cardPath: "cards/current",
      name: "海边的旅店世界书",
      entryCount: 14,
      enabledCount: 14,
      updatedAt: 1,
    }, {
      kind: "standalone",
      path: "worldbooks/global.json",
      name: "全局世界书",
      globalEnabled: true,
      entryCount: 2,
      enabledCount: 2,
      updatedAt: 2,
    }],
  });
  const initial = await harness.service.analyzeOpening({ gameId: "game-1" });
  const source = initial.sourceScope.availableSources.find(
    item => item.name === "全局世界书",
  );
  const narrowed = await harness.service.analyzeOpening({
    gameId: "game-1",
    selectedSourceIds: [source.sourceId],
  });

  assert.equal(narrowed.sourceScope.selectedSources.length, 1);
  assert.equal(narrowed.sourceScope.selectedSources[0].name, "全局世界书");
  assert.equal(
    harness.calls.filter(call => call[0] === "readWorldbook").length,
    3,
  );
});

test("unknown and excessive source selections fail closed", async () => {
  const harness = createHarness();

  await assert.rejects(
    harness.service.analyzeOpening({
      gameId: "game-1",
      selectedSourceIds: ["source:unknown"],
    }),
    error => error?.code === "OPENING_ANALYSIS_SOURCE_INVALID",
  );
  await assert.rejects(
    harness.service.analyzeOpening({
      gameId: "game-1",
      selectedSourceIds: Array.from({ length: 7 }, (_, index) => "source:" + index),
    }),
    error => error?.code === "OPENING_ANALYSIS_SOURCE_LIMIT",
  );
});

test("a card revision change invalidates the analysis", async () => {
  const harness = createHarness({ revisions: [3, 4] });

  await assert.rejects(
    harness.service.analyzeOpening({ gameId: "game-1" }),
    error => error?.code === "OPENING_ANALYSIS_CARD_CHANGED",
  );
});

test("card-only analysis remains available when the host has no worldbook API", async () => {
  const harness = createHarness({ worldbooks: false });
  const result = await harness.service.analyzeOpening({ gameId: "game-1" });

  assert.equal(result.sourceScope.selectedSources.length, 0);
  assert.equal(result.sourceScope.coverage, "partial");
  assert.equal(
    result.diagnostics.some(item =>
      item.code === "OPENING_ANALYSIS_WORLDBOOKS_UNAVAILABLE"),
    true,
  );
});

test("analysis fails when the current game has no readable card", async () => {
  const harness = createHarness();

  await assert.rejects(
    harness.service.analyzeOpening({ gameId: "game-without-card" }),
    error => error?.code === "OPENING_ANALYSIS_CURRENT_CARD_REQUIRED",
  );
});
