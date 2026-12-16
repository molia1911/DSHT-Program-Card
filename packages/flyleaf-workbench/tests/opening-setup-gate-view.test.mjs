import test from "node:test";
import assert from "node:assert/strict";

import {
  openingSetupVisibleCards,
  registerOpeningSetupGateClient,
} from "../src/client/opening-setup-gate-view.mjs";

function fakeReact() {
  const react = {
    _components: new WeakMap(),
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(initial) {
      const runtime = this._runtime;
      const index = runtime.cursor++;
      if (!Object.hasOwn(runtime.states, index)) runtime.states[index] = initial;
      return [runtime.states[index], next => {
        const value = typeof next === "function" ? next(runtime.states[index]) : next;
        if (Object.is(value, runtime.states[index])) return;
        runtime.states[index] = value;
        runtime.pending = true;
      }];
    },
    useEffect(callback, deps) {
      this._runtime.effectQueue.push({ callback, deps });
    },
    async render(component, props) {
      let runtime = this._components.get(component);
      if (!runtime) {
        runtime = {
          states: [],
          deps: [],
          cleanups: [],
          effectQueue: [],
          cursor: 0,
          pending: true,
        };
        this._components.set(component, runtime);
      }
      this._runtime = runtime;
      let result = null;
      for (let renderCount = 0; runtime.pending && renderCount < 12; renderCount += 1) {
        runtime.pending = false;
        runtime.cursor = 0;
        runtime.effectQueue = [];
        result = component(props);
        const nextCleanups = [];
        for (let index = 0; index < runtime.effectQueue.length; index += 1) {
          const effect = runtime.effectQueue[index];
          const previous = runtime.deps[index];
          const changed = !previous
            || !effect.deps
            || previous.length !== effect.deps.length
            || effect.deps.some((value, depIndex) => !Object.is(value, previous[depIndex]));
          if (!changed) {
            nextCleanups[index] = runtime.cleanups[index];
            continue;
          }
          runtime.deps[index] = effect.deps ? [...effect.deps] : undefined;
          nextCleanups[index] = effect.callback();
        }
        runtime.cleanups = nextCleanups;
        await new Promise(resolve => setImmediate(resolve));
      }
      return result;
    },
  };
  return react;
}

function fakeBroadcastChannelBus() {
  const channels = new Set();
  class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.listeners = new Set();
      this.closed = false;
      channels.add(this);
    }

    addEventListener(type, listener) {
      if (type === "message") this.listeners.add(listener);
    }

    postMessage(data) {
      for (const channel of channels) {
        if (channel === this || channel.closed || channel.name !== this.name) continue;
        for (const listener of channel.listeners) {
          queueMicrotask(() => listener({ data: structuredClone(data) }));
        }
      }
    }

    close() {
      this.closed = true;
      channels.delete(this);
    }
  }
  return {
    factory: FakeBroadcastChannel,
    channels,
  };
}

function findElement(node, predicate) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  if (predicate(node)) return node;
  for (const child of node.children || []) {
    const found = findElement(child, predicate);
    if (found) return found;
  }
  return null;
}

