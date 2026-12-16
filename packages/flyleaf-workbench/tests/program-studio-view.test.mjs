import test from "node:test";
import assert from "node:assert/strict";

import {
  ProgramStudioWorkspace,
  STUDIO_STYLES,
  openProgramStudioWorkspace,
  studioBodyFromDraft,
  studioCompareModels,
  studioDraftDirty,
  studioDraftFromModel,
  studioModuleSummaries,
} from "../src/client/program-studio-view.mjs";

const CARD_ID = "cards/test.json";
const CARD_REVISION = 7;
const MODEL_DIGEST = "sha256:" + "a".repeat(64);
const CAPABILITY_DIGEST = "sha256:" + "b".repeat(64);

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
        const value = typeof next === "function"
          ? next(runtime.states[index])
          : next;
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
      runtime.pending = true;
      let result = null;
      for (let renderCount = 0; runtime.pending && renderCount < 40; renderCount += 1) {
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
            || effect.deps.some((value, depIndex) =>
              !Object.is(value, previous[depIndex]));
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

function textOf(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (!node || typeof node !== "object") return "";
  return (node.children || []).map(textOf).join(" ");
}

function findElements(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, predicate, found);
    return found;
  }
  if (!node || typeof node !== "object") return found;
  if (predicate(node)) found.push(node);
  for (const child of node.children || []) {
    findElements(child, predicate, found);
  }
  return found;
}

function findElement(node, predicate) {
  return findElements(node, predicate)[0] ?? null;
}

function hasClass(node, name) {
  return typeof node?.props?.className === "string"
    && node.props.className.split(/\s+/u).includes(name);
}

function findButton(scope, label) {
  return findElement(scope, node =>
    node.type === "button"
    && textOf(node).replace(/\s+/gu, " ").includes(label));
}

function presentationFixture() {
  return {
    schemaVersion: 1,
    themeId: "deep",
    background: { kind: "card-cover" },
    portraits: [{
      slotId: "portrait-1",
      characterName: "旧友",
      source: "cast-asset",
    }],
  };
}

function baseModel() {
  return {
    schemaVersion: 2,
    modelId: "model:test",
    modelRevision: 1,
    cardRef: { cardId: CARD_ID, cardRevision: CARD_REVISION },
    sourceSetRef: {
      sourceDigest: MODEL_DIGEST,
      sources: [{
        sourceId: "source:card:test",
        kind: "card",
        name: "测试卡",
        entryCount: 0,
        digest: MODEL_DIGEST,
      }],
      ruleVersion: "program-studio-rules-v1",
    },
    engineProfileRef: {
      profileId: "flyleaf.scene-runtime",
      profileVersion: "1.0.0",
      contractVersion: 1,
    },
    model: {
      defaultTemplate: {
        protagonist: { displayName: "林舟", identity: "旅人" },
        scene: { location: "旅店", time: "清晨", situation: "旅店刚开门。" },
        cast: ["旧友"],
        relationships: [{ person: "旧友", relation: "朋友" }],
      },
      presentation: presentationFixture(),
      stateVariables: [
        { path: "scene.turn", type: "integer", required: true },
        { path: "scene.lastAction", type: "string", required: false },
      ],
      modules: [{
        moduleId: "scene-core",
        moduleVersion: "1.0.0",
        enabled: true,
      }],
      allowedActions: ["观察环境", "交谈"],
      minimumRules: ["只读冻结快照"],
      limitations: ["仅单场景"],
      requiredConfirmations: ["确认字段"],
    },
    provenance: { modelOrigin: "local", evidenceRefs: [] },
    modelDigest: MODEL_DIGEST,
    createdAt: 1,
    updatedAt: 1,
  };
}

function targetCapabilityFixture() {
  return {
    schemaVersion: 1,
    adapterId: "adapter-life",
    adapterVersion: "1.0.0",
    contractVersion: 1,
    engineFamily: "tavern:life-sim",
    engineVersion: "1.0.0",
    gameMode: "life-sim",
    variableSchemaId: "life.variables",
    variableSchemaVersion: "1.0.0",
    capabilityDigest: CAPABILITY_DIGEST,
    cardRef: { cardId: CARD_ID, cardRevision: CARD_REVISION },
    modules: [{
      moduleId: "party",
      moduleVersion: "1.0.0",
      required: true,
      targetKind: "extension",
      fields: [{
        path: "members",
        type: "array",
        required: true,
        maxItems: 12,
      }],
      readbackFields: ["members"],
    }, {
      moduleId: "inventory",
      moduleVersion: "1.0.0",
      required: false,
      targetKind: "extension",
      fields: [{
        path: "money",
        type: "integer",
        required: false,
        minimum: 0,
      }],
      readbackFields: ["money"],
    }],
  };
}

function targetModel() {
  const model = baseModel();
  const targetCapability = targetCapabilityFixture();
  model.engineProfileRef = {
    profileId: "target-capability",
    profileVersion: "1.0.0",
    contractVersion: 1,
  };
  model.model.targetCapability = targetCapability;
  model.model.modules = [
    { moduleId: "party", moduleVersion: "1.0.0", enabled: true },
    { moduleId: "inventory", moduleVersion: "1.0.0", enabled: false },
  ];
  model.model.stateVariables = [{
    path: "modules.party.members",
    type: "array",
    required: true,
  }];
  return model;
}

