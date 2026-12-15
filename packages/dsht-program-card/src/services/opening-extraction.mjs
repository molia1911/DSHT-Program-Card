import { createHash } from "node:crypto";

import { MAX_OPENINGS } from "./opening-presets.mjs";
import {
  cleanStructuredValue,
  extractStructuredOpeningFields,
  structuredSituationSummary as stateSituationSummary,
  structuredTimeLabel as stateTimeLabel,
} from "./opening-state-hints.mjs";

export const OPENING_EXTRACTION_SCHEMA_VERSION = 1;
export const OPENING_EXTRACTION_RULE_VERSION = "opening-extraction-rules-v3";

const MAX_CANDIDATES_PER_SLOT = 3;
const MAX_EVIDENCE_REFS_PER_CANDIDATE = 3;
const MAX_EVIDENCE_REFS_PER_FIELD = 6;
const MAX_AI_INPUT_CHARS = 6000;
const MAX_SOURCES = 6;
const MAX_ENTRIES = 8;
const MAX_ENTRY_SCAN_TEXT = 12000;
const MAX_SITUATION = 240;
const PLACEHOLDER_OPEN = "{" + "{";
const PLACEHOLDER_CLOSE = "}" + "}";

const ORIGINS = Object.freeze([
  "card",
  "worldbook",
  "derived",
  "player",
]);
const STATUSES = Object.freeze([
  "ready",
  "ambiguous",
  "missing",
  "unsupported",
]);

export const OPENING_EXTRACTION_SLOT_CATALOG = Object.freeze([
  Object.freeze({
    slotId: "protagonist.displayName",
    group: "protagonist",
    label: "玩家称呼",
    required: true,
    valueType: "text",
    maxLength: 120,
    aiEligible: false,
  }),
  Object.freeze({
    slotId: "protagonist.identity",
    group: "protagonist",
    label: "玩家身份",
    required: false,
    valueType: "text",
    maxLength: 240,
    aiEligible: true,
  }),
  Object.freeze({
    slotId: "scene.location",
    group: "scene",
    label: "开场地点",
    required: true,
    valueType: "text",
    maxLength: 240,
    aiEligible: true,
  }),
  Object.freeze({
    slotId: "scene.time",
    group: "scene",
    label: "开场时间",
    required: false,
    valueType: "text",
    maxLength: 160,
    aiEligible: true,
  }),
  Object.freeze({
    slotId: "scene.situation",
    group: "scene",
    label: "开场情境",
    required: true,
    valueType: "text",
    maxLength: 600,
    aiEligible: true,
  }),
  Object.freeze({
    slotId: "cast.present",
    group: "cast",
    label: "开场在场人物",
    required: false,
    valueType: "text-list",
    maxItems: 12,
    itemMaxLength: 120,
    aiEligible: true,
  }),
  Object.freeze({
    slotId: "relationships",
    group: "cast",
    label: "初始关系",
    required: false,
    valueType: "relationships",
    maxItems: 12,
    aiEligible: true,
  }),
  Object.freeze({
    slotId: "opening.text",
    group: "opening",
    label: "开场文本",
    required: true,
    valueType: "opening-ref",
    maxItems: 3,
    aiEligible: true,
  }),
  Object.freeze({
    slotId: "engine.programVariables",
    group: "rules",
    label: "程序变量",
    required: false,
    valueType: "unsupported",
    aiEligible: false,
  }),
]);

const SLOT_BY_ID = new Map(
  OPENING_EXTRACTION_SLOT_CATALOG.map(spec => [spec.slotId, spec]),
);

const TIME_PATTERN = /(凌晨|黎明|清晨|早晨|上午|中午|正午|下午|午后|傍晚|黄昏|晚上|夜晚|夜里|深夜|午夜|今晚|今夜|当晚|天亮|翌日|次日|今天|今日|当天|昨日|春天|春季|夏天|夏季|秋天|秋季|冬天|冬季|数日后|一周后|几天后|monday|tuesday|wednesday|thursday|friday|saturday|sunday|dawn|morning|noon|afternoon|dusk|evening|night|midnight|spring|summer|autumn|winter)/giu;
const TIME_RELATIVE_VALUES = new Set([
  "今天",
  "今日",
  "当天",
  "昨日",
  "翌日",
  "次日",
]);
const TIME_DAYPART_VALUES = new Set([
  "凌晨",
  "黎明",
  "清晨",
  "早晨",
  "上午",
  "中午",
  "正午",
  "下午",
  "午后",
  "傍晚",
  "黄昏",
  "晚上",
  "夜晚",
  "夜里",
  "深夜",
  "午夜",
  "今晚",
  "今夜",
  "当晚",
  "天亮",
]);

function composedTimeLabel(relative, daypart) {
  if (["今天", "今日", "当天"].includes(relative)
    && ["晚上", "夜晚", "夜里", "当晚"].includes(daypart)) {
    return "今晚";
  }
  if (["今天", "今日", "当天"].includes(relative)
    && ["深夜", "午夜"].includes(daypart)) {
    return "今夜";
  }
  return relative + daypart;
}

const RELATION_TERMS = Object.freeze([
  "伴侣", "亲生母亲", "亲生父亲", "贴身丫鬟", "贴身侍女",
  "养母", "继母", "乳母", "奶妈", "未婚妻", "未婚夫",
  "旧友", "恋人", "伴侣", "夫妻", "朋友", "好友",
  "同学", "同事", "家人", "姐姐", "妹妹", "哥哥", "弟弟",
  "父亲", "母亲", "娘亲", "二叔", "叔父", "婶婶", "姨母",
  "老师", "学生", "主人", "仆人", "丫鬟", "婢女", "侍女",
  "上司", "下属", "敌人", "对手", "婚约", "旧识", "故人",
  "rival", "lover", "friend", "partner", "spouse", "colleague",
  "mentor", "enemy",
]);

const SORTED_RELATION_TERMS = [...RELATION_TERMS]
  .sort((left, right) =>
    right.length - left.length
    || left.localeCompare(right));

const NON_NARRATIVE_OPENING_KINDS = new Set([
  "cover",
  "interview",
  "workshop",
  "empty",
]);

const CONTROL_BLOCK_PATTERN = /<(UpdateVariable|JSONPatch|Analysis|StatusPlaceHolderImpl|options|stat_data|initvar|opening_state)\b[^>]*>[\s\S]*?<\/\1>|<StatusPlaceHolderImpl\b[^>]*\/?>/giu;
const UNRESOLVED_IDENTITY_PLACEHOLDER = /\{\{[^}]*\}\}|\{\s*(?:user|player|char)\s*\}|<\s*(?:user|player|char)\s*>/iu;

function extractionError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

function canonicalJson(value) {
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalJson).join(",") + "]";
  }
  if (isPlainObject(value)) {
    return "{" + Object.keys(value)
      .sort()
      .map(key => JSON.stringify(key) + ":" + canonicalJson(value[key]))
      .join(",") + "}";
  }
  return JSON.stringify(value);
}

function roundConfidence(value) {
  return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

function uniqueTextList(values, limit, itemLimit) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  const result = [];
  for (const value of values) {
    const normalized = normalizeOpeningExtractionText(value, itemLimit);
    if (!normalized) continue;
    const key = normalized.toLocaleLowerCase("zh-Hans-CN");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(normalized);
    if (result.length >= limit) break;
  }
  return result;
}

export function normalizeOpeningExtractionText(value, limit = 600) {
  if (typeof value !== "string") return "";
  const normalized = value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return normalized.slice(0, limit).trimEnd();
}

export function normalizeOpeningExtractionSlotValue(slotId, value) {
  const spec = SLOT_BY_ID.get(slotId);
  if (!spec) {
    throw extractionError(
      "OPENING_EXTRACTION_SLOT_UNKNOWN",
      "Unknown opening extraction slot: " + slotId,
    );
  }
  if (spec.valueType === "text") {
    const normalized = normalizeOpeningExtractionText(value, spec.maxLength);
    return normalized || null;
  }
  if (spec.valueType === "text-list") {
    const normalized = uniqueTextList(value, spec.maxItems, spec.itemMaxLength);
    return normalized.length ? normalized : null;
  }
  if (spec.valueType === "relationships") {
    if (!Array.isArray(value)) {
      throw extractionError(
        "OPENING_EXTRACTION_VALUE_INVALID",
        "relationships candidates must be arrays",
      );
    }
    const normalized = value.slice(0, spec.maxItems).map((item, index) => {
      if (!isPlainObject(item)) {
        throw extractionError(
          "OPENING_EXTRACTION_VALUE_INVALID",
          "relationship candidate " + (index + 1) + " must be an object",
        );
      }
      const person = normalizeOpeningExtractionText(item.person, 120);
      const relation = normalizeOpeningExtractionText(item.relation, 240);
      if (!person || !relation) {
        throw extractionError(
          "OPENING_EXTRACTION_VALUE_INVALID",
          "relationship candidate " + (index + 1) + " is incomplete",
        );
      }
      return { person, relation };
    });
    return normalized.length ? normalized : null;
  }
  if (spec.valueType === "opening-ref") {
    if (!isPlainObject(value)) {
      throw extractionError(
        "OPENING_EXTRACTION_VALUE_INVALID",
        "opening candidates must be objects",
      );
    }
    const openingId = normalizeOpeningExtractionText(value.openingId, 80);
    const source = normalizeOpeningExtractionText(value.source, 80);
    const label = normalizeOpeningExtractionText(value.label, 160);
    const preview = normalizeOpeningExtractionText(value.preview, 320);
    if (!openingId || !source || !label || !preview) {
      throw extractionError(
        "OPENING_EXTRACTION_VALUE_INVALID",
        "opening candidates require openingId, source, label, and preview",
      );
    }
    return { openingId, source, label, preview };
  }
  return null;
}

function evidenceKey(ref) {
  return canonicalJson(ref);
}

