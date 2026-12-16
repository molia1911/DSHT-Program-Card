import test from "node:test";
import assert from "node:assert/strict";

import { parseOpeningCardDeclaration } from "../src/opening/declaration.mjs";
import { OPENING_CORE_MODULE_CATALOG } from "../src/opening/module-catalog.mjs";
import {
  createOpeningSessionService,
  projectOpeningSessionState,
} from "../src/opening/session-service.mjs";
import { createDeterministicOpeningConsumer } from "../src/opening/consumer.mjs";
import { createOpeningSessionRepository } from "../src/storage/opening-session-repository.mjs";

function createFakeTavern() {
  let stored = null;
  const tavern = {
    async readGameData({ gameId }) {
      assert.strictEqual(this, tavern);
      assert.equal(gameId, "game-a");
      return stored === null ? null : structuredClone(stored);
    },
    async saveGameData({ gameId, data }) {
      assert.strictEqual(this, tavern);
      assert.equal(gameId, "game-a");
      stored = structuredClone(data);
    },
  };
  return {
    tavern,
    get stored() { return structuredClone(stored); },
  };
}

function cardContext({
  revision = 1,
  profileId = "arrival",
  sourceSelection = "optional",
} = {}) {
  const declaration = {
    schemaVersion: 2,
    kind: "program-driven-card",
    opening: {
      consumer: { id: "flyleaf.opening-consumer", version: 1 },
      profiles: [{
        id: profileId,
        version: "1.0.0",
        title: "抵达",
        sourceSelection,
        modules: {
          required: ["world-state"],
          optional: ["relationship"],
        },
        fields: [
          { key: "player_name", type: "name", label: "称呼" },
          {
            key: "relationship",
            type: "choice",
            label: "关系",
            options: ["new", "known"],
            binding: {
              target: "module",
              module: "relationship",
              path: "standing",
            },
          },
          {
            key: "location",
            type: "text",
            label: "地点",
            binding: {
              target: "module",
              module: "world-state",
              path: "location",
            },
          },
        ],
      }],
    },
  };
  const parsed = parseOpeningCardDeclaration(declaration, {
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
  });
  return {
    gameId: "game-a",
    targetCard: { cardId: "card-a", name: "Card A", identity: {} },
    targetCardRevision: revision,
    targetFingerprint: parsed.fingerprint,
    declaration: parsed.declaration,
    profiles: parsed.profiles,
  };
}

function setup({
  consumer,
  resolveDraftSources,
  ids = ["session-1", "snapshot-1", "request-1", "draft-1"],
} = {}) {
  const host = createFakeTavern();
  const repository = createOpeningSessionRepository({ tavern: host.tavern });
  const idQueue = [...ids];
  const service = createOpeningSessionService({
    repository,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    ...(consumer === undefined ? {} : { consumer }),
    ...(resolveDraftSources === undefined ? {} : { resolveDraftSources }),
    idFactory: () => idQueue.shift(),
    clock: () => 100,
  });
  return { host, repository, service };
}

async function createSavedSession({
  service,
  context = cardContext(),
  values = {
    player_name: "林",
    relationship: "known",
    location: "station",
  },
  sources = [],
} = {}) {
  const created = await service.createOrResume({
    gameId: "game-a",
    cardContext: context,
  });
  const sessionId = created.state.openingSession.openingSessionId;
  const selected = await service.selectProfile({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: created.state.repositoryRevision,
    profileRef: { id: "arrival", version: "1.0.0" },
  });
  const saved = await service.saveDraft({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: selected.repositoryRevision,
    expectedDraftRevision: null,
    draft: {
      draftId: "draft-1",
      values,
      selectedOptionalModules: ["relationship"],
      sources,
    },
  });
  return { context, created, selected, saved, sessionId };
}

