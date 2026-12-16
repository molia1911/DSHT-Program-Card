import { createHash } from "node:crypto";

import {
  buildOpeningExtraction,
  playerEntryPriority,
} from "./opening-extraction.mjs";
import {
  MAX_OPENINGS,
  MAX_OPENING_TEXT,
  MAX_STATE_SEED_VALUES,
  buildOpeningCatalog,
  openingsFromCard,
} from "./opening-presets.mjs";

export const OPENING_ANALYSIS_SCHEMA_VERSION = 1;

const MAX_SOURCES = 6;
const DEFAULT_READ_SOURCES = 4;
const MAX_ENTRIES_PER_SOURCE = 120;
const MAX_SELECTED_ENTRIES = 8;
const MAX_ENTRY_EXCERPT = 180;
const MAX_ENTRY_MATCH_TEXT = 12000;

const WORLD_BASE_DEFINITIONS = Object.freeze([
  {
    id: "realistic",
    label: "现实 / 当代",
    terms: [
      "现实", "当代", "现代", "都市", "城市", "校园", "职场", "公司", "公寓",
      "咖啡", "酒吧", "livehouse", "旅行", "日常", "手机", "工作", "学校",
      "modern", "contemporary", "urban", "office", "school", "realistic",
    ],
  },
  {
    id: "historical",
    label: "历史 / 时代",
    terms: [
      "历史", "古代", "近代", "民国", "王朝", "朝代", "宫廷", "江湖",
      "战争", "年代", "封建", "朝堂", "historical", "dynasty", "medieval",
    ],
  },
  {
    id: "fantasy",
    label: "奇幻 / 神话",
    terms: [
      "奇幻", "魔法", "魔力", "修真", "修仙", "灵根", "仙门", "神话", "神祇",
      "精灵", "龙族", "异族", "术法", "咒语", "神殿", "fantasy", "magic", "myth",
    ],
  },
  {
    id: "science-fiction",
    label: "科幻 / 未来",
    terms: [
      "科幻", "未来", "太空", "星际", "飞船", "机器人", "人工智能", "赛博",
      "义体", "后人类", "基因", "殖民地", "space", "cyberpunk", "android",
      "science fiction", "future",
    ],
  },
  {
    id: "supernatural",
    label: "超自然 / 怪谈",
    terms: [
      "灵异", "怪谈", "鬼", "幽灵", "灵体", "诅咒", "邪祟", "诡异", "克苏鲁",
      "神秘学", "仪式", "超自然", "supernatural", "ghost", "horror", "occult",
    ],
  },
  {
    id: "post-apocalyptic",
    label: "末世 / 灾变",
    terms: [
      "末世", "废土", "灾变", "末日", "丧尸", "感染", "辐射", "避难所",
      "幸存者", "物资", "断水", "断电", "post-apocalypse", "wasteland", "survival",
    ],
  },
  {
    id: "virtual-isekai",
    label: "虚拟 / 异界",
    terms: [
      "异世界", "穿越", "转生", "游戏世界", "虚拟现实", "梦境", "副本", "系统空间",
      "传送门", "isekai", "virtual reality", "game world", "portal",
    ],
  },
]);

const TONE_DEFINITIONS = Object.freeze([
  { id: "slice-of-life", label: "生活流", terms: ["日常", "生活", "慢节奏", "平淡", "生活流", "slice of life"] },
  { id: "romance", label: "浪漫 / 情感", terms: ["爱情", "恋爱", "情感", "心动", "恋人", "未婚", "婚礼", "romance", "love"] },
  { id: "serious", label: "严肃 / 克制", terms: ["严肃", "克制", "现实", "沉重", "悲剧", "矛盾", "代价", "serious", "restrained"] },
  { id: "mystery", label: "悬疑 / 调查", terms: ["悬疑", "谜", "调查", "线索", "真相", "秘密", "失踪", "mystery", "investigation"] },
  { id: "dark", label: "黑暗 / 压抑", terms: ["黑暗", "压抑", "绝望", "恐怖", "残酷", "血腥", "堕落", "dark", "grim"] },
  { id: "light", label: "轻松 / 治愈", terms: ["轻松", "治愈", "温柔", "欢乐", "喜剧", "温暖", "lighthearted", "cozy"] },
]);

const FOCUS_DEFINITIONS = Object.freeze([
  { id: "social", label: "社交 / 关系", terms: ["关系", "对话", "交流", "社交", "人物", "互动", "relationship", "social"] },
  { id: "exploration", label: "探索 / 旅行", terms: ["探索", "旅行", "地图", "地点", "路线", "远方", "出发", "explore", "travel"] },
  { id: "management", label: "经营 / 管理", terms: ["经营", "店铺", "生意", "收入", "账", "库存", "管理", "business", "management"] },
  { id: "investigation", label: "调查 / 解谜", terms: ["调查", "线索", "推理", "谜题", "证据", "案件", "investigation", "puzzle"] },
  { id: "survival", label: "生存 / 资源", terms: ["生存", "资源", "物资", "饥饿", "安全", "伤病", "survival", "resource"] },
  { id: "combat", label: "战斗 / 冲突", terms: ["战斗", "战争", "武器", "军队", "敌对", "冲突", "combat", "battle"] },
]);

