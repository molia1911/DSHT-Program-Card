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
