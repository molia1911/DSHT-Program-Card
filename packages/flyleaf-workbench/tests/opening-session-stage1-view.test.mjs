import test from "node:test";
import assert from "node:assert/strict";

import {
  installOpeningWorkspaceStyles,
  registerOpeningSessionStage1View,
} from "../src/client/opening-session-stage1-view.mjs";
import { OPENING_SESSION_HOST_METHODS } from "../src/contracts/opening-session-host-methods.mjs";

function createFakeReact() {
  return {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(initial) {
      return [initial, () => {}];
    },
    useEffect() {},
    useRef(initial) {
      return { current: initial };
    },
  };
}

test("Stage 1 view registers an in-page GameMode entry under the exact name", () => {
  let descriptor;
  const tavernUi = {
    callHost() {},
    registerGameModeView(value) {
      descriptor = value;
      return () => { descriptor = null; };
    },
  };
  const dispose = registerOpeningSessionStage1View({
    tavernUi,
    React: createFakeReact(),
    gameModeName: "life-simulation",
    draftIdFactory: () => "draft-empty-001",
  });

  assert.equal(descriptor.name, "life-simulation");
  assert.equal(descriptor.presentation, undefined);
  assert.equal(typeof descriptor.lobby, "function");
  assert.equal(typeof descriptor.render, "function");
  dispose();
  assert.equal(descriptor, null);
});

test("Stage 1 view render returns a React element and exposes lifecycle identity", () => {
  let descriptor;
  const React = createFakeReact();
  const tavernUi = {
    callHost() {},
    registerGameModeView(value) {
      descriptor = value;
      return () => {};
    },
  };
  registerOpeningSessionStage1View({
    tavernUi,
    React,
    gameModeName: "life-simulation",
  });

  const view = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
    },
    advance: async () => true,
  });

  assert.equal(typeof view.type, "function");
  assert.equal(view.props.gameId, "game-001");
  assert.equal(view.props.data.openingSessionId, "os-001");
});

test("Stage 1 view can inject a Profile-specific Draft workspace renderer", () => {
  let descriptor;
  const React = createFakeReact();
  const tavernUi = {
    callHost() {},
    registerGameModeView(value) {
      descriptor = value;
      return () => {};
    },
  };
  const renderDraftWorkspace = args => React.createElement("section", {
    "data-profile": args.selectedProfile.id,
    "data-draft-id": args.draft?.draftId || "",
  });

  registerOpeningSessionStage1View({
    tavernUi,
    React,
    gameModeName: "life-simulation",
    renderDraftWorkspace,
  });

  assert.equal(typeof descriptor.render, "function");
});

test("Profile workspace keeps its React hooks inside a component boundary", () => {
  let descriptor;
  const React = createFakeReact();
  const projectedState = {
    repositoryRevision: 2,
    openingSession: {
      status: "editing",
      profileRef: { id: "ordinary-life", version: "1.0.0" },
      eligibleProfiles: [{ id: "ordinary-life", version: "1.0.0" }],
    },
    draft: null,
  };
  let useStateCalls = 0;
  React.useState = initial => {
    const value = useStateCalls++ === 0 ? projectedState : initial;
    return [value, () => {}];
  };
  registerOpeningSessionStage1View({
    tavernUi: {
      callHost() {},
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "ordinary-life",
    renderDraftWorkspace: () => React.createElement("section", {
      "data-workspace": "direct-function-call",
    }),
  });

  const stagePage = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
    },
    advance: async () => true,
  });
  const rendered = stagePage.type(stagePage.props);
  const body = rendered.children.find(child => child?.props?.className === "flyleaf-pc-stage1__body");
  const workspace = body.children.find(child => child != null
    && (child?.type !== "section"
      || child?.props?.className !== "flyleaf-pc-stage1__selected-profile"));

  assert.equal(typeof workspace.type, "function");
});

