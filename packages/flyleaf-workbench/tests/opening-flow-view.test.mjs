import test from "node:test";
import assert from "node:assert/strict";

import {
  classifyOpeningHandoff,
  installDialogFocusTrap,
  registerOpeningFlowOverlay,
} from "../src/client/opening-flow-view.mjs";

function fakeReact() {
  const components = new WeakMap();
  return {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(initial) {
      const runtime = this._runtime;
      const index = runtime.cursor++;
      if (!Object.hasOwn(runtime.states, index)) runtime.states[index] = initial;
      return [runtime.states[index], next => {
        const value = typeof next === "function" ? next(runtime.states[index]) : next;
        if (Object.is(value, runtime.states[index])) return;
        runtime.states[index] = value;
        runtime.pending = true;
      }];
    },
    useEffect(callback, deps) {
      this._runtime.effectQueue.push({ callback, deps });
    },
    async render(component, props) {
      let runtime = components.get(component);
      if (!runtime) {
        runtime = {
          states: [],
          deps: [],
          cleanups: [],
          effectQueue: [],
          cursor: 0,
          pending: true,
        };
        components.set(component, runtime);
      }
      this._runtime = runtime;
      let result = null;
      for (let renderCount = 0;
        (runtime.pending || renderCount === 0) && renderCount < 16;
        renderCount += 1) {
        runtime.pending = false;
        runtime.cursor = 0;
        runtime.effectQueue = [];
        result = component(props);
        const nextCleanups = [];
        for (let index = 0; index < runtime.effectQueue.length; index += 1) {
          const effect = runtime.effectQueue[index];
          const previous = runtime.deps[index];
          const changed = !previous
            || !effect.deps
            || previous.length !== effect.deps.length
            || effect.deps.some((value, depIndex) => !Object.is(value, previous[depIndex]));
          if (!changed) {
            nextCleanups[index] = runtime.cleanups[index];
            continue;
          }
          runtime.deps[index] = effect.deps ? [...effect.deps] : undefined;
          nextCleanups[index] = effect.callback();
        }
        runtime.cleanups = nextCleanups;
        await new Promise(resolve => setImmediate(resolve));
      }
      return result;
    },
  };
}

function findElement(node, predicate) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  if (predicate(node)) return node;
  for (const child of node.children || []) {
    const found = findElement(child, predicate);
    if (found) return found;
  }
  return null;
}

function allElements(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) allElements(child, predicate, found);
    return found;
  }
  if (!node || typeof node !== "object") return found;
  if (predicate(node)) found.push(node);
  for (const child of node.children || []) allElements(child, predicate, found);
  return found;
}

function textContent(node) {
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (!node || typeof node !== "object") return "";
  return (node.children || []).map(textContent).join("");
}

function entryResult({
  decision = null,
  stale = false,
  sandboxAvailable = false,
  resumeOpeningPresetRef,
  resumeOpeningPresetId,
  runtimeState = "none",
} = {}) {
  return {
    gameId: "game-1",
    cardId: "cards/a",
    linked: true,
    supported: true,
    analysisAvailable: true,
    decision,
    decisionStale: stale,
    entryVisible: decision?.status !== "native-opt-out",
    entryState: decision === null ? "choose" : "resume",
    runtimeState,
    ...(resumeOpeningPresetRef === undefined
      ? {}
      : { resumeOpeningPresetRef }),
    ...(resumeOpeningPresetId === undefined
      ? {}
      : { resumeOpeningPresetId }),
    modeOptions: [
      { mode: "native", label: "使用宿主原生开局", available: true, reason: null },
      { mode: "scene", label: "使用场景开局", available: true, reason: null },
      {
        mode: "sandbox",
        label: "使用沙盘开局",
        available: sandboxAvailable,
        reason: sandboxAvailable ? null : "沙盘配置尚未接通。",
      },
    ],
  };
}

function extractionEvidence(label, excerpt, field = "scenario") {
  return {
    kind: "card-field",
    field,
    label,
    excerpt,
    digest: "sha256:" + "e".repeat(64),
  };
}

function extractionCandidate(slotId, value, origin = "card", confidence = 0.84) {
  const evidence = extractionEvidence(
    "卡内场景",
    typeof value === "string" ? value : "本地字段证据",
  );
  const valueToken = JSON.stringify(value)
    .replace(/[^a-z0-9]+/gi, "-")
    .slice(0, 24);
  return {
    candidateId: "candidate:" + slotId.replace(/\W/g, "-")
      + ":" + valueToken,
    value,
    origin,
    ruleId: slotId + ".test",
    confidence,
    evidenceRefs: [evidence],
  };
}

function extractionField({
  slotId,
  label,
  required = false,
  status = "missing",
  requiresAi = false,
  origin = "derived",
  value = null,
  valueOrigin = "card",
  confidence = 0.8,
}) {
  const candidates = status === "ready"
    ? [extractionCandidate(slotId, value, valueOrigin, confidence)]
    : [];
  return {
    slotId,
    label,
    required,
    valueCandidates: candidates,
    evidenceRefs: candidates.length
      ? candidates[0].evidenceRefs
      : [extractionEvidence("卡内场景", label + " 的本地证据")],
    origin,
    ruleId: slotId + ".test",
    confidence: candidates.length ? confidence : 0,
    status,
    requiresAi,
  };
}

function extractionResult() {
  const fields = [
    extractionField({
      slotId: "protagonist.displayName",
      label: "玩家称呼",
      required: true,
    }),
    extractionField({
      slotId: "protagonist.identity",
      label: "玩家身份",
      status: "ready",
      origin: "card",
      value: "旅店老板",
    }),
    extractionField({
      slotId: "scene.location",
      label: "开场地点",
      required: true,
      status: "ready",
      origin: "worldbook",
      value: "海边旅店",
      valueOrigin: "worldbook",
    }),
    extractionField({
      slotId: "scene.time",
      label: "开场时间",
      origin: "card",
      requiresAi: true,
    }),
    extractionField({
      slotId: "scene.situation",
      label: "开场情境",
      required: true,
      status: "ready",
      origin: "card",
      value: "旅店刚刚开门，旧友即将到来。",
      confidence: 0.9,
    }),
    extractionField({
      slotId: "cast.present",
      label: "开场在场人物",
      status: "ready",
      origin: "worldbook",
      value: ["旧友"],
      valueOrigin: "worldbook",
      confidence: 0.68,
    }),
    extractionField({
      slotId: "relationships",
      label: "初始关系",
      status: "ready",
      origin: "worldbook",
      value: [{
        person: "旧友",
        relation: "旧友与玩家久别重逢",
      }],
      valueOrigin: "worldbook",
      confidence: 0.55,
    }),
    extractionField({
      slotId: "opening.text",
      label: "开场文本",
      required: true,
      status: "ready",
      origin: "card",
      value: {
        openingId: "opening-1",
        source: "first_mes",
        label: "卡内主开场",
        preview: "清晨，旅店刚刚开门。",
      },
      confidence: 0.9,
    }),
    extractionField({
      slotId: "engine.programVariables",
      label: "程序变量",
      status: "unsupported",
      origin: "derived",
    }),
  ];
  return {
    schemaVersion: 1,
    extractionId: "extraction:1",
    analysisId: "analysis:1",
    sourceDigest: "sha256:" + "f".repeat(64),
    fields,
    coverage: {
      readySlots: fields.filter(field => field.status === "ready")
        .map(field => field.slotId),
      ambiguousSlots: fields.filter(field => field.status === "ambiguous")
        .map(field => field.slotId),
      missingSlots: fields.filter(field => field.status === "missing")
        .map(field => field.slotId),
      unsupportedSlots: fields.filter(field => field.status === "unsupported")
        .map(field => field.slotId),
    },
    aiRequestPlan: {
      neededSlotIds: ["scene.time"],
      estimatedInputChars: 96,
      inputDigest: "sha256:" + "d".repeat(64),
    },
    diagnostics: [{
      code: "OPENING_EXTRACTION_REQUIRED_MISSING",
      level: "warning",
      slotId: "protagonist.displayName",
      message: "玩家称呼需要手动填写。",
    }],
  };
}

function flowOpeningPreset(overrides = {}) {
  return {
    presetId: "preset-narrative",
    contentDigest: "sha256:" + "b".repeat(64),
    presetDigest: "sha256:" + "e".repeat(64),
    label: "雨夜初遇",
    preview: "雨夜，你走进旧巷尽头的旅店。",
    kind: "narrative",
    impactLevel: "A",
    newGameEligibility: "eligible",
    requiresUserReview: false,
    confidence: 0.82,
    reasonCodes: ["OPENING_KIND_NARRATIVE"],
    initialBindings: {
      protagonist: {
        identity: "旅店老板",
        age: 25,
      },
      scene: {
        location: "旧巷旅店",
        time: "雨夜",
      },
      cast: ["旧友"],
      relationships: [],
      confidence: 0.68,
    },
    stateSeed: {
      kind: "initvar",
      status: "explicit",
      confidence: 0.9,
      values: {
        "世界.时间": "2027-09-01",
      },
      valueCount: 1,
      rawDigest: "sha256:" + "c".repeat(64),
      diagnostics: [],
    },
    worldbookRefs: [{
      sourceId: "source:a",
      entryId: "entry:1",
      title: "地点·旧巷旅店",
      enabled: true,
      matchedKeys: ["旧巷", "旅店"],
      constant: false,
    }],
    dependencyChecks: [],
    implicitRequirements: {
      protagonistAgeHints: [25],
      relationshipStageHints: ["重逢"],
      priorStoryRisk: "none",
    },
    ...overrides,
  };
}

function analysisResult() {
  const openingCatalog = {
    schemaVersion: 1,
    catalogId: "opening-catalog:1",
    cardId: "cards/a",
    cardRevision: 2,
    ruleVersion: "opening-preset-rules-v1",
    presetCount: 3,
    sourceCount: 3,
    truncated: false,
    presets: [
      flowOpeningPreset(),
      flowOpeningPreset({
        presetId: "preset-interview",
        label: "开始前确认角色",
        preview: "请选择你的身份，并填写年龄、偏好和排除项。",
        kind: "interview",
        impactLevel: "B",
        newGameEligibility: "review",
        requiresUserReview: true,
        confidence: 0.8,
        reasonCodes: [
          "OPENING_KIND_INTERVIEW",
          "OPENING_NEW_GAME_REQUIRES_REVIEW",
        ],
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
      }),
      flowOpeningPreset({
        presetId: "preset-midstory",
        label: "多年以后",
        preview: "多年后，你再次回到旧巷，旅店已经换了主人。",
        kind: "midstory",
        impactLevel: "D",
        newGameEligibility: "review",
        requiresUserReview: true,
        confidence: 0.68,
        reasonCodes: [
          "OPENING_KIND_MIDSTORY",
          "OPENING_STRONG_PRIOR_STORY_SIGNAL",
          "OPENING_IMPACT_D_MIDSTORY",
        ],
        implicitRequirements: {
          protagonistAgeHints: [35],
          relationshipStageHints: ["重新相遇"],
          priorStoryRisk: "strong",
        },
      }),
    ],
    diagnostics: [],
    digest: "sha256:" + "d".repeat(64),
  };
  return {
    schemaVersion: 1,
    analysisId: "analysis:1",
    gameId: "game-1",
    card: {
      cardId: "cards/a",
      name: "测试卡",
      revision: 2,
      tags: ["现代"],
    },
    openings: [{
      openingId: "opening-1",
      label: "卡内主开场",
      content: "清晨，旅店刚刚开门。",
      preview: "清晨，旅店刚刚开门。",
      digest: "sha256:" + "b".repeat(64),
    }],
    openingCatalog,
    selectedOpening: {
      ...openingCatalog.presets[0],
      openingId: openingCatalog.presets[0].presetId,
      usableForFacts: true,
    },
    styleProfile: {
      worldBases: [{
        id: "realistic",
        label: "现实 / 当代",
        confidence: 0.72,
        matched: ["小镇", "旅店"],
        evidence: [{
          sourceId: "source:a",
          entryId: "entry:1",
          title: "地点·旅店",
          matched: ["旅店"],
        }],
      }],
      traits: [{
        id: "closed-place",
        label: "封闭地理",
        confidence: 0.4,
        matched: ["小镇"],
      }],
      tone: [{
        id: "slice-of-life",
        label: "生活流",
        confidence: 0.45,
        matched: ["日常"],
      }],
      playFocus: [{
        id: "social",
        label: "社交 / 关系",
        confidence: 0.48,
        matched: ["关系"],
      }],
      summary: "检测到现实/当代的生活流气质。",
      evidenceRefs: [],
      confidence: 0.72,
    },
    sourceScope: {
      availableSources: [{
        sourceId: "source:a",
        kind: "card",
        name: "当前卡世界书",
        currentCardEmbedded: true,
        entryCount: 3,
      }],
      selectedSources: [{
        sourceId: "source:a",
        kind: "card",
        name: "当前卡世界书",
        currentCardEmbedded: true,
        entryCount: 3,
      }],
      selectedEntries: [{
        sourceId: "source:a",
        sourceName: "当前卡世界书",
        entryId: "entry:1",
        title: "地点·旅店",
        digest: "sha256:entry",
        excerpt: "海边旅店。",
        matched: ["旅店"],
      }],
      coverage: "enough",
      scopeReason: "只读取相关来源。",
    },
    capabilityHypothesis: {
      engine: {
        targetKind: "dshcard-game-mode",
        initialization: "partial",
        extensionVariables: "unsupported",
        reason: "目标引擎尚未证明扩展变量。",
      },
      scene: {
        status: "available",
        supportedSlots: ["protagonist.displayName"],
        reason: "可以使用场景起始包。",
      },
      sandbox: {
        status: "unsupported",
        supportedSlots: [],
        reason: "尚未接通。",
      },
    },
    slotCandidates: [{
      slotId: "scene.location",
      label: "开场地点",
      valueSummary: "地点·旅店",
      status: "ready",
    }, {
      slotId: "protagonist.displayName",
      label: "玩家称呼",
      valueSummary: "等待玩家填写",
      status: "needs-choice",
    }],
    diagnostics: [{
      code: "INFO",
      level: "info",
      message: "风格是提示，不是准入条件。",
    }],
    extraction: extractionResult(),
  };
}

function boundOpeningFromAnalysis(analysis = analysisResult()) {
  const selected = analysis.selectedOpening;
  return {
    openingId: selected.presetId,
    label: selected.label,
    content: selected.content || selected.preview,
    contentDigest: selected.contentDigest,
    presetDigest: selected.presetDigest,
  };
}

function emptyDraftValues() {
  return {
    protagonist: { displayName: "", identity: "" },
    scene: { location: "", time: "", situation: "" },
    cast: { present: [] },
    relationships: [],
  };
}

