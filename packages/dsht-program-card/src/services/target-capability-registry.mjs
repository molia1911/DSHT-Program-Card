import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

export const TARGET_CAPABILITY_SCHEMA_VERSION = 1;
export const TARGET_CAPABILITY_CONTRACT_VERSION = 1;

const IDENTIFIER = /^[a-z][a-z0-9._-]{0,95}$/;
const FIELD_PATH = /^[a-z][a-z0-9_.-]{0,127}$/;
const SEMVER = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-((?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const ENGINE_FAMILY = /^[^\s:]{1,128}:[a-z][a-z0-9._-]{0,63}$/;
const FIELD_TYPES = Object.freeze([
  "string",
  "number",
  "integer",
  "boolean",
  "object",
  "array",
]);
const TARGET_KINDS = Object.freeze(["core", "extension"]);

function capabilityError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clone(value) {
  return structuredClone(value);
}

function exactKeys(value, keys, label) {
  if (!isPlainObject(value)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + " must be an object");
  }
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length
    || actual.some((key, index) => key !== expected[index])) {
    throw capabilityError(
      "TARGET_CAPABILITY_INVALID",
      label + " contains missing or unsupported fields",
    );
  }
}

function allowedKeys(value, required, optional, label) {
  if (!isPlainObject(value)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + " must be an object");
  }
  const keys = Object.keys(value);
  if (keys.some(key => !required.includes(key) && !optional.includes(key))
    || required.some(key => !Object.hasOwn(value, key))) {
    throw capabilityError(
      "TARGET_CAPABILITY_INVALID",
      label + " contains missing or unsupported fields",
    );
  }
}

function boundedString(value, label, limit, { required = true } = {}) {
  if (typeof value !== "string"
    || (required && !value.trim())
    || value.length > limit) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + " is invalid");
  }
  return value.trim();
}

function identifier(value, label) {
  if (typeof value !== "string" || !IDENTIFIER.test(value)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + " is not a valid identifier");
  }
  return value;
}

function semver(value, label) {
  if (typeof value !== "string" || !SEMVER.test(value)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + " is not valid semver");
  }
  return value;
}

function stringArray(value, label, maxItems) {
  if (!Array.isArray(value) || value.length < 1 || value.length > maxItems) {
    throw capabilityError(
      "TARGET_CAPABILITY_INVALID",
      label + " must be an array with 1 to " + maxItems + " items",
    );
  }
  const result = value.map((item, index) =>
    boundedString(item, label + " item " + (index + 1), 512));
  if (new Set(result).size !== result.length) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + " contains duplicates");
  }
  return result;
}

function pathArray(value, label, maxItems) {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw capabilityError(
      "TARGET_CAPABILITY_INVALID",
      label + " must be an array with at most " + maxItems + " items",
    );
  }
  const result = value.map((item, index) => {
    if (typeof item !== "string" || !FIELD_PATH.test(item)) {
      throw capabilityError(
        "TARGET_CAPABILITY_INVALID",
        label + " item " + (index + 1) + " is not a valid field path",
      );
    }
    return item;
  });
  if (new Set(result).size !== result.length) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + " contains duplicates");
  }
  return result;
}

function assertJsonValue(value, path = "$", active = new WeakSet()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw capabilityError("TARGET_CAPABILITY_INVALID", "Non-finite number at " + path);
    }
    return;
  }
  if (typeof value !== "object") {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "Unsupported JSON value at " + path);
  }
  if (active.has(value)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "Circular value at " + path);
  }
  active.add(value);
  try {
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.hasOwn(value, index)) {
          throw capabilityError("TARGET_CAPABILITY_INVALID", "Sparse array at " + path);
        }
        assertJsonValue(value[index], path + "[" + index + "]", active);
      }
      return;
    }
    if (!isPlainObject(value)) {
      throw capabilityError("TARGET_CAPABILITY_INVALID", "Non-plain object at " + path);
    }
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== "string") {
        throw capabilityError("TARGET_CAPABILITY_INVALID", "Symbol object key at " + path);
      }
      assertJsonValue(value[key], path + "." + key, active);
    }
  } finally {
    active.delete(value);
  }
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

