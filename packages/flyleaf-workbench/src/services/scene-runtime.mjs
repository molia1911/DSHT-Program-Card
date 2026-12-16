import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import {
  resolveRuntimePresentation,
  validateRuntimePresentation,
} from "./runtime-presentation.mjs";
import {
  validateRuntimeTerminalProjection,
} from "./runtime-terminal-projection.mjs";

export const SCENE_RUNTIME_DATA_SCHEMA_VERSION = 1;
export const SCENE_RUNTIME_PROGRAM_SESSION_SCHEMA_VERSION = 1;
export const SCENE_RUNTIME_SESSION_SCHEMA_VERSION = 1;
export const SCENE_RUNTIME_CONTRACT_VERSION = 1;
export const SCENE_RUNTIME_ID = "flyleaf.scene-runtime";
export const SCENE_RUNTIME_GAME_MODE = "scene-runtime";
export const SCENE_RUNTIME_PROVIDER_KEY = "flyleaf-workbench:scene-runtime";
export const SCENE_RUNTIME_ENGINE_VERSION = "1.0.0";
export const SCENE_RUNTIME_ADAPTER_ID = "flyleaf.scene-runtime";
export const SCENE_RUNTIME_ADAPTER_CONTRACT_VERSION = 1;
export const SCENE_RUNTIME_ADAPTER_VERSION = "1.0.0";

const MAX_ACTION_CHARS = 2_000;
const MAX_NARRATIVE_CHARS = 6_000;
const MAX_OPENING_CHARS = 20_000;
const MAX_TURNS = 8;
const MAX_DATA_BYTES = 256 * 1024;
const MAX_PROMPT_CHARS = 40_000;
const MAX_PROMPT_TURNS = 4;
const MAX_PROMPT_TURN_ACTION_CHARS = 500;
const MAX_PROMPT_TURN_NARRATIVE_CHARS = 1_600;
const SHA256 = /^sha256:[a-f\d]{64}$/;
const OPAQUE_ID = /^.{1,160}$/u;

const SCENE_RUNTIME_SYSTEM_PROMPT = [
  "你是扉页（Flyleaf）单场景运行时的叙事引擎。",
  "冻结的起始包和开场白是这一局的事实来源；不得重新解释草稿，也不得改写玩家、地点、时间、在场人物或初始关系。",
  "只续写玩家行动之后的直接后果；不要替玩家说话，不要替玩家做决定，不要生成菜单式选项。",
  "输出自然叙事正文，不输出 JSON、代码块、系统说明或状态表。",
  "如果资料没有定义某个事实，可以作克制的场景补全，但不能引入与已冻结内容冲突的设定。",
].join("\n");

function runtimeError(code, message, cause) {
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

function clone(value) {
  return structuredClone(value);
}

function boundedString(value, label, maxLength, {
  required = true,
} = {}) {
  if (typeof value !== "string"
    || (required && !value.trim())
    || value.length > maxLength) {
    throw runtimeError(
      "SCENE_RUNTIME_VALUE_INVALID",
      label + " is invalid",
    );
  }
  return value.trim();
}

function opaqueId(value, label) {
  if (typeof value !== "string"
    || !OPAQUE_ID.test(value)
    || !value.trim()) {
    throw runtimeError(
      "SCENE_RUNTIME_VALUE_INVALID",
      label + " is invalid",
    );
  }
  return value.trim();
}

function digest(value, label) {
  if (typeof value !== "string" || !SHA256.test(value)) {
    throw runtimeError(
      "SCENE_RUNTIME_VALUE_INVALID",
      label + " must be a SHA-256 digest",
    );
  }
  return value;
}

function timestamp(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw runtimeError(
      "SCENE_RUNTIME_VALUE_INVALID",
      label + " must be a non-negative integer",
    );
  }
  return value;
}

function positiveRevision(value, label) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw runtimeError(
      "SCENE_RUNTIME_VALUE_INVALID",
      label + " must be a positive integer",
    );
  }
  return value;
}

function uniqueTextList(value, label, maxItems, maxLength) {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw runtimeError(
      "SCENE_RUNTIME_VALUE_INVALID",
      label + " must be a bounded array",
    );
  }
  return value.map((item, index) =>
    boundedString(item, label + "[" + index + "]", maxLength));
}

function frozenSceneValues(frozenOpening) {
  if (!isPlainObject(frozenOpening)
    || frozenOpening.schemaVersion !== 1
    || typeof frozenOpening.frozenOpeningId !== "string"
    || !Number.isSafeInteger(frozenOpening.frozenRevision)
    || frozenOpening.frozenRevision < 1
    || !SHA256.test(frozenOpening.snapshotDigest)
    || !isPlainObject(frozenOpening.card)
    || typeof frozenOpening.card.cardId !== "string"
    || !isPlainObject(frozenOpening.scene)
    || !isPlainObject(frozenOpening.scene.values)
    || !isPlainObject(frozenOpening.opening)
    || typeof frozenOpening.opening.content !== "string") {
    throw runtimeError(
      "SCENE_RUNTIME_OPENING_UNSUPPORTED",
      "This frozen opening is not a scene Runtime v1 snapshot",
    );
  }
  const values = frozenOpening.scene.values;
  if (!isPlainObject(values.protagonist)
    || !isPlainObject(values.scene)
    || !isPlainObject(values.cast)
    || !Array.isArray(values.cast.present)
    || !Array.isArray(values.relationships)) {
    throw runtimeError(
      "SCENE_RUNTIME_OPENING_INVALID",
      "Frozen scene values are incomplete",
    );
  }
  const displayName = boundedString(
    values.protagonist.displayName,
    "protagonist.displayName",
    240,
  );
  const identity = boundedString(
    values.protagonist.identity ?? "",
    "protagonist.identity",
    400,
    { required: false },
  );
  const location = boundedString(
    values.scene.location,
    "scene.location",
    240,
  );
  const time = boundedString(
    values.scene.time ?? "",
    "scene.time",
    240,
    { required: false },
  );
  const situation = boundedString(
    values.scene.situation,
    "scene.situation",
    2_000,
  );
  const cast = uniqueTextList(
    values.cast.present,
    "cast.present",
    32,
    240,
  );
  const relationships = values.relationships.map((item, index) => {
    if (!isPlainObject(item)) {
      throw runtimeError(
        "SCENE_RUNTIME_OPENING_INVALID",
        "relationships[" + index + "] must be an object",
      );
    }
    return {
      person: boundedString(
        item.person,
        "relationships[" + index + "].person",
        240,
      ),
      relation: boundedString(
        item.relation,
        "relationships[" + index + "].relation",
        400,
      ),
    };
  });
  if (relationships.length > 32) {
    throw runtimeError(
      "SCENE_RUNTIME_OPENING_INVALID",
      "Too many initial relationships",
    );
  }
  const openingText = boundedString(
    frozenOpening.opening.content,
    "opening.content",
    MAX_OPENING_CHARS,
  );
  return {
    protagonist: { displayName, identity },
    scene: { location, time, situation },
    cast,
    relationships,
    openingText,
  };
}

function frozenOpeningRef(frozenOpening) {
  return {
    frozenOpeningId: opaqueId(
      frozenOpening.frozenOpeningId,
      "frozenOpening.frozenOpeningId",
    ),
    frozenRevision: positiveRevision(
      frozenOpening.frozenRevision,
      "frozenOpening.frozenRevision",
    ),
    snapshotDigest: digest(
      frozenOpening.snapshotDigest,
      "frozenOpening.snapshotDigest",
    ),
  };
}

