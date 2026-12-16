import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import {
  createSceneRuntimeEngineAdapter,
  createSceneRuntimeService,
  SCENE_RUNTIME_SYSTEM_PROMPT,
} from "../src/services/scene-runtime.mjs";
import { createOpeningSessionRepository } from "../src/storage/opening-session-repository.mjs";

const GAME_ID = "game-001";
const CARD_ID = "cards/test-story.json";
const MODEL_KEY = "program-model:model-1:1";
const FIXED_NOW = 1700000000000;

function clone(value) {
  return value === null || value === undefined
    ? value
    : structuredClone(value);
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

function digest(label) {
  return sha256(label);
}

function sampleFrozenOpening(overrides = {}) {
  const content = "清晨，旅店刚刚开门。";
  return {
    schemaVersion: 1,
    frozenOpeningId: "frozen-opening:1",
    gameId: GAME_ID,
    frozenRevision: 1,
    card: {
      cardId: CARD_ID,
      revision: 3,
    },
    analysisId: "analysis:1",
    sourceDigest: digest("source"),
    scene: {
      draftId: "scene-draft:1",
      revision: 1,
      origins: {
        "protagonist.displayName": "player",
        "protagonist.identity": "player",
        "scene.location": "worldbook",
        "scene.time": "player",
        "scene.situation": "player",
        "cast.present": "worldbook",
        relationships: "player",
      },
      values: {
        protagonist: {
          displayName: "林",
          identity: "旅人",
        },
        scene: {
          location: "海边旅店",
          time: "清晨",
          situation: "旅店刚刚开门。",
        },
        cast: {
          present: ["旧友"],
        },
        relationships: [{
          person: "旧友",
          relation: "久别重逢",
        }],
      },
    },
    opening: {
      draftId: "opening-draft:1",
      revision: 1,
      mode: "card",
      sourceOpeningId: "opening:1",
      content,
      contentDigest: sha256(content),
    },
    usedCandidateIds: [],
    sources: [],
    entries: [],
    checks: {
      technical: [],
      narrative: [],
      info: [],
    },
    snapshotDigest: digest("snapshot"),
    frozenAt: 100,
    ...overrides,
  };
}

function sampleModel() {
  return {
    schemaVersion: 2,
    modelId: "model:1",
    modelRevision: 1,
    cardRef: {
      cardId: CARD_ID,
      cardRevision: 3,
    },
    model: {
      stateVariables: [
        { path: "scene.turn", type: "integer", required: true },
        { path: "scene.lastAction", type: "string", required: false },
        { path: "mood", type: "integer", required: false },
      ],
      modules: [{
        moduleId: "scene-core",
        moduleVersion: "1.0.0",
        enabled: true,
      }],
      allowedActions: ["观察环境", "与人交谈"],
      minimumRules: ["保持已冻结的场景事实"],
      limitations: [],
      requiredConfirmations: [],
    },
    modelDigest: digest("model"),
  };
}

function sampleRelease(overrides = {}) {
  const model = sampleModel();
  const release = {
    schemaVersion: 1,
    releaseId: "release:1",
    releaseVersion: "0.1.0",
    releaseDigest: digest("release"),
    cardRef: {
      cardId: CARD_ID,
      cardRevision: 3,
    },
    runtimeContractRef: {
      runtimeId: "flyleaf.scene-runtime",
      contractId: "flyleaf.scene-runtime.v1",
      contractVersion: 1,
      capabilityDigest: digest("capability"),
    },
    compatibilityRequirements: {
      minRuntimeContractVersion: 1,
      requiredModuleIds: ["scene-core"],
      sourceRevisionSensitive: true,
    },
    modules: [{
      moduleId: "scene-core",
      moduleVersion: "1.0.0",
      required: true,
    }],
    payload: {
      payloadVersion: 1,
      artifactDigest: digest("payload"),
      artifacts: [{
        kind: "model",
        mediaType: "application/json",
        digest: model.modelDigest,
        sizeBytes: 1024,
        storageKey: MODEL_KEY,
      }],
    },
    publishedAt: 100,
    lifecycleStatus: "published",
    ...overrides,
  };
  return {
    release,
    artifacts: {
      [MODEL_KEY]: model,
    },
  };
}

function createStudio({
  release = sampleRelease().release,
  artifacts = sampleRelease().artifacts,
  bindingStatus = "active",
  extraReleases = [],
} = {}) {
  let currentRelease = clone(release);
  let currentArtifacts = clone(artifacts);
  let bindingRelease = clone(release);
  let status = bindingStatus;
  const usageCalls = [];
  const releaseMap = new Map([
    [release.releaseId, {
      release: clone(release),
      artifacts: clone(artifacts),
    }],
    ...extraReleases.map(item => [item.release.releaseId, {
      release: clone(item.release),
      artifacts: clone(item.artifacts),
    }]),
  ]);
  const service = {
    async readStudio({ cardId } = {}) {
      assert.equal(cardId, bindingRelease.cardRef.cardId);
      return {
        record: {
          binding: status === "active"
            ? {
                status: "active",
                bindingRevision: 1,
                releaseRef: {
                  releaseId: bindingRelease.releaseId,
                  releaseDigest: bindingRelease.releaseDigest,
                  releaseVersion: bindingRelease.releaseVersion,
                },
              }
            : {
                status,
                bindingRevision: 1,
                releaseRef: null,
              },
        },
      };
    },
    async readRelease({ cardId, releaseId } = {}) {
      assert.equal(cardId, currentRelease.cardRef.cardId);
      const entry = releaseMap.get(releaseId);
      assert.ok(entry);
      return {
        release: clone(entry.release),
        artifacts: clone(entry.artifacts),
      };
    },
    async reserveReleaseUsage(input) {
      usageCalls.push(["reserve", clone(input)]);
      return { reused: false };
    },
    async confirmReleaseUsage(input) {
      usageCalls.push(["confirm", clone(input)]);
      return { reused: false };
    },
    async removeReleaseUsage(input) {
      usageCalls.push(["remove", clone(input)]);
      return { reused: false };
    },
  };
  return {
    service,
    usageCalls,
    setBindingStatus(value) {
      status = value;
    },
    setBindingRelease(releaseId) {
      const entry = releaseMap.get(releaseId);
      assert.ok(entry);
      bindingRelease = clone(entry.release);
      currentRelease = clone(entry.release);
      currentArtifacts = clone(entry.artifacts);
    },
    setRelease(value) {
      currentRelease = clone(value);
      releaseMap.set(value.releaseId, {
        release: clone(value),
        artifacts: clone(currentArtifacts),
      });
      if (bindingRelease.releaseId === value.releaseId) {
        bindingRelease = clone(value);
      }
    },
    setModel(value) {
      currentArtifacts[MODEL_KEY] = clone(value);
      const entry = releaseMap.get(currentRelease.releaseId);
      if (entry) {
        entry.artifacts[MODEL_KEY] = clone(value);
      }
    },
  };
}

function createRepository(frozenOpening = sampleFrozenOpening()) {
  const sidecars = new Map();
  let frozen = clone(frozenOpening);
  return {
    async readFrozenOpening({ gameId } = {}) {
      return gameId === frozen.gameId ? clone(frozen) : null;
    },
    async readProgramRuntime({ gameId } = {}) {
      return sidecars.has(gameId) ? clone(sidecars.get(gameId)) : null;
    },
    async saveProgramRuntime({
      gameId,
      expectedRevision,
      envelope,
    } = {}) {
      const currentRevision = sidecars.get(gameId)?.revision ?? 0;
      if (currentRevision !== expectedRevision) {
        throw Object.assign(new Error("revision conflict"), {
          code: "PROGRAM_RUNTIME_REVISION_CONFLICT",
        });
      }
      sidecars.set(gameId, clone(envelope));
      return clone(envelope);
    },
    async clearProgramRuntime({ gameId, expectedRevision } = {}) {
      const currentRevision = sidecars.get(gameId)?.revision ?? 0;
      if (currentRevision !== expectedRevision) {
        throw Object.assign(new Error("revision conflict"), {
          code: "PROGRAM_RUNTIME_REVISION_CONFLICT",
        });
      }
      sidecars.delete(gameId);
      return null;
    },
    setFrozenOpening(value) {
      frozen = clone(value);
    },
    setProgramRuntime(gameId, envelope) {
      sidecars.set(gameId, clone(envelope));
    },
    sidecar(gameId = GAME_ID) {
      return sidecars.has(gameId) ? clone(sidecars.get(gameId)) : null;
    },
  };
}

function createRuntime({
  repository = createRepository(),
  studio = createStudio(),
  narrate = async () => ({ text: "门后传来脚步声。" }),
  assetResolver = null,
  terminalProjector = null,
} = {}) {
  return createSceneRuntimeService({
    studioService: studio.service,
    openingRepository: repository,
    narrate,
    assetResolver,
    terminalProjector,
    now: () => FIXED_NOW,
  });
}

test("scene Runtime initializes once from an active Release and reads a stable projection", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  const runtime = createRuntime({ repository });

  const inspected = await runtime.inspect({
    gameId: GAME_ID,
    frozenOpening,
  });
  assert.equal(inspected.supported, true);
  assert.equal(inspected.releaseRef.releaseId, "release:1");

  const first = await runtime.initialize({
    gameId: GAME_ID,
    frozenOpening,
  });
  assert.equal(first.reused, false);
  assert.equal(first.programSession.status, "runtime_linked");
  assert.equal(first.programSession.releaseRef.releaseId, "release:1");
  assert.match(first.programSession.usageRefId, /^usage:/);
  assert.equal(first.runtime.revision, 1);
  assert.equal(first.runtime.variables.scene.turn, 0);
  assert.equal(first.runtime.variables.scene.lastAction, "");
  assert.equal(first.runtime.variables.mood, 0);
  assert.equal(first.projection.available, true);
  assert.deepEqual(first.projection.scene.protagonist, {
    displayName: "林",
    identity: "旅人",
  });
  assert.equal(first.projection.openingText, "清晨，旅店刚刚开门。");
  assert.deepEqual(first.projection.allowedActions, [
    "观察环境",
    "与人交谈",
  ]);

  const again = await runtime.initialize({
    gameId: GAME_ID,
    frozenOpening,
  });
  assert.equal(again.reused, true);
  assert.equal(again.runtime.revision, 1);

  const read = await runtime.read({ gameId: GAME_ID });
  assert.equal(read.available, true);
  assert.equal(read.session.revision, 1);
  assert.equal(read.session.scene.scene.location, "海边旅店");
  assert.deepEqual(read.session.scene.cast, ["旧友"]);
  assert.equal(read.session.turns.length, 0);
  assert.match(read.session.stateDigest, /^sha256:/);
});

