import { createHash } from "node:crypto";

export const PROGRAM_STUDIO_SCHEMA_VERSION = 1;
export const PROGRAM_MODEL_SCHEMA_VERSION = 2;
export const PROGRAM_MODEL_LEGACY_SCHEMA_VERSION = 1;
export const PROGRAM_BUILD_SCHEMA_VERSION = 1;
export const PROGRAM_RELEASE_SCHEMA_VERSION = 1;
export const PROGRAM_BINDING_SCHEMA_VERSION = 1;
export const PROGRAM_STUDIO_RULE_VERSION = "program-studio-rules-v1";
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
const MAX_RELEASES = 10;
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
  "stateVariables",
  "modules",
  "allowedActions",
  "minimumRules",
  "limitations",
  "requiredConfirmations",
];

const EDITABLE_MODEL_BODY_KEYS = [
  "defaultTemplate",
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
    if (key !== "defaultTemplate" && !Object.hasOwn(value, key)) {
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
  return {
    ...(defaultTemplate === undefined ? {} : { defaultTemplate }),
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

export function buildProgramModelFromAnalysis({
  analysis,
  existingModel = null,
  now = Date.now(),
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
  return {
    stateVariables: normalized.model.stateVariables,
    modules: normalized.model.modules.filter(module => module.enabled),
    allowedActions: normalized.model.allowedActions,
    minimumRules: normalized.model.minimumRules,
    limitations: normalized.model.limitations,
    requiredConfirmations: normalized.model.requiredConfirmations,
    ...(defaultTemplate === null ? {} : { defaultTemplate }),
  };
}

function runtimePlanFor(model) {
  const definition = programDefinitionForModel(model);
  const normalized = validateProgramModel(model);
  return {
    schemaVersion: 2,
    runtimeId: SCENE_RUNTIME_CONTRACT.runtimeId,
    contractVersion: SCENE_RUNTIME_CONTRACT.contractVersion,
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
      runtimeId: SCENE_RUNTIME_CONTRACT.runtimeId,
      contractVersion: SCENE_RUNTIME_CONTRACT.contractVersion,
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
    runtimeContractRef: {
      ...SCENE_RUNTIME_CONTRACT,
      capabilityDigest: digestOf({
        runtimeId: SCENE_RUNTIME_CONTRACT.runtimeId,
        contractId: SCENE_RUNTIME_CONTRACT.contractId,
        contractVersion: SCENE_RUNTIME_CONTRACT.contractVersion,
        modules: [SCENE_CORE_MODULE],
      }),
    },
    modules: [{
      moduleId: SCENE_CORE_MODULE.moduleId,
      moduleVersion: SCENE_CORE_MODULE.moduleVersion,
      required: true,
    }],
    compatibilityRequirements: {
      minRuntimeContractVersion: SCENE_RUNTIME_CONTRACT.contractVersion,
      requiredModuleIds: [SCENE_CORE_MODULE.moduleId],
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

function activeBindingFor(model, existingBinding, now) {
  return {
    schemaVersion: PROGRAM_BINDING_SCHEMA_VERSION,
    bindingId: existingBinding?.bindingId
      || "binding:" + digestOf({ cardId: model.cardRef.cardId }).slice(7, 31),
    cardId: model.cardRef.cardId,
    bindingRevision: existingBinding
      ? existingBinding.bindingRevision + 1
      : 1,
    status: "active",
    releaseRef: null,
    compatibility: {
      status: "ok",
      reasonCodes: [],
      checkedAt: timestamp(now, "now"),
      currentCardRevision: model.cardRef.cardRevision,
      currentSourceDigest: model.sourceSetRef.sourceDigest,
    },
    checkedSource: {
      cardRevision: model.cardRef.cardRevision,
      sourceDigest: model.sourceSetRef.sourceDigest,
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

function projectBinding(binding, currentCardRevision, now) {
  if (!binding) return null;
  if (binding.status !== "active") return binding;
  if (binding.checkedSource.cardRevision === currentCardRevision) return binding;
  return validateProgramBinding({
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

function pruneRecord(record) {
  const builds = [...record.builds].slice(-MAX_BUILDS);
  const releases = [...record.releases].slice(-MAX_RELEASES);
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
  return {
    schemaVersion: 1,
    revision: value.revision,
    cardId,
    cardName: typeof value.cardName === "string" ? value.cardName : "",
    model: value.model === null ? null : validateProgramModel(value.model),
    builds: Array.isArray(value.builds)
      ? value.builds.map(validateProgramBuild)
      : [],
    releases: Array.isArray(value.releases)
      ? value.releases.map(validateProgramRelease)
      : [],
    artifacts: isPlainObject(value.artifacts) ? structuredClone(value.artifacts) : {},
    binding: value.binding === null ? null : validateProgramBinding(value.binding),
    updatedAt: Number.isSafeInteger(value.updatedAt) ? value.updatedAt : 0,
  };
}

function studioProjection({ cardId, record, currentCardRevision, now }) {
  const model = record.model;
  const latestBuild = record.builds.at(-1) ?? null;
  const binding = projectBinding(record.binding, currentCardRevision, now);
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
  };
}

export function createProgramStudioService({
  tavern,
  analysisService,
  repository,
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

  async function readStudio({ cardId } = {}) {
    const id = boundedText(cardId, "cardId", 512, { required: true });
    const record = normalizeRecord(await repository.readCard(id), id);
    const revision = await currentCardRevision(id);
    return studioProjection({
      cardId: id,
      record,
      currentCardRevision: revision,
      now: now(),
    });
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
    });
    const model = buildProgramModelFromAnalysis({
      analysis,
      existingModel: existing.model,
      now: now(),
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
    const model = {
      ...existing.model,
      schemaVersion: PROGRAM_MODEL_SCHEMA_VERSION,
      modelRevision: existing.model.modelRevision + 1,
      model: {
        ...normalizedBody,
        modules: existing.model.model.modules,
      },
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
    const binding = activeBindingFor(
      existing.model,
      existing.binding,
      now(),
    );
    binding.releaseRef = {
      releaseId: published.release.releaseId,
      releaseDigest: published.release.releaseDigest,
      releaseVersion: published.release.releaseVersion,
    };
    const record = pruneRecord({
      ...existing,
      releases,
      artifacts: {
        ...existing.artifacts,
        ...published.artifacts,
      },
      binding: validateProgramBinding(binding),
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
    generateModel,
    saveModel,
    buildModel,
    publishRelease,
    readRelease,
  });
}
