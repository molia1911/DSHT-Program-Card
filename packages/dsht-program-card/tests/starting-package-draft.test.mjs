import test from "node:test";
import assert from "node:assert/strict";

import {
  buildStartingPackageDraftRecord,
  mapSceneDraftV1ToStartingPackageV2,
  normalizeStartingPackageDraftV2,
  startingPackageDraftStaleReason,
} from "../src/services/starting-package-draft.mjs";

const SOURCE_DIGEST = "sha256:" + "a".repeat(64);

function analysis(overrides = {}) {
  return {
    analysisId: "analysis:test",
    card: {
      cardId: "card-001",
      revision: 2,
    },
    sourceScope: {
      selectedSources: [{
        sourceId: "source:a",
        kind: "card",
        name: "当前卡世界书",
        entryCount: 2,
      }],
      selectedEntries: [{
        sourceId: "source:a",
        entryId: "entry:a",
        digest: SOURCE_DIGEST,
        title: "地点·旅店",
      }],
    },
    slotCandidates: [],
    ...overrides,
  };
}

function core(overrides = {}) {
  return {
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
    ...overrides,
  };
}

function target(overrides = {}) {
  return {
    cardId: "card-001",
    cardRevision: 2,
    engineFamily: "tavern:program-card",
    engineVersion: "1.0.0",
    gameMode: "program-card",
    variableSchemaId: "program-card.linwei",
    variableSchemaVersion: "1.0.0",
    adapterId: "dshcard-linwei",
    adapterVersion: "1.0.0",
    capabilityDigest: SOURCE_DIGEST,
    ...overrides,
  };
}

function sceneDraftV1() {
  return {
    schemaVersion: 1,
    draftId: "scene-draft:test",
    revision: 3,
    mode: "scene",
    cardId: "card-001",
    cardRevision: 2,
    analysisId: "analysis:test",
    sourceDigest: SOURCE_DIGEST,
    sourceRefs: [{
      sourceId: "source:a",
      kind: "card",
      name: "当前卡世界书",
      entryCount: 2,
    }],
    entryRefs: [{
      sourceId: "source:a",
      entryId: "entry:a",
      digest: SOURCE_DIGEST,
      title: "地点·旅店",
    }],
    values: core(),
    origins: {
      "protagonist.displayName": "player",
      "protagonist.identity": "player",
      "scene.location": "worldbook",
      "scene.time": "player",
      "scene.situation": "ai-confirmed",
      "cast.present": "worldbook",
      relationships: "player",
    },
    savedAt: 100,
  };
}

function selectedOpening(overrides = {}) {
  return {
    presetId: "opening:2",
    label: "雨夜初遇",
    kind: "narrative",
    impactLevel: "A",
    newGameEligibility: "eligible",
    contentDigest: "sha256:" + "b".repeat(64),
    digest: "sha256:" + "c".repeat(64),
    stateSeed: {
      kind: "initvar",
      status: "explicit",
      valueCount: 2,
      rawDigest: "sha256:" + "d".repeat(64),
    },
    ...overrides,
  };
}

test("core-only drafts use server-derived provenance and source bindings", () => {
  const draft = buildStartingPackageDraftRecord({
    gameId: "game-001",
    analysis: analysis(),
    core: core(),
    savedAt: 100,
  });

  assert.equal(draft.schemaVersion, 3);
  assert.equal(draft.revision, 1);
  assert.equal(draft.target, null);
  assert.deepEqual(draft.modules, []);
  assert.equal(draft.provenance.analysisId, "analysis:test");
  assert.equal(draft.provenance.sourceRefs[0].kind, "card-worldbook");
  assert.equal(
    draft.provenance.fields["core.scene.location"].suggestedBy,
    "player",
  );
  assert.deepEqual(draft.validation.missing, []);
});

