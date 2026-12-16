import test from "node:test";
import assert from "node:assert/strict";

import {
  MAX_OPENINGS,
  buildOpeningCatalog,
  openingsFromCard,
  validateOpeningCatalog,
} from "../src/services/opening-presets.mjs";

function card(overrides = {}) {
  return {
    name: "Fixture Card",
    first_mes: "雨夜，你走进旧巷尽头的旅店。柜台后的旧友抬起头。",
    alternate_greetings: [],
    group_only_greetings: [],
    extensions: {},
    ...overrides,
  };
}

function catalogFor(cardValue, entries = []) {
  return buildOpeningCatalog({
    card: cardValue,
    cardId: "cards/current",
    cardRevision: 12,
    entries,
  });
}

test("indexes more than the legacy twelve-opening limit deterministically", () => {
  const greetings = Array.from({ length: 54 }, (_, index) =>
    "备用开场 " + (index + 1) + "。你来到第 " + (index + 1) + " 个地点。");
  const first = catalogFor(card({ alternate_greetings: greetings }));
  const second = catalogFor(card({ alternate_greetings: greetings }));

  assert.equal(first.presetCount, 55);
  assert.equal(first.truncated, false);
  assert.equal(first.sourceCounts.firstMes, 1);
  assert.equal(first.sourceCounts.alternate, 54);
  assert.equal(first.presets.at(-1).label.startsWith("备用开场 54"), true);
  assert.deepEqual(first, second);
  assert.equal(validateOpeningCatalog(first), true);
});

test("classifies covers, interviews, workshops, narratives, and midstory scenes", () => {
  const result = catalogFor(card({
    first_mes: "岁岁年年丨NSFW DLC丨交流群 123456",
    alternate_greetings: [
      "请选择你的身份，并提供性别、年龄、偏好和排除项。",
      "欢迎进入开局工坊，请创建角色后落印。",
      "清晨，你推开公寓的门。雨水沿着台阶流进走廊。",
      "多年后，你再次走进同一间公寓，旧友已经在那里等你。",
      "短句",
    ],
  }));

  assert.deepEqual(
    result.presets.map(preset => preset.kind),
    ["cover", "interview", "workshop", "narrative", "midstory", "unknown"],
  );
  assert.equal(result.presets[0].newGameEligibility, "review");
  assert.equal(result.presets[3].newGameEligibility, "eligible");
  assert.equal(result.presets[4].impactLevel, "D");
});

test("treats a fenced HTML first message as a non-narrative cover", () => {
  const html = "```\n<!doctype html>\n<html><head><style>:root { --bg: #000; }</style></head><body>"
    + "展示界面".repeat(300)
    + "</body></html>\n```";
  const result = catalogFor(card({ first_mes: html }));
  const preset = result.presets[0];

  assert.equal(preset.kind, "cover");
  assert.equal(preset.label, "HTML 展示内容，不包含可直接作为叙事的开场文本。");
  assert.equal(preset.preview, preset.label);
  assert.equal(preset.preview.includes(":root"), false);
});

test("non-narrative openings do not expose scene facts or structured state", () => {
  const result = catalogFor(card({
    first_mes: "```html\n<!doctype html><html><head><style>"
      + "body{color:red}".repeat(90)
      + "</style></head><body>地点：展示页旅店</body></html>\n```"
      + "\n<initvar>{\"地点\":\"展示页旅店\"}</initvar>",
    alternate_greetings: ["请选择你的身份、年龄和偏好。"],
  }), [{
    sourceId: "source:card-book",
    sourceName: "Fixture Book",
    entryId: "entry:inn",
    title: "地点·展示页旅店",
    keys: ["展示页旅店"],
    excerpt: "这是一个仅用于展示的地点。",
    enabled: true,
    constant: false,
    entryType: "location",
  }]);

  for (const preset of result.presets) {
    assert.equal(["cover", "interview"].includes(preset.kind), true);
    assert.deepEqual(preset.initialBindings.cast, []);
    assert.deepEqual(preset.initialBindings.scene, {});
    assert.equal(preset.stateSeed.kind, "none");
    assert.deepEqual(preset.worldbookRefs, []);
  }
});

test("long narrative keeps narrative classification when the word rhythm appears", () => {
  const narrative = [
    "雨落在旧城的屋檐上，林晚把伞收在门边。",
    "屋里的节奏很慢，她没有急着开口。",
    "两个人沉默了一会儿，只有时钟的节奏在墙上响。",
    "他终于走近，问起多年前没有说完的话。",
  ].join("\n");
  const result = catalogFor(card({
    first_mes: narrative,
    alternate_greetings: [],
  }));

  assert.equal(result.presets[0].kind, "narrative");
  assert.equal(result.presets[0].newGameEligibility, "eligible");
});

test("long narrative still exposes the first concrete location in Page 2 bindings", () => {
  const firstMessage = "清晨，京城柳巷的凤来楼在日光里醒过来。"
    .repeat(20)
    + "你走进大厅，旧友已经在柜台后等你。";
  const result = catalogFor(card({
    first_mes: firstMessage,
    alternate_greetings: [],
  }));
  const preset = result.presets[0];

  assert.equal(preset.kind, "narrative");
  assert.equal(preset.initialBindings.scene.location, "凤来楼");
});

