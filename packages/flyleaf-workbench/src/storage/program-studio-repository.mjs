export const PROGRAM_STUDIO_STORAGE_KEY = "programStudioV1";
export const PROGRAM_STUDIO_STORAGE_SCHEMA_VERSION = 1;
export const DEFAULT_PROGRAM_STUDIO_MAX_BYTES = 2 * 1024 * 1024;

function repositoryError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function emptyEnvelope() {
  return {
    schemaVersion: PROGRAM_STUDIO_STORAGE_SCHEMA_VERSION,
    revision: 0,
    cards: {},
  };
}

function normalizeEnvelope(value) {
  if (value === undefined || value === null) return emptyEnvelope();
  if (!isPlainObject(value)
    || value.schemaVersion !== PROGRAM_STUDIO_STORAGE_SCHEMA_VERSION
    || !Number.isSafeInteger(value.revision)
    || value.revision < 0
    || !isPlainObject(value.cards)) {
    throw repositoryError(
      "PROGRAM_STUDIO_STORAGE_INVALID",
      "Stored Studio data is invalid",
    );
  }
  return {
    schemaVersion: PROGRAM_STUDIO_STORAGE_SCHEMA_VERSION,
    revision: value.revision,
    cards: structuredClone(value.cards),
  };
}

function cloneJson(value) {
  return structuredClone(value);
}

/**
 * Card-scoped Studio storage. It lives inside the plugin data object so it
 * does not create a second card library, worldbook library, or game history.
 * The repository never stores complete card or worldbook text.
 */
export function createProgramStudioRepository({
  tavern,
  maxBytes = DEFAULT_PROGRAM_STUDIO_MAX_BYTES,
} = {}) {
  if (!tavern || typeof tavern !== "object"
    || typeof tavern.readPluginData !== "function") {
    throw new TypeError("Program Studio repository requires tavern.readPluginData");
  }
  if (typeof tavern.updatePluginData !== "function"
    && typeof tavern.savePluginData !== "function") {
    throw new TypeError(
      "Program Studio repository requires tavern.updatePluginData or savePluginData",
    );
  }
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 64 * 1024) {
    throw new TypeError(
      "Program Studio repository maxBytes must be at least 64 KiB",
    );
  }

  let serial = Promise.resolve();
  function serialized(work) {
    const run = serial.then(work, work);
    serial = run.catch(() => {});
    return run;
  }

  async function readEnvelope() {
    const data = await tavern.readPluginData();
    if (data === undefined || data === null) return emptyEnvelope();
    if (!isPlainObject(data)) {
      throw repositoryError(
        "PROGRAM_STUDIO_STORAGE_INVALID",
        "Plugin data must be a plain object",
      );
    }
    return normalizeEnvelope(data[PROGRAM_STUDIO_STORAGE_KEY]);
  }

  async function readCard(cardId) {
    if (typeof cardId !== "string" || !cardId.trim()) {
      throw repositoryError(
        "PROGRAM_STUDIO_CARD_ID_INVALID",
        "A non-empty cardId is required",
      );
    }
    const envelope = await readEnvelope();
    const record = envelope.cards[cardId];
    return record === undefined ? null : cloneJson(record);
  }

  async function writeCard(cardId, record, expectedRevision) {
    if (typeof cardId !== "string" || !cardId.trim()) {
      throw repositoryError(
        "PROGRAM_STUDIO_CARD_ID_INVALID",
        "A non-empty cardId is required",
      );
    }
    if (!isPlainObject(record)) {
      throw repositoryError(
        "PROGRAM_STUDIO_RECORD_INVALID",
        "Studio record must be a plain object",
      );
    }
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw repositoryError(
        "PROGRAM_STUDIO_REVISION_INVALID",
        "expectedRevision must be a non-negative integer",
      );
    }

    return serialized(async () => {
      let written = null;
      const apply = current => {
        const base = current === undefined || current === null
          ? {}
          : isPlainObject(current)
            ? structuredClone(current)
            : null;
        if (!base) {
          throw repositoryError(
            "PROGRAM_STUDIO_STORAGE_INVALID",
            "Plugin data must be a plain object",
          );
        }
        const envelope = normalizeEnvelope(base[PROGRAM_STUDIO_STORAGE_KEY]);
        const existing = envelope.cards[cardId];
        const actualRevision = existing?.revision ?? 0;
        if (expectedRevision !== actualRevision) {
          throw repositoryError(
            "PROGRAM_STUDIO_REVISION_CONFLICT",
            "The Studio record changed before this write",
          );
        }
        const nextRecord = {
          ...cloneJson(record),
          revision: actualRevision + 1,
        };
        const nextEnvelope = {
          schemaVersion: PROGRAM_STUDIO_STORAGE_SCHEMA_VERSION,
          revision: envelope.revision + 1,
          cards: {
            ...envelope.cards,
            [cardId]: nextRecord,
          },
        };
        const nextData = {
          ...base,
          [PROGRAM_STUDIO_STORAGE_KEY]: nextEnvelope,
        };
        const size = Buffer.byteLength(JSON.stringify(nextData), "utf8");
        if (size > maxBytes) {
          throw repositoryError(
            "PROGRAM_STUDIO_STORAGE_LIMIT",
            "Studio data exceeds the " + maxBytes + "-byte storage limit",
          );
        }
        written = nextRecord;
        return nextData;
      };

      if (typeof tavern.updatePluginData === "function") {
        await tavern.updatePluginData(apply);
      } else {
        const current = await tavern.readPluginData();
        await tavern.savePluginData({ data: apply(current) });
      }
      if (!written) {
        throw repositoryError(
          "PROGRAM_STUDIO_STORAGE_WRITE_FAILED",
          "The host did not complete the Studio write",
        );
      }
      return cloneJson(written);
    });
  }

  return Object.freeze({
    readEnvelope,
    readCard,
    writeCard,
  });
}
