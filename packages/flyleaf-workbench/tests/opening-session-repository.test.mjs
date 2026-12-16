import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import {
  createEmptyOpeningSessionEnvelope,
  createOpeningSessionRepository,
  DEFAULT_OPENING_DATA_MAX_BYTES,
} from "../src/storage/opening-session-repository.mjs";
import {
  buildStartingPackageDraftRecord,
} from "../src/services/starting-package-draft.mjs";

const PRODUCT_OWNER = "flyleaf-workbench";
const GAME_MODE_OWNER = "@tavern/game-mode";

function clone(value) {
  return value === null ? null : structuredClone(value);
}

function createFakeTavern(gameIds = ["game-001"]) {
  const files = new Map();
  const saveCalls = new Map();
  const failBeforeWriteOnce = new Set();
  const failAfterWriteOnce = new Set();
  const failReadOnce = new Set();
  const failReadAfterWriteOnce = new Set();
  const initialMode = {
    revision: 3,
    cursor: 0,
    frames: [{ id: "frame-1", state: { lifecycle: "opening_pending" }, events: [] }],
  };

  for (const gameId of gameIds) {
    files.set(gameId, {
      version: 1,
      owners: {
        [PRODUCT_OWNER]: { turns: [], game: null },
        [GAME_MODE_OWNER]: { turns: [], game: clone(initialMode) },
      },
    });
  }

  const tavern = {
    async readGameData({ gameId }) {
      assert.strictEqual(this, tavern, "DSH API methods must be called through the ctx.tavern object");
      if (failReadOnce.has(gameId)) {
        failReadOnce.delete(gameId);
        throw Object.assign(new Error("FAKE_READ_FAILED"), { code: "FAKE_READ_FAILED" });
      }
      const file = files.get(gameId);
      if (!file) return null;
      return clone(file.owners[PRODUCT_OWNER]?.game ?? null);
    },

    async saveGameData({ gameId, data }) {
      assert.strictEqual(this, tavern, "DSH API methods must be called through the ctx.tavern object");
      saveCalls.set(gameId, (saveCalls.get(gameId) ?? 0) + 1);
      const file = files.get(gameId);
      if (!file) throw Object.assign(new Error("FAKE_GAME_NOT_FOUND"), { code: "FAKE_GAME_NOT_FOUND" });
      if (failBeforeWriteOnce.has(gameId)) {
        failBeforeWriteOnce.delete(gameId);
        throw Object.assign(new Error("FAKE_SAVE_FAILED_BEFORE_COMMIT"), { code: "FAKE_SAVE_FAILED" });
      }

      file.owners[PRODUCT_OWNER].game = clone(data);
      if (failAfterWriteOnce.has(gameId)) {
        failAfterWriteOnce.delete(gameId);
        if (failReadAfterWriteOnce.has(gameId)) {
          failReadAfterWriteOnce.delete(gameId);
          failReadOnce.add(gameId);
        }
        throw Object.assign(new Error("FAKE_RESPONSE_LOST_AFTER_COMMIT"), { code: "FAKE_RESPONSE_LOST" });
      }
    },
  };

  return {
    tavern,
    files,
    saveCalls,
    failBeforeWriteOnce,
    failAfterWriteOnce,
    failReadOnce,
    failReadAfterWriteOnce,
  };
}

function sampleSession(gameId = "game-001", sessionId = "os-001") {
  return {
    schemaVersion: 2,
    openingSessionId: sessionId,
    status: "editing",
    target: { cardId: "card-001", cardRevision: "r1" },
    eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
    profileRef: null,
    draftRef: null,
    resolvedRef: null,
    initializationAttempt: null,
    runtimeLink: { gameId },
    createdAt: 100,
    updatedAt: 100,
  };
}

function sampleDraft(sessionId = "os-001", draftId = "draft-001") {
  return {
    draftId,
    openingSessionId: sessionId,
    revision: 0,
    profileRef: { id: "life-simulation", version: "1.0.0" },
    enabledModules: [],
    modules: {},
    entities: {},
    initialConditions: {},
    sources: [],
    customData: { note: "first" },
    uiState: {},
    updatedAt: 100,
  };
}

function sampleSnapshot(draftId = "draft-001", draftRevision = 1) {
  return {
    resolvedSnapshotId: "roc-001",
    resolvedRevision: 0,
    sourceDraft: { draftId, draftRevision },
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "a".repeat(64),
    status: "frozen",
    confirmedAt: 200,
  };
}

function sampleSceneDraft(revision = 1) {
  const digest = "sha256:" + "a".repeat(64);
  return {
    schemaVersion: 1,
    draftId: "scene-draft:test",
    revision,
    mode: "scene",
    cardId: "card-001",
    cardRevision: 2,
    analysisId: "analysis:test",
    sourceDigest: digest,
    sourceRefs: [{
      sourceId: "source:a",
      kind: "card",
      name: "当前卡世界书",
      entryCount: 3,
    }],
    entryRefs: [{
      sourceId: "source:a",
      entryId: "entry:a",
      digest,
      title: "地点·旅店",
    }],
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
        present: ["店主"],
      },
      relationships: [{
        person: "店主",
        relation: "初次见面",
      }],
    },
    origins: {
      "protagonist.displayName": "player",
      "protagonist.identity": "player",
      "scene.location": "worldbook",
      "scene.time": "player",
      "scene.situation": "player",
      "cast.present": "worldbook",
      relationships: "player",
    },
    savedAt: 100,
  };
}

function sampleStartingPackageAnalysis(cardId = "card-001", cardRevision = 2) {
  return {
    analysisId: "analysis:test",
    card: {
      cardId,
      revision: cardRevision,
    },
    sourceScope: {
      selectedSources: [{
        sourceId: "source:a",
        kind: "card",
        name: "当前卡世界书",
        entryCount: 3,
      }],
      selectedEntries: [{
        sourceId: "source:a",
        entryId: "entry:a",
        digest: "sha256:" + "a".repeat(64),
        title: "地点·旅店",
      }],
    },
    slotCandidates: [],
  };
}