function sceneContext(
  values = emptyDraftValues(),
  revision = null,
  programDefaults = null,
) {
  return {
    schemaVersion: 1,
    gameId: "game-1",
    analysisId: "analysis:1",
    sourceDigest: "sha256:" + "a".repeat(64),
    card: analysisResult().card,
    selectedOpening: analysisResult().selectedOpening,
    selectedSources: analysisResult().sourceScope.selectedSources,
    slotCandidates: analysisResult().slotCandidates,
    capabilityHypothesis: analysisResult().capabilityHypothesis,
    staleReason: null,
    ...(programDefaults === null ? {} : { programDefaults }),
    draft: revision === null
      ? null
      : {
          schemaVersion: 1,
          draftId: "scene-draft:1",
          revision,
          values,
        },
  };
}

function startingPackageCapability(status = "available") {
  const target = {
    cardId: "cards/a",
    cardRevision: 2,
    engineFamily: "tavern:program-card",
    engineVersion: "1.0.0",
    gameMode: "life-sim",
    variableSchemaId: "dafeiyu.variables",
    variableSchemaVersion: "1.0.0",
    adapterId: "dafeiyu-adapter",
    adapterVersion: "1.0.0",
    capabilityDigest: "sha256:" + "7".repeat(64),
  };
  const selected = status === "available"
    ? {
        adapterId: "dafeiyu-adapter",
        adapterVersion: "1.0.0",
        engineFamily: "tavern:program-card",
        engineVersion: "1.0.0",
        gameMode: "life-sim",
        variableSchemaId: "dafeiyu.variables",
        variableSchemaVersion: "1.0.0",
        capabilityDigest: "sha256:" + "7".repeat(64),
        target,
        modules: [{
          moduleId: "party",
          moduleVersion: "1.0.0",
          required: true,
          targetKind: "extension",
          fields: [{
            path: "members",
            type: "array",
            required: true,
            maxItems: 12,
          }, {
            path: "note",
            type: "string",
            required: false,
            maxLength: 120,
          }],
          readbackFields: ["members"],
        }, {
          moduleId: "inventory",
          moduleVersion: "1.0.0",
          required: false,
          targetKind: "extension",
          fields: [{
            path: "money",
            type: "integer",
            required: true,
            minimum: 0,
          }],
          readbackFields: ["money"],
        }],
      }
    : null;
  return {
    schemaVersion: 1,
    status,
    reason: status === "available"
      ? null
      : status === "ambiguous"
        ? "多个目标适配器支持当前卡；不会按注册顺序猜测。"
        : status === "core-only"
          ? "当前卡没有已注册的目标变量 Schema。"
          : "当前目标能力不可用。",
    selected,
    candidates: status === "ambiguous"
      ? [structuredClone(selected), structuredClone(selected)]
      : selected
        ? [structuredClone(selected)]
        : [],
    staleReason: null,
  };
}

function startingPackageDraft({
  values = emptyDraftValues(),
  revision = 1,
  modules = [],
  capability = startingPackageCapability(),
} = {}) {
  return {
    schemaVersion: 2,
    draftId: "starting-package:test",
    revision,
    mode: "sandbox",
    target: capability.selected?.target || null,
    core: structuredClone(values),
    modules: structuredClone(modules),
    provenance: {
      analysisId: "analysis:1",
      sourceDigest: "sha256:" + "a".repeat(64),
      sourceRefs: [],
      entryRefs: [],
      fields: {},
    },
    validation: {
      missing: [],
      ambiguous: [],
      conflicts: [],
      unsupported: [],
    },
    savedAt: 100,
  };
}

function startingPackageContext({
  draft = null,
  capabilityStatus = "available",
} = {}) {
  return {
    schemaVersion: 2,
    gameId: "game-1",
    analysisId: "analysis:1",
    sourceDigest: "sha256:" + "a".repeat(64),
    card: analysisResult().card,
    source: draft ? "v2" : "empty",
    selectedOpening: analysisResult().selectedOpening,
    draft,
    staleReason: null,
    capabilities: startingPackageCapability(capabilityStatus),
  };
}

function openingContext(
  sceneDraft,
  draft = null,
  boundOpening = boundOpeningFromAnalysis(),
) {
  return {
    schemaVersion: 1,
    gameId: "game-1",
    analysisId: "analysis:1",
    sourceDigest: "sha256:" + "c".repeat(64),
    card: analysisResult().card,
    selectedOpening: analysisResult().selectedOpening,
    sceneDraft,
    boundOpening,
    draft,
    staleReason: null,
  };
}

function aiCandidateSet(revision = 1, candidateStatus = "pending") {
  return {
    schemaVersion: 1,
    revision,
    candidateSetId: "ai-candidates:test",
    requestId: "ai-request:test",
    inputDigest: "sha256:" + "1".repeat(64),
    promptVersion: "opening-ai-residual-v3",
    analysisId: "analysis:1",
    cardId: "cards/a",
    cardRevision: 2,
    sceneDraftRevision: 1,
    extractionDigest: "sha256:" + "d".repeat(64),
    generatedAt: 100,
    updatedAt: 100,
    candidates: [{
      candidateId: "ai-candidate:time",
      kind: "slot",
      targetSlotId: "scene.time",
      value: "清晨",
      sourceRefs: [{
        refId: "evidence:test",
        kind: "card-field",
        label: "卡内场景",
        excerpt: "清晨，旅店刚刚开门。",
      }],
      confidence: 0.88,
      rationale: "开场文本明确给出了时间。",
      warnings: [],
      status: candidateStatus,
    }],
  };
}

function aiContext(candidateSet = null) {
  return {
    schemaVersion: 1,
    gameId: "game-1",
    analysisId: "analysis:1",
    sourceDigest: "sha256:" + "a".repeat(64),
    card: analysisResult().card,
    sceneDraftRevision: 1,
    candidateSet,
    staleReason: null,
    cached: false,
    noResidualReason: null,
    limits: {
      inputChars: 6000,
      outputChars: 3000,
      slots: 8,
      candidates: 12,
      candidatesPerSlot: 3,
      promptVersion: "opening-ai-residual-v3",
      concurrency: 1,
      automaticRetry: false,
    },
  };
}

function reviewContext(sceneDraft, openingDraft, frozenOpening = null) {
  return {
    schemaVersion: 1,
    gameId: "game-1",
    analysisId: "analysis:1",
    sourceDigest: "sha256:" + "a".repeat(64),
    card: analysisResult().card,
    sceneDraft: sceneDraft
      ? {
          draftId: "scene-draft:1",
          revision: sceneDraft.revision,
          values: sceneDraft.values,
          origins: {},
          sourceRefs: [],
          entryRefs: [],
          staleReason: null,
        }
      : null,
    openingDraft,
    aiCandidateSet: null,
    aiStaleReason: null,
    openingReview: {
      schemaVersion: 1,
      reviewId: "opening-review:test",
      reviewedAt: 100,
      canFreeze: Boolean(sceneDraft && openingDraft),
      summary: sceneDraft && openingDraft
        ? "技术检查通过，可以冻结。"
        : "还有 1 个技术问题需要修复。",
      technical: sceneDraft && openingDraft
        ? []
        : [{
            code: "OPENING_REVIEW_DRAFT_REQUIRED",
            title: "草稿尚未保存",
            message: "请先保存起始包和开场白。",
            page: "scene",
          }],
      narrative: [{
        code: "OPENING_NARRATIVE_ENGINE_UNPROVEN",
        title: "目标引擎尚未证明",
        message: "冻结不启动引擎。",
        page: "review",
      }],
      info: [],
    },
    frozenOpening,
    frozenStaleReason: null,
    openingHandoff: null,
    openingHandoffStaleReason: null,
    limits: aiContext().limits,
  };
}

function handoffContext(frozenOpening, status = "unavailable", receipt = null) {
  return {
    schemaVersion: 1,
    gameId: "game-1",
    analysisId: "analysis:1",
    frozenOpening,
    frozenStaleReason: null,
    receipt,
    receiptStaleReason: null,
    status,
    reason: status === "unavailable"
      ? "没有显式引擎适配器，不会伪造 Receipt。"
      : null,
    adapter: null,
    availableAdapters: [],
  };
}

function frozenOpeningResult(overrides = {}) {
  return {
    frozenOpeningId: "frozen-opening:test",
    frozenRevision: 1,
    snapshotDigest: "sha256:" + "9".repeat(64),
    usedCandidateIds: [],
    frozenAt: 100,
    ...overrides,
  };
}

function hostHandoffReceipt(
  frozenOpening = frozenOpeningResult(),
  overrides = {},
) {
  return {
    schemaVersion: 1,
    receiptId: "opening-handoff:host-resume",
    gameId: "game-1",
    handoffRevision: 1,
    status: "consumed",
    frozenOpeningId: frozenOpening.frozenOpeningId,
    frozenRevision: frozenOpening.frozenRevision,
    snapshotDigest: frozenOpening.snapshotDigest,
    analysisId: "analysis:1",
    card: structuredClone(analysisResult().card),
    adapter: {
      adapterId: "tavern.game-mode-handoff",
      version: "1.0.0",
    },
    engine: {
      providerKey: "third-party:life-sim",
      gameMode: "life-sim",
      version: "2",
    },
    appliedSlotIds: [
      "protagonist.displayName",
      "scene.location",
      "scene.situation",
    ],
    unsupportedFields: [],
    readback: {
      snapshotDigest: frozenOpening.snapshotDigest,
      stateDigest: "sha256:" + "3".repeat(64),
      hostProof: {
        protocol: "tavern-game-mode-handoff@1",
        gameModeKey: "third-party:life-sim",
        revision: 1,
        currentRevision: 2,
        contractVersion: 1,
      },
    },
    createdAt: 100,
    ...overrides,
  };
}

function runtimeSessionResult(overrides = {}) {
  return {
    schemaVersion: 1,
    gameId: "game-1",
    available: true,
    revision: 1,
    release: {
      releaseId: "release:1",
      releaseVersion: "0.1.0",
      releaseDigest: "sha256:" + "1".repeat(64),
    },
    frozenOpening: {
      frozenOpeningId: "frozen-opening:test",
      frozenRevision: 1,
      snapshotDigest: "sha256:" + "9".repeat(64),
    },
    scene: {
      protagonist: {
        displayName: "林",
        identity: "旅人",
      },
      scene: {
        location: "海边旅店",
        time: "清晨",
        situation: "旅店刚刚开门。",
      },
      cast: ["旧友"],
      relationships: [{
        person: "旧友",
        relation: "久别重逢",
      }],
    },
    openingText: "清晨，旅店刚刚开门。",
    variables: {
      scene: {
        turn: 0,
        lastAction: "",
      },
    },
    turns: [],
    allowedActions: ["观察环境", "与人交谈"],
    minimumRules: ["保持已冻结的场景事实"],
    stateDigest: "sha256:" + "2".repeat(64),
    updatedAt: 100,
    ...overrides,
  };
}

