import test from "node:test";
import assert from "node:assert/strict";

import {
  canonicalizeJson,
  computeResolvedOpeningConfigurationDigest,
  createResolvedOpeningConfigurationResolver,
} from "../src/services/resolved-opening-configuration-resolver.mjs";

function catalog() {
  return {
    schemaVersion: 1,
    catalogId: "flyleaf.profile-catalog",
    catalogVersion: "1.0.0",
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      requiredModules: ["character-state", "world-state"],
      optionalModules: ["relationship"],
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
    }],
  };
}

function configuration() {
  return {
    contract: { id: "flyleaf.opening-config", version: 1 },
    openingSession: { openingSessionId: "os-1", draftId: "draft-1", draftRevision: 2 },
    target: {
      cardId: "card-1",
      cardRevision: "rev-1",
      runtime: {
        kind: "dsh-game-mode",
        providerKey: "owner:life-simulation",
        gameModeVersion: 1,
        adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
      },
      compatibility: {
        catalogVersion: "1.0.0",
        manifestVersion: "2.0.0",
        capabilitySchemaVersion: 1,
      },
    },
    profile: { id: "life-simulation", version: "1.0.0" },
    modules: {
      enabled: ["character-state", "world-state"],
      data: { "character-state": {}, "world-state": {} },
    },
    entities: {
      instantiate: [{ localId: "player", kind: "person", schemaVersion: 1, data: {} }],
      referenceOnly: [],
    },
    initialConditions: {},
    custom: { textReferences: [], structuredReferences: [] },
    sources: [],
  };
}

