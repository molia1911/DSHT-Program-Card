import { createHash } from "node:crypto";

export const OPENING_ENGINE_ADAPTER_CONTRACT = "flyleaf-opening-engine-adapter@1";
export const OPENING_ENGINE_ADAPTER_VERSION = 1;
export const OPENING_HANDOFF_RECEIPT_SCHEMA_VERSION = 1;
export const STARTING_PACKAGE_HANDOFF_RECEIPT_SCHEMA_VERSION = 2;

export const OPENING_HANDOFF_FIELDS = Object.freeze([
  "protagonist.displayName",
  "protagonist.identity",
  "scene.location",
  "scene.time",
  "scene.situation",
  "cast.present",
  "relationships",
]);

export const OPENING_HANDOFF_REQUIRED_FIELDS = Object.freeze([
  "protagonist.displayName",
  "scene.location",
  "scene.situation",
]);

const HANDOFF_FIELD_SET = new Set(OPENING_HANDOFF_FIELDS);
const REQUIRED_HANDOFF_FIELD_SET = new Set(OPENING_HANDOFF_REQUIRED_FIELDS);
const IDENTIFIER = /^[a-z][a-z0-9._:-]{0,95}$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,63}$/;

function handoffError(code, message, cause) {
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

function boundedString(value, label, limit, { required = true } = {}) {
  if (typeof value !== "string"
    || (required && !value.trim())
    || value.length > limit) {
    throw handoffError("OPENING_HANDOFF_INVALID", label + " is invalid");
  }
  return value.trim();
}

function assertNotAborted(signal) {
  if (signal?.aborted) {
    throw handoffError("OPENING_HANDOFF_CANCELLED", "Opening handoff was cancelled");
  }
}

function validateAdapter(adapter) {
  if (!isPlainObject(adapter)
    || typeof adapter.adapterId !== "string"
    || !IDENTIFIER.test(adapter.adapterId)
    || typeof adapter.version !== "string"
    || !VERSION.test(adapter.version)
    || adapter.contractVersion !== OPENING_ENGINE_ADAPTER_VERSION
    || typeof adapter.supports !== "function"
    || typeof adapter.initialize !== "function"
    || typeof adapter.readback !== "function") {
    throw handoffError(
      "OPENING_ENGINE_ADAPTER_INVALID",
      "Engine adapters require adapterId, version, contractVersion, supports, initialize, and readback",
    );
  }
  return adapter;
}

export function createOpeningEngineAdapterRegistry({ adapters = [] } = {}) {
  if (!Array.isArray(adapters)) {
    throw new TypeError("Opening engine adapters must be an array");
  }
  const registered = new Map();

  function register(adapter) {
    validateAdapter(adapter);
    if (registered.has(adapter.adapterId)) {
      throw handoffError(
        "OPENING_ENGINE_ADAPTER_DUPLICATE",
        "Opening engine adapter is already registered: " + adapter.adapterId,
      );
    }
    registered.set(adapter.adapterId, adapter);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      if (registered.get(adapter.adapterId) === adapter) {
        registered.delete(adapter.adapterId);
      }
    };
  }

  for (const adapter of adapters) register(adapter);

  async function resolveAdapter({ analysis, frozenOpening, signal } = {}) {
    assertNotAborted(signal);
    let selected = null;
    for (const adapter of registered.values()) {
      const result = await adapter.supports({
        analysis,
        frozenOpening: structuredClone(frozenOpening),
        signal,
      });
      assertNotAborted(signal);
      if (!isPlainObject(result)
        || typeof result.supported !== "boolean"
        || !(result.reason === undefined
          || result.reason === null
          || typeof result.reason === "string")
        || !(result.blocking === undefined
          || typeof result.blocking === "boolean")) {
        throw handoffError(
          "OPENING_ENGINE_ADAPTER_INVALID",
          "Engine adapter support result is invalid",
        );
      }
      if (result.supported === true) {
        if (selected === null) {
          selected = {
            adapter,
            adapterId: adapter.adapterId,
            version: adapter.version,
            reason: result.reason ?? null,
          };
        }
        continue;
      }
      if (result.blocking === true) {
        return {
          adapter: null,
          adapterId: adapter.adapterId,
          version: adapter.version,
          blocked: true,
          reason: result.reason
            || "The selected target explicitly rejected opening handoff.",
        };
      }
    }
    return selected;
  }

  function list() {
    return [...registered.values()].map(adapter => ({
      adapterId: adapter.adapterId,
      version: adapter.version,
    }));
  }

  return Object.freeze({
    register,
    resolveAdapter,
    list,
  });
}

