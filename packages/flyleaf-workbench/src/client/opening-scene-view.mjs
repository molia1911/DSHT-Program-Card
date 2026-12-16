const SCENE_STYLE_ID = "flyleaf-opening-scene-style";

const SCENE_STYLES = `
.flyleaf-scene {
  --scene-bg: #121b20;
  --scene-panel: rgba(28, 40, 46, .94);
  --scene-panel-strong: #1d2b31;
  --scene-line: rgba(224, 235, 229, .13);
  --scene-line-strong: rgba(224, 235, 229, .24);
  --scene-text: #edf2ec;
  --scene-muted: #a7b6b1;
  --scene-subtle: #718580;
  --scene-gold: #d9b77a;
  --scene-green: #86b9a8;
  --scene-danger: #ee9a8f;
  position: fixed;
  inset: 0;
  z-index: 10040;
  overflow: auto;
  box-sizing: border-box;
  padding: 18px clamp(16px, 3vw, 42px) 42px;
  color: var(--scene-text);
  background:
    radial-gradient(circle at 10% 4%, rgba(134, 185, 168, .16), transparent 31%),
    radial-gradient(circle at 92% 0%, rgba(217, 183, 122, .12), transparent 25%),
    linear-gradient(145deg, var(--scene-bg), #17242a);
  color-scheme: dark;
  font-family: Inter, "Noto Sans SC", "Microsoft YaHei", sans-serif;
}
.flyleaf-scene * { box-sizing: border-box; }
.flyleaf-scene button, .flyleaf-scene input, .flyleaf-scene textarea { font: inherit; }
.flyleaf-scene button { cursor: pointer; }
.flyleaf-scene button:focus-visible, .flyleaf-scene input:focus-visible, .flyleaf-scene textarea:focus-visible {
  outline: 3px solid rgba(217, 183, 122, .46);
  outline-offset: 2px;
}
.flyleaf-scene__topbar {
  width: min(1360px, 100%);
  margin: 0 auto 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.flyleaf-scene__brand { display: flex; align-items: center; gap: 11px; }
.flyleaf-scene__brand-mark {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(217, 183, 122, .46);
  border-radius: 12px;
  color: var(--scene-gold);
  background: rgba(217, 183, 122, .08);
  font-family: Georgia, serif;
  font-size: 20px;
}
.flyleaf-scene__brand strong { display: block; font-size: 13px; letter-spacing: .1em; }
.flyleaf-scene__brand small { display: block; margin-top: 2px; color: var(--scene-subtle); font-size: 9px; letter-spacing: .12em; }
.flyleaf-scene__top-actions { display: flex; gap: 8px; align-items: center; }
.flyleaf-scene__stage {
  padding: 6px 9px;
  border: 1px solid var(--scene-line);
  border-radius: 999px;
  color: var(--scene-muted);
  background: rgba(255, 255, 255, .035);
  font-size: 9px;
}
.flyleaf-scene__button {
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid var(--scene-line-strong);
  border-radius: 10px;
  color: var(--scene-text);
  background: rgba(255, 255, 255, .045);
}
.flyleaf-scene__hero {
  width: min(1360px, 100%);
  margin: 0 auto 16px;
  padding: clamp(24px, 4vw, 38px);
  border: 1px solid var(--scene-line);
  border-radius: 24px;
  background:
    linear-gradient(110deg, var(--scene-panel-strong), rgba(29, 43, 49, .84)),
    var(--scene-panel);
  box-shadow: 0 24px 70px rgba(0, 0, 0, .22);
}
.flyleaf-scene__eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--scene-gold);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .16em;
}
.flyleaf-scene__eyebrow::before { content: ""; width: 20px; height: 1px; background: currentColor; }
.flyleaf-scene__hero h1 { margin: 12px 0 8px; font-size: clamp(24px, 3.2vw, 38px); }
.flyleaf-scene__hero p { max-width: 760px; margin: 0; color: var(--scene-muted); font-size: 12px; line-height: 1.75; }
.flyleaf-scene__layout {
  width: min(1360px, 100%);
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(250px, 310px);
  gap: 14px;
  align-items: start;
}
.flyleaf-scene__main { display: grid; gap: 14px; min-width: 0; }
.flyleaf-scene__panel, .flyleaf-scene__aside-card {
  border: 1px solid var(--scene-line);
  border-radius: 20px;
  background: var(--scene-panel);
}
.flyleaf-scene__panel { padding: clamp(18px, 2.4vw, 26px); }
.flyleaf-scene__section-head { margin-bottom: 16px; }
.flyleaf-scene__section-head span { color: var(--scene-green); font-size: 8px; font-weight: 800; letter-spacing: .15em; }
.flyleaf-scene__section-head h2 { margin: 6px 0 5px; font-size: 20px; }
.flyleaf-scene__section-head p { margin: 0; color: var(--scene-muted); font-size: 10.5px; line-height: 1.65; }
.flyleaf-scene__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.flyleaf-scene__field { display: grid; gap: 6px; align-content: start; }
.flyleaf-scene__field.is-wide { grid-column: 1 / -1; }
.flyleaf-scene__field-head {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: baseline;
}
.flyleaf-scene__field label { color: var(--scene-text); font-size: 11px; font-weight: 650; }
.flyleaf-scene__requirement { color: var(--scene-subtle); font-size: 8.5px; }
.flyleaf-scene__requirement.is-required { color: var(--scene-gold); }
.flyleaf-scene__input, .flyleaf-scene__textarea {
  width: 100%;
  border: 1px solid var(--scene-line);
  border-radius: 11px;
  color: var(--scene-text);
  background: rgba(255, 255, 255, .04);
  transition: border-color .15s ease, background .15s ease;
}
.flyleaf-scene__input { min-height: 40px; padding: 0 11px; }
.flyleaf-scene__textarea { min-height: 82px; padding: 10px 11px; resize: vertical; line-height: 1.6; }
.flyleaf-scene__input:hover, .flyleaf-scene__textarea:hover { border-color: var(--scene-line-strong); }
.flyleaf-scene__hint { margin: 0; color: var(--scene-subtle); font-size: 9px; line-height: 1.55; }
.flyleaf-scene__candidate {
  margin: 0;
  padding: 7px 8px;
  border-radius: 8px;
  color: var(--scene-muted);
  background: rgba(134, 185, 168, .055);
  font-size: 9px;
  line-height: 1.55;
}
.flyleaf-scene__candidate strong { color: var(--scene-green); font-weight: 650; }
.flyleaf-scene__relationships { display: grid; gap: 8px; }
.flyleaf-scene__relationship {
  display: grid;
  grid-template-columns: minmax(120px, .72fr) minmax(0, 1.4fr) auto;
  gap: 8px;
}
.flyleaf-scene__remove {
  min-width: 40px;
  min-height: 40px;
  border: 1px solid var(--scene-line);
  border-radius: 10px;
  color: var(--scene-muted);
  background: rgba(255, 255, 255, .025);
}
.flyleaf-scene__inline-action {
  justify-self: start;
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid rgba(134, 185, 168, .28);
  border-radius: 9px;
  color: var(--scene-green);
  background: rgba(134, 185, 168, .06);
  font-size: 9.5px;
}
.flyleaf-scene__aside { position: sticky; top: 18px; display: grid; gap: 12px; }
.flyleaf-scene__aside-card { padding: 18px; }
.flyleaf-scene__aside-card h2 { margin: 0 0 10px; font-size: 14px; }
.flyleaf-scene__aside-card p { margin: 0; color: var(--scene-muted); font-size: 10px; line-height: 1.68; }
.flyleaf-scene__facts { display: grid; margin: 13px 0 0; }
.flyleaf-scene__facts div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-top: 1px solid var(--scene-line);
  font-size: 9.5px;
}
.flyleaf-scene__facts dt { color: var(--scene-subtle); }
.flyleaf-scene__facts dd { margin: 0; text-align: right; }
.flyleaf-scene__progress {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin-top: 13px;
}
.flyleaf-scene__progress span {
  height: 5px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .08);
}
.flyleaf-scene__progress span.is-ready { background: var(--scene-green); }
.flyleaf-scene__summary-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 10px; }
.flyleaf-scene__summary-tag {
  padding: 4px 7px;
  border: 1px solid var(--scene-line);
  border-radius: 999px;
  color: var(--scene-muted);
  background: rgba(255, 255, 255, .025);
  font-size: 8.5px;
}
.flyleaf-scene__evidence { display: grid; gap: 5px; margin: 10px 0 0; padding: 0; list-style: none; }
.flyleaf-scene__evidence li { color: var(--scene-muted); font-size: 9px; line-height: 1.5; }
.flyleaf-scene__warning {
  margin: 0 !important;
  padding: 9px 10px;
  border: 1px solid rgba(217, 183, 122, .26);
  border-radius: 10px;
  color: var(--scene-gold) !important;
  background: rgba(217, 183, 122, .065);
  font-size: 9.5px !important;
}
.flyleaf-scene__error {
  margin: 0 !important;
  padding: 10px;
  border: 1px solid rgba(238, 154, 143, .28);
  border-radius: 10px;
  color: var(--scene-danger) !important;
  background: rgba(238, 154, 143, .07);
  font-size: 10px !important;
}
.flyleaf-scene__notice {
  margin: 0 !important;
  padding: 9px 10px;
  border: 1px solid rgba(134, 185, 168, .26);
  border-radius: 10px;
  color: var(--scene-green) !important;
  background: rgba(134, 185, 168, .06);
  font-size: 9.5px !important;
}
.flyleaf-scene__actions { display: grid; gap: 8px; }
.flyleaf-scene__primary, .flyleaf-scene__secondary {
  min-height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  font-size: 10.5px;
  font-weight: 700;
}
.flyleaf-scene__primary {
  border: 1px solid rgba(217, 183, 122, .46);
  color: #1b231f;
  background: var(--scene-gold);
}
.flyleaf-scene__secondary {
  border: 1px solid var(--scene-line-strong);
  color: var(--scene-text);
  background: rgba(255, 255, 255, .035);
}
.flyleaf-scene__primary:disabled, .flyleaf-scene__secondary:disabled { opacity: .52; cursor: not-allowed; }
.flyleaf-scene__note { margin-top: 10px !important; color: var(--scene-subtle) !important; font-size: 9px !important; }
.flyleaf-scene__loading {
  min-height: 320px;
  display: grid;
  place-items: center;
  padding: 28px;
  border: 1px solid var(--scene-line);
  border-radius: 20px;
  color: var(--scene-muted);
  background: var(--scene-panel);
  text-align: center;
}
@media (max-width: 840px) {
  .flyleaf-scene__layout { grid-template-columns: 1fr; }
  .flyleaf-scene__aside { position: static; }
  .flyleaf-scene__fields { grid-template-columns: 1fr; }
  .flyleaf-scene__relationship { grid-template-columns: 1fr; }
}
`;

