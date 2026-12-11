import {
  ORDINARY_LIFE_ENTITY_IDS,
  ORDINARY_LIFE_PROFILE_REF,
} from "./constants.mjs";
import { validateOrdinaryLifeConfiguration } from "./configuration-validator.mjs";

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clone(value) {
  return structuredClone(value);
}

function timestamp(clock) {
  const value = clock();
  const milliseconds = value instanceof Date ? value.getTime() : value;
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    throw new TypeError("Ordinary Life clock must return a non-negative timestamp");
  }
  return Math.trunc(milliseconds);
}

function runtimeEntityId(localId) {
  return "ordinary-life." + localId;
}

function receiptFor({ request, resolvedConfiguration, initializedAt }) {
  return {
    schemaVersion: 1,
    phase: "playable",
    openingSessionId: request.openingSessionId,
    target: {
      cardId: resolvedConfiguration.target.cardId,
      cardRevision: resolvedConfiguration.target.cardRevision,
    },
    provider: {
      providerKey: resolvedConfiguration.target.runtime.providerKey,
      gameModeVersion: resolvedConfiguration.target.runtime.gameModeVersion,
      adapterContract: clone(
        resolvedConfiguration.target.runtime.adapterContract,
      ),
    },
    profile: clone(resolvedConfiguration.profile),
    initialization: {
      initializationRequestId: request.initializationRequestId,
      gameModeActionId: request.gameModeActionId,
      resolvedSnapshotId: request.resolvedSnapshotId,
      resolvedRevision: request.resolvedRevision,
      draftId: request.draftId,
      draftRevision: request.draftRevision,
      resolverVersion: request.resolverVersion,
      resolvedDigest: request.resolvedDigest,
    },
    enabledModules: clone(resolvedConfiguration.modules.enabled),
    entityBindings: [
      {
        localId: ORDINARY_LIFE_ENTITY_IDS.player,
        runtimeEntityId: runtimeEntityId(ORDINARY_LIFE_ENTITY_IDS.player),
        kind: "person",
      },
      {
        localId: ORDINARY_LIFE_ENTITY_IDS.relationship,
        runtimeEntityId: runtimeEntityId(ORDINARY_LIFE_ENTITY_IDS.relationship),
        kind: "person",
      },
    ],
    initializedAt,
  };
}

function buildRuntime({
  currentState,
  request,
  resolvedConfiguration,
  initializedAt,
}) {
  if (!isPlainObject(currentState)
    || currentState.openingSessionId !== request.openingSessionId
    || !isPlainObject(resolvedConfiguration)
    || resolvedConfiguration.profile?.id !== ORDINARY_LIFE_PROFILE_REF.id
    || resolvedConfiguration.profile?.version !== ORDINARY_LIFE_PROFILE_REF.version) {
    throw new TypeError("Ordinary Life Runtime Builder requires the exact Session, Request, and Profile");
  }
  const validation = validateOrdinaryLifeConfiguration({
    profileDefinition: {
      id: ORDINARY_LIFE_PROFILE_REF.id,
      version: ORDINARY_LIFE_PROFILE_REF.version,
    },
    configuration: resolvedConfiguration,
  });
  if (validation.length) {
    const error = new Error("Ordinary Life configuration is invalid");
    error.code = "ORDINARY_LIFE_CONFIGURATION_INVALID";
    error.details = validation;
    throw error;
  }

  const character = resolvedConfiguration.modules.data["character-identity"];
  const living = resolvedConfiguration.modules.data["living-situation"];
  const relationship = resolvedConfiguration.modules.data["key-relationship"];
  const playerRuntimeId = runtimeEntityId(ORDINARY_LIFE_ENTITY_IDS.player);
  const relationshipRuntimeId = runtimeEntityId(
    ORDINARY_LIFE_ENTITY_IDS.relationship,
  );
  const receipt = receiptFor({
    request,
    resolvedConfiguration,
    initializedAt,
  });

  return {
    state: {
      ...clone(currentState),
      openingSessionId: request.openingSessionId,
      lifecycle: { phase: "playable" },
      initializationReceipt: receipt,
      runtime: {
        schemaVersion: 1,
        ordinaryLife: {
          day: 1,
          slot: "morning",
          location: living.home,
          energy: living.startingEnergy,
          maxEnergy: 10,
          money: living.startingMoney,
          debt: 0,
          dailyWage: living.dailyWage,
          dailyCost: living.dailyCost,
          relationship: {
            entityId: relationshipRuntimeId,
            displayName: relationship.displayName,
            label: relationship.relationship,
            closeness: relationship.initialCloseness,
            strain: relationship.initialStrain,
            lastContactDay: 0,
          },
          lastEvent: null,
        },
        entities: {
          [ORDINARY_LIFE_ENTITY_IDS.player]: {
            id: playerRuntimeId,
            kind: "person",
            data: {
              displayName: character.displayName,
              occupation: character.occupation,
            },
          },
          [ORDINARY_LIFE_ENTITY_IDS.relationship]: {
            id: relationshipRuntimeId,
            kind: "person",
            data: {
              displayName: relationship.displayName,
              relationship: relationship.relationship,
            },
          },
        },
      },
    },
    runtimeEntityRegistry: {
      [playerRuntimeId]: {
        kind: "person",
        localId: ORDINARY_LIFE_ENTITY_IDS.player,
      },
      [relationshipRuntimeId]: {
        kind: "person",
        localId: ORDINARY_LIFE_ENTITY_IDS.relationship,
      },
    },
  };
}

export function createOrdinaryLifeRuntimeBuilder({ clock = Date.now } = {}) {
  if (typeof clock !== "function") {
    throw new TypeError("Ordinary Life Runtime Builder clock must be a function");
  }
  return async function buildOrdinaryLifeRuntimeState(args = {}) {
    args.signal?.throwIfAborted?.();
    const result = buildRuntime({
      ...args,
      initializedAt: timestamp(clock),
    });
    args.signal?.throwIfAborted?.();
    return result;
  };
}

export async function readOrdinaryLifeCommittedRuntimeEntityRegistry({
  gameModeState,
} = {}) {
  if (!isPlainObject(gameModeState)
    || gameModeState.lifecycle?.phase !== "playable"
    || gameModeState.initializationReceipt?.profile?.id !== ORDINARY_LIFE_PROFILE_REF.id
    || gameModeState.initializationReceipt?.profile?.version !== ORDINARY_LIFE_PROFILE_REF.version
    || !isPlainObject(gameModeState.runtime)
    || !isPlainObject(gameModeState.runtime.entities)) {
    throw new TypeError("Committed Ordinary Life state is incomplete");
  }

  const bindings = gameModeState.initializationReceipt.entityBindings;
  if (!Array.isArray(bindings) || bindings.length !== 2) {
    throw new TypeError("Committed Ordinary Life Receipt requires two entity bindings");
  }
  const registry = {};
  for (const binding of bindings) {
    const entity = gameModeState.runtime.entities[binding.localId];
    if (!isPlainObject(entity)
      || entity.id !== binding.runtimeEntityId
      || entity.kind !== binding.kind
      || !isPlainObject(entity.data)) {
      throw new TypeError("Committed Ordinary Life entity binding does not match runtime state");
    }
    registry[binding.runtimeEntityId] = {
      kind: binding.kind,
      localId: binding.localId,
    };
  }
  return registry;
}