function validateEngineIdentity(value) {
  if (!isPlainObject(value)
    || typeof value.providerKey !== "string"
    || !IDENTIFIER.test(value.providerKey)
    || typeof value.gameMode !== "string"
    || !IDENTIFIER.test(value.gameMode)
    || typeof value.version !== "string"
    || !VERSION.test(value.version)) {
    throw handoffError(
      "OPENING_ENGINE_HANDOFF_INVALID",
      "Engine adapter returned an invalid target-engine identity",
    );
  }
  return {
    providerKey: value.providerKey,
    gameMode: value.gameMode,
    version: value.version,
  };
}

function validateUnsupportedFields(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > OPENING_HANDOFF_FIELDS.length) {
    throw handoffError(
      "OPENING_ENGINE_HANDOFF_INVALID",
      "Engine adapter unsupportedFields must be a bounded array",
    );
  }
  const seen = new Set();
  return value.map((item, index) => {
    if (!isPlainObject(item)
      || typeof item.slotId !== "string"
      || !HANDOFF_FIELD_SET.has(item.slotId)
      || seen.has(item.slotId)) {
      throw handoffError(
        "OPENING_ENGINE_HANDOFF_INVALID",
        "Engine adapter returned an unknown or duplicate unsupported field",
      );
    }
    seen.add(item.slotId);
    return {
      slotId: item.slotId,
      reason: boundedString(
        item.reason,
        "Unsupported field reason " + (index + 1),
        240,
      ),
    };
  });
}

function validateInitializeResult(value) {
  if (!isPlainObject(value) || value.accepted !== true) {
    throw handoffError(
      "OPENING_HANDOFF_REJECTED",
      isPlainObject(value) && typeof value.reason === "string"
        ? value.reason
        : "The target engine rejected the frozen opening",
    );
  }
  return {
    engine: validateEngineIdentity(value.engine),
    unsupportedFields: validateUnsupportedFields(value.unsupportedFields),
  };
}

function validateReadbackResult(value, frozenOpening) {
  if (!isPlainObject(value)
    || value.snapshotDigest !== frozenOpening.snapshotDigest
    || typeof value.stateDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(value.stateDigest)
    || !Array.isArray(value.slotIds)
    || value.slotIds.length > OPENING_HANDOFF_FIELDS.length
    || value.slotIds.some(slotId =>
      typeof slotId !== "string" || !HANDOFF_FIELD_SET.has(slotId))
    || new Set(value.slotIds).size !== value.slotIds.length) {
    throw handoffError(
      "OPENING_HANDOFF_READBACK_INVALID",
      "The target engine readback is missing, forged, or bound to another frozen snapshot",
    );
  }
  return {
    snapshotDigest: value.snapshotDigest,
    stateDigest: value.stateDigest,
    slotIds: [...value.slotIds],
    ...(value.hostProof === undefined
      ? {}
      : { hostProof: validateHostReadbackProof(value.hostProof) }),
  };
}

