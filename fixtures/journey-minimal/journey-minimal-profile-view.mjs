const JOURNEY_PROFILE_ID = "journey-minimal";
const JOURNEY_MODULE_ID = "journey-minimal-state";
const JOURNEY_PLAYER_ID = "journey-player";
const CARD_WORLD_SOURCE_ID = "target-card";
const OPENING_STEPS = Object.freeze([
  {
    id: "world",
    label: "世界",
    title: "先确认这一局使用的世界来源",
    description: "可用来源由当前人物卡或已安装的世界包提供，不把题材名称写死在通用入口中。",
  },
  {
    id: "depth",
    label: "范围",
    title: "决定这一局需要填写多少",
    description: "填写范围控制实际显示的模块；自动识别、手动填写和随机补全属于另一种选择。",
  },
  {
    id: "scene",
    label: "开局",
    title: "选择故事从哪一刻开始",
    description: "从人物卡开场、本局资料和玩家角色中填写会真正进入运行期开局的内容。",
  },
  {
    id: "review",
    label: "确认",
    title: "检查这一局的开局约定",
    description: "确认世界来源、填写范围、内容偏好、开场段落和玩家初始状态。",
  },
]);
const OPENING_DEPTH_OPTIONS = Object.freeze({
  quick: {
    id: "quick",
    label: "快速开始",
    description: "选择开场和称呼，其他内容沿用卡片与宿主原有设置。",
    modules: ["identity"],
  },
  standard: {
    id: "standard",
    label: "标准",
    description: "补充玩家身份、关键关系，并选择这一局需要带入的世界书资料。",
    modules: ["identity", "relationship", "materials"],
  },
  full: {
    id: "full",
    label: "完整",
    description: "开放玩家身份、关系、资料和开场注记，适合认真设计新开局。",
    modules: ["identity", "relationship", "materials", "notes"],
  },
  custom: {
    id: "custom",
    label: "自定义模块",
    description: "手动选择身份、关系、资料和注记中的一部分。",
    modules: [],
  },
});
const OPENING_MODULE_OPTIONS = Object.freeze([
  { id: "identity", label: "玩家身份" },
  { id: "relationship", label: "关键关系" },
  { id: "materials", label: "本局资料" },
  { id: "notes", label: "开局注记" },
]);
const CONTENT_PREFERENCES = Object.freeze({
  general: {
    id: "general",
    label: "基础内容",
    description: "不启用成人扩展；基础开局能力保持完整。",
  },
  adult: {
    id: "adult",
    label: "成人内容",
    description: "作为独立内容偏好保存；仅追加当前 Profile 允许的成人模块。",
  },
});

function openingPlanFromDraft(draft) {
  const source = draft?.initialConditions?.openingPlan;
  const depth = Object.hasOwn(OPENING_DEPTH_OPTIONS, source?.configurationDepth)
    ? source.configurationDepth
    : "standard";
  const contentPreference = Object.hasOwn(CONTENT_PREFERENCES, source?.contentPreference)
    ? source.contentPreference
    : "general";
  const modules = Array.isArray(source?.modules)
    ? source.modules.filter(module =>
        OPENING_MODULE_OPTIONS.some(option => option.id === module))
    : [...OPENING_DEPTH_OPTIONS[depth].modules];
  return {
    worldSourceId: typeof source?.worldSourceId === "string" && source.worldSourceId.trim()
      ? source.worldSourceId
      : CARD_WORLD_SOURCE_ID,
    worldSourceLabel: typeof source?.worldSourceLabel === "string"
      ? source.worldSourceLabel
      : "",
    configurationDepth: depth,
    contentPreference,
    modules: [...new Set(modules)],
    playerRole: typeof source?.playerRole === "string" ? source.playerRole : "",
    companionRelationship: typeof source?.companionRelationship === "string"
      ? source.companionRelationship
      : "",
  };
}

function worldSourceOptions({ targetCard, worldSources } = {}) {
  const options = [{
    id: CARD_WORLD_SOURCE_ID,
    kind: "target-card",
    label: targetCard?.name
      ? targetCard.name + " · 当前卡世界"
      : "当前人物卡世界",
    description: "沿用当前人物卡已经声明的人物、场景、世界书与叙事规则。",
  }];
  for (const source of Array.isArray(worldSources) ? worldSources : []) {
    if (!source
      || typeof source.id !== "string"
      || !source.id.trim()
      || source.id === CARD_WORLD_SOURCE_ID
      || typeof source.label !== "string"
      || !source.label.trim()) {
      continue;
    }
    options.push({
      id: source.id.trim(),
      kind: typeof source.kind === "string" && source.kind.trim()
        ? source.kind.trim()
        : "world-pack",
      label: source.label.trim(),
      description: typeof source.description === "string"
        ? source.description.trim()
        : "使用这个来源提供的世界规则与默认开局内容。",
    });
  }
  return options;
}

function selectedModulesForDepth(depth, customModules) {
  return depth === "custom"
    ? [...new Set(customModules)]
    : [...OPENING_DEPTH_OPTIONS[depth].modules];
}

