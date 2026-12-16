import test from "node:test";
import assert from "node:assert/strict";

import {
  createOpeningSetupGate,
  openingSetupSettingsHandlerName,
} from "../src/services/opening-setup-gate.mjs";

const PLUGIN_NAME = "flyleaf-workbench";
const SETTINGS = openingSetupSettingsHandlerName(PLUGIN_NAME);
const STUDIO = PLUGIN_NAME + "/studio";
const RUNTIME = PLUGIN_NAME + "/scene-runtime";
const CARD_ID = "cards/session-isolation.json";
const GAME_A = "game-isolation-a";
const GAME_B = "game-isolation-b";

function createHarness() {
  let pluginData = null;
  const gameData = new Map();
  const handlers = new Map();
  const removedHandlers = new Set();
  const tavern = {
    async readPluginData() {
      return pluginData === null ? null : structuredClone(pluginData);
    },
    async updatePluginData(update) {
      pluginData = structuredClone(
        await update(pluginData === null ? null : structuredClone(pluginData)),
      );
      return pluginData;
    },
    async savePluginData({ data }) {
      pluginData = structuredClone(data);
    },
    async listCards() {
      return [{
        id: CARD_ID,
        name: "Session Isolation Card",
        fileName: "session-isolation.json",
        imageUrl: "",
      }];
    },
    async cardRevision() {
      return 1;
    },
    async readCardRaw() {
      return {
        raw: {
          data: {
            name: "Session Isolation Card",
            description: "用于验证同卡双 Session 隔离的测试卡。",
            tags: ["测试", "隔离"],
            first_mes: "清晨，北岸灯塔刚刚开门，阿甲在门口等待。",
            alternate_greetings: [
              "黄昏，南湾码头起了薄雾，阿乙站在栈桥边。",
            ],
            extensions: {},
          },
        },
      };
    },
    async getGameCardId({ gameId }) {
      return gameId === GAME_A || gameId === GAME_B ? CARD_ID : null;
    },
    async readGameData({ gameId }) {
      return gameData.has(gameId) ? structuredClone(gameData.get(gameId)) : null;
    },
    async saveGameData({ gameId, data }) {
      gameData.set(gameId, structuredClone(data));
    },
    async listWorldbooks() {
      return [];
    },
    async runTask({ prompt }) {
      const action = String(prompt || "").split("【玩家本次行动】\n")[1]?.trim()
        .split("\n")[0]
        ?.trim()
        || "继续";
      return { text: "续写：" + action };
    },
    handle(name, handler) {
      handlers.set(name, handler);
      return () => handlers.delete(name);
    },
    onGameRemoved(handler) {
      removedHandlers.add(handler);
      return () => removedHandlers.delete(handler);
    },
  };
  return {
    tavern,
    handlers,
    get pluginData() {
      return pluginData === null ? null : structuredClone(pluginData);
    },
    get gameData() {
      return gameData;
    },
    async emitGameRemoved(gameId) {
      for (const handler of removedHandlers) await handler({ gameId });
      await new Promise(resolve => setImmediate(resolve));
    },
  };
}

function sceneValues(values) {
  return {
    protagonist: {
      displayName: values.displayName,
      identity: values.identity,
    },
    scene: {
      location: values.location,
      time: values.time,
      situation: values.situation,
    },
    cast: {
      present: values.cast,
    },
    relationships: values.relationships,
  };
}

async function createSession({
  settings,
  gameId,
  openingIndex,
  values,
}) {
  await settings({
    op: "selectOpeningMode",
    gameId,
    mode: "scene",
  });
  const catalog = await settings({
    op: "analyzeOpening",
    gameId,
    selectedSourceIds: [],
  });
  const narratives = catalog.openingCatalog.presets.filter(
    preset => preset.kind === "narrative",
  );
  const selected = narratives[openingIndex];
  assert.ok(selected, "test card must expose at least two narrative openings");
  const analysis = await settings({
    op: "analyzeOpening",
    gameId,
    selectedSourceIds: [],
    selectedOpeningId: selected.presetId,
    selectedOpeningDigest: selected.contentDigest,
  });
  const source = analysis.openings.find(
    opening => opening.openingId === analysis.selectedOpening.presetId,
  );
  assert.ok(source);
  const selection = {
    selectedOpeningId: analysis.selectedOpening.presetId,
    selectedOpeningDigest: analysis.selectedOpening.contentDigest,
  };
  await settings({
    op: "saveSceneDraft",
    gameId,
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...selection,
    expectedRevision: null,
    values: sceneValues(values),
  });
  await settings({
    op: "saveOpeningDraft",
    gameId,
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...selection,
    expectedRevision: null,
    values: {
      mode: "card",
      sourceOpeningId: source.openingId,
      content: source.content,
    },
  });
  const beforeFreeze = await settings({
    op: "readOpeningReview",
    gameId,
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...selection,
  });
  assert.equal(beforeFreeze.openingReview.canFreeze, true);
  const frozen = await settings({
    op: "freezeOpeningSetup",
    gameId,
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...selection,
    expectedFrozenRevision: null,
  });
  assert.ok(frozen.frozenOpening);
  const handoff = await settings({
    op: "readOpeningHandoff",
    gameId,
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...selection,
  });
  assert.equal(handoff.status, "ready");
  assert.equal(handoff.adapter.adapterId, "flyleaf.scene-runtime");
  const consumed = await settings({
    op: "handoffOpeningSetup",
    gameId,
    analysisId: analysis.analysisId,
    selectedSourceIds: [],
    ...selection,
  });
  assert.equal(consumed.status, "consumed");
  assert.equal(consumed.receipt.engine.gameMode, "scene-runtime");
  return {
    analysis,
    frozenOpening: frozen.frozenOpening,
    receipt: consumed.receipt,
    selection,
  };
}

