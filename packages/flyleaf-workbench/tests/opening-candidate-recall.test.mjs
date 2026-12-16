import test from "node:test";
import assert from "node:assert/strict";

import {
  createOpeningLexiconMatcher,
  recallOpeningCandidates,
  segmentOpeningSentences,
} from "../src/services/opening-candidate-recall.mjs";

test("sentence recall keeps quoted punctuation inside the containing sentence and preserves spans", () => {
  const text = "清晨，他说：“今天下午不去。”你在海边旅店等他。\n第二段！还有一句？";
  const sentences = segmentOpeningSentences(text);

  assert.equal(sentences.length, 3);
  assert.equal(
    sentences[0].text,
    "清晨，他说：“今天下午不去。”你在海边旅店等他。",
  );
  assert.equal(sentences[1].text, "第二段！");
  assert.equal(sentences[2].text, "还有一句？");
  for (const sentence of sentences) {
    assert.equal(text.slice(sentence.start, sentence.end), sentence.text);
  }
});

test("sentence segmentation enforces its configured character cap", () => {
  const text = "长".repeat(130);
  const sentences = segmentOpeningSentences(text, {
    maxSentenceChars: 40,
  });
  assert.equal(sentences.length > 1, true);
  assert.equal(
    sentences.every(sentence => sentence.text.length <= 40),
    true,
  );
  assert.equal(
    sentences.map(sentence => sentence.text).join(""),
    text,
  );
});

test("lexicon matcher finds aliases without regex evaluation and keeps exact offsets", () => {
  const matcher = createOpeningLexiconMatcher([
    { term: "Alice", kind: "character" },
    { term: "Old Inn", kind: "location" },
    { term: "旅店", kind: "location" },
    { term: "A.*B", kind: "location" },
  ]);
  const text = "ALICE 来到 old inn，旧旅店旁边写着 A.*B，但没有匹配 AxxxB。";
  const hits = matcher.match(text);

  const alice = hits.find(hit => hit.term === "Alice");
  assert.ok(alice);
  assert.equal(text.slice(alice.start, alice.end), "ALICE");
  const oldInn = hits.find(hit => hit.term === "Old Inn");
  assert.ok(oldInn);
  assert.equal(text.slice(oldInn.start, oldInn.end), "old inn");
  const inn = hits.find(hit => hit.term === "旅店");
  assert.ok(inn);
  const literal = hits.find(hit => hit.term === "A.*B");
  assert.ok(literal);
  assert.equal(text.slice(literal.start, literal.end), "A.*B");
  assert.equal(hits.some(hit => hit.start === text.indexOf("AxxxB")), false);
});

test("BM25 recall prioritizes field-relevant sentences and emits bounded spans", () => {
  const text = [
    "海风从窗缝吹进来。",
    "中午，你在钟楼大厅清点账本。",
    "远处传来钟声。",
  ].join("\n");
  const result = recallOpeningCandidates({
    text,
    lexicon: [{ term: "钟楼大厅", kind: "location" }],
    limitPerField: 2,
  });
  const location = result.fields["scene.location"];

  assert.equal(location.candidateCount, 1);
  assert.equal(location.candidates[0].text, "中午，你在钟楼大厅清点账本。");
  assert.equal(
    text.slice(
      location.candidates[0].start,
      location.candidates[0].end,
    ),
    location.candidates[0].text,
  );
  assert.equal(location.candidates.length <= 2, true);
  assert.equal(
    location.candidates[0].matchedEntityTerms.includes("钟楼大厅"),
    true,
  );
});

test("recall bounds hostile input, lexicon size, and deterministic output", () => {
  const text = "在客厅等待。".repeat(2600);
  const lexicon = Array.from({ length: 400 }, (_, index) => ({
    term: "地点" + index,
    kind: "location",
  }));
  const first = recallOpeningCandidates({
    text,
    lexicon,
    limitPerField: 3,
  });
  const second = recallOpeningCandidates({
    text,
    lexicon,
    limitPerField: 3,
  });

  assert.deepEqual(first, second);
  assert.equal(first.textLength <= 12000, true);
  for (const field of Object.values(first.fields)) {
    assert.equal(field.candidates.length <= 3, true);
    assert.equal(field.candidateCount, field.candidates.length);
  }
});

test("optional semantic scores rank candidates without loading a model", () => {
  const text = "海风很轻。钟声很远。";
  const result = recallOpeningCandidates({
    text,
    semanticScores: {
      "scene.location": [0.9, 0],
      "scene.time": [{ index: 1, score: 0.8 }],
      unknown: [1],
    },
    limitPerField: 1,
  });

  assert.equal(result.fields["scene.location"].candidateCount, 1);
  assert.equal(
    result.fields["scene.location"].candidates[0].text,
    "海风很轻。",
  );
  assert.equal(
    result.fields["scene.location"].candidates[0].score > 1,
    true,
  );
  assert.equal(result.fields["scene.time"].candidateCount, 1);
  assert.equal(
    result.fields["scene.time"].candidates[0].text,
    "钟声很远。",
  );
});
