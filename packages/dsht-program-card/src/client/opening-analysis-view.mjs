import {
  createOpeningScenePage,
  registerOpeningSceneStyles,
} from "./opening-scene-view.mjs";

const ANALYSIS_STYLE_ID = "dsht-opening-analysis-style";

const ANALYSIS_STYLES = `
.dsht-analysis {
  --analysis-bg: #121b20;
  --analysis-panel: rgba(28, 40, 46, .94);
  --analysis-panel-strong: #1d2b31;
  --analysis-line: rgba(224, 235, 229, .13);
  --analysis-line-strong: rgba(224, 235, 229, .24);
  --analysis-text: #edf2ec;
  --analysis-muted: #a7b6b1;
  --analysis-subtle: #718580;
  --analysis-gold: #d9b77a;
  --analysis-green: #86b9a8;
  --analysis-danger: #ee9a8f;
  position: fixed;
  inset: 0;
  z-index: 10030;
  overflow: auto;
  box-sizing: border-box;
  padding: 18px clamp(16px, 3vw, 42px) 42px;
  color: var(--analysis-text);
  background:
    radial-gradient(circle at 8% 0%, rgba(134, 185, 168, .17), transparent 31%),
    radial-gradient(circle at 92% 12%, rgba(217, 183, 122, .12), transparent 28%),
    linear-gradient(145deg, var(--analysis-bg), #17242a);
  color-scheme: dark;
  font-family: Inter, "Noto Sans SC", "Microsoft YaHei", sans-serif;
}
.dsht-analysis * { box-sizing: border-box; }
.dsht-analysis button, .dsht-analysis input { font: inherit; }
.dsht-analysis button { cursor: pointer; }
.dsht-analysis button:focus-visible, .dsht-analysis input:focus-visible {
  outline: 3px solid rgba(217, 183, 122, .46);
  outline-offset: 2px;
}
.dsht-analysis__topbar {
  width: min(1360px, 100%);
  margin: 0 auto 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.dsht-analysis__brand { display: flex; align-items: center; gap: 11px; }
.dsht-analysis__brand-mark {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(217, 183, 122, .46);
  border-radius: 12px;
  color: var(--analysis-gold);
  background: rgba(217, 183, 122, .08);
  font-family: Georgia, serif;
  font-size: 20px;
}
.dsht-analysis__brand strong { display: block; font-size: 13px; letter-spacing: .1em; }
.dsht-analysis__brand small { display: block; margin-top: 2px; color: var(--analysis-subtle); font-size: 9px; letter-spacing: .12em; }
.dsht-analysis__top-actions { display: flex; align-items: center; gap: 9px; }
.dsht-analysis__stage {
  padding: 6px 9px;
  border: 1px solid var(--analysis-line);
  border-radius: 999px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .035);
  font-size: 9px;
}
.dsht-analysis__close {
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid var(--analysis-line-strong);
  border-radius: 10px;
  color: var(--analysis-text);
  background: rgba(255, 255, 255, .045);
}
.dsht-analysis__hero {
  position: relative;
  width: min(1360px, 100%);
  margin: 0 auto 16px;
  overflow: hidden;
  padding: clamp(24px, 4vw, 38px);
  border: 1px solid var(--analysis-line);
  border-radius: 24px;
  background:
    linear-gradient(110deg, var(--analysis-panel-strong), rgba(29, 43, 49, .84)),
    var(--analysis-panel);
  box-shadow: 0 24px 70px rgba(0, 0, 0, .22);
}
.dsht-analysis__hero::after {
  content: "";
  position: absolute;
  width: 330px;
  height: 330px;
  right: -90px;
  top: -205px;
  border: 1px solid rgba(217, 183, 122, .32);
  border-radius: 50%;
  box-shadow:
    0 0 0 24px rgba(217, 183, 122, .035),
    0 0 0 58px rgba(134, 185, 168, .025);
}
.dsht-analysis__eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--analysis-gold);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .16em;
}
.dsht-analysis__eyebrow::before { content: ""; width: 20px; height: 1px; background: currentColor; }
.dsht-analysis__hero h1 { position: relative; margin: 12px 0 8px; font-size: clamp(24px, 3.2vw, 38px); }
.dsht-analysis__hero p { position: relative; max-width: 760px; margin: 0; color: var(--analysis-muted); font-size: 12px; line-height: 1.75; }
.dsht-analysis__hero-meta {
  position: absolute;
  right: 28px;
  bottom: 22px;
  color: var(--analysis-subtle);
  font-size: 9px;
  letter-spacing: .12em;
}
.dsht-analysis__layout {
  width: min(1360px, 100%);
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(250px, 300px);
  gap: 14px;
  align-items: start;
}
.dsht-analysis__main { display: grid; gap: 14px; min-width: 0; }
.dsht-analysis__panel, .dsht-analysis__aside-card {
  border: 1px solid var(--analysis-line);
  border-radius: 20px;
  background: var(--analysis-panel);
}
.dsht-analysis__panel { padding: clamp(18px, 2.4vw, 26px); }
.dsht-analysis__section-head { display: flex; justify-content: space-between; gap: 16px; align-items: start; margin-bottom: 16px; }
.dsht-analysis__section-head span { color: var(--analysis-green); font-size: 8px; font-weight: 800; letter-spacing: .15em; }
.dsht-analysis__section-head h2 { margin: 6px 0 5px; font-size: 20px; }
.dsht-analysis__section-head p { max-width: 760px; margin: 0; color: var(--analysis-muted); font-size: 10.5px; line-height: 1.65; }
.dsht-analysis__confidence {
  flex: none;
  padding: 6px 9px;
  border: 1px solid rgba(134, 185, 168, .28);
  border-radius: 999px;
  color: var(--analysis-green);
  background: rgba(134, 185, 168, .07);
  font-size: 9px;
}
.dsht-analysis__style-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.dsht-analysis__style-card {
  min-height: 128px;
  padding: 14px;
  border: 1px solid var(--analysis-line);
  border-radius: 14px;
  background: rgba(255, 255, 255, .035);
}
.dsht-analysis__style-card.is-primary {
  border-color: rgba(217, 183, 122, .38);
  background: linear-gradient(130deg, rgba(217, 183, 122, .1), rgba(255, 255, 255, .025));
}
.dsht-analysis__style-card h3 { margin: 0; font-size: 12px; }
.dsht-analysis__style-score { display: block; margin-top: 5px; color: var(--analysis-subtle); font-size: 9px; }
.dsht-analysis__tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.dsht-analysis__tag {
  padding: 4px 7px;
  border: 1px solid var(--analysis-line);
  border-radius: 999px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .03);
  font-size: 9px;
}
.dsht-analysis__evidence { display: grid; gap: 6px; margin: 12px 0 0; padding: 0; list-style: none; }
.dsht-analysis__evidence li { color: var(--analysis-muted); font-size: 9.5px; line-height: 1.55; }
.dsht-analysis__evidence strong { color: var(--analysis-text); font-weight: 600; }
.dsht-analysis__reason {
  margin: 12px 0 0;
  color: var(--analysis-muted);
  font-size: 9.5px;
  line-height: 1.65;
}
.dsht-analysis__source-list, .dsht-analysis__slot-list { display: grid; gap: 8px; }
.dsht-analysis__source {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 11px 12px;
  border: 1px solid var(--analysis-line);
  border-radius: 12px;
  background: rgba(255, 255, 255, .025);
}
.dsht-analysis__source input { width: 16px; height: 16px; accent-color: var(--analysis-gold); }
.dsht-analysis__source strong { display: block; overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.dsht-analysis__source small { display: block; margin-top: 3px; color: var(--analysis-subtle); font-size: 9px; }
.dsht-analysis__source em { color: var(--analysis-green); font-size: 9px; font-style: normal; }
.dsht-analysis__empty {
  padding: 16px;
  border: 1px dashed var(--analysis-line-strong);
  border-radius: 12px;
  color: var(--analysis-muted);
  font-size: 10.5px;
  line-height: 1.65;
}
.dsht-analysis__entry-evidence {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px;
  margin-top: 12px;
}
.dsht-analysis__entry {
  padding: 11px 12px;
  border: 1px solid var(--analysis-line);
  border-radius: 11px;
  background: rgba(255, 255, 255, .025);
}
.dsht-analysis__entry strong { display: block; font-size: 10.5px; }
.dsht-analysis__entry small { display: block; margin-top: 4px; color: var(--analysis-subtle); font-size: 9px; }
.dsht-analysis__entry p { margin: 8px 0 0; color: var(--analysis-muted); font-size: 9.5px; line-height: 1.6; }
.dsht-analysis__slot {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  padding: 11px 12px;
  border-top: 1px solid var(--analysis-line);
}
.dsht-analysis__slot:first-child { border-top: 0; }
.dsht-analysis__slot strong { display: block; font-size: 10.5px; }
.dsht-analysis__slot span { display: block; margin-top: 4px; color: var(--analysis-muted); font-size: 9.5px; line-height: 1.55; }
.dsht-analysis__slot-status {
  align-self: start;
  padding: 4px 7px;
  border: 1px solid var(--analysis-line);
  border-radius: 999px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .03);
  font-size: 8.5px;
}
.dsht-analysis__slot-status[data-status="ready"] { color: var(--analysis-green); border-color: rgba(134, 185, 168, .28); }
.dsht-analysis__slot-status[data-status="needs-choice"] { color: var(--analysis-gold); border-color: rgba(217, 183, 122, .3); }
.dsht-analysis__aside { position: sticky; top: 18px; display: grid; gap: 12px; }
.dsht-analysis__aside-card { padding: 18px; }
.dsht-analysis__aside-card h2 { margin: 0 0 10px; font-size: 14px; }
.dsht-analysis__aside-card p { margin: 0; color: var(--analysis-muted); font-size: 10px; line-height: 1.68; }
.dsht-analysis__facts { display: grid; gap: 0; margin: 13px 0 0; }
.dsht-analysis__facts div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-top: 1px solid var(--analysis-line);
  font-size: 9.5px;
}
.dsht-analysis__facts dt { color: var(--analysis-subtle); }
.dsht-analysis__facts dd { margin: 0; text-align: right; }
.dsht-analysis__diagnostics { display: grid; gap: 7px; margin: 11px 0 0; padding: 0; list-style: none; }
.dsht-analysis__diagnostic {
  padding: 8px 9px;
  border-radius: 9px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .035);
  font-size: 9px;
  line-height: 1.55;
}
.dsht-analysis__diagnostic[data-level="warning"] { color: var(--analysis-gold); }
.dsht-analysis__diagnostic[data-level="blocked"] { color: var(--analysis-danger); }
.dsht-analysis__actions { display: grid; gap: 8px; }
.dsht-analysis__primary, .dsht-analysis__secondary {
  min-height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  font-size: 10.5px;
  font-weight: 700;
}
.dsht-analysis__primary {
  border: 1px solid rgba(217, 183, 122, .46);
  color: #1b231f;
  background: var(--analysis-gold);
}
.dsht-analysis__secondary {
  border: 1px solid var(--analysis-line-strong);
  color: var(--analysis-text);
  background: rgba(255, 255, 255, .035);
}
.dsht-analysis__primary:disabled, .dsht-analysis__secondary:disabled { opacity: .55; cursor: wait; }
.dsht-analysis__note { margin-top: 10px !important; color: var(--analysis-subtle) !important; font-size: 9px !important; }
.dsht-analysis__error {
  margin: 0;
  padding: 12px;
  border: 1px solid rgba(238, 154, 143, .28);
  border-radius: 11px;
  color: var(--analysis-danger);
  background: rgba(238, 154, 143, .07);
  font-size: 10.5px;
}
.dsht-analysis__loading {
  min-height: 320px;
  display: grid;
  place-items: center;
  padding: 28px;
  border: 1px solid var(--analysis-line);
  border-radius: 20px;
  color: var(--analysis-muted);
  background: var(--analysis-panel);
  text-align: center;
}
@media (max-width: 840px) {
  .dsht-analysis__layout { grid-template-columns: 1fr; }
  .dsht-analysis__aside { position: static; }
  .dsht-analysis__style-grid { grid-template-columns: 1fr; }
  .dsht-analysis__hero-meta { display: none; }
}
`;