function releaseRef(release) {
  return {
    releaseId: opaqueId(release.releaseId, "release.releaseId"),
    releaseDigest: digest(release.releaseDigest, "release.releaseDigest"),
    releaseVersion: boundedString(
      release.releaseVersion,
      "release.releaseVersion",
      80,
    ),
  };
}

function validateReleaseForRuntime({
  release,
  artifacts,
  frozenOpening,
  mode = "new",
}) {
  if (!isPlainObject(release)
    || !isPlainObject(artifacts)
    || !isPlainObject(release.cardRef)
    || !isPlainObject(release.runtimeContractRef)
    || !isPlainObject(release.compatibilityRequirements)
    || !isPlainObject(release.payload)
    || !Array.isArray(release.payload.artifacts)
    || !Array.isArray(release.modules)) {
    throw runtimeError(
      "SCENE_RUNTIME_RELEASE_INVALID",
      "The locked Release is invalid",
    );
  }
  const allowedStatuses = mode === "locked"
    ? ["published", "archived"]
    : ["published"];
  if (!allowedStatuses.includes(release.lifecycleStatus)) {
    throw runtimeError(
      release.lifecycleStatus === "revoked"
        ? "SCENE_RUNTIME_RELEASE_REVOKED"
        : "SCENE_RUNTIME_RELEASE_UNAVAILABLE",
      release.lifecycleStatus === "revoked"
        ? "The locked Release has been revoked"
        : "A new Runtime Session requires a published Release",
    );
  }
  if (release.cardRef.cardId !== frozenOpening.card.cardId
    || release.cardRef.cardRevision !== frozenOpening.card.revision) {
    throw runtimeError(
      "SCENE_RUNTIME_RELEASE_CARD_MISMATCH",
      "The Release and frozen opening do not describe the same card revision",
    );
  }
  if (release.runtimeContractRef.runtimeId !== SCENE_RUNTIME_ID
    || release.runtimeContractRef.contractVersion
      < SCENE_RUNTIME_CONTRACT_VERSION) {
    throw runtimeError(
      "SCENE_RUNTIME_CONTRACT_UNAVAILABLE",
      "The Release does not target the scene Runtime contract",
    );
  }
  const requiredModules = release.compatibilityRequirements.requiredModuleIds;
  if (!Array.isArray(requiredModules)
    || requiredModules.some(moduleId => moduleId !== "scene-core")) {
    throw runtimeError(
      "SCENE_RUNTIME_MODULE_UNSUPPORTED",
      "The first scene Runtime only supports scene-core",
    );
  }
  const modelArtifact = release.payload.artifacts.find(item =>
    item?.kind === "model");
  if (!modelArtifact
    || typeof modelArtifact.storageKey !== "string"
    || !isPlainObject(artifacts[modelArtifact.storageKey])) {
    throw runtimeError(
      "SCENE_RUNTIME_MODEL_ARTIFACT_MISSING",
      "The Release model artifact is unavailable",
    );
  }
  const model = artifacts[modelArtifact.storageKey];
  if (!isPlainObject(model.model)
    || !Array.isArray(model.model.allowedActions)
    || !Array.isArray(model.model.minimumRules)
    || !Array.isArray(model.model.stateVariables)) {
    throw runtimeError(
      "SCENE_RUNTIME_MODEL_INVALID",
      "The Release model artifact is incomplete",
    );
  }
  return {
    release: clone(release),
    model: clone(model),
    presentation: validateReleasePresentation(model),
  };
}

function validateReleasePresentation(model) {
  try {
    return validateRuntimePresentation(model?.model?.presentation);
  } catch (error) {
    throw runtimeError(
      "SCENE_RUNTIME_PRESENTATION_INVALID",
      error?.message || "The Release contains an invalid presentation slot",
      error,
    );
  }
}

function defaultVariableValue(type) {
  if (type === "integer" || type === "number") return 0;
  if (type === "boolean") return false;
  if (type === "string") return "";
  if (type === "array") return [];
  if (type === "object") return {};
  throw runtimeError(
    "SCENE_RUNTIME_VARIABLE_TYPE_UNSUPPORTED",
    "Unsupported state variable type: " + type,
  );
}

function initialVariables(model) {
  const variables = {
    scene: {
      turn: 0,
      lastAction: "",
    },
  };
  for (const variable of model.model.stateVariables) {
    if (!isPlainObject(variable)
      || typeof variable.path !== "string"
      || !/^[A-Za-z_][A-Za-z\d_.-]{0,127}$/.test(variable.path)
      || !["integer", "number", "boolean", "string", "array", "object"]
        .includes(variable.type)) {
      throw runtimeError(
        "SCENE_RUNTIME_VARIABLE_INVALID",
        "The Release declares an invalid state variable",
      );
    }
    const segments = variable.path.split(".");
    let current = variables;
    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index];
      if (["__proto__", "prototype", "constructor"].includes(segment)) {
        throw runtimeError(
          "SCENE_RUNTIME_VARIABLE_INVALID",
          "The Release declares an unsafe state variable path",
        );
      }
      if (index === segments.length - 1) {
        current[segment] ??= defaultVariableValue(variable.type);
      } else {
        if (!isPlainObject(current[segment])) current[segment] = {};
        current = current[segment];
      }
    }
  }
  return variables;
}

function openingSelectionRef(frozenOpening) {
  const selectionId = "opening-selection:" + digestOf({
    frozenOpeningId: frozenOpening.frozenOpeningId,
    openingContentDigest: frozenOpening.opening.contentDigest,
  }).slice(7, 31);
  const payload = {
    schemaVersion: 1,
    selectionId,
    selectionRevision: frozenOpening.opening.revision,
    authorSource: frozenOpening.opening.sourceOpeningId
      ? {
          presetId: frozenOpening.opening.sourceOpeningId,
          contentDigest: frozenOpening.opening.contentDigest,
          presetDigest: frozenOpening.opening.contentDigest,
          cardRef: {
            cardId: frozenOpening.card.cardId,
            cardRevision: frozenOpening.card.revision,
          },
          selectedAt: frozenOpening.frozenAt,
        }
      : null,
    finalOpening: {
      mode: frozenOpening.opening.mode,
      draftId: frozenOpening.opening.draftId,
      draftRevision: frozenOpening.opening.revision,
      contentDigest: frozenOpening.opening.contentDigest,
      updatedAt: frozenOpening.frozenAt,
    },
    selectedAt: frozenOpening.frozenAt,
    updatedAt: frozenOpening.frozenAt,
  };
  return {
    selectionId,
    selectionRevision: positiveRevision(
      frozenOpening.opening.revision,
      "opening.revision",
    ),
    selectionDigest: digestOf(payload),
  };
}

