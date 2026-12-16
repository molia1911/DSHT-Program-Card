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
import {
  createTargetCapabilityRegistry,
} from "../src/services/target-capability-registry.mjs";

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
  targetCapabilityRegistry = null,
  sandboxModeAvailable = false,
  assetResolver = null,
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
    targetCapabilityRegistry,
    sandboxModeAvailable,
    assetResolver,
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

function targetCapabilityDescriptor({
  adapterVersion = "1.0.0",
  readbackFields = ["members", "money"],
} = {}) {
  return {
    schemaVersion: 1,
    adapterId: "adapter-life",
    adapterVersion,
    contractVersion: 1,
    engineFamily: "tavern:life-sim",
    engineVersion: "1.0.0",
    gameMode: "life-sim",
    variableSchemas: [{
      variableSchemaId: "life.variables",
      variableSchemaVersion: "1.0.0",
      cardIds: [CARD_ID],
      modules: [{
        moduleId: "party",
        moduleVersion: "1.0.0",
        required: true,
        targetKind: "extension",
        fields: [{
          path: "members",
          type: "array",
          required: true,
          maxItems: 12,
        }],
        readbackFields: readbackFields.includes("members") ? ["members"] : [],
      }, {
        moduleId: "inventory",
        moduleVersion: "1.0.0",
        required: false,
        targetKind: "extension",
        fields: [{
          path: "money",
          type: "integer",
          required: false,
          minimum: 0,
        }],
        readbackFields: readbackFields.includes("money") ? ["money"] : [],
      }],
    }],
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
    ...(model.model.presentation
      ? { presentation: structuredClone(model.model.presentation) }
      : {}),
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
  assert.equal(published.record.binding, null);
  const bound = await harness.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: published.record.revision,
    releaseId: published.release.releaseId,
  });
  assert.equal(bound.record.binding.status, "active");
  assert.equal(
    bound.record.binding.releaseRef.releaseId,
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
  const bound = await harness.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: published.record.revision,
    releaseId: published.release.releaseId,
  });
  const oldRelease = published.release;

  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: bound.record.revision,
    body: editableBody(bound.record.model, {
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
  assert.equal(publishedNext.record.binding.status, "needs_review");
  const rebound = await harness.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: publishedNext.record.revision,
    releaseId: publishedNext.release.releaseId,
  });
  assert.equal(rebound.record.binding.status, "active");
  assert.equal(
    rebound.record.binding.releaseRef.releaseId,
    publishedNext.release.releaseId,
  );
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
  const published = await harness.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  await harness.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: published.record.revision,
    releaseId: published.release.releaseId,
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

async function publishLabeledRelease(harness, studioState, label) {
  let next = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studioState.record.revision,
    body: editableBody(studioState.record.model, {
      defaultTemplate: {
        scene: {
          location: "地点" + label,
          time: "时间" + label,
          situation: "情境" + label,
        },
      },
    }),
  });
  next = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: next.record.revision,
  });
  return harness.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: next.record.revision,
    buildId: next.build.buildId,
  });
}

test("Release publication stays explicit and Binding rollback only changes future Sessions", async () => {
  const harness = createHarness();
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  const firstPublished = await publishLabeledRelease(harness, studio, "一");
  assert.equal(firstPublished.record.binding, null);

  const boundFirst = await harness.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: firstPublished.record.revision,
    releaseId: firstPublished.release.releaseId,
  });
  assert.equal(boundFirst.record.binding.status, "active");
  assert.equal(boundFirst.record.binding.bindingRevision, 1);
  const firstVersion = boundFirst.record.binding.bindingRevision;

  const secondPublished = await publishLabeledRelease(
    harness,
    boundFirst,
    "二",
  );
  assert.equal(
    secondPublished.record.binding.releaseRef.releaseId,
    firstPublished.release.releaseId,
  );
  assert.equal(secondPublished.record.binding.status, "needs_review");

  const boundSecond = await harness.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: secondPublished.record.revision,
    releaseId: secondPublished.release.releaseId,
  });
  assert.equal(
    boundSecond.record.binding.releaseRef.releaseId,
    secondPublished.release.releaseId,
  );

  const rolledBack = await harness.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: boundSecond.record.revision,
    releaseId: firstPublished.release.releaseId,
  });
  assert.equal(
    rolledBack.record.binding.releaseRef.releaseId,
    firstPublished.release.releaseId,
  );
  assert.equal(
    rolledBack.record.binding.bindingRevision > firstVersion,
    true,
  );
  assert.equal(rolledBack.record.releases.length, 2);
});