function analysisError(code, message, cause) {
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
    code: typeof error?.code === "string" ? error.code : "OPENING_ANALYSIS_FAILED",
    message: String(error?.message || error || "开局资料检测失败"),
  };
}

function validateAnalysis(value, gameId) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || value.gameId !== gameId
    || typeof value.analysisId !== "string"
    || !isPlainObject(value.card)
    || !isPlainObject(value.styleProfile)
    || !Array.isArray(value.styleProfile.worldBases)
    || !isPlainObject(value.sourceScope)
    || !Array.isArray(value.sourceScope.availableSources)
    || !Array.isArray(value.sourceScope.selectedSources)
    || !Array.isArray(value.sourceScope.selectedEntries)
    || !Array.isArray(value.slotCandidates)
    || !Array.isArray(value.diagnostics)
    || !isPlainObject(value.capabilityHypothesis)) {
    throw analysisError(
      "OPENING_ANALYSIS_RESPONSE_INVALID",
      "开局资料检测返回了无效结果",
    );
  }
  return value;
}

function installStyles() {
  if (typeof document === "undefined") return () => {};
  const existing = document.getElementById?.(ANALYSIS_STYLE_ID);
  if (existing) return () => {};
  const style = document.createElement("style");
  style.id = ANALYSIS_STYLE_ID;
  style.textContent = ANALYSIS_STYLES;
  (document.head || document.documentElement).appendChild(style);
  return () => style.remove();
}

