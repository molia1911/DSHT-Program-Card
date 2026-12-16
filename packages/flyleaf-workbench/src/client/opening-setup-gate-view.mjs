import { openProgramStudioWorkspace } from "./program-studio-view.mjs";

function clientError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function settingsError(error) {
  return {
    code: typeof error?.code === "string" ? error.code : "OPENING_SETUP_SETTINGS_FAILED",
    message: String(error?.message || error || "设置操作失败"),
  };
}

function isPlainObject(value) {
  return Boolean(value)
    && typeof value === "object"
    && !Array.isArray(value);
}

const CARD_STATE_LABELS = Object.freeze({
  ready: "已关联",
  unlinked: "可关联",
  unsupported: "不支持",
  missing: "卡片已删除",
  changed: "卡片已更新，需要重新关联",
  incompatible: "能力声明不兼容",
});

function legacyStudioDraftFromModel(model) {
  const body = model?.model ?? {};
  const template = isPlainObject(body.defaultTemplate)
    ? body.defaultTemplate
    : {
        protagonist: body.protagonist,
        scene: body.scene,
        cast: body.cast,
        relationships: body.relationships,
      };
  return {
    displayName: template?.protagonist?.displayName ?? "",
    identity: template?.protagonist?.identity ?? "",
    location: template?.scene?.location ?? "",
    time: template?.scene?.time ?? "",
    situation: template?.scene?.situation ?? "",
    cast: Array.isArray(template?.cast)
      ? template.cast.join("\n")
      : "",
    relationships: Array.isArray(template?.relationships)
      ? template.relationships
          .map(item => item.person + " | " + item.relation)
          .join("\n")
      : "",
    presentationTheme: body?.presentation?.themeId ?? "inherit",
    presentationBackground: body?.presentation?.background?.kind ?? "none",
    portraitNames: Array.isArray(body?.presentation?.portraits)
      ? body.presentation.portraits
          .map(item => item.characterName)
          .join("\n")
      : "",
  };
}

function legacyStudioLines(value) {
  return String(value ?? "")
    .split(/\r?\n/u)
    .map(line => line.trim())
    .filter(Boolean);
}

function legacyStudioBodyFromDraft(model, draft) {
  const relationships = legacyStudioLines(draft?.relationships)
    .map(line => {
      const parts = line.split(/\s*[|｜]\s*/u);
      if (parts.length < 2) return null;
      const person = parts[0].trim();
      const relation = parts.slice(1).join(" | ").trim();
      return person && relation ? { person, relation } : null;
    })
    .filter(Boolean);
  const protagonist = {
    displayName: String(draft?.displayName ?? "").trim(),
    identity: String(draft?.identity ?? "").trim(),
  };
  const scene = {
    location: String(draft?.location ?? "").trim(),
    time: String(draft?.time ?? "").trim(),
    situation: String(draft?.situation ?? "").trim(),
  };
  const cast = legacyStudioLines(draft?.cast);
  const portraitNames = legacyStudioLines(draft?.portraitNames).slice(0, 8);
  const presentation = {
    schemaVersion: 1,
    themeId: ["inherit", "deep", "mist"].includes(draft?.presentationTheme)
      ? draft.presentationTheme
      : "inherit",
    background: {
      kind: ["none", "card-cover"].includes(draft?.presentationBackground)
        ? draft.presentationBackground
        : "none",
    },
    portraits: portraitNames.map((characterName, index) => ({
      slotId: "portrait-" + (index + 1),
      characterName,
      source: "cast-asset",
    })),
  };
  const hasPresentation = presentation.themeId !== "inherit"
    || presentation.background.kind !== "none"
    || presentation.portraits.length > 0;
  const hasTemplate = Boolean(
    protagonist.displayName
      || protagonist.identity
      || scene.location
      || scene.time
      || scene.situation
      || cast.length
      || relationships.length,
  );
  return {
    ...(hasTemplate
      ? {
          defaultTemplate: {
            protagonist,
            scene,
            ...(cast.length ? { cast } : {}),
            ...(relationships.length ? { relationships } : {}),
          },
        }
      : {}),
    ...(hasPresentation ? { presentation } : {}),
    stateVariables: model?.model?.stateVariables ?? [],
    allowedActions: model?.model?.allowedActions ?? [],
    minimumRules: model?.model?.minimumRules ?? [],
    limitations: model?.model?.limitations ?? [],
    requiredConfirmations: model?.model?.requiredConfirmations ?? [],
  };
}

/**
 * The management panel lists usable cards and linked cards that need repair.
 * Unsupported, missing and incompatible imports are diagnostics, not product
 * entries, and must not turn the sidebar into an inventory of host/test cards.
 */
export function openingSetupVisibleCards(cards) {
  if (!Array.isArray(cards)) return [];
  const visibleStates = new Set(["unlinked", "ready", "changed"]);
  return cards.filter(card =>
    card?.productVisible !== false
    && visibleStates.has(card?.openingSetupState || card?.status));
}

/**
 * Registers the right-sidebar management panel and a native entry in the
 * conversation input dock. The GameMode view stays unregistered until the
 * player deliberately opens it for a linked card, so opening an ordinary card
 * always follows the host's original conversation flow.
 */
