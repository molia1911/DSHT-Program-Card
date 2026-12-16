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
    async exportConfig(input) {
      calls.push(["exportConfig", input]);
      return { operation: "export-config", cardId: input.cardId };
    },
    async previewConfigImport(input) {
      calls.push(["previewConfigImport", input]);
      return { operation: "preview-config-import", cardId: input.cardId };
    },
    async applyConfigImport(input) {
      calls.push(["applyConfigImport", input]);
      return { operation: "apply-config-import", cardId: input.cardId };
    },
    async readTargets(input) {
      calls.push(["readTargets", input]);
      return { operation: "read-targets", cardId: input.cardId };
    },
    async previewStudio(input) {
      calls.push(["previewStudio", input]);
      return { operation: "preview", cardId: input.cardId };
    },
    async generateModel(input) {
      calls.push(["generateModel", input]);
      return { operation: "generate", cardId: input.cardId };
    },
    async saveModel(input) {
      calls.push(["saveModel", input]);
      return { operation: "save", cardId: input.cardId };
    },
    async selectTarget(input) {
      calls.push(["selectTarget", input]);
      return { operation: "select-target", cardId: input.cardId };
    },
    async buildModel(input) {
      calls.push(["buildModel", input]);
      return { operation: "build", cardId: input.cardId };
    },
    async publishRelease(input) {
      calls.push(["publishRelease", input]);
      return { operation: "publish", cardId: input.cardId };
    },
    async selectBinding(input) {
      calls.push(["selectBinding", input]);
      return { operation: "select-binding", cardId: input.cardId };
    },
    async archiveRelease(input) {
      calls.push(["archiveRelease", input]);
      return { operation: "archive-release", cardId: input.cardId };
    },
    async revokeRelease(input) {
      calls.push(["revokeRelease", input]);
      return { operation: "revoke-release", cardId: input.cardId };
    },
    async readRelease(input) {
      calls.push(["readRelease", input]);
      return { operation: "read-release", cardId: input.cardId };
    },
  };
  const dispose = registerProgramStudioHostHandlers({
    ctx: { tavern },
    pluginName: "flyleaf-workbench",
    studioService,
  });
  return {
    calls,
    dispose,
    handler: handlers.get("flyleaf-workbench/studio"),
    handlers,
  };
}

