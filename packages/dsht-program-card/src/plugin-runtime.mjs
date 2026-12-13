import { createV3ServerPlugin } from "./server-plugin.mjs";
import { createAdapterCapabilityRegistry } from "./services/adapter-capability-registry.mjs";
import { createOpeningSessionLifecycleService } from "./services/opening-session-lifecycle-service.mjs";
import {
  createDSHOpeningMaterialCatalogReader,
} from "./services/opening-material-catalog.mjs";
import { createPackageOwnedProfileCatalogLoader } from "./services/profile-catalog-loader.mjs";
import { createProfileRuntimeBuilderRegistry } from "./services/profile-runtime-builder-registry.mjs";
import {
  createOpeningSessionInitializationPreparation,
} from "./services/opening-session-initialization-preparation.mjs";
import {
  createResolvedOpeningConfigurationBuilder,
} from "./services/resolved-opening-configuration-builder.mjs";
import {
  createResolvedOpeningConfigurationResolver,
} from "./services/resolved-opening-configuration-resolver.mjs";
import { createOpeningSetupGate } from "./services/opening-setup-gate.mjs";
import { createTrustedDSHTargetCardResolvers } from "./services/trusted-target-card-creation-resolver.mjs";
import { createOpeningSessionRepository } from "./storage/opening-session-repository.mjs";
import { DSHT_PROGRAM_CARD_PACKAGE_NAME } from "./package-identity.mjs";

export { DSHT_PROGRAM_CARD_PACKAGE_NAME } from "./package-identity.mjs";
export const V3_PLUGIN_INJECT = Object.freeze(["tavern"]);

export function resolveOpeningSetupEnabled({
  runtimeOptions = {},
  config,
  defaultEnabled = false,
} = {}) {
  if (!runtimeOptions || typeof runtimeOptions !== "object" || Array.isArray(runtimeOptions)) {
    throw new TypeError("V3 plugin runtimeOptions must be an object");
  }
  if (runtimeOptions.openingSetupEnabled !== undefined
    && typeof runtimeOptions.openingSetupEnabled !== "boolean") {
    throw new TypeError("openingSetupEnabled must be a boolean");
  }
  if (config !== undefined
    && (!config || typeof config !== "object" || Array.isArray(config))) {
    throw new TypeError("Program Card plugin config must be an object");
  }
  if (config?.openingSetupEnabled !== undefined
    && typeof config.openingSetupEnabled !== "boolean") {
    throw new TypeError("openingSetupEnabled must be a boolean");
  }
  if (runtimeOptions.openingSetupEnabled !== undefined) {
    return runtimeOptions.openingSetupEnabled;
  }
  if (config?.openingSetupEnabled !== undefined) {
    return config.openingSetupEnabled;
  }
  return defaultEnabled === true;
}

function runtimeError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function requireFunction(value, name) {
  if (typeof value !== "function") {
    throw runtimeError(
      "PLUGIN_RUNTIME_DEPENDENCY_MISSING",
      "V3 runtime assembly requires " + name,
    );
  }
}

function profileKey(profile) {
  return JSON.stringify([profile.id, profile.version]);
}

