import test from "node:test";
import assert from "node:assert/strict";

import {
  ORDINARY_LIFE_WORLD_PRESETS,
  renderOrdinaryLifeDraftWorkspace,
  renderOrdinaryLifePlayableView,
} from "../client/ordinary-life-profile-view.mjs";

function createFakeReact() {
  return {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(initial) {
      return [
        typeof initial === "function" ? initial() : initial,
        () => {},
      ];
    },
  };
}

function walk(node, visit) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  visit(node);
  for (const child of node.children || []) walk(child, visit);
}

function buttonByText(tree, text) {
  let found;
  walk(tree, node => {
    let textContent = "";
    walk(node, child => {
      for (const value of child.children || []) {
        if (typeof value === "string") textContent += value;
      }
    });
    if (!found
      && node.type === "button"
      && textContent.includes(text)) {
      found = node;
    }
  });
  return found;
}

function hasClass(tree, className) {
  let found = false;
  walk(tree, node => {
    if (String(node.props?.className || "").split(/\s+/).includes(className)) {
      found = true;
    }
  });
  return found;
}

function createReactWithStep(step) {
  let index = 0;
  return {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(initial) {
      const call = index++;
      const current = call === 1
        ? step
        : (typeof initial === "function" ? initial() : initial);
      return [current, () => {}];
    },
  };
}

test("ordinary-life workspace follows the V2.1 rail, progressive disclosure and live summary", () => {
  const common = {
    state: {
      openingSession: {
        status: "editing",
        profileRef: { id: "ordinary-life", version: "1.0.0" },
      },
    },
    draft: null,
    busy: false,
    draftIdFactory: () => "draft-new-001",
    async saveDraft() {},
    async startInitialization() {},
  };
  const characterTree = renderOrdinaryLifeDraftWorkspace({
    ...common,
    React: createReactWithStep(0),
  });
  const livingTree = renderOrdinaryLifeDraftWorkspace({
    ...common,
    React: createReactWithStep(2),
  });

  assert.equal(hasClass(characterTree, "flyleaf-workspace__rail"), true);
  assert.equal(hasClass(characterTree, "flyleaf-workspace__presets"), true);
  assert.equal(hasClass(characterTree, "flyleaf-workspace__preview"), true);
  assert.equal(hasClass(livingTree, "flyleaf-workspace__advanced"), true);
  assert.equal(ORDINARY_LIFE_WORLD_PRESETS.city.values.home, "城市公寓");
  assert.equal(ORDINARY_LIFE_WORLD_PRESETS.campus.values.dailyWage, "15");
});

test("ordinary-life Draft workspace saves the exact three modules and two entities", async () => {
  let saved;
  const tree = renderOrdinaryLifeDraftWorkspace({
    React: createFakeReact(),
    state: {
      openingSession: {
        status: "editing",
        profileRef: { id: "ordinary-life", version: "1.0.0" },
      },
    },
    draft: {
      draftId: "draft-view-001",
      modules: {
        "character-identity": {
          displayName: "林岚",
          occupation: "书店店员",
        },
        "key-relationship": {
          displayName: "周宁",
          relationship: "多年朋友",
          initialCloseness: 56,
          initialStrain: 3,
        },
        "living-situation": {
          home: "旧城区合租房",
          startingMoney: 80,
          startingEnergy: 6,
          dailyWage: 40,
          dailyCost: 25,
        },
      },
    },
    busy: false,
    draftIdFactory: () => "draft-view-001",
    async saveDraft(draft) {
      saved = draft;
    },
    async startInitialization() {},
  });
  const button = buttonByText(tree, "保存修改");
  assert.ok(button);
  await button.props.onClick();
  assert.equal(saved.draftId, "draft-view-001");
  assert.deepEqual(saved.enabledModules, [
    "character-identity",
    "key-relationship",
    "living-situation",
  ]);
  assert.deepEqual(
    saved.entities.instantiate.map(entity => entity.localId),
    ["player-character", "key-relationship"],
  );
});

test("ordinary-life review saves defaults before starting", async () => {
  let started = 0;
  let saved;
  const tree = renderOrdinaryLifeDraftWorkspace({
    React: createReactWithStep(3),
    state: {
      openingSession: {
        status: "editing",
        profileRef: { id: "ordinary-life", version: "1.0.0" },
      },
    },
    draft: {
      draftId: "draft-view-001",
      modules: {},
    },
    busy: false,
    draftIdFactory: () => "unused",
    async saveDraft(draft) {
      saved = draft;
    },
    async startInitialization() {
      started += 1;
    },
  });
  const button = buttonByText(tree, "保存并开始");
  assert.ok(button);
  await button.props.onClick();
  assert.equal(started, 1);
  assert.equal(saved.modules["character-identity"].displayName, "你");
  assert.equal(saved.modules["key-relationship"].displayName, "重要的人");
});

test("ordinary-life playable view sends only the fixed action envelope", async () => {
  const calls = [];
  const tree = renderOrdinaryLifePlayableView({
    React: createFakeReact(),
    gameId: "game-001",
    busy: false,
    async advance(input) {
      calls.push(input);
      return true;
    },
    data: {
      scene: {
        day: 1,
        slotLabel: "上午",
        location: "旧城区合租房",
        player: {
          displayName: "林岚",
          occupation: "书店店员",
        },
      },
      resources: {
        energy: 6,
        maxEnergy: 10,
        money: 80,
        debt: 0,
        dailyWage: 40,
        dailyCost: 25,
      },
      relationship: {
        displayName: "周宁",
        label: "多年朋友",
        closeness: 56,
        strain: 3,
      },
      actions: [
        { id: "work", label: "去工作", enabled: true, reason: null },
        { id: "rest", label: "休息", enabled: true, reason: null },
        { id: "connect", label: "联系重要的人", enabled: true, reason: null },
      ],
      lastEvent: null,
    },
  });
  const button = buttonByText(tree, "去工作");
  assert.ok(button);
  await button.props.onClick();
  assert.deepEqual(calls, [{
    kind: "ordinary-life-action",
    schemaVersion: 1,
    action: "work",
  }]);
});