const TRAIT_DEFINITIONS = Object.freeze([
  { id: "low-tech", label: "低科技", terms: ["低科技", "无电", "古代", "手工", "烛火", "low-tech"] },
  { id: "high-magic", label: "高魔 / 超自然", terms: ["魔法", "魔力", "术法", "法术", "超能力", "magic"] },
  { id: "secret-society", label: "秘密社会", terms: ["秘密", "隐秘", "地下", "组织", "势力", "black market", "secret"] },
  { id: "scarce-resources", label: "资源稀缺", terms: ["稀缺", "物资", "短缺", "预算", "钱", "库存", "scarcity"] },
  { id: "closed-place", label: "封闭地理", terms: ["孤岛", "封闭", "小镇", "客栈", "宅邸", "边界", "isolated"] },
  { id: "unstable-reality", label: "现实边界不稳", terms: ["梦境", "异世界", "穿越", "幻觉", "现实边缘", "portal"] },
  { id: "strong-hierarchy", label: "强阶层", terms: ["阶级", "贵族", "家族", "等级", "主仆", "hierarchy"] },
  { id: "emotional-conflict", label: "情感纠葛", terms: ["出轨", "背叛", "三角", "纠葛", "关系", "婚约", "ntr", "ntl"] },
]);

function analysisError(code, message, cause) {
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

function text(value, limit = 1000) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, "\n").trim().slice(0, limit);
}

function stringList(value, limit = 24, itemLimit = 80) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(item => typeof item === "string" && item.trim())
    .slice(0, limit)
    .map(item => text(item, itemLimit));
}

function cardDataFrom(raw) {
  if (!isPlainObject(raw)) return null;
  const candidates = [
    raw.raw?.data,
    raw.raw?.raw?.data,
    raw.data,
    raw,
  ];
  return candidates.find(candidate => isPlainObject(candidate)
    && (typeof candidate.name === "string"
      || typeof candidate.first_mes === "string"
      || isPlainObject(candidate.character_book))) || null;
}

const OPENING_IDENTITY_MACRO_TEST = /\{\{\s*(?:user|char)\s*\}\}|<(?:user|char)>/i;
const OPENING_USER_MACRO_TEST = /\{\{\s*user\s*\}\}|<user>/i;
const OPENING_IDENTITY_MACRO_REPLACE =
  /\{\{\s*(user|char)\s*\}\}|<(user|char)>/gi;

function openingTextSources(card) {
  const values = [];
  if (typeof card.first_mes === "string") values.push(card.first_mes);
  for (const field of ["alternate_greetings", "group_only_greetings"]) {
    if (!Array.isArray(card[field])) continue;
    for (const value of card[field]) {
      if (typeof value === "string") values.push(value);
    }
  }
  const presets = card.extensions?.dshcard?.openingPresets
    ?? card.extensions?.dshcard?.opening_presets;
  if (Array.isArray(presets)) {
    for (const preset of presets) {
      if (typeof preset === "string") {
        values.push(preset);
      } else if (isPlainObject(preset)) {
        for (const field of ["content", "text", "opening"]) {
          if (typeof preset[field] === "string") {
            values.push(preset[field]);
            break;
          }
        }
      }
    }
  }
  return values;
}

function resolveIdentityMacros(value, { userName, charName }) {
  if (typeof value !== "string" || !OPENING_IDENTITY_MACRO_TEST.test(value)) {
    return value;
  }
  return value.replace(
    OPENING_IDENTITY_MACRO_REPLACE,
    (_match, bracedName, taggedName) =>
      (bracedName || taggedName).toLowerCase() === "user"
        ? userName
        : charName,
  );
}

function resolveOpeningCardMacros(card, names) {
  if (!openingTextSources(card).some(value =>
    OPENING_IDENTITY_MACRO_TEST.test(value))) {
    return card;
  }
  const resolved = { ...card };
  if (typeof card.first_mes === "string") {
    resolved.first_mes = resolveIdentityMacros(card.first_mes, names);
  }
  for (const field of ["alternate_greetings", "group_only_greetings"]) {
    if (!Array.isArray(card[field])) continue;
    resolved[field] = card[field].map(value =>
      typeof value === "string"
        ? resolveIdentityMacros(value, names)
        : value);
  }
  if (isPlainObject(card.extensions) && isPlainObject(card.extensions.dshcard)) {
    const dshcard = { ...card.extensions.dshcard };
    for (const field of ["openingPresets", "opening_presets"]) {
      if (!Array.isArray(dshcard[field])) continue;
      dshcard[field] = dshcard[field].map(preset => {
        if (typeof preset === "string") {
          return resolveIdentityMacros(preset, names);
        }
        if (!isPlainObject(preset)) return preset;
        const next = { ...preset };
        for (const key of ["content", "text", "opening"]) {
          if (typeof next[key] === "string") {
            next[key] = resolveIdentityMacros(next[key], names);
            break;
          }
        }
        return next;
      });
    }
    resolved.extensions = { ...card.extensions, dshcard };
  }
  return resolved;
}

async function resolveOpeningCardForScope({ tavern, card, gameId }) {
  const sources = openingTextSources(card);
  if (!sources.some(value => OPENING_IDENTITY_MACRO_TEST.test(value))) {
    return card;
  }
  let userName = "你";
  if (sources.some(value => OPENING_USER_MACRO_TEST.test(value))) {
    const candidates = [];
    if (gameId && typeof tavern.getPlayerName === "function") {
      try {
        candidates.push(await tavern.getPlayerName({ gameId }));
      } catch {}
    }
    if (typeof tavern.getDefaultPlayerName === "function") {
      try {
        candidates.push(await tavern.getDefaultPlayerName());
      } catch {}
    }
    userName = candidates
      .map(value => text(value, 80))
      .find(Boolean) || "你";
  }
  return resolveOpeningCardMacros(card, {
    userName,
    charName: text(card.name, 240),
  });
}

function sourceIdentity(row) {
  if (!isPlainObject(row)) return null;
  if (row.kind === "card" && typeof row.cardPath === "string" && row.cardPath.trim()) {
    return { kind: "card", path: row.cardPath.trim(), identity: "card:" + row.cardPath.trim() };
  }
  if (row.kind === "standalone" && typeof row.path === "string" && row.path.trim()) {
    return { kind: "standalone", path: row.path.trim(), identity: "worldbook:" + row.path.trim() };
  }
  return null;
}

function sourceIdFor(identity) {
  return "source:" + createHash("sha256").update(identity.identity, "utf8").digest("hex");
}

