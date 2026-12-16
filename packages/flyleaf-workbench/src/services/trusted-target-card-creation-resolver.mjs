import {
  compatibilitySnapshotReason,
  createProfileCompatibilityResolver,
} from "./profile-compatibility-resolver.mjs";
import {
  createHostTargetCardContextReader,
  createHostTargetCardCreationContextResolver,
} from "./dsh-target-card-context.mjs";

function resolverError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clone(value) {
  return structuredClone(value);
}

function createTrustedTargetCardResolverParts({
  tavern,
  loadProfileCatalog,
  adapterRegistry,
  clock,
} = {}) {
  if (!adapterRegistry
    || typeof adapterRegistry.resolveRegisteredAdapter !== "function") {
    throw new TypeError("Trusted target-card resolver requires an Adapter Manifest registry");
  }
  if (typeof loadProfileCatalog !== "function") {
    throw new TypeError("Trusted target-card resolver requires a package-owned Profile Catalog loader");
  }

  const readTargetCard = createHostTargetCardContextReader({ tavern });
  const resolveCompatibilityContext = createProfileCompatibilityResolver({
    loadProfileCatalog,
    resolveRegisteredAdapter: async ({ gameId, providerKey, signal }) => {
      const adapter = await adapterRegistry.resolveRegisteredAdapter({
        gameId,
        providerKey,
        signal,
      });
      if (adapter === null || adapter === undefined) return null;
      if (adapter.registered !== true || adapter.providerKey !== providerKey) {
        throw resolverError(
          "ADAPTER_REGISTRY_ENTRY_INVALID",
          "Trusted Adapter Registry returned an unregistered or mismatched Provider entry",
        );
      }
      return adapter;
    },
    ...(clock === undefined ? {} : { clock }),
  });

  const resolveCreationContext = createHostTargetCardCreationContextResolver({
    readTargetCard,
    resolveCompatibilityContext,
  });

  return { readTargetCard, resolveCompatibilityContext, resolveCreationContext };
}

/**
 * Production composition for DSH-bound target-card creation context.
 *
 * The card identity/revision always comes from DSH. Catalog data is loaded by
 * a trusted package-owned loader. Adapter capabilities are accepted only from
 * the in-memory registry populated after the corresponding DSH GameMode
 * registration succeeded.
 */
export function createTrustedHostTargetCardCreationResolver(options = {}) {
  return createTrustedTargetCardResolverParts(options).resolveCreationContext;
}

/**
 * Creates the paired callbacks used at GameMode create() and initialization
 * advance(). Both paths share the same bound-card reader, Catalog loader, and
 * registered-Adapter lookup. The advance callback additionally checks the
 * current card/Catalog/Manifest/Provider context against the immutable
 * compatibility snapshot and Profile selection persisted in Opening Session.
 */
export function createTrustedHostTargetCardResolvers(options = {}) {
  const { readTargetCard, resolveCompatibilityContext, resolveCreationContext } =
    createTrustedTargetCardResolverParts(options);

  async function resolveTargetContext({
    gameId,
    openingSession,
    signal,
  } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw resolverError("INVALID_GAME_ID", "Trusted target revalidation requires a DSH gameId");
    }
    if (!isPlainObject(openingSession)
      || openingSession.runtimeLink?.gameId !== gameId
      || !isPlainObject(openingSession.targetCard)
      || !isPlainObject(openingSession.compatibilitySnapshot)
      || !isPlainObject(openingSession.profileRef)) {
      throw resolverError(
        "TARGET_CARD_SESSION_CONTEXT_INVALID",
        "Initialization revalidation requires the current Session target, compatibility snapshot, runtime link and selected Profile",
      );
    }

    const targetCardContext = await readTargetCard({ gameId, signal });
    if (targetCardContext.targetCard.cardId !== openingSession.targetCard.cardId) {
      throw resolverError(
        "CARD_CONTEXT_CHANGED",
        "The DSH-bound target card no longer matches the Opening Session",
      );
    }
    if (targetCardContext.targetCardRevision !== openingSession.targetCardRevision) {
      throw resolverError(
        "CARD_REVISION_CHANGED",
        "The DSH-bound target card work revision changed after Profile compatibility was computed",
      );
    }

    const compatibility = await resolveCompatibilityContext({
      gameId,
      input: null,
      signal,
      targetCardContext: clone(targetCardContext),
    });

    const staleReason = compatibilitySnapshotReason(
      { valid: true, snapshot: compatibility.compatibilitySnapshot },
      openingSession.compatibilitySnapshot,
    );
    if (staleReason) {
      throw resolverError(
        staleReason,
        "Card, Catalog, Manifest or Provider compatibility context changed after the Opening Session was created",
      );
    }

    const selected = openingSession.profileRef;
    const selectedStillEligible = compatibility.eligibleProfiles.some(candidate =>
      candidate.id === selected.id && candidate.version === selected.version,
    );
    if (!selectedStillEligible) {
      throw resolverError(
        "PROFILE_NOT_SUPPORTED_BY_ADAPTER",
        "The Session's selected Profile is no longer compatible with the current Card, Catalog and registered Adapter",
      );
    }

    const profileCompatibility = compatibility.compatibilityResult?.profiles?.[selected.id];
    if (!isPlainObject(profileCompatibility)
      || profileCompatibility.available !== true
      || profileCompatibility.version !== selected.version
      || !Array.isArray(profileCompatibility.modules)
      || !Array.isArray(profileCompatibility.optional_modules)) {
      throw resolverError(
        "PROFILE_COMPATIBILITY_RESULT_INVALID",
        "Initialization revalidation requires the exact current compatible module set for the selected Profile",
      );
    }

    if (openingSession.runtimeLink.providerKey !== compatibility.runtimeLink.providerKey
      || openingSession.runtimeLink.gameModeVersion !== compatibility.runtimeLink.gameModeVersion) {
      throw resolverError(
        "COMPATIBILITY_CONTEXT_CHANGED",
        "The registered GameMode Provider identity/version changed after the Session was created",
      );
    }

    return {
      cardId: targetCardContext.targetCard.cardId,
      cardRevision: targetCardContext.targetCardRevision,
      runtime: {
        kind: targetCardContext.capabilityDeclaration.runtime.kind,
        providerKey: compatibility.runtimeLink.providerKey,
        gameModeVersion: compatibility.runtimeLink.gameModeVersion,
        adapterContract: clone(targetCardContext.capabilityDeclaration.runtime.adapterContract),
      },
      compatibilitySnapshot: clone(compatibility.compatibilitySnapshot),
      eligibleProfiles: clone(compatibility.eligibleProfiles),
      profileCompatibility: clone(profileCompatibility),
      capabilitySchemaVersion: targetCardContext.capabilityDeclaration.schemaVersion,
      profileRef: clone(selected),
      targetFingerprint: targetCardContext.targetFingerprint ?? null,
    };
  }

  return Object.freeze({
    readTargetCard,
    resolveCreationContext,
    resolveTargetContext,
  });
}
