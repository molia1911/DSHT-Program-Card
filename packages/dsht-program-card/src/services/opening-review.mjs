import { createHash } from "node:crypto";

import {
  openingDraftStaleReason,
} from "./opening-draft.mjs";
import {
  sceneDraftSourceDigest,
  sceneDraftStaleReason,
} from "./opening-scene-draft.mjs";

export const OPENING_REVIEW_SCHEMA_VERSION = 1;
export const FROZEN_OPENING_SCHEMA_VERSION = 1;

const TIME_BUCKETS = Object.freeze([
  {
    id: "dawn",
    terms: ["凌晨", "黎明", "清晨", "早晨", "天亮", "dawn", "morning"],
  },
  {
    id: "noon",
    terms: ["上午", "中午", "正午", "午后", "下午", "noon", "afternoon"],
  },
  {
    id: "evening",
    terms: ["傍晚", "黄昏", "晚上", "夜晚", "深夜", "午夜", "evening", "night", "midnight"],
  },
]);

function reviewError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function canonicalJson(value) {
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalJson).join(",") + "]";
  }
  if (isPlainObject(value)) {
    return "{" + Object.keys(value)
      .sort()
      .map(key => JSON.stringify(key) + ":" + canonicalJson(value[key]))
      .join(",") + "}";
  }
  return JSON.stringify(value);
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

function check(code, title, message, page) {
  return { code, title, message, page };
}

function requiredValueMissing(values) {
  return !values?.protagonist?.displayName?.trim()
    || !values?.scene?.location?.trim()
    || !values?.scene?.situation?.trim();
}

function timeBucket(text) {
  const value = String(text || "").toLowerCase();
  if (!value) return null;
  return TIME_BUCKETS.find(bucket =>
    bucket.terms.some(term => value.includes(term)))?.id || null;
}

function isUnresolvedDynamicReference(value) {
  return /^\s*\{\{[\s\S]{1,160}\}\}\s*$/u.test(String(value || ""));
}

export function narrativeChecks({ sceneDraft, openingDraft, analysis }) {
  const checks = [];
  const selectedOpening = analysis?.selectedOpening || null;
  const sceneTime = sceneDraft?.values?.scene?.time || "";
  const openingText = openingDraft?.content || "";
  const selectedLocation = selectedOpening?.initialBindings?.scene?.location || "";
  const sceneLocation = sceneDraft?.values?.scene?.location || "";
  if (selectedLocation
    && sceneLocation
    && !isUnresolvedDynamicReference(selectedLocation)
    && selectedLocation.toLocaleLowerCase("zh-Hans-CN")
      !== sceneLocation.toLocaleLowerCase("zh-Hans-CN")) {
    checks.push(check(
      "OPENING_NARRATIVE_SELECTED_LOCATION_DIFFERS",
      "起始包地点与作者开场不同",
      "作者开场写的是「" + selectedLocation + "」，当前起始包是「"
        + sceneLocation + "」。这可以是有意的改写，不会阻止冻结。",
      "scene",
    ));
  }
  const selectedTime = selectedOpening?.initialBindings?.scene?.time || "";
  if (selectedTime
    && sceneTime
    && !isUnresolvedDynamicReference(selectedTime)
    && selectedTime.toLocaleLowerCase("zh-Hans-CN")
      !== sceneTime.toLocaleLowerCase("zh-Hans-CN")) {
    checks.push(check(
      "OPENING_NARRATIVE_SELECTED_TIME_DIFFERS",
      "起始包时间与作者开场不同",
      "作者开场写的是「" + selectedTime + "」，当前起始包是「"
        + sceneTime + "」。这不会阻止冻结，但请确认是否有意改写。",
      "scene",
    ));
  }
  const sceneBucket = timeBucket(sceneTime);
  const openingBucket = timeBucket(openingText);
  if (sceneBucket && openingBucket && sceneBucket !== openingBucket) {
    checks.push(check(
      "OPENING_NARRATIVE_TIME_CONFLICT",
      "时间提示不完全一致",
      "起始包写的是「" + sceneTime + "」，开场白中出现了另一种时间氛围。"
        + "这不会阻止冻结；你可以保留原文，或返回修改。",
      "opening",
    ));
  }
  const cast = sceneDraft?.values?.cast?.present || [];
  if (cast.length > 0 && openingText) {
    const missing = cast.filter(person =>
      !openingText.toLocaleLowerCase("zh-Hans-CN")
        .includes(String(person).toLocaleLowerCase("zh-Hans-CN")));
    if (missing.length > 0) {
      checks.push(check(
        "OPENING_NARRATIVE_CAST_NOT_MENTIONED",
        "在场人物未在开场白出现",
        "起始包中的 " + missing.slice(0, 3).join("、")
          + " 没有被开场白直接提到。若这是有意留白，可以继续冻结。",
        "opening",
      ));
    }
  }
  const castNames = new Set(cast.map(person => String(person)));
  const orphanRelationships = (sceneDraft?.values?.relationships || [])
    .filter(relation => castNames.size > 0 && !castNames.has(String(relation.person)));
  if (orphanRelationships.length > 0) {
    checks.push(check(
      "OPENING_NARRATIVE_RELATIONSHIP_OUTSIDE_CAST",
      "关系人物不在开场名单",
      orphanRelationships.slice(0, 3).map(item => item.person).join("、")
        + " 有关系记录，但没有列在开场在场人物中。",
      "scene",
    ));
  }
  const engineKind = analysis?.capabilityHypothesis?.engine?.targetKind;
  if (engineKind !== "dshcard-game-mode") {
    checks.push(check(
      "OPENING_NARRATIVE_ENGINE_UNPROVEN",
      "目标引擎尚未证明",
      "当前分析没有确认目标 `.dshcard` GameMode 的初始化入口。"
        + "冻结仍可完成，但 Page 6 不能在缺少适配器时伪造接收成功。",
      "review",
    ));
  }
  return checks;
}