function uniqueEvidenceRefs(values, limit = MAX_EVIDENCE_REFS_PER_CANDIDATE) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  const result = [];
  for (const ref of values) {
    if (!isPlainObject(ref)) continue;
    const key = evidenceKey(ref);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(ref);
    if (result.length >= limit) break;
  }
  return result;
}

function cardEvidence(field, label, value) {
  return {
    kind: "card-field",
    field,
    label,
    excerpt: normalizeOpeningExtractionText(value, 120),
    digest: sha256(typeof value === "string" ? value : canonicalJson(value)),
  };
}

function openingEvidence(opening) {
  return {
    kind: "card-opening",
    openingId: opening.openingId,
    label: normalizeOpeningExtractionText(opening.label, 160),
    excerpt: normalizeOpeningExtractionText(opening.preview || opening.content, 120),
    digest: opening.digest,
  };
}

function entryEvidence(entry) {
  const title = normalizeOpeningExtractionText(entry.title, 140);
  const excerpt = normalizeOpeningExtractionText(entry.excerpt, 120)
    || normalizeOpeningExtractionText(title, 120)
    || "（空条目）";
  return {
    kind: "worldbook-entry",
    sourceId: entry.sourceId,
    sourceName: normalizeOpeningExtractionText(entry.sourceName, 160),
    entryId: entry.entryId,
    title,
    excerpt,
    digest: entry.digest,
  };
}

function candidateIdFor(slotId, value, origin, ruleId, evidenceRefs) {
  return "candidate:" + sha256(canonicalJson({
    slotId,
    value,
    origin,
    ruleId,
    evidenceRefs: uniqueEvidenceRefs(evidenceRefs)
      .map(evidenceKey)
      .sort(),
  })).slice(7, 31);
}

function createCandidate(
  slotId,
  value,
  origin,
  ruleId,
  confidence,
  evidenceRefs,
) {
  const normalizedValue = normalizeOpeningExtractionSlotValue(slotId, value);
  if (normalizedValue === null) return null;
  const refs = uniqueEvidenceRefs(evidenceRefs);
  return {
    candidateId: candidateIdFor(
      slotId,
      normalizedValue,
      origin,
      ruleId,
      refs,
    ),
    value: normalizedValue,
    origin,
    ruleId,
    confidence: roundConfidence(confidence),
    evidenceRefs: refs,
  };
}

function mergeCandidates(slotId, values) {
  const merged = new Map();
  for (const candidate of values.filter(Boolean)) {
    const key = canonicalJson(candidate.value);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, candidate);
      continue;
    }
    const preferred = candidate.confidence > existing.confidence
      ? candidate
      : existing;
    const refs = uniqueEvidenceRefs([
      ...existing.evidenceRefs,
      ...candidate.evidenceRefs,
    ], MAX_EVIDENCE_REFS_PER_CANDIDATE);
    merged.set(key, {
      ...preferred,
      candidateId: candidateIdFor(
        slotId,
        preferred.value,
        preferred.origin,
        preferred.ruleId,
        refs,
      ),
      evidenceRefs: refs,
    });
  }
  return [...merged.values()]
    .sort((left, right) =>
      right.confidence - left.confidence
      || left.origin.localeCompare(right.origin)
      || canonicalJson(left.value).localeCompare(canonicalJson(right.value)))
    .slice(0, MAX_CANDIDATES_PER_SLOT);
}

function requiresAiFor(spec, status, candidates, evidenceRefs = []) {
  if (!spec.aiEligible || status === "unsupported" || status === "ready") {
    return false;
  }
  if (evidenceRefs.length === 0) return false;
  if (status === "missing") return true;
  return status === "ambiguous" && (candidates[0]?.confidence ?? 0) < 0.55;
}

function fieldFrom(slotId, candidates, {
  unsupported = false,
  unsupportedEvidence = [],
  supportingEvidence = [],
} = {}) {
  const spec = SLOT_BY_ID.get(slotId);
  const merged = mergeCandidates(slotId, candidates);
  const status = unsupported
    ? "unsupported"
    : merged.length === 0
      ? "missing"
      : merged.length === 1
        ? "ready"
        : "ambiguous";
  const top = merged[0] ?? null;
  const evidenceRefs = uniqueEvidenceRefs(
    merged.flatMap(candidate => candidate.evidenceRefs)
      .concat(supportingEvidence, unsupportedEvidence),
    MAX_EVIDENCE_REFS_PER_FIELD,
  );
  return {
    slotId,
    label: spec.label,
    required: spec.required,
    valueCandidates: merged,
    evidenceRefs,
    origin: top?.origin ?? "derived",
    ruleId: top?.ruleId ?? (
      unsupported
        ? "engine.programVariables.unsupported"
        : slotId + ".unavailable"
    ),
    confidence: top?.confidence ?? 0,
    status,
    requiresAi: requiresAiFor(spec, status, merged, evidenceRefs),
  };
}

function cardFields(card) {
  const tags = Array.isArray(card.tags)
    ? uniqueTextList(card.tags, 16, 60).join("、")
    : "";
  return [
    { field: "description", label: "卡内简介", value: normalizeOpeningExtractionText(card.description, 12000) },
    { field: "scenario", label: "卡内场景", value: normalizeOpeningExtractionText(card.scenario, 12000) },
    { field: "personality", label: "卡内性格", value: normalizeOpeningExtractionText(card.personality, 12000) },
    { field: "tags", label: "卡内标签", value: tags },
  ].filter(item => item.value);
}

function cardScalar(card, field) {
  const value = card[field];
  return typeof value === "string"
    ? normalizeOpeningExtractionText(value, 12000)
    : "";
}

function candidateMatches(slotId, textValue, origin, ruleId, confidence, ref, patterns) {
  const candidates = [];
  for (const pattern of patterns) {
    const expression = new RegExp(pattern.source, pattern.flags.includes("g")
      ? pattern.flags
      : pattern.flags + "g");
    for (const match of textValue.matchAll(expression)) {
      const value = normalizeOpeningExtractionText(match[1], SLOT_BY_ID.get(slotId).maxLength);
      if (!value) continue;
      candidates.push(createCandidate(
        slotId,
        value,
        origin,
        ruleId,
        confidence,
        [ref],
      ));
    }
  }
  return candidates.filter(Boolean);
}

function stripPresentationMarkup(value) {
  return normalizeOpeningExtractionText(value, 12000)
    .replace(/```(?:html|css|javascript|js|xml)?/giu, " ")
    .replace(/<\/?[a-z][^>]*>/giu, " ")
    .replace(/&(?:nbsp|amp|lt|gt|quot|#\d+|#x[0-9a-f]+);/giu, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function removeControlBlocks(value) {
  return normalizeOpeningExtractionText(value, 12000)
    .replace(CONTROL_BLOCK_PATTERN, "\n")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/giu, " ")
    .trim();
}

function stripQuotedDialogue(value) {
  return value.replace(
    /“[^”]{0,400}”|"[^"\n]{0,400}"|「[^」]{0,400}」|『[^』]{0,400}』/gu,
    " ",
  );
}

function openingKindFor(opening, openingCatalog) {
  const preset = openingCatalog?.presets?.find(item =>
    item.presetId === opening.openingId
    || item.openingId === opening.openingId);
  return typeof preset?.kind === "string" ? preset.kind : "unknown";
}

function selectedOpeningContext({
  openings,
  selectedOpeningId,
  openingCatalog,
}) {
  const explicitId = typeof selectedOpeningId === "string"
    ? selectedOpeningId.trim()
    : "";
  let opening = null;
  if (explicitId) {
    opening = openings.find(item => item.openingId === explicitId) || null;
    if (!opening) {
      throw extractionError(
        "OPENING_EXTRACTION_OPENING_NOT_FOUND",
        "The selected opening is not present in the current card revision",
      );
    }
  } else if (openings.length === 1) {
    opening = openings[0];
  }
  if (!opening) {
    return {
      opening: null,
      preset: null,
      kind: null,
      factsAllowed: false,
      text: "",
      state: {},
    };
  }
  const preset = openingCatalog?.presets?.find(item =>
    item.presetId === opening.openingId
    || item.openingId === opening.openingId) || null;
  const kind = openingKindFor(opening, openingCatalog);
  const factsAllowed = preset === null
    ? true
    : ["narrative", "midstory"].includes(kind);
  return {
    opening,
    preset,
    kind,
    factsAllowed,
    text: factsAllowed
      ? stripPresentationMarkup(removeControlBlocks(opening.content))
      : "",
    state: factsAllowed
      ? (opening.stateHints
        || extractStructuredOpeningFields(opening.content))
      : {},
  };
}

function entryAliases(entry) {
  const titleParts = typeof entry.title === "string"
    ? entry.title.split(/[\/|｜·:：\-—]/u)
    : [];
  return uniqueTextList([
    characterName(entry),
    ...(Array.isArray(entry.keys) ? entry.keys : []),
    entry.title,
    ...titleParts,
  ], 16, 120)
    .filter(value => value.length >= 2)
    .filter(value => !/^\{\{\s*(?:user|player|char)\s*\}\}$/iu.test(value))
    .filter(value => !/^(?:人物|角色|登场人物|npc|character)$/iu.test(value));
}

function entryScanText(entry) {
  return normalizeOpeningExtractionText(
    entry.matchText || entry.content || entry.excerpt,
    MAX_ENTRY_SCAN_TEXT,
  );
}

function locationNamesForEntry(entry) {
  const names = uniqueTextList([
    entryLocationName(entry),
    ...(Array.isArray(entry.keys) ? entry.keys : []),
    ...(typeof entry.title === "string"
      ? entry.title.split(/[\/|｜·:：\-—]/u)
      : []),
  ], 8, 120)
    .filter(value => !/\{\{|\}\}/u.test(value))
    .filter(isPlausibleLocation);
  for (const match of entryScanText(entry).matchAll(
    /(?:^|\n)\s*(?:\*\*)?([^*\n：:]{2,40})(?:\*\*)?\s*[:：]/gu,
  )) {
    const value = normalizeOpeningExtractionText(match[1], 120)
      .replace(/^[*#>\-\s]+|[*#\s]+$/g, "");
    if (isPlausibleLocation(value)) names.push(value);
  }
  return uniqueTextList(names, 16, 120);
}

function entryMentioned(entry, textValue) {
  if (!textValue) return false;
  const aliases = entry.entryType === "location"
    ? locationNamesForEntry(entry)
    : entryAliases(entry);
  const lower = textValue.toLocaleLowerCase("zh-Hans-CN");
  return aliases.some(alias =>
    lower.includes(alias.toLocaleLowerCase("zh-Hans-CN")));
}

function referencedEntries(entries, textValue, entryType) {
  return entries.filter(entry =>
    entry.entryType === entryType
    && entryMentioned(entry, textValue));
}

export function playerEntryPriority(entry) {
  const title = normalizeOpeningExtractionText(entry?.title, 120);
  const heading = [
    title,
    ...(Array.isArray(entry?.keys) ? entry.keys : []),
  ].join(" ");
  if (!/(?:^|[\s·:：\-—（(\[{<])(?:user|玩家|主角|player|persona)(?=$|[\s·:：\-—）)\]}>]|[\p{Script=Han}])/iu.test(heading)) {
    return 0;
  }
  const normalizedTitle = title
    .replace(/[{}<>《》[\]()（）·:：\-—|｜/]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .toLocaleLowerCase("zh-Hans-CN");
  if (/^(?:(?:user|player|persona|玩家|主角)(?:成年|设定|人设|资料|角色|信息)?|(?:user|player|persona|玩家|主角))$/iu.test(normalizedTitle)) {
    return 2;
  }
  return 1;
}

function playerEntry(entry) {
  return playerEntryPriority(entry) > 0;
}

function playerEntryLines(entry) {
  return normalizeOpeningExtractionText(
    entry.matchText || entry.content || entry.excerpt,
    6000,
  ).split("\n").map(line =>
    line
      .replace(/[`*_]/gu, "")
      .replace(/^\s*[-#>]+\s*/u, "")
      .trim());
}