test("Studio RPC registers a single narrow handler", async () => {
  const harness = createHarness();
  assert.equal(typeof harness.handler, "function");
  assert.deepEqual([...harness.handlers.keys()], ["flyleaf-workbench/studio"]);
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

test("Studio RPC validates config export and import operations", async () => {
  const harness = createHarness();
  const exported = await harness.handler({
    op: "export-config",
    cardId: "cards/1",
    releaseId: "release:1",
  });
  assert.equal(exported.operation, "export-config");
  assert.deepEqual(harness.calls.at(-1), ["exportConfig", {
    cardId: "cards/1",
    releaseId: "release:1",
  }]);

  const config = { format: "flyleaf-program-config", schemaVersion: 1 };
  const previewed = await harness.handler({
    op: "preview-config-import",
    cardId: "cards/1",
    config,
  });
  assert.equal(previewed.operation, "preview-config-import");
  assert.deepEqual(harness.calls.at(-1), ["previewConfigImport", {
    cardId: "cards/1",
    config,
  }]);

  const applied = await harness.handler({
    op: "apply-config-import",
    cardId: "cards/1",
    expectedRevision: 3,
    config,
  });
  assert.equal(applied.operation, "apply-config-import");
  assert.deepEqual(harness.calls.at(-1), ["applyConfigImport", {
    cardId: "cards/1",
    expectedRevision: 3,
    config,
  }]);

  await assert.rejects(
    () => harness.handler({
      op: "export-config",
      cardId: "cards/1",
      releaseId: "",
    }),
    error => error.code === "PROGRAM_STUDIO_RELEASE_ID_INVALID",
  );
  await assert.rejects(
    () => harness.handler({
      op: "preview-config-import",
      cardId: "cards/1",
      config: [],
    }),
    error => error.code === "PROGRAM_STUDIO_CONFIG_INVALID",
  );
  await assert.rejects(
    () => harness.handler({
      op: "apply-config-import",
      cardId: "cards/1",
      expectedRevision: -1,
      config,
    }),
    error => error.code === "PROGRAM_STUDIO_REVISION_INVALID",
  );
  await assert.rejects(
    () => harness.handler({
      op: "apply-config-import",
      cardId: "cards/1",
      expectedRevision: 3,
      config,
      extra: true,
    }),
    error => error.code === "PROGRAM_STUDIO_HOST_ARGUMENTS_INVALID",
  );
});

test("Studio RPC exposes read-only target resolution and preview", async () => {
  const harness = createHarness();
  const targets = await harness.handler({
    op: "read-targets",
    cardId: "cards/1",
  });
  assert.deepEqual(targets, { operation: "read-targets", cardId: "cards/1" });
  assert.deepEqual(harness.calls.at(-1), ["readTargets", { cardId: "cards/1" }]);

  const preview = await harness.handler({
    op: "preview",
    cardId: "cards/1",
    releaseId: "release:1",
    gameId: "game:1",
  });
  assert.deepEqual(preview, { operation: "preview", cardId: "cards/1" });
  assert.deepEqual(harness.calls.at(-1), ["previewStudio", {
    cardId: "cards/1",
    releaseId: "release:1",
    gameId: "game:1",
  }]);

  await assert.rejects(
    () => harness.handler({
      op: "preview",
      cardId: "cards/1",
      releaseId: "",
    }),
    error => error.code === "PROGRAM_STUDIO_RELEASE_ID_INVALID",
  );
  await assert.rejects(
    () => harness.handler({
      op: "preview",
      cardId: "cards/1",
      gameId: 42,
    }),
    error => error.code === "PROGRAM_STUDIO_GAME_ID_INVALID",
  );
  await assert.rejects(
    () => harness.handler({
      op: "read-targets",
      cardId: "cards/1",
      extra: true,
    }),
    error => error.code === "PROGRAM_STUDIO_HOST_ARGUMENTS_INVALID",
  );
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

test("Studio RPC accepts explicit binding and lifecycle Release operations", async () => {
  const harness = createHarness();
  for (const op of [
    "select-binding",
    "archive-release",
    "revoke-release",
  ]) {
    const result = await harness.handler({
      op,
      cardId: "cards/1",
      expectedRevision: 2,
      releaseId: "release:1",
    });
    assert.equal(result.operation, op);
  }
  await assert.rejects(
    () => harness.handler({
      op: "archive-release",
      cardId: "cards/1",
      expectedRevision: 2,
      releaseId: "",
    }),
    error => error.code === "PROGRAM_STUDIO_RELEASE_ID_INVALID",
  );
  await assert.rejects(
    () => harness.handler({
      op: "revoke-release",
      cardId: "cards/1",
      expectedRevision: 2,
      releaseId: "release:1",
      extra: true,
    }),
    error => error.code === "PROGRAM_STUDIO_HOST_ARGUMENTS_INVALID",
  );
});

test("Studio RPC validates explicit target selection arguments", async () => {
  const harness = createHarness();
  const result = await harness.handler({
    op: "select-target",
    cardId: "cards/1",
    expectedRevision: 2,
    adapterId: "adapter-life",
    enabledModuleIds: ["party", "inventory"],
  });
  assert.equal(result.operation, "select-target");
  assert.deepEqual(harness.calls[0], ["selectTarget", {
    cardId: "cards/1",
    expectedRevision: 2,
    adapterId: "adapter-life",
    enabledModuleIds: ["party", "inventory"],
  }]);
  await assert.rejects(
    () => harness.handler({
      op: "select-target",
      cardId: "cards/1",
      expectedRevision: 2,
      adapterId: "",
    }),
    error => error.code === "PROGRAM_STUDIO_TARGET_ADAPTER_INVALID",
  );
  await assert.rejects(
    () => harness.handler({
      op: "select-target",
      cardId: "cards/1",
      expectedRevision: 2,
      adapterId: null,
      enabledModuleIds: "party",
    }),
    error => error.code === "PROGRAM_STUDIO_TARGET_MODULES_INVALID",
  );
});
