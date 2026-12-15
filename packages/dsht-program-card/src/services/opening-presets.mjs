import { createHash } from "node:crypto";

import { extractStructuredOpeningFields } from "./opening-state-hints.mjs";

export const OPENING_PRESET_SCHEMA_VERSION = 1;
export const OPENING_CATALOG_SCHEMA_VERSION = 1;
export const OPENING_PRESET_RULE_VERSION = "opening-preset-rules-v1";
export const MAX_OPENINGS = 256;
export const MAX_OPENING_TEXT = 12000;
export const MAX_OPENING_PREVIEW = 320;
export const MAX_STATE_SEED_VALUES = 128;
export const MAX_WORLDBOOK_REFS = 12;

const MAX_LABEL = 160;
const HTML_SHOWCASE_PREVIEW = "HTML 展示内容，不包含可直接作为叙事的开场文本。";
const MAX_TOTAL_OPENING_TEXT = 2 * 1024 * 1024;
const MAX_STATE_STRING = 1000;
const MAX_STATE_ARRAY = 32;
const MAX_STATE_DEPTH = 8;
const MAX_CAST = 12;
const MAX_RELATIONSHIP_HINTS = 8;
const MAX_WORLDBOOK_KEYS = 6;
const MAX_DEPENDENCY_CHECKS = 16;

const GENERIC_WORLDBOOK_KEYS = new Set([
  "玩家",
  "主角",
  "人物",
  "角色",
  "场景",
  "地点",
  "时间",
  "世界",
  "规则",
  "user",
  "player",
  "character",
  "world",
  "rule",
]);

const KIND_CONFIDENCE = Object.freeze({
  narrative: 0.82,
  cover: 0.78,
  interview: 0.8,
  workshop: 0.8,
  midstory: 0.68,
  empty: 0.99,
  unknown: 0.34,
});

const TIME_TERMS = Object.freeze([
  "凌晨", "黎明", "清晨", "早晨", "上午", "中午", "正午", "下午", "午后",
  "傍晚", "黄昏", "晚上", "夜晚", "深夜", "午夜", "天亮", "翌日", "次日",
  "春天", "春季", "夏天", "夏季", "秋天", "秋季", "冬天", "冬季",
  "dawn", "morning", "noon", "afternoon", "dusk", "evening", "night",
  "midnight", "spring", "summer", "autumn", "winter",
]);

const RELATIONSHIP_STAGE_TERMS = Object.freeze([
  "初遇", "初见", "重逢", "旧识", "\u4f34\u4fa3", "同学", "同事", "朋友",
  "暧昧", "恋人", "未婚妻", "未婚夫", "夫妻", "结婚", "婚后", "婚姻",
  "前妻", "前夫", "离婚", "分居", "师生", "主仆", "家人",
  "first meeting", "reunion", "friends", "lovers", "engaged", "married",
  "divorced",
]);

const STRONG_PRIOR_STORY_PATTERN =
  /(故事之后|多年后|数年后|几年后|十年后|时间跳跃|婚后|结婚后|已是夫妻|已经结婚|再度重逢|再次重逢|前作|续篇|后续剧情|第[一二三四五六七八九十百零\d]+阶段|故事开始前已经|此前已经)/iu;

const POSSIBLE_PRIOR_STORY_PATTERN =
  /(重逢|再次|曾经|早已|已经|多年|后来|此前的约定|旧日)/iu;

const CONSENT_PATTERN =
  /(同意|许可|契约|协议|交易条件|必须答应|自愿|强迫|胁迫)/iu;

const SHOWCASE_PATTERN =
  /(https?:\/\/|discord\.gg|qq群|交流群|爱发电|afdian|作品介绍|版本说明|更新日志|作者的话|封面说明|下载地址)/iu;

const WORKSHOP_PATTERN =
  /(开局工坊|启程准备|创意工坊|角色创建|创建角色|生成角色|角色捏人|初始化|落印|随机开局|设定生成|开场设置|世界生成|开局器|开场器)/iu;

const INTERVIEW_PATTERN =
  /(请选择|请提供|请确认|请输入|请填写|告诉我|回复我|帮我设计|直接扮演|偏好|排除项|推进节奏|角色档案|角色设定|玩家设定|开局问询|建档)/iu;

const EXPLICIT_IDENTITY_PATTERNS = Object.freeze([
  /(?:你是|你是一位|你是一名|你将扮演(?:一位|一名)?|玩家(?:是|扮演)(?:一位|一名)?|你的身份(?:是|为)?)\s*([^\n，,。！？!?；;]{2,100})/giu,
  /(?:^|[\n。.!?])\s*you are (?:a |an |the )?([^\n,.!?;]{2,100})/giu,
]);

const LOCATION_PATTERNS = Object.freeze([
  /(?:地点|场景|位置|位于|坐落于|来到|走进|身处|抵达|住在|前往|回到)\s*[：:]?\s*([^\n，。；！？!?;]{2,40})/giu,
  /(?:location|setting|place)\s*[:：]\s*([^\n,.;!?]{2,60})/gi,
]);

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

