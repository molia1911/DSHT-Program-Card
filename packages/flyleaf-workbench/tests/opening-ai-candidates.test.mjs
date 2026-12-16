import test from "node:test";
import assert from "node:assert/strict";

import {
  OPENING_AI_INPUT_LIMIT,
  OPENING_AI_OUTPUT_LIMIT,
  buildOpeningAiCandidateSet,
  buildOpeningAiRequest,
  openingAiCandidateSetStaleReason,
  updateOpeningAiCandidateStatus,
} from "../src/services/opening-ai-candidates.mjs";

function evidence(label, excerpt) {
  return {
    kind: "card-field",
    field: "scenario",
    label,
    excerpt,
    digest: "sha256:" + "a".repeat(64),
  };
}

function field(slotId, label, {
  status = "missing",
  requiresAi = true,
  candidates = [],
  refs = [evidence("卡内场景", "清晨，海边旅店刚刚开门。")],
} = {}) {
  return {
    slotId,
    label,
    required: slotId === "scene.location",
    valueCandidates: candidates,
    evidenceRefs: refs,
    origin: "card",
    ruleId: slotId + ".test",
    confidence: 0,
    status,
    requiresAi,
  };
}

function analysis(overrides = {}) {
  const fields = [
    field("protagonist.identity", "玩家身份"),
    field("scene.location", "开场地点"),
    field("scene.time", "开场时间"),
    field("scene.situation", "开场情境"),
    field("cast.present", "开场在场人物"),
    field("relationships", "初始关系"),
    field("opening.text", "开场文本"),
  ];
  return {
    analysisId: "analysis:ai",
    card: {
      cardId: "cards/ai.json",
      revision: 2,
    },
    styleProfile: {
      summary: "现实生活流。",
    },
    extraction: {
      fields,
      aiRequestPlan: {
        neededSlotIds: [
          "scene.location",
          "scene.time",
        ],
        estimatedInputChars: 120,
        inputDigest: "sha256:" + "d".repeat(64),
      },
    },
    ...overrides,
  };
}

function sceneDraft(revision = 1) {
  return {
    cardId: "cards/ai.json",
    revision,
    values: {
      protagonist: {
        displayName: "林",
        identity: "",
      },
      scene: {
        location: "",
        time: "",
        situation: "",
      },
      cast: {
        present: [],
      },
      relationships: [],
    },
  };
}

function validCandidate(request, overrides = {}) {
  return {
    slotId: "scene.time",
    value: "清晨",
    evidenceRefIds: [request.slots.find(slot => slot.slotId === "scene.time")
      .evidence[0].refId],
    confidence: 0.88,
    rationale: "卡内场景明确写了清晨。",
    warnings: [],
    ...overrides,
  };
}

test("AI request contains only residual slots and bounded evidence", () => {
  const request = buildOpeningAiRequest({
    analysis: analysis(),
    sceneDraft: sceneDraft(),
  });
  assert.deepEqual(request.neededSlotIds, ["scene.location", "scene.time"]);
  assert.equal(request.slots.length, 2);
  assert.ok(request.prompt.includes("scene.time"));
  assert.ok(!request.prompt.includes("protagonist.identity"));
  assert.ok(request.slots.every(slot => slot.evidence.length <= 3));
  assert.ok(request.prompt.includes("allowedEvidenceRefIds"));
  assert.ok(request.prompt.includes("不得跨槽位借用证据"));
  const promptInput = JSON.parse(request.prompt.slice(request.prompt.indexOf("{")));
  assert.deepEqual(
    promptInput.slots.find(slot => slot.slotId === "scene.time")
      .allowedEvidenceRefIds,
    request.slots.find(slot => slot.slotId === "scene.time")
      .evidence.map(item => item.refId),
  );
  assert.equal(
    promptInput.slots.find(slot => slot.slotId === "scene.time").valueShape,
    "JSON string",
  );
  assert.match(request.prompt, /valueShape/);
  assert.equal(request.sceneDraftRevision, 1);
});

test("AI request rejects input over the hard character budget", () => {
  const large = analysis();
  const slots = [
    "scene.location",
    "scene.time",
    "scene.situation",
    "cast.present",
    "relationships",
    "opening.text",
    "protagonist.identity",
  ];
  large.extraction.aiRequestPlan.neededSlotIds = slots;
  large.extraction.fields = slots.map((slotId, index) => field(
    slotId,
    "字段 " + index,
    {
      candidates: [1, 2, 3].map(candidateIndex => ({
        value: "候选".repeat(300) + candidateIndex,
        origin: "card",
        confidence: 0.4,
      })),
      refs: [1, 2, 3].map(refIndex => evidence(
        "证据 " + refIndex,
        "证".repeat(120),
      )),
    },
  ));
  assert.throws(
    () => buildOpeningAiRequest({ analysis: large, sceneDraft: sceneDraft() }),
    error => error?.code === "OPENING_AI_INPUT_TOO_LARGE"
      && error.message.includes(String(OPENING_AI_INPUT_LIMIT)),
  );
});

