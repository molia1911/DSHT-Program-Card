import test from "node:test";
import assert from "node:assert/strict";

import {
  openingPresetRefFromAnalysis,
  openingPresetRefMatchesAnalysis,
  validateOpeningPresetRef,
} from "../src/services/opening-selection.mjs";

function analysis(overrides = {}) {
  return {
    selectedOpening: {
      presetId: "opening:1",
      label: "雨夜",
      kind: "narrative",
      impactLevel: "A",
      newGameEligibility: "eligible",
      contentDigest: "sha256:" + "a".repeat(64),
      digest: "sha256:" + "b".repeat(64),
      stateSeed: {
        kind: "initvar",
        status: "explicit",
        valueCount: 2,
        rawDigest: "sha256:" + "c".repeat(64),
      },
      ...overrides,
    },
  };
}

test("opening references retain stable ids and digests without copying the opening text", () => {
  const ref = openingPresetRefFromAnalysis(analysis());

  assert.deepEqual(Object.keys(ref).sort(), [
    "contentDigest",
    "impactLevel",
    "kind",
    "label",
    "newGameEligibility",
    "presetDigest",
    "presetId",
    "stateSeed",
  ]);
  assert.equal(JSON.stringify(ref).includes("content"), true);
  assert.equal(Object.hasOwn(ref, "openingText"), false);
  assert.equal(validateOpeningPresetRef(ref), true);
  assert.equal(openingPresetRefMatchesAnalysis(ref, analysis()), true);
});

test("opening references fail closed when ids, content or preset digests change", () => {
  const ref = openingPresetRefFromAnalysis(analysis());
  assert.equal(
    openingPresetRefMatchesAnalysis(
      ref,
      analysis({ contentDigest: "sha256:" + "d".repeat(64) }),
    ),
    false,
  );
  assert.equal(
    openingPresetRefMatchesAnalysis(
      { ...ref, presetId: "opening:2" },
      analysis(),
    ),
    false,
  );
  assert.throws(
    () => validateOpeningPresetRef({ ...ref, stateSeed: "invalid" }),
    /Invalid opening preset reference/u,
  );
});