test("same-card sessions keep starting packages, runtime state and recovery isolated", async () => {
  const harness = createHarness();
  let gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: () => () => {},
  });
  let dispose = await gate.apply({});
  let settings = harness.handlers.get(SETTINGS);
  let studio = harness.handlers.get(STUDIO);
  let runtime = harness.handlers.get(RUNTIME);

  await settings({ op: "linkCard", cardId: CARD_ID });
  let studioState = await studio({ op: "generate", cardId: CARD_ID });
  studioState = await studio({
    op: "build",
    cardId: CARD_ID,
    expectedRevision: studioState.record.revision,
  });
  assert.equal(studioState.build.status, "succeeded");
  studioState = await studio({
    op: "publish",
    cardId: CARD_ID,
    expectedRevision: studioState.record.revision,
    buildId: studioState.build.buildId,
  });
  studioState = await studio({
    op: "select-binding",
    cardId: CARD_ID,
    expectedRevision: studioState.record.revision,
    releaseId: studioState.release.releaseId,
  });
  assert.equal(studioState.record.binding.status, "active");

  const sessionAValues = {
    displayName: "甲旅人",
    identity: "灯塔守望者",
    location: "北岸灯塔",
    time: "清晨",
    situation: "灯塔刚刚开门，潮声还没退远。",
    cast: ["阿甲"],
    relationships: [{ person: "阿甲", relation: "同行者" }],
  };
  const sessionBValues = {
    displayName: "乙旅人",
    identity: "码头信使",
    location: "南湾码头",
    time: "黄昏",
    situation: "薄雾漫过栈桥，远处传来汽笛声。",
    cast: ["阿乙"],
    relationships: [{ person: "阿乙", relation: "旧识" }],
  };

  const analysisBefore = await settings({
    op: "analyzeOpening",
    gameId: GAME_A,
    selectedSourceIds: [],
  });
  const firstOpening = analysisBefore.openingCatalog.presets.find(
    preset => preset.kind === "narrative",
  );
  const beforeSelection = await settings({
    op: "analyzeOpening",
    gameId: GAME_A,
    selectedSourceIds: [],
    selectedOpeningId: firstOpening.presetId,
    selectedOpeningDigest: firstOpening.contentDigest,
  });
  const oldFieldsBefore = JSON.stringify(beforeSelection.extraction.fields);

  const sessionA = await createSession({
    settings,
    gameId: GAME_A,
    openingIndex: 0,
    values: sessionAValues,
  });
  const sessionB = await createSession({
    settings,
    gameId: GAME_B,
    openingIndex: 1,
    values: sessionBValues,
  });

  assert.notEqual(sessionA.frozenOpening.snapshotDigest, sessionB.frozenOpening.snapshotDigest);
  assert.notEqual(sessionA.receipt.receiptId, sessionB.receipt.receiptId);

  let stateA = await runtime({ op: "sceneRuntime.read", gameId: GAME_A });
  let stateB = await runtime({ op: "sceneRuntime.read", gameId: GAME_B });
  assert.equal(stateA.available, true);
  assert.equal(stateB.available, true);
  assert.equal(stateA.session.scene.protagonist.displayName, "甲旅人");
  assert.equal(stateB.session.scene.protagonist.displayName, "乙旅人");
  assert.equal(stateA.session.scene.scene.location, "北岸灯塔");
  assert.equal(stateB.session.scene.scene.location, "南湾码头");
  assert.equal(stateA.session.scene.scene.time, "清晨");
  assert.equal(stateB.session.scene.scene.time, "黄昏");
  assert.deepEqual(stateA.session.scene.cast, ["阿甲"]);
  assert.deepEqual(stateB.session.scene.cast, ["阿乙"]);
  assert.equal(stateA.session.scene.relationships[0].relation, "同行者");
  assert.equal(stateB.session.scene.relationships[0].relation, "旧识");
  assert.notEqual(stateA.session.openingText, stateB.session.openingText);
  assert.notEqual(stateA.session.gameId, stateB.session.gameId);
  assert.notEqual(
    harness.gameData.get(GAME_A).programRuntime.programSession.sessionId,
    harness.gameData.get(GAME_B).programRuntime.programSession.sessionId,
  );
  assert.equal(JSON.stringify(stateA.session).includes("南湾码头"), false);
  assert.equal(JSON.stringify(stateB.session).includes("北岸灯塔"), false);
  assert.equal(stateA.session.variables.scene.turn, 0);
  assert.equal(stateB.session.variables.scene.turn, 0);

  const advancedA = await runtime({
    op: "sceneRuntime.advance",
    gameId: GAME_A,
    expectedRevision: stateA.session.revision,
    action: "走出灯塔看看海面",
  });
  assert.equal(advancedA.session.revision, 2);
  assert.equal(advancedA.session.variables.scene.turn, 1);
  assert.equal(advancedA.session.turns[0].action, "走出灯塔看看海面");
  assert.equal(advancedA.session.turns[0].narrative, "续写：走出灯塔看看海面");
  assert.equal(advancedA.session.scene.scene.location, "北岸灯塔");

  stateB = await runtime({ op: "sceneRuntime.read", gameId: GAME_B });
  assert.equal(stateB.session.revision, 1);
  assert.equal(stateB.session.variables.scene.turn, 0);
  assert.equal(stateB.session.turns.length, 0);
  assert.equal(stateB.session.scene.scene.location, "南湾码头");

  const advancedB = await runtime({
    op: "sceneRuntime.advance",
    gameId: GAME_B,
    expectedRevision: stateB.session.revision,
    action: "沿着栈桥往前走",
  });
  assert.equal(advancedB.session.revision, 2);
  assert.equal(advancedB.session.variables.scene.turn, 1);
  assert.equal(advancedB.session.turns[0].narrative, "续写：沿着栈桥往前走");
  stateA = await runtime({ op: "sceneRuntime.read", gameId: GAME_A });
  assert.equal(stateA.session.revision, 2);
  assert.equal(stateA.session.variables.scene.turn, 1);
  assert.equal(stateA.session.turns[0].action, "走出灯塔看看海面");
  assert.equal(stateA.session.scene.scene.location, "北岸灯塔");

  assert.equal(
    harness.gameData.get(GAME_A).frozenOpening.snapshotDigest,
    sessionA.frozenOpening.snapshotDigest,
  );
  assert.equal(
    harness.gameData.get(GAME_B).frozenOpening.snapshotDigest,
    sessionB.frozenOpening.snapshotDigest,
  );
  assert.equal(
    JSON.stringify(harness.gameData.get(GAME_A)).includes("南湾码头"),
    false,
  );
  assert.equal(
    JSON.stringify(harness.gameData.get(GAME_B)).includes("北岸灯塔"),
    false,
  );
  assert.equal(
    JSON.stringify(harness.pluginData).includes("北岸灯塔"),
    false,
  );
  assert.equal(
    JSON.stringify(harness.pluginData).includes("南湾码头"),
    false,
  );

  await dispose();
  gate = createOpeningSetupGate({
    tavern: harness.tavern,
    pluginName: PLUGIN_NAME,
    startFeature: () => () => {},
  });
  dispose = await gate.apply({});
  settings = harness.handlers.get(SETTINGS);
  studio = harness.handlers.get(STUDIO);
  runtime = harness.handlers.get(RUNTIME);
  stateA = await runtime({ op: "sceneRuntime.read", gameId: GAME_A });
  stateB = await runtime({ op: "sceneRuntime.read", gameId: GAME_B });
  assert.equal(stateA.session.revision, 2);
  assert.equal(stateA.session.variables.scene.turn, 1);
  assert.equal(stateA.session.scene.scene.location, "北岸灯塔");
  assert.equal(stateA.session.turns[0].action, "走出灯塔看看海面");
  assert.equal(stateB.session.revision, 2);
  assert.equal(stateB.session.variables.scene.turn, 1);
  assert.equal(stateB.session.scene.scene.location, "南湾码头");
  assert.equal(stateB.session.turns[0].action, "沿着栈桥往前走");

  const after = await settings({
    op: "analyzeOpening",
    gameId: GAME_A,
    selectedSourceIds: [],
    selectedOpeningId: sessionA.selection.selectedOpeningId,
    selectedOpeningDigest: sessionA.selection.selectedOpeningDigest,
  });
  assert.equal(JSON.stringify(after.extraction.fields), oldFieldsBefore);

  await dispose();
});
