import { createHash } from "node:crypto";

import { parseOpeningCardDeclaration } from "./declaration.mjs";
import { canonicalJsonString, isPlainObject } from "./json-value.mjs";

export const OPENING_GAME_MODE_NAME = "opening";
export const OPENING_PROVIDER_KEY = "dsht-program-card:opening";
export const OPENING_CARD_MARKER = "dsht-program-card:opening";

function readerError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function abortIfNeeded(signal) {
  if (signal?.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : readerError("OPENING_CARD_READ_ABORTED", "Opening card read was aborted");
  }
}

function boundedText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function cardIdentity(data) {
  const identity = {};
  for (const [field, limit] of [
    ["description", 1_500],
    ["personality", 1_500],
    ["scenario", 1_500],
  ]) {
    const value = boundedText(data?.[field], limit);
    if (value) identity[field] = value;
  }
  return identity;
}

function cardFingerprint(rawCard, declarationFingerprint) {
  return "sha256:" + createHash("sha256")
    .update(canonicalJsonString(rawCard), "utf8")
    .update("\0", "utf8")
    .update(declarationFingerprint, "utf8")
    .digest("hex");
}

export function createOpeningCardReader({ tavern, moduleCatalog } = {}) {
  if (!tavern || typeof tavern !== "object") {
    throw new TypeError("Opening card reader requires ctx.tavern");
  }
  for (const method of ["getGameCardId", "cardRevision", "readCardRaw"]) {
    if (typeof tavern[method] !== "function") {
      throw readerError(
        "OPENING_CARD_HOST_API_UNAVAILABLE",
        "DSH getGameCardId, cardRevision, and readCardRaw APIs are required",
      );
    }
  }

  return async function readOpeningCard({ gameId, signal } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw readerError("INVALID_GAME_ID", "Opening card read requires a non-empty gameId");
    }
    abortIfNeeded(signal);
    const cardId = await tavern.getGameCardId({ gameId });
    abortIfNeeded(signal);
    if (cardId === null || cardId === undefined) {
      throw readerError("OPENING_CARD_NOT_BOUND", "The current game has no bound card");
    }
    if (typeof cardId !== "string" || !cardId.trim() || cardId.length > 512) {
      throw readerError("OPENING_CARD_ID_INVALID", "DSH returned an invalid card ID");
    }

    const revisionBefore = await tavern.cardRevision({ card: cardId });
    abortIfNeeded(signal);
    if (!(typeof revisionBefore === "string" && revisionBefore.trim())
      && !(Number.isSafeInteger(revisionBefore) && revisionBefore >= 0)) {
      throw readerError("OPENING_CARD_REVISION_INVALID", "DSH returned an invalid card revision");
    }
    const rawCard = await tavern.readCardRaw({ card: cardId });
    abortIfNeeded(signal);
    if (!isPlainObject(rawCard) || !isPlainObject(rawCard.data)) {
      throw readerError("OPENING_CARD_RAW_INVALID", "DSH returned an invalid raw card");
    }
    const extensions = rawCard.data.extensions;
    if (!isPlainObject(extensions)) {
      throw readerError("OPENING_CARD_DECLARATION_MISSING", "The card has no data.extensions object");
    }
    const marker = extensions.dsh_qfguhq?.oqziXdls;
    if (marker !== OPENING_CARD_MARKER) {
      throw readerError(
        "OPENING_CARD_MARKER_MISSING",
        "The card does not opt in to dsht-program-card:opening",
      );
    }
    if (extensions.openingSetup !== undefined || rawCard.data.openingSetup !== undefined) {
      throw readerError(
        "OPENING_SETUP_CONFLICT",
        "The card declares both the host openingSetup form and the shared opening workspace",
      );
    }
    if (!isPlainObject(extensions.dsht_program_card)) {
      throw readerError(
        "OPENING_CARD_DECLARATION_MISSING",
        "The card does not declare data.extensions.dsht_program_card",
      );
    }
    const parsed = parseOpeningCardDeclaration(
      extensions.dsht_program_card,
      { moduleCatalog },
    );

    const revisionAfter = await tavern.cardRevision({ card: cardId });
    abortIfNeeded(signal);
    if (revisionAfter !== revisionBefore) {
      throw readerError(
        "OPENING_CARD_CHANGED_DURING_READ",
        "The card changed while its opening declaration was being read",
      );
    }
    const name = boundedText(rawCard.data.name || rawCard.name, 160);
    return Object.freeze({
      gameId,
      targetCard: Object.freeze({
        cardId,
        ...(name ? { name } : {}),
        identity: Object.freeze(cardIdentity(rawCard.data)),
      }),
      targetCardRevision: revisionBefore,
      targetFingerprint: cardFingerprint(rawCard, parsed.fingerprint),
      declaration: parsed.declaration,
      profiles: parsed.profiles,
    });
  };
}

