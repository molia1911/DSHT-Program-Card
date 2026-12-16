import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  parseCliArgs,
  runQualityMatrix,
  TARGET_FIELD_SLOTS,
} from "../../../scripts/acceptance-9d-quality.mjs";

const TEST_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const REPOSITORY_ROOT = path.resolve(TEST_DIRECTORY, "../../..");
const SCRIPT_PATH = path.join(
  REPOSITORY_ROOT,
  "scripts",
  "acceptance-9d-quality.mjs",
);

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value).digest("hex");
}

function cardEnvelope(data) {
  return {
    kind: "dsh-card",
    version: 1,
    raw: {
      data: {
        tags: ["synthetic-quality-fixture"],
        extensions: {},
        ...data,
      },
    },
  };
}

function singleLongCard() {
  const entries = [
    {
      comment: "人物·旧友",
      keys: ["旧友", "重逢"],
      content: "旧友与玩家在旅店里重逢，情感关系仍然暧昧。",
      constant: true,
      enabled: true,
    },
    {
      comment: "地点·海边旅店",
      keys: ["旅店", "海边"],
      content: "海边旅店位于当代小镇，是旅行的起点。",
      constant: true,
      enabled: true,
    },
  ];
  for (let index = 0; index < 100; index += 1) {
    entries.push({
      comment: "规则资料·容量补充" + index,
      keys: ["补充关键词" + index],
      content: "仅用于验证世界书容量分类的合成资料。",
      constant: false,
      enabled: true,
    });
  }
  return cardEnvelope({
    name: "Synthetic Single",
    description: "你是海边旅店的老板，与旧友重逢。",
    scenario: "清晨，旅店刚开门，客人即将到来。",
    first_mes: "傍晚，旧友拖着一只旅行箱站在海边旅店门口。",
    alternate_greetings: [],
    mes_example: "不应出现在报告中的正文秘密。",
    character_book: { entries },
  });
}

function multiStateCard() {
  const htmlCover = [
    "```html",
    "<!doctype html><html><head><style>:root { --bg: #123; }</style></head>",
    "<body>" + "cover ".repeat(180) + "</body></html>",
    "```",
  ].join("\n");
  const longNarrative = "海风掠过窗台，旅人整理行囊，灯光落在桌面。".repeat(240);
  return cardEnvelope({
    name: "Synthetic Multi State",
    description: "MVU 数据仅作为源文本分析。",
    scenario: "多开场状态测试。",
    first_mes: htmlCover,
    alternate_greetings: [
      "清晨的阳光落在窗边，你走进教室，旧友向你招手。\n"
        + "<initvar>"
        + JSON.stringify({ 地点: "教室", turn: 1 })
        + "</initvar>",
      longNarrative
        + "\n<stat_data>"
        + JSON.stringify({
          mvu: { turn: 1 },
          地点: "码头",
        })
        + "</stat_data>",
    ],
    character_book: { entries: [] },
  });
}

function interviewWorkshopCard() {
  return cardEnvelope({
    name: "Synthetic Interview Workshop",
    description: "问询与工坊分类测试。",
    scenario: "选择开局方式。",
    first_mes: "请选择你的身份，并告诉我你的偏好与排除项。",
    alternate_greetings: [
      "欢迎进入开局工坊，请创建角色后落印。",
    ],
    character_book: { entries: [] },
  });
}

function encryptedCard() {
  return cardEnvelope({
    name: "Synthetic Encrypted",
    description: "加密占位分类测试。",
    scenario: "{{//a8c95eb715e292be:" + "x".repeat(160) + "}}",
    first_mes: "清晨，你走进旧街尽头的旅店，窗外传来雨声。",
    alternate_greetings: [],
    character_book: { entries: [] },
  });
}