test("a selected Profile workspace leaves the card identity to the page hero", () => {
  let descriptor;
  const React = createFakeReact();
  const projectedState = {
    repositoryRevision: 2,
    openingSession: {
      status: "editing",
      profileRef: { id: "journey-minimal", version: "1.2.0" },
      eligibleProfiles: [{ id: "journey-minimal", version: "1.2.0" }],
      targetCard: {
        cardId: "cards/current",
        name: "Journey Card",
      },
    },
    draft: null,
  };
  let useStateCalls = 0;
  React.useState = initial => {
    const value = useStateCalls++ === 0 ? projectedState : initial;
    return [value, () => {}];
  };
  registerOpeningSessionStage1View({
    tavernUi: {
      callHost() {},
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "journey-minimal",
    renderDraftWorkspace: () => React.createElement("section", {
      "data-workspace": "journey",
    }),
  });

  const stagePage = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
    },
    advance: async () => true,
  });
  const rendered = stagePage.type(stagePage.props);
  const body = rendered.children.find(child =>
    child?.props?.className === "flyleaf-pc-stage1__body");

  assert.equal(body.children.some(child =>
    child?.props?.className === "flyleaf-pc-stage1__selected-profile"), false);

  function renderText(node) {
    if (typeof node === "string") return node;
    if (Array.isArray(node)) return node.map(renderText).join("");
    if (!node || typeof node !== "object") return "";
    return (node.children || []).map(renderText).join("");
  }
  const text = renderText(rendered);
  assert.equal(text.split("Journey Card").length - 1, 1);
  assert.equal(text.includes("OPENING ATELIER"), false);
});

test("Stage 1 view passes dynamically resolved world sources to the Profile workspace", () => {
  let descriptor;
  const React = createFakeReact();
  const projectedState = {
    repositoryRevision: 3,
    openingSession: {
      status: "editing",
      targetCard: {
        cardId: "cards/current",
        name: "Journey Card",
      },
      profileRef: { id: "journey-minimal", version: "1.2.0" },
      eligibleProfiles: [{ id: "journey-minimal", version: "1.2.0" }],
    },
    draft: null,
  };
  let useStateCalls = 0;
  React.useState = initial => {
    const value = useStateCalls++ === 0 ? projectedState : initial;
    return [value, () => {}];
  };
  registerOpeningSessionStage1View({
    tavernUi: {
      callHost() {},
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "journey-minimal",
    renderDraftWorkspace: () => React.createElement("section"),
    resolveWorldSources({ targetCard }) {
      assert.equal(targetCard.name, "Journey Card");
      return [{
        id: "registered-world",
        kind: "world-pack",
        label: "Registered World",
        description: "Resolved by the product-two registry.",
      }];
    },
  });

  const page = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
    },
    advance: async () => true,
  });
  const rendered = page.type(page.props);
  const body = rendered.children.find(child =>
    child?.props?.className === "flyleaf-pc-stage1__body");
  const workspace = body.children.find(child =>
    child
    && (child.type !== "section"
      || child.props?.className !== "flyleaf-pc-stage1__selected-profile"));
  assert.deepEqual(workspace.props.worldSources, [{
    id: "registered-world",
    kind: "world-pack",
    label: "Registered World",
    description: "Resolved by the product-two registry.",
  }]);
});

test("Stage 1 view renders playable state through the injected ordinary-life view", () => {
  let descriptor;
  let received;
  const React = createFakeReact();
  registerOpeningSessionStage1View({
    tavernUi: {
      callHost() {},
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "ordinary-life",
    renderPlayableView(args) {
      received = args;
      return React.createElement("section", {
        "data-phase": args.data.lifecycle.phase,
        "data-day": args.data.scene.day,
      });
    },
  });
  const view = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-001",
      lifecycle: { phase: "playable" },
      scene: { day: 2 },
    },
    advance: async () => true,
  });
  const rendered = view.type(view.props);
  const playableView = rendered.children[0];
  assert.equal(typeof playableView.type, "function");
  const content = playableView.type(playableView.props);
  assert.equal(received.data.scene.day, 2);
  assert.equal(
    rendered.props.className,
    "flyleaf-opening-page flyleaf-opening-page--playable flyleaf-pc-stage1",
  );
  assert.equal(content.props["data-phase"], "playable");
  assert.equal(content.props["data-day"], 2);
});