function validateHostReadbackProof(value, engine = null) {
  const keys = [
    "contractVersion",
    "currentRevision",
    "gameModeKey",
    "protocol",
    "revision",
  ];
  if (!isPlainObject(value)
    || canonicalJson(Object.keys(value).sort()) !== canonicalJson(keys)
    || value.protocol !== "tavern-game-mode-handoff@1"
    || typeof value.gameModeKey !== "string"
    || !IDENTIFIER.test(value.gameModeKey)
    || !Number.isSafeInteger(value.contractVersion)
    || value.contractVersion !== 1
    || !Number.isSafeInteger(value.revision)
    || value.revision < 1
    || !Number.isSafeInteger(value.currentRevision)
    || value.currentRevision < value.revision
    || (engine !== null && value.gameModeKey !== engine.providerKey)) {
    throw handoffError(
      "OPENING_HANDOFF_READBACK_INVALID",
      "The target engine host readback proof is invalid or bound to another engine",
    );
  }
  return {
    protocol: value.protocol,
    gameModeKey: value.gameModeKey,
    revision: value.revision,
    currentRevision: value.currentRevision,
    contractVersion: value.contractVersion,
  };
}

export function openingHandoffReceiptKey({
  gameId,
  frozenOpeningId,
  handoffRevision,
} = {}) {
  return canonicalJson({
    gameId,
    frozenOpeningId,
    handoffRevision,
  });
}

export function validateOpeningHandoffReceipt(value, {
  gameId,
  frozenOpening,
} = {}) {
  if (value === null) return true;
  if (!isPlainObject(value)) {
    throw handoffError("OPENING_HANDOFF_RECEIPT_INVALID", "Opening handoff receipt must be an object");
  }
  const keys = [
    "schemaVersion",
    "receiptId",
    "gameId",
    "handoffRevision",
    "status",
    "frozenOpeningId",
    "frozenRevision",
    "snapshotDigest",
    "analysisId",
    "card",
    "adapter",
    "engine",
    "appliedSlotIds",
    "unsupportedFields",
    "readback",
    "createdAt",
  ].sort();
  if (canonicalJson(Object.keys(value).sort()) !== canonicalJson(keys)
    || value.schemaVersion !== OPENING_HANDOFF_RECEIPT_SCHEMA_VERSION
    || value.status !== "consumed"
    || (gameId !== undefined && value.gameId !== gameId)
    || !Number.isSafeInteger(value.handoffRevision)
    || value.handoffRevision < 1
    || !Number.isSafeInteger(value.frozenRevision)
    || value.frozenRevision < 1
    || !Number.isSafeInteger(value.createdAt)
    || value.createdAt < 0
    || typeof value.snapshotDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(value.snapshotDigest)
    || !isPlainObject(value.card)
    || typeof value.card.cardId !== "string"
    || !value.card.cardId
    || !Number.isSafeInteger(value.card.revision)
    || value.card.revision < 0
    || !isPlainObject(value.adapter)
    || typeof value.adapter.adapterId !== "string"
    || !IDENTIFIER.test(value.adapter.adapterId)
    || typeof value.adapter.version !== "string"
    || !VERSION.test(value.adapter.version)
    || !Array.isArray(value.appliedSlotIds)
    || value.appliedSlotIds.some(slotId =>
      typeof slotId !== "string" || !HANDOFF_FIELD_SET.has(slotId))) {
    throw handoffError("OPENING_HANDOFF_RECEIPT_INVALID", "Opening handoff receipt is invalid");
  }
  boundedString(value.receiptId, "Receipt ID", 160);
  boundedString(value.frozenOpeningId, "Frozen opening ID", 160);
  boundedString(value.analysisId, "Analysis ID", 160);
  validateEngineIdentity(value.engine);
  validateUnsupportedFields(value.unsupportedFields);
  if (!isPlainObject(value.readback)
    || value.readback.snapshotDigest !== value.snapshotDigest
    || typeof value.readback.stateDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(value.readback.stateDigest)) {
    throw handoffError("OPENING_HANDOFF_RECEIPT_INVALID", "Opening handoff readback is invalid");
  }
  if (Object.hasOwn(value.readback, "hostProof")) {
    validateHostReadbackProof(value.readback.hostProof, value.engine);
  }
  if (new Set(value.appliedSlotIds).size !== value.appliedSlotIds.length
    || OPENING_HANDOFF_REQUIRED_FIELDS.some(slotId =>
      !value.appliedSlotIds.includes(slotId))) {
    throw handoffError(
      "OPENING_HANDOFF_RECEIPT_INVALID",
      "Opening handoff receipt must prove every required field exactly once",
    );
  }
  const unsupportedIds = new Set(
    value.unsupportedFields.map(item => item.slotId),
  );
  if (value.unsupportedFields.some(item =>
    value.appliedSlotIds.includes(item.slotId))
    || [...value.appliedSlotIds, ...unsupportedIds]
      .some(slotId => !HANDOFF_FIELD_SET.has(slotId))) {
    throw handoffError(
      "OPENING_HANDOFF_RECEIPT_INVALID",
      "Opening handoff receipt mixes applied and unsupported fields",
    );
  }
  if (frozenOpening !== undefined && frozenOpening !== null
    && (value.frozenOpeningId !== frozenOpening.frozenOpeningId
      || value.frozenRevision !== frozenOpening.frozenRevision
      || value.snapshotDigest !== frozenOpening.snapshotDigest
      || value.analysisId !== frozenOpening.analysisId
      || value.card.cardId !== frozenOpening.card.cardId
      || value.card.revision !== frozenOpening.card.revision)) {
    throw handoffError(
      "OPENING_HANDOFF_RECEIPT_INVALID",
      "Opening handoff receipt is bound to another frozen snapshot",
    );
  }
  return true;
}