function renderJourneyMaterialPicker({
  h,
  args,
  disabled,
  materialCatalog,
  materialEntries,
  selectedMaterials,
  expandedMaterialId,
  loadingMaterialId,
  loadMaterialEntries,
  toggleMaterialEntry,
  selectedMaterialCount,
}) {
  return h("section", {
    className: "flyleaf-opening-materials",
    "aria-label": "本局世界书资料",
  },
    h("div", { className: "flyleaf-opening-materials__head" },
      h("div", null,
        h("span", null, "本局资料"),
        h("h3", null, "人物卡与世界书"),
        h("p", null,
          "不挑选时继续沿用宿主原有的世界书设置。展开一本世界书，只选择这一局真正需要带入故事的条目。",
        ),
      ),
      h("strong", null,
        selectedMaterialCount
          ? "已选 " + selectedMaterialCount + " 条"
          : "沿用宿主设置",
      ),
    ),
    loadingMaterialId
      ? h("p", {
          className: "flyleaf-opening-materials__status",
          role: "status",
        }, "正在读取世界书条目…")
      : null,
    !materialCatalog
      ? h("p", {
          className: "flyleaf-opening-materials__status",
          role: "status",
        }, typeof args.readMaterialCatalog === "function"
          ? "正在读取资料目录…"
          : "当前宿主没有提供世界书资料目录。")
      : null,
    materialCatalog?.worldbooks?.length
      ? h("div", { className: "flyleaf-opening-material-list" },
          materialCatalog.worldbooks.map(source => {
            const loaded = materialEntries[source.sourceId];
            const selectedForSource = selectedMaterials[source.sourceId] || [];
            const expanded = expandedMaterialId === source.sourceId;
            return h("article", {
              key: source.sourceId,
              className: "flyleaf-opening-material",
              "data-source-id": source.sourceId,
            },
              h("button", {
                type: "button",
                className: "flyleaf-opening-material__toggle",
                "aria-expanded": expanded,
                disabled,
                onClick: () => void loadMaterialEntries(source.sourceId),
              },
                h("span", { className: "flyleaf-opening-material__identity" },
                  h("strong", null, source.name || "未命名世界书"),
                  h("small", null,
                    (source.currentCardEmbedded
                      ? "当前人物卡内嵌"
                      : source.globalEnabled
                        ? "DSH 全局世界书"
                        : "DSH 世界书")
                    + " · "
                    + source.enabledCount
                    + " / "
                    + source.entryCount
                    + " 条启用",
                  ),
                ),
                h("span", { className: "flyleaf-opening-material__action" },
                  selectedForSource.length
                    ? "已选 " + selectedForSource.length + " 条"
                    : expanded ? "收起" : "查看条目",
                ),
              ),
              expanded
                ? h("div", { className: "flyleaf-opening-material__entries" },
                    loadingMaterialId === source.sourceId
                      ? h("p", { role: "status" }, "正在读取这本世界书…")
                      : loaded?.entries?.length
                        ? loaded.entries.map(entry => {
                            const checked = selectedForSource.some(
                              candidate => candidate.entryId === entry.entryId,
                            );
                            return h("button", {
                              key: entry.entryId,
                              type: "button",
                              className: "flyleaf-opening-material-entry",
                              role: "checkbox",
                              "aria-checked": checked,
                              disabled: disabled || entry.enabled === false || !entry.preview,
                              onClick: () => toggleMaterialEntry(source, entry),
                            },
                              h("span", null,
                                h("strong", null, entry.title),
                                h("small", null,
                                  entry.enabled === false
                                    ? "原世界书中已禁用"
                                    : entry.constant
                                      ? "常驻资料"
                                      : "按原世界书规则触发",
                                ),
                              ),
                              h("p", null,
                                entry.preview
                                  || "该条目没有可预览的正文。",
                              ),
                              h("em", null,
                                entry.contentOmitted
                                  ? "仅显示预览，共 " + entry.contentLength + " 字"
                                  : "全文预览",
                              ),
                            );
                          })
                        : h("p", null, "这本世界书没有可读取的条目。"),
                    loaded?.truncated
                      ? h("p", { role: "status" },
                          "条目过多，仅显示前 " + loaded.returnedEntryCount + " 条。",
                        )
                      : null,
                  )
                : null,
            );
          }),
        )
      : materialCatalog
        ? h("p", {
            className: "flyleaf-opening-materials__status",
          }, "宿主目前没有可列入本局的世界书。")
        : null,
  );
}

function journeyDraft({
  args,
  displayName,
  openingId,
  openingNote,
  openingPlan,
  materialSources = [],
}) {
  const depth = Object.hasOwn(OPENING_DEPTH_OPTIONS, openingPlan?.configurationDepth)
    ? openingPlan.configurationDepth
    : "standard";
  const contentPreference = Object.hasOwn(
    CONTENT_PREFERENCES,
    openingPlan?.contentPreference,
  )
    ? openingPlan.contentPreference
    : "general";
  const modules = selectedModulesForDepth(
    depth,
    Array.isArray(openingPlan?.modules) ? openingPlan.modules : [],
  );
  return {
    draftId: args.draft?.draftId || args.draftIdFactory(),
    openingSessionId: args.state.openingSession.openingSessionId,
    profileRef: {
      id: args.selectedProfile.id,
      version: args.selectedProfile.version,
    },
    enabledModules: [JOURNEY_MODULE_ID],
    modules: {
      [JOURNEY_MODULE_ID]: {
        openingId,
        openingNote: String(openingNote || "").trim(),
      },
    },
    entities: {
      instantiate: [{
        localId: JOURNEY_PLAYER_ID,
        kind: "person",
        schemaVersion: 1,
        data: {
          displayName: String(displayName || "").trim() || "你",
        },
      }],
      referenceOnly: [],
    },
    initialConditions: {
      openingPlan: {
        schemaVersion: 1,
        worldSourceId: typeof openingPlan?.worldSourceId === "string"
          ? openingPlan.worldSourceId
          : CARD_WORLD_SOURCE_ID,
        worldSourceLabel: String(openingPlan?.worldSourceLabel || "").trim(),
        configurationDepth: depth,
        contentPreference,
        modules,
        playerRole: String(openingPlan?.playerRole || "").trim(),
        companionRelationship: String(
          openingPlan?.companionRelationship || "",
        ).trim(),
      },
    },
    customData: {
      configuration: {
        textReferences: [],
        structuredReferences: [],
      },
    },
    sources: structuredClone(materialSources),
  };
}

function materialSelectionFromDraft(draft) {
  const selected = {};
  for (const source of Array.isArray(draft?.sources) ? draft.sources : []) {
    if (!source || typeof source.sourceId !== "string") continue;
    selected[source.sourceId] = Array.isArray(source.entryRefs)
      ? source.entryRefs.filter(entry =>
          entry
          && typeof entry.entryId === "string"
          && typeof entry.title === "string")
        .map(entry => ({
          entryId: entry.entryId,
          sourceUid: entry.sourceUid,
          ref: entry.ref,
          title: entry.title,
          payloadDigest: entry.payloadDigest,
        }))
      : [];
  }
  return selected;
}

