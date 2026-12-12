import {
  OPENING_SETUP_CARD_STATES,
  createOpeningSetupCardReader,
  normalizeOpeningSetupCardLinks,
} from "./opening-setup-card-links.mjs";

const HANDLER_NAME = /^[a-z0-9][a-z0-9._:/-]{0,95}$/;
const SETTING_KEY = "openingSetupEnabled";
const SETTING_VERSION_KEY = "openingSetupVersion";
const CARD_LINKS_KEY = "openingSetupCardLinks";
const SETTING_VERSION = 2;

function gateError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function publicError(error) {
  if (!error) return null;
  return {
    code: typeof error.code === "string" ? error.code : "OPENING_SETUP_FEATURE_FAILED",
    message: String(error.message || error),
  };
}

export function openingSetupSettingsHandlerName(pluginName) {
  if (typeof pluginName !== "string" || !HANDLER_NAME.test(pluginName)) {
    throw new TypeError("Opening setup gate requires a valid plugin name");
  }
  return pluginName + "/opening-settings";
}

/**
 * Keeps the player-facing setting alive even when the feature is disabled.
 * The gameplay runtime is started only after a stored preference resolves to
 * true, and is disposed before a disable is reported as complete.
 */
export function createOpeningSetupGate({
  tavern,
  pluginName,
  defaultEnabled = false,
  cardDeclarationSchemaVersion = 1,
  startFeature,
  logger = console,
} = {}) {
  if (typeof startFeature !== "function") {
    throw new TypeError("Opening setup gate requires startFeature");
  }
  if (typeof defaultEnabled !== "boolean") {
    throw new TypeError("Opening setup gate defaultEnabled must be a boolean");
  }
  if (!Number.isSafeInteger(cardDeclarationSchemaVersion)
    || cardDeclarationSchemaVersion < 1) {
    throw new TypeError(
      "Opening setup gate cardDeclarationSchemaVersion must be a positive integer",
    );
  }
  const handlerName = openingSetupSettingsHandlerName(pluginName);

  return Object.freeze({
    async apply(ctx) {
      if (!tavern || typeof tavern !== "object") {
        throw gateError(
          "OPENING_SETUP_HOST_UNAVAILABLE",
          "Opening setup settings require the Tavern host service",
        );
      }
      if (typeof tavern.handle !== "function") {
        throw gateError(
          "OPENING_SETUP_SETTINGS_API_UNAVAILABLE",
          "This Tavern version cannot register the opening setup settings endpoint",
        );
      }
      if (typeof tavern.readPluginData !== "function") {
        throw gateError(
          "OPENING_SETUP_STORAGE_UNAVAILABLE",
          "This Tavern version cannot read the opening setup preference",
        );
      }

      let disposed = false;
      let featureDispose = null;
      let featureError = null;
      let desiredEnabled = defaultEnabled;
      let persisted = false;
      let linkedCards = [];
      let cardReader = null;
      let cardReaderError = null;
      let serial = Promise.resolve();

      try {
        cardReader = createOpeningSetupCardReader({
          tavern,
          supportedDeclarationSchemaVersion: cardDeclarationSchemaVersion,
        });
      } catch (error) {
        cardReaderError = error;
      }

      async function snapshot() {
        let cards = [];
        let cardsError = cardReaderError ? publicError(cardReaderError) : null;
        if (cardReader) {
          try {
            cards = await cardReader.list({ linkedCards });
          } catch (error) {
            cardsError = publicError(error);
          }
        }
        return {
          openingSetupEnabled: desiredEnabled,
          active: featureDispose !== null,
          persisted,
          error: publicError(featureError),
          cards,
          cardsError,
        };
      }

      function disposeFeature() {
        if (!featureDispose) return;
        const dispose = featureDispose;
        featureDispose = null;
        dispose();
      }

      function isCardLinked(cardId) {
        return typeof cardId === "string"
          && linkedCards.some(link => link.cardId === cardId);
      }

      async function readPreference() {
        const data = await tavern.readPluginData();
        if (data === null || data === undefined) {
          return { enabled: defaultEnabled, links: [], persisted: false };
        }
        if (!isPlainObject(data)) {
          throw gateError(
            "OPENING_SETUP_STORAGE_INVALID",
            "Stored opening setup settings must be a plain object",
          );
        }
        if (!Object.hasOwn(data, SETTING_KEY)) {
          return {
            enabled: defaultEnabled,
            links: normalizeOpeningSetupCardLinks(data[CARD_LINKS_KEY]),
            persisted: Object.hasOwn(data, CARD_LINKS_KEY),
          };
        }
        if (typeof data[SETTING_KEY] !== "boolean") {
          throw gateError(
            "OPENING_SETUP_STORAGE_INVALID",
            "Stored openingSetupEnabled must be a boolean",
          );
        }
        return {
          enabled: data[SETTING_KEY],
          links: normalizeOpeningSetupCardLinks(data[CARD_LINKS_KEY]),
          persisted: true,
        };
      }

      function nextData(current, {
        enabled = desiredEnabled,
        links = linkedCards,
      } = {}) {
        const base = current === null || current === undefined
          ? {}
          : isPlainObject(current)
            ? structuredClone(current)
            : null;
        if (!base) {
          throw gateError(
            "OPENING_SETUP_STORAGE_INVALID",
            "Stored opening setup settings must be a plain object",
          );
        }
        return {
          ...base,
          [SETTING_VERSION_KEY]: SETTING_VERSION,
          [SETTING_KEY]: enabled,
          [CARD_LINKS_KEY]: normalizeOpeningSetupCardLinks(links),
        };
      }

      async function writeData(update) {
        if (typeof tavern.updatePluginData === "function") {
          await tavern.updatePluginData(current => update(current));
          return;
        }
        if (typeof tavern.savePluginData !== "function") {
          throw gateError(
            "OPENING_SETUP_STORAGE_WRITE_UNAVAILABLE",
            "This Tavern version cannot save the opening setup preference",
          );
        }
        const current = await tavern.readPluginData();
        await tavern.savePluginData({ data: update(current) });
      }

      async function writePreference(enabled, links = linkedCards) {
        await writeData(current => nextData(current, { enabled, links }));
      }

      async function writeLinks(links) {
        await writeData(current => nextData(current, {
          enabled: desiredEnabled,
          links,
        }));
      }

      async function startRuntime() {
        if (featureDispose) return;
        try {
          const dispose = await startFeature({
            linkedCards: normalizeOpeningSetupCardLinks(linkedCards),
            isCardLinked,
          });
          if (typeof dispose !== "function") {
            throw gateError(
              "OPENING_SETUP_FEATURE_DISPOSE_MISSING",
              "Opening setup runtime must return a dispose function",
            );
          }
          featureDispose = dispose;
          featureError = null;
        } catch (error) {
          featureError = error;
          throw error;
        }
      }

      function syncRuntimeToLinks() {
        if (desiredEnabled && linkedCards.length > 0) return;
        disposeFeature();
        featureError = null;
      }

      function serialized(work) {
        const run = serial.then(work, work);
        serial = run.catch(() => {});
        return run;
      }

      async function setEnabled(enabled) {
        if (typeof enabled !== "boolean") {
          throw gateError(
            "OPENING_SETUP_SETTING_INVALID",
            "openingSetupEnabled must be a boolean",
          );
        }
        return serialized(async () => {
          if (disposed) {
            throw gateError(
              "OPENING_SETUP_GATE_DISPOSED",
              "Opening setup settings are no longer available",
            );
          }
          if (enabled) {
            const wasActive = featureDispose !== null;
            const previousDesired = desiredEnabled;
            desiredEnabled = true;
            try {
              if (linkedCards.length > 0) await startRuntime();
              await writePreference(true);
            } catch (error) {
              desiredEnabled = previousDesired;
              if (!wasActive) disposeFeature();
              featureError = error;
              throw error;
            }
            persisted = true;
            featureError = null;
            return snapshot();
          }

          await writePreference(false);
          desiredEnabled = false;
          persisted = true;
          featureError = null;
          disposeFeature();
          return snapshot();
        });
      }

      async function linkCard(cardId) {
        if (typeof cardId !== "string" || !cardId.trim()) {
          throw gateError(
            "OPENING_SETUP_CARD_ID_INVALID",
            "opening setup cardId must be a non-empty string",
          );
        }
        return serialized(async () => {
          if (disposed) {
            throw gateError(
              "OPENING_SETUP_GATE_DISPOSED",
              "Opening setup settings are no longer available",
            );
          }
          if (!cardReader) {
            throw cardReaderError || gateError(
              "OPENING_SETUP_CARD_LIBRARY_UNAVAILABLE",
              "The DSH host cannot list imported cards",
            );
          }
          const cards = await cardReader.list({ linkedCards });
          const card = cards.find(item => item.cardId === cardId.trim());
          if (!card) {
            throw gateError(
              "OPENING_SETUP_CARD_NOT_FOUND",
              "The selected card is not present in the DSH card library",
            );
          }
          if (![
            OPENING_SETUP_CARD_STATES.UNLINKED,
            OPENING_SETUP_CARD_STATES.CHANGED,
          ].includes(card.openingSetupState)) {
            throw gateError(
              card.error?.code || "OPENING_SETUP_CARD_UNSUPPORTED",
              card.error?.message || "The selected card does not declare program-driven-card support",
            );
          }
          const nextLinks = [
            ...linkedCards.filter(link => link.cardId !== card.cardId),
            {
              cardId: card.cardId,
              name: card.name,
              revision: card.revision,
            },
          ];
          const normalized = normalizeOpeningSetupCardLinks(nextLinks);
          const previousLinks = linkedCards;
          const wasActive = featureDispose !== null;
          linkedCards = normalized;
          try {
            if (desiredEnabled && !featureDispose) await startRuntime();
            await writeLinks(normalized);
          } catch (error) {
            linkedCards = previousLinks;
            if (!wasActive) disposeFeature();
            featureError = error;
            throw error;
          }
          persisted = true;
          featureError = null;
          return snapshot();
        });
      }

      async function unlinkCard(cardId) {
        if (typeof cardId !== "string" || !cardId.trim()) {
          throw gateError(
            "OPENING_SETUP_CARD_ID_INVALID",
            "opening setup cardId must be a non-empty string",
          );
        }
        return serialized(async () => {
          if (disposed) {
            throw gateError(
              "OPENING_SETUP_GATE_DISPOSED",
              "Opening setup settings are no longer available",
            );
          }
          const nextLinks = linkedCards.filter(link => link.cardId !== cardId.trim());
          if (nextLinks.length !== linkedCards.length) {
            await writeLinks(nextLinks);
            linkedCards = nextLinks;
            persisted = true;
          }
          syncRuntimeToLinks();
          return snapshot();
        });
      }

      async function currentCard(args) {
        if (typeof args.gameId !== "string" || !args.gameId.trim()) {
          throw gateError(
            "OPENING_SETUP_GAME_ID_INVALID",
            "Opening setup current-card lookup requires a non-empty gameId",
          );
        }
        if (typeof tavern.getGameCardId !== "function") {
          throw gateError(
            "OPENING_SETUP_CURRENT_CARD_API_UNAVAILABLE",
            "This Tavern version cannot resolve the card bound to the current game",
          );
        }
        if (!cardReader) {
          throw cardReaderError || gateError(
            "OPENING_SETUP_CARD_LIBRARY_UNAVAILABLE",
            "The DSH host cannot list imported cards",
          );
        }
        const cardId = await tavern.getGameCardId({ gameId: args.gameId.trim() });
        if (cardId === null || cardId === undefined) {
          return {
            gameId: args.gameId.trim(),
            cardId: null,
            linked: false,
            openingSetupState: OPENING_SETUP_CARD_STATES.MISSING,
          };
        }
        if (typeof cardId !== "string" || !cardId.trim()) {
          throw gateError(
            "OPENING_SETUP_CARD_ID_INVALID",
            "DSH returned an invalid current-card identifier",
          );
        }
        const cards = await cardReader.list({ linkedCards });
        const card = cards.find(item => item.cardId === cardId.trim());
        if (!card) {
          return {
            gameId: args.gameId.trim(),
            cardId: cardId.trim(),
            linked: false,
            openingSetupState: OPENING_SETUP_CARD_STATES.MISSING,
          };
        }
        return {
          gameId: args.gameId.trim(),
          cardId: card.cardId,
          linked: card.linked === true
            && card.openingSetupState === OPENING_SETUP_CARD_STATES.READY,
          openingSetupState: card.openingSetupState,
        };
      }

      async function settings(args = {}) {
        if (args === null || typeof args !== "object" || Array.isArray(args)) {
          throw gateError(
            "OPENING_SETUP_SETTING_INVALID",
            "Opening setup settings arguments must be an object",
          );
        }
        const operation = args.op ?? "get";
        if (operation === "get") return snapshot();
        if (operation === "currentCard") return currentCard(args);
        if (operation === "set") {
          return setEnabled(args.openingSetupEnabled);
        }
        if (operation === "linkCard") return linkCard(args.cardId);
        if (operation === "unlinkCard") return unlinkCard(args.cardId);
        throw gateError(
          "OPENING_SETUP_SETTING_OPERATION_INVALID",
          "Unknown opening setup settings operation",
        );
      }

      function dispose() {
        if (disposed) return;
        disposed = true;
        try {
          disposeFeature();
        } finally {
          disposeHandler?.();
        }
      }

      const disposeHandler = tavern.handle(handlerName, settings);
      try {
        const preference = await readPreference();
        desiredEnabled = preference.enabled;
        linkedCards = preference.links;
        persisted = preference.persisted;
        if (desiredEnabled && linkedCards.length > 0) {
          try {
            await startRuntime();
          } catch (error) {
            logger?.warn?.(
              "[dsht-program-card] opening setup is stored as enabled,"
              + " but its runtime could not start",
              error,
            );
          }
        } else {
          disposeFeature();
        }
        if (typeof ctx?.effect === "function") {
          ctx.effect(() => dispose, pluginName + ": opening setup gate");
        }
        return dispose;
      } catch (error) {
        dispose();
        throw error;
      }
    },
  });
}
