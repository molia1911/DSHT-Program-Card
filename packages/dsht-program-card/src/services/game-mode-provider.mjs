import { createOpeningSessionGameModeCreateAdapter } from "./game-mode-create-adapter.mjs";
import { createInitializationAdvanceAdapter } from "./initialization-advance-adapter.mjs";
import {
  createInitializationReconciliationAdvanceAdapter,
} from "./initialization-reconciliation-advance-adapter.mjs";
import { createOpeningSessionGameModeAdvanceRouter } from "./game-mode-advance-router.mjs";
import { createOpeningSessionGameModeProjectAdapter } from "./game-mode-project-adapter.mjs";

const PROVIDER_NAME_PATTERN = /^[a-z][a-z0-9._-]{0,63}$/;

function requireFunction(value, name) {
  if (typeof value !== "function") {
    throw new TypeError("Opening Session GameMode Provider requires " + name);
  }
}

/**
 * Composes the three server-side GameMode callbacks but does not register them.
 *
 * The Resolver, trusted target loader, Runtime Builder, and playable-state
 * projector remain explicit injected production dependencies. This prevents a
 * registration helper from silently substituting test fixtures or exposing
 * an unfiltered internal GameMode state.
 */
export function createOpeningSessionGameModeProvider({
  name,
  title,
  version,
  lifecycleService,
  repository,
  resolveCreationContext,
  resolveTargetContext,
  resolveFrozenConfiguration,
  buildRuntimeState,
  runtimeBuilderRegistry,
  readCommittedRuntimeEntityRegistry,
  advancePlayableState,
  projectPlayableState,
} = {}) {
  if (typeof name !== "string" || !PROVIDER_NAME_PATTERN.test(name)) {
    throw new TypeError("GameMode Provider name must start with a lowercase letter and contain only a-z, 0-9, dot, underscore, or hyphen");
  }
  if (typeof title !== "string" || !title.trim()) {
    throw new TypeError("GameMode Provider title must be a non-empty string");
  }
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new TypeError("GameMode Provider version must be a positive integer");
  }
  requireFunction(resolveCreationContext, "resolveCreationContext");
  requireFunction(resolveTargetContext, "resolveTargetContext");
  requireFunction(resolveFrozenConfiguration, "resolveFrozenConfiguration");
  if (buildRuntimeState !== undefined && runtimeBuilderRegistry !== undefined) {
    throw new TypeError("Provide either buildRuntimeState or runtimeBuilderRegistry, not both");
  }
  const runtimeBuilder = buildRuntimeState ?? runtimeBuilderRegistry?.buildRuntimeState;
  requireFunction(runtimeBuilder, "buildRuntimeState or runtimeBuilderRegistry.buildRuntimeState");
  requireFunction(readCommittedRuntimeEntityRegistry, "readCommittedRuntimeEntityRegistry");
  requireFunction(advancePlayableState, "advancePlayableState");
  requireFunction(projectPlayableState, "projectPlayableState");

  const create = createOpeningSessionGameModeCreateAdapter({
    lifecycleService,
    resolveCreationContext,
  });
  const initializationAdvance = createInitializationAdvanceAdapter({
    repository,
    resolveTargetContext,
    resolveFrozenConfiguration,
    buildRuntimeState: runtimeBuilder,
  });
  const reconciliationAdvance = createInitializationReconciliationAdvanceAdapter({
    repository,
    lifecycleService,
    resolveTargetContext,
    resolveFrozenConfiguration,
    readCommittedRuntimeEntityRegistry,
  });
  const advance = createOpeningSessionGameModeAdvanceRouter({
    lifecycleService,
    initializationAdvance,
    reconciliationAdvance,
    playableAdvance: advancePlayableState,
  });
  const project = createOpeningSessionGameModeProjectAdapter({
    projectPlayableState,
  });

  return Object.freeze({
    name,
    title: title.trim(),
    version,
    create,
    advance,
    project,
  });
}

/**
 * Registers an already-constructed Provider with the official DSH host API.
 * The returned cleanup function is owned by DSH and should be allowed to run
 * when the plugin unloads.
 */
export function registerOpeningSessionGameModeProvider({
  ctx,
  provider,
  providerKey,
  manifest,
  manifestRegistry,
} = {}) {
  const tavern = ctx?.tavern;
  if (tavern?.capabilities?.gameMode !== 1) {
    const error = new Error("This DSH host does not expose GameMode Provider capability");
    error.code = "GAME_MODE_CAPABILITY_UNAVAILABLE";
    throw error;
  }
  if (typeof tavern.gameMode !== "function") {
    const error = new Error("DSH GameMode capability is present but ctx.tavern.gameMode is unavailable");
    error.code = "GAME_MODE_REGISTRATION_API_UNAVAILABLE";
    throw error;
  }
  if (!provider
    || typeof provider.name !== "string"
    || !PROVIDER_NAME_PATTERN.test(provider.name)
    || typeof provider.title !== "string"
    || !provider.title.trim()
    || !Number.isSafeInteger(provider.version)
    || provider.version < 1
    || typeof provider.create !== "function"
    || typeof provider.advance !== "function"
    || typeof provider.project !== "function") {
    throw new TypeError("A complete GameMode Provider descriptor is required");
  }

  const usesTrustedManifest = providerKey !== undefined
    || manifest !== undefined
    || manifestRegistry !== undefined;
  if (usesTrustedManifest
    && (typeof providerKey !== "string"
      || !manifest
      || !manifestRegistry
      || typeof manifestRegistry.registerAfterHostSuccess !== "function")) {
    throw new TypeError("Trusted Manifest registration requires providerKey, manifest, and manifestRegistry");
  }
  if (usesTrustedManifest
    && (!providerKey.endsWith(":" + provider.name)
      || manifest.providerKey !== providerKey
      || manifest.runtime !== "dsh-game-mode")) {
    const error = new Error("Manifest/provider identity must match the DSH GameMode registration");
    error.code = "ADAPTER_MANIFEST_PROVIDER_MISMATCH";
    throw error;
  }

  const hostDispose = tavern.gameMode({
    name: provider.name,
    title: provider.title,
    version: provider.version,
    create: provider.create,
    advance: provider.advance,
    project: provider.project,
  });
  if (typeof hostDispose !== "function") {
    if (usesTrustedManifest) {
      const error = new Error("DSH GameMode registration must return an unregister function before its Manifest can be trusted");
      error.code = "HOST_REGISTRATION_CLEANUP_REQUIRED";
      throw error;
    }
    return hostDispose;
  }
  if (!usesTrustedManifest) return hostDispose;

  let registryDispose;
  try {
    registryDispose = manifestRegistry.registerAfterHostSuccess({
      providerKey,
      providerName: provider.name,
      gameModeVersion: provider.version,
      manifest,
      hostRegistrationCleanup: hostDispose,
    });
  } catch (error) {
    hostDispose();
    throw error;
  }
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    try {
      registryDispose();
    } finally {
      hostDispose();
    }
  };
}