test("Stage 1 page leaves Escape handling to the host without an in-page return control", () => {
  let descriptor;
  const React = createFakeReact();
  registerOpeningSessionStage1View({
    tavernUi: {
      callHost() {},
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "life-simulation",
  });
  const view = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
    },
    advance: async () => true,
  });
  const rendered = view.type(view.props);
  const header = rendered.children.find(child =>
    child?.props?.className === "flyleaf-opening-page__topbar");
  assert.equal(header.children[1].children.length, 1);
  assert.doesNotMatch(JSON.stringify(rendered), /Esc 返回酒馆/);
  const hero = rendered.children.find(child =>
    child?.props?.className === "flyleaf-opening-page__hero");
  assert.equal(hero.children[1].children[0], "正在读取这张人物卡");
});

test("Stage 1 custom lobby starts the selected GameMode once", () => {
  let descriptor;
  let startCalls = 0;
  const React = createFakeReact();
  React.useEffect = effect => {
    effect();
  };
  registerOpeningSessionStage1View({
    tavernUi: {
      callHost() {},
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "life-simulation",
  });

  const lobbyWrapper = descriptor.lobby({
    busy: false,
    start() {
      startCalls += 1;
    },
  });
  const lobby = lobbyWrapper.type(lobbyWrapper.props);
  assert.equal(startCalls, 1);
  assert.match(JSON.stringify(lobby), /正在准备人物卡/);
});

test("Stage 1 view asks the host to retry a stale GameMode load error", async () => {
  let descriptor;
  let resumeCalls = 0;
  const React = createFakeReact();
  React.useEffect = effect => {
    effect();
  };
  registerOpeningSessionStage1View({
    tavernUi: {
      async callHost() {
        return null;
      },
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "life-simulation",
  });
  const view = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
    },
    error: "玩法插件未加载，请恢复原插件",
    resume() {
      resumeCalls += 1;
    },
  });
  view.type(view.props);
  await Promise.resolve();
  assert.equal(resumeCalls, 1);
});

test("Stage 1 view does not dismiss an unrelated GameMode failure", async () => {
  let descriptor;
  let resumeCalls = 0;
  const React = createFakeReact();
  React.useEffect = effect => {
    effect();
  };
  registerOpeningSessionStage1View({
    tavernUi: {
      async callHost() {
        return null;
      },
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "life-simulation",
  });
  const view = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-001",
      lifecycle: { phase: "opening_pending" },
    },
    error: "玩法状态损坏",
    resume() {
      resumeCalls += 1;
    },
  });
  view.type(view.props);
  await Promise.resolve();
  assert.equal(resumeCalls, 0);
});

test("Stage 1 playable transition scrolls the independent page back to its top", () => {
  let descriptor;
  let scrollOptions;
  const React = createFakeReact();
  React.useEffect = effect => {
    effect();
  };
  registerOpeningSessionStage1View({
    tavernUi: {
      callHost() {},
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "ordinary-life",
  });
  const originalScrollTo = globalThis.scrollTo;
  globalThis.scrollTo = options => {
    scrollOptions = options;
  };
  try {
    const view = descriptor.render({
      gameId: "game-001",
      data: {
        openingSessionId: "os-001",
        lifecycle: { phase: "playable" },
      },
      advance: async () => true,
    });
    view.type(view.props);
    assert.deepEqual(scrollOptions, {
      top: 0,
      left: 0,
      behavior: "smooth",
    });
  } finally {
    globalThis.scrollTo = originalScrollTo;
  }
});

test("Stage 1 playable view reads persisted state before reconciling initialization", async () => {
  let descriptor;
  const advances = [];
  const hostCalls = [];
  const React = createFakeReact();
  React.useEffect = effect => {
    effect();
  };
  registerOpeningSessionStage1View({
    tavernUi: {
      callHost(method, input) {
        hostCalls.push({ method, input });
        return {
          gameId: "game-001",
          repositoryRevision: 5,
          openingSession: {
            openingSessionId: "os-playable-001",
            status: "initializing",
            eligibleProfiles: [],
            profileRef: { id: "journey-minimal", version: "1.2.0" },
            draftRef: null,
          },
          draft: null,
        };
      },
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "journey-minimal",
  });

  const opening = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-playable-001",
      lifecycle: { phase: "opening_pending" },
    },
    advance: async input => {
      advances.push(input);
      return true;
    },
  });
  opening.type(opening.props);
  assert.equal(advances.length, 0);

  const playable = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-playable-001",
      lifecycle: { phase: "playable" },
    },
    advance: async input => {
      advances.push(input);
      return true;
    },
  });
  playable.type(playable.props);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(hostCalls.slice(-1), [{
    method: OPENING_SESSION_HOST_METHODS.read,
    input: { gameId: "game-001" },
  }]);
  assert.deepEqual(advances, [{
    kind: "reconcile-opening-session",
    schemaVersion: 1,
  }]);
});

