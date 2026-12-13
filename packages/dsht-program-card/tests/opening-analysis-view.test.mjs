import test from "node:test";
import assert from "node:assert/strict";

import {
  registerOpeningAnalysisOverlay,
} from "../src/client/opening-analysis-view.mjs";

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
      for (let renderCount = 0; runtime.pending && renderCount < 10; renderCount += 1) {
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

function findAllElements(node, predicate, result = []) {
  if (Array.isArray(node)) {
    for (const child of node) findAllElements(child, predicate, result);
    return result;
  }
  if (!node || typeof node !== "object") return result;
  if (predicate(node)) result.push(node);
  for (const child of node.children || []) {
    findAllElements(child, predicate, result);
  }
  return result;
}

function openingPreset(overrides = {}) {
  return {
    presetId: "preset-narrative",
    label: "雨夜初遇",
    preview: "雨夜，你走进旧巷尽头的旅店。",
    kind: "narrative",
    impactLevel: "A",
    newGameEligibility: "eligible",
    requiresUserReview: false,
    confidence: 0.82,
    reasonCodes: ["OPENING_KIND_NARRATIVE"],
    initialBindings: {
      protagonist: {
        identity: "旅店老板",
        age: 25,
      },
      scene: {
        location: "旧巷旅店",
        time: "雨夜",
      },
      cast: ["旧友"],
      relationships: [],
      confidence: 0.68,
    },
    stateSeed: {
      kind: "initvar",
      status: "explicit",
      confidence: 0.9,
      values: {
        "世界.时间": "2027-09-01",
      },
      valueCount: 1,
      rawDigest: "sha256:" + "b".repeat(64),
      diagnostics: [],
    },
    worldbookRefs: [{
      sourceId: "source:a",
      entryId: "entry:1",
      title: "地点·旧巷旅店",
      enabled: true,
      matchedKeys: ["旧巷", "旅店"],
      constant: false,
    }],
    dependencyChecks: [],
    implicitRequirements: {
      protagonistAgeHints: [25],
      relationshipStageHints: ["重逢"],
      priorStoryRisk: "none",
    },
    ...overrides,
  };
}

function analysisResult({ selectedSourceIds = ["source:a"] } = {}) {
  const source = {
    sourceId: "source:a",
    kind: "card",
    path: "cards/a",
    name: "当前卡世界书",
    globalEnabled: false,
    currentCardEmbedded: true,
    entryCount: 13,
    updatedAt: 1,
  };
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
    openings: [{
      openingId: "opening-1",
      source: "first_mes",
      index: 0,
      label: "卡内主开场",
      preview: "清晨，旅店刚开门。",
      digest: "sha256:opening",
    }],
    openingCatalog: {
      schemaVersion: 1,
      catalogId: "opening-catalog:1",
      cardId: "cards/a",
      cardRevision: 2,
      ruleVersion: "opening-preset-rules-v1",
      presetCount: 3,
      sourceCount: 3,
      truncated: false,
      presets: [
        openingPreset(),
        openingPreset({
          presetId: "preset-interview",
          label: "开始前确认角色",
          preview: "请选择你的身份，并填写年龄、偏好和排除项。",
          kind: "interview",
          impactLevel: "B",
          newGameEligibility: "review",
          requiresUserReview: true,
          confidence: 0.8,
          reasonCodes: [
            "OPENING_KIND_INTERVIEW",
            "OPENING_NEW_GAME_REQUIRES_REVIEW",
          ],
          stateSeed: {
            kind: "none",
            status: "absent",
            confidence: 0,
            values: {},
            valueCount: 0,
            rawDigest: null,
            diagnostics: [],
          },
          worldbookRefs: [],
        }),
        openingPreset({
          presetId: "preset-midstory",
          label: "多年以后",
          preview: "多年后，你再次回到旧巷，旅店已经换了主人。",
          kind: "midstory",
          impactLevel: "D",
          newGameEligibility: "review",
          requiresUserReview: true,
          confidence: 0.68,
          reasonCodes: [
            "OPENING_KIND_MIDSTORY",
            "OPENING_STRONG_PRIOR_STORY_SIGNAL",
            "OPENING_IMPACT_D_MIDSTORY",
          ],
          implicitRequirements: {
            protagonistAgeHints: [35],
            relationshipStageHints: ["重新相遇"],
            priorStoryRisk: "strong",
          },
        }),
      ],
      diagnostics: [],
      digest: "sha256:" + "d".repeat(64),
    },
    styleProfile: {
      worldBases: [{
        id: "realistic",
        label: "现实 / 当代",
        confidence: 0.72,
        reason: "根据有限证据推断",
        matched: ["旅店", "小镇"],
        evidence: [{
          sourceId: "source:a",
          sourceName: "当前卡世界书",
          entryId: "entry:1",
          title: "地点·旅店",
          excerpt: "海边旅店位于当代小镇。",
          matched: ["旅店"],
        }],
      }],
      traits: [{
        id: "scarce-resources",
        label: "资源稀缺",
        confidence: 0.35,
        matched: ["库存"],
      }],
      tone: [{
        id: "slice-of-life",
        label: "生活流",
        confidence: 0.4,
        matched: ["日常"],
      }],
      playFocus: [{
        id: "management",
        label: "经营 / 管理",
        confidence: 0.4,
        matched: ["经营"],
      }],
      summary: "检测到现实/当代的生活流气质。",
      evidenceRefs: [],
      confidence: 0.72,
    },
    sourceScope: {
      availableSources: [source],
      selectedSources: selectedSourceIds.length ? [source] : [],
      selectedEntries: [{
        sourceId: "source:a",
        sourceName: "当前卡世界书",
        entryId: "entry:1",
        title: "地点·旅店",
        digest: "sha256:entry",
        excerpt: "海边旅店位于当代小镇。",
        matched: ["旅店", "小镇"],
      }],
      coverage: selectedSourceIds.length ? "enough" : "partial",
      scopeReason: "仅读取当前卡相关来源。",
    },
    capabilityHypothesis: {
      engine: {
        targetKind: "narrative-only",
        initialization: "unsupported",
        extensionVariables: "unsupported",
        reason: "普通叙事卡",
      },
      scene: {
        status: "available",
        supportedSlots: ["protagonist.displayName"],
        reason: "可使用场景开局",
      },
      sandbox: {
        status: "unsupported",
        supportedSlots: [],
        reason: "没有程序式状态入口",
      },
    },
    slotCandidates: [{
      slotId: "scene.location",
      group: "scene",
      label: "开场地点",
      valueSummary: "地点·旅店",
      valueOrigin: "worldbook",
      evidenceRefs: [],
      confidence: 0.55,
      requirement: "required",
      status: "ready",
    }],
    diagnostics: [{
      code: "OPENING_ANALYSIS_STYLE_UNCERTAIN",
      level: "info",
      message: "世界风格是提示，不是准入条件。",
    }],
    readPolicy: {
      sourceLimit: 6,
      defaultReadSourceLimit: 4,
      entriesPerSourceLimit: 120,
      selectedEntryLimit: 8,
      persisted: false,
    },
  };
}

