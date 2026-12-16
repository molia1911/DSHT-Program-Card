import { createHash } from "node:crypto";

import {
  OPENING_EXTRACTION_SLOT_CATALOG,
  normalizeOpeningExtractionSlotValue,
} from "./opening-extraction.mjs";

export const OPENING_AI_CANDIDATE_SCHEMA_VERSION = 1;
export const OPENING_AI_PROMPT_VERSION = "opening-ai-residual-v3";
export const OPENING_AI_INPUT_LIMIT = 6000;
export const OPENING_AI_OUTPUT_LIMIT = 3000;
export const OPENING_AI_SLOT_LIMIT = 8;
export const OPENING_AI_CANDIDATE_LIMIT = 12;
export const OPENING_AI_CANDIDATES_PER_SLOT_LIMIT = 3;

export const OPENING_AI_SYSTEM_PROMPT = [
  "你是 DSH Tavern 的开局字段补全器。",
  "你只处理输入中明确列出的残差槽位，只返回 JSON。",
  "不得读取或臆测完整人物卡、整本世界书、玩家隐私或未提供的资料。",
  "不得输出隐藏推理，不得创建新的引擎变量或开场 ID。",
  "每个候选的 evidenceRefIds 必须只来自同一 slotId 的 allowedEvidenceRefIds；禁止跨槽位引用。",
  "value 必须严格符合同一槽位的 valueShape；字符串和 JSON 数组不得互相替代。",
  "证据不足时不要返回该槽位。",
  "玩家称呼与程序变量不得由你补全。",
].join("\n");

const AI_CANDIDATE_STATUSES = Object.freeze([
  "pending",
  "accepted",
  "rejected",
]);
const SLOT_SPECS = new Map(
  OPENING_EXTRACTION_SLOT_CATALOG.map(spec => [spec.slotId, spec]),
);

function aiError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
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

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

function boundedText(value, limit, label, { required = false } = {}) {
  if (typeof value !== "string") {
    throw aiError("OPENING_AI_INVALID", label + " must be a string");
  }
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if (required && !normalized) {
    throw aiError("OPENING_AI_INVALID", label + " is required");
  }
  if (normalized.length > limit) {
    throw aiError("OPENING_AI_INVALID", label + " exceeds " + limit + " characters");
  }
  return normalized;
}

function evidenceRefId(ref) {
  return "evidence:" + sha256(canonicalJson(ref)).slice(7, 31);
}

function sceneDraftValuesForPrompt(sceneDraft) {
  if (!sceneDraft?.values) return null;
  return {
    protagonist: {
      identity: String(sceneDraft.values.protagonist?.identity || "").slice(0, 240),
    },
    scene: {
      location: String(sceneDraft.values.scene?.location || "").slice(0, 240),
      time: String(sceneDraft.values.scene?.time || "").slice(0, 160),
      situation: String(sceneDraft.values.scene?.situation || "").slice(0, 600),
    },
    cast: {
      present: Array.isArray(sceneDraft.values.cast?.present)
        ? sceneDraft.values.cast.present.slice(0, 12).map(value => String(value).slice(0, 120))
        : [],
    },
    relationships: Array.isArray(sceneDraft.values.relationships)
      ? sceneDraft.values.relationships.slice(0, 12).map(value => ({
          person: String(value.person || "").slice(0, 120),
          relation: String(value.relation || "").slice(0, 240),
        }))
      : [],
  };
}