function sceneError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function publicError(error) {
  return {
    code: typeof error?.code === "string" ? error.code : "SCENE_DRAFT_FAILED",
    message: String(error?.message || error || "场景草稿操作失败"),
  };
}

function emptyFormValues() {
  return {
    displayName: "",
    identity: "",
    location: "",
    time: "",
    situation: "",
    presentText: "",
    relationships: [],
  };
}

function formFromDraft(draft) {
  if (!draft) return emptyFormValues();
  return {
    displayName: draft.values.protagonist.displayName,
    identity: draft.values.protagonist.identity,
    location: draft.values.scene.location,
    time: draft.values.scene.time,
    situation: draft.values.scene.situation,
    presentText: draft.values.cast.present.join("\n"),
    relationships: draft.values.relationships.map(relationship => ({
      person: relationship.person,
      relation: relationship.relation,
    })),
  };
}

function valuesFromForm(form) {
  return {
    protagonist: {
      displayName: form.displayName,
      identity: form.identity,
    },
    scene: {
      location: form.location,
      time: form.time,
      situation: form.situation,
    },
    cast: {
      present: form.presentText
        .split(/\r?\n/)
        .map(person => person.trim())
        .filter(Boolean),
    },
    relationships: form.relationships
      .filter(relationship =>
        relationship.person.trim() || relationship.relation.trim())
      .map(relationship => ({
        person: relationship.person,
        relation: relationship.relation,
      })),
  };
}

