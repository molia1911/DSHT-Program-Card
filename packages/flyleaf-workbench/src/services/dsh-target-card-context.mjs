import { MAX_OPENINGS } from "./opening-presets.mjs";

function contextError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function cloneJson(value, code = "TARGET_CARD_CONTEXT_INVALID") {
  try {
    return structuredClone(value);
  } catch (cause) {
    throw contextError(code, "Target-card context must be structured-cloneable", cause);
  }
}

function abortIfNeeded(signal) {
  if (signal?.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : contextError("TARGET_CARD_READ_ABORTED", "Target-card read was aborted");
  }
}

function validateCardId(cardId) {
  if (typeof cardId !== "string" || !cardId.trim() || cardId.length > 512) {
    throw contextError("TARGET_CARD_ID_INVALID", "DSH did not return a valid current card ID");
  }
}

function validateRevision(revision) {
  if (!Number.isSafeInteger(revision) || revision < 0) {
    throw contextError("TARGET_CARD_REVISION_INVALID", "DSH cardRevision must return a non-negative integer");
  }
}

function boundedText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function openingOption(value, index) {
  const opening = boundedText(String(value ?? "").replace(/\r\n?/g, "\n"), 400);
  if (!opening) return null;
  const firstLine = opening
    .split(/\n+/)
    .map(line => line.trim())
    .find(Boolean) || opening;
  const label = Array.from(firstLine).slice(0, 42).join("");
  return {
    id: index === 0 ? "primary" : "alternate-" + index,
    index,
    label: Array.from(firstLine).length > 42 ? label + "…" : label,
    preview: opening,
  };
}

function narrativeIdentityOf(data, rawCard) {
  const identity = {};
  for (const [field, limit] of [
    ["description", 1_500],
    ["personality", 1_500],
    ["scenario", 1_500],
  ]) {
    const value = boundedText(data?.[field], limit);
    if (value) identity[field] = value;
  }
  const bookEntries = data?.character_book?.entries;
  const entries = Array.isArray(bookEntries)
    ? bookEntries
    : isPlainObject(bookEntries)
      ? Object.values(bookEntries)
      : [];
  const worldbookTitles = [];
  const seen = new Set();
  for (const entry of entries) {
    if (!isPlainObject(entry) || entry.enabled === false) continue;
    const title = boundedText(entry.comment || entry.name || entry.title, 120);
    if (!title || seen.has(title)) continue;
    seen.add(title);
    worldbookTitles.push(title);
    if (worldbookTitles.length === 20) break;
  }
  if (worldbookTitles.length) identity.worldbookTitles = worldbookTitles;
  const openingValues = [
    data?.first_mes || rawCard?.first_mes,
    ...(Array.isArray(data?.alternate_greetings)
      ? data.alternate_greetings
      : []),
  ];
  const openingOptions = openingValues
    .slice(0, MAX_OPENINGS)
    .map(openingOption)
    .filter(Boolean);
  if (openingOptions.length) identity.openingOptions = openingOptions;
  return identity;
}

/**
 * Reads only the card that DSH has already bound to this GameMode gameId.
 *
 * This adapter does not import cards, pick a card, decide Profile compatibility,
 * or claim that a runtime Provider is registered. It captures a stable
 * work-version declaration snapshot; the injected compatibility resolver must
 * still validate the declaration against the trusted Catalog and Provider
 * Manifest.
 */
