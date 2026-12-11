function projectError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertJsonValue(value, active = new Set(), path = "$") {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("Non-finite number at " + path);
    return;
  }
  if (typeof value !== "object") {
    throw new TypeError("Unsupported JSON value at " + path);
  }
  if (active.has(value)) throw new TypeError("Circular reference at " + path);

  if (Array.isArray(value)) {
    active.add(value);
    const keys = Reflect.ownKeys(value).filter(key => key !== "length");
    for (const key of keys) {
      if (typeof key !== "string" || !/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length) {
        throw new TypeError("Extra array property at " + path);
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) {
        throw new TypeError("Array index must be an enumerable data property at " + path + "[" + key + "]");
      }
    }
    for (let index = 0; index < value.length; index += 1) {
      if (!Object.hasOwn(value, index)) throw new TypeError("Sparse array at " + path + "[" + index + "]");
      assertJsonValue(value[index], active, path + "[" + index + "]");
    }
    active.delete(value);
    return;
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError("Non-plain object at " + path);
  }
  active.add(value);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string") throw new TypeError("Symbol property at " + path);
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) {
      throw new TypeError("Object property must be an enumerable data property at " + path + "." + key);
    }
    assertJsonValue(descriptor.value, active, path + "." + key);
  }
  active.delete(value);
}

function cloneJson(value) {
  try {
    assertJsonValue(value);
    const encoded = JSON.stringify(value);
    if (typeof encoded !== "string") {
      throw new TypeError("Projection must be JSON serializable");
    }
    return JSON.parse(encoded);
  } catch (cause) {
    throw projectError("GAME_MODE_PROJECTION_NOT_JSON", "GameMode projection must contain only JSON values", cause);
  }
}

/**
 * Creates a synchronous, side-effect-free DSH GameMode project({ state }) callback.
 *
 * The opening_pending view is a minimal lifecycle projection. The playable
 * runtime projection is injected because its public fields depend on the final
 * Profile and runtime module schemas; the adapter never returns the raw state
 * or the internal Initialization Receipt.
 */
export function createOpeningSessionGameModeProjectAdapter({ projectPlayableState } = {}) {
  if (typeof projectPlayableState !== "function") {
    throw new TypeError("GameMode project Adapter requires a trusted synchronous projectPlayableState function");
  }

  return function projectOpeningSessionGameMode({ state } = {}) {
    if (!isPlainObject(state)
      || typeof state.openingSessionId !== "string"
      || !state.openingSessionId.trim()) {
      throw projectError("GAME_MODE_PROJECTION_STATE_INVALID", "GameMode project requires an Opening Session identity");
    }

    const phase = state.lifecycle?.phase;
    if (phase === "opening_pending") {
      return {
        openingSessionId: state.openingSessionId,
        lifecycle: { phase: "opening_pending" },
      };
    }

    if (phase !== "playable") {
      throw projectError("GAME_MODE_PROJECTION_PHASE_UNSUPPORTED", "GameMode project cannot expose an unsupported lifecycle phase");
    }

    const receipt = state.initializationReceipt;
    if (!isPlainObject(receipt)
      || receipt.schemaVersion !== 1
      || receipt.phase !== "playable"
      || receipt.openingSessionId !== state.openingSessionId
      || !isPlainObject(receipt.initialization)) {
      throw projectError("GAME_MODE_PROJECTION_RECEIPT_INVALID", "Playable GameMode state requires a matching playable Initialization Receipt");
    }

    const projected = projectPlayableState({ state: structuredClone(state) });
    if (projected && typeof projected.then === "function") {
      throw projectError("GAME_MODE_PROJECTOR_MUST_BE_SYNCHRONOUS", "DSH project callback must be synchronous");
    }
    if (!isPlainObject(projected)) {
      throw projectError("GAME_MODE_PROJECTION_INVALID", "Playable-state projector must return an object");
    }

    const safeProjection = cloneJson(projected);
    if (!isPlainObject(safeProjection)) {
      throw projectError("GAME_MODE_PROJECTION_INVALID", "Playable-state projection must return a JSON object");
    }

    // These fields are host lifecycle identity, not user-editable projection data.
    safeProjection.openingSessionId = state.openingSessionId;
    safeProjection.lifecycle = { phase: "playable" };
    delete safeProjection.initializationReceipt;

    return safeProjection;
  };
}
