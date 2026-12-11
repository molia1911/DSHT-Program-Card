import {
  appendNarrativeHistory,
  assertNarrativeHistory,
  formatNarrativeHistoryForPrompt,
} from "../../packages/dsht-program-card/src/services/narrative-loop-contracts.mjs";
import {
  createNarrativeDirector,
} from "../../packages/dsht-program-card/src/services/narrative-director.mjs";

export const JOURNEY_MINIMAL_PROFILE_REF = Object.freeze({
  id: "journey-minimal",
  version: "1.2.0",
});

export const JOURNEY_MINIMAL_MODULE = "journey-minimal-state";
export const JOURNEY_MINIMAL_ENTITY_ID = "journey-player";
export const JOURNEY_WORLDBOOK_TITLES = Object.freeze([
  "Fixture Rules",
  "Fixture Companion",
  "Fixture Story State",
]);

const JOURNEY_STAGES = Object.freeze([
  { id: "opening", label: "原卡开场" },
  { id: "advancing", label: "剧情推进" },
  { id: "turning", label: "情节转折" },
]);

const JOURNEY_ACTIONS = Object.freeze({
  continue: {
    label: "推进当前场景",
    outcome: "当前场景发生的行动推动剧情进入下一小段。",
  },
  ask: {
    label: "主动回应对方",
    outcome: "玩家主动回应对方，关系因此向前试探一步。",
  },
  withdraw: {
    label: "暂缓回应",
    outcome: "玩家暂时收回话题，为彼此留出一段安静的距离。",
  },
});
const JOURNEY_HISTORY_LIMIT = 24;
const JOURNEY_CHOICES_LIMIT = 4;

const JOURNEY_RELATIONSHIP_TRANSITIONS = Object.freeze({
  ask: Object.freeze({
    "未明": "试探",
    "试探": "靠近",
    "靠近": "靠近",
    "退开": "试探",
  }),
  withdraw: Object.freeze({
    "未明": "退开",
    "试探": "退开",
    "靠近": "试探",
    "退开": "退开",
  }),
});

