import { OPENING_CORE_MODULE_CATALOG } from "./opening/module-catalog.mjs";
import { createOpeningSetupGate } from "./services/opening-setup-gate.mjs";
import { createDeclarativeOpeningRuntime } from "./opening/runtime.mjs";
import { FLYLEAF_WORKBENCH_PACKAGE_NAME } from "./package-identity.mjs";

export const DECLARATIVE_OPENING_INJECT = Object.freeze(["tavern"]);

export function createDeclarativeOpeningPluginDefinition({
  runtimeOptions = {},
  moduleCatalog = OPENING_CORE_MODULE_CATALOG,
  idFactory,
  clock,
  engineAdapterRegistry = null,
  engineAdapters = [],
  targetCapabilityRegistry = null,
  sandboxModeAvailable = false,
} = {}) {
  if (!runtimeOptions || typeof runtimeOptions !== "object" || Array.isArray(runtimeOptions)) {
    throw new TypeError("Declarative opening runtimeOptions must be an object");
  }
  if (runtimeOptions.openingSetupEnabled !== undefined
    && typeof runtimeOptions.openingSetupEnabled !== "boolean") {
    throw new TypeError("openingSetupEnabled must be a boolean");
  }
  if (typeof sandboxModeAvailable !== "boolean") {
    throw new TypeError("sandboxModeAvailable must be a boolean");
  }

  return Object.freeze({
    name: FLYLEAF_WORKBENCH_PACKAGE_NAME,
    inject: DECLARATIVE_OPENING_INJECT,
    async apply(ctx, config) {
      if (config?.openingSetupEnabled !== undefined
        && typeof config.openingSetupEnabled !== "boolean") {
        throw new TypeError("openingSetupEnabled must be a boolean");
      }
      const defaultEnabled = runtimeOptions.openingSetupEnabled
        ?? config?.openingSetupEnabled
        ?? false;
      let runtime = null;
      const gate = createOpeningSetupGate({
        tavern: ctx?.tavern,
        pluginName: FLYLEAF_WORKBENCH_PACKAGE_NAME,
        defaultEnabled,
        cardDeclarationSchemaVersion: 2,
        engineAdapterRegistry,
        engineAdapters,
        targetCapabilityRegistry,
        sandboxModeAvailable,
        logger: ctx?.logger,
        startFeature({ isCardLinked, repository } = {}) {
          runtime ??= createDeclarativeOpeningRuntime({
            tavern: ctx?.tavern,
            moduleCatalog,
            isCardLinked,
            repository,
            ...(idFactory === undefined ? {} : { idFactory }),
            ...(clock === undefined ? {} : { clock }),
          });
          return runtime.apply();
        },
      });
      return gate.apply(ctx);
    },
  });
}