function configFixture(overrides = {}) {
  const model = baseModel();
  const modelBody = structuredClone(model.model);
  delete modelBody.targetCapability;
  modelBody.allowedActions = ["观察环境", "出门散步"];
  return {
    format: "flyleaf-program-config",
    schemaVersion: 1,
    exportedAt: 1,
    cardRef: {
      cardId: CARD_ID,
      cardRevision: CARD_REVISION,
    },
    sourceSetRef: structuredClone(model.sourceSetRef),
    engineProfileRef: structuredClone(model.engineProfileRef),
    target: null,
    model: modelBody,
    ...overrides,
  };
}

function targetsFixture(overrides = {}) {
  return {
    schemaVersion: 1,
    cardId: CARD_ID,
    cardRevision: CARD_REVISION,
    sandboxModeAvailable: true,
    status: "available",
    reason: null,
    candidates: [{
      adapterId: "adapter-life",
      adapterVersion: "1.0.0",
      engineFamily: "tavern:life-sim",
      engineVersion: "1.0.0",
      gameMode: "life-sim",
      variableSchemaId: "life.variables",
      variableSchemaVersion: "1.0.0",
      capabilityDigest: CAPABILITY_DIGEST,
      requiredModuleIds: ["party"],
      modules: [{
        moduleId: "party",
        moduleVersion: "1.0.0",
        required: true,
        targetKind: "extension",
        fieldCount: 1,
        readbackFieldCount: 1,
      }, {
        moduleId: "inventory",
        moduleVersion: "1.0.0",
        required: false,
        targetKind: "extension",
        fieldCount: 1,
        readbackFieldCount: 1,
      }],
    }],
    selectedTarget: null,
    ...overrides,
  };
}