function createHarness() {
  const calls = [];
  const React = fakeReact();
  let descriptor;
  let closed = 0;
  let onClosed = 0;
  const tavernUi = {
    async callHost(name, args) {
      calls.push({ name, args });
      if (args.op === "analyzeOpening") {
        return analysisResult({
          selectedSourceIds: args.selectedSourceIds,
        });
      }
      if (args.op === "readSceneDraft") {
        const analysis = analysisResult({
          selectedSourceIds: args.selectedSourceIds,
        });
        return {
          schemaVersion: 1,
          gameId: args.gameId,
          analysisId: analysis.analysisId,
          sourceDigest: "sha256:" + "a".repeat(64),
          card: analysis.card,
          selectedSources: analysis.sourceScope.selectedSources,
          slotCandidates: analysis.slotCandidates,
          capabilityHypothesis: analysis.capabilityHypothesis,
          staleReason: null,
          draft: null,
        };
      }
      throw new Error("unexpected host call");
    },
    openOverlay(value) {
      descriptor = value;
      return {
        close() {
          closed += 1;
          descriptor.onClose?.();
        },
      };
    },
  };
  const dispose = registerOpeningAnalysisOverlay({
    tavernUi,
    React,
    pluginName: "dsht-program-card",
    gameId: "game-1",
    onClose() {
      onClosed += 1;
    },
  });
  return {
    calls,
    React,
    dispose,
    get descriptor() { return descriptor; },
    get closed() { return closed; },
    get onClosed() { return onClosed; },
  };
}