test("AI candidate parsing accepts only evidence-bound bounded candidates", () => {
  const request = buildOpeningAiRequest({
    analysis: analysis(),
    sceneDraft: sceneDraft(),
  });
  const set = buildOpeningAiCandidateSet({
    request,
    responseText: JSON.stringify({
      candidates: [validCandidate(request)],
    }),
    generatedAt: 1000,
  });
  assert.equal(set.revision, 1);
  assert.equal(set.candidates.length, 1);
  assert.equal(set.candidates[0].status, "pending");
  assert.equal(set.candidates[0].targetSlotId, "scene.time");
  assert.equal(set.candidates[0].value, "清晨");
  assert.equal(set.candidates[0].sourceRefs.length, 1);

  const accepted = updateOpeningAiCandidateStatus({
    candidateSet: set,
    candidateId: set.candidates[0].candidateId,
    status: "accepted",
    updatedAt: 1001,
  });
  assert.equal(accepted.revision, 2);
  assert.equal(accepted.candidates[0].status, "accepted");
});

test("AI candidate parsing accepts a slot-keyed map without weakening candidate checks", () => {
  const request = buildOpeningAiRequest({
    analysis: analysis(),
    sceneDraft: sceneDraft(),
  });
  const { slotId, ...candidate } = validCandidate(request);
  const set = buildOpeningAiCandidateSet({
    request,
    responseText: JSON.stringify({ [slotId]: [candidate] }),
    generatedAt: 1000,
  });
  assert.equal(set.candidates.length, 1);
  assert.equal(set.candidates[0].targetSlotId, "scene.time");
  assert.equal(set.candidates[0].value, "清晨");

  assert.throws(
    () => buildOpeningAiCandidateSet({
      request,
      responseText: JSON.stringify({
        candidates: [validCandidate(request)],
        explanation: "not part of the contract",
      }),
      generatedAt: 1000,
    }),
    error => error?.code === "OPENING_AI_PAYLOAD_INVALID",
  );
});

test("AI candidates fail closed for forged evidence, slots, confidence, and values", () => {
  const request = buildOpeningAiRequest({
    analysis: analysis(),
    sceneDraft: sceneDraft(),
  });
  const invalidPayloads = [
    {
      code: "OPENING_AI_EVIDENCE_INVALID",
      candidate: validCandidate(request, {
        evidenceRefIds: ["evidence:forged"],
      }),
    },
    {
      code: "OPENING_AI_SLOT_UNKNOWN",
      candidate: validCandidate(request, {
        slotId: "engine.programVariables",
      }),
    },
    {
      code: "OPENING_AI_CONFIDENCE_INVALID",
      candidate: validCandidate(request, {
        confidence: 1.5,
      }),
    },
    {
      code: "OPENING_AI_CANDIDATE_INVALID",
      candidate: validCandidate(request, {
        slotId: "scene.location",
        value: "地".repeat(241),
        evidenceRefIds: [request.slots.find(slot =>
          slot.slotId === "scene.location").evidence[0].refId],
      }),
    },
  ];
  for (const invalid of invalidPayloads) {
    assert.throws(
      () => buildOpeningAiCandidateSet({
        request,
        responseText: JSON.stringify({ candidates: [invalid.candidate] }),
        generatedAt: 1000,
      }),
      error => error?.code === invalid.code,
    );
  }
});

test("AI output and candidate sets reject invalid JSON, overflow, and stale inputs", () => {
  const request = buildOpeningAiRequest({
    analysis: analysis(),
    sceneDraft: sceneDraft(),
  });
  assert.throws(
    () => buildOpeningAiCandidateSet({
      request,
      responseText: "x".repeat(OPENING_AI_OUTPUT_LIMIT + 1),
      generatedAt: 1000,
    }),
    error => error?.code === "OPENING_AI_OUTPUT_TOO_LARGE",
  );
  assert.throws(
    () => buildOpeningAiCandidateSet({
      request,
      responseText: "not json",
      generatedAt: 1000,
    }),
    error => error?.code === "OPENING_AI_INVALID_JSON",
  );

  const set = buildOpeningAiCandidateSet({
    request,
    responseText: JSON.stringify({ candidates: [validCandidate(request)] }),
    generatedAt: 1000,
  });
  assert.equal(openingAiCandidateSetStaleReason(set, {
    analysis: analysis(),
    sceneDraft: sceneDraft(),
  }), null);
  assert.match(openingAiCandidateSetStaleReason(set, {
    analysis: analysis({ analysisId: "analysis:changed" }),
    sceneDraft: sceneDraft(),
  }), /资料范围/);
  assert.match(openingAiCandidateSetStaleReason(set, {
    analysis: analysis(),
    sceneDraft: sceneDraft(2),
  }), /revision/);
});