function validateRuntimeBuilders({ profileCatalog, profileRuntimeBuilders }) {
  if (!Array.isArray(profileRuntimeBuilders) || profileRuntimeBuilders.length === 0) {
    throw runtimeError(
      "PROFILE_RUNTIME_BUILDERS_REQUIRED",
      "V3 runtime assembly requires one trusted Runtime Builder for every Catalog Profile",
    );
  }

  const catalogProfiles = new Map();
  for (const profile of profileCatalog.profiles) {
    const ref = { id: profile.id, version: profile.version };
    catalogProfiles.set(profileKey(ref), ref);
  }

  const builders = new Map();
  for (const registration of profileRuntimeBuilders) {
    if (!registration
      || typeof registration !== "object"
      || Array.isArray(registration)
      || !registration.profileRef
      || typeof registration.profileRef.id !== "string"
      || !/^[a-z][a-z0-9._-]{0,63}$/.test(registration.profileRef.id)
      || typeof registration.profileRef.version !== "string"
      || !registration.profileRef.version.trim()
      || typeof registration.buildRuntimeState !== "function"
      || typeof registration.readCommittedRuntimeEntityRegistry !== "function") {
      throw runtimeError(
        "PROFILE_RUNTIME_BUILDER_INVALID",
        "Each Runtime Builder registration requires an exact Profile reference, buildRuntimeState, and readCommittedRuntimeEntityRegistry functions",
      );
    }
    const key = profileKey(registration.profileRef);
    if (!catalogProfiles.has(key)) {
      throw runtimeError(
        "PROFILE_RUNTIME_BUILDER_NOT_IN_CATALOG",
        "Runtime Builders must target exact Profiles in the package-owned Catalog",
      );
    }
    if (builders.has(key)) {
      throw runtimeError(
        "PROFILE_RUNTIME_BUILDER_DUPLICATE",
        "V3 runtime assembly accepts only one Runtime Builder per exact Profile version",
      );
    }
    builders.set(key, structuredClone(registration.profileRef));
  }

  const missing = [...catalogProfiles.entries()]
    .filter(([key]) => !builders.has(key))
    .map(([, ref]) => ref);
  if (missing.length) {
    const error = runtimeError(
      "PROFILE_RUNTIME_BUILDER_INCOMPLETE",
      "Every package-owned Catalog Profile requires a trusted Runtime Builder",
    );
    error.profiles = missing;
    throw error;
  }
}

/**
 * Composes every reusable server component around package-owned Profile data.
 *
 * Production-specific Profile Catalog data, field validators, Runtime
 * Builders, and the playable projector remain explicit trusted inputs. This
 * layer never imports the test Profile definitions used by the Node suite.
 */
export function createV3PluginRuntime({
  tavern,
  gameModeName,
  gameModeTitle,
  gameModeVersion,
  providerKey,
  manifest,
  profileCatalog,
  profileRuntimeBuilders,
  validateProfileConfiguration,
  advancePlayableState,
  projectPlayableState,
  projectClientState,
  isOpeningSetupCardLinked,
  repository: providedRepository,
  maxBytes,
  idFactory,
  clock,
} = {}) {
  if (!profileCatalog || typeof profileCatalog !== "object" || !Array.isArray(profileCatalog.profiles)) {
    throw runtimeError(
      "PROFILE_CATALOG_REQUIRED",
      "V3 runtime assembly requires the package-owned Profile Catalog",
    );
  }
  requireFunction(validateProfileConfiguration, "validateProfileConfiguration");
  requireFunction(advancePlayableState, "advancePlayableState");
  requireFunction(projectPlayableState, "projectPlayableState");
  if (isOpeningSetupCardLinked !== undefined) {
    requireFunction(isOpeningSetupCardLinked, "isOpeningSetupCardLinked");
  }
  validateRuntimeBuilders({ profileCatalog, profileRuntimeBuilders });

  const loadProfileCatalog = createPackageOwnedProfileCatalogLoader({ catalog: profileCatalog });
  const adapterRegistry = createAdapterCapabilityRegistry();
  const runtimeBuilderRegistry = createProfileRuntimeBuilderRegistry();
  let currentDispose = null;

  function apply() {
    if (currentDispose) return currentDispose;

    const builderDisposers = [];
    try {
      for (const registration of profileRuntimeBuilders) {
        builderDisposers.push(runtimeBuilderRegistry.register(registration));
      }

      const repository = providedRepository ?? createOpeningSessionRepository({
        tavern,
        ...(maxBytes === undefined ? {} : { maxBytes }),
      });
      const lifecycleService = createOpeningSessionLifecycleService({
        repository,
        ...(idFactory === undefined ? {} : { idFactory }),
        ...(clock === undefined ? {} : { clock }),
      });
      const targetResolvers = createTrustedDSHTargetCardResolvers({
        tavern,
        loadProfileCatalog,
        adapterRegistry,
        ...(clock === undefined ? {} : { clock }),
      });
      const materialCatalogReader =
        typeof tavern.listWorldbooks === "function"
        && typeof tavern.readWorldbook === "function"
        && typeof tavern.cardRevision === "function"
          ? createDSHOpeningMaterialCatalogReader({
              tavern,
              readTargetCard: targetResolvers.readTargetCard,
            })
          : undefined;
      const resolveCreationContext = isOpeningSetupCardLinked === undefined
        ? targetResolvers.resolveCreationContext
        : async input => {
            const context = await targetResolvers.resolveCreationContext(input);
            if (!isOpeningSetupCardLinked(context?.targetCard?.cardId)) {
              throw runtimeError(
                "OPENING_SETUP_CARD_NOT_LINKED",
                "This card is not linked to the opening setup feature in DSH settings",
              );
            }
            return context;
          };
      const buildConfiguration =
        createResolvedOpeningConfigurationBuilder();
      const resolveFrozenConfiguration = createResolvedOpeningConfigurationResolver({
        loadProfileCatalog,
        buildConfiguration,
        validateProfileConfiguration,
      });
      const preparation = createOpeningSessionInitializationPreparation({
        repository,
        lifecycleService,
        materialCatalogReader,
        resolveTargetContext: targetResolvers.resolveTargetContext,
        loadProfileCatalog,
        buildConfiguration,
        validateProfileConfiguration,
        ...(idFactory === undefined ? {} : { idFactory }),
        ...(clock === undefined ? {} : { clock }),
      });
      const serverPlugin = createV3ServerPlugin({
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
        resolveTargetContext: targetResolvers.resolveTargetContext,
        resolveFrozenConfiguration,
        prepareInitialization: preparation.prepare,
        runtimeBuilderRegistry,
        advancePlayableState,
        projectPlayableState,
        projectClientState,
        adapterRegistry,
      });
      const disposeHost = serverPlugin.apply();
      let active = true;
      currentDispose = function dispose() {
        if (!active) return;
        active = false;
        try {
          disposeHost();
        } finally {
          for (const dispose of builderDisposers.splice(0).reverse()) dispose();
          currentDispose = null;
        }
      };
      return currentDispose;
    } catch (error) {
      for (const dispose of builderDisposers.splice(0).reverse()) dispose();
      throw error;
    }
  }

  return Object.freeze({
    name: DSHT_PROGRAM_CARD_PACKAGE_NAME,
    apply,
  });
}