function sampleStartingPackageDraft({
  gameId = "game-001",
  existing = null,
  analysis = sampleStartingPackageAnalysis(),
  target = null,
  modules = [],
  savedAt = 100,
} = {}) {
  return buildStartingPackageDraftRecord({
    gameId,
    analysis,
    existing,
    mode: target === null ? "scene" : "sandbox",
    target,
    core: {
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
        present: ["店主"],
      },
      relationships: [{
        person: "店主",
        relation: "初次见面",
      }],
    },
    modules,
    savedAt,
  });
}

function sampleStartingPackageTarget(cardId = "card-001", cardRevision = 2) {
  return {
    cardId,
    cardRevision,
    engineFamily: "tavern:program-card",
    engineVersion: "1.0.0",
    gameMode: "program-card",
    variableSchemaId: "program-card.linwei",
    variableSchemaVersion: "1.0.0",
    adapterId: "dshcard-linwei",
    adapterVersion: "1.0.0",
    capabilityDigest: "sha256:" + "a".repeat(64),
  };
}

function sampleAiCandidateSet(revision = 1) {
  return {
    schemaVersion: 1,
    revision,
    candidateSetId: "ai-candidates:test",
    requestId: "ai-request:test",
    inputDigest: "sha256:" + "1".repeat(64),
    promptVersion: "opening-ai-residual-v3",
    analysisId: "analysis:test",
    cardId: "card-001",
    cardRevision: 2,
    sceneDraftRevision: 1,
    extractionDigest: "sha256:" + "2".repeat(64),
    generatedAt: 100,
    updatedAt: 100,
    candidates: [],
  };
}

function sampleHandoffReceipt(handoffRevision = 1, snapshotDigest = "sha256:" + "7".repeat(64)) {
  return {
    schemaVersion: 1,
    receiptId: "opening-handoff:" + String(handoffRevision).repeat(16),
    gameId: "game-001",
    handoffRevision,
    status: "consumed",
    frozenOpeningId: "frozen-opening:test",
    frozenRevision: 1,
    snapshotDigest,
    analysisId: "analysis:test",
    card: {
      cardId: "card-001",
      revision: 2,
    },
    adapter: {
      adapterId: "fake-engine",
      version: "1.0.0",
    },
    engine: {
      providerKey: "fake.provider",
      gameMode: "fake-mode",
      version: "1.2.0",
    },
    appliedSlotIds: [
      "protagonist.displayName",
      "scene.location",
      "scene.situation",
    ],
    unsupportedFields: [],
    readback: {
      snapshotDigest,
      stateDigest: "sha256:" + "8".repeat(64),
    },
    createdAt: 200,
  };
}

function openingDigest(content) {
  return "sha256:" + createHash("sha256").update(content, "utf8").digest("hex");
}

function sampleOpeningDraft(revision = 1, overrides = {}) {
  const content = "清晨，你把旅店的门推开，海风灌了进来。";
  return {
    schemaVersion: 1,
    draftId: "opening-draft:test",
    revision,
    cardId: "card-001",
    cardRevision: 2,
    analysisId: "analysis:test",
    sourceDigest: "sha256:" + "a".repeat(64),
    sceneDraftRef: {
      draftId: "scene-draft:test",
      revision: 1,
    },
    mode: "card",
    sourceOpeningId: "opening:test",
    sourceOpeningLabel: "卡内主开场",
    sourceOpeningDigest: openingDigest(content),
    content,
    contentDigest: openingDigest(content),
    savedAt: 300,
    ...overrides,
  };
}

async function createSession(repository, gameId = "game-001", sessionId = "os-001") {
  return repository.transact({
    gameId,
    expectedRepositoryRevision: 0,
    expectedOpeningSessionId: null,
    change(record) {
      record.openingSession = sampleSession(gameId, sessionId);
    },
  });
}

async function createDraft(repository, { gameId = "game-001", expectedRepositoryRevision = 1, sessionId = "os-001" } = {}) {
  return repository.transact({
    gameId,
    expectedRepositoryRevision,
    expectedOpeningSessionId: sessionId,
    draftWrite: { expectedRevision: null },
    change(record) {
      record.draft = sampleDraft(sessionId);
    },
  });
}

async function createResolvedSnapshot(repository, { gameId = "game-001", expectedRepositoryRevision = 2, sessionId = "os-001" } = {}) {
  return repository.transact({
    gameId,
    expectedRepositoryRevision,
    expectedOpeningSessionId: sessionId,
    resolvedWrite: { mode: "freeze", expectedRevision: 0 },
    change(record) {
      record.resolvedSnapshot = sampleSnapshot();
    },
  });
}

function assertErrorCode(code) {
  return error => error && error.code === code;
}

test("Repository reads fail closed when a frozen Snapshot points to a stale Draft", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  await createResolvedSnapshot(repository);

  // Simulate a persisted record where both Snapshot metadata and its Session
  // reference agree with each other, but no longer identify the current Draft.
  const stored = host.files.get("game-001").owners[PRODUCT_OWNER].game;
  const staleSourceDraft = { draftId: "draft-001", draftRevision: 2 };
  stored.resolvedSnapshot.sourceDraft = clone(staleSourceDraft);
  stored.openingSession.resolvedRef.sourceDraft = clone(staleSourceDraft);

  await assert.rejects(
    repository.read({ gameId: "game-001" }),
    assertErrorCode("RESOLVED_SOURCE_DRAFT_MISMATCH"),
  );
  assert.equal(host.saveCalls.get("game-001"), 3);
});

test("missing Game Data reads as an empty envelope without writing defaults", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const value = await repository.read({ gameId: "game-001" });

  assert.deepEqual(value, createEmptyOpeningSessionEnvelope());
  assert.equal(host.saveCalls.get("game-001") ?? 0, 0);
});

