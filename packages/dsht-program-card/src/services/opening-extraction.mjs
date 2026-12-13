import { createHash } from "node:crypto";

export const OPENING_EXTRACTION_SCHEMA_VERSION = 1;
export const OPENING_EXTRACTION_RULE_VERSION = "opening-extraction-rules-v2";

const MAX_CANDIDATES_PER_SLOT = 3;
const MAX_EVIDENCE_REFS_PER_CANDIDATE = 3;
const MAX_EVIDENCE_REFS_PER_FIELD = 6;
const MAX_AI_INPUT_CHARS = 6000;
const MAX_SOURCES = 6;
const MAX_ENTRIES = 8;
const MAX_OPENINGS = 12;
const MAX_OPENING_EXCERPT = 600;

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

const TIME_PATTERN = /(凌晨|黎明|清晨|早晨|上午|中午|正午|下午|午后|傍晚|黄昏|晚上|夜晚|深夜|午夜|天亮|翌日|次日|今天|昨日|春天|春季|夏天|夏季|秋天|秋季|冬天|冬季|数日后|一周后|几天后|monday|tuesday|wednesday|thursday|friday|saturday|sunday|dawn|morning|noon|afternoon|dusk|evening|night|midnight|spring|summer|autumn|winter)/giu;

const RELATION_TERMS = Object.freeze([
  "旧友", "恋人", "未婚妻", "未婚夫", "伴侣", "夫妻", "朋友", "好友",
  "同学", "同事", "家人", "姐姐", "妹妹", "哥哥", "弟弟", "父亲", "母亲",
  "老师", "学生", "主人", "仆人", "上司", "下属", "敌人", "对手", "婚约",
  "重逢", "暧昧", "亲密", "信任", "背叛", "婚外情", "rival", "lover",
  "friend", "partner", "spouse", "colleague", "mentor", "enemy",
]);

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
  return value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, limit);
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
    const label = normalizeOpeningExtractionText(value.label, 120);
    const preview = normalizeOpeningExtractionText(value.preview, 220);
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
    label: opening.label,
    excerpt: normalizeOpeningExtractionText(opening.preview || opening.content, 120),
    digest: opening.digest,
  };
}

function entryEvidence(entry) {
  return {
    kind: "worldbook-entry",
    sourceId: entry.sourceId,
    sourceName: entry.sourceName,
    entryId: entry.entryId,
    title: entry.title,
    excerpt: normalizeOpeningExtractionText(entry.excerpt, 120),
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

function identityCandidates(card, entries) {
  const candidates = [];
  const patterns = [
    /(?:你是|你是一位|你是一名|你将扮演(?:一位|一名)?|玩家(?:是|扮演)(?:一位|一名)?|你的身份(?:是|为)?)\s*([^\n，,。！？!?；;]{2,100})/giu,
    /(?:^|[\n。.!?])\s*you are (?:a |an |the )?([^\n,.!?;]{2,100})/giu,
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
    ));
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
    ));
  }
  return candidates;
}

function firstOpening(openings) {
  return openings[0] || null;
}

function situationCandidates(card, openings) {
  const scenario = cardScalar(card, "scenario");
  if (scenario) {
    return [createCandidate(
      "scene.situation",
      scenario,
      "card",
      "card.scenario",
      0.9,
      [cardEvidence("scenario", "卡内场景", scenario)],
    )].filter(Boolean);
  }
  const opening = firstOpening(openings);
  if (!opening) return [];
  const preview = opening.preview || opening.content;
  if (!isNarrativeSituation(preview)) return [];
  return [createCandidate(
    "scene.situation",
    preview,
    "derived",
    "card.opening-as-situation",
    0.55,
    [openingEvidence(opening)],
  )].filter(Boolean);
}