function createHarness({
  model = baseModel(),
  targets = targetsFixture(),
  preview = null,
  releases = [],
  binding = null,
  androidStatus = "succeeded",
  usageSummary = {},
  stale = { model: false, build: false, binding: false },
} = {}) {
  let state = {
    revision: 2,
    model: structuredClone(model),
    latestBuild: null,
    releases: structuredClone(releases),
    releaseModels: {},
    binding: binding ? structuredClone(binding) : null,
    diagnostics: [],
    stale: structuredClone(stale),
    usageSummary: structuredClone(usageSummary),
  };
  for (const release of state.releases) {
    state.releaseModels[release.releaseId] = structuredClone(model);
  }
  const calls = [];
  const closed = { count: 0 };
  function nextDigest() {
    return "sha256:" + String(calls.length + 16).padStart(64, "d");
  }
  function projection() {
    return {
      schemaVersion: 1,
      cardId: CARD_ID,
      cardRevision: CARD_REVISION,
      record: {
        revision: state.revision,
        cardName: "测试卡",
        model: structuredClone(state.model),
        modelScope: "program",
        latestBuild: state.latestBuild ? structuredClone(state.latestBuild) : null,
        builds: state.latestBuild ? [structuredClone(state.latestBuild)] : [],
        releases: structuredClone(state.releases),
        binding: state.binding ? structuredClone(state.binding) : null,
        updatedAt: 1,
      },
      stale: structuredClone(state.stale),
      diagnostics: structuredClone(state.diagnostics),
      targetCapabilities: {
        sandboxModeAvailable: true,
        available: true,
        adapters: [],
        reason: null,
      },
      usageSummary: structuredClone(state.usageSummary),
    };
  }
  function defaultPreview(args) {
    const release = args.releaseId
      ? state.releases.find(item => item.releaseId === args.releaseId) ?? null
      : null;
    const activeModel = release
      ? state.releaseModels[release.releaseId] ?? state.model
      : state.model;
    const target = activeModel.model.targetCapability ?? null;
    const modules = target
      ? target.modules.map(module => ({
          moduleId: module.moduleId,
          moduleVersion: module.moduleVersion,
          required: module.required,
          targetKind: module.targetKind,
          enabled: activeModel.model.modules.some(item =>
            item.moduleId === module.moduleId && item.enabled === true),
          fields: module.fields.map(field => ({
            path: field.path,
            type: field.type,
            required: field.required,
            readback: module.readbackFields.includes(field.path),
          })),
        }))
      : activeModel.model.modules.map(module => ({
          moduleId: module.moduleId,
          moduleVersion: module.moduleVersion,
          required: module.moduleId === "scene-core",
          targetKind: module.moduleId === "scene-core" ? "core" : "extension",
          enabled: module.enabled,
          fields: activeModel.model.stateVariables.map(variable => ({
            path: variable.path,
            type: variable.type,
            required: variable.required,
            readback: variable.path !== "scene.lastAction",
          })),
        }));
    const resolved = activeModel.model.presentation
      ? {
          schemaVersion: 1,
          themeId: activeModel.model.presentation.themeId,
          background: activeModel.model.presentation.background.kind === "card-cover"
            ? {
                kind: "card-cover",
                status: "available",
                url: "/api/dsh-tavern/cards/cover.png",
                mediaType: "image/png",
              }
            : {
                kind: "none",
                status: "disabled",
                url: null,
                mediaType: null,
              },
          portraits: activeModel.model.presentation.portraits.map(slot => ({
            ...slot,
            status: slot.source === "cast-asset" ? "available" : "disabled",
            url: slot.source === "cast-asset"
              ? "/api/dsh-tavern/cast/friend.png"
              : null,
          })),
        }
      : null;
    return {
      schemaVersion: 1,
      available: true,
      cardId: CARD_ID,
      cardName: "测试卡",
      cardRevision: CARD_REVISION,
      source: release ? "release" : "draft",
      release: release
        ? {
            releaseId: release.releaseId,
            releaseVersion: release.releaseVersion,
            releaseDigest: release.releaseDigest,
            lifecycleStatus: release.lifecycleStatus,
            publishedAt: release.publishedAt,
            cardRef: release.cardRef,
          }
        : null,
      modelRef: {
        modelId: activeModel.modelId,
        modelRevision: activeModel.modelRevision,
        modelDigest: activeModel.modelDigest,
      },
      engineProfileRef: activeModel.engineProfileRef,
      target: target
        ? {
            adapterId: target.adapterId,
            adapterVersion: target.adapterVersion,
            contractVersion: target.contractVersion,
            engineFamily: target.engineFamily,
            engineVersion: target.engineVersion,
            gameMode: target.gameMode,
            variableSchemaId: target.variableSchemaId,
            variableSchemaVersion: target.variableSchemaVersion,
            capabilityDigest: target.capabilityDigest,
          }
        : null,
      execution: target
        ? {
            kind: "target-adapter-contract",
            available: true,
            status: "contract-only",
            reason: "只预览契约。",
          }
        : {
            kind: "scene-core-reference",
            available: true,
            status: "reference-preview",
            reason: null,
          },
      defaultTemplate: activeModel.model.defaultTemplate ?? null,
      stateVariables: activeModel.model.stateVariables,
      modules,
      presentation: resolved,
      warnings: [],
      boundary: {
        previewOnly: true,
        persisted: false,
        sessionCreated: false,
        modelCalled: false,
        receiptGenerated: false,
      },
    };
  }
  const tavernUi = {
    async callHost(name, args) {
      calls.push({ name, args: structuredClone(args) });
      if (name !== "flyleaf-workbench/studio") {
        throw new Error("Unexpected host handler: " + name);
      }
      if (args.op === "read") {
        return projection();
      }
      if (args.op === "export-config") {
        const activeModel = args.releaseId
          ? state.releaseModels[args.releaseId] ?? state.model
          : state.model;
        const body = structuredClone(activeModel.model);
        delete body.targetCapability;
        return {
          format: "flyleaf-program-config",
          schemaVersion: 1,
          exportedAt: 1,
          cardRef: structuredClone(activeModel.cardRef),
          sourceSetRef: structuredClone(activeModel.sourceSetRef),
          engineProfileRef: structuredClone(activeModel.engineProfileRef),
          target: activeModel.model.targetCapability
            ? {
                adapterId: activeModel.model.targetCapability.adapterId,
                adapterVersion: activeModel.model.targetCapability.adapterVersion,
                capabilityDigest:
                  activeModel.model.targetCapability.capabilityDigest,
                enabledModuleIds: activeModel.model.modules
                  .filter(module => module.enabled)
                  .map(module => module.moduleId),
              }
            : null,
          model: body,
        };
      }
      if (args.op === "preview-config-import") {
        const config = structuredClone(args.config);
        assert.equal(config.format, "flyleaf-program-config");
        return {
          schemaVersion: 1,
          cardId: CARD_ID,
          cardRevision: CARD_REVISION,
          recordRevision: state.revision,
          persisted: false,
          compatible: true,
          buildReady: true,
          summary: {
            format: "flyleaf-program-config",
            configVersion: 1,
            exportedAt: config.exportedAt,
            sourceDigest: config.sourceSetRef.sourceDigest,
            ruleVersion: config.sourceSetRef.ruleVersion,
            sources: config.sourceSetRef.sources,
            engineProfileRef: config.engineProfileRef,
            target: config.target,
            enabledModuleIds: config.model.modules
              .filter(module => module.enabled)
              .map(module => module.moduleId),
            stateVariableCount: config.model.stateVariables.length,
            allowedActionCount: config.model.allowedActions.length,
            minimumRuleCount: config.model.minimumRules.length,
            limitationCount: config.model.limitations.length,
            hasDefaultTemplate: Boolean(config.model.defaultTemplate),
            hasPresentation: Boolean(config.model.presentation),
          },
          diagnostics: [],
        };
      }
      if (args.op === "apply-config-import") {
        if (args.expectedRevision !== state.revision) {
          throw Object.assign(new Error("revision conflict"), {
            code: "PROGRAM_STUDIO_REVISION_CONFLICT",
          });
        }
        const config = structuredClone(args.config);
        const nextBody = structuredClone(config.model);
        if (config.target) {
          const target = targetCapabilityFixture();
          const enabled = new Set(config.target.enabledModuleIds);
          nextBody.targetCapability = target;
          nextBody.modules = target.modules.map(module => ({
            moduleId: module.moduleId,
            moduleVersion: module.moduleVersion,
            enabled: enabled.has(module.moduleId),
          }));
          nextBody.stateVariables = target.modules
            .filter(module => enabled.has(module.moduleId))
            .flatMap(module => module.fields.map(field => ({
              path: "modules." + module.moduleId + "." + field.path,
              type: field.type,
              required: field.required,
            })));
        }
        state.model = {
          ...baseModel(),
          modelRevision: (state.model?.modelRevision ?? 0) + 1,
          sourceSetRef: structuredClone(config.sourceSetRef),
          engineProfileRef: structuredClone(config.engineProfileRef),
          model: nextBody,
          modelDigest: nextDigest(),
          updatedAt: 2,
        };
        state.revision += 1;
        return { ...projection(), imported: true };
      }
      if (args.op === "generate") {
        state.model = baseModel();
        state.model.modelRevision = state.model.modelRevision + 1;
        state.model.modelDigest = nextDigest();
        state.revision += 1;
        state.latestBuild = null;
        state.diagnostics = [];
        return projection();
      }
      if (args.op === "save") {
        if (args.expectedRevision !== state.revision) {
          throw Object.assign(new Error("revision conflict"), {
            code: "PROGRAM_STUDIO_REVISION_CONFLICT",
          });
        }
        const body = structuredClone(args.body);
        const nextModel = {
          ...state.model,
          modelRevision: state.model.modelRevision + 1,
          model: {
            ...body,
            modules: state.model.model.modules,
            ...(state.model.model.targetCapability
              ? { targetCapability: state.model.model.targetCapability }
              : {}),
          },
          modelDigest: nextDigest(),
          updatedAt: 2,
        };
        if (!body.presentation
          || (body.presentation.themeId === "inherit"
            && body.presentation.background.kind === "none"
            && body.presentation.portraits.length === 0)) {
          delete nextModel.model.presentation;
        }
        state.model = nextModel;
        state.revision += 1;
        return projection();
      }
      if (args.op === "read-targets") {
        return structuredClone(targets);
      }
      if (args.op === "select-target") {
        if (args.adapterId === null) {
          state.model = {
            ...baseModel(),
            modelRevision: state.model.modelRevision + 1,
            modelDigest: nextDigest(),
          };
        } else {
          const nextModel = targetModel();
          nextModel.modelRevision = state.model.modelRevision + 1;
          nextModel.modelDigest = nextDigest();
          const enabled = new Set(
            Array.isArray(args.enabledModuleIds)
              ? args.enabledModuleIds
              : nextModel.model.targetCapability.modules
                  .filter(module => module.required)
                  .map(module => module.moduleId),
          );
          nextModel.model.modules = nextModel.model.targetCapability.modules.map(module => ({
            moduleId: module.moduleId,
            moduleVersion: module.moduleVersion,
            enabled: enabled.has(module.moduleId),
          }));
          nextModel.model.stateVariables = nextModel.model.targetCapability.modules
            .filter(module => enabled.has(module.moduleId))
            .flatMap(module => module.fields.map(field => ({
              path: "modules." + module.moduleId + "." + field.path,
              type: field.type,
              required: field.required,
            })));
          state.model = nextModel;
        }
        state.revision += 1;
        return projection();
      }
      if (args.op === "build") {
        const build = {
          schemaVersion: 1,
          buildId: "build:" + state.revision,
          status: androidStatus,
          modelRef: {
            modelId: state.model.modelId,
            modelRevision: state.model.modelRevision,
            modelDigest: state.model.modelDigest,
          },
          buildDigest: nextDigest(),
          diagnostics: androidStatus === "succeeded"
            ? [{ code: "SCENE_ONLY_RELEASE", severity: "warning", message: "仅 scene-core" }]
            : [{ code: "BUILD_FAILED", severity: "error", message: "构建失败" }],
        };
        state.latestBuild = build;
        state.diagnostics = build.diagnostics;
        state.stale.build = false;
        state.revision += 1;
        return { ...projection(), build };
      }
      if (args.op === "publish") {
        if (!state.latestBuild || state.latestBuild.buildId !== args.buildId) {
          throw Object.assign(new Error("build stale"), {
            code: "PROGRAM_STUDIO_BUILD_STALE",
          });
        }
        const releaseId = "release:" + (state.releases.length + 1);
        const release = {
          schemaVersion: 1,
          releaseId,
          releaseVersion: "0." + (state.releases.length + 1) + ".0",
          releaseDigest: nextDigest(),
          cardRef: { cardId: CARD_ID, cardRevision: CARD_REVISION },
          modelRef: structuredClone(state.latestBuild.modelRef),
          lifecycleStatus: "published",
          publishedAt: 10,
          payload: {
            artifacts: [
              {
                kind: "model",
                storageKey: "program-model:" + state.model.modelId
                  + ":" + state.model.modelRevision,
              },
              {
                kind: "manifest",
                storageKey: "release-manifest:" + releaseId,
              },
            ],
          },
        };
        state.releases = [...state.releases, release];
        state.releaseModels[releaseId] = structuredClone(state.model);
        state.revision += 1;
        return { ...projection(), release };
      }
      if (args.op === "select-binding") {
        const release = state.releases.find(item =>
          item.releaseId === args.releaseId);
        if (!release) throw new Error("missing release");
        state.binding = {
          schemaVersion: 1,
          bindingId: "binding:test",
          cardId: CARD_ID,
          bindingRevision: 1,
          status: "active",
          releaseRef: {
            releaseId: release.releaseId,
            releaseVersion: release.releaseVersion,
            releaseDigest: release.releaseDigest,
          },
          compatibility: {
            status: "ok",
            reasonCodes: [],
            checkedAt: 1,
            currentCardRevision: CARD_REVISION,
          },
          checkedSource: { cardRevision: CARD_REVISION },
          selectedAt: 1,
          updatedAt: 1,
        };
        state.revision += 1;
        return projection();
      }
      if (args.op === "archive-release" || args.op === "revoke-release") {
        const nextStatus = args.op === "archive-release" ? "archived" : "revoked";
        state.releases = state.releases.map(release =>
          release.releaseId === args.releaseId
            ? { ...release, lifecycleStatus: nextStatus }
            : release);
        state.revision += 1;
        return projection();
      }
      if (args.op === "read-release") {
        const release = state.releases.find(item =>
          item.releaseId === args.releaseId);
        if (!release) throw new Error("missing release");
        const model = state.releaseModels[release.releaseId] ?? state.model;
        const modelArtifact = release.payload.artifacts.find(item =>
          item.kind === "model");
        return {
          release: structuredClone(release),
          artifacts: {
            [modelArtifact.storageKey]: structuredClone(model),
            ["release-manifest:" + release.releaseId]: { modules: [] },
          },
        };
      }
      if (args.op === "preview") {
        if (preview !== null) {
          return structuredClone(
            typeof preview === "function"
              ? preview(args, structuredClone(state))
              : preview,
          );
        }
        return defaultPreview(args);
      }
      throw new Error("Unexpected Studio op: " + args.op);
    },
  };
  const react = fakeReact();
  const props = {
    tavernUi,
    React: react,
    pluginName: "flyleaf-workbench",
    cardId: CARD_ID,
    gameId: "game:test",
    cards: [{
      cardId: CARD_ID,
      name: "测试卡",
      fileName: "test.json",
      imageUrl: "/api/dsh-tavern/cards/cover.png",
    }],
    close: () => { closed.count += 1; },
  };
  return {
    react,
    props,
    calls,
    closed,
    state,
    async render() {
      return react.render(ProgramStudioWorkspace, props);
    },
    async openStep(number) {
      const tree = await this.render();
      const button = findElement(tree, node =>
        node.type === "button"
        && node.props?.["data-studio-step"] === number);
      const available = findElements(tree, node =>
        node.type === "button" && node.props?.["data-studio-step"] !== undefined)
        .map(node => node.props["data-studio-step"]);
      assert.ok(
        button,
        "step button " + number + " should exist; got " + JSON.stringify(available)
          + " / " + textOf(tree).slice(0, 160),
      );
      button.props.onClick();
      return this.render();
    },
    lastCall(op) {
      return calls.filter(call => call.args.op === op).at(-1) ?? null;
    },
  };
}

