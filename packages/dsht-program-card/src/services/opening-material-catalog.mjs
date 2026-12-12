import { createHash } from "node:crypto";

const CATALOG_SCHEMA_VERSION = 1;
const MAX_SOURCES = 64;
const MAX_ENTRIES_PER_SOURCE = 160;
const ENTRY_PREVIEW_CHARS = 360;

function materialError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function abortIfNeeded(signal) {
  if (signal?.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : materialError("OPENING_MATERIAL_READ_ABORTED", "Opening material read was aborted");
  }
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

function text(value, limit = 512) {
  return typeof value === "string"
    ? value.replace(/\r\n?/g, "\n").trim().slice(0, limit)
    : "";
}

function nonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function sourceIdentity(row) {
  if (!isPlainObject(row)) return null;
  if (row.kind === "card"
    && typeof row.cardPath === "string"
    && row.cardPath.trim()) {
    return {
      kind: "card",
      path: row.cardPath.trim(),
      identity: "card:" + row.cardPath.trim(),
    };
  }
  if (row.kind === "standalone"
    && typeof row.path === "string"
    && row.path.trim()) {
    return {
      kind: "standalone",
      path: row.path.trim(),
      identity: "worldbook:" + row.path.trim(),
    };
  }
  return null;
}

function sourceIdFor(identity) {
  return "source:" + createHash("sha256")
    .update(identity.identity, "utf8")
    .digest("hex");
}

function sourceFromRow(row, targetCardId) {
  const identity = sourceIdentity(row);
  if (!identity) return null;
  const sourceId = sourceIdFor(identity);
  return {
    sourceId,
    kind: identity.kind,
    path: identity.path,
    name: text(row.name || row.cardName || identity.path.split("/").pop(), 200),
    globalEnabled: row.globalEnabled === true,
    entryCount: nonNegativeInteger(row.entryCount),
    enabledCount: nonNegativeInteger(row.enabledCount),
    updatedAt: nonNegativeInteger(row.updatedAt),
    currentCardEmbedded:
      identity.kind === "card" && identity.path === targetCardId,
  };
}

function sourceAllowedForCard(source) {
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
    || left.path.localeCompare(right.path);
}

function requireTargetCard(target, gameId) {
  if (!isPlainObject(target)
    || target.gameId !== gameId
    || !isPlainObject(target.targetCard)
    || typeof target.targetCard.cardId !== "string"
    || !target.targetCard.cardId.trim()
    || !(Number.isSafeInteger(target.targetCardRevision)
      || (typeof target.targetCardRevision === "string"
        && target.targetCardRevision.trim()))) {
    throw materialError(
      "OPENING_MATERIAL_TARGET_INVALID",
      "Opening material catalog requires a trusted target card and revision",
    );
  }
}

function openingOptions(target) {
  const values = target?.targetCard?.identity?.openingOptions;
  if (!Array.isArray(values)) return [];
  return values.filter(option =>
    isPlainObject(option)
    && typeof option.id === "string"
    && typeof option.label === "string"
    && typeof option.preview === "string").map(option => ({
      id: option.id,
      index: nonNegativeInteger(option.index),
      label: text(option.label, 64),
      preview: text(option.preview, 400),
    }));
}

function entryTitle(entry, index) {
  return text(
    entry?.title
      || entry?.comment
      || entry?.name
      || entry?.primaryKeys?.[0],
    160,
  ) || "世界书条目 " + (index + 1);
}

function projectEntry(entry, sourceId, index) {
  if (!isPlainObject(entry)) return null;
  const title = entryTitle(entry, index);
  const sourceUid = entry.sourceUid ?? entry.ref ?? index;
  const content = typeof entry.content === "string" ? entry.content : "";
  const entryId = sha256(JSON.stringify([
    sourceId,
    String(sourceUid),
    title,
    index,
  ]));
  return {
    entryId,
    sourceUid,
    ref: typeof entry.ref === "string" ? entry.ref : null,
    title,
    enabled: entry.enabled !== false,
    constant: entry.constant === true,
    keys: [
      ...(Array.isArray(entry.primaryKeys) ? entry.primaryKeys : []),
      ...(Array.isArray(entry.secondaryKeys) ? entry.secondaryKeys : []),
    ].filter(key => typeof key === "string" && key.trim()).slice(0, 12),
    preview: text(content, ENTRY_PREVIEW_CHARS),
    contentLength: content.length,
    contentOmitted: content.length > ENTRY_PREVIEW_CHARS,
    payloadDigest: sha256(content),
  };
}

/**
 * Reads only worldbooks already visible through the DSH plugin API and binds
 * them to the GameMode's trusted current card. It never writes a host card,
 * worldbook, or binding.
 */
export function createDSHOpeningMaterialCatalogReader({
  tavern,
  readTargetCard,
} = {}) {
  if (!tavern || typeof tavern !== "object") {
    throw new TypeError("Opening material catalog requires the bound ctx.tavern service");
  }
  if (typeof readTargetCard !== "function") {
    throw new TypeError("Opening material catalog requires the trusted target-card reader");
  }
  if (typeof tavern.listWorldbooks !== "function"
    || typeof tavern.readWorldbook !== "function"
    || typeof tavern.cardRevision !== "function") {
    throw materialError(
      "OPENING_MATERIAL_HOST_API_UNAVAILABLE",
      "DSH listWorldbooks, readWorldbook, and cardRevision APIs are required",
    );
  }

  async function readTrustedTarget({ gameId, signal }) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw materialError("INVALID_GAME_ID", "A non-empty gameId is required");
    }
    abortIfNeeded(signal);
    const target = await readTargetCard({ gameId, signal });
    requireTargetCard(target, gameId);
    return target;
  }

  async function assertTargetRevision(target, signal) {
    const currentRevision = await tavern.cardRevision({
      card: target.targetCard.cardId,
    });
    abortIfNeeded(signal);
    if (currentRevision !== target.targetCardRevision) {
      throw materialError(
        "TARGET_CARD_CHANGED_DURING_MATERIAL_READ",
        "The target card changed while opening materials were being read",
      );
    }
  }

  async function listMaterials({ gameId, signal } = {}) {
    const target = await readTrustedTarget({ gameId, signal });
    const rows = await tavern.listWorldbooks();
    abortIfNeeded(signal);
    if (!Array.isArray(rows)) {
      throw materialError(
        "OPENING_MATERIAL_CATALOG_INVALID",
        "DSH listWorldbooks must return an array",
      );
    }

    const seen = new Set();
    const worldbooks = [];
    for (const row of rows) {
      const source = sourceFromRow(row, target.targetCard.cardId);
      if (!source || !sourceAllowedForCard(source) || seen.has(source.sourceId)) {
        continue;
      }
      seen.add(source.sourceId);
      worldbooks.push(source);
    }
    worldbooks.sort(compareSources);
    await assertTargetRevision(target, signal);

    const kept = worldbooks.slice(0, MAX_SOURCES);
    const diagnostics = [];
    if (worldbooks.length > kept.length) {
      diagnostics.push({
        code: "OPENING_MATERIAL_SOURCE_LIMIT",
        level: "warning",
        message: "当前世界书数量超过显示上限，较早来源未列入本局资料目录。",
      });
    }
    return {
      schemaVersion: CATALOG_SCHEMA_VERSION,
      gameId,
      targetCard: {
        cardId: target.targetCard.cardId,
        ...(target.targetCard.name ? { name: target.targetCard.name } : {}),
      },
      targetCardRevision: target.targetCardRevision,
      openings: openingOptions(target),
      worldbooks: kept,
      defaultSourceIds: kept
        .filter(source => source.currentCardEmbedded || source.globalEnabled)
        .map(source => source.sourceId),
      diagnostics,
    };
  }

  async function readMaterialSource({ gameId, sourceId, signal } = {}) {
    if (typeof sourceId !== "string" || !sourceId.trim()) {
      throw materialError(
        "OPENING_MATERIAL_SOURCE_ID_INVALID",
        "A non-empty opening material sourceId is required",
      );
    }
    const target = await readTrustedTarget({ gameId, signal });
    const rows = await tavern.listWorldbooks();
    abortIfNeeded(signal);
    if (!Array.isArray(rows)) {
      throw materialError(
        "OPENING_MATERIAL_CATALOG_INVALID",
        "DSH listWorldbooks must return an array",
      );
    }
    const row = rows.find(candidate => {
      const identity = sourceIdentity(candidate);
      return identity && sourceIdFor(identity) === sourceId;
    });
    const source = sourceFromRow(row, target.targetCard.cardId);
    if (!source || !sourceAllowedForCard(source)) {
      throw materialError(
        "OPENING_MATERIAL_SOURCE_NOT_FOUND",
        "The selected worldbook is no longer available to this card",
      );
    }

    const record = await tavern.readWorldbook({ path: source.path });
    abortIfNeeded(signal);
    if (!isPlainObject(record)
      || !Array.isArray(record.entries)
      || !isPlainObject(record.source)) {
      throw materialError(
        "OPENING_MATERIAL_SOURCE_INVALID",
        "DSH returned an invalid worldbook source",
      );
    }
    const recordIdentity = sourceIdentity({
      kind: record.source.kind,
      path: record.source.path,
      cardPath: record.source.cardPath,
    });
    if (!recordIdentity || sourceIdFor(recordIdentity) !== sourceId) {
      throw materialError(
        "OPENING_MATERIAL_SOURCE_IDENTITY_MISMATCH",
        "DSH returned a worldbook different from the selected source",
      );
    }
    await assertTargetRevision(target, signal);

    const entries = [];
    for (let index = 0; index < record.entries.length; index += 1) {
      const entry = projectEntry(record.entries[index], sourceId, index);
      if (entry) entries.push(entry);
      if (entries.length === MAX_ENTRIES_PER_SOURCE) break;
    }
    const duplicateTitles = new Set();
    const seenTitles = new Set();
    for (const entry of entries) {
      if (seenTitles.has(entry.title)) duplicateTitles.add(entry.title);
      seenTitles.add(entry.title);
    }
    const refreshedSource = {
      ...source,
      name: text(record.name || source.name, 200),
      revision: record.revision ?? source.updatedAt,
      globalEnabled: record.globalEnabled === true,
      payloadDigest: sha256(JSON.stringify(entries.map(entry => ({
        entryId: entry.entryId,
        payloadDigest: entry.payloadDigest,
      })))),
    };
    return {
      schemaVersion: CATALOG_SCHEMA_VERSION,
      gameId,
      targetCardRevision: target.targetCardRevision,
      source: refreshedSource,
      entries,
      returnedEntryCount: entries.length,
      totalEntryCount: record.entries.length,
      truncated: record.entries.length > entries.length,
      diagnostics: duplicateTitles.size
        ? [{
            code: "OPENING_MATERIAL_DUPLICATE_TITLE",
            level: "warning",
            message: "这本世界书存在重名条目，请按预览内容确认后再选择。",
            titles: [...duplicateTitles].sort(),
          }]
        : [],
    };
  }

  return Object.freeze({
    listMaterials,
    readMaterialSource,
  });
}
