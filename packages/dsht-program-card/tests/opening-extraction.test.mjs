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
          "傍晚，旧友拖着一只旅行箱站在海边旅店门口。",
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
    enabled: value.enabled !== false,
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
    enabledCount: entries.filter(entry => entry.enabled !== false).length,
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
  const initial = await harness.service.analyzeOpening({ gameId: "game-1" });
  const selectedOpeningId = initial.openings[1].openingId;
  const analysis = await harness.service.analyzeOpening({
    gameId: "game-1",
    selectedOpeningId,
  });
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
    "傍晚",
  ]);
  assert.deepEqual(candidateValues(field(extraction, "cast.present")), [[
    "旧友",
  ]]);
  assert.equal(
    field(extraction, "relationships").valueCandidates[0].value[0].person,
    "旧友",
  );
  assert.equal(field(extraction, "scene.situation").status, "ready");
  assert.equal(field(extraction, "opening.text").status, "ready");
  assert.equal(field(extraction, "opening.text").valueCandidates.length, 1);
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

test("opening evidence accepts the contract's 160-character label limit", async () => {
  const longLabel = "开".repeat(130);
  const harness = createHarness({
    card: rawCard({
      first_mes: longLabel + "\n" + "正文".repeat(170),
      alternate_greetings: [],
    }),
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const openingField = field(analysis.extraction, "opening.text");
  const openingCandidate = openingField.valueCandidates[0];
  const evidenceLabel = openingCandidate
    .evidenceRefs.find(ref => ref.kind === "card-opening").label;

  assert.equal(analysis.openingCatalog.presets[0].label.length, 130);
  assert.equal(openingCandidate.value.preview.length, 320);
  assert.equal(evidenceLabel.length, 130);
  assert.equal(validateOpeningExtraction(analysis.extraction), true);
});

test("selected narrative opening supplies stage facts and never leaks the HTML cover placeholder", async () => {
  const harness = createHarness({
    card: rawCard({
      scenario: "",
      first_mes: "```html\n<!doctype html><html><head><style>"
        + "body{color:#fff}".repeat(80)
        + "</style></head><body><h1>封面</h1></body></html>\n```",
      alternate_greetings: [
        "晚上，天赐回到凤来楼。林晚站在三楼走廊里等他，两人是多年未见的旧识。",
      ],
      character_book: { entries: [] },
    }),
    entries: [
      {
        title: "User成年",
        keys: [],
        content: "**姓名：** 天赐\n**性别：** 男",
      },
      {
        title: "人物·林晚",
        keys: ["林晚"],
        content: "林晚是凤来楼的旧识，与天赐多年未见。",
      },
      {
        title: "地点·凤来楼",
        keys: ["凤来楼"],
        content: "凤来楼是京城的酒楼，三楼走廊连接各处房间。",
      },
    ],
  });
  const initial = await harness.service.analyzeOpening({ gameId: "game-1" });
  assert.equal(initial.openings[0].preview.includes("HTML 展示内容"), true);
  assert.equal(
    candidateValues(field(initial.extraction, "scene.situation"))
      .some(value => String(value).includes("HTML 展示内容")),
    false,
  );

  const analysis = await harness.service.analyzeOpening({
    gameId: "game-1",
    selectedOpeningId: initial.openings[1].openingId,
  });
  const extraction = analysis.extraction;

  assert.equal(
    field(extraction, "protagonist.displayName").valueCandidates[0].value,
    "天赐",
  );
  assert.deepEqual(candidateValues(field(extraction, "cast.present")), [["林晚"]]);
  assert.deepEqual(candidateValues(field(extraction, "scene.location")), ["凤来楼"]);
  assert.deepEqual(candidateValues(field(extraction, "scene.time")), ["晚上"]);
  assert.match(
    field(extraction, "scene.situation").valueCandidates[0].value,
    /林晚/u,
  );
  assert.equal(analysis.selectedOpening.presetId, initial.openings[1].openingId);
  assert.equal(analysis.selectedOpening.usableForFacts, true);
});

test("composes relative day and daypart while extracting an explicit player role", async () => {
  const harness = createHarness({
    card: rawCard({
      description: "你叫天赐。天家独苗苗，老爹是京城最大的药商。",
      first_mes: "今天，晚上，天赐回到凤来楼。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [{
      title: "User成年",
      keys: [],
      content: "**姓名：** 天赐\n**性别：** 男",
    }],
  });
  const initial = await harness.service.analyzeOpening({ gameId: "game-1" });
  const analysis = await harness.service.analyzeOpening({
    gameId: "game-1",
    selectedOpeningId: initial.openings[0].openingId,
  });
  const extraction = analysis.extraction;

  assert.equal(
    field(extraction, "protagonist.identity").valueCandidates[0].value,
    "天家独苗",
  );
  assert.deepEqual(candidateValues(field(extraction, "scene.time")).slice(0, 2), [
    "今晚",
    "晚上",
  ]);
});

test("a selected cover or interview never becomes stage evidence", async () => {
  const harness = createHarness({
    card: rawCard({
      scenario: "清晨，海边旅店刚刚开门。",
      first_mes: "请选择你的身份、年龄和偏好。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [],
    worldbooks: false,
  });
  const initial = await harness.service.analyzeOpening({ gameId: "game-1" });
  const analysis = await harness.service.analyzeOpening({
    gameId: "game-1",
    selectedOpeningId: initial.openings[0].openingId,
  });
  const extraction = analysis.extraction;

  assert.equal(analysis.selectedOpening.usableForFacts, false);
  assert.equal(field(extraction, "cast.present").status, "missing");
  assert.equal(field(extraction, "scene.location").status, "missing");
  assert.equal(field(extraction, "scene.time").status, "missing");
  assert.equal(
    field(extraction, "scene.situation").valueCandidates.some(candidate =>
      String(candidate.value).includes("请选择")),
    false,
  );
});

test("selected narrative binds placeholder characters and rejects body-part pseudo-locations", async () => {
  const placeholderName = String.fromCharCode(123, 123)
    + ["PERSON", "7eszshls"].join("_")
    + String.fromCharCode(125, 125);
  const harness = createHarness({
    card: rawCard({
      scenario: "",
      first_mes: "深夜，天赐靠在凤来楼的枕头上。" + placeholderName + "刚从浴桶里爬出来，走进屋里。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [
      {
        title: "User成年",
        keys: [],
        content: "**姓名：** 天赐\n**性别：** 男",
      },
      {
        title: placeholderName,
        keys: [placeholderName, "如烟"],
        content: "如烟妈妈是凤来楼资历最老的窑姐儿。",
      },
      {
        title: "地点·柳巷",
        keys: [],
        content: "柳巷位于京城南城。".repeat(40)
          + "\n**凤来楼：**\n凤来楼是柳巷最繁华的销金窟，三层朱漆木楼。",
      },
    ],
  });
  const initial = await harness.service.analyzeOpening({ gameId: "game-1" });
  const analysis = await harness.service.analyzeOpening({
    gameId: "game-1",
    selectedOpeningId: initial.openings[0].openingId,
  });
  const location = field(analysis.extraction, "scene.location");
  const cast = field(analysis.extraction, "cast.present");
  const situation = field(analysis.extraction, "scene.situation");

  assert.equal(candidateValues(location).includes("怀里"), false);
  assert.equal(candidateValues(location).includes("房门的时候"), false);
  assert.equal(
    candidateValues(location).some(value => value.includes("凤来楼")),
    true,
  );
  assert.deepEqual(candidateValues(cast), [[placeholderName]]);
  assert.equal(
    String(situation.valueCandidates[0]?.value || "").length <= 240,
    true,
  );
});

test("relationships use explicit player-facing roles instead of character biographies", async () => {
  const motherName = String.fromCharCode(123, 123)
    + ["PERSON", "mother01"].join("_")
    + String.fromCharCode(125, 125);
  const strangerName = String.fromCharCode(123, 123)
    + ["PERSON", "stranger02"].join("_")
    + String.fromCharCode(125, 125);
  const harness = createHarness({
    card: rawCard({
      scenario: "",
      first_mes: "傍晚，天赐回到凤来楼。" + motherName + "迎上来，"
        + strangerName + "站在门边。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [
      {
        title: "User成年",
        keys: [],
        content: "**姓名：** 天赐\n**性别：** 男",
      },
      {
        title: motherName,
        keys: [motherName],
        content: "天赐的亲生母亲，四十三岁，掌管天家内宅。",
      },
      {
        title: strangerName,
        keys: [strangerName],
        content: "北方京城南郊屠户家庭出身，母亲早逝，家中三个兄弟。",
      },
    ],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const relationships = field(analysis.extraction, "relationships");

  assert.deepEqual(
    relationships.valueCandidates[0]?.value || [],
    [{ person: motherName, relation: "亲生母亲" }],
  );
  assert.equal(
    JSON.stringify(relationships.valueCandidates).includes("母亲早逝"),
    false,
  );
});

test("character profile titles, identity questions, and metadata do not become facts", async () => {
  const harness = createHarness({
    card: rawCard({
      description: "你是不是很喜欢看我的脚呀？",
      scenario: "",
      first_mes: "# Day 1\n夜\nTurn 1/3\n\n"
        + "放学铃响过四十分钟，高三306教室里终于静了下来。"
        + "你坐在靠窗的位置，Alice把书包放在桌边。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [
      {
        title: "【Alice】角色档案",
        keys: ["Alice"],
        content: "Alice是隔壁班的同学，与你是普通朋友。",
      },
    ],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const extraction = analysis.extraction;

  assert.equal(field(extraction, "protagonist.identity").status, "missing");
  assert.deepEqual(candidateValues(field(extraction, "cast.present")), [["Alice"]]);
  assert.equal(
    candidateValues(field(extraction, "scene.situation"))
      .some(value => String(value).startsWith("#") || String(value).includes("Turn 1/3")),
    false,
  );
  assert.equal(
    candidateValues(field(extraction, "scene.location"))
      .some(value => String(value).includes("306教室")),
    true,
  );
});

test("encrypted opening placeholders never become scene situations", async () => {
  const encrypted = String.fromCharCode(123, 123)
    + "//"
    + "a8c95eb715e292be:"
    + "x".repeat(120);
  const harness = createHarness({
    card: rawCard({
      scenario: encrypted,
      first_mes: "[真实世界模拟器-开局器]",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [],
    worldbooks: false,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });

  assert.equal(
    field(analysis.extraction, "scene.situation").status,
    "missing",
  );
});

test("long bodies provide match evidence without leaking into public excerpts", async () => {
  const filler = "旧城街景与楼内陈设。".repeat(24);
  const harness = createHarness({
    card: rawCard({
      scenario: "",
      first_mes: "深夜，你推门回到凤来楼，楼里只剩一盏灯。你沿着走廊走向房间。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [{
      title: "地点资料",
      keys: [],
      content: filler + "\n**凤来楼：**\n凤来楼是京城最有名的酒楼。",
    }],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const location = field(analysis.extraction, "scene.location");

  assert.deepEqual(candidateValues(location), ["凤来楼"]);
  assert.equal(
    location.evidenceRefs.every(ref => (ref.excerpt || "").length <= 120),
    true,
  );
  assert.equal(JSON.stringify(analysis).includes(filler), false);
});

test("title-only worldbook entries keep normalized, non-empty evidence", async () => {
  const harness = createHarness({
    entries: [{
      title: "  人物·旧友  ",
      keys: ["旧友"],
      content: "   ",
    }],
  });
  const initial = await harness.service.analyzeOpening({ gameId: "game-1" });
  const analysis = await harness.service.analyzeOpening({
    gameId: "game-1",
    selectedOpeningId: initial.openings[1].openingId,
  });
  const cast = field(analysis.extraction, "cast.present");
  assert.equal(cast.status, "ready");
  assert.ok(cast.evidenceRefs.some(ref =>
    ref.kind === "worldbook-entry"
    && ref.title === "人物·旧友"
    && ref.excerpt === "人物·旧友"));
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

test("structured state overrides narrative scene and player entries never leak identity macros", async () => {
  const placeholder = String.fromCharCode(123, 123)
    + ["PERSON", "bqptml3k"].join("_")
    + String.fromCharCode(125, 125);
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: [
        "午后的光落在教学楼的玻璃上，走廊被晒得发亮。"
          + "{{user}}把最后一本书塞进书包，拉上拉链。",
        "",
        "<UpdateVariable>",
        "<JSONPatch>",
        "世界:",
        "  当前场景: 别墅客厅",
        "  当前时间: \"07:30\"",
        "  时段: 上午",
        "  季节: 夏",
        "</JSONPatch>",
        "</UpdateVariable>",
        "<options>喊一声|换鞋|走进客厅</options>",
      ].join("\n"),
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [
      {
        title: "{{user}}",
        keys: [],
        content: "### 基本信息\n- **姓名**：{{user}}\n- **身份**：大学生 / "
          + placeholder + "的亲生儿子 / 财阀外孙",
      },
      {
        title: "地点·别墅客厅",
        keys: ["别墅客厅"],
        content: "别墅客厅位于别墅一层，落地窗外是花园。",
      },
    ],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const extraction = analysis.extraction;

  assert.equal(field(extraction, "protagonist.displayName").status, "missing");
  assert.equal(
    JSON.stringify(field(extraction, "protagonist.displayName"))
      .includes("{{user}}"),
    false,
  );
  assert.equal(
    field(extraction, "protagonist.identity").valueCandidates[0].value,
    "大学生",
  );
  assert.deepEqual(candidateValues(field(extraction, "scene.location")), [
    "别墅客厅",
  ]);
  assert.deepEqual(candidateValues(field(extraction, "scene.time")), [
    "上午 07:30",
  ]);
  const situation = field(extraction, "scene.situation")
    .valueCandidates[0].value;
  assert.match(situation, /别墅客厅/u);
  assert.match(situation, /上午 07:30/u);
  assert.equal(situation.includes("今天下午"), false);
  assert.equal(situation.includes("教学楼"), false);
  assert.equal(
    JSON.stringify(candidateValues(field(extraction, "scene.situation")))
      .includes("午后的光"),
    false,
  );
});

test("relative and daypart times only compose inside the same narrative sentence", async () => {
  const harness = createHarness({
    card: rawCard({
      scenario: "",
      first_mes: [
        "今天，天气有些阴沉。",
        "同桌问：“今天下午回来吗？”他没有回答。",
        "到了傍晚，他独自站在走廊尽头。",
      ].join("\n"),
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [],
    worldbooks: false,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const time = field(analysis.extraction, "scene.time");

  assert.deepEqual(candidateValues(time), ["傍晚"]);
  assert.equal(JSON.stringify(candidateValues(time)).includes("今天下午"), false);
  assert.equal(JSON.stringify(candidateValues(time)).includes("今天傍晚"), false);
});

test("long truncated openings still surface bounded tail state hints", async () => {
  const body = "走廊里的灯一盏盏亮起。" + "这是一段很长的叙事。".repeat(1301)
    + "\n<UpdateVariable>\n<JSONPatch>\n世界:\n  当前场景: 阁楼书房\n"
    + "  当前时间: 23:40\n  时段: 深夜\n</JSONPatch>\n</UpdateVariable>";
  const harness = createHarness({
    card: rawCard({
      scenario: "",
      first_mes: body,
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [],
    worldbooks: false,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const opening = analysis.openings[0];
  const extraction = analysis.extraction;

  assert.equal(opening.contentLength > opening.content.length, true);
  assert.deepEqual(opening.stateHints, {
    location: "阁楼书房",
    time: "23:40",
    daypart: "深夜",
  });
  assert.deepEqual(candidateValues(field(extraction, "scene.location")), [
    "阁楼书房",
  ]);
  assert.deepEqual(candidateValues(field(extraction, "scene.time")), [
    "深夜 23:40",
  ]);
  assert.equal(
    analysis.extraction.sourceDigest.startsWith("sha256:"),
    true,
  );
});

test("persona reservation keeps referenced characters and locations in crowded worldbooks", async () => {
  const entries = [
    {
      title: "{{user}}",
      keys: [],
      content: "- **姓名**：{{user}}\n- **身份**：学生",
    },
    {
      title: "{{user}}的房间",
      keys: [],
      content: "房间朝向花园。",
    },
    ...Array.from({ length: 85 }, (_, index) => ({
      title: "常驻资料 " + index,
      keys: ["常驻"],
      content: "常驻世界设定正文 " + index,
    })),
    {
      title: "人物·母亲",
      keys: ["母亲"],
      content: "母亲与玩家同住，经常照顾玩家的日常起居。",
    },
    {
      title: "地点·别墅客厅",
      keys: ["别墅客厅"],
      content: "别墅客厅位于一层，窗外是花园。",
    },
  ];
  const harness = createHarness({
    card: rawCard({
      scenario: "",
      first_mes: "上午，母亲在别墅客厅等你。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const titles = analysis.sourceScope.selectedEntries.map(entry => entry.title);

  assert.equal(titles[0], "{{user}}");
  assert.equal(titles.includes("人物·母亲"), true);
  assert.equal(titles.includes("地点·别墅客厅"), true);
  assert.deepEqual(
    candidateValues(field(analysis.extraction, "scene.location")),
    ["别墅客厅"],
  );
  assert.deepEqual(
    candidateValues(field(analysis.extraction, "cast.present")),
    [["母亲"]],
  );
  assert.equal(
    field(analysis.extraction, "protagonist.identity")
      .valueCandidates[0].value,
    "学生",
  );
});

test("explicit opening frame separates setup text from narrative and extracts its time and location", async () => {
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: [
        "**你将作为 你，在 今天下午 的 别墅客厅 开始。**",
        "**下午的阳光斜斜地打在教学楼的玻璃上，把走廊晒得有些刺眼。"
          + "你把最后一本书塞进书包，拉上拉链。**",
      ].join("\n"),
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [],
    worldbooks: false,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const extraction = analysis.extraction;

  assert.equal(field(extraction, "protagonist.displayName").status, "missing");
  assert.equal(field(extraction, "protagonist.identity").status, "missing");
  assert.deepEqual(candidateValues(field(extraction, "scene.location")), [
    "别墅客厅",
  ]);
  assert.deepEqual(candidateValues(field(extraction, "scene.time")), [
    "今天下午",
  ]);
  const situation = field(extraction, "scene.situation")
    .valueCandidates[0]?.value || "";
  assert.equal(situation.includes("你将作为"), false);
  assert.equal(situation.includes("下午的阳光"), true);
});

test("explicit role sentences extract protagonist identity, name, cast, location, and relationship", async () => {
  const playerName = "Sera";
  const friendName = String.fromCharCode(123, 123)
    + ["PERSON", "ally4m8p"].join("_")
    + String.fromCharCode(125, 125);
  const guardName = String.fromCharCode(123, 123)
    + ["PERSON", "guard9x1c"].join("_")
    + String.fromCharCode(125, 125);
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: "作为「失落的账簿审计员」的" + playerName
        + "，你在钟楼大厅里醒来。在场人物：" + friendName + "、莉亚。"
        + friendName + "是你的旧友。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [
      {
        title: "人物·" + friendName,
        keys: [friendName],
        content: friendName + "在钟楼值守，记录来访者。",
      },
      {
        title: "人物·莉亚",
        keys: ["莉亚"],
        content: "莉亚是钟楼大厅的抄写员。",
      },
      {
        title: "人物·" + guardName,
        keys: [guardName],
        content: guardName + "守在门外。",
      },
    ],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const extraction = analysis.extraction;

  assert.deepEqual(
    candidateValues(field(extraction, "protagonist.displayName")),
    [playerName],
  );
  assert.deepEqual(
    candidateValues(field(extraction, "protagonist.identity")),
    ["失落的账簿审计员"],
  );
  assert.deepEqual(candidateValues(field(extraction, "scene.location")), [
    "钟楼大厅",
  ]);
  const castValues = candidateValues(field(extraction, "cast.present"));
  assert.equal(castValues.length, 1);
  assert.deepEqual(new Set(castValues[0]), new Set([friendName, "莉亚"]));
  assert.equal(castValues[0].includes(playerName), false);
  assert.deepEqual(
    field(extraction, "relationships").valueCandidates[0]?.value || [],
    [{ person: friendName, relation: "旧友" }],
  );
});

test("unresolved entity macros never become protagonist names or explicit cast", async () => {
  const unresolved = String.fromCharCode(123, 123)
    + ["PERSON", "unsettled7"].join("_")
    + String.fromCharCode(125, 125);
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: "作为「记录员」的" + unresolved
        + "，你在钟楼大厅里醒来。在场人物：莉亚。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [{
      title: "人物·莉亚",
      keys: ["莉亚"],
      content: "莉亚是钟楼大厅的抄写员。",
    }],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const extraction = analysis.extraction;

  assert.equal(field(extraction, "protagonist.displayName").status, "missing");
  assert.deepEqual(
    candidateValues(field(extraction, "protagonist.identity")),
    ["记录员"],
  );
  assert.deepEqual(candidateValues(field(extraction, "cast.present")), [
    ["莉亚"],
  ]);
});

test("explicit cast lists can surface named characters without worldbook entries", async () => {
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: "清晨，你走进钟楼大厅。在场人物：阿岚、洛恩。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [],
    worldbooks: false,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const extraction = analysis.extraction;

  assert.deepEqual(candidateValues(field(extraction, "scene.location")), [
    "钟楼大厅",
  ]);
  assert.deepEqual(candidateValues(field(extraction, "cast.present")), [
    ["阿岚", "洛恩"],
  ]);
});

test("disabled worldbook entries stay excluded while character and timeline entries survive", async () => {
  const entries = [
    {
      title: "User",
      enabled: false,
      content: "**姓名：** 假主角\n**身份：** 假身份",
    },
    {
      title: "第三者",
      keys: ["阿青"],
      content: "姓名: 秦川\n性别: 男\n身份: 旧城书店老板",
    },
    {
      title: "女主角色基础",
      content: "姓名: 林夏\n性别: 女\n身份: 旧城书店店员",
    },
    {
      title: "故事时间线",
      content: "旧城时间线：朋友们（阿梨、周禾等）常在书店聚会。",
    },
    {
      title: "关系分析",
      enabled: false,
      content: "关系分析规则，不得作为当前事实。",
    },
    ...Array.from({ length: 10 }, (_, index) => ({
      title: "常驻世界设定 " + index,
      content: "世界背景补充 " + index,
      constant: true,
    })),
  ];
  const harness = createHarness({
    card: rawCard({
      scenario: "",
      first_mes: "傍晚，你在旧城书店整理书架。林夏从柜台后抬起头。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const titles = analysis.sourceScope.selectedEntries.map(entry => entry.title);

  assert.equal(titles.includes("关系分析"), false);
  assert.equal(titles.includes("User"), false);
  assert.equal(titles.includes("第三者"), true);
  assert.equal(titles.includes("女主角色基础"), true);
  assert.equal(titles.includes("故事时间线"), true);
  assert.equal(
    candidateValues(field(analysis.extraction, "protagonist.identity"))
      .includes("假身份"),
    false,
  );
});

test("multi-POV openings resolve protagonist from vocatives and third-person viewpoint", async () => {
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: "午后的书店是你的。你擦着杯子。有人喊：“阿青，你听见没？”"
        + "她笑着问：“阿青，这本书你看过吗？”",
      alternate_greetings: [
        "傍晚，林夏推门走进旧城书店。她把包放在桌边。"
          + "她看向窗外的雨。她又低头翻了翻书。她轻轻叹了口气。"
          + "她倒了一杯温水。她坐到窗边。",
      ],
      character_book: { entries: [] },
    }),
    entries: [
      {
        title: "第三者",
        keys: ["阿青"],
        content: "姓名: 秦川\n性别: 男\n身份: 旧城书店老板",
      },
      {
        title: "女主角色基础",
        content: "姓名: 林夏\n性别: 女\n身份: 艺术院校学生",
      },
    ],
  });
  const initial = await harness.service.analyzeOpening({ gameId: "game-1" });
  const first = await harness.service.analyzeOpening({
    gameId: "game-1",
    selectedOpeningId: initial.openings[0].openingId,
  });
  const second = await harness.service.analyzeOpening({
    gameId: "game-1",
    selectedOpeningId: initial.openings[1].openingId,
  });

  assert.deepEqual(
    candidateValues(field(first.extraction, "protagonist.displayName")),
    ["秦川"],
  );
  assert.deepEqual(
    candidateValues(field(first.extraction, "protagonist.identity")),
    ["旧城书店老板"],
  );
  assert.deepEqual(
    candidateValues(field(second.extraction, "protagonist.displayName")),
    ["林夏"],
  );
  assert.deepEqual(
    candidateValues(field(second.extraction, "protagonist.identity")),
    ["艺术院校学生"],
  );
});

test("status block anchors current location, time, situation, and co-located cast", async () => {
  const filler = "旧城的街灯一盏盏亮起，行人慢慢散去。".repeat(70);
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: "清早，你在旧城散步，遇见阿梨和周禾，他们打完招呼先走了。"
        + "“秦川，你看这边。”林夏笑着说。" + filler
        + "林夏把杯子擦干。她把包放在柜台上。你和她一起走到海边旅店门口。"
        + "大厅里只剩一盏灯，林夏把房卡放在桌上。\n\n"
        + "〔状态〕\n时间: 深夜 23:30\n她在: 海边旅店，和你一起\n他在: 未知",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [
      {
        title: "第三者",
        keys: ["阿青"],
        content: "姓名: 秦川\n性别: 男\n身份: 旧城书店老板",
      },
      {
        title: "女主角色基础",
        content: "姓名: 林夏\n性别: 女\n身份: 旧城书店店员",
      },
      {
        title: "故事时间线",
        content: "朋友们（阿梨、周禾等）常在旧城活动。",
      },
    ],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const extraction = analysis.extraction;
  const location = field(extraction, "scene.location");
  const time = field(extraction, "scene.time");
  const situation = field(extraction, "scene.situation");
  const cast = field(extraction, "cast.present");

  assert.deepEqual(candidateValues(location), ["海边旅店"]);
  assert.deepEqual(candidateValues(time), ["深夜 23:30"]);
  assert.match(String(situation.valueCandidates[0].value), /房卡/u);
  assert.equal(String(situation.valueCandidates[0].value).includes("清早"), false);
  assert.deepEqual(candidateValues(cast), [["林夏"]]);
});

test("status presence markers and worldbook person lists resolve current cast", async () => {
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: "傍晚，林夏走进旧城书店。她把手机收进包里。"
        + "阿梨把杯子推过来。周禾坐在窗边。她们聊了很久。"
        + "林夏笑了笑。她又把杯子摆好。她听见门口风铃响了。"
        + "秦川从后门进来，把外套挂好。阿梨起身打招呼。"
        + "周禾抬手示意。秦川把温水递给林夏。\n\n"
        + "〔状态〕\n时间: 晚上 19:05\n她在: 秦川的店，一桌旧识，秦川在场\n他在: 未知",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [
      {
        title: "女主角色基础",
        content: "姓名: 林夏\n性别: 女\n身份: 旧城书店店员",
      },
      {
        title: "第三者",
        keys: ["秦川"],
        content: "姓名: 秦川\n性别: 男\n身份: 旧城书店老板",
      },
      {
        title: "故事时间线",
        content: "朋友们（阿梨、周禾等）常在旧城书店聚会。",
      },
    ],
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const cast = candidateValues(field(analysis.extraction, "cast.present"))[0] || [];

  assert.deepEqual(new Set(cast), new Set(["阿梨", "周禾", "秦川"]));
});

test("narrative clock regressions keep status time ambiguous", async () => {
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: "七点过一刻，天刚擦黑，门口的风铃响了一声。"
        + "她把桌上的杯子收好，又抬头看了看门。"
        + "七点过五分，茶几上的手机震起来。\n\n"
        + "〔状态〕\n时间: 晚上 19:05\n她在: 书店，和你一起\n他在: 未知",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [],
    worldbooks: false,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const time = field(analysis.extraction, "scene.time");
  const values = candidateValues(time);

  assert.equal(time.status, "ambiguous");
  assert.equal(values.some(value => value.includes("19:05")), true);
  assert.equal(values.some(value => value.includes("19:15")), true);
});

test("quoted dialogue and action fragments never become location candidates", async () => {
  const harness = createHarness({
    card: rawCard({
      description: "",
      scenario: "",
      first_mes: "傍晚，你走进旧城书店。同学问：“前面路口有家酒店，去吗？”"
        + "有人举着手机绕房间转圈。你把书放在柜台上，抬头看钟。",
      alternate_greetings: [],
      character_book: { entries: [] },
    }),
    entries: [],
    worldbooks: false,
  });
  const analysis = await harness.service.analyzeOpening({ gameId: "game-1" });
  const location = candidateValues(field(analysis.extraction, "scene.location"));

  assert.equal(location.includes("旧城书店"), true);
  assert.equal(location.some(value => value.includes("前面路口有家酒店")), false);
  assert.equal(location.some(value => value.includes("举着手机绕房间")), false);
});