test("Studio workspace loads real projections and never uses mock card content", async () => {
  const harness = createHarness();
  const tree = await harness.render();
  const text = textOf(tree);
  assert.match(text, /测试卡/);
  assert.match(text, /已与草稿同步/);
  assert.match(text, /来源集合/);
  assert.equal(text.includes("自动保存"), false);
  assert.equal(text.includes("雾港来信"), false);
  assert.equal(text.includes("Tide Engine"), false);
  assert.equal(harness.lastCall("read").args.cardId, CARD_ID);
});

test("Studio saves explicit draft payloads and clears presentation slots", async () => {
  const harness = createHarness();
  let tree = await harness.openStep(2);
  const nameInput = findElement(tree, node =>
    node.type === "input" && node.props?.value === "林舟");
  assert.ok(nameInput);
  nameInput.props.onChange({ target: { value: "新名字" } });
  tree = await harness.render();
  assert.match(textOf(tree), /有未保存修改/);
  const saveButton = findButton(tree, "保存草稿");
  saveButton.props.onClick();
  tree = await harness.render();
  const saveCall = harness.lastCall("save");
  assert.ok(saveCall);
  assert.equal(saveCall.args.expectedRevision, 2);
  assert.equal(saveCall.args.body.defaultTemplate.protagonist.displayName, "新名字");
  assert.equal(saveCall.args.body.presentation.themeId, "deep");
  assert.equal(saveCall.args.body.presentation.background.kind, "card-cover");
  assert.equal(saveCall.args.body.presentation.portraits.length, 1);
  assert.match(textOf(tree), /草稿已保存/);

  tree = await harness.openStep(4);
  const themeSelect = findElement(tree, node =>
    node.type === "select" && node.props?.value === "deep");
  assert.ok(themeSelect);
  themeSelect.props.onChange({ target: { value: "inherit" } });
  tree = await harness.render();
  const backgroundSelect = findElement(tree, node =>
    node.type === "select" && node.props?.value === "card-cover");
  backgroundSelect.props.onChange({ target: { value: "none" } });
  tree = await harness.render();
  const portraitArea = findElement(tree, node =>
    node.type === "textarea" && node.props?.value === "旧友");
  portraitArea.props.onChange({ target: { value: "" } });
  tree = await harness.render();
  const saveButtonAgain = findButton(
    findElement(tree, node => hasClass(node, "flyleaf-studio__workspace")),
    "保存草稿",
  );
  saveButtonAgain.props.onClick();
  tree = await harness.render();
  const cleared = harness.lastCall("save");
  assert.deepEqual(cleared.args.body.presentation, {
    schemaVersion: 1,
    themeId: "inherit",
    background: { kind: "none" },
    portraits: [],
  });
  assert.equal(harness.state.model.model.presentation, undefined);
});