test("archiving and revoking Releases preserve digests and fail closed for new Binding", async () => {
  const harness = createHarness();
  const studio = await harness.studio.generateModel({ cardId: CARD_ID });
  const firstPublished = await publishLabeledRelease(harness, studio, "一");
  const bound = await harness.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: firstPublished.record.revision,
    releaseId: firstPublished.release.releaseId,
  });
  const originalDigest = firstPublished.release.releaseDigest;
  const archived = await harness.studio.archiveRelease({
    cardId: CARD_ID,
    expectedRevision: bound.record.revision,
    releaseId: firstPublished.release.releaseId,
  });
  assert.equal(archived.release.lifecycleStatus, "archived");
  assert.equal(archived.release.releaseDigest, originalDigest);
  assert.equal(archived.record.binding.status, "needs_review");
  await assert.rejects(
    () => harness.studio.selectBinding({
      cardId: CARD_ID,
      expectedRevision: archived.record.revision,
      releaseId: firstPublished.release.releaseId,
    }),
    error => error.code === "PROGRAM_STUDIO_RELEASE_NOT_BINDABLE",
  );
  const readback = await harness.studio.readRelease({
    cardId: CARD_ID,
    releaseId: firstPublished.release.releaseId,
  });
  assert.equal(readback.release.releaseDigest, originalDigest);
  const secondPublished = await publishLabeledRelease(harness, archived, "二");
  const boundSecond = await harness.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: secondPublished.record.revision,
    releaseId: secondPublished.release.releaseId,
  });
  const revoked = await harness.studio.revokeRelease({
    cardId: CARD_ID,
    expectedRevision: boundSecond.record.revision,
    releaseId: secondPublished.release.releaseId,
  });
  assert.equal(revoked.release.lifecycleStatus, "revoked");
  assert.equal(
    revoked.release.releaseDigest,
    secondPublished.release.releaseDigest,
  );
  assert.equal(revoked.record.binding.status, "blocked");
});

test("Release usage ledger is idempotent and never allows removed refs to revive", async () => {
  const harness = createHarness();
  const studio = await harness.studio.generateModel({ cardId: CARD_ID });
  const published = await publishLabeledRelease(harness, studio, "一");
  const usage = {
    cardId: CARD_ID,
    releaseId: published.release.releaseId,
    releaseDigest: published.release.releaseDigest,
    sessionId: "scene-session:test",
    gameId: "game-usage",
    usageRefId: "usage:test",
  };
  const reserved = await harness.studio.reserveReleaseUsage(usage);
  assert.equal(reserved.reused, false);
  assert.equal(reserved.ledger.refs[0].state, "reserved");
  const reservedAgain = await harness.studio.reserveReleaseUsage(usage);
  assert.equal(reservedAgain.reused, true);
  const live = await harness.studio.confirmReleaseUsage(usage);
  assert.equal(live.ledger.refs[0].state, "live");
  const liveAgain = await harness.studio.confirmReleaseUsage(usage);
  assert.equal(liveAgain.reused, true);
  await assert.rejects(
    () => harness.studio.reserveReleaseUsage({
      ...usage,
      usageRefId: "usage:other",
    }),
    error => error.code === "PROGRAM_STUDIO_USAGE_SESSION_CONFLICT",
  );
  const removed = await harness.studio.removeReleaseUsage(usage);
  assert.equal(removed.ledger.refs[0].state, "removed");
  const removedAgain = await harness.studio.removeReleaseUsage(usage);
  assert.equal(removedAgain.reused, true);
  await assert.rejects(
    () => harness.studio.confirmReleaseUsage(usage),
    error => error.code === "PROGRAM_STUDIO_USAGE_REF_REMOVED",
  );
});

test("Release history and artifacts are not silently pruned after ten versions", async () => {
  const harness = createHarness();
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  let firstRelease = null;
  for (let index = 1; index <= 11; index += 1) {
    const published = await publishLabeledRelease(
      harness,
      studio,
      String(index),
    );
    if (index === 1) firstRelease = published.release;
    studio = published;
  }
  assert.equal(studio.record.releases.length, 11);
  const firstReadback = await harness.studio.readRelease({
    cardId: CARD_ID,
    releaseId: firstRelease.releaseId,
  });
  assert.ok(Object.keys(firstReadback.artifacts).length >= 2);
});