function clientHarness({
  defaultEnabled = false,
  getEnabled = false,
  linked: initialLinked = false,
  currentGameId = "game-001",
  currentCardLinked = initialLinked,
  currentCardSupported = currentCardLinked,
  currentCardAnalysisAvailable = false,
  useOverlay = false,
  currentCardState = initialLinked ? "ready" : "unlinked",
  currentGameWatchIntervalMs = 0,
  broadcastChannelFactory = null,
  runtimeSession = null,
  entryRuntimeState = "none",
} = {}) {
  const calls = [];
  let panel;
  let startGroup;
  let composer;
  let statusSection;
  let panelDisposed = 0;
  let startGroupDisposed = 0;
  let composerDisposed = 0;
  let statusDisposed = 0;
  let gameModeDisposed = 0;
  let gameModeRegistrations = 0;
  let overlayRegistrations = 0;
  let overlayDisposed = 0;
  let lastOverlayArgs = null;
  let reminder = null;
  const openedPanels = [];
  const studioOverlays = [];
  let linked = initialLinked;
  let enabled = getEnabled;
  let activeGameId = currentGameId;
  const decisions = new Map();
  const currentCards = new Map([[
    currentGameId,
    {
      cardId: currentCardLinked ? "cards/program-card.json" : "cards/plain.json",
      linked: currentCardLinked,
      openingSetupState: currentCardState,
      supported: currentCardSupported,
      analysisAvailable: currentCardAnalysisAvailable,
    },
  ]]);
  const cards = [{
    cardId: "cards/program-card.json",
    name: "Program Card",
    fileName: "program-card.json",
    imageUrl: "",
    linked: false,
    available: true,
    supported: true,
    openingSetupState: "unlinked",
    status: "unlinked",
    revision: 1,
    error: null,
  }];
  function currentCardFor(gameId) {
    return currentCards.get(gameId) ?? {
      cardId: null,
      linked: false,
      openingSetupState: "missing",
    };
  }
  function modeOptions() {
    return [
      { mode: "native", label: "使用宿主原生开局", available: true, reason: null },
      { mode: "scene", label: "使用场景开局", available: true, reason: null },
      {
        mode: "sandbox",
        label: "使用沙盘开局",
        available: false,
        reason: "沙盘配置尚未接通；当前可先选择场景开局或宿主原生开局。",
      },
    ];
  }
  function openingEntryFor(gameId) {
    const current = currentCardFor(gameId);
    const decision = decisions.get(gameId) ?? null;
    const nativeOptedOut = decision?.status === "native-opt-out";
    const linkedNow = current.linked === true
      && current.openingSetupState === "ready"
      && !nativeOptedOut;
    return {
      gameId,
      ...current,
      decision,
      analysisAvailable: current.analysisAvailable === true,
      entryVisible: linkedNow,
      runtimeState: linkedNow ? entryRuntimeState : "none",
      entryState: nativeOptedOut
        ? "native-opt-out"
        : !linkedNow
          ? "hidden"
          : decision === null
            ? "choose"
            : "resume",
      modeOptions: modeOptions(),
    };
  }
  const tavernUi = {
    async callHost(name, args) {
      calls.push({ name, args });
      if (name === "flyleaf-workbench/studio") {
        return {
          schemaVersion: 1,
          cardId: args.cardId,
          cardRevision: 1,
          record: {
            revision: 0,
            cardName: "Program Card",
            model: null,
            latestBuild: null,
            builds: [],
            releases: [],
            binding: null,
            updatedAt: 0,
          },
          stale: {
            model: false,
            build: false,
            binding: false,
          },
          diagnostics: [],
        };
      }
      if (args.op === "linkCard") {
        linked = true;
        if (args.gameId === activeGameId
          && args.cardId === currentCardFor(args.gameId).cardId) {
          reminder = null;
        }
      }
      if (args.op === "unlinkCard") {
        linked = false;
        if (typeof args.gameId === "string"
          && args.cardId === currentCardFor(args.gameId).cardId) {
          reminder = {
            schemaVersion: 1,
            cardId: args.cardId,
            cardName: "Program Card",
            phase: decisions.has(args.gameId) ? "draft" : "none",
            createdAt: 100,
            dismissedAt: null,
          };
        }
      }
      if (args.op === "readUnlinkReminder") {
        return reminder === null || reminder.dismissedAt !== null
          ? null
          : structuredClone(reminder);
      }
      if (args.op === "dismissUnlinkReminder") {
        if (reminder) reminder = { ...reminder, dismissedAt: 120 };
        return structuredClone(reminder);
      }
      if (args.op === "currentCard") {
        return {
          gameId: args.gameId,
          ...currentCardFor(args.gameId),
        };
      }
      if (args.op === "sceneRuntime.read") {
        return {
          schemaVersion: 1,
          gameId: args.gameId,
          available: runtimeSession !== null,
          session: runtimeSession === null
            ? null
            : {
                ...structuredClone(runtimeSession),
                gameId: args.gameId,
              },
        };
      }
      if (args.op === "openingEntry") return openingEntryFor(args.gameId);
      if (args.op === "selectOpeningMode") {
        const current = currentCardFor(args.gameId);
        if (current.linked !== true || current.openingSetupState !== "ready") {
          throw Object.assign(new Error("Card is not ready"), {
            code: "OPENING_SETUP_CARD_NOT_READY",
          });
        }
        if (args.mode === "sandbox") {
          throw Object.assign(new Error("Sandbox is unavailable"), {
            code: "OPENING_SETUP_SANDBOX_UNAVAILABLE",
          });
        }
        decisions.set(args.gameId, {
          mode: args.mode,
          status: args.mode === "native" ? "native-opt-out" : "draft",
          cardId: current.cardId,
          cardRevision: 1,
        });
        return openingEntryFor(args.gameId);
      }
      if (args.op === "set") enabled = args.openingSetupEnabled;
      return {
        openingSetupEnabled: enabled,
        active: enabled,
        persisted: args.op === "set",
        error: null,
        cards: cards.map(card => ({
          ...card,
          linked,
          openingSetupState: linked ? "ready" : "unlinked",
          status: linked ? "ready" : "unlinked",
        })),
        cardsError: null,
      };
    },
    getCurrentGameId() {
      return activeGameId;
    },
    registerPanel(descriptor) {
      panel = descriptor;
      return () => {
        panel = null;
        panelDisposed += 1;
      };
    },
    registerStartGroup(descriptor) {
      startGroup = descriptor;
      return () => {
        startGroup = null;
        startGroupDisposed += 1;
      };
    },
    registerComposerSlot(descriptor) {
      composer = descriptor;
      return () => {
        composer = null;
        composerDisposed += 1;
      };
    },
    registerStatusSection(descriptor) {
      statusSection = descriptor;
      return () => {
        statusSection = null;
        statusDisposed += 1;
      };
    },
    async openPanel(id, gameId) {
      openedPanels.push({ id, gameId });
      return true;
    },
    openOverlay(input) {
      const record = {
        input,
        closed: false,
        close() {
          if (record.closed) return;
          record.closed = true;
          if (typeof input?.onClose === "function") input.onClose();
        },
      };
      studioOverlays.push(record);
      return {
        close() {
          record.close();
        },
      };
    },
  };
  const react = fakeReact();
  const dispose = registerOpeningSetupGateClient({
    tavernUi,
    React: react,
    pluginName: "flyleaf-workbench",
    defaultEnabled,
    currentGameWatchIntervalMs,
    broadcastChannelFactory,
    ...(useOverlay
      ? {
          openGameplayView(args) {
            lastOverlayArgs = args;
            overlayRegistrations += 1;
            return () => { overlayDisposed += 1; };
          },
        }
      : {
          registerGameModeView() {
            gameModeRegistrations += 1;
            return () => { gameModeDisposed += 1; };
          },
        }),
  });
  return {
    calls,
    react,
    dispose,
    get panel() { return panel; },
    get startGroup() { return startGroup; },
    get composer() { return composer; },
    get statusSection() { return statusSection; },
    get panelDisposed() { return panelDisposed; },
    get startGroupDisposed() { return startGroupDisposed; },
    get composerDisposed() { return composerDisposed; },
    get statusDisposed() { return statusDisposed; },
    get gameModeRegistrations() { return gameModeRegistrations; },
    get gameModeDisposed() { return gameModeDisposed; },
    get overlayRegistrations() { return overlayRegistrations; },
    get overlayDisposed() { return overlayDisposed; },
    get lastOverlayArgs() { return lastOverlayArgs; },
    get reminder() { return reminder === null ? null : structuredClone(reminder); },
    get openedPanels() { return openedPanels; },
    get studioOverlays() { return studioOverlays; },
    get decisions() { return decisions; },
    setCurrentGame(gameId, card) {
      activeGameId = gameId;
      if (gameId && card) currentCards.set(gameId, card);
    },
    setHostState({ enabled: nextEnabled, linked: nextLinked } = {}) {
      if (typeof nextEnabled === "boolean") enabled = nextEnabled;
      if (typeof nextLinked === "boolean") linked = nextLinked;
    },
    setCurrentCard(card) {
      currentCards.set(activeGameId, card);
    },
    setDecision(gameId, decision) {
      decisions.set(gameId, structuredClone(decision));
    },
  };
}

