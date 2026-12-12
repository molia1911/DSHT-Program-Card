import { isPlainObject } from "./json-value.mjs";

function providerError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

const CARD_ENTRY_ERROR_MESSAGES = Object.freeze({
  OPENING_CARD_MARKER_MISSING:
    "这张人物卡没有启用通用开局。请选择支持通用开局的人物卡，或返回酒馆继续原流程。",
  OPENING_CARD_DECLARATION_MISSING:
    "这张人物卡缺少有效的通用开局声明。",
  OPENING_SETUP_CONFLICT:
    "这张人物卡同时声明了两种开局方式，已停止进入通用开局。",
});

export function createOpeningWorkspaceProvider({
  name,
  title,
  version,
  service,
  readCard,
  isCardLinked,
} = {}) {
  if (typeof name !== "string" || !/^[a-z][a-z0-9._-]{0,63}$/.test(name)) {
    throw new TypeError("Opening workspace Provider name is invalid");
  }
  if (typeof title !== "string" || !title.trim() || !Number.isSafeInteger(version) || version < 1) {
    throw new TypeError("Opening workspace Provider title/version is invalid");
  }
  if (!service || typeof service.createOrResume !== "function") {
    throw new TypeError("Opening workspace Provider requires the Session Service");
  }
  if (typeof readCard !== "function") {
    throw new TypeError("Opening workspace Provider requires a trusted card reader");
  }
  if (isCardLinked !== undefined && typeof isCardLinked !== "function") {
    throw new TypeError("Opening workspace Provider isCardLinked must be a function");
  }

  async function create({ gameId, signal } = {}) {
    if (typeof gameId !== "string" || !gameId.trim()) {
      throw providerError("INVALID_GAME_ID", "GameMode create requires a non-empty gameId");
    }
    if (signal?.aborted) {
      throw providerError("OPENING_CREATE_ABORTED", "Opening workspace creation was aborted");
    }
    let cardContext;
    try {
      cardContext = await readCard({ gameId, signal });
    } catch (error) {
      const message = CARD_ENTRY_ERROR_MESSAGES[error?.code];
      if (message) throw providerError(error.code, message, error);
      throw error;
    }
    if (typeof isCardLinked === "function"
      && !(await isCardLinked(cardContext.targetCard.cardId))) {
      throw providerError(
        "OPENING_CARD_NOT_LINKED",
        "这张人物卡尚未关联到通用开局。请先在侧栏「通用开局」中关联它。",
      );
    }
    const result = await service.createOrResume({ gameId, cardContext });
    return {
      state: {
        openingSessionId: result.state.openingSession.openingSessionId,
        lifecycle: { phase: "opening_pending" },
      },
      events: [{
        type: "opening-workspace-session-ready",
        openingSessionId: result.state.openingSession.openingSessionId,
        reused: result.reused,
      }],
    };
  }

  async function advance() {
    throw providerError(
      "OPENING_WORKSPACE_ADVANCE_UNSUPPORTED",
      "The opening workspace does not expose gameplay advance operations",
    );
  }

  function project({ state } = {}) {
    if (!isPlainObject(state)
      || typeof state.openingSessionId !== "string"
      || !state.openingSessionId.trim()
      || state.lifecycle?.phase !== "opening_pending") {
      throw providerError(
        "OPENING_WORKSPACE_STATE_INVALID",
        "Opening workspace projection requires a pending Session state",
      );
    }
    return {
      openingSessionId: state.openingSessionId,
      lifecycle: { phase: "opening_pending" },
    };
  }

  return Object.freeze({
    name,
    title: title.trim(),
    version,
    create,
    advance,
    project,
  });
}

export function registerOpeningWorkspaceProvider({ tavern, provider } = {}) {
  if (typeof tavern?.gameMode !== "function") {
    const error = providerError(
      "GAME_MODE_CAPABILITY_UNAVAILABLE",
      "This DSH host does not expose GameMode registration",
    );
    throw error;
  }
  const dispose = tavern.gameMode({
    name: provider.name,
    title: provider.title,
    version: provider.version,
    create: provider.create,
    advance: provider.advance,
    project: provider.project,
  });
  if (typeof dispose !== "function") {
    throw providerError(
      "GAME_MODE_DISPOSE_REQUIRED",
      "DSH GameMode registration must return a cleanup function",
    );
  }
  return dispose;
}

