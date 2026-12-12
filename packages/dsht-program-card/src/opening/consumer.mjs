import {
  deterministicReadyStateDigest,
  OPENING_CONSUMER_REF,
  resolvedOpeningConfigurationDigest,
} from "./completion.mjs";

function consumerError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

/**
 * The Phase 1 consumer intentionally has no playable side effects. It
 * verifies the reconstructed configuration and returns a deterministic ready
 * state digest. The Session Service owns the durable Request and Receipt.
 */
export function createDeterministicOpeningConsumer() {
  return Object.freeze({
    ...OPENING_CONSUMER_REF,
    async consume({ request, configuration, signal } = {}) {
      signal?.throwIfAborted?.();
      const digest = resolvedOpeningConfigurationDigest(configuration);
      if (request?.resolvedDigest !== digest) {
        throw consumerError(
          "OPENING_CONSUMER_DIGEST_MISMATCH",
          "Frozen configuration digest does not match the Opening Request",
        );
      }
      signal?.throwIfAborted?.();
      return {
        accepted: true,
        readyStateDigest: deterministicReadyStateDigest({ request }),
      };
    },
  });
}