function validateSceneDraftResult(value, gameId) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || value.gameId !== gameId
    || typeof value.analysisId !== "string"
    || !isPlainObject(value.card)
    || (value.draft !== null && (!isPlainObject(value.draft)
      || !Number.isSafeInteger(value.draft.revision)
      || !isPlainObject(value.draft.values)))
    || !Array.isArray(value.selectedSources)
    || !Array.isArray(value.slotCandidates)
    || !isPlainObject(value.capabilityHypothesis)) {
    throw sceneError(
      "SCENE_DRAFT_RESPONSE_INVALID",
      "场景草稿接口返回了无效结果",
    );
  }
  return value;
}

function installStyles() {
  if (typeof document === "undefined") return () => {};
  const existing = document.getElementById?.(SCENE_STYLE_ID);
  if (existing) return () => {};
  const style = document.createElement("style");
  style.id = SCENE_STYLE_ID;
  style.textContent = SCENE_STYLES;
  (document.head || document.documentElement).appendChild(style);
  return () => style.remove();
}

function slotFor(analysis, slotId) {
  return analysis.slotCandidates.find(slot => slot.slotId === slotId) || null;
}

function slotHint(slot) {
  if (!slot) return null;
  return "检测线索：" + slot.valueSummary;
}

function countRequired(values) {
  return [
    values.protagonist.displayName,
    values.scene.location,
    values.scene.situation,
  ].filter(value => typeof value === "string" && value.trim()).length;
}

