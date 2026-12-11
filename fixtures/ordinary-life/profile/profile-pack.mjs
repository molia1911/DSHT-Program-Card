import {
  DSHT_PROGRAM_CARD_PACKAGE_NAME,
} from "../../../packages/dsht-program-card/src/package-identity.mjs";
import {
  ORDINARY_LIFE_GAME_MODE,
  ORDINARY_LIFE_PROFILE_REF,
} from "./constants.mjs";
import {
  validateOrdinaryLifeConfiguration,
} from "./configuration-validator.mjs";
import {
  advanceOrdinaryLifeState,
} from "./playable-engine.mjs";
import {
  projectOrdinaryLifePlayableState,
} from "./playable-projector.mjs";
import {
  createOrdinaryLifeManifest,
  createOrdinaryLifeProfileCatalog,
} from "./profile-data.mjs";
import {
  createOrdinaryLifeRuntimeBuilder,
  readOrdinaryLifeCommittedRuntimeEntityRegistry,
} from "./runtime-builder.mjs";

/**
 * Internal test-only Profile Pack.
 *
 * This module is intentionally outside the production package. It keeps the
 * deterministic ordinary-life fixture available to tests without presenting
 * it as an approved production Profile.
 */
export const profilePackStatus = "test-only";

export function createOrdinaryLifeProfilePack({
  packageName = DSHT_PROGRAM_CARD_PACKAGE_NAME,
  clock = Date.now,
} = {}) {
  const gameMode = structuredClone(ORDINARY_LIFE_GAME_MODE);
  const profileCatalog = createOrdinaryLifeProfileCatalog();
  const providerKey = packageName + ":" + gameMode.name;
  return {
    schemaVersion: 1,
    gameMode,
    manifest: createOrdinaryLifeManifest({ providerKey }),
    profileCatalog,
    profiles: [{
      profileRef: structuredClone(ORDINARY_LIFE_PROFILE_REF),
      async validateConfiguration({
        profileDefinition,
        configuration,
        signal,
      } = {}) {
        signal?.throwIfAborted?.();
        const errors = validateOrdinaryLifeConfiguration({
          profileDefinition,
          configuration,
        });
        signal?.throwIfAborted?.();
        return errors;
      },
      buildRuntimeState: createOrdinaryLifeRuntimeBuilder({ clock }),
      readCommittedRuntimeEntityRegistry:
        readOrdinaryLifeCommittedRuntimeEntityRegistry,
      advancePlayableState: advanceOrdinaryLifeState,
      projectPlayableState: projectOrdinaryLifePlayableState,
    }],
  };
}

export const ordinaryLifeProfileCatalog = Object.freeze(
  createOrdinaryLifeProfileCatalog(),
);

export const ordinaryLifeManifest = Object.freeze(
  createOrdinaryLifeManifest({
    providerKey:
      DSHT_PROGRAM_CARD_PACKAGE_NAME + ":" + ORDINARY_LIFE_GAME_MODE.name,
  }),
);

export default createOrdinaryLifeProfilePack();
