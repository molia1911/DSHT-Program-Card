import { createHash } from "node:crypto";
import {
  mkdir,
  readFile,
  readdir,
  realpath,
  stat,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createOpeningAnalysisService } from "../packages/flyleaf-workbench/src/services/opening-analysis.mjs";
import {
  normalizeOpeningExtractionSlotValue,
  validateOpeningExtraction,
} from "../packages/flyleaf-workbench/src/services/opening-extraction.mjs";
import { MAX_OPENING_TEXT } from "../packages/flyleaf-workbench/src/services/opening-presets.mjs";

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const REPOSITORY_ROOT = path.resolve(path.dirname(SCRIPT_PATH), "..");

export const QUALITY_REPORT_SCHEMA_VERSION = 1;
export const QUALITY_TRUTH_SCHEMA_VERSION = 1;
export const TARGET_FIELD_SLOTS = Object.freeze([
  "protagonist.displayName",
  "protagonist.identity",
  "scene.location",
  "scene.time",
  "cast.present",
  "relationships",
]);

const FIELD_KINDS = Object.freeze({
  "protagonist.displayName": "single",
  "protagonist.identity": "single",
  "scene.location": "single",
  "scene.time": "single",
  "cast.present": "list",
  relationships: "relationships",
});

const OPENING_KINDS = Object.freeze([
  "narrative",
  "midstory",
  "cover",
  "interview",
  "workshop",
  "empty",
  "unknown",
]);

const STATE_SEED_KINDS = Object.freeze([
  "initvar",
  "stat-data",
  "embedded-json",
  "prose-hint",
  "none",
]);

const FEATURE_KEYS = Object.freeze([
  "no-opening",
  "single-opening",
  "multi-opening",
  "initvar",
  "stat-data",
  "mvu",
  "html-cover",
  "interview",
  "workshop",
  "encrypted-placeholder",
  "long-worldbook",
  "long-opening",
  "worldbook-read-truncated",
  "opening-text-truncated",
]);

const FEATURE_ALIASES = Object.freeze({
  encrypted: "encrypted-placeholder",
  html: "html-cover",
});

const LONG_WORLDBOOK_ENTRY_THRESHOLD = 100;
const LONG_WORLDBOOK_CHAR_THRESHOLD = 100_000;
const LONG_OPENING_CHAR_THRESHOLD = 4_000;
const WORLDBOOK_READ_LIMIT = 120;
const ANALYSIS_CONCURRENCY = 4;

const INITVAR_PATTERN = /<initvar\b/iu;
const STAT_DATA_PATTERN = /<stat_data\b/iu;
const MVU_PATTERN = /(?:^|[^a-z])mvu(?:[^a-z]|$)|<UpdateVariable\b|<JSONPatch\b/iu;
const ENCRYPTED_PLACEHOLDER_PATTERN = /\{\{\s*\/\/[^\r\n{}]{1,256}:[^\r\n{}]+/u;
const HTML_PATTERN = /<!doctype\s+html|<html\b|<style\b|:root\s*\{/iu;
const SAFE_ERROR_CODE = /^[A-Z][A-Z0-9_]{2,79}$/;

export class QualityInputError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "QualityInputError";
    this.code = code;
  }
}

export class QualityUsageError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "QualityUsageError";
    this.code = code;
  }
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value).digest("hex");
}

function lexicalCompare(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function ratio(numerator, denominator) {
  if (!denominator) return null;
  return Number((numerator / denominator).toFixed(6));
}

function safeErrorCode(error, fallback) {
  return typeof error?.code === "string" && SAFE_ERROR_CODE.test(error.code)
    ? error.code
    : fallback;
}

function safeFileCode(error, fallback) {
  return typeof error?.code === "string" && /^[A-Z0-9_]+$/.test(error.code)
    ? error.code
    : fallback;
}

function isWithin(candidate, parent) {
  const relative = path.relative(parent, candidate);
  return relative === ""
    || (relative !== ".."
      && !relative.startsWith(".." + path.sep)
      && !path.isAbsolute(relative));
}

function normalizeRelativeCardFile(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new QualityInputError(
      "TRUTH_FILE_INVALID",
      "Truth file selectors must be non-empty relative paths",
    );
  }
  const replaced = value.trim().replace(/\\/g, "/").replace(/^\.\/+/, "");
  if (replaced.startsWith("/") || /^[A-Za-z]:/.test(replaced)) {
    throw new QualityInputError(
      "TRUTH_FILE_INVALID",
      "Truth file selectors must be relative to --cards-dir",
    );
  }
  const normalized = path.posix.normalize(replaced);
  if (normalized === "."
    || normalized === ".."
    || normalized.startsWith("../")) {
    throw new QualityInputError(
      "TRUTH_FILE_INVALID",
      "Truth file selectors cannot escape --cards-dir",
    );
  }
  return normalized;
}

function normalizeDigest(value, code) {
  if (typeof value !== "string") {
    throw new QualityInputError(code, "Digest must be a SHA-256 string");
  }
  const trimmed = value.trim().toLowerCase();
  if (/^[0-9a-f]{64}$/.test(trimmed)) return "sha256:" + trimmed;
  if (/^sha256:[0-9a-f]{64}$/.test(trimmed)) return trimmed;
  throw new QualityInputError(code, "Digest must be a SHA-256 string");
}

function normalizeFeatureToken(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new QualityInputError(
      "TRUTH_FEATURE_INVALID",
      "Truth features must be non-empty strings",
    );
  }
  const normalized = value.trim().toLowerCase().replace(/_/g, "-");
  const resolved = FEATURE_ALIASES[normalized] ?? normalized;
  if (!FEATURE_KEYS.includes(resolved)) {
    throw new QualityInputError(
      "TRUTH_FEATURE_UNKNOWN",
      "Unknown truth feature: " + resolved,
    );
  }
  return resolved;
}

function normalizeFeatureList(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new QualityInputError(
      "TRUTH_FEATURE_INVALID",
      "Truth features must be an array",
    );
  }
  return [...new Set(value.map(normalizeFeatureToken))].sort(
    (left, right) =>
      FEATURE_KEYS.indexOf(left) - FEATURE_KEYS.indexOf(right),
  );
}

function textKey(value) {
  return value.toLocaleLowerCase("zh-Hans-CN");
}

function relationshipKey(value) {
  return JSON.stringify([
    textKey(value.person),
    textKey(value.relation),
  ]);
}

function normalizePredictedKeys(slotId, field) {
  const kind = FIELD_KINDS[slotId];
  const keys = new Set();
  for (const candidate of field.valueCandidates) {
    if (kind === "single") {
      const normalized = normalizeOpeningExtractionSlotValue(
        slotId,
        candidate.value,
      );
      if (normalized) keys.add(textKey(normalized));
      continue;
    }
    const values = Array.isArray(candidate.value) ? candidate.value : [];
    for (const value of values) {
      if (kind === "list") {
        const normalized = normalizeOpeningExtractionSlotValue(slotId, [value]);
        if (normalized?.[0]) keys.add(textKey(normalized[0]));
      } else if (kind === "relationships") {
        const normalized = normalizeOpeningExtractionSlotValue(slotId, [value]);
        if (normalized?.[0]) keys.add(relationshipKey(normalized[0]));
      }
    }
  }
  return keys;
}

