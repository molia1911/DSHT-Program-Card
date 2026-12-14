import test from "node:test";
import assert from "node:assert/strict";

import {
  buildProgramModelFromAnalysis,
  createProgramBuild,
  createProgramStudioService,
  programDefaultTemplateFromModel,
  programModelDigest,
  validateProgramModel,
} from "../src/services/program-studio.mjs";
import { createOpeningAnalysisService } from "../src/services/opening-analysis.mjs";
import { createProgramStudioRepository } from "../src/storage/program-studio-repository.mjs";

const CARD_ID = "cards/current";
const FIXED_NOW = 1700000000000;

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
        alternate_greetings: [],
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
  revision = 3,
  pluginData = null,
} = {}) {
  let data = pluginData;
  let currentRevision = revision;
  const calls = [];
  const tavern = {
    async getGameCardId({ gameId }) {
      calls.push(["getGameCardId", gameId]);
      return CARD_ID;
    },
    async cardRevision({ card }) {
      calls.push(["cardRevision", card]);
      return currentRevision;
    },
    async readCardRaw({ card: cardId }) {
      calls.push(["readCardRaw", cardId]);
      return structuredClone(card);
    },
    async listWorldbooks() {
      calls.push(["listWorldbooks"]);
      return [];
    },
    async readPluginData() {
      return data === null ? null : structuredClone(data);
    },
    async updatePluginData(update) {
      data = update(data === null ? null : structuredClone(data));
      return data;
    },
    async savePluginData({ data: next }) {
      data = structuredClone(next);
    },
  };
  const analysis = createOpeningAnalysisService({ tavern });
  const repository = createProgramStudioRepository({ tavern });
  const studio = createProgramStudioService({
    tavern,
    analysisService: analysis,
    repository,
    now: () => FIXED_NOW,
  });
  return {
    calls,
    tavern,
    analysis,
    repository,
    studio,
    getData: () => data,
    setRevision: value => {
      currentRevision = value;
    },
  };
}

function editableBody(model, overrides = {}) {
  const baseTemplate = {
    protagonist: {
      displayName: "林舟",
      identity: "旅店新来的住客",
    },
    scene: {
      location: "旅店",
      time: "清晨",
      situation: "旅店刚开门。",
    },
    cast: ["旧友"],
    relationships: [{ person: "旧友", relation: "多年未见的朋友" }],
  };
  const template = overrides.defaultTemplate ?? {};
  return {
    defaultTemplate: {
      ...baseTemplate,
      ...template,
      protagonist: {
        ...baseTemplate.protagonist,
        ...(template.protagonist ?? {}),
      },
      scene: {
        ...baseTemplate.scene,
        ...(template.scene ?? {}),
      },
    },
    stateVariables: model.model.stateVariables,
    allowedActions: model.model.allowedActions,
    minimumRules: model.model.minimumRules,
    limitations: model.model.limitations,
    requiredConfirmations: model.model.requiredConfirmations,
    ...Object.fromEntries(
      Object.entries(overrides).filter(([key]) => key !== "defaultTemplate"),
    ),
  };
}

test("card-scoped analysis is stable and does not require a game", async () => {
  const harness = createHarness();
  const analysis = await harness.analysis.analyzeCard({ cardId: CARD_ID });
  assert.equal(analysis.gameId, null);
  assert.equal(analysis.card.cardId, CARD_ID);
  assert.equal(analysis.selectedOpening !== null, true);
  assert.match(analysis.analysisId, /^analysis:sha256:/);
});

test("Studio generates a bounded Program Model from a card", async () => {
  const harness = createHarness();
  const studio = await harness.studio.generateModel({ cardId: CARD_ID });
  const model = studio.record.model;
  assert.equal(model.schemaVersion, 2);
  assert.equal(model.model.defaultTemplate, undefined);
  assert.equal(model.model.scene, undefined);
  assert.match(model.modelDigest, /^sha256:[a-f\d]{64}$/);
  assert.equal(model.modelRevision, 1);
  assert.equal(studio.record.revision, 1);
  assert.equal(studio.record.modelScope, "program");
  assert.equal(model.cardRef.cardRevision, 3);
  assert.equal(model.model.modules[0].moduleId, "scene-core");
  validateProgramModel(model);

  const built = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
  });
  assert.equal(built.build.status, "succeeded");
});

test("Studio saves player edits, builds, and publishes an immutable Release", async () => {
  const harness = createHarness();
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model),
  });
  assert.equal(studio.record.model.modelRevision, 2);
  assert.equal(studio.record.model.provenance.modelOrigin, "mixed");

  const built = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
  });
  assert.equal(built.build.status, "succeeded");
  assert.match(built.build.buildDigest, /^sha256:/);
  assert.equal(built.build.diagnostics.some(item => item.severity === "error"), false);

  const published = await harness.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  assert.equal(published.release.lifecycleStatus, "published");
  assert.equal(published.release.releaseVersion, "0.1.0");
  assert.match(published.release.releaseDigest, /^sha256:/);
  assert.equal(published.record.binding.status, "active");
  assert.equal(
    published.record.binding.releaseRef.releaseId,
    published.release.releaseId,
  );

  const readback = await harness.studio.readRelease({
    cardId: CARD_ID,
    releaseId: published.release.releaseId,
  });
  assert.equal(readback.release.releaseDigest, published.release.releaseDigest);
  assert.ok(Object.keys(readback.artifacts).length >= 2);
  const manifestArtifact = readback.release.payload.artifacts.find(
    artifact => artifact.kind === "manifest",
  );
  const manifest = readback.artifacts[manifestArtifact.storageKey];
  assert.equal(Object.hasOwn(manifest, "protagonist"), false);
  assert.equal(Object.hasOwn(manifest, "scene"), false);
  assert.deepEqual(
    manifest.defaultTemplate.protagonist,
    { displayName: "林舟", identity: "旅店新来的住客" },
  );
});