test("Program Runtime sidecar coexists with opening data without rewriting it", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const decision = {
    schemaVersion: 1,
    mode: "scene",
    status: "draft",
    cardId: "card-001",
    cardRevision: 1,
  };
  await repository.setOpeningDecision({ gameId: "game-001", decision });

  const sidecar = {
    schemaVersion: 1,
    revision: 1,
    programSession: {
      sessionId: "scene-session:1",
      sessionRevision: 1,
    },
    sceneRuntime: {
      revision: 1,
      status: "active",
    },
  };
  assert.deepEqual(
    await repository.saveProgramRuntime({
      gameId: "game-001",
      expectedRevision: 0,
      envelope: sidecar,
    }),
    sidecar,
  );

  const beforeOpeningWrite = await repository.read({ gameId: "game-001" });
  assert.deepEqual(beforeOpeningWrite.openingDecision, decision);
  assert.deepEqual(beforeOpeningWrite.programRuntime, sidecar);
  const openingRevision = beforeOpeningWrite.repositoryRevision;

  const updatedDecision = { ...decision, cardRevision: 2 };
  await repository.setOpeningDecision({
    gameId: "game-001",
    decision: updatedDecision,
  });
  const afterOpeningWrite = await repository.read({ gameId: "game-001" });
  assert.deepEqual(afterOpeningWrite.openingDecision, updatedDecision);
  assert.deepEqual(afterOpeningWrite.programRuntime, sidecar);
  assert.equal(afterOpeningWrite.repositoryRevision, openingRevision + 1);

  const nextSidecar = {
    ...sidecar,
    revision: 2,
    sceneRuntime: { revision: 2, status: "active" },
  };
  await repository.saveProgramRuntime({
    gameId: "game-001",
    expectedRevision: 1,
    envelope: nextSidecar,
  });
  const afterRuntimeWrite = await repository.read({ gameId: "game-001" });
  assert.deepEqual(afterRuntimeWrite.openingDecision, updatedDecision);
  assert.deepEqual(afterRuntimeWrite.programRuntime, nextSidecar);
  assert.equal(afterRuntimeWrite.repositoryRevision, openingRevision + 1);
  await assert.rejects(
    repository.saveProgramRuntime({
      gameId: "game-001",
      expectedRevision: 1,
      envelope: { ...nextSidecar, revision: 3 },
    }),
    error => error?.code === "PROGRAM_RUNTIME_REVISION_CONFLICT",
  );
  await assert.rejects(
    repository.saveProgramRuntime({
      gameId: "game-001",
      expectedRevision: 2,
      envelope: { ...nextSidecar, revision: 4 },
    }),
    error => error?.code === "INVALID_PROGRAM_RUNTIME_SIDECAR",
  );
});

test("opening decision persists per game with repository revision protection", async () => {
  const host = createFakeTavern(["game-001", "game-002"]);
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const decision = {
    schemaVersion: 1,
    mode: "scene",
    status: "draft",
    cardId: "card-001",
    cardRevision: 4,
  };

  assert.deepEqual(
    await repository.setOpeningDecision({ gameId: "game-001", decision }),
    decision,
  );
  assert.deepEqual(
    await repository.readOpeningDecision({ gameId: "game-001" }),
    decision,
  );
  assert.equal(
    (await repository.read({ gameId: "game-001" })).repositoryRevision,
    1,
  );
  assert.equal(await repository.readOpeningDecision({ gameId: "game-002" }), null);

  await assert.rejects(
    repository.setOpeningDecision({
      gameId: "game-001",
      decision: { ...decision, cardId: "card-other" },
    }),
    assertErrorCode("OPENING_DECISION_CARD_CONFLICT"),
  );
});

test("unlink reminders persist, dismiss, clear, and remain bound to one game", async () => {
  const host = createFakeTavern(["game-001", "game-002"]);
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const reminder = {
    schemaVersion: 1,
    cardId: "card-001",
    cardName: "Program Card",
    phase: "draft",
    createdAt: 100,
    dismissedAt: null,
  };

  assert.deepEqual(await repository.saveUnlinkReminder({
    gameId: "game-001",
    reminder,
  }), reminder);
  assert.deepEqual(await repository.readUnlinkReminder({
    gameId: "game-001",
  }), reminder);
  assert.equal(await repository.readUnlinkReminder({
    gameId: "game-002",
  }), null);

  assert.deepEqual(await repository.dismissUnlinkReminder({
    gameId: "game-001",
    dismissedAt: 120,
  }), { ...reminder, dismissedAt: 120 });
  assert.equal(await repository.clearUnlinkReminder({
    gameId: "game-001",
  }), null);
});

test("a removed game is tombstoned so late reads and writes cannot recreate data", async () => {
  const host = createFakeTavern(["game-001", "game-002"]);
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await repository.setOpeningDecision({
    gameId: "game-001",
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "card-001",
      cardRevision: 1,
    },
  });
  const saveCallsBeforeRemoval = host.saveCalls.get("game-001");

  assert.deepEqual(await repository.discardGame({
    gameId: "game-001",
  }), {
    gameId: "game-001",
    discarded: true,
  });
  assert.deepEqual(await repository.discardGame({
    gameId: "game-001",
  }), {
    gameId: "game-001",
    discarded: true,
  });
  assert.equal(host.saveCalls.get("game-001"), saveCallsBeforeRemoval);
  await assert.rejects(
    repository.read({ gameId: "game-001" }),
    assertErrorCode("GAME_REMOVED"),
  );
  await assert.rejects(
    repository.setOpeningDecision({
      gameId: "game-001",
      decision: {
        schemaVersion: 1,
        mode: "native",
        status: "native-opt-out",
        cardId: "card-001",
        cardRevision: 1,
      },
    }),
    assertErrorCode("GAME_REMOVED"),
  );
  assert.deepEqual(await repository.read({ gameId: "game-002" }), (
    createEmptyOpeningSessionEnvelope()
  ));
});

test("legacy envelopes without an opening decision migrate without losing data", async () => {
  const host = createFakeTavern();
  const legacy = {
    storageSchemaVersion: 1,
    repositoryRevision: 0,
    resolvedRevisionCounter: 0,
    openingSession: null,
    draft: null,
    resolvedSnapshot: null,
  };
  host.files.get("game-001").owners[PRODUCT_OWNER].game = clone(legacy);
  const repository = createOpeningSessionRepository({ tavern: host.tavern });

  const value = await repository.read({ gameId: "game-001" });
  assert.deepEqual(value, createEmptyOpeningSessionEnvelope());
  await repository.setOpeningDecision({
    gameId: "game-001",
    decision: {
      schemaVersion: 1,
      mode: "native",
      status: "native-opt-out",
      cardId: "card-001",
      cardRevision: "r1",
    },
  });
  const stored = await repository.read({ gameId: "game-001" });
  assert.equal(stored.openingDecision.status, "native-opt-out");
  assert.equal(stored.repositoryRevision, 1);
});

