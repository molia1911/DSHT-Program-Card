import test from "node:test";
import assert from "node:assert/strict";

import {
  RUNTIME_PRESENTATION_SCHEMA_VERSION,
  resolveRuntimePresentation,
  validateRuntimePresentation,
} from "../src/services/runtime-presentation.mjs";

test("Runtime presentation accepts only controlled theme, background and portrait slots", () => {
  const presentation = validateRuntimePresentation({
    themeId: "mist",
    background: { kind: "card-cover" },
    portraits: [{
      slotId: "portrait-1",
      characterName: "林晚",
      source: "cast-asset",
    }],
  });
  assert.equal(presentation.schemaVersion, RUNTIME_PRESENTATION_SCHEMA_VERSION);
  assert.equal(presentation.themeId, "mist");
  assert.deepEqual(presentation.background, { kind: "card-cover" });
  assert.equal(presentation.portraits[0].characterName, "林晚");
  assert.equal(
    validateRuntimePresentation({
      themeId: "inherit",
      background: { kind: "none" },
      portraits: [],
    }),
    null,
  );
});

test("Runtime presentation rejects executable markup, arbitrary URLs and unknown fields", () => {
  const invalidValues = [
    { themeId: "neon-magic" },
    { themeId: "deep", background: { kind: "none", url: "javascript:alert(1)" } },
    { themeId: "deep", background: { kind: "html" } },
    { themeId: "deep", style: "body { color:red }" },
    { themeId: "deep", background: { kind: "none", html: "<script>" } },
    {
      themeId: "deep",
      background: { kind: "none" },
      portraits: [{
        slotId: "portrait-1",
        characterName: "<img src=x>",
        source: "cast-asset",
      }],
    },
    {
      themeId: "deep",
      background: { kind: "none" },
      portraits: [{
        slotId: "portrait-1",
        characterName: "林晚",
        source: "arbitrary-url",
      }],
    },
    {
      themeId: "deep",
      background: { kind: "none" },
      portraits: [
        { slotId: "same", characterName: "甲", source: "none" },
        { slotId: "same", characterName: "乙", source: "none" },
      ],
    },
  ];
  for (const value of invalidValues) {
    assert.throws(
      () => validateRuntimePresentation(value),
      error => /^RUNTIME_PRESENTATION_/.test(error.code),
    );
  }
});

test("Runtime presentation resolves host assets and keeps missing slots unavailable", async () => {
  const resolved = await resolveRuntimePresentation({
    presentation: {
      themeId: "deep",
      background: { kind: "card-cover" },
      portraits: [
        { slotId: "portrait-1", characterName: "林晚", source: "cast-asset" },
        { slotId: "portrait-2", characterName: "未知角色", source: "cast-asset" },
        { slotId: "portrait-3", characterName: "旧友", source: "none" },
      ],
    },
    gameId: "game-1",
    getCardImage: async () => ({
      url: "/api/dsh-tavern/card-image?path=cards%2Fone.json",
      mediaType: "image/png",
    }),
    getCastAssets: async () => ({
      characters: [{
        name: "林晚",
        aliases: ["晚晚"],
        avatarUrl: "/api/dsh-tavern/cast-asset?card=abc&file=avatar.png",
        sprites: {},
      }],
    }),
  });
  assert.equal(resolved.background.status, "available");
  assert.equal(
    resolved.background.url,
    "/api/dsh-tavern/card-image?path=cards%2Fone.json",
  );
  assert.equal(resolved.portraits[0].status, "available");
  assert.equal(
    resolved.portraits[0].url,
    "/api/dsh-tavern/cast-asset?card=abc&file=avatar.png",
  );
  assert.equal(resolved.portraits[1].status, "unavailable");
  assert.equal(resolved.portraits[1].url, null);
  assert.equal(resolved.portraits[2].status, "disabled");
});

test("Runtime presentation refuses untrusted asset URLs from resolvers", async () => {
  const resolved = await resolveRuntimePresentation({
    presentation: {
      themeId: "mist",
      background: { kind: "card-cover" },
      portraits: [{
        slotId: "portrait-1",
        characterName: "林晚",
        source: "cast-asset",
      }],
    },
    gameId: "game-1",
    getCardImage: async () => ({
      url: "https://evil.example/bg.png",
      mediaType: "image/png",
    }),
    getCastAssets: async () => ({
      characters: [{
        name: "林晚",
        avatarUrl: "javascript:alert(1)",
        sprites: { smile: "data:image/svg+xml,<svg onload=alert(1)>" },
      }],
    }),
  });
  assert.equal(resolved.background.status, "unavailable");
  assert.equal(resolved.background.url, null);
  assert.equal(resolved.portraits[0].status, "unavailable");
  assert.equal(resolved.portraits[0].url, null);
});
