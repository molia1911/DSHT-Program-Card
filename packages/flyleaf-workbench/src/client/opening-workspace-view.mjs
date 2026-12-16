import { createOpeningWorkspaceController } from "./opening-workspace-controller.mjs";
import {
  initialOpeningValues,
  visibleOpeningFields,
} from "../opening/field-engine.mjs";

const STYLE_ID = "flyleaf-opening-workspace-v2-style";

const STYLES = `
.flyleaf-ow {
  --ow-bg: #0f171d;
  --ow-panel: rgba(26, 39, 46, .93);
  --ow-panel-strong: #1c2a32;
  --ow-soft: rgba(255,255,255,.045);
  --ow-soft-hover: rgba(255,255,255,.075);
  --ow-line: rgba(222,235,230,.12);
  --ow-line-strong: rgba(222,235,230,.22);
  --ow-text: #edf3ee;
  --ow-muted: #a2b3b1;
  --ow-subtle: #708684;
  --ow-accent: #d7b778;
  --ow-accent-cool: #8eb9ad;
  --ow-ink: #16211e;
  --ow-surface: #17242b;
  --ow-danger: #ee988d;
  --ow-success: #8bc4a5;
  position: fixed;
  inset: 0;
  z-index: 10001;
  overflow: auto;
  padding: 20px clamp(16px, 3vw, 44px) 48px;
  color: var(--ow-text);
  background:
    radial-gradient(circle at 9% -8%, rgba(144,184,171,.2), transparent 34%),
    radial-gradient(circle at 92% 12%, rgba(215,183,120,.13), transparent 30%),
    linear-gradient(145deg, var(--ow-bg), #152229);
  color-scheme: dark;
  font-family: Inter, "SF Pro Display", "Segoe UI", "Noto Sans SC", sans-serif;
}
.flyleaf-ow * { box-sizing: border-box; }
.flyleaf-ow button, .flyleaf-ow input, .flyleaf-ow textarea { font: inherit; }
.flyleaf-ow button { cursor: pointer; }
.flyleaf-ow button:focus-visible, .flyleaf-ow input:focus-visible, .flyleaf-ow textarea:focus-visible {
  outline: 3px solid rgba(215,183,120,.42);
  outline-offset: 2px;
}
.flyleaf-ow__top, .flyleaf-ow__hero, .flyleaf-ow__layout { width: min(1420px, 100%); margin-right: auto; margin-left: auto; }
.flyleaf-ow__top { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.flyleaf-ow__brand { display: flex; align-items: center; gap: 11px; min-width: 0; }
.flyleaf-ow__mark {
  width: 38px; height: 38px; display: grid; place-items: center; flex: none;
  border: 1px solid rgba(215,183,120,.45); border-radius: 13px;
  color: var(--ow-accent); background: rgba(215,183,120,.07);
  font: 22px Georgia, serif;
}
.flyleaf-ow__brand strong { display: block; font-size: 13px; letter-spacing: .12em; }
.flyleaf-ow__brand small { display: block; margin-top: 3px; color: var(--ow-muted); font-size: 9px; letter-spacing: .14em; }
.flyleaf-ow__status {
  display: inline-flex; align-items: center; gap: 7px; color: var(--ow-muted); font-size: 10px;
}
.flyleaf-ow__status::before {
  content: ""; width: 7px; height: 7px; border-radius: 50%;
  background: var(--ow-accent); box-shadow: 0 0 0 4px rgba(215,183,120,.1);
}
.flyleaf-ow__top-actions { display: flex; align-items: center; gap: 14px; }
.flyleaf-ow__exit {
  min-height: 32px; padding: 6px 12px; border: 1px solid var(--ow-line-strong);
  border-radius: 10px; color: var(--ow-text); background: var(--ow-soft);
  font-size: 10px;
}
.flyleaf-ow__exit:hover { border-color: rgba(215,183,120,.45); background: var(--ow-soft-hover); }
.flyleaf-ow__hero {
  position: relative; overflow: hidden; margin-bottom: 16px; padding: 26px 30px;
  border: 1px solid var(--ow-line); border-radius: 24px;
  background: linear-gradient(112deg, var(--ow-panel-strong), color-mix(in srgb, var(--ow-panel-strong) 84%, var(--ow-accent) 16%));
  box-shadow: 0 24px 70px rgba(0,0,0,.22);
}
.flyleaf-ow__hero::after {
  content: ""; position: absolute; width: 320px; height: 320px; right: 2%; top: -230px;
  border: 1px solid rgba(215,183,120,.28); border-radius: 50%;
  box-shadow: 0 0 0 24px rgba(215,183,120,.035), 0 0 0 58px rgba(215,183,120,.02);
}
.flyleaf-ow__eyebrow { position: relative; z-index: 1; color: var(--ow-accent); font-size: 9px; font-weight: 800; letter-spacing: .16em; }
.flyleaf-ow__hero h1 { position: relative; z-index: 1; margin: 10px 0 7px; font-size: clamp(26px, 3.3vw, 40px); font-weight: 650; }
.flyleaf-ow__hero p { position: relative; z-index: 1; max-width: 760px; margin: 0; color: var(--ow-muted); font-size: 12px; line-height: 1.75; }
.flyleaf-ow__hero-meta { position: absolute; right: 30px; bottom: 22px; color: var(--ow-subtle); font-size: 9px; letter-spacing: .14em; text-align: right; }
.flyleaf-ow__layout { display: grid; grid-template-columns: minmax(0, 1fr) 310px; gap: 16px; align-items: start; }
.flyleaf-ow__main, .flyleaf-ow__aside-card {
  border: 1px solid var(--ow-line); border-radius: 20px; background: var(--ow-panel);
  box-shadow: 0 10px 32px rgba(0,0,0,.11);
}
.flyleaf-ow__main { padding: clamp(18px, 2.6vw, 28px); }
.flyleaf-ow__aside { position: sticky; top: 16px; display: grid; gap: 12px; }
.flyleaf-ow__aside-card { padding: 17px; }
.flyleaf-ow__section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; margin-bottom: 16px; }
.flyleaf-ow__section-head span { color: var(--ow-accent); font-size: 9px; font-weight: 800; letter-spacing: .13em; }
.flyleaf-ow__section-head h2 { margin: 5px 0 0; font-size: 21px; }
.flyleaf-ow__section-head p { margin: 5px 0 0; color: var(--ow-muted); font-size: 11px; line-height: 1.65; }
.flyleaf-ow__profile-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 11px; }
.flyleaf-ow__profile {
  position: relative; min-height: 152px; padding: 18px; border: 1px solid var(--ow-line);
  border-radius: 16px; color: var(--ow-text); background: var(--ow-soft); text-align: left;
  transition: transform .16s ease, border-color .16s ease, background .16s ease;
}
.flyleaf-ow__profile:hover:not(:disabled) { transform: translateY(-2px); border-color: rgba(215,183,120,.45); background: var(--ow-soft-hover); }
.flyleaf-ow__profile strong { display: block; padding-right: 32px; font-size: 15px; }
.flyleaf-ow__profile p { margin: 9px 0 0; color: var(--ow-muted); font-size: 10.5px; line-height: 1.7; }
.flyleaf-ow__profile small { display: block; margin-top: 12px; color: var(--ow-subtle); font-size: 9px; letter-spacing: .08em; }
.flyleaf-ow__profile::after {
  content: "→"; position: absolute; right: 16px; top: 15px; color: var(--ow-accent); font-size: 17px;
}
.flyleaf-ow__profile:disabled { opacity: .45; cursor: wait; }
.flyleaf-ow__fields { display: grid; gap: 16px; }
.flyleaf-ow__group {
  display: grid; gap: 5px; margin-top: 6px; padding: 12px 14px; border-left: 2px solid var(--ow-accent);
  background: linear-gradient(90deg, rgba(215,183,120,.08), transparent 72%);
}
.flyleaf-ow__group strong { font-size: 13px; }
.flyleaf-ow__group p { margin: 0; color: var(--ow-muted); font-size: 10px; line-height: 1.6; }
.flyleaf-ow__note { padding: 12px 14px; border: 1px solid rgba(142,185,173,.24); border-radius: 12px; background: rgba(142,185,173,.065); }
.flyleaf-ow__note strong { display: block; color: var(--ow-accent-cool); font-size: 10px; }
.flyleaf-ow__note p { margin: 4px 0 0; color: var(--ow-muted); font-size: 10.5px; line-height: 1.65; }
.flyleaf-ow__field { display: grid; gap: 7px; min-width: 0; }
.flyleaf-ow__label { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 11px; font-weight: 650; }
.flyleaf-ow__label small { color: var(--ow-subtle); font-size: 9px; font-weight: 450; text-align: right; }
.flyleaf-ow__input, .flyleaf-ow__textarea {
  width: 100%; min-height: 43px; padding: 10px 12px; border: 1px solid var(--ow-line-strong);
  border-radius: 11px; color: var(--ow-text); background: rgba(14,25,31,.83); font-size: 12px;
}
.flyleaf-ow__textarea { min-height: 100px; resize: vertical; line-height: 1.7; }
.flyleaf-ow__choices, .flyleaf-ow__multi { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; }
.flyleaf-ow__choice {
  position: relative; min-height: 60px; padding: 11px 13px; border: 1px solid var(--ow-line);
  border-radius: 12px; color: var(--ow-text); background: var(--ow-soft); text-align: left;
}
.flyleaf-ow__choice:hover { border-color: var(--ow-line-strong); background: var(--ow-soft-hover); }
.flyleaf-ow__choice[aria-checked="true"], .flyleaf-ow__choice[aria-pressed="true"] {
  border-color: rgba(215,183,120,.65); background: rgba(215,183,120,.1);
}
.flyleaf-ow__choice strong { display: block; padding-right: 22px; font-size: 11px; }
.flyleaf-ow__choice span { display: block; margin-top: 4px; color: var(--ow-muted); font-size: 9.5px; line-height: 1.55; }
.flyleaf-ow__choice::after {
  content: ""; position: absolute; right: 12px; top: 14px; width: 8px; height: 8px;
  border: 1px solid var(--ow-line-strong); border-radius: 50%;
}
.flyleaf-ow__choice[aria-checked="true"]::after, .flyleaf-ow__choice[aria-pressed="true"]::after {
  border-color: var(--ow-accent); background: var(--ow-accent); box-shadow: 0 0 0 3px rgba(215,183,120,.12);
}
.flyleaf-ow__slider-row { display: grid; grid-template-columns: minmax(0,1fr) 64px; gap: 12px; align-items: center; }
.flyleaf-ow__slider-row input { width: 100%; accent-color: var(--ow-accent); }
.flyleaf-ow__slider-row output { text-align: right; font-size: 12px; font-weight: 700; }
.flyleaf-ow__toggle {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  min-height: 48px; padding: 10px 13px; border: 1px solid var(--ow-line); border-radius: 12px; background: var(--ow-soft);
}
.flyleaf-ow__toggle span { color: var(--ow-muted); font-size: 10px; }
.flyleaf-ow__toggle input { width: 19px; height: 19px; accent-color: var(--ow-accent); }
.flyleaf-ow__modules { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 11px; }
.flyleaf-ow__module {
  min-height: 32px; padding: 7px 10px; border: 1px solid var(--ow-line); border-radius: 999px;
  color: var(--ow-muted); background: var(--ow-soft); font-size: 9.5px;
}
.flyleaf-ow__module[aria-pressed="true"] { color: var(--ow-text); border-color: rgba(142,185,173,.56); background: rgba(142,185,173,.1); }
.flyleaf-ow__module:disabled { opacity: .78; cursor: default; }
.flyleaf-ow__pane-tabs { display: flex; gap: 7px; margin-bottom: 17px; padding: 5px; border: 1px solid var(--ow-line); border-radius: 13px; background: rgba(255,255,255,.025); }
.flyleaf-ow__pane-tabs button {
  flex: 1; min-height: 36px; border: 1px solid transparent; border-radius: 9px;
  color: var(--ow-muted); background: transparent; font-size: 10px; font-weight: 700;
}
.flyleaf-ow__pane-tabs button[aria-selected="true"] {
  border-color: rgba(215,183,120,.45); color: var(--ow-text); background: rgba(215,183,120,.1);
}
.flyleaf-ow__sources { display: grid; gap: 9px; margin-top: 11px; }
.flyleaf-ow__source {
  padding: 12px 13px; border: 1px solid var(--ow-line); border-radius: 13px;
  background: var(--ow-soft);
}
.flyleaf-ow__source-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.flyleaf-ow__source-head strong { font-size: 11px; }
.flyleaf-ow__source-head small { display: block; margin-top: 3px; color: var(--ow-subtle); font-size: 9px; }
.flyleaf-ow__source-head button {
  min-height: 28px; padding: 0 10px; border: 1px solid var(--ow-line-strong);
  border-radius: 999px; color: var(--ow-muted); background: var(--ow-surface);
  font-size: 9px;
}
.flyleaf-ow__source-head button:disabled, .flyleaf-ow__entry:disabled { opacity: .5; cursor: wait; }
.flyleaf-ow__entries { display: grid; gap: 7px; margin-top: 10px; }
.flyleaf-ow__entry {
  position: relative; padding: 10px 12px; border: 1px solid var(--ow-line);
  border-radius: 11px; color: var(--ow-text); background: rgba(12,22,28,.5); text-align: left;
}
.flyleaf-ow__entry[aria-pressed="true"] { border-color: rgba(142,185,173,.55); background: rgba(142,185,173,.09); }
.flyleaf-ow__entry strong { display: block; padding-right: 24px; font-size: 10px; }
.flyleaf-ow__entry p {
  display: -webkit-box; margin: 5px 0 0; overflow: hidden; color: var(--ow-muted);
  font-size: 9px; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
}
.flyleaf-ow__entry::after {
  content: "＋"; position: absolute; right: 11px; top: 9px; color: var(--ow-accent-cool);
  font-size: 12px;
}
.flyleaf-ow__entry[aria-pressed="true"]::after { content: "✓"; color: var(--ow-accent); }
.flyleaf-ow__review { display: grid; gap: 12px; }
.flyleaf-ow__review-section {
  padding: 14px; border: 1px solid var(--ow-line); border-radius: 14px; background: var(--ow-soft);
}
.flyleaf-ow__review-section h3 { margin: 0 0 9px; font-size: 12px; }
.flyleaf-ow__review-section ul { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.flyleaf-ow__review-section li {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
  color: var(--ow-muted); font-size: 9.5px; line-height: 1.55;
}
.flyleaf-ow__review-section li strong { color: var(--ow-text); font-weight: 600; text-align: right; }
.flyleaf-ow__review-missing { color: var(--ow-danger); }
.flyleaf-ow__digest {
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
  font-size: 8.5px !important;
  overflow-wrap: anywhere;
}
.flyleaf-ow__summary-card {
  margin-top: 12px; padding: 14px; border: 1px solid var(--ow-line); border-radius: 14px;
  background: linear-gradient(140deg, rgba(215,183,120,.1), var(--ow-soft));
}
.flyleaf-ow__summary-card strong { display: block; font-size: 14px; }
.flyleaf-ow__summary-card small { display: block; margin-top: 4px; color: var(--ow-muted); font-size: 9.5px; }
.flyleaf-ow__summary-list { display: grid; gap: 0; margin: 11px 0 0; }
.flyleaf-ow__summary-list > div { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-top: 1px solid var(--ow-line); font-size: 9.5px; }
.flyleaf-ow__summary-list dt { color: var(--ow-muted); }
.flyleaf-ow__summary-list dd { max-width: 62%; margin: 0; overflow-wrap: anywhere; text-align: right; }
.flyleaf-ow__progress { height: 5px; margin: 10px 0 7px; overflow: hidden; border-radius: 99px; background: rgba(255,255,255,.07); }
.flyleaf-ow__progress span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--ow-accent-cool), var(--ow-accent)); }
.flyleaf-ow__hint { margin: 0; color: var(--ow-subtle); font-size: 9.5px; line-height: 1.6; }
.flyleaf-ow__footer { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-top: 22px; padding-top: 17px; border-top: 1px solid var(--ow-line); }
.flyleaf-ow__save {
  min-height: 42px; padding: 0 18px; border: 0; border-radius: 11px;
  color: var(--ow-ink); background: var(--ow-accent); font-size: 11px; font-weight: 800;
  box-shadow: 0 7px 20px rgba(215,183,120,.15);
}
.flyleaf-ow__save:disabled { opacity: .42; cursor: wait; }
.flyleaf-ow__actions { display: flex; align-items: center; gap: 9px; }
.flyleaf-ow__secondary {
  min-height: 42px; padding: 0 15px; border: 1px solid var(--ow-line-strong);
  border-radius: 11px; color: var(--ow-text); background: var(--ow-soft);
  font-size: 10.5px; font-weight: 700;
}
.flyleaf-ow__secondary:hover:not(:disabled) { background: var(--ow-soft-hover); }
.flyleaf-ow__secondary:disabled { opacity: .42; cursor: wait; }
.flyleaf-ow__save-note { color: var(--ow-muted); font-size: 9.5px; }
.flyleaf-ow__message { margin: 0; color: var(--ow-success); font-size: 10px; }
.flyleaf-ow__error { margin: 0; padding: 10px 12px; border: 1px solid rgba(238,152,141,.3); border-radius: 11px; color: var(--ow-danger); background: rgba(238,152,141,.08); font-size: 10.5px; line-height: 1.6; }
.flyleaf-ow__loading { display: grid; min-height: 260px; place-items: center; color: var(--ow-muted); font-size: 11px; }
.flyleaf-ow__stale { margin-bottom: 14px; padding: 14px; border: 1px solid rgba(238,152,141,.3); border-radius: 13px; background: rgba(238,152,141,.08); }
.flyleaf-ow__stale strong { display: block; color: var(--ow-danger); font-size: 11px; }
.flyleaf-ow__stale p { margin: 5px 0 0; color: var(--ow-muted); font-size: 10px; line-height: 1.65; }
@media (max-width: 980px) {
  .flyleaf-ow__layout { grid-template-columns: 1fr; }
  .flyleaf-ow__aside { position: static; grid-template-columns: repeat(2, minmax(0,1fr)); }
}
@media (max-width: 640px) {
  .flyleaf-ow { padding: 12px 12px 32px; }
  .flyleaf-ow__hero { padding: 22px; }
  .flyleaf-ow__hero-meta { display: none; }
  .flyleaf-ow__aside { grid-template-columns: 1fr; }
  .flyleaf-ow__footer { align-items: stretch; flex-direction: column; }
  .flyleaf-ow__actions { flex-direction: column-reverse; }
  .flyleaf-ow__secondary,
  .flyleaf-ow__save { width: 100%; }
}
`;

