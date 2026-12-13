import { createHash } from "node:crypto";

import {
  openingPresetRefFromAnalysis,
  openingPresetRefMatchesAnalysis,
  validateOpeningPresetRef,
} from "./opening-selection.mjs";

export const STARTING_PACKAGE_DRAFT_SCHEMA_VERSION = 3;
export const LEGACY_STARTING_PACKAGE_DRAFT_SCHEMA_VERSION = 2;

const MODES = Object.freeze(["scene", "sandbox"]);
const SUGGESTED_BY = Object.freeze([
  "card",
  "worldbook",
  "derived",
  "ai",
  "player",
]);
const CONFLICT_SEVERITIES = Object.freeze([
  "technical",
  "narrative",
  "info",
]);
const SOURCE_KINDS = Object.freeze([
  "card-worldbook",
  "standalone-worldbook",
]);
const CORE_PATHS = Object.freeze([
  "core.protagonist.displayName",
  "core.protagonist.identity",
  "core.scene.location",
  "core.scene.time",
  "core.scene.situation",
  "core.cast.present",
  "core.relationships",
]);
const IDENTIFIER = /^[a-z][a-z0-9._-]{0,95}$/;
const SEMVER = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-((?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const ENGINE_FAMILY = /^[^\s:]{1,128}:[a-z][a-z0-9._-]{0,63}$/;
const SHA256 = /^sha256:[0-9a-f]{64}$/;
const UNSAFE_MODULE_TEXT = /(?:<\s*\/?\s*(?:script|iframe|object|embed|style|link|meta)\b|javascript\s*:|data\s*:\s*text\/html|on[a-z]+\s*=)/i;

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

function cloneJson(value) {
  return structuredClone(value);
}

function assertJsonValue(value, path = "$", active = new WeakSet()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw draftError("INVALID_STARTING_PACKAGE_DRAFT", "Non-finite number at " + path);
    }
    return;
  }
  if (typeof value !== "object") {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT", "Unsupported JSON value at " + path);
  }
  if (active.has(value)) {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT", "Circular value at " + path);
  }

  active.add(value);
  try {
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.hasOwn(value, index)) {
          throw draftError("INVALID_STARTING_PACKAGE_DRAFT", "Sparse array at " + path);
        }
        assertJsonValue(value[index], path + "[" + index + "]", active);
      }
      if (Reflect.ownKeys(value).some(key =>
        key !== "length"
        && !(typeof key === "string"
          && /^(0|[1-9][0-9]*)$/.test(key)
          && Number(key) < value.length))) {
        throw draftError("INVALID_STARTING_PACKAGE_DRAFT", "Non-index array properties at " + path);
      }
      return;
    }
    if (!isPlainObject(value)) {
      throw draftError("INVALID_STARTING_PACKAGE_DRAFT", "Non-plain object at " + path);
    }
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== "string") {
        throw draftError("INVALID_STARTING_PACKAGE_DRAFT", "Symbol object key at " + path);
      }
      assertJsonValue(value[key], path + "." + key, active);
    }
  } finally {
    active.delete(value);
  }
}

function assertSafeModuleValue(value, path) {
  if (typeof value === "string") {
    if (UNSAFE_MODULE_TEXT.test(value)) {
      throw draftError(
        "INVALID_STARTING_PACKAGE_MODULE_CONTENT",
        "Executable or HTML content is not allowed at " + path,
      );
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertSafeModuleValue(item, path + "[" + index + "]"));
    return;
  }
  if (isPlainObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      assertSafeModuleValue(item, path + "." + key);
    }
  }
}

function exactKeys(value, keys, label) {
  if (!isPlainObject(value)) {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT", label + " must be an object");
  }
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length
    || actual.some((key, index) => key !== expected[index])) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      label + " contains missing or unsupported fields",
    );
  }
}

