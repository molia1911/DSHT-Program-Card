import test from "node:test";
import assert from "node:assert/strict";

import {
  buildFrozenOpening,
  buildOpeningReview,
  frozenOpeningStaleReason,
} from "../src/services/opening-review.mjs";
import {
  buildOpeningDraftRecord,
} from "../src/services/opening-draft.mjs";
import {
  buildSceneDraftRecord,
} from "../src/services/opening-scene-draft.mjs";

function analysis(overrides = {}) {
  return {
    analysisId: "analysis:review",
    card: {
      cardId: "cards/review.json",
      revision: 3,
    },
    openings: [{
      openingId: "opening:1",
      label: "卡内主开场",
      content: "清晨，旅店刚刚开门。",
      preview: "清晨，旅店刚刚开门。",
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
          location: "海边旅店",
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
        title: "旅店",
        digest: "sha256:" + "c".repeat(64),
      }],
    },
    capabilityHypothesis: {
      engine: {
        targetKind: "host-narrative",
        initialization: "unsupported",
        extensionVariables: "unsupported",
        reason: "目标引擎尚未证明。",
      },
    },
    ...overrides,
  };
}

function values(overrides = {}) {
  return {
    protagonist: {
      displayName: "林",
      identity: "旅人",
    },
    scene: {
      location: "海边旅店",
      time: "清晨",
      situation: "旅店刚刚开门，旧友即将到来。",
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

function drafts({
  analysisValue = analysis(),
  openingContent = "清晨，旅店刚刚开门。",
} = {}) {
  const sceneDraft = buildSceneDraftRecord({
    gameId: "game:review",
    cardId: analysisValue.card.cardId,
    analysis: analysisValue,
    values: values(),
    savedAt: 100,
  });
  const openingDraft = buildOpeningDraftRecord({
    gameId: "game:review",
    cardId: analysisValue.card.cardId,
    analysis: analysisValue,
    sceneDraft,
    values: {
      mode: "rewrite",
      sourceOpeningId: "opening:1",
      content: openingContent,
    },
    savedAt: 110,
  });
  return { sceneDraft, openingDraft };
}

test("review reports technical blockers without saved drafts", () => {
  const review = buildOpeningReview({
    analysis: analysis(),
    sceneDraft: null,
    openingDraft: null,
    reviewedAt: 100,
  });
  assert.equal(review.canFreeze, false);
  assert.deepEqual(
    review.technical.map(item => item.code).sort(),
    [
      "OPENING_REVIEW_OPENING_DRAFT_REQUIRED",
      "OPENING_REVIEW_SCENE_DRAFT_REQUIRED",
    ],
  );
  assert.throws(
    () => buildFrozenOpening({
      gameId: "game:review",
      analysis: analysis(),
      sceneDraft: null,
      openingDraft: null,
      review,
      frozenAt: 120,
    }),
    error => error?.code === "OPENING_FREEZE_BLOCKED",
  );
});

test("narrative warnings do not block freezing and only one opening is stored", () => {
  const analysisValue = analysis();
  const { sceneDraft, openingDraft } = drafts({
    analysisValue,
    openingContent: "傍晚，旧友站在旅店门外。",
  });
  const review = buildOpeningReview({
    analysis: analysisValue,
    sceneDraft,
    openingDraft,
    reviewedAt: 120,
  });
  assert.equal(review.canFreeze, true);
  assert.ok(review.narrative.some(item =>
    item.code === "OPENING_NARRATIVE_TIME_CONFLICT"));
  assert.ok(review.narrative.some(item =>
    item.code === "OPENING_NARRATIVE_ENGINE_UNPROVEN"));

  const frozen = buildFrozenOpening({
    gameId: "game:review",
    analysis: analysisValue,
    sceneDraft,
    openingDraft,
    review,
    frozenAt: 130,
  });
  assert.equal(frozen.frozenRevision, 1);
  assert.equal(frozen.opening.mode, "rewrite");
  assert.equal(frozen.opening.content, "傍晚，旧友站在旅店门外。");
  assert.match(frozen.snapshotDigest, /^sha256:[0-9a-f]{64}$/);
  assert.equal(Object.hasOwn(frozen, "openings"), false);
});

test("selected opening differences remain narrative warnings", () => {
  const analysisValue = analysis({
    selectedOpening: {
      presetId: "opening:1",
      contentDigest: "sha256:" + "b".repeat(64),
      digest: "sha256:" + "d".repeat(64),
      label: "雨夜初遇",
      kind: "narrative",
      initialBindings: {
        protagonist: {},
        scene: {
          location: "旧巷旅店",
          time: "雨夜",
        },
        cast: [],
        relationships: [],
        confidence: 0.7,
      },
    },
  });
  const { sceneDraft, openingDraft } = drafts({ analysisValue });
  const review = buildOpeningReview({
    analysis: analysisValue,
    sceneDraft,
    openingDraft,
    reviewedAt: 120,
  });

  assert.equal(review.canFreeze, true);
  assert.ok(review.narrative.some(item =>
    item.code === "OPENING_NARRATIVE_SELECTED_LOCATION_DIFFERS"));
  assert.ok(review.narrative.some(item =>
    item.code === "OPENING_NARRATIVE_SELECTED_TIME_DIFFERS"));
});

test("unresolved dynamic opening references do not create false location warnings", () => {
  const dynamicAddress = String.fromCharCode(123, 123)
    + ["ADDRESS", "dynamic01"].join("_")
    + String.fromCharCode(125, 125);
  const analysisValue = analysis({
    selectedOpening: {
      presetId: "opening:1",
      contentDigest: "sha256:" + "b".repeat(64),
      digest: "sha256:" + "d".repeat(64),
      label: "动态地点开场",
      kind: "narrative",
      initialBindings: {
        protagonist: {},
        scene: {
          location: dynamicAddress,
        },
        cast: [],
        relationships: [],
        confidence: 0.7,
      },
    },
  });
  const { sceneDraft, openingDraft } = drafts({ analysisValue });
  const review = buildOpeningReview({
    analysis: analysisValue,
    sceneDraft,
    openingDraft,
    reviewedAt: 120,
  });

  assert.equal(review.narrative.some(item =>
    item.code === "OPENING_NARRATIVE_SELECTED_LOCATION_DIFFERS"), false);
});

test("freeze records only accepted AI candidates that match saved values", () => {
  const analysisValue = analysis();
  const { sceneDraft, openingDraft } = drafts({ analysisValue });
  const review = buildOpeningReview({
    analysis: analysisValue,
    sceneDraft,
    openingDraft,
    reviewedAt: 120,
  });
  const candidateSet = {
    candidates: [{
      candidateId: "candidate:accepted",
      targetSlotId: "scene.time",
      value: "清晨",
      status: "accepted",
    }, {
      candidateId: "candidate:changed",
      targetSlotId: "scene.location",
      value: "另一座城市",
      status: "accepted",
    }, {
      candidateId: "candidate:pending",
      targetSlotId: "scene.situation",
      value: "旅店刚刚开门。",
      status: "pending",
    }],
  };
  const frozen = buildFrozenOpening({
    gameId: "game:review",
    analysis: analysisValue,
    sceneDraft,
    openingDraft,
    review,
    aiCandidateSet: candidateSet,
    frozenAt: 130,
  });
  assert.deepEqual(frozen.usedCandidateIds, ["candidate:accepted"]);
  assert.equal(frozenOpeningStaleReason(frozen, {
    analysis: analysisValue,
    sceneDraft,
    openingDraft,
    aiCandidateSet: candidateSet,
  }), null);

  const changedCandidateSet = structuredClone(candidateSet);
  changedCandidateSet.candidates[0].status = "rejected";
  assert.match(frozenOpeningStaleReason(frozen, {
    analysis: analysisValue,
    sceneDraft,
    openingDraft,
    aiCandidateSet: changedCandidateSet,
  }), /AI 候选/);
});

test("frozen snapshots become stale when drafts or card identity change", () => {
  const analysisValue = analysis();
  const { sceneDraft, openingDraft } = drafts({ analysisValue });
  const review = buildOpeningReview({
    analysis: analysisValue,
    sceneDraft,
    openingDraft,
    reviewedAt: 120,
  });
  const frozen = buildFrozenOpening({
    gameId: "game:review",
    analysis: analysisValue,
    sceneDraft,
    openingDraft,
    review,
    frozenAt: 130,
  });
  const nextScene = buildSceneDraftRecord({
    gameId: "game:review",
    cardId: analysisValue.card.cardId,
    existing: sceneDraft,
    analysis: analysisValue,
    values: values({
      scene: {
        location: "海边旅店 · 二楼",
        time: "清晨",
        situation: "旅店刚刚开门。",
      },
    }),
    savedAt: 140,
  });
  assert.match(frozenOpeningStaleReason(frozen, {
    analysis: analysisValue,
    sceneDraft: nextScene,
    openingDraft,
    aiCandidateSet: null,
  }), /起始包/);

  const changedCard = analysis({
    analysisId: "analysis:changed",
    card: {
      cardId: "cards/review.json",
      revision: 4,
    },
  });
  assert.match(frozenOpeningStaleReason(frozen, {
    analysis: changedCard,
    sceneDraft,
    openingDraft,
    aiCandidateSet: null,
  }), /人物卡或资料范围/);
});
