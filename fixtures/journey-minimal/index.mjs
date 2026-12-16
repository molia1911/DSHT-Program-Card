import {
  createFlyleafWorkbenchPluginDefinition,
} from "../../packages/flyleaf-workbench/src/production-plugin.mjs";
import {
  FLYLEAF_WORKBENCH_PACKAGE_NAME,
} from "../../packages/flyleaf-workbench/src/package-identity.mjs";
import {
  JOURNEY_MINIMAL_MODULE,
  JOURNEY_MINIMAL_PROFILE_REF,
  createJourneyMinimalProfileRegistration,
} from "./journey-minimal-profile.mjs";
import {
  createJourneyNarrativeContextReader,
} from "./journey-narrative-context.mjs";

export const FIXTURE_GAME_MODE_NAME = "journey-fixture";
export const FIXTURE_PROVIDER_KEY =
  FLYLEAF_WORKBENCH_PACKAGE_NAME + ":" + FIXTURE_GAME_MODE_NAME;
export {
  JOURNEY_MINIMAL_MODULE,
  JOURNEY_MINIMAL_PROFILE_REF,
};

function fixtureProfileCatalog() {
  return {
    schemaVersion: 1,
    catalogId: "flyleaf.profile-catalog",
    catalogVersion: "1.0.0",
    profiles: [
      {
        ...JOURNEY_MINIMAL_PROFILE_REF,
        requiredModules: [JOURNEY_MINIMAL_MODULE],
        optionalModules: [],
        initialization: {
          contractId: "flyleaf.opening-config",
          contractVersion: 1,
        },
      },
    ],
  };
}

function fixtureManifest({ providerKey = FIXTURE_PROVIDER_KEY } = {}) {
  return {
    schemaVersion: 1,
    manifestId: "flyleaf.adapter-capabilities",
    manifestVersion: "1.0.0",
    runtime: "dsh-game-mode",
    providerKey,
    adapterContract: {
      id: "flyleaf.runtime-adapter",
      version: 1,
    },
    profiles: [
      {
        ...JOURNEY_MINIMAL_PROFILE_REF,
        initialization: {
          contractId: "flyleaf.opening-config",
          contractVersion: 1,
        },
        modules: [JOURNEY_MINIMAL_MODULE],
      },
    ],
  };
}

export function createJourneyFixtureProfilePack({
  ctx,
  packageName = FLYLEAF_WORKBENCH_PACKAGE_NAME,
} = {}) {
  return {
    schemaVersion: 1,
    gameMode: {
      name: FIXTURE_GAME_MODE_NAME,
      title: "Flyleaf Journey Fixture",
      version: 1,
    },
    manifest: fixtureManifest({
      providerKey: packageName + ":" + FIXTURE_GAME_MODE_NAME,
    }),
    profileCatalog: fixtureProfileCatalog(),
    profiles: [
      createJourneyMinimalProfileRegistration({
        readNarrativeContext: createJourneyNarrativeContextReader({
          tavern: ctx?.tavern,
        }),
      }),
    ],
  };
}

/**
 * Builds a test-only plugin definition suitable for an isolated DSH install.
 *
 * The definition always uses the final package identity and derives its
 * Provider key from that same identity. It is not an approved production
 * Profile Catalog.
 */
export function createJourneyFixturePluginDefinition({
  packageName = FLYLEAF_WORKBENCH_PACKAGE_NAME,
} = {}) {
  return createFlyleafWorkbenchPluginDefinition({
    packageName,
    runtimeOptions: {
      openingSetupEnabled: true,
    },
    createProfilePack({ ctx }) {
      return createJourneyFixtureProfilePack({ ctx, packageName });
    },
  });
}

export const fixtureProfileCatalogSnapshot = Object.freeze(fixtureProfileCatalog());
export const fixtureManifestSnapshot = Object.freeze(fixtureManifest());

export default createJourneyFixturePluginDefinition();