function currentSceneValue(sceneDraft, slotId) {
  const values = sceneDraft?.values;
  if (!values) return undefined;
  if (slotId === "protagonist.identity") return values.protagonist.identity;
  if (slotId === "scene.location") return values.scene.location;
  if (slotId === "scene.time") return values.scene.time;
  if (slotId === "scene.situation") return values.scene.situation;
  if (slotId === "cast.present") return values.cast.present;
  if (slotId === "relationships") return values.relationships;
  return undefined;
}

export function acceptedOpeningAiCandidateIds({
  candidateSet,
  sceneDraft,
} = {}) {
  if (!candidateSet || !Array.isArray(candidateSet.candidates) || !sceneDraft) return [];
  return candidateSet.candidates
    .filter(candidate => candidate.status === "accepted"
      && canonicalJson(currentSceneValue(sceneDraft, candidate.targetSlotId))
        === canonicalJson(candidate.value))
    .map(candidate => candidate.candidateId);
}

export function buildOpeningReview({
  analysis,
  sceneDraft,
  openingDraft,
  aiCandidateSet = null,
  reviewedAt = Date.now(),
} = {}) {
  if (!isPlainObject(analysis)
    || typeof analysis.analysisId !== "string"
    || !isPlainObject(analysis.card)) {
    throw reviewError("OPENING_REVIEW_ANALYSIS_REQUIRED", "Opening review requires the current analysis");
  }
  if (!Number.isSafeInteger(reviewedAt) || reviewedAt < 0) {
    throw reviewError("OPENING_REVIEW_TIME_INVALID", "Opening review timestamp is invalid");
  }
  const technical = [];
  const narrative = [];
  const info = [];

  if (!sceneDraft) {
    technical.push(check(
      "OPENING_REVIEW_SCENE_DRAFT_REQUIRED",
      "起始包尚未保存",
      "请先返回 Page 3 保存人物、地点和情境。",
      "scene",
    ));
  } else {
    const stale = sceneDraftStaleReason(sceneDraft, analysis);
    if (stale) {
      technical.push(check(
        "OPENING_REVIEW_SCENE_DRAFT_STALE",
        "起始包已经失效",
        stale,
        "scene",
      ));
    }
    if (sceneDraft.cardId !== analysis.card.cardId
      || sceneDraft.cardRevision !== analysis.card.revision) {
      technical.push(check(
        "OPENING_REVIEW_SCENE_CARD_MISMATCH",
        "起始包不属于当前人物卡版本",
        "人物卡已经变化，请返回 Page 2 重新检测并保存起始包。",
        "scene",
      ));
    }
    if (sceneDraft.analysisId !== analysis.analysisId
      || sceneDraft.sourceDigest !== sceneDraftSourceDigest(analysis)) {
      technical.push(check(
        "OPENING_REVIEW_SCENE_SOURCE_MISMATCH",
        "起始包引用的资料已经变化",
        "请重新确认检索范围并保存最新起始包。",
        "scene",
      ));
    }
    if (requiredValueMissing(sceneDraft.values)) {
      technical.push(check(
        "OPENING_REVIEW_REQUIRED_FIELDS_MISSING",
        "起始包必填项未完成",
        "玩家称呼、开场地点和开局情境必须填写。",
        "scene",
      ));
    }
  }

  if (!openingDraft) {
    technical.push(check(
      "OPENING_REVIEW_OPENING_DRAFT_REQUIRED",
      "最终开场白尚未保存",
      "请先返回 Page 4 选择一个原开场、改写或自定义开场。",
      "opening",
    ));
  } else if (sceneDraft) {
    const stale = openingDraftStaleReason(openingDraft, analysis, sceneDraft);
    if (stale) {
      technical.push(check(
        "OPENING_REVIEW_OPENING_DRAFT_STALE",
        "开场白已经失效",
        stale,
        "opening",
      ));
    }
    if (openingDraft.analysisId !== analysis.analysisId
      || openingDraft.cardId !== analysis.card.cardId
      || openingDraft.cardRevision !== analysis.card.revision
      || openingDraft.sourceDigest !== sceneDraftSourceDigest(analysis)) {
      technical.push(check(
        "OPENING_REVIEW_OPENING_IDENTITY_MISMATCH",
        "开场白与当前分析不匹配",
        "请重新读取开场白并再次保存。",
        "opening",
      ));
    }
    if (openingDraft.mode !== "custom") {
      const selected = analysis.selectedOpening;
      if (!selected
        || openingDraft.sourceOpeningId !== selected.presetId
        || openingDraft.sourceOpeningDigest !== selected.contentDigest) {
        technical.push(check(
          "OPENING_REVIEW_TEXT_SOURCE_MISMATCH",
          "最终开场白不是本局绑定的作者开场",
          "Page 2 绑定的开场与 Page 4 使用的来源不一致。请返回 Page 2 重选，"
            + "或在 Page 4 明确改为完全自定义。",
          "opening",
        ));
      }
      if (openingDraft.mode === "card"
        && selected
        && openingDraft.contentDigest !== selected.contentDigest) {
        technical.push(check(
          "OPENING_REVIEW_TEXT_CONTENT_MISMATCH",
          "原开场正文与绑定内容不一致",
          "沿用原开场时必须使用 Page 2 绑定的正文；如已改写，请切换为改写或自定义。",
          "opening",
        ));
      }
    }
  }

  if (sceneDraft && openingDraft) {
    narrative.push(...narrativeChecks({
      sceneDraft,
      openingDraft,
      analysis,
    }));
  }

  if (aiCandidateSet) {
    const accepted = aiCandidateSet.candidates.filter(candidate =>
      candidate.status === "accepted");
    const rejected = aiCandidateSet.candidates.filter(candidate =>
      candidate.status === "rejected");
    info.push(check(
      "OPENING_REVIEW_AI_CANDIDATES",
      "AI 残差候选",
      accepted.length + " 个已接受，"
        + rejected.length + " 个已拒绝，"
        + (aiCandidateSet.candidates.length - accepted.length - rejected.length)
        + " 个仍未处理。未接受候选不会进入冻结。",
      "scene",
    ));
  }

  if (analysis.capabilityHypothesis?.engine?.initialization
    && analysis.capabilityHypothesis.engine.initialization !== "unsupported") {
    info.push(check(
      "OPENING_REVIEW_ENGINE_CAPABILITY",
      "目标引擎能力提示",
      analysis.capabilityHypothesis.engine.reason
        || "目标引擎初始化仍需要在 Page 6 显式适配和读回。",
      "review",
    ));
  }

  const review = {
    schemaVersion: OPENING_REVIEW_SCHEMA_VERSION,
    reviewId: "",
    reviewedAt,
    analysisId: analysis.analysisId,
    card: {
      cardId: analysis.card.cardId,
      revision: analysis.card.revision,
    },
    sceneDraftRef: sceneDraft
      ? { draftId: sceneDraft.draftId, revision: sceneDraft.revision }
      : null,
    openingDraftRef: openingDraft
      ? { draftId: openingDraft.draftId, revision: openingDraft.revision }
      : null,
    technical,
    narrative,
    info,
    canFreeze: technical.length === 0,
    summary: technical.length === 0
      ? narrative.length === 0
        ? "技术检查通过，可以冻结。"
        : "技术检查通过；有 " + narrative.length + " 条叙事提示，不阻止冻结。"
      : "还有 " + technical.length + " 个技术问题需要修复。",
  };
  review.reviewId = "opening-review:" + sha256(canonicalJson({
    analysisId: review.analysisId,
    card: review.card,
    sceneDraftRef: review.sceneDraftRef,
    openingDraftRef: review.openingDraftRef,
    technical: review.technical,
    narrative: review.narrative,
    info: review.info,
  })).slice(7, 31);
  return review;
}

