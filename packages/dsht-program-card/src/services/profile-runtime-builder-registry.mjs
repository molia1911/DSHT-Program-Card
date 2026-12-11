function registryError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function profileKey(profile) {
  if (!isPlainObject(profile)
    || typeof profile.id !== "string" || !/^[a-z][a-z0-9._-]{0,63}$/.test(profile.id)
    || typeof profile.version !== "string" || !profile.version.trim()) {
    throw registryError("RUNTIME_PROFILE_REF_INVALID", "Runtime Builder dispatch requires an exact Profile ID and version");
  }
  return JSON.stringify([profile.id, profile.version]);
}

function trustedProfileRef(context) {
  const profile = context?.profileRef;
  if (!isPlainObject(profile)
    || typeof profile.id !== "string"
    || typeof profile.version !== "string") return null;
  return JSON.stringify([profile.id, profile.version]);
}

function assertBuilderResultMatchesProfile({ result, configuration, profile, request, currentState, trustedProfile }) {
  const state = result.state;
  const runtime = state.runtime;
  const runtimeEntityRegistry = result.runtimeEntityRegistry;
  const session = configuration.openingSession;
  const receiptProfile = state.initializationReceipt?.profile;
  if (!isPlainObject(state.initializationReceipt)
    || state.initializationReceipt.openingSessionId !== request.openingSessionId
    || state.openingSessionId !== request.openingSessionId
    || session?.openingSessionId !== request.openingSessionId
    || !isPlainObject(receiptProfile)
    || receiptProfile.id !== profile.id
    || receiptProfile.version !== profile.version
    || (currentState.runtime !== undefined
      && (!isPlainObject(currentState.runtime)
        || !isPlainObject(currentState.runtime.entities)))
    || currentState.openingSessionId !== request.openingSessionId
    || trustedProfile !== JSON.stringify([profile.id, profile.version])
    || (runtime !== undefined && (!isPlainObject(runtime) || !isPlainObject(runtime.entities)))
    || !Object.keys(runtimeEntityRegistry).every(id => isPlainObject(runtimeEntityRegistry[id]))) {
    throw registryError(
      "RUNTIME_BUILDER_PROFILE_BINDING_INVALID",
      "Runtime Builder output must bind the exact Session, Request, Profile, and runtime entity registry",
    );
  }
}

/**
 * Exact-version dispatch for Profile-owned runtime builders.
 * The registry does not interpret Profile payloads or create runtime entities;
 * each trusted Profile builder owns that mapping and returns the standard
 * { state, runtimeEntityRegistry } result consumed by Initialization Advance.
 */
