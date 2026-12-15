import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";

import {
  validateOpeningAiCandidateSet,
} from "../services/opening-ai-candidates.mjs";
import {
  validateOpeningHandoffReceipt,
  validateStartingPackageHandoffReceipt,
} from "../services/opening-engine-handoff.mjs";
import {
  validateFrozenStartingPackage,
} from "../services/opening-package-review.mjs";
import {
  STARTING_PACKAGE_DRAFT_SCHEMA_VERSION,
  mapSceneDraftV1ToStartingPackageV2,
  validateStartingPackageDraftV2,
} from "../services/starting-package-draft.mjs";
import {
  validateOpeningPresetRef,
} from "../services/opening-selection.mjs";

export const STORAGE_SCHEMA_VERSION = 1;
export const OPENING_DECISION_SCHEMA_VERSION = 1;
export const SCENE_DRAFT_SCHEMA_VERSION = 2;
export const LEGACY_SCENE_DRAFT_SCHEMA_VERSION = 1;
export const OPENING_DRAFT_SCHEMA_VERSION = 1;
export const UNLINK_REMINDER_SCHEMA_VERSION = 1;
export const DEFAULT_OPENING_DATA_MAX_BYTES = 224 * 1024;
export { STARTING_PACKAGE_DRAFT_SCHEMA_VERSION };

export const OPENING_DECISION_MODES = Object.freeze({
  NATIVE: "native",
  SCENE: "scene",
  SANDBOX: "sandbox",
});

export const OPENING_TEXT_MODES = Object.freeze({
  CARD: "card",
  REWRITE: "rewrite",
  CUSTOM: "custom",
});

const OPENING_DECISION_STATUSES = Object.freeze({
  [OPENING_DECISION_MODES.NATIVE]: "native-opt-out",
  [OPENING_DECISION_MODES.SCENE]: "draft",
  [OPENING_DECISION_MODES.SANDBOX]: "draft",
});

const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function repositoryError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function cloneJsonValue(value) {
  return structuredClone(value);
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertJsonValue(value, path = "$", active = new WeakSet()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw repositoryError("INVALID_JSON_DATA", "Non-finite number at " + path);
    }
    return;
  }
  if (typeof value !== "object") {
    throw repositoryError("INVALID_JSON_DATA", "Unsupported JSON value at " + path);
  }
  if (active.has(value)) {
    throw repositoryError("INVALID_JSON_DATA", "Circular value at " + path);
  }

  active.add(value);
  try {
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) {
        if (!hasOwn(value, index)) {
          throw repositoryError("INVALID_JSON_DATA", "Sparse array at " + path);
        }
        assertJsonValue(value[index], path + "[" + index + "]", active);
      }
      const extraKeys = Reflect.ownKeys(value).filter(
        key => key !== "length" && !(typeof key === "string" && /^(0|[1-9][0-9]*)$/.test(key) && Number(key) < value.length)
      );
      if (extraKeys.length) {
        throw repositoryError("INVALID_JSON_DATA", "Non-index array properties at " + path);
      }
      return;
    }

    if (!isPlainObject(value)) {
      throw repositoryError("INVALID_JSON_DATA", "Non-plain object at " + path);
    }
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== "string") {
        throw repositoryError("INVALID_JSON_DATA", "Symbol object key at " + path);
      }
      assertJsonValue(value[key], path + "." + key, active);
    }
  } finally {
    active.delete(value);
  }
}

function serializedByteLength(value) {
  assertJsonValue(value);
  let serialized;
  try {
    serialized = JSON.stringify(value);
  } catch (cause) {
    throw repositoryError("INVALID_JSON_DATA", "JSON serialization failed", cause);
  }
  if (typeof serialized !== "string") {
    throw repositoryError("INVALID_JSON_DATA", "Value did not serialize to JSON");
  }
  return Buffer.byteLength(serialized, "utf8");
}

export function createEmptyOpeningSessionEnvelope() {
  return {
    storageSchemaVersion: STORAGE_SCHEMA_VERSION,
    repositoryRevision: 0,
    resolvedRevisionCounter: 0,
    openingDecision: null,
    sceneDraft: null,
    startingPackageDraft: null,
    openingDraft: null,
    aiCandidateSet: null,
    frozenOpening: null,
    openingHandoff: null,
    unlinkReminder: null,
    openingSession: null,
    draft: null,
    resolvedSnapshot: null,
  };
}

function validateBoundedString(value, label, maxLength, { required = true } = {}) {
  if (typeof value !== "string"
    || (required && !value.trim())
    || value.length > maxLength) {
    throw repositoryError("INVALID_SCENE_DRAFT", label + " is invalid");
  }
}

function validateSceneDraft(draft) {
  if (draft === null) return;
  if (!isPlainObject(draft)) {
    throw repositoryError("INVALID_SCENE_DRAFT", "Scene draft must be an object or null");
  }
  const expectedKeys = [
    "schemaVersion",
    "draftId",
    "revision",
    "mode",
    "cardId",
    "cardRevision",
    "analysisId",
    "sourceDigest",
    "sourceRefs",
    "entryRefs",
    "values",
    "origins",
    "savedAt",
  ].sort();
  if (draft.schemaVersion === SCENE_DRAFT_SCHEMA_VERSION) {
    expectedKeys.push("openingPresetRef");
    expectedKeys.sort();
  }
  if (!isDeepStrictEqual(Object.keys(draft).sort(), expectedKeys)) {
    throw repositoryError("INVALID_SCENE_DRAFT", "Scene draft contains missing or unsupported fields");
  }
  if (![LEGACY_SCENE_DRAFT_SCHEMA_VERSION, SCENE_DRAFT_SCHEMA_VERSION]
    .includes(draft.schemaVersion)) {
    throw repositoryError("UNSUPPORTED_SCENE_DRAFT_SCHEMA", "Unsupported scene draft schema version");
  }
  if (draft.schemaVersion === SCENE_DRAFT_SCHEMA_VERSION) {
    validateOpeningPresetRef(draft.openingPresetRef ?? null);
  }
  validateBoundedString(draft.draftId, "Scene draft ID", 128);
  if (!Number.isSafeInteger(draft.revision) || draft.revision < 1) {
    throw repositoryError("INVALID_SCENE_DRAFT_REVISION", "Scene draft revision is invalid");
  }
  if (draft.mode !== OPENING_DECISION_MODES.SCENE) {
    throw repositoryError("INVALID_SCENE_DRAFT_MODE", "Scene draft mode must be scene");
  }
  validateBoundedString(draft.cardId, "Scene draft card ID", 512);
  if (!Number.isSafeInteger(draft.cardRevision) || draft.cardRevision < 0) {
    throw repositoryError("INVALID_SCENE_DRAFT_CARD_REVISION", "Scene draft card revision is invalid");
  }
  validateBoundedString(draft.analysisId, "Scene draft analysis ID", 160);
  if (typeof draft.sourceDigest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(draft.sourceDigest)) {
    throw repositoryError("INVALID_SCENE_DRAFT_DIGEST", "Scene draft source digest must be SHA-256");
  }
  if (!Array.isArray(draft.sourceRefs) || draft.sourceRefs.length > 6) {
    throw repositoryError("INVALID_SCENE_DRAFT_SOURCES", "Scene draft source references are invalid");
  }
  for (const source of draft.sourceRefs) {
    if (!isPlainObject(source)
      || !isDeepStrictEqual(Object.keys(source).sort(), ["entryCount", "kind", "name", "sourceId"])) {
      throw repositoryError("INVALID_SCENE_DRAFT_SOURCES", "Scene draft source reference fields are invalid");
    }
    validateBoundedString(source.sourceId, "Scene draft source ID", 160);
    validateBoundedString(source.name, "Scene draft source name", 160);
    if (!["card", "standalone"].includes(source.kind)
      || !Number.isSafeInteger(source.entryCount)
      || source.entryCount < 0) {
      throw repositoryError("INVALID_SCENE_DRAFT_SOURCES", "Scene draft source metadata is invalid");
    }
  }
  if (!Array.isArray(draft.entryRefs) || draft.entryRefs.length > 8) {
    throw repositoryError("INVALID_SCENE_DRAFT_ENTRIES", "Scene draft entry references are invalid");
  }
  for (const entry of draft.entryRefs) {
    if (!isPlainObject(entry)
      || !isDeepStrictEqual(Object.keys(entry).sort(), ["digest", "entryId", "sourceId", "title"])) {
      throw repositoryError("INVALID_SCENE_DRAFT_ENTRIES", "Scene draft entry reference fields are invalid");
    }
    validateBoundedString(entry.sourceId, "Scene draft entry source ID", 160);
    validateBoundedString(entry.entryId, "Scene draft entry ID", 160);
    validateBoundedString(entry.title, "Scene draft entry title", 140);
    if (typeof entry.digest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(entry.digest)) {
      throw repositoryError("INVALID_SCENE_DRAFT_ENTRIES", "Scene draft entry digest must be SHA-256");
    }
  }

  const values = draft.values;
  if (!isPlainObject(values)
    || !isDeepStrictEqual(Object.keys(values).sort(), [
      "cast",
      "protagonist",
      "relationships",
      "scene",
    ])) {
    throw repositoryError("INVALID_SCENE_DRAFT_VALUES", "Scene draft values are invalid");
  }
  if (!isPlainObject(values.protagonist)
    || !isDeepStrictEqual(Object.keys(values.protagonist).sort(), ["displayName", "identity"])) {
    throw repositoryError("INVALID_SCENE_DRAFT_VALUES", "Scene draft protagonist values are invalid");
  }
  validateBoundedString(values.protagonist.displayName, "Protagonist display name", 120, { required: false });
  validateBoundedString(values.protagonist.identity, "Protagonist identity", 240, { required: false });
  if (!isPlainObject(values.scene)
    || !isDeepStrictEqual(Object.keys(values.scene).sort(), ["location", "situation", "time"])) {
    throw repositoryError("INVALID_SCENE_DRAFT_VALUES", "Scene draft scene values are invalid");
  }
  validateBoundedString(values.scene.location, "Scene location", 240, { required: false });
  validateBoundedString(values.scene.time, "Scene time", 160, { required: false });
  validateBoundedString(values.scene.situation, "Scene situation", 600, { required: false });
  if (!isPlainObject(values.cast)
    || !isDeepStrictEqual(Object.keys(values.cast), ["present"])
    || !Array.isArray(values.cast.present)
    || values.cast.present.length > 12) {
    throw repositoryError("INVALID_SCENE_DRAFT_VALUES", "Scene draft cast values are invalid");
  }
  for (const person of values.cast.present) {
    validateBoundedString(person, "Present character", 120);
  }
  if (!Array.isArray(values.relationships) || values.relationships.length > 12) {
    throw repositoryError("INVALID_SCENE_DRAFT_VALUES", "Scene draft relationships are invalid");
  }
  for (const relationship of values.relationships) {
    if (!isPlainObject(relationship)
      || !isDeepStrictEqual(Object.keys(relationship).sort(), ["person", "relation"])) {
      throw repositoryError("INVALID_SCENE_DRAFT_VALUES", "Scene draft relationship fields are invalid");
    }
    validateBoundedString(relationship.person, "Relationship person", 120);
    validateBoundedString(relationship.relation, "Relationship description", 240);
  }

  const originKeys = [
    "protagonist.displayName",
    "protagonist.identity",
    "scene.location",
    "scene.time",
    "scene.situation",
    "cast.present",
    "relationships",
  ].sort();
  if (!isPlainObject(draft.origins)
    || !isDeepStrictEqual(Object.keys(draft.origins).sort(), originKeys)) {
    throw repositoryError("INVALID_SCENE_DRAFT_ORIGINS", "Scene draft value origins are invalid");
  }
  for (const origin of Object.values(draft.origins)) {
    if (!["player", "card", "worldbook", "derived", "ai-confirmed", "preset", "random"].includes(origin)) {
      throw repositoryError("INVALID_SCENE_DRAFT_ORIGINS", "Scene draft value origin is unsupported");
    }
  }
  if (!Number.isSafeInteger(draft.savedAt) || draft.savedAt < 0) {
    throw repositoryError("INVALID_SCENE_DRAFT_SAVED_AT", "Scene draft savedAt is invalid");
  }
}

