import { createHash } from "node:crypto";

import { SCENE_DRAFT_SCHEMA_VERSION } from "../storage/opening-session-repository.mjs";
import {
  openingPresetRefFromAnalysis,
  openingPresetRefMatchesAnalysis,
} from "./opening-selection.mjs";

function draftError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function exactKeys(value, keys, label) {
  if (!isPlainObject(value)) {
    throw draftError("INVALID_SCENE_DRAFT_VALUES", label + " must be an object");
  }
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length
    || actual.some((key, index) => key !== expected[index])) {
    throw draftError(
      "INVALID_SCENE_DRAFT_VALUES",
      label + " contains missing or unsupported fields",
    );
  }
}

function boundedText(value, label, limit, { required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw draftError("INVALID_SCENE_DRAFT_VALUES", label + " is required");
    return "";
  }
  if (typeof value !== "string") {
    throw draftError("INVALID_SCENE_DRAFT_VALUES", label + " must be a string");
  }
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if (required && !normalized) {
    throw draftError("INVALID_SCENE_DRAFT_VALUES", label + " is required");
  }
  if (normalized.length > limit) {
    throw draftError(
      "INVALID_SCENE_DRAFT_VALUES",
      label + " exceeds " + limit + " characters",
    );
  }
  return normalized;
}

function textList(value, label, limit, itemLimit, itemLabel) {
  if (!Array.isArray(value) || value.length > limit) {
    throw draftError(
      "INVALID_SCENE_DRAFT_VALUES",
      label + " must be an array with at most " + limit + " items",
    );
  }
  return value.map((item, index) =>
    boundedText(item, itemLabel + " " + (index + 1), itemLimit, { required: true }),
  );
}

function normalizeRelationships(value) {
  if (!Array.isArray(value) || value.length > 12) {
    throw draftError(
      "INVALID_SCENE_DRAFT_VALUES",
      "relationships must be an array with at most 12 items",
    );
  }
  return value.map((relationship, index) => {
    exactKeys(
      relationship,
      ["person", "relation"],
      "relationship " + (index + 1),
    );
    return {
      person: boundedText(
        relationship.person,
        "relationship person " + (index + 1),
        120,
        { required: true },
      ),
      relation: boundedText(
        relationship.relation,
        "relationship description " + (index + 1),
        240,
        { required: true },
      ),
    };
  });
}

export function normalizeSceneDraftValues(value) {
  exactKeys(
    value,
    ["protagonist", "scene", "cast", "relationships"],
    "scene draft values",
  );
  exactKeys(
    value.protagonist,
    ["displayName", "identity"],
    "protagonist values",
  );
  exactKeys(value.scene, ["location", "time", "situation"], "scene values");
  exactKeys(value.cast, ["present"], "cast values");
  return {
    protagonist: {
      displayName: boundedText(
        value.protagonist.displayName,
        "protagonist display name",
        120,
      ),
      identity: boundedText(
        value.protagonist.identity,
        "protagonist identity",
        240,
      ),
    },
    scene: {
      location: boundedText(value.scene.location, "scene location", 240),
      time: boundedText(value.scene.time, "scene time", 160),
      situation: boundedText(value.scene.situation, "scene situation", 600),
    },
    cast: {
      present: textList(value.cast.present, "cast.present", 12, 120, "present character"),
    },
    relationships: normalizeRelationships(value.relationships),
  };
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

export function sceneDraftSourceDigest(analysis) {
  return sha256(JSON.stringify({
    analysisId: analysis.analysisId,
    cardId: analysis.card.cardId,
    cardRevision: analysis.card.revision,
    openingPresetRef: openingPresetRefFromAnalysis(analysis),
    sources: analysis.sourceScope.selectedSources
      .map(source => source.sourceId)
      .sort(),
    entries: analysis.sourceScope.selectedEntries
      .map(entry => [entry.sourceId, entry.entryId, entry.digest])
      .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right))),
  }));
}

function sceneDraftId(gameId, cardId) {
  return "scene-draft:" + sha256(gameId + "\n" + cardId).slice(7, 31);
}

function originsFor(values) {
  return {
    "protagonist.displayName": values.protagonist.displayName
      ? "player"
      : "derived",
    "protagonist.identity": values.protagonist.identity ? "player" : "derived",
    "scene.location": values.scene.location ? "player" : "derived",
    "scene.time": values.scene.time ? "player" : "derived",
    "scene.situation": values.scene.situation ? "player" : "derived",
    "cast.present": values.cast.present.length ? "player" : "derived",
    relationships: values.relationships.length ? "player" : "derived",
  };
}

export function buildSceneDraftRecord({
  gameId,
  cardId,
  existing,
  analysis,
  values,
  savedAt = Date.now(),
} = {}) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw draftError("INVALID_GAME_ID", "A non-empty gameId is required");
  }
  if (typeof cardId !== "string" || !cardId.trim()) {
    throw draftError("INVALID_SCENE_DRAFT_CARD", "A non-empty cardId is required");
  }
  if (!analysis || analysis.card?.cardId !== cardId) {
    throw draftError(
      "SCENE_DRAFT_ANALYSIS_CARD_MISMATCH",
      "Scene draft analysis does not belong to the current card",
    );
  }
  if (!Number.isSafeInteger(savedAt) || savedAt < 0) {
    throw draftError("INVALID_SCENE_DRAFT_SAVED_AT", "savedAt must be non-negative");
  }
  const normalized = normalizeSceneDraftValues(values);
  const revision = existing === null || existing === undefined
    ? 1
    : existing.revision + 1;
  return {
    schemaVersion: SCENE_DRAFT_SCHEMA_VERSION,
    draftId: existing?.draftId || sceneDraftId(gameId.trim(), cardId),
    revision,
    mode: "scene",
    cardId,
    cardRevision: analysis.card.revision,
    analysisId: analysis.analysisId,
    sourceDigest: sceneDraftSourceDigest(analysis),
    openingPresetRef: openingPresetRefFromAnalysis(analysis),
    sourceRefs: analysis.sourceScope.selectedSources.map(source => ({
      sourceId: source.sourceId,
      kind: source.kind,
      name: source.name,
      entryCount: source.entryCount,
    })),
    entryRefs: analysis.sourceScope.selectedEntries.map(entry => ({
      sourceId: entry.sourceId,
      entryId: entry.entryId,
      digest: entry.digest,
      title: entry.title,
    })),
    values: normalized,
    origins: originsFor(normalized),
    savedAt,
  };
}

export function sceneDraftStaleReason(draft, analysis) {
  if (!draft || !analysis) return null;
  if (draft.cardId !== analysis.card.cardId) {
    return "人物卡已经变化，旧草稿不能直接沿用。";
  }
  if (draft.cardRevision !== analysis.card.revision) {
    return "人物卡 revision 已变化，旧草稿需要重新核对。";
  }
  if (draft.openingPresetRef !== undefined
    && !openingPresetRefMatchesAnalysis(
      draft.openingPresetRef ?? null,
      analysis,
    )) {
    return "本局选中的作者开场已经变化，旧草稿需要重新核对。";
  }
  if (draft.analysisId !== analysis.analysisId
    || draft.sourceDigest !== sceneDraftSourceDigest(analysis)) {
    return "资料范围或来源内容已变化，旧草稿需要重新核对。";
  }
  return null;
}