test("Studio persists controlled presentation slots and rejects executable markup", async () => {
  const harness = createHarness();
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  const presentation = {
    themeId: "mist",
    background: { kind: "card-cover" },
    portraits: [{
      slotId: "portrait-1",
      characterName: "旧友",
      source: "cast-asset",
    }],
  };
  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model, { presentation }),
  });
  assert.equal(studio.record.model.model.presentation.themeId, "mist");
  const built = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
  });
  const published = await harness.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  const readback = await harness.studio.readRelease({
    cardId: CARD_ID,
    releaseId: published.release.releaseId,
  });
  const manifest = readback.artifacts["release-manifest:" + published.release.releaseId];
  assert.equal(manifest.presentation.themeId, "mist");
  assert.deepEqual(manifest.presentation.background, { kind: "card-cover" });

  await assert.rejects(
    () => harness.studio.saveModel({
      cardId: CARD_ID,
      expectedRevision: published.record.revision,
      body: editableBody(published.record.model, {
        presentation: {
          themeId: "deep",
          background: { kind: "none", url: "javascript:alert(1)" },
          portraits: [],
        },
      }),
    }),
    error => error.code === "PROGRAM_STUDIO_VALUE_INVALID",
  );
});

test("Studio binds explicit target capability modules without embedding engine rules", async () => {
  const registry = createTargetCapabilityRegistry({
    descriptors: [{
      schemaVersion: 1,
      adapterId: "adapter-life",
      adapterVersion: "1.0.0",
      contractVersion: 1,
      engineFamily: "tavern:life-sim",
      engineVersion: "1.0.0",
      gameMode: "life-sim",
      variableSchemas: [{
        variableSchemaId: "life.variables",
        variableSchemaVersion: "1.0.0",
        cardIds: [CARD_ID],
        modules: [{
          moduleId: "party",
          moduleVersion: "1.0.0",
          required: true,
          targetKind: "extension",
          fields: [{
            path: "members",
            type: "array",
            required: true,
            maxItems: 12,
          }],
          readbackFields: ["members"],
        }, {
          moduleId: "inventory",
          moduleVersion: "1.0.0",
          required: false,
          targetKind: "extension",
          fields: [{
            path: "money",
            type: "integer",
            required: false,
            minimum: 0,
          }],
          readbackFields: ["money"],
        }],
      }],
    }],
  });
  const harness = createHarness({
    targetCapabilityRegistry: registry,
    sandboxModeAvailable: true,
  });
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  assert.equal(studio.targetCapabilities.available, true);
  assert.equal(studio.targetCapabilities.adapters[0].adapterId, "adapter-life");

  studio = await harness.studio.selectTarget({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    adapterId: "adapter-life",
  });
  assert.equal(studio.record.model.model.targetCapability.adapterId, "adapter-life");
  assert.deepEqual(
    studio.record.model.model.modules.map(module => [
      module.moduleId,
      module.enabled,
    ]),
    [["party", true], ["inventory", false]],
  );
  assert.deepEqual(
    studio.record.model.model.stateVariables.map(variable => variable.path),
    ["modules.party.members"],
  );

  const built = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
  });
  assert.equal(built.build.status, "succeeded");
  assert.equal(built.build.runtimeRequirement.runtimeId, "adapter-life");
  const published = await harness.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  assert.equal(published.release.runtimeContractRef.runtimeId, "adapter-life");
  assert.equal(
    published.release.runtimeContractRef.contractId,
    "flyleaf.target-capability.v1",
  );
  assert.deepEqual(
    published.release.modules.map(module => module.moduleId),
    ["party"],
  );

  studio = await harness.studio.selectTarget({
    cardId: CARD_ID,
    expectedRevision: published.record.revision,
    adapterId: "adapter-life",
    enabledModuleIds: ["party", "inventory"],
  });
  assert.deepEqual(
    studio.record.model.model.modules.map(module => [
      module.moduleId,
      module.enabled,
    ]),
    [["party", true], ["inventory", true]],
  );
  await assert.rejects(
    () => harness.studio.selectTarget({
      cardId: CARD_ID,
      expectedRevision: studio.record.revision,
      adapterId: "adapter-life",
      enabledModuleIds: ["inventory"],
    }),
    error => error.code === "PROGRAM_STUDIO_TARGET_MODULE_REQUIRED",
  );
  studio = await harness.studio.selectTarget({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    adapterId: null,
  });
  assert.equal(studio.record.model.model.targetCapability, undefined);
  assert.equal(studio.record.model.model.modules[0].moduleId, "scene-core");
});