function validateOpeningString(value, label, maxLength, { required = true } = {}) {
  if (typeof value !== "string"
    || (required && !value.trim())
    || value.length > maxLength) {
    throw repositoryError("INVALID_OPENING_DRAFT", label + " is invalid");
  }
}

function validateOpeningDraft(draft) {
  if (draft === null) return;
  if (!isPlainObject(draft)) {
    throw repositoryError("INVALID_OPENING_DRAFT", "Opening draft must be an object or null");
  }
  const expectedKeys = [
    "schemaVersion",
    "draftId",
    "revision",
    "cardId",
    "cardRevision",
    "analysisId",
    "sourceDigest",
    "sceneDraftRef",
    "mode",
    "sourceOpeningId",
    "sourceOpeningLabel",
    "sourceOpeningDigest",
    "content",
    "contentDigest",
    "savedAt",
  ].sort();
  if (!isDeepStrictEqual(Object.keys(draft).sort(), expectedKeys)) {
    throw repositoryError("INVALID_OPENING_DRAFT", "Opening draft contains missing or unsupported fields");
  }
  if (draft.schemaVersion !== OPENING_DRAFT_SCHEMA_VERSION) {
    throw repositoryError(
      "UNSUPPORTED_OPENING_DRAFT_SCHEMA",
      "Unsupported opening draft schema version",
    );
  }
  validateOpeningString(draft.draftId, "Opening draft ID", 128);
  if (!Number.isSafeInteger(draft.revision) || draft.revision < 1) {
    throw repositoryError("INVALID_OPENING_DRAFT_REVISION", "Opening draft revision is invalid");
  }
  validateOpeningString(draft.cardId, "Opening draft card ID", 512);
  if (!Number.isSafeInteger(draft.cardRevision) || draft.cardRevision < 0) {
    throw repositoryError(
      "INVALID_OPENING_DRAFT_CARD_REVISION",
      "Opening draft card revision is invalid",
    );
  }
  validateOpeningString(draft.analysisId, "Opening draft analysis ID", 160);
  if (typeof draft.sourceDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(draft.sourceDigest)) {
    throw repositoryError(
      "INVALID_OPENING_DRAFT_DIGEST",
      "Opening draft source digest must be SHA-256",
    );
  }
  if (!isPlainObject(draft.sceneDraftRef)
    || !isDeepStrictEqual(Object.keys(draft.sceneDraftRef).sort(), [
      "draftId",
      "revision",
    ])) {
    throw repositoryError(
      "INVALID_OPENING_DRAFT_SCENE_REF",
      "Opening draft scene reference is invalid",
    );
  }
  validateOpeningString(
    draft.sceneDraftRef.draftId,
    "Opening draft scene ID",
    128,
  );
  if (!Number.isSafeInteger(draft.sceneDraftRef.revision)
    || draft.sceneDraftRef.revision < 1) {
    throw repositoryError(
      "INVALID_OPENING_DRAFT_SCENE_REF",
      "Opening draft scene revision is invalid",
    );
  }
  if (!Object.values(OPENING_TEXT_MODES).includes(draft.mode)) {
    throw repositoryError(
      "INVALID_OPENING_DRAFT_MODE",
      "Opening draft mode must be card, rewrite, or custom",
    );
  }
  if (draft.mode === OPENING_TEXT_MODES.CUSTOM) {
    if (draft.sourceOpeningId !== null
      || draft.sourceOpeningLabel !== ""
      || draft.sourceOpeningDigest !== null) {
      throw repositoryError(
        "INVALID_OPENING_DRAFT_SOURCE",
        "A custom opening cannot reference a card opening",
      );
    }
  } else {
    validateOpeningString(
      draft.sourceOpeningId,
      "Opening source opening ID",
      160,
    );
    validateOpeningString(
      draft.sourceOpeningLabel,
      "Opening source label",
      160,
    );
    if (typeof draft.sourceOpeningDigest !== "string"
      || !/^sha256:[0-9a-f]{64}$/.test(draft.sourceOpeningDigest)) {
      throw repositoryError(
        "INVALID_OPENING_DRAFT_SOURCE",
        "Opening source digest must be SHA-256",
      );
    }
  }
  validateOpeningString(draft.content, "Opening content", 12000);
  if (typeof draft.contentDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(draft.contentDigest)) {
    throw repositoryError(
      "INVALID_OPENING_DRAFT_CONTENT_DIGEST",
      "Opening content digest must be SHA-256",
    );
  }
  const actualContentDigest = "sha256:"
    + createHash("sha256").update(draft.content, "utf8").digest("hex");
  if (draft.contentDigest !== actualContentDigest) {
    throw repositoryError(
      "INVALID_OPENING_DRAFT_CONTENT_DIGEST",
      "Opening content digest does not match its content",
    );
  }
  if (!Number.isSafeInteger(draft.savedAt) || draft.savedAt < 0) {
    throw repositoryError(
      "INVALID_OPENING_DRAFT_SAVED_AT",
      "Opening draft savedAt is invalid",
    );
  }
}

