import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

import { buildOpeningSessionBrowserClient } from "../build-client.mjs";

test("browser bundle uses package identity and an explicitly supplied GameMode name", async () => {
  const source = await buildOpeningSessionBrowserClient({
    gameModeName: "life-simulation",
    openingSetupEnabled: true,
    renderDraftWorkspaceName: "renderTestDraftWorkspace",
    renderPlayableViewName: "renderTestPlayableView",
  });

  assert.match(source, /window\.__ModuleLoader__\.load\(\{/);
  assert.match(source, /id: "dsht-program-card"/);
  assert.match(source, /name: "dsht-program-card"/);
  assert.match(source, /gameModeName: "life-simulation"/);
  assert.match(source, /require\('react'\)/);
  assert.match(source, /tavernUi: ctx\.tavernUi/);
  assert.match(source, /registerOpeningSetupGateClient/);
  assert.match(source, /defaultEnabled: true/);
  assert.match(source, /renderDraftWorkspace: renderTestDraftWorkspace/);
  assert.match(source, /renderPlayableView: renderTestPlayableView/);
  assert.doesNotMatch(source, /^\s*import\s/m);
  assert.doesNotMatch(source, /^\s*export\s/m);
  assert.doesNotThrow(() => new vm.Script(source));
});

test("browser module identity can differ from the server settings handler identity", async () => {
  const source = await buildOpeningSessionBrowserClient({
    moduleId: "test-package",
    gameModeName: "life-simulation",
  });

  assert.match(source, /id: "test-package"/);
  assert.match(source, /name: "dsht-program-card"/);
  assert.match(source, /pluginName: "dsht-program-card"/);
});

test("browser bundle without a production Profile is management-only", async () => {
  const source = await buildOpeningSessionBrowserClient({});
  assert.match(source, /registerOpeningSetupGateClient/);
  assert.match(source, /No production Profile browser view is configured/);
  assert.doesNotMatch(source, /renderDraftWorkspace:/);
  assert.doesNotMatch(source, /registerOpeningSessionStage1View\(\{/);
  assert.doesNotMatch(source, /createOpeningSessionStage1Controller/);
  assert.doesNotMatch(source, /OPENING_SESSION_HOST_METHODS/);
});

test("browser bundle rejects an invalid provider-local GameMode name", async () => {
  await assert.rejects(
    buildOpeningSessionBrowserClient({ gameModeName: "Life Simulation" }),
    /gameModeName must start with a lowercase letter/,
  );
});

test("generated client registers management and waits for an explicit native entry activation", async () => {
  const source = await buildOpeningSessionBrowserClient({
    gameModeName: "life-simulation",
    openingSetupEnabled: true,
  });
  let loaded;
  let registeredView;
  let registeredPanel;
  let registeredStartGroup;
  let registeredComposer;
  const fakeReact = {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(initial) { return [initial, () => {}]; },
    useEffect() {},
    useRef(initial) { return { current: initial }; },
  };
  const context = {
    window: {
      __ModuleLoader__: {
        load(value) { loaded = value; },
      },
    },
    console: { error() {} },
  };

  vm.runInNewContext(source, context, { filename: "client.js" });

  assert.equal(loaded.id, "dsht-program-card");
  const plugin = loaded.factory(name => {
    assert.equal(name, "react");
    return fakeReact;
  });
  assert.equal(plugin.name, "dsht-program-card");
  assert.deepEqual(Array.from(plugin.inject), ["tavernUi"]);

  plugin.apply({
    tavernUi: {
      async callHost(name, args) {
        if (args?.op === "currentCard") {
          return {
            gameId: args.gameId,
            cardId: "cards/program-card.json",
            linked: true,
            openingSetupState: "ready",
          };
        }
        return {
          openingSetupEnabled: true,
          active: true,
          error: null,
          cards: [],
          cardsError: null,
        };
      },
      getCurrentGameId() {
        return "game-001";
      },
      registerGameModeView(descriptor) {
        registeredView = descriptor;
        return () => { registeredView = null; };
      },
      registerPanel(descriptor) {
        registeredPanel = descriptor;
        return () => { registeredPanel = null; };
      },
      registerStartGroup(descriptor) {
        registeredStartGroup = descriptor;
        return () => { registeredStartGroup = null; };
      },
      registerComposerSlot(descriptor) {
        registeredComposer = descriptor;
        return () => { registeredComposer = null; };
      },
    },
  });

  await new Promise(resolve => setImmediate(resolve));
  assert.equal(registeredPanel.id, "opening-setup");
  assert.equal(registeredPanel.title, "通用开局");
  assert.equal(typeof registeredPanel.render, "function");
  assert.equal(registeredStartGroup.title, "通用开局");
  assert.deepEqual(Array.from(registeredStartGroup.tabs), ["opening-setup"]);
  assert.equal(registeredComposer.id, "opening-setup-entry");
  assert.deepEqual(Array.from(registeredComposer.modes), ["play"]);
  assert.equal(registeredView, undefined);
});

test("browser bundle contains the Stage 1 shell and caller-supplied Profile surfaces", async () => {
  const source = await buildOpeningSessionBrowserClient({
    gameModeName: "life-simulation",
    openingSetupEnabled: true,
    renderDraftWorkspaceName: "renderTestDraftWorkspace",
    renderPlayableViewName: "renderTestPlayableView",
    additionalClientSources: [
      "function renderTestDraftWorkspace() { return null; }\n"
      + "function renderTestPlayableView() { return null; }",
    ],
  });
  assert.match(source, /OPENING_SESSION_HOST_METHODS/);
  assert.match(source, /createOpeningSessionStage1Controller/);
  assert.match(source, /registerOpeningSessionStage1View/);
  assert.match(source, /presentation: 'page'/);
  assert.match(source, /function renderTestDraftWorkspace/);
  assert.match(source, /function renderTestPlayableView/);
  assert.doesNotMatch(source, /node:util|readGameData|saveGameData|Repository\.transact/);
});

test("browser client keeps the right-sidebar panel visible while the GameMode view is disabled", async () => {
  const source = await buildOpeningSessionBrowserClient({
    gameModeName: "life-simulation",
  });
  let loaded;
  let registered = false;
  let panel;
  const fakeReact = {
    createElement() {},
    useState(initial) { return [initial, () => {}]; },
    useEffect() {},
    useRef(initial) { return { current: initial }; },
  };
  const context = {
    window: {
      __ModuleLoader__: {
        load(value) { loaded = value; },
      },
    },
    console: { error() {} },
  };

  vm.runInNewContext(source, context, { filename: "client.js" });
  const plugin = loaded.factory(() => fakeReact);
  plugin.apply({
    tavernUi: {
      async callHost() {
        return { openingSetupEnabled: false, active: false, error: null };
      },
      registerGameModeView() {
        registered = true;
        return () => {};
      },
      registerPanel(descriptor) {
        panel = descriptor;
        return () => {};
      },
      registerStartGroup() {
        return () => {};
      },
    },
  });

  assert.equal(registered, false);
  assert.equal(panel.id, "opening-setup");
  assert.equal(panel.title, "通用开局");
  assert.equal(typeof panel.render, "function");
});

test("browser client follows the stored host preference without opening a game", async () => {
  const source = await buildOpeningSessionBrowserClient({
    gameModeName: "life-simulation",
  });
  let loaded;
  let registeredView;
  let registeredComposer;
  const fakeReact = {
    createElement() {},
    useState(initial) { return [initial, () => {}]; },
    useEffect() {},
    useRef(initial) { return { current: initial }; },
  };
  const context = {
    window: {
      __ModuleLoader__: {
        load(value) { loaded = value; },
      },
    },
    console: { error() {} },
  };

  vm.runInNewContext(source, context, { filename: "client.js" });
  const plugin = loaded.factory(() => fakeReact);
  plugin.apply({
    tavernUi: {
      async callHost(name, args) {
        if (args?.op === "currentCard") {
          return {
            gameId: args.gameId,
            cardId: "cards/program-card.json",
            linked: true,
            openingSetupState: "ready",
          };
        }
        return {
          openingSetupEnabled: true,
          active: true,
          error: null,
          cards: [],
          cardsError: null,
        };
      },
      getCurrentGameId() {
        return "game-001";
      },
      registerGameModeView(value) {
        registeredView = value;
        return () => {};
      },
      registerPanel() {
        return () => {};
      },
      registerStartGroup() {
        return () => {};
      },
      registerComposerSlot(descriptor) {
        registeredComposer = descriptor;
        return () => {};
      },
    },
  });

  await new Promise(resolve => setImmediate(resolve));
  assert.equal(registeredComposer.id, "opening-setup-entry");
  assert.equal(registeredView, undefined);
});

test("browser client rejects a non-boolean opening feature switch", async () => {
  await assert.rejects(
    buildOpeningSessionBrowserClient({
      gameModeName: "life-simulation",
      openingSetupEnabled: "true",
    }),
    /openingSetupEnabled must be a boolean/,
  );
});

test("browser client rejects a non-boolean runtime config switch", async () => {
  const source = await buildOpeningSessionBrowserClient({
    gameModeName: "life-simulation",
  });
  let loaded;
  const fakeReact = {
    createElement() {},
    useState(initial) { return [initial, () => {}]; },
    useEffect() {},
    useRef(initial) { return { current: initial }; },
  };
  const context = {
    window: {
      __ModuleLoader__: {
        load(value) { loaded = value; },
      },
    },
    console: { error() {} },
  };

  vm.runInNewContext(source, context, { filename: "client.js" });
  const plugin = loaded.factory(() => fakeReact);
  assert.throws(
    () => plugin.apply({
      tavernUi: {
        callHost() {},
        registerGameModeView() {
          return () => {};
        },
      },
    }, {
      openingSetupEnabled: "true",
    }),
    /openingSetupEnabled must be a boolean/,
  );
});

test("checked-in production client uses the right-sidebar panel while defaulting gameplay off", async () => {
  const source = await readFile(new URL("../client.js", import.meta.url), "utf8");
  assert.match(source, /registerOpeningSetupGateClient/);
  assert.match(source, /defaultEnabled: false/);
  assert.match(source, /id: panelId/);
  assert.match(source, /title: "通用开局"/);
  assert.match(source, /No production Profile browser view is configured/);
  assert.doesNotMatch(source, /renderDraftWorkspace:/);
  assert.doesNotMatch(source, /renderPlayableView:/);
  assert.doesNotMatch(
    source,
    /if \(false !== true && config\?\.openingSetupEnabled !== true\) return;/,
  );
});
