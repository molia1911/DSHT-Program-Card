import assert from "node:assert/strict";
import test from "node:test";

import {
  appendNarrativeHistory,
  assertNarrativeHistory,
  formatNarrativeHistoryForPrompt,
  normalizeNarrativeChoices,
  parseAgentJsonObject,
  requestNarrativeText,
} from "../src/services/narrative-loop-contracts.mjs";

function entry(step, kind = "chat", overrides = {}) {
  return {
    id: `step-${step}`,
    step,
    kind,
    playerText: kind === "opening" ? "" : `玩家第 ${step} 步`,
    narration: `叙事第 ${step} 步`,
    executed: [],
    rejected: [],
    usedAi: kind !== "opening",
    ...overrides,
  };
}

test("narrative history keeps the canonical opening while compacting old turns", () => {
  const opening = entry(0, "opening", { id: "opening" });
  const history = [
    opening,
    ...Array.from({ length: 23 }, (_, index) => entry(index + 1)),
  ];
  const next = appendNarrativeHistory(history, entry(24), { maxEntries: 24 });
  assert.equal(next.length, 24);
  assert.deepEqual(next[0], opening);
  assert.equal(next[1].step, 2);
  assert.equal(next.at(-1).step, 24);
});

test("narrative history rejects duplicate IDs and regressing steps", () => {
  assert.throws(
    () => assertNarrativeHistory([entry(1), entry(2, "chat", { id: "step-1" })]),
    error => error?.code === "NARRATIVE_HISTORY_INVALID",
  );
  assert.throws(
    () => assertNarrativeHistory([entry(2), entry(1)]),
    error => error?.code === "NARRATIVE_HISTORY_INVALID",
  );
});

test("bounded narrative prompt text uses only recent committed turns", () => {
  const opening = entry(0, "opening", { id: "opening" });
  const history = [
    opening,
    entry(1),
    entry(2, "action", { executed: ["关系从试探推进到靠近"] }),
    entry(3),
  ];
  const text = formatNarrativeHistoryForPrompt(history, { limit: 2 });
  assert.doesNotMatch(text, /第 1 步/);
  assert.match(text, /玩家行动：玩家第 2 步/);
  assert.match(text, /程序结果：关系从试探推进到靠近/);
  assert.match(text, /玩家对话：玩家第 3 步/);
});

test("Agent JSON parsing accepts direct and fenced objects but rejects arrays", () => {
  assert.deepEqual(parseAgentJsonObject('{"ok":true}'), { ok: true });
  assert.deepEqual(
    parseAgentJsonObject('```json\n{"choices":[]}\n```'),
    { choices: [] },
  );
  assert.throws(
    () => parseAgentJsonObject("[]"),
    error => error?.code === "NARRATIVE_AGENT_JSON_INVALID",
  );
});

test("generated choices bind only to allowed program actions and valid chat", () => {
  const choices = normalizeNarrativeChoices({
    step: 3,
    allowedActions: { ask: {}, continue: {} },
    payload: {
      choices: [
        { kind: "action", label: "问她", action: "ask" },
        { kind: "action", label: "未知动作", action: "unknown" },
        { kind: "chat", label: "换个话题", text: "先别急着决定。" },
        { kind: "chat", label: "问她", text: "重复标签不会进入结果。" },
      ],
    },
  });
  assert.deepEqual(choices, [{
    id: "choice-3-1",
    kind: "action",
    label: "问她",
    action: "ask",
  }, {
    id: "choice-3-3",
    kind: "chat",
    label: "换个话题",
    text: "先别急着决定。",
  }]);
});

test("narrative Agent text is bounded and cancellation is checked before and after", async () => {
  const controller = new AbortController();
  let received;
  const text = await requestNarrativeText({
    agent: async request => {
      received = request;
      return { text: "  Scene text.  " };
    },
    id: "narrative-director",
    system: "system",
    prompt: "prompt",
    signal: controller.signal,
    maxChars: 8,
  });
  assert.equal(text, "Scene te");
  assert.equal(received.id, "narrative-director");
  assert.equal(received.signal, controller.signal);

  controller.abort(new Error("cancelled"));
  await assert.rejects(
    requestNarrativeText({
      agent: async () => ({ text: "late" }),
      id: "narrative-director",
      system: "system",
      prompt: "prompt",
      signal: controller.signal,
    }),
    /cancelled/,
  );
});

test("narrative Agent text fails closed when the response is empty", async () => {
  await assert.rejects(
    requestNarrativeText({
      agent: async () => ({ text: " " }),
      id: "narrative-director",
      system: "system",
      prompt: "prompt",
    }),
    error => error?.code === "NARRATIVE_AGENT_EMPTY",
  );
});
