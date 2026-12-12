import { cloneJsonValue, isPlainObject } from "./json-value.mjs";

const MAX_SOURCES = 8;
const MAX_ENTRIES = 32;

function materialError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function normalizeSelection(value, index) {
  if (!isPlainObject(value)
    || typeof value.sourceId !== "string"
    || !value.sourceId.trim()
    || !Array.isArray(value.entryIds)
    || value.entryIds.length < 1
    || value.entryIds.some(id => typeof id !== "string" || !id.trim())
    || new Set(value.entryIds).size !== value.entryIds.length) {
    throw materialError(
      "OPENING_MATERIAL_SELECTION_INVALID",
      "Opening source selection " + index + " is invalid",
    );
  }
  return {
    sourceId: value.sourceId.trim(),
    entryIds: [...value.entryIds],
  };
}

function sourceKind(kind) {
  if (kind === "card") return "card-worldbook";
  if (kind === "standalone") return "standalone-worldbook";
  throw materialError(
    "OPENING_MATERIAL_SOURCE_INVALID",
    "Opening material source kind is unsupported",
  );
}

export async function resolveOpeningDraftSources({
  gameId,
  profile,
  selections,
  materialCatalog,
  signal,
} = {}) {
  signal?.throwIfAborted?.();
  const policy = profile?.sourceSelection ?? "optional";
  if (!Array.isArray(selections) || selections.length > MAX_SOURCES) {
    throw materialError(
      "OPENING_MATERIAL_SELECTION_INVALID",
      "Opening sources must be an array with at most " + MAX_SOURCES + " items",
    );
  }
  if (policy === "none" && selections.length > 0) {
    throw materialError(
      "OPENING_MATERIAL_NOT_ALLOWED",
      "This Profile does not accept opening worldbook sources",
    );
  }
  if (policy === "required" && selections.length === 0) {
    throw materialError(
      "OPENING_MATERIAL_REQUIRED",
      "This Profile requires at least one opening worldbook source",
    );
  }
  if (selections.length === 0) return [];
  if (!materialCatalog
    || typeof materialCatalog.readMaterialSource !== "function") {
    throw materialError(
      "OPENING_MATERIAL_CATALOG_UNAVAILABLE",
      "The host cannot validate opening worldbook sources",
    );
  }

  const normalizedSelections = selections.map(normalizeSelection);
  if (new Set(normalizedSelections.map(item => item.sourceId)).size
    !== normalizedSelections.length) {
    throw materialError(
      "OPENING_MATERIAL_SELECTION_INVALID",
      "Opening sources must be unique",
    );
  }

  let entryCount = 0;
  const resolved = [];
  for (const selection of normalizedSelections) {
    const result = await materialCatalog.readMaterialSource({
      gameId,
      sourceId: selection.sourceId,
      signal,
    });
    signal?.throwIfAborted?.();
    if (!isPlainObject(result)
      || !isPlainObject(result.source)
      || !Array.isArray(result.entries)) {
      throw materialError(
        "OPENING_MATERIAL_SOURCE_INVALID",
        "Host returned an invalid opening worldbook",
      );
    }
    const entriesById = new Map(result.entries.map(entry => [entry.entryId, entry]));
    const entryRefs = [];
    for (const entryId of selection.entryIds) {
      const entry = entriesById.get(entryId);
      if (!entry) {
        throw materialError(
          "OPENING_MATERIAL_ENTRY_NOT_FOUND",
          "Selected opening worldbook entry is no longer available",
        );
      }
      entryCount += 1;
      if (entryCount > MAX_ENTRIES) {
        throw materialError(
          "OPENING_MATERIAL_ENTRY_LIMIT",
          "Opening selections exceed " + MAX_ENTRIES + " entries",
        );
      }
      entryRefs.push({
        id: entry.entryId,
        title: entry.title,
        digest: entry.payloadDigest,
      });
    }
    resolved.push({
      sourceId: result.source.sourceId,
      kind: sourceKind(result.source.kind),
      revision: result.source.revision ?? result.source.updatedAt,
      payloadDigest: result.source.payloadDigest,
      entryRefs,
    });
  }
  return cloneJsonValue(resolved);
}

