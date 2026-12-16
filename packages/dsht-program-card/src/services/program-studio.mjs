import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import {
  resolveRuntimePresentation,
  validateRuntimePresentation,
} from "./runtime-presentation.mjs";
import {
  normalizeTargetCapabilitySnapshot,
} from "./target-capability-registry.mjs";

export const PROGRAM_STUDIO_SCHEMA_VERSION = 1;
export const PROGRAM_MODEL_SCHEMA_VERSION = 2;
export const PROGRAM_MODEL_LEGACY_SCHEMA_VERSION = 1;
export const PROGRAM_BUILD_SCHEMA_VERSION = 1;
export const PROGRAM_RELEASE_SCHEMA_VERSION = 1;
export const PROGRAM_BINDING_SCHEMA_VERSION = 1;
export const PROGRAM_STUDIO_RULE_VERSION = "program-studio-rules-v1";
export const PROGRAM_CONFIG_FORMAT = "dsht-program-config";
export const PROGRAM_CONFIG_SCHEMA_VERSION = 1;
export const PROGRAM_CONFIG_MAX_BYTES = 256 * 1024;
export const PROGRAM_STUDIO_COMPILER = Object.freeze({
  compilerId: "scene-program-compiler",
  compilerVersion: "1.0.0",
});
export const SCENE_RUNTIME_CONTRACT = Object.freeze({
  runtimeId: "dsht.scene-runtime",
  contractId: "dsht.scene-runtime.v1",
  contractVersion: 1,
});
export const SCENE_CORE_MODULE = Object.freeze({
  moduleId: "scene-core",
  moduleVersion: "1.0.0",
});

const MAX_MODEL_BYTES = 256 * 1024;
const MAX_BUILDS = 10;
const MAX_RELEASE_USAGE_REFS = 4096;
const MAX_TEXT = 240;
const MAX_SITUATION = 1200;
const MAX_LIST = 64;
const MAX_STATE_VARIABLES = 128;
const MAX_MODULES = 32;
const MAX_EVIDENCE = 32;
const SHA256 = /^sha256:[a-f\d]{64}$/;
const IDENTIFIER = /^[a-z][a-z\d._-]{0,95}$/;
const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[A-Za-z\d.-]+)?(?:\+[A-Za-z\d.-]+)?$/;
const STATE_PATH = /^[A-Za-z_][A-Za-z\d_.-]{0,127}$/;
const ERROR_CODE = /^[A-Z][A-Z\d_]{0,95}$/;
const MEDIA_TYPE = /^[a-z\d.+-/]{1,128}$/;

const USAGE_LEDGER_KEYS = [
  "schemaVersion",
  "releaseId",
  "releaseDigest",
  "usageProtocolVersion",
  "coverage",
  "refsRevision",
  "refs",
  "lastReconciledAt",
];

const USAGE_COVERAGE_KEYS = [
  "state",
  "trackedFromPublishedAt",
  "coverageStartedAt",
  "legacySessionsMayExist",
];

const USAGE_REF_KEYS = [
  "usageRefId",
  "sessionId",
  "gameId",
  "state",
  "reservedAt",
  "updatedAt",
];

const MODEL_KEYS = [
  "schemaVersion",
  "modelId",
  "modelRevision",
  "cardRef",
  "sourceSetRef",
  "engineProfileRef",
  "model",
  "provenance",
  "modelDigest",
  "createdAt",
  "updatedAt",
];

const LEGACY_MODEL_BODY_KEYS = [
  "protagonist",
  "scene",
  "cast",
  "relationships",
  "stateVariables",
  "modules",
  "allowedActions",
  "minimumRules",
  "limitations",
  "requiredConfirmations",
];

const LEGACY_EDITABLE_MODEL_BODY_KEYS = [
  "protagonist",
  "scene",
  "cast",
  "relationships",
  "stateVariables",
  "allowedActions",
  "minimumRules",
  "limitations",
  "requiredConfirmations",
];

const MODEL_BODY_KEYS = [
  "defaultTemplate",
  "presentation",
  "targetCapability",
  "stateVariables",
  "modules",
  "allowedActions",
  "minimumRules",
  "limitations",
  "requiredConfirmations",
];

const CONFIG_KEYS = [
  "format",
  "schemaVersion",
  "exportedAt",
  "cardRef",
  "sourceSetRef",
  "engineProfileRef",
  "target",
  "model",
];

const CONFIG_TARGET_KEYS = [
  "adapterId",
  "adapterVersion",
  "capabilityDigest",
  "enabledModuleIds",
];

const CONFIG_MODEL_KEYS = MODEL_BODY_KEYS.filter(key =>
  key !== "targetCapability");

const EDITABLE_MODEL_BODY_KEYS = [
  "defaultTemplate",
  "presentation",
  "stateVariables",
  "allowedActions",
  "minimumRules",
  "limitations",
  "requiredConfirmations",
];

const DEFAULT_TEMPLATE_KEYS = [
  "protagonist",
  "scene",
  "cast",
  "relationships",
];

const BUILD_KEYS = [
  "schemaVersion",
  "buildId",
  "modelRef",
  "compilerRef",
  "status",
  "inputDigest",
  "diagnostics",
  "buildDigest",
  "outputDigest",
  "moduleSummary",
  "runtimeRequirement",
  "errorCodes",
  "createdAt",
  "completedAt",
];

const RELEASE_KEYS = [
  "schemaVersion",
  "releaseId",
  "releaseVersion",
  "releaseDigest",
  "cardRef",
  "modelRef",
  "buildProvenance",
  "sourceSetRef",
  "runtimeContractRef",
  "modules",
  "compatibilityRequirements",
  "payload",
  "publishedAt",
  "lifecycleStatus",
];

function studioError(code, message, cause) {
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
      .filter(key => value[key] !== undefined)
      .sort()
      .map(key => JSON.stringify(key) + ":" + canonicalJson(value[key]))
      .join(",") + "}";
  }
  return JSON.stringify(value);
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

function digestOf(value) {
  return sha256(canonicalJson(value));
}

function exactKeys(value, allowed, label) {
  if (!isPlainObject(value)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " must be a plain object",
    );
  }
  const actual = Object.keys(value).sort();
  const expected = [...allowed].sort();
  if (actual.length !== expected.length
    || actual.some((key, index) => key !== expected[index])) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " contains missing or unsupported fields",
    );
  }
}

function optionalKeys(value, allowed, label) {
  if (!isPlainObject(value)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " must be a plain object",
    );
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        label + " contains an unsupported field: " + key,
      );
    }
  }
}

function boundedText(value, label, maxLength, { required = false } = {}) {
  if (typeof value !== "string") {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " must be a string",
    );
  }
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if (required && !normalized) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " is required",
    );
  }
  if (normalized.length > maxLength) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " exceeds " + maxLength + " characters",
    );
  }
  return normalized;
}

function opaqueId(value, label) {
  return boundedText(value, label, 160, { required: true });
}

function identifier(value, label) {
  if (typeof value !== "string" || !IDENTIFIER.test(value)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " is not a valid identifier",
    );
  }
  return value;
}

function semver(value, label) {
  if (typeof value !== "string" || !SEMVER.test(value)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " is not valid semver",
    );
  }
  return value;
}

function digest(value, label) {
  if (typeof value !== "string" || !SHA256.test(value)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " must be a lowercase SHA-256 digest",
    );
  }
  return value;
}

function timestamp(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " must be a non-negative safe integer",
    );
  }
  return value;
}

function positiveInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " must be a positive safe integer",
    );
  }
  return value;
}

function cardRevision(value, label) {
  if (typeof value === "string") {
    return boundedText(value, label, 512, { required: true });
  }
  if (!Number.isSafeInteger(value) || value < 0) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " must be a non-negative integer or a non-empty string",
    );
  }
  return value;
}

function textList(value, label, maxItems = MAX_LIST, maxLength = MAX_TEXT) {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " must be an array with at most " + maxItems + " items",
    );
  }
  return value.map((item, index) =>
    boundedText(item, label + " item " + (index + 1), maxLength, {
      required: true,
    }));
}

function uniqueTextList(value, label, maxItems = MAX_LIST, maxLength = MAX_TEXT) {
  const list = textList(value, label, maxItems, maxLength);
  const seen = new Set();
  for (const item of list) {
    const key = item.toLocaleLowerCase("zh-Hans-CN");
    if (seen.has(key)) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        label + " must not contain duplicates",
      );
    }
    seen.add(key);
  }
  return list;
}

function validateCardRef(value) {
  exactKeys(value, ["cardId", "cardRevision"], "cardRef");
  return {
    cardId: boundedText(value.cardId, "cardRef.cardId", 512, { required: true }),
    cardRevision: cardRevision(value.cardRevision, "cardRef.cardRevision"),
  };
}

function validateSourceRef(value, label) {
  exactKeys(value, ["sourceId", "kind", "name", "entryCount", "digest"], label);
  if (!["card", "standalone"].includes(value.kind)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + ".kind is invalid",
    );
  }
  if (!Number.isSafeInteger(value.entryCount)
    || value.entryCount < 0
    || value.entryCount > 1000000) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + ".entryCount is invalid",
    );
  }
  return {
    sourceId: opaqueId(value.sourceId, label + ".sourceId"),
    kind: value.kind,
    name: boundedText(value.name, label + ".name", 160, { required: true }),
    entryCount: value.entryCount,
    digest: digest(value.digest, label + ".digest"),
  };
}

function validateSourceSetRef(value) {
  exactKeys(value, ["sourceDigest", "sources", "ruleVersion"], "sourceSetRef");
  if (!Array.isArray(value.sources)
    || value.sources.length < 1
    || value.sources.length > 16) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "sourceSetRef.sources must contain 1 to 16 sources",
    );
  }
  const sources = value.sources.map((source, index) =>
    validateSourceRef(source, "sourceSetRef.sources[" + index + "]"));
  const seen = new Set();
  for (const source of sources) {
    if (seen.has(source.sourceId)) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "sourceSetRef.sources must not repeat a sourceId",
      );
    }
    seen.add(source.sourceId);
  }
  const sourceDigest = digest(value.sourceDigest, "sourceSetRef.sourceDigest");
  if (sourceDigest !== digestOf(sources)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "sourceSetRef.sourceDigest does not match its sources",
    );
  }
  return {
    sourceDigest,
    sources,
    ruleVersion: boundedText(value.ruleVersion, "sourceSetRef.ruleVersion", 80, {
      required: true,
    }),
  };
}

function validateEngineProfileRef(value) {
  exactKeys(value, ["profileId", "profileVersion", "contractVersion"], "engineProfileRef");
  return {
    profileId: identifier(value.profileId, "engineProfileRef.profileId"),
    profileVersion: semver(value.profileVersion, "engineProfileRef.profileVersion"),
    contractVersion: positiveInteger(
      value.contractVersion,
      "engineProfileRef.contractVersion",
    ),
  };
}

function configError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function normalizeProgramConfigInput(value) {
  if (!isPlainObject(value)) {
    throw configError(
      "PROGRAM_STUDIO_CONFIG_INVALID",
      "导入配置必须是 JSON 对象",
    );
  }
  let encoded;
  let cloned;
  try {
    encoded = JSON.stringify(value);
    cloned = JSON.parse(encoded);
  } catch (cause) {
    throw configError(
      "PROGRAM_STUDIO_CONFIG_INVALID",
      "导入配置不是可序列化的 JSON",
      cause,
    );
  }
  if (typeof encoded !== "string" || !isDeepStrictEqual(value, cloned)) {
    throw configError(
      "PROGRAM_STUDIO_CONFIG_INVALID",
      "导入配置必须是无损 JSON",
    );
  }
  if (Buffer.byteLength(encoded, "utf8") > PROGRAM_CONFIG_MAX_BYTES) {
    throw configError(
      "PROGRAM_STUDIO_CONFIG_TOO_LARGE",
      "导入配置超过 256 KiB 上限",
    );
  }
  return cloned;
}

function validateProgramConfigTarget(value) {
  if (value === null) return null;
  exactKeys(value, CONFIG_TARGET_KEYS, "programConfig.target");
  if (!Array.isArray(value.enabledModuleIds)
    || value.enabledModuleIds.length > MAX_MODULES) {
    throw configError(
      "PROGRAM_STUDIO_CONFIG_INVALID",
      "programConfig.target.enabledModuleIds 超出模块数量上限",
    );
  }
  const enabledModuleIds = value.enabledModuleIds.map((moduleId, index) =>
    identifier(
      moduleId,
      "programConfig.target.enabledModuleIds[" + index + "]",
    ));
  if (new Set(enabledModuleIds).size !== enabledModuleIds.length) {
    throw configError(
      "PROGRAM_STUDIO_CONFIG_INVALID",
      "programConfig.target.enabledModuleIds 不能重复",
    );
  }
  return {
    adapterId: identifier(
      value.adapterId,
      "programConfig.target.adapterId",
    ),
    adapterVersion: semver(
      value.adapterVersion,
      "programConfig.target.adapterVersion",
    ),
    capabilityDigest: digest(
      value.capabilityDigest,
      "programConfig.target.capabilityDigest",
    ),
    enabledModuleIds,
  };
}

function validateProgramConfigModelBody(value) {
  optionalKeys(value, CONFIG_MODEL_KEYS, "programConfig.model");
  for (const key of [
    "stateVariables",
    "modules",
    "allowedActions",
    "minimumRules",
    "limitations",
    "requiredConfirmations",
  ]) {
    if (!Object.hasOwn(value, key)) {
      throw configError(
        "PROGRAM_STUDIO_CONFIG_INVALID",
        "programConfig.model 缺少必填字段：" + key,
      );
    }
  }
  return validateProgramModelBody(value, { editableOnly: false });
}

export function buildProgramConfigFromModel({
  model,
  now = Date.now(),
} = {}) {
  const normalized = validateProgramModel(model);
  if (normalized.schemaVersion !== PROGRAM_MODEL_SCHEMA_VERSION) {
    throw configError(
      "PROGRAM_STUDIO_CONFIG_MODEL_LEGACY",
      "旧版场景模型需要先重新生成或迁移，才能导出 DSHT 配置",
    );
  }
  const targetCapability = normalized.model.targetCapability ?? null;
  const modelBody = { ...normalized.model };
  delete modelBody.targetCapability;
  const config = {
    format: PROGRAM_CONFIG_FORMAT,
    schemaVersion: PROGRAM_CONFIG_SCHEMA_VERSION,
    exportedAt: timestamp(now, "now"),
    cardRef: {
      cardId: normalized.cardRef.cardId,
      cardRevision: normalized.cardRef.cardRevision,
    },
    sourceSetRef: structuredClone(normalized.sourceSetRef),
    engineProfileRef: structuredClone(normalized.engineProfileRef),
    target: targetCapability
      ? {
          adapterId: targetCapability.adapterId,
          adapterVersion: targetCapability.adapterVersion,
          capabilityDigest: targetCapability.capabilityDigest,
          enabledModuleIds: normalized.model.modules
            .filter(module => module.enabled)
            .map(module => module.moduleId),
        }
      : null,
    model: modelBody,
  };
  validateCardRef(config.cardRef);
  validateSourceSetRef(config.sourceSetRef);
  validateEngineProfileRef(config.engineProfileRef);
  validateProgramConfigTarget(config.target);
  config.model = validateProgramConfigModelBody(config.model);
  const encoded = JSON.stringify(config);
  if (Buffer.byteLength(encoded, "utf8") > PROGRAM_CONFIG_MAX_BYTES) {
    throw configError(
      "PROGRAM_STUDIO_CONFIG_TOO_LARGE",
      "导出配置超过 256 KiB 上限",
    );
  }
  return config;
}

function validateStateVariable(value, index) {
  exactKeys(value, ["path", "type", "required"], "stateVariables[" + index + "]");
  if (typeof value.path !== "string" || !STATE_PATH.test(value.path)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "stateVariables[" + index + "].path is invalid",
    );
  }
  if (!["string", "number", "integer", "boolean", "object", "array"].includes(value.type)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "stateVariables[" + index + "].type is invalid",
    );
  }
  if (typeof value.required !== "boolean") {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "stateVariables[" + index + "].required must be a boolean",
    );
  }
  return {
    path: value.path,
    type: value.type,
    required: value.required,
  };
}

function validateModule(value, index) {
  exactKeys(value, ["moduleId", "moduleVersion", "enabled"], "modules[" + index + "]");
  if (typeof value.enabled !== "boolean") {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "modules[" + index + "].enabled must be a boolean",
    );
  }
  return {
    moduleId: identifier(value.moduleId, "modules[" + index + "].moduleId"),
    moduleVersion: semver(value.moduleVersion, "modules[" + index + "].moduleVersion"),
    enabled: value.enabled,
  };
}

function validateRelationshipList(value, label) {
  if (!Array.isArray(value) || value.length > 64) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + " must be an array with at most 64 items",
    );
  }
  return value.map((relationship, index) => {
    exactKeys(
      relationship,
      ["person", "relation"],
      label + "[" + index + "]",
    );
    return {
      person: boundedText(
        relationship.person,
        label + "[" + index + "].person",
        MAX_TEXT,
        { required: true },
      ),
      relation: boundedText(
        relationship.relation,
        label + "[" + index + "].relation",
        MAX_TEXT,
        { required: true },
      ),
    };
  });
}

