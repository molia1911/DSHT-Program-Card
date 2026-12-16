const MODULE_IDS = Object.freeze([
  "character-identity",
  "key-relationship",
  "living-situation",
]);

const STEPS = Object.freeze([
  {
    id: "character",
    label: "角色",
    title: "从你开始",
    description: "先确定玩家是谁。姓名之外的内容都可以暂时留空。",
  },
  {
    id: "relationship",
    label: "关系",
    title: "谁会与你产生联系",
    description: "建立第一位重要人物，以及故事开始时的亲近和紧张程度。",
  },
  {
    id: "living",
    label: "生活",
    title: "日子从哪里开始",
    description: "选择生活环境。预设会填入一组可以直接游玩的数值，之后仍可修改。",
  },
  {
    id: "review",
    label: "确认",
    title: "检查这一局的开局",
    description: "所有内容都会进入同一个权威 Draft；留空项会使用安全默认值。",
  },
]);

export const ORDINARY_LIFE_WORLD_PRESETS = Object.freeze({
  city: {
    id: "city",
    label: "现代都市",
    icon: "◫",
    description: "普通公寓、稳定收入，也有明确的生活成本。",
    values: {
      home: "城市公寓",
      startingMoney: "80",
      startingEnergy: "6",
      dailyWage: "40",
      dailyCost: "25",
    },
  },
  campus: {
    id: "campus",
    label: "校园生活",
    icon: "◇",
    description: "宿舍与兼职构成收支，体力更紧张，关系更集中。",
    values: {
      home: "学校宿舍",
      startingMoney: "30",
      startingEnergy: "7",
      dailyWage: "15",
      dailyCost: "12",
    },
  },
  town: {
    id: "town",
    label: "小城日常",
    icon: "⌂",
    description: "低租金、低开销的熟人社会，生活节奏更缓。",
    values: {
      home: "小城旧宅",
      startingMoney: "60",
      startingEnergy: "6",
      dailyWage: "28",
      dailyCost: "18",
    },
  },
  custom: {
    id: "custom",
    label: "自定义",
    icon: "＋",
    description: "保留当前数值，由你决定地点、收入和开销。",
    values: {},
  },
});

const DEFAULTS = Object.freeze({
  displayName: "你",
  occupation: "普通居民",
  home: "普通住处",
  startingMoney: 80,
  startingEnergy: 6,
  dailyWage: 40,
  dailyCost: 25,
  relationshipName: "重要的人",
  relationshipLabel: "熟人",
  initialCloseness: 50,
  initialStrain: 0,
});

function inferWorldPreset(values) {
  for (const preset of Object.values(ORDINARY_LIFE_WORLD_PRESETS)) {
    if (preset.id === "custom") continue;
    if (Object.entries(preset.values).every(
      ([key, value]) => String(values[key]) === value,
    )) {
      return preset.id;
    }
  }
  return "custom";
}

function initialDraftValues(draft) {
  const character = draft?.modules?.["character-identity"] ?? {};
  const living = draft?.modules?.["living-situation"] ?? {};
  const relationship = draft?.modules?.["key-relationship"] ?? {};
  const values = {
    displayName: character.displayName ?? "",
    occupation: character.occupation ?? "",
    home: living.home ?? "",
    startingMoney: String(living.startingMoney ?? 80),
    startingEnergy: String(living.startingEnergy ?? 6),
    dailyWage: String(living.dailyWage ?? 40),
    dailyCost: String(living.dailyCost ?? 25),
    relationshipName: relationship.displayName ?? "",
    relationshipLabel: relationship.relationship ?? "",
    initialCloseness: String(relationship.initialCloseness ?? 50),
    initialStrain: String(relationship.initialStrain ?? 0),
  };
  return {
    ...values,
    worldPreset: inferWorldPreset(values),
  };
}

function textOr(value, fallback) {
  const normalized = String(value ?? "").trim();
  return normalized || fallback;
}