function buildProgramSession({
  gameId,
  frozenOpening,
  release,
  binding,
  now,
}) {
  const identitySeed = {
    gameId,
    releaseId: release.releaseId,
    frozenOpeningId: frozenOpening.frozenOpeningId,
  };
  const usageRefId = "usage:" + digestOf(identitySeed).slice(7, 31);
  const sessionId = "scene-session:" + digestOf({
    ...identitySeed,
    releaseDigest: release.releaseDigest,
    cardId: frozenOpening.card.cardId,
  }).slice(7, 31);
  const handoffAttemptId = "handoff:" + digestOf({
    gameId,
    frozenOpeningId: frozenOpening.frozenOpeningId,
    releaseId: release.releaseId,
  }).slice(7, 31);
  return {
    schemaVersion: SCENE_RUNTIME_PROGRAM_SESSION_SCHEMA_VERSION,
    sessionId,
    sessionRevision: 1,
    gameId,
    lockedCardRef: {
      cardId: frozenOpening.card.cardId,
      cardRevision: frozenOpening.card.revision,
    },
    status: "runtime_linked",
    versioningMode: "release_locked",
    releaseRef: releaseRef(release),
    openingSelectionRef: openingSelectionRef(frozenOpening),
    createdFromBindingRevision: positiveRevision(
      binding.bindingRevision,
      "binding.bindingRevision",
    ),
    compatibility: {
      status: "ok",
      reasonCodes: [],
    },
    frozenOpeningRef: frozenOpeningRef(frozenOpening),
    handoffAttempt: {
      attemptId: handoffAttemptId,
      state: "succeeded",
      startedAt: now,
      completedAt: now,
    },
    runtimeLink: {
      runtimeId: SCENE_RUNTIME_ID,
      contractVersion: SCENE_RUNTIME_CONTRACT_VERSION,
      linkedAt: now,
      readbackDigest: digestOf({
        gameId,
        frozenOpeningId: frozenOpening.frozenOpeningId,
        releaseId: release.releaseId,
      }),
    },
    runtimeStateRef: null,
    usageRefId,
    createdAt: now,
    updatedAt: now,
  };
}

function buildFrozenProgramSession({
  gameId,
  frozenOpening,
  release,
  binding,
  now,
}) {
  const session = buildProgramSession({
    gameId,
    frozenOpening,
    release,
    binding,
    now,
  });
  return {
    ...session,
    status: "frozen",
    handoffAttempt: {
      attemptId: session.handoffAttempt.attemptId,
      state: "pending",
    },
    runtimeLink: null,
    runtimeStateRef: null,
    updatedAt: now,
  };
}

function emptyEnvelope() {
  return {
    schemaVersion: SCENE_RUNTIME_DATA_SCHEMA_VERSION,
    revision: 0,
    programSession: null,
    sceneRuntime: null,
  };
}

function normalizeEnvelope(value) {
  if (value === null || value === undefined) return emptyEnvelope();
  if (!isPlainObject(value)
    || value.schemaVersion !== SCENE_RUNTIME_DATA_SCHEMA_VERSION
    || !Number.isSafeInteger(value.revision)
    || value.revision < 0
    || !(value.programSession === null || isPlainObject(value.programSession))
    || !(value.sceneRuntime === null || isPlainObject(value.sceneRuntime))) {
    throw runtimeError(
      "SCENE_RUNTIME_DATA_INVALID",
      "Stored scene Runtime data is invalid",
    );
  }
  return {
    schemaVersion: SCENE_RUNTIME_DATA_SCHEMA_VERSION,
    revision: value.revision,
    programSession: value.programSession === null
      ? null
      : clone(value.programSession),
    sceneRuntime: value.sceneRuntime === null
      ? null
      : clone(value.sceneRuntime),
  };
}

function validateRuntime(value, gameId) {
  const expectedKeys = [
    "createdAt",
    "frozenOpeningRef",
    "gameId",
    "releaseRef",
    "revision",
    "schemaVersion",
    "status",
    "turns",
    "updatedAt",
    "variables",
  ];
  if (!isPlainObject(value)
    || !isDeepStrictEqual(Object.keys(value).sort(), expectedKeys)
    || value.schemaVersion !== SCENE_RUNTIME_SESSION_SCHEMA_VERSION
    || value.gameId !== gameId
    || !Number.isSafeInteger(value.revision)
    || value.revision < 1
    || value.status !== "active"
    || !isPlainObject(value.variables)
    || !isPlainObject(value.variables.scene)
    || !Number.isSafeInteger(value.variables.scene.turn)
    || value.variables.scene.turn < 0
    || typeof value.variables.scene.lastAction !== "string"
    || value.variables.scene.lastAction.length > MAX_ACTION_CHARS
    || !Array.isArray(value.turns)
    || value.turns.length > MAX_TURNS) {
    throw runtimeError(
      "SCENE_RUNTIME_SESSION_INVALID",
      "Stored scene Runtime Session is invalid",
    );
  }
  const release = releaseRef(value.releaseRef);
  const frozen = frozenOpeningRef(value.frozenOpeningRef);
  let previousTurn = 0;
  const turns = value.turns.map((turn, index) => {
    if (!isPlainObject(turn)
      || !isDeepStrictEqual(Object.keys(turn).sort(), [
        "action",
        "at",
        "narrative",
        "turnNumber",
      ])
      || !Number.isSafeInteger(turn.turnNumber)
      || turn.turnNumber <= previousTurn) {
      throw runtimeError(
        "SCENE_RUNTIME_SESSION_INVALID",
        "Stored scene Runtime turn is invalid",
      );
    }
    previousTurn = turn.turnNumber;
    return {
      turnNumber: turn.turnNumber,
      action: boundedString(
        turn.action,
        "turns[" + index + "].action",
        MAX_ACTION_CHARS,
      ),
      narrative: boundedString(
        turn.narrative,
        "turns[" + index + "].narrative",
        MAX_NARRATIVE_CHARS,
      ),
      at: timestamp(turn.at, "turns[" + index + "].at"),
    };
  });
  const createdAt = timestamp(value.createdAt, "createdAt");
  const updatedAt = timestamp(value.updatedAt, "updatedAt");
  if (updatedAt < createdAt
    || turns.some(turn => turn.at < createdAt || turn.at > updatedAt)) {
    throw runtimeError(
      "SCENE_RUNTIME_SESSION_INVALID",
      "Stored scene Runtime timestamps are inconsistent",
    );
  }
  return {
    schemaVersion: SCENE_RUNTIME_SESSION_SCHEMA_VERSION,
    gameId,
    revision: value.revision,
    status: "active",
    releaseRef: release,
    frozenOpeningRef: frozen,
    variables: clone(value.variables),
    turns,
    createdAt,
    updatedAt,
  };
}

function validateProgramSession(value, gameId, runtime = null) {
  if (!isPlainObject(value)
    || value.schemaVersion !== SCENE_RUNTIME_PROGRAM_SESSION_SCHEMA_VERSION
    || value.gameId !== gameId
    || !["frozen", "runtime_linked"].includes(value.status)
    || value.versioningMode !== "release_locked"
    || !Number.isSafeInteger(value.sessionRevision)
    || value.sessionRevision < 1
    || typeof value.sessionId !== "string"
    || !value.sessionId.trim()
    || typeof value.usageRefId !== "string"
    || !value.usageRefId.trim()
    || !isPlainObject(value.lockedCardRef)
    || !isPlainObject(value.openingSelectionRef)
    || !isPlainObject(value.compatibility)
    || !Number.isSafeInteger(value.createdFromBindingRevision)
    || value.createdFromBindingRevision < 1
    || !isPlainObject(value.handoffAttempt)
    || typeof value.handoffAttempt.attemptId !== "string"
    || !["pending", "succeeded"].includes(value.handoffAttempt.state)) {
    throw runtimeError(
      "SCENE_RUNTIME_SESSION_INVALID",
      "Stored Program Session is invalid",
    );
  }
  const release = releaseRef(value.releaseRef);
  const frozen = frozenOpeningRef(value.frozenOpeningRef);
  if (value.status === "frozen") {
    if (value.runtimeLink !== null
      || value.runtimeStateRef !== null
      || value.handoffAttempt.state !== "pending") {
      throw runtimeError(
        "SCENE_RUNTIME_SESSION_INVALID",
        "A frozen Program Session must not be runtime linked",
      );
    }
    return { ...value, releaseRef: release, frozenOpeningRef: frozen };
  }
  if (!isPlainObject(runtime)
    || !isPlainObject(value.runtimeLink)
    || value.runtimeLink.runtimeId !== SCENE_RUNTIME_ID
    || value.runtimeLink.contractVersion !== SCENE_RUNTIME_CONTRACT_VERSION
    || !isPlainObject(value.runtimeStateRef)
    || value.runtimeStateRef.revision !== runtime.revision
    || value.runtimeStateRef.digest !== runtimeDigest(runtime)
    || !isDeepStrictEqual(value.releaseRef, runtime.releaseRef)
    || !isDeepStrictEqual(value.frozenOpeningRef, runtime.frozenOpeningRef)) {
    throw runtimeError(
      "SCENE_RUNTIME_SESSION_INVALID",
      "Program Session is not linked to this scene Runtime",
    );
  }
  return { ...value, releaseRef: release, frozenOpeningRef: frozen };
}