async function renderPanel(harness) {
  const element = harness.panel.render({ gameId: "game-001", visible: true });
  return harness.react.render(element.type, element.props);
}

async function renderNativeEntry(harness, sessionId = "game-001") {
  const element = harness.composer.render({ sessionId, busy: false });
  return harness.react.render(element.type, element.props);
}

async function renderStatusSection(harness, gameId = "game-001") {
  const element = harness.statusSection.render({ gameId });
  return harness.react.render(element.type, element.props);
}

test("client registers management and a native conversation entry", () => {
  const harness = clientHarness();

  assert.equal(harness.panel.id, "opening-setup");
  assert.equal(harness.panel.title, "通用开局");
  assert.equal(typeof harness.panel.render, "function");
  assert.equal(harness.statusSection.id, "opening-unlink-status");
  assert.equal(harness.statusSection.title, "通用开局");
  assert.equal(harness.composer.id, "opening-setup-entry");
  assert.deepEqual(Array.from(harness.composer.modes), ["play"]);
  assert.equal(typeof harness.composer.render, "function");
  assert.equal(harness.startGroup, undefined);
  assert.equal(harness.calls.length, 1);

  harness.dispose();
  assert.equal(harness.panelDisposed, 1);
  assert.equal(harness.startGroupDisposed, 0);
  assert.equal(harness.composerDisposed, 1);
  assert.equal(harness.statusDisposed, 1);
});