function numberOr(value, fallback) {
  if (String(value ?? "").trim() === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : value;
}

function normalizedValues(values) {
  return {
    displayName: textOr(values.displayName, DEFAULTS.displayName),
    occupation: textOr(values.occupation, DEFAULTS.occupation),
    home: textOr(values.home, DEFAULTS.home),
    startingMoney: numberOr(values.startingMoney, DEFAULTS.startingMoney),
    startingEnergy: numberOr(values.startingEnergy, DEFAULTS.startingEnergy),
    dailyWage: numberOr(values.dailyWage, DEFAULTS.dailyWage),
    dailyCost: numberOr(values.dailyCost, DEFAULTS.dailyCost),
    relationshipName: textOr(
      values.relationshipName,
      DEFAULTS.relationshipName,
    ),
    relationshipLabel: textOr(
      values.relationshipLabel,
      DEFAULTS.relationshipLabel,
    ),
    initialCloseness: numberOr(
      values.initialCloseness,
      DEFAULTS.initialCloseness,
    ),
    initialStrain: numberOr(values.initialStrain, DEFAULTS.initialStrain),
  };
}

function validateValues(values) {
  const normalized = normalizedValues(values);
  const ranges = [
    ["startingMoney", 0, 1_000_000, "起始现金"],
    ["startingEnergy", 1, 10, "起始体力"],
    ["dailyWage", 1, 100_000, "每日收入"],
    ["dailyCost", 0, 100_000, "每日生活费用"],
    ["initialCloseness", 0, 100, "初始亲近"],
    ["initialStrain", 0, 100, "初始紧张"],
  ];
  const errors = [];
  for (const [key, minimum, maximum, label] of ranges) {
    const value = normalized[key];
    if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
      errors.push(label + "需要是 " + minimum + " 到 " + maximum + " 之间的整数。");
    }
  }
  return errors;
}

function buildDraft({ draft, draftIdFactory, values }) {
  const normalized = normalizedValues(values);
  return {
    draftId: draft?.draftId ?? draftIdFactory(),
    enabledModules: [...MODULE_IDS],
    modules: {
      "character-identity": {
        displayName: normalized.displayName,
        occupation: normalized.occupation,
      },
      "key-relationship": {
        displayName: normalized.relationshipName,
        relationship: normalized.relationshipLabel,
        initialCloseness: normalized.initialCloseness,
        initialStrain: normalized.initialStrain,
      },
      "living-situation": {
        home: normalized.home,
        startingMoney: normalized.startingMoney,
        startingEnergy: normalized.startingEnergy,
        dailyWage: normalized.dailyWage,
        dailyCost: normalized.dailyCost,
      },
    },
    entities: {
      instantiate: [{
        localId: "player-character",
        kind: "person",
        schemaVersion: 1,
        data: {
          displayName: normalized.displayName,
          occupation: normalized.occupation,
        },
      }, {
        localId: "key-relationship",
        kind: "person",
        schemaVersion: 1,
        data: {
          displayName: normalized.relationshipName,
          relationship: normalized.relationshipLabel,
        },
      }],
      referenceOnly: [],
    },
    initialConditions: {},
    customData: {
      configuration: {
        textReferences: [],
        structuredReferences: [],
      },
    },
    sources: [],
  };
}

function field(React, {
  label,
  name,
  value,
  onChange,
  disabled,
  type = "text",
  min,
  max,
  placeholder = "",
  hint = "",
  multiline = false,
}) {
  const control = multiline
    ? React.createElement("textarea", {
        name,
        value,
        disabled,
        placeholder,
        rows: 4,
        onChange: event => onChange(name, event.target.value),
      })
    : React.createElement("input", {
        name,
        type,
        value,
        min,
        max,
        disabled,
        placeholder,
        onChange: event => onChange(name, event.target.value),
      });
  return React.createElement("label", {
    className: "flyleaf-workspace__field",
    key: name,
  },
  React.createElement("span", { className: "flyleaf-workspace__label" },
    React.createElement("span", null, label),
    hint
      ? React.createElement("small", null, hint)
      : null,
  ),
  control,
  );
}