function runtimeDigest(runtime) {
  return digestOf({
    schemaVersion: runtime.schemaVersion,
    gameId: runtime.gameId,
    releaseRef: runtime.releaseRef,
    frozenOpeningRef: runtime.frozenOpeningRef,
    variables: runtime.variables,
    turns: runtime.turns,
    revision: runtime.revision,
  });
}

function sceneProjection(frozenOpening) {
  const values = frozenSceneValues(frozenOpening);
  return {
    protagonist: values.protagonist,
    scene: values.scene,
    cast: values.cast,
    relationships: values.relationships,
    openingText: values.openingText,
  };
}

function projectRuntime({
  gameId,
  envelope,
  frozenOpening,
  release,
  model,
  presentation,
  terminalProjection,
  terminalProjectionStatus,
}) {
  const runtime = validateRuntime(envelope.sceneRuntime, gameId);
  const scene = sceneProjection(frozenOpening);
  return {
    schemaVersion: 1,
    gameId,
    available: true,
    runtimeId: SCENE_RUNTIME_ID,
    contractVersion: SCENE_RUNTIME_CONTRACT_VERSION,
    revision: runtime.revision,
    programSessionRevision: envelope.programSession.sessionRevision,
    release: {
      releaseId: release.releaseId,
      releaseVersion: release.releaseVersion,
      releaseDigest: release.releaseDigest,
    },
    frozenOpening: {
      frozenOpeningId: frozenOpening.frozenOpeningId,
      frozenRevision: frozenOpening.frozenRevision,
      snapshotDigest: frozenOpening.snapshotDigest,
    },
    scene: {
      protagonist: scene.protagonist,
      scene: scene.scene,
      cast: scene.cast,
      relationships: scene.relationships,
    },
    openingText: scene.openingText,
    variables: clone(runtime.variables),
    turns: clone(runtime.turns),
    allowedActions: uniqueTextList(
      model.model.allowedActions,
      "model.allowedActions",
      32,
      200,
    ),
    minimumRules: uniqueTextList(
      model.model.minimumRules,
      "model.minimumRules",
      32,
      400,
    ),
    presentation: presentation ? clone(presentation) : null,
    terminalProjection: terminalProjection ? clone(terminalProjection) : null,
    terminalProjectionStatus,
    stateDigest: runtimeDigest(runtime),
    updatedAt: runtime.updatedAt,
  };
}

function validateExpectedRevision(value) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw runtimeError(
      "SCENE_RUNTIME_REVISION_INVALID",
      "expectedRevision must be a positive integer",
    );
  }
}

function validateAction(value) {
  return boundedString(value, "action", MAX_ACTION_CHARS);
}

function narrativeText(value) {
  const text = typeof value === "string"
    ? value
    : typeof value?.text === "string"
      ? value.text
      : "";
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized) {
    throw runtimeError(
      "SCENE_RUNTIME_NARRATION_EMPTY",
      "The host model returned no narrative text",
    );
  }
  if (normalized.length > MAX_NARRATIVE_CHARS) {
    throw runtimeError(
      "SCENE_RUNTIME_NARRATION_TOO_LONG",
      "The host model response exceeds the scene Runtime limit",
    );
  }
  return normalized;
}

function promptExcerpt(value, maxLength) {
  if (value.length <= maxLength) return value;
  return value.slice(0, maxLength) + "…";
}

function turnHistory(turns, max = MAX_PROMPT_TURNS) {
  return turns.slice(-max).map(turn => ({
    turn: turn.turnNumber,
    action: promptExcerpt(turn.action, MAX_PROMPT_TURN_ACTION_CHARS),
    narrative: promptExcerpt(
      turn.narrative,
      MAX_PROMPT_TURN_NARRATIVE_CHARS,
    ),
  }));
}

function buildNarrationPrompt({
  scene,
  model,
  runtime,
  action,
}) {
  const prompt = [
    "【本局事实】",
    "玩家：" + scene.protagonist.displayName
      + (scene.protagonist.identity
        ? "（" + scene.protagonist.identity + "）"
        : ""),
    "地点：" + scene.scene.location,
    "时间：" + (scene.scene.time || "未指定"),
    "情境：" + scene.scene.situation,
    "在场：" + (scene.cast.length ? scene.cast.join("、") : "未指定"),
    "关系：" + (scene.relationships.length
      ? scene.relationships
          .map(item => item.person + "=" + item.relation)
          .join("；")
      : "未指定"),
    "【开场白】",
    scene.openingText,
    "【最近回合】",
    ...(runtime.turns.length
      ? turnHistory(runtime.turns).flatMap(turn => [
          "玩家行动：" + turn.action,
          "叙事：" + turn.narrative,
        ])
      : ["暂无后续回合。"]),
    "【规则】",
    ...model.model.minimumRules.map(rule => "- " + rule),
    "【允许的行动方向】",
    ...model.model.allowedActions.map(item => "- " + item),
    "【玩家本次行动】",
    action,
    "请只输出这次行动之后的叙事正文。",
  ].join("\n");
  if (prompt.length > MAX_PROMPT_CHARS) {
    throw runtimeError(
      "SCENE_RUNTIME_PROMPT_TOO_LONG",
      "The scene Runtime prompt exceeds its hard limit",
    );
  }
  return prompt;
}

function resolveNarrator(value) {
  if (typeof value !== "function") {
    throw runtimeError(
      "SCENE_RUNTIME_MODEL_UNAVAILABLE",
      "The host does not expose a trusted model callback",
    );
  }
  return value;
}