test("right-sidebar switch enables the native entry without opening a GameMode", async () => {
  const harness = clientHarness({
    currentCardLinked: true,
    currentCardState: "ready",
  });
  const tree = await renderPanel(harness);
  const input = findElement(tree, node => node.props?.role === "switch");
  assert.equal(input.props.checked, false);

  await input.props.onChange({ target: { checked: true } });
  assert.deepEqual(harness.calls.find(call => call.args.op === "set"), {
    name: "flyleaf-workbench/opening-settings",
    args: {
      op: "set",
      openingSetupEnabled: true,
    },
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(harness.gameModeRegistrations, 0);
  assert.ok(await renderNativeEntry(harness));
  assert.equal(harness.gameModeDisposed, 0);
});

test("right-sidebar panel links and unlinks cards without toggling the master switch", async () => {
  const harness = clientHarness();
  const tree = await renderPanel(harness);
  const link = findElement(tree, node =>
    node.type === "button" && node.children?.[0] === "关联");
  assert.ok(link);

  await link.props.onClick();
  assert.deepEqual(harness.calls.at(-1), {
    name: "flyleaf-workbench/opening-settings",
    args: {
      op: "linkCard",
      cardId: "cards/program-card.json",
      gameId: "game-001",
    },
  });

  const linkedHarness = clientHarness({ linked: true });
  const linkedTree = await renderPanel(linkedHarness);
  const unlink = findElement(linkedTree, node =>
    node.type === "button" && node.children?.[0] === "取消关联");
  assert.ok(unlink);
  await unlink.props.onClick();
  assert.equal(linkedHarness.calls.some(call => call.args.op === "unlinkCard"), false);
  const confirmationTree = await renderPanel(linkedHarness);
  const confirmation = findElement(confirmationTree, node =>
    node.props?.["data-opening-setup-unlink-confirm"]
      === "cards/program-card.json");
  assert.ok(confirmation);
  const keep = findElement(confirmation, node =>
    node.type === "button" && node.children?.[0] === "保留关联");
  assert.ok(keep);
  await keep.props.onClick();
  const keptTree = await renderPanel(linkedHarness);
  assert.equal(findElement(keptTree, node =>
    node.props?.["data-opening-setup-unlink-confirm"]), null);
  assert.equal(linkedHarness.calls.some(call => call.args.op === "unlinkCard"), false);

  await findElement(keptTree, node =>
    node.type === "button" && node.children?.[0] === "取消关联").props.onClick();
  const secondConfirmationTree = await renderPanel(linkedHarness);
  const secondConfirmation = findElement(secondConfirmationTree, node =>
    node.props?.["data-opening-setup-unlink-confirm"]
      === "cards/program-card.json");
  const confirm = findElement(confirmation, node =>
    node.type === "button" && node.children?.[0] === "取消关联");
  const secondConfirm = findElement(secondConfirmation, node =>
    node.type === "button" && node.children?.[0] === "取消关联");
  assert.ok(secondConfirm);
  assert.ok(confirm);
  await secondConfirm.props.onClick();
  assert.deepEqual(linkedHarness.calls.at(-1), {
    name: "flyleaf-workbench/opening-settings",
    args: {
      op: "unlinkCard",
      cardId: "cards/program-card.json",
      gameId: "game-001",
    },
  });
});

test("unlink keeps the last observed game for the native return reminder", async () => {
  const harness = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "ready",
    currentGameWatchIntervalMs: 5,
  });
  let tree = await renderPanel(harness);
  await findElement(tree, node =>
    node.type === "button" && node.children?.[0] === "取消关联").props.onClick();
  harness.setCurrentGame(null);
  await new Promise(resolve => setTimeout(resolve, 20));

  tree = await renderPanel(harness);
  const confirmation = findElement(tree, node =>
    node.props?.["data-opening-setup-unlink-confirm"]
      === "cards/program-card.json");
  await findElement(confirmation, node =>
    node.type === "button" && node.children?.[0] === "取消关联").props.onClick();

  assert.deepEqual(harness.calls.at(-1), {
    name: "flyleaf-workbench/opening-settings",
    args: {
      op: "unlinkCard",
      cardId: "cards/program-card.json",
      gameId: "game-001",
    },
  });
  assert.equal(harness.reminder.phase, "none");
});