function text(value, label, limit, { required = false, trim = true } = {}) {
  if (typeof value !== "string") {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT", label + " must be a string");
  }
  const normalized = trim ? value.replace(/\r\n?/g, "\n").trim() : value;
  if (required && !normalized.trim()) {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT", label + " is required");
  }
  if (normalized.length > limit) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      label + " exceeds " + limit + " characters",
    );
  }
  return normalized;
}

function opaqueId(value, label) {
  return text(value, label, 160, { required: true });
}

function identifier(value, label) {
  if (typeof value !== "string" || !IDENTIFIER.test(value)) {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT", label + " is not a valid identifier");
  }
  return value;
}

function semver(value, label) {
  if (typeof value !== "string" || !SEMVER.test(value)) {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT", label + " is not valid semver");
  }
  return value;
}

function digest(value, label) {
  if (typeof value !== "string" || !SHA256.test(value)) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      label + " must be a lowercase SHA-256 digest",
    );
  }
  return value;
}

function cardRevision(value, label) {
  if (typeof value === "string") {
    return text(value, label, 512, { required: true });
  }
  if (!Number.isSafeInteger(value) || value < 0) {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT", label + " is invalid");
  }
  return value;
}

function stringList(value, label, maxItems, itemLimit) {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      label + " must be an array with at most " + maxItems + " items",
    );
  }
  return value.map((item, index) =>
    text(item, label + " item " + (index + 1), itemLimit, { required: true }),
  );
}

function normalizeTarget(value, { trim = true } = {}) {
  if (value === null) return null;
  exactKeys(value, [
    "cardId",
    "cardRevision",
    "engineFamily",
    "engineVersion",
    "gameMode",
    "variableSchemaId",
    "variableSchemaVersion",
    "adapterId",
    "adapterVersion",
    "capabilityDigest",
  ], "target");
  const engineFamily = text(value.engineFamily, "target.engineFamily", 193, {
    required: true,
    trim,
  });
  if (!ENGINE_FAMILY.test(engineFamily)) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      "target.engineFamily is invalid",
    );
  }
  return {
    cardId: text(value.cardId, "target.cardId", 512, { required: true, trim }),
    cardRevision: cardRevision(value.cardRevision, "target.cardRevision"),
    engineFamily,
    engineVersion: semver(value.engineVersion, "target.engineVersion"),
    gameMode: identifier(value.gameMode, "target.gameMode"),
    variableSchemaId: identifier(value.variableSchemaId, "target.variableSchemaId"),
    variableSchemaVersion: semver(
      value.variableSchemaVersion,
      "target.variableSchemaVersion",
    ),
    adapterId: identifier(value.adapterId, "target.adapterId"),
    adapterVersion: semver(value.adapterVersion, "target.adapterVersion"),
    capabilityDigest: digest(value.capabilityDigest, "target.capabilityDigest"),
  };
}

function normalizeCore(value, { trim = true } = {}) {
  exactKeys(value, ["protagonist", "scene", "cast", "relationships"], "core");
  exactKeys(value.protagonist, ["displayName", "identity"], "core.protagonist");
  exactKeys(value.scene, ["location", "time", "situation"], "core.scene");
  exactKeys(value.cast, ["present"], "core.cast");
  if (!Array.isArray(value.relationships) || value.relationships.length > 12) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      "core.relationships must be an array with at most 12 items",
    );
  }
  return {
    protagonist: {
      displayName: text(value.protagonist.displayName, "core.protagonist.displayName", 120, {
        trim,
      }),
      identity: text(value.protagonist.identity, "core.protagonist.identity", 240, {
        trim,
      }),
    },
    scene: {
      location: text(value.scene.location, "core.scene.location", 240, { trim }),
      time: text(value.scene.time, "core.scene.time", 160, { trim }),
      situation: text(value.scene.situation, "core.scene.situation", 600, { trim }),
    },
    cast: {
      present: stringList(value.cast.present, "core.cast.present", 12, 120),
    },
    relationships: value.relationships.map((relationship, index) => {
      exactKeys(
        relationship,
        ["person", "relation"],
        "core.relationships item " + (index + 1),
      );
      return {
        person: text(relationship.person, "relationship person " + (index + 1), 120, {
          required: true,
          trim,
        }),
        relation: text(
          relationship.relation,
          "relationship description " + (index + 1),
          240,
          { required: true, trim },
        ),
      };
    }),
  };
}