test("Studio target selection is explicit, read-only until applied, and fail-closed when unavailable", async () => {
  const unavailableHarness = createHarness({
    targets: targetsFixture({
      status: "unavailable",
      reason: "当前生产组装未开放沙盘目标能力。",
      candidates: [],
    }),
  });
  let tree = await unavailableHarness.openStep(3);
  assert.match(textOf(tree), /目标能力 · unavailable/);
  assert.match(textOf(tree), /当前生产组装未开放沙盘目标能力/);
  assert.equal(unavailableHarness.lastCall("select-target"), null);
  assert.match(textOf(tree), /scene-core/);

  const harness = createHarness();
  tree = await harness.openStep(3);
  assert.match(textOf(tree), /adapter-life/);
  const inventoryToggle = findElement(tree, node =>
    node.type === "label"
    && hasClass(node, "flyleaf-studio__module-toggle")
    && textOf(node).includes("inventory"));
  assert.ok(inventoryToggle);
  const checkbox = findElement(inventoryToggle, node =>
    node.type === "input" && node.props?.type === "checkbox");
  checkbox.props.onChange({ target: { checked: true } });
  tree = await harness.render();
  const applyButton = findButton(tree, "应用目标能力");
  assert.ok(applyButton);
  applyButton.props.onClick();
  tree = await harness.render();
  const call = harness.lastCall("select-target");
  assert.ok(call);
  assert.equal(call.args.expectedRevision, 2);
  assert.equal(call.args.adapterId, "adapter-life");
  assert.deepEqual(call.args.enabledModuleIds, ["party", "inventory"]);
  assert.match(textOf(tree), /目标能力已应用/);
});