function aiRequestSlots(analysis, sceneDraft) {
  const extraction = analysis?.extraction;
  if (!isPlainObject(extraction)) {
    throw aiError(
      "OPENING_AI_EXTRACTION_REQUIRED",
      "AI residual candidates require the local opening extraction",
    );
  }
  const fields = new Map(extraction.fields.map(field => [field.slotId, field]));
  const current = sceneDraft?.values || null;
  const currentBySlot = {
    "protagonist.identity": current?.protagonist?.identity || "",
    "scene.location": current?.scene?.location || "",
    "scene.time": current?.scene?.time || "",
    "scene.situation": current?.scene?.situation || "",
    "cast.present": current?.cast?.present || [],
    relationships: current?.relationships || [],
    "opening.text": null,
  };
  const slots = [];
  for (const slotId of extraction.aiRequestPlan.neededSlotIds) {
    const field = fields.get(slotId);
    if (!field || field.requiresAi !== true) continue;
    const evidence = [];
    const seen = new Set();
    for (const ref of field.evidenceRefs) {
      const refId = evidenceRefId(ref);
      if (seen.has(refId)) continue;
      seen.add(refId);
      evidence.push({
        refId,
        kind: ref.kind,
        label: String(ref.label || ref.title || ref.field || "").slice(0, 120),
        excerpt: String(ref.excerpt || "").slice(0, 120),
      });
      if (evidence.length >= 3) break;
    }
    if (evidence.length === 0) continue;
    slots.push({
      slotId,
      label: field.label,
      status: field.status,
      currentValue: currentBySlot[slotId] ?? null,
      localCandidates: field.valueCandidates.slice(0, 3).map(candidate => ({
        value: candidate.value,
        confidence: candidate.confidence,
        origin: candidate.origin,
      })),
      valueShape: SLOT_SPECS.get(slotId)?.valueType === "text-list"
        ? 'JSON string array, for example ["Guide"]'
        : SLOT_SPECS.get(slotId)?.valueType === "relationships"
          ? 'JSON object array, each item {"person":"name","relation":"relation"}'
          : "JSON string",
      evidence,
    });
    if (slots.length >= OPENING_AI_SLOT_LIMIT) break;
  }
  return slots;
}

function aiRequestPrompt({ analysis, slots, sceneDraft }) {
  const input = {
    task: "只补全残差开场字段",
    locale: "zh-CN",
    style: analysis.styleProfile?.summary || "",
    currentSceneValues: sceneDraftValuesForPrompt(sceneDraft),
    slots: slots.map(slot => ({
      slotId: slot.slotId,
      label: slot.label,
      status: slot.status,
      currentValue: slot.currentValue,
      localCandidates: slot.localCandidates,
      valueShape: slot.valueShape,
      allowedEvidenceRefIds: slot.evidence.map(item => item.refId),
      evidence: slot.evidence,
    })),
    outputContract: {
      candidates: [{
        slotId: "必须来自 slots",
        value: "严格使用该 slotId 的 valueShape：字符串或数组，不得混用",
        evidenceRefIds: ["只能是同一 slotId 的 allowedEvidenceRefIds 的非空子集"],
        confidence: "0..1",
        rationale: "不超过 240 字",
        warnings: ["可选，最多 3 条"],
      }],
    },
  };
  return [
    "只返回一个 JSON 对象，不要 Markdown 围栏或解释。",
    "没有可靠证据时不返回该槽位。",
    "每个候选的 evidenceRefIds 只能使用同一 slotId 的 allowedEvidenceRefIds，不得跨槽位借用证据。",
    "value 必须严格遵守同一 slotId 的 valueShape；cast.present 必须是 JSON 字符串数组，relationships 必须是 JSON 对象数组。",
    "最多 12 个候选，每个槽位最多 3 个。",
    "输入：",
    JSON.stringify(input),
  ].join("\n");
}

