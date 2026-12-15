export const RUNTIME_PRESENTATION_SCHEMA_VERSION = 1;

export const RUNTIME_PRESENTATION_THEMES = Object.freeze([
  "inherit",
  "deep",
  "mist",
]);

export const RUNTIME_BACKGROUND_KINDS = Object.freeze([
  "none",
  "card-cover",
]);

export const RUNTIME_PORTRAIT_SOURCES = Object.freeze([
  "none",
  "cast-asset",
]);

const IDENTIFIER = /^[a-z][a-z\d._-]{0,63}$/;
const SAFE_HOST_ASSET_URL = /^\/api\/dsh-tavern\/[A-Za-z0-9._~!$&'()*+,;=:@%/?#-]{1,2000}$/u;
const SAFE_MEDIA_TYPE = /^image\/(?:png|jpeg|webp|gif)$/u;

function presentationError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function exactKeys(value, allowed, label) {
  if (!isPlainObject(value)) {
    throw presentationError(
      "RUNTIME_PRESENTATION_INVALID",
      label + " must be a plain object",
    );
  }
  const keys = Object.keys(value).sort();
  const expected = [...allowed].sort();
  if (keys.length !== expected.length
    || keys.some((key, index) => key !== expected[index])) {
    throw presentationError(
      "RUNTIME_PRESENTATION_INVALID",
      label + " contains missing or unsupported fields",
    );
  }
}

function optionalKeys(value, allowed, label) {
  if (!isPlainObject(value)) {
    throw presentationError(
      "RUNTIME_PRESENTATION_INVALID",
      label + " must be a plain object",
    );
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      throw presentationError(
        "RUNTIME_PRESENTATION_INVALID",
        label + " contains an unsupported field: " + key,
      );
    }
  }
}

function boundedText(value, label, maxLength) {
  if (typeof value !== "string") {
    throw presentationError(
      "RUNTIME_PRESENTATION_INVALID",
      label + " must be a string",
    );
  }
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if (!normalized
    || normalized.length > maxLength
    || /[\u0000-\u001f<>]/u.test(normalized)) {
    throw presentationError(
      "RUNTIME_PRESENTATION_INVALID",
      label + " is invalid",
    );
  }
  return normalized;
}

export function validateRuntimePresentation(value) {
  if (value === undefined || value === null) return null;
  optionalKeys(
    value,
    ["schemaVersion", "themeId", "background", "portraits"],
    "presentation",
  );
  if (value.schemaVersion !== undefined && value.schemaVersion !== 1) {
    throw presentationError(
      "RUNTIME_PRESENTATION_INVALID",
      "presentation.schemaVersion is unsupported",
    );
  }
  const themeId = value.themeId ?? "inherit";
  if (!RUNTIME_PRESENTATION_THEMES.includes(themeId)) {
    throw presentationError(
      "RUNTIME_PRESENTATION_THEME_INVALID",
      "presentation.themeId is not a controlled theme",
    );
  }
  const backgroundValue = value.background ?? { kind: "none" };
  exactKeys(backgroundValue, ["kind"], "presentation.background");
  if (!RUNTIME_BACKGROUND_KINDS.includes(backgroundValue.kind)) {
    throw presentationError(
      "RUNTIME_PRESENTATION_BACKGROUND_INVALID",
      "presentation.background.kind is not supported",
    );
  }
  const portraitsValue = value.portraits ?? [];
  if (!Array.isArray(portraitsValue) || portraitsValue.length > 8) {
    throw presentationError(
      "RUNTIME_PRESENTATION_PORTRAITS_INVALID",
      "presentation.portraits must be an array with at most 8 slots",
    );
  }
  const slots = new Set();
  const portraits = portraitsValue.map((portrait, index) => {
    const label = "presentation.portraits[" + index + "]";
    exactKeys(portrait, ["slotId", "characterName", "source"], label);
    if (typeof portrait.slotId !== "string"
      || !IDENTIFIER.test(portrait.slotId)
      || slots.has(portrait.slotId)) {
      throw presentationError(
        "RUNTIME_PRESENTATION_PORTRAITS_INVALID",
        label + ".slotId is invalid or duplicated",
      );
    }
    slots.add(portrait.slotId);
    if (!RUNTIME_PORTRAIT_SOURCES.includes(portrait.source)) {
      throw presentationError(
        "RUNTIME_PRESENTATION_PORTRAITS_INVALID",
        label + ".source is not supported",
      );
    }
    return {
      slotId: portrait.slotId,
      characterName: boundedText(
        portrait.characterName,
        label + ".characterName",
        120,
      ),
      source: portrait.source,
    };
  });
  if (themeId === "inherit"
    && backgroundValue.kind === "none"
    && portraits.length === 0) {
    return null;
  }
  return {
    schemaVersion: RUNTIME_PRESENTATION_SCHEMA_VERSION,
    themeId,
    background: { kind: backgroundValue.kind },
    portraits,
  };
}

