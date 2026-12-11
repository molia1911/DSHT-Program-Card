import test from "node:test";
import assert from "node:assert/strict";

import {
  createEmptyOpeningSessionEnvelope,
  createOpeningSessionRepository,
  DEFAULT_OPENING_DATA_MAX_BYTES,
} from "../src/storage/opening-session-repository.mjs";

const PRODUCT_OWNER = "dsht-program-card-v3";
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