export function buildOpeningAiRequest({ analysis, sceneDraft = null } = {}) {
  if (!isPlainObject(analysis)
    || typeof analysis.analysisId !== "string"
    || !isPlainObject(analysis.card)
    || typeof analysis.card.cardId !== "string"
    || !Number.isSafeInteger(analysis.card.revision)) {
    throw aiError("OPENING_AI_ANALYSIS_REQUIRED", "A current opening analysis is required");
  }
  if (sceneDraft !== null
    && (!isPlainObject(sceneDraft)
      || !Number.isSafeInteger(sceneDraft.revision)
      || sceneDraft.cardId !== analysis.card.cardId)) {
    throw aiError("OPENING_AI_DRAFT_INVALID", "The current scene draft is invalid");
  }
  const slots = aiRequestSlots(analysis, sceneDraft);
  if (slots.length === 0) {
    return {
      schemaVersion: OPENING_AI_CANDIDATE_SCHEMA_VERSION,
      promptVersion: OPENING_AI_PROMPT_VERSION,
      analysisId: analysis.analysisId,
      cardId: analysis.card.cardId,
      cardRevision: analysis.card.revision,
      sceneDraftRevision: sceneDraft?.revision ?? null,
      extractionDigest: analysis.extraction.aiRequestPlan.inputDigest,
      inputDigest: sha256(canonicalJson({
        analysisId: analysis.analysisId,
        cardId: analysis.card.cardId,
        cardRevision: analysis.card.revision,
        sceneDraftRevision: sceneDraft?.revision ?? null,
        extractionDigest: analysis.extraction.aiRequestPlan.inputDigest,
        promptVersion: OPENING_AI_PROMPT_VERSION,
      })),
      neededSlotIds: [],
      slots,
      prompt: "",
      estimatedInputChars: 0,
    };
  }
  const prompt = aiRequestPrompt({ analysis, slots, sceneDraft });
  const estimatedInputChars = OPENING_AI_SYSTEM_PROMPT.length + prompt.length;
  if (estimatedInputChars > OPENING_AI_INPUT_LIMIT) {
    throw aiError(
      "OPENING_AI_INPUT_TOO_LARGE",
      "AI residual request uses " + estimatedInputChars
        + " characters; limit is " + OPENING_AI_INPUT_LIMIT,
    );
  }
  const inputDigest = sha256(canonicalJson({
    analysisId: analysis.analysisId,
    cardId: analysis.card.cardId,
    cardRevision: analysis.card.revision,
    sceneDraftRevision: sceneDraft?.revision ?? null,
    extractionDigest: analysis.extraction.aiRequestPlan.inputDigest,
    promptVersion: OPENING_AI_PROMPT_VERSION,
    slots,
  }));
  return {
    schemaVersion: OPENING_AI_CANDIDATE_SCHEMA_VERSION,
    promptVersion: OPENING_AI_PROMPT_VERSION,
    requestId: "ai-request:" + inputDigest.slice(7, 31),
    analysisId: analysis.analysisId,
    cardId: analysis.card.cardId,
    cardRevision: analysis.card.revision,
    sceneDraftRevision: sceneDraft?.revision ?? null,
    extractionDigest: analysis.extraction.aiRequestPlan.inputDigest,
    inputDigest,
    neededSlotIds: slots.map(slot => slot.slotId),
    slots,
    prompt,
    estimatedInputChars,
  };
}

function parseJsonObject(text) {
  const source = String(text || "").trim();
  if (!source) {
    throw aiError("OPENING_AI_EMPTY_RESPONSE", "AI residual candidate task returned no text");
  }
  const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim();
  const first = source.indexOf("{");
  const last = source.lastIndexOf("}");
  const candidates = [
    source,
    fenced,
    first >= 0 && last > first ? source.slice(first, last + 1) : "",
  ].filter((value, index, values) =>
    Boolean(value) && values.indexOf(value) === index);
  for (const candidate of candidates) {
    try {
      const value = JSON.parse(candidate);
      if (isPlainObject(value)) return value;
    } catch {}
  }
  throw aiError("OPENING_AI_INVALID_JSON", "AI residual candidate task returned invalid JSON");
}

function validEvidenceRefIds(value, allowed) {
  if (!Array.isArray(value)
    || value.length < 1
    || value.length > 3
    || value.some(item => typeof item !== "string" || !allowed.has(item))) {
    throw aiError(
      "OPENING_AI_EVIDENCE_INVALID",
      "AI candidate evidence must reference this request's evidence only",
    );
  }
  return [...new Set(value)];
}

