import { createHash } from "node:crypto";

import {
  OPENING_DRAFT_SCHEMA_VERSION,
  OPENING_TEXT_MODES,
} from "../storage/opening-session-repository.mjs";

export { OPENING_TEXT_MODES };

const MAX_OPENING_CONTENT = 12000;

function openingDraftError(code, message, cause) {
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
    throw openingDraftError("INVALID_OPENING_DRAFT_VALUES", label + " must be an object");
  }
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length
    || actual.some((key, index) => key !== expected[index])) {
    throw openingDraftError(
      "INVALID_OPENING_DRAFT_VALUES",
      label + " contains missing or unsupported fields",
    );
  }
}

function normalizedText(value, label, limit, { required = false } = {}) {
  if (typeof value !== "string") {
    throw openingDraftError("INVALID_OPENING_DRAFT_VALUES", label + " must be a string");
  }
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if (required && !normalized) {
    throw openingDraftError("INVALID_OPENING_DRAFT_VALUES", label + " is required");
  }
  if (normalized.length > limit) {
    throw openingDraftError(
      "INVALID_OPENING_DRAFT_VALUES",
      label + " exceeds " + limit + " characters",
    );
  }
  return normalized;
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

function openingDraftId(gameId, cardId) {
  return "opening-draft:" + sha256(gameId + "\n" + cardId).slice(7, 31);
}

function sourceOpening(analysis, sourceOpeningId) {
  return analysis.openings.find(opening => opening.openingId === sourceOpeningId) || null;
}

export function normalizeOpeningDraftValues(value) {
  exactKeys(
    value,
    ["mode", "sourceOpeningId", "content"],
    "opening draft values",
  );
  if (!Object.values(OPENING_TEXT_MODES).includes(value.mode)) {
    throw openingDraftError(
      "INVALID_OPENING_DRAFT_MODE",
      "Opening draft mode must be card, rewrite, or custom",
    );
  }
  const sourceOpeningId = value.sourceOpeningId === null
    ? null
    : normalizedText(value.sourceOpeningId, "sourceOpeningId", 160, { required: true });
  if (value.mode === OPENING_TEXT_MODES.CUSTOM && sourceOpeningId !== null) {
    throw openingDraftError(
      "INVALID_OPENING_DRAFT_SOURCE",
      "A custom opening cannot reference a card opening",
    );
  }
  if (value.mode !== OPENING_TEXT_MODES.CUSTOM && sourceOpeningId === null) {
    throw openingDraftError(
      "INVALID_OPENING_DRAFT_SOURCE",
      "Card and rewrite modes require a source opening",
    );
  }
  return {
    mode: value.mode,
    sourceOpeningId,
    content: normalizedText(value.content, "opening content", MAX_OPENING_CONTENT, {
      required: true,
    }),
  };
}

export function buildOpeningDraftRecord({
  gameId,
  cardId,
  existing,
  analysis,
  sceneDraft,
  values,
  savedAt = Date.now(),
} = {}) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw openingDraftError("INVALID_GAME_ID", "A non-empty gameId is required");
  }
  if (typeof cardId !== "string" || !cardId.trim()) {
    throw openingDraftError("INVALID_OPENING_DRAFT_CARD", "A non-empty cardId is required");
  }
  if (!analysis || analysis.card?.cardId !== cardId) {
    throw openingDraftError(
      "OPENING_DRAFT_ANALYSIS_CARD_MISMATCH",
      "Opening draft analysis does not belong to the current card",
    );
  }
  if (!sceneDraft
    || typeof sceneDraft.draftId !== "string"
    || !Number.isSafeInteger(sceneDraft.revision)
    || sceneDraft.revision < 1
    || sceneDraft.cardId !== cardId) {
    throw openingDraftError(
      "OPENING_DRAFT_SCENE_REQUIRED",
      "Opening draft requires the current saved scene draft",
    );
  }
  if (!Number.isSafeInteger(savedAt) || savedAt < 0) {
    throw openingDraftError("INVALID_OPENING_DRAFT_SAVED_AT", "savedAt must be non-negative");
  }

  const normalized = normalizeOpeningDraftValues(values);
  const source = normalized.sourceOpeningId === null
    ? null
    : sourceOpening(analysis, normalized.sourceOpeningId);
  if (normalized.mode !== OPENING_TEXT_MODES.CUSTOM && !source) {
    throw openingDraftError(
      "OPENING_DRAFT_SOURCE_NOT_FOUND",
      "The selected card opening is no longer available",
    );
  }
  if (normalized.mode !== OPENING_TEXT_MODES.CUSTOM) {
    const bound = analysis.selectedOpening;
    if (!bound || normalized.sourceOpeningId !== bound.presetId) {
      throw openingDraftError(
        "OPENING_DRAFT_SOURCE_NOT_BOUND",
        "Card and rewrite openings must use the opening bound in Stage 3",
      );
    }
    if (!source || source.digest !== bound.contentDigest) {
      throw openingDraftError(
        "OPENING_DRAFT_SOURCE_CHANGED",
        "The bound opening content changed; return to Stage 2 and reselect it",
      );
    }
  }
  const content = normalized.mode === OPENING_TEXT_MODES.CARD
    ? normalizedText(source.content, "card opening content", MAX_OPENING_CONTENT, {
        required: true,
      })
    : normalized.content;
  const revision = existing === null || existing === undefined
    ? 1
    : existing.revision + 1;
  return {
    schemaVersion: OPENING_DRAFT_SCHEMA_VERSION,
    draftId: existing?.draftId || openingDraftId(gameId.trim(), cardId),
    revision,
    cardId,
    cardRevision: analysis.card.revision,
    analysisId: analysis.analysisId,
    sourceDigest: sceneDraft.sourceDigest,
    sceneDraftRef: {
      draftId: sceneDraft.draftId,
      revision: sceneDraft.revision,
    },
    mode: normalized.mode,
    sourceOpeningId: source?.openingId ?? null,
    sourceOpeningLabel: source?.label ?? "",
    sourceOpeningDigest: source?.digest ?? null,
    content,
    contentDigest: sha256(content),
    savedAt,
  };
}

export function openingDraftStaleReason(draft, analysis, sceneDraft) {
  if (!draft) return null;
  if (!sceneDraft) {
    return "当前起始包已经不存在，旧开场白需要重新确认。";
  }
  if (draft.cardId !== analysis?.card?.cardId) {
    return "人物卡已经变化，旧开场白不能直接沿用。";
  }
  if (draft.cardRevision !== analysis?.card?.revision) {
    return "人物卡 revision 已变化，旧开场白需要重新核对。";
  }
  if (draft.analysisId !== analysis?.analysisId) {
    return "资料范围或来源内容已变化，旧开场白需要重新核对。";
  }
  if (draft.sceneDraftRef?.draftId !== sceneDraft.draftId
    || draft.sceneDraftRef?.revision !== sceneDraft.revision) {
    return "起始包已经更新，旧开场白需要重新核对。";
  }
  return null;
}