function normalizeField(field, label) {
  allowedKeys(
    field,
    ["path", "type", "required"],
    ["enum", "minLength", "maxLength", "minimum", "maximum", "maxItems"],
    label,
  );
  if (typeof field.path !== "string" || !FIELD_PATH.test(field.path)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".path is invalid");
  }
  if (!FIELD_TYPES.includes(field.type)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".type is invalid");
  }
  if (typeof field.required !== "boolean") {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".required must be boolean");
  }
  const result = {
    path: field.path,
    type: field.type,
    required: field.required,
  };
  if (Object.hasOwn(field, "enum")) {
    if (!Array.isArray(field.enum)
      || field.enum.length < 1
      || field.enum.length > 64) {
      throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".enum is invalid");
    }
    for (const item of field.enum) {
      if (item === null
        || !["string", "number", "boolean"].includes(typeof item)
        || (typeof item === "number" && !Number.isFinite(item))) {
        throw capabilityError(
          "TARGET_CAPABILITY_INVALID",
          label + ".enum must contain finite JSON primitives",
        );
      }
    }
    result.enum = clone(field.enum);
  }
  for (const key of ["minLength", "maxLength", "maxItems"]) {
    if (!Object.hasOwn(field, key)) continue;
    if (!Number.isSafeInteger(field[key]) || field[key] < 0) {
      throw capabilityError(
        "TARGET_CAPABILITY_INVALID",
        label + "." + key + " must be a non-negative integer",
      );
    }
    result[key] = field[key];
  }
  for (const key of ["minimum", "maximum"]) {
    if (!Object.hasOwn(field, key)) continue;
    if (typeof field[key] !== "number" || !Number.isFinite(field[key])) {
      throw capabilityError(
        "TARGET_CAPABILITY_INVALID",
        label + "." + key + " must be a finite number",
      );
    }
    result[key] = field[key];
  }
  if (result.minLength !== undefined && result.maxLength !== undefined
    && result.minLength > result.maxLength) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + " string bounds are reversed");
  }
  if (result.minimum !== undefined && result.maximum !== undefined
    && result.minimum > result.maximum) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + " numeric bounds are reversed");
  }
  if (result.minLength !== undefined || result.maxLength !== undefined) {
    if (result.type !== "string") {
      throw capabilityError("TARGET_CAPABILITY_INVALID", label + " string bounds require type string");
    }
  }
  if (result.maxItems !== undefined && result.type !== "array") {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + " maxItems requires type array");
  }
  if (result.minimum !== undefined || result.maximum !== undefined) {
    if (!["number", "integer"].includes(result.type)) {
      throw capabilityError(
        "TARGET_CAPABILITY_INVALID",
        label + " numeric bounds require a numeric type",
      );
    }
  }
  return result;
}

function normalizeModule(module, label) {
  exactKeys(
    module,
    ["moduleId", "moduleVersion", "required", "targetKind", "fields", "readbackFields"],
    label,
  );
  if (typeof module.moduleId !== "string" || !IDENTIFIER.test(module.moduleId)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".moduleId is invalid");
  }
  if (typeof module.moduleVersion !== "string" || !SEMVER.test(module.moduleVersion)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".moduleVersion is invalid");
  }
  if (typeof module.required !== "boolean") {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".required must be boolean");
  }
  if (!TARGET_KINDS.includes(module.targetKind)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".targetKind is invalid");
  }
  if (!Array.isArray(module.fields)
    || module.fields.length < 1
    || module.fields.length > 128) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".fields is invalid");
  }
  const fields = module.fields.map((field, index) =>
    normalizeField(field, label + ".fields[" + index + "]"));
  if (new Set(fields.map(field => field.path)).size !== fields.length) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".fields contains duplicates");
  }
  const readbackFields = pathArray(module.readbackFields, label + ".readbackFields", 128);
  const fieldPaths = new Set(fields.map(field => field.path));
  if (readbackFields.some(path => !fieldPaths.has(path))) {
    throw capabilityError(
      "TARGET_CAPABILITY_INVALID",
      label + ".readbackFields references an unknown field",
    );
  }
  return {
    moduleId: module.moduleId,
    moduleVersion: module.moduleVersion,
    required: module.required,
    targetKind: module.targetKind,
    fields,
    readbackFields,
  };
}