function createHarness({
  decision = null,
  analysis = analysisResult(),
  sceneDraft = null,
  programDefaults = null,
  openingDraft = null,
  openingBoundOpening,
  sandboxAvailable = false,
  startingPackage = null,
  startingPackageCapabilityStatus = "available",
  resumeOpeningPresetRef,
  resumeOpeningPresetId,
  runtimeSession = null,
  sceneRuntimeHandoff = false,
  thirdPartyHandoff = false,
  hostHandoffAvailable = false,
  runtimeReadSequence = [],
  entryRuntimeState = "none",
  frozenOpening = null,
  handoffReceipt = null,
  analysisError = null,
} = {}) {
  const calls = [];
  const React = fakeReact();
  let currentDecision = decision === null ? null : structuredClone(decision);
  let currentAnalysis = structuredClone(analysis);
  let currentAnalysisError = analysisError;
  let currentSceneDraft = sceneDraft === null
    ? null
    : structuredClone(sceneDraft);
  let currentOpeningDraft = openingDraft === null
    ? null
    : structuredClone(openingDraft);
  let currentStartingPackage = startingPackage === null
    ? null
    : structuredClone(startingPackage);
  let currentAiCandidateSet = null;
  let currentFrozenOpening = frozenOpening === null
    ? null
    : structuredClone(frozenOpening);
  let currentHandoffReceipt = handoffReceipt === null
    ? null
    : structuredClone(handoffReceipt);
  let currentRuntimeSession = runtimeSession === null
    ? null
    : structuredClone(runtimeSession);
  let currentRuntimeReadSequence = structuredClone(runtimeReadSequence);
  let decisionChanges = 0;
  let closed = 0;
  let descriptor;
  const tavernUi = {
    async callHost(name, args) {
      calls.push({ name, args });
      if (args.op === "openingEntry") {
        return entryResult({
          decision: currentDecision,
          sandboxAvailable,
          resumeOpeningPresetRef,
          resumeOpeningPresetId,
          runtimeState: entryRuntimeState,
        });
      }
      if (args.op === "selectOpeningMode") {
        currentDecision = {
          schemaVersion: 1,
          mode: args.mode,
          status: args.mode === "native" ? "native-opt-out" : "draft",
          cardId: "cards/a",
          cardRevision: 2,
        };
        return entryResult({
          decision: currentDecision,
          runtimeState: entryRuntimeState,
        });
      }
      if (args.op === "analyzeOpening") {
        if (currentAnalysisError) {
          throw new Error(currentAnalysisError);
        }
        currentAnalysis = structuredClone(analysis);
        if (typeof args.selectedOpeningId === "string") {
          const preset = currentAnalysis.openingCatalog?.presets?.find(item =>
            item.presetId === args.selectedOpeningId);
          if (preset) {
            currentAnalysis.selectedOpening = {
              ...structuredClone(preset),
              openingId: preset.presetId,
              usableForFacts: ["narrative", "midstory"].includes(preset.kind),
            };
          }
        }
        return structuredClone(currentAnalysis);
      }
      if (args.op === "readSceneDraft") {
        return currentSceneDraft === null
          ? sceneContext(emptyDraftValues(), null, programDefaults)
          : sceneContext(
              currentSceneDraft.values,
              currentSceneDraft.revision,
              programDefaults,
            );
      }
      if (args.op === "saveSceneDraft") {
        const revision = (args.expectedRevision ?? 0) + 1;
        currentSceneDraft = {
          draftId: "scene-draft:1",
          revision,
          values: structuredClone(args.values),
        };
        return sceneContext(currentSceneDraft.values, revision, programDefaults);
      }
      if (args.op === "readStartingPackageDraft") {
        return startingPackageContext({
          draft: currentStartingPackage,
          capabilityStatus: startingPackageCapabilityStatus,
        });
      }
      if (args.op === "readStartingPackageTargets") {
        return {
          schemaVersion: 1,
          gameId: "game-1",
          analysisId: "analysis:1",
          card: analysisResult().card,
          capabilities: startingPackageCapability(
            startingPackageCapabilityStatus,
          ),
        };
      }
      if (args.op === "saveStartingPackageDraft") {
        const revision = (args.expectedRevision ?? 0) + 1;
        const capability = startingPackageCapability(
          startingPackageCapabilityStatus,
        );
        currentStartingPackage = startingPackageDraft({
          values: args.core,
          revision,
          modules: args.modules,
          capability,
        });
        return startingPackageContext({
          draft: currentStartingPackage,
          capabilityStatus: startingPackageCapabilityStatus,
        });
      }
      if (args.op === "readOpeningDraft") {
        const openingBase = currentSceneDraft || (currentStartingPackage
          ? {
              draftId: currentStartingPackage.draftId,
              revision: currentStartingPackage.revision,
              values: currentStartingPackage.core,
            }
          : null);
        return openingContext(
          openingBase,
          currentOpeningDraft,
          openingBoundOpening === undefined
            ? boundOpeningFromAnalysis(currentAnalysis)
            : openingBoundOpening === null
              ? null
              : structuredClone(openingBoundOpening),
        );
      }
      if (args.op === "saveOpeningDraft") {
        const openingBase = currentSceneDraft || (currentStartingPackage
          ? {
              draftId: currentStartingPackage.draftId,
              revision: currentStartingPackage.revision,
              values: currentStartingPackage.core,
            }
          : null);
        const revision = (args.expectedRevision ?? 0) + 1;
        currentOpeningDraft = {
          revision,
          mode: args.values.mode,
          sourceOpeningId: args.values.sourceOpeningId,
          content: args.values.content,
          sceneDraftRef: {
            draftId: openingBase.draftId,
            revision: openingBase.revision,
          },
        };
        return openingContext(
          openingBase,
          currentOpeningDraft,
          openingBoundOpening === undefined
            ? boundOpeningFromAnalysis(currentAnalysis)
            : openingBoundOpening === null
              ? null
              : structuredClone(openingBoundOpening),
        );
      }
      if (args.op === "readResidualCandidates") {
        return aiContext(currentAiCandidateSet);
      }
      if (args.op === "generateResidualCandidates") {
        currentAiCandidateSet = aiCandidateSet(1);
        return {
          ...aiContext(currentAiCandidateSet),
          cached: false,
        };
      }
      if (args.op === "cancelResidualCandidates") {
        return { cancelled: false };
      }
      if (args.op === "updateResidualCandidate") {
        assert.ok(currentAiCandidateSet);
        currentAiCandidateSet = structuredClone(currentAiCandidateSet);
        currentAiCandidateSet.revision += 1;
        const candidate = currentAiCandidateSet.candidates.find(
          item => item.candidateId === args.candidateId,
        );
        assert.ok(candidate);
        candidate.status = args.status;
        return aiContext(currentAiCandidateSet);
      }
      if (args.op === "readOpeningReview") {
        return reviewContext(
          currentSceneDraft,
          currentOpeningDraft,
          currentFrozenOpening,
        );
      }
      if (args.op === "freezeOpeningSetup") {
        assert.ok(currentSceneDraft && currentOpeningDraft);
        currentFrozenOpening = {
          frozenOpeningId: "frozen-opening:test",
          frozenRevision: (currentFrozenOpening?.frozenRevision ?? 0) + 1,
          snapshotDigest: "sha256:" + "9".repeat(64),
          usedCandidateIds: [],
          frozenAt: 100,
        };
        return reviewContext(
          currentSceneDraft,
          currentOpeningDraft,
          currentFrozenOpening,
        );
      }
      if (args.op === "readOpeningHandoff") {
        const hasReadyHandoff = thirdPartyHandoff
          || sceneRuntimeHandoff
          || currentHandoffReceipt !== null;
        const context = handoffContext(
          currentFrozenOpening,
          currentHandoffReceipt
            ? "consumed"
            : hasReadyHandoff && currentFrozenOpening
              ? "ready"
              : "unavailable",
          currentHandoffReceipt,
        );
        context.hostHandoffAvailable = hostHandoffAvailable;
        if (hasReadyHandoff) {
          const adapter = thirdPartyHandoff
            ? { adapterId: "tavern.game-mode-handoff", version: "1.0.0" }
            : { adapterId: "flyleaf.scene-runtime", version: "1.0.0" };
          context.adapter = currentHandoffReceipt
            ? adapter
            : currentFrozenOpening
              ? adapter
              : null;
          context.availableAdapters = [adapter];
        }
        return context;
      }
      if (args.op === "handoffOpeningSetup") {
        if (sceneRuntimeHandoff || thirdPartyHandoff) {
          assert.ok(currentFrozenOpening);
          const thirdParty = thirdPartyHandoff;
          const adapter = thirdParty
            ? {
                adapterId: "tavern.game-mode-handoff",
                version: "1.0.0",
              }
            : {
                adapterId: "flyleaf.scene-runtime",
                version: "1.0.0",
              };
          const engine = thirdParty
            ? {
                providerKey: "third-party:life-sim",
                gameMode: "life-sim",
                version: "2",
              }
            : {
                providerKey: "flyleaf-workbench:scene-runtime",
                gameMode: "scene-runtime",
                version: "1.0.0",
              };
          currentHandoffReceipt = {
            schemaVersion: 1,
            receiptId: "opening-handoff:test",
            gameId: "game-1",
            handoffRevision: 1,
            status: "consumed",
            frozenOpeningId: currentFrozenOpening.frozenOpeningId,
            frozenRevision: currentFrozenOpening.frozenRevision,
            snapshotDigest: currentFrozenOpening.snapshotDigest,
            analysisId: "analysis:1",
            card: structuredClone(analysis.card),
            adapter,
            engine,
            appliedSlotIds: [
              "protagonist.displayName",
              "scene.location",
              "scene.situation",
            ],
            unsupportedFields: [],
            readback: {
              snapshotDigest: currentFrozenOpening.snapshotDigest,
              stateDigest: "sha256:" + "3".repeat(64),
              ...(thirdParty
                ? {
                    hostProof: {
                      protocol: "tavern-game-mode-handoff@1",
                      gameModeKey: "third-party:life-sim",
                      revision: 1,
                      currentRevision: 1,
                      contractVersion: 1,
                    },
                  }
                : {}),
            },
            createdAt: 100,
          };
          if (!thirdParty) currentRuntimeSession = runtimeSessionResult();
          const context = handoffContext(
            currentFrozenOpening,
            "consumed",
            currentHandoffReceipt,
          );
          context.hostHandoffAvailable = hostHandoffAvailable || thirdParty;
          context.adapter = adapter;
          context.availableAdapters = [adapter];
          return context;
        }
        throw Object.assign(new Error("没有显式引擎适配器"), {
          code: "OPENING_HANDOFF_UNAVAILABLE",
        });
      }
      if (args.op === "sceneRuntime.read") {
        if (currentRuntimeReadSequence.length > 0) {
          const next = currentRuntimeReadSequence.shift();
          if (next?.error) throw new Error(next.error);
          return structuredClone(next);
        }
        return {
          schemaVersion: 1,
          gameId: "game-1",
          available: currentRuntimeSession !== null,
          session: currentRuntimeSession === null
            ? null
            : structuredClone(currentRuntimeSession),
        };
      }
      if (args.op === "sceneRuntime.advance") {
        assert.ok(currentRuntimeSession);
        assert.equal(args.expectedRevision, currentRuntimeSession.revision);
        const turnNumber = currentRuntimeSession.variables.scene.turn + 1;
        currentRuntimeSession = {
          ...structuredClone(currentRuntimeSession),
          revision: currentRuntimeSession.revision + 1,
          variables: {
            ...structuredClone(currentRuntimeSession.variables),
            scene: {
              turn: turnNumber,
              lastAction: args.action,
            },
          },
          turns: [
            ...structuredClone(currentRuntimeSession.turns),
            {
              turnNumber,
              action: args.action,
              narrative: "模型续写：" + args.action,
              at: 100 + turnNumber,
            },
          ],
          stateDigest: "sha256:" + String(turnNumber).padStart(64, "0"),
          updatedAt: 100 + turnNumber,
        };
        return {
          schemaVersion: 1,
          gameId: "game-1",
          available: true,
          session: structuredClone(currentRuntimeSession),
        };
      }
      throw new Error("unexpected host call");
    },
    openOverlay(value) {
      descriptor = value;
      return {
        close() {
          closed += 1;
          descriptor.onClose?.();
        },
      };
    },
  };
  const dispose = registerOpeningFlowOverlay({
    tavernUi,
    React,
    pluginName: "flyleaf-workbench",
    gameId: "game-1",
    onDecisionChange() {
      decisionChanges += 1;
    },
  });
  return {
    React,
    calls,
    dispose,
    tavernUi,
    get descriptor() { return descriptor; },
    get decisionChanges() { return decisionChanges; },
    get closed() { return closed; },
    setAnalysisError(value) { currentAnalysisError = value; },
  };
}

async function renderWorkspace(harness, close = () => {}) {
  const element = harness.descriptor.render({ close });
  let tree = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    tree = await harness.React.render(element.type, element.props);
    const lifecycle = findElement(tree, node =>
      typeof node.type === "function"
      && (node.props?.lifecycleView === "runtime"
        || node.props?.lifecycleView === "opening"));
    if (lifecycle) {
      return harness.React.render(lifecycle.type, lifecycle.props);
    }
    await new Promise(resolve => setImmediate(resolve));
  }
  return tree;
}

async function renderLifecycleComponent(harness, close = () => {}) {
  const element = harness.descriptor.render({ close });
  let tree = await harness.React.render(element.type, element.props);
  let lifecycle = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    lifecycle = findElement(tree, node =>
      typeof node.type === "function"
      && (node.props?.lifecycleView === "runtime"
        || node.props?.lifecycleView === "opening"));
    if (lifecycle) break;
    await new Promise(resolve => setImmediate(resolve));
    tree = await harness.React.render(element.type, element.props);
  }
  assert.ok(lifecycle);
  const rerender = () => harness.React.render(
    lifecycle.type,
    lifecycle.props,
  );
  return {
    lifecycle,
    tree: await rerender(),
    rerender,
  };
}

async function renderChildComponent(harness, tree, { visible = true } = {}) {
  const child = findElement(tree, node =>
    typeof node.type === "function"
    && node.props?.analysis?.analysisId === "analysis:1"
    && node.props?.visible === visible
    && typeof node.props?.onBack === "function");
  assert.ok(child);
  return {
    element: child,
    tree: await harness.React.render(child.type, child.props),
  };
}

function completeSceneDraft() {
  return {
    draftId: "scene-draft:1",
    revision: 1,
    values: {
      protagonist: { displayName: "林", identity: "旅店老板" },
      scene: {
        location: "海边旅店",
        time: "清晨",
        situation: "旅店刚刚开门。",
      },
      cast: { present: ["旧友"] },
      relationships: [{ person: "旧友", relation: "久别重逢" }],
    },
  };
}

async function renderStageFour(harness) {
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  const scene = await renderChildComponent(harness, tree);
  findElement(scene.tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续到开场白 →").props.onClick();
  tree = await renderWorkspace(harness);
  return renderChildComponent(harness, tree);
}

async function renderFrozenHandoff(harness, close = () => {}) {
  let tree = await renderWorkspace(harness, close);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness, close);
  let scene = await renderChildComponent(harness, tree);

  async function change(predicate, value) {
    const field = findElement(scene.tree, predicate);
    assert.ok(field);
    field.props.onChange({ target: { value } });
    scene.tree = await harness.React.render(
      scene.element.type,
      scene.element.props,
    );
  }

  await change(
    node => node.type === "input" && node.props?.id === "flow-scene-name",
    "林",
  );
  await change(
    node => node.type === "input" && node.props?.id === "flow-scene-location",
    "海边旅店",
  );
  await change(
    node => node.type === "textarea" && node.props?.id === "flow-scene-situation",
    "旅店刚刚开门。",
  );
  await findElement(scene.tree, node =>
    node.type === "button"
    && node.children?.[0] === "保存起始包草稿").props.onClick();
  scene.tree = await harness.React.render(
    scene.element.type,
    scene.element.props,
  );
  tree = await renderWorkspace(harness, close);
  scene = await renderChildComponent(harness, tree);
  await findElement(scene.tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续到开场白 →").props.onClick();
  tree = await renderWorkspace(harness, close);
  const opening = await renderChildComponent(harness, tree);
  await findElement(opening.tree, node =>
    node.type === "button"
    && node.children?.[0] === "保存并继续到审核 →").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  tree = await renderWorkspace(harness, close);
  const review = await renderChildComponent(harness, tree);
  await findElement(review.tree, node =>
    node.type === "button" && node.props?.["data-freeze-opening"] === "true")
    .props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  review.tree = await harness.React.render(
    review.element.type,
    review.element.props,
  );
  await findElement(review.tree, node =>
    node.type === "button"
    && node.props?.["data-opening-handoff-entry"] === "true").props.onClick();
  tree = await renderWorkspace(harness, close);
  return renderChildComponent(harness, tree);
}

test("continuous workspace starts on Stage 1 and progresses to Stage 2", async () => {
  const harness = createHarness();
  let tree = await renderWorkspace(harness);
  assert.ok(findElement(tree, node =>
    node.type === "h1" && node.children?.[0] === "这一局，从哪里开始？"));
  const rail = allElements(tree, node =>
    node.type === "button" && node.props?.className === "flyleaf-flow__rail-step");
  assert.equal(rail.length, 6);
  assert.equal(rail[1].props.disabled, true);
  const progress = findElement(tree, node =>
    node.props?.role === "progressbar");
  assert.equal(progress.props["aria-valuemin"], 1);
  assert.equal(progress.props["aria-valuemax"], 6);
  assert.equal(progress.props["aria-valuenow"], 1);
  assert.equal(rail[0].props["aria-current"], "step");
  assert.equal(rail[0].children[0].children[0], "A1");
  assert.equal(rail[2].children[0].children[0], "B1");
  assert.equal(rail[4].children[0].children[0], "C1");
  assert.equal(rail.at(-1).children[0].children[0], "C2");
  assert.deepEqual(
    allElements(tree, node =>
      node.type === "div"
      && node.props?.className === "flyleaf-flow__rail-group")
      .map(node => node.children[0].children[0]),
    ["来源", "装配", "审核"],
  );

  const scene = findElement(tree, node =>
    node.type === "button" && node.props?.["data-opening-mode"] === "scene");
  assert.ok(scene);
  await scene.props.onClick();
  tree = await renderWorkspace(harness);

  assert.equal(harness.decisionChanges, 1);
  assert.ok(findElement(tree, node =>
    node.type === "h1" && node.children?.[0] === "我们读到了怎样的世界？"));
  assert.ok(findElement(tree, node =>
    node.type === "h3" && node.children?.[0] === "现实 / 当代"));
  assert.equal(
    harness.calls.filter(call => call.args.op === "analyzeOpening").length,
    1,
  );
});

test("Stage 2 shows local extraction coverage, gaps, and field evidence", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  const tree = await renderWorkspace(harness);

  assert.ok(findElement(tree, node =>
    node.props?.["data-local-extraction"] === "true"));
  assert.ok(findElement(tree, node =>
    node.props?.["data-local-stat"] === "ready"
    && node.children?.[0]?.children?.[0] === "6"));
  assert.ok(findElement(tree, node =>
    node.props?.["data-local-stat"] === "ambiguous"
    && node.children?.[0]?.children?.[0] === "0"));
  assert.ok(findElement(tree, node =>
    node.props?.["data-local-stat"] === "ai"
    && node.children?.[0]?.children?.[0] === "1"));
  assert.ok(findElement(tree, node =>
    node.props?.["data-local-stat"] === "unsupported"
    && node.children?.[0]?.children?.[0] === "1"));
  assert.ok(findElement(tree, node =>
    typeof node.children?.[0] === "string"
    && node.children[0] === "仍缺必填：玩家称呼"));
  assert.ok(findElement(tree, node =>
    node.props?.["data-local-field"] === "scene.location"
    && node.props?.["data-status"] === "ready"));
  assert.equal(
    harness.calls.filter(call => call.args.op === "analyzeOpening").length,
    1,
  );
});

