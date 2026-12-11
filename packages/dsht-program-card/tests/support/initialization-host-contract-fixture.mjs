/**
 * A small in-memory model of the documented DSH GameMode prepare boundary.
 * A returned candidate is not a host persistence commit.
 */
export function createDocumentedGameModePrepareFixture({ continueOnCancelled = false } = {}) {
  if (typeof continueOnCancelled !== "boolean") {
    throw new TypeError("continueOnCancelled must be a boolean");
  }
  return Object.freeze({
    async prepareAdvance({ provider, gameId, state, input, signal, agent }) {
      if (!provider || typeof provider.advance !== "function") {
        throw contractError("GAME_MODE_CALL_INVALID", "A GameMode provider with advance is required");
      }
      if (!isPlainObject(provider.manifest)) {
        throw contractError("GAME_MODE_CALL_INVALID", "A GameMode provider Manifest is required");
      }
      if (typeof gameId !== "string" || !gameId.trim()
        || !isPlainObject(state)
        || !isPlainObject(input)) {
        throw contractError("GAME_MODE_CALL_INVALID", "GameMode prepare requires gameId, state and non-null input");
      }
      signal?.throwIfAborted?.();

      const authoritativeState = structuredClone(state);
      const authoritativeInput = structuredClone(input);
      const operation = raceCancellation(
        () => Promise.resolve().then(() => provider.advance({
          gameId,
          state: authoritativeState,
          input: authoritativeInput,
          signal,
          agent,
        })),
        signal,
        { continueOnCancelled },
      );
      operation.catch(() => {});
      signal?.throwIfAborted?.();
      if (signal?.aborted) {
        throw contractCancellationError();
      }
      const result = await operation;
      if (!candidateShapeIsValid(result)) {
        throw contractError("GAME_MODE_RESULT_INVALID", "GameMode advance must return candidate state with optional events");
      }
      return {
        state: structuredClone(result.state),
        events: result.events === undefined ? [] : structuredClone(result.events),
      };
    },
  });
}

function candidateShapeIsValid(result) {
  return isPlainObject(result)
    && isPlainObject(result.state)
    && (result.events === undefined || Array.isArray(result.events));
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

async function raceCancellation(callProvider, signal, { continueOnCancelled }) {
  if (!signal) return callProvider();
  if (typeof signal.addEventListener !== "function") {
    throw new TypeError("GameMode prepare requires an AbortSignal-compatible signal");
  }
  const operation = Promise.resolve().then(callProvider);
  operation.catch(() => {});
  return new Promise((resolve, reject) => {
    let settled = false;
    let abortListener;
    const finish = callback => value => {
      if (settled) return;
      settled = true;
      signal.removeEventListener?.("abort", abortListener);
      callback(value);
    };
    abortListener = () => finish(reject)(contractCancellationError());
    operation.then(finish(resolve), finish(reject));
    signal.addEventListener("abort", abortListener, { once: true });
  });
}

function contractError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function contractCancellationError() {
  const error = new Error("GameMode operation was cancelled");
  error.name = "AbortError";
  return error;
}
