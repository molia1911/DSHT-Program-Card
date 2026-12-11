import { createOpeningSessionStage1Controller } from "./opening-session-stage1-controller.mjs";

const OPENING_STYLE_ID = "dsht-opening-workspace-style";

const OPENING_WORKSPACE_STYLES = `
.dsht-opening-page {
  --opening-page: #101820;
  --opening-page-soft: #17232b;
  --opening-surface: rgba(27, 40, 48, .9);
  --opening-surface-strong: #1c2a33;
  --opening-soft: rgba(255, 255, 255, .045);
  --opening-soft-hover: rgba(255, 255, 255, .08);
  --opening-line: rgba(218, 232, 229, .12);
  --opening-line-strong: rgba(218, 232, 229, .22);
  --opening-text: #edf2ec;
  --opening-muted: #a1b2b1;
  --opening-subtle: #738987;
  --opening-accent: #d9b77a;
  --opening-accent-2: #8eb9ad;
  --opening-ink: #17221f;
  --opening-success: #8bc4a5;
  --opening-warning: #e2bd78;
  --opening-danger: #ee988d;
  --opening-radius: 22px;
  --opening-shadow: 0 24px 70px rgba(0, 0, 0, .24);
  position: fixed;
  inset: 0;
  z-index: 10001;
  box-sizing: border-box;
  width: 100vw;
  height: 100vh;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 20px clamp(16px, 3vw, 44px) 44px;
  background:
    radial-gradient(ellipse at 12% 0%, rgba(164, 190, 157, .17), transparent 31%),
    radial-gradient(ellipse at 90% 18%, rgba(222, 188, 128, .12), transparent 28%),
    linear-gradient(150deg, var(--opening-page), var(--opening-page-soft));
  color: var(--opening-text);
  color-scheme: dark;
  font-family: Inter, "SF Pro Display", "Segoe UI", "Noto Sans SC", "Microsoft YaHei", sans-serif;
  isolation: isolate;
}
.dsht-opening-page *,
.dsht-opening-page *::before,
.dsht-opening-page *::after { box-sizing: border-box; }
.dsht-opening-page button,
.dsht-opening-page input,
.dsht-opening-page textarea,
.dsht-opening-page select { font: inherit; }
.dsht-opening-page button { cursor: pointer; }
.dsht-opening-page button:focus-visible,
.dsht-opening-page input:focus-visible,
.dsht-opening-page textarea:focus-visible,
.dsht-opening-page summary:focus-visible {
  outline: 3px solid rgba(217, 183, 122, .46);
  outline-offset: 2px;
}
.dsht-opening-page__topbar {
  width: min(1480px, 100%);
  margin: 0 auto 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}
.dsht-opening-page__brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
.dsht-opening-page__brand-mark {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  flex: none;
  border: 1px solid rgba(217, 183, 122, .46);
  border-radius: 13px;
  color: var(--opening-accent);
  background: linear-gradient(145deg, var(--opening-soft-hover), transparent);
  box-shadow: inset 0 0 18px rgba(222, 188, 128, .11);
  font-family: Georgia, serif;
  font-size: 22px;
}
.dsht-opening-page__brand strong {
  display: block;
  font-size: 14px;
  letter-spacing: .12em;
}
.dsht-opening-page__brand small {
  display: block;
  margin-top: 3px;
  color: var(--opening-muted);
  font-size: 10px;
  letter-spacing: .14em;
}
.dsht-opening-page__top-actions { display: flex; align-items: center; gap: 10px; }
.dsht-pc-stage1__session {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  color: var(--opening-muted);
  font-size: 11px;
}
.dsht-pc-stage1__session::before {
  content: "";
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--opening-accent);
  box-shadow: 0 0 0 4px rgba(217, 183, 122, .1);
}
.dsht-opening-page__hero {
  position: relative;
  width: min(1480px, 100%);
  min-height: 164px;
  margin: 0 auto 20px;
  overflow: hidden;
  padding: 28px 32px;
  border: 1px solid var(--opening-line);
  border-radius: 26px;
  background: linear-gradient(108deg, var(--opening-surface-strong), color-mix(in srgb, var(--opening-surface-strong) 82%, var(--opening-accent) 18%));
  box-shadow: var(--opening-shadow);
}
.dsht-opening-page__hero::before {
  content: "";
  position: absolute;
  width: 360px;
  height: 360px;
  right: 4%;
  top: -230px;
  border: 1px solid rgba(217, 183, 122, .35);
  border-radius: 50%;
  box-shadow:
    0 0 0 24px rgba(217, 183, 122, .04),
    0 0 0 58px rgba(217, 183, 122, .025),
    inset 0 0 75px rgba(164, 190, 157, .17);
}
.dsht-opening-page__hero-kicker {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--opening-accent);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .18em;
}
.dsht-opening-page__hero-kicker::before {
  content: "";
  width: 22px;
  height: 1px;
  background: var(--opening-accent);
}
.dsht-opening-page__hero h1 {
  position: relative;
  margin: 13px 0 8px;
  font-size: clamp(26px, 3.2vw, 38px);
  font-weight: 650;
  letter-spacing: .015em;
}
.dsht-opening-page__hero p {
  position: relative;
  max-width: 680px;
  margin: 0;
  color: var(--opening-muted);
  font-size: 13px;
  line-height: 1.75;
}
.dsht-opening-page__hero-meta {
  position: absolute;
  right: 32px;
  bottom: 22px;
  color: var(--opening-subtle);
  font-size: 10px;
  letter-spacing: .15em;
  text-align: right;
}
.dsht-opening-choice-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(250px, 310px);
  gap: 16px;
  align-items: start;
}
.dsht-opening-choice-main,
.dsht-opening-summary {
  border: 1px solid var(--opening-line);
  border-radius: var(--opening-radius);
  background: var(--opening-surface);
  box-shadow: 0 10px 30px rgba(0, 0, 0, .1);
}
.dsht-opening-choice-main { padding: clamp(18px, 2.5vw, 28px); }
.dsht-opening-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(245px, 1fr));
  gap: 12px;
}
.dsht-opening-option {
  position: relative;
  display: grid;
  align-content: start;
  min-height: 190px;
  overflow: hidden;
  padding: 18px;
  border: 1px solid var(--opening-line);
  border-radius: 17px;
  color: var(--opening-text);
  background:
    linear-gradient(150deg, transparent 45%, rgba(255, 255, 255, .025)),
    var(--opening-soft);
  text-align: left;
  transition: transform .18s ease, border-color .18s ease, background .18s ease;
}
.dsht-opening-option:hover:not(:disabled) {
  transform: translateY(-2px);
  border-color: rgba(217, 183, 122, .42);
  background:
    linear-gradient(145deg, rgba(217, 183, 122, .1), transparent 60%),
    var(--opening-soft-hover);
}
.dsht-opening-option[aria-checked="true"] {
  border-color: rgba(217, 183, 122, .72);
  background:
    linear-gradient(145deg, rgba(217, 183, 122, .14), transparent 58%),
    var(--opening-surface-strong);
  box-shadow: inset 0 0 0 1px rgba(217, 183, 122, .14);
}
.dsht-opening-option[aria-checked="true"]::after {
  content: "✓";
  position: absolute;
  top: 14px;
  right: 14px;
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--opening-ink);
  background: var(--opening-accent);
  font-size: 11px;
  font-weight: 900;
}
.dsht-opening-option__index {
  color: var(--opening-accent);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .18em;
}
.dsht-opening-option strong {
  margin-top: 10px;
  padding-right: 24px;
  font-size: 15px;
  line-height: 1.45;
}
.dsht-opening-option p {
  display: -webkit-box;
  margin: 10px 0 16px;
  overflow: hidden;
  color: var(--opening-muted);
  font-size: 11px;
  line-height: 1.72;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 5;
}
.dsht-opening-option small {
  align-self: end;
  margin-top: auto;
  color: var(--opening-subtle);
  font-size: 10px;
  letter-spacing: .06em;
}
.dsht-opening-option[aria-checked="true"] small { color: var(--opening-accent); }
.dsht-opening-option-empty {
  padding: 22px;
  border: 1px dashed var(--opening-line-strong);
  border-radius: 16px;
  color: var(--opening-muted);
}
.dsht-opening-option-empty p { margin: 7px 0 0; font-size: 11px; line-height: 1.7; }
.dsht-opening-advanced {
  margin-top: 16px;
  border-top: 1px solid var(--opening-line);
}
.dsht-opening-advanced summary {
  padding: 15px 2px 0;
  color: var(--opening-muted);
  font-size: 11px;
  cursor: pointer;
}
.dsht-opening-advanced__fields {
  display: grid;
  grid-template-columns: minmax(180px, .7fr) minmax(260px, 1.3fr);
  gap: 14px;
  padding-top: 14px;
}
.dsht-opening-advanced__fields label { display: grid; gap: 7px; }
.dsht-opening-advanced__fields label > span {
  color: var(--opening-text);
  font-size: 11px;
  font-weight: 650;
}
.dsht-opening-advanced__fields input,
.dsht-opening-advanced__fields textarea {
  width: 100%;
  border: 1px solid var(--opening-line-strong);
  border-radius: 11px;
  color: var(--opening-text);
  background: rgba(7, 15, 20, .46);
  padding: 11px 12px;
  font-size: 12px;
  line-height: 1.65;
}
.dsht-opening-advanced__fields textarea { resize: vertical; min-height: 84px; }
.dsht-opening-materials {
  margin-bottom: 16px;
  padding: clamp(18px, 2.5vw, 28px);
  border: 1px solid var(--opening-line);
  border-radius: var(--opening-radius);
  background:
    radial-gradient(circle at 94% 0, rgba(142, 185, 173, .1), transparent 30%),
    var(--opening-surface);
}
.dsht-opening-materials__head {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 18px;
}
.dsht-opening-materials__head > div > span {
  color: var(--opening-accent-2);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .16em;
}
.dsht-opening-materials__head h3 {
  margin: 7px 0 6px;
  font-size: 20px;
}
.dsht-opening-materials__head p {
  max-width: 760px;
  margin: 0;
  color: var(--opening-muted);
  font-size: 11px;
  line-height: 1.7;
}
.dsht-opening-materials__head > strong {
  flex: none;
  padding: 6px 9px;
  border: 1px solid rgba(142, 185, 173, .28);
  border-radius: 999px;
  color: var(--opening-accent-2);
  background: rgba(142, 185, 173, .07);
  font-size: 9px;
  font-weight: 700;
}
.dsht-opening-materials__status {
  margin: 14px 0 0;
  color: var(--opening-subtle);
  font-size: 10.5px;
}
.dsht-opening-material-list {
  display: grid;
  gap: 8px;
  margin-top: 16px;
}
.dsht-opening-material {
  overflow: hidden;
  border: 1px solid var(--opening-line);
  border-radius: 14px;
  background: rgba(7, 15, 20, .24);
}
.dsht-opening-material__toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 13px 15px;
  border: 0;
  color: var(--opening-text);
  background: transparent;
  text-align: left;
}
.dsht-opening-material__toggle:hover:not(:disabled) {
  background: var(--opening-soft);
}
.dsht-opening-material__identity {
  display: grid;
  min-width: 0;
  gap: 4px;
}
.dsht-opening-material__identity strong {
  overflow: hidden;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsht-opening-material__identity small,
.dsht-opening-material__action {
  color: var(--opening-subtle);
  font-size: 9.5px;
}
.dsht-opening-material__action {
  flex: none;
  color: var(--opening-accent);
}
.dsht-opening-material__entries {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 8px;
  padding: 0 12px 12px;
}
.dsht-opening-material__entries > p {
  grid-column: 1 / -1;
  margin: 4px 3px;
  color: var(--opening-subtle);
  font-size: 10px;
}
.dsht-opening-material-entry {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 7px;
  padding: 12px;
  border: 1px solid var(--opening-line);
  border-radius: 11px;
  color: var(--opening-text);
  background: var(--opening-soft);
  text-align: left;
}
.dsht-opening-material-entry:hover:not(:disabled) {
  border-color: rgba(142, 185, 173, .42);
  background: var(--opening-soft-hover);
}
.dsht-opening-material-entry[aria-checked="true"] {
  border-color: rgba(217, 183, 122, .68);
  box-shadow: inset 3px 0 0 var(--opening-accent);
  background: rgba(217, 183, 122, .08);
}
.dsht-opening-material-entry:disabled { opacity: .52; }
.dsht-opening-material-entry span { display: grid; gap: 3px; }
.dsht-opening-material-entry strong { font-size: 11px; }
.dsht-opening-material-entry small,
.dsht-opening-material-entry em {
  color: var(--opening-subtle);
  font-size: 9px;
  font-style: normal;
}
.dsht-opening-material-entry p {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: var(--opening-muted);
  font-size: 10px;
  line-height: 1.6;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 5;
}
.dsht-opening-summary {
  position: sticky;
  top: 20px;
  padding: 22px;
  background:
    radial-gradient(circle at 100% 0, rgba(217, 183, 122, .11), transparent 42%),
    var(--opening-surface);
}
.dsht-opening-summary__kicker {
  color: var(--opening-accent);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .18em;
}
.dsht-opening-summary h3 {
  margin: 11px 0 7px;
  font-size: 20px;
  line-height: 1.35;
}
.dsht-opening-summary > p {
  margin: 0;
  color: var(--opening-muted);
  font-size: 11px;
  line-height: 1.72;
}
.dsht-opening-summary dl {
  display: grid;
  gap: 0;
  margin: 18px 0 0;
}
.dsht-opening-summary dl > div {
  display: grid;
  grid-template-columns: 70px minmax(0, 1fr);
  gap: 10px;
  padding: 10px 0;
  border-top: 1px solid var(--opening-line);
  font-size: 10.5px;
  line-height: 1.6;
}
.dsht-opening-summary dt { color: var(--opening-subtle); }
.dsht-opening-summary dd { margin: 0; text-align: right; }
.dsht-opening-summary__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 16px;
}
.dsht-opening-summary__tags span {
  padding: 5px 8px;
  border: 1px solid var(--opening-line);
  border-radius: 999px;
  color: var(--opening-muted);
  background: var(--opening-soft);
  font-size: 9px;
}
.dsht-opening-choice-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 16px;
  padding: 15px 18px;
  border: 1px solid var(--opening-line);
  border-radius: 17px;
  background: rgba(15, 24, 30, .76);
}
.dsht-opening-choice-actions > span {
  overflow: hidden;
  color: var(--opening-muted);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsht-opening-choice-actions > div { display: flex; gap: 9px; flex: none; }
.dsht-opening-error { margin: 14px 0 0; color: var(--opening-danger); font-size: 11px; }
.dsht-pc-stage1__body { width: min(1480px, 100%); margin: 0 auto; }
.dsht-pc-stage1__profile-picker {
  padding: clamp(20px, 3vw, 34px);
  border: 1px solid var(--opening-line);
  border-radius: var(--opening-radius);
  background: var(--opening-surface);
  box-shadow: 0 10px 30px rgba(0, 0, 0, .1);
}
.dsht-pc-stage1__profile-picker h2 {
  margin: 0 0 6px;
  font-size: 22px;
}
.dsht-pc-stage1__profile-picker > p {
  margin: 0 0 18px;
  color: var(--opening-muted);
  font-size: 12px;
}
.dsht-pc-stage1__profile-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 360px)); gap: 12px; }
.dsht-pc-stage1__profile-list button {
  min-height: 112px;
  padding: 18px;
  border: 1px solid var(--opening-line);
  border-radius: 16px;
  color: var(--opening-text);
  background: var(--opening-soft);
  text-align: left;
  transition: transform .18s ease, border-color .18s ease, background .18s ease;
}
.dsht-pc-stage1__profile-list button:hover {
  transform: translateY(-2px);
  border-color: rgba(217, 183, 122, .46);
  background: linear-gradient(135deg, rgba(222, 188, 128, .11), var(--opening-soft));
}
.dsht-pc-stage1__profile-list button strong,
.dsht-pc-stage1__profile-list button span { display: block; }
.dsht-pc-stage1__profile-list button strong { font-size: 15px; }
.dsht-pc-stage1__profile-list button span {
  margin-top: 8px;
  color: var(--opening-muted);
  font-size: 11px;
  line-height: 1.65;
}
.dsht-pc-stage1__selected-profile {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  margin-bottom: 14px;
  padding: 16px 18px;
  border: 1px solid var(--opening-line);
  border-radius: 18px;
  background:
    linear-gradient(110deg, rgba(217, 183, 122, .1), transparent 55%),
    var(--opening-soft);
}
.dsht-pc-stage1__card-mark {
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(217, 183, 122, .42);
  border-radius: 15px;
  color: var(--opening-accent);
  background: rgba(217, 183, 122, .08);
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 20px;
  font-weight: 600;
}
.dsht-pc-stage1__selected-profile h2,
.dsht-pc-stage1__selected-profile p,
.dsht-pc-stage1__selected-profile small { margin: 0; }
.dsht-pc-stage1__selected-profile h2 { margin: 0 0 5px; font-size: 17px; }
.dsht-pc-stage1__selected-profile p { color: var(--opening-muted); font-size: 11px; line-height: 1.6; }
.dsht-pc-stage1__selected-profile small {
  display: block;
  margin-top: 5px;
  color: var(--opening-subtle);
  font-size: 9px;
  letter-spacing: .1em;
}
.dsht-pc-stage1__loading {
  display: grid;
  min-height: 260px;
  place-items: center;
  padding: 24px;
  border: 1px solid var(--opening-line);
  border-radius: var(--opening-radius);
  background: var(--opening-surface);
  color: var(--opening-muted);
}
.dsht-pc-stage1__workspace { min-width: 0; }
.dsht-workspace {
  display: grid;
  grid-template-columns: 210px minmax(460px, 1fr) 292px;
  gap: 16px;
  align-items: start;
}
.dsht-workspace__rail,
.dsht-workspace__content-card,
.dsht-workspace__preview-card {
  border: 1px solid var(--opening-line);
  border-radius: var(--opening-radius);
  background: var(--opening-surface);
  box-shadow: 0 8px 24px rgba(0, 0, 0, .08);
}
.dsht-workspace__rail { position: sticky; top: 16px; padding: 17px; }
.dsht-workspace__rail-kicker,
.dsht-workspace__preview-head span,
.dsht-workspace__progress-head span {
  display: block;
  color: var(--opening-subtle);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .16em;
}
.dsht-workspace__rail nav { display: grid; gap: 6px; margin-top: 14px; }
.dsht-workspace__step {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 11px 10px;
  border: 1px solid transparent;
  border-radius: 12px;
  color: var(--opening-muted);
  background: transparent;
  text-align: left;
}
.dsht-workspace__step > span {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  flex: none;
  border-radius: 9px;
  background: var(--opening-soft);
  color: var(--opening-muted);
  font-size: 10px;
  font-weight: 800;
}
.dsht-workspace__step > strong { font-size: 12px; font-weight: 650; }
.dsht-workspace__step:hover { color: var(--opening-text); background: var(--opening-soft-hover); }
.dsht-workspace__step[aria-current="step"] {
  border-color: rgba(217, 183, 122, .46);
  color: var(--opening-text);
  background: linear-gradient(100deg, rgba(222, 188, 128, .12), transparent);
}
.dsht-workspace__step[aria-current="step"] > span { color: var(--opening-ink); background: var(--opening-accent); }
.dsht-workspace__rail-note {
  margin-top: 16px;
  padding: 12px;
  border-radius: 13px;
  color: var(--opening-muted);
  background: var(--opening-soft);
}
.dsht-workspace__rail-note strong { color: var(--opening-text); font-size: 11px; }
.dsht-workspace__rail-note p { margin: 5px 0 0; font-size: 10px; line-height: 1.65; }
.dsht-workspace__main { min-width: 0; }
.dsht-workspace__content-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin: 4px 2px 14px;
}
.dsht-workspace__content-head > div > span {
  color: var(--opening-accent);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .13em;
}
.dsht-workspace__content-head h2 { margin: 5px 0 0; font-size: 22px; }
.dsht-workspace__content-head p { margin: 5px 0 0; color: var(--opening-muted); font-size: 12px; line-height: 1.65; }
.dsht-workspace__state {
  flex: none;
  padding: 7px 10px;
  border: 1px solid var(--opening-line);
  border-radius: 999px;
  color: var(--opening-muted);
  background: var(--opening-soft);
  font-size: 9px;
}
.dsht-workspace__state[data-save-state="saved"] { color: var(--opening-success); border-color: rgba(139, 196, 165, .3); }
.dsht-workspace__content-card { padding: 22px; }
.dsht-workspace__panel { animation: dsht-opening-reveal .22s ease both; }
@keyframes dsht-opening-reveal {
  from { opacity: 0; transform: translateY(5px); }
  to { opacity: 1; transform: none; }
}
.dsht-workspace__section-head { margin-bottom: 12px; }
.dsht-workspace__section-head > span { color: var(--opening-accent); font-size: 10px; font-weight: 800; letter-spacing: .13em; }
.dsht-workspace__section-head p { margin: 5px 0 0; color: var(--opening-muted); font-size: 11px; line-height: 1.6; }
.dsht-workspace__presets { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 20px; }
.dsht-workspace__preset {
  position: relative;
  min-height: 124px;
  padding: 15px;
  border: 1px solid var(--opening-line);
  border-radius: 15px;
  color: var(--opening-text);
  background: var(--opening-soft);
  text-align: left;
  transition: transform .18s ease, border-color .18s ease, background .18s ease;
}
.dsht-workspace__preset:hover { transform: translateY(-2px); border-color: var(--opening-line-strong); background: var(--opening-soft-hover); }
.dsht-workspace__preset[aria-pressed="true"] {
  border-color: var(--opening-accent);
  background: linear-gradient(135deg, rgba(222, 188, 128, .12), var(--opening-soft));
}
.dsht-workspace__preset[aria-pressed="true"]::after {
  content: "✓";
  position: absolute;
  top: 12px;
  right: 12px;
  width: 20px;
  height: 20px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--opening-ink);
  background: var(--opening-accent);
  font-size: 10px;
  font-weight: 900;
}
.dsht-workspace__preset-icon {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  margin-bottom: 9px;
  border-radius: 11px;
  color: var(--opening-accent);
  background: var(--opening-soft-hover);
  font-size: 16px;
}
.dsht-workspace__preset strong { display: block; font-size: 12px; }
.dsht-workspace__preset small { display: block; margin-top: 5px; color: var(--opening-muted); font-size: 10px; line-height: 1.55; }
.dsht-workspace__fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15px; }
.dsht-workspace__field { display: grid; gap: 7px; min-width: 0; }
.dsht-workspace__label { display: flex; justify-content: space-between; gap: 10px; color: var(--opening-text); font-size: 11px; font-weight: 650; }
.dsht-workspace__label small { color: var(--opening-muted); font-size: 9px; font-weight: 450; text-align: right; }
.dsht-workspace__field input,
.dsht-workspace__field textarea {
  width: 100%;
  min-height: 42px;
  padding: 10px 12px;
  border: 1px solid var(--opening-line-strong);
  border-radius: 11px;
  color: var(--opening-text);
  background: rgba(17, 29, 36, .9);
  font-size: 12px;
  transition: border-color .18s ease, box-shadow .18s ease;
}
.dsht-workspace__field textarea { resize: vertical; line-height: 1.7; }
.dsht-workspace__field input::placeholder,
.dsht-workspace__field textarea::placeholder { color: var(--opening-subtle); }
.dsht-workspace__field input:focus,
.dsht-workspace__field textarea:focus {
  border-color: var(--opening-accent);
  outline: 0;
  box-shadow: 0 0 0 3px rgba(217, 183, 122, .14);
}
.dsht-workspace__advanced {
  margin-top: 18px;
  padding: 13px;
  border: 1px dashed var(--opening-line-strong);
  border-radius: 13px;
  background: var(--opening-soft);
}
.dsht-workspace__advanced summary { color: var(--opening-muted); cursor: pointer; font-size: 11px; }
.dsht-workspace__advanced .dsht-workspace__fields { margin-top: 13px; }
.dsht-workspace__review-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.dsht-workspace__review-grid article { padding: 14px; border: 1px solid var(--opening-line); border-radius: 13px; background: var(--opening-soft); }
.dsht-workspace__review-grid span { color: var(--opening-subtle); font-size: 9px; }
.dsht-workspace__review-grid strong { display: block; margin-top: 5px; font-size: 12px; }
.dsht-workspace__review-grid p { margin: 5px 0 0; color: var(--opening-muted); font-size: 10px; line-height: 1.6; }
.dsht-workspace__validation { margin-top: 14px; padding: 13px; border: 1px solid rgba(139, 196, 165, .25); border-radius: 13px; background: rgba(139, 196, 165, .07); }
.dsht-workspace__validation p { margin: 4px 0; color: var(--opening-muted); font-size: 10px; }
.dsht-workspace__validation.is-error { border-color: rgba(238, 152, 141, .3); background: rgba(238, 152, 141, .07); }
.dsht-workspace__validation.is-error p { color: var(--opening-danger); }
.dsht-workspace__error,
.dsht-life__error { margin: 14px 0 0; padding: 11px 13px; border: 1px solid rgba(238, 152, 141, .3); border-radius: 12px; color: var(--opening-danger); background: rgba(238, 152, 141, .08); font-size: 11px; }
.dsht-workspace__actions { display: flex; justify-content: space-between; gap: 12px; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--opening-line); }
.dsht-workspace__action-group { display: flex; gap: 8px; }
.dsht-workspace__button,
.dsht-pc-stage1__loading button {
  min-height: 40px;
  padding: 0 15px;
  border: 1px solid transparent;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 750;
  transition: transform .16s ease, background .16s ease, border-color .16s ease;
}
.dsht-workspace__button:hover:not(:disabled) { transform: translateY(-1px); }
.dsht-workspace__button:disabled { opacity: .38; cursor: not-allowed; }
.dsht-workspace__button.is-primary { color: var(--opening-ink); background: var(--opening-accent); box-shadow: 0 5px 16px rgba(217, 183, 122, .16); }
.dsht-workspace__button.is-secondary { color: var(--opening-text); border-color: var(--opening-line-strong); background: var(--opening-soft-hover); }
.dsht-workspace__button.is-quiet { color: var(--opening-muted); border-color: var(--opening-line); background: transparent; }
.dsht-workspace__preview { position: sticky; top: 16px; display: grid; gap: 11px; }
.dsht-workspace__preview-card { padding: 16px; }
.dsht-workspace__preview-head,
.dsht-workspace__progress-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.dsht-workspace__preview-head small { color: var(--opening-success); font-size: 9px; }
.dsht-workspace__person { margin-top: 12px; padding: 14px; border: 1px solid var(--opening-line); border-radius: 14px; background: linear-gradient(135deg, rgba(222, 188, 128, .11), var(--opening-soft)); }
.dsht-workspace__avatar { width: 42px; height: 42px; display: grid; place-items: center; margin-bottom: 9px; border: 1px solid rgba(217, 183, 122, .46); border-radius: 13px; color: var(--opening-accent); background: var(--opening-soft-hover); font-family: Georgia, serif; font-size: 20px; }
.dsht-workspace__person strong { display: block; font-size: 14px; }
.dsht-workspace__person small { display: block; margin-top: 4px; color: var(--opening-muted); font-size: 10px; }
.dsht-workspace__summary-list { margin: 12px 0 0; }
.dsht-workspace__summary-list > div { display: flex; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--opening-line); font-size: 10px; }
.dsht-workspace__summary-list > div:last-child { border-bottom: 0; }
.dsht-workspace__summary-list dt { color: var(--opening-muted); }
.dsht-workspace__summary-list dd { margin: 0; max-width: 60%; overflow-wrap: anywhere; text-align: right; }
.dsht-workspace__pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 11px; }
.dsht-workspace__pills span { padding: 5px 8px; border: 1px solid var(--opening-line); border-radius: 999px; color: var(--opening-muted); background: var(--opening-soft); font-size: 9px; }
.dsht-workspace__progress-head small { color: var(--opening-subtle); font-size: 9px; }
.dsht-workspace__progress { height: 5px; margin: 11px 0 7px; overflow: hidden; border-radius: 99px; background: var(--opening-soft-hover); }
.dsht-workspace__progress span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--opening-accent-2), var(--opening-accent)); transition: width .3s ease; }
.dsht-workspace__hint { margin: 0; color: var(--opening-subtle); font-size: 9px; line-height: 1.6; }
.dsht-opening-entry__notice,
.dsht-opening-entry__fill-note,
.dsht-opening-entry__content-preference {
  margin-top: 16px;
  padding: 13px 14px;
  border: 1px solid var(--opening-line);
  border-radius: 13px;
  background: var(--opening-soft);
}
.dsht-opening-entry__notice strong,
.dsht-opening-entry__content-preference strong {
  display: block;
  color: var(--opening-text);
  font-size: 11px;
}
.dsht-opening-entry__notice p,
.dsht-opening-entry__content-preference p {
  margin: 4px 0 0;
  color: var(--opening-muted);
  font-size: 10px;
  line-height: 1.65;
}
.dsht-opening-entry__fill-note {
  border-style: dashed;
}
.dsht-opening-entry__fill-note strong {
  color: var(--opening-accent-2);
  font-size: 10px;
}
.dsht-opening-entry__fill-note p {
  margin: 4px 0 0;
  color: var(--opening-muted);
  font-size: 10px;
  line-height: 1.65;
}
.dsht-opening-entry__modules {
  margin-top: 4px;
  padding: 13px 14px;
  border: 1px solid var(--opening-line);
  border-radius: 13px;
  background: var(--opening-soft);
}
.dsht-opening-entry__modules > span {
  display: block;
  margin-bottom: 8px;
  color: var(--opening-accent-2);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .1em;
}
.dsht-opening-entry__modules > div {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
.dsht-opening-entry__modules button,
.dsht-opening-entry__modules em {
  min-height: 30px;
  padding: 6px 10px;
  border: 1px solid var(--opening-line);
  border-radius: 999px;
  color: var(--opening-muted);
  background: var(--opening-surface);
  font-size: 10px;
  font-style: normal;
}
.dsht-opening-entry__modules button[aria-pressed="true"] {
  border-color: var(--opening-accent-2);
  color: var(--opening-text);
  background: rgba(142, 185, 173, .12);
}
.dsht-opening-entry__content-preference {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}
.dsht-opening-entry__content-preference > div {
  min-width: 0;
}
.dsht-opening-entry__switch {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  color: var(--opening-muted);
  font-size: 10px;
  cursor: pointer;
}
.dsht-opening-entry__switch input {
  width: 18px;
  height: 18px;
  accent-color: var(--opening-accent);
}
.dsht-opening-entry__player-fields {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--opening-line);
}
.dsht-opening-entry__note-field {
  display: grid;
  gap: 7px;
  margin-top: 14px;
}
.dsht-opening-entry__note-field > span {
  color: var(--opening-text);
  font-size: 11px;
}
.dsht-opening-entry__note-field textarea {
  width: 100%;
  min-height: 86px;
  padding: 10px 12px;
  border: 1px solid var(--opening-line-strong);
  border-radius: 11px;
  color: var(--opening-text);
  background: rgba(17, 29, 36, .9);
  font-size: 12px;
  resize: vertical;
}
.dsht-opening-entry__note-field textarea:focus {
  border-color: var(--opening-accent);
  outline: 0;
  box-shadow: 0 0 0 3px rgba(217, 183, 122, .14);
}
.dsht-opening-entry__description {
  margin: 12px 0 0;
  color: var(--opening-muted);
  font-size: 10px;
  line-height: 1.65;
}
.dsht-opening-page--playable {
  display: block;
  overflow: hidden;
  padding: 12px;
}
.dsht-life { width: min(1180px, 100%); margin: 0 auto; }
.dsht-life__hero { position: relative; overflow: hidden; padding: 28px; border: 1px solid var(--opening-line); border-radius: 24px; background: linear-gradient(110deg, var(--opening-surface-strong), color-mix(in srgb, var(--opening-surface-strong) 82%, var(--opening-accent) 18%)); box-shadow: var(--opening-shadow); }
.dsht-life__eyebrow { color: var(--opening-accent); font-size: 10px; font-weight: 800; letter-spacing: .12em; }
.dsht-life__hero h1 { margin: 10px 0 4px; font-size: clamp(28px, 4vw, 44px); }
.dsht-life__hero p { margin: 0; color: var(--opening-muted); font-size: 12px; }
.dsht-life__grid { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(220px, .8fr); gap: 13px; margin-top: 13px; }
.dsht-life__panel { padding: 19px; border: 1px solid var(--opening-line); border-radius: 18px; background: var(--opening-surface); }
.dsht-life__panel h2 { margin: 0 0 13px; font-size: 15px; }
.dsht-life__metrics { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
.dsht-life__metric { padding: 12px; border: 1px solid var(--opening-line); border-radius: 12px; background: var(--opening-soft); }
.dsht-life__metric span { display: block; color: var(--opening-muted); font-size: 9px; }
.dsht-life__metric strong { display: block; margin-top: 5px; font-size: 18px; }
.dsht-life__relationship p { margin: 5px 0; color: var(--opening-muted); font-size: 11px; }
.dsht-life__choices { grid-column: 1 / -1; }
.dsht-life__action-list { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; }
.dsht-life__action-list button { min-height: 74px; padding: 13px; border: 1px solid var(--opening-line); border-radius: 13px; color: var(--opening-text); background: var(--opening-soft); text-align: left; }
.dsht-life__action-list button:hover:not(:disabled) { border-color: rgba(217, 183, 122, .46); background: var(--opening-soft-hover); }
.dsht-life__action-list button:disabled { opacity: .42; cursor: not-allowed; }
.dsht-life__action-list strong { display: block; font-size: 12px; }
.dsht-life__action-list span { display: block; margin-top: 5px; color: var(--opening-muted); font-size: 9px; }
.dsht-life__event { margin: 13px 0 0; padding: 13px 15px; border: 1px solid rgba(139, 196, 165, .24); border-radius: 13px; color: var(--opening-muted); background: rgba(139, 196, 165, .07); font-size: 11px; }
.dsht-journey {
  width: 100%;
  height: 100%;
  min-height: 0;
  margin: 0;
  display: grid;
  grid-template-columns:
    minmax(0, 1fr)
    12px
    minmax(280px, var(--dsht-journey-aside-width, 340px));
  gap: 0;
  align-items: stretch;
}
.dsht-journey__stage {
  display: grid;
  grid-template-rows: auto minmax(240px, 1fr) auto;
  min-width: 0;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  border: 1px solid rgba(218, 232, 229, .13);
  border-radius: 24px;
  background:
    linear-gradient(180deg, rgba(23, 35, 43, .96), rgba(13, 22, 28, .98)),
    var(--opening-surface-strong);
  box-shadow: 0 24px 70px rgba(0, 0, 0, .28);
}
.dsht-journey__header {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  overflow: hidden;
  padding: 24px 26px 22px;
  border-bottom: 1px solid var(--opening-line);
  background:
    radial-gradient(circle at 12% -15%, rgba(217, 183, 122, .2), transparent 45%),
    linear-gradient(110deg, rgba(35, 53, 57, .94), rgba(20, 34, 41, .94));
}
.dsht-journey__header::after {
  content: "";
  position: absolute;
  width: 260px;
  height: 260px;
  right: 8%;
  top: -205px;
  border: 1px solid rgba(217, 183, 122, .28);
  border-radius: 50%;
  box-shadow:
    0 0 0 20px rgba(217, 183, 122, .035),
    0 0 0 48px rgba(217, 183, 122, .02);
}
.dsht-journey__eyebrow,
.dsht-journey__aside-kicker {
  display: block;
  color: var(--opening-accent);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .14em;
  text-transform: uppercase;
}
.dsht-journey__header h1 {
  position: relative;
  z-index: 1;
  margin: 10px 0 7px;
  font-size: clamp(24px, 3vw, 36px);
  font-weight: 620;
  letter-spacing: .015em;
}
.dsht-journey__header p {
  position: relative;
  z-index: 1;
  max-width: 700px;
  margin: 0;
  color: var(--opening-muted);
  font-size: 11px;
  line-height: 1.7;
}
.dsht-journey__chapter {
  position: relative;
  z-index: 1;
  flex: none;
  text-align: right;
}
.dsht-journey__chapter span {
  display: block;
  color: var(--opening-subtle);
  font-size: 9px;
  letter-spacing: .18em;
}
.dsht-journey__chapter strong {
  display: block;
  margin-top: 7px;
  color: var(--opening-text);
  font-family: Georgia, "Noto Serif SC", serif;
  font-size: 18px;
  font-weight: 500;
}
.dsht-journey__feed {
  min-height: 0;
  overflow-y: auto;
  padding: 26px clamp(18px, 4vw, 48px) 34px;
  scroll-behavior: smooth;
  scrollbar-color: rgba(217, 183, 122, .28) transparent;
}
.dsht-journey__feed > * {
  width: min(760px, 100%);
  margin-right: auto;
  margin-left: auto;
}
.dsht-journey__record {
  position: relative;
  margin-bottom: 22px;
}
.dsht-journey__record.is-turn {
  padding-left: 18px;
  border-left: 1px solid rgba(217, 183, 122, .23);
}
.dsht-journey__record-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  color: var(--opening-muted);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: .12em;
}
.dsht-journey__record-label::before {
  content: "";
  width: 18px;
  height: 1px;
  background: var(--opening-accent);
}
.dsht-journey__player {
  width: fit-content;
  max-width: min(82%, 640px);
  margin: 0 0 13px auto;
  padding: 10px 14px;
  border: 1px solid rgba(142, 185, 173, .27);
  border-radius: 16px 16px 5px 16px;
  color: #e7f2ee;
  background: rgba(82, 126, 117, .2);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
}
.dsht-journey__narration {
  margin: 0;
  color: rgba(237, 242, 236, .88);
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 15px;
  line-height: 1.9;
  letter-spacing: .015em;
  white-space: pre-wrap;
}
.dsht-journey__record.is-opening .dsht-journey__narration {
  color: rgba(237, 242, 236, .78);
}
.dsht-journey__ledger {
  width: fit-content;
  max-width: 100%;
  margin-top: 12px;
  color: var(--opening-subtle);
  font-size: 9.5px;
}
.dsht-journey__ledger summary {
  cursor: pointer;
  list-style: none;
}
.dsht-journey__ledger summary::-webkit-details-marker { display: none; }
.dsht-journey__ledger summary::before {
  content: "＋";
  margin-right: 5px;
  color: var(--opening-accent);
}
.dsht-journey__ledger[open] summary::before { content: "－"; }
.dsht-journey__ledger ul {
  margin: 7px 0 0;
  padding: 9px 12px 9px 26px;
  border: 1px solid var(--opening-line);
  border-radius: 10px;
  background: rgba(255, 255, 255, .025);
}
.dsht-journey__ledger li { margin: 3px 0; line-height: 1.55; }
.dsht-journey__empty,
.dsht-journey__pending {
  padding: 20px;
  border: 1px dashed var(--opening-line-strong);
  border-radius: 14px;
  color: var(--opening-muted);
  text-align: center;
  font-size: 11px;
}
.dsht-journey__composer {
  position: relative;
  z-index: 2;
  padding: 13px 18px 16px;
  border-top: 1px solid var(--opening-line);
  background: linear-gradient(180deg, rgba(12, 21, 26, .92), rgba(12, 21, 26, .99));
}
.dsht-journey__suggestion-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 10px;
}
.dsht-journey__suggestion-bar strong {
  display: block;
  font-size: 11px;
  font-weight: 650;
}
.dsht-journey__suggestion-bar span {
  display: block;
  margin-top: 3px;
  color: var(--opening-subtle);
  font-size: 10.5px;
  line-height: 1.5;
}
.dsht-journey__suggest {
  flex: none;
  min-height: 32px;
  padding: 0 11px;
  border: 1px solid var(--opening-line-strong);
  border-radius: 999px;
  color: var(--opening-muted);
  background: var(--opening-soft);
  font-size: 11px;
}
.dsht-journey__suggest:hover:not(:disabled) {
  color: var(--opening-text);
  border-color: rgba(217, 183, 122, .45);
}
.dsht-journey__choices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  margin-bottom: 10px;
}
.dsht-journey__choices button {
  display: grid;
  gap: 4px;
  min-height: 54px;
  padding: 9px 11px;
  border: 1px solid var(--opening-line);
  border-radius: 11px;
  color: var(--opening-text);
  background: rgba(255, 255, 255, .035);
  text-align: left;
  transition: border-color .16s ease, background .16s ease, transform .16s ease;
}
.dsht-journey__choices button:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: rgba(217, 183, 122, .42);
  background: rgba(217, 183, 122, .08);
}
.dsht-journey__choices button[aria-pressed="true"] {
  border-color: var(--opening-accent);
  background: rgba(217, 183, 122, .12);
}
.dsht-journey__choices button span {
  color: var(--opening-accent);
  font-size: 8px;
  font-weight: 800;
  letter-spacing: .1em;
}
.dsht-journey__choices button strong { font-size: 12px; font-weight: 600; }
.dsht-journey__precise {
  margin-bottom: 9px;
  color: var(--opening-subtle);
  font-size: 9px;
}
.dsht-journey__precise summary {
  width: fit-content;
  cursor: pointer;
  list-style: none;
}
.dsht-journey__precise summary::-webkit-details-marker { display: none; }
.dsht-journey__precise summary::before {
  content: "＋";
  margin-right: 5px;
  color: var(--opening-accent);
}
.dsht-journey__precise[open] summary::before { content: "－"; }
.dsht-journey__precise-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-top: 8px;
}
.dsht-journey__precise-list button {
  min-height: 48px;
  padding: 8px 10px;
  border: 1px solid var(--opening-line);
  border-radius: 10px;
  color: var(--opening-text);
  background: rgba(255, 255, 255, .025);
  text-align: left;
}
.dsht-journey__precise-list button:hover:not(:disabled) {
  border-color: rgba(142, 185, 173, .36);
  background: rgba(142, 185, 173, .07);
}
.dsht-journey__precise-list strong { display: block; font-size: 9.5px; }
.dsht-journey__precise-list span {
  display: block;
  margin-top: 4px;
  color: var(--opening-subtle);
  font-size: 8px;
  line-height: 1.45;
}
.dsht-journey__staged {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
  padding: 7px 10px;
  border: 1px solid rgba(217, 183, 122, .3);
  border-radius: 10px;
  color: var(--opening-muted);
  background: rgba(217, 183, 122, .08);
  font-size: 9px;
}
.dsht-journey__staged strong { margin-left: 7px; color: var(--opening-text); font-size: 10px; }
.dsht-journey__staged button {
  border: 0;
  color: var(--opening-muted);
  background: transparent;
  font-size: 9px;
}
.dsht-journey__input-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: end;
  padding: 7px;
  border: 1px solid var(--opening-line-strong);
  border-radius: 15px;
  background: rgba(17, 29, 36, .92);
}
.dsht-journey__input-row textarea {
  width: 100%;
  min-height: 46px;
  max-height: 150px;
  resize: vertical;
  padding: 8px 9px;
  border: 0;
  outline: 0;
  color: var(--opening-text);
  background: transparent;
  font-size: 12px;
  line-height: 1.65;
}
.dsht-journey__input-row textarea::placeholder { color: var(--opening-subtle); }
.dsht-journey__send {
  min-width: 76px;
  min-height: 42px;
  padding: 0 15px;
  border: 0;
  border-radius: 11px;
  color: var(--opening-ink);
  background: var(--opening-accent);
  box-shadow: 0 5px 18px rgba(217, 183, 122, .16);
  font-size: 10px;
  font-weight: 800;
}
.dsht-journey__send:disabled,
.dsht-journey__suggest:disabled,
.dsht-journey__choices button:disabled {
  opacity: .4;
  cursor: not-allowed;
}
.dsht-journey__error {
  margin: 9px 0 0;
  padding: 9px 11px;
  border: 1px solid rgba(238, 152, 141, .28);
  border-radius: 10px;
  color: var(--opening-danger);
  background: rgba(238, 152, 141, .08);
  font-size: 10px;
}
.dsht-journey__aside {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  min-height: 0;
  overflow: hidden;
  height: 100%;
}
.dsht-journey__resizer {
  position: relative;
  display: grid;
  place-items: center;
  cursor: col-resize;
  touch-action: none;
}
.dsht-journey__resizer::before {
  content: "";
  width: 1px;
  height: 100%;
  background: var(--opening-line);
}
.dsht-journey__resizer::after {
  content: "";
  position: absolute;
  width: 5px;
  height: 46px;
  border-radius: 999px;
  background: rgba(217, 183, 122, .28);
}
.dsht-journey__resizer:hover::after { background: rgba(217, 183, 122, .62); }
.dsht-journey__aside-card {
  min-height: 0;
  padding: 17px;
  border: 1px solid var(--opening-line);
  border-radius: 18px;
  background: rgba(18, 29, 36, .8);
  box-shadow: 0 10px 30px rgba(0, 0, 0, .1);
}
.dsht-journey__aside-card.is-primary {
  margin: 0 0 10px;
  padding: 20px;
  border-radius: 22px;
  background:
    radial-gradient(circle at 100% 0%, rgba(217, 183, 122, .15), transparent 48%),
    rgba(28, 43, 50, .88);
}
.dsht-journey__aside-card > strong {
  display: block;
  margin-top: 13px;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 20px;
  font-weight: 520;
}
.dsht-journey__aside-card > p {
  margin: 7px 0 0;
  color: var(--opening-muted);
  font-size: 10.5px;
  line-height: 1.7;
  white-space: pre-wrap;
}
.dsht-journey__relation {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 15px;
  padding-top: 12px;
  border-top: 1px solid var(--opening-line);
}
.dsht-journey__relation span { color: var(--opening-subtle); font-size: 9px; }
.dsht-journey__relation strong { color: var(--opening-accent); font-size: 11px; }
.dsht-journey__source-copy { margin-top: 11px !important; }
.dsht-journey__aside-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
  margin-bottom: 10px;
}
.dsht-journey__aside-tabs button {
  min-height: 34px;
  padding: 0 7px;
  border: 1px solid var(--opening-line);
  border-radius: 10px;
  color: var(--opening-subtle);
  background: rgba(255, 255, 255, .025);
  font-size: 10px;
}
.dsht-journey__aside-tabs button[aria-selected="true"] {
  border-color: rgba(217, 183, 122, .45);
  color: var(--opening-text);
  background: rgba(217, 183, 122, .1);
}
.dsht-journey__aside-panel {
  min-height: 0;
  overflow-y: auto;
}
.dsht-journey__aside-panel h3 {
  margin: 0 0 9px;
  font-size: 14px;
}
.dsht-journey__aside-panel p {
  margin: 0 0 12px;
  color: var(--opening-muted);
  font-size: 11px;
  line-height: 1.75;
  white-space: pre-wrap;
}
.dsht-journey__identity-grid {
  display: grid;
  gap: 9px;
}
.dsht-journey__identity-grid article {
  padding: 11px 12px;
  border: 1px solid var(--opening-line);
  border-radius: 12px;
  background: rgba(255, 255, 255, .025);
}
.dsht-journey__identity-grid span {
  display: block;
  color: var(--opening-accent);
  font-size: 8px;
  font-weight: 800;
  letter-spacing: .1em;
}
.dsht-journey__identity-grid p {
  display: -webkit-box;
  margin: 6px 0 0;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}
.dsht-opening-lobby {
  position: fixed;
  inset: 0;
  z-index: 10001;
  display: grid;
  place-items: center;
  width: 100vw;
  height: 100vh;
  color: #edf2ec;
  background:
    radial-gradient(ellipse at 50% 20%, rgba(217, 183, 122, .13), transparent 36%),
    #101820;
  font-family: Inter, "Segoe UI", "Noto Sans SC", sans-serif;
}
.dsht-opening-lobby__card {
  width: min(420px, calc(100vw - 40px));
  padding: 28px;
  border: 1px solid rgba(218, 232, 229, .14);
  border-radius: 22px;
  background: rgba(23, 35, 43, .9);
  box-shadow: 0 24px 70px rgba(0, 0, 0, .28);
  text-align: center;
}
.dsht-opening-lobby__mark {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  margin: 0 auto 14px;
  border: 1px solid rgba(217, 183, 122, .42);
  border-radius: 14px;
  color: #d9b77a;
  font-size: 20px;
}
.dsht-opening-lobby h1 { margin: 0; font-size: 20px; }
.dsht-opening-lobby p { margin: 8px 0 0; color: #a1b2b1; font-size: 12px; line-height: 1.7; }
.dsht-journey__sources {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 9px;
}
.dsht-journey__sources span {
  padding: 4px 7px;
  border: 1px solid var(--opening-line);
  border-radius: 999px;
  color: var(--opening-muted);
  background: var(--opening-soft);
  font-size: 10px;
}
@media (max-width: 1180px) {
  .dsht-workspace { grid-template-columns: 190px minmax(0, 1fr); }
  .dsht-workspace__preview { position: static; grid-column: 1 / -1; grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 840px) {
  .dsht-opening-page { padding: 12px 12px 28px; }
  .dsht-opening-page__top-actions .dsht-pc-stage1__session { display: none; }
  .dsht-opening-page__hero { min-height: 150px; padding: 22px; border-radius: 20px; }
  .dsht-opening-page__hero-meta { display: none; }
  .dsht-opening-page__hero::before { right: -170px; opacity: .7; }
  .dsht-opening-choice-layout { grid-template-columns: 1fr; }
  .dsht-opening-summary { position: static; }
  .dsht-workspace { grid-template-columns: 1fr; }
  .dsht-workspace__rail { position: static; padding: 12px; }
  .dsht-workspace__rail-kicker,
  .dsht-workspace__rail-note { display: none; }
  .dsht-workspace__rail nav { grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 0; }
  .dsht-workspace__step { flex-direction: column; gap: 4px; padding: 8px 4px; text-align: center; }
  .dsht-workspace__step > span { width: 24px; height: 24px; }
  .dsht-workspace__step > strong { font-size: 9px; }
  .dsht-workspace__preview { grid-column: auto; }
  .dsht-pc-stage1__profile-list { grid-template-columns: 1fr; }
  .dsht-life__grid { grid-template-columns: 1fr; }
  .dsht-life__choices { grid-column: auto; }
  .dsht-life__metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dsht-journey {
    height: auto;
    grid-template-columns: 1fr;
    min-height: 0;
  }
  .dsht-journey__resizer { display: none; }
  .dsht-journey__stage {
    height: auto;
    min-height: calc(100vh - 32px);
  }
  .dsht-journey__feed { min-height: 360px; }
  .dsht-journey__aside {
    display: grid;
    grid-template-columns: 1fr;
    grid-template-rows: auto;
    height: auto;
    overflow: visible;
  }
}
@media (max-width: 560px) {
  .dsht-opening-page__brand small { display: none; }
  .dsht-opening-page__hero h1 { font-size: 24px; }
  .dsht-workspace__content-card { padding: 16px; }
  .dsht-workspace__presets,
  .dsht-workspace__fields,
  .dsht-workspace__review-grid,
  .dsht-workspace__preview { grid-template-columns: 1fr; }
  .dsht-opening-entry__content-preference { align-items: flex-start; flex-direction: column; }
  .dsht-workspace__actions { align-items: stretch; flex-direction: column-reverse; }
  .dsht-workspace__action-group { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dsht-workspace__button { width: 100%; }
  .dsht-opening-options,
  .dsht-opening-advanced__fields,
  .dsht-opening-material__entries { grid-template-columns: 1fr; }
  .dsht-opening-materials__head {
    align-items: flex-start;
    flex-direction: column;
  }
  .dsht-opening-choice-actions {
    align-items: stretch;
    flex-direction: column;
  }
  .dsht-opening-choice-actions > span { white-space: normal; }
  .dsht-opening-choice-actions > div { display: grid; grid-template-columns: 1fr 1fr; }
  .dsht-life__action-list { grid-template-columns: 1fr; }
  .dsht-journey__header { align-items: flex-start; padding: 19px 17px; }
  .dsht-journey__header h1 { font-size: 23px; }
  .dsht-journey__chapter { display: none; }
  .dsht-journey__feed { padding: 20px 14px 26px; }
  .dsht-journey__player { max-width: 92%; }
  .dsht-journey__narration { font-size: 13px; }
  .dsht-journey__composer { padding: 11px 10px 13px; }
  .dsht-journey__suggestion-bar { align-items: flex-start; }
  .dsht-journey__suggestion-bar > div > span { display: none; }
  .dsht-journey__choices { grid-template-columns: 1fr; }
  .dsht-journey__input-row { grid-template-columns: 1fr; }
  .dsht-journey__send { width: 100%; }
  .dsht-journey__precise-list { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  .dsht-opening-page *,
  .dsht-opening-page *::before,
  .dsht-opening-page *::after {
    scroll-behavior: auto !important;
    animation-duration: .01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .01ms !important;
  }
}
`;