test("v1 scene drafts map read-only into the current core without claiming AI provenance", () => {
  const draft = mapSceneDraftV1ToStartingPackageV2(sceneDraftV1(), {
    gameId: "game-001",
  });

  assert.equal(draft.schemaVersion, 3);
  assert.equal(draft.revision, 1);
  assert.equal(draft.mode, "scene");
  assert.equal(draft.target, null);
  assert.deepEqual(draft.modules, []);
  assert.equal(draft.core.protagonist.displayName, "林");
  assert.equal(draft.provenance.sourceRefs[0].kind, "card-worldbook");
  assert.equal(
    draft.provenance.fields["core.scene.situation"].suggestedBy,
    "derived",
  );
  assert.equal(
    draft.provenance.fields["core.scene.location"].suggestedBy,
    "worldbook",
  );
});

test("v3 drafts persist the selected opening reference and become stale when it changes", () => {
  const current = analysis({ selectedOpening: selectedOpening() });
  const draft = buildStartingPackageDraftRecord({
    gameId: "game-001",
    analysis: current,
    core: core(),
    savedAt: 100,
  });

  assert.equal(draft.schemaVersion, 3);
  assert.equal(draft.openingPresetRef.presetId, "opening:2");
  assert.equal(draft.openingPresetRef.contentDigest, "sha256:" + "b".repeat(64));
  assert.equal(startingPackageDraftStaleReason(draft, current), null);
  assert.match(
    startingPackageDraftStaleReason(
      draft,
      analysis({
        selectedOpening: selectedOpening({
          contentDigest: "sha256:" + "e".repeat(64),
        }),
      }),
    ),
    /作者开场/u,
  );
});

test("sandbox modules bind to an exact target and become stale with the card", () => {
  const draft = buildStartingPackageDraftRecord({
    gameId: "game-001",
    analysis: analysis(),
    mode: "sandbox",
    target: target(),
    core: core(),
    modules: [{
      moduleId: "party",
      moduleVersion: "1.0.0",
      enabled: true,
      values: {
        members: ["店主"],
      },
    }],
    savedAt: 100,
  });

  assert.equal(draft.target.cardId, "card-001");
  assert.equal(draft.modules[0].moduleId, "party");
  assert.equal(
    draft.provenance.fields["modules.party"].suggestedBy,
    "player",
  );
  assert.equal(startingPackageDraftStaleReason(draft, analysis()), null);
  assert.match(
    startingPackageDraftStaleReason(draft, analysis({
      analysisId: "analysis:next",
      card: { cardId: "card-001", revision: 3 },
    })),
    /变化/,
  );
});

test("unknown modules, provenance paths, and incomplete sandbox targets fail closed", () => {
  const draft = buildStartingPackageDraftRecord({
    gameId: "game-001",
    analysis: analysis(),
    core: core(),
    savedAt: 100,
  });

  assert.throws(
    () => normalizeStartingPackageDraftV2({
      ...draft,
      mode: "sandbox",
    }),
    error => error?.code === "INVALID_STARTING_PACKAGE_TARGET",
  );
  assert.throws(
    () => normalizeStartingPackageDraftV2({
      ...draft,
      provenance: {
        ...draft.provenance,
        fields: {
          ...draft.provenance.fields,
          "core.unknown.value": {
            suggestedBy: "player",
            confirmedBy: "player",
            sourceRefs: [],
            confidence: 1,
          },
        },
      },
    }),
    error => error?.code === "INVALID_STARTING_PACKAGE_PROVENANCE",
  );
  assert.throws(
    () => normalizeStartingPackageDraftV2({
      ...draft,
      modules: [{
        moduleId: "party",
        moduleVersion: "1.0.0",
        enabled: true,
        values: {},
      }],
    }),
    error => error?.code === "INVALID_STARTING_PACKAGE_MODULES",
  );
  assert.throws(
    () => buildStartingPackageDraftRecord({
      gameId: "game-001",
      analysis: analysis(),
      mode: "sandbox",
      target: target(),
      core: core(),
      modules: [{
        moduleId: "party",
        moduleVersion: "1.0.0",
        enabled: true,
        values: {
          note: "<script>alert(1)</script>",
        },
      }],
      savedAt: 100,
    }),
    error => error?.code === "INVALID_STARTING_PACKAGE_MODULE_CONTENT",
  );
});