function clone(value) {
  return structuredClone(value);
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function sameProfile(profile) {
  return profile?.id === JOURNEY_MINIMAL_PROFILE_REF.id
    && profile?.version === JOURNEY_MINIMAL_PROFILE_REF.version;
}

function configurationError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function normalizeJourneyHistory(journey) {
  if (Array.isArray(journey.history)) {
    return journey.history.map((entry, index) => ({
      id: entry?.id || `history-${index + 1}`,
      step: entry?.step,
      kind: entry?.kind,
      playerText: entry?.playerText,
      narration: entry?.narration,
      executed: entry?.executed,
      rejected: entry?.rejected,
      usedAi: entry?.usedAi,
    }));
  }
  const history = [];
  const opening = String(journey.narrativeContext?.opening || "").trim();
  if (opening) {
    history.push({
      id: "opening",
      step: 0,
      kind: "opening",
      playerText: "",
      narration: opening.slice(0, 1_200),
      executed: [],
      rejected: [],
      usedAi: false,
    });
  }
  if (journey.lastNarration) {
    history.push({
      id: "legacy-last-narration",
      step: 1,
      kind: journey.lastAction ? "action" : "narration",
      playerText: journey.lastAction
        ? JOURNEY_ACTIONS[journey.lastAction]?.label || ""
        : "",
      narration: journey.lastNarration,
      executed: [],
      rejected: [],
      usedAi: true,
    });
  }
  return history;
}

function normalizeJourneyChoices(value) {
  if (!Array.isArray(value)) return [];
  return value.map((choice, index) => ({
    id: choice?.id || `choice-${index + 1}`,
    kind: choice?.kind,
    label: choice?.label,
    ...(choice?.action === undefined ? {} : { action: choice.action }),
    ...(choice?.text === undefined ? {} : { text: choice.text }),
  }));
}

const OPENING_DEPTHS = new Set(["quick", "standard", "full", "custom"]);
const CONTENT_PREFERENCES = new Set(["general", "adult"]);
const OPENING_MODULE_IDS = new Set([
  "identity",
  "relationship",
  "materials",
  "notes",
]);
const DEFAULT_OPENING_MODULES = Object.freeze({
  quick: ["identity"],
  standard: ["identity", "relationship", "materials"],
  full: ["identity", "relationship", "materials", "notes"],
});

function normalizeOpeningPlan(value) {
  if (value === undefined) {
    return {
      schemaVersion: 1,
      worldSourceId: "target-card",
      worldSourceLabel: "当前人物卡世界",
      configurationDepth: "standard",
      contentPreference: "general",
      modules: [...DEFAULT_OPENING_MODULES.standard],
      playerRole: "",
      companionRelationship: "",
    };
  }
  if (!isPlainObject(value)) return null;
  const configurationDepth = value.configurationDepth ?? "standard";
  const contentPreference = value.contentPreference ?? "general";
  const modules = Array.isArray(value.modules)
    ? [...new Set(value.modules)]
    : [...(DEFAULT_OPENING_MODULES[configurationDepth] || DEFAULT_OPENING_MODULES.standard)];
  return {
    schemaVersion: value.schemaVersion,
    worldSourceId: value.worldSourceId,
    worldSourceLabel: value.worldSourceLabel,
    configurationDepth,
    contentPreference,
    modules,
    playerRole: value.playerRole,
    companionRelationship: value.companionRelationship,
  };
}

function validateOpeningPlan(value) {
  if (value === undefined) return [];
  const normalized = normalizeOpeningPlan(value);
  if (!normalized
    || normalized.schemaVersion !== 1
    || typeof normalized.worldSourceId !== "string"
    || !/^[a-z][a-z0-9._:-]{0,127}$/.test(normalized.worldSourceId)
    || typeof normalized.worldSourceLabel !== "string"
    || normalized.worldSourceLabel.length > 120
    || !OPENING_DEPTHS.has(normalized.configurationDepth)
    || !CONTENT_PREFERENCES.has(normalized.contentPreference)
    || normalized.modules.some(module => !OPENING_MODULE_IDS.has(module))
    || (normalized.configurationDepth !== "custom"
      && normalized.modules.join(",")
        !== DEFAULT_OPENING_MODULES[normalized.configurationDepth].join(","))
    || typeof normalized.playerRole !== "string"
    || normalized.playerRole.length > 120
    || typeof normalized.companionRelationship !== "string"
    || normalized.companionRelationship.length > 120) {
    return ["JOURNEY_MINIMAL_OPENING_PLAN_INVALID"];
  }
  return [];
}

export function validateJourneyMinimalConfiguration({ configuration } = {}) {
  const errors = [];
  if (!sameProfile(configuration?.profile)) {
    return ["JOURNEY_MINIMAL_PROFILE_MISMATCH"];
  }
  const modules = configuration.modules;
  if (!isPlainObject(modules)
    || !Array.isArray(modules.enabled)
    || modules.enabled.length !== 1
    || modules.enabled[0] !== JOURNEY_MINIMAL_MODULE
    || !isPlainObject(modules.data?.[JOURNEY_MINIMAL_MODULE])) {
    errors.push("JOURNEY_MINIMAL_MODULE_INVALID");
  } else {
    const moduleData = modules.data[JOURNEY_MINIMAL_MODULE];
    if (Object.keys(moduleData).some(key =>
      !["openingId", "openingNote"].includes(key))
      || (moduleData.openingId !== undefined
        && (typeof moduleData.openingId !== "string"
          || !/^(primary|alternate-[1-7])$/.test(moduleData.openingId)))
      || (moduleData.openingNote !== undefined
        && (typeof moduleData.openingNote !== "string"
          || moduleData.openingNote.length > 280))) {
      errors.push("JOURNEY_MINIMAL_MODULE_DATA_INVALID");
    }
  }

  const entities = configuration.entities;
  const player = Array.isArray(entities?.instantiate)
    ? entities.instantiate.find(entity => entity.localId === JOURNEY_MINIMAL_ENTITY_ID)
    : null;
  if (!isPlainObject(player)
    || player.kind !== "person"
    || player.schemaVersion !== 1
    || !isPlainObject(player.data)
    || Object.keys(player.data).length !== 1
    || typeof player.data.displayName !== "string"
    || !player.data.displayName.trim()
    || player.data.displayName.length > 80) {
    errors.push("JOURNEY_MINIMAL_PLAYER_INVALID");
  }
  const sources = configuration?.sources ?? [];
  if (!Array.isArray(sources)
    || sources.some(source =>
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
    errors.push("JOURNEY_MINIMAL_SOURCES_INVALID");
  }
  errors.push(...validateOpeningPlan(
    configuration?.initialConditions?.openingPlan,
  ));
  return errors.sort();
}

function receiptFor({ request, resolvedConfiguration, initializedAt }) {
  return {
    schemaVersion: 1,
    phase: "playable",
    openingSessionId: request.openingSessionId,
    target: {
      cardId: resolvedConfiguration.target.cardId,
      cardRevision: resolvedConfiguration.target.cardRevision,
    },
    provider: {
      providerKey: resolvedConfiguration.target.runtime.providerKey,
      gameModeVersion: resolvedConfiguration.target.runtime.gameModeVersion,
      adapterContract: clone(
        resolvedConfiguration.target.runtime.adapterContract,
      ),
    },
    profile: clone(resolvedConfiguration.profile),
    initialization: {
      initializationRequestId: request.initializationRequestId,
      gameModeActionId: request.gameModeActionId,
      resolvedSnapshotId: request.resolvedSnapshotId,
      resolvedRevision: request.resolvedRevision,
      draftId: request.draftId,
      draftRevision: request.draftRevision,
      resolverVersion: request.resolverVersion,
      resolvedDigest: request.resolvedDigest,
    },
    enabledModules: clone(resolvedConfiguration.modules.enabled),
    entityBindings: [{
      localId: JOURNEY_MINIMAL_ENTITY_ID,
      runtimeEntityId: "journey.player",
      kind: "person",
    }],
    initializedAt,
  };
}

function readCommittedRuntimeEntityRegistry({ gameModeState } = {}) {
  if (!isPlainObject(gameModeState)
    || gameModeState.lifecycle?.phase !== "playable"
    || !sameProfile(gameModeState.initializationReceipt?.profile)
    || !isPlainObject(gameModeState.runtime?.entities?.[JOURNEY_MINIMAL_ENTITY_ID])) {
    throw configurationError(
      "JOURNEY_MINIMAL_STATE_INVALID",
      "Committed journey state is incomplete",
    );
  }
  return {
    "journey.player": {
      kind: "person",
      localId: JOURNEY_MINIMAL_ENTITY_ID,
    },
  };
}

function readJourneyMinimalState({ state } = {}) {
  const rawJourney = state?.runtime?.journeyMinimal;
  const openingPlan = normalizeOpeningPlan(rawJourney?.openingPlan);
  const stageIds = new Set(JOURNEY_STAGES.map(stage => stage.label));
  const relationshipStates = Object.keys(
    JOURNEY_RELATIONSHIP_TRANSITIONS.withdraw,
  );
  if (!isPlainObject(rawJourney)
    || !Number.isSafeInteger(rawJourney.day)
    || rawJourney.day < 1
    || !stageIds.has(rawJourney.stage)
    || typeof rawJourney.place !== "string"
    || !rawJourney.place.trim()
    || !relationshipStates.includes(rawJourney.relationship)
    || typeof rawJourney.displayName !== "string"
    || !rawJourney.displayName.trim()
    || typeof rawJourney.openingNote !== "string"
    || typeof rawJourney.lastNarration !== "string"
    || !openingPlan
    || validateOpeningPlan(rawJourney.openingPlan).length
    || (rawJourney.lastAction !== null
      && !Object.hasOwn(JOURNEY_ACTIONS, rawJourney.lastAction))) {
    throw configurationError(
      "JOURNEY_MINIMAL_STATE_INVALID",
      "Committed journey state has an invalid route, relationship, or player state",
    );
  }
  const journey = clone(rawJourney);
  journey.openingPlan = openingPlan;
  journey.step = Number.isSafeInteger(journey.step) ? journey.step : 0;
  journey.history = normalizeJourneyHistory(journey);
  journey.choices = normalizeJourneyChoices(journey.choices);
  let historyValid = true;
  try {
    assertNarrativeHistory(journey.history, {
      maxEntries: JOURNEY_HISTORY_LIMIT,
    });
  } catch {
    historyValid = false;
  }
  if (journey.step < 0
    || !historyValid
    || journey.choices.length > JOURNEY_CHOICES_LIMIT
    || journey.choices.some(choice =>
      !isPlainObject(choice)
      || typeof choice.id !== "string"
      || !choice.id
      || !["action", "chat"].includes(choice.kind)
      || typeof choice.label !== "string"
      || !choice.label.trim()
      || choice.label.length > 60
      || (choice.kind === "action"
        && !Object.hasOwn(JOURNEY_ACTIONS, choice.action))
      || (choice.kind === "chat"
        && (typeof choice.text !== "string"
          || !choice.text.trim()
          || choice.text.length > 280)))) {
    throw configurationError(
      "JOURNEY_MINIMAL_STATE_INVALID",
      "Committed journey history or suggestions are invalid",
    );
  }
  return journey;
}

function projectJourneyMinimalState({ state } = {}) {
  readCommittedRuntimeEntityRegistry({ gameModeState: state });
  const journey = readJourneyMinimalState({ state });
  const {
    narrativeContext,
    ...publicJourney
  } = journey;
  return {
    journeyMinimal: {
      ...clone(publicJourney),
      narrativeSources: Array.isArray(narrativeContext?.worldbook)
        ? narrativeContext.worldbook.map(entry => entry.title)
        : [],
      narrativeIdentity: {
        cardName: narrativeContext?.cardName || "",
        openingLabel: narrativeContext?.openingLabel || "",
        description: narrativeContext?.description || "",
        personality: narrativeContext?.personality || "",
        scenario: narrativeContext?.scenario || "",
      },
      programActions: Object.entries(JOURNEY_ACTIONS).map(([id, action]) => ({
        id,
        label: action.label,
        outcome: action.outcome,
      })),
    },
    entityCount: Object.keys(state.runtime.entities).length,
  };
}

function validateNarrativeContext({
  narrativeContext,
  expectedCardId,
  expectedCardRevision,
  expectedWorldbookTitles = JOURNEY_WORLDBOOK_TITLES,
}) {
  if (!isPlainObject(narrativeContext)
    || narrativeContext.cardId !== expectedCardId
    || narrativeContext.cardRevision !== expectedCardRevision
    || !/^sha256:[a-f0-9]{64}$/.test(narrativeContext.fingerprint)
    || typeof narrativeContext.cardName !== "string"
    || narrativeContext.cardName.length > 200
    || typeof narrativeContext.opening !== "string"
    || !narrativeContext.opening.trim()
    || narrativeContext.opening.length > 5_000
    || typeof narrativeContext.openingId !== "string"
    || !/^(primary|alternate-[1-7])$/.test(narrativeContext.openingId)
    || typeof narrativeContext.openingLabel !== "string"
    || !narrativeContext.openingLabel.trim()
    || narrativeContext.openingLabel.length > 60
    || typeof narrativeContext.description !== "string"
    || narrativeContext.description.length > 1_500
    || typeof narrativeContext.personality !== "string"
    || narrativeContext.personality.length > 1_500
    || typeof narrativeContext.scenario !== "string"
    || narrativeContext.scenario.length > 1_500
    || !Array.isArray(narrativeContext.worldbook)
    || narrativeContext.worldbook.length !== expectedWorldbookTitles.length) {
    throw configurationError(
      "JOURNEY_MINIMAL_NARRATIVE_CONTEXT_INVALID",
      "目标卡资料与初始化时记录的卡片或修订号不一致，请重新关联人物卡后再开始。",
    );
  }
  const titles = narrativeContext.worldbook.map(entry => entry?.title);
  if (titles.some((title, index) => title !== expectedWorldbookTitles[index])
    || narrativeContext.worldbook.some(entry => !isPlainObject(entry)
      || typeof entry.content !== "string"
      || !entry.content.trim()
      || entry.content.length > 2_500)) {
    throw configurationError(
      "JOURNEY_MINIMAL_NARRATIVE_CONTEXT_INVALID",
      "目标卡资料缺少初始化时选择的世界书，或同名条目无法唯一读取，请检查人物卡后再开始。",
    );
  }
}

function journeyMaterialSources(configuration) {
  const sources = configuration?.sources;
  if (!Array.isArray(sources)) return [];
  return sources.map(source => ({
    sourceId: source?.sourceId,
    kind: source?.kind,
    path: source?.path,
    ...(source?.revision === undefined ? {} : { revision: source.revision }),
    ...(source?.payloadDigest === undefined
      ? {}
      : { payloadDigest: source.payloadDigest }),
    entryRefs: Array.isArray(source?.entryRefs)
      ? source.entryRefs.map(entry => ({
          entryId: entry?.entryId,
          ...(entry?.sourceUid === undefined ? {} : { sourceUid: entry.sourceUid }),
          ...(entry?.ref === undefined ? {} : { ref: entry.ref }),
          title: entry?.title,
          ...(entry?.payloadDigest === undefined
            ? {}
            : { payloadDigest: entry.payloadDigest }),
        }))
      : [],
  }));
}

function narrativePromptText(context) {
  if (!isPlainObject(context)) return "未提供目标卡叙事资料。";
  const sections = [];
  if (context.cardName) sections.push("人物卡：" + context.cardName);
  if (context.opening) {
    sections.push("原卡开场：" + context.opening.slice(0, 1_200));
  }
  for (const [label, value] of [
    ["人物描述", context.description],
    ["性格", context.personality],
    ["场景", context.scenario],
  ]) {
    if (value) sections.push(label + "：" + value.slice(0, 700));
  }
  for (const entry of context.worldbook || []) {
    if (entry?.title && entry?.content) {
      sections.push(
        "世界书「" + entry.title + "」：" + entry.content.slice(0, 800),
      );
    }
  }
  return sections.join("\n") || "未提供目标卡叙事资料。";
}

function openingPlanPromptLines(openingPlan) {
  const plan = openingPlan || normalizeOpeningPlan(undefined);
  return [
    "世界来源：" + (plan.worldSourceLabel || "当前人物卡世界"),
    "玩家身份：" + (plan.playerRole || "未单独指定"),
    "与主要人物的关系：" + (plan.companionRelationship || "保持当前卡状态"),
    plan.contentPreference === "adult"
      ? "内容偏好：成人扩展已启用；仍需尊重人物自主意愿、关系条件和目标卡边界。"
      : "内容偏好：基础内容；不要生成成人内容。",
  ];
}

async function generateJourneyChoices({ journey, narrativeDirector, signal }) {
  const actionGuide = Object.entries(JOURNEY_ACTIONS)
    .map(([id, action]) => `- ${id}：${action.label}。${action.outcome}`)
    .join("\n");
  return narrativeDirector.suggestChoices({
    id: "journey-choice-advisor",
    system: [
      "你是互动叙事候选项顾问。",
      "依据目标卡资料、当前状态和最近剧情，给出二到四条下一步建议。",
      "建议必须紧接最近剧情，不能复述固定通用按钮，也不能替玩家决定已经发生的结果。",
      "只输出一个 JSON 对象，不要 Markdown，不要解释。",
      "结构：{\"choices\":[{\"kind\":\"action\",\"label\":\"短句\",\"action\":\"程序动作ID\"},{\"kind\":\"chat\",\"label\":\"短句\",\"text\":\"玩家可说或可做的完整一句\"}]}。",
    ].join("\n"),
    prompt: [
      "目标卡叙事资料：",
      narrativePromptText(journey.narrativeContext),
      "",
      "当前状态：",
      `第 ${journey.day} 天，${journey.stage}，${journey.place}`,
      `关系走向：${journey.relationship}`,
      `玩家称呼：${journey.displayName}`,
      ...openingPlanPromptLines(journey.openingPlan),
      "",
      "最近剧情：",
      formatNarrativeHistoryForPrompt(journey.history),
      "",
      "可绑定的程序动作：",
      actionGuide,
      "",
      "聊天类建议必须给出一句玩家可直接发送的自然语言。程序动作类建议的 label 要结合此刻剧情，而不是照抄程序动作名称。",
    ].join("\n"),
    signal,
    maxChars: 8_000,
    step: journey.step,
    allowedActions: JOURNEY_ACTIONS,
    maxChoices: JOURNEY_CHOICES_LIMIT,
  }).catch(cause => {
    throw configurationError(
      "JOURNEY_MINIMAL_CHOICES_INVALID",
      cause?.message || "候选项 Agent 没有给出可用建议",
    );
  });
}

async function advanceJourneyMinimalState({
  state,
  input,
  signal,
  agent,
  narrativeDirector,
} = {}) {
  signal?.throwIfAborted?.();
  readCommittedRuntimeEntityRegistry({ gameModeState: state });
  const journey = clone(readJourneyMinimalState({ state }));
  const inputKind = input?.kind;
  if (!["journey-minimal-action", "journey-minimal-chat", "journey-minimal-generate-choices"]
    .includes(inputKind)) {
    throw configurationError(
      "JOURNEY_MINIMAL_ACTION_INVALID",
      "Journey action is invalid",
    );
  }
  const director = narrativeDirector
    || (typeof agent === "function"
      ? createNarrativeDirector({ agent })
      : null);
  if (!director) {
    throw configurationError(
      "JOURNEY_MINIMAL_NARRATOR_UNAVAILABLE",
      "Journey actions require the host GameMode agent callback",
    );
  }

  if (inputKind === "journey-minimal-generate-choices") {
    journey.choices = await generateJourneyChoices({
      journey,
      narrativeDirector: director,
      signal,
    });
    signal?.throwIfAborted?.();
    return {
      state: {
        ...clone(state),
        runtime: {
          ...clone(state.runtime),
          journeyMinimal: journey,
        },
      },
      events: [{
        type: "journey.choices-generated",
        count: journey.choices.length,
      }],
    };
  }

  const isProgramAction = inputKind === "journey-minimal-action";
  if (isProgramAction && !Object.hasOwn(JOURNEY_ACTIONS, input.action)) {
    throw configurationError(
      "JOURNEY_MINIMAL_ACTION_INVALID",
      "Journey action is invalid",
    );
  }
  const companionText = typeof input.text === "string"
    ? input.text.trim().slice(0, 2_000)
    : "";
  const action = isProgramAction ? JOURNEY_ACTIONS[input.action] : null;
  if (isProgramAction) {
    if (input.action === "continue") {
      const currentIndex = JOURNEY_STAGES.findIndex(
        stage => stage.label === journey.stage,
      );
      const nextIndex = (currentIndex + 1) % JOURNEY_STAGES.length;
      const nextStage = JOURNEY_STAGES[nextIndex];
      journey.stage = nextStage.label;
      if (nextIndex === 0) journey.day += 1;
    } else {
      journey.relationship =
        JOURNEY_RELATIONSHIP_TRANSITIONS[input.action][journey.relationship];
    }
  } else if (!companionText) {
    throw configurationError(
      "JOURNEY_MINIMAL_ACTION_INVALID",
      "Journey chat input cannot be empty",
    );
  }

  const text = await director.narrate({
    id: "journey-narrator",
    system: [
      "你是互动叙事中的场景叙述者。",
      "程序已经确定本次行动的状态变化。你只能叙述这次变化造成的场景与人物反应，不能改写关系、日期、地点或玩家选择。",
      "目标卡正文与列出的世界书资料是人物、关系和文风的权威来源；不要引入无关设定。",
      "只输出两到四句简洁中文，不要替玩家决定下一步，不要解释规则，不要输出标题或 Markdown。",
    ].join("\n"),
    prompt: [
      "目标卡叙事资料：",
      narrativePromptText(journey.narrativeContext),
      "",
      "当前旅程：",
      "玩家称呼：" + journey.displayName,
      "第 " + journey.day + " 天",
      "阶段：" + journey.stage,
      "地点：" + journey.place,
      "关系走向：" + journey.relationship,
      "玩家注记：" + (journey.openingNote || "无"),
      ...openingPlanPromptLines(journey.openingPlan),
      "",
      "最近剧情：",
      formatNarrativeHistoryForPrompt(journey.history),
      "",
      isProgramAction
        ? "玩家选择：" + action.label
        : "玩家自由行动或对话：" + companionText,
      isProgramAction
        ? "已确定的变化：" + action.outcome
        : "程序状态没有直接变化；只叙述人物、环境和关系氛围对玩家这句话或行动的自然反应。",
      companionText && isProgramAction
        ? "玩家补充：" + companionText
        : "",
      "请叙述变化发生后的这一小段场景。",
    ].join("\n"),
    signal,
    maxChars: 4_000,
  });
  signal?.throwIfAborted?.();
  const nextStep = journey.step + 1;
  const playerText = isProgramAction
    ? [action.label, companionText].filter(Boolean).join("：")
    : companionText;
  journey.lastNarration = text;
  journey.lastAction = isProgramAction ? input.action : null;
  journey.step = nextStep;
  journey.history = appendNarrativeHistory(
    journey.history,
    {
      id: `step-${nextStep}`,
      step: nextStep,
      kind: isProgramAction ? "action" : "chat",
      playerText,
      narration: journey.lastNarration,
      executed: action ? [action.outcome] : [],
      rejected: [],
      usedAi: true,
    },
    { maxEntries: JOURNEY_HISTORY_LIMIT },
  );
  journey.choices = [];
  const event = {
    type: isProgramAction ? "journey.action-applied" : "journey.chat-applied",
    action: isProgramAction ? input.action : null,
    step: nextStep,
    day: journey.day,
    stage: journey.stage,
    relationship: journey.relationship,
  };
  return {
    state: {
      ...clone(state),
      runtime: {
        ...clone(state.runtime),
        journeyMinimal: journey,
      },
    },
    events: [event],
  };
}

export function createJourneyMinimalProfileRegistration({
  clock = Date.now,
  readNarrativeContext,
} = {}) {
  if (typeof clock !== "function") {
    throw new TypeError("Journey profile clock must be a function");
  }
  if (typeof readNarrativeContext !== "function") {
    throw new TypeError("Journey profile requires a trusted narrative context reader");
  }
  return {
    profileRef: { ...JOURNEY_MINIMAL_PROFILE_REF },
    validateConfiguration({ configuration }) {
      return validateJourneyMinimalConfiguration({ configuration });
    },
    async buildRuntimeState({
      gameId,
      currentState,
      request,
      resolvedConfiguration,
      trustedTargetContext,
      signal,
    }) {
      if (!isPlainObject(currentState)
        || currentState.openingSessionId !== request.openingSessionId
        || !sameProfile(resolvedConfiguration?.profile)) {
        throw configurationError(
          "JOURNEY_MINIMAL_BUILD_INPUT_INVALID",
          "Journey Runtime Builder requires the exact Session, Request, and Profile",
        );
      }
      if (typeof trustedTargetContext?.cardId !== "string"
        || !Number.isSafeInteger(trustedTargetContext?.cardRevision)) {
        throw configurationError(
          "JOURNEY_MINIMAL_TARGET_CONTEXT_INVALID",
          "Journey Runtime Builder requires the trusted target card and revision",
        );
      }
      const validation = validateJourneyMinimalConfiguration({
        configuration: resolvedConfiguration,
      });
      if (validation.length) {
        const error = configurationError(
          "JOURNEY_MINIMAL_CONFIGURATION_INVALID",
          "Journey configuration is invalid",
        );
        error.details = validation;
        throw error;
      }
      const moduleData = resolvedConfiguration.modules.data[JOURNEY_MINIMAL_MODULE];
      const openingPlan = normalizeOpeningPlan(
        resolvedConfiguration.initialConditions?.openingPlan,
      );
      const player = resolvedConfiguration.entities.instantiate.find(
        entity => entity.localId === JOURNEY_MINIMAL_ENTITY_ID,
      );
      const materialSources = journeyMaterialSources(resolvedConfiguration);
      const expectedWorldbookTitles = materialSources.length
        ? materialSources.flatMap(source => source.entryRefs.map(entry => entry.title))
        : JOURNEY_WORLDBOOK_TITLES;
      const narrativeContext = await readNarrativeContext({
        gameId,
        expectedCardId: trustedTargetContext.cardId,
        expectedCardRevision: trustedTargetContext.cardRevision,
        entryTitles: materialSources.length ? [] : JOURNEY_WORLDBOOK_TITLES,
        materialSources,
        openingId: moduleData.openingId || "primary",
        signal,
      });
      signal?.throwIfAborted?.();
      validateNarrativeContext({
        narrativeContext,
        expectedCardId: trustedTargetContext.cardId,
        expectedCardRevision: trustedTargetContext.cardRevision,
        expectedWorldbookTitles,
      });
      return {
        state: {
          ...clone(currentState),
          openingSessionId: request.openingSessionId,
          lifecycle: { phase: "playable" },
          initializationReceipt: receiptFor({
            request,
            resolvedConfiguration,
            initializedAt: Math.trunc(clock()),
          }),
          runtime: {
            journeyMinimal: {
              day: 1,
              stage: "原卡开场",
              place: narrativeContext.cardName || "人物卡当前场景",
              relationship: "未明",
              displayName: player.data.displayName,
              openingNote: moduleData.openingNote || "",
              openingPlan: clone(openingPlan),
              narrativeContext: clone(narrativeContext),
              lastAction: null,
              lastNarration: "",
              step: 0,
              history: [{
                id: "opening:" + narrativeContext.openingId,
                step: 0,
                kind: "opening",
                playerText: "",
                narration: narrativeContext.opening.trim().slice(0, 1_200),
                executed: [],
                rejected: [],
                usedAi: false,
              }],
              choices: [],
            },
            entities: {
              [JOURNEY_MINIMAL_ENTITY_ID]: {
                id: "journey.player",
                kind: "person",
                data: { displayName: player.data.displayName },
              },
            },
          },
        },
        runtimeEntityRegistry: {
          "journey.player": {
            kind: "person",
            localId: JOURNEY_MINIMAL_ENTITY_ID,
          },
        },
      };
    },
    readCommittedRuntimeEntityRegistry,
    advancePlayableState: advanceJourneyMinimalState,
    projectPlayableState: projectJourneyMinimalState,
  };
}
