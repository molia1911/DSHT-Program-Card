import { createHash } from "node:crypto";

import {
  openingDraftStaleReason,
} from "./opening-draft.mjs";
import { narrativeChecks } from "./opening-review.mjs";
import {
  startingPackageDraftStaleReason,
  validateStartingPackageDraftV2,
} from "./starting-package-draft.mjs";
import {
  targetCapabilityStaleReason,
  validateTargetModules,
} from "./target-capability-registry.mjs";

export const STARTING_PACKAGE_REVIEW_SCHEMA_VERSION = 2;
export const FROZEN_STARTING_PACKAGE_SCHEMA_VERSION = 2;

const CORE_HANDOFF_FIELDS = Object.freeze([
  "protagonist.displayName",
  "protagonist.identity",
  "scene.location",
  "scene.time",
  "scene.situation",
  "cast.present",
  "relationships",
]);

const CORE_REQUIRED_HANDOFF_FIELDS = Object.freeze([
  "protagonist.displayName",
  "scene.location",
  "scene.situation",
]);

function packageReviewError(code, message, cause) {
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

function requiredCoreMissing(core) {
  return !core?.protagonist?.displayName?.trim()
    || !core?.scene?.location?.trim()
    || !core?.scene?.situation?.trim();
}

function modulePath(moduleId, fieldPath) {
  return "modules." + moduleId + "." + fieldPath;
}

function handoffDeclaration(capability, modules) {
  const enabledModules = new Map(
    modules
      .filter(module => module.enabled === true)
      .map(module => [module.moduleId, module]),
  );
  const fields = [...CORE_HANDOFF_FIELDS];
  const requiredFields = [...CORE_REQUIRED_HANDOFF_FIELDS];
  for (const module of capability.modules) {
    if (!enabledModules.has(module.moduleId)) continue;
    for (const field of module.fields) {
      const path = modulePath(module.moduleId, field.path);
      fields.push(path);
      if (field.required === true) requiredFields.push(path);
    }
  }
  return {
    fields: [...new Set(fields)],
    requiredFields: [...new Set(requiredFields)],
  };
}

function reviewIdentity(review) {
  return sha256(canonicalJson({
    analysisId: review.analysisId,
    card: review.card,
    startingPackageDraftRef: review.startingPackageDraftRef,
    openingDraftRef: review.openingDraftRef,
    target: review.target,
    modules: review.modules,
    technical: review.technical,
    narrative: review.narrative,
    info: review.info,
  }));
}

export function buildStartingPackageReview({
  analysis,
  startingPackageDraft,
  openingDraft,
  capability = null,
  reviewedAt = Date.now(),
} = {}) {
  if (!isPlainObject(analysis)
    || typeof analysis.analysisId !== "string"
    || !isPlainObject(analysis.card)) {
    throw packageReviewError(
      "STARTING_PACKAGE_REVIEW_ANALYSIS_REQUIRED",
      "Starting package review requires the current analysis",
    );
  }
  if (!Number.isSafeInteger(reviewedAt) || reviewedAt < 0) {
    throw packageReviewError(
      "STARTING_PACKAGE_REVIEW_TIME_INVALID",
      "Starting package review timestamp is invalid",
    );
  }

  const technical = [];
  const narrative = [];
  const info = [];
  let normalizedModules = [];

  if (!startingPackageDraft) {
    technical.push(check(
      "OPENING_REVIEW_STARTING_PACKAGE_REQUIRED",
      "沙盘起始包尚未保存",
      "请先返回 Page 3 保存共同核心和目标卡模块。",
      "scene",
    ));
  } else {
    try {
      validateStartingPackageDraftV2(startingPackageDraft);
    } catch (error) {
      technical.push(check(
        "OPENING_REVIEW_STARTING_PACKAGE_INVALID",
        "沙盘起始包结构无效",
        error.message,
        "scene",
      ));
    }
    const stale = startingPackageDraftStaleReason(
      startingPackageDraft,
      analysis,
    );
    if (stale) {
      technical.push(check(
        "OPENING_REVIEW_STARTING_PACKAGE_STALE",
        "沙盘起始包已经失效",
        stale,
        "scene",
      ));
    }
    if (startingPackageDraft.mode !== "sandbox"
      || !isPlainObject(startingPackageDraft.target)) {
      technical.push(check(
        "OPENING_REVIEW_TARGET_REQUIRED",
        "沙盘目标尚未绑定",
        "沙盘冻结要求目标、变量 Schema 和能力摘要完整。",
        "scene",
      ));
    }
    if (requiredCoreMissing(startingPackageDraft.core)) {
      technical.push(check(
        "OPENING_REVIEW_REQUIRED_FIELDS_MISSING",
        "起始包必填项未完成",
        "玩家称呼、开场地点和开局情境必须填写。",
        "scene",
      ));
    }
    if (!capability) {
      technical.push(check(
        "OPENING_REVIEW_TARGET_UNAVAILABLE",
        "当前目标能力不可用",
        "无法重新解析当前卡的变量 Schema，不能冻结沙盘模块。",
        "scene",
      ));
    } else {
      const targetStale = targetCapabilityStaleReason(
        startingPackageDraft.target,
        capability,
      );
      if (targetStale) {
        technical.push(check(
          "OPENING_REVIEW_TARGET_STALE",
          "目标绑定已经变化",
          targetStale,
          "scene",
        ));
      }
      try {
        const validated = validateTargetModules({
          capability,
          modules: startingPackageDraft.modules,
          allowIncomplete: false,
        });
        normalizedModules = validated.modules;
      } catch (error) {
        technical.push(check(
          "OPENING_REVIEW_MODULES_INVALID",
          "目标卡模块不完整或不适配",
          error.message,
          "scene",
        ));
      }
    }
  }

  if (!openingDraft) {
    technical.push(check(
      "OPENING_REVIEW_OPENING_DRAFT_REQUIRED",
      "最终开场白尚未保存",
      "请先返回 Page 4 选择一个原开场、改写或自定义开场。",
      "opening",
    ));
  } else if (startingPackageDraft) {
    const stale = openingDraftStaleReason(
      openingDraft,
      analysis,
      startingPackageDraft,
    );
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
      || openingDraft.sourceDigest
        !== startingPackageDraft.provenance.sourceDigest) {
      technical.push(check(
        "OPENING_REVIEW_OPENING_IDENTITY_MISMATCH",
        "开场白与当前分析不匹配",
        "请重新读取开场白并再次保存。",
        "opening",
      ));
    }
  }

  if (startingPackageDraft && openingDraft) {
    narrative.push(...narrativeChecks({
      sceneDraft: { values: startingPackageDraft.core },
      openingDraft,
      analysis,
    }));
  }

  if (startingPackageDraft) {
    info.push(check(
      "OPENING_REVIEW_TARGET_BINDING",
      "目标自动绑定",
      startingPackageDraft.target
        ? startingPackageDraft.target.engineFamily
          + " / " + startingPackageDraft.target.gameMode
          + " / " + startingPackageDraft.target.variableSchemaId
        : "目标尚未绑定。",
      "review",
    ));
    info.push(check(
      "OPENING_REVIEW_MODULE_COUNT",
      "目标卡模块",
      startingPackageDraft.modules.length + " 个模块，"
        + startingPackageDraft.modules
          .filter(module => module.enabled === true).length
        + " 个已启用。",
      "scene",
    ));
  }

  const review = {
    schemaVersion: STARTING_PACKAGE_REVIEW_SCHEMA_VERSION,
    reviewId: "",
    reviewedAt,
    analysisId: analysis.analysisId,
    card: {
      cardId: analysis.card.cardId,
      revision: analysis.card.revision,
    },
    startingPackageDraftRef: startingPackageDraft
      ? {
          draftId: startingPackageDraft.draftId,
          revision: startingPackageDraft.revision,
        }
      : null,
    openingDraftRef: openingDraft
      ? {
          draftId: openingDraft.draftId,
          revision: openingDraft.revision,
        }
      : null,
    target: startingPackageDraft?.target ?? null,
    modules: normalizedModules.map(module => ({
      moduleId: module.moduleId,
      moduleVersion: module.moduleVersion,
      enabled: module.enabled,
    })),
    technical,
    narrative,
    info,
    canFreeze: technical.length === 0,
    summary: technical.length === 0
      ? narrative.length === 0
        ? "技术检查通过，可以冻结沙盘起始包。"
        : "技术检查通过；有 " + narrative.length
          + " 条叙事提示，不阻止冻结。"
      : "还有 " + technical.length + " 个技术问题需要修复。",
  };
  review.reviewId = "starting-package-review:"
    + reviewIdentity(review).slice(7, 31);
  return review;
}