test("native opt-out is rejected after an Opening Session already exists", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);

  await assert.rejects(
    repository.setOpeningDecision({
      gameId: "game-001",
      decision: {
        schemaVersion: 1,
        mode: "native",
        status: "native-opt-out",
        cardId: "card-001",
        cardRevision: 1,
      },
    }),
    assertErrorCode("OPENING_DECISION_NATIVE_CONFLICT"),
  );
});

test("first Session creation requires an empty record and starts Repository revision at one", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const value = await createSession(repository);

  assert.equal(value.repositoryRevision, 1);
  assert.equal(value.openingSession.openingSessionId, "os-001");
  assert.equal(value.draft, null);
  assert.equal(host.saveCalls.get("game-001"), 1);
});

test("Draft creation starts at revision one and synchronizes the Session reference", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  const value = await createDraft(repository);

  assert.equal(value.repositoryRevision, 2);
  assert.equal(value.draft.revision, 1);
  assert.deepEqual(value.openingSession.draftRef, { draftId: "draft-001", revision: 1 });
});

test("Draft edits increment Draft and Repository revisions independently", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  const value = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 2,
    expectedOpeningSessionId: "os-001",
    draftWrite: { expectedRevision: 1 },
    change(record) {
      record.draft.customData.note = "updated";
    },
  });

  assert.equal(value.repositoryRevision, 3);
  assert.equal(value.draft.revision, 2);
  assert.deepEqual(value.openingSession.draftRef, { draftId: "draft-001", revision: 2 });
});

test("Session-only writes leave Draft revision and content unchanged", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  const before = await repository.read({ gameId: "game-001" });
  const value = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 2,
    expectedOpeningSessionId: "os-001",
    change(record) {
      record.openingSession.status = "paused";
    },
  });

  assert.equal(value.repositoryRevision, 3);
  assert.equal(value.draft.revision, 1);
  assert.deepEqual(value.draft, before.draft);
});

test("Resolved Snapshot has its own revision and Session reference", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  const value = await createResolvedSnapshot(repository);

  assert.equal(value.repositoryRevision, 3);
  assert.equal(value.draft.revision, 1);
  assert.equal(value.resolvedSnapshot.resolvedRevision, 1);
  assert.equal(value.resolvedRevisionCounter, 1);
  assert.deepEqual(value.openingSession.resolvedRef, {
    resolvedSnapshotId: "roc-001",
    resolvedRevision: 1,
    sourceDraft: { draftId: "draft-001", draftRevision: 1 },
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "a".repeat(64),
    status: "frozen",
    confirmedAt: 200,
  });
});

test("Session-only writes leave the Resolved Snapshot revision unchanged", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  await createResolvedSnapshot(repository);
  const before = await repository.read({ gameId: "game-001" });
  const value = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 3,
    expectedOpeningSessionId: "os-001",
    change(record) {
      record.openingSession.status = "ready";
    },
  });

  assert.equal(value.repositoryRevision, 4);
  assert.equal(value.resolvedSnapshot.resolvedRevision, 1);
  assert.deepEqual(value.resolvedSnapshot, before.resolvedSnapshot);
});

test("stale Repository revision is rejected before calling saveGameData", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  const beforeCalls = host.saveCalls.get("game-001");

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 0,
      expectedOpeningSessionId: "os-001",
      change(record) {
        record.openingSession.status = "paused";
      },
    }),
    assertErrorCode("REPOSITORY_REVISION_CONFLICT"),
  );
  assert.equal(host.saveCalls.get("game-001"), beforeCalls);
});

test("stale Opening Session ID is rejected", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 1,
      expectedOpeningSessionId: "os-stale",
      change(record) {
        record.openingSession.status = "paused";
      },
    }),
    assertErrorCode("OPENING_SESSION_CONFLICT"),
  );
});

test("stale Draft revision is rejected before persistence", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  const beforeCalls = host.saveCalls.get("game-001");

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 2,
      expectedOpeningSessionId: "os-001",
      draftWrite: { expectedRevision: 0 },
      change(record) {
        record.draft.customData.note = "must not save";
      },
    }),
    assertErrorCode("DRAFT_REVISION_CONFLICT"),
  );
  assert.equal(host.saveCalls.get("game-001"), beforeCalls);
});

test("stale Resolved Snapshot revision is rejected before persistence", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  await createResolvedSnapshot(repository);
  const beforeCalls = host.saveCalls.get("game-001");

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 3,
      expectedOpeningSessionId: "os-001",
      resolvedWrite: { mode: "freeze", expectedRevision: 0 },
      change(record) {
        record.resolvedSnapshot.resolvedDigest = "sha256:" + "b".repeat(64);
      },
    }),
    assertErrorCode("RESOLVED_REVISION_CONFLICT"),
  );
  assert.equal(host.saveCalls.get("game-001"), beforeCalls);
});

test("Draft content cannot change without a Draft revision check", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 2,
      expectedOpeningSessionId: "os-001",
      change(record) {
        record.draft.customData.note = "bypass";
      },
    }),
    assertErrorCode("DRAFT_WRITE_SCOPE_REQUIRED"),
  );
});

test("Resolved Snapshot content cannot change without a Resolved revision check", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  await createResolvedSnapshot(repository);

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 3,
      expectedOpeningSessionId: "os-001",
      change(record) {
        record.resolvedSnapshot.resolvedDigest = "sha256:" + "b".repeat(64);
      },
    }),
    assertErrorCode("RESOLVED_WRITE_SCOPE_REQUIRED"),
  );
});