function normalizeModules(value, { trim = true } = {}) {
  if (!Array.isArray(value) || value.length > 32) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      "modules must be an array with at most 32 items",
    );
  }
  const moduleIds = new Set();
  return value.map((module, index) => {
    exactKeys(
      module,
      ["moduleId", "moduleVersion", "enabled", "values"],
      "module " + (index + 1),
    );
    const moduleId = identifier(module.moduleId, "module.moduleId");
    if (moduleIds.has(moduleId)) {
      throw draftError(
        "INVALID_STARTING_PACKAGE_DRAFT",
        "Duplicate moduleId " + moduleId,
      );
    }
    moduleIds.add(moduleId);
    if (typeof module.enabled !== "boolean") {
      throw draftError(
        "INVALID_STARTING_PACKAGE_DRAFT",
        "module.enabled must be a boolean",
      );
    }
    if (!isPlainObject(module.values)
      || Object.keys(module.values).length > 128) {
      throw draftError(
        "INVALID_STARTING_PACKAGE_DRAFT",
        "module.values must be an object with at most 128 properties",
      );
    }
    assertJsonValue(module.values, "modules[" + index + "].values");
    assertSafeModuleValue(module.values, "modules[" + index + "].values");
    return {
      moduleId,
      moduleVersion: semver(module.moduleVersion, "module.moduleVersion"),
      enabled: module.enabled,
      values: trim ? cloneJson(module.values) : module.values,
    };
  });
}

function normalizeSourceRefs(value, { trim = true } = {}) {
  if (!Array.isArray(value) || value.length > 6) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      "provenance.sourceRefs must be an array with at most 6 items",
    );
  }
  return value.map((source, index) => {
    exactKeys(source, ["sourceId", "kind", "name", "entryCount"], "sourceRef " + (index + 1));
    if (!SOURCE_KINDS.includes(source.kind)
      || !Number.isSafeInteger(source.entryCount)
      || source.entryCount < 0) {
      throw draftError(
        "INVALID_STARTING_PACKAGE_DRAFT",
        "sourceRef " + (index + 1) + " metadata is invalid",
      );
    }
    return {
      sourceId: text(source.sourceId, "sourceRef.sourceId", 512, { required: true, trim }),
      kind: source.kind,
      name: text(source.name, "sourceRef.name", 256, { required: true, trim }),
      entryCount: source.entryCount,
    };
  });
}

function normalizeEntryRefs(value, { trim = true } = {}) {
  if (!Array.isArray(value) || value.length > 1024) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      "provenance.entryRefs must be an array with at most 1024 items",
    );
  }
  return value.map((entry, index) => {
    exactKeys(entry, ["sourceId", "entryId", "digest", "title"], "entryRef " + (index + 1));
    return {
      sourceId: text(entry.sourceId, "entryRef.sourceId", 512, { required: true, trim }),
      entryId: text(entry.entryId, "entryRef.entryId", 256, { required: true, trim }),
      digest: digest(entry.digest, "entryRef.digest"),
      title: text(entry.title, "entryRef.title", 256, { required: true, trim }),
    };
  });
}