function normalizeText(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "")
    .trim();
}

function boundedText(value, limit) {
  return normalizeText(value).slice(0, limit).trim();
}

function uniqueBoundedText(values, limit, itemLimit) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  const result = [];
  for (const value of values) {
    const normalized = boundedText(value, itemLimit);
    if (!normalized) continue;
    const key = normalized.toLocaleLowerCase("zh-Hans-CN");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(normalized);
    if (result.length >= limit) break;
  }
  return result;
}

function displayText(value) {
  const normalized = normalizeText(value).replace(
    /^```[^\n]*\n([\s\S]*?)\n```\s*/u,
    (match, body) => isHtmlShowcase(body) ? " " : match,
  );
  return normalized
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replace(/&nbsp;|&#160;/giu, " ")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&amp;/giu, "&")
    .replace(/[ \t]+/gu, " ")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

function isHtmlShowcase(value) {
  return normalizeText(value).length > 800
    && /<!doctype\s+html|<html\b|<style\b|:root\s*\{/iu.test(value);
}

function firstMeaningfulLine(value, fallback) {
  const lines = displayText(value)
    .split("\n")
    .map(line => line.replace(/^[#>*+\-\s]+/u, "").trim())
    .filter(Boolean)
    .filter(line => !/^https?:\/\//iu.test(line));
  const selected = lines[0] || fallback;
  return Array.from(selected).slice(0, MAX_LABEL).join("");
}

function previewFor(value) {
  return Array.from(displayText(value))
    .slice(0, MAX_OPENING_PREVIEW)
    .join("");
}

function sourceValues(card) {
  if (!isPlainObject(card)) return [];
  const values = [];
  if (typeof card.first_mes === "string" && card.first_mes.trim()) {
    values.push({
      source: "first_mes",
      sourceIndex: 0,
      fallbackLabel: "卡内主开场",
      value: card.first_mes,
    });
  }
  for (const [source, field, fallbackPrefix] of [
    ["alternate_greetings", "alternate_greetings", "卡内备用开场"],
    ["group_only_greetings", "group_only_greetings", "卡内群聊开场"],
  ]) {
    if (!Array.isArray(card[field])) continue;
    card[field].forEach((value, sourceIndex) => {
      if (typeof value !== "string" || !value.trim()) return;
      values.push({
        source,
        sourceIndex,
        fallbackLabel: fallbackPrefix + " " + (sourceIndex + 1),
        value,
      });
    });
  }
  const dshcardPresets = card.extensions?.dshcard?.openingPresets
    ?? card.extensions?.dshcard?.opening_presets;
  if (Array.isArray(dshcardPresets)) {
    dshcardPresets.forEach((preset, sourceIndex) => {
      const value = typeof preset === "string"
        ? preset
        : preset?.content ?? preset?.text ?? preset?.opening;
      if (typeof value !== "string" || !value.trim()) return;
      values.push({
        source: "dshcard_preset",
        sourceIndex,
        fallbackLabel: boundedText(preset?.label ?? preset?.name, 80)
          || "DSH 卡预设 " + (sourceIndex + 1),
        value,
      });
    });
  }
  return values;
}

function openingIdFor(cardId, cardRevision, source, sourceIndex, digest) {
  return "opening:" + sha256(canonicalJson({
    cardId,
    cardRevision,
    source,
    sourceIndex,
    digest,
  })).slice(7, 39);
}

export function openingsFromCard(card, {
  cardId = "card:current",
  cardRevision = 0,
  maxOpenings = MAX_OPENINGS,
} = {}) {
  const values = sourceValues(card);
  const kept = values.slice(0, maxOpenings);
  let totalText = 0;
  return kept.map((item, index) => {
    const fullContent = normalizeText(item.value);
    const content = fullContent.slice(0, MAX_OPENING_TEXT);
    totalText += content.length;
    if (totalText > MAX_TOTAL_OPENING_TEXT) {
      return null;
    }
    const digest = sha256(fullContent);
    const preview = isHtmlShowcase(fullContent)
      ? HTML_SHOWCASE_PREVIEW
      : previewFor(content);
    const stateHints = fullContent.length > MAX_OPENING_TEXT
      ? extractStructuredOpeningFields(fullContent)
      : null;
    const stateSeedHint = fullContent.length > MAX_OPENING_TEXT
      ? stateSeedFor(fullContent)
      : null;
    return {
      openingId: openingIdFor(
        cardId,
        cardRevision,
        item.source,
        item.sourceIndex,
        digest,
      ),
      source: item.source,
      index,
      sourceIndex: item.sourceIndex,
      label: firstMeaningfulLine(preview, item.fallbackLabel),
      content,
      contentLength: Array.from(fullContent).length,
      preview,
      digest,
      ...(stateHints && Object.keys(stateHints).length ? { stateHints } : {}),
      ...(stateSeedHint ? { stateSeedHint } : {}),
    };
  }).filter(Boolean);
}

function metaSignalCount(value) {
  const matches = value.match(
    /(请选择|请提供|请确认|请输入|请填写|请从以下.*选择|告诉我|回复我|你的偏好|玩家设定|角色档案|开局问询|建档)/giu,
  );
  return matches ? matches.length : 0;
}

function classifyOpening(value) {
  const content = normalizeText(value);
  const visible = displayText(content);
  const lower = visible.toLocaleLowerCase("zh-Hans-CN");
  if (!content) {
    return {
      kind: "empty",
      reasonCodes: ["OPENING_KIND_EMPTY"],
      priorStoryRisk: "none",
    };
  }
  const tagCount = (content.match(/<[^>]+>/gu) || []).length;
  const metaCount = metaSignalCount(visible);
  const sentenceCount = (visible.match(/[。！？!?；;]/gu) || []).length;

  if (isHtmlShowcase(content)) {
    return {
      kind: "cover",
      reasonCodes: ["OPENING_KIND_COVER", "OPENING_HTML_SHOWCASE"],
      priorStoryRisk: "none",
    };
  }
  if (
    SHOWCASE_PATTERN.test(visible)
    && content.length < 1600
    && sentenceCount < 3
  ) {
    return {
      kind: "cover",
      reasonCodes: ["OPENING_KIND_COVER", "OPENING_SHOWCASE_SIGNAL"],
      priorStoryRisk: "none",
    };
  }
  if (
    content.length < 100
    && sentenceCount === 0
    && /(nsfw|dlc|version|版本|群|community|封面)/iu.test(lower)
  ) {
    return {
      kind: "cover",
      reasonCodes: ["OPENING_KIND_COVER", "OPENING_SHORT_MARKER"],
      priorStoryRisk: "none",
    };
  }
  if (tagCount >= 6 && content.length > 800 && metaCount >= 3) {
    return {
      kind: "cover",
      reasonCodes: ["OPENING_KIND_COVER", "OPENING_HTML_SHOWCASE"],
      priorStoryRisk: "none",
    };
  }
  if (WORKSHOP_PATTERN.test(visible)) {
    return {
      kind: "workshop",
      reasonCodes: ["OPENING_KIND_WORKSHOP", "OPENING_INITIALIZATION_ENTRY"],
      priorStoryRisk: "none",
    };
  }
  if (
    metaCount >= 2
    || (INTERVIEW_PATTERN.test(visible) && sentenceCount < 4)
  ) {
    return {
      kind: "interview",
      reasonCodes: ["OPENING_KIND_INTERVIEW", "OPENING_PLAYER_INPUT_REQUIRED"],
      priorStoryRisk: "none",
    };
  }
  if (STRONG_PRIOR_STORY_PATTERN.test(visible)) {
    return {
      kind: "midstory",
      reasonCodes: ["OPENING_KIND_MIDSTORY", "OPENING_STRONG_PRIOR_STORY_SIGNAL"],
      priorStoryRisk: "strong",
    };
  }
  if (visible.length >= 12 && (sentenceCount > 0 || /[“”「」]/u.test(visible))) {
    const priorStoryRisk = POSSIBLE_PRIOR_STORY_PATTERN.test(visible)
      ? "possible"
      : "none";
    return {
      kind: "narrative",
      reasonCodes: [
        "OPENING_KIND_NARRATIVE",
        ...(priorStoryRisk === "possible"
          ? ["OPENING_POSSIBLE_PRIOR_STORY_SIGNAL"]
          : []),
      ],
      priorStoryRisk,
    };
  }
  return {
    kind: "unknown",
    reasonCodes: ["OPENING_KIND_UNKNOWN", "OPENING_CLASSIFICATION_LOW_CONFIDENCE"],
    priorStoryRisk: "unknown",
  };
}

function identityHint(visible) {
  for (const pattern of EXPLICIT_IDENTITY_PATTERNS) {
    const expression = new RegExp(
      pattern.source,
      pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g",
    );
    for (const match of visible.matchAll(expression)) {
      const value = boundedText(match[1], 240);
      if (value) return value;
    }
  }
  return null;
}

function ageHints(visible) {
  const values = [];
  for (const match of visible.matchAll(/(\d{1,3})\s*岁/gu)) {
    const value = Number(match[1]);
    if (Number.isSafeInteger(value) && value >= 0 && value <= 200) {
      values.push(value);
    }
  }
  return [...new Set(values)].slice(0, 8);
}

function trimLocationLead(value) {
  let current = boundedText(value, 240);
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
  const possessive = current.lastIndexOf("的");
  if (possessive >= 0) {
    const tail = current.slice(possessive + 1).trim();
    if (tail
      && tail.length <= 24
      && /(?:旅店|旅馆|酒店|客栈|公寓|宅邸|庄园|学校|学院|大学|医院|公司|咖啡馆|酒吧|餐厅|小镇|城市|村庄|岛屿|港口|车站|机场|宫殿|城堡|森林|沙漠|洞穴|楼|阁|院|府|宅|馆|店|厅|堂|房间|房|屋|室|码头|街|巷|坊|教室|办公室|办公楼|教学楼|走廊|宿舍|食堂|操场|图书馆|实验室|公安分局|分局|派出所|警局|inn|hotel|hostel|apartment|manor|school|college|university|hospital|company|cafe|bar|restaurant|town|city|village|island|port|station|airport|palace|castle|forest|desert|cave)$/iu.test(tail)) {
      current = tail;
    }
  }
  return current;
}

function isPlausibleLocation(value) {
  const location = boundedText(value, 240);
  if (!location || location.includes("、")) return false;
  if (/^[#>*+\-、，,。；;：:\s]/u.test(location)) return false;
  if (/[\n#*]/u.test(location)) return false;
  if (/(?:版本|正则|日志|台词|物品|关系动态|主角|推荐使用|请确认|请提供)/iu.test(location)) {
    return false;
  }
  return true;
}

function locationHints(visible) {
  const values = [];
  for (const pattern of LOCATION_PATTERNS) {
    const expression = new RegExp(
      pattern.source,
      pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g",
    );
    for (const match of visible.matchAll(expression)) {
      const value = trimLocationLead(match[1]);
      if (isPlausibleLocation(value)) values.push(value);
    }
  }
  for (const match of visible.slice(0, 2000).matchAll(
    /([\p{Script=Han}0-9A-Za-z_·'\-\s]{1,40}(?:旅店|旅馆|酒店|客栈|公寓|宅邸|庄园|学校|学院|大学|医院|公司|咖啡馆|酒吧|餐厅|小镇|城市|村庄|岛屿|港口|车站|机场|宫殿|城堡|森林|沙漠|洞穴|楼|阁|院|府|宅|馆|店|厅|堂|房间|房|屋|室|码头|街|巷|坊|教室|办公室|办公楼|教学楼|走廊|宿舍|食堂|操场|图书馆|实验室|公安分局|分局|派出所|警局|inn|hotel|hostel|apartment|manor|school|college|university|hospital|company|cafe|bar|restaurant|town|city|village|island|port|station|airport|palace|castle|forest|desert|cave))/giu,
  )) {
    const value = trimLocationLead(match[1]);
    if (isPlausibleLocation(value)) values.push(value);
  }
  const unique = uniqueBoundedText(values, 8, 240);
  const specific = unique.filter(value =>
    !/^(?:大厅|房间|房内|房中|屋里|屋外|室内|室外|走廊|门口|门外|楼上|楼下|院里|院子)$/u.test(value));
  return (specific.length ? specific : unique).slice(0, 3);
}

function timeHints(visible) {
  const lower = visible.toLocaleLowerCase("zh-Hans-CN");
  const result = [];
  for (const term of TIME_TERMS) {
    if (lower.includes(term.toLocaleLowerCase("zh-Hans-CN"))) {
      result.push(term);
    }
    if (result.length >= 3) break;
  }
  return result;
}

function relationshipStageHints(visible) {
  const lower = visible.toLocaleLowerCase("zh-Hans-CN");
  const result = [];
  for (const term of RELATIONSHIP_STAGE_TERMS) {
    if (lower.includes(term.toLocaleLowerCase("zh-Hans-CN"))) {
      result.push(term);
    }
    if (result.length >= MAX_RELATIONSHIP_HINTS) break;
  }
  return result;
}

function characterNameFromEntry(entry) {
  let stripped = boundedText(
    String(entry.title ?? "").replace(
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
    && !/(?:阶段|规则|机制|定义|引擎|推进|配置|系统)$/iu.test(stripped)) {
    return stripped;
  }
  return "";
}

function entryAliases(entry) {
  return uniqueBoundedText([
    characterNameFromEntry(entry),
    ...(Array.isArray(entry.keys) ? entry.keys : []),
  ], 12, 80)
    .filter(value => value.length >= 2);
}

function referencedCharacterNames(visible, entries) {
  const lower = visible.toLocaleLowerCase("zh-Hans-CN");
  const result = [];
  for (const entry of entries) {
    if (!isPlainObject(entry) || entry.entryType !== "character") continue;
    const aliases = entryAliases(entry);
    if (!aliases.some(alias =>
      lower.includes(alias.toLocaleLowerCase("zh-Hans-CN")))) {
      continue;
    }
    const name = characterNameFromEntry(entry)
      || boundedText(entry.title, 120);
    if (name && !result.includes(name)) result.push(name);
    if (result.length >= MAX_CAST) break;
  }
  return result;
}

function worldbookRefsFor(visible, entries) {
  if (!Array.isArray(entries) || !visible) return [];
  const lower = visible.toLocaleLowerCase("zh-Hans-CN");
  const refs = [];
  for (const entry of entries) {
    if (!isPlainObject(entry)
      || typeof entry.sourceId !== "string"
      || typeof entry.entryId !== "string"
      || typeof entry.title !== "string") {
      continue;
    }
    const matchedKeys = [];
    for (const rawKey of Array.isArray(entry.keys) ? entry.keys : []) {
      const key = boundedText(rawKey, 80);
      const normalized = key.toLocaleLowerCase("zh-Hans-CN");
      if (!key
        || key.length < 2
        || GENERIC_WORLDBOOK_KEYS.has(normalized)
        || !lower.includes(normalized)) {
        continue;
      }
      matchedKeys.push(key);
      if (matchedKeys.length >= MAX_WORLDBOOK_KEYS) break;
    }
    const titleKey = boundedText(
      entry.title.replace(/^(?:人物资料|角色资料|登场人物|地点资料|场景资料|组织|势力)\s*[·:：\-—]\s*/iu, ""),
      80,
    );
    if (
      matchedKeys.length === 0
      && titleKey.length >= 2
      && lower.includes(titleKey.toLocaleLowerCase("zh-Hans-CN"))
    ) {
      matchedKeys.push(titleKey);
    }
    if (matchedKeys.length === 0) continue;
    refs.push({
      sourceId: entry.sourceId,
      entryId: entry.entryId,
      title: boundedText(entry.title, 140) || entry.entryId,
      enabled: entry.enabled !== false,
      matchedKeys: [...new Set(matchedKeys)].slice(0, MAX_WORLDBOOK_KEYS),
      constant: entry.constant === true,
      entryType: boundedText(entry.entryType, 40),
    });
  }
  return refs
    .sort((left, right) =>
      right.matchedKeys.length - left.matchedKeys.length
      || Number(left.enabled) - Number(right.enabled)
      || left.entryId.localeCompare(right.entryId))
    .slice(0, MAX_WORLDBOOK_REFS);
}

function stateSeedFor(content) {
  const candidates = [
    { kind: "initvar", pattern: /<initvar\b[^>]*>([\s\S]*?)<\/initvar>/iu },
    { kind: "stat-data", pattern: /<stat_data\b[^>]*>([\s\S]*?)<\/stat_data>/iu },
    {
      kind: "embedded-json",
      pattern: /<opening_state\b[^>]*>([\s\S]*?)<\/opening_state>/iu,
    },
  ];
  for (const candidate of candidates) {
    const match = content.match(candidate.pattern);
    if (!match) continue;
    const rawBlock = normalizeText(match[1]);
    const diagnostics = [];
    const parsed = parseStateJson(rawBlock);
    if (!parsed.ok) {
      diagnostics.push({
        code: "OPENING_STATE_SEED_JSON_INVALID",
        severity: "blocking-review",
      });
      return {
        kind: candidate.kind,
        status: "review",
        confidence: 0.42,
        values: {},
        valueCount: 0,
        rawDigest: sha256(rawBlock),
        diagnostics,
      };
    }
    const flattened = flattenStateValues(parsed.value);
    if (flattened.truncated) {
      diagnostics.push({
        code: "OPENING_STATE_SEED_TRUNCATED",
        severity: "warning",
      });
    }
    return {
      kind: candidate.kind,
      status: "explicit",
      confidence: flattened.count > 0 ? 0.9 : 0.58,
      values: flattened.values,
      valueCount: flattened.count,
      rawDigest: sha256(rawBlock),
      diagnostics,
    };
  }
  if (
    /(初始|当前|开局)(?:状态|变量|属性|资源|关系|时间|地点)/iu.test(
      displayText(content).slice(0, 4000),
    )
  ) {
    return {
      kind: "prose-hint",
      status: "implicit",
      confidence: 0.34,
      values: {},
      valueCount: 0,
      rawDigest: null,
      diagnostics: [{
        code: "OPENING_STATE_SEED_TEXT_ONLY",
        severity: "info",
      }],
    };
  }
  return {
    kind: "none",
    status: "absent",
    confidence: 0,
    values: {},
    valueCount: 0,
    rawDigest: null,
    diagnostics: [],
  };
}

function parseStateJson(value) {
  let candidate = value
    .replace(/^```(?:json)?\s*/iu, "")
    .replace(/\s*```$/u, "")
    .trim();
  const firstObject = candidate.indexOf("{");
  const firstArray = candidate.indexOf("[");
  const starts = [firstObject, firstArray].filter(index => index >= 0);
  if (starts.length === 0) return { ok: false, value: null };
  const start = Math.min(...starts);
  const endObject = candidate.lastIndexOf("}");
  const endArray = candidate.lastIndexOf("]");
  const end = Math.max(endObject, endArray);
  if (end <= start) return { ok: false, value: null };
  candidate = candidate.slice(start, end + 1);
  try {
    const parsed = JSON.parse(candidate);
    return {
      ok: parsed !== null && typeof parsed === "object",
      value: parsed,
    };
  } catch {
    return { ok: false, value: null };
  }
}

function pathSegment(key) {
  const segment = String(key)
    .replace(/[\u0000-\u001f.]/gu, "_")
    .slice(0, 120);
  return "." + (segment || "_");
}

function indexPath(index) {
  return "[" + index + "]";
}

function scalarValue(value) {
  if (value === null || typeof value === "boolean") return { ok: true, value };
  if (typeof value === "number") {
    return Number.isFinite(value)
      ? { ok: true, value }
      : { ok: false, value: null };
  }
  if (typeof value === "string") {
    return {
      ok: true,
      value: normalizeText(value).slice(0, MAX_STATE_STRING),
    };
  }
  if (Array.isArray(value)) {
    const result = [];
    for (const item of value.slice(0, MAX_STATE_ARRAY)) {
      if (item !== null && typeof item === "object") {
        return { ok: false, value: null };
      }
      const scalar = scalarValue(item);
      if (!scalar.ok) return scalar;
      result.push(scalar.value);
    }
    return { ok: true, value: result };
  }
  return { ok: false, value: null };
}

function flattenStateValues(root) {
  const values = {};
  let count = 0;
  let truncated = false;

  function visit(value, path, depth) {
    if (count >= MAX_STATE_SEED_VALUES) {
      truncated = true;
      return;
    }
    if (depth > MAX_STATE_DEPTH) {
      truncated = true;
      return;
    }
    if (Array.isArray(value)) {
      const scalar = scalarValue(value);
      if (scalar.ok) {
        values[path] = scalar.value;
        count += 1;
        return;
      }
      value.forEach((item, index) => {
        if (count >= MAX_STATE_SEED_VALUES) {
          truncated = true;
          return;
        }
        if (item === null || typeof item !== "object") {
          const itemScalar = scalarValue(item);
          if (itemScalar.ok) {
            values[path + indexPath(index)] = itemScalar.value;
            count += 1;
          }
          return;
        }
        visit(item, path + indexPath(index), depth + 1);
      });
      return;
    }
    if (isPlainObject(value)) {
      for (const [key, item] of Object.entries(value)) {
        if (count >= MAX_STATE_SEED_VALUES) {
          truncated = true;
          break;
        }
        const nextPath = path
          ? path + pathSegment(key)
          : boundedText(key, 120) || "_";
        if (item !== null && typeof item === "object" && !Array.isArray(item)) {
          visit(item, nextPath, depth + 1);
          continue;
        }
        const scalar = scalarValue(item);
        if (!scalar.ok) continue;
        values[nextPath] = scalar.value;
        count += 1;
      }
      return;
    }
    const scalar = scalarValue(value);
    if (scalar.ok) {
      values[path || "value"] = scalar.value;
      count += 1;
    }
  }

  visit(root, "", 0);
  return { values, count, truncated };
}

function bindingSignature(bindings) {
  return canonicalJson({
    identity: bindings.protagonist.identity ?? null,
    age: bindings.protagonist.age ?? null,
    location: bindings.scene.location ?? null,
    time: bindings.scene.time ?? null,
    cast: bindings.cast,
    relationships: bindings.relationships,
  });
}

function buildBindings({ visible, worldbookRefs, entries = [] }) {
  const identity = identityHint(visible);
  const ages = ageHints(visible);
  const locations = locationHints(visible);
  const times = timeHints(visible);
  const cast = referencedCharacterNames(visible, entries);
  const relationshipStages = relationshipStageHints(visible);
  const evidenceCount = Number(Boolean(identity))
    + Number(ages.length > 0)
    + Number(locations.length > 0)
    + Number(times.length > 0)
    + Number(cast.length > 0);
  const confidence = Math.min(
    0.86,
    Math.round((0.2 + evidenceCount * 0.12) * 100) / 100,
  );
  return {
    bindings: {
      protagonist: {
        ...(identity ? { identity } : {}),
        ...(ages.length ? { age: ages[0] } : {}),
      },
      scene: {
        ...(locations.length ? { location: locations[0] } : {}),
        ...(times.length ? { time: times[0] } : {}),
      },
      cast,
      relationships: [],
      confidence,
    },
    ageHints: ages,
    relationshipStages,
  };
}

function dependencyChecksFor(worldbookRefs) {
  const checks = [];
  const disabled = worldbookRefs.filter(ref => !ref.enabled);
  for (const ref of disabled.slice(0, 6)) {
    checks.push({
      code: "OPENING_WORLDBOOK_ENTRY_DISABLED",
      severity: "warning",
      messageCode: "ENABLE_OR_REMOVE_DISABLED_WORLDBOOK_ENTRY",
      sourceId: ref.sourceId,
      entryId: ref.entryId,
    });
  }
  if (worldbookRefs.length > 0) {
    checks.push({
      code: "OPENING_WORLDBOOK_REFERENCES_FOUND",
      severity: "info",
      messageCode: "REVIEW_OPENING_WORLDBOOK_DEPENDENCIES",
    });
  }
  return checks.slice(0, MAX_DEPENDENCY_CHECKS);
}

function impactFor({
  presetIndex,
  kind,
  priorStoryRisk,
  worldbookRefs,
  stateSeed,
  bindings,
  primarySignature,
  primaryStateDigest,
}) {
  if (kind === "midstory" || priorStoryRisk === "strong") {
    return {
      level: "D",
      reasons: ["OPENING_IMPACT_D_MIDSTORY"],
    };
  }
  if (worldbookRefs.some(ref => !ref.enabled)) {
    return {
      level: "C",
      reasons: ["OPENING_IMPACT_C_WORLDBOOK_SWITCH"],
    };
  }
  if (
    presetIndex > 0
    && (
      bindingSignature(bindings) !== primarySignature
      || (stateSeed.rawDigest ?? null) !== primaryStateDigest
    )
  ) {
    return {
      level: "B",
      reasons: ["OPENING_IMPACT_B_BINDING_OR_STATE_CHANGE"],
    };
  }
  return {
    level: "A",
    reasons: ["OPENING_IMPACT_A_NARRATIVE_ONLY"],
  };
}

function eligibilityFor(kind, impactLevel, stateSeed, confidence) {
  if (kind === "empty") {
    return {
      eligibility: "ineligible",
      reasons: ["OPENING_NEW_GAME_INELIGIBLE_EMPTY"],
    };
  }
  if (["cover", "interview", "workshop", "midstory", "unknown"].includes(kind)) {
    return {
      eligibility: "review",
      reasons: ["OPENING_NEW_GAME_REQUIRES_REVIEW"],
    };
  }
  if (impactLevel === "D") {
    return {
      eligibility: "review",
      reasons: ["OPENING_NEW_GAME_REVIEW_PRIOR_STORY"],
    };
  }
  if (stateSeed.status === "review" || confidence < 0.55) {
    return {
      eligibility: "review",
      reasons: ["OPENING_NEW_GAME_REVIEW_LOW_CONFIDENCE"],
    };
  }
  return {
    eligibility: "eligible",
    reasons: ["OPENING_NEW_GAME_ELIGIBLE"],
  };
}

function publicWorldbookRef(ref) {
  return {
    sourceId: ref.sourceId,
    entryId: ref.entryId,
    title: ref.title,
    enabled: ref.enabled,
    matchedKeys: ref.matchedKeys,
    constant: ref.constant,
  };
}

function presetDigest(preset) {
  const value = { ...preset };
  delete value.digest;
  return sha256(canonicalJson(value));
}

function buildPreset(raw, entries, baseline) {
  const content = raw.content;
  const visible = displayText(content);
  const classification = classifyOpening(content);
  const factsApplicable = ["narrative", "midstory"].includes(classification.kind);
  const worldbookRefs = factsApplicable
    ? worldbookRefsFor(visible, entries)
    : [];
  const stateSeed = factsApplicable
    ? (raw.stateSeedHint ?? stateSeedFor(content))
    : {
        kind: "none",
        status: "absent",
        confidence: 0,
        values: {},
        valueCount: 0,
        rawDigest: null,
        diagnostics: [],
      };
  const bindingResult = factsApplicable
    ? buildBindings({ visible, worldbookRefs, entries })
    : {
        bindings: {
          protagonist: {},
          scene: {},
          cast: [],
          relationships: [],
          confidence: 0,
        },
        ageHints: [],
        relationshipStages: [],
      };
  const dependencyChecks = factsApplicable
    ? dependencyChecksFor(worldbookRefs)
    : [];
  const impact = impactFor({
    presetIndex: raw.index,
    kind: classification.kind,
    priorStoryRisk: classification.priorStoryRisk,
    worldbookRefs,
    stateSeed,
    bindings: bindingResult.bindings,
    primarySignature: baseline.signature,
    primaryStateDigest: baseline.stateDigest,
  });
  const confidence = KIND_CONFIDENCE[classification.kind];
  const eligibility = eligibilityFor(
    classification.kind,
    impact.level,
    stateSeed,
    confidence,
  );
  const reasonCodes = [
    ...classification.reasonCodes,
    ...impact.reasons,
    ...eligibility.reasons,
    ...(stateSeed.status === "review"
      ? ["OPENING_STATE_SEED_REQUIRES_REVIEW"]
      : []),
    ...(worldbookRefs.some(ref => !ref.enabled)
      ? ["OPENING_WORLDBOOK_REFERENCE_DISABLED"]
      : []),
  ];
  const requiresUserReview = eligibility.eligibility !== "eligible"
    || impact.level === "C"
    || impact.level === "D"
    || stateSeed.status === "review";
  const preset = {
    schemaVersion: OPENING_PRESET_SCHEMA_VERSION,
    presetId: raw.openingId,
    revision: 1,
    sourceRef: {
      cardId: baseline.cardId,
      cardRevision: baseline.cardRevision,
      source: raw.source,
      sourceIndex: raw.sourceIndex,
    },
    label: raw.label,
    preview: raw.preview,
    contentLength: raw.contentLength,
    contentDigest: raw.digest,
    kind: classification.kind,
    impactLevel: impact.level,
    newGameEligibility: eligibility.eligibility,
    requiresUserReview,
    reasonCodes: [...new Set(reasonCodes)].slice(0, 24),
    confidence,
    initialBindings: bindingResult.bindings,
    stateSeed,
    worldbookRefs: worldbookRefs.map(publicWorldbookRef),
    dependencyChecks,
    implicitRequirements: {
      priorStoryRisk: classification.priorStoryRisk,
      protagonistAgeHints: bindingResult.ageHints,
      relationshipStageHints: bindingResult.relationshipStages,
      worldbookSwitchRisk: worldbookRefs.some(ref => !ref.enabled)
        ? "strong"
        : worldbookRefs.length > 0
          ? "possible"
          : "none",
      explicitConsentRisk: CONSENT_PATTERN.test(visible) ? "possible" : "unknown",
    },
    ruleVersion: OPENING_PRESET_RULE_VERSION,
    digest: null,
  };
  preset.digest = presetDigest(preset);
  return preset;
}

function baselineFrom(openings, entries, cardId, cardRevision) {
  const primary = openings.find(opening =>
    ["narrative", "midstory"].includes(
      classifyOpening(opening.content).kind,
    )) || openings[0];
  if (!primary) {
    return {
      cardId,
      cardRevision,
      signature: bindingSignature(buildBindings({
        visible: "",
        worldbookRefs: [],
        entries,
      }).bindings),
      stateDigest: null,
    };
  }
  const visible = displayText(primary.content);
  const worldbookRefs = worldbookRefsFor(visible, entries);
  const bindings = buildBindings({ visible, worldbookRefs, entries }).bindings;
  const stateSeed = primary.stateSeedHint ?? stateSeedFor(primary.content);
  return {
    cardId,
    cardRevision,
    signature: bindingSignature(bindings),
    stateDigest: stateSeed.rawDigest ?? null,
  };
}

export function buildOpeningCatalog({
  card,
  cardId,
  cardRevision,
  entries = [],
  maxOpenings = MAX_OPENINGS,
} = {}) {
  if (!isPlainObject(card)) {
    throw new TypeError("Opening catalog requires a card object");
  }
  if (typeof cardId !== "string" || !cardId.trim()) {
    throw new TypeError("Opening catalog requires a non-empty cardId");
  }
  if (!(Number.isSafeInteger(cardRevision) && cardRevision >= 0)
    && !(typeof cardRevision === "string" && cardRevision.trim())) {
    throw new TypeError("Opening catalog requires a stable cardRevision");
  }
  const allSources = sourceValues(card);
  const openings = openingsFromCard(card, {
    cardId: cardId.trim(),
    cardRevision,
    maxOpenings,
  });
  const baseline = baselineFrom(
    openings,
    entries,
    cardId.trim(),
    cardRevision,
  );
  const presets = openings.map(opening =>
    buildPreset(opening, entries, baseline));
  const truncated = allSources.length > presets.length;
  const diagnostics = [];
  if (truncated) {
    diagnostics.push({
      code: "OPENING_CATALOG_TRUNCATED",
      severity: "warning",
      messageCode: "OPENING_CATALOG_EXCEEDS_INDEX_LIMIT",
    });
  }
  if (presets.length === 0) {
    diagnostics.push({
      code: "OPENING_CATALOG_EMPTY",
      severity: "info",
      messageCode: "CARD_HAS_NO_READABLE_OPENING",
    });
  }
  const sourceCounts = {
    firstMes: presets.filter(preset => preset.sourceRef.source === "first_mes").length,
    alternate: presets.filter(preset =>
      preset.sourceRef.source === "alternate_greetings").length,
    groupOnly: presets.filter(preset =>
      preset.sourceRef.source === "group_only_greetings").length,
    dshcardPreset: presets.filter(preset =>
      preset.sourceRef.source === "dshcard_preset").length,
  };
  const catalogId = "opening-catalog:" + sha256(canonicalJson({
    cardId: cardId.trim(),
    cardRevision,
    ruleVersion: OPENING_PRESET_RULE_VERSION,
    presetIds: presets.map(preset => preset.presetId),
  })).slice(7, 39);
  const catalog = {
    schemaVersion: OPENING_CATALOG_SCHEMA_VERSION,
    catalogId,
    cardId: cardId.trim(),
    cardRevision,
    ruleVersion: OPENING_PRESET_RULE_VERSION,
    presetCount: presets.length,
    sourceCount: presets.length,
    sourceCounts,
    truncated,
    presets,
    diagnostics,
  };
  catalog.digest = sha256(canonicalJson(catalog));
  return catalog;
}

export function validateOpeningCatalog(catalog) {
  if (!isPlainObject(catalog)
    || catalog.schemaVersion !== OPENING_CATALOG_SCHEMA_VERSION
    || typeof catalog.catalogId !== "string"
    || !Array.isArray(catalog.presets)
    || !Number.isSafeInteger(catalog.presetCount)
    || catalog.presetCount !== catalog.presets.length) {
    throw new Error("Invalid opening catalog");
  }
  const ids = new Set();
  for (const preset of catalog.presets) {
    if (!isPlainObject(preset)
      || preset.schemaVersion !== OPENING_PRESET_SCHEMA_VERSION
      || typeof preset.presetId !== "string"
      || typeof preset.digest !== "string") {
      throw new Error("Invalid opening preset");
    }
    if (ids.has(preset.presetId)) {
      throw new Error("Duplicate opening preset ID");
    }
    ids.add(preset.presetId);
    if (preset.digest !== presetDigest(preset)) {
      throw new Error("Opening preset digest mismatch");
    }
  }
  const expectedCatalog = { ...catalog };
  delete expectedCatalog.digest;
  if (catalog.digest !== sha256(canonicalJson(expectedCatalog))) {
    throw new Error("Opening catalog digest mismatch");
  }
  return true;
}