function validateOpeningDecision(decision) {
  if (decision === null) return;
  if (!isPlainObject(decision)) {
    throw repositoryError("INVALID_OPENING_DECISION", "Opening decision must be an object or null");
  }
  const expectedKeys = [
    "schemaVersion",
    "mode",
    "status",
    "cardId",
    "cardRevision",
  ];
  if (!isDeepStrictEqual(Object.keys(decision).sort(), [...expectedKeys].sort())) {
    throw repositoryError("INVALID_OPENING_DECISION", "Opening decision contains missing or unsupported fields");
  }
  if (decision.schemaVersion !== OPENING_DECISION_SCHEMA_VERSION) {
    throw repositoryError("UNSUPPORTED_OPENING_DECISION_SCHEMA", "Unsupported opening decision schema version");
  }
  if (!Object.hasOwn(OPENING_DECISION_STATUSES, decision.mode)) {
    throw repositoryError("INVALID_OPENING_DECISION_MODE", "Opening decision mode is invalid");
  }
  if (decision.status !== OPENING_DECISION_STATUSES[decision.mode]) {
    throw repositoryError("INVALID_OPENING_DECISION_STATUS", "Opening decision status does not match its mode");
  }
  if (typeof decision.cardId !== "string"
    || !decision.cardId.trim()
    || decision.cardId.length > 512) {
    throw repositoryError("INVALID_OPENING_DECISION_CARD", "Opening decision cardId is invalid");
  }
  if (!(typeof decision.cardRevision === "string" && decision.cardRevision.trim())
    && !(Number.isSafeInteger(decision.cardRevision) && decision.cardRevision >= 0)) {
    throw repositoryError("INVALID_OPENING_DECISION_REVISION", "Opening decision card revision is invalid");
  }
}

function validateUnlinkReminder(reminder) {
  if (reminder === null) return;
  if (!isPlainObject(reminder)) {
    throw repositoryError(
      "INVALID_UNLINK_REMINDER",
      "Unlink reminder must be an object or null",
    );
  }
  const expectedKeys = [
    "schemaVersion",
    "cardId",
    "cardName",
    "phase",
    "createdAt",
    "dismissedAt",
  ].sort();
  if (!isDeepStrictEqual(Object.keys(reminder).sort(), expectedKeys)) {
    throw repositoryError(
      "INVALID_UNLINK_REMINDER",
      "Unlink reminder contains missing or unsupported fields",
    );
  }
  if (reminder.schemaVersion !== UNLINK_REMINDER_SCHEMA_VERSION) {
    throw repositoryError(
      "UNSUPPORTED_UNLINK_REMINDER_SCHEMA",
      "Unsupported unlink reminder schema version",
    );
  }
  validateBoundedString(reminder.cardId, "Unlink reminder card ID", 512);
  validateBoundedString(reminder.cardName, "Unlink reminder card name", 160);
  if (!["none", "draft", "frozen", "running"].includes(reminder.phase)) {
    throw repositoryError(
      "INVALID_UNLINK_REMINDER_PHASE",
      "Unlink reminder phase is invalid",
    );
  }
  if (!Number.isSafeInteger(reminder.createdAt) || reminder.createdAt < 0) {
    throw repositoryError(
      "INVALID_UNLINK_REMINDER_TIME",
      "Unlink reminder createdAt is invalid",
    );
  }
  if (reminder.dismissedAt !== null
    && (!Number.isSafeInteger(reminder.dismissedAt)
      || reminder.dismissedAt < reminder.createdAt)) {
    throw repositoryError(
      "INVALID_UNLINK_REMINDER_TIME",
      "Unlink reminder dismissedAt is invalid",
    );
  }
}