test("Studio blocks target changes while unsaved edits exist", async () => {
  const harness = createHarness();
  let tree = await harness.openStep(2);
  const nameInput = findElement(tree, node =>
    node.type === "input" && node.props?.value === "林舟");
  nameInput.props.onChange({ target: { value: "未保存" } });
  tree = await harness.openStep(3);
  const apply = findButton(tree, "应用目标能力");
  assert.ok(apply);
  assert.equal(apply.props.disabled, true);
  assert.match(textOf(tree), /先保存草稿，再切换目标能力/);
  assert.equal(harness.lastCall("select-target"), null);
});

test("Studio preview is read-only, calls preview RPC only, and keeps unsafe asset URLs out", async () => {
  const harness = createHarness();
  let tree = await harness.openStep(4);
  const previewCall = harness.lastCall("preview");
  assert.ok(previewCall);
  assert.deepEqual(previewCall.args, {
    op: "preview",
    cardId: CARD_ID,
    gameId: "game:test",
  });
  assert.equal(harness.calls.some(call =>
    call.name.includes("scene-runtime")), false);
  const text = textOf(tree);
  assert.match(text, /未创建 Session/);
  assert.match(text, /未写入 Runtime sidecar/);
  assert.match(text, /试读模式/);
  const disabledAction = findButton(tree, "推进故事");
  assert.ok(disabledAction);
  assert.equal(disabledAction.props.disabled, true);
  const safeImages = findElements(tree, node =>
    node.type === "img" && typeof node.props?.src === "string");
  assert.ok(safeImages.some(node =>
    node.props.src === "/api/dsh-tavern/cards/cover.png"));
  assert.ok(safeImages.some(node =>
    node.props.src === "/api/dsh-tavern/cast/friend.png"));

  const unsafeHarness = createHarness({
    preview(args) {
      return {
        schemaVersion: 1,
        available: true,
        cardId: CARD_ID,
        cardName: "测试卡",
        cardRevision: CARD_REVISION,
        source: "draft",
        release: null,
        modelRef: {
          modelId: "model:test",
          modelRevision: 1,
          modelDigest: MODEL_DIGEST,
        },
        engineProfileRef: baseModel().engineProfileRef,
        target: null,
        execution: {
          kind: "scene-core-reference",
          available: true,
          status: "reference-preview",
          reason: null,
        },
        defaultTemplate: baseModel().model.defaultTemplate,
        stateVariables: baseModel().model.stateVariables,
        modules: [],
        presentation: {
          schemaVersion: 1,
          themeId: "deep",
          background: {
            kind: "card-cover",
            status: "available",
            url: "javascript:alert(1)",
            mediaType: "text/html",
          },
          portraits: [{
            slotId: "portrait-1",
            characterName: "旧友",
            source: "cast-asset",
            status: "available",
            url: "https://evil.example/image.png",
          }],
        },
        warnings: [{
          code: "UNTRUSTED",
          message: "资产不可信",
        }],
        boundary: {
          previewOnly: true,
          persisted: false,
          sessionCreated: false,
          modelCalled: false,
          receiptGenerated: false,
        },
      };
    },
  });
  tree = await unsafeHarness.openStep(4);
  const unsafeNodes = findElements(tree, node =>
    (typeof node.props?.src === "string"
      && node.props.src.includes("javascript"))
    || (typeof node.props?.src === "string"
      && node.props.src.includes("evil.example"))
    || (typeof node.props?.style?.backgroundImage === "string"
      && node.props.style.backgroundImage.includes("javascript")));
  assert.equal(unsafeNodes.length, 0);
});

