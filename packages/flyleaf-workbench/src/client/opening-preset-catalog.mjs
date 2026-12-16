export const OPENING_KIND_LABELS = Object.freeze({
  narrative: "正式叙事开场",
  cover: "封面 / 展示",
  interview: "建档 / 问询",
  workshop: "开局工坊",
  midstory: "中途 / 续篇场景",
  empty: "空开场",
  unknown: "待判断",
});

export const OPENING_ELIGIBILITY_LABELS = Object.freeze({
  eligible: "可直接新开",
  review: "需要复查",
  ineligible: "不建议直接开始",
  unknown: "资格未知",
});

export const OPENING_STATE_LABELS = Object.freeze({
  none: "无结构化状态",
  initvar: "InitVar 状态",
  "stat-data": "Stat Data 状态",
  "embedded-json": "嵌入 JSON 状态",
  "prose-hint": "文本状态线索",
});

const OPENING_REASON_LABELS = Object.freeze({
  OPENING_KIND_COVER: "更像封面、版本或展示页",
  OPENING_KIND_INTERVIEW: "需要先建档或回答设定问题",
  OPENING_KIND_WORKSHOP: "需要先完成初始化或开局工坊",
  OPENING_KIND_MIDSTORY: "可能是中途、续篇或时间跳跃场景",
  OPENING_POSSIBLE_PRIOR_STORY_SIGNAL: "文本可能依赖此前经历",
  OPENING_STRONG_PRIOR_STORY_SIGNAL: "文本明显依赖前序剧情",
  OPENING_IMPACT_B_BINDING_OR_STATE_CHANGE: "人物、时空或初始状态与主开场不同",
  OPENING_IMPACT_C_WORLDBOOK_SWITCH: "可能需要同步切换世界书条目",
  OPENING_IMPACT_D_MIDSTORY: "不适合无提示地作为干净新局",
  OPENING_STATE_SEED_REQUIRES_REVIEW: "状态种子无法完整解析",
  OPENING_WORLDBOOK_REFERENCE_DISABLED: "开场提及了当前禁用的世界书条目",
  OPENING_NEW_GAME_REVIEW_PRIOR_STORY: "开始前需要确认前序剧情",
  OPENING_NEW_GAME_REVIEW_LOW_CONFIDENCE: "分类或状态证据不足",
  OPENING_NEW_GAME_INELIGIBLE_EMPTY: "开场正文为空",
  OPENING_CLASSIFICATION_LOW_CONFIDENCE: "规则无法可靠判断开场类型",
});

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function openingPresetId(preset, index) {
  return typeof preset?.presetId === "string" && preset.presetId
    ? preset.presetId
    : typeof preset?.openingId === "string" && preset.openingId
      ? preset.openingId
      : "opening-preset-" + index;
}

function legacyPresetFromOpening(opening, index) {
  return {
    presetId: openingPresetId(opening, index),
    label: typeof opening?.label === "string" && opening.label
      ? opening.label
      : "卡内开场 " + (index + 1),
    preview: typeof opening?.preview === "string"
      ? opening.preview
      : typeof opening?.content === "string"
        ? opening.content.slice(0, 320)
        : "",
    kind: "unknown",
    impactLevel: "D",
    newGameEligibility: "unknown",
    requiresUserReview: true,
    confidence: 0,
    reasonCodes: ["OPENING_CLASSIFICATION_LOW_CONFIDENCE"],
    initialBindings: {
      protagonist: {},
      scene: {},
      cast: [],
      relationships: [],
      confidence: 0,
    },
    stateSeed: {
      kind: "none",
      status: "absent",
      confidence: 0,
      values: {},
      valueCount: 0,
      rawDigest: null,
      diagnostics: [],
    },
    worldbookRefs: [],
    dependencyChecks: [],
    implicitRequirements: {
      protagonistAgeHints: [],
      relationshipStageHints: [],
      priorStoryRisk: "unknown",
    },
  };
}