test("Studio fails closed when the sandbox target registry is unavailable", async () => {
  const harness = createHarness();
  const studio = await harness.studio.generateModel({ cardId: CARD_ID });
  assert.equal(studio.targetCapabilities.available, false);
  await assert.rejects(
    () => harness.studio.selectTarget({
      cardId: CARD_ID,
      expectedRevision: studio.record.revision,
      adapterId: "adapter-life",
    }),
    error => error.code === "PROGRAM_STUDIO_SANDBOX_UNAVAILABLE",
  );
});

test("Studio clears controlled presentation slots when explicitly reset", async () => {
  const harness = createHarness();
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model, {
      presentation: {
        schemaVersion: 1,
        themeId: "mist",
        background: { kind: "card-cover" },
        portraits: [{
          slotId: "portrait-1",
          characterName: "旧友",
          source: "cast-asset",
        }],
      },
    }),
  });
  assert.equal(studio.record.model.model.presentation.themeId, "mist");
  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model, {
      presentation: {
        schemaVersion: 1,
        themeId: "inherit",
        background: { kind: "none" },
        portraits: [],
      },
    }),
  });
  assert.equal(studio.record.model.model.presentation, undefined);
  const built = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
  });
  const published = await harness.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  const readback = await harness.studio.readRelease({
    cardId: CARD_ID,
    releaseId: published.release.releaseId,
  });
  const manifest = readback.artifacts["release-manifest:" + published.release.releaseId];
  assert.equal(manifest.presentation, undefined);
});

test("Studio rejects target state tampering and stale target builds", async () => {
  const registry = createTargetCapabilityRegistry();
  const unregister = registry.register(targetCapabilityDescriptor());
  const harness = createHarness({
    targetCapabilityRegistry: registry,
    sandboxModeAvailable: true,
  });
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  studio = await harness.studio.selectTarget({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    adapterId: "adapter-life",
  });
  await assert.rejects(
    () => harness.studio.saveModel({
      cardId: CARD_ID,
      expectedRevision: studio.record.revision,
      body: editableBody(studio.record.model, {
        stateVariables: [{
          path: "scene.turn",
          type: "integer",
          required: true,
        }],
      }),
    }),
    error => error.code === "PROGRAM_STUDIO_TARGET_STATE_INVALID",
  );
  unregister();
  const before = JSON.stringify(harness.getData());
  await assert.rejects(
    () => harness.studio.buildModel({
      cardId: CARD_ID,
      expectedRevision: studio.record.revision,
    }),
    error => error.code === "PROGRAM_STUDIO_TARGET_STALE",
  );
  assert.equal(JSON.stringify(harness.getData()), before);
});