test("unfreezing clears the current reference but preserves the Resolved revision counter", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  await createResolvedSnapshot(repository);

  const value = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 3,
    expectedOpeningSessionId: "os-001",
    resolvedWrite: { mode: "unfreeze", expectedRevision: 1 },
    change(record) {
      record.openingSession.status = "editing";
    },
  });

  assert.equal(value.repositoryRevision, 4);
  assert.equal(value.resolvedRevisionCounter, 1);
  assert.equal(value.resolvedSnapshot, null);
  assert.equal(value.openingSession.resolvedRef, null);
  assert.equal(value.draft.revision, 1);
});

test("Draft can be edited only in the same transaction that explicitly unfreezes its Snapshot", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  await createResolvedSnapshot(repository);

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 3,
      expectedOpeningSessionId: "os-001",
      draftWrite: { expectedRevision: 1 },
      change(record) {
        record.draft.customData.note = "blocked while frozen";
      },
    }),
    assertErrorCode("DRAFT_FROZEN"),
  );

  const value = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 3,
    expectedOpeningSessionId: "os-001",
    draftWrite: { expectedRevision: 1 },
    resolvedWrite: { mode: "unfreeze", expectedRevision: 1 },
    change(record) {
      record.draft.customData.note = "reopened";
      record.openingSession.status = "editing";
    },
  });
  assert.equal(value.draft.revision, 2);
  assert.equal(value.openingSession.draftRef.revision, 2);
  assert.equal(value.resolvedSnapshot, null);
  assert.equal(value.resolvedRevisionCounter, 1);
});

test("the next freeze after unfreezing receives the next Resolved revision", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  await createResolvedSnapshot(repository);
  const reopened = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 3,
    expectedOpeningSessionId: "os-001",
    draftWrite: { expectedRevision: 1 },
    resolvedWrite: { mode: "unfreeze", expectedRevision: 1 },
    change(record) {
      record.draft.customData.note = "reopened";
      record.openingSession.status = "editing";
    },
  });

  const frozen = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: reopened.repositoryRevision,
    expectedOpeningSessionId: "os-001",
    resolvedWrite: { mode: "freeze", expectedRevision: 1 },
    change(record) {
      record.resolvedSnapshot = sampleSnapshot("draft-001", 2);
    },
  });
  assert.equal(frozen.draft.revision, 2);
  assert.equal(frozen.repositoryRevision, 5);
  assert.equal(frozen.resolvedSnapshot.resolvedRevision, 2);
  assert.equal(frozen.resolvedRevisionCounter, 2);
  assert.equal(frozen.openingSession.resolvedRef.resolvedRevision, 2);
});

test("Resolved Snapshot cannot freeze against a stale Draft revision", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  await createDraft(repository);
  const beforeCalls = host.saveCalls.get("game-001");

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 2,
      expectedOpeningSessionId: "os-001",
      resolvedWrite: { mode: "freeze", expectedRevision: 0 },
      change(record) {
        record.resolvedSnapshot = sampleSnapshot("draft-001", 99);
      },
    }),
    assertErrorCode("RESOLVED_SOURCE_DRAFT_MISMATCH"),
  );
  assert.equal(host.saveCalls.get("game-001"), beforeCalls);
});

test("Session identity cannot be replaced by a transaction", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 1,
      expectedOpeningSessionId: "os-001",
      change(record) {
        record.openingSession.openingSessionId = "os-replaced";
      },
    }),
    assertErrorCode("OPENING_SESSION_ID_IMMUTABLE"),
  );
});

test("Product owner writes preserve the host GameMode owner in the shared per-game file", async () => {
  const host = createFakeTavern();
  const before = clone(host.files.get("game-001").owners[GAME_MODE_OWNER].game);
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);

  assert.deepEqual(host.files.get("game-001").owners[GAME_MODE_OWNER].game, before);
});

test("multibyte text is measured as UTF-8 bytes, not JavaScript character count", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  const value = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 1,
    expectedOpeningSessionId: "os-001",
    change(record) {
      record.openingSession.note = "汉😀";
    },
  });

  const measured = Buffer.byteLength(JSON.stringify(value), "utf8");
  assert.ok(measured > JSON.stringify(value).length);
});

test("exact configured byte limit is accepted", async () => {
  const host = createFakeTavern();
  const baseRepository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(baseRepository);
  await createDraft(baseRepository);

  const candidate = await baseRepository.read({ gameId: "game-001" });
  candidate.draft.customData.padding = "";
  candidate.draft.revision = 2;
  candidate.openingSession.draftRef.revision = 2;
  candidate.repositoryRevision = 3;
  const exactLimit = Buffer.byteLength(JSON.stringify(candidate), "utf8");
  const repository = createOpeningSessionRepository({ tavern: host.tavern, maxBytes: exactLimit });

  const value = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 2,
    expectedOpeningSessionId: "os-001",
    draftWrite: { expectedRevision: 1 },
    change(record) {
      record.draft.customData.padding = "";
    },
  });
  assert.equal(Buffer.byteLength(JSON.stringify(value), "utf8"), exactLimit);
});

test("one byte over configured limit is rejected before host save", async () => {
  const host = createFakeTavern();
  const baseRepository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(baseRepository);
  await createDraft(baseRepository);
  const candidate = await baseRepository.read({ gameId: "game-001" });
  candidate.draft.customData.padding = "";
  candidate.draft.revision = 2;
  candidate.openingSession.draftRef.revision = 2;
  candidate.repositoryRevision = 3;
  const limit = Buffer.byteLength(JSON.stringify(candidate), "utf8") - 1;
  const repository = createOpeningSessionRepository({ tavern: host.tavern, maxBytes: limit });
  const beforeCalls = host.saveCalls.get("game-001");
  const before = await baseRepository.read({ gameId: "game-001" });

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 2,
      expectedOpeningSessionId: "os-001",
      draftWrite: { expectedRevision: 1 },
      change(record) {
        record.draft.customData.padding = "";
      },
    }),
    assertErrorCode("GAME_DATA_TOO_LARGE"),
  );
  assert.equal(host.saveCalls.get("game-001"), beforeCalls);
  assert.deepEqual(await baseRepository.read({ gameId: "game-001" }), before);
});