export async function handoffFrozenOpening({
  registry,
  gameId,
  analysis,
  frozenOpening,
  handoffRevision = 1,
  signal,
  createdAt = Date.now(),
} = {}) {
  if (!registry || typeof registry.resolveAdapter !== "function") {
    throw new TypeError("Opening handoff requires an engine adapter registry");
  }
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw handoffError("OPENING_HANDOFF_GAME_REQUIRED", "Opening handoff requires a gameId");
  }
  if (!isPlainObject(frozenOpening)
    || typeof frozenOpening.snapshotDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(frozenOpening.snapshotDigest)) {
    throw handoffError(
      "OPENING_HANDOFF_FROZEN_REQUIRED",
      "Opening handoff requires a frozen opening snapshot",
    );
  }
  if (!Number.isSafeInteger(handoffRevision) || handoffRevision < 1) {
    throw handoffError("OPENING_HANDOFF_REVISION_INVALID", "handoffRevision is invalid");
  }
  if (!Number.isSafeInteger(createdAt) || createdAt < 0) {
    throw handoffError("OPENING_HANDOFF_TIME_INVALID", "Opening handoff timestamp is invalid");
  }
  const selected = await registry.resolveAdapter({
    analysis,
    frozenOpening,
    signal,
  });
  if (!selected || selected.blocked === true) {
    throw handoffError(
      "OPENING_HANDOFF_UNAVAILABLE",
      selected?.reason
        || "当前宿主没有可用的 GameMode handoff 目标，也没有为目标卡注册显式引擎适配器。"
          + "冻结快照会保留，但不会伪造已接收的 Receipt。",
    );
  }
  assertNotAborted(signal);
  const initialized = validateInitializeResult(await selected.adapter.initialize({
    gameId: gameId.trim(),
    analysis,
    frozenOpening: structuredClone(frozenOpening),
    signal,
  }));
  assertNotAborted(signal);
  const unsupportedIds = new Set(
    initialized.unsupportedFields.map(item => item.slotId),
  );
  const readback = validateReadbackResult(await selected.adapter.readback({
    gameId: gameId.trim(),
    analysis,
    frozenOpening: structuredClone(frozenOpening),
    engine: structuredClone(initialized.engine),
    signal,
  }), frozenOpening);
  assertNotAborted(signal);
  const appliedSlotIds = readback.slotIds.filter(slotId => !unsupportedIds.has(slotId));
  const missingRequired = OPENING_HANDOFF_REQUIRED_FIELDS.filter(
    slotId => !appliedSlotIds.includes(slotId),
  );
  if (missingRequired.length > 0) {
    throw handoffError(
      "OPENING_HANDOFF_READBACK_MISMATCH",
      "目标引擎没有读回必需字段：" + missingRequired.join("、"),
    );
  }
  const unsupportedById = new Map(
    initialized.unsupportedFields.map(item => [item.slotId, item.reason]),
  );
  const unsupportedFields = OPENING_HANDOFF_FIELDS
    .filter(slotId => !appliedSlotIds.includes(slotId))
    .map(slotId => ({
      slotId,
      reason: unsupportedById.get(slotId)
        || "目标引擎读回没有证明该字段已经生效。",
    }));
  const payload = {
    schemaVersion: OPENING_HANDOFF_RECEIPT_SCHEMA_VERSION,
    gameId: gameId.trim(),
    handoffRevision,
    status: "consumed",
    frozenOpeningId: frozenOpening.frozenOpeningId,
    frozenRevision: frozenOpening.frozenRevision,
    snapshotDigest: frozenOpening.snapshotDigest,
    analysisId: frozenOpening.analysisId,
    card: structuredClone(frozenOpening.card),
    adapter: {
      adapterId: selected.adapterId,
      version: selected.version,
    },
    engine: initialized.engine,
    appliedSlotIds,
    unsupportedFields,
    readback: {
      snapshotDigest: readback.snapshotDigest,
      stateDigest: readback.stateDigest,
      ...(readback.hostProof === undefined
        ? {}
        : { hostProof: structuredClone(readback.hostProof) }),
    },
    createdAt,
  };
  const receiptDigest = sha256(canonicalJson(payload));
  const receipt = {
    ...payload,
    receiptId: "opening-handoff:" + receiptDigest.slice(7, 31),
  };
  validateOpeningHandoffReceipt(receipt, {
    gameId: gameId.trim(),
    frozenOpening,
  });
  return receipt;
}