function normalizeExpectedValues(slotId, rawValue) {
  const kind = FIELD_KINDS[slotId];
  if (rawValue === null) return [];
  if (kind === "relationships") {
    const values = Array.isArray(rawValue) ? rawValue : [rawValue];
    if (!values.length) return [];
    let normalized;
    try {
      normalized = normalizeOpeningExtractionSlotValue(slotId, values);
    } catch {
      throw new QualityInputError(
        "TRUTH_FIELD_INVALID",
        "Relationship truth values for " + slotId + " must contain complete person and relation pairs",
      );
    }
    return (normalized ?? []).map(item => ({
      key: relationshipKey(item),
      value: item,
    }));
  }
  const values = Array.isArray(rawValue) ? rawValue : [rawValue];
  const normalizedValues = [];
  const seen = new Set();
  for (const value of values) {
    if (typeof value !== "string") {
      throw new QualityInputError(
        "TRUTH_FIELD_INVALID",
        "Text truth values for " + slotId + " must be strings",
      );
    }
    const normalized = normalizeOpeningExtractionSlotValue(
      slotId,
      kind === "list" ? [value] : value,
    );
    const item = kind === "list" ? normalized?.[0] : normalized;
    if (!item) continue;
    const key = textKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    normalizedValues.push({ key, value: item });
  }
  return normalizedValues;
}

function normalizeTruthField(slotId, rawSpec) {
  let hasExpected = true;
  let rawExpected = rawSpec;
  let manualCompletion = false;
  if (isPlainObject(rawSpec)
    && (Object.hasOwn(rawSpec, "expected")
      || Object.hasOwn(rawSpec, "manualCompletion")
      || Object.hasOwn(rawSpec, "note"))) {
    for (const key of Object.keys(rawSpec)) {
      if (!["expected", "manualCompletion", "note"].includes(key)) {
        throw new QualityInputError(
          "TRUTH_FIELD_KEY_UNKNOWN",
          "Unknown truth field property for " + slotId + ": " + key,
        );
      }
    }
    hasExpected = Object.hasOwn(rawSpec, "expected");
    rawExpected = rawSpec.expected;
    if (rawSpec.manualCompletion !== undefined
      && typeof rawSpec.manualCompletion !== "boolean") {
      throw new QualityInputError(
        "TRUTH_MANUAL_COMPLETION_INVALID",
        "manualCompletion must be a boolean for " + slotId,
      );
    }
    manualCompletion = rawSpec.manualCompletion === true;
  }
  const expected = hasExpected
    ? normalizeExpectedValues(slotId, rawExpected)
    : [];
  return {
    hasExpected,
    expectedKeys: new Set(expected.map(item => item.key)),
    manualCompletion,
  };
}

function normalizeTruthEntry(entry, index) {
  if (!isPlainObject(entry)) {
    throw new QualityInputError(
      "TRUTH_CARD_INVALID",
      "Truth card entry " + index + " must be an object",
    );
  }
  const allowedKeys = new Set([
    "file",
    "digest",
    "cardId",
    "features",
    "openingCount",
    "openingIndex",
    "openingId",
    "manualCompletions",
    "fields",
    "note",
  ]);
  for (const key of Object.keys(entry)) {
    if (!allowedKeys.has(key)) {
      throw new QualityInputError(
        "TRUTH_CARD_KEY_UNKNOWN",
        "Unknown truth card property in entry " + index + ": " + key,
      );
    }
  }

  const file = entry.file === undefined
    ? null
    : normalizeRelativeCardFile(entry.file);
  const digest = entry.digest === undefined
    ? null
    : normalizeDigest(entry.digest, "TRUTH_DIGEST_INVALID");
  const cardId = entry.cardId === undefined ? null : entry.cardId;
  if (cardId !== null
    && (typeof cardId !== "string" || !/^card:[0-9a-f]{24}$/.test(cardId))) {
    throw new QualityInputError(
      "TRUTH_CARD_ID_INVALID",
      "Truth cardId must use the reported card:<24 hex> form",
    );
  }
  if (!file && !digest && !cardId) {
    throw new QualityInputError(
      "TRUTH_SELECTOR_REQUIRED",
      "Truth card entry " + index + " requires file, digest, or cardId",
    );
  }

  const features = normalizeFeatureList(entry.features);
  let openingCount = null;
  if (entry.openingCount !== undefined) {
    if (!Number.isSafeInteger(entry.openingCount) || entry.openingCount < 0) {
      throw new QualityInputError(
        "TRUTH_OPENING_COUNT_INVALID",
        "openingCount must be a non-negative integer",
      );
    }
    openingCount = entry.openingCount;
  }
  let openingIndex = null;
  if (entry.openingIndex !== undefined) {
    if (!Number.isSafeInteger(entry.openingIndex) || entry.openingIndex < 0) {
      throw new QualityInputError(
        "TRUTH_OPENING_INDEX_INVALID",
        "openingIndex must be a non-negative integer",
      );
    }
    openingIndex = entry.openingIndex;
  }
  let openingId = null;
  if (entry.openingId !== undefined) {
    if (typeof entry.openingId !== "string"
      || !entry.openingId.trim()
      || entry.openingId.length > 160) {
      throw new QualityInputError(
        "TRUTH_OPENING_ID_INVALID",
        "openingId must be a non-empty bounded string",
      );
    }
    openingId = entry.openingId.trim();
  }

  const manualCompletions = new Set();
  if (entry.manualCompletions !== undefined) {
    if (!Array.isArray(entry.manualCompletions)) {
      throw new QualityInputError(
        "TRUTH_MANUAL_COMPLETION_INVALID",
        "manualCompletions must be an array",
      );
    }
    for (const slotId of entry.manualCompletions) {
      if (!TARGET_FIELD_SLOTS.includes(slotId)) {
        throw new QualityInputError(
          "TRUTH_FIELD_UNKNOWN",
          "Unknown manual completion slot: " + String(slotId),
        );
      }
      manualCompletions.add(slotId);
    }
  }

  const fields = new Map();
  if (entry.fields !== undefined) {
    if (!isPlainObject(entry.fields)) {
      throw new QualityInputError(
        "TRUTH_FIELDS_INVALID",
        "Truth fields must be an object",
      );
    }
    for (const [slotId, rawSpec] of Object.entries(entry.fields)) {
      if (!TARGET_FIELD_SLOTS.includes(slotId)) {
        throw new QualityInputError(
          "TRUTH_FIELD_UNKNOWN",
          "Unknown truth field slot: " + slotId,
        );
      }
      const normalized = normalizeTruthField(slotId, rawSpec);
      if (normalized.manualCompletion) manualCompletions.add(slotId);
      fields.set(slotId, normalized);
    }
  }

  return {
    index,
    file,
    digest,
    cardId,
    features,
    openingCount,
    openingIndex,
    openingId,
    manualCompletions,
    fields,
  };
}

