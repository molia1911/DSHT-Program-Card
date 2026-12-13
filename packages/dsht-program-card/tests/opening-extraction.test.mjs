import test from "node:test";
import assert from "node:assert/strict";

import {
  createOpeningAnalysisService,
} from "../src/services/opening-analysis.mjs";
import {
  OPENING_EXTRACTION_SCHEMA_VERSION,
  OPENING_EXTRACTION_SLOT_CATALOG,
  validateOpeningExtraction,
} from "../src/services/opening-extraction.mjs";

function rawCard(data = {}) {
  return {
    kind: "dsh-card",
    version: 1,
    raw: {
      data: {
        name: "海边的旅店",
        description: "你是海边旅店的老板，与旧友重逢。",
        tags: ["现代", "生活流"],
        scenario: "清晨，旅店刚开门，客人即将到来。",
        first_mes: "清晨，你把旅店的门推开，海风灌了进来。",
        alternate_greetings: [
          "傍晚，旧友拖着一只旅行箱站在门口。",
        ],
        extensions: {},
        character_book: {
          entries: [{
            comment: "人物·旧友",
            keys: ["旧友", "重逢"],
            content: "旧友与玩家在旅店里重逢，情感关系仍然暧昧。",
            constant: true,
            enabled: true,
          }],
        },
        ...data,
      },
    },
  };
}

function worldbookEntries(values) {
  return values.map((value, index) => ({
    sourceUid: index,
    title: value.title,
    primaryKeys: value.keys ?? [],
    secondaryKeys: [],
    content: value.content ?? "",
    constant: value.constant !== false,
    enabled: true,
  }));
}

function createHarness({
  card = rawCard(),
  entries = [
    {
      title: "人物·旧友",
      keys: ["旧友", "重逢"],
      content: "旧友与玩家在旅店里重逢，情感关系仍然暧昧。",
    },
    {
      title: "地点·海边旅店",
      keys: ["旅店", "海边"],
      content: "海边旅店位于当代小镇，是旅行的起点。",
    },
  ],
  worldbooks = true,
} = {}) {
  const calls = [];
  const sourceRows = [{
    kind: "card",
    cardPath: "cards/current",
    name: "当前人物卡世界书",
    entryCount: entries.length,
    enabledCount: entries.length,
    updatedAt: 1,
  }];
  const projectedEntries = worldbookEntries(entries);
  const tavern = {
    async getGameCardId({ gameId }) {
      calls.push(["getGameCardId", gameId]);
      return "cards/current";
    },
    async cardRevision({ card: cardId }) {
      calls.push(["cardRevision", cardId]);
      return 7;
    },
    async readCardRaw({ card: cardId }) {
      calls.push(["readCardRaw", cardId]);
      return structuredClone(card);
    },
    runTask() {
      throw new Error("Opening extraction must not call the host model");
    },
  };
  if (worldbooks) {
    tavern.listWorldbooks = async () => {
      calls.push(["listWorldbooks"]);
      return structuredClone(sourceRows);
    };
    tavern.readWorldbook = async ({ path }) => {
      calls.push(["readWorldbook", path]);
      return {
        source: { kind: "card", cardPath: "cards/current" },
        name: "当前人物卡世界书",
        revision: 3,
        globalEnabled: false,
        entries: structuredClone(projectedEntries),
      };
    };
  }
  return {
    calls,
    tavern,
    service: createOpeningAnalysisService({ tavern }),
  };
}

function field(extraction, slotId) {
  return extraction.fields.find(item => item.slotId === slotId);
}

function candidateValues(item) {
  return item.valueCandidates.map(candidate => candidate.value);
}