function isNarrativeSituation(value) {
  const situation = normalizeOpeningExtractionText(value, 600);
  if (!situation) return false;
  if (/^#{1,6}\s/mu.test(situation)) return false;
  if (/(?:请确认|请提供|推荐使用|帮我设计|请选择|后台日志|正则|版本|主角：|欢迎来到)/iu.test(situation)) {
    return false;
  }
  return situation.split("\n").filter(Boolean).length <= 4;
}

function isPlausibleLocation(value) {
  const location = normalizeOpeningExtractionText(value, 120);
  if (!location) return false;
  if (/^[#>*+\-、，,。；;：:\s]/u.test(location)) return false;
  if (/[\n#*]/u.test(location)) return false;
  if (/^(?:v?\d+(?:\.\d+)+)(?:\s*版本)?$/iu.test(location)) return false;
  if (/(?:版本|正则|日志|台词|物品|关系动态|主角|推荐使用|请确认|请提供)/iu.test(location)) {
    return false;
  }
  if (location.includes("、")) return false;
  return true;
}

function isPlausibleCharacterName(value) {
  const name = normalizeOpeningExtractionText(value, 120);
  if (!name || name.length > 60) return false;
  if (/^[#>*+\-、，,。；;：:\s]/u.test(name)) return false;
  if (/[\n#*]/u.test(name)) return false;
  if (/^(?:第[一二三四五六七八九十百零\d]+阶段|阶段|模块|规则|系统|机制|角色定义|剧情推进|剧情|世界观|背景|序章|终章|双面反差|引擎)/u.test(name)) {
    return false;
  }
  if (/(?:阶段|规则|机制|定义|引擎|推进|配置|系统)$/u.test(name)) return false;
  return true;
}

function entryLocationName(entry) {
  const stripped = normalizeOpeningExtractionText(
    entry.title.replace(
      /^(?:地点资料|场景资料|地点|场景|位置|place|location)\s*[·:：\-—]\s*/iu,
      "",
    ),
    120,
  );
  if (!stripped || /^(?:地点|场景|位置|place|location)$/iu.test(stripped)) {
    return "";
  }
  return isPlausibleLocation(stripped) ? stripped : "";
}

function trimLocationLead(value) {
  let current = normalizeOpeningExtractionText(value, 120);
  for (let index = 0; index < 4; index += 1) {
    const next = current
      .replace(
        /^(?:(?:你|他|她|我们|玩家|正在|刚刚|已经|来到|走进|身处|抵达|住在|前往|回到|在|于|把|将|这|那)+|(?:you|he|she|we|they|at|in|on|to|from|the|a|an)\s+)/iu,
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
    /(?:地点|场景|位置|位于|坐落于|来到|走进|身处|抵达|住在|前往|回到)\s*[：:]?\s*([^\n，。；！？!?;]{2,40})/giu,
    /(?:location|setting|place)\s*[:：]\s*([^\n,.;!?]{2,60})/gi,
  ];
  for (const pattern of explicitPatterns) {
    for (const match of textValue.matchAll(pattern)) {
      values.push(match[1]);
    }
  }
  if (values.length === 0 && textValue.length <= 200) {
    const nounPattern = /([\p{Script=Han}A-Za-z0-9·'\-\s]{1,40}(?:旅店|旅馆|酒店|客栈|公寓|宅邸|庄园|学校|学院|大学|医院|公司|咖啡馆|酒吧|餐厅|小镇|城市|村庄|岛屿|港口|车站|机场|宫殿|城堡|森林|沙漠|洞穴|inn|hotel|hostel|apartment|manor|school|college|university|hospital|company|cafe|bar|restaurant|town|city|village|island|port|station|airport|palace|castle|forest|desert|cave))/giu;
    for (const match of textValue.matchAll(nounPattern)) {
      values.push(match[1]);
    }
  }
  return uniqueTextList(
    values.map(trimLocationLead).filter(isPlausibleLocation),
    MAX_CANDIDATES_PER_SLOT,
    120,
  );
}

function locationCandidates(card, entries, openings) {
  const candidates = [];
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
  const opening = firstOpening(openings);
  if (!opening) return [];
  for (const value of locationCaptures(
    normalizeOpeningExtractionText(opening.content, MAX_OPENING_EXCERPT),
  )) {
    candidates.push(createCandidate(
      "scene.location",
      value,
      "derived",
      "card.opening-location-phrase",
      0.5,
      [openingEvidence(opening)],
    ));
  }
  return candidates.filter(Boolean);
}

function timeCandidates(card, openings) {
  const candidates = [];
  const sources = [
    { field: "scenario", label: "卡内场景", value: cardScalar(card, "scenario"), origin: "card", confidence: 0.72 },
    { field: "description", label: "卡内简介", value: cardScalar(card, "description"), origin: "card", confidence: 0.56 },
  ];
  for (const source of sources) {
    if (!source.value) continue;
    for (const match of source.value.matchAll(TIME_PATTERN)) {
      const value = normalizeOpeningExtractionText(match[1], 160);
      candidates.push(createCandidate(
        "scene.time",
        value,
        source.origin,
        "card.time-keyword",
        source.confidence,
        [cardEvidence(source.field, source.label, source.value)],
      ));
    }
  }
  const opening = firstOpening(openings);
  if (opening) {
    for (const match of normalizeOpeningExtractionText(
      opening.content,
      MAX_OPENING_EXCERPT,
    ).matchAll(TIME_PATTERN)) {
      candidates.push(createCandidate(
        "scene.time",
        match[1],
        "derived",
        "card.opening-time-keyword",
        0.64,
        [openingEvidence(opening)],
      ));
    }
  }
  return candidates.filter(Boolean);
}

function characterName(entry) {
  const stripped = normalizeOpeningExtractionText(
    entry.title.replace(
      /^(?:人物资料|角色资料|登场人物|人物|角色|npc|character)\s*[·:：\-—]\s*/iu,
      "",
    ),
    120,
  );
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

function castCandidates(entries) {
  const names = [];
  const evidenceRefs = [];
  for (const entry of entries.filter(item => item.entryType === "character")) {
    const name = characterName(entry);
    if (!name) continue;
    names.push(name);
    evidenceRefs.push(entryEvidence(entry));
  }
  return [createCandidate(
    "cast.present",
    names,
    "worldbook",
    "worldbook.character-entry-title",
    0.68,
    evidenceRefs,
  )].filter(Boolean);
}

function relationPhrase(entry) {
  const sentences = normalizeOpeningExtractionText(entry.excerpt, 600)
    .split(/(?<=[。！？!?；;])|\n+/u)
    .map(value => value.trim())
    .filter(Boolean);
  const lowerTerms = RELATION_TERMS.map(term => term.toLocaleLowerCase("zh-Hans-CN"));
  for (const sentence of sentences) {
    const lower = sentence.toLocaleLowerCase("zh-Hans-CN");
    if (lowerTerms.some(term => lower.includes(term))) {
      return normalizeOpeningExtractionText(sentence, 240);
    }
  }
  return normalizeOpeningExtractionText(entry.title, 240);
}

function relationshipCandidates(entries) {
  const relationships = [];
  const evidenceRefs = [];
  for (const entry of entries.filter(item => item.entryType === "character")) {
    const person = characterName(entry);
    const relation = relationPhrase(entry);
    if (!person || !relation) continue;
    relationships.push({ person, relation });
    evidenceRefs.push(entryEvidence(entry));
  }
  return [createCandidate(
    "relationships",
    relationships,
    "worldbook",
    "worldbook.character-relationship-evidence",
    0.55,
    evidenceRefs,
  )].filter(Boolean);
}

function openingCandidates(openings) {
  return openings.slice(0, MAX_CANDIDATES_PER_SLOT)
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
    assertBoundedString(ref.label, 120, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence label");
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
    assertBoundedString(ref.label, 120, "OPENING_EXTRACTION_EVIDENCE_INVALID", "Evidence label");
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
  const normalizedSources = normalizeSources(sources);
  const normalizedEntries = normalizeEntries(entries);
  const normalizedOpenings = normalizeOpenings(openings);
  const narrativeCardEvidence = cardEvidenceFor(
    card,
    ["description", "scenario", "personality"],
  );
  const openingSupport = openingEvidenceFor(normalizedOpenings);
  const characterEvidence = entryEvidenceFor(
    normalizedEntries,
    ["character"],
  );
  const fields = [
    fieldFrom("protagonist.displayName", [], {
      supportingEvidence: narrativeCardEvidence.slice(0, 2),
    }),
    fieldFrom("protagonist.identity", identityCandidates(card, normalizedEntries), {
      supportingEvidence: [...narrativeCardEvidence, ...characterEvidence],
    }),
    fieldFrom("scene.location", locationCandidates(card, normalizedEntries, normalizedOpenings), {
      supportingEvidence: [
        ...cardEvidenceFor(card, ["scenario", "description"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("scene.time", timeCandidates(card, normalizedOpenings), {
      supportingEvidence: [
        ...cardEvidenceFor(card, ["scenario", "description"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("scene.situation", situationCandidates(card, normalizedOpenings), {
      supportingEvidence: [
        ...cardEvidenceFor(card, ["scenario", "description"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("cast.present", castCandidates(normalizedEntries), {
      supportingEvidence: [
        ...characterEvidence,
        ...cardEvidenceFor(card, ["description", "scenario"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("relationships", relationshipCandidates(normalizedEntries), {
      supportingEvidence: [
        ...characterEvidence,
        ...cardEvidenceFor(card, ["description", "scenario"]),
        ...openingSupport,
      ],
    }),
    fieldFrom("opening.text", openingCandidates(normalizedOpenings), {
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