test("a new game gets one editable Session bound to the current card", async () => {
  const { service } = setup();
  const context = cardContext();
  const created = await service.createOrResume({
    gameId: "game-a",
    cardContext: context,
  });
  assert.equal(created.created, true);
  assert.equal(created.state.openingSession.status, "editing");
  assert.equal(created.state.openingSession.targetCard.cardId, "card-a");
  assert.equal(created.state.openingSession.openingContract.version, 2);
  const projection = projectOpeningSessionState({
    gameId: "game-a",
    state: created.state,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    cardContext: context,
  });
  assert.equal(projection.binding.state, "current");
  assert.equal(projection.profiles[0].id, "arrival");
  assert.equal(projection.selectedProfile, null);
});

test("a repeated create resumes the same Session", async () => {
  const { service } = setup();
  const context = cardContext();
  const first = await service.createOrResume({ gameId: "game-a", cardContext: context });
  const second = await service.createOrResume({ gameId: "game-a", cardContext: context });
  assert.equal(second.created, false);
  assert.equal(second.reused, true);
  assert.equal(
    second.state.openingSession.openingSessionId,
    first.state.openingSession.openingSessionId,
  );
});

test("Profile selection and Draft save use repository revisions", async () => {
  const { service } = setup();
  const context = cardContext();
  const created = await service.createOrResume({ gameId: "game-a", cardContext: context });
  const sessionId = created.state.openingSession.openingSessionId;
  const selected = await service.selectProfile({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: created.state.repositoryRevision,
    profileRef: { id: "arrival", version: "1.0.0" },
  });
  assert.deepEqual(selected.openingSession.profileRef, {
    id: "arrival",
    version: "1.0.0",
  });
  const saved = await service.saveDraft({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: selected.repositoryRevision,
    expectedDraftRevision: null,
    draft: {
      draftId: "draft-1",
      values: {
        player_name: "林",
        relationship: "known",
        location: "station",
      },
      selectedOptionalModules: ["relationship"],
      sources: [],
    },
  });
  assert.equal(saved.draft.revision, 1);
  assert.deepEqual(saved.draft.values, {
    player_name: "林",
    relationship: "known",
    location: "station",
  });
  assert.deepEqual(saved.draft.modules, {
    "world-state": { location: "station" },
    relationship: { standing: "known" },
  });
});

test("saved Draft can be read back and projected to the browser", async () => {
  const { service } = setup();
  const context = cardContext();
  const created = await service.createOrResume({ gameId: "game-a", cardContext: context });
  const sessionId = created.state.openingSession.openingSessionId;
  const selected = await service.selectProfile({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: created.state.repositoryRevision,
    profileRef: { id: "arrival", version: "1.0.0" },
  });
  const saved = await service.saveDraft({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: selected.repositoryRevision,
    expectedDraftRevision: null,
    draft: {
      draftId: "draft-1",
      values: { player_name: "林", relationship: "new" },
      selectedOptionalModules: ["relationship"],
    },
  });
  const reopened = await service.readState({ gameId: "game-a", cardContext: context });
  const projection = projectOpeningSessionState({
    gameId: "game-a",
    state: reopened,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    cardContext: context,
  });
  assert.equal(projection.selectedProfile.id, "arrival");
  assert.equal(projection.draft.draftId, "draft-1");
  assert.equal(projection.draft.revision, saved.draft.revision);
});

test("a card revision change makes the Session stale and blocks writes", async () => {
  const { service } = setup();
  const context = cardContext({ revision: 1 });
  const created = await service.createOrResume({ gameId: "game-a", cardContext: context });
  await assert.rejects(
    service.readState({
      gameId: "game-a",
      cardContext: cardContext({ revision: 2 }),
    }),
    error => error.code === "OPENING_SESSION_STALE",
  );
  const stored = await service.getStoredState({ gameId: "game-a" });
  const projection = projectOpeningSessionState({
    gameId: "game-a",
    state: stored,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    cardContext: null,
  });
  assert.equal(projection.binding.state, "stale");
  assert.equal(projection.openingSession.status, "stale");
  assert.equal(
    stored.openingSession.openingSessionId,
    created.state.openingSession.openingSessionId,
  );
});