test("Studio readTargets and preview stay read-only and resolve controlled assets", async () => {
  const registry = createTargetCapabilityRegistry({
    descriptors: [targetCapabilityDescriptor()],
  });
  const harness = createHarness({
    targetCapabilityRegistry: registry,
    sandboxModeAvailable: true,
    assetResolver: {
      async getCardImage({ gameId }) {
        return gameId
          ? {
              url: "/api/dsh-tavern/cards/cover.png",
              mediaType: "image/png",
            }
          : null;
      },
      async getCastAssets({ gameId }) {
        return gameId
          ? {
              characters: [{
                name: "旧友",
                avatarUrl: "/api/dsh-tavern/cast/friend.png",
              }],
            }
          : { characters: [] };
      },
    },
  });
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  const originalLookup = harness.tavern.getGameCardId;
  harness.tavern.getGameCardId = async () => "cards/other";
  const noPresentationPreview = await harness.studio.previewStudio({
    cardId: CARD_ID,
    gameId: "game-other",
  });
  assert.equal(
    noPresentationPreview.warnings.some(warning =>
      warning.code === "PROGRAM_STUDIO_PREVIEW_GAME_CARD_MISMATCH"),
    false,
  );
  harness.tavern.getGameCardId = originalLookup;
  const beforeTargets = JSON.stringify(harness.getData());
  const targets = await harness.studio.readTargets({ cardId: CARD_ID });
  assert.equal(targets.status, "available");
  assert.equal(targets.candidates.length, 1);
  assert.equal(targets.candidates[0].adapterId, "adapter-life");
  assert.deepEqual(
    targets.candidates[0].requiredModuleIds,
    ["party"],
  );
  assert.equal(targets.selectedTarget, null);
  assert.equal(JSON.stringify(harness.getData()), beforeTargets);

  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model, {
      presentation: {
        schemaVersion: 1,
        themeId: "deep",
        background: { kind: "card-cover" },
        portraits: [{
          slotId: "portrait-1",
          characterName: "旧友",
          source: "cast-asset",
        }],
      },
    }),
  });
  const beforeDraftPreview = JSON.stringify(harness.getData());
  const draftPreview = await harness.studio.previewStudio({
    cardId: CARD_ID,
    gameId: "game-1",
  });
  assert.equal(draftPreview.available, true);
  assert.equal(draftPreview.source, "draft");
  assert.equal(draftPreview.defaultTemplate.scene.location, "旅店");
  assert.equal(draftPreview.execution.kind, "scene-core-reference");
  assert.equal(draftPreview.presentation.background.status, "available");
  assert.equal(draftPreview.presentation.portraits[0].status, "available");
  assert.equal(draftPreview.boundary.persisted, false);
  assert.equal(draftPreview.boundary.sessionCreated, false);
  assert.equal(draftPreview.boundary.modelCalled, false);
  assert.equal(JSON.stringify(harness.getData()), beforeDraftPreview);

  studio = await harness.studio.selectTarget({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    adapterId: "adapter-life",
    enabledModuleIds: ["party", "inventory"],
  });
  const refreshedTargets = await harness.studio.readTargets({ cardId: CARD_ID });
  assert.equal(refreshedTargets.selectedTarget.status, "current");
  const adapterPreview = await harness.studio.previewStudio({
    cardId: CARD_ID,
  });
  assert.equal(adapterPreview.execution.kind, "target-adapter-contract");
  assert.equal(adapterPreview.execution.status, "contract-only");
  assert.equal(adapterPreview.execution.available, true);
  assert.equal(adapterPreview.presentation.background.status, "unavailable");
  assert.deepEqual(
    adapterPreview.modules.map(module => module.moduleId),
    ["party", "inventory"],
  );
  assert.equal(
    adapterPreview.modules[0].fields[0].readback,
    true,
  );

  const built = await harness.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: adapterPreview.boundary.persisted === false
      ? studio.record.revision + 0
      : 0,
  });
  const published = await harness.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  const releasePreview = await harness.studio.previewStudio({
    cardId: CARD_ID,
    releaseId: published.release.releaseId,
    gameId: "game-1",
  });
  assert.equal(releasePreview.source, "release");
  assert.equal(
    releasePreview.release.releaseId,
    published.release.releaseId,
  );
  assert.equal(releasePreview.presentation.background.status, "available");
  harness.tavern.getGameCardId = async () => "cards/other";
  const mismatchedPreview = await harness.studio.previewStudio({
    cardId: CARD_ID,
    gameId: "game-other",
  });
  assert.equal(mismatchedPreview.presentation.background.status, "unavailable");
  assert.equal(
    mismatchedPreview.presentation.portraits[0].status,
    "unavailable",
  );
  assert.ok(mismatchedPreview.warnings.some(warning =>
    warning.code === "PROGRAM_STUDIO_PREVIEW_GAME_CARD_MISMATCH"));
  harness.tavern.getGameCardId = originalLookup;
});

test("Studio projects release usage counts without exposing session identities", async () => {
  const harness = createHarness();
  const studio = await harness.studio.generateModel({ cardId: CARD_ID });
  const published = await publishLabeledRelease(harness, studio, "usage");
  const usage = {
    cardId: CARD_ID,
    releaseId: published.release.releaseId,
    releaseDigest: published.release.releaseDigest,
    sessionId: "scene-session:summary",
    gameId: "game-summary",
    usageRefId: "usage:summary",
  };
  await harness.studio.reserveReleaseUsage(usage);
  await harness.studio.confirmReleaseUsage(usage);
  const projected = await harness.studio.readStudio({ cardId: CARD_ID });
  const summary = projected.usageSummary[published.release.releaseId];
  assert.equal(summary.live, 1);
  assert.equal(summary.protected, 1);
  assert.equal(Object.hasOwn(summary, "sessionId"), false);
  assert.equal(Object.hasOwn(summary, "gameId"), false);
});