function normalizeVariableSchema(variableSchema, label) {
  exactKeys(
    variableSchema,
    ["variableSchemaId", "variableSchemaVersion", "cardIds", "modules"],
    label,
  );
  if (typeof variableSchema.variableSchemaId !== "string"
    || !IDENTIFIER.test(variableSchema.variableSchemaId)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".variableSchemaId is invalid");
  }
  if (typeof variableSchema.variableSchemaVersion !== "string"
    || !SEMVER.test(variableSchema.variableSchemaVersion)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".variableSchemaVersion is invalid");
  }
  const cardIds = stringArray(variableSchema.cardIds, label + ".cardIds", 64);
  if (!Array.isArray(variableSchema.modules)
    || variableSchema.modules.length < 1
    || variableSchema.modules.length > 32) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".modules is invalid");
  }
  const modules = variableSchema.modules.map((module, index) =>
    normalizeModule(module, label + ".modules[" + index + "]"));
  if (new Set(modules.map(module => module.moduleId)).size !== modules.length) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", label + ".modules contains duplicates");
  }
  return {
    variableSchemaId: variableSchema.variableSchemaId,
    variableSchemaVersion: variableSchema.variableSchemaVersion,
    cardIds,
    modules,
  };
}

export function normalizeTargetCapabilityDescriptor(descriptor) {
  exactKeys(descriptor, [
    "schemaVersion",
    "adapterId",
    "adapterVersion",
    "contractVersion",
    "engineFamily",
    "engineVersion",
    "gameMode",
    "variableSchemas",
  ], "target capability");
  if (descriptor.schemaVersion !== TARGET_CAPABILITY_SCHEMA_VERSION) {
    throw capabilityError(
      "UNSUPPORTED_TARGET_CAPABILITY_SCHEMA",
      "Unsupported target capability schema version",
    );
  }
  if (descriptor.contractVersion !== TARGET_CAPABILITY_CONTRACT_VERSION) {
    throw capabilityError(
      "UNSUPPORTED_TARGET_CAPABILITY_CONTRACT",
      "Unsupported target capability contract version",
    );
  }
  if (typeof descriptor.adapterId !== "string" || !IDENTIFIER.test(descriptor.adapterId)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "adapterId is invalid");
  }
  if (typeof descriptor.adapterVersion !== "string" || !SEMVER.test(descriptor.adapterVersion)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "adapterVersion is invalid");
  }
  if (typeof descriptor.engineFamily !== "string"
    || !ENGINE_FAMILY.test(descriptor.engineFamily)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "engineFamily is invalid");
  }
  if (typeof descriptor.engineVersion !== "string"
    || !SEMVER.test(descriptor.engineVersion)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "engineVersion is invalid");
  }
  if (typeof descriptor.gameMode !== "string"
    || !IDENTIFIER.test(descriptor.gameMode)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "gameMode is invalid");
  }
  if (!Array.isArray(descriptor.variableSchemas)
    || descriptor.variableSchemas.length < 1
    || descriptor.variableSchemas.length > 16) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "variableSchemas is invalid");
  }
  const variableSchemas = descriptor.variableSchemas.map((variableSchema, index) =>
    normalizeVariableSchema(
      variableSchema,
      "target capability.variableSchemas[" + index + "]",
    ));
  const schemaKeys = variableSchemas.map(variableSchema =>
    variableSchema.variableSchemaId + "@" + variableSchema.variableSchemaVersion);
  if (new Set(schemaKeys).size !== schemaKeys.length) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "variableSchemas contains duplicates");
  }
  const cardIds = variableSchemas.flatMap(variableSchema => variableSchema.cardIds);
  if (new Set(cardIds).size !== cardIds.length) {
    throw capabilityError(
      "TARGET_CAPABILITY_INVALID",
      "One adapter cannot bind the same card to multiple variable schemas",
    );
  }
  return {
    schemaVersion: TARGET_CAPABILITY_SCHEMA_VERSION,
    adapterId: descriptor.adapterId,
    adapterVersion: descriptor.adapterVersion,
    contractVersion: TARGET_CAPABILITY_CONTRACT_VERSION,
    engineFamily: descriptor.engineFamily,
    engineVersion: descriptor.engineVersion,
    gameMode: descriptor.gameMode,
    variableSchemas,
  };
}