test("non-JSON values are rejected before host persistence", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  const beforeCalls = host.saveCalls.get("game-001");

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 1,
      expectedOpeningSessionId: "os-001",
      change(record) {
        record.openingSession.debug = undefined;
      },
    }),
    assertErrorCode("INVALID_JSON_DATA"),
  );
  assert.equal(host.saveCalls.get("game-001"), beforeCalls);
});

test("write failure before commit preserves the last valid record", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  const before = await repository.read({ gameId: "game-001" });
  host.failBeforeWriteOnce.add("game-001");

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 1,
      expectedOpeningSessionId: "os-001",
      change(record) {
        record.openingSession.status = "paused";
      },
    }),
    error => error.code === "FAKE_SAVE_FAILED",
  );
  assert.deepEqual(await repository.read({ gameId: "game-001" }), before);
});

test("response lost after durable commit is resolved by readback", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  host.failAfterWriteOnce.add("game-001");

  const value = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 1,
    expectedOpeningSessionId: "os-001",
    change(record) {
      record.openingSession.status = "paused";
    },
  });
  assert.equal(value.repositoryRevision, 2);
  assert.equal(value.openingSession.status, "paused");
  assert.deepEqual(await repository.read({ gameId: "game-001" }), value);
});

test("post-commit readback outage returns WRITE_OUTCOME_UNKNOWN and does not replay", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);
  host.failAfterWriteOnce.add("game-001");
  host.failReadAfterWriteOnce.add("game-001");

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 1,
      expectedOpeningSessionId: "os-001",
      change(record) {
        record.openingSession.status = "paused";
      },
    }),
    assertErrorCode("WRITE_OUTCOME_UNKNOWN"),
  );
  assert.equal(host.saveCalls.get("game-001"), 2);
  assert.equal((await repository.read({ gameId: "game-001" })).repositoryRevision, 2);
});

test("same Repository revision concurrent writers permit only one commit", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);

  const outcomes = await Promise.allSettled([
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 1,
      expectedOpeningSessionId: "os-001",
      change(record) {
        record.openingSession.status = "writer-a";
      },
    }),
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 1,
      expectedOpeningSessionId: "os-001",
      change(record) {
        record.openingSession.status = "writer-b";
      },
    }),
  ]);

  assert.equal(outcomes.filter(item => item.status === "fulfilled").length, 1);
  assert.equal(outcomes.filter(item => item.status === "rejected" && item.reason.code === "REPOSITORY_REVISION_CONFLICT").length, 1);
  assert.equal((await repository.read({ gameId: "game-001" })).repositoryRevision, 2);
  assert.equal(host.saveCalls.get("game-001"), 2);
});

test("a rejected mutation does not poison the per-game queue", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository);

  await assert.rejects(
    repository.transact({
      gameId: "game-001",
      expectedRepositoryRevision: 0,
      expectedOpeningSessionId: "os-001",
      change(record) {
        record.openingSession.status = "stale";
      },
    }),
    assertErrorCode("REPOSITORY_REVISION_CONFLICT"),
  );
  const value = await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 1,
    expectedOpeningSessionId: "os-001",
    change(record) {
      record.openingSession.status = "active";
    },
  });
  assert.equal(value.repositoryRevision, 2);
  assert.equal(value.openingSession.status, "active");
});

test("Repository reads and writes remain isolated by gameId", async () => {
  const host = createFakeTavern(["game-001", "game-002"]);
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await createSession(repository, "game-001", "os-001");
  await createSession(repository, "game-002", "os-002");

  await repository.transact({
    gameId: "game-001",
    expectedRepositoryRevision: 1,
    expectedOpeningSessionId: "os-001",
    change(record) {
      record.openingSession.status = "paused";
    },
  });

  assert.equal((await repository.read({ gameId: "game-001" })).openingSession.status, "paused");
  assert.equal((await repository.read({ gameId: "game-002" })).openingSession.status, "editing");
});

test("constructor rejects an incomplete host API object", () => {
  assert.throws(() => createOpeningSessionRepository({ tavern: {} }), /readGameData\/saveGameData/);
});

test("constructor enforces a positive safe byte budget", () => {
  const host = createFakeTavern();
  assert.throws(
    () => createOpeningSessionRepository({ tavern: host.tavern, maxBytes: 0 }),
    /maxBytes/,
  );
});

test("scene drafts persist independently with revision protection", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });

  assert.equal(await repository.readSceneDraft({ gameId: "game-001" }), null);
  const first = sampleSceneDraft(1);
  assert.deepEqual(
    await repository.saveSceneDraft({
      gameId: "game-001",
      draft: first,
      expectedRevision: null,
    }),
    first,
  );
  assert.deepEqual(
    await repository.readSceneDraft({ gameId: "game-001" }),
    first,
  );

  const second = sampleSceneDraft(2);
  second.values.scene.situation = "玩家已经走进旅店。";
  assert.deepEqual(
    await repository.saveSceneDraft({
      gameId: "game-001",
      draft: second,
      expectedRevision: 1,
    }),
    second,
  );
  assert.equal(
    (await repository.read({ gameId: "game-001" })).repositoryRevision,
    2,
  );

  await assert.rejects(
    repository.saveSceneDraft({
      gameId: "game-001",
      draft: sampleSceneDraft(3),
      expectedRevision: 1,
    }),
    assertErrorCode("SCENE_DRAFT_REVISION_CONFLICT"),
  );
});

test("scene drafts reject an invalid value origin and card switch", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await repository.saveSceneDraft({
    gameId: "game-001",
    draft: sampleSceneDraft(1),
    expectedRevision: null,
  });

  const invalidOrigin = sampleSceneDraft(2);
  invalidOrigin.origins["scene.location"] = "model-guess";
  await assert.rejects(
    repository.saveSceneDraft({
      gameId: "game-001",
      draft: invalidOrigin,
      expectedRevision: 1,
    }),
    assertErrorCode("INVALID_SCENE_DRAFT_ORIGINS"),
  );

  const otherCard = sampleSceneDraft(2);
  otherCard.cardId = "card-other";
  await assert.rejects(
    repository.saveSceneDraft({
      gameId: "game-001",
      draft: otherCard,
      expectedRevision: 1,
    }),
    assertErrorCode("SCENE_DRAFT_CARD_CONFLICT"),
  );
});