test("Studio exports a bounded Flyleaf config without card, Release or Session data", async () => {
  const harness = createHarness();
  let studio = await harness.studio.generateModel({ cardId: CARD_ID });
  studio = await harness.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model, {
      allowedActions: ["观察环境", "与旧友交谈"],
      presentation: {
        schemaVersion: 1,
        themeId: "deep",
        background: { kind: "card-cover" },
        portraits: [{
          slotId: "portrait-1",
          characterName: "旧友",
          source: "cast-asset",
        }],
      },
    }),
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
  await harness.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: published.record.revision,
    releaseId: published.release.releaseId,
  });
  const before = JSON.stringify(harness.getData());
  const config = await harness.studio.exportConfig({ cardId: CARD_ID });
  assert.equal(JSON.stringify(harness.getData()), before);
  assert.deepEqual(Object.keys(config).sort(), [
    "cardRef",
    "engineProfileRef",
    "exportedAt",
    "format",
    "model",
    "schemaVersion",
    "sourceSetRef",
    "target",
  ]);
  assert.equal(config.format, "flyleaf-program-config");
  assert.equal(config.schemaVersion, 1);
  assert.deepEqual(config.cardRef, {
    cardId: CARD_ID,
    cardRevision: 3,
  });
  assert.equal(config.target, null);
  assert.equal(Object.hasOwn(config.model, "targetCapability"), false);
  assert.deepEqual(config.model.allowedActions, ["观察环境", "与旧友交谈"]);
  assert.equal(config.model.presentation.themeId, "deep");
  const text = JSON.stringify(config);
  assert.equal(text.includes("清晨，你把旅店的门推开"), false);
  assert.equal(text.includes("旧友在旅行途中来到小镇"), false);
  assert.equal(text.includes("releaseId"), false);
  assert.equal(text.includes("sessionId"), false);
  assert.equal(text.includes("turns"), false);

  const releaseConfig = await harness.studio.exportConfig({
    cardId: CARD_ID,
    releaseId: published.release.releaseId,
  });
  assert.deepEqual(releaseConfig.model.allowedActions, [
    "观察环境",
    "与旧友交谈",
  ]);
  assert.equal(releaseConfig.target, null);
});

test("Studio previews config imports read-only and only writes on explicit apply", async () => {
  const source = createHarness();
  let studio = await source.studio.generateModel({ cardId: CARD_ID });
  studio = await source.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model, {
      allowedActions: ["观察环境", "交谈"],
    }),
  });
  const built = await source.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
  });
  const published = await source.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: built.record.revision,
    buildId: built.build.buildId,
  });
  const bound = await source.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: published.record.revision,
    releaseId: published.release.releaseId,
  });
  const config = await source.studio.exportConfig({ cardId: CARD_ID });
  const edited = structuredClone(config);
  edited.model.allowedActions = ["观察环境", "出门散步"];

  const target = createHarness();
  let targetStudio = await target.studio.generateModel({ cardId: CARD_ID });
  targetStudio = await target.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: targetStudio.record.revision,
    body: editableBody(targetStudio.record.model, {
      allowedActions: ["观察环境", "交谈"],
    }),
  });
  const targetBuilt = await target.studio.buildModel({
    cardId: CARD_ID,
    expectedRevision: targetStudio.record.revision,
  });
  const targetPublished = await target.studio.publishRelease({
    cardId: CARD_ID,
    expectedRevision: targetBuilt.record.revision,
    buildId: targetBuilt.build.buildId,
  });
  const targetBound = await target.studio.selectBinding({
    cardId: CARD_ID,
    expectedRevision: targetPublished.record.revision,
    releaseId: targetPublished.release.releaseId,
  });
  const beforePreview = JSON.stringify(target.getData());
  const preview = await target.studio.previewConfigImport({
    cardId: CARD_ID,
    config: edited,
  });
  assert.equal(preview.persisted, false);
  assert.equal(preview.compatible, true);
  assert.equal(preview.cardId, CARD_ID);
  assert.equal(preview.cardRevision, 3);
  assert.equal(preview.recordRevision, targetBound.record.revision);
  assert.equal(preview.summary.target, null);
  assert.deepEqual(preview.summary.enabledModuleIds, ["scene-core"]);
  assert.equal(JSON.stringify(target.getData()), beforePreview);

  await assert.rejects(
    () => target.studio.applyConfigImport({
      cardId: CARD_ID,
      expectedRevision: targetBound.record.revision - 1,
      config: edited,
    }),
    error => error.code === "PROGRAM_STUDIO_REVISION_CONFLICT",
  );
  const applied = await target.studio.applyConfigImport({
    cardId: CARD_ID,
    expectedRevision: targetBound.record.revision,
    config: edited,
  });
  assert.equal(applied.imported, true);
  assert.deepEqual(
    applied.record.model.model.allowedActions,
    ["观察环境", "出门散步"],
  );
  assert.equal(
    applied.record.model.modelRevision,
    targetStudio.record.model.modelRevision + 1,
  );
  assert.equal(
    applied.record.releases.length,
    targetBound.record.releases.length,
  );
  assert.equal(
    applied.record.releases[0].releaseDigest,
    targetBound.record.releases[0].releaseDigest,
  );
  assert.equal(
    applied.record.binding.releaseRef.releaseId,
    targetBound.record.binding.releaseRef.releaseId,
  );
  assert.equal(applied.record.binding.status, "needs_review");
  assert.equal(
    JSON.stringify(applied.record.artifacts),
    JSON.stringify(targetBound.record.artifacts),
  );

  const emptyHarness = createHarness();
  const imported = await emptyHarness.studio.applyConfigImport({
    cardId: CARD_ID,
    expectedRevision: 0,
    config: edited,
  });
  assert.equal(imported.imported, true);
  assert.equal(imported.record.model.modelRevision, 1);
  assert.equal(imported.record.model.provenance.modelOrigin, "player");
  assert.deepEqual(imported.record.releases, []);
  assert.equal(imported.record.binding, null);
  assert.equal(imported.record.model.cardRef.cardRevision, 3);
  assert.equal(
    JSON.stringify(emptyHarness.getData()).includes("清晨，你把旅店的门推开"),
    false,
  );
});