function validateDefaultTemplate(value) {
  if (value === undefined) return undefined;
  optionalKeys(value, DEFAULT_TEMPLATE_KEYS, "model.defaultTemplate");
  const template = {};
  if (Object.hasOwn(value, "protagonist")) {
    optionalKeys(
      value.protagonist,
      ["displayName", "identity"],
      "model.defaultTemplate.protagonist",
    );
    template.protagonist = {
      ...(Object.hasOwn(value.protagonist, "displayName")
        ? {
            displayName: boundedText(
              value.protagonist.displayName,
              "model.defaultTemplate.protagonist.displayName",
              MAX_TEXT,
              { required: false },
            ),
          }
        : {}),
      ...(Object.hasOwn(value.protagonist, "identity")
        ? {
            identity: boundedText(
              value.protagonist.identity,
              "model.defaultTemplate.protagonist.identity",
              MAX_TEXT,
              { required: false },
            ),
          }
        : {}),
    };
  }
  if (Object.hasOwn(value, "scene")) {
    optionalKeys(
      value.scene,
      ["location", "time", "situation"],
      "model.defaultTemplate.scene",
    );
    template.scene = {
      ...(Object.hasOwn(value.scene, "location")
        ? {
            location: boundedText(
              value.scene.location,
              "model.defaultTemplate.scene.location",
              MAX_TEXT,
              { required: false },
            ),
          }
        : {}),
      ...(Object.hasOwn(value.scene, "time")
        ? {
            time: boundedText(
              value.scene.time,
              "model.defaultTemplate.scene.time",
              MAX_TEXT,
              { required: false },
            ),
          }
        : {}),
      ...(Object.hasOwn(value.scene, "situation")
        ? {
            situation: boundedText(
              value.scene.situation,
              "model.defaultTemplate.scene.situation",
              MAX_SITUATION,
              { required: false },
            ),
          }
        : {}),
    };
  }
  if (Object.hasOwn(value, "cast")) {
    template.cast = uniqueTextList(
      value.cast,
      "model.defaultTemplate.cast",
      64,
      MAX_TEXT,
    );
  }
  if (Object.hasOwn(value, "relationships")) {
    template.relationships = validateRelationshipList(
      value.relationships,
      "model.defaultTemplate.relationships",
    );
  }
  return template;
}

function validateLegacyProgramModelBody(
  value,
  { editableOnly = false } = {},
) {
  exactKeys(
    value,
    editableOnly
      ? LEGACY_EDITABLE_MODEL_BODY_KEYS
      : LEGACY_MODEL_BODY_KEYS,
    "programModel.model",
  );
  exactKeys(value.protagonist, ["displayName", "identity"], "model.protagonist");
  exactKeys(value.scene, ["location", "time", "situation"], "model.scene");
  if (!Array.isArray(value.cast) || value.cast.length > 64) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "model.cast must be an array with at most 64 items",
    );
  }
  const cast = uniqueTextList(value.cast, "model.cast", 64, MAX_TEXT);
  if (!Array.isArray(value.relationships) || value.relationships.length > 64) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "model.relationships must be an array with at most 64 items",
    );
  }
  const relationships = validateRelationshipList(
    value.relationships,
    "model.relationships",
  );
  if (!Array.isArray(value.stateVariables)
    || value.stateVariables.length > MAX_STATE_VARIABLES) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "model.stateVariables must be an array with at most " + MAX_STATE_VARIABLES + " items",
    );
  }
  const stateVariables = value.stateVariables.map(validateStateVariable);
  const statePaths = new Set();
  for (const variable of stateVariables) {
    if (statePaths.has(variable.path)) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "model.stateVariables must not repeat a path",
      );
    }
    statePaths.add(variable.path);
  }
  let modules = null;
  if (!editableOnly) {
    if (!Array.isArray(value.modules) || value.modules.length > MAX_MODULES) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "model.modules must be an array with at most " + MAX_MODULES + " items",
      );
    }
    modules = value.modules.map(validateModule);
    const moduleIds = new Set();
    for (const module of modules) {
      if (moduleIds.has(module.moduleId)) {
        throw studioError(
          "PROGRAM_STUDIO_VALUE_INVALID",
          "model.modules must not repeat a moduleId",
        );
      }
      moduleIds.add(module.moduleId);
    }
  }
  return {
    protagonist: {
      displayName: boundedText(
        value.protagonist.displayName,
        "model.protagonist.displayName",
        MAX_TEXT,
      ),
      identity: boundedText(
        value.protagonist.identity,
        "model.protagonist.identity",
        MAX_TEXT,
      ),
    },
    scene: {
      location: boundedText(
        value.scene.location,
        "model.scene.location",
        MAX_TEXT,
      ),
      time: boundedText(
        value.scene.time,
        "model.scene.time",
        MAX_TEXT,
      ),
      situation: boundedText(
        value.scene.situation,
        "model.scene.situation",
        MAX_SITUATION,
      ),
    },
    cast,
    relationships,
    stateVariables,
    ...(modules === null ? {} : { modules }),
    allowedActions: textList(value.allowedActions, "model.allowedActions"),
    minimumRules: textList(value.minimumRules, "model.minimumRules"),
    limitations: textList(value.limitations, "model.limitations"),
    requiredConfirmations: textList(
      value.requiredConfirmations,
      "model.requiredConfirmations",
    ),
  };
}

export function validateProgramModelBody(
  value,
  {
    editableOnly = false,
    schemaVersion = PROGRAM_MODEL_SCHEMA_VERSION,
  } = {},
) {
  if (schemaVersion === PROGRAM_MODEL_LEGACY_SCHEMA_VERSION) {
    return validateLegacyProgramModelBody(value, { editableOnly });
  }
  if (schemaVersion !== PROGRAM_MODEL_SCHEMA_VERSION) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programModel.model has an unsupported schemaVersion",
    );
  }
  const allowedKeys = editableOnly
    ? EDITABLE_MODEL_BODY_KEYS
    : MODEL_BODY_KEYS;
  optionalKeys(value, allowedKeys, "programModel.model");
  for (const key of allowedKeys) {
    if (!["defaultTemplate", "presentation", "targetCapability"].includes(key)
      && !Object.hasOwn(value, key)) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "programModel.model is missing required field: " + key,
      );
    }
  }
  if (!Array.isArray(value.stateVariables)
    || value.stateVariables.length > MAX_STATE_VARIABLES) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "model.stateVariables must be an array with at most " + MAX_STATE_VARIABLES + " items",
    );
  }
  const stateVariables = value.stateVariables.map(validateStateVariable);
  const statePaths = new Set();
  for (const variable of stateVariables) {
    if (statePaths.has(variable.path)) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "model.stateVariables must not repeat a path",
      );
    }
    statePaths.add(variable.path);
  }
  let modules = null;
  if (!editableOnly) {
    if (!Array.isArray(value.modules) || value.modules.length > MAX_MODULES) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "model.modules must be an array with at most " + MAX_MODULES + " items",
      );
    }
    modules = value.modules.map(validateModule);
    const moduleIds = new Set();
    for (const module of modules) {
      if (moduleIds.has(module.moduleId)) {
        throw studioError(
          "PROGRAM_STUDIO_VALUE_INVALID",
          "model.modules must not repeat a moduleId",
        );
      }
      moduleIds.add(module.moduleId);
    }
  }
  const defaultTemplate = validateDefaultTemplate(value.defaultTemplate);
  let presentation;
  try {
    presentation = validateRuntimePresentation(value.presentation);
  } catch (error) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      error?.message || "model.presentation is invalid",
      error,
    );
  }
  let targetCapability = null;
  if (value.targetCapability !== undefined && value.targetCapability !== null) {
    try {
      targetCapability = normalizeTargetCapabilitySnapshot(value.targetCapability);
    } catch (error) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        error?.message || "model.targetCapability is invalid",
        error,
      );
    }
  }
  return {
    ...(defaultTemplate === undefined ? {} : { defaultTemplate }),
    ...(presentation === null ? {} : { presentation }),
    ...(targetCapability === null ? {} : { targetCapability }),
    stateVariables,
    ...(modules === null ? {} : { modules }),
    allowedActions: textList(value.allowedActions, "model.allowedActions"),
    minimumRules: textList(value.minimumRules, "model.minimumRules"),
    limitations: textList(value.limitations, "model.limitations"),
    requiredConfirmations: textList(
      value.requiredConfirmations,
      "model.requiredConfirmations",
    ),
  };
}

function targetStateVariablesForBody(body) {
  if (!body?.targetCapability || !Array.isArray(body.modules)) return null;
  const enabled = new Set(
    body.modules
      .filter(module => module?.enabled === true)
      .map(module => module.moduleId),
  );
  const expected = [];
  const seen = new Set();
  for (const module of body.targetCapability.modules) {
    if (!enabled.has(module.moduleId)) continue;
    for (const field of module.fields) {
      const path = "modules." + module.moduleId + "." + field.path;
      if (seen.has(path)) continue;
      seen.add(path);
      expected.push({
        path,
        type: field.type,
        required: field.required === true,
      });
    }
  }
  return expected;
}

function targetStateVariablesMatch(actual, expected) {
  if (!Array.isArray(actual) || !Array.isArray(expected)) return false;
  if (actual.length !== expected.length) return false;
  return actual.every((variable, index) => {
    const other = expected[index];
    return variable.path === other.path
      && variable.type === other.type
      && variable.required === other.required;
  });
}

function sceneCoreEngineProfileRef() {
  return {
    profileId: SCENE_RUNTIME_CONTRACT.runtimeId,
    profileVersion: SCENE_CORE_MODULE.moduleVersion,
    contractVersion: SCENE_RUNTIME_CONTRACT.contractVersion,
  };
}

function targetEngineProfileRef() {
  return {
    profileId: "target-capability",
    profileVersion: "1.0.0",
    contractVersion: 1,
  };
}

function targetStateVariablesForCapability(capability, enabled) {
  const variables = [];
  const seen = new Set();
  for (const module of capability.modules) {
    if (!enabled.has(module.moduleId)) continue;
    for (const field of module.fields) {
      const path = "modules." + module.moduleId + "." + field.path;
      if (!STATE_PATH.test(path)) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_STATE_MISMATCH",
          "目标 Adapter 字段路径无法映射到有界状态变量：" + path,
        );
      }
      if (seen.has(path)) continue;
      seen.add(path);
      variables.push({
        path,
        type: field.type,
        required: field.required === true,
      });
    }
  }
  if (variables.length > MAX_STATE_VARIABLES) {
    throw configError(
      "PROGRAM_STUDIO_CONFIG_STATE_MISMATCH",
      "启用模块的状态变量超过 " + MAX_STATE_VARIABLES + " 个",
    );
  }
  return variables;
}

function defaultTemplateFromLegacyBody(body) {
  const template = {
    protagonist: {
      displayName: body.protagonist.displayName,
      identity: body.protagonist.identity,
    },
    scene: {
      location: body.scene.location,
      time: body.scene.time,
      situation: body.scene.situation,
    },
    ...(body.cast.length ? { cast: body.cast } : {}),
    ...(body.relationships.length
      ? { relationships: body.relationships }
      : {}),
  };
  return validateDefaultTemplate(template);
}

function normalizeEditableProgramModelBody(value) {
  if (isPlainObject(value)
    && (Object.hasOwn(value, "protagonist")
      || Object.hasOwn(value, "scene")
      || Object.hasOwn(value, "cast")
      || Object.hasOwn(value, "relationships"))) {
    const legacy = validateLegacyProgramModelBody(value, { editableOnly: true });
    return validateProgramModelBody({
      defaultTemplate: defaultTemplateFromLegacyBody(legacy),
      stateVariables: legacy.stateVariables,
      allowedActions: legacy.allowedActions,
      minimumRules: legacy.minimumRules,
      limitations: legacy.limitations,
      requiredConfirmations: legacy.requiredConfirmations,
    }, { editableOnly: true });
  }
  return validateProgramModelBody(value, { editableOnly: true });
}

function nonEmptyTemplateText(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function programDefaultTemplateFromModel(value) {
  const model = validateProgramModel(value);
  const source = model.schemaVersion === PROGRAM_MODEL_LEGACY_SCHEMA_VERSION
    ? defaultTemplateFromLegacyBody(model.model)
    : model.model.defaultTemplate;
  if (!source) return null;
  const template = {};
  if (source.protagonist) {
    const displayName = nonEmptyTemplateText(source.protagonist.displayName);
    const identity = nonEmptyTemplateText(source.protagonist.identity);
    if (displayName || identity) {
      template.protagonist = {
        ...(displayName ? { displayName } : {}),
        ...(identity ? { identity } : {}),
      };
    }
  }
  if (source.scene) {
    const location = nonEmptyTemplateText(source.scene.location);
    const time = nonEmptyTemplateText(source.scene.time);
    const situation = nonEmptyTemplateText(source.scene.situation);
    if (location || time || situation) {
      template.scene = {
        ...(location ? { location } : {}),
        ...(time ? { time } : {}),
        ...(situation ? { situation } : {}),
      };
    }
  }
  if (Array.isArray(source.cast) && source.cast.length) {
    template.cast = [...source.cast];
  }
  if (Array.isArray(source.relationships) && source.relationships.length) {
    template.relationships = source.relationships.map(item => ({ ...item }));
  }
  return Object.keys(template).length ? template : null;
}

function validateProvenance(value) {
  exactKeys(value, ["modelOrigin", "evidenceRefs"], "provenance");
  if (!["local", "ai", "player", "mixed"].includes(value.modelOrigin)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "provenance.modelOrigin is invalid",
    );
  }
  if (!Array.isArray(value.evidenceRefs)
    || value.evidenceRefs.length > MAX_EVIDENCE) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "provenance.evidenceRefs must be an array with at most " + MAX_EVIDENCE + " items",
    );
  }
  return {
    modelOrigin: value.modelOrigin,
    evidenceRefs: value.evidenceRefs.map((ref, index) => {
      optionalKeys(ref, ["kind", "refId", "digest"], "evidenceRefs[" + index + "]");
      if (!["card", "worldbook", "opening", "player"].includes(ref.kind)) {
        throw studioError(
          "PROGRAM_STUDIO_VALUE_INVALID",
          "evidenceRefs[" + index + "].kind is invalid",
        );
      }
      return {
        kind: ref.kind,
        refId: opaqueId(ref.refId, "evidenceRefs[" + index + "].refId"),
        ...(ref.digest === undefined
          ? {}
          : { digest: digest(ref.digest, "evidenceRefs[" + index + "].digest") }),
      };
    }),
  };
}

export function programModelDigest(value) {
  return digestOf({
    schemaVersion: value.schemaVersion,
    modelId: value.modelId,
    modelRevision: value.modelRevision,
    cardRef: value.cardRef,
    sourceSetRef: value.sourceSetRef,
    engineProfileRef: value.engineProfileRef,
    model: value.model,
    provenance: value.provenance,
  });
}

export function validateProgramModel(value) {
  exactKeys(value, MODEL_KEYS, "programModel");
  if (![
    PROGRAM_MODEL_LEGACY_SCHEMA_VERSION,
    PROGRAM_MODEL_SCHEMA_VERSION,
  ].includes(value.schemaVersion)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programModel.schemaVersion must be 1 or 2",
    );
  }
  const model = {
    schemaVersion: value.schemaVersion,
    modelId: opaqueId(value.modelId, "programModel.modelId"),
    modelRevision: positiveInteger(value.modelRevision, "programModel.modelRevision"),
    cardRef: validateCardRef(value.cardRef),
    sourceSetRef: validateSourceSetRef(value.sourceSetRef),
    engineProfileRef: validateEngineProfileRef(value.engineProfileRef),
    model: validateProgramModelBody(value.model, {
      schemaVersion: value.schemaVersion,
    }),
    provenance: validateProvenance(value.provenance),
    modelDigest: digest(value.modelDigest, "programModel.modelDigest"),
    createdAt: timestamp(value.createdAt, "programModel.createdAt"),
    updatedAt: timestamp(value.updatedAt, "programModel.updatedAt"),
  };
  if (model.updatedAt < model.createdAt) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programModel.updatedAt must not precede createdAt",
    );
  }
  if (model.model.targetCapability
    && (model.model.targetCapability.cardRef.cardId !== model.cardRef.cardId
      || model.model.targetCapability.cardRef.cardRevision
        !== model.cardRef.cardRevision)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "model.targetCapability must match the Program Model card reference",
    );
  }
  if (model.modelDigest !== programModelDigest(model)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programModel.modelDigest does not match its content",
    );
  }
  if (Buffer.byteLength(JSON.stringify(model), "utf8") > MAX_MODEL_BYTES) {
    throw studioError(
      "PROGRAM_STUDIO_MODEL_TOO_LARGE",
      "Program Model exceeds the " + MAX_MODEL_BYTES + "-byte limit",
    );
  }
  return model;
}

function validateModelRef(value) {
  exactKeys(value, ["modelId", "modelRevision", "modelDigest"], "modelRef");
  return {
    modelId: opaqueId(value.modelId, "modelRef.modelId"),
    modelRevision: positiveInteger(value.modelRevision, "modelRef.modelRevision"),
    modelDigest: digest(value.modelDigest, "modelRef.modelDigest"),
  };
}

function validateCompilerRef(value) {
  exactKeys(value, ["compilerId", "compilerVersion"], "compilerRef");
  return {
    compilerId: identifier(value.compilerId, "compilerRef.compilerId"),
    compilerVersion: semver(value.compilerVersion, "compilerRef.compilerVersion"),
  };
}

function validateDiagnostic(value, index) {
  exactKeys(value, ["code", "severity", "message"], "diagnostics[" + index + "]");
  if (typeof value.code !== "string" || !ERROR_CODE.test(value.code)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "diagnostics[" + index + "].code is invalid",
    );
  }
  if (!["info", "warning", "error"].includes(value.severity)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "diagnostics[" + index + "].severity is invalid",
    );
  }
  return {
    code: value.code,
    severity: value.severity,
    message: boundedText(
      value.message,
      "diagnostics[" + index + "].message",
      800,
      { required: true },
    ),
  };
}

function validateModuleSummary(value, index) {
  exactKeys(value, ["moduleId", "moduleVersion"], "moduleSummary[" + index + "]");
  return {
    moduleId: identifier(value.moduleId, "moduleSummary[" + index + "].moduleId"),
    moduleVersion: semver(
      value.moduleVersion,
      "moduleSummary[" + index + "].moduleVersion",
    ),
  };
}

