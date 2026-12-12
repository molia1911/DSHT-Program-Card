import { isDeepStrictEqual } from "node:util";
import { OPENING_WORKSPACE_HOST_METHODS } from "../contracts/opening-workspace-host-methods.mjs";
import { isPlainObject } from "./json-value.mjs";
import { projectOpeningSessionState } from "./session-service.mjs";

function handlerError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function requireGameId(input) {
  if (!isPlainObject(input)
    || typeof input.gameId !== "string"
    || !input.gameId.trim()) {
    throw handlerError("INVALID_GAME_ID", "A non-empty gameId is required");
  }
}

function exactKeys(input, allowed, operation) {
  if (JSON.stringify(Object.keys(input).sort())
    !== JSON.stringify([...allowed].sort())) {
    throw handlerError(
      "OPENING_WORKSPACE_ARGUMENTS_INVALID",
      operation + " received missing or unsupported fields",
    );
  }
}

function projectJson(value) {
  const encoded = JSON.stringify(value);
  const cloned = JSON.parse(encoded);
  if (!isDeepStrictEqual(value, cloned) || Buffer.byteLength(encoded, "utf8") > 4 * 1024 * 1024) {
    throw handlerError(
      "OPENING_WORKSPACE_PROJECTION_INVALID",
      "Opening workspace state must be lossless JSON within 4 MiB",
    );
  }
  return cloned;
}

export function registerOpeningWorkspaceHostHandlers({
  ctx,
  service,
  readCard,
  materialCatalog,
} = {}) {
  const tavern = ctx?.tavern;
  if (typeof tavern?.handle !== "function") {
    throw new TypeError("Opening workspace handlers require ctx.tavern.handle");
  }
  if (!service
    || typeof service.readState !== "function"
    || typeof service.getStoredState !== "function"
    || typeof service.selectProfile !== "function"
    || typeof service.saveDraft !== "function"
    || typeof service.freezeOpening !== "function"
    || typeof service.consumeOpening !== "function") {
    throw new TypeError("Opening workspace handlers require the declarative Session Service");
  }
  if (typeof readCard !== "function") {
    throw new TypeError("Opening workspace handlers require a trusted card reader");
  }
  if (materialCatalog !== undefined
    && (typeof materialCatalog?.listMaterials !== "function"
      || typeof materialCatalog?.readMaterialSource !== "function")) {
    throw new TypeError(
      "Opening workspace material catalog requires listMaterials and readMaterialSource",
    );
  }

  const disposers = [];
  const project = (gameId, state, cardContext) =>
    projectJson(projectOpeningSessionState({
      gameId,
      state,
      moduleCatalog: service.moduleCatalog,
      cardContext,
    }));

  try {
    disposers.push(tavern.handle(OPENING_WORKSPACE_HOST_METHODS.read, async input => {
      requireGameId(input);
      exactKeys(input, ["gameId"], "read");
      let cardContext = null;
      try {
        cardContext = await readCard({ gameId: input.gameId });
      } catch {}
      const state = await service.getStoredState({ gameId: input.gameId });
      return project(input.gameId, state, cardContext);
    }));

    disposers.push(tavern.handle(
      OPENING_WORKSPACE_HOST_METHODS.selectProfile,
      async input => {
        requireGameId(input);
        exactKeys(input, [
          "gameId",
          "openingSessionId",
          "expectedRepositoryRevision",
          "profileRef",
        ], "selectProfile");
        const cardContext = await readCard({ gameId: input.gameId });
        const state = await service.selectProfile({
          gameId: input.gameId,
          cardContext,
          openingSessionId: input.openingSessionId,
          expectedRepositoryRevision: input.expectedRepositoryRevision,
          profileRef: input.profileRef,
        });
        return project(input.gameId, state, cardContext);
      },
    ));

    disposers.push(tavern.handle(
      OPENING_WORKSPACE_HOST_METHODS.saveDraft,
      async input => {
        requireGameId(input);
        exactKeys(input, [
          "gameId",
          "openingSessionId",
          "expectedRepositoryRevision",
          "expectedDraftRevision",
          "draft",
        ], "saveDraft");
        const cardContext = await readCard({ gameId: input.gameId });
        const state = await service.saveDraft({
          gameId: input.gameId,
          cardContext,
          openingSessionId: input.openingSessionId,
          expectedRepositoryRevision: input.expectedRepositoryRevision,
          expectedDraftRevision: input.expectedDraftRevision,
          draft: input.draft,
        });
        return project(input.gameId, state, cardContext);
      },
    ));

    for (const [method, operation, serviceMethod] of [
      ["freeze", "freeze", "freezeOpening"],
      ["consume", "consume", "consumeOpening"],
    ]) {
      disposers.push(tavern.handle(
        OPENING_WORKSPACE_HOST_METHODS[method],
        async input => {
          requireGameId(input);
          exactKeys(input, [
            "gameId",
            "openingSessionId",
            "expectedRepositoryRevision",
          ], operation);
          const cardContext = await readCard({ gameId: input.gameId });
          const state = await service[serviceMethod]({
            gameId: input.gameId,
            cardContext,
            openingSessionId: input.openingSessionId,
            expectedRepositoryRevision: input.expectedRepositoryRevision,
          });
          return project(input.gameId, state, cardContext);
        },
      ));
    }

    if (materialCatalog) {
      disposers.push(tavern.handle(
        OPENING_WORKSPACE_HOST_METHODS.listMaterials,
        async input => {
          requireGameId(input);
          exactKeys(input, ["gameId"], "listMaterials");
          return projectJson(
            await materialCatalog.listMaterials({ gameId: input.gameId }),
          );
        },
      ));
      disposers.push(tavern.handle(
        OPENING_WORKSPACE_HOST_METHODS.readMaterial,
        async input => {
          requireGameId(input);
          exactKeys(input, ["gameId", "sourceId"], "readMaterial");
          if (typeof input.sourceId !== "string" || !input.sourceId.trim()) {
            throw handlerError(
              "OPENING_MATERIAL_SOURCE_ID_INVALID",
              "readMaterial requires a non-empty sourceId",
            );
          }
          return projectJson(
            await materialCatalog.readMaterialSource({
              gameId: input.gameId,
              sourceId: input.sourceId,
            }),
          );
        },
      ));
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

