import test from "node:test";
import assert from "node:assert/strict";

import {
  createOrdinaryLifeProfilePack,
} from "../profile/profile-pack.mjs";
import {
  ORDINARY_LIFE_GAME_MODE,
  ORDINARY_LIFE_MODULES,
  ORDINARY_LIFE_PROFILE_REF,
} from "../profile/constants.mjs";
import {
  validateOrdinaryLifeConfiguration,
} from "../profile/configuration-validator.mjs";
import {
  advanceOrdinaryLifeState,
} from "../profile/playable-engine.mjs";
import {
  projectOrdinaryLifePlayableState,
} from "../profile/playable-projector.mjs";
import {
  createRuntimeProfilePackOptions,
} from "../../../packages/flyleaf-workbench/src/runtime-profile-pack.mjs";
import {
  createFlyleafWorkbenchPluginDefinition,
} from "../../../packages/flyleaf-workbench/src/production-plugin.mjs";
import {
  isAdapterCapabilityManifestValid,
  isProfileCatalogValid,
} from "../../../packages/flyleaf-workbench/src/services/profile-compatibility-resolver.mjs";

const PACKAGE_NAME = "flyleaf-workbench";
const PROVIDER_KEY = PACKAGE_NAME + ":" + ORDINARY_LIFE_GAME_MODE.name;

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

