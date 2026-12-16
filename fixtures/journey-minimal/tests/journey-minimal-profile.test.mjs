import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  buildJourneyAcceptancePackage,
} from "../build-install-package.mjs";
import {
  buildOpeningSessionBrowserClient,
} from "../../../packages/flyleaf-workbench/build-client.mjs";
import definition, {
  FIXTURE_GAME_MODE_NAME,
  FIXTURE_PROVIDER_KEY,
  createJourneyFixturePluginDefinition,
  createJourneyFixtureProfilePack,
  JOURNEY_MINIMAL_MODULE,
  JOURNEY_MINIMAL_PROFILE_REF,
  fixtureManifestSnapshot,
  fixtureProfileCatalogSnapshot,
} from "../index.mjs";
import {
  JOURNEY_MINIMAL_ENTITY_ID,
  JOURNEY_WORLDBOOK_TITLES,
  createJourneyMinimalProfileRegistration,
} from "../journey-minimal-profile.mjs";
import {
  isAdapterCapabilityManifestValid,
  isProfileCatalogValid,
} from "../../../packages/flyleaf-workbench/src/services/profile-compatibility-resolver.mjs";
import {
  createRuntimeProfilePackOptions,
} from "../../../packages/flyleaf-workbench/src/runtime-profile-pack.mjs";
import {
  createHostTargetCardContextReader,
} from "../../../packages/flyleaf-workbench/src/services/dsh-target-card-context.mjs";
import {
  createOpeningSetupCardReader,
} from "../../../packages/flyleaf-workbench/src/services/opening-setup-card-links.mjs";
import {
  renderTestProfilePlayableView,
  renderTestProfileDraftWorkspace,
} from "../journey-minimal-profile-view.mjs";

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

function createReactAtStep(step) {
  let stateCall = 0;
  return {
    ...createFakeReact(),
    useState(initial) {
      const value = stateCall++ === 0
        ? step
        : (typeof initial === "function" ? initial() : initial);
      return [value, () => {}];
    },
  };
}

function findElement(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (predicate(node)) return node;
  for (const child of node.children || []) {
    const found = findElement(child, predicate);
    if (found) return found;
  }
  return null;
}

test("journey fixture exposes a unique GameMode and explicit test Profile", () => {
  assert.equal(definition.name, "flyleaf-workbench");
  assert.deepEqual(definition.inject, ["tavern"]);
  assert.equal(typeof definition.apply, "function");
  assert.equal(FIXTURE_GAME_MODE_NAME, "journey-fixture");
  assert.equal(FIXTURE_PROVIDER_KEY, "flyleaf-workbench:journey-fixture");
  assert.deepEqual(JOURNEY_MINIMAL_PROFILE_REF, {
    id: "journey-minimal",
    version: "1.2.0",
  });
  assert.equal(fixtureProfileCatalogSnapshot.catalogId, "flyleaf.profile-catalog");
  assert.equal(fixtureManifestSnapshot.providerKey, FIXTURE_PROVIDER_KEY);
  assert.equal(isProfileCatalogValid(fixtureProfileCatalogSnapshot), true);
  assert.equal(isAdapterCapabilityManifestValid(fixtureManifestSnapshot), true);
  assert.deepEqual(
    fixtureProfileCatalogSnapshot.profiles.map(profile => ({
      id: profile.id,
      version: profile.version,
    })),
    [JOURNEY_MINIMAL_PROFILE_REF],
  );
});

test("journey fixture Profile Pack passes production install validation", () => {
  const pack = createJourneyFixtureProfilePack({
    packageName: "flyleaf-workbench",
    ctx: {
      tavern: {
        async getGameCardId() {
          return "cards/acceptance-card.json";
        },
        async cardRevision() {
          return 1;
        },
        async readCardRaw() {
          return { data: {} };
        },
      },
    },
  });
  const options = createRuntimeProfilePackOptions({
    packageName: "flyleaf-workbench",
    pack,
  });
  assert.equal(options.gameModeName, "journey-fixture");
  assert.equal(options.providerKey, "flyleaf-workbench:journey-fixture");
  assert.equal(typeof options.advancePlayableState, "function");
  assert.equal(typeof options.projectPlayableState, "function");
});

test("journey fixture package remains private and identifies its test runtime", async () => {
  const packageJson = JSON.parse(await readFile(
    new URL("../package.json", import.meta.url),
    "utf8",
  ));
  assert.equal(packageJson.name, "flyleaf-workbench-journey-fixture");
  assert.equal(packageJson.version, "0.0.0");
  assert.equal(packageJson.private, true);
  assert.equal(packageJson.dsh?.compatibility?.tavernApiVersion, 8);
});

test("journey fixture can construct independent definitions without sharing mutable data", () => {
  const first = createJourneyFixturePluginDefinition();
  const second = createJourneyFixturePluginDefinition();
  assert.notStrictEqual(first, second);
  assert.equal(first.name, second.name);
});

