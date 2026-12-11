import test from "node:test";
import assert from "node:assert/strict";

import { projectOpeningSessionClientState } from "../src/services/opening-session-client-projection.mjs";

function validState(overrides = {}) {
  const session = {
    openingSessionId: "os-001",
    status: "editing",
    eligibleProfiles: [
      { id: "life-simulation", version: "1.0.0", internalManifest: { secret: true } },
      { id: "story-mode", version: "2.0.0" },
    ],
    profileRef: { id: "life-simulation", version: "1.0.0" },
    draftRef: { draftId: "draft-001", revision: 3 },
    targetCard: { cardId: "cards/current", name: "Current Card", path: "/server/private/path" },
    targetCardRevision: 19,
    compatibilitySnapshot: { providerSecret: "private" },
    initializationAttempt: { initializationRequestId: "init-secret", status: "submitting" },
    runtimeLink: { gameId: "private-runtime-id", providerKey: "private:provider" },
    resolvedRef: { resolvedSnapshotId: "snapshot-secret", resolvedDigest: "private" },
    createdAt: 100,
    updatedAt: 200,
  };
  const draft = {
    draftId: "draft-001",
    openingSessionId: "os-001",
    revision: 3,
    profileRef: { id: "life-simulation", version: "1.0.0" },
    enabledModules: ["world-state"],
    modules: { "world-state": { note: "player content" } },
    entities: { instantiate: [] },
    sources: [],
    customData: { freeform: "player content" },
    uiState: { lastStep: "modules" },
    updatedAt: 190,
    secretInternalIndex: "should-not-leak",
  };
  return {
    repositoryRevision: 8,
    openingSession: { ...session, ...overrides.openingSession },
    draft: Object.hasOwn(overrides, "draft") ? overrides.draft : draft,
    resolvedSnapshot: { resolvedDigest: "secret" },
    internalOwnerData: { private: true },
  };
}

test("projects the Stage 1 Session and Draft allowlist required by the browser controller", () => {
  const projected = projectOpeningSessionClientState({
    operation: "read",
    gameId: "game-001",
    state: validState(),
  });
  assert.deepEqual(projected, {
    gameId: "game-001",
    repositoryRevision: 8,
    openingSession: {
      openingSessionId: "os-001",
      status: "editing",
      eligibleProfiles: [
        { id: "life-simulation", version: "1.0.0" },
        { id: "story-mode", version: "2.0.0" },
      ],
      profileRef: { id: "life-simulation", version: "1.0.0" },
      draftRef: { draftId: "draft-001", revision: 3 },
      targetCard: { cardId: "cards/current", name: "Current Card" },
      createdAt: 100,
      updatedAt: 200,
    },
    draft: {
      draftId: "draft-001",
      openingSessionId: "os-001",
      revision: 3,
      profileRef: { id: "life-simulation", version: "1.0.0" },
      enabledModules: ["world-state"],
      modules: { "world-state": { note: "player content" } },
      entities: { instantiate: [] },
      sources: [],
      customData: { freeform: "player content" },
      uiState: { lastStep: "modules" },
      updatedAt: 190,
    },
  });
});

test("omits internal Snapshot, Receipt attempt, Runtime Link, compatibility and envelope fields", () => {
  const projected = projectOpeningSessionClientState({
    operation: "read",
    gameId: "game-001",
    state: validState(),
  });
  const serialized = JSON.stringify(projected);
  for (const secret of [
    "resolvedSnapshot",
    "initializationAttempt",
    "initializationRequestId",
    "resolvedDigest",
    "runtimeLink",
    "compatibilitySnapshot",
    "providerSecret",
    "internalOwnerData",
    "secretInternalIndex",
    "targetCardRevision",
    "/server/private/path",
  ]) {
    assert.equal(serialized.includes(secret), false, secret);
  }
});