test("local extraction returns bounded, evidence-backed opening fields", async () => {
  const harness = createHarness();
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const extraction = analysis.extraction;

  assert.equal(extraction.schemaVersion, OPENING_EXTRACTION_SCHEMA_VERSION);
  assert.equal(extraction.analysisId, analysis.analysisId);
  assert.equal(
    extraction.fields.length,
    OPENING_EXTRACTION_SLOT_CATALOG.length,
  );
  assert.equal(
    field(extraction, "protagonist.identity").valueCandidates[0].value,
    "海边旅店的老板",
  );
  assert.deepEqual(candidateValues(field(extraction, "scene.location")), [
    "海边旅店",
  ]);
  assert.deepEqual(candidateValues(field(extraction, "scene.time")), [
    "清晨",
  ]);
  assert.deepEqual(candidateValues(field(extraction, "cast.present")), [[
    "旧友",
  ]]);
  assert.equal(
    field(extraction, "relationships").valueCandidates[0].value[0].person,
    "旧友",
  );
  assert.equal(field(extraction, "scene.situation").status, "ready");
  assert.equal(field(extraction, "opening.text").status, "ambiguous");
  assert.equal(field(extraction, "opening.text").valueCandidates.length, 2);
  assert.equal(
    field(extraction, "engine.programVariables").status,
    "unsupported",
  );
  assert.equal(
    field(extraction, "protagonist.displayName").requiresAi,
    false,
  );
  assert.equal(
    field(extraction, "engine.programVariables").requiresAi,
    false,
  );
  assert.equal(
    extraction.aiRequestPlan.neededSlotIds.includes("scene.location"),
    false,
  );
  assert.equal(
    extraction.aiRequestPlan.neededSlotIds.includes("engine.programVariables"),
    false,
  );
  for (const slotId of extraction.aiRequestPlan.neededSlotIds) {
    const item = field(extraction, slotId);
    assert.equal(item.requiresAi, true);
    assert.notEqual(item.status, "ready");
    assert.notEqual(item.status, "unsupported");
  }
  assert.equal(extraction.aiRequestPlan.estimatedInputChars <= 6000, true);
  assert.equal(validateOpeningExtraction(extraction), true);
  assert.equal(
    harness.calls.some(call => call[0] === "runTask"),
    false,
  );
});

test("complex worldbooks remain excerpted and deterministic", async () => {
  const entries = [
    {
      title: "人物·旧友",
      keys: ["旧友", "重逢"],
      content: "旧友与玩家在旅店里重逢，情感关系仍然暧昧。",
    },
    {
      title: "地点·海边旅店",
      keys: ["旅店", "海边"],
      content: "海边旅店位于当代小镇，是旅行的起点。",
    },
    ...Array.from({ length: 30 }, (_, index) => ({
      title: "常驻资料 " + index,
      keys: ["日常"],
      content: "常驻世界设定正文 " + index + "，用于验证抽取输出必须有界。",
    })),
  ];
  const harness = createHarness({ entries });
  const first = await harness.service.analyzeOpening({ gameId: "game-1" });
  const second = await harness.service.analyzeOpening({ gameId: "game-1" });

  assert.deepEqual(first.extraction, second.extraction);
  assert.equal(first.extraction.sourceDigest, second.extraction.sourceDigest);
  assert.equal(
    JSON.stringify(first.extraction).includes("常驻世界设定正文 29"),
    false,
  );
  const excerptSizes = first.extraction.fields
    .flatMap(item => item.evidenceRefs)
    .map(ref => (ref.excerpt || "").length);
  assert.equal(excerptSizes.every(size => size <= 120), true);
});