function validateFrozenOpeningRecord(frozenOpening, gameId = undefined) {
  if (frozenOpening === null) return;
  if (!isPlainObject(frozenOpening)) {
    throw repositoryError(
      "INVALID_FROZEN_OPENING",
      "Frozen opening must be an object or null",
    );
  }
  if (frozenOpening.schemaVersion === 2) {
    validateFrozenStartingPackage(frozenOpening, { gameId });
    return;
  }
  const expectedKeys = [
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
  if (!isDeepStrictEqual(Object.keys(frozenOpening).sort(), expectedKeys)) {
    throw repositoryError(
      "INVALID_FROZEN_OPENING",
      "Frozen opening contains missing or unsupported fields",
    );
  }
  if (frozenOpening.schemaVersion !== 1
    || (gameId !== undefined && frozenOpening.gameId !== gameId)
    || !Number.isSafeInteger(frozenOpening.frozenRevision)
    || frozenOpening.frozenRevision < 1
    || !Number.isSafeInteger(frozenOpening.frozenAt)
    || frozenOpening.frozenAt < 0) {
    throw repositoryError("INVALID_FROZEN_OPENING", "Frozen opening identity is invalid");
  }
  validateBoundedString(frozenOpening.frozenOpeningId, "Frozen opening ID", 160);
  validateBoundedString(frozenOpening.analysisId, "Frozen opening analysis ID", 160);
  if (!isPlainObject(frozenOpening.card)
    || !isDeepStrictEqual(Object.keys(frozenOpening.card).sort(), ["cardId", "revision"])) {
    throw repositoryError("INVALID_FROZEN_OPENING", "Frozen opening card identity is invalid");
  }
  validateBoundedString(frozenOpening.card.cardId, "Frozen opening card ID", 512);
  if (!Number.isSafeInteger(frozenOpening.card.revision)
    || frozenOpening.card.revision < 0) {
    throw repositoryError("INVALID_FROZEN_OPENING", "Frozen opening card revision is invalid");
  }
  for (const digestName of ["sourceDigest", "snapshotDigest"]) {
    const digest = frozenOpening[digestName];
    if (typeof digest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(digest)) {
      throw repositoryError(
        "INVALID_FROZEN_OPENING",
        "Frozen opening " + digestName + " must be SHA-256",
      );
    }
  }
  if (!isPlainObject(frozenOpening.scene)
    || !isDeepStrictEqual(Object.keys(frozenOpening.scene).sort(), [
      "draftId",
      "origins",
      "revision",
      "values",
    ])) {
    throw repositoryError("INVALID_FROZEN_OPENING", "Frozen opening scene is invalid");
  }
  validateBoundedString(frozenOpening.scene.draftId, "Frozen opening scene ID", 128);
  if (!Number.isSafeInteger(frozenOpening.scene.revision)
    || frozenOpening.scene.revision < 1
    || !isPlainObject(frozenOpening.scene.values)
    || !isPlainObject(frozenOpening.scene.origins)) {
    throw repositoryError("INVALID_FROZEN_OPENING", "Frozen opening scene is invalid");
  }
  if (!isPlainObject(frozenOpening.opening)
    || !isDeepStrictEqual(Object.keys(frozenOpening.opening).sort(), [
      "content",
      "contentDigest",
      "draftId",
      "mode",
      "revision",
      "sourceOpeningId",
    ])) {
    throw repositoryError("INVALID_FROZEN_OPENING", "Frozen opening text is invalid");
  }
  validateBoundedString(frozenOpening.opening.draftId, "Frozen opening draft ID", 128);
  if (!Number.isSafeInteger(frozenOpening.opening.revision)
    || frozenOpening.opening.revision < 1
    || !["card", "rewrite", "custom"].includes(frozenOpening.opening.mode)
    || !(frozenOpening.opening.sourceOpeningId === null
      || (typeof frozenOpening.opening.sourceOpeningId === "string"
        && frozenOpening.opening.sourceOpeningId.length <= 160))) {
    throw repositoryError("INVALID_FROZEN_OPENING", "Frozen opening text is invalid");
  }
  validateBoundedString(frozenOpening.opening.content, "Frozen opening content", 12000);
  if (typeof frozenOpening.opening.contentDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(frozenOpening.opening.contentDigest)
    || frozenOpening.opening.contentDigest !== "sha256:"
      + createHash("sha256")
        .update(frozenOpening.opening.content, "utf8")
        .digest("hex")) {
    throw repositoryError("INVALID_FROZEN_OPENING", "Frozen opening content digest is invalid");
  }
  if (!Array.isArray(frozenOpening.usedCandidateIds)
    || frozenOpening.usedCandidateIds.length > 12
    || frozenOpening.usedCandidateIds.some(value =>
      typeof value !== "string" || !value || value.length > 160)
    || !Array.isArray(frozenOpening.sources)
    || frozenOpening.sources.length > 6
    || !Array.isArray(frozenOpening.entries)
    || frozenOpening.entries.length > 8
    || !isPlainObject(frozenOpening.checks)
    || !Array.isArray(frozenOpening.checks.technical)
    || !Array.isArray(frozenOpening.checks.narrative)
    || !Array.isArray(frozenOpening.checks.info)
    || [...frozenOpening.checks.technical,
      ...frozenOpening.checks.narrative,
      ...frozenOpening.checks.info].some(value =>
      typeof value !== "string" || !value || value.length > 160)) {
    throw repositoryError("INVALID_FROZEN_OPENING", "Frozen opening references or checks are invalid");
  }
  assertJsonValue(frozenOpening);
}

function validateOpeningHandoffRecord(receipt, { gameId, frozenOpening } = {}) {
  if (receipt !== null && isPlainObject(receipt)
    && receipt.schemaVersion === 2) {
    validateStartingPackageHandoffReceipt(receipt, {
      gameId,
      frozenOpening,
    });
    return;
  }
  validateOpeningHandoffReceipt(receipt, { gameId });
}

function draftReference(draft) {
  return { draftId: draft.draftId, revision: draft.revision };
}

function resolvedReference(snapshot) {
  return {
    resolvedSnapshotId: snapshot.resolvedSnapshotId,
    resolvedRevision: snapshot.resolvedRevision,
    sourceDraft: cloneJsonValue(snapshot.sourceDraft),
    resolverVersion: snapshot.resolverVersion,
    resolvedDigest: snapshot.resolvedDigest,
    status: snapshot.status,
    confirmedAt: snapshot.confirmedAt,
  };
}

export function validateOpeningSessionEnvelope(record, { gameId } = {}) {
  if (!isPlainObject(record)) {
    throw repositoryError("INVALID_STORAGE_ENVELOPE", "Storage envelope must be an object");
  }

  const expectedKeys = [
    "storageSchemaVersion",
    "repositoryRevision",
    "resolvedRevisionCounter",
    "openingDecision",
    "sceneDraft",
    "startingPackageDraft",
    "openingDraft",
    "aiCandidateSet",
    "frozenOpening",
    "openingHandoff",
    "unlinkReminder",
    "openingSession",
    "draft",
    "resolvedSnapshot",
  ];
  const optionalSidecarKeys = new Set(["programRuntime"]);
  const actualKeys = Object.keys(record).sort();
  const optionalPreSessionKeys = new Set([
    "openingDecision",
    "sceneDraft",
    "startingPackageDraft",
    "openingDraft",
    "aiCandidateSet",
    "frozenOpening",
    "openingHandoff",
    "unlinkReminder",
  ]);
  const requiredKeys = expectedKeys.filter(key => !optionalPreSessionKeys.has(key));
  if (actualKeys.some(key =>
    !expectedKeys.includes(key) && !optionalSidecarKeys.has(key))
    || requiredKeys.some(key => !actualKeys.includes(key))) {
    throw repositoryError("INVALID_STORAGE_ENVELOPE", "Unexpected storage envelope fields");
  }
  if (record.storageSchemaVersion !== STORAGE_SCHEMA_VERSION) {
    throw repositoryError("UNSUPPORTED_STORAGE_SCHEMA", "Unsupported storage schema version");
  }
  if (!Number.isSafeInteger(record.repositoryRevision) || record.repositoryRevision < 0) {
    throw repositoryError("INVALID_REPOSITORY_REVISION", "Invalid Repository revision");
  }
  if (!Number.isSafeInteger(record.resolvedRevisionCounter) || record.resolvedRevisionCounter < 0) {
    throw repositoryError("INVALID_RESOLVED_REVISION_COUNTER", "Invalid Resolved Snapshot revision counter");
  }
  if (Object.hasOwn(record, "programRuntime")
    && record.programRuntime !== null
    && !isPlainObject(record.programRuntime)) {
    throw repositoryError(
      "INVALID_PROGRAM_RUNTIME_SIDECAR",
      "Program Runtime sidecar must be an object or null",
    );
  }
  if (Object.hasOwn(record, "openingDecision")) {
    validateOpeningDecision(record.openingDecision);
  }
  validateSceneDraft(record.sceneDraft ?? null);
  if ((record.startingPackageDraft ?? null) !== null) {
    validateStartingPackageDraftV2(record.startingPackageDraft);
  }
  validateOpeningDraft(record.openingDraft ?? null);
  validateOpeningAiCandidateSet(record.aiCandidateSet ?? null);
  validateFrozenOpeningRecord(record.frozenOpening ?? null, gameId);
  validateOpeningHandoffRecord(record.openingHandoff ?? null, {
    gameId,
    frozenOpening: record.frozenOpening ?? null,
  });
  validateUnlinkReminder(record.unlinkReminder ?? null);

  const session = record.openingSession;
  const draft = record.draft;
  const snapshot = record.resolvedSnapshot;
  if (session === null) {
    if (draft !== null || snapshot !== null || record.resolvedRevisionCounter !== 0) {
      throw repositoryError("ORPHANED_OPENING_DATA", "Opening data exists without a Session");
    }
    return true;
  }
  if (!isPlainObject(session) || typeof session.openingSessionId !== "string" || !session.openingSessionId) {
    throw repositoryError("INVALID_OPENING_SESSION", "Invalid Opening Session identity");
  }

  if (draft === null) {
    if (session.draftRef !== null) {
      throw repositoryError("DRAFT_REFERENCE_WITHOUT_DRAFT", "Session points to a missing Draft");
    }
  } else {
    if (!isPlainObject(draft)) {
      throw repositoryError("INVALID_DRAFT", "Draft must be an object");
    }
    if (draft.openingSessionId !== session.openingSessionId) {
      throw repositoryError("DRAFT_SESSION_MISMATCH", "Draft belongs to another Session");
    }
    if (typeof draft.draftId !== "string" || !draft.draftId) {
      throw repositoryError("INVALID_DRAFT_ID", "Draft ID is required");
    }
    if (!Number.isSafeInteger(draft.revision) || draft.revision < 1) {
      throw repositoryError("INVALID_DRAFT_REVISION", "Invalid Draft revision");
    }
    if (!isDeepStrictEqual(session.draftRef, draftReference(draft))) {
      throw repositoryError("DRAFT_REFERENCE_MISMATCH", "Session Draft reference is stale");
    }
  }

  if (snapshot === null) {
    if (session.resolvedRef !== null) {
      throw repositoryError("RESOLVED_REFERENCE_WITHOUT_SNAPSHOT", "Session points to a missing Snapshot");
    }
  } else {
    if (!isPlainObject(snapshot)) {
      throw repositoryError("INVALID_RESOLVED_SNAPSHOT", "Resolved Snapshot metadata must be an object");
    }
    if (typeof snapshot.resolvedSnapshotId !== "string" || !snapshot.resolvedSnapshotId) {
      throw repositoryError("INVALID_RESOLVED_SNAPSHOT_ID", "Resolved Snapshot ID is required");
    }
    if (!Number.isSafeInteger(snapshot.resolvedRevision)
      || snapshot.resolvedRevision < 1
      || snapshot.resolvedRevision !== record.resolvedRevisionCounter) {
      throw repositoryError("INVALID_RESOLVED_REVISION", "Resolved Snapshot revision must match the Session counter");
    }
    if (!isPlainObject(snapshot.sourceDraft)
      || typeof snapshot.sourceDraft.draftId !== "string"
      || !Number.isSafeInteger(snapshot.sourceDraft.draftRevision)
      || snapshot.sourceDraft.draftRevision < 1) {
      throw repositoryError("INVALID_RESOLVED_SOURCE_DRAFT", "Resolved Snapshot source Draft is invalid");
    }
    if (!draft
      || snapshot.sourceDraft.draftId !== draft.draftId
      || snapshot.sourceDraft.draftRevision !== draft.revision) {
      throw repositoryError(
        "RESOLVED_SOURCE_DRAFT_MISMATCH",
        "Resolved Snapshot must reference the currently saved Draft ID and revision",
      );
    }
    if (!Number.isSafeInteger(snapshot.resolverVersion) || snapshot.resolverVersion < 1) {
      throw repositoryError("INVALID_RESOLVER_VERSION", "Invalid resolver version");
    }
    if (typeof snapshot.resolvedDigest !== "string" || !/^sha256:[0-9a-f]{64}$/i.test(snapshot.resolvedDigest)) {
      throw repositoryError("INVALID_RESOLVED_DIGEST", "Resolved Snapshot digest must be SHA-256");
    }
    if (snapshot.status !== "frozen" || !Number.isSafeInteger(snapshot.confirmedAt) || snapshot.confirmedAt < 0) {
      throw repositoryError("INVALID_RESOLVED_STATUS", "Resolved Snapshot must be frozen and confirmed");
    }
    if (!isDeepStrictEqual(session.resolvedRef, resolvedReference(snapshot))) {
      throw repositoryError("RESOLVED_REFERENCE_MISMATCH", "Session Resolved reference is stale");
    }
  }

  assertJsonValue(record);
  return true;
}

function validateGameId(gameId) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw repositoryError("INVALID_GAME_ID", "gameId must be a non-empty string");
  }
}

