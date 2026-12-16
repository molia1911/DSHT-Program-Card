export function normalizeStateHintText(value, limit = 600) {
  if (typeof value !== "string") return "";
  const normalized = value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return normalized.slice(0, limit).trimEnd();
}

export function cleanStructuredValue(value, limit = 160) {
  return normalizeStateHintText(
    String(value ?? "")
      .replace(/^[*_`"'“”‘’]+|[ *_`"'“”‘’]+$/gu, ""),
    limit,
  );
}

export function extractStructuredOpeningFields(value, maxChars = 64000) {
  const fields = {};
  const raw = typeof value === "string" ? value : "";
  const bounded = raw.length > maxChars
    ? raw.slice(0, Math.max(0, maxChars - 16000))
      + "\n" + raw.slice(-16000)
    : raw;
  const lines = normalizeStateHintText(bounded, maxChars).split("\n");
  const aliases = new Map([
    ["当前场景", "location"],
    ["当前地点", "location"],
    ["场景名称", "location"],
    ["场景", "location"],
    ["地点", "location"],
    ["location", "location"],
    ["current_location", "location"],
    ["当前时间", "time"],
    ["时间", "time"],
    ["time", "time"],
    ["current_time", "time"],
    ["时段", "daypart"],
    ["daypart", "daypart"],
    ["当前日期", "date"],
    ["日期", "date"],
    ["date", "date"],
    ["季节", "season"],
    ["season", "season"],
    ["当前情境", "situation"],
    ["情境", "situation"],
    ["场景描述", "situation"],
    ["她在", "sheLocation"],
    ["他在", "heLocation"],
  ]);
  for (const rawLine of lines) {
    if (rawLine.length > 320) continue;
    const match = rawLine.match(
      /^\s*(?:[-*]\s*)?["']?([A-Za-z_ \u4e00-\u9fff]{2,24})["']?\s*[:：]\s*(.+?)\s*$/u,
    );
    if (!match) continue;
    const key = match[1].trim().toLocaleLowerCase("zh-Hans-CN");
    const normalizedKey = aliases.get(key);
    if (!normalizedKey || fields[normalizedKey]) continue;
    const cleaned = cleanStructuredValue(
      match[2],
      normalizedKey === "situation" ? 600 : 160,
    );
    if (cleaned) fields[normalizedKey] = cleaned;
  }
  return fields;
}

export function structuredTimeLabel(state) {
  if (!state) return "";
  const time = cleanStructuredValue(state.time, 120);
  const daypart = cleanStructuredValue(state.daypart, 40);
  const date = cleanStructuredValue(state.date, 120);
  let label = "";
  if (time && daypart && !time.includes(daypart)) {
    label = daypart + " " + time;
  } else {
    label = time || daypart;
  }
  if (date && label && !label.includes(date)) {
    label = date + " " + label;
  } else if (date) {
    label = date;
  }
  return normalizeStateHintText(label, 160);
}

export function structuredSituationSummary(state) {
  if (!state) return "";
  const parts = [];
  if (state.location) parts.push("当前场景：" + state.location);
  const time = structuredTimeLabel(state);
  if (time) parts.push("当前时间：" + time);
  if (state.season && !time.includes(state.season)) {
    parts.push("季节：" + state.season);
  }
  return parts.length ? parts.join("；") + "。" : "";
}