test("Page 2 overlay loads a bounded analysis and shows style before sources", async () => {
  const harness = createHarness();
  assert.equal(harness.descriptor.gameId, "game-1");
  const element = harness.descriptor.render({ close() {} });
  const page = await harness.React.render(element.type, element.props);

  assert.ok(findElement(page, node =>
    node.type === "h2"
    && node.children?.[0] === "已检测到的世界风格"));
  assert.ok(findElement(page, node =>
    node.type === "h2"
    && node.children?.[0] === "本次开局使用的资料范围"));
  assert.ok(findElement(page, node =>
    typeof node.children?.[0] === "string"
    && node.children[0].includes("现实 / 当代")));
  assert.equal(harness.calls[0].name, "dsht-program-card/opening-settings");
  assert.equal(harness.calls[0].args.op, "analyzeOpening");
  assert.equal("selectedSourceIds" in harness.calls[0].args, false);
});

test("Page 2 shows a compact opening catalog with a separate detail pane", async () => {
  const harness = createHarness();
  const element = harness.descriptor.render({ close() {} });
  const page = await harness.React.render(element.type, element.props);
  const rows = findAllElements(page, node =>
    typeof node.props?.["data-opening-id"] === "string");
  const detail = findElement(page, node =>
    node.props?.["data-opening-detail"] === "preset-narrative");

  assert.ok(findElement(page, node =>
    node.type === "h2"
    && node.children?.[0] === "作者开场预检"));
  assert.equal(rows.length, 3);
  assert.equal(rows[0].props["aria-pressed"], "true");
  assert.ok(detail);
  assert.ok(findElement(detail, node =>
    node.type === "dd"
    && node.children?.[0] === "旧巷旅店"));
  assert.ok(findElement(detail, node =>
    typeof node.children?.[0] === "string"
    && node.children[0].includes("STATE SEED")));
  assert.equal(harness.calls.length, 1);
});

test("opening search and review filters narrow the catalog without selecting a preset", async () => {
  const harness = createHarness();
  let element = harness.descriptor.render({ close() {} });
  let page = await harness.React.render(element.type, element.props);
  const search = findElement(page, node =>
    node.type === "input"
    && node.props?.["aria-label"] === "搜索开场");
  search.props.onChange({ target: { value: "多年" } });
  element = harness.descriptor.render({ close() {} });
  page = await harness.React.render(element.type, element.props);

  let count = findElement(page, node =>
    typeof node.props?.["data-filtered-opening-count"] === "string");
  assert.ok(count.children[0].includes("1 / 3"));
  assert.equal(findAllElements(page, node =>
    typeof node.props?.["data-opening-id"] === "string").length, 1);

  const clearSearch = findElement(page, node =>
    node.type === "input"
    && node.props?.["aria-label"] === "搜索开场");
  clearSearch.props.onChange({ target: { value: "" } });
  element = harness.descriptor.render({ close() {} });
  page = await harness.React.render(element.type, element.props);
  const reviewFilter = findElement(page, node =>
    node.type === "button"
    && typeof node.children?.[0] === "string"
    && node.children[0].startsWith("需复查"));
  reviewFilter.props.onClick();
  element = harness.descriptor.render({ close() {} });
  page = await harness.React.render(element.type, element.props);

  count = findElement(page, node =>
    typeof node.props?.["data-filtered-opening-count"] === "string");
  assert.ok(count.children[0].includes("2 / 3"));
  assert.equal(harness.calls.length, 1);
});