export function buildFrozenStartingPackage({
  gameId,
  analysis,
  startingPackageDraft,
  openingDraft,
  capability,
  review,
  existing = null,
  frozenAt = Date.now(),
} = {}) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw packageReviewError(
      "STARTING_PACKAGE_FREEZE_GAME_REQUIRED",
      "Starting package freeze requires a non-empty gameId",
    );
  }
  if (!review
    || review.canFreeze !== true
    || !Array.isArray(review.technical)
    || review.technical.length > 0) {
    throw packageReviewError(
      "STARTING_PACKAGE_FREEZE_BLOCKED",
      "Starting package freeze requires a review without technical blockers",
    );
  }
  if (!startingPackageDraft || !openingDraft || !capability) {
    throw packageReviewError(
      "STARTING_PACKAGE_FREEZE_DRAFT_REQUIRED",
      "Starting package freeze requires the package draft, opening draft and target capability",
    );
  }
  const validated = validateTargetModules({
    capability,
    modules: startingPackageDraft.modules,
    allowIncomplete: false,
  });
  const targetStale = targetCapabilityStaleReason(
    startingPackageDraft.target,
    capability,
  );
  if (targetStale) {
    throw packageReviewError("STARTING_PACKAGE_FREEZE_TARGET_STALE", targetStale);
  }
  if (!Number.isSafeInteger(frozenAt) || frozenAt < 0) {
    throw packageReviewError(
      "STARTING_PACKAGE_FREEZE_TIME_INVALID",
      "Starting package frozenAt is invalid",
    );
  }
  const frozenRevision = existing?.frozenRevision
    ? existing.frozenRevision + 1
    : 1;
  const handoff = handoffDeclaration(capability, validated.modules);
  const payload = {
    schemaVersion: FROZEN_STARTING_PACKAGE_SCHEMA_VERSION,
    gameId: gameId.trim(),
    frozenRevision,
    card: {
      cardId: analysis.card.cardId,
      revision: analysis.card.revision,
    },
    analysisId: analysis.analysisId,
    sourceDigest: startingPackageDraft.provenance.sourceDigest,
    startingPackage: {
      draftId: startingPackageDraft.draftId,
      revision: startingPackageDraft.revision,
    },
    target: structuredClone(startingPackageDraft.target),
    core: structuredClone(startingPackageDraft.core),
    modules: structuredClone(validated.modules),
    provenance: structuredClone(startingPackageDraft.provenance),
    opening: {
      draftId: openingDraft.draftId,
      revision: openingDraft.revision,
      mode: openingDraft.mode,
      sourceOpeningId: openingDraft.sourceOpeningId,
      content: openingDraft.content,
      contentDigest: openingDraft.contentDigest,
    },
    handoff,
    usedCandidateIds: [],
    sources: startingPackageDraft.provenance.sourceRefs.map(source => ({
      sourceId: source.sourceId,
      kind: source.kind,
      name: source.name,
      entryCount: source.entryCount,
    })),
    entries: startingPackageDraft.provenance.entryRefs.map(entry => ({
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
    frozenOpeningId: "frozen-starting-package:" + sha256(
      canonicalJson([gameId.trim(), snapshotDigest, frozenRevision]),
    ).slice(7, 31),
    snapshotDigest,
    frozenAt,
  };
  validateFrozenStartingPackage(frozenOpening, { gameId, analysis });
  return frozenOpening;
}

export function validateFrozenStartingPackage(value, {
  gameId,
  analysis,
} = {}) {
  if (value === null) return true;
  if (!isPlainObject(value)
    || value.schemaVersion !== FROZEN_STARTING_PACKAGE_SCHEMA_VERSION) {
    throw packageReviewError(
      "STARTING_PACKAGE_FROZEN_INVALID",
      "Frozen starting package must use schema version 2",
    );
  }
  const keys = [
    "schemaVersion",
    "frozenOpeningId",
    "gameId",
    "frozenRevision",
    "card",
    "analysisId",
    "sourceDigest",
    "startingPackage",
    "target",
    "core",
    "modules",
    "provenance",
    "opening",
    "handoff",
    "usedCandidateIds",
    "sources",
    "entries",
    "checks",
    "snapshotDigest",
    "frozenAt",
  ].sort();
  if (canonicalJson(Object.keys(value).sort()) !== canonicalJson(keys)
    || (gameId !== undefined && value.gameId !== gameId)
    || (analysis !== undefined
      && (value.analysisId !== analysis.analysisId
        || value.card.cardId !== analysis.card.cardId
        || value.card.revision !== analysis.card.revision))
    || !Number.isSafeInteger(value.frozenRevision)
    || value.frozenRevision < 1
    || !Number.isSafeInteger(value.frozenAt)
    || value.frozenAt < 0
    || !isPlainObject(value.card)
    || !isPlainObject(value.startingPackage)
    || !isPlainObject(value.target)
    || !isPlainObject(value.core)
    || !Array.isArray(value.modules)
    || !isPlainObject(value.provenance)
    || !isPlainObject(value.opening)
    || !isPlainObject(value.handoff)
    || !Array.isArray(value.handoff.fields)
    || !Array.isArray(value.handoff.requiredFields)
    || !Array.isArray(value.usedCandidateIds)
    || !Array.isArray(value.sources)
    || !Array.isArray(value.entries)
    || !isPlainObject(value.checks)
    || typeof value.snapshotDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(value.snapshotDigest)) {
    throw packageReviewError(
      "STARTING_PACKAGE_FROZEN_INVALID",
      "Frozen starting package metadata is invalid",
    );
  }
  if (typeof value.opening.contentDigest !== "string"
    || value.opening.contentDigest !== "sha256:"
      + createHash("sha256")
        .update(String(value.opening.content || ""), "utf8")
        .digest("hex")) {
    throw packageReviewError(
      "STARTING_PACKAGE_FROZEN_INVALID",
      "Frozen opening content digest is invalid",
    );
  }
  const {
    frozenOpeningId,
    snapshotDigest,
    frozenAt,
    ...payload
  } = value;
  if (frozenOpeningId !== "frozen-starting-package:" + sha256(
    canonicalJson([value.gameId, snapshotDigest, value.frozenRevision]),
  ).slice(7, 31)
    || snapshotDigest !== sha256(canonicalJson(payload))) {
    throw packageReviewError(
      "STARTING_PACKAGE_FROZEN_INVALID",
      "Frozen starting package digest is invalid",
    );
  }
  return true;
}

export function frozenStartingPackageStaleReason(frozenOpening, {
  analysis,
  startingPackageDraft,
  openingDraft,
  capability = null,
} = {}) {
  if (!frozenOpening) return null;
  if (frozenOpening.schemaVersion !== FROZEN_STARTING_PACKAGE_SCHEMA_VERSION) {
    return "冻结快照不是沙盘 v2 格式。";
  }
  if (!isPlainObject(analysis)
    || frozenOpening.analysisId !== analysis.analysisId
    || frozenOpening.card.cardId !== analysis.card?.cardId
    || frozenOpening.card.revision !== analysis.card?.revision) {
    return "人物卡或资料范围已经变化，旧冻结快照需要重新审核。";
  }
  if (!startingPackageDraft
    || frozenOpening.startingPackage.draftId !== startingPackageDraft.draftId
    || frozenOpening.startingPackage.revision !== startingPackageDraft.revision) {
    return "沙盘起始包已经更新，旧冻结快照不能直接交接。";
  }
  if (!openingDraft
    || frozenOpening.opening.draftId !== openingDraft.draftId
    || frozenOpening.opening.revision !== openingDraft.revision) {
    return "最终开场白已经更新，旧冻结快照不能直接交接。";
  }
  if (frozenOpening.sourceDigest
    !== startingPackageDraft.provenance?.sourceDigest) {
    return "来源内容已经变化，旧冻结快照需要重新审核。";
  }
  if (canonicalJson(frozenOpening.target)
    !== canonicalJson(startingPackageDraft.target)) {
    return "目标绑定已经变化，旧冻结快照需要重新审核。";
  }
  if (capability) {
    const stale = targetCapabilityStaleReason(
      frozenOpening.target,
      capability,
    );
    if (stale) return stale;
  }
  return null;
}