export function createSceneRuntimeService({
  studioService,
  openingRepository,
  narrate,
  assetResolver = null,
  terminalProjector = null,
  now = Date.now,
} = {}) {
  if (!studioService
    || typeof studioService.readStudio !== "function"
    || typeof studioService.readRelease !== "function") {
    throw new TypeError("Scene Runtime requires the Program Studio service");
  }
  if (!openingRepository
    || typeof openingRepository.readFrozenOpening !== "function"
    || typeof openingRepository.readProgramRuntime !== "function"
    || typeof openingRepository.saveProgramRuntime !== "function") {
    throw new TypeError(
      "Scene Runtime requires the Opening repository with Program Runtime sidecar storage",
    );
  }
  if (typeof now !== "function") {
    throw new TypeError("Scene Runtime now must be a function");
  }
  if (terminalProjector !== null && typeof terminalProjector !== "function") {
    throw new TypeError("Scene Runtime terminalProjector must be a function");
  }
  const narrateFn = typeof narrate === "function" ? narrate : null;
  const active = new Map();
  const knownUsages = new Map();
  let disposed = false;
  const serial = new Map();

  async function gameIdValue(value) {
    return boundedString(value, "gameId", 160);
  }

  async function readEnvelope(gameId) {
    const stored = await openingRepository.readProgramRuntime({ gameId });
    if (isPlainObject(stored)
      && isPlainObject(stored.programSession)
      && typeof stored.programSession.gameId === "string"
      && stored.programSession.gameId.trim()
      && stored.programSession.gameId !== gameId) {
      return {
        ...emptyEnvelope(),
        foreignRevision: Number.isSafeInteger(stored.revision)
          ? stored.revision
          : 0,
      };
    }
    const envelope = normalizeEnvelope(stored);
    if (envelope.sceneRuntime !== null && envelope.programSession === null) {
      throw runtimeError(
        "SCENE_RUNTIME_DATA_INVALID",
        "A scene Runtime must be stored with its Program Session",
      );
    }
    if (envelope.sceneRuntime) {
      const runtime = validateRuntime(envelope.sceneRuntime, gameId);
      validateProgramSession(envelope.programSession, gameId, runtime);
      envelope.sceneRuntime = runtime;
      envelope.programSession = clone(envelope.programSession);
    } else if (envelope.programSession) {
      envelope.programSession = validateProgramSession(
        envelope.programSession,
        gameId,
        null,
      );
    }
    return envelope;
  }

  async function saveEnvelope(gameId, expectedRevision, envelope) {
    const bytes = Buffer.byteLength(JSON.stringify(envelope), "utf8");
    if (bytes > MAX_DATA_BYTES) {
      throw runtimeError(
        "SCENE_RUNTIME_STORAGE_LIMIT",
        "Scene Runtime game data exceeds " + MAX_DATA_BYTES + " bytes",
      );
    }
    await openingRepository.saveProgramRuntime({
      gameId,
      expectedRevision,
      envelope: clone(envelope),
    });
  }

  async function serialized(gameId, work) {
    if (serial.has(gameId)) {
      throw runtimeError(
        "SCENE_RUNTIME_BUSY",
        "Another scene Runtime operation is already running for this game",
      );
    }
    const run = Promise.resolve().then(work);
    serial.set(gameId, run);
    try {
      return await run;
    } finally {
      if (serial.get(gameId) === run) serial.delete(gameId);
    }
  }

  async function readFrozen(gameId) {
    const frozen = await openingRepository.readFrozenOpening({ gameId });
    if (!frozen) {
      throw runtimeError(
        "SCENE_RUNTIME_FROZEN_OPENING_REQUIRED",
        "A frozen opening is required before starting the scene Runtime",
      );
    }
    return frozen;
  }

  async function projectPresentation({
    gameId,
    frozenOpening,
    presentation,
  }) {
    if (!presentation) return null;
    try {
      return await resolveRuntimePresentation({
        presentation,
        gameId,
        getCardImage: assetResolver?.getCardImage,
        getCastAssets: assetResolver?.getCastAssets,
      });
    } catch {
      return {
        schemaVersion: 1,
        themeId: presentation.themeId,
        background: {
          kind: presentation.background.kind,
          status: "unavailable",
          url: null,
          mediaType: null,
        },
        portraits: presentation.portraits.map(slot => ({
          ...slot,
          status: "unavailable",
          url: null,
        })),
      };
    }
  }

  async function projectTerminal({
    gameId,
    frozenOpening,
    release,
    runtime,
  }) {
    if (typeof terminalProjector !== "function") {
      return {
        terminalProjection: null,
        terminalProjectionStatus: "undeclared",
      };
    }
    try {
      const projected = await terminalProjector({
        gameId,
        frozenOpening: clone(frozenOpening),
        release: clone(release),
        runtime: clone(runtime),
        now: timestamp(now(), "now"),
      });
      if (projected === null || projected === undefined) {
        return {
          terminalProjection: null,
          terminalProjectionStatus: "unavailable",
        };
      }
      return {
        terminalProjection: validateRuntimeTerminalProjection(projected),
        terminalProjectionStatus: "available",
      };
    } catch {
      return {
        terminalProjection: null,
        terminalProjectionStatus: "unavailable",
      };
    }
  }

  async function exactFrozenForRuntime(gameId, runtime) {
    const frozen = await readFrozen(gameId);
    if (frozen.frozenOpeningId !== runtime.frozenOpeningRef.frozenOpeningId
      || frozen.frozenRevision !== runtime.frozenOpeningRef.frozenRevision
      || frozen.snapshotDigest !== runtime.frozenOpeningRef.snapshotDigest) {
      throw runtimeError(
        "SCENE_RUNTIME_FROZEN_OPENING_MISMATCH",
        "The frozen opening changed after this Runtime Session was linked",
      );
    }
    return frozen;
  }

  async function loadLockedRelease(runtime, cardId) {
    if (typeof cardId !== "string" || !cardId.trim()) {
      throw runtimeError(
        "SCENE_RUNTIME_SESSION_INVALID",
        "The Runtime Session is missing its locked card id",
      );
    }
    const readback = await studioService.readRelease({
      cardId,
      releaseId: runtime.releaseRef.releaseId,
    });
    if (readback.release.releaseDigest !== runtime.releaseRef.releaseDigest) {
      throw runtimeError(
        "SCENE_RUNTIME_RELEASE_DIGEST_MISMATCH",
        "The locked Release digest changed",
      );
    }
    return readback;
  }

  function rememberUsage({ gameId, cardId, session }) {
    knownUsages.set(gameId, {
      cardId,
      releaseId: session.releaseRef.releaseId,
      releaseDigest: session.releaseRef.releaseDigest,
      sessionId: session.sessionId,
      usageRefId: session.usageRefId,
      gameId,
    });
  }

  async function reserveUsage({ gameId, cardId, session }) {
    if (typeof studioService.reserveReleaseUsage !== "function") return;
    await studioService.reserveReleaseUsage({
      cardId,
      releaseId: session.releaseRef.releaseId,
      releaseDigest: session.releaseRef.releaseDigest,
      sessionId: session.sessionId,
      gameId,
      usageRefId: session.usageRefId,
    });
    rememberUsage({ gameId, cardId, session });
  }

  async function confirmUsage({ gameId, cardId, session }) {
    if (typeof studioService.confirmReleaseUsage !== "function") return;
    await studioService.confirmReleaseUsage({
      cardId,
      releaseId: session.releaseRef.releaseId,
      sessionId: session.sessionId,
      gameId,
      usageRefId: session.usageRefId,
    });
    rememberUsage({ gameId, cardId, session });
  }

  async function forgetUsage({ gameId, cardId, session }) {
    if (typeof studioService.removeReleaseUsage !== "function") return;
    await studioService.removeReleaseUsage({
      cardId,
      releaseId: session.releaseRef.releaseId,
      sessionId: session.sessionId,
      gameId,
      usageRefId: session.usageRefId,
    });
  }

  async function loadSessionRelease(session, cardId) {
    if (typeof cardId !== "string" || !cardId.trim()) {
      throw runtimeError(
        "SCENE_RUNTIME_SESSION_INVALID",
        "The Program Session is missing its locked card id",
      );
    }
    const readback = await studioService.readRelease({
      cardId,
      releaseId: session.releaseRef.releaseId,
    });
    if (readback.release.releaseDigest !== session.releaseRef.releaseDigest) {
      throw runtimeError(
        "SCENE_RUNTIME_RELEASE_DIGEST_MISMATCH",
        "The locked Release digest changed",
      );
    }
    return readback;
  }

  async function inspect({ gameId, frozenOpening } = {}) {
    const id = await gameIdValue(gameId ?? frozenOpening?.gameId);
    let scene;
    try {
      scene = frozenSceneValues(frozenOpening);
    } catch (error) {
      return {
        supported: false,
        reason: error.message,
        releaseRef: null,
      };
    }
    void scene;
    const current = await readEnvelope(id);
    if (current.programSession) {
      const ref = frozenOpeningRef(frozenOpening);
      const session = current.programSession;
      const same = session.frozenOpeningRef.frozenOpeningId === ref.frozenOpeningId
        && session.frozenOpeningRef.frozenRevision === ref.frozenRevision
        && session.frozenOpeningRef.snapshotDigest === ref.snapshotDigest;
      if (!same) {
        return {
          supported: false,
          reason: "This game already has a different Program Session",
          releaseRef: null,
        };
      }
      try {
        const readback = await loadSessionRelease(
          session,
          frozenOpening.card.cardId,
        );
        const validated = validateReleaseForRuntime({
          release: readback.release,
          artifacts: readback.artifacts,
          frozenOpening,
          mode: "locked",
        });
        return {
          supported: true,
          reason: null,
          releaseRef: releaseRef(validated.release),
        };
      } catch (error) {
        return {
          supported: false,
          reason: error.message,
          releaseRef: null,
        };
      }
    }
    try {
      const studio = await studioService.readStudio({
        cardId: frozenOpening.card.cardId,
      });
      const binding = studio.record?.binding;
      if (!binding
        || binding.status !== "active"
        || !binding.releaseRef) {
        throw runtimeError(
          "SCENE_RUNTIME_RELEASE_NOT_READY",
          "The card has no active Program Release",
        );
      }
      const readback = await studioService.readRelease({
        cardId: frozenOpening.card.cardId,
        releaseId: binding.releaseRef.releaseId,
      });
      const validated = validateReleaseForRuntime({
        release: readback.release,
        artifacts: readback.artifacts,
        frozenOpening,
        mode: "new",
      });
      return {
        supported: true,
        reason: null,
        releaseRef: releaseRef(validated.release),
      };
    } catch (error) {
      return {
        supported: false,
        reason: error.message,
        releaseRef: null,
      };
    }
  }

  async function normalizeForkedEnvelope(gameId, envelope) {
    if (envelope.foreignRevision === undefined) return envelope;
    if (typeof openingRepository.clearProgramRuntime !== "function") {
      return emptyEnvelope();
    }
    await openingRepository.clearProgramRuntime({
      gameId,
      expectedRevision: envelope.foreignRevision,
    });
    return emptyEnvelope();
  }

  async function lockFrozenSession({ gameId, frozenOpening } = {}) {
    if (disposed) {
      throw runtimeError("SCENE_RUNTIME_DISPOSED", "Scene Runtime is disposed");
    }
    const id = await gameIdValue(gameId ?? frozenOpening?.gameId);
    return serialized(id, async () => {
      const frozen = frozenOpening;
      const ref = frozenOpeningRef(frozen);
      if (frozen.gameId !== id) {
        throw runtimeError(
          "SCENE_RUNTIME_FROZEN_OPENING_MISMATCH",
          "Frozen opening belongs to another game",
        );
      }
      let current = await readEnvelope(id);
      current = await normalizeForkedEnvelope(id, current);
      if (current.sceneRuntime) {
        if (current.programSession.frozenOpeningRef.frozenOpeningId
            === ref.frozenOpeningId
          && current.programSession.frozenOpeningRef.frozenRevision
            === ref.frozenRevision
          && current.programSession.frozenOpeningRef.snapshotDigest
            === ref.snapshotDigest) {
          return {
            locked: true,
            reused: true,
            programSession: clone(current.programSession),
          };
        }
        throw runtimeError(
          "SCENE_RUNTIME_FROZEN_LOCKED",
          "This game already has a Runtime Session locked to another snapshot",
        );
      }
      if (current.programSession) {
        const existingRef = current.programSession.frozenOpeningRef;
        if (existingRef.frozenOpeningId === ref.frozenOpeningId
          && existingRef.frozenRevision === ref.frozenRevision
          && existingRef.snapshotDigest === ref.snapshotDigest) {
          return {
            locked: true,
            reused: true,
            programSession: clone(current.programSession),
          };
        }
      }
      const studio = await studioService.readStudio({
        cardId: frozen.card.cardId,
      });
      const binding = studio.record?.binding;
      if (!binding
        || binding.status !== "active"
        || !binding.releaseRef) {
        return {
          locked: false,
          reused: false,
          reason: "SCENE_RUNTIME_RELEASE_NOT_READY",
        };
      }
      let readback;
      let validated;
      try {
        readback = await studioService.readRelease({
          cardId: frozen.card.cardId,
          releaseId: binding.releaseRef.releaseId,
        });
        validated = validateReleaseForRuntime({
          release: readback.release,
          artifacts: readback.artifacts,
          frozenOpening: frozen,
          mode: "new",
        });
      } catch (error) {
        return {
          locked: false,
          reused: false,
          reason: error.code || "SCENE_RUNTIME_RELEASE_NOT_READY",
        };
      }
      if (current.programSession
        && typeof studioService.removeReleaseUsage === "function") {
        await forgetUsage({
          gameId: id,
          cardId: current.programSession.lockedCardRef.cardId,
          session: current.programSession,
        });
        knownUsages.delete(id);
      }
      const at = timestamp(now(), "now");
      const programSession = buildFrozenProgramSession({
        gameId: id,
        frozenOpening: frozen,
        release: validated.release,
        binding,
        now: at,
      });
      await reserveUsage({
        gameId: id,
        cardId: frozen.card.cardId,
        session: programSession,
      });
      const envelope = {
        schemaVersion: SCENE_RUNTIME_DATA_SCHEMA_VERSION,
        revision: current.revision + 1,
        programSession,
        sceneRuntime: null,
      };
      await saveEnvelope(id, current.revision, envelope);
      return {
        locked: true,
        reused: false,
        programSession: clone(programSession),
      };
    });
  }

  async function initialize({ gameId, frozenOpening, signal } = {}) {
    if (disposed) {
      throw runtimeError("SCENE_RUNTIME_DISPOSED", "Scene Runtime is disposed");
    }
    const id = await gameIdValue(gameId);
    return serialized(id, async () => {
      signal?.throwIfAborted?.();
      const scene = frozenSceneValues(frozenOpening);
      void scene;
      let existing = await readEnvelope(id);
      existing = await normalizeForkedEnvelope(id, existing);
      if (existing.sceneRuntime) {
        const frozen = await exactFrozenForRuntime(id, existing.sceneRuntime);
        const readback = await loadLockedRelease(
          existing.sceneRuntime,
          frozen.card.cardId,
        );
        const validated = validateReleaseForRuntime({
          release: readback.release,
          artifacts: readback.artifacts,
          frozenOpening: frozen,
          mode: "locked",
        });
        await confirmUsage({
          gameId: id,
          cardId: frozen.card.cardId,
          session: existing.programSession,
        });
        const presentation = await projectPresentation({
          gameId: id,
          frozenOpening: frozen,
          presentation: validated.presentation,
        });
        const terminal = await projectTerminal({
          gameId: id,
          frozenOpening: frozen,
          release: validated.release,
          runtime: existing.sceneRuntime,
        });
        return {
          reused: true,
          programSession: clone(existing.programSession),
          runtime: clone(existing.sceneRuntime),
          projection: projectRuntime({
            gameId: id,
            envelope: existing,
            frozenOpening: frozen,
            release: validated.release,
            model: validated.model,
            presentation,
            ...terminal,
          }),
        };
      }
      if (existing.programSession) {
        const frozen = await exactFrozenForRuntime(
          id,
          existing.programSession,
        );
        const readback = await loadSessionRelease(
          existing.programSession,
          frozen.card.cardId,
        );
        const validated = validateReleaseForRuntime({
          release: readback.release,
          artifacts: readback.artifacts,
          frozenOpening: frozen,
          mode: "locked",
        });
        signal?.throwIfAborted?.();
        const at = timestamp(now(), "now");
        const runtime = validateRuntime({
          schemaVersion: SCENE_RUNTIME_SESSION_SCHEMA_VERSION,
          gameId: id,
          revision: 1,
          status: "active",
          releaseRef: releaseRef(validated.release),
          frozenOpeningRef: frozenOpeningRef(frozen),
          variables: initialVariables(validated.model),
          turns: [],
          createdAt: at,
          updatedAt: at,
        }, id);
        const stateDigest = runtimeDigest(runtime);
        const programSession = clone(existing.programSession);
        programSession.status = "runtime_linked";
        programSession.sessionRevision += 1;
        programSession.updatedAt = at;
        programSession.handoffAttempt = {
          ...programSession.handoffAttempt,
          state: "succeeded",
          startedAt: at,
          completedAt: at,
        };
        programSession.runtimeLink = {
          runtimeId: SCENE_RUNTIME_ID,
          contractVersion: SCENE_RUNTIME_CONTRACT_VERSION,
          linkedAt: at,
          readbackDigest: stateDigest,
        };
        programSession.runtimeStateRef = {
          refId: "scene-runtime-state:" + digestOf({
            gameId: id,
            frozenOpeningId: frozen.frozenOpeningId,
            releaseId: validated.release.releaseId,
          }).slice(7, 31),
          revision: 1,
          digest: stateDigest,
        };
        const envelope = {
          schemaVersion: SCENE_RUNTIME_DATA_SCHEMA_VERSION,
          revision: existing.revision + 1,
          programSession,
          sceneRuntime: runtime,
        };
        await saveEnvelope(id, existing.revision, envelope);
        await confirmUsage({
          gameId: id,
          cardId: frozen.card.cardId,
          session: programSession,
        });
        const presentation = await projectPresentation({
          gameId: id,
          frozenOpening: frozen,
          presentation: validated.presentation,
        });
        const terminal = await projectTerminal({
          gameId: id,
          frozenOpening: frozen,
          release: validated.release,
          runtime,
        });
        return {
          reused: false,
          programSession: clone(programSession),
          runtime: clone(runtime),
          projection: projectRuntime({
            gameId: id,
            envelope,
            frozenOpening: frozen,
            release: validated.release,
            model: validated.model,
            presentation,
            ...terminal,
          }),
        };
      }
      const studio = await studioService.readStudio({
        cardId: frozenOpening.card.cardId,
      });
      const binding = studio.record?.binding;
      if (!binding
        || binding.status !== "active"
        || !binding.releaseRef) {
        throw runtimeError(
          "SCENE_RUNTIME_RELEASE_NOT_READY",
          "The card has no active Program Release",
        );
      }
      const readback = await studioService.readRelease({
        cardId: frozenOpening.card.cardId,
        releaseId: binding.releaseRef.releaseId,
      });
      const validated = validateReleaseForRuntime({
        release: readback.release,
        artifacts: readback.artifacts,
        frozenOpening,
        mode: "new",
      });
      signal?.throwIfAborted?.();
      const at = timestamp(now(), "now");
      const programSession = buildProgramSession({
        gameId: id,
        frozenOpening,
        release: validated.release,
        binding,
        now: at,
      });
      const runtime = validateRuntime({
        schemaVersion: SCENE_RUNTIME_SESSION_SCHEMA_VERSION,
        gameId: id,
        revision: 1,
        status: "active",
        releaseRef: releaseRef(validated.release),
        frozenOpeningRef: frozenOpeningRef(frozenOpening),
        variables: initialVariables(validated.model),
        turns: [],
        createdAt: at,
        updatedAt: at,
      }, id);
      const stateDigest = runtimeDigest(runtime);
      programSession.runtimeStateRef = {
        refId: "scene-runtime-state:" + digestOf({
          gameId: id,
          frozenOpeningId: frozenOpening.frozenOpeningId,
          releaseId: validated.release.releaseId,
        }).slice(7, 31),
        revision: 1,
        digest: stateDigest,
      };
      programSession.runtimeLink.readbackDigest = stateDigest;
      await reserveUsage({
        gameId: id,
        cardId: frozenOpening.card.cardId,
        session: programSession,
      });
      const envelope = {
        schemaVersion: SCENE_RUNTIME_DATA_SCHEMA_VERSION,
        revision: existing.revision + 1,
        programSession,
        sceneRuntime: runtime,
      };
      await saveEnvelope(id, existing.revision, envelope);
      await confirmUsage({
        gameId: id,
        cardId: frozenOpening.card.cardId,
        session: programSession,
      });
      const presentation = await projectPresentation({
        gameId: id,
        frozenOpening,
        presentation: validated.presentation,
      });
      const terminal = await projectTerminal({
        gameId: id,
        frozenOpening,
        release: validated.release,
        runtime,
      });
      return {
        reused: false,
        programSession: clone(programSession),
        runtime: clone(runtime),
        projection: projectRuntime({
          gameId: id,
          envelope,
          frozenOpening,
          release: validated.release,
          model: validated.model,
          presentation,
          ...terminal,
        }),
      };
    });
  }

  async function read({ gameId } = {}) {
    const id = await gameIdValue(gameId);
    const envelope = await readEnvelope(id);
    if (!envelope.sceneRuntime) {
      return {
        schemaVersion: 1,
        gameId: id,
        available: false,
        session: null,
      };
    }
    const frozen = await exactFrozenForRuntime(id, envelope.sceneRuntime);
    const readback = await loadLockedRelease(
      envelope.sceneRuntime,
      frozen.card.cardId,
    );
    const validated = validateReleaseForRuntime({
      release: readback.release,
      artifacts: readback.artifacts,
      frozenOpening: frozen,
      mode: "locked",
    });
    const presentation = await projectPresentation({
      gameId: id,
      frozenOpening: frozen,
      presentation: validated.presentation,
    });
    const terminal = await projectTerminal({
      gameId: id,
      frozenOpening: frozen,
      release: validated.release,
      runtime: envelope.sceneRuntime,
    });
    return {
      schemaVersion: 1,
      gameId: id,
      available: true,
      session: projectRuntime({
        gameId: id,
        envelope,
        frozenOpening: frozen,
        release: validated.release,
        model: validated.model,
        presentation,
        ...terminal,
      }),
    };
  }

  async function advance({
    gameId,
    expectedRevision,
    action,
    signal,
  } = {}) {
    if (disposed) {
      throw runtimeError("SCENE_RUNTIME_DISPOSED", "Scene Runtime is disposed");
    }
    const id = await gameIdValue(gameId);
    validateExpectedRevision(expectedRevision);
    const normalizedAction = validateAction(action);
    const narrator = resolveNarrator(narrateFn);
    return serialized(id, async () => {
      signal?.throwIfAborted?.();
      const envelope = await readEnvelope(id);
      if (!envelope.sceneRuntime) {
        throw runtimeError(
          "SCENE_RUNTIME_NOT_STARTED",
          "This game has no scene Runtime Session",
        );
      }
      if (envelope.sceneRuntime.revision !== expectedRevision) {
        throw runtimeError(
          "SCENE_RUNTIME_REVISION_CONFLICT",
          "The scene Runtime changed before this action could be submitted",
        );
      }
      const frozen = await exactFrozenForRuntime(id, envelope.sceneRuntime);
      const scene = frozenSceneValues(frozen);
      const readback = await loadLockedRelease(
        envelope.sceneRuntime,
        frozen.card.cardId,
      );
      const validated = validateReleaseForRuntime({
        release: readback.release,
        artifacts: readback.artifacts,
        frozenOpening: frozen,
        mode: "locked",
      });
      const prompt = buildNarrationPrompt({
        scene,
        model: validated.model,
        runtime: envelope.sceneRuntime,
        action: normalizedAction,
      });
      const controller = new AbortController();
      const abort = () => controller.abort(
        runtimeError("SCENE_RUNTIME_CANCELLED", "Scene Runtime was cancelled"),
      );
      if (signal?.aborted) abort();
      else signal?.addEventListener?.("abort", abort, { once: true });
      active.set(id, controller);
      let text;
      try {
        text = narrativeText(await narrator({
          gameId: id,
          prompt,
          system: SCENE_RUNTIME_SYSTEM_PROMPT,
          taskName: "scene-runtime-turn",
          title: "场景 Runtime 推进",
          signal: controller.signal,
        }));
        controller.signal.throwIfAborted();
      } finally {
        signal?.removeEventListener?.("abort", abort);
        if (active.get(id) === controller) active.delete(id);
      }
      const current = await readEnvelope(id);
      if (!current.sceneRuntime) {
        throw runtimeError(
          "SCENE_RUNTIME_NOT_STARTED",
          "This game no longer has a scene Runtime Session",
        );
      }
      if (current.sceneRuntime.revision !== expectedRevision) {
        throw runtimeError(
          "SCENE_RUNTIME_REVISION_CONFLICT",
          "The scene Runtime changed while the model was responding",
        );
      }
      const at = timestamp(now(), "now");
      const runtime = clone(current.sceneRuntime);
      runtime.revision += 1;
      runtime.variables.scene.turn += 1;
      runtime.variables.scene.lastAction = normalizedAction;
      runtime.turns.push({
        turnNumber: runtime.variables.scene.turn,
        action: normalizedAction,
        narrative: text,
        at,
      });
      runtime.turns = runtime.turns.slice(-MAX_TURNS);
      runtime.updatedAt = at;
      const stateDigest = runtimeDigest(runtime);
      const programSession = clone(current.programSession);
      programSession.sessionRevision += 1;
      programSession.updatedAt = at;
      programSession.runtimeLink.readbackDigest = stateDigest;
      programSession.runtimeStateRef = {
        ...programSession.runtimeStateRef,
        revision: runtime.revision,
        digest: stateDigest,
      };
      const next = {
        schemaVersion: SCENE_RUNTIME_DATA_SCHEMA_VERSION,
        revision: current.revision + 1,
        programSession,
        sceneRuntime: runtime,
      };
      signal?.throwIfAborted?.();
      await saveEnvelope(id, current.revision, next);
      const presentation = await projectPresentation({
        gameId: id,
        frozenOpening: frozen,
        presentation: validated.presentation,
      });
      const terminal = await projectTerminal({
        gameId: id,
        frozenOpening: frozen,
        release: validated.release,
        runtime,
      });
      return {
        schemaVersion: 1,
        gameId: id,
        available: true,
        session: projectRuntime({
          gameId: id,
          envelope: next,
          frozenOpening: frozen,
          release: validated.release,
          model: validated.model,
          presentation,
          ...terminal,
        }),
      };
    });
  }

  async function handleGameRemoved({ gameId } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) return;
    const id = gameId.trim();
    const controller = active.get(id);
    if (controller) {
      active.delete(id);
      controller.abort(runtimeError(
        "SCENE_RUNTIME_CANCELLED",
        "The host removed this game",
      ));
    }
    const usage = knownUsages.get(id);
    if (!usage) return;
    if (typeof studioService.removeReleaseUsage === "function") {
      await studioService.removeReleaseUsage({
        cardId: usage.cardId,
        releaseId: usage.releaseId,
        sessionId: usage.sessionId,
        gameId: usage.gameId,
        usageRefId: usage.usageRefId,
      });
    }
    knownUsages.delete(id);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const [gameId, controller] of active) {
      active.delete(gameId);
      controller.abort(runtimeError(
        "SCENE_RUNTIME_DISPOSED",
        "Scene Runtime was disposed",
      ));
    }
    serial.clear();
    knownUsages.clear();
  }

  return Object.freeze({
    inspect,
    lockFrozenSession,
    initialize,
    read,
    advance,
    handleGameRemoved,
    dispose,
  });
}

