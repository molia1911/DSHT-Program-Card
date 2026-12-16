import test from "node:test";
import assert from "node:assert/strict";

import {
  buildFrozenStartingPackage,
  buildStartingPackageReview,
  frozenStartingPackageStaleReason,
} from "../src/services/opening-package-review.mjs";
import {
  buildOpeningDraftRecord,
} from "../src/services/opening-draft.mjs";
import {
  buildStartingPackageDraftRecord,
} from "../src/services/starting-package-draft.mjs";
import {
  buildTargetBinding,
  createTargetCapabilityRegistry,
} from "../src/services/target-capability-registry.mjs";

const SOURCE_DIGEST = "sha256:" + "a".repeat(64);

function analysis(overrides = {}) {
  return {
    analysisId: "analysis:package-review",
    card: {
      cardId: "card-package",
      revision: 2,
    },
    openings: [{
      openingId: "opening:1",
      label: "卡内主开场",
      content: "清晨，旧港刚刚醒来。",
      preview: "清晨，旧港刚刚醒来。",
      digest: "sha256:" + "b".repeat(64),
    }],
    selectedOpening: {
      presetId: "opening:1",
      contentDigest: "sha256:" + "b".repeat(64),
      digest: "sha256:" + "d".repeat(64),
      label: "卡内主开场",
      kind: "narrative",
      initialBindings: {
        protagonist: {},
        scene: {
          location: "旧港",
          time: "清晨",
        },
        cast: [],
        relationships: [],
        confidence: 0.8,
      },
    },
    sourceScope: {
      selectedSources: [{
        sourceId: "source:card",
        kind: "card",
        name: "当前卡世界书",
        entryCount: 2,
      }],
      selectedEntries: [{
        sourceId: "source:card",
        entryId: "entry:1",
        title: "旧港",
        digest: "sha256:" + "c".repeat(64),
      }],
    },
    slotCandidates: [],
    capabilityHypothesis: {
      engine: {
        targetKind: "dshcard-game-mode",
        initialization: "partial",
        extensionVariables: "supported",
        reason: "测试目标能力。",
      },
    },
    ...overrides,
  };
}

function core() {
  return {
    protagonist: {
      displayName: "林",
      identity: "船员",
    },
    scene: {
      location: "旧港码头",
      time: "清晨",
      situation: "货船刚刚靠岸。",
    },
    cast: {
      present: ["阿岚"],
    },
    relationships: [{
      person: "阿岚",
      relation: "旧友",
    }],
  };
}

function capability() {
  return {
    adapterId: "package-adapter",
    adapterVersion: "1.0.0",
    engineFamily: "tavern:program-card",
    engineVersion: "1.0.0",
    gameMode: "life-sim",
    variableSchemaId: "package.variables",
    variableSchemaVersion: "1.0.0",
    capabilityDigest: "sha256:" + "d".repeat(64),
    modules: [{
      moduleId: "party",
      moduleVersion: "1.0.0",
      required: true,
      targetKind: "extension",
      fields: [{
        path: "members",
        type: "array",
        required: true,
        maxItems: 12,
      }, {
        path: "note",
        type: "string",
        required: false,
        maxLength: 120,
      }],
      readbackFields: ["members"],
    }],
    target: {
      cardId: "card-package",
      cardRevision: 2,
      engineFamily: "tavern:program-card",
      engineVersion: "1.0.0",
      gameMode: "life-sim",
      variableSchemaId: "package.variables",
      variableSchemaVersion: "1.0.0",
      adapterId: "package-adapter",
      adapterVersion: "1.0.0",
      capabilityDigest: "sha256:" + "d".repeat(64),
    },
  };
}

function fixture() {
  const analysisValue = analysis();
  const selected = capability();
  const packageDraft = buildStartingPackageDraftRecord({
    gameId: "game:package",
    analysis: analysisValue,
    mode: "sandbox",
    target: selected.target,
    core: core(),
    modules: [{
      moduleId: "party",
      moduleVersion: "1.0.0",
      enabled: true,
      values: {
        members: ["阿岚", "小周"],
        note: "旧港临时队伍",
      },
    }],
    savedAt: 100,
  });
  const openingBase = {
    draftId: packageDraft.draftId,
    revision: packageDraft.revision,
    cardId: analysisValue.card.cardId,
    cardRevision: analysisValue.card.revision,
    analysisId: analysisValue.analysisId,
    sourceDigest: packageDraft.provenance.sourceDigest,
    values: packageDraft.core,
  };
  const openingDraft = buildOpeningDraftRecord({
    gameId: "game:package",
    cardId: analysisValue.card.cardId,
    existing: null,
    analysis: analysisValue,
    sceneDraft: openingBase,
    values: {
      mode: "rewrite",
      sourceOpeningId: "opening:1",
      content: "清晨，旧港刚刚醒来，阿岚站在码头等你。",
    },
    savedAt: 110,
  });
  return {
    analysisValue,
    capability: selected,
    packageDraft,
    openingDraft,
  };
}