test("scene Runtime advances one turn, rejects stale revisions, and leaves state intact on model failure", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  const prompts = [];
  let mode = "ok";
  const runtime = createRuntime({
    repository,
    narrate: async input => {
      prompts.push(input);
      if (mode === "throw") throw new Error("MODEL_DOWN");
      if (mode === "empty") return { text: "   " };
      return { text: "门被轻轻推开，走廊里亮起一盏灯。" };
    },
  });
  await runtime.initialize({ gameId: GAME_ID, frozenOpening });

  const advanced = await runtime.advance({
    gameId: GAME_ID,
    expectedRevision: 1,
    action: "推门进去",
  });
  assert.equal(advanced.available, true);
  assert.equal(advanced.session.revision, 2);
  assert.equal(advanced.session.variables.scene.turn, 1);
  assert.equal(advanced.session.variables.scene.lastAction, "推门进去");
  assert.equal(advanced.session.turns.length, 1);
  assert.equal(
    advanced.session.turns[0].narrative,
    "门被轻轻推开，走廊里亮起一盏灯。",
  );
  assert.equal(prompts.length, 1);
  assert.equal(prompts[0].system, SCENE_RUNTIME_SYSTEM_PROMPT);
  assert.equal(prompts[0].taskName, "scene-runtime-turn");
  assert.match(prompts[0].prompt, /玩家：林（旅人）/);
  assert.match(prompts[0].prompt, /地点：海边旅店/);
  assert.match(prompts[0].prompt, /【玩家本次行动】\n推门进去/);

  await assert.rejects(
    runtime.advance({
      gameId: GAME_ID,
      expectedRevision: 1,
      action: "再次推门",
    }),
    error => error?.code === "SCENE_RUNTIME_REVISION_CONFLICT",
  );
  mode = "throw";
  await assert.rejects(
    runtime.advance({
      gameId: GAME_ID,
      expectedRevision: 2,
      action: "观察房间",
    }),
    /MODEL_DOWN/,
  );
  mode = "empty";
  await assert.rejects(
    runtime.advance({
      gameId: GAME_ID,
      expectedRevision: 2,
      action: "继续观察",
    }),
    error => error?.code === "SCENE_RUNTIME_NARRATION_EMPTY",
  );
  const unchanged = await runtime.read({ gameId: GAME_ID });
  assert.equal(unchanged.session.revision, 2);
  assert.equal(unchanged.session.turns.length, 1);
});

