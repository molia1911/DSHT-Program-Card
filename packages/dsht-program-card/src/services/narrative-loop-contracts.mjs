export const NARRATIVE_ENTRY_KINDS = Object.freeze([
  "opening",
  "action",
  "chat",
  "narration",
]);

export const NARRATIVE_HISTORY_LIMIT = 24;
export const NARRATIVE_CONTEXT_ENTRIES = 6;
export const NARRATIVE_CHOICES_LIMIT = 4;
export const NARRATIVE_CHOICE_LABEL_LIMIT = 60;
export const NARRATIVE_CHOICE_TEXT_LIMIT = 280;

function narrativeError(code, message, details) {
  const error = new Error(message || code);
  error.code = code;
  if (details !== undefined) error.details = details;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isStringList(value) {
  return Array.isArray(value)
    && value.every(item => typeof item === "string");
}

function allowedActionIds(value) {
  if (Array.isArray(value)) {
    return new Set(value.filter(item => typeof item === "string" && item));
  }
  if (isPlainObject(value)) return new Set(Object.keys(value));
  return new Set();
}

function tryJsonObject(source) {
  try {
    const parsed = JSON.parse(source);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Validates authoritative narrative history without repairing it.
 *
 * Committed GameMode state must fail closed. Normalization belongs to the
 * Profile's explicit migration step, before this helper is called.
 */
export function assertNarrativeHistory(
  history,
  { maxEntries = NARRATIVE_HISTORY_LIMIT } = {},
) {
  if (!Array.isArray(history)
    || !Number.isSafeInteger(maxEntries)
    || maxEntries < 1
    || history.length > maxEntries) {
    throw narrativeError(
      "NARRATIVE_HISTORY_INVALID",
      "Narrative history has an invalid length",
    );
  }
  const ids = new Set();
  let previousStep = -1;
  for (const [index, entry] of history.entries()) {
    if (!isPlainObject(entry)
      || typeof entry.id !== "string"
      || !entry.id
      || ids.has(entry.id)
      || !Number.isSafeInteger(entry.step)
      || entry.step < 0
      || !NARRATIVE_ENTRY_KINDS.includes(entry.kind)
      || typeof entry.playerText !== "string"
      || typeof entry.narration !== "string"
      || !isStringList(entry.executed)
      || !isStringList(entry.rejected)
      || typeof entry.usedAi !== "boolean"
      || (entry.kind === "opening" && entry.step !== 0)
      || entry.step < previousStep) {
      throw narrativeError(
        "NARRATIVE_HISTORY_INVALID",
        "Narrative history contains an invalid entry",
        { index },
      );
    }
    ids.add(entry.id);
    previousStep = entry.step;
  }
  return true;
}

/**
 * Appends one turn while preserving the original opening record.
 *
 * The UI may retain one canonical opening even after older ordinary turns are
 * compacted out of the model context/window.
 */
export function appendNarrativeHistory(
  history,
  entry,
  { maxEntries = NARRATIVE_HISTORY_LIMIT } = {},
) {
  assertNarrativeHistory(history, { maxEntries });
  const next = [...history, structuredClone(entry)];
  assertNarrativeHistory(next, { maxEntries: Number.MAX_SAFE_INTEGER });
  if (next.length <= maxEntries) return next;

  const opening = next[0]?.kind === "opening"
    ? next[0]
    : next.find(item => item.kind === "opening");
  if (!opening) return next.slice(-maxEntries);
  const withoutOpening = next.filter(item => item !== opening);
  return [opening, ...withoutOpening.slice(-(maxEntries - 1))];
}

/**
 * Produces a bounded narrative transcript for an Agent prompt.
 */
export function formatNarrativeHistoryForPrompt(
  history,
  { limit = NARRATIVE_CONTEXT_ENTRIES } = {},
) {
  assertNarrativeHistory(history, { maxEntries: Number.MAX_SAFE_INTEGER });
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw narrativeError(
      "NARRATIVE_HISTORY_CONTEXT_INVALID",
      "Narrative context limit must be a positive integer",
    );
  }
  const records = history.slice(-limit).map(entry => {
    const lines = [];
    if (entry.kind === "opening") {
      lines.push("开场：");
    } else if (entry.kind === "action") {
      lines.push("玩家行动：" + entry.playerText);
    } else if (entry.kind === "chat") {
      lines.push("玩家对话：" + entry.playerText);
    }
    if (entry.narration) lines.push("叙事：" + entry.narration);
    if (entry.executed.length) {
      lines.push("程序结果：" + entry.executed.join("；"));
    }
    return lines.filter(Boolean).join("\n");
  }).filter(Boolean);
  return records.join("\n\n") || "尚无后续剧情。";
}

/**
 * Parses a single JSON object returned by an Agent.
 */
export function parseAgentJsonObject(text) {
  const source = String(text || "").trim();
  if (!source) {
    throw narrativeError(
      "NARRATIVE_AGENT_JSON_INVALID",
      "Agent returned no JSON content",
    );
  }
  const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim();
  const firstBrace = source.indexOf("{");
  const lastBrace = source.lastIndexOf("}");
  const candidates = [
    source,
    fenced,
    firstBrace >= 0 && lastBrace > firstBrace
      ? source.slice(firstBrace, lastBrace + 1)
      : "",
  ].filter((value, index, values) =>
    Boolean(value) && values.indexOf(value) === index);
  for (const candidate of candidates) {
    const parsed = tryJsonObject(candidate);
    if (parsed) return parsed;
  }
  throw narrativeError(
    "NARRATIVE_AGENT_JSON_INVALID",
    "Agent did not return a valid JSON object",
  );
}

/**
 * Validates and sanitizes Agent-generated narrative choices.
 */
export function normalizeNarrativeChoices({
  payload,
  step,
  allowedActions,
  maxChoices = NARRATIVE_CHOICES_LIMIT,
} = {}) {
  if (!isPlainObject(payload)
    || !Array.isArray(payload.choices)
    || !Number.isSafeInteger(step)
    || step < 0
    || !Number.isSafeInteger(maxChoices)
    || maxChoices < 1) {
    throw narrativeError(
      "NARRATIVE_CHOICES_INVALID",
      "Narrative choices payload is invalid",
    );
  }
  const actions = allowedActionIds(allowedActions);
  const seenLabels = new Set();
  const choices = [];
  for (const [index, raw] of payload.choices.entries()) {
    if (choices.length >= maxChoices) break;
    if (!isPlainObject(raw)
      || !["action", "chat"].includes(raw.kind)
      || typeof raw.label !== "string") continue;
    const label = raw.label.trim().slice(0, NARRATIVE_CHOICE_LABEL_LIMIT);
    if (!label || seenLabels.has(label)) continue;

    if (raw.kind === "action") {
      if (typeof raw.action !== "string" || !actions.has(raw.action)) continue;
      choices.push({
        id: `choice-${step}-${index + 1}`,
        kind: "action",
        label,
        action: raw.action,
      });
    } else {
      const text = typeof raw.text === "string"
        ? raw.text.trim().slice(0, NARRATIVE_CHOICE_TEXT_LIMIT)
        : "";
      if (!text) continue;
      choices.push({
        id: `choice-${step}-${index + 1}`,
        kind: "chat",
        label,
        text,
      });
    }
    seenLabels.add(label);
  }
  if (choices.length === 0) {
    throw narrativeError(
      "NARRATIVE_CHOICES_INVALID",
      "Agent returned no usable narrative choices",
    );
  }
  return choices;
}

/**
 * Calls a narration Agent and returns a bounded plain-text response.
 */
export async function requestNarrativeText({
  agent,
  id,
  system,
  prompt,
  signal,
  maxChars = 4_000,
} = {}) {
  if (typeof agent !== "function"
    || typeof id !== "string"
    || !id.trim()
    || typeof system !== "string"
    || typeof prompt !== "string"
    || !Number.isSafeInteger(maxChars)
    || maxChars < 1) {
    throw narrativeError(
      "NARRATIVE_AGENT_REQUEST_INVALID",
      "Narrative Agent request is invalid",
    );
  }
  signal?.throwIfAborted?.();
  const response = await agent({ id, system, prompt, signal });
  signal?.throwIfAborted?.();
  const text = typeof response?.text === "string"
    ? response.text.trim()
    : "";
  if (!text) {
    throw narrativeError(
      "NARRATIVE_AGENT_EMPTY",
      "Narrative Agent returned no text",
    );
  }
  return text.slice(0, maxChars);
}
