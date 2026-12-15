import {
  OPENING_SETUP_CARD_STATES,
  createOpeningSetupCardReader,
  normalizeOpeningSetupCardLinks,
} from "./opening-setup-card-links.mjs";
import {
  OPENING_DECISION_MODES,
  OPENING_DECISION_SCHEMA_VERSION,
  createOpeningSessionRepository,
} from "../storage/opening-session-repository.mjs";
import { createOpeningAnalysisService } from "./opening-analysis.mjs";
import {
  buildSceneDraftRecord,
  sceneDraftSourceDigest,
  sceneDraftStaleReason,
} from "./opening-scene-draft.mjs";
import {
  buildStartingPackageDraftRecord,
  startingPackageDraftStaleReason,
} from "./starting-package-draft.mjs";
import {
  buildTargetBinding,
  createTargetCapabilityRegistry,
  targetCapabilityStaleReason,
  validateTargetModules,
} from "./target-capability-registry.mjs";
import {
  buildOpeningDraftRecord,
  openingDraftStaleReason,
} from "./opening-draft.mjs";
import {
  OPENING_AI_CANDIDATE_LIMIT,
  OPENING_AI_CANDIDATES_PER_SLOT_LIMIT,
  OPENING_AI_INPUT_LIMIT,
  OPENING_AI_OUTPUT_LIMIT,
  OPENING_AI_PROMPT_VERSION,
  OPENING_AI_SLOT_LIMIT,
  OPENING_AI_SYSTEM_PROMPT,
  buildOpeningAiCandidateSet,
  buildOpeningAiRequest,
  openingAiCandidateSetStaleReason,
  updateOpeningAiCandidateStatus,
} from "./opening-ai-candidates.mjs";
import {
  buildFrozenOpening,
  buildOpeningReview,
  frozenOpeningStaleReason,
} from "./opening-review.mjs";
import {
  buildFrozenStartingPackage,
  buildStartingPackageReview,
  frozenStartingPackageStaleReason,
} from "./opening-package-review.mjs";
import {
  createOpeningEngineAdapterRegistry,
  handoffFrozenOpening,
  handoffFrozenStartingPackage,
  openingHandoffStaleReason,
} from "./opening-engine-handoff.mjs";
import {
  TAVERN_GAME_MODE_HANDOFF_ADAPTER_ID,
  createTavernGameModeHandoffAdapter,
} from "./tavern-game-mode-handoff-adapter.mjs";
import {
  createProgramStudioService,
  programDefaultTemplateFromModel,
} from "./program-studio.mjs";
import { registerProgramStudioHostHandlers } from "./program-studio-host-handlers.mjs";
import { createProgramStudioRepository } from "../storage/program-studio-repository.mjs";
import {
  SCENE_RUNTIME_ADAPTER_ID,
  createSceneRuntimeEngineAdapter,
  createSceneRuntimeService,
} from "./scene-runtime.mjs";
import { registerSceneRuntimeHostHandlers } from "./scene-runtime-host-handlers.mjs";

