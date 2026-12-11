import { isDeepStrictEqual } from "node:util";
import { OPENING_SESSION_HOST_METHODS } from "../contracts/opening-session-host-methods.mjs";
import { projectOpeningSessionClientState } from "./opening-session-client-projection.mjs";

export { OPENING_SESSION_HOST_METHODS } from "../contracts/opening-session-host-methods.mjs";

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
      throw new TypeError("Client state projector must return a plain object");
    }
    const encoded = JSON.stringify(value);
    if (typeof encoded !== "string" || Buffer.byteLength(encoded, "utf8") > 4 * 1024 * 1024) {
      throw new TypeError("Client state projection is not serializable or exceeds 4 MiB");
    }
    const cloned = JSON.parse(encoded);
    if (!isDeepStrictEqual(value, cloned)) {
      throw new TypeError("Client state projection contains lossy or non-JSON values");
    }
    return cloned;
  } catch (cause) {
    throw handlerError(
      "OPENING_SESSION_CLIENT_PROJECTION_INVALID",
      "Opening Session client projection must be lossless JSON and no larger than 4 MiB",
      cause,
    );
  }
}

function requireGameId(input) {
  if (!isPlainObject(input)
    || typeof input.gameId !== "string"
    || !input.gameId.trim()) {
    throw handlerError("INVALID_GAME_ID", "A non-empty gameId is required");
  }
}

function exactKeys(input, allowed, operation) {
  const actual = Object.keys(input).sort();
  const expected = [...allowed].sort();
  if (!isDeepStrictEqual(actual, expected)) {
    throw handlerError(
      "OPENING_SESSION_HOST_ARGUMENTS_INVALID",
      operation + " received missing or unsupported fields",
    );
  }
}

/**
 * Registers narrow browser-to-host RPC handlers for Stage 1.
 *
 * Reads and ordinary Draft/Profile writes go through the trusted Lifecycle
 * Service. The browser never receives the generic Repository writer.
 * Snapshot resolution/freezing and initialization remain server-side
 * operations and are deliberately not exposed by this handler set.
 *
 * projectClientState may override the standard Stage 1 allowlist projector;
 * omitting it uses the built-in fail-closed client projection.
 */
export function registerOpeningSessionHostHandlers({
  ctx,
  lifecycleService,
  materialCatalogReader,
  prepareInitialization,
  projectClientState,
} = {}) {
  const tavern = ctx?.tavern;
  if (typeof tavern?.handle !== "function") {
    throw new TypeError("Opening Session host handlers require ctx.tavern.handle");
  }
  for (const method of ["getState", "selectProfile", "saveDraft"]) {
    if (typeof lifecycleService?.[method] !== "function") {
      throw new TypeError("Opening Session host handlers require Lifecycle Service " + method);
    }
  }
  const projectClientStateFn = projectClientState ?? projectOpeningSessionClientState;
  if (typeof projectClientStateFn !== "function") {
    throw new TypeError("Opening Session host handlers require a trusted projectClientState allowlist");
  }
  if (prepareInitialization !== undefined
    && typeof prepareInitialization !== "function") {
    throw new TypeError("Opening Session prepareInitialization must be a function");
  }
  if (materialCatalogReader !== undefined
    && (typeof materialCatalogReader?.listMaterials !== "function"
      || typeof materialCatalogReader?.readMaterialSource !== "function")) {
    throw new TypeError(
      "Opening Session material catalog reader requires listMaterials and readMaterialSource functions",
    );
  }

  const disposers = [];
  const register = (name, handler) => {
    const dispose = tavern.handle(name, handler);
    if (typeof dispose === "function") disposers.push(dispose);
  };
  const project = (operation, gameId, state) => {
    const value = projectClientStateFn({
      operation,
      gameId,
      state: structuredClone(state),
    });
    if (value && typeof value.then === "function") {
      throw handlerError(
        "OPENING_SESSION_CLIENT_PROJECTOR_MUST_BE_SYNCHRONOUS",
        "Client state projector must be synchronous",
      );
    }
    return cloneJsonProjection(value);
  };

  try {
    register(OPENING_SESSION_HOST_METHODS.read, async input => {
      requireGameId(input);
      exactKeys(input, ["gameId"], "read");
      const state = await lifecycleService.getState({ gameId: input.gameId });
      return project("read", input.gameId, state);
    });

    register(OPENING_SESSION_HOST_METHODS.selectProfile, async input => {
      requireGameId(input);
      exactKeys(input, [
        "gameId",
        "openingSessionId",
        "expectedRepositoryRevision",
        "profileRef",
      ], "selectProfile");
      const state = await lifecycleService.selectProfile({
        gameId: input.gameId,
        openingSessionId: input.openingSessionId,
        expectedRepositoryRevision: input.expectedRepositoryRevision,
        profileRef: input.profileRef,
      });
      return project("selectProfile", input.gameId, state);
    });

    register(OPENING_SESSION_HOST_METHODS.saveDraft, async input => {
      requireGameId(input);
      exactKeys(input, [
        "gameId",
        "openingSessionId",
        "expectedRepositoryRevision",
        "expectedDraftRevision",
        "draft",
      ], "saveDraft");
      const state = await lifecycleService.saveDraft({
        gameId: input.gameId,
        openingSessionId: input.openingSessionId,
        expectedRepositoryRevision: input.expectedRepositoryRevision,
        expectedDraftRevision: input.expectedDraftRevision,
        draft: input.draft,
      });
      return project("saveDraft", input.gameId, state);
    });

    if (materialCatalogReader) {
      register(OPENING_SESSION_HOST_METHODS.listMaterials, async input => {
        requireGameId(input);
        exactKeys(input, ["gameId"], "listMaterials");
        return cloneJsonProjection(
          await materialCatalogReader.listMaterials({
            gameId: input.gameId,
          }),
        );
      });

      register(OPENING_SESSION_HOST_METHODS.readMaterial, async input => {
        requireGameId(input);
        exactKeys(input, ["gameId", "sourceId"], "readMaterial");
        if (typeof input.sourceId !== "string" || !input.sourceId.trim()) {
          throw handlerError(
            "OPENING_MATERIAL_SOURCE_ID_INVALID",
            "readMaterial requires a non-empty sourceId",
          );
        }
        return cloneJsonProjection(
          await materialCatalogReader.readMaterialSource({
            gameId: input.gameId,
            sourceId: input.sourceId,
          }),
        );
      });
    }

    if (prepareInitialization) {
      register(
        OPENING_SESSION_HOST_METHODS.prepareInitialization,
        async input => {
          requireGameId(input);
          exactKeys(input, [
            "gameId",
            "openingSessionId",
            "expectedRepositoryRevision",
          ], "prepareInitialization");
          const prepared = await prepareInitialization({
            gameId: input.gameId,
            openingSessionId: input.openingSessionId,
            expectedRepositoryRevision: input.expectedRepositoryRevision,
          });
          if (!isPlainObject(prepared)
            || !isPlainObject(prepared.state)
            || !isPlainObject(prepared.request)) {
            throw handlerError(
              "OPENING_SESSION_PREPARATION_RESULT_INVALID",
              "Initialization preparation must return a state and Request",
            );
          }
          return {
            state: project(
              "prepareInitialization",
              input.gameId,
              prepared.state,
            ),
            request: cloneJsonProjection(prepared.request),
          };
        },
      );
    }

    } catch (error) {
    for (const dispose of disposers.splice(0).reverse()) {
      try { dispose(); } catch {}
    }
    throw error;
  }

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    for (const dispose of disposers.splice(0).reverse()) dispose();
  };
}