test("right-sidebar panel opens an independent full-screen Studio overlay", async () => {
  const harness = clientHarness();
  const tree = await renderPanel(harness);
  const studioButton = findElement(tree, node =>
    node.type === "button" && node.children?.[0] === "Studio");
  assert.ok(studioButton);

  studioButton.props.onClick();
  assert.equal(harness.studioOverlays.length, 1);
  const first = harness.studioOverlays[0];
  assert.equal(first.input.gameId, "game-001");
  assert.equal(first.input.dismissible, false);
  assert.equal(typeof first.input.render, "function");
  const workspaceElement = first.input.render({
    gameId: "game-001",
    close: () => first.close(),
  });
  assert.equal(workspaceElement.type.name, "ProgramStudioWorkspace");
  assert.equal(workspaceElement.props.cardId, "cards/program-card.json");
  assert.equal(workspaceElement.props.gameId, "game-001");
  assert.equal(typeof workspaceElement.props.close, "function");

  const panelAfterOpen = await renderPanel(harness);
  assert.equal(findElement(panelAfterOpen, node =>
    node.props?.["data-program-studio"]), null);

  studioButton.props.onClick();
  assert.equal(harness.studioOverlays.length, 2);
  assert.equal(first.closed, true);
  harness.dispose();
  assert.equal(harness.studioOverlays[1].closed, true);
});

test("unlink reminder returns the player to native flow and retains access to saved data", async () => {
  const harness = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "ready",
    useOverlay: true,
  });
  harness.setDecision("game-001", {
    mode: "scene",
    status: "draft",
    cardId: "cards/program-card.json",
    cardRevision: 1,
  });
  await new Promise(resolve => setImmediate(resolve));
  const entry = await renderNativeEntry(harness);
  await findElement(entry, node =>
    node.type === "button" && node.children?.[0] === "继续开局设定")
    .props.onClick();
  assert.equal(harness.overlayRegistrations, 1);
  const tree = await renderPanel(harness);
  await findElement(tree, node =>
    node.type === "button" && node.children?.[0] === "取消关联").props.onClick();
  const confirmationTree = await renderPanel(harness);
  const confirmation = findElement(confirmationTree, node =>
    node.props?.["data-opening-setup-unlink-confirm"]
      === "cards/program-card.json");
  await findElement(confirmation, node =>
    node.type === "button" && node.children?.[0] === "取消关联").props.onClick();
  await new Promise(resolve => setImmediate(resolve));

  assert.ok(harness.calls.some(call => (
    call.args.op === "unlinkCard"
    && call.args.cardId === "cards/program-card.json"
    && call.args.gameId === "game-001"
  )), JSON.stringify({
    name: "flyleaf-workbench/opening-settings",
    args: {
      op: "unlinkCard",
      cardId: "cards/program-card.json",
      gameId: "game-001",
    },
  }));
  assert.equal(harness.reminder.phase, "draft");
  assert.equal(harness.overlayDisposed, 1);

  const status = await renderStatusSection(harness);
  assert.ok(findElement(status, node =>
    node.children?.[0] === "查看保留数据"));
  await findElement(status, node =>
    node.type === "button" && node.children?.[0] === "查看保留数据")
    .props.onClick();
  assert.deepEqual(harness.openedPanels, [{
    id: "opening-setup",
    gameId: "game-001",
  }]);

  await findElement(status, node =>
    node.type === "button" && node.children?.[0] === "关闭提醒")
    .props.onClick();
  assert.ok(Number.isSafeInteger(harness.reminder.dismissedAt));
});

test("management panel excludes unsupported and missing test-card noise", () => {
  const supported = {
    cardId: "cards/supported.json",
    linked: false,
    openingSetupState: "unlinked",
  };
  const linkedChanged = {
    cardId: "cards/changed.json",
    linked: true,
    openingSetupState: "changed",
  };
  const internal = {
    cardId: "cards/internal-test.json",
    linked: false,
    openingSetupState: "unlinked",
    productVisible: false,
  };
  assert.deepEqual(openingSetupVisibleCards([
    supported,
    linkedChanged,
    internal,
    {
      cardId: "cards/plain.json",
      linked: false,
      openingSetupState: "unsupported",
    },
    {
      cardId: "cards/deleted.json",
      linked: true,
      openingSetupState: "missing",
    },
    {
      cardId: "cards/incompatible.json",
      linked: false,
      openingSetupState: "incompatible",
    },
  ]), [supported, linkedChanged]);
});