function packageHandoffFieldSet(frozenOpening) {
  if (!isPlainObject(frozenOpening?.handoff)
    || !Array.isArray(frozenOpening.handoff.fields)
    || !Array.isArray(frozenOpening.handoff.requiredFields)) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_INVALID",
      "Starting package handoff requires declared field and required field lists",
    );
  }
  const fields = frozenOpening.handoff.fields;
  if (fields.some(field => typeof field !== "string" || !field)
    || new Set(fields).size !== fields.length
    || frozenOpening.handoff.requiredFields.some(field =>
      typeof field !== "string" || !fields.includes(field))) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_INVALID",
      "Starting package handoff field declaration is invalid",
    );
  }
  return {
    fields,
    fieldSet: new Set(fields),
    requiredFields: frozenOpening.handoff.requiredFields,
  };
}

function validatePackageUnsupportedFields(value, fieldSet) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > fieldSet.size) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_INVALID",
      "Starting package unsupported fields must be a bounded array",
    );
  }
  const seen = new Set();
  return value.map((item, index) => {
    if (!isPlainObject(item)
      || typeof item.slotId !== "string"
      || !fieldSet.has(item.slotId)
      || seen.has(item.slotId)) {
      throw handoffError(
        "STARTING_PACKAGE_HANDOFF_INVALID",
        "Starting package adapter returned an unknown or duplicate unsupported field",
      );
    }
    seen.add(item.slotId);
    return {
      slotId: item.slotId,
      reason: boundedString(
        item.reason,
        "Starting package unsupported field reason " + (index + 1),
        240,
      ),
    };
  });
}