test("a stale Draft revision is rejected without overwriting", async () => {
  const { service } = setup();
  const context = cardContext();
  const created = await service.createOrResume({ gameId: "game-a", cardContext: context });
  const sessionId = created.state.openingSession.openingSessionId;
  const selected = await service.selectProfile({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: created.state.repositoryRevision,
    profileRef: { id: "arrival", version: "1.0.0" },
  });
  const saved = await service.saveDraft({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: selected.repositoryRevision,
    expectedDraftRevision: null,
    draft: { draftId: "draft-1", values: { player_name: "A" } },
  });
  await assert.rejects(
    service.saveDraft({
      gameId: "game-a",
      cardContext: context,
      openingSessionId: sessionId,
      expectedRepositoryRevision: saved.repositoryRevision,
      expectedDraftRevision: null,
      draft: { draftId: "draft-1", values: { player_name: "B" } },
    }),
    error => error.code === "DRAFT_REVISION_CONFLICT",
  );
  const current = await service.getStoredState({ gameId: "game-a" });
  assert.equal(current.draft.values.player_name, "A");
});

test("Profile cannot change after the first Draft", async () => {
  const { service } = setup();
  const context = cardContext();
  const created = await service.createOrResume({ gameId: "game-a", cardContext: context });
  const sessionId = created.state.openingSession.openingSessionId;
  const selected = await service.selectProfile({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: created.state.repositoryRevision,
    profileRef: { id: "arrival", version: "1.0.0" },
  });
  const saved = await service.saveDraft({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: selected.repositoryRevision,
    expectedDraftRevision: null,
    draft: { draftId: "draft-1", values: {} },
  });
  await assert.rejects(
    service.selectProfile({
      gameId: "game-a",
      cardContext: context,
      openingSessionId: sessionId,
      expectedRepositoryRevision: saved.repositoryRevision,
      profileRef: { id: "arrival", version: "1.0.0" },
    }),
    error => error.code === "OPENING_PROFILE_LOCKED",
  );
});

test("unknown Draft fields fail before storage is changed", async () => {
  const { service, host } = setup();
  const context = cardContext();
  const created = await service.createOrResume({ gameId: "game-a", cardContext: context });
  const sessionId = created.state.openingSession.openingSessionId;
  const selected = await service.selectProfile({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: created.state.repositoryRevision,
    profileRef: { id: "arrival", version: "1.0.0" },
  });
  const before = host.stored;
  await assert.rejects(
    service.saveDraft({
      gameId: "game-a",
      cardContext: context,
      openingSessionId: sessionId,
      expectedRepositoryRevision: selected.repositoryRevision,
      expectedDraftRevision: null,
      draft: {
        draftId: "draft-1",
        values: { executable: "forbidden" },
      },
    }),
    error => error.code === "OPENING_FIELD_UNKNOWN",
  );
  assert.deepEqual(host.stored, before);
});

test("freeze reconstructs one deterministic configuration from the saved Draft", async () => {
  const { service, host } = setup();
  const { context, saved, sessionId } = await createSavedSession({ service });
  const frozen = await service.freezeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: saved.repositoryRevision,
  });

  assert.equal(frozen.openingSession.status, "frozen");
  assert.equal(frozen.resolvedSnapshot.status, "frozen");
  assert.equal(frozen.resolvedSnapshot.sourceDraft.draftId, "draft-1");
  assert.match(frozen.resolvedSnapshot.resolvedDigest, /^sha256:[0-9a-f]{64}$/);
  assert.deepEqual(frozen.resolvedSnapshot.configuration, {
    contract: { id: "flyleaf.opening-configuration", version: 2 },
    openingSession: {
      openingSessionId: "session-1",
      draftId: "draft-1",
      draftRevision: 1,
    },
    target: {
      cardId: "card-a",
      cardRevision: 1,
      cardFingerprint: context.targetFingerprint,
    },
    profile: { id: "arrival", version: "1.0.0" },
    consumer: { id: "flyleaf.opening-consumer", version: 1 },
    values: {
      player_name: "林",
      relationship: "known",
      location: "station",
    },
    modules: {
      enabled: ["world-state", "relationship"],
      data: {
        "world-state": { location: "station" },
        relationship: { standing: "known" },
      },
    },
    sources: [],
    initialConditions: {},
  });

  const retried = await service.freezeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: null,
  });
  assert.deepEqual(retried, frozen);
  assert.equal(host.stored.repositoryRevision, frozen.repositoryRevision);
});

