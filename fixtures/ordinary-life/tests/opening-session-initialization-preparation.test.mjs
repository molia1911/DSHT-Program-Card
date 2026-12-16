import test from "node:test";
import assert from "node:assert/strict";

import { createOpeningSessionInitializationPreparation } from "../../../packages/flyleaf-workbench/src/services/opening-session-initialization-preparation.mjs";
import { createOpeningSessionLifecycleService } from "../../../packages/flyleaf-workbench/src/services/opening-session-lifecycle-service.mjs";
import { createResolvedOpeningConfigurationBuilder } from "../../../packages/flyleaf-workbench/src/services/resolved-opening-configuration-builder.mjs";
import { createOpeningSessionRepository } from "../../../packages/flyleaf-workbench/src/storage/opening-session-repository.mjs";
import {
  ORDINARY_LIFE_MODULES,
  ORDINARY_LIFE_PROFILE_REF,
} from "../profile/constants.mjs";
import {
  validateOrdinaryLifeConfiguration,
} from "../profile/configuration-validator.mjs";

const GAME_ID = "game-prepare-001";
const OPENING_SESSION_ID = "os-prepare-001";
const PROVIDER_KEY = "owner:ordinary-life";

function clone(value) {
  return value === null ? null : structuredClone(value);
}

function profileDefinition() {
  return {
    ...structuredClone(ORDINARY_LIFE_PROFILE_REF),
    requiredModules: [...ORDINARY_LIFE_MODULES],
    optionalModules: [],
    initialization: {
      contractId: "flyleaf.opening-config",
      contractVersion: 1,
    },
  };
}

function draft() {
  return {
    draftId: "draft-prepare-001",
    enabledModules: [...ORDINARY_LIFE_MODULES],
    modules: {
      "character-identity": {
        displayName: "林岚",
        occupation: "书店店员",
      },
      "key-relationship": {
        displayName: "周宁",
        relationship: "多年朋友",
        initialCloseness: 56,
        initialStrain: 3,
      },
      "living-situation": {
        home: "旧城区合租房",
        startingMoney: 80,
        startingEnergy: 6,
        dailyWage: 40,
        dailyCost: 25,
      },
    },
    entities: {
      instantiate: [{
        localId: "player-character",
        kind: "person",
        schemaVersion: 1,
        data: {
          displayName: "林岚",
          occupation: "书店店员",
        },
      }, {
        localId: "key-relationship",
        kind: "person",
        schemaVersion: 1,
        data: {
          displayName: "周宁",
          relationship: "多年朋友",
        },
      }],
      referenceOnly: [],
    },
    initialConditions: {},
    customData: {
      configuration: {
        textReferences: [],
        structuredReferences: [],
      },
    },
    sources: [],
  };
}

function targetContext() {
  return {
    cardId: "card-prepare-001",
    cardRevision: "r1",
    targetFingerprint: "sha256:" + "a".repeat(64),
    capabilitySchemaVersion: 1,
    runtime: {
      kind: "dsh-game-mode",
      providerKey: PROVIDER_KEY,
      gameModeVersion: 1,
      adapterContract: {
        id: "flyleaf.runtime-adapter",
        version: 1,
      },
    },
    compatibilitySnapshot: {
      cardId: "card-prepare-001",
      cardRevision: "r1",
      catalogVersion: "1.0.0",
      manifestVersion: "1.0.0",
      providerKey: PROVIDER_KEY,
    },
    profileRef: structuredClone(ORDINARY_LIFE_PROFILE_REF),
    eligibleProfiles: [structuredClone(ORDINARY_LIFE_PROFILE_REF)],
    profileCompatibility: {
      available: true,
      version: "1.0.0",
      modules: [...ORDINARY_LIFE_MODULES],
      optional_modules: [],
    },
  };
}