export function createHostTargetCardContextReader({ tavern } = {}) {
  if (!tavern || typeof tavern !== "object") {
    throw new TypeError("DSH target-card reader requires the bound ctx.tavern service");
  }
  if (typeof tavern.getGameCardId !== "function"
    || typeof tavern.cardRevision !== "function"
    || typeof tavern.readCardRaw !== "function") {
    throw contextError(
      "TARGET_CARD_HOST_API_UNAVAILABLE",
      "DSH getGameCardId, cardRevision, and readCardRaw APIs are required",
    );
  }

  return async function readCurrentTargetCard({ gameId, signal } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw contextError("INVALID_GAME_ID", "Target-card lookup requires a non-empty DSH gameId");
    }
    if (tavern.capabilities?.scriptLibrary !== 1) {
      throw contextError(
        "TARGET_CARD_CAPABILITY_UNAVAILABLE",
        "The DSH host does not advertise the card-library API capability",
      );
    }
    abortIfNeeded(signal);

    // Keep all service calls as tavern.method(...) calls. DSH derives the
    // calling plugin Owner from the service method's this binding.
    const cardId = await tavern.getGameCardId({ gameId });
    abortIfNeeded(signal);
    if (cardId === null || cardId === undefined) {
      throw contextError("TARGET_CARD_NOT_BOUND", "The current DSH game has no bound imported target card");
    }
    validateCardId(cardId);

    const revisionBefore = await tavern.cardRevision({ card: cardId });
    abortIfNeeded(signal);
    validateRevision(revisionBefore);

    const rawCard = await tavern.readCardRaw({ card: cardId });
    abortIfNeeded(signal);
    if (!isPlainObject(rawCard) || !isPlainObject(rawCard.data)) {
      throw contextError("TARGET_CARD_RAW_INVALID", "DSH returned an invalid raw work-version card");
    }
    const extensions = rawCard.data.extensions;
    if (!isPlainObject(extensions)) {
      throw contextError("TARGET_CARD_DECLARATION_MISSING", "The current card has no data.extensions object");
    }
    const declaration = extensions.flyleaf_workbench;
    if (!isPlainObject(declaration)) {
      throw contextError(
        "TARGET_CARD_DECLARATION_MISSING",
        "The current card does not declare data.extensions.flyleaf_workbench",
      );
    }
    if (declaration.schemaVersion !== 1 || declaration.kind !== "program-driven-card") {
      throw contextError(
        "TARGET_CARD_DECLARATION_UNSUPPORTED",
        "The current card declaration must use the supported program-driven-card schema version",
      );
    }

    const revisionAfter = await tavern.cardRevision({ card: cardId });
    abortIfNeeded(signal);
    validateRevision(revisionAfter);
    if (revisionAfter !== revisionBefore) {
      throw contextError(
        "TARGET_CARD_CHANGED_DURING_READ",
        "The target card changed while its capability declaration was being read; retry with a fresh revision",
      );
    }

    const name = typeof rawCard.data.name === "string"
      ? rawCard.data.name
      : typeof rawCard.name === "string"
        ? rawCard.name
        : "";
    const identity = narrativeIdentityOf(rawCard.data, rawCard);

    return {
      gameId,
      targetCard: {
        cardId,
        path: cardId,
        ...(name ? { name } : {}),
        ...(Object.keys(identity).length ? { identity } : {}),
      },
      targetCardRevision: revisionBefore,
      targetFingerprint: null,
      capabilityDeclaration: cloneJson(declaration),
    };
  };
}

/**
 * Composes the DSH card reader with a trusted Catalog/Manifest compatibility
 * resolver. Identity and revision returned by the card reader always win over
 * similarly named fields returned by the compatibility resolver.
 */
export function createHostTargetCardCreationContextResolver({
  readTargetCard,
  resolveCompatibilityContext,
} = {}) {
  if (typeof readTargetCard !== "function") {
    throw new TypeError("Creation-context resolver requires readTargetCard");
  }
  if (typeof resolveCompatibilityContext !== "function") {
    throw new TypeError("Creation-context resolver requires resolveCompatibilityContext");
  }

  return async function resolveDSHCreationContext({ gameId, input, signal, agent } = {}) {
    const target = await readTargetCard({ gameId, signal });
    abortIfNeeded(signal);
    if (!isPlainObject(target)
      || target.gameId !== gameId
      || !isPlainObject(target.targetCard)
      || typeof target.targetCard.cardId !== "string"
      || !Number.isSafeInteger(target.targetCardRevision)
      || !isPlainObject(target.capabilityDeclaration)) {
      throw contextError("TARGET_CARD_CONTEXT_INVALID", "DSH target-card reader returned an invalid context");
    }

    const compatibility = await resolveCompatibilityContext({
      gameId,
      input: cloneJson(input ?? null),
      signal,
      agent,
      targetCardContext: cloneJson(target),
    });
    abortIfNeeded(signal);
    if (!isPlainObject(compatibility)
      || !Array.isArray(compatibility.eligibleProfiles)
      || compatibility.eligibleProfiles.length === 0
      || !isPlainObject(compatibility.compatibilitySnapshot)
      || !isPlainObject(compatibility.runtimeLink)
      || compatibility.runtimeLink.gameId !== gameId
      || typeof compatibility.runtimeLink.providerKey !== "string"
      || !compatibility.runtimeLink.providerKey.trim()
      || !Number.isSafeInteger(compatibility.runtimeLink.gameModeVersion)
      || compatibility.runtimeLink.gameModeVersion < 1) {
      throw contextError(
        "TARGET_CARD_COMPATIBILITY_CONTEXT_INVALID",
        "A fully compatible target card requires at least one Profile candidate, compatibility evidence, and a Provider bound to this gameId",
      );
    }
    const seen = new Set();
    for (const profile of compatibility.eligibleProfiles) {
      if (!isPlainObject(profile)
        || typeof profile.id !== "string" || !profile.id.trim()
        || typeof profile.version !== "string" || !profile.version.trim()) {
        throw contextError("TARGET_CARD_COMPATIBILITY_CONTEXT_INVALID", "Eligible Profile candidates require exact non-empty IDs and versions");
      }
      const key = profile.id + "@" + profile.version;
      if (seen.has(key)) {
        throw contextError("TARGET_CARD_COMPATIBILITY_CONTEXT_INVALID", "Eligible Profile candidates must be unique");
      }
      seen.add(key);
    }

    return {
      ...cloneJson(compatibility),
      targetCard: cloneJson(target.targetCard),
      targetCardRevision: target.targetCardRevision,
      targetFingerprint: target.targetFingerprint ?? null,
    };
  };
}