test("Stage 2 shows the opening catalog with a compact list and detail pane", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  const tree = await renderWorkspace(harness);
  const rows = allElements(tree, node =>
    typeof node.props?.["data-opening-id"] === "string");
  const detail = findElement(tree, node =>
    node.props?.["data-opening-detail"] === "preset-narrative");

  assert.ok(findElement(tree, node =>
    node.type === "h3" && node.children?.[0] === "选择这一局的作者开场"));
  assert.equal(rows.length, 3);
  assert.equal(rows[0].props["aria-pressed"], "true");
  assert.ok(detail);
  assert.ok(findElement(detail, node =>
    node.type === "dd" && node.children?.[0] === "旧巷旅店"));
  assert.equal(
    harness.calls.filter(call => call.args.op === "analyzeOpening").length,
    1,
  );
});

test("Stage 2 opening search, filters, and row selection stay local", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let tree = await renderWorkspace(harness);
  const search = findElement(tree, node =>
    node.type === "input" && node.props?.["aria-label"] === "搜索开场");
  search.props.onChange({ target: { value: "多年" } });
  tree = await renderWorkspace(harness);
  let count = findElement(tree, node =>
    typeof node.props?.["data-filtered-opening-count"] === "string");
  assert.ok(count.children[0].includes("1 / 3"));
  assert.equal(allElements(tree, node =>
    typeof node.props?.["data-opening-id"] === "string").length, 1);

  const clearSearch = findElement(tree, node =>
    node.type === "input" && node.props?.["aria-label"] === "搜索开场");
  clearSearch.props.onChange({ target: { value: "" } });
  tree = await renderWorkspace(harness);
  const reviewFilter = findElement(tree, node =>
    node.type === "button"
    && typeof node.children?.[0] === "string"
    && node.children[0].startsWith("需复查"));
  reviewFilter.props.onClick();
  tree = await renderWorkspace(harness);
  count = findElement(tree, node =>
    typeof node.props?.["data-filtered-opening-count"] === "string");
  assert.ok(count.children[0].includes("2 / 3"));

  const interviewRow = findElement(tree, node =>
    node.props?.["data-opening-id"] === "preset-interview");
  interviewRow.props.onClick();
  tree = await renderWorkspace(harness);
  assert.ok(findElement(tree, node =>
    node.props?.["data-opening-detail"] === "preset-interview"));
  assert.equal(
    harness.calls.filter(call => call.args.op === "analyzeOpening").length,
    1,
  );
});

test("Stage 2 passes the selected opening into Stage 3 instead of using the first opening", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let tree = await renderWorkspace(harness);
  const selectedRow = findElement(tree, node =>
    node.props?.["data-opening-id"] === "preset-midstory");
  selectedRow.props.onClick();
  tree = await renderWorkspace(harness);
  const selected = findElement(tree, node =>
    node.props?.["data-opening-id"] === "preset-midstory");
  assert.equal(selected.props["aria-pressed"], "true");

  const continueButton = findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →");
  continueButton.props.onClick();
  tree = await renderWorkspace(harness);
  await renderChildComponent(harness, tree);

  const readCall = harness.calls.find(call => call.args.op === "readSceneDraft");
  assert.ok(readCall);
  assert.equal(readCall.args.selectedOpeningId, "preset-midstory");
  assert.equal(
    readCall.args.selectedOpeningDigest,
    "sha256:" + "b".repeat(64),
  );
});

test("openingEntry restores the bound opening with its content digest", async () => {
  const digest = "sha256:" + "4".repeat(64);
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    resumeOpeningPresetRef: {
      presetId: "preset-midstory",
      contentDigest: digest,
      presetDigest: "sha256:" + "5".repeat(64),
    },
  });

  await renderWorkspace(harness);
  const analyzeCall = harness.calls.find(call =>
    call.args.op === "analyzeOpening");
  assert.ok(analyzeCall);
  assert.equal(analyzeCall.args.selectedOpeningId, "preset-midstory");
  assert.equal(analyzeCall.args.selectedOpeningDigest, digest);
  assert.equal(
    harness.calls.filter(call => call.args.op === "analyzeOpening").length,
    1,
  );
});

test("openingEntry keeps compatibility with a legacy resume preset id", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    resumeOpeningPresetId: "preset-interview",
  });

  await renderWorkspace(harness);
  const analyzeCall = harness.calls.find(call =>
    call.args.op === "analyzeOpening");
  assert.ok(analyzeCall);
  assert.equal(analyzeCall.args.selectedOpeningId, "preset-interview");
  assert.equal(
    Object.hasOwn(analyzeCall.args, "selectedOpeningDigest"),
    false,
  );
});

test("workspace switches between deep and mist aurora themes", async () => {
  const harness = createHarness();
  let tree = await renderWorkspace(harness);
  let shell = findElement(tree, node =>
    node.type === "main" && node.props?.className === "flyleaf-flow");
  assert.equal(shell.props["data-theme"], "deep");

  const toggle = findElement(tree, node =>
    node.type === "button"
    && node.props?.className === "flyleaf-flow__quiet-button flyleaf-flow__theme-toggle");
  assert.equal(toggle.props["aria-label"], "切换到晨雾极光主题");
  toggle.props.onClick();

  tree = await renderWorkspace(harness);
  shell = findElement(tree, node =>
    node.type === "main" && node.props?.className === "flyleaf-flow");
  assert.equal(shell.props["data-theme"], "mist");
  assert.ok(findElement(tree, node =>
    node.type === "button"
    && node.props?.["aria-label"] === "切换到深海极光主题"));
});

test("workspace restores and persists the selected aurora theme", async () => {
  const previousLocalStorage = globalThis.localStorage;
  const storage = new Map([["flyleaf-opening-flow-theme", "mist"]]);
  globalThis.localStorage = {
    getItem(key) {
      return storage.has(key) ? storage.get(key) : null;
    },
    setItem(key, value) {
      storage.set(key, String(value));
    },
  };
  try {
    const harness = createHarness();
    let tree = await renderWorkspace(harness);
    let shell = findElement(tree, node =>
      node.type === "main" && node.props?.className === "flyleaf-flow");
    assert.equal(shell.props["data-theme"], "mist");

    const toggle = findElement(tree, node =>
      node.type === "button"
      && node.props?.["aria-label"] === "切换到深海极光主题");
    assert.ok(toggle);
    toggle.props.onClick();

    tree = await renderWorkspace(harness);
    shell = findElement(tree, node =>
      node.type === "main" && node.props?.className === "flyleaf-flow");
    assert.equal(shell.props["data-theme"], "deep");
    assert.equal(storage.get("flyleaf-opening-flow-theme"), "deep");
  } finally {
    if (previousLocalStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = previousLocalStorage;
    }
  }
});

test("Stage 2 and Stage 3 stay in one shell with back and preserved analysis", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let tree = await renderWorkspace(harness);
  assert.ok(findElement(tree, node =>
    node.type === "h1" && node.children?.[0] === "我们读到了怎样的世界？"));

  const continueButton = findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →");
  assert.ok(continueButton);
  continueButton.props.onClick();
  tree = await renderWorkspace(harness);
  let scene = await renderChildComponent(harness, tree);
  assert.equal(scene.element.props.visible, true);
  assert.ok(findElement(scene.tree, node =>
    node.type === "h1" && node.children?.[0] === "把这一局，落到一个具体的地方。"));
  assert.equal(
    harness.calls.filter(call => call.args.op === "readSceneDraft").length,
    1,
  );

  scene.element.props.onBack();
  tree = await renderWorkspace(harness);
  assert.ok(findElement(tree, node =>
    node.type === "h1" && node.children?.[0] === "我们读到了怎样的世界？"));
  scene = await renderChildComponent(harness, tree, { visible: false });
  assert.equal(scene.element.props.visible, false);

  const stageButton = findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-stage"] === "scene");
  assert.equal(stageButton.props.disabled, false);
  stageButton.props.onClick();
  tree = await renderWorkspace(harness);
  scene = await renderChildComponent(harness, tree);
  assert.equal(scene.element.props.visible, true);
  assert.equal(
    harness.calls.filter(call => call.args.op === "readSceneDraft").length,
    1,
  );
});

test("Stage 3 composes and saves the starting package with a live summary", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  let scene = await renderChildComponent(harness, tree);

  async function change(predicate, value) {
    const field = findElement(scene.tree, predicate);
    assert.ok(field);
    field.props.onChange({ target: { value } });
    const rendered = await harness.React.render(
      scene.element.type,
      scene.element.props,
    );
    scene = { ...scene, tree: rendered };
  }

  await change(
    node => node.type === "input" && node.props?.id === "flow-scene-name",
    "林",
  );
  await change(
    node => node.type === "input" && node.props?.id === "flow-scene-location",
    "海边旅店",
  );
  await change(
    node => node.type === "textarea" && node.props?.id === "flow-scene-situation",
    "旅店刚刚开门。",
  );
  await change(
    node => node.type === "textarea" && node.props?.id === "flow-scene-present",
    "店主",
  );
  assert.ok(findElement(scene.tree, node =>
    typeof node.children?.[0] === "string"
    && node.children[0].includes("你将作为")));

  const save = findElement(scene.tree, node =>
    node.type === "button" && node.children?.[0] === "保存起始包草稿");
  await save.props.onClick();
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  const saveCall = harness.calls.find(call => call.args.op === "saveSceneDraft");
  assert.ok(saveCall);
  assert.equal(saveCall.args.expectedRevision, null);
  assert.equal(saveCall.args.values.protagonist.displayName, "林");
  assert.equal(saveCall.args.values.scene.location, "海边旅店");
  assert.ok(findElement(scene.tree, node =>
    node.type === "p"
    && node.children?.[0] === "草稿已保存 · revision 1"));
  assert.equal(findElement(scene.tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →"), null);
});

test("Stage 3 prefills only ready local fields and leaves ambiguous gaps editable", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  const scene = await renderChildComponent(harness, tree);

  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-name").props.value, "");
  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-identity").props.value,
    "旅店老板");
  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-location").props.value,
    "海边旅店");
  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-time").props.value, "");
  assert.equal(findElement(scene.tree, node =>
    node.type === "textarea" && node.props?.id === "flow-scene-situation").props.value,
    "旅店刚刚开门，旧友即将到来。");
  assert.equal(findElement(scene.tree, node =>
    node.type === "textarea" && node.props?.id === "flow-scene-present").props.value,
    "旧友");
  assert.ok(findElement(scene.tree, node =>
    node.props?.["data-local-slot"] === "scene.location"
    && node.props?.["data-status"] === "ready"));
  assert.ok(findElement(scene.tree, node =>
    node.type === "p"
    && node.children?.[0]
      === "本地没有足够证据，先保留空缺；保存起始包后可请求 AI 残差候选。"));
  assert.ok(findElement(scene.tree, node =>
    node.props?.["data-local-slot"] === "scene.time"
    && node.props?.["data-status"] === "missing"));
});

test("Stage 3 uses Release defaults only for empty fields", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    programDefaults: {
      schemaVersion: 1,
      release: {
        releaseId: "release:1",
        releaseVersion: "0.1.0",
        releaseDigest: "sha256:" + "9".repeat(64),
      },
      values: {
        protagonist: {
          displayName: "默认玩家",
          identity: "默认身份",
        },
        scene: {
          location: "默认地点",
          time: "深夜",
          situation: "默认情境",
        },
        cast: ["默认人物"],
        relationships: [{
          person: "默认人物",
          relation: "默认关系",
        }],
      },
    },
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  const scene = await renderChildComponent(harness, tree);

  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-name").props.value,
    "默认玩家");
  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-identity").props.value,
    "旅店老板");
  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-location").props.value,
    "海边旅店");
  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-time").props.value,
    "深夜");
  assert.equal(findElement(scene.tree, node =>
    node.type === "textarea" && node.props?.id === "flow-scene-situation").props.value,
    "旅店刚刚开门，旧友即将到来。");
  assert.equal(findElement(scene.tree, node =>
    node.type === "textarea" && node.props?.id === "flow-scene-present").props.value,
    "旧友");
  const timeHint = findElement(scene.tree, node =>
    node.props?.["data-local-slot"] === "scene.time");
  assert.ok(findElement(timeHint, node =>
    node.type === "strong" && node.children?.[0] === "已填写，待复核"));
  assert.ok(findElement(timeHint, node =>
    node.type === "span" && node.children?.[0] === "保留当前值"));
  assert.ok(findElement(scene.tree, node =>
    node.type === "p"
    && node.children?.[0]
      === "开场或资料未提供的空缺字段已参考当前 Release 默认模板；请复核后保存。"));
});

test("Stage 3 persists Release defaults merged into an existing scene draft", async () => {
  const draft = completeSceneDraft();
  draft.values.scene.time = "";
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    sceneDraft: draft,
    programDefaults: {
      schemaVersion: 1,
      release: {
        releaseId: "release:1",
        releaseVersion: "0.1.0",
        releaseDigest: "sha256:" + "9".repeat(64),
      },
      values: {
        protagonist: {
          displayName: "默认玩家",
          identity: "默认身份",
        },
        scene: {
          location: "默认地点",
          time: "深夜",
          situation: "默认情境",
        },
        cast: ["默认人物"],
        relationships: [{
          person: "默认人物",
          relation: "默认关系",
        }],
      },
    },
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  const scene = await renderChildComponent(harness, tree);

  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-time").props.value,
    "深夜");

  findElement(scene.tree, node =>
    node.type === "button"
    && node.children?.[0] === "保存并继续到开场白 →").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));

  const saveCall = harness.calls.find(call => call.args.op === "saveSceneDraft");
  assert.ok(saveCall);
  assert.equal(saveCall.args.values.scene.time, "深夜");
});

test("Stage 3 never overwrites an existing scene draft with local candidates", async () => {
  const values = emptyDraftValues();
  values.protagonist.displayName = "已有玩家";
  values.protagonist.identity = "保留的身份";
  values.scene.location = "旧港码头";
  values.scene.situation = "玩家已经保存过的情境。";
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    sceneDraft: {
      draftId: "scene-draft:1",
      revision: 3,
      values,
    },
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  const scene = await renderChildComponent(harness, tree);

  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-name").props.value,
    "已有玩家");
  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-identity").props.value,
    "保留的身份");
  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-location").props.value,
    "旧港码头");
  assert.equal(findElement(scene.tree, node =>
    node.type === "textarea" && node.props?.id === "flow-scene-situation").props.value,
    "玩家已经保存过的情境。");
});

