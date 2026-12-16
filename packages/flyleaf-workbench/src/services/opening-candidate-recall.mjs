export const OPENING_RECALL_RULE_VERSION = "opening-recall-lexical-v1";
export const OPENING_RECALL_SLOT_IDS = Object.freeze([
  "protagonist.displayName",
  "protagonist.identity",
  "scene.location",
  "scene.time",
  "cast.present",
  "relationships",
]);

const MAX_RECALL_TEXT_CHARS = 12000;
const MAX_SENTENCES = 480;
const MAX_SENTENCE_CHARS = 400;
const MAX_LEXICON_TERMS = 256;
const MAX_LEXICON_TERM_CHARS = 80;
const MAX_QUERY_TERMS = 48;
const DEFAULT_LIMIT_PER_FIELD = 4;
const MAX_LIMIT_PER_FIELD = 8;
const BM25_K1 = 1.2;
const BM25_B = 0.75;
const SEMANTIC_SCORE_WEIGHT = 1.5;

export const OPENING_RECALL_FIELD_QUERIES = Object.freeze({
  "protagonist.displayName": Object.freeze({
    terms: Object.freeze([
      ["称呼", 3],
      ["姓名", 3],
      ["名字", 3],
      ["名叫", 2],
      ["名为", 2],
      ["你叫", 2],
      ["主角", 2],
      ["玩家", 1.5],
      ["name", 2],
    ]),
    kinds: Object.freeze({ player: 2.5 }),
  }),
  "protagonist.identity": Object.freeze({
    terms: Object.freeze([
      ["身份", 3],
      ["职业", 2.5],
      ["角色", 2],
      ["定位", 2],
      ["作为", 2],
      ["身为", 2],
      ["扮演", 2.5],
      ["你是", 2],
      ["你将作为", 2],
      ["role", 2],
      ["identity", 2],
      ["occupation", 2],
    ]),
    kinds: Object.freeze({ player: 1.5 }),
  }),
  "scene.location": Object.freeze({
    terms: Object.freeze([
      ["地点", 3],
      ["场景", 3],
      ["位置", 2.5],
      ["位于", 2.5],
      ["坐落", 2.5],
      ["身处", 2],
      ["走进", 2],
      ["进入", 2],
      ["来到", 2],
      ["房间", 1.2],
      ["大厅", 1.2],
      ["走廊", 1.2],
      ["楼", 1],
      ["厅", 1],
      ["室", 1],
      ["馆", 1],
      ["店", 1],
      ["场", 1],
      ["location", 2.5],
      ["place", 2],
      ["setting", 2],
    ]),
    kinds: Object.freeze({ location: 3 }),
  }),
  "scene.time": Object.freeze({
    terms: Object.freeze([
      ["时间", 3],
      ["时刻", 2.5],
      ["今天", 2],
      ["今日", 2],
      ["当天", 2],
      ["明日", 2],
      ["昨天", 2],
      ["清晨", 2],
      ["早晨", 2],
      ["上午", 2],
      ["中午", 2],
      ["下午", 2],
      ["傍晚", 2],
      ["黄昏", 2],
      ["晚上", 2],
      ["夜晚", 2],
      ["深夜", 2],
      ["凌晨", 2],
      ["午夜", 2],
      ["time", 2],
    ]),
    kinds: Object.freeze({ time: 2 }),
  }),
  "cast.present": Object.freeze({
    terms: Object.freeze([
      ["在场", 3],
      ["在场人物", 3],
      ["人物", 1.5],
      ["角色", 1.5],
      ["同行", 2],
      ["身边", 2],
      ["身旁", 2],
      ["旁边", 2],
      ["站着", 1.5],
      ["坐着", 1.5],
      ["出现", 1.5],
      ["character", 2],
      ["present", 2],
    ]),
    kinds: Object.freeze({ character: 3 }),
  }),
  relationships: Object.freeze({
    terms: Object.freeze([
      ["关系", 3],
      ["母亲", 2],
      ["父亲", 2],
      ["亲生母亲", 2],
      ["亲生父亲", 2],
      ["养母", 2],
      ["继母", 2],
      ["乳母", 2],
      ["奶妈", 2],
      ["姐姐", 2],
      ["妹妹", 2],
      ["哥哥", 2],
      ["弟弟", 2],
      ["叔父", 2],
      ["婶婶", 2],
      ["姨母", 2],
      ["朋友", 2],
      ["好友", 2],
      ["旧识", 2],
      ["故人", 2],
      ["恋人", 2],
      ["未婚妻", 2],
      ["未婚夫", 2],
      ["婚约", 2],
      ["同学", 2],
      ["同事", 2],
      ["老师", 2],
      ["学生", 1.5],
      ["主人", 2],
      ["仆人", 2],
      ["丫鬟", 1.5],
      ["侍女", 1.5],
      ["下属", 2],
      ["上司", 2],
      ["敌人", 2],
      ["对手", 2],
      ["亲人", 2],
      ["relationship", 2],
    ]),
    kinds: Object.freeze({ character: 1.5, player: 1.5 }),
  }),
});