test("generated journey fixture client targets the exact fixture GameMode", async () => {
  const viewSource = await readFile(
    new URL("../journey-minimal-profile-view.mjs", import.meta.url),
    "utf8",
  );
  const source = await buildOpeningSessionBrowserClient({
    gameModeName: FIXTURE_GAME_MODE_NAME,
    moduleId: "flyleaf-workbench-journey-fixture",
    openingSetupEnabled: false,
    additionalClientSources: [viewSource],
    renderDraftWorkspaceName: "renderTestProfileDraftWorkspace",
    renderPlayableViewName: "renderTestProfilePlayableView",
  });
  assert.match(source, /id: "flyleaf-workbench-journey-fixture"/);
  assert.match(source, /name: "flyleaf-workbench"/);
  assert.match(source, /gameModeName: "journey-fixture"/);
  assert.match(source, /pluginName: "flyleaf-workbench"/);
  assert.match(source, /registerOpeningSessionStage1View/);
  assert.match(source, /registerOpeningSetupGateClient/);
  assert.match(source, /renderDraftWorkspace: renderTestProfileDraftWorkspace/);
  assert.match(source, /renderPlayableView: renderTestProfilePlayableView/);
  assert.match(source, /defaultEnabled: false/);
  assert.match(source, /id: panelId/);
  assert.match(source, /title: "通用开局"/);
  assert.doesNotMatch(source, /from "\.\.\//);
});

test("acceptance package is self-contained and loadable from an external directory", async (t) => {
  const output = await mkdtemp(path.join(os.tmpdir(), "flyleaf-workbench-3a-test-"));
  t.after(() => rm(output, { recursive: true, force: true }));
  const result = await buildJourneyAcceptancePackage({
    outputDirectory: output,
    force: true,
  });
  assert.equal(result.outputDirectory, output);
  assert.equal(result.packageName, "flyleaf-workbench");
  assert.equal(result.packageVersion, "0.0.0-test.1");
  assert.equal(result.providerKey, "flyleaf-workbench:journey-fixture");

  const packageJson = JSON.parse(await readFile(
    path.join(output, "package.json"),
    "utf8",
  ));
  assert.equal(packageJson.name, "flyleaf-workbench");
  assert.equal(packageJson.private, true);
  assert.deepEqual(packageJson.exports, {
    ".": "./index.mjs",
    "./client": "./client.js",
    "./package.json": "./package.json",
  });

  const indexSource = await readFile(path.join(output, "index.mjs"), "utf8");
  assert.match(indexSource, /from "\.\/src\/production-plugin\.mjs"/);
  assert.doesNotMatch(indexSource, /\.\.\/\.\.\/packages/);

  const profileSource = await readFile(
    path.join(output, "journey-minimal-profile.mjs"),
    "utf8",
  );
  assert.match(
    profileSource,
    /from "\.\/src\/services\/narrative-loop-contracts\.mjs"/,
  );
  assert.match(
    profileSource,
    /from "\.\/src\/services\/narrative-director\.mjs"/,
  );
  assert.doesNotMatch(profileSource, /\.\.\/\.\.\/packages/);

  const clientSource = await readFile(path.join(output, "client.js"), "utf8");
  assert.match(clientSource, /name: "flyleaf-workbench"/);
  assert.match(clientSource, /gameModeName: "journey-fixture"/);
  assert.match(clientSource, /defaultEnabled: true/);
  assert.doesNotMatch(clientSource, /renderOrdinaryLifeDraftWorkspace/);
  assert.doesNotMatch(
    clientSource,
    /flyleaf-wbmycri|stage5|fixture-owner|\{\{SECRET_/,
  );

  const generatedCard = JSON.parse(await readFile(
    path.join(output, "acceptance-card.json"),
    "utf8",
  ));
  assert.equal(generatedCard.spec, "chara_card_v3");
  assert.equal(generatedCard.spec_version, "3.0");
  assert.equal(generatedCard.data.name, "Flyleaf Acceptance Fixture Card");
  assert.equal(generatedCard.data.alternate_greetings.length, 1);
  assert.deepEqual(
    generatedCard.data.character_book.entries.map(entry => entry.comment),
    JOURNEY_WORLDBOOK_TITLES,
  );
  assert.deepEqual(
    generatedCard.data.extensions.flyleaf_workbench.runtime,
    {
      kind: "dsh-game-mode",
      providerKey: FIXTURE_PROVIDER_KEY,
      adapterContract: {
        id: "flyleaf.runtime-adapter",
        version: 1,
      },
    },
  );
  assert.equal(
    generatedCard.data.extensions.flyleaf_workbench.schemaVersion,
    1,
  );
  assert.equal(
    generatedCard.data.extensions.flyleaf_workbench.kind,
    "program-driven-card",
  );
  assert.deepEqual(
    generatedCard.data.extensions.flyleaf_workbench.profiles.map(profile => ({
      id: profile.id,
      version: profile.version,
    })),
    [JOURNEY_MINIMAL_PROFILE_REF],
  );

  const acceptanceTavern = {
    capabilities: { scriptLibrary: 1 },
    async getGameCardId() {
      return "cards/acceptance-card.json";
    },
    async listCards() {
      return [{
        id: "cards/acceptance-card.json",
        name: generatedCard.data.name,
      }];
    },
    async cardRevision() {
      return 1;
    },
    async readCardRaw() {
      return structuredClone(generatedCard);
    },
  };
  const targetContext = await createHostTargetCardContextReader({
    tavern: acceptanceTavern,
  })({ gameId: "game-acceptance-test" });
  assert.equal(targetContext.targetCard.name, "Flyleaf Acceptance Fixture Card");
  assert.deepEqual(
    targetContext.targetCard.identity.openingOptions.map(option => option.id),
    ["primary", "alternate-1"],
  );
  assert.deepEqual(
    targetContext.targetCard.identity.worldbookTitles,
    JOURNEY_WORLDBOOK_TITLES,
  );
  const [cardSummary] = await createOpeningSetupCardReader({
    tavern: acceptanceTavern,
  }).list();
  assert.equal(cardSummary.supported, true);
  assert.equal(cardSummary.openingSetupState, "unlinked");
  assert.notEqual(cardSummary.productVisible, false);

  const generated = await import(pathToFileURL(path.join(output, "index.mjs")).href);
  assert.equal(generated.default.name, "flyleaf-workbench");
  assert.equal(generated.default.inject.includes("tavern"), true);
});

test("acceptance package refuses to replace the repository or its ancestors", async () => {
  await assert.rejects(
    buildJourneyAcceptancePackage({
      outputDirectory: fileURLToPath(new URL("../../../", import.meta.url)),
      force: true,
    }),
    /dedicated directory outside the repository/,
  );
});

test("fixture card declaration binds only the journey Profile, module, Provider and adapter", async () => {
  const card = JSON.parse(await readFile(
    new URL("../card-declaration.json", import.meta.url),
    "utf8",
  ));
  const declaration = card.data.extensions.flyleaf_workbench;
  assert.equal(declaration.schemaVersion, 1);
  assert.equal(declaration.kind, "program-driven-card");
  assert.deepEqual(declaration.profiles, [{
    id: JOURNEY_MINIMAL_PROFILE_REF.id,
    version: JOURNEY_MINIMAL_PROFILE_REF.version,
    modules: [JOURNEY_MINIMAL_MODULE],
    initialization: {
      contractId: "flyleaf.opening-config",
      contractVersion: 1,
    },
  }]);
  assert.deepEqual(declaration.runtime, {
    kind: "dsh-game-mode",
    providerKey: FIXTURE_PROVIDER_KEY,
    adapterContract: {
      id: "flyleaf.runtime-adapter",
      version: 1,
    },
  });
});

test("journey-minimal test Profile builds and advances a small fixture-card state", async () => {
  const narrativeContext = {
    cardId: "cards/journey-isolated-test.json",
    cardRevision: 1,
    fingerprint: "sha256:" + "b".repeat(64),
    cardName: "Fixture Journey Card",
    openingId: "alternate-1",
    openingLabel: "Fixture Opening",
    opening: "Fixture opening narration.",
    description: "",
    personality: "Fixture personality",
    scenario: "Fixture scenario",
    worldbook: JOURNEY_WORLDBOOK_TITLES.map(title => ({
      title,
      content: title + ": fixture worldbook content.",
    })),
  };
  const registration = createJourneyMinimalProfileRegistration({
    clock: () => 200,
    async readNarrativeContext({
      gameId,
      expectedCardId,
      expectedCardRevision,
      entryTitles,
      openingId,
    }) {
      assert.equal(gameId, "game-journey-001");
      assert.equal(expectedCardId, "cards/journey-isolated-test.json");
      assert.equal(expectedCardRevision, 1);
      assert.deepEqual(entryTitles, JOURNEY_WORLDBOOK_TITLES);
      assert.equal(openingId, "alternate-1");
      return narrativeContext;
    },
  });
  const request = {
    openingSessionId: "os-journey-001",
    initializationRequestId: "init-journey-001",
    gameModeActionId: "action-journey-001",
    resolvedSnapshotId: "snapshot-journey-001",
    resolvedRevision: 1,
    draftId: "draft-journey-001",
    draftRevision: 1,
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "a".repeat(64),
  };
  const configuration = {
    openingSession: { openingSessionId: request.openingSessionId },
    profile: { ...JOURNEY_MINIMAL_PROFILE_REF },
    target: {
      cardId: "cards/journey-isolated-test.json",
      cardRevision: 1,
      runtime: {
        providerKey: FIXTURE_PROVIDER_KEY,
        gameModeVersion: 1,
        adapterContract: {
          id: "flyleaf.runtime-adapter",
          version: 1,
        },
      },
    },
    modules: {
      enabled: [JOURNEY_MINIMAL_MODULE],
      data: {
        [JOURNEY_MINIMAL_MODULE]: {
          openingId: "alternate-1",
          openingNote: "Fixture opening note.",
        },
      },
    },
    entities: {
      instantiate: [{
        localId: JOURNEY_MINIMAL_ENTITY_ID,
        kind: "person",
        schemaVersion: 1,
        data: { displayName: "你" },
      }],
      referenceOnly: [],
    },
    initialConditions: {
      openingPlan: {
        schemaVersion: 1,
        worldSourceId: "target-card",
        worldSourceLabel: "Fixture Journey Card · 当前卡世界",
        configurationDepth: "full",
        contentPreference: "adult",
        modules: ["identity", "relationship", "materials", "notes"],
        playerRole: "Fixture player role",
        companionRelationship: "Fixture relationship",
      },
    },
  };
  assert.deepEqual(await registration.validateConfiguration({ configuration }), []);
  const invalidOpeningPlan = structuredClone(configuration);
  invalidOpeningPlan.initialConditions.openingPlan.contentPreference = "unsafe";
  assert.deepEqual(
    await registration.validateConfiguration({ configuration: invalidOpeningPlan }),
    ["JOURNEY_MINIMAL_OPENING_PLAN_INVALID"],
  );
  const built = await registration.buildRuntimeState({
    gameId: "game-journey-001",
    currentState: {
      openingSessionId: request.openingSessionId,
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
    request,
    resolvedConfiguration: configuration,
    trustedTargetContext: {
      cardId: "cards/journey-isolated-test.json",
      cardRevision: 1,
      profileRef: { ...JOURNEY_MINIMAL_PROFILE_REF },
    },
  });
  assert.equal(built.state.lifecycle.phase, "playable");
  assert.equal(built.state.initializationReceipt.profile.id, JOURNEY_MINIMAL_PROFILE_REF.id);
  assert.deepEqual(built.state.runtime.journeyMinimal, {
    day: 1,
    stage: "原卡开场",
    place: "Fixture Journey Card",
    relationship: "未明",
    displayName: "你",
    openingNote: "Fixture opening note.",
    openingPlan: {
      schemaVersion: 1,
      worldSourceId: "target-card",
      worldSourceLabel: "Fixture Journey Card · 当前卡世界",
      configurationDepth: "full",
      contentPreference: "adult",
      modules: ["identity", "relationship", "materials", "notes"],
      playerRole: "Fixture player role",
      companionRelationship: "Fixture relationship",
    },
    narrativeContext,
    lastAction: null,
    lastNarration: "",
    step: 0,
    history: [{
      id: "opening:alternate-1",
      step: 0,
      kind: "opening",
      playerText: "",
      narration: "Fixture opening narration.",
      executed: [],
      rejected: [],
      usedAi: false,
    }],
    choices: [],
  });
  const {
    narrativeContext: ignoredNarrativeContext,
    ...publicJourney
  } = built.state.runtime.journeyMinimal;
  assert.deepEqual(ignoredNarrativeContext, narrativeContext);
  assert.deepEqual(
    registration.projectPlayableState({ state: built.state }),
    {
      journeyMinimal: {
        ...structuredClone(publicJourney),
        narrativeSources: [...JOURNEY_WORLDBOOK_TITLES],
        narrativeIdentity: {
          cardName: "Fixture Journey Card",
          openingLabel: "Fixture Opening",
          description: "",
          personality: "Fixture personality",
          scenario: "Fixture scenario",
        },
        programActions: [{
          id: "continue",
          label: "推进当前场景",
          outcome: "当前场景发生的行动推动剧情进入下一小段。",
        }, {
          id: "ask",
          label: "主动回应对方",
          outcome: "玩家主动回应对方，关系因此向前试探一步。",
        }, {
          id: "withdraw",
          label: "暂缓回应",
          outcome: "玩家暂时收回话题，为彼此留出一段安静的距离。",
        }],
      },
      entityCount: 1,
    },
  );
  assert.deepEqual(
    registration.readCommittedRuntimeEntityRegistry({ gameModeState: built.state }),
    {
      "journey.player": {
        kind: "person",
        localId: JOURNEY_MINIMAL_ENTITY_ID,
      },
    },
  );
  const advanced = await registration.advancePlayableState({
    state: built.state,
    input: {
      kind: "journey-minimal-action",
      action: "continue",
    },
    agent: async ({ id, system, prompt }) => {
      assert.equal(id, "journey-narrator");
      assert.match(system, /场景叙述者/);
      assert.match(system, /程序已经确定本次行动的状态变化/);
      assert.match(system, /目标卡正文与列出的世界书资料/);
      assert.match(prompt, /人物卡：Fixture Journey Card/);
      assert.match(prompt, /Fixture opening narration/);
      assert.match(prompt, /世界书「Fixture Rules」/);
      assert.match(prompt, /世界书「Fixture Companion」/);
      assert.match(prompt, /世界书「Fixture Story State」/);
      assert.match(prompt, /玩家选择：推进当前场景/);
      assert.match(prompt, /关系走向：未明/);
      assert.match(prompt, /世界来源：Fixture Journey Card · 当前卡世界/);
      assert.match(prompt, /玩家身份：Fixture player role/);
      assert.match(prompt, /与主要人物的关系：Fixture relationship/);
      assert.match(prompt, /内容偏好：成人扩展已启用/);
      return { text: "Fixture narration after continue." };
    },
  });
  assert.equal(advanced.state.runtime.journeyMinimal.stage, "剧情推进");
  assert.equal(
    advanced.state.runtime.journeyMinimal.place,
    "Fixture Journey Card",
  );
  assert.equal(
    advanced.state.runtime.journeyMinimal.lastNarration,
    "Fixture narration after continue.",
  );
  assert.deepEqual(advanced.events, [{
    type: "journey.action-applied",
    action: "continue",
    step: 1,
    stage: "剧情推进",
    day: 1,
    relationship: "未明",
  }]);
  assert.equal(advanced.state.runtime.journeyMinimal.step, 1);
  assert.deepEqual(advanced.state.runtime.journeyMinimal.history.at(-1), {
    id: "step-1",
    step: 1,
    kind: "action",
    playerText: "推进当前场景",
    narration: "Fixture narration after continue.",
    executed: ["当前场景发生的行动推动剧情进入下一小段。"],
    rejected: [],
    usedAi: true,
  });

  const asked = await registration.advancePlayableState({
    state: built.state,
    input: {
      kind: "journey-minimal-action",
      action: "ask",
    },
    agent: async ({ prompt }) => {
      assert.match(prompt, /关系走向：试探/);
      assert.match(prompt, /玩家选择：主动回应对方/);
      return { text: "Fixture narration after ask." };
    },
  });
  assert.equal(asked.state.runtime.journeyMinimal.relationship, "试探");
  assert.equal(asked.state.runtime.journeyMinimal.stage, "原卡开场");
  assert.deepEqual(asked.events, [{
    type: "journey.action-applied",
    action: "ask",
    step: 1,
    stage: "原卡开场",
    day: 1,
    relationship: "试探",
  }]);

  const withdrew = await registration.advancePlayableState({
    state: asked.state,
    input: {
      kind: "journey-minimal-action",
      action: "withdraw",
    },
    agent: async ({ prompt }) => {
      assert.match(prompt, /关系走向：退开/);
      assert.match(prompt, /玩家选择：暂缓回应/);
      return { text: "Fixture narration after withdraw." };
    },
  });
  assert.equal(withdrew.state.runtime.journeyMinimal.relationship, "退开");
  assert.equal(withdrew.state.runtime.journeyMinimal.day, 1);
  assert.equal(withdrew.state.runtime.journeyMinimal.step, 2);
});

test("journey-minimal builds from the worldbook entries selected in the Draft", async () => {
  let received;
  const selectedTitle = "Fixture Selected Entry";
  const narrativeContext = {
    cardId: "cards/journey-selected.json",
    cardRevision: 4,
    fingerprint: "sha256:" + "c".repeat(64),
    cardName: "Selected Card",
    openingId: "primary",
    openingLabel: "Opening",
    opening: "The opening begins.",
    description: "",
    personality: "",
    scenario: "",
    worldbook: [{
      title: selectedTitle,
      content: "Selected worldbook content.",
    }],
  };
  const registration = createJourneyMinimalProfileRegistration({
    clock: () => 200,
    async readNarrativeContext(input) {
      received = structuredClone(input);
      return narrativeContext;
    },
  });
  const request = {
    openingSessionId: "os-journey-selected",
    initializationRequestId: "init-journey-selected",
    gameModeActionId: "action-journey-selected",
    resolvedSnapshotId: "snapshot-journey-selected",
    resolvedRevision: 1,
    draftId: "draft-journey-selected",
    draftRevision: 1,
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "d".repeat(64),
  };
  const configuration = {
    openingSession: { openingSessionId: request.openingSessionId },
    profile: { ...JOURNEY_MINIMAL_PROFILE_REF },
    target: {
      cardId: "cards/journey-selected.json",
      cardRevision: 4,
      runtime: {
        providerKey: FIXTURE_PROVIDER_KEY,
        gameModeVersion: 1,
        adapterContract: {
          id: "flyleaf.runtime-adapter",
          version: 1,
        },
      },
    },
    modules: {
      enabled: [JOURNEY_MINIMAL_MODULE],
      data: {
        [JOURNEY_MINIMAL_MODULE]: { openingId: "primary" },
      },
    },
    entities: {
      instantiate: [{
        localId: JOURNEY_MINIMAL_ENTITY_ID,
        kind: "person",
        schemaVersion: 1,
        data: { displayName: "你" },
      }],
      referenceOnly: [],
    },
    sources: [{
      sourceId: "source:selected",
      kind: "card",
      path: "cards/journey-selected.json",
      revision: 4,
      entryRefs: [{
        entryId: "entry:selected",
        title: selectedTitle,
        payloadDigest: "sha256:" + "e".repeat(64),
      }],
    }],
  };

  assert.deepEqual(await registration.validateConfiguration({ configuration }), []);
  const built = await registration.buildRuntimeState({
    gameId: "game-journey-selected",
    currentState: {
      openingSessionId: request.openingSessionId,
      lifecycle: { phase: "opening_pending" },
      initializationReceipt: null,
    },
    request,
    resolvedConfiguration: configuration,
    trustedTargetContext: {
      cardId: "cards/journey-selected.json",
      cardRevision: 4,
      profileRef: { ...JOURNEY_MINIMAL_PROFILE_REF },
    },
  });

  assert.deepEqual(received.entryTitles, []);
  assert.deepEqual(received.materialSources, configuration.sources);
  assert.deepEqual(
    built.state.runtime.journeyMinimal.narrativeContext.worldbook,
    [{ title: selectedTitle, content: "Selected worldbook content." }],
  );
});

test("journey free text joins the same narrative history without inventing state", async () => {
  const registration = createJourneyMinimalProfileRegistration({
    async readNarrativeContext() {
      throw new Error("not used by playable advance");
    },
  });
  const initial = journeyPlayableState();
  const advanced = await registration.advancePlayableState({
    state: initial,
    input: {
      kind: "journey-minimal-chat",
      text: "Fixture player free-text input.",
    },
    agent: async ({ id, prompt }) => {
      assert.equal(id, "journey-narrator");
      assert.match(prompt, /玩家自由行动或对话/);
      assert.match(prompt, /Fixture player free-text input/);
      assert.match(prompt, /程序状态没有直接变化/);
      return { text: "Fixture narrative response." };
    },
  });
  assert.equal(advanced.state.runtime.journeyMinimal.step, 1);
  assert.equal(advanced.state.runtime.journeyMinimal.stage, "原卡开场");
  assert.equal(advanced.state.runtime.journeyMinimal.relationship, "未明");
  assert.equal(advanced.state.runtime.journeyMinimal.lastAction, null);
  assert.deepEqual(advanced.state.runtime.journeyMinimal.history.at(-1), {
    id: "step-1",
    step: 1,
    kind: "chat",
    playerText: "Fixture player free-text input.",
    narration: "Fixture narrative response.",
    executed: [],
    rejected: [],
    usedAi: true,
  });
  assert.deepEqual(advanced.events, [{
    type: "journey.chat-applied",
    action: null,
    step: 1,
    day: 1,
    stage: "原卡开场",
    relationship: "未明",
  }]);
});

test("journey forwards GameMode cancellation to the narrator Agent", async () => {
  const registration = createJourneyMinimalProfileRegistration({
    async readNarrativeContext() {
      throw new Error("not used by playable advance");
    },
  });
  const controller = new AbortController();
  await assert.rejects(
    registration.advancePlayableState({
      state: journeyPlayableState(),
      input: {
        kind: "journey-minimal-chat",
        text: "Fixture cancellation input.",
      },
      signal: controller.signal,
      agent: async ({ signal }) => {
        assert.equal(signal, controller.signal);
        controller.abort(new Error("cancelled during narration"));
        return { text: "Fixture cancelled narration." };
      },
    }),
    /cancelled during narration/,
  );
});

test("journey suggestions are generated from current narrative and validated", async () => {
  const registration = createJourneyMinimalProfileRegistration({
    async readNarrativeContext() {
      throw new Error("not used by playable advance");
    },
  });
  const state = journeyPlayableState();
  state.runtime.journeyMinimal.history = [{
    id: "opening",
    step: 0,
    kind: "opening",
    playerText: "",
    narration: "Fixture scene marker.",
    executed: [],
    rejected: [],
    usedAi: false,
  }];
  const generated = await registration.advancePlayableState({
    state,
    input: { kind: "journey-minimal-generate-choices" },
    agent: async ({ id, prompt }) => {
      assert.equal(id, "journey-choice-advisor");
      assert.match(prompt, /Fixture scene marker/);
      assert.match(prompt, /continue：推进当前场景/);
      assert.match(prompt, /ask：主动回应对方/);
      return {
        text: "```json\n" + JSON.stringify({
          choices: [
            {
              kind: "action",
              label: "Fixture action choice",
              action: "continue",
            },
            {
              kind: "chat",
              label: "Fixture chat choice",
              text: "Fixture chat instruction.",
            },
          ],
        }) + "\n```",
      };
    },
  });
  assert.deepEqual(generated.state.runtime.journeyMinimal.choices, [{
    id: "choice-0-1",
    kind: "action",
    label: "Fixture action choice",
    action: "continue",
  }, {
    id: "choice-0-2",
    kind: "chat",
    label: "Fixture chat choice",
    text: "Fixture chat instruction.",
  }]);
  assert.deepEqual(generated.events, [{
    type: "journey.choices-generated",
    count: 2,
  }]);
});

test("journey rejects malformed generated suggestions without replacing current choices", async () => {
  const registration = createJourneyMinimalProfileRegistration({
    async readNarrativeContext() {
      throw new Error("not used by playable advance");
    },
  });
  await assert.rejects(
    registration.advancePlayableState({
      state: journeyPlayableState(),
      input: { kind: "journey-minimal-generate-choices" },
      agent: async () => ({
        text: JSON.stringify({
          choices: [{
            kind: "action",
            label: "随便走走",
            action: "unknown",
          }],
        }),
      }),
    }),
    error => error?.code === "JOURNEY_MINIMAL_CHOICES_INVALID",
  );
});

test("journey opening workspace uses dynamic world sources and exposes fixture scene fields", () => {
  const common = {
    selectedProfile: { ...JOURNEY_MINIMAL_PROFILE_REF },
    busy: false,
    draft: {
      initialConditions: {
        openingPlan: {
          schemaVersion: 1,
          worldSourceId: "target-card",
          worldSourceLabel: "Fixture Journey Card · 当前卡世界",
          configurationDepth: "standard",
          contentPreference: "general",
          modules: ["identity", "relationship", "materials"],
          playerRole: "",
          companionRelationship: "",
        },
      },
    },
    draftIdFactory: () => "draft-journey-ui",
    saveDraft() {},
    startInitialization() {},
    worldSources: [{
      id: "fixture-world",
      kind: "world-pack",
      label: "测试世界包",
      description: "由外部注册的测试来源。",
    }],
    state: {
      openingSession: {
        openingSessionId: "os-journey-ui",
        targetCard: {
          cardId: "cards/travel.json",
          name: "Fixture Journey Card",
          identity: {
            openingOptions: [{
              id: "primary",
              index: 0,
              label: "Fixture Primary Opening",
              preview: "Fixture primary preview.",
            }, {
              id: "alternate-1",
              index: 1,
              label: "Fixture Alternate Opening",
              preview: "Fixture alternate preview.",
            }],
            worldbookTitles: ["Fixture Rules", "Fixture Story State"],
          },
        },
      },
    },
  };
  const worldTree = renderTestProfileDraftWorkspace({
    ...common,
    React: createReactAtStep(0),
  });
  const sceneTree = renderTestProfileDraftWorkspace({
    ...common,
    React: createReactAtStep(2),
  });

  const worldSources = [];
  const options = [];
  const visit = (node, collection, key) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child, collection, key);
      return;
    }
    if (node.props?.[key]) collection.push(node);
    for (const child of node.children || []) visit(child, collection, key);
  };
  visit(worldTree, worldSources, "data-world-source-id");
  visit(sceneTree, options, "data-opening-option-id");

  assert.deepEqual(
    worldSources.map(node => node.props["data-world-source-id"]),
    ["target-card", "fixture-world"],
  );
  assert.equal(JSON.stringify(worldTree).includes("武侠"), false);
  assert.equal(JSON.stringify(worldTree).includes("西幻"), false);
  assert.equal(options.length, 2);
  assert.equal(options[0].props.role, "radio");
  assert.equal(options[0].props["aria-checked"], true);
  assert.equal(options[1].children[1].children[0], "Fixture Alternate Opening");
  assert.match(options[1].children[2].children[0], /Fixture alternate preview/);
  assert.ok(findElement(sceneTree, node =>
    node.type === "label"
    && JSON.stringify(node).includes("故事里的人怎么称呼你")));
  assert.ok(findElement(sceneTree, node =>
    node.type === "label"
    && JSON.stringify(node).includes("这一局的身份")));
  assert.ok(findElement(sceneTree, node =>
    node.type === "label"
    && JSON.stringify(node).includes("与主要人物的关系")));
  assert.ok(findElement(sceneTree, node =>
    node.props?.className === "flyleaf-opening-materials"));
  assert.ok(findElement(sceneTree, node =>
    node.type === "h3"
    && node.children[0] === "人物卡与世界书"));
});

test("journey opening workspace saves the selected world, depth, content preference and player fields", async () => {
  let saved;
  const tree = renderTestProfileDraftWorkspace({
    React: createReactAtStep(3),
    selectedProfile: { ...JOURNEY_MINIMAL_PROFILE_REF },
    busy: false,
    draft: {
      draftId: "draft-opening-entry-001",
      entities: {
        instantiate: [{
          localId: JOURNEY_MINIMAL_ENTITY_ID,
          kind: "person",
          schemaVersion: 1,
          data: { displayName: "Fixture Player" },
        }],
      },
      modules: {
        [JOURNEY_MINIMAL_MODULE]: {
          openingId: "primary",
          openingNote: "Fixture opening note.",
        },
      },
      sources: [],
      initialConditions: {
        openingPlan: {
          schemaVersion: 1,
          worldSourceId: "fixture-world",
          worldSourceLabel: "测试世界包",
          configurationDepth: "full",
          contentPreference: "adult",
          modules: ["identity", "relationship", "materials", "notes"],
          playerRole: "旅行者",
          companionRelationship: "多年旧识",
        },
      },
    },
    draftIdFactory: () => "unused",
    async saveDraft(value) {
      saved = value;
    },
    async startInitialization() {},
    worldSources: [{
      id: "fixture-world",
      kind: "world-pack",
      label: "测试世界包",
      description: "由外部注册的测试来源。",
    }],
    state: {
      openingSession: {
        openingSessionId: "os-journey-ui-save",
        targetCard: {
          cardId: "cards/travel.json",
          name: "Fixture Journey Card",
          identity: {
            openingOptions: [{
              id: "primary",
              index: 0,
              label: "Fixture Primary Opening",
              preview: "Fixture primary preview.",
            }],
          },
        },
      },
    },
  });

  const save = findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "保存草稿");
  assert.ok(save);
  save.props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved.draftId, "draft-opening-entry-001");
  assert.deepEqual(saved.initialConditions.openingPlan, {
    schemaVersion: 1,
    worldSourceId: "fixture-world",
    worldSourceLabel: "测试世界包",
    configurationDepth: "full",
    contentPreference: "adult",
    modules: ["identity", "relationship", "materials", "notes"],
    playerRole: "旅行者",
    companionRelationship: "多年旧识",
  });
  assert.equal(saved.entities.instantiate[0].data.displayName, "Fixture Player");
  assert.equal(
    saved.modules[JOURNEY_MINIMAL_MODULE].openingNote,
    "Fixture opening note.",
  );
});