function normalizeFieldSourceRefs(value) {
  if (!Array.isArray(value) || value.length > 6) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      "field provenance sourceRefs must be an array with at most 6 items",
    );
  }
  return value.map((source, index) => {
    if (!isPlainObject(source)) {
      throw draftError(
        "INVALID_STARTING_PACKAGE_DRAFT",
        "field provenance sourceRef " + (index + 1) + " must be an object",
      );
    }
    const keys = Object.keys(source).sort();
    if (keys.length < 1
      || keys.length > 2
      || keys.some(key => !["sourceId", "entryId"].includes(key))
      || !keys.includes("sourceId")) {
      throw draftError(
        "INVALID_STARTING_PACKAGE_DRAFT",
        "field provenance sourceRef " + (index + 1) + " is invalid",
      );
    }
    return {
      sourceId: text(source.sourceId, "field sourceRef.sourceId", 512, {
        required: true,
      }),
      ...(Object.hasOwn(source, "entryId")
        ? { entryId: text(source.entryId, "field sourceRef.entryId", 256, {
          required: true,
        }) }
        : {}),
    };
  });
}

function pathExists(root, parts) {
  let current = root;
  for (const part of parts) {
    if (Array.isArray(current)) {
      if (!/^(0|[1-9][0-9]*)$/.test(part)) return false;
      const index = Number(part);
      if (index >= current.length) return false;
      current = current[index];
      continue;
    }
    if (!isPlainObject(current) || !Object.hasOwn(current, part)) return false;
    current = current[part];
  }
  return true;
}

function fieldPathExists(path, core, modules) {
  if (!path.startsWith("core.") && !path.startsWith("modules.")) return false;
  const parts = path.split(".");
  if (parts[0] === "core") {
    return pathExists(core, parts.slice(1));
  }
  const moduleId = parts[1];
  const module = modules.find(item => item.moduleId === moduleId);
  if (!module) return false;
  if (parts.length === 2) return true;
  return pathExists(module.values, parts.slice(2));
}

function normalizeFieldProvenance(value, label) {
  if (!isPlainObject(value)) {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT", label + " must be an object");
  }
  const allowedKeys = [
    "suggestedBy",
    "confirmedBy",
    "sourceRefs",
    "confidence",
    "aiCandidateId",
  ];
  const keys = Object.keys(value).sort();
  if (keys.some(key => !allowedKeys.includes(key))
    || !["suggestedBy", "confirmedBy", "sourceRefs", "confidence"]
      .every(key => keys.includes(key))) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      label + " contains missing or unsupported fields",
    );
  }
  if (!SUGGESTED_BY.includes(value.suggestedBy)) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      label + ".suggestedBy is invalid",
    );
  }
  if (value.confirmedBy !== "player") {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      label + ".confirmedBy must be player",
    );
  }
  if (typeof value.confidence !== "number"
    || !Number.isFinite(value.confidence)
    || value.confidence < 0
    || value.confidence > 1) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      label + ".confidence must be between 0 and 1",
    );
  }
  return {
    suggestedBy: value.suggestedBy,
    confirmedBy: "player",
    sourceRefs: normalizeFieldSourceRefs(value.sourceRefs),
    confidence: value.confidence,
    ...(Object.hasOwn(value, "aiCandidateId")
      ? { aiCandidateId: opaqueId(value.aiCandidateId, label + ".aiCandidateId") }
      : {}),
  };
}

function normalizeProvenance(value, { trim = true } = {}) {
  exactKeys(value, [
    "analysisId",
    "sourceDigest",
    "sourceRefs",
    "entryRefs",
    "fields",
  ], "provenance");
  if (!isPlainObject(value.fields) || Object.keys(value.fields).length > 256) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      "provenance.fields must be an object with at most 256 properties",
    );
  }
  return {
    analysisId: opaqueId(value.analysisId, "provenance.analysisId"),
    sourceDigest: digest(value.sourceDigest, "provenance.sourceDigest"),
    sourceRefs: normalizeSourceRefs(value.sourceRefs, { trim }),
    entryRefs: normalizeEntryRefs(value.entryRefs, { trim }),
    fields: value.fields,
  };
}