function structuredPlayerField(entry, pattern) {
  for (const line of playerEntryLines(entry)) {
    const match = line.match(pattern);
    if (!match) continue;
    const value = cleanStructuredValue(match[1], 240)
      .replace(/\s+[\/／|｜]\s+.*$/u, "")
      .trim();
    if (!value || UNRESOLVED_IDENTITY_PLACEHOLDER.test(value)) continue;
    return value;
  }
  return "";
}

function playerNameFromEntry(entry) {
  const lineValue = structuredPlayerField(
    entry,
    /^(?:姓名|名字|称呼|name)\s*[:：]\s*(.+)$/iu,
  );
  if (lineValue && isPlausibleCharacterName(lineValue)) return lineValue;
  const textValue = normalizeOpeningExtractionText(
    entry.matchText || entry.excerpt,
    600,
  );
  for (const pattern of [
    /(?:姓名|名字|称呼)\s*[:：]\s*([^\n，,。；;]{1,40})/iu,
    /(?:^|\n)\s*([^\n：:]{1,30})\s*\n\s*(?:性别|年龄|身份)/iu,
  ]) {
    const match = textValue.match(pattern);
    const value = normalizeOpeningExtractionText(match?.[1], 120)
      .replace(/^[*#>\-\s]+|[*#\s]+$/gu, "");
    if (value
      && !UNRESOLVED_IDENTITY_PLACEHOLDER.test(value)
      && isPlausibleCharacterName(value)) {
      return value;
    }
  }
  return "";
}

function protagonistNameCandidates(entries, selected) {
  const candidates = [];
  for (const entry of entries) {
    if (!playerEntry(entry)) continue;
    const name = playerNameFromEntry(entry);
    if (!name) continue;
    const mentioned = selected.text
      ? selected.text.includes(name)
      : false;
    candidates.push(createCandidate(
      "protagonist.displayName",
      name,
      "worldbook",
      mentioned
        ? "worldbook.player-entry-mentioned-in-opening"
        : "worldbook.player-entry-name",
      mentioned ? 0.82 : 0.62,
      [entryEvidence(entry)],
    ));
  }
  return candidates.filter(Boolean);
}

function identityCandidates(card, entries, selected) {
  const candidates = [];
  if (selected.opening && NON_NARRATIVE_OPENING_KINDS.has(selected.kind)) {
    return candidates;
  }
  for (const entry of entries) {
    if (!playerEntry(entry)) continue;
    const value = structuredPlayerField(
      entry,
      /^(?:身份|职业|角色定位|角色身份|身份设定|role|occupation|identity)\s*[:：]\s*(.+)$/iu,
    );
    if (!value || !isPlausibleIdentityValue(value)) continue;
    candidates.push(createCandidate(
      "protagonist.identity",
      value,
      "worldbook",
      "worldbook.player-entry-identity",
      0.9,
      [entryEvidence(entry)],
    ));
  }
  const patterns = [
    /(?:(?<![与和跟同])你是|你是一位|你是一名|你将扮演(?:一位|一名)?|玩家(?:是|扮演)(?:一位|一名)?|你的身份(?:是|为)?)\s*([^\n，,。！？!?；;]{2,100})/giu,
    /(?:^|[\n。.!?])\s*you are (?:a |an |the )?([^\n,.!?;]{2,100})/giu,
  ];
  const rolePatterns = [
    /(?:你(?:叫|是|作为|身为)[^。！？\n]{0,30}[。！？\n]\s*)([\p{Script=Han}]{1,12}(?:独苗|独子|独女|少爷|小姐|公子|千金|少主|继承人))/gu,
  ];
  for (const source of cardFields(card)) {
    if (!["description", "scenario", "personality"].includes(source.field)) continue;
    candidates.push(...candidateMatches(
      "protagonist.identity",
      source.value,
      "card",
      "card.explicit-player-identity",
      source.field === "personality" ? 0.72 : 0.84,
      cardEvidence(source.field, source.label, source.value),
      patterns,
    ).filter(candidate => isPlausibleIdentityValue(candidate.value)));
    if (source.field === "description") {
      candidates.push(...candidateMatches(
        "protagonist.identity",
        source.value,
        "card",
        "card.player-role-phrase",
        0.68,
        cardEvidence(source.field, source.label, source.value),
        rolePatterns,
      ).filter(candidate => isPlausibleIdentityValue(candidate.value)));
    }
  }
  for (const entry of entries) {
    if (!["character", "culture"].includes(entry.entryType)) continue;
    candidates.push(...candidateMatches(
      "protagonist.identity",
      entry.excerpt,
      "worldbook",
      "worldbook.explicit-player-identity",
      0.7,
      entryEvidence(entry),
      patterns,
    ).filter(candidate => isPlausibleIdentityValue(candidate.value)));
  }
  if (selected.text) {
    candidates.push(...candidateMatches(
      "protagonist.identity",
      selected.text,
      "derived",
      "opening.explicit-player-identity",
      0.78,
      openingEvidence(selected.opening),
      patterns,
    ).filter(candidate => isPlausibleIdentityValue(candidate.value)));
  }
  return candidates;
}

function isPlausibleIdentityValue(value) {
  const identity = normalizeOpeningExtractionText(value, 120);
  if (!identity || identity.length < 2 || identity.length > 60) return false;
  if (/^(?:普通|好|旧|男|女|\u4f34\u4fa3)?(?:朋友|同学|恋人|未婚妻|未婚夫|妻子|丈夫|母亲|父亲|姐姐|妹妹|哥哥|弟弟)$/u.test(identity)) {
    return false;
  }
  if (/[“”"「」『』]/u.test(identity)) return false;
  if (/^(?:不|没|否|谁|哪|什么|怎么|为什么|多少|几|是不是)/u.test(identity)) {
    return false;
  }
  if (/(?:我的|你的|我们的|你们|他们|她们|是不是)/u.test(identity)) {
    return false;
  }
  if (/(?:吗|呢|么|呀|吧|？|\?)$/u.test(identity)) return false;
  return true;
}

function isNarrativeMetadata(value) {
  const line = normalizeOpeningExtractionText(value, 240);
  if (!line) return true;
  if (/^#{1,6}\s/u.test(line)) return true;
  if (/^(?:day|turn|chapter|scene)\s*[0-9:：/_-]*/iu.test(line)) return true;
  if (/^(?:日|夜|昼|晨|清晨|上午|中午|下午|傍晚|黄昏|晚上|深夜)$/u.test(line)) {
    return true;
  }
  if (/^(?:第?[0-9一二三四五六七八九十百零]+(?:日|天|夜|幕|章|回合)?)(?:\s*[|｜/].*)?$/u.test(line)) {
    return true;
  }
  if (/turn\s*[0-9]+\s*[/／]\s*[0-9]+/iu.test(line)) return true;
  if (/^[\[【][^\]】]{1,40}(?:开局器|开场器|场景描述|正文|档案)[\]】]$/u.test(line)) {
    return true;
  }
  if (/^[|｜\s]+$/u.test(line)) return true;
  return false;
}

function situationFromSelectedOpening(opening, textValue) {
  const cleaned = stripPresentationMarkup(textValue)
    .replace(/\{\{\s*(?:user|player)\s*\}\}|\{\s*(?:user|player)\s*\}/giu, "你")
    .replace(/^\s*(?:【[^】]{1,24}】|\[[^\]]{1,24}\])\s*/u, "");
  if (!cleaned || /(?:HTML\s*展示内容|不包含可直接作为叙事的开场文本)/iu.test(cleaned)) {
    return "";
  }
  const paragraphs = cleaned
    .split(/\n{2,}/u)
    .map(value => value
      .split(/\n+/u)
      .map(line => line.trim())
      .filter(line => line && !isNarrativeMetadata(line))
      .join(" "))
    .filter(Boolean);
  const sentences = paragraphs
    .flatMap(value => value.split(/(?<=[。！？!?；;])/u))
    .map(value => value.trim())
    .filter(Boolean);
  const selectedSentences = [];
  let length = 0;
  for (const sentence of sentences) {
    if (selectedSentences.length >= 2 || length + sentence.length > MAX_SITUATION) {
      break;
    }
    selectedSentences.push(sentence);
    length += sentence.length;
  }
  const situation = normalizeOpeningExtractionText(
    selectedSentences.join("") || paragraphs[0] || cleaned,
    MAX_SITUATION,
  );
  return isNarrativeSituation(situation) ? situation : "";
}

function isNarrativeSituation(value) {
  const situation = normalizeOpeningExtractionText(value, MAX_SITUATION);
  if (!situation) return false;
  if (/^\s*\{\{\/\/[\s\S]{16,}/u.test(situation)) return false;
  if (/^#{1,6}\s/mu.test(situation)) return false;
  if (/(?:HTML\s*展示内容|不包含可直接作为叙事的开场文本|请确认|请提供|推荐使用|帮我设计|请选择|后台日志|正则|版本|主角：|欢迎来到)/iu.test(situation)) {
    return false;
  }
  return situation.length >= 12 && situation.length <= MAX_SITUATION;
}

function situationCandidates(card, selected) {
  if (selected.opening && NON_NARRATIVE_OPENING_KINDS.has(selected.kind)) return [];
  const state = selected.state || {};
  const stateSituation = isNarrativeSituation(state.situation)
    ? normalizeOpeningExtractionText(state.situation, MAX_SITUATION)
    : "";
  if (stateSituation) {
    return [createCandidate(
      "scene.situation",
      stateSituation,
      "derived",
      "opening.structured-situation",
      0.9,
      [openingEvidence(selected.opening)],
    )].filter(Boolean);
  }
  if (selected.text) {
    const situation = situationFromSelectedOpening(
      selected.opening,
      selected.text,
    );
    const stateSummary = stateSituationSummary(state);
    if (stateSummary
      && state.location
      && situation
      && !situation.includes(state.location)) {
      return [createCandidate(
        "scene.situation",
        stateSummary,
        "derived",
        "opening.structured-situation-summary",
        0.86,
        [openingEvidence(selected.opening)],
      )].filter(Boolean);
    }
    if (!situation && stateSummary) {
      return [createCandidate(
        "scene.situation",
        stateSummary,
        "derived",
        "opening.structured-situation-summary",
        0.82,
        [openingEvidence(selected.opening)],
      )].filter(Boolean);
    }
    return situation
      ? [createCandidate(
          "scene.situation",
          situation,
          "derived",
          "opening.selected-situation",
          selected.kind === "midstory" ? 0.58 : 0.78,
          [openingEvidence(selected.opening)],
        )].filter(Boolean)
      : [];
  }
  const scenario = cardScalar(card, "scenario");
  if (!scenario || !isNarrativeSituation(scenario)) return [];
  return [createCandidate(
    "scene.situation",
    scenario,
    "card",
    "card.scenario",
    0.74,
    [cardEvidence("scenario", "卡内场景", scenario)],
  )].filter(Boolean);
}

function isPlausibleLocation(value) {
  const location = normalizeOpeningExtractionText(value, 120);
  if (!location) return false;
  if (/\{\{|\}\}/u.test(location)) return false;
  if (/^[#>*+\-、，,。；;：:\s]/u.test(location)) return false;
  if (/[\n#*]/u.test(location)) return false;
  if (/^(?:v?\d+(?:\.\d+)+)(?:\s*版本)?$/iu.test(location)) return false;
  if (/^(?:地点资料|场景资料|位置资料|地点|场景|位置|place|location|setting)$/iu.test(location)) {
    return false;
  }
  if (/(?:版本|正则|日志|台词|物品|关系动态|主角|推荐使用|请确认|请提供)/iu.test(location)) {
    return false;
  }
  if (/(?:怀里|怀抱|脸蛋|小脸|脸肉|肉里|温水里|水里|梦里|心里|嘴里|手里|眼里|身上|腿上|脚上|房门的时候|的时候|之后|之前|瞬间|突然|已经|正在|不由|忍不住|还没|似乎|仿佛)/iu.test(location)) {
    return false;
  }
  if (/(?:临走|按门铃|拍篮球|闷响|落到|阳光|暮光|灯光|声音|视线|方向|屏幕|图片|文字|进度|回合|奖励)/iu.test(location)) {
    return false;
  }
  if (/(?:锁好|下楼|上楼|开门|关门|空教室)/u.test(location)) return false;
  if (/[|｜]/u.test(location)) return false;
  if (/(?:乳房|胸口|大腿|睡裤|衣服|空隙|边缘|心跳|雨声|听见|看不见|风景|外地出差|车门|车内)/u.test(location)) {
    return false;
  }
  if (/(?:脑海里|回想|天空|海面|木屋|从侧厅|拿回|拿进|取回|穿着|女人)/u.test(location)) {
    return false;
  }
  if (/^(?:窗边|分局|家|工地)$/u.test(location)) return false;
  if (/^[\p{Script=Han}]{2,3}$/u.test(location)
    && !/(?:楼|院|店|馆|厅|家|城|市|街|巷|校|室|场|站|厂|局|港|房|屋)/u.test(location)) {
    return false;
  }
  if (/^窗边/u.test(location)
    && !/(?:楼|室|院|校|舍|堂|店|馆|厅)/u.test(location)) {
    return false;
  }
  if (/^(?:在|平时|此时|当时|此刻)/u.test(location)
    || /(?:空荡荡|空无一人|安静|寂静|昏暗|明亮|崭新|破旧|夕阳|金色|温暖|冷清)/u.test(location)) {
    return false;
  }
  if (/^(?:要|准备|换|从|被|让|把|将)/u.test(location)
    || /(?:换鞋|走进|驶进|吹进|坐在|躺在|站在|跑到|来到|回到|挤进)/u.test(location)) {
    return false;
  }
  if (/(?:现在|此刻|这时|此时|课间|夜间|日间|期间|时间|瞬间)/u.test(location)) {
    return false;
  }
  if (/^(?:与|和|跟|同)/u.test(location) || /(?:同住|一起住|幼年住)/u.test(location)) {
    return false;
  }
  if (location.length > 28
    && /(?:的|在|到|向|从|把|被|将|让)/u.test(location)) {
    return false;
  }
  if (/(?:[脸胸怀梦嘴手眼身腿脚腹胸腰背肩颈头唇舌牙]里|[脸胸怀梦嘴手眼身腿脚腹胸腰背肩颈头唇舌牙]中|[脸胸怀梦嘴手眼身腿脚腹胸腰背肩颈头唇舌牙]上)$/u.test(location)) {
    return false;
  }
  if (/(?:来|去|时|后|前|起来|出来|下去|上来|进去|过来|过去)$/u.test(location)) {
    return false;
  }
  if (location.includes("、")) return false;
  return true;
}

function isPlausibleCharacterName(value) {
  const name = normalizeOpeningExtractionText(value, 120);
  if (!name || name.length > 60) return false;
  if (/\{\{|\}\}/u.test(name)
    && !isEntityPlaceholder(name)
    && !/^\{\{\s*(?:user|player|char)\s*\}\}$/iu.test(name)) {
    return false;
  }
  if (/^[#>*+\-、，,。；;：:\s]/u.test(name)) return false;
  if (/[\n#*]/u.test(name)) return false;
  if (/^(?:第[一二三四五六七八九十百零\d]+阶段|阶段|模块|规则|系统|机制|角色定义|剧情推进|剧情|世界观|背景|序章|终章|双面反差|引擎)/u.test(name)) {
    return false;
  }
  if (/(?:阶段|规则|机制|定义|引擎|推进|配置|系统)$/u.test(name)) return false;
  return true;
}

function isEntityPlaceholder(value) {
  if (!value.startsWith(PLACEHOLDER_OPEN)
    || !value.endsWith(PLACEHOLDER_CLOSE)) {
    return false;
  }
  const inner = value
    .slice(PLACEHOLDER_OPEN.length, -PLACEHOLDER_CLOSE.length)
    .trim();
  const separator = inner.indexOf("_");
  if (separator <= 0) return false;
  const kind = inner.slice(0, separator).toUpperCase();
  const suffix = inner.slice(separator + 1);
  const allowed = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-";
  return ["PERSON", "CHAR", "NPC"].includes(kind)
    && suffix.length > 0
    && [...suffix].every(char => allowed.includes(char));
}

function entryLocationName(entry) {
  const stripped = normalizeOpeningExtractionText(
    entry.title.replace(
      /^(?:地点资料|场景资料|地点|场景|位置|place|location)\s*[·:：\-—]\s*/iu,
      "",
    ),
    120,
  );
  if (!stripped
    || /^(?:地点资料|场景资料|位置资料|地点|场景|位置|place|location|setting)$/iu.test(stripped)) {
    return "";
  }
  return isPlausibleLocation(stripped) ? stripped : "";
}

function trimLocationLead(value) {
  let current = normalizeOpeningExtractionText(value, 120);
  for (let index = 0; index < 4; index += 1) {
    const next = current
      .replace(
        /^(?:(?:故事始于|故事发生(?:在)?|背景设定(?:在)?|设定在|你|他|她|我们|玩家|正在|刚刚|已经|来到|走进|进入|身处|抵达|住在|前往|回到|返回|站在|在|于|把|将|这|那)+|(?:you|he|she|we|they|at|in|on|to|from|the|a|an)\s+)/iu,
        "",
      )
      .trim();
    if (next === current) break;
    current = next;
  }
  return current;
}

function locationCaptures(textValue) {
  const values = [];
  const explicitPatterns = [
    /(?:地点|场景|位置)\s*[:：]\s*([^\n，。；！？!?;]{2,40})/gmu,
    /(?:位于|坐落于|来到|走进|进入|进了|进到|推开|身处|抵达|住在|前往|回到|返回|站在)\s*[：:]?\s*([^\n，。；！？!?;]{2,40})/giu,
    /(?:location|setting|place)\s*[:：]\s*([^\n,.;!?]{2,60})/gi,
  ];
  for (const pattern of explicitPatterns) {
    for (const match of textValue.matchAll(pattern)) {
      values.push(match[1]);
    }
  }
  const nounPattern = /([\p{Script=Han}0-9A-Za-z_·'\-\s]{1,40}(?:旅店|旅馆|酒店|客栈|公寓|宅邸|庄园|学校|学院|大学|医院|公司|咖啡馆|酒吧|餐厅|小镇|城市|村庄|岛屿|港口|车站|机场|宫殿|城堡|森林|沙漠|洞穴|楼|阁|院|府|宅|馆|店|厅|堂|房间|房|屋|室|码头|街|巷|坊|教室|办公室|办公楼|教学楼|走廊|宿舍|食堂|操场|图书馆|实验室|公安分局|分局|派出所|警局|inn|hotel|hostel|apartment|manor|school|college|university|hospital|company|cafe|bar|restaurant|town|city|village|island|port|station|airport|palace|castle|forest|desert|cave))/giu;
  for (const match of textValue.matchAll(nounPattern)) {
    values.push(match[1]);
  }
  const unique = uniqueTextList(
    values.map(trimLocationLead).filter(isPlausibleLocation),
    MAX_CANDIDATES_PER_SLOT * 2,
    120,
  );
  const generic = new Set([
    "家",
    "城市",
    "工地",
    "分局",
    "走廊",
    "卧室",
    "客厅",
    "房间",
    "办公室",
    "办公楼",
  ]);
  const specific = unique.filter(value => !generic.has(value));
  return (specific.length ? specific : unique).slice(0, MAX_CANDIDATES_PER_SLOT);
}

function locationCandidates(card, entries, selected) {
  const candidates = [];
  if (selected.opening && NON_NARRATIVE_OPENING_KINDS.has(selected.kind)) {
    return candidates;
  }
  const stateLocation = cleanStructuredValue(selected.state?.location, 120);
  if (stateLocation && isPlausibleLocation(stateLocation)) {
    candidates.push(createCandidate(
      "scene.location",
      stateLocation,
      "derived",
      "opening.structured-current-location",
      0.94,
      [openingEvidence(selected.opening)],
    ));
    if (candidates.some(Boolean)) return candidates.filter(Boolean);
  }
  if (selected.text) {
    const locationEntries = referencedEntries(entries, selected.text, "location")
      .sort((left, right) => {
        const lower = selected.text.toLocaleLowerCase("zh-Hans-CN");
        const leftIndex = locationNamesForEntry(left)
          .map(name => lower.indexOf(name.toLocaleLowerCase("zh-Hans-CN")))
          .filter(index => index >= 0)
          .sort((a, b) => a - b)[0] ?? Number.MAX_SAFE_INTEGER;
        const rightIndex = locationNamesForEntry(right)
          .map(name => lower.indexOf(name.toLocaleLowerCase("zh-Hans-CN")))
          .filter(index => index >= 0)
          .sort((a, b) => a - b)[0] ?? Number.MAX_SAFE_INTEGER;
        return leftIndex - rightIndex;
      });
    for (const entry of locationEntries) {
      const lower = selected.text.toLocaleLowerCase("zh-Hans-CN");
      const value = locationNamesForEntry(entry)
        .filter(name => lower.includes(name.toLocaleLowerCase("zh-Hans-CN")))
        .sort((left, right) =>
          right.length - left.length
          || lower.indexOf(left.toLocaleLowerCase("zh-Hans-CN"))
            - lower.indexOf(right.toLocaleLowerCase("zh-Hans-CN")))[0]
        || entryLocationName(entry);
      if (!value) continue;
      candidates.push(createCandidate(
        "scene.location",
        value,
        "worldbook",
        "worldbook.opening-location-entry",
        0.88,
        [entryEvidence(entry), openingEvidence(selected.opening)],
      ));
    }
    if (candidates.length > 0) return candidates.filter(Boolean);
    for (const value of locationCaptures(selected.text)) {
      candidates.push(createCandidate(
        "scene.location",
        value,
        "derived",
        "opening.location-phrase",
        0.68,
        [openingEvidence(selected.opening)],
      ));
    }
    return candidates.filter((candidate, index, list) =>
      candidate
      && list.findIndex(item => item?.value === candidate.value) === index);
  }
  for (const entry of entries.filter(item => item.entryType === "location")) {
    const value = entryLocationName(entry);
    if (!value) continue;
    candidates.push(createCandidate(
      "scene.location",
      value,
      "worldbook",
      "worldbook.location-entry-title",
      0.8,
      [entryEvidence(entry)],
    ));
  }
  if (candidates.length) return candidates.filter(Boolean);
  const scenario = cardScalar(card, "scenario");
  if (scenario) {
    for (const value of locationCaptures(scenario)) {
      candidates.push(createCandidate(
        "scene.location",
        value,
        "card",
        "card.scenario-location-phrase",
        0.62,
        [cardEvidence("scenario", "卡内场景", scenario)],
      ));
    }
  }
  if (candidates.length) return candidates.filter(Boolean);
  return candidates.filter((candidate, index, list) =>
    candidate
    && list.findIndex(item => item?.value === candidate.value) === index);
}

function timeValuesFromNarrative(textValue) {
  const cleaned = stripQuotedDialogue(
    normalizeOpeningExtractionText(textValue, 12000),
  );
  const clauses = cleaned.split(/(?<=[。！？!?；;\n])/u)
    .map(value => value.trim())
    .filter(Boolean);
  const collected = [];
  let offset = 0;
  for (const clause of clauses) {
    const matches = [...clause.matchAll(TIME_PATTERN)].map(match => ({
      value: normalizeOpeningExtractionText(match[1], 160),
      index: offset + (match.index ?? 0),
      clauseIndex: match.index ?? 0,
    })).filter(match => match.value);
    if (matches.length) {
      const relative = matches.find(match =>
        TIME_RELATIVE_VALUES.has(match.value));
      const daypart = relative
        ? matches.find(match =>
            match !== relative
            && TIME_DAYPART_VALUES.has(match.value)
            && Math.abs(match.clauseIndex - relative.clauseIndex) <= 28)
        : null;
      if (relative && daypart) {
        collected.push({
          value: composedTimeLabel(relative.value, daypart.value),
          index: relative.index,
          composed: true,
        });
      }
      for (const match of matches) {
        if (relative && daypart && match.value === relative.value) continue;
        collected.push(match);
      }
    }
    offset += clause.length;
  }
  const hasDaypart = collected.some(match =>
    TIME_DAYPART_VALUES.has(match.value));
  const seen = new Set();
  const result = [];
  for (const match of collected) {
    if (hasDaypart
      && !match.composed
      && TIME_RELATIVE_VALUES.has(match.value)) {
      continue;
    }
    const key = match.value.toLocaleLowerCase("zh-Hans-CN");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(match);
  }
  return result;
}

function timeCandidates(card, selected) {
  const candidates = [];
  if (selected.opening && NON_NARRATIVE_OPENING_KINDS.has(selected.kind)) {
    return candidates;
  }
  const stateTime = stateTimeLabel(selected.state);
  if (stateTime) {
    return [createCandidate(
      "scene.time",
      stateTime,
      "derived",
      "opening.structured-current-time",
      0.94,
      [openingEvidence(selected.opening)],
    )].filter(Boolean);
  }
  if (selected.text) {
    for (const match of timeValuesFromNarrative(selected.text).slice(0, MAX_CANDIDATES_PER_SLOT)) {
      const isNearStart = match.index <= 800;
      candidates.push(createCandidate(
        "scene.time",
        match.value,
        "derived",
        match.composed
          ? "opening.composed-time"
          : "opening.time-keyword",
        match.composed ? 0.9 : isNearStart ? 0.82 : 0.66,
        [openingEvidence(selected.opening)],
      ));
    }
    return candidates.filter(Boolean);
  }
  const sources = [
    { field: "scenario", label: "卡内场景", value: cardScalar(card, "scenario"), origin: "card", confidence: 0.72 },
    { field: "description", label: "卡内简介", value: cardScalar(card, "description"), origin: "card", confidence: 0.56 },
  ];
  for (const source of sources) {
    if (!source.value) continue;
    for (const match of timeValuesFromNarrative(source.value).slice(0, MAX_CANDIDATES_PER_SLOT)) {
      candidates.push(createCandidate(
        "scene.time",
        match.value,
        source.origin,
        "card.time-keyword",
        source.confidence,
        [cardEvidence(source.field, source.label, source.value)],
      ));
    }
  }
  return candidates.filter((candidate, index, list) =>
    candidate
    && list.findIndex(item => item?.value === candidate.value) === index);
}

function characterName(entry) {
  let stripped = normalizeOpeningExtractionText(
    entry.title.replace(
      /^(?:人物资料|角色资料|登场人物|人物|角色|npc|character)\s*[·:：\-—]\s*/iu,
      "",
    ),
    120,
  );
  const bracketed = stripped.match(/^[【\[]([^】\]]{1,40})[】\]]/u);
  if (bracketed) stripped = bracketed[1].trim();
  stripped = stripped
    .replace(/[_\s-]*(?:角色档案|人物档案|角色资料|人物资料|档案)$/u, "")
    .trim();
  if (stripped
    && !/^(?:人物|角色|登场人物|npc|character)$/iu.test(stripped)
    && isPlausibleCharacterName(stripped)) {
    return stripped;
  }
  for (const key of entry.keys || []) {
    const value = normalizeOpeningExtractionText(key, 120);
    if (value
      && !/(?:地点|场景|位置|location|place)/iu.test(value)
      && isPlausibleCharacterName(value)) {
      return value;
    }
  }
  return "";
}

function castCandidates(entries, selected, protagonistNames) {
  if (selected.opening && NON_NARRATIVE_OPENING_KINDS.has(selected.kind)) {
    return [];
  }
  if (!selected.text) return [];
  const names = [];
  const evidenceRefs = [];
  const protagonistKeys = new Set(
    protagonistNames.map(value =>
      value.toLocaleLowerCase("zh-Hans-CN")),
  );
  for (const entry of referencedEntries(entries, selected.text, "character")) {
    const name = characterName(entry);
    if (!name
      || /^\{\{\s*(?:user|player|char)\s*\}\}$/iu.test(name)
      || protagonistKeys.has(name.toLocaleLowerCase("zh-Hans-CN"))) {
      continue;
    }
    if (!names.includes(name)) names.push(name);
    evidenceRefs.push(entryEvidence(entry));
  }
  return names.length
    ? [createCandidate(
        "cast.present",
        names,
        "derived",
        "opening.referenced-character-entries",
        0.78,
        evidenceRefs,
      )].filter(Boolean)
    : [];
}

function relationPhrase(entry, protagonistNames) {
  const playerAliases = uniqueTextList([
    "{{user}}",
    "{user}",
    "玩家",
    "你",
    "您",
    "小少爷",
    "少爷",
    ...protagonistNames,
  ], 16, 120)
    .filter(value => value.length >= 1);
  const sentences = normalizeOpeningExtractionText(
    entry.matchText || entry.content || entry.excerpt,
    6000,
  )
    .split(/(?<=[。！？!?；;])|\n+/u)
    .map(value => value.trim())
    .filter(Boolean);
  for (const sentence of sentences) {
    const lower = sentence.toLocaleLowerCase("zh-Hans-CN");
    if (!playerAliases.some(alias =>
      lower.includes(alias.toLocaleLowerCase("zh-Hans-CN")))) {
      continue;
    }
    for (const term of SORTED_RELATION_TERMS) {
      if (lower.includes(term.toLocaleLowerCase("zh-Hans-CN"))) {
        return normalizeOpeningExtractionText(term, 120);
      }
    }
  }
  return "";
}

function relationshipCandidates(entries, presentNames, protagonistNames) {
  const relationships = [];
  const evidenceRefs = [];
  const presentKeys = new Set(
    presentNames.map(value => value.toLocaleLowerCase("zh-Hans-CN")),
  );
  for (const entry of entries.filter(item => item.entryType === "character")) {
    const person = characterName(entry);
    if (!person || !presentKeys.has(person.toLocaleLowerCase("zh-Hans-CN"))) {
      continue;
    }
    const relation = relationPhrase(entry, protagonistNames);
    if (!person || !relation) continue;
    relationships.push({ person, relation });
    evidenceRefs.push(entryEvidence(entry));
  }
  return [createCandidate(
    "relationships",
    relationships,
    "worldbook",
    "worldbook.explicit-player-relationship",
    0.72,
    evidenceRefs,
  )].filter(Boolean);
}

function openingCandidates(openings, selected) {
  const source = selected.opening ? [selected.opening] : openings;
  return source.slice(0, MAX_CANDIDATES_PER_SLOT)
    .map(opening => createCandidate(
      "opening.text",
      {
        openingId: opening.openingId,
        source: opening.source,
        label: opening.label,
        preview: opening.preview || opening.content,
      },
      "card",
      "card.opening-reference",
      0.9,
      [openingEvidence(opening)],
    ))
    .filter(Boolean);
}

function unsupportedProgramVariableEvidence(entries) {
  return entries
    .filter(entry => entry.entryType === "rule")
    .slice(0, 2)
    .map(entryEvidence);
}

function cardEvidenceFor(card, fields, limit = 3) {
  return cardFields(card)
    .filter(source => fields.includes(source.field))
    .slice(0, limit)
    .map(source => cardEvidence(source.field, source.label, source.value));
}

function openingEvidenceFor(openings, limit = 2) {
  return openings.slice(0, limit).map(openingEvidence);
}

function entryEvidenceFor(entries, entryTypes, limit = 3) {
  return entries
    .filter(entry => entryTypes.includes(entry.entryType))
    .slice(0, limit)
    .map(entryEvidence);
}

function coverageFor(fields) {
  return {
    readySlots: fields.filter(field => field.status === "ready").map(field => field.slotId),
    ambiguousSlots: fields.filter(field => field.status === "ambiguous").map(field => field.slotId),
    missingSlots: fields.filter(field => field.status === "missing").map(field => field.slotId),
    unsupportedSlots: fields.filter(field => field.status === "unsupported").map(field => field.slotId),
  };
}

function aiRequestPlanFor(fields) {
  const needed = fields.filter(field => field.requiresAi);
  let characters = 0;
  const parts = [];
  for (const field of needed) {
    const evidence = field.evidenceRefs
      .slice(0, 2)
      .map(ref => ref.excerpt || "")
      .join("\n");
    const part = [
      field.slotId,
      field.label,
      field.status,
      evidence,
    ].join("\n");
    parts.push(part);
    characters += part.length;
  }
  return {
    neededSlotIds: needed.map(field => field.slotId),
    estimatedInputChars: Math.min(MAX_AI_INPUT_CHARS, characters),
    inputDigest: sha256(canonicalJson({
      ruleVersion: OPENING_EXTRACTION_RULE_VERSION,
      slots: needed.map(field => ({
        slotId: field.slotId,
        status: field.status,
        evidenceRefs: field.evidenceRefs.slice(0, 2),
      })),
    })),
  };
}

function diagnosticsFor(fields) {
  const diagnostics = [];
  for (const field of fields) {
    if (field.status === "ambiguous") {
      diagnostics.push({
        code: "OPENING_EXTRACTION_AMBIGUOUS",
        level: "info",
        slotId: field.slotId,
        message: "本地规则发现多个候选，需要玩家确认，不自动选择权威值。",
      });
    } else if (field.status === "missing" && field.required) {
      diagnostics.push({
        code: "OPENING_EXTRACTION_REQUIRED_MISSING",
        level: "warning",
        slotId: field.slotId,
        message: "当前资料中没有足够的本地证据，字段保持缺失。",
      });
    } else if (field.status === "unsupported") {
      diagnostics.push({
        code: "OPENING_EXTRACTION_UNSUPPORTED",
        level: "info",
        slotId: field.slotId,
        message: "当前阶段没有可验证的目标引擎变量入口，不生成候选。",
      });
    }
  }
  return diagnostics;
}

function normalizeSources(sources) {
  if (!Array.isArray(sources) || sources.length > MAX_SOURCES) {
    throw extractionError(
      "OPENING_EXTRACTION_SOURCE_INVALID",
      "Opening extraction accepts at most " + MAX_SOURCES + " selected sources",
    );
  }
  return sources.map((source, index) => {
    if (!isPlainObject(source)
      || typeof source.sourceId !== "string"
      || !source.sourceId.trim()) {
      throw extractionError(
        "OPENING_EXTRACTION_SOURCE_INVALID",
        "Selected source " + (index + 1) + " is invalid",
      );
    }
    return source;
  });
}

function normalizeEntries(entries) {
  if (!Array.isArray(entries) || entries.length > MAX_ENTRIES) {
    throw extractionError(
      "OPENING_EXTRACTION_ENTRY_LIMIT",
      "Opening extraction accepts at most " + MAX_ENTRIES + " selected entries",
    );
  }
  return entries.map((entry, index) => {
    if (!isPlainObject(entry)
      || typeof entry.sourceId !== "string"
      || typeof entry.entryId !== "string"
      || typeof entry.title !== "string"
      || typeof entry.digest !== "string") {
      throw extractionError(
        "OPENING_EXTRACTION_ENTRY_INVALID",
        "Selected entry " + (index + 1) + " is invalid",
      );
    }
    return entry;
  });
}

function normalizeOpenings(openings) {
  if (!Array.isArray(openings) || openings.length > MAX_OPENINGS) {
    throw extractionError(
      "OPENING_EXTRACTION_OPENING_LIMIT",
      "Opening extraction accepts at most " + MAX_OPENINGS + " openings",
    );
  }
  return openings.map((opening, index) => {
    if (!isPlainObject(opening)
      || typeof opening.openingId !== "string"
      || typeof opening.content !== "string"
      || typeof opening.digest !== "string") {
      throw extractionError(
        "OPENING_EXTRACTION_OPENING_INVALID",
        "Opening " + (index + 1) + " is invalid",
      );
    }
    return opening;
  });
}

function sourceDigestFor({
  card,
  cardId,
  cardRevision,
  sources,
  entries,
  openings,
  selectedOpening,
}) {
  return sha256(canonicalJson({
    ruleVersion: OPENING_EXTRACTION_RULE_VERSION,
    cardId,
    cardRevision,
    card: {
      name: normalizeOpeningExtractionText(card.name, 12000),
      description: normalizeOpeningExtractionText(card.description, 12000),
      personality: normalizeOpeningExtractionText(card.personality, 12000),
      scenario: normalizeOpeningExtractionText(card.scenario, 12000),
      tags: uniqueTextList(card.tags, 16, 60),
    },
    sources: sources.map(source => source.sourceId).sort(),
    entries: entries
      .map(entry => [entry.sourceId, entry.entryId, entry.digest])
      .sort((left, right) => canonicalJson(left).localeCompare(canonicalJson(right))),
    openings: openings
      .map(opening => [opening.openingId, opening.digest])
      .sort((left, right) => canonicalJson(left).localeCompare(canonicalJson(right))),
    selectedOpening: selectedOpening
      ? [selectedOpening.openingId, selectedOpening.digest]
      : null,
  }));
}

function expectedCoverage(fields) {
  return coverageFor(fields);
}

function assertBoundedString(value, limit, code, label) {
  if (typeof value !== "string"
    || !value
    || value.length > limit
    || value !== normalizeOpeningExtractionText(value, limit)) {
    throw extractionError(code, label + " is invalid or exceeds " + limit + " characters");
  }
}

function validateEvidenceRef(ref, allowedSourceIds, allowedOpeningIds) {
  if (!isPlainObject(ref) || typeof ref.kind !== "string") {
    throw extractionError(
      "OPENING_EXTRACTION_EVIDENCE_INVALID",
      "Evidence reference is invalid",
    );
  }
  if (ref.kind === "card-field") {
    const keys = Object.keys(ref).sort();
    if (keys.join(",") !== "digest,excerpt,field,kind,label") {
      throw extractionError(
        "OPENING_EXTRACTION_EVIDENCE_INVALID",
        "Card evidence contains unsupported fields",
      );
    }
    assertBoundedString(ref.field, 80, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence field");
    assertBoundedString(ref.label, 160, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence label");
    assertBoundedString(ref.excerpt, 120, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence excerpt");
    assertBoundedString(ref.digest, 71, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence digest");
    return;
  }
  if (ref.kind === "card-opening") {
    const keys = Object.keys(ref).sort();
    if (keys.join(",") !== "digest,excerpt,kind,label,openingId") {
      throw extractionError(
        "OPENING_EXTRACTION_EVIDENCE_INVALID",
        "Opening evidence contains unsupported fields",
      );
    }
    assertBoundedString(ref.openingId, 80, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence opening ID");
    assertBoundedString(ref.label, 160, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence label");
    assertBoundedString(ref.excerpt, 120, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence excerpt");
    assertBoundedString(ref.digest, 71, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence digest");
    if (allowedOpeningIds && !allowedOpeningIds.has(ref.openingId)) {
      throw extractionError(
        "OPENING_EXTRACTION_EVIDENCE_INVALID",
        "Evidence references an opening outside the selected analysis",
      );
    }
    return;
  }
  if (ref.kind === "worldbook-entry") {
    const keys = Object.keys(ref).sort();
    if (keys.join(",") !== "digest,entryId,excerpt,kind,sourceId,sourceName,title") {
      throw extractionError(
        "OPENING_EXTRACTION_EVIDENCE_INVALID",
        "Worldbook evidence contains unsupported fields",
      );
    }
    assertBoundedString(ref.sourceId, 160, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence source ID");
    assertBoundedString(ref.sourceName, 160, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence source name");
    assertBoundedString(ref.entryId, 160, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence entry ID");
    assertBoundedString(ref.title, 140, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence title");
    assertBoundedString(ref.excerpt, 120, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence excerpt");
    assertBoundedString(ref.digest, 71, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence digest");
    if (allowedSourceIds && !allowedSourceIds.has(ref.sourceId)) {
      throw extractionError(
        "OPENING_EXTRACTION_EVIDENCE_INVALID",
        "Evidence references a source outside the selected analysis",
      );
    }
    return;
  }
  throw extractionError(
    "OPENING_EXTRACTION_EVIDENCE_INVALID",
    "Unknown evidence kind: " + ref.kind,
  );
}

function validateCandidate(candidate, spec, allowedSourceIds, allowedOpeningIds) {
  if (!isPlainObject(candidate)) {
    throw extractionError(
      "OPENING_EXTRACTION_CANDIDATE_INVALID",
      "Candidate must be an object",
    );
  }
  const keys = Object.keys(candidate).sort();
  if (keys.join(",") !== "candidateId,confidence,evidenceRefs,origin,ruleId,value") {
    throw extractionError(
      "OPENING_EXTRACTION_CANDIDATE_INVALID",
      "Candidate contains unsupported fields",
    );
  }
  assertBoundedString(candidate.candidateId, 80, "OPENING_EXTRACTION_CANDIDATE_INVALID", "Candidate ID");
  if (!ORIGINS.includes(candidate.origin)) {
    throw extractionError(
      "OPENING_EXTRACTION_ORIGIN_INVALID",
      "Candidate origin is invalid: " + candidate.origin,
    );
  }
  assertBoundedString(candidate.ruleId, 120, "OPENING_EXTRACTION_CANDIDATE_INVALID", "Candidate rule ID");
  if (!Number.isFinite(candidate.confidence)
    || candidate.confidence < 0
    || candidate.confidence > 1
    || candidate.confidence !== roundConfidence(candidate.confidence)) {
    throw extractionError(
      "OPENING_EXTRACTION_CANDIDATE_INVALID",
      "Candidate confidence must be a rounded number between 0 and 1",
    );
  }
  if (!Array.isArray(candidate.evidenceRefs)
    || candidate.evidenceRefs.length === 0
    || candidate.evidenceRefs.length > MAX_EVIDENCE_REFS_PER_CANDIDATE) {
    throw extractionError(
      "OPENING_EXTRACTION_CANDIDATE_INVALID",
      "Candidate requires bounded evidence references",
    );
  }
  for (const ref of candidate.evidenceRefs) {
    validateEvidenceRef(ref, allowedSourceIds, allowedOpeningIds);
  }
  const normalizedValue = normalizeOpeningExtractionSlotValue(spec.slotId, candidate.value);
  if (normalizedValue === null
    || canonicalJson(normalizedValue) !== canonicalJson(candidate.value)) {
    throw extractionError(
      "OPENING_EXTRACTION_VALUE_INVALID",
      "Candidate value is invalid, incomplete, or exceeds the slot limit",
    );
  }
  const expectedId = candidateIdFor(
    spec.slotId,
    normalizedValue,
    candidate.origin,
    candidate.ruleId,
    candidate.evidenceRefs,
  );
  if (candidate.candidateId !== expectedId) {
    throw extractionError(
      "OPENING_EXTRACTION_CANDIDATE_INVALID",
      "Candidate ID does not match its normalized content",
    );
  }
}

function validateField(field, allowedSourceIds, allowedOpeningIds) {
  if (!isPlainObject(field) || typeof field.slotId !== "string") {
    throw extractionError(
      "OPENING_EXTRACTION_FIELD_INVALID",
      "Extraction field is invalid",
    );
  }
  const spec = SLOT_BY_ID.get(field.slotId);
  if (!spec) {
    throw extractionError(
      "OPENING_EXTRACTION_SLOT_UNKNOWN",
      "Unknown opening extraction slot: " + field.slotId,
    );
  }
  const keys = Object.keys(field).sort();
  if (keys.join(",") !== [
    "confidence",
    "evidenceRefs",
    "label",
    "origin",
    "required",
    "requiresAi",
    "ruleId",
    "slotId",
    "status",
    "valueCandidates",
  ].join(",")) {
    throw extractionError(
      "OPENING_EXTRACTION_FIELD_INVALID",
      "Extraction field contains unsupported fields",
    );
  }
  if (!STATUSES.includes(field.status)) {
    throw extractionError(
      "OPENING_EXTRACTION_STATUS_INVALID",
      "Unknown extraction status: " + field.status,
    );
  }
  if (!ORIGINS.includes(field.origin)) {
    throw extractionError(
      "OPENING_EXTRACTION_ORIGIN_INVALID",
      "Field origin is invalid: " + field.origin,
    );
  }
  if (field.label !== spec.label || field.required !== spec.required) {
    throw extractionError(
      "OPENING_EXTRACTION_FIELD_INVALID",
      "Extraction field metadata does not match the slot catalog",
    );
  }
  assertBoundedString(field.ruleId, 120, "OPENING_EXTRACTION_FIELD_INVALID", "Field rule ID");
  if (!Number.isFinite(field.confidence)
    || field.confidence < 0
    || field.confidence > 1
    || field.confidence !== roundConfidence(field.confidence)) {
    throw extractionError(
      "OPENING_EXTRACTION_FIELD_INVALID",
      "Field confidence must be a rounded number between 0 and 1",
    );
  }
  if (typeof field.requiresAi !== "boolean"
    || !Array.isArray(field.valueCandidates)
    || !Array.isArray(field.evidenceRefs)
    || field.evidenceRefs.length > MAX_EVIDENCE_REFS_PER_FIELD) {
    throw extractionError(
      "OPENING_EXTRACTION_FIELD_INVALID",
      "Extraction field requires boolean flags and bounded arrays",
    );
  }
  if (field.valueCandidates.length > MAX_CANDIDATES_PER_SLOT) {
    throw extractionError(
      "OPENING_EXTRACTION_CANDIDATE_INVALID",
      "Extraction field contains too many value candidates",
    );
  }
  const candidateIds = new Set();
  for (const candidate of field.valueCandidates) {
    validateCandidate(candidate, spec, allowedSourceIds, allowedOpeningIds);
    if (candidateIds.has(candidate.candidateId)) {
      throw extractionError(
        "OPENING_EXTRACTION_CANDIDATE_INVALID",
        "Extraction field contains duplicate candidates",
      );
    }
    candidateIds.add(candidate.candidateId);
  }
  for (const ref of field.evidenceRefs) {
    validateEvidenceRef(ref, allowedSourceIds, allowedOpeningIds);
  }
  const expectedStatus = spec.valueType === "unsupported"
    ? "unsupported"
    : field.valueCandidates.length === 0
      ? "missing"
      : field.valueCandidates.length === 1
        ? "ready"
        : "ambiguous";
  if (field.status !== expectedStatus) {
    throw extractionError(
      "OPENING_EXTRACTION_STATUS_INVALID",
      "Extraction status does not match the candidate count",
    );
  }
  if (field.requiresAi !== requiresAiFor(
    spec,
    field.status,
    field.valueCandidates,
    field.evidenceRefs,
  )) {
    throw extractionError(
      "OPENING_EXTRACTION_AI_PLAN_INVALID",
      "Field AI requirement does not match the local result",
    );
  }
  const candidateEvidence = new Set(
    field.valueCandidates.flatMap(candidate =>
      candidate.evidenceRefs.map(evidenceKey)),
  );
  if ([...candidateEvidence].some(key =>
    !field.evidenceRefs.some(ref => evidenceKey(ref) === key))) {
    throw extractionError(
      "OPENING_EXTRACTION_EVIDENCE_INVALID",
      "Field evidence does not include all candidate evidence",
    );
  }
}

export function validateOpeningExtraction(extraction, {
  allowedSourceIds,
  allowedOpeningIds,
} = {}) {
  if (!isPlainObject(extraction)) {
    throw extractionError(
      "OPENING_EXTRACTION_INVALID",
      "Opening extraction must be an object",
    );
  }
  const keys = Object.keys(extraction).sort();
  if (keys.join(",") !== [
    "aiRequestPlan",
    "analysisId",
    "coverage",
    "diagnostics",
    "extractionId",
    "fields",
    "schemaVersion",
    "sourceDigest",
  ].join(",")) {
    throw extractionError(
      "OPENING_EXTRACTION_INVALID",
      "Opening extraction contains unsupported fields",
    );
  }
  if (extraction.schemaVersion !== OPENING_EXTRACTION_SCHEMA_VERSION) {
    throw extractionError(
      "OPENING_EXTRACTION_VERSION_INVALID",
      "Unsupported opening extraction schema version",
    );
  }
  assertBoundedString(
    extraction.analysisId,
    160,
    "OPENING_EXTRACTION_INVALID",
    "analysisId",
  );
  assertBoundedString(
    extraction.extractionId,
    160,
    "OPENING_EXTRACTION_INVALID",
    "extractionId",
  );
  assertBoundedString(
    extraction.sourceDigest,
    71,
    "OPENING_EXTRACTION_INVALID",
    "sourceDigest",
  );
  if (!/^sha256:[0-9a-f]{64}$/.test(extraction.sourceDigest)) {
    throw extractionError(
      "OPENING_EXTRACTION_INVALID",
      "sourceDigest must be a SHA-256 digest",
    );
  }
  if (!Array.isArray(extraction.fields)
    || extraction.fields.length !== OPENING_EXTRACTION_SLOT_CATALOG.length) {
    throw extractionError(
      "OPENING_EXTRACTION_FIELD_INVALID",
      "Opening extraction must contain every catalog field",
    );
  }
  const expectedSlotIds = OPENING_EXTRACTION_SLOT_CATALOG.map(spec => spec.slotId);
  for (const item of extraction.fields) {
    if (!isPlainObject(item) || typeof item.slotId !== "string") {
      throw extractionError(
        "OPENING_EXTRACTION_FIELD_INVALID",
        "Opening extraction field is invalid",
      );
    }
    if (!SLOT_BY_ID.has(item.slotId)) {
      throw extractionError(
        "OPENING_EXTRACTION_SLOT_UNKNOWN",
        "Unknown opening extraction slot: " + item.slotId,
      );
    }
  }
  const actualSlotIds = extraction.fields.map(field => field.slotId);
  if (canonicalJson(actualSlotIds) !== canonicalJson(expectedSlotIds)) {
    throw extractionError(
      "OPENING_EXTRACTION_FIELD_INVALID",
      "Opening extraction fields do not match the catalog order",
    );
  }
  const sourceIds = allowedSourceIds === undefined
    ? null
    : allowedSourceIds instanceof Set
      ? allowedSourceIds
      : new Set(allowedSourceIds);
  const openingIds = allowedOpeningIds === undefined
    ? null
    : allowedOpeningIds instanceof Set
      ? allowedOpeningIds
      : new Set(allowedOpeningIds);
  for (const field of extraction.fields) {
    validateField(field, sourceIds, openingIds);
  }
  if (!isPlainObject(extraction.coverage)
    || canonicalJson(extraction.coverage) !== canonicalJson(expectedCoverage(extraction.fields))) {
    throw extractionError(
      "OPENING_EXTRACTION_COVERAGE_INVALID",
      "Opening extraction coverage does not match its fields",
    );
  }
  const expectedPlan = aiRequestPlanFor(extraction.fields);
  if (!isPlainObject(extraction.aiRequestPlan)
    || canonicalJson(extraction.aiRequestPlan) !== canonicalJson(expectedPlan)
    || extraction.aiRequestPlan.estimatedInputChars > MAX_AI_INPUT_CHARS) {
    throw extractionError(
      "OPENING_EXTRACTION_AI_PLAN_INVALID",
      "Opening extraction AI plan is invalid or exceeds the input budget",
    );
  }
  if (!Array.isArray(extraction.diagnostics)
    || canonicalJson(extraction.diagnostics)
      !== canonicalJson(diagnosticsFor(extraction.fields))) {
    throw extractionError(
      "OPENING_EXTRACTION_DIAGNOSTICS_INVALID",
      "Opening extraction diagnostics do not match its fields",
    );
  }
  for (const diagnostic of extraction.diagnostics) {
    if (!isPlainObject(diagnostic)
      || typeof diagnostic.code !== "string"
      || !["info", "warning"].includes(diagnostic.level)
      || typeof diagnostic.message !== "string"
      || (diagnostic.slotId !== undefined
        && !expectedSlotIds.includes(diagnostic.slotId))) {
      throw extractionError(
        "OPENING_EXTRACTION_DIAGNOSTICS_INVALID",
        "Opening extraction diagnostic is invalid",
      );
    }
  }
  return true;
}

export function buildOpeningExtraction({
  analysisId,
  cardId,
  cardRevision,
  card,
  selectedOpeningId,
  openingCatalog = null,
  sources = [],
  entries = [],
  openings = [],
} = {}) {
  if (typeof analysisId !== "string" || !analysisId.trim()
    || analysisId.length > 160) {
    throw extractionError(
      "OPENING_EXTRACTION_ANALYSIS_REQUIRED",
      "A current analysisId is required",
    );
  }
  if (typeof cardId !== "string" || !cardId.trim()) {
    throw extractionError(
      "OPENING_EXTRACTION_CARD_REQUIRED",
      "A non-empty cardId is required",
    );
  }
  if (!Number.isSafeInteger(cardRevision) || cardRevision < 0) {
    throw extractionError(
      "OPENING_EXTRACTION_CARD_REQUIRED",
      "cardRevision must be a non-negative integer",
    );
  }
  if (!isPlainObject(card)) {
    throw extractionError(
      "OPENING_EXTRACTION_CARD_REQUIRED",
      "Readable card data is required",
    );
  }
  if (selectedOpeningId !== undefined
    && (typeof selectedOpeningId !== "string"
      || !selectedOpeningId.trim()
      || selectedOpeningId.length > 160)) {
    throw extractionError(
      "OPENING_EXTRACTION_OPENING_INVALID",
      "selectedOpeningId must be a non-empty bounded string when provided",
    );
  }
  if (openingCatalog !== null && !isPlainObject(openingCatalog)) {
    throw extractionError(
      "OPENING_EXTRACTION_CATALOG_INVALID",
      "openingCatalog must be an object when provided",
    );
  }
  const normalizedSources = normalizeSources(sources);
  const normalizedEntries = normalizeEntries(entries);
  const normalizedOpenings = normalizeOpenings(openings);
  const selected = selectedOpeningContext({
    openings: normalizedOpenings,
    selectedOpeningId,
    openingCatalog,
  });
  const narrativeCardEvidence = cardEvidenceFor(
    card,
    ["description", "scenario", "personality"],
  );
  const openingSupport = selected.opening
    ? [openingEvidence(selected.opening)]
    : [];
  const characterEvidence = entryEvidenceFor(
    normalizedEntries,
    ["character"],
  );
  const protagonistNames = protagonistNameCandidates(
    normalizedEntries,
    selected,
  ).map(candidate => candidate.value);
  const cast = castCandidates(
    normalizedEntries,
    selected,
    protagonistNames,
  );
  const presentNames = cast[0]?.value || [];
  const fields = [
    fieldFrom(
      "protagonist.displayName",
      protagonistNameCandidates(normalizedEntries, selected),
      {
        supportingEvidence: narrativeCardEvidence.slice(0, 2),
      },
    ),
    fieldFrom(
      "protagonist.identity",
      identityCandidates(card, normalizedEntries, selected),
      {
        supportingEvidence: [...narrativeCardEvidence, ...characterEvidence],
      },
    ),
    fieldFrom("scene.location", locationCandidates(card, normalizedEntries, selected), {
      supportingEvidence: [
        ...cardEvidenceFor(card, ["scenario", "description"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("scene.time", timeCandidates(card, selected), {
      supportingEvidence: [
        ...cardEvidenceFor(card, ["scenario", "description"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("scene.situation", situationCandidates(card, selected), {
      supportingEvidence: [
        ...cardEvidenceFor(card, ["scenario", "description"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("cast.present", cast, {
      supportingEvidence: [
        ...characterEvidence,
        ...cardEvidenceFor(card, ["description", "scenario"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("relationships", relationshipCandidates(
      normalizedEntries,
      presentNames,
      protagonistNames,
    ), {
      supportingEvidence: [
        ...characterEvidence,
        ...cardEvidenceFor(card, ["description", "scenario"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("opening.text", openingCandidates(normalizedOpenings, selected), {
      supportingEvidence: [
        ...openingSupport,
        ...cardEvidenceFor(card, ["scenario", "description"]),
      ],
    }),
    fieldFrom("engine.programVariables", [], {
      unsupported: true,
      unsupportedEvidence: unsupportedProgramVariableEvidence(normalizedEntries),
    }),
  ];
  if (fields.length !== OPENING_EXTRACTION_SLOT_CATALOG.length) {
    throw extractionError(
      "OPENING_EXTRACTION_FIELD_INVALID",
      "Opening extraction did not build every catalog field",
    );
  }
  const sourceDigest = sourceDigestFor({
    card,
    cardId: cardId.trim(),
    cardRevision,
    sources: normalizedSources,
    entries: normalizedEntries,
    openings: normalizedOpenings,
    selectedOpening: selected.opening,
  });
  const extraction = {
    schemaVersion: OPENING_EXTRACTION_SCHEMA_VERSION,
    extractionId: "extraction:" + sha256(
      canonicalJson({
        analysisId: analysisId.trim(),
        sourceDigest,
      }),
    ).slice(7, 31),
    analysisId: analysisId.trim(),
    sourceDigest,
    fields,
    coverage: coverageFor(fields),
    aiRequestPlan: aiRequestPlanFor(fields),
    diagnostics: diagnosticsFor(fields),
  };
  validateOpeningExtraction(extraction, {
    allowedSourceIds: new Set(normalizedSources.map(source => source.sourceId)),
    allowedOpeningIds: new Set(normalizedOpenings.map(opening => opening.openingId)),
  });
  return extraction;
}