test("Studio rejects incompatible or tampered config imports without writing", async () => {
  const source = createHarness();
  let studio = await source.studio.generateModel({ cardId: CARD_ID });
  studio = await source.studio.saveModel({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    body: editableBody(studio.record.model),
  });
  const config = await source.studio.exportConfig({ cardId: CARD_ID });
  const target = createHarness();
  const before = JSON.stringify(target.getData());

  const assertPreviewCode = async (value, code) => {
    await assert.rejects(
      () => target.studio.previewConfigImport({
        cardId: CARD_ID,
        config: value,
      }),
      error => error.code === code,
    );
    assert.equal(JSON.stringify(target.getData()), before);
  };

  const wrongVersion = structuredClone(config);
  wrongVersion.schemaVersion = 2;
  await assertPreviewCode(wrongVersion, "PROGRAM_STUDIO_CONFIG_VERSION_INVALID");

  const unknownField = structuredClone(config);
  unknownField.extra = true;
  await assertPreviewCode(unknownField, "PROGRAM_STUDIO_CONFIG_INVALID");

  const injectedTarget = structuredClone(config);
  injectedTarget.model.targetCapability = { adapterId: "forged" };
  await assertPreviewCode(injectedTarget, "PROGRAM_STUDIO_CONFIG_INVALID");

  const changedSource = structuredClone(config);
  changedSource.sourceSetRef.sources[0].digest = "sha256:" + "f".repeat(64);
  await assertPreviewCode(changedSource, "PROGRAM_STUDIO_CONFIG_INVALID");

  const otherCardHarness = createHarness({
    card: rawCard({ name: "另一张同 ID 但内容不同的卡" }),
  });
  await otherCardHarness.studio.generateModel({ cardId: CARD_ID });
  const otherCardConfig = await otherCardHarness.studio.exportConfig({
    cardId: CARD_ID,
  });
  await assertPreviewCode(
    otherCardConfig,
    "PROGRAM_STUDIO_CONFIG_SOURCE_MISMATCH",
  );

  const changedModule = structuredClone(config);
  changedModule.model.modules[0].enabled = false;
  await assertPreviewCode(changedModule, "PROGRAM_STUDIO_CONFIG_MODULE_MISMATCH");

  const changedProfile = structuredClone(config);
  changedProfile.engineProfileRef.profileId = "other-engine";
  await assertPreviewCode(changedProfile, "PROGRAM_STUDIO_CONFIG_PROFILE_MISMATCH");

  const oversized = structuredClone(config);
  oversized.padding = "x".repeat(300 * 1024);
  await assertPreviewCode(oversized, "PROGRAM_STUDIO_CONFIG_TOO_LARGE");

  target.setRevision(4);
  await assertPreviewCode(config, "PROGRAM_STUDIO_CONFIG_CARD_MISMATCH");
});