function ambiguousCard() {
  return cardEnvelope({
    name: "Synthetic Ambiguous",
    description: "你是调查员。",
    scenario: "",
    first_mes: "清晨，你先后抵达灯塔和码头。",
    alternate_greetings: [],
    character_book: {
      entries: [
        {
          comment: "地点·灯塔",
          keys: ["灯塔"],
          content: "海边灯塔。",
          enabled: true,
        },
        {
          comment: "地点·码头",
          keys: ["码头"],
          content: "旧码头。",
          enabled: true,
        },
      ],
    },
  });
}

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(value, null, 2) + "\n", "utf8");
  return readFile(filePath);
}

async function createQualityWorkspace(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "flyleaf-9d-quality-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cardsDir = path.join(root, "cards");
  await mkdir(path.join(cardsDir, "nested"), { recursive: true });
  await writeJson(path.join(cardsDir, "01-single-long.json"), singleLongCard());
  const multiBytes = await writeJson(
    path.join(cardsDir, "02-multi-state.json"),
    multiStateCard(),
  );
  await writeJson(
    path.join(cardsDir, "03-interview-workshop.json"),
    interviewWorkshopCard(),
  );
  await writeJson(
    path.join(cardsDir, "nested", "04-encrypted.json"),
    encryptedCard(),
  );
  await writeJson(path.join(cardsDir, "05-ambiguous.json"), ambiguousCard());

  const truth = {
    schemaVersion: 1,
    cards: [
      {
        file: "01-single-long.json",
        features: ["single-opening", "long-worldbook"],
        openingCount: 1,
        manualCompletions: ["protagonist.displayName"],
        fields: {
          "protagonist.displayName": {
            expected: [],
            manualCompletion: true,
          },
          "protagonist.identity": {
            expected: ["海边旅店的老板"],
          },
          "scene.location": {
            expected: ["海边旅店"],
          },
          "scene.time": {
            expected: ["人工真值不应泄漏"],
          },
          "cast.present": {
            expected: ["旧友"],
          },
          relationships: {
            expected: [{ person: "旧友", relation: "旧友" }],
          },
        },
      },
      {
        digest: sha256(multiBytes),
        features: [
          "multi-opening",
          "initvar",
          "stat_data",
          "mvu",
          "html_cover",
          "long-opening",
        ],
        openingCount: 3,
        openingIndex: 2,
      },
      {
        file: "03-interview-workshop.json",
        features: ["multi-opening", "interview", "workshop"],
        openingCount: 2,
      },
      {
        file: "nested/04-encrypted.json",
        features: ["single-opening", "encrypted_placeholder"],
        openingCount: 1,
      },
      {
        file: "05-ambiguous.json",
        features: ["single-opening"],
        openingCount: 1,
        fields: {
          "scene.location": {
            expected: ["灯塔和码头"],
          },
        },
      },
    ],
  };
  const truthPath = path.join(root, "quality-truth.json");
  await writeJson(truthPath, truth);
  return {
    root,
    cardsDir,
    truthPath,
    outputPath: path.join(root, "out", "quality-report.json"),
  };
}