async function readTruth(truthPath) {
  let bytes;
  try {
    bytes = await readFile(truthPath);
  } catch (error) {
    throw new QualityInputError(
      "TRUTH_READ_FAILED",
      "Unable to read truth file: " + safeFileCode(error, "UNKNOWN"),
    );
  }
  let raw;
  try {
    raw = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new QualityInputError(
      "TRUTH_JSON_INVALID",
      "Truth file must contain valid JSON",
    );
  }
  if (!isPlainObject(raw)
    || raw.schemaVersion !== QUALITY_TRUTH_SCHEMA_VERSION
    || !Array.isArray(raw.cards)) {
    throw new QualityInputError(
      "TRUTH_SCHEMA_INVALID",
      "Truth file requires schemaVersion 1 and a cards array",
    );
  }
  for (const key of Object.keys(raw)) {
    if (!["schemaVersion", "cards", "note"].includes(key)) {
      throw new QualityInputError(
        "TRUTH_KEY_UNKNOWN",
        "Unknown truth file property: " + key,
      );
    }
  }
  return {
    digest: sha256(bytes),
    entries: raw.cards.map(normalizeTruthEntry),
  };
}

function cardDataFrom(raw) {
  if (!isPlainObject(raw)) return null;
  const candidates = [
    raw.raw?.data,
    raw.raw?.raw?.data,
    raw.data,
    raw,
  ];
  return candidates.find(candidate =>
    isPlainObject(candidate)
    && (typeof candidate.name === "string"
      || typeof candidate.first_mes === "string"
      || isPlainObject(candidate.character_book))) || null;
}

function rawOpeningsFromCard(card) {
  const openings = [];
  if (typeof card.first_mes === "string" && card.first_mes.trim()) {
    openings.push({
      source: "first_mes",
      sourceIndex: 0,
      value: card.first_mes,
    });
  }
  for (const [source, field] of [
    ["alternate_greetings", "alternate_greetings"],
    ["group_only_greetings", "group_only_greetings"],
  ]) {
    if (!Array.isArray(card[field])) continue;
    card[field].forEach((value, sourceIndex) => {
      if (typeof value === "string" && value.trim()) {
        openings.push({ source, sourceIndex, value });
      }
    });
  }
  const dshcardPresets = card.extensions?.dshcard?.openingPresets
    ?? card.extensions?.dshcard?.opening_presets;
  if (Array.isArray(dshcardPresets)) {
    dshcardPresets.forEach((preset, sourceIndex) => {
      const value = typeof preset === "string"
        ? preset
        : preset?.content ?? preset?.text ?? preset?.opening;
      if (typeof value === "string" && value.trim()) {
        openings.push({
          source: "dshcard_preset",
          sourceIndex,
          value,
        });
      }
    });
  }
  return openings;
}