function percent(value) {
  const numeric = typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : 0;
  return Math.round(numeric * 100) + "%";
}

function categoryCard(h, category, primary) {
  const hasTags = Array.isArray(category.matched) && category.matched.length > 0;
  const hasEvidence = Array.isArray(category.evidence)
    && category.evidence.length > 0;
  return h("article", {
    key: category.id,
    className: "dsht-analysis__style-card"
      + (primary ? " is-primary" : ""),
  },
    h("h3", null, category.label || category.id),
    h("span", { className: "dsht-analysis__style-score" },
      "置信度 " + percent(category.confidence),
    ),
    hasTags
      ? h("div", { className: "dsht-analysis__tags" },
          category.matched.slice(0, 6).map(term =>
            h("span", { className: "dsht-analysis__tag", key: term }, term),
          ),
        )
      : null,
    hasEvidence
      ? h("ul", { className: "dsht-analysis__evidence" },
          category.evidence.slice(0, 2).map((evidence, index) =>
            h("li", { key: (evidence.entryId || evidence.title) + ":" + index },
              h("strong", null, evidence.title || "来源证据"),
              evidence.matched?.length
                ? " · " + evidence.matched.join("、")
                : "",
            ),
          ),
        )
      : null,
    !hasTags && !hasEvidence && typeof category.reason === "string"
      ? h("p", { className: "dsht-analysis__reason" }, category.reason)
      : null,
  );
}