function materialSourcesForDraft({ catalog, entriesBySource, selectedEntries }) {
  const sources = [];
  for (const source of Array.isArray(catalog?.worldbooks) ? catalog.worldbooks : []) {
    const selected = Array.isArray(selectedEntries?.[source.sourceId])
      ? selectedEntries[source.sourceId]
      : [];
    if (!selected.length) continue;
    const loaded = entriesBySource?.[source.sourceId];
    sources.push({
      sourceId: source.sourceId,
      kind: source.kind,
      path: source.path,
      ...(loaded?.source?.revision === undefined
        && source.revision === undefined
        ? {}
        : { revision: loaded?.source?.revision ?? source.revision }),
      ...(loaded?.source?.payloadDigest === undefined
        ? {}
        : { payloadDigest: loaded.source.payloadDigest }),
      entryRefs: selected.map(entry => ({
        entryId: entry.entryId,
        ...(entry.sourceUid === undefined ? {} : { sourceUid: entry.sourceUid }),
        ...(entry.ref === undefined ? {} : { ref: entry.ref }),
        title: entry.title,
        ...(entry.payloadDigest === undefined
          ? {}
          : { payloadDigest: entry.payloadDigest }),
      })),
    });
  }
  return sources;
}

export function renderTestProfileDraftWorkspace(args) {
  if (args.selectedProfile?.id !== JOURNEY_PROFILE_ID) {
    throw new Error("UNSUPPORTED_TEST_PROFILE");
  }
  const { React, draft, busy, saveDraft, startInitialization } = args;
  const h = React.createElement;
  const initialOpeningPlan = openingPlanFromDraft(draft);
  const [step, setStep] = React.useState(0);
  const [worldSourceId, setWorldSourceId] = React.useState(
    initialOpeningPlan.worldSourceId,
  );
  const [configurationDepth, setConfigurationDepth] = React.useState(
    initialOpeningPlan.configurationDepth,
  );
  const [contentPreference, setContentPreference] = React.useState(
    initialOpeningPlan.contentPreference,
  );
  const [customModules, setCustomModules] = React.useState(
    initialOpeningPlan.modules,
  );
  const [displayName, setDisplayName] = React.useState(
    draft?.entities?.instantiate?.[0]?.data?.displayName || "你",
  );
  const [openingId, setOpeningId] = React.useState(
    draft?.modules?.[JOURNEY_MODULE_ID]?.openingId || "primary",
  );
  const [openingNote, setOpeningNote] = React.useState(
    draft?.modules?.[JOURNEY_MODULE_ID]?.openingNote || "",
  );
  const [playerRole, setPlayerRole] = React.useState(
    initialOpeningPlan.playerRole,
  );
  const [companionRelationship, setCompanionRelationship] = React.useState(
    initialOpeningPlan.companionRelationship,
  );
  const [materialCatalog, setMaterialCatalog] = React.useState(null);
  const [materialEntries, setMaterialEntries] = React.useState({});
  const [selectedMaterials, setSelectedMaterials] = React.useState(
    materialSelectionFromDraft(draft),
  );
  const [expandedMaterialId, setExpandedMaterialId] = React.useState("");
  const [loadingMaterialId, setLoadingMaterialId] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState("");
  const disabled = busy || pending;
  const targetCard = args.state?.openingSession?.targetCard || {};
  const identity = targetCard.identity || {};
  const availableWorldSources = worldSourceOptions({
    targetCard,
    worldSources: args.worldSources,
  });
  const selectedWorldSource = availableWorldSources.find(
    source => source.id === worldSourceId,
  ) || availableWorldSources[0];
  const selectedModules = selectedModulesForDepth(
    configurationDepth,
    customModules,
  );
  const description = typeof identity.description === "string"
    ? identity.description.trim()
    : "";
  const worldbookTitles = Array.isArray(identity.worldbookTitles)
    ? identity.worldbookTitles.filter(title =>
        typeof title === "string" && title.trim())
    : [];
  const openingOptions = Array.isArray(identity.openingOptions)
    ? identity.openingOptions.filter(option =>
        option
        && typeof option.id === "string"
        && typeof option.label === "string"
        && typeof option.preview === "string")
    : [];
  const selectedOpening = openingOptions.find(option => option.id === openingId)
    || openingOptions[0]
    || null;
  const selectedMaterialCount = Object.values(selectedMaterials)
    .reduce((count, entries) =>
      count + (Array.isArray(entries) ? entries.length : 0), 0);
  const currentMaterialSources = materialCatalog
    ? materialSourcesForDraft({
        catalog: materialCatalog,
        entriesBySource: materialEntries,
        selectedEntries: selectedMaterials,
      })
    : Array.isArray(draft?.sources)
      ? structuredClone(draft.sources)
      : [];
  const selectedMaterialLabels = currentMaterialSources.flatMap(source =>
    Array.isArray(source.entryRefs)
      ? source.entryRefs.map(entry => ({
          key: source.sourceId + ":" + entry.entryId,
          title: entry.title,
        }))
      : []);
  const stepDefinition = OPENING_STEPS[step];
  const openingPlan = {
    worldSourceId: selectedWorldSource?.id || CARD_WORLD_SOURCE_ID,
    worldSourceLabel: selectedWorldSource?.label || "",
    configurationDepth,
    contentPreference,
    modules: selectedModules,
    playerRole,
    companionRelationship,
  };

  React.useEffect(() => {
    let active = true;
    if (typeof args.readMaterialCatalog !== "function") return undefined;
    args.readMaterialCatalog().then(next => {
      if (active) setMaterialCatalog(next);
    }).catch(cause => {
      if (active) setError(cause?.message || String(cause));
    });
    return () => { active = false; };
  }, [args.state?.openingSession?.openingSessionId]);

  const loadMaterialEntries = async sourceId => {
    if (expandedMaterialId === sourceId) {
      setExpandedMaterialId("");
      return;
    }
    setExpandedMaterialId(sourceId);
    if (materialEntries[sourceId] || typeof args.readMaterialSource !== "function") {
      return;
    }
    setLoadingMaterialId(sourceId);
    setError("");
    try {
      const result = await args.readMaterialSource(sourceId);
      setMaterialEntries(current => ({
        ...current,
        [sourceId]: result,
      }));
    } catch (cause) {
      setExpandedMaterialId("");
      setError(cause?.message || String(cause));
    } finally {
      setLoadingMaterialId("");
    }
  };

  const toggleMaterialEntry = (source, entry) => {
    if (entry.enabled === false || !entry.preview) return;
    setSelectedMaterials(current => {
      const existing = Array.isArray(current[source.sourceId])
        ? current[source.sourceId]
        : [];
      const selected = existing.some(candidate =>
        candidate.entryId === entry.entryId);
      return {
        ...current,
        [source.sourceId]: selected
          ? existing.filter(candidate => candidate.entryId !== entry.entryId)
          : [...existing, entry],
      };
    });
  };

  const toggleCustomModule = moduleId => {
    setCustomModules(current => current.includes(moduleId)
      ? current.filter(candidate => candidate !== moduleId)
      : [...current, moduleId]);
  };

  const buildCurrentDraft = () => journeyDraft({
    args,
    displayName,
    openingId: selectedOpening?.id || "primary",
    openingNote,
    openingPlan,
    materialSources: currentMaterialSources,
  });

  const save = async () => {
    setPending(true);
    setError("");
    try {
      await saveDraft(buildCurrentDraft());
    } catch (cause) {
      setError(cause?.message || String(cause));
    } finally {
      setPending(false);
    }
  };

  const start = async () => {
    setPending(true);
    setError("");
    try {
      await saveDraft(buildCurrentDraft());
      await startInitialization();
    } catch (cause) {
      setError(cause?.message || String(cause));
    } finally {
      setPending(false);
    }
  };

  const worldPanel = h("section", {
    className: "flyleaf-workspace__panel",
    "data-opening-entry-panel": "world",
  },
    h("div", { className: "flyleaf-workspace__section-head" },
      h("span", null, "世界来源"),
      h("p", null,
        "这里列出当前卡和已注册世界包提供的能力。题材分类与显示名称来自各自定义，产品二不内置固定清单。",
      ),
    ),
    h("div", {
      className: "flyleaf-workspace__presets",
      role: "radiogroup",
      "aria-label": "选择世界来源",
    }, availableWorldSources.map(source => h("button", {
      key: source.id,
      type: "button",
      role: "radio",
      className: "flyleaf-workspace__preset",
      "aria-checked": selectedWorldSource?.id === source.id,
      "aria-pressed": selectedWorldSource?.id === source.id,
      "data-world-source-id": source.id,
      disabled,
      onClick: () => setWorldSourceId(source.id),
    },
      h("span", {
        className: "flyleaf-workspace__preset-icon",
        "aria-hidden": "true",
      }, source.kind === "target-card" ? "卡" : "包"),
      h("strong", null, source.label),
      h("small", null, source.description),
    ))),
    h("div", { className: "flyleaf-opening-entry__notice" },
      h("strong", null, "当前世界来源"),
      h("p", null,
        selectedWorldSource?.description
          || "沿用当前人物卡所声明的世界。",
      ),
    ),
  );

  const depthPanel = h("section", {
    className: "flyleaf-workspace__panel",
    "data-opening-entry-panel": "depth",
  },
    h("div", { className: "flyleaf-workspace__presets" },
      Object.values(OPENING_DEPTH_OPTIONS).map(option => h("button", {
        key: option.id,
        type: "button",
        className: "flyleaf-workspace__preset",
        "aria-pressed": configurationDepth === option.id,
        "data-configuration-depth": option.id,
        disabled,
        onClick: () => setConfigurationDepth(option.id),
      },
        h("span", {
          className: "flyleaf-workspace__preset-icon",
          "aria-hidden": "true",
        }, option.id === "quick"
          ? "↗"
          : option.id === "standard"
            ? "▤"
            : option.id === "full"
              ? "▥"
              : "＋"),
        h("strong", null, option.label),
        h("small", null, option.description),
      )),
    ),
    h("div", { className: "flyleaf-opening-entry__modules" },
      h("span", null,
        configurationDepth === "custom" ? "选择启用的开局模块" : "本次预计启用",
      ),
      h("div", null,
        configurationDepth === "custom"
          ? OPENING_MODULE_OPTIONS.map(option => h("button", {
              key: option.id,
              type: "button",
              role: "checkbox",
              "aria-checked": selectedModules.includes(option.id),
              "aria-pressed": selectedModules.includes(option.id),
              disabled,
              onClick: () => toggleCustomModule(option.id),
            }, option.label))
          : OPENING_MODULE_OPTIONS
              .filter(option => selectedModules.includes(option.id))
              .map(option => h("em", { key: option.id }, option.label)),
      ),
    ),
    h("div", { className: "flyleaf-opening-entry__content-preference" },
      h("div", null,
        h("strong", null, "内容偏好"),
        h("p", null, "成人内容是独立开关，不改变世界来源和填写范围。"),
      ),
      h("label", { className: "flyleaf-opening-entry__switch" },
        h("input", {
          type: "checkbox",
          checked: contentPreference === "adult",
          disabled,
          onChange: event => setContentPreference(
            event.target.checked ? "adult" : "general",
          ),
        }),
        h("span", null,
          contentPreference === "adult" ? "成人内容已开启" : "基础内容",
        ),
      ),
    ),
    h("div", { className: "flyleaf-opening-entry__notice" },
      h("strong", null, "字段来源"),
      h("p", null,
        "人物卡中已经存在的开场、简介和世界书标题会自动读取；其余字段由你填写。随机补全尚不进入本局 Draft。",
      ),
    ),
  );

  const openingControls = openingOptions.length
    ? h("div", {
        className: "flyleaf-opening-options",
        role: "radiogroup",
        "aria-label": "选择开场段落",
      }, openingOptions.map((option, index) => h("button", {
        key: option.id,
        type: "button",
        role: "radio",
        className: "flyleaf-opening-option",
        "aria-checked": selectedOpening?.id === option.id,
        "data-opening-option-id": option.id,
        disabled,
        onClick: () => setOpeningId(option.id),
      },
        h("span", { className: "flyleaf-opening-option__index" },
          String(index + 1).padStart(2, "0"),
        ),
        h("strong", null, option.label),
        h("p", null, option.preview),
        h("small", null,
          selectedOpening?.id === option.id ? "已选择这一段" : "选择从这里开始",
        ),
      )))
    : h("div", { className: "flyleaf-opening-option-empty" },
        h("strong", null, "这张人物卡没有可读取的开场段落"),
        h("p", null, "仍可继续，但运行时会使用原卡的默认开场。"),
      );

  const playerFields = [
    h("label", { key: "display-name" },
      h("span", null, "故事里的人怎么称呼你"),
      h("input", {
        value: displayName,
        disabled,
        maxLength: 80,
        onChange: event => setDisplayName(event.target.value),
      }),
    ),
    selectedModules.includes("identity")
      ? h("label", { key: "player-role" },
          h("span", null, "这一局的身份"),
          h("input", {
            value: playerRole,
            disabled,
            maxLength: 120,
            placeholder: "可以留空，由原卡与当前情境决定",
            onChange: event => setPlayerRole(event.target.value),
          }),
        )
      : null,
    selectedModules.includes("relationship")
      ? h("label", { key: "companion-relationship" },
          h("span", null, "与主要人物的关系"),
          h("input", {
            value: companionRelationship,
            disabled,
            maxLength: 120,
            placeholder: "可以留空，保持当前卡未明状态",
            onChange: event => setCompanionRelationship(event.target.value),
          }),
        )
      : null,
  ];

  const scenePanel = h("section", {
    className: "flyleaf-workspace__panel",
    "data-opening-entry-panel": "scene",
  },
    h("div", { className: "flyleaf-opening-choice-layout" },
      h("section", {
        className: "flyleaf-opening-choice-main",
        "aria-label": "原卡开场段落",
      },
        h("div", { className: "flyleaf-workspace__section-head" },
          h("span", null, "开局情境"),
          h("p", null,
            "开场文字直接来自当前人物卡，并成为这一局的第一段叙事上下文。",
          ),
        ),
        openingControls,
        h("div", {
          className: "flyleaf-opening-advanced__fields flyleaf-opening-entry__player-fields",
        }, playerFields),
        selectedModules.includes("notes")
          ? h("label", { className: "flyleaf-opening-entry__note-field" },
              h("span", null, "希望叙事额外注意什么（选填）"),
              h("textarea", {
                value: openingNote,
                disabled,
                maxLength: 280,
                rows: 3,
                placeholder: "例如：先不要主动说出那封信。",
                onChange: event => setOpeningNote(event.target.value),
              }),
            )
          : null,
      ),
      h("aside", {
        className: "flyleaf-opening-summary",
        "aria-label": "本局开场摘要",
      },
        h("span", { className: "flyleaf-opening-summary__kicker" }, "SCENE PREVIEW"),
        h("h3", null, selectedOpening?.label || "原卡默认开场"),
        h("p", null,
          selectedOpening?.preview
            || "运行时会使用当前人物卡的默认开场。",
        ),
        h("dl", null,
          h("div", null,
            h("dt", null, "玩家"),
            h("dd", null, displayName || "你"),
          ),
          h("div", null,
            h("dt", null, "身份"),
            h("dd", null, playerRole || "保持未定"),
          ),
          h("div", null,
            h("dt", null, "关系"),
            h("dd", null, companionRelationship || "沿用原卡"),
          ),
        ),
      ),
    ),
    selectedModules.includes("materials")
      ? renderJourneyMaterialPicker({
          h,
          args,
          disabled,
          materialCatalog,
          materialEntries,
          selectedMaterials,
          expandedMaterialId,
          loadingMaterialId,
          loadMaterialEntries,
          toggleMaterialEntry,
          selectedMaterialCount,
        })
      : h("div", { className: "flyleaf-opening-entry__notice" },
          h("strong", null, "本局资料"),
          h("p", null,
            "快速开始不在本局内单独重选世界书，继续使用宿主当前设置。",
          ),
        ),
  );

  const reviewPanel = h("section", {
    className: "flyleaf-workspace__panel",
    "data-opening-entry-panel": "review",
  },
    h("div", { className: "flyleaf-workspace__review-grid" },
      h("article", null,
        h("span", null, "世界来源"),
        h("strong", null, selectedWorldSource?.label || "当前人物卡世界"),
        h("p", null, selectedWorldSource?.description || ""),
      ),
      h("article", null,
        h("span", null, "填写范围"),
        h("strong", null, OPENING_DEPTH_OPTIONS[configurationDepth].label),
        h("p", null,
          selectedModules.map(moduleId =>
            OPENING_MODULE_OPTIONS.find(option => option.id === moduleId)?.label
          ).filter(Boolean).join("、") || "仅保留最少量开局内容",
        ),
      ),
      h("article", null,
        h("span", null, "内容偏好"),
        h("strong", null, CONTENT_PREFERENCES[contentPreference].label),
        h("p", null, CONTENT_PREFERENCES[contentPreference].description),
      ),
      h("article", null,
        h("span", null, "开场段落"),
        h("strong", null, selectedOpening?.label || "原卡默认开场"),
        h("p", null, selectedOpening?.preview || ""),
      ),
      h("article", null,
        h("span", null, "玩家"),
        h("strong", null, displayName || "你"),
        h("p", null, [
          playerRole || "身份保持未定",
          companionRelationship || "关系沿用原卡",
        ].join(" · ")),
      ),
      h("article", null,
        h("span", null, "叙事资料"),
        h("strong", null,
          selectedMaterialCount
            ? "本局已选 " + selectedMaterialCount + " 条"
            : "宿主原有设置",
        ),
        h("p", null,
          selectedMaterialLabels.length
            ? selectedMaterialLabels.slice(0, 5).map(item => item.title).join("、")
            : worldbookTitles.slice(0, 5).join("、")
              || "由人物卡与宿主提供",
        ),
      ),
    ),
    h("div", { className: "flyleaf-workspace__validation" },
      h("p", null, "✓ 世界来源来自当前卡或已注册世界包"),
      h("p", null, "✓ 未启用模块不会进入本局资料"),
      h("p", null, "✓ 成人内容是独立偏好，并沿用同一份人物资料"),
    ),
  );

  return h("section", {
    className: "flyleaf-workspace flyleaf-opening-entry-workspace",
    "aria-label": "通用开局入口",
    "data-opening-workspace": "journey-minimal",
    "data-opening-entry-step": stepDefinition.id,
  },
    h("aside", { className: "flyleaf-workspace__rail" },
      h("span", { className: "flyleaf-workspace__rail-kicker" }, "OPENING ENTRY"),
      h("nav", { "aria-label": "开局步骤" },
        OPENING_STEPS.map((item, index) => h("button", {
          key: item.id,
          type: "button",
          className: "flyleaf-workspace__step",
          "aria-current": index === step ? "step" : undefined,
          disabled,
          onClick: () => setStep(index),
        },
          h("span", null, String(index + 1).padStart(2, "0")),
          h("strong", null, item.label),
        )),
      ),
      h("div", { className: "flyleaf-workspace__rail-note" },
        h("strong", null, "产品二入口"),
        h("p", null,
          "先确认世界与填写范围，再编辑真正会进入运行期的开局内容。",
        ),
      ),
    ),
    h("main", { className: "flyleaf-workspace__main" },
      h("header", { className: "flyleaf-workspace__content-head" },
        h("div", null,
          h("span", null,
            "STEP " + String(step + 1).padStart(2, "0") + " / " +
            String(OPENING_STEPS.length).padStart(2, "0"),
          ),
          h("h2", null, stepDefinition.title),
          h("p", null, stepDefinition.description),
        ),
        h("span", { className: "flyleaf-workspace__state" },
          draft ? "已有草稿" : "新开局",
        ),
      ),
      h("div", { className: "flyleaf-workspace__content-card" },
        [worldPanel, depthPanel, scenePanel, reviewPanel][step],
        error
          ? h("p", { className: "flyleaf-opening-error", role: "alert" }, error)
          : null,
        h("footer", { className: "flyleaf-workspace__actions" },
          h("button", {
            type: "button",
            className: "flyleaf-workspace__button is-quiet",
            disabled: disabled || step === 0,
            onClick: () => setStep(current => Math.max(0, current - 1)),
          }, "上一步"),
          h("div", { className: "flyleaf-workspace__action-group" },
            h("button", {
              type: "button",
              className: "flyleaf-workspace__button is-secondary",
              disabled,
              onClick: () => void save(),
            }, pending ? "处理中…" : "保存草稿"),
            step === OPENING_STEPS.length - 1
              ? h("button", {
                  type: "button",
                  className: "flyleaf-workspace__button is-primary",
                  disabled,
                  onClick: () => void start(),
                }, pending ? "处理中…" : "进入故事")
              : h("button", {
                  type: "button",
                  className: "flyleaf-workspace__button is-primary",
                  disabled,
                  onClick: () => setStep(current =>
                    Math.min(OPENING_STEPS.length - 1, current + 1)),
                }, "下一步"),
          ),
        ),
      ),
    ),
    h("aside", {
      className: "flyleaf-workspace__preview",
      "aria-label": "本局摘要",
    },
      h("section", { className: "flyleaf-workspace__preview-card" },
        h("div", { className: "flyleaf-workspace__preview-head" },
          h("span", null, "THIS OPENING"),
          h("small", null, "实时摘要"),
        ),
        h("div", { className: "flyleaf-workspace__person" },
          h("span", {
            className: "flyleaf-workspace__avatar",
            "aria-hidden": "true",
          }, Array.from(displayName || "你")[0]),
          h("strong", null, displayName || "你"),
          h("small", null, playerRole || "身份保持未定"),
        ),
        h("dl", { className: "flyleaf-workspace__summary-list" },
          h("div", null,
            h("dt", null, "世界"),
            h("dd", null, selectedWorldSource?.label || "当前人物卡世界"),
          ),
          h("div", null,
            h("dt", null, "填写范围"),
            h("dd", null, OPENING_DEPTH_OPTIONS[configurationDepth].label),
          ),
          h("div", null,
            h("dt", null, "内容"),
            h("dd", null, CONTENT_PREFERENCES[contentPreference].label),
          ),
          h("div", null,
            h("dt", null, "开始于"),
            h("dd", null, selectedOpening?.label || "原卡默认开场"),
          ),
          h("div", null,
            h("dt", null, "关系"),
            h("dd", null, companionRelationship || "沿用原卡"),
          ),
        ),
        h("div", { className: "flyleaf-workspace__pills" },
          selectedModules.map(moduleId => h("span", { key: moduleId },
            OPENING_MODULE_OPTIONS.find(option => option.id === moduleId)?.label
              || moduleId,
          )),
        ),
        description
          ? h("p", { className: "flyleaf-opening-entry__description" }, description)
          : null,
      ),
      h("section", { className: "flyleaf-workspace__preview-card" },
        h("div", { className: "flyleaf-workspace__progress-head" },
          h("span", null, "CONFIGURATION"),
          h("small", null,
            "步骤 " + String(step + 1).padStart(2, "0") + " / " +
            String(OPENING_STEPS.length).padStart(2, "0"),
          ),
        ),
        h("div", { className: "flyleaf-workspace__progress" },
          h("span", {
            style: {
              width: ((step + 1) / OPENING_STEPS.length * 100) + "%",
            },
          }),
        ),
        h("p", { className: "flyleaf-workspace__hint" },
          step === OPENING_STEPS.length - 1
            ? "内容已准备好，可以保存并开始。"
            : "可以先完成当前步骤，再继续补充。",
        ),
      ),
    ),
  );
}