test("Studio exports config JSON and refuses unsaved exports", async () => {
  const harness = createHarness();
  const originalDocument = globalThis.document;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const blobs = [];
  let downloadedName = null;
  globalThis.document = {
    body: { appendChild() {} },
    head: { appendChild() {} },
    createElement(tag) {
      return {
        tagName: String(tag).toUpperCase(),
        href: "",
        download: "",
        rel: "",
        id: "",
        textContent: "",
        click() {
          if (tag === "a") downloadedName = this.download;
        },
        remove() {},
      };
    },
    getElementById() {
      return null;
    },
    querySelector() {
      return null;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  URL.createObjectURL = blob => {
    blobs.push(blob);
    return "blob:test-config";
  };
  URL.revokeObjectURL = () => {};
  try {
    let tree = await harness.render();
    findButton(tree, "导出当前配置").props.onClick();
    await new Promise(resolve => setImmediate(resolve));
    tree = await harness.render();
    const exportCall = harness.lastCall("export-config");
    assert.ok(exportCall);
    assert.deepEqual(exportCall.args, {
      op: "export-config",
      cardId: CARD_ID,
    });
    assert.match(downloadedName, /^flyleaf-program-config-/);
    assert.match(downloadedName, /\.json$/u);
    assert.equal(blobs.length, 1);
    const exported = JSON.parse(await blobs[0].text());
    assert.equal(exported.format, "flyleaf-program-config");
    assert.equal(exported.schemaVersion, 1);
    assert.ok(textOf(tree).includes("已导出扉页配置"));

    tree = await harness.openStep(2);
    const nameInput = findElement(tree, node =>
      node.type === "input" && node.props?.value === "林舟");
    nameInput.props.onChange({ target: { value: "未保存的名字" } });
    tree = await harness.openStep(1);
    const exportCount = harness.calls.filter(call =>
      call.args.op === "export-config").length;
    findButton(tree, "导出当前配置").props.onClick();
    await new Promise(resolve => setImmediate(resolve));
    tree = await harness.render();
    assert.equal(
      harness.calls.filter(call => call.args.op === "export-config").length,
      exportCount,
    );
    assert.ok(textOf(tree).includes("请先保存当前草稿，再导出当前配置"));
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    if (originalCreate === undefined) delete URL.createObjectURL;
    else URL.createObjectURL = originalCreate;
    if (originalRevoke === undefined) delete URL.revokeObjectURL;
    else URL.revokeObjectURL = originalRevoke;
  }
});

test("Studio previews config imports without writing, then applies only on explicit save", async () => {
  const harness = createHarness();
  const config = configFixture();
  const beforeDigest = harness.state.model.modelDigest;
  let tree = await harness.render();
  let input = findElement(tree, node =>
    node.props?.["data-studio-import-file"] === "true");
  assert.ok(input);
  input.props.onChange({
    target: {
      value: "C:\\fakepath\\config.json",
      files: [{
        size: JSON.stringify(config).length,
        async text() {
          return JSON.stringify(config);
        },
      }],
    },
  });
  for (let index = 0; index < 3; index += 1) {
    await new Promise(resolve => setImmediate(resolve));
  }
  tree = await harness.render();
  const previewCall = harness.lastCall("preview-config-import");
  assert.ok(previewCall);
  assert.deepEqual(previewCall.args, {
    op: "preview-config-import",
    cardId: CARD_ID,
    config,
  });
  assert.equal(harness.lastCall("apply-config-import"), null);
  assert.equal(harness.state.model.modelDigest, beforeDigest);
  const previewText = textOf(tree);
  assert.ok(previewText.includes("导入配置预览"));
  assert.ok(previewText.includes("未写入"));
  assert.ok(previewText.includes("保存为新草稿"));
  assert.ok(previewText.includes("取消导入"));

  findButton(tree, "取消导入").props.onClick();
  tree = await harness.render();
  assert.equal(textOf(tree).includes("导入配置预览"), false);
  assert.equal(harness.lastCall("apply-config-import"), null);

  input = findElement(tree, node =>
    node.props?.["data-studio-import-file"] === "true");
  input.props.onChange({
    target: {
      value: "",
      files: [{
        size: JSON.stringify(config).length,
        async text() {
          return JSON.stringify(config);
        },
      }],
    },
  });
  for (let index = 0; index < 3; index += 1) {
    await new Promise(resolve => setImmediate(resolve));
  }
  tree = await harness.render();
  findButton(tree, "保存为新草稿").props.onClick();
  for (let index = 0; index < 4; index += 1) {
    await new Promise(resolve => setImmediate(resolve));
  }
  tree = await harness.render();
  const applyCall = harness.lastCall("apply-config-import");
  assert.ok(applyCall);
  assert.equal(applyCall.args.expectedRevision, 2);
  assert.deepEqual(applyCall.args.config, config);
  assert.ok(textOf(tree).includes("已保存为新的可编辑草稿"));
  assert.equal(
    harness.state.model.model.allowedActions.includes("出门散步"),
    true,
  );
});

test("Studio config import works before a model exists and protects dirty drafts", async () => {
  const emptyHarness = createHarness({ model: null });
  let tree = await emptyHarness.render();
  assert.ok(findButton(tree, "导入配置"));
  assert.ok(findElement(tree, node =>
    node.props?.["data-studio-import-file"] === "true"));

  const harness = createHarness();
  const config = configFixture();
  tree = await harness.openStep(2);
  const nameInput = findElement(tree, node =>
    node.type === "input" && node.props?.value === "林舟");
  nameInput.props.onChange({ target: { value: "未保存的名字" } });
  tree = await harness.openStep(1);
  const input = findElement(tree, node =>
    node.props?.["data-studio-import-file"] === "true");
  input.props.onChange({
    target: {
      value: "",
      files: [{
        size: JSON.stringify(config).length,
        async text() {
          return JSON.stringify(config);
        },
      }],
    },
  });
  for (let index = 0; index < 3; index += 1) {
    await new Promise(resolve => setImmediate(resolve));
  }
  tree = await harness.render();
  findButton(tree, "保存为新草稿").props.onClick();
  tree = await harness.render();
  const dialog = findElement(tree, node =>
    node.props?.role === "alertdialog");
  assert.ok(dialog);
  assert.ok(textOf(dialog).includes("覆盖当前未保存修改"));
  assert.equal(harness.lastCall("apply-config-import"), null);
  findButton(dialog, "保存为新草稿").props.onClick();
  for (let index = 0; index < 4; index += 1) {
    await new Promise(resolve => setImmediate(resolve));
  }
  tree = await harness.render();
  assert.ok(harness.lastCall("apply-config-import"));
});

test("Studio build, publish, binding and lifecycle actions confirm and carry revisions", async () => {
  const harness = createHarness();
  let tree = await harness.openStep(5);
  const workspace = findElement(tree, node =>
    hasClass(node, "flyleaf-studio__workspace"));
  const buildButton = findButton(workspace, "构建当前模型");
  assert.ok(buildButton);
  buildButton.props.onClick();
  tree = await harness.render();
  let call = harness.lastCall("build");
  assert.deepEqual(call.args, {
    op: "build",
    cardId: CARD_ID,
    expectedRevision: 2,
  });
  assert.match(textOf(tree), /构建通过/);

  let releaseItem = findElement(tree, node =>
    hasClass(node, "flyleaf-studio__release-item"));
  const refreshedWorkspace = findElement(tree, node =>
    hasClass(node, "flyleaf-studio__workspace"));
  const publishButton = findButton(refreshedWorkspace, "发布为 Release");
  assert.ok(publishButton);
  assert.equal(publishButton.props.disabled, false);
  publishButton.props.onClick();
  tree = await harness.render();
  call = harness.lastCall("publish");
  assert.ok(call);
  assert.equal(call.args.expectedRevision, 3);
  assert.equal(call.args.buildId, "build:2");
  assert.match(textOf(tree), /已发布 Release 0.1.0/);

  releaseItem = findElement(tree, node =>
    hasClass(node, "flyleaf-studio__release-item"));
  assert.ok(releaseItem);
  const bindButton = findButton(releaseItem, "设为下一局默认");
  bindButton.props.onClick();
  tree = await harness.render();
  call = harness.lastCall("select-binding");
  assert.ok(call);
  assert.equal(call.args.expectedRevision, 4);
  assert.match(textOf(tree), /当前 Binding/);

  releaseItem = findElement(tree, node =>
    hasClass(node, "flyleaf-studio__release-item"));
  const archiveButton = findButton(releaseItem, "归档");
  archiveButton.props.onClick();
  tree = await harness.render();
  assert.equal(harness.lastCall("archive-release"), null);
  const confirm = findElement(tree, node =>
    node.props?.role === "alertdialog");
  assert.ok(confirm);
  assert.match(textOf(confirm), /归档 Release 0.1.0/);
  const confirmButton = findButton(confirm, "归档");
  confirmButton.props.onClick();
  tree = await harness.render();
  call = harness.lastCall("archive-release");
  assert.ok(call);
  assert.equal(call.args.expectedRevision, 5);
  assert.equal(call.args.releaseId, "release:1");
  assert.match(textOf(tree), /已归档/);

  const detailButton = findButton(tree, "查看详情");
  detailButton.props.onClick();
  tree = await harness.render();
  assert.ok(harness.lastCall("read-release"));
  assert.match(textOf(tree), /与当前模型的差异/);
});

test("Studio helpers preserve suffix controls and compute module summaries", () => {
  const model = targetModel();
  const draft = studioDraftFromModel(model);
  assert.equal(studioDraftDirty(model, draft), false);
  draft.allowedActions = "观察环境\n交谈";
  draft.presentationTheme = "inherit";
  draft.presentationBackground = "none";
  draft.portraitNames = "";
  const body = studioBodyFromDraft(model, draft);
  assert.deepEqual(body.allowedActions, ["观察环境", "交谈"]);
  assert.deepEqual(body.presentation.portraits, []);
  assert.equal(studioDraftDirty(model, draft), true);
  const modules = studioModuleSummaries(model);
  assert.equal(modules.length, 2);
  assert.equal(modules[0].readbackFields.has("members"), true);
  assert.equal(studioCompareModels(model, model)[0], "与当前模型摘要完全一致。");
  assert.match(STUDIO_STYLES, /\.flyleaf-studio \{/);
  assert.equal(/(^|\n)body\s*\{/.test(STUDIO_STYLES), false);
});

test("openProgramStudioWorkspace opens one dismissible-false overlay and cleans up", async () => {
  const overlays = [];
  const tavernUi = {
    async callHost() {
      throw new Error("not called");
    },
    openOverlay(input) {
      const record = {
        input,
        closed: false,
        close() {
          if (record.closed) return;
          record.closed = true;
          input.onClose?.();
        },
      };
      overlays.push(record);
      return { close: () => record.close() };
    },
  };
  const react = fakeReact();
  let closed = 0;
  const handle = openProgramStudioWorkspace({
    tavernUi,
    React: react,
    pluginName: "flyleaf-workbench",
    cardId: CARD_ID,
    gameId: "game:test",
    cards: [],
    onClose: () => { closed += 1; },
  });
  assert.equal(overlays.length, 1);
  assert.equal(overlays[0].input.gameId, "game:test");
  assert.equal(overlays[0].input.dismissible, false);
  const element = overlays[0].input.render({
    gameId: "game:test",
    close: () => handle.close(),
  });
  assert.equal(element.type, ProgramStudioWorkspace);
  assert.equal(element.props.cardId, CARD_ID);
  handle.close();
  assert.equal(overlays[0].closed, true);
  assert.equal(closed, 1);
  assert.equal(handle.active, false);

  assert.throws(
    () => openProgramStudioWorkspace({
      tavernUi: { callHost() {} },
      React: react,
      pluginName: "flyleaf-workbench",
      cardId: CARD_ID,
    }),
    error => error.code === "PROGRAM_STUDIO_OVERLAY_UNAVAILABLE",
  );
});
