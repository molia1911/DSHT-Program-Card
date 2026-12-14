import test from "node:test";
import assert from "node:assert/strict";

import { registerProgramStudioHostHandlers } from "../src/services/program-studio-host-handlers.mjs";

function createHarness() {
  const handlers = new Map();
  const calls = [];
  const tavern = {
    handle(name, handler) {
      handlers.set(name, handler);
      return () => handlers.delete(name);
    },
  };
  const studioService = {
    async readStudio(input) {
      calls.push(["readStudio", input]);
      return { operation: "read", cardId: input.cardId };
    },
    async generateModel(input) {
      calls.push(["generateModel", input]);
      return { operation: "generate", cardId: input.cardId };
    },
    async saveModel(input) {
      calls.push(["saveModel", input]);
      return { operation: "save", cardId: input.cardId };
    },
    async buildModel(input) {
      calls.push(["buildModel", input]);
      return { operation: "build", cardId: input.cardId };
    },
    async publishRelease(input) {
      calls.push(["publishRelease", input]);
      return { operation: "publish", cardId: input.cardId };
    },
    async readRelease(input) {
      calls.push(["readRelease", input]);
      return { operation: "read-release", cardId: input.cardId };
    },
  };
  const dispose = registerProgramStudioHostHandlers({
    ctx: { tavern },
    pluginName: "dsht-program-card",
    studioService,
  });
  return {
    calls,
    dispose,
    handler: handlers.get("dsht-program-card/studio"),
    handlers,
  };
}

test("Studio RPC registers a single narrow handler", async () => {
  const harness = createHarness();
  assert.equal(typeof harness.handler, "function");
  assert.deepEqual([...harness.handlers.keys()], ["dsht-program-card/studio"]);
  const result = await harness.handler({ op: "read", cardId: "cards/1" });
  assert.deepEqual(result, { operation: "read", cardId: "cards/1" });
  assert.deepEqual(harness.calls[0], ["readStudio", { cardId: "cards/1" }]);
  harness.dispose();
  assert.equal(harness.handlers.size, 0);
});

test("Studio RPC normalizes optional generation fields", async () => {
  const harness = createHarness();
  await harness.handler({
    op: "generate",
    cardId: "cards/1",
    expectedRevision: 0,
    selectedSourceIds: [],
  });
  assert.deepEqual(harness.calls[0], ["generateModel", {
    cardId: "cards/1",
    expectedRevision: 0,
    openingId: null,
    openingDigest: null,
    selectedSourceIds: [],
  }]);
});

test("Studio RPC rejects unknown fields and missing card ids", async () => {
  const harness = createHarness();
  await assert.rejects(
    () => harness.handler({ op: "read", cardId: "cards/1", extra: true }),
    error => error.code === "PROGRAM_STUDIO_HOST_ARGUMENTS_INVALID",
  );
  await assert.rejects(
    () => harness.handler({ op: "read" }),
    error => error.code === "PROGRAM_STUDIO_CARD_ID_INVALID",
  );
  await assert.rejects(
    () => harness.handler({ op: "unknown", cardId: "cards/1" }),
    error => error.code === "PROGRAM_STUDIO_HOST_OPERATION_INVALID",
  );
});

test("Studio RPC validates save, build, publish and read-release inputs", async () => {
  const harness = createHarness();
  await assert.rejects(
    () => harness.handler({
      op: "save",
      cardId: "cards/1",
      expectedRevision: 1,
    }),
    error => error.code === "PROGRAM_STUDIO_HOST_ARGUMENTS_INVALID",
  );
  await assert.rejects(
    () => harness.handler({
      op: "publish",
      cardId: "cards/1",
      expectedRevision: 1,
      buildId: "",
    }),
    error => error.code === "PROGRAM_STUDIO_BUILD_ID_INVALID",
  );
  await assert.rejects(
    () => harness.handler({
      op: "read-release",
      cardId: "cards/1",
      releaseId: "",
    }),
    error => error.code === "PROGRAM_STUDIO_RELEASE_ID_INVALID",
  );
});
