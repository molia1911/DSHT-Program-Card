import { createHash } from "node:crypto";

import {
  OPENING_RECALL_RULE_VERSION,
  recallOpeningCandidates,
  segmentOpeningSentences,
} from "./opening-candidate-recall.mjs";
import { MAX_OPENINGS } from "./opening-presets.mjs";
import {
  cleanStructuredValue,
  extractStructuredOpeningFields,
  structuredSituationSummary as stateSituationSummary,
  structuredTimeLabel as stateTimeLabel,
} from "./opening-state-hints.mjs";

export const OPENING_EXTRACTION_SCHEMA_VERSION = 1;
export const OPENING_EXTRACTION_RULE_VERSION = "opening-extraction-rules-v4";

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
    .replace(/\*\*([^\n*]{1,400})\*\*/gu, "$1")
    .replace(/__([^\n_]{1,400})__/gu, "$1")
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

function openingNarrativeAndStatus(value) {
  const textValue = normalizeOpeningExtractionText(value, 12000);
  const markers = [...textValue.matchAll(
    /(?:^|\n)\s*[〔【\[]状态[〕】\]]\s*(?:\n|$)/gu,
  )];
  if (!markers.length) {
    return { narrative: textValue, status: "" };
  }
  const marker = markers.at(-1);
  const start = marker.index ?? 0;
  const end = start + marker[0].length;
  return {
    narrative: textValue.slice(0, start).trim(),
    status: textValue.slice(end).trim(),
  };
}

function extractQuotedSegments(value) {
  const segments = [];
  for (const match of String(value || "").matchAll(
    /“[^”]{0,400}”|"[^"\n]{0,400}"|「[^」]{0,400}」|『[^』]{0,400}』/gu,
  )) {
    segments.push(match[0].slice(1, -1).trim());
  }
  return segments;
}

function isDirectVocativeQuote(quote, alias) {
  if (!quote || !alias || !/(?:你|您)/u.test(quote)) return false;
  const escaped = escapeRegex(alias);
  return new RegExp(
    "^\\s*" + escaped + "(?:[，,！!：:、\\s]|$)",
    "u",
  ).test(quote);
}