function safeHostAssetUrl(value) {
  if (typeof value !== "string"
    || value.length > 2048
    || !SAFE_HOST_ASSET_URL.test(value)
    || value.includes("..")
    || value.includes("\\")) {
    return null;
  }
  return value;
}

function safeMediaType(value, fallback = "image/png") {
  return typeof value === "string" && SAFE_MEDIA_TYPE.test(value)
    ? value
    : fallback;
}

function portraitAssetUrl(source, character) {
  if (!isPlainObject(character)) return null;
  if (source === "cast-asset") {
    const avatar = safeHostAssetUrl(character.avatarUrl);
    if (avatar) return avatar;
    if (isPlainObject(character.sprites)) {
      for (const value of Object.values(character.sprites)) {
        const sprite = safeHostAssetUrl(value);
        if (sprite) return sprite;
      }
    }
  }
  return null;
}

function characterMatches(character, name) {
  if (!isPlainObject(character)) return false;
  const expected = name.toLocaleLowerCase("zh-Hans-CN");
  const values = [
    character.name,
    ...(Array.isArray(character.aliases) ? character.aliases : []),
  ].filter(value => typeof value === "string");
  return values.some(value =>
    value.trim().toLocaleLowerCase("zh-Hans-CN") === expected);
}

/**
 * Resolves abstract presentation slots into host-owned asset URLs. The
 * renderer never accepts URLs, inline CSS or HTML from the Release itself.
 */
export async function resolveRuntimePresentation({
  presentation,
  gameId,
  getCardImage = null,
  getCastAssets = null,
} = {}) {
  const validated = validateRuntimePresentation(presentation);
  if (!validated) return null;
  let background = {
    kind: validated.background.kind,
    status: "disabled",
    url: null,
    mediaType: null,
  };
  if (validated.background.kind === "card-cover") {
    background = {
      kind: "card-cover",
      status: "unavailable",
      url: null,
      mediaType: null,
    };
    if (typeof getCardImage === "function") {
      try {
        const image = await getCardImage({ gameId });
        const url = safeHostAssetUrl(image?.url);
        if (url) {
          background = {
            kind: "card-cover",
            status: "available",
            url,
            mediaType: safeMediaType(image?.mediaType),
          };
        }
      } catch {}
    }
  }
  let castAssets = null;
  if (validated.portraits.some(portrait =>
    portrait.source === "cast-asset")
    && typeof getCastAssets === "function") {
    try {
      const value = await getCastAssets({ gameId });
      if (isPlainObject(value) && Array.isArray(value.characters)) {
        castAssets = value.characters;
      }
    } catch {}
  }
  const portraits = validated.portraits.map(portrait => {
    if (portrait.source === "none") {
      return {
        ...portrait,
        status: "disabled",
        url: null,
      };
    }
    const character = (castAssets || []).find(item =>
      characterMatches(item, portrait.characterName));
    const url = portraitAssetUrl(portrait.source, character);
    return {
      ...portrait,
      status: url ? "available" : "unavailable",
      url,
    };
  });
  return {
    schemaVersion: RUNTIME_PRESENTATION_SCHEMA_VERSION,
    themeId: validated.themeId,
    background,
    portraits,
  };
}