function context() {
  return {
    cardId: "card-1",
    cardRevision: "rev-1",
    targetFingerprint: null,
    capabilitySchemaVersion: 1,
    runtime: {
      kind: "dsh-game-mode",
      providerKey: "owner:life-simulation",
      gameModeVersion: 1,
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
    compatibilitySnapshot: {
      cardId: "card-1",
      cardRevision: "rev-1",
      catalogVersion: "1.0.0",
      manifestVersion: "2.0.0",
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

function createHarness({
  builtConfiguration = configuration(),
  catalogValue = catalog(),
  profileErrors = [],
} = {}) {
  const digest = computeResolvedOpeningConfigurationDigest(builtConfiguration);
  const draft = {
    draftId: "draft-1",
    openingSessionId: "os-1",
    revision: 2,
    profileRef: { id: "life-simulation", version: "1.0.0" },
  };
  const snapshot = {
    resolvedSnapshotId: "snapshot-1",
    resolvedRevision: 1,
    resolverVersion: 1,
    resolvedDigest: digest,
    status: "frozen",
    sourceDraft: { draftId: "draft-1", draftRevision: 2 },
  };
  const request = {
    kind: "initialize-opening-session",
    schemaVersion: 1,
    openingSessionId: "os-1",
    initializationRequestId: "init-1",
    gameModeActionId: "action-1",
    resolvedSnapshotId: "snapshot-1",
    resolvedRevision: 1,
    draftId: "draft-1",
    draftRevision: 2,
    resolverVersion: 1,
    resolvedDigest: digest,
  };
  const openingSession = {
    openingSessionId: "os-1",
    status: "initializing",
    profileRef: { id: "life-simulation", version: "1.0.0" },
    draftRef: { draftId: "draft-1", revision: 2 },
    resolvedRef: {
      resolvedSnapshotId: "snapshot-1",
      resolvedRevision: 1,
      resolverVersion: 1,
      resolvedDigest: digest,
      sourceDraft: { draftId: "draft-1", draftRevision: 2 },
    },
  };
  const calls = { loadCatalog: 0, build: 0, validate: 0 };
  const resolve = createResolvedOpeningConfigurationResolver({
    async loadProfileCatalog() {
      calls.loadCatalog += 1;
      return structuredClone(catalogValue);
    },
    async buildConfiguration() {
      calls.build += 1;
      return structuredClone(builtConfiguration);
    },
    async validateProfileConfiguration() {
      calls.validate += 1;
      return profileErrors;
    },
  });
  return { resolve, request, openingSession, draft, snapshot, trustedTargetContext: context(), digest, calls };
}

function invoke(harness, overrides = {}) {
  return harness.resolve({
    gameId: "game-1",
    request: structuredClone(harness.request),
    openingSession: structuredClone(harness.openingSession),
    draft: structuredClone(harness.draft),
    snapshot: structuredClone(harness.snapshot),
    trustedTargetContext: structuredClone(harness.trustedTargetContext),
    ...overrides,
  });
}

test("RFC 8785 digest sorts keys and matches the fixed SHA-256 vector", () => {
  assert.equal(canonicalizeJson({ b: 2, a: 1 }), "{\"a\":1,\"b\":2}");
  assert.equal(
    computeResolvedOpeningConfigurationDigest({ b: 2, a: 1 }),
    "sha256:43258cff783fe7036d8a43033f830adfc60ec037382473548ac742b888292777",
  );
});

test("resolver rebuilds, validates, and digests the frozen configuration", async () => {
  const harness = createHarness();
  const result = await invoke(harness);
  assert.equal(result.digest, harness.digest);
  assert.deepEqual(result.configuration, configuration());
  assert.deepEqual(harness.calls, { loadCatalog: 1, build: 1, validate: 1 });
});

test("resolver accepts fractional DSH source revisions as opaque evidence", async () => {
  const builtConfiguration = configuration();
  builtConfiguration.sources = [{
    sourceId: "source:worldbook",
    kind: "card",
    path: "cards/target.json",
    revision: 1_796_983_894_050.0134,
    entryRefs: [{
      entryId: "entry-1",
      title: "World rule",
    }],
  }];
  const harness = createHarness({ builtConfiguration });
  const result = await invoke(harness, {
    draft: {
      ...harness.draft,
      sources: structuredClone(builtConfiguration.sources),
    },
  });
  assert.equal(
    result.configuration.sources[0].revision,
    1_796_983_894_050.0134,
  );
});

test("resolver revalidates an already runtime-linked Session for idempotent success reconciliation", async () => {
  const harness = createHarness();
  harness.openingSession.status = "runtime_linked";

  const result = await invoke(harness);

  assert.equal(result.digest, harness.digest);
  assert.deepEqual(harness.calls, { loadCatalog: 1, build: 1, validate: 1 });
});

test("resolver rejects unrelated Session states", async () => {
  const harness = createHarness();
  harness.openingSession.status = "initialization_failed";
  await assert.rejects(
    invoke(harness),
    error => error?.code === "RESOLVED_SNAPSHOT_BINDING_MISMATCH",
  );
  assert.equal(harness.calls.build, 0);
});

test("resolver rejects a changed DSH-bound target card revision", async () => {
  const harness = createHarness();
  await assert.rejects(
    invoke(harness, { trustedTargetContext: { ...context(), cardRevision: "rev-2" } }),
    error => error?.code === "CARD_REVISION_CHANGED",
  );
});

test("resolver rejects an enabled module outside the current Card/Adapter intersection", async () => {
  const changed = configuration();
  changed.modules.enabled.push("relationship");
  changed.modules.enabled.sort();
  changed.modules.data.relationship = {};
  const harness = createHarness({ builtConfiguration: changed });
  await assert.rejects(
    invoke(harness),
    error => error?.code === "PROFILE_NOT_SUPPORTED_BY_ADAPTER",
  );
  assert.equal(harness.calls.validate, 0);
});

test("resolver rejects a nonmatching frozen Digest before runtime use", async () => {
  const harness = createHarness();
  harness.request.resolvedDigest = "sha256:" + "f".repeat(64);
  harness.snapshot.resolvedDigest = harness.request.resolvedDigest;
  harness.openingSession.resolvedRef.resolvedDigest = harness.request.resolvedDigest;
  await assert.rejects(
    invoke(harness),
    error => error?.code === "RESOLVED_DIGEST_MISMATCH",
  );
});

test("resolver rejects a stale persisted Snapshot reference before rebuilding", async () => {
  const harness = createHarness();
  harness.openingSession.resolvedRef.resolverVersion = 2;
  await assert.rejects(
    invoke(harness),
    error => error?.code === "RESOLVED_SNAPSHOT_BINDING_MISMATCH",
  );
  assert.equal(harness.calls.build, 0);
});

test("resolver requires Profile-specific validation and reports its errors", async () => {
  const harness = createHarness({ profileErrors: ["MODULE_PAYLOAD_INVALID"] });
  await assert.rejects(
    invoke(harness),
    error => error?.code === "PROFILE_SCHEMA_INVALID"
      && error.details.includes("MODULE_PAYLOAD_INVALID"),
  );
});

test("resolver rejects a Catalog version that changed after compatibility resolution", async () => {
  const changedCatalog = catalog();
  changedCatalog.catalogVersion = "2.0.0";
  const harness = createHarness({ catalogValue: changedCatalog });
  await assert.rejects(
    invoke(harness),
    error => error?.code === "COMPATIBILITY_CONTEXT_CHANGED",
  );
  assert.equal(harness.calls.build, 0);
});

test("canonical JSON rejects values outside JSON, cycles, and unpaired surrogates", () => {
  assert.throws(() => canonicalizeJson({ value: undefined }), error => error?.code === "JSON_CANONICALIZATION_INVALID");
  const cyclic = {}; cyclic.self = cyclic;
  assert.throws(() => canonicalizeJson(cyclic), error => error?.code === "JSON_CANONICALIZATION_INVALID");
  assert.throws(() => canonicalizeJson("\ud800"), error => error?.code === "JSON_CANONICALIZATION_INVALID");
});