export function normalizeTargetCapabilitySnapshot(value) {
  exactKeys(value, [
    "schemaVersion",
    "adapterId",
    "adapterVersion",
    "contractVersion",
    "engineFamily",
    "engineVersion",
    "gameMode",
    "variableSchemaId",
    "variableSchemaVersion",
    "capabilityDigest",
    "cardRef",
    "modules",
  ], "target capability snapshot");
  if (value.schemaVersion !== TARGET_CAPABILITY_SCHEMA_VERSION
    || value.contractVersion !== TARGET_CAPABILITY_CONTRACT_VERSION) {
    throw capabilityError(
      "UNSUPPORTED_TARGET_CAPABILITY_SCHEMA",
      "Target capability snapshot version is unsupported",
    );
  }
  if (typeof value.adapterId !== "string" || !IDENTIFIER.test(value.adapterId)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "adapterId is invalid");
  }
  if (typeof value.adapterVersion !== "string" || !SEMVER.test(value.adapterVersion)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "adapterVersion is invalid");
  }
  if (typeof value.engineFamily !== "string"
    || !ENGINE_FAMILY.test(value.engineFamily)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "engineFamily is invalid");
  }
  if (typeof value.engineVersion !== "string" || !SEMVER.test(value.engineVersion)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "engineVersion is invalid");
  }
  if (typeof value.gameMode !== "string" || !IDENTIFIER.test(value.gameMode)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "gameMode is invalid");
  }
  if (typeof value.variableSchemaId !== "string"
    || !IDENTIFIER.test(value.variableSchemaId)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "variableSchemaId is invalid");
  }
  if (typeof value.variableSchemaVersion !== "string"
    || !SEMVER.test(value.variableSchemaVersion)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "variableSchemaVersion is invalid");
  }
  if (typeof value.capabilityDigest !== "string"
    || !/^sha256:[a-f\d]{64}$/.test(value.capabilityDigest)) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "capabilityDigest is invalid");
  }
  exactKeys(value.cardRef, ["cardId", "cardRevision"], "target capability snapshot.cardRef");
  const cardId = boundedString(
    value.cardRef.cardId,
    "target capability snapshot.cardRef.cardId",
    512,
  );
  const cardRevision = value.cardRef.cardRevision;
  if (!(Number.isSafeInteger(cardRevision) && cardRevision >= 0)
    && !(typeof cardRevision === "string" && cardRevision.trim())) {
    throw capabilityError(
      "TARGET_CAPABILITY_INVALID",
      "target capability snapshot.cardRef.cardRevision is invalid",
    );
  }
  if (!Array.isArray(value.modules)
    || value.modules.length < 1
    || value.modules.length > 32) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "modules is invalid");
  }
  const modules = value.modules.map((module, index) =>
    normalizeModule(module, "target capability snapshot.modules[" + index + "]"));
  if (new Set(modules.map(module => module.moduleId)).size !== modules.length) {
    throw capabilityError("TARGET_CAPABILITY_INVALID", "modules contains duplicates");
  }
  return {
    schemaVersion: TARGET_CAPABILITY_SCHEMA_VERSION,
    adapterId: value.adapterId,
    adapterVersion: value.adapterVersion,
    contractVersion: TARGET_CAPABILITY_CONTRACT_VERSION,
    engineFamily: value.engineFamily,
    engineVersion: value.engineVersion,
    gameMode: value.gameMode,
    variableSchemaId: value.variableSchemaId,
    variableSchemaVersion: value.variableSchemaVersion,
    capabilityDigest: value.capabilityDigest,
    cardRef: {
      cardId,
      cardRevision: typeof cardRevision === "string"
        ? cardRevision.trim()
        : cardRevision,
    },
    modules,
  };
}