function normalizedOpeningText(value) {
  return value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cardMarkerSignals(value) {
  const signals = {
    initvar: false,
    statData: false,
    mvu: false,
    encryptedPlaceholder: false,
  };
  const visited = new WeakSet();
  function visit(current) {
    if (typeof current === "string") {
      if (!signals.initvar && INITVAR_PATTERN.test(current)) signals.initvar = true;
      if (!signals.statData && STAT_DATA_PATTERN.test(current)) signals.statData = true;
      if (!signals.mvu && MVU_PATTERN.test(current)) signals.mvu = true;
      if (!signals.encryptedPlaceholder
        && ENCRYPTED_PLACEHOLDER_PATTERN.test(current)) {
        signals.encryptedPlaceholder = true;
      }
      return;
    }
    if (!current || typeof current !== "object") return;
    if (visited.has(current)) return;
    visited.add(current);
    if (Array.isArray(current)) {
      for (const item of current) visit(item);
      return;
    }
    for (const item of Object.values(current)) visit(item);
  }
  visit(value);
  return signals;
}

function worldbookSummary(card) {
  const entries = Array.isArray(card.character_book?.entries)
    ? card.character_book.entries
    : [];
  let enabledCount = 0;
  let contentCharacters = 0;
  let maxEntryCharacters = 0;
  for (const entry of entries) {
    if (!isPlainObject(entry)) continue;
    if (entry.enabled !== false) enabledCount += 1;
    const length = typeof entry.content === "string" ? entry.content.length : 0;
    contentCharacters += length;
    if (length > maxEntryCharacters) maxEntryCharacters = length;
  }
  return {
    entries,
    report: {
      entryCount: entries.length,
      enabledEntryCount: enabledCount,
      contentCharacters,
      maxEntryCharacters,
      overlong:
        entries.length >= LONG_WORLDBOOK_ENTRY_THRESHOLD
        || contentCharacters >= LONG_WORLDBOOK_CHAR_THRESHOLD,
      readLimit: WORLDBOOK_READ_LIMIT,
      readTruncated: entries.length > WORLDBOOK_READ_LIMIT,
    },
  };
}

function createReadOnlyTavern({
  cardId,
  cardRevision,
  rawCard,
  entries,
}) {
  const safeEntries = structuredClone(entries);
  return Object.freeze({
    async getGameCardId() {
      return cardId;
    },
    async cardRevision() {
      return cardRevision;
    },
    async readCardRaw() {
      return structuredClone(rawCard);
    },
    async listWorldbooks() {
      if (!safeEntries.length) return [];
      return [{
        kind: "card",
        cardPath: cardId,
        name: "embedded-worldbook",
        entryCount: safeEntries.length,
        enabledCount: safeEntries.filter(entry =>
          isPlainObject(entry) && entry.enabled !== false).length,
        updatedAt: 1,
      }];
    },
    async readWorldbook({ path: requestedPath } = {}) {
      if (requestedPath !== cardId) {
        throw new QualityInputError(
          "WORLDBOOK_PATH_MISMATCH",
          "Read-only tavern received an unexpected worldbook path",
        );
      }
      return {
        source: { kind: "card", cardPath: cardId },
        name: "embedded-worldbook",
        revision: 1,
        entries: structuredClone(safeEntries),
      };
    },
    async runTask() {
      throw new QualityInputError(
        "QUALITY_MODEL_FORBIDDEN",
        "Quality matrix must not call a language model",
      );
    },
  });
}

function chooseOpening(catalog, truthEntry) {
  const presets = catalog.presets;
  if (!presets.length) {
    return { preset: null, source: "none" };
  }
  if (truthEntry?.openingIndex !== null && truthEntry?.openingIndex !== undefined) {
    const preset = presets[truthEntry.openingIndex] ?? null;
    if (!preset) {
      throw new QualityInputError(
        "TRUTH_OPENING_SELECTION_INVALID",
        "validation",
      );
    }
    if (truthEntry.openingId && truthEntry.openingId !== preset.presetId) {
      throw new QualityInputError(
        "TRUTH_OPENING_SELECTION_INVALID",
        "validation",
      );
    }
    return { preset, source: "truth-index" };
  }
  if (truthEntry?.openingId) {
    const preset = presets.find(item =>
      item.presetId === truthEntry.openingId) ?? null;
    if (!preset) {
      throw new QualityInputError(
        "TRUTH_OPENING_SELECTION_INVALID",
        "validation",
      );
    }
    return { preset, source: "truth-id" };
  }
  const narrative = presets.find(item => item.kind === "narrative");
  if (narrative) return { preset: narrative, source: "default-narrative" };
  const midstory = presets.find(item => item.kind === "midstory");
  if (midstory) return { preset: midstory, source: "default-midstory" };
  return { preset: presets[0], source: "default-first" };
}

function selectedOpeningReport(preset, source, index = null) {
  if (!preset) {
    return {
      selected: false,
      selectionSource: source,
      index: null,
      sourceKind: null,
      sourceIndex: null,
      kind: null,
      stateSeedKind: null,
      contentLength: null,
      contentDigest: null,
    };
  }
  return {
    selected: true,
    selectionSource: source,
    index,
    sourceKind: preset.sourceRef.source,
    sourceIndex: preset.sourceRef.sourceIndex,
    kind: preset.kind,
    stateSeedKind: preset.stateSeed.kind,
    contentLength: preset.contentLength,
    contentDigest: preset.contentDigest,
  };
}

function observedFeatures({
  card,
  catalog,
  worldbook,
  markerSignals,
}) {
  const features = new Set();
  const count = catalog.presetCount;
  if (count === 0) features.add("no-opening");
  if (count === 1) features.add("single-opening");
  if (count > 1) features.add("multi-opening");

  if (markerSignals.initvar
    || catalog.presets.some(preset => preset.stateSeed.kind === "initvar")) {
    features.add("initvar");
  }
  if (markerSignals.statData
    || catalog.presets.some(preset => preset.stateSeed.kind === "stat-data")) {
    features.add("stat-data");
    features.add("mvu");
  }
  if (markerSignals.mvu) features.add("mvu");

  const rawOpenings = rawOpeningsFromCard(card);
  const rawBySource = new Map(rawOpenings.map(opening => [
    opening.source + ":" + opening.sourceIndex,
    normalizedOpeningText(opening.value),
  ]));
  const hasHtmlCover = catalog.presets.some(preset =>
    preset.kind === "cover"
    && HTML_PATTERN.test(
      rawBySource.get(
        preset.sourceRef.source + ":" + preset.sourceRef.sourceIndex,
      ) || "",
    ));
  if (hasHtmlCover) features.add("html-cover");
  if (catalog.presets.some(preset => preset.kind === "interview")) {
    features.add("interview");
  }
  if (catalog.presets.some(preset => preset.kind === "workshop")) {
    features.add("workshop");
  }
  if (markerSignals.encryptedPlaceholder) {
    features.add("encrypted-placeholder");
  }
  if (worldbook.report.overlong) features.add("long-worldbook");
  if (worldbook.report.readTruncated) {
    features.add("worldbook-read-truncated");
  }
  if (catalog.presets.some(preset =>
    preset.contentLength >= LONG_OPENING_CHAR_THRESHOLD)) {
    features.add("long-opening");
  }
  if (rawOpenings.some(opening =>
    Array.from(normalizedOpeningText(opening.value)).length > MAX_OPENING_TEXT)) {
    features.add("opening-text-truncated");
  }
  return FEATURE_KEYS.filter(key => features.has(key));
}

function stableJson(value) {
  if (Array.isArray(value)) {
    return "[" + value.map(stableJson).join(",") + "]";
  }
  if (isPlainObject(value)) {
    return "{" + Object.keys(value).sort()
      .map(key => JSON.stringify(key) + ":" + stableJson(value[key]))
      .join(",") + "}";
  }
  return JSON.stringify(value);
}

function evidenceRefGrounded(field) {
  if (!Array.isArray(field?.valueCandidates)
    || !Array.isArray(field?.evidenceRefs)) {
    return false;
  }
  const fieldRefs = new Set(field.evidenceRefs.map(ref => stableJson(ref)));
  for (const candidate of field.valueCandidates) {
    if (!Array.isArray(candidate?.evidenceRefs)
      || candidate.evidenceRefs.length === 0) {
      return false;
    }
    for (const ref of candidate.evidenceRefs) {
      if (!fieldRefs.has(stableJson(ref))
        || typeof ref?.digest !== "string"
        || !/^sha256:[0-9a-f]{64}$/.test(ref.digest)) {
        return false;
      }
    }
  }
  return true;
}

function compareField({
  slotId,
  field,
  truthField,
  manualCompletion,
}) {
  const predictedKeys = normalizePredictedKeys(slotId, field);
  const ambiguous = field.status === "ambiguous";
  const base = {
    status: field.status,
    schemaValid: true,
    grounded: evidenceRefGrounded(field),
    candidateCount: field.valueCandidates.length,
    candidateValueCount: predictedKeys.size,
    expectedValueCount: truthField?.hasExpected === true
      ? truthField.expectedKeys.size
      : null,
    requiresAi: field.requiresAi === true,
    ambiguous,
    requiresAttention: field.status !== "ready" || field.requiresAi === true,
    manualCompletion: manualCompletion === true,
    truthCompared: truthField?.hasExpected === true,
  };
  if (!truthField?.hasExpected) {
    return {
      ...base,
      exactMatch: null,
      accurate: null,
      matchedValueCount: null,
      falsePositiveValues: null,
      falseNegativeValues: null,
      candidateHit: null,
      outcome: "unmeasured",
    };
  }
  let matchedValueCount = 0;
  for (const key of predictedKeys) {
    if (truthField.expectedKeys.has(key)) matchedValueCount += 1;
  }
  const falsePositiveValues = predictedKeys.size - matchedValueCount;
  const falseNegativeValues = truthField.expectedKeys.size - matchedValueCount;
  const candidateHit = truthField.expectedKeys.size > 0
    && matchedValueCount > 0;
  const exactMatch = falsePositiveValues === 0 && falseNegativeValues === 0;
  const accurate = exactMatch && !ambiguous;
  const outcome = ambiguous
    ? "ambiguous"
    : exactMatch
      ? "accurate"
      : falsePositiveValues > 0 && falseNegativeValues > 0
        ? "mixed-error"
        : falsePositiveValues > 0
          ? "false-positive"
          : falseNegativeValues > 0
            ? "false-negative"
            : "accurate";
  return {
    ...base,
    exactMatch,
    accurate,
    matchedValueCount,
    falsePositiveValues,
    falseNegativeValues,
    candidateHit,
    outcome,
  };
}

function emptyMetrics() {
  return {
    cases: 0,
    readyCases: 0,
    ambiguousCases: 0,
    missingCases: 0,
    unsupportedCases: 0,
    truthComparedCases: 0,
    candidateEligibleCases: 0,
    candidateHitCases: 0,
    accurateCases: 0,
    exactMatchCases: 0,
    matchedValues: 0,
    predictedValues: 0,
    expectedValues: 0,
    falsePositiveValues: 0,
    falseNegativeValues: 0,
    groundedCases: 0,
    groundingFailureCases: 0,
    schemaValidCases: 0,
    schemaInvalidCases: 0,
    requiresAttentionCases: 0,
    manualCompletionCases: 0,
  };
}

function addFieldMetrics(metrics, field) {
  metrics.cases += 1;
  if (field.status === "ready") metrics.readyCases += 1;
  if (field.status === "ambiguous") metrics.ambiguousCases += 1;
  if (field.status === "missing") metrics.missingCases += 1;
  if (field.status === "unsupported") metrics.unsupportedCases += 1;
  if (field.schemaValid) metrics.schemaValidCases += 1;
  else metrics.schemaInvalidCases += 1;
  if (field.grounded) metrics.groundedCases += 1;
  else metrics.groundingFailureCases += 1;
  if (field.truthCompared) {
    metrics.truthComparedCases += 1;
    if ((field.expectedValueCount ?? 0) > 0) {
      metrics.candidateEligibleCases += 1;
      if (field.candidateHit) metrics.candidateHitCases += 1;
    }
    if (field.accurate) metrics.accurateCases += 1;
    if (field.exactMatch) metrics.exactMatchCases += 1;
    metrics.matchedValues += field.matchedValueCount ?? 0;
    metrics.predictedValues += field.candidateValueCount;
    metrics.expectedValues += field.expectedValueCount ?? 0;
    metrics.falsePositiveValues += field.falsePositiveValues;
    metrics.falseNegativeValues += field.falseNegativeValues;
  }
  if (field.requiresAttention) metrics.requiresAttentionCases += 1;
  if (field.manualCompletion) metrics.manualCompletionCases += 1;
}

function finishMetrics(metrics) {
  const precision = ratio(metrics.matchedValues, metrics.predictedValues);
  const recall = ratio(metrics.matchedValues, metrics.expectedValues);
  const f1 = precision !== null
    && recall !== null
    && precision + recall > 0
    ? Number((2 * precision * recall / (precision + recall)).toFixed(6))
    : null;
  return {
    ...metrics,
    accuracyRate: ratio(metrics.accurateCases, metrics.truthComparedCases),
    exactMatchRate: ratio(metrics.exactMatchCases, metrics.truthComparedCases),
    candidateHitRate: ratio(
      metrics.candidateHitCases,
      metrics.candidateEligibleCases,
    ),
    precision,
    recall,
    f1,
    falsePositiveRate: ratio(
      metrics.falsePositiveValues,
      metrics.predictedValues,
    ),
    falseNegativeRate: ratio(
      metrics.falseNegativeValues,
      metrics.expectedValues,
    ),
    ambiguousRate: ratio(metrics.ambiguousCases, metrics.cases),
    attentionRate: ratio(metrics.requiresAttentionCases, metrics.cases),
    manualCompletionRate: ratio(metrics.manualCompletionCases, metrics.cases),
    groundingFailureRate: ratio(
      metrics.groundingFailureCases,
      metrics.cases,
    ),
    schemaInvalidRate: ratio(metrics.schemaInvalidCases, metrics.cases),
  };
}

function truthMetadataComparison({
  truthEntry,
  features,
  openingCount,
}) {
  if (!truthEntry) {
    return {
      matched: false,
      matchBy: [],
      requiredFeatures: [],
      missingFeatures: [],
      observedOnlyFeatures: features,
      expectedOpeningCount: null,
      openingCountMatches: null,
    };
  }
  const required = new Set(truthEntry.features);
  const missingFeatures = truthEntry.features.filter(feature =>
    !features.includes(feature));
  const observedOnlyFeatures = features.filter(feature =>
    !required.has(feature));
  return {
    matched: true,
    matchBy: [
      truthEntry.file ? "file" : null,
      truthEntry.digest ? "digest" : null,
      truthEntry.cardId ? "cardId" : null,
    ].filter(Boolean),
    requiredFeatures: [...truthEntry.features],
    missingFeatures,
    observedOnlyFeatures,
    expectedOpeningCount: truthEntry.openingCount,
    openingCountMatches: truthEntry.openingCount === null
      ? null
      : truthEntry.openingCount === openingCount,
  };
}

function failedCardReport({
  relativePath,
  fileDigest,
  cardId,
  errorCode,
  truthEntry,
}) {
  return {
    cardId,
    file: relativePath,
    fileDigest,
    status: "failed",
    error: { code: errorCode },
    features: [],
    opening: null,
    worldbook: null,
    fields: null,
    truth: truthEntry
      ? {
          matched: true,
          matchBy: [
            truthEntry.file ? "file" : null,
            truthEntry.digest ? "digest" : null,
            truthEntry.cardId ? "cardId" : null,
          ].filter(Boolean),
          requiredFeatures: [...truthEntry.features],
          missingFeatures: [...truthEntry.features],
          observedOnlyFeatures: [],
          expectedOpeningCount: truthEntry.openingCount,
          openingCountMatches: false,
        }
      : {
          matched: false,
          matchBy: [],
          requiredFeatures: [],
          missingFeatures: [],
          observedOnlyFeatures: [],
          expectedOpeningCount: null,
          openingCountMatches: null,
        },
    diagnostics: [],
  };
}

async function analyzeCardDescriptor(descriptor, truthEntry) {
  const {
    relativePath,
    fileDigest,
    cardId,
    rawCard,
    parseError,
    cardRevision,
  } = descriptor;
  if (parseError) {
    return failedCardReport({
      relativePath,
      fileDigest,
      cardId,
      errorCode: "CARD_JSON_INVALID",
      truthEntry,
    });
  }
  const card = cardDataFrom(rawCard);
  if (!card) {
    return {
      cardId,
      file: relativePath,
      fileDigest,
      status: "skipped",
      reasonCode: "NOT_CARD_JSON",
      features: [],
      opening: null,
      worldbook: null,
      fields: null,
      truth: truthEntry
        ? {
            matched: true,
            matchBy: [
              truthEntry.file ? "file" : null,
              truthEntry.digest ? "digest" : null,
              truthEntry.cardId ? "cardId" : null,
            ].filter(Boolean),
            requiredFeatures: [...truthEntry.features],
            missingFeatures: [...truthEntry.features],
            observedOnlyFeatures: [],
            expectedOpeningCount: truthEntry.openingCount,
            openingCountMatches: false,
          }
        : truthMetadataComparison({
            truthEntry: null,
            features: [],
            openingCount: 0,
          }),
      diagnostics: [],
    };
  }

  try {
    const worldbook = worldbookSummary(card);
    const tavern = createReadOnlyTavern({
      cardId,
      cardRevision,
      rawCard,
      entries: worldbook.entries,
    });
    const service = createOpeningAnalysisService({ tavern });
    const initial = await service.analyzeCard({ cardId });
    const chosen = chooseOpening(initial.openingCatalog, truthEntry);
    let analysis = initial;
    if (chosen.preset
      && initial.selectedOpening?.presetId !== chosen.preset.presetId) {
      analysis = await service.analyzeCard({
        cardId,
        selectedOpeningId: chosen.preset.presetId,
        selectedOpeningDigest: chosen.preset.contentDigest,
      });
    }
    validateOpeningExtraction(analysis.extraction, {
      allowedSourceIds: new Set(
        (analysis.sourceScope?.selectedSources ?? [])
          .map(source => source.sourceId),
      ),
      allowedOpeningIds: new Set(
        (analysis.openings ?? []).map(opening => opening.openingId),
      ),
    });

    const markerSignals = cardMarkerSignals(card);
    const features = observedFeatures({
      card,
      catalog: analysis.openingCatalog,
      worldbook,
      markerSignals,
    });
    const selected = analysis.selectedOpening ?? null;
    const selectedIndex = selected
      ? analysis.openingCatalog.presets.findIndex(item =>
          item.presetId === selected.presetId)
      : -1;
    const selectedReport = selectedIndex >= 0
      ? selectedOpeningReport(
          analysis.openingCatalog.presets[selectedIndex],
          chosen.source,
          selectedIndex,
        )
      : selectedOpeningReport(null, chosen.source);

    const fields = {};
    for (const slotId of TARGET_FIELD_SLOTS) {
      const field = analysis.extraction.fields.find(item =>
        item.slotId === slotId);
      if (!field) {
        throw new QualityInputError(
          "EXTRACTION_FIELD_MISSING",
          "validation",
        );
      }
      const truthField = truthEntry?.fields.get(slotId) ?? null;
      const manualCompletion = truthEntry?.manualCompletions.has(slotId)
        || truthField?.manualCompletion === true;
      fields[slotId] = compareField({
        slotId,
        field,
        truthField,
        manualCompletion,
      });
    }

    const openingKinds = Object.fromEntries(
      OPENING_KINDS.map(kind => [kind, 0]),
    );
    const stateSeeds = Object.fromEntries(
      STATE_SEED_KINDS.map(kind => [kind, 0]),
    );
    for (const preset of analysis.openingCatalog.presets) {
      openingKinds[preset.kind] = (openingKinds[preset.kind] ?? 0) + 1;
      stateSeeds[preset.stateSeed.kind] =
        (stateSeeds[preset.stateSeed.kind] ?? 0) + 1;
    }
    const opening = {
      count: analysis.openingCatalog.presetCount,
      truncated: analysis.openingCatalog.truncated,
      sourceCounts: analysis.openingCatalog.sourceCounts,
      kinds: openingKinds,
      stateSeeds,
      selected: selectedReport,
    };
    const diagnostics = [
      ...analysis.diagnostics,
      ...analysis.extraction.diagnostics,
    ].map(item => item.code).filter(Boolean);

    return {
      cardId,
      file: relativePath,
      fileDigest,
      status: "analyzed",
      features,
      opening,
      worldbook: worldbook.report,
      fields,
      truth: truthMetadataComparison({
        truthEntry,
        features,
        openingCount: opening.count,
      }),
      diagnostics: [...new Set(diagnostics)].sort(lexicalCompare),
    };
  } catch (error) {
    return failedCardReport({
      relativePath,
      fileDigest,
      cardId,
      errorCode: safeErrorCode(error, "CARD_ANALYSIS_FAILED"),
      truthEntry,
    });
  }
}

async function listJsonFiles({ cardsDir, excludedPaths }) {
  const files = [];
  async function walk(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((left, right) => lexicalCompare(left.name, right.name));
    for (const entry of entries) {
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      const absolute = path.join(directory, entry.name);
      let isFile = entry.isFile();
      let isDirectory = entry.isDirectory();
      if (entry.isSymbolicLink()) {
        const info = await stat(absolute);
        isFile = info.isFile();
        isDirectory = false;
      }
      if (isDirectory) {
        await walk(absolute);
      } else if (isFile
        && entry.name.toLowerCase().endsWith(".json")
        && !excludedPaths.has(path.resolve(absolute))) {
        files.push(absolute);
      }
    }
  }
  await walk(cardsDir);
  return files;
}

function descriptorCardId(relativePath, fileDigest) {
  return "card:" + sha256(relativePath + "\0" + fileDigest).slice(7, 31);
}

async function readDescriptors({
  cardsDir,
  excludedPaths,
}) {
  const files = await listJsonFiles({ cardsDir, excludedPaths });
  if (!files.length) {
    throw new QualityInputError(
      "NO_CARD_JSON_FILES",
      "No readable .json card files were found under --cards-dir",
    );
  }
  const descriptors = [];
  for (const absolute of files) {
    const bytes = await readFile(absolute);
    const relativePath = path.relative(cardsDir, absolute)
      .split(path.sep)
      .join("/");
    const fileDigest = sha256(bytes);
    const cardId = descriptorCardId(relativePath, fileDigest);
    let rawCard = null;
    let parseError = null;
    try {
      rawCard = JSON.parse(bytes.toString("utf8"));
    } catch (error) {
      parseError = safeFileCode(error, "JSON_INVALID");
    }
    descriptors.push({
      absolute,
      relativePath,
      fileDigest,
      cardId,
      rawCard,
      parseError,
      cardRevision: 1,
    });
  }
  return descriptors;
}

function truthSelectorMatches(entry, descriptor) {
  if (entry.file && entry.file !== descriptor.relativePath) return false;
  if (entry.digest && entry.digest !== descriptor.fileDigest) return false;
  if (entry.cardId && entry.cardId !== descriptor.cardId) return false;
  return true;
}

function matchTruthEntries(descriptors, truthEntries) {
  const matchedByDescriptor = new Map();
  const matchedTruthIndexes = new Set();
  const unmatchedTruthEntryIndexes = [];
  for (const truthEntry of truthEntries) {
    const matches = descriptors
      .map((descriptor, descriptorIndex) => ({ descriptor, descriptorIndex }))
      .filter(({ descriptor }) =>
        truthSelectorMatches(truthEntry, descriptor));
    if (matches.length === 0) {
      unmatchedTruthEntryIndexes.push(truthEntry.index);
      continue;
    }
    if (matches.length > 1) {
      throw new QualityInputError(
        "TRUTH_SELECTOR_AMBIGUOUS",
        "Truth entry " + truthEntry.index + " matches multiple cards",
      );
    }
    const { descriptorIndex } = matches[0];
    if (matchedByDescriptor.has(descriptorIndex)) {
      throw new QualityInputError(
        "TRUTH_CARD_DUPLICATE",
        "Multiple truth entries match the same card",
      );
    }
    matchedByDescriptor.set(descriptorIndex, truthEntry);
    matchedTruthIndexes.add(truthEntry.index);
  }
  return {
    matchedByDescriptor,
    matchedTruthIndexes,
    unmatchedTruthEntryIndexes,
  };
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function worker() {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  }
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker(),
  );
  await Promise.all(workers);
  return results;
}