function cleanCharacterNameValue(value) {
  let name = normalizeOpeningExtractionText(value, 120)
    .replace(/[`*_]/gu, "")
    .replace(/^[\s#>:\-]+|[\s#*]+$/gu, "")
    .replace(/^[「『“"'《]+|[」』”"'》]+$/gu, "")
    .trim();
  const parenthetical = name.match(/^(.+?)\s*[（(]([^）)]*)[）)]\s*$/u);
  if (parenthetical) {
    if (/(?:可换|可替换|提案|占位|示例|待定|placeholder|可选)/iu.test(
      parenthetical[2],
    )) {
      return "";
    }
    name = parenthetical[1].trim();
  }
  if (/(?:可换|可替换|提案名|占位|placeholder)/iu.test(name)) return "";
  if (/^\{\{\s*(?:user|player|char)\s*\}\}$/iu.test(name)) return "";
  if (UNRESOLVED_IDENTITY_PLACEHOLDER.test(name)
    && !isEntityPlaceholder(name)
    && !/^\{\{\s*(?:user|player|char)\s*\}\}$/iu.test(name)) {
    return "";
  }
  return name;
}

function isNonPersonRoleLabel(value) {
  const label = normalizeOpeningExtractionText(value, 80)
    .replace(/^[「『“"'《]+|[」』”"'》]+$/gu, "")
    .trim();
  return /^(?:第三者|未婚夫|未婚妻|男朋友|女朋友|男友|女友|原配|苦主|黄毛|男主|女主角?|主角|配角|人物|角色|登场人物|npc|character)$/iu.test(label);
}

function structuredEntryField(entry, pattern) {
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

function characterGender(entry) {
  if (!entry || typeof entry !== "object") return "";
  const value = structuredEntryField(
    entry,
    /^(?:性别|gender|sex)\s*[:：]\s*(.+)$/iu,
  ).toLocaleLowerCase("zh-Hans-CN");
  if (/^(?:女|女性|female|f)\b/iu.test(value) || /^女/u.test(value)) {
    return "female";
  }
  if (/^(?:男|男性|male|m)\b/iu.test(value) || /^男/u.test(value)) {
    return "male";
  }
  return "";
}

function nicknameAliasesFromEntry(entry) {
  const textValue = entryScanText(entry);
  const aliases = [];
  for (const match of textValue.matchAll(
    /(?:人称|叫他|叫她|称呼(?:他|她)?为|称为|绰号|别名|外号|昵称)\s*[「『“"]?([\p{Script=Han}A-Za-z0-9·]{2,8})(?=[，。；;：:、"'”」』\s]|$)/gu,
  )) {
    const alias = match[1].trim();
    if (!alias
      || unresolvedPlayerReference(alias)
      || /^(?:过去|过来|回去|回来|起来|出去|进来|走开|不要|一起|一声|一下|一声不吭)/u.test(alias)) {
      continue;
    }
    aliases.push(alias);
  }
  return aliases;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function unresolvedPlayerReference(value) {
  const text = normalizeOpeningExtractionText(value, 120);
  if (!text) return true;
  if (UNRESOLVED_IDENTITY_PLACEHOLDER.test(text)) return true;
  return /^(?:你|您|我|我们|你们|玩家|主角|主人公|用户|某人|自己|对方|user|player|you)$/iu.test(text);
}

function looksLikeTimeText(value) {
  const text = normalizeOpeningExtractionText(value, 160);
  if (!text || text.length > 48) return false;
  TIME_PATTERN.lastIndex = 0;
  const matched = TIME_PATTERN.test(text);
  TIME_PATTERN.lastIndex = 0;
  if (matched) return true;
  return /(?:\d{1,4}\s*年|\d{1,2}\s*月|\d{1,2}\s*[日号]|\d{1,2}\s*[:：]\s*\d{2})/u.test(text);
}

function knownOtherCharacterNames(entries) {
  const names = new Set();
  for (const entry of entries) {
    if (entry.entryType !== "character" || playerEntry(entry)) continue;
    const name = characterName(entry);
    if (name) names.add(name.toLocaleLowerCase("zh-Hans-CN"));
  }
  return names;
}

function inferNarratorCharacter(entries, selected) {
  if (!selected?.opening || !selected.text) return null;
  const { narrative } = openingNarrativeAndStatus(selected.text);
  if (!narrative) return null;
  const withoutQuotes = stripQuotedDialogue(narrative);
  const youCount = (withoutQuotes.match(/[你您]/gu) || []).length;
  const sheCount = (withoutQuotes.match(/她/gu) || []).length;
  const heCount = (withoutQuotes.match(/他/gu) || []).length;
  const characters = entries
    .filter(entry => entry.enabled !== false
      && entry.entryType === "character"
      && !playerEntry(entry))
    .map(entry => ({
      entry,
      name: characterName(entry),
      aliases: entryAliases(entry),
    }))
    .filter(item => item.name
      && !isNonPersonRoleLabel(item.name)
      && !/^\{\{\s*(?:user|player|char)\s*\}\}$/iu.test(item.name));
  if (!characters.length) return null;

  if (youCount > 0) {
    const quotes = extractQuotedSegments(selected.text);
    const scored = characters.map(item => {
      const aliases = uniqueTextList(
        [item.name, ...item.aliases],
        24,
        100,
      );
      let score = 0;
      for (const alias of aliases) {
        for (const quote of quotes) {
          if (isDirectVocativeQuote(quote, alias)) score += 1;
        }
        const directPattern = new RegExp(
          "(?:叫|称呼|称)你(?:为|做)?\\s*[「『“']?"
            + escapeRegex(alias),
          "gu",
        );
        score += [...narrative.matchAll(directPattern)].length * 2;
      }
      return { ...item, score };
    })
      .filter(item => item.score > 0)
      .sort((left, right) => right.score - left.score);
    if (scored.length
      && (scored.length === 1 || scored[0].score > scored[1].score)) {
      return {
        entry: scored[0].entry,
        name: scored[0].name,
        gender: characterGender(scored[0].entry),
        ruleId: "opening.vocative-protagonist",
        confidence: 0.88,
      };
    }
  }

  if (youCount <= 2 && sheCount + heCount >= 4) {
    const targetGender = sheCount >= heCount ? "female" : "male";
    const sentences = withoutQuotes
      .split(/(?<=[。！？!?；;])/u)
      .map(value => value.trim())
      .filter(Boolean);
    const lead = sentences.slice(0, 2).join("");
    if (!lead) return null;
    const matches = [];
    for (const item of characters) {
      const gender = characterGender(item.entry);
      if (gender && gender !== targetGender) continue;
      const aliases = uniqueTextList(
        [item.name, ...item.aliases],
        24,
        100,
      );
      let index = -1;
      let matched = "";
      for (const alias of aliases) {
        const at = lead.indexOf(alias);
        if (at >= 0 && (index < 0
          || at < index
          || (at === index && alias.length > matched.length))) {
          index = at;
          matched = alias;
        }
      }
      if (index >= 0) matches.push({ ...item, index, matched });
    }
    matches.sort((left, right) =>
      left.index - right.index
      || right.matched.length - left.matched.length);
    if (matches.length
      && (matches.length === 1 || matches[0].index < matches[1].index)) {
      return {
        entry: matches[0].entry,
        name: matches[0].name,
        gender: targetGender,
        ruleId: "opening.third-person-protagonist",
        confidence: 0.86,
      };
    }
  }
  return null;
}

function isPlausibleProtagonistName(value, knownOtherNames = new Set()) {
  const name = normalizeOpeningExtractionText(value, 120)
    .replace(/^[「『“"'《]+|[」』”"'》]+$/gu, "")
    .trim();
  if (!name || Array.from(name).length < 2 || name.length > 40) return false;
  if (unresolvedPlayerReference(name)) return false;
  if (!/^[\p{L}\p{M}·・'’\- ]+$/u.test(name)) return false;
  if (/(?:老板|学生|老师|教师|医生|护士|工人|农民|警察|骑士|法师|战士|仆人|助手|管家|母亲|父亲|姐姐|妹妹|哥哥|弟弟|妻子|丈夫|女友|男友|朋友|同学|同事|上司|下属|主人|客人|顾客|孩子|少女|少年|男人|女人|男孩|女孩|团长|队长|主角|玩家|用户)$/u.test(name)) {
    return false;
  }
  if (knownOtherNames.has(name.toLocaleLowerCase("zh-Hans-CN"))) {
    return false;
  }
  return isPlausibleCharacterName(name);
}

function splitTimeLocationFrameClause(value) {
  const clause = normalizeOpeningExtractionText(
    String(value || "").replace(/\*\*/gu, ""),
    120,
  );
  const separated = clause.match(/^(.{2,40}?)\s*的\s*(.{2,60})$/u);
  if (separated && looksLikeTimeText(separated[1])) {
    return {
      time: normalizeOpeningExtractionText(separated[1], 160),
      location: normalizeOpeningExtractionText(separated[2], 120),
    };
  }
  return { time: "", location: clause };
}

function parseOpeningFrameStatements(
  textValue,
  { knownOtherNames = new Set() } = {},
) {
  const result = {
    names: [],
    identities: [],
    times: [],
    locations: [],
  };
  const text = normalizeOpeningExtractionText(textValue, 12000);
  if (!text) return result;
  const add = (list, value) => {
    const normalized = normalizeOpeningExtractionText(value, 160);
    if (!normalized) return;
    const key = normalized.toLocaleLowerCase("zh-Hans-CN");
    if (!list.some(item =>
      item.toLocaleLowerCase("zh-Hans-CN") === key)) {
      list.push(normalized);
    }
  };

  const framePattern = /你将作为\s*([^，,。！？!?\n]{1,40})\s*[，,]\s*(?:于|在)\s*([^。！？!?\n]{2,80}?)\s*(?:开始|开场|展开|醒来|苏醒)/gu;
  for (const match of text.matchAll(framePattern)) {
    const role = normalizeOpeningExtractionText(match[1], 80)
      .replace(/^[「『“"《]+|[」』”"》]+$/gu, "")
      .trim();
    if (role
      && !unresolvedPlayerReference(role)
      && isPlausibleIdentityValue(role)) {
      add(result.identities, role);
    }
    const timeLocation = splitTimeLocationFrameClause(match[2]);
    if (timeLocation.time) add(result.times, timeLocation.time);
    if (timeLocation.location
      && !unresolvedPlayerReference(timeLocation.location)
      && isPlausibleLocation(timeLocation.location)) {
      add(result.locations, timeLocation.location);
    }
  }

  const roleNamePatterns = [
    /(?:作为|身为)\s*[「『“"]([^」』”"]{2,60})[」』”"]\s*的\s*([^，,。！？!?\n]{1,40})\s*[，,]\s*你/gu,
    /(?:作为|身为)\s*([\p{Script=Han}]{2,16})\s*的\s*([^，,。！？!?\n]{1,40})\s*[，,]\s*你/gu,
  ];
  for (const pattern of roleNamePatterns) {
    for (const match of text.matchAll(pattern)) {
      const role = normalizeOpeningExtractionText(match[1], 80).trim();
      const name = normalizeOpeningExtractionText(match[2], 120).trim();
      if (!isPlausibleIdentityValue(role)
        || unresolvedPlayerReference(role)) {
        continue;
      }
      add(result.identities, role);
      if (isPlausibleProtagonistName(name, knownOtherNames)) {
        add(result.names, name);
      }
    }
  }
  return result;
}

function isOpeningFrameSentence(value) {
  const sentence = normalizeOpeningExtractionText(value, 240)
    .replace(/\*\*/gu, "")
    .trim();
  return /^(?:你将作为|你将扮演)\s*[^。！？!?\n]{1,80}[，,]\s*(?:在|于)\s*[^。！？!?\n]{2,80}\s*(?:开始|开场|展开|醒来|苏醒)[。.!！]?$/u.test(sentence);
}

function buildOpeningRecallContext({
  entries,
  selected,
  protagonistNames,
}) {
  const lexicon = [];
  for (const entry of entries) {
    if (entry.entryType === "character") {
      for (const alias of entryAliases(entry)) {
        lexicon.push({ term: alias, kind: "character" });
      }
    } else if (entry.entryType === "location") {
      for (const name of locationNamesForEntry(entry)) {
        lexicon.push({ term: name, kind: "location" });
      }
    }
  }
  for (const name of protagonistNames) {
    if (name) lexicon.push({ term: name, kind: "player" });
  }
  const selectedRecall = selected.text
    ? recallOpeningCandidates({
        text: selected.text,
        lexicon,
        limitPerField: 5,
      })
    : null;
  return {
    selected: selectedRecall,
  };
}

function recallSentencesFor(recall, slotId) {
  return recall?.fields?.[slotId]?.candidates ?? [];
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
    ...nicknameAliasesFromEntry(entry),
  ], 24, 120)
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

function protagonistNameCandidates(
  card,
  entries,
  selected,
  frame,
  narratorProfile = null,
) {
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
  if (selected.opening) {
    for (const name of frame?.names || []) {
      candidates.push(createCandidate(
        "protagonist.displayName",
        name,
        "derived",
        "opening.explicit-role-name",
        0.92,
        [openingEvidence(selected.opening)],
      ));
    }
  }
  const knownOtherNames = knownOtherCharacterNames(entries);
  const namePatterns = [
    /(?:^|[\n。！？!?，,])\s*你(?:叫|名叫|名为|本名是|的名字是|的姓名是|的称呼是)\s*[「『“"'《]?([\p{L}\p{M}·・'’\- ]{1,24}?)(?=[」』”"'》]?[，,。！？!?；;\n]|$)/gu,
    /(?:^|[\n。！？!?，,])\s*(?:主角|玩家|主人公)(?:是|叫|名叫|名为)\s*[「『“"'《]?([\p{L}\p{M}·・'’\- ]{1,24}?)(?=[」』”"'》]?[，,。！？!?；;\n]|$)/gu,
  ];
  for (const source of cardFields(card)) {
    if (!["description", "scenario"].includes(source.field)) continue;
    for (const pattern of namePatterns) {
      for (const match of source.value.matchAll(pattern)) {
        const name = normalizeOpeningExtractionText(match[1], 120);
        if (!isPlausibleProtagonistName(name, knownOtherNames)) continue;
        candidates.push(createCandidate(
          "protagonist.displayName",
          name,
          "card",
          "card.explicit-player-name",
          0.84,
          [cardEvidence(source.field, source.label, source.value)],
        ));
      }
    }
  }
  if (selected.opening && selected.text) {
    for (const pattern of namePatterns) {
      for (const match of selected.text.matchAll(pattern)) {
        const name = normalizeOpeningExtractionText(match[1], 120);
        if (!isPlausibleProtagonistName(name, knownOtherNames)) continue;
        candidates.push(createCandidate(
          "protagonist.displayName",
          name,
          "derived",
          "opening.explicit-player-name",
          0.88,
          [openingEvidence(selected.opening)],
        ));
      }
    }
  }
  if (candidates.filter(Boolean).length === 0
    && narratorProfile?.name
    && selected.opening) {
    candidates.push(createCandidate(
      "protagonist.displayName",
      narratorProfile.name,
      "derived",
      narratorProfile.ruleId,
      narratorProfile.confidence,
      [
        openingEvidence(selected.opening),
        entryEvidence(narratorProfile.entry),
      ],
    ));
  }
  return candidates.filter(Boolean);
}

function identityCandidates(
  card,
  entries,
  selected,
  recall,
  frame,
  protagonistProfile = null,
) {
  const candidates = [];
  if (selected.opening && NON_NARRATIVE_OPENING_KINDS.has(selected.kind)) {
    return candidates;
  }
  const addIdentityMatches = (
    textValue,
    origin,
    ruleId,
    confidence,
    ref,
    patterns,
  ) => {
    for (const candidate of candidateMatches(
      "protagonist.identity",
      textValue,
      origin,
      ruleId,
      confidence,
      ref,
      patterns,
    )) {
      if (isPlausibleIdentityValue(candidate.value)
        && !unresolvedPlayerReference(candidate.value)) {
        candidates.push(candidate);
      }
    }
  };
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
  if (protagonistProfile?.entry) {
    const value = structuredEntryField(
      protagonistProfile.entry,
      /^(?:身份|职业|角色定位|角色身份|身份设定|role|occupation|identity)\s*[:：]\s*(.+)$/iu,
    );
    if (value
      && isPlausibleIdentityValue(value)
      && !unresolvedPlayerReference(value)) {
      candidates.push(createCandidate(
        "protagonist.identity",
        value,
        "worldbook",
        "worldbook.narrator-entry-identity",
        0.88,
        [entryEvidence(protagonistProfile.entry)],
      ));
    }
  }
  if (selected.opening) {
    for (const value of frame?.identities || []) {
      candidates.push(createCandidate(
        "protagonist.identity",
        value,
        "derived",
        "opening.explicit-role-identity",
        0.94,
        [openingEvidence(selected.opening)],
      ));
    }
  }
  const patterns = [
    /(?:(?<![与和跟同])你是|你是一位|你是一名|你将扮演(?:一位|一名)?|玩家(?:是|扮演)(?:一位|一名)?|你的身份(?:是|为)?)\s*([^\n，,。！？!?；;]{2,100})/giu,
    /(?:^|[\n。.!?])\s*you are (?:a |an |the )?([^\n,.!?;]{2,100})/giu,
  ];
  const explicitPatterns = [
    /(?:作为|身为)\s*[「『“"]([^」』”"]{2,60})[」』”"]\s*的\s*[^，,。！？!?\n]{1,40}\s*[，,]\s*你/gu,
    /(?:作为|身为)\s*([\p{Script=Han}]{2,16})\s*的\s*[^，,。！？!?\n]{1,40}\s*[，,]\s*你/gu,
    /你将(?:作为|扮演)\s*([^，,。！？!?\n]{2,40})\s*[，,]\s*(?:在|于)/gu,
    /你(?:将|要)?扮演\s*[「『“"]([^」』”"]{2,60})[」』”"]/gu,
    /你的?身份(?:是|为)?\s*[「『“"]([^」』”"]{2,60})[」』”"]/gu,
  ];
  const allPatterns = [...patterns, ...explicitPatterns];
  const rolePatterns = [
    /(?:你(?:叫|是|作为|身为)[^。！？\n]{0,30}[。！？\n]\s*)([\p{Script=Han}]{1,12}(?:独苗|独子|独女|少爷|小姐|公子|千金|少主|继承人))/gu,
  ];
  for (const source of cardFields(card)) {
    if (!["description", "scenario", "personality"].includes(source.field)) continue;
    addIdentityMatches(
      source.value,
      "card",
      "card.explicit-player-identity",
      source.field === "personality" ? 0.72 : 0.84,
      cardEvidence(source.field, source.label, source.value),
      allPatterns,
    );
    if (source.field === "description") {
      addIdentityMatches(
        source.value,
        "card",
        "card.player-role-phrase",
        0.68,
        cardEvidence(source.field, source.label, source.value),
        rolePatterns,
      );
    }
  }
  for (const entry of entries) {
    if (!["character", "culture"].includes(entry.entryType)) continue;
    addIdentityMatches(
      entry.excerpt,
      "worldbook",
      "worldbook.explicit-player-identity",
      0.7,
      entryEvidence(entry),
      allPatterns,
    );
  }
  if (selected.text) {
    const openingRef = openingEvidence(selected.opening);
    addIdentityMatches(
      selected.text,
      "derived",
      "opening.explicit-player-identity",
      0.9,
      openingRef,
      explicitPatterns,
    );
    for (const sentence of recallSentencesFor(
      recall?.selected,
      "protagonist.identity",
    )) {
      addIdentityMatches(
        sentence.text,
        "derived",
        "opening.recalled-player-identity",
        0.84,
        openingRef,
        allPatterns,
      );
    }
    addIdentityMatches(
      selected.text,
      "derived",
      "opening.explicit-player-identity",
      0.78,
      openingRef,
      patterns,
    );
  }
  return candidates;
}

function isPlausibleIdentityValue(value) {
  const identity = normalizeOpeningExtractionText(value, 120);
  if (!identity || identity.length < 2 || identity.length > 120) return false;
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
  if (isOpeningFrameSentence(line)) return true;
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

function firstStatusPlace(value) {
  const line = cleanStructuredValue(value, 240);
  if (!line) return "";
  const first = line.split(/[，,；;。]/u)
    .map(part => part.trim())
    .find(Boolean) || "";
  const normalized = trimLocationLead(first);
  return normalized && isPlausibleLocation(normalized) ? normalized : "";
}

function statusLocationFromState(state, protagonistProfile = null) {
  if (!state) return "";
  const she = cleanStructuredValue(state.sheLocation, 240);
  const he = cleanStructuredValue(state.heLocation, 240);
  const withProtagonist = value =>
    /(?:和你(?:一起|在一起)?|与你(?:一起|同处)?|同处|在一起|在你身边|同在一处)/u.test(value);
  let chosen = "";
  if (protagonistProfile?.gender === "female") {
    chosen = firstStatusPlace(she);
  } else if (protagonistProfile?.gender === "male") {
    if (withProtagonist(she)) chosen = firstStatusPlace(she);
    else if (withProtagonist(he)) chosen = firstStatusPlace(he);
  } else if (withProtagonist(she)) {
    chosen = firstStatusPlace(she);
  } else if (withProtagonist(he)) {
    chosen = firstStatusPlace(he);
  }
  return chosen;
}

function currentSituationLocation(state, protagonistProfile = null) {
  const structured = cleanStructuredValue(state?.location, 120);
  if (structured && isPlausibleLocation(structured)) return structured;
  return statusLocationFromState(state, protagonistProfile);
}

function situationFromSelectedOpening(
  opening,
  textValue,
  maxTailSentences = 3,
) {
  const { narrative } = openingNarrativeAndStatus(textValue);
  const cleaned = stripPresentationMarkup(narrative)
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
  if (!paragraphs.length) return "";
  const sentences = segmentOpeningSentences(paragraphs.join("\n\n"))
    .map(item => item.text)
    .map(value => value.trim())
    .filter(sentence =>
      sentence && !isOpeningFrameSentence(sentence));
  if (!sentences.length) return "";
  const selectedSentences = [];
  let length = 0;
  for (let index = sentences.length - 1; index >= 0; index -= 1) {
    const sentence = sentences[index];
    if (selectedSentences.length >= maxTailSentences) {
      break;
    }
    if (length + sentence.length > MAX_SITUATION) {
      if (selectedSentences.length === 0) {
        selectedSentences.unshift(normalizeOpeningExtractionText(
          sentence.slice(-MAX_SITUATION),
          MAX_SITUATION,
        ));
      }
      break;
    }
    selectedSentences.unshift(sentence);
    length += sentence.length;
    if (length >= 32 && selectedSentences.length >= 2) break;
  }
  const situation = normalizeOpeningExtractionText(
    selectedSentences.join("")
      || normalizeOpeningExtractionText(sentences[0], MAX_SITUATION),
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

function situationCandidates(card, selected, protagonistProfile = null) {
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
    const structuredLocation = cleanStructuredValue(state.location, 120);
    const situation = situationFromSelectedOpening(
      selected.opening,
      selected.text,
      structuredLocation ? 1 : 3,
    );
    const location = currentSituationLocation(state, protagonistProfile);
    const time = stateTimeLabel(state);
    const stateSummary = stateSituationSummary({
      ...state,
      ...(location ? { location } : {}),
    });
    if (situation && stateSummary) {
      const prefix = [];
      if (location && !situation.includes(location)) {
        prefix.push("当前场景：" + location);
      }
      if (time && !situation.includes(time)) {
        prefix.push("当前时间：" + time);
      }
      if (prefix.length) {
        const combined = normalizeOpeningExtractionText(
          prefix.join("；") + "。" + situation,
          MAX_SITUATION,
        );
        if (isNarrativeSituation(combined)) {
          return [createCandidate(
            "scene.situation",
            combined,
            "derived",
            "opening.structured-situation-summary",
            0.86,
            [openingEvidence(selected.opening)],
          )].filter(Boolean);
        }
      }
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
  if (/^(?:未知|无|不详|不清楚|不在|未定|不明)$/u.test(location)) return false;
  if (/(?:版本|正则|日志|台词|物品|关系动态|主角|推荐使用|请确认|请提供)/iu.test(location)) {
    return false;
  }
  if (/(?:举着|拿着|绕着|推开|打开|关上|走到|回到|来到|说道|问道|喊道|笑道|掏出|刷卡|听见|看见|响起|震动)/u.test(location)) {
    return false;
  }
  if (/(?:有(?:一)?(?:家|座|间|处|个)|等下|等会儿|叫你|喊你|叫巷|就在|一桌旧识)/u.test(location)) {
    return false;
  }
  if (/(?:^|[^现正存])在/u.test(location)) return false;
  if (/^[的着了地]/u.test(location)) return false;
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
  for (let index = 0; index < 6; index += 1) {
    const next = current
      .replace(
        /^(?:(?:今天|今日|当天|昨日|翌日|次日|今晚|今夜|当晚)\s*(?:凌晨|黎明|清晨|早晨|上午|中午|正午|下午|午后|傍晚|黄昏|晚上|夜晚|夜里|深夜|午夜)?|(?:凌晨|黎明|清晨|早晨|上午|中午|正午|下午|午后|傍晚|黄昏|晚上|夜晚|夜里|深夜|午夜|春天|春季|夏天|夏季|秋天|秋季|冬天|冬季|monday|tuesday|wednesday|thursday|friday|saturday|sunday|dawn|morning|noon|afternoon|dusk|evening|night|midnight|spring|summer|autumn|winter))(?:\s*的\s*|\s+)/iu,
        "",
      )
      .replace(
        /^(?:(?:故事始于|故事发生(?:在)?|背景设定(?:在)?|设定在|你|他|她|我们|玩家|正在|刚刚|已经|来到|走进|进入|身处|抵达|住在|前往|回到|返回|站在|在|于|把|将|这|那)+|(?:you|he|she|we|they|at|in|on|to|from|the|a|an)\s+)/iu,
        "",
      )
      .replace(
        /^(?:这里|那里|这儿|那儿|当前|此时|此刻|就在|就|到|在|于|从|往|向|去|回)\s*/u,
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
  const unquoted = stripQuotedDialogue(textValue);
  const clauses = unquoted
    .split(/[。！？!?；;\n，,]/u)
    .map(value => value.trim())
    .filter(Boolean);
  const explicitPatterns = [
    /(?:地点|场景|位置)\s*[:：]\s*([^\n，。；！？!?;]{2,40})/gmu,
    /(?:位于|坐落于|来到|走进|进入|进了|进到|推开|身处|抵达|住在|前往|回到|返回|站在)\s*[：:]?\s*([^\n，。；！？!?;]{2,40})/giu,
    /(?:location|setting|place)\s*[:：]\s*([^\n,.;!?]{2,60})/gi,
  ];
  for (const clause of clauses) {
    for (const pattern of explicitPatterns) {
      for (const match of clause.matchAll(pattern)) {
        values.push(match[1]);
      }
    }
  }
  const nounPattern = /([\p{Script=Han}0-9A-Za-z_·'\-\s]{1,40}(?:旅店|旅馆|酒店|客栈|公寓|宅邸|庄园|学校|学院|大学|医院|公司|咖啡馆|酒吧|餐厅|小镇|城市|村庄|岛屿|港口|车站|机场|宫殿|城堡|森林|沙漠|洞穴|楼|阁|院|府|宅|馆|店|厅|堂|房间|房|屋|室|码头|街|巷|坊|教室|办公室|办公楼|教学楼|走廊|宿舍|食堂|操场|图书馆|实验室|公安分局|分局|派出所|警局|inn|hotel|hostel|apartment|manor|school|college|university|hospital|company|cafe|bar|restaurant|town|city|village|island|port|station|airport|palace|castle|forest|desert|cave))/giu;
  for (const clause of clauses) {
    for (const match of clause.matchAll(nounPattern)) {
      values.push(match[1]);
    }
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

function locationCandidates(
  card,
  entries,
  selected,
  recall,
  frame,
  protagonistProfile = null,
) {
  const candidates = [];
  if (selected.opening && NON_NARRATIVE_OPENING_KINDS.has(selected.kind)) {
    return candidates;
  }
  const stateLocation = cleanStructuredValue(selected.state?.location, 120);
  if (stateLocation && isPlausibleLocation(stateLocation)) {
    return [createCandidate(
      "scene.location",
      stateLocation,
      "derived",
      "opening.structured-current-location",
      0.94,
      [openingEvidence(selected.opening)],
    )].filter(Boolean);
  }
  if (selected.opening && frame?.locations?.length) {
    return frame.locations.map(value => createCandidate(
      "scene.location",
      value,
      "derived",
      "opening.explicit-frame-location",
      0.94,
      [openingEvidence(selected.opening)],
    )).filter(Boolean);
  }
  const statusLocation = statusLocationFromState(
    selected.state,
    protagonistProfile,
  );
  if (statusLocation) {
    return [createCandidate(
      "scene.location",
      statusLocation,
      "derived",
      "opening.structured-status-location",
      0.94,
      [openingEvidence(selected.opening)],
    )].filter(Boolean);
  }
  if (selected.text) {
    const { narrative } = openingNarrativeAndStatus(selected.text);
    const tailLength = 1600;
    const tail = narrative.slice(-tailLength);
    const scopes = tail && tail !== narrative
      ? [{
          text: tail,
          minIndex: Math.max(0, narrative.length - tailLength),
          maxIndex: narrative.length,
        }, {
          text: narrative,
          minIndex: 0,
          maxIndex: narrative.length,
        }]
      : [{
          text: narrative,
          minIndex: 0,
          maxIndex: narrative.length,
        }];
    for (const scope of scopes) {
      const scopeLower = scope.text.toLocaleLowerCase("zh-Hans-CN");
      const locationEntries = referencedEntries(
        entries,
        scope.text,
        "location",
      ).sort((left, right) => {
        const leftIndex = locationNamesForEntry(left)
          .map(name => scopeLower.indexOf(
            name.toLocaleLowerCase("zh-Hans-CN"),
          ))
          .filter(index => index >= 0)
          .sort((a, b) => a - b)[0] ?? Number.MAX_SAFE_INTEGER;
        const rightIndex = locationNamesForEntry(right)
          .map(name => scopeLower.indexOf(
            name.toLocaleLowerCase("zh-Hans-CN"),
          ))
          .filter(index => index >= 0)
          .sort((a, b) => a - b)[0] ?? Number.MAX_SAFE_INTEGER;
        return leftIndex - rightIndex;
      });
      for (const entry of locationEntries) {
        const value = locationNamesForEntry(entry)
          .filter(name =>
            scopeLower.includes(name.toLocaleLowerCase("zh-Hans-CN")))
          .sort((left, right) =>
            right.length - left.length
            || scopeLower.indexOf(left.toLocaleLowerCase("zh-Hans-CN"))
              - scopeLower.indexOf(right.toLocaleLowerCase("zh-Hans-CN")))[0]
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
      for (const sentence of recallSentencesFor(
        recall?.selected,
        "scene.location",
      )) {
        if (sentence.start < scope.minIndex
          || sentence.start >= scope.maxIndex) {
          continue;
        }
        for (const value of locationCaptures(sentence.text)) {
          candidates.push(createCandidate(
            "scene.location",
            value,
            "derived",
            "opening.recalled-location-phrase",
            sentence.start >= scope.maxIndex - 1600 ? 0.84 : 0.74,
            [openingEvidence(selected.opening)],
          ));
        }
      }
      if (candidates.length > 0) return candidates.filter(Boolean);
      for (const value of locationCaptures(scope.text)) {
        candidates.push(createCandidate(
          "scene.location",
          value,
          "derived",
          "opening.location-phrase",
          0.68,
          [openingEvidence(selected.opening)],
        ));
      }
      if (candidates.length > 0) {
        return candidates.filter((candidate, index, list) =>
          candidate
          && list.findIndex(item => item?.value === candidate.value) === index);
      }
    }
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

function parseClockNumber(value) {
  const textValue = normalizeOpeningExtractionText(value, 12);
  if (/^\d{1,3}$/u.test(textValue)) return Number(textValue);
  const digits = new Map([
    ["零", 0],
    ["一", 1],
    ["二", 2],
    ["两", 2],
    ["三", 3],
    ["四", 4],
    ["五", 5],
    ["六", 6],
    ["七", 7],
    ["八", 8],
    ["九", 9],
  ]);
  let total = 0;
  let current = 0;
  for (const char of textValue) {
    if (digits.has(char)) {
      current = digits.get(char);
    } else if (char === "十") {
      total += (current || 1) * 10;
      current = 0;
    } else {
      return NaN;
    }
  }
  return total + current;
}

function daypartClockBias(value) {
  const textValue = normalizeOpeningExtractionText(value, 80);
  if (/(?:凌晨|黎明|清晨|早晨|上午)/u.test(textValue)) return "am";
  if (/(?:中午|正午)/u.test(textValue)) return "noon";
  if (/(?:下午|午后|傍晚|黄昏|晚上|夜晚|夜里|深夜|午夜)/u.test(textValue)) {
    return "pm";
  }
  return "";
}

function clockMinutesFor(hour, minute, bias, referenceMinutes) {
  if (!Number.isSafeInteger(hour) || !Number.isSafeInteger(minute)
    || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  let normalizedHour = hour;
  if (hour <= 12) {
    if (bias === "am") {
      normalizedHour = hour === 12 ? 0 : hour;
    } else if (bias === "noon") {
      normalizedHour = 12;
    } else if (bias === "pm") {
      normalizedHour = hour === 12 ? 12 : hour + 12;
    } else if (Number.isFinite(referenceMinutes)) {
      if (referenceMinutes >= 12 * 60 && hour < 12) {
        normalizedHour = hour + 12;
      } else if (referenceMinutes < 12 * 60 && hour >= 12) {
        normalizedHour = hour % 12;
      }
    }
  }
  return normalizedHour * 60 + minute;
}

function clockMentionsFromNarrative(textValue, referenceMinutes) {
  const { narrative } = openingNarrativeAndStatus(textValue);
  const tail = narrative.slice(-1600);
  const segments = tail
    .split(/(?<=[。！？!?；;\n])/u)
    .map(value => value.trim())
    .filter(Boolean);
  const mentions = [];
  const pattern = /(?:(凌晨|黎明|清晨|早晨|上午|中午|正午|下午|午后|傍晚|黄昏|晚上|夜晚|夜里|深夜|午夜)\s*)?(?:([0-9零一二两三四五六七八九十]{1,3})\s*点\s*(半|过一刻|过三刻|过[零一二两三四五六七八九十0-9]{1,3}分?|整|钟)?|([01]?\d|2[0-3])\s*[:：]\s*([0-5]\d))/gu;
  for (const segment of segments) {
    if (/(?:昨天|昨日|昨夜|明天|明日|明晚|次日|翌日|后天|前天|曾经|当年|回忆)/u.test(segment)) {
      continue;
    }
    for (const match of segment.matchAll(pattern)) {
      const daypart = match[1] || "";
      let hour = NaN;
      let minute = 0;
      if (match[4] !== undefined) {
        hour = Number(match[4]);
        minute = Number(match[5]);
      } else {
        if (match[2] === "一" && !daypart && !match[3]) continue;
        hour = parseClockNumber(match[2]);
        const suffix = match[3] || "";
        if (suffix === "半") minute = 30;
        else if (suffix === "过一刻") minute = 15;
        else if (suffix === "过三刻") minute = 45;
        else if (suffix.startsWith("过")) {
          minute = parseClockNumber(suffix.slice(1).replace(/分$/u, ""));
        }
      }
      const minutes = clockMinutesFor(
        hour,
        minute,
        daypartClockBias(daypart || segment),
        referenceMinutes,
      );
      if (minutes === null) continue;
      mentions.push({
        minutes,
        phrase: match[0].trim(),
        index: match.index ?? 0,
      });
    }
  }
  return mentions;
}

function statusClockReference(stateTime) {
  const textValue = normalizeOpeningExtractionText(stateTime, 160);
  const numeric = textValue.match(/(\d{1,2})\s*[:：]\s*(\d{2})/u);
  if (numeric) {
    const hour = Number(numeric[1]);
    const minute = Number(numeric[2]);
    if (hour <= 23 && minute <= 59) {
      return hour * 60 + minute;
    }
  }
  const mentions = clockMentionsFromNarrative(textValue, NaN);
  return mentions.length ? mentions[0].minutes : NaN;
}

function detectNarrativeClockConflict(textValue, stateTime) {
  const referenceMinutes = statusClockReference(stateTime);
  const mentions = clockMentionsFromNarrative(textValue, referenceMinutes);
  if (mentions.length < 2) return null;
  for (let index = 1; index < mentions.length; index += 1) {
    const previous = mentions[index - 1];
    const current = mentions[index];
    if (current.minutes < previous.minutes
      && previous.minutes - current.minutes <= 240) {
      return { previous, current };
    }
  }
  return null;
}

function conflictingTimeLabel(conflict, stateTime) {
  if (!conflict?.previous) return "";
  const minutes = conflict.previous.minutes;
  const hour = String(Math.floor(minutes / 60) % 24).padStart(2, "0");
  const minute = String(minutes % 60).padStart(2, "0");
  const clock = hour + ":" + minute;
  const statusClock = normalizeOpeningExtractionText(stateTime, 160)
    .match(/\d{1,2}\s*[:：]\s*\d{2}/u)?.[0];
  if (statusClock) {
    return normalizeOpeningExtractionText(
      stateTime.replace(statusClock, clock),
      160,
    );
  }
  const daypart = normalizeOpeningExtractionText(stateTime, 160)
    .match(/(?:凌晨|黎明|清晨|早晨|上午|中午|正午|下午|午后|傍晚|黄昏|晚上|夜晚|夜里|深夜|午夜)/u)?.[0] || "";
  return normalizeOpeningExtractionText(
    (daypart ? daypart + " " : "") + clock,
    160,
  );
}

function timeCandidates(card, selected, recall, frame) {
  const candidates = [];
  if (selected.opening && NON_NARRATIVE_OPENING_KINDS.has(selected.kind)) {
    return candidates;
  }
  const stateTime = stateTimeLabel(selected.state);
  if (stateTime) {
    const openingRef = openingEvidence(selected.opening);
    const candidates = [createCandidate(
      "scene.time",
      stateTime,
      "derived",
      "opening.structured-current-time",
      0.94,
      [openingRef],
    )];
    const conflict = detectNarrativeClockConflict(selected.text, stateTime);
    if (conflict) {
      const label = conflictingTimeLabel(conflict, stateTime);
      if (label && label !== stateTime) {
        candidates.push(createCandidate(
          "scene.time",
          label,
          "derived",
          "opening.narrative-time-conflict",
          0.62,
          [openingRef],
        ));
      }
    }
    return candidates.filter(Boolean);
  }
  if (selected.opening && frame?.times?.length) {
    return frame.times.slice(0, MAX_CANDIDATES_PER_SLOT)
      .map(value => createCandidate(
        "scene.time",
        value,
        "derived",
        "opening.explicit-frame-time",
        0.94,
        [openingEvidence(selected.opening)],
      ))
      .filter(Boolean);
  }
  if (selected.text) {
    const openingRef = openingEvidence(selected.opening);
    const baselineTimes = timeValuesFromNarrative(selected.text)
      .slice(0, MAX_CANDIDATES_PER_SLOT);
    const baselineKeys = new Set(
      baselineTimes.map(match =>
        match.value.toLocaleLowerCase("zh-Hans-CN")),
    );
    for (const sentence of recallSentencesFor(
      recall?.selected,
      "scene.time",
    )) {
      for (const match of timeValuesFromNarrative(sentence.text)
        .slice(0, MAX_CANDIDATES_PER_SLOT)) {
        if (!baselineKeys.has(
          match.value.toLocaleLowerCase("zh-Hans-CN"),
        )) {
          continue;
        }
        const absoluteIndex = sentence.start + match.index;
        candidates.push(createCandidate(
          "scene.time",
          match.value,
          "derived",
          match.composed
            ? "opening.composed-time"
            : "opening.recalled-time",
          match.composed
            ? 0.9
            : absoluteIndex <= 800 ? 0.84 : 0.72,
          [openingRef],
        ));
      }
    }
    for (const match of baselineTimes) {
      const isNearStart = match.index <= 800;
      candidates.push(createCandidate(
        "scene.time",
        match.value,
        "derived",
        match.composed
          ? "opening.composed-time"
          : "opening.time-keyword",
        match.composed ? 0.9 : isNearStart ? 0.82 : 0.66,
        [openingRef],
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
  const explicitName = structuredEntryField(
    entry,
    /^(?:姓名|名字|名称|name)\s*[:：]\s*(.+)$/iu,
  );
  if (explicitName) {
    const cleaned = cleanCharacterNameValue(explicitName);
    return cleaned
      && isPlausibleCharacterName(cleaned)
      && !isNonPersonRoleLabel(cleaned)
      ? cleaned
      : "";
  }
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
    && !isNonPersonRoleLabel(stripped)
    && isPlausibleCharacterName(stripped)) {
    return stripped;
  }
  for (const key of entry.keys || []) {
    const value = normalizeOpeningExtractionText(key, 120);
    if (value
      && !/(?:地点|场景|位置|location|place)/iu.test(value)
      && !isNonPersonRoleLabel(value)
      && !/^\{\{\s*(?:user|player|char)\s*\}\}$/iu.test(value)
      && isPlausibleCharacterName(value)) {
      return value;
    }
  }
  return "";
}

function splitExplicitCastList(value) {
  return normalizeOpeningExtractionText(value, 2000)
    .split(/[、，,；;]|(?:以及|还有)/u)
    .flatMap(part => {
      const trimmed = part.trim();
      if (trimmed
        && !/\s/u.test(trimmed)
        && /[和与及]/u.test(trimmed)) {
        const pieces = trimmed
          .split(/[和与及]/u)
          .map(piece => piece.trim())
          .filter(Boolean);
        if (pieces.length > 1
          && pieces.every(piece =>
            Array.from(piece).length >= 2
            && Array.from(piece).length <= 8)) {
          return pieces;
        }
      }
      return [trimmed];
    })
    .map(part => normalizeOpeningExtractionText(
      part
        .replace(/^[（(][^）)]{1,40}[）)]\s*/u, "")
        .replace(/[（(][^）)]{0,80}[）)]\s*$/u, "")
        .replace(/^[\s#*>\-]+|[\s#*]+$/gu, ""),
      60,
    ))
    .filter(Boolean);
}

function explicitCastNamesFromText(textValue, protagonistNames) {
  const text = normalizeOpeningExtractionText(textValue, 12000);
  if (!text) return [];
  const protagonistKeys = new Set(
    protagonistNames.map(value =>
      value.toLocaleLowerCase("zh-Hans-CN")),
  );
  const names = [];
  const seen = new Set();
  const addName = value => {
    const name = normalizeOpeningExtractionText(value, 60)
      .replace(/^[「『“"'《]+|[」』”"'》]+$/gu, "")
      .trim();
    if (!name || Array.from(name).length > 24) return;
    const key = name.toLocaleLowerCase("zh-Hans-CN");
    if (protagonistKeys.has(key)
      || unresolvedPlayerReference(name)
      || !isPlausibleCharacterName(name)
      || /(?:正在|站在|坐在|说道|看着|拿着|擦|清点|敲打|走来|走向|望向|手里)/u.test(name)) {
      return;
    }
    if (seen.has(key)) return;
    seen.add(key);
    names.push(name);
  };
  const patterns = [
    /(?:在场人物|在场角色|同场人物|同场角色|登场人物|出场人物|在场)\s*[:：]\s*([^\n。！？!?]{2,160})/gu,
    /(?:身边|身旁|旁边)(?:还)?(?:站着|坐着|有|是)\s*([^\n。！？!?]{2,120})/gu,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      for (const part of splitExplicitCastList(match[1])) {
        addName(part);
      }
    }
  }
  return names.slice(0, 12);
}

function personNamesFromEntryLists(entries) {
  const names = [];
  const blocked = new Set([
    "世界",
    "现实",
    "未知",
    "玩家",
    "主角",
    "角色",
    "人物",
    "女性",
    "男性",
    "朋友",
    "旧识",
    "上帝",
    "系统",
    "众人",
    "大家",
  ]);
  for (const entry of entries) {
    const textValue = entryScanText(entry);
    for (const match of textValue.matchAll(
      /(?:朋友|好友|旧识|同伴|伙伴|同事|同学|家人|成员|角色|人物)(?:[^（(\n]{0,24})[（(]([^）)\n]{2,80})[）)]/gu,
    )) {
      for (const raw of match[1].split(/[、，,和与及]/u)) {
        const name = raw.trim()
          .replace(/(?:等(?:人)?|他们|她们|等等)$/u, "")
          .trim();
        if (name.length < 2
          || name.length > 8
          || !/^[\p{Script=Han}A-Za-z][\p{Script=Han}A-Za-z0-9·]{1,7}$/u.test(name)
          || blocked.has(name)
          || isNonPersonRoleLabel(name)
          || unresolvedPlayerReference(name)
          || !isPlausibleCharacterName(name)) {
          continue;
        }
        names.push(name);
      }
    }
  }
  return uniqueTextList(names, 24, 60);
}

function resolvePronounCharacter(pronoun, entries, contextText) {
  const targetGender = pronoun === "她" ? "female" : "male";
  const candidates = entries
    .filter(entry => entry.enabled !== false
      && entry.entryType === "character")
    .map(entry => ({
      name: characterName(entry),
      gender: characterGender(entry),
    }))
    .filter(item => item.name
      && item.gender === targetGender
      && !isNonPersonRoleLabel(item.name)
      && !/^\{\{\s*(?:user|player|char)\s*\}\}$/iu.test(item.name));
  const unique = [...new Map(candidates.map(item => [
    item.name.toLocaleLowerCase("zh-Hans-CN"),
    item,
  ])).values()];
  if (unique.length === 1) return unique[0].name;
  const lower = String(contextText || "").toLocaleLowerCase("zh-Hans-CN");
  const ranked = unique.map(item => ({
    ...item,
    lastIndex: lower.lastIndexOf(item.name.toLocaleLowerCase("zh-Hans-CN")),
  })).filter(item => item.lastIndex >= 0)
    .sort((left, right) => right.lastIndex - left.lastIndex);
  return ranked.length
    && (ranked.length === 1 || ranked[0].lastIndex > ranked[1].lastIndex)
    ? ranked[0].name
    : "";
}

function explicitStatusCastNames(state) {
  const names = [];
  for (const value of [
    state?.sheLocation,
    state?.heLocation,
    state?.situation,
  ]) {
    const line = normalizeOpeningExtractionText(value, 600);
    if (!line) continue;
    for (const segment of line.split(/[，,；;。]/u)) {
      const part = segment.trim();
      const match = part.match(/^([\p{Script=Han}A-Za-z0-9·]{2,8})在场$/u)
        || part.match(/(?:还有|以及|和|与|有)([\p{Script=Han}A-Za-z0-9·]{2,8})在场$/u);
      if (match?.[1]) names.push(match[1]);
    }
  }
  return uniqueTextList(names, 12, 40);
}

function castCandidates(
  entries,
  selected,
  protagonistNames,
  recall,
  protagonistProfile = null,
) {
  if (selected.opening && NON_NARRATIVE_OPENING_KINDS.has(selected.kind)) {
    return [];
  }
  if (!selected.text) return [];
  const nameIndex = new Map();
  const evidenceRefs = [];
  const { narrative, status } = openingNarrativeAndStatus(selected.text);
  const tail = narrative.slice(-1000);
  const anchorText = [stripQuotedDialogue(tail), status]
    .filter(Boolean)
    .join("\n");
  const anchorLower = anchorText.toLocaleLowerCase("zh-Hans-CN");
  const protagonistKeys = new Set(
    protagonistNames.map(value =>
      value.toLocaleLowerCase("zh-Hans-CN")),
  );
  const addName = (name, ref, position = null) => {
    const normalized = normalizeOpeningExtractionText(name, 60)
      .replace(/^[「『“"'《]+|[」』”"'》]+$/gu, "")
      .trim();
    if (!normalized || isNonPersonRoleLabel(normalized)) return false;
    if (/^\{\{\s*(?:user|player|char)\s*\}\}$/iu.test(normalized)) return false;
    if (unresolvedPlayerReference(normalized) && !isEntityPlaceholder(normalized)) {
      return false;
    }
    const key = normalized.toLocaleLowerCase("zh-Hans-CN");
    if (protagonistKeys.has(key)) return false;
    if (nameIndex.has(key)) return false;
    const index = Number.isSafeInteger(position)
      ? position
      : anchorLower.indexOf(key);
    nameIndex.set(key, {
      name: normalized,
      index: index >= 0 ? index : Number.MAX_SAFE_INTEGER,
    });
    if (ref) evidenceRefs.push(ref);
    return true;
  };
  const openingRef = openingEvidence(selected.opening);
  const state = selected.state || {};
  const usedCurrentAnchor = Boolean(status);
  for (const entry of entries.filter(entry =>
    entry.enabled !== false && entry.entryType === "character")) {
    const name = characterName(entry);
    if (!name) continue;
    const aliases = uniqueTextList(
      [name, ...entryAliases(entry)],
      24,
      100,
    );
    if (aliases.some(alias =>
      anchorLower.includes(alias.toLocaleLowerCase("zh-Hans-CN")))) {
      addName(name, entryEvidence(entry));
    }
  }
  for (const name of personNamesFromEntryLists(entries)) {
    if (anchorLower.includes(name.toLocaleLowerCase("zh-Hans-CN"))) {
      addName(name, openingRef);
    }
  }
  for (const name of explicitCastNamesFromText(
    selected.text,
    protagonistNames,
  )) {
    addName(name, openingRef);
  }
  const sheLine = cleanStructuredValue(state.sheLocation, 240);
  const heLine = cleanStructuredValue(state.heLocation, 240);
  const withProtagonist = value =>
    /(?:和你(?:一起|在一起)?|与你(?:一起|同处)?|同处|在一起|在你身边|同在一处)/u.test(value);
  if (withProtagonist(sheLine)
    && protagonistProfile?.gender !== "female") {
    const name = resolvePronounCharacter("她", entries, anchorText);
    if (name) addName(name, openingRef);
  }
  if (withProtagonist(heLine)
    && protagonistProfile?.gender !== "male") {
    const name = resolvePronounCharacter("他", entries, anchorText);
    if (name) addName(name, openingRef);
  }
  for (const name of explicitStatusCastNames(state)) {
    addName(name, openingRef);
  }
  for (const sentence of recallSentencesFor(recall?.selected, "cast.present")) {
    if (!anchorLower.includes(
      stripQuotedDialogue(sentence.text).toLocaleLowerCase("zh-Hans-CN"),
    )) {
      continue;
    }
    for (const name of explicitCastNamesFromText(
      sentence.text,
      protagonistNames,
    )) {
      addName(name, openingRef);
    }
  }
  const names = [...nameIndex.values()]
    .sort((left, right) =>
      left.index - right.index
      || left.name.localeCompare(right.name, "zh-Hans-CN"))
    .map(item => item.name);
  return names.length
    ? [createCandidate(
        "cast.present",
        names,
        "derived",
        usedCurrentAnchor
          ? "opening.current-cast"
          : "opening.referenced-character-entries",
        0.82,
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
  const entryName = characterName(entry);
  for (const sentence of sentences) {
    const lower = sentence.toLocaleLowerCase("zh-Hans-CN");
    if (!playerAliases.some(alias =>
      lower.includes(alias.toLocaleLowerCase("zh-Hans-CN")))) {
      continue;
    }
    for (const term of SORTED_RELATION_TERMS) {
      const escapedTerm = escapeRegex(term);
      const directPatterns = playerAliases.map(alias =>
        new RegExp(
          escapeRegex(alias) + "\\s*(?:的|之)\\s*" + escapedTerm,
          "iu",
        ));
      if (entryName) {
        directPatterns.push(
          new RegExp(
            escapeRegex(entryName) + "\\s*(?:是|为)\\s*(?:"
              + playerAliases.map(escapeRegex).join("|")
              + ")\\s*(?:的|之)?\\s*" + escapedTerm,
            "iu",
          ),
          new RegExp(
            "(?:" + playerAliases.map(escapeRegex).join("|")
              + ")\\s*(?:是|为)\\s*" + escapeRegex(entryName)
              + "\\s*(?:的|之)?\\s*" + escapedTerm,
            "iu",
          ),
        );
        if (term.toLocaleLowerCase("zh-Hans-CN")
          === entryName.toLocaleLowerCase("zh-Hans-CN")
          && lower.includes(entryName.toLocaleLowerCase("zh-Hans-CN"))) {
          return normalizeOpeningExtractionText(term, 120);
        }
      }
      if (directPatterns.some(pattern => pattern.test(sentence))) {
        return normalizeOpeningExtractionText(term, 120);
      }
    }
  }
  return "";
}

function relationshipKey(person, relation) {
  return person.toLocaleLowerCase("zh-Hans-CN")
    + "\u0000"
    + relation.toLocaleLowerCase("zh-Hans-CN");
}

function explicitRelationshipsFromSentence(
  sentence,
  presentNames,
  protagonistNames,
) {
  const results = [];
  if (!sentence || !presentNames.length) return results;
  const playerReferences = uniqueTextList([
    ...protagonistNames,
    "{{user}}",
    "{user}",
    "<user>",
    "玩家",
    "你",
    "您",
  ], 20, 80)
    .sort((left, right) =>
      right.length - left.length
      || left.localeCompare(right));
  if (!playerReferences.length) return results;
  const playerPattern = playerReferences.map(escapeRegex).join("|");
  const relationPattern = SORTED_RELATION_TERMS.map(escapeRegex).join("|");
  for (const person of presentNames) {
    const personPattern = escapeRegex(person);
    const patterns = [
      new RegExp(
        personPattern
          + "\\s*(?:是|为|乃)\\s*(?:"
          + playerPattern
          + ")\\s*的\\s*("
          + relationPattern
          + ")",
        "iu",
      ),
      new RegExp(
        "(?:"
          + playerPattern
          + ")\\s*的\\s*("
          + relationPattern
          + ")\\s*(?:是|叫|名为)\\s*"
          + personPattern,
        "iu",
      ),
      new RegExp(
        personPattern
          + "\\s*(?:与|和)\\s*(?:"
          + playerPattern
          + ")\\s*(?:是|为|乃)?\\s*(?:彼此的|一对)?\\s*("
          + relationPattern
          + ")",
        "iu",
      ),
      new RegExp(
        "(?:"
          + playerPattern
          + ")\\s*(?:与|和)\\s*"
          + personPattern
          + "\\s*(?:是|为|乃)\\s*("
          + relationPattern
          + ")",
        "iu",
      ),
    ];
    for (const pattern of patterns) {
      const match = sentence.match(pattern);
      const relation = normalizeOpeningExtractionText(match?.[1], 120);
      if (!relation) continue;
      results.push({ person, relation });
      break;
    }
  }
  return results;
}

function relationshipCandidates(
  entries,
  presentNames,
  protagonistNames,
  selected,
  recall,
) {
  const relationships = [];
  const evidenceRefs = [];
  const seen = new Set();
  let worldbookCount = 0;
  let openingCount = 0;
  const addRelationship = (person, relation, ref) => {
    const key = relationshipKey(person, relation);
    if (seen.has(key)) return false;
    seen.add(key);
    relationships.push({ person, relation });
    if (ref) evidenceRefs.push(ref);
    return true;
  };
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
    if (addRelationship(person, relation, entryEvidence(entry))) {
      worldbookCount += 1;
    }
  }
  if (selected.opening && selected.text) {
    const openingRef = openingEvidence(selected.opening);
    const sentences = recallSentencesFor(recall?.selected, "relationships")
      .map(sentence => sentence.text);
    const textValues = sentences.length ? sentences : [selected.text];
    for (const sentence of textValues) {
      for (const relationship of explicitRelationshipsFromSentence(
        sentence,
        presentNames,
        protagonistNames,
      )) {
        if (addRelationship(
          relationship.person,
          relationship.relation,
          openingRef,
        )) {
          openingCount += 1;
        }
      }
    }
  }
  if (!relationships.length) return [];
  const origin = openingCount > 0 && worldbookCount === 0
    ? "derived"
    : "worldbook";
  const ruleId = openingCount > 0
    ? "worldbook-or-opening.explicit-player-relationship"
    : "worldbook.explicit-player-relationship";
  return [createCandidate(
    "relationships",
    relationships,
    origin,
    ruleId,
    openingCount > 0 ? 0.8 : 0.72,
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
    recallRuleVersion: OPENING_RECALL_RULE_VERSION,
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
  const normalizedEntries = normalizeEntries(entries)
    .filter(entry => entry.enabled !== false);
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
  const frame = parseOpeningFrameStatements(selected.text, {
    knownOtherNames: knownOtherCharacterNames(normalizedEntries),
  });
  const narratorProfile = inferNarratorCharacter(
    normalizedEntries,
    selected,
  );
  const protagonistCandidates = protagonistNameCandidates(
    card,
    normalizedEntries,
    selected,
    frame,
    narratorProfile,
  );
  const protagonistNames = protagonistCandidates
    .map(candidate => candidate.value);
  const protagonistKeys = new Set(
    protagonistNames.map(value =>
      value.toLocaleLowerCase("zh-Hans-CN")),
  );
  const protagonistEntry = (narratorProfile
    && protagonistKeys.has(narratorProfile.name.toLocaleLowerCase("zh-Hans-CN"))
    ? narratorProfile.entry
    : null)
    || normalizedEntries.find(entry => {
      const name = characterName(entry);
      return name
        && protagonistKeys.has(name.toLocaleLowerCase("zh-Hans-CN"));
    })
    || normalizedEntries.find(entry =>
      entry.enabled !== false && playerEntry(entry))
    || null;
  const protagonistProfile = {
    names: protagonistNames,
    entry: protagonistEntry,
    gender: (narratorProfile
      && protagonistKeys.has(narratorProfile.name.toLocaleLowerCase("zh-Hans-CN"))
      ? narratorProfile.gender
      : "") || characterGender(protagonistEntry),
  };
  const recall = buildOpeningRecallContext({
    entries: normalizedEntries,
    selected,
    protagonistNames,
  });
  const cast = castCandidates(
    normalizedEntries,
    selected,
    protagonistNames,
    recall,
    protagonistProfile,
  );
  const presentNames = cast[0]?.value || [];
  const fields = [
    fieldFrom(
      "protagonist.displayName",
      protagonistCandidates,
      {
        supportingEvidence: narrativeCardEvidence.slice(0, 2),
      },
    ),
    fieldFrom(
      "protagonist.identity",
      identityCandidates(
        card,
        normalizedEntries,
        selected,
        recall,
        frame,
        protagonistProfile,
      ),
      {
        supportingEvidence: [...narrativeCardEvidence, ...characterEvidence],
      },
    ),
    fieldFrom("scene.location", locationCandidates(
      card,
      normalizedEntries,
      selected,
      recall,
      frame,
      protagonistProfile,
    ), {
      supportingEvidence: [
        ...cardEvidenceFor(card, ["scenario", "description"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("scene.time", timeCandidates(
      card,
      selected,
      recall,
      frame,
    ), {
      supportingEvidence: [
        ...cardEvidenceFor(card, ["scenario", "description"]),
        ...openingSupport,
      ],
    }),
    fieldFrom(
      "scene.situation",
      situationCandidates(card, selected, protagonistProfile),
      {
      supportingEvidence: [
        ...cardEvidenceFor(card, ["scenario", "description"]),
        ...openingSupport,
      ],
      },
    ),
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
      selected,
      recall,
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