function renderWorldPresets(React, {
  active,
  disabled,
  choose,
}) {
  return React.createElement("div", {
    className: "flyleaf-workspace__presets",
    role: "group",
    "aria-label": "世界入口",
  },
  Object.values(ORDINARY_LIFE_WORLD_PRESETS).map(preset =>
    React.createElement("button", {
      key: preset.id,
      type: "button",
      className: "flyleaf-workspace__preset",
      "aria-pressed": active === preset.id,
      disabled,
      onClick: () => choose(preset.id),
    },
    React.createElement("span", {
      className: "flyleaf-workspace__preset-icon",
      "aria-hidden": "true",
    }, preset.icon),
    React.createElement("strong", null, preset.label),
    React.createElement("small", null, preset.description),
    ),
  ));
}

function stepPanel(React, {
  step,
  values,
  update,
  choosePreset,
  disabled,
  errors,
}) {
  const h = React.createElement;
  if (step === 0) {
    return h("section", {
      className: "flyleaf-workspace__panel",
      "data-opening-step": "character",
    },
    h("div", { className: "flyleaf-workspace__section-head" },
      h("span", null, "世界入口"),
      h("p", null, "选择预设会填入可以立即游玩的生活数值，不会限制后续玩法。"),
    ),
    renderWorldPresets(React, {
      active: values.worldPreset,
      disabled,
      choose: choosePreset,
    }),
    h("div", { className: "flyleaf-workspace__fields" },
      field(React, {
        label: "角色姓名",
        name: "displayName",
        value: values.displayName,
        onChange: update,
        disabled,
        placeholder: "可以留空，运行时称呼为“你”",
      }),
      field(React, {
        label: "职业 / 当前身份",
        name: "occupation",
        value: values.occupation,
        onChange: update,
        disabled,
        placeholder: "例如：书店店员、学生、自由职业者",
        hint: "可以留空",
      }),
    ));
  }

  if (step === 1) {
    return h("section", {
      className: "flyleaf-workspace__panel",
      "data-opening-step": "relationship",
    },
    h("div", { className: "flyleaf-workspace__fields" },
      field(React, {
        label: "关键人物",
        name: "relationshipName",
        value: values.relationshipName,
        onChange: update,
        disabled,
        placeholder: "这个人叫什么",
        hint: "可以留空",
      }),
      field(React, {
        label: "与你的关系",
        name: "relationshipLabel",
        value: values.relationshipLabel,
        onChange: update,
        disabled,
        placeholder: "朋友、同事、家人或更具体的关系",
      }),
      field(React, {
        label: "初始亲近",
        name: "initialCloseness",
        value: values.initialCloseness,
        onChange: update,
        disabled,
        type: "number",
        min: 0,
        max: 100,
        hint: "0–100，影响关系行动的基础效果",
      }),
      field(React, {
        label: "初始紧张",
        name: "initialStrain",
        value: values.initialStrain,
        onChange: update,
        disabled,
        type: "number",
        min: 0,
        max: 100,
        hint: "0–100，影响关系行动的风险",
      }),
    ));
  }

  if (step === 2) {
    return h("section", {
      className: "flyleaf-workspace__panel",
      "data-opening-step": "living",
    },
    h("div", { className: "flyleaf-workspace__fields" },
      field(React, {
        label: "居住地",
        name: "home",
        value: values.home,
        onChange: update,
        disabled,
        placeholder: "城市公寓、学校宿舍、小城旧宅……",
      }),
      field(React, {
        label: "起始现金",
        name: "startingMoney",
        value: values.startingMoney,
        onChange: update,
        disabled,
        type: "number",
        min: 0,
      }),
      field(React, {
        label: "起始体力",
        name: "startingEnergy",
        value: values.startingEnergy,
        onChange: update,
        disabled,
        type: "number",
        min: 1,
        max: 10,
      }),
    ),
    h("details", { className: "flyleaf-workspace__advanced" },
      h("summary", null, "调整每日收支"),
      h("div", { className: "flyleaf-workspace__fields" },
        field(React, {
          label: "每日收入",
          name: "dailyWage",
          value: values.dailyWage,
          onChange: update,
          disabled,
          type: "number",
          min: 1,
        }),
        field(React, {
          label: "每日生活费用",
          name: "dailyCost",
          value: values.dailyCost,
          onChange: update,
          disabled,
          type: "number",
          min: 0,
        }),
      ),
    ));
  }

  const normalized = normalizedValues(values);
  return h("section", {
    className: "flyleaf-workspace__panel flyleaf-workspace__review",
    "data-opening-step": "review",
  },
  h("div", { className: "flyleaf-workspace__review-grid" },
    h("article", null,
      h("span", null, "玩家角色"),
      h("strong", null, normalized.displayName),
      h("p", null, normalized.occupation),
    ),
    h("article", null,
      h("span", null, "关键关系"),
      h("strong", null, normalized.relationshipName),
      h("p", null,
        normalized.relationshipLabel
          + " · 亲近 " + normalized.initialCloseness
          + " · 紧张 " + normalized.initialStrain),
    ),
    h("article", null,
      h("span", null, "生活起点"),
      h("strong", null, normalized.home),
      h("p", null,
        "现金 " + normalized.startingMoney
          + " · 体力 " + normalized.startingEnergy
          + " · 每日 " + normalized.dailyWage
          + " / " + normalized.dailyCost),
    ),
  ),
  errors.length
    ? h("div", {
        className: "flyleaf-workspace__validation is-error",
        role: "alert",
      }, errors.map(error => h("p", { key: error }, error)))
    : h("div", { className: "flyleaf-workspace__validation" },
        h("p", null, "✓ 开局结构完整"),
        h("p", null, "✓ 留空内容会使用安全默认值"),
        h("p", null, "✓ 保存后会生成冻结快照和初始化请求"),
      ),
  );
}