test("Studio config round-trips explicit target capability without trusting file fields", async () => {
  const registry = createTargetCapabilityRegistry({
    descriptors: [targetCapabilityDescriptor()],
  });
  const source = createHarness({
    targetCapabilityRegistry: registry,
    sandboxModeAvailable: true,
  });
  let studio = await source.studio.generateModel({ cardId: CARD_ID });
  studio = await source.studio.selectTarget({
    cardId: CARD_ID,
    expectedRevision: studio.record.revision,
    adapterId: "adapter-life",
    enabledModuleIds: ["party", "inventory"],
  });
  const config = await source.studio.exportConfig({ cardId: CARD_ID });
  assert.equal(config.target.adapterId, "adapter-life");
  const expectedCapability = registry.resolve({
    analysis: await source.analysis.analyzeCard({ cardId: CARD_ID }),
    selectedAdapterId: "adapter-life",
  });
  assert.equal(
    config.target.capabilityDigest,
    expectedCapability.selected.capabilityDigest,
  );
  assert.deepEqual(config.target.enabledModuleIds, ["party", "inventory"]);
  assert.equal(Object.hasOwn(config.model, "targetCapability"), false);
  assert.equal(Object.hasOwn(config.model, "target"), false);

  const registry2 = createTargetCapabilityRegistry({
    descriptors: [targetCapabilityDescriptor()],
  });
  const target = createHarness({
    targetCapabilityRegistry: registry2,
    sandboxModeAvailable: true,
  });
  const preview = await target.studio.previewConfigImport({
    cardId: CARD_ID,
    config,
  });
  assert.equal(preview.summary.target.adapterId, "adapter-life");
  assert.deepEqual(
    preview.summary.enabledModuleIds,
    ["party", "inventory"],
  );
  const applied = await target.studio.applyConfigImport({
    cardId: CARD_ID,
    expectedRevision: 0,
    config,
  });
  assert.equal(applied.record.model.model.targetCapability.adapterId, "adapter-life");
  assert.deepEqual(
    applied.record.model.model.stateVariables.map(variable => variable.path),
    ["modules.party.members", "modules.inventory.money"],
  );

  const unavailable = createHarness();
  await assert.rejects(
    () => unavailable.studio.previewConfigImport({
      cardId: CARD_ID,
      config,
    }),
    error => error.code === "PROGRAM_STUDIO_CONFIG_TARGET_UNAVAILABLE",
  );

  const tamperedState = structuredClone(config);
  tamperedState.model.stateVariables[0].type = "string";
  await assert.rejects(
    () => target.studio.previewConfigImport({
      cardId: CARD_ID,
      config: tamperedState,
    }),
    error => error.code === "PROGRAM_STUDIO_CONFIG_STATE_MISMATCH",
  );

  const tamperedDigest = structuredClone(config);
  tamperedDigest.target.capabilityDigest = "sha256:" + "e".repeat(64);
  await assert.rejects(
    () => target.studio.previewConfigImport({
      cardId: CARD_ID,
      config: tamperedDigest,
    }),
    error => error.code === "PROGRAM_STUDIO_CONFIG_TARGET_MISMATCH",
  );
});

test("Studio validates explicit opening parameters and fills scoped opening defaults", async () => {
  const harness = createHarness({
    card: rawCard({
      scenario: "",
      first_mes: "你将作为 旅店住客，在 清晨 的 海边旅店 开始。"
        + "你把门推开，海风灌了进来。",
      alternate_greetings: [
        "你将作为 旅行者，在 傍晚 的 海边车站 开始。"
          + "旧友站在门口等你。",
      ],
    }),
  });
  const analysis = await harness.analysis.analyzeCard({ cardId: CARD_ID });
  const opening = analysis.openingCatalog.presets[0];
  const studio = await harness.studio.generateModel({
    cardId: CARD_ID,
    openingId: opening.presetId,
    openingDigest: opening.contentDigest,
  });
  const template = studio.record.model.model.defaultTemplate;

  assert.equal(template.protagonist.identity, "旅店住客");
  assert.equal(template.scene.location, "海边旅店");
  assert.equal(template.scene.time, "清晨");
  assert.match(template.scene.situation, /你把门推开/u);

  await assert.rejects(
    () => harness.studio.generateModel({
      cardId: CARD_ID,
      openingId: "opening:missing",
      openingDigest: opening.contentDigest,
    }),
    error => error.code === "OPENING_ANALYSIS_OPENING_NOT_FOUND",
  );
  await assert.rejects(
    () => harness.studio.generateModel({
      cardId: CARD_ID,
      openingId: opening.presetId,
      openingDigest: "sha256:" + "0".repeat(64),
    }),
    error => error.code === "OPENING_ANALYSIS_OPENING_CHANGED",
  );
  await assert.rejects(
    () => harness.studio.generateModel({
      cardId: CARD_ID,
      openingDigest: opening.contentDigest,
    }),
    error => error.code === "PROGRAM_STUDIO_OPENING_INVALID",
  );
});