test("opening drafts persist after a scene draft with revision protection", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });

  await assert.rejects(
    repository.saveOpeningDraft({
      gameId: "game-001",
      draft: sampleOpeningDraft(1),
      expectedRevision: null,
    }),
    assertErrorCode("OPENING_DRAFT_SCENE_REQUIRED"),
  );

  await repository.saveSceneDraft({
    gameId: "game-001",
    draft: sampleSceneDraft(1),
    expectedRevision: null,
  });
  assert.equal(await repository.readOpeningDraft({ gameId: "game-001" }), null);
  const first = sampleOpeningDraft(1);
  assert.deepEqual(
    await repository.saveOpeningDraft({
      gameId: "game-001",
      draft: first,
      expectedRevision: null,
    }),
    first,
  );
  assert.deepEqual(
    await repository.readOpeningDraft({ gameId: "game-001" }),
    first,
  );

  const second = sampleOpeningDraft(2, {
    mode: "rewrite",
    content: "清晨，你推开门，旧友已经站在门外。",
    contentDigest: openingDigest("清晨，你推开门，旧友已经站在门外。"),
  });
  assert.deepEqual(
    await repository.saveOpeningDraft({
      gameId: "game-001",
      draft: second,
      expectedRevision: 1,
    }),
    second,
  );

  await assert.rejects(
    repository.saveOpeningDraft({
      gameId: "game-001",
      draft: sampleOpeningDraft(3),
      expectedRevision: 1,
    }),
    assertErrorCode("OPENING_DRAFT_REVISION_CONFLICT"),
  );
});

test("opening drafts reject stale scene references and forged content digests", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await repository.saveSceneDraft({
    gameId: "game-001",
    draft: sampleSceneDraft(1),
    expectedRevision: null,
  });

  const staleScene = sampleOpeningDraft(1, {
    sceneDraftRef: {
      draftId: "scene-draft:test",
      revision: 2,
    },
  });
  await assert.rejects(
    repository.saveOpeningDraft({
      gameId: "game-001",
      draft: staleScene,
      expectedRevision: null,
    }),
    assertErrorCode("OPENING_DRAFT_SCENE_REF_CONFLICT"),
  );

  const forgedDigest = sampleOpeningDraft(1, {
    contentDigest: "sha256:" + "b".repeat(64),
  });
  await assert.rejects(
    repository.saveOpeningDraft({
      gameId: "game-001",
      draft: forgedDigest,
      expectedRevision: null,
    }),
    assertErrorCode("INVALID_OPENING_DRAFT_CONTENT_DIGEST"),
  );
});

test("AI candidate sets persist with revision protection", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const first = sampleAiCandidateSet();
  assert.deepEqual(await repository.saveAiCandidateSet({
    gameId: "game-001",
    candidateSet: first,
    expectedRevision: null,
  }), first);
  assert.deepEqual(await repository.readAiCandidateSet({
    gameId: "game-001",
  }), first);

  const second = sampleAiCandidateSet(2);
  await assert.rejects(
    repository.saveAiCandidateSet({
      gameId: "game-001",
      candidateSet: sampleAiCandidateSet(1),
      expectedRevision: 1,
    }),
    assertErrorCode("AI_CANDIDATE_REVISION_INVALID"),
  );
  await assert.rejects(
    repository.saveAiCandidateSet({
      gameId: "game-001",
      candidateSet: second,
      expectedRevision: null,
    }),
    assertErrorCode("AI_CANDIDATE_REVISION_CONFLICT"),
  );
  assert.deepEqual(await repository.saveAiCandidateSet({
    gameId: "game-001",
    candidateSet: second,
    expectedRevision: 1,
  }), second);
});

test("opening handoff receipts are idempotent and advance only with a new snapshot", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const first = sampleHandoffReceipt();
  assert.deepEqual(await repository.saveOpeningHandoff({
    gameId: "game-001",
    receipt: first,
  }), first);
  const repositoryRevision = (
    await repository.read({ gameId: "game-001" })
  ).repositoryRevision;
  assert.deepEqual(await repository.saveOpeningHandoff({
    gameId: "game-001",
    receipt: first,
  }), first);
  assert.equal(
    (await repository.read({ gameId: "game-001" })).repositoryRevision,
    repositoryRevision,
  );

  const second = sampleHandoffReceipt(
    2,
    "sha256:" + "9".repeat(64),
  );
  assert.deepEqual(await repository.saveOpeningHandoff({
    gameId: "game-001",
    receipt: second,
  }), second);
  assert.deepEqual(await repository.readOpeningHandoff({
    gameId: "game-001",
  }), second);
});

test("legacy envelopes gain empty AI, frozen, and handoff fields on read", async () => {
  const host = createFakeTavern();
  host.files.get("game-001").owners[PRODUCT_OWNER].game = {
    storageSchemaVersion: 1,
    repositoryRevision: 0,
    resolvedRevisionCounter: 0,
    openingDecision: null,
    sceneDraft: null,
    openingDraft: null,
    openingSession: null,
    draft: null,
    resolvedSnapshot: null,
  };
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const record = await repository.read({ gameId: "game-001" });
  assert.equal(record.startingPackageDraft, null);
  assert.equal(record.aiCandidateSet, null);
  assert.equal(record.frozenOpening, null);
  assert.equal(record.openingHandoff, null);
  assert.equal(record.unlinkReminder, null);
});