function validateRuntimeRequirement(value) {
  exactKeys(value, ["runtimeId", "contractVersion"], "runtimeRequirement");
  return {
    runtimeId: identifier(value.runtimeId, "runtimeRequirement.runtimeId"),
    contractVersion: positiveInteger(
      value.contractVersion,
      "runtimeRequirement.contractVersion",
    ),
  };
}

export function validateProgramBuild(value) {
  optionalKeys(value, BUILD_KEYS, "programBuild");
  if (value.schemaVersion !== PROGRAM_BUILD_SCHEMA_VERSION) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programBuild.schemaVersion must be 1",
    );
  }
  if (!["building", "succeeded", "failed", "discarded"].includes(value.status)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programBuild.status is invalid",
    );
  }
  const build = {
    schemaVersion: PROGRAM_BUILD_SCHEMA_VERSION,
    buildId: opaqueId(value.buildId, "programBuild.buildId"),
    modelRef: validateModelRef(value.modelRef),
    compilerRef: validateCompilerRef(value.compilerRef),
    status: value.status,
    inputDigest: digest(value.inputDigest, "programBuild.inputDigest"),
    diagnostics: Array.isArray(value.diagnostics)
      ? value.diagnostics.map(validateDiagnostic)
      : null,
    createdAt: timestamp(value.createdAt, "programBuild.createdAt"),
  };
  if (!Array.isArray(build.diagnostics) || build.diagnostics.length > 256) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programBuild.diagnostics must be an array with at most 256 items",
    );
  }
  if (value.buildDigest !== undefined) {
    build.buildDigest = digest(value.buildDigest, "programBuild.buildDigest");
  }
  if (value.outputDigest !== undefined) {
    build.outputDigest = digest(value.outputDigest, "programBuild.outputDigest");
  }
  if (value.moduleSummary !== undefined) {
    if (!Array.isArray(value.moduleSummary) || value.moduleSummary.length > 32) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "programBuild.moduleSummary must be an array with at most 32 items",
      );
    }
    build.moduleSummary = value.moduleSummary.map(validateModuleSummary);
  }
  if (value.runtimeRequirement !== undefined) {
    build.runtimeRequirement = validateRuntimeRequirement(value.runtimeRequirement);
  }
  if (value.errorCodes !== undefined) {
    if (!Array.isArray(value.errorCodes) || value.errorCodes.length > 64) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "programBuild.errorCodes must be an array with at most 64 items",
      );
    }
    build.errorCodes = value.errorCodes.map((code, index) => {
      if (typeof code !== "string" || !ERROR_CODE.test(code)) {
        throw studioError(
          "PROGRAM_STUDIO_VALUE_INVALID",
          "programBuild.errorCodes[" + index + "] is invalid",
        );
      }
      return code;
    });
  }
  if (value.completedAt !== undefined) {
    build.completedAt = timestamp(value.completedAt, "programBuild.completedAt");
  }
  if (build.status === "succeeded") {
    if (!build.buildDigest || !build.outputDigest || !build.moduleSummary
      || !build.runtimeRequirement || !build.completedAt) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "A succeeded build requires digest, output, modules, runtime and completion fields",
      );
    }
    if (build.diagnostics.some(item => item.severity === "error")) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "A succeeded build must not contain error diagnostics",
      );
    }
  }
  if (build.status === "failed") {
    if (!build.errorCodes?.length || !build.completedAt) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "A failed build requires errorCodes and completedAt",
      );
    }
  }
  return build;
}

function validateBuildProvenance(value) {
  exactKeys(
    value,
    ["buildId", "buildDigest", "buildOutputDigest", "compilerId", "compilerVersion"],
    "buildProvenance",
  );
  return {
    buildId: opaqueId(value.buildId, "buildProvenance.buildId"),
    buildDigest: digest(value.buildDigest, "buildProvenance.buildDigest"),
    buildOutputDigest: digest(
      value.buildOutputDigest,
      "buildProvenance.buildOutputDigest",
    ),
    compilerId: identifier(value.compilerId, "buildProvenance.compilerId"),
    compilerVersion: semver(
      value.compilerVersion,
      "buildProvenance.compilerVersion",
    ),
  };
}

function validateRuntimeContractRef(value) {
  exactKeys(
    value,
    ["runtimeId", "contractId", "contractVersion", "capabilityDigest"],
    "runtimeContractRef",
  );
  return {
    runtimeId: identifier(value.runtimeId, "runtimeContractRef.runtimeId"),
    contractId: identifier(value.contractId, "runtimeContractRef.contractId"),
    contractVersion: positiveInteger(
      value.contractVersion,
      "runtimeContractRef.contractVersion",
    ),
    capabilityDigest: digest(
      value.capabilityDigest,
      "runtimeContractRef.capabilityDigest",
    ),
  };
}

function validateReleaseModule(value, index) {
  exactKeys(value, ["moduleId", "moduleVersion", "required"], "modules[" + index + "]");
  if (typeof value.required !== "boolean") {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "modules[" + index + "].required must be a boolean",
    );
  }
  return {
    moduleId: identifier(value.moduleId, "modules[" + index + "].moduleId"),
    moduleVersion: semver(value.moduleVersion, "modules[" + index + "].moduleVersion"),
    required: value.required,
  };
}

function validateCompatibilityRequirements(value) {
  exactKeys(
    value,
    ["minRuntimeContractVersion", "requiredModuleIds", "sourceRevisionSensitive"],
    "compatibilityRequirements",
  );
  if (!Array.isArray(value.requiredModuleIds)
    || value.requiredModuleIds.length > 32) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "compatibilityRequirements.requiredModuleIds is invalid",
    );
  }
  if (typeof value.sourceRevisionSensitive !== "boolean") {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "compatibilityRequirements.sourceRevisionSensitive must be a boolean",
    );
  }
  return {
    minRuntimeContractVersion: positiveInteger(
      value.minRuntimeContractVersion,
      "compatibilityRequirements.minRuntimeContractVersion",
    ),
    requiredModuleIds: value.requiredModuleIds.map((moduleId, index) =>
      identifier(
        moduleId,
        "compatibilityRequirements.requiredModuleIds[" + index + "]",
      )),
    sourceRevisionSensitive: value.sourceRevisionSensitive,
  };
}

function validateArtifact(value, index) {
  exactKeys(
    value,
    ["kind", "mediaType", "digest", "sizeBytes", "storageKey"],
    "payload.artifacts[" + index + "]",
  );
  if (!["model", "runtime", "schema", "manifest"].includes(value.kind)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "payload.artifacts[" + index + "].kind is invalid",
    );
  }
  if (typeof value.mediaType !== "string" || !MEDIA_TYPE.test(value.mediaType)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "payload.artifacts[" + index + "].mediaType is invalid",
    );
  }
  if (!Number.isSafeInteger(value.sizeBytes)
    || value.sizeBytes < 0
    || value.sizeBytes > 67108864) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "payload.artifacts[" + index + "].sizeBytes is invalid",
    );
  }
  return {
    kind: value.kind,
    mediaType: value.mediaType,
    digest: digest(value.digest, "payload.artifacts[" + index + "].digest"),
    sizeBytes: value.sizeBytes,
    storageKey: boundedText(
      value.storageKey,
      "payload.artifacts[" + index + "].storageKey",
      512,
      { required: true },
    ),
  };
}

function validatePayload(value) {
  exactKeys(value, ["payloadVersion", "artifactDigest", "artifacts"], "payload");
  if (!Array.isArray(value.artifacts)
    || value.artifacts.length < 1
    || value.artifacts.length > 32) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "payload.artifacts must contain 1 to 32 artifacts",
    );
  }
  const artifacts = value.artifacts.map(validateArtifact);
  const keys = new Set();
  for (const artifact of artifacts) {
    if (keys.has(artifact.storageKey)) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "payload.artifacts must not repeat a storageKey",
      );
    }
    keys.add(artifact.storageKey);
  }
  const artifactDigest = digest(value.artifactDigest, "payload.artifactDigest");
  if (artifactDigest !== digestOf(artifacts)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "payload.artifactDigest does not match its artifacts",
    );
  }
  return {
    payloadVersion: positiveInteger(value.payloadVersion, "payload.payloadVersion"),
    artifactDigest,
    artifacts,
  };
}

export function programReleaseDigest(value) {
  return digestOf({
    schemaVersion: value.schemaVersion,
    releaseId: value.releaseId,
    releaseVersion: value.releaseVersion,
    cardRef: value.cardRef,
    modelRef: value.modelRef,
    buildProvenance: value.buildProvenance,
    sourceSetRef: value.sourceSetRef,
    runtimeContractRef: value.runtimeContractRef,
    modules: value.modules,
    compatibilityRequirements: value.compatibilityRequirements,
    payload: value.payload,
  });
}

export function validateProgramRelease(value) {
  exactKeys(value, RELEASE_KEYS, "programRelease");
  if (value.schemaVersion !== PROGRAM_RELEASE_SCHEMA_VERSION) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programRelease.schemaVersion must be 1",
    );
  }
  if (!["published", "revoked", "archived"].includes(value.lifecycleStatus)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programRelease.lifecycleStatus is invalid",
    );
  }
  if (!Array.isArray(value.modules) || value.modules.length > 32) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programRelease.modules is invalid",
    );
  }
  const release = {
    schemaVersion: PROGRAM_RELEASE_SCHEMA_VERSION,
    releaseId: opaqueId(value.releaseId, "programRelease.releaseId"),
    releaseVersion: semver(value.releaseVersion, "programRelease.releaseVersion"),
    releaseDigest: digest(value.releaseDigest, "programRelease.releaseDigest"),
    cardRef: validateCardRef(value.cardRef),
    modelRef: validateModelRef(value.modelRef),
    buildProvenance: validateBuildProvenance(value.buildProvenance),
    sourceSetRef: validateSourceSetRef(value.sourceSetRef),
    runtimeContractRef: validateRuntimeContractRef(value.runtimeContractRef),
    modules: value.modules.map(validateReleaseModule),
    compatibilityRequirements: validateCompatibilityRequirements(
      value.compatibilityRequirements,
    ),
    payload: validatePayload(value.payload),
    publishedAt: timestamp(value.publishedAt, "programRelease.publishedAt"),
    lifecycleStatus: value.lifecycleStatus,
  };
  if (release.releaseDigest !== programReleaseDigest(release)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programRelease.releaseDigest does not match its content",
    );
  }
  return release;
}

function validateReleaseRef(value) {
  if (value === null) return null;
  exactKeys(value, ["releaseId", "releaseDigest", "releaseVersion"], "releaseRef");
  return {
    releaseId: opaqueId(value.releaseId, "releaseRef.releaseId"),
    releaseDigest: digest(value.releaseDigest, "releaseRef.releaseDigest"),
    releaseVersion: semver(value.releaseVersion, "releaseRef.releaseVersion"),
  };
}

function validateCompatibility(value) {
  exactKeys(
    value,
    [
      "status",
      "reasonCodes",
      "checkedAt",
      "currentCardRevision",
      "currentSourceDigest",
    ],
    "binding.compatibility",
  );
  if (!["ok", "needs_review", "blocked", "unknown"].includes(value.status)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "binding.compatibility.status is invalid",
    );
  }
  if (!Array.isArray(value.reasonCodes) || value.reasonCodes.length > 64) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "binding.compatibility.reasonCodes is invalid",
    );
  }
  return {
    status: value.status,
    reasonCodes: value.reasonCodes.map((code, index) => {
      if (typeof code !== "string" || !ERROR_CODE.test(code)) {
        throw studioError(
          "PROGRAM_STUDIO_VALUE_INVALID",
          "binding.compatibility.reasonCodes[" + index + "] is invalid",
        );
      }
      return code;
    }),
    checkedAt: timestamp(value.checkedAt, "binding.compatibility.checkedAt"),
    currentCardRevision: value.currentCardRevision === null
      ? null
      : cardRevision(
          value.currentCardRevision,
          "binding.compatibility.currentCardRevision",
        ),
    currentSourceDigest: value.currentSourceDigest === null
      ? null
      : digest(
          value.currentSourceDigest,
          "binding.compatibility.currentSourceDigest",
        ),
  };
}

function validateCheckedSource(value) {
  exactKeys(value, ["cardRevision", "sourceDigest"], "binding.checkedSource");
  return {
    cardRevision: value.cardRevision === null
      ? null
      : cardRevision(value.cardRevision, "binding.checkedSource.cardRevision"),
    sourceDigest: value.sourceDigest === null
      ? null
      : digest(value.sourceDigest, "binding.checkedSource.sourceDigest"),
  };
}

export function validateProgramBinding(value) {
  exactKeys(
    value,
    [
      "schemaVersion",
      "bindingId",
      "cardId",
      "bindingRevision",
      "status",
      "releaseRef",
      "compatibility",
      "checkedSource",
      "selectedAt",
      "updatedAt",
    ],
    "programBinding",
  );
  if (value.schemaVersion !== PROGRAM_BINDING_SCHEMA_VERSION) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programBinding.schemaVersion must be 1",
    );
  }
  if (!["unbound", "active", "needs_review", "blocked"].includes(value.status)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "programBinding.status is invalid",
    );
  }
  const binding = {
    schemaVersion: PROGRAM_BINDING_SCHEMA_VERSION,
    bindingId: opaqueId(value.bindingId, "programBinding.bindingId"),
    cardId: boundedText(value.cardId, "programBinding.cardId", 512, { required: true }),
    bindingRevision: positiveInteger(
      value.bindingRevision,
      "programBinding.bindingRevision",
    ),
    status: value.status,
    releaseRef: validateReleaseRef(value.releaseRef),
    compatibility: validateCompatibility(value.compatibility),
    checkedSource: validateCheckedSource(value.checkedSource),
    selectedAt: value.selectedAt === null
      ? null
      : timestamp(value.selectedAt, "programBinding.selectedAt"),
    updatedAt: timestamp(value.updatedAt, "programBinding.updatedAt"),
  };
  if (binding.status === "unbound" && binding.releaseRef !== null) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "An unbound Program Binding must not reference a release",
    );
  }
  if (binding.status === "active"
    && (binding.releaseRef === null
      || binding.selectedAt === null
      || binding.compatibility.status !== "ok")) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "An active Program Binding requires a release, selection time and ok compatibility",
    );
  }
  return binding;
}

function validateUsageCoverage(value) {
  exactKeys(value, USAGE_COVERAGE_KEYS, "usageLedger.coverage");
  if (!["complete", "partial", "unknown"].includes(value.state)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "usageLedger.coverage.state is invalid",
    );
  }
  if (typeof value.legacySessionsMayExist !== "boolean") {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "usageLedger.coverage.legacySessionsMayExist must be a boolean",
    );
  }
  if (value.state === "complete" && value.legacySessionsMayExist === true) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "complete usage coverage cannot claim legacy sessions may exist",
    );
  }
  return {
    state: value.state,
    trackedFromPublishedAt: timestamp(
      value.trackedFromPublishedAt,
      "usageLedger.coverage.trackedFromPublishedAt",
    ),
    coverageStartedAt: timestamp(
      value.coverageStartedAt,
      "usageLedger.coverage.coverageStartedAt",
    ),
    legacySessionsMayExist: value.legacySessionsMayExist,
  };
}

function validateUsageRef(value, index) {
  const label = "usageLedger.refs[" + index + "]";
  exactKeys(value, USAGE_REF_KEYS, label);
  if (!["reserved", "live", "removed"].includes(value.state)) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      label + ".state is invalid",
    );
  }
  return {
    usageRefId: opaqueId(value.usageRefId, label + ".usageRefId"),
    sessionId: opaqueId(value.sessionId, label + ".sessionId"),
    gameId: opaqueId(value.gameId, label + ".gameId"),
    state: value.state,
    reservedAt: timestamp(value.reservedAt, label + ".reservedAt"),
    updatedAt: timestamp(value.updatedAt, label + ".updatedAt"),
  };
}

function validateUsageLedger(value, releaseId) {
  exactKeys(value, USAGE_LEDGER_KEYS, "usageLedger");
  if (value.schemaVersion !== 1 || value.usageProtocolVersion !== 1) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "usageLedger version is unsupported",
    );
  }
  if (opaqueId(value.releaseId, "usageLedger.releaseId") !== releaseId) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "usageLedger.releaseId does not match its shard key",
    );
  }
  if (!Number.isSafeInteger(value.refsRevision) || value.refsRevision < 0) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "usageLedger.refsRevision must be a non-negative integer",
    );
  }
  if (!Array.isArray(value.refs) || value.refs.length > MAX_RELEASE_USAGE_REFS) {
    throw studioError(
      "PROGRAM_STUDIO_VALUE_INVALID",
      "usageLedger.refs exceeds the reference limit",
    );
  }
  const refs = value.refs.map(validateUsageRef);
  const usageIds = new Set();
  const sessionIds = new Set();
  const gameIds = new Set();
  for (const ref of refs) {
    if (usageIds.has(ref.usageRefId)
      || sessionIds.has(ref.sessionId)
      || gameIds.has(ref.gameId)) {
      throw studioError(
        "PROGRAM_STUDIO_VALUE_INVALID",
        "usageLedger refs must be unique by usageRefId, sessionId and gameId",
      );
    }
    usageIds.add(ref.usageRefId);
    sessionIds.add(ref.sessionId);
    gameIds.add(ref.gameId);
  }
  return {
    schemaVersion: 1,
    releaseId,
    releaseDigest: digest(
      value.releaseDigest,
      "usageLedger.releaseDigest",
    ),
    usageProtocolVersion: 1,
    coverage: validateUsageCoverage(value.coverage),
    refsRevision: value.refsRevision,
    refs,
    lastReconciledAt: timestamp(
      value.lastReconciledAt,
      "usageLedger.lastReconciledAt",
    ),
  };
}