function previewValue(value, fallback) {
  return String(value ?? "").trim() || fallback;
}

function renderPreview(React, {
  values,
  step,
}) {
  const h = React.createElement;
  const normalized = normalizedValues(values);
  const preset = ORDINARY_LIFE_WORLD_PRESETS[values.worldPreset]
    || ORDINARY_LIFE_WORLD_PRESETS.custom;
  const initial = previewValue(normalized.displayName, "你").slice(0, 1);
  return h("aside", {
    className: "flyleaf-workspace__preview",
    "aria-label": "开局摘要",
  },
  h("section", { className: "flyleaf-workspace__preview-card" },
    h("div", { className: "flyleaf-workspace__preview-head" },
      h("span", null, "YOUR OPENING"),
      h("small", null, "实时摘要"),
    ),
    h("div", { className: "flyleaf-workspace__person" },
      h("span", {
        className: "flyleaf-workspace__avatar",
        "aria-hidden": "true",
      }, initial),
      h("strong", null, normalized.displayName),
      h("small", null, normalized.occupation),
    ),
    h("dl", { className: "flyleaf-workspace__summary-list" },
      h("div", null, h("dt", null, "世界入口"), h("dd", null, preset.label)),
      h("div", null, h("dt", null, "生活地点"), h("dd", null, normalized.home)),
      h("div", null, h("dt", null, "关键人物"), h("dd", null, normalized.relationshipName)),
      h("div", null, h("dt", null, "关系"), h("dd", null, normalized.relationshipLabel)),
    ),
    h("div", { className: "flyleaf-workspace__pills" },
      h("span", null, "玩家角色"),
      h("span", null, "关键关系"),
      h("span", null, "生活状态"),
    ),
  ),
  h("section", { className: "flyleaf-workspace__preview-card" },
    h("div", { className: "flyleaf-workspace__progress-head" },
      h("span", null, "CONFIGURATION"),
      h("small", null, "步骤 " + String(step + 1).padStart(2, "0") + " / 04"),
    ),
    h("div", {
      className: "flyleaf-workspace__progress",
      "aria-label": "开局配置进度",
    }, h("span", { style: { width: ((step + 1) / STEPS.length * 100) + "%" } })),
    h("p", { className: "flyleaf-workspace__hint" },
      step === STEPS.length - 1
        ? "内容已准备好，可以保存并开始。"
        : "可以先完成核心内容，再逐步调整。",
    ),
  ),
  );
}