export function buildFrozenOpening({
  gameId,
  analysis,
  sceneDraft,
  openingDraft,
  review,
  aiCandidateSet = null,
  existing = null,
  frozenAt = Date.now(),
} = {}) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw reviewError("OPENING_FREEZE_GAME_REQUIRED", "Opening freeze requires a non-empty gameId");
  }
  if (!review
    || review.canFreeze !== true
    || !Array.isArray(review.technical)
    || review.technical.length > 0) {
    throw reviewError(
      "OPENING_FREEZE_BLOCKED",
      "Opening freeze requires a review without technical blockers",
    );
  }
  if (!sceneDraft || !openingDraft) {
    throw reviewError(
      "OPENING_FREEZE_DRAFT_REQUIRED",
      "Opening freeze requires the saved scene and opening drafts",
    );
  }
  if (!Number.isSafeInteger(frozenAt) || frozenAt < 0) {
    throw reviewError("OPENING_FREEZE_TIME_INVALID", "Opening frozenAt is invalid");
  }
  const frozenRevision = existing?.frozenRevision
    ? existing.frozenRevision + 1
    : 1;
  const usedCandidateIds = acceptedOpeningAiCandidateIds({
    candidateSet: aiCandidateSet,
    sceneDraft,
  });
  const payload = {
    schemaVersion: FROZEN_OPENING_SCHEMA_VERSION,
    gameId: gameId.trim(),
    frozenRevision,
    card: {
      cardId: analysis.card.cardId,
      revision: analysis.card.revision,
    },
    analysisId: analysis.analysisId,
    sourceDigest: sceneDraft.sourceDigest,
    scene: {
      draftId: sceneDraft.draftId,
      revision: sceneDraft.revision,
      values: structuredClone(sceneDraft.values),
      origins: structuredClone(sceneDraft.origins),
    },
    opening: {
      draftId: openingDraft.draftId,
      revision: openingDraft.revision,
      mode: openingDraft.mode,
      sourceOpeningId: openingDraft.sourceOpeningId,
      content: openingDraft.content,
      contentDigest: openingDraft.contentDigest,
    },
    usedCandidateIds,
    sources: sceneDraft.sourceRefs.map(source => ({
      sourceId: source.sourceId,
      kind: source.kind,
      name: source.name,
      entryCount: source.entryCount,
    })),
    entries: sceneDraft.entryRefs.map(entry => ({
      sourceId: entry.sourceId,
      entryId: entry.entryId,
      digest: entry.digest,
      title: entry.title,
    })),
    checks: {
      technical: review.technical.map(item => item.code),
      narrative: review.narrative.map(item => item.code),
      info: review.info.map(item => item.code),
    },
  };
  const snapshotDigest = sha256(canonicalJson(payload));
  const frozenOpening = {
    ...payload,
    frozenOpeningId: "frozen-opening:" + sha256(
      canonicalJson([gameId.trim(), snapshotDigest, frozenRevision]),
    ).slice(7, 31),
    snapshotDigest,
    frozenAt,
  };
  validateFrozenOpening(frozenOpening, { gameId, analysis });
  return frozenOpening;
}