test("Stage 1 playable view does not append another reconciliation after success is persisted", async () => {
  let descriptor;
  const advances = [];
  const React = createFakeReact();
  React.useEffect = effect => {
    effect();
  };
  registerOpeningSessionStage1View({
    tavernUi: {
      callHost() {
        return {
          gameId: "game-001",
          repositoryRevision: 9,
          openingSession: {
            openingSessionId: "os-playable-002",
            status: "runtime_linked",
            eligibleProfiles: [],
            profileRef: { id: "journey-minimal", version: "1.2.0" },
            draftRef: null,
          },
          draft: null,
        };
      },
      registerGameModeView(value) {
        descriptor = value;
        return () => {};
      },
    },
    React,
    gameModeName: "journey-minimal",
  });

  const playable = descriptor.render({
    gameId: "game-001",
    data: {
      openingSessionId: "os-playable-002",
      lifecycle: { phase: "playable" },
    },
    advance: async input => {
      advances.push(input);
      return true;
    },
  });
  playable.type(playable.props);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(advances, []);
});

test("Stage 1 view installs and removes the scoped workspace stylesheet", () => {
  const children = [];
  const document = {
    head: {
      appendChild(node) {
        node.parentNode = this;
        children.push(node);
      },
      removeChild(node) {
        const index = children.indexOf(node);
        if (index >= 0) children.splice(index, 1);
        node.parentNode = null;
      },
    },
    createElement(type) {
      return { type, textContent: "", parentNode: null };
    },
    getElementById(id) {
      return children.find(child => child.id === id) || null;
    },
  };
  const dispose = installOpeningWorkspaceStyles({ document });
  assert.equal(children.length, 1);
  assert.equal(children[0].id, "flyleaf-opening-workspace-style");
  assert.match(children[0].textContent, /\.flyleaf-workspace/);
  assert.match(children[0].textContent, /position: fixed/);
  assert.match(children[0].textContent, /\.flyleaf-opening-page--playable \{[^}]*overflow: hidden/);
  assert.match(children[0].textContent, /\.flyleaf-journey__resizer/);
  assert.doesNotMatch(children[0].textContent, /flyleaf-pc-stage1__escape-hint/);
  dispose();
  assert.equal(children.length, 0);
});

test("Stage 1 view rejects a malformed playable renderer", () => {
  assert.throws(
    () => registerOpeningSessionStage1View({
      tavernUi: { registerGameModeView() {}, callHost() {} },
      React: createFakeReact(),
      gameModeName: "ordinary-life",
      renderPlayableView: {},
    }),
    /renderPlayableView/,
  );
});
test("Stage 1 view rejects missing browser Host RPC and React dependencies", () => {
  assert.throws(
    () => registerOpeningSessionStage1View({
      tavernUi: {},
      React: createFakeReact(),
      gameModeName: "life-simulation",
    }),
    /registerGameModeView and tavernUi.callHost/,
  );
  assert.throws(
    () => registerOpeningSessionStage1View({
      tavernUi: { registerGameModeView() {}, callHost() {} },
      React: {},
      gameModeName: "life-simulation",
    }),
    /DSH-provided React runtime/,
  );
});

test("Stage 1 view rejects unsupported GameMode identifiers", () => {
  assert.throws(
    () => registerOpeningSessionStage1View({
      tavernUi: { registerGameModeView() {}, callHost() {} },
      React: createFakeReact(),
      gameModeName: "Life Simulation",
    }),
    /exact registered GameMode name/,
  );
});