/**
 * V2.1-inspired opening workspace backed by the current Draft contract.
 *
 * The layout is intentionally progressive: the player can complete a playable
 * opening with defaults, open advanced economy controls only when needed, and
 * inspect a live summary before saving.
 */
export function renderOrdinaryLifeDraftWorkspace({
  React,
  state,
  draft,
  busy,
  draftIdFactory,
  saveDraft,
  startInitialization,
}) {
  const [values, setValues] = React.useState(() => initialDraftValues(draft));
  const [step, setStep] = React.useState(0);
  const [localError, setLocalError] = React.useState(null);
  const [saveNotice, setSaveNotice] = React.useState("");
  const h = React.createElement;
  const disabled = busy || state.openingSession.status !== "editing";
  const errors = validateValues(values);

  const update = (name, value) => {
    setSaveNotice("");
    setValues(current => ({ ...current, [name]: value }));
  };
  const choosePreset = presetId => {
    const preset = ORDINARY_LIFE_WORLD_PRESETS[presetId];
    if (!preset) return;
    setSaveNotice("");
    setValues(current => ({
      ...current,
      ...preset.values,
      worldPreset: preset.id,
    }));
  };
  const saveValues = async ({ announce = true } = {}) => {
    setLocalError(null);
    if (errors.length) {
      setLocalError(errors[0]);
      return false;
    }
    try {
      await saveDraft(buildDraft({
        draft,
        draftIdFactory,
        values,
      }));
      if (announce) setSaveNotice("开局草稿已保存");
      return true;
    } catch (error) {
      setLocalError(error?.message || String(error));
      return false;
    }
  };
  const start = async () => {
    setLocalError(null);
    const saved = await saveValues({ announce: false });
    if (!saved) return;
    try {
      await startInitialization();
    } catch (error) {
      setLocalError(error?.message || String(error));
    }
  };
  const stepDefinition = STEPS[step];
  const atReview = step === STEPS.length - 1;

  return h("section", {
    className: "flyleaf-workspace",
    "aria-label": "普通生活开局工作台",
    "data-opening-workspace": "ordinary-life",
  },
  h("aside", { className: "flyleaf-workspace__rail" },
    h("span", { className: "flyleaf-workspace__rail-kicker" }, "START YOUR JOURNEY"),
    h("nav", { "aria-label": "开局步骤" },
      STEPS.map((item, index) => h("button", {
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
      h("strong", null, "简单开始"),
      h("p", null, "只填写你想决定的内容。其余部分会使用可以继续修改的默认值。"),
    ),
  ),
  h("main", { className: "flyleaf-workspace__main" },
    h("header", { className: "flyleaf-workspace__content-head" },
      h("div", null,
        h("span", null, "STEP " + String(step + 1).padStart(2, "0") + " / 04"),
        h("h2", null, stepDefinition.title),
        h("p", null, stepDefinition.description),
      ),
      h("span", {
        className: "flyleaf-workspace__state",
        "data-save-state": saveNotice ? "saved" : "editing",
      }, saveNotice || (draft ? "已有草稿" : "新开局")),
    ),
    h("div", { className: "flyleaf-workspace__content-card" },
      stepPanel(React, {
        step,
        values,
        update,
        choosePreset,
        disabled,
        errors,
      }),
      localError
        ? h("p", {
            className: "flyleaf-workspace__error",
            role: "alert",
          }, localError)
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
            onClick: () => saveValues(),
          }, draft ? "保存修改" : "保存草稿"),
          atReview
            ? h("button", {
                type: "button",
                className: "flyleaf-workspace__button is-primary",
                disabled,
                onClick: () => start(),
              }, "保存并开始")
            : h("button", {
                type: "button",
                className: "flyleaf-workspace__button is-primary",
                disabled,
                onClick: () => setStep(current => Math.min(STEPS.length - 1, current + 1)),
              }, "继续"),
        ),
      ),
    ),
  ),
  renderPreview(React, { values, step }),
  );
}