function normalizeValidation(value, { trim = true } = {}) {
  exactKeys(value, ["missing", "ambiguous", "conflicts", "unsupported"], "validation");
  const missing = stringList(value.missing, "validation.missing", 256, 256);
  const ambiguous = stringList(value.ambiguous, "validation.ambiguous", 256, 256);
  if (!Array.isArray(value.conflicts) || value.conflicts.length > 64) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      "validation.conflicts must be an array with at most 64 items",
    );
  }
  const conflicts = value.conflicts.map((conflict, index) => {
    exactKeys(
      conflict,
      ["path", "severity", "code", "message"],
      "validation conflict " + (index + 1),
    );
    if (!CONFLICT_SEVERITIES.includes(conflict.severity)) {
      throw draftError(
        "INVALID_STARTING_PACKAGE_DRAFT",
        "validation conflict severity is invalid",
      );
    }
    return {
      path: text(conflict.path, "conflict.path", 256, { required: true, trim }),
      severity: conflict.severity,
      code: identifier(conflict.code, "conflict.code"),
      message: text(conflict.message, "conflict.message", 500, {
        required: true,
        trim,
      }),
    };
  });
  if (!Array.isArray(value.unsupported) || value.unsupported.length > 32) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      "validation.unsupported must be an array with at most 32 items",
    );
  }
  const unsupported = value.unsupported.map((item, index) => {
    exactKeys(item, ["moduleId", "reason"], "unsupported module " + (index + 1));
    return {
      moduleId: identifier(item.moduleId, "unsupported.moduleId"),
      reason: text(item.reason, "unsupported.reason", 500, {
        required: true,
        trim,
      }),
    };
  });
  return { missing, ambiguous, conflicts, unsupported };
}

function normalizeDraft(value, { trim = true } = {}) {
  const currentKeys = [
    "schemaVersion",
    "draftId",
    "revision",
    "mode",
    "target",
    "core",
    "modules",
    "provenance",
    "validation",
    "savedAt",
  ];
  const legacy = value?.schemaVersion === LEGACY_STARTING_PACKAGE_DRAFT_SCHEMA_VERSION;
  exactKeys(
    value,
    legacy
      ? currentKeys
      : [...currentKeys, "openingPresetRef"],
    "startingPackageDraft",
  );
  if (![LEGACY_STARTING_PACKAGE_DRAFT_SCHEMA_VERSION,
    STARTING_PACKAGE_DRAFT_SCHEMA_VERSION].includes(value.schemaVersion)) {
    throw draftError(
      "UNSUPPORTED_STARTING_PACKAGE_DRAFT_SCHEMA",
      "Unsupported starting package draft schema version",
    );
  }
  if (!Number.isSafeInteger(value.revision) || value.revision < 1) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT_REVISION",
      "starting package draft revision is invalid",
    );
  }
  if (!MODES.includes(value.mode)) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT_MODE",
      "starting package draft mode is invalid",
    );
  }
  if (!Number.isSafeInteger(value.savedAt) || value.savedAt < 0) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT_SAVED_AT",
      "starting package draft savedAt is invalid",
    );
  }
  const target = normalizeTarget(value.target, { trim });
  const core = normalizeCore(value.core, { trim });
  const modules = normalizeModules(value.modules, { trim });
  const openingPresetRef = legacy
    ? null
    : value.openingPresetRef ?? null;
  validateOpeningPresetRef(openingPresetRef);
  if (value.mode === "sandbox" && target === null) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_TARGET",
      "Sandbox starting packages require a target",
    );
  }
  if (target === null && modules.length > 0) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_MODULES",
      "A scene starting package without a target cannot contain modules",
    );
  }
  const provenance = normalizeProvenance(value.provenance, { trim });
  if (!isPlainObject(provenance.fields)) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_PROVENANCE",
      "provenance.fields must be an object",
    );
  }
  const fields = {};
  for (const [path, field] of Object.entries(provenance.fields)) {
    if (!/^(?:core|modules)\.[A-Za-z0-9_.-]+$/.test(path)) {
      throw draftError(
        "INVALID_STARTING_PACKAGE_PROVENANCE",
        "Unknown provenance path " + path,
      );
    }
    if (!fieldPathExists(path, core, modules)) {
      throw draftError(
        "INVALID_STARTING_PACKAGE_PROVENANCE",
        "Provenance path does not exist: " + path,
      );
    }
    fields[path] = normalizeFieldProvenance(field, "provenance.fields." + path);
  }
  const normalized = {
    schemaVersion: STARTING_PACKAGE_DRAFT_SCHEMA_VERSION,
    draftId: opaqueId(value.draftId, "startingPackageDraft.draftId"),
    revision: value.revision,
    mode: value.mode,
    openingPresetRef,
    target,
    core,
    modules,
    provenance: {
      ...provenance,
      fields,
    },
    validation: normalizeValidation(value.validation, { trim }),
    savedAt: value.savedAt,
  };
  assertJsonValue(normalized);
  return normalized;
}