function buildSummary(cards, truth) {
  const analyzed = cards.filter(card => card.status === "analyzed");
  const skippedCount = cards.filter(card => card.status === "skipped").length;
  const failedCount = cards.filter(card => card.status === "failed").length;
  const features = Object.fromEntries(FEATURE_KEYS.map(key => [key, 0]));
  const openingKinds = Object.fromEntries(
    OPENING_KINDS.map(kind => [kind, 0]),
  );
  const stateSeeds = Object.fromEntries(
    STATE_SEED_KINDS.map(kind => [kind, 0]),
  );
  const fieldMetrics = Object.fromEntries(
    TARGET_FIELD_SLOTS.map(slotId => [slotId, emptyMetrics()]),
  );
  const overallMetrics = emptyMetrics();

  for (const card of analyzed) {
    for (const feature of card.features) {
      features[feature] = (features[feature] ?? 0) + 1;
    }
    for (const kind of OPENING_KINDS) {
      openingKinds[kind] += card.opening.kinds[kind] ?? 0;
    }
    for (const kind of STATE_SEED_KINDS) {
      stateSeeds[kind] += card.opening.stateSeeds[kind] ?? 0;
    }
    for (const slotId of TARGET_FIELD_SLOTS) {
      const field = card.fields[slotId];
      addFieldMetrics(fieldMetrics[slotId], field);
      addFieldMetrics(overallMetrics, field);
    }
  }
  const fields = {
    overall: finishMetrics(overallMetrics),
  };
  for (const slotId of TARGET_FIELD_SLOTS) {
    fields[slotId] = finishMetrics(fieldMetrics[slotId]);
  }

  const featureMismatchCount = analyzed.filter(card =>
    card.truth.matched && card.truth.missingFeatures.length > 0).length;
  const openingCountMismatchCount = analyzed.filter(card =>
    card.truth.matched && card.truth.openingCountMatches === false).length;
  const truthMatchedNonAnalyzedCount = cards.filter(card =>
    card.truth.matched && card.status !== "analyzed").length;
  const schemaFailureCount = cards.filter(card =>
    card.status === "failed"
    && typeof card.error?.code === "string"
    && card.error.code.startsWith("OPENING_EXTRACTION_")).length;
  const groundingFailureCount = fields.overall.groundingFailureCases;
  const schemaInvalidCaseCount = fields.overall.schemaInvalidCases;
  const fieldGatePassed = groundingFailureCount === 0
    && schemaInvalidCaseCount === 0;
  const technicalGatePassed = failedCount === 0
    && truth.unmatchedTruthCount === 0
    && truthMatchedNonAnalyzedCount === 0
    && featureMismatchCount === 0
    && openingCountMismatchCount === 0
    && fieldGatePassed;

  return {
    cardCount: cards.length,
    analyzedCount: analyzed.length,
    skippedCount,
    failedCount,
    analysisFailureRate: ratio(failedCount, cards.length),
    schemaValidation: {
      inspectedCardCount: cards.length,
      validatedCardCount: analyzed.length,
      failureCount: schemaFailureCount,
      failureRate: ratio(schemaFailureCount, cards.length),
    },
    evidenceGrounding: {
      fieldCases: fields.overall.cases,
      groundedCases: fields.overall.groundedCases,
      failureCases: groundingFailureCount,
      failureRate: fields.overall.groundingFailureRate,
    },
    fieldGate: {
      passed: fieldGatePassed,
      schemaInvalidCases: schemaInvalidCaseCount,
      groundingFailureCases: groundingFailureCount,
    },
    features,
    openingKinds,
    stateSeeds,
    fields,
    truthFeatureMismatchCount: featureMismatchCount,
    truthOpeningCountMismatchCount: openingCountMismatchCount,
    truthMatchedNonAnalyzedCount,
    gatePassed: technicalGatePassed,
  };
}

