const MAX_CARD_ID = 512;
const MAX_CARD_NAME = 512;

export const OPENING_SETUP_CARD_STATES = Object.freeze({
  UNLINKED: "unlinked",
  READY: "ready",
  UNSUPPORTED: "unsupported",
  MISSING: "missing",
  CHANGED: "changed",
  INCOMPATIBLE: "incompatible",
});

function cardLinkError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function cardDataOf(rawCard) {
  if (!isPlainObject(rawCard)) return null;
  const candidates = [
    rawCard.raw?.data,
    rawCard.raw?.raw?.data,
    rawCard.data,
    rawCard,
  ];
  return candidates.find(candidate => isPlainObject(candidate)) || null;
}

function abortIfNeeded(signal) {
  if (signal?.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : cardLinkError("OPENING_SETUP_CARD_READ_ABORTED", "人物卡读取已取消");
  }
}

function cardIdOf(value) {
  if (typeof value !== "string" || !value.trim() || value.length > MAX_CARD_ID) {
    throw cardLinkError("OPENING_SETUP_CARD_ID_INVALID", "人物卡标识无效");
  }
  return value.trim();
}

function cardNameOf(value, fallback = "") {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value !== "string" || value.length > MAX_CARD_NAME) {
    throw cardLinkError("OPENING_SETUP_CARD_NAME_INVALID", "人物卡名称无效");
  }
  return value.trim();
}

function cardRevisionOf(value) {
  if (value === undefined || value === null) return null;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw cardLinkError(
      "OPENING_SETUP_CARD_REVISION_INVALID",
      "Opening setup card revision must be a non-negative integer",
    );
  }
  return value;
}

export function normalizeOpeningSetupCardLinks(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw cardLinkError(
      "OPENING_SETUP_CARD_LINKS_INVALID",
      "openingSetupCardLinks must be an array",
    );
  }
  const seen = new Set();
  const links = [];
  for (const item of value) {
    if (!isPlainObject(item)) {
      throw cardLinkError(
        "OPENING_SETUP_CARD_LINKS_INVALID",
        "Every opening setup card link must be an object",
      );
    }
    const cardId = cardIdOf(item.cardId);
    if (seen.has(cardId)) {
      throw cardLinkError(
        "OPENING_SETUP_CARD_LINKS_INVALID",
        "Opening setup card links must not repeat a cardId",
      );
    }
    seen.add(cardId);
    links.push({
      cardId,
      name: cardNameOf(item.name),
      revision: cardRevisionOf(item.revision),
    });
  }
  return links.sort((left, right) => left.cardId.localeCompare(right.cardId));
}

function declarationStateOf(rawCard, supportedSchemaVersion) {
  const extensions = cardDataOf(rawCard)?.extensions;
  if (!isPlainObject(extensions) || !Object.hasOwn(extensions, "dsht_program_card")) {
    return "unsupported";
  }
  const declaration = cardDataOf(rawCard)?.extensions?.dsht_program_card;
  return isPlainObject(declaration)
    && declaration.schemaVersion === supportedSchemaVersion
    && declaration.kind === "program-driven-card"
    ? "supported"
    : "incompatible";
}

function cardStateOf({
  linked,
  link,
  present,
  revision,
}) {
  if (!present) return OPENING_SETUP_CARD_STATES.MISSING;
  if (!linked) return OPENING_SETUP_CARD_STATES.UNLINKED;
  if (link?.revision === null || link?.revision !== revision) {
    return OPENING_SETUP_CARD_STATES.CHANGED;
  }
  return OPENING_SETUP_CARD_STATES.READY;
}

function cardDisplayName(card, rawCard) {
  const data = cardDataOf(rawCard);
  const rawName = typeof data?.name === "string"
    ? data.name
    : typeof rawCard?.name === "string"
      ? rawCard.name
      : "";
  return cardNameOf(card?.name || rawName, String(card?.fileName || card?.id || ""));
}

function isInternalTestCard(card, rawCard) {
  const data = cardDataOf(rawCard);
  if (!isPlainObject(data)) return false;
  const identity = [
    card?.fileName,
    card?.name,
    data.name,
  ].filter(value => typeof value === "string").join(" ");
  if (/(?:^|[\s._-])e2e(?:$|[\s._-])/i.test(identity)
    || /程序式[\s._-]*隔离[\s._-]*测试/i.test(identity)
    || /^stage[\s-]*5\b.*(?:test|测试)/i.test(data.name || card?.name || "")) {
    return true;
  }
  const tags = Array.isArray(data.tags) ? data.tags : [];
  if (tags.some(tag =>
    typeof tag === "string"
    && /^(?:test-only|internal-test)$/i.test(tag.trim()))) {
    return true;
  }
  if (typeof data.creator_notes === "string"
    && /^test-only$/i.test(data.creator_notes.trim())) {
    return true;
  }
  return typeof data.description === "string"
    && /(?:isolated|end-to-end)\b.{0,40}\btest card/i.test(data.description);
}

/**
 * Reads the host's imported card library and annotates each card with whether
 * it declares the supported program-card extension and whether the player has
 * linked it to the opening setup feature. This service never imports, edits, or
 * deletes host cards.
 */
