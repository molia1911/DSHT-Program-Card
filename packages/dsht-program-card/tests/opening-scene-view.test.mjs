import test from "node:test";
import assert from "node:assert/strict";

import { createOpeningScenePage } from "../src/client/opening-scene-view.mjs";

function fakeReact() {
  const components = new WeakMap();
  return {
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
      let runtime = components.get(component);
      if (!runtime) {
        runtime = {
          states: [],
          deps: [],
          cleanups: [],
          effectQueue: [],
          cursor: 0,
          pending: true,
        };
        components.set(component, runtime);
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

function analysisResult() {
  return {
    schemaVersion: 1,
    analysisId: "analysis:1",
    gameId: "game-1",
    card: {
      cardId: "cards/a",
      name: "测试卡",
      revision: 2,
      tags: ["现代"],
    },
    styleProfile: {
      worldBases: [{
        id: "realistic",
        label: "现实 / 当代",
        confidence: 0.7,
      }],
      summary: "检测到现实/当代的生活流气质。",
    },
    sourceScope: {
      selectedSources: [{
        sourceId: "source:a",
        kind: "card",
        name: "当前卡世界书",
        entryCount: 3,
      }],
      selectedEntries: [{
        sourceId: "source:a",
        entryId: "entry:1",
        title: "地点·旅店",
      }],
    },
    slotCandidates: [{
      slotId: "scene.location",
      valueSummary: "地点·旅店",
    }],
    capabilityHypothesis: {
      engine: {
        extensionVariables: "unsupported",
      },
    },
  };
}

function draftResult(values, revision = 1, staleReason = null) {
  return {
    schemaVersion: 1,
    gameId: "game-1",
    analysisId: "analysis:1",
    sourceDigest: "sha256:" + "a".repeat(64),
    card: {
      cardId: "cards/a",
      name: "测试卡",
      revision: 2,
    },
    selectedSources: [{
      sourceId: "source:a",
      name: "当前卡世界书",
      entryCount: 3,
    }],
    slotCandidates: analysisResult().slotCandidates,
    capabilityHypothesis: analysisResult().capabilityHypothesis,
    staleReason,
    draft: revision === null
      ? null
      : {
          draftId: "scene-draft:test",
          revision,
          values,
        },
  };
}

function createHarness({ readDraft = null, staleReason = null } = {}) {
  const calls = [];
  const React = fakeReact();
  const tavernUi = {
    async callHost(name, args) {
      calls.push({ name, args });
      if (args.op === "readSceneDraft") {
        return draftResult(readDraft?.values || emptyValues(), readDraft?.revision ?? null, staleReason);
      }
      if (args.op === "saveSceneDraft") {
        return draftResult(args.values, (args.expectedRevision ?? 0) + 1);
      }
      throw new Error("unexpected host call");
    },
  };
  const OpeningScenePage = createOpeningScenePage({
    React,
    h: React.createElement,
    tavernUi,
    handlerName: "dsht-program-card/opening-settings",
    gameId: "game-1",
  });
  return { React, OpeningScenePage, calls, tavernUi };
}

function emptyValues() {
  return {
    protagonist: {
      displayName: "",
      identity: "",
    },
    scene: {
      location: "",
      time: "",
      situation: "",
    },
    cast: {
      present: [],
    },
    relationships: [],
  };
}

test("Page 3 edits and saves the minimal scene draft without an opening editor", async () => {
  const harness = createHarness();
  let page = await harness.React.render(harness.OpeningScenePage, {
    analysis: analysisResult(),
    close() {},
    back() {},
  });

  assert.ok(findElement(page, node =>
    node.type === "h2" && node.children?.[0] === "场景与情境"));
  assert.equal(harness.calls[0].args.op, "readSceneDraft");
  assert.equal(harness.calls[0].args.analysisId, "analysis:1");
  assert.deepEqual(harness.calls[0].args.selectedSourceIds, ["source:a"]);
  assert.equal(findElement(page, node =>
    node.type === "textarea"
    && node.props?.id === "scene-situation").props.value, "");

  async function change(predicate, value) {
    const element = findElement(page, predicate);
    assert.ok(element);
    element.props.onChange({ target: { value } });
    page = await harness.React.render(harness.OpeningScenePage, {
      analysis: analysisResult(),
      close() {},
      back() {},
    });
  }

  await change(node => node.type === "input" && node.props?.id === "scene-display-name", "林");
  await change(node => node.type === "input" && node.props?.id === "scene-location", "海边旅店");
  await change(
    node => node.type === "textarea" && node.props?.id === "scene-situation",
    "旅店刚刚开门。",
  );
  await change(
    node => node.type === "textarea" && node.props?.id === "scene-present",
    "店主\n旅人",
  );

  const addRelationship = findElement(page, node =>
    node.type === "button"
    && node.children?.[0] === "+ 添加一条关系");
  assert.ok(addRelationship);
  addRelationship.props.onClick();
  page = await harness.React.render(harness.OpeningScenePage, {
    analysis: analysisResult(),
    close() {},
    back() {},
  });
  await change(
    node => node.type === "input" && node.props?.["aria-label"] === "关系人物 1",
    "店主",
  );
  await change(
    node => node.type === "input" && node.props?.["aria-label"] === "关系说明 1",
    "初次见面",
  );

  const save = findElement(page, node =>
    node.type === "button" && node.children?.[0] === "保存场景草稿");
  assert.equal(save.props.disabled, false);
  await save.props.onClick();
  page = await harness.React.render(harness.OpeningScenePage, {
    analysis: analysisResult(),
    close() {},
    back() {},
  });

  const saveCall = harness.calls.find(call => call.args.op === "saveSceneDraft");
  assert.ok(saveCall);
  assert.equal(saveCall.args.analysisId, "analysis:1");
  assert.equal(saveCall.args.expectedRevision, null);
  assert.deepEqual(saveCall.args.values, {
    protagonist: {
      displayName: "林",
      identity: "",
    },
    scene: {
      location: "海边旅店",
      time: "",
      situation: "旅店刚刚开门。",
    },
    cast: {
      present: ["店主", "旅人"],
    },
    relationships: [{
      person: "店主",
      relation: "初次见面",
    }],
  });
  assert.ok(findElement(page, node =>
    node.type === "p"
    && node.children?.[0] === "场景草稿已保存为 revision 1。"));
  const next = findElement(page, node =>
    node.type === "button"
    && node.children?.[0] === "下一阶段：开场白（待接通）");
  assert.equal(next.props.disabled, true);
  assert.equal(findElement(page, node =>
    node.type === "textarea"
    && node.props?.id === "opening-text"), null);
});

test("Page 3 restores an existing draft and warns when its analysis is stale", async () => {
  const values = emptyValues();
  values.protagonist.displayName = "旧称呼";
  values.scene.location = "旧地点";
  values.scene.situation = "旧情境";
  const harness = createHarness({
    readDraft: { revision: 4, values },
    staleReason: "人物卡 revision 已变化，旧草稿需要重新核对。",
  });
  const page = await harness.React.render(harness.OpeningScenePage, {
    analysis: analysisResult(),
    close() {},
    back() {},
  });

  assert.equal(findElement(page, node =>
    node.type === "input"
    && node.props?.id === "scene-display-name").props.value, "旧称呼");
  assert.ok(findElement(page, node =>
    typeof node.children?.[0] === "string"
    && node.children[0].includes("人物卡 revision 已变化")));
  assert.ok(findElement(page, node =>
    node.type === "main"
    && node.props?.["data-scene-draft-revision"] === "4"));
});