async function createHarness() {
  let stored = null;
  let writes = 0;
  const tavern = {
    async readGameData() {
      return clone(stored);
    },
    async saveGameData({ data }) {
      stored = structuredClone(data);
      writes += 1;
    },
  };
  const repository = createOpeningSessionRepository({ tavern });
  const ids = [
    OPENING_SESSION_ID,
    "snapshot-prepare-001",
    "init-prepare-001",
    "action-prepare-001",
  ];
  const idFactory = () => ids.shift();
  const lifecycleService = createOpeningSessionLifecycleService({
    repository,
    idFactory,
    clock: () => 100,
  });
  const created = await lifecycleService.createContainerSession({
    gameId: GAME_ID,
    expectedRepositoryRevision: 0,
    targetCard: { cardId: "card-prepare-001", path: "cards/card.json" },
    targetCardRevision: "r1",
    targetFingerprint: "sha256:" + "a".repeat(64),
    eligibleProfiles: [structuredClone(ORDINARY_LIFE_PROFILE_REF)],
    compatibilitySnapshot: {
      catalogVersion: "1.0.0",
      manifestVersion: "1.0.0",
      providerKey: PROVIDER_KEY,
      computedAt: 100,
    },
    runtimeLink: {
      gameId: GAME_ID,
      providerKey: PROVIDER_KEY,
      gameModeVersion: 1,
    },
  });
  const registered = await lifecycleService.markContainerRegistered({
    gameId: GAME_ID,
    openingSessionId: created.state.openingSession.openingSessionId,
    expectedRepositoryRevision: created.state.repositoryRevision,
    gameModeState: {
      openingSessionId: OPENING_SESSION_ID,
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
  });
  const selected = await lifecycleService.selectProfile({
    gameId: GAME_ID,
    openingSessionId: OPENING_SESSION_ID,
    expectedRepositoryRevision: registered.state.repositoryRevision,
    profileRef: structuredClone(ORDINARY_LIFE_PROFILE_REF),
  });
  const saved = await lifecycleService.saveDraft({
    gameId: GAME_ID,
    openingSessionId: OPENING_SESSION_ID,
    expectedRepositoryRevision: selected.repositoryRevision,
    expectedDraftRevision: null,
    draft: draft(),
  });

  const preparation = createOpeningSessionInitializationPreparation({
    repository,
    lifecycleService,
    resolveTargetContext: async () => targetContext(),
    loadProfileCatalog: async () => ({
      schemaVersion: 1,
      catalogId: "flyleaf.profile-catalog",
      catalogVersion: "1.0.0",
      profiles: [profileDefinition()],
    }),
    buildConfiguration: createResolvedOpeningConfigurationBuilder(),
    validateProfileConfiguration: async ({
      profileDefinition: definition,
      configuration,
    }) => validateOrdinaryLifeConfiguration({
      profileDefinition: definition,
      configuration,
    }),
    idFactory,
    clock: () => 200,
  });
  return {
    repository,
    lifecycleService,
    preparation,
    saved,
    get writes() { return writes; },
  };
}

test("preparation freezes the trusted Draft, creates a Request, and marks submitting", async () => {
  const harness = await createHarness();
  const result = await harness.preparation.prepare({
    gameId: GAME_ID,
    openingSessionId: OPENING_SESSION_ID,
    expectedRepositoryRevision: harness.saved.repositoryRevision,
  });

  assert.equal(result.state.openingSession.status, "initializing");
  assert.equal(
    result.state.openingSession.initializationAttempt.status,
    "submitting",
  );
  assert.equal(result.state.resolvedSnapshot.status, "frozen");
  assert.equal(result.request.openingSessionId, OPENING_SESSION_ID);
  assert.equal(result.request.draftId, "draft-prepare-001");
  assert.match(result.request.resolvedDigest, /^sha256:[0-9a-f]{64}$/);
  assert.equal(result.request.resolvedDigest, result.state.resolvedSnapshot.resolvedDigest);
});

test("submitting preparation retry returns the same Request without another write", async () => {
  const harness = await createHarness();
  const first = await harness.preparation.prepare({
    gameId: GAME_ID,
    openingSessionId: OPENING_SESSION_ID,
    expectedRepositoryRevision: harness.saved.repositoryRevision,
  });
  const writes = harness.writes;
  const second = await harness.preparation.prepare({
    gameId: GAME_ID,
    openingSessionId: OPENING_SESSION_ID,
    expectedRepositoryRevision: first.state.repositoryRevision,
  });
  assert.deepEqual(second.request, first.request);
  assert.equal(harness.writes, writes);
});

test("invalid ordinary-life Draft fails before any Snapshot or Request write", async () => {
  const harness = await createHarness();
  const current = await harness.repository.read({ gameId: GAME_ID });
  await harness.repository.transact({
    gameId: GAME_ID,
    expectedRepositoryRevision: current.repositoryRevision,
    expectedOpeningSessionId: OPENING_SESSION_ID,
    draftWrite: { expectedRevision: current.draft.revision },
    change(recordToChange) {
      recordToChange.draft.modules["living-situation"].startingEnergy = 11;
    },
  });
  const updated = await harness.repository.read({ gameId: GAME_ID });
  const writes = harness.writes;
  await assert.rejects(
    harness.preparation.prepare({
      gameId: GAME_ID,
      openingSessionId: OPENING_SESSION_ID,
      expectedRepositoryRevision: updated.repositoryRevision,
    }),
    error => error?.code === "PROFILE_SCHEMA_INVALID"
      && error.details.includes("ORDINARY_LIFE_LIVING_SITUATION_INVALID"),
  );
  assert.equal(harness.writes, writes);
  assert.equal((await harness.repository.read({ gameId: GAME_ID })).resolvedSnapshot, null);
});