function normalizeCandidate({ raw, slot, allowedEvidence, inputDigest, index }) {
  if (!isPlainObject(raw)) {
    throw aiError("OPENING_AI_CANDIDATE_INVALID", "AI candidate must be an object");
  }
  const allowedKeys = new Set([
    "slotId",
    "value",
    "evidenceRefIds",
    "confidence",
    "rationale",
    "warnings",
  ]);
  if (Object.keys(raw).some(key => !allowedKeys.has(key))) {
    throw aiError("OPENING_AI_CANDIDATE_INVALID", "AI candidate contains unsupported fields");
  }
  if (raw.slotId !== slot.slotId) {
    throw aiError("OPENING_AI_SLOT_UNKNOWN", "AI candidate targets an unknown residual slot");
  }
  const spec = SLOT_SPECS.get(slot.slotId);
  if (!spec) {
    throw aiError("OPENING_AI_SLOT_UNKNOWN", "AI candidate targets an unsupported slot");
  }
  if (spec.valueType === "text"
    && (typeof raw.value !== "string" || raw.value.length > spec.maxLength)) {
    throw aiError(
      "OPENING_AI_CANDIDATE_INVALID",
      "AI candidate text exceeds the slot limit",
    );
  }
  if (spec.valueType === "text-list") {
    if (!Array.isArray(raw.value)
      || raw.value.length > spec.maxItems
      || raw.value.some(value =>
        typeof value !== "string" || value.length > spec.itemMaxLength)) {
      throw aiError(
        "OPENING_AI_CANDIDATE_INVALID",
        "AI candidate list exceeds the slot limits",
      );
    }
  }
  if (spec.valueType === "relationships" && Array.isArray(raw.value)) {
    if (raw.value.length > spec.maxItems
      || raw.value.some(value =>
        !isPlainObject(value)
        || typeof value.person !== "string"
        || value.person.length > 120
        || typeof value.relation !== "string"
        || value.relation.length > 240)) {
      throw aiError(
        "OPENING_AI_CANDIDATE_INVALID",
        "AI candidate relationships exceed the slot limits",
      );
    }
  }
  const value = normalizeOpeningExtractionSlotValue(slot.slotId, raw.value);
  if (value === null) {
    throw aiError("OPENING_AI_CANDIDATE_INVALID", "AI candidate value is empty");
  }
  const evidenceRefIds = validEvidenceRefIds(raw.evidenceRefIds, allowedEvidence);
  const sourceRefs = slot.evidence.filter(item => evidenceRefIds.includes(item.refId));
  if (raw.confidence === undefined
    || typeof raw.confidence !== "number"
    || !Number.isFinite(raw.confidence)
    || raw.confidence < 0
    || raw.confidence > 1) {
    throw aiError("OPENING_AI_CONFIDENCE_INVALID", "AI candidate confidence must be between 0 and 1");
  }
  const rationale = raw.rationale === undefined
    ? ""
    : boundedText(raw.rationale, 240, "AI candidate rationale");
  const warnings = raw.warnings === undefined
    ? []
    : Array.isArray(raw.warnings)
      ? raw.warnings.map((warning, warningIndex) =>
          boundedText(warning, 160, "AI candidate warning " + (warningIndex + 1)),
        )
      : null;
  if (warnings === null || warnings.length > 3) {
    throw aiError("OPENING_AI_CANDIDATE_INVALID", "AI candidate warnings are invalid");
  }
  const candidateId = "ai-candidate:" + sha256(canonicalJson({
    inputDigest,
    slotId: slot.slotId,
    value,
    evidenceRefIds,
    index,
  })).slice(7, 31);
  return {
    candidateId,
    kind: "slot",
    targetSlotId: slot.slotId,
    value,
    sourceRefs,
    confidence: Math.round(raw.confidence * 100) / 100,
    rationale,
    warnings,
    status: "pending",
  };
}