function configuration() {
  return {
    contract: {
      id: "flyleaf.opening-config",
      version: 1,
    },
    openingSession: {
      openingSessionId: "os-ordinary-001",
      draftId: "draft-ordinary-001",
      draftRevision: 1,
    },
    target: {
      cardId: "card-ordinary-001",
      cardRevision: "r1",
      runtime: {
        kind: "dsh-game-mode",
        providerKey: PROVIDER_KEY,
        gameModeVersion: 1,
        adapterContract: {
          id: "flyleaf.runtime-adapter",
          version: 1,
        },
      },
      compatibility: {
        catalogVersion: "1.0.0",
        manifestVersion: "1.0.0",
        capabilitySchemaVersion: 1,
      },
    },
    profile: structuredClone(ORDINARY_LIFE_PROFILE_REF),
    modules: {
      enabled: [...ORDINARY_LIFE_MODULES],
      data: {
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
    custom: {
      textReferences: [],
      structuredReferences: [],
    },
    sources: [],
  };
}

function request() {
  return {
    kind: "initialize-opening-session",
    schemaVersion: 1,
    openingSessionId: "os-ordinary-001",
    initializationRequestId: "init-ordinary-001",
    gameModeActionId: "action-init-ordinary-001",
    resolvedSnapshotId: "snapshot-ordinary-001",
    resolvedRevision: 1,
    draftId: "draft-ordinary-001",
    draftRevision: 1,
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "a".repeat(64),
  };
}

async function initialState() {
  const pack = createOrdinaryLifeProfilePack({
    packageName: PACKAGE_NAME,
    clock: () => 123,
  });
  const result = await pack.profiles[0].buildRuntimeState({
    currentState: {
      openingSessionId: "os-ordinary-001",
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
    request: request(),
    resolvedConfiguration: configuration(),
  });
  return result.state;
}

test("ordinary-life Pack exposes a valid Catalog, Manifest, and production seam", async () => {
  const pack = createOrdinaryLifeProfilePack({
    packageName: PACKAGE_NAME,
    clock: () => 123,
  });
  assert.equal(isProfileCatalogValid(pack.profileCatalog), true);
  assert.equal(isAdapterCapabilityManifestValid(pack.manifest), true);
  assert.equal(pack.manifest.providerKey, PROVIDER_KEY);
  assert.deepEqual(
    pack.profileCatalog.profiles[0].requiredModules,
    ORDINARY_LIFE_MODULES,
  );

  const options = createRuntimeProfilePackOptions({
    packageName: PACKAGE_NAME,
    pack,
  });
  assert.equal(options.gameModeName, "ordinary-life");
  assert.equal(options.providerKey, PROVIDER_KEY);
  assert.equal(typeof options.advancePlayableState, "function");
  assert.equal(typeof options.projectPlayableState, "function");
});

test("the package entry registers the configured ordinary-life Provider", async () => {
  const pack = createOrdinaryLifeProfilePack({
    packageName: PACKAGE_NAME,
    clock: () => 123,
  });
  const definition = createFlyleafWorkbenchPluginDefinition({
    profilePack: pack,
    packageName: PACKAGE_NAME,
    runtimeOptions: {
      openingSetupEnabled: true,
    },
  });
  const handles = new Map();
  let pluginData = {
    openingSetupEnabled: true,
    openingSetupCardLinks: [{
      cardId: "card-ordinary-001",
      name: "Ordinary Life Card",
      revision: 1,
    }],
  };
  let descriptor;
  const tavern = {
    capabilities: { gameMode: 1, scriptLibrary: 1 },
    handle(name, handler) {
      handles.set(name, handler);
      return () => handles.delete(name);
    },
    async readPluginData() {
      return pluginData === null ? null : structuredClone(pluginData);
    },
    async updatePluginData(update) {
      pluginData = structuredClone(await update(
        pluginData === null ? null : structuredClone(pluginData),
      ));
      return structuredClone(pluginData);
    },
    gameMode(value) {
      descriptor = value;
      return () => {
        descriptor = undefined;
      };
    },
    async readGameData() {
      return null;
    },
    async saveGameData() {},
    async getGameCardId() {
      return "card-ordinary-001";
    },
    async cardRevision() {
      return "r1";
    },
    async readCardRaw() {
      return { data: { name: "Ordinary Life Card" } };
    },
  };
  const dispose = await definition.apply({ tavern });
  assert.equal(descriptor.name, "ordinary-life");
  assert.equal(descriptor.title, "Ordinary Life");
  assert.equal(descriptor.version, 1);
  assert.equal(handles.size, 6);
  dispose();
  assert.equal(descriptor, undefined);
  assert.equal(handles.size, 0);
});

test("Profile validator binds module payloads to both required entities", () => {
  assert.deepEqual(validateOrdinaryLifeConfiguration({
    profileDefinition: profileDefinition(),
    configuration: configuration(),
  }), []);

  const mismatch = configuration();
  mismatch.entities.instantiate[1].data.displayName = "另一个人";
  assert.deepEqual(validateOrdinaryLifeConfiguration({
    profileDefinition: profileDefinition(),
    configuration: mismatch,
  }), ["ORDINARY_LIFE_RELATIONSHIP_ENTITY_INVALID"]);

  const incomplete = configuration();
  incomplete.modules.data["living-situation"].startingEnergy = 11;
  assert.deepEqual(validateOrdinaryLifeConfiguration({
    profileDefinition: profileDefinition(),
    configuration: incomplete,
  }), ["ORDINARY_LIFE_LIVING_SITUATION_INVALID"]);
});

test("Runtime Builder creates a playable authoritative state and two entity bindings", async () => {
  const state = await initialState();
  assert.equal(state.lifecycle.phase, "playable");
  assert.equal(state.initializationReceipt.profile.id, "ordinary-life");
  assert.equal(state.initializationReceipt.initializedAt, 123);
  assert.deepEqual(
    state.initializationReceipt.entityBindings.map(binding => binding.localId),
    ["player-character", "key-relationship"],
  );
  assert.equal(state.runtime.ordinaryLife.day, 1);
  assert.equal(state.runtime.ordinaryLife.slot, "morning");
  assert.equal(state.runtime.ordinaryLife.energy, 6);
  assert.equal(state.runtime.ordinaryLife.money, 80);
  assert.equal(state.runtime.ordinaryLife.relationship.closeness, 56);
  assert.equal(state.runtime.ordinaryLife.relationship.strain, 3);
});

test("work and connect produce different, persistent consequences", async () => {
  const source = await initialState();
  const worked = await advanceOrdinaryLifeState({
    state: source,
    input: {
      kind: "ordinary-life-action",
      schemaVersion: 1,
      action: "work",
    },
  });
  assert.equal(worked.state.runtime.ordinaryLife.energy, 4);
  assert.equal(worked.state.runtime.ordinaryLife.money, 120);
  assert.equal(worked.state.runtime.ordinaryLife.slot, "afternoon");
  assert.equal(worked.events[0].action, "work");
  assert.equal(source.runtime.ordinaryLife.energy, 6);

  const connected = await advanceOrdinaryLifeState({
    state: worked.state,
    input: {
      kind: "ordinary-life-action",
      schemaVersion: 1,
      action: "connect",
    },
  });
  assert.equal(connected.state.runtime.ordinaryLife.energy, 3);
  assert.equal(connected.state.runtime.ordinaryLife.money, 120);
  assert.equal(connected.state.runtime.ordinaryLife.slot, "evening");
  assert.equal(connected.state.runtime.ordinaryLife.relationship.closeness, 58);
  assert.equal(connected.state.runtime.ordinaryLife.relationship.strain, 1);
  assert.equal(connected.state.runtime.ordinaryLife.relationship.lastContactDay, 1);
});

test("evening closes the day, pays living cost, and carries unmet cost as debt", async () => {
  const state = await initialState();
  state.runtime.ordinaryLife.slot = "evening";
  state.runtime.ordinaryLife.money = 10;
  state.runtime.ordinaryLife.energy = 2;
  const result = await advanceOrdinaryLifeState({
    state,
    input: {
      kind: "ordinary-life-action",
      schemaVersion: 1,
      action: "rest",
    },
  });
  const life = result.state.runtime.ordinaryLife;
  assert.equal(life.day, 2);
  assert.equal(life.slot, "morning");
  assert.equal(life.money, 0);
  assert.equal(life.debt, 15);
  assert.equal(life.energy, 8);
  assert.equal(result.events[1].type, "ordinary-life-day-advanced");
  assert.equal(result.events[1].changes.debt, 15);
});

test("the public projection exposes choices and consequences without Receipt data", async () => {
  const state = await initialState();
  state.runtime.ordinaryLife.energy = 1;
  const projected = projectOrdinaryLifePlayableState({ state });
  assert.equal("initializationReceipt" in projected, false);
  assert.deepEqual(
    projected.actions.map(item => [item.id, item.enabled]),
    [["work", false], ["rest", true], ["connect", true]],
  );
  assert.equal(projected.scene.player.displayName, "林岚");
  assert.equal(projected.relationship.displayName, "周宁");
  assert.equal(projected.resources.debt, 0);
});

test("insufficient energy fails before any candidate state is produced", async () => {
  const state = await initialState();
  state.runtime.ordinaryLife.energy = 1;
  await assert.rejects(
    advanceOrdinaryLifeState({
      state,
      input: {
        kind: "ordinary-life-action",
        schemaVersion: 1,
        action: "work",
      },
    }),
    error => error?.code === "ORDINARY_LIFE_ENERGY_INSUFFICIENT",
  );
  assert.equal(state.runtime.ordinaryLife.energy, 1);
  assert.equal(state.runtime.ordinaryLife.money, 80);
});

test("Pack dispatch selects the Receipt Profile and rejects caller-shaped state", async () => {
  const pack = createOrdinaryLifeProfilePack({
    packageName: PACKAGE_NAME,
    clock: () => 123,
  });
  const options = createRuntimeProfilePackOptions({
    packageName: PACKAGE_NAME,
    pack,
  });
  const state = await initialState();
  const result = await options.advancePlayableState({
    state,
    input: {
      kind: "ordinary-life-action",
      schemaVersion: 1,
      action: "rest",
    },
  });
  assert.equal(result.state.runtime.ordinaryLife.energy, 9);
  assert.equal(result.events[0].action, "rest");

  const unknown = structuredClone(state);
  unknown.initializationReceipt.profile.id = "other-profile";
  await assert.rejects(
    options.advancePlayableState({
      state: unknown,
      input: {
        kind: "ordinary-life-action",
        schemaVersion: 1,
        action: "rest",
      },
    }),
    error => error?.code === "RUNTIME_PACK_PLAYABLE_PROFILE_INVALID",
  );
});