function sourceFromRow(row, cardId) {
  const identity = sourceIdentity(row);
  if (!identity) return null;
  return {
    sourceId: sourceIdFor(identity),
    kind: identity.kind,
    path: identity.path,
    name: text(row.name || row.cardName || identity.path.split("/").pop(), 160),
    globalEnabled: row.globalEnabled === true,
    currentCardEmbedded: identity.kind === "card" && identity.path === cardId,
    entryCount: Number.isSafeInteger(row.entryCount) && row.entryCount >= 0
      ? row.entryCount
      : 0,
    updatedAt: Number.isSafeInteger(row.updatedAt) && row.updatedAt >= 0
      ? row.updatedAt
      : 0,
  };
}

function sourceAllowed(source) {
  return source.currentCardEmbedded === true
    || (source.kind === "standalone" && source.globalEnabled === true);
}

function compareSources(left, right) {
  if (left.currentCardEmbedded !== right.currentCardEmbedded) {
    return left.currentCardEmbedded ? -1 : 1;
  }
  if (left.globalEnabled !== right.globalEnabled) {
    return left.globalEnabled ? -1 : 1;
  }
  return left.name.localeCompare(right.name, "zh-Hans-CN")
    || left.sourceId.localeCompare(right.sourceId);
}

function entryTitle(entry, index) {
  return text(
    entry?.title
      || entry?.comment
      || entry?.name
      || entry?.primaryKeys?.[0],
    140,
  ) || "世界书条目 " + (index + 1);
}

function projectEntry(entry, sourceId, index, sourceName) {
  if (!isPlainObject(entry)) return null;
  const title = entryTitle(entry, index);
  const content = typeof entry.content === "string" ? entry.content : "";
  const keys = [
    ...(Array.isArray(entry.primaryKeys) ? entry.primaryKeys : []),
    ...(Array.isArray(entry.secondaryKeys) ? entry.secondaryKeys : []),
    ...(Array.isArray(entry.keys) ? entry.keys : []),
    ...(Array.isArray(entry.secondary_keys) ? entry.secondary_keys : []),
  ].filter(key => typeof key === "string" && key.trim())
    .slice(0, 12)
    .map(key => text(key, 80));
  const identity = String(entry.sourceUid ?? entry.ref ?? index);
  return {
    sourceId,
    sourceName,
    entryId: sha256(JSON.stringify([sourceId, identity, title, index])),
    title,
    keys,
    excerpt: text(content, MAX_ENTRY_EXCERPT),
    matchText: text(content, MAX_ENTRY_MATCH_TEXT),
    digest: sha256(content),
    enabled: entry.enabled !== false,
    constant: entry.constant === true,
    entryType: classifyEntryType(title, keys, content),
  };
}

function classifyEntryType(title, keys, content) {
  const heading = [title, ...keys].join(" ").toLowerCase();
  const body = text(content, 320).toLowerCase();
  const headingRules = [
    ["character", /(人物资料|角色资料|角色档案|人物档案|登场人物|人物卡|角色卡|npc|character\s*(?:profile|sheet|card)?|(?:^|[\s·:：\-—])(?:人物|角色)(?:[\s·:：\-—]|$)|\{\{\s*(?:PERSON|CHAR|NPC)_[^}]+\}\})/i],
    ["location", /(地点资料|场景资料|(?:^|[\s·:：\-—])(?:地点|场景|位置)(?:[\s·:：\-—]|$)|城市|区域|建筑|地图|location|place)/i],
    ["location", /(?:^|[/｜])(?:柳巷|街|楼|城|府|院|店|馆|厅|场|镇|村|岛|山|湖)(?:$|[/｜])/i],
    ["organization", /(组织|势力|阵营|机构|公司|家族|organization|faction)/i],
    ["rule", /(规则|系统|机制|状态|判定|限制|rule|system)/i],
    ["item", /(物品|道具|装备|货币|资源|线索|item|equipment)/i],
    ["event", /(历史|事件|时间线|进程|灾变|战争|event|timeline)/i],
    ["culture", /(文化|习俗|阶层|社会|文风|氛围|风格|culture|society)/i],
  ];
  for (const [type, pattern] of headingRules) {
    if (pattern.test(heading)) return type;
  }
  const bodyRules = [
    ["character", /(人物资料|角色资料|角色档案|人物档案|登场人物|npc|character\s+(?:profile|sheet|card)|(?:^|\n)\s*(?:\*\*)?姓名\s*[:：])/i],
    ["location", /(地点资料|场景资料|location\s*[:：]|place\s*[:：]|所在地段|坐落于|位于|地处|地址)/i],
    ["organization", /(组织资料|势力资料|organization\s*[:：]|faction\s*[:：])/i],
    ["rule", /(规则资料|系统资料|rule\s*[:：]|system\s*[:：])/i],
    ["item", /(物品资料|道具资料|item\s*[:：]|equipment\s*[:：])/i],
    ["event", /(事件资料|时间线资料|event\s*[:：]|timeline\s*[:：])/i],
    ["culture", /(文化资料|习俗资料|culture\s*[:：]|society\s*[:：])/i],
  ];
  for (const [type, pattern] of bodyRules) {
    if (pattern.test(body)) return type;
  }
  return "concept";
}

function collectSignals(card, entries, openings) {
  const cardText = [
    card.name,
    card.description,
    card.personality,
    card.scenario,
    card.creator_notes,
    ...stringList(card.tags),
    ...openings.map(opening => opening.preview),
  ].filter(Boolean).join("\n");
  const entrySignals = entries.map(entry => ({
    sourceId: entry.sourceId,
    sourceName: entry.sourceName,
    entryId: entry.entryId,
    title: entry.title,
    excerpt: entry.excerpt,
    text: [entry.title, ...entry.keys, entry.excerpt].join("\n").toLowerCase(),
    weight: entry.constant ? 1.25 : 1,
  }));
  return {
    cardText: cardText.toLowerCase(),
    entrySignals,
  };
}