function responseCandidates(payload, slots) {
  const keys = Object.keys(payload);
  if (keys.length === 1 && keys[0] === "candidates") {
    if (!Array.isArray(payload.candidates)) {
      throw aiError("OPENING_AI_PAYLOAD_INVALID", "AI residual payload must contain candidates[]");
    }
    return payload.candidates;
  }
  if (keys.length > 0 && keys.every(key => slots.has(key))) {
    const candidates = [];
    for (const [slotId, value] of Object.entries(payload)) {
      const items = Array.isArray(value) ? value : [value];
      for (const item of items) {
        if (!isPlainObject(item)
          || (item.slotId !== undefined && item.slotId !== slotId)) {
          throw aiError(
            "OPENING_AI_CANDIDATE_INVALID",
            "AI candidate map contains a malformed slot candidate",
          );
        }
        candidates.push({ ...item, slotId });
      }
    }
    return candidates;
  }
  throw aiError(
    "OPENING_AI_PAYLOAD_INVALID",
    "AI residual payload must contain only candidates[] or requested slot keys",
  );
}

export function buildOpeningAiCandidateSet({
  request,
  responseText,
  generatedAt = Date.now(),
} = {}) {
  if (!isPlainObject(request)
    || request.promptVersion !== OPENING_AI_PROMPT_VERSION
    || typeof request.inputDigest !== "string"
    || !Array.isArray(request.slots)) {
    throw aiError("OPENING_AI_REQUEST_INVALID", "AI residual candidate request is invalid");
  }
  if (!Number.isSafeInteger(generatedAt) || generatedAt < 0) {
    throw aiError("OPENING_AI_TIME_INVALID", "AI candidate generatedAt is invalid");
  }
  if (typeof responseText !== "string"
    || responseText.length > OPENING_AI_OUTPUT_LIMIT) {
    throw aiError(
      "OPENING_AI_OUTPUT_TOO_LARGE",
      "AI residual response exceeds " + OPENING_AI_OUTPUT_LIMIT + " characters",
    );
  }
  const payload = parseJsonObject(responseText);
  const slots = new Map(request.slots.map(slot => [slot.slotId, slot]));
  const rawCandidates = responseCandidates(payload, slots);
  if (rawCandidates.length > OPENING_AI_CANDIDATE_LIMIT) {
    throw aiError(
      "OPENING_AI_CANDIDATE_LIMIT",
      "AI residual payload exceeds the candidate limit",
    );
  }
  const counts = new Map();
  const seen = new Set();
  const candidates = [];
  for (const [index, raw] of rawCandidates.entries()) {
    if (!isPlainObject(raw) || typeof raw.slotId !== "string") {
      throw aiError("OPENING_AI_CANDIDATE_INVALID", "AI candidate has no slotId");
    }
    const slot = slots.get(raw.slotId);
    if (!slot) {
      throw aiError("OPENING_AI_SLOT_UNKNOWN", "AI candidate targets an unknown residual slot");
    }
    const allowedEvidence = new Set(slot.evidence.map(item => item.refId));
    const candidate = normalizeCandidate({
      raw,
      slot,
      allowedEvidence,
      inputDigest: request.inputDigest,
      index,
    });
    const dedupeKey = canonicalJson([candidate.targetSlotId, candidate.value]);
    if (seen.has(dedupeKey)) {
      throw aiError("OPENING_AI_CANDIDATE_DUPLICATE", "AI residual payload contains duplicate candidates");
    }
    seen.add(dedupeKey);
    const count = (counts.get(candidate.targetSlotId) || 0) + 1;
    if (count > OPENING_AI_CANDIDATES_PER_SLOT_LIMIT) {
      throw aiError(
        "OPENING_AI_CANDIDATE_LIMIT",
        "AI residual payload exceeds the per-slot candidate limit",
      );
    }
    counts.set(candidate.targetSlotId, count);
    candidates.push(candidate);
  }
  const candidateSet = {
    schemaVersion: OPENING_AI_CANDIDATE_SCHEMA_VERSION,
    revision: 1,
    candidateSetId: "ai-candidates:" + sha256(canonicalJson({
      inputDigest: request.inputDigest,
      generatedAt,
      candidates,
    })).slice(7, 31),
    requestId: request.requestId,
    inputDigest: request.inputDigest,
    promptVersion: request.promptVersion,
    analysisId: request.analysisId,
    cardId: request.cardId,
    cardRevision: request.cardRevision,
    sceneDraftRevision: request.sceneDraftRevision,
    extractionDigest: request.extractionDigest,
    generatedAt,
    updatedAt: generatedAt,
    candidates,
  };
  validateOpeningAiCandidateSet(candidateSet);
  return candidateSet;
}