export function installOpeningWorkspaceStyles({
  document: documentRef = globalThis.document,
} = {}) {
  if (!documentRef?.head
    || typeof documentRef.createElement !== "function") {
    return () => {};
  }
  if (typeof documentRef.getElementById === "function"
    && documentRef.getElementById(OPENING_STYLE_ID)) {
    return () => {};
  }
  const style = documentRef.createElement("style");
  style.id = OPENING_STYLE_ID;
  style.textContent = OPENING_WORKSPACE_STYLES;
  documentRef.head.appendChild(style);
  return () => {
    if (style.parentNode) style.parentNode.removeChild(style);
  };
}

function viewError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function createEmptyDraftId(draftIdFactory) {
  const id = draftIdFactory();
  if (typeof id !== "string" || !id.trim()) {
    throw viewError("INVALID_DRAFT_ID", "Draft ID factory must return a non-empty string");
  }
  return id;
}

function defaultDraftId() {
  const bytes = new Uint8Array(16);
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.getRandomValues === "function") {
    cryptoApi.getRandomValues(bytes);
  } else {
    // Draft IDs are opaque local record IDs, not authentication secrets.
    for (let index = 0; index < bytes.length; index++) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

function openingProfileLabel(profile) {
  if (!profile || typeof profile !== "object") return "程序式开局";
  if (typeof profile.title === "string" && profile.title.trim()) {
    return profile.title.trim();
  }
  return "程序式玩法方案";
}

function openingCardInitial(name) {
  return Array.from(String(name || "卡").trim())[0] || "卡";
}

/**
 * Registers the minimal Stage 1 page view.
 *
 * The view intentionally provides only the confirmed workflow shell:
 * recover/register the Session, choose an eligible Profile, and create an
 * empty Draft container. Profile-specific editors are injected through
 * renderDraftWorkspace and remain outside this generic lifecycle shell.
 */
export function registerOpeningSessionStage1View({
  tavernUi,
  React,
  gameModeName,
  presentation,
  renderDraftWorkspace,
  renderPlayableView,
  resolveWorldSources,
  draftIdFactory = defaultDraftId,
  hostMethods,
} = {}) {
  if (typeof tavernUi?.registerGameModeView !== "function"
    || typeof tavernUi?.callHost !== "function") {
    throw new TypeError("Stage 1 View requires tavernUi.registerGameModeView and tavernUi.callHost");
  }
  if (!React
    || typeof React.createElement !== "function"
    || typeof React.useState !== "function"
    || typeof React.useEffect !== "function"
    || typeof React.useRef !== "function") {
    throw new TypeError("Stage 1 View requires the DSH-provided React runtime");
  }
  if (typeof gameModeName !== "string" || !/^[a-z][a-z0-9._-]{0,63}$/.test(gameModeName)) {
    throw new TypeError("Stage 1 View requires the exact registered GameMode name");
  }
  if (presentation !== undefined && presentation !== "page") {
    throw new TypeError("Stage 1 View presentation must be page when supplied");
  }
  if (renderDraftWorkspace !== undefined && typeof renderDraftWorkspace !== "function") {
    throw new TypeError("renderDraftWorkspace must be a function when supplied");
  }
  if (renderPlayableView !== undefined && typeof renderPlayableView !== "function") {
    throw new TypeError("renderPlayableView must be a function when supplied");
  }
  if (resolveWorldSources !== undefined && typeof resolveWorldSources !== "function") {
    throw new TypeError("resolveWorldSources must be a function when supplied");
  }
  if (typeof draftIdFactory !== "function") {
    throw new TypeError("draftIdFactory must be a function");
  }
  const h = React.createElement;
  const DraftWorkspace = renderDraftWorkspace
    ? props => renderDraftWorkspace(props)
    : null;
  const PlayableView = renderPlayableView
    ? props => renderPlayableView(props)
    : null;

  function Stage1Lobby({ busy = false, start } = {}) {
    const autoStartRef = React.useRef(false);
    React.useEffect(() => {
      if (busy || autoStartRef.current || typeof start !== "function") return;
      autoStartRef.current = true;
      start();
    }, [busy, start]);
    return h("main", {
      className: "dsht-opening-lobby",
      role: "status",
      "aria-live": "polite",
    },
      h("div", { className: "dsht-opening-lobby__card" },
        h("span", {
          className: "dsht-opening-lobby__mark",
          "aria-hidden": "true",
        }, "✧"),
        h("h1", null, busy ? "正在进入这一局" : "正在准备人物卡"),
        h("p", null,
          busy
            ? "正在建立本局状态，请稍候。"
            : "已经确认程序式开局方式，正在进入原卡的故事。",
        ),
      ),
    );
  }

  function Stage1Page(props) {
    const {
      gameId,
      data,
      busy: hostBusy = false,
      paused = false,
      error: hostError = null,
      resume,
      advance,
    } = props || {};

    const [sessionState, setSessionState] = React.useState(null);
    const [localBusy, setLocalBusy] = React.useState(false);
    const [localError, setLocalError] = React.useState(null);
    const controllerRef = React.useRef(null);
    const retriedHostErrorRef = React.useRef("");
    const reconciledSessionRef = React.useRef(null);
    const autoSelectedProfileRef = React.useRef("");
    const advanceRef = React.useRef(advance);
    advanceRef.current = advance;

    if (!controllerRef.current) {
      controllerRef.current = createOpeningSessionStage1Controller({
        callHost: (method, args) => tavernUi.callHost(method, args),
        advance: input => {
          if (typeof advanceRef.current !== "function") {
            throw viewError("GAME_MODE_ADVANCE_UNAVAILABLE", "The GameMode advance callback is unavailable");
          }
          return advanceRef.current(input);
        },
        methods: hostMethods,
      });
    }

    const controller = controllerRef.current;
    const openingSessionId = data?.openingSessionId;
    const phase = data?.lifecycle?.phase;
    const playable = phase === "playable";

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

    React.useEffect(() => {
      if (playable) {
        globalThis.scrollTo?.({
          top: 0,
          left: 0,
          behavior: "smooth",
        });
        setSessionState(null);
        setLocalBusy(false);
        setLocalError(null);
        return undefined;
      }
      let active = true;
      setLocalBusy(true);
      setLocalError(null);
      controller.initialize({
        gameId,
        gameModeState: data,
      }).then(state => {
        if (active) setSessionState(state);
      }).catch(error => {
        if (active) setLocalError(error?.message || String(error));
      }).finally(() => {
        if (active) setLocalBusy(false);
      });
      return () => { active = false; };
    }, [gameId, openingSessionId, phase, playable]);

    React.useEffect(() => {
      if (!playable
        || !openingSessionId
        || reconciledSessionRef.current === openingSessionId) {
        return undefined;
      }
      reconciledSessionRef.current = openingSessionId;
      let active = true;
      void controller.readPlayableState({
        gameId,
        gameModeState: data,
      }).then(state => {
        if (!active || state.openingSession.status === "runtime_linked") {
          return false;
        }
        return controller.reconcileInitialization();
      }).catch(() => {
        if (active) reconciledSessionRef.current = null;
      });
      return () => {
        active = false;
      };
    }, [data, gameId, openingSessionId, playable]);

    React.useEffect(() => {
      if (!sessionState || playable || paused || hostBusy || localBusy) {
        return undefined;
      }
      const session = sessionState.openingSession;
      if (session?.profileRef || !Array.isArray(session?.eligibleProfiles)
        || session.eligibleProfiles.length !== 1) {
        return undefined;
      }
      const candidate = session.eligibleProfiles[0];
      const key = candidate.id + "@" + candidate.version + ":" + session.openingSessionId;
      if (autoSelectedProfileRef.current === key) return undefined;
      autoSelectedProfileRef.current = key;
      let active = true;
      setLocalBusy(true);
      setLocalError(null);
      controller.selectProfile(candidate).then(next => {
        if (active) setSessionState(next);
      }).catch(error => {
        if (active) {
          autoSelectedProfileRef.current = "";
          setLocalError(error?.message || String(error));
        }
      }).finally(() => {
        if (active) setLocalBusy(false);
      });
      return () => { active = false; };
    }, [sessionState, playable, paused, openingSessionId]);

    async function perform(operation) {
      if (hostBusy || localBusy || paused) return;
      setLocalBusy(true);
      setLocalError(null);
      try {
        const next = await operation();
        if (next !== undefined && next !== null) {
          setSessionState(next);
        }
      } catch (error) {
        setLocalError(error?.message || String(error));
      } finally {
        setLocalBusy(false);
      }
    }

    const disabled = hostBusy || localBusy || paused;
    const targetCardName = sessionState?.openingSession?.targetCard?.name || "";

    if (playable) {
      const content = PlayableView
        ? h(PlayableView, {
            React,
            gameId,
            data,
            busy: disabled,
            advance: input => {
              if (typeof advanceRef.current !== "function") {
                throw viewError(
                  "GAME_MODE_ADVANCE_UNAVAILABLE",
                  "The GameMode advance callback is unavailable",
                );
              }
              return advanceRef.current(input);
            },
          })
        : h("section", { className: "dsht-pc-stage1__playable" },
            h("h1", null, "生活已经开始"),
            h("p", null, "当前 GameMode 处于 playable 阶段。"),
          );
      return h("main", {
        className: "dsht-opening-page dsht-opening-page--playable dsht-pc-stage1",
        "data-game-id": gameId,
        "data-opening-session-id": openingSessionId || "",
        "aria-busy": disabled ? "true" : "false",
      },
        content,
        localError ? h("p", { role: "alert" }, localError) : null,
        paused && typeof resume === "function"
          ? h("button", { type: "button", onClick: resume }, "恢复生活页面")
          : null,
      );
    }

    const topbar = h("header", { className: "dsht-opening-page__topbar" },
      h("div", { className: "dsht-opening-page__brand" },
        h("span", {
          className: "dsht-opening-page__brand-mark",
          "aria-hidden": "true",
        }, "✧"),
        h("div", null,
          h("strong", null, "故事开局"),
          h("small", null, "通用开局设定"),
        ),
      ),
      h("div", { className: "dsht-opening-page__top-actions" },
        h("p", { className: "dsht-pc-stage1__session" },
          targetCardName ? "已读取人物卡资料" : "正在识别人物卡"),
      ),
    );
    const hero = h("section", { className: "dsht-opening-page__hero" },
      h("span", { className: "dsht-opening-page__hero-kicker" },
        "进入故事之前"),
      h("h1", null, targetCardName
        ? targetCardName
        : "正在读取这张人物卡"),
      h("p", null, targetCardName
        ? "人物、世界与叙事仍由原人物卡承担。这里只补充会影响这一局开始方式的少量信息。"
        : "确认人物卡、兼容玩法与本局开局内容后，再进入原卡故事。"),
      h("span", { className: "dsht-opening-page__hero-meta" },
        "原卡剧情",
      ),
    );

    let body;
    if (!sessionState) {
      body = h("section", { className: "dsht-pc-stage1__loading", role: "status" },
        h("p", null, localError || "正在恢复开局进度…"),
        localError
          ? h("button", {
              type: "button",
              disabled,
              onClick: () => perform(() => controller.initialize({ gameId, gameModeState: data })),
            }, "重试")
          : null,
        hostError ? h("p", { role: "alert" }, String(hostError)) : null,
      );
    } else {
      const session = sessionState.openingSession;
      const selectedProfile = session.profileRef;
      const cardName = session.targetCard?.name || "当前人物卡";
      let profilePanel;

      if (!selectedProfile) {
        profilePanel = session.eligibleProfiles.length === 1
          ? h("section", {
              className: "dsht-pc-stage1__profile-picker",
              "aria-label": "准备当前人物卡",
            },
              h("h2", null, cardName),
              h("p", null, "已识别人物卡与可用玩法，正在准备本局开局内容。"),
            )
          : h("section", {
              className: "dsht-pc-stage1__profile-picker",
              "aria-label": "选择开局方案",
            },
              h("h2", null, "为「" + cardName + "」选择开局方案"),
              h("p", null, "不同方案会影响本局可用的程序能力；人物和世界书仍来自原卡。"),
              h("div", { className: "dsht-pc-stage1__profile-list" },
                session.eligibleProfiles.map(candidate => h("button", {
                  key: candidate.id + "@" + candidate.version,
                  type: "button",
                  disabled,
                  onClick: () => perform(() => controller.selectProfile(candidate)),
                },
                  h("strong", null, openingProfileLabel(candidate)),
                  h("span", null, "沿用原卡人物、世界书与叙事，接入本方案的程序规则。"),
                )),
              ),
            );
      } else if (!renderDraftWorkspace) {
        profilePanel = h("section", {
          className: "dsht-pc-stage1__selected-profile",
          "aria-label": "当前人物卡",
        },
          h("span", {
            className: "dsht-pc-stage1__card-mark",
            "aria-hidden": "true",
          }, openingCardInitial(cardName)),
          h("div", null,
            h("h2", null, cardName),
            h("p", null, "已识别人物卡。本局继续使用原卡开场、人物设定与世界书。"),
            h("small", null, openingProfileLabel(selectedProfile)),
            !sessionState.draft
              && !renderDraftWorkspace
              ? h("button", {
                  type: "button",
                  disabled,
                  onClick: () => perform(async () => {
                    const draftId = createEmptyDraftId(draftIdFactory);
                    return controller.saveDraft({ draft: { draftId } });
                  }),
                }, "创建空白草稿")
              : null,
          ),
        );
      } else {
        profilePanel = null;
      }

      const workspace = selectedProfile
        ? (DraftWorkspace
            ? h(DraftWorkspace, {
                React,
                gameId,
                state: sessionState,
                selectedProfile,
                draft: sessionState.draft,
                busy: disabled,
                worldSources: typeof resolveWorldSources === "function"
                  ? resolveWorldSources({
                      targetCard: session.targetCard,
                      eligibleProfiles: session.eligibleProfiles,
                    })
                  : [],
                draftIdFactory,
                readMaterialCatalog: () => controller.listMaterials(),
                readMaterialSource: sourceId =>
                  controller.readMaterialSource(sourceId),
                saveDraft: draft => perform(() => controller.saveDraft({ draft })),
                startInitialization: () => perform(async () => {
                  await controller.startInitialization();
                  return undefined;
                }),
              })
            : h("section", {
                className: "dsht-pc-stage1__workspace",
                "aria-label": "开局内容工作区",
              },
                h("h2", null, "开局内容"),
                h("div", { className: "dsht-pc-stage1__workspace-empty" },
                  sessionState.draft
                    ? "空白草稿已保存。内容编辑模块可在此工作区中逐步接入。"
                    : "选择开局方案并创建空白草稿后，可在此继续组织本局内容。",
                ),
              ))
        : null;

      body = h("div", { className: "dsht-pc-stage1__body" },
        profilePanel,
        workspace,
        localError ? h("p", { role: "alert" }, localError) : null,
      );
    }

    return h("main", {
      className: "dsht-opening-page dsht-pc-stage1",
      "data-game-id": gameId,
      "data-opening-session-id": openingSessionId || "",
      "aria-busy": disabled ? "true" : "false",
    },
      topbar,
      hero,
      body,
      paused && typeof resume === "function"
        ? h("button", { type: "button", onClick: resume }, "恢复开局页面")
        : null,
    );
  }

  const disposeStyle = installOpeningWorkspaceStyles();
  try {
    const dispose = tavernUi.registerGameModeView({
      name: gameModeName,
      ...(presentation === undefined ? {} : { presentation }),
      lobby: props => h(Stage1Lobby, props),
      render: props => h(Stage1Page, props),
    });
    const disposeView = typeof dispose === "function" ? dispose : () => {};
    return () => {
      disposeView();
      disposeStyle();
    };
  } catch (error) {
    disposeStyle();
    throw error;
  }
}