export function validateStartingPackageDraftV2(value) {
  if (!isPlainObject(value)) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_DRAFT",
      "Starting package draft must be an object",
    );
  }
  normalizeDraft(value, { trim: false });
  return true;
}

export function normalizeStartingPackageDraftV2(value) {
  return normalizeDraft(value, { trim: true });
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

export function startingPackageSourceDigest(analysis) {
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

function sourceRefsFromAnalysis(analysis) {
  return analysis.sourceScope.selectedSources.map(source => ({
    sourceId: source.sourceId,
    kind: source.kind === "card" ? "card-worldbook" : "standalone-worldbook",
    name: source.name,
    entryCount: source.entryCount,
  }));
}

function entryRefsFromAnalysis(analysis) {
  return analysis.sourceScope.selectedEntries.map(entry => ({
    sourceId: entry.sourceId,
    entryId: entry.entryId,
    digest: entry.digest,
    title: entry.title,
  }));
}

function inferredFieldProvenance(core, modules) {
  const fields = {};
  const coreValues = [
    ["core.protagonist.displayName", core.protagonist.displayName],
    ["core.protagonist.identity", core.protagonist.identity],
    ["core.scene.location", core.scene.location],
    ["core.scene.time", core.scene.time],
    ["core.scene.situation", core.scene.situation],
    ["core.cast.present", core.cast.present],
    ["core.relationships", core.relationships],
  ];
  for (const [path, value] of coreValues) {
    const present = Array.isArray(value) ? value.length > 0 : Boolean(value);
    fields[path] = {
      suggestedBy: present ? "player" : "derived",
      confirmedBy: "player",
      sourceRefs: [],
      confidence: present ? 1 : 0.25,
    };
  }
  for (const module of modules) {
    fields["modules." + module.moduleId] = {
      suggestedBy: Object.keys(module.values).length ? "player" : "derived",
      confirmedBy: "player",
      sourceRefs: [],
      confidence: Object.keys(module.values).length ? 1 : 0.25,
    };
  }
  return fields;
}

function missingCorePaths(core) {
  const missing = [];
  if (!core.protagonist.displayName.trim()) missing.push("core.protagonist.displayName");
  if (!core.scene.location.trim()) missing.push("core.scene.location");
  if (!core.scene.situation.trim()) missing.push("core.scene.situation");
  return missing;
}

function inferredValidation(core, analysis) {
  const ambiguous = new Set();
  const missing = new Set(missingCorePaths(core));
  const coreSlotIds = new Set([
    "protagonist.displayName",
    "protagonist.identity",
    "scene.location",
    "scene.time",
    "scene.situation",
    "cast.present",
    "relationships",
  ]);
  for (const slot of analysis.slotCandidates ?? []) {
    if (coreSlotIds.has(slot.slotId) && slot.status === "needs-choice") {
      ambiguous.add("core." + slot.slotId);
    }
  }
  for (const field of analysis.extraction?.fields || []) {
    if (!coreSlotIds.has(field.slotId)) continue;
    if (field.status === "ambiguous") {
      ambiguous.add("core." + field.slotId);
    }
  }
  return {
    missing: [...missing],
    ambiguous: [...ambiguous],
    conflicts: [],
    unsupported: [],
  };
}

function startingPackageDraftId(gameId, analysis) {
  return "starting-package:" + sha256(
    gameId.trim() + "\n" + analysis.card.cardId + "\n" + analysis.analysisId,
  ).slice(7, 31);
}

export function buildStartingPackageDraftRecord({
  gameId,
  analysis,
  existing = null,
  mode = "scene",
  target = null,
  core,
  modules = [],
  provenance = null,
  validation = null,
  extraMissing = [],
  savedAt = Date.now(),
} = {}) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw draftError("INVALID_GAME_ID", "A non-empty gameId is required");
  }
  if (!analysis
    || typeof analysis.analysisId !== "string"
    || !analysis.card
    || typeof analysis.card.cardId !== "string"
    || !analysis.sourceScope) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_ANALYSIS",
      "A complete opening analysis is required",
    );
  }
  if (!MODES.includes(mode)) {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT_MODE", "Starting package mode is invalid");
  }
  if (!Number.isSafeInteger(savedAt) || savedAt < 0) {
    throw draftError("INVALID_STARTING_PACKAGE_DRAFT_SAVED_AT", "savedAt is invalid");
  }
  if (existing !== null
    && (!isPlainObject(existing)
      || ![LEGACY_STARTING_PACKAGE_DRAFT_SCHEMA_VERSION,
        STARTING_PACKAGE_DRAFT_SCHEMA_VERSION].includes(existing.schemaVersion))) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_EXISTING",
      "An existing v2 starting package is required",
    );
  }
  const normalizedTarget = normalizeTarget(target);
  if (normalizedTarget !== null
    && (normalizedTarget.cardId !== analysis.card.cardId
      || normalizedTarget.cardRevision !== analysis.card.revision)) {
    throw draftError(
      "STARTING_PACKAGE_TARGET_CARD_MISMATCH",
      "Starting package target does not match the current card",
    );
  }
  const normalizedCore = normalizeCore(core);
  const normalizedModules = normalizeModules(modules);
  const openingPresetRef = openingPresetRefFromAnalysis(analysis);
  const sourceDigest = startingPackageSourceDigest(analysis);
  const computedProvenance = {
    analysisId: analysis.analysisId,
    sourceDigest,
    sourceRefs: sourceRefsFromAnalysis(analysis),
    entryRefs: entryRefsFromAnalysis(analysis),
    fields: inferredFieldProvenance(normalizedCore, normalizedModules),
  };
  let normalizedProvenance;
  if (provenance === null) {
    normalizedProvenance = computedProvenance;
  } else {
    if (!isPlainObject(provenance)
      || provenance.analysisId !== analysis.analysisId
      || provenance.sourceDigest !== sourceDigest) {
      throw draftError(
        "STARTING_PACKAGE_PROVENANCE_STALE",
        "Starting package provenance does not match the current analysis",
      );
    }
    normalizedProvenance = {
      ...computedProvenance,
      ...cloneJson(provenance),
      analysisId: analysis.analysisId,
      sourceDigest,
    };
  }
  const normalizedValidation = validation === null
    ? inferredValidation(normalizedCore, analysis)
    : cloneJson(validation);
  if (!Array.isArray(extraMissing)
    || extraMissing.some(item => typeof item !== "string" || !item.trim())) {
    throw draftError(
      "INVALID_STARTING_PACKAGE_VALIDATION",
      "extraMissing must contain non-empty paths",
    );
  }
  const mergedValidation = {
    ...normalizedValidation,
    missing: [...new Set([
      ...(normalizedValidation.missing ?? []),
      ...extraMissing.map(item => item.trim()),
    ])],
  };
  const draft = {
    schemaVersion: STARTING_PACKAGE_DRAFT_SCHEMA_VERSION,
    draftId: existing?.draftId ?? startingPackageDraftId(gameId, analysis),
    revision: existing === null ? 1 : existing.revision + 1,
    mode,
    openingPresetRef,
    target: normalizedTarget,
    core: normalizedCore,
    modules: normalizedModules,
    provenance: normalizedProvenance,
    validation: mergedValidation,
    savedAt,
  };
  return normalizeStartingPackageDraftV2(draft);
}