export function createSceneRuntimeEngineAdapter({
  runtimeService,
} = {}) {
  if (!runtimeService
    || typeof runtimeService.inspect !== "function"
    || typeof runtimeService.initialize !== "function"
    || typeof runtimeService.read !== "function") {
    throw new TypeError("Scene Runtime adapter requires a complete Runtime service");
  }
  const engine = Object.freeze({
    providerKey: SCENE_RUNTIME_PROVIDER_KEY,
    gameMode: SCENE_RUNTIME_GAME_MODE,
    version: SCENE_RUNTIME_ENGINE_VERSION,
  });
  return Object.freeze({
    adapterId: SCENE_RUNTIME_ADAPTER_ID,
    version: SCENE_RUNTIME_ADAPTER_VERSION,
    contractVersion: SCENE_RUNTIME_ADAPTER_CONTRACT_VERSION,
    async supports({ frozenOpening, signal } = {}) {
      signal?.throwIfAborted?.();
      const inspected = await runtimeService.inspect({ frozenOpening });
      signal?.throwIfAborted?.();
      return {
        supported: inspected.supported === true,
        reason: inspected.reason ?? null,
      };
    },
    async initialize({ gameId, frozenOpening, signal } = {}) {
      const initialized = await runtimeService.initialize({
        gameId,
        frozenOpening,
        signal,
      });
      return {
        accepted: true,
        engine: clone(engine),
        unsupportedFields: [],
        runtimes: {
          gameMode: SCENE_RUNTIME_GAME_MODE,
          releaseRef: clone(initialized.runtime.releaseRef),
          frozenOpeningRef: clone(initialized.runtime.frozenOpeningRef),
        },
      };
    },
    async readback({ gameId, frozenOpening, signal } = {}) {
      signal?.throwIfAborted?.();
      const result = await runtimeService.read({ gameId });
      signal?.throwIfAborted?.();
      if (!result.available || !result.session) {
        throw runtimeError(
          "SCENE_RUNTIME_READBACK_UNAVAILABLE",
          "The scene Runtime did not persist a readable Session",
        );
      }
      if (result.session.frozenOpening.snapshotDigest
        !== frozenOpening.snapshotDigest) {
        throw runtimeError(
          "SCENE_RUNTIME_READBACK_MISMATCH",
          "The scene Runtime is bound to another frozen opening",
        );
      }
      return {
        snapshotDigest: result.session.frozenOpening.snapshotDigest,
        stateDigest: result.session.stateDigest,
        slotIds: [
          "protagonist.displayName",
          "protagonist.identity",
          "scene.location",
          "scene.time",
          "scene.situation",
          "cast.present",
          "relationships",
        ],
      };
    },
  });
}

export { SCENE_RUNTIME_SYSTEM_PROMPT };