export function validateTargetCapabilityDescriptor(descriptor) {
  normalizeTargetCapabilityDescriptor(descriptor);
  return true;
}

function candidateFor({
  descriptor,
  variableSchema,
  analysis,
}) {
  const capabilityDigest = sha256(canonicalJson({
    schemaVersion: descriptor.schemaVersion,
    adapterId: descriptor.adapterId,
    adapterVersion: descriptor.adapterVersion,
    contractVersion: descriptor.contractVersion,
    engineFamily: descriptor.engineFamily,
    engineVersion: descriptor.engineVersion,
    gameMode: descriptor.gameMode,
    variableSchema,
  }));
  return {
    adapterId: descriptor.adapterId,
    adapterVersion: descriptor.adapterVersion,
    engineFamily: descriptor.engineFamily,
    engineVersion: descriptor.engineVersion,
    gameMode: descriptor.gameMode,
    variableSchemaId: variableSchema.variableSchemaId,
    variableSchemaVersion: variableSchema.variableSchemaVersion,
    capabilityDigest,
    modules: clone(variableSchema.modules),
    target: {
      cardId: analysis.card.cardId,
      cardRevision: analysis.card.revision,
      engineFamily: descriptor.engineFamily,
      engineVersion: descriptor.engineVersion,
      gameMode: descriptor.gameMode,
      variableSchemaId: variableSchema.variableSchemaId,
      variableSchemaVersion: variableSchema.variableSchemaVersion,
      adapterId: descriptor.adapterId,
      adapterVersion: descriptor.adapterVersion,
      capabilityDigest,
    },
  };
}

export function createTargetCapabilityRegistry({ descriptors = [] } = {}) {
  if (!Array.isArray(descriptors)) {
    throw new TypeError("Target capability descriptors must be an array");
  }
  const registered = new Map();

  function register(descriptor) {
    const normalized = normalizeTargetCapabilityDescriptor(descriptor);
    if (registered.has(normalized.adapterId)) {
      throw capabilityError(
        "TARGET_CAPABILITY_ADAPTER_DUPLICATE",
        "Target capability adapter is already registered: " + normalized.adapterId,
      );
    }
    registered.set(normalized.adapterId, normalized);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      if (registered.get(normalized.adapterId) === normalized) {
        registered.delete(normalized.adapterId);
      }
    };
  }

  for (const descriptor of descriptors) register(descriptor);

  function resolve({ analysis, selectedAdapterId = null } = {}) {
    if (!analysis
      || !analysis.card
      || typeof analysis.card.cardId !== "string"
      || !analysis.card.cardId.trim()
      || !(typeof analysis.card.revision === "string"
        || Number.isSafeInteger(analysis.card.revision))) {
      throw capabilityError(
        "TARGET_CAPABILITY_ANALYSIS_INVALID",
        "Target capability resolution requires the current card analysis",
      );
    }
    if (selectedAdapterId !== null
      && (typeof selectedAdapterId !== "string"
        || !IDENTIFIER.test(selectedAdapterId))) {
      throw capabilityError(
        "TARGET_CAPABILITY_SELECTION_INVALID",
        "selectedAdapterId is invalid",
      );
    }
    const candidates = [];
    for (const descriptor of registered.values()) {
      for (const variableSchema of descriptor.variableSchemas) {
        if (variableSchema.cardIds.includes(analysis.card.cardId)) {
          candidates.push(candidateFor({ descriptor, variableSchema, analysis }));
        }
      }
    }
    if (selectedAdapterId !== null) {
      const selected = candidates.find(candidate =>
        candidate.adapterId === selectedAdapterId);
      if (!selected) {
        throw capabilityError(
          "TARGET_CAPABILITY_SELECTION_INVALID",
          "The selected adapter does not support the current card",
        );
      }
      return {
        status: "available",
        selected: clone(selected),
        candidates: candidates.map(clone),
        reason: null,
      };
    }
    if (candidates.length === 0) {
      return {
        status: "core-only",
        selected: null,
        candidates: [],
        reason: "当前卡没有已注册的目标变量 Schema；只能使用共同核心。",
      };
    }
    if (candidates.length > 1) {
      return {
        status: "ambiguous",
        selected: null,
        candidates: candidates.map(clone),
        reason: "多个目标适配器支持当前卡；必须由玩家显式选择，不能按注册顺序自动绑定。",
      };
    }
    return {
      status: "available",
      selected: clone(candidates[0]),
      candidates: candidates.map(clone),
      reason: null,
    };
  }

  function list() {
    return [...registered.values()]
      .map(descriptor => ({
        adapterId: descriptor.adapterId,
        adapterVersion: descriptor.adapterVersion,
        engineFamily: descriptor.engineFamily,
        engineVersion: descriptor.engineVersion,
        gameMode: descriptor.gameMode,
        variableSchemaIds: descriptor.variableSchemas.map(variableSchema =>
          variableSchema.variableSchemaId + "@" + variableSchema.variableSchemaVersion),
        cardCount: descriptor.variableSchemas.reduce(
          (count, variableSchema) => count + variableSchema.cardIds.length,
          0,
        ),
      }))
      .sort((left, right) => left.adapterId.localeCompare(right.adapterId));
  }

  return Object.freeze({
    register,
    resolve,
    list,
  });
}