function validatePackageReadback(value, frozenOpening, fieldSet) {
  if (!isPlainObject(value)
    || value.snapshotDigest !== frozenOpening.snapshotDigest
    || typeof value.stateDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(value.stateDigest)
    || !Array.isArray(value.slotIds)
    || value.slotIds.length > fieldSet.size
    || value.slotIds.some(slotId =>
      typeof slotId !== "string" || !fieldSet.has(slotId))
    || new Set(value.slotIds).size !== value.slotIds.length) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_READBACK_INVALID",
      "Starting package readback is missing, forged, or bound to another frozen snapshot",
    );
  }
  return {
    snapshotDigest: value.snapshotDigest,
    stateDigest: value.stateDigest,
    slotIds: [...value.slotIds],
    ...(value.hostProof === undefined
      ? {}
      : { hostProof: validateHostReadbackProof(value.hostProof) }),
  };
}

export async function handoffFrozenStartingPackage({
  registry,
  gameId,
  analysis,
  frozenOpening,
  handoffRevision = 1,
  signal,
  createdAt = Date.now(),
} = {}) {
  const { fields, fieldSet, requiredFields } = packageHandoffFieldSet(
    frozenOpening,
  );
  if (!registry || typeof registry.resolveAdapter !== "function") {
    throw new TypeError("Starting package handoff requires an engine adapter registry");
  }
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_GAME_REQUIRED",
      "Starting package handoff requires a gameId",
    );
  }
  if (frozenOpening.schemaVersion !== 2
    || typeof frozenOpening.snapshotDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(frozenOpening.snapshotDigest)) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_FROZEN_REQUIRED",
      "Starting package handoff requires a v2 frozen package snapshot",
    );
  }
  const selected = await registry.resolveAdapter({
    analysis,
    frozenOpening,
    signal,
  });
  if (!selected || selected.blocked === true) {
    throw handoffError(
      "OPENING_HANDOFF_UNAVAILABLE",
      selected?.reason
        || "当前宿主没有可用的 GameMode handoff 目标，也没有为目标卡注册显式引擎适配器。"
          + "冻结快照会保留，但不会伪造已接收的 Receipt。",
    );
  }
  assertNotAborted(signal);
  const initializedRaw = await selected.adapter.initialize({
    gameId: gameId.trim(),
    analysis,
    frozenOpening: structuredClone(frozenOpening),
    signal,
  });
  if (!isPlainObject(initializedRaw) || initializedRaw.accepted !== true) {
    throw handoffError(
      "OPENING_HANDOFF_REJECTED",
      isPlainObject(initializedRaw) && typeof initializedRaw.reason === "string"
        ? initializedRaw.reason
        : "The target engine rejected the frozen starting package",
    );
  }
  const engine = validateEngineIdentity(initializedRaw.engine);
  const unsupportedInput = validatePackageUnsupportedFields(
    initializedRaw.unsupportedFields,
    fieldSet,
  );
  assertNotAborted(signal);
  const readback = validatePackageReadback(
    await selected.adapter.readback({
      gameId: gameId.trim(),
      analysis,
      frozenOpening: structuredClone(frozenOpening),
      engine: structuredClone(engine),
      signal,
    }),
    frozenOpening,
    fieldSet,
  );
  assertNotAborted(signal);
  const unsupportedIds = new Set(
    unsupportedInput.map(item => item.slotId),
  );
  const appliedFieldPaths = readback.slotIds
    .filter(slotId => !unsupportedIds.has(slotId));
  const missingRequired = requiredFields.filter(
    field => !appliedFieldPaths.includes(field),
  );
  if (missingRequired.length > 0) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_READBACK_MISMATCH",
      "目标引擎没有读回必需字段：" + missingRequired.join("、"),
    );
  }
  const unsupportedById = new Map(
    unsupportedInput.map(item => [item.slotId, item.reason]),
  );
  const unsupportedFields = fields
    .filter(field => !appliedFieldPaths.includes(field))
    .map(field => ({
      path: field,
      reason: unsupportedById.get(field)
        || "目标引擎读回没有证明该字段已经生效。",
    }));
  const payload = {
    schemaVersion: STARTING_PACKAGE_HANDOFF_RECEIPT_SCHEMA_VERSION,
    gameId: gameId.trim(),
    handoffRevision,
    status: "consumed",
    frozenOpeningId: frozenOpening.frozenOpeningId,
    frozenRevision: frozenOpening.frozenRevision,
    snapshotDigest: frozenOpening.snapshotDigest,
    analysisId: frozenOpening.analysisId,
    card: structuredClone(frozenOpening.card),
    startingPackage: structuredClone(frozenOpening.startingPackage),
    target: structuredClone(frozenOpening.target),
    adapter: {
      adapterId: selected.adapterId,
      version: selected.version,
    },
    engine,
    appliedFieldPaths,
    unsupportedFields,
    readback: {
      snapshotDigest: readback.snapshotDigest,
      stateDigest: readback.stateDigest,
      ...(readback.hostProof === undefined
        ? {}
        : { hostProof: structuredClone(readback.hostProof) }),
    },
    createdAt,
  };
  const receiptDigest = sha256(canonicalJson(payload));
  const receipt = {
    ...payload,
    receiptId: "starting-package-handoff:" + receiptDigest.slice(7, 31),
  };
  validateStartingPackageHandoffReceipt(receipt, {
    gameId: gameId.trim(),
    frozenOpening,
  });
  return receipt;
}