test("quality matrix classifies coverage, compares truth, and emits no card body", async (t) => {
  const workspace = await createQualityWorkspace(t);
  const result = await runQualityMatrix({
    cardsDir: workspace.cardsDir,
    truthPath: workspace.truthPath,
    outputPath: workspace.outputPath,
  });
  const report = result.report;
  assert.equal(result.outputPath, workspace.outputPath);
  assert.deepEqual(
    JSON.parse(await readFile(workspace.outputPath, "utf8")),
    report,
  );

  assert.equal(report.schemaVersion, 1);
  assert.equal(report.kind, "flyleaf-workbench-9d-quality-matrix");
  assert.deepEqual(report.contentPolicy, {
    cardBodiesIncluded: false,
    candidateValuesIncluded: false,
    truthValuesIncluded: false,
    modelCallsAllowed: false,
    cardDirectoryMutated: false,
  });
  assert.equal(report.summary.cardCount, 5);
  assert.equal(report.summary.analyzedCount, 5);
  assert.equal(report.summary.failedCount, 0);
  assert.equal(report.summary.gatePassed, true);

  assert.equal(report.summary.features["no-opening"], 0);
  assert.equal(report.summary.features["single-opening"], 3);
  assert.equal(report.summary.features["multi-opening"], 2);
  assert.equal(report.summary.features.initvar, 1);
  assert.equal(report.summary.features["stat-data"], 1);
  assert.equal(report.summary.features.mvu, 1);
  assert.equal(report.summary.features["html-cover"], 1);
  assert.equal(report.summary.features.interview, 1);
  assert.equal(report.summary.features.workshop, 1);
  assert.equal(report.summary.features["encrypted-placeholder"], 1);
  assert.equal(report.summary.features["long-worldbook"], 1);
  assert.equal(report.summary.features["long-opening"], 1);
  assert.equal(report.summary.features["worldbook-read-truncated"], 0);

  assert.equal(report.summary.openingKinds.cover, 1);
  assert.equal(report.summary.openingKinds.interview, 1);
  assert.equal(report.summary.openingKinds.workshop, 1);
  assert.equal(report.summary.stateSeeds.initvar, 1);
  assert.equal(report.summary.stateSeeds["stat-data"], 1);

  const overall = report.summary.fields.overall;
  assert.equal(overall.truthComparedCases, 7);
  assert.equal(overall.accurateCases, 5);
  assert.equal(overall.exactMatchCases, 5);
  assert.equal(overall.falsePositiveValues, 2);
  assert.equal(overall.falseNegativeValues, 1);
  assert.equal(overall.ambiguousCases, 1);
  assert.equal(overall.manualCompletionCases, 1);
  assert.equal(overall.groundedCases, overall.cases);
  assert.equal(overall.groundingFailureCases, 0);
  assert.equal(overall.schemaValidCases, overall.cases);
  assert.equal(overall.schemaInvalidCases, 0);
  assert.equal(overall.candidateEligibleCases, 6);
  assert.equal(overall.candidateHitCases, 5);
  assert.equal(overall.candidateHitRate, Number((5 / 6).toFixed(6)));
  assert.equal(
    overall.readyCases
      + overall.ambiguousCases
      + overall.missingCases
      + overall.unsupportedCases,
    overall.cases,
  );
  assert.equal(
    overall.predictedValues,
    overall.matchedValues + overall.falsePositiveValues,
  );
  assert.equal(
    overall.expectedValues,
    overall.matchedValues + overall.falseNegativeValues,
  );
  assert.equal(
    overall.precision,
    overall.predictedValues
      ? Number(
          (overall.matchedValues / overall.predictedValues).toFixed(6),
        )
      : null,
  );
  assert.equal(
    overall.recall,
    overall.expectedValues
      ? Number(
          (overall.matchedValues / overall.expectedValues).toFixed(6),
        )
      : null,
  );
  assert.equal(report.summary.schemaValidation.validatedCardCount, 5);
  assert.equal(report.summary.schemaValidation.failureRate, 0);
  assert.equal(report.summary.evidenceGrounding.failureCases, 0);
  assert.equal(report.summary.evidenceGrounding.failureRate, 0);
  assert.equal(report.summary.fieldGate.passed, true);
  assert.equal(
    report.summary.fields["protagonist.displayName"].precision,
    null,
  );
  assert.equal(
    report.summary.fields["protagonist.identity"].precision,
    1,
  );
  assert.equal(
    report.summary.fields["protagonist.identity"].recall,
    1,
  );
  assert.equal(
    report.summary.fields["protagonist.identity"].f1,
    1,
  );
  assert.equal(
    report.summary.fields["scene.location"].truthComparedCases,
    2,
  );
  assert.equal(report.summary.fields["scene.location"].accurateCases, 1);
  assert.equal(report.summary.fields["scene.location"].ambiguousCases, 1);
  assert.equal(report.summary.fields["scene.time"].falsePositiveValues, 1);
  assert.equal(report.summary.fields["scene.time"].falseNegativeValues, 1);
  assert.deepEqual(
    Object.keys(report.summary.fields),
    ["overall", ...TARGET_FIELD_SLOTS],
  );

  const multiCard = report.cards.find(card =>
    card.file === "02-multi-state.json");
  assert.ok(multiCard);
  assert.deepEqual(multiCard.truth.matchBy, ["digest"]);
  assert.equal(multiCard.opening.selected.index, 2);
  assert.equal(multiCard.opening.selected.selectionSource, "truth-index");
  assert.equal(multiCard.opening.selected.stateSeedKind, "stat-data");
  assert.equal(multiCard.truth.missingFeatures.length, 0);
  assert.equal(multiCard.truth.openingCountMatches, true);

  const encrypted = report.cards.find(card =>
    card.file === "nested/04-encrypted.json");
  assert.ok(encrypted);
  assert.equal(encrypted.features.includes("encrypted-placeholder"), true);
  assert.equal(encrypted.opening.selected.kind, "narrative");

  const serialized = JSON.stringify(report);
  for (const forbidden of [
    "不应出现在报告中的正文秘密",
    "人工真值不应泄漏",
    "旧友拖着一只旅行箱",
    "海风掠过窗台",
    "a8c95eb715e292be",
    "<!doctype html>",
    "<stat_data>",
    "海边旅店的老板",
  ]) {
    assert.equal(serialized.includes(forbidden), false);
  }
  assert.equal(report.truth.declaredCardCount, 5);
  assert.equal(report.truth.matchedCardCount, 5);
  assert.equal(report.truth.unmatchedTruthCount, 0);
  assert.equal(report.truth.comparedFieldCount, 7);
});