test("extracts a bounded and reproducible initvar state seed", () => {
  const opening = [
    "雨夜，你走进旧巷。",
    "<initvar>",
    JSON.stringify({
      世界: { 时间: "2027-09-01", 地点: "旧巷" },
      主角: { 年龄: 19, 标签: ["学生", "独立"] },
      关系: { 祝南枝: { 好感: 72 } },
    }),
    "</initvar>",
  ].join("\n");
  const result = catalogFor(card({
    alternate_greetings: [opening],
  }));
  const preset = result.presets[1];

  assert.equal(preset.stateSeed.kind, "initvar");
  assert.equal(preset.stateSeed.status, "explicit");
  assert.equal(preset.stateSeed.valueCount, 5);
  assert.equal(preset.stateSeed.values["世界.时间"], "2027-09-01");
  assert.equal(preset.stateSeed.values["主角.年龄"], 19);
  assert.deepEqual(preset.stateSeed.values["主角.标签"], ["学生", "独立"]);
  assert.equal(preset.stateSeed.values["关系.祝南枝.好感"], 72);
  assert.match(preset.stateSeed.rawDigest, /^sha256:[0-9a-f]{64}$/);
  assert.equal(preset.impactLevel, "B");
});

test("keeps malformed state blocks as review evidence instead of dropping the opening", () => {
  const result = catalogFor(card({
    alternate_greetings: [
      "雨夜，你走进旧巷。\n<initvar>{broken json}</initvar>",
    ],
  }));
  const preset = result.presets[1];

  assert.equal(preset.stateSeed.status, "review");
  assert.equal(preset.stateSeed.valueCount, 0);
  assert.equal(preset.requiresUserReview, true);
  assert.equal(
    preset.stateSeed.diagnostics.some(item =>
      item.code === "OPENING_STATE_SEED_JSON_INVALID"),
    true,
  );
});

test("long openings still expose a bounded tail state seed without storing the full body", () => {
  const body = "清晨，你沿着旧港的栈桥慢慢往前走。"
    + "海雾一层层掠过仓库的铁皮屋顶。".repeat(900)
    + "\n<initvar>\n{\"time\":{\"hour\":7,\"daypart\":\"清晨\"}}\n</initvar>";
  const result = catalogFor(card({ first_mes: body }));
  const preset = result.presets[0];
  assert.equal(preset.contentDigest.length, 71);
  assert.equal(preset.stateSeed.kind, "initvar");
  assert.equal(preset.stateSeed.status, "explicit");
  assert.equal(preset.stateSeed.values["time.hour"], 7);
  assert.equal(preset.stateSeed.values["time.daypart"], "清晨");
  assert.equal(
    JSON.stringify(preset).includes("海雾一层层掠过仓库的铁皮屋顶".repeat(4)),
    false,
  );
});

test("marks disabled worldbook dependencies as a reviewable switch", () => {
  const result = catalogFor(card({
    alternate_greetings: [
      "黄昏，你回到旧巷，祝南枝站在旅店门口。",
    ],
  }), [{
    sourceId: "source:card-book",
    sourceName: "Fixture Book",
    entryId: "entry:zhunanzhi",
    title: "人物·祝南枝",
    keys: ["祝南枝", "旧巷"],
    excerpt: "祝南枝与玩家在旧巷重逢。",
    enabled: false,
    constant: false,
    entryType: "character",
  }]);
  const preset = result.presets[1];

  assert.equal(preset.worldbookRefs.length, 1);
  assert.equal(preset.worldbookRefs[0].enabled, false);
  assert.equal(preset.impactLevel, "C");
  assert.deepEqual(preset.initialBindings.cast, ["祝南枝"]);
  assert.equal(
    preset.dependencyChecks.some(item =>
      item.code === "OPENING_WORLDBOOK_ENTRY_DISABLED"),
    true,
  );
});

test("legacy opening references expose stable ids, source indexes, and bounded previews", () => {
  const openings = openingsFromCard(card({
    first_mes: "主开场。你抵达旅店。",
    alternate_greetings: [
      "备用一。你走进旧巷。",
      "备用二。" + "长正文".repeat(500),
    ],
  }), {
    cardId: "cards/current",
    cardRevision: 3,
  });

  assert.equal(openings.length, 3);
  assert.equal(openings[0].sourceIndex, 0);
  assert.equal(openings[1].sourceIndex, 0);
  assert.equal(openings[2].sourceIndex, 1);
  assert.equal(openings[2].preview.length <= 320, true);
  assert.match(openings[2].openingId, /^opening:[0-9a-f]{32}$/);
});

test("catalog validation detects forged preset and catalog digests", () => {
  const result = catalogFor(card());
  assert.equal(validateOpeningCatalog(result), true);

  const forgedPreset = structuredClone(result);
  forgedPreset.presets[0].label = "tampered";
  assert.throws(
    () => validateOpeningCatalog(forgedPreset),
    /preset digest mismatch/i,
  );

  const forgedCatalog = structuredClone(result);
  forgedCatalog.cardRevision = 13;
  assert.throws(
    () => validateOpeningCatalog(forgedCatalog),
    /catalog digest mismatch/i,
  );
});

test("the catalog index limit is explicit and cannot silently exceed its contract", () => {
  const greetings = Array.from({ length: MAX_OPENINGS + 2 }, (_, index) =>
    "开场 " + index + "。你抵达车站。");
  const result = catalogFor(card({ alternate_greetings: greetings }));

  assert.equal(result.presetCount, MAX_OPENINGS);
  assert.equal(result.truncated, true);
  assert.equal(
    result.diagnostics.some(item => item.code === "OPENING_CATALOG_TRUNCATED"),
    true,
  );
});