function clampLimit(value) {
  if (!Number.isSafeInteger(value)) return DEFAULT_LIMIT_PER_FIELD;
  return Math.max(1, Math.min(MAX_LIMIT_PER_FIELD, value));
}

function foldChar(char) {
  const lower = char.toLocaleLowerCase("en-US");
  return Array.from(lower).length === 1 ? lower : char;
}

function foldedChars(value) {
  return Array.from(value.normalize("NFC"), foldChar);
}

function normalizeLexiconTerm(value) {
  if (typeof value !== "string") return "";
  return value.normalize("NFC").replace(/\s+/gu, " ").trim();
}

function normalizeLexiconKind(value) {
  if (typeof value !== "string") return "entity";
  const kind = value.trim().toLocaleLowerCase("en-US");
  return /^[a-z][a-z0-9_-]{0,31}$/.test(kind) ? kind : "entity";
}

function isSentencePunctuation(char, nextChar, previousChar) {
  if ("。！？!?；;".includes(char)) return true;
  return char === "."
    && (nextChar === undefined || /\s/u.test(nextChar))
    && !/\d/u.test(previousChar || "");
}

function isClosingWrapper(char) {
  return "）)】]》〉".includes(char);
}

function isClosingQuote(char) {
  return "”’」』".includes(char);
}

function isOpeningWrapper(char) {
  return "（(【[《〈".includes(char);
}

function isAsciiDoubleQuote(char) {
  return char === "\"";
}

function splitLongSentence(source, start, end, maxChars = MAX_SENTENCE_CHARS) {
  if (end - start <= maxChars) {
    return [{ start, end }];
  }
  const result = [];
  let cursor = start;
  while (end - cursor > maxChars) {
    let cut = Math.min(end, cursor + maxChars);
    const boundary = source.slice(cursor, cut).search(/[，,；;：:\s][^，,；;：:\s]*$/u);
    if (boundary > 0
      && boundary >= Math.floor((cut - cursor) * 0.55)) {
      cut = cursor + boundary + 1;
    }
    if (cut > cursor && cut < end
      && /[\uD800-\uDBFF]/u.test(source[cut - 1])
      && /[\uDC00-\uDFFF]/u.test(source[cut])) {
      cut -= 1;
    }
    result.push({ start: cursor, end: cut });
    cursor = cut;
  }
  if (cursor < end) result.push({ start: cursor, end });
  return result;
}