test("Stage 3 lets the player choose a local alternative and save it explicitly", async () => {
  const analysis = analysisResult();
  const location = analysis.extraction.fields.find(
    field => field.slotId === "scene.location",
  );
  location.status = "ambiguous";
  location.origin = "worldbook";
  location.valueCandidates = [
    extractionCandidate("scene.location", "海边旅店", "worldbook", 0.8),
    extractionCandidate("scene.location", "山间车站", "worldbook", 0.74),
  ];
  analysis.extraction.coverage.readySlots =
    analysis.extraction.coverage.readySlots.filter(
      slotId => slotId !== "scene.location",
    );
  analysis.extraction.coverage.ambiguousSlots.push("scene.location");
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    analysis,
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  let scene = await renderChildComponent(harness, tree);

  const locationInput = () => findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-location");
  assert.equal(locationInput().props.value, "");
  const alternatives = allElements(scene.tree, node =>
    node.type === "button"
    && node.props?.["data-local-candidate"] === "scene.location");
  assert.equal(alternatives.length, 2);
  alternatives[1].props.onClick();
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  assert.equal(locationInput().props.value, "山间车站");
  assert.ok(findElement(scene.tree, node =>
    node.props?.["data-selected"] === "true"
    && node.props?.["data-local-candidate"] === "scene.location"));

  await findElement(scene.tree, node =>
    node.type === "button"
    && node.children?.[0] === "保存起始包草稿").props.onClick();
  const saveCall = harness.calls.find(call => call.args.op === "saveSceneDraft");
  assert.ok(saveCall);
  assert.equal(saveCall.args.values.scene.location, "山间车站");
  assert.equal(saveCall.args.values.protagonist.identity, "旅店老板");
});

test("Stage 3 sections collapse independently with live summaries and status", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  let scene = await renderChildComponent(harness, tree);

  const toggles = allElements(scene.tree, node =>
    node.type === "button" && node.props?.["data-section-toggle"]);
  assert.deepEqual(
    toggles.map(toggle => toggle.props["data-section-toggle"]),
    ["protagonist", "scene", "cast"],
  );
  assert.equal(toggles[0].props["aria-expanded"], true);
  assert.equal(toggles[1].props["aria-expanded"], false);
  assert.equal(toggles[2].props["aria-expanded"], false);
  assert.ok(findElement(scene.tree, node =>
    node.props?.["data-section-status"] === "scene"
    && node.props?.["data-status"] === "ready"));

  toggles[1].props.onClick();
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  let currentToggles = allElements(scene.tree, node =>
    node.type === "button" && node.props?.["data-section-toggle"]);
  assert.equal(currentToggles[0].props["aria-expanded"], true);
  assert.equal(currentToggles[1].props["aria-expanded"], true);

  scene.element.props.onBack();
  tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button" && node.props?.["data-stage"] === "scene").props.onClick();
  tree = await renderWorkspace(harness);
  scene = await renderChildComponent(harness, tree);
  currentToggles = allElements(scene.tree, node =>
    node.type === "button" && node.props?.["data-section-toggle"]);
  assert.equal(currentToggles[0].props["aria-expanded"], true);
  assert.equal(currentToggles[1].props["aria-expanded"], true);

  const nameField = findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-name");
  nameField.props.onChange({ target: { value: "林" } });
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  assert.ok(findElement(scene.tree, node =>
    node.props?.["data-section-summary"] === "protagonist"
    && node.children?.[0] === "林 · 旅店老板"));
  assert.ok(findElement(scene.tree, node =>
    node.props?.["data-section-status"] === "protagonist"
    && node.props?.["data-status"] === "ready"));

  currentToggles = allElements(scene.tree, node =>
    node.type === "button" && node.props?.["data-section-toggle"]);
  currentToggles[1].props.onClick();
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  currentToggles = allElements(scene.tree, node =>
    node.type === "button" && node.props?.["data-section-toggle"]);
  assert.equal(currentToggles[1].props["aria-expanded"], false);
});

test("sandbox Stage 3 auto-binds the target and saves declared modules without an adapter choice", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "sandbox",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    sandboxAvailable: true,
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  let scene = await renderChildComponent(harness, tree);

  assert.ok(findElement(scene.tree, node =>
    node.type === "h1"
    && node.children?.[0] === "把这一局，交给目标卡自己的变量。"));
  assert.equal(scene.element.props.visible, true);
  assert.ok(findElement(scene.tree, node =>
    node.props?.["data-starting-package"] === "v2"
    && node.props?.["data-target-status"] === "available"));
  assert.ok(findElement(scene.tree, node =>
    node.props?.["data-target-binding"] === "server-owned"));
  assert.ok(findElement(scene.tree, node =>
    typeof node.children?.[0] === "string"
    && node.children[0].includes("life-sim")));
  assert.equal(
    allElements(scene.tree, node =>
      node.type === "button" && node.props?.["data-module-toggle"]).length,
    2,
  );
  assert.equal(
    allElements(scene.tree, node =>
      node.props?.["data-section-toggle"]).length,
    4,
  );
  assert.equal(
    harness.calls.filter(call => call.args.op === "readStartingPackageDraft")
      .length,
    1,
  );
  assert.equal(
    harness.calls.filter(call =>
      call.args.op === "generateResidualCandidates").length,
    0,
  );

  async function change(predicate, value) {
    const field = findElement(scene.tree, predicate);
    assert.ok(field);
    field.props.onChange({ target: { value } });
    scene.tree = await harness.React.render(
      scene.element.type,
      scene.element.props,
    );
  }

  await change(
    node => node.type === "input" && node.props?.id === "flow-sandbox-name",
    "林",
  );
  await change(
    node => node.type === "input" && node.props?.id === "flow-sandbox-location",
    "旧港码头",
  );
  await change(
    node => node.type === "textarea"
      && node.props?.id === "flow-sandbox-situation",
    "货船刚刚靠岸。",
  );
  const partyMembers = findElement(scene.tree, node =>
    node.props?.["data-module-field"] === "party.members");
  assert.ok(partyMembers);
  const membersInput = findElement(partyMembers, node =>
    node.type === "textarea" && !node.props?.disabled);
  assert.ok(membersInput);
  membersInput.props.onChange({ target: { value: "阿岚\n小周" } });
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);

  const inventorySwitch = findElement(scene.tree, node =>
    node.type === "input"
    && node.props?.["aria-label"] === "启用模块 inventory");
  assert.ok(inventorySwitch);
  inventorySwitch.props.onChange({ target: { checked: true } });
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  const inventoryField = findElement(scene.tree, node =>
    node.props?.["data-module-field"] === "inventory.money");
  const moneyInput = findElement(inventoryField, node =>
    node.type === "input" && node.props?.type === "number");
  moneyInput.props.onChange({ target: { value: "35" } });
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);

  await findElement(scene.tree, node =>
    node.props?.["data-save-starting-package"] === "true").props.onClick();
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  const saveCall = harness.calls.find(call =>
    call.args.op === "saveStartingPackageDraft");
  assert.ok(saveCall);
  assert.equal(saveCall.args.expectedRevision, null);
  assert.equal(Object.hasOwn(saveCall.args, "target"), false);
  assert.equal(saveCall.args.core.protagonist.displayName, "林");
  assert.deepEqual(
    saveCall.args.modules.find(module => module.moduleId === "party").values.members,
    ["阿岚", "小周"],
  );
  assert.equal(
    saveCall.args.modules.find(module => module.moduleId === "inventory").values.money,
    35,
  );
  assert.ok(findElement(scene.tree, node =>
    node.type === "p"
    && node.children?.[0] === "沙盘起始包已保存 · revision 1"));
  assert.equal(findElement(scene.tree, node =>
    node.type === "button"
    && node.props?.["data-adapter-choice"]), null);
});

test("sandbox Stage 3 fails closed without exposing an adapter selector", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "sandbox",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    sandboxAvailable: true,
    startingPackageCapabilityStatus: "ambiguous",
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  const scene = await renderChildComponent(harness, tree);

  assert.ok(findElement(scene.tree, node =>
    node.props?.["data-target-status"] === "ambiguous"));
  assert.ok(findElement(scene.tree, node =>
    typeof node.children?.[0] === "string"
    && node.children[0] === "目标不唯一，已失败关闭"));
  assert.equal(findElement(scene.tree, node =>
    node.type === "button" && node.props?.["data-adapter-choice"]), null);
  assert.equal(findElement(scene.tree, node =>
    node.type === "button" && node.props?.["data-module-toggle"]), null);
  const save = findElement(scene.tree, node =>
    node.props?.["data-save-starting-package"] === "true");
  assert.equal(save.props.disabled, true);
});

test("sandbox Stage 3 saves and continues to the shared opening-text stage", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "sandbox",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    sandboxAvailable: true,
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  let scene = await renderChildComponent(harness, tree);

  async function change(predicate, value) {
    const field = findElement(scene.tree, predicate);
    field.props.onChange({ target: { value } });
    scene.tree = await harness.React.render(
      scene.element.type,
      scene.element.props,
    );
  }
  await change(
    node => node.type === "input" && node.props?.id === "flow-sandbox-name",
    "林",
  );
  await change(
    node => node.type === "input" && node.props?.id === "flow-sandbox-location",
    "旧港码头",
  );
  await change(
    node => node.type === "textarea"
      && node.props?.id === "flow-sandbox-situation",
    "货船刚刚靠岸。",
  );
  const partyMembers = findElement(scene.tree, node =>
    node.props?.["data-module-field"] === "party.members");
  const membersInput = findElement(partyMembers, node =>
    node.type === "textarea" && !node.props?.disabled);
  membersInput.props.onChange({ target: { value: "阿岚" } });
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);

  findElement(scene.tree, node =>
    node.props?.["data-continue-starting-package"] === "true").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  tree = await renderWorkspace(harness);
  const opening = await renderChildComponent(harness, tree);
  assert.ok(findElement(opening.tree, node =>
    node.type === "h1" && node.children?.[0] === "这一局，从哪里开口？"));
  assert.ok(harness.calls.some(call =>
    call.args.op === "saveStartingPackageDraft"));
  assert.ok(harness.calls.some(call =>
    call.args.op === "readOpeningDraft"));
});

test("Stage 4 opens after a saved scene draft and persists one selected opening", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  let scene = await renderChildComponent(harness, tree);

  async function change(predicate, value) {
    const field = findElement(scene.tree, predicate);
    assert.ok(field);
    field.props.onChange({ target: { value } });
    scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  }

  await change(
    node => node.type === "input" && node.props?.id === "flow-scene-name",
    "林",
  );
  await change(
    node => node.type === "input" && node.props?.id === "flow-scene-location",
    "海边旅店",
  );
  await change(
    node => node.type === "textarea" && node.props?.id === "flow-scene-situation",
    "旅店刚刚开门。",
  );
  await findElement(scene.tree, node =>
    node.type === "button" && node.children?.[0] === "保存起始包草稿").props.onClick();
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  tree = await renderWorkspace(harness);
  scene = await renderChildComponent(harness, tree);
  await findElement(scene.tree, node =>
    node.type === "button" && node.children?.[0] === "继续到开场白 →").props.onClick();
  tree = await renderWorkspace(harness);
  let opening = await renderChildComponent(harness, tree);

  assert.ok(findElement(opening.tree, node =>
    node.type === "h1" && node.children?.[0] === "这一局，从哪里开口？"));
  assert.equal(
    harness.calls.filter(call => call.args.op === "readOpeningDraft").length,
    1,
  );
  assert.ok(findElement(opening.tree, node =>
    node.props?.["data-bound-opening-card"] === "ready"
    && node.props?.["data-bound-opening-id"] === "preset-narrative"));
  const boundLabel = findElement(opening.tree, node =>
    node.props?.["data-bound-opening-label"] === "true");
  assert.ok(boundLabel);
  assert.ok(String(boundLabel.children?.[0] || "").length <= 36);
  assert.equal(allElements(opening.tree, node =>
    node.type === "input" && node.props?.type === "radio").length, 0);
  assert.ok(findElement(opening.tree, node =>
    node.props?.["data-opening-preview"] === "true"
    && node.props?.["data-opening-preview-source"] === "preset-narrative"
    && node.children?.[0] === "雨夜，你走进旧巷尽头的旅店。"));
  assert.equal(allElements(opening.tree, node =>
    node.props?.["data-local-opening"] !== undefined).length, 0);

  findElement(opening.tree, node =>
    node.type === "button" && node.props?.["data-opening-text-mode"] === "rewrite")
    .props.onClick();
  opening.tree = await harness.React.render(
    opening.element.type,
    opening.element.props,
  );
  const editor = findElement(opening.tree, node =>
    node.type === "textarea" && node.props?.id === "flow-opening-content");
  assert.equal(editor.props.value, "雨夜，你走进旧巷尽头的旅店。");
  editor.props.onChange({ target: { value: "清晨，你推开门，旧友已经站在门外。" } });
  opening.tree = await harness.React.render(
    opening.element.type,
    opening.element.props,
  );
  await findElement(opening.tree, node =>
    node.type === "button" && node.children?.[0] === "保存开场白草稿")
    .props.onClick();
  opening.tree = await harness.React.render(
    opening.element.type,
    opening.element.props,
  );

  const saveCall = harness.calls.find(call => call.args.op === "saveOpeningDraft");
  assert.ok(saveCall);
  assert.equal(saveCall.args.expectedRevision, null);
  assert.equal(saveCall.args.values.mode, "rewrite");
  assert.equal(saveCall.args.values.sourceOpeningId, "preset-narrative");
  assert.equal(saveCall.args.values.content, "清晨，你推开门，旧友已经站在门外。");
  assert.ok(findElement(opening.tree, node =>
    node.type === "p"
    && node.children?.[0] === "开场白已保存 · revision 1"));
});

test("Stage 4 without a bound opening prompts a Page 2 reselection", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    sceneDraft: completeSceneDraft(),
    openingBoundOpening: null,
  });

  const opening = await renderStageFour(harness);
  assert.ok(findElement(opening.tree, node =>
    node.props?.["data-bound-opening-card"] === "missing"));
  assert.ok(findElement(opening.tree, node =>
    node.props?.["data-bound-opening-missing"] === "true"
    && node.children?.[0]?.includes("返回 Page 2 重新选择作者开场")));
  assert.equal(findElement(opening.tree, node =>
    node.type === "button"
    && node.props?.["data-opening-text-mode"] === "card").props.disabled, true);
  assert.equal(findElement(opening.tree, node =>
    node.type === "button"
    && node.props?.["data-opening-text-mode"] === "rewrite").props.disabled, true);
  assert.equal(findElement(opening.tree, node =>
    node.type === "button"
    && node.props?.["data-opening-text-mode"] === "custom").props.disabled, false);
  assert.equal(allElements(opening.tree, node =>
    node.type === "input" && node.props?.type === "radio").length, 0);
});