test("clicking an opening row changes only the Page 2 detail pane", async () => {
  const harness = createHarness();
  let element = harness.descriptor.render({ close() {} });
  let page = await harness.React.render(element.type, element.props);
  const interviewRow = findElement(page, node =>
    node.props?.["data-opening-id"] === "preset-interview");
  interviewRow.props.onClick();
  element = harness.descriptor.render({ close() {} });
  page = await harness.React.render(element.type, element.props);

  assert.ok(findElement(page, node =>
    node.props?.["data-opening-detail"] === "preset-interview"));
  const selected = findElement(page, node =>
    node.props?.["data-opening-id"] === "preset-interview");
  assert.equal(selected.props["aria-pressed"], "true");
  assert.equal(harness.calls.length, 1);
});

test("Page 2 lets the player narrow sources and re-run server-side analysis", async () => {
  const harness = createHarness();
  let element = harness.descriptor.render({ close() {} });
  let page = await harness.React.render(element.type, element.props);
  const sourceToggle = findElement(page, node =>
    node.type === "input"
    && node.props?.["aria-label"] === "检测来源 当前卡世界书");
  assert.equal(sourceToggle.props.checked, true);
  await sourceToggle.props.onChange();
  element = harness.descriptor.render({ close() {} });
  page = await harness.React.render(element.type, element.props);
  const afterToggle = findElement(page, node =>
    node.type === "input"
    && node.props?.["aria-label"] === "检测来源 当前卡世界书");
  assert.equal(afterToggle.props.checked, false);
  const rerun = findElement(page, node =>
    node.type === "button"
    && node.children?.[0] === "按所选来源重新检测");
  assert.equal(rerun.props.disabled, false);
  await rerun.props.onClick();

  assert.equal(harness.calls.length, 2);
  assert.deepEqual(harness.calls[1].args.selectedSourceIds, []);
});

test("Page 2 continues into the Page 3 scene draft inside the same overlay", async () => {
  const harness = createHarness();
  let element = harness.descriptor.render({ close() {} });
  let page = await harness.React.render(element.type, element.props);
  const continueButton = findElement(page, node =>
    node.type === "button"
    && node.children?.[0] === "继续配置场景起始包");
  assert.equal(continueButton.props.disabled, false);
  continueButton.props.onClick();
  element = harness.descriptor.render({ close() {} });
  page = await harness.React.render(element.type, element.props);
  const sceneElement = findElement(page, node =>
    typeof node.type === "function"
    && node.props?.analysis?.analysisId === "analysis:1");
  assert.ok(sceneElement);
  page = await harness.React.render(sceneElement.type, sceneElement.props);

  assert.ok(findElement(page, node =>
    node.type === "span"
    && node.children?.[0] === "阶段 3 · 场景起始包"));
  assert.ok(findElement(page, node =>
    node.type === "h2"
    && node.children?.[0] === "场景与情境"));
  const readCall = harness.calls.find(call => call.args.op === "readSceneDraft");
  assert.ok(readCall);
  assert.equal(readCall.args.gameId, "game-1");
  assert.equal(readCall.args.analysisId, "analysis:1");
  assert.equal(harness.closed, 0);
});

test("closing the overlay releases its Page 2 registration", async () => {
  const harness = createHarness();
  harness.dispose();

  assert.equal(harness.closed, 1);
  assert.equal(harness.onClosed, 0);
});