test("client never shows a product entry for an unlinked current card", async () => {
  const enabled = clientHarness({ defaultEnabled: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await renderNativeEntry(enabled), null);
  assert.equal(enabled.gameModeRegistrations, 0);
  enabled.dispose();
  assert.equal(enabled.gameModeDisposed, 0);

  const disabled = clientHarness({ defaultEnabled: false });
  await new Promise(resolve => setImmediate(resolve));
  disabled.dispose();
  assert.equal(disabled.gameModeDisposed, 0);
});

test("client keeps the native flow until the player opens a linked card setup", async () => {
  const linked = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "ready",
    useOverlay: true,
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(linked.gameModeRegistrations, 0);
  const entry = await renderNativeEntry(linked);
  assert.ok(entry);
  const open = findElement(entry, node =>
    node.type === "button"
    && node.children?.[0] === "进入开局设定");
  assert.ok(open);
  await open.props.onClick();
  assert.equal(linked.gameModeRegistrations, 0);
  assert.equal(linked.overlayRegistrations, 1);
  assert.equal(typeof linked.lastOverlayArgs.onDecisionChange, "function");
  linked.setDecision("game-001", {
    mode: "scene",
    status: "draft",
    cardId: "cards/program-card.json",
    cardRevision: 1,
  });
  linked.lastOverlayArgs.onDecisionChange();
  assert.equal(linked.decisions.get("game-001").mode, "scene");
  const resumed = await renderNativeEntry(linked);
  assert.ok(findElement(resumed, node =>
    node.type === "button"
    && node.children?.[0] === "继续开局设定"));
  linked.dispose();
  assert.equal(linked.overlayDisposed, 1);

  const changed = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "changed",
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await renderNativeEntry(changed), null);
  assert.equal(changed.gameModeRegistrations, 0);
  changed.dispose();
});

test("opening the workspace without choosing does not create a decision", async () => {
  const harness = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "ready",
    useOverlay: true,
  });
  await new Promise(resolve => setImmediate(resolve));
  const entry = await renderNativeEntry(harness);
  const open = findElement(entry, node =>
    node.type === "button"
    && node.children?.[0] === "进入开局设定");
  await open.props.onClick();

  assert.equal(harness.decisions.size, 0);
  assert.equal(harness.overlayRegistrations, 1);
  harness.lastOverlayArgs.onClose();
  const restored = await renderNativeEntry(harness);
  assert.ok(findElement(restored, node =>
    node.type === "button"
    && node.children?.[0] === "进入开局设定"));
  harness.dispose();
});

test("ordinary linked cards open the continuous workspace and refresh after a decision", async () => {
  const harness = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardSupported: false,
    currentCardAnalysisAvailable: true,
    useOverlay: true,
    currentCardState: "ready",
  });
  await new Promise(resolve => setImmediate(resolve));
  let entry = await renderNativeEntry(harness);
  await findElement(entry, node =>
    node.type === "button"
    && node.children?.[0] === "进入开局设定").props.onClick();
  assert.equal(harness.overlayRegistrations, 1);
  assert.equal(harness.gameModeRegistrations, 0);
  harness.setDecision("game-001", {
    mode: "scene",
    status: "draft",
    cardId: "cards/program-card.json",
    cardRevision: 1,
  });
  harness.lastOverlayArgs.onDecisionChange();
  assert.equal(harness.decisions.get("game-001").mode, "scene");
  assert.equal(harness.gameModeRegistrations, 0);
  assert.equal(harness.overlayRegistrations, 1);
  const resumed = await renderNativeEntry(harness);
  assert.ok(findElement(resumed, node =>
    node.type === "button"
    && node.children?.[0] === "继续开局设定"));
  harness.dispose();
  assert.equal(harness.overlayDisposed, 1);
});