test("consume returns one opening_ready Receipt and is idempotent", async () => {
  const { service } = setup();
  const { context, saved, sessionId } = await createSavedSession({ service });
  const frozen = await service.freezeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: saved.repositoryRevision,
  });
  const ready = await service.consumeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: frozen.repositoryRevision,
  });

  assert.equal(ready.openingSession.status, "ready");
  assert.equal(ready.openingSession.consumerRequest.kind, "consume-opening-configuration");
  assert.deepEqual(ready.openingSession.consumerRequest, {
    kind: "consume-opening-configuration",
    schemaVersion: 1,
    openingSessionId: "session-1",
    consumerRequestId: "request-1",
    snapshotId: "snapshot-1",
    resolvedRevision: 1,
    draftId: "draft-1",
    draftRevision: 1,
    resolverVersion: 1,
    resolvedDigest: frozen.resolvedSnapshot.resolvedDigest,
  });
  assert.equal(ready.openingSession.consumerReceipt.phase, "opening_ready");
  assert.equal(
    ready.openingSession.consumerReceipt.resolvedDigest,
    frozen.resolvedSnapshot.resolvedDigest,
  );
  assert.match(
    ready.openingSession.consumerReceipt.readyStateDigest,
    /^sha256:[0-9a-f]{64}$/,
  );
  assert.deepEqual(Object.keys(ready.openingSession.consumerReceipt).sort(), [
    "consumedAt",
    "consumer",
    "consumerRequestId",
    "enabledModules",
    "openingSessionId",
    "phase",
    "profile",
    "readyStateDigest",
    "resolvedDigest",
    "resolvedRevision",
    "schemaVersion",
    "snapshotId",
    "target",
  ]);

  const projection = projectOpeningSessionState({
    gameId: "game-a",
    state: ready,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    cardContext: context,
  });
  assert.equal(projection.openingSession.status, "ready");
  assert.equal(projection.receipt.phase, "opening_ready");
  assert.equal(projection.resolved.snapshotId, "snapshot-1");

  const retried = await service.consumeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: null,
  });
  assert.deepEqual(retried, ready);
});

test("an uncertain consumer result resumes with the same Request", async () => {
  const base = createDeterministicOpeningConsumer();
  let attempts = 0;
  const flaky = {
    id: base.id,
    version: base.version,
    async consume(input) {
      attempts += 1;
      if (attempts === 1) {
        throw Object.assign(new Error("temporary failure"), {
          code: "TEMPORARY_CONSUMER_FAILURE",
        });
      }
      return base.consume(input);
    },
  };
  const { service } = setup({ consumer: flaky });
  const { context, saved, sessionId } = await createSavedSession({ service });
  const frozen = await service.freezeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: saved.repositoryRevision,
  });
  await assert.rejects(
    service.consumeOpening({
      gameId: "game-a",
      cardContext: context,
      openingSessionId: sessionId,
      expectedRepositoryRevision: frozen.repositoryRevision,
    }),
    error => error.code === "TEMPORARY_CONSUMER_FAILURE",
  );
  const uncertain = await service.getStoredState({ gameId: "game-a" });
  assert.equal(uncertain.openingSession.status, "outcome_unknown");
  const requestId = uncertain.openingSession.consumerRequest.consumerRequestId;

  const ready = await service.consumeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: frozen.repositoryRevision,
  });
  assert.equal(attempts, 2);
  assert.equal(ready.openingSession.status, "ready");
  assert.equal(
    ready.openingSession.consumerReceipt.consumerRequestId,
    requestId,
  );
});