export function createProfileRuntimeBuilderRegistry() {
  const builders = new Map();

  function register({
    profileRef,
    buildRuntimeState,
    readCommittedRuntimeEntityRegistry,
  } = {}) {
    const key = profileKey(profileRef);
    const expectedProfile = structuredClone(profileRef);
    if (typeof buildRuntimeState !== "function") {
      throw new TypeError("Profile Runtime Builder registration requires buildRuntimeState");
    }
    if (readCommittedRuntimeEntityRegistry !== undefined
      && typeof readCommittedRuntimeEntityRegistry !== "function") {
      throw new TypeError("Profile Runtime Builder readCommittedRuntimeEntityRegistry must be a function when provided");
    }
    if (builders.has(key)) {
      throw registryError("RUNTIME_PROFILE_BUILDER_ALREADY_REGISTERED", "A Runtime Builder is already registered for this exact Profile version");
    }
    const registration = Object.freeze({
      profileRef: expectedProfile,
      buildRuntimeState,
      readCommittedRuntimeEntityRegistry,
    });
    builders.set(key, registration);
    let active = true;
    return function unregister() {
      if (!active) return false;
      active = false;
      if (builders.get(key) !== registration) return false;
      return builders.delete(key);
    };
  }

  async function buildRuntimeState(input = {}) {
    const configuration = input.resolvedConfiguration;
    const key = profileKey(configuration?.profile);
    const profile = structuredClone(configuration.profile);
    const registration = builders.get(key);
    if (!registration) {
      throw registryError("RUNTIME_PROFILE_BUILDER_NOT_REGISTERED", "No Runtime Builder is registered for the exact resolved Profile version");
    }
    input.signal?.throwIfAborted?.();
    if (typeof input.gameId !== "string" || !input.gameId.trim()
      || !isPlainObject(input.request)
      || !isPlainObject(input.currentState)
      || !isPlainObject(configuration)
      || !isPlainObject(input.trustedTargetContext)) {
      throw registryError("RUNTIME_BUILDER_INPUT_INVALID", "Runtime Builder dispatch requires gameId, Request, current state, resolved configuration, and trusted target context");
    }
    if (key !== profileKey(profile) || key !== profileKey(registration.profileRef)) {
      throw registryError("RUNTIME_BUILDER_PROFILE_BINDING_INVALID", "Runtime Builder registration must match the exact resolved Profile version");
    }
    const openingSession = structuredClone(configuration.openingSession);
    const currentState = structuredClone(input.currentState);
    const trustedProfile = trustedProfileRef(input.trustedTargetContext);
    const request = structuredClone(input.request);
    if (trustedProfile !== profileKey(profile)) {
      throw registryError("RUNTIME_BUILDER_PROFILE_BINDING_INVALID", "Trusted target context must bind the exact resolved Profile version");
    }
    const result = await registration.buildRuntimeState({
      ...input,
      request: structuredClone(request),
      currentState: structuredClone(currentState),
      resolvedConfiguration: structuredClone(configuration),
      trustedTargetContext: {
        ...structuredClone(input.trustedTargetContext),
        profileRef: structuredClone(profile),
      },
    });
    input.signal?.throwIfAborted?.();
    if (!isPlainObject(result)
      || !isPlainObject(result.state)
      || !isPlainObject(result.runtimeEntityRegistry)) {
      throw registryError("RUNTIME_STATE_BUILD_INVALID", "Profile Runtime Builder must return candidate state and runtimeEntityRegistry objects");
    }
    const receipt = result.state.initializationReceipt;
    const initialized = receipt?.initialization;
    if (initialized?.initializationRequestId !== request.initializationRequestId
      || initialized?.gameModeActionId !== request.gameModeActionId
      || initialized?.resolvedDigest !== request.resolvedDigest
      || initialized?.draftId !== request.draftId
      || initialized?.draftRevision !== request.draftRevision) {
      throw registryError("RUNTIME_BUILDER_PROFILE_BINDING_INVALID", "Runtime Builder output must bind the exact Request");
    }
    assertBuilderResultMatchesProfile({
      result,
      configuration: { openingSession },
      profile,
      request,
      currentState,
      trustedProfile,
    });
    return structuredClone(result);
  }

  async function readCommittedRuntimeEntityRegistry(input = {}) {
    const configuration = input.resolvedConfiguration;
    const key = profileKey(configuration?.profile);
    const profile = structuredClone(configuration.profile);
    const registration = builders.get(key);
    if (!registration) {
      throw registryError("RUNTIME_PROFILE_BUILDER_NOT_REGISTERED", "No Runtime Builder is registered for the exact resolved Profile version");
    }
    if (typeof registration.readCommittedRuntimeEntityRegistry !== "function") {
      throw registryError(
        "RUNTIME_ENTITY_READER_NOT_REGISTERED",
        "The exact Profile Runtime Builder does not expose a committed runtime entity reader",
      );
    }
    input.signal?.throwIfAborted?.();
    if (typeof input.gameId !== "string" || !input.gameId.trim()
      || !isPlainObject(input.request)
      || !isPlainObject(input.gameModeState)
      || !isPlainObject(configuration)
      || !isPlainObject(input.trustedTargetContext)) {
      throw registryError(
        "RUNTIME_ENTITY_READER_INPUT_INVALID",
        "Runtime entity reader dispatch requires gameId, Request, committed GameMode state, resolved configuration, and trusted target context",
      );
    }
    const currentState = structuredClone(input.gameModeState);
    const request = structuredClone(input.request);
    const resolvedConfiguration = structuredClone(configuration);
    const trustedTargetContext = structuredClone(input.trustedTargetContext);
    if (trustedProfileRef(trustedTargetContext) !== profileKey(profile)) {
      throw registryError(
        "RUNTIME_ENTITY_READER_PROFILE_BINDING_INVALID",
        "Trusted target context must bind the exact Profile being reconciled",
      );
    }

    const registry = await registration.readCommittedRuntimeEntityRegistry({
      ...input,
      request,
      gameModeState: currentState,
      resolvedConfiguration,
      trustedTargetContext: {
        ...trustedTargetContext,
        profileRef: structuredClone(profile),
      },
    });
    input.signal?.throwIfAborted?.();
    if (!isPlainObject(registry)
      || !Object.values(registry).every(entry => isPlainObject(entry))) {
      throw registryError(
        "RUNTIME_ENTITY_READER_OUTPUT_INVALID",
        "Committed runtime entity reader must return a plain object whose entries are objects",
      );
    }
    return structuredClone(registry);
  }

  function list() {
    return [...builders.values()]
      .map(({ profileRef }) => structuredClone(profileRef))
      .sort((left, right) => left.id.localeCompare(right.id) || left.version.localeCompare(right.version));
  }

  return Object.freeze({
    register,
    buildRuntimeState,
    readCommittedRuntimeEntityRegistry,
    list,
  });
}
