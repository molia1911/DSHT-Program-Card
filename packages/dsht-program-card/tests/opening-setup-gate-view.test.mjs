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
  currentCardState = initialLinked ? "ready" : "unlinked",
  currentGameWatchIntervalMs = 0,
  broadcastChannelFactory = null,
} = {}) {
  const calls = [];
  let panel;
  let startGroup;
  let composer;
  let panelDisposed = 0;
  let startGroupDisposed = 0;
  let composerDisposed = 0;
  let gameModeDisposed = 0;
  let gameModeRegistrations = 0;
  let linked = initialLinked;
  let enabled = getEnabled;
  let activeGameId = currentGameId;
  const currentCards = new Map([[
    currentGameId,
    {
      cardId: currentCardLinked ? "cards/program-card.json" : "cards/plain.json",
      linked: currentCardLinked,
      openingSetupState: currentCardState,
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
  const tavernUi = {
    async callHost(name, args) {
      calls.push({ name, args });
      if (args.op === "linkCard") linked = true;
      if (args.op === "unlinkCard") linked = false;
      if (args.op === "currentCard") {
        const current = currentCards.get(args.gameId) ?? {
          cardId: null,
          linked: false,
          openingSetupState: "missing",
        };
        return {
          gameId: args.gameId,
          ...current,
        };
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
  };
  const react = fakeReact();
  const dispose = registerOpeningSetupGateClient({
    tavernUi,
    React: react,
    pluginName: "dsht-program-card",
    defaultEnabled,
    currentGameWatchIntervalMs,
    broadcastChannelFactory,
    registerGameModeView() {
      gameModeRegistrations += 1;
      return () => { gameModeDisposed += 1; };
    },
  });
  return {
    calls,
    react,
    dispose,
    get panel() { return panel; },
    get startGroup() { return startGroup; },
    get composer() { return composer; },
    get panelDisposed() { return panelDisposed; },
    get startGroupDisposed() { return startGroupDisposed; },
    get composerDisposed() { return composerDisposed; },
    get gameModeRegistrations() { return gameModeRegistrations; },
    get gameModeDisposed() { return gameModeDisposed; },
    setCurrentGame(gameId, card) {
      activeGameId = gameId;
      currentCards.set(gameId, card);
    },
    setHostState({ enabled: nextEnabled, linked: nextLinked } = {}) {
      if (typeof nextEnabled === "boolean") enabled = nextEnabled;
      if (typeof nextLinked === "boolean") linked = nextLinked;
    },
    setCurrentCard(card) {
      currentCards.set(activeGameId, card);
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

test("client registers management and a native conversation entry", () => {
  const harness = clientHarness();

  assert.equal(harness.panel.id, "opening-setup");
  assert.equal(harness.panel.title, "通用开局");
  assert.equal(typeof harness.panel.render, "function");
  assert.equal(harness.composer.id, "opening-setup-entry");
  assert.deepEqual(Array.from(harness.composer.modes), ["play"]);
  assert.equal(typeof harness.composer.render, "function");
  assert.deepEqual(harness.startGroup, {
    title: "通用开局",
    tabs: ["opening-setup"],
  });
  assert.equal(harness.calls.length, 1);

  harness.dispose();
  assert.equal(harness.panelDisposed, 1);
  assert.equal(harness.startGroupDisposed, 1);
  assert.equal(harness.composerDisposed, 1);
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
    name: "dsht-program-card/opening-settings",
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
    name: "dsht-program-card/opening-settings",
    args: {
      op: "linkCard",
      cardId: "cards/program-card.json",
    },
  });

  const linkedHarness = clientHarness({ linked: true });
  const linkedTree = await renderPanel(linkedHarness);
  const unlink = findElement(linkedTree, node =>
    node.type === "button" && node.children?.[0] === "取消关联");
  assert.ok(unlink);
  await unlink.props.onClick();
  assert.deepEqual(linkedHarness.calls.at(-1), {
    name: "dsht-program-card/opening-settings",
    args: {
      op: "unlinkCard",
      cardId: "cards/program-card.json",
    },
  });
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
  assert.equal(linked.gameModeRegistrations, 1);
  linked.dispose();
  assert.equal(linked.gameModeDisposed, 1);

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
  });
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(harness.gameModeDisposed, 1);

  harness.setCurrentGame("game-linked", {
    cardId: "cards/program-card.json",
    linked: true,
    openingSetupState: "ready",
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
    pluginName: "dsht-program-card",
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
      pluginName: "dsht-program-card",
      registerGameModeView() {},
    }),
    error => error?.code === "OPENING_SETUP_PANEL_API_UNAVAILABLE",
  );
});