export function createOpeningScenePage({
  React,
  h,
  tavernUi,
  handlerName,
  gameId,
} = {}) {
  if (!React
    || typeof React.createElement !== "function"
    || typeof React.useState !== "function"
    || typeof React.useEffect !== "function") {
    throw new TypeError("Opening scene page requires the DSH-provided React runtime");
  }
  if (!h || typeof h !== "function") {
    throw new TypeError("Opening scene page requires a React createElement function");
  }
  if (!tavernUi || typeof tavernUi.callHost !== "function") {
    throw new TypeError("Opening scene page requires tavernUi.callHost");
  }
  if (typeof handlerName !== "string" || !handlerName) {
    throw new TypeError("Opening scene page requires the settings handler name");
  }
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw new TypeError("Opening scene page requires a non-empty gameId");
  }

  return function OpeningScenePage({
    analysis,
    close,
    back,
  }) {
    const selectedSourceIds = analysis.sourceScope.selectedSources
      .map(source => source.sourceId);
    const [state, setState] = React.useState({
      loading: true,
      busy: false,
      context: null,
      form: emptyFormValues(),
      error: null,
      notice: "",
    });

    async function load() {
      setState(previous => ({
        ...previous,
        loading: previous.context === null,
        busy: previous.context !== null,
        error: null,
        notice: "",
      }));
      try {
        const result = validateSceneDraftResult(
          await tavernUi.callHost(handlerName, {
            op: "readSceneDraft",
            gameId: gameId.trim(),
            analysisId: analysis.analysisId,
            selectedSourceIds,
          }),
          gameId.trim(),
        );
        setState({
          loading: false,
          busy: false,
          context: result,
          form: formFromDraft(result.draft),
          error: null,
          notice: "",
        });
      } catch (error) {
        setState(previous => ({
          ...previous,
          loading: false,
          busy: false,
          error: publicError(error),
        }));
      }
    }

    React.useEffect(() => {
      void load();
    }, [gameId, analysis.analysisId]);

    async function save() {
      if (state.busy || !state.context) return;
      setState(previous => ({
        ...previous,
        busy: true,
        error: null,
        notice: "",
      }));
      try {
        const result = validateSceneDraftResult(
          await tavernUi.callHost(handlerName, {
            op: "saveSceneDraft",
            gameId: gameId.trim(),
            analysisId: state.context.analysisId,
            selectedSourceIds,
            expectedRevision: state.context.draft?.revision ?? null,
            values: valuesFromForm(state.form),
          }),
          gameId.trim(),
        );
        setState(previous => ({
          ...previous,
          busy: false,
          context: result,
          form: formFromDraft(result.draft),
          error: null,
          notice: result.draft
            ? "场景草稿已保存为 revision " + result.draft.revision + "。"
            : "",
        }));
      } catch (error) {
        setState(previous => ({
          ...previous,
          busy: false,
          error: publicError(error),
        }));
      }
    }

    function updateField(field, value) {
      setState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          [field]: value,
        },
        notice: "",
      }));
    }

    function updateRelationship(index, field, value) {
      setState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          relationships: previous.form.relationships.map((relationship, itemIndex) =>
            itemIndex === index
              ? { ...relationship, [field]: value }
              : relationship,
          ),
        },
        notice: "",
      }));
    }

    function addRelationship() {
      setState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          relationships: previous.form.relationships.length >= 12
            ? previous.form.relationships
            : [...previous.form.relationships, { person: "", relation: "" }],
        },
      }));
    }

    function removeRelationship(index) {
      setState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          relationships: previous.form.relationships.filter(
            (_, itemIndex) => itemIndex !== index,
          ),
        },
      }));
    }

    const closePage = () => {
      if (typeof close === "function") close();
    };
    const backPage = () => {
      if (typeof back === "function") back();
    };
    const topbar = h("header", { className: "flyleaf-scene__topbar" },
      h("div", { className: "flyleaf-scene__brand" },
        h("span", { className: "flyleaf-scene__brand-mark", "aria-hidden": "true" }, "✧"),
        h("div", null,
          h("strong", null, "故事开局"),
          h("small", null, "通用开局设定"),
        ),
      ),
      h("div", { className: "flyleaf-scene__top-actions" },
        h("span", { className: "flyleaf-scene__stage" }, "阶段 3 · 场景起始包"),
        h("button", {
          type: "button",
          className: "flyleaf-scene__button",
          onClick: backPage,
        }, "返回资料检测"),
        h("button", {
          type: "button",
          className: "flyleaf-scene__button",
          onClick: closePage,
        }, "返回酒馆"),
      ),
    );

    if (state.loading) {
      return h("main", { className: "flyleaf-scene", "aria-busy": "true" },
        topbar,
        h("section", { className: "flyleaf-scene__loading", role: "status" },
          h("div", null,
            h("p", null, "正在读取本局已保存的场景草稿…"),
            h("p", { className: "flyleaf-scene__note" },
              "读取会重新核对人物卡 revision、资料范围和来源摘要。",
            ),
          ),
        ),
      );
    }

    const context = state.context;
    const values = valuesFromForm(state.form);
    const requiredCount = countRequired(values);
    const missingRequired = requiredCount === 3
      ? ""
      : "还需补全：" + [
          !values.protagonist.displayName.trim() ? "玩家称呼" : "",
          !values.scene.location.trim() ? "开场地点" : "",
          !values.scene.situation.trim() ? "开局情境" : "",
        ].filter(Boolean).join("、");
    const worldBases = analysis.styleProfile.worldBases
      .slice(0, 2)
      .map(item => item.label);
    const evidence = analysis.sourceScope.selectedEntries.slice(0, 3);
    const programVariableStatus = context?.capabilityHypothesis
      ?.engine?.extensionVariables || "unknown";
    const slotIds = {
      displayName: "protagonist.displayName",
      identity: "protagonist.identity",
      location: "scene.location",
      time: "scene.time",
      situation: "scene.situation",
      present: "cast.present",
      relationships: "relationships",
    };

    function candidate(field) {
      const hint = slotHint(slotFor(analysis, slotIds[field]));
      return hint
        ? h("p", { className: "flyleaf-scene__candidate" },
            h("strong", null, "资料候选"),
            " · " + hint.slice("检测线索：".length),
          )
        : null;
    }

    return h("main", {
      className: "flyleaf-scene",
      "data-scene-draft-id": context?.draft?.draftId || "",
      "data-scene-draft-revision": context?.draft
        ? String(context.draft.revision)
        : "",
      "aria-busy": state.busy ? "true" : "false",
    },
      topbar,
      h("section", { className: "flyleaf-scene__hero" },
        h("span", { className: "flyleaf-scene__eyebrow" }, "把这一局落到具体场景"),
        h("h1", null, analysis.card.name || "当前人物卡"),
        h("p", null,
          "这里只确认会影响开局状态的少量字段。开场白在独立 Page 4 处理，"
          + "程序式引擎变量也不会在本页冒充已生效。",
        ),
      ),
      h("div", { className: "flyleaf-scene__layout" },
        h("div", { className: "flyleaf-scene__main" },
          h("section", { className: "flyleaf-scene__panel", "aria-label": "玩家主体" },
            h("header", { className: "flyleaf-scene__section-head" },
              h("span", null, "PROTAGONIST"),
              h("h2", null, "玩家主体"),
              h("p", null, "只定义这一局开场时玩家是谁，不复制人物卡里的人物目录。"),
            ),
            h("div", { className: "flyleaf-scene__fields" },
              h("div", { className: "flyleaf-scene__field" },
                h("div", { className: "flyleaf-scene__field-head" },
                  h("label", { htmlFor: "scene-display-name" }, "玩家称呼"),
                  h("span", {
                    className: "flyleaf-scene__requirement is-required",
                  }, "必填"),
                ),
                h("input", {
                  id: "scene-display-name",
                  className: "flyleaf-scene__input",
                  value: state.form.displayName,
                  maxLength: 120,
                  placeholder: "这一局使用的称呼",
                  onChange: event => updateField("displayName", event.target.value),
                }),
                candidate("displayName"),
              ),
              h("div", { className: "flyleaf-scene__field" },
                h("div", { className: "flyleaf-scene__field-head" },
                  h("label", { htmlFor: "scene-identity" }, "身份 / 职业"),
                  h("span", { className: "flyleaf-scene__requirement" }, "可选"),
                ),
                h("input", {
                  id: "scene-identity",
                  className: "flyleaf-scene__input",
                  value: state.form.identity,
                  maxLength: 240,
                  placeholder: "例如：旅店新来的住客",
                  onChange: event => updateField("identity", event.target.value),
                }),
                candidate("identity"),
              ),
            ),
          ),
          h("section", { className: "flyleaf-scene__panel", "aria-label": "场景与情境" },
            h("header", { className: "flyleaf-scene__section-head" },
              h("span", null, "SCENE"),
              h("h2", null, "场景与情境"),
              h("p", null, "地点和一句话情境必须明确；其余字段可以暂留空。"),
            ),
            h("div", { className: "flyleaf-scene__fields" },
              h("div", { className: "flyleaf-scene__field" },
                h("div", { className: "flyleaf-scene__field-head" },
                  h("label", { htmlFor: "scene-location" }, "开场地点"),
                  h("span", {
                    className: "flyleaf-scene__requirement is-required",
                  }, "必填"),
                ),
                h("input", {
                  id: "scene-location",
                  className: "flyleaf-scene__input",
                  value: state.form.location,
                  maxLength: 240,
                  placeholder: "这一局从哪里开始",
                  onChange: event => updateField("location", event.target.value),
                }),
                candidate("location"),
              ),
              h("div", { className: "flyleaf-scene__field" },
                h("div", { className: "flyleaf-scene__field-head" },
                  h("label", { htmlFor: "scene-time" }, "时间 / 时点"),
                  h("span", { className: "flyleaf-scene__requirement" }, "可选"),
                ),
                h("input", {
                  id: "scene-time",
                  className: "flyleaf-scene__input",
                  value: state.form.time,
                  maxLength: 160,
                  placeholder: "清晨、雨季、某个年代",
                  onChange: event => updateField("time", event.target.value),
                }),
                candidate("time"),
              ),
              h("div", { className: "flyleaf-scene__field is-wide" },
                h("div", { className: "flyleaf-scene__field-head" },
                  h("label", { htmlFor: "scene-situation" }, "开局情境"),
                  h("span", {
                    className: "flyleaf-scene__requirement is-required",
                  }, "必填"),
                ),
                h("textarea", {
                  id: "scene-situation",
                  className: "flyleaf-scene__textarea",
                  value: state.form.situation,
                  maxLength: 600,
                  placeholder: "用一两句话说明开场正在发生什么。不要在这里写完整开场白。",
                  onChange: event => updateField("situation", event.target.value),
                }),
                h("p", { className: "flyleaf-scene__hint" },
                  "这是状态摘要，不是叙事开场。完整开场在 Page 4 单独选择或改写。",
                ),
                candidate("situation"),
              ),
            ),
          ),
          h("section", { className: "flyleaf-scene__panel", "aria-label": "在场人物与初始关系" },
            h("header", { className: "flyleaf-scene__section-head" },
              h("span", null, "CAST"),
              h("h2", null, "在场人物与初始关系"),
              h("p", null,
                "只写这一局开场真正需要的人物，不要求导入完整世界书或人物列表。",
              ),
            ),
            h("div", { className: "flyleaf-scene__fields" },
              h("div", { className: "flyleaf-scene__field is-wide" },
                h("div", { className: "flyleaf-scene__field-head" },
                  h("label", { htmlFor: "scene-present" }, "开场在场人物"),
                  h("span", { className: "flyleaf-scene__requirement" }, "可空"),
                ),
                h("textarea", {
                  id: "scene-present",
                  className: "flyleaf-scene__textarea",
                  value: state.form.presentText,
                  placeholder: "每行一个人物；留空表示暂不指定。",
                  onChange: event => updateField("presentText", event.target.value),
                }),
                candidate("present"),
              ),
              h("div", { className: "flyleaf-scene__field is-wide" },
                h("div", { className: "flyleaf-scene__field-head" },
                  h("label", null, "初始关系"),
                  h("span", { className: "flyleaf-scene__requirement" }, "可选"),
                ),
                h("div", { className: "flyleaf-scene__relationships" },
                  state.form.relationships.map((relationship, index) =>
                    h("div", {
                      className: "flyleaf-scene__relationship",
                      key: "relationship-" + index,
                    },
                      h("input", {
                        className: "flyleaf-scene__input",
                        value: relationship.person,
                        maxLength: 120,
                        placeholder: "人物",
                        "aria-label": "关系人物 " + (index + 1),
                        onChange: event =>
                          updateRelationship(index, "person", event.target.value),
                      }),
                      h("input", {
                        className: "flyleaf-scene__input",
                        value: relationship.relation,
                        maxLength: 240,
                        placeholder: "与玩家的初始关系",
                        "aria-label": "关系说明 " + (index + 1),
                        onChange: event =>
                          updateRelationship(index, "relation", event.target.value),
                      }),
                      h("button", {
                        type: "button",
                        className: "flyleaf-scene__remove",
                        "aria-label": "移除关系 " + (index + 1),
                        onClick: () => removeRelationship(index),
                      }, "×"),
                    ),
                  ),
                ),
                h("button", {
                  type: "button",
                  className: "flyleaf-scene__inline-action",
                  onClick: addRelationship,
                }, "+ 添加一条关系"),
                candidate("relationships"),
              ),
            ),
          ),
        ),
        h("aside", { className: "flyleaf-scene__aside" },
          h("section", { className: "flyleaf-scene__aside-card" },
            h("h2", null, "场景草稿"),
            h("p", null,
              missingRequired
                ? missingRequired + "。未完成时仍可保存草稿，但不能进入下一阶段。"
                : "三个必填项已完成；可以保存草稿，开场白将在下一步处理。",
            ),
            h("div", {
              className: "flyleaf-scene__progress",
              "aria-label": "必填项完成度 " + requiredCount + " / 3",
            },
              [0, 1, 2].map(index =>
                h("span", {
                  key: "progress-" + index,
                  className: index < requiredCount ? "is-ready" : "",
                }),
              ),
            ),
            h("dl", { className: "flyleaf-scene__facts" },
              h("div", null,
                h("dt", null, "必填完成"),
                h("dd", null, requiredCount + " / 3"),
              ),
              h("div", null,
                h("dt", null, "草稿 revision"),
                h("dd", null, context?.draft ? String(context.draft.revision) : "尚未保存"),
              ),
              h("div", null,
                h("dt", null, "资料范围"),
                h("dd", null, String(analysis.sourceScope.selectedSources.length) + " 个来源"),
              ),
            ),
          ),
          h("section", { className: "flyleaf-scene__aside-card" },
            h("h2", null, "沿用 Page 2 的检测"),
            h("p", null, analysis.styleProfile.summary),
            h("div", { className: "flyleaf-scene__summary-tags" },
              worldBases.map(label =>
                h("span", { className: "flyleaf-scene__summary-tag", key: label }, label),
              ),
            ),
            evidence.length > 0
              ? h("ul", { className: "flyleaf-scene__evidence" },
                  evidence.map(entry =>
                    h("li", { key: entry.sourceId + ":" + entry.entryId }, entry.title),
                  ),
                )
              : h("p", { className: "flyleaf-scene__note" },
                  "本局没有额外世界书条目；只使用卡片自身资料。",
                ),
          ),
          h("section", { className: "flyleaf-scene__aside-card" },
            h("h2", null, "生效边界"),
            context?.staleReason
              ? h("p", { className: "flyleaf-scene__warning", role: "status" },
                  context.staleReason
                  + " 你仍可编辑内容；保存后会重新绑定当前检测结果。",
                )
              : null,
            h("p", { className: "flyleaf-scene__warning" },
              programVariableStatus === "supported"
                || programVariableStatus === "partial"
                ? "目标程序变量仍需在冻结前逐项验证消费方式；本页不会显示未验证值已生效。"
                : "当前卡未证明支持程序式变量；本页不会伪造引擎字段，也不会写入 MVU。",
            ),
          ),
          h("section", { className: "flyleaf-scene__aside-card" },
            state.error
              ? h("p", { className: "flyleaf-scene__error", role: "alert" },
                  state.error.message,
                )
              : null,
            state.notice
              ? h("p", { className: "flyleaf-scene__notice", role: "status" },
                  state.notice,
                )
              : null,
            h("div", { className: "flyleaf-scene__actions" },
              h("button", {
                type: "button",
                className: "flyleaf-scene__primary",
                disabled: state.busy,
                onClick: () => void save(),
              }, state.busy ? "正在保存…" : "保存场景草稿"),
              h("button", {
                type: "button",
                className: "flyleaf-scene__secondary",
                disabled: true,
                title: "Page 4 开场白将在下一步接通",
              }, "下一阶段：开场白（待接通）"),
            ),
            h("p", { className: "flyleaf-scene__note" },
              "保存只更新本局草稿，不启动程序式引擎，也不会产生游玩状态。",
            ),
          ),
        ),
      ),
    );
  };
}

export function registerOpeningSceneStyles() {
  return installStyles();
}