test("journey playable view puts narrative, free text, and generated suggestions in one loop", async () => {
  const React = createFakeReact();
  const calls = [];
  const tree = renderTestProfilePlayableView({
    React,
    busy: false,
    data: {
      journeyMinimal: {
        day: 1,
        stage: "剧情推进",
        place: "Fixture Journey Card",
        relationship: "未明",
        displayName: "你",
        openingNote: "",
        narrativeSources: JOURNEY_WORLDBOOK_TITLES,
        step: 1,
        history: [{
          id: "opening",
          step: 0,
          kind: "opening",
          playerText: "",
          narration: "Fixture opening narration.",
          executed: [],
          rejected: [],
          usedAi: false,
        }],
        choices: [],
      },
    },
    advance(input) {
      calls.push(input);
      return Promise.resolve(true);
    },
  });
  assert.equal(tree.props.className, "flyleaf-journey");
  assert.ok(findElement(tree, node =>
    node.props?.className === "flyleaf-journey__feed"));
  assert.ok(findElement(tree, node =>
    node.props?.className === "flyleaf-journey__narration"
    && node.children[0] === "Fixture opening narration."));
  const textarea = findElement(tree, node => node.type === "textarea");
  assert.ok(textarea);
  assert.match(textarea.props.placeholder, /自由说点什么/);
  const generate = findElement(tree, node =>
    node.type === "button"
    && node.children?.[0] === "生成下一步建议");
  assert.ok(generate);
  generate.props.onClick();
  await Promise.resolve();
  assert.deepEqual(calls, [{
    kind: "journey-minimal-generate-choices",
  }]);
  assert.equal(
    findElement(tree, node =>
      node.props?.className === "flyleaf-life__action-list"),
    null,
  );
});

