import { createOpeningSessionContainerRegistrationAdvanceAdapter } from "./game-mode-container-registration-advance-adapter.mjs";

function routerError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

/**
 * Composes the currently supported V3 GameMode advance operations.
 *
 * Container registration is a one-time post-create handshake. Initialization
 * Requests are delegated to the trusted server-side Initialization Advance
 * Adapter. No generic or unknown action is passed through.
 */
export function createOpeningSessionGameModeAdvanceRouter({
  lifecycleService,
  initializationAdvance,
  reconciliationAdvance,
  playableAdvance,
} = {}) {
  if (typeof initializationAdvance !== "function") {
    throw new TypeError("GameMode Advance Router requires initializationAdvance");
  }
  const registerContainer = createOpeningSessionContainerRegistrationAdvanceAdapter({
    lifecycleService,
  });

  return async function advanceOpeningSessionGameMode(context = {}) {
    const kind = context.input?.kind;
    if (kind === "register-opening-session") {
      return registerContainer(context);
    }
    if (kind === "initialize-opening-session") {
      return initializationAdvance(context);
    }
    if (kind === "reconcile-opening-session") {
      if (typeof reconciliationAdvance !== "function") {
        throw routerError(
          "GAME_MODE_RECONCILIATION_UNAVAILABLE",
          "Opening Session success reconciliation is not configured",
        );
      }
      return reconciliationAdvance(context);
    }
    if (context.state?.lifecycle?.phase === "playable") {
      if (typeof playableAdvance !== "function") {
        throw routerError(
          "GAME_MODE_PLAYABLE_ADVANCE_UNAVAILABLE",
          "Playable Profile actions are not configured",
        );
      }
      return playableAdvance(context);
    }
    throw routerError(
      "GAME_MODE_ACTION_UNSUPPORTED",
      "Only container registration, initialization, success reconciliation, and actions in a playable Profile are supported",
    );
  };
}
