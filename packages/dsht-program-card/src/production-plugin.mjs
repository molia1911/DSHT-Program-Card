import {
  DSHT_PROGRAM_CARD_PACKAGE_NAME,
  V3_PLUGIN_INJECT,
  createV3PluginRuntime,
  resolveOpeningSetupEnabled,
} from "./plugin-runtime.mjs";
import { createOpeningSetupGate } from "./services/opening-setup-gate.mjs";
import { createRuntimeProfilePackOptions } from "./runtime-profile-pack.mjs";

function definitionError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

/**
 * Builds the package-level DSH plugin definition from one validated Runtime
 * Profile Pack. Pack validation is deferred until apply so a missing or
 * malformed production pack is reported through DSH's isolated plugin guard
 * instead of breaking unrelated plugins during module discovery.
 */
export function createProgramCardPluginDefinition({
  profilePack,
  createProfilePack,
  runtimeOptions = {},
  packageName = DSHT_PROGRAM_CARD_PACKAGE_NAME,
  engineAdapterRegistry = null,
  engineAdapters = [],
  targetCapabilityRegistry = null,
  sandboxModeAvailable = false,
} = {}) {
  if (!runtimeOptions || typeof runtimeOptions !== "object" || Array.isArray(runtimeOptions)) {
    throw new TypeError("Program Card plugin runtimeOptions must be an object");
  }
  if (runtimeOptions.openingSetupEnabled !== undefined
    && typeof runtimeOptions.openingSetupEnabled !== "boolean") {
    throw new TypeError("openingSetupEnabled must be a boolean");
  }
  if (profilePack !== undefined && createProfilePack !== undefined) {
    throw new TypeError("Provide either profilePack or createProfilePack, not both");
  }
  if (createProfilePack !== undefined && typeof createProfilePack !== "function") {
    throw new TypeError("createProfilePack must be a function when supplied");
  }
  if (typeof sandboxModeAvailable !== "boolean") {
    throw new TypeError("sandboxModeAvailable must be a boolean");
  }

  return Object.freeze({
    name: DSHT_PROGRAM_CARD_PACKAGE_NAME,
    inject: V3_PLUGIN_INJECT,
    async apply(ctx, config) {
      try {
        const defaultEnabled = resolveOpeningSetupEnabled({ runtimeOptions, config });
        let runtime;
        let runtimeStart = null;
        const gate = createOpeningSetupGate({
          tavern: ctx?.tavern,
          pluginName: DSHT_PROGRAM_CARD_PACKAGE_NAME,
          defaultEnabled,
          engineAdapterRegistry,
          engineAdapters,
          targetCapabilityRegistry,
          sandboxModeAvailable,
          logger: ctx?.logger,
          startFeature({ isCardLinked, repository } = {}) {
            if (runtime) return runtime.apply();
            if (runtimeStart) return runtimeStart;
            runtimeStart = Promise.resolve()
              .then(() => createProfilePack
                ? createProfilePack({
                    ctx,
                    packageName,
                    runtimeOptions: { ...runtimeOptions },
                  })
                : profilePack)
              .then(pack => {
                const packOptions = createRuntimeProfilePackOptions({
                  packageName,
                  pack,
                });
                runtime = createV3PluginRuntime({
                  ...packOptions,
                  ...runtimeOptions,
                  tavern: ctx?.tavern,
                  isOpeningSetupCardLinked: isCardLinked,
                  repository,
                });
                return runtime.apply();
              })
              .finally(() => {
                runtimeStart = null;
              });
            return runtimeStart;
          },
        });
        return await gate.apply(ctx);
      } catch (cause) {
        if (cause?.code) throw cause;
        throw definitionError(
          "PROGRAM_CARD_PLUGIN_APPLY_FAILED",
          "Program Card production plugin could not start"
            + (cause?.message ? ": " + cause.message : ""),
          cause,
        );
      }
    },
  });
}
