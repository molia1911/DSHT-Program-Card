import { createHash } from "node:crypto";

const MAX_OPENING_CHARS = 5_000;
const MAX_ENTRY_CHARS = 2_500;
const MAX_TOTAL_WORLDBOOK_CHARS = 6_000;

function contextError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function abortIfNeeded(signal) {
  signal?.throwIfAborted?.();
}

function text(value, limit) {
  return typeof value === "string"
    ? value.trim().slice(0, limit)
    : "";
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

function openingOptions(data, rawCard) {
  const values = [
    data.first_mes || rawCard?.first_mes,
    ...(Array.isArray(data.alternate_greetings)
      ? data.alternate_greetings
      : []),
  ];
  return values.slice(0, 8).map((value, index) => {
    const opening = text(
      String(value ?? "").replace(/\r\n?/g, "\n"),
      MAX_OPENING_CHARS,
    );
    if (!opening) return null;
    const firstLine = opening
      .split(/\n+/)
      .map(line => line.trim())
      .find(Boolean) || opening;
    return {
      id: index === 0 ? "primary" : "alternate-" + index,
      label: text(firstLine, 60),
      opening,
    };
  }).filter(Boolean);
}

function cardData(rawCard) {
  if (!isPlainObject(rawCard) || !isPlainObject(rawCard.data)) {
    throw contextError(
      "JOURNEY_NARRATIVE_CARD_INVALID",
      "The bound target card has no readable work-version data",
    );
  }
  return rawCard.data;
}

function worldbookContext(data, entryTitles) {
  const entries = data.character_book?.entries;
  const byTitle = new Map();
  const duplicateTitles = new Set();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!isPlainObject(entry) || entry.enabled === false) continue;
    const title = text(entry.comment || entry.name, 160);
    if (!title || !entryTitles.includes(title)) continue;
    if (byTitle.has(title)) duplicateTitles.add(title);
    byTitle.set(title, text(entry.content, MAX_ENTRY_CHARS));
  }
  if (duplicateTitles.size) {
    const error = contextError(
      "JOURNEY_NARRATIVE_WORLDBOOK_AMBIGUOUS",
      "目标卡有重复的已启用世界书标题："
        + [...duplicateTitles].sort().join("、")
        + "。请只保留一个同名条目后再开始。",
    );
    error.details = { titles: [...duplicateTitles].sort() };
    throw error;
  }

  let remaining = MAX_TOTAL_WORLDBOOK_CHARS;
  const selected = [];
  const missing = [];
  for (const title of entryTitles) {
    const content = byTitle.get(title);
    if (!content) {
      missing.push(title);
      continue;
    }
    if (remaining <= 0) {
      missing.push(title);
      continue;
    }
    const bounded = content.slice(0, remaining);
    selected.push({ title, content: bounded });
    remaining -= bounded.length;
  }
  if (missing.length) {
    const error = contextError(
      "JOURNEY_NARRATIVE_WORLDBOOK_MISSING",
      "目标卡缺少可用的世界书条目："
        + missing.join("、")
        + "。请在人物卡中启用并填写同名条目后再开始。",
    );
    error.details = { titles: missing };
    throw error;
  }
  return selected;
}

function entriesFromCardData(data) {
  const entries = data.character_book?.entries;
  return Array.isArray(entries) ? entries : [];
}

function sourceEntryMatches(entry, reference, index) {
  if (!isPlainObject(entry) || !isPlainObject(reference)) return false;
  const candidateSourceUid = entry.sourceUid ?? entry.id;
  if (reference.sourceUid !== undefined
    && candidateSourceUid !== undefined
    && String(candidateSourceUid) !== String(reference.sourceUid)) {
    return false;
  }
  if (reference.ref !== undefined
    && reference.ref !== null
    && entry.ref !== reference.ref) {
    const derivedRef = candidateSourceUid === undefined
      ? "entry:" + index
      : "entry:" + String(candidateSourceUid);
    if (reference.ref !== derivedRef) return false;
  }
  if (reference.sourceUid !== undefined
    && candidateSourceUid === undefined
    && reference.ref !== "entry:" + index) {
    return false;
  }
  const title = text(entry.title || entry.comment || entry.name, 160);
  return !reference.title || title === reference.title;
}