test("quality matrix CLI accepts space-separated options and reports without truth", async (t) => {
  const workspace = await createQualityWorkspace(t);
  const cli = spawnSync(
    process.execPath,
    [
      SCRIPT_PATH,
      "--cards-dir",
      workspace.cardsDir,
      "--output",
      workspace.outputPath,
    ],
    {
      cwd: REPOSITORY_ROOT,
      encoding: "utf8",
      timeout: 30_000,
      maxBuffer: 4 * 1024 * 1024,
    },
  );
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(cli.stderr, "");
  const report = JSON.parse(cli.stdout);
  assert.deepEqual(
    JSON.parse(await readFile(workspace.outputPath, "utf8")),
    report,
  );
  assert.equal(report.inputs.truthProvided, false);
  assert.equal(report.truth.provided, false);
  assert.equal(report.summary.analyzedCount, 5);
  assert.equal(report.summary.fields.overall.truthComparedCases, 0);
  assert.equal(report.summary.fields.overall.manualCompletionCases, 0);
  assert.equal(report.summary.fields.overall.cases, 30);
  assert.equal(report.summary.features["long-worldbook"], 1);
  assert.equal(report.summary.gatePassed, true);
});

test("quality matrix rejects output inside repository and validates CLI arguments", async (t) => {
  const workspace = await createQualityWorkspace(t);
  const forbiddenOutput = path.join(
    REPOSITORY_ROOT,
    "acceptance-9d-quality-should-not-exist.json",
  );
  await assert.rejects(
    runQualityMatrix({
      cardsDir: workspace.cardsDir,
      truthPath: workspace.truthPath,
      outputPath: forbiddenOutput,
    }),
    error => error.code === "OUTPUT_INSIDE_REPOSITORY",
  );
  await assert.rejects(access(forbiddenOutput), error => error.code === "ENOENT");

  assert.deepEqual(
    parseCliArgs([
      "--cards-dir=" + workspace.cardsDir,
      "--truth",
      workspace.truthPath,
      "--output=" + workspace.outputPath,
    ]),
    {
      help: false,
      cardsDir: workspace.cardsDir,
      truthPath: workspace.truthPath,
      outputPath: workspace.outputPath,
    },
  );
  assert.throws(
    () => parseCliArgs(["--unknown=value"]),
    error => error.code === "ARGUMENT_UNKNOWN",
  );
  assert.throws(
    () => parseCliArgs(["--cards-dir=" + workspace.cardsDir, "--truth"]),
    error => error.code === "ARGUMENT_VALUE_REQUIRED",
  );
});