export function createOpeningSetupCardReader({
  tavern,
  supportedDeclarationSchemaVersion = 1,
} = {}) {
  if (!tavern || typeof tavern !== "object"
    || typeof tavern.listCards !== "function"
    || typeof tavern.cardRevision !== "function"
    || typeof tavern.readCardRaw !== "function") {
    throw cardLinkError(
      "OPENING_SETUP_CARD_LIBRARY_UNAVAILABLE",
      "The DSH host does not expose listCards, cardRevision, and readCardRaw",
    );
  }
  if (!Number.isSafeInteger(supportedDeclarationSchemaVersion)
    || supportedDeclarationSchemaVersion < 1) {
    throw cardLinkError(
      "OPENING_SETUP_CARD_SCHEMA_VERSION_INVALID",
      "supportedDeclarationSchemaVersion must be a positive integer",
    );
  }

  async function readOne(card, links, signal) {
    abortIfNeeded(signal);
    const cardId = cardIdOf(card?.id);
    const link = links.get(cardId) || null;
    const linked = link !== null;
    const base = {
      cardId,
      name: cardDisplayName(card, null),
      fileName: typeof card?.fileName === "string" ? card.fileName : "",
      imageUrl: typeof card?.imageUrl === "string" ? card.imageUrl : "",
      linked,
      available: true,
      supported: false,
      openingSetupState: OPENING_SETUP_CARD_STATES.UNSUPPORTED,
      status: OPENING_SETUP_CARD_STATES.UNSUPPORTED,
      revision: null,
      error: null,
    };
    if (typeof card?.error === "string" && card.error) {
      return {
        ...base,
        available: false,
        openingSetupState: OPENING_SETUP_CARD_STATES.INCOMPATIBLE,
        status: OPENING_SETUP_CARD_STATES.INCOMPATIBLE,
        error: {
          code: "OPENING_SETUP_CARD_UNREADABLE",
          message: card.error,
        },
      };
    }

    try {
      const revisionBefore = await tavern.cardRevision({ card: cardId });
      abortIfNeeded(signal);
      if (!Number.isSafeInteger(revisionBefore) || revisionBefore < 0) {
        throw cardLinkError(
          "OPENING_SETUP_CARD_REVISION_INVALID",
          "DSH cardRevision must return a non-negative integer",
        );
      }
      const rawCard = await tavern.readCardRaw({ card: cardId });
      abortIfNeeded(signal);
      if (!isPlainObject(rawCard) || !cardDataOf(rawCard)) {
        throw cardLinkError(
          "OPENING_SETUP_CARD_RAW_INVALID",
          "DSH returned an invalid raw card",
        );
      }
      const revisionAfter = await tavern.cardRevision({ card: cardId });
      abortIfNeeded(signal);
      if (!Number.isSafeInteger(revisionAfter) || revisionAfter < 0) {
        throw cardLinkError(
          "OPENING_SETUP_CARD_REVISION_INVALID",
          "DSH cardRevision must return a non-negative integer",
        );
      }
      if (revisionAfter !== revisionBefore) {
        throw cardLinkError(
          "OPENING_SETUP_CARD_CHANGED_DURING_READ",
          "The card changed while its capability declaration was being read",
        );
      }
      const declarationState = declarationStateOf(
        rawCard,
        supportedDeclarationSchemaVersion,
      );
      const openingSetupState = cardStateOf({
        linked,
        link,
        present: true,
        revision: revisionBefore,
      });
      return {
        ...base,
        name: cardDisplayName(card, rawCard),
        revision: revisionBefore,
        supported: declarationState === "supported",
        openingSetupState,
        status: openingSetupState,
        ...(isInternalTestCard(card, rawCard) ? { productVisible: false } : {}),
      };
    } catch (error) {
      return {
        ...base,
        available: false,
        openingSetupState: OPENING_SETUP_CARD_STATES.INCOMPATIBLE,
        status: OPENING_SETUP_CARD_STATES.INCOMPATIBLE,
        error: {
          code: typeof error?.code === "string"
            ? error.code
            : "OPENING_SETUP_CARD_READ_FAILED",
          message: String(error?.message || error || "人物卡读取失败"),
        },
      };
    }
  }

  return Object.freeze({
    async list({ linkedCards = [], signal } = {}) {
      const links = normalizeOpeningSetupCardLinks(linkedCards);
      abortIfNeeded(signal);
      const listed = await tavern.listCards();
      abortIfNeeded(signal);
      if (!Array.isArray(listed)) {
        throw cardLinkError(
          "OPENING_SETUP_CARD_LIST_INVALID",
          "DSH listCards must return an array",
        );
      }
      const linksById = new Map(links.map(link => [link.cardId, link]));
      const cards = await Promise.all(
        listed.map(card => readOne(card, linksById, signal)),
      );
      const present = new Set(cards.map(card => card.cardId));
      for (const link of links) {
        if (present.has(link.cardId)) continue;
        cards.push({
          cardId: link.cardId,
          name: link.name,
          fileName: "",
          imageUrl: "",
          linked: true,
          available: false,
          supported: false,
          openingSetupState: OPENING_SETUP_CARD_STATES.MISSING,
          status: OPENING_SETUP_CARD_STATES.MISSING,
          revision: null,
          error: {
            code: "OPENING_SETUP_CARD_MISSING",
            message: "这张人物卡已不在宿主的导入库中",
          },
        });
      }
      return cards.sort((left, right) => {
        if (left.linked !== right.linked) return left.linked ? -1 : 1;
        return left.name.localeCompare(right.name)
          || left.cardId.localeCompare(right.cardId);
      });
    },
  });
}