export function renderTestProfilePlayableView(args) {
  if (!args.data?.journeyMinimal) {
    return renderOrdinaryLifePlayableView(args);
  }
  const { React, data, busy, advance } = args;
  const h = React.createElement;
  const [pending, setPending] = React.useState("");
  const [error, setError] = React.useState("");
  const [draft, setDraft] = React.useState("");
  const [selectedChoiceId, setSelectedChoiceId] = React.useState("");
  const [asideTab, setAsideTab] = React.useState("now");
  const [asideWidth, setAsideWidth] = React.useState(340);
  const endRef = React.useRef(null);
  const journey = data.journeyMinimal;
  const identity = journey.narrativeIdentity || {};
  const history = Array.isArray(journey.history) ? journey.history : [];
  const choices = Array.isArray(journey.choices) ? journey.choices : [];
  const programActions = Array.isArray(journey.programActions)
    ? journey.programActions
    : [];
  const selectedChoice = choices.find(choice => choice.id === selectedChoiceId) || null;
  const disabled = Boolean(busy || pending);

  React.useEffect(() => {
    endRef.current?.scrollIntoView?.({
      behavior: "smooth",
      block: "end",
    });
  }, [history.length, pending]);

  React.useEffect(() => {
    if (selectedChoiceId
      && !choices.some(choice => choice.id === selectedChoiceId)) {
      setSelectedChoiceId("");
    }
  }, [journey.choices]);

  const run = async (kind, input, clearComposer = true) => {
    setPending(kind);
    setError("");
    try {
      const accepted = await advance(input);
      if (accepted !== true) throw new Error("宿主没有接受这次旅程行动。");
      if (clearComposer) {
        setDraft("");
        setSelectedChoiceId("");
      }
    } catch (cause) {
      setError(cause?.message || String(cause));
    } finally {
      setPending("");
    }
  };

  const choose = choice => {
    if (choice.kind === "chat") {
      setDraft(choice.text || choice.label);
      setSelectedChoiceId("");
      return;
    }
    setSelectedChoiceId(choice.id);
  };

  const send = () => {
    const text = draft.trim();
    if (selectedChoice?.kind === "action") {
      void run("send", {
        kind: "journey-minimal-action",
        action: selectedChoice.action,
        ...(text ? { text } : {}),
      });
      return;
    }
    if (!text) return;
    void run("send", {
      kind: "journey-minimal-chat",
      text,
    });
  };

  const beginResize = event => {
    if (!event || typeof globalThis.addEventListener !== "function") return;
    const originX = event.clientX;
    const originWidth = asideWidth;
    const move = moveEvent => {
      const next = Math.max(300, Math.min(520, originWidth + originX - moveEvent.clientX));
      setAsideWidth(next);
    };
    const stop = () => {
      globalThis.removeEventListener?.("pointermove", move);
      globalThis.removeEventListener?.("pointerup", stop);
    };
    globalThis.addEventListener("pointermove", move);
    globalThis.addEventListener("pointerup", stop, { once: true });
  };

  return h("section", {
    className: "flyleaf-journey",
    "data-profile": JOURNEY_PROFILE_ID,
    style: {
      "--flyleaf-journey-aside-width": asideWidth + "px",
    },
  },
  h("main", {
    className: "flyleaf-journey__stage",
    "aria-label": "旅程正文与行动",
  },
    h("header", { className: "flyleaf-journey__header" },
      h("div", null,
        h("span", { className: "flyleaf-journey__eyebrow" },
          "人物卡 · " + journey.stage),
        h("h1", null, journey.place),
        h("p", null,
          "人物卡、世界书与此刻的程序状态，共同决定这段旅程接下来会发生什么。"),
      ),
      h("div", { className: "flyleaf-journey__chapter" },
        h("span", null, "故事内时间"),
        h("strong", null, "第 " + journey.day + " 天"),
      ),
    ),
    h("div", {
      className: "flyleaf-journey__feed",
      role: "log",
      "aria-live": "polite",
      "aria-label": "剧情历史",
    },
      history.length
        ? history.map((entry, index) => h("article", {
            key: entry.id || index,
            className: "flyleaf-journey__record "
              + (entry.kind === "opening" ? "is-opening " : "")
              + (entry.kind === "chat" || entry.kind === "action" ? "is-turn" : ""),
          },
            entry.kind === "opening"
              ? h("span", { className: "flyleaf-journey__record-label" }, "原卡开场")
              : null,
            entry.playerText
              ? h("p", { className: "flyleaf-journey__player" }, entry.playerText)
              : null,
            entry.narration
              ? h("p", { className: "flyleaf-journey__narration" }, entry.narration)
              : null,
            Array.isArray(entry.executed) && entry.executed.length
              ? h("details", { className: "flyleaf-journey__ledger" },
                  h("summary", null, "查看这一步的程序记录"),
                  h("ul", null, entry.executed.map((item, itemIndex) =>
                    h("li", { key: itemIndex }, item))),
                )
              : null,
          ))
        : h("p", { className: "flyleaf-journey__empty" },
            "故事正在建立开场。稍后可以在这里继续对话与行动。"),
      pending === "send"
        ? h("p", { className: "flyleaf-journey__pending", role: "status" },
            "正在把这次行动交给人物与场景……")
        : null,
      h("div", { ref: endRef, "aria-hidden": "true" }),
    ),
    h("footer", { className: "flyleaf-journey__composer" },
      h("div", { className: "flyleaf-journey__suggestion-bar" },
        h("div", null,
          h("strong", null, "贴着此刻往下走"),
          h("span", null, choices.length
            ? "候选项来自当前正文，可选中后继续补充自己的说法。"
            : "需要提示时，再让候选项 Agent 根据当前剧情给出建议。"),
        ),
        h("button", {
          type: "button",
          className: "flyleaf-journey__suggest",
          disabled,
          onClick: () => void run(
            "choices",
            { kind: "journey-minimal-generate-choices" },
            false,
          ),
        }, pending === "choices"
          ? "正在读这一刻…"
          : choices.length ? "换一组建议" : "生成下一步建议"),
      ),
      choices.length
        ? h("div", {
            className: "flyleaf-journey__choices",
            "aria-label": "根据当前剧情生成的下一步建议",
          },
            choices.map(choice => h("button", {
              key: choice.id,
              type: "button",
              disabled,
              "aria-pressed": selectedChoiceId === choice.id,
              onClick: () => choose(choice),
            },
              h("span", null, choice.kind === "action" ? "行动" : "对话"),
              h("strong", null, choice.label),
            )),
          )
        : null,
      programActions.length
        ? h("details", { className: "flyleaf-journey__precise" },
            h("summary", null, "需要精确操作时展开程序动作"),
            h("div", { className: "flyleaf-journey__precise-list" },
              programActions.map(action => h("button", {
                key: action.id,
                type: "button",
                disabled,
                "data-journey-action": action.id,
                onClick: () => void run("send", {
                  kind: "journey-minimal-action",
                  action: action.id,
                }),
              },
                h("strong", null, action.label),
                h("span", null, action.outcome),
              )),
            ),
          )
        : null,
      selectedChoice?.kind === "action"
        ? h("div", { className: "flyleaf-journey__staged" },
            h("span", null, "已选定",
              h("strong", null, selectedChoice.label)),
            h("button", {
              type: "button",
              disabled,
              onClick: () => setSelectedChoiceId(""),
            }, "取消"),
          )
        : null,
      h("div", { className: "flyleaf-journey__input-row" },
        h("textarea", {
          value: draft,
          rows: 2,
          maxLength: 2_000,
          disabled,
          "aria-label": "输入你要说的话或下一步行动",
          placeholder: selectedChoice?.kind === "action"
            ? "可以补充你想边做边说的话，也可以直接发送。"
            : "自由说点什么，或写下你真正想做的下一步……",
          onChange: event => setDraft(event.target.value),
          onKeyDown: event => {
            if (event.key === "Enter"
              && !event.shiftKey
              && !event.nativeEvent?.isComposing) {
              event.preventDefault();
              send();
            }
          },
        }),
        h("button", {
          type: "button",
          className: "flyleaf-journey__send",
          disabled: disabled || (!draft.trim() && !selectedChoice),
          onClick: send,
        }, pending === "send" ? "行进中…" : "发送"),
      ),
      error ? h("p", {
        className: "flyleaf-journey__error",
        role: "alert",
      }, error) : null,
    ),
  ),
  h("div", {
    className: "flyleaf-journey__resizer",
    role: "separator",
    "aria-label": "调整右侧状态栏宽度",
    "aria-orientation": "vertical",
    onPointerDown: beginResize,
  }),
  h("aside", {
    className: "flyleaf-journey__aside",
    "aria-label": "本局状态与叙事依据",
  },
    h("section", { className: "flyleaf-journey__aside-card is-primary" },
      h("span", { className: "flyleaf-journey__aside-kicker" }, "当前人物"),
      h("strong", null, identity.cardName || journey.place),
      h("p", null, "第 " + journey.day + " 天 · " + journey.stage),
      h("div", { className: "flyleaf-journey__relation" },
        h("span", null, "关系走向"),
        h("strong", null, journey.relationship),
      ),
    ),
    h("nav", {
      className: "flyleaf-journey__aside-tabs",
      "aria-label": "本局信息分页",
    },
      h("button", {
        type: "button",
        role: "tab",
        "aria-selected": asideTab === "now",
        onClick: () => setAsideTab("now"),
      }, "此刻"),
      h("button", {
        type: "button",
        role: "tab",
        "aria-selected": asideTab === "identity",
        onClick: () => setAsideTab("identity"),
      }, "人物与资料"),
      h("button", {
        type: "button",
        role: "tab",
        "aria-selected": asideTab === "notes",
        onClick: () => setAsideTab("notes"),
      }, "开局注记"),
    ),
    h("section", {
      className: "flyleaf-journey__aside-card flyleaf-journey__aside-panel",
      role: "tabpanel",
    },
      asideTab === "now"
        ? h(React.Fragment || "div", null,
            h("h3", null, journey.place),
            h("p", null, identity.scenario || "故事正在这张人物卡当前的场景中继续。"),
            h("div", { className: "flyleaf-journey__relation" },
              h("span", null, "你在这里"),
              h("strong", null,
                (journey.displayName || "你")
                + (journey.openingPlan?.playerRole
                  ? " · " + journey.openingPlan.playerRole
                  : ""),
              ),
            ),
            journey.openingPlan?.companionRelationship
              ? h("div", { className: "flyleaf-journey__relation" },
                  h("span", null, "你的关系设定"),
                  h("strong", null, journey.openingPlan.companionRelationship),
                )
              : null,
          )
        : asideTab === "identity"
          ? h("div", { className: "flyleaf-journey__identity-grid" },
              h("article", null,
                h("span", null, "人物卡"),
                h("p", null, identity.cardName || journey.place),
              ),
              identity.description
                ? h("article", null,
                    h("span", null, "人物描述"),
                    h("p", null, identity.description),
                  )
                : null,
              identity.personality
                ? h("article", null,
                    h("span", null, "性格"),
                    h("p", null, identity.personality),
                  )
                : null,
              h("article", null,
                h("span", null, "世界书 · " + (journey.narrativeSources || []).length),
                h("div", { className: "flyleaf-journey__sources" },
                  (journey.narrativeSources || []).length
                    ? journey.narrativeSources.map(title =>
                        h("span", { key: title }, title))
                    : h("span", null, "尚未读取"),
                ),
              ),
              journey.openingPlan
                ? h("article", null,
                    h("span", null, "本局开场"),
                    h("p", null,
                      (journey.openingPlan.worldSourceLabel || "当前人物卡世界")
                      + " · "
                      + (journey.openingPlan.contentPreference === "adult"
                        ? "成人内容"
                        : "基础内容"),
                    ),
                  )
                : null,
            )
          : h(React.Fragment || "div", null,
              h("h3", null, "这一局的开场注记"),
              h("p", null, journey.openingNote || "没有额外注记。"),
            ),
    ),
  ),
  );
}
