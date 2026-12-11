import assert from "node:assert/strict";
import test from "node:test";

import {
  createNarrativeDirector,
} from "../src/services/narrative-director.mjs";

test("Narrative Director binds the host Agent to bounded narration", async () => {
  const controller = new AbortController();
  let received;
  const director = createNarrativeDirector({
    agent: async request => {
      received = request;
      return { text: "  一段场景正文。  " };
    },
  });

  const text = await director.narrate({
    id: "profile-narrator",
    system: "system",
    prompt: "prompt",
    signal: controller.signal,
    maxChars: 8,
    agent: async () => ({ text: "must not override" }),
  });

  assert.equal(text, "一段场景正文。");
  assert.equal(received.id, "profile-narrator");
  assert.equal(received.system, "system");
  assert.equal(received.prompt, "prompt");
  assert.equal(received.signal, controller.signal);
});

test("Narrative Director parses and validates contextual choices", async () => {
  const director = createNarrativeDirector({
    agent: async () => ({
      text: JSON.stringify({
        choices: [
          { kind: "action", label: "问她", action: "ask" },
          { kind: "action", label: "伪造动作", action: "unknown" },
          { kind: "chat", label: "先听听", text: "先别急着决定。" },
        ],
      }),
    }),
  });

  const choices = await director.suggestChoices({
    id: "profile-choice-advisor",
    system: "system",
    prompt: "prompt",
    step: 4,
    allowedActions: { ask: {} },
  });

  assert.deepEqual(choices, [{
    id: "choice-4-1",
    kind: "action",
    label: "问她",
    action: "ask",
  }, {
    id: "choice-4-3",
    kind: "chat",
    label: "先听听",
    text: "先别急着决定。",
  }]);
});

test("Narrative Director requires a trusted host Agent callback", () => {
  assert.throws(
    () => createNarrativeDirector({ agent: null }),
    error => error?.code === "NARRATIVE_DIRECTOR_AGENT_INVALID",
  );
});