test("starting package v2 drafts persist per game with revision and identity protection", async () => {
  const host = createFakeTavern(["game-001", "game-002"]);
  const repository = createOpeningSessionRepository({ tavern: host.tavern });

  const empty = await repository.readStartingPackageDraft({ gameId: "game-001" });
  assert.deepEqual(empty, { draft: null, source: "empty" });

  const first = sampleStartingPackageDraft();
  const savedFirst = await repository.saveStartingPackageDraft({
    gameId: "game-001",
    draft: first,
    expectedRevision: null,
  });
  assert.equal(savedFirst.unchanged, false);
  assert.equal(savedFirst.draft.revision, 1);
  assert.deepEqual(
    await repository.readStartingPackageDraft({ gameId: "game-001" }),
    { draft: first, source: "v2" },
  );
  assert.deepEqual(
    await repository.readStartingPackageDraft({ gameId: "game-002" }),
    { draft: null, source: "empty" },
  );

  const secondGame = sampleStartingPackageDraft({
    gameId: "game-002",
    savedAt: 200,
  });
  await repository.saveStartingPackageDraft({
    gameId: "game-002",
    draft: secondGame,
    expectedRevision: null,
  });
  const gameOne = await repository.readStartingPackageDraft({ gameId: "game-001" });
  const gameTwo = await repository.readStartingPackageDraft({ gameId: "game-002" });
  assert.notEqual(gameOne.draft.draftId, gameTwo.draft.draftId);
  assert.equal(gameOne.draft.core.protagonist.displayName, "林");
  assert.equal(gameTwo.draft.savedAt, 200);

  const unchanged = await repository.saveStartingPackageDraft({
    gameId: "game-001",
    draft: first,
    expectedRevision: 1,
  });
  assert.equal(unchanged.unchanged, true);
  await assert.rejects(
    repository.saveStartingPackageDraft({
      gameId: "game-001",
      draft: {
        ...sampleStartingPackageDraft({
          existing: first,
          savedAt: 300,
        }),
        draftId: "starting-package:other",
      },
      expectedRevision: 1,
    }),
    assertErrorCode("STARTING_PACKAGE_ID_CONFLICT"),
  );
  await assert.rejects(
    repository.saveStartingPackageDraft({
      gameId: "game-001",
      draft: sampleStartingPackageDraft({
        existing: first,
        savedAt: 300,
      }),
      expectedRevision: null,
    }),
    assertErrorCode("STARTING_PACKAGE_REVISION_CONFLICT"),
  );
});

test("v1 scene drafts are read through a non-destructive v2 mapping", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await repository.saveSceneDraft({
    gameId: "game-001",
    draft: sampleSceneDraft(1),
    expectedRevision: null,
  });

  const legacy = await repository.readStartingPackageDraft({ gameId: "game-001" });
  assert.equal(legacy.source, "sceneDraft-v1");
  assert.equal(legacy.draft.revision, 1);
  assert.equal(legacy.draft.core.scene.location, "海边旅店");
  assert.equal(legacy.draft.target, null);
  assert.deepEqual(legacy.draft.modules, []);
  assert.equal(
    legacy.draft.provenance.fields["core.scene.location"].suggestedBy,
    "worldbook",
  );
  assert.equal(
    (await repository.readSceneDraft({ gameId: "game-001" })).schemaVersion,
    1,
  );

  const saved = await repository.saveStartingPackageDraft({
    gameId: "game-001",
    draft: legacy.draft,
    expectedRevision: null,
  });
  assert.equal(saved.draft.revision, 1);
  assert.equal(
    (await repository.readStartingPackageDraft({ gameId: "game-001" })).source,
    "v2",
  );
});

test("starting package v2 persists target modules and rejects card switches", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const first = sampleStartingPackageDraft({
    target: sampleStartingPackageTarget(),
    modules: [{
      moduleId: "party",
      moduleVersion: "1.0.0",
      enabled: true,
      values: {
        members: ["店主"],
      },
    }],
  });
  await repository.saveStartingPackageDraft({
    gameId: "game-001",
    draft: first,
    expectedRevision: null,
  });
  const reopened = await repository.readStartingPackageDraft({ gameId: "game-001" });
  assert.equal(reopened.draft.mode, "sandbox");
  assert.equal(reopened.draft.target.gameMode, "program-card");
  assert.deepEqual(reopened.draft.modules[0].values.members, ["店主"]);

  const changedCardAnalysis = sampleStartingPackageAnalysis("card-002", 2);
  await assert.rejects(
    repository.saveStartingPackageDraft({
      gameId: "game-001",
      draft: sampleStartingPackageDraft({
        existing: first,
        analysis: changedCardAnalysis,
        target: sampleStartingPackageTarget("card-002", 2),
        savedAt: 200,
      }),
      expectedRevision: 1,
    }),
    assertErrorCode("STARTING_PACKAGE_CARD_CONFLICT"),
  );
});

test("an inherited Program Runtime sidecar can be cleared with an exact revision", async () => {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  await repository.saveProgramRuntime({
    gameId: "game-001",
    expectedRevision: 0,
    envelope: {
      revision: 1,
      programSession: { gameId: "game-source" },
      sceneRuntime: null,
    },
  });
  assert.equal(
    (await repository.readProgramRuntime({ gameId: "game-001" })).revision,
    1,
  );
  await assert.rejects(
    () => repository.clearProgramRuntime({
      gameId: "game-001",
      expectedRevision: 0,
    }),
    error => error.code === "PROGRAM_RUNTIME_REVISION_CONFLICT",
  );
  assert.equal(
    await repository.clearProgramRuntime({
      gameId: "game-001",
      expectedRevision: 1,
    }),
    null,
  );
  assert.equal(
    await repository.readProgramRuntime({ gameId: "game-001" }),
    null,
  );
});

test("forked game data from another gameId is reset without touching the source game", async () => {
  const host = createFakeTavern(["game-source", "game-fork"]);
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  host.files.get("game-fork").owners[PRODUCT_OWNER].game = {
    ...createEmptyOpeningSessionEnvelope(),
    openingSession: sampleSession("game-source", "os-source"),
    programRuntime: {
      revision: 2,
      programSession: { gameId: "game-source" },
      sceneRuntime: null,
    },
  };
  const sourceBefore = clone(host.files.get("game-source").owners[PRODUCT_OWNER].game);
  const result = await repository.resetForkedGame({
    gameId: "game-fork",
    fromGameId: "game-source",
  });
  assert.deepEqual(result, { reset: true, cleared: true });
  assert.equal(host.files.get("game-fork").owners[PRODUCT_OWNER].game, null);
  assert.deepEqual(
    host.files.get("game-source").owners[PRODUCT_OWNER].game,
    sourceBefore,
  );
  const reset = await repository.read({ gameId: "game-fork" });
  assert.equal(reset.openingSession, null);
  assert.equal(reset.programRuntime, undefined);
});
