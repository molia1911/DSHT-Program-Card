import { createAdapterCapabilityRegistry } from "./services/adapter-capability-registry.mjs";
import {
  createOpeningSessionGameModeProvider,
  registerOpeningSessionGameModeProvider,
} from "./services/game-mode-provider.mjs";
import { registerOpeningSessionHostHandlers } from "./services/opening-session-host-handlers.mjs";
import { DSHT_PROGRAM_CARD_PACKAGE_NAME } from "./package-identity.mjs";

function assemblyError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function requireFunction(value, name) {
  if (typeof value !== "function") {
    throw assemblyError("PLUGIN_DEPENDENCY_MISSING", "Server assembly requires " + name);
  }
}

function requireObject(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw assemblyError("PLUGIN_DEPENDENCY_MISSING", "Server assembly requires " + name);
  }
}

export function createV3ServerPlugin({
  gameModeName,
  gameModeTitle,
  gameModeVersion,
  providerKey,
  manifest,
  tavern,
  repository,
  lifecycleService,
  materialCatalogReader,
  resolveCreationContext,
  resolveTargetContext,
  resolveFrozenConfiguration,
  prepareInitialization,
  runtimeBuilderRegistry,
  advancePlayableState,
  projectPlayableState,
  adapterRegistry = createAdapterCapabilityRegistry(),
  projectClientState,
} = {}) {
  if (typeof gameModeName !== "string" || !/^[a-z][a-z0-9._-]{0,63}$/.test(gameModeName)) {
    throw assemblyError("GAME_MODE_NAME_INVALID", "Server assembly requires a valid GameMode name");
  }
  if (typeof gameModeTitle !== "string" || !gameModeTitle.trim()) {
    throw assemblyError("GAME_MODE_TITLE_INVALID", "Server assembly requires a non-empty GameMode title");
  }
  if (!Number.isSafeInteger(gameModeVersion) || gameModeVersion < 1) {
    throw assemblyError("GAME_MODE_VERSION_INVALID", "Server assembly requires a positive GameMode version");
  }
  if (typeof providerKey !== "string" || !providerKey.endsWith(":" + gameModeName)) {
    throw assemblyError(
      "PROVIDER_KEY_GAME_MODE_MISMATCH",
      "The trusted Provider key must match the registered GameMode name",
    );
  }
  requireObject(manifest, "manifest");
  if (manifest.providerKey !== providerKey || manifest.runtime !== "dsh-game-mode") {
    throw assemblyError("ADAPTER_MANIFEST_PROVIDER_MISMATCH", "Manifest identity must match the trusted Provider key");
  }
  requireObject(tavern, "ctx.tavern");
  requireObject(repository, "repository");
  requireObject(lifecycleService, "lifecycleService");
  requireFunction(resolveCreationContext, "resolveCreationContext");
  requireFunction(resolveTargetContext, "resolveTargetContext");
  requireFunction(resolveFrozenConfiguration, "resolveFrozenConfiguration");
  requireFunction(prepareInitialization, "prepareInitialization");
  requireObject(runtimeBuilderRegistry, "runtimeBuilderRegistry");
  requireFunction(runtimeBuilderRegistry.buildRuntimeState, "runtimeBuilderRegistry.buildRuntimeState");
  requireFunction(
    runtimeBuilderRegistry.readCommittedRuntimeEntityRegistry,
    "runtimeBuilderRegistry.readCommittedRuntimeEntityRegistry",
  );
  requireFunction(advancePlayableState, "advancePlayableState");
  requireFunction(projectPlayableState, "projectPlayableState");
  requireObject(adapterRegistry, "adapterRegistry");
  requireFunction(adapterRegistry.registerAfterHostSuccess, "adapterRegistry.registerAfterHostSuccess");

  const provider = createOpeningSessionGameModeProvider({
    name: gameModeName,
    title: gameModeTitle,
    version: gameModeVersion,
    repository,
    lifecycleService,
    resolveCreationContext,
    resolveTargetContext,
    resolveFrozenConfiguration,
    runtimeBuilderRegistry,
    readCommittedRuntimeEntityRegistry: runtimeBuilderRegistry.readCommittedRuntimeEntityRegistry,
    advancePlayableState,
    projectPlayableState,
  });

  return Object.freeze({
    name: DSHT_PROGRAM_CARD_PACKAGE_NAME,
    apply() {
      const disposed = [];
      try {
        disposed.push(registerOpeningSessionHostHandlers({
          ctx: { tavern },
          lifecycleService,
          materialCatalogReader,
          prepareInitialization,
          projectClientState,
        }));
        disposed.push(registerOpeningSessionGameModeProvider({
          ctx: { tavern },
          provider,
          providerKey,
          manifest,
          manifestRegistry: adapterRegistry,
        }));
      } catch (error) {
        for (const dispose of disposed.splice(0).reverse()) dispose();
        throw error;
      }
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        for (const dispose of disposed.splice(0).reverse()) dispose();
      };
    },
  });
}