test("section headings and meta openings do not become cast or scene facts", async () => {
  const entries = [
    {
      title: "# 角色定义",
      keys: ["角色定义"],
      content: "## 性别与关系配置\n第零阶段首回合确认{{user}}性别与伴侣状态。",
    },
    {
      title: "# 第零阶段：猎笼建造",
      keys: ["第零阶段"],
      content: "- 必须完成：至少1场完整深夜场景；至少2个日常场景。",
    },
    {
      title: "# 剧情推进规则",
      keys: ["规则"],
      content: "- 系统须不断制造{{user}}与伴侣的摩擦。",
    },
  ];
  const harness = createHarness({
    card: rawCard({
      scenario: "",
      first_mes: "# 请确认正则\n欢迎来到 0.9版本。\n请提供你的设定，推荐使用Claude模型。",
      alternate_greetings: [],
    }),
    entries,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const extraction = analysis.extraction;

  assert.equal(field(extraction, "cast.present").status, "missing");
  assert.equal(field(extraction, "relationships").status, "missing");
  assert.equal(field(extraction, "scene.situation").status, "missing");
  assert.deepEqual(candidateValues(field(extraction, "scene.location")), []);
});

test("CJK and English keywords share the same deterministic slot rules", async () => {
  const harness = createHarness({
    card: rawCard({
      name: "Old Inn",
      description: "You are a museum curator in the old city.",
      scenario: "Location: Old Inn. At dusk, you arrive with a travel bag.",
      first_mes: "At dusk, the old inn welcomes you.",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });

  assert.equal(
    field(analysis.extraction, "protagonist.identity").valueCandidates[0].value,
    "museum curator in the old city",
  );
  assert.equal(
    field(analysis.extraction, "scene.location").valueCandidates[0].value,
    "Old Inn",
  );
  assert.equal(
    field(analysis.extraction, "scene.time").valueCandidates[0].value,
    "dusk",
  );
});

test("conflicting local evidence stays ambiguous and is not silently resolved", async () => {
  const harness = createHarness({
    entries: [
      {
        title: "地点·海边旅店",
        keys: ["旅店", "海边"],
        content: "海边旅店位于当代小镇。",
      },
      {
        title: "地点·山间车站",
        keys: ["车站", "山间"],
        content: "山间车站是另一处可用开场地点。",
      },
    ],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const location = field(analysis.extraction, "scene.location");

  assert.equal(location.status, "ambiguous");
  assert.equal(location.requiresAi, false);
  assert.deepEqual(
    new Set(candidateValues(location)),
    new Set(["海边旅店", "山间车站"]),
  );
  assert.equal(
    analysis.extraction.diagnostics.some(item =>
      item.code === "OPENING_EXTRACTION_AMBIGUOUS"
      && item.slotId === "scene.location"),
    true,
  );
});

test("cards without narrative evidence keep fields missing without wasting AI", async () => {
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: "",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [],
    worldbooks: false,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });

  assert.equal(field(analysis.extraction, "protagonist.displayName").status, "missing");
  assert.equal(field(analysis.extraction, "scene.location").status, "missing");
  assert.equal(field(analysis.extraction, "opening.text").status, "missing");
  assert.equal(analysis.extraction.aiRequestPlan.neededSlotIds.length, 0);
  assert.equal(analysis.extraction.aiRequestPlan.estimatedInputChars, 0);
});

test("rule entries never become an AI or target-engine request in 6A", async () => {
  const harness = createHarness({
    entries: [{
      title: "规则·经济与时间",
      keys: ["规则", "经济"],
      content: "每日结算收入，并推进世界时间。",
    }],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const programVariables = field(
    analysis.extraction,
    "engine.programVariables",
  );

  assert.equal(programVariables.status, "unsupported");
  assert.equal(programVariables.valueCandidates.length, 0);
  assert.equal(programVariables.requiresAi, false);
  assert.equal(
    analysis.extraction.aiRequestPlan.neededSlotIds.includes(
      "engine.programVariables",
    ),
    false,
  );
});

test("validation rejects unknown slots, forged origins, and overlong values", async () => {
  const harness = createHarness();
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const extraction = analysis.extraction;
  const allowedSourceIds = new Set(
    analysis.sourceScope.selectedSources.map(source => source.sourceId),
  );
  const allowedOpeningIds = new Set(
    analysis.openings.map(opening => opening.openingId),
  );

  const unknown = structuredClone(extraction);
  unknown.fields[0].slotId = "unknown.slot";
  assert.throws(
    () => validateOpeningExtraction(unknown, {
      allowedSourceIds,
      allowedOpeningIds,
    }),
    error => error?.code === "OPENING_EXTRACTION_SLOT_UNKNOWN",
  );

  const forged = structuredClone(extraction);
  forged.fields[1].valueCandidates[0].origin = "untrusted";
  assert.throws(
    () => validateOpeningExtraction(forged, {
      allowedSourceIds,
      allowedOpeningIds,
    }),
    error => error?.code === "OPENING_EXTRACTION_ORIGIN_INVALID",
  );

  const overlong = structuredClone(extraction);
  overlong.fields[1].valueCandidates[0].value = "x".repeat(241);
  assert.throws(
    () => validateOpeningExtraction(overlong, {
      allowedSourceIds,
      allowedOpeningIds,
    }),
    error => error?.code === "OPENING_EXTRACTION_VALUE_INVALID",
  );
});