export function registerOpeningSetupGateClient({
  tavernUi,
  React,
  pluginName,
  defaultEnabled = false,
  currentGameWatchIntervalMs = 50,
  registerGameModeView,
  openGameplayView,
  broadcastChannelFactory = globalThis.BroadcastChannel,
} = {}) {
  if (!tavernUi || typeof tavernUi.callHost !== "function") {
    throw new TypeError("Opening setup panel requires tavernUi.callHost");
  }
  if (typeof tavernUi.registerPanel !== "function") {
    throw clientError(
      "OPENING_SETUP_PANEL_API_UNAVAILABLE",
      "当前酒馆版本不支持右侧插件分页",
    );
  }
  if (!React
    || typeof React.createElement !== "function"
    || typeof React.useState !== "function"
    || typeof React.useEffect !== "function") {
    throw new TypeError("Opening setup panel requires the DSH-provided React runtime");
  }
  if (typeof pluginName !== "string" || !pluginName) {
    throw new TypeError("Opening setup panel requires the package name");
  }
  if (typeof defaultEnabled !== "boolean") {
    throw new TypeError("Opening setup defaultEnabled must be a boolean");
  }
  if (!Number.isSafeInteger(currentGameWatchIntervalMs)
    || currentGameWatchIntervalMs < 0) {
    throw new TypeError("Opening setup currentGameWatchIntervalMs must be a non-negative integer");
  }
  if (typeof registerGameModeView !== "function"
    && typeof openGameplayView !== "function") {
    throw new TypeError("Opening setup panel requires registerGameModeView or openGameplayView");
  }
  if (openGameplayView !== undefined && typeof openGameplayView !== "function") {
    throw new TypeError("Opening setup openGameplayView must be a function");
  }
  if (broadcastChannelFactory !== undefined
    && broadcastChannelFactory !== null
    && typeof broadcastChannelFactory !== "function") {
    throw new TypeError("Opening setup broadcastChannelFactory must be a constructor");
  }
  const h = React.createElement;
  const handlerName = pluginName + "/opening-settings";
  const runtimeHandlerName = pluginName + "/scene-runtime";
  const panelId = "opening-setup";
  const broadcastChannelName = handlerName + "-changed";
  const listeners = new Set();
  let featureDispose = null;
  let activatedGameId = null;
  let lastKnownGameId = null;
  let broadcastChannel = null;
  let disposed = false;
  let activeStudioOverlay = null;
  let observedGameId = null;
  let viewWatchTimer = null;
  let state = Object.freeze({
    loading: true,
    busy: false,
    openingSetupEnabled: defaultEnabled,
    active: defaultEnabled,
    error: null,
    cards: [],
    cardsError: null,
    studioAvailable: true,
    studioError: null,
  });

  function publish(next) {
    state = Object.freeze({ ...state, ...next });
    for (const listener of listeners) listener();
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function notifyOtherTabs() {
    if (!broadcastChannel) return;
    try {
      broadcastChannel.postMessage({
        type: "opening-setup-settings-changed",
        source: pluginName,
      });
    } catch {
      // Settings are already durable. A tab notification failure must not
      // turn a successful host write into a visible settings error.
    }
  }

  function disposeGameplayView() {
    const dispose = featureDispose;
    featureDispose = null;
    activatedGameId = null;
    if (dispose) dispose();
  }

  function activateGameplayView(gameId) {
    if (disposed
      || state.openingSetupEnabled !== true
      || state.active !== true
      || typeof gameId !== "string"
      || !gameId.trim()) {
      return false;
    }
    if (featureDispose && activatedGameId === gameId.trim()) return true;
    disposeGameplayView();
    try {
      const dispose = typeof openGameplayView === "function"
        ? openGameplayView({
            gameId: gameId.trim(),
            onDecisionChange() {
              publish({});
            },
            onClose() {
              if (activatedGameId !== gameId.trim()) return;
              featureDispose = null;
              activatedGameId = null;
              publish({ error: null });
            },
          })
        : registerGameModeView();
      featureDispose = typeof dispose === "function" ? dispose : () => {};
      activatedGameId = gameId.trim();
      publish({ error: null });
      return true;
    } catch (error) {
      disposeGameplayView();
      publish({ error: settingsError(error), active: false });
      return false;
    }
  }

  function currentGameIdValue() {
    if (typeof tavernUi.getCurrentGameId !== "function") return null;
    const gameId = tavernUi.getCurrentGameId();
    return typeof gameId === "string" && gameId.trim()
      ? gameId.trim()
      : null;
  }

  async function readOpeningEntry(gameId) {
    if (disposed) {
      throw clientError("OPENING_SETUP_GATE_DISPOSED", "通用开局设置已关闭");
    }
    if (state.openingSetupEnabled !== true || state.active !== true) {
      return null;
    }
    if (typeof tavernUi.getCurrentGameId === "function"
      && currentGameIdValue() !== gameId) {
      return null;
    }
    const entry = await tavernUi.callHost(handlerName, {
      op: "openingEntry",
      gameId,
    });
    if (!entry
      || typeof entry !== "object"
      || entry.gameId !== gameId
      || typeof entry.linked !== "boolean"
      || typeof entry.entryVisible !== "boolean"
      || typeof entry.entryState !== "string"
      || !Array.isArray(entry.modeOptions)
      || (entry.decision !== null
        && (typeof entry.decision !== "object"
          || typeof entry.decision.mode !== "string"
          || typeof entry.decision.status !== "string"))) {
      throw clientError(
        "OPENING_SETUP_ENTRY_RESPONSE_INVALID",
        "当前对局的开局状态返回无效结果",
      );
    }
    return entry;
  }

  async function readActiveRuntime(gameId) {
    try {
      const value = await tavernUi.callHost(runtimeHandlerName, {
        op: "sceneRuntime.read",
        gameId,
      });
      if (!value
        || typeof value !== "object"
        || value.schemaVersion !== 1
        || value.gameId !== gameId
        || value.available !== true
        || !value.session
        || typeof value.session !== "object"
        || value.session.gameId !== gameId
        || !Number.isSafeInteger(value.session.revision)) {
        return null;
      }
      return value.session;
    } catch {
      return null;
    }
  }

  function watchCurrentGameChange() {
    const gameId = currentGameIdValue();
    if (gameId) lastKnownGameId = gameId;
    if (gameId === observedGameId) return;
    observedGameId = gameId;
    if (featureDispose && gameId !== activatedGameId) disposeGameplayView();
  }

  function applyHostSnapshot(value) {
    if (!value || typeof value !== "object" || typeof value.openingSetupEnabled !== "boolean") {
      throw clientError(
        "OPENING_SETUP_SETTINGS_RESPONSE_INVALID",
        "设置接口返回了无效结果",
      );
    }
    if (!Array.isArray(value.cards)) {
      throw clientError(
        "OPENING_SETUP_SETTINGS_RESPONSE_INVALID",
        "设置接口没有返回人物卡列表",
      );
    }
    const active = value.active === true;
    publish({
      loading: false,
      busy: false,
      openingSetupEnabled: value.openingSetupEnabled,
      active,
      error: value.error
        ? settingsError({
            code: value.error.code,
            message: value.error.message,
          })
        : null,
      cards: value.cards,
      cardsError: value.cardsError
        ? settingsError({
            code: value.cardsError.code,
            message: value.cardsError.message,
          })
        : null,
      studioAvailable: value.studioAvailable !== false,
      studioError: value.studioError
        ? settingsError({
            code: value.studioError.code,
            message: value.studioError.message,
          })
        : null,
    });
    if (!value.openingSetupEnabled || !active) disposeGameplayView();
    return value;
  }

  async function refresh() {
    try {
      const value = await tavernUi.callHost(handlerName, { op: "get" });
      return applyHostSnapshot(value);
    } catch (error) {
      publish({ loading: false, error: settingsError(error) });
      return null;
    }
  }

  async function setEnabled(enabled) {
    if (disposed || state.busy) return null;
    publish({ busy: true, error: null });
    try {
      const value = await tavernUi.callHost(handlerName, {
        op: "set",
        openingSetupEnabled: enabled,
      });
      const snapshot = applyHostSnapshot(value);
      notifyOtherTabs();
      return snapshot;
    } catch (error) {
      publish({ busy: false, error: settingsError(error) });
      return null;
    }
  }

  async function setCardLinked(cardId, linked) {
    if (disposed || state.busy) return null;
    publish({ busy: true, error: null });
    const gameId = currentGameIdValue() || lastKnownGameId;
    try {
      const value = await tavernUi.callHost(handlerName, {
        op: linked ? "linkCard" : "unlinkCard",
        cardId,
        ...(gameId ? { gameId } : {}),
      });
      if (!linked) disposeGameplayView();
      const snapshot = applyHostSnapshot(value);
      notifyOtherTabs();
      return snapshot;
    } catch (error) {
      publish({ busy: false, error: settingsError(error) });
      return null;
    }
  }

  async function readUnlinkReminder(gameId) {
    const reminder = await tavernUi.callHost(handlerName, {
      op: "readUnlinkReminder",
      gameId,
    });
    if (reminder === null) return null;
    if (!reminder
      || typeof reminder !== "object"
      || typeof reminder.cardId !== "string"
      || typeof reminder.cardName !== "string"
      || !["none", "draft", "frozen", "running"].includes(reminder.phase)
      || !Number.isSafeInteger(reminder.createdAt)
      || (reminder.dismissedAt !== null
        && !Number.isSafeInteger(reminder.dismissedAt))) {
      throw clientError(
        "OPENING_UNLINK_REMINDER_INVALID",
        "解除关联提醒返回了无效结果",
      );
    }
    return reminder;
  }

  async function dismissUnlinkReminder(gameId) {
    return tavernUi.callHost(handlerName, {
      op: "dismissUnlinkReminder",
      gameId,
    });
  }

  function OpeningSetupNativeEntry({ gameId }) {
    const [entryState, setEntryState] = React.useState({
      visible: false,
      inspecting: true,
      cardName: "",
      decision: null,
      modeOptions: [],
      supported: false,
      analysisAvailable: false,
      runtimeSession: null,
      runtimeKind: "none",
      notice: "",
      error: null,
    });
    const [opening, setOpening] = React.useState(false);

    React.useEffect(() => {
      let active = true;
      let inspectRequest = 0;
      async function inspect() {
        const requestId = ++inspectRequest;
        if (disposed
          || state.openingSetupEnabled !== true
          || state.active !== true
          || typeof gameId !== "string"
          || !gameId) {
          if (active) {
            setEntryState({
              visible: false,
              inspecting: false,
              cardName: "",
              decision: null,
              modeOptions: [],
              supported: false,
              analysisAvailable: false,
              runtimeSession: null,
              runtimeKind: "none",
              notice: "",
              error: null,
            });
          }
          return;
        }
        if (active) {
          setEntryState(previous => ({ ...previous, inspecting: true, error: null }));
        }
        try {
          const entry = await readOpeningEntry(gameId);
          const hostRuntimeActive = entry?.runtimeState === "host-game-mode";
          const runtimeSession = entry?.entryVisible === true
            && !hostRuntimeActive
            ? await readActiveRuntime(gameId)
            : null;
          if (!active || requestId !== inspectRequest) return;
          if (!entry || entry.entryVisible !== true) {
            if (featureDispose && activatedGameId === gameId) disposeGameplayView();
            setEntryState({
              visible: false,
              inspecting: false,
              cardName: "",
              decision: entry?.decision ?? null,
              modeOptions: entry?.modeOptions ?? [],
              supported: entry?.supported === true,
              analysisAvailable: entry?.analysisAvailable === true,
              runtimeSession: null,
              runtimeKind: "none",
              notice: entry?.decisionStale === true
                ? "人物卡已更新，原开局决定已失效；请重新选择本局开局方式。"
                : "",
              error: null,
            });
            return;
          }
          const card = state.cards.find(item => item.cardId === entry.cardId);
          setEntryState({
            visible: true,
            inspecting: false,
            cardName: card?.name || "",
            decision: entry.decision,
            modeOptions: entry.modeOptions,
            supported: entry.supported === true,
            analysisAvailable: entry.analysisAvailable === true,
            runtimeSession,
            runtimeKind: hostRuntimeActive
              ? "host-game-mode"
              : runtimeSession
                ? "own-runtime"
                : entry.runtimeState === "own-runtime"
                  ? "own-runtime"
                  : "none",
            notice: entry.decisionStale === true
              ? "人物卡已更新，原开局决定已失效；请重新选择本局开局方式。"
              : "",
            error: null,
          });
        } catch (error) {
          if (!active || requestId !== inspectRequest) return;
          if (featureDispose && activatedGameId === gameId) disposeGameplayView();
          setEntryState({
            visible: false,
            inspecting: false,
            cardName: "",
            decision: null,
            modeOptions: [],
            supported: false,
            analysisAvailable: false,
            runtimeSession: null,
            runtimeKind: "none",
            notice: "",
            error: settingsError(error),
          });
        }
      }
      void inspect();
      const unsubscribe = subscribe(() => void inspect());
      return () => {
        active = false;
        unsubscribe();
      };
    }, [gameId, state.openingSetupEnabled, state.active]);

    if (!entryState.visible || disposed) return null;
    const disabled = opening || state.busy;
    const decisionMode = entryState.decision?.mode;
    const hostRuntimeActive = entryState.runtimeKind === "host-game-mode";
    const runtimeActive = Boolean(entryState.runtimeSession)
      || hostRuntimeActive;
    const resumeLabel = runtimeActive ? "继续游玩" : "继续开局设定";

    function openWorkspace() {
      if (disabled) return;
      if (!activateGameplayView(gameId)) {
        setEntryState(previous => ({
          ...previous,
          error: settingsError(clientError(
            "OPENING_SETUP_ENTRY_UNAVAILABLE",
            "当前人物卡暂时不能打开开局配置",
          )),
        }));
      }
    }

    return h("section", {
      className: "flyleaf-opening-native-entry",
      "data-opening-setup-native-entry": "ready",
      "data-opening-setup-entry-state": runtimeActive
        ? "runtime"
        : entryState.decision
          ? "resume"
          : "choose",
      "data-opening-runtime-entry": runtimeActive ? "true" : undefined,
      "aria-label": "通用开局入口",
      style: {
        width: "100%",
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: "12px",
        flexDirection: "row",
        margin: "2px 0 8px",
        padding: "11px 12px",
        border: "1px solid color-mix(in srgb, #d9b77a 28%, var(--dsw-alias-border-l2, rgba(128,128,128,.28)))",
        borderRadius: "14px",
        color: "var(--dsw-alias-label-primary, inherit)",
        background: "linear-gradient(110deg, color-mix(in srgb, #d9b77a 9%, transparent), var(--dsw-alias-bg-layer-2, rgba(128,128,128,.06)))",
      },
    },
      h("div", {
        style: {
          display: "flex",
          alignItems: "center",
          gap: "12px",
          width: "100%",
        },
      },
        h("span", {
          "aria-hidden": "true",
          style: {
            width: "32px",
            height: "32px",
            display: "grid",
            placeItems: "center",
            flex: "none",
            border: "1px solid color-mix(in srgb, #d9b77a 34%, transparent)",
            borderRadius: "10px",
            color: "#c49c5c",
            background: "color-mix(in srgb, #d9b77a 10%, transparent)",
            fontFamily: "Georgia, serif",
            fontSize: "16px",
          },
        }, "✧"),
        h("div", { style: { minWidth: 0, flex: 1 } },
          h("strong", {
            style: {
              display: "block",
              overflow: "hidden",
              color: "var(--dsw-alias-label-primary, inherit)",
              fontSize: "12px",
              lineHeight: 1.45,
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            },
          }, entryState.cardName
            ? runtimeActive
              ? "《" + entryState.cardName + "》的当前故事"
              : "《" + entryState.cardName + "》的开局工作台"
            : runtimeActive
              ? "当前人物卡的当前故事"
              : "当前人物卡的开局工作台"),
          h("span", {
            style: {
              display: "block",
              marginTop: "2px",
              color: "var(--dsw-alias-label-secondary, rgba(128,128,128,.86))",
              fontSize: "10.5px",
              lineHeight: 1.5,
            },
          }, runtimeActive
            ? hostRuntimeActive
              ? "本局已由宿主 GameMode 接收并读回冻结起始包。继续打开当前对局，不重新进入开局设定。"
              : "本局已有冻结起始包和 Runtime。继续回到当前楼层，不重新进入开局设定。"
            : entryState.decision
              ? "从上次离开的阶段继续。所有步骤都在同一个工作台里。"
              : "选择开局方式、读取资料并编排起始包，不会自动开始游戏。"),
          entryState.error
            ? h("span", {
                role: "alert",
                style: {
                  display: "block",
                  marginTop: "3px",
                  color: "#b84c3d",
                  fontSize: "10px",
                },
              }, entryState.error.message)
            : null,
          entryState.notice
            ? h("span", {
                role: "status",
                style: {
                  display: "block",
                  marginTop: "3px",
                  color: "var(--dsw-alias-label-secondary, rgba(128,128,128,.9))",
                  fontSize: "10px",
                },
              }, entryState.notice)
            : null,
        ),
        h("button", {
          type: "button",
          disabled,
          onClick: openWorkspace,
          style: {
            minHeight: "36px",
            flex: "none",
            padding: "0 14px",
            border: "1px solid color-mix(in srgb, #d9b77a 44%, transparent)",
            borderRadius: "10px",
            color: "var(--dsw-alias-label-primary, inherit)",
            background: "color-mix(in srgb, #d9b77a 13%, transparent)",
            fontSize: "11.5px",
            fontWeight: 700,
            cursor: disabled ? "wait" : "pointer",
          },
        }, opening
          ? "正在打开…"
          : runtimeActive || entryState.decision
            ? resumeLabel
            : "进入开局设定"),
      ),
    );
  }

  function OpeningSetupPanel() {
    const [snapshot, setSnapshot] = React.useState(state);
    const [unlinkConfirmId, setUnlinkConfirmId] = React.useState("");
    const [studioOpenError, setStudioOpenError] = React.useState(null);
    const [studio, setStudio] = React.useState({
      cardId: "",
      loading: false,
      busy: false,
      data: null,
      error: null,
    });
    const [studioDraft, setStudioDraft] = React.useState(null);
    React.useEffect(() => {
      const unsubscribe = subscribe(() => setSnapshot(state));
      void refresh();
      return unsubscribe;
    }, []);

    function openStudio(cardId) {
      setStudioOpenError(null);
      try {
        if (activeStudioOverlay && activeStudioOverlay.active !== false) {
          const previous = activeStudioOverlay;
          activeStudioOverlay = null;
          previous.close();
        }
        let handle = null;
        handle = openProgramStudioWorkspace({
          tavernUi,
          React,
          pluginName,
          cardId,
          gameId: currentGameIdValue(),
          cards: state.cards,
          onClose: () => {
            if (activeStudioOverlay === handle) activeStudioOverlay = null;
          },
        });
        activeStudioOverlay = handle;
      } catch (error) {
        setStudioOpenError(settingsError(error));
      }
    }

    function closeStudio() {
      setStudio({
        cardId: "",
        loading: false,
        busy: false,
        data: null,
        error: null,
      });
      setStudioDraft(null);
    }

    async function runStudio(operation, payload = {}) {
      const cardId = studio.cardId;
      if (!cardId) return;
      setStudio(previous => ({ ...previous, busy: true, error: null }));
      try {
        const response = await tavernUi.callHost(pluginName + "/studio", {
          op: operation,
          cardId,
          ...payload,
        });
        const data = response?.studio ?? response;
        setStudio(previous => ({
          ...previous,
          busy: false,
          data,
          error: null,
        }));
        setStudioDraft(data?.record?.model
          ? legacyStudioDraftFromModel(data.record.model)
          : null);
      } catch (error) {
        setStudio(previous => ({
          ...previous,
          busy: false,
          error: settingsError(error),
        }));
      }
    }

    const studioModel = studio.data?.record?.model ?? null;
    const studioBuild = studio.data?.record?.latestBuild ?? null;
    const studioBinding = studio.data?.record?.binding ?? null;
    const studioReleases = studio.data?.record?.releases ?? [];
    const studioDiagnostics = studio.data?.diagnostics ?? [];
    const studioCard = snapshot.cards.find(card => card.cardId === studio.cardId);
    const draft = studioDraft ?? (studioModel ? legacyStudioDraftFromModel(studioModel) : null);
    const studioField = (label, key, multiline = false) => h("label", {
      style: {
        display: "grid",
        gap: "4px",
        minWidth: 0,
        fontSize: "11px",
      },
    },
      h("span", { style: { opacity: .72 } }, label),
      multiline
        ? h("textarea", {
            value: draft?.[key] ?? "",
            disabled: studio.busy,
            rows: key === "situation" ? 4 : 3,
            onChange: event => setStudioDraft(previous => ({
              ...(previous ?? draft ?? {}),
              [key]: event.target.value,
            })),
            style: { width: "100%", boxSizing: "border-box", resize: "vertical" },
          })
        : h("input", {
            value: draft?.[key] ?? "",
            disabled: studio.busy,
            onChange: event => setStudioDraft(previous => ({
              ...(previous ?? draft ?? {}),
              [key]: event.target.value,
            })),
            style: { width: "100%", boxSizing: "border-box" },
          }),
    );

    const checked = snapshot.openingSetupEnabled === true;
    const cardRows = openingSetupVisibleCards(snapshot.cards).map(card => {
      const cardState = card.openingSetupState || card.status || "unsupported";
      const stateLabel = CARD_STATE_LABELS[cardState] || "不可用";
      const canLink = cardState === "unlinked";
      const canRelink = card.linked === true && cardState === "changed";
      const buttonLabel = card.linked === true
        ? canRelink ? "重新关联" : "取消关联"
        : canLink ? "关联" : "不可关联";
      const buttonDisabled = snapshot.busy || (card.linked !== true && !canLink);
      return h("div", {
        key: card.cardId,
        "data-card-id": card.cardId,
        "data-opening-setup-card-state": cardState,
      },
        h("div", {
          style: {
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) auto",
            gap: "12px",
            alignItems: "center",
            padding: "10px 0",
            borderTop: "1px solid color-mix(in srgb, currentColor 14%, transparent)",
          },
        },
          h("div", { style: { minWidth: 0 } },
            h("strong", {
              style: {
                display: "block",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              },
            }, card.name || card.fileName || card.cardId),
            h("span", {
              style: {
                display: "block",
                marginTop: "3px",
                opacity: 0.68,
                fontSize: "12px",
              },
            }, stateLabel),
          ),
          h("div", {
            style: {
              display: "flex",
              gap: "8px",
              alignItems: "center",
              flexWrap: "wrap",
              justifyContent: "flex-end",
            },
          },
            h("button", {
              type: "button",
              disabled: snapshot.busy || snapshot.studioAvailable === false,
              title: snapshot.studioAvailable === false
                ? snapshot.studioError?.message || "当前宿主无法打开 Studio"
                : "打开扉页 Studio",
              onClick: () => openStudio(card.cardId),
            }, "Studio"),
            h("button", {
              type: "button",
              disabled: buttonDisabled,
              "aria-pressed": card.linked === true,
              onClick: () => {
                if (card.linked === true && !canRelink) {
                  setUnlinkConfirmId(card.cardId);
                  return;
                }
                void setCardLinked(
                  card.cardId,
                  canRelink || card.linked !== true,
                );
              },
            }, buttonLabel),
          ),
        ),
        unlinkConfirmId === card.cardId
          ? h("section", {
              role: "alertdialog",
              "aria-label": "确认取消关联",
              "data-opening-setup-unlink-confirm": card.cardId,
              style: {
                margin: "0 0 10px",
                padding: "11px 12px",
                border: "1px solid color-mix(in srgb, #b67a4a 30%, transparent)",
                borderRadius: "12px",
                background: "color-mix(in srgb, #b67a4a 7%, transparent)",
              },
            },
              h("strong", { style: { display: "block", fontSize: "12px" } },
                "取消关联这张卡？",
              ),
              h("p", {
                style: {
                  margin: "5px 0 9px",
                  opacity: .78,
                  fontSize: "11.5px",
                  lineHeight: 1.55,
                },
              }, "不会删除人物卡、世界书或已保存的开局数据。当前局会立即退出通用开局并回到宿主原生流程；以后可重新关联继续查看。"),
              h("div", { style: { display: "flex", gap: "8px", justifyContent: "flex-end" } },
                h("button", {
                  type: "button",
                  disabled: snapshot.busy,
                  onClick: () => setUnlinkConfirmId(""),
                }, "保留关联"),
                h("button", {
                  type: "button",
                  disabled: snapshot.busy,
                  onClick: async () => {
                    await setCardLinked(card.cardId, false);
                    setUnlinkConfirmId("");
                  },
                }, "取消关联"),
              ),
            )
          : null,
      );
    });

    return h("section", {
      className: "flyleaf-pc-opening-gate",
      "aria-label": "通用开局",
    },
      h("header", {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
        },
      },
        h("div", null,
          h("h2", { style: { margin: "0 0 4px" } }, "通用开局"),
          h("p", { style: { margin: 0, opacity: 0.72 } },
            "管理哪些人物卡可以使用程序式开局。",
          ),
        ),
        h("label", {
          title: checked ? "关闭通用开局" : "启用通用开局",
          style: { display: "inline-flex", alignItems: "center", gap: "8px" },
        },
          h("input", {
            type: "checkbox",
            role: "switch",
            checked,
            disabled: snapshot.loading || snapshot.busy,
            "aria-label": "启用通用开局",
            onChange: event => void setEnabled(event.target.checked),
          }),
          h("span", null, checked ? "开启" : "关闭"),
        ),
      ),
      h("p", {
        role: snapshot.error ? "alert" : "status",
        style: {
          margin: "10px 0 0",
          color: snapshot.error ? "#b54a3a" : undefined,
        },
      }, snapshot.loading
        ? "正在读取…"
        : snapshot.error
          ? snapshot.error.message
          : checked ? "已启用" : "已停用"),
      h("div", {
        role: "group",
        "aria-label": "人物卡关联",
        style: {
          marginTop: "18px",
          paddingTop: "2px",
        },
      },
        h("div", {
          style: {
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: "12px",
          },
        },
          h("h3", { style: { margin: "0" } }, "人物卡"),
          h("span", { style: { opacity: 0.68, fontSize: "12px" } },
            "只修改本插件记录",
          ),
        ),
        snapshot.cardsError
          ? h("p", { role: "alert", style: { color: "#b54a3a" } },
              snapshot.cardsError.message,
            )
          : studioOpenError
            ? h("p", { role: "alert", style: { color: "#b54a3a" } },
                studioOpenError.message,
              )
            : cardRows.length > 0
              ? cardRows
              : h("p", { style: { opacity: 0.68 } },
                  "还没有可管理的人物卡。宿主已导入且可读取的卡会出现在这里。",
                ),
      ),
      studio.cardId
        ? h("div", {
            role: "presentation",
            style: {
              position: "fixed",
              inset: 0,
              zIndex: 80,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "18px",
              background: "rgba(8, 12, 20, .56)",
              backdropFilter: "blur(4px)",
            },
            onClick: closeStudio,
          },
            h("section", {
              role: "dialog",
              "aria-modal": "true",
              "aria-label": "扉页 Studio",
              "data-program-studio": studio.cardId,
              onClick: event => event.stopPropagation(),
              style: {
                width: "min(760px, 100%)",
                maxHeight: "86vh",
                overflow: "auto",
                padding: "18px",
                borderRadius: "18px",
                background: "var(--dsw-alias-bg-elevated, #fff)",
                color: "var(--dsw-alias-label-primary, inherit)",
                boxShadow: "0 24px 80px rgba(0,0,0,.32)",
                display: "grid",
                gap: "14px",
              },
            },
              h("header", {
                style: {
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: "12px",
                },
              },
                h("div", null,
                  h("h3", { style: { margin: "0 0 4px" } }, "扉页 · Studio"),
                  h("p", {
                    style: { margin: 0, opacity: .72, fontSize: "12px" },
                  },
                    (studioCard?.name || studioCard?.fileName || studio.cardId)
                    + (studio.data
                      ? " · Studio revision " + studio.data.record.revision
                      : ""),
                  ),
                ),
                h("button", {
                  type: "button",
                  onClick: closeStudio,
                }, "关闭"),
              ),
              studio.loading
                ? h("p", null, "正在读取这张卡的 Studio 状态…")
                : studio.error
                  ? h("p", {
                      role: "alert",
                      style: { color: "#b54a3a" },
                    }, studio.error.message)
                  : !studio.data
                    ? h("p", null, "没有取得 Studio 状态。")
                    : h("div", { style: { display: "grid", gap: "12px" } },
                        h("div", {
                          style: {
                            display: "flex",
                            gap: "10px",
                            flexWrap: "wrap",
                            fontSize: "11px",
                            opacity: .72,
                          },
                        },
                          h("span", null, "卡片 revision " + studio.data.cardRevision),
                          h("span", null, "Studio revision " + studio.data.record.revision),
                          studio.data.stale?.model
                            ? h("strong", {
                                style: { color: "#b54a3a" },
                              }, "卡片已更新，模型需要复核")
                            : null,
                        ),
                        studioModel
                          ? h("div", {
                              style: {
                                display: "flex",
                                gap: "10px",
                                flexWrap: "wrap",
                                fontSize: "11px",
                                opacity: .72,
                              },
                            },
                              h("span", null,
                                "模型 " + studioModel.modelRevision
                                + " · " + studioModel.modelDigest.slice(0, 23)),
                              h("span", null,
                                "来源 " + studioModel.sourceSetRef.sources.length + " 个"),
                              h("span", null,
                                "模块 " + studioModel.model.modules
                                  .map(module => module.moduleId)
                                  .join(" / ")),
                            )
                          : null,
                        studioModel
                          ? h("details", {
                              style: {
                                padding: "8px 10px",
                                border: "1px solid color-mix(in srgb, currentColor 14%, transparent)",
                                borderRadius: "10px",
                              },
                            },
                              h("summary", {
                                style: { cursor: "pointer", fontSize: "11.5px" },
                              }, "模型来源与限制"),
                              h("ul", {
                                style: {
                                  margin: "8px 0 0",
                                  paddingLeft: "18px",
                                  fontSize: "11px",
                                  lineHeight: 1.6,
                                },
                              },
                                studioModel.sourceSetRef.sources.map(source => h("li", {
                                  key: source.sourceId,
                                }, source.name + " · " + source.entryCount + " 条")),
                                studioModel.model.limitations.map(text => h("li", {
                                  key: text,
                                }, text)),
                              ),
                            )
                          : null,
                        !studioModel
                          ? h("div", { style: { display: "grid", gap: "8px" } },
                              h("p", {
                                style: { margin: 0, lineHeight: 1.6 },
                              },
                                "这张卡还没有 Program Model。生成会读取当前卡与受限世界书，"
                                + "建立卡片级程序定义；不会选中某一局的开场，也不会复制整张卡或整本世界书。",
                              ),
                              h("button", {
                                type: "button",
                                disabled: studio.busy,
                                onClick: () => void runStudio("generate", {
                                  expectedRevision: studio.data.record.revision,
                                }),
                              }, studio.busy ? "正在生成…" : "读取卡片并生成模型"),
                            )
                          : h("div", { style: { display: "grid", gap: "10px" } },
                              h("section", {
                                style: {
                                  display: "grid",
                                  gap: "6px",
                                  padding: "10px",
                                  border: "1px solid color-mix(in srgb, currentColor 14%, transparent)",
                                  borderRadius: "10px",
                                },
                              },
                                h("h4", { style: { margin: 0 } }, "卡片级程序定义"),
                                h("p", {
                                  style: {
                                    margin: 0,
                                    fontSize: "11.5px",
                                    lineHeight: 1.6,
                                    opacity: .78,
                                  },
                                },
                                  "Studio 管理模块、状态变量、允许行动和规则。"
                                  + "某一局的人物、地点、时间、情境和关系只属于 B1 起始包。",
                                ),
                                h("ul", {
                                  style: {
                                    margin: 0,
                                    paddingLeft: "18px",
                                    fontSize: "11px",
                                    lineHeight: 1.65,
                                  },
                                },
                                  h("li", null,
                                    "模块：" + studioModel.model.modules
                                      .filter(module => module.enabled)
                                      .map(module => module.moduleId)
                                      .join(" / ")),
                                  h("li", null,
                                    "状态变量：" + studioModel.model.stateVariables
                                      .map(variable => variable.path)
                                      .join(" / ")),
                                  h("li", null,
                                    "允许行动：" + studioModel.model.allowedActions
                                      .slice(0, 4)
                                      .join(" / ")),
                                  h("li", null,
                                    "最小规则：" + studioModel.model.minimumRules.length + " 条"),
                                ),
                              ),
                              h("details", {
                                style: {
                                  padding: "8px 10px",
                                  border: "1px solid color-mix(in srgb, currentColor 14%, transparent)",
                                  borderRadius: "10px",
                                },
                              },
                                h("summary", {
                                  style: { cursor: "pointer", fontSize: "11.5px" },
                                }, "可选：单局默认模板"),
                                h("p", {
                                  style: {
                                    margin: "8px 0",
                                    fontSize: "11px",
                                    lineHeight: 1.6,
                                    opacity: .78,
                                  },
                                },
                                  "这里只提供 B1 空缺字段的可选预填。不会覆盖已保存的单局，"
                                  + "也不会被 B1 反向修改。",
                                ),
                                h("div", {
                                  style: {
                                    display: "grid",
                                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                                    gap: "10px",
                                  },
                                },
                                  studioField("默认玩家称呼", "displayName"),
                                  studioField("默认身份 / 职业", "identity"),
                                  studioField("默认开场地点", "location"),
                                  studioField("默认时间 / 时点", "time"),
                                ),
                                studioField("默认开场情境", "situation", true),
                                studioField("默认在场人物（每行一个）", "cast", true),
                                studioField("默认初始关系（每行：人物 | 关系）", "relationships", true),
                              ),
                              h("details", {
                                style: {
                                  padding: "8px 10px",
                                  border: "1px solid color-mix(in srgb, currentColor 14%, transparent)",
                                  borderRadius: "10px",
                                },
                              },
                                h("summary", {
                                  style: { cursor: "pointer", fontSize: "11.5px" },
                                }, "受控外观槽位（主题 / 背景 / 立绘）"),
                                h("p", {
                                  style: {
                                    margin: "8px 0",
                                    fontSize: "11px",
                                    lineHeight: 1.6,
                                    opacity: .78,
                                  },
                                },
                                  "这里只保存产品白名单中的槽位，不接受卡片 HTML、CSS、"
                                  + "脚本或任意 URL。背景与立绘由宿主资产按当前对局解析；"
                                  + "宿主没有对应资产时保持 unavailable。",
                                ),
                                h("div", {
                                  style: {
                                    display: "grid",
                                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                                    gap: "10px",
                                  },
                                },
                                  h("label", {
                                    style: {
                                      display: "grid",
                                      gap: "4px",
                                      fontSize: "11px",
                                    },
                                  },
                                    h("span", { style: { opacity: .72 } }, "受控主题"),
                                    h("select", {
                                      value: draft?.presentationTheme ?? "inherit",
                                      disabled: studio.busy,
                                      onChange: event => setStudioDraft(previous => ({
                                        ...(previous ?? draft ?? {}),
                                        presentationTheme: event.target.value,
                                      })),
                                    },
                                      h("option", { value: "inherit" }, "跟随当前界面"),
                                      h("option", { value: "deep" }, "深海"),
                                      h("option", { value: "mist" }, "晨雾"),
                                    ),
                                  ),
                                  h("label", {
                                    style: {
                                      display: "grid",
                                      gap: "4px",
                                      fontSize: "11px",
                                    },
                                  },
                                    h("span", { style: { opacity: .72 } }, "背景槽位"),
                                    h("select", {
                                      value: draft?.presentationBackground ?? "none",
                                      disabled: studio.busy,
                                      onChange: event => setStudioDraft(previous => ({
                                        ...(previous ?? draft ?? {}),
                                        presentationBackground: event.target.value,
                                      })),
                                    },
                                      h("option", { value: "none" }, "不使用"),
                                      h("option", { value: "card-cover" }, "宿主卡片封面"),
                                    ),
                                  ),
                                ),
                                studioField("立绘槽位（每行一个角色名，最多 8 个）", "portraitNames", true),
                              ),
                              h("div", {
                                style: { display: "flex", gap: "8px", flexWrap: "wrap" },
                              },
                                h("button", {
                                  type: "button",
                                  disabled: studio.busy,
                                  onClick: () => void runStudio("save", {
                                    expectedRevision: studio.data.record.revision,
                                    body: legacyStudioBodyFromDraft(studioModel, draft),
                                  }),
                                }, "保存模型"),
                                h("button", {
                                  type: "button",
                                  disabled: studio.busy,
                                  onClick: () => void runStudio("build", {
                                    expectedRevision: studio.data.record.revision,
                                  }),
                                }, "构建"),
                                h("button", {
                                  type: "button",
                                  disabled: studio.busy || studioBuild?.status !== "succeeded",
                                  onClick: () => void runStudio("publish", {
                                    expectedRevision: studio.data.record.revision,
                                    buildId: studioBuild.buildId,
                                  }),
                                }, "发布 Release"),
                              ),
                            ),
                        studioBuild
                          ? h("section", {
                              style: {
                                display: "grid",
                                gap: "6px",
                                paddingTop: "10px",
                                borderTop: "1px solid color-mix(in srgb, currentColor 14%, transparent)",
                              },
                            },
                              h("h4", { style: { margin: 0 } }, "Build"),
                              h("p", {
                                style: { margin: 0, fontSize: "12px", opacity: .78 },
                              },
                                "状态：" + studioBuild.status
                                + (studioBuild.buildDigest
                                  ? " · " + studioBuild.buildDigest.slice(0, 23)
                                  : ""),
                              ),
                              studioDiagnostics.length
                                ? h("ul", {
                                    style: {
                                      margin: 0,
                                      paddingLeft: "18px",
                                      fontSize: "11.5px",
                                      lineHeight: 1.6,
                                    },
                                  },
                                    studioDiagnostics.map(item => h("li", {
                                      key: item.code + ":" + item.message,
                                      "data-severity": item.severity,
                                      style: {
                                        color: item.severity === "error"
                                          ? "#b54a3a"
                                          : undefined,
                                      },
                                    }, item.message)),
                                  )
                                : null,
                            )
                          : null,
                        studioBinding
                          ? h("section", { style: { display: "grid", gap: "4px" } },
                              h("h4", { style: { margin: 0 } }, "Binding"),
                              h("p", {
                                style: { margin: 0, fontSize: "12px", opacity: .78 },
                              },
                                "状态：" + studioBinding.status
                                + " · " + (studioBinding.releaseRef?.releaseVersion ?? "未绑定"),
                              ),
                            )
                          : null,
                        studioReleases.length
                          ? h("section", { style: { display: "grid", gap: "4px" } },
                              h("h4", { style: { margin: 0 } }, "Releases"),
                              h("ul", {
                                style: {
                                  margin: 0,
                                  paddingLeft: "18px",
                                  fontSize: "11.5px",
                                  lineHeight: 1.6,
                                },
                              },
                                studioReleases.slice().reverse().map(release => h("li", {
                                  key: release.releaseId,
                                  "data-release-id": release.releaseId,
                                  style: {
                                    display: "grid",
                                    gap: "5px",
                                    marginBottom: "8px",
                                  },
                                },
                                  h("span", null,
                                    release.releaseVersion
                                    + " · " + release.releaseDigest.slice(0, 23)
                                    + " · " + release.lifecycleStatus
                                    + (studioBinding?.releaseRef?.releaseId
                                      === release.releaseId
                                      ? " · 当前默认"
                                      : ""),
                                  ),
                                  release.lifecycleStatus === "published"
                                    ? h("div", {
                                        style: {
                                          display: "flex",
                                          gap: "6px",
                                          flexWrap: "wrap",
                                        },
                                      },
                                        h("button", {
                                          type: "button",
                                          disabled: studio.busy,
                                          onClick: () => void runStudio(
                                            "select-binding",
                                            {
                                              expectedRevision:
                                                studio.data.record.revision,
                                              releaseId: release.releaseId,
                                            },
                                          ),
                                        }, "设为下一局默认"),
                                        h("button", {
                                          type: "button",
                                          disabled: studio.busy,
                                          onClick: () => void runStudio(
                                            "archive-release",
                                            {
                                              expectedRevision:
                                                studio.data.record.revision,
                                              releaseId: release.releaseId,
                                            },
                                          ),
                                        }, "归档"),
                                        h("button", {
                                          type: "button",
                                          disabled: studio.busy,
                                          onClick: () => void runStudio(
                                            "revoke-release",
                                            {
                                              expectedRevision:
                                                studio.data.record.revision,
                                              releaseId: release.releaseId,
                                            },
                                          ),
                                        }, "撤回"),
                                      )
                                    : null,
                                )),
                              ),
                            )
                          : null,
                      ),
            ),
          )
        : null,
    );
  }

  function OpeningUnlinkStatusSection({ gameId }) {
    const [reminder, setReminder] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState(null);
    React.useEffect(() => {
      let active = true;
      async function load() {
        if (!gameId || state.openingSetupEnabled !== true) {
          if (active) setReminder(null);
          return;
        }
        try {
          const next = await readUnlinkReminder(gameId);
          if (active) {
            setReminder(next);
            setError(null);
          }
        } catch (cause) {
          if (active) setError(settingsError(cause));
        }
      }
      void load();
      const unsubscribe = subscribe(() => void load());
      return () => {
        active = false;
        unsubscribe();
      };
    }, [gameId, state.openingSetupEnabled]);

    if (!reminder || state.openingSetupEnabled !== true) return null;
    const phaseMessage = reminder.phase === "running"
      ? "这一局已经进入产品二运行期，不能自动转换成宿主原生流程。已生成的数据仍然保留。"
      : reminder.phase === "frozen"
        ? "冻结起始包已保留。当前局可以使用宿主原生流程，重新关联后可继续查看。"
        : reminder.phase === "draft"
          ? "起始包草稿已保留。当前局已经回到宿主原生流程，重新关联后可继续编辑。"
          : "当前局已经回到宿主原生流程。";
    return h("section", {
      "data-opening-unlink-reminder": reminder.phase,
      style: {
        display: "grid",
        gap: "8px",
        padding: "11px 12px",
        border: "1px solid color-mix(in srgb, #d9b77a 28%, transparent)",
        borderRadius: "12px",
        background: "color-mix(in srgb, #d9b77a 7%, transparent)",
      },
    },
      h("strong", null, "《" + reminder.cardName + "》已解除关联"),
      h("p", { style: { margin: 0, opacity: .78, fontSize: "12px" } },
        phaseMessage,
      ),
      error
        ? h("p", {
            role: "alert",
            style: { margin: 0, color: "#b54a3a", fontSize: "12px" },
          }, error.message)
        : null,
      h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
        h("button", {
          type: "button",
          disabled: busy || state.busy,
          onClick: async () => {
            setBusy(true);
            setError(null);
            try {
              const result = await tavernUi.callHost(handlerName, {
                op: "linkCard",
                cardId: reminder.cardId,
                gameId,
              });
              if (result) {
                applyHostSnapshot(result);
                setReminder(null);
                notifyOtherTabs();
              }
            } catch (cause) {
              setError(settingsError(cause));
            } finally {
              setBusy(false);
            }
          },
        }, "重新关联"),
        reminder.phase !== "none"
          && typeof tavernUi.openPanel === "function"
          ? h("button", {
              type: "button",
              disabled: busy,
              onClick: async () => {
                setBusy(true);
                setError(null);
                try {
                  await tavernUi.openPanel(panelId, gameId);
                } catch (cause) {
                  setError(settingsError(cause));
                } finally {
                  setBusy(false);
                }
              },
            }, "查看保留数据")
          : null,
        h("button", {
          type: "button",
          disabled: busy,
          onClick: async () => {
            setBusy(true);
            setError(null);
            try {
              await dismissUnlinkReminder(gameId);
              setReminder(null);
            } catch (cause) {
              setError(settingsError(cause));
            } finally {
              setBusy(false);
            }
          },
        }, "关闭提醒"),
      ),
    );
  }

  let disposePanel = () => {};
  let disposeNativeEntry = () => {};
  let disposeStatusSection = () => {};
  try {
    const registration = tavernUi.registerPanel({
      id: panelId,
      title: "通用开局",
      render: props => h(OpeningSetupPanel, props),
    });
    if (typeof registration === "function") disposePanel = registration;
  } catch (error) {
    throw clientError(
      "OPENING_SETUP_PANEL_REGISTRATION_FAILED",
      "无法注册通用开局侧栏分页",
      error,
    );
  }

  if (typeof tavernUi.registerComposerSlot === "function") {
    try {
      const registration = tavernUi.registerComposerSlot({
        id: "opening-setup-entry",
        modes: ["play"],
        render: props => h(OpeningSetupNativeEntry, {
          gameId: props?.sessionId,
        }),
      });
      if (typeof registration === "function") disposeNativeEntry = registration;
    } catch (error) {
      publish({ error: settingsError(error) });
    }
  }

  if (typeof tavernUi.registerStatusSection === "function") {
    try {
      const registration = tavernUi.registerStatusSection({
        id: "opening-unlink-status",
        title: "通用开局",
        render: ({ gameId }) => h(OpeningUnlinkStatusSection, { gameId }),
      });
      if (typeof registration === "function") {
        disposeStatusSection = registration;
      }
    } catch (error) {
      publish({ error: settingsError(error) });
    }
  }

  observedGameId = currentGameIdValue();
  lastKnownGameId = observedGameId;
  if (typeof broadcastChannelFactory === "function") {
    try {
      broadcastChannel = new broadcastChannelFactory(broadcastChannelName);
      broadcastChannel.addEventListener("message", event => {
        if (disposed
          || event?.data?.type !== "opening-setup-settings-changed"
          || event.data.source !== pluginName) {
          return;
        }
        void refresh();
      });
    } catch {
      broadcastChannel = null;
    }
  }
  void refresh();
  if (currentGameWatchIntervalMs > 0
    && typeof tavernUi.getCurrentGameId === "function") {
    viewWatchTimer = globalThis.setInterval(
      watchCurrentGameChange,
      currentGameWatchIntervalMs,
    );
    viewWatchTimer?.unref?.();
  }

  return function dispose() {
    if (disposed) return;
    disposed = true;
    if (viewWatchTimer !== null) {
      globalThis.clearInterval(viewWatchTimer);
      viewWatchTimer = null;
    }
    if (broadcastChannel) {
      broadcastChannel.close();
      broadcastChannel = null;
    }
    disposeNativeEntry();
    disposeStatusSection();
    disposePanel();
    disposeGameplayView();
    if (activeStudioOverlay && typeof activeStudioOverlay.close === "function") {
      try { activeStudioOverlay.close(); } catch {}
      activeStudioOverlay = null;
    }
    listeners.clear();
  };
}
