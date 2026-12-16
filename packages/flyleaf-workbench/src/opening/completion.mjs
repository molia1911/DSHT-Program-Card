import { createHash } from "node:crypto";

import {
  computeResolvedOpeningConfigurationDigest,
} from "../services/resolved-opening-configuration-resolver.mjs";
import {
  cloneJsonValue,
  isPlainObject,
} from "./json-value.mjs";

export const OPENING_CONFIGURATION_CONTRACT = Object.freeze({
  id: "flyleaf.opening-configuration",
  version: 2,
});

export const OPENING_CONSUMER_REF = Object.freeze({
  id: "flyleaf.opening-consumer",
  version: 1,
});

export const OPENING_RESOLVER_VERSION = 1;

function completionError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function prefixedSha256(value) {
  return "sha256:" + createHash("sha256")
    .update(value, "utf8")
    .digest("hex");
}

function assertOpaqueId(value, message) {
  if (typeof value !== "string"
    || !value.trim()
    || value.length > 128) {
    throw completionError("OPENING_COMPLETION_ID_INVALID", message);
  }
}

export function buildResolvedOpeningConfiguration({
  session,
  draft,
  profile,
} = {}) {
  if (!isPlainObject(session)
    || !isPlainObject(draft)
    || !isPlainObject(profile)
    || !isPlainObject(session.targetCard)
    || !isPlainObject(session.openingDeclaration?.opening?.consumer)) {
    throw completionError(
      "OPENING_CONFIGURATION_INPUT_INVALID",
      "Opening configuration requires a Session, Draft, Profile, and Consumer declaration",
    );
  }
  const declaredConsumer = session.openingDeclaration.opening.consumer;
  if (declaredConsumer.id !== OPENING_CONSUMER_REF.id
    || declaredConsumer.version !== OPENING_CONSUMER_REF.version) {
    throw completionError(
      "OPENING_CONSUMER_UNSUPPORTED",
      "The card does not declare the supported opening consumer",
    );
  }
  const configuration = {
    contract: { ...OPENING_CONFIGURATION_CONTRACT },
    openingSession: {
      openingSessionId: session.openingSessionId,
      draftId: draft.draftId,
      draftRevision: draft.revision,
    },
    target: {
      cardId: session.targetCard.cardId,
      cardRevision: cloneJsonValue(session.targetCardRevision),
      ...(session.targetFingerprint
        ? { cardFingerprint: session.targetFingerprint }
        : {}),
    },
    profile: {
      id: profile.id,
      version: profile.version,
    },
    consumer: { ...OPENING_CONSUMER_REF },
    values: cloneJsonValue(draft.values),
    modules: {
      enabled: [...draft.enabledModules],
      data: cloneJsonValue(draft.modules),
    },
    sources: cloneJsonValue(draft.sources),
    initialConditions: cloneJsonValue(draft.initialConditions),
  };
  return cloneJsonValue(configuration);
}

export function resolvedOpeningConfigurationDigest(configuration) {
  return computeResolvedOpeningConfigurationDigest(configuration);
}

export function buildOpeningConsumerRequest({
  session,
  snapshot,
  consumerRequestId,
} = {}) {
  assertOpaqueId(consumerRequestId, "Consumer Request ID must be opaque");
  if (!isPlainObject(session)
    || !isPlainObject(snapshot)
    || snapshot.status !== "frozen"
    || !isPlainObject(snapshot.sourceDraft)) {
    throw completionError(
      "OPENING_SNAPSHOT_INVALID",
      "A frozen Snapshot is required before creating an Opening Request",
    );
  }
  return {
    kind: "consume-opening-configuration",
    schemaVersion: 1,
    openingSessionId: session.openingSessionId,
    consumerRequestId,
    snapshotId: snapshot.resolvedSnapshotId,
    resolvedRevision: snapshot.resolvedRevision,
    draftId: snapshot.sourceDraft.draftId,
    draftRevision: snapshot.sourceDraft.draftRevision,
    resolverVersion: snapshot.resolverVersion,
    resolvedDigest: snapshot.resolvedDigest,
  };
}

export function deterministicReadyStateDigest({ request } = {}) {
  if (!isPlainObject(request)) {
    throw completionError(
      "OPENING_CONSUMER_REQUEST_INVALID",
      "Ready state digest requires an Opening Request",
    );
  }
  return prefixedSha256(JSON.stringify([
    "flyleaf.opening-ready-state",
    1,
    request.openingSessionId,
    request.consumerRequestId,
    request.snapshotId,
    request.resolvedRevision,
    request.resolvedDigest,
  ]));
}

export function validateConsumerReadyResult(value) {
  if (!isPlainObject(value)
    || value.accepted !== true
    || typeof value.readyStateDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(value.readyStateDigest)) {
    throw completionError(
      "OPENING_CONSUMER_RESULT_INVALID",
      "Opening Consumer must return accepted=true and a SHA-256 ready state digest",
    );
  }
  return { readyStateDigest: value.readyStateDigest };
}

export function buildOpeningReceipt({
  request,
  configuration,
  readyStateDigest,
  consumedAt,
} = {}) {
  if (!isPlainObject(request)
    || !isPlainObject(configuration)
    || typeof readyStateDigest !== "string"
    || !/^sha256:[0-9a-f]{64}$/.test(readyStateDigest)
    || !Number.isSafeInteger(consumedAt)
    || consumedAt < 0) {
    throw completionError(
      "OPENING_RECEIPT_INPUT_INVALID",
      "Opening Receipt requires a Request, configuration, ready digest, and timestamp",
    );
  }
  return {
    schemaVersion: 1,
    phase: "opening_ready",
    openingSessionId: request.openingSessionId,
    consumerRequestId: request.consumerRequestId,
    snapshotId: request.snapshotId,
    resolvedRevision: request.resolvedRevision,
    resolvedDigest: request.resolvedDigest,
    target: {
      cardId: configuration.target.cardId,
      cardRevision: cloneJsonValue(configuration.target.cardRevision),
    },
    profile: {
      id: configuration.profile.id,
      version: configuration.profile.version,
    },
    consumer: {
      id: configuration.consumer.id,
      version: configuration.consumer.version,
    },
    enabledModules: [...configuration.modules.enabled],
    readyStateDigest,
    consumedAt,
  };
}

