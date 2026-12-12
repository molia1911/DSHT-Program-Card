import { openingWorkspaceSettingsHandlerName } from "../opening/gate.mjs";

function clientError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function publicError(error) {
  if (!error) return null;
  return {
    code: typeof error.code === "string" ? error.code : "OPENING_WORKSPACE_CLIENT_FAILED",
    message: String(error.message || error),
  };
}

export function registerOpeningWorkspaceClient({
  tavernUi,
  React,
  pluginName,
  defaultEnabled = false,
  registerGameModeView,
} = {}) {
  if (!tavernUi || typeof tavernUi.callHost !== "function") {
    throw new TypeError("Opening workspace client requires tavernUi.callHost");
  }
  if (!React || typeof React.createElement !== "function") {
    throw new TypeError("Opening workspace client requires React");
  }
  if (typeof registerGameModeView !== "function") {
    throw new TypeError("Opening workspace client requires registerGameModeView");
  }
  if (typeof defaultEnabled !== "boolean") {
    throw new TypeError("Opening workspace defaultEnabled must be boolean");
  }
  const h = React.createElement;
  const handlerName = openingWorkspaceSettingsHandlerName(pluginName);
  const listeners = new Set();
  let disposed = false;
  let viewDispose = null;
  let state = Object.freeze({
    loading: true,
    busy: false,
    openingSetupEnabled: defaultEnabled,
    active: false,
    error: null,
    linkedCards: [],
    availableCards: [],
    cardsLoading: true,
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

  function disposeView() {
    const dispose = viewDispose;
    viewDispose = null;
    if (dispose) dispose();
  }

  function syncView(enabled) {
    if (disposed || !enabled) {
      disposeView();
      return;
    }
    if (viewDispose) return;
    const dispose = registerGameModeView();
    viewDispose = typeof dispose === "function" ? dispose : () => {};
  }

  function applySnapshot(value) {
    if (!value
      || typeof value !== "object"
      || typeof value.openingSetupEnabled !== "boolean") {
      throw clientError(
        "OPENING_WORKSPACE_SETTINGS_INVALID",
        "Host returned invalid opening workspace settings",
      );
    }
    publish({
      loading: false,
      busy: false,
      openingSetupEnabled: value.openingSetupEnabled,
      active: value.active === true,
      error: publicError(value.error),
    });
    syncView(value.openingSetupEnabled && value.active === true);
    return value;
  }

  async function refresh() {
    try {
      return applySnapshot(await tavernUi.callHost(handlerName, { op: "get" }));
    } catch (error) {
      publish({ loading: false, busy: false, error: publicError(error) });
      return null;
    }
  }

  async function setEnabled(enabled) {
    if (disposed || state.busy || typeof enabled !== "boolean") return null;
    publish({ busy: true, error: null });
    try {
      return applySnapshot(await tavernUi.callHost(handlerName, {
        op: "set",
        openingSetupEnabled: enabled,
      }));
    } catch (error) {
      publish({ busy: false, error: publicError(error) });
      return null;
    }
  }

  async function callSettings(input) {
    return tavernUi.callHost(handlerName, input);
  }

  function applyCardList(value) {
    if (!value || typeof value !== "object" || !Array.isArray(value.cards)) {
      throw clientError("OPENING_WORKSPACE_CARD_LIST_INVALID", "Host returned an invalid card list");
    }
    publish({
      availableCards: value.cards.map(card => ({
        cardId: card.cardId,
        name: card.name,
        linked: card.linked === true,
      })),
      cardsLoading: false,
      cardsError: null,
    });
    return value.cards;
  }

  async function refreshAvailableCards() {
    try {
      return applyCardList(await callSettings({ op: "listCards" }));
    } catch (error) {
      publish({ availableCards: [], cardsLoading: false, cardsError: publicError(error) });
    }
  }

  async function linkCard(cardId) {
    if (disposed || state.busy) return null;
    publish({ busy: true, error: null });
    try {
      const value = applySnapshot(await callSettings({ op: "linkCard", cardId }));
      await refreshAvailableCards();
      return value;
    } catch (error) {
      publish({ busy: false, error: publicError(error) });
      return null;
    }
  }

  async function unlinkCard(cardId) {
    if (disposed || state.busy) return null;
    publish({ busy: true, error: null });
    try {
      const value = applySnapshot(await callSettings({ op: "unlinkCard", cardId }));
      await refreshAvailableCards();
      return value;
    } catch (error) {
      publish({ busy: false, error: publicError(error) });
      return null;
    }
  }

  async function currentCard() {
    const gameId = typeof tavernUi.getCurrentGameId === "function"
      ? tavernUi.getCurrentGameId()
      : null;
    if (typeof gameId !== "string" || !gameId.trim()) return null;
    try {
      const card = await callSettings({ op: "currentCard", gameId });
      return {
        gameId,
        cardId: card?.cardId || null,
        linked: card?.linked === true,
        openingSetupState: card?.openingSetupState || "unlinked",
      };
    } catch {
      return { gameId, cardId: null, linked: false, openingSetupState: "unavailable" };
    }
  }

  function OpeningWorkspaceEntry() {
    const [entry, setEntry] = React.useState(null);
    React.useEffect(() => {
      let active = true;
      void currentCard().then(next => {
        if (active) setEntry(next);
      });
      return () => { active = false; };
    }, []);
    if (!entry || !state.openingSetupEnabled) return null;
    const cardName = (state.availableCards || []).find(card => card.cardId === entry.cardId)?.name;
    return h("section", {
      "aria-label": "通用开局入口",
      style: {
        display: "grid",
        gap: "6px",
        margin: "4px 0 10px",
        padding: "12px",
        border: "1px solid color-mix(in srgb, currentColor 16%, transparent)",
        borderRadius: "12px",
      },
    },
      h("strong", null, cardName ? "为《" + cardName + "》设置开局" : "通用开局"),
      h("small", { style: { opacity: .72 } },
        entry.linked
          ? "这张卡已关联。进入开局设定不会自动开始游戏。"
          : "这张卡尚未关联。普通游玩流程保持不变。"),
      h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
        entry.linked
          ? h("button", {
              type: "button",
              onClick: () => {
                if (!viewDispose) viewDispose = registerGameModeView();
              },
            }, "进入开局设定")
          : h("button", {
              type: "button",
              disabled: !entry.cardId,
              onClick: async () => {
                if (entry.cardId && await linkCard(entry.cardId)) {
                  setEntry(await currentCard());
                }
              },
            }, "关联这张卡"),
      ),
    );
  }

  function OpeningWorkspaceSettingsPanel() {
    const [snapshot, setSnapshot] = React.useState(state);
    const [selectedCardId, setSelectedCardId] = React.useState("");
    React.useEffect(() => {
      const unsubscribe = subscribe(() => setSnapshot(state));
      void refresh();
      void refreshAvailableCards();
      return unsubscribe;
    }, []);
    const enabled = snapshot.openingSetupEnabled === true;
    return h("section", { "aria-label": "通用开局设置" },
      h("header", {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
        },
      },
        h("div", null,
          h("h2", { style: { margin: "0 0 5px" } }, "通用开局"),
          h("p", { style: { margin: 0, opacity: .72 } },
            "按人物卡管理。只有关联并启用的卡才会出现开局入口。",
          ),
        ),
        h("label", {
          style: { display: "inline-flex", alignItems: "center", gap: "8px" },
        },
          h("input", {
            type: "checkbox",
            role: "switch",
            checked: enabled,
            disabled: snapshot.loading || snapshot.busy,
            "aria-label": "启用通用开局",
            onChange: event => void setEnabled(event.target.checked),
          }),
          h("span", null, enabled ? "开启" : "关闭"),
        ),
      ),
      h("p", {
        role: snapshot.error ? "alert" : "status",
        style: {
          margin: "12px 0 0",
          color: snapshot.error ? "#b54a3a" : undefined,
          fontSize: "12px",
        },
      }, snapshot.loading
        ? "正在读取…"
        : snapshot.error
          ? snapshot.error.message
          : enabled
            ? (snapshot.linkedCards || []).length > 0
              ? "已启用。关联卡的新局会显示通用开局入口。"
              : "已启用。请关联一张需要通用开局的人物卡。"
            : "已停用。所有人物卡继续使用宿主原有流程。",
      ),
      h("div", {
        style: {
          display: "flex",
          gap: "8px",
          alignItems: "center",
          marginTop: "12px",
        },
      },
        h("select", {
          value: selectedCardId,
          disabled: snapshot.busy || snapshot.cardsLoading,
          "aria-label": "选择人物卡",
          style: { minWidth: 0, flex: 1 },
          onChange: event => setSelectedCardId(event.target.value),
        },
          h("option", { value: "" }, "选择人物卡"),
          ...(snapshot.availableCards || [])
            .filter(card => card.linked !== true)
            .map(card => h("option", {
              key: card.cardId,
              value: card.cardId,
            }, card.name)),
        ),
        h("button", {
          type: "button",
          disabled: snapshot.busy || !selectedCardId,
          onClick: async () => {
            if (await linkCard(selectedCardId)) setSelectedCardId("");
          },
        }, "关联"),
      ),
      h("div", { role: "group", "aria-label": "人物卡关联", style: { marginTop: "18px" } },
        h("h3", { style: { margin: "0 0 8px" } }, "已关联"),
        snapshot.cardsError
          ? h("p", { role: "alert", style: { color: "#b54a3a" } }, snapshot.cardsError.message)
          : snapshot.cardsLoading
            ? h("p", { style: { opacity: .68 } }, "正在读取人物卡…")
            : (snapshot.availableCards || []).filter(row => row.linked === true).length === 0
              ? h("p", { style: { opacity: .68 } }, "还没有已关联的人物卡。")
              : (snapshot.availableCards || []).filter(row => row.linked === true).map(row => h("div", {
                  key: row.cardId,
                  "data-card-id": row.cardId,
                  style: {
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                    gap: "10px",
                    alignItems: "center",
                    padding: "9px 0",
                    borderTop: "1px solid color-mix(in srgb, currentColor 14%, transparent)",
                  },
                },
                  h("div", { style: { minWidth: 0 } },
                    h("strong", { style: { display: "block" } }, row.name),
                  h("small", { style: { opacity: .68 } }, "已关联"),
                ),
                  h("button", {
                    type: "button",
                    disabled: snapshot.busy,
                    "aria-pressed": row.linked === true,
                    onClick: () => void unlinkCard(row.cardId),
                  }, "取消关联"),
                )),
      ),
    );
  }

  const registration = tavernUi.registerPanel({
    id: "opening-workspace",
    title: "通用开局",
    render: props => h(OpeningWorkspaceSettingsPanel, props),
  });
  const disposePanel = typeof registration === "function" ? registration : () => {};
  let disposeComposer = () => {};
  if (typeof tavernUi.registerComposerSlot === "function") {
    const registration = tavernUi.registerComposerSlot({
      id: "opening-workspace-entry",
      modes: ["play"],
      render: () => h(OpeningWorkspaceEntry),
    });
    if (typeof registration === "function") disposeComposer = registration;
  }
  void refresh();

  return () => {
    if (disposed) return;
    disposed = true;
    disposeView();
    disposeComposer();
    disposePanel();
  };
}