export function validateOpeningAiCandidateSet(value) {
  if (value === null) return true;
  if (!isPlainObject(value)) {
    throw aiError("OPENING_AI_CANDIDATE_SET_INVALID", "AI candidate set must be an object or null");
  }
  const expected = [
    "schemaVersion",
    "revision",
    "candidateSetId",
    "requestId",
    "inputDigest",
    "promptVersion",
    "analysisId",
    "cardId",
    "cardRevision",
    "sceneDraftRevision",
    "extractionDigest",
    "generatedAt",
    "updatedAt",
    "candidates",
  ].sort();
  if (canonicalJson(Object.keys(value).sort()) !== canonicalJson(expected)) {
    throw aiError("OPENING_AI_CANDIDATE_SET_INVALID", "AI candidate set has unsupported fields");
  }
  if (value.schemaVersion !== OPENING_AI_CANDIDATE_SCHEMA_VERSION
    || value.promptVersion !== OPENING_AI_PROMPT_VERSION
    || !Number.isSafeInteger(value.revision)
    || value.revision < 1
    || !Number.isSafeInteger(value.cardRevision)
    || value.cardRevision < 0
    || !(value.sceneDraftRevision === null
      || (Number.isSafeInteger(value.sceneDraftRevision) && value.sceneDraftRevision > 0))
    || !Number.isSafeInteger(value.generatedAt)
    || value.generatedAt < 0
    || !Number.isSafeInteger(value.updatedAt)
    || value.updatedAt < value.generatedAt) {
    throw aiError("OPENING_AI_CANDIDATE_SET_INVALID", "AI candidate set metadata is invalid");
  }
  for (const [key, limit] of [
    ["candidateSetId", 160],
    ["requestId", 160],
    ["analysisId", 160],
    ["cardId", 512],
  ]) {
    boundedText(value[key], limit, key, { required: true });
  }
  for (const key of ["inputDigest", "extractionDigest"]) {
    if (typeof value[key] !== "string" || !/^sha256:[0-9a-f]{64}$/.test(value[key])) {
      throw aiError("OPENING_AI_CANDIDATE_SET_INVALID", key + " must be a SHA-256 digest");
    }
  }
  if (!Array.isArray(value.candidates)
    || value.candidates.length > OPENING_AI_CANDIDATE_LIMIT) {
    throw aiError("OPENING_AI_CANDIDATE_SET_INVALID", "AI candidate list is invalid");
  }
  const counts = new Map();
  const ids = new Set();
  for (const candidate of value.candidates) {
    const keys = [
      "candidateId",
      "kind",
      "targetSlotId",
      "value",
      "sourceRefs",
      "confidence",
      "rationale",
      "warnings",
      "status",
    ].sort();
    if (!isPlainObject(candidate)
      || canonicalJson(Object.keys(candidate).sort()) !== canonicalJson(keys)
      || candidate.kind !== "slot"
      || typeof candidate.targetSlotId !== "string"
      || !candidate.targetSlotId
      || !AI_CANDIDATE_STATUSES.includes(candidate.status)
      || typeof candidate.confidence !== "number"
      || candidate.confidence < 0
      || candidate.confidence > 1
      || !Array.isArray(candidate.sourceRefs)
      || candidate.sourceRefs.length < 1
      || candidate.sourceRefs.length > 3
      || !Array.isArray(candidate.warnings)
      || candidate.warnings.length > 3
      || ids.has(candidate.candidateId)) {
      throw aiError("OPENING_AI_CANDIDATE_SET_INVALID", "AI candidate is invalid");
    }
    boundedText(candidate.candidateId, 160, "candidateId", { required: true });
    boundedText(candidate.targetSlotId, 120, "targetSlotId", { required: true });
    boundedText(candidate.rationale, 240, "rationale");
    for (const warning of candidate.warnings) {
      boundedText(warning, 160, "warning");
    }
    for (const ref of candidate.sourceRefs) {
      if (!isPlainObject(ref)
        || typeof ref.refId !== "string"
        || typeof ref.kind !== "string"
        || typeof ref.label !== "string"
        || typeof ref.excerpt !== "string") {
        throw aiError("OPENING_AI_CANDIDATE_SET_INVALID", "AI candidate source reference is invalid");
      }
    }
    ids.add(candidate.candidateId);
    const count = (counts.get(candidate.targetSlotId) || 0) + 1;
    if (count > OPENING_AI_CANDIDATES_PER_SLOT_LIMIT) {
      throw aiError("OPENING_AI_CANDIDATE_SET_INVALID", "AI candidate set exceeds per-slot limit");
    }
    counts.set(candidate.targetSlotId, count);
  }
  return true;
}