export function installOpeningWorkspaceStyles(documentObject = globalThis.document) {
  if (!documentObject || typeof documentObject.createElement !== "function") return () => {};
  if (documentObject.getElementById?.(STYLE_ID)) return () => {};
  const style = documentObject.createElement("style");
  style.id = STYLE_ID;
  style.textContent = STYLES;
  documentObject.head.appendChild(style);
  return () => {
    if (style.parentNode) style.parentNode.removeChild(style);
  };
}

function valueKey(value) {
  return JSON.stringify([typeof value, value]);
}

function optionValue(option) {
  return typeof option === "string" ? option : option.value;
}

function errorMessage(error) {
  return String(error?.message || error || "开局设定加载失败");
}

function sourcePolicyLabel(policy) {
  if (policy === "none") return "无需世界书资料";
  if (policy === "required") return "必须选择世界书资料";
  return "世界书资料可选";
}

function sourcesFromDraft(draft) {
  if (!Array.isArray(draft?.sources)) return [];
  return draft.sources.flatMap(source => {
    if (!source || typeof source.sourceId !== "string") return [];
    const entryIds = Array.isArray(source.entryRefs)
      ? source.entryRefs
          .map(entry => entry?.id)
          .filter(entryId => typeof entryId === "string" && entryId)
      : Array.isArray(source.entryIds)
        ? source.entryIds.filter(entryId => typeof entryId === "string" && entryId)
        : [];
    return entryIds.length > 0
      ? [{ sourceId: source.sourceId, entryIds: [...new Set(entryIds)] }]
      : [];
  });
}

