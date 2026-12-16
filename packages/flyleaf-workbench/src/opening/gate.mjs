const HANDLER_NAME = /^[a-z0-9][a-z0-9._:/-]{0,95}$/;
const ENABLED_KEY = "openingSetupEnabled";
const VERSION_KEY = "openingSetupVersion";
const CARD_LINKS_KEY = "openingSetupCardLinks";
const LINK_SETTINGS_VERSION = 2;

function gateError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function publicError(error) {
  if (!error) return null;
  return {
    code: typeof error.code === "string" ? error.code : "OPENING_WORKSPACE_START_FAILED",
    message: String(error.message || error),
  };
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function normalizeOpeningCardLinks(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw gateError("OPENING_WORKSPACE_CARD_LINKS_INVALID", "Stored opening card links must be an array");
  }
  const seen = new Set();
  const links = [];
  for (const item of value) {
    if (!isPlainObject(item)
      || typeof item.cardId !== "string"
      || !item.cardId.trim()
      || item.cardId.length > 512
      || (item.name !== undefined && typeof item.name !== "string")
      || (item.revision !== null
        && !(Number.isSafeInteger(item.revision) && item.revision >= 0)
        && !(typeof item.revision === "string" && item.revision.trim()))) {
      throw gateError("OPENING_WORKSPACE_CARD_LINKS_INVALID", "Stored opening card link is invalid");
    }
    const cardId = item.cardId.trim();
    if (seen.has(cardId)) {
      throw gateError("OPENING_WORKSPACE_CARD_LINKS_INVALID", "Opening card links must not repeat a cardId");
    }
    seen.add(cardId);
    links.push(Object.freeze({
      cardId,
      name: typeof item.name === "string" ? item.name : "",
      revision: item.revision,
    }));
  }
  return Object.freeze(links.sort((left, right) => left.cardId.localeCompare(right.cardId)));
}

export function openingWorkspaceSettingsHandlerName(pluginName) {
  if (typeof pluginName !== "string" || !HANDLER_NAME.test(pluginName)) {
    throw new TypeError("Opening workspace gate requires a valid plugin name");
  }
  return pluginName + "/opening-workspace-settings";
}