function assertOutputPathSafe({
  outputPath,
  cardsDir,
  truthPath,
}) {
  const resolved = path.resolve(outputPath);
  if (isWithin(resolved, REPOSITORY_ROOT)) {
    throw new QualityUsageError(
      "OUTPUT_INSIDE_REPOSITORY",
      "--output must point outside the repository",
    );
  }
  if (isWithin(resolved, cardsDir)) {
    throw new QualityUsageError(
      "OUTPUT_INSIDE_CARDS_DIRECTORY",
      "--output must not write into --cards-dir",
    );
  }
  if (truthPath && resolved === truthPath) {
    throw new QualityUsageError(
      "OUTPUT_OVERWRITES_TRUTH",
      "--output must not overwrite --truth",
    );
  }
  const forbidden = [
    path.parse(resolved).root,
    os.homedir(),
    os.tmpdir(),
  ];
  if (forbidden.includes(resolved)) {
    throw new QualityUsageError(
      "OUTPUT_PATH_UNSAFE",
      "--output must be a file path, not a root or shared directory",
    );
  }
  return resolved;
}

async function writeReportFile({
  outputPath,
  report,
  cardsDir,
  truthPath,
}) {
  const resolved = assertOutputPathSafe({
    outputPath,
    cardsDir,
    truthPath,
  });
  const parent = path.dirname(resolved);
  await mkdir(parent, { recursive: true });
  const realParent = await realpath(parent);
  if (isWithin(realParent, REPOSITORY_ROOT)
    || isWithin(realParent, cardsDir)) {
    throw new QualityUsageError(
      "OUTPUT_PARENT_UNSAFE",
      "--output parent resolves inside a protected directory",
    );
  }
  let existingRealPath = null;
  try {
    existingRealPath = await realpath(resolved);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  if (existingRealPath
    && (isWithin(existingRealPath, REPOSITORY_ROOT)
      || isWithin(existingRealPath, cardsDir))) {
    throw new QualityUsageError(
      "OUTPUT_SYMLINK_UNSAFE",
      "--output resolves inside a protected directory",
    );
  }
  await writeFile(resolved, JSON.stringify(report, null, 2) + "\n", "utf8");
  return resolved;
}

export async function runQualityMatrix({
  cardsDir,
  truthPath = null,
  outputPath = null,
} = {}) {
  if (typeof cardsDir !== "string" || !cardsDir.trim()) {
    throw new QualityUsageError(
      "CARDS_DIR_REQUIRED",
      "--cards-dir is required",
    );
  }
  const resolvedCardsDir = path.resolve(cardsDir);
  let directoryInfo;
  try {
    directoryInfo = await stat(resolvedCardsDir);
  } catch {
    throw new QualityInputError(
      "CARDS_DIR_UNREADABLE",
      "--cards-dir does not exist or cannot be read",
    );
  }
  if (!directoryInfo.isDirectory()) {
    throw new QualityInputError(
      "CARDS_DIR_NOT_DIRECTORY",
      "--cards-dir must be a directory",
    );
  }
  const resolvedTruthPath = truthPath ? path.resolve(truthPath) : null;
  if (outputPath) {
    assertOutputPathSafe({
      outputPath,
      cardsDir: resolvedCardsDir,
      truthPath: resolvedTruthPath,
    });
  }

  const truth = resolvedTruthPath
    ? await readTruth(resolvedTruthPath)
    : { digest: null, entries: [] };
  const descriptors = await readDescriptors({
    cardsDir: resolvedCardsDir,
    excludedPaths: new Set(
      resolvedTruthPath ? [resolvedTruthPath] : [],
    ),
  });
  const matching = matchTruthEntries(descriptors, truth.entries);
  const cards = await mapWithConcurrency(
    descriptors,
    ANALYSIS_CONCURRENCY,
    (descriptor, index) =>
      analyzeCardDescriptor(
        descriptor,
        matching.matchedByDescriptor.get(index) ?? null,
      ),
  );
  cards.sort((left, right) => lexicalCompare(left.file, right.file));

  const analyzedCount = cards.filter(card => card.status === "analyzed").length;
  const summary = buildSummary(cards, {
    unmatchedTruthCount: matching.unmatchedTruthEntryIndexes.length,
  });
  const report = {
    schemaVersion: QUALITY_REPORT_SCHEMA_VERSION,
    kind: "flyleaf-workbench-9d-quality-matrix",
    contentPolicy: {
      cardBodiesIncluded: false,
      candidateValuesIncluded: false,
      truthValuesIncluded: false,
      modelCallsAllowed: false,
      cardDirectoryMutated: false,
    },
    thresholds: {
      longWorldbookEntryCount: LONG_WORLDBOOK_ENTRY_THRESHOLD,
      longWorldbookCharacters: LONG_WORLDBOOK_CHAR_THRESHOLD,
      longOpeningCharacters: LONG_OPENING_CHAR_THRESHOLD,
      openingTextLimit: MAX_OPENING_TEXT,
      worldbookReadLimit: WORLDBOOK_READ_LIMIT,
    },
    metricDefinitions: {
      accurateCases:
        "truth-compared cases with exact value-set match and non-ambiguous extraction",
      falsePositiveValues:
        "truth-compared predicted values absent from the truth value set",
      falseNegativeValues:
        "truth-compared truth values absent from predicted candidates",
      precision:
        "matched truth values divided by all predicted values across truth-compared fields",
      recall:
        "matched truth values divided by all expected truth values across truth-compared fields",
      f1:
        "harmonic mean of aggregate precision and recall; null when undefined",
      candidateHitRate:
        "truth-compared fields with at least one expected value where any predicted value matched",
      groundedCases:
        "fields whose every candidate evidence reference is present in field evidence with a SHA-256 digest",
      schemaFailureRate:
        "cards whose extraction failed local schema validation",
      ambiguousCases:
        "extraction fields whose status is ambiguous",
      manualCompletionCases:
        "truth-declared manualCompletion fields or manualCompletions entries",
      requiresAttentionCases:
        "extraction fields that are non-ready or require AI",
      openingCount:
        "opening catalog presets after card reading; all openings are classified",
      fieldEvaluationOpening:
        "truth-selected opening, or first narrative, first midstory, then first preset",
    },
    inputs: {
      cardsDirectoryReadOnly: true,
      truthProvided: Boolean(resolvedTruthPath),
      truthSchemaVersion: resolvedTruthPath
        ? QUALITY_TRUTH_SCHEMA_VERSION
        : null,
      truthFileDigest: truth.digest,
    },
    summary,
    truth: {
      provided: Boolean(resolvedTruthPath),
      schemaVersion: resolvedTruthPath ? QUALITY_TRUTH_SCHEMA_VERSION : null,
      digest: truth.digest,
      declaredCardCount: truth.entries.length,
      matchedCardCount: truth.entries.length
        - matching.unmatchedTruthEntryIndexes.length,
      cardsWithoutTruthCount: descriptors.length
        - matching.matchedByDescriptor.size,
      unmatchedTruthCount: matching.unmatchedTruthEntryIndexes.length,
      unmatchedTruthEntryIndexes: matching.unmatchedTruthEntryIndexes,
      featureMismatchCount: summary.truthFeatureMismatchCount,
      openingCountMismatchCount: summary.truthOpeningCountMismatchCount,
      matchedNonAnalyzedCount: summary.truthMatchedNonAnalyzedCount,
      comparedFieldCount: TARGET_FIELD_SLOTS.reduce(
        (total, slotId) =>
          total + summary.fields[slotId].truthComparedCases,
        0,
      ),
    },
    cards,
  };
  let writtenTo = null;
  if (outputPath) {
    writtenTo = await writeReportFile({
      outputPath,
      report,
      cardsDir: resolvedCardsDir,
      truthPath: resolvedTruthPath,
    });
  }
  return {
    report,
    outputPath: writtenTo,
    analyzedCount,
  };
}

export function parseCliArgs(argv = []) {
  const parsed = {
    help: false,
    cardsDir: null,
    truthPath: null,
    outputPath: null,
  };
  const allowed = new Map([
    ["--cards-dir", "cardsDir"],
    ["--truth", "truthPath"],
    ["--output", "outputPath"],
  ]);
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--help" || argument === "-h") {
      parsed.help = true;
      continue;
    }
    if (!argument.startsWith("--")) {
      throw new QualityUsageError(
        "ARGUMENT_UNEXPECTED",
        "Unexpected positional argument",
      );
    }
    const equals = argument.indexOf("=");
    const name = equals >= 0 ? argument.slice(0, equals) : argument;
    const key = allowed.get(name);
    if (!key) {
      throw new QualityUsageError(
        "ARGUMENT_UNKNOWN",
        "Unknown option: " + name,
      );
    }
    if (parsed[key] !== null) {
      throw new QualityUsageError(
        "ARGUMENT_DUPLICATE",
        "Duplicate option: " + name,
      );
    }
    let value;
    if (equals >= 0) {
      value = argument.slice(equals + 1);
    } else {
      value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new QualityUsageError(
          "ARGUMENT_VALUE_REQUIRED",
          "Missing value for " + name,
        );
      }
      index += 1;
    }
    if (!value) {
      throw new QualityUsageError(
        "ARGUMENT_VALUE_REQUIRED",
        "Missing value for " + name,
      );
    }
    parsed[key] = value;
  }
  if (!parsed.help && !parsed.cardsDir) {
    throw new QualityUsageError(
      "CARDS_DIR_REQUIRED",
      "--cards-dir is required",
    );
  }
  return parsed;
}