function metric(React, label, value) {
  return React.createElement("div", {
    className: "flyleaf-life__metric",
    key: label,
  },
  React.createElement("span", null, label),
  React.createElement("strong", null, String(value)));
}

/**
 * Minimal playable view. It trusts only the server projection supplied by
 * GameMode and sends fixed action IDs through the host advance callback.
 */
export function renderOrdinaryLifePlayableView({
  React,
  gameId,
  data,
  busy,
  advance,
}) {
  const [pending, setPending] = React.useState(null);
  const [localError, setLocalError] = React.useState(null);
  const h = React.createElement;
  const disabled = busy || pending !== null;
  const runAction = async action => {
    setPending(action);
    setLocalError(null);
    try {
      const accepted = await advance({
        kind: "ordinary-life-action",
        schemaVersion: 1,
        action,
      });
      if (accepted !== true) {
        throw new Error("宿主没有接受这次生活行动。");
      }
    } catch (error) {
      setLocalError(error?.message || String(error));
    } finally {
      setPending(null);
    }
  };

  return h("section", {
    className: "flyleaf-life",
    "data-game-id": gameId,
  },
  h("header", { className: "flyleaf-life__hero" },
    h("span", { className: "flyleaf-life__eyebrow" },
      "第 " + data.scene.day + " 天 · " + data.scene.slotLabel),
    h("h1", null, data.scene.player.displayName),
    h("p", null, data.scene.player.occupation + " · " + data.scene.location),
  ),
  h("div", { className: "flyleaf-life__grid" },
    h("section", { className: "flyleaf-life__panel flyleaf-life__status" },
      h("h2", null, "当前状态"),
      h("div", { className: "flyleaf-life__metrics" },
        metric(React, "体力", data.resources.energy + "/" + data.resources.maxEnergy),
        metric(React, "现金", data.resources.money),
        metric(React, "负债", data.resources.debt),
        metric(React, "日收入", data.resources.dailyWage),
        metric(React, "日支出", data.resources.dailyCost),
      ),
    ),
    h("section", { className: "flyleaf-life__panel flyleaf-life__relationship" },
      h("span", { className: "flyleaf-life__eyebrow" }, "KEY RELATIONSHIP"),
      h("h2", null, data.relationship.displayName),
      h("p", null, data.relationship.label),
      h("p", null,
        "亲近 " + data.relationship.closeness
          + " · 紧张 " + data.relationship.strain),
    ),
    h("section", { className: "flyleaf-life__panel flyleaf-life__choices" },
      h("h2", null, "接下来做什么？"),
      h("div", { className: "flyleaf-life__action-list" },
        data.actions.map(item => h("button", {
          key: item.id,
          type: "button",
          disabled: disabled || !item.enabled,
          title: item.reason || "",
          onClick: () => runAction(item.id),
        },
        h("strong", null, pending === item.id ? "处理中…" : item.label),
        h("span", null, item.enabled ? "选择行动" : item.reason || "当前不可用"),
        )),
      ),
    ),
  ),
  data.lastEvent
    ? h("p", {
        className: "flyleaf-life__event",
        role: "status",
      }, data.lastEvent.summary)
    : null,
  localError
    ? h("p", { className: "flyleaf-life__error", role: "alert" }, localError)
    : null,
  );
}