export function validateFrozenOpening(value, { gameId, analysis } = {}) {
  if (value === null) return true;
  if (!isPlainObject(value)) {
    throw reviewError("OPENING_FROZEN_INVALID", "Frozen opening must be an object or null");
  }
  const keys = [
    "schemaVersion",
    "frozenOpeningId",
    "gameId",
    "frozenRevision",
    "card",
    "analysisId",
    "sourceDigest",
    "scene",
    "opening",
    "usedCandidateIds",
    "sources",
    "entries",
    "checks",
    "snapshotDigest",
    "frozenAt",
  ].sort();
  if (canonicalJson(Object.keys(value).sort()) !== canonicalJson(keys)
    || value.schemaVersion !== FROZEN_OPENING_SCHEMA_VERSION
    || (gameId !== undefined && value.gameId !== gameId)
    || (analysis !== undefined
      && (value.analysisId !== analysis.analysisId
        || value.card.cardId !== analysis.card.cardId
        || value.card.revision !== analysis.card.revision))
    || !Number.isSafeInteger(value.frozenRevision)
    || value.frozenRevision < 1
    || !Number.isSafeInteger(value.frozenAt)
    || value.frozenAt < 0
    || typeof value.frozenOpeningId !== "string"
    || !value.frozenOpeningId
    || typeof value.sourceDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(value.sourceDigest)
    || typeof value.snapshotDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(value.snapshotDigest)
    || !Array.isArray(value.usedCandidateIds)
    || value.usedCandidateIds.length > 12
    || !Array.isArray(value.sources)
    || value.sources.length > 6
    || !Array.isArray(value.entries)
    || value.entries.length > 8
    || !isPlainObject(value.checks)
    || !Array.isArray(value.checks.technical)
    || !Array.isArray(value.checks.narrative)
    || !Array.isArray(value.checks.info)) {
    throw reviewError("OPENING_FROZEN_INVALID", "Frozen opening metadata is invalid");
  }
  return true;
}