function signalScore(signal, terms) {
  let score = 0;
  const matched = [];
  for (const term of terms) {
    const normalized = term.toLowerCase();
    if (!normalized) continue;
    if (signal.title.toLowerCase().includes(normalized)) {
      score += 3;
      matched.push(term);
    } else if (signal.text.includes(normalized)) {
      score += 1;
      matched.push(term);
    }
    if (matched.length >= 4) break;
  }
  return { score: score * signal.weight, matched };
}

function scoreCategory(signals, definition) {
  let score = 0;
  const evidence = [];
  const matches = new Set();
  for (const term of definition.terms) {
    if (signals.cardText.includes(term.toLowerCase())) {
      score += 1.5;
      matches.add(term);
    }
  }
  for (const signal of signals.entrySignals) {
    const result = signalScore(signal, definition.terms);
    if (result.score <= 0) continue;
    score += result.score;
    for (const term of result.matched) matches.add(term);
    evidence.push({
      sourceId: signal.sourceId,
      sourceName: signal.sourceName,
      entryId: signal.entryId,
      title: signal.title,
      excerpt: text(signal.excerpt, 120),
      matched: result.matched.slice(0, 3),
    });
  }
  return {
    score,
    matches: [...matches].slice(0, 8),
    evidence: evidence
      .sort((left, right) => right.matched.length - left.matched.length)
      .slice(0, 3),
  };
}

function rankedCategories(signals, definitions, limit) {
  return definitions
    .map(definition => ({
      id: definition.id,
      label: definition.label,
      ...scoreCategory(signals, definition),
    }))
    .filter(item => item.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);
}

function confidenceFromScore(score, floor = 0.18) {
  if (!(score > 0)) return floor;
  return Math.min(0.92, Math.round((floor + score / (score + 9)) * 100) / 100);
}

function worldBases(signals) {
  const ranked = rankedCategories(signals, WORLD_BASE_DEFINITIONS, 2);
  if (ranked.length === 0) {
    return [{
      id: "hybrid-unknown",
      label: "混合 / 未知",
      confidence: 0.15,
      reason: "现有元数据和目录证据不足，保留为未知，不强行归类。",
      matched: [],
      evidence: [],
    }];
  }
  return ranked.map(item => ({
    id: item.id,
    label: item.label,
    confidence: confidenceFromScore(item.score),
    reason: "根据卡片元数据、开场和限定的世界书目录证据推断，不是硬性准入条件。",
    matched: item.matches,
    evidence: item.evidence,
  }));
}

function compactCategories(items) {
  return items.map(item => ({
    id: item.id,
    label: item.label,
    confidence: confidenceFromScore(item.score, 0.2),
    matched: item.matches,
  }));
}

function summaryFor(styleProfile, card, openings, sourceCount) {
  const base = styleProfile.worldBases.map(item => item.label).join("、");
  const tones = styleProfile.tone.map(item => item.label);
  const focuses = styleProfile.playFocus.map(item => item.label);
  const details = [
    tones.length ? "语气偏向" + tones.slice(0, 2).join("、") : "",
    focuses.length ? "玩法线索偏向" + focuses.slice(0, 2).join("、") : "",
  ].filter(Boolean).join("；");
  return "对《" + (text(card.name, 80) || "当前人物卡") + "》的浅层检测结果为"
    + base
    + (details ? "；" + details : "")
    + "。共读取 " + sourceCount + " 个相关世界书来源，并识别到 " + openings.length + " 个开场候选。";
}

function capabilityHypothesis(card) {
  const extensions = isPlainObject(card.extensions) ? card.extensions : {};
  const gameMode = text(extensions.dsh_tavern?.gameMode, 200);
  const declaration = isPlainObject(extensions.dsht_program_card)
    ? extensions.dsht_program_card
    : null;
  const hasDeclaredInitialization = Array.isArray(declaration?.profiles)
    && declaration.profiles.some(profile => isPlainObject(profile?.initialization));
  if (gameMode) {
    return {
      engine: {
        targetKind: "dshcard-game-mode",
        initialization: hasDeclaredInitialization ? "partial" : "unknown",
        extensionVariables: "unknown",
        reason: "人物卡声明了目标 GameMode；公开接口仍不能证明其初始化参数和扩展变量会被引擎消费。",
      },
      scene: {
        status: "partial",
        supportedSlots: [
          "protagonist.displayName",
          "scene.location",
          "scene.situation",
          "opening.text",
        ],
        reason: "可生成通用场景起始包，但写入目标引擎前必须核对受支持的初始化入口。",
      },
      sandbox: {
        status: "unknown",
        supportedSlots: [],
        reason: "当前无法从公开接口读取目标引擎的状态 Schema，不能凭题材自动开放沙盘。",
      },
    };
  }
  return {
    engine: {
      targetKind: "narrative-only",
      initialization: "unsupported",
      extensionVariables: "unsupported",
      reason: "当前卡未声明目标 GameMode；本局先使用宿主原生叙事流程。",
    },
    scene: {
      status: "available",
      supportedSlots: [
        "protagonist.displayName",
        "protagonist.identity",
        "scene.location",
        "scene.time",
        "cast.present",
        "relationships",
        "scene.situation",
        "opening.text",
      ],
      reason: "当前卡可作为普通叙事卡建立场景开局，不伪称已写入程序式引擎。",
    },
    sandbox: {
      status: "unsupported",
      supportedSlots: [],
      reason: "没有可验证的程序式状态入口；沙盘开局保持禁用。",
    },
  };
}