test("scene Runtime cancels an in-flight model response on game removal without writing", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  let notifyStarted;
  const started = new Promise(resolve => {
    notifyStarted = resolve;
  });
  const runtime = createRuntime({
    repository,
    narrate: ({ signal }) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
      notifyStarted();
    }),
  });
  await runtime.initialize({ gameId: GAME_ID, frozenOpening });

  const pending = runtime.advance({
    gameId: GAME_ID,
    expectedRevision: 1,
    action: "等待回应",
  });
  await started;
  runtime.handleGameRemoved({ gameId: GAME_ID });
  await assert.rejects(
    pending,
    error => error?.code === "SCENE_RUNTIME_CANCELLED",
  );
  assert.equal(repository.sidecar().revision, 1);
});

test("scene Runtime fails closed when the locked Release or frozen snapshot changes", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  const studio = createStudio();
  const runtime = createRuntime({ repository, studio });
  await runtime.initialize({ gameId: GAME_ID, frozenOpening });

  const tamperedRelease = sampleRelease().release;
  tamperedRelease.releaseDigest = digest("tampered-release");
  studio.setRelease(tamperedRelease);
  await assert.rejects(
    runtime.read({ gameId: GAME_ID }),
    error => error?.code === "SCENE_RUNTIME_RELEASE_DIGEST_MISMATCH",
  );

  studio.setRelease(sampleRelease().release);
  repository.setFrozenOpening(sampleFrozenOpening({
    snapshotDigest: digest("tampered-snapshot"),
  }));
  await assert.rejects(
    runtime.read({ gameId: GAME_ID }),
    error => error?.code === "SCENE_RUNTIME_FROZEN_OPENING_MISMATCH",
  );
});