function validateExpectedRepositoryRevision(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw repositoryError("EXPECTED_REPOSITORY_REVISION_REQUIRED", "A non-negative Repository revision is required");
  }
}

function validateExpectedSessionId(value) {
  if (value !== null && (typeof value !== "string" || !value)) {
    throw repositoryError("EXPECTED_SESSION_ID_REQUIRED", "Expected Opening Session ID must be a string or null");
  }
}

function validateExpectedObjectRevision(value, name) {
  if (value !== null && (!Number.isSafeInteger(value) || value < 0)) {
    throw repositoryError("INVALID_EXPECTED_" + name.toUpperCase() + "_REVISION", "Invalid expected " + name + " revision");
  }
}

function createPerGameQueue() {
  const tails = new Map();

  return function run(gameId, operation) {
    const previous = tails.get(gameId) || Promise.resolve();
    const result = previous.catch(() => {}).then(operation);
    const settledTail = result.then(() => undefined, () => undefined);
    tails.set(gameId, settledTail);

    return result.finally(() => {
      if (tails.get(gameId) === settledTail) tails.delete(gameId);
    });
  };
}

export function createOpeningSessionRepository({
  tavern,
  maxBytes = DEFAULT_OPENING_DATA_MAX_BYTES,
} = {}) {
  if (!tavern || typeof tavern.readGameData !== "function" || typeof tavern.saveGameData !== "function") {
    throw new TypeError("Opening Session Repository requires ctx.tavern readGameData/saveGameData methods");
  }
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new TypeError("maxBytes must be a positive safe integer");
  }

  const runInGameQueue = createPerGameQueue();
  const removedGames = new Set();

  async function readStored(gameId) {
    if (removedGames.has(gameId.trim())) {
      throw repositoryError(
        "GAME_REMOVED",
        "Opening Session data is unavailable because the host removed this game",
      );
    }
    // Keep the method call on tavern: DSH resolves the current plugin Owner from this.
    const stored = await tavern.readGameData({ gameId });
    if (stored === null) return createEmptyOpeningSessionEnvelope();
    const normalized = cloneJsonValue(stored);
    if (!Object.hasOwn(normalized, "openingDecision")) {
      normalized.openingDecision = null;
    }
    if (!Object.hasOwn(normalized, "sceneDraft")) {
      normalized.sceneDraft = null;
    }
    if (!Object.hasOwn(normalized, "startingPackageDraft")) {
      normalized.startingPackageDraft = null;
    }
    if (!Object.hasOwn(normalized, "openingDraft")) {
      normalized.openingDraft = null;
    }
    if (!Object.hasOwn(normalized, "aiCandidateSet")) {
      normalized.aiCandidateSet = null;
    }
    if (!Object.hasOwn(normalized, "frozenOpening")) {
      normalized.frozenOpening = null;
    }
    if (!Object.hasOwn(normalized, "openingHandoff")) {
      normalized.openingHandoff = null;
    }
    if (!Object.hasOwn(normalized, "unlinkReminder")) {
      normalized.unlinkReminder = null;
    }
    validateOpeningSessionEnvelope(normalized, { gameId: gameId.trim() });
    return normalized;
  }

  async function read({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => readStored(gameId));
  }

  async function readProgramRuntime({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const stored = await tavern.readGameData({ gameId });
      if (stored === null || stored === undefined
        || !isPlainObject(stored)
        || !Object.hasOwn(stored, "programRuntime")
        || stored.programRuntime === null) {
        return null;
      }
      const normalized = cloneJsonValue(stored.programRuntime);
      assertJsonValue(normalized);
      if (!isPlainObject(normalized)) {
        throw repositoryError(
          "INVALID_PROGRAM_RUNTIME_SIDECAR",
          "Program Runtime sidecar must be an object",
        );
      }
      return normalized;
    });
  }

  async function saveProgramRuntime({
    gameId,
    expectedRevision,
    envelope,
  } = {}) {
    validateGameId(gameId);
    validateExpectedObjectRevision(expectedRevision, "program_runtime");
    if (!isPlainObject(envelope)
      || !Number.isSafeInteger(envelope.revision)
      || envelope.revision < 1) {
      throw repositoryError(
        "INVALID_PROGRAM_RUNTIME_SIDECAR",
        "Program Runtime sidecar requires a positive revision",
      );
    }
    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      const currentRevision = current.programRuntime === undefined
        || current.programRuntime === null
        ? 0
        : current.programRuntime.revision;
      if (!Number.isSafeInteger(currentRevision) || currentRevision < 0) {
        throw repositoryError(
          "INVALID_PROGRAM_RUNTIME_SIDECAR",
          "Stored Program Runtime revision is invalid",
        );
      }
      if (currentRevision !== expectedRevision) {
        throw repositoryError(
          "PROGRAM_RUNTIME_REVISION_CONFLICT",
          "Expected Program Runtime revision " + expectedRevision
            + ", found " + currentRevision,
        );
      }
      if (envelope.revision !== expectedRevision + 1) {
        throw repositoryError(
          "INVALID_PROGRAM_RUNTIME_SIDECAR",
          "Program Runtime sidecar revision must follow the expected revision",
        );
      }
      const candidate = cloneJsonValue(current);
      candidate.programRuntime = cloneJsonValue(envelope);
      const observed = await persistCandidate(gameId, current, candidate);
      return cloneJsonValue(observed.programRuntime);
    });
  }

  async function clearProgramRuntime({
    gameId,
    expectedRevision,
  } = {}) {
    validateGameId(gameId);
    validateExpectedObjectRevision(expectedRevision, "program_runtime");
    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      const currentRevision = current.programRuntime === undefined
        || current.programRuntime === null
        ? 0
        : current.programRuntime.revision;
      if (currentRevision !== expectedRevision) {
        throw repositoryError(
          "PROGRAM_RUNTIME_REVISION_CONFLICT",
          "Expected Program Runtime revision " + expectedRevision
            + ", found " + currentRevision,
        );
      }
      const candidate = cloneJsonValue(current);
      candidate.programRuntime = null;
      await persistCandidate(gameId, current, candidate);
      return null;
    });
  }

  async function persistCandidate(gameId, current, candidate) {
    validateOpeningSessionEnvelope(candidate, { gameId: gameId.trim() });
    const measuredBytes = serializedByteLength(candidate);
    if (measuredBytes > maxBytes) {
      throw repositoryError(
        "GAME_DATA_TOO_LARGE",
        "Opening Session data uses " + measuredBytes + " bytes; limit is " + maxBytes,
      );
    }

    try {
      // saveGameData replaces only this plugin's owner value; the host merges
      // that value into its shared per-game document with other owner values.
      await tavern.saveGameData({ gameId, data: candidate });
    } catch (writeError) {
      let observed;
      try {
        observed = await tavern.readGameData({ gameId });
      } catch (readError) {
        throw repositoryError(
          "WRITE_OUTCOME_UNKNOWN",
          "Game Data write failed and readback is unavailable",
          readError,
        );
      }
      if (isDeepStrictEqual(observed, candidate)) return cloneJsonValue(observed);
      if (isDeepStrictEqual(observed, current)) throw writeError;
      throw repositoryError(
        "WRITE_OUTCOME_UNKNOWN",
        "Game Data write outcome differs from both old and candidate values",
        writeError,
      );
    }

    let observed;
    try {
      observed = await tavern.readGameData({ gameId });
    } catch (readError) {
      throw repositoryError(
        "WRITE_OUTCOME_UNKNOWN",
        "Game Data was submitted but readback failed",
        readError,
      );
    }
    if (!isDeepStrictEqual(observed, candidate)) {
      throw repositoryError(
        "WRITE_OUTCOME_UNKNOWN",
        "Game Data readback does not match the submitted Repository revision",
      );
    }
    return cloneJsonValue(observed);
  }

  async function readOpeningDecision({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const record = await readStored(gameId);
      return record.openingDecision === null
        ? null
        : cloneJsonValue(record.openingDecision);
    });
  }

  async function setOpeningDecision({ gameId, decision } = {}) {
    validateGameId(gameId);
    validateOpeningDecision(decision);
    if (decision === null) {
      throw repositoryError(
        "OPENING_DECISION_REQUIRED",
        "Opening decision writes require a decision",
      );
    }

    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      const existing = current.openingDecision;
      if (existing !== null && existing.cardId !== decision.cardId) {
        throw repositoryError(
          "OPENING_DECISION_CARD_CONFLICT",
          "A game cannot change its opening decision to another card",
        );
      }
      if (existing?.status === "native-opt-out"
        && decision.status !== "native-opt-out") {
        throw repositoryError(
          "OPENING_DECISION_FINAL",
          "This game already opted out to the native opening",
        );
      }
      if (decision.mode === OPENING_DECISION_MODES.NATIVE
        && current.openingSession !== null) {
        throw repositoryError(
          "OPENING_DECISION_NATIVE_CONFLICT",
          "The native opening cannot be selected after an Opening Session exists",
        );
      }

      const candidate = cloneJsonValue(current);
      candidate.openingDecision = cloneJsonValue(decision);
      candidate.repositoryRevision = current.repositoryRevision + 1;
      const observed = await persistCandidate(gameId, current, candidate);
      return cloneJsonValue(observed.openingDecision);
    });
  }

  async function readSceneDraft({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const record = await readStored(gameId);
      return record.sceneDraft === null
        ? null
        : cloneJsonValue(record.sceneDraft);
    });
  }

  async function saveSceneDraft({
    gameId,
    draft,
    expectedRevision,
  } = {}) {
    validateGameId(gameId);
    validateSceneDraft(draft);
    if (expectedRevision !== null
      && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)) {
      throw repositoryError(
        "INVALID_EXPECTED_SCENE_DRAFT_REVISION",
        "Expected scene draft revision must be null or a positive integer",
      );
    }

    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      const existing = current.sceneDraft;
      const actualRevision = existing?.revision ?? null;
      if (actualRevision !== expectedRevision) {
        throw repositoryError(
          "SCENE_DRAFT_REVISION_CONFLICT",
          "Expected scene draft revision " + expectedRevision + ", found " + actualRevision,
        );
      }
      if (existing !== null && existing.cardId !== draft.cardId) {
        throw repositoryError(
          "SCENE_DRAFT_CARD_CONFLICT",
          "A game cannot change its scene draft to another card",
        );
      }
      if (current.openingDecision !== null
        && current.openingDecision.cardId !== draft.cardId) {
        throw repositoryError(
          "SCENE_DRAFT_DECISION_CARD_CONFLICT",
          "Scene draft card does not match the opening decision",
        );
      }
      const nextRevision = actualRevision === null ? 1 : actualRevision + 1;
      if (draft.revision !== nextRevision) {
        throw repositoryError(
          "SCENE_DRAFT_REVISION_INVALID",
          "Scene draft candidate revision must be " + nextRevision,
        );
      }

      const candidate = cloneJsonValue(current);
      candidate.sceneDraft = cloneJsonValue(draft);
      candidate.repositoryRevision = current.repositoryRevision + 1;
      const observed = await persistCandidate(gameId, current, candidate);
      return cloneJsonValue(observed.sceneDraft);
    });
  }

  async function readStartingPackageDraft({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const record = await readStored(gameId);
      if (record.startingPackageDraft !== null) {
        return {
          draft: cloneJsonValue(record.startingPackageDraft),
          source: "v2",
        };
      }
      if (record.sceneDraft !== null) {
        return {
          draft: mapSceneDraftV1ToStartingPackageV2(record.sceneDraft, { gameId }),
          source: "sceneDraft-v1",
        };
      }
      return { draft: null, source: "empty" };
    });
  }

  async function saveStartingPackageDraft({
    gameId,
    draft,
    expectedRevision,
  } = {}) {
    validateGameId(gameId);
    validateStartingPackageDraftV2(draft);
    if (expectedRevision !== null
      && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)) {
      throw repositoryError(
        "INVALID_EXPECTED_STARTING_PACKAGE_REVISION",
        "Expected starting package revision must be null or a positive integer",
      );
    }

    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      const existing = current.startingPackageDraft;
      const actualRevision = existing?.revision ?? null;
      if (actualRevision !== expectedRevision) {
        throw repositoryError(
          "STARTING_PACKAGE_REVISION_CONFLICT",
          "Expected starting package revision " + expectedRevision
            + ", found " + actualRevision,
        );
      }
      if (existing !== null && existing.draftId !== draft.draftId) {
        throw repositoryError(
          "STARTING_PACKAGE_ID_CONFLICT",
          "A game cannot replace its starting package draft identity",
        );
      }
      if (existing !== null && isDeepStrictEqual(existing, draft)) {
        return { draft: cloneJsonValue(existing), unchanged: true };
      }

      const nextRevision = actualRevision === null ? 1 : actualRevision + 1;
      if (draft.revision !== nextRevision) {
        throw repositoryError(
          "STARTING_PACKAGE_REVISION_INVALID",
          "Starting package candidate revision must be " + nextRevision,
        );
      }
      const targetCardId = draft.target?.cardId ?? null;
      if (existing?.target?.cardId
        && targetCardId !== null
        && existing.target.cardId !== targetCardId) {
        throw repositoryError(
          "STARTING_PACKAGE_CARD_CONFLICT",
          "A game cannot change its starting package to another card",
        );
      }
      if (targetCardId !== null
        && current.openingDecision !== null
        && current.openingDecision.cardId !== targetCardId) {
        throw repositoryError(
          "STARTING_PACKAGE_DECISION_CARD_CONFLICT",
          "Starting package target does not match the opening decision",
        );
      }
      if (targetCardId !== null
        && current.sceneDraft !== null
        && current.sceneDraft.cardId !== targetCardId) {
        throw repositoryError(
          "STARTING_PACKAGE_SCENE_CARD_CONFLICT",
          "Starting package target does not match the scene draft",
        );
      }

      const candidate = cloneJsonValue(current);
      candidate.startingPackageDraft = cloneJsonValue(draft);
      candidate.repositoryRevision = current.repositoryRevision + 1;
      const observed = await persistCandidate(gameId, current, candidate);
      return {
        draft: cloneJsonValue(observed.startingPackageDraft),
        unchanged: false,
      };
    });
  }

  async function readOpeningDraft({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const record = await readStored(gameId);
      return record.openingDraft === null
        ? null
        : cloneJsonValue(record.openingDraft);
    });
  }

  async function saveOpeningDraft({
    gameId,
    draft,
    expectedRevision,
  } = {}) {
    validateGameId(gameId);
    validateOpeningDraft(draft);
    if (expectedRevision !== null
      && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)) {
      throw repositoryError(
        "INVALID_EXPECTED_OPENING_DRAFT_REVISION",
        "Expected opening draft revision must be null or a positive integer",
      );
    }

    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      const existing = current.openingDraft;
      const actualRevision = existing?.revision ?? null;
      if (actualRevision !== expectedRevision) {
        throw repositoryError(
          "OPENING_DRAFT_REVISION_CONFLICT",
          "Expected opening draft revision " + expectedRevision
            + ", found " + actualRevision,
        );
      }
      if (existing !== null && existing.cardId !== draft.cardId) {
        throw repositoryError(
          "OPENING_DRAFT_CARD_CONFLICT",
          "A game cannot change its opening draft to another card",
        );
      }
      if (current.openingDecision !== null
        && current.openingDecision.cardId !== draft.cardId) {
        throw repositoryError(
          "OPENING_DRAFT_DECISION_CARD_CONFLICT",
          "Opening draft card does not match the opening decision",
        );
      }
      const openingBase = current.sceneDraft ?? current.startingPackageDraft;
      if (openingBase === null) {
        throw repositoryError(
          "OPENING_DRAFT_SCENE_REQUIRED",
          "Opening draft requires a saved scene or starting package draft",
        );
      }
      if (draft.sceneDraftRef.draftId !== openingBase.draftId
        || draft.sceneDraftRef.revision !== openingBase.revision) {
        throw repositoryError(
          "OPENING_DRAFT_SCENE_REF_CONFLICT",
          "Opening draft does not reference the current scene draft revision",
        );
      }
      const nextRevision = actualRevision === null ? 1 : actualRevision + 1;
      if (draft.revision !== nextRevision) {
        throw repositoryError(
          "OPENING_DRAFT_REVISION_INVALID",
          "Opening draft candidate revision must be " + nextRevision,
        );
      }

      const candidate = cloneJsonValue(current);
      candidate.openingDraft = cloneJsonValue(draft);
      candidate.repositoryRevision = current.repositoryRevision + 1;
      const observed = await persistCandidate(gameId, current, candidate);
      return cloneJsonValue(observed.openingDraft);
    });
  }

  async function readUnlinkReminder({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const record = await readStored(gameId);
      return record.unlinkReminder === null
        ? null
        : cloneJsonValue(record.unlinkReminder);
    });
  }

  async function saveUnlinkReminder({ gameId, reminder } = {}) {
    validateGameId(gameId);
    validateUnlinkReminder(reminder);
    if (reminder === null) {
      throw repositoryError(
        "UNLINK_REMINDER_REQUIRED",
        "Saving an unlink reminder requires a reminder",
      );
    }
    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      if (isDeepStrictEqual(current.unlinkReminder, reminder)) {
        return cloneJsonValue(current.unlinkReminder);
      }
      const candidate = cloneJsonValue(current);
      candidate.unlinkReminder = cloneJsonValue(reminder);
      candidate.repositoryRevision = current.repositoryRevision + 1;
      const observed = await persistCandidate(gameId, current, candidate);
      return cloneJsonValue(observed.unlinkReminder);
    });
  }

  async function dismissUnlinkReminder({ gameId, dismissedAt = Date.now() } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      if (current.unlinkReminder === null
        || current.unlinkReminder.dismissedAt !== null) {
        return current.unlinkReminder === null
          ? null
          : cloneJsonValue(current.unlinkReminder);
      }
      if (!Number.isSafeInteger(dismissedAt)
        || dismissedAt < current.unlinkReminder.createdAt) {
        throw repositoryError(
          "INVALID_UNLINK_REMINDER_TIME",
          "Unlink reminder dismissal time is invalid",
        );
      }
      const candidate = cloneJsonValue(current);
      candidate.unlinkReminder.dismissedAt = dismissedAt;
      candidate.repositoryRevision = current.repositoryRevision + 1;
      const observed = await persistCandidate(gameId, current, candidate);
      return cloneJsonValue(observed.unlinkReminder);
    });
  }

  async function clearUnlinkReminder({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      if (current.unlinkReminder === null) return null;
      const candidate = cloneJsonValue(current);
      candidate.unlinkReminder = null;
      candidate.repositoryRevision = current.repositoryRevision + 1;
      await persistCandidate(gameId, current, candidate);
      return null;
    });
  }

  async function discardGame({ gameId } = {}) {
    validateGameId(gameId);
    const normalized = gameId.trim();
    return runInGameQueue(gameId, async () => {
      removedGames.add(normalized);
      return { gameId: normalized, discarded: true };
    });
  }

  async function resetForkedGame({ gameId, fromGameId = null } = {}) {
    validateGameId(gameId);
    if (fromGameId !== null
      && (typeof fromGameId !== "string" || !fromGameId.trim())) {
      throw repositoryError(
        "INVALID_GAME_ID",
        "fromGameId must be null or a non-empty string",
      );
    }
    const normalized = gameId.trim();
    return runInGameQueue(normalized, async () => {
      const raw = await tavern.readGameData({ gameId: normalized });
      if (raw === null || raw === undefined) {
        return { reset: false, reason: "empty" };
      }
      if (!isPlainObject(raw)) {
        throw repositoryError(
          "INVALID_STORAGE_ENVELOPE",
          "Forked game data must be a plain object",
        );
      }
      const sessionGameIds = [
        raw.openingSession?.runtimeLink?.gameId,
        raw.frozenOpening?.gameId,
        raw.openingHandoff?.gameId,
        raw.programRuntime?.programSession?.gameId,
        raw.programRuntime?.sceneRuntime?.gameId,
      ].filter(value => typeof value === "string" && value.trim());
      const foreign = sessionGameIds.some(value => value !== normalized);
      const hasInheritedState = Boolean(
        raw.openingDecision
        || raw.sceneDraft
        || raw.startingPackageDraft
        || raw.openingDraft
        || raw.frozenOpening
        || raw.openingHandoff
        || raw.openingSession
        || raw.programRuntime,
      );
      if (!foreign && !(fromGameId && hasInheritedState)) {
        return { reset: false, reason: "no-inherited-state" };
      }
      await tavern.saveGameData({ gameId: normalized, data: null });
      return { reset: true, cleared: true };
    });
  }

  async function readAiCandidateSet({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const record = await readStored(gameId);
      return record.aiCandidateSet === null
        ? null
        : cloneJsonValue(record.aiCandidateSet);
    });
  }

  async function saveAiCandidateSet({
    gameId,
    candidateSet,
    expectedRevision,
  } = {}) {
    validateGameId(gameId);
    validateOpeningAiCandidateSet(candidateSet);
    if (candidateSet === null) {
      throw repositoryError(
        "AI_CANDIDATE_SET_REQUIRED",
        "AI candidate set writes require a candidate set",
      );
    }
    if (expectedRevision !== undefined
      && expectedRevision !== null
      && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)) {
      throw repositoryError(
        "INVALID_EXPECTED_AI_CANDIDATE_REVISION",
        "Expected AI candidate revision must be null or a positive integer",
      );
    }
    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      const actualRevision = current.aiCandidateSet?.revision ?? null;
      if (expectedRevision !== undefined
        && actualRevision !== expectedRevision) {
        throw repositoryError(
          "AI_CANDIDATE_REVISION_CONFLICT",
          "Expected AI candidate revision " + expectedRevision
            + ", found " + actualRevision,
        );
      }
      const nextRevision = actualRevision === null ? 1 : actualRevision + 1;
      if (candidateSet.revision !== nextRevision) {
        throw repositoryError(
          "AI_CANDIDATE_REVISION_INVALID",
          "AI candidate set revision must be " + nextRevision,
        );
      }
      const candidate = cloneJsonValue(current);
      candidate.aiCandidateSet = cloneJsonValue(candidateSet);
      candidate.repositoryRevision = current.repositoryRevision + 1;
      const observed = await persistCandidate(gameId, current, candidate);
      return cloneJsonValue(observed.aiCandidateSet);
    });
  }

  async function readFrozenOpening({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const record = await readStored(gameId);
      return record.frozenOpening === null
        ? null
        : cloneJsonValue(record.frozenOpening);
    });
  }

  async function readOpeningHandoff({ gameId } = {}) {
    validateGameId(gameId);
    return runInGameQueue(gameId, async () => {
      const record = await readStored(gameId);
      return record.openingHandoff === null
        ? null
        : cloneJsonValue(record.openingHandoff);
    });
  }

  async function saveFrozenOpening({
    gameId,
    frozenOpening,
    expectedFrozenRevision,
  } = {}) {
    validateGameId(gameId);
    validateFrozenOpeningRecord(frozenOpening, gameId);
    if (frozenOpening === null) {
      throw repositoryError(
        "FROZEN_OPENING_REQUIRED",
        "Frozen opening writes require a snapshot",
      );
    }
    if (expectedFrozenRevision !== null
      && (!Number.isSafeInteger(expectedFrozenRevision)
        || expectedFrozenRevision < 1)) {
      throw repositoryError(
        "INVALID_EXPECTED_FROZEN_REVISION",
        "Expected frozen revision must be null or a positive integer",
      );
    }
    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      const existing = current.frozenOpening;
      if (existing
        && existing.snapshotDigest === frozenOpening.snapshotDigest) {
        return cloneJsonValue(existing);
      }
      const actualRevision = existing?.frozenRevision ?? null;
      if (actualRevision !== expectedFrozenRevision) {
        throw repositoryError(
          "FROZEN_OPENING_REVISION_CONFLICT",
          "Expected frozen revision " + expectedFrozenRevision
            + ", found " + actualRevision,
        );
      }
      const nextRevision = actualRevision === null ? 1 : actualRevision + 1;
      if (frozenOpening.frozenRevision !== nextRevision) {
        throw repositoryError(
          "FROZEN_OPENING_REVISION_INVALID",
          "Frozen opening candidate revision must be " + nextRevision,
        );
      }
      const candidate = cloneJsonValue(current);
      candidate.frozenOpening = cloneJsonValue(frozenOpening);
      candidate.repositoryRevision = current.repositoryRevision + 1;
      const observed = await persistCandidate(gameId, current, candidate);
      return cloneJsonValue(observed.frozenOpening);
    });
  }

  async function saveOpeningHandoff({
    gameId,
    receipt,
  } = {}) {
    validateGameId(gameId);
    validateOpeningHandoffRecord(receipt, {
      gameId,
      frozenOpening: null,
    });
    if (receipt === null) {
      throw repositoryError(
        "OPENING_HANDOFF_RECEIPT_REQUIRED",
        "Opening handoff writes require a receipt",
      );
    }
    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      const existing = current.openingHandoff;
      if (existing
        && existing.snapshotDigest === receipt.snapshotDigest
        && existing.status === receipt.status) {
        return cloneJsonValue(existing);
      }
      const nextRevision = (existing?.handoffRevision ?? 0) + 1;
      if (receipt.handoffRevision !== nextRevision) {
        throw repositoryError(
          "OPENING_HANDOFF_REVISION_INVALID",
          "Opening handoff candidate revision must be " + nextRevision,
        );
      }
      const candidate = cloneJsonValue(current);
      candidate.openingHandoff = cloneJsonValue(receipt);
      candidate.repositoryRevision = current.repositoryRevision + 1;
      const observed = await persistCandidate(gameId, current, candidate);
      return cloneJsonValue(observed.openingHandoff);
    });
  }

  async function transact({
    gameId,
    expectedRepositoryRevision,
    expectedOpeningSessionId,
    change,
    draftWrite = null,
    resolvedWrite = null,
  } = {}) {
    validateGameId(gameId);
    validateExpectedRepositoryRevision(expectedRepositoryRevision);
    validateExpectedSessionId(expectedOpeningSessionId);
    if (typeof change !== "function") {
      throw repositoryError("TRUSTED_CHANGE_REQUIRED", "Repository changes must be trusted server-side functions");
    }
    if (draftWrite !== null && resolvedWrite?.mode === "freeze") {
      throw repositoryError("MUTATION_SCOPE_CONFLICT", "Save the Draft before freezing a Resolved Snapshot");
    }
    if (draftWrite !== null) {
      if (!isPlainObject(draftWrite) || !hasOwn(draftWrite, "expectedRevision")) {
        throw repositoryError("EXPECTED_DRAFT_REVISION_REQUIRED", "Draft write requires expectedRevision");
      }
      validateExpectedObjectRevision(draftWrite.expectedRevision, "draft");
    }
    if (resolvedWrite !== null) {
      if (!isPlainObject(resolvedWrite)
        || !hasOwn(resolvedWrite, "expectedRevision")
        || !["freeze", "unfreeze"].includes(resolvedWrite.mode)) {
        throw repositoryError("EXPECTED_RESOLVED_REVISION_REQUIRED", "Resolved Snapshot write requires mode and expectedRevision");
      }
      validateExpectedObjectRevision(resolvedWrite.expectedRevision, "resolved");
    }

    return runInGameQueue(gameId, async () => {
      const current = await readStored(gameId);
      if (current.repositoryRevision !== expectedRepositoryRevision) {
        throw repositoryError(
          "REPOSITORY_REVISION_CONFLICT",
          "Expected Repository revision " + expectedRepositoryRevision + ", found " + current.repositoryRevision,
        );
      }

      const actualSessionId = current.openingSession?.openingSessionId ?? null;
      if (actualSessionId !== expectedOpeningSessionId) {
        throw repositoryError("OPENING_SESSION_CONFLICT", "Opening Session ID does not match");
      }

      const actualDraftRevision = current.draft?.revision ?? null;
      if (draftWrite !== null && actualDraftRevision !== draftWrite.expectedRevision) {
        throw repositoryError("DRAFT_REVISION_CONFLICT", "Draft revision does not match");
      }

      const actualResolvedRevision = current.resolvedRevisionCounter;
      if (resolvedWrite !== null && actualResolvedRevision !== resolvedWrite.expectedRevision) {
        throw repositoryError("RESOLVED_REVISION_CONFLICT", "Resolved Snapshot revision does not match");
      }
      if (draftWrite !== null && current.resolvedSnapshot !== null
        && resolvedWrite?.mode !== "unfreeze") {
        throw repositoryError("DRAFT_FROZEN", "A frozen Draft must be explicitly unfrozen before editing");
      }
      const candidate = cloneJsonValue(current);
      const beforeDraft = cloneJsonValue(current.draft);
      const beforeDraftRef = cloneJsonValue(current.openingSession?.draftRef ?? null);
      const beforeSnapshot = cloneJsonValue(current.resolvedSnapshot);
      const beforeResolvedRef = cloneJsonValue(current.openingSession?.resolvedRef ?? null);

      const changeResult = change(candidate);
      if (changeResult && typeof changeResult.then === "function") {
        throw repositoryError("ASYNC_CHANGE_NOT_ALLOWED", "Repository change functions must be synchronous and side-effect free");
      }

      const candidateSession = candidate.openingSession;
      const candidateSessionId = candidateSession?.openingSessionId ?? null;
      if (!isPlainObject(candidateSession) || typeof candidateSessionId !== "string" || !candidateSessionId) {
        throw repositoryError("OPENING_SESSION_REQUIRED", "A committed Repository record must contain an Opening Session");
      }
      if (actualSessionId !== null && candidateSessionId !== actualSessionId) {
        throw repositoryError("OPENING_SESSION_ID_IMMUTABLE", "Opening Session ID cannot be replaced");
      }

      if (draftWrite !== null) {
        if (!isPlainObject(candidate.draft) || typeof candidate.draft.draftId !== "string" || !candidate.draft.draftId) {
          throw repositoryError("DRAFT_REQUIRED", "Draft write must leave a valid Draft object");
        }
        const nextDraftRevision = actualDraftRevision === null ? 1 : actualDraftRevision + 1;
        candidate.draft.revision = nextDraftRevision;
        candidate.draft.openingSessionId = candidateSessionId;
        candidateSession.draftRef = draftReference(candidate.draft);
      } else if (!isDeepStrictEqual(candidate.draft, beforeDraft)
        || !isDeepStrictEqual(candidateSession.draftRef ?? null, beforeDraftRef)) {
        throw repositoryError("DRAFT_WRITE_SCOPE_REQUIRED", "Draft changes require an expected Draft revision");
      }

      if (resolvedWrite?.mode === "freeze") {
        if (current.resolvedSnapshot !== null) {
          throw repositoryError("RESOLVED_SNAPSHOT_ALREADY_FROZEN", "Unfreeze the current Snapshot before freezing another");
        }
        if (!isPlainObject(candidate.resolvedSnapshot)) {
          throw repositoryError("RESOLVED_SNAPSHOT_REQUIRED", "Resolved Snapshot write must leave metadata");
        }
        const sourceDraft = candidate.resolvedSnapshot.sourceDraft;
        if (!candidate.draft
          || sourceDraft?.draftId !== candidate.draft.draftId
          || sourceDraft?.draftRevision !== candidate.draft.revision) {
          throw repositoryError(
            "RESOLVED_SOURCE_DRAFT_MISMATCH",
            "Resolved Snapshot must bind the currently saved Draft ID and revision",
          );
        }
        const nextResolvedRevision = actualResolvedRevision + 1;
        candidate.resolvedRevisionCounter = nextResolvedRevision;
        candidate.resolvedSnapshot.resolvedRevision = nextResolvedRevision;
        candidateSession.resolvedRef = resolvedReference(candidate.resolvedSnapshot);
      } else if (resolvedWrite?.mode === "unfreeze") {
        if (current.resolvedSnapshot === null) {
          throw repositoryError("NO_RESOLVED_SNAPSHOT_TO_UNFREEZE", "No frozen Snapshot exists");
        }
        candidate.resolvedSnapshot = null;
        candidateSession.resolvedRef = null;
        candidate.resolvedRevisionCounter = actualResolvedRevision;
      } else if (resolvedWrite === null
        && (!isDeepStrictEqual(candidate.resolvedSnapshot, beforeSnapshot)
          || !isDeepStrictEqual(candidateSession.resolvedRef ?? null, beforeResolvedRef))) {
        throw repositoryError(
          "RESOLVED_WRITE_SCOPE_REQUIRED",
          "Resolved Snapshot changes require an expected Resolved revision",
        );
      }

      candidate.repositoryRevision = current.repositoryRevision + 1;
      return persistCandidate(gameId, current, candidate);
    });
  }

  return Object.freeze({
    read,
    readProgramRuntime,
    saveProgramRuntime,
    clearProgramRuntime,
    readOpeningDecision,
    setOpeningDecision,
    readSceneDraft,
    saveSceneDraft,
    readStartingPackageDraft,
    saveStartingPackageDraft,
    readOpeningDraft,
    saveOpeningDraft,
    readAiCandidateSet,
    saveAiCandidateSet,
    readFrozenOpening,
    saveFrozenOpening,
    readOpeningHandoff,
    saveOpeningHandoff,
    readUnlinkReminder,
    saveUnlinkReminder,
    dismissUnlinkReminder,
    clearUnlinkReminder,
    discardGame,
    resetForkedGame,
    transact,
    maxBytes,
  });
}