function slotCandidates(card, entries, openings, sources, selectedOpening = null) {
  const hasOpenings = openings.length > 0;
  const characterEntries = entries.filter(entry => entry.entryType === "character");
  const locationEntries = entries.filter(entry => entry.entryType === "location");
  const ruleEntries = entries.filter(entry => entry.entryType === "rule");
  const hasScenario = text(card.scenario, 500).length > 0
    || selectedOpening?.usableForFacts === true;
  const locationHint = locationEntries[0]?.title
    || (sources.some(source => source.currentCardEmbedded)
      ? "可从卡内开场继续确认地点"
      : "");
  const slots = [
    {
      slotId: "protagonist.displayName",
      group: "protagonist",
      label: "玩家称呼",
      valueSummary: "等待玩家填写或沿用宿主玩家名",
      valueOrigin: "player",
      evidenceRefs: [],
      confidence: 0.2,
      requirement: "required",
      status: "needs-choice",
    },
    {
      slotId: "scene.situation",
      group: "scene",
      label: "开场情境",
      valueSummary: hasScenario ? "可从卡内开场与场景资料生成候选" : "需要玩家补充",
      valueOrigin: hasScenario ? "derived" : "unknown",
      evidenceRefs: selectedOpening
        ? [{
            kind: "card-opening",
            openingId: selectedOpening.presetId,
            label: selectedOpening.label,
          }]
        : openings.length === 1
          ? [{
              kind: "card-opening",
              openingId: openings[0].openingId,
              label: openings[0].label,
            }]
        : [],
      confidence: hasScenario ? 0.72 : 0.15,
      requirement: "required",
      status: hasScenario ? "ready" : "insufficient-evidence",
    },
    {
      slotId: "scene.location",
      group: "scene",
      label: "开场地点",
      valueSummary: locationHint || "等待玩家确认",
      valueOrigin: locationEntries.length ? "worldbook" : "unknown",
      evidenceRefs: locationEntries.slice(0, 2).map(entry => ({
        kind: "worldbook-entry",
        sourceId: entry.sourceId,
        entryId: entry.entryId,
        label: entry.title,
      })),
      confidence: locationEntries.length ? 0.55 : 0.18,
      requirement: "required",
      status: locationEntries.length ? "ready" : "needs-choice",
    },
    {
      slotId: "cast.present",
      group: "cast",
      label: "开场在场人物",
      valueSummary: characterEntries.length
        ? "检测到 " + characterEntries.length + " 个可能相关的人物条目，需玩家选择"
        : "未检测到明确人物条目",
      valueOrigin: characterEntries.length ? "worldbook" : "unknown",
      evidenceRefs: characterEntries.slice(0, 3).map(entry => ({
        kind: "worldbook-entry",
        sourceId: entry.sourceId,
        entryId: entry.entryId,
        label: entry.title,
      })),
      confidence: characterEntries.length ? 0.48 : 0.12,
      requirement: "optional",
      status: characterEntries.length ? "needs-choice" : "insufficient-evidence",
    },
    {
      slotId: "relationships",
      group: "cast",
      label: "初始关系",
      valueSummary: characterEntries.length
        ? "可由人物条目提供候选，不自动写入权威状态"
        : "等待玩家补充",
      valueOrigin: characterEntries.length ? "worldbook" : "unknown",
      evidenceRefs: characterEntries.slice(0, 2).map(entry => ({
        kind: "worldbook-entry",
        sourceId: entry.sourceId,
        entryId: entry.entryId,
        label: entry.title,
      })),
      confidence: characterEntries.length ? 0.4 : 0.12,
      requirement: "optional",
      status: characterEntries.length ? "needs-choice" : "insufficient-evidence",
    },
    {
      slotId: "engine.programVariables",
      group: "rules",
      label: "程序变量",
      valueSummary: ruleEntries.length
        ? "检测到规则类资料；目标引擎是否消费仍需冻结前核对"
        : "当前没有可验证的目标引擎字段",
      valueOrigin: "unknown",
      evidenceRefs: ruleEntries.slice(0, 2).map(entry => ({
        kind: "worldbook-entry",
        sourceId: entry.sourceId,
        entryId: entry.entryId,
        label: entry.title,
      })),
      confidence: 0.12,
      requirement: "optional",
      status: "unsupported",
    },
  ];
  return slots;
}