test("journey-minimal rejects incomplete card context before producing a playable candidate", async () => {
  const registration = createJourneyMinimalProfileRegistration({
    async readNarrativeContext() {
      return {
        cardId: "cards/journey-isolated-test.json",
        cardRevision: 1,
        fingerprint: "sha256:" + "c".repeat(64),
        cardName: "Fixture Journey Card",
        openingId: "primary",
        openingLabel: "Fixture Opening",
        opening: "Fixture opening narration.",
        description: "",
        personality: "Fixture personality",
        scenario: "Fixture scenario",
        worldbook: [{
          title: "Fixture Rules",
          content: "Fixture worldbook content.",
        }],
      };
    },
  });
  const request = {
    openingSessionId: "os-journey-incomplete",
    initializationRequestId: "init-journey-incomplete",
    gameModeActionId: "action-journey-incomplete",
    resolvedSnapshotId: "snapshot-journey-incomplete",
    resolvedRevision: 1,
    draftId: "draft-journey-incomplete",
    draftRevision: 1,
    resolverVersion: 1,
    resolvedDigest: "sha256:" + "d".repeat(64),
  };

  await assert.rejects(
    registration.buildRuntimeState({
      gameId: "game-journey-incomplete",
      currentState: {
        openingSessionId: request.openingSessionId,
        lifecycle: { phase: "opening_pending" },
        initializationReceipt: null,
      },
      request,
      resolvedConfiguration: {
        openingSession: { openingSessionId: request.openingSessionId },
        profile: { ...JOURNEY_MINIMAL_PROFILE_REF },
        target: {
          cardId: "cards/journey-isolated-test.json",
          cardRevision: 1,
          runtime: {
            providerKey: FIXTURE_PROVIDER_KEY,
            gameModeVersion: 1,
            adapterContract: {
              id: "flyleaf.runtime-adapter",
              version: 1,
            },
          },
        },
        modules: {
          enabled: [JOURNEY_MINIMAL_MODULE],
          data: {
            [JOURNEY_MINIMAL_MODULE]: {},
          },
        },
        entities: {
          instantiate: [{
            localId: JOURNEY_MINIMAL_ENTITY_ID,
            kind: "person",
            schemaVersion: 1,
            data: { displayName: "你" },
          }],
          referenceOnly: [],
        },
      },
      trustedTargetContext: {
        cardId: "cards/journey-isolated-test.json",
        cardRevision: 1,
        profileRef: { ...JOURNEY_MINIMAL_PROFILE_REF },
      },
    }),
    error => error?.code === "JOURNEY_MINIMAL_NARRATIVE_CONTEXT_INVALID",
  );
});