function normalizeUsageLedgers(value, releases = []) {
  if (value === undefined || value === null) return {};
  if (!isPlainObject(value)) {
    throw studioError(
      "PROGRAM_STUDIO_STORAGE_INVALID",
      "Stored usage ledgers must be an object",
    );
  }
  const releaseById = new Map(releases.map(release => [
    release.releaseId,
    release,
  ]));
  const ledgers = {};
  for (const [releaseId, ledgerValue] of Object.entries(value)) {
    const ledger = validateUsageLedger(ledgerValue, releaseId);
    const release = releaseById.get(releaseId);
    if (release && release.releaseDigest !== ledger.releaseDigest) {
      throw studioError(
        "PROGRAM_STUDIO_STORAGE_INVALID",
        "usageLedger.releaseDigest does not match the Release",
      );
    }
    ledgers[releaseId] = ledger;
  }
  return ledgers;
}

function newUsageLedger(release, now) {
  return {
    schemaVersion: 1,
    releaseId: release.releaseId,
    releaseDigest: release.releaseDigest,
    usageProtocolVersion: 1,
    coverage: {
      state: "partial",
      trackedFromPublishedAt: timestamp(release.publishedAt, "release.publishedAt"),
      coverageStartedAt: timestamp(now, "now"),
      legacySessionsMayExist: true,
    },
    refsRevision: 0,
    refs: [],
    lastReconciledAt: timestamp(now, "now"),
  };
}

function nextLifecycleBinding(binding, release, lifecycleStatus, now) {
  if (!binding
    || binding.releaseRef?.releaseId !== release.releaseId) {
    return binding;
  }
  const blocked = lifecycleStatus === "revoked";
  const code = blocked ? "RELEASE_REVOKED" : "RELEASE_ARCHIVED";
  return validateProgramBinding({
    ...binding,
    status: blocked ? "blocked" : "needs_review",
    compatibility: {
      ...binding.compatibility,
      status: blocked ? "blocked" : "needs_review",
      reasonCodes: [...new Set([...binding.compatibility.reasonCodes, code])],
      checkedAt: timestamp(now, "now"),
    },
    updatedAt: timestamp(now, "now"),
  });
}

function sourceDigestFor(source, entries) {
  const selected = entries.filter(entry => entry.sourceId === source.sourceId);
  return digestOf({
    sourceId: source.sourceId,
    name: source.name,
    entryCount: source.entryCount,
    entries: selected.map(entry => [entry.entryId, entry.digest]),
  });
}

function evidenceRefsFor(analysis) {
  const refs = [{
    kind: "card",
    refId: "card:" + digestOf({ cardId: analysis.card.cardId }).slice(7, 31),
    digest: analysis.extraction.sourceDigest,
  }];
  for (const entry of analysis.sourceScope.selectedEntries.slice(0, 24)) {
    refs.push({
      kind: "worldbook",
      refId: entry.entryId,
      digest: entry.digest,
    });
  }
  return refs.slice(0, MAX_EVIDENCE);
}

function readyExtractionValue(extraction, slotId) {
  const fields = Array.isArray(extraction?.fields) ? extraction.fields : [];
  const field = fields.find(item => item?.slotId === slotId);
  if (!field
    || field.status !== "ready"
    || !Array.isArray(field.valueCandidates)
    || field.valueCandidates.length !== 1) {
    return undefined;
  }
  return structuredClone(field.valueCandidates[0].value);
}

function openingDefaultTemplateFromExtraction(analysis) {
  if (!analysis?.extraction) return undefined;
  const displayName = readyExtractionValue(
    analysis.extraction,
    "protagonist.displayName",
  );
  const identity = readyExtractionValue(
    analysis.extraction,
    "protagonist.identity",
  );
  const location = readyExtractionValue(
    analysis.extraction,
    "scene.location",
  );
  const time = readyExtractionValue(analysis.extraction, "scene.time");
  const situation = readyExtractionValue(
    analysis.extraction,
    "scene.situation",
  );
  const cast = readyExtractionValue(analysis.extraction, "cast.present");
  const relationships = readyExtractionValue(
    analysis.extraction,
    "relationships",
  );
  const template = {};
  const protagonist = {
    ...(typeof displayName === "string" && displayName.trim()
      ? { displayName }
      : {}),
    ...(typeof identity === "string" && identity.trim()
      ? { identity }
      : {}),
  };
  if (Object.keys(protagonist).length) {
    template.protagonist = protagonist;
  }
  const scene = {
    ...(typeof location === "string" && location.trim()
      ? { location }
      : {}),
    ...(typeof time === "string" && time.trim() ? { time } : {}),
    ...(typeof situation === "string" && situation.trim()
      ? { situation }
      : {}),
  };
  if (Object.keys(scene).length) template.scene = scene;
  if (Array.isArray(cast) && cast.length) template.cast = cast;
  if (Array.isArray(relationships) && relationships.length) {
    template.relationships = relationships;
  }
  return Object.keys(template).length ? template : undefined;
}

export function buildProgramModelFromAnalysis({
  analysis,
  existingModel = null,
  now = Date.now(),
  includeOpeningDefaults = false,
} = {}) {
  if (!isPlainObject(analysis)
    || !isPlainObject(analysis.card)
    || !isPlainObject(analysis.extraction)
    || !isPlainObject(analysis.sourceScope)) {
    throw studioError(
      "PROGRAM_STUDIO_ANALYSIS_INVALID",
      "Program Model generation requires a completed card analysis",
    );
  }
  const cardId = boundedText(analysis.card.cardId, "analysis.card.cardId", 512, {
    required: true,
  });
  const cardRevisionValue = cardRevision(
    analysis.card.revision,
    "analysis.card.revision",
  );
  const sources = [{
    sourceId: "source:card:" + digestOf({ cardId }).slice(7, 31),
    kind: "card",
    name: boundedText(analysis.card.name || cardId, "analysis.card.name", 160, {
      required: true,
    }),
    entryCount: 0,
    digest: analysis.extraction.sourceDigest,
  }];
  for (const source of analysis.sourceScope.selectedSources) {
    sources.push({
      sourceId: opaqueId(source.sourceId, "analysis.source.sourceId"),
      kind: source.kind,
      name: boundedText(source.name, "analysis.source.name", 160, {
        required: true,
      }),
      entryCount: Number.isSafeInteger(source.entryCount) ? source.entryCount : 0,
      digest: sourceDigestFor(source, analysis.sourceScope.selectedEntries),
    });
  }
  const sourceSetRef = {
    sourceDigest: digestOf(sources),
    sources,
    ruleVersion: PROGRAM_STUDIO_RULE_VERSION,
  };
  const body = {
    stateVariables: [
      { path: "scene.turn", type: "integer", required: true },
      { path: "scene.lastAction", type: "string", required: false },
    ],
    modules: [{
      moduleId: SCENE_CORE_MODULE.moduleId,
      moduleVersion: SCENE_CORE_MODULE.moduleVersion,
      enabled: true,
    }],
    allowedActions: ["描述行动", "与人交谈", "观察环境", "移动位置"],
    minimumRules: [
      "运行时只读取冻结的起始包和开场白",
      "只修改 scene-core 声明的状态变量",
      "不能改写已经发布的 Release",
    ],
    limitations: [
      "当前只生成单场景 Runtime，不包含经济、地图或长线事件系统",
      "原卡声明的其他程序模块尚未接入，不会被伪装成完整程序式卡",
    ],
    requiredConfirmations: [
      "确认启用的模块与状态变量范围",
      "确认允许行动和最小规则",
      "确认已知限制与尚不支持的引擎能力",
    ],
    ...(includeOpeningDefaults
      ? (() => {
          const defaultTemplate =
            openingDefaultTemplateFromExtraction(analysis);
          return defaultTemplate ? { defaultTemplate } : {};
        })()
      : {}),
  };
  const normalizedBody = validateProgramModelBody(body);
  const modelId = existingModel?.modelId
    || "model:" + digestOf({ cardId }).slice(7, 31);
  const modelRevisionValue = existingModel
    ? positiveInteger(existingModel.modelRevision, "existingModel.modelRevision") + 1
    : 1;
  const model = {
    schemaVersion: PROGRAM_MODEL_SCHEMA_VERSION,
    modelId,
    modelRevision: modelRevisionValue,
    cardRef: {
      cardId,
      cardRevision: cardRevisionValue,
    },
    sourceSetRef,
    engineProfileRef: {
      profileId: SCENE_RUNTIME_CONTRACT.runtimeId,
      profileVersion: SCENE_CORE_MODULE.moduleVersion,
      contractVersion: SCENE_RUNTIME_CONTRACT.contractVersion,
    },
    model: normalizedBody,
    provenance: {
      modelOrigin: existingModel?.provenance?.modelOrigin === "player"
        ? "mixed"
        : "local",
      evidenceRefs: evidenceRefsFor(analysis),
    },
    modelDigest: "",
    createdAt: existingModel?.createdAt ?? timestamp(now, "now"),
    updatedAt: timestamp(now, "now"),
  };
  model.modelDigest = programModelDigest(model);
  return validateProgramModel(model);
}

function programDefinitionForModel(model) {
  const normalized = validateProgramModel(model);
  const defaultTemplate = programDefaultTemplateFromModel(normalized);
  const presentation = normalized.schemaVersion === PROGRAM_MODEL_SCHEMA_VERSION
    ? validateRuntimePresentation(normalized.model.presentation)
    : null;
  const targetCapability = normalized.schemaVersion === PROGRAM_MODEL_SCHEMA_VERSION
    ? (normalized.model.targetCapability ?? null)
    : null;
  return {
    stateVariables: normalized.model.stateVariables,
    modules: normalized.model.modules.filter(module => module.enabled),
    allowedActions: normalized.model.allowedActions,
    minimumRules: normalized.model.minimumRules,
    limitations: normalized.model.limitations,
    requiredConfirmations: normalized.model.requiredConfirmations,
    ...(defaultTemplate === null ? {} : { defaultTemplate }),
    ...(presentation === null ? {} : { presentation }),
    ...(targetCapability === null ? {} : { targetCapability }),
  };
}

function runtimePlanFor(model) {
  const definition = programDefinitionForModel(model);
  const normalized = validateProgramModel(model);
  const target = normalized.model.targetCapability ?? null;
  return {
    schemaVersion: 2,
    runtimeId: target ? target.adapterId : SCENE_RUNTIME_CONTRACT.runtimeId,
    contractVersion: target ? 1 : SCENE_RUNTIME_CONTRACT.contractVersion,
    modelRef: {
      modelId: normalized.modelId,
      modelRevision: normalized.modelRevision,
      modelDigest: normalized.modelDigest,
    },
    engineProfileRef: normalized.engineProfileRef,
    ...definition,
  };
}

function buildDigestOf(build) {
  return digestOf({
    schemaVersion: build.schemaVersion,
    buildId: build.buildId,
    modelRef: build.modelRef,
    compilerRef: build.compilerRef,
    status: build.status,
    inputDigest: build.inputDigest,
    diagnostics: build.diagnostics,
    outputDigest: build.outputDigest,
    moduleSummary: build.moduleSummary,
    runtimeRequirement: build.runtimeRequirement,
    errorCodes: build.errorCodes,
  });
}

export function createProgramBuild({
  model,
  now = Date.now(),
} = {}) {
  const normalized = validateProgramModel(model);
  const diagnostics = [];
  const errors = [];
  const add = (code, severity, message) => {
    diagnostics.push({ code, severity, message });
    if (severity === "error") errors.push(code);
  };
  if (normalized.model.allowedActions.length === 0) {
    add(
      "PROGRAM_MODEL_ACTIONS_MISSING",
      "error",
      "没有允许行动；Runtime 无法接收玩家输入。",
    );
  }
  const targetCapability = normalized.model.targetCapability ?? null;
  if (targetCapability) {
    const declaredModules = new Map(
      targetCapability.modules.map(module => [module.moduleId, module]),
    );
    for (const module of normalized.model.modules) {
      if (!declaredModules.has(module.moduleId)) {
        add(
          "PROGRAM_MODEL_TARGET_MODULE_UNKNOWN",
          "error",
          "模型包含目标 Adapter 未声明的模块：" + module.moduleId,
        );
      }
    }
    for (const module of targetCapability.modules) {
      if (module.required
        && !normalized.model.modules.some(item =>
          item.enabled && item.moduleId === module.moduleId)) {
        add(
          "PROGRAM_MODEL_TARGET_MODULE_MISSING",
          "error",
          "目标 Adapter 的必需模块未启用：" + module.moduleId,
        );
      }
    }
    if (!normalized.model.modules.some(module => module.enabled)) {
      add(
        "PROGRAM_MODEL_MODULE_MISSING",
        "error",
        "至少需要一个启用的目标模块。",
      );
    }
    if (!targetStateVariablesMatch(
      normalized.model.stateVariables,
      targetStateVariablesForBody(normalized.model),
    )) {
      add(
        "PROGRAM_MODEL_TARGET_STATE_MISMATCH",
        "error",
        "模型的 stateVariables 与启用的目标模块字段不一致。",
      );
    }
    add(
      "TARGET_ADAPTER_RELEASE",
      "info",
      "本 Release 只保存目标 Adapter 的模块与字段契约，不包含插件内规则引擎。",
    );
  } else {
    if (!normalized.model.modules.some(module =>
      module.enabled && module.moduleId === SCENE_CORE_MODULE.moduleId)) {
      add(
        "PROGRAM_MODEL_MODULE_MISSING",
        "error",
        "缺少启用的 scene-core 模块。",
      );
    }
    const turn = normalized.model.stateVariables.find(variable =>
      variable.path === "scene.turn");
    if (!turn) {
      add(
        "PROGRAM_MODEL_TURN_VARIABLE_MISSING",
        "warning",
        "没有声明 scene.turn；Runtime 会使用 scene-core 内置的回合计数。",
      );
    } else if (turn.type !== "integer" || turn.required !== true) {
      add(
        "PROGRAM_MODEL_STATE_TYPE_INVALID",
        "error",
        "scene.turn 必须是 required integer，才能运行最小回合模拟。",
      );
    }
    if (normalized.model.modules.every(module =>
      module.moduleId === SCENE_CORE_MODULE.moduleId)) {
      add(
        "SCENE_ONLY_RELEASE",
        "warning",
        "本 Release 只包含 scene-core；不会声称支持完整沙盘或第三方引擎。",
      );
    }
  }
  const runtimePlan = runtimePlanFor(normalized);
  const simulation = {
    action: "observe",
    fromTurn: 0,
    toTurn: 1,
    modules: runtimePlan.modules.map(module => module.moduleId),
  };
  const outputDigest = digestOf({ runtimePlan, simulation });
  const failed = errors.length > 0;
  const build = {
    schemaVersion: PROGRAM_BUILD_SCHEMA_VERSION,
    buildId: "build:" + digestOf({
      modelRef: {
        modelId: normalized.modelId,
        modelRevision: normalized.modelRevision,
        modelDigest: normalized.modelDigest,
      },
      compiler: PROGRAM_STUDIO_COMPILER,
    }).slice(7, 31),
    modelRef: {
      modelId: normalized.modelId,
      modelRevision: normalized.modelRevision,
      modelDigest: normalized.modelDigest,
    },
    compilerRef: { ...PROGRAM_STUDIO_COMPILER },
    status: failed ? "failed" : "succeeded",
    inputDigest: normalized.modelDigest,
    diagnostics,
    createdAt: timestamp(now, "now"),
    completedAt: timestamp(now, "now"),
  };
  if (failed) {
    build.errorCodes = [...new Set(errors)];
  } else {
    build.outputDigest = outputDigest;
    build.moduleSummary = normalized.model.modules
      .filter(module => module.enabled)
      .map(module => ({
        moduleId: module.moduleId,
        moduleVersion: module.moduleVersion,
      }));
    build.runtimeRequirement = {
      runtimeId: targetCapability
        ? targetCapability.adapterId
        : SCENE_RUNTIME_CONTRACT.runtimeId,
      contractVersion: targetCapability
        ? 1
        : SCENE_RUNTIME_CONTRACT.contractVersion,
    };
    build.buildDigest = buildDigestOf(build);
  }
  return validateProgramBuild(build);
}

function nextReleaseVersion(releases) {
  if (!releases.length) return "0.1.0";
  const latest = releases
    .map(release => release.releaseVersion)
    .filter(version => SEMVER.test(version))
    .sort((left, right) => {
      const leftParts = left.split("-")[0].split(".").map(Number);
      const rightParts = right.split("-")[0].split(".").map(Number);
      for (let index = 0; index < 3; index += 1) {
        if (leftParts[index] !== rightParts[index]) {
          return leftParts[index] - rightParts[index];
        }
      }
      return 0;
    })
    .at(-1) ?? "0.1.0";
  const [major, minor, patch] = latest.split("-")[0].split(".").map(Number);
  return major + "." + minor + "." + (patch + 1);
}

