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
      runtimeId: "dsht.scene-runtime",
      contractId: "dsht.scene-runtime.v1",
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
} = {}) {
  let currentRelease = clone(release);
  let currentArtifacts = clone(artifacts);
  let status = bindingStatus;
  const service = {
    async readStudio({ cardId } = {}) {
      assert.equal(cardId, currentRelease.cardRef.cardId);
      return {
        record: {
          binding: status === "active"
            ? {
                status: "active",
                bindingRevision: 1,
                releaseRef: {
                  releaseId: currentRelease.releaseId,
                  releaseDigest: currentRelease.releaseDigest,
                  releaseVersion: currentRelease.releaseVersion,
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
      assert.equal(releaseId, currentRelease.releaseId);
      return {
        release: clone(currentRelease),
        artifacts: clone(currentArtifacts),
      };
    },
  };
  return {
    service,
    setBindingStatus(value) {
      status = value;
    },
    setRelease(value) {
      currentRelease = clone(value);
    },
    setModel(value) {
      currentArtifacts[MODEL_KEY] = clone(value);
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
    setFrozenOpening(value) {
      frozen = clone(value);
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
} = {}) {
  return createSceneRuntimeService({
    studioService: studio.service,
    openingRepository: repository,
    narrate,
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
