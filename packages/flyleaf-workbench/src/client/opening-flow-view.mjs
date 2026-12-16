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

const FLOW_STYLE_ID = "flyleaf-opening-flow-style";

const FLOW_STYLES = `
.flyleaf-flow {
  --flow-bg-0: #07101f;
  --flow-bg-1: #121b31;
  --flow-surface: rgba(13, 27, 48, .68);
  --flow-surface-strong: rgba(17, 34, 59, .86);
  --flow-surface-opaque: #101b2f;
  --flow-surface-muted: rgba(255, 255, 255, .05);
  --flow-field: rgba(6, 16, 31, .62);
  --flow-hover: rgba(255, 255, 255, .08);
  --flow-ink: #f4f8ff;
  --flow-ink-soft: #d1dbeb;
  --flow-muted: #aab7ca;
  --flow-faint: #8d9bb3;
  --flow-line: rgba(196, 220, 255, .14);
  --flow-line-strong: rgba(196, 220, 255, .29);
  --flow-accent: #7ab8ff;
  --flow-accent-2: #a58cff;
  --flow-accent-strong: #5e9dec;
  --flow-accent-soft: rgba(122, 184, 255, .14);
  --flow-on-accent: #04111f;
  --flow-focus-ring: rgba(122, 184, 255, .42);
  --flow-green: #63d6b0;
  --flow-green-soft: rgba(99, 214, 176, .12);
  --flow-danger: #ff8993;
  --flow-danger-soft: rgba(255, 137, 147, .11);
  --flow-warning: #e7b56f;
  --flow-warning-soft: rgba(231, 181, 111, .11);
  --flow-glass-border: rgba(255, 255, 255, .16);
  --flow-glass-highlight: rgba(255, 255, 255, .08);
  --flow-shadow: 0 20px 60px rgba(1, 8, 20, .34), inset 0 1px 0 var(--flow-glass-highlight);
  --flow-blob-a: #2f7cff;
  --flow-blob-b: #32d6c0;
  --flow-blob-c: #a46cff;
  --flow-blob-d: #ffb862;
  --flow-vignette: rgba(1, 6, 16, .64);
  position: fixed;
  inset: 0;
  z-index: 10050;
  overflow: auto;
  box-sizing: border-box;
  color: var(--flow-ink);
  background: linear-gradient(155deg, var(--flow-bg-0), var(--flow-bg-1));
  color-scheme: dark;
  font-family: Inter, "Noto Sans SC", "Microsoft YaHei", sans-serif;
}
.flyleaf-flow::after {
  content: "";
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: radial-gradient(ellipse 120% 90% at 50% 48%, transparent 52%, var(--flow-vignette) 100%);
}
.flyleaf-flow[data-theme="mist"] {
  --flow-bg-0: #e8f2f8;
  --flow-bg-1: #fbf7fb;
  --flow-surface: rgba(255, 255, 255, .6);
  --flow-surface-strong: rgba(255, 255, 255, .86);
  --flow-surface-opaque: #f5f9fd;
  --flow-surface-muted: rgba(255, 255, 255, .34);
  --flow-field: rgba(255, 255, 255, .66);
  --flow-hover: rgba(255, 255, 255, .72);
  --flow-ink: #0f1b2a;
  --flow-ink-soft: #35475d;
  --flow-muted: #526579;
  --flow-faint: #5b6d7f;
  --flow-line: rgba(33, 76, 117, .15);
  --flow-line-strong: rgba(33, 76, 117, .3);
  --flow-accent: #3569c4;
  --flow-accent-2: #7a5dcc;
  --flow-accent-strong: #204f9f;
  --flow-accent-soft: rgba(53, 105, 196, .12);
  --flow-on-accent: #ffffff;
  --flow-focus-ring: rgba(53, 105, 196, .34);
  --flow-green: #247b60;
  --flow-green-soft: rgba(36, 123, 96, .11);
  --flow-danger: #c34755;
  --flow-danger-soft: rgba(195, 71, 85, .1);
  --flow-warning: #94621d;
  --flow-warning-soft: rgba(148, 98, 29, .1);
  --flow-glass-border: rgba(255, 255, 255, .72);
  --flow-glass-highlight: rgba(255, 255, 255, .78);
  --flow-shadow: 0 18px 50px rgba(61, 92, 125, .16), inset 0 1px 0 var(--flow-glass-highlight);
  --flow-blob-a: #62c4e6;
  --flow-blob-b: #9e8cf7;
  --flow-blob-c: #f6a9c4;
  --flow-blob-d: #ffd17a;
  --flow-vignette: rgba(238, 246, 252, .12);
  color-scheme: light;
}
.flyleaf-flow *, .flyleaf-flow *::before, .flyleaf-flow *::after { box-sizing: border-box; }
.flyleaf-flow button, .flyleaf-flow input, .flyleaf-flow textarea { font: inherit; }
.flyleaf-flow button { cursor: pointer; }
.flyleaf-flow button:focus-visible, .flyleaf-flow input:focus-visible,
.flyleaf-flow textarea:focus-visible, .flyleaf-flow summary:focus-visible {
  outline: 3px solid var(--flow-focus-ring);
  outline-offset: 3px;
}
.flyleaf-flow [hidden], .flyleaf-flow [aria-hidden="true"][data-hide="true"] { display: none !important; }
.flyleaf-flow__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.flyleaf-flow__aurora {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}
.flyleaf-flow__aurora span {
  position: absolute;
  width: min(54vw, 760px);
  aspect-ratio: 1;
  border-radius: 50%;
  filter: blur(72px);
  opacity: .22;
  animation: flyleaf-flow-aurora 26s cubic-bezier(.22,1,.36,1) infinite alternate;
  will-change: transform;
}
.flyleaf-flow__aurora span:nth-child(1) {
  top: -20%;
  left: -12%;
  background: var(--flow-blob-a);
  animation-delay: -8s;
}
.flyleaf-flow__aurora span:nth-child(2) {
  top: -10%;
  right: -14%;
  background: var(--flow-blob-b);
  animation-delay: -17s;
}
.flyleaf-flow__aurora span:nth-child(3) {
  bottom: -24%;
  left: 14%;
  background: var(--flow-blob-c);
  animation-delay: -12s;
}
.flyleaf-flow__aurora span:nth-child(4) {
  right: 2%;
  bottom: -28%;
  width: min(36vw, 500px);
  background: var(--flow-blob-d);
  opacity: .14;
  animation-delay: -21s;
}
@keyframes flyleaf-flow-aurora {
  0% { transform: translate3d(0, 0, 0) scale(.94); }
  50% { transform: translate3d(4vw, -4vh, 0) scale(1.08); }
  100% { transform: translate3d(-4vw, 5vh, 0) scale(1); }
}
.flyleaf-flow__grain {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  opacity: .16;
  mix-blend-mode: soft-light;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.86' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.62'/%3E%3C/svg%3E");
}
.flyleaf-flow__shell {
  position: relative;
  z-index: 2;
  width: min(1220px, 100%);
  min-height: 100%;
  margin: 0 auto;
  padding: 14px clamp(16px, 3vw, 36px) 40px;
}
.flyleaf-flow__topline {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  row-gap: 8px;
  column-gap: 14px;
  padding: 8px 12px;
  border: 1px solid var(--flow-glass-border);
  border-radius: 16px;
  background: var(--flow-surface);
  box-shadow: var(--flow-shadow);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
}
.flyleaf-flow__identity { display: flex; align-items: center; min-width: 0; gap: 12px; }
.flyleaf-flow__monogram {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  flex: none;
  border: 1px solid var(--flow-line-strong);
  border-radius: 50%;
  color: var(--flow-accent);
  background: var(--flow-surface-muted);
  font: 600 16px/1 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__identity strong {
  display: block;
  overflow: hidden;
  font-size: 13px;
  letter-spacing: .06em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-flow__identity small {
  display: block;
  margin-top: 3px;
  color: var(--flow-muted);
  font-size: 11.5px;
}
.flyleaf-flow__top-actions { display: flex; align-items: center; justify-content: end; gap: 10px; }
.flyleaf-flow__quiet-button {
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid var(--flow-line);
  border-radius: 999px;
  color: var(--flow-ink-soft);
  background: var(--flow-surface-muted);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.flyleaf-flow__quiet-button:hover { border-color: var(--flow-line-strong); background: var(--flow-hover); }
.flyleaf-flow__theme-toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.flyleaf-flow__theme-icon {
  color: var(--flow-accent);
  font-size: 15px;
  line-height: 1;
}
.flyleaf-flow__theme-label { white-space: nowrap; }
.flyleaf-flow__rail {
  display: flex;
  grid-column: 1 / -1;
  grid-row: 2;
  align-items: center;
  justify-content: start;
  gap: 8px;
  min-width: 0;
  padding-top: 7px;
  border-top: 1px solid var(--flow-line);
  overflow-x: auto;
  scrollbar-color: var(--flow-line-strong) transparent;
  scrollbar-width: thin;
}
.flyleaf-flow__rail::-webkit-scrollbar { height: 4px; }
.flyleaf-flow__rail::-webkit-scrollbar-track { background: transparent; }
.flyleaf-flow__rail::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: var(--flow-line-strong);
}
.flyleaf-flow__rail-group {
  display: flex;
  align-items: center;
  gap: 4px;
  padding-left: 9px;
  border-left: 1px solid var(--flow-line);
}
.flyleaf-flow__rail-group:first-child {
  padding-left: 0;
  border-left: 0;
}
.flyleaf-flow__rail-phase {
  margin-right: 3px;
  color: var(--flow-faint);
  font-size: 9px;
  font-weight: 650;
  letter-spacing: .08em;
  white-space: nowrap;
  text-transform: uppercase;
}
.flyleaf-flow__rail-step {
  position: relative;
  min-height: 44px;
  min-width: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 0;
  border: 0;
  color: var(--flow-faint);
  background: transparent;
  font-size: 12px;
  white-space: nowrap;
}
.flyleaf-flow__rail-step + .flyleaf-flow__rail-step::before {
  content: "";
  width: 26px;
  height: 1px;
  margin: 0 9px;
  background: var(--flow-line);
}
.flyleaf-flow__rail-number {
  height: 24px;
  min-width: 24px;
  display: grid;
  place-items: center;
  padding: 0 7px;
  border: 1px solid var(--flow-line);
  border-radius: 999px;
  background: var(--flow-surface-muted);
  font: 650 11px/1 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__rail-step[data-state="done"] { color: var(--flow-green); }
.flyleaf-flow__rail-step[data-state="done"] .flyleaf-flow__rail-number {
  border-color: color-mix(in srgb, var(--flow-green) 38%, transparent);
  background: var(--flow-green-soft);
}
.flyleaf-flow__rail-step[data-state="current"] { color: var(--flow-accent); font-weight: 750; }
.flyleaf-flow__rail-step[data-state="current"] .flyleaf-flow__rail-number {
  border-color: var(--flow-accent);
  color: var(--flow-on-accent);
  background: linear-gradient(135deg, var(--flow-accent), var(--flow-accent-2));
}
.flyleaf-flow__rail-step:disabled { cursor: default; opacity: .52; }
.flyleaf-flow__rail-step:not(:disabled):hover { color: var(--flow-ink); }
.flyleaf-flow__main { padding-top: clamp(16px, 2.6vw, 28px); }
.flyleaf-flow__stage { animation: flyleaf-flow-enter .22s ease both; }
@keyframes flyleaf-flow-enter {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
.flyleaf-runtime {
  overflow: hidden;
  --runtime-paper: rgba(16, 24, 34, .88);
  --runtime-paper-strong: rgba(20, 29, 40, .96);
  --runtime-paper-soft: rgba(255, 255, 255, .045);
  --runtime-ink: #eef3f0;
  --runtime-ink-soft: #c9d4cf;
  --runtime-muted: #96a69f;
  --runtime-line: rgba(223, 235, 228, .14);
  --runtime-line-strong: rgba(223, 235, 228, .26);
  --runtime-gold: #c9aa72;
  --runtime-gold-soft: rgba(201, 170, 114, .12);
  background: #081015;
  color-scheme: dark;
}
.flyleaf-runtime::after {
  background: linear-gradient(180deg, rgba(3, 7, 10, .08), transparent 24%, transparent 78%, rgba(2, 6, 8, .46) 100%);
}
.flyleaf-runtime__backdrop {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(ellipse 72% 66% at 50% 0%, rgba(78, 116, 119, .16), transparent 68%),
    linear-gradient(155deg, #121d21 0%, #0b1318 56%, #070c10 100%);
}
.flyleaf-runtime__backdrop::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  opacity: .34;
  background:
    repeating-linear-gradient(94deg, transparent 0 88px, rgba(255, 255, 255, .018) 90px 91px),
    linear-gradient(150deg, transparent 0 55%, rgba(238, 218, 177, .04) 55.2% 55.5%, transparent 55.7%);
}
.flyleaf-runtime__backdrop::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 2;
  background: radial-gradient(ellipse 112% 92% at 50% 46%, transparent 42%, rgba(2, 6, 8, .62) 100%);
}
.flyleaf-runtime__stage-art {
  position: absolute;
  inset: 0;
  z-index: 1;
  opacity: 0;
  transition: opacity 240ms ease;
  background:
    radial-gradient(ellipse 52% 58% at 50% 26%, rgba(238, 199, 122, .2), transparent 62%),
    radial-gradient(ellipse 42% 50% at 18% 34%, rgba(70, 133, 141, .2), transparent 72%),
    radial-gradient(ellipse 38% 46% at 84% 28%, rgba(185, 106, 94, .13), transparent 74%),
    linear-gradient(160deg, #162327 0%, #0d171b 46%, #070c0f 100%);
}
.flyleaf-runtime__stage-art::before {
  content: "";
  position: absolute;
  inset: 0;
  background:
    linear-gradient(112deg, transparent 0 32%, rgba(255, 232, 188, .055) 32.2% 32.7%, transparent 33%),
    repeating-linear-gradient(92deg, transparent 0 100px, rgba(255, 255, 255, .022) 102px 103px);
}
.flyleaf-runtime__stage-art::after {
  content: "";
  position: absolute;
  inset: 44% -14% -24% -14%;
  border-radius: 50% 50% 0 0;
  background:
    radial-gradient(ellipse at 50% 0, rgba(226, 194, 135, .18), transparent 56%),
    repeating-radial-gradient(ellipse at 50% 0, transparent 0 24px, rgba(233, 214, 177, .035) 25px 26px);
  transform: perspective(900px) rotateX(65deg);
  transform-origin: center top;
}
.flyleaf-runtime[data-runtime-view-mode="stage"] .flyleaf-runtime__stage-art {
  opacity: 1;
}
.flyleaf-runtime__shell {
  position: relative;
  z-index: 2;
  height: 100%;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
}
.flyleaf-runtime__topbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  min-height: 64px;
  padding: 10px clamp(16px, 2.8vw, 32px);
  border-bottom: 1px solid rgba(255, 255, 255, .09);
  background: linear-gradient(180deg, rgba(6, 11, 14, .8), rgba(6, 11, 14, .34));
  backdrop-filter: blur(18px) saturate(120%);
  -webkit-backdrop-filter: blur(18px) saturate(120%);
}
.flyleaf-runtime__brand {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}
.flyleaf-runtime__sigil {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  flex: none;
  border: 1px solid color-mix(in srgb, var(--runtime-gold) 54%, transparent);
  border-radius: 50%;
  color: var(--runtime-gold);
  background: var(--runtime-gold-soft);
  font: 600 14px/1 Georgia, serif;
}
.flyleaf-runtime__brand strong {
  display: block;
  overflow: hidden;
  color: var(--runtime-ink);
  font: 650 12.5px/1.35 Inter, "Noto Sans SC", sans-serif;
  letter-spacing: .1em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-runtime__brand small {
  display: block;
  margin-top: 3px;
  color: var(--runtime-muted);
  font-size: 10px;
  letter-spacing: .08em;
}
.flyleaf-runtime__toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.flyleaf-runtime__mode-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--runtime-line);
  border-radius: 10px;
  background: rgba(255, 255, 255, .03);
}
.flyleaf-runtime__mode-button {
  min-height: 44px;
  padding: 0 11px;
  border: 0;
  border-radius: 7px;
  color: var(--runtime-muted);
  background: transparent;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.flyleaf-runtime__mode-button:hover {
  color: var(--runtime-ink);
}
.flyleaf-runtime__mode-button[aria-pressed="true"] {
  color: #ecd9b2;
  background: var(--runtime-gold-soft);
  box-shadow: inset 0 0 0 1px rgba(201, 170, 114, .34);
}
.flyleaf-runtime__tool,
.flyleaf-runtime__quiet {
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--runtime-line);
  border-radius: 9px;
  color: var(--runtime-ink-soft);
  background: rgba(255, 255, 255, .035);
  font-size: 11.5px;
  white-space: nowrap;
}
.flyleaf-runtime__tool:hover,
.flyleaf-runtime__quiet:hover {
  border-color: var(--runtime-line-strong);
  color: var(--runtime-ink);
  background: rgba(255, 255, 255, .07);
}
.flyleaf-runtime__tool[aria-expanded="true"] {
  border-color: rgba(201, 170, 114, .42);
  color: #f1e5c9;
  background: var(--runtime-gold-soft);
}
.flyleaf-runtime__workspace {
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  padding: 16px clamp(14px, 2.8vw, 30px) 20px;
  transition: grid-template-columns 180ms ease;
}
.flyleaf-runtime__workspace[data-console-open="true"] {
  grid-template-columns: minmax(0, 1fr) minmax(340px, 380px);
}
.flyleaf-runtime__main {
  min-width: 0;
  min-height: 0;
  display: flex;
}
.flyleaf-runtime__page {
  width: 100%;
  max-width: 940px;
  min-width: 0;
  min-height: 0;
  margin: 0 auto;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  overflow: hidden;
  border: 1px solid rgba(214, 195, 158, .18);
  border-radius: 16px;
  background:
    linear-gradient(180deg, rgba(23, 32, 36, .96), rgba(13, 21, 26, .97));
  box-shadow: 0 24px 72px rgba(0, 0, 0, .32), inset 0 1px 0 rgba(255, 255, 255, .055);
  transition: background 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
}
.flyleaf-runtime[data-runtime-view-mode="stage"] .flyleaf-runtime__page {
  border-color: rgba(255, 255, 255, .17);
  background:
    linear-gradient(180deg, rgba(15, 24, 27, .78), rgba(7, 13, 17, .9));
  box-shadow: 0 30px 90px rgba(0, 0, 0, .46), inset 0 1px 0 rgba(255, 255, 255, .08);
  backdrop-filter: blur(22px) saturate(112%);
  -webkit-backdrop-filter: blur(22px) saturate(112%);
}
.flyleaf-runtime__page-head {
  padding: 20px clamp(18px, 3.2vw, 34px) 0;
  border-bottom: 1px solid var(--runtime-line);
  background: linear-gradient(180deg, rgba(255, 255, 255, .035), transparent);
}
.flyleaf-runtime__page-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
}
.flyleaf-runtime__page-title {
  min-width: 0;
}
.flyleaf-runtime__page-kicker {
  display: block;
  color: var(--runtime-gold);
  font-size: 9.5px;
  font-weight: 750;
  letter-spacing: .2em;
  text-transform: uppercase;
}
.flyleaf-runtime__page-title h1 {
  margin: 7px 0 6px;
  color: #fff7e7;
  font: 560 clamp(24px, 2.5vw, 34px)/1.18 "Noto Serif SC", "Songti SC", Georgia, serif;
  letter-spacing: -.015em;
}
.flyleaf-runtime__page-situation {
  max-width: 68ch;
  margin: 0;
  color: rgba(230, 238, 233, .72);
  font-size: 12.5px;
  line-height: 1.65;
}
.flyleaf-runtime__page-state {
  flex: none;
  padding-top: 4px;
  color: var(--runtime-muted);
  font-size: 10px;
  letter-spacing: .08em;
  white-space: nowrap;
}
.flyleaf-runtime__meta {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0;
  margin: 16px 0 0;
  padding: 12px 0 14px;
  border-top: 1px solid var(--runtime-line);
}
.flyleaf-runtime__meta-item {
  min-width: 0;
  padding: 0 14px;
  border-left: 1px solid var(--runtime-line);
}
.flyleaf-runtime__meta-item:first-child {
  padding-left: 0;
  border-left: 0;
}
.flyleaf-runtime__meta-item dt {
  margin: 0 0 3px;
  color: var(--runtime-muted);
  font-size: 9px;
  letter-spacing: .14em;
  text-transform: uppercase;
}
.flyleaf-runtime__meta-item dd {
  margin: 0;
  overflow: hidden;
  color: var(--runtime-ink-soft);
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-runtime__reading {
  min-height: 0;
  overflow: auto;
  padding: 0 clamp(16px, 3.4vw, 38px) 24px;
  scrollbar-color: rgba(201, 170, 114, .32) transparent;
  scrollbar-width: thin;
}
.flyleaf-runtime__story {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
}
.flyleaf-runtime__floor {
  position: relative;
  padding: 22px 0 24px 20px;
  border-bottom: 1px solid var(--runtime-line);
}
.flyleaf-runtime__floor:last-child { border-bottom: 0; }
.flyleaf-runtime__floor::before {
  content: "";
  position: absolute;
  top: 28px;
  bottom: 0;
  left: 0;
  width: 1px;
  background: linear-gradient(180deg, var(--runtime-gold), transparent);
  opacity: .46;
}
.flyleaf-runtime__floor::after {
  content: "";
  position: absolute;
  top: 23px;
  left: -3.5px;
  width: 7px;
  height: 7px;
  border: 1px solid var(--runtime-gold);
  border-radius: 50%;
  background: #121c21;
}
.flyleaf-runtime__floor-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--runtime-muted);
  font-size: 10px;
  letter-spacing: .08em;
  text-transform: uppercase;
}
.flyleaf-runtime__floor-meta strong {
  color: var(--runtime-gold);
  font-weight: 700;
}
.flyleaf-runtime__floor-action {
  margin: 10px 0 0;
  padding: 9px 12px;
  border-left: 2px solid rgba(201, 170, 114, .38);
  border-radius: 0 8px 8px 0;
  color: var(--runtime-ink-soft);
  background: rgba(255, 255, 255, .03);
  font-size: 11.5px;
  line-height: 1.6;
}
.flyleaf-runtime__floor-copy {
  margin: 13px 0 0;
  color: #eae6dc;
  font: 400 15px/1.95 "Noto Serif SC", "Songti SC", Georgia, serif;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__changes {
  margin-top: 12px;
  color: var(--runtime-muted);
  font-size: 10.5px;
}
.flyleaf-runtime__changes summary {
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}
.flyleaf-runtime__changes div {
  padding: 8px 10px;
  border: 1px dashed var(--runtime-line);
  color: var(--runtime-ink-soft);
  line-height: 1.6;
}
.flyleaf-runtime__composer {
  padding: 14px clamp(16px, 3.4vw, 38px) 15px;
  border-top: 1px solid var(--runtime-line);
  background: rgba(8, 13, 17, .74);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}
.flyleaf-runtime__composer-inner {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
}
.flyleaf-runtime__composer-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 9px;
  align-items: end;
}
.flyleaf-runtime__input {
  width: 100%;
  min-height: 74px;
  max-height: 180px;
  resize: vertical;
  padding: 12px 13px;
  border: 1px solid var(--runtime-line);
  border-radius: 10px;
  color: var(--runtime-ink);
  background: rgba(4, 8, 10, .4);
  line-height: 1.6;
}
.flyleaf-runtime__input::placeholder { color: #7e8c87; }
.flyleaf-runtime__submit {
  min-width: 112px;
  min-height: 48px;
  padding: 0 16px;
  border: 1px solid color-mix(in srgb, var(--runtime-gold) 52%, transparent);
  border-radius: 10px;
  color: #17130c;
  background: linear-gradient(135deg, #d3b67e, #b99357);
  font-weight: 750;
}
.flyleaf-runtime__submit:disabled {
  cursor: wait;
  opacity: .52;
}
.flyleaf-runtime__composer-foot {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 8px 1px 0;
  color: var(--runtime-muted);
  font-size: 9.5px;
}
.flyleaf-runtime__error {
  margin: 0 16px 12px;
  padding: 10px 12px;
  border: 1px solid rgba(255, 137, 147, .32);
  border-radius: 9px;
  color: #ffc3c8;
  background: rgba(255, 137, 147, .08);
  font-size: 11px;
  line-height: 1.55;
}
.flyleaf-runtime__composer .flyleaf-runtime__error {
  margin: 10px 0 0;
}
.flyleaf-runtime__loading {
  position: relative;
  z-index: 2;
  height: 100%;
  display: grid;
  place-items: center;
  padding: 30px;
  text-align: center;
}
.flyleaf-runtime__loading strong {
  display: block;
  color: #f0eadc;
  font: 560 24px/1.4 "Noto Serif SC", "Songti SC", Georgia, serif;
}
.flyleaf-runtime__loading p {
  max-width: 480px;
  margin: 8px auto 0;
  color: var(--runtime-muted);
  line-height: 1.65;
}
.flyleaf-runtime__console-scrim {
  display: none;
}
.flyleaf-runtime__console {
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  overflow: hidden;
  border: 1px solid rgba(214, 195, 158, .2);
  border-radius: 14px;
  background:
    linear-gradient(180deg, rgba(28, 37, 40, .97), rgba(13, 21, 26, .98));
  box-shadow: 0 22px 60px rgba(0, 0, 0, .32), inset 0 1px 0 rgba(255, 255, 255, .05);
}
.flyleaf-runtime__console-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 16px 14px;
  border-bottom: 1px solid var(--runtime-line);
  background: linear-gradient(180deg, rgba(255, 255, 255, .035), transparent);
}
.flyleaf-runtime__console-kicker {
  display: block;
  color: var(--runtime-gold);
  font-size: 9px;
  font-weight: 750;
  letter-spacing: .18em;
}
.flyleaf-runtime__console-head h2 {
  margin: 4px 0 0;
  color: #f2ebdc;
  font: 560 18px/1.3 "Noto Serif SC", "Songti SC", Georgia, serif;
}
.flyleaf-runtime__console-sub {
  margin: 4px 0 0;
  color: var(--runtime-muted);
  font-size: 10.5px;
  line-height: 1.45;
}
.flyleaf-runtime__panel-close {
  width: 44px;
  height: 44px;
  flex: none;
  border: 1px solid var(--runtime-line);
  border-radius: 50%;
  color: var(--runtime-ink-soft);
  background: transparent;
  font-size: 18px;
  line-height: 1;
}
.flyleaf-runtime__panel-close:hover {
  border-color: var(--runtime-line-strong);
  color: var(--runtime-ink);
  background: rgba(255, 255, 255, .05);
}
.flyleaf-runtime__console-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
  padding: 8px;
  border-bottom: 1px solid var(--runtime-line);
}
.flyleaf-runtime__console-tab {
  min-height: 44px;
  padding: 0 4px;
  border: 0;
  border-radius: 8px;
  color: var(--runtime-muted);
  background: transparent;
  font-size: 11px;
  font-weight: 600;
}
.flyleaf-runtime__console-tab:hover {
  color: var(--runtime-ink);
  background: rgba(255, 255, 255, .045);
}
.flyleaf-runtime__console-tab[aria-pressed="true"] {
  color: #f0e2c5;
  background: var(--runtime-gold-soft);
  box-shadow: inset 0 0 0 1px rgba(201, 170, 114, .32);
}
.flyleaf-runtime__console-body {
  min-height: 0;
  overflow: auto;
  padding: 0 16px 18px;
  scrollbar-color: rgba(201, 170, 114, .28) transparent;
  scrollbar-width: thin;
}
.flyleaf-runtime__console-section {
  padding: 15px 0;
  border-bottom: 1px solid var(--runtime-line);
}
.flyleaf-runtime__console-section:last-child {
  border-bottom: 0;
}
.flyleaf-runtime__console-title {
  margin: 0 0 10px;
  color: var(--runtime-ink);
  font-size: 11px;
  font-weight: 650;
  letter-spacing: .08em;
}
.flyleaf-runtime__fact-list {
  display: grid;
  gap: 8px;
  margin: 0;
}
.flyleaf-runtime__fact-list > div {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 10px;
  align-items: start;
}
.flyleaf-runtime__fact-list dt {
  color: var(--runtime-muted);
  font-size: 10.5px;
  line-height: 1.5;
}
.flyleaf-runtime__fact-list dd {
  min-width: 0;
  margin: 0;
  color: var(--runtime-ink-soft);
  font-size: 11.5px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__fact-list--variables dt {
  color: #aebcba;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
}
.flyleaf-runtime__tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.flyleaf-runtime__tag-list span {
  padding: 5px 8px;
  border: 1px solid var(--runtime-line);
  border-radius: 7px;
  color: var(--runtime-ink-soft);
  background: rgba(255, 255, 255, .035);
  font-size: 10.5px;
  line-height: 1.3;
}
.flyleaf-runtime__console-copy {
  margin: 0;
  color: var(--runtime-muted);
  font-size: 11px;
  line-height: 1.7;
}
.flyleaf-runtime__console-note {
  margin: 10px 0 0;
  padding: 9px 10px;
  border-left: 2px solid rgba(201, 170, 114, .4);
  color: var(--runtime-ink-soft);
  background: rgba(255, 255, 255, .03);
  font-size: 10.5px;
  line-height: 1.65;
}
@media (max-width: 960px) {
  .flyleaf-runtime__workspace[data-console-open="true"] {
    grid-template-columns: minmax(0, 1fr);
  }
  .flyleaf-runtime__console-scrim {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 19;
    padding: 0;
    border: 0;
    background: rgba(2, 6, 8, .62);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    cursor: default;
  }
  .flyleaf-runtime__console {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 20;
    width: min(420px, 100%);
    border-radius: 0;
    box-shadow: -24px 0 60px rgba(0, 0, 0, .36);
  }
}
@media (max-width: 860px) {
  .flyleaf-runtime { overflow: auto; }
  .flyleaf-runtime__shell { min-height: 100%; height: auto; }
  .flyleaf-runtime__topbar {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    padding: 10px 12px;
  }
  .flyleaf-runtime__toolbar { justify-content: flex-start; }
  .flyleaf-runtime__workspace { padding: 8px 8px 12px; }
  .flyleaf-runtime__page {
    min-height: calc(100dvh - 152px);
    border-radius: 11px;
  }
  .flyleaf-runtime__page-head { padding: 16px 14px 0; }
  .flyleaf-runtime__page-title-row {
    flex-direction: column;
    gap: 6px;
  }
  .flyleaf-runtime__page-title h1 { font-size: 24px; }
  .flyleaf-runtime__meta {
    grid-template-columns: 1fr 1fr;
    gap: 10px 12px;
  }
  .flyleaf-runtime__meta-item {
    padding: 0;
    border-left: 0;
  }
  .flyleaf-runtime__reading { padding: 0 14px 18px; }
  .flyleaf-runtime__floor { padding: 18px 0 20px 14px; }
  .flyleaf-runtime__floor-copy { font-size: 14px; line-height: 1.85; }
  .flyleaf-runtime__composer { padding: 12px 12px 14px; }
  .flyleaf-runtime__composer-row { grid-template-columns: 1fr; }
  .flyleaf-runtime__submit { width: 100%; }
  .flyleaf-runtime__composer-foot { display: none; }
  .flyleaf-runtime__console { width: 100%; }
  .flyleaf-runtime__fact-list > div {
    grid-template-columns: 80px minmax(0, 1fr);
  }
}
@media (prefers-reduced-motion: reduce) {
  .flyleaf-flow__stage { animation: none; }
  .flyleaf-runtime__stage-art,
  .flyleaf-runtime__page,
  .flyleaf-runtime__workspace { transition: none; }
}
.flyleaf-flow__hero { max-width: 880px; margin-bottom: clamp(18px, 2.8vw, 28px); }
.flyleaf-flow__kicker {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--flow-accent);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .18em;
  text-transform: uppercase;
}
.flyleaf-flow__kicker::before { content: ""; width: 28px; height: 1px; background: currentColor; }
.flyleaf-flow__hero h1 {
  max-width: 880px;
  margin: 10px 0 8px;
  font: 680 clamp(30px, 3.3vw, 40px)/1.16 Inter, "Noto Sans SC", "Microsoft YaHei", sans-serif;
  letter-spacing: -.028em;
}
.flyleaf-flow__hero p {
  max-width: 760px;
  margin: 0;
  color: var(--flow-muted);
  font-size: 14px;
  line-height: 1.7;
}
.flyleaf-flow__hero-note {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin-top: 12px;
  color: var(--flow-faint);
  font-size: 12.5px;
}
.flyleaf-flow__hero-note span + span::before {
  content: "·";
  margin-right: 18px;
  color: var(--flow-line-strong);
}
.flyleaf-flow__section-head {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 14px;
}
.flyleaf-flow__section-head h2 {
  margin: 4px 0 0;
  font: 650 22px/1.3 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__section-head p { max-width: 580px; margin: 0; color: var(--flow-muted); font-size: 13px; line-height: 1.7; }
.flyleaf-flow__eyebrow { color: var(--flow-green); font-size: 11px; font-weight: 800; letter-spacing: .16em; }
.flyleaf-flow__mode-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.flyleaf-flow__mode-card {
  position: relative;
  min-height: 184px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 20px;
  overflow: hidden;
  text-align: left;
  border: 1px solid var(--flow-glass-border);
  border-radius: 16px;
  color: var(--flow-ink);
  background: var(--flow-surface);
  box-shadow: var(--flow-shadow);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  transition: transform .18s ease, border-color .18s ease, background .18s ease;
}
.flyleaf-flow__mode-card:hover:not(:disabled) {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--flow-accent) 45%, var(--flow-glass-border));
}
.flyleaf-flow__mode-card[data-selected="true"] {
  border-color: color-mix(in srgb, var(--flow-accent) 58%, var(--flow-glass-border));
  background: linear-gradient(145deg, var(--flow-accent-soft), var(--flow-surface-strong));
}
.flyleaf-flow__mode-card:disabled { cursor: not-allowed; opacity: .58; }
.flyleaf-flow__mode-index {
  color: var(--flow-accent);
  font: 650 13px/1 Inter, "Noto Sans SC", sans-serif;
  letter-spacing: .12em;
}
.flyleaf-flow__mode-card h3 {
  margin: 8px 0 0;
  font: 650 19px/1.3 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__mode-card p { margin: 0; color: var(--flow-muted); font-size: 13px; line-height: 1.7; }
.flyleaf-flow__mode-card footer {
  width: 100%;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: auto;
  padding-top: 16px;
  border-top: 1px solid var(--flow-line);
  color: var(--flow-faint);
  font-size: 11px;
}
.flyleaf-flow__mode-badge { color: var(--flow-green); font-weight: 750; }
.flyleaf-flow__mode-card.is-recommended { background: var(--flow-surface-strong); }
.flyleaf-flow__mode-card.is-recommended::after {
  content: "推荐";
  position: absolute;
  top: 18px;
  right: 18px;
  padding: 5px 8px;
  border: 1px solid color-mix(in srgb, var(--flow-green) 35%, transparent);
  border-radius: 999px;
  color: var(--flow-green);
  background: var(--flow-green-soft);
  font-size: 11px;
}
.flyleaf-flow__notice {
  padding: 13px 15px;
  border-left: 3px solid var(--flow-accent);
  color: var(--flow-ink-soft);
  background: var(--flow-accent-soft);
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.65;
}
.flyleaf-flow__stage-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(280px, .68fr);
  gap: clamp(16px, 2.4vw, 24px);
  align-items: start;
}
.flyleaf-flow__column { display: grid; gap: 18px; min-width: 0; }
.flyleaf-flow__aside { position: sticky; top: 16px; display: grid; gap: 14px; }
.flyleaf-flow__card {
  border: 1px solid var(--flow-glass-border);
  border-radius: 16px;
  background: var(--flow-surface);
  box-shadow: var(--flow-shadow);
  backdrop-filter: blur(24px) saturate(150%);
  -webkit-backdrop-filter: blur(24px) saturate(150%);
  overflow: hidden;
}
.flyleaf-flow__card-body { padding: 20px; }
.flyleaf-flow__card-header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--flow-line);
}
.flyleaf-flow__card-header > div { min-width: 0; }
.flyleaf-flow__card-header > div:first-child { flex: 1 1 auto; }
.flyleaf-flow__card-header h3 { margin: 0; font: 650 17px/1.35 Inter, "Noto Sans SC", sans-serif; }
.flyleaf-flow__card-header p { margin: 4px 0 0; color: var(--flow-muted); font-size: 12px; line-height: 1.55; }
.flyleaf-flow__card-meta {
  flex: none;
  max-width: min(46%, 520px);
  overflow: hidden;
  padding: 5px 8px;
  border: 1px solid var(--flow-line);
  border-radius: 999px;
  color: var(--flow-muted);
  background: var(--flow-surface-muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-flow__section-group { display: grid; gap: 14px; min-width: 0; }
.flyleaf-flow__section-group-head h2 {
  margin: 0;
  font: 650 18px/1.35 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__section-group-head p {
  margin: 4px 0 0;
  color: var(--flow-muted);
  font-size: 12px;
  line-height: 1.6;
}
.flyleaf-flow__section-card[data-expanded="true"] {
  border-color: color-mix(in srgb, var(--flow-accent) 30%, var(--flow-glass-border));
}
.flyleaf-flow__section-toggle {
  width: 100%;
  min-height: 78px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) minmax(220px, auto);
  gap: 14px;
  align-items: center;
  padding: 15px 20px;
  border: 0;
  color: var(--flow-ink);
  background: transparent;
  text-align: left;
  transition: background .15s ease;
}
.flyleaf-flow__section-toggle:hover { background: var(--flow-hover); }
.flyleaf-flow__section-index {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  flex: none;
  border: 1px solid var(--flow-line-strong);
  border-radius: 50%;
  color: var(--flow-accent);
  background: var(--flow-surface-muted);
  font: 700 11px/1 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__section-heading {
  min-width: 0;
  display: grid;
  gap: 4px;
}
.flyleaf-flow__section-heading strong {
  font: 650 15px/1.4 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__section-heading small {
  color: var(--flow-muted);
  font-size: 11.5px;
  line-height: 1.55;
}
.flyleaf-flow__section-meta {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 7px 10px;
  align-items: center;
}
.flyleaf-flow__section-summary {
  min-width: 0;
  overflow: hidden;
  color: var(--flow-muted);
  font-size: 12px;
  line-height: 1.5;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-flow__section-status {
  justify-self: end;
  padding: 4px 8px;
  border: 1px solid var(--flow-line);
  border-radius: 999px;
  color: var(--flow-muted);
  background: var(--flow-surface-muted);
  font-size: 10.5px;
  font-weight: 700;
}
.flyleaf-flow__section-status[data-status="ready"] {
  border-color: color-mix(in srgb, var(--flow-green) 35%, transparent);
  color: var(--flow-green);
  background: var(--flow-green-soft);
}
.flyleaf-flow__section-status[data-status="needs-input"] {
  border-color: color-mix(in srgb, var(--flow-accent) 38%, transparent);
  color: var(--flow-accent);
  background: var(--flow-accent-soft);
}
.flyleaf-flow__section-chevron {
  grid-column: 2;
  grid-row: 1 / span 2;
  color: var(--flow-faint);
  font-size: 15px;
}
.flyleaf-flow__section-body { border-top: 1px solid var(--flow-line); }
.flyleaf-flow__target-card {
  display: grid;
  gap: 10px;
}
.flyleaf-flow__target-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px 18px;
  padding-top: 10px;
  border-top: 1px solid var(--flow-line);
  color: var(--flow-muted);
  font-size: 12px;
}
.flyleaf-flow__target-row:first-child { padding-top: 0; border-top: 0; }
.flyleaf-flow__target-row strong { color: var(--flow-ink-soft); font-weight: 700; }
.flyleaf-flow__target-row code {
  max-width: 100%;
  overflow-wrap: anywhere;
  color: var(--flow-accent);
  font: 10px/1.5 "JetBrains Mono", "SFMono-Regular", ui-monospace, monospace;
}
.flyleaf-flow__module-grid { display: grid; gap: 14px; }
.flyleaf-flow__module-card[data-module-enabled="false"] {
  opacity: .82;
}
.flyleaf-flow__module-card[data-module-enabled="true"] {
  border-color: color-mix(in srgb, var(--flow-accent) 28%, var(--flow-glass-border));
}
.flyleaf-flow__module-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
}
.flyleaf-flow__module-toggle {
  width: 100%;
  min-height: 72px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 13px;
  align-items: center;
  padding: 14px 18px;
  border: 0;
  color: var(--flow-ink);
  background: transparent;
  text-align: left;
}
.flyleaf-flow__module-toggle:hover { background: var(--flow-hover); }
.flyleaf-flow__module-toggle strong { display: block; font-size: 14px; }
.flyleaf-flow__module-toggle small {
  display: block;
  margin-top: 4px;
  color: var(--flow-muted);
  font-size: 11px;
  line-height: 1.55;
}
.flyleaf-flow__module-marker {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: 1px solid var(--flow-line-strong);
  border-radius: 9px;
  color: var(--flow-accent);
  background: var(--flow-surface-muted);
  font-size: 11px;
  font-weight: 800;
}
.flyleaf-flow__module-actions {
  display: flex;
  align-items: center;
  gap: 9px;
}
.flyleaf-flow__module-actions .flyleaf-flow__section-chevron {
  grid-column: auto;
  grid-row: auto;
}
.flyleaf-flow__module-switch {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0 16px;
  color: var(--flow-muted);
  font-size: 11px;
}
.flyleaf-flow__module-switch input {
  width: 17px;
  height: 17px;
  accent-color: var(--flow-accent);
}
.flyleaf-flow__module-body {
  padding: 18px;
  border-top: 1px solid var(--flow-line);
}
.flyleaf-flow__module-field-list { display: grid; gap: 14px; }
.flyleaf-flow__module-field {
  display: grid;
  gap: 7px;
}
.flyleaf-flow__module-field-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.flyleaf-flow__module-field-head strong { font-size: 12.5px; }
.flyleaf-flow__module-field-head small {
  color: var(--flow-faint);
  font-size: 10px;
}
.flyleaf-flow__module-field code {
  color: var(--flow-faint);
  font: 10px/1.5 "JetBrains Mono", "SFMono-Regular", ui-monospace, monospace;
  overflow-wrap: anywhere;
}
.flyleaf-flow__module-field.is-wide { grid-column: 1 / -1; }
.flyleaf-flow__module-empty {
  margin: 0;
  color: var(--flow-muted);
  font-size: 12px;
  line-height: 1.7;
}
.flyleaf-flow__module-unsupported {
  display: grid;
  gap: 8px;
  padding: 13px 14px;
  border: 1px dashed var(--flow-line-strong);
  border-radius: 11px;
  color: var(--flow-muted);
  background: var(--flow-surface-muted);
  font-size: 11.5px;
  line-height: 1.65;
}
.flyleaf-flow__module-unsupported strong { color: var(--flow-warning); }
.flyleaf-flow__module-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  color: var(--flow-faint);
  font-size: 11px;
}
.flyleaf-flow__module-summary span {
  padding: 4px 7px;
  border: 1px solid var(--flow-line);
  border-radius: 999px;
  background: var(--flow-surface-muted);
}
.flyleaf-flow__module-required {
  color: var(--flow-accent);
  font-size: 10px;
  font-weight: 700;
}
.flyleaf-flow__inline-action--full {
  width: 100%;
  margin-top: 12px;
  justify-self: stretch;
}
.flyleaf-flow__bento {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-auto-rows: minmax(118px, auto);
  gap: 12px;
}
.flyleaf-flow__bento-card {
  padding: 16px;
  border: 1px solid var(--flow-glass-border);
  border-radius: 13px;
  background: var(--flow-surface-muted);
  box-shadow: inset 0 1px 0 var(--flow-glass-highlight);
}
.flyleaf-flow__bento-card.is-hero {
  grid-column: span 2;
  grid-row: span 2;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  color: var(--flow-on-accent);
  border-color: rgba(255, 255, 255, .15);
  background: linear-gradient(145deg, var(--flow-accent), var(--flow-accent-2));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .35), 0 18px 42px rgba(17, 63, 129, .22);
}
.flyleaf-flow__bento-card.is-hero h3 {
  margin: 8px 0 0;
  font: 650 clamp(23px, 2.4vw, 30px)/1.2 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__bento-card.is-wide { grid-column: span 2; }
.flyleaf-flow__bento-card.is-full { grid-column: 1 / -1; }
.flyleaf-flow__bento-card h4 { margin: 0; font-size: 14px; }
.flyleaf-flow__bento-card p { margin: 6px 0 0; color: var(--flow-muted); font-size: 12px; line-height: 1.6; }
.flyleaf-flow__bento-card.is-hero p { color: color-mix(in srgb, var(--flow-on-accent) 72%, transparent); }
.flyleaf-flow__bento-label { font-size: 11px; font-weight: 800; letter-spacing: .13em; text-transform: uppercase; }
.flyleaf-flow__bento-score { color: var(--flow-accent); font: 700 22px/1 Inter, "Noto Sans SC", sans-serif; }
.flyleaf-flow__bento-card.is-hero .flyleaf-flow__bento-score { color: color-mix(in srgb, var(--flow-on-accent) 78%, transparent); }
.flyleaf-flow__tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.flyleaf-flow__tag {
  padding: 5px 8px;
  border: 1px solid var(--flow-line);
  border-radius: 999px;
  color: var(--flow-muted);
  background: var(--flow-surface-muted);
  font-size: 11px;
}
.flyleaf-flow__evidence { display: grid; gap: 8px; margin: 12px 0 0; padding: 0; list-style: none; }
.flyleaf-flow__evidence li { color: var(--flow-muted); font-size: 12px; line-height: 1.65; }
.flyleaf-flow__evidence strong { color: var(--flow-ink-soft); font-weight: 700; }
.flyleaf-flow__source-list { display: grid; gap: 0; }
.flyleaf-flow__source {
  min-height: 44px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  padding: 13px 0;
  border-top: 1px solid var(--flow-line);
  cursor: pointer;
  border-radius: 9px;
}
.flyleaf-flow__source:hover { background: var(--flow-hover); }
.flyleaf-flow__source:first-child { border-top: 0; }
.flyleaf-flow__source input { width: 17px; height: 17px; accent-color: var(--flow-accent); }
.flyleaf-flow__source strong { display: block; font-size: 13px; }
.flyleaf-flow__source small { display: block; margin-top: 4px; color: var(--flow-muted); font-size: 11px; }
.flyleaf-flow__source em { color: var(--flow-green); font-size: 11px; font-style: normal; }
.flyleaf-flow__opening-tools {
  display: grid;
  grid-template-columns: minmax(220px, 320px) minmax(0, 1fr);
  gap: 10px;
  align-items: center;
}
.flyleaf-flow__opening-search {
  width: 100%;
  min-height: 44px;
  padding: 0 13px;
  border: 1px solid var(--flow-line-strong);
  border-radius: 11px;
  color: var(--flow-ink);
  background: var(--flow-field);
}
.flyleaf-flow__opening-search::placeholder { color: var(--flow-faint); }
.flyleaf-flow__opening-filters { display: flex; flex-wrap: wrap; gap: 7px; }
.flyleaf-flow__opening-filter {
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--flow-line);
  border-radius: 999px;
  color: var(--flow-muted);
  background: var(--flow-surface-muted);
  font-size: 11px;
}
.flyleaf-flow__opening-filter[aria-pressed="true"] {
  border-color: color-mix(in srgb, var(--flow-accent) 55%, var(--flow-line));
  color: var(--flow-ink);
  background: var(--flow-accent-soft);
}
.flyleaf-flow__opening-count {
  margin: 10px 0 0;
  color: var(--flow-faint);
  font-size: 11px;
}
.flyleaf-flow__opening-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(290px, .92fr);
  gap: 12px;
  align-items: stretch;
  margin-top: 12px;
}
.flyleaf-flow__opening-list {
  height: min(560px, 56vh);
  overflow: auto;
  border: 1px solid var(--flow-line);
  border-radius: 14px;
  background: rgba(255, 255, 255, .022);
  scrollbar-color: color-mix(in srgb, var(--flow-accent) 40%, transparent) transparent;
}
.flyleaf-flow__opening-row {
  width: 100%;
  min-height: 82px;
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr);
  gap: 11px;
  align-items: start;
  padding: 12px;
  border: 0;
  border-top: 1px solid var(--flow-line);
  color: var(--flow-ink);
  background: transparent;
  text-align: left;
}
.flyleaf-flow__opening-row:first-child { border-top: 0; }
.flyleaf-flow__opening-row:hover { background: var(--flow-hover); }
.flyleaf-flow__opening-row[data-selected="true"] {
  background:
    linear-gradient(90deg, var(--flow-accent-soft), transparent 78%),
    rgba(255, 255, 255, .018);
  box-shadow: inset 2px 0 0 var(--flow-accent);
}
.flyleaf-flow__opening-impact {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border: 1px solid var(--flow-line-strong);
  border-radius: 9px;
  color: var(--flow-muted);
  background: var(--flow-surface-muted);
  font-family: Georgia, serif;
  font-size: 16px;
  font-weight: 700;
}
.flyleaf-flow__opening-impact[data-impact="A"] { color: var(--flow-green); border-color: color-mix(in srgb, var(--flow-green) 45%, var(--flow-line)); }
.flyleaf-flow__opening-impact[data-impact="B"] { color: var(--flow-accent); border-color: color-mix(in srgb, var(--flow-accent) 46%, var(--flow-line)); }
.flyleaf-flow__opening-impact[data-impact="C"] { color: var(--flow-warning); border-color: color-mix(in srgb, var(--flow-warning) 52%, var(--flow-line)); }
.flyleaf-flow__opening-impact[data-impact="D"] { color: var(--flow-danger); border-color: color-mix(in srgb, var(--flow-danger) 50%, var(--flow-line)); }
.flyleaf-flow__opening-copy { min-width: 0; }
.flyleaf-flow__opening-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  color: var(--flow-faint);
  font-size: 10px;
}
.flyleaf-flow__opening-meta em { color: var(--flow-green); font-style: normal; }
.flyleaf-flow__opening-meta em[data-review="true"] { color: var(--flow-warning); }
.flyleaf-flow__opening-copy strong {
  display: block;
  margin-top: 5px;
  overflow: hidden;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-flow__opening-copy p {
  display: -webkit-box;
  overflow: hidden;
  margin: 4px 0 0;
  color: var(--flow-muted);
  font-size: 11px;
  line-height: 1.58;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.flyleaf-flow__opening-facts { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
.flyleaf-flow__opening-fact {
  padding: 3px 7px;
  border: 1px solid var(--flow-line);
  border-radius: 999px;
  color: var(--flow-faint);
  background: var(--flow-surface-muted);
  font-size: 10px;
}
.flyleaf-flow__opening-detail {
  position: sticky;
  top: 0;
  height: min(560px, 56vh);
  min-height: 0;
  overflow: auto;
  padding: 16px;
  border: 1px solid var(--flow-line);
  border-radius: 14px;
  background:
    radial-gradient(circle at 100% 0%, var(--flow-green-soft), transparent 40%),
    rgba(255, 255, 255, .025);
}
.flyleaf-flow__opening-detail h4 { margin: 0; font-size: 15px; line-height: 1.4; }
.flyleaf-flow__opening-detail > p {
  margin: 7px 0 0;
  color: var(--flow-muted);
  font-size: 11px;
  line-height: 1.68;
}
.flyleaf-flow__opening-badges { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.flyleaf-flow__opening-badge {
  padding: 4px 8px;
  border: 1px solid var(--flow-line);
  border-radius: 999px;
  color: var(--flow-muted);
  background: var(--flow-surface-muted);
  font-size: 10px;
}
.flyleaf-flow__opening-badge[data-tone="review"] { color: var(--flow-warning); border-color: color-mix(in srgb, var(--flow-warning) 42%, var(--flow-line)); }
.flyleaf-flow__opening-badge[data-tone="blocked"] { color: var(--flow-danger); border-color: color-mix(in srgb, var(--flow-danger) 42%, var(--flow-line)); }
.flyleaf-flow__opening-detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  margin: 13px 0 0;
}
.flyleaf-flow__opening-detail-grid div {
  min-width: 0;
  padding: 8px 9px;
  border: 1px solid var(--flow-line);
  border-radius: 9px;
  background: var(--flow-surface-muted);
}
.flyleaf-flow__opening-detail-grid dt { color: var(--flow-faint); font-size: 9px; }
.flyleaf-flow__opening-detail-grid dd { margin: 3px 0 0; overflow-wrap: anywhere; font-size: 11px; line-height: 1.5; }
.flyleaf-flow__opening-subhead {
  margin: 14px 0 7px;
  color: var(--flow-green);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .14em;
}
.flyleaf-flow__opening-issues { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.flyleaf-flow__opening-issues li {
  padding: 7px 8px;
  border-radius: 8px;
  color: var(--flow-muted);
  background: var(--flow-surface-muted);
  font-size: 10px;
  line-height: 1.5;
}
.flyleaf-flow__opening-issues li[data-severity="warning"] { color: var(--flow-warning); }
.flyleaf-flow__opening-issues li[data-severity="blocking-review"] { color: var(--flow-danger); }
.flyleaf-flow__opening-refs { display: grid; gap: 5px; margin: 0; padding: 0; list-style: none; }
.flyleaf-flow__opening-refs li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  padding: 7px 8px;
  border: 1px solid var(--flow-line);
  border-radius: 8px;
  color: var(--flow-muted);
  font-size: 10px;
}
.flyleaf-flow__opening-refs small { color: var(--flow-faint); }
.flyleaf-flow__opening-note {
  margin-top: 13px !important;
  padding-top: 10px;
  border-top: 1px solid var(--flow-line);
  color: var(--flow-faint) !important;
  font-size: 10px !important;
}
.flyleaf-flow__details { border-top: 1px solid var(--flow-line); }
.flyleaf-flow__details summary {
  min-height: 44px;
  padding: 14px 22px;
  color: var(--flow-ink-soft);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  list-style: none;
}
.flyleaf-flow__details summary:hover { background: var(--flow-hover); }
.flyleaf-flow__details summary::-webkit-details-marker { display: none; }
.flyleaf-flow__details summary::after { content: "＋"; float: right; color: var(--flow-faint); }
.flyleaf-flow__details[open] summary::after { content: "－"; }
.flyleaf-flow__details-body { padding: 0 22px 20px; }
.flyleaf-flow__slot-list { display: grid; gap: 0; }
.flyleaf-flow__slot {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  padding: 11px 0;
  border-top: 1px solid var(--flow-line);
}
.flyleaf-flow__slot strong { font-size: 12px; }
.flyleaf-flow__slot p { margin: 4px 0 0; color: var(--flow-muted); font-size: 11px; line-height: 1.55; }
.flyleaf-flow__status {
  align-self: start;
  padding: 4px 7px;
  border-radius: 999px;
  color: var(--flow-muted);
  background: var(--flow-surface-muted);
  font-size: 11px;
}
.flyleaf-flow__status[data-status="ready"] { color: var(--flow-green); background: var(--flow-green-soft); }
.flyleaf-flow__status[data-status="needs-choice"] { color: var(--flow-accent); background: var(--flow-accent-soft); }
.flyleaf-flow__status[data-status="ambiguous"] { color: var(--flow-accent); background: var(--flow-accent-soft); }
.flyleaf-flow__status[data-status="missing"] { color: var(--flow-warning); background: var(--flow-warning-soft); }
.flyleaf-flow__status[data-status="unsupported"] { color: var(--flow-faint); background: var(--flow-surface-muted); }
.flyleaf-flow__local-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 9px;
}
.flyleaf-flow__local-stat {
  min-width: 0;
  padding: 13px;
  border: 1px solid var(--flow-line);
  border-radius: 11px;
  background: var(--flow-surface-muted);
}
.flyleaf-flow__local-stat strong {
  display: block;
  color: var(--flow-ink);
  font: 700 22px/1.1 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__local-stat span {
  display: block;
  margin-top: 5px;
  color: var(--flow-muted);
  font-size: 11px;
}
.flyleaf-flow__local-stat[data-local-stat="ready"] strong { color: var(--flow-green); }
.flyleaf-flow__local-stat[data-local-stat="ambiguous"] strong,
.flyleaf-flow__local-stat[data-local-stat="ai"] strong { color: var(--flow-accent); }
.flyleaf-flow__local-stat[data-local-stat="unsupported"] strong { color: var(--flow-faint); }
.flyleaf-flow__local-summary,
.flyleaf-flow__local-gap {
  margin: 12px 0 0;
  color: var(--flow-muted);
  font-size: 12px;
  line-height: 1.65;
}
.flyleaf-flow__local-gap { color: var(--flow-warning); }
.flyleaf-flow__local-gap.is-ready { color: var(--flow-green); }
.flyleaf-flow__local-details { margin: 14px -20px -20px; }
.flyleaf-flow__local-fields { display: grid; gap: 9px; }
.flyleaf-flow__local-field {
  padding: 12px;
  border: 1px solid var(--flow-line);
  border-radius: 11px;
  background: var(--flow-surface-muted);
}
.flyleaf-flow__local-field-head {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 12px;
}
.flyleaf-flow__local-field-title { min-width: 0; display: grid; gap: 3px; }
.flyleaf-flow__local-field-title strong { font-size: 12.5px; }
.flyleaf-flow__local-field-title small {
  overflow: hidden;
  color: var(--flow-faint);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-flow__local-candidates,
.flyleaf-flow__local-evidence {
  margin: 8px 0 0;
  color: var(--flow-muted);
  font-size: 11.5px;
  line-height: 1.6;
}
.flyleaf-flow__local-evidence {
  color: var(--flow-faint);
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.flyleaf-flow__local-evidence span { color: var(--flow-green); }
.flyleaf-flow__local-candidate-panel {
  display: grid;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--flow-line);
  border-radius: 10px;
  background: color-mix(in srgb, var(--flow-green-soft) 62%, transparent);
}
.flyleaf-flow__local-candidate-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: var(--flow-green);
  font-size: 11px;
}
.flyleaf-flow__local-candidate-head span {
  color: var(--flow-muted);
  font-weight: 500;
}
.flyleaf-flow__local-candidate-options { display: grid; gap: 6px; }
.flyleaf-flow__local-candidate-option {
  min-height: 44px;
  display: grid;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--flow-line);
  border-radius: 9px;
  color: var(--flow-ink-soft);
  background: var(--flow-surface-muted);
  text-align: left;
}
.flyleaf-flow__local-candidate-option:hover {
  border-color: color-mix(in srgb, var(--flow-green) 42%, var(--flow-line));
  background: var(--flow-hover);
}
.flyleaf-flow__local-candidate-option[data-selected="true"] {
  border-color: color-mix(in srgb, var(--flow-green) 55%, var(--flow-line));
  background: var(--flow-green-soft);
}
.flyleaf-flow__local-candidate-option span {
  overflow-wrap: anywhere;
  font-size: 11.5px;
  line-height: 1.55;
}
.flyleaf-flow__local-candidate-option small {
  color: var(--flow-faint);
  font-size: 10px;
}
.flyleaf-flow__local-candidate-empty,
.flyleaf-flow__local-candidate-evidence {
  margin: 0;
  color: var(--flow-muted);
  font-size: 11px;
  line-height: 1.55;
}
.flyleaf-flow__local-candidate-evidence {
  color: var(--flow-faint);
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.flyleaf-flow__summary-list { display: grid; margin: 0; }
.flyleaf-flow__summary-list div {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  padding: 9px 0;
  border-top: 1px solid var(--flow-line);
  font-size: 12px;
}
.flyleaf-flow__summary-list dt { color: var(--flow-muted); }
.flyleaf-flow__summary-list dd { margin: 0; text-align: right; }
.flyleaf-flow__aside-title { margin: 0; font: 650 16px/1.4 Inter, "Noto Sans SC", sans-serif; }
.flyleaf-flow__aside-copy { margin: 8px 0 0; color: var(--flow-muted); font-size: 12px; line-height: 1.7; }
.flyleaf-flow__diagnostics { display: grid; gap: 8px; margin: 12px 0 0; padding: 0; list-style: none; }
.flyleaf-flow__diagnostic {
  padding: 9px 10px;
  border-left: 2px solid var(--flow-line-strong);
  color: var(--flow-muted);
  background: var(--flow-surface-muted);
  border-radius: 8px;
  font-size: 11px;
  line-height: 1.6;
}
.flyleaf-flow__diagnostic[data-level="warning"] { border-color: var(--flow-accent); }
.flyleaf-flow__live {
  position: relative;
  padding: clamp(20px, 2.8vw, 28px);
  overflow: hidden;
  color: var(--flow-ink);
  border: 1px solid color-mix(in srgb, var(--flow-accent) 32%, var(--flow-glass-border));
  border-radius: 16px;
  background:
    linear-gradient(135deg, var(--flow-accent-soft), transparent 58%),
    var(--flow-surface-strong);
  box-shadow: var(--flow-shadow);
  backdrop-filter: blur(24px) saturate(150%);
  -webkit-backdrop-filter: blur(24px) saturate(150%);
}
.flyleaf-flow__live::after {
  content: "LIVE STARTING PACKAGE";
  position: absolute;
  right: 20px;
  top: 18px;
  color: var(--flow-faint);
  font-size: 10px;
  letter-spacing: .18em;
}
.flyleaf-flow__live p {
  max-width: 800px;
  margin: 0;
  font: 520 clamp(18px, 2.1vw, 23px)/1.55 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__live strong { color: var(--flow-accent); font-weight: 760; }
.flyleaf-flow__form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.flyleaf-flow__field { display: grid; gap: 8px; align-content: start; }
.flyleaf-flow__field.is-wide { grid-column: 1 / -1; }
.flyleaf-flow__field-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.flyleaf-flow__field label { font-size: 13px; font-weight: 700; }
.flyleaf-flow__requirement { color: var(--flow-faint); font-size: 11px; }
.flyleaf-flow__requirement.is-required { color: var(--flow-accent); }
.flyleaf-flow__input, .flyleaf-flow__textarea {
  width: 100%;
  border: 1px solid var(--flow-glass-border);
  border-radius: 12px;
  color: var(--flow-ink);
  background: var(--flow-field);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  transition: border-color .15s ease, background .15s ease;
}
.flyleaf-flow__input { min-height: 44px; padding: 0 12px; }
.flyleaf-flow__textarea { min-height: 104px; padding: 12px; resize: vertical; line-height: 1.65; }
.flyleaf-flow__input:hover, .flyleaf-flow__textarea:hover { border-color: var(--flow-line-strong); }
.flyleaf-flow__hint { margin: 0; color: var(--flow-faint); font-size: 11px; line-height: 1.6; }
.flyleaf-flow__candidate {
  margin: 0;
  padding: 8px 10px;
  border-left: 2px solid color-mix(in srgb, var(--flow-green) 48%, transparent);
  border-radius: 0 8px 8px 0;
  color: var(--flow-muted);
  background: var(--flow-green-soft);
  font-size: 11px;
  line-height: 1.6;
}
.flyleaf-flow__candidate strong { color: var(--flow-green); }
.flyleaf-flow__opening-mode-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.flyleaf-flow__opening-mode {
  min-height: 112px;
  display: grid;
  gap: 8px;
  align-content: start;
  padding: 15px;
  border: 1px solid var(--flow-glass-border);
  border-radius: 13px;
  color: var(--flow-ink);
  background: var(--flow-surface-muted);
  text-align: left;
}
.flyleaf-flow__opening-mode:hover:not(:disabled) {
  border-color: var(--flow-line-strong);
  background: var(--flow-hover);
}
.flyleaf-flow__opening-mode[data-selected="true"] {
  border-color: color-mix(in srgb, var(--flow-accent) 54%, var(--flow-glass-border));
  background: linear-gradient(145deg, var(--flow-accent-soft), var(--flow-surface-strong));
}
.flyleaf-flow__opening-mode:disabled { opacity: .48; cursor: not-allowed; }
.flyleaf-flow__opening-mode strong { font-size: 13px; }
.flyleaf-flow__opening-mode span {
  color: var(--flow-muted);
  font-size: 11.5px;
  line-height: 1.55;
}
.flyleaf-flow__opening-sources {
  display: grid;
  gap: 8px;
  margin-bottom: 16px;
}
.flyleaf-flow__opening-source {
  min-height: 58px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 11px;
  align-items: center;
  padding: 11px 12px;
  border: 1px solid var(--flow-line);
  border-radius: 11px;
  background: var(--flow-surface-muted);
  cursor: pointer;
}
.flyleaf-flow__opening-source[data-selected="true"] {
  border-color: color-mix(in srgb, var(--flow-accent) 42%, var(--flow-line));
  background: var(--flow-accent-soft);
}
.flyleaf-flow__opening-source input {
  width: 17px;
  height: 17px;
  accent-color: var(--flow-accent);
}
.flyleaf-flow__opening-source strong {
  display: block;
  font-size: 12.5px;
}
.flyleaf-flow__opening-source small {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: var(--flow-muted);
  font-size: 11px;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-flow__opening-source .flyleaf-flow__opening-local {
  color: var(--flow-green);
  font-size: 10.5px;
}
.flyleaf-flow__opening-source em {
  color: var(--flow-faint);
  font-size: 10px;
  font-style: normal;
}
.flyleaf-flow__opening-preview {
  min-height: 240px;
  padding: 20px;
  overflow: auto;
  border: 1px solid var(--flow-glass-border);
  border-radius: 13px;
  color: var(--flow-ink-soft);
  background: var(--flow-field);
  font: 400 14px/1.9 "Noto Serif SC", "Songti SC", serif;
  white-space: pre-wrap;
}
.flyleaf-flow__opening-editor { min-height: 300px; }
.flyleaf-flow__relationships { display: grid; gap: 9px; }
.flyleaf-flow__relationship { display: grid; grid-template-columns: minmax(120px, .72fr) minmax(0, 1.4fr) auto; gap: 9px; }
.flyleaf-flow__relationship-gaps {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px solid var(--flow-line);
  border-radius: 12px;
  background: var(--flow-surface-muted);
}
.flyleaf-flow__relationship-gaps p {
  flex-basis: 100%;
  margin: 0;
  color: var(--flow-muted);
  font-size: 12px;
  line-height: 1.6;
}
.flyleaf-flow__remove {
  min-width: 44px;
  min-height: 44px;
  border: 1px solid var(--flow-line);
  border-radius: 10px;
  color: var(--flow-muted);
  background: transparent;
}
.flyleaf-flow__inline-action {
  justify-self: start;
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid color-mix(in srgb, var(--flow-accent) 42%, transparent);
  border-radius: 10px;
  color: var(--flow-accent);
  background: var(--flow-accent-soft);
  font-size: 12px;
}
.flyleaf-flow__progress { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 12px; }
.flyleaf-flow__progress span { height: 5px; border-radius: 999px; background: var(--flow-surface-muted); }
.flyleaf-flow__progress span.is-ready { background: var(--flow-green); }
.flyleaf-flow__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; margin-top: 22px; }
.flyleaf-flow__primary, .flyleaf-flow__secondary {
  min-height: 44px;
  padding: 0 18px;
  border-radius: 11px;
  font-size: 13px;
  font-weight: 750;
}
.flyleaf-flow__primary {
  border: 1px solid var(--flow-accent);
  color: var(--flow-on-accent);
  background: linear-gradient(135deg, var(--flow-accent), var(--flow-accent-2));
  box-shadow: 0 8px 24px color-mix(in srgb, var(--flow-accent) 24%, transparent);
}
.flyleaf-flow__primary:hover:not(:disabled) { background: var(--flow-accent-strong); }
.flyleaf-flow__secondary {
  border: 1px solid var(--flow-line-strong);
  color: var(--flow-ink-soft);
  background: var(--flow-surface-muted);
}
.flyleaf-flow__secondary:hover:not(:disabled) { background: var(--flow-hover); }
.flyleaf-flow__primary:disabled, .flyleaf-flow__secondary:disabled { cursor: not-allowed; opacity: .48; }
.flyleaf-flow__error, .flyleaf-flow__save-notice {
  margin: 0;
  padding: 12px 14px;
  font-size: 12px;
  line-height: 1.65;
}
.flyleaf-flow__error { border-left: 3px solid var(--flow-danger); color: var(--flow-danger); background: var(--flow-danger-soft); }
.flyleaf-flow__save-notice { border-left: 3px solid var(--flow-green); color: var(--flow-green); background: var(--flow-green-soft); }
.flyleaf-flow__warning { border-left-color: var(--flow-warning); color: var(--flow-warning); background: var(--flow-warning-soft); }
.flyleaf-flow__loading {
  min-height: 480px;
  display: grid;
  place-items: center;
  text-align: center;
}
.flyleaf-flow__loading strong { display: block; font: 650 24px/1.35 Inter, "Noto Sans SC", sans-serif; }
.flyleaf-flow__loading p { max-width: 380px; margin: 10px auto 0; color: var(--flow-muted); font-size: 13px; line-height: 1.7; }
.flyleaf-flow__coming {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 15px 18px;
  border: 1px dashed var(--flow-line-strong);
  color: var(--flow-muted);
  font-size: 12px;
}
.flyleaf-flow__ai-budget {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 3px 16px;
  align-items: baseline;
  margin: 14px 0 0;
  padding: 12px 13px;
  border: 1px solid color-mix(in srgb, var(--flow-accent) 26%, transparent);
  background: color-mix(in srgb, var(--flow-accent-soft) 72%, transparent);
}
.flyleaf-flow__ai-budget span {
  color: var(--flow-accent);
  font-size: 11px;
  font-weight: 750;
  letter-spacing: .08em;
  text-transform: uppercase;
}
.flyleaf-flow__ai-budget strong {
  color: var(--flow-ink-soft);
  font-size: 12px;
  text-align: right;
}
.flyleaf-flow__ai-budget small {
  grid-column: 1 / -1;
  color: var(--flow-muted);
  font-size: 11px;
  line-height: 1.55;
}
.flyleaf-flow__actions--compact {
  justify-content: flex-start;
  margin-top: 14px;
}
.flyleaf-flow__actions--compact > * { width: auto; }
.flyleaf-flow__ai-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 13px;
  color: var(--flow-faint);
  font-size: 10.5px;
}
.flyleaf-flow__ai-meta span {
  padding: 4px 7px;
  border: 1px solid var(--flow-line);
  background: var(--flow-surface-muted);
}
.flyleaf-flow__ai-candidates {
  display: grid;
  gap: 9px;
  margin-top: 12px;
}
.flyleaf-flow__ai-candidate {
  display: grid;
  gap: 7px;
  padding: 12px;
  border: 1px solid var(--flow-line);
  background: color-mix(in srgb, var(--flow-surface-muted) 76%, transparent);
}
.flyleaf-flow__ai-candidate > header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 10px;
}
.flyleaf-flow__ai-candidate > header > div {
  min-width: 0;
  display: grid;
  gap: 2px;
}
.flyleaf-flow__ai-candidate strong {
  color: var(--flow-ink-soft);
  font-size: 11.5px;
}
.flyleaf-flow__ai-candidate small {
  color: var(--flow-muted);
  font-size: 10.5px;
  line-height: 1.55;
}
.flyleaf-flow__ai-candidate p {
  margin: 0;
  color: var(--flow-ink);
  font-size: 12px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.flyleaf-flow__ai-candidate footer {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
.flyleaf-flow__ai-candidate footer .flyleaf-flow__inline-action { min-height: 38px; }
.flyleaf-flow__ai-evidence {
  display: grid;
  gap: 4px;
  padding-left: 9px;
  border-left: 2px solid color-mix(in srgb, var(--flow-accent) 48%, transparent);
}
.flyleaf-flow__ai-evidence span {
  color: var(--flow-muted);
  font-size: 10.5px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.flyleaf-flow__review-list {
  display: grid;
  gap: 9px;
}
.flyleaf-flow__review-item {
  display: grid;
  gap: 7px;
  padding: 12px 13px;
  border: 1px solid var(--flow-line);
  background: var(--flow-surface-muted);
}
.flyleaf-flow__review-item[data-review-tone="technical"] {
  border-color: color-mix(in srgb, var(--flow-danger) 42%, transparent);
  background: var(--flow-danger-soft);
}
.flyleaf-flow__review-item[data-review-tone="narrative"] {
  border-color: color-mix(in srgb, var(--flow-warning) 42%, transparent);
  background: var(--flow-warning-soft);
}
.flyleaf-flow__review-item > div {
  min-width: 0;
  display: grid;
  gap: 2px;
}
.flyleaf-flow__review-item strong {
  color: var(--flow-ink-soft);
  font-size: 12px;
}
.flyleaf-flow__review-item small {
  color: var(--flow-faint);
  font-size: 9.5px;
  letter-spacing: .04em;
  overflow-wrap: anywhere;
}
.flyleaf-flow__review-item p {
  margin: 0;
  color: var(--flow-muted);
  font-size: 11.5px;
  line-height: 1.65;
}
.flyleaf-flow__review-item .flyleaf-flow__inline-action {
  justify-self: start;
  min-height: 38px;
}
.flyleaf-flow__review-empty {
  margin: 0;
  color: var(--flow-green);
  font-size: 12px;
  line-height: 1.65;
}
.flyleaf-flow__digest {
  max-width: 100%;
  font-family: "JetBrains Mono", "SFMono-Regular", ui-monospace, monospace;
  font-size: 9.5px !important;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.flyleaf-flow__opening-preview--review {
  max-height: 320px;
  overflow: auto;
}
.flyleaf-flow__handoff-limit {
  display: grid;
  gap: 9px;
  padding: 15px;
  border: 1px solid color-mix(in srgb, var(--flow-warning) 40%, transparent);
  background: var(--flow-warning-soft);
}
.flyleaf-flow__handoff-limit strong {
  color: var(--flow-warning);
  font-size: 13px;
}
.flyleaf-flow__handoff-limit p {
  margin: 0;
  color: var(--flow-muted);
  font-size: 11.5px;
  line-height: 1.7;
}
.flyleaf-flow__handoff-fields {
  display: grid;
  gap: 18px;
  margin-top: 18px;
}
.flyleaf-flow__handoff-fields h4 {
  margin: 0 0 8px;
  color: var(--flow-ink-soft);
  font-size: 11px;
  letter-spacing: .07em;
  text-transform: uppercase;
}
.flyleaf-flow__confirm-layer {
  position: fixed;
  inset: 0;
  z-index: 2;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(18, 16, 13, .46);
  backdrop-filter: blur(4px);
}
.flyleaf-flow__confirm {
  width: min(460px, 100%);
  padding: 26px;
  border: 1px solid var(--flow-glass-border);
  border-radius: 18px;
  color: var(--flow-ink);
  background: var(--flow-surface-strong);
  box-shadow: var(--flow-shadow);
  backdrop-filter: blur(32px) saturate(155%);
  -webkit-backdrop-filter: blur(32px) saturate(155%);
}
.flyleaf-flow__confirm h2 {
  margin: 7px 0 9px;
  font: 650 22px/1.3 Inter, "Noto Sans SC", sans-serif;
}
.flyleaf-flow__confirm p {
  margin: 0;
  color: var(--flow-muted);
  font-size: 13px;
  line-height: 1.75;
}
.flyleaf-flow__confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 22px;
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .flyleaf-flow__topline,
  .flyleaf-flow__mode-card,
  .flyleaf-flow__card,
  .flyleaf-flow__live,
  .flyleaf-flow__confirm {
    background: var(--flow-surface-opaque);
  }
}
@media (max-width: 1080px) {
  .flyleaf-flow__topline { grid-template-columns: 1fr auto; }
  .flyleaf-flow__rail { grid-column: 1 / -1; grid-row: 2; justify-content: start; min-width: 0; padding-top: 12px; overflow-x: auto; }
  .flyleaf-flow__rail::-webkit-scrollbar { height: 4px; }
  .flyleaf-flow__rail::-webkit-scrollbar-track { background: transparent; }
  .flyleaf-flow__rail::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: var(--flow-line-strong);
  }
  .flyleaf-flow__rail-step { flex: none; }
  .flyleaf-flow__stage-layout { grid-template-columns: 1fr; }
  .flyleaf-flow__aside { position: static; }
  .flyleaf-flow__mode-grid { grid-template-columns: 1fr; }
  .flyleaf-flow__mode-card { min-height: 164px; }
  .flyleaf-flow__opening-tools,
  .flyleaf-flow__opening-workspace { grid-template-columns: 1fr; }
  .flyleaf-flow__opening-workspace { align-items: start; }
  .flyleaf-flow__opening-list,
  .flyleaf-flow__opening-detail {
    height: auto;
    max-height: min(430px, 46vh);
  }
  .flyleaf-flow__opening-detail { position: static; }
}
@media (max-width: 720px) {
  .flyleaf-flow__shell { padding: 12px 14px 34px; }
  .flyleaf-flow__topline { gap: 10px; }
  .flyleaf-flow__identity small { display: none; }
  .flyleaf-flow__monogram { width: 36px; height: 36px; }
  .flyleaf-flow__quiet-button { min-height: 44px; padding: 0 12px; font-size: 12px; }
  .flyleaf-flow__theme-label { display: none; }
  .flyleaf-flow__theme-toggle { width: 44px; padding: 0; justify-content: center; }
  .flyleaf-flow__rail-step + .flyleaf-flow__rail-step::before { width: 18px; margin: 0 5px; }
  .flyleaf-flow__hero h1 { font-size: clamp(28px, 8vw, 34px); }
  .flyleaf-flow__hero p { font-size: 14px; }
  .flyleaf-flow__opening-list { max-height: min(430px, 46vh); }
  .flyleaf-flow__opening-detail-grid { grid-template-columns: 1fr; }
  .flyleaf-flow__section-toggle {
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    padding: 14px 16px;
  }
  .flyleaf-flow__section-index { margin-top: 2px; }
  .flyleaf-flow__section-meta {
    grid-column: 2;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: start;
  }
  .flyleaf-flow__section-summary {
    grid-column: 1;
    text-align: left;
    white-space: normal;
  }
  .flyleaf-flow__section-status {
    grid-column: 2;
    justify-self: end;
    white-space: nowrap;
  }
  .flyleaf-flow__section-chevron {
    grid-column: 3;
    grid-row: 1;
  }
  .flyleaf-flow__module-toggle {
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    padding: 13px 15px;
  }
  .flyleaf-flow__module-header { grid-template-columns: minmax(0, 1fr); }
  .flyleaf-flow__module-switch {
    padding: 0 15px 13px;
  }
  .flyleaf-flow__module-actions {
    grid-column: 2;
    justify-content: space-between;
  }
  .flyleaf-flow__module-body { padding: 15px; }
  .flyleaf-flow__bento { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .flyleaf-flow__bento-card.is-hero { grid-column: span 2; }
  .flyleaf-flow__bento-card.is-wide { grid-column: span 2; }
  .flyleaf-flow__local-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .flyleaf-flow__opening-mode-grid { grid-template-columns: 1fr; }
  .flyleaf-flow__opening-mode { min-height: 0; }
  .flyleaf-flow__ai-budget { grid-template-columns: 1fr; }
  .flyleaf-flow__ai-budget strong { text-align: left; }
  .flyleaf-flow__actions--compact { flex-direction: column; }
  .flyleaf-flow__actions--compact > * { width: 100%; }
  .flyleaf-flow__ai-candidate > header { display: grid; }
  .flyleaf-flow__form-grid { grid-template-columns: 1fr; }
  .flyleaf-flow__field.is-wide { grid-column: auto; }
  .flyleaf-flow__relationship { grid-template-columns: 1fr; }
  .flyleaf-flow__remove { min-height: 44px; }
  .flyleaf-flow__actions { flex-direction: column-reverse; }
  .flyleaf-flow__actions > * { width: 100%; }
  .flyleaf-flow__live::after { display: none; }
  .flyleaf-flow__confirm { padding: 22px; }
  .flyleaf-flow__confirm-actions { flex-direction: column-reverse; }
  .flyleaf-flow__confirm-actions > * { width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .flyleaf-flow,
  .flyleaf-flow *,
  .flyleaf-flow *::before,
  .flyleaf-flow *::after {
    scroll-behavior: auto !important;
    animation-duration: .01ms !important;
    animation-delay: 0ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .01ms !important;
  }
  .flyleaf-flow__stage { animation: none; }
  .flyleaf-flow__mode-card:hover:not(:disabled) { transform: none; }
  .flyleaf-flow__aurora span { animation: none; }
  .flyleaf-flow__stage,
  .flyleaf-runtime * { animation: none; transition: none; }
}
.flyleaf-runtime {
  --runtime-rail-width: 438px;
  --runtime-bg: #091114;
  --runtime-bg-soft: #102025;
  --runtime-panel: #0d181c;
  --runtime-panel-strong: #101e22;
  --runtime-ink: #f1eadc;
  --runtime-ink-soft: #d3d7cf;
  --runtime-muted: #a3b4af;
  --runtime-faint: #8c9f9a;
  --runtime-gold: #d4ae72;
  --runtime-gold-soft: rgba(212, 174, 114, .13);
  --runtime-line: rgba(238, 231, 218, .11);
  --runtime-line-strong: rgba(238, 231, 218, .19);
  height: 100%;
  min-height: 100%;
  overflow: hidden;
  background:
    radial-gradient(ellipse 66% 82% at 48% 24%, rgba(110, 122, 97, .13), transparent 70%),
    radial-gradient(ellipse 62% 70% at 88% 10%, rgba(207, 164, 96, .12), transparent 64%),
    linear-gradient(142deg, #101e22 0%, #0b161a 52%, #080f12 100%);
  color-scheme: dark;
  isolation: isolate;
}
.flyleaf-runtime[data-presentation-theme="mist"] {
  --runtime-bg: #edf4f7;
  --runtime-bg-soft: #f7fafc;
  --runtime-panel: #f7fbfd;
  --runtime-panel-strong: #ffffff;
  --runtime-ink: #172432;
  --runtime-ink-soft: #3d4e61;
  --runtime-muted: #5f7184;
  --runtime-faint: #76879a;
  --runtime-gold: #8f6426;
  --runtime-gold-soft: rgba(143, 100, 38, .1);
  --runtime-line: rgba(30, 68, 100, .16);
  --runtime-line-strong: rgba(30, 68, 100, .29);
  background: #edf4f7;
  color-scheme: light;
}
.flyleaf-runtime[data-presentation-theme="mist"]::after {
  background: radial-gradient(ellipse 100% 94% at 52% 42%, transparent 52%, rgba(114, 142, 163, .13) 100%);
}
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__backdrop {
  background:
    radial-gradient(ellipse 66% 82% at 48% 24%, rgba(91, 166, 176, .2), transparent 70%),
    radial-gradient(ellipse 62% 70% at 88% 10%, rgba(181, 139, 202, .16), transparent 64%),
    linear-gradient(142deg, #edf5f8 0%, #fbf7fb 56%, #eaf2f1 100%);
}
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__spine {
  background: linear-gradient(180deg, rgba(255, 255, 255, .76), rgba(255, 255, 255, .48));
}
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__topbar,
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__composer {
  background: linear-gradient(180deg, rgba(255, 255, 255, .76), rgba(255, 255, 255, .38));
}
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__console {
  background: linear-gradient(180deg, rgba(250, 253, 255, .97), rgba(239, 247, 250, .98));
}
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__composer-row {
  background: rgba(255, 255, 255, .72);
}
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__tool:hover,
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__quiet:hover,
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__mode-button[aria-pressed="true"],
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__tool[aria-expanded="true"] {
  color: var(--runtime-ink);
}
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__input {
  color: var(--runtime-ink);
}
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__input::placeholder,
.flyleaf-runtime[data-presentation-theme="mist"] .flyleaf-runtime__composer-foot {
  color: var(--runtime-muted);
}
.flyleaf-runtime::after {
  content: "";
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background:
    repeating-linear-gradient(92deg, transparent 0 112px, rgba(255, 255, 255, .016) 114px 115px),
    radial-gradient(ellipse 100% 94% at 52% 42%, transparent 40%, rgba(2, 6, 8, .46) 100%);
}
.flyleaf-runtime__backdrop {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(ellipse 66% 82% at 48% 24%, rgba(110, 122, 97, .13), transparent 70%),
    radial-gradient(ellipse 62% 70% at 88% 10%, rgba(207, 164, 96, .12), transparent 64%),
    linear-gradient(142deg, #101e22 0%, #0b161a 52%, #080f12 100%);
}
.flyleaf-runtime__backdrop::before,
.flyleaf-runtime__backdrop::after {
  content: none;
}
.flyleaf-runtime__stage-art {
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow: hidden;
  opacity: .34;
  background: none;
  transition: opacity 260ms ease;
}
.flyleaf-runtime__stage-art::before,
.flyleaf-runtime__stage-art::after {
  content: none;
}
.flyleaf-runtime__stage-image {
  position: absolute;
  inset: 0;
  z-index: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: .24;
  filter: saturate(.72) contrast(1.03);
}
.flyleaf-runtime[data-runtime-view-mode="stage"] .flyleaf-runtime__stage-art {
  opacity: 1;
}
.flyleaf-runtime__stage-window {
  position: absolute;
  top: -4%;
  right: 4%;
  width: 240px;
  height: 360px;
  border: 14px solid rgba(4, 10, 12, .55);
  border-radius: 12px 12px 0 0;
  background:
    linear-gradient(90deg, transparent 48%, rgba(4, 10, 12, .42) 49% 51%, transparent 52%),
    linear-gradient(180deg, rgba(227, 189, 123, .42), rgba(45, 102, 112, .26));
  box-shadow: 0 0 120px rgba(222, 184, 118, .27), inset 0 0 60px rgba(229, 196, 137, .26);
  transform: perspective(840px) rotateY(-11deg);
}
.flyleaf-runtime__stage-window::before {
  content: "";
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(95deg, transparent 0 28px, rgba(5, 11, 14, .27) 29px 31px);
}
.flyleaf-runtime__stage-beam {
  position: absolute;
  top: 0;
  right: 17%;
  width: 380px;
  height: 100%;
  background: linear-gradient(132deg, rgba(229, 195, 136, .16), transparent 64%);
  transform: skewX(-13deg);
  filter: blur(2px);
}
.flyleaf-runtime__stage-floor {
  position: absolute;
  left: -6%;
  right: 22%;
  bottom: -31%;
  height: 58%;
  border-radius: 50% 50% 0 0;
  background:
    radial-gradient(ellipse at 50% 0, rgba(211, 176, 118, .13), transparent 58%),
    repeating-radial-gradient(ellipse at 50% 0, transparent 0 29px, rgba(255, 255, 255, .026) 30px 31px);
  transform: perspective(800px) rotateX(58deg);
}
.flyleaf-runtime__shell {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: none;
  height: 100%;
  min-height: 0;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  overflow: hidden;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.flyleaf-runtime__spine {
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  padding: 20px 0 16px;
  border-right: 1px solid var(--runtime-line);
  background: linear-gradient(180deg, rgba(11, 20, 23, .74), rgba(5, 10, 12, .46));
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  overflow-y: auto;
  scrollbar-width: none;
}
.flyleaf-runtime__spine::-webkit-scrollbar {
  display: none;
}
.flyleaf-runtime__seal {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  flex: none;
  border: 1px solid rgba(212, 174, 114, .45);
  border-radius: 50%;
  color: #f0d8ad;
  background: var(--runtime-gold-soft);
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 17px;
}
.flyleaf-runtime__spine-turn {
  color: var(--runtime-gold);
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: .13em;
  writing-mode: vertical-rl;
}
.flyleaf-runtime__spine-nav {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
}
.flyleaf-runtime__spine-nav button {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  color: #91a39f;
  background: transparent;
  font-size: 16px;
}
.flyleaf-runtime__spine-nav button:hover {
  color: #f1dbb4;
  background: rgba(212, 174, 114, .15);
  box-shadow: inset 0 0 0 1px rgba(212, 174, 114, .34);
}
.flyleaf-runtime__workspace {
  position: relative;
  min-width: 0;
  min-height: 0;
  height: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
  padding: 0;
  overflow: hidden;
  transition: grid-template-columns 180ms ease;
}
.flyleaf-runtime__workspace[data-console-open="true"] {
  grid-template-columns: minmax(0, 1fr) 12px var(--runtime-rail-width);
}
.flyleaf-runtime__main {
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  overflow: hidden;
}
.flyleaf-runtime__topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 64px;
  padding: 9px clamp(20px, 3vw, 38px);
  border-bottom: 1px solid var(--runtime-line);
  background: linear-gradient(180deg, rgba(7, 13, 16, .76), rgba(7, 13, 16, .2));
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.flyleaf-runtime__brand {
  min-width: 0;
  display: block;
}
.flyleaf-runtime__brand strong {
  display: block;
  overflow: hidden;
  color: var(--runtime-ink);
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 15px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-runtime__brand small {
  display: block;
  margin-top: 2px;
  color: var(--runtime-muted);
  font-size: 12px;
  line-height: 1.4;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.flyleaf-runtime__toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex: none;
}
.flyleaf-runtime__mode-switch {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border: 1px solid var(--runtime-line);
  border-radius: 10px;
  background: rgba(255, 255, 255, .025);
}
.flyleaf-runtime__mode-button {
  min-height: 38px;
  padding: 0 11px;
  border: 0;
  border-radius: 7px;
  color: var(--runtime-muted);
  background: transparent;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.flyleaf-runtime__mode-button:hover {
  color: var(--runtime-ink);
}
.flyleaf-runtime__mode-button[aria-pressed="true"] {
  color: #f0d9b0;
  background: var(--runtime-gold-soft);
  box-shadow: inset 0 0 0 1px rgba(212, 174, 114, .28);
}
.flyleaf-runtime__tool,
.flyleaf-runtime__quiet {
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--runtime-line);
  border-radius: 9px;
  color: var(--runtime-ink-soft);
  background: rgba(255, 255, 255, .035);
  font-size: 12px;
  white-space: nowrap;
}
.flyleaf-runtime__tool:hover,
.flyleaf-runtime__quiet:hover {
  border-color: var(--runtime-line-strong);
  background: rgba(255, 255, 255, .075);
  color: #fff;
}
.flyleaf-runtime__tool[aria-expanded="true"] {
  border-color: rgba(212, 174, 114, .34);
  color: #f1dcb7;
  background: var(--runtime-gold-soft);
}
.flyleaf-runtime__reading {
  min-height: 0;
  overflow: auto;
  padding: 28px clamp(24px, 5vw, 78px) 12px;
  scrollbar-color: rgba(212, 174, 114, .32) transparent;
  scrollbar-width: thin;
  scroll-behavior: smooth;
}
.flyleaf-runtime__manuscript {
  width: 100%;
  max-width: 730px;
  margin: 0 auto;
  padding-bottom: 16px;
}
.flyleaf-runtime__manuscript-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--runtime-line);
}
.flyleaf-runtime__manuscript-title {
  min-width: 0;
}
.flyleaf-runtime__page-kicker {
  display: block;
  margin-bottom: 6px;
  color: var(--runtime-gold);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .16em;
  text-transform: uppercase;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.flyleaf-runtime__manuscript-title h1 {
  margin: 0;
  color: #faf0de;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: clamp(23px, 2.4vw, 28px);
  font-weight: 500;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__manuscript-deck {
  max-width: 62ch;
  margin: 8px 0 0;
  color: #b3c0bc;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 14px;
  line-height: 1.75;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
}
.flyleaf-runtime__page-state {
  flex: none;
  padding-top: 2px;
  color: var(--runtime-muted);
  font-size: 12px;
  white-space: nowrap;
}
.flyleaf-runtime__prose {
  padding: 25px 0 8px;
}
.flyleaf-runtime__marginalia {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding-top: 15px;
  border-top: 1px solid var(--runtime-line);
  color: #93a6a1;
  font-size: 12px;
}
.flyleaf-runtime__marginalia span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__marginalia span::before {
  content: "";
  width: 5px;
  height: 5px;
  flex: none;
  border-radius: 50%;
  background: #8ab29a;
}
.flyleaf-runtime__floor {
  position: relative;
  padding: 0 0 26px;
  border-bottom: 0;
}
.flyleaf-runtime__floor::before,
.flyleaf-runtime__floor::after {
  content: none;
}
.flyleaf-runtime__floor + .flyleaf-runtime__floor {
  margin-top: 6px;
  padding-top: 22px;
  border-top: 1px solid var(--runtime-line);
}
.flyleaf-runtime__floor--opening {
  padding-bottom: 24px;
}
.flyleaf-runtime__floor-meta {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 13px;
  color: var(--runtime-muted);
  font-size: 12px;
}
.flyleaf-runtime__floor-meta strong {
  color: var(--runtime-gold);
  font-weight: 700;
}
.flyleaf-runtime__floor-copy {
  margin: 0;
  color: #eee6d8;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 17.5px;
  line-height: 2;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__floor-copy--lead {
  color: #f3ebdc;
}
.flyleaf-runtime__dropcap::first-letter {
  float: left;
  margin: 8px 10px 0 0;
  color: var(--runtime-gold);
  font-size: 58px;
  line-height: .8;
}
.flyleaf-runtime__floor-action {
  display: flex;
  align-items: baseline;
  gap: 11px;
  margin: 0 0 18px;
  padding: 8px 0 8px 16px;
  border-left: 1px solid rgba(212, 174, 114, .55);
  background: linear-gradient(90deg, rgba(212, 174, 114, .08), transparent 78%);
}
.flyleaf-runtime__floor-action span {
  flex: none;
  color: #b89968;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .13em;
}
.flyleaf-runtime__floor-action p {
  margin: 0;
  color: #e3cfa9;
  font-size: 14.5px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__changes {
  margin-top: 16px;
  color: var(--runtime-muted);
  font-size: 12px;
}
.flyleaf-runtime__changes summary {
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}
.flyleaf-runtime__changes div {
  padding: 9px 11px;
  border: 1px dashed var(--runtime-line);
  border-radius: 8px;
  color: var(--runtime-ink-soft);
  line-height: 1.65;
}
.flyleaf-runtime__composer {
  padding: 10px clamp(24px, 5vw, 78px) 16px;
  border-top: 1px solid var(--runtime-line);
  background: linear-gradient(180deg, rgba(7, 13, 16, .35), rgba(7, 13, 16, .86));
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.flyleaf-runtime__composer-inner {
  width: 100%;
  max-width: 730px;
  margin: 0 auto;
}
.flyleaf-runtime__composer-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 4px 5px 4px 14px;
  border: 1px solid var(--runtime-line-strong);
  border-radius: 14px;
  background: rgba(4, 9, 11, .48);
}
.flyleaf-runtime__input {
  width: 100%;
  min-height: 44px;
  max-height: 180px;
  resize: vertical;
  padding: 8px 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: #f6f0e6;
  line-height: 1.55;
}
.flyleaf-runtime__input::placeholder {
  color: #919f9a;
}
.flyleaf-runtime__submit {
  min-width: 82px;
  min-height: 44px;
  padding: 0 15px;
  border: 0;
  border-radius: 10px;
  color: #17120a;
  background: linear-gradient(135deg, #d9ba82, #b99156);
  font-weight: 700;
  white-space: nowrap;
}
.flyleaf-runtime__submit:disabled {
  cursor: wait;
  opacity: .52;
}
.flyleaf-runtime__composer-foot {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 7px 2px 0;
  color: #889b96;
  font-size: 11px;
}
.flyleaf-runtime__error {
  margin: 10px auto 0;
  max-width: 730px;
  padding: 10px 12px;
  border: 1px solid rgba(255, 137, 147, .32);
  border-radius: 9px;
  color: #ffc3c8;
  background: rgba(255, 137, 147, .08);
  font-size: 12px;
  line-height: 1.55;
}
.flyleaf-runtime__resizer {
  width: 12px;
  min-height: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: col-resize;
  display: grid;
  place-items: center;
}
.flyleaf-runtime__resizer::after {
  content: "";
  width: 2px;
  height: 48px;
  border-radius: 99px;
  background: rgba(255, 255, 255, .16);
  transition: height 160ms ease, background 160ms ease;
}
.flyleaf-runtime__resizer:hover::after,
.flyleaf-runtime__resizer:focus-visible::after {
  height: 76px;
  background: rgba(212, 174, 114, .72);
}
.flyleaf-runtime__console-scrim {
  display: none;
}
.flyleaf-runtime__console {
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto auto minmax(0, 1fr);
  overflow: hidden;
  border: 0;
  border-left: 1px solid var(--runtime-line);
  border-radius: 0;
  background:
    linear-gradient(180deg, rgba(18, 31, 35, .96), rgba(8, 15, 18, .985)),
    var(--runtime-panel);
  box-shadow: -28px 0 64px rgba(0, 0, 0, .28);
}
.flyleaf-runtime__console-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 17px 18px 12px;
  border-bottom: 0;
  background: transparent;
}
.flyleaf-runtime__console-title-wrap {
  min-width: 0;
}
.flyleaf-runtime__console-kicker {
  display: block;
  margin-bottom: 4px;
  color: var(--runtime-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .14em;
}
.flyleaf-runtime__console-head h2 {
  margin: 0;
  color: var(--runtime-ink);
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 18px;
  font-weight: 600;
}
.flyleaf-runtime__console-sub {
  margin: 3px 0 0;
  color: var(--runtime-muted);
  font-size: 12px;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.flyleaf-runtime__panel-close {
  width: 44px;
  height: 44px;
  flex: none;
  display: grid;
  place-items: center;
  border: 1px solid var(--runtime-line);
  border-radius: 50%;
  color: var(--runtime-ink-soft);
  background: rgba(255, 255, 255, .035);
  font-size: 21px;
  line-height: 1;
}
.flyleaf-runtime__panel-close:hover {
  border-color: var(--runtime-line-strong);
  color: #fff;
  background: rgba(255, 255, 255, .075);
}
.flyleaf-runtime__console-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
  padding: 0 14px 11px;
  border-bottom: 1px solid var(--runtime-line);
}
.flyleaf-runtime__console-tab {
  min-height: 44px;
  padding: 0 2px;
  border: 0;
  border-radius: 9px;
  color: var(--runtime-muted);
  background: transparent;
  font-size: 12px;
  font-weight: 600;
}
.flyleaf-runtime__console-tab:hover {
  color: var(--runtime-ink);
  background: rgba(255, 255, 255, .045);
}
.flyleaf-runtime__console-tab[aria-pressed="true"] {
  color: #f0dbb6;
  background: rgba(212, 174, 114, .14);
  box-shadow: inset 0 0 0 1px rgba(212, 174, 114, .25);
}
.flyleaf-runtime__console-body {
  min-height: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px 18px;
  scrollbar-color: rgba(212, 174, 114, .3) transparent;
  scrollbar-width: thin;
}
.flyleaf-runtime__console-section {
  padding: 12px;
  border: 0;
  border-radius: 12px;
  background: rgba(255, 255, 255, .038);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .085);
}
.flyleaf-runtime__console-title {
  margin: 0 0 10px;
  color: #c3d0cb;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: .05em;
}
.flyleaf-runtime__console-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.flyleaf-runtime__console-stat {
  min-width: 0;
  padding: 9px 10px;
  border-radius: 10px;
  background: rgba(255, 255, 255, .035);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .07);
}
.flyleaf-runtime__console-stat span {
  display: block;
  margin-bottom: 4px;
  color: var(--runtime-muted);
  font-size: 11px;
}
.flyleaf-runtime__console-stat strong {
  display: block;
  overflow: hidden;
  color: var(--runtime-ink);
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-runtime__fact-list {
  display: grid;
  gap: 9px;
  margin: 0;
}
.flyleaf-runtime__fact-list > div {
  display: grid;
  grid-template-columns: 86px minmax(0, 1fr);
  gap: 10px;
  align-items: start;
}
.flyleaf-runtime__fact-list dt {
  color: var(--runtime-muted);
  font-size: 12px;
  line-height: 1.55;
}
.flyleaf-runtime__fact-list dd {
  min-width: 0;
  margin: 0;
  color: var(--runtime-ink);
  font-size: 12px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__fact-list--variables dt {
  color: #aebfba;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
}
.flyleaf-runtime__tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.flyleaf-runtime__tag-list span {
  padding: 5px 8px;
  border: 1px solid var(--runtime-line);
  border-radius: 7px;
  color: var(--runtime-ink-soft);
  background: rgba(255, 255, 255, .035);
  font-size: 12px;
  line-height: 1.4;
}
.flyleaf-runtime__portrait-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
  gap: 8px;
}
.flyleaf-runtime__portrait-card {
  min-width: 0;
  margin: 0;
  padding: 8px;
  display: grid;
  gap: 7px;
  border: 1px solid var(--runtime-line);
  border-radius: 10px;
  background: rgba(255, 255, 255, .035);
}
.flyleaf-runtime__portrait-card img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 5;
  object-fit: cover;
  border-radius: 7px;
  background: rgba(255, 255, 255, .05);
}
.flyleaf-runtime__portrait-card figcaption,
.flyleaf-runtime__portrait-card strong,
.flyleaf-runtime__portrait-card span {
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 12px;
  line-height: 1.45;
}
.flyleaf-runtime__portrait-card[data-portrait-status="unavailable"] {
  padding: 12px 10px;
  color: var(--runtime-muted);
}
.flyleaf-runtime__portrait-card[data-portrait-status="unavailable"] strong {
  color: var(--runtime-ink-soft);
}
.flyleaf-runtime__console-copy {
  margin: 0;
  color: var(--runtime-muted);
  font-size: 12px;
  line-height: 1.7;
}
.flyleaf-runtime__console-note {
  margin: 10px 0 0;
  padding: 9px 10px;
  border-left: 2px solid rgba(212, 174, 114, .42);
  color: var(--runtime-ink-soft);
  background: rgba(255, 255, 255, .03);
  font-size: 11.5px;
  line-height: 1.65;
}
.flyleaf-runtime__turn-log {
  display: grid;
  gap: 8px;
}
.flyleaf-runtime__turn-log-row {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 8px;
  align-items: start;
  padding-bottom: 8px;
  border-bottom: 1px solid rgba(255, 255, 255, .065);
  font-size: 12px;
}
.flyleaf-runtime__turn-log-row:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}
.flyleaf-runtime__turn-log-row strong {
  color: var(--runtime-gold);
  font-variant-numeric: tabular-nums;
}
.flyleaf-runtime__turn-log-row span {
  min-width: 0;
  color: var(--runtime-ink-soft);
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__side-dock {
  position: absolute;
  z-index: 6;
  top: 50%;
  right: 0;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 8px;
  border: 1px solid var(--runtime-line);
  border-right: 0;
  border-radius: 14px 0 0 14px;
  background: rgba(11, 20, 23, .9);
  box-shadow: -14px 0 34px rgba(0, 0, 0, .25);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.flyleaf-runtime__side-dock button {
  min-width: 36px;
  min-height: 54px;
  padding: 8px 4px;
  border: 0;
  border-radius: 9px;
  color: #a9bbb6;
  background: transparent;
  font-size: 11px;
  writing-mode: vertical-rl;
}
.flyleaf-runtime__side-dock button:hover {
  color: #ecd6ad;
  background: rgba(212, 174, 114, .13);
}
.flyleaf-runtime__terminal-wrap {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.flyleaf-runtime__terminal-note {
  width: 100%;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: var(--runtime-muted);
  font-size: 11px;
}
.flyleaf-runtime__phone {
  width: min(100%, 348px);
  height: clamp(480px, calc(100vh - 190px), 620px);
  min-height: 0;
  padding: 6px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 2px solid #42494a;
  border-radius: 30px;
  background: #080c0f;
  box-shadow: 0 18px 42px rgba(0, 0, 0, .42), inset 0 0 0 1px rgba(255, 255, 255, .07);
}
.flyleaf-runtime__phone-screen {
  position: relative;
  min-height: 0;
  flex: 1;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr) auto;
  overflow: hidden;
  border-radius: 23px;
  background:
    radial-gradient(ellipse 86% 54% at 70% 0%, rgba(164, 117, 82, .17), transparent 68%),
    linear-gradient(165deg, #1a292c 0%, #10191d 54%, #0a1114 100%);
}
.flyleaf-runtime__phone-status {
  min-height: 30px;
  display: grid;
  grid-template-columns: 1fr 68px 1fr;
  align-items: center;
  gap: 6px;
  padding: 4px 13px 0;
  color: #e6e9e2;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.flyleaf-runtime__phone-status span:last-child {
  text-align: right;
  font-size: 11px;
}
.flyleaf-runtime__phone-status span:first-child,
.flyleaf-runtime__phone-status span:last-child {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.flyleaf-runtime__phone-island {
  width: 64px;
  height: 18px;
  margin: 0 auto;
  border-radius: 999px;
  background: #040607;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .1);
}
.flyleaf-runtime__phone-bar {
  min-height: 46px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  padding: 0 9px 5px;
  border-bottom: 1px solid rgba(255, 255, 255, .075);
  background: rgba(8, 14, 16, .34);
}
.flyleaf-runtime__phone-bar > :first-child {
  justify-self: start;
}
.flyleaf-runtime__phone-bar strong {
  justify-self: center;
  color: #e9eadf;
  font-size: 12px;
  white-space: nowrap;
}
.flyleaf-runtime__phone-bar > :last-child {
  justify-self: end;
  color: var(--runtime-muted);
  font-size: 11px;
}
.flyleaf-runtime__phone-bar button {
  min-height: 44px;
  padding: 0 10px;
  border-radius: 999px;
  color: #c2d0cb;
  background: rgba(255, 255, 255, .055);
  font-size: 11px;
}
.flyleaf-runtime__phone-bar button:disabled {
  cursor: default;
  opacity: .48;
}
.flyleaf-runtime__phone-body {
  min-height: 0;
  overflow: auto;
  padding: 10px;
  scrollbar-width: none;
}
.flyleaf-runtime__phone-body::-webkit-scrollbar {
  display: none;
}
.flyleaf-runtime__phone-home {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 20px 10px 0;
}
.flyleaf-runtime__phone-clock {
  max-width: 100%;
  color: #f2eddf;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: clamp(27px, 4vw, 34px);
  line-height: 1.25;
  text-align: center;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
.flyleaf-runtime__phone-date {
  max-width: 100%;
  margin-top: 7px;
  color: var(--runtime-muted);
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.flyleaf-runtime__phone-apps {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px 8px;
  margin-top: 28px;
}
.flyleaf-runtime__phone-app {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--runtime-ink-soft);
  font-size: 12px;
}
.flyleaf-runtime__phone-app-tile {
  width: 54px;
  height: 54px;
  display: grid;
  place-items: center;
  border-radius: 15px;
  color: #fff8e9;
  background: linear-gradient(160deg, #426f70, #29464a);
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 20px;
  box-shadow: 0 8px 18px rgba(0, 0, 0, .28);
}
.flyleaf-runtime__phone-app:nth-child(2) .flyleaf-runtime__phone-app-tile {
  background: linear-gradient(160deg, #8c6b4e, #5e4536);
}
.flyleaf-runtime__phone-app:nth-child(3) .flyleaf-runtime__phone-app-tile {
  background: linear-gradient(160deg, #6c6889, #44446a);
}
.flyleaf-runtime__phone-app-label {
  line-height: 1.4;
  text-align: center;
}
.flyleaf-runtime__phone-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  min-width: 0;
}
.flyleaf-runtime__phone-item {
  min-width: 0;
  padding: 9px 11px;
  border: 1px solid var(--runtime-line);
  border-radius: 11px;
  background: rgba(255, 255, 255, .045);
}
.flyleaf-runtime__phone-item.is-summary {
  border-color: rgba(212, 174, 114, .28);
  background: rgba(212, 174, 114, .08);
}
.flyleaf-runtime__phone-item.is-outgoing {
  border-left: 2px solid rgba(126, 156, 150, .72);
}
.flyleaf-runtime__phone-item strong {
  display: block;
  color: #eadbbf;
  font-size: 12px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__phone-item p {
  margin: 4px 0 0;
  color: var(--runtime-ink-soft);
  font-size: 12px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__phone-item small {
  display: block;
  margin-top: 4px;
  color: var(--runtime-muted);
  font-size: 11px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__phone-empty {
  padding: 28px 12px;
  color: var(--runtime-muted);
  font-size: 12px;
  line-height: 1.7;
  text-align: center;
}
.flyleaf-runtime__phone-empty strong {
  display: block;
  color: #eadbbf;
  font-size: 13px;
  font-weight: 700;
}
.flyleaf-runtime__phone-empty p {
  max-width: 26ch;
  margin: 8px auto 0;
  color: var(--runtime-ink-soft);
  font-size: 12px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__phone-empty small {
  display: block;
  max-width: 27ch;
  margin: 8px auto 0;
  color: var(--runtime-muted);
  font-size: 11px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.flyleaf-runtime__phone-homebar {
  min-height: 44px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  background: transparent;
}
.flyleaf-runtime__phone-homebar i {
  width: 92px;
  height: 4px;
  border-radius: 99px;
  background: rgba(255, 255, 255, .44);
}
.flyleaf-runtime__loading {
  position: relative;
  z-index: 2;
  height: 100%;
  min-height: 100vh;
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: 30px;
  text-align: center;
}
.flyleaf-runtime__loading strong {
  display: block;
  color: #f0eadc;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 24px;
  line-height: 1.4;
}
.flyleaf-runtime__loading p {
  max-width: 480px;
  margin: 8px auto 0;
  color: var(--runtime-muted);
  line-height: 1.65;
}
.flyleaf-runtime__loading .flyleaf-runtime__toolbar {
  justify-content: center;
  margin-top: 16px;
}
@media (max-width: 960px) {
  .flyleaf-runtime__shell {
    grid-template-columns: 56px minmax(0, 1fr);
  }
  .flyleaf-runtime__spine {
    gap: 14px;
  }
  .flyleaf-runtime__spine-turn {
    font-size: 12px;
  }
  .flyleaf-runtime__workspace,
  .flyleaf-runtime__workspace[data-console-open="true"] {
    grid-template-columns: minmax(0, 1fr);
  }
  .flyleaf-runtime__resizer {
    display: none;
  }
  .flyleaf-runtime__console-scrim {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 10051;
    padding: 0;
    border: 0;
    background: rgba(2, 6, 8, .62);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    cursor: default;
  }
  .flyleaf-runtime__console {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 10052;
    width: min(460px, 100%);
    box-shadow: -30px 0 64px rgba(0, 0, 0, .48);
  }
  .flyleaf-runtime__side-dock {
    display: flex;
  }
}
@media (max-width: 620px) {
  .flyleaf-runtime__shell {
    grid-template-columns: 42px minmax(0, 1fr);
  }
  .flyleaf-runtime__spine {
    gap: 12px;
    padding: 12px 0 10px;
  }
  .flyleaf-runtime__seal {
    width: 32px;
    height: 32px;
    font-size: 15px;
  }
  .flyleaf-runtime__spine-turn {
    font-size: 11px;
  }
  .flyleaf-runtime__spine-nav {
    gap: 4px;
    margin-top: 4px;
  }
  .flyleaf-runtime__spine-nav button {
    width: 36px;
    height: 44px;
  }
  .flyleaf-runtime__topbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 7px;
    padding: 8px 10px 9px;
  }
  .flyleaf-runtime__toolbar {
    width: 100%;
    justify-content: space-between;
    gap: 5px;
  }
  .flyleaf-runtime__mode-button {
    min-height: 44px;
  }
  .flyleaf-runtime__tool,
  .flyleaf-runtime__quiet {
    min-height: 44px;
    padding: 0 9px;
    font-size: 11px;
  }
  .flyleaf-runtime__quiet[data-runtime-return="true"] {
    display: none;
  }
  .flyleaf-runtime__reading {
    padding: 18px 40px 8px 16px;
  }
  .flyleaf-runtime__manuscript-head {
    flex-direction: column;
    gap: 5px;
    padding-bottom: 12px;
  }
  .flyleaf-runtime__manuscript-title h1 {
    font-size: 22px;
  }
  .flyleaf-runtime__manuscript-deck {
    font-size: 13px;
  }
  .flyleaf-runtime__prose {
    padding-top: 17px;
  }
  .flyleaf-runtime__floor-copy {
    font-size: 16px;
    line-height: 1.9;
  }
  .flyleaf-runtime__dropcap::first-letter {
    font-size: 50px;
  }
  .flyleaf-runtime__composer {
    padding: 9px 12px 12px;
  }
  .flyleaf-runtime__composer-row {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .flyleaf-runtime__submit {
    min-width: 62px;
    padding: 0 10px;
  }
  .flyleaf-runtime__composer-foot span:first-child {
    display: none;
  }
  .flyleaf-runtime__console {
    left: 0;
    width: 100%;
  }
  .flyleaf-runtime__console-head {
    padding: 12px 14px 9px;
  }
  .flyleaf-runtime__console-tabs {
    padding: 0 10px 9px;
  }
  .flyleaf-runtime__console-body {
    padding: 12px 12px 16px;
  }
  .flyleaf-runtime__phone {
    height: clamp(510px, calc(100vh - 170px), 640px);
  }
  .flyleaf-runtime__side-dock {
    right: 0;
    padding: 8px 5px;
  }
  .flyleaf-runtime__side-dock button {
    min-height: 56px;
  }
}
@media (min-width: 621px) and (max-width: 1200px) {
  .flyleaf-runtime__workspace[data-console-open="true"] .flyleaf-runtime__topbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 7px;
    padding: 8px 10px 9px;
  }
  .flyleaf-runtime__workspace[data-console-open="true"] .flyleaf-runtime__toolbar {
    width: 100%;
    justify-content: flex-start;
    flex-wrap: wrap;
    gap: 6px;
  }
}
.flyleaf-runtime__workspace[data-console-open="false"] .flyleaf-runtime__reading {
  padding-right: clamp(60px, 8vw, 92px);
}
`;

const STAGES = Object.freeze([
  { id: "mode", number: 1, step: "A1", label: "入口与方式", phase: "source" },
  { id: "analysis", number: 2, step: "A2–A3", label: "资料与开场", phase: "source" },
  { id: "scene", number: 3, step: "B1", label: "起始包", phase: "assembly" },
  { id: "opening", number: 4, step: "B2", label: "开场白", phase: "assembly" },
  { id: "review", number: 5, step: "C1", label: "审核", phase: "review" },
  { id: "handoff", number: 6, step: "C2", label: "开始与交接", phase: "review" },
]);

const STAGE_PHASES = Object.freeze([
  { id: "source", label: "来源" },
  { id: "assembly", label: "装配" },
  { id: "review", label: "审核" },
]);

function flowError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function publicError(error, fallbackCode) {
  return {
    code: typeof error?.code === "string" ? error.code : fallbackCode,
    message: String(error?.message || error || "开局操作失败"),
  };
}

export function classifyOpeningHandoff(context) {
  const receipt = context?.receipt || null;
  const activeAdapterId = receipt?.adapter?.adapterId
    || context?.adapter?.adapterId
    || null;
  const ownRuntime = receipt?.engine?.gameMode === "scene-runtime"
    || activeAdapterId === "flyleaf.scene-runtime";
  const thirdPartyAdapter = Boolean(activeAdapterId) && !ownRuntime;
  const kind = context?.status === "unavailable"
    ? "unavailable"
    : ownRuntime
      ? "own-runtime"
      : thirdPartyAdapter
        ? "third-party"
        : "unresolved";
  return {
    kind,
    activeAdapterId,
    ownRuntime,
    thirdPartyAdapter,
  };
}

function installFlowStyles() {
  if (typeof document === "undefined") return () => {};
  const existing = document.getElementById?.(FLOW_STYLE_ID);
  if (existing) return () => {};
  const style = document.createElement("style");
  style.id = FLOW_STYLE_ID;
  style.textContent = FLOW_STYLES;
  (document.head || document.documentElement).appendChild(style);
  return () => style.remove();
}

function dialogFocusableElements(dialog) {
  return Array.from(dialog.querySelectorAll(
    "button:not([disabled]), input:not([disabled]), textarea:not([disabled]), "
    + "select:not([disabled]), summary, a[href], [tabindex]:not([tabindex='-1'])",
  )).filter(element => element.hidden !== true);
}

export function installDialogFocusTrap(documentObject, dialog, onDismiss) {
  if (!documentObject || !dialog) return () => {};
  const previous = documentObject.activeElement;
  const eventTarget = documentObject.defaultView || documentObject;
  const initial = dialogFocusableElements(dialog)[0] || dialog;
  try { initial.focus(); } catch {}

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault?.();
      event.stopImmediatePropagation?.();
      event.stopPropagation?.();
      onDismiss?.();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = dialogFocusableElements(dialog);
    if (focusable.length === 0) {
      event.preventDefault?.();
      try { dialog.focus(); } catch {}
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = documentObject.activeElement;
    const outsideDialog = typeof dialog.contains === "function"
      ? !dialog.contains(active)
      : false;
    if (event.shiftKey && (active === first || outsideDialog)) {
      event.preventDefault?.();
      try { last.focus(); } catch {}
    } else if (!event.shiftKey && (active === last || outsideDialog)) {
      event.preventDefault?.();
      try { first.focus(); } catch {}
    }
  }

  eventTarget.addEventListener("keydown", handleKeyDown, true);
  return () => {
    eventTarget.removeEventListener("keydown", handleKeyDown, true);
    if (previous
      && previous.isConnected !== false
      && typeof previous.focus === "function") {
      try { previous.focus(); } catch {}
    }
  };
}

function validateEntry(value, gameId) {
  if (!isPlainObject(value)
    || value.gameId !== gameId
    || typeof value.entryVisible !== "boolean"
    || typeof value.entryState !== "string"
    || !Array.isArray(value.modeOptions)
    || (value.decision !== null && !isPlainObject(value.decision))
    || (value.resumeOpeningPresetRef !== undefined
      && value.resumeOpeningPresetRef !== null
      && (!isPlainObject(value.resumeOpeningPresetRef)
        || typeof value.resumeOpeningPresetRef.presetId !== "string"
        || !value.resumeOpeningPresetRef.presetId
        || typeof value.resumeOpeningPresetRef.contentDigest !== "string"
        || !value.resumeOpeningPresetRef.contentDigest))
    || (value.resumeOpeningPresetId !== undefined
      && value.resumeOpeningPresetId !== null
      && (typeof value.resumeOpeningPresetId !== "string"
        || !value.resumeOpeningPresetId))
    || (value.runtimeState !== undefined
      && !["none", "own-runtime", "host-game-mode"]
        .includes(value.runtimeState))) {
    throw flowError("OPENING_FLOW_ENTRY_INVALID", "当前对局的开局状态返回了无效结果");
  }
  return value;
}

const EXTRACTION_STATUSES = Object.freeze([
  "ready",
  "ambiguous",
  "missing",
  "unsupported",
]);
const EXTRACTION_ORIGINS = Object.freeze([
  "card",
  "worldbook",
  "derived",
  "player",
]);

function validateExtraction(value, analysisId) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || typeof value.extractionId !== "string"
    || value.analysisId !== analysisId
    || typeof value.sourceDigest !== "string"
    || !Array.isArray(value.fields)
    || !isPlainObject(value.coverage)
    || !isPlainObject(value.aiRequestPlan)
    || !Array.isArray(value.diagnostics)) {
    throw flowError(
      "OPENING_FLOW_EXTRACTION_INVALID",
      "本地开局解析返回了无效结果",
    );
  }
  for (const field of value.fields) {
    if (!isPlainObject(field)
      || typeof field.slotId !== "string"
      || typeof field.label !== "string"
      || typeof field.required !== "boolean"
      || !EXTRACTION_STATUSES.includes(field.status)
      || !EXTRACTION_ORIGINS.includes(field.origin)
      || typeof field.requiresAi !== "boolean"
      || !Array.isArray(field.valueCandidates)
      || !Array.isArray(field.evidenceRefs)
      || field.valueCandidates.some(candidate =>
        !isPlainObject(candidate)
        || typeof candidate.candidateId !== "string"
        || !EXTRACTION_ORIGINS.includes(candidate.origin)
        || typeof candidate.confidence !== "number"
        || !Array.isArray(candidate.evidenceRefs)
        || !Object.prototype.hasOwnProperty.call(candidate, "value"))) {
      throw flowError(
        "OPENING_FLOW_EXTRACTION_INVALID",
        "本地开局字段返回了无效候选",
      );
    }
  }
  const coverageKeys = [
    "readySlots",
    "ambiguousSlots",
    "missingSlots",
    "unsupportedSlots",
  ];
  if (coverageKeys.some(key =>
    !Array.isArray(value.coverage[key])
    || value.coverage[key].some(slotId => typeof slotId !== "string"))) {
    throw flowError(
      "OPENING_FLOW_EXTRACTION_INVALID",
      "本地开局覆盖度返回了无效结果",
    );
  }
  if (!Array.isArray(value.aiRequestPlan.neededSlotIds)
    || value.aiRequestPlan.neededSlotIds.some(slotId => typeof slotId !== "string")
    || !Number.isSafeInteger(value.aiRequestPlan.estimatedInputChars)
    || value.aiRequestPlan.estimatedInputChars < 0
    || typeof value.aiRequestPlan.inputDigest !== "string") {
    throw flowError(
      "OPENING_FLOW_EXTRACTION_INVALID",
      "本地开局 AI 待补计划无效",
    );
  }
  return value;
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
    throw flowError("OPENING_FLOW_ANALYSIS_INVALID", "开局资料检测返回了无效结果");
  }
  if (value.extraction !== undefined) {
    validateExtraction(value.extraction, value.analysisId);
  }
  return value;
}

function validateSceneContext(value, gameId) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || value.gameId !== gameId
    || typeof value.analysisId !== "string"
    || !isPlainObject(value.card)
    || (value.selectedOpening !== undefined
      && value.selectedOpening !== null
      && (!isPlainObject(value.selectedOpening)
        || typeof value.selectedOpening.presetId !== "string"))
    || (value.draft !== null && (!isPlainObject(value.draft)
      || ![1, 2].includes(value.draft.schemaVersion)
      || !Number.isSafeInteger(value.draft.revision)
      || !isPlainObject(value.draft.values)))
    || !Array.isArray(value.selectedSources)
    || !Array.isArray(value.slotCandidates)
    || !isPlainObject(value.capabilityHypothesis)
    || (value.programDefaults !== undefined
      && value.programDefaults !== null
      && !validateProgramDefaults(value.programDefaults))) {
    throw flowError("OPENING_FLOW_SCENE_INVALID", "场景草稿接口返回了无效结果");
  }
  return value;
}

function validateProgramDefaults(value) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || !isPlainObject(value.release)
    || typeof value.release.releaseId !== "string"
    || typeof value.release.releaseVersion !== "string"
    || typeof value.release.releaseDigest !== "string"
    || !isPlainObject(value.values)) {
    return false;
  }
  const values = value.values;
  const allowed = new Set(["protagonist", "scene", "cast", "relationships"]);
  if (Object.keys(values).some(key => !allowed.has(key))) return false;
  if (values.protagonist !== undefined) {
    if (!isPlainObject(values.protagonist)
      || Object.keys(values.protagonist)
        .some(key => !["displayName", "identity"].includes(key))
      || Object.values(values.protagonist)
        .some(item => typeof item !== "string")) {
      return false;
    }
  }
  if (values.scene !== undefined) {
    if (!isPlainObject(values.scene)
      || Object.keys(values.scene)
        .some(key => !["location", "time", "situation"].includes(key))
      || Object.values(values.scene)
        .some(item => typeof item !== "string")) {
      return false;
    }
  }
  if (values.cast !== undefined
    && (!Array.isArray(values.cast)
      || values.cast.some(item => typeof item !== "string"))) {
    return false;
  }
  if (values.relationships !== undefined
    && (!Array.isArray(values.relationships)
      || values.relationships.some(item =>
        !isPlainObject(item)
        || Object.keys(item).some(key => !["person", "relation"].includes(key))
        || typeof item.person !== "string"
        || typeof item.relation !== "string"))) {
    return false;
  }
  return true;
}

function validateStartingPackageContext(value, gameId) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 2
    || value.gameId !== gameId
    || typeof value.analysisId !== "string"
    || !isPlainObject(value.card)
    || (value.selectedOpening !== undefined
      && value.selectedOpening !== null
      && (!isPlainObject(value.selectedOpening)
        || typeof value.selectedOpening.presetId !== "string"))
    || !["v2", "sceneDraft-v1", "empty"].includes(value.source)
    || (value.draft !== null && (
      !isPlainObject(value.draft)
      || ![2, 3].includes(value.draft.schemaVersion)
      || typeof value.draft.draftId !== "string"
      || !Number.isSafeInteger(value.draft.revision)
      || !isPlainObject(value.draft.core)
      || !Array.isArray(value.draft.modules)
    ))
    || (value.staleReason !== null && typeof value.staleReason !== "string")
    || !isPlainObject(value.capabilities)
    || !["available", "ambiguous", "core-only", "unavailable"]
      .includes(value.capabilities.status)
    || (value.capabilities.selected !== null
      && !isPlainObject(value.capabilities.selected))
    || !Array.isArray(value.capabilities.candidates)
    || (value.programDefaults !== undefined
      && value.programDefaults !== null
      && !validateProgramDefaults(value.programDefaults))) {
    throw flowError(
      "OPENING_FLOW_STARTING_PACKAGE_INVALID",
      "沙盘起始包接口返回了无效结果",
    );
  }
  if (value.capabilities.selected !== null) {
    const selected = value.capabilities.selected;
    if (!isPlainObject(selected.target)
      || !Array.isArray(selected.modules)
      || selected.modules.some(module =>
        !isPlainObject(module)
        || typeof module.moduleId !== "string"
        || typeof module.moduleVersion !== "string"
        || !Array.isArray(module.fields))) {
      throw flowError(
        "OPENING_FLOW_STARTING_PACKAGE_INVALID",
        "目标能力描述缺少必要的模块字段",
      );
    }
  }
  return value;
}

function percent(value) {
  const numeric = typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : 0;
  return Math.round(numeric * 100) + "%";
}

function modeDescription(mode) {
  if (mode === "native") {
    return {
      title: "沿用宿主原生开局",
      description: "继续使用人物卡原本的开场与聊天流程。产品二不保存本局起始包。",
      meta: "最快返回原体验",
    };
  }
  if (mode === "scene") {
    return {
      title: "编排场景起始包",
      description: "先确认人物、地点、时间、情境和初始关系，再决定这一局怎样开场。",
      meta: "多数叙事卡的推荐路径",
    };
  }
  return {
    title: "展开沙盘式开局",
    description: "在场景起始包上增加资源、势力、地图和长期状态。需要目标引擎明确支持。",
    meta: "等待目标引擎适配",
  };
}

function slotStatus(status) {
  if (status === "ready") return "可继续";
  if (status === "needs-choice") return "待选择";
  if (status === "unsupported") return "暂不支持";
  if (status === "insufficient-evidence") return "证据不足";
  return "待确认";
}

const EXTRACTION_STATUS_LABELS = Object.freeze({
  ready: "已解析",
  ambiguous: "待确认",
  missing: "未检测到",
  unsupported: "未支持",
});

const EXTRACTION_ORIGIN_LABELS = Object.freeze({
  card: "卡内资料",
  worldbook: "世界书",
  derived: "本地派生",
  player: "玩家填写",
});

function extractionFor(analysis) {
  return isPlainObject(analysis?.extraction) ? analysis.extraction : null;
}

function extractionField(analysis, slotId) {
  return extractionFor(analysis)?.fields.find(field => field.slotId === slotId) || null;
}

function selectedOpeningArgs(analysis) {
  const selected = analysis?.selectedOpening;
  return selected
    ? {
        selectedOpeningId: selected.presetId,
        selectedOpeningDigest: selected.contentDigest,
      }
    : {};
}

function selectedOpeningPreset(analysis) {
  const selected = analysis?.selectedOpening;
  if (!selected) return null;
  return openingPresetsFromAnalysis(analysis).find(preset =>
    preset.presetId === selected.presetId) || selected;
}

function extractionStatusLabel(status, slotId = "") {
  if (status === "missing" && slotId === "protagonist.displayName") {
    return "需你填写";
  }
  return EXTRACTION_STATUS_LABELS[status] || "待确认";
}

function localCandidateSummary(slotId, value) {
  let summary = "";
  if (Array.isArray(value)) {
    summary = slotId === "relationships"
      ? value.map(item =>
          [item?.person, item?.relation].filter(Boolean).join(" · "))
          .filter(Boolean)
          .join("；")
      : value.filter(item => typeof item === "string").join("、");
  } else if (isPlainObject(value) && slotId === "opening.text") {
    summary = [value.label, value.preview].filter(Boolean).join(" · ");
  } else if (typeof value === "string") {
    summary = value;
  }
  const normalized = summary.replace(/\s+/g, " ").trim();
  return normalized.length > 180
    ? normalized.slice(0, 179) + "…"
    : normalized;
}

function sceneFormWithCandidate(form, slotId, value) {
  if (slotId === "protagonist.displayName") {
    return { ...form, displayName: typeof value === "string" ? value : "" };
  }
  if (slotId === "protagonist.identity") {
    return { ...form, identity: typeof value === "string" ? value : "" };
  }
  if (slotId === "scene.location") {
    return { ...form, location: typeof value === "string" ? value : "" };
  }
  if (slotId === "scene.time") {
    return { ...form, time: typeof value === "string" ? value : "" };
  }
  if (slotId === "scene.situation") {
    return { ...form, situation: typeof value === "string" ? value : "" };
  }
  if (slotId === "cast.present") {
    return {
      ...form,
      presentText: Array.isArray(value)
        ? value.filter(item => typeof item === "string").join("\n")
        : "",
    };
  }
  if (slotId === "relationships") {
    return {
      ...form,
      relationships: Array.isArray(value)
        ? value
            .filter(isPlainObject)
            .map(item => ({
              person: typeof item.person === "string" ? item.person : "",
              relation: typeof item.relation === "string" ? item.relation : "",
            }))
        : [],
    };
  }
  return form;
}

function sceneFieldEmpty(form, slotId) {
  if (slotId === "protagonist.displayName") return !form.displayName.trim();
  if (slotId === "protagonist.identity") return !form.identity.trim();
  if (slotId === "scene.location") return !form.location.trim();
  if (slotId === "scene.time") return !form.time.trim();
  if (slotId === "scene.situation") return !form.situation.trim();
  if (slotId === "cast.present") return !form.presentText.trim();
  if (slotId === "relationships") return form.relationships.length === 0;
  return false;
}

function fillEmptySceneFieldsFromExtraction(form, analysis) {
  const extraction = extractionFor(analysis);
  if (!extraction) return form;
  let next = form;
  for (const field of extraction.fields) {
    if (field.status !== "ready" || field.valueCandidates.length !== 1) continue;
    if (!sceneFieldEmpty(next, field.slotId)) continue;
    next = sceneFormWithCandidate(
      next,
      field.slotId,
      field.valueCandidates[0].value,
    );
  }
  return next;
}

function sceneFormFromExtraction(analysis) {
  return fillEmptySceneFieldsFromExtraction(emptySceneForm(), analysis);
}

function programDefaultSceneCandidates(programDefaults) {
  const values = isPlainObject(programDefaults?.values)
    ? programDefaults.values
    : {};
  const candidates = [];
  const pushText = (slotId, value) => {
    if (typeof value === "string" && value.trim()) {
      candidates.push({ slotId, value });
    }
  };
  pushText("protagonist.displayName", values.protagonist?.displayName);
  pushText("protagonist.identity", values.protagonist?.identity);
  pushText("scene.location", values.scene?.location);
  pushText("scene.time", values.scene?.time);
  pushText("scene.situation", values.scene?.situation);
  if (Array.isArray(values.cast)) {
    const cast = values.cast.filter(item =>
      typeof item === "string" && item.trim());
    if (cast.length) candidates.push({ slotId: "cast.present", value: cast });
  }
  if (Array.isArray(values.relationships)) {
    const relationships = values.relationships
      .filter(isPlainObject)
      .map(item => ({
        person: typeof item.person === "string" ? item.person : "",
        relation: typeof item.relation === "string" ? item.relation : "",
      }))
      .filter(item => item.person.trim() && item.relation.trim());
    if (relationships.length) {
      candidates.push({ slotId: "relationships", value: relationships });
    }
  }
  return candidates;
}

function mergeSceneExtraction(
  form,
  analysis,
  previousAutoValues = {},
  programDefaults = null,
) {
  const extraction = extractionFor(analysis);
  let next = form;
  const autoValues = { ...previousAutoValues };
  const changedSlots = [];
  const usedDefaultSlots = [];
  const extractionCandidates = (extraction?.fields || [])
    .filter(field => field.status === "ready"
      && field.valueCandidates.length === 1)
    .map(field => ({
      slotId: field.slotId,
      value: field.valueCandidates[0].value,
      fromProgramDefault: false,
    }));
  const candidates = [
    ...extractionCandidates,
    ...programDefaultSceneCandidates(programDefaults).map(candidate => ({
      ...candidate,
      fromProgramDefault: true,
    })),
  ];
  for (const candidate of candidates) {
    const previousAuto = previousAutoValues[candidate.slotId];
    const followsSource = previousAuto !== undefined
      && candidateIsApplied(next, candidate.slotId, previousAuto);
    if (!sceneFieldEmpty(next, candidate.slotId) && !followsSource) continue;
    autoValues[candidate.slotId] = candidate.value;
    if (candidateIsApplied(next, candidate.slotId, candidate.value)) continue;
    next = sceneFormWithCandidate(next, candidate.slotId, candidate.value);
    changedSlots.push(candidate.slotId);
    if (candidate.fromProgramDefault) {
      usedDefaultSlots.push(candidate.slotId);
    }
  }
  return { form: next, autoValues, changedSlots, usedDefaultSlots };
}

function sceneFormWithLocalCandidates(draft, analysis) {
  return draft
    ? sceneFormFromDraft(draft)
    : sceneFormFromExtraction(analysis);
}

function candidateIsApplied(form, slotId, value) {
  const candidateForm = sceneFormWithCandidate(emptySceneForm(), slotId, value);
  if (slotId === "cast.present") {
    return form.presentText === candidateForm.presentText;
  }
  if (slotId === "relationships") {
    const normalize = relationships => relationships
      .filter(item => item.person.trim() || item.relation.trim())
      .map(item => [item.person.trim(), item.relation.trim()]);
    return JSON.stringify(normalize(form.relationships))
      === JSON.stringify(normalize(candidateForm.relationships));
  }
  if (slotId === "protagonist.displayName") {
    return form.displayName === candidateForm.displayName;
  }
  if (slotId === "protagonist.identity") {
    return form.identity === candidateForm.identity;
  }
  if (slotId === "scene.location") return form.location === candidateForm.location;
  if (slotId === "scene.time") return form.time === candidateForm.time;
  if (slotId === "scene.situation") return form.situation === candidateForm.situation;
  return false;
}

function localExtractionCard(h, analysis) {
  const extraction = extractionFor(analysis);
  if (!extraction) return null;
  const counts = {
    ready: extraction.coverage.readySlots.length,
    ambiguous: extraction.coverage.ambiguousSlots.length,
    missing: extraction.coverage.missingSlots.length,
    unsupported: extraction.coverage.unsupportedSlots.length,
    needsAi: extraction.aiRequestPlan.neededSlotIds.length,
  };
  const requiredMissing = extraction.fields.filter(field =>
    field.required && field.status === "missing");
  const stats = [
    ["已解析", counts.ready, "ready"],
    ["待确认", counts.ambiguous, "ambiguous"],
    ["需要 AI", counts.needsAi, "ai"],
    ["未支持", counts.unsupported, "unsupported"],
  ];
  return h("section", {
    className: "flyleaf-flow__card flyleaf-flow__local-extraction",
    "data-local-extraction": "true",
  },
    h("header", { className: "flyleaf-flow__card-header" },
      h("div", null,
        h("span", { className: "flyleaf-flow__eyebrow" }, "LOCAL EXTRACTION"),
        h("h3", null, "先由本地规则读一遍"),
        h("p", null,
          "这些候选来自卡片字段、开场和已选世界书条目；不会调用模型，"
          + "也不会自动成为权威状态。",
        ),
      ),
      h("span", { className: "flyleaf-flow__card-meta" },
        counts.missing + " 个资料缺口",
      ),
    ),
    h("div", { className: "flyleaf-flow__card-body" },
      h("div", { className: "flyleaf-flow__local-stats" },
        stats.map(([label, value, tone]) =>
          h("article", {
            key: label,
            className: "flyleaf-flow__local-stat",
            "data-local-stat": tone,
          },
            h("strong", null, String(value)),
            h("span", null, label),
          ),
        ),
      ),
      h("p", { className: "flyleaf-flow__local-summary" },
        counts.needsAi
          ? "本地解析已完成大部分字段；仍有 " + counts.needsAi
            + " 个槽位可能在后续阶段请求 AI，本页不会发起调用。"
          : "当前没有需要进入 AI 的槽位；未检测项仍可在下一阶段手动补充。",
      ),
      h("div", {
        className: "flyleaf-flow__ai-budget",
        "data-ai-budget": "true",
      },
        h("span", null, "AI 残差预算"),
        h("strong", null,
          counts.needsAi + " 槽位 · 预计 "
            + (extraction.aiRequestPlan.estimatedInputChars || 0) + " 字符",
        ),
        h("small", null,
          "保存起始包后可请求；只发送缺失或模糊字段的最小证据。",
        ),
      ),
      requiredMissing.length
        ? h("p", { className: "flyleaf-flow__local-gap" },
            "仍缺必填：" + requiredMissing.map(field => field.label).join("、"),
          )
        : h("p", { className: "flyleaf-flow__local-gap is-ready" },
            "本地证据已覆盖全部必填槽位，仍需你在起始包中确认。",
          ),
      h("details", { className: "flyleaf-flow__details flyleaf-flow__local-details" },
        h("summary", null, "查看字段、候选和短证据"),
        h("div", { className: "flyleaf-flow__details-body" },
          h("div", { className: "flyleaf-flow__local-fields" },
            extraction.fields.map(field => {
              const firstEvidence = field.evidenceRefs[0] || null;
              return h("article", {
                key: field.slotId,
                className: "flyleaf-flow__local-field",
                "data-local-field": field.slotId,
                "data-status": field.status,
              },
                h("div", { className: "flyleaf-flow__local-field-head" },
                  h("span", { className: "flyleaf-flow__local-field-title" },
                    h("strong", null, field.label),
                    h("small", null, field.slotId),
                  ),
                  h("span", {
                    className: "flyleaf-flow__status",
                    "data-status": field.status,
                  }, extractionStatusLabel(field.status)),
                ),
                h("p", { className: "flyleaf-flow__local-candidates" },
                  field.valueCandidates.length
                    ? field.valueCandidates
                        .slice(0, 2)
                        .map(candidate => localCandidateSummary(
                          field.slotId,
                          candidate.value,
                        ))
                        .filter(Boolean)
                        .join("；")
                    : field.requiresAi
                      ? "本地证据不足，后续可由 AI 补候选。"
                      : "本地没有候选，保留为缺口。",
                ),
                firstEvidence
                  ? h("p", { className: "flyleaf-flow__local-evidence" },
                      h("span", null,
                        EXTRACTION_ORIGIN_LABELS[field.origin] || field.origin,
                      ),
                      " · ",
                      firstEvidence.excerpt
                        || firstEvidence.title
                        || firstEvidence.label
                        || "已保留来源引用",
                    )
                  : null,
              );
            }),
          ),
        ),
      ),
    ),
  );
}

function categoryCards(h, analysis) {
  const style = analysis.styleProfile;
  const bases = Array.isArray(style.worldBases) ? style.worldBases : [];
  const primary = bases[0] || {
    id: "unknown",
    label: "混合 / 未知",
    confidence: 0,
    matched: [],
    evidence: [],
    reason: "没有足够的风格证据。",
  };
  const secondary = bases[1] || null;
  const traits = Array.isArray(style.traits) ? style.traits : [];
  const tone = Array.isArray(style.tone) ? style.tone : [];
  const focus = Array.isArray(style.playFocus) ? style.playFocus : [];
  return h("div", { className: "flyleaf-flow__bento" },
    h("article", { className: "flyleaf-flow__bento-card is-hero" },
      h("div", null,
        h("span", { className: "flyleaf-flow__bento-label" }, "WORLD FOUNDATION"),
        h("h3", null, primary.label || "未知世界"),
        secondary
          ? h("p", null, "辅以 " + secondary.label + " 的线索")
          : null,
      ),
      h("div", null,
        h("span", { className: "flyleaf-flow__bento-score" }, percent(primary.confidence)),
        h("p", null, "风格只是阅读入口，不会自动决定可用开局能力。"),
      ),
    ),
    h("article", { className: "flyleaf-flow__bento-card" },
      h("span", { className: "flyleaf-flow__bento-label" }, "TONE"),
      h("h4", null, tone[0]?.label || "语气待确认"),
      h("p", null, tone.slice(0, 2).map(item => item.label).join(" · ") || "没有明显语气证据"),
    ),
    h("article", { className: "flyleaf-flow__bento-card" },
      h("span", { className: "flyleaf-flow__bento-label" }, "PLAY FOCUS"),
      h("h4", null, focus[0]?.label || "玩法待确认"),
      h("div", { className: "flyleaf-flow__tags" },
        focus.slice(0, 3).map(item => h("span", {
          key: item.id,
          className: "flyleaf-flow__tag",
        }, item.label)),
      ),
    ),
    h("article", { className: "flyleaf-flow__bento-card is-wide" },
      h("span", { className: "flyleaf-flow__bento-label" }, "WORLD TRAITS"),
      h("div", { className: "flyleaf-flow__tags" },
        traits.length
          ? traits.slice(0, 5).map(item => h("span", {
              key: item.id,
              className: "flyleaf-flow__tag",
            }, item.label))
          : h("span", { className: "flyleaf-flow__tag" }, "未检测到突出特征"),
      ),
    ),
    h("article", { className: "flyleaf-flow__bento-card is-full" },
      h("span", { className: "flyleaf-flow__bento-label" }, "从哪里读出来"),
      primary.evidence?.length
        ? h("ul", { className: "flyleaf-flow__evidence" },
            primary.evidence.slice(0, 3).map((evidence, index) =>
              h("li", { key: evidence.entryId || evidence.title || index },
                h("strong", null, evidence.title || "来源证据"),
                evidence.matched?.length ? " · " + evidence.matched.join("、") : "",
              ),
            ),
          )
        : h("p", null, primary.reason || "当前没有形成可展示的证据链。"),
    ),
  );
}

function selectedOpeningBindingCard(h, analysis) {
  const preset = selectedOpeningPreset(analysis);
  if (!preset) return null;
  const stateSeed = preset.stateSeed || {};
  const facts = openingBindingFacts(preset);
  const usable = ["narrative", "midstory"].includes(preset.kind);
  return h("section", {
    className: "flyleaf-flow__card flyleaf-flow__selected-opening",
    "data-opening-binding": preset.presetId,
    "data-opening-kind": preset.kind,
  },
    h("header", { className: "flyleaf-flow__card-header" },
      h("div", null,
        h("span", { className: "flyleaf-flow__eyebrow" }, "BOUND OPENING"),
        h("h3", null, preset.label || "未命名开场"),
        h("p", null,
          usable
            ? "Stage 03 的舞台事实只从这一段完整正文和它的预设证据中解析。"
            : "这不是正式叙事开场；不会用封面、问询或工坊文本生成舞台事实。",
        ),
      ),
      h("span", {
        className: "flyleaf-flow__opening-impact",
        "data-impact": preset.impactLevel,
      }, preset.impactLevel),
    ),
    h("div", { className: "flyleaf-flow__card-body" },
      h("div", { className: "flyleaf-flow__opening-badges" },
        h("span", { className: "flyleaf-flow__opening-badge" },
          OPENING_KIND_LABELS[preset.kind] || preset.kind || "待判断",
        ),
        h("span", { className: "flyleaf-flow__opening-badge" },
          OPENING_ELIGIBILITY_LABELS[preset.newGameEligibility]
            || "资格未知",
        ),
        h("span", { className: "flyleaf-flow__opening-badge" },
          "状态 " + (OPENING_STATE_LABELS[stateSeed.kind] || "无结构化状态"),
        ),
      ),
      facts.length
        ? h("div", { className: "flyleaf-flow__opening-facts" },
            facts.map((fact, index) =>
              h("span", {
                key: fact + ":" + index,
                className: "flyleaf-flow__opening-fact",
              }, fact)),
          )
        : null,
      !usable
        ? h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
            "请返回 Stage 02 选择正式叙事开场，或保留本页手动填写的值。",
          )
        : preset.requiresUserReview
          ? h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
              "这个开场需要复查；当前不会被自动替换，也不会覆盖玩家已确认值。",
            )
          : null,
    ),
  );
}

function boundOpeningCard(h, context, onBackToAnalysis) {
  const boundOpening = context?.boundOpening || null;
  const compactLabel = String(boundOpening?.label || "")
    .replace(/\s+/g, " ")
    .trim();
  const shortLabel = compactLabel.length > 36
    ? compactLabel.slice(0, 35) + "…"
    : compactLabel;
  return h("section", {
    className: "flyleaf-flow__card",
    "data-bound-opening-card": boundOpening ? "ready" : "missing",
    "data-bound-opening-id": boundOpening?.openingId || "",
  },
    h("header", { className: "flyleaf-flow__card-header" },
      h("div", null,
        h("span", { className: "flyleaf-flow__eyebrow" }, "BOUND OPENING"),
        h("h3", null, "本局绑定开场"),
        h("p", null,
          boundOpening
            ? "只读。作者开场在 Page 2 选定，本页不会再次选择或切换来源。"
            : "当前没有本局绑定开场；card 和 rewrite 不会回退到其他开场。",
        ),
      ),
      h("span", {
        className: "flyleaf-flow__status",
        "data-status": boundOpening ? "ready" : "missing",
      }, boundOpening ? "已绑定" : "未绑定"),
    ),
    h("div", { className: "flyleaf-flow__card-body" },
      boundOpening
        ? h("div", null,
            h("strong", {
              title: compactLabel || "未命名开场",
              "data-bound-opening-label": "true",
            }, shortLabel || "未命名开场"),
            h("dl", { className: "flyleaf-flow__summary-list" },
              h("div", null,
                h("dt", null, "Content digest"),
                h("dd", null, boundOpening.contentDigest.slice(0, 19) + "…"),
              ),
              h("div", null,
                h("dt", null, "Preset digest"),
                h("dd", null, boundOpening.presetDigest.slice(0, 19) + "…"),
              ),
            ),
          )
        : h("p", {
            className: "flyleaf-flow__save-notice flyleaf-flow__warning",
            role: "status",
            "data-bound-opening-missing": "true",
          }, "请返回 Page 2 重新选择作者开场，再回到起始包和开场白。"),
      h("button", {
        type: "button",
        className: "flyleaf-flow__inline-action",
        "data-return-to-opening-source": "true",
        onClick: onBackToAnalysis,
      }, "返回 Page 2 更换作者开场"),
    ),
  );
}

function openingCatalogCard(h, analysis, {
  query,
  filterId,
  activeId,
  setQuery,
  setFilterId,
  setActiveId,
}) {
  const presets = openingPresetsFromAnalysis(analysis);
  const normalizedQuery = String(query || "")
    .trim()
    .toLocaleLowerCase("zh-Hans-CN");
  const filtered = presets.filter(preset =>
    openingFilterMatches(preset, filterId)
    && (
      !normalizedQuery
      || openingSearchText(preset).includes(normalizedQuery)
    ));
  const active = filtered.find(preset => preset.presetId === activeId)
    || filtered[0]
    || null;
  const confirmed = presets.find(preset => preset.presetId === activeId) || null;
  const selectedHidden = confirmed !== null
    && !filtered.some(preset => preset.presetId === confirmed.presetId);
  const filters = openingCatalogFilters(presets);

  const row = preset => h("button", {
    key: preset.presetId,
    type: "button",
    className: "flyleaf-flow__opening-row",
    "data-opening-id": preset.presetId,
    "data-selected": activeId === preset.presetId ? "true" : "false",
    "aria-pressed": activeId === preset.presetId ? "true" : "false",
    onClick: () => setActiveId(preset.presetId),
  },
    h("span", {
      className: "flyleaf-flow__opening-impact",
      "data-impact": preset.impactLevel,
      "aria-label": "影响等级 " + preset.impactLevel,
    }, preset.impactLevel),
    h("span", { className: "flyleaf-flow__opening-copy" },
      h("span", { className: "flyleaf-flow__opening-meta" },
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
      openingBindingFacts(preset).length
        ? h("span", { className: "flyleaf-flow__opening-facts" },
            openingBindingFacts(preset).map((fact, index) =>
              h("span", {
                key: fact + ":" + index,
                className: "flyleaf-flow__opening-fact",
              }, fact)),
          )
        : null,
    ),
  );

  const detail = preset => {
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
    const reasons = openingReasonLabels(preset);
    return h("article", {
      className: "flyleaf-flow__opening-detail",
      "data-opening-detail": preset.presetId,
    },
      h("h4", null, preset.label || "未命名开场"),
      h("p", { className: "flyleaf-flow__save-notice" },
        activeId === preset.presetId
          ? "本局将使用这一段作者开场。继续后会按它的完整正文解析 Stage 03 事实。"
          : "点击左侧条目切换本局开场。",
      ),
      h("p", null, preset.preview || "当前开场没有可用预览。"),
      h("div", { className: "flyleaf-flow__opening-badges" },
        h("span", { className: "flyleaf-flow__opening-badge" },
          "影响 " + preset.impactLevel),
        h("span", {
          className: "flyleaf-flow__opening-badge",
          "data-tone": preset.newGameEligibility === "eligible"
            ? "ready"
            : preset.newGameEligibility === "ineligible"
              ? "blocked"
              : "review",
        },
          OPENING_ELIGIBILITY_LABELS[preset.newGameEligibility]
            || "资格未知",
        ),
        h("span", { className: "flyleaf-flow__opening-badge" },
          "分类置信度 " + percent(preset.confidence),
        ),
      ),
      h("dl", { className: "flyleaf-flow__opening-detail-grid" },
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
      h("h5", { className: "flyleaf-flow__opening-subhead" }, "STATE SEED"),
      h("p", null,
        (OPENING_STATE_LABELS[stateSeed.kind] || "无结构化状态")
        + " · " + (stateSeed.valueCount ?? 0) + " 个路径"
        + (stateSeed.rawDigest
          ? " · " + stateSeed.rawDigest.slice(0, 15) + "…"
          : ""),
      ),
      reasons.length
        ? h("div", null,
            h("h5", { className: "flyleaf-flow__opening-subhead" }, "REVIEW"),
            h("ul", { className: "flyleaf-flow__opening-issues" },
              reasons.map((label, index) => h("li", {
                key: label + ":" + index,
                "data-severity": preset.requiresUserReview
                  ? "warning"
                  : "info",
              }, label)),
            ),
          )
        : null,
      dependencyChecks.length
        ? h("div", null,
            h("h5", { className: "flyleaf-flow__opening-subhead" }, "DEPENDENCIES"),
            h("ul", { className: "flyleaf-flow__opening-issues" },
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
      worldbookRefs.length
        ? h("div", null,
            h("h5", { className: "flyleaf-flow__opening-subhead" }, "WORLDBOOK"),
            h("ul", { className: "flyleaf-flow__opening-refs" },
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
      relationships.length
        ? h("div", null,
            h("h5", { className: "flyleaf-flow__opening-subhead" }, "RELATIONSHIPS"),
            h("ul", { className: "flyleaf-flow__opening-issues" },
              relationships.slice(0, 6).map((relationship, index) =>
                h("li", { key: relationship.person + ":" + index },
                  relationship.person + " · " + relationship.relation,
                )),
            ),
          )
        : null,
      h("p", { className: "flyleaf-flow__opening-note" },
        "选中的开场会成为 Stage 03 的唯一正文事实源；起始包字段仍由玩家确认， 不会把封面或问询文本当成叙事。",
      ),
    );
  };

  return h("section", {
    className: "flyleaf-flow__card",
    "data-opening-catalog": analysis.openingCatalog?.catalogId || "",
  },
    h("header", { className: "flyleaf-flow__card-header" },
      h("div", null,
        h("span", { className: "flyleaf-flow__eyebrow" }, "OPENING SELECTION"),
        h("h3", null, "选择这一局的作者开场"),
        h("p", null,
          "按人物、地点、时间、状态种子和世界书依赖检索作者开场。"
          + "选中的开场会随 Stage 03 请求一起提交，不会默认使用第一段。",
        ),
      ),
      h("span", {
        className: "flyleaf-flow__card-meta",
        title: confirmed
          ? confirmed.label || "未命名开场"
          : presets.length + " 个开场",
      }, confirmed ? "已选" : presets.length + " 个开场"),
    ),
    h("div", { className: "flyleaf-flow__card-body" },
      presets.length
        ? h("div", null,
            h("div", { className: "flyleaf-flow__opening-tools" },
              h("input", {
                type: "search",
                className: "flyleaf-flow__opening-search",
                value: query,
                placeholder: "搜索人物、地点、时间、关系或世界书…",
                "aria-label": "搜索开场",
                onChange: event =>
                  setQuery(String(event?.target?.value ?? "")),
              }),
              h("div", {
                className: "flyleaf-flow__opening-filters",
                "aria-label": "开场筛选",
              },
                filters.map(filter => h("button", {
                  key: filter.id,
                  type: "button",
                  className: "flyleaf-flow__opening-filter",
                  "aria-pressed": filterId === filter.id ? "true" : "false",
                  onClick: () => setFilterId(filter.id),
                }, filter.label + " " + filter.count)),
              ),
            ),
            h("p", {
              className: "flyleaf-flow__opening-count",
              "data-filtered-opening-count": String(filtered.length),
            },
              "当前显示 " + filtered.length + " / " + presets.length
              + " 个开场。列表可滚动，右侧只展示当前条目的预检详情。",
            ),
            selectedHidden
              ? h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
                  "当前已选开场不在筛选结果中；它仍会作为本局绑定，清空搜索或切回“全部”即可查看。",
                )
              : null,
            filtered.length
              ? h("div", { className: "flyleaf-flow__opening-workspace" },
                  h("div", {
                    className: "flyleaf-flow__opening-list",
                    "data-opening-list": "true",
                  },
                    filtered.map(row),
                  ),
                  detail(active),
                )
              : h("p", { className: "flyleaf-flow__hint" },
                  "没有符合当前搜索或筛选条件的开场。可以清空搜索词，或切回“全部”。",
                ),
          )
        : h("p", { className: "flyleaf-flow__hint" },
            "当前卡没有可用开场。后续仍可在 Stage 04 使用完全自定义开场。",
          ),
    ),
  );
}

function sceneValuesFromForm(form) {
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

function sceneSummaryLeadNodes(h, {
  name,
  identity,
  time,
  location,
} = {}) {
  const displayName = typeof name === "string" ? name.trim() : "";
  const playerIdentity = typeof identity === "string" ? identity.trim() : "";
  const sceneTime = typeof time === "string" ? time.trim() : "";
  const sceneLocation = typeof location === "string" ? location.trim() : "";
  const identityNodes = playerIdentity
    ? [h("strong", null, " · " + playerIdentity)]
    : [];
  if (displayName && sceneTime && sceneLocation) {
    return [
      "你将作为 ",
      h("strong", null, displayName),
      ...identityNodes,
      "，在 ",
      h("strong", null, sceneTime),
      " 的 ",
      h("strong", null, sceneLocation),
      " 开始。",
    ];
  }
  if (displayName && sceneLocation) {
    return [
      "你将作为 ",
      h("strong", null, displayName),
      ...identityNodes,
      "，在 ",
      h("strong", null, sceneLocation),
      " 开始。",
    ];
  }
  if (displayName && sceneTime) {
    return [
      "你将作为 ",
      h("strong", null, displayName),
      ...identityNodes,
      "，于 ",
      h("strong", null, sceneTime),
      " 开始。",
    ];
  }
  if (displayName) {
    return [
      "你将作为 ",
      h("strong", null, displayName),
      ...identityNodes,
      " 开始这一局。",
    ];
  }
  if (sceneTime && sceneLocation) {
    return [
      "这一局将在 ",
      h("strong", null, sceneTime),
      " 的 ",
      h("strong", null, sceneLocation),
      " 开始。",
    ];
  }
  if (sceneLocation) {
    return [
      "这一局将在 ",
      h("strong", null, sceneLocation),
      " 开始。",
    ];
  }
  if (sceneTime) {
    return [
      "这一局将在 ",
      h("strong", null, sceneTime),
      " 开始。",
    ];
  }
  return ["这一局的开场信息仍待确认。"];
}

function safeRuntimeAssetUrl(value) {
  if (typeof value !== "string"
    || value.length > 2048
    || value.includes("..")
    || value.includes("\\")
    || !/^\/api\/dsh-tavern\/[A-Za-z0-9._~!$&'()*+,;=:@%/?#-]{1,2000}$/u.test(value)) {
    return "";
  }
  return value;
}

function emptySceneForm() {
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

function sceneFieldValue(values, path) {
  return path.split(".").reduce(
    (current, segment) => current && current[segment],
    values,
  );
}

const SCENE_SECTION_GROUPS = Object.freeze([
  Object.freeze({
    id: "core",
    label: "基础起始包",
    description: "先确定谁、在哪里，以及开场时正在发生什么。",
  }),
]);

const SCENE_SECTION_DEFINITIONS = Object.freeze([
  Object.freeze({
    id: "protagonist",
    groupId: "core",
    index: "01",
    eyebrow: "PROTAGONIST",
    title: "这一局的你",
    description: "只定义开场时玩家是谁，不复制人物卡里的人物目录。",
    requiredFields: Object.freeze([
      Object.freeze({ path: "protagonist.displayName", label: "玩家称呼" }),
    ]),
    summary(values) {
      const name = values.protagonist.displayName.trim();
      const identity = values.protagonist.identity.trim();
      if (!name) return "先确定这一局如何称呼你";
      return identity ? name + " · " + identity : name;
    },
  }),
  Object.freeze({
    id: "scene",
    groupId: "core",
    index: "02",
    eyebrow: "SCENE",
    title: "时间、地点与正在发生的事",
    description: "一句话情境是状态摘要，不是叙事开场。",
    requiredFields: Object.freeze([
      Object.freeze({ path: "scene.location", label: "开场地点" }),
      Object.freeze({ path: "scene.situation", label: "开局情境" }),
    ]),
    summary(values) {
      const time = values.scene.time.trim();
      const place = values.scene.location.trim() || "地点待确认";
      return (time ? time + " · " : "")
        + place
        + (values.scene.situation.trim() ? " · 情境已填写" : " · 情境待补充");
    },
  }),
  Object.freeze({
    id: "cast",
    groupId: "core",
    index: "03",
    eyebrow: "CAST",
    title: "谁在这一幕里",
    description: "只写开场真正需要的人物和关系，不导入完整人物列表。",
    requiredFields: Object.freeze([]),
    hasData(values) {
      return values.cast.present.length > 0 || values.relationships.length > 0;
    },
    summary(values) {
      const castCount = values.cast.present.length;
      const relationshipCount = values.relationships.length;
      return castCount || relationshipCount
        ? castCount + " 位在场人物 · " + relationshipCount + " 条初始关系"
        : "可留空，也可以先指定少量人物与关系";
    },
  }),
]);

const STARTING_PACKAGE_SECTION_DEFINITIONS = Object.freeze([
  Object.freeze({
    id: "protagonist",
    index: "01",
    eyebrow: "PROTAGONIST",
    title: "这一局的你",
    description: "只记录玩家在本局第 0 回合是谁，不复制人物卡目录。",
    requiredFields: Object.freeze([
      Object.freeze({ path: "protagonist.displayName", label: "玩家称呼" }),
    ]),
    summary(values) {
      const name = values.protagonist.displayName.trim();
      const identity = values.protagonist.identity.trim();
      if (!name) return "先确定这一局如何称呼你";
      return identity ? name + " · " + identity : name;
    },
  }),
  Object.freeze({
    id: "scene",
    index: "02",
    eyebrow: "SCENE",
    title: "落点与初始情境",
    description: "地点、时间和一句话情境；开场正文仍在 Stage 4。",
    requiredFields: Object.freeze([
      Object.freeze({ path: "scene.location", label: "开场地点" }),
      Object.freeze({ path: "scene.situation", label: "开局情境" }),
    ]),
    summary(values) {
      const place = values.scene.location.trim() || "地点待确认";
      return (values.scene.time.trim() ? values.scene.time.trim() + " · " : "")
        + place
        + (values.scene.situation.trim() ? " · 情境已填写" : " · 情境待补充");
    },
  }),
  Object.freeze({
    id: "cast",
    index: "03",
    eyebrow: "CAST",
    title: "谁在这一幕里",
    description: "只列开场真正需要出现的人物，不导入完整人物列表。",
    requiredFields: Object.freeze([]),
    hasData(values) {
      return values.cast.present.length > 0;
    },
    summary(values) {
      return values.cast.present.length
        ? values.cast.present.length + " 位在场人物"
        : "可留空，也可以先指定少量人物";
    },
  }),
  Object.freeze({
    id: "relationships",
    index: "04",
    eyebrow: "RELATIONSHIPS",
    title: "初始关系",
    description: "记录玩家与少量关键人物的初始关系，不创建人物库。",
    requiredFields: Object.freeze([]),
    hasData(values) {
      return values.relationships.length > 0;
    },
    summary(values) {
      return values.relationships.length
        ? values.relationships.length + " 条初始关系"
        : "可留空，后续由剧情建立";
    },
  }),
]);

const SCENE_REQUIRED_FIELDS = Object.freeze(
  SCENE_SECTION_DEFINITIONS.flatMap(section => section.requiredFields),
);

const STARTING_PACKAGE_REQUIRED_FIELDS = Object.freeze(
  STARTING_PACKAGE_SECTION_DEFINITIONS.flatMap(section => section.requiredFields),
);

function startingPackageSectionMissingFields(section, values) {
  return section.requiredFields.filter((field) => {
    const value = sceneFieldValue(values, field.path);
    return typeof value !== "string" || !value.trim();
  });
}

function startingPackageSectionStatus(section, values, missingFields) {
  if (missingFields.length > 0) {
    return { tone: "needs-input", label: "需补充 " + missingFields.length };
  }
  if (section.requiredFields.length > 0
    || section.hasData?.(values) === true) {
    return { tone: "ready", label: "已填写" };
  }
  return { tone: "optional", label: "可选" };
}

function sceneSectionMissingFields(section, values) {
  return section.requiredFields.filter((field) => {
    const value = sceneFieldValue(values, field.path);
    return typeof value !== "string" || !value.trim();
  });
}

function sceneSectionStatus(section, values, missingFields) {
  if (missingFields.length > 0) {
    return {
      tone: "needs-input",
      label: "需补充 " + missingFields.length,
    };
  }
  if (section.requiredFields.length > 0
    || section.hasData?.(values) === true) {
    return { tone: "ready", label: "已填写" };
  }
  return { tone: "optional", label: "可选" };
}

function sceneFormFromDraft(draft) {
  if (!draft) return emptySceneForm();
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

function sceneFormFromStartingPackageCore(core) {
  if (!isPlainObject(core)) return emptySceneForm();
  return {
    displayName: typeof core.protagonist?.displayName === "string"
      ? core.protagonist.displayName
      : "",
    identity: typeof core.protagonist?.identity === "string"
      ? core.protagonist.identity
      : "",
    location: typeof core.scene?.location === "string"
      ? core.scene.location
      : "",
    time: typeof core.scene?.time === "string" ? core.scene.time : "",
    situation: typeof core.scene?.situation === "string"
      ? core.scene.situation
      : "",
    presentText: Array.isArray(core.cast?.present)
      ? core.cast.present.filter(item => typeof item === "string").join("\n")
      : "",
    relationships: Array.isArray(core.relationships)
      ? core.relationships
          .filter(isPlainObject)
          .map(relationship => ({
            person: typeof relationship.person === "string"
              ? relationship.person
              : "",
            relation: typeof relationship.relation === "string"
              ? relationship.relation
              : "",
          }))
      : [],
  };
}

function startingPackageCoreFromForm(form) {
  return sceneValuesFromForm(form);
}

function completedRequired(values) {
  return SCENE_REQUIRED_FIELDS.filter((field) => {
    const value = sceneFieldValue(values, field.path);
    return typeof value === "string" && value.trim();
  }).length;
}

function sceneValuesEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function moduleFieldLabel(field) {
  const path = field.path.split(".").pop() || field.path;
  return path
    .replace(/[-_]+/g, " ")
    .replace(/\b[a-z]/g, letter => letter.toUpperCase());
}

function moduleFieldHint(field) {
  if (field.enum) return "可选值：" + field.enum.join("、");
  if (field.type === "array") return "每行一项，或粘贴 JSON 数组";
  if (field.type === "object") return "填写 JSON 对象";
  if (field.type === "number" || field.type === "integer") {
    return field.minimum !== undefined || field.maximum !== undefined
      ? "范围 " + (field.minimum ?? "−∞") + " ～ " + (field.maximum ?? "∞")
      : "数字";
  }
  if (field.type === "boolean") return "未填写、是或否";
  return field.maxLength ? "最多 " + field.maxLength + " 字符" : "文本";
}

function moduleRawValue(field, value) {
  if (value === undefined) return "";
  if (field.type === "array" && Array.isArray(value)) {
    return value.every(item => typeof item === "string")
      ? value.join("\n")
      : JSON.stringify(value, null, 2);
  }
  if (field.type === "object" && isPlainObject(value)) {
    return JSON.stringify(value, null, 2);
  }
  if (field.type === "boolean") return value ? "true" : "false";
  return String(value);
}

function moduleFormFromCapability(capability, draft) {
  const savedById = new Map(
    (draft?.modules || []).map(module => [module.moduleId, module]),
  );
  const result = {};
  for (const module of capability?.modules || []) {
    const saved = savedById.get(module.moduleId);
    const savedValues = isPlainObject(saved?.values) ? saved.values : {};
    const raw = {};
    for (const field of module.fields || []) {
      raw[field.path] = moduleRawValue(field, savedValues[field.path]);
    }
    result[module.moduleId] = {
      enabled: module.required === true
        || (saved ? saved.enabled === true : false),
      raw,
    };
  }
  return result;
}

function moduleFormEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function moduleFieldValue(field, raw) {
  const value = typeof raw === "string" ? raw : "";
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  if (field.type === "string") return value;
  if (field.type === "boolean") {
    if (trimmed === "true") return true;
    if (trimmed === "false") return false;
    throw flowError(
      "OPENING_FLOW_MODULE_FIELD_INVALID",
      "“" + moduleFieldLabel(field) + "”只能填写 true 或 false",
    );
  }
  if (field.type === "number" || field.type === "integer") {
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric)
      || (field.type === "integer" && !Number.isSafeInteger(numeric))) {
      throw flowError(
        "OPENING_FLOW_MODULE_FIELD_INVALID",
        "“" + moduleFieldLabel(field) + "”必须是"
          + (field.type === "integer" ? "整数" : "数字"),
      );
    }
    return numeric;
  }
  if (field.type === "array") {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
    return value
      .split(/\r?\n/)
      .map(item => item.trim())
      .filter(Boolean);
  }
  if (field.type === "object") {
    let parsed;
    try {
      parsed = JSON.parse(value);
    } catch {
      throw flowError(
        "OPENING_FLOW_MODULE_FIELD_INVALID",
        "“" + moduleFieldLabel(field) + "”必须是有效的 JSON 对象",
      );
    }
    if (!isPlainObject(parsed)) {
      throw flowError(
        "OPENING_FLOW_MODULE_FIELD_INVALID",
        "“" + moduleFieldLabel(field) + "”必须是 JSON 对象",
      );
    }
    return parsed;
  }
  return value;
}

function modulesFromForm(capability, formModules) {
  if (!capability) return [];
  const result = [];
  for (const module of capability.modules || []) {
    const form = formModules?.[module.moduleId];
    if (!form) continue;
    const values = {};
    for (const field of module.fields || []) {
      const parsed = moduleFieldValue(field, form.raw?.[field.path] ?? "");
      if (parsed !== undefined) values[field.path] = parsed;
    }
    result.push({
      moduleId: module.moduleId,
      moduleVersion: module.moduleVersion,
      enabled: form.enabled === true,
      values,
    });
  }
  return result;
}

function emptyStartingPackageForm() {
  return {
    core: emptySceneForm(),
    modules: {},
  };
}

function defaultOpeningForm(context) {
  const boundOpening = context.boundOpening;
  return boundOpening
    ? {
        mode: "card",
        sourceOpeningId: boundOpening.openingId,
        content: boundOpening.content,
      }
    : {
        mode: "custom",
        sourceOpeningId: null,
        content: "",
      };
}

function openingDraftBindingConflict(draft, context) {
  if (!draft || draft.mode === "custom") return false;
  const boundOpening = context.boundOpening;
  if (!boundOpening || draft.sourceOpeningId !== boundOpening.openingId) {
    return true;
  }
  return (draft.mode === "card" && draft.content !== boundOpening.content)
    || (typeof draft.sourceContentDigest === "string"
    && draft.sourceContentDigest !== boundOpening.contentDigest)
    || (typeof draft.sourcePresetDigest === "string"
      && draft.sourcePresetDigest !== boundOpening.presetDigest);
}

function openingFormFromDraft(draft, context) {
  if (!draft || openingDraftBindingConflict(draft, context)) {
    return defaultOpeningForm(context);
  }
  return {
    mode: draft.mode,
    sourceOpeningId: draft.sourceOpeningId,
    content: draft.content,
  };
}

function openingValuesFromForm(form) {
  return {
    mode: form.mode,
    sourceOpeningId: form.mode === "custom" ? null : form.sourceOpeningId,
    content: form.content,
  };
}

function openingSavedValues(draft) {
  if (!draft) return null;
  return openingValuesFromForm({
    mode: draft.mode,
    sourceOpeningId: draft.sourceOpeningId,
    content: draft.content,
  });
}

function validateOpeningDraftContext(value, gameId) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || value.gameId !== gameId
    || typeof value.analysisId !== "string"
    || !isPlainObject(value.card)
    || (value.selectedOpening !== undefined
      && value.selectedOpening !== null
      && (!isPlainObject(value.selectedOpening)
        || typeof value.selectedOpening.presetId !== "string"))
    || !isPlainObject(value.sceneDraft)
    || typeof value.sceneDraft.draftId !== "string"
    || !Number.isSafeInteger(value.sceneDraft.revision)
    || !isPlainObject(value.sceneDraft.values)
    || !(value.boundOpening === null
      || (isPlainObject(value.boundOpening)
        && typeof value.boundOpening.openingId === "string"
        && typeof value.boundOpening.label === "string"
        && typeof value.boundOpening.content === "string"
        && typeof value.boundOpening.contentDigest === "string"
        && typeof value.boundOpening.presetDigest === "string"))
    || (value.draft !== null && !isPlainObject(value.draft))
    || (value.staleReason !== null && typeof value.staleReason !== "string")) {
    throw flowError(
      "OPENING_FLOW_OPENING_INVALID",
      "开场白接口返回了无效结果",
    );
  }
  return value;
}

function validateAiCandidateContext(value, gameId) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || value.gameId !== gameId
    || typeof value.analysisId !== "string"
    || !isPlainObject(value.card)
    || !(value.candidateSet === null || isPlainObject(value.candidateSet))
    || !(value.staleReason === null || typeof value.staleReason === "string")
    || !isPlainObject(value.limits)) {
    throw flowError(
      "OPENING_FLOW_AI_INVALID",
      "AI 残差候选接口返回了无效结果",
    );
  }
  if (value.candidateSet !== null) {
    const set = value.candidateSet;
    if (typeof set.candidateSetId !== "string"
      || typeof set.inputDigest !== "string"
      || !Number.isSafeInteger(set.revision)
      || !Array.isArray(set.candidates)
      || set.candidates.some(candidate =>
        !isPlainObject(candidate)
        || typeof candidate.candidateId !== "string"
        || typeof candidate.targetSlotId !== "string"
        || !["pending", "accepted", "rejected"].includes(candidate.status)
        || !Object.prototype.hasOwnProperty.call(candidate, "value"))) {
      throw flowError(
        "OPENING_FLOW_AI_INVALID",
        "AI 残差候选集返回了无效结果",
      );
    }
  }
  return value;
}

function validateOpeningReviewContext(value, gameId) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || value.gameId !== gameId
    || typeof value.analysisId !== "string"
    || !isPlainObject(value.card)
    || !(value.sceneDraft === null || isPlainObject(value.sceneDraft))
    || !(value.startingPackageDraft === undefined
      || value.startingPackageDraft === null
      || isPlainObject(value.startingPackageDraft))
    || !(value.openingDraft === null || isPlainObject(value.openingDraft))
    || !(value.aiCandidateSet === null || isPlainObject(value.aiCandidateSet))
    || !isPlainObject(value.openingReview)
    || typeof value.openingReview.canFreeze !== "boolean"
    || !Array.isArray(value.openingReview.technical)
    || !Array.isArray(value.openingReview.narrative)
    || !Array.isArray(value.openingReview.info)
    || !(value.frozenOpening === null || isPlainObject(value.frozenOpening))
    || !(value.frozenStaleReason === null
      || typeof value.frozenStaleReason === "string")) {
    throw flowError(
      "OPENING_FLOW_REVIEW_INVALID",
      "开局审核接口返回了无效结果",
    );
  }
  return value;
}

function validateOpeningHandoffContext(value, gameId) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || value.gameId !== gameId
    || typeof value.analysisId !== "string"
    || !(value.frozenOpening === null || isPlainObject(value.frozenOpening))
    || !(value.frozenStaleReason === null
      || typeof value.frozenStaleReason === "string")
    || !(value.receipt === null || isPlainObject(value.receipt))
    || !(value.receiptStaleReason === null
      || typeof value.receiptStaleReason === "string")
    || !["blocked", "stale", "consumed", "unavailable", "ready"]
      .includes(value.status)
    || !(value.reason === null || typeof value.reason === "string")
    || !(value.adapter === null || isPlainObject(value.adapter))
    || !(value.hostHandoffAvailable === undefined
      || typeof value.hostHandoffAvailable === "boolean")
    || !Array.isArray(value.availableAdapters)) {
    throw flowError(
      "OPENING_FLOW_HANDOFF_INVALID",
      "引擎交接接口返回了无效结果",
    );
  }
  return value;
}

function terminalProjectionText(value, label, maxLength, multiline = false) {
  if (typeof value !== "string") {
    throw flowError(
      "SCENE_RUNTIME_RESPONSE_INVALID",
      "终端投影的 " + label + " 必须是文本",
    );
  }
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  const pattern = multiline
    ? /[\u0000-\u0008\u000b-\u001f\u007f<>]/u
    : /[\u0000-\u001f\u007f<>]/u;
  if (!normalized || normalized.length > maxLength || pattern.test(normalized)) {
    throw flowError(
      "SCENE_RUNTIME_RESPONSE_INVALID",
      "终端投影的 " + label + " 无效",
    );
  }
  return normalized;
}

function validateRuntimeTerminalProjection(value) {
  if (value === null || value === undefined) return null;
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || !Array.isArray(value.contacts)
    || value.contacts.length > 16
    || !Array.isArray(value.messages)
    || value.messages.length > 32
    || Object.keys(value).some(key =>
      !["schemaVersion", "contacts", "messages"].includes(key))) {
    throw flowError(
      "SCENE_RUNTIME_RESPONSE_INVALID",
      "终端投影字段不完整或超出上限",
    );
  }
  const identifier = /^[a-z][a-z0-9._-]{0,63}$/;
  const contactIds = new Set();
  const contacts = value.contacts.map(contact => {
    if (!isPlainObject(contact)
      || Object.keys(contact).some(key =>
        !["contactId", "displayName"].includes(key))
      || typeof contact.contactId !== "string"
      || !identifier.test(contact.contactId)
      || contactIds.has(contact.contactId)) {
      throw flowError(
        "SCENE_RUNTIME_RESPONSE_INVALID",
        "终端联系人投影无效或重复",
      );
    }
    contactIds.add(contact.contactId);
    return {
      contactId: contact.contactId,
      displayName: terminalProjectionText(
        contact.displayName,
        "联系人名称",
        80,
      ),
    };
  });
  const messageIds = new Set();
  const messages = value.messages.map(message => {
    const allowed = new Set([
      "messageId",
      "contactId",
      "direction",
      "text",
      "time",
      "turn",
    ]);
    const required = ["messageId", "contactId", "direction", "text"];
    if (!isPlainObject(message)
      || Object.keys(message).some(key => !allowed.has(key))
      || required.some(key => !Object.hasOwn(message, key))
      || typeof message.messageId !== "string"
      || !identifier.test(message.messageId)
      || messageIds.has(message.messageId)
      || typeof message.contactId !== "string"
      || !contactIds.has(message.contactId)
      || !["incoming", "outgoing"].includes(message.direction)
      || (message.turn !== undefined
        && (!Number.isSafeInteger(message.turn) || message.turn < 0))) {
      throw flowError(
        "SCENE_RUNTIME_RESPONSE_INVALID",
        "终端通讯消息投影无效或引用未知联系人",
      );
    }
    messageIds.add(message.messageId);
    return {
      messageId: message.messageId,
      contactId: message.contactId,
      direction: message.direction,
      text: terminalProjectionText(message.text, "消息正文", 1000, true),
      ...(message.time === undefined
        ? {}
        : {
            time: terminalProjectionText(message.time, "消息时间", 40),
          }),
      ...(message.turn === undefined ? {} : { turn: message.turn }),
    };
  });
  return {
    schemaVersion: 1,
    contacts,
    messages,
  };
}

function validateSceneRuntimeEnvelope(value, gameId) {
  if (!isPlainObject(value)
    || value.schemaVersion !== 1
    || value.gameId !== gameId
    || typeof value.available !== "boolean") {
    throw flowError(
      "SCENE_RUNTIME_RESPONSE_INVALID",
      "场景 Runtime 返回了无效结果",
    );
  }
  if (value.available === false) {
    if (value.session !== null) {
      throw flowError(
        "SCENE_RUNTIME_RESPONSE_INVALID",
        "不可用的场景 Runtime 不应返回 Session",
      );
    }
    return value;
  }
  const session = value.session;
  if (!isPlainObject(session)
    || session.schemaVersion !== 1
    || session.gameId !== gameId
    || session.available !== true
    || !Number.isSafeInteger(session.revision)
    || session.revision < 1
    || !isPlainObject(session.release)
    || typeof session.release.releaseId !== "string"
    || typeof session.release.releaseVersion !== "string"
    || typeof session.release.releaseDigest !== "string"
    || !isPlainObject(session.frozenOpening)
    || typeof session.frozenOpening.frozenOpeningId !== "string"
    || typeof session.frozenOpening.snapshotDigest !== "string"
    || !isPlainObject(session.scene)
    || !isPlainObject(session.scene.protagonist)
    || !isPlainObject(session.scene.scene)
    || !Array.isArray(session.scene.cast)
    || !Array.isArray(session.scene.relationships)
    || typeof session.openingText !== "string"
    || !isPlainObject(session.variables)
    || !Array.isArray(session.turns)
    || !Array.isArray(session.allowedActions)
    || !Array.isArray(session.minimumRules)
    || typeof session.stateDigest !== "string") {
    throw flowError(
      "SCENE_RUNTIME_RESPONSE_INVALID",
      "场景 Runtime Session 字段不完整",
    );
  }
  const terminalProjection = validateRuntimeTerminalProjection(
    session.terminalProjection,
  );
  const terminalProjectionStatus = session.terminalProjectionStatus
    ?? (terminalProjection === null ? "undeclared" : "available");
  if (!["undeclared", "available", "unavailable"]
    .includes(terminalProjectionStatus)
    || (terminalProjectionStatus === "available"
      && terminalProjection === null)
    || (terminalProjectionStatus !== "available"
      && terminalProjection !== null)) {
    throw flowError(
      "SCENE_RUNTIME_RESPONSE_INVALID",
      "场景 Runtime 终端投影状态不一致",
    );
  }
  return {
    ...value,
    session: {
      ...session,
      terminalProjection,
      terminalProjectionStatus,
    },
  };
}

export function registerOpeningFlowOverlay({
  tavernUi,
  React,
  pluginName,
  gameId,
  onClose,
  onDecisionChange,
} = {}) {
  if (!tavernUi || typeof tavernUi.callHost !== "function") {
    throw new TypeError("Opening flow overlay requires tavernUi.callHost");
  }
  if (typeof tavernUi.openOverlay !== "function") {
    throw flowError(
      "OPENING_FLOW_OVERLAY_UNAVAILABLE",
      "当前宿主版本不支持连续开局工作台",
    );
  }
  if (!React
    || typeof React.createElement !== "function"
    || typeof React.useState !== "function"
    || typeof React.useEffect !== "function") {
    throw new TypeError("Opening flow overlay requires the DSH-provided React runtime");
  }
  if (typeof pluginName !== "string" || !pluginName) {
    throw new TypeError("Opening flow overlay requires the package name");
  }
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw new TypeError("Opening flow overlay requires a non-empty gameId");
  }
  if (onClose !== undefined && typeof onClose !== "function") {
    throw new TypeError("Opening flow overlay onClose must be a function");
  }
  if (onDecisionChange !== undefined && typeof onDecisionChange !== "function") {
    throw new TypeError("Opening flow overlay onDecisionChange must be a function");
  }

  const h = React.createElement;
  const handlerName = pluginName + "/opening-settings";
  const runtimeHandlerName = pluginName + "/scene-runtime";
  const targetGameId = gameId.trim();

  function SceneStage({
    analysis,
    visible,
    onBack,
    onContinue,
    onDirtyChange,
    discardToken,
  }) {
    const [sceneState, setSceneState] = React.useState({
      loading: true,
      busy: false,
      context: null,
      form: emptySceneForm(),
      savedValues: emptySceneForm(),
      analysisId: null,
      autoValues: {},
      error: null,
      notice: "",
    });
    const [aiState, setAiState] = React.useState({
      loading: false,
      busy: false,
      context: null,
      error: null,
      notice: "",
    });
    const [expandedSections, setExpandedSections] = React.useState({});
    const [sectionsPrepared, setSectionsPrepared] = React.useState(false);
    const selectedSourceIds = analysis.sourceScope.selectedSources
      .map(source => source.sourceId);

    async function loadDraft() {
      setSectionsPrepared(false);
      setExpandedSections({});
      setSceneState(previous => ({
        ...previous,
        loading: previous.context === null,
        busy: previous.context !== null,
        error: null,
        notice: "",
      }));
      try {
        const context = validateSceneContext(
          await tavernUi.callHost(handlerName, {
            op: "readSceneDraft",
            gameId: targetGameId,
            analysisId: analysis.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
          }),
          targetGameId,
        );
        const draftForm = context.draft
          ? sceneFormFromDraft(context.draft)
          : null;
        const persistedForm = draftForm || emptySceneForm();
        setSceneState((previous) => {
          const baseForm = previous.context !== null
            ? previous.form
            : draftForm || emptySceneForm();
          const merged = mergeSceneExtraction(
            baseForm,
            analysis,
            previous.autoValues,
            context.programDefaults ?? null,
          );
          const prefilled = context.draft === null
            && !sceneValuesEqual(
              sceneValuesFromForm(merged.form),
              sceneValuesFromForm(emptySceneForm()),
            );
          return {
            loading: false,
            busy: false,
            context,
            form: merged.form,
            savedValues: sceneValuesFromForm(persistedForm),
            analysisId: analysis.analysisId,
            autoValues: merged.autoValues,
            error: null,
            notice: merged.changedSlots.length > 0
              ? merged.usedDefaultSlots.length > 0
                ? "开场或资料未提供的空缺字段已参考当前 Release 默认模板；请复核后保存。"
                : "开场或资料已更新，已同步未手动修改的字段；请复核后保存。"
              : prefilled
                ? context.programDefaults
                  ? "已用开场解析与当前 Release 默认模板填入空缺字段；保存前请复核。"
                  : "已用本地解析填入可确认字段；保存后才会成为这一局的草稿。"
                : "",
          };
        });
        void loadAiCandidates();
      } catch (error) {
        setSceneState(previous => ({
          ...previous,
          loading: false,
          busy: false,
          error: publicError(error, "OPENING_FLOW_SCENE_READ_FAILED"),
        }));
      }
    }

    React.useEffect(() => {
      void loadDraft();
    }, [analysis.analysisId]);

    const currentValues = sceneValuesFromForm(sceneState.form);
    const dirty = sceneState.context !== null
      && !sceneValuesEqual(currentValues, sceneState.savedValues);

    React.useEffect(() => {
      onDirtyChange?.(dirty);
    }, [dirty]);

    React.useEffect(() => {
      if (sceneState.loading || !sceneState.context || sectionsPrepared) return;
      const loadedValues = sceneValuesFromForm(sceneState.form);
      const firstMissing = SCENE_SECTION_DEFINITIONS.find(section =>
        sceneSectionMissingFields(section, loadedValues).length > 0);
      setExpandedSections({
        [firstMissing?.id || SCENE_SECTION_DEFINITIONS[0].id]: true,
      });
      setSectionsPrepared(true);
    }, [sceneState.loading, sceneState.context, sectionsPrepared]);

    React.useEffect(() => {
      if (!discardToken || !sceneState.context) return;
      const form = sceneFormWithLocalCandidates(
        sceneState.context.draft,
        analysis,
      );
      setSceneState(previous => {
        const merged = mergeSceneExtraction(
          form,
          analysis,
          previous.autoValues,
          sceneState.context?.programDefaults ?? null,
        );
        return {
          ...previous,
          form: merged.form,
          savedValues: sceneValuesFromForm(merged.form),
          autoValues: merged.autoValues,
          error: null,
          notice: "已放弃未保存的修改。",
        };
      });
    }, [discardToken]);

    function updateField(field, value) {
      setSceneState(previous => ({
        ...previous,
        form: { ...previous.form, [field]: value },
        notice: "",
      }));
    }

    function toggleSection(sectionId) {
      setExpandedSections(previous => ({
        ...previous,
        [sectionId]: !previous[sectionId],
      }));
    }

    function updateRelationship(index, field, value) {
      setSceneState(previous => ({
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

    function addRelationship(person = "") {
      setSceneState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          relationships: previous.form.relationships.length >= 12
            ? previous.form.relationships
            : [...previous.form.relationships, { person, relation: "" }],
        },
      }));
    }

    function removeRelationship(index) {
      setSceneState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          relationships: previous.form.relationships.filter(
            (_, itemIndex) => itemIndex !== index,
          ),
        },
      }));
    }

    function fillEmptyLocalCandidates() {
      setSceneState(previous => {
        const merged = mergeSceneExtraction(
          previous.form,
          analysis,
          previous.autoValues,
          previous.context?.programDefaults ?? null,
        );
        return {
          ...previous,
          form: merged.form,
          autoValues: merged.autoValues,
          notice: "已填入空缺字段的本地候选；保存后才会生效。",
        };
      });
    }

    async function saveDraft() {
      if (sceneState.busy || !sceneState.context) return false;
      setSceneState(previous => ({
        ...previous,
        busy: true,
        error: null,
        notice: "",
      }));
      try {
        const context = validateSceneContext(
          await tavernUi.callHost(handlerName, {
            op: "saveSceneDraft",
            gameId: targetGameId,
            analysisId: sceneState.context.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
            expectedRevision: sceneState.context.draft?.revision ?? null,
            values: sceneValuesFromForm(sceneState.form),
          }),
          targetGameId,
        );
        setSceneState(previous => ({
          ...previous,
          busy: false,
          context,
          form: sceneFormFromDraft(context.draft),
          savedValues: sceneValuesFromForm(sceneFormFromDraft(context.draft)),
          error: null,
          notice: context.draft
            ? "草稿已保存 · revision " + context.draft.revision
            : "",
        }));
        void loadAiCandidates();
        return true;
      } catch (error) {
        setSceneState(previous => ({
          ...previous,
          busy: false,
          error: publicError(error, "OPENING_FLOW_SCENE_SAVE_FAILED"),
        }));
        return false;
      }
    }

    async function loadAiCandidates() {
      setAiState(previous => ({
        ...previous,
        loading: previous.context === null,
        busy: previous.context !== null,
        error: null,
      }));
      try {
        const context = validateAiCandidateContext(
          await tavernUi.callHost(handlerName, {
            op: "readResidualCandidates",
            gameId: targetGameId,
            analysisId: analysis.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
          }),
          targetGameId,
        );
        setAiState({
          loading: false,
          busy: false,
          context,
          error: null,
          notice: "",
        });
      } catch (error) {
        setAiState({
          loading: false,
          busy: false,
          context: null,
          error: publicError(error, "OPENING_FLOW_AI_READ_FAILED"),
          notice: "",
        });
      }
    }

    async function generateAiCandidates() {
      if (aiState.busy || aiState.loading) return;
      setAiState(previous => ({
        ...previous,
        busy: true,
        error: null,
        notice: "",
      }));
      try {
        const context = validateAiCandidateContext(
          await tavernUi.callHost(handlerName, {
            op: "generateResidualCandidates",
            gameId: targetGameId,
            analysisId: analysis.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
          }),
          targetGameId,
        );
        setAiState({
          loading: false,
          busy: false,
          context,
          error: null,
          notice: context.noResidualReason === "NO_RESIDUAL_FIELDS"
            ? "当前没有需要 AI 补足的残差字段。"
            : context.cached
              ? "已复用同一输入摘要、草稿 revision 和提示词版本的候选。"
              : "AI 只补齐了残差候选；请逐项确认，接受后仍需保存草稿。",
        });
      } catch (error) {
        setAiState(previous => ({
          ...previous,
          busy: false,
          error: publicError(error, "OPENING_FLOW_AI_GENERATE_FAILED"),
          notice: "",
        }));
      }
    }

    async function cancelAiCandidates() {
      try {
        await tavernUi.callHost(handlerName, {
          op: "cancelResidualCandidates",
          gameId: targetGameId,
        });
        setAiState(previous => ({
          ...previous,
          busy: false,
          notice: "已请求中止；迟到结果不会写入候选集。",
        }));
      } catch (error) {
        setAiState(previous => ({
          ...previous,
          error: publicError(error, "OPENING_FLOW_AI_CANCEL_FAILED"),
        }));
      }
    }

    async function updateAiCandidate(candidate, status) {
      if (aiState.busy || aiState.loading || !aiState.context) return;
      setAiState(previous => ({
        ...previous,
        busy: true,
        error: null,
        notice: "",
      }));
      try {
        const context = validateAiCandidateContext(
          await tavernUi.callHost(handlerName, {
            op: "updateResidualCandidate",
            gameId: targetGameId,
            analysisId: analysis.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
            candidateId: candidate.candidateId,
            status,
          }),
          targetGameId,
        );
        setAiState({
          loading: false,
          busy: false,
          context,
          error: null,
          notice: status === "accepted"
            ? "AI 候选已填入当前编辑器；保存起始包后才会生效。"
            : "已拒绝该 AI 候选。",
        });
        if (status === "accepted") {
          setSceneState(previous => ({
            ...previous,
            form: sceneFormWithCandidate(
              previous.form,
              candidate.targetSlotId,
              candidate.value,
            ),
          }));
        }
      } catch (error) {
        setAiState(previous => ({
          ...previous,
          busy: false,
          error: publicError(error, "OPENING_FLOW_AI_UPDATE_FAILED"),
        }));
      }
    }

    async function continueToOpening() {
      if (sceneState.busy || required < requiredTotal) return;
      if (!dirty && sceneState.context?.draft) {
        onContinue?.();
        return;
      }
      const saved = await saveDraft();
      if (saved) onContinue?.();
    }

    const values = sceneValuesFromForm(sceneState.form);
    const required = completedRequired(values);
    const requiredTotal = SCENE_REQUIRED_FIELDS.length;
    const missingFields = SCENE_REQUIRED_FIELDS.filter((field) => {
      const value = sceneFieldValue(values, field.path);
      return typeof value !== "string" || !value.trim();
    });
    const missing = missingFields.map(field => field.label).join("、");
    const sectionPresentations = SCENE_SECTION_DEFINITIONS.map((section) => {
      const sectionMissingFields = sceneSectionMissingFields(section, values);
      return {
        ...section,
        missingFields: sectionMissingFields,
        summary: section.summary(values),
        status: sceneSectionStatus(section, values, sectionMissingFields),
      };
    });
    const visibleSectionGroups = SCENE_SECTION_GROUPS.map(group => ({
      ...group,
      sections: sectionPresentations.filter(section => section.groupId === group.id),
    })).filter(group => group.sections.length > 0);
    const withLocalCandidates = fillEmptySceneFieldsFromExtraction(
      sceneState.form,
      analysis,
    );
    const hasFillableLocalCandidates = !sceneValuesEqual(
      sceneValuesFromForm(sceneState.form),
      sceneValuesFromForm(withLocalCandidates),
    );
    function applyLocalCandidate(slotId, value) {
      setSceneState(previous => ({
        ...previous,
        form: sceneFormWithCandidate(previous.form, slotId, value),
        autoValues: {
          ...previous.autoValues,
          [slotId]: value,
        },
        notice: "本地候选已填入；保存后才会成为这一局的草稿。",
      }));
    }

    const hint = (slotId) => {
      const extracted = extractionField(analysis, slotId);
      if (!extracted) {
        const item = analysis.slotCandidates.find(
          candidate => candidate.slotId === slotId,
        );
        return item?.valueSummary
          ? h("p", { className: "flyleaf-flow__candidate" },
              h("strong", null, "资料候选"),
              " · " + item.valueSummary,
            )
          : null;
      }
      const evidence = extracted.evidenceRefs[0] || null;
      const hasCurrentValue = !sceneFieldEmpty(sceneState.form, slotId);
      const statusLabel = extracted.status === "missing" && hasCurrentValue
        ? "已填写，待复核"
        : extractionStatusLabel(extracted.status, slotId);
      return h("div", {
        className: "flyleaf-flow__local-candidate-panel",
        "data-local-slot": slotId,
        "data-status": extracted.status,
      },
        h("div", { className: "flyleaf-flow__local-candidate-head" },
          h("strong", null, statusLabel),
          h("span", null,
            extracted.valueCandidates.length
              ? extracted.valueCandidates.length + " 个本地候选"
              : hasCurrentValue && extracted.status === "missing"
                ? "保留当前值"
              : extracted.requiresAi
                ? "后续可请求 AI"
                : "保留手动填写",
          ),
        ),
        extracted.valueCandidates.length
          ? h("div", { className: "flyleaf-flow__local-candidate-options" },
              extracted.valueCandidates.map((candidate) => {
                const summary = localCandidateSummary(
                  slotId,
                  candidate.value,
                );
                const applied = candidateIsApplied(
                  sceneState.form,
                  slotId,
                  candidate.value,
                );
                return h("button", {
                  key: candidate.candidateId,
                  type: "button",
                  className: "flyleaf-flow__local-candidate-option",
                  "data-local-candidate": slotId,
                  "data-selected": applied ? "true" : "false",
                  "aria-label": "使用本地候选：" + summary,
                  onClick: () => applyLocalCandidate(slotId, candidate.value),
                },
                  h("span", null, summary),
                  h("small", null,
                    (EXTRACTION_ORIGIN_LABELS[candidate.origin]
                      || candidate.origin)
                    + " · " + percent(candidate.confidence)
                    + (applied ? " · 已填入" : ""),
                  ),
                );
              }),
            )
          : h("p", { className: "flyleaf-flow__local-candidate-empty" },
              extracted.requiresAi
                ? "本地没有足够证据，先保留空缺；保存起始包后可请求 AI 残差候选。"
                : "本地没有候选，请直接填写。",
            ),
        evidence
          ? h("p", { className: "flyleaf-flow__local-candidate-evidence" },
              "证据 · ",
              evidence.excerpt
                || evidence.title
                || evidence.label
                || "已保留来源引用",
            )
          : null,
      );
    };

    function renderSectionBody(sectionId) {
      if (sectionId === "protagonist") {
        return h("div", { className: "flyleaf-flow__form-grid" },
          h("div", { className: "flyleaf-flow__field" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-scene-name" }, "玩家称呼"),
              h("span", {
                className: "flyleaf-flow__requirement is-required",
              }, "必填"),
            ),
            h("input", {
              id: "flow-scene-name",
              className: "flyleaf-flow__input",
              value: sceneState.form.displayName,
              maxLength: 120,
              placeholder: "这一局怎么称呼你",
              onChange: event => updateField("displayName", event.target.value),
            }),
            hint("protagonist.displayName"),
          ),
          h("div", { className: "flyleaf-flow__field" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-scene-identity" }, "身份 / 职业"),
              h("span", { className: "flyleaf-flow__requirement" }, "可选"),
            ),
            h("input", {
              id: "flow-scene-identity",
              className: "flyleaf-flow__input",
              value: sceneState.form.identity,
              maxLength: 240,
              placeholder: "例如：旅店新来的住客",
              onChange: event => updateField("identity", event.target.value),
            }),
            hint("protagonist.identity"),
          ),
        );
      }
      if (sectionId === "scene") {
        return h("div", { className: "flyleaf-flow__form-grid" },
          h("div", { className: "flyleaf-flow__field" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-scene-location" }, "开场地点"),
              h("span", {
                className: "flyleaf-flow__requirement is-required",
              }, "必填"),
            ),
            h("input", {
              id: "flow-scene-location",
              className: "flyleaf-flow__input",
              value: sceneState.form.location,
              maxLength: 240,
              placeholder: "这一局从哪里开始",
              onChange: event => updateField("location", event.target.value),
            }),
            hint("scene.location"),
          ),
          h("div", { className: "flyleaf-flow__field" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-scene-time" }, "时间 / 时点"),
              h("span", { className: "flyleaf-flow__requirement" }, "可选"),
            ),
            h("input", {
              id: "flow-scene-time",
              className: "flyleaf-flow__input",
              value: sceneState.form.time,
              maxLength: 160,
              placeholder: "清晨、雨季、三年前的冬天",
              onChange: event => updateField("time", event.target.value),
            }),
            hint("scene.time"),
          ),
          h("div", { className: "flyleaf-flow__field is-wide" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-scene-situation" }, "开局情境"),
              h("span", {
                className: "flyleaf-flow__requirement is-required",
              }, "必填"),
            ),
            h("textarea", {
              id: "flow-scene-situation",
              className: "flyleaf-flow__textarea",
              value: sceneState.form.situation,
              maxLength: 600,
              placeholder: "用一两句话说明：开场时，这里正在发生什么？",
              onChange: event => updateField("situation", event.target.value),
            }),
            h("p", { className: "flyleaf-flow__hint" },
              "这里写状态摘要。完整开场白会在 Stage 4 单独选择和改写。",
            ),
            hint("scene.situation"),
          ),
        );
      }
      if (sectionId === "cast") {
        const presentNames = [...new Set(
          sceneState.form.presentText
            .split(/\r?\n/)
            .map(person => person.trim())
            .filter(Boolean),
        )];
        const relationshipPeople = new Set(
          sceneState.form.relationships
            .map(relationship => relationship.person.trim())
            .filter(Boolean),
        );
        const relationshipGaps = presentNames.filter(person =>
          !relationshipPeople.has(person));
        return h("div", { className: "flyleaf-flow__form-grid" },
          h("div", { className: "flyleaf-flow__field is-wide" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-scene-present" }, "开场在场人物"),
              h("span", { className: "flyleaf-flow__requirement" }, "可空"),
            ),
            h("textarea", {
              id: "flow-scene-present",
              className: "flyleaf-flow__textarea",
              value: sceneState.form.presentText,
              placeholder: "每行一个人物；留空表示暂不指定。",
              onChange: event => updateField("presentText", event.target.value),
            }),
            hint("cast.present"),
          ),
          h("div", { className: "flyleaf-flow__field is-wide" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", null, "初始关系"),
              h("span", { className: "flyleaf-flow__requirement" }, "可选"),
            ),
            h("div", { className: "flyleaf-flow__relationships" },
              sceneState.form.relationships.map((relationship, index) =>
                h("div", {
                  className: "flyleaf-flow__relationship",
                  key: "relationship-" + index,
                },
                  h("input", {
                    className: "flyleaf-flow__input",
                    value: relationship.person,
                    maxLength: 120,
                    placeholder: "人物",
                    "aria-label": "关系人物 " + (index + 1),
                    onChange: event =>
                      updateRelationship(index, "person", event.target.value),
                  }),
                  h("input", {
                    className: "flyleaf-flow__input",
                    value: relationship.relation,
                    maxLength: 240,
                    placeholder: "与玩家的初始关系",
                    "aria-label": "关系说明 " + (index + 1),
                    onChange: event =>
                      updateRelationship(index, "relation", event.target.value),
                  }),
                  h("button", {
                    type: "button",
                    className: "flyleaf-flow__remove",
                    "aria-label": "移除关系 " + (index + 1),
                    onClick: () => removeRelationship(index),
                  }, "×"),
                ),
              ),
            ),
            h("button", {
              type: "button",
              className: "flyleaf-flow__inline-action",
              onClick: () => addRelationship(),
            }, "+ 添加一条关系"),
            relationshipGaps.length
              ? h("div", {
                  className: "flyleaf-flow__relationship-gaps",
                  "data-relationship-gaps": relationshipGaps.join("|"),
                },
                  h("p", null,
                    "以下人物在场，但没有与玩家的初始关系。未定义不等于陌生，"
                      + "可以先留空，也可以按这一局需要补充。",
                  ),
                  relationshipGaps.map(person => h("button", {
                    key: person,
                    type: "button",
                    className: "flyleaf-flow__inline-action",
                    onClick: () => addRelationship(person),
                  }, "补充 " + person + " 的关系")),
                )
              : null,
            hint("relationships"),
          ),
        );
      }
      return h("p", { className: "flyleaf-flow__hint" },
        "这个分节尚未接入编辑界面。",
      );
    }

    function renderSectionCard(section) {
      const expanded = expandedSections[section.id] === true;
      const bodyId = "flow-scene-section-body-" + section.id;
      return h("section", {
        key: section.id,
        className: "flyleaf-flow__card flyleaf-flow__section-card",
        "data-section-id": section.id,
        "data-expanded": expanded ? "true" : "false",
      },
        h("button", {
          type: "button",
          className: "flyleaf-flow__section-toggle",
          "data-section-toggle": section.id,
          "data-section-state": section.status.tone,
          "aria-expanded": expanded,
          "aria-controls": bodyId,
          "aria-label": section.title + "，" + section.status.label
            + "，" + section.summary,
          onClick: () => toggleSection(section.id),
        },
          h("span", { className: "flyleaf-flow__section-index" }, section.index),
          h("span", { className: "flyleaf-flow__section-heading" },
            h("span", { className: "flyleaf-flow__eyebrow" }, section.eyebrow),
            h("strong", null, section.title),
            h("small", null, section.description),
          ),
          h("span", { className: "flyleaf-flow__section-meta" },
            h("span", {
              className: "flyleaf-flow__section-summary",
              "data-section-summary": section.id,
            }, section.summary),
            h("span", {
              className: "flyleaf-flow__section-status",
              "data-section-status": section.id,
              "data-status": section.status.tone,
            }, section.status.label),
            h("span", {
              className: "flyleaf-flow__section-chevron",
              "aria-hidden": "true",
            }, expanded ? "−" : "＋"),
          ),
        ),
        h("div", {
          id: bodyId,
          className: "flyleaf-flow__section-body flyleaf-flow__card-body",
          hidden: !expanded,
        }, renderSectionBody(section.id)),
      );
    }

    function expandMissingSections() {
      setExpandedSections((previous) => {
        const next = { ...previous };
        for (const section of sectionPresentations) {
          if (section.missingFields.length > 0) next[section.id] = true;
        }
        return next;
      });
    }

    function renderAiResidualPanel() {
      const extraction = extractionFor(analysis);
      const neededSlotIds = extraction?.aiRequestPlan?.neededSlotIds || [];
      const context = aiState.context;
      const candidateSet = context?.candidateSet || null;
      const staleReason = context?.staleReason || null;
      const canRequest = Boolean(sceneState.context?.draft)
        && neededSlotIds.length > 0
        && !sceneState.busy
        && !aiState.busy;
      const candidates = candidateSet?.candidates || [];
      return h("section", {
        className: "flyleaf-flow__card flyleaf-flow__ai-panel",
        "data-ai-residual": "true",
      },
        h("header", { className: "flyleaf-flow__card-header" },
          h("div", null,
            h("span", { className: "flyleaf-flow__eyebrow" }, "AI RESIDUAL"),
            h("h3", null, "只补本地没有把握的字段"),
            h("p", null,
              "使用本局已有后台模型。输入最多 6,000 字符、8 个槽位，"
                + "输出最多 12 个候选；不会发送完整卡片或整本世界书。",
            ),
          ),
          h("span", { className: "flyleaf-flow__card-meta" },
            neededSlotIds.length + " 个残差槽位",
          ),
        ),
        h("div", { className: "flyleaf-flow__card-body" },
          !sceneState.context?.draft
            ? h("p", { className: "flyleaf-flow__hint" },
                "先保存起始包。AI 请求绑定当前草稿 revision，"
                  + "未保存的编辑不会进入请求，也不会被 AI 覆盖。",
              )
            : null,
          sceneState.context?.draft && neededSlotIds.length === 0
            ? h("p", { className: "flyleaf-flow__save-notice" },
                "本地解析没有留下需要 AI 的槽位。",
              )
            : null,
          aiState.loading
            ? h("p", { className: "flyleaf-flow__hint", role: "status" },
                "正在读取已有 AI 候选…",
              )
            : null,
          aiState.error
            ? h("p", { className: "flyleaf-flow__error", role: "alert" },
                aiState.error.message,
              )
            : null,
          aiState.notice
            ? h("p", { className: "flyleaf-flow__save-notice", role: "status" },
                aiState.notice,
              )
            : null,
          staleReason
            ? h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
                staleReason,
              )
            : null,
          h("div", { className: "flyleaf-flow__actions flyleaf-flow__actions--compact" },
            aiState.busy
              ? h("button", {
                  type: "button",
                  className: "flyleaf-flow__secondary",
                  "data-ai-cancel": "true",
                  onClick: () => void cancelAiCandidates(),
                }, "中止 AI 请求")
              : h("button", {
                  type: "button",
                  className: "flyleaf-flow__primary",
                  "data-ai-generate": "true",
                  disabled: !canRequest,
                  onClick: () => void generateAiCandidates(),
                }, candidateSet
                  ? "重新请求残差候选"
                  : "AI 补足剩余字段"),
          ),
          candidateSet
            ? h("div", { className: "flyleaf-flow__ai-meta" },
                h("span", null,
                  "候选集 revision " + candidateSet.revision,
                ),
                h("span", null,
                  candidateSet.promptVersion,
                ),
                h("span", null,
                  candidates.length + " 个候选",
                ),
              )
            : null,
          candidateSet
            ? h("div", { className: "flyleaf-flow__ai-candidates" },
                candidates.length
                  ? candidates.map(candidate => {
                      const applied = candidateIsApplied(
                        sceneState.form,
                        candidate.targetSlotId,
                        candidate.value,
                      );
                      return h("article", {
                        key: candidate.candidateId,
                        className: "flyleaf-flow__ai-candidate",
                        "data-ai-candidate-id": candidate.candidateId,
                        "data-ai-candidate-status": candidate.status,
                      },
                        h("header", null,
                          h("div", null,
                            h("strong", null, candidate.targetSlotId),
                            h("small", null,
                              "置信度 " + percent(candidate.confidence)
                                + (applied ? " · 已填入编辑器" : ""),
                            ),
                          ),
                          h("span", {
                            className: "flyleaf-flow__status",
                            "data-status": candidate.status === "accepted"
                              ? "ready"
                              : candidate.status === "rejected"
                                ? "missing"
                                : "ambiguous",
                          }, candidate.status === "accepted"
                            ? "已接受"
                            : candidate.status === "rejected"
                              ? "已拒绝"
                              : "待审核"),
                        ),
                        h("p", null,
                          localCandidateSummary(
                            candidate.targetSlotId,
                            candidate.value,
                          ),
                        ),
                        candidate.rationale
                          ? h("small", null, candidate.rationale)
                          : null,
                        candidate.sourceRefs?.length
                          ? h("div", { className: "flyleaf-flow__ai-evidence" },
                              candidate.sourceRefs.slice(0, 2).map(ref =>
                                h("span", {
                                  key: ref.refId,
                                }, ref.excerpt || ref.label || "来源证据"),
                              ),
                            )
                          : null,
                        candidate.status === "pending" && !staleReason
                          ? h("footer", null,
                              h("button", {
                                type: "button",
                                className: "flyleaf-flow__inline-action",
                                "data-ai-accept": candidate.candidateId,
                                disabled: aiState.busy,
                                onClick: () => void updateAiCandidate(
                                  candidate,
                                  "accepted",
                                ),
                              }, applied ? "确认填入" : "接受并填入"),
                              h("button", {
                                type: "button",
                                className: "flyleaf-flow__inline-action",
                                "data-ai-reject": candidate.candidateId,
                                disabled: aiState.busy,
                                onClick: () => void updateAiCandidate(
                                  candidate,
                                  "rejected",
                                ),
                              }, "拒绝"),
                            )
                          : null,
                      );
                    })
                  : h("p", { className: "flyleaf-flow__hint" },
                      "AI 没有提出可用候选；当前字段仍可手动填写。",
                    ),
              )
            : null,
        ),
      );
    }

    if (sceneState.loading) {
      return h("section", {
        className: "flyleaf-flow__stage",
        hidden: !visible,
        "aria-busy": "true",
      },
        h("div", { className: "flyleaf-flow__loading" },
          h("div", null,
            h("strong", null, "正在铺开这一局"),
            h("p", null, "重新核对人物卡、资料范围和已保存的起始包。"),
          ),
        ),
      );
    }

    return h("section", {
      className: "flyleaf-flow__stage",
      hidden: !visible,
      "data-scene-draft-revision": sceneState.context?.draft
        ? String(sceneState.context.draft.revision)
        : "",
    },
      h("header", { className: "flyleaf-flow__hero" },
        h("span", { className: "flyleaf-flow__kicker" }, "Stage 03 / Starting Package"),
        h("h1", null, "把这一局，落到一个具体的地方。"),
        h("p", null,
          "先确认真正影响开场状态的几件事。开场白在下一阶段单独处理，"
          + "这里不需要写完整正文。",
        ),
        h("div", { className: "flyleaf-flow__hero-note" },
          h("span", null, "必填 " + required + " / " + requiredTotal),
          h("span", null, "草稿 " + (sceneState.context?.draft
            ? "revision " + sceneState.context.draft.revision
            : "尚未保存")),
          h("span", null, analysis.sourceScope.selectedSources.length + " 个资料来源"),
        ),
      ),
      h("div", { className: "flyleaf-flow__stage-layout" },
        h("div", { className: "flyleaf-flow__column" },
          h("section", { className: "flyleaf-flow__live", "aria-live": "polite" },
            h("p", null,
              ...sceneSummaryLeadNodes(h, {
                name: values.protagonist.displayName,
                identity: values.protagonist.identity,
                time: values.scene.time,
                location: values.scene.location,
              }),
              h("br"),
              values.scene.situation.trim()
                || "开场情境仍待确认。",
            ),
          ),
          selectedOpeningBindingCard(h, analysis),
          visibleSectionGroups.map(group =>
            h("div", {
              key: group.id,
              className: "flyleaf-flow__section-group",
              "data-section-group": group.id,
            },
              visibleSectionGroups.length > 1
                ? h("header", { className: "flyleaf-flow__section-group-head" },
                    h("h2", null, group.label),
                    h("p", null, group.description),
                  )
                : null,
              group.sections.map(renderSectionCard),
            ),
          ),
        ),
        h("aside", { className: "flyleaf-flow__aside" },
          h("section", { className: "flyleaf-flow__card" },
            h("div", { className: "flyleaf-flow__card-body" },
              h("h3", { className: "flyleaf-flow__aside-title" }, "起始包进度"),
              h("p", { className: "flyleaf-flow__aside-copy" },
                missing
                  ? "还需补全：" + missing + "。未完成时仍可保存草稿。"
                  : requiredTotal + " 个必填项已经完成，可以保存这一版草稿。",
              ),
              missing
                ? h("button", {
                    type: "button",
                    className: "flyleaf-flow__inline-action flyleaf-flow__inline-action--full",
                    onClick: expandMissingSections,
                  }, "展开待补分节")
                : null,
              hasFillableLocalCandidates
                ? h("button", {
                    type: "button",
                    className: "flyleaf-flow__inline-action flyleaf-flow__inline-action--full",
                    "data-fill-local-candidates": "true",
                    onClick: fillEmptyLocalCandidates,
                  }, "填入空缺字段的本地候选")
                : null,
              h("div", {
                className: "flyleaf-flow__progress",
                "aria-label": "必填完成度 " + required + " / " + requiredTotal,
              },
                Array.from({ length: requiredTotal }, (_, index) =>
                  h("span", {
                    key: "progress-" + index,
                    className: index < required ? "is-ready" : "",
                  }),
                ),
              ),
              h("dl", { className: "flyleaf-flow__summary-list" },
                h("div", null,
                  h("dt", null, "必填完成"),
                  h("dd", null, required + " / " + requiredTotal),
                ),
                h("div", null,
                  h("dt", null, "来源"),
                  h("dd", null, analysis.sourceScope.selectedSources.length + " 个"),
                ),
                h("div", null,
                  h("dt", null, "草稿"),
                  h("dd", null, sceneState.context?.draft
                    ? "revision " + sceneState.context.draft.revision
                    : "尚未保存"),
                ),
              ),
            ),
          ),
          renderAiResidualPanel(),
          h("section", { className: "flyleaf-flow__card" },
            h("div", { className: "flyleaf-flow__card-body" },
              h("h3", { className: "flyleaf-flow__aside-title" }, "本阶段边界"),
              h("p", { className: "flyleaf-flow__aside-copy" },
                "这里只保存起始包，不启动引擎，不写 MVU，也不把未验证的程序变量显示为已生效。",
              ),
              analysis.capabilityHypothesis?.engine?.extensionVariables === "supported"
                || analysis.capabilityHypothesis?.engine?.extensionVariables === "partial"
                ? h("p", { className: "flyleaf-flow__error flyleaf-flow__warning" },
                    "目标引擎可能支持扩展变量，但仍需在冻结前逐项验证。",
                  )
                : h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
                    "当前卡未证明支持程序式变量，本页不会伪造字段。",
                  ),
            ),
          ),
          sceneState.context?.staleReason
            ? h("section", { className: "flyleaf-flow__card" },
                h("div", { className: "flyleaf-flow__card-body" },
                  h("h3", { className: "flyleaf-flow__aside-title" }, "草稿需要复查"),
                  h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
                    sceneState.context.staleReason,
                  ),
                ),
              )
            : null,
          sceneState.error
            ? h("p", { className: "flyleaf-flow__error", role: "alert" },
                sceneState.error.message,
              )
            : null,
          sceneState.notice
            ? h("p", { className: "flyleaf-flow__save-notice", role: "status" },
                sceneState.notice,
              )
            : null,
          h("div", { className: "flyleaf-flow__actions" },
            h("button", {
              type: "button",
              className: "flyleaf-flow__secondary",
              onClick: onBack,
            }, "← 返回世界检测"),
            dirty || !sceneState.context?.draft
              ? h("button", {
                  type: "button",
                  className: "flyleaf-flow__secondary",
                  disabled: sceneState.busy,
                  onClick: () => void saveDraft(),
                }, sceneState.busy ? "正在保存…" : "保存起始包草稿")
              : null,
            h("button", {
              type: "button",
              className: "flyleaf-flow__primary",
              disabled: sceneState.busy || required < requiredTotal,
              onClick: () => void continueToOpening(),
            }, required < requiredTotal
              ? "补全必填项后继续"
              : sceneState.busy
                ? "正在保存…"
                : dirty || !sceneState.context?.draft
                  ? "保存并继续到开场白 →"
                  : "继续到开场白 →"),
          ),
          h("p", { className: "flyleaf-flow__hint" },
            "离开前请保存。未保存的修改不会自动保留。",
          ),
          h("div", { className: "flyleaf-flow__coming" },
            h("span", null, "下一阶段：选择或改写开场白"),
            h("span", null, "Stage 4"),
          ),
        ),
      ),
    );
  }

  function SandboxStartingPackageStage({
    analysis,
    visible,
    onBack,
    onContinue,
    onDirtyChange,
    discardToken,
  }) {
    const [packageState, setPackageState] = React.useState({
      loading: true,
      busy: false,
      context: null,
      form: emptyStartingPackageForm(),
      savedForm: null,
      error: null,
      notice: "",
    });
    const [expandedSections, setExpandedSections] = React.useState({});
    const [sectionsPrepared, setSectionsPrepared] = React.useState(false);
    const [expandedModules, setExpandedModules] = React.useState({});
    const selectedSourceIds = analysis.sourceScope.selectedSources
      .map(source => source.sourceId);

    function copyForm(form) {
      return JSON.parse(JSON.stringify(form));
    }

    function formFromContext(context, { prefill = true } = {}) {
      const core = context.draft
        ? sceneFormFromStartingPackageCore(context.draft.core)
        : prefill
          ? mergeSceneExtraction(
              emptySceneForm(),
              analysis,
              {},
              context.programDefaults ?? null,
            ).form
          : emptySceneForm();
      return {
        core,
        modules: moduleFormFromCapability(
          context.capabilities.selected,
          context.draft,
        ),
      };
    }

    async function loadDraft() {
      setSectionsPrepared(false);
      setExpandedSections({});
      setExpandedModules({});
      setPackageState(previous => ({
        ...previous,
        loading: previous.context === null,
        busy: previous.context !== null,
        error: null,
        notice: "",
      }));
      try {
        const context = validateStartingPackageContext(
          await tavernUi.callHost(handlerName, {
            op: "readStartingPackageDraft",
            gameId: targetGameId,
            analysisId: analysis.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
          }),
          targetGameId,
        );
        const form = formFromContext(context);
        const savedForm = formFromContext(context, { prefill: false });
        const prefilled = context.draft === null
          && !sceneValuesEqual(
            startingPackageCoreFromForm(form.core),
            startingPackageCoreFromForm(emptySceneForm()),
          );
        setPackageState({
          loading: false,
          busy: false,
          context,
          form,
          savedForm: copyForm(savedForm),
          error: null,
          notice: prefilled
            ? "已用本地解析填入可确认字段；保存后才会成为这一局的沙盘起始包。"
            : "",
        });
      } catch (error) {
        setPackageState(previous => ({
          ...previous,
          loading: false,
          busy: false,
          error: publicError(error, "OPENING_FLOW_STARTING_PACKAGE_READ_FAILED"),
        }));
      }
    }

    React.useEffect(() => {
      void loadDraft();
    }, [analysis.analysisId]);

    const dirty = packageState.savedForm !== null
      && !moduleFormEqual(packageState.form, packageState.savedForm);

    React.useEffect(() => {
      onDirtyChange?.(dirty);
    }, [dirty]);

    React.useEffect(() => {
      if (packageState.loading
        || !packageState.context
        || sectionsPrepared) return;
      const values = startingPackageCoreFromForm(packageState.form.core);
      const firstMissing = STARTING_PACKAGE_SECTION_DEFINITIONS.find(section =>
        startingPackageSectionMissingFields(section, values).length > 0);
      setExpandedSections({
        [firstMissing?.id || STARTING_PACKAGE_SECTION_DEFINITIONS[0].id]: true,
      });
      const firstModule = packageState.context.capabilities.selected?.modules
        ?.find(module => module.required)
        || packageState.context.capabilities.selected?.modules?.[0]
        || null;
      setExpandedModules(firstModule ? { [firstModule.moduleId]: true } : {});
      setSectionsPrepared(true);
    }, [
      packageState.loading,
      packageState.context,
      packageState.form,
      sectionsPrepared,
    ]);

    React.useEffect(() => {
      if (!discardToken || !packageState.context) return;
      const form = formFromContext(packageState.context);
      setPackageState(previous => ({
        ...previous,
        form,
        savedForm: copyForm(form),
        error: null,
        notice: "已放弃未保存的修改。",
      }));
    }, [discardToken]);

    function updateCoreField(field, value) {
      setPackageState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          core: { ...previous.form.core, [field]: value },
        },
        notice: "",
      }));
    }

    function updateRelationship(index, field, value) {
      setPackageState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          core: {
            ...previous.form.core,
            relationships: previous.form.core.relationships.map(
              (relationship, itemIndex) => itemIndex === index
                ? { ...relationship, [field]: value }
                : relationship,
            ),
          },
        },
        notice: "",
      }));
    }

    function addRelationship() {
      setPackageState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          core: {
            ...previous.form.core,
            relationships: previous.form.core.relationships.length >= 12
              ? previous.form.core.relationships
              : [
                  ...previous.form.core.relationships,
                  { person: "", relation: "" },
                ],
          },
        },
      }));
    }

    function removeRelationship(index) {
      setPackageState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          core: {
            ...previous.form.core,
            relationships: previous.form.core.relationships.filter(
              (_, itemIndex) => itemIndex !== index,
            ),
          },
        },
      }));
    }

    function toggleSection(sectionId) {
      setExpandedSections(previous => ({
        ...previous,
        [sectionId]: !previous[sectionId],
      }));
    }

    function toggleModule(moduleId) {
      setExpandedModules(previous => ({
        ...previous,
        [moduleId]: !previous[moduleId],
      }));
    }

    function updateModuleEnabled(moduleId, enabled) {
      const schema = packageState.context?.capabilities.selected?.modules
        ?.find(module => module.moduleId === moduleId);
      if (schema?.required === true) return;
      setPackageState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          modules: {
            ...previous.form.modules,
            [moduleId]: {
              ...previous.form.modules[moduleId],
              enabled,
            },
          },
        },
        notice: "",
      }));
    }

    function updateModuleField(moduleId, path, value) {
      setPackageState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          modules: {
            ...previous.form.modules,
            [moduleId]: {
              ...previous.form.modules[moduleId],
              raw: {
                ...previous.form.modules[moduleId].raw,
                [path]: value,
              },
            },
          },
        },
        notice: "",
      }));
    }

    function fillEmptyLocalCandidates() {
      setPackageState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          core: mergeSceneExtraction(
            previous.form.core,
            analysis,
            {},
            previous.context?.programDefaults ?? null,
          ).form,
        },
        notice: "已填入空缺字段的本地候选；保存后才会生效。",
      }));
    }

    async function saveDraft() {
      if (packageState.busy || !packageState.context) return false;
      const capability = packageState.context.capabilities.selected;
      if (packageState.context.capabilities.status !== "available"
        || !capability) {
        setPackageState(previous => ({
          ...previous,
          error: {
            code: "OPENING_FLOW_TARGET_UNAVAILABLE",
            message: packageState.context.capabilities.reason
              || "当前卡没有唯一的目标能力，不能保存沙盘起始包。",
          },
        }));
        return false;
      }
      setPackageState(previous => ({
        ...previous,
        busy: true,
        error: null,
        notice: "",
      }));
      try {
        const context = validateStartingPackageContext(
          await tavernUi.callHost(handlerName, {
            op: "saveStartingPackageDraft",
            gameId: targetGameId,
            analysisId: packageState.context.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
            expectedRevision: packageState.context.draft?.revision ?? null,
            core: startingPackageCoreFromForm(packageState.form.core),
            modules: modulesFromForm(capability, packageState.form.modules),
          }),
          targetGameId,
        );
        const form = formFromContext(context);
        setPackageState({
          loading: false,
          busy: false,
          context,
          form,
          savedForm: copyForm(form),
          error: null,
          notice: context.draft
            ? "沙盘起始包已保存 · revision " + context.draft.revision
            : "",
        });
        return true;
      } catch (error) {
        setPackageState(previous => ({
          ...previous,
          busy: false,
          error: publicError(error, "OPENING_FLOW_STARTING_PACKAGE_SAVE_FAILED"),
        }));
        return false;
      }
    }

    async function continueToOpening() {
      if (packageState.busy
        || completedRequired(startingPackageCoreFromForm(packageState.form.core))
          < STARTING_PACKAGE_REQUIRED_FIELDS.length) return;
      if (!dirty && packageState.context?.draft) {
        onContinue?.();
        return;
      }
      const saved = await saveDraft();
      if (saved) onContinue?.();
    }

    function applyLocalCandidate(slotId, value) {
      setPackageState(previous => ({
        ...previous,
        form: {
          ...previous.form,
          core: sceneFormWithCandidate(previous.form.core, slotId, value),
        },
        notice: "本地候选已填入；保存后才会成为这一局的起始包。",
      }));
    }

    function renderCoreHint(slotId) {
      const extracted = extractionField(analysis, slotId);
      if (!extracted) {
        const item = analysis.slotCandidates.find(
          candidate => candidate.slotId === slotId,
        );
        return item?.valueSummary
          ? h("p", { className: "flyleaf-flow__candidate" },
              h("strong", null, "资料候选"),
              " · " + item.valueSummary,
            )
          : null;
      }
      const evidence = extracted.evidenceRefs[0] || null;
      return h("div", {
        className: "flyleaf-flow__local-candidate-panel",
        "data-local-slot": slotId,
        "data-status": extracted.status,
      },
        h("div", { className: "flyleaf-flow__local-candidate-head" },
          h("strong", null, extractionStatusLabel(extracted.status, slotId)),
          h("span", null,
            extracted.valueCandidates.length
              ? extracted.valueCandidates.length + " 个本地候选"
              : extracted.requiresAi
                ? "后续可请求 AI"
                : "保留手动填写",
          ),
        ),
        extracted.valueCandidates.length
          ? h("div", { className: "flyleaf-flow__local-candidate-options" },
              extracted.valueCandidates.map((candidate) => {
                const summary = localCandidateSummary(
                  slotId,
                  candidate.value,
                );
                const applied = candidateIsApplied(
                  packageState.form.core,
                  slotId,
                  candidate.value,
                );
                return h("button", {
                  key: candidate.candidateId,
                  type: "button",
                  className: "flyleaf-flow__local-candidate-option",
                  "data-local-candidate": slotId,
                  "data-selected": applied ? "true" : "false",
                  "aria-label": "使用本地候选：" + summary,
                  onClick: () => applyLocalCandidate(slotId, candidate.value),
                },
                  h("span", null, summary),
                  h("small", null,
                    (EXTRACTION_ORIGIN_LABELS[candidate.origin]
                      || candidate.origin)
                    + " · " + percent(candidate.confidence)
                    + (applied ? " · 已填入" : ""),
                  ),
                );
              }),
            )
          : h("p", { className: "flyleaf-flow__local-candidate-empty" },
              extracted.requiresAi
                ? "本地没有足够证据，先保留空缺；保存后可在后续阶段请求 AI 残差候选。"
                : "本地没有候选，请直接填写。",
            ),
        evidence
          ? h("p", { className: "flyleaf-flow__local-candidate-evidence" },
              "证据 · ",
              evidence.excerpt
                || evidence.title
                || evidence.label
                || "已保留来源引用",
            )
          : null,
      );
    }

    function renderCoreBody(sectionId) {
      const core = packageState.form.core;
      if (sectionId === "protagonist") {
        return h("div", { className: "flyleaf-flow__form-grid" },
          h("div", { className: "flyleaf-flow__field" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-sandbox-name" }, "玩家称呼"),
              h("span", {
                className: "flyleaf-flow__requirement is-required",
              }, "必填"),
            ),
            h("input", {
              id: "flow-sandbox-name",
              className: "flyleaf-flow__input",
              value: core.displayName,
              maxLength: 120,
              placeholder: "这一局怎么称呼你",
              onChange: event => updateCoreField("displayName", event.target.value),
            }),
            renderCoreHint("protagonist.displayName"),
          ),
          h("div", { className: "flyleaf-flow__field" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-sandbox-identity" }, "身份 / 职业"),
              h("span", { className: "flyleaf-flow__requirement" }, "可选"),
            ),
            h("input", {
              id: "flow-sandbox-identity",
              className: "flyleaf-flow__input",
              value: core.identity,
              maxLength: 240,
              placeholder: "例如：旅店新来的住客",
              onChange: event => updateCoreField("identity", event.target.value),
            }),
            renderCoreHint("protagonist.identity"),
          ),
        );
      }
      if (sectionId === "scene") {
        return h("div", { className: "flyleaf-flow__form-grid" },
          h("div", { className: "flyleaf-flow__field" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-sandbox-location" }, "开场地点"),
              h("span", {
                className: "flyleaf-flow__requirement is-required",
              }, "必填"),
            ),
            h("input", {
              id: "flow-sandbox-location",
              className: "flyleaf-flow__input",
              value: core.location,
              maxLength: 240,
              placeholder: "这一局从哪里开始",
              onChange: event => updateCoreField("location", event.target.value),
            }),
            renderCoreHint("scene.location"),
          ),
          h("div", { className: "flyleaf-flow__field" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-sandbox-time" }, "时间 / 时点"),
              h("span", { className: "flyleaf-flow__requirement" }, "可选"),
            ),
            h("input", {
              id: "flow-sandbox-time",
              className: "flyleaf-flow__input",
              value: core.time,
              maxLength: 160,
              placeholder: "清晨、雨季、三年前的冬天",
              onChange: event => updateCoreField("time", event.target.value),
            }),
            renderCoreHint("scene.time"),
          ),
          h("div", { className: "flyleaf-flow__field is-wide" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-sandbox-situation" }, "开局情境"),
              h("span", {
                className: "flyleaf-flow__requirement is-required",
              }, "必填"),
            ),
            h("textarea", {
              id: "flow-sandbox-situation",
              className: "flyleaf-flow__textarea",
              value: core.situation,
              maxLength: 600,
              placeholder: "用一两句话说明：开场时，这里正在发生什么？",
              onChange: event => updateCoreField("situation", event.target.value),
            }),
            h("p", { className: "flyleaf-flow__hint" },
              "这里写状态摘要。完整开场白会在 Stage 4 单独选择和改写。",
            ),
            renderCoreHint("scene.situation"),
          ),
        );
      }
      if (sectionId === "cast") {
        return h("div", { className: "flyleaf-flow__form-grid" },
          h("div", { className: "flyleaf-flow__field is-wide" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", { htmlFor: "flow-sandbox-present" }, "开场在场人物"),
              h("span", { className: "flyleaf-flow__requirement" }, "可空"),
            ),
            h("textarea", {
              id: "flow-sandbox-present",
              className: "flyleaf-flow__textarea",
              value: core.presentText,
              placeholder: "每行一个人物；留空表示暂不指定。",
              onChange: event => updateCoreField("presentText", event.target.value),
            }),
            renderCoreHint("cast.present"),
          ),
        );
      }
      if (sectionId === "relationships") {
        return h("div", { className: "flyleaf-flow__form-grid" },
          h("div", { className: "flyleaf-flow__field is-wide" },
            h("div", { className: "flyleaf-flow__field-head" },
              h("label", null, "初始关系"),
              h("span", { className: "flyleaf-flow__requirement" }, "可选"),
            ),
            h("div", { className: "flyleaf-flow__relationships" },
              core.relationships.map((relationship, index) =>
                h("div", {
                  className: "flyleaf-flow__relationship",
                  key: "sandbox-relationship-" + index,
                },
                  h("input", {
                    className: "flyleaf-flow__input",
                    value: relationship.person,
                    maxLength: 120,
                    placeholder: "人物",
                    "aria-label": "关系人物 " + (index + 1),
                    onChange: event =>
                      updateRelationship(index, "person", event.target.value),
                  }),
                  h("input", {
                    className: "flyleaf-flow__input",
                    value: relationship.relation,
                    maxLength: 240,
                    placeholder: "与玩家的初始关系",
                    "aria-label": "关系说明 " + (index + 1),
                    onChange: event =>
                      updateRelationship(index, "relation", event.target.value),
                  }),
                  h("button", {
                    type: "button",
                    className: "flyleaf-flow__remove",
                    "aria-label": "移除关系 " + (index + 1),
                    onClick: () => removeRelationship(index),
                  }, "×"),
                ),
              ),
            ),
            h("button", {
              type: "button",
              className: "flyleaf-flow__inline-action",
              onClick: addRelationship,
            }, "+ 添加一条关系"),
            renderCoreHint("relationships"),
          ),
        );
      }
      return h("p", { className: "flyleaf-flow__hint" },
        "这个分节尚未接入编辑界面。",
      );
    }

    function renderCoreSection(section) {
      const expanded = expandedSections[section.id] === true;
      const bodyId = "flow-sandbox-section-body-" + section.id;
      return h("section", {
        key: section.id,
        className: "flyleaf-flow__card flyleaf-flow__section-card",
        "data-section-id": section.id,
        "data-expanded": expanded ? "true" : "false",
      },
        h("button", {
          type: "button",
          className: "flyleaf-flow__section-toggle",
          "data-section-toggle": section.id,
          "data-section-state": section.status.tone,
          "aria-expanded": expanded,
          "aria-controls": bodyId,
          "aria-label": section.title + "，" + section.status.label
            + "，" + section.summary,
          onClick: () => toggleSection(section.id),
        },
          h("span", { className: "flyleaf-flow__section-index" }, section.index),
          h("span", { className: "flyleaf-flow__section-heading" },
            h("span", { className: "flyleaf-flow__eyebrow" }, section.eyebrow),
            h("strong", null, section.title),
            h("small", null, section.description),
          ),
          h("span", { className: "flyleaf-flow__section-meta" },
            h("span", {
              className: "flyleaf-flow__section-summary",
              "data-section-summary": section.id,
            }, section.summary),
            h("span", {
              className: "flyleaf-flow__section-status",
              "data-section-status": section.id,
              "data-status": section.status.tone,
            }, section.status.label),
            h("span", {
              className: "flyleaf-flow__section-chevron",
              "aria-hidden": "true",
            }, expanded ? "−" : "＋"),
          ),
        ),
        h("div", {
          id: bodyId,
          className: "flyleaf-flow__section-body flyleaf-flow__card-body",
          hidden: !expanded,
        }, renderCoreBody(section.id)),
      );
    }

    function renderModuleField(module, field) {
      const moduleForm = packageState.form.modules[module.moduleId];
      const raw = moduleForm?.raw?.[field.path] ?? "";
      const id = "flow-module-"
        + module.moduleId
        + "-"
        + field.path.replace(/[^a-z0-9]+/gi, "-");
      const disabled = moduleForm?.enabled !== true;
      const common = {
        id,
        className: "flyleaf-flow__input",
        value: raw,
        disabled,
        onChange: event => updateModuleField(
          module.moduleId,
          field.path,
          event.target.value,
        ),
      };
      if (field.enum) {
        return h("select", {
          ...common,
          className: "flyleaf-flow__input",
        },
          h("option", { value: "" }, "未填写"),
          field.enum.map(value =>
            h("option", {
              key: String(value),
              value: String(value),
            }, String(value)),
          ),
        );
      }
      if (field.type === "boolean") {
        return h("select", { ...common, className: "flyleaf-flow__input" },
          h("option", { value: "" }, "未填写"),
          h("option", { value: "true" }, "是"),
          h("option", { value: "false" }, "否"),
        );
      }
      if (field.type === "array" || field.type === "object"
        || (field.type === "string" && (field.maxLength || 0) > 160)) {
        return h("textarea", {
          ...common,
          className: "flyleaf-flow__textarea",
          rows: field.type === "object" ? 5 : 4,
          placeholder: moduleFieldHint(field),
        });
      }
      return h("input", {
        ...common,
        type: field.type === "number" || field.type === "integer"
          ? "number"
          : "text",
        min: field.minimum,
        max: field.maximum,
        maxLength: field.type === "string" ? field.maxLength : undefined,
        placeholder: moduleFieldHint(field),
      });
    }

    function renderModule(module) {
      const moduleForm = packageState.form.modules[module.moduleId] || {
        enabled: false,
        raw: {},
      };
      const expanded = expandedModules[module.moduleId] === true;
      const requiredMissing = (module.fields || []).filter(field =>
        field.required && !String(moduleForm.raw?.[field.path] || "").trim());
      const filled = (module.fields || []).filter(field =>
        String(moduleForm.raw?.[field.path] || "").trim()).length;
      const statusLabel = module.required
        ? "目标必需"
        : moduleForm.enabled
          ? "已启用"
          : "未启用";
      return h("section", {
        key: module.moduleId,
        className: "flyleaf-flow__card flyleaf-flow__module-card",
        "data-module-id": module.moduleId,
        "data-module-enabled": moduleForm.enabled ? "true" : "false",
      },
        h("div", { className: "flyleaf-flow__module-header" },
          h("button", {
            type: "button",
            className: "flyleaf-flow__module-toggle",
            "data-module-toggle": module.moduleId,
            "aria-expanded": expanded,
            onClick: () => toggleModule(module.moduleId),
          },
            h("span", { className: "flyleaf-flow__module-marker" },
              module.moduleId.slice(0, 2).toUpperCase(),
            ),
            h("span", null,
              h("strong", null, module.moduleId),
              h("small", null,
                (module.targetKind === "core" ? "目标核心" : "目标扩展")
                  + " · " + module.moduleVersion
                  + " · " + filled + "/" + (module.fields || []).length + " 字段"
                  + (requiredMissing.length
                    ? " · 缺 " + requiredMissing.length
                    : ""),
              ),
            ),
            h("span", { className: "flyleaf-flow__module-actions" },
              h("span", {
                className: "flyleaf-flow__status",
                "data-status": requiredMissing.length
                  ? "missing"
                  : moduleForm.enabled
                    ? "ready"
                    : "unsupported",
              }, statusLabel),
              h("span", {
                className: "flyleaf-flow__section-chevron",
                "aria-hidden": "true",
              }, expanded ? "−" : "＋"),
            ),
          ),
          h("label", { className: "flyleaf-flow__module-switch" },
            h("input", {
              type: "checkbox",
              checked: moduleForm.enabled,
              disabled: module.required,
              "aria-label": "启用模块 " + module.moduleId,
              onChange: event =>
                updateModuleEnabled(module.moduleId, event.target.checked),
            }),
            module.required ? "必需" : "启用",
          ),
        ),
        h("div", {
          className: "flyleaf-flow__module-body",
          hidden: !expanded,
        },
          h("div", { className: "flyleaf-flow__module-summary" },
            h("span", null,
              module.readbackFields?.length
                ? module.readbackFields.length + " 个读回字段"
                : "无读回声明",
            ),
            h("span", null,
              moduleForm.enabled ? "保存后等待冻结与读回" : "停用后不进入冻结",
            ),
          ),
          moduleForm.enabled
            ? h("div", { className: "flyleaf-flow__module-field-list" },
                (module.fields || []).map(field =>
                  h("div", {
                    key: field.path,
                    className: "flyleaf-flow__module-field"
                      + (field.type === "object" || field.type === "array"
                        ? " is-wide"
                        : ""),
                    "data-module-field": module.moduleId + "." + field.path,
                    "data-field-type": field.type,
                  },
                    h("div", { className: "flyleaf-flow__module-field-head" },
                      h("strong", null, moduleFieldLabel(field)),
                      h("small", null,
                        field.required
                          ? h("span", { className: "flyleaf-flow__module-required" },
                              "必填",
                            )
                          : "可选",
                      ),
                    ),
                    h("code", null, field.path),
                    renderModuleField(module, field),
                    h("p", { className: "flyleaf-flow__hint" },
                      moduleFieldHint(field),
                    ),
                  ),
                ),
              )
            : h("p", { className: "flyleaf-flow__module-empty" },
                "该模块当前未启用。启用后才会显示目标卡声明的字段。",
              ),
        ),
      );
    }

    if (packageState.loading) {
      return h("section", {
        className: "flyleaf-flow__stage",
        hidden: !visible,
        "aria-busy": "true",
      },
        h("div", { className: "flyleaf-flow__loading" },
          h("div", null,
            h("strong", null, "正在展开沙盘起始包"),
            h("p", null, "重新核对本局目标、目标卡变量 Schema 和已保存的模块。"),
          ),
        ),
      );
    }

    const context = packageState.context;
    const values = startingPackageCoreFromForm(packageState.form.core);
    const required = STARTING_PACKAGE_REQUIRED_FIELDS.filter((field) => {
      const value = sceneFieldValue(values, field.path);
      return typeof value === "string" && value.trim();
    }).length;
    const requiredTotal = STARTING_PACKAGE_REQUIRED_FIELDS.length;
    const missingFields = STARTING_PACKAGE_REQUIRED_FIELDS.filter((field) => {
      const value = sceneFieldValue(values, field.path);
      return typeof value !== "string" || !value.trim();
    });
    const missing = missingFields.map(field => field.label).join("、");
    const sectionPresentations = STARTING_PACKAGE_SECTION_DEFINITIONS.map(
      (section) => {
        const sectionMissing = startingPackageSectionMissingFields(section, values);
        return {
          ...section,
          missingFields: sectionMissing,
          summary: section.summary(values),
          status: startingPackageSectionStatus(section, values, sectionMissing),
        };
      },
    );
    const capability = context?.capabilities?.selected || null;
    const capabilityStatus = context?.capabilities?.status || "unavailable";
    const target = capability?.target || null;
    const canSave = capabilityStatus === "available"
      && capability !== null
      && !packageState.busy
      && context?.staleReason === null;
    const withLocalCandidates = fillEmptySceneFieldsFromExtraction(
      packageState.form.core,
      analysis,
    );
    const hasFillableLocalCandidates = !sceneValuesEqual(
      startingPackageCoreFromForm(packageState.form.core),
      startingPackageCoreFromForm(withLocalCandidates),
    );
    const unsupported = context?.draft?.validation?.unsupported || [];

    return h("section", {
      className: "flyleaf-flow__stage",
      hidden: !visible,
      "data-starting-package": "v2",
      "data-starting-package-revision": context?.draft
        ? String(context.draft.revision)
        : "",
      "data-target-status": capabilityStatus,
    },
      h("header", { className: "flyleaf-flow__hero" },
        h("span", { className: "flyleaf-flow__kicker" },
          "Stage 03 / Sandbox Starting Package",
        ),
        h("h1", null, "把这一局，交给目标卡自己的变量。"),
        h("p", null,
          "共同核心只记录第 0 回合确定的事实；沙盘模块只来自当前卡已注册的变量 Schema。"
            + "本页不会选择适配器，也不会复制第二套卡片或世界书。",
        ),
        h("div", { className: "flyleaf-flow__hero-note" },
          h("span", null, "必填 " + required + " / " + requiredTotal),
          h("span", null, "草稿 " + (context?.draft
            ? "revision " + context.draft.revision
            : "尚未保存")),
          h("span", null, "本局目标 " + (target
            ? target.gameMode
            : capabilityStatus === "ambiguous"
              ? "不明确"
              : "仅核心")),
        ),
      ),
      h("div", { className: "flyleaf-flow__stage-layout" },
        h("div", { className: "flyleaf-flow__column" },
          h("section", {
            className: "flyleaf-flow__live",
            "aria-live": "polite",
          },
            h("p", null,
              ...sceneSummaryLeadNodes(h, {
                name: values.protagonist.displayName,
                identity: values.protagonist.identity,
                time: values.scene.time,
                location: values.scene.location,
              }),
              h("br"),
              values.scene.situation.trim()
                || "开场情境仍待确认。",
            ),
          ),
          selectedOpeningBindingCard(h, analysis),
          h("section", {
            className: "flyleaf-flow__card flyleaf-flow__target-card",
            "data-target-binding": "server-owned",
          },
            h("header", { className: "flyleaf-flow__card-header" },
              h("div", null,
                h("span", { className: "flyleaf-flow__eyebrow" }, "TARGET BINDING"),
                h("h3", null, "本局目标"),
                h("p", null,
                  "由当前对局的卡片、GameMode 和已注册变量 Schema 自动确定；玩家不需要选择适配器。",
                ),
              ),
              h("span", {
                className: "flyleaf-flow__status",
                "data-status": capabilityStatus === "available"
                  ? "ready"
                  : capabilityStatus === "ambiguous"
                    ? "ambiguous"
                    : "missing",
              }, capabilityStatus === "available"
                ? "已自动绑定"
                : capabilityStatus === "ambiguous"
                  ? "目标不明确"
                  : capabilityStatus === "core-only"
                    ? "仅核心"
                    : "不可用"),
            ),
            h("div", { className: "flyleaf-flow__card-body" },
              target
                ? h("div", null,
                    h("div", { className: "flyleaf-flow__target-row" },
                      h("span", null, "引擎"),
                      h("strong", null,
                        target.engineFamily + " · " + target.gameMode,
                      ),
                    ),
                    h("div", { className: "flyleaf-flow__target-row" },
                      h("span", null, "变量 Schema"),
                      h("strong", null,
                        target.variableSchemaId + "@"
                          + target.variableSchemaVersion,
                      ),
                    ),
                    h("div", { className: "flyleaf-flow__target-row" },
                      h("span", null, "自动绑定"),
                      h("code", null, target.adapterId + "@"
                        + target.adapterVersion),
                    ),
                    h("div", { className: "flyleaf-flow__target-row" },
                      h("span", null, "能力摘要"),
                      h("code", null, target.capabilityDigest),
                    ),
                    context?.capabilities?.staleReason
                      ? h("p", {
                          className: "flyleaf-flow__save-notice flyleaf-flow__warning",
                        }, context.capabilities.staleReason)
                      : null,
                  )
                : h("div", { className: "flyleaf-flow__module-unsupported" },
                    h("strong", null,
                      capabilityStatus === "ambiguous"
                        ? "目标不唯一，已失败关闭"
                        : "当前卡没有可用的沙盘目标",
                    ),
                    h("span", null,
                      context?.capabilities?.reason
                        || "沙盘模块需要目标卡明确声明变量 Schema。",
                    ),
                    h("span", null,
                      "这里不会显示适配器选择，也不会按注册顺序猜测目标。",
                    ),
                  ),
            ),
          ),
          sectionPresentations.map(renderCoreSection),
          h("section", { className: "flyleaf-flow__section-group" },
            h("header", { className: "flyleaf-flow__section-group-head" },
              h("h2", null, "目标卡模块"),
              h("p", null,
                "模块、字段、必填项和读回字段都由当前卡的变量 Schema 声明；"
                  + "停用模块不会删除已经保存的值。",
              ),
            ),
            capability && capability.modules.length
              ? h("div", { className: "flyleaf-flow__module-grid" },
                  capability.modules.map(renderModule),
                )
              : h("div", { className: "flyleaf-flow__module-unsupported" },
                  h("strong", null,
                    capabilityStatus === "core-only"
                      ? "沙盘模块暂不适配"
                      : "没有可编辑的沙盘模块",
                  ),
                  h("span", null,
                    context?.capabilities?.reason
                      || "当前目标没有声明可写入的模块。",
                  ),
                  h("span", null,
                    "共同核心仍可编辑；未声明模块不会生成空表单，也不会被伪造为已生效。",
                  ),
                ),
            unsupported.length
              ? h("div", { className: "flyleaf-flow__module-unsupported" },
                  h("strong", null, "已保存但当前不支持的模块"),
                  unsupported.map(item =>
                    h("span", { key: item.moduleId },
                      item.moduleId + " · " + item.reason,
                    ),
                  ),
                )
              : null,
          ),
        ),
        h("aside", { className: "flyleaf-flow__aside" },
          h("section", { className: "flyleaf-flow__card" },
            h("div", { className: "flyleaf-flow__card-body" },
              h("h3", { className: "flyleaf-flow__aside-title" }, "起始包进度"),
              h("p", { className: "flyleaf-flow__aside-copy" },
                missing
                  ? "还需补全：" + missing + "。未完成时仍可保存草稿。"
                  : requiredTotal + " 个共同核心必填项已经完成。",
              ),
              missing
                ? h("button", {
                    type: "button",
                    className: "flyleaf-flow__inline-action flyleaf-flow__inline-action--full",
                    onClick: () => {
                      setExpandedSections((previous) => {
                        const next = { ...previous };
                        for (const section of sectionPresentations) {
                          if (section.missingFields.length > 0) {
                            next[section.id] = true;
                          }
                        }
                        return next;
                      });
                    },
                  }, "展开待补分节")
                : null,
              hasFillableLocalCandidates
                ? h("button", {
                    type: "button",
                    className: "flyleaf-flow__inline-action flyleaf-flow__inline-action--full",
                    "data-fill-local-candidates": "true",
                    onClick: fillEmptyLocalCandidates,
                  }, "填入空缺字段的本地候选")
                : null,
              h("div", {
                className: "flyleaf-flow__progress",
                "aria-label": "共同核心必填完成度 "
                  + required + " / " + requiredTotal,
              },
                Array.from({ length: requiredTotal }, (_, index) =>
                  h("span", {
                    key: "sandbox-progress-" + index,
                    className: index < required ? "is-ready" : "",
                  }),
                ),
              ),
              h("dl", { className: "flyleaf-flow__summary-list" },
                h("div", null,
                  h("dt", null, "必填完成"),
                  h("dd", null, required + " / " + requiredTotal),
                ),
                h("div", null,
                  h("dt", null, "目标"),
                  h("dd", null, target
                    ? target.gameMode
                    : "未绑定"),
                ),
                h("div", null,
                  h("dt", null, "模块"),
                  h("dd", null,
                    capability?.modules?.length
                      ? capability.modules.length + " 个"
                      : "0 个",
                  ),
                ),
                h("div", null,
                  h("dt", null, "草稿"),
                  h("dd", null, context?.draft
                    ? "revision " + context.draft.revision
                    : "尚未保存"),
                ),
              ),
            ),
          ),
          h("section", { className: "flyleaf-flow__card" },
            h("div", { className: "flyleaf-flow__card-body" },
              h("h3", { className: "flyleaf-flow__aside-title" }, "本阶段边界"),
              h("p", { className: "flyleaf-flow__aside-copy" },
                "这里只保存本局起始包，不启动引擎、不写运行期状态，也不把未读回的模块显示为已生效。",
              ),
              h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
                "沙盘模块的冻结、交接和读回将在 7E 接通；本页保存不会伪造 Receipt。",
              ),
            ),
          ),
          context?.staleReason
            ? h("section", { className: "flyleaf-flow__card" },
                h("div", { className: "flyleaf-flow__card-body" },
                  h("h3", { className: "flyleaf-flow__aside-title" }, "草稿需要复查"),
                  h("p", {
                    className: "flyleaf-flow__save-notice flyleaf-flow__warning",
                  }, context.staleReason),
                ),
              )
            : null,
          packageState.error
            ? h("p", { className: "flyleaf-flow__error", role: "alert" },
                packageState.error.message,
              )
            : null,
          packageState.notice
            ? h("p", { className: "flyleaf-flow__save-notice", role: "status" },
                packageState.notice,
              )
            : null,
          h("div", { className: "flyleaf-flow__actions" },
            h("button", {
              type: "button",
              className: "flyleaf-flow__secondary",
              onClick: onBack,
            }, "← 返回世界检测"),
            h("button", {
              type: "button",
              className: "flyleaf-flow__secondary",
              "data-save-starting-package": "true",
              disabled: !canSave,
              onClick: () => void saveDraft(),
            }, packageState.busy ? "正在保存…" : "保存沙盘起始包"),
            h("button", {
              type: "button",
              className: "flyleaf-flow__primary",
              "data-continue-starting-package": "true",
              disabled: !canSave || required < requiredTotal,
              onClick: () => void continueToOpening(),
            }, required < requiredTotal
              ? "补全共同核心后继续"
              : packageState.busy
                ? "正在保存…"
                : dirty || !context?.draft
                  ? "保存并继续到开场白 →"
                  : "继续到开场白 →"),
          ),
          h("p", { className: "flyleaf-flow__hint" },
            "保存是显式操作；刷新后会按当前 gameId 恢复本局草稿。",
          ),
          h("div", { className: "flyleaf-flow__coming" },
            h("span", null, "下一阶段：沙盘开场白与冻结交接"),
            h("span", null, "7E"),
          ),
        ),
      ),
    );
  }

  function OpeningStage({
    analysis,
    visible,
    onBack,
    onBackToAnalysis,
    onContinue,
    onDirtyChange,
    discardToken,
    refreshToken,
  }) {
    const [openingState, setOpeningState] = React.useState({
      loading: true,
      busy: false,
      context: null,
      form: {
        mode: "custom",
        sourceOpeningId: null,
        content: "",
      },
      savedValues: null,
      error: null,
      notice: "",
    });
    const selectedSourceIds = analysis.sourceScope.selectedSources
      .map(source => source.sourceId);

    async function loadDraft() {
      setOpeningState(previous => ({
        ...previous,
        loading: previous.context === null,
        busy: previous.context !== null,
        error: null,
        notice: "",
      }));
      try {
        const context = validateOpeningDraftContext(
          await tavernUi.callHost(handlerName, {
            op: "readOpeningDraft",
            gameId: targetGameId,
            analysisId: analysis.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
          }),
          targetGameId,
        );
        const bindingConflict = openingDraftBindingConflict(
          context.draft,
          context,
        );
        const form = openingFormFromDraft(context.draft, context);
        setOpeningState({
          loading: false,
          busy: false,
          context,
          form,
          savedValues: openingSavedValues(context.draft)
            || openingValuesFromForm(form),
          error: null,
          notice: bindingConflict
            ? "已保存草稿引用了另一作者开场，未自动套用到当前绑定。"
              + "请核对后重新保存，或返回 Page 2 更换开场。"
            : "",
        });
      } catch (error) {
        setOpeningState(previous => ({
          ...previous,
          loading: false,
          busy: false,
          error: publicError(error, "OPENING_FLOW_OPENING_READ_FAILED"),
        }));
      }
    }

    React.useEffect(() => {
      void loadDraft();
    }, [analysis.analysisId, refreshToken]);

    const currentValues = openingValuesFromForm(openingState.form);
    const dirty = openingState.savedValues !== null
      && !sceneValuesEqual(currentValues, openingState.savedValues);

    React.useEffect(() => {
      onDirtyChange?.(dirty);
    }, [dirty]);

    React.useEffect(() => {
      if (!discardToken || !openingState.context) return;
      const bindingConflict = openingDraftBindingConflict(
        openingState.context.draft,
        openingState.context,
      );
      const form = openingFormFromDraft(
        openingState.context.draft,
        openingState.context,
      );
      setOpeningState(previous => ({
        ...previous,
        form,
        savedValues: openingSavedValues(openingState.context.draft)
          || openingValuesFromForm(form),
        error: null,
        notice: bindingConflict
          ? "已放弃未保存的修改；已保存草稿仍来自另一作者开场，"
            + "请重新保存或返回 Page 2 更换开场。"
          : "已放弃未保存的开场白修改。",
      }));
    }, [discardToken]);

    function updateForm(field, value) {
      setOpeningState(previous => ({
        ...previous,
        form: { ...previous.form, [field]: value },
        notice: "",
      }));
    }

    function selectMode(mode) {
      const context = openingState.context;
      if (!context) return;
      if (mode === "custom") {
        setOpeningState(previous => ({
          ...previous,
          form: {
            ...previous.form,
            mode: "custom",
            sourceOpeningId: null,
            content: previous.form.mode === "custom"
              ? previous.form.content
              : "",
          },
          notice: "",
        }));
        return;
      }
      const boundOpening = context.boundOpening;
      if (!boundOpening) return;
      setOpeningState(previous => ({
        ...previous,
        form: {
          mode,
          sourceOpeningId: boundOpening.openingId,
          content: previous.form.mode === mode
            ? previous.form.content
            : boundOpening.content,
        },
        notice: "",
      }));
    }

    async function saveOpeningDraft() {
      if (openingState.busy || !openingState.context) return false;
      setOpeningState(previous => ({
        ...previous,
        busy: true,
        error: null,
        notice: "",
      }));
      try {
        const context = validateOpeningDraftContext(
          await tavernUi.callHost(handlerName, {
            op: "saveOpeningDraft",
            gameId: targetGameId,
            analysisId: openingState.context.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
            expectedRevision: openingState.context.draft?.revision ?? null,
            values: openingValuesFromForm(openingState.form),
          }),
          targetGameId,
        );
        const bindingConflict = openingDraftBindingConflict(
          context.draft,
          context,
        );
        const form = openingFormFromDraft(context.draft, context);
        setOpeningState({
          loading: false,
          busy: false,
          context,
          form,
          savedValues: openingSavedValues(context.draft)
            || openingValuesFromForm(form),
          error: null,
          notice: bindingConflict
            ? "服务端仍返回了另一作者开场的草稿，本次结果未视为已对齐；"
              + "请返回 Page 2 检查来源。"
            : context.draft
              ? "开场白已保存 · revision " + context.draft.revision
              : "",
        });
        return !bindingConflict;
      } catch (error) {
        setOpeningState(previous => ({
          ...previous,
          busy: false,
          error: publicError(error, "OPENING_FLOW_OPENING_SAVE_FAILED"),
        }));
        return false;
      }
    }

    async function continueToReview() {
      if (openingState.busy || !openingState.context) return;
      if (openingState.context.draft && !dirty) {
        onContinue?.();
        return;
      }
      const saved = await saveOpeningDraft();
      if (saved) onContinue?.();
    }

    if (openingState.loading) {
      return h("section", {
        className: "flyleaf-flow__stage",
        hidden: !visible,
        "aria-busy": "true",
      },
        h("div", { className: "flyleaf-flow__loading" },
          h("div", null,
            h("strong", null, "正在准备开场白"),
            h("p", null, "读取已保存起始包和当前人物卡提供的开场文本。"),
          ),
        ),
      );
    }

    const context = openingState.context;
    const extraction = extractionFor(analysis);
    const openingExtraction = extractionField(analysis, "opening.text");
    const boundOpening = context?.boundOpening || null;
    const sceneValues = context?.sceneDraft.values;
    const modeOptions = [
      {
        mode: "card",
        title: "沿用绑定原开场",
        description: "直接使用 Page 2 绑定的作者开场正文，不改写。",
      },
      {
        mode: "rewrite",
        title: "基于绑定开场改写",
        description: "从绑定正文起稿，只在本页手动调整最终叙事。",
      },
      {
        mode: "custom",
        title: "完全自定义",
        description: "不使用作者开场正文，完全自行编写。",
      },
    ];
    const modeLabel = modeOptions.find(item =>
      item.mode === openingState.form.mode)?.title || "尚未选择";
    const contentLength = openingState.form.content.trim().length;
    const canSave = contentLength > 0 && openingState.context !== null;

    return h("section", {
      className: "flyleaf-flow__stage",
      hidden: !visible,
      "data-opening-draft-revision": context?.draft
        ? String(context.draft.revision)
        : "",
    },
      h("header", { className: "flyleaf-flow__hero" },
        h("span", { className: "flyleaf-flow__kicker" }, "Stage 04 / Opening Text"),
        h("h1", null, "这一局，从哪里开口？"),
        h("p", null,
          "开场白是叙事入口，不会覆盖 Stage 3 保存的人物、地点、关系和状态。",
        ),
        h("div", { className: "flyleaf-flow__hero-note" },
          h("span", null, "起始包 revision " + (context?.sceneDraft.revision ?? "—")),
          h("span", null, boundOpening
            ? "1 个本局绑定开场"
            : "尚未绑定作者开场"),
          h("span", null, "Page 2 是唯一开场选择入口"),
        ),
      ),
      h("div", { className: "flyleaf-flow__stage-layout" },
        h("div", { className: "flyleaf-flow__column" },
          h("section", { className: "flyleaf-flow__live", "aria-live": "polite" },
            h("p", null,
              ...sceneSummaryLeadNodes(h, {
                name: sceneValues?.protagonist.displayName,
                identity: sceneValues?.protagonist.identity,
                time: sceneValues?.scene.time,
                location: sceneValues?.scene.location,
              }),
              h("br"),
              sceneValues?.scene.situation?.trim()
                || "起始包还没有明确情境。",
            ),
          ),
          boundOpeningCard(h, context, onBackToAnalysis),
          h("section", { className: "flyleaf-flow__card" },
            h("header", { className: "flyleaf-flow__card-header" },
              h("div", null,
                h("span", { className: "flyleaf-flow__eyebrow" }, "OPENING STYLE"),
                h("h3", null, "选择开场方式"),
                h("p", null, "先决定如何处理原开场，再编辑最终正文。"),
              ),
            ),
            h("div", { className: "flyleaf-flow__card-body" },
              h("div", { className: "flyleaf-flow__opening-mode-grid" },
                modeOptions.map(option =>
                  h("button", {
                    key: option.mode,
                    type: "button",
                    className: "flyleaf-flow__opening-mode",
                    "data-opening-text-mode": option.mode,
                    "data-selected": openingState.form.mode === option.mode
                      ? "true"
                      : "false",
                    disabled: option.mode !== "custom" && !boundOpening,
                    onClick: () => selectMode(option.mode),
                  },
                    h("strong", null, option.title),
                    h("span", null, option.description),
                  ),
                ),
              ),
            ),
          ),
          h("section", { className: "flyleaf-flow__card" },
            h("header", { className: "flyleaf-flow__card-header" },
              h("div", null,
                h("span", { className: "flyleaf-flow__eyebrow" }, "OPENING TEXT"),
                h("h3", null, openingState.form.mode === "card"
                  ? "读一遍即将使用的绑定原开场"
                  : openingState.form.mode === "rewrite"
                    ? "在绑定开场基础上改写"
                    : "写一个完全自定义的开场"),
                h("p", null, openingState.form.mode === "card"
                  ? "正文只来自本局绑定开场；保存时会再次由服务端读取和校验。"
                  : openingState.form.mode === "rewrite"
                    ? "从绑定开场正文起稿；本页修改不会改变 Page 3 的起始包事实。"
                    : "自定义不需要作者开场；不会调用模型，也不会改变起始包状态。",
                ),
              ),
            ),
            h("div", { className: "flyleaf-flow__card-body" },
              openingState.form.mode === "card"
                ? h("div", {
                    className: "flyleaf-flow__opening-preview",
                    "data-opening-preview": "true",
                    "data-opening-preview-source": boundOpening?.openingId || "",
                  }, openingState.form.content || "绑定开场正文为空。")
                : h("div", { className: "flyleaf-flow__field" },
                    h("div", { className: "flyleaf-flow__field-head" },
                      h("label", { htmlFor: "flow-opening-content" }, "开场白正文"),
                      h("span", { className: "flyleaf-flow__requirement is-required" },
                        "必填",
                      ),
                    ),
                    h("textarea", {
                      id: "flow-opening-content",
                      className: "flyleaf-flow__textarea flyleaf-flow__opening-editor",
                      value: openingState.form.content,
                      maxLength: 12000,
                      placeholder: "写这一段开场真正发生的内容。",
                      onChange: event => updateForm("content", event.target.value),
                    }),
                    h("p", { className: "flyleaf-flow__hint" },
                      openingState.form.mode === "rewrite"
                        ? "这里只保存最终叙事正文，不创建第二个作者开场。"
                        : "只保存这一段最终正文，不保留作者开场列表。",
                    ),
                  ),
            ),
          ),
        ),
        h("aside", { className: "flyleaf-flow__aside" },
          h("section", { className: "flyleaf-flow__card" },
            h("div", { className: "flyleaf-flow__card-body" },
              h("h3", { className: "flyleaf-flow__aside-title" }, "开场白进度"),
              h("p", { className: "flyleaf-flow__aside-copy" },
                canSave
                  ? "开场正文已经可以保存。"
                  : "还需要一段非空的开场正文。",
              ),
              h("dl", { className: "flyleaf-flow__summary-list" },
                h("div", null,
                  h("dt", null, "当前方式"),
                  h("dd", null, modeLabel),
                ),
                h("div", null,
                  h("dt", null, "正文长度"),
                  h("dd", null, contentLength + " 字"),
                ),
                openingExtraction
                  ? h("div", null,
                      h("dt", null, "本地开场"),
                      h("dd", null,
                        extractionStatusLabel(openingExtraction.status)
                        + " · " + openingExtraction.valueCandidates.length + " 个候选",
                      ),
                    )
                  : null,
                h("div", null,
                  h("dt", null, "起始包"),
                  h("dd", null, "revision " + (context?.sceneDraft.revision ?? "—")),
                ),
                h("div", null,
                  h("dt", null, "开场草稿"),
                  h("dd", null, context?.draft
                    ? "revision " + context.draft.revision
                    : "尚未保存"),
                ),
              ),
            ),
          ),
          h("section", { className: "flyleaf-flow__card" },
            h("div", { className: "flyleaf-flow__card-body" },
              h("h3", { className: "flyleaf-flow__aside-title" }, "本阶段边界"),
              h("p", { className: "flyleaf-flow__aside-copy" },
                "开场白只负责叙事入口。若叙事与起始包冲突，以已经确认的起始包状态为准，不会静默改写人物、地点或程序变量。",
              ),
              h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
                "当前版本先支持原开场、手动改写和自定义；AI 候选不在此阶段自动生成。",
              ),
            ),
          ),
          context?.staleReason
            ? h("section", { className: "flyleaf-flow__card" },
                h("div", { className: "flyleaf-flow__card-body" },
                  h("h3", { className: "flyleaf-flow__aside-title" }, "开场草稿需要复查"),
                  h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
                    context.staleReason,
                  ),
                ),
              )
            : null,
          openingState.error
            ? h("p", { className: "flyleaf-flow__error", role: "alert" },
                openingState.error.message,
              )
            : null,
          openingState.notice
            ? h("p", { className: "flyleaf-flow__save-notice", role: "status" },
                openingState.notice,
              )
            : null,
          h("div", { className: "flyleaf-flow__actions" },
            h("button", {
              type: "button",
              className: "flyleaf-flow__secondary",
              onClick: onBack,
            }, "← 返回起始包"),
            h("button", {
              type: "button",
              className: "flyleaf-flow__secondary",
              disabled: openingState.busy || !canSave,
              onClick: () => void saveOpeningDraft(),
            }, openingState.busy ? "正在保存…" : "保存开场白草稿"),
            h("button", {
              type: "button",
              className: "flyleaf-flow__primary",
              disabled: openingState.busy || !canSave,
              onClick: () => void continueToReview(),
            }, openingState.busy
              ? "正在保存…"
              : openingState.context?.draft && !dirty
                ? "继续到审核 →"
                : "保存并继续到审核 →"),
          ),
          h("p", { className: "flyleaf-flow__hint" },
            "离开前请保存。未保存的开场白修改不会自动保留。",
          ),
          h("div", { className: "flyleaf-flow__coming" },
            h("span", null, "下一阶段：来源、风险与冻结审核"),
            h("span", null, "Stage 5"),
          ),
        ),
      ),
    );
  }

  function OpeningReviewStage({
    analysis,
    visible,
    onBack,
    onEditScene,
    onEditOpening,
    onFrozen,
    onContinue,
    refreshToken,
  }) {
    const [reviewState, setReviewState] = React.useState({
      loading: true,
      busy: false,
      context: null,
      error: null,
      notice: "",
    });
    const selectedSourceIds = analysis.sourceScope.selectedSources
      .map(source => source.sourceId);

    async function loadReview() {
      setReviewState(previous => ({
        ...previous,
        loading: previous.context === null,
        busy: previous.context !== null,
        error: null,
      }));
      try {
        const context = validateOpeningReviewContext(
          await tavernUi.callHost(handlerName, {
            op: "readOpeningReview",
            gameId: targetGameId,
            analysisId: analysis.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
          }),
          targetGameId,
        );
        setReviewState({
          loading: false,
          busy: false,
          context,
          error: null,
          notice: "",
        });
      } catch (error) {
        setReviewState(previous => ({
          ...previous,
          loading: false,
          busy: false,
          error: publicError(error, "OPENING_FLOW_REVIEW_READ_FAILED"),
        }));
      }
    }

    async function freezeReview() {
      if (reviewState.busy || !reviewState.context) return;
      setReviewState(previous => ({
        ...previous,
        busy: true,
        error: null,
        notice: "",
      }));
      try {
        const context = validateOpeningReviewContext(
          await tavernUi.callHost(handlerName, {
            op: "freezeOpeningSetup",
            gameId: targetGameId,
            analysisId: analysis.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
            expectedFrozenRevision:
              reviewState.context.frozenOpening?.frozenRevision ?? null,
          }),
          targetGameId,
        );
        setReviewState({
          loading: false,
          busy: false,
          context,
          error: null,
          notice: "起始包和最终开场已冻结；尚未启动或写入目标引擎。",
        });
        onFrozen?.(context);
      } catch (error) {
        setReviewState(previous => ({
          ...previous,
          busy: false,
          error: publicError(error, "OPENING_FLOW_FREEZE_FAILED"),
        }));
      }
    }

    React.useEffect(() => {
      void loadReview();
    }, [analysis.analysisId, refreshToken]);

    function reviewList(items, tone) {
      if (!items.length) {
        return h("p", {
          className: "flyleaf-flow__review-empty",
          "data-review-empty": tone,
        }, tone === "technical"
          ? "没有技术阻断。"
          : tone === "narrative"
            ? "没有叙事提示。"
            : "没有额外说明。",
        );
      }
      return h("div", {
        className: "flyleaf-flow__review-list",
        "data-review-group": tone,
      },
        items.map(item => h("article", {
          key: item.code + ":" + item.title,
          className: "flyleaf-flow__review-item",
          "data-review-code": item.code,
          "data-review-tone": tone,
        },
          h("div", null,
            h("strong", null, item.title),
            h("small", null, item.code),
          ),
          h("p", null, item.message),
          (item.page === "scene" || item.page === "opening")
            ? h("button", {
                type: "button",
                className: "flyleaf-flow__inline-action",
                "data-review-fix": item.page,
                onClick: item.page === "scene" ? onEditScene : onEditOpening,
              }, item.page === "scene" ? "返回起始包修改" : "返回开场白修改")
            : null,
        )),
      );
    }

    if (reviewState.loading) {
      return h("section", {
        className: "flyleaf-flow__stage",
        hidden: !visible,
        "aria-busy": "true",
      },
        h("div", { className: "flyleaf-flow__loading" },
          h("div", null,
            h("strong", null, "正在核对这一局"),
            h("p", null, "重新读取已保存起始包、最终开场、来源和卡片 revision。"),
          ),
        ),
      );
    }

    const context = reviewState.context;
    const review = context?.openingReview;
    const startingPackageDraft = context?.startingPackageDraft || null;
    const values = startingPackageDraft?.core || context?.sceneDraft?.values;
    const opening = context?.openingDraft;
    const technical = review?.technical || [];
    const narrative = review?.narrative || [];
    const info = review?.info || [];
    const frozen = context?.frozenOpening || null;
    const frozenReady = frozen !== null && context?.frozenStaleReason === null;
    return h("section", {
      className: "flyleaf-flow__stage flyleaf-flow__review-stage",
      hidden: !visible,
      "data-opening-review": "true",
      "data-review-can-freeze": review?.canFreeze === true ? "true" : "false",
    },
      h("header", { className: "flyleaf-flow__hero" },
        h("span", { className: "flyleaf-flow__kicker" }, "Stage 05 / Review & Freeze"),
        h("h1", null, "这一局，能不能安全地开始？"),
        h("p", null,
          "这里不重新编辑整套字段，只核对最终起始状态、最终开场和仍然阻止交接的技术问题。",
        ),
        h("div", { className: "flyleaf-flow__hero-note" },
          h("span", null, review?.summary || "正在重算审核"),
          h("span", null, "叙事提示不会阻止冻结"),
          h("span", null, "冻结不等于引擎已接收"),
        ),
      ),
      h("div", { className: "flyleaf-flow__stage-layout" },
        h("div", { className: "flyleaf-flow__column" },
          h("section", { className: "flyleaf-flow__card" },
            h("header", { className: "flyleaf-flow__card-header" },
              h("div", null,
                h("span", { className: "flyleaf-flow__eyebrow" }, "TECHNICAL GATE"),
                h("h3", null, review?.canFreeze ? "技术检查通过" : "技术检查仍有阻断"),
                h("p", null, review?.summary || "审核结果不可用。"),
              ),
              h("span", {
                className: "flyleaf-flow__status",
                "data-status": review?.canFreeze ? "ready" : "missing",
              }, review?.canFreeze ? "可冻结" : "阻止冻结"),
            ),
            h("div", { className: "flyleaf-flow__card-body" },
              reviewList(technical, "technical"),
            ),
          ),
          h("section", { className: "flyleaf-flow__card" },
            h("header", { className: "flyleaf-flow__card-header" },
              h("div", null,
                h("span", { className: "flyleaf-flow__eyebrow" }, "NARRATIVE REVIEW"),
                h("h3", null, "叙事提示"),
                h("p", null, "这些提示不会自动改写状态，也不会阻止冻结。"),
              ),
              h("span", { className: "flyleaf-flow__card-meta" },
                narrative.length + " 条提示",
              ),
            ),
            h("div", { className: "flyleaf-flow__card-body" },
              reviewList(narrative, "narrative"),
            ),
          ),
          values
            ? h("section", { className: "flyleaf-flow__card" },
                h("header", { className: "flyleaf-flow__card-header" },
                  h("div", null,
                    h("span", { className: "flyleaf-flow__eyebrow" }, "FINAL STATE"),
                    h("h3", null, "最终起始状态"),
                    h("p", null, "冻结后这份值不会被静默改写。"),
                  ),
                  h("span", { className: "flyleaf-flow__card-meta" },
                    "revision " + context.sceneDraft.revision,
                  ),
                ),
                h("div", { className: "flyleaf-flow__card-body" },
                  h("div", { className: "flyleaf-flow__live" },
                    h("p", null,
                      ...sceneSummaryLeadNodes(h, {
                        name: values.protagonist.displayName,
                        identity: values.protagonist.identity,
                        time: values.scene.time,
                        location: values.scene.location,
                      }),
                      h("br"),
                      values.scene.situation?.trim()
                        || "情境尚未填写。",
                    ),
                  ),
                  h("dl", { className: "flyleaf-flow__summary-list" },
                    h("div", null,
                      h("dt", null, "在场人物"),
                      h("dd", null, values.cast.present.length
                        ? values.cast.present.join("、")
                        : "未指定"),
                    ),
                    h("div", null,
                      h("dt", null, "初始关系"),
                      h("dd", null, values.relationships.length
                        ? values.relationships.map(item =>
                            item.person + " · " + item.relation).join("；")
                        : "未指定"),
                    ),
                    h("div", null,
                      h("dt", null, "来源"),
                      h("dd", null,
                        (context.sceneDraft.sourceRefs?.length || 0) + " 个资料源",
                      ),
                    ),
                  ),
                ),
              )
            : null,
          startingPackageDraft?.target
            ? h("section", { className: "flyleaf-flow__card" },
                h("header", { className: "flyleaf-flow__card-header" },
                  h("div", null,
                    h("span", { className: "flyleaf-flow__eyebrow" }, "TARGET"),
                    h("h3", null, "沙盘目标与模块"),
                    h("p", null, "冻结会绑定这份目标、变量 Schema 和模块值。"),
                  ),
                  h("span", { className: "flyleaf-flow__card-meta" },
                    startingPackageDraft.modules.filter(module =>
                      module.enabled).length + " 个启用模块",
                  ),
                ),
                h("div", { className: "flyleaf-flow__card-body" },
                  h("dl", { className: "flyleaf-flow__summary-list" },
                    h("div", null,
                      h("dt", null, "引擎"),
                      h("dd", null,
                        startingPackageDraft.target.engineFamily + " · "
                          + startingPackageDraft.target.gameMode,
                      ),
                    ),
                    h("div", null,
                      h("dt", null, "变量 Schema"),
                      h("dd", null,
                        startingPackageDraft.target.variableSchemaId + "@"
                          + startingPackageDraft.target.variableSchemaVersion,
                      ),
                    ),
                    h("div", null,
                      h("dt", null, "自动绑定"),
                      h("dd", null,
                        startingPackageDraft.target.adapterId + "@"
                          + startingPackageDraft.target.adapterVersion,
                      ),
                    ),
                  ),
                  h("div", { className: "flyleaf-flow__module-grid" },
                    startingPackageDraft.modules.map(module =>
                      h("article", {
                        key: module.moduleId,
                        className: "flyleaf-flow__module-unsupported",
                        "data-review-module": module.moduleId,
                        "data-module-enabled": module.enabled ? "true" : "false",
                      },
                        h("strong", null,
                          module.moduleId + " · " + module.moduleVersion,
                        ),
                        h("span", null,
                          module.enabled ? "已启用" : "未启用",
                        ),
                        h("span", null,
                          Object.keys(module.values || {}).length
                            + " 个字段值",
                        ),
                      ),
                    ),
                  ),
                ),
              )
            : null,
          opening
            ? h("section", { className: "flyleaf-flow__card" },
                h("header", { className: "flyleaf-flow__card-header" },
                  h("div", null,
                    h("span", { className: "flyleaf-flow__eyebrow" }, "FINAL OPENING"),
                    h("h3", null, "最终开场"),
                    h("p", null,
                      opening.mode === "card"
                        ? "沿用卡内原开场。"
                        : opening.mode === "rewrite"
                          ? "基于卡内原开场改写。"
                          : "玩家完全自定义开场。",
                    ),
                  ),
                  h("span", { className: "flyleaf-flow__card-meta" },
                    "revision " + opening.revision,
                  ),
                ),
                h("div", { className: "flyleaf-flow__card-body" },
                  h("div", {
                    className: "flyleaf-flow__opening-preview flyleaf-flow__opening-preview--review",
                    "data-review-opening": "true",
                  }, opening.content),
                ),
              )
            : null,
          info.length
            ? h("section", { className: "flyleaf-flow__card" },
                h("header", { className: "flyleaf-flow__card-header" },
                  h("div", null,
                    h("span", { className: "flyleaf-flow__eyebrow" }, "CONTEXT"),
                    h("h3", null, "审核说明"),
                  ),
                ),
                h("div", { className: "flyleaf-flow__card-body" },
                  reviewList(info, "info"),
                ),
              )
            : null,
        ),
        h("aside", { className: "flyleaf-flow__aside" },
          h("section", { className: "flyleaf-flow__card" },
            h("div", { className: "flyleaf-flow__card-body" },
              h("h3", { className: "flyleaf-flow__aside-title" }, "冻结状态"),
              h("p", { className: "flyleaf-flow__aside-copy" },
                frozenReady
                  ? "已冻结。返回修改草稿或接受状态变化会使这份快照失效。"
                  : context?.frozenStaleReason
                    ? context.frozenStaleReason
                    : "尚未冻结。冻结不会启动目标引擎，也不会生成接收 Receipt。",
              ),
              frozen
                ? h("dl", { className: "flyleaf-flow__summary-list" },
                    h("div", null,
                      h("dt", null, "冻结 revision"),
                      h("dd", null, frozen.frozenRevision),
                    ),
                    h("div", null,
                      h("dt", null, "快照 Digest"),
                      h("dd", { className: "flyleaf-flow__digest" },
                        frozen.snapshotDigest,
                      ),
                    ),
                    h("div", null,
                      h("dt", null, "采用 AI 候选"),
                      h("dd", null, frozen.usedCandidateIds.length + " 个"),
                    ),
                  )
                : null,
              technical.length
                ? h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
                    "修复技术阻断前不能冻结。",
                  )
                : null,
            ),
          ),
          reviewState.error
            ? h("p", { className: "flyleaf-flow__error", role: "alert" },
                reviewState.error.message,
              )
            : null,
          reviewState.notice
            ? h("p", { className: "flyleaf-flow__save-notice", role: "status" },
                reviewState.notice,
              )
            : null,
          h("div", { className: "flyleaf-flow__actions" },
            h("button", {
              type: "button",
              className: "flyleaf-flow__secondary",
              onClick: onBack,
            }, "← 返回开场白"),
            frozenReady
              ? h("button", {
                  type: "button",
                  className: "flyleaf-flow__primary",
                  "data-opening-handoff-entry": "true",
                  onClick: onContinue,
                }, "继续到引擎交接 →")
              : h("button", {
                  type: "button",
                  className: "flyleaf-flow__primary",
                  "data-freeze-opening": "true",
                  disabled: reviewState.busy || review?.canFreeze !== true,
                  onClick: () => void freezeReview(),
                }, reviewState.busy ? "正在冻结…" : "审核并冻结"),
          ),
          h("p", { className: "flyleaf-flow__hint" },
            "冻结保存产品二快照；目标引擎是否接收由下一阶段单独验证。",
          ),
        ),
      ),
    );
  }

  function OpeningHandoffStage({
    analysis,
    visible,
    onBack,
    onContinue,
    onEnterHost,
    refreshToken,
  }) {
    const [handoffState, setHandoffState] = React.useState({
      loading: true,
      busy: false,
      context: null,
      error: null,
    });
    const selectedSourceIds = analysis.sourceScope.selectedSources
      .map(source => source.sourceId);

    async function loadHandoff() {
      setHandoffState(previous => ({
        ...previous,
        loading: previous.context === null,
        busy: previous.context !== null,
        error: null,
      }));
      try {
        const context = validateOpeningHandoffContext(
          await tavernUi.callHost(handlerName, {
            op: "readOpeningHandoff",
            gameId: targetGameId,
            analysisId: analysis.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
          }),
          targetGameId,
        );
        setHandoffState({
          loading: false,
          busy: false,
          context,
          error: null,
        });
      } catch (error) {
        setHandoffState(previous => ({
          ...previous,
          loading: false,
          busy: false,
          error: publicError(error, "OPENING_FLOW_HANDOFF_READ_FAILED"),
        }));
      }
    }

    async function consumeHandoff() {
      if (handoffState.busy || handoffState.context?.status !== "ready") return;
      setHandoffState(previous => ({
        ...previous,
        busy: true,
        error: null,
      }));
      try {
        const context = validateOpeningHandoffContext(
          await tavernUi.callHost(handlerName, {
            op: "handoffOpeningSetup",
            gameId: targetGameId,
            analysisId: analysis.analysisId,
            selectedSourceIds,
            ...selectedOpeningArgs(analysis),
          }),
          targetGameId,
        );
        setHandoffState({
          loading: false,
          busy: false,
          context,
          error: null,
        });
      } catch (error) {
        setHandoffState(previous => ({
          ...previous,
          busy: false,
          error: publicError(error, "OPENING_FLOW_HANDOFF_FAILED"),
        }));
      }
    }

    React.useEffect(() => {
      void loadHandoff();
    }, [analysis.analysisId, refreshToken]);

    if (handoffState.loading) {
      return h("section", {
        className: "flyleaf-flow__stage",
        hidden: !visible,
        "aria-busy": "true",
      },
        h("div", { className: "flyleaf-flow__loading" },
          h("div", null,
            h("strong", null, "正在检查目标引擎交接"),
            h("p", null, "只读取显式适配器和当前冻结快照，不自动启动引擎。"),
          ),
        ),
      );
    }

    const context = handoffState.context;
    const receipt = context?.receipt || null;
    const handoffClassification = classifyOpeningHandoff(context);
    const handoffKind = handoffClassification.kind;
    const ownRuntime = handoffClassification.ownRuntime;
    const thirdPartyAdapter = handoffClassification.thirdPartyAdapter;
    const handoffKindCopy = {
      "own-runtime": {
        title: "自有场景 Runtime",
        description: "由本产品直接消费冻结快照，并通过 scene-core 读回状态。",
      },
      "third-party": {
        title: "第三方 Adapter",
        description: "由外部 GameMode 的显式适配器接收；本产品只验证回执，不生成自有运行页。",
      },
      unavailable: {
        title: "不可用",
        description: "没有可调用的显式适配器；冻结快照保留，但不会伪造 Receipt。",
      },
      unresolved: {
        title: "等待显式适配器",
        description: "尚未确认接收方属于自有 Runtime 还是第三方 Adapter。",
      },
    }[handoffKind];
    const appliedFieldPaths = receipt
      ? (receipt.appliedFieldPaths || receipt.appliedSlotIds || [])
      : [];
    const statusCopy = {
      blocked: "尚未冻结",
      stale: "冻结快照已失效",
      consumed: "目标引擎已读回",
      unavailable: "当前无法交接",
      ready: "可以交给适配器",
    };
    return h("section", {
      className: "flyleaf-flow__stage flyleaf-flow__handoff-stage",
      hidden: !visible,
      "data-opening-handoff": "true",
      "data-handoff-status": context?.status || "",
    },
      h("header", { className: "flyleaf-flow__hero" },
        h("span", { className: "flyleaf-flow__kicker" }, "Stage 06 / Engine Handoff"),
        h("h1", null, "把已冻结的开局，交给目标引擎。"),
        h("p", null,
          "产品二只传递冻结快照并读取适配器结果，不内置游戏引擎，也不修改目标 `.dshcard` 的源码。",
        ),
        h("div", { className: "flyleaf-flow__hero-note" },
          h("span", null, "只承认读回证明"),
          h("span", null, "没有适配器就失败关闭"),
          h("span", null, "Receipt 由服务端生成"),
        ),
      ),
      h("div", { className: "flyleaf-flow__stage-layout" },
        h("div", { className: "flyleaf-flow__column" },
          h("section", {
            className: "flyleaf-flow__card flyleaf-flow__handoff-status",
            "data-handoff-kind": handoffKind,
            "data-handoff-own-runtime": ownRuntime ? "true" : undefined,
            "data-handoff-third-party": thirdPartyAdapter ? "true" : undefined,
          },
            h("header", { className: "flyleaf-flow__card-header" },
              h("div", null,
                h("span", { className: "flyleaf-flow__eyebrow" }, "HANDOFF STATUS"),
                h("h3", null, statusCopy[context?.status] || "状态未知"),
                h("p", null,
                  handoffKindCopy.title + " · " + handoffKindCopy.description,
                ),
                h("p", null,
                  context?.reason
                    || (receipt
                      ? "服务端已保存目标引擎读回后的 Receipt。"
                      : "等待显式适配器接收冻结快照。"),
                ),
              ),
              h("span", {
                className: "flyleaf-flow__status",
                "data-status": context?.status === "consumed"
                  ? "ready"
                  : context?.status === "ready"
                    ? "ambiguous"
                    : "missing",
              }, context?.status === "consumed"
                ? "已读回"
                : context?.status === "ready"
                  ? "待交接"
                  : context?.status === "unavailable"
                    ? "不可用"
                    : "未完成"),
            ),
            context?.status === "unavailable"
              ? h("div", { className: "flyleaf-flow__card-body" },
                  h("div", {
                    className: "flyleaf-flow__handoff-limit",
                    "data-handoff-unavailable": "true",
                  },
                    h("strong", null, "没有伪造 Receipt"),
                    h("p", null,
                      context.hostHandoffAvailable === true
                        ? "宿主已提供受控的 GameMode handoff 接口；当前卡的目标 GameMode 尚未显式声明 handoff，"
                          + "或没有注册可接收这份快照的显式 Engine Adapter。"
                        : "当前宿主没有可用的 GameMode handoff 接口，"
                          + "也没有为目标卡注册显式 Engine Adapter。",
                    ),
                    h("p", null,
                      "冻结快照会保留。只有目标 GameMode 显式声明 handoff 或注册适配器，并读回 "
                        + "`snapshotDigest`、必需字段和状态摘要后，才会生成 Receipt。",
                    ),
                  ),
                )
              : null,
            context?.status === "blocked" || context?.status === "stale"
              ? h("div", { className: "flyleaf-flow__card-body" },
                  h("p", { className: "flyleaf-flow__save-notice flyleaf-flow__warning" },
                    context.reason,
                  ),
                )
              : null,
            context?.status === "ready"
              ? h("div", { className: "flyleaf-flow__card-body" },
                  h("dl", { className: "flyleaf-flow__summary-list" },
                    h("div", null,
                      h("dt", null, "适配器"),
                      h("dd", null, context.adapter.adapterId),
                    ),
                    h("div", null,
                      h("dt", null, "适配器版本"),
                      h("dd", null, context.adapter.version),
                    ),
                    h("div", null,
                      h("dt", null, "冻结快照"),
                      h("dd", null, context.frozenOpening.snapshotDigest),
                    ),
                  ),
                )
              : null,
          ),
          receipt
            ? h("section", { className: "flyleaf-flow__card" },
                h("header", { className: "flyleaf-flow__card-header" },
                  h("div", null,
                    h("span", { className: "flyleaf-flow__eyebrow" }, "READBACK RECEIPT"),
                    h("h3", null, "目标引擎已读回"),
                    h("p", null,
                      "只有下列字段被读回证明；其余字段明确标记为未生效。",
                    ),
                  ),
                  h("span", { className: "flyleaf-flow__card-meta" },
                    "revision " + receipt.handoffRevision,
                  ),
                ),
                h("div", { className: "flyleaf-flow__card-body" },
                  h("dl", { className: "flyleaf-flow__summary-list" },
                    h("div", null,
                      h("dt", null, "Receipt"),
                      h("dd", { className: "flyleaf-flow__digest" },
                        receipt.receiptId,
                      ),
                    ),
                    h("div", null,
                      h("dt", null, "目标引擎"),
                      h("dd", null,
                        receipt.engine.providerKey + " / "
                          + receipt.engine.gameMode + " / "
                          + receipt.engine.version,
                      ),
                    ),
                    receipt.target
                      ? h("div", null,
                          h("dt", null, "沙盘目标"),
                          h("dd", null,
                            receipt.target.engineFamily + " / "
                              + receipt.target.gameMode + " / "
                              + receipt.target.variableSchemaId,
                          ),
                        )
                      : null,
                    h("div", null,
                      h("dt", null, "读回状态"),
                      h("dd", { className: "flyleaf-flow__digest" },
                        receipt.readback.stateDigest,
                      ),
                    ),
                    receipt.readback.hostProof
                      ? h("div", null,
                          h("dt", null, "宿主读回版本"),
                          h("dd", { "data-handoff-host-proof": "true" },
                            receipt.readback.hostProof.gameModeKey
                              + " · revision "
                              + receipt.readback.hostProof.revision
                              + " / "
                              + receipt.readback.hostProof.currentRevision
                              + " · contract v"
                              + receipt.readback.hostProof.contractVersion,
                          ),
                        )
                      : null,
                  ),
                  h("div", { className: "flyleaf-flow__handoff-fields" },
                    h("div", null,
                      h("h4", null, "已证明生效"),
                      appliedFieldPaths.length
                        ? h("div", { className: "flyleaf-flow__tags" },
                            appliedFieldPaths.map(slotId =>
                              h("span", {
                                key: slotId,
                                className: "flyleaf-flow__tag",
                                "data-handoff-applied": slotId,
                              }, slotId),
                            ),
                          )
                        : h("p", null, "没有字段被读回。"),
                    ),
                    h("div", null,
                      h("h4", null, "未证明 / 未生效"),
                      receipt.unsupportedFields.length
                        ? h("div", { className: "flyleaf-flow__review-list" },
                            receipt.unsupportedFields.map(item =>
                              h("article", {
                                key: item.path || item.slotId,
                                className: "flyleaf-flow__review-item",
                                "data-handoff-unsupported":
                                  item.path || item.slotId,
                                "data-review-tone": "warning",
                              },
                                h("div", null,
                                  h("strong", null,
                                    item.path || item.slotId,
                                  ),
                                ),
                                h("p", null, item.reason),
                              ),
                            ),
                          )
                        : h("p", null, "所有起始包字段均已读回。"),
                    ),
                  ),
                ),
              )
            : null,
        ),
        h("aside", { className: "flyleaf-flow__aside" },
          h("section", { className: "flyleaf-flow__card" },
            h("div", { className: "flyleaf-flow__card-body" },
              h("h3", { className: "flyleaf-flow__aside-title" }, "交接边界"),
              h("p", { className: "flyleaf-flow__aside-copy" },
                "目标引擎的核心结构、状态机和运行期推进不属于产品二。"
                  + "产品二不写 MVU `stat_data`，也不修改目标卡引擎源码。",
              ),
              h("dl", { className: "flyleaf-flow__summary-list" },
                h("div", null,
                  h("dt", null, "已注册适配器"),
                  h("dd", null, (context?.availableAdapters?.length || 0) + " 个"),
                ),
                h("div", null,
                  h("dt", null, "执行类型"),
                  h("dd", null, handoffKindCopy.title),
                ),
                h("div", null,
                  h("dt", null, "冻结快照"),
                  h("dd", null, context?.frozenOpening
                    ? "revision " + context.frozenOpening.frozenRevision
                    : "不存在"),
                ),
              ),
            ),
          ),
          handoffState.error
            ? h("p", { className: "flyleaf-flow__error", role: "alert" },
                handoffState.error.message,
              )
            : null,
          h("div", { className: "flyleaf-flow__actions" },
            h("button", {
              type: "button",
              className: "flyleaf-flow__secondary",
              onClick: onBack,
            }, "← 返回审核"),
            context?.status === "ready"
              ? h("button", {
                  type: "button",
                  className: "flyleaf-flow__primary",
                  "data-handoff-consume": "true",
                  disabled: handoffState.busy,
                  onClick: () => void consumeHandoff(),
                }, handoffState.busy ? "正在交接…" : "交给目标引擎并读回")
              : null,
            context?.status === "consumed" && ownRuntime
              ? h("button", {
                  type: "button",
                  className: "flyleaf-flow__primary",
                  "data-scene-runtime-enter": "true",
                  onClick: onContinue,
                }, "进入游玩 →")
              : null,
            context?.status === "consumed" && thirdPartyAdapter
              ? h("button", {
                  type: "button",
                  className: "flyleaf-flow__primary",
                  "data-host-game-mode-enter": "true",
                  onClick: onEnterHost,
                }, "进入宿主玩法 →")
              : null,
          ),
          h("p", { className: "flyleaf-flow__hint" },
            "没有读回证明时，本页不会显示“已完成”或可游玩的成功状态。",
          ),
        ),
      ),
    );
  }

  const RUNTIME_CONSOLE_TABS = [
    { id: "scene", label: "世界", glyph: "世" },
    { id: "cast", label: "人物", glyph: "人" },
    { id: "state", label: "状态", glyph: "态" },
    { id: "record", label: "脉络", glyph: "脉" },
    { id: "terminal", label: "终端", glyph: "端" },
  ];

  const RUNTIME_DOCK_ORDER = [
    "terminal",
    "scene",
    "cast",
    "state",
    "record",
  ];

  const RUNTIME_PHONE_TITLES = Object.freeze({
    home: "随身终端",
    messages: "通讯",
    notes: "手记",
    record: "版本",
  });

  function runtimeExcerpt(value, maxLength = 280) {
    const text = typeof value === "string"
      ? value.replace(/\s+/g, " ").trim()
      : "";
    if (!text) return "（无内容）";
    return text.length > maxLength
      ? text.slice(0, maxLength) + "…"
      : text;
  }

  function runtimeVariableText(value, maxLength = 180) {
    const text = typeof value === "string" ? value : String(value);
    if (!text) return "（空）";
    return text.length > maxLength ? text.slice(0, maxLength) + "…" : text;
  }

  function flattenRuntimeVariables(value) {
    const rows = [];
    function visit(current, path, depth) {
      if (rows.length >= 24) return;
      const label = path || "value";
      if (current === null || current === undefined) {
        rows.push([label, "未设置"]);
        return;
      }
      if (Array.isArray(current)) {
        if (!current.length) {
          rows.push([label, "（空）"]);
          return;
        }
        if (current.every(item =>
          item === null || ["string", "number", "boolean"].includes(typeof item))) {
          rows.push([
            label,
            runtimeVariableText(current.map(item =>
              item === null ? "null" : String(item)).join("、")),
          ]);
          return;
        }
        if (depth >= 3) {
          rows.push([label, runtimeVariableText(JSON.stringify(current))]);
          return;
        }
        current.forEach((item, index) =>
          visit(item, label + "." + index, depth + 1));
        return;
      }
      if (typeof current === "object") {
        const keys = Object.keys(current).filter(key =>
          !["__proto__", "prototype", "constructor"].includes(key));
        if (!keys.length) {
          rows.push([label, "（空）"]);
          return;
        }
        keys.forEach(key =>
          visit(current[key], path ? path + "." + key : key, depth + 1));
        return;
      }
      rows.push([label, runtimeVariableText(current)]);
    }
    visit(value, "", 0);
    return rows;
  }

  function runtimeFactRow(label, value, key = label) {
    return h("div", { key },
      h("dt", null, label),
      h("dd", null, value),
    );
  }

  function runtimeConsoleSection(key, title, content) {
    return h("section", {
      key,
      className: "flyleaf-runtime__console-section",
    },
      h("h3", { className: "flyleaf-runtime__console-title" }, title),
      ...(Array.isArray(content) ? content : [content]),
    );
  }

  function runtimeConsoleSummary(entries) {
    return h("div", { className: "flyleaf-runtime__console-summary" },
      entries.map(([label, value, key]) => h("div", {
        key: key || label,
        className: "flyleaf-runtime__console-stat",
      },
        h("span", null, label),
        h("strong", { title: String(value) }, value),
      )),
    );
  }

  function runtimePhoneAppButton({
    app,
    label,
    tile,
    activeApp,
    onSelect,
  }) {
    return h("button", {
      key: app,
      type: "button",
      className: "flyleaf-runtime__phone-app",
      "data-runtime-phone-app": app,
      "aria-pressed": activeApp === app,
      onClick: () => {
        if (typeof onSelect === "function") onSelect(app);
      },
    },
      h("span", {
        className: "flyleaf-runtime__phone-app-tile",
        "aria-hidden": "true",
      }, tile),
      h("span", { className: "flyleaf-runtime__phone-app-label" }, label),
    );
  }

  function renderRuntimeTerminal({
    session,
    phoneApp,
    onPhoneApp,
  }) {
    const scene = session.scene.scene;
    const turnCount = session.variables.scene.turn;
    const activeApp = Object.hasOwn(RUNTIME_PHONE_TITLES, phoneApp)
      ? phoneApp
      : "home";
    const goHome = () => {
      if (typeof onPhoneApp === "function") onPhoneApp("home");
    };
    let body = null;

    if (activeApp === "messages") {
      const projection = session.terminalProjection ?? null;
      const projectionStatus = session.terminalProjectionStatus
        ?? (projection ? "available" : "undeclared");
      if (projectionStatus === "available" && projection) {
        if (!projection.messages.length) {
          body = h("div", {
            className: "flyleaf-runtime__phone-empty",
            "data-runtime-phone-view": "messages",
          },
            h("strong", null, "暂无通讯记录"),
            h("p", null,
              "显式 Adapter 已声明只读通讯投影，但当前没有来信或发送记录。",
            ),
            h("small", null, "本页只读，不提供发送入口。"),
          );
        } else {
          const contacts = new Map(
            projection.contacts.map(contact => [
              contact.contactId,
              contact,
            ]),
          );
          body = h("div", {
            className: "flyleaf-runtime__phone-list",
            "data-runtime-phone-view": "messages",
          },
            h("article", {
              className: "flyleaf-runtime__phone-item is-summary",
              "data-runtime-phone-summary": "contacts",
            },
              h("strong", null, "通讯录"),
              h("p", null,
                projection.contacts.length
                  ? projection.contacts
                      .map(contact => contact.displayName)
                      .join("、")
                  : "未声明联系人",
              ),
              h("small", null,
                "只读 · " + projection.messages.length + " 条记录",
              ),
            ),
            ...projection.messages.map(message => {
              const contact = contacts.get(message.contactId);
              const contactName = contact?.displayName || message.contactId;
              const meta = [
                message.time || null,
                message.turn === undefined
                  ? null
                  : "第 " + message.turn + " 回合",
                "只读",
              ].filter(Boolean).join(" · ");
              return h("article", {
                key: message.messageId,
                className: "flyleaf-runtime__phone-item"
                  + (message.direction === "outgoing" ? " is-outgoing" : ""),
                "data-runtime-phone-message": message.messageId,
                "data-runtime-message-direction": message.direction,
              },
                h("strong", null,
                  (message.direction === "incoming" ? "来自 " : "发给 ")
                    + contactName,
                ),
                h("p", null, message.text),
                h("small", null, meta),
              );
            }),
          );
        }
      } else if (projectionStatus === "unavailable") {
        body = h("div", {
          className: "flyleaf-runtime__phone-empty",
          "data-runtime-phone-view": "messages",
        },
          h("strong", null, "通讯投影暂不可用"),
          h("p", null,
            "Adapter 已声明通讯投影，但服务端读取或校验失败；"
              + "本页保持失败关闭，不展示模拟消息。",
          ),
          h("small", null, "不会写入本机记录，也不提供发送入口。"),
        );
      } else {
        body = h("div", {
          className: "flyleaf-runtime__phone-empty",
          "data-runtime-phone-view": "messages",
        },
          h("strong", null, "尚未声明通讯投影"),
          h("p", null,
            "当前 Runtime 没有把联系人、来信或聊天记录写入读回投影，"
              + "因此这里不展示模拟消息，也不提供发送入口。",
          ),
          h("small", null,
            "只有显式 Adapter 提供并经过服务端校验的投影才会进入终端。",
          ),
        );
      }
    } else if (activeApp === "notes") {
      body = h("div", {
        className: "flyleaf-runtime__phone-list",
        "data-runtime-phone-view": "notes",
      },
        h("article", {
          className: "flyleaf-runtime__phone-item",
          "data-runtime-phone-note": "opening",
        },
          h("strong", null, "冻结开场"),
          h("p", null, runtimeExcerpt(session.openingText, 360)),
          h("small", null,
            session.frozenOpening.frozenOpeningId
              + " · revision " + session.frozenOpening.frozenRevision,
          ),
        ),
        ...session.turns.map(turn => h("article", {
          key: turn.turnNumber,
          className: "flyleaf-runtime__phone-item",
          "data-runtime-phone-note": "turn-" + turn.turnNumber,
        },
          h("strong", null,
            "第 " + turn.turnNumber + " 回 · "
              + runtimeExcerpt(turn.action || "玩家行动", 64),
          ),
          h("p", null, runtimeExcerpt(turn.narrative, 360)),
          h("small", null, "已提交 · 不会改写冻结起始包"),
        )),
      );
    } else if (activeApp === "record") {
      body = h("div", {
        className: "flyleaf-runtime__phone-list",
        "data-runtime-phone-view": "record",
      },
        h("article", { className: "flyleaf-runtime__phone-item" },
          h("strong", null, "Release"),
          h("p", null,
            session.release.releaseVersion + " · " + session.release.releaseId,
          ),
          h("small", null, session.release.releaseDigest),
        ),
        h("article", { className: "flyleaf-runtime__phone-item" },
          h("strong", null, "冻结开场"),
          h("p", null,
            session.frozenOpening.frozenOpeningId
              + " · revision " + session.frozenOpening.frozenRevision,
          ),
          h("small", null, session.frozenOpening.snapshotDigest),
        ),
        h("article", { className: "flyleaf-runtime__phone-item" },
          h("strong", null, "Runtime revision"),
          h("p", null, String(session.revision)),
          h("small", null, session.stateDigest),
        ),
      );
    } else {
      body = h("div", {
        className: "flyleaf-runtime__phone-home",
        "data-runtime-phone-view": "home",
      },
        h("div", {
          className: "flyleaf-runtime__phone-clock",
          title: scene.time || "时间未指定",
        },
          scene.time || "时间未指定",
        ),
        h("div", {
          className: "flyleaf-runtime__phone-date",
          title: scene.location + " · 第 " + turnCount + " 回合",
        },
          scene.location + " · 第 " + turnCount + " 回合",
        ),
        h("div", { className: "flyleaf-runtime__phone-apps" },
          runtimePhoneAppButton({
            app: "messages",
            label: "通讯",
            tile: "信",
            activeApp,
            onSelect: onPhoneApp,
          }),
          runtimePhoneAppButton({
            app: "notes",
            label: "手记",
            tile: "记",
            activeApp,
            onSelect: onPhoneApp,
          }),
          runtimePhoneAppButton({
            app: "record",
            label: "版本",
            tile: "版",
            activeApp,
            onSelect: onPhoneApp,
          }),
        ),
      );
    }

    return h("div", {
      className: "flyleaf-runtime__terminal-wrap",
      "data-runtime-terminal": "true",
    },
      h("div", { className: "flyleaf-runtime__terminal-note" },
        h("span", null, "受控终端槽位"),
        h("span", null, "只读 · 当前 Session"),
      ),
      h("div", {
        className: "flyleaf-runtime__phone",
        "data-runtime-phone": "true",
        role: "region",
        "aria-label": "本局终端投影",
      },
        h("div", { className: "flyleaf-runtime__phone-screen" },
          h("div", {
            className: "flyleaf-runtime__phone-status",
            "aria-hidden": "true",
          },
            h("span", null, scene.time || "时间未指定"),
            h("span", { className: "flyleaf-runtime__phone-island" }),
            h("span", null, "第 " + turnCount + " 回合"),
          ),
          h("div", { className: "flyleaf-runtime__phone-bar" },
            h("button", {
              type: "button",
              "data-runtime-phone-home": "true",
              disabled: activeApp === "home",
              onClick: goHome,
            }, "‹ 主屏"),
            h("strong", { "data-runtime-phone-title": "true" },
              RUNTIME_PHONE_TITLES[activeApp],
            ),
            h("span", null, "只读"),
          ),
          h("div", {
            className: "flyleaf-runtime__phone-body",
            "data-runtime-phone-body": "true",
          }, body),
          h("button", {
            type: "button",
            className: "flyleaf-runtime__phone-homebar",
            "data-runtime-phone-home": "true",
            "aria-label": "返回终端主屏",
            onClick: goHome,
          }, h("i", { "aria-hidden": "true" })),
        ),
      ),
    );
  }

  function renderRuntimeConsoleBody({
    tab,
    session,
    cast,
    relationships,
    variableRows,
    phoneApp,
    onPhoneApp,
  }) {
    const protagonist = session.scene.protagonist;
    const scene = session.scene.scene;
    if (tab === "terminal") {
      return [renderRuntimeTerminal({
        session,
        phoneApp,
        onPhoneApp,
      })];
    }
    if (tab === "cast") {
      const portraitSlots = Array.isArray(session.presentation?.portraits)
        ? session.presentation.portraits.filter(slot =>
            slot && typeof slot === "object")
        : [];
      return [
        runtimeConsoleSection("player", "玩家",
          h("dl", { className: "flyleaf-runtime__fact-list" },
            runtimeFactRow("称呼", protagonist.displayName),
            runtimeFactRow("身份", protagonist.identity || "未指定"),
          ),
        ),
        runtimeConsoleSection("cast", "在场人物",
          cast.length
            ? h("div", { className: "flyleaf-runtime__tag-list" },
                cast.map(person =>
                  h("span", { key: person }, person)),
              )
            : h("p", { className: "flyleaf-runtime__console-copy" },
                "没有明确记录的在场人物。",
              ),
        ),
        ...(portraitSlots.length
          ? [runtimeConsoleSection("portraits", "受控立绘槽位",
              h("div", {
                className: "flyleaf-runtime__portrait-grid",
                "data-runtime-portrait-slots": String(portraitSlots.length),
              },
                portraitSlots.map(slot => {
                  const url = slot?.status === "available"
                    ? safeRuntimeAssetUrl(slot.url)
                    : "";
                  const characterName = typeof slot.characterName === "string"
                    ? slot.characterName
                    : "";
                  return url
                    ? h("figure", {
                        key: slot.slotId,
                        className: "flyleaf-runtime__portrait-card",
                        "data-portrait-status": "available",
                      },
                        h("img", {
                          src: url,
                          alt: "角色立绘：" + characterName,
                        }),
                        h("figcaption", null, characterName),
                      )
                    : h("div", {
                        key: slot.slotId,
                        className: "flyleaf-runtime__portrait-card",
                        "data-portrait-status": "unavailable",
                      },
                        h("strong", null, "暂无立绘"),
                        h("span", null, characterName),
                      );
                }),
              ),
            )]
          : []),
        runtimeConsoleSection("relations", "初始关系",
          relationships.length
            ? h("dl", { className: "flyleaf-runtime__fact-list" },
                relationships.map(item => h("div", {
                  key: item.person + ":" + item.relation,
                },
                  h("dt", null, item.person),
                  h("dd", null, item.relation),
                )),
              )
            : h("p", { className: "flyleaf-runtime__console-copy" },
                "冻结起始包没有记录明确关系。",
              ),
        ),
      ];
    }
    if (tab === "state") {
      return [
        runtimeConsoleSection("variables", "运行变量", [
          variableRows.length
            ? h("dl", {
                className: "flyleaf-runtime__fact-list flyleaf-runtime__fact-list--variables",
              },
                variableRows.map(([key, value]) => h("div", { key },
                  h("dt", null, key),
                  h("dd", null, value),
                )),
              )
            : h("p", { className: "flyleaf-runtime__console-copy" },
                "当前没有运行变量。",
              ),
          h("p", { className: "flyleaf-runtime__console-note" },
            "前端显示的是 Runtime 服务端读回的只读投影，不能在这里直接改写状态。",
          ),
        ]),
        runtimeConsoleSection("rules", "确定性边界",
          session.minimumRules.length
            ? h("div", { className: "flyleaf-runtime__tag-list" },
                session.minimumRules.map(rule =>
                  h("span", { key: rule }, rule)),
              )
            : h("p", { className: "flyleaf-runtime__console-copy" },
                "没有额外规则。",
              ),
        ),
      ];
    }
    if (tab === "record") {
      return [
        runtimeConsoleSection("frozen", "冻结与版本",
          h("dl", { className: "flyleaf-runtime__fact-list" },
            runtimeFactRow("Release",
              session.release.releaseVersion
                + " · " + session.release.releaseId,
            ),
            runtimeFactRow("Release Digest", session.release.releaseDigest),
            runtimeFactRow("冻结开场",
              session.frozenOpening.frozenOpeningId
                + " · revision " + session.frozenOpening.frozenRevision,
            ),
            runtimeFactRow("Snapshot Digest",
              session.frozenOpening.snapshotDigest,
            ),
            runtimeFactRow("Runtime revision", session.revision),
            runtimeFactRow("State Digest", session.stateDigest),
          ),
        ),
        runtimeConsoleSection("turns", "回合记录",
          session.turns.length
            ? h("div", { className: "flyleaf-runtime__turn-log" },
                session.turns.map(turn => h("div", {
                  key: turn.turnNumber,
                  className: "flyleaf-runtime__turn-log-row",
                },
                  h("strong", null, String(turn.turnNumber)),
                  h("span", null,
                    runtimeExcerpt(turn.action || "玩家行动", 96),
                  ),
                )),
              )
            : h("p", { className: "flyleaf-runtime__console-copy" },
                "还没有已提交的回合。",
              ),
        ),
        runtimeConsoleSection("boundary", "说明",
          h("p", { className: "flyleaf-runtime__console-note" },
            "这里记录本局锁定的开局快照与版本证明，不是存档列表；"
              + "刷新、退出或重启只恢复当前这一条 Session。"
              + "模型正文不会反向覆盖冻结起始包。",
          ),
        ),
      ];
    }
    return [
      runtimeConsoleSection("scene", "当前场景",
        h("dl", { className: "flyleaf-runtime__fact-list" },
          runtimeFactRow("地点", scene.location),
          runtimeFactRow("时间", scene.time || "未指定"),
          runtimeFactRow("情境", scene.situation || "未指定"),
        ),
      ),
      runtimeConsoleSection("progress", "本局进度",
        [
          runtimeConsoleSummary([
            ["回合", session.variables.scene.turn, "turn"],
            ["在场", cast.length, "cast"],
            ["Revision", session.revision, "revision"],
          ]),
          h("dl", { className: "flyleaf-runtime__fact-list" },
            runtimeFactRow("已完成回合", session.variables.scene.turn),
            runtimeFactRow("Runtime revision", session.revision),
            runtimeFactRow("Release", session.release.releaseVersion),
          ),
        ],
      ),
    ];
  }

  function RuntimeWorkspace({
    close,
    refreshToken = 0,
  }) {
    const [runtimeState, setRuntimeState] = React.useState({
      loading: true,
      busy: false,
      session: null,
      error: null,
    });
    const [action, setAction] = React.useState("");
    const [viewMode, setViewMode] = React.useState("book");
    const [consoleOpen, setConsoleOpen] = React.useState(false);
    const [consoleTab, setConsoleTab] = React.useState("scene");
    const [consoleReturnTarget, setConsoleReturnTarget] = React.useState(null);
    const [narrowConsole, setNarrowConsole] = React.useState(false);
    const [railWidth, setRailWidth] = React.useState(438);
    const [phoneApp, setPhoneApp] = React.useState("home");
    const [dragState, setDragState] = React.useState(null);

    function showConsole(tab, returnTarget) {
      if (tab) setConsoleTab(tab);
      setConsoleReturnTarget(returnTarget || "toggle");
      setConsoleOpen(true);
    }

    function openConsoleTab(tab, returnTarget = "toggle") {
      showConsole(tab, returnTarget);
    }

    function closeConsole() {
      const target = consoleReturnTarget;
      setConsoleOpen(false);
      setConsoleReturnTarget(null);
      if (!target || typeof document === "undefined") return;
      const restoreFocus = () => {
        const element = document.querySelector(
          '[data-runtime-focus-target="' + target + '"]',
        );
        try {
          element?.focus();
        } catch {}
      };
      globalThis.setTimeout(restoreFocus, 0);
    }

    function adjustRailWidth(delta) {
      setRailWidth(current =>
        Math.max(360, Math.min(560, current + delta)));
    }

    function startRailResize(event) {
      if (narrowConsole || !Number.isFinite(event?.clientX)) return;
      setDragState({
        startX: event.clientX,
        startWidth: railWidth,
      });
      event.preventDefault?.();
    }

    async function loadRuntime() {
      setRuntimeState(previous => ({
        ...previous,
        loading: previous.session === null,
        busy: previous.session !== null,
        error: null,
      }));
      try {
        const envelope = validateSceneRuntimeEnvelope(
          await tavernUi.callHost(runtimeHandlerName, {
            op: "sceneRuntime.read",
            gameId: targetGameId,
          }),
          targetGameId,
        );
        setRuntimeState({
          loading: false,
          busy: false,
          session: envelope.available ? envelope.session : null,
          error: null,
        });
      } catch (error) {
        setRuntimeState(previous => ({
          ...previous,
          loading: false,
          busy: false,
          error: publicError(error, "SCENE_RUNTIME_READ_FAILED"),
        }));
      }
    }

    async function submitAction() {
      const text = action.trim();
      if (!text || runtimeState.busy || !runtimeState.session) return;
      setRuntimeState(previous => ({
        ...previous,
        busy: true,
        error: null,
      }));
      try {
        const envelope = validateSceneRuntimeEnvelope(
          await tavernUi.callHost(runtimeHandlerName, {
            op: "sceneRuntime.advance",
            gameId: targetGameId,
            expectedRevision: runtimeState.session.revision,
            action: text,
          }),
          targetGameId,
        );
        setRuntimeState({
          loading: false,
          busy: false,
          session: envelope.available ? envelope.session : null,
          error: null,
        });
        setAction("");
      } catch (error) {
        setRuntimeState(previous => ({
          ...previous,
          busy: false,
          error: publicError(error, "SCENE_RUNTIME_ADVANCE_FAILED"),
        }));
      }
    }

    React.useEffect(() => {
      void loadRuntime();
    }, [refreshToken]);

    React.useEffect(() => {
      if (typeof window === "undefined"
        || typeof window.matchMedia !== "function") {
        return undefined;
      }
      const media = window.matchMedia("(max-width: 960px)");
      const update = () => setNarrowConsole(Boolean(media.matches));
      update();
      media.addEventListener?.("change", update);
      return () => media.removeEventListener?.("change", update);
    }, []);

    React.useEffect(() => {
      if (!dragState || typeof window === "undefined") return undefined;
      const move = event => {
        if (!Number.isFinite(event?.clientX)) return;
        const next = dragState.startWidth
          - (event.clientX - dragState.startX);
        setRailWidth(Math.max(360, Math.min(560, Math.round(next))));
      };
      const stop = () => setDragState(null);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop);
      return () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop);
      };
    }, [dragState]);

    React.useEffect(() => {
      if (!consoleOpen || typeof document === "undefined") {
        return undefined;
      }
      const panel = document.getElementById("flyleaf-runtime-console");
      if (!panel) return undefined;
      if (narrowConsole) {
        return installDialogFocusTrap(
          document,
          panel,
          closeConsole,
        );
      }
      const initial = panel.querySelector(
        '[data-runtime-panel-close="true"]',
      ) || panel;
      try {
        initial.focus();
      } catch {}
      return undefined;
    }, [consoleOpen, narrowConsole]);

    if (runtimeState.loading) {
      return h("main", {
        className: "flyleaf-flow flyleaf-runtime",
        "data-runtime-workspace": "true",
        "data-lifecycle-view": "runtime",
        "data-scene-runtime-status": "loading",
        "aria-busy": "true",
      },
        h("div", { className: "flyleaf-runtime__backdrop", "aria-hidden": "true" }),
        h("div", { className: "flyleaf-runtime__loading" },
          h("div", null,
            h("strong", null, "正在恢复这一局"),
            h("p", null,
              "读取本局锁定的 Release、冻结起始包和已经提交的叙事回合。",
            ),
          ),
        ),
      );
    }

    const session = runtimeState.session;
    if (!session) {
      return h("main", {
        className: "flyleaf-flow flyleaf-runtime",
        "data-runtime-workspace": "true",
        "data-lifecycle-view": "runtime",
        "data-scene-runtime-status": "unavailable",
      },
        h("div", { className: "flyleaf-runtime__backdrop", "aria-hidden": "true" }),
        h("section", { className: "flyleaf-runtime__loading" },
          h("div", null,
            h("strong", null, "这一局没有可恢复的 Runtime。"),
            h("p", null,
              "冻结起始包仍然保留；请返回开局工作台检查 C2 交接记录，"
                + "或者退出后从本局入口重新打开。",
            ),
            runtimeState.error
              ? h("p", { className: "flyleaf-runtime__error", role: "alert" },
                  runtimeState.error.message,
                )
              : null,
            h("div", { className: "flyleaf-runtime__toolbar" },
              h("button", {
                type: "button",
                className: "flyleaf-runtime__quiet",
                onClick: () => void loadRuntime(),
              }, "重新读取"),
              h("button", {
                type: "button",
                className: "flyleaf-runtime__tool",
                onClick: () => {
                  if (typeof close === "function") close();
                },
              }, "返回酒馆"),
            ),
          ),
        ),
      );
    }

    const protagonist = session.scene.protagonist;
    const scene = session.scene.scene;
    const cast = session.scene.cast;
    const relationships = session.scene.relationships;
    const presentation = session.presentation && typeof session.presentation === "object"
      ? session.presentation
      : null;
    const presentationTheme = ["deep", "mist"].includes(presentation?.themeId)
      ? presentation.themeId
      : undefined;
    const backgroundUrl = presentation?.background?.status === "available"
      ? safeRuntimeAssetUrl(presentation.background.url)
      : "";
    const turnCount = session.variables.scene.turn;
    const variableRows = flattenRuntimeVariables(session.variables);
    const timeLabel = scene.time || "时间未指定";
    const spineTurnLabel = turnCount === 0 ? "卷首" : "第 " + turnCount + " 回";
    const turnStateLabel = turnCount === 0
      ? "尚未推进"
      : "已推进 " + turnCount + " 回合";

    return h("main", {
      className: "flyleaf-flow flyleaf-runtime",
      ...(presentationTheme ? { "data-theme": presentationTheme } : {}),
      "data-runtime-workspace": "true",
      "data-lifecycle-view": "runtime",
      "data-runtime-view-mode": viewMode,
      "data-presentation-theme": presentation?.themeId || "inherit",
      "data-scene-runtime-status": "active",
      "data-scene-runtime-revision": session.revision,
    },
      h("div", { className: "flyleaf-runtime__backdrop", "aria-hidden": "true" },
        backgroundUrl
          ? h("img", {
              className: "flyleaf-runtime__stage-image",
              src: backgroundUrl,
              alt: "",
              "data-runtime-background": presentation?.background?.kind || "card-cover",
            })
          : null,
        h("div", {
          className: "flyleaf-runtime__stage-art",
          "data-runtime-art-slot": "stage",
        },
          h("div", { className: "flyleaf-runtime__stage-window" }),
          h("div", { className: "flyleaf-runtime__stage-beam" }),
          h("div", { className: "flyleaf-runtime__stage-floor" }),
        ),
      ),
      h("div", { className: "flyleaf-runtime__shell" },
        h("aside", {
          className: "flyleaf-runtime__spine",
          "aria-label": "卷册与导航",
        },
          h("span", {
            className: "flyleaf-runtime__seal",
            "aria-hidden": "true",
          }, "游"),
          h("span", {
            className: "flyleaf-runtime__spine-turn",
            "data-runtime-spine-turn": turnCount,
            "aria-label": turnCount === 0
              ? "尚未推进"
              : "已完成 " + turnCount + " 回合",
          }, spineTurnLabel),
          h("nav", {
            className: "flyleaf-runtime__spine-nav",
            "aria-label": "本局状态快捷入口",
          },
            RUNTIME_CONSOLE_TABS.map(tab => h("button", {
              key: tab.id,
              type: "button",
              "data-runtime-spine-tab": tab.id,
              "data-runtime-focus-target": "spine-" + tab.id,
              "aria-label": "打开状态台：" + tab.label,
              title: "打开状态台：" + tab.label,
              onClick: () => openConsoleTab(tab.id, "spine-" + tab.id),
            }, tab.glyph)),
          ),
        ),
        h("div", {
          className: "flyleaf-runtime__workspace",
          "data-console-open": consoleOpen ? "true" : "false",
          style: { "--runtime-rail-width": railWidth + "px" },
        },
          h("section", {
            className: "flyleaf-runtime__main",
            "aria-label": "当前故事",
          },
            h("header", { className: "flyleaf-runtime__topbar" },
              h("div", { className: "flyleaf-runtime__brand" },
                h("strong", null, scene.location),
                h("small", {
                  title: "Runtime revision " + session.revision
                    + " · " + timeLabel,
                },
                  "Runtime revision " + session.revision
                    + " · " + timeLabel,
                ),
              ),
              h("div", { className: "flyleaf-runtime__toolbar" },
                h("div", {
                  className: "flyleaf-runtime__mode-switch",
                  role: "group",
                  "aria-label": "游玩视图",
                },
                  h("button", {
                    type: "button",
                    className: "flyleaf-runtime__mode-button",
                    "data-runtime-mode": "book",
                    "aria-pressed": viewMode === "book",
                    title: "书页模式：正文优先的简洁阅读结构",
                    onClick: () => setViewMode("book"),
                  }, "书页"),
                  h("button", {
                    type: "button",
                    className: "flyleaf-runtime__mode-button",
                    "data-runtime-mode": "stage",
                    "aria-pressed": viewMode === "stage",
                    title: "舞台模式：保留居中正文与背景素材槽位",
                    onClick: () => setViewMode("stage"),
                  }, "舞台"),
                ),
                h("button", {
                  type: "button",
                  className: "flyleaf-runtime__tool",
                  "data-runtime-panel-toggle": "true",
                  "data-runtime-focus-target": "toggle",
                  "aria-expanded": consoleOpen,
                  "aria-controls": "flyleaf-runtime-console",
                  onClick: () => {
                    if (consoleOpen) {
                      closeConsole();
                    } else {
                      showConsole(null, "toggle");
                    }
                  },
                }, consoleOpen ? "收起状态台" : "本局状态"),
                h("button", {
                  type: "button",
                  className: "flyleaf-runtime__quiet",
                  onClick: () => {
                    if (typeof close === "function") close();
                  },
                }, "返回酒馆"),
              ),
            ),
            h("div", {
              className: "flyleaf-runtime__reading",
              "data-runtime-reading": "true",
            },
              h("article", { className: "flyleaf-runtime__manuscript" },
                h("header", { className: "flyleaf-runtime__manuscript-head" },
                  h("div", { className: "flyleaf-runtime__manuscript-title" },
                    h("span", {
                      className: "flyleaf-runtime__page-kicker",
                      title: spineTurnLabel + " · " + timeLabel,
                    },
                      spineTurnLabel + " · " + timeLabel,
                    ),
                    h("h1", null, scene.location),
                    h("p", {
                      className: "flyleaf-runtime__manuscript-deck",
                      title: scene.situation || "故事正在这里继续。",
                    },
                      scene.situation || "故事正在这里继续。",
                    ),
                  ),
                  h("span", {
                    className: "flyleaf-runtime__page-state",
                    "data-runtime-turn": turnCount,
                  }, turnStateLabel),
                ),
                h("div", { className: "flyleaf-runtime__prose" },
                  h("article", {
                    className: "flyleaf-runtime__floor flyleaf-runtime__floor--opening",
                    "data-scene-runtime-opening": "true",
                  },
                    h("div", { className: "flyleaf-runtime__floor-meta" },
                      h("strong", null, "第 0 楼"),
                      h("span", null, "开场 · 冻结起始包"),
                    ),
                    h("p", {
                      className: "flyleaf-runtime__floor-copy "
                        + "flyleaf-runtime__floor-copy--lead "
                        + "flyleaf-runtime__dropcap",
                    }, session.openingText),
                  ),
                  session.turns.map(turn => h("article", {
                    key: turn.turnNumber,
                    className: "flyleaf-runtime__floor",
                    "data-scene-runtime-turn": turn.turnNumber,
                  },
                    h("div", { className: "flyleaf-runtime__floor-meta" },
                      h("strong", null, "第 " + turn.turnNumber + " 楼"),
                      h("span", null, "行动与结果"),
                    ),
                    h("div", { className: "flyleaf-runtime__floor-action" },
                      h("span", null, "你的行动"),
                      h("p", null, turn.action || "玩家行动"),
                    ),
                    h("p", { className: "flyleaf-runtime__floor-copy" },
                      turn.narrative,
                    ),
                    h("details", { className: "flyleaf-runtime__changes" },
                      h("summary", null, "状态变动"),
                      h("div", null,
                        "scene.turn = " + turn.turnNumber
                          + "；本回合只提交行动文本与叙事正文。"
                          + "冻结起始包和之前回合不会被改写。",
                      ),
                    ),
                  )),
                ),
                h("div", { className: "flyleaf-runtime__marginalia" },
                  h("span", null, "玩家：" + protagonist.displayName),
                  h("span", null,
                    "在场：" + (cast.length ? cast.join("、") : "未记录"),
                  ),
                  h("span", null, "回合：" + turnCount),
                ),
              ),
            ),
            h("form", {
              className: "flyleaf-runtime__composer",
              onSubmit: event => {
                event.preventDefault();
                void submitAction();
              },
            },
              h("div", { className: "flyleaf-runtime__composer-inner" },
                h("div", { className: "flyleaf-runtime__composer-row" },
                  h("textarea", {
                    className: "flyleaf-runtime__input",
                    id: "flow-runtime-action",
                    value: action,
                    maxLength: 2000,
                    rows: 3,
                    disabled: runtimeState.busy,
                    placeholder: "在页边写下你的选择，或直接行动…",
                    onChange: event => setAction(event.target.value),
                    onKeyDown: event => {
                      if (event.key === "Enter"
                        && (event.metaKey || event.ctrlKey)
                        && !runtimeState.busy) {
                        event.preventDefault();
                        void submitAction();
                      }
                    },
                  }),
                  h("button", {
                    type: "submit",
                    className: "flyleaf-runtime__submit",
                    "data-scene-runtime-submit": "true",
                    disabled: runtimeState.busy || !action.trim(),
                  }, runtimeState.busy ? "正在续写…" : "落笔 →"),
                ),
                runtimeState.error
                  ? h("p", { className: "flyleaf-runtime__error", role: "alert" },
                      runtimeState.error.message,
                    )
                  : null,
                h("div", { className: "flyleaf-runtime__composer-foot" },
                  h("span", null, "Ctrl/⌘ + Enter 提交；失败时本回合不会写入。"),
                  h("span", null,
                    "Release " + session.release.releaseVersion
                      + " · 已冻结",
                  ),
                ),
              ),
            ),
          ),
          consoleOpen
            ? h("button", {
                key: "scrim",
                type: "button",
                className: "flyleaf-runtime__console-scrim",
                tabIndex: -1,
                "aria-label": "关闭本局状态",
                onClick: closeConsole,
              })
            : null,
          consoleOpen
            ? h("button", {
                key: "resizer",
                type: "button",
                className: "flyleaf-runtime__resizer",
                "aria-label": "拖动或使用左右方向键调整状态台宽度",
                "data-runtime-resizer": "true",
                onPointerDown: startRailResize,
                onKeyDown: event => {
                  if (event.key === "ArrowLeft") {
                    event.preventDefault?.();
                    adjustRailWidth(24);
                  } else if (event.key === "ArrowRight") {
                    event.preventDefault?.();
                    adjustRailWidth(-24);
                  }
                },
              })
            : null,
          consoleOpen
            ? h("aside", {
                key: "console",
                id: "flyleaf-runtime-console",
                className: "flyleaf-runtime__console",
                role: narrowConsole ? "dialog" : "complementary",
                "aria-modal": narrowConsole ? "true" : undefined,
                "aria-labelledby": "flyleaf-runtime-console-title",
                tabIndex: -1,
                "data-runtime-panel": consoleTab,
              },
                h("header", { className: "flyleaf-runtime__console-head" },
                  h("div", { className: "flyleaf-runtime__console-title-wrap" },
                    h("span", { className: "flyleaf-runtime__console-kicker" },
                      "SESSION CONSOLE",
                    ),
                    h("h2", {
                      id: "flyleaf-runtime-console-title",
                    }, "本局状态"),
                    h("p", { className: "flyleaf-runtime__console-sub" },
                      scene.location + " · 第 " + turnCount + " 回合",
                    ),
                  ),
                  h("button", {
                    type: "button",
                    className: "flyleaf-runtime__panel-close",
                    "data-runtime-panel-close": "true",
                    "aria-label": "关闭本局状态",
                    onClick: closeConsole,
                  }, "×"),
                ),
                h("div", {
                  className: "flyleaf-runtime__console-tabs",
                  role: "group",
                  "aria-label": "本局状态分类",
                },
                  RUNTIME_CONSOLE_TABS.map(tab => h("button", {
                    key: tab.id,
                    type: "button",
                    className: "flyleaf-runtime__console-tab",
                    "aria-pressed": consoleTab === tab.id,
                    "data-runtime-panel-tab": tab.id,
                    onClick: () => setConsoleTab(tab.id),
                  }, tab.label)),
                ),
                h("div", {
                  className: "flyleaf-runtime__console-body",
                  role: "region",
                  "aria-label": "本局状态内容",
                },
                  ...renderRuntimeConsoleBody({
                    tab: consoleTab,
                    session,
                    cast,
                    relationships,
                    variableRows,
                    phoneApp,
                    onPhoneApp: setPhoneApp,
                  }),
                ),
              )
            : h("nav", {
                key: "side-dock",
                className: "flyleaf-runtime__side-dock",
                "data-runtime-side-dock": "true",
                "aria-label": "快捷打开状态台",
              },
                RUNTIME_DOCK_ORDER.map(id => {
                  const tab = RUNTIME_CONSOLE_TABS.find(item => item.id === id);
                  if (!tab) return null;
                  return h("button", {
                    key: tab.id,
                    type: "button",
                    "data-runtime-open-tab": tab.id,
                    "data-runtime-focus-target": "dock-" + tab.id,
                    "aria-label": "打开状态台：" + tab.label,
                    onClick: () => openConsoleTab(tab.id, "dock-" + tab.id),
                  }, tab.label);
                }),
              ),
        ),
      ),
    );
  }

  function OpeningFlowWorkspace({ close, onRuntimeEnter }) {
    const [entryState, setEntryState] = React.useState({
      loading: true,
      entry: null,
      error: null,
    });
    const [stage, setStage] = React.useState("loading");
    const [maxStage, setMaxStage] = React.useState(1);
    const [selectingMode, setSelectingMode] = React.useState(null);
    const [modeError, setModeError] = React.useState(null);
    const [resumeError, setResumeError] = React.useState(null);
    const [analysisState, setAnalysisState] = React.useState({
      loading: false,
      busy: false,
      analysis: null,
      selectedSourceIds: [],
      error: null,
    });
    const [sceneMounted, setSceneMounted] = React.useState(false);
    const [sceneDirty, setSceneDirty] = React.useState(false);
    const [discardToken, setDiscardToken] = React.useState(0);
    const [openingMounted, setOpeningMounted] = React.useState(false);
    const [openingDirty, setOpeningDirty] = React.useState(false);
    const [openingDiscardToken, setOpeningDiscardToken] = React.useState(0);
    const [openingRefreshToken, setOpeningRefreshToken] = React.useState(0);
    const [reviewMounted, setReviewMounted] = React.useState(false);
    const [reviewRefreshToken, setReviewRefreshToken] = React.useState(0);
    const [handoffMounted, setHandoffMounted] = React.useState(false);
    const [handoffRefreshToken, setHandoffRefreshToken] = React.useState(0);
    const [pendingLeave, setPendingLeave] = React.useState(null);
    const [visualTheme, setVisualTheme] = React.useState("deep");
    const [openingQuery, setOpeningQuery] = React.useState("");
    const [openingFilterId, setOpeningFilterId] = React.useState("all");
    const [activeOpeningId, setActiveOpeningId] = React.useState(null);

    async function loadEntry() {
      setEntryState({ loading: true, entry: null, error: null });
      setResumeError(null);
      try {
        const entry = validateEntry(
          await tavernUi.callHost(handlerName, {
            op: "openingEntry",
            gameId: targetGameId,
          }),
          targetGameId,
        );
        setEntryState({ loading: false, entry, error: null });
        const resumeRef = entry.resumeOpeningPresetRef;
        const resumeOpeningId = isPlainObject(resumeRef)
          ? resumeRef.presetId
          : resumeRef === undefined
            && typeof entry.resumeOpeningPresetId === "string"
            ? entry.resumeOpeningPresetId
            : null;
        const resumeOpeningDigest = isPlainObject(resumeRef)
          ? resumeRef.contentDigest
          : undefined;
        if (entry.runtimeState === "host-game-mode"
          && entry.entryVisible === true) {
          setStage("loading");
          setMaxStage(6);
          try {
            const analysis = await loadAnalysis(
              undefined,
              resumeOpeningId,
              resumeOpeningDigest,
              true,
              true,
            );
            if (!analysis) {
              throw flowError(
                "OPENING_FLOW_HOST_RESUME_UNAVAILABLE",
                "无法读取当前宿主对局的冻结依据。",
              );
            }
            setHandoffMounted(true);
            setHandoffRefreshToken(previous => previous + 1);
            setStage("handoff");
          } catch (error) {
            setResumeError(
              publicError(error, "OPENING_FLOW_HOST_RESUME_FAILED"),
            );
            setStage("resume-error");
          }
          return;
        }
        if (["scene", "sandbox"].includes(entry.decision?.mode)
          && entry.entryVisible === true) {
          setMaxStage(2);
          setStage("analysis");
          void loadAnalysis(
            undefined,
            resumeOpeningId,
            resumeOpeningDigest,
            true,
          );
        } else {
          setStage("mode");
        }
      } catch (error) {
        setEntryState({
          loading: false,
          entry: null,
          error: publicError(error, "OPENING_FLOW_ENTRY_FAILED"),
        });
        setStage("mode");
      }
    }

    async function loadAnalysis(
      selectedSourceIds,
      selectedOpeningId,
      selectedOpeningDigest,
      allowDefaultBind = false,
      throwOnError = false,
    ) {
      setAnalysisState(previous => ({
        ...previous,
        loading: previous.analysis === null,
        busy: previous.analysis !== null,
        error: null,
      }));
      try {
        const analysis = validateAnalysis(
          await tavernUi.callHost(handlerName, {
            op: "analyzeOpening",
            gameId: targetGameId,
            ...(selectedSourceIds === undefined
              ? {}
              : { selectedSourceIds }),
            ...(selectedOpeningId === undefined || selectedOpeningId === null
              ? {}
              : { selectedOpeningId }),
            ...(selectedOpeningDigest === undefined
              ? {}
              : { selectedOpeningDigest }),
          }),
          targetGameId,
        );
        setAnalysisState({
          loading: false,
          busy: false,
          analysis,
          selectedSourceIds: analysis.sourceScope.selectedSources
            .map(source => source.sourceId),
          error: null,
        });
        const presets = openingPresetsFromAnalysis(analysis);
        const defaultPreset = analysis.selectedOpening?.presetId
          ? presets.find(preset =>
              preset.presetId === analysis.selectedOpening.presetId)
          : presets.find(preset =>
              preset.kind === "narrative"
              && preset.newGameEligibility === "eligible")
            || presets.find(preset => preset.kind === "narrative")
            || presets[0]
            || null;
        if (allowDefaultBind
          && !selectedOpeningId
          && !analysis.selectedOpening
          && defaultPreset) {
          return loadAnalysis(
            selectedSourceIds,
            defaultPreset.presetId,
            defaultPreset.contentDigest,
            false,
            throwOnError,
          );
        }
        setActiveOpeningId(previous => {
          if (presets.some(preset => preset.presetId === previous)) {
            return previous;
          }
          return defaultPreset?.presetId
            || null;
        });
        return analysis;
      } catch (error) {
        const normalized = publicError(
          error,
          "OPENING_FLOW_ANALYSIS_FAILED",
        );
        setAnalysisState(previous => ({
          ...previous,
          loading: false,
          busy: false,
          error: normalized,
        }));
        if (throwOnError) throw normalized;
        return null;
      }
    }

    React.useEffect(() => {
      void loadEntry();
    }, [targetGameId]);

    React.useEffect(() => {
      try {
        const stored = globalThis.localStorage?.getItem("flyleaf-opening-flow-theme");
        if (stored === "deep" || stored === "mist") setVisualTheme(stored);
      } catch {}
    }, []);

    React.useEffect(() => {
      try {
        globalThis.localStorage?.setItem("flyleaf-opening-flow-theme", visualTheme);
      } catch {}
    }, [visualTheme]);

    React.useEffect(() => {
      if (!pendingLeave || typeof document === "undefined") return undefined;
      const dialog = document.getElementById?.("flyleaf-flow-confirm-dialog");
      if (!dialog) return undefined;
      return installDialogFocusTrap(
        document,
        dialog,
        () => setPendingLeave(null),
      );
    }, [pendingLeave]);

    async function chooseMode(mode) {
      if (selectingMode) return;
      setSelectingMode(mode);
      setModeError(null);
      try {
        const entry = validateEntry(
          await tavernUi.callHost(handlerName, {
            op: "selectOpeningMode",
            gameId: targetGameId,
            mode,
          }),
          targetGameId,
        );
        setEntryState({ loading: false, entry, error: null });
        onDecisionChange?.();
        if (mode === "native") {
          if (typeof close === "function") close();
          return;
        }
        setMaxStage(2);
        setStage("analysis");
        await loadAnalysis(undefined, undefined, undefined, true);
      } catch (error) {
        setModeError(publicError(error, "OPENING_FLOW_MODE_FAILED"));
      } finally {
        setSelectingMode(null);
      }
    }

    function enterOpeningStage() {
      setOpeningMounted(true);
      setOpeningRefreshToken(previous => previous + 1);
      setMaxStage(4);
      setStage("opening");
    }

    function enterReviewStage() {
      setReviewMounted(true);
      setReviewRefreshToken(previous => previous + 1);
      setMaxStage(5);
      setStage("review");
    }

    function enterHandoffStage() {
      setHandoffMounted(true);
      setHandoffRefreshToken(previous => previous + 1);
      setMaxStage(6);
      setStage("handoff");
    }

    function enterRuntimeStage() {
      if (typeof onRuntimeEnter === "function") onRuntimeEnter();
    }

    function goTo(nextStage) {
      const stageNumber = STAGES.find(item => item.id === nextStage)?.number ?? 99;
      if (stageNumber > maxStage) return;
      if (nextStage === "scene" && !sceneMounted) return;
      if (nextStage === "opening" && !openingMounted) return;
      if (nextStage === "review" && !reviewMounted) return;
      if (nextStage === "handoff" && !handoffMounted) return;
      if (nextStage === "opening" && stage !== "opening") {
        enterOpeningStage();
        return;
      }
      if (nextStage === "review" && stage !== "review") {
        enterReviewStage();
        return;
      }
      if (nextStage === "handoff" && stage !== "handoff") {
        enterHandoffStage();
        return;
      }
      setStage(nextStage);
    }

    function leave(kind, nextStage) {
      setPendingLeave(null);
      if (kind === "close") {
        if (typeof close === "function") close();
        return;
      }
      goTo(nextStage);
    }

    function requestLeave(kind, nextStage) {
      if (kind === "stage" && nextStage === stage) return;
      const currentDirty = stage === "scene"
        ? sceneDirty
        : stage === "opening"
          ? openingDirty
          : false;
      if (currentDirty) {
        setPendingLeave({ kind, nextStage });
        return;
      }
      leave(kind, nextStage);
    }

    function discardAndLeave() {
      if (!pendingLeave) return;
      const action = pendingLeave;
      if (stage === "opening") {
        setOpeningDirty(false);
        setOpeningDiscardToken(previous => previous + 1);
      } else {
        setSceneDirty(false);
        setDiscardToken(previous => previous + 1);
      }
      leave(action.kind, action.nextStage);
    }

    async function goNextFromAnalysis() {
      if (!analysisState.analysis) return;
      const changedScope = analysisState.analysis.sourceScope.selectedSources.length
        !== analysisState.selectedSourceIds.length
        || analysisState.analysis.sourceScope.selectedSources.some(source =>
          !analysisState.selectedSourceIds.includes(source.sourceId));
      if (changedScope || analysisState.busy) return;
      const presets = openingPresetsFromAnalysis(analysisState.analysis);
      const selected = presets.find(preset =>
        preset.presetId === activeOpeningId)
        || presets.find(preset =>
          preset.kind === "narrative"
          && preset.newGameEligibility === "eligible")
        || presets.find(preset => preset.kind === "narrative")
        || presets[0]
        || null;
      if (selected
        && analysisState.analysis.selectedOpening?.presetId !== selected.presetId) {
        setActiveOpeningId(selected.presetId);
        const refreshed = await loadAnalysis(
          analysisState.selectedSourceIds,
          selected.presetId,
          selected.contentDigest,
        );
        if (!refreshed) return;
      }
      setSceneMounted(true);
      setMaxStage(3);
      setStage("scene");
    }

    function goNextFromScene() {
      enterOpeningStage();
    }

    function reviewFrozen() {
      setHandoffMounted(true);
      setMaxStage(6);
    }

    const entry = entryState.entry;
    const analysis = analysisState.analysis;
    const cardName = analysis?.card?.name
      || entry?.cardId?.split("/").pop()?.replace(/\.json$/i, "")
      || "当前人物卡";
    const decisionMode = entry?.decision?.mode;
    const selectedSourceSet = new Set(analysisState.selectedSourceIds);
    const openingPresets = openingPresetsFromAnalysis(analysis);
    const changedScope = analysis
      ? analysis.sourceScope.selectedSources.length !== analysisState.selectedSourceIds.length
        || analysis.sourceScope.selectedSources.some(source =>
          !selectedSourceSet.has(source.sourceId))
      : false;
    const currentNumber = STAGES.find(item => item.id === stage)?.number ?? 1;

    if (entryState.loading || stage === "loading") {
      return h("main", {
        className: "flyleaf-flow",
        "data-theme": visualTheme,
        "aria-busy": "true",
      },
        h("div", {
          className: "flyleaf-flow__aurora",
          "aria-hidden": "true",
        },
          h("span"),
          h("span"),
          h("span"),
          h("span"),
        ),
        h("div", { className: "flyleaf-flow__grain" }),
        h("div", { className: "flyleaf-flow__shell" },
          h("div", { className: "flyleaf-flow__loading" },
            h("div", null,
              h("strong", null, "正在打开这一局"),
              h("p", null, "读取人物卡、已保存选择和这一段开局的当前位置。"),
            ),
          ),
        ),
      );
    }

    if (stage === "resume-error") {
      return h("main", {
        className: "flyleaf-flow",
        "data-theme": visualTheme,
        "data-opening-resume-error": "true",
      },
        h("div", {
          className: "flyleaf-flow__aurora",
          "aria-hidden": "true",
        },
          h("span"),
          h("span"),
          h("span"),
          h("span"),
        ),
        h("div", { className: "flyleaf-flow__grain" }),
        h("div", { className: "flyleaf-flow__shell" },
          h("div", { className: "flyleaf-flow__loading" },
            h("div", null,
              h("strong", null, "无法恢复正在进行的宿主对局。"),
              h("p", null,
                "本局已由宿主 GameMode 接管。为避免重新展开开局设定，"
                  + "这里不会退回 A1–C2；请重新读取或返回酒馆。",
              ),
              resumeError
                ? h("p", {
                    className: "flyleaf-flow__error",
                    role: "alert",
                  }, resumeError.message)
                : null,
              h("div", { className: "flyleaf-flow__actions" },
                h("button", {
                  type: "button",
                  className: "flyleaf-flow__primary",
                  onClick: () => void loadEntry(),
                }, "重新读取"),
                h("button", {
                  type: "button",
                  className: "flyleaf-flow__secondary",
                  onClick: () => {
                    if (typeof close === "function") close();
                  },
                }, "返回酒馆"),
              ),
            ),
          ),
        ),
      );
    }

    return h("main", {
      className: "flyleaf-flow",
      "data-theme": visualTheme,
    },
      h("div", {
        className: "flyleaf-flow__aurora",
        "aria-hidden": "true",
      },
        h("span"),
        h("span"),
        h("span"),
        h("span"),
      ),
      h("div", { className: "flyleaf-flow__grain" }),
      h("div", { className: "flyleaf-flow__shell" },
        h("header", { className: "flyleaf-flow__topline" },
          h("div", { className: "flyleaf-flow__identity" },
            h("span", { className: "flyleaf-flow__monogram", "aria-hidden": "true" }, "序"),
            h("div", null,
              h("strong", null, cardName),
              h("small", null, "故事开局工作台 · " + (decisionMode === "scene"
                ? "场景开局"
                : decisionMode === "sandbox"
                  ? "沙盘开局"
                  : "尚未选择")),
            ),
          ),
          h("nav", { className: "flyleaf-flow__rail", "aria-label": "开局阶段" },
            h("div", {
              className: "flyleaf-flow__sr-only",
              role: "progressbar",
              "aria-label": "开局阶段进度",
              "aria-valuemin": 1,
              "aria-valuemax": STAGES.length,
              "aria-valuenow": Math.max(1, currentNumber),
            }),
            STAGE_PHASES.map(phase => h("div", {
              key: phase.id,
              className: "flyleaf-flow__rail-group",
              "data-phase": phase.id,
            },
              h("span", { className: "flyleaf-flow__rail-phase" }, phase.label),
              STAGES.filter(item => item.phase === phase.id).map(item => h("button", {
                key: item.id,
                type: "button",
                className: "flyleaf-flow__rail-step",
                "data-stage": item.id,
                "aria-current": item.number === currentNumber ? "step" : undefined,
                "data-state": item.number === currentNumber
                  ? "current"
                  : item.number < currentNumber
                    ? "done"
                    : "upcoming",
                "aria-label": item.label,
                disabled: item.number > maxStage
                  || (item.id === "scene" && !sceneMounted)
                  || (item.id === "opening" && !openingMounted)
                  || (item.id === "review" && !reviewMounted)
                  || (item.id === "handoff" && !handoffMounted),
                onClick: () => requestLeave("stage", item.id),
                title: item.number > maxStage ? "尚未到达此阶段" : item.label,
              },
                h("span", { className: "flyleaf-flow__rail-number" }, item.step),
                h("span", null, item.label),
              )),
            )),
          ),
          h("div", { className: "flyleaf-flow__top-actions" },
            h("button", {
              type: "button",
              className: "flyleaf-flow__quiet-button flyleaf-flow__theme-toggle",
              title: visualTheme === "deep"
                ? "切换到晨雾极光主题"
                : "切换到深海极光主题",
              "aria-label": visualTheme === "deep"
                ? "切换到晨雾极光主题"
                : "切换到深海极光主题",
              onClick: () => setVisualTheme(
                visualTheme === "deep" ? "mist" : "deep",
              ),
            },
              h("span", {
                className: "flyleaf-flow__theme-icon",
                "aria-hidden": "true",
              }, visualTheme === "deep" ? "✦" : "☼"),
              h("span", { className: "flyleaf-flow__theme-label" },
                visualTheme === "deep" ? "深海" : "晨雾",
              ),
            ),
            h("button", {
              type: "button",
              className: "flyleaf-flow__quiet-button",
              onClick: () => requestLeave("close"),
            }, "返回酒馆"),
          ),
        ),
        h("div", { className: "flyleaf-flow__main" },
          entryState.error
            ? h("p", { className: "flyleaf-flow__error", role: "alert" },
                entryState.error.message,
              )
            : null,
          stage === "mode"
            ? h("section", { className: "flyleaf-flow__stage" },
                h("header", { className: "flyleaf-flow__hero" },
                  h("span", { className: "flyleaf-flow__kicker" }, "Stage 01 / Opening Mode"),
                  h("h1", null, "这一局，从哪里开始？"),
                  h("p", null,
                    "先决定是否使用通用起始包。选择场景开局后，资料检测、"
                    + "起始包和开场白会在同一条流程里逐层展开。",
                  ),
                  h("div", { className: "flyleaf-flow__hero-note" },
                    h("span", null, "选择会绑定当前人物卡"),
                    h("span", null, "随时可以返回上一步"),
                    h("span", null, "不会自动开始游戏"),
                  ),
                ),
                entry?.decisionStale
                  ? h("p", { className: "flyleaf-flow__notice" },
                      "人物卡已经更新，之前保存的开局决定失效了。请重新选择。",
                    )
                  : null,
                modeError
                  ? h("p", { className: "flyleaf-flow__error", role: "alert" },
                      modeError.message,
                    )
                  : null,
                h("div", { className: "flyleaf-flow__mode-grid" },
                  (entry?.modeOptions?.length
                    ? entry.modeOptions
                    : [
                        { mode: "native", available: true, reason: null },
                        { mode: "scene", available: true, reason: null },
                        {
                          mode: "sandbox",
                          available: false,
                          reason: "沙盘开局尚未启用；需要当前卡注册目标变量 Schema 后才能使用。",
                        },
                      ]).map((option, index) => {
                    const copy = modeDescription(option.mode);
                    const selected = entry?.decision?.mode === option.mode;
                    return h("button", {
                      key: option.mode,
                      type: "button",
                      className: "flyleaf-flow__mode-card"
                        + (option.mode === "scene" ? " is-recommended" : "")
                        + (selected ? " is-selected" : ""),
                      "data-opening-mode": option.mode,
                      "data-selected": selected ? "true" : "false",
                      disabled: option.available !== true || selectingMode !== null,
                      onClick: () => void chooseMode(option.mode),
                    },
                      h("span", { className: "flyleaf-flow__mode-index" },
                        "0" + (index + 1),
                      ),
                      h("h3", null, copy.title),
                      h("p", null,
                        option.available === true
                          ? copy.description
                          : option.reason || copy.description,
                      ),
                      h("footer", null,
                        h("span", null, copy.meta),
                        h("span", { className: "flyleaf-flow__mode-badge" },
                          selectingMode === option.mode
                            ? "正在进入…"
                            : selected
                              ? "当前选择"
                              : option.available === true
                                ? "进入 →"
                                : "暂不可用",
                        ),
                      ),
                    );
                  }),
                ),
                h("div", { className: "flyleaf-flow__actions" },
                  h("button", {
                    type: "button",
                    className: "flyleaf-flow__secondary",
                    onClick: () => {
                      if (typeof close === "function") close();
                    },
                  }, "暂时不选择"),
                ),
              )
            : null,
          stage === "analysis"
            ? h("section", { className: "flyleaf-flow__stage" },
                h("header", { className: "flyleaf-flow__hero" },
                  h("span", { className: "flyleaf-flow__kicker" }, "Stage 02 / Reading the Card"),
                  h("h1", null, "我们读到了怎样的世界？"),
                  h("p", null, analysis?.styleProfile?.summary
                    || "正在从人物卡和有限的相关资料中读取世界风格。",
                  ),
                  h("div", { className: "flyleaf-flow__hero-note" },
                    h("span", null, "先看证据，再决定这一局"),
                    h("span", null, "题材不会自动开放沙盘"),
                    h("span", null, "来源可随时收窄"),
                  ),
                ),
                analysisState.loading
                  ? h("div", { className: "flyleaf-flow__loading", "aria-busy": "true" },
                      h("div", null,
                        h("strong", null, "正在阅读这张卡"),
                        h("p", null,
                          "只读取当前卡内嵌与宿主已启用的相关来源，不建立第二套资料库。",
                        ),
                      ),
                    )
                  : !analysis
                    ? h("section", { className: "flyleaf-flow__card" },
                        h("div", { className: "flyleaf-flow__card-body" },
                          h("p", { className: "flyleaf-flow__error", role: "alert" },
                            analysisState.error?.message || "没有取得资料检测结果。",
                          ),
                          h("div", { className: "flyleaf-flow__actions" },
                            h("button", {
                              type: "button",
                              className: "flyleaf-flow__primary",
                              onClick: () => void loadAnalysis(),
                            }, "重新读取"),
                            h("button", {
                              type: "button",
                              className: "flyleaf-flow__secondary",
                              onClick: () => setStage("mode"),
                            }, "← 返回开局方式"),
                          ),
                        ),
                      )
                    : h("div", { className: "flyleaf-flow__stage-layout" },
                        h("div", { className: "flyleaf-flow__column" },
                          categoryCards(h, analysis),
                          openingCatalogCard(h, analysis, {
                            query: openingQuery,
                            filterId: openingFilterId,
                            activeId: activeOpeningId,
                            setQuery: setOpeningQuery,
                            setFilterId: setOpeningFilterId,
                            setActiveId: setActiveOpeningId,
                          }),
                          localExtractionCard(h, analysis),
                          h("section", { className: "flyleaf-flow__card" },
                            h("header", { className: "flyleaf-flow__card-header" },
                              h("div", null,
                                h("span", { className: "flyleaf-flow__eyebrow" }, "SOURCE SCOPE"),
                                h("h3", null, "这一局会读哪些资料"),
                                h("p", null,
                                  "只保留当前卡内嵌与宿主已启用的相关来源；取消后重新检测。",
                                ),
                              ),
                              h("span", { className: "flyleaf-flow__card-meta" },
                                analysis.sourceScope.coverage === "enough"
                                  ? "证据充足"
                                  : analysis.sourceScope.coverage === "partial"
                                    ? "部分可用"
                                    : "证据不足",
                              ),
                            ),
                            h("div", { className: "flyleaf-flow__card-body" },
                              analysis.sourceScope.availableSources.length
                                ? h("div", { className: "flyleaf-flow__source-list" },
                                    analysis.sourceScope.availableSources.map(source =>
                                      h("label", {
                                        key: source.sourceId,
                                        className: "flyleaf-flow__source",
                                      },
                                        h("input", {
                                          type: "checkbox",
                                          checked: selectedSourceSet.has(source.sourceId),
                                          disabled: analysisState.busy,
                                          onChange: () => {
                                            const next = selectedSourceSet.has(source.sourceId)
                                              ? analysisState.selectedSourceIds.filter(
                                                  sourceId => sourceId !== source.sourceId,
                                                )
                                              : [...analysisState.selectedSourceIds, source.sourceId];
                                            setAnalysisState(previous => ({
                                              ...previous,
                                              selectedSourceIds: next,
                                            }));
                                          },
                                          "aria-label": "检测来源 " + source.name,
                                        }),
                                        h("span", null,
                                          h("strong", null, source.name),
                                          h("small", null,
                                            (source.currentCardEmbedded
                                              ? "当前卡内嵌世界书"
                                              : "宿主已启用世界书")
                                            + " · " + source.entryCount + " 条",
                                          ),
                                        ),
                                        h("em", null, source.currentCardEmbedded
                                          ? "卡内"
                                          : "全局"),
                                      ),
                                    ),
                                  )
                                : h("p", { className: "flyleaf-flow__hint" },
                                    "没有额外世界书来源；本次只使用卡内资料与开场。",
                                  ),
                            ),
                            !extractionFor(analysis)
                              ? h("details", { className: "flyleaf-flow__details" },
                                  h("summary", null, "查看资料准备度"),
                                  h("div", { className: "flyleaf-flow__details-body" },
                                    h("div", { className: "flyleaf-flow__slot-list" },
                                      analysis.slotCandidates.map(slot =>
                                        h("div", {
                                          key: slot.slotId,
                                          className: "flyleaf-flow__slot",
                                        },
                                          h("div", null,
                                            h("strong", null, slot.label),
                                            h("p", null, slot.valueSummary),
                                          ),
                                          h("span", {
                                            className: "flyleaf-flow__status",
                                            "data-status": slot.status,
                                          }, slotStatus(slot.status)),
                                        ),
                                      ),
                                    ),
                                  ),
                                )
                              : null,
                          ),
                        ),
                        h("aside", { className: "flyleaf-flow__aside" },
                          h("section", { className: "flyleaf-flow__card" },
                            h("div", { className: "flyleaf-flow__card-body" },
                              h("h3", { className: "flyleaf-flow__aside-title" }, "本阶段结论"),
                              h("p", { className: "flyleaf-flow__aside-copy" },
                                analysis.sourceScope.coverage === "enough"
                                  ? "已找到正式叙事开场和可用资料；最终起始包仍由你在下一阶段确认。"
                                  : analysis.sourceScope.coverage === "partial"
                                    ? "当前只有部分场景证据；可以继续，但缺失字段需要你确认或手动填写。"
                                    : "当前没有足够的正式场景证据；不会用封面或问询文本伪造起始包。",
                              ),
                              h("dl", { className: "flyleaf-flow__summary-list" },
                                h("div", null,
                                  h("dt", null, "检测来源"),
                                  h("dd", null, analysisState.selectedSourceIds.length + " 个"),
                                ),
                                h("div", null,
                                  h("dt", null, "开场候选"),
                                  h("dd", null, openingPresets.length + " 个"),
                                ),
                                h("div", null,
                                  h("dt", null, "需复查开场"),
                                  h("dd", null,
                                    openingPresets.filter(preset =>
                                      preset.requiresUserReview === true).length
                                      + " 个",
                                  ),
                                ),
                                extractionFor(analysis)
                                  ? h("div", null,
                                      h("dt", null, "本地解析"),
                                      h("dd", null,
                                        extractionFor(analysis).coverage.readySlots.length
                                        + " / " + extractionFor(analysis).fields.length
                                        + " 字段可先用",
                                      ),
                                    )
                                  : null,
                                h("div", null,
                                  h("dt", null, "目标形态"),
                                  h("dd", null,
                                    analysis.capabilityHypothesis?.engine?.targetKind
                                      === "dshcard-game-mode"
                                      ? "程序式引擎"
                                      : "宿主叙事",
                                  ),
                                ),
                              ),
                            ),
                          ),
                          analysis.diagnostics.length
                            ? h("section", { className: "flyleaf-flow__card" },
                                h("div", { className: "flyleaf-flow__card-body" },
                                  h("h3", { className: "flyleaf-flow__aside-title" }, "需要留意"),
                                  h("ul", { className: "flyleaf-flow__diagnostics" },
                                    analysis.diagnostics.slice(0, 5).map((diagnostic, index) =>
                                      h("li", {
                                        key: diagnostic.code + ":" + index,
                                        className: "flyleaf-flow__diagnostic",
                                        "data-level": diagnostic.level,
                                      }, diagnostic.message),
                                    ),
                                  ),
                                ),
                              )
                            : null,
                          analysisState.error
                            ? h("p", { className: "flyleaf-flow__error", role: "alert" },
                                analysisState.error.message,
                              )
                            : null,
                          h("div", { className: "flyleaf-flow__actions" },
                            h("button", {
                              type: "button",
                              className: "flyleaf-flow__secondary",
                              onClick: () => setStage("mode"),
                            }, "← 开局方式"),
                            changedScope
                              ? h("button", {
                                  type: "button",
                                  className: "flyleaf-flow__primary",
                                  disabled: analysisState.busy,
                                  onClick: () => void loadAnalysis(
                                    analysisState.selectedSourceIds,
                                    activeOpeningId,
                                  ),
                                }, analysisState.busy ? "正在重检…" : "按所选来源重检")
                              : h("button", {
                                  type: "button",
                                  className: "flyleaf-flow__primary",
                                  disabled: analysisState.busy,
                                  onClick: goNextFromAnalysis,
                                }, "继续编排起始包 →"),
                          ),
                        ),
                      ),
              )
            : null,
          sceneMounted && analysis
            ? decisionMode === "sandbox"
              ? h(SandboxStartingPackageStage, {
                  analysis,
                  visible: stage === "scene",
                  onBack: () => requestLeave("stage", "analysis"),
                  onContinue: goNextFromScene,
                  onDirtyChange: setSceneDirty,
                  discardToken,
                })
              : h(SceneStage, {
                  analysis,
                  visible: stage === "scene",
                  onBack: () => requestLeave("stage", "analysis"),
                  onContinue: goNextFromScene,
                  onDirtyChange: setSceneDirty,
                  discardToken,
                })
            : null,
          openingMounted && analysis
            ? h(OpeningStage, {
                analysis,
                visible: stage === "opening",
                onBack: () => requestLeave("stage", "scene"),
                onBackToAnalysis: () => requestLeave("stage", "analysis"),
                onContinue: enterReviewStage,
                onDirtyChange: setOpeningDirty,
                discardToken: openingDiscardToken,
                refreshToken: openingRefreshToken,
              })
            : null,
          reviewMounted && analysis
            ? h(OpeningReviewStage, {
                analysis,
                visible: stage === "review",
                onBack: () => requestLeave("stage", "opening"),
                onEditScene: () => requestLeave("stage", "scene"),
                onEditOpening: () => requestLeave("stage", "opening"),
                onFrozen: reviewFrozen,
                onContinue: enterHandoffStage,
                refreshToken: reviewRefreshToken,
              })
            : null,
          handoffMounted && analysis
            ? h(OpeningHandoffStage, {
                analysis,
                visible: stage === "handoff",
                onBack: () => requestLeave("stage", "review"),
                onContinue: enterRuntimeStage,
                onEnterHost: close,
                refreshToken: handoffRefreshToken,
              })
            : null,
        ),
      ),
      pendingLeave
        ? h("div", {
            className: "flyleaf-flow__confirm-layer",
            role: "presentation",
          },
            h("section", {
              id: "flyleaf-flow-confirm-dialog",
              className: "flyleaf-flow__confirm",
              role: "dialog",
              "aria-modal": "true",
              "aria-labelledby": "flyleaf-flow-confirm-title",
              "aria-describedby": "flyleaf-flow-confirm-description",
              tabIndex: -1,
            },
              h("span", { className: "flyleaf-flow__eyebrow" }, "UNSAVED CHANGES"),
              h("h2", { id: "flyleaf-flow-confirm-title" },
                stage === "opening"
                  ? "开场白还有未保存的修改"
                  : "起始包还有未保存的修改",
              ),
              h("p", { id: "flyleaf-flow-confirm-description" },
                stage === "opening"
                  ? "离开后，开场白修改不会保留。已保存的开场草稿仍可再次打开。"
                  : "离开后，这些修改不会保留。已保存的草稿仍可再次打开。"
              ),
              h("div", { className: "flyleaf-flow__confirm-actions" },
                h("button", {
                  type: "button",
                  className: "flyleaf-flow__secondary",
                  onClick: () => setPendingLeave(null),
                }, "继续编辑"),
                h("button", {
                  type: "button",
                  className: "flyleaf-flow__primary",
                  onClick: discardAndLeave,
                }, pendingLeave.kind === "close"
                  ? "放弃修改并返回酒馆"
                  : "放弃修改并离开"),
              ),
            ),
          )
        : null,
    );
  }

  function OpeningFlowRoot({ close }) {
    const [viewState, setViewState] = React.useState({
      loading: true,
      view: "opening",
      error: null,
    });

    async function inspectLifecycle() {
      setViewState(previous => ({
        ...previous,
        loading: true,
        error: null,
      }));
      try {
        const envelope = validateSceneRuntimeEnvelope(
          await tavernUi.callHost(runtimeHandlerName, {
            op: "sceneRuntime.read",
            gameId: targetGameId,
          }),
          targetGameId,
        );
        setViewState({
          loading: false,
          view: envelope.available && envelope.session ? "runtime" : "opening",
          error: null,
        });
      } catch (error) {
        setViewState({
          loading: false,
          view: "error",
          error: publicError(error, "SCENE_RUNTIME_READ_FAILED"),
        });
      }
    }

    React.useEffect(() => {
      void inspectLifecycle();
    }, [targetGameId]);

    if (viewState.loading) {
      return h("main", {
        className: "flyleaf-flow",
        "data-opening-lifecycle": "loading",
        "aria-busy": "true",
      },
        h("div", {
          className: "flyleaf-flow__aurora",
          "aria-hidden": "true",
        },
          h("span"),
          h("span"),
          h("span"),
          h("span"),
        ),
        h("div", { className: "flyleaf-flow__grain" }),
        h("div", { className: "flyleaf-flow__shell" },
          h("div", { className: "flyleaf-flow__loading" },
            h("div", null,
              h("strong", null, "正在确认这一局"),
              h("p", null,
                "先判断已有 Runtime，再决定进入持续游玩还是开局工作台。",
              ),
            ),
          ),
        ),
      );
    }

    if (viewState.view === "runtime") {
      return h(RuntimeWorkspace, {
        close,
        lifecycleView: "runtime",
      });
    }

    if (viewState.view === "error") {
      return h("main", {
        className: "flyleaf-flow",
        "data-opening-lifecycle": "error",
      },
        h("div", {
          className: "flyleaf-flow__aurora",
          "aria-hidden": "true",
        },
          h("span"),
          h("span"),
          h("span"),
          h("span"),
        ),
        h("div", { className: "flyleaf-flow__grain" }),
        h("div", { className: "flyleaf-flow__shell" },
          h("div", { className: "flyleaf-flow__loading" },
            h("div", null,
              h("strong", null, "无法确认这一局是否已经开始。"),
              h("p", null,
                "为避免把已有对局重新打开成开局设定，本页没有继续进入 B1/B2。",
              ),
              h("p", { className: "flyleaf-flow__error", role: "alert" },
                viewState.error.message,
              ),
              h("div", { className: "flyleaf-flow__actions" },
                h("button", {
                  type: "button",
                  className: "flyleaf-flow__primary",
                  onClick: () => void inspectLifecycle(),
                }, "重新确认"),
                h("button", {
                  type: "button",
                  className: "flyleaf-flow__secondary",
                  onClick: () => {
                    if (typeof close === "function") close();
                  },
                }, "返回酒馆"),
              ),
            ),
          ),
        ),
      );
    }

    return h(OpeningFlowWorkspace, {
      close,
      lifecycleView: "opening",
      onRuntimeEnter: () => setViewState({
        loading: false,
        view: "runtime",
        error: null,
      }),
    });
  }

  const disposeStyles = installFlowStyles();
  let active = true;
  let overlay;
  try {
    overlay = tavernUi.openOverlay({
      gameId: targetGameId,
      render: ({ close }) => h(OpeningFlowRoot, { close }),
      onClose: () => {
        if (active && typeof onClose === "function") onClose();
      },
    });
  } catch (error) {
    disposeStyles();
    throw error;
  }
  return () => {
    if (!active) return;
    active = false;
    if (overlay && typeof overlay.close === "function") {
      try { overlay.close(); } catch {}
    }
    disposeStyles();
  };
}
