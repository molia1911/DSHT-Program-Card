function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function boundedText(value, limit) {
  return typeof value === "string"
    ? value.replace(/\r\n?/g, "\n").trim().slice(0, limit)
    : "";
}

function digest(value) {
  return typeof value === "string" && /^sha256:[0-9a-f]{64}$/.test(value)
    ? value
    : null;
}

function presetIdOf(value) {
  if (!isPlainObject(value)) return "";
  return boundedText(value.presetId || value.openingId, 160);
}

export function openingPresetRefFromPreset(preset) {
  if (!isPlainObject(preset)) return null;
  const presetId = presetIdOf(preset);
  const contentDigest = digest(preset.contentDigest);
  const presetDigest = digest(preset.digest);
  if (!presetId || !contentDigest || !presetDigest) return null;
  const stateSeed = isPlainObject(preset.stateSeed) ? preset.stateSeed : {};
  return {
    presetId,
    contentDigest,
    presetDigest,
    label: boundedText(preset.label, 160),
    kind: boundedText(preset.kind, 40) || "unknown",
    impactLevel: ["A", "B", "C", "D"].includes(preset.impactLevel)
      ? preset.impactLevel
      : "D",
    newGameEligibility: ["eligible", "review", "ineligible", "unknown"]
      .includes(preset.newGameEligibility)
      ? preset.newGameEligibility
      : "unknown",
    stateSeed: {
      kind: boundedText(stateSeed.kind, 40) || "none",
      status: boundedText(stateSeed.status, 40) || "absent",
      valueCount: Number.isSafeInteger(stateSeed.valueCount)
        ? Math.max(0, stateSeed.valueCount)
        : 0,
      rawDigest: digest(stateSeed.rawDigest),
    },
  };
}

export function openingPresetRefFromAnalysis(analysis) {
  return openingPresetRefFromPreset(analysis?.selectedOpening);
}

export function validateOpeningPresetRef(value) {
  if (value === null) return true;
  if (!isPlainObject(value)
    || Object.keys(value).sort().join(",") !== [
      "contentDigest",
      "impactLevel",
      "kind",
      "label",
      "newGameEligibility",
      "presetDigest",
      "presetId",
      "stateSeed",
    ].join(",")
    || !boundedText(value.presetId, 160)
    || boundedText(value.presetId, 160) !== value.presetId
    || !digest(value.contentDigest)
    || !digest(value.presetDigest)
    || typeof value.label !== "string"
    || value.label.length > 160
    || typeof value.kind !== "string"
    || value.kind.length > 40
    || !["A", "B", "C", "D"].includes(value.impactLevel)
    || !["eligible", "review", "ineligible", "unknown"]
      .includes(value.newGameEligibility)
    || !isPlainObject(value.stateSeed)
    || Object.keys(value.stateSeed).sort().join(",") !== [
      "kind",
      "rawDigest",
      "status",
      "valueCount",
    ].join(",")
    || typeof value.stateSeed.kind !== "string"
    || value.stateSeed.kind.length > 40
    || typeof value.stateSeed.status !== "string"
    || value.stateSeed.status.length > 40
    || !Number.isSafeInteger(value.stateSeed.valueCount)
    || value.stateSeed.valueCount < 0
    || !(value.stateSeed.rawDigest === null
      || digest(value.stateSeed.rawDigest))) {
    throw new Error("Invalid opening preset reference");
  }
  return true;
}

export function openingPresetRefMatchesAnalysis(ref, analysis) {
  if (ref === null) return analysis?.selectedOpening === null
    || analysis?.selectedOpening === undefined;
  const expected = openingPresetRefFromAnalysis(analysis);
  return expected !== null
    && ref.presetId === expected.presetId
    && ref.contentDigest === expected.contentDigest
    && ref.presetDigest === expected.presetDigest;
}
