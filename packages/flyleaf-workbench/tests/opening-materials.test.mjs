import test from "node:test";
import assert from "node:assert/strict";

import { resolveOpeningDraftSources } from "../src/opening/materials.mjs";

function catalog() {
  return {
    async readMaterialSource({ sourceId }) {
      if (sourceId !== "source-1") {
        const error = new Error("missing");
        error.code = "OPENING_MATERIAL_SOURCE_NOT_FOUND";
        throw error;
      }
      return {
        schemaVersion: 1,
        gameId: "game-1",
        source: {
          sourceId: "source-1",
          kind: "standalone",
          revision: 7,
          payloadDigest: "sha256:" + "a".repeat(64),
        },
        entries: [{
          entryId: "entry-1",
          title: "North Road",
          payloadDigest: "sha256:" + "b".repeat(64),
        }],
      };
    },
  };
}

test("optional sources remain empty without material selection", async () => {
  const result = await resolveOpeningDraftSources({
    gameId: "game-1",
    profile: { sourceSelection: "optional" },
    selections: [],
    materialCatalog: catalog(),
  });
  assert.deepEqual(result, []);
});

test("required sources reject an empty selection", async () => {
  await assert.rejects(
    resolveOpeningDraftSources({
      gameId: "game-1",
      profile: { sourceSelection: "required" },
      selections: [],
      materialCatalog: catalog(),
    }),
    error => error.code === "OPENING_MATERIAL_REQUIRED",
  );
});

test("source selection is rebuilt into trusted revision and entry evidence", async () => {
  const result = await resolveOpeningDraftSources({
    gameId: "game-1",
    profile: { sourceSelection: "required" },
    selections: [{
      sourceId: "source-1",
      entryIds: ["entry-1"],
    }],
    materialCatalog: catalog(),
  });
  assert.deepEqual(result, [{
    sourceId: "source-1",
    kind: "standalone-worldbook",
    revision: 7,
    payloadDigest: "sha256:" + "a".repeat(64),
    entryRefs: [{
      id: "entry-1",
      title: "North Road",
      digest: "sha256:" + "b".repeat(64),
    }],
  }]);
});

test("selected entries must still exist in the source", async () => {
  await assert.rejects(
    resolveOpeningDraftSources({
      gameId: "game-1",
      profile: { sourceSelection: "required" },
      selections: [{
        sourceId: "source-1",
        entryIds: ["missing-entry"],
      }],
      materialCatalog: catalog(),
    }),
    error => error.code === "OPENING_MATERIAL_ENTRY_NOT_FOUND",
  );
});

test("Profiles with sourceSelection none reject sources", async () => {
  await assert.rejects(
    resolveOpeningDraftSources({
      gameId: "game-1",
      profile: { sourceSelection: "none" },
      selections: [{
        sourceId: "source-1",
        entryIds: ["entry-1"],
      }],
      materialCatalog: catalog(),
    }),
    error => error.code === "OPENING_MATERIAL_NOT_ALLOWED",
  );
});

test("duplicate source selections are rejected", async () => {
  await assert.rejects(
    resolveOpeningDraftSources({
      gameId: "game-1",
      profile: { sourceSelection: "optional" },
      selections: [{
        sourceId: "source-1",
        entryIds: ["entry-1"],
      }, {
        sourceId: "source-1",
        entryIds: ["entry-1"],
      }],
      materialCatalog: catalog(),
    }),
    error => error.code === "OPENING_MATERIAL_SELECTION_INVALID",
  );
});