export function createProgramRelease({
  model,
  build,
  existingReleases = [],
  now = Date.now(),
} = {}) {
  const normalizedModel = validateProgramModel(model);
  const normalizedBuild = validateProgramBuild(build);
  if (normalizedBuild.status !== "succeeded") {
    throw studioError(
      "PROGRAM_STUDIO_BUILD_NOT_SUCCEEDED",
      "Only a succeeded build can be published as a Release",
    );
  }
  if (normalizedBuild.modelRef.modelId !== normalizedModel.modelId
    || normalizedBuild.modelRef.modelRevision !== normalizedModel.modelRevision
    || normalizedBuild.modelRef.modelDigest !== normalizedModel.modelDigest) {
    throw studioError(
      "PROGRAM_STUDIO_BUILD_STALE",
      "The build does not match the current Program Model",
    );
  }
  const releaseId = "release:" + digestOf({
    cardId: normalizedModel.cardRef.cardId,
    modelDigest: normalizedModel.modelDigest,
    buildDigest: normalizedBuild.buildDigest,
  }).slice(7, 31);
  const existing = existingReleases.find(release => release.releaseId === releaseId);
  if (existing) {
    return {
      release: validateProgramRelease(existing),
      artifacts: {},
      reused: true,
    };
  }
  const modelContent = structuredClone(normalizedModel);
  const manifestContent = runtimePlanFor(normalizedModel);
  const modelArtifact = {
    kind: "model",
    mediaType: "application/json",
    digest: normalizedModel.modelDigest,
    sizeBytes: Buffer.byteLength(JSON.stringify(modelContent), "utf8"),
    storageKey: "program-model:" + normalizedModel.modelId + ":" + normalizedModel.modelRevision,
  };
  const manifestArtifact = {
    kind: "manifest",
    mediaType: "application/json",
    digest: digestOf(manifestContent),
    sizeBytes: Buffer.byteLength(JSON.stringify(manifestContent), "utf8"),
    storageKey: "release-manifest:" + releaseId,
  };
  const artifacts = [modelArtifact, manifestArtifact];
  const targetCapability = normalizedModel.model.targetCapability ?? null;
  const releaseModules = targetCapability
    ? normalizedModel.model.modules
        .filter(module => module.enabled)
        .map(module => ({
          moduleId: module.moduleId,
          moduleVersion: module.moduleVersion,
          required: targetCapability.modules.find(item =>
            item.moduleId === module.moduleId)?.required === true,
        }))
    : [{
        moduleId: SCENE_CORE_MODULE.moduleId,
        moduleVersion: SCENE_CORE_MODULE.moduleVersion,
        required: true,
      }];
  const requiredModuleIds = targetCapability
    ? targetCapability.modules
        .filter(module => module.required)
        .map(module => module.moduleId)
    : [SCENE_CORE_MODULE.moduleId];
  const runtimeContractRef = targetCapability
    ? {
        runtimeId: targetCapability.adapterId,
        contractId: "dsht.target-capability.v1",
        contractVersion: 1,
        capabilityDigest: targetCapability.capabilityDigest,
      }
    : {
        ...SCENE_RUNTIME_CONTRACT,
        capabilityDigest: digestOf({
          runtimeId: SCENE_RUNTIME_CONTRACT.runtimeId,
          contractId: SCENE_RUNTIME_CONTRACT.contractId,
          contractVersion: SCENE_RUNTIME_CONTRACT.contractVersion,
          modules: [SCENE_CORE_MODULE],
        }),
      };
  const release = {
    schemaVersion: PROGRAM_RELEASE_SCHEMA_VERSION,
    releaseId,
    releaseVersion: nextReleaseVersion(existingReleases),
    releaseDigest: "",
    cardRef: normalizedModel.cardRef,
    modelRef: {
      modelId: normalizedModel.modelId,
      modelRevision: normalizedModel.modelRevision,
      modelDigest: normalizedModel.modelDigest,
    },
    buildProvenance: {
      buildId: normalizedBuild.buildId,
      buildDigest: normalizedBuild.buildDigest,
      buildOutputDigest: normalizedBuild.outputDigest,
      compilerId: normalizedBuild.compilerRef.compilerId,
      compilerVersion: normalizedBuild.compilerRef.compilerVersion,
    },
    sourceSetRef: normalizedModel.sourceSetRef,
    runtimeContractRef,
    modules: releaseModules,
    compatibilityRequirements: {
      minRuntimeContractVersion: targetCapability
        ? 1
        : SCENE_RUNTIME_CONTRACT.contractVersion,
      requiredModuleIds,
      sourceRevisionSensitive: true,
    },
    payload: {
      payloadVersion: 1,
      artifactDigest: digestOf(artifacts),
      artifacts,
    },
    publishedAt: timestamp(now, "now"),
    lifecycleStatus: "published",
  };
  release.releaseDigest = programReleaseDigest(release);
  return {
    release: validateProgramRelease(release),
    artifacts: {
      [modelArtifact.storageKey]: modelContent,
      [manifestArtifact.storageKey]: manifestContent,
    },
    reused: false,
  };
}

function bindingForRelease(release, existingBinding, now) {
  return {
    schemaVersion: PROGRAM_BINDING_SCHEMA_VERSION,
    bindingId: existingBinding?.bindingId
      || "binding:" + digestOf({ cardId: release.cardRef.cardId }).slice(7, 31),
    cardId: release.cardRef.cardId,
    bindingRevision: existingBinding
      ? existingBinding.bindingRevision + 1
      : 1,
    status: "active",
    releaseRef: {
      releaseId: release.releaseId,
      releaseDigest: release.releaseDigest,
      releaseVersion: release.releaseVersion,
    },
    compatibility: {
      status: "ok",
      reasonCodes: [],
      checkedAt: timestamp(now, "now"),
      currentCardRevision: release.cardRef.cardRevision,
      currentSourceDigest: release.sourceSetRef.sourceDigest,
    },
    checkedSource: {
      cardRevision: release.cardRef.cardRevision,
      sourceDigest: release.sourceSetRef.sourceDigest,
    },
    selectedAt: timestamp(now, "now"),
    updatedAt: timestamp(now, "now"),
  };
}

function needsReviewBinding(existingBinding, reasonCode, now) {
  if (!existingBinding) return null;
  const compatibility = existingBinding.compatibility;
  return validateProgramBinding({
    ...existingBinding,
    status: "needs_review",
    compatibility: {
      ...compatibility,
      status: compatibility.status === "ok" ? "needs_review" : compatibility.status,
      reasonCodes: [...new Set([...compatibility.reasonCodes, reasonCode])],
      checkedAt: timestamp(now, "now"),
    },
    updatedAt: timestamp(now, "now"),
  });
}

function projectBinding(binding, currentCardRevision, releases, now) {
  if (!binding) return null;
  let projected = binding;
  if (binding.status === "active"
    && binding.checkedSource.cardRevision !== currentCardRevision) {
    projected = validateProgramBinding({
      ...binding,
      status: "needs_review",
      compatibility: {
        ...binding.compatibility,
        status: "needs_review",
        reasonCodes: [...new Set([
          ...binding.compatibility.reasonCodes,
          "CARD_REVISION_CHANGED",
        ])],
        checkedAt: timestamp(now, "now"),
        currentCardRevision,
      },
      updatedAt: timestamp(now, "now"),
    });
  }
  if (!binding.releaseRef) return projected;
  const release = releases.find(item =>
    item.releaseId === binding.releaseRef.releaseId);
  if (!release) {
    return validateProgramBinding({
      ...projected,
      status: "blocked",
      compatibility: {
        ...projected.compatibility,
        status: "blocked",
        reasonCodes: [...new Set([
          ...projected.compatibility.reasonCodes,
          "RELEASE_MISSING",
        ])],
        checkedAt: timestamp(now, "now"),
      },
      updatedAt: timestamp(now, "now"),
    });
  }
  if (release.releaseDigest !== binding.releaseRef.releaseDigest) {
    return validateProgramBinding({
      ...projected,
      status: "blocked",
      compatibility: {
        ...projected.compatibility,
        status: "blocked",
        reasonCodes: [...new Set([
          ...projected.compatibility.reasonCodes,
          "RELEASE_DIGEST_MISMATCH",
        ])],
        checkedAt: timestamp(now, "now"),
      },
      updatedAt: timestamp(now, "now"),
    });
  }
  if (release.lifecycleStatus === "revoked") {
    return nextLifecycleBinding(projected, release, "revoked", now);
  }
  if (release.lifecycleStatus === "archived" && projected.status === "active") {
    return nextLifecycleBinding(projected, release, "archived", now);
  }
  return projected;
}

function pruneRecord(record) {
  const builds = [...record.builds].slice(-MAX_BUILDS);
  const releases = [...record.releases];
  const keep = new Set(releases.flatMap(release =>
    release.payload.artifacts.map(artifact => artifact.storageKey)));
  const artifacts = {};
  for (const [key, value] of Object.entries(record.artifacts)) {
    if (keep.has(key)) artifacts[key] = value;
  }
  return {
    ...record,
    builds,
    releases,
    artifacts,
    usageLedgers: record.usageLedgers || {},
  };
}

function emptyRecord(cardId) {
  return {
    schemaVersion: 1,
    revision: 0,
    cardId,
    cardName: "",
    model: null,
    builds: [],
    releases: [],
    artifacts: {},
    binding: null,
    usageLedgers: {},
    updatedAt: 0,
  };
}

function normalizeRecord(value, cardId) {
  if (value === null || value === undefined) return emptyRecord(cardId);
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || value.cardId !== cardId
    || !Number.isSafeInteger(value.revision)
    || value.revision < 0) {
    throw studioError(
      "PROGRAM_STUDIO_STORAGE_INVALID",
      "Stored Studio record is invalid",
    );
  }
  const releases = Array.isArray(value.releases)
    ? value.releases.map(validateProgramRelease)
    : [];
  return {
    schemaVersion: 1,
    revision: value.revision,
    cardId,
    cardName: typeof value.cardName === "string" ? value.cardName : "",
    model: value.model === null ? null : validateProgramModel(value.model),
    builds: Array.isArray(value.builds)
      ? value.builds.map(validateProgramBuild)
      : [],
    releases,
    artifacts: isPlainObject(value.artifacts) ? structuredClone(value.artifacts) : {},
    binding: value.binding === null ? null : validateProgramBinding(value.binding),
    usageLedgers: normalizeUsageLedgers(value.usageLedgers, releases),
    updatedAt: Number.isSafeInteger(value.updatedAt) ? value.updatedAt : 0,
  };
}

function summarizeUsageLedgers(record) {
  const summary = {};
  for (const release of record.releases) {
    const ledger = record.usageLedgers[release.releaseId] ?? null;
    const refs = Array.isArray(ledger?.refs) ? ledger.refs : [];
    const reserved = refs.filter(ref => ref.state === "reserved").length;
    const live = refs.filter(ref => ref.state === "live").length;
    const removed = refs.filter(ref => ref.state === "removed").length;
    summary[release.releaseId] = {
      hasLedger: ledger !== null,
      coverage: ledger?.coverage?.state ?? "unknown",
      legacySessionsMayExist: ledger?.coverage?.legacySessionsMayExist ?? true,
      reserved,
      live,
      removed,
      protected: reserved + live,
    };
  }
  return summary;
}

function studioProjection({
  cardId,
  record,
  currentCardRevision,
  now,
  targetCapabilities = null,
}) {
  const model = record.model;
  const latestBuild = record.builds.at(-1) ?? null;
  const binding = projectBinding(
    record.binding,
    currentCardRevision,
    record.releases,
    now,
  );
  return {
    schemaVersion: 1,
    cardId,
    cardRevision: currentCardRevision,
    record: {
      revision: record.revision,
      cardName: record.cardName,
      model,
      modelScope: model === null
        ? null
        : model.schemaVersion === PROGRAM_MODEL_SCHEMA_VERSION
          ? "program"
          : "legacy-scene-snapshot",
      latestBuild,
      builds: record.builds,
      releases: record.releases,
      binding,
      updatedAt: record.updatedAt,
    },
    stale: {
      model: model !== null
        && model.cardRef.cardRevision !== currentCardRevision,
      build: latestBuild !== null
        && model !== null
        && (latestBuild.modelRef.modelDigest !== model.modelDigest),
      binding: binding?.status === "needs_review",
    },
    diagnostics: latestBuild?.diagnostics ?? [],
    usageSummary: summarizeUsageLedgers(record),
    ...(targetCapabilities === null ? {} : { targetCapabilities }),
  };
}