export function registerOpeningWorkspaceView({
  tavernUi,
  React,
  gameModeName = "opening",
  idFactory = globalThis.crypto?.randomUUID?.bind(globalThis.crypto),
} = {}) {
  if (!tavernUi || typeof tavernUi.callHost !== "function" || typeof tavernUi.registerGameModeView !== "function") {
    throw new TypeError("Opening workspace view requires tavernUi.callHost/registerGameModeView");
  }
  if (!React || typeof React.createElement !== "function") {
    throw new TypeError("Opening workspace view requires the DSH React runtime");
  }
  if (typeof gameModeName !== "string" || !/^[a-z][a-z0-9._-]{0,63}$/.test(gameModeName)) {
    throw new TypeError("Opening workspace view requires a valid GameMode name");
  }
  const h = React.createElement;
  function OpeningWorkspaceLoadingPage() {
    return h("main", { className: "flyleaf-ow" },
      h("section", { className: "flyleaf-ow__hero" },
        h("span", { className: "flyleaf-ow__eyebrow" }, "OPENING WORKSPACE"),
        h("h1", null, "正在读取开局"),
        h("p", null, "正在连接这一局的开局设置，请稍候。"),
      ),
    );
  }
  const exitToTavern = () => {
    if (typeof document === "undefined") return;
    document.querySelector(".dsh-tavern-game-page > .page-nav button")?.click();
  };

  function TopStatus({ children }) {
    return h("div", { className: "flyleaf-ow__top-actions" },
      h("span", { className: "flyleaf-ow__status" }, children),
      h("button", {
        type: "button",
        className: "flyleaf-ow__exit",
        onClick: exitToTavern,
      }, "返回酒馆"),
    );
  }
  const nextDraftId = typeof idFactory === "function"
    ? idFactory
    : () => "draft-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);

  function OpeningWorkspacePage({
    gameId,
    data,
    error: hostError = null,
    resume,
  }) {
    const controllerRef = React.useRef(null);
    const retriedHostErrorRef = React.useRef("");
    if (!controllerRef.current) {
      controllerRef.current = createOpeningWorkspaceController({
        callHost: (name, input) => tavernUi.callHost(name, input),
      });
    }
    const draftIdRef = React.useRef(null);
    const materialLoadingRef = React.useRef(false);
    const loadingSourceIdsRef = React.useRef(new Set());
    const [view, setView] = React.useState({
      loading: true,
      busy: false,
      state: null,
      values: {},
      selectedOptionalModules: [],
      sources: [],
      pane: "fields",
      materials: { status: "idle", catalog: null, error: null },
      materialSources: {},
      error: null,
      message: "",
    });

    React.useEffect(() => {
      const message = hostError ? String(hostError) : "";
      if (!message) {
        retriedHostErrorRef.current = "";
        return undefined;
      }
      const providerReloaded = /玩法插件未加载|GameMode provider (?:is )?not loaded/i.test(message);
      if (!providerReloaded
        || retriedHostErrorRef.current === message
        || typeof resume !== "function") {
        return undefined;
      }
      retriedHostErrorRef.current = message;
      queueMicrotask(() => resume());
      return undefined;
    }, [hostError, resume]);

    function hydrate(next, { keepValues = false, keepMaterials = false } = {}) {
      const profile = next.selectedProfile;
      const values = profile
        ? initialOpeningValues(
            profile,
            keepValues
              ? view.values
              : next.draft?.values ?? {},
          )
        : {};
      const selectedOptionalModules = profile
        ? next.draft?.selectedOptionalModules ?? []
        : [];
      if (profile && next.draft?.draftId) draftIdRef.current = next.draft.draftId;
      setView(current => ({
        ...current,
        loading: false,
        busy: false,
        state: next,
        values,
        selectedOptionalModules,
        sources: profile?.sourceSelection === "none"
          ? []
          : keepMaterials
            ? current.sources
            : sourcesFromDraft(next.draft),
        pane: keepMaterials ? current.pane : "fields",
        materials: keepMaterials
          ? current.materials
          : { status: "idle", catalog: null, error: null },
        materialSources: keepMaterials ? current.materialSources : {},
        error: null,
      }));
    }

    React.useEffect(() => {
      let active = true;
      void controllerRef.current.initialize({ gameId, gameModeState: data })
        .then(next => {
          if (active) hydrate(next);
        })
        .catch(error => {
          if (active) {
            setView(current => ({
              ...current,
              loading: false,
              busy: false,
              error: errorMessage(error),
            }));
          }
        });
      return () => { active = false; };
    }, [gameId, data?.openingSessionId]);

    async function selectProfile(profile) {
      setView(current => ({ ...current, busy: true, error: null, message: "" }));
      try {
        const next = await controllerRef.current.selectProfile(profile);
        draftIdRef.current = null;
        hydrate(next);
      } catch (error) {
        setView(current => ({ ...current, busy: false, error: errorMessage(error) }));
      }
    }

    function selectedEntryIds(sourceId) {
      return view.sources.find(source => source.sourceId === sourceId)?.entryIds ?? [];
    }

    function selectedEntryCount() {
      return view.sources.reduce((count, source) => count + source.entryIds.length, 0);
    }

    function materialRequirementMet() {
      return profile?.sourceSelection !== "required" || selectedEntryCount() > 0;
    }

    async function loadMaterials() {
      if (!profile
        || profile.sourceSelection === "none"
        || materialLoadingRef.current
        || view.materials.status === "loading"
        || view.materials.status === "ready") {
        return;
      }
      materialLoadingRef.current = true;
      const profileRef = { id: profile.id, version: profile.version };
      setView(current => ({
        ...current,
        materials: { status: "loading", catalog: current.materials.catalog, error: null },
      }));
      try {
        const catalog = await controllerRef.current.listMaterials();
        setView(current => {
          const activeProfile = current.state?.selectedProfile;
          if (activeProfile?.id !== profileRef.id
            || activeProfile?.version !== profileRef.version) {
            return current;
          }
          return {
            ...current,
            materials: { status: "ready", catalog, error: null },
          };
        });
      } catch (error) {
        setView(current => ({
          ...current,
          materials: { status: "error", catalog: null, error: errorMessage(error) },
        }));
      } finally {
        materialLoadingRef.current = false;
      }
    }

    async function showPane(pane) {
      setView(current => ({ ...current, pane, error: null }));
      if (pane === "materials") await loadMaterials();
    }

    async function toggleMaterialSource(sourceId) {
      const currentSource = view.materialSources[sourceId];
      if (currentSource?.expanded) {
        setView(current => ({
          ...current,
          materialSources: {
            ...current.materialSources,
            [sourceId]: { ...currentSource, expanded: false },
          },
        }));
        return;
      }
      if (loadingSourceIdsRef.current.has(sourceId)) return;
      loadingSourceIdsRef.current.add(sourceId);
      setView(current => ({
        ...current,
        materialSources: {
          ...current.materialSources,
          [sourceId]: {
            ...current.materialSources[sourceId],
            expanded: true,
            status: "loading",
            error: null,
          },
        },
      }));
      try {
        const material = await controllerRef.current.readMaterial(sourceId);
        setView(current => ({
          ...current,
          materialSources: {
            ...current.materialSources,
            [sourceId]: {
              expanded: true,
              status: "ready",
              material,
              error: null,
            },
          },
        }));
      } catch (error) {
        setView(current => ({
          ...current,
          materialSources: {
            ...current.materialSources,
            [sourceId]: {
              expanded: true,
              status: "error",
              material: null,
              error: errorMessage(error),
            },
          },
        }));
      } finally {
        loadingSourceIdsRef.current.delete(sourceId);
      }
    }

    function toggleMaterialEntry(sourceId, entryId) {
      if (stale || view.busy) return;
      setView(current => {
        const sources = current.sources.map(source => ({
          sourceId: source.sourceId,
          entryIds: [...source.entryIds],
        }));
        const index = sources.findIndex(source => source.sourceId === sourceId);
        if (index < 0) {
          sources.push({ sourceId, entryIds: [entryId] });
        } else {
          const source = sources[index];
          const entryIndex = source.entryIds.indexOf(entryId);
          if (entryIndex >= 0) source.entryIds.splice(entryIndex, 1);
          else source.entryIds.push(entryId);
          if (source.entryIds.length === 0) sources.splice(index, 1);
        }
        return { ...current, sources, message: "" };
      });
    }

    async function saveDraft() {
      if (!materialRequirementMet()) {
        setView(current => ({
          ...current,
          pane: "materials",
          error: "此开局至少需要选择一个世界书条目。",
        }));
        return;
      }
      if (!draftIdRef.current) draftIdRef.current = nextDraftId();
      setView(current => ({ ...current, busy: true, error: null, message: "" }));
      try {
        const next = await controllerRef.current.saveDraft({
          draftId: draftIdRef.current,
          values: view.values,
          selectedOptionalModules: view.selectedOptionalModules,
          sources: view.sources,
        });
        hydrate(next, { keepValues: true, keepMaterials: true });
        setView(current => ({
          ...current,
          message: "草稿已保存 · Revision " + next.draft.revision,
        }));
      } catch (error) {
        setView(current => ({ ...current, busy: false, error: errorMessage(error) }));
      }
    }

    async function completeOpening() {
      if (!materialRequirementMet()) {
        setView(current => ({
          ...current,
          pane: "materials",
          error: "此开局至少需要选择一个世界书条目。",
        }));
        return;
      }
      if (!draftIdRef.current) draftIdRef.current = nextDraftId();
      setView(current => ({ ...current, busy: true, error: null, message: "" }));
      try {
        await controllerRef.current.saveDraft({
          draftId: draftIdRef.current,
          values: view.values,
          selectedOptionalModules: view.selectedOptionalModules,
          sources: view.sources,
        });
        await controllerRef.current.freeze();
        const next = await controllerRef.current.consume();
        hydrate(next, { keepValues: true, keepMaterials: true });
        setView(current => ({
          ...current,
          message: "开局配置已被接收。",
        }));
      } catch (error) {
        try {
          const current = await controllerRef.current.read();
          hydrate(current, { keepValues: true, keepMaterials: true });
        } catch {}
        setView(current => ({
          ...current,
          busy: false,
          error: errorMessage(error),
        }));
      }
    }

    if (view.loading) {
      return h("main", { className: "flyleaf-ow" },
        h("div", { className: "flyleaf-ow__top" },
          h("div", { className: "flyleaf-ow__brand" },
            h("span", { className: "flyleaf-ow__mark" }, "开"),
            h("div", null, h("strong", null, "通用开局"), h("small", null, "OPENING WORKSPACE")),
          ),
          h(TopStatus, null, "正在读取"),
        ),
        h("div", { className: "flyleaf-ow__loading" }, "正在读取开局资料…"),
      );
    }
    if (view.error && !view.state) {
      return h("main", { className: "flyleaf-ow" },
        h("div", { className: "flyleaf-ow__top" },
          h("div", { className: "flyleaf-ow__brand" },
            h("span", { className: "flyleaf-ow__mark" }, "开"),
            h("div", null, h("strong", null, "通用开局"), h("small", null, "OPENING WORKSPACE")),
          ),
          h(TopStatus, null, "无法进入"),
        ),
        h("section", { className: "flyleaf-ow__hero" },
          h("span", { className: "flyleaf-ow__eyebrow" }, "无法进入"),
          h("h1", null, "开局设定暂时不可用"),
          h("p", null, view.error),
        ),
      );
    }

    const state = view.state;
    const profile = state.selectedProfile;
    const visible = profile
      ? visibleOpeningFields(profile, view.values)
      : { visibleFields: [] };
    const requiredFields = visible.visibleFields.filter(field =>
      field.type !== "note"
      && field.type !== "group"
      && (field.required === true || field.type === "name"));
    const completedFields = requiredFields.filter(field => {
      const value = view.values[field.key];
      return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== "";
    }).length;
    const requiredMaterial = profile?.sourceSelection === "required";
    const totalChecks = requiredFields.length + (requiredMaterial ? 1 : 0);
    const completedChecks = completedFields + (requiredMaterial && materialRequirementMet() ? 1 : 0);
    const progress = totalChecks === 0
      ? 100
      : Math.round(completedChecks / totalChecks * 100);
    const stale = state.binding.state !== "current";
    const cardName = state.openingSession.targetCard?.name || "当前人物卡";
    const selectedTitle = profile?.title || "选择开局方式";
    const canSave = !view.busy && !stale && materialRequirementMet();
    const readyReceipt = state.openingSession.status === "ready"
      && state.receipt
      ? state.receipt
      : null;

    function updateValue(key, value) {
      setView(current => ({
        ...current,
        values: { ...current.values, [key]: value },
        message: "",
      }));
    }

    function toggleModule(module) {
      if (module.required) return;
      setView(current => {
        const selected = new Set(current.selectedOptionalModules);
        if (selected.has(module.id)) selected.delete(module.id);
        else selected.add(module.id);
        return {
          ...current,
          selectedOptionalModules: [...selected],
          message: "",
        };
      });
    }

    function fieldLabel(field) {
      return h("label", { className: "flyleaf-ow__label" },
        h("span", null, field.label, field.required ? " *" : ""),
        field.help ? h("small", null, field.help) : null,
      );
    }

    function renderField(field) {
      const value = view.values[field.key];
      if (field.type === "group") {
        return h("div", { key: field.key, className: "flyleaf-ow__group" },
          h("strong", null, field.text || field.label),
          field.help ? h("p", null, field.help) : null,
        );
      }
      if (field.type === "note") {
        return h("div", { key: field.key, className: "flyleaf-ow__note" },
          h("strong", null, field.label),
          h("p", null, field.text || field.help || ""),
        );
      }
      if (field.type === "choice") {
        return h("div", { key: field.key, className: "flyleaf-ow__field" },
          fieldLabel(field),
          h("div", { className: "flyleaf-ow__choices", role: "radiogroup" },
            field.options.map(option => {
              const optionVal = optionValue(option);
              return h("button", {
                key: valueKey(optionVal),
                type: "button",
                className: "flyleaf-ow__choice",
                role: "radio",
                "aria-checked": valueKey(value) === valueKey(optionVal),
                disabled: stale || view.busy,
                onClick: () => updateValue(field.key, optionVal),
              },
                h("strong", null, typeof option === "string" ? option : option.label),
                typeof option === "object" && (option.desc || option.text)
                  ? h("span", null, option.desc || option.text)
                  : null,
              );
            }),
          ),
        );
      }
      if (field.type === "multi") {
        const selected = new Set((Array.isArray(value) ? value : []).map(valueKey));
        return h("div", { key: field.key, className: "flyleaf-ow__field" },
          fieldLabel(field),
          h("div", { className: "flyleaf-ow__multi", role: "group" },
            field.options.map(option => {
              const optionVal = optionValue(option);
              const pressed = selected.has(valueKey(optionVal));
              return h("button", {
                key: valueKey(optionVal),
                type: "button",
                className: "flyleaf-ow__choice",
                "aria-pressed": pressed,
                disabled: stale || view.busy,
                onClick: () => {
                  const current = Array.isArray(value) ? [...value] : [];
                  const index = current.findIndex(item => valueKey(item) === valueKey(optionVal));
                  if (index >= 0) current.splice(index, 1);
                  else current.push(optionVal);
                  updateValue(field.key, current);
                },
              },
                h("strong", null, typeof option === "string" ? option : option.label),
                typeof option === "object" && (option.desc || option.text)
                  ? h("span", null, option.desc || option.text)
                  : null,
              );
            }),
          ),
        );
      }
      if (field.type === "toggle") {
        return h("label", { key: field.key, className: "flyleaf-ow__field" },
          fieldLabel(field),
          h("span", { className: "flyleaf-ow__toggle" },
            h("span", null, value === true ? "已开启" : "已关闭"),
            h("input", {
              type: "checkbox",
              checked: value === true,
              disabled: stale || view.busy,
              onChange: event => updateValue(field.key, event.target.checked),
            }),
          ),
        );
      }
      if (field.type === "slider") {
        const fallback = field.min ?? 0;
        const numberValue = typeof value === "number" ? value : fallback;
        return h("div", { key: field.key, className: "flyleaf-ow__field" },
          fieldLabel(field),
          h("div", { className: "flyleaf-ow__slider-row" },
            h("input", {
              type: "range",
              min: field.min,
              max: field.max,
              step: field.step ?? 1,
              value: numberValue,
              disabled: stale || view.busy,
              onChange: event => updateValue(field.key, Number(event.target.value)),
            }),
            h("output", null, String(numberValue)),
          ),
        );
      }
      const multiline = field.type === "text" && (field.multiline === true || (field.maxLength ?? 0) > 120);
      return h("label", { key: field.key, className: "flyleaf-ow__field" },
        fieldLabel(field),
        h(multiline ? "textarea" : "input", {
          className: multiline ? "flyleaf-ow__textarea" : "flyleaf-ow__input",
          type: multiline ? undefined : "text",
          value: typeof value === "string" ? value : "",
          maxLength: field.maxLength,
          placeholder: field.placeholder || "",
          disabled: stale || view.busy,
          onChange: event => updateValue(field.key, event.target.value),
        }),
      );
    }

    const summaryRows = visible.visibleFields
      .filter(field => ["name", "text", "choice", "slider", "toggle"].includes(field.type))
      .slice(0, 5)
      .map(field => {
        const value = view.values[field.key];
        let display = "未填写";
        if (field.type === "choice" && value !== undefined) {
          const option = field.options.find(item => valueKey(optionValue(item)) === valueKey(value));
          display = typeof option === "string" ? option : option?.label || String(value);
        } else if (field.type === "toggle") {
          display = value === true ? "开启" : "关闭";
        } else if (value !== undefined && value !== "") {
          display = String(value);
        }
        return h("div", { key: field.key },
          h("dt", null, field.label),
          h("dd", null, display),
        );
      });

    function displayFieldValue(field) {
      const value = view.values[field.key];
      if (field.type === "choice" && value !== undefined) {
        const option = field.options.find(item => valueKey(optionValue(item)) === valueKey(value));
        return typeof option === "string" ? option : option?.label || String(value);
      }
      if (field.type === "multi") {
        if (!Array.isArray(value) || value.length === 0) return "未填写";
        return value.map(item => {
          const option = field.options.find(candidate =>
            valueKey(optionValue(candidate)) === valueKey(item));
          return typeof option === "string" ? option : option?.label || String(item);
        }).join("、");
      }
      if (field.type === "toggle") return value === true ? "开启" : "关闭";
      if (value === undefined || value === null || value === "") return "未填写";
      return String(value);
    }

    function fieldIsMissing(field) {
      if (!requiredFields.includes(field)) return false;
      const value = view.values[field.key];
      return Array.isArray(value)
        ? value.length === 0
        : value === undefined || value === null || value === "";
    }

    function sourceLabel(sourceId) {
      const catalogSource = view.materials.catalog?.worldbooks
        ?.find(source => source.sourceId === sourceId);
      if (catalogSource?.name) return catalogSource.name;
      const loadedSource = view.materialSources[sourceId]?.material?.source;
      if (loadedSource?.name) return loadedSource.name;
      return "世界书 " + sourceId.replace(/^source:/, "").slice(0, 8);
    }

    function entryLabel(sourceId, entryId) {
      const loadedEntry = view.materialSources[sourceId]?.material?.entries
        ?.find(entry => entry.entryId === entryId);
      if (loadedEntry?.title) return loadedEntry.title;
      const evidence = state.draft?.sources
        ?.find(source => source.sourceId === sourceId);
      const evidenceEntry = evidence?.entryRefs
        ?.find(entry => entry?.id === entryId);
      return evidenceEntry?.title || "已选条目 " + entryId.replace(/^sha256:/, "").slice(0, 8);
    }

    function renderFieldsPane() {
      return h("div", null,
        h("div", { className: "flyleaf-ow__fields" },
          visible.visibleFields.map(renderField),
        ),
        state.modules.length > 0
          ? h("div", { className: "flyleaf-ow__group", style: { marginTop: "20px" } },
              h("strong", null, "开局模块"),
              h("p", null, "必需模块会自动启用，可选模块由你决定。"),
              h("div", { className: "flyleaf-ow__modules" },
                state.modules.map(module => {
                  const active = module.required
                    || view.selectedOptionalModules.includes(module.id);
                  return h("button", {
                    key: module.id,
                    type: "button",
                    className: "flyleaf-ow__module",
                    "aria-pressed": active,
                    disabled: module.required || stale || view.busy,
                    title: module.description,
                    onClick: () => toggleModule(module),
                  }, module.title + (module.required ? " · 必需" : active ? " · 已选" : ""));
                }),
              ),
            )
          : null,
      );
    }

    function renderMaterialSource(source) {
      const materialState = view.materialSources[source.sourceId];
      const selected = selectedEntryIds(source.sourceId);
      const expanded = materialState?.expanded === true;
      const badges = [
        source.currentCardEmbedded ? "本卡内嵌" : null,
        source.globalEnabled ? "宿主启用" : null,
      ].filter(Boolean);
      return h("article", {
        key: source.sourceId,
        className: "flyleaf-ow__source",
      },
        h("div", { className: "flyleaf-ow__source-head" },
          h("div", null,
            h("strong", null, source.name || "未命名世界书"),
            h("small", null,
              [
                ...badges,
                (source.entryCount ?? 0) + " 个条目",
                "已选 " + selected.length,
              ].join(" · "),
            ),
          ),
          h("button", {
            type: "button",
            disabled: stale || view.busy || materialState?.status === "loading",
            "aria-expanded": expanded,
            onClick: () => void toggleMaterialSource(source.sourceId),
          }, materialState?.status === "loading"
            ? "读取中…"
            : expanded
              ? "收起"
              : selected.length > 0
                ? "继续选择"
                : "查看条目"),
        ),
        expanded
          ? h("div", null,
              materialState?.status === "error"
                ? h("p", { className: "flyleaf-ow__error", role: "alert" },
                    materialState.error,
                  )
                : materialState?.status === "ready"
                  ? h("div", { className: "flyleaf-ow__entries" },
                      materialState.material.entries.length === 0
                        ? h("p", { className: "flyleaf-ow__hint" }, "这本世界书没有可读取条目。")
                        : materialState.material.entries.map(entry =>
                            h("button", {
                              key: entry.entryId,
                              type: "button",
                              className: "flyleaf-ow__entry",
                              "aria-pressed": selected.includes(entry.entryId),
                              disabled: stale || view.busy,
                              onClick: () => toggleMaterialEntry(source.sourceId, entry.entryId),
                            },
                              h("strong", null, entry.title),
                              entry.preview
                                ? h("p", null, entry.preview)
                                : h("p", null, "无正文预览"),
                            )),
                      materialState.material.truncated
                        ? h("p", { className: "flyleaf-ow__hint" },
                            "仅显示前 " + materialState.material.returnedEntryCount
                            + " / " + materialState.material.totalEntryCount + " 个条目。",
                          )
                        : null,
                      materialState.material.diagnostics?.map((diagnostic, index) =>
                        h("p", {
                          key: diagnostic.code + "-" + index,
                          className: "flyleaf-ow__hint",
                        }, diagnostic.message)),
                    )
                  : h("p", { className: "flyleaf-ow__hint" }, "正在读取条目…"),
            )
          : null,
      );
    }

    function renderMaterialsPane() {
      if (profile.sourceSelection === "none") {
        return h("div", { className: "flyleaf-ow__note" },
          h("strong", null, "此开局不需要额外世界书"),
          h("p", null, "人物卡和已绑定的基础世界书仍由宿主按原方式使用。"),
        );
      }
      if (view.materials.status === "idle" || view.materials.status === "loading") {
        return h("div", { className: "flyleaf-ow__loading" }, "正在读取可用世界书…");
      }
      if (view.materials.status === "error") {
        return h("div", null,
          h("p", { className: "flyleaf-ow__error", role: "alert" }, view.materials.error),
          h("button", {
            type: "button",
            className: "flyleaf-ow__module",
            onClick: () => void showPane("materials"),
          }, "重新读取"),
        );
      }
      const catalog = view.materials.catalog;
      return h("div", null,
        h("div", { className: "flyleaf-ow__note" },
          h("strong", null,
            profile.sourceSelection === "required"
              ? "至少选择一个世界书条目"
              : "可以附加世界书条目",
          ),
          h("p", null,
            "只提交来源 ID 与条目 ID；保存时由插件重新读取并记录 revision 与摘要。",
          ),
        ),
        catalog.diagnostics?.map((diagnostic, index) =>
          h("p", {
            key: diagnostic.code + "-" + index,
            className: "flyleaf-ow__hint",
            style: { marginTop: "10px" },
          }, diagnostic.message)),
        catalog.worldbooks.length === 0
          ? h("p", { className: "flyleaf-ow__hint", style: { marginTop: "14px" } },
              "当前没有可供这张人物卡使用的世界书。",
            )
          : h("div", { className: "flyleaf-ow__sources" },
              catalog.worldbooks.map(renderMaterialSource),
            ),
      );
    }

    function renderReviewPane() {
      const reviewFields = visible.visibleFields.filter(field =>
        field.type !== "group" && field.type !== "note");
      const missingFields = requiredFields.filter(fieldIsMissing);
      const activeModules = state.modules.filter(module =>
        module.required || view.selectedOptionalModules.includes(module.id));
      const sourceLines = view.sources.flatMap(source =>
        source.entryIds.map(entryId => ({
          sourceId: source.sourceId,
          entryId,
          source: sourceLabel(source.sourceId),
          entry: entryLabel(source.sourceId, entryId),
        })));
      const missingSource = profile.sourceSelection === "required"
        && sourceLines.length === 0;
      const hasMissing = missingFields.length > 0 || missingSource;
      return h("div", { className: "flyleaf-ow__review" },
        h("section", { className: "flyleaf-ow__review-section" },
          h("h3", null, "开局设定"),
          reviewFields.length === 0
            ? h("p", { className: "flyleaf-ow__hint" }, "此 Profile 没有需要填写的字段。")
            : h("ul", null,
                reviewFields.map(field => {
                  const missing = fieldIsMissing(field);
                  return h("li", { key: field.key },
                    h("span", null, field.label, field.required ? " *" : ""),
                    h("strong", {
                      className: missing ? "flyleaf-ow__review-missing" : undefined,
                    }, displayFieldValue(field)),
                  );
                }),
              ),
        ),
        h("section", { className: "flyleaf-ow__review-section" },
          h("h3", null, "启用模块"),
          activeModules.length === 0
            ? h("p", { className: "flyleaf-ow__hint" }, "本局没有启用额外模块。")
            : h("ul", null,
                activeModules.map(module => h("li", { key: module.id },
                  h("span", null, module.title),
                  h("strong", null, module.required ? "必需 · 已启用" : "可选 · 已启用"),
                )),
              ),
        ),
        h("section", { className: "flyleaf-ow__review-section" },
          h("h3", null, "世界书资料"),
          profile.sourceSelection === "none"
            ? h("p", { className: "flyleaf-ow__hint" }, "此开局不选择额外世界书资料。")
            : sourceLines.length === 0
              ? h("p", {
                  className: missingSource
                    ? "flyleaf-ow__review-missing"
                    : "flyleaf-ow__hint",
                }, missingSource ? "尚未选择必需资料。" : "未选择额外资料。")
              : h("ul", null,
                  sourceLines.map(line => h("li", {
                    key: line.sourceId + "|" + line.entryId,
                  },
                    h("span", null, line.source),
                    h("strong", null, line.entry),
                  )),
                ),
        ),
        hasMissing
          ? h("section", { className: "flyleaf-ow__review-section" },
              h("h3", { className: "flyleaf-ow__review-missing" }, "仍需处理"),
              h("ul", null,
                missingFields.map(field => h("li", { key: field.key },
                  h("span", null, field.label),
                  h("strong", { className: "flyleaf-ow__review-missing" }, "未填写"),
                )),
                missingSource
                  ? h("li", { key: "__materials" },
                      h("span", null, "世界书资料"),
                      h("strong", { className: "flyleaf-ow__review-missing" }, "未选择"),
                    )
                  : null,
              ),
            )
          : h("section", { className: "flyleaf-ow__review-section" },
              h("h3", null, "可以完成开局"),
              h("p", { className: "flyleaf-ow__hint" },
                "点击「保存并完成开局」后，服务端会重新校验资料、冻结配置并提交给最小 Consumer。",
              ),
            ),
      );
    }

    function renderReadyPane() {
      const receipt = readyReceipt;
      const selectedSources = state.draft?.sources ?? [];
      const selectedEntries = selectedSources.reduce(
        (count, source) => count + (source.entryRefs?.length ?? 0),
        0,
      );
      const consumedAt = new Date(receipt.consumedAt).toLocaleString("zh-CN");
      return h("div", { className: "flyleaf-ow__review" },
        h("section", { className: "flyleaf-ow__review-section" },
          h("h3", null, "开局配置已接收"),
          h("p", { className: "flyleaf-ow__hint" },
            "服务端已从已保存 Draft 重建配置、冻结 Snapshot，并由最小 Consumer 返回 opening_ready 回执。",
          ),
          h("p", { className: "flyleaf-ow__hint", style: { marginTop: "8px" } },
            "这表示第一阶段开局交接完成，不表示已经进入持续游玩。",
          ),
        ),
        h("section", { className: "flyleaf-ow__review-section" },
          h("h3", null, "回执"),
          h("dl", { className: "flyleaf-ow__summary-list" },
            h("div", null,
              h("dt", null, "Profile"),
              h("dd", null, receipt.profile.id + "@" + receipt.profile.version),
            ),
            h("div", null,
              h("dt", null, "Consumer"),
              h("dd", null, receipt.consumer.id + "@" + receipt.consumer.version),
            ),
            h("div", null,
              h("dt", null, "启用模块"),
              h("dd", null, receipt.enabledModules.length
                ? receipt.enabledModules.join("、")
                : "无"),
            ),
            h("div", null,
              h("dt", null, "世界书资料"),
              h("dd", null, selectedSources.length
                ? selectedSources.length + " 个来源 · " + selectedEntries + " 个条目"
                : "未选择"),
            ),
            h("div", null,
              h("dt", null, "Snapshot"),
              h("dd", null,
                h("span", { className: "flyleaf-ow__digest" }, receipt.snapshotId),
              ),
            ),
            h("div", null,
              h("dt", null, "Resolved revision"),
              h("dd", null, String(receipt.resolvedRevision)),
            ),
            h("div", null,
              h("dt", null, "配置摘要"),
              h("dd", null,
                h("span", { className: "flyleaf-ow__digest" }, receipt.resolvedDigest),
              ),
            ),
            h("div", null,
              h("dt", null, "Ready 摘要"),
              h("dd", null,
                h("span", { className: "flyleaf-ow__digest" }, receipt.readyStateDigest),
              ),
            ),
            h("div", null,
              h("dt", null, "完成时间"),
              h("dd", null, consumedAt),
            ),
          ),
        ),
      );
    }

    const paneButton = (pane, label) => h("button", {
      key: pane,
      type: "button",
      role: "tab",
      "aria-selected": view.pane === pane,
      onClick: () => void showPane(pane),
    }, label);

    return h("main", { className: "flyleaf-ow" },
      h("div", { className: "flyleaf-ow__top" },
        h("div", { className: "flyleaf-ow__brand" },
          h("span", { className: "flyleaf-ow__mark" }, "开"),
          h("div", null,
            h("strong", null, "通用开局"),
            h("small", null, "OPENING WORKSPACE"),
          ),
        ),
        h(TopStatus, null,
          readyReceipt
            ? "开局已就绪"
            : stale
              ? "卡片已变化"
              : profile
                ? "草稿编辑中"
                : "等待选择",
        ),
      ),
      h("section", { className: "flyleaf-ow__hero" },
        h("span", { className: "flyleaf-ow__eyebrow" },
          readyReceipt
            ? "OPENING READY · CONSUMER V1"
            : profile
              ? "OPENING PROFILE · " + profile.version
              : "SHARED OPENING ENTRY",
        ),
        h("h1", null,
          readyReceipt
            ? "开局配置已被接收"
            : profile
              ? selectedTitle
              : "从这张卡开始一局",
        ),
        h("p", null,
          readyReceipt
            ? "冻结配置与 opening_ready 回执已持久化；刷新或重启后会读取同一结果。"
            : profile?.intro
              || "选择这张人物卡提供的开局方式，再由统一界面完成本局设定。",
        ),
        h("span", { className: "flyleaf-ow__hero-meta" },
          cardName,
          h("br"),
          "CARD REVISION " + state.openingSession.targetCardRevision,
        ),
      ),
      h("div", { className: "flyleaf-ow__layout" },
        h("section", { className: "flyleaf-ow__main" },
          stale
            ? h("div", { className: "flyleaf-ow__stale" },
                h("strong", null, "这张人物卡已在开局后发生变化"),
                h("p", null, "当前草稿只读。请重新开始一局，或回到人物卡确认最新版本。"),
              )
            : null,
          !profile
            ? h("div", null,
                h("div", { className: "flyleaf-ow__section-head" },
                  h("div", null,
                    h("span", null, "STEP 01"),
                    h("h2", null, "选择开局方式"),
                    h("p", null, "同一套界面会按人物卡声明的内容生成字段，不使用卡片专属前端。"),
                  ),
                ),
                h("div", { className: "flyleaf-ow__profile-grid" },
                  state.profiles.map(item => h("button", {
                    key: item.id + "@" + item.version,
                    type: "button",
                    className: "flyleaf-ow__profile",
                    disabled: view.busy || stale,
                    onClick: () => void selectProfile(item),
                  },
                    h("strong", null, item.title),
                    h("p", null, item.intro || "使用这个开局方式。"),
                    h("small", null,
                      item.fieldCount + " 个字段 · " + sourcePolicyLabel(item.sourceSelection),
                    ),
                  )),
                ),
              )
            : readyReceipt
              ? renderReadyPane()
              : h("div", null,
                h("div", { className: "flyleaf-ow__section-head" },
                  h("div", null,
                    h("span", null, "STEP 02"),
                    h("h2", null, "整理本局开局"),
                    h("p", null, "填写条件字段、选择可用的世界书资料，再统一审核并保存草稿。"),
                  ),
                ),
                h("div", {
                  className: "flyleaf-ow__pane-tabs",
                  role: "tablist",
                  "aria-label": "开局工作台步骤",
                },
                  paneButton("fields", "填写设定"),
                  paneButton("materials", "基础资料"),
                  paneButton("review", "审核"),
                ),
                h("div", {
                  role: "tabpanel",
                  "aria-label": view.pane === "fields"
                    ? "填写设定"
                    : view.pane === "materials"
                      ? "基础资料"
                      : "审核",
                },
                  view.pane === "materials"
                    ? renderMaterialsPane()
                    : view.pane === "review"
                      ? renderReviewPane()
                      : renderFieldsPane(),
                ),
                h("div", { className: "flyleaf-ow__footer" },
                  h("div", null,
                    view.error
                      ? h("p", { className: "flyleaf-ow__error", role: "alert" }, view.error)
                      : view.message
                        ? h("p", { className: "flyleaf-ow__message", role: "status" }, view.message)
                        : !materialRequirementMet()
                          ? h("p", { className: "flyleaf-ow__save-note" },
                              "必需资料尚未选择，暂时不能保存。",
                            )
                          : h("p", { className: "flyleaf-ow__save-note" },
                              "保存草稿只更新 Draft；完成开局会冻结配置并提交给最小 Consumer。",
                            ),
                  ),
                  h("div", { className: "flyleaf-ow__actions" },
                    h("button", {
                      type: "button",
                      className: "flyleaf-ow__secondary",
                      disabled: !canSave,
                      onClick: () => void saveDraft(),
                    }, view.busy ? "处理中…" : "保存草稿"),
                    h("button", {
                      type: "button",
                      className: "flyleaf-ow__save",
                      disabled: !canSave,
                      onClick: () => void completeOpening(),
                    }, view.busy ? "处理中…" : "保存并完成开局"),
                  ),
                ),
              ),
        ),
        h("aside", { className: "flyleaf-ow__aside" },
          h("section", { className: "flyleaf-ow__aside-card" },
            h("span", { className: "flyleaf-ow__eyebrow" }, "本局概览"),
            h("div", { className: "flyleaf-ow__summary-card" },
              h("strong", null, profile ? profile.title : "尚未选择开局"),
              h("small", null, cardName),
            ),
            summaryRows.length > 0
              ? h("dl", { className: "flyleaf-ow__summary-list" },
                  summaryRows,
                  profile && profile.sourceSelection !== "none"
                    ? h("div", { key: "__sources" },
                        h("dt", null, "世界书资料"),
                        h("dd", null,
                          view.sources.length === 0
                            ? "未选择"
                            : view.sources.length + " 个来源 · "
                              + selectedEntryCount() + " 个条目",
                        ),
                      )
                    : null,
                )
              : h("p", { className: "flyleaf-ow__hint", style: { marginTop: "12px" } },
                  "选择开局方式后，这里会显示当前设定摘要。",
                ),
          ),
          h("section", { className: "flyleaf-ow__aside-card" },
            h("span", { className: "flyleaf-ow__eyebrow" }, "完成度"),
            h("div", { className: "flyleaf-ow__progress" },
              h("span", { style: { width: progress + "%" } }),
            ),
            h("p", { className: "flyleaf-ow__hint" },
              completedChecks + " / " + totalChecks + " 项必填内容已完成",
            ),
            h("p", { className: "flyleaf-ow__hint", style: { marginTop: "8px" } },
              "保存草稿不会启动游戏，也不会冒充开局完成。",
            ),
          ),
        ),
      ),
    );
  }

  const disposeStyles = installOpeningWorkspaceStyles();
  const disposeView = tavernUi.registerGameModeView({
    name: gameModeName,
    presentation: "page",
    render: props => props?.gameId
      ? h(OpeningWorkspacePage, props)
      : h(OpeningWorkspaceLoadingPage),
  });
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    if (typeof disposeView === "function") disposeView();
    disposeStyles();
  };
}