test("projects only bounded narrative identity fields for the opening workspace", () => {
  const projected = projectOpeningSessionClientState({
    operation: "read",
    gameId: "game-001",
    state: validState({
      openingSession: {
        targetCard: {
          cardId: "cards/current",
          name: "Current Card",
          identity: {
            description: "Card description",
            personality: "Card personality",
            scenario: "Card scenario",
            worldbookTitles: ["World rules", "Relationship"],
            openingOptions: [{
              id: "primary",
              index: 0,
              label: "Fixture primary opening.",
              preview: "Fixture primary opening.\n\nFixture primary body.",
            }, {
              id: "alternate-1",
              index: 1,
              label: "Fixture alternate opening.",
              preview: "Fixture alternate opening.",
            }],
            privateWorldbookBody: "must not leak",
          },
          privatePath: "/must/not/leak",
        },
      },
    }),
  });

  assert.deepEqual(projected.openingSession.targetCard, {
    cardId: "cards/current",
    name: "Current Card",
    identity: {
      description: "Card description",
      personality: "Card personality",
      scenario: "Card scenario",
      worldbookTitles: ["World rules", "Relationship"],
      openingOptions: [{
        id: "primary",
        index: 0,
        label: "Fixture primary opening.",
        preview: "Fixture primary opening.\n\nFixture primary body.",
      }, {
        id: "alternate-1",
        index: 1,
        label: "Fixture alternate opening.",
        preview: "Fixture alternate opening.",
      }],
    },
  });
  const serialized = JSON.stringify(projected);
  assert.equal(serialized.includes("must not leak"), false);
  assert.equal(serialized.includes("/must/not/leak"), false);
});

test("supports an unselected Profile and empty Draft before Profile selection", () => {
  const projected = projectOpeningSessionClientState({
    operation: "read",
    gameId: "game-001",
    state: validState({
      openingSession: {
        profileRef: null,
        draftRef: null,
      },
      draft: null,
    }),
  });
  assert.equal(projected.openingSession.profileRef, null);
  assert.equal(projected.openingSession.draftRef, null);
  assert.equal(projected.draft, null);
});

test("requires the selected Profile to remain in the exact eligible candidates", () => {
  for (const openingSession of [
    { profileRef: { id: "missing", version: "1.0.0" } },
    { eligibleProfiles: [] },
    { eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }, { id: "life-simulation", version: "1.0.0" }] },
  ]) {
    assert.throws(
      () => projectOpeningSessionClientState({
        operation: "read",
        gameId: "game-001",
        state: validState({ openingSession }),
      }),
      error => error?.code === "OPENING_SESSION_CLIENT_STATE_INVALID",
    );
  }
});

test("rejects a Draft whose Session, revision, or selected Profile binding is inconsistent", () => {
  for (const draft of [
    { ...validState().draft, openingSessionId: "os-other" },
    { ...validState().draft, revision: 0 },
    { ...validState().draft, profileRef: { id: "story-mode", version: "2.0.0" } },
  ]) {
    assert.throws(
      () => projectOpeningSessionClientState({
        operation: "read",
        gameId: "game-001",
        state: validState({ draft }),
      }),
      error => error?.code === "OPENING_SESSION_CLIENT_STATE_INVALID",
    );
  }
});

test("rejects a Session draftRef that does not match the current persisted Draft", () => {
  assert.throws(
    () => projectOpeningSessionClientState({
      operation: "read",
      gameId: "game-001",
      state: validState({ openingSession: { draftRef: { draftId: "draft-other", revision: 3 } } }),
    }),
    error => error?.code === "OPENING_SESSION_CLIENT_STATE_INVALID",
  );
});

test("rejects unsupported operations and malformed Session records", () => {
  const state = validState();
  assert.throws(
    () => projectOpeningSessionClientState({ operation: "freeze", gameId: "game-001", state }),
    error => error?.code === "OPENING_SESSION_CLIENT_OPERATION_UNSUPPORTED",
  );
  assert.throws(
    () => projectOpeningSessionClientState({ operation: "read", gameId: "game-001", state: null }),
    error => error?.code === "OPENING_SESSION_CLIENT_STATE_INVALID",
  );
});

test("rejects loss-prone or oversized JSON projection data", () => {
  assert.throws(
    () => projectOpeningSessionClientState({
      operation: "read",
      gameId: "game-001",
      state: validState({
        draft: { ...validState().draft, modules: { bad: undefined } },
      }),
    }),
    error => error?.code === "OPENING_SESSION_CLIENT_PROJECTION_INVALID",
  );
  assert.throws(
    () => projectOpeningSessionClientState({
      operation: "read",
      gameId: "game-001",
      state: validState({
        draft: { ...validState().draft, customData: "x".repeat(5 * 1024 * 1024) },
      }),
    }),
    error => error?.code === "OPENING_SESSION_CLIENT_PROJECTION_INVALID",
  );
});

test("all four Host RPC operations receive the same stable player-view projection", () => {
  const state = validState();
  for (const operation of [
    "read",
    "selectProfile",
    "saveDraft",
    "prepareInitialization",
  ]) {
    const projected = projectOpeningSessionClientState({ operation, gameId: "game-001", state });
    assert.equal(projected.gameId, "game-001");
    assert.equal(projected.repositoryRevision, 8);
    assert.equal(projected.openingSession.status, "editing");
  }
});
