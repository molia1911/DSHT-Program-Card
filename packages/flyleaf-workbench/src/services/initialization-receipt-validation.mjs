import { isDeepStrictEqual } from "node:util";

const RECEIPT_IDENTITY_FIELDS = Object.freeze([
  "initializationRequestId",
  "gameModeActionId",
  "resolvedSnapshotId",
  "resolvedRevision",
  "draftId",
  "draftRevision",
  "resolverVersion",
  "resolvedDigest",
]);

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function sameFields(left, right, fields) {
  return isPlainObject(left)
    && isPlainObject(right)
    && fields.every(field => left[field] === right[field]);
}

function unique(values) {
  return new Set(values).size === values.length;
}

/**
 * Returns semantic mismatches between a GameMode Receipt, the Initialization
 * Request, the frozen Resolved Configuration, the committed GameMode state,
 * and the runtime entity registry.
 *
 * This is a pure validator. It does not read DSH storage, write state, or
 * establish authority by itself. Call it inside the trusted server-side
 * GameMode provider flow with the current provider callback state and the
 * runtime registry built for the candidate next state.
 */
export function initializationReceiptSemanticErrors({
  receipt,
  request,
  resolvedConfiguration,
  gameModeState,
  runtimeEntityRegistry,
} = {}) {
  const errors = new Set();
  const add = code => errors.add(code);

  if (!isPlainObject(receipt)
    || !isPlainObject(request)
    || !isPlainObject(resolvedConfiguration)
    || !isPlainObject(gameModeState)
    || !isPlainObject(runtimeEntityRegistry)) {
    return ["RECEIPT_VALIDATION_INPUT_INVALID"];
  }

  const resolvedOpeningSession = resolvedConfiguration.openingSession;
  if (receipt.openingSessionId !== request.openingSessionId
    || !isPlainObject(resolvedOpeningSession)
    || resolvedOpeningSession.openingSessionId !== request.openingSessionId
    || gameModeState.openingSessionId !== request.openingSessionId) {
    add("RECEIPT_SESSION_MISMATCH");
  }

  if (isPlainObject(resolvedOpeningSession)
    && (resolvedOpeningSession.draftId !== request.draftId
      || resolvedOpeningSession.draftRevision !== request.draftRevision)) {
    add("RECEIPT_RESOLVED_DRAFT_BINDING_MISMATCH");
  }

  if (gameModeState.lifecycle?.phase !== "playable") {
    add("GAME_MODE_NOT_PLAYABLE");
  }
  if (receipt.phase !== "playable") {
    add("RECEIPT_NOT_PLAYABLE");
  }

  if (!sameFields(receipt.initialization, request, RECEIPT_IDENTITY_FIELDS)) {
    add("RECEIPT_REQUEST_BINDING_MISMATCH");
  }

  const target = resolvedConfiguration.target;
  const receiptTarget = receipt.target;
  if (!isPlainObject(target)
    || !isPlainObject(receiptTarget)
    || receiptTarget.cardId !== target.cardId
    || receiptTarget.cardRevision !== target.cardRevision) {
    add("RECEIPT_TARGET_MISMATCH");
  }

  const expectedRuntime = isPlainObject(target) ? target.runtime : null;
  const receiptProvider = receipt.provider;
  if (!isPlainObject(expectedRuntime)
    || !isPlainObject(receiptProvider)
    || receiptProvider.providerKey !== expectedRuntime.providerKey
    || receiptProvider.gameModeVersion !== expectedRuntime.gameModeVersion
    || !isDeepStrictEqual(receiptProvider.adapterContract, expectedRuntime.adapterContract)) {
    add("RECEIPT_PROVIDER_MISMATCH");
  }

  if (!isDeepStrictEqual(receipt.profile, resolvedConfiguration.profile)) {
    add("RECEIPT_PROFILE_MISMATCH");
  }

  const expectedEnabledModules = resolvedConfiguration.modules?.enabled;
  const actualEnabledModules = receipt.enabledModules;
  if (!Array.isArray(expectedEnabledModules)
    || !Array.isArray(actualEnabledModules)
    || !unique(actualEnabledModules)
    || expectedEnabledModules.length !== actualEnabledModules.length
    || expectedEnabledModules.some(moduleId => !actualEnabledModules.includes(moduleId))) {
    add("RECEIPT_MODULE_SET_MISMATCH");
  }

  const expectedEntityList = resolvedConfiguration.entities?.instantiate;
  const bindings = receipt.entityBindings;
  if (!Array.isArray(expectedEntityList) || !Array.isArray(bindings)) {
    add("RECEIPT_ENTITY_BINDING_SET_MISMATCH");
    return [...errors].sort();
  }

  const expectedEntities = new Map();
  for (const entity of expectedEntityList) {
    if (isPlainObject(entity) && typeof entity.localId === "string") {
      expectedEntities.set(entity.localId, entity);
    }
  }

  const bindingIds = bindings.map(binding => isPlainObject(binding) ? binding.localId : undefined);
  const runtimeIds = bindings.map(binding => isPlainObject(binding) ? binding.runtimeEntityId : undefined);
  if (!unique(bindingIds) || bindingIds.length !== expectedEntities.size
    || bindingIds.some(localId => !expectedEntities.has(localId))) {
    add("RECEIPT_ENTITY_BINDING_SET_MISMATCH");
  }
  if (!unique(runtimeIds)) {
    add("RECEIPT_RUNTIME_ENTITY_ID_DUPLICATE");
  }

  for (const binding of bindings) {
    if (!isPlainObject(binding)) {
      add("RECEIPT_ENTITY_BINDING_SET_MISMATCH");
      continue;
    }
    const expected = expectedEntities.get(binding.localId);
    if (expected && binding.kind !== expected.kind) {
      add("RECEIPT_ENTITY_KIND_MISMATCH");
    }

    const runtimeId = binding.runtimeEntityId;
    const registered = typeof runtimeId === "string"
      ? runtimeEntityRegistry[runtimeId]
      : undefined;
    if (!isPlainObject(registered)) {
      add("RECEIPT_RUNTIME_ENTITY_NOT_REGISTERED");
    } else if (registered.kind !== binding.kind) {
      add("RECEIPT_RUNTIME_ENTITY_KIND_MISMATCH");
    }
  }

  return [...errors].sort();
}