test("sandbox review validates target modules and freezes a v2 snapshot", () => {
  const data = fixture();
  const review = buildStartingPackageReview({
    analysis: data.analysisValue,
    startingPackageDraft: data.packageDraft,
    openingDraft: data.openingDraft,
    capability: data.capability,
    reviewedAt: 120,
  });
  assert.equal(review.canFreeze, true);
  assert.equal(review.target.adapterId, "package-adapter");
  assert.equal(review.modules[0].moduleId, "party");
  assert.equal(review.technical.length, 0);

  const frozen = buildFrozenStartingPackage({
    gameId: "game:package",
    analysis: data.analysisValue,
    startingPackageDraft: data.packageDraft,
    openingDraft: data.openingDraft,
    capability: data.capability,
    review,
    frozenAt: 130,
  });
  assert.equal(frozen.schemaVersion, 2);
  assert.equal(frozen.target.adapterId, "package-adapter");
  assert.equal(frozen.modules[0].values.members[0], "阿岚");
  assert.ok(frozen.handoff.fields.includes("modules.party.members"));
  assert.ok(frozen.handoff.requiredFields.includes("modules.party.members"));
  assert.match(frozen.snapshotDigest, /^sha256:[0-9a-f]{64}$/);
  assert.equal(frozenStartingPackageStaleReason(frozen, {
    analysis: data.analysisValue,
    startingPackageDraft: data.packageDraft,
    openingDraft: data.openingDraft,
    capability: data.capability,
  }), null);
});

test("sandbox review blocks missing required modules and stale targets", () => {
  const data = fixture();
  const missing = structuredClone(data.packageDraft);
  missing.modules[0].values = {};
  const review = buildStartingPackageReview({
    analysis: data.analysisValue,
    startingPackageDraft: missing,
    openingDraft: data.openingDraft,
    capability: data.capability,
    reviewedAt: 120,
  });
  assert.equal(review.canFreeze, false);
  assert.ok(review.technical.some(item =>
    item.code === "OPENING_REVIEW_MODULES_INVALID"));

  const changedCapability = structuredClone(data.capability);
  changedCapability.capabilityDigest = "sha256:" + "e".repeat(64);
  changedCapability.target.capabilityDigest = changedCapability.capabilityDigest;
  const staleReview = buildStartingPackageReview({
    analysis: data.analysisValue,
    startingPackageDraft: data.packageDraft,
    openingDraft: data.openingDraft,
    capability: changedCapability,
    reviewedAt: 120,
  });
  assert.equal(staleReview.canFreeze, false);
  assert.ok(staleReview.technical.some(item =>
    item.code === "OPENING_REVIEW_TARGET_STALE"));
});

test("frozen starting packages become stale when the package or opening changes", () => {
  const data = fixture();
  const review = buildStartingPackageReview({
    analysis: data.analysisValue,
    startingPackageDraft: data.packageDraft,
    openingDraft: data.openingDraft,
    capability: data.capability,
    reviewedAt: 120,
  });
  const frozen = buildFrozenStartingPackage({
    gameId: "game:package",
    analysis: data.analysisValue,
    startingPackageDraft: data.packageDraft,
    openingDraft: data.openingDraft,
    capability: data.capability,
    review,
    frozenAt: 130,
  });
  const nextPackage = buildStartingPackageDraftRecord({
    gameId: "game:package",
    analysis: data.analysisValue,
    existing: data.packageDraft,
    mode: "sandbox",
    target: data.capability.target,
    core: core(),
    modules: data.packageDraft.modules,
    savedAt: 140,
  });
  assert.match(frozenStartingPackageStaleReason(frozen, {
    analysis: data.analysisValue,
    startingPackageDraft: nextPackage,
    openingDraft: data.openingDraft,
    capability: data.capability,
  }), /沙盘起始包/);
});

test("target capability registry produces the exact package target", () => {
  const registry = createTargetCapabilityRegistry({
    descriptors: [{
      schemaVersion: 1,
      adapterId: "package-adapter",
      adapterVersion: "1.0.0",
      contractVersion: 1,
      engineFamily: "tavern:program-card",
      engineVersion: "1.0.0",
      gameMode: "life-sim",
      variableSchemas: [{
        variableSchemaId: "package.variables",
        variableSchemaVersion: "1.0.0",
        cardIds: ["card-package"],
        modules: capability().modules,
      }],
    }],
  });
  const selected = registry.resolve({ analysis: analysis() }).selected;
  assert.deepEqual(
    buildTargetBinding({ analysis: analysis(), capability: selected }),
    selected.target,
  );
});