test("scene Runtime adapter reports unsupported without an active scene Release", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  const studio = createStudio({ bindingStatus: "needs_review" });
  const runtime = createRuntime({ repository, studio });
  const adapter = createSceneRuntimeEngineAdapter({
    runtimeService: runtime,
  });

  assert.deepEqual(
    await adapter.supports({ frozenOpening }),
    {
      supported: false,
      reason: "The card has no active Program Release",
    },
  );
  const unsupportedFrozen = sampleFrozenOpening({
    schemaVersion: 2,
  });
  assert.equal(
    (await adapter.supports({ frozenOpening: unsupportedFrozen })).supported,
    false,
  );
});

test("scene Runtime sidecar survives opening writes and a fresh service instance", async () => {
  const gameData = new Map();
  const tavern = {
    async readGameData({ gameId }) {
      return gameData.has(gameId) ? clone(gameData.get(gameId)) : null;
    },
    async saveGameData({ gameId, data }) {
      gameData.set(gameId, clone(data));
    },
  };
  const repository = createOpeningSessionRepository({ tavern });
  const frozenOpening = sampleFrozenOpening();
  await repository.saveFrozenOpening({
    gameId: GAME_ID,
    frozenOpening,
    expectedFrozenRevision: null,
  });
  const runtime = createRuntime({ repository });
  await runtime.initialize({ gameId: GAME_ID, frozenOpening });

  const stored = gameData.get(GAME_ID);
  assert.ok(stored.frozenOpening);
  assert.equal(stored.programRuntime.revision, 1);
  assert.equal(stored.programRuntime.sceneRuntime.revision, 1);
  const openingRecord = await repository.read({ gameId: GAME_ID });
  assert.equal(openingRecord.frozenOpening.frozenOpeningId, "frozen-opening:1");
  assert.equal(openingRecord.programRuntime.revision, 1);

  const restarted = createRuntime({ repository });
  const read = await restarted.read({ gameId: GAME_ID });
  assert.equal(read.available, true);
  assert.equal(read.session.revision, 1);
  assert.equal(read.session.scene.scene.location, "海边旅店");
});

