import { isDeepStrictEqual } from "node:util";

import {
  SCENE_RUNTIME_HOST_METHODS,
  sceneRuntimeHandlerName,
} from "../contracts/scene-runtime-host-methods.mjs";

function handlerError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function cloneJsonProjection(value) {
  try {
    if (!isPlainObject(value)) {
      throw new TypeError("Scene Runtime projection must be a plain object");
    }
    const encoded = JSON.stringify(value);
    if (typeof encoded !== "string"
      || Buffer.byteLength(encoded, "utf8") > 1024 * 1024) {
      throw new TypeError("Scene Runtime projection exceeds 1 MiB");
    }
    const cloned = JSON.parse(encoded);
    if (!isDeepStrictEqual(value, cloned)) {
      throw new TypeError("Scene Runtime projection is not lossless JSON");
    }
    return cloned;
  } catch (cause) {
    throw handlerError(
      "SCENE_RUNTIME_PROJECTION_INVALID",
      "Scene Runtime projection must be lossless JSON",
      cause,
    );
  }
}

function requireGameId(input) {
  if (!isPlainObject(input)
    || typeof input.gameId !== "string"
    || !input.gameId.trim()) {
    throw handlerError(
      "SCENE_RUNTIME_GAME_ID_INVALID",
      "A non-empty gameId is required",
    );
  }
}

function exactKeys(input, allowed, operation) {
  const actual = Object.keys(input).sort();
  const expected = [...allowed].sort();
  if (!isDeepStrictEqual(actual, expected)) {
    throw handlerError(
      "SCENE_RUNTIME_ARGUMENTS_INVALID",
      operation + " received missing or unsupported fields",
    );
  }
}

export function registerSceneRuntimeHostHandlers({
  ctx,
  pluginName,
  runtimeService,
} = {}) {
  const tavern = ctx?.tavern;
  if (typeof tavern?.handle !== "function") {
    throw new TypeError("Scene Runtime handlers require ctx.tavern.handle");
  }
  if (!runtimeService
    || typeof runtimeService.read !== "function"
    || typeof runtimeService.advance !== "function") {
    throw new TypeError("Scene Runtime handlers require read and advance");
  }
  const handlerName = sceneRuntimeHandlerName(pluginName);
  const handler = async input => {
    requireGameId(input);
    if (input.op === SCENE_RUNTIME_HOST_METHODS.read) {
      exactKeys(input, ["op", "gameId"], input.op);
      return cloneJsonProjection(await runtimeService.read({
        gameId: input.gameId,
      }));
    }
    if (input.op === SCENE_RUNTIME_HOST_METHODS.advance) {
      exactKeys(
        input,
        ["op", "gameId", "expectedRevision", "action"],
        input.op,
      );
      return cloneJsonProjection(await runtimeService.advance({
        gameId: input.gameId,
        expectedRevision: input.expectedRevision,
        action: input.action,
      }));
    }
    throw handlerError(
      "SCENE_RUNTIME_OPERATION_INVALID",
      "Unknown scene Runtime operation",
    );
  };
  const dispose = tavern.handle(handlerName, handler);
  return typeof dispose === "function" ? dispose : () => {};
}