test("Stage 4 custom mode starts blank and never inherits the bound opening", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    sceneDraft: completeSceneDraft(),
  });

  const opening = await renderStageFour(harness);
  findElement(opening.tree, node =>
    node.type === "button"
    && node.props?.["data-opening-text-mode"] === "custom").props.onClick();
  opening.tree = await harness.React.render(
    opening.element.type,
    opening.element.props,
  );

  const editor = findElement(opening.tree, node =>
    node.type === "textarea" && node.props?.id === "flow-opening-content");
  assert.equal(editor.props.value, "");
  assert.equal(findElement(opening.tree, node =>
    node.props?.["data-opening-preview"] === "true"), null);
});

test("Stage 4 does not silently apply a draft from another opening source", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    sceneDraft: completeSceneDraft(),
    openingDraft: {
      revision: 3,
      mode: "rewrite",
      sourceOpeningId: "preset-midstory",
      content: "多年后，你再次回到旧巷。",
      sceneDraftRef: {
        draftId: "scene-draft:1",
        revision: 1,
      },
    },
  });

  const opening = await renderStageFour(harness);
  assert.ok(findElement(opening.tree, node =>
    node.props?.["data-opening-preview"] === "true"
    && node.props?.["data-opening-preview-source"] === "preset-narrative"
    && node.children?.[0] === "雨夜，你走进旧巷尽头的旅店。"));
  assert.ok(findElement(opening.tree, node =>
    typeof node.children?.[0] === "string"
    && node.children[0].includes("已保存草稿引用了另一作者开场")));
  assert.ok(findElement(opening.tree, node =>
    node.type === "button"
    && node.children?.[0] === "保存并继续到审核 →"));
  assert.equal(allElements(opening.tree, node =>
    node.type === "input" && node.props?.type === "radio").length, 0);
});

test("Stage 4 reloads its context after revisiting a changed scene draft", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  let scene = await renderChildComponent(harness, tree);

  for (const [id, value] of [
    ["flow-scene-name", "林"],
    ["flow-scene-location", "海边旅店"],
    ["flow-scene-situation", "旅店刚刚开门。"],
  ]) {
    const field = findElement(scene.tree, node =>
      (node.type === "input" || node.type === "textarea")
      && node.props?.id === id);
    assert.ok(field);
    field.props.onChange({ target: { value } });
    scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  }
  await findElement(scene.tree, node =>
    node.type === "button" && node.children?.[0] === "保存起始包草稿").props.onClick();
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  tree = await renderWorkspace(harness);
  scene = await renderChildComponent(harness, tree);
  await findElement(scene.tree, node =>
    node.type === "button" && node.children?.[0] === "继续到开场白 →").props.onClick();
  tree = await renderWorkspace(harness);
  let opening = await renderChildComponent(harness, tree);
  assert.equal(
    harness.calls.filter(call => call.args.op === "readOpeningDraft").length,
    1,
  );

  findElement(opening.tree, node =>
    node.type === "button" && node.children?.[0] === "← 返回起始包").props.onClick();
  tree = await renderWorkspace(harness);
  scene = await renderChildComponent(harness, tree);
  const location = findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-location");
  location.props.onChange({ target: { value: "旧港码头" } });
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  await findElement(scene.tree, node =>
    node.type === "button" && node.children?.[0] === "保存起始包草稿").props.onClick();
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button" && node.props?.["data-stage"] === "opening")
    .props.onClick();
  tree = await renderWorkspace(harness);
  opening = await renderChildComponent(harness, tree);

  assert.equal(
    harness.calls.filter(call => call.args.op === "readOpeningDraft").length,
    2,
  );
  assert.ok(findElement(opening.tree, node =>
    node.type === "span" && node.children?.[0] === "起始包 revision 2"));
});

test("unsaved opening changes guard closing the Stage 4 workspace", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  let scene = await renderChildComponent(harness, tree);
  for (const [id, value] of [
    ["flow-scene-name", "林"],
    ["flow-scene-location", "海边旅店"],
    ["flow-scene-situation", "旅店刚刚开门。"],
  ]) {
    const field = findElement(scene.tree, node =>
      (node.type === "input" || node.type === "textarea")
      && node.props?.id === id);
    field.props.onChange({ target: { value } });
    scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  }
  await findElement(scene.tree, node =>
    node.type === "button" && node.children?.[0] === "保存起始包草稿").props.onClick();
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  tree = await renderWorkspace(harness);
  scene = await renderChildComponent(harness, tree);
  await findElement(scene.tree, node =>
    node.type === "button" && node.children?.[0] === "继续到开场白 →").props.onClick();
  tree = await renderWorkspace(harness);
  let opening = await renderChildComponent(harness, tree);

  findElement(opening.tree, node =>
    node.type === "button" && node.props?.["data-opening-text-mode"] === "custom")
    .props.onClick();
  opening.tree = await harness.React.render(
    opening.element.type,
    opening.element.props,
  );
  const editor = findElement(opening.tree, node =>
    node.type === "textarea" && node.props?.id === "flow-opening-content");
  editor.props.onChange({ target: { value: "你从海风里醒来。" } });
  opening.tree = await harness.React.render(
    opening.element.type,
    opening.element.props,
  );
  tree = await renderWorkspace(harness);

  findElement(tree, node =>
    node.type === "button" && node.children?.[0] === "返回酒馆")
    .props.onClick();
  tree = await renderWorkspace(harness);
  assert.ok(findElement(tree, node =>
    node.type === "h2"
    && node.children?.[0] === "开场白还有未保存的修改"));
});

test("unsaved starting-package changes guard closing the continuous workspace", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let closed = 0;
  const close = () => { closed += 1; };
  let tree = await renderWorkspace(harness, close);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness, close);
  let scene = await renderChildComponent(harness, tree);
  const nameField = findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-name");
  nameField.props.onChange({ target: { value: "尚未保存的称呼" } });
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  tree = await renderWorkspace(harness, close);

  const closeButton = findElement(tree, node =>
    node.type === "button" && node.children?.[0] === "返回酒馆");
  closeButton.props.onClick();
  tree = await renderWorkspace(harness, close);
  assert.ok(findElement(tree, node =>
    node.type === "h2"
    && node.children?.[0] === "起始包还有未保存的修改"));
  assert.equal(closed, 0);

  findElement(tree, node =>
    node.type === "button" && node.children?.[0] === "继续编辑").props.onClick();
  tree = await renderWorkspace(harness, close);
  assert.equal(findElement(tree, node =>
    node.type === "h2"
    && node.children?.[0] === "起始包还有未保存的修改"), null);
  assert.equal(closed, 0);

  closeButton.props.onClick();
  tree = await renderWorkspace(harness, close);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "放弃修改并返回酒馆").props.onClick();
  assert.equal(closed, 1);
});

test("confirmation dialogs trap Tab, close with Escape, and restore focus", () => {
  let listener = null;
  let removed = 0;
  let dismissed = 0;
  const previous = {
    isConnected: true,
    focused: 0,
    focus() { this.focused += 1; },
  };
  const first = {
    focused: 0,
    focus() { this.focused += 1; document.activeElement = this; },
  };
  const last = {
    focused: 0,
    focus() { this.focused += 1; document.activeElement = this; },
  };
  const document = {
    activeElement: previous,
    addEventListener(type, callback) {
      assert.equal(type, "keydown");
      listener = callback;
    },
    removeEventListener(type, callback) {
      assert.equal(type, "keydown");
      assert.equal(callback, listener);
      removed += 1;
    },
  };
  const dialog = {
    contains(element) {
      return element === first || element === last || element === dialog;
    },
    focus() { document.activeElement = this; },
    querySelectorAll() {
      return [first, last];
    },
  };

  const cleanup = installDialogFocusTrap(document, dialog, () => {
    dismissed += 1;
  });
  assert.equal(first.focused, 1);

  listener({
    key: "Tab",
    shiftKey: true,
    preventDefault() { this.defaultPrevented = true; },
  });
  assert.equal(last.focused, 1);

  listener({
    key: "Tab",
    shiftKey: false,
    preventDefault() { this.defaultPrevented = true; },
  });
  assert.equal(first.focused, 2);

  document.activeElement = last;
  listener({
    key: "Tab",
    shiftKey: false,
    preventDefault() { this.defaultPrevented = true; },
  });
  assert.equal(first.focused, 3);

  listener({
    key: "Escape",
    preventDefault() { this.defaultPrevented = true; },
    stopImmediatePropagation() { this.immediateStopped = true; },
    stopPropagation() { this.propagationStopped = true; },
  });
  assert.equal(dismissed, 1);

  cleanup();
  assert.equal(removed, 1);
  assert.equal(previous.focused, 1);
});

test("choosing the native opening closes the workspace and reports the decision change", async () => {
  const harness = createHarness();
  let closed = 0;
  const tree = await renderWorkspace(harness, () => { closed += 1; });
  const native = findElement(tree, node =>
    node.type === "button" && node.props?.["data-opening-mode"] === "native");
  await native.props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  await renderWorkspace(harness, () => { closed += 1; });
  assert.equal(harness.decisionChanges, 1);
  assert.equal(closed, 1);
});

test("Stage 3 requests AI residual candidates and never saves an accepted value automatically", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  let tree = await renderWorkspace(harness);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "继续编排起始包 →").props.onClick();
  tree = await renderWorkspace(harness);
  let scene = await renderChildComponent(harness, tree);

  const name = findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-name");
  name.props.onChange({ target: { value: "林" } });
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  await findElement(scene.tree, node =>
    node.type === "button"
    && node.children?.[0] === "保存起始包草稿").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);

  const generate = findElement(scene.tree, node =>
    node.type === "button" && node.props?.["data-ai-generate"] === "true");
  assert.ok(generate);
  assert.equal(generate.props.disabled, false);
  await generate.props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  assert.equal(
    harness.calls.filter(call => call.args.op === "generateResidualCandidates").length,
    1,
  );
  assert.ok(findElement(scene.tree, node =>
    node.props?.["data-ai-candidate-id"] === "ai-candidate:time"));

  const saveCallsBeforeAccept = harness.calls.filter(
    call => call.args.op === "saveSceneDraft",
  ).length;
  await findElement(scene.tree, node =>
    node.type === "button"
    && node.props?.["data-ai-accept"] === "ai-candidate:time").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  scene.tree = await harness.React.render(scene.element.type, scene.element.props);
  assert.equal(findElement(scene.tree, node =>
    node.type === "input" && node.props?.id === "flow-scene-time").props.value,
    "清晨");
  assert.equal(
    harness.calls.filter(call => call.args.op === "saveSceneDraft").length,
    saveCallsBeforeAccept,
  );

  await findElement(scene.tree, node =>
    node.type === "button"
    && node.children?.[0] === "保存起始包草稿").props.onClick();
  const saveCall = harness.calls.filter(
    call => call.args.op === "saveSceneDraft",
  ).at(-1);
  assert.equal(saveCall.args.values.scene.time, "清晨");
});

test("Stage 5 freezes and Stage 6 fails closed without a real engine adapter", async () => {
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
  });
  const handoff = await renderFrozenHandoff(harness);
  assert.equal(handoff.element.props.visible, true);
  assert.ok(findElement(handoff.tree, node =>
    node.props?.["data-handoff-status"] === "unavailable"));
  assert.ok(findElement(handoff.tree, node =>
    node.props?.["data-handoff-kind"] === "unavailable"));
  assert.ok(findElement(handoff.tree, node =>
    node.props?.["data-handoff-unavailable"] === "true"));
  assert.equal(findElement(handoff.tree, node =>
    node.props?.["data-handoff-consume"] === "true"), null);
  assert.ok(findElement(handoff.tree, node =>
    node.type === "p" && typeof node.children?.[0] === "string"
    && node.children[0].includes("当前宿主没有可用的 GameMode handoff 接口")));
});

test("Stage 6 hands a frozen opening to a third-party host GameMode and closes into it", async () => {
  let closed = 0;
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    thirdPartyHandoff: true,
    hostHandoffAvailable: true,
  });
  let handoff = await renderFrozenHandoff(harness, () => {
    closed += 1;
  });
  assert.ok(findElement(handoff.tree, node =>
    node.props?.["data-handoff-status"] === "ready"));
  assert.ok(findElement(handoff.tree, node =>
    node.props?.["data-handoff-kind"] === "third-party"));
  await findElement(handoff.tree, node =>
    node.type === "button"
    && node.props?.["data-handoff-consume"] === "true").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  handoff.tree = await harness.React.render(
    handoff.element.type,
    handoff.element.props,
  );
  assert.ok(findElement(handoff.tree, node =>
    node.props?.["data-handoff-status"] === "consumed"));
  assert.ok(findElement(handoff.tree, node =>
    node.props?.["data-handoff-host-proof"] === "true"
    && node.children?.[0].includes("third-party:life-sim")
    && node.children[0].includes("revision 1 / 1")));
  assert.equal(findElement(handoff.tree, node =>
    node.props?.["data-scene-runtime-enter"] === "true"), null);
  const enterHost = findElement(handoff.tree, node =>
    node.type === "button"
    && node.props?.["data-host-game-mode-enter"] === "true");
  assert.ok(enterHost);
  enterHost.props.onClick();
  assert.equal(closed, 1);
});

test("an active host GameMode reopens the handoff receipt instead of setup stages", async () => {
  const frozenOpening = frozenOpeningResult();
  const handoffReceipt = hostHandoffReceipt(frozenOpening);
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    thirdPartyHandoff: true,
    hostHandoffAvailable: true,
    entryRuntimeState: "host-game-mode",
    frozenOpening,
    handoffReceipt,
  });
  const rendered = await renderLifecycleComponent(harness);
  let tree = rendered.tree;
  let handoffElement = null;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await new Promise(resolve => setImmediate(resolve));
    tree = await rendered.rerender();
    handoffElement = findElement(tree, node =>
      typeof node.type === "function"
      && node.props?.visible === true
      && typeof node.props?.onEnterHost === "function");
    if (handoffElement) {
      break;
    }
  }
  assert.ok(handoffElement);
  const currentRail = findElement(tree, node =>
    node.type === "button"
    && node.props?.className === "flyleaf-flow__rail-step"
    && node.props?.["aria-current"] === "step");
  assert.equal(currentRail.children[0].children[0], "C2");
  assert.equal(findElement(tree, node =>
    node.type === "h1"
    && node.children?.[0] === "把这一局，落到一个具体的地方。"), null);

  let handoffTree = null;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    handoffTree = await harness.React.render(
      handoffElement.type,
      handoffElement.props,
    );
    if (findElement(handoffTree, node =>
      node.type === "h1"
      && node.children?.[0] === "把已冻结的开局，交给目标引擎。")) {
      break;
    }
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.ok(findElement(handoffTree, node =>
    node.type === "h1"
    && node.children?.[0] === "把已冻结的开局，交给目标引擎。"));
  assert.ok(findElement(handoffTree, node =>
    node.props?.["data-handoff-status"] === "consumed"));
  assert.ok(findElement(handoffTree, node =>
    node.props?.["data-handoff-host-proof"] === "true"
    && node.children?.[0].includes("third-party:life-sim")
    && node.children[0].includes("revision 1 / 2")));
  assert.ok(findElement(handoffTree, node =>
    node.props?.["data-host-game-mode-enter"] === "true"));
});