const HANDLER_NAME = /^[a-z0-9][a-z0-9._:/-]{0,95}$/;
const SETTING_KEY = "openingSetupEnabled";
const SETTING_VERSION_KEY = "openingSetupVersion";
const CARD_LINKS_KEY = "openingSetupCardLinks";
const SETTING_VERSION = 2;
const AI_MEMBER_NAME = "opening-field-advisor";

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
  sandboxModeAvailable = false,
  engineAdapterRegistry = null,
  engineAdapters = [],
  targetCapabilityRegistry = null,
  terminalProjector = null,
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
  if (typeof sandboxModeAvailable !== "boolean") {
    throw new TypeError("Opening setup gate sandboxModeAvailable must be a boolean");
  }
  const handlerName = openingSetupSettingsHandlerName(pluginName);
  if (engineAdapterRegistry !== null
    && (!engineAdapterRegistry
      || typeof engineAdapterRegistry.resolveAdapter !== "function")) {
    throw new TypeError(
      "Opening setup gate engineAdapterRegistry must expose resolveAdapter",
    );
  }
  if (!Array.isArray(engineAdapters)) {
    throw new TypeError("Opening setup gate engineAdapters must be an array");
  }
  if (terminalProjector !== null && typeof terminalProjector !== "function") {
    throw new TypeError(
      "Opening setup gate terminalProjector must be a function or null",
    );
  }
  const importedEngineAdapterRegistry = engineAdapterRegistry
    ?? createOpeningEngineAdapterRegistry({ adapters: engineAdapters });
  const importedTargetCapabilityRegistry = targetCapabilityRegistry
    ?? createTargetCapabilityRegistry();
  if (!importedTargetCapabilityRegistry
    || typeof importedTargetCapabilityRegistry.resolve !== "function"
    || typeof importedTargetCapabilityRegistry.list !== "function") {
    throw new TypeError(
      "Opening setup gate targetCapabilityRegistry must expose resolve/list",
    );
  }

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
      let decisionRepository = null;
      let decisionRepositoryError = null;
      let analysisService = null;
      let analysisServiceError = null;
      let studioService = null;
      let studioServiceError = null;
      let sceneRuntimeService = null;
      let sceneRuntimeError = null;
      const activeAiRequests = new Map();
      let aiMemberDispose = null;
      let aiMemberRegistered = false;
      let disposeGameRemoved = () => {};
      let disposeTimelineChanged = () => {};
      let serial = Promise.resolve();
      const gameModeAutoStartHolds = new Map();
      const hostGameModeHandoffAvailable = Boolean(
        tavern.capabilities?.gameModeHandoff === 1
        && tavern.gameModeHandoff
        && typeof tavern.gameModeHandoff.resolve === "function"
        && typeof tavern.gameModeHandoff.initialize === "function"
        && typeof tavern.gameModeHandoff.readback === "function",
      );
      const hostAssetResolver = {
        getCardImage: typeof tavern.getCardImage === "function"
          ? input => tavern.getCardImage(input)
          : null,
        getCastAssets: typeof tavern.getCastAssets === "function"
          ? input => tavern.getCastAssets(input)
          : null,
      };

      try {
        cardReader = createOpeningSetupCardReader({
          tavern,
          supportedDeclarationSchemaVersion: cardDeclarationSchemaVersion,
        });
      } catch (error) {
        cardReaderError = error;
      }
      try {
        decisionRepository = createOpeningSessionRepository({ tavern });
      } catch (error) {
        decisionRepositoryError = error;
      }
      try {
        analysisService = createOpeningAnalysisService({ tavern });
      } catch (error) {
        analysisServiceError = error;
      }
      try {
        studioService = createProgramStudioService({
          tavern,
          analysisService,
          repository: createProgramStudioRepository({ tavern }),
          targetCapabilityRegistry: importedTargetCapabilityRegistry,
          sandboxModeAvailable,
          assetResolver: hostAssetResolver,
        });
      } catch (error) {
        studioServiceError = error;
      }
      let hostHandoffAdapter = null;
      let disposeHostHandoffAdapter = null;
      if (typeof importedEngineAdapterRegistry.register === "function"
        && hostGameModeHandoffAvailable) {
        try {
          hostHandoffAdapter = createTavernGameModeHandoffAdapter({
            tavern,
            ownGameModeKey: pluginName + ":opening",
            ownPluginId: pluginName,
          });
          if (hostHandoffAdapter) {
            disposeHostHandoffAdapter =
              importedEngineAdapterRegistry.register(hostHandoffAdapter);
          }
        } catch (error) {
          logger?.warn?.(
            "[dsht-program-card] host GameMode handoff adapter could not be registered",
            error,
          );
        }
      }
      let disposeSceneRuntimeHandler = null;
      let disposeSceneRuntimeAdapter = null;
      try {
        if (!decisionRepository || !studioService) {
          throw gateError(
            "SCENE_RUNTIME_DEPENDENCY_UNAVAILABLE",
            "Scene Runtime requires the Opening repository and Program Studio",
          );
        }
        if (typeof tavern.readGameData !== "function"
          || typeof tavern.saveGameData !== "function"
          || typeof tavern.runTask !== "function") {
          throw gateError(
            "SCENE_RUNTIME_HOST_API_UNAVAILABLE",
            "This host does not expose per-game data and model task APIs",
          );
        }
        sceneRuntimeService = createSceneRuntimeService({
          studioService,
          openingRepository: decisionRepository,
          narrate: input => tavern.runTask(input),
          assetResolver: hostAssetResolver,
          terminalProjector,
        });
        const adapter = createSceneRuntimeEngineAdapter({
          runtimeService: sceneRuntimeService,
        });
        if (typeof importedEngineAdapterRegistry.register === "function") {
          disposeSceneRuntimeAdapter =
            importedEngineAdapterRegistry.register(adapter);
        }
        disposeSceneRuntimeHandler = registerSceneRuntimeHostHandlers({
          ctx: { tavern },
          pluginName,
          runtimeService: sceneRuntimeService,
        });
      } catch (error) {
        sceneRuntimeError = error;
        try { disposeSceneRuntimeAdapter?.(); } catch {}
        disposeSceneRuntimeAdapter = null;
        try { disposeSceneRuntimeHandler?.(); } catch {}
        disposeSceneRuntimeHandler = null;
        try { sceneRuntimeService?.dispose(); } catch {}
        sceneRuntimeService = null;
      }

      async function activeReleaseDefaults({ cardId, cardRevision }) {
        if (!studioService) return null;
        try {
          const studio = await studioService.readStudio({ cardId });
          const binding = studio.record?.binding;
          if (!binding
            || binding.status !== "active"
            || !binding.releaseRef) {
            return null;
          }
          const readback = await studioService.readRelease({
            cardId,
            releaseId: binding.releaseRef.releaseId,
          });
          if (readback.release.cardRef.cardId !== cardId
            || readback.release.cardRef.cardRevision !== cardRevision) {
            return null;
          }
          const modelArtifact = readback.release.payload.artifacts.find(
            artifact => artifact.kind === "model",
          );
          if (!modelArtifact) return null;
          const model = readback.artifacts[modelArtifact.storageKey];
          const values = programDefaultTemplateFromModel(model);
          if (!values) return null;
          return {
            schemaVersion: 1,
            release: {
              releaseId: readback.release.releaseId,
              releaseVersion: readback.release.releaseVersion,
              releaseDigest: readback.release.releaseDigest,
            },
            values,
          };
        } catch {
          return null;
        }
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
          studioAvailable: studioService !== null,
          studioError: publicError(studioServiceError),
          runtimeAvailable: sceneRuntimeService !== null,
          runtimeError: publicError(sceneRuntimeError),
          cards,
          cardsError,
        };
      }

      function disposeFeature() {
        releaseAllGameModeAutoStarts();
        if (!featureDispose) return;
        const dispose = featureDispose;
        featureDispose = null;
        dispose();
      }

      function ensureAiMember() {
        if (aiMemberRegistered) return true;
        if (typeof tavern.member !== "function") return false;
        const dispose = tavern.member({
          name: AI_MEMBER_NAME,
          title: "开局字段补全",
          system: OPENING_AI_SYSTEM_PROMPT,
        });
        if (typeof dispose !== "function") {
          throw gateError(
            "OPENING_AI_MEMBER_DISPOSE_MISSING",
            "The Tavern host did not return a disposer for the AI member",
          );
        }
        aiMemberDispose = dispose;
        aiMemberRegistered = true;
        return true;
      }

      function aiLimits() {
        return {
          inputChars: OPENING_AI_INPUT_LIMIT,
          outputChars: OPENING_AI_OUTPUT_LIMIT,
          slots: OPENING_AI_SLOT_LIMIT,
          candidates: OPENING_AI_CANDIDATE_LIMIT,
          candidatesPerSlot: OPENING_AI_CANDIDATES_PER_SLOT_LIMIT,
          promptVersion: OPENING_AI_PROMPT_VERSION,
          concurrency: 1,
          automaticRetry: false,
        };
      }

      function isCardLinked(cardId) {
        return typeof cardId === "string"
          && linkedCards.some(link => link.cardId === cardId);
      }

      function reserveGameModeAutoStart(gameId) {
        if (gameModeAutoStartHolds.has(gameId)
          || !hostGameModeHandoffAvailable
          || typeof tavern.gameModeHandoff?.reserve !== "function") {
          return false;
        }
        try {
          const release = tavern.gameModeHandoff.reserve({ gameId });
          if (typeof release !== "function") {
            throw gateError(
              "OPENING_HANDOFF_RESERVE_DISPOSE_MISSING",
              "Host GameMode handoff reserve did not return a release function",
            );
          }
          gameModeAutoStartHolds.set(gameId, release);
          return true;
        } catch (error) {
          logger?.warn?.(
            "[dsht-program-card] failed to reserve target GameMode auto-start",
            error,
          );
          return false;
        }
      }

      function releaseGameModeAutoStart(gameId) {
        if (typeof gameId !== "string" || !gameId) return;
        const release = gameModeAutoStartHolds.get(gameId);
        if (!release) return;
        gameModeAutoStartHolds.delete(gameId);
        try {
          release();
        } catch (error) {
          logger?.warn?.(
            "[dsht-program-card] failed to release target GameMode auto-start reservation",
            error,
          );
        }
      }

      function releaseAllGameModeAutoStarts() {
        for (const gameId of [...gameModeAutoStartHolds.keys()]) {
          releaseGameModeAutoStart(gameId);
        }
      }

      async function verifyCompletedHandoff({
        gameId,
        receipt,
        frozenOpening,
      }) {
        if (!isPlainObject(receipt)) {
          return {
            active: false,
            reason: "当前没有可恢复的引擎交接记录。",
          };
        }
        const staleReason = openingHandoffStaleReason(receipt, {
          frozenOpening,
        });
        if (staleReason) {
          return { active: false, reason: staleReason };
        }
        if (!isPlainObject(receipt.readback)
          || receipt.readback.snapshotDigest !== frozenOpening.snapshotDigest
          || typeof receipt.readback.stateDigest !== "string") {
          return {
            active: false,
            reason: "历史 Receipt 缺少与冻结快照一致的读回证明。",
          };
        }
        const adapterId = receipt.adapter?.adapterId;
        if (adapterId === TAVERN_GAME_MODE_HANDOFF_ADAPTER_ID) {
          if (!hostHandoffAdapter) {
            return {
              active: false,
              reason: "当前宿主没有可用的 GameMode handoff 接口，"
                + "无法确认已接管的宿主对局仍然存在。",
            };
          }
          try {
            const readback = await hostHandoffAdapter.readback({
              gameId,
              frozenOpening,
              engine: receipt.engine,
            });
            const applied = Array.isArray(receipt.appliedSlotIds)
              ? [...receipt.appliedSlotIds].sort()
              : null;
            const slots = Array.isArray(readback?.slotIds)
              ? [...readback.slotIds].sort()
              : null;
            if (readback?.snapshotDigest !== receipt.readback.snapshotDigest
              || readback?.stateDigest !== receipt.readback.stateDigest
              || applied === null
              || slots === null
              || JSON.stringify(applied) !== JSON.stringify(slots)) {
              return {
                active: false,
                reason: "目标 GameMode 当前读回结果与历史 Receipt 不一致，"
                  + "不能继续当作已接管的游玩对局。",
              };
            }
            return { active: true, reason: null };
          } catch (error) {
            return {
              active: false,
              reason: "历史 Receipt 仍保留，但目标 GameMode 当前无法读回："
                + String(publicError(error)?.message || error),
            };
          }
        }
        if (adapterId === SCENE_RUNTIME_ADAPTER_ID
          || receipt.engine?.gameMode === "scene-runtime") {
          if (!sceneRuntimeService) {
            return {
              active: false,
              reason: "自有场景 Runtime 当前不可用，无法恢复已冻结的 Session。",
            };
          }
          try {
            const envelope = await sceneRuntimeService.read({ gameId });
            if (!envelope?.available
              || !envelope.session
              || envelope.session.frozenOpening?.snapshotDigest
                !== receipt.snapshotDigest) {
              return {
                active: false,
                reason: "自有场景 Runtime 当前没有与历史 Receipt 一致的 Session。",
              };
            }
            return { active: true, reason: null };
          } catch (error) {
            return {
              active: false,
              reason: "自有场景 Runtime 当前无法恢复："
                + String(publicError(error)?.message || error),
            };
          }
        }
        return { active: true, reason: null };
      }

      function handoffUnavailableReason(selected) {
        if (typeof selected?.reason === "string" && selected.reason.trim()) {
          return selected.reason.trim();
        }
        if (hostGameModeHandoffAvailable) {
          return "宿主已提供 gameModeHandoff，但当前卡没有声明 handoff 的目标 GameMode，"
            + "也没有注册显式 Engine Adapter。冻结快照已保留，但不会伪造 Receipt。";
        }
        return "当前宿主没有可用的 GameMode handoff 接口，也没有为目标卡注册显式 Engine Adapter。"
          + "冻结快照已保留，但不会伪造 Receipt。";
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
            repository: decisionRepository,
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

      async function linkCard(cardId, gameId = null) {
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
          if (card.available === false) {
            throw gateError(
              card.error?.code || "OPENING_SETUP_CARD_UNSUPPORTED",
              card.error?.message || "The selected card cannot be read from the DSH card library",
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
            if (decisionRepository
              && typeof gameId === "string"
              && gameId.trim()
              && typeof tavern.getGameCardId === "function") {
              try {
                const currentCardId = await tavern.getGameCardId({
                  gameId: gameId.trim(),
                });
                if (currentCardId === card.cardId) {
                  await decisionRepository.clearUnlinkReminder({
                    gameId: gameId.trim(),
                  });
                }
              } catch (error) {
                logger?.warn?.(
                  "[dsht-program-card] failed to clear the unlink reminder",
                  error,
                );
              }
            }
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

      function unlinkReminderPhase(record) {
        if (record.openingSession !== null
          || record.openingHandoff !== null) {
          return "running";
        }
        if (record.frozenOpening !== null) return "frozen";
        if (record.openingDecision !== null
          || record.sceneDraft !== null
          || record.startingPackageDraft !== null
          || record.openingDraft !== null
          || record.aiCandidateSet !== null) {
          return "draft";
        }
        return "none";
      }

      async function rememberUnlinkForCurrentGame(cardId, gameId, cardName) {
        if (!decisionRepository
          || typeof gameId !== "string"
          || !gameId.trim()
          || typeof tavern.getGameCardId !== "function") {
          return null;
        }
        const normalizedGameId = gameId.trim();
        const currentCardId = await tavern.getGameCardId({
          gameId: normalizedGameId,
        });
        if (currentCardId !== cardId) return null;
        const record = await decisionRepository.read({
          gameId: normalizedGameId,
        });
        return decisionRepository.saveUnlinkReminder({
          gameId: normalizedGameId,
          reminder: {
            schemaVersion: 1,
            cardId,
            cardName: cardName || cardId,
            phase: unlinkReminderPhase(record),
            createdAt: Date.now(),
            dismissedAt: null,
          },
        });
      }

      async function unlinkCard(cardId, gameId = null) {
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
          const normalizedCardId = cardId.trim();
          const removedLink = linkedCards.find(
            link => link.cardId === normalizedCardId,
          );
          const nextLinks = linkedCards.filter(link => link.cardId !== normalizedCardId);
          if (nextLinks.length !== linkedCards.length) {
            await writeLinks(nextLinks);
            linkedCards = nextLinks;
            persisted = true;
            if (typeof gameId === "string" && gameId.trim()) {
              releaseGameModeAutoStart(gameId.trim());
            }
            try {
              await rememberUnlinkForCurrentGame(
                normalizedCardId,
                gameId,
                removedLink?.name,
              );
            } catch (error) {
              logger?.warn?.(
                "[dsht-program-card] failed to persist the unlink reminder",
                error,
              );
            }
          }
          syncRuntimeToLinks();
          return snapshot();
        });
      }

      async function readUnlinkReminder(args) {
        const gameId = typeof args.gameId === "string" ? args.gameId.trim() : "";
        if (!gameId) {
          throw gateError(
            "OPENING_SETUP_GAME_ID_INVALID",
            "Reading an unlink reminder requires a non-empty gameId",
          );
        }
        if (!decisionRepository) {
          throw decisionRepositoryError || gateError(
            "OPENING_SETUP_STORAGE_UNAVAILABLE",
            "The opening setup data repository is unavailable",
          );
        }
        const reminder = await decisionRepository.readUnlinkReminder({ gameId });
        if (!reminder
          || reminder.dismissedAt !== null
          || isCardLinked(reminder.cardId)) {
          return null;
        }
        return reminder;
      }

      async function dismissUnlinkReminder(args) {
        const gameId = typeof args.gameId === "string" ? args.gameId.trim() : "";
        if (!gameId) {
          throw gateError(
            "OPENING_SETUP_GAME_ID_INVALID",
            "Dismissing an unlink reminder requires a non-empty gameId",
          );
        }
        if (!decisionRepository) {
          throw decisionRepositoryError || gateError(
            "OPENING_SETUP_STORAGE_UNAVAILABLE",
            "The opening setup data repository is unavailable",
          );
        }
        return decisionRepository.dismissUnlinkReminder({ gameId });
      }

      async function handleGameRemoved(event) {
        const gameId = typeof event?.gameId === "string"
          ? event.gameId.trim()
          : "";
        if (!gameId) return;
        try {
          await sceneRuntimeService?.handleGameRemoved?.({ gameId });
        } catch (error) {
          logger?.warn?.(
            "[dsht-program-card] failed to mark removed game Release usage",
            error,
          );
        }
        releaseGameModeAutoStart(gameId);
        const active = activeAiRequests.get(gameId);
        if (active) {
          activeAiRequests.delete(gameId);
          active.controller.abort(
            gateError("OPENING_AI_CANCELLED", "宿主删除了这一局"),
          );
        }
        if (decisionRepository) {
          await decisionRepository.discardGame({ gameId });
        }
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
            supported: false,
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
            supported: false,
          };
        }
        return {
          gameId: args.gameId.trim(),
          cardId: card.cardId,
          linked: card.linked === true
            && card.openingSetupState === OPENING_SETUP_CARD_STATES.READY,
          openingSetupState: card.openingSetupState,
          supported: card.supported === true,
        };
      }

      function requireDecisionRepository() {
        if (decisionRepository) return decisionRepository;
        throw decisionRepositoryError || gateError(
          "OPENING_SETUP_GAME_DATA_UNAVAILABLE",
          "This Tavern version cannot persist an opening decision for the current game",
        );
      }

      function requireAnalysisService() {
        if (analysisService) return analysisService;
        throw analysisServiceError || gateError(
          "OPENING_ANALYSIS_UNAVAILABLE",
          "This Tavern version cannot analyze the current card for an opening",
        );
      }

      function analysisSelectionArgs(args) {
        return {
          ...(args.selectedSourceIds === undefined
            ? {}
            : { selectedSourceIds: args.selectedSourceIds }),
          ...(args.selectedOpeningId === undefined
            ? {}
            : { selectedOpeningId: args.selectedOpeningId }),
          ...(args.selectedOpeningDigest === undefined
            ? {}
            : { selectedOpeningDigest: args.selectedOpeningDigest }),
        };
      }

      async function analyzeOpening(args) {
        if (typeof args.gameId !== "string" || !args.gameId.trim()) {
          throw gateError(
            "OPENING_SETUP_GAME_ID_INVALID",
            "Opening analysis requires a non-empty gameId",
          );
        }
        const current = await currentCard({ gameId: args.gameId });
        if (current.linked !== true
          || current.openingSetupState !== OPENING_SETUP_CARD_STATES.READY) {
          throw gateError(
            "OPENING_SETUP_CARD_NOT_READY",
            "A linked and readable card is required before analyzing an opening",
          );
        }
        const selectedSourceIds = args.selectedSourceIds;
        if (selectedSourceIds !== undefined
          && (!Array.isArray(selectedSourceIds)
            || selectedSourceIds.length > 6
            || selectedSourceIds.some(sourceId =>
              typeof sourceId !== "string" || !sourceId.trim()))) {
          throw gateError(
            "OPENING_ANALYSIS_SOURCE_INVALID",
            "selectedSourceIds must contain at most six non-empty source identifiers",
          );
        }
        if (args.selectedOpeningId !== undefined
          && (typeof args.selectedOpeningId !== "string"
            || !args.selectedOpeningId.trim()
            || args.selectedOpeningId.length > 160)) {
          throw gateError(
            "OPENING_ANALYSIS_OPENING_INVALID",
            "selectedOpeningId must be a non-empty bounded string when provided",
          );
        }
        if (args.selectedOpeningDigest !== undefined
          && (typeof args.selectedOpeningDigest !== "string"
            || !/^sha256:[0-9a-f]{64}$/.test(args.selectedOpeningDigest))) {
          throw gateError(
            "OPENING_ANALYSIS_OPENING_DIGEST_INVALID",
            "selectedOpeningDigest must be a SHA-256 digest when provided",
          );
        }
        return requireAnalysisService().analyzeOpening({
          gameId: args.gameId.trim(),
          ...analysisSelectionArgs(args),
        });
      }

      async function requireSceneOpening(args) {
        const gameId = typeof args.gameId === "string" ? args.gameId.trim() : "";
        if (!gameId) {
          throw gateError(
            "OPENING_SETUP_GAME_ID_INVALID",
            "Scene draft operations require a non-empty gameId",
          );
        }
        const current = await currentCard({ gameId });
        if (current.linked !== true
          || current.openingSetupState !== OPENING_SETUP_CARD_STATES.READY
          || !current.cardId) {
          throw gateError(
            "OPENING_SETUP_CARD_NOT_READY",
            "A linked and readable card is required for a scene draft",
          );
        }
        const decision = await requireDecisionRepository().readOpeningDecision({ gameId });
        if (decision === null
          || decision.mode !== OPENING_DECISION_MODES.SCENE
          || decision.cardId !== current.cardId) {
          throw gateError(
            "OPENING_SETUP_SCENE_DECISION_REQUIRED",
            "This game has no active scene opening decision",
          );
        }
        return { gameId, current, decision };
      }

      async function requireStartingPackageOpening(args, operation) {
        const gameId = typeof args.gameId === "string" ? args.gameId.trim() : "";
        if (!gameId) {
          throw gateError(
            "OPENING_SETUP_GAME_ID_INVALID",
            operation + " requires a non-empty gameId",
          );
        }
        const current = await currentCard({ gameId });
        if (current.linked !== true
          || current.openingSetupState !== OPENING_SETUP_CARD_STATES.READY
          || !current.cardId) {
          throw gateError(
            "OPENING_SETUP_CARD_NOT_READY",
            "A linked and readable card is required for a starting package",
          );
        }
        const decision = await requireDecisionRepository().readOpeningDecision({ gameId });
        if (decision === null
          || ![
            OPENING_DECISION_MODES.SCENE,
            OPENING_DECISION_MODES.SANDBOX,
          ].includes(decision.mode)
          || decision.cardId !== current.cardId) {
          throw gateError(
            "OPENING_SETUP_OPENING_DECISION_REQUIRED",
            "This game has no active scene or sandbox opening decision",
          );
        }
        if (decision.mode === OPENING_DECISION_MODES.SANDBOX
          && !sandboxModeAvailable) {
          throw gateError(
            "OPENING_SETUP_SANDBOX_UNAVAILABLE",
            "沙盘开局尚未接通，当前不会保存虚假的沙盘配置",
          );
        }
        return { gameId, current, decision };
      }

      async function sceneDraftContext({
        gameId,
        analysis,
        draft,
        programDefaults = null,
      }) {
        return {
          schemaVersion: 1,
          gameId,
          analysisId: analysis.analysisId,
          sourceDigest: sceneDraftSourceDigest(analysis),
          card: analysis.card,
          selectedOpening: analysis.selectedOpening,
          draft,
          staleReason: draft ? sceneDraftStaleReason(draft, analysis) : null,
          selectedSources: analysis.sourceScope.selectedSources.map(source => ({
            sourceId: source.sourceId,
            kind: source.kind,
            name: source.name,
            entryCount: source.entryCount,
          })),
          slotCandidates: analysis.slotCandidates,
          capabilityHypothesis: analysis.capabilityHypothesis,
          programDefaults,
        };
      }

      async function readSceneDraft(args) {
        const { gameId, current, decision } = await requireSceneOpening(args);
        if (typeof args.analysisId !== "string" || !args.analysisId.trim()) {
          throw gateError(
            "OPENING_ANALYSIS_ID_REQUIRED",
            "Reading a scene draft requires the current analysisId",
          );
        }
        const analysis = await analyzeOpening({
          gameId,
          ...analysisSelectionArgs(args),
        });
        if (analysis.analysisId !== args.analysisId.trim()) {
          throw gateError(
            "OPENING_SETUP_SCENE_DRAFT_STALE",
            "人物卡或资料范围已变化；请回到资料检测页重新确认后再继续。",
          );
        }
        if (analysis.card.cardId !== current.cardId
          || analysis.card.revision !== decision.cardRevision) {
          throw gateError(
            "OPENING_SETUP_SCENE_DRAFT_STALE",
            "The card changed after this scene opening was selected",
          );
        }
        const draft = await requireDecisionRepository().readSceneDraft({ gameId });
        return sceneDraftContext({
          gameId,
          analysis,
          draft,
          programDefaults: await activeReleaseDefaults({
            cardId: current.cardId,
            cardRevision: analysis.card.revision,
          }),
        });
      }

      async function saveSceneDraft(args) {
        const { gameId, current, decision } = await requireSceneOpening(args);
        if (typeof args.analysisId !== "string" || !args.analysisId.trim()) {
          throw gateError(
            "OPENING_ANALYSIS_ID_REQUIRED",
            "Saving a scene draft requires the current analysisId",
          );
        }
        if (args.expectedRevision !== null
          && (!Number.isSafeInteger(args.expectedRevision)
            || args.expectedRevision < 1)) {
          throw gateError(
            "SCENE_DRAFT_REVISION_INVALID",
            "expectedRevision must be null or a positive integer",
          );
        }
        const analysis = await analyzeOpening({
          gameId,
          ...analysisSelectionArgs(args),
        });
        if (analysis.analysisId !== args.analysisId.trim()) {
          throw gateError(
            "OPENING_SETUP_SCENE_DRAFT_STALE",
            "人物卡或资料范围已变化；请回到资料检测页重新确认后再保存。",
          );
        }
        if (analysis.card.cardId !== current.cardId
          || analysis.card.revision !== decision.cardRevision) {
          throw gateError(
            "OPENING_SETUP_SCENE_DRAFT_STALE",
            "The card changed after this scene opening was selected",
          );
        }
        const repository = requireDecisionRepository();
        const existing = await repository.readSceneDraft({ gameId });
        const draft = buildSceneDraftRecord({
          gameId,
          cardId: current.cardId,
          existing,
          analysis,
          values: args.values,
        });
        const saved = await repository.saveSceneDraft({
          gameId,
          draft,
          expectedRevision: args.expectedRevision,
        });
        return sceneDraftContext({
          gameId,
          analysis,
          draft: saved,
          programDefaults: await activeReleaseDefaults({
            cardId: current.cardId,
            cardRevision: analysis.card.revision,
          }),
        });
      }

      function targetCapabilityContext({
        analysis,
        draft = null,
        selectedAdapterId = null,
      }) {
        let resolution;
        try {
          resolution = importedTargetCapabilityRegistry.resolve({
            analysis,
            selectedAdapterId,
          });
        } catch (error) {
          if (error?.code !== "TARGET_CAPABILITY_SELECTION_INVALID") throw error;
          resolution = {
            status: "unavailable",
            selected: null,
            candidates: [],
            reason: error.message,
          };
        }
        return {
          schemaVersion: 1,
          status: resolution.status,
          reason: resolution.reason,
          selected: resolution.selected,
          candidates: resolution.candidates,
          staleReason: draft?.target
            ? targetCapabilityStaleReason(draft.target, resolution.selected)
            : null,
        };
      }

      function startingPackageDraftContext({
        gameId,
        analysis,
        state,
        selectedAdapterId = null,
        programDefaults = null,
      }) {
        return {
          schemaVersion: 2,
          gameId,
          analysisId: analysis.analysisId,
          sourceDigest: sceneDraftSourceDigest(analysis),
          card: analysis.card,
          selectedOpening: analysis.selectedOpening,
          source: state.source,
          draft: state.draft,
          staleReason: state.draft
            ? startingPackageDraftStaleReason(state.draft, analysis)
            : null,
          capabilities: targetCapabilityContext({
            analysis,
            draft: state.draft,
            selectedAdapterId,
          }),
          programDefaults,
        };
      }

      async function requireCurrentStartingPackageAnalysis(args, operation) {
        const { gameId, current, decision } = await requireStartingPackageOpening(
          args,
          operation,
        );
        if (typeof args.analysisId !== "string" || !args.analysisId.trim()) {
          throw gateError(
            "OPENING_ANALYSIS_ID_REQUIRED",
            operation + " requires the current analysisId",
          );
        }
        const analysis = await analyzeOpening({
          gameId,
          ...analysisSelectionArgs(args),
        });
        if (analysis.analysisId !== args.analysisId.trim()) {
          throw gateError(
            "OPENING_SETUP_STARTING_PACKAGE_STALE",
            "人物卡或资料范围已变化；请回到资料检测页重新确认后再继续。",
          );
        }
        if (analysis.card.cardId !== current.cardId
          || analysis.card.revision !== decision.cardRevision) {
          throw gateError(
            "OPENING_SETUP_STARTING_PACKAGE_STALE",
            "The card changed after this scene opening was selected",
          );
        }
        return { gameId, current, decision, analysis };
      }

      async function readStartingPackageDraft(args) {
        const { gameId, current, analysis } = await requireCurrentStartingPackageAnalysis(
          args,
          "Reading a starting package draft",
        );
        const state = await requireDecisionRepository().readStartingPackageDraft({
          gameId,
        });
        return startingPackageDraftContext({
          gameId,
          analysis,
          state,
          selectedAdapterId: state.draft?.target?.adapterId ?? null,
          programDefaults: await activeReleaseDefaults({
            cardId: current.cardId,
            cardRevision: analysis.card.revision,
          }),
        });
      }

      async function readStartingPackageTargets(args) {
        const { gameId, analysis } = await requireCurrentStartingPackageAnalysis(
          args,
          "Reading starting package targets",
        );
        return {
          schemaVersion: 1,
          gameId,
          analysisId: analysis.analysisId,
          card: analysis.card,
          capabilities: targetCapabilityContext({
            analysis,
            selectedAdapterId: args.selectedAdapterId ?? null,
          }),
        };
      }

      async function saveStartingPackageDraft(args) {
        const { gameId, decision, analysis } = await requireCurrentStartingPackageAnalysis(
          args,
          "Saving a starting package draft",
        );
        if (args.expectedRevision !== null
          && (!Number.isSafeInteger(args.expectedRevision)
            || args.expectedRevision < 1)) {
          throw gateError(
            "STARTING_PACKAGE_REVISION_INVALID",
            "expectedRevision must be null or a positive integer",
          );
        }
        if (args.target !== undefined && args.target !== null) {
          throw gateError(
            "STARTING_PACKAGE_TARGET_SERVER_OWNED",
            "目标绑定必须由服务端根据已注册能力生成，浏览器不能提交 target。",
          );
        }
        const inputModules = args.modules ?? [];
        if (!Array.isArray(inputModules) || inputModules.length > 32) {
          throw gateError(
            "STARTING_PACKAGE_MODULES_INVALID",
            "modules must be an array with at most 32 items",
          );
        }
        if (!isPlainObject(args.core)) {
          throw gateError(
            "STARTING_PACKAGE_CORE_REQUIRED",
            "Saving a starting package requires core values",
          );
        }
        const repository = requireDecisionRepository();
        const state = await repository.readStartingPackageDraft({ gameId });
        const existing = state.source === "v2" ? state.draft : null;
        let target = null;
        let modules = [];
        let extraMissing = [];
        let selectedAdapterId = args.selectedAdapterId ?? null;
        if (decision.mode === OPENING_DECISION_MODES.SCENE) {
          if (selectedAdapterId !== null) {
            throw gateError(
              "STARTING_PACKAGE_SCENE_TARGET_NOT_ALLOWED",
              "场景开局只保存共同核心；目标模块需要先选择沙盘开局。",
            );
          }
          if (inputModules.length) {
            throw gateError(
              "STARTING_PACKAGE_SCENE_MODULES_NOT_ALLOWED",
              "场景开局只保存共同核心；目标模块需要先选择沙盘开局。",
            );
          }
        } else {
          const resolution = importedTargetCapabilityRegistry.resolve({
            analysis,
            selectedAdapterId,
          });
          if (resolution.status !== "available") {
            throw gateError(
              resolution.status === "ambiguous"
                ? "STARTING_PACKAGE_TARGET_AMBIGUOUS"
                : "STARTING_PACKAGE_TARGET_UNAVAILABLE",
              resolution.reason || "当前卡没有可用的目标能力。",
            );
          }
          const validated = validateTargetModules({
            capability: resolution.selected,
            modules: inputModules,
            allowIncomplete: true,
          });
          target = buildTargetBinding({
            analysis,
            capability: resolution.selected,
          });
          modules = validated.modules;
          extraMissing = validated.missing;
          selectedAdapterId = resolution.selected.adapterId;
        }
        const draft = buildStartingPackageDraftRecord({
          gameId,
          analysis,
          existing,
          mode: decision.mode,
          target,
          core: args.core,
          modules,
          extraMissing,
        });
        const saved = await repository.saveStartingPackageDraft({
          gameId,
          draft,
          expectedRevision: args.expectedRevision,
        });
        return startingPackageDraftContext({
          gameId,
          analysis,
          state: {
            draft: saved.draft,
            source: "v2",
          },
          selectedAdapterId,
        });
      }

      function requireCompleteSceneDraft(sceneDraft) {
        if (sceneDraft === null) {
          throw gateError(
            "OPENING_SETUP_SCENE_DRAFT_REQUIRED",
            "请先保存场景起始包，再编排开场白。",
          );
        }
        const values = sceneDraft.values;
        if (!values.protagonist.displayName.trim()
          || !values.scene.location.trim()
          || !values.scene.situation.trim()) {
          throw gateError(
            "OPENING_SETUP_SCENE_DRAFT_INCOMPLETE",
            "请先补全起始包中的玩家称呼、开场地点和开局情境。",
          );
        }
        return sceneDraft;
      }

      function openingBaseFromStartingPackage({
        analysis,
        draft,
      }) {
        return {
          draftId: draft.draftId,
          revision: draft.revision,
          cardId: analysis.card.cardId,
          cardRevision: analysis.card.revision,
          analysisId: analysis.analysisId,
          sourceDigest: draft.provenance.sourceDigest,
          values: draft.core,
          origins: {},
          sourceRefs: draft.provenance.sourceRefs.map(source => ({
            sourceId: source.sourceId,
            kind: source.kind === "card-worldbook" ? "card" : "global",
            name: source.name,
            entryCount: source.entryCount,
          })),
          entryRefs: draft.provenance.entryRefs,
        };
      }

      async function readOpeningBase({
        gameId,
        analysis,
        decision,
      }) {
        const repository = requireDecisionRepository();
        if (decision.mode === OPENING_DECISION_MODES.SCENE) {
          return {
            mode: decision.mode,
            sceneDraft: requireCompleteSceneDraft(
              await repository.readSceneDraft({ gameId }),
            ),
            startingPackageDraft: null,
          };
        }
        const state = await repository.readStartingPackageDraft({ gameId });
        if (state.source !== "v2" || state.draft === null) {
          throw gateError(
            "OPENING_SETUP_STARTING_PACKAGE_REQUIRED",
            "请先保存沙盘起始包，再编排开场白。",
          );
        }
        const stale = startingPackageDraftStaleReason(state.draft, analysis);
        if (stale) {
          throw gateError("OPENING_SETUP_STARTING_PACKAGE_STALE", stale);
        }
        return {
          mode: decision.mode,
          sceneDraft: openingBaseFromStartingPackage({
            analysis,
            draft: state.draft,
          }),
          startingPackageDraft: state.draft,
        };
      }

      async function openingDraftContext({
        gameId,
        analysis,
        sceneDraft,
        draft,
        openingMode = "scene",
        startingPackageDraft = null,
      }) {
        const selected = analysis.selectedOpening;
        const selectedRecord = selected
          ? analysis.openings.find(opening =>
              opening.openingId === selected.presetId) || null
          : null;
        const boundOpening = selected && selectedRecord
          ? {
              openingId: selected.presetId,
              label: selectedRecord.label || selected.label,
              content: selectedRecord.content,
              contentDigest: selected.contentDigest,
              presetDigest: selected.digest,
            }
          : null;
        return {
          schemaVersion: 1,
          gameId,
          analysisId: analysis.analysisId,
          sourceDigest: sceneDraftSourceDigest(analysis),
          card: analysis.card,
          selectedOpening: analysis.selectedOpening,
          sceneDraft: {
            draftId: sceneDraft.draftId,
            revision: sceneDraft.revision,
            values: sceneDraft.values,
          },
          openingMode,
          startingPackageDraft,
          boundOpening,
          draft,
          staleReason: draft
            ? openingDraftStaleReason(draft, analysis, sceneDraft)
            : null,
        };
      }

      async function readOpeningDraft(args) {
        const { gameId, current, decision } =
          await requireStartingPackageOpening(args, "Reading an opening draft");
        if (typeof args.analysisId !== "string" || !args.analysisId.trim()) {
          throw gateError(
            "OPENING_ANALYSIS_ID_REQUIRED",
            "Reading an opening draft requires the current analysisId",
          );
        }
        const analysis = await analyzeOpening({
          gameId,
          ...analysisSelectionArgs(args),
        });
        if (analysis.analysisId !== args.analysisId.trim()) {
          throw gateError(
            "OPENING_SETUP_OPENING_DRAFT_STALE",
            "人物卡或资料范围已变化；请回到资料检测页重新确认后再继续。",
          );
        }
        if (analysis.card.cardId !== current.cardId
          || analysis.card.revision !== decision.cardRevision) {
          throw gateError(
            "OPENING_SETUP_OPENING_DRAFT_STALE",
            "The card changed after this scene opening was selected",
          );
        }
        const repository = requireDecisionRepository();
        const openingBase = await readOpeningBase({
          gameId,
          analysis,
          decision,
        });
        const sceneDraft = openingBase.sceneDraft;
        const draft = await repository.readOpeningDraft({ gameId });
        return openingDraftContext({
          gameId,
          analysis,
          sceneDraft,
          draft,
          openingMode: openingBase.mode,
          startingPackageDraft: openingBase.startingPackageDraft,
        });
      }

      async function saveOpeningDraft(args) {
        const { gameId, current, decision } =
          await requireStartingPackageOpening(args, "Saving an opening draft");
        if (typeof args.analysisId !== "string" || !args.analysisId.trim()) {
          throw gateError(
            "OPENING_ANALYSIS_ID_REQUIRED",
            "Saving an opening draft requires the current analysisId",
          );
        }
        if (args.expectedRevision !== null
          && (!Number.isSafeInteger(args.expectedRevision)
            || args.expectedRevision < 1)) {
          throw gateError(
            "OPENING_DRAFT_REVISION_INVALID",
            "expectedRevision must be null or a positive integer",
          );
        }
        const analysis = await analyzeOpening({
          gameId,
          ...analysisSelectionArgs(args),
        });
        if (analysis.analysisId !== args.analysisId.trim()) {
          throw gateError(
            "OPENING_SETUP_OPENING_DRAFT_STALE",
            "人物卡或资料范围已变化；请回到资料检测页重新确认后再保存。",
          );
        }
        if (analysis.card.cardId !== current.cardId
          || analysis.card.revision !== decision.cardRevision) {
          throw gateError(
            "OPENING_SETUP_OPENING_DRAFT_STALE",
            "The card changed after this scene opening was selected",
          );
        }
        const repository = requireDecisionRepository();
        const openingBase = await readOpeningBase({
          gameId,
          analysis,
          decision,
        });
        const sceneDraft = openingBase.sceneDraft;
        const existing = await repository.readOpeningDraft({ gameId });
        const draft = buildOpeningDraftRecord({
          gameId,
          cardId: current.cardId,
          existing,
          analysis,
          sceneDraft,
          values: args.values,
        });
        const saved = await repository.saveOpeningDraft({
          gameId,
          draft,
          expectedRevision: args.expectedRevision,
        });
        return openingDraftContext({
          gameId,
          analysis,
          sceneDraft,
          draft: saved,
          openingMode: openingBase.mode,
          startingPackageDraft: openingBase.startingPackageDraft,
        });
      }

      function aiCandidateContext({
        gameId,
        analysis,
        sceneDraft,
        candidateSet,
        cached = false,
        noResidualReason = null,
      }) {
        return {
          schemaVersion: 1,
          gameId,
          analysisId: analysis.analysisId,
          sourceDigest: sceneDraftSourceDigest(analysis),
          card: analysis.card,
          sceneDraftRevision: sceneDraft?.revision ?? null,
          candidateSet,
          staleReason: openingAiCandidateSetStaleReason(candidateSet, {
            analysis,
            sceneDraft,
          }),
          cached,
          noResidualReason,
          limits: aiLimits(),
        };
      }

      async function requireAiAnalysis(args) {
        if (typeof args.gameId !== "string" || !args.gameId.trim()) {
          throw gateError(
            "OPENING_SETUP_GAME_ID_INVALID",
            "AI residual candidates require a non-empty gameId",
          );
        }
        if (typeof args.analysisId !== "string" || !args.analysisId.trim()) {
          throw gateError(
            "OPENING_ANALYSIS_ID_REQUIRED",
            "AI residual candidates require the current analysisId",
          );
        }
        const analysis = await analyzeOpening({
          gameId: args.gameId.trim(),
          ...analysisSelectionArgs(args),
        });
        if (analysis.analysisId !== args.analysisId.trim()) {
          throw gateError(
            "OPENING_AI_ANALYSIS_STALE",
            "人物卡或资料范围已变化；请重新检测后再请求 AI 候选。",
          );
        }
        const repository = requireDecisionRepository();
        const sceneDraft = await repository.readSceneDraft({
          gameId: args.gameId.trim(),
        });
        return { gameId: args.gameId.trim(), analysis, sceneDraft, repository };
      }

      async function readResidualCandidates(args) {
        const { gameId, analysis, sceneDraft, repository } =
          await requireAiAnalysis(args);
        return aiCandidateContext({
          gameId,
          analysis,
          sceneDraft,
          candidateSet: await repository.readAiCandidateSet({ gameId }),
        });
      }

      async function generateResidualCandidates(args) {
        const { gameId, analysis, sceneDraft, repository } =
          await requireAiAnalysis(args);
        const request = buildOpeningAiRequest({ analysis, sceneDraft });
        if (request.neededSlotIds.length === 0) {
          return aiCandidateContext({
            gameId,
            analysis,
            sceneDraft,
            candidateSet: null,
            noResidualReason: "NO_RESIDUAL_FIELDS",
          });
        }
        const existing = await repository.readAiCandidateSet({ gameId });
        if (existing
          && existing.inputDigest === request.inputDigest
          && existing.promptVersion === request.promptVersion
          && existing.analysisId === analysis.analysisId
          && existing.sceneDraftRevision === (sceneDraft?.revision ?? null)
          && openingAiCandidateSetStaleReason(existing, {
            analysis,
            sceneDraft,
          }) === null) {
          return aiCandidateContext({
            gameId,
            analysis,
            sceneDraft,
            candidateSet: existing,
            cached: true,
          });
        }
        if (activeAiRequests.has(gameId)) {
          throw gateError(
            "OPENING_AI_BUSY",
            "同一局已有 AI 残差请求正在进行；请等待完成或先中止。",
          );
        }
        if (typeof tavern.runTask !== "function") {
          throw gateError(
            "OPENING_AI_AGENT_UNAVAILABLE",
            "当前酒馆版本没有向插件公开运行中模型的后台任务接口。",
          );
        }
        const memberAvailable = ensureAiMember();
        const controller = new AbortController();
        const token = Object.freeze({
          requestId: request.requestId,
          controller,
        });
        activeAiRequests.set(gameId, token);
        try {
          const response = await tavern.runTask({
            gameId,
            prompt: request.prompt,
            taskName: "opening-residual-fields",
            title: "补全开局字段",
            signal: controller.signal,
            ...(memberAvailable
              ? { member: AI_MEMBER_NAME }
              : { system: OPENING_AI_SYSTEM_PROMPT }),
          });
          if (activeAiRequests.get(gameId) !== token
            || controller.signal.aborted) {
            throw gateError(
              "OPENING_AI_CANCELLED",
              "AI 残差候选请求已取消，迟到结果不会写入。",
            );
          }
          const text = typeof response === "string"
            ? response.trim()
            : typeof response?.text === "string"
              ? response.text.trim()
              : "";
          const builtCandidateSet = buildOpeningAiCandidateSet({
            request,
            responseText: text,
          });
          const candidateRevision = (existing?.revision ?? 0) + 1;
          const candidateSet = builtCandidateSet.revision === candidateRevision
            ? builtCandidateSet
            : {
                ...builtCandidateSet,
                revision: candidateRevision,
              };
          const saved = await repository.saveAiCandidateSet({
            gameId,
            candidateSet,
            expectedRevision: existing?.revision ?? null,
          });
          return aiCandidateContext({
            gameId,
            analysis,
            sceneDraft,
            candidateSet: saved,
          });
        } finally {
          if (activeAiRequests.get(gameId) === token) {
            activeAiRequests.delete(gameId);
          }
        }
      }

      async function cancelResidualCandidates(args) {
        const gameId = typeof args.gameId === "string" ? args.gameId.trim() : "";
        if (!gameId) {
          throw gateError(
            "OPENING_SETUP_GAME_ID_INVALID",
            "Cancelling AI residual candidates requires a non-empty gameId",
          );
        }
        const active = activeAiRequests.get(gameId);
        if (!active) return { cancelled: false };
        activeAiRequests.delete(gameId);
        active.controller.abort(
          gateError("OPENING_AI_CANCELLED", "玩家取消了 AI 残差候选请求"),
        );
        return { cancelled: true, requestId: active.requestId };
      }

      async function updateResidualCandidate(args) {
        const { gameId, analysis, sceneDraft, repository } =
          await requireAiAnalysis(args);
        if (typeof args.candidateId !== "string" || !args.candidateId.trim()) {
          throw gateError(
            "OPENING_AI_CANDIDATE_NOT_FOUND",
            "Updating an AI candidate requires a candidateId",
          );
        }
        const existing = await repository.readAiCandidateSet({ gameId });
        if (!existing) {
          throw gateError(
            "OPENING_AI_CANDIDATE_SET_REQUIRED",
            "No AI candidate set is available",
          );
        }
        const staleReason = openingAiCandidateSetStaleReason(existing, {
          analysis,
          sceneDraft,
        });
        if (staleReason) {
          throw gateError("OPENING_AI_CANDIDATES_STALE", staleReason);
        }
        const candidateSet = updateOpeningAiCandidateStatus({
          candidateSet: existing,
          candidateId: args.candidateId.trim(),
          status: args.status,
        });
        const saved = await repository.saveAiCandidateSet({
          gameId,
          candidateSet,
          expectedRevision: existing.revision,
        });
        return aiCandidateContext({
          gameId,
          analysis,
          sceneDraft,
          candidateSet: saved,
        });
      }

      async function loadOpeningReviewContext(args) {
        const { gameId, current, decision } =
          await requireStartingPackageOpening(args, "Reading opening review");
        if (typeof args.analysisId !== "string" || !args.analysisId.trim()) {
          throw gateError(
            "OPENING_ANALYSIS_ID_REQUIRED",
            "Opening review requires the current analysisId",
          );
        }
        const analysis = await analyzeOpening({
          gameId,
          ...analysisSelectionArgs(args),
        });
        if (analysis.analysisId !== args.analysisId.trim()) {
          throw gateError(
            "OPENING_REVIEW_STALE",
            "人物卡或资料范围已变化；请回到资料检测页重新确认。",
          );
        }
        if (analysis.card.cardId !== current.cardId
          || analysis.card.revision !== decision.cardRevision) {
          throw gateError(
            "OPENING_REVIEW_STALE",
            "The card changed after this scene opening was selected",
          );
        }
        const repository = requireDecisionRepository();
        const [
          sceneDraft,
          startingPackageState,
          openingDraft,
          aiCandidateSet,
          frozenOpening,
          openingHandoff,
        ] = await Promise.all([
          repository.readSceneDraft({ gameId }),
          repository.readStartingPackageDraft({ gameId }),
          repository.readOpeningDraft({ gameId }),
          repository.readAiCandidateSet({ gameId }),
          repository.readFrozenOpening({ gameId }),
          repository.readOpeningHandoff({ gameId }),
        ]);
        const sandbox = decision.mode === OPENING_DECISION_MODES.SANDBOX;
        const startingPackageDraft = sandbox
          && startingPackageState.source === "v2"
          ? startingPackageState.draft
          : null;
        const openingBase = sandbox
          ? (startingPackageDraft
              ? openingBaseFromStartingPackage({
                  analysis,
                  draft: startingPackageDraft,
                })
              : null)
          : sceneDraft;
        const capabilities = sandbox
          ? targetCapabilityContext({
              analysis,
              draft: startingPackageDraft,
              selectedAdapterId:
                startingPackageDraft?.target?.adapterId ?? null,
            })
          : null;
        const aiStaleReason = openingAiCandidateSetStaleReason(aiCandidateSet, {
          analysis,
          sceneDraft: openingBase,
        });
        const review = sandbox
          ? buildStartingPackageReview({
              analysis,
              startingPackageDraft,
              openingDraft,
              capability: capabilities?.selected ?? null,
            })
          : buildOpeningReview({
              analysis,
              sceneDraft,
              openingDraft,
              aiCandidateSet,
            });
        const frozenStaleReason = sandbox
          ? frozenStartingPackageStaleReason(frozenOpening, {
              analysis,
              startingPackageDraft,
              openingDraft,
              capability: capabilities?.selected ?? null,
            })
          : frozenOpeningStaleReason(frozenOpening, {
              analysis,
              sceneDraft,
              openingDraft,
              aiCandidateSet,
            });
        return {
          gameId,
          mode: decision.mode,
          analysis,
          sceneDraft: openingBase,
          startingPackageDraft,
          capabilities,
          openingDraft,
          aiCandidateSet,
          aiStaleReason,
          frozenOpening,
          frozenStaleReason,
          openingHandoff,
          openingHandoffStaleReason: openingHandoffStaleReason(openingHandoff, {
            analysis,
            frozenOpening,
          }),
          review,
          repository,
        };
      }

      function openingReviewContext(context) {
        return {
          schemaVersion: 1,
          gameId: context.gameId,
          analysisId: context.analysis.analysisId,
          sourceDigest: context.startingPackageDraft
            ? context.startingPackageDraft.provenance.sourceDigest
            : sceneDraftSourceDigest(context.analysis),
          card: context.analysis.card,
          openingMode: context.mode,
          sceneDraft: context.sceneDraft
            ? {
                draftId: context.sceneDraft.draftId,
                revision: context.sceneDraft.revision,
                values: context.sceneDraft.values,
                origins: context.sceneDraft.origins,
                sourceRefs: context.sceneDraft.sourceRefs,
                entryRefs: context.sceneDraft.entryRefs,
                staleReason: context.startingPackageDraft
                  ? startingPackageDraftStaleReason(
                      context.startingPackageDraft,
                      context.analysis,
                    )
                  : sceneDraftStaleReason(
                      context.sceneDraft,
                      context.analysis,
                    ),
              }
            : null,
          startingPackageDraft: context.startingPackageDraft,
          capabilities: context.capabilities,
          openingDraft: context.openingDraft,
          aiCandidateSet: context.aiCandidateSet,
          aiStaleReason: context.aiStaleReason,
          openingReview: context.review,
          frozenOpening: context.frozenOpening,
          frozenStaleReason: context.frozenStaleReason,
          openingHandoff: context.openingHandoff,
          openingHandoffStaleReason: context.openingHandoffStaleReason,
          limits: aiLimits(),
        };
      }

      async function readOpeningReview(args) {
        return openingReviewContext(await loadOpeningReviewContext(args));
      }

      async function freezeOpeningSetup(args) {
        const context = await loadOpeningReviewContext(args);
        if (!context.review.canFreeze) {
          throw gateError(
            "OPENING_FREEZE_BLOCKED",
            context.review.summary,
          );
        }
        if (context.frozenOpening && context.frozenStaleReason === null) {
          await lockFrozenSceneSession(context);
          return openingReviewContext(context);
        }
        if (args.expectedFrozenRevision !== null
          && args.expectedFrozenRevision !== undefined
          && (!Number.isSafeInteger(args.expectedFrozenRevision)
            || args.expectedFrozenRevision < 1)) {
          throw gateError(
            "OPENING_FROZEN_REVISION_INVALID",
            "expectedFrozenRevision must be null or a positive integer",
          );
        }
        const expectedFrozenRevision = args.expectedFrozenRevision === undefined
          ? (context.frozenOpening?.frozenRevision ?? null)
          : args.expectedFrozenRevision;
        const freezeAiStaleReason = openingAiCandidateSetStaleReason(
          context.aiCandidateSet,
          {
            analysis: context.analysis,
            sceneDraft: context.sceneDraft,
            allowSceneDraftAdvance: true,
          },
        );
        const frozenOpening = context.mode === OPENING_DECISION_MODES.SANDBOX
          ? buildFrozenStartingPackage({
              gameId: context.gameId,
              analysis: context.analysis,
              startingPackageDraft: context.startingPackageDraft,
              openingDraft: context.openingDraft,
              capability: context.capabilities?.selected ?? null,
              review: context.review,
              existing: context.frozenOpening,
            })
          : buildFrozenOpening({
              gameId: context.gameId,
              analysis: context.analysis,
              sceneDraft: context.sceneDraft,
              openingDraft: context.openingDraft,
              review: context.review,
              aiCandidateSet: freezeAiStaleReason === null
                ? context.aiCandidateSet
                : null,
              existing: context.frozenOpening,
            });
        context.frozenOpening = await context.repository.saveFrozenOpening({
          gameId: context.gameId,
          frozenOpening,
          expectedFrozenRevision,
        });
        context.frozenStaleReason = null;
        await lockFrozenSceneSession(context);
        return openingReviewContext(context);
      }

      async function lockFrozenSceneSession(context) {
        if (!sceneRuntimeService
          || typeof sceneRuntimeService.lockFrozenSession !== "function"
          || !context?.frozenOpening) {
          return null;
        }
        try {
          return await sceneRuntimeService.lockFrozenSession({
            gameId: context.gameId,
            frozenOpening: context.frozenOpening,
          });
        } catch (error) {
          throw gateError(
            error?.code || "OPENING_FREEZE_RELEASE_LOCK_FAILED",
            error?.message || "Unable to lock the Program Release for this frozen opening",
            error,
          );
        }
      }

      function openingHandoffContext(context, {
        status,
        reason = null,
        adapter = null,
        receipt = context.openingHandoff,
        receiptStaleReason = context.openingHandoffStaleReason,
      }) {
        return {
          schemaVersion: 1,
          gameId: context.gameId,
          analysisId: context.analysis.analysisId,
          frozenOpening: context.frozenOpening,
          frozenStaleReason: context.frozenStaleReason,
          receipt,
          receiptStaleReason,
          status,
          reason,
          adapter,
          hostHandoffAvailable: hostGameModeHandoffAvailable,
          availableAdapters: importedEngineAdapterRegistry.list
            ? importedEngineAdapterRegistry.list()
            : [],
        };
      }

      async function readOpeningHandoff(args) {
        const context = await loadOpeningReviewContext(args);
        if (!context.frozenOpening) {
          return openingHandoffContext(context, {
            status: "blocked",
            reason: "请先在 Page 5 完成审核和冻结。",
          });
        }
        if (context.frozenStaleReason) {
          return openingHandoffContext(context, {
            status: "stale",
            reason: context.frozenStaleReason,
          });
        }
        if (context.openingHandoff
          && context.openingHandoffStaleReason === null) {
          const live = await verifyCompletedHandoff({
            gameId: context.gameId,
            receipt: context.openingHandoff,
            frozenOpening: context.frozenOpening,
          });
          if (!live.active) {
            return openingHandoffContext(context, {
              status: "unavailable",
              reason: live.reason,
              adapter: null,
              receipt: null,
              receiptStaleReason: live.reason,
            });
          }
          return openingHandoffContext(context, {
            status: "consumed",
            adapter: context.openingHandoff.adapter,
          });
        }
        const selected = await importedEngineAdapterRegistry.resolveAdapter({
          analysis: context.analysis,
          frozenOpening: context.frozenOpening,
        });
        if (!selected || selected.blocked === true) {
          return openingHandoffContext(context, {
            status: "unavailable",
            reason: handoffUnavailableReason(selected),
          });
        }
        return openingHandoffContext(context, {
          status: "ready",
          adapter: {
            adapterId: selected.adapterId,
            version: selected.version,
          },
        });
      }

      async function handoffOpeningSetup(args) {
        const context = await loadOpeningReviewContext(args);
        if (!context.frozenOpening) {
          throw gateError(
            "OPENING_HANDOFF_BLOCKED",
            "请先在 Page 5 完成审核和冻结。",
          );
        }
        if (context.frozenStaleReason) {
          throw gateError(
            "OPENING_HANDOFF_STALE",
            context.frozenStaleReason,
          );
        }
        if (context.openingHandoff
          && context.openingHandoffStaleReason === null) {
          const live = await verifyCompletedHandoff({
            gameId: context.gameId,
            receipt: context.openingHandoff,
            frozenOpening: context.frozenOpening,
          });
          if (!live.active) {
            throw gateError(
              "OPENING_HANDOFF_UNAVAILABLE",
              live.reason,
            );
          }
          return openingHandoffContext(context, {
            status: "consumed",
            adapter: context.openingHandoff.adapter,
          });
        }
        const selected = await importedEngineAdapterRegistry.resolveAdapter({
          analysis: context.analysis,
          frozenOpening: context.frozenOpening,
        });
        if (!selected || selected.blocked === true) {
          throw gateError(
            "OPENING_HANDOFF_UNAVAILABLE",
            handoffUnavailableReason(selected),
          );
        }
        const handoffRevision =
          (context.openingHandoff?.handoffRevision ?? 0) + 1;
        const receipt = context.frozenOpening.schemaVersion === 2
          ? await handoffFrozenStartingPackage({
              registry: importedEngineAdapterRegistry,
              gameId: context.gameId,
              analysis: context.analysis,
              frozenOpening: context.frozenOpening,
              handoffRevision,
            })
          : await handoffFrozenOpening({
              registry: importedEngineAdapterRegistry,
              gameId: context.gameId,
              analysis: context.analysis,
              frozenOpening: context.frozenOpening,
              handoffRevision,
            });
        context.openingHandoff = await context.repository.saveOpeningHandoff({
          gameId: context.gameId,
          receipt,
        });
        releaseGameModeAutoStart(context.gameId);
        context.openingHandoffStaleReason = openingHandoffStaleReason(
          context.openingHandoff,
          {
            analysis: context.analysis,
            frozenOpening: context.frozenOpening,
          },
        );
        return openingHandoffContext(context, {
          status: "consumed",
          adapter: context.openingHandoff.adapter,
        });
      }

      function requireMode(value) {
        if (!Object.values(OPENING_DECISION_MODES).includes(value)) {
          throw gateError(
            "OPENING_SETUP_MODE_INVALID",
            "Opening setup mode must be native, scene, or sandbox",
          );
        }
      }

      function modeOptions() {
        return [
          {
            mode: OPENING_DECISION_MODES.NATIVE,
            label: "使用宿主原生开局",
            available: true,
            reason: null,
          },
          {
            mode: OPENING_DECISION_MODES.SCENE,
            label: "使用场景开局",
            available: true,
            reason: null,
          },
          {
            mode: OPENING_DECISION_MODES.SANDBOX,
            label: "使用沙盘开局",
            available: sandboxModeAvailable,
            reason: sandboxModeAvailable
              ? null
              : "沙盘开局尚未启用；需要当前卡注册目标变量 Schema 后才能使用。",
          },
        ];
      }

      async function openingEntry(args) {
        const current = await currentCard(args);
        const storedDecision = await requireDecisionRepository().readOpeningDecision({
          gameId: current.gameId,
        });
        let decision = storedDecision;
        let decisionStale = false;
        if (storedDecision
          && storedDecision.mode !== OPENING_DECISION_MODES.NATIVE
          && current.linked === true
          && current.openingSetupState === OPENING_SETUP_CARD_STATES.READY
          && cardReader) {
          const cards = await cardReader.list({ linkedCards });
          const card = cards.find(item => item.cardId === current.cardId);
          decisionStale = !card || card.revision !== storedDecision.cardRevision;
          if (decisionStale) decision = null;
        }
        const nativeOptedOut = decision?.status === "native-opt-out";
        const eligible = current.linked === true
          && current.openingSetupState === OPENING_SETUP_CARD_STATES.READY
          && !nativeOptedOut;
        let resumeOpeningPresetRef = null;
        let completedHandoff = null;
        let completedHandoffActive = false;
        if (decision?.status === "draft") {
          const repository = requireDecisionRepository();
          completedHandoff = await repository.readOpeningHandoff({
            gameId: current.gameId,
          });
          if (completedHandoff) {
            const frozenOpening = await repository.readFrozenOpening({
              gameId: current.gameId,
            });
            const staleReason = openingHandoffStaleReason(
              completedHandoff,
              { frozenOpening },
            );
            if (staleReason === null) {
              const live = await verifyCompletedHandoff({
                gameId: current.gameId,
                receipt: completedHandoff,
                frozenOpening,
              });
              completedHandoffActive = live.active;
            }
          }
          if (decision.mode === OPENING_DECISION_MODES.SCENE) {
            const sceneDraft = await repository.readSceneDraft({
              gameId: current.gameId,
            });
            resumeOpeningPresetRef = sceneDraft?.openingPresetRef ?? null;
          } else {
            const state = await repository.readStartingPackageDraft({
              gameId: current.gameId,
            });
            resumeOpeningPresetRef =
              state?.draft?.openingPresetRef ?? null;
          }
        }
        if (eligible
          && decision?.status === "draft"
          && !completedHandoffActive) {
          reserveGameModeAutoStart(current.gameId);
        } else if (nativeOptedOut
          || !eligible
          || decision === null
          || completedHandoffActive) {
          releaseGameModeAutoStart(current.gameId);
        }
        return {
          ...current,
          decision,
          decisionStale,
          resumeOpeningPresetId: resumeOpeningPresetRef?.presetId ?? null,
          resumeOpeningPresetRef,
          runtimeState: completedHandoffActive
            ? (completedHandoff.engine?.gameMode === "scene-runtime"
              ? "own-runtime"
              : "host-game-mode")
            : "none",
          handoffAdapter: completedHandoffActive
            ? completedHandoff.adapter
            : null,
          analysisAvailable: analysisService !== null,
          entryVisible: eligible,
          entryState: nativeOptedOut
            ? "native-opt-out"
            : !eligible
              ? "hidden"
              : decision === null
                ? "choose"
                : "resume",
          modeOptions: modeOptions(),
        };
      }

      async function selectOpeningMode(args) {
        const gameId = typeof args.gameId === "string" ? args.gameId.trim() : "";
        if (!gameId) {
          throw gateError(
            "OPENING_SETUP_GAME_ID_INVALID",
            "Opening setup mode selection requires a non-empty gameId",
          );
        }
        const mode = args.mode;
        requireMode(mode);
        if (mode === OPENING_DECISION_MODES.SANDBOX && !sandboxModeAvailable) {
          throw gateError(
            "OPENING_SETUP_SANDBOX_UNAVAILABLE",
            "沙盘开局尚未接通，当前不会保存虚假的沙盘配置",
          );
        }
        const current = await currentCard({ gameId });
        if (current.linked !== true
          || current.openingSetupState !== OPENING_SETUP_CARD_STATES.READY
          || !current.cardId
          || !cardReader) {
          throw gateError(
            "OPENING_SETUP_CARD_NOT_READY",
            "A linked and readable card is required before choosing an opening mode",
          );
        }
        const cards = await cardReader.list({ linkedCards });
        const card = cards.find(item => item.cardId === current.cardId);
        if (!card || card.revision === null) {
          throw gateError(
            "OPENING_SETUP_CARD_NOT_READY",
            "The current card revision is unavailable",
          );
        }
        const createdReservation = mode === OPENING_DECISION_MODES.NATIVE
          ? false
          : reserveGameModeAutoStart(gameId);
        try {
          await requireDecisionRepository().setOpeningDecision({
            gameId,
            decision: {
              schemaVersion: OPENING_DECISION_SCHEMA_VERSION,
              mode,
              status: mode === OPENING_DECISION_MODES.NATIVE
                ? "native-opt-out"
                : "draft",
              cardId: current.cardId,
              cardRevision: card.revision,
            },
          });
        } catch (error) {
          if (createdReservation) releaseGameModeAutoStart(gameId);
          throw error;
        }
        if (mode === OPENING_DECISION_MODES.NATIVE) {
          releaseGameModeAutoStart(gameId);
        }
        return openingEntry({ gameId });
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
        if (operation === "openingEntry") {
          return serialized(() => openingEntry(args));
        }
        if (operation === "analyzeOpening") return analyzeOpening(args);
        if (operation === "readSceneDraft") return readSceneDraft(args);
        if (operation === "saveSceneDraft") return saveSceneDraft(args);
        if (operation === "readStartingPackageDraft") return readStartingPackageDraft(args);
        if (operation === "readStartingPackageTargets") return readStartingPackageTargets(args);
        if (operation === "saveStartingPackageDraft") return saveStartingPackageDraft(args);
        if (operation === "readOpeningDraft") return readOpeningDraft(args);
        if (operation === "saveOpeningDraft") return saveOpeningDraft(args);
        if (operation === "readResidualCandidates") return readResidualCandidates(args);
        if (operation === "generateResidualCandidates") return generateResidualCandidates(args);
        if (operation === "cancelResidualCandidates") return cancelResidualCandidates(args);
        if (operation === "updateResidualCandidate") return updateResidualCandidate(args);
        if (operation === "readOpeningReview") return readOpeningReview(args);
        if (operation === "freezeOpeningSetup") return freezeOpeningSetup(args);
        if (operation === "readOpeningHandoff") return readOpeningHandoff(args);
        if (operation === "handoffOpeningSetup") return handoffOpeningSetup(args);
        if (operation === "selectOpeningMode") return selectOpeningMode(args);
        if (operation === "set") {
          return setEnabled(args.openingSetupEnabled);
        }
        if (operation === "linkCard") return linkCard(args.cardId, args.gameId);
        if (operation === "unlinkCard") return unlinkCard(args.cardId, args.gameId);
        if (operation === "readUnlinkReminder") return readUnlinkReminder(args);
        if (operation === "dismissUnlinkReminder") return dismissUnlinkReminder(args);
        throw gateError(
          "OPENING_SETUP_SETTING_OPERATION_INVALID",
          "Unknown opening setup settings operation",
        );
      }

      function dispose() {
        if (disposed) return;
        disposed = true;
        releaseAllGameModeAutoStarts();
        try {
          for (const active of activeAiRequests.values()) {
            active.controller.abort(
              gateError("OPENING_AI_CANCELLED", "Opening setup plugin was disposed"),
            );
          }
          activeAiRequests.clear();
        } finally {
          try {
            aiMemberDispose?.();
          } finally {
            aiMemberDispose = null;
            aiMemberRegistered = false;
            try {
              disposeGameRemoved();
            } finally {
              try {
                disposeTimelineChanged();
              } finally {
                try {
                  disposeFeature();
                } finally {
                  try {
                    disposeStudioHandler?.();
                  } finally {
                    try {
                      disposeSceneRuntimeHandler?.();
                    } finally {
                      try {
                        disposeHostHandoffAdapter?.();
                      } finally {
                        try {
                          disposeSceneRuntimeAdapter?.();
                        } finally {
                          try {
                            sceneRuntimeService?.dispose();
                          } finally {
                            disposeHandler?.();
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }

      const disposeHandler = tavern.handle(handlerName, settings);
      let disposeStudioHandler = null;
      if (studioService) {
        try {
          disposeStudioHandler = registerProgramStudioHostHandlers({
            ctx: { tavern },
            pluginName,
            studioService,
          });
        } catch (error) {
          studioServiceError = error;
          studioService = null;
          logger?.warn?.(
            "[dsht-program-card] program Studio endpoint could not start",
            error,
          );
        }
      }
      try {
        if (typeof tavern.onGameRemoved === "function") {
          const dispose = tavern.onGameRemoved(event => {
            void handleGameRemoved(event).catch(error => {
              logger?.warn?.(
                "[dsht-program-card] failed to discard removed game data",
                error,
              );
            });
          });
          if (typeof dispose === "function") disposeGameRemoved = dispose;
        }
        if (typeof tavern.onTimelineChanged === "function") {
          const dispose = tavern.onTimelineChanged(event => {
            if (event?.kind !== "fork"
              || typeof event.gameId !== "string"
              || !event.gameId.trim()
              || !decisionRepository
              || typeof decisionRepository.resetForkedGame !== "function") {
              return;
            }
            const targetGameId = event.gameId.trim();
            void decisionRepository.resetForkedGame({
              gameId: targetGameId,
              fromGameId: typeof event.fromGameId === "string"
                ? event.fromGameId
                : null,
            })
              .catch(error => {
                logger?.warn?.(
                  "[dsht-program-card] failed to reset inherited per-game data on fork",
                  error,
                );
              });
          });
          if (typeof dispose === "function") disposeTimelineChanged = dispose;
        }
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