export function openingPresetsFromAnalysis(analysis) {
  const catalogPresets = analysis?.openingCatalog?.presets;
  if (Array.isArray(catalogPresets)) {
    return catalogPresets
      .filter(preset => isPlainObject(preset))
      .map((preset, index) => ({
        ...preset,
        presetId: openingPresetId(preset, index),
      }));
  }
  return Array.isArray(analysis?.openings)
    ? analysis.openings.map(legacyPresetFromOpening)
    : [];
}

export function openingFilterMatches(preset, filterId) {
  if (filterId === "playable") {
    return preset.kind === "narrative"
      && preset.newGameEligibility === "eligible";
  }
  if (filterId === "review") return preset.requiresUserReview === true;
  if (filterId === "entry") {
    return ["cover", "interview", "workshop"].includes(preset.kind);
  }
  if (filterId === "midstory") {
    return preset.kind === "midstory"
      || preset.implicitRequirements?.priorStoryRisk === "strong";
  }
  return true;
}

export function openingCatalogFilters(presets) {
  return [
    { id: "all", label: "全部", count: presets.length },
    {
      id: "playable",
      label: "可新开",
      count: presets.filter(preset =>
        openingFilterMatches(preset, "playable")).length,
    },
    {
      id: "review",
      label: "需复查",
      count: presets.filter(preset =>
        openingFilterMatches(preset, "review")).length,
    },
    {
      id: "entry",
      label: "建档 / 工坊",
      count: presets.filter(preset =>
        openingFilterMatches(preset, "entry")).length,
    },
    {
      id: "midstory",
      label: "中途场景",
      count: presets.filter(preset =>
        openingFilterMatches(preset, "midstory")).length,
    },
  ];
}

export function openingSearchText(preset) {
  const protagonist = preset.initialBindings?.protagonist || {};
  const scene = preset.initialBindings?.scene || {};
  const stateSeed = preset.stateSeed || {};
  return [
    preset.label,
    preset.preview,
    OPENING_KIND_LABELS[preset.kind],
    protagonist.identity,
    protagonist.age,
    scene.location,
    scene.time,
    ...(preset.initialBindings?.cast || []),
    ...(preset.implicitRequirements?.relationshipStageHints || []),
    ...(preset.worldbookRefs || []).map(ref => ref.title),
    ...(preset.worldbookRefs || []).flatMap(ref => ref.matchedKeys || []),
    OPENING_STATE_LABELS[stateSeed.kind] || stateSeed.kind,
    ...Object.entries(stateSeed.values || {})
      .slice(0, 128)
      .flatMap(([path, value]) => [
        path,
        ...(Array.isArray(value)
          ? value.map(item => String(item))
          : [String(value ?? "")]),
      ]),
  ].filter(value => value !== undefined && value !== null)
    .join(" ")
    .toLocaleLowerCase("zh-Hans-CN");
}

export function openingBindingFacts(preset) {
  const protagonist = preset.initialBindings?.protagonist || {};
  const scene = preset.initialBindings?.scene || {};
  const facts = [];
  if (protagonist.identity) facts.push("身份 · " + protagonist.identity);
  if (protagonist.age !== undefined) facts.push("年龄 · " + protagonist.age);
  if (scene.location) facts.push("地点 · " + scene.location);
  if (scene.time) facts.push("时间 · " + scene.time);
  if (preset.initialBindings?.cast?.length) {
    facts.push("在场 · " + preset.initialBindings.cast.slice(0, 3).join("、"));
  }
  if (preset.stateSeed?.valueCount > 0) {
    facts.push("状态 · " + preset.stateSeed.valueCount + " 项");
  }
  return facts.slice(0, 5);
}

export function openingReasonLabels(preset) {
  return [...new Set(preset.reasonCodes || [])]
    .map(code => OPENING_REASON_LABELS[code])
    .filter(Boolean)
    .slice(0, 5);
}
