import {
  createOpeningScenePage,
  registerOpeningSceneStyles,
} from "./opening-scene-view.mjs";
import {
  OPENING_ELIGIBILITY_LABELS,
  OPENING_KIND_LABELS,
  OPENING_STATE_LABELS,
  openingBindingFacts,
  openingCatalogFilters,
  openingFilterMatches,
  openingPresetsFromAnalysis,
  openingReasonLabels,
  openingSearchText,
} from "./opening-preset-catalog.mjs";

const ANALYSIS_STYLE_ID = "flyleaf-opening-analysis-style";

const ANALYSIS_STYLES = `
.flyleaf-analysis {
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
.flyleaf-analysis * { box-sizing: border-box; }
.flyleaf-analysis button, .flyleaf-analysis input { font: inherit; }
.flyleaf-analysis button { cursor: pointer; }
.flyleaf-analysis button:focus-visible, .flyleaf-analysis input:focus-visible {
  outline: 3px solid rgba(217, 183, 122, .46);
  outline-offset: 2px;
}
.flyleaf-analysis__topbar {
  width: min(1360px, 100%);
  margin: 0 auto 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.flyleaf-analysis__brand { display: flex; align-items: center; gap: 11px; }
.flyleaf-analysis__brand-mark {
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
.flyleaf-analysis__brand strong { display: block; font-size: 13px; letter-spacing: .1em; }
.flyleaf-analysis__brand small { display: block; margin-top: 2px; color: var(--analysis-subtle); font-size: 9px; letter-spacing: .12em; }
.flyleaf-analysis__top-actions { display: flex; align-items: center; gap: 9px; }
.flyleaf-analysis__stage {
  padding: 6px 9px;
  border: 1px solid var(--analysis-line);
  border-radius: 999px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .035);
  font-size: 9px;
}
.flyleaf-analysis__close {
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid var(--analysis-line-strong);
  border-radius: 10px;
  color: var(--analysis-text);
  background: rgba(255, 255, 255, .045);
}
.flyleaf-analysis__hero {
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
.flyleaf-analysis__hero::after {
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
.flyleaf-analysis__eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--analysis-gold);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .16em;
}
.flyleaf-analysis__eyebrow::before { content: ""; width: 20px; height: 1px; background: currentColor; }
.flyleaf-analysis__hero h1 { position: relative; margin: 12px 0 8px; font-size: clamp(24px, 3.2vw, 38px); }
.flyleaf-analysis__hero p { position: relative; max-width: 760px; margin: 0; color: var(--analysis-muted); font-size: 12px; line-height: 1.75; }
.flyleaf-analysis__hero-meta {
  position: absolute;
  right: 28px;
  bottom: 22px;
  color: var(--analysis-subtle);
  font-size: 9px;
  letter-spacing: .12em;
}
.flyleaf-analysis__layout {
  width: min(1360px, 100%);
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(250px, 300px);
  gap: 14px;
  align-items: start;
}
.flyleaf-analysis__main { display: grid; gap: 14px; min-width: 0; }
.flyleaf-analysis__panel, .flyleaf-analysis__aside-card {
  border: 1px solid var(--analysis-line);
  border-radius: 20px;
  background: var(--analysis-panel);
}
.flyleaf-analysis__panel { padding: clamp(18px, 2.4vw, 26px); }
.flyleaf-analysis__section-head { display: flex; justify-content: space-between; gap: 16px; align-items: start; margin-bottom: 16px; }
.flyleaf-analysis__section-head span { color: var(--analysis-green); font-size: 8px; font-weight: 800; letter-spacing: .15em; }
.flyleaf-analysis__section-head h2 { margin: 6px 0 5px; font-size: 20px; }
.flyleaf-analysis__section-head p { max-width: 760px; margin: 0; color: var(--analysis-muted); font-size: 10.5px; line-height: 1.65; }
.flyleaf-analysis__confidence {
  flex: none;
  padding: 6px 9px;
  border: 1px solid rgba(134, 185, 168, .28);
  border-radius: 999px;
  color: var(--analysis-green);
  background: rgba(134, 185, 168, .07);
  font-size: 9px;
}
.flyleaf-analysis__style-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.flyleaf-analysis__style-card {
  min-height: 128px;
  padding: 14px;
  border: 1px solid var(--analysis-line);
  border-radius: 14px;
  background: rgba(255, 255, 255, .035);
}
.flyleaf-analysis__style-card.is-primary {
  border-color: rgba(217, 183, 122, .38);
  background: linear-gradient(130deg, rgba(217, 183, 122, .1), rgba(255, 255, 255, .025));
}
.flyleaf-analysis__style-card h3 { margin: 0; font-size: 12px; }
.flyleaf-analysis__style-score { display: block; margin-top: 5px; color: var(--analysis-subtle); font-size: 9px; }
.flyleaf-analysis__tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.flyleaf-analysis__tag {
  padding: 4px 7px;
  border: 1px solid var(--analysis-line);
  border-radius: 999px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .03);
  font-size: 9px;
}
.flyleaf-analysis__evidence { display: grid; gap: 6px; margin: 12px 0 0; padding: 0; list-style: none; }
.flyleaf-analysis__evidence li { color: var(--analysis-muted); font-size: 9.5px; line-height: 1.55; }
.flyleaf-analysis__evidence strong { color: var(--analysis-text); font-weight: 600; }
.flyleaf-analysis__reason {
  margin: 12px 0 0;
  color: var(--analysis-muted);
  font-size: 9.5px;
  line-height: 1.65;
}
.flyleaf-analysis__source-list, .flyleaf-analysis__slot-list { display: grid; gap: 8px; }
.flyleaf-analysis__source {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 11px 12px;
  border: 1px solid var(--analysis-line);
  border-radius: 12px;
  background: rgba(255, 255, 255, .025);
}
.flyleaf-analysis__source input { width: 16px; height: 16px; accent-color: var(--analysis-gold); }
.flyleaf-analysis__source strong { display: block; overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.flyleaf-analysis__source small { display: block; margin-top: 3px; color: var(--analysis-subtle); font-size: 9px; }
.flyleaf-analysis__source em { color: var(--analysis-green); font-size: 9px; font-style: normal; }
.flyleaf-analysis__empty {
  padding: 16px;
  border: 1px dashed var(--analysis-line-strong);
  border-radius: 12px;
  color: var(--analysis-muted);
  font-size: 10.5px;
  line-height: 1.65;
}
.flyleaf-analysis__entry-evidence {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px;
  margin-top: 12px;
}
.flyleaf-analysis__entry {
  padding: 11px 12px;
  border: 1px solid var(--analysis-line);
  border-radius: 11px;
  background: rgba(255, 255, 255, .025);
}
.flyleaf-analysis__entry strong { display: block; font-size: 10.5px; }
.flyleaf-analysis__entry small { display: block; margin-top: 4px; color: var(--analysis-subtle); font-size: 9px; }
.flyleaf-analysis__entry p { margin: 8px 0 0; color: var(--analysis-muted); font-size: 9.5px; line-height: 1.6; }
.flyleaf-analysis__slot {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  padding: 11px 12px;
  border-top: 1px solid var(--analysis-line);
}
.flyleaf-analysis__slot:first-child { border-top: 0; }
.flyleaf-analysis__slot strong { display: block; font-size: 10.5px; }
.flyleaf-analysis__slot span { display: block; margin-top: 4px; color: var(--analysis-muted); font-size: 9.5px; line-height: 1.55; }
.flyleaf-analysis__slot-status {
  align-self: start;
  padding: 4px 7px;
  border: 1px solid var(--analysis-line);
  border-radius: 999px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .03);
  font-size: 8.5px;
}
.flyleaf-analysis__slot-status[data-status="ready"] { color: var(--analysis-green); border-color: rgba(134, 185, 168, .28); }
.flyleaf-analysis__slot-status[data-status="needs-choice"] { color: var(--analysis-gold); border-color: rgba(217, 183, 122, .3); }
.flyleaf-analysis__opening-tools {
  display: grid;
  grid-template-columns: minmax(180px, 280px) minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  margin-bottom: 12px;
}
.flyleaf-analysis__opening-search {
  width: 100%;
  min-height: 44px;
  padding: 0 13px;
  border: 1px solid var(--analysis-line-strong);
  border-radius: 11px;
  color: var(--analysis-text);
  background: rgba(7, 15, 18, .48);
}
.flyleaf-analysis__opening-search::placeholder { color: var(--analysis-subtle); }
.flyleaf-analysis__opening-filters { display: flex; flex-wrap: wrap; gap: 7px; }
.flyleaf-analysis__opening-filter {
  min-height: 44px;
  padding: 0 11px;
  border: 1px solid var(--analysis-line);
  border-radius: 999px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .025);
  font-size: 9.5px;
}
.flyleaf-analysis__opening-filter[aria-pressed="true"] {
  border-color: rgba(217, 183, 122, .46);
  color: var(--analysis-gold);
  background: rgba(217, 183, 122, .09);
}
.flyleaf-analysis__opening-count {
  margin: 0 0 9px;
  color: var(--analysis-subtle);
  font-size: 9px;
}
.flyleaf-analysis__opening-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(270px, .92fr);
  gap: 10px;
  align-items: start;
}
.flyleaf-analysis__opening-list {
  max-height: min(560px, 58vh);
  overflow: auto;
  border: 1px solid var(--analysis-line);
  border-radius: 14px;
  background: rgba(255, 255, 255, .018);
  scrollbar-color: rgba(217, 183, 122, .34) transparent;
}
.flyleaf-analysis__opening-row {
  width: 100%;
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  gap: 10px;
  align-items: start;
  min-height: 76px;
  padding: 11px 12px;
  border: 0;
  border-top: 1px solid var(--analysis-line);
  color: var(--analysis-text);
  background: transparent;
  text-align: left;
}
.flyleaf-analysis__opening-row:first-child { border-top: 0; }
.flyleaf-analysis__opening-row:hover { background: rgba(255, 255, 255, .035); }
.flyleaf-analysis__opening-row[data-selected="true"] {
  background:
    linear-gradient(90deg, rgba(217, 183, 122, .11), transparent 76%),
    rgba(255, 255, 255, .025);
  box-shadow: inset 2px 0 0 var(--analysis-gold);
}
.flyleaf-analysis__opening-impact {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: 1px solid var(--analysis-line-strong);
  border-radius: 9px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .035);
  font-family: Georgia, serif;
  font-size: 15px;
  font-weight: 700;
}
.flyleaf-analysis__opening-impact[data-impact="A"] { color: var(--analysis-green); border-color: rgba(134, 185, 168, .34); }
.flyleaf-analysis__opening-impact[data-impact="B"] { color: var(--analysis-gold); border-color: rgba(217, 183, 122, .37); }
.flyleaf-analysis__opening-impact[data-impact="C"] { color: #e6b27d; border-color: rgba(230, 178, 125, .4); }
.flyleaf-analysis__opening-impact[data-impact="D"] { color: var(--analysis-danger); border-color: rgba(238, 154, 143, .4); }
.flyleaf-analysis__opening-copy { min-width: 0; }
.flyleaf-analysis__opening-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
  color: var(--analysis-subtle);
  font-size: 8.5px;
}
.flyleaf-analysis__opening-meta em {
  color: var(--analysis-green);
  font-style: normal;
}
.flyleaf-analysis__opening-meta em[data-review="true"] { color: var(--analysis-gold); }
.flyleaf-analysis__opening-copy strong {
  display: block;
  margin-top: 5px;
  overflow: hidden;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-analysis__opening-copy p {
  display: -webkit-box;
  overflow: hidden;
  margin: 4px 0 0;
  color: var(--analysis-muted);
  font-size: 9.5px;
  line-height: 1.55;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.flyleaf-analysis__opening-facts { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
.flyleaf-analysis__opening-fact {
  padding: 3px 6px;
  border: 1px solid var(--analysis-line);
  border-radius: 999px;
  color: var(--analysis-subtle);
  background: rgba(255, 255, 255, .025);
  font-size: 8.5px;
}
.flyleaf-analysis__opening-detail {
  position: sticky;
  top: 0;
  min-height: 240px;
  padding: 15px;
  border: 1px solid var(--analysis-line);
  border-radius: 14px;
  background:
    radial-gradient(circle at 100% 0%, rgba(134, 185, 168, .1), transparent 38%),
    rgba(255, 255, 255, .025);
}
.flyleaf-analysis__opening-detail h3 { margin: 0; font-size: 14px; line-height: 1.4; }
.flyleaf-analysis__opening-detail > p {
  margin: 7px 0 0;
  color: var(--analysis-muted);
  font-size: 10px;
  line-height: 1.68;
}
.flyleaf-analysis__opening-detail-badges { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.flyleaf-analysis__opening-badge {
  padding: 4px 7px;
  border: 1px solid var(--analysis-line);
  border-radius: 999px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .03);
  font-size: 8.5px;
}
.flyleaf-analysis__opening-badge[data-tone="review"] { color: var(--analysis-gold); border-color: rgba(217, 183, 122, .34); }
.flyleaf-analysis__opening-badge[data-tone="blocked"] { color: var(--analysis-danger); border-color: rgba(238, 154, 143, .34); }
.flyleaf-analysis__opening-detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  margin-top: 13px;
}
.flyleaf-analysis__opening-detail-grid div {
  min-width: 0;
  padding: 8px 9px;
  border: 1px solid var(--analysis-line);
  border-radius: 9px;
  background: rgba(255, 255, 255, .025);
}
.flyleaf-analysis__opening-detail-grid dt { color: var(--analysis-subtle); font-size: 8px; }
.flyleaf-analysis__opening-detail-grid dd { margin: 3px 0 0; overflow-wrap: anywhere; font-size: 9.5px; line-height: 1.5; }
.flyleaf-analysis__opening-subhead {
  margin: 14px 0 7px;
  color: var(--analysis-green);
  font-size: 8px;
  font-weight: 800;
  letter-spacing: .14em;
}
.flyleaf-analysis__opening-issues { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.flyleaf-analysis__opening-issues li {
  padding: 7px 8px;
  border-radius: 8px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .03);
  font-size: 9px;
  line-height: 1.5;
}
.flyleaf-analysis__opening-issues li[data-severity="warning"] { color: var(--analysis-gold); }
.flyleaf-analysis__opening-issues li[data-severity="blocking-review"] { color: var(--analysis-danger); }
.flyleaf-analysis__opening-refs { display: grid; gap: 5px; margin: 0; padding: 0; list-style: none; }
.flyleaf-analysis__opening-refs li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  padding: 7px 8px;
  border: 1px solid var(--analysis-line);
  border-radius: 8px;
  color: var(--analysis-muted);
  font-size: 9px;
}
.flyleaf-analysis__opening-refs small { color: var(--analysis-subtle); }
.flyleaf-analysis__opening-refs em { color: var(--analysis-danger); font-style: normal; }
.flyleaf-analysis__opening-detail-note {
  margin-top: 13px !important;
  padding-top: 10px;
  border-top: 1px solid var(--analysis-line);
  color: var(--analysis-subtle) !important;
  font-size: 8.5px !important;
}
.flyleaf-analysis__aside { position: sticky; top: 18px; display: grid; gap: 12px; }
.flyleaf-analysis__aside-card { padding: 18px; }
.flyleaf-analysis__aside-card h2 { margin: 0 0 10px; font-size: 14px; }
.flyleaf-analysis__aside-card p { margin: 0; color: var(--analysis-muted); font-size: 10px; line-height: 1.68; }
.flyleaf-analysis__facts { display: grid; gap: 0; margin: 13px 0 0; }
.flyleaf-analysis__facts div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-top: 1px solid var(--analysis-line);
  font-size: 9.5px;
}
.flyleaf-analysis__facts dt { color: var(--analysis-subtle); }
.flyleaf-analysis__facts dd { margin: 0; text-align: right; }
.flyleaf-analysis__diagnostics { display: grid; gap: 7px; margin: 11px 0 0; padding: 0; list-style: none; }
.flyleaf-analysis__diagnostic {
  padding: 8px 9px;
  border-radius: 9px;
  color: var(--analysis-muted);
  background: rgba(255, 255, 255, .035);
  font-size: 9px;
  line-height: 1.55;
}
.flyleaf-analysis__diagnostic[data-level="warning"] { color: var(--analysis-gold); }
.flyleaf-analysis__diagnostic[data-level="blocked"] { color: var(--analysis-danger); }
.flyleaf-analysis__actions { display: grid; gap: 8px; }
.flyleaf-analysis__primary, .flyleaf-analysis__secondary {
  min-height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  font-size: 10.5px;
  font-weight: 700;
}
.flyleaf-analysis__primary {
  border: 1px solid rgba(217, 183, 122, .46);
  color: #1b231f;
  background: var(--analysis-gold);
}
.flyleaf-analysis__secondary {
  border: 1px solid var(--analysis-line-strong);
  color: var(--analysis-text);
  background: rgba(255, 255, 255, .035);
}
.flyleaf-analysis__primary:disabled, .flyleaf-analysis__secondary:disabled { opacity: .55; cursor: wait; }
.flyleaf-analysis__note { margin-top: 10px !important; color: var(--analysis-subtle) !important; font-size: 9px !important; }
.flyleaf-analysis__error {
  margin: 0;
  padding: 12px;
  border: 1px solid rgba(238, 154, 143, .28);
  border-radius: 11px;
  color: var(--analysis-danger);
  background: rgba(238, 154, 143, .07);
  font-size: 10.5px;
}
.flyleaf-analysis__loading {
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
  .flyleaf-analysis__layout { grid-template-columns: 1fr; }
  .flyleaf-analysis__aside { position: static; }
  .flyleaf-analysis__style-grid { grid-template-columns: 1fr; }
  .flyleaf-analysis__opening-tools,
  .flyleaf-analysis__opening-workspace { grid-template-columns: 1fr; }
  .flyleaf-analysis__opening-detail { position: static; }
  .flyleaf-analysis__opening-list { max-height: min(430px, 46vh); }
  .flyleaf-analysis__hero-meta { display: none; }
}
@media (max-width: 480px) {
  .flyleaf-analysis__opening-detail-grid { grid-template-columns: 1fr; }
  .flyleaf-analysis__opening-filter { padding: 0 9px; }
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
    || !isPlainObject(value.capabilityHypothesis)
    || (value.openingCatalog !== undefined
      && (!isPlainObject(value.openingCatalog)
        || !Array.isArray(value.openingCatalog.presets)))) {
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
    className: "flyleaf-analysis__style-card"
      + (primary ? " is-primary" : ""),
  },
    h("h3", null, category.label || category.id),
    h("span", { className: "flyleaf-analysis__style-score" },
      "置信度 " + percent(category.confidence),
    ),
    hasTags
      ? h("div", { className: "flyleaf-analysis__tags" },
          category.matched.slice(0, 6).map(term =>
            h("span", { className: "flyleaf-analysis__tag", key: term }, term),
          ),
        )
      : null,
    hasEvidence
      ? h("ul", { className: "flyleaf-analysis__evidence" },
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
      ? h("p", { className: "flyleaf-analysis__reason" }, category.reason)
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
    const [openingQuery, setOpeningQuery] = React.useState("");
    const [openingFilter, setOpeningFilter] = React.useState("all");
    const [activeOpeningId, setActiveOpeningId] = React.useState(null);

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
    const openingPresets = openingPresetsFromAnalysis(analysis);
    const normalizedOpeningQuery = openingQuery
      .trim()
      .toLocaleLowerCase("zh-Hans-CN");
    const filteredOpenings = openingPresets.filter(preset =>
      openingFilterMatches(preset, openingFilter)
      && (
        !normalizedOpeningQuery
        || openingSearchText(preset).includes(normalizedOpeningQuery)
      ));
    const activeOpening = filteredOpenings.find(preset =>
      preset.presetId === activeOpeningId)
      || filteredOpenings[0]
      || null;
    const openingFilters = openingCatalogFilters(openingPresets);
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
    const openingRow = preset => h("button", {
      key: preset.presetId,
      type: "button",
      className: "flyleaf-analysis__opening-row",
      "data-opening-id": preset.presetId,
      "data-selected": activeOpening?.presetId === preset.presetId
        ? "true"
        : "false",
      "aria-pressed": activeOpening?.presetId === preset.presetId
        ? "true"
        : "false",
      onClick: () => setActiveOpeningId(preset.presetId),
    },
      h("span", {
        className: "flyleaf-analysis__opening-impact",
        "data-impact": preset.impactLevel,
        "aria-label": "影响等级 " + preset.impactLevel,
      }, preset.impactLevel),
      h("span", { className: "flyleaf-analysis__opening-copy" },
        h("span", { className: "flyleaf-analysis__opening-meta" },
          OPENING_KIND_LABELS[preset.kind] || preset.kind || "待判断",
          h("span", null, "·"),
          h("em", {
            "data-review": preset.newGameEligibility !== "eligible"
              ? "true"
              : "false",
          },
            OPENING_ELIGIBILITY_LABELS[preset.newGameEligibility]
              || preset.newGameEligibility
              || "资格未知",
          ),
        ),
        h("strong", null, preset.label || "未命名开场"),
        h("p", null, preset.preview || "当前开场没有可用预览。"),
        openingBindingFacts(preset).length > 0
          ? h("span", { className: "flyleaf-analysis__opening-facts" },
              openingBindingFacts(preset).map((fact, index) =>
                h("span", {
                  key: fact + ":" + index,
                  className: "flyleaf-analysis__opening-fact",
                }, fact)),
            )
          : null,
      ),
    );
    const openingDetail = preset => {
      const protagonist = preset.initialBindings?.protagonist || {};
      const scene = preset.initialBindings?.scene || {};
      const cast = Array.isArray(preset.initialBindings?.cast)
        ? preset.initialBindings.cast
        : [];
      const relationships = Array.isArray(preset.initialBindings?.relationships)
        ? preset.initialBindings.relationships
        : [];
      const stateSeed = preset.stateSeed || {};
      const worldbookRefs = Array.isArray(preset.worldbookRefs)
        ? preset.worldbookRefs
        : [];
      const dependencyChecks = Array.isArray(preset.dependencyChecks)
        ? preset.dependencyChecks
        : [];
      const reasonLabels = openingReasonLabels(preset);
      return h("article", {
        className: "flyleaf-analysis__opening-detail",
        "data-opening-detail": preset.presetId,
      },
        h("h3", null, preset.label || "未命名开场"),
        h("p", null, preset.preview || "当前开场没有可用预览。"),
        h("div", { className: "flyleaf-analysis__opening-detail-badges" },
          h("span", { className: "flyleaf-analysis__opening-badge" },
            "影响 " + preset.impactLevel),
          h("span", {
            className: "flyleaf-analysis__opening-badge",
            "data-tone": preset.newGameEligibility === "eligible"
              ? "ready"
              : preset.newGameEligibility === "ineligible"
                ? "blocked"
                : "review",
          },
            OPENING_ELIGIBILITY_LABELS[preset.newGameEligibility]
              || "资格未知",
          ),
          h("span", { className: "flyleaf-analysis__opening-badge" },
            "分类置信度 " + percent(preset.confidence),
          ),
        ),
        h("dl", { className: "flyleaf-analysis__opening-detail-grid" },
          h("div", null,
            h("dt", null, "角色身份"),
            h("dd", null, protagonist.identity || "未明确"),
          ),
          h("div", null,
            h("dt", null, "年龄线索"),
            h("dd", null,
              protagonist.age !== undefined ? String(protagonist.age) : "未明确",
            ),
          ),
          h("div", null,
            h("dt", null, "开场地点"),
            h("dd", null, scene.location || "未明确"),
          ),
          h("div", null,
            h("dt", null, "开场时间"),
            h("dd", null, scene.time || "未明确"),
          ),
          h("div", null,
            h("dt", null, "可能在场"),
            h("dd", null, cast.length ? cast.join("、") : "未明确"),
          ),
          h("div", null,
            h("dt", null, "关系阶段"),
            h("dd", null,
              preset.implicitRequirements?.relationshipStageHints?.length
                ? preset.implicitRequirements.relationshipStageHints.join("、")
                : "未明确",
            ),
          ),
        ),
        h("h4", { className: "flyleaf-analysis__opening-subhead" }, "STATE SEED"),
        h("p", null,
          (OPENING_STATE_LABELS[stateSeed.kind] || "无结构化状态")
          + " · "
          + (stateSeed.valueCount ?? 0)
          + " 个路径"
          + (stateSeed.rawDigest
            ? " · " + stateSeed.rawDigest.slice(0, 15) + "…"
            : ""),
        ),
        reasonLabels.length > 0
          ? h("div", null,
              h("h4", { className: "flyleaf-analysis__opening-subhead" }, "REVIEW"),
              h("ul", { className: "flyleaf-analysis__opening-issues" },
                reasonLabels.map((label, index) => h("li", {
                  key: label + ":" + index,
                  "data-severity": preset.requiresUserReview
                    ? "warning"
                    : "info",
                }, label)),
              ),
            )
          : null,
        dependencyChecks.length > 0
          ? h("div", null,
              h("h4", { className: "flyleaf-analysis__opening-subhead" }, "DEPENDENCIES"),
              h("ul", { className: "flyleaf-analysis__opening-issues" },
                dependencyChecks.slice(0, 6).map((check, index) => h("li", {
                  key: check.code + ":" + index,
                  "data-severity": check.severity,
                },
                  check.severity === "warning"
                    ? "有世界书条目需要复查"
                    : "已发现可参考的世界书依赖",
                )),
              ),
            )
          : null,
        worldbookRefs.length > 0
          ? h("div", null,
              h("h4", { className: "flyleaf-analysis__opening-subhead" }, "WORLDBOOK"),
              h("ul", { className: "flyleaf-analysis__opening-refs" },
                worldbookRefs.slice(0, 6).map(ref => h("li", {
                  key: ref.sourceId + ":" + ref.entryId,
                },
                  h("span", null,
                    ref.title,
                    h("small", null, " · " + ref.matchedKeys.join("、")),
                  ),
                  h("em", null, ref.enabled ? "已启用" : "当前禁用"),
                )),
              ),
            )
          : null,
        relationships.length > 0
          ? h("div", null,
              h("h4", { className: "flyleaf-analysis__opening-subhead" }, "RELATIONSHIPS"),
              h("ul", { className: "flyleaf-analysis__opening-issues" },
                relationships.slice(0, 6).map((relationship, index) =>
                  h("li", { key: relationship.person + ":" + index },
                    relationship.person + " · " + relationship.relation,
                  )),
              ),
            )
          : null,
        h("p", { className: "flyleaf-analysis__opening-detail-note" },
          "这里只做预检，不会选中或绑定开场。正式选择、差异处理和起始包调整在 Page 3 进行。",
        ),
      );
    };
    const topbar = h("header", { className: "flyleaf-analysis__topbar" },
      h("div", { className: "flyleaf-analysis__brand" },
        h("span", { className: "flyleaf-analysis__brand-mark", "aria-hidden": "true" }, "✧"),
        h("div", null,
          h("strong", null, "故事开局"),
          h("small", null, "通用开局设定"),
        ),
      ),
      h("div", { className: "flyleaf-analysis__top-actions" },
        h("span", { className: "flyleaf-analysis__stage" }, "阶段 2 · 世界与资料检测"),
        h("button", {
          type: "button",
          className: "flyleaf-analysis__close",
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
      return h("main", { className: "flyleaf-analysis", "aria-busy": "true" },
        topbar,
        h("section", { className: "flyleaf-analysis__loading", role: "status" },
          h("div", null,
            h("p", null, "正在读取当前人物卡与相关世界书…"),
            h("p", { className: "flyleaf-analysis__note" },
              "只读取本局需要的有限资料，不建立第二套卡片或世界书目录。",
            ),
          ),
        ),
      );
    }

    if (!analysis) {
      return h("main", { className: "flyleaf-analysis" },
        topbar,
        h("section", { className: "flyleaf-analysis__panel" },
          h("p", { className: "flyleaf-analysis__error", role: "alert" },
            state.error?.message || "没有取得开局检测结果",
          ),
          h("button", {
            type: "button",
            className: "flyleaf-analysis__secondary",
            disabled: state.busy,
            onClick: () => void load(),
          }, state.busy ? "正在重试…" : "重试检测"),
        ),
      );
    }

    return h("main", {
      className: "flyleaf-analysis",
      "data-analysis-id": analysis.analysisId,
      "data-card-revision": String(analysis.card.revision),
      "aria-busy": state.busy ? "true" : "false",
    },
      topbar,
      h("section", { className: "flyleaf-analysis__hero" },
        h("span", { className: "flyleaf-analysis__eyebrow" }, "先看清资料，再决定这一局怎样开始"),
        h("h1", null, analysis.card.name || "当前人物卡"),
        h("p", null, style.summary),
        h("span", { className: "flyleaf-analysis__hero-meta" },
          "人物卡 revision " + analysis.card.revision,
        ),
      ),
      h("div", { className: "flyleaf-analysis__layout" },
        h("div", { className: "flyleaf-analysis__main" },
          h("section", {
            className: "flyleaf-analysis__panel",
            "aria-label": "已检测到的世界风格",
          },
            h("header", { className: "flyleaf-analysis__section-head" },
              h("div", null,
                h("span", null, "DETECTED STYLE"),
                h("h2", null, "已检测到的世界风格"),
                h("p", null,
                  "这是检索、排序和默认提示，不是卡片准入条件，也不会自动开放沙盘。",
                ),
              ),
              h("span", { className: "flyleaf-analysis__confidence" },
                "整体置信度 " + percent(style.confidence),
              ),
            ),
            h("div", { className: "flyleaf-analysis__style-grid" },
              worldBases.map((category, index) =>
                categoryCard(h, category, index === 0)),
              traits.map(category => categoryCard(h, category, false)),
              tone.map(category => categoryCard(h, category, false)),
              playFocus.map(category => categoryCard(h, category, false)),
            ),
          ),
          h("section", {
            className: "flyleaf-analysis__panel",
            "aria-label": "作者开场预检",
            "data-opening-catalog": analysis.openingCatalog?.catalogId || "",
          },
            h("header", { className: "flyleaf-analysis__section-head" },
              h("div", null,
                h("span", null, "OPENING PREVIEW"),
                h("h2", null, "作者开场预检"),
                h("p", null,
                  "先按正文、隐含绑定、状态种子和世界书依赖筛选作者开场。这里只做预检，不会直接选中或开始某一局。",
                ),
              ),
              h("span", { className: "flyleaf-analysis__confidence" },
                openingPresets.length + " 个开场",
              ),
            ),
            openingPresets.length > 0
              ? h("div", null,
                  h("div", { className: "flyleaf-analysis__opening-tools" },
                    h("input", {
                      type: "search",
                      className: "flyleaf-analysis__opening-search",
                      value: openingQuery,
                      placeholder: "搜索人物、地点、时间、关系或世界书…",
                      "aria-label": "搜索开场",
                      onChange: event =>
                        setOpeningQuery(String(event?.target?.value ?? "")),
                    }),
                    h("div", {
                      className: "flyleaf-analysis__opening-filters",
                      "aria-label": "开场筛选",
                    },
                      openingFilters.map(filter => h("button", {
                        key: filter.id,
                        type: "button",
                        className: "flyleaf-analysis__opening-filter",
                        "aria-pressed": openingFilter === filter.id
                          ? "true"
                          : "false",
                        onClick: () => setOpeningFilter(filter.id),
                      }, filter.label + " " + filter.count)),
                    ),
                  ),
                  h("p", {
                    className: "flyleaf-analysis__opening-count",
                    "data-filtered-opening-count": String(filteredOpenings.length),
                  },
                    "当前显示 " + filteredOpenings.length
                    + " / " + openingPresets.length
                    + " 个开场。列表可滚动，右侧只展示当前条目的预检详情。",
                  ),
                  filteredOpenings.length > 0
                    ? h("div", { className: "flyleaf-analysis__opening-workspace" },
                        h("div", {
                          className: "flyleaf-analysis__opening-list",
                          "data-opening-list": "true",
                        },
                          filteredOpenings.map(openingRow),
                        ),
                        openingDetail(activeOpening),
                      )
                    : h("div", { className: "flyleaf-analysis__empty" },
                        "没有符合当前搜索或筛选条件的开场。可以清空搜索词，或切回“全部”。",
                      ),
                )
              : h("div", { className: "flyleaf-analysis__empty" },
                  "当前卡没有可用开场。后续仍可在 Page 4 使用完全自定义开场。",
                ),
          ),
          h("section", {
            className: "flyleaf-analysis__panel",
            "aria-label": "本次开局使用的资料范围",
          },
            h("header", { className: "flyleaf-analysis__section-head" },
              h("div", null,
                h("span", null, "SOURCE SCOPE"),
                h("h2", null, "本次开局使用的资料范围"),
                h("p", null,
                  "取消勾选后重新检测，插件会在服务端重新验证来源；不会读取整个宿主资料库。",
                ),
              ),
              h("span", { className: "flyleaf-analysis__confidence" },
                analysis.sourceScope.coverage === "enough"
                  ? "证据充足"
                  : analysis.sourceScope.coverage === "partial"
                    ? "证据部分可用"
                    : "证据不足",
              ),
            ),
            sources.length > 0
              ? h("div", { className: "flyleaf-analysis__source-list" },
                  sources.map(source => h("label", {
                    key: source.sourceId,
                    className: "flyleaf-analysis__source",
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
              : h("div", { className: "flyleaf-analysis__empty" },
                  "没有检测到当前卡内嵌或宿主已启用的独立世界书；本次仅使用卡内元数据与开场。",
                ),
            entries.length > 0
              ? h("div", { className: "flyleaf-analysis__entry-evidence" },
                  entries.slice(0, 6).map(entry => h("article", {
                    key: entry.sourceId + ":" + entry.entryId,
                    className: "flyleaf-analysis__entry",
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
            className: "flyleaf-analysis__panel",
            "aria-label": "基于资料检测出的开局线索",
          },
            h("header", { className: "flyleaf-analysis__section-head" },
              h("div", null,
                h("span", null, "STARTING CLUES"),
                h("h2", null, "基于资料检测出的开局线索"),
                h("p", null,
                  "这里只说明现有资料能支持什么。具体人物、地点、关系和开场将在后续步骤由玩家确认。",
                ),
              ),
            ),
            h("div", { className: "flyleaf-analysis__slot-list" },
              slots.map(slot => h("div", {
                key: slot.slotId,
                className: "flyleaf-analysis__slot",
              },
                h("div", null,
                  h("strong", null, slot.label),
                  h("span", null, slot.valueSummary),
                ),
                h("span", {
                  className: "flyleaf-analysis__slot-status",
                  "data-status": slot.status,
                }, statusLabel(slot.status)),
              )),
            ),
          ),
        ),
        h("aside", { className: "flyleaf-analysis__aside" },
          h("section", { className: "flyleaf-analysis__aside-card" },
            h("h2", null, "本页边界"),
            h("p", null,
              "Page 2 只完成世界风格、作者开场和资料范围预检。它不会选中开场、创建开局、启动程序式引擎，也不会复制人物卡或世界书正文。",
            ),
            h("dl", { className: "flyleaf-analysis__facts" },
              h("div", null,
                h("dt", null, "检测来源"),
                h("dd", null, state.selectedSourceIds.length + " 个"),
              ),
              h("div", null,
                h("dt", null, "开场候选"),
                h("dd", null, openingPresets.length + " 个"),
              ),
              h("div", null,
                h("dt", null, "需复查开场"),
                h("dd", null,
                  openingPresets.filter(preset =>
                    preset.requiresUserReview === true).length + " 个",
                ),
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
            h("p", { className: "flyleaf-analysis__note" },
              "检测结果尚未冻结，也未写入目标引擎。",
            ),
          ),
          diagnostics.length > 0
            ? h("section", { className: "flyleaf-analysis__aside-card" },
                h("h2", null, "提示"),
                h("ul", { className: "flyleaf-analysis__diagnostics" },
                  diagnostics.map((diagnostic, index) => h("li", {
                    key: diagnostic.code + ":" + index,
                    className: "flyleaf-analysis__diagnostic",
                    "data-level": diagnostic.level,
                  }, diagnostic.message)),
                ),
              )
            : null,
          h("section", { className: "flyleaf-analysis__aside-card" },
            state.error
              ? h("p", { className: "flyleaf-analysis__error", role: "alert" },
                  state.error.message,
                )
              : null,
            h("div", { className: "flyleaf-analysis__actions" },
              h("button", {
                type: "button",
                className: "flyleaf-analysis__primary",
                disabled: state.busy || changedScope,
                onClick: () => setPage("scene"),
              }, "继续配置场景起始包"),
              h("button", {
                type: "button",
                className: "flyleaf-analysis__secondary",
                disabled: state.busy || !changedScope,
                onClick: () => void load(state.selectedSourceIds),
              }, state.busy ? "正在重新检测…" : "按所选来源重新检测"),
              h("button", {
                type: "button",
                className: "flyleaf-analysis__secondary",
                disabled: state.busy,
                onClick: closePage,
              }, "结束本页，稍后继续"),
            ),
            h("p", { className: "flyleaf-analysis__note" },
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
