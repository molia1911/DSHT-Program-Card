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

const CARD_STATE_LABELS = Object.freeze({
  ready: "已关联",
  unlinked: "可关联",
  unsupported: "不支持",
  missing: "卡片已删除",
  changed: "卡片已更新，需要重新关联",
  incompatible: "能力声明不兼容",
});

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
  const panelId = "opening-setup";
  const broadcastChannelName = handlerName + "-changed";
  const listeners = new Set();
  let featureDispose = null;
  let activatedGameId = null;
  let broadcastChannel = null;
  let disposed = false;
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

  function watchCurrentGameChange() {
    const gameId = currentGameIdValue();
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
    const gameId = currentGameIdValue();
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
      notice: "",
      error: null,
    });
    const [opening, setOpening] = React.useState(false);

    React.useEffect(() => {
      let active = true;
      async function inspect() {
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
          if (!active) return;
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
            notice: entry.decisionStale === true
              ? "人物卡已更新，原开局决定已失效；请重新选择本局开局方式。"
              : "",
            error: null,
          });
        } catch (error) {
          if (!active) return;
          if (featureDispose && activatedGameId === gameId) disposeGameplayView();
          setEntryState({
            visible: false,
            inspecting: false,
            cardName: "",
            decision: null,
            modeOptions: [],
            supported: false,
            analysisAvailable: false,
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
    const resumeLabel = "继续开局设定";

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
      className: "dsht-opening-native-entry",
      "data-opening-setup-native-entry": "ready",
      "data-opening-setup-entry-state": entryState.decision ? "resume" : "choose",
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
            ? "《" + entryState.cardName + "》的开局工作台"
            : "当前人物卡的开局工作台"),
          h("span", {
            style: {
              display: "block",
              marginTop: "2px",
              color: "var(--dsw-alias-label-secondary, rgba(128,128,128,.86))",
              fontSize: "10.5px",
              lineHeight: 1.5,
            },
          }, entryState.decision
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
          : entryState.decision
            ? resumeLabel
            : "进入开局设定"),
      ),
    );
  }

  function OpeningSetupPanel() {
    const [snapshot, setSnapshot] = React.useState(state);
    const [unlinkConfirmId, setUnlinkConfirmId] = React.useState("");
    React.useEffect(() => {
      const unsubscribe = subscribe(() => setSnapshot(state));
      void refresh();
      return unsubscribe;
    }, []);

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
      className: "dsht-pc-opening-gate",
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
            : cardRows.length > 0
              ? cardRows
              : h("p", { style: { opacity: 0.68 } },
                  "还没有可管理的人物卡。宿主已导入且可读取的卡会出现在这里。",
                ),
      ),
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
    listeners.clear();
  };
}
