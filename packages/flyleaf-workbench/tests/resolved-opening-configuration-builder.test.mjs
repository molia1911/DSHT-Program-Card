import test from "node:test";
import assert from "node:assert/strict";

import {
  computeDraftResolvedOpeningConfigurationDigest,
  createResolvedOpeningConfigurationBuilder,
} from "../src/services/resolved-opening-configuration-builder.mjs";
import {
  canonicalizeJson,
  computeResolvedOpeningConfigurationDigest,
  createResolvedOpeningConfigurationResolver,
} from "../src/services/resolved-opening-configuration-resolver.mjs";

function profileDefinition() {
  return {
    id: "life-simulation",
    version: "1.0.0",
    requiredModules: ["character-state", "world-state"],
    optionalModules: ["relationship"],
    initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
  };
}

function context() {
  return {
    cardId: "card-001",
    cardRevision: "r1",
    targetFingerprint: "sha256:" + "1".repeat(64),
    capabilitySchemaVersion: 1,
    runtime: {
      kind: "dsh-game-mode",
      providerKey: "owner:life-simulation",
      gameModeVersion: 1,
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
    compatibilitySnapshot: {
      cardId: "card-001",
      cardRevision: "r1",
      catalogVersion: "1.0.0",
      manifestVersion: "1.0.0",
      providerKey: "owner:life-simulation",
    },
    profileRef: { id: "life-simulation", version: "1.0.0" },
    eligibleProfiles: [{ id: "life-simulation", version: "1.0.0" }],
    profileCompatibility: {
      available: true,
      version: "1.0.0",
      modules: ["character-state", "world-state"],
      optional_modules: [],
    },
  };
}

function draft() {
  return {
    draftId: "draft-001",
    openingSessionId: "os-001",
    revision: 2,
    profileRef: { id: "life-simulation", version: "1.0.0" },
    enabledModules: ["character-state", "world-state"],
    modules: {
      "character-state": { name: "Lin" },
      "world-state": { time: "morning" },
    },
    entities: {
      instantiate: [{
        localId: "player-character",
        kind: "person",
        schemaVersion: 1,
        data: { displayName: "Lin" },
      }],
      referenceOnly: [],
    },
    sources: [{ sourceId: "source-001", kind: "worldbook" }],
    customData: {
      configuration: {
        textReferences: [{ localId: "hint-001", text: "A quiet street" }],
        structuredReferences: [],
      },
      uiState: { ignoredByConfiguration: true },
    },
  };
}

function inputs() {
  const currentDraft = draft();
  const snapshot = {
    resolvedSnapshotId: "snapshot-001",
    resolvedRevision: 1,
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "a".repeat(64),
    status: "frozen",
    sourceDraft: { draftId: currentDraft.draftId, draftRevision: currentDraft.revision },
  };
  const request = {
    kind: "initialize-opening-session",
    schemaVersion: 1,
    openingSessionId: "os-001",
    initializationRequestId: "init-001",
    gameModeActionId: "action-001",
    resolvedSnapshotId: snapshot.resolvedSnapshotId,
    resolvedRevision: 1,
    draftId: currentDraft.draftId,
    draftRevision: currentDraft.revision,
    resolverVersion: 1,
    resolvedDigest: snapshot.resolvedDigest,
  };
  const openingSession = {
    openingSessionId: "os-001",
    status: "initializing",
    profileRef: { id: "life-simulation", version: "1.0.0" },
    draftRef: { draftId: currentDraft.draftId, revision: currentDraft.revision },
    resolvedRef: {
      resolvedSnapshotId: snapshot.resolvedSnapshotId,
      resolvedRevision: snapshot.resolvedRevision,
      resolverVersion: snapshot.resolverVersion,
      resolvedDigest: snapshot.resolvedDigest,
      sourceDraft: { draftId: currentDraft.draftId, draftRevision: currentDraft.revision },
    },
  };
  return {
    gameId: "game-001",
    request,
    openingSession,
    draft: currentDraft,
    snapshot,
    profileDefinition: profileDefinition(),
    trustedTargetContext: context(),
  };
}

function expectedConfiguration() {
  return {
    contract: { id: "flyleaf.opening-config", version: 1 },
    openingSession: { openingSessionId: "os-001", draftId: "draft-001", draftRevision: 2 },
    target: {
      cardId: "card-001",
      cardRevision: "r1",
      cardFingerprint: "sha256:" + "1".repeat(64),
      runtime: {
        kind: "dsh-game-mode",
        providerKey: "owner:life-simulation",
        gameModeVersion: 1,
        adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
      },
      compatibility: {
        catalogVersion: "1.0.0",
        manifestVersion: "1.0.0",
        capabilitySchemaVersion: 1,
      },
    },
    profile: { id: "life-simulation", version: "1.0.0" },
    modules: {
      enabled: ["character-state", "world-state"],
      data: {
        "character-state": { name: "Lin" },
        "world-state": { time: "morning" },
      },
    },
    entities: {
      instantiate: [{
        localId: "player-character",
        kind: "person",
        schemaVersion: 1,
        data: { displayName: "Lin" },
      }],
      referenceOnly: [],
    },
    initialConditions: {},
    custom: {
      textReferences: [{ localId: "hint-001", text: "A quiet street" }],
      structuredReferences: [],
    },
    sources: [{ sourceId: "source-001", kind: "worldbook" }],
  };
}

test("frozen Draft deterministically produces the v1 config and matching Digest", () => {
  const build = createResolvedOpeningConfigurationBuilder();
  const first = build(inputs());
  const second = build(inputs());
  assert.deepEqual(first, expectedConfiguration());
  assert.deepEqual(second, first);
  assert.equal(canonicalizeJson(first), canonicalizeJson(expectedConfiguration()));
  assert.equal(
    computeDraftResolvedOpeningConfigurationDigest(inputs()),
    computeResolvedOpeningConfigurationDigest(expectedConfiguration()),
  );
});

test("trusted compatibility metadata is accepted without entering the frozen configuration", () => {
  const source = inputs();
  source.trustedTargetContext.compatibilitySnapshot.computedAt =
    "2026-12-09T12:00:00.000Z";
  source.trustedTargetContext.profileCompatibility.profile_id = "life-simulation";
  source.trustedTargetContext.profileCompatibility.reason_codes = [];
  source.trustedTargetContext.profileCompatibility.diagnostics = [];

  assert.deepEqual(
    createResolvedOpeningConfigurationBuilder()(source),
    expectedConfiguration(),
  );

  const mismatched = inputs();
  mismatched.trustedTargetContext.profileCompatibility.profile_id =
    "another-profile";
  assert.throws(
    () => createResolvedOpeningConfigurationBuilder()(mismatched),
    error => error?.code === "RESOLVED_CONFIGURATION_INPUT_INVALID",
  );
});

test("Draft builder does not invent or omit data and preserves the exact Profile", () => {
  const source = inputs();
  source.draft.modules["character-state"].name = "Changed";
  source.draft.profileRef.version = "2.0.0";
  assert.throws(
    () => createResolvedOpeningConfigurationBuilder()(source),
    error => error?.code === "RESOLVED_SOURCE_DRAFT_MISMATCH",
  );

  const original = inputs();
  const configuration = createResolvedOpeningConfigurationBuilder()(original);
  configuration.modules.data["character-state"].name = "mutated";
  original.draft.modules["character-state"].name = "also-mutated";
  assert.equal(original.draft.modules["character-state"].name, "also-mutated");
  assert.equal(configuration.modules.data["character-state"].name, "mutated");
});

test("Draft builder rejects unsorted or unbacked module selections and duplicate entity IDs", () => {
  const source = inputs();
  source.draft.enabledModules = ["world-state", "character-state"];
  assert.throws(
    () => createResolvedOpeningConfigurationBuilder()(source),
    error => error?.code === "DRAFT_MODULE_ORDER_INVALID",
  );

  const unbacked = inputs();
  delete unbacked.draft.modules["character-state"];
  assert.throws(
    () => createResolvedOpeningConfigurationBuilder()(unbacked),
    error => error?.code === "MODULE_DATA_KEYS_MUST_MATCH_ENABLED",
  );

  const duplicate = inputs();
  duplicate.draft.entities.referenceOnly.push(structuredClone(duplicate.draft.entities.instantiate[0]));
  assert.throws(
    () => createResolvedOpeningConfigurationBuilder()(duplicate),
    error => error?.code === "DRAFT_ENTITY_LOCAL_ID_DUPLICATE",
  );
});

test("Draft builder rejects disabled required modules and unavailable optional modules", () => {
  const missingRequired = inputs();
  missingRequired.draft.enabledModules = ["character-state"];
  delete missingRequired.draft.modules["world-state"];
  assert.throws(
    () => createResolvedOpeningConfigurationBuilder()(missingRequired),
    error => error?.code === "REQUIRED_MODULE_UNAVAILABLE",
  );

  const optional = inputs();
  optional.draft.enabledModules = ["character-state", "relationship", "world-state"];
  optional.draft.modules.relationship = {};
  optional.profileDefinition.optionalModules.push("relationship");
  optional.profileDefinition.optionalModules.sort();
  assert.throws(
    () => createResolvedOpeningConfigurationBuilder()(optional),
    error => error?.code === "PROFILE_NOT_SUPPORTED_BY_ADAPTER",
  );

  optional.trustedTargetContext.profileCompatibility.modules.push("relationship");
  const config = createResolvedOpeningConfigurationBuilder()(optional);
  assert.deepEqual(config.modules.enabled, ["character-state", "relationship", "world-state"]);
});

test("the real Draft builder feeds the resolver and compares its computed Digest", async () => {
  const source = inputs();
  const computedDigest = computeDraftResolvedOpeningConfigurationDigest(source);
  source.snapshot.resolvedDigest = computedDigest;
  source.openingSession.resolvedRef.resolvedDigest = computedDigest;
  source.request.resolvedDigest = computedDigest;
  const catalog = {
    schemaVersion: 1,
    catalogId: "flyleaf.profile-catalog",
    catalogVersion: "1.0.0",
    profiles: [profileDefinition()],
  };
  const resolve = createResolvedOpeningConfigurationResolver({
    loadProfileCatalog: async () => structuredClone(catalog),
    buildConfiguration: createResolvedOpeningConfigurationBuilder(),
    validateProfileConfiguration: async () => [],
  });
  const result = await resolve(source);
  assert.equal(result.digest, computedDigest);
  assert.deepEqual(result.configuration, expectedConfiguration());

  source.snapshot.resolvedDigest = "sha256:" + "b".repeat(64);
  source.request.resolvedDigest = source.snapshot.resolvedDigest;
  source.openingSession.resolvedRef.resolvedDigest = source.snapshot.resolvedDigest;
  await assert.rejects(
    resolve(source),
    error => error?.code === "RESOLVED_DIGEST_MISMATCH",
  );
});