function sourceRefsFromSceneDraft(sceneDraft) {
  return sceneDraft.sourceRefs.map(source => ({
    sourceId: source.sourceId,
    kind: source.kind === "card" ? "card-worldbook" : "standalone-worldbook",
    name: source.name,
    entryCount: source.entryCount,
  }));
}

function suggestedByFromOrigin(origin) {
  if (origin === "player") return "player";
  if (origin === "card") return "card";
  if (origin === "worldbook") return "worldbook";
  return "derived";
}

function provenanceFieldsFromSceneDraft(sceneDraft) {
  const fields = {};
  for (const path of CORE_PATHS) {
    const origin = sceneDraft.origins[path.slice("core.".length)];
    fields[path] = {
      suggestedBy: suggestedByFromOrigin(origin),
      confirmedBy: "player",
      sourceRefs: [],
      confidence: origin === "player" ? 1 : origin === "derived" ? 0.25 : 0.8,
    };
  }
  return fields;
}

export function mapSceneDraftV1ToStartingPackageV2(sceneDraft, { gameId } = {}) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw draftError("INVALID_GAME_ID", "A non-empty gameId is required");
  }
  if (!isPlainObject(sceneDraft)) {
    throw draftError(
      "INVALID_SCENE_DRAFT",
      "A scene draft is required for v1 migration",
    );
  }
  const draft = {
    schemaVersion: STARTING_PACKAGE_DRAFT_SCHEMA_VERSION,
    draftId: "starting-package:" + sha256(
      gameId.trim() + "\n" + sceneDraft.cardId + "\n" + sceneDraft.analysisId,
    ).slice(7, 31),
    revision: 1,
    mode: "scene",
    openingPresetRef: sceneDraft.openingPresetRef ?? null,
    target: null,
    core: {
      protagonist: sceneDraft.values.protagonist,
      scene: sceneDraft.values.scene,
      cast: sceneDraft.values.cast,
      relationships: sceneDraft.values.relationships,
    },
    modules: [],
    provenance: {
      analysisId: sceneDraft.analysisId,
      sourceDigest: sceneDraft.sourceDigest,
      sourceRefs: sourceRefsFromSceneDraft(sceneDraft),
      entryRefs: sceneDraft.entryRefs,
      fields: provenanceFieldsFromSceneDraft(sceneDraft),
    },
    validation: {
      missing: missingCorePaths(sceneDraft.values),
      ambiguous: [],
      conflicts: [],
      unsupported: [],
    },
    savedAt: sceneDraft.savedAt,
  };
  return normalizeStartingPackageDraftV2(draft);
}

export function startingPackageDraftStaleReason(draft, analysis) {
  if (!draft || !analysis) return null;
  if (draft.provenance.analysisId !== analysis.analysisId) {
    return "人物卡、资料范围或来源内容已变化，旧起始包需要重新核对。";
  }
  if (draft.openingPresetRef !== undefined
    && !openingPresetRefMatchesAnalysis(
      draft.openingPresetRef ?? null,
      analysis,
    )) {
    return "本局选中的作者开场已经变化，旧起始包需要重新核对。";
  }
  if (draft.provenance.sourceDigest !== startingPackageSourceDigest(analysis)) {
    return "起始包来源摘要与当前资料不一致，需要重新核对。";
  }
  if (draft.target !== null) {
    if (draft.target.cardId !== analysis.card.cardId) {
      return "起始包目标人物卡已变化，旧配置不能直接沿用。";
    }
    if (draft.target.cardRevision !== analysis.card.revision) {
      return "人物卡 revision 已变化，起始包目标需要重新核对。";
    }
  }
  return null;
}
