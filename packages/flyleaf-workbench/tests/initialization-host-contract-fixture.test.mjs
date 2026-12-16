import test from "node:test";
import assert from "node:assert/strict";

import { createDocumentedGameModePrepareFixture } from "./support/initialization-host-contract-fixture.mjs";

const manifest = {
  providerKey: "flyleaf:test-provider",
  gameModeVersion: 1,
  adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
};

test("documented GameMode prepare passes an isolated state and non-null input", async () => {
  const fixture = createDocumentedGameModePrepareFixture();
  const state = { openingSessionId: "os-001", lifecycle: { phase: "opening_pending" } };
  const input = { kind: "initialize-opening-session", schemaVersion: 1 };
  const agent = { id: "test-agent" };
  let received;
  const provider = {
    manifest,
    async advance(args) {
      received = args;
      assert.notEqual(args.state, state);
      assert.notEqual(args.input, input);
      assert.equal(args.agent, agent);
      args.state.lifecycle.phase = "candidate-only";
      return {
        state: { ...args.state, lifecycle: { phase: "playable" } },
        events: [{ type: "accepted" }],
      };
    },
  };

  const result = await fixture.prepareAdvance({ provider, gameId: "game-001", state, input, agent });
  assert.equal(received.gameId, "game-001");
  assert.deepEqual(state, { openingSessionId: "os-001", lifecycle: { phase: "opening_pending" } });
  assert.deepEqual(input, { kind: "initialize-opening-session", schemaVersion: 1 });
  assert.equal(result.state.lifecycle.phase, "playable");
  assert.deepEqual(result.events, [{ type: "accepted" }]);
  assert.deepEqual(Object.keys(result).sort(), ["events", "state"]);
});

test("documented GameMode prepare rejects missing input and a missing Manifest", async () => {
  const fixture = createDocumentedGameModePrepareFixture();
  const provider = {
    manifest,
    async advance({ state }) {
      return { state };
    },
  };
  const result = await fixture.prepareAdvance({
    provider,
    gameId: "game-001",
    state: { lifecycle: { phase: "opening_pending" } },
    input: { kind: "initialize-opening-session" },
  });
  assert.deepEqual(result.events, []);

  await assert.rejects(
    fixture.prepareAdvance({ provider, gameId: "game-001", state: {}, input: null }),
    error => error?.code === "GAME_MODE_CALL_INVALID",
  );
  provider.manifest = null;
  await assert.rejects(
    fixture.prepareAdvance({ provider, gameId: "game-001", state: {}, input: {} }),
    error => error?.code === "GAME_MODE_CALL_INVALID",
  );
});

test("documented GameMode prepare relays cancellation while the Provider is pending", async () => {
  const fixture = createDocumentedGameModePrepareFixture();
  const controller = new AbortController();
  const pending = fixture.prepareAdvance({
    provider: {
      manifest,
      advance: () => new Promise(() => {}),
    },
    gameId: "game-001",
    state: { lifecycle: { phase: "opening_pending" } },
    input: { kind: "initialize-opening-session" },
    signal: controller.signal,
  });
  controller.abort();
  await assert.rejects(pending, error => error?.name === "AbortError");
});

test("a Provider that finishes after cancellation cannot become a candidate result", async () => {
  const fixture = createDocumentedGameModePrepareFixture();
  const controller = new AbortController();
  let complete;
  let providerStarted;
  const started = new Promise(resolve => { providerStarted = resolve; });
  const pending = fixture.prepareAdvance({
    provider: {
      manifest,
      advance: () => {
        providerStarted();
        return new Promise(resolve => { complete = resolve; });
      },
    },
    gameId: "game-001",
    state: { lifecycle: { phase: "opening_pending" } },
    input: { kind: "initialize-opening-session" },
    signal: controller.signal,
  });
  await started;
  const rejected = assert.rejects(pending, error => error?.name === "AbortError");
  controller.abort();
  await new Promise(resolve => setImmediate(resolve));
  complete({ state: { lifecycle: { phase: "playable" } } });
  await rejected;
});