function statusLabel(status) {
  if (status === "ready") return "可继续";
  if (status === "needs-choice") return "待选择";
  if (status === "unsupported") return "暂不支持";
  if (status === "insufficient-evidence") return "证据不足";
  return "待确认";
}

export function registerOpeningAnalysisOverlay({
  tavernUi,
  React,
  pluginName,
  gameId,
  onClose,
} = {}) {
  if (!tavernUi || typeof tavernUi.callHost !== "function") {
    throw new TypeError("Opening analysis overlay requires tavernUi.callHost");
  }
  if (typeof tavernUi.openOverlay !== "function") {
    throw analysisError(
      "OPENING_ANALYSIS_OVERLAY_UNAVAILABLE",
      "当前宿主版本不支持全页开局资料检测",
    );
  }
  if (!React
    || typeof React.createElement !== "function"
    || typeof React.useState !== "function"
    || typeof React.useEffect !== "function") {
    throw new TypeError("Opening analysis overlay requires the DSH-provided React runtime");
  }
  if (typeof pluginName !== "string" || !pluginName) {
    throw new TypeError("Opening analysis overlay requires the package name");
  }
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw new TypeError("Opening analysis overlay requires a non-empty gameId");
  }
  if (onClose !== undefined && typeof onClose !== "function") {
    throw new TypeError("Opening analysis overlay onClose must be a function");
  }
  const h = React.createElement;
  const handlerName = pluginName + "/opening-settings";
  const OpeningScenePage = createOpeningScenePage({
    React,
    h,
    tavernUi,
    handlerName,
    gameId: gameId.trim(),
  });

  function OpeningAnalysisPage({ close }) {
    const [state, setState] = React.useState({
      loading: true,
      busy: false,
      analysis: null,
      selectedSourceIds: [],
      error: null,
    });
    const [page, setPage] = React.useState("analysis");

    async function load(selectedSourceIds) {
      setState(previous => ({
        ...previous,
        loading: previous.analysis === null,
        busy: previous.analysis !== null,
        error: null,
      }));
      try {
        const result = validateAnalysis(
          await tavernUi.callHost(handlerName, {
            op: "analyzeOpening",
            gameId,
            ...(selectedSourceIds === undefined
              ? {}
              : { selectedSourceIds }),
          }),
          gameId,
        );
        setState({
          loading: false,
          busy: false,
          analysis: result,
          selectedSourceIds: result.sourceScope.selectedSources
            .map(source => source.sourceId),
          error: null,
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
    }, [gameId]);

    const analysis = state.analysis;
    const style = analysis?.styleProfile;
    const worldBases = Array.isArray(style?.worldBases) ? style.worldBases : [];
    const traits = Array.isArray(style?.traits) ? style.traits : [];
    const tone = Array.isArray(style?.tone) ? style.tone : [];
    const playFocus = Array.isArray(style?.playFocus) ? style.playFocus : [];
    const sources = analysis?.sourceScope?.availableSources || [];
    const selectedSources = new Set(state.selectedSourceIds);
    const entries = analysis?.sourceScope?.selectedEntries || [];
    const slots = analysis?.slotCandidates || [];
    const diagnostics = analysis?.diagnostics || [];
    const changedScope = analysis
      ? analysis.sourceScope.selectedSources.length !== state.selectedSourceIds.length
        || analysis.sourceScope.selectedSources.some(source =>
          !selectedSources.has(source.sourceId),
        )
      : false;

    function toggleSource(sourceId) {
      if (state.busy) return;
      setState(previous => ({
        ...previous,
        selectedSourceIds: previous.selectedSourceIds.includes(sourceId)
          ? previous.selectedSourceIds.filter(value => value !== sourceId)
          : [...previous.selectedSourceIds, sourceId],
      }));
    }

    const closePage = () => {
      if (typeof close === "function") close();
    };
    const topbar = h("header", { className: "dsht-analysis__topbar" },
      h("div", { className: "dsht-analysis__brand" },
        h("span", { className: "dsht-analysis__brand-mark", "aria-hidden": "true" }, "✧"),
        h("div", null,
          h("strong", null, "故事开局"),
          h("small", null, "通用开局设定"),
        ),
      ),
      h("div", { className: "dsht-analysis__top-actions" },
        h("span", { className: "dsht-analysis__stage" }, "阶段 2 · 世界与资料检测"),
        h("button", {
          type: "button",
          className: "dsht-analysis__close",
          onClick: closePage,
        }, "返回酒馆"),
      ),
    );

    if (page === "scene" && analysis) {
      return h(OpeningScenePage, {
        analysis,
        close: closePage,
        back: () => setPage("analysis"),
      });
    }

    if (state.loading) {
      return h("main", { className: "dsht-analysis", "aria-busy": "true" },
        topbar,
        h("section", { className: "dsht-analysis__loading", role: "status" },
          h("div", null,
            h("p", null, "正在读取当前人物卡与相关世界书…"),
            h("p", { className: "dsht-analysis__note" },
              "只读取本局需要的有限资料，不建立第二套卡片或世界书目录。",
            ),
          ),
        ),
      );
    }

    if (!analysis) {
      return h("main", { className: "dsht-analysis" },
        topbar,
        h("section", { className: "dsht-analysis__panel" },
          h("p", { className: "dsht-analysis__error", role: "alert" },
            state.error?.message || "没有取得开局检测结果",
          ),
          h("button", {
            type: "button",
            className: "dsht-analysis__secondary",
            disabled: state.busy,
            onClick: () => void load(),
          }, state.busy ? "正在重试…" : "重试检测"),
        ),
      );
    }

    return h("main", {
      className: "dsht-analysis",
      "data-analysis-id": analysis.analysisId,
      "data-card-revision": String(analysis.card.revision),
      "aria-busy": state.busy ? "true" : "false",
    },
      topbar,
      h("section", { className: "dsht-analysis__hero" },
        h("span", { className: "dsht-analysis__eyebrow" }, "先看清资料，再决定这一局怎样开始"),
        h("h1", null, analysis.card.name || "当前人物卡"),
        h("p", null, style.summary),
        h("span", { className: "dsht-analysis__hero-meta" },
          "人物卡 revision " + analysis.card.revision,
        ),
      ),
      h("div", { className: "dsht-analysis__layout" },
        h("div", { className: "dsht-analysis__main" },
          h("section", {
            className: "dsht-analysis__panel",
            "aria-label": "已检测到的世界风格",
          },
            h("header", { className: "dsht-analysis__section-head" },
              h("div", null,
                h("span", null, "DETECTED STYLE"),
                h("h2", null, "已检测到的世界风格"),
                h("p", null,
                  "这是检索、排序和默认提示，不是卡片准入条件，也不会自动开放沙盘。",
                ),
              ),
              h("span", { className: "dsht-analysis__confidence" },
                "整体置信度 " + percent(style.confidence),
              ),
            ),
            h("div", { className: "dsht-analysis__style-grid" },
              worldBases.map((category, index) =>
                categoryCard(h, category, index === 0)),
              traits.map(category => categoryCard(h, category, false)),
              tone.map(category => categoryCard(h, category, false)),
              playFocus.map(category => categoryCard(h, category, false)),
            ),
          ),
          h("section", {
            className: "dsht-analysis__panel",
            "aria-label": "本次开局使用的资料范围",
          },
            h("header", { className: "dsht-analysis__section-head" },
              h("div", null,
                h("span", null, "SOURCE SCOPE"),
                h("h2", null, "本次开局使用的资料范围"),
                h("p", null,
                  "取消勾选后重新检测，插件会在服务端重新验证来源；不会读取整个宿主资料库。",
                ),
              ),
              h("span", { className: "dsht-analysis__confidence" },
                analysis.sourceScope.coverage === "enough"
                  ? "证据充足"
                  : analysis.sourceScope.coverage === "partial"
                    ? "证据部分可用"
                    : "证据不足",
              ),
            ),
            sources.length > 0
              ? h("div", { className: "dsht-analysis__source-list" },
                  sources.map(source => h("label", {
                    key: source.sourceId,
                    className: "dsht-analysis__source",
                  },
                    h("input", {
                      type: "checkbox",
                      checked: selectedSources.has(source.sourceId),
                      disabled: state.busy,
                      onChange: () => toggleSource(source.sourceId),
                      "aria-label": "检测来源 " + source.name,
                    }),
                    h("span", null,
                      h("strong", null, source.name),
                      h("small", null,
                        (source.currentCardEmbedded ? "当前卡内嵌世界书" : "宿主已启用世界书")
                          + " · "
                          + source.entryCount
                          + " 条",
                      ),
                    ),
                    h("em", null, source.currentCardEmbedded ? "卡内" : "全局"),
                  )),
                )
              : h("div", { className: "dsht-analysis__empty" },
                  "没有检测到当前卡内嵌或宿主已启用的独立世界书；本次仅使用卡内元数据与开场。",
                ),
            entries.length > 0
              ? h("div", { className: "dsht-analysis__entry-evidence" },
                  entries.slice(0, 6).map(entry => h("article", {
                    key: entry.sourceId + ":" + entry.entryId,
                    className: "dsht-analysis__entry",
                  },
                    h("strong", null, entry.title),
                    h("small", null,
                      [...entry.matched, "相关证据"].filter(Boolean).join(" · "),
                    ),
                    h("p", null, entry.excerpt),
                  )),
                )
              : null,
          ),
          h("section", {
            className: "dsht-analysis__panel",
            "aria-label": "基于资料检测出的开局线索",
          },
            h("header", { className: "dsht-analysis__section-head" },
              h("div", null,
                h("span", null, "STARTING CLUES"),
                h("h2", null, "基于资料检测出的开局线索"),
                h("p", null,
                  "这里只说明现有资料能支持什么。具体人物、地点、关系和开场将在后续步骤由玩家确认。",
                ),
              ),
            ),
            h("div", { className: "dsht-analysis__slot-list" },
              slots.map(slot => h("div", {
                key: slot.slotId,
                className: "dsht-analysis__slot",
              },
                h("div", null,
                  h("strong", null, slot.label),
                  h("span", null, slot.valueSummary),
                ),
                h("span", {
                  className: "dsht-analysis__slot-status",
                  "data-status": slot.status,
                }, statusLabel(slot.status)),
              )),
            ),
          ),
        ),
        h("aside", { className: "dsht-analysis__aside" },
          h("section", { className: "dsht-analysis__aside-card" },
            h("h2", null, "本页边界"),
            h("p", null,
              "Page 2 只完成世界风格和资料范围检测。它不会创建开局、不会启动程序式引擎，也不会复制人物卡或世界书正文。",
            ),
            h("dl", { className: "dsht-analysis__facts" },
              h("div", null,
                h("dt", null, "检测来源"),
                h("dd", null, state.selectedSourceIds.length + " 个"),
              ),
              h("div", null,
                h("dt", null, "开场候选"),
                h("dd", null, analysis.openings.length + " 个"),
              ),
              h("div", null,
                h("dt", null, "引擎目标"),
                h("dd", null,
                  analysis.capabilityHypothesis.engine.targetKind === "dshcard-game-mode"
                    ? "程序式 GameMode"
                    : "宿主原生叙事",
                ),
              ),
              h("div", null,
                h("dt", null, "沙盘状态"),
                h("dd", null,
                  analysis.capabilityHypothesis.sandbox.status === "unknown"
                    ? "待验证"
                    : "当前不可用",
                ),
              ),
            ),
            h("p", { className: "dsht-analysis__note" },
              "检测结果尚未冻结，也未写入目标引擎。",
            ),
          ),
          diagnostics.length > 0
            ? h("section", { className: "dsht-analysis__aside-card" },
                h("h2", null, "提示"),
                h("ul", { className: "dsht-analysis__diagnostics" },
                  diagnostics.map((diagnostic, index) => h("li", {
                    key: diagnostic.code + ":" + index,
                    className: "dsht-analysis__diagnostic",
                    "data-level": diagnostic.level,
                  }, diagnostic.message)),
                ),
              )
            : null,
          h("section", { className: "dsht-analysis__aside-card" },
            state.error
              ? h("p", { className: "dsht-analysis__error", role: "alert" },
                  state.error.message,
                )
              : null,
            h("div", { className: "dsht-analysis__actions" },
              h("button", {
                type: "button",
                className: "dsht-analysis__primary",
                disabled: state.busy || changedScope,
                onClick: () => setPage("scene"),
              }, "继续配置场景起始包"),
              h("button", {
                type: "button",
                className: "dsht-analysis__secondary",
                disabled: state.busy || !changedScope,
                onClick: () => void load(state.selectedSourceIds),
              }, state.busy ? "正在重新检测…" : "按所选来源重新检测"),
              h("button", {
                type: "button",
                className: "dsht-analysis__secondary",
                disabled: state.busy,
                onClick: closePage,
              }, "结束本页，稍后继续"),
            ),
            h("p", { className: "dsht-analysis__note" },
              "若刚刚修改了资料来源，请先重新检测；结束本页不会取消这次场景开局。",
            ),
          ),
        ),
      ),
    );
  }

  const disposeStyles = installStyles();
  const disposeSceneStyles = registerOpeningSceneStyles();
  let active = true;
  let overlay;
  try {
    overlay = tavernUi.openOverlay({
      gameId: gameId.trim(),
      render: ({ close }) => h(OpeningAnalysisPage, { close }),
      onClose: () => {
        if (active && typeof onClose === "function") onClose();
      },
    });
  } catch (error) {
    disposeStyles();
    disposeSceneStyles();
    throw error;
  }
  return () => {
    if (!active) return;
    active = false;
    if (overlay && typeof overlay.close === "function") {
      try { overlay.close(); } catch {}
    }
    disposeStyles();
    disposeSceneStyles();
  };
}
