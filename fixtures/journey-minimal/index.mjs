import {
  createProgramCardPluginDefinition,
} from "../../packages/dsht-program-card/src/production-plugin.mjs";
import {
  JOURNEY_MINIMAL_MODULE,
  JOURNEY_MINIMAL_PROFILE_REF,
  createJourneyMinimalProfileRegistration,
} from "./journey-minimal-profile.mjs";
import {
  createJourneyNarrativeContextReader,
} from "./journey-narrative-context.mjs";

export const FIXTURE_GAME_MODE_NAME = "journey-fixture";
export const FIXTURE_PROVIDER_KEY = "fixture-owner:" + FIXTURE_GAME_MODE_NAME;
export const FIXTURE_PROFILE_REF = Object.freeze({
  id: "fixture-profile",
  version: "1.0.0",
});
export {
  JOURNEY_MINIMAL_MODULE,
  JOURNEY_MINIMAL_PROFILE_REF,
};

const FIXTURE_MODULE = "fixture-opening-state";
const FIXTURE_RUNTIME_ENTITY_ID = "journey-fixture-player";

function fixtureProfileCatalog() {
  return {
    schemaVersion: 1,
    catalogId: "dsht.profile-catalog",
    catalogVersion: "1.0.0",
    profiles: [
      {
        id: FIXTURE_PROFILE_REF.id,
        version: FIXTURE_PROFILE_REF.version,
        requiredModules: [FIXTURE_MODULE],
        optionalModules: [],
        initialization: {
          contractId: "dsht.opening-config",
          contractVersion: 1,
        },
      },
      {
        ...JOURNEY_MINIMAL_PROFILE_REF,
        requiredModules: [JOURNEY_MINIMAL_MODULE],
        optionalModules: [],
        initialization: {
          contractId: "dsht.opening-config",
          contractVersion: 1,
        },
      },
    ],
  };
}

function fixtureManifest() {
  return {
    schemaVersion: 1,
    manifestId: "dsht.adapter-capabilities",
    manifestVersion: "1.0.0",
    runtime: "dsh-game-mode",
    providerKey: FIXTURE_PROVIDER_KEY,
    adapterContract: {
      id: "dsht.runtime-adapter",
      version: 1,
    },
    profiles: [
      {
        id: FIXTURE_PROFILE_REF.id,
        version: FIXTURE_PROFILE_REF.version,
        initialization: {
          contractId: "dsht.opening-config",
          contractVersion: 1,
        },
        modules: [FIXTURE_MODULE],
      },
      {
        ...JOURNEY_MINIMAL_PROFILE_REF,
        initialization: {
          contractId: "dsht.opening-config",
          contractVersion: 1,
        },
        modules: [JOURNEY_MINIMAL_MODULE],
      },
    ],
  };
}

function receiptFor({ request, resolvedConfiguration }) {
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
      adapterContract: structuredClone(
        resolvedConfiguration.target.runtime.adapterContract,
      ),
    },
    profile: structuredClone(resolvedConfiguration.profile),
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
    enabledModules: structuredClone(resolvedConfiguration.modules.enabled),
    entityBindings: [{
      localId: "player-character",
      runtimeEntityId: FIXTURE_RUNTIME_ENTITY_ID,
      kind: "person",
    }],
    initializedAt: 1,
  };
}

function committedEntityRegistry(gameModeState) {
  const binding = gameModeState.initializationReceipt?.entityBindings?.find(
    candidate => candidate.localId === "player-character",
  );
  const entity = gameModeState.runtime?.entities?.["player-character"];
  if (!binding
    || !entity
    || binding.runtimeEntityId !== FIXTURE_RUNTIME_ENTITY_ID
    || entity.id !== binding.runtimeEntityId
    || entity.kind !== binding.kind) {
    throw new Error("FIXTURE_PROFILE_RUNTIME_ENTITY_MISMATCH");
  }
  return {
    [binding.runtimeEntityId]: {
      kind: binding.kind,
    },
  };
}

/**
 * Builds a test-only plugin definition.
 *
 * This fixture intentionally uses a unique test GameMode and Profile. It is
 * suitable for isolated DSH installation and browser-flow probes, but it is
 * not an approved production Profile Catalog.
 */
export function createJourneyFixturePluginDefinition() {
  return createProgramCardPluginDefinition({
    runtimeOptions: {
      openingSetupEnabled: true,
    },
    createProfilePack({ ctx }) {
      return {
        schemaVersion: 1,
        gameMode: {
          name: FIXTURE_GAME_MODE_NAME,
          title: "DSHT Program Card Journey Fixture",
          version: 1,
        },
        manifest: fixtureManifest(),
        profileCatalog: fixtureProfileCatalog(),
        profiles: [
          {
            profileRef: { ...FIXTURE_PROFILE_REF },
            async validateConfiguration() {
              return [];
            },
            async buildRuntimeState({
              currentState,
              request,
              resolvedConfiguration,
            }) {
              return {
                state: {
                  ...structuredClone(currentState),
                  openingSessionId: request.openingSessionId,
                  lifecycle: { phase: "playable" },
                  initializationReceipt: receiptFor({
                    request,
                    resolvedConfiguration,
                  }),
                  runtime: {
                    test: { initialized: true },
                    entities: {
                      "player-character": {
                        id: FIXTURE_RUNTIME_ENTITY_ID,
                        kind: "person",
                      },
                    },
                  },
                },
                runtimeEntityRegistry: {
                  [FIXTURE_RUNTIME_ENTITY_ID]: { kind: "person" },
                },
              };
            },
            async readCommittedRuntimeEntityRegistry({ gameModeState }) {
              return committedEntityRegistry(gameModeState);
            },
            async advancePlayableState({ state, input }) {
              if (input?.kind !== "fixture-action") {
                throw new Error("FIXTURE_PLAYABLE_ACTION_INVALID");
              }
              return {
                state: {
                  ...structuredClone(state),
                  runtime: {
                    ...structuredClone(state.runtime),
                    test: {
                      ...structuredClone(state.runtime?.test ?? {}),
                      lastAction: input.action ?? null,
                    },
                  },
                },
                events: [{
                  type: "fixture-action-applied",
                  action: input.action ?? null,
                }],
              };
            },
            projectPlayableState({ state }) {
              return {
                test: structuredClone(state.runtime?.test ?? {}),
                entityCount: Object.keys(state.runtime?.entities ?? {}).length,
              };
            },
          },
          createJourneyMinimalProfileRegistration({
            readNarrativeContext: createJourneyNarrativeContextReader({
              tavern: ctx?.tavern,
            }),
          }),
        ],
      };
    },
  });
}

export const fixtureProfileCatalogSnapshot = Object.freeze(fixtureProfileCatalog());
export const fixtureManifestSnapshot = Object.freeze(fixtureManifest());

export default createJourneyFixturePluginDefinition();