test("native opening hides the entry for this game and keeps scene resumable", async () => {
  const native = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "ready",
    useOverlay: true,
  });
  await new Promise(resolve => setImmediate(resolve));
  let entry = await renderNativeEntry(native);
  await findElement(entry, node =>
    node.type === "button"
    && node.children?.[0] === "进入开局设定").props.onClick();
  native.setDecision("game-001", {
    mode: "native",
    status: "native-opt-out",
    cardId: "cards/program-card.json",
    cardRevision: 1,
  });
  native.lastOverlayArgs.onDecisionChange();
  assert.equal(native.overlayRegistrations, 1);
  assert.equal(native.decisions.get("game-001").status, "native-opt-out");
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await renderNativeEntry(native), null);

  const resumed = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "ready",
    useOverlay: true,
  });
  resumed.setDecision("game-001", {
    mode: "scene",
    status: "draft",
    cardId: "cards/program-card.json",
    cardRevision: 1,
  });
  await new Promise(resolve => setImmediate(resolve));
  const resumedEntry = await renderNativeEntry(resumed);
  const continueButton = findElement(resumedEntry, node =>
    node.type === "button"
    && node.children?.[0] === "继续开局设定");
  assert.ok(continueButton);
  await continueButton.props.onClick();
  assert.equal(resumed.overlayRegistrations, 1);

  native.dispose();
  resumed.dispose();
});

test("native entry resumes an active Runtime as Continue Play", async () => {
  const harness = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "ready",
    useOverlay: true,
    runtimeSession: {
      schemaVersion: 1,
      gameId: "game-001",
      available: true,
      revision: 3,
    },
  });
  await new Promise(resolve => setImmediate(resolve));
  const entry = await renderNativeEntry(harness);
  assert.ok(findElement(entry, node =>
    node.props?.["data-opening-runtime-entry"] === "true"
    && node.props?.["data-opening-setup-entry-state"] === "runtime"));
  assert.ok(findElement(entry, node =>
    node.type === "strong"
    && node.children?.[0] === "《Program Card》的当前故事"));
  const continueButton = findElement(entry, node =>
    node.type === "button"
    && node.children?.[0] === "继续游玩");
  assert.ok(continueButton);
  assert.equal(findElement(entry, node =>
    node.type === "button"
    && node.children?.[0] === "继续开局设定"), null);
  await continueButton.props.onClick();
  assert.equal(harness.overlayRegistrations, 1);
  harness.dispose();
});

test("native entry recognizes a third-party host GameMode handoff as active play", async () => {
  const harness = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "ready",
    useOverlay: true,
    entryRuntimeState: "host-game-mode",
  });
  await new Promise(resolve => setImmediate(resolve));
  const entry = await renderNativeEntry(harness);
  assert.ok(findElement(entry, node =>
    node.props?.["data-opening-runtime-entry"] === "true"
    && node.props?.["data-opening-setup-entry-state"] === "runtime"));
  assert.ok(findElement(entry, node =>
    node.type === "strong"
    && node.children?.[0] === "《Program Card》的当前故事"));
  assert.ok(findElement(entry, node =>
    node.type === "span"
    && typeof node.children?.[0] === "string"
    && node.children[0].includes("宿主 GameMode 接收并读回")));
  const continueButton = findElement(entry, node =>
    node.type === "button"
    && node.children?.[0] === "继续游玩");
  assert.ok(continueButton);
  assert.equal(harness.calls.some(call => call.args.op === "sceneRuntime.read"),
    false);
  harness.dispose();
});

test("current-game watcher closes an opened setup and requires an explicit re-entry", async () => {
  const harness = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentGameId: "game-linked",
    currentCardLinked: true,
    currentCardState: "ready",
    currentGameWatchIntervalMs: 5,
  });
  await new Promise(resolve => setImmediate(resolve));
  const firstEntry = await renderNativeEntry(harness, "game-linked");
  const open = findElement(firstEntry, node =>
    node.type === "button"
    && node.children?.[0] === "进入开局设定");
  await open.props.onClick();
  assert.equal(harness.gameModeRegistrations, 1);

  harness.setCurrentGame("game-unlinked", {
    cardId: "cards/plain.json",
    linked: false,
    openingSetupState: "unlinked",
    supported: false,
  });
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(harness.gameModeDisposed, 1);

  harness.setCurrentGame("game-linked", {
    cardId: "cards/program-card.json",
    linked: true,
    openingSetupState: "ready",
    supported: true,
  });
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(harness.gameModeRegistrations, 1);
  assert.ok(await renderNativeEntry(harness, "game-linked"));

  harness.dispose();
  assert.equal(harness.gameModeDisposed, 1);
});