test("a frozen Session locks its exact Release before the first Runtime initialize", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  const first = sampleRelease();
  const secondRelease = sampleRelease({
    releaseId: "release:2",
    releaseVersion: "0.1.1",
    releaseDigest: digest("release-2"),
  }).release;
  const studio = createStudio({
    release: first.release,
    artifacts: first.artifacts,
    extraReleases: [{
      release: secondRelease,
      artifacts: sampleRelease().artifacts,
    }],
  });
  const runtime = createRuntime({ repository, studio });

  const locked = await runtime.lockFrozenSession({
    gameId: GAME_ID,
    frozenOpening,
  });
  assert.equal(locked.locked, true);
  assert.equal(locked.programSession.status, "frozen");
  assert.equal(locked.programSession.releaseRef.releaseId, "release:1");
  assert.equal(
    studio.usageCalls.some(call =>
      call[0] === "reserve" && call[1].releaseId === "release:1"),
    true,
  );

  studio.setBindingRelease("release:2");
  const initialized = await runtime.initialize({
    gameId: GAME_ID,
    frozenOpening,
  });
  assert.equal(initialized.reused, false);
  assert.equal(initialized.programSession.status, "runtime_linked");
  assert.equal(initialized.programSession.releaseRef.releaseId, "release:1");
  assert.equal(initialized.runtime.releaseRef.releaseId, "release:1");
  assert.equal(
    studio.usageCalls.some(call =>
      call[0] === "reserve" && call[1].releaseId === "release:2"),
    false,
  );
  assert.equal(
    studio.usageCalls.some(call =>
      call[0] === "confirm" && call[1].releaseId === "release:1"),
    true,
  );
});

test("archived Releases keep locked Sessions readable while revoked Releases fail closed", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  const studio = createStudio();
  const runtime = createRuntime({ repository, studio });
  await runtime.initialize({ gameId: GAME_ID, frozenOpening });

  studio.setRelease({
    ...sampleRelease().release,
    lifecycleStatus: "archived",
  });
  const blockedNewRuntime = createRuntime({
    repository: createRepository(frozenOpening),
    studio,
  });
  await assert.rejects(
    () => blockedNewRuntime.initialize({ gameId: GAME_ID, frozenOpening }),
    error => error?.code === "SCENE_RUNTIME_RELEASE_UNAVAILABLE",
  );
  const readArchived = await runtime.read({ gameId: GAME_ID });
  assert.equal(readArchived.available, true);
  const advancedArchived = await runtime.advance({
    gameId: GAME_ID,
    expectedRevision: 1,
    action: "轻轻推门",
  });
  assert.equal(advancedArchived.session.revision, 2);

  studio.setRelease({
    ...sampleRelease().release,
    lifecycleStatus: "revoked",
  });
  await assert.rejects(
    () => runtime.read({ gameId: GAME_ID }),
    error => error?.code === "SCENE_RUNTIME_RELEASE_REVOKED",
  );
  assert.equal(repository.sidecar(GAME_ID).sceneRuntime.revision, 2);

  const freshRepository = createRepository(frozenOpening);
  const freshRuntime = createRuntime({
    repository: freshRepository,
    studio,
  });
  await assert.rejects(
    () => freshRuntime.initialize({ gameId: GAME_ID, frozenOpening }),
    error => error?.code === "SCENE_RUNTIME_RELEASE_REVOKED",
  );
});

test("scene Runtime reserves, confirms and removes its UsageLedger reference", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  const studio = createStudio();
  const runtime = createRuntime({ repository, studio });
  const initialized = await runtime.initialize({
    gameId: GAME_ID,
    frozenOpening,
  });
  assert.deepEqual(
    studio.usageCalls.map(call => call[0]),
    ["reserve", "confirm"],
  );
  const usageRefId = initialized.programSession.usageRefId;
  await runtime.handleGameRemoved({ gameId: GAME_ID });
  const removeCall = studio.usageCalls.find(call => call[0] === "remove");
  assert.ok(removeCall);
  assert.equal(removeCall[1].usageRefId, usageRefId);
  assert.equal(removeCall[1].gameId, GAME_ID);
  await runtime.handleGameRemoved({ gameId: GAME_ID });
  assert.equal(
    studio.usageCalls.filter(call => call[0] === "remove").length,
    1,
  );
});

