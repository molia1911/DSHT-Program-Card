import test from "node:test";
import assert from "node:assert/strict";

import {
  initializationReceiptSemanticErrors,
} from "../src/services/initialization-receipt-validation.mjs";

function validRequest() {
  return {
    kind: "initialize-opening-session",
    schemaVersion: 1,
    openingSessionId: "os-001",
    initializationRequestId: "init-001",
    gameModeActionId: "dsh-action-001",
    resolvedSnapshotId: "roc-001",
    resolvedRevision: 2,
    draftId: "draft-001",
    draftRevision: 8,
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "a".repeat(64),
  };
}

function validResolvedConfiguration(request = validRequest()) {
  return {
    openingSession: {
      openingSessionId: request.openingSessionId,
      draftId: request.draftId,
      draftRevision: request.draftRevision,
    },
    target: {
      cardId: "card-001",
      cardRevision: "r1",
      runtime: {
        kind: "dsh-game-mode",
        providerKey: "flyleaf-program:life-simulation",
        gameModeVersion: 1,
        adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
      },
    },
    profile: { id: "life-simulation", version: "1.0.0" },
    modules: {
      enabled: ["world-state", "character-state"],
      data: { "world-state": {}, "character-state": {} },
    },
    entities: {
      instantiate: [{
        localId: "player-character",
        kind: "person",
        schemaVersion: 1,
        data: {},
      }],
      referenceOnly: [{
        localId: "mentioned-person",
        kind: "person",
        schemaVersion: 1,
        data: {},
      }],
    },
  };
}

function validReceipt(request = validRequest()) {
  const {
    initializationRequestId,
    gameModeActionId,
    resolvedSnapshotId,
    resolvedRevision,
    draftId,
    draftRevision,
    resolverVersion,
    resolvedDigest,
  } = request;
  return {
    schemaVersion: 1,
    phase: "playable",
    openingSessionId: request.openingSessionId,
    target: { cardId: "card-001", cardRevision: "r1" },
    provider: {
      providerKey: "flyleaf-program:life-simulation",
      gameModeVersion: 1,
      adapterContract: { id: "flyleaf.runtime-adapter", version: 1 },
    },
    profile: { id: "life-simulation", version: "1.0.0" },
    initialization: {
      initializationRequestId,
      gameModeActionId,
      resolvedSnapshotId,
      resolvedRevision,
      draftId,
      draftRevision,
      resolverVersion,
      resolvedDigest,
    },
    enabledModules: ["world-state", "character-state"],
    entityBindings: [{
      localId: "player-character",
      runtimeEntityId: "person-001",
      kind: "person",
    }],
    initializedAt: 100,
  };
}

function createContext() {
  const request = validRequest();
  return {
    request,
    receipt: validReceipt(request),
    resolvedConfiguration: validResolvedConfiguration(request),
    gameModeState: {
      openingSessionId: request.openingSessionId,
      lifecycle: { phase: "playable" },
    },
    runtimeEntityRegistry: {
      "person-001": { kind: "person" },
    },
  };
}

function errors(context) {
  return initializationReceiptSemanticErrors(context);
}

test("valid Receipt matches Request, frozen configuration, GameMode and registered entities", () => {
  assert.deepEqual(errors(createContext()), []);
});

test("Receipt must match the Opening Session across all sources", () => {
  const context = createContext();
  context.receipt.openingSessionId = "os-other";
  assert.ok(errors(context).includes("RECEIPT_SESSION_MISMATCH"));
});

test("Receipt is not authoritative when GameMode is not playable", () => {
  const context = createContext();
  context.gameModeState.lifecycle.phase = "opening_pending";
  assert.ok(errors(context).includes("GAME_MODE_NOT_PLAYABLE"));
});

test("Receipt initialization identity must match the Request", () => {
  const context = createContext();
  context.receipt.initialization.resolvedDigest = "sha256:" + "b".repeat(64);
  assert.ok(errors(context).includes("RECEIPT_REQUEST_BINDING_MISMATCH"));
  context.receipt.initialization.resolvedDigest = context.request.resolvedDigest;
  context.receipt.initialization.gameModeActionId = "dsh-action-other";
  assert.ok(errors(context).includes("RECEIPT_REQUEST_BINDING_MISMATCH"));
});

test("Resolved Configuration opening-session Draft binding must match the Request", () => {
  const context = createContext();
  context.resolvedConfiguration.openingSession.draftRevision += 1;
  assert.ok(errors(context).includes("RECEIPT_RESOLVED_DRAFT_BINDING_MISMATCH"));
  context.resolvedConfiguration.openingSession.draftRevision = context.request.draftRevision;
  context.resolvedConfiguration.openingSession.draftId = "draft-other";
  assert.ok(errors(context).includes("RECEIPT_RESOLVED_DRAFT_BINDING_MISMATCH"));
});

test("Receipt target must match the frozen Resolved Configuration", () => {
  const context = createContext();
  context.receipt.target.cardRevision = "older-revision";
  assert.ok(errors(context).includes("RECEIPT_TARGET_MISMATCH"));
});

test("Receipt Provider and adapter contract must match target runtime", () => {
  const context = createContext();
  context.receipt.provider.providerKey = "other:provider";
  assert.ok(errors(context).includes("RECEIPT_PROVIDER_MISMATCH"));
});

test("Receipt Profile must match the selected Profile", () => {
  const context = createContext();
  context.receipt.profile.version = "2.0.0";
  assert.ok(errors(context).includes("RECEIPT_PROFILE_MISMATCH"));
});

test("Receipt enabled Modules must exactly match Resolved Configuration", () => {
  const context = createContext();
  context.receipt.enabledModules.splice(1, 1);
  assert.ok(errors(context).includes("RECEIPT_MODULE_SET_MISMATCH"));
});

test("Receipt entity bindings must match only instantiated local IDs", () => {
  const context = createContext();
  context.receipt.entityBindings[0].localId = "mentioned-person";
  assert.ok(errors(context).includes("RECEIPT_ENTITY_BINDING_SET_MISMATCH"));
});

test("Receipt entity binding kind must match the declared entity kind", () => {
  const context = createContext();
  context.receipt.entityBindings[0].kind = "place";
  context.runtimeEntityRegistry["person-001"].kind = "place";
  assert.ok(errors(context).includes("RECEIPT_ENTITY_KIND_MISMATCH"));
});

test("Runtime entity IDs must be unique", () => {
  const context = createContext();
  context.resolvedConfiguration.entities.instantiate.push({
    localId: "side-character",
    kind: "person",
    schemaVersion: 1,
    data: {},
  });
  context.receipt.entityBindings.push({
    localId: "side-character",
    runtimeEntityId: "person-001",
    kind: "person",
  });
  assert.ok(errors(context).includes("RECEIPT_RUNTIME_ENTITY_ID_DUPLICATE"));
});

test("Receipt must reference entities registered in GameMode", () => {
  const context = createContext();
  context.runtimeEntityRegistry = {};
  assert.ok(errors(context).includes("RECEIPT_RUNTIME_ENTITY_NOT_REGISTERED"));
});

test("Registered runtime entity kind must match the Receipt binding", () => {
  const context = createContext();
  context.runtimeEntityRegistry["person-001"].kind = "place";
  assert.ok(errors(context).includes("RECEIPT_RUNTIME_ENTITY_KIND_MISMATCH"));
});