test("a failed build cannot be published", async () => {
  const harness = createHarness();
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model, { allowedActions: [] }),
  });
  const built = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
  });
  assert.equal(built.build.status, "failed");
  await assert.rejects(
    () => harness.studio.publishRelease({
      cardId: CARD_ID,
      expectedRevision: built.record.revision,
      buildId: built.build.buildId,
    }),
    error => error.code === "PROGRAM_STUDIO_BUILD_NOT_SUCCEEDED",
  );
});

test("editing a model keeps the old Release immutable and marks Binding for review", async () => {
  const harness = createHarness();
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model),
  });
  const built = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
  });
  const published = await harness.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  const oldRelease = published.release;

  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: published.record.revision,
    body: editableBody(published.record.model, {
      defaultTemplate: {
        protagonist: { displayName: "林舟改名", identity: "旅店老板" },
      },
    }),
  });
  assert.equal(studio.record.binding.status, "needs_review");
  assert.equal(studio.record.releases.length, 1);
  assert.equal(studio.record.releases[0].releaseDigest, oldRelease.releaseDigest);

  const builtNext = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
  });
  const publishedNext = await harness.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: builtNext.record.revision,
    buildId: builtNext.build.buildId,
  });
  assert.equal(publishedNext.release.releaseVersion, "0.1.1");
  assert.notEqual(publishedNext.release.releaseDigest, oldRelease.releaseDigest);
  assert.equal(publishedNext.record.releases.length, 2);
  assert.equal(publishedNext.record.binding.status, "active");
});

test("legacy scene-snapshot models remain readable and expose an optional default template", async () => {
  const harness = createHarness();
  const analysis = await harness.analysis.analyzeCard({ cardId: CARD_ID });
  const generated = buildProgramModelFromAnalysis({ analysis, now: 1 });
  const legacy = {
    ...generated,
    schemaVersion: 1,
    model: {
      protagonist: { displayName: "林舟", identity: "旅店住客" },
      scene: { location: "旅店", time: "清晨", situation: "刚开门。" },
      cast: ["旧友"],
      relationships: [{ person: "旧友", relation: "朋友" }],
      stateVariables: generated.model.stateVariables,
      modules: generated.model.modules,
      allowedActions: generated.model.allowedActions,
      minimumRules: generated.model.minimumRules,
      limitations: generated.model.limitations,
      requiredConfirmations: generated.model.requiredConfirmations,
    },
    modelDigest: "",
  };
  legacy.modelDigest = programModelDigest(legacy);
  const normalizedLegacy = validateProgramModel(legacy);
  assert.equal(normalizedLegacy.schemaVersion, 1);
  assert.deepEqual(
    programDefaultTemplateFromModel(normalizedLegacy).scene,
    { location: "旅店", time: "清晨", situation: "刚开门。" },
  );
});

test("program defaults are extracted from both v2 and legacy model shapes", async () => {
  const harness = createHarness();
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  assert.equal(programDefaultTemplateFromModel(studio.record.model), null);
  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model),
  });
  assert.deepEqual(
    programDefaultTemplateFromModel(studio.record.model).scene,
    { location: "旅店", time: "清晨", situation: "旅店刚开门。" },
  );
});

test("Studio records do not copy the full card or worldbook text", async () => {
  const secret = "SECRET-CARD-BODY-" + "x".repeat(5000);
  const harness = createHarness({
    card: rawCard({
      description: secret,
    }),
  });
  await harness.studio.generateModel({ cardId: CARD_ID });
  const stored = JSON.stringify(harness.getData());
  assert.equal(stored.includes(secret), false);
  assert.equal(stored.includes("x".repeat(1000)), false);
});

test("model and build digests are deterministic across clock values", async () => {
  const harness = createHarness();
  const analysis = await harness.analysis.analyzeCard({ cardId: CARD_ID });
  const first = buildProgramModelFromAnalysis({
    analysis,
    now: 1,
  });
  const second = buildProgramModelFromAnalysis({
    analysis,
    now: 2,
  });
  assert.equal(first.modelDigest, second.modelDigest);
  const firstBuild = createProgramBuild({ model: first, now: 10 });
  const secondBuild = createProgramBuild({ model: second, now: 20 });
  assert.equal(firstBuild.buildDigest, secondBuild.buildDigest);
  assert.equal(firstBuild.outputDigest, secondBuild.outputDigest);
});

test("Studio rejects stale expected revisions", async () => {
  const harness = createHarness();
  const studio = await harness.studio.generateModel({ cardId: CARD_ID });
  await assert.rejects(
    () => harness.studio.saveModel({
      cardId: CARD_ID,
      expectedRevision: studio.record.revision + 10,
      body: editableBody(studio.record.model),
    }),
    error => error.code === "PROGRAM_STUDIO_REVISION_CONFLICT",
  );
  await assert.rejects(
    () => harness.repository.writeCard(CARD_ID, studio.record, 99),
    error => error.code === "PROGRAM_STUDIO_REVISION_CONFLICT",
  );
});

test("Studio projects a Binding as needs-review when the card revision changes", async () => {
  const harness = createHarness();
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model),
  });
  const built = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
  });
  await harness.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  harness.setRevision(4);
  const read = await harness.studio.readStudio({ cardId: CARD_ID });
  assert.equal(read.record.binding.status, "needs_review");
  assert.equal(read.stale.model, true);
  assert.equal(
    read.record.binding.compatibility.reasonCodes.includes("CARD_REVISION_CHANGED"),
    true,
  );
});