test("a forked game ignores and clears an inherited Program Runtime sidecar", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  const studio = createStudio();
  const runtime = createRuntime({ repository, studio });
  await runtime.initialize({ gameId: GAME_ID, frozenOpening });
  const inherited = repository.sidecar(GAME_ID);
  inherited.programSession.gameId = "game-source";
  inherited.sceneRuntime.gameId = "game-source";
  repository.setProgramRuntime(GAME_ID, inherited);

  const read = await runtime.read({ gameId: GAME_ID });
  assert.equal(read.available, false);

  const initialized = await runtime.initialize({
    gameId: GAME_ID,
    frozenOpening,
  });
  assert.equal(initialized.reused, false);
  assert.equal(initialized.programSession.gameId, GAME_ID);
  assert.equal(initialized.runtime.gameId, GAME_ID);
  assert.notEqual(initialized.programSession.usageRefId, undefined);
});

test("Release presentation resolves host assets without entering Runtime state or digest", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  const release = sampleRelease();
  release.artifacts[MODEL_KEY].model.presentation = {
    schemaVersion: 1,
    themeId: "mist",
    background: { kind: "card-cover" },
    portraits: [{
      slotId: "portrait-1",
      characterName: "旧友",
      source: "cast-asset",
    }],
  };
  const studio = createStudio({
    release: release.release,
    artifacts: release.artifacts,
  });
  const runtime = createRuntime({
    repository,
    studio,
    assetResolver: {
      getCardImage: async () => ({
        url: "/api/dsh-tavern/card-image?path=cards%2Ftest.json",
        mediaType: "image/png",
      }),
      getCastAssets: async () => ({
        characters: [{
          name: "旧友",
          avatarUrl: "/api/dsh-tavern/cast-asset?card=test&file=old.png",
        }],
      }),
    },
  });
  const initialized = await runtime.initialize({
    gameId: GAME_ID,
    frozenOpening,
  });
  const withoutPresentation = createRuntime({
    repository: createRepository(frozenOpening),
    studio: createStudio(),
  });
  const plain = await withoutPresentation.initialize({
    gameId: GAME_ID,
    frozenOpening,
  });
  assert.equal(
    initialized.projection.stateDigest,
    plain.projection.stateDigest,
  );
  assert.equal(
    initialized.projection.presentation.background.status,
    "available",
  );
  assert.equal(
    initialized.projection.presentation.portraits[0].status,
    "available",
  );
  assert.equal("presentation" in initialized.runtime, false);
  assert.equal("presentation" in initialized.programSession, false);
  const read = await runtime.read({ gameId: GAME_ID });
  assert.equal(
    read.session.presentation.themeId,
    "mist",
  );
});

test("same-card Sessions keep their locked Release after Binding rollback", async () => {
  const first = sampleRelease();
  const secondRelease = sampleRelease({
    releaseId: "release:2",
    releaseVersion: "0.1.1",
    releaseDigest: digest("release-2"),
  }).release;
  const studio = createStudio({
    release: first.release,
    artifacts: first.artifacts,
    extraReleases: [{
      release: secondRelease,
      artifacts: sampleRelease().artifacts,
    }],
  });
  const frozenA = sampleFrozenOpening();
  const frozenB = sampleFrozenOpening({
    gameId: "game-002",
    frozenOpeningId: "frozen-opening:2",
    snapshotDigest: digest("snapshot-2"),
  });
  const runtimeA = createRuntime({
    repository: createRepository(frozenA),
    studio,
  });
  const runtimeB = createRuntime({
    repository: createRepository(frozenB),
    studio,
  });
  const sessionA = await runtimeA.initialize({
    gameId: GAME_ID,
    frozenOpening: frozenA,
  });
  assert.equal(sessionA.runtime.releaseRef.releaseId, "release:1");

  studio.setBindingRelease("release:2");
  const sessionB = await runtimeB.initialize({
    gameId: "game-002",
    frozenOpening: frozenB,
  });
  assert.equal(sessionB.runtime.releaseRef.releaseId, "release:2");
  const readA = await runtimeA.read({ gameId: GAME_ID });
  assert.equal(readA.session.release.releaseId, "release:1");
  assert.notEqual(
    sessionA.programSession.sessionId,
    sessionB.programSession.sessionId,
  );
});

test("scene-core never pretends to be an explicit target Adapter", async () => {
  const frozenOpening = sampleFrozenOpening();
  const release = sampleRelease();
  release.release.runtimeContractRef = {
    ...release.release.runtimeContractRef,
    runtimeId: "adapter-life",
    contractId: "flyleaf.target-capability.v1",
  };
  const studio = createStudio({
    release: release.release,
    artifacts: release.artifacts,
  });
  const runtime = createRuntime({
    repository: createRepository(frozenOpening),
    studio,
  });
  await assert.rejects(
    () => runtime.initialize({ gameId: GAME_ID, frozenOpening }),
    error => error?.code === "SCENE_RUNTIME_CONTRACT_UNAVAILABLE",
  );
});