test("active host GameMode analysis failure stays out of setup stages and retries", async () => {
  const frozenOpening = frozenOpeningResult();
  const handoffReceipt = hostHandoffReceipt(frozenOpening);
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    thirdPartyHandoff: true,
    hostHandoffAvailable: true,
    entryRuntimeState: "host-game-mode",
    frozenOpening,
    handoffReceipt,
    analysisError: "临时无法读取人物卡",
  });
  const rendered = await renderLifecycleComponent(harness);
  let tree = rendered.tree;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await new Promise(resolve => setImmediate(resolve));
    tree = await rendered.rerender();
    if (findElement(tree, node =>
      node.props?.["data-opening-resume-error"] === "true")) {
      break;
    }
  }
  assert.ok(findElement(tree, node =>
    node.props?.["data-opening-resume-error"] === "true"));
  assert.equal(findElement(tree, node =>
    node.props?.className === "flyleaf-flow__rail-step"), null);
  assert.equal(findElement(tree, node =>
    node.type === "h1"
    && node.children?.[0] === "我们读到了怎样的世界？"), null);
  assert.ok(findElement(tree, node =>
    node.type === "p"
    && node.children?.[0] === "临时无法读取人物卡"));

  harness.setAnalysisError(null);
  findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "重新读取").props.onClick();
  let handoffElement = null;
  for (let attempt = 0; attempt < 16; attempt += 1) {
    await new Promise(resolve => setImmediate(resolve));
    tree = await rendered.rerender();
    handoffElement = findElement(tree, node =>
      typeof node.type === "function"
      && node.props?.visible === true
      && typeof node.props?.onEnterHost === "function");
    if (handoffElement) break;
  }
  assert.ok(handoffElement);
  const currentRail = findElement(tree, node =>
    node.type === "button"
    && node.props?.className === "flyleaf-flow__rail-step"
    && node.props?.["aria-current"] === "step");
  assert.equal(currentRail.children[0].children[0], "C2");

  let handoffTree = null;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    handoffTree = await harness.React.render(
      handoffElement.type,
      handoffElement.props,
    );
    if (findElement(handoffTree, node =>
      node.props?.["data-handoff-status"] === "consumed")) {
      break;
    }
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.ok(findElement(handoffTree, node =>
    node.props?.["data-handoff-status"] === "consumed"));
});

test("handoff classification keeps own Runtime, third-party adapters, and unavailable distinct", () => {
  assert.deepEqual(
    classifyOpeningHandoff({
      status: "consumed",
      receipt: {
        adapter: { adapterId: "flyleaf.scene-runtime" },
        engine: { gameMode: "scene-runtime" },
      },
    }),
    {
      kind: "own-runtime",
      activeAdapterId: "flyleaf.scene-runtime",
      ownRuntime: true,
      thirdPartyAdapter: false,
    },
  );
  assert.deepEqual(
    classifyOpeningHandoff({
      status: "ready",
      adapter: { adapterId: "example.third-party-game" },
      availableAdapters: [{
        adapterId: "example.third-party-game",
        version: "1.0.0",
      }],
    }),
    {
      kind: "third-party",
      activeAdapterId: "example.third-party-game",
      ownRuntime: false,
      thirdPartyAdapter: true,
    },
  );
  assert.equal(
    classifyOpeningHandoff({ status: "unavailable" }).kind,
    "unavailable",
  );
  assert.equal(classifyOpeningHandoff({ status: "ready" }).kind, "unresolved");
});