export function validateStartingPackageHandoffReceipt(value, {
  gameId,
  frozenOpening,
} = {}) {
  if (value === null) return true;
  if (!isPlainObject(value)
    || value.schemaVersion !== STARTING_PACKAGE_HANDOFF_RECEIPT_SCHEMA_VERSION) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_RECEIPT_INVALID",
      "Starting package handoff receipt must use schema version 2",
    );
  }
  const expectedKeys = [
    "schemaVersion",
    "receiptId",
    "gameId",
    "handoffRevision",
    "status",
    "frozenOpeningId",
    "frozenRevision",
    "snapshotDigest",
    "analysisId",
    "card",
    "startingPackage",
    "target",
    "adapter",
    "engine",
    "appliedFieldPaths",
    "unsupportedFields",
    "readback",
    "createdAt",
  ].sort();
  if (canonicalJson(Object.keys(value).sort()) !== canonicalJson(expectedKeys)
    || value.status !== "consumed"
    || (gameId !== undefined && value.gameId !== gameId)
    || !Number.isSafeInteger(value.handoffRevision)
    || value.handoffRevision < 1
    || !Number.isSafeInteger(value.frozenRevision)
    || value.frozenRevision < 1
    || !Number.isSafeInteger(value.createdAt)
    || value.createdAt < 0
    || typeof value.snapshotDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(value.snapshotDigest)
    || !isPlainObject(value.card)
    || typeof value.card.cardId !== "string"
    || !value.card.cardId
    || !Number.isSafeInteger(value.card.revision)
    || value.card.revision < 0
    || !isPlainObject(value.adapter)
    || typeof value.adapter.adapterId !== "string"
    || !IDENTIFIER.test(value.adapter.adapterId)
    || typeof value.adapter.version !== "string"
    || !VERSION.test(value.adapter.version)) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_RECEIPT_INVALID",
      "Starting package handoff receipt identity is invalid",
    );
  }
  const fields = Array.isArray(value.appliedFieldPaths)
    ? [...value.appliedFieldPaths]
    : [];
  const requiredFields = frozenOpening
    ? packageHandoffFieldSet(frozenOpening).requiredFields
    : [];
  if (!isPlainObject(value.target)
    || !isPlainObject(value.startingPackage)
    || !Array.isArray(value.appliedFieldPaths)
    || !Array.isArray(value.unsupportedFields)
    || new Set(fields).size !== fields.length
    || fields.some(field => typeof field !== "string" || !field)
    || value.unsupportedFields.some(item =>
      !isPlainObject(item)
      || typeof item.path !== "string"
      || typeof item.reason !== "string"
      || !item.path
      || fields.includes(item.path))
    || (frozenOpening !== undefined
      && requiredFields.some(field => !fields.includes(field)))) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_RECEIPT_INVALID",
      "Starting package handoff receipt fields are invalid",
    );
  }
  boundedString(value.receiptId, "Receipt ID", 160);
  boundedString(value.frozenOpeningId, "Frozen opening ID", 160);
  boundedString(value.analysisId, "Analysis ID", 160);
  if (!value.receiptId.startsWith("starting-package-handoff:")) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_RECEIPT_INVALID",
      "Starting package handoff receipt ID prefix is invalid",
    );
  }
  validateEngineIdentity(value.engine);
  if (typeof value.target.engineFamily !== "string"
    || typeof value.target.gameMode !== "string"
    || typeof value.target.adapterId !== "string"
    || typeof value.target.capabilityDigest !== "string") {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_RECEIPT_INVALID",
      "Starting package handoff receipt target is invalid",
    );
  }
  if (!isPlainObject(value.startingPackage)
    || typeof value.startingPackage.draftId !== "string"
    || !Number.isSafeInteger(value.startingPackage.revision)
    || value.startingPackage.revision < 1) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_RECEIPT_INVALID",
      "Starting package handoff receipt starting package ref is invalid",
    );
  }
  if (!isPlainObject(value.readback)
    || value.readback.snapshotDigest !== value.snapshotDigest
    || typeof value.readback.stateDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(value.readback.stateDigest)) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_RECEIPT_INVALID",
      "Starting package handoff receipt readback is invalid",
    );
  }
  if (Object.hasOwn(value.readback, "hostProof")) {
    validateHostReadbackProof(value.readback.hostProof, value.engine);
  }
  if (frozenOpening !== undefined && frozenOpening !== null
    && (value.frozenOpeningId !== frozenOpening.frozenOpeningId
      || value.frozenRevision !== frozenOpening.frozenRevision
      || value.snapshotDigest !== frozenOpening.snapshotDigest
      || value.analysisId !== frozenOpening.analysisId
      || canonicalJson(value.target) !== canonicalJson(frozenOpening.target)
      || canonicalJson(value.startingPackage)
        !== canonicalJson(frozenOpening.startingPackage)
      || [...fields, ...value.unsupportedFields.map(item => item.path)]
        .some(field => !frozenOpening.handoff.fields.includes(field))
      || new Set(value.unsupportedFields.map(item => item.path)).size
        !== value.unsupportedFields.length
      || [...fields, ...value.unsupportedFields.map(item => item.path)]
        .length !== frozenOpening.handoff.fields.length)) {
    throw handoffError(
      "STARTING_PACKAGE_HANDOFF_RECEIPT_INVALID",
      "Starting package handoff receipt is bound to another frozen snapshot",
    );
  }
  return true;
}

export function openingHandoffStaleReason(receipt, { analysis, frozenOpening } = {}) {
  if (!receipt) return null;
  if (!frozenOpening) {
    return "当前冻结快照已经不存在，旧引擎接收记录不能继续使用。";
  }
  if (receipt.snapshotDigest !== frozenOpening.snapshotDigest
    || receipt.frozenOpeningId !== frozenOpening.frozenOpeningId
    || receipt.frozenRevision !== frozenOpening.frozenRevision) {
    return "冻结快照已经更新，旧引擎接收记录已经失效。";
  }
  if (analysis
    && (receipt.analysisId !== analysis.analysisId
      || receipt.card.cardId !== analysis.card?.cardId
      || receipt.card.revision !== analysis.card?.revision)) {
    return "人物卡或资料范围已经变化，旧引擎接收记录已经失效。";
  }
  return null;
}