export function segmentOpeningSentences(
  text,
  {
    maxSentences = MAX_SENTENCES,
    maxSentenceChars = MAX_SENTENCE_CHARS,
  } = {},
) {
  if (typeof text !== "string" || !text) return [];
  const sourceLimit = Math.min(text.length, MAX_RECALL_TEXT_CHARS);
  const source = text.slice(0, sourceLimit);
  const sentenceLimit = Math.max(1, Math.min(MAX_SENTENCES, maxSentences));
  const charLimit = Math.max(40, Math.min(MAX_SENTENCE_CHARS, maxSentenceChars));
  const ranges = [];
  let segmentStart = 0;
  let quoteDepth = 0;
  let bracketDepth = 0;
  let asciiQuoteOpen = false;

  function pushRange(start, end) {
    let left = start;
    let right = Math.min(end, source.length);
    while (left < right && /\s/u.test(source[left])) left += 1;
    while (right > left && /\s/u.test(source[right - 1])) right -= 1;
    if (right <= left) return;
    const pieces = splitLongSentence(source, left, right, charLimit);
    for (const piece of pieces) {
      let pieceLeft = piece.start;
      let pieceRight = piece.end;
      while (pieceLeft < pieceRight && /\s/u.test(source[pieceLeft])) pieceLeft += 1;
      while (pieceRight > pieceLeft && /\s/u.test(source[pieceRight - 1])) pieceRight -= 1;
      if (pieceRight > pieceLeft) ranges.push({ start: pieceLeft, end: pieceRight });
    }
  }

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (isOpeningWrapper(char)) {
      bracketDepth += 1;
      continue;
    }
    if (isClosingWrapper(char)) {
      bracketDepth = Math.max(0, bracketDepth - 1);
      continue;
    }
    if (isAsciiDoubleQuote(char)) {
      asciiQuoteOpen = !asciiQuoteOpen;
      continue;
    }
    if (char === "“" || char === "「" || char === "『") {
      quoteDepth += 1;
      continue;
    }
    if (char === "”" || char === "」" || char === "』") {
      quoteDepth = Math.max(0, quoteDepth - 1);
      continue;
    }
    const nested = quoteDepth > 0 || asciiQuoteOpen || bracketDepth > 0;
    if (!nested && (char === "\n" || char === "\r")) {
      pushRange(segmentStart, index);
      segmentStart = index + 1;
      continue;
    }
    if (!nested
      && isSentencePunctuation(char, source[index + 1], source[index - 1])) {
      let boundary = index + 1;
      while (boundary < source.length
        && ("。！？!?；;.".includes(source[boundary])
          || isClosingWrapper(source[boundary])
          || isClosingQuote(source[boundary])
          || source[boundary] === "\"")) {
        boundary += 1;
      }
      pushRange(segmentStart, boundary);
      segmentStart = boundary;
      index = boundary - 1;
    }
  }
  pushRange(segmentStart, source.length);

  const limited = ranges.slice(0, sentenceLimit);
  return limited.map((range, index) => ({
    index,
    start: range.start,
    end: range.end,
    text: source.slice(range.start, range.end),
  }));
}

export function createOpeningLexiconMatcher(lexicon = []) {
  const nodes = [{ next: new Map(), fail: 0, output: [] }];
  const seen = new Set();
  const terms = [];
  if (Array.isArray(lexicon)) {
    for (const item of lexicon) {
      if (terms.length >= MAX_LEXICON_TERMS) break;
      const rawTerm = typeof item === "string" ? item : item?.term;
      const term = normalizeLexiconTerm(rawTerm);
      if (!term || term.length > MAX_LEXICON_TERM_CHARS) continue;
      const kind = normalizeLexiconKind(
        typeof item === "object" && item !== null ? item.kind : "entity",
      );
      const key = term + "\u0000" + kind;
      if (seen.has(key)) continue;
      seen.add(key);
      const chars = foldedChars(term);
      if (!chars.length) continue;
      terms.push({ term, kind, length: term.length });
      let state = 0;
      for (const char of chars) {
        if (!nodes[state].next.has(char)) {
          nodes[state].next.set(char, nodes.length);
          nodes.push({ next: new Map(), fail: 0, output: [] });
        }
        state = nodes[state].next.get(char);
      }
      nodes[state].output.push(terms.length - 1);
    }
  }

  const queue = [];
  for (const nextState of nodes[0].next.values()) {
    nodes[nextState].fail = 0;
    queue.push(nextState);
  }
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const state = queue[cursor];
    const failureState = nodes[state].fail;
    for (const [transition, nextState] of nodes[state].next) {
      let fallback = failureState;
      while (fallback > 0 && !nodes[fallback].next.has(transition)) {
        fallback = nodes[fallback].fail;
      }
      nodes[nextState].fail = nodes[fallback].next.get(transition) ?? 0;
      queue.push(nextState);
    }
  }

  function match(text) {
    if (typeof text !== "string" || !text) return [];
    const hits = [];
    let state = 0;
    let offset = 0;
    for (const originalChar of text) {
      const char = foldChar(originalChar);
      while (state > 0 && !nodes[state].next.has(char)) {
        state = nodes[state].fail;
      }
      state = nodes[state].next.get(char) ?? 0;
      let outputState = state;
      const visited = new Set();
      while (!visited.has(outputState)) {
        visited.add(outputState);
        for (const termIndex of nodes[outputState].output) {
          const term = terms[termIndex];
          hits.push({
            start: offset + originalChar.length - term.length,
            end: offset + originalChar.length,
            term: term.term,
            kind: term.kind,
          });
        }
        if (outputState === 0) break;
        outputState = nodes[outputState].fail;
      }
      offset += originalChar.length;
    }
    return hits;
  }

  return { terms, match };
}