/**
 * Produces the DSH plugin definition once approved production Profile data is
 * supplied. The future package index only needs to import this factory and
 * pass its package-owned runtime options.
 */
export function createV3PluginDefinition(runtimeOptions = {}) {
  if (!runtimeOptions || typeof runtimeOptions !== "object" || Array.isArray(runtimeOptions)) {
    throw new TypeError("V3 plugin runtimeOptions must be an object");
  }
  const {
    openingSetupEnabled,
    targetCapabilityRegistry,
    sandboxModeAvailable = false,
    ...definitionOptions
  } = runtimeOptions;
  if (typeof openingSetupEnabled !== "boolean") {
    if (openingSetupEnabled !== undefined) {
      throw new TypeError("openingSetupEnabled must be a boolean");
    }
  }
  if (typeof sandboxModeAvailable !== "boolean") {
    throw new TypeError("sandboxModeAvailable must be a boolean");
  }

  return Object.freeze({
    name: DSHT_PROGRAM_CARD_PACKAGE_NAME,
    inject: V3_PLUGIN_INJECT,
    async apply(ctx, config) {
      const defaultEnabled = resolveOpeningSetupEnabled({
        runtimeOptions: { openingSetupEnabled },
        config,
      });
      let runtime;
      const gate = createOpeningSetupGate({
        tavern: ctx?.tavern,
        pluginName: DSHT_PROGRAM_CARD_PACKAGE_NAME,
        defaultEnabled,
        targetCapabilityRegistry,
        sandboxModeAvailable,
        logger: ctx?.logger,
        startFeature({ isCardLinked, repository } = {}) {
          runtime ??= createV3PluginRuntime({
            ...definitionOptions,
            tavern: ctx?.tavern,
            isOpeningSetupCardLinked: isCardLinked,
            repository,
          });
          return runtime.apply();
        },
      });
      return gate.apply(ctx);
    },
  });
}