test("Runtime restores as a standalone dual-mode workspace without opening stages", async () => {
  let closed = 0;
  const harness = createHarness({
    decision: {
      schemaVersion: 1,
      mode: "scene",
      status: "draft",
      cardId: "cards/a",
      cardRevision: 2,
    },
    runtimeSession: runtimeSessionResult(),
  });
  let tree = await renderWorkspace(harness, () => {
    closed += 1;
  });
  assert.ok(findElement(tree, node =>
    node.type === "main"
    && node.props?.["data-runtime-workspace"] === "true"));
  let main = findElement(tree, node =>
    node.type === "main" && node.props?.["data-runtime-workspace"] === "true");
  assert.equal(main.props?.["data-runtime-view-mode"], "book");
  assert.ok(findElement(tree, node =>
    node.props?.["data-runtime-art-slot"] === "stage"));
  assert.ok(findElement(tree, node =>
    node.props?.["data-runtime-reading"] === "true"));
  assert.equal(allElements(tree, node =>
    node.props?.["data-scene-runtime-action-hint"]).length, 0);
  assert.equal(findElement(tree, node =>
    node.type === "div"
    && node.props?.className === "flyleaf-runtime__action-hints"), null);
  assert.ok(findElement(tree, node =>
    node.props?.["data-scene-runtime-status"] === "active"
    && node.props?.["data-scene-runtime-revision"] === 1));
  assert.ok(findElement(tree, node =>
    node.props?.["data-scene-runtime-opening"] === "true"
    && node.type === "article"));
  assert.ok(findElement(tree, node =>
    node.type === "p"
    && node.children?.[0] === "清晨，旅店刚刚开门。"));
  assert.equal(allElements(tree, node =>
    node.type === "button"
    && node.props?.className === "flyleaf-flow__rail-step").length, 6 - 6);
  assert.equal(findElement(tree, node =>
    node.type === "span"
    && typeof node.children?.[0] === "string"
    && node.children[0].includes("Stage 07")), null);
  assert.equal(findElement(tree, node =>
    node.type === "h1"
    && node.children?.[0] === "这一局，正在发生。"), null);

  const stageButton = findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-runtime-mode"] === "stage");
  assert.ok(stageButton);
  assert.equal(stageButton.props?.["aria-pressed"], false);
  stageButton.props.onClick();
  tree = await renderWorkspace(harness, () => {
    closed += 1;
  });
  main = findElement(tree, node =>
    node.type === "main" && node.props?.["data-runtime-workspace"] === "true");
  assert.equal(main.props?.["data-runtime-view-mode"], "stage");
  assert.equal(findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-runtime-mode"] === "stage").props?.["aria-pressed"], true);

  const exit = findElement(tree, node =>
    node.type === "button" && node.children?.[0] === "返回酒馆");
  assert.ok(exit);
  exit.props.onClick();
  assert.equal(closed, 1);
});

test("Runtime state console is collapsed by default and switches between information modules", async () => {
  const harness = createHarness({
    runtimeSession: runtimeSessionResult(),
  });
  let tree = await renderWorkspace(harness);
  assert.equal(findElement(tree, node =>
    node.props?.["data-runtime-panel"]), null);
  assert.equal(
    findElement(tree, node =>
      node.props?.className === "flyleaf-runtime__workspace")
      ?.props?.["data-console-open"],
    "false",
  );
  const toggle = findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-runtime-panel-toggle"] === "true");
  assert.ok(toggle);
  assert.equal(toggle.props?.["data-runtime-focus-target"], "toggle");
  assert.equal(toggle.props?.["aria-expanded"], false);
  toggle.props.onClick();
  tree = await renderWorkspace(harness, () => {
    throw new Error("panel toggle must not close the overlay");
  });
  assert.ok(findElement(tree, node =>
    node.props?.["data-runtime-panel"] === "scene"));
  let consolePanel = findElement(tree, node =>
    node.props?.["data-runtime-panel"] === "scene");
  assert.equal(consolePanel.props?.["aria-labelledby"],
    "flyleaf-runtime-console-title");
  assert.equal(consolePanel.props?.tabIndex, -1);
  assert.equal(findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-runtime-panel-tab"] === "scene")
    .props?.["aria-pressed"], true);
  assert.equal(
    findElement(tree, node =>
      node.props?.className === "flyleaf-runtime__workspace")
      ?.props?.["data-console-open"],
    "true",
  );
  assert.ok(findElement(tree, node =>
    node.type === "h3"
    && node.children?.[0] === "当前场景"));

  const castTab = findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-runtime-panel-tab"] === "cast");
  assert.ok(castTab);
  castTab.props.onClick();
  tree = await renderWorkspace(harness);
  consolePanel = findElement(tree, node =>
    node.props?.["data-runtime-panel"] === "cast");
  assert.ok(consolePanel);
  assert.ok(findElement(consolePanel, node =>
    node.type === "span" && node.children?.[0] === "旧友"));
  assert.ok(findElement(consolePanel, node =>
    node.type === "dd" && node.children?.[0] === "久别重逢"));

  const stateTab = findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-runtime-panel-tab"] === "state");
  stateTab.props.onClick();
  tree = await renderWorkspace(harness);
  consolePanel = findElement(tree, node =>
    node.props?.["data-runtime-panel"] === "state");
  assert.ok(findElement(consolePanel, node =>
    node.type === "dt" && node.children?.[0] === "scene.turn"));
  assert.ok(findElement(consolePanel, node =>
    node.type === "dt" && node.children?.[0] === "scene.lastAction"));

  const recordTab = findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-runtime-panel-tab"] === "record");
  recordTab.props.onClick();
  tree = await renderWorkspace(harness);
  consolePanel = findElement(tree, node =>
    node.props?.["data-runtime-panel"] === "record");
  assert.ok(findElement(consolePanel, node =>
    node.type === "h3"
    && node.children?.[0] === "冻结与版本"));
  assert.ok(findElement(consolePanel, node =>
    node.type === "p"
    && typeof node.children?.[0] === "string"
    && node.children[0].includes("不是存档列表")));

  const closePanel = findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-runtime-panel-close"] === "true");
  assert.ok(closePanel);
  closePanel.props.onClick();
  tree = await renderWorkspace(harness);
  assert.equal(findElement(tree, node =>
    node.props?.["data-runtime-panel"]), null);
  assert.equal(
    findElement(tree, node =>
      node.props?.className === "flyleaf-runtime__workspace")
      ?.props?.["data-console-open"],
    "false",
  );
});

test("Runtime book workspace renders a spine, manuscript, and only projected facts", async () => {
  const harness = createHarness({
    runtimeSession: runtimeSessionResult(),
  });
  let tree = await renderWorkspace(harness);
  const spine = findElement(tree, node =>
    node.props?.className === "flyleaf-runtime__spine");
  assert.ok(spine);
  assert.ok(findElement(spine, node =>
    node.props?.["data-runtime-spine-turn"] === 0
    && node.children?.[0] === "卷首"));
  assert.equal(allElements(spine, node =>
    node.props?.["data-runtime-spine-tab"]).length, 5);

  const manuscript = findElement(tree, node =>
    node.props?.className === "flyleaf-runtime__manuscript");
  assert.ok(manuscript);
  assert.ok(findElement(manuscript, node =>
    node.type === "h1" && node.children?.[0] === "海边旅店"));
  assert.ok(findElement(manuscript, node =>
    node.type === "p" && node.children?.[0] === "清晨，旅店刚刚开门。"));
  assert.ok(findElement(manuscript, node =>
    node.type === "span" && node.children?.[0] === "玩家：林"));
  assert.ok(findElement(manuscript, node =>
    node.type === "span" && node.children?.[0] === "在场：旧友"));

  const renderedText = textContent(tree);
  assert.equal(renderedText.includes("卷三"), false);
  assert.equal(renderedText.includes("雨夜"), false);
  assert.equal(renderedText.includes("沈岚"), false);
  assert.equal(renderedText.includes("周叔"), false);

  const toggle = findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-runtime-panel-toggle"] === "true");
  toggle.props.onClick();
  tree = await renderWorkspace(harness);
  const panel = findElement(tree, node =>
    node.props?.["data-runtime-panel"] === "scene");
  assert.ok(panel);
  assert.ok(findElement(panel, node =>
    node.props?.className === "flyleaf-runtime__console-summary"));
  assert.ok(findElement(panel, node =>
    node.type === "h3" && node.children?.[0] === "本局进度"));
  assert.equal(textContent(panel).includes("声望"), false);
  assert.equal(textContent(panel).includes("银两"), false);
});

test("Runtime side dock opens modules and the resizer adjusts rail width", async () => {
  const harness = createHarness({
    runtimeSession: runtimeSessionResult(),
  });
  let tree = await renderWorkspace(harness);
  const dock = findElement(tree, node =>
    node.props?.["data-runtime-side-dock"] === "true");
  assert.ok(dock);
  assert.equal(allElements(dock, node =>
    node.props?.["data-runtime-open-tab"]).length, 5);

  const terminalShortcut = findElement(dock, node =>
    node.props?.["data-runtime-open-tab"] === "terminal");
  assert.ok(terminalShortcut);
  assert.equal(
    terminalShortcut.props?.["data-runtime-focus-target"],
    "dock-terminal",
  );
  terminalShortcut.props.onClick();
  tree = await renderWorkspace(harness);
  assert.ok(findElement(tree, node =>
    node.props?.["data-runtime-panel"] === "terminal"));
  assert.equal(findElement(tree, node =>
    node.props?.["data-runtime-side-dock"] === "true"), null);

  const resizer = findElement(tree, node =>
    node.props?.["data-runtime-resizer"] === "true");
  assert.ok(resizer);
  resizer.props.onKeyDown({
    key: "ArrowLeft",
    preventDefault() {},
  });
  tree = await renderWorkspace(harness);
  assert.equal(findElement(tree, node =>
    node.props?.className === "flyleaf-runtime__workspace")
    .props.style["--runtime-rail-width"], "462px");

  const spineCast = findElement(tree, node =>
    node.props?.["data-runtime-spine-tab"] === "cast");
  assert.ok(spineCast);
  spineCast.props.onClick();
  tree = await renderWorkspace(harness);
  assert.ok(findElement(tree, node =>
    node.props?.["data-runtime-panel"] === "cast"));

  const closePanel = findElement(tree, node =>
    node.props?.["data-runtime-panel-close"] === "true");
  assert.ok(closePanel);
  closePanel.props.onClick();
  tree = await renderWorkspace(harness);
  assert.equal(
    findElement(tree, node =>
      node.props?.className === "flyleaf-runtime__workspace")
      ?.props?.["data-console-open"],
    "false",
  );
  assert.ok(findElement(tree, node =>
    node.props?.["data-runtime-open-tab"] === "terminal"
    && node.props?.["data-runtime-focus-target"] === "dock-terminal"));
});

test("Runtime terminal phone stays read-only and renders real Session projections", async () => {
  const session = runtimeSessionResult({
    revision: 2,
    variables: {
      scene: {
        turn: 1,
        lastAction: "推门进去",
      },
    },
    turns: [{
      turnNumber: 1,
      action: "推门进去",
      narrative: "门后亮起了灯。",
      at: 101,
    }],
    stateDigest: "sha256:" + "4".repeat(64),
  });
  const harness = createHarness({ runtimeSession: session });
  let tree = await renderWorkspace(harness);
  const terminalShortcut = findElement(tree, node =>
    node.props?.["data-runtime-open-tab"] === "terminal");
  terminalShortcut.props.onClick();
  tree = await renderWorkspace(harness);

  const phone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  assert.ok(phone);
  assert.ok(findElement(phone, node =>
    node.props?.["data-runtime-phone-view"] === "home"));
  assert.ok(findElement(phone, node =>
    node.props?.className === "flyleaf-runtime__phone-clock"
    && node.children?.[0] === "清晨"));
  assert.ok(findElement(phone, node =>
    node.props?.className === "flyleaf-runtime__phone-date"
    && node.children?.[0] === "海边旅店 · 第 1 回合"));
  assert.equal(allElements(phone, node =>
    ["INPUT", "TEXTAREA"].includes(node.type)).length, 0);
  assert.equal(textContent(phone).includes("雨夜"), false);

  const messagesShortcut = findElement(phone, node =>
    node.props?.["data-runtime-phone-app"] === "messages");
  messagesShortcut.props.onClick();
  tree = await renderWorkspace(harness);
  let activePhone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  let messagesView = findElement(activePhone, node =>
    node.props?.["data-runtime-phone-view"] === "messages");
  assert.ok(messagesView);
  assert.ok(textContent(messagesView).includes("尚未声明通讯投影"));
  assert.equal(textContent(messagesView).includes("雨停之前别走远"), false);

  const phoneHome = findElement(activePhone, node =>
    node.props?.className === "flyleaf-runtime__phone-homebar");
  phoneHome.props.onClick();
  tree = await renderWorkspace(harness);
  activePhone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  const notesShortcut = findElement(activePhone, node =>
    node.props?.["data-runtime-phone-app"] === "notes");
  notesShortcut.props.onClick();
  tree = await renderWorkspace(harness);
  activePhone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  const notesView = findElement(activePhone, node =>
    node.props?.["data-runtime-phone-view"] === "notes");
  assert.ok(notesView);
  const notesText = textContent(notesView);
  assert.ok(notesText.includes("冻结开场"));
  assert.ok(notesText.includes("清晨，旅店刚刚开门。"));
  assert.ok(notesText.includes("第 1 回 · 推门进去"));
  assert.ok(notesText.includes("门后亮起了灯。"));

  const homeAgain = findElement(activePhone, node =>
    node.props?.className === "flyleaf-runtime__phone-homebar");
  homeAgain.props.onClick();
  tree = await renderWorkspace(harness);
  activePhone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  const recordShortcut = findElement(activePhone, node =>
    node.props?.["data-runtime-phone-app"] === "record");
  assert.ok(recordShortcut);
  recordShortcut.props.onClick();
  tree = await renderWorkspace(harness);
  activePhone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  const recordView = findElement(activePhone, node =>
    node.props?.["data-runtime-phone-view"] === "record");
  assert.ok(recordView);
  const recordText = textContent(recordView);
  assert.ok(recordText.includes("0.1.0 · release:1"));
  assert.ok(recordText.includes("sha256:" + "1".repeat(64)));
  assert.ok(recordText.includes("sha256:" + "4".repeat(64)));
});

test("Runtime terminal renders declared read-only messages and fails closed on invalid projections", async () => {
  const session = runtimeSessionResult({
    revision: 2,
    variables: {
      scene: {
        turn: 1,
        lastAction: "走到码头",
      },
    },
    terminalProjectionStatus: "available",
    terminalProjection: {
      schemaVersion: 1,
      contacts: [
        { contactId: "contact-1", displayName: "旧友" },
        { contactId: "contact-2", displayName: "旅店掌柜" },
      ],
      messages: [
        {
          messageId: "message-1",
          contactId: "contact-1",
          direction: "incoming",
          text: "今晚别走远。\n我去码头。",
          time: "22:10",
          turn: 1,
        },
        {
          messageId: "message-2",
          contactId: "contact-2",
          direction: "outgoing",
          text: "知道了。",
          turn: 2,
        },
      ],
    },
  });
  const harness = createHarness({ runtimeSession: session });
  let tree = await renderWorkspace(harness);
  const terminalShortcut = findElement(tree, node =>
    node.props?.["data-runtime-open-tab"] === "terminal");
  terminalShortcut.props.onClick();
  tree = await renderWorkspace(harness);
  let phone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  const messagesShortcut = findElement(phone, node =>
    node.props?.["data-runtime-phone-app"] === "messages");
  messagesShortcut.props.onClick();
  tree = await renderWorkspace(harness);
  phone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  const view = findElement(phone, node =>
    node.props?.["data-runtime-phone-view"] === "messages");
  const viewText = textContent(view);
  assert.ok(viewText.includes("通讯录"));
  assert.ok(viewText.includes("旧友、旅店掌柜"));
  assert.ok(viewText.includes("来自 旧友"));
  assert.ok(viewText.includes("今晚别走远。"));
  assert.ok(viewText.includes("我去码头。"));
  assert.ok(viewText.includes("22:10"));
  assert.ok(viewText.includes("第 1 回合"));
  assert.ok(viewText.includes("发给 旅店掌柜"));
  assert.ok(viewText.includes("知道了。"));
  assert.equal(allElements(view, node =>
    ["INPUT", "TEXTAREA", "SCRIPT"].includes(node.type)).length, 0);
  assert.equal(allElements(view, node =>
    node.type === "button" && textContent(node).includes("发送")).length, 0);

  const emptyHarness = createHarness({
    runtimeSession: runtimeSessionResult({
      terminalProjectionStatus: "available",
      terminalProjection: {
        schemaVersion: 1,
        contacts: [],
        messages: [],
      },
    }),
  });
  tree = await renderWorkspace(emptyHarness);
  findElement(tree, node =>
    node.props?.["data-runtime-open-tab"] === "terminal").props.onClick();
  tree = await renderWorkspace(emptyHarness);
  phone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  findElement(phone, node =>
    node.props?.["data-runtime-phone-app"] === "messages").props.onClick();
  tree = await renderWorkspace(emptyHarness);
  phone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  const emptyView = findElement(phone, node =>
    node.props?.["data-runtime-phone-view"] === "messages");
  assert.ok(textContent(emptyView).includes("暂无通讯记录"));

  const unavailableHarness = createHarness({
    runtimeSession: runtimeSessionResult({
      terminalProjectionStatus: "unavailable",
      terminalProjection: null,
    }),
  });
  tree = await renderWorkspace(unavailableHarness);
  findElement(tree, node =>
    node.props?.["data-runtime-open-tab"] === "terminal").props.onClick();
  tree = await renderWorkspace(unavailableHarness);
  phone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  findElement(phone, node =>
    node.props?.["data-runtime-phone-app"] === "messages").props.onClick();
  tree = await renderWorkspace(unavailableHarness);
  phone = findElement(tree, node =>
    node.props?.["data-runtime-phone"] === "true");
  const unavailableView = findElement(phone, node =>
    node.props?.["data-runtime-phone-view"] === "messages");
  assert.ok(textContent(unavailableView).includes("通讯投影暂不可用"));

  const invalidEnvelope = {
    schemaVersion: 1,
    gameId: "game-1",
    available: true,
    session: runtimeSessionResult({
      terminalProjectionStatus: "available",
      terminalProjection: {
        schemaVersion: 1,
        contacts: [],
        messages: [{
          messageId: "message-1",
          contactId: "contact-1",
          direction: "incoming",
          text: "<script>alert(1)</script>",
        }],
      },
    }),
  };
  const invalidHarness = createHarness({
    runtimeReadSequence: [
      invalidEnvelope,
      {
        schemaVersion: 1,
        gameId: "game-1",
        available: true,
        session: runtimeSessionResult(),
      },
    ],
  });
  tree = await renderWorkspace(invalidHarness);
  assert.ok(findElement(tree, node =>
    node.props?.["role"] === "alert"));
  assert.equal(textContent(tree).includes("<script>"), false);
  assert.equal(textContent(tree).includes("alert(1)"), false);
});

test("Runtime applies controlled presentation slots and renders only host asset URLs", async () => {
  const harness = createHarness({
    runtimeSession: runtimeSessionResult({
      presentation: {
        schemaVersion: 1,
        themeId: "mist",
        background: {
          kind: "card-cover",
          status: "available",
          url: "/api/dsh-tavern/card-image?path=cards%2Fone.json",
          mediaType: "image/png",
        },
        portraits: [
          {
            slotId: "portrait-1",
            characterName: "旧友",
            source: "cast-asset",
            status: "available",
            url: "/api/dsh-tavern/cast-asset?card=test&file=old.png",
          },
          {
            slotId: "portrait-2",
            characterName: "陌生人",
            source: "cast-asset",
            status: "available",
            url: "javascript:alert(1)",
          },
        ],
      },
    }),
  });
  let tree = await renderWorkspace(harness);
  const main = findElement(tree, node =>
    node.props?.["data-runtime-workspace"] === "true");
  assert.equal(main.props["data-theme"], "mist");
  assert.equal(main.props["data-presentation-theme"], "mist");
  const background = findElement(tree, node =>
    node.props?.className === "flyleaf-runtime__stage-image");
  assert.ok(background);
  assert.equal(
    background.props.src,
    "/api/dsh-tavern/card-image?path=cards%2Fone.json",
  );
  assert.equal(background.props.alt, "");

  const castShortcut = findElement(tree, node =>
    node.props?.["data-runtime-open-tab"] === "cast");
  castShortcut.props.onClick();
  tree = await renderWorkspace(harness);
  const portraitGrid = findElement(tree, node =>
    node.props?.["data-runtime-portrait-slots"] === "2");
  assert.ok(portraitGrid);
  const portraitImage = findElement(portraitGrid, node =>
    node.type === "img"
    && node.props?.src === "/api/dsh-tavern/cast-asset?card=test&file=old.png");
  assert.ok(portraitImage);
  const unavailable = findElement(portraitGrid, node =>
    node.props?.["data-portrait-status"] === "unavailable");
  assert.ok(unavailable);
  assert.equal(
    JSON.stringify(portraitGrid).includes("javascript:"),
    false,
  );
});

test("Runtime keeps long projected scene fields accessible while bounding chrome", async () => {
  const longTime = "很长的时间".repeat(40);
  const longLocation = "很长的地点".repeat(40);
  const longSituation = "很长的情境".repeat(400);
  const harness = createHarness({
    runtimeSession: runtimeSessionResult({
      scene: {
        protagonist: { displayName: "林", identity: "旅人" },
        scene: {
          location: longLocation,
          time: longTime,
          situation: longSituation,
        },
        cast: ["旧友"],
        relationships: [{ person: "旧友", relation: "久别重逢" }],
      },
    }),
  });
  const tree = await renderWorkspace(harness);
  const deck = findElement(tree, node =>
    node.props?.className === "flyleaf-runtime__manuscript-deck");
  assert.ok(deck);
  assert.equal(deck.props.title, longSituation);
  assert.equal(deck.children[0], longSituation);
  const brandTime = findElement(tree, node =>
    node.type === "small"
    && node.props?.title?.includes(longTime));
  assert.ok(brandTime);

  const toggle = findElement(tree, node =>
    node.props?.["data-runtime-panel-toggle"] === "true");
  toggle.props.onClick();
  const withConsole = await renderWorkspace(harness);
  const panel = findElement(withConsole, node =>
    node.props?.["data-runtime-panel"] === "scene");
  assert.ok(panel);
  const panelText = textContent(panel);
  assert.ok(panelText.includes(longLocation));
  assert.ok(panelText.includes(longTime));
  assert.ok(panelText.includes(longSituation));
});

test("Runtime unavailable state retries into a recovered session", async () => {
  const readyEnvelope = {
    schemaVersion: 1,
    gameId: "game-1",
    available: true,
    session: runtimeSessionResult(),
  };
  const harness = createHarness({
    runtimeReadSequence: [
      readyEnvelope,
      { schemaVersion: 1, gameId: "game-1", available: false, session: null },
      readyEnvelope,
    ],
  });
  const rendered = await renderLifecycleComponent(harness);
  assert.ok(findElement(rendered.tree, node =>
    node.type === "strong"
    && node.children?.[0] === "这一局没有可恢复的 Runtime。"));
  const retry = findElement(rendered.tree, node =>
    node.type === "button" && node.children?.[0] === "重新读取");
  assert.ok(retry);
  retry.props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  rendered.tree = await rendered.rerender();
  assert.ok(findElement(rendered.tree, node =>
    node.props?.["data-scene-runtime-status"] === "active"));
  assert.ok(findElement(rendered.tree, node =>
    node.type === "p"
    && node.children?.[0] === "清晨，旅店刚刚开门。"));
});

test("Runtime read failure stays retryable without fabricating a session", async () => {
  const readyEnvelope = {
    schemaVersion: 1,
    gameId: "game-1",
    available: true,
    session: runtimeSessionResult(),
  };
  const harness = createHarness({
    runtimeReadSequence: [
      readyEnvelope,
      { error: "Runtime 读取暂时不可用" },
      readyEnvelope,
    ],
  });
  const rendered = await renderLifecycleComponent(harness);
  assert.ok(findElement(rendered.tree, node =>
    node.props?.["role"] === "alert"
    && node.children?.[0] === "Runtime 读取暂时不可用"));
  assert.equal(findElement(rendered.tree, node =>
    node.props?.["data-scene-runtime-status"] === "active"), null);
  const retry = findElement(rendered.tree, node =>
    node.type === "button" && node.children?.[0] === "重新读取");
  assert.ok(retry);
  retry.props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  rendered.tree = await rendered.rerender();
  assert.ok(findElement(rendered.tree, node =>
    node.props?.["data-scene-runtime-status"] === "active"));
});

test("Runtime submits one action as the next floor without losing the frozen opening", async () => {
  const harness = createHarness({
    runtimeSession: runtimeSessionResult(),
  });
  let tree = await renderWorkspace(harness);
  const input = findElement(tree, node =>
    node.type === "textarea" && node.props?.id === "flow-runtime-action");
  assert.ok(input);
  input.props.onChange({ target: { value: "推门进去" } });
  tree = await renderWorkspace(harness);
  const submit = findElement(tree, node =>
    node.type === "button"
    && node.props?.["data-scene-runtime-submit"] === "true");
  assert.ok(submit);
  assert.equal(submit.props.disabled, false);
  const form = findElement(tree, node =>
    node.type === "form"
    && node.props?.className === "flyleaf-runtime__composer");
  assert.ok(form);
  await form.props.onSubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  tree = await renderWorkspace(harness);

  const advance = harness.calls.find(call =>
    call.args.op === "sceneRuntime.advance");
  assert.deepEqual(advance?.args, {
    op: "sceneRuntime.advance",
    gameId: "game-1",
    expectedRevision: 1,
    action: "推门进去",
  });
  assert.ok(findElement(tree, node =>
    node.props?.["data-scene-runtime-opening"] === "true"));
  assert.ok(findElement(tree, node =>
    node.props?.["data-scene-runtime-turn"] === 1));
  assert.ok(findElement(tree, node =>
    node.type === "p"
    && node.children?.[0] === "模型续写：推门进去"));
  assert.ok(findElement(tree, node =>
    node.type === "span" && node.children?.[0] === "已推进 1 回合"));
});