export function updateOpeningAiCandidateStatus({
  candidateSet,
  candidateId,
  status,
  updatedAt = Date.now(),
} = {}) {
  validateOpeningAiCandidateSet(candidateSet);
  if (!candidateSet) {
    throw aiError("OPENING_AI_CANDIDATE_SET_REQUIRED", "No AI candidate set is available");
  }
  if (!AI_CANDIDATE_STATUSES.includes(status)) {
    throw aiError("OPENING_AI_STATUS_INVALID", "AI candidate status is invalid");
  }
  if (!Number.isSafeInteger(updatedAt) || updatedAt < candidateSet.generatedAt) {
    throw aiError("OPENING_AI_TIME_INVALID", "AI candidate updatedAt is invalid");
  }
  const index = candidateSet.candidates.findIndex(candidate =>
    candidate.candidateId === candidateId);
  if (index < 0) {
    throw aiError("OPENING_AI_CANDIDATE_NOT_FOUND", "AI candidate was not found");
  }
  const next = structuredClone(candidateSet);
  next.candidates[index].status = status;
  next.revision += 1;
  next.updatedAt = updatedAt;
  validateOpeningAiCandidateSet(next);
  return next;
}

export function openingAiCandidateSetStaleReason(
  candidateSet,
  {
    analysis,
    sceneDraft = null,
    allowSceneDraftAdvance = false,
  } = {},
) {
  if (!candidateSet) return null;
  if (!isPlainObject(analysis) || candidateSet.analysisId !== analysis.analysisId) {
    return "资料范围或卡片内容已经变化，需要重新请求 AI 残差候选。";
  }
  if (candidateSet.cardId !== analysis.card?.cardId
    || candidateSet.cardRevision !== analysis.card?.revision) {
    return "人物卡已经变化，旧 AI 候选不能直接沿用。";
  }
  if (candidateSet.extractionDigest !== analysis.extraction?.aiRequestPlan?.inputDigest) {
    return "本地解析证据已经变化，旧 AI 候选不能直接沿用。";
  }
  if (candidateSet.sceneDraftRevision !== (sceneDraft?.revision ?? null)
    && !(allowSceneDraftAdvance
      && candidateSet.sceneDraftRevision !== null
      && sceneDraft?.revision > candidateSet.sceneDraftRevision)) {
    return "起始包 revision 已经变化，需要重新请求 AI 残差候选。";
  }
  return null;
}