function entrySearchAliases(entry) {
  const titleParts = typeof entry.title === "string"
    ? entry.title.split(/[\/|｜·:：\-—]/u)
    : [];
  const values = [
    entry.title,
    ...(Array.isArray(entry.keys) ? entry.keys : []),
    ...titleParts,
  ];
  if (entry.entryType === "character") {
    const body = typeof entry.matchText === "string"
      ? entry.matchText
      : entry.excerpt || "";
    const nameMatch = body.match(
      /(?:^|\n)\s*[-*#>\s]*(?:姓名|名字|名称|name)\s*[:：]\s*([^\n（(]{1,40})/iu,
    );
    if (nameMatch?.[1]) values.push(nameMatch[1]);
    for (const match of body.matchAll(
      /(?:人称|叫他|叫她|称呼(?:他|她)?为|称为|绰号|别名|外号|昵称)\s*[「『“"]?([\p{Script=Han}A-Za-z0-9·]{2,8})(?=[，。；;：:、"'”」』\s]|$)/gu,
    )) {
      values.push(match[1]);
    }
  }
  return [...new Set(
    values
      .filter(value => typeof value === "string" && value.trim())
      .map(value => value.trim()),
  )];
}

function selectedEntryHit(entry, selected) {
  if (!selected?.text) return false;
  const aliases = entrySearchAliases(entry);
  const textValue = selected.text.toLocaleLowerCase("zh-Hans-CN");
  return aliases.some(alias =>
    textValue.includes(alias.toLocaleLowerCase("zh-Hans-CN")));
}

function entryTypePriority(entry) {
  if (entry.entryType === "character") return 3;
  if (entry.entryType === "event" || entry.entryType === "location") return 2;
  if (entry.entryType === "organization") return 1;
  return 0;
}

function relevantEntries(entries, selected = null) {
  const allTerms = [
    ...WORLD_BASE_DEFINITIONS,
    ...TONE_DEFINITIONS,
    ...FOCUS_DEFINITIONS,
    ...TRAIT_DEFINITIONS,
  ].flatMap(definition => definition.terms);
  return entries
    .filter(entry => entry.enabled !== false)
    .map((entry, index) => {
      const result = signalScore({
        title: entry.title,
        text: [entry.title, ...entry.keys, entry.excerpt].join("\n").toLowerCase(),
        weight: entry.constant ? 1.25 : 1,
      }, allTerms);
      return {
        entry,
        index,
        score: result.score,
        playerPriority: playerEntryPriority(entry),
        selectedHit: selectedEntryHit(entry, selected),
        matched: result.matched,
      };
    })
    .sort((left, right) => {
      const leftPrimaryPlayer = left.playerPriority >= 2;
      const rightPrimaryPlayer = right.playerPriority >= 2;
      if (leftPrimaryPlayer !== rightPrimaryPlayer) {
        return leftPrimaryPlayer ? -1 : 1;
      }
      if (left.selectedHit !== right.selectedHit) {
        return left.selectedHit ? -1 : 1;
      }
      const leftType = entryTypePriority(left.entry);
      const rightType = entryTypePriority(right.entry);
      if (leftType !== rightType) return rightType - leftType;
      if (left.playerPriority !== right.playerPriority) {
        return right.playerPriority - left.playerPriority;
      }
      if (left.score !== right.score) return right.score - left.score;
      if (left.entry.constant !== right.entry.constant) return left.entry.constant ? -1 : 1;
      return left.index - right.index;
    })
    .slice(0, MAX_SELECTED_ENTRIES)
    .map(item => ({
      sourceId: item.entry.sourceId,
      sourceName: item.entry.sourceName,
      entryId: item.entry.entryId,
      title: item.entry.title,
      keys: item.entry.keys,
      digest: item.entry.digest,
      excerpt: text(item.entry.excerpt, 120),
      matchText: text(item.entry.matchText, MAX_ENTRY_MATCH_TEXT),
      matched: item.matched.slice(0, 4),
      entryType: item.entry.entryType,
      constant: item.entry.constant,
      enabled: item.entry.enabled !== false,
    }));
}

export function createOpeningAnalysisService({ tavern } = {}) {
  if (!tavern || typeof tavern !== "object"
    || typeof tavern.getGameCardId !== "function"
    || typeof tavern.cardRevision !== "function"
    || typeof tavern.readCardRaw !== "function") {
    throw new TypeError(
      "Opening analysis requires DSH getGameCardId, cardRevision, and readCardRaw",
    );
  }

  async function listSources(cardId, selectedSourceIds) {
    if (typeof tavern.listWorldbooks !== "function"
      || typeof tavern.readWorldbook !== "function") {
      return {
        available: [],
        selected: [],
        diagnostics: [{
          code: "OPENING_ANALYSIS_WORLDBOOKS_UNAVAILABLE",
          level: "info",
          message: "当前宿主没有提供世界书读取接口；本次只分析人物卡自身资料。",
        }],
      };
    }
    const rows = await tavern.listWorldbooks();
    if (!Array.isArray(rows)) {
      throw analysisError(
        "OPENING_ANALYSIS_WORLDBOOKS_INVALID",
        "DSH listWorldbooks must return an array",
      );
    }
    const available = rows
      .map(row => sourceFromRow(row, cardId))
      .filter(source => source && sourceAllowed(source))
      .sort(compareSources)
      .slice(0, MAX_SOURCES);
    const requested = selectedSourceIds === undefined
      ? available.slice(0, DEFAULT_READ_SOURCES).map(source => source.sourceId)
      : selectedSourceIds;
    if (requested.length > MAX_SOURCES) {
      throw analysisError(
        "OPENING_ANALYSIS_SOURCE_LIMIT",
        "Opening analysis accepts at most " + MAX_SOURCES + " selected sources",
      );
    }
    const availableIds = new Set(available.map(source => source.sourceId));
    const unknown = requested.filter(sourceId => !availableIds.has(sourceId));
    if (unknown.length) {
      throw analysisError(
        "OPENING_ANALYSIS_SOURCE_INVALID",
        "One or more selected opening sources are not available to this card",
      );
    }
    const selectedIds = new Set(requested);
    return {
      available,
      selected: available.filter(source => selectedIds.has(source.sourceId)),
      diagnostics: available.length > MAX_SOURCES
        ? [{
            code: "OPENING_ANALYSIS_SOURCE_TRUNCATED",
            level: "warning",
            message: "相关世界书来源超过检测上限，仅列出最相关的来源。",
          }]
        : [],
    };
  }

  async function readEntries(selectedSources) {
    const entries = [];
    for (const source of selectedSources) {
      const record = await tavern.readWorldbook({ path: source.path });
      if (!isPlainObject(record)
        || !Array.isArray(record.entries)
        || !isPlainObject(record.source)) {
        throw analysisError(
          "OPENING_ANALYSIS_WORLDBOOK_INVALID",
          "DSH returned an invalid worldbook record",
        );
      }
      const recordIdentity = sourceIdentity({
        kind: record.source.kind,
        path: record.source.path,
        cardPath: record.source.cardPath,
      });
      if (!recordIdentity || sourceIdFor(recordIdentity) !== source.sourceId) {
        throw analysisError(
          "OPENING_ANALYSIS_WORLDBOOK_IDENTITY_MISMATCH",
          "DSH returned a worldbook different from the selected source",
        );
      }
      const limit = Math.min(record.entries.length, MAX_ENTRIES_PER_SOURCE);
      for (let index = 0; index < limit; index += 1) {
        const entry = projectEntry(record.entries[index], source.sourceId, index, source.name);
        if (entry) entries.push(entry);
      }
    }
    return entries;
  }

  async function analyzeCardInternal({
    cardId: inputCardId,
    scopeGameId = null,
    selectedSourceIds,
    selectedOpeningId,
    selectedOpeningDigest,
  } = {}) {
    if (typeof inputCardId !== "string" || !inputCardId.trim()) {
      throw analysisError(
        "OPENING_ANALYSIS_CARD_REQUIRED",
        "A non-empty cardId is required",
      );
    }
    if (scopeGameId !== null
      && (typeof scopeGameId !== "string" || !scopeGameId.trim())) {
      throw analysisError(
        "INVALID_GAME_ID",
        "scopeGameId must be null or a non-empty gameId",
      );
    }
    if (selectedSourceIds !== undefined
      && (!Array.isArray(selectedSourceIds)
        || selectedSourceIds.some(sourceId =>
          typeof sourceId !== "string" || !sourceId.trim()))) {
      throw analysisError(
        "OPENING_ANALYSIS_SOURCE_INVALID",
        "selectedSourceIds must be an array of non-empty source identifiers",
      );
    }
    if (selectedOpeningId !== undefined
      && (typeof selectedOpeningId !== "string"
        || !selectedOpeningId.trim()
        || selectedOpeningId.length > 160)) {
      throw analysisError(
        "OPENING_ANALYSIS_OPENING_INVALID",
        "selectedOpeningId must be a non-empty bounded string when provided",
      );
    }
    if (selectedOpeningDigest !== undefined
      && (typeof selectedOpeningDigest !== "string"
        || !/^sha256:[0-9a-f]{64}$/.test(selectedOpeningDigest))) {
      throw analysisError(
        "OPENING_ANALYSIS_OPENING_DIGEST_INVALID",
        "selectedOpeningDigest must be a SHA-256 digest when provided",
      );
    }
    const id = scopeGameId === null ? null : scopeGameId.trim();
    const cardId = inputCardId.trim();
    const revisionBefore = await tavern.cardRevision({ card: cardId });
    if (!Number.isSafeInteger(revisionBefore) || revisionBefore < 0) {
      throw analysisError(
        "OPENING_ANALYSIS_CARD_REVISION_INVALID",
        "DSH cardRevision must return a non-negative integer",
      );
    }
    const rawCard = await tavern.readCardRaw({ card: cardId });
    let card = cardDataFrom(rawCard);
    if (!card) {
      throw analysisError(
        "OPENING_ANALYSIS_CARD_INVALID",
        "DSH returned an invalid raw card",
      );
    }
    const revisionAfter = await tavern.cardRevision({ card: cardId });
    if (revisionAfter !== revisionBefore) {
      throw analysisError(
        "OPENING_ANALYSIS_CARD_CHANGED",
        "The card changed while opening analysis was reading it",
      );
    }
    card = await resolveOpeningCardForScope({
      tavern,
      card,
      gameId: scopeGameId,
    });

    let normalizedSelectedSourceIds;
    if (selectedSourceIds !== undefined) {
      normalizedSelectedSourceIds = [...new Set(selectedSourceIds.map(value => value.trim()))];
    }
    const sources = await listSources(cardId.trim(), normalizedSelectedSourceIds);
    const allEntries = await readEntries(sources.selected);
    const entries = allEntries.filter(entry => entry.enabled !== false);
    const revisionAfterSources = await tavern.cardRevision({ card: cardId });
    if (revisionAfterSources !== revisionBefore) {
      throw analysisError(
        "OPENING_ANALYSIS_CARD_CHANGED",
        "The card changed while opening sources were being analyzed",
      );
    }
    const openings = openingsFromCard(card, {
      cardId: cardId.trim(),
      cardRevision: revisionBefore,
    });
    const openingCatalog = buildOpeningCatalog({
      card,
      cardId: cardId.trim(),
      cardRevision: revisionBefore,
      entries: allEntries,
    });
    const selectedPreset = selectedOpeningId === undefined
      ? (openings.length === 1
          ? openingCatalog.presets.find(preset =>
              preset.presetId === openings[0].openingId) || null
          : null)
      : openingCatalog.presets.find(preset =>
          preset.presetId === selectedOpeningId.trim()) || null;
    if (selectedOpeningId !== undefined && !selectedPreset) {
      throw analysisError(
        "OPENING_ANALYSIS_OPENING_NOT_FOUND",
        "The selected opening is not present in the current card revision",
      );
    }
    if (selectedOpeningDigest !== undefined
      && selectedPreset?.contentDigest !== selectedOpeningDigest) {
      throw analysisError(
        "OPENING_ANALYSIS_OPENING_CHANGED",
        "The selected opening changed while the analysis was being prepared",
      );
    }
    const selectedOpening = selectedPreset
      ? {
          ...selectedPreset,
          openingId: selectedPreset.presetId,
          usableForFacts: ["narrative", "midstory"].includes(
            selectedPreset.kind,
          ),
        }
      : null;
    const signals = collectSignals(card, entries, openings);
    const bases = worldBases(signals);
    const styleProfile = {
      worldBases: bases,
      traits: compactCategories(rankedCategories(signals, TRAIT_DEFINITIONS, 4)),
      tone: compactCategories(rankedCategories(signals, TONE_DEFINITIONS, 4)),
      playFocus: compactCategories(rankedCategories(signals, FOCUS_DEFINITIONS, 4)),
      summary: "",
      evidenceRefs: bases.flatMap(item => item.evidence).slice(0, 6),
      confidence: Math.max(...bases.map(item => item.confidence)),
    };
    styleProfile.summary = summaryFor(
      styleProfile,
      card,
      openings,
      sources.selected.length,
    );
    const selectedOpeningRecord = selectedOpening
      ? openings.find(opening => opening.openingId === selectedOpening.presetId)
        || null
      : null;
    const selectedEntries = relevantEntries(
      entries,
      selectedOpening?.usableForFacts
        ? {
            text: selectedOpeningRecord?.content
              || selectedOpening.preview
              || "",
          }
        : null,
    );
    const narrativeOpenings = openingCatalog.presets.filter(preset =>
      ["narrative", "midstory"].includes(preset.kind));
    const coverage = narrativeOpenings.length > 0 && sources.selected.length > 0
      ? "enough"
      : narrativeOpenings.length > 0 || sources.selected.length > 0
        ? "partial"
        : "insufficient";
    const diagnostics = [
      ...sources.diagnostics,
      ...(openings.length === 0
        ? [{
            code: "OPENING_ANALYSIS_NO_CARD_OPENING",
            level: "warning",
            message: "当前卡没有可用开场文本；后续需要玩家自定义开场。",
          }]
        : []),
      ...(entries.length === 0
        ? [{
            code: "OPENING_ANALYSIS_NO_WORLDBOOK_EVIDENCE",
            level: "info",
            message: "没有读取到额外世界书条目；世界风格仅依据人物卡元数据与开场推断。",
          }]
        : []),
      ...(bases.some(item => item.id === "hybrid-unknown")
        ? [{
            code: "OPENING_ANALYSIS_STYLE_UNCERTAIN",
            level: "info",
            message: "世界风格证据不足，已保留为混合或未知，不强行分类。",
          }]
        : []),
      ...(selectedOpening && selectedOpening.usableForFacts !== true
        ? [{
            code: "OPENING_ANALYSIS_SELECTED_OPENING_NON_NARRATIVE",
            level: "warning",
            message: "当前选择不是正式叙事开场；不会用它的封面、问询或工坊文本推断舞台事实。",
          }]
        : []),
    ];
    const scope = {
      availableSources: sources.available,
      selectedSources: sources.selected,
      selectedEntries: selectedEntries.map(({ matchText: _matchText, ...entry }) => entry),
      coverage,
      scopeReason: sources.selected.length
        ? "仅使用当前卡内嵌世界书与宿主已启用的独立世界书，并按开局相关性排序。"
        : "本次未使用世界书来源。",
    };
    const capability = capabilityHypothesis(card);
    const slots = slotCandidates(
      card,
      entries,
      openings,
      sources.selected,
      selectedOpening,
    );
    const analysisId = "analysis:" + sha256(JSON.stringify({
      gameId: id,
      cardId: cardId.trim(),
      cardRevision: revisionBefore,
      sources: sources.selected.map(source => source.sourceId),
      entries: selectedEntries.map(entry => [entry.sourceId, entry.entryId, entry.digest]),
      openings: openingCatalog.presets.map(preset => [
        preset.presetId,
        preset.contentDigest,
      ]),
      selectedOpeningId: selectedOpening?.presetId ?? null,
      selectedOpeningDigest: selectedOpening?.contentDigest ?? null,
    }));
    const extraction = buildOpeningExtraction({
      analysisId,
      cardId: cardId.trim(),
      cardRevision: revisionBefore,
      card,
      ...(selectedOpening === null
        ? {}
        : { selectedOpeningId: selectedOpening.presetId }),
      openingCatalog,
      sources: sources.selected,
      entries: selectedEntries,
      openings,
    });
    const requiredMissing = extraction.coverage.missingSlots.some(slotId =>
      slotId !== "protagonist.displayName"
      && extraction.fields.find(field => field.slotId === slotId)?.required === true);
    if (narrativeOpenings.length === 0) {
      scope.coverage = sources.selected.length > 0 ? "partial" : "insufficient";
    } else if (requiredMissing) {
      scope.coverage = "partial";
    }
    return {
      schemaVersion: OPENING_ANALYSIS_SCHEMA_VERSION,
      analysisId,
      gameId: id,
      card: {
        cardId: cardId.trim(),
        name: text(card.name, 160),
        revision: revisionBefore,
        tags: stringList(card.tags, 16, 60),
      },
      openings,
      openingCatalog,
      selectedOpening,
      styleProfile,
      sourceScope: scope,
      capabilityHypothesis: capability,
      slotCandidates: slots,
      extraction,
      diagnostics,
      readPolicy: {
        sourceLimit: MAX_SOURCES,
        defaultReadSourceLimit: DEFAULT_READ_SOURCES,
        entriesPerSourceLimit: MAX_ENTRIES_PER_SOURCE,
        selectedEntryLimit: MAX_SELECTED_ENTRIES,
        openingLimit: MAX_OPENINGS,
        openingTextLimit: MAX_OPENING_TEXT,
        stateSeedValueLimit: MAX_STATE_SEED_VALUES,
        persisted: false,
      },
    };
  }

  async function analyzeOpening({
    gameId,
    selectedSourceIds,
    selectedOpeningId,
    selectedOpeningDigest,
  } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw analysisError("INVALID_GAME_ID", "A non-empty gameId is required");
    }
    const id = gameId.trim();
    const cardId = await tavern.getGameCardId({ gameId: id });
    if (typeof cardId !== "string" || !cardId.trim()) {
      throw analysisError(
        "OPENING_ANALYSIS_CURRENT_CARD_REQUIRED",
        "The current game is not bound to a readable card",
      );
    }
    return analyzeCardInternal({
      cardId,
      scopeGameId: id,
      selectedSourceIds,
      selectedOpeningId,
      selectedOpeningDigest,
    });
  }

  async function analyzeCard({
    cardId,
    selectedSourceIds,
    selectedOpeningId,
    selectedOpeningDigest,
  } = {}) {
    return analyzeCardInternal({
      cardId,
      scopeGameId: null,
      selectedSourceIds,
      selectedOpeningId,
      selectedOpeningDigest,
    });
  }

  return Object.freeze({ analyzeOpening, analyzeCard });
}