function addToken(counts, token, amount = 1) {
  if (!token || amount <= 0) return;
  counts.set(token, (counts.get(token) ?? 0) + amount);
}

function tokenizeText(text, lexiconHits = []) {
  const counts = new Map();
  if (typeof text !== "string" || !text) return counts;
  for (const match of text.matchAll(/[\p{Script=Han}]+/gu)) {
    const chars = Array.from(match[0]);
    for (const char of chars) {
      addToken(counts, "zh:" + foldChar(char));
    }
    if (chars.length === 1) {
      continue;
    }
    for (let index = 0; index < chars.length - 1; index += 1) {
      addToken(counts, "zh:" + foldChar(chars[index]) + foldChar(chars[index + 1]));
    }
  }
  for (const match of text.matchAll(/[A-Za-z0-9]+(?:['’_-][A-Za-z0-9]+)*/gu)) {
    addToken(counts, "en:" + match[0].toLocaleLowerCase("en-US"));
  }
  for (const hit of lexiconHits) {
    addToken(counts, "kind:" + hit.kind);
    addToken(counts, "lex:" + foldedChars(hit.term).join(""));
  }
  return counts;
}

function tokenizeQueryTerm(text) {
  const counts = new Map();
  if (typeof text !== "string" || !text) return counts;
  for (const match of text.matchAll(/[\p{Script=Han}]+/gu)) {
    const chars = Array.from(match[0]);
    if (chars.length === 1) {
      addToken(counts, "zh:" + foldChar(chars[0]));
      continue;
    }
    for (let index = 0; index < chars.length - 1; index += 1) {
      addToken(counts, "zh:" + foldChar(chars[index]) + foldChar(chars[index + 1]));
    }
  }
  for (const match of text.matchAll(/[A-Za-z0-9]+(?:['’_-][A-Za-z0-9]+)*/gu)) {
    addToken(counts, "en:" + match[0].toLocaleLowerCase("en-US"));
  }
  return counts;
}

function queryVectorFor(spec) {
  const vector = new Map();
  const labels = new Map();
  const terms = Array.isArray(spec?.terms) ? spec.terms.slice(0, MAX_QUERY_TERMS) : [];
  for (const item of terms) {
    const label = Array.isArray(item) ? item[0] : item;
    const weight = Array.isArray(item)
      ? Math.max(0.1, Math.min(5, Number(item[1]) || 1))
      : 1;
    const term = normalizeLexiconTerm(label);
    if (!term) continue;
    const tokens = tokenizeQueryTerm(term);
    for (const [token] of tokens) {
      vector.set(token, (vector.get(token) ?? 0) + weight);
      if (!labels.has(token)) labels.set(token, term);
    }
  }
  if (spec?.kinds && typeof spec.kinds === "object") {
    for (const [kind, rawWeight] of Object.entries(spec.kinds)) {
      const normalizedKind = normalizeLexiconKind(kind);
      const weight = Math.max(0.1, Math.min(5, Number(rawWeight) || 1));
      const token = "kind:" + normalizedKind;
      vector.set(token, (vector.get(token) ?? 0) + weight);
      if (!labels.has(token)) labels.set(token, normalizedKind);
    }
  }
  return { vector, labels };
}

function bm25Score({
  documentTokens,
  documentLength,
  averageLength,
  documentFrequency,
  documentCount,
  queryVector,
}) {
  let score = 0;
  const matchedTerms = [];
  for (const [token, weight] of queryVector) {
    const frequency = documentTokens.get(token) ?? 0;
    if (!frequency) continue;
    const df = documentFrequency.get(token) ?? 0;
    const idf = Math.log(1 + (documentCount - df + 0.5) / (df + 0.5));
    const normalizedFrequency = (
      frequency * (BM25_K1 + 1)
    ) / (
      frequency
      + BM25_K1 * (1 - BM25_B + BM25_B * (documentLength / averageLength))
    );
    score += weight * idf * normalizedFrequency;
    matchedTerms.push(token);
  }
  return { score, matchedTokens: matchedTerms };
}

function emptyFieldRecall(slotId) {
  return {
    slotId,
    candidateCount: 0,
    candidates: [],
  };
}

function semanticScoreTables(rawScores) {
  const tables = new Map();
  if (!rawScores || typeof rawScores !== "object" || Array.isArray(rawScores)) {
    return tables;
  }
  for (const [slotId, values] of Object.entries(rawScores)) {
    if (!OPENING_RECALL_SLOT_IDS.includes(slotId) || !Array.isArray(values)) {
      continue;
    }
    const table = new Map();
    for (let index = 0; index < Math.min(values.length, MAX_SENTENCES); index += 1) {
      const item = values[index];
      const targetIndex = item && typeof item === "object"
        && Number.isSafeInteger(item.index)
        ? item.index
        : index;
      const score = typeof item === "number"
        ? item
        : Number(item?.score);
      if (targetIndex < 0 || !Number.isFinite(score)) continue;
      table.set(targetIndex, Math.max(0, Math.min(1, score)));
    }
    tables.set(slotId, table);
  }
  return tables;
}

export function recallOpeningCandidates({
  text,
  lexicon = [],
  limitPerField = DEFAULT_LIMIT_PER_FIELD,
  fieldQueries = OPENING_RECALL_FIELD_QUERIES,
  semanticScores = null,
} = {}) {
  const source = typeof text === "string"
    ? text.slice(0, MAX_RECALL_TEXT_CHARS)
    : "";
  const limit = clampLimit(limitPerField);
  const queries = fieldQueries && typeof fieldQueries === "object"
    ? fieldQueries
    : OPENING_RECALL_FIELD_QUERIES;
  const fields = Object.fromEntries(
    OPENING_RECALL_SLOT_IDS.map(slotId => [
      slotId,
      emptyFieldRecall(slotId),
    ]),
  );
  if (!source.trim()) {
    return {
      ruleVersion: OPENING_RECALL_RULE_VERSION,
      textLength: 0,
      sentenceCount: 0,
      fields,
    };
  }

  const sentences = segmentOpeningSentences(source);
  const matcher = createOpeningLexiconMatcher(lexicon);
  const semanticTables = semanticScoreTables(semanticScores);
  const documents = sentences.map(sentence => {
    const hits = matcher.match(sentence.text);
    const tokens = tokenizeText(sentence.text, hits);
    const length = [...tokens.values()].reduce((sum, count) => sum + count, 0);
    return {
      sentence,
      hits,
      tokens,
      length,
    };
  });
  const documentCount = documents.length;
  const averageLength = documentCount
    ? Math.max(
        1,
        documents.reduce((sum, document) => sum + document.length, 0)
        / documentCount,
      )
    : 1;
  const documentFrequency = new Map();
  for (const document of documents) {
    for (const token of document.tokens.keys()) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }

  for (const slotId of OPENING_RECALL_SLOT_IDS) {
    const spec = queries[slotId] ?? OPENING_RECALL_FIELD_QUERIES[slotId];
    if (!spec) continue;
    const { vector: queryVector, labels } = queryVectorFor(spec);
    const semanticTable = semanticTables.get(slotId) ?? null;
    const scored = documents
      .map(document => {
        const result = bm25Score({
          documentTokens: document.tokens,
          documentLength: document.length,
          averageLength,
          documentFrequency,
          documentCount,
          queryVector,
        });
        const semanticScore = semanticTable?.get(document.sentence.index) ?? 0;
        const combinedScore = result.score
          + semanticScore * SEMANTIC_SCORE_WEIGHT;
        if (combinedScore <= 0) return null;
        const matchedTerms = [...new Set(
          result.matchedTokens
            .map(token => labels.get(token))
            .filter(Boolean),
        )].sort((left, right) => left.localeCompare(right));
        const lexiconTerms = [...new Set(
          document.hits.map(hit => hit.term),
        )].sort((left, right) => left.localeCompare(right));
        return {
          index: document.sentence.index,
          start: document.sentence.start,
          end: document.sentence.end,
          text: document.sentence.text,
          score: Number(combinedScore.toFixed(6)),
          matchedTerms,
          matchedEntityTerms: lexiconTerms,
        };
      })
      .filter(Boolean)
      .sort((left, right) =>
        right.score - left.score
        || left.start - right.start
        || left.index - right.index)
      .slice(0, limit);
    fields[slotId] = {
      slotId,
      candidateCount: scored.length,
      candidates: scored,
    };
  }

  return {
    ruleVersion: OPENING_RECALL_RULE_VERSION,
    textLength: source.length,
    sentenceCount: sentences.length,
    fields,
  };
}
