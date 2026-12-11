import {
  normalizeNarrativeChoices,
  parseAgentJsonObject,
  requestNarrativeText,
} from "./narrative-loop-contracts.mjs";

function directorError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

/**
 * Binds one host GameMode Agent callback to the two production narrative
 * operations: bounded narration and validated contextual choices.
 *
 * Profile Packs still own prompt content and program semantics. This seam owns
 * the Agent call shape and the invariants that must not be reimplemented by
 * every Profile.
 */
export function createNarrativeDirector({ agent } = {}) {
  if (typeof agent !== "function") {
    throw directorError(
      "NARRATIVE_DIRECTOR_AGENT_INVALID",
      "Narrative Director requires the host GameMode agent callback",
    );
  }

  return Object.freeze({
    narrate({
      id,
      system,
      prompt,
      signal,
      maxChars,
    } = {}) {
      return requestNarrativeText({
        agent,
        id,
        system,
        prompt,
        signal,
        ...(maxChars === undefined ? {} : { maxChars }),
      });
    },

    async suggestChoices({
      id,
      system,
      prompt,
      signal,
      maxChars = 8_000,
      step,
      allowedActions,
      maxChoices,
    } = {}) {
      const text = await requestNarrativeText({
        agent,
        id,
        system,
        prompt,
        signal,
        maxChars,
      });
      return normalizeNarrativeChoices({
        payload: parseAgentJsonObject(text),
        step,
        allowedActions,
        ...(maxChoices === undefined ? {} : { maxChoices }),
      });
    },
  });
}
