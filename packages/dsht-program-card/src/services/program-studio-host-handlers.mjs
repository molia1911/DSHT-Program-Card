import { isDeepStrictEqual } from "node:util";

import {
  PROGRAM_STUDIO_OPERATIONS,
  programStudioHandlerName,
} from "../contracts/program-studio-host-methods.mjs";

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
      throw new TypeError("Studio projection must be a plain object");
    }
    const encoded = JSON.stringify(value);
    if (typeof encoded !== "string" || Buffer.byteLength(encoded, "utf8") > 1024 * 1024) {
      throw new TypeError("Studio projection is not serializable or exceeds 1 MiB");
    }
    const cloned = JSON.parse(encoded);
    if (!isDeepStrictEqual(value, cloned)) {
      throw new TypeError("Studio projection contains lossy or non-JSON values");
    }
    return cloned;
  } catch (cause) {
    throw handlerError(
      "PROGRAM_STUDIO_CLIENT_PROJECTION_INVALID",
      "Studio client projection must be lossless JSON and no larger than 1 MiB",
      cause,
    );
  }
}

function exactKeys(input, allowed, operation) {
  const actual = Object.keys(input).sort();
  const expected = [...allowed].sort();
  if (!isDeepStrictEqual(actual, expected)) {
    throw handlerError(
      "PROGRAM_STUDIO_HOST_ARGUMENTS_INVALID",
      operation + " received missing or unsupported fields",
    );
  }
}

function allowedKeys(input, allowed, operation) {
  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) {
      throw handlerError(
        "PROGRAM_STUDIO_HOST_ARGUMENTS_INVALID",
        operation + " received an unsupported field: " + key,
      );
    }
  }
}

function requireCardId(input) {
  if (!isPlainObject(input)
    || typeof input.cardId !== "string"
    || !input.cardId.trim()) {
    throw handlerError(
      "PROGRAM_STUDIO_CARD_ID_INVALID",
      "A non-empty cardId is required",
    );
  }
}

function requireRevision(value, operation) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw handlerError(
      "PROGRAM_STUDIO_REVISION_INVALID",
      operation + " requires a non-negative expectedRevision",
    );
  }
}

export function registerProgramStudioHostHandlers({
  ctx,
  pluginName,
  studioService,
} = {}) {
  const tavern = ctx?.tavern;
  if (typeof tavern?.handle !== "function") {
    throw new TypeError("Program Studio host handlers require ctx.tavern.handle");
  }
  if (!studioService
    || typeof studioService.readStudio !== "function"
    || typeof studioService.generateModel !== "function"
    || typeof studioService.saveModel !== "function"
    || typeof studioService.buildModel !== "function"
    || typeof studioService.publishRelease !== "function"
    || typeof studioService.readRelease !== "function") {
    throw new TypeError("Program Studio host handlers require a complete Studio service");
  }
  const handlerName = programStudioHandlerName(pluginName);

  const handler = async input => {
    if (!isPlainObject(input)
      || typeof input.op !== "string"
      || !input.op.trim()) {
      throw handlerError(
        "PROGRAM_STUDIO_HOST_ARGUMENTS_INVALID",
        "Studio requests require a non-empty op",
      );
    }
    const operation = input.op.trim();
    requireCardId(input);
    let result;
    if (operation === PROGRAM_STUDIO_OPERATIONS.read) {
      exactKeys(input, ["op", "cardId"], operation);
      result = await studioService.readStudio({ cardId: input.cardId });
    } else if (operation === PROGRAM_STUDIO_OPERATIONS.generate) {
      allowedKeys(
        input,
        [
          "op",
          "cardId",
          "expectedRevision",
          "openingId",
          "openingDigest",
          "selectedSourceIds",
        ],
        operation,
      );
      if (input.expectedRevision !== undefined && input.expectedRevision !== null) {
        requireRevision(input.expectedRevision, operation);
      }
      if (input.selectedSourceIds !== undefined
        && (!Array.isArray(input.selectedSourceIds)
          || input.selectedSourceIds.some(sourceId =>
            typeof sourceId !== "string" || !sourceId.trim()))) {
        throw handlerError(
          "PROGRAM_STUDIO_SOURCE_IDS_INVALID",
          "selectedSourceIds must be an array of non-empty strings",
        );
      }
      result = await studioService.generateModel({
        cardId: input.cardId,
        expectedRevision: input.expectedRevision ?? null,
        openingId: input.openingId ?? null,
        openingDigest: input.openingDigest ?? null,
        selectedSourceIds: input.selectedSourceIds,
      });
    } else if (operation === PROGRAM_STUDIO_OPERATIONS.save) {
      exactKeys(input, ["op", "cardId", "expectedRevision", "body"], operation);
      requireRevision(input.expectedRevision, operation);
      result = await studioService.saveModel({
        cardId: input.cardId,
        expectedRevision: input.expectedRevision,
        body: input.body,
      });
    } else if (operation === PROGRAM_STUDIO_OPERATIONS.build) {
      exactKeys(input, ["op", "cardId", "expectedRevision"], operation);
      requireRevision(input.expectedRevision, operation);
      result = await studioService.buildModel({
        cardId: input.cardId,
        expectedRevision: input.expectedRevision,
      });
    } else if (operation === PROGRAM_STUDIO_OPERATIONS.publish) {
      exactKeys(input, ["op", "cardId", "expectedRevision", "buildId"], operation);
      requireRevision(input.expectedRevision, operation);
      if (typeof input.buildId !== "string" || !input.buildId.trim()) {
        throw handlerError(
          "PROGRAM_STUDIO_BUILD_ID_INVALID",
          "publish requires a non-empty buildId",
        );
      }
      result = await studioService.publishRelease({
        cardId: input.cardId,
        expectedRevision: input.expectedRevision,
        buildId: input.buildId,
      });
    } else if (operation === PROGRAM_STUDIO_OPERATIONS.readRelease) {
      exactKeys(input, ["op", "cardId", "releaseId"], operation);
      if (typeof input.releaseId !== "string" || !input.releaseId.trim()) {
        throw handlerError(
          "PROGRAM_STUDIO_RELEASE_ID_INVALID",
          "read-release requires a non-empty releaseId",
        );
      }
      result = await studioService.readRelease({
        cardId: input.cardId,
        releaseId: input.releaseId,
      });
    } else {
      throw handlerError(
        "PROGRAM_STUDIO_HOST_OPERATION_INVALID",
        "Unknown Studio operation",
      );
    }
    return cloneJsonProjection(result);
  };

  const dispose = tavern.handle(handlerName, handler);
  return typeof dispose === "function" ? dispose : () => {};
}