export function createProgramStudioService({
  tavern,
  analysisService,
  repository,
  targetCapabilityRegistry = null,
  sandboxModeAvailable = false,
  assetResolver = null,
  now = () => Date.now(),
} = {}) {
  if (!tavern || typeof tavern !== "object"
    || typeof tavern.cardRevision !== "function") {
    throw new TypeError("Program Studio requires tavern.cardRevision");
  }
  if (!repository
    || typeof repository.readCard !== "function"
    || typeof repository.writeCard !== "function") {
    throw new TypeError("Program Studio requires a card-scoped repository");
  }
  if (typeof now !== "function") {
    throw new TypeError("Program Studio now must be a function");
  }
  if (targetCapabilityRegistry !== null
    && (typeof targetCapabilityRegistry !== "object"
      || typeof targetCapabilityRegistry.resolve !== "function"
      || typeof targetCapabilityRegistry.list !== "function")) {
    throw new TypeError(
      "Program Studio targetCapabilityRegistry must expose resolve/list",
    );
  }
  if (typeof sandboxModeAvailable !== "boolean") {
    throw new TypeError("Program Studio sandboxModeAvailable must be a boolean");
  }
  if (assetResolver !== null
    && (!assetResolver
      || typeof assetResolver !== "object"
      || Array.isArray(assetResolver)
      || (assetResolver.getCardImage !== undefined
        && assetResolver.getCardImage !== null
        && typeof assetResolver.getCardImage !== "function")
      || (assetResolver.getCastAssets !== undefined
        && assetResolver.getCastAssets !== null
        && typeof assetResolver.getCastAssets !== "function"))) {
    throw new TypeError(
      "Program Studio assetResolver must expose optional getCardImage/getCastAssets functions",
    );
  }

  function targetCapabilitySummary() {
    const adapters = sandboxModeAvailable && targetCapabilityRegistry
      ? targetCapabilityRegistry.list()
      : [];
    return {
      sandboxModeAvailable,
      available: sandboxModeAvailable && adapters.length > 0,
      adapters,
      reason: sandboxModeAvailable
        ? adapters.length > 0
          ? null
          : "没有注册显式目标 Adapter 能力描述。"
        : "当前生产组装未开放沙盘目标能力。",
    };
  }

  async function currentCardRevision(cardId) {
    const revision = await tavern.cardRevision({ card: cardId });
    if (!Number.isSafeInteger(revision) || revision < 0) {
      throw studioError(
        "PROGRAM_STUDIO_CARD_REVISION_INVALID",
        "DSH cardRevision must return a non-negative integer",
      );
    }
    return revision;
  }

  async function ensureTargetCapabilityFresh({ cardId, model }) {
    const targetCapability = model?.model?.targetCapability ?? null;
    if (!targetCapability) return;
    if (!sandboxModeAvailable
      || !targetCapabilityRegistry
      || !analysisService
      || typeof analysisService.analyzeCard !== "function") {
      throw studioError(
        "PROGRAM_STUDIO_TARGET_UNAVAILABLE",
        "The target Adapter capability registry is unavailable",
      );
    }
    let analysis;
    try {
      analysis = await analysisService.analyzeCard({ cardId });
    } catch (error) {
      throw studioError(
        "PROGRAM_STUDIO_TARGET_STALE",
        "The card could not be revalidated against the target Adapter",
        error,
      );
    }
    if (analysis?.card?.revision !== model.cardRef.cardRevision) {
      throw studioError(
        "PROGRAM_STUDIO_TARGET_STALE",
        "The Program Model was generated for a different card revision",
      );
    }
    let resolution;
    try {
      resolution = targetCapabilityRegistry.resolve({
        analysis,
        selectedAdapterId: targetCapability.adapterId,
      });
    } catch (error) {
      throw studioError(
        "PROGRAM_STUDIO_TARGET_STALE",
        error?.message || "The target Adapter could not be resolved",
        error,
      );
    }
    const fresh = resolution?.selected;
    if (resolution?.status !== "available"
      || !fresh
      || fresh.adapterId !== targetCapability.adapterId
      || fresh.capabilityDigest !== targetCapability.capabilityDigest) {
      throw studioError(
        "PROGRAM_STUDIO_TARGET_STALE",
        "The selected target Adapter capability changed; reselect the target before building",
      );
    }
  }

  async function resolveConfigImport({ cardId, config, existing }) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    const input = normalizeProgramConfigInput(config);
    try {
      exactKeys(input, CONFIG_KEYS, "programConfig");
    } catch (error) {
      throw configError(
        "PROGRAM_STUDIO_CONFIG_INVALID",
        error?.message || "导入配置包含缺失或不支持的字段",
        error,
      );
    }
    if (input.format !== PROGRAM_CONFIG_FORMAT) {
      throw configError(
        "PROGRAM_STUDIO_CONFIG_FORMAT_INVALID",
        "该文件不是 DSHT Program Card 配置",
      );
    }
    if (input.schemaVersion !== PROGRAM_CONFIG_SCHEMA_VERSION) {
      throw configError(
        "PROGRAM_STUDIO_CONFIG_VERSION_INVALID",
        "只支持导入 DSHT 配置 v1",
      );
    }
    let exportedAt;
    let cardRef;
    let sourceSetRef;
    let engineProfileRef;
    let target;
    let modelBody;
    try {
      exportedAt = timestamp(input.exportedAt, "exportedAt");
      cardRef = validateCardRef(input.cardRef);
      sourceSetRef = validateSourceSetRef(input.sourceSetRef);
      engineProfileRef = validateEngineProfileRef(input.engineProfileRef);
      target = validateProgramConfigTarget(input.target);
      modelBody = validateProgramConfigModelBody(input.model);
    } catch (error) {
      if (error?.code?.startsWith("PROGRAM_STUDIO_CONFIG_")) throw error;
      throw configError(
        "PROGRAM_STUDIO_CONFIG_INVALID",
        error?.message || "导入配置结构无效",
        error,
      );
    }
    if (cardRef.cardId !== id) {
      throw configError(
        "PROGRAM_STUDIO_CONFIG_CARD_MISMATCH",
        "导入配置属于另一张卡片，已失败关闭",
      );
    }
    const actualRevision = await currentCardRevision(id);
    if (cardRef.cardRevision !== actualRevision) {
      throw configError(
        "PROGRAM_STUDIO_CONFIG_CARD_MISMATCH",
        "导入配置的卡片 revision 与当前卡不一致；请重新生成或选择匹配版本",
      );
    }
    if (!analysisService || typeof analysisService.analyzeCard !== "function") {
      throw configError(
        "PROGRAM_STUDIO_CONFIG_ANALYSIS_UNAVAILABLE",
        "当前宿主无法重新解析卡片来源，导入已失败关闭",
      );
    }
    const selectedSourceIds = sourceSetRef.sources
      .filter(source => source.kind === "standalone")
      .map(source => source.sourceId);
    let analysis;
    try {
      analysis = await analysisService.analyzeCard({
        cardId: id,
        selectedSourceIds,
      });
    } catch (error) {
      throw configError(
        "PROGRAM_STUDIO_CONFIG_SOURCE_MISMATCH",
        "当前卡无法重新解析导入配置引用的来源",
        error,
      );
    }
    if (analysis?.card?.cardId !== id
      || analysis?.card?.revision !== actualRevision) {
      throw configError(
        "PROGRAM_STUDIO_CONFIG_CARD_MISMATCH",
        "导入校验期间卡片 identity 或 revision 发生变化",
      );
    }
    const referenceModel = buildProgramModelFromAnalysis({
      analysis,
      existingModel: existing.model,
      now: now(),
    });
    if (!isDeepStrictEqual(sourceSetRef, referenceModel.sourceSetRef)) {
      throw configError(
        "PROGRAM_STUDIO_CONFIG_SOURCE_MISMATCH",
        "导入配置的来源集合或 Digest 与当前卡不一致",
      );
    }
    const at = timestamp(now(), "now");
    let canonicalProfileRef;
    let canonicalBody;
    let canonicalEnabledModules;
    let canonicalTarget = null;
    if (target === null) {
      canonicalProfileRef = sceneCoreEngineProfileRef();
      if (!isDeepStrictEqual(engineProfileRef, canonicalProfileRef)) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_PROFILE_MISMATCH",
          "导入配置的 Engine Profile 与 scene-core 参考契约不匹配",
        );
      }
      const expectedModules = [{
        moduleId: SCENE_CORE_MODULE.moduleId,
        moduleVersion: SCENE_CORE_MODULE.moduleVersion,
        enabled: true,
      }];
      if (!isDeepStrictEqual(modelBody.modules, expectedModules)) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_MODULE_MISMATCH",
          "scene-core 配置只能启用 scene-core 模块",
        );
      }
      canonicalEnabledModules = expectedModules;
      try {
        canonicalBody = validateProgramModelBody({
          ...modelBody,
          modules: expectedModules,
        }, { editableOnly: false });
      } catch (error) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_INVALID",
          error?.message || "scene-core 模型无效",
          error,
        );
      }
      const turn = canonicalBody.stateVariables.find(variable =>
        variable.path === "scene.turn");
      if (turn && (turn.type !== "integer" || turn.required !== true)) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_STATE_MISMATCH",
          "scene.turn 必须是 required integer",
        );
      }
    } else {
      if (!sandboxModeAvailable || !targetCapabilityRegistry) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_TARGET_UNAVAILABLE",
          "当前组装没有可用的目标 Adapter 能力注册表",
        );
      }
      let resolution;
      try {
        resolution = targetCapabilityRegistry.resolve({
          analysis,
          selectedAdapterId: target.adapterId,
        });
      } catch (error) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_TARGET_UNAVAILABLE",
          "无法解析导入配置的目标 Adapter",
          error,
        );
      }
      const capability = resolution?.selected;
      if (resolution?.status !== "available"
        || !capability
        || capability.adapterId !== target.adapterId
        || capability.adapterVersion !== target.adapterVersion
        || capability.capabilityDigest !== target.capabilityDigest) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_TARGET_MISMATCH",
          "导入配置的目标 Adapter 版本或能力 Digest 与当前注册结果不一致",
        );
      }
      canonicalProfileRef = targetEngineProfileRef();
      if (!isDeepStrictEqual(engineProfileRef, canonicalProfileRef)) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_PROFILE_MISMATCH",
          "导入配置的 Engine Profile 与目标 Adapter 不匹配",
        );
      }
      const declaredIds = new Set(
        capability.modules.map(module => module.moduleId),
      );
      if (target.enabledModuleIds.some(moduleId =>
        !declaredIds.has(moduleId))) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_MODULE_MISMATCH",
          "导入配置包含目标 Adapter 未声明的模块",
        );
      }
      const enabled = new Set(target.enabledModuleIds);
      const requiredIds = capability.modules
        .filter(module => module.required)
        .map(module => module.moduleId);
      if (enabled.size === 0
        || requiredIds.some(moduleId => !enabled.has(moduleId))) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_MODULE_MISMATCH",
          "导入配置必须启用全部必需模块且至少启用一个模块",
        );
      }
      const expectedModules = capability.modules.map(module => ({
        moduleId: module.moduleId,
        moduleVersion: module.moduleVersion,
        enabled: enabled.has(module.moduleId),
      }));
      if (!isDeepStrictEqual(modelBody.modules, expectedModules)) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_MODULE_MISMATCH",
          "导入配置的模块版本或启用状态与当前目标能力不一致",
        );
      }
      const expectedStateVariables = targetStateVariablesForCapability(
        capability,
        enabled,
      );
      if (!isDeepStrictEqual(
        modelBody.stateVariables,
        expectedStateVariables,
      )) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_STATE_MISMATCH",
          "导入配置的状态变量与目标模块派生字段不一致",
        );
      }
      try {
        canonicalTarget = normalizeTargetCapabilitySnapshot({
          schemaVersion: 1,
          adapterId: capability.adapterId,
          adapterVersion: capability.adapterVersion,
          contractVersion: 1,
          engineFamily: capability.engineFamily,
          engineVersion: capability.engineVersion,
          gameMode: capability.gameMode,
          variableSchemaId: capability.variableSchemaId,
          variableSchemaVersion: capability.variableSchemaVersion,
          capabilityDigest: capability.capabilityDigest,
          cardRef: { cardId: id, cardRevision: actualRevision },
          modules: capability.modules,
        });
        canonicalBody = validateProgramModelBody({
          ...modelBody,
          modules: expectedModules,
          stateVariables: expectedStateVariables,
          targetCapability: canonicalTarget,
        }, { editableOnly: false });
      } catch (error) {
        throw configError(
          "PROGRAM_STUDIO_CONFIG_TARGET_MISMATCH",
          error?.message || "目标能力快照无法重建",
          error,
        );
      }
      canonicalEnabledModules = expectedModules;
    }
    const modelId = existing.model?.modelId
      || "model:" + digestOf({ cardId: id }).slice(7, 31);
    const modelRevision = existing.model
      ? existing.model.modelRevision + 1
      : 1;
    const evidenceBase = existing.model?.provenance?.evidenceRefs
      || evidenceRefsFor(analysis);
    const candidateModel = {
      schemaVersion: PROGRAM_MODEL_SCHEMA_VERSION,
      modelId,
      modelRevision,
      cardRef: {
        cardId: id,
        cardRevision: actualRevision,
      },
      sourceSetRef: structuredClone(referenceModel.sourceSetRef),
      engineProfileRef: structuredClone(canonicalProfileRef),
      model: canonicalBody,
      provenance: {
        modelOrigin: existing.model ? "mixed" : "player",
        evidenceRefs: [
          ...evidenceBase,
          {
            kind: "player",
            refId: "player:" + digestOf({
              cardId: id,
              importConfig: true,
            }).slice(7, 31),
          },
        ].slice(-MAX_EVIDENCE),
      },
      modelDigest: "",
      createdAt: existing.model?.createdAt ?? at,
      updatedAt: at,
    };
    candidateModel.modelDigest = programModelDigest(candidateModel);
    const validatedModel = validateProgramModel(candidateModel);
    const build = createProgramBuild({
      model: validatedModel,
      now: at,
    });
    return {
      cardName: typeof analysis.card.name === "string"
        ? boundedText(analysis.card.name, "analysis.card.name", 160)
        : existing.cardName,
      exportedAt,
      model: validatedModel,
      build,
      diagnostics: build.diagnostics,
      sourceSetRef: structuredClone(referenceModel.sourceSetRef),
      engineProfileRef: structuredClone(canonicalProfileRef),
      target: target === null
        ? null
        : {
            adapterId: target.adapterId,
            adapterVersion: target.adapterVersion,
            capabilityDigest: target.capabilityDigest,
            enabledModuleIds: canonicalEnabledModules
              .filter(module => module.enabled)
              .map(module => module.moduleId),
          },
    };
  }

  async function readStudio({ cardId } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    const record = normalizeRecord(await repository.readCard(id), id);
    const revision = await currentCardRevision(id);
    return studioProjection({
      cardId: id,
      record,
      currentCardRevision: revision,
      now: now(),
      targetCapabilities: targetCapabilitySummary(),
    });
  }

  async function exportConfig({ cardId, releaseId = null } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    if (releaseId !== null && releaseId !== undefined) {
      const releaseKey = opaqueId(releaseId, "releaseId");
      const readback = await readRelease({
        cardId: id,
        releaseId: releaseKey,
      });
      const modelArtifact = readback.release.payload.artifacts.find(
        artifact => artifact.kind === "model",
      );
      if (!modelArtifact) {
        throw studioError(
          "PROGRAM_STUDIO_ARTIFACT_MISSING",
          "The Release does not contain a model artifact",
        );
      }
      const model = readback.artifacts[modelArtifact.storageKey];
      if (model === undefined) {
        throw studioError(
          "PROGRAM_STUDIO_ARTIFACT_MISSING",
          "The Release model artifact is unavailable",
        );
      }
      return buildProgramConfigFromModel({
        model,
        now: now(),
      });
    }
    const existing = normalizeRecord(await repository.readCard(id), id);
    if (!existing.model) {
      throw studioError(
        "PROGRAM_STUDIO_MODEL_REQUIRED",
        "这张卡还没有可导出的 Program Model",
      );
    }
    return buildProgramConfigFromModel({
      model: existing.model,
      now: now(),
    });
  }

  async function previewConfigImport({ cardId, config } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    const existing = normalizeRecord(await repository.readCard(id), id);
    const resolved = await resolveConfigImport({
      cardId: id,
      config,
      existing,
    });
    return {
      schemaVersion: 1,
      cardId: id,
      cardRevision: resolved.model.cardRef.cardRevision,
      recordRevision: existing.revision,
      persisted: false,
      compatible: true,
      buildReady: resolved.build.status === "succeeded",
      summary: {
        format: PROGRAM_CONFIG_FORMAT,
        configVersion: PROGRAM_CONFIG_SCHEMA_VERSION,
        exportedAt: resolved.exportedAt,
        sourceDigest: resolved.sourceSetRef.sourceDigest,
        ruleVersion: resolved.sourceSetRef.ruleVersion,
        sources: resolved.sourceSetRef.sources.map(source => ({
          sourceId: source.sourceId,
          kind: source.kind,
          name: source.name,
          entryCount: source.entryCount,
          digest: source.digest,
        })),
        engineProfileRef: structuredClone(resolved.engineProfileRef),
        target: resolved.target
          ? structuredClone(resolved.target)
          : null,
        enabledModuleIds: resolved.model.model.modules
          .filter(module => module.enabled)
          .map(module => module.moduleId),
        stateVariableCount: resolved.model.model.stateVariables.length,
        allowedActionCount: resolved.model.model.allowedActions.length,
        minimumRuleCount: resolved.model.model.minimumRules.length,
        limitationCount: resolved.model.model.limitations.length,
        hasDefaultTemplate: Boolean(resolved.model.model.defaultTemplate),
        hasPresentation: Boolean(resolved.model.model.presentation),
      },
      diagnostics: resolved.diagnostics,
    };
  }

  async function applyConfigImport({
    cardId,
    expectedRevision,
    config,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_INVALID",
        "expectedRevision must be a non-negative integer",
      );
    }
    const existing = normalizeRecord(await repository.readCard(id), id);
    if (expectedRevision !== existing.revision) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_CONFLICT",
        "The Studio record changed before this configuration could be imported",
      );
    }
    const resolved = await resolveConfigImport({
      cardId: id,
      config,
      existing,
    });
    const at = timestamp(now(), "now");
    const record = pruneRecord({
      ...existing,
      cardName: existing.cardName || resolved.cardName || "",
      model: resolved.model,
      binding: needsReviewBinding(
        existing.binding,
        "MODEL_IMPORTED",
        at,
      ),
      updatedAt: at,
    });
    await repository.writeCard(id, record, existing.revision);
    return {
      ...await readStudio({ cardId: id }),
      imported: true,
      modelRevision: resolved.model.modelRevision,
      buildReady: resolved.build.status === "succeeded",
      diagnostics: resolved.diagnostics,
    };
  }

  async function generateModel({
    cardId,
    expectedRevision = null,
    openingId = null,
    openingDigest = null,
    selectedSourceIds,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    if (expectedRevision !== null
      && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0)) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_INVALID",
        "expectedRevision must be null or a non-negative integer",
      );
    }
    if (!analysisService || typeof analysisService.analyzeCard !== "function") {
      throw studioError(
        "PROGRAM_STUDIO_ANALYSIS_UNAVAILABLE",
        "This host cannot read cards for Studio analysis",
      );
    }
    if (openingId !== null
      && (typeof openingId !== "string" || !openingId.trim())) {
      throw studioError(
        "PROGRAM_STUDIO_OPENING_INVALID",
        "openingId must be null or a non-empty string",
      );
    }
    if (openingId !== null && !openingDigest) {
      throw studioError(
        "PROGRAM_STUDIO_OPENING_DIGEST_REQUIRED",
        "openingDigest is required when openingId is provided",
      );
    }
    if (openingDigest !== null
      && (typeof openingDigest !== "string"
        || !/^sha256:[0-9a-f]{64}$/u.test(openingDigest))) {
      throw studioError(
        "PROGRAM_STUDIO_OPENING_DIGEST_INVALID",
        "openingDigest must be a SHA-256 digest when provided",
      );
    }
    if (openingId === null && openingDigest !== null) {
      throw studioError(
        "PROGRAM_STUDIO_OPENING_INVALID",
        "openingDigest requires openingId",
      );
    }
    const existing = normalizeRecord(await repository.readCard(id), id);
    const actualRevision = existing.revision;
    if (expectedRevision !== null && expectedRevision !== actualRevision) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_CONFLICT",
        "The Studio record changed before this model could be generated",
      );
    }
    const analysis = await analysisService.analyzeCard({
      cardId: id,
      selectedSourceIds,
      ...(openingId === null
        ? {}
        : {
            selectedOpeningId: openingId,
            selectedOpeningDigest: openingDigest,
          }),
    });
    const model = buildProgramModelFromAnalysis({
      analysis,
      existingModel: existing.model,
      now: now(),
      includeOpeningDefaults: openingId !== null,
    });
    const record = pruneRecord({
      ...existing,
      cardName: analysis.card.name,
      model,
      binding: needsReviewBinding(existing.binding, "MODEL_REGENERATED", now()),
      updatedAt: now(),
    });
    await repository.writeCard(id, record, actualRevision);
    return readStudio({ cardId: id });
  }

  async function saveModel({
    cardId,
    expectedRevision,
    body,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_INVALID",
        "expectedRevision must be a non-negative integer",
      );
    }
    const existing = normalizeRecord(await repository.readCard(id), id);
    if (!existing.model) {
      throw studioError(
        "PROGRAM_STUDIO_MODEL_REQUIRED",
        "Generate a Program Model before saving edits",
      );
    }
    if (expectedRevision !== existing.revision) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_CONFLICT",
        "The Studio record changed before this model could be saved",
      );
    }
    const normalizedBody = normalizeEditableProgramModelBody(body);
    const inputHasPresentation = isPlainObject(body)
      && Object.hasOwn(body, "presentation");
    const targetCapability = existing.model.model.targetCapability ?? null;
    if (targetCapability && !targetStateVariablesMatch(
      normalizedBody.stateVariables,
      targetStateVariablesForBody({
        modules: existing.model.model.modules,
        targetCapability,
      }),
    )) {
      throw studioError(
        "PROGRAM_STUDIO_TARGET_STATE_INVALID",
        "Target model stateVariables must match enabled target module fields",
      );
    }
    const nextPresentation = inputHasPresentation
      ? normalizedBody.presentation
      : existing.model.model.presentation;
    const nextModelBody = {
      ...normalizedBody,
      modules: existing.model.model.modules,
      ...(targetCapability ? { targetCapability } : {}),
    };
    if (nextPresentation) {
      nextModelBody.presentation = nextPresentation;
    } else {
      delete nextModelBody.presentation;
    }
    const model = {
      ...existing.model,
      schemaVersion: PROGRAM_MODEL_SCHEMA_VERSION,
      modelRevision: existing.model.modelRevision + 1,
      model: nextModelBody,
      provenance: {
        ...existing.model.provenance,
        modelOrigin: existing.model.provenance.modelOrigin === "local"
          ? "mixed"
          : existing.model.provenance.modelOrigin,
        evidenceRefs: [
          ...existing.model.provenance.evidenceRefs,
          {
            kind: "player",
            refId: "player:" + digestOf({ cardId: id }).slice(7, 31),
          },
        ].slice(-MAX_EVIDENCE),
      },
      modelDigest: "",
      updatedAt: now(),
    };
    model.modelDigest = programModelDigest(model);
    const record = pruneRecord({
      ...existing,
      model: validateProgramModel(model),
      binding: needsReviewBinding(existing.binding, "MODEL_CHANGED", now()),
      updatedAt: now(),
    });
    await repository.writeCard(id, record, existing.revision);
    return readStudio({ cardId: id });
  }

  async function selectTarget({
    cardId,
    expectedRevision,
    adapterId,
    enabledModuleIds,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_INVALID",
        "expectedRevision must be a non-negative integer",
      );
    }
    const existing = normalizeRecord(await repository.readCard(id), id);
    if (!existing.model) {
      throw studioError(
        "PROGRAM_STUDIO_MODEL_REQUIRED",
        "Generate a Program Model before selecting a target",
      );
    }
    if (existing.model.schemaVersion !== PROGRAM_MODEL_SCHEMA_VERSION) {
      throw studioError(
        "PROGRAM_STUDIO_MODEL_LEGACY",
        "A legacy scene-snapshot model must be migrated before selecting a target",
      );
    }
    if (expectedRevision !== existing.revision) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_CONFLICT",
        "The Studio record changed before the target could be selected",
      );
    }
    const actualCardRevision = await currentCardRevision(id);
    if (existing.model.cardRef.cardRevision !== actualCardRevision) {
      throw studioError(
        "PROGRAM_STUDIO_MODEL_STALE",
        "The Program Model was generated for a different card revision",
      );
    }
    const {
      targetCapability: _previousTarget,
      ...baseBody
    } = existing.model.model;
    let nextBody;
    let nextEngineProfileRef;
    if (adapterId === null) {
      nextBody = validateProgramModelBody({
        ...baseBody,
        stateVariables: [
          { path: "scene.turn", type: "integer", required: true },
          { path: "scene.lastAction", type: "string", required: false },
        ],
        modules: [{
          moduleId: SCENE_CORE_MODULE.moduleId,
          moduleVersion: SCENE_CORE_MODULE.moduleVersion,
          enabled: true,
        }],
      });
      nextEngineProfileRef = {
        profileId: SCENE_RUNTIME_CONTRACT.runtimeId,
        profileVersion: SCENE_CORE_MODULE.moduleVersion,
        contractVersion: SCENE_RUNTIME_CONTRACT.contractVersion,
      };
    } else {
      if (!sandboxModeAvailable
        || !targetCapabilityRegistry
        || !analysisService
        || typeof analysisService.analyzeCard !== "function") {
        throw studioError(
          "PROGRAM_STUDIO_SANDBOX_UNAVAILABLE",
          "This Studio assembly has no explicit target Adapter capability registry",
        );
      }
      const selectedAdapterId = identifier(adapterId, "adapterId");
      let requestedModules = null;
      if (enabledModuleIds !== undefined) {
        if (!Array.isArray(enabledModuleIds)
          || enabledModuleIds.length > 32
          || enabledModuleIds.some(value =>
            typeof value !== "string" || !IDENTIFIER.test(value))
          || new Set(enabledModuleIds).size !== enabledModuleIds.length) {
          throw studioError(
            "PROGRAM_STUDIO_VALUE_INVALID",
            "enabledModuleIds must be a unique array of module identifiers",
          );
        }
        requestedModules = [...enabledModuleIds];
      }
      const analysis = await analysisService.analyzeCard({ cardId: id });
      if (analysis?.card?.revision !== existing.model.cardRef.cardRevision) {
        throw studioError(
          "PROGRAM_STUDIO_MODEL_STALE",
          "The target capability must be bound to the current card revision",
        );
      }
      let resolution;
      try {
        resolution = targetCapabilityRegistry.resolve({
          analysis,
          selectedAdapterId,
        });
      } catch (error) {
        throw studioError(
          "PROGRAM_STUDIO_TARGET_UNAVAILABLE",
          error?.message || "Target capability could not be resolved",
          error,
        );
      }
      if (resolution?.status !== "available" || !resolution.selected) {
        throw studioError(
          "PROGRAM_STUDIO_TARGET_UNAVAILABLE",
          resolution?.reason || "No explicit target Adapter matches this card",
        );
      }
      const capability = resolution.selected;
      const declaredIds = new Set(
        capability.modules.map(module => module.moduleId),
      );
      if (requestedModules?.some(moduleId => !declaredIds.has(moduleId))) {
        throw studioError(
          "PROGRAM_STUDIO_TARGET_MODULE_UNKNOWN",
          "enabledModuleIds contains a module not declared by the target Adapter",
        );
      }
      const requiredModules = capability.modules
        .filter(module => module.required)
        .map(module => module.moduleId);
      if (requestedModules === null && requiredModules.length === 0) {
        throw studioError(
          "PROGRAM_STUDIO_TARGET_MODULES_REQUIRED",
          "Select at least one declared target module explicitly",
        );
      }
      const enabled = new Set(
        requestedModules ?? requiredModules,
      );
      if (requiredModules.some(moduleId => !enabled.has(moduleId))) {
        throw studioError(
          "PROGRAM_STUDIO_TARGET_MODULE_REQUIRED",
          "Required target modules must remain enabled",
        );
      }
      if (enabled.size === 0) {
        throw studioError(
          "PROGRAM_STUDIO_TARGET_MODULES_REQUIRED",
          "At least one target module must be enabled",
        );
      }
      const stateVariables = [];
      const seenPaths = new Set();
      for (const module of capability.modules) {
        if (!enabled.has(module.moduleId)) continue;
        for (const field of module.fields) {
          const path = "modules." + module.moduleId + "." + field.path;
          if (!STATE_PATH.test(path)) {
            throw studioError(
              "PROGRAM_STUDIO_STATE_VARIABLE_PATH_INVALID",
              "Target field path cannot be projected into a bounded state path",
            );
          }
          if (seenPaths.has(path)) continue;
          seenPaths.add(path);
          stateVariables.push({
            path,
            type: field.type,
            required: field.required === true,
          });
        }
      }
      if (stateVariables.length > MAX_STATE_VARIABLES) {
        throw studioError(
          "PROGRAM_STUDIO_STATE_VARIABLE_LIMIT",
          "Selected target modules declare more state fields than Studio can store",
        );
      }
      const targetCapability = normalizeTargetCapabilitySnapshot({
        schemaVersion: 1,
        adapterId: capability.adapterId,
        adapterVersion: capability.adapterVersion,
        contractVersion: 1,
        engineFamily: capability.engineFamily,
        engineVersion: capability.engineVersion,
        gameMode: capability.gameMode,
        variableSchemaId: capability.variableSchemaId,
        variableSchemaVersion: capability.variableSchemaVersion,
        capabilityDigest: capability.capabilityDigest,
        cardRef: existing.model.cardRef,
        modules: capability.modules,
      });
      nextBody = validateProgramModelBody({
        ...baseBody,
        stateVariables: stateVariables.length
          ? stateVariables
          : [{ path: "scene.turn", type: "integer", required: true }],
        modules: capability.modules.map(module => ({
          moduleId: module.moduleId,
          moduleVersion: module.moduleVersion,
          enabled: enabled.has(module.moduleId),
        })),
        targetCapability,
      });
      nextEngineProfileRef = {
        profileId: "target-capability",
        profileVersion: "1.0.0",
        contractVersion: 1,
      };
    }
    const model = {
      ...existing.model,
      modelRevision: existing.model.modelRevision + 1,
      engineProfileRef: nextEngineProfileRef,
      model: nextBody,
      provenance: {
        ...existing.model.provenance,
        modelOrigin: existing.model.provenance.modelOrigin === "local"
          ? "mixed"
          : existing.model.provenance.modelOrigin,
        evidenceRefs: [
          ...existing.model.provenance.evidenceRefs,
          {
            kind: "player",
            refId: "player:" + digestOf({ cardId: id, target: true }).slice(7, 31),
          },
        ].slice(-MAX_EVIDENCE),
      },
      modelDigest: "",
      updatedAt: now(),
    };
    model.modelDigest = programModelDigest(model);
    const record = pruneRecord({
      ...existing,
      model: validateProgramModel(model),
      binding: needsReviewBinding(existing.binding, "TARGET_CHANGED", now()),
      updatedAt: now(),
    });
    await repository.writeCard(id, record, existing.revision);
    return readStudio({ cardId: id });
  }

  async function buildModel({
    cardId,
    expectedRevision,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_INVALID",
        "expectedRevision must be a non-negative integer",
      );
    }
    const existing = normalizeRecord(await repository.readCard(id), id);
    if (!existing.model) {
      throw studioError(
        "PROGRAM_STUDIO_MODEL_REQUIRED",
        "Generate a Program Model before building",
      );
    }
    if (expectedRevision !== existing.revision) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_CONFLICT",
        "The Studio record changed before this model could be built",
      );
    }
    await ensureTargetCapabilityFresh({ cardId: id, model: existing.model });
    const build = createProgramBuild({ model: existing.model, now: now() });
    const builds = existing.builds.filter(item => item.buildId !== build.buildId);
    builds.push(build);
    const record = pruneRecord({
      ...existing,
      builds,
      binding: build.status === "succeeded"
        ? existing.binding
        : needsReviewBinding(existing.binding, "BUILD_FAILED", now()),
      updatedAt: now(),
    });
    await repository.writeCard(id, record, existing.revision);
    const studio = await readStudio({ cardId: id });
    return {
      ...studio,
      build,
    };
  }

  async function publishRelease({
    cardId,
    expectedRevision,
    buildId,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_INVALID",
        "expectedRevision must be a non-negative integer",
      );
    }
    const buildKey = opaqueId(buildId, "buildId");
    const existing = normalizeRecord(await repository.readCard(id), id);
    if (!existing.model) {
      throw studioError(
        "PROGRAM_STUDIO_MODEL_REQUIRED",
        "Generate a Program Model before publishing",
      );
    }
    if (expectedRevision !== existing.revision) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_CONFLICT",
        "The Studio record changed before this Release could be published",
      );
    }
    const build = existing.builds.find(item => item.buildId === buildKey);
    if (!build) {
      throw studioError(
        "PROGRAM_STUDIO_BUILD_NOT_FOUND",
        "The requested build is not present in this Studio record",
      );
    }
    const published = createProgramRelease({
      model: existing.model,
      build,
      existingReleases: existing.releases,
      now: now(),
    });
    const releases = published.reused
      ? existing.releases
      : [...existing.releases, published.release];
    const record = pruneRecord({
      ...existing,
      releases,
      artifacts: {
        ...existing.artifacts,
        ...published.artifacts,
      },
      updatedAt: now(),
    });
    await repository.writeCard(id, record, existing.revision);
    const studio = await readStudio({ cardId: id });
    return {
      ...studio,
      release: published.release,
      reused: published.reused,
    };
  }

  async function selectBinding({
    cardId,
    expectedRevision,
    releaseId,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_INVALID",
        "expectedRevision must be a non-negative integer",
      );
    }
    const releaseKey = opaqueId(releaseId, "releaseId");
    const existing = normalizeRecord(await repository.readCard(id), id);
    if (expectedRevision !== existing.revision) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_CONFLICT",
        "The Studio record changed before this Binding could be selected",
      );
    }
    const release = existing.releases.find(item =>
      item.releaseId === releaseKey);
    if (!release) {
      throw studioError(
        "PROGRAM_STUDIO_RELEASE_NOT_FOUND",
        "The requested Release is not present in this Studio record",
      );
    }
    if (release.lifecycleStatus !== "published") {
      throw studioError(
        "PROGRAM_STUDIO_RELEASE_NOT_BINDABLE",
        "Only a published Release can be bound for future Sessions",
      );
    }
    const actualCardRevision = await currentCardRevision(id);
    if (release.cardRef.cardRevision !== actualCardRevision) {
      throw studioError(
        "PROGRAM_STUDIO_RELEASE_CARD_STALE",
        "The Release was built for a different card revision",
      );
    }
    if (existing.binding
      && existing.binding.status === "active"
      && existing.binding.releaseRef?.releaseId === release.releaseId
      && existing.binding.releaseRef?.releaseDigest === release.releaseDigest
      && existing.binding.checkedSource.cardRevision === actualCardRevision) {
      return {
        ...await readStudio({ cardId: id }),
        reused: true,
      };
    }
    const binding = validateProgramBinding(
      bindingForRelease(release, existing.binding, now()),
    );
    const record = pruneRecord({
      ...existing,
      binding,
      updatedAt: now(),
    });
    await repository.writeCard(id, record, existing.revision);
    return {
      ...await readStudio({ cardId: id }),
      reused: false,
    };
  }

  async function changeReleaseLifecycle({
    cardId,
    expectedRevision,
    releaseId,
    lifecycleStatus,
  }) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_INVALID",
        "expectedRevision must be a non-negative integer",
      );
    }
    const releaseKey = opaqueId(releaseId, "releaseId");
    const existing = normalizeRecord(await repository.readCard(id), id);
    if (expectedRevision !== existing.revision) {
      throw studioError(
        "PROGRAM_STUDIO_REVISION_CONFLICT",
        "The Studio record changed before this Release lifecycle update",
      );
    }
    const release = existing.releases.find(item =>
      item.releaseId === releaseKey);
    if (!release) {
      throw studioError(
        "PROGRAM_STUDIO_RELEASE_NOT_FOUND",
        "The requested Release is not present in this Studio record",
      );
    }
    if (release.lifecycleStatus === lifecycleStatus) {
      return {
        ...await readStudio({ cardId: id }),
        release,
        reused: true,
      };
    }
    if (release.lifecycleStatus !== "published") {
      throw studioError(
        "PROGRAM_STUDIO_RELEASE_TRANSITION_INVALID",
        "A revoked or archived Release cannot change lifecycle state again",
      );
    }
    const nextRelease = validateProgramRelease({
      ...release,
      lifecycleStatus,
    });
    const releases = existing.releases.map(item =>
      item.releaseId === release.releaseId ? nextRelease : item);
    const at = now();
    const record = pruneRecord({
      ...existing,
      releases,
      binding: nextLifecycleBinding(
        existing.binding,
        nextRelease,
        lifecycleStatus,
        at,
      ),
      updatedAt: at,
    });
    await repository.writeCard(id, record, existing.revision);
    return {
      ...await readStudio({ cardId: id }),
      release: nextRelease,
      reused: false,
    };
  }

  async function archiveRelease({
    cardId,
    expectedRevision,
    releaseId,
  } = {}) {
    return changeReleaseLifecycle({
      cardId,
      expectedRevision,
      releaseId,
      lifecycleStatus: "archived",
    });
  }

  async function revokeRelease({
    cardId,
    expectedRevision,
    releaseId,
  } = {}) {
    return changeReleaseLifecycle({
      cardId,
      expectedRevision,
      releaseId,
      lifecycleStatus: "revoked",
    });
  }

  async function reserveReleaseUsage({
    cardId,
    releaseId,
    releaseDigest: expectedDigest = null,
    sessionId,
    gameId,
    usageRefId,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    const releaseKey = opaqueId(releaseId, "releaseId");
    const sessionKey = opaqueId(sessionId, "sessionId");
    const gameKey = opaqueId(gameId, "gameId");
    const usageKey = opaqueId(usageRefId, "usageRefId");
    const existing = normalizeRecord(await repository.readCard(id), id);
    const release = existing.releases.find(item =>
      item.releaseId === releaseKey);
    if (!release) {
      throw studioError(
        "PROGRAM_STUDIO_RELEASE_NOT_FOUND",
        "The requested Release is not present in this Studio record",
      );
    }
    if (expectedDigest !== null
      && digest(expectedDigest, "releaseDigest") !== release.releaseDigest) {
      throw studioError(
        "PROGRAM_STUDIO_RELEASE_DIGEST_MISMATCH",
        "The requested Release digest does not match",
      );
    }
    if (release.lifecycleStatus !== "published") {
      throw studioError(
        "PROGRAM_STUDIO_RELEASE_NOT_USABLE",
        "Only a published Release can reserve a new Session reference",
      );
    }
    const at = now();
    const ledgers = existing.usageLedgers || {};
    let ledger = ledgers[releaseKey]
      ? validateUsageLedger(ledgers[releaseKey], releaseKey)
      : newUsageLedger(release, at);
    if (ledger.releaseDigest !== release.releaseDigest) {
      throw studioError(
        "PROGRAM_STUDIO_USAGE_LEDGER_MISMATCH",
        "Release usage ledger does not match the Release digest",
      );
    }
    const existingRef = ledger.refs.find(ref =>
      ref.usageRefId === usageKey);
    if (existingRef) {
      if (existingRef.sessionId !== sessionKey
        || existingRef.gameId !== gameKey) {
        throw studioError(
          "PROGRAM_STUDIO_USAGE_REF_CONFLICT",
          "usageRefId is already reserved for another Session",
        );
      }
      if (existingRef.state === "removed") {
        throw studioError(
          "PROGRAM_STUDIO_USAGE_REF_REMOVED",
          "A removed Session reference cannot be reserved again",
        );
      }
      return {
        ledger: structuredClone(ledger),
        reused: true,
      };
    }
    if (ledger.refs.some(ref =>
      (ref.sessionId === sessionKey || ref.gameId === gameKey)
      && ref.state !== "removed")) {
      throw studioError(
        "PROGRAM_STUDIO_USAGE_SESSION_CONFLICT",
        "This game already holds another active Release reference",
      );
    }
    if (ledger.refs.length >= MAX_RELEASE_USAGE_REFS) {
      throw studioError(
        "PROGRAM_STUDIO_USAGE_LIMIT",
        "Release usage ledger has reached its reference limit",
      );
    }
    ledger = validateUsageLedger({
      ...ledger,
      refsRevision: ledger.refsRevision + 1,
      refs: [
        ...ledger.refs,
        {
          usageRefId: usageKey,
          sessionId: sessionKey,
          gameId: gameKey,
          state: "reserved",
          reservedAt: timestamp(at, "now"),
          updatedAt: timestamp(at, "now"),
        },
      ],
      lastReconciledAt: timestamp(at, "now"),
    }, releaseKey);
    const record = pruneRecord({
      ...existing,
      usageLedgers: {
        ...ledgers,
        [releaseKey]: ledger,
      },
      updatedAt: at,
    });
    await repository.writeCard(id, record, existing.revision);
    return {
      ledger: structuredClone(ledger),
      reused: false,
    };
  }

  async function confirmReleaseUsage({
    cardId,
    releaseId,
    usageRefId,
    sessionId,
    gameId,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    const releaseKey = opaqueId(releaseId, "releaseId");
    const usageKey = opaqueId(usageRefId, "usageRefId");
    const sessionKey = opaqueId(sessionId, "sessionId");
    const gameKey = opaqueId(gameId, "gameId");
    const existing = normalizeRecord(await repository.readCard(id), id);
    const ledgers = existing.usageLedgers || {};
    if (!ledgers[releaseKey]) {
      throw studioError(
        "PROGRAM_STUDIO_USAGE_LEDGER_MISSING",
        "Release usage ledger is missing",
      );
    }
    let ledger = validateUsageLedger(ledgers[releaseKey], releaseKey);
    const refIndex = ledger.refs.findIndex(ref =>
      ref.usageRefId === usageKey);
    if (refIndex < 0) {
      throw studioError(
        "PROGRAM_STUDIO_USAGE_REF_MISSING",
        "The Session reference is not reserved in its Release ledger",
      );
    }
    const currentRef = ledger.refs[refIndex];
    if (currentRef.sessionId !== sessionKey || currentRef.gameId !== gameKey) {
      throw studioError(
        "PROGRAM_STUDIO_USAGE_REF_CONFLICT",
        "The Session reference identity does not match the ledger",
      );
    }
    if (currentRef.state === "removed") {
      throw studioError(
        "PROGRAM_STUDIO_USAGE_REF_REMOVED",
        "A removed Session reference cannot return to live",
      );
    }
    if (currentRef.state === "live") {
      return {
        ledger: structuredClone(ledger),
        reused: true,
      };
    }
    const at = now();
    const refs = ledger.refs.map((ref, index) => index === refIndex
      ? {
          ...ref,
          state: "live",
          updatedAt: timestamp(at, "now"),
        }
      : ref);
    ledger = validateUsageLedger({
      ...ledger,
      refsRevision: ledger.refsRevision + 1,
      refs,
      lastReconciledAt: timestamp(at, "now"),
    }, releaseKey);
    const record = pruneRecord({
      ...existing,
      usageLedgers: {
        ...ledgers,
        [releaseKey]: ledger,
      },
      updatedAt: at,
    });
    await repository.writeCard(id, record, existing.revision);
    return {
      ledger: structuredClone(ledger),
      reused: false,
    };
  }

  async function removeReleaseUsage({
    cardId,
    releaseId,
    usageRefId,
    sessionId,
    gameId,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    const releaseKey = opaqueId(releaseId, "releaseId");
    const usageKey = opaqueId(usageRefId, "usageRefId");
    const sessionKey = opaqueId(sessionId, "sessionId");
    const gameKey = opaqueId(gameId, "gameId");
    const existing = normalizeRecord(await repository.readCard(id), id);
    const ledgers = existing.usageLedgers || {};
    if (!ledgers[releaseKey]) {
      throw studioError(
        "PROGRAM_STUDIO_USAGE_LEDGER_MISSING",
        "Release usage ledger is missing",
      );
    }
    let ledger = validateUsageLedger(ledgers[releaseKey], releaseKey);
    const refIndex = ledger.refs.findIndex(ref =>
      ref.usageRefId === usageKey);
    if (refIndex < 0) {
      throw studioError(
        "PROGRAM_STUDIO_USAGE_REF_MISSING",
        "The Session reference is not present in its Release ledger",
      );
    }
    const currentRef = ledger.refs[refIndex];
    if (currentRef.sessionId !== sessionKey || currentRef.gameId !== gameKey) {
      throw studioError(
        "PROGRAM_STUDIO_USAGE_REF_CONFLICT",
        "The Session reference identity does not match the ledger",
      );
    }
    if (currentRef.state === "removed") {
      return {
        ledger: structuredClone(ledger),
        reused: true,
      };
    }
    const at = now();
    const refs = ledger.refs.map((ref, index) => index === refIndex
      ? {
          ...ref,
          state: "removed",
          updatedAt: timestamp(at, "now"),
        }
      : ref);
    ledger = validateUsageLedger({
      ...ledger,
      refsRevision: ledger.refsRevision + 1,
      refs,
      lastReconciledAt: timestamp(at, "now"),
    }, releaseKey);
    const record = pruneRecord({
      ...existing,
      usageLedgers: {
        ...ledgers,
        [releaseKey]: ledger,
      },
      updatedAt: at,
    });
    await repository.writeCard(id, record, existing.revision);
    return {
      ledger: structuredClone(ledger),
      reused: false,
    };
  }

  async function readTargets({ cardId } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    const existing = normalizeRecord(await repository.readCard(id), id);
    const currentTarget = existing.model?.model?.targetCapability ?? null;
    const enabledModuleIds = Array.isArray(existing.model?.model?.modules)
      ? existing.model.model.modules
          .filter(module => module.enabled === true)
          .map(module => module.moduleId)
      : [];
    const selectedTarget = currentTarget
      ? {
          adapterId: currentTarget.adapterId,
          adapterVersion: currentTarget.adapterVersion,
          capabilityDigest: currentTarget.capabilityDigest,
          enabledModuleIds,
          status: "stale",
          reason: null,
        }
      : null;
    if (!sandboxModeAvailable
      || !targetCapabilityRegistry
      || !analysisService
      || typeof analysisService.analyzeCard !== "function") {
      if (selectedTarget) {
        selectedTarget.reason = sandboxModeAvailable
          ? "当前 Studio 组装没有目标能力解析器。"
          : "当前生产组装未开放沙盘目标能力。";
      }
      return {
        schemaVersion: 1,
        cardId: id,
        cardRevision: existing.model?.cardRef?.cardRevision ?? null,
        sandboxModeAvailable,
        status: "unavailable",
        reason: sandboxModeAvailable
          ? "没有注册目标 Adapter 能力描述。"
          : "当前生产组装未开放沙盘目标能力。",
        candidates: [],
        selectedTarget,
      };
    }
    let analysis;
    try {
      analysis = await analysisService.analyzeCard({ cardId: id });
    } catch (error) {
      throw studioError(
        "PROGRAM_STUDIO_TARGET_ANALYSIS_UNAVAILABLE",
        "Studio 无法读取当前卡片以解析目标能力",
        error,
      );
    }
    if (analysis?.card?.cardId !== id) {
      throw studioError(
        "PROGRAM_STUDIO_TARGET_ANALYSIS_UNAVAILABLE",
        "Studio analysis returned a different card",
      );
    }
    let resolution;
    try {
      resolution = targetCapabilityRegistry.resolve({
        analysis,
        selectedAdapterId: null,
      });
    } catch (error) {
      throw studioError(
        "PROGRAM_STUDIO_TARGET_UNAVAILABLE",
        error?.message || "Studio could not resolve target capabilities",
        error,
      );
    }
    const rawCandidates = Array.isArray(resolution?.candidates)
      ? resolution.candidates
      : [];
    const candidates = rawCandidates.map(candidate => ({
      adapterId: candidate.adapterId,
      adapterVersion: candidate.adapterVersion,
      engineFamily: candidate.engineFamily,
      engineVersion: candidate.engineVersion,
      gameMode: candidate.gameMode,
      variableSchemaId: candidate.variableSchemaId,
      variableSchemaVersion: candidate.variableSchemaVersion,
      capabilityDigest: candidate.capabilityDigest,
      requiredModuleIds: candidate.modules
        .filter(module => module.required === true)
        .map(module => module.moduleId),
      modules: candidate.modules.map(module => ({
        moduleId: module.moduleId,
        moduleVersion: module.moduleVersion,
        required: module.required === true,
        targetKind: module.targetKind,
        fieldCount: module.fields.length,
        readbackFieldCount: module.readbackFields.length,
      })),
    }));
    if (selectedTarget) {
      const current = candidates.find(candidate =>
        candidate.adapterId === currentTarget.adapterId
        && candidate.adapterVersion === currentTarget.adapterVersion
        && candidate.capabilityDigest === currentTarget.capabilityDigest);
      selectedTarget.status = current ? "current" : "stale";
      selectedTarget.reason = current
        ? null
        : "当前卡已不再解析到这份目标能力快照，需要重新选择 Adapter。";
    }
    return {
      schemaVersion: 1,
      cardId: id,
      cardRevision: analysis.card.revision,
      sandboxModeAvailable,
      status: typeof resolution?.status === "string"
        ? resolution.status
        : "unavailable",
      reason: typeof resolution?.reason === "string"
        ? resolution.reason
        : null,
      candidates,
      selectedTarget,
    };
  }

  async function previewStudio({
    cardId,
    releaseId = null,
    gameId = null,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    const releaseKey = releaseId === null || releaseId === undefined
      ? null
      : opaqueId(releaseId, "releaseId");
    const previewGameId = gameId === null || gameId === undefined
      ? null
      : boundedText(gameId, "gameId", 512, { required: true });
    const existing = normalizeRecord(await repository.readCard(id), id);
    const currentRevision = await currentCardRevision(id);
    let assetGameId = previewGameId;
    let gameCardMismatch = false;
    if (previewGameId !== null) {
      if (typeof tavern.getGameCardId === "function") {
        try {
          const boundCardId = await tavern.getGameCardId({
            gameId: previewGameId,
          });
          if (boundCardId !== id) {
            assetGameId = null;
            gameCardMismatch = true;
          }
        } catch {
          assetGameId = null;
          gameCardMismatch = true;
        }
      } else {
        assetGameId = null;
        gameCardMismatch = true;
      }
    }
    let model = null;
    let source = "draft";
    let releaseSummary = null;
    if (releaseKey !== null) {
      const readback = await readRelease({
        cardId: id,
        releaseId: releaseKey,
      });
      const modelArtifact = readback.release.payload.artifacts.find(
        artifact => artifact.kind === "model",
      );
      if (!modelArtifact) {
        throw studioError(
          "PROGRAM_STUDIO_ARTIFACT_MISSING",
          "The Release does not contain a model artifact",
        );
      }
      const artifact = readback.artifacts[modelArtifact.storageKey];
      if (artifact === undefined) {
        throw studioError(
          "PROGRAM_STUDIO_ARTIFACT_MISSING",
          "The Release model artifact is unavailable",
        );
      }
      model = validateProgramModel(artifact);
      source = "release";
      releaseSummary = {
        releaseId: readback.release.releaseId,
        releaseVersion: readback.release.releaseVersion,
        releaseDigest: readback.release.releaseDigest,
        lifecycleStatus: readback.release.lifecycleStatus,
        publishedAt: readback.release.publishedAt,
        cardRef: readback.release.cardRef,
      };
    } else {
      model = existing.model;
    }
    const boundary = Object.freeze({
      previewOnly: true,
      persisted: false,
      sessionCreated: false,
      modelCalled: false,
      receiptGenerated: false,
    });
    if (!model) {
      return {
        schemaVersion: 1,
        cardId: id,
        cardName: existing.cardName || null,
        cardRevision: currentRevision,
        available: false,
        source,
        release: releaseSummary,
        reason: "PROGRAM_STUDIO_MODEL_REQUIRED",
        boundary,
      };
    }
    const targetCapability = model.model.targetCapability ?? null;
    const modelModules = new Map(
      model.model.modules.map(module => [module.moduleId, module]),
    );
    let modules;
    if (targetCapability) {
      const readbackByModule = new Map(
        targetCapability.modules.map(module => [
          module.moduleId,
          new Set(module.readbackFields),
        ]),
      );
      modules = targetCapability.modules.map(module => ({
        moduleId: module.moduleId,
        moduleVersion: module.moduleVersion,
        required: module.required,
        targetKind: module.targetKind,
        enabled: modelModules.get(module.moduleId)?.enabled === true,
        fields: module.fields.map(field => ({
          path: field.path,
          type: field.type,
          required: field.required,
          readback: readbackByModule.get(module.moduleId)?.has(field.path) === true,
        })),
      }));
    } else {
      modules = model.model.modules.map(module => ({
        moduleId: module.moduleId,
        moduleVersion: module.moduleVersion,
        required: module.moduleId === SCENE_CORE_MODULE.moduleId,
        targetKind: module.moduleId === SCENE_CORE_MODULE.moduleId
          ? "core"
          : "extension",
        enabled: module.enabled,
        fields: model.model.stateVariables.map(variable => ({
          path: variable.path,
          type: variable.type,
          required: variable.required,
          readback: variable.path.startsWith("scene.")
            && variable.path !== "scene.lastAction",
        })),
      }));
    }
    let presentation = null;
    if (model.schemaVersion === PROGRAM_MODEL_SCHEMA_VERSION
      && model.model.presentation) {
      presentation = await resolveRuntimePresentation({
        presentation: model.model.presentation,
        gameId: assetGameId,
        getCardImage: assetResolver?.getCardImage ?? null,
        getCastAssets: assetResolver?.getCastAssets ?? null,
      });
    }
    const defaultTemplate = programDefaultTemplateFromModel(model);
    const adapterKnown = targetCapability
      ? Boolean(
          sandboxModeAvailable
          && targetCapabilityRegistry
          && targetCapabilityRegistry.list().some(adapter =>
            adapter.adapterId === targetCapability.adapterId
            && adapter.adapterVersion === targetCapability.adapterVersion),
        )
      : false;
    const execution = targetCapability
      ? {
          kind: "target-adapter-contract",
          available: adapterKnown,
          status: adapterKnown ? "contract-only" : "unavailable",
          reason: adapterKnown
            ? "Studio 只预览目标 Adapter 的契约与受控槽位，不执行目标规则或动作。"
            : "目标 Adapter 不在当前组装中，试读只展示已保存的契约快照。",
        }
      : {
          kind: "scene-core-reference",
          available: true,
          status: "reference-preview",
          reason: null,
        };
    const warnings = [];
    if (model.cardRef.cardRevision !== currentRevision) {
      warnings.push({
        code: "PROGRAM_STUDIO_PREVIEW_STALE_CARD",
        message: "这份模型基于旧卡版本；正式发布前需要复核。",
      });
    }
    if (releaseSummary
      && releaseSummary.lifecycleStatus !== "published") {
      warnings.push({
        code: "PROGRAM_STUDIO_PREVIEW_RELEASE_LIFECYCLE",
        message: "该 Release 当前状态为 "
          + releaseSummary.lifecycleStatus + "，只用于只读试读。",
      });
    }
    if (targetCapability && !adapterKnown) {
      warnings.push({
        code: "PROGRAM_STUDIO_PREVIEW_TARGET_UNAVAILABLE",
        message: "目标 Adapter 当前不可用；试读不会执行它的规则。",
      });
    }
    if (presentation?.background?.status === "unavailable") {
      warnings.push({
        code: "PROGRAM_STUDIO_PREVIEW_BACKGROUND_UNAVAILABLE",
        message: "宿主未提供可用的卡片封面，背景槽位保持 unavailable。",
      });
    }
    if (presentation?.portraits?.some(slot => slot.status === "unavailable")) {
      warnings.push({
        code: "PROGRAM_STUDIO_PREVIEW_PORTRAIT_UNAVAILABLE",
        message: "部分立绘槽位没有匹配到宿主素材，保持 unavailable。",
      });
    }
    const requestsHostAssets = Boolean(
      model.schemaVersion === PROGRAM_MODEL_SCHEMA_VERSION
      && model.model.presentation
      && (model.model.presentation.background.kind === "card-cover"
        || model.model.presentation.portraits.some(slot =>
          slot.source === "cast-asset")),
    );
    if (gameCardMismatch && requestsHostAssets) {
      warnings.push({
        code: "PROGRAM_STUDIO_PREVIEW_GAME_CARD_MISMATCH",
        message: "当前对局绑定的不是这张卡，宿主素材槽位保持 unavailable。",
      });
    }
    return {
      schemaVersion: 1,
      available: true,
      cardId: id,
      cardName: existing.cardName || null,
      cardRevision: currentRevision,
      source,
      release: releaseSummary,
      modelRef: {
        modelId: model.modelId,
        modelRevision: model.modelRevision,
        modelDigest: model.modelDigest,
      },
      engineProfileRef: model.engineProfileRef,
      target: targetCapability
        ? {
            adapterId: targetCapability.adapterId,
            adapterVersion: targetCapability.adapterVersion,
            contractVersion: targetCapability.contractVersion,
            engineFamily: targetCapability.engineFamily,
            engineVersion: targetCapability.engineVersion,
            gameMode: targetCapability.gameMode,
            variableSchemaId: targetCapability.variableSchemaId,
            variableSchemaVersion: targetCapability.variableSchemaVersion,
            capabilityDigest: targetCapability.capabilityDigest,
          }
        : null,
      execution,
      defaultTemplate: defaultTemplate ?? null,
      stateVariables: model.model.stateVariables,
      modules,
      presentation,
      warnings,
      boundary,
    };
  }

  async function readRelease({
    cardId,
    releaseId,
  } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    const releaseKey = opaqueId(releaseId, "releaseId");
    const record = normalizeRecord(await repository.readCard(id), id);
    const release = record.releases.find(item => item.releaseId === releaseKey);
    if (!release) {
      throw studioError(
        "PROGRAM_STUDIO_RELEASE_NOT_FOUND",
        "The requested Release is not present in this Studio record",
      );
    }
    const artifacts = {};
    for (const artifact of release.payload.artifacts) {
      if (record.artifacts[artifact.storageKey] === undefined) {
        throw studioError(
          "PROGRAM_STUDIO_ARTIFACT_MISSING",
          "The Release references an artifact that is no longer stored",
        );
      }
      artifacts[artifact.storageKey] = structuredClone(
        record.artifacts[artifact.storageKey],
      );
    }
    return {
      release,
      artifacts,
    };
  }

  return Object.freeze({
    readStudio,
    exportConfig,
    previewConfigImport,
    applyConfigImport,
    readTargets,
    previewStudio,
    generateModel,
    saveModel,
    selectTarget,
    buildModel,
    publishRelease,
    selectBinding,
    archiveRelease,
    revokeRelease,
    reserveReleaseUsage,
    confirmReleaseUsage,
    removeReleaseUsage,
    readRelease,
  });
}