function valueMatchesType(value, type) {
  if (type === "string") return typeof value === "string";
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  if (type === "integer") return Number.isSafeInteger(value);
  if (type === "boolean") return typeof value === "boolean";
  if (type === "object") return isPlainObject(value);
  if (type === "array") return Array.isArray(value);
  return false;
}

function validateFieldValue(field, value, label) {
  if (!valueMatchesType(value, field.type)) {
    throw capabilityError(
      "TARGET_MODULE_FIELD_TYPE",
      label + " must be " + field.type,
    );
  }
  if (field.enum && !field.enum.some(item => isDeepStrictEqual(item, value))) {
    throw capabilityError(
      "TARGET_MODULE_FIELD_ENUM",
      label + " is not one of the declared values",
    );
  }
  if (field.type === "string") {
    if (field.minLength !== undefined && value.length < field.minLength) {
      throw capabilityError("TARGET_MODULE_FIELD_RANGE", label + " is too short");
    }
    if (field.maxLength !== undefined && value.length > field.maxLength) {
      throw capabilityError("TARGET_MODULE_FIELD_RANGE", label + " is too long");
    }
  }
  if (["number", "integer"].includes(field.type)) {
    if (field.minimum !== undefined && value < field.minimum) {
      throw capabilityError("TARGET_MODULE_FIELD_RANGE", label + " is below minimum");
    }
    if (field.maximum !== undefined && value > field.maximum) {
      throw capabilityError("TARGET_MODULE_FIELD_RANGE", label + " is above maximum");
    }
  }
  if (field.type === "array" && field.maxItems !== undefined
    && value.length > field.maxItems) {
    throw capabilityError("TARGET_MODULE_FIELD_RANGE", label + " has too many items");
  }
  assertJsonValue(value, label);
}

