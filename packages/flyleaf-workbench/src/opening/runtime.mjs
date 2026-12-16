import { registerOpeningWorkspaceHostHandlers } from "./host-handlers.mjs";
import { createOpeningCardReader, OPENING_GAME_MODE_NAME, OPENING_PROVIDER_KEY } from "./card-reader.mjs";
import { createOpeningWorkspaceProvider, registerOpeningWorkspaceProvider } from "./provider.mjs";
import { createOpeningSessionService } from "./session-service.mjs";
import { createOpeningSessionRepository } from "../storage/opening-session-repository.mjs";
import { createDSHOpeningMaterialCatalogReader } from "../services/opening-material-catalog.mjs";
import { resolveOpeningDraftSources } from "./materials.mjs";

export function createDeclarativeOpeningRuntime({
  tavern,
  moduleCatalog,
  idFactory,
  clock,
  maxBytes,
  providerVersion = 1,
  consumer,
  isCardLinked,
  repository: providedRepository,
} = {}) {
  if (!tavern || typeof tavern !== "object") {
    throw new TypeError("Declarative opening runtime requires ctx.tavern");
  }
  if (!moduleCatalog) {
    throw new TypeError("Declarative opening runtime requires a trusted module catalog");
  }
  const readCard = createOpeningCardReader({ tavern, moduleCatalog });
  const materialCatalog = typeof tavern.listWorldbooks === "function"
    && typeof tavern.readWorldbook === "function"
    && typeof tavern.cardRevision === "function"
      ? createDSHOpeningMaterialCatalogReader({ tavern, readTargetCard: readCard })
      : null;
  const repository = providedRepository ?? createOpeningSessionRepository({
    tavern,
    ...(maxBytes === undefined ? {} : { maxBytes }),
  });
  const service = createOpeningSessionService({
    repository,
    moduleCatalog,
    ...(consumer === undefined ? {} : { consumer }),
    resolveDraftSources: ({ gameId, profile, selections, signal }) =>
      resolveOpeningDraftSources({
        gameId,
        profile,
        selections,
        materialCatalog,
        signal,
      }),
    ...(idFactory === undefined ? {} : { idFactory }),
    ...(clock === undefined ? {} : { clock }),
  });
  const provider = createOpeningWorkspaceProvider({
    name: OPENING_GAME_MODE_NAME,
    title: "通用开局设定",
    version: providerVersion,
    service,
    readCard,
    isCardLinked,
  });

  let currentDispose = null;
  return Object.freeze({
    name: "flyleaf-workbench",
    providerKey: OPENING_PROVIDER_KEY,
    service,
    readCard,
    apply() {
      if (currentDispose) return currentDispose;
      const disposers = [];
      try {
        disposers.push(registerOpeningWorkspaceHostHandlers({
          ctx: { tavern },
          service,
          readCard,
          materialCatalog,
        }));
        disposers.push(registerOpeningWorkspaceProvider({ tavern, provider }));
      } catch (error) {
        for (const dispose of disposers.splice(0).reverse()) {
          try { dispose(); } catch {}
        }
        throw error;
      }
      let active = true;
      currentDispose = () => {
        if (!active) return;
        active = false;
        for (const dispose of disposers.splice(0).reverse()) dispose();
        currentDispose = null;
      };
      return currentDispose;
    },
  });
}