test("freeze fails closed when the Draft is incomplete or the card changed", async () => {
  const { service } = setup();
  const { context, saved, sessionId } = await createSavedSession({
    service,
    values: { relationship: "known" },
  });
  await assert.rejects(
    service.freezeOpening({
      gameId: "game-a",
      cardContext: context,
      openingSessionId: sessionId,
      expectedRepositoryRevision: saved.repositoryRevision,
    }),
    error => error.code === "OPENING_FIELD_REQUIRED",
  );

  await assert.rejects(
    service.freezeOpening({
      gameId: "game-a",
      cardContext: cardContext({ revision: 2 }),
      openingSessionId: sessionId,
      expectedRepositoryRevision: saved.repositoryRevision,
    }),
    error => error.code === "OPENING_SESSION_STALE",
  );
});

test("freeze revalidates selected worldbook evidence", async () => {
  const originalSource = {
    sourceId: "source:world-1",
    kind: "standalone-worldbook",
    revision: 1,
    payloadDigest: "sha256:" + "1".repeat(64),
    entryRefs: [{
      id: "sha256:entry-1",
      title: "Entry",
      digest: "sha256:" + "2".repeat(64),
    }],
  };
  let sourceReads = 0;
  const { service } = setup({
    resolveDraftSources: async () => {
      sourceReads += 1;
      return [sourceReads === 1
        ? originalSource
        : {
            ...originalSource,
            revision: 2,
            payloadDigest: "sha256:" + "3".repeat(64),
            entryRefs: [{
              ...originalSource.entryRefs[0],
              digest: "sha256:" + "4".repeat(64),
            }],
          }];
    },
  });
  const context = cardContext({ sourceSelection: "required" });
  const { saved, sessionId } = await createSavedSession({
    service,
    context,
    sources: [originalSource],
  });
  await assert.rejects(
    service.freezeOpening({
      gameId: "game-a",
      cardContext: context,
      openingSessionId: sessionId,
      expectedRepositoryRevision: saved.repositoryRevision,
    }),
    error => error.code === "OPENING_MATERIAL_CHANGED",
  );
});

test("ready Receipt remains historical when the card later changes", async () => {
  const { service } = setup();
  const { context, saved, sessionId } = await createSavedSession({ service });
  const frozen = await service.freezeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: saved.repositoryRevision,
  });
  const ready = await service.consumeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: frozen.repositoryRevision,
  });
  const projection = projectOpeningSessionState({
    gameId: "game-a",
    state: ready,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    cardContext: cardContext({ revision: 2 }),
  });
  assert.equal(projection.binding.state, "stale");
  assert.equal(projection.openingSession.status, "ready");
  assert.equal(projection.receipt.phase, "opening_ready");
});

test("a restarted service reads the same ready Receipt without another Request", async () => {
  const { service, host } = setup();
  const { context, saved, sessionId } = await createSavedSession({ service });
  const frozen = await service.freezeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: saved.repositoryRevision,
  });
  const ready = await service.consumeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: frozen.repositoryRevision,
  });

  const restartedRepository = createOpeningSessionRepository({
    tavern: host.tavern,
  });
  const restartedService = createOpeningSessionService({
    repository: restartedRepository,
    moduleCatalog: OPENING_CORE_MODULE_CATALOG,
    idFactory: () => {
      throw new Error("restart must not allocate another ID");
    },
  });
  const reopened = await restartedService.consumeOpening({
    gameId: "game-a",
    cardContext: context,
    openingSessionId: sessionId,
    expectedRepositoryRevision: null,
  });
  assert.deepEqual(reopened.openingSession.consumerReceipt, ready.openingSession.consumerReceipt);
  assert.equal(reopened.repositoryRevision, ready.repositoryRevision);
});