export function validateTargetModules({
  capability,
  modules,
  allowIncomplete = true,
} = {}) {
  if (!isPlainObject(capability) || !Array.isArray(capability.modules)) {
    throw capabilityError(
      "TARGET_CAPABILITY_REQUIRED",
      "A resolved target capability is required for modules",
    );
  }
  if (!Array.isArray(modules) || modules.length > 32) {
    throw capabilityError(
      "TARGET_MODULE_INVALID",
      "modules must be an array with at most 32 items",
    );
  }
  const schemas = new Map(
    capability.modules.map(module => [module.moduleId, module]),
  );
  const provided = new Map();
  const missing = [];
  for (const [index, module] of modules.entries()) {
    allowedKeys(
      module,
      ["moduleId", "enabled", "values"],
      ["moduleVersion"],
      "module " + (index + 1),
    );
    if (typeof module.moduleId !== "string"
      || !IDENTIFIER.test(module.moduleId)) {
      throw capabilityError("TARGET_MODULE_INVALID", "moduleId is invalid");
    }
    const schema = schemas.get(module.moduleId);
    if (!schema) {
      throw capabilityError(
        "TARGET_MODULE_UNSUPPORTED",
        "Target module is not declared by the current card schema: " + module.moduleId,
      );
    }
    if (provided.has(module.moduleId)) {
      throw capabilityError("TARGET_MODULE_INVALID", "Duplicate moduleId " + module.moduleId);
    }
    if (module.moduleVersion !== undefined
      && module.moduleVersion !== schema.moduleVersion) {
      throw capabilityError(
        "TARGET_MODULE_VERSION_MISMATCH",
        "Target module version does not match the current schema: " + module.moduleId,
      );
    }
    if (typeof module.enabled !== "boolean") {
      throw capabilityError("TARGET_MODULE_INVALID", "module.enabled must be boolean");
    }
    if (!isPlainObject(module.values)
      || Object.keys(module.values).length > 128) {
      throw capabilityError(
        "TARGET_MODULE_INVALID",
        "module.values must be an object with at most 128 properties",
      );
    }
    const fieldSchemas = new Map(schema.fields.map(field => [field.path, field]));
    for (const path of Object.keys(module.values)) {
      if (!fieldSchemas.has(path)) {
        throw capabilityError(
          "TARGET_MODULE_FIELD_UNKNOWN",
          "Unknown target module field: modules." + module.moduleId + "." + path,
        );
      }
    }
    for (const field of schema.fields) {
      const path = "modules." + module.moduleId + "." + field.path;
      if (!Object.hasOwn(module.values, field.path)) {
        if (field.required) missing.push(path);
        continue;
      }
      validateFieldValue(field, module.values[field.path], path);
    }
    provided.set(module.moduleId, {
      moduleId: schema.moduleId,
      moduleVersion: schema.moduleVersion,
      enabled: module.enabled,
      values: clone(module.values),
    });
  }
  for (const schema of capability.modules) {
    if (schema.required && !provided.has(schema.moduleId)) {
      missing.push("modules." + schema.moduleId);
    }
  }
  if (!allowIncomplete && missing.length) {
    throw capabilityError(
      "TARGET_MODULE_INCOMPLETE",
      "Required target modules are incomplete: " + missing.join(", "),
    );
  }
  return {
    modules: capability.modules
      .filter(module => provided.has(module.moduleId))
      .map(module => provided.get(module.moduleId)),
    missing,
  };
}

export function buildTargetBinding({ analysis, capability } = {}) {
  if (!analysis?.card
    || typeof analysis.card.cardId !== "string"
    || !isPlainObject(capability)
    || !isPlainObject(capability.target)) {
    throw capabilityError(
      "TARGET_CAPABILITY_BINDING_INVALID",
      "Target binding requires an analysis and resolved capability",
    );
  }
  if (capability.target.cardId !== analysis.card.cardId
    || capability.target.cardRevision !== analysis.card.revision) {
    throw capabilityError(
      "TARGET_CAPABILITY_BINDING_INVALID",
      "Target capability does not belong to the current card revision",
    );
  }
  return clone(capability.target);
}

export function targetCapabilityStaleReason(target, capability) {
  if (target === null) return null;
  if (!capability) {
    return "当前卡没有可用的目标能力描述，旧目标绑定不能继续使用。";
  }
  const fields = [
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
  ];
  if (fields.some(field => target[field] !== capability.target[field])) {
    return "目标卡变量 Schema、适配器或能力摘要已变化，旧目标绑定需要重新核对。";
  }
  return null;
}