test("settings changes refresh linked GameMode state in another browser tab", async () => {
  const bus = fakeBroadcastChannelBus();
  const first = clientHarness({
    broadcastChannelFactory: bus.factory,
    currentCardId: "game-001",
  });
  const second = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "ready",
    broadcastChannelFactory: bus.factory,
  });
  await new Promise(resolve => setImmediate(resolve));
  const secondEntry = await renderNativeEntry(second);
  const secondOpen = findElement(secondEntry, node =>
    node.type === "button"
    && node.children?.[0] === "进入开局设定");
  await secondOpen.props.onClick();
  assert.equal(second.gameModeRegistrations, 1);

  const secondReadsBeforeLink = second.calls.filter(call => call.args.op === "get").length;
  const firstTree = await renderPanel(first);
  const link = findElement(firstTree, node =>
    node.type === "button" && node.children?.[0] === "关联");
  assert.ok(link);
  await link.props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(
    second.calls.filter(call => call.args.op === "get").length > secondReadsBeforeLink,
  );

  second.setHostState({ linked: false });
  second.setCurrentCard({
    cardId: "cards/plain.json",
    linked: false,
    openingSetupState: "unlinked",
  });
  const linkedFirst = clientHarness({
    linked: true,
    broadcastChannelFactory: bus.factory,
  });
  const linkedTree = await renderPanel(linkedFirst);
  const unlink = findElement(linkedTree, node =>
    node.type === "button" && node.children?.[0] === "取消关联");
  assert.ok(unlink);
  await unlink.props.onClick();
  const confirmTree = await renderPanel(linkedFirst);
  const confirmation = findElement(confirmTree, node =>
    node.props?.["data-opening-setup-unlink-confirm"]
      === "cards/program-card.json");
  await findElement(confirmation, node =>
    node.type === "button" && node.children?.[0] === "取消关联").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(second.gameModeDisposed, 1);

  first.dispose();
  second.dispose();
  linkedFirst.dispose();
  assert.ok([...bus.channels].every(channel => channel.closed === false));
});

test("closing the master switch removes GameMode from another browser tab", async () => {
  const bus = fakeBroadcastChannelBus();
  const first = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    broadcastChannelFactory: bus.factory,
  });
  const second = clientHarness({
    defaultEnabled: true,
    getEnabled: true,
    linked: true,
    currentCardLinked: true,
    currentCardState: "ready",
    broadcastChannelFactory: bus.factory,
  });
  await new Promise(resolve => setImmediate(resolve));
  const secondEntry = await renderNativeEntry(second);
  const secondOpen = findElement(secondEntry, node =>
    node.type === "button"
    && node.children?.[0] === "进入开局设定");
  await secondOpen.props.onClick();
  assert.equal(second.gameModeRegistrations, 1);

  second.setHostState({ enabled: false });
  const firstTree = await renderPanel(first);
  const toggle = findElement(firstTree, node => node.props?.role === "switch");
  await toggle.props.onChange({ target: { checked: false } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(second.gameModeDisposed, 1);

  first.dispose();
  second.dispose();
  assert.equal(bus.channels.size, 0);
});

test("right-sidebar panel stays mounted when the stored runtime is unavailable", async () => {
  const calls = [];
  let panel;
  const dispose = registerOpeningSetupGateClient({
    tavernUi: {
      async callHost(name, args) {
        calls.push({ name, args });
        return {
          openingSetupEnabled: true,
          active: false,
          persisted: true,
          error: {
            code: "RUNTIME_PROFILE_PACK_REQUIRED",
            message: "Runtime Pack is missing",
          },
          cards: [],
          cardsError: null,
        };
      },
      registerPanel(descriptor) {
        panel = descriptor;
        return () => {};
      },
      registerStartGroup() {
        return () => {};
      },
    },
    React: fakeReact(),
    pluginName: "flyleaf-workbench",
    registerGameModeView() {
      throw new Error("must not start");
    },
  });

  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 1);
  assert.equal(panel.id, "opening-setup");
  assert.equal(panel.title, "通用开局");
  dispose();
});

test("client rejects a host without the right-sidebar panel API", () => {
  assert.throws(
    () => registerOpeningSetupGateClient({
      tavernUi: {
        async callHost() {},
      },
      React: fakeReact(),
      pluginName: "flyleaf-workbench",
      registerGameModeView() {},
    }),
    error => error?.code === "OPENING_SETUP_PANEL_API_UNAVAILABLE",
  );
});