export function createOpeningWorkspaceGate({
  tavern,
  pluginName,
  defaultEnabled = false,
  startFeature,
  onCardLinksChanged,
  logger = console,
} = {}) {
  if (!tavern || typeof tavern.handle !== "function" || typeof tavern.readPluginData !== "function") {
    throw gateError(
      "OPENING_WORKSPACE_STORAGE_UNAVAILABLE",
      "The host cannot register/read opening workspace settings",
    );
  }
  if (typeof startFeature !== "function") {
    throw new TypeError("Opening workspace gate requires startFeature");
  }
  if (typeof defaultEnabled !== "boolean") {
    throw new TypeError("Opening workspace defaultEnabled must be boolean");
  }
  if (onCardLinksChanged !== undefined && typeof onCardLinksChanged !== "function") {
    throw new TypeError("Opening workspace onCardLinksChanged must be a function");
  }
  const handlerName = openingWorkspaceSettingsHandlerName(pluginName);

  return Object.freeze({
    async apply(ctx) {
      let disposed = false;
      let featureDispose = null;
      let featureError = null;
      let enabled = defaultEnabled;
      let persisted = false;
      let linkedCards = Object.freeze([]);
      let serial = Promise.resolve();

      function publishCardLinks() {
        if (typeof onCardLinksChanged === "function") onCardLinksChanged(linkedCards);
      }

      function snapshot() {
        return {
          openingSetupEnabled: enabled,
          active: featureDispose !== null,
          persisted,
          error: publicError(featureError),
          linkedCards,
          cards: linkedCards.map(link => ({
            cardId: link.cardId,
            name: link.name,
            revision: link.revision,
            linked: true,
            openingSetupState: "ready",
          })),
        };
      }

      async function readPreference() {
        const value = await tavern.readPluginData();
        if (value === null || value === undefined) {
          return { enabled: defaultEnabled, links: Object.freeze([]), persisted: false };
        }
        if (!isPlainObject(value)) {
          throw gateError(
            "OPENING_WORKSPACE_STORAGE_INVALID",
            "Stored opening workspace settings must be an object",
          );
        }
        const links = normalizeOpeningCardLinks(value[CARD_LINKS_KEY]);
        if (!Object.hasOwn(value, ENABLED_KEY)) {
          return { enabled: defaultEnabled, links, persisted: false };
        }
        if (typeof value[ENABLED_KEY] !== "boolean") {
          throw gateError(
            "OPENING_WORKSPACE_STORAGE_INVALID",
            "Stored openingSetupEnabled must be boolean",
          );
        }
        return { enabled: value[ENABLED_KEY], links, persisted: true };
      }

      async function writePreference(value, links = linkedCards) {
        const update = current => {
          if (current !== null && current !== undefined && !isPlainObject(current)) {
            throw gateError(
              "OPENING_WORKSPACE_STORAGE_INVALID",
              "Stored opening workspace settings must be an object",
            );
          }
          return {
            ...(current ?? {}),
            [VERSION_KEY]: LINK_SETTINGS_VERSION,
            [ENABLED_KEY]: value,
            [CARD_LINKS_KEY]: normalizeOpeningCardLinks(links),
          };
        };
        if (typeof tavern.updatePluginData === "function") {
          await tavern.updatePluginData(update);
          return;
        }
        if (typeof tavern.savePluginData !== "function") {
          throw gateError(
            "OPENING_WORKSPACE_STORAGE_WRITE_UNAVAILABLE",
            "The host cannot save opening workspace settings",
          );
        }
        await tavern.savePluginData({ data: update(await tavern.readPluginData()) });
      }

      async function startRuntime() {
        if (featureDispose) return;
        const dispose = await startFeature();
        if (typeof dispose !== "function") {
          throw gateError(
            "OPENING_WORKSPACE_DISPOSE_REQUIRED",
            "Opening workspace runtime must return a cleanup function",
          );
        }
        featureDispose = dispose;
        featureError = null;
      }

      function stopRuntime() {
        const dispose = featureDispose;
        featureDispose = null;
        if (dispose) dispose();
      }

      async function readLinkedCard(cardId, signal) {
        if (typeof cardId !== "string" || !cardId.trim() || cardId.length > 512) {
          throw gateError("OPENING_WORKSPACE_CARD_ID_INVALID", "Opening card link requires a valid cardId");
        }
        if (typeof tavern.listCards !== "function"
          || typeof tavern.cardRevision !== "function"
          || typeof tavern.readCardRaw !== "function") {
          throw gateError(
            "OPENING_WORKSPACE_CARD_LIBRARY_UNAVAILABLE",
            "The DSH host cannot inspect imported cards",
          );
        }
        if (signal?.aborted) {
          throw signal.reason instanceof Error
            ? signal.reason
            : gateError("OPENING_WORKSPACE_CARD_READ_ABORTED", "Card inspection was cancelled");
        }
        const cards = await tavern.listCards();
        const card = Array.isArray(cards)
          ? cards.find(item => item?.id === cardId.trim())
          : null;
        if (!card) {
          throw gateError("OPENING_WORKSPACE_CARD_NOT_FOUND", "The selected card is not present in DSH");
        }
        const revisionBefore = await tavern.cardRevision({ card: card.id });
        const raw = await tavern.readCardRaw({ card: card.id });
        const revisionAfter = await tavern.cardRevision({ card: card.id });
        if (revisionAfter !== revisionBefore) {
          throw gateError(
            "OPENING_WORKSPACE_CARD_CHANGED_DURING_READ",
            "The card changed while its opening capability was read",
          );
        }
        if (typeof revisionBefore !== "string"
          && !(Number.isSafeInteger(revisionBefore) && revisionBefore >= 0)) {
          throw gateError("OPENING_WORKSPACE_CARD_REVISION_INVALID", "DSH returned an invalid card revision");
        }
        const data = raw?.data;
        const extensions = data?.extensions;
        if (!isPlainObject(extensions)) {
          throw gateError(
            "OPENING_WORKSPACE_CARD_UNSUPPORTED",
            "This card does not declare flyleaf-workbench opening support",
          );
        }
        const marker = extensions.dsh_qfguhq?.oqziXdls;
        if (marker !== "flyleaf-workbench:opening"
          || !isPlainObject(extensions.flyleaf_workbench)) {
          throw gateError(
            "OPENING_WORKSPACE_CARD_UNSUPPORTED",
            "This card does not declare flyleaf-workbench opening support",
          );
        }
        return Object.freeze({
          cardId: card.id,
          name: typeof card.name === "string"
            ? card.name
            : typeof data.name === "string"
              ? data.name
              : "",
          revision: revisionBefore,
        });
      }

      async function linkCard(cardId) {
        return serialized(async () => {
          if (disposed) {
            throw gateError("OPENING_WORKSPACE_DISPOSED", "Opening workspace settings are unavailable");
          }
          const card = await readLinkedCard(cardId);
          const nextLinks = Object.freeze([
            ...linkedCards.filter(link => link.cardId !== card.cardId),
            Object.freeze({ cardId: card.cardId, name: card.name, revision: card.revision }),
          ].sort((left, right) => left.cardId.localeCompare(right.cardId)));
          const previousLinks = linkedCards;
          const wasActive = featureDispose !== null;
          linkedCards = nextLinks;
          publishCardLinks();
          try {
            if (enabled && !featureDispose) await startRuntime();
            await writePreference(enabled, nextLinks);
          } catch (error) {
            linkedCards = previousLinks;
            publishCardLinks();
            if (!wasActive) stopRuntime();
            throw error;
          }
          persisted = true;
          featureError = null;
          return snapshot();
        });
      }

      async function listAvailableCards() {
        if (typeof tavern.listCards !== "function") return Object.freeze([]);
        const cards = await tavern.listCards();
        if (!Array.isArray(cards)) return Object.freeze([]);
        return Object.freeze(cards.map(card => ({
          cardId: card.id,
          name: card.name || card.fileName || card.id,
          fileName: card.fileName || "",
          linked: linkedCards.some(link => link.cardId === card.id),
        })));
      }

      async function unlinkCard(cardId) {
        if (typeof cardId !== "string" || !cardId.trim()) {
          throw gateError("OPENING_WORKSPACE_CARD_ID_INVALID", "Opening card link requires a valid cardId");
        }
        return serialized(async () => {
          if (disposed) {
            throw gateError("OPENING_WORKSPACE_DISPOSED", "Opening workspace settings are unavailable");
          }
          const nextLinks = Object.freeze(linkedCards.filter(link => link.cardId !== cardId.trim()));
          if (nextLinks.length !== linkedCards.length) {
            await writePreference(enabled, nextLinks);
            linkedCards = nextLinks;
            publishCardLinks();
            persisted = true;
          }
          if (enabled && linkedCards.length === 0) stopRuntime();
          return snapshot();
        });
      }

      async function currentCard(input) {
        if (typeof input.gameId !== "string" || !input.gameId.trim()) {
          throw gateError("OPENING_WORKSPACE_GAME_ID_INVALID", "Current card lookup requires a gameId");
        }
        if (typeof tavern.getGameCardId !== "function") {
          throw gateError(
            "OPENING_WORKSPACE_CURRENT_CARD_API_UNAVAILABLE",
            "This DSH host cannot resolve the current card",
          );
        }
        const cardId = await tavern.getGameCardId({ gameId: input.gameId.trim() });
        if (typeof cardId !== "string" || !cardId.trim()) {
          return {
            gameId: input.gameId.trim(),
            cardId: null,
            linked: false,
            openingSetupState: "missing",
          };
        }
        const link = linkedCards.find(item => item.cardId === cardId.trim());
        if (!link) {
          return {
            gameId: input.gameId.trim(),
            cardId: cardId.trim(),
            linked: false,
            openingSetupState: "unlinked",
          };
        }
        try {
          const card = await readLinkedCard(link.cardId);
          return {
            gameId: input.gameId.trim(),
            cardId: link.cardId,
            linked: card.revision === link.revision,
            openingSetupState: card.revision === link.revision ? "ready" : "changed",
          };
        } catch (error) {
          return {
            gameId: input.gameId.trim(),
            cardId: link.cardId,
            linked: false,
            openingSetupState: error?.code === "OPENING_WORKSPACE_CARD_NOT_FOUND"
              ? "missing"
              : "changed",
            error: publicError(error),
          };
        }
      }

      function serialized(work) {
        const run = serial.then(work, work);
        serial = run.catch(() => {});
        return run;
      }

      async function setEnabled(value) {
        if (typeof value !== "boolean") {
          throw gateError("OPENING_WORKSPACE_SETTING_INVALID", "openingSetupEnabled must be boolean");
        }
        return serialized(async () => {
          if (disposed) {
            throw gateError("OPENING_WORKSPACE_DISPOSED", "Opening workspace settings are unavailable");
          }
          if (value === enabled && (value ? featureDispose !== null : featureDispose === null)) {
            return snapshot();
          }
          if (value) {
            if (linkedCards.length === 0) {
              await writePreference(true, linkedCards);
              enabled = true;
              persisted = true;
              featureError = null;
              stopRuntime();
              return snapshot();
            }
            await startRuntime();
            try {
              await writePreference(true, linkedCards);
            } catch (error) {
              stopRuntime();
              throw error;
            }
            enabled = true;
            persisted = true;
            return snapshot();
          }
          await writePreference(false, linkedCards);
          enabled = false;
          persisted = true;
          featureError = null;
          stopRuntime();
          return snapshot();
        });
      }

      async function settings(input = {}) {
        if (!isPlainObject(input)) {
          throw gateError("OPENING_WORKSPACE_SETTING_INVALID", "Settings arguments must be an object");
        }
        const operation = input.op ?? "get";
        if (operation === "get") return snapshot();
        if (operation === "listCards") {
          return listAvailableCards();
        }
        if (operation === "set") return setEnabled(input.openingSetupEnabled);
        if (operation === "linkCard") return linkCard(input.cardId);
        if (operation === "unlinkCard") return unlinkCard(input.cardId);
        if (operation === "currentCard") return currentCard(input);
        throw gateError("OPENING_WORKSPACE_SETTING_INVALID", "Unknown settings operation");
      }

      const disposeHandler = tavern.handle(handlerName, settings);
      function dispose() {
        if (disposed) return;
        disposed = true;
        try {
          stopRuntime();
        } finally {
          if (typeof disposeHandler === "function") disposeHandler();
        }
      }

      try {
        const preference = await readPreference();
        enabled = preference.enabled;
        linkedCards = preference.links;
        publishCardLinks();
        persisted = preference.persisted;
        if (enabled && linkedCards.length > 0) {
          try {
            await startRuntime();
          } catch (error) {
            featureError = error;
            logger?.warn?.(
              "[flyleaf-workbench] opening workspace is enabled but failed to start",
              error,
            );
          }
        } else {
          stopRuntime();
        }
        if (typeof ctx?.effect === "function") {
          ctx.effect(() => dispose, pluginName + ": opening workspace");
        }
        return dispose;
      } catch (error) {
        dispose();
        throw error;
      }
    },
  });
}