export function frozenOpeningStaleReason(frozenOpening, {
  analysis,
  sceneDraft,
  openingDraft,
  aiCandidateSet = null,
} = {}) {
  if (!frozenOpening) return null;
  if (!isPlainObject(analysis)
    || frozenOpening.analysisId !== analysis.analysisId
    || frozenOpening.card.cardId !== analysis.card?.cardId
    || frozenOpening.card.revision !== analysis.card?.revision) {
    return "人物卡或资料范围已经变化，旧冻结快照需要重新审核。";
  }
  if (!sceneDraft
    || frozenOpening.scene.draftId !== sceneDraft.draftId
    || frozenOpening.scene.revision !== sceneDraft.revision) {
    return "起始包已经更新，旧冻结快照不能直接交接。";
  }
  if (!openingDraft
    || frozenOpening.opening.draftId !== openingDraft.draftId
    || frozenOpening.opening.revision !== openingDraft.revision) {
    return "最终开场白已经更新，旧冻结快照不能直接交接。";
  }
  if (frozenOpening.sourceDigest !== sceneDraftSourceDigest(analysis)) {
    return "来源内容已经变化，旧冻结快照需要重新审核。";
  }
  const acceptedCandidateIds = acceptedOpeningAiCandidateIds({
    candidateSet: aiCandidateSet,
    sceneDraft,
  });
  if (canonicalJson(frozenOpening.usedCandidateIds)
    !== canonicalJson(acceptedCandidateIds)) {
    return "AI 候选的接受状态已经变化，旧冻结快照需要重新审核。";
  }
  return null;
}