async function selectedMaterialContext({
  tavern,
  data,
  expectedCardId,
  materialSources,
  signal,
}) {
  if (!Array.isArray(materialSources)
    || materialSources.some(source =>
      !isPlainObject(source)
      || typeof source.sourceId !== "string"
      || !source.sourceId.trim()
      || !["card", "standalone"].includes(source.kind)
      || typeof source.path !== "string"
      || !source.path.trim()
      || !Array.isArray(source.entryRefs)
      || source.entryRefs.some(entry =>
        !isPlainObject(entry)
        || typeof entry.entryId !== "string"
        || !entry.entryId.trim()
        || typeof entry.title !== "string"
        || !entry.title.trim()))) {
    throw contextError(
      "JOURNEY_NARRATIVE_SOURCE_INVALID",
      "Journey material selections require stable source, entry, and title references",
    );
  }

  let remaining = MAX_TOTAL_WORLDBOOK_CHARS;
  const selected = [];
  for (const source of materialSources) {
    abortIfNeeded(signal);
    let entries;
    if (source.kind === "card" && source.path === expectedCardId) {
      entries = entriesFromCardData(data);
    } else {
      if (typeof tavern.readWorldbook !== "function") {
        throw contextError(
          "JOURNEY_NARRATIVE_WORLDBOOK_API_UNAVAILABLE",
          "The host cannot reread the selected worldbook source",
        );
      }
      const record = await tavern.readWorldbook({ path: source.path });
      abortIfNeeded(signal);
      if (!isPlainObject(record) || !Array.isArray(record.entries)) {
        throw contextError(
          "JOURNEY_NARRATIVE_WORLDBOOK_SOURCE_INVALID",
          "The host returned an invalid selected worldbook source",
        );
      }
      entries = record.entries;
    }

    for (const reference of source.entryRefs) {
      if (remaining <= 0) {
        throw contextError(
          "JOURNEY_NARRATIVE_WORLDBOOK_BUDGET_EXCEEDED",
          "本局选择的资料超过进入叙事的长度上限，请减少条目后再开始。",
        );
      }
      const entry = entries.find((candidate, index) =>
        candidate?.enabled !== false
        && sourceEntryMatches(candidate, reference, index));
      const content = text(entry?.content, MAX_ENTRY_CHARS);
      if (!entry || !content) {
        throw contextError(
          "JOURNEY_NARRATIVE_WORLDBOOK_MISSING",
          "本局选择的世界书条目已不可用：" + reference.title,
        );
      }
      if (typeof reference.payloadDigest === "string"
        && reference.payloadDigest !== sha256(String(entry.content ?? ""))) {
        throw contextError(
          "JOURNEY_NARRATIVE_WORLDBOOK_CHANGED",
          "本局选择的世界书条目在开始前发生变化，请重新确认：" + reference.title,
        );
      }
      const bounded = content.slice(0, remaining);
      selected.push({
        title: text(reference.title, 160),
        content: bounded,
      });
      remaining -= bounded.length;
    }
  }
  return selected;
}

function fingerprint(context) {
  return "sha256:" + createHash("sha256")
    .update(JSON.stringify(context))
    .digest("hex");
}

/**
 * Test-only reader for the fixture-card browser flow.
 *
 * It reads only the card already bound to the DSH game and returns the opening,
 * character fields, and explicitly requested worldbook entries. It is not a
 * general Product One parser and must not be treated as one.
 */
export function createJourneyNarrativeContextReader({ tavern } = {}) {
  if (!tavern
    || typeof tavern.getGameCardId !== "function"
    || typeof tavern.cardRevision !== "function"
    || typeof tavern.readCardRaw !== "function") {
    throw new TypeError(
      "Journey narrative context requires getGameCardId, cardRevision, and readCardRaw",
    );
  }

  return async function readJourneyNarrativeContext({
    gameId,
    expectedCardId,
    expectedCardRevision,
    entryTitles,
    materialSources,
    openingId = "primary",
    signal,
  } = {}) {
    abortIfNeeded(signal);
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw contextError(
        "JOURNEY_NARRATIVE_GAME_INVALID",
        "Journey narrative context requires a non-empty gameId",
      );
    }
    if (!Array.isArray(entryTitles)
      || entryTitles.some(title => typeof title !== "string" || !title.trim())) {
      throw contextError(
        "JOURNEY_NARRATIVE_ENTRY_LIST_INVALID",
        "Journey narrative context requires a string list of worldbook titles",
      );
    }
    if (new Set(entryTitles).size !== entryTitles.length) {
      throw contextError(
        "JOURNEY_NARRATIVE_ENTRY_LIST_INVALID",
        "Journey narrative context requires unique worldbook titles",
      );
    }
    if (typeof openingId !== "string"
      || !/^(primary|alternate-[1-7])$/.test(openingId)) {
      throw contextError(
        "JOURNEY_NARRATIVE_OPENING_INVALID",
        "Journey narrative context requires a supported opening ID",
      );
    }
    const cardId = await tavern.getGameCardId({ gameId });
    abortIfNeeded(signal);
    if (cardId !== expectedCardId) {
      throw contextError(
        "JOURNEY_NARRATIVE_CARD_CHANGED",
        "The game-bound target card changed after initialization",
      );
    }
    const revisionBefore = await tavern.cardRevision({ card: cardId });
    abortIfNeeded(signal);
    if (revisionBefore !== expectedCardRevision) {
      throw contextError(
        "JOURNEY_NARRATIVE_CARD_CHANGED",
        "The target card revision changed after initialization",
      );
    }
    const rawCard = await tavern.readCardRaw({ card: cardId });
    abortIfNeeded(signal);
    const data = cardData(rawCard);
    const revisionAfter = await tavern.cardRevision({ card: cardId });
    abortIfNeeded(signal);
    if (revisionAfter !== revisionBefore) {
      throw contextError(
        "JOURNEY_NARRATIVE_CARD_CHANGED",
        "The target card changed while narrative context was being read",
      );
    }

    const selectedOpening = openingOptions(data, rawCard)
      .find(option => option.id === openingId);
    if (!selectedOpening) {
      throw contextError(
        "JOURNEY_NARRATIVE_OPENING_MISSING",
        "The target card no longer contains the selected opening",
      );
    }
    const core = {
      cardName: text(data.name || rawCard.name, 200),
      openingId: selectedOpening.id,
      openingLabel: selectedOpening.label,
      opening: selectedOpening.opening,
      description: text(data.description, 1_500),
      personality: text(data.personality, 1_500),
      scenario: text(data.scenario, 1_500),
      worldbook: Array.isArray(materialSources) && materialSources.length
        ? await selectedMaterialContext({
            tavern,
            data,
            expectedCardId,
            materialSources,
            signal,
          })
        : worldbookContext(data, entryTitles),
    };
    return {
      cardId,
      cardRevision: revisionBefore,
      fingerprint: fingerprint(core),
      ...core,
    };
  };
}
