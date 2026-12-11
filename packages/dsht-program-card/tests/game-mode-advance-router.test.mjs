import test from "node:test";
import assert from "node:assert/strict";

import { createOpeningSessionGameModeAdvanceRouter } from "../src/services/game-mode-advance-router.mjs";

test("GameMode Advance Router routes the one-time registration handshake separately", async () => {
  const calls = [];
  const lifecycleService = {
    async getState() {
      return { repositoryRevision: 1, openingSession: {
        openingSessionId: "os-001", status: "container_preparing",
        runtimeLink: { gameId: "game-001" },
      } };
    },
    async markContainerRegistered(args) {
      calls.push(["register", args]);
      return { state: { openingSession: { openingSessionId: "os-001", status: "editing" } }, registered: true };
    },
  };
  const initializationAdvance = async context => {
    calls.push(["initialize", context]);
    return { state: { ...context.state, lifecycle: { phase: "playable" } } };
  };
  const reconciliationAdvance = async context => {
    calls.push(["reconcile", context]);
    return { state: context.state, events: [{ type: "reconciled" }] };
  };
  const playableAdvance = async context => {
    calls.push(["playable", context]);
    return { state: context.state, events: [{ type: "ordinary-life-action-applied" }] };
  };
  const advance = createOpeningSessionGameModeAdvanceRouter({
    lifecycleService,
    initializationAdvance,
    reconciliationAdvance,
    playableAdvance,
  });
  const initialState = {
    openingSessionId: "os-001",
    lifecycle: { phase: "opening_pending" },
    initializationReceipt: null,
  };

  const registered = await advance({
    gameId: "game-001",
    state: initialState,
    input: { kind: "register-opening-session", schemaVersion: 1 },
  });
  assert.equal(registered.events[0].type, "opening-session-container-registered");
  assert.equal(calls[0][0], "register");

  const request = { kind: "initialize-opening-session", schemaVersion: 1 };
  const initialized = await advance({ gameId: "game-001", state: initialState, input: request });
  assert.equal(initialized.state.lifecycle.phase, "playable");
  assert.equal(calls[1][0], "initialize");

  const reconciled = await advance({
    gameId: "game-001",
    state: { ...initialState, lifecycle: { phase: "playable" } },
    input: { kind: "reconcile-opening-session", schemaVersion: 1 },
  });
  assert.equal(reconciled.events[0].type, "reconciled");
  assert.equal(calls[2][0], "reconcile");

  const played = await advance({
    gameId: "game-001",
    state: { ...initialState, lifecycle: { phase: "playable" } },
    input: {
      kind: "journey-minimal-action",
      schemaVersion: 1,
      action: "continue",
    },
  });
  assert.equal(played.events[0].type, "ordinary-life-action-applied");
  assert.equal(calls[3][0], "playable");
});

test("GameMode Advance Router rejects arbitrary actions outside playable state", async () => {
  const lifecycleService = {
    async getState() { return { repositoryRevision: 1, openingSession: {} }; },
    async markContainerRegistered() { throw new Error("SHOULD_NOT_RUN"); },
  };
  const advance = createOpeningSessionGameModeAdvanceRouter({
    lifecycleService,
    initializationAdvance: async () => { throw new Error("SHOULD_NOT_RUN"); },
  });
  await assert.rejects(
    advance({
      state: {
        openingSessionId: "os-001",
        lifecycle: { phase: "opening_pending" },
        initializationReceipt: null,
      },
      input: { kind: "arbitrary-action" },
    }),
    error => error?.code === "GAME_MODE_ACTION_UNSUPPORTED",
  );
  await assert.rejects(
    advance({ input: { kind: "reconcile-opening-session", schemaVersion: 1 } }),
    error => error?.code === "GAME_MODE_RECONCILIATION_UNAVAILABLE",
  );
  await assert.rejects(
    advance({
      state: {
        openingSessionId: "os-001",
        lifecycle: { phase: "playable" },
        initializationReceipt: { phase: "playable" },
      },
      input: {
        kind: "ordinary-life-action",
        schemaVersion: 1,
        action: "work",
      },
    }),
    error => error?.code === "GAME_MODE_PLAYABLE_ADVANCE_UNAVAILABLE",
  );
});