function journeyPlayableState(relationship = "未明", stage = "原卡开场") {
  return {
    openingSessionId: "os-journey-transition",
    lifecycle: { phase: "playable" },
    initializationReceipt: {
      profile: { ...JOURNEY_MINIMAL_PROFILE_REF },
    },
    runtime: {
      journeyMinimal: {
        day: 1,
        stage,
        place: "Fixture Journey Card",
        relationship,
        displayName: "你",
        openingNote: "",
        narrativeContext: { worldbook: [] },
        lastAction: null,
        lastNarration: "",
      },
      entities: {
        [JOURNEY_MINIMAL_ENTITY_ID]: {
          id: "journey.player",
          kind: "person",
          data: { displayName: "你" },
        },
      },
    },
  };
}

test("journey relationship actions accumulate into meaningful state changes", async () => {
  const registration = createJourneyMinimalProfileRegistration({
    async readNarrativeContext() {
      throw new Error("not used by playable advance");
    },
  });
  const agent = async () => ({ text: "场景继续。" });
  const advance = (state, action) => registration.advancePlayableState({
    state,
    input: {
      kind: "journey-minimal-action",
      action,
    },
    agent,
  });

  const approached = await advance(
    journeyPlayableState("试探"),
    "ask",
  );
  assert.equal(approached.state.runtime.journeyMinimal.relationship, "靠近");

  const steppedBack = await advance(approached.state, "withdraw");
  assert.equal(steppedBack.state.runtime.journeyMinimal.relationship, "试探");

  const reopened = await advance(
    journeyPlayableState("退开"),
    "ask",
  );
  assert.equal(reopened.state.runtime.journeyMinimal.relationship, "试探");

  const stayedClosed = await advance(
    journeyPlayableState("退开"),
    "withdraw",
  );
  assert.equal(stayedClosed.state.runtime.journeyMinimal.relationship, "退开");
});