function usageText() {
  return [
    "Usage:",
    "  node scripts/acceptance-9d-quality.mjs --cards-dir=<dir> [--truth=<json>] [--output=<json>]",
    "",
    "Options:",
    "  --cards-dir  Read-only directory containing real card JSON files (recursive).",
    "  --truth      Optional manual truth JSON; compared by file, digest, or cardId.",
    "  --output     Optional report file path outside the repository and cards directory.",
    "  --help       Show this help.",
    "",
    "Truth schema:",
    '  { "schemaVersion": 1, "cards": [{ "file": "relative.json",',
    '      "features": ["single-opening"], "openingIndex": 0,',
    '      "manualCompletions": ["scene.time"],',
    '      "fields": { "scene.location": { "expected": ["..."],',
    '        "manualCompletion": false } } }] }',
    "",
    "Reports contain only classifications, counts, digests, and status codes.",
  ].join("\n");
}

async function main(argv = process.argv.slice(2)) {
  let args;
  try {
    args = parseCliArgs(argv);
  } catch (error) {
    process.stderr.write((error.message || "Invalid arguments") + "\n\n" + usageText() + "\n");
    return 2;
  }
  if (args.help) {
    process.stdout.write(usageText() + "\n");
    return 0;
  }
  try {
    const result = await runQualityMatrix({
      cardsDir: args.cardsDir,
      truthPath: args.truthPath,
      outputPath: args.outputPath,
    });
    process.stdout.write(JSON.stringify(result.report, null, 2) + "\n");
    return result.report.summary.gatePassed ? 0 : 1;
  } catch (error) {
    const message = error instanceof QualityInputError
      || error instanceof QualityUsageError
      ? error.message
      : "Quality matrix failed";
    process.stderr.write(message + "\n");
    return error instanceof QualityUsageError ? 2 : 1;
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === SCRIPT_PATH) {
  process.exitCode = await main();
}