test("scene Runtime keeps terminal projection undeclared without an Adapter projector", async () => {
  const frozenOpening = sampleFrozenOpening();
  const runtime = createRuntime({
    repository: createRepository(frozenOpening),
  });
  const initialized = await runtime.initialize({
    gameId: GAME_ID,
    frozenOpening,
  });
  assert.equal(initialized.projection.terminalProjection, null);
  assert.equal(initialized.projection.terminalProjectionStatus, "undeclared");
  const read = await runtime.read({ gameId: GAME_ID });
  assert.equal(read.session.terminalProjection, null);
  assert.equal(read.session.terminalProjectionStatus, "undeclared");
});

test("scene Runtime projects terminal messages read-only without polluting state or prompts", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  const prompts = [];
  const projectorCalls = [];
  const runtime = createRuntime({
    repository,
    narrate: async input => {
      prompts.push(input.prompt);
      return { text: "门外传来脚步声。" };
    },
    terminalProjector: async ({ gameId, runtime: current }) => {
      projectorCalls.push({
        gameId,
        turn: current.variables.scene.turn,
      });
      return {
        schemaVersion: 1,
        contacts: [{ contactId: "contact-1", displayName: "旧友" }],
        messages: [{
          messageId: "message-turn-" + current.variables.scene.turn,
          contactId: "contact-1",
          direction: "incoming",
          text: "第" + current.variables.scene.turn + "回合密信",
          turn: current.variables.scene.turn,
        }],
      };
    },
  });
  const initialized = await runtime.initialize({
    gameId: GAME_ID,
    frozenOpening,
  });
  assert.equal(initialized.projection.terminalProjectionStatus, "available");
  assert.equal(
    initialized.projection.terminalProjection.messages[0].text,
    "第0回合密信",
  );
  const read = await runtime.read({ gameId: GAME_ID });
  assert.equal(
    read.session.terminalProjection.messages[0].messageId,
    "message-turn-0",
  );
  const advanced = await runtime.advance({
    gameId: GAME_ID,
    expectedRevision: 1,
    action: "推门进去",
  });
  assert.equal(advanced.session.terminalProjectionStatus, "available");
  assert.equal(
    advanced.session.terminalProjection.messages[0].text,
    "第1回合密信",
  );
  assert.equal(prompts.length, 1);
  assert.equal(prompts[0].includes("回合密信"), false);
  const stored = repository.sidecar(GAME_ID);
  assert.equal(JSON.stringify(stored).includes("terminalProjection"), false);
  assert.equal(JSON.stringify(stored).includes("回合密信"), false);
  assert.equal("terminalProjection" in stored.sceneRuntime, false);
  assert.equal("terminalProjection" in stored.programSession, false);
  assert.deepEqual(
    projectorCalls.map(call => call.gameId),
    [GAME_ID, GAME_ID, GAME_ID],
  );
});

test("scene Runtime fails closed to unavailable terminal data without breaking committed turns", async () => {
  const frozenOpening = sampleFrozenOpening();
  const repository = createRepository(frozenOpening);
  let fail = false;
  const runtime = createRuntime({
    repository,
    terminalProjector: async () => {
      if (fail) throw new Error("adapter readback unavailable");
      return {
        schemaVersion: 1,
        contacts: [],
        messages: [],
      };
    },
  });
  await runtime.initialize({ gameId: GAME_ID, frozenOpening });
  fail = true;
  const read = await runtime.read({ gameId: GAME_ID });
  assert.equal(read.available, true);
  assert.equal(read.session.terminalProjection, null);
  assert.equal(read.session.terminalProjectionStatus, "unavailable");
  const advanced = await runtime.advance({
    gameId: GAME_ID,
    expectedRevision: 1,
    action: "继续观察",
  });
  assert.equal(advanced.available, true);
  assert.equal(advanced.session.revision, 2);
  assert.equal(advanced.session.turns.length, 1);
  assert.equal(advanced.session.terminalProjection, null);
  assert.equal(advanced.session.terminalProjectionStatus, "unavailable");
  assert.equal(
    repository.sidecar(GAME_ID).sceneRuntime.turns[0].action,
    "继续观察",
  );
});