test("journey scene progression advances through a full cycle and rolls the day over", async () => {
  const registration = createJourneyMinimalProfileRegistration({
    async readNarrativeContext() {
      throw new Error("not used by playable advance");
    },
  });
  const agent = async () => ({ text: "车辆继续向前。" });
  let state = journeyPlayableState("未明", "原卡开场");
  for (const stage of ["剧情推进", "情节转折", "原卡开场"]) {
    const result = await registration.advancePlayableState({
      state,
      input: {
        kind: "journey-minimal-action",
        action: "continue",
      },
      agent,
    });
    state = result.state;
    assert.equal(state.runtime.journeyMinimal.stage, stage);
  }
  assert.equal(state.runtime.journeyMinimal.day, 2);
});

test("journey rejects corrupted route or relationship state instead of guessing", async () => {
  const registration = createJourneyMinimalProfileRegistration({
    async readNarrativeContext() {
      throw new Error("not used by playable advance");
    },
  });
  const agent = async () => ({ text: "场景继续。" });
  for (const corrupt of [
    { stage: "未知地点" },
    { relationship: "失控" },
    { day: 0 },
  ]) {
    const state = journeyPlayableState();
    Object.assign(state.runtime.journeyMinimal, corrupt);
    await assert.rejects(
      registration.advancePlayableState({
        state,
        input: {
          kind: "journey-minimal-action",
          action: "ask",
        },
        agent,
      }),
      error => error?.code === "JOURNEY_MINIMAL_STATE_INVALID",
    );
  }
});
