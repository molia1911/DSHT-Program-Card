export const STUDIO_STYLE_ID = "flyleaf-program-studio-style";
export const STUDIO_CONFIG_MAX_BYTES = 256 * 1024;

export const STUDIO_STEPS = Object.freeze([
  { number: 1, label: "卡片与来源", hint: "读取卡片、世界书引用与模型" },
  { number: 2, label: "程序模型", hint: "默认模板、行动与限制" },
  { number: 3, label: "模块与字段", hint: "目标能力、读回与契约" },
  { number: 4, label: "外观与试读", hint: "受控槽位与只读预览" },
  { number: 5, label: "构建与发布", hint: "Build、Release 与 Binding" },
]);

export const STUDIO_STYLES = `
.flyleaf-studio {
  --st-bg: #edf4f5;
  --st-paper: #fffdfb;
  --st-paper-soft: #f6f9fa;
  --st-panel: rgba(255, 255, 255, .78);
  --st-ink: #162532;
  --st-soft: #3d5062;
  --st-muted: #697d90;
  --st-faint: #8c9baa;
  --st-line: rgba(27, 58, 82, .12);
  --st-line-strong: rgba(27, 58, 82, .22);
  --st-blue: #2867a8;
  --st-blue-deep: #1e538c;
  --st-blue-soft: rgba(40, 103, 168, .085);
  --st-teal: #247768;
  --st-teal-soft: rgba(36, 119, 104, .09);
  --st-gold: #976626;
  --st-gold-soft: rgba(151, 102, 38, .095);
  --st-danger: #b44f56;
  --st-danger-soft: rgba(180, 79, 86, .08);
  --st-shadow: 0 14px 38px rgba(44, 76, 96, .09);
  --st-shadow-soft: 0 8px 24px rgba(44, 76, 96, .07);
  --st-serif: "Noto Serif CJK SC", "Noto Serif SC", "Songti SC", Georgia, serif;
  --st-sans: "Noto Sans CJK SC", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif;
  --st-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  position: relative;
  width: 100%;
  height: 100vh;
  min-height: 100vh;
  overflow: hidden;
  color: var(--st-ink);
  color-scheme: light;
  font-family: var(--st-sans);
  background:
    radial-gradient(ellipse 44% 48% at 0% 0%, rgba(81, 168, 169, .15), transparent 66%),
    radial-gradient(ellipse 38% 44% at 100% 0%, rgba(150, 125, 204, .11), transparent 66%),
    linear-gradient(145deg, #edf4f5 0%, #f8f6f1 54%, #eef4f5 100%);
  -webkit-font-smoothing: antialiased;
}
.flyleaf-studio *, .flyleaf-studio *::before, .flyleaf-studio *::after { box-sizing: border-box; }
.flyleaf-studio button, .flyleaf-studio input, .flyleaf-studio textarea, .flyleaf-studio select { font: inherit; color: inherit; }
.flyleaf-studio button { cursor: pointer; }
.flyleaf-studio button:focus-visible,
.flyleaf-studio input:focus-visible,
.flyleaf-studio textarea:focus-visible,
.flyleaf-studio select:focus-visible,
.flyleaf-studio summary:focus-visible {
  outline: 3px solid rgba(40, 103, 168, .34);
  outline-offset: 2px;
}
.flyleaf-studio [hidden] { display: none !important; }
.flyleaf-studio__file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
.flyleaf-studio__app {
  height: 100%;
  display: grid;
  grid-template-rows: 64px minmax(0, 1fr) 28px;
}
.flyleaf-studio__topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 0 22px;
  border-bottom: 1px solid var(--st-line);
  background: rgba(255, 255, 255, .78);
  backdrop-filter: blur(18px);
  z-index: 5;
}
.flyleaf-studio__brand {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}
.flyleaf-studio__brand-mark {
  width: 35px;
  height: 35px;
  flex: 0 0 35px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  color: #fffdf8;
  font-family: var(--st-serif);
  font-size: 17px;
  background: linear-gradient(145deg, #2b78a7 0%, #397f91 48%, #705eb5 100%);
  box-shadow: 0 9px 20px rgba(53, 96, 145, .25);
}
.flyleaf-studio__brand-copy { min-width: 0; }
.flyleaf-studio__brand h1 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: .05em;
}
.flyleaf-studio__brand p {
  margin: 2px 0 0;
  color: var(--st-muted);
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 300px;
}
.flyleaf-studio__context {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-left: 8px;
  padding: 6px 10px;
  border-radius: 99px;
  color: var(--st-blue-deep);
  background: var(--st-blue-soft);
  font-size: 10px;
  font-weight: 650;
  white-space: nowrap;
}
.flyleaf-studio__context::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--st-blue);
}
.flyleaf-studio__top-actions {
  display: flex;
  align-items: center;
  gap: 7px;
  white-space: nowrap;
}
.flyleaf-studio__status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 9px;
  color: var(--st-teal);
  background: var(--st-teal-soft);
  border-radius: 99px;
  font-size: 10px;
  font-weight: 600;
}
.flyleaf-studio__status-pill::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #3b9a86;
}
.flyleaf-studio__status-pill.is-dirty {
  color: var(--st-gold);
  background: var(--st-gold-soft);
}
.flyleaf-studio__status-pill.is-dirty::before { background: #b5843f; }
.flyleaf-studio__top-btn,
.flyleaf-studio__btn,
.flyleaf-studio__mini-btn {
  padding: 8px 11px;
  border-radius: 8px;
  border: 1px solid var(--st-line);
  background: rgba(255, 255, 255, .72);
  color: var(--st-soft);
  font-size: 10.5px;
  font-weight: 600;
  transition: background .16s ease, border-color .16s ease, box-shadow .16s ease, transform .16s ease;
}
.flyleaf-studio__top-btn:hover,
.flyleaf-studio__btn:hover,
.flyleaf-studio__mini-btn:hover {
  border-color: var(--st-line-strong);
  background: #fff;
}
.flyleaf-studio__top-btn.is-active,
.flyleaf-studio__btn.is-active {
  color: var(--st-blue-deep);
  border-color: rgba(40, 103, 168, .26);
  background: var(--st-blue-soft);
}
.flyleaf-studio__top-btn.is-primary,
.flyleaf-studio__btn.is-primary {
  border-color: transparent;
  color: #fff;
  background: linear-gradient(135deg, #2e76ab, #6658b2);
  box-shadow: 0 8px 18px rgba(59, 98, 156, .22);
}
.flyleaf-studio__top-btn.is-primary:hover,
.flyleaf-studio__btn.is-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 21px rgba(59, 98, 156, .27);
}
.flyleaf-studio__btn.is-danger {
  color: var(--st-danger);
  border-color: rgba(180, 79, 86, .25);
  background: var(--st-danger-soft);
}
.flyleaf-studio__btn:disabled,
.flyleaf-studio__top-btn:disabled,
.flyleaf-studio__mini-btn:disabled {
  opacity: .48;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}
.flyleaf-studio__btn.is-small,
.flyleaf-studio__mini-btn {
  padding: 6px 8px;
  font-size: 9.5px;
}
.flyleaf-studio__shell {
  display: grid;
  grid-template-columns: 228px minmax(0, 1fr) 320px;
  min-height: 0;
}
.flyleaf-studio__rail {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: auto;
  padding: 20px 14px 16px;
  border-right: 1px solid var(--st-line);
  background: rgba(255, 255, 255, .45);
}
.flyleaf-studio__rail-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 5px 7px;
  color: var(--st-muted);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: .13em;
}
.flyleaf-studio__rail-label span:last-child { letter-spacing: 0; font-weight: 500; }
.flyleaf-studio__step {
  position: relative;
  width: 100%;
  margin-top: 5px;
  padding: 9px 9px 9px 37px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--st-muted);
  text-align: left;
  font-size: 11px;
  line-height: 1.35;
  transition: background .16s ease, border-color .16s ease, box-shadow .16s ease, color .16s ease;
}
.flyleaf-studio__step:hover {
  color: var(--st-soft);
  background: rgba(255, 255, 255, .58);
}
.flyleaf-studio__step-num {
  position: absolute;
  left: 9px;
  top: 8px;
  width: 21px;
  height: 21px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: 1px solid var(--st-line-strong);
  background: rgba(255, 255, 255, .68);
  font-size: 9px;
  font-weight: 700;
}
.flyleaf-studio__step small {
  display: block;
  margin-top: 3px;
  font-size: 9px;
  opacity: .85;
}
.flyleaf-studio__step.is-done { color: var(--st-soft); }
.flyleaf-studio__step.is-done .flyleaf-studio__step-num {
  color: var(--st-teal);
  border-color: rgba(36, 119, 104, .2);
  background: var(--st-teal-soft);
}
.flyleaf-studio__step.is-active {
  color: var(--st-ink);
  border-color: rgba(40, 103, 168, .18);
  background: #fff;
  box-shadow: var(--st-shadow-soft);
}
.flyleaf-studio__step.is-active .flyleaf-studio__step-num {
  color: #fff;
  border-color: transparent;
  background: var(--st-blue);
}
.flyleaf-studio__divider {
  height: 1px;
  margin: 14px 3px 12px;
  background: var(--st-line);
}
.flyleaf-studio__card-brief {
  padding: 10px;
  border: 1px solid var(--st-line);
  border-radius: 12px;
  background: rgba(255, 255, 255, .67);
}
.flyleaf-studio__cover {
  position: relative;
  height: 86px;
  overflow: hidden;
  border-radius: 9px;
  border: 1px solid rgba(33, 67, 93, .17);
  background:
    radial-gradient(circle at 76% 27%, rgba(255, 244, 210, .88) 0 9%, rgba(255, 244, 210, .16) 10% 21%, transparent 22%),
    linear-gradient(180deg, #d9e8e8 0%, #96b4bd 46%, #56798b 72%, #324f60 100%);
}
.flyleaf-studio__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.flyleaf-studio__cover::after {
  content: "";
  position: absolute;
  inset: auto 0 0;
  height: 40px;
  background: linear-gradient(180deg, transparent, rgba(15, 39, 51, .84));
  pointer-events: none;
}
.flyleaf-studio__cover-initial {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: rgba(255, 255, 255, .75);
  font-family: var(--st-serif);
  font-size: 36px;
}
.flyleaf-studio__cover-title {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 8px;
  z-index: 1;
  color: #fff;
  font-family: var(--st-serif);
  font-size: 13px;
  letter-spacing: .08em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.flyleaf-studio__card-brief h3 {
  margin: 9px 0 0;
  font-size: 12px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.flyleaf-studio__card-brief p {
  margin: 3px 0 0;
  color: var(--st-muted);
  font-size: 9px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.flyleaf-studio__card-facts {
  display: grid;
  gap: 4px;
  margin-top: 9px;
  padding-top: 8px;
  border-top: 1px solid var(--st-line);
  font-size: 9.5px;
  color: var(--st-muted);
}
.flyleaf-studio__card-facts div,
.flyleaf-studio__kv {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.flyleaf-studio__card-facts b,
.flyleaf-studio__kv b {
  color: var(--st-soft);
  font-weight: 600;
  text-align: right;
  overflow-wrap: anywhere;
}
.flyleaf-studio__kv {
  padding: 4px 0;
  color: var(--st-muted);
  font-size: 9.5px;
}
.flyleaf-studio__kv code {
  color: var(--st-soft);
  font-family: var(--st-mono);
  font-size: 8.8px;
  overflow-wrap: anywhere;
}
.flyleaf-studio__guide {
  margin-top: auto;
  padding: 11px;
  border-radius: 11px;
  border: 1px solid rgba(40, 103, 168, .13);
  background: var(--st-blue-soft);
  color: var(--st-soft);
  font-size: 9.5px;
  line-height: 1.62;
}
.flyleaf-studio__guide b {
  display: block;
  margin-bottom: 3px;
  color: var(--st-blue-deep);
  font-size: 10px;
}
.flyleaf-studio__workspace {
  min-width: 0;
  min-height: 0;
  overflow: auto;
  padding: 20px 24px 16px;
}
.flyleaf-studio__view {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}
.flyleaf-studio__view-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.flyleaf-studio__kicker {
  color: var(--st-blue);
  font-size: 9px;
  font-weight: 750;
  letter-spacing: .14em;
}
.flyleaf-studio__view-head h2 {
  margin: 6px 0 5px;
  font-family: var(--st-serif);
  font-size: 27px;
  font-weight: 550;
  letter-spacing: .015em;
  line-height: 1.24;
}
.flyleaf-studio__lead {
  max-width: 700px;
  margin: 0;
  color: var(--st-soft);
  font-size: 11px;
  line-height: 1.65;
}
.flyleaf-studio__badge {
  flex-shrink: 0;
  padding: 5px 8px;
  border: 1px solid var(--st-line);
  border-radius: 8px;
  color: var(--st-muted);
  background: rgba(255, 255, 255, .6);
  font-size: 9px;
  white-space: nowrap;
}
.flyleaf-studio__progress {
  display: flex;
  gap: 6px;
  margin: 12px 0 11px;
}
.flyleaf-studio__progress span {
  flex: 1;
  height: 3px;
  border-radius: 99px;
  background: rgba(29, 65, 94, .11);
}
.flyleaf-studio__progress span.is-on {
  background: linear-gradient(90deg, #4696ab, #705eb6);
}
.flyleaf-studio__alert {
  margin: 0 0 10px;
  padding: 9px 11px;
  border: 1px solid rgba(180, 79, 86, .24);
  border-radius: 9px;
  color: #8e353c;
  background: var(--st-danger-soft);
  font-size: 10px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.flyleaf-studio__notice {
  margin: 0 0 10px;
  padding: 9px 11px;
  border: 1px solid rgba(40, 103, 168, .17);
  border-radius: 9px;
  color: var(--st-soft);
  background: var(--st-blue-soft);
  font-size: 10px;
  line-height: 1.55;
}
.flyleaf-studio__notice.is-warning {
  border-color: rgba(177, 130, 66, .23);
  color: #76572d;
  background: var(--st-gold-soft);
}
.flyleaf-studio__notice.is-success {
  border-color: rgba(36, 119, 104, .2);
  color: var(--st-teal);
  background: var(--st-teal-soft);
}
.flyleaf-studio__target-panel,
.flyleaf-studio__panel,
.flyleaf-studio__module-card,
.flyleaf-studio__defaults-panel {
  border: 1px solid var(--st-line);
  border-radius: 13px;
  background: var(--st-panel);
  box-shadow: var(--st-shadow-soft);
  backdrop-filter: blur(12px);
}
.flyleaf-studio__target-panel {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 10px 12px;
}
.flyleaf-studio__target-icon {
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  color: #fff;
  background: linear-gradient(145deg, #2a628f, #6554ab);
  font-family: var(--st-serif);
  font-size: 14px;
  box-shadow: 0 7px 16px rgba(59, 92, 146, .2);
}
.flyleaf-studio__target-copy { flex: 1; min-width: 0; }
.flyleaf-studio__target-copy strong {
  display: block;
  font-size: 11.5px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.flyleaf-studio__target-copy small {
  display: block;
  margin-top: 2px;
  color: var(--st-muted);
  font-size: 9px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.flyleaf-studio__target-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  flex-shrink: 0;
}
.flyleaf-studio__chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border-radius: 99px;
  font-size: 9px;
  font-weight: 600;
  white-space: nowrap;
}
.flyleaf-studio__chip.is-green { color: var(--st-teal); background: var(--st-teal-soft); }
.flyleaf-studio__chip.is-blue { color: var(--st-blue-deep); background: var(--st-blue-soft); }
.flyleaf-studio__chip.is-gold { color: var(--st-gold); background: var(--st-gold-soft); }
.flyleaf-studio__chip.is-danger { color: var(--st-danger); background: var(--st-danger-soft); }
.flyleaf-studio__chip.is-muted { color: var(--st-muted); background: rgba(29, 65, 94, .065); }
.flyleaf-studio__boundary {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 8px;
  padding: 7px 10px;
  border-left: 2px solid #b78a4d;
  border-radius: 0 8px 8px 0;
  color: var(--st-soft);
  background: rgba(151, 102, 38, .06);
  font-size: 9.5px;
  line-height: 1.5;
}
.flyleaf-studio__boundary b { color: var(--st-gold); white-space: nowrap; }
.flyleaf-studio__module-stack {
  display: grid;
  gap: 9px;
  margin-top: 10px;
}
.flyleaf-studio__module-card { overflow: hidden; }
.flyleaf-studio__module-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 11px;
  border-bottom: 1px solid var(--st-line);
  background: rgba(255, 255, 255, .38);
}
.flyleaf-studio__module-name {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex-wrap: wrap;
}
.flyleaf-studio__module-name strong { font-size: 11px; font-weight: 700; }
.flyleaf-studio__module-name code {
  color: var(--st-muted);
  font-family: var(--st-mono);
  font-size: 9px;
}
.flyleaf-studio__module-kind {
  padding: 2px 6px;
  border-radius: 5px;
  color: var(--st-blue-deep);
  background: var(--st-blue-soft);
  font-family: var(--st-mono);
  font-size: 8px;
  text-transform: uppercase;
}
.flyleaf-studio__module-kind.is-extension {
  color: var(--st-gold);
  background: var(--st-gold-soft);
}
.flyleaf-studio__module-tools {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.flyleaf-studio__field-table { width: 100%; min-width: 0; }
.flyleaf-studio__field-row {
  display: grid;
  grid-template-columns: minmax(140px, 1.1fr) minmax(105px, .84fr) minmax(96px, .76fr) 106px;
  gap: 8px;
  align-items: center;
  min-height: 30px;
  padding: 0 11px;
  border-bottom: 1px solid rgba(27, 58, 82, .065);
  color: var(--st-muted);
  font-size: 9.5px;
  line-height: 1.4;
}
.flyleaf-studio__field-row:last-child { border-bottom: 0; }
.flyleaf-studio__field-row.is-header {
  min-height: 24px;
  color: var(--st-faint);
  background: rgba(28, 62, 89, .025);
  font-size: 8px;
  font-weight: 700;
  letter-spacing: .05em;
}
.flyleaf-studio__field-row code {
  color: var(--st-ink);
  font-family: var(--st-mono);
  font-size: 9.5px;
  overflow-wrap: anywhere;
}
.flyleaf-studio__field-row span { overflow-wrap: anywhere; }
.flyleaf-studio__readback {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 9px;
  font-weight: 600;
}
.flyleaf-studio__readback::before {
  content: "";
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}
.flyleaf-studio__readback.is-ok { color: var(--st-teal); }
.flyleaf-studio__readback.is-warning { color: var(--st-gold); }
.flyleaf-studio__readback.is-muted { color: var(--st-faint); }
.flyleaf-studio__module-foot {
  padding: 6px 11px;
  border-top: 1px solid var(--st-line);
  color: var(--st-muted);
  background: rgba(255, 255, 255, .28);
  font-size: 9px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.flyleaf-studio__module-foot code { font-family: var(--st-mono); color: var(--st-soft); }
.flyleaf-studio__defaults-panel {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 9px;
  padding: 9px 11px;
}
.flyleaf-studio__defaults-copy { flex: 1; min-width: 180px; }
.flyleaf-studio__defaults-copy strong { display: block; font-size: 10px; }
.flyleaf-studio__defaults-copy small {
  display: block;
  margin-top: 2px;
  color: var(--st-muted);
  font-size: 9px;
  line-height: 1.45;
}
.flyleaf-studio__default-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 7px;
  border: 1px solid var(--st-line);
  border-radius: 7px;
  color: var(--st-muted);
  background: rgba(255, 255, 255, .66);
  font-size: 9px;
  max-width: 100%;
}
.flyleaf-studio__default-pill code { color: var(--st-ink); font-family: var(--st-mono); overflow-wrap: anywhere; }
.flyleaf-studio__default-pill b { color: var(--st-soft); font-weight: 600; overflow-wrap: anywhere; }
.flyleaf-studio__panel { margin-top: 9px; padding: 11px 12px; }
.flyleaf-studio__panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}
.flyleaf-studio__panel-head h3 { margin: 0; font-size: 11px; font-weight: 700; }
.flyleaf-studio__panel-head p {
  margin: 3px 0 0;
  color: var(--st-muted);
  font-size: 9px;
  line-height: 1.45;
}
.flyleaf-studio__form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}
.flyleaf-studio__form-grid.is-wide { grid-template-columns: 1fr; }
.flyleaf-studio__field {
  display: grid;
  gap: 4px;
  min-width: 0;
  color: var(--st-soft);
  font-size: 9.5px;
}
.flyleaf-studio__field > span { color: var(--st-muted); font-weight: 600; }
.flyleaf-studio__input,
.flyleaf-studio__textarea,
.flyleaf-studio__select {
  width: 100%;
  min-width: 0;
  padding: 7px 8px;
  border: 1px solid var(--st-line-strong);
  border-radius: 7px;
  color: var(--st-ink);
  background: rgba(255, 255, 255, .82);
  font-size: 10px;
  line-height: 1.45;
}
.flyleaf-studio__textarea { resize: vertical; min-height: 68px; }
.flyleaf-studio__input:disabled,
.flyleaf-studio__textarea:disabled,
.flyleaf-studio__select:disabled {
  opacity: .58;
  cursor: not-allowed;
}
.flyleaf-studio__form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 11px;
}
.flyleaf-studio__source-list {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.flyleaf-studio__source-list li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 9px;
  padding: 7px 8px;
  border: 1px solid var(--st-line);
  border-radius: 8px;
  background: rgba(255, 255, 255, .58);
  font-size: 9.5px;
}
.flyleaf-studio__source-list b { font-weight: 650; overflow-wrap: anywhere; }
.flyleaf-studio__source-list span { color: var(--st-muted); white-space: nowrap; }
.flyleaf-studio__target-list {
  display: grid;
  gap: 7px;
  margin-top: 8px;
}
.flyleaf-studio__target-choice {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 8px 9px;
  border: 1px solid var(--st-line);
  border-radius: 9px;
  background: rgba(255, 255, 255, .62);
  text-align: left;
}
.flyleaf-studio__target-choice.is-selected {
  border-color: rgba(40, 103, 168, .34);
  background: rgba(40, 103, 168, .065);
  box-shadow: inset 0 0 0 1px rgba(40, 103, 168, .12);
}
.flyleaf-studio__target-choice strong { display: block; font-size: 10px; }
.flyleaf-studio__target-choice small {
  display: block;
  margin-top: 2px;
  color: var(--st-muted);
  font-size: 8.7px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.flyleaf-studio__module-toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 8px;
}
.flyleaf-studio__module-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 7px;
  border: 1px solid var(--st-line);
  border-radius: 7px;
  background: rgba(255, 255, 255, .58);
  color: var(--st-soft);
  font-size: 9px;
}
.flyleaf-studio__module-toggle input { accent-color: var(--st-blue); }
.flyleaf-studio__module-toggle.is-disabled { opacity: .68; }
.flyleaf-studio__appearance-strip {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-top: 9px;
}
.flyleaf-studio__slot-card {
  padding: 9px 10px;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: var(--st-panel);
  box-shadow: var(--st-shadow-soft);
  min-width: 0;
}
.flyleaf-studio__slot-card small {
  display: block;
  color: var(--st-faint);
  font-size: 7.5px;
  font-weight: 700;
  letter-spacing: .1em;
}
.flyleaf-studio__slot-card strong {
  display: block;
  margin-top: 4px;
  font-size: 10px;
  overflow-wrap: anywhere;
}
.flyleaf-studio__slot-card span {
  display: block;
  margin-top: 2px;
  color: var(--st-teal);
  font-size: 8.5px;
}
.flyleaf-studio__slot-card span.is-warning { color: var(--st-gold); }
.flyleaf-studio__preview-shell {
  margin-top: 10px;
  padding: 10px;
  overflow: hidden;
  border: 1px solid rgba(201, 180, 143, .28);
  border-radius: 15px;
  background: #081116;
  box-shadow: 0 18px 42px rgba(11, 25, 34, .22);
}
.flyleaf-studio__preview-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 1px 3px 8px;
  color: #a9bbb9;
  font-size: 9px;
}
.flyleaf-studio__preview-title {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #ded5c2;
  font-weight: 650;
  letter-spacing: .08em;
}
.flyleaf-studio__preview-title i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #d4ae71;
  box-shadow: 0 0 12px rgba(212, 174, 113, .7);
}
.flyleaf-studio__preview-modes { display: flex; flex-wrap: wrap; gap: 5px; justify-content: flex-end; }
.flyleaf-studio__mode-pill {
  padding: 3px 6px;
  border: 1px solid rgba(215, 200, 172, .16);
  border-radius: 6px;
  color: #91a3a2;
  font-size: 8px;
  white-space: nowrap;
}
.flyleaf-studio__mode-pill.is-active {
  color: #e6c998;
  border-color: rgba(217, 178, 116, .38);
  background: rgba(217, 178, 116, .1);
}
.flyleaf-studio__runtime-preview {
  --rt-bg: #071116;
  --rt-panel: #0d181d;
  --rt-ink: #edf2ec;
  --rt-soft: #dcd7cc;
  --rt-muted: #8a9d9d;
  --rt-gold: #d8b276;
  --rt-line: rgba(219, 205, 176, .15);
  --rt-card: rgba(255, 255, 255, .045);
  overflow: hidden;
  border: 1px solid rgba(215, 197, 163, .16);
  border-radius: 11px;
  background: var(--rt-bg);
  color: var(--rt-ink);
}
.flyleaf-studio__runtime-preview[data-preview-theme="mist"] {
  --rt-bg: #eef4f6;
  --rt-panel: #ffffff;
  --rt-ink: #152531;
  --rt-soft: #3f5264;
  --rt-muted: #657a8b;
  --rt-gold: #876025;
  --rt-line: rgba(30, 70, 98, .15);
  --rt-card: rgba(28, 66, 92, .045);
  border-color: rgba(40, 80, 112, .18);
}
.flyleaf-studio__preview-body {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) 128px;
  gap: 10px;
  min-height: 380px;
  padding: 10px;
}
.flyleaf-studio__runtime-spine {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 3px 0;
  border-right: 1px solid var(--rt-line);
}
.flyleaf-studio__runtime-spine strong {
  max-height: 180px;
  color: var(--rt-gold);
  font-family: var(--st-serif);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: .12em;
  writing-mode: vertical-rl;
  overflow: hidden;
  text-overflow: ellipsis;
}
.flyleaf-studio__runtime-spine span {
  width: 8px;
  height: 8px;
  flex: 0 0 8px;
  border: 1px solid color-mix(in srgb, var(--rt-gold) 55%, transparent);
  border-radius: 50%;
}
.flyleaf-studio__runtime-spine span.is-active { background: var(--rt-gold); }
.flyleaf-studio__runtime-spine small {
  margin-top: auto;
  color: var(--rt-muted);
  font-size: 7px;
  letter-spacing: .09em;
  writing-mode: vertical-rl;
}
.flyleaf-studio__runtime-page {
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 12px 13px 10px;
  border: 1px solid var(--rt-line);
  border-radius: 10px;
  background: var(--rt-panel);
}
.flyleaf-studio__runtime-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--rt-line);
}
.flyleaf-studio__runtime-location {
  color: var(--rt-ink);
  font-family: var(--st-serif);
  font-size: 16px;
  overflow-wrap: anywhere;
}
.flyleaf-studio__runtime-meta {
  margin-top: 2px;
  color: var(--rt-muted);
  font-size: 8px;
  overflow-wrap: anywhere;
}
.flyleaf-studio__runtime-sample {
  padding: 3px 6px;
  border: 1px solid color-mix(in srgb, var(--rt-gold) 34%, transparent);
  border-radius: 5px;
  color: var(--rt-gold);
  font-size: 7.5px;
  white-space: nowrap;
}
.flyleaf-studio__runtime-story {
  flex: 1;
  min-height: 0;
  padding: 10px 2px 8px;
  color: var(--rt-soft);
  font-family: var(--st-serif);
  font-size: 10px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}
.flyleaf-studio__runtime-story p { margin: 0 0 7px; }
.flyleaf-studio__runtime-story p:last-child { margin-bottom: 0; }
.flyleaf-studio__runtime-system {
  padding-top: 7px;
  border-top: 1px solid var(--rt-line);
  color: var(--rt-muted);
  font-family: var(--st-sans);
  font-size: 8px;
  line-height: 1.5;
}
.flyleaf-studio__runtime-input {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
  padding: 7px 8px;
  border: 1px solid var(--rt-line);
  border-radius: 8px;
  background: var(--rt-card);
  color: var(--rt-muted);
  font-size: 8.5px;
}
.flyleaf-studio__runtime-phone {
  align-self: center;
  width: 122px;
  height: 300px;
  padding: 4px;
  border: 2px solid color-mix(in srgb, var(--rt-gold) 35%, transparent);
  border-radius: 22px;
  background: #050b0e;
  box-shadow: 0 14px 28px rgba(0, 0, 0, .3);
}
.flyleaf-studio__runtime-preview[data-preview-theme="mist"] .flyleaf-studio__runtime-phone {
  background: #dce6eb;
  box-shadow: 0 12px 24px rgba(37, 67, 88, .18);
}
.flyleaf-studio__phone-screen {
  position: relative;
  height: 100%;
  overflow: hidden;
  padding: 17px 7px 7px;
  border-radius: 16px;
  background: var(--rt-panel);
}
.flyleaf-studio__phone-island {
  position: absolute;
  left: 50%;
  top: 5px;
  width: 34px;
  height: 8px;
  border-radius: 99px;
  background: #030708;
  transform: translateX(-50%);
}
.flyleaf-studio__phone-title {
  color: var(--rt-gold);
  font-size: 8px;
  font-weight: 700;
  letter-spacing: .07em;
  text-align: center;
}
.flyleaf-studio__phone-card {
  margin-top: 6px;
  padding: 6px;
  border: 1px solid var(--rt-line);
  border-radius: 7px;
  background: var(--rt-card);
  color: var(--rt-muted);
  font-size: 7.2px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.flyleaf-studio__phone-card b {
  display: block;
  margin-bottom: 2px;
  color: var(--rt-ink);
  font-size: 7.5px;
  font-weight: 650;
}
.flyleaf-studio__phone-card.is-warning { color: var(--rt-gold); }
.flyleaf-studio__phone-avatar {
  width: 100%;
  height: 44px;
  object-fit: cover;
  border-radius: 5px;
  margin-bottom: 3px;
  display: block;
}
.flyleaf-studio__phone-version {
  position: absolute;
  left: 7px;
  right: 7px;
  bottom: 7px;
  padding-top: 5px;
  border-top: 1px solid var(--rt-line);
  color: var(--rt-muted);
  font-size: 6.5px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.flyleaf-studio__preview-note {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 9px;
  padding: 8px 10px;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: rgba(255, 255, 255, .62);
}
.flyleaf-studio__preview-note p {
  margin: 0;
  color: var(--st-muted);
  font-size: 9px;
  line-height: 1.5;
}
.flyleaf-studio__preview-note b { color: var(--st-soft); }
.flyleaf-studio__preview-note-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex-shrink: 0;
}
.flyleaf-studio__release-list { display: grid; gap: 7px; }
.flyleaf-studio__release-item {
  padding: 9px 10px;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: rgba(255, 255, 255, .64);
}
.flyleaf-studio__release-item.is-active {
  border-color: rgba(40, 103, 168, .3);
  background: rgba(40, 103, 168, .055);
}
.flyleaf-studio__release-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.flyleaf-studio__release-head strong {
  font-family: var(--st-mono);
  font-size: 10.5px;
}
.flyleaf-studio__release-meta {
  margin-top: 4px;
  color: var(--st-muted);
  font-size: 8.8px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.flyleaf-studio__release-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 7px;
}
.flyleaf-studio__release-detail {
  margin-top: 9px;
  padding: 10px;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: rgba(255, 255, 255, .72);
}
.flyleaf-studio__release-detail h4 { margin: 0 0 6px; font-size: 10.5px; }
.flyleaf-studio__diff-list {
  display: grid;
  gap: 4px;
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
  color: var(--st-soft);
  font-size: 9px;
  line-height: 1.5;
}
.flyleaf-studio__diagnostics {
  display: grid;
  gap: 5px;
  margin: 7px 0 0;
  padding: 0;
  list-style: none;
}
.flyleaf-studio__diagnostic {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 6px 8px;
  border: 1px solid var(--st-line);
  border-radius: 7px;
  background: rgba(255, 255, 255, .58);
  color: var(--st-soft);
  font-size: 9px;
  line-height: 1.45;
}
.flyleaf-studio__diagnostic.is-error {
  border-color: rgba(180, 79, 86, .22);
  color: #8e353c;
  background: var(--st-danger-soft);
}
.flyleaf-studio__inspector {
  min-width: 0;
  min-height: 0;
  overflow: auto;
  padding: 18px 15px 14px;
  border-left: 1px solid var(--st-line);
  background: rgba(255, 255, 255, .56);
}
.flyleaf-studio__inspect-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 9px;
  margin-bottom: 10px;
}
.flyleaf-studio__inspect-head h2 {
  margin: 0;
  font-family: var(--st-serif);
  font-size: 17px;
  font-weight: 550;
}
.flyleaf-studio__inspect-head span { color: var(--st-muted); font-size: 9px; }
.flyleaf-studio__metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.flyleaf-studio__metric {
  padding: 8px 5px;
  border: 1px solid var(--st-line);
  border-radius: 9px;
  background: rgba(255, 255, 255, .7);
  text-align: center;
}
.flyleaf-studio__metric b {
  display: block;
  color: var(--st-blue-deep);
  font-size: 14px;
  line-height: 1.1;
}
.flyleaf-studio__metric span {
  display: block;
  margin-top: 2px;
  color: var(--st-muted);
  font-size: 8px;
}
.flyleaf-studio__ins-card {
  margin-top: 8px;
  padding: 10px 11px;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: rgba(255, 255, 255, .68);
}
.flyleaf-studio__ins-card h3 {
  margin: 0 0 6px;
  color: var(--st-soft);
  font-size: 10px;
  font-weight: 750;
  letter-spacing: .03em;
}
.flyleaf-studio__check-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0;
  color: var(--st-muted);
  font-size: 9px;
  line-height: 1.4;
}
.flyleaf-studio__check-row span:last-child {
  color: var(--st-teal);
  font-weight: 600;
  text-align: right;
}
.flyleaf-studio__check-row span.is-warning { color: var(--st-gold); }
.flyleaf-studio__check-row span.is-danger { color: var(--st-danger); }
.flyleaf-studio__warning {
  margin-top: 8px;
  padding: 8px 9px;
  border: 1px solid rgba(177, 130, 66, .22);
  border-radius: 9px;
  background: var(--st-gold-soft);
  color: #76572d;
  font-size: 9px;
  line-height: 1.55;
}
.flyleaf-studio__binding-card {
  margin-top: 8px;
  padding: 10px 11px;
  border: 1px solid rgba(40, 103, 168, .17);
  border-radius: 10px;
  background: var(--st-blue-soft);
}
.flyleaf-studio__binding-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.flyleaf-studio__binding-top span { color: var(--st-muted); font-size: 8.8px; }
.flyleaf-studio__binding-top strong {
  margin-left: auto;
  color: var(--st-blue-deep);
  font-family: var(--st-mono);
  font-size: 12px;
}
.flyleaf-studio__binding-card p {
  margin: 5px 0 0;
  color: var(--st-soft);
  font-size: 8.8px;
  line-height: 1.5;
}
.flyleaf-studio__binding-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.flyleaf-studio__actions {
  display: grid;
  gap: 6px;
  margin-top: 10px;
}
.flyleaf-studio__safe-note {
  margin: 6px 0 0;
  color: var(--st-muted);
  font-size: 8.2px;
  line-height: 1.5;
  text-align: center;
}
.flyleaf-studio__preview-status {
  padding: 11px;
  border: 1px solid rgba(36, 119, 104, .18);
  border-radius: 11px;
  background: linear-gradient(145deg, rgba(36, 119, 104, .11), rgba(255, 255, 255, .56));
}
.flyleaf-studio__preview-status h3 {
  margin: 0;
  color: var(--st-teal);
  font-size: 11px;
}
.flyleaf-studio__preview-status p {
  margin: 3px 0 0;
  color: var(--st-muted);
  font-size: 8.8px;
  line-height: 1.5;
}
.flyleaf-studio__status-list {
  display: grid;
  gap: 4px;
  margin-top: 8px;
}
.flyleaf-studio__status-list span {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--st-soft);
  font-size: 9px;
}
.flyleaf-studio__status-list span::before {
  content: "✓";
  width: 14px;
  height: 14px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--st-teal);
  background: rgba(36, 119, 104, .1);
  font-size: 8px;
  font-weight: 700;
}
.flyleaf-studio__slot-check {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0;
  border-bottom: 1px solid rgba(27, 58, 82, .06);
  color: var(--st-muted);
  font-size: 9px;
  line-height: 1.4;
}
.flyleaf-studio__slot-check:last-child { border-bottom: 0; }
.flyleaf-studio__slot-check b { color: var(--st-soft); font-weight: 600; }
.flyleaf-studio__slot-check span { text-align: right; font-weight: 600; }
.flyleaf-studio__slot-check span.is-ok { color: var(--st-teal); }
.flyleaf-studio__slot-check span.is-warning { color: var(--st-gold); }
.flyleaf-studio__slot-check span.is-danger { color: var(--st-danger); }
.flyleaf-studio__loading {
  display: grid;
  place-items: center;
  min-height: 50vh;
  padding: 30px;
  color: var(--st-muted);
  font-size: 12px;
  text-align: center;
}
.flyleaf-studio__loading strong { display: block; margin-bottom: 5px; color: var(--st-ink); font-size: 15px; }
.flyleaf-studio__empty {
  padding: 22px;
  border: 1px dashed var(--st-line-strong);
  border-radius: 12px;
  color: var(--st-muted);
  background: rgba(255, 255, 255, .45);
  font-size: 10.5px;
  line-height: 1.65;
  text-align: center;
}
.flyleaf-studio__empty strong { display: block; margin-bottom: 4px; color: var(--st-ink); font-size: 12px; }
.flyleaf-studio__empty .flyleaf-studio__btn { margin-top: 10px; }
.flyleaf-studio__backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: 18px;
  background: rgba(14, 27, 38, .42);
  backdrop-filter: blur(4px);
}
.flyleaf-studio__confirm {
  width: min(420px, 100%);
  padding: 16px;
  border: 1px solid var(--st-line-strong);
  border-radius: 13px;
  background: var(--st-paper);
  color: var(--st-ink);
  box-shadow: 0 24px 70px rgba(12, 29, 43, .28);
}
.flyleaf-studio__confirm h3 { margin: 0 0 6px; font-family: var(--st-serif); font-size: 18px; font-weight: 550; }
.flyleaf-studio__confirm p { margin: 0; color: var(--st-soft); font-size: 10.5px; line-height: 1.65; }
.flyleaf-studio__confirm-actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 13px;
}
.flyleaf-studio__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 0 22px;
  border-top: 1px solid var(--st-line);
  background: rgba(255, 255, 255, .5);
  color: var(--st-muted);
  font-size: 8.5px;
  letter-spacing: .02em;
}
.flyleaf-studio__sr-only {
  position: absolute!important;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (max-width: 1240px) {
  .flyleaf-studio__shell { grid-template-columns: 214px minmax(0, 1fr) 302px; }
  .flyleaf-studio__workspace { padding: 18px 20px 14px; }
  .flyleaf-studio__field-row { grid-template-columns: minmax(126px, 1.05fr) minmax(96px, .8fr) minmax(84px, .72fr) 98px; }
  .flyleaf-studio__preview-body { grid-template-columns: 38px minmax(0, 1fr) 112px; }
  .flyleaf-studio__runtime-phone { width: 108px; height: 278px; }
}
@media (max-width: 1100px) {
  .flyleaf-studio { height: auto; min-height: 100vh; overflow: visible; }
  .flyleaf-studio__app { height: auto; min-height: 100vh; grid-template-rows: auto auto auto; }
  .flyleaf-studio__topbar { min-height: 64px; flex-wrap: wrap; padding: 10px 16px; }
  .flyleaf-studio__context { display: none; }
  .flyleaf-studio__shell { grid-template-columns: 204px minmax(0, 1fr); }
  .flyleaf-studio__inspector {
    grid-column: 1 / -1;
    border-left: 0;
    border-top: 1px solid var(--st-line);
  }
  .flyleaf-studio__rail { overflow: visible; }
  .flyleaf-studio__workspace { overflow: visible; }
  .flyleaf-studio__guide { margin-top: 14px; }
}
@media (max-width: 760px) {
  .flyleaf-studio__brand p { max-width: 180px; }
  .flyleaf-studio__status-pill { display: none; }
  .flyleaf-studio__top-actions { width: 100%; flex-wrap: wrap; }
  .flyleaf-studio__shell { display: block; }
  .flyleaf-studio__rail {
    border-right: 0;
    border-bottom: 1px solid var(--st-line);
    padding: 11px 14px;
  }
  .flyleaf-studio__rail-label, .flyleaf-studio__divider, .flyleaf-studio__card-brief, .flyleaf-studio__guide { display: none; }
  .flyleaf-studio__rail-steps { display: flex; flex-wrap: wrap; gap: 5px; }
  .flyleaf-studio__step {
    width: auto;
    margin: 0;
    padding: 8px 9px 8px 35px;
    font-size: 10px;
  }
  .flyleaf-studio__step small { display: none; }
  .flyleaf-studio__step-num { top: 7px; left: 8px; }
  .flyleaf-studio__workspace { padding: 16px 13px; }
  .flyleaf-studio__view-head h2 { font-size: 23px; }
  .flyleaf-studio__target-panel,
  .flyleaf-studio__panel-head,
  .flyleaf-studio__defaults-panel,
  .flyleaf-studio__preview-note { flex-wrap: wrap; }
  .flyleaf-studio__form-grid { grid-template-columns: 1fr; }
  .flyleaf-studio__field-row { display: block; padding: 8px 10px; }
  .flyleaf-studio__field-row.is-header { display: none; }
  .flyleaf-studio__field-row > * { display: block; margin-top: 2px; }
  .flyleaf-studio__field-row > :first-child { margin-top: 0; }
  .flyleaf-studio__appearance-strip { grid-template-columns: 1fr; }
  .flyleaf-studio__preview-body { grid-template-columns: 32px minmax(0, 1fr); min-height: 360px; }
  .flyleaf-studio__runtime-phone { display: none; }
  .flyleaf-studio__preview-bar { align-items: flex-start; flex-wrap: wrap; }
  .flyleaf-studio__footer { height: auto; min-height: 28px; padding: 7px 14px; flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) {
  .flyleaf-studio * { transition-duration: .01ms !important; scroll-behavior: auto !important; }
}
`;

function studioError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

function studioPublicError(error, fallbackCode = "PROGRAM_STUDIO_UI_FAILED") {
  return {
    code: typeof error?.code === "string" ? error.code : fallbackCode,
    message: String(error?.message || error || "Studio 操作失败"),
  };
}

function studioPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function studioLines(value) {
  return String(value ?? "")
    .split(/\r?\n/u)
    .map(line => line.trim())
    .filter(Boolean);
}

function studioLinesFrom(value, fallback) {
  if (typeof value === "string") return studioLines(value);
  if (Array.isArray(value)) {
    return value.map(item => String(item ?? "").trim()).filter(Boolean);
  }
  return Array.isArray(fallback) ? fallback.map(item => String(item ?? "")) : [];
}

export function studioDraftFromModel(model) {
  const body = model?.model ?? {};
  const template = studioPlainObject(body.defaultTemplate)
    ? body.defaultTemplate
    : {
        protagonist: body.protagonist,
        scene: body.scene,
        cast: body.cast,
        relationships: body.relationships,
      };
  return {
    displayName: template?.protagonist?.displayName ?? "",
    identity: template?.protagonist?.identity ?? "",
    location: template?.scene?.location ?? "",
    time: template?.scene?.time ?? "",
    situation: template?.scene?.situation ?? "",
    cast: Array.isArray(template?.cast) ? template.cast.join("\n") : "",
    relationships: Array.isArray(template?.relationships)
      ? template.relationships
          .map(item => item.person + " | " + item.relation)
          .join("\n")
      : "",
    presentationTheme: body?.presentation?.themeId ?? "inherit",
    presentationBackground: body?.presentation?.background?.kind ?? "none",
    portraitNames: Array.isArray(body?.presentation?.portraits)
      ? body.presentation.portraits
          .map(item => item.characterName)
          .join("\n")
      : "",
    allowedActions: Array.isArray(body.allowedActions)
      ? body.allowedActions.join("\n")
      : "",
    minimumRules: Array.isArray(body.minimumRules)
      ? body.minimumRules.join("\n")
      : "",
    limitations: Array.isArray(body.limitations)
      ? body.limitations.join("\n")
      : "",
    requiredConfirmations: Array.isArray(body.requiredConfirmations)
      ? body.requiredConfirmations.join("\n")
      : "",
  };
}

export function studioBodyFromDraft(model, draft) {
  const relationships = studioLines(draft?.relationships)
    .map(line => {
      const parts = line.split(/\s*[|｜]\s*/u);
      if (parts.length < 2) return null;
      const person = parts[0].trim();
      const relation = parts.slice(1).join(" | ").trim();
      return person && relation ? { person, relation } : null;
    })
    .filter(Boolean);
  const protagonist = {
    displayName: String(draft?.displayName ?? "").trim(),
    identity: String(draft?.identity ?? "").trim(),
  };
  const scene = {
    location: String(draft?.location ?? "").trim(),
    time: String(draft?.time ?? "").trim(),
    situation: String(draft?.situation ?? "").trim(),
  };
  const cast = studioLines(draft?.cast);
  const portraitNames = studioLines(draft?.portraitNames).slice(0, 8);
  const presentation = {
    schemaVersion: 1,
    themeId: ["inherit", "deep", "mist"].includes(draft?.presentationTheme)
      ? draft.presentationTheme
      : "inherit",
    background: {
      kind: ["none", "card-cover"].includes(draft?.presentationBackground)
        ? draft.presentationBackground
        : "none",
    },
    portraits: portraitNames.map((characterName, index) => ({
      slotId: "portrait-" + (index + 1),
      characterName,
      source: "cast-asset",
    })),
  };
  const hasTemplate = Boolean(
    protagonist.displayName
      || protagonist.identity
      || scene.location
      || scene.time
      || scene.situation
      || cast.length
      || relationships.length,
  );
  return {
    ...(hasTemplate
      ? {
          defaultTemplate: {
            protagonist,
            scene,
            ...(cast.length ? { cast } : {}),
            ...(relationships.length ? { relationships } : {}),
          },
        }
      : {}),
    presentation,
    stateVariables: Array.isArray(model?.model?.stateVariables)
      ? model.model.stateVariables
      : [],
    allowedActions: studioLinesFrom(
      draft?.allowedActions,
      model?.model?.allowedActions,
    ),
    minimumRules: studioLinesFrom(
      draft?.minimumRules,
      model?.model?.minimumRules,
    ),
    limitations: studioLinesFrom(
      draft?.limitations,
      model?.model?.limitations,
    ),
    requiredConfirmations: studioLinesFrom(
      draft?.requiredConfirmations,
      model?.model?.requiredConfirmations,
    ),
  };
}

export function studioDraftDirty(model, draft) {
  if (!model || !draft) return false;
  try {
    return JSON.stringify(studioBodyFromDraft(model, draft))
      !== JSON.stringify(studioBodyFromDraft(model, studioDraftFromModel(model)));
  } catch {
    return true;
  }
}

function studioSafeAssetUrl(value) {
  return typeof value === "string"
    && value.length <= 2000
    && /^\/api\/dsh-tavern\/[A-Za-z0-9._~!$&'()*+,;=:@%/?#-]+$/u.test(value)
    && !value.includes("..")
    && !value.includes("\\")
    ? value
    : null;
}

function studioShortDigest(value) {
  if (typeof value !== "string" || !value) return "—";
  return value.length > 26 ? value.slice(0, 23) + "…" : value;
}

function studioCardName(card, data, cardId) {
  return data?.record?.cardName
    || card?.name
    || card?.fileName
    || data?.record?.model?.cardRef?.cardId
    || cardId;
}

function studioSafeFilenamePart(value) {
  const normalized = String(value ?? "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
  return normalized || "config";
}

function studioConfigFilename(cardName, revision, releaseVersion = null) {
  return "flyleaf-program-config-"
    + studioSafeFilenamePart(cardName)
    + "-r" + (revision ?? "draft")
    + (releaseVersion ? "-" + studioSafeFilenamePart(releaseVersion) : "")
    + ".json";
}

function studioTextBytes(value) {
  const text = String(value ?? "");
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text).length;
  }
  return text.length * 3;
}

async function studioReadFileText(file) {
  if (typeof file?.text === "function") {
    return String(await file.text());
  }
  if (typeof FileReader !== "undefined") {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(
        reader.error || new Error("无法读取所选配置文件"),
      );
      reader.readAsText(file);
    });
  }
  throw studioError(
    "PROGRAM_STUDIO_CONFIG_READ_UNAVAILABLE",
    "当前客户端无法读取本地配置文件",
  );
}

function studioDownloadConfig(filename, config) {
  if (typeof document === "undefined"
    || typeof Blob === "undefined"
    || typeof URL === "undefined"
    || typeof URL.createObjectURL !== "function") {
    return false;
  }
  const blob = new Blob(
    [JSON.stringify(config, null, 2) + "\n"],
    { type: "application/json" },
  );
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  if (document.body?.appendChild) {
    document.body.appendChild(anchor);
    anchor.click();
    if (typeof anchor.remove === "function") anchor.remove();
  } else {
    anchor.click();
  }
  if (typeof URL.revokeObjectURL === "function") {
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }, 0);
  }
  return true;
}

export function installStudioStyles() {
  if (typeof document === "undefined") return () => {};
  const existing = document.getElementById?.(STUDIO_STYLE_ID);
  if (existing) return () => {};
  const style = document.createElement("style");
  style.id = STUDIO_STYLE_ID;
  style.textContent = STUDIO_STYLES;
  (document.head || document.documentElement).appendChild(style);
  return () => style.remove();
}

function studioEnabledModules(model) {
  if (!model?.model) return [];
  const enabled = new Set(
    (model.model.modules ?? [])
      .filter(module => module.enabled === true)
      .map(module => module.moduleId),
  );
  return enabled;
}

export function studioModuleSummaries(model) {
  const body = model?.model ?? {};
  const target = body.targetCapability ?? null;
  const enabled = studioEnabledModules(model);
  if (target) {
    return target.modules.map(module => ({
      moduleId: module.moduleId,
      moduleVersion: module.moduleVersion,
      required: module.required === true,
      targetKind: module.targetKind,
      enabled: enabled.has(module.moduleId),
      fields: module.fields,
      readbackFields: new Set(module.readbackFields),
    }));
  }
  const variables = Array.isArray(body.stateVariables)
    ? body.stateVariables
    : [];
  return (body.modules ?? []).map(module => ({
    moduleId: module.moduleId,
    moduleVersion: module.moduleVersion,
    required: module.moduleId === "scene-core",
    targetKind: module.moduleId === "scene-core" ? "core" : "extension",
    enabled: module.enabled === true,
    fields: variables.map(variable => ({
      path: variable.path,
      type: variable.type,
      required: variable.required,
    })),
    readbackFields: new Set(
      variables
        .filter(variable => variable.path.startsWith("scene.")
          && variable.path !== "scene.lastAction")
        .map(variable => variable.path),
    ),
  }));
}

function studioReadbackCount(model) {
  return studioModuleSummaries(model)
    .filter(module => module.enabled)
    .reduce((count, module) => count + module.fields.filter(field =>
      module.readbackFields.has(field.path)).length, 0);
}

export function studioFieldConstraints(field) {
  const parts = [];
  if (Array.isArray(field.enum) && field.enum.length) {
    parts.push("可选值 " + field.enum.join(" / "));
  }
  if (field.minLength !== undefined || field.maxLength !== undefined) {
    parts.push(
      (field.minLength ?? 0)
      + "–"
      + (field.maxLength ?? "∞")
      + " 字符",
    );
  }
  if (field.minimum !== undefined || field.maximum !== undefined) {
    parts.push(
      (field.minimum ?? "-∞")
      + "–"
      + (field.maximum ?? "∞"),
    );
  }
  if (field.maxItems !== undefined) {
    parts.push("最多 " + field.maxItems + " 项");
  }
  return parts.length ? parts.join(" · ") : "无额外约束";
}

function studioReleaseModel(detail) {
  if (!detail?.release || !detail?.artifacts) return null;
  const artifact = detail.release.payload?.artifacts?.find(item =>
    item.kind === "model");
  if (!artifact) return null;
  return detail.artifacts[artifact.storageKey] ?? null;
}

export function studioCompareModels(currentModel, releaseModel) {
  if (!releaseModel) return ["Release 中没有可读取的模型 artifact。"];
  if (!currentModel) return ["当前 Studio 没有活动模型，只展示该 Release 的保存结果。"];
  const changes = [];
  if (currentModel.modelDigest === releaseModel.modelDigest) {
    return ["与当前模型摘要完全一致。"];
  }
  if (currentModel.model.targetCapability?.adapterId
    !== releaseModel.model.targetCapability?.adapterId) {
    changes.push(
      "目标能力："
      + (releaseModel.model.targetCapability?.adapterId ?? "scene-core")
      + " → "
      + (currentModel.model.targetCapability?.adapterId ?? "scene-core"),
    );
  }
  const currentModules = new Map((currentModel.model.modules ?? []).map(module => [
    module.moduleId,
    module.enabled === true,
  ]));
  const releaseModules = new Map((releaseModel.model.modules ?? []).map(module => [
    module.moduleId,
    module.enabled === true,
  ]));
  for (const [moduleId, enabled] of currentModules) {
    if (!releaseModules.has(moduleId)) {
      changes.push("当前模型新增模块：" + moduleId);
    } else if (releaseModules.get(moduleId) !== enabled) {
      changes.push(
        "模块 " + moduleId + "："
        + (releaseModules.get(moduleId) ? "启用" : "停用")
        + " → "
        + (enabled ? "启用" : "停用"),
      );
    }
  }
  for (const moduleId of releaseModules.keys()) {
    if (!currentModules.has(moduleId)) {
      changes.push("当前模型移除模块：" + moduleId);
    }
  }
  const currentVars = new Set(
    (currentModel.model.stateVariables ?? []).map(variable => variable.path),
  );
  const releaseVars = new Set(
    (releaseModel.model.stateVariables ?? []).map(variable => variable.path),
  );
  const added = [...currentVars].filter(path => !releaseVars.has(path));
  const removed = [...releaseVars].filter(path => !currentVars.has(path));
  if (added.length) changes.push("新增字段：" + added.slice(0, 4).join("、"));
  if (removed.length) changes.push("移除字段：" + removed.slice(0, 4).join("、"));
  if (!changes.length) {
    changes.push("字段路径和模块数量一致；差异来自模型内容或 Digest。");
  }
  changes.push(
    "模型摘要：" + studioShortDigest(releaseModel.modelDigest)
    + " → " + studioShortDigest(currentModel.modelDigest),
  );
  return changes;
}

export function openProgramStudioWorkspace({
  tavernUi,
  React,
  pluginName,
  cardId,
  gameId = null,
  cards = [],
  onClose,
} = {}) {
  if (!tavernUi || typeof tavernUi.callHost !== "function") {
    throw new TypeError("Program Studio requires tavernUi.callHost");
  }
  if (typeof tavernUi.openOverlay !== "function") {
    throw studioError(
      "PROGRAM_STUDIO_OVERLAY_UNAVAILABLE",
      "当前酒馆版本不支持独立 Studio 工作区",
    );
  }
  if (!React
    || typeof React.createElement !== "function"
    || typeof React.useState !== "function"
    || typeof React.useEffect !== "function") {
    throw new TypeError("Program Studio requires the DSH-provided React runtime");
  }
  if (typeof pluginName !== "string" || !pluginName) {
    throw new TypeError("Program Studio requires the package name");
  }
  if (typeof cardId !== "string" || !cardId.trim()) {
    throw studioError(
      "PROGRAM_STUDIO_CARD_ID_INVALID",
      "Studio 需要非空 cardId",
    );
  }
  if (onClose !== undefined && typeof onClose !== "function") {
    throw new TypeError("Program Studio onClose must be a function");
  }
  let active = true;
  let overlay = null;
  const targetGameId = typeof gameId === "string" && gameId.trim()
    ? gameId.trim()
    : null;
  const closeFallback = () => {
    if (!active) return;
    if (overlay && typeof overlay.close === "function") {
      overlay.close();
      return;
    }
    active = false;
    if (typeof onClose === "function") onClose();
  };
  try {
    overlay = tavernUi.openOverlay({
      ...(targetGameId ? { gameId: targetGameId } : {}),
      dismissible: false,
      render: ({ gameId: renderedGameId, close } = {}) => {
        if (!active) return null;
        const closeNow = () => {
          if (typeof close === "function") close();
          else closeFallback();
        };
        return React.createElement(ProgramStudioWorkspace, {
          tavernUi,
          React,
          pluginName,
          cardId,
          gameId: renderedGameId || targetGameId,
          cards: Array.isArray(cards) ? cards : [],
          close: closeNow,
        });
      },
      onClose: () => {
        if (!active) return;
        active = false;
        if (typeof onClose === "function") onClose();
      },
    });
  } catch (error) {
    active = false;
    throw error;
  }
  return {
    get active() { return active; },
    close() { closeFallback(); },
  };
}

export function ProgramStudioWorkspace({
  tavernUi,
  React,
  pluginName,
  cardId,
  gameId = null,
  cards = [],
  close,
} = {}) {
  const h = React.createElement;
  const handlerName = pluginName + "/studio";
  const [modelState, setModelState] = React.useState({
    loading: true,
    busy: false,
    data: null,
    error: null,
    notice: "",
  });
  const [step, setStep] = React.useState(1);
  const [draft, setDraft] = React.useState(null);
  const [targets, setTargets] = React.useState({
    loading: false,
    data: null,
    error: null,
  });
  const [targetChoice, setTargetChoice] = React.useState(null);
  const [previewReleaseId, setPreviewReleaseId] = React.useState(null);
  const [previewState, setPreviewState] = React.useState({
    loading: false,
    data: null,
    error: null,
  });
  const [releaseState, setReleaseState] = React.useState({
    loading: false,
    releaseId: null,
    detail: null,
    error: null,
  });
  const [configState, setConfigState] = React.useState({
    loading: false,
    preview: null,
    config: null,
    error: null,
  });
  const [confirmState, setConfirmState] = React.useState(null);

  const data = modelState.data;
  const record = data?.record ?? null;
  const model = record?.model ?? null;
  const card = (Array.isArray(cards) ? cards : []).find(item =>
    item?.cardId === cardId) ?? null;
  const cardName = studioCardName(card, data, cardId);
  const revision = record?.revision ?? 0;
  const dirty = studioDraftDirty(model, draft);
  const busy = modelState.busy === true || configState.loading === true;
  const latestBuild = record?.latestBuild ?? null;
  const binding = record?.binding ?? null;
  const releases = Array.isArray(record?.releases) ? record.releases : [];
  const diagnostics = Array.isArray(data?.diagnostics) ? data.diagnostics : [];
  const modules = studioModuleSummaries(model);
  const enabledModules = modules.filter(module => module.enabled);
  const readbackTotal = studioReadbackCount(model);
  const currentTarget = model?.model?.targetCapability ?? null;
  const targetsData = targets.data;
  const candidates = Array.isArray(targetsData?.candidates)
    ? targetsData.candidates
    : [];
  const selectedCandidate = targetChoice
    ? candidates.find(candidate => candidate.adapterId === targetChoice.adapterId) ?? null
    : null;
  const currentTargetStale = Boolean(
    currentTarget && targetsData?.selectedTarget?.status === "stale",
  );
  const selectedReleaseDetail = releaseState.detail ?? null;
  const selectedReleaseModel = studioReleaseModel(selectedReleaseDetail);
  const diffLines = selectedReleaseDetail
    ? studioCompareModels(model, selectedReleaseModel)
    : [];
  const stepInfo = STUDIO_STEPS[step - 1] ?? STUDIO_STEPS[0];

  function setDraftField(key) {
    return event => {
      const value = event?.target?.value ?? "";
      setDraft(previous => ({
        ...(previous ?? studioDraftFromModel(model)),
        [key]: value,
      }));
    };
  }

  function reportUiError(message, code = "PROGRAM_STUDIO_UI_VALIDATION") {
    setModelState(previous => ({
      ...previous,
      error: { code, message },
      notice: "",
    }));
  }

  async function loadStudio() {
    setModelState(previous => ({
      ...previous,
      loading: previous.data === null,
      busy: true,
      error: null,
      notice: "",
    }));
    try {
      const next = await tavernUi.callHost(handlerName, {
        op: "read",
        cardId,
      });
      setModelState({
        loading: false,
        busy: false,
        data: next,
        error: null,
        notice: "",
      });
      setDraft(next?.record?.model
        ? studioDraftFromModel(next.record.model)
        : null);
      setConfigState({
        loading: false,
        preview: null,
        config: null,
        error: null,
      });
      setTargets({ loading: false, data: null, error: null });
      setTargetChoice(null);
      setPreviewReleaseId(null);
      setPreviewState({ loading: false, data: null, error: null });
      setReleaseState({
        loading: false,
        releaseId: null,
        detail: null,
        error: null,
      });
    } catch (error) {
      setModelState(previous => ({
        ...previous,
        loading: false,
        busy: false,
        error: studioPublicError(error, "读取 Studio 失败"),
      }));
    }
  }

  async function performStudioOperation(
    operation,
    payload = {},
    options = {},
  ) {
    setModelState(previous => ({
      ...previous,
      busy: true,
      error: null,
      notice: "",
    }));
    try {
      const response = await tavernUi.callHost(handlerName, {
        op: operation,
        cardId,
        ...payload,
      });
      const nextData = response?.studio ?? response;
      setModelState(previous => ({
        ...previous,
        busy: false,
        data: nextData?.record ? nextData : previous.data,
        error: null,
        notice: options.notice ?? "",
      }));
      if (options.resetDraft === true) {
        setDraft(nextData?.record?.model
          ? studioDraftFromModel(nextData.record.model)
          : null);
      }
      setConfigState({
        loading: false,
        preview: null,
        config: null,
        error: null,
      });
      return nextData;
    } catch (error) {
      setModelState(previous => ({
        ...previous,
        busy: false,
        error: studioPublicError(error, "Studio 操作失败"),
      }));
      return null;
    }
  }

  function clearConfigImport() {
    setConfigState({
      loading: false,
      preview: null,
      config: null,
      error: null,
    });
  }

  async function exportStudioConfig(releaseId = null) {
    if (busy) return null;
    if (releaseId === null && dirty) {
      reportUiError(
        "请先保存当前草稿，再导出当前配置。",
        "PROGRAM_STUDIO_CONFIG_DIRTY",
      );
      return null;
    }
    setModelState(previous => ({
      ...previous,
      busy: true,
      error: null,
      notice: "",
    }));
    try {
      const payload = { op: "export-config", cardId };
      if (releaseId) payload.releaseId = releaseId;
      const config = await tavernUi.callHost(handlerName, payload);
      if (!studioPlainObject(config)) {
        throw studioError(
          "PROGRAM_STUDIO_CONFIG_INVALID",
          "Studio 返回的配置不是有效对象",
        );
      }
      const release = releaseId
        ? releases.find(item => item.releaseId === releaseId) ?? null
        : null;
      const filename = studioConfigFilename(
        cardName,
        revision,
        release?.releaseVersion ?? null,
      );
      const downloaded = studioDownloadConfig(filename, config);
      setModelState(previous => ({
        ...previous,
        busy: false,
        error: null,
        notice: downloaded
          ? "已导出扉页配置；不包含卡片、世界书正文、Release 或运行状态"
          : "配置已通过服务端校验，但当前环境不支持自动下载",
      }));
      return config;
    } catch (error) {
      setModelState(previous => ({
        ...previous,
        busy: false,
        error: studioPublicError(error, "导出配置失败"),
        notice: "",
      }));
      return null;
    }
  }

  function openImportFilePicker() {
    if (busy || modelState.loading) return;
    const input = typeof document !== "undefined"
      ? document.getElementById("flyleaf-studio-import-file")
      : null;
    if (input && typeof input.click === "function") {
      input.value = "";
      input.click();
      return;
    }
    setConfigState({
      loading: false,
      preview: null,
      config: null,
      error: {
        code: "PROGRAM_STUDIO_CONFIG_READ_UNAVAILABLE",
        message: "当前环境无法打开配置文件选择器。",
      },
    });
  }

  async function handleConfigFileChange(event) {
    const file = event?.target?.files?.[0] ?? null;
    if (event?.target) {
      try {
        event.target.value = "";
      } catch {}
    }
    if (!file || busy) return;
    if (Number.isSafeInteger(file.size)
      && file.size > STUDIO_CONFIG_MAX_BYTES) {
      setConfigState({
        loading: false,
        preview: null,
        config: null,
        error: {
          code: "PROGRAM_STUDIO_CONFIG_TOO_LARGE",
          message: "配置文件超过 256 KiB 上限。",
        },
      });
      return;
    }
    setConfigState({
      loading: true,
      preview: null,
      config: null,
      error: null,
    });
    try {
      const text = await studioReadFileText(file);
      if (studioTextBytes(text) > STUDIO_CONFIG_MAX_BYTES) {
        throw studioError(
          "PROGRAM_STUDIO_CONFIG_TOO_LARGE",
          "配置文件超过 256 KiB 上限。",
        );
      }
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (cause) {
        throw studioError(
          "PROGRAM_STUDIO_CONFIG_INVALID",
          "所选文件不是有效的 JSON 配置。",
          cause,
        );
      }
      const preview = await tavernUi.callHost(handlerName, {
        op: "preview-config-import",
        cardId,
        config: parsed,
      });
      setConfigState({
        loading: false,
        preview,
        config: parsed,
        error: null,
      });
    } catch (error) {
      setConfigState({
        loading: false,
        preview: null,
        config: null,
        error: studioPublicError(error, "导入配置校验失败"),
      });
    }
  }

  async function applyImportedConfig(config) {
    if (!config || busy) return null;
    setConfigState(previous => ({
      ...previous,
      loading: true,
      error: null,
    }));
    setModelState(previous => ({
      ...previous,
      busy: true,
      error: null,
      notice: "",
    }));
    try {
      const response = await tavernUi.callHost(handlerName, {
        op: "apply-config-import",
        cardId,
        expectedRevision: revision,
        config,
      });
      const nextData = response?.studio ?? response;
      if (!nextData?.record) {
        throw studioError(
          "PROGRAM_STUDIO_CONFIG_RESPONSE_INVALID",
          "Studio 没有返回保存后的模型记录。",
        );
      }
      setModelState({
        loading: false,
        busy: false,
        data: nextData,
        error: null,
        notice: "已保存为新的可编辑草稿；未创建宿主对局，也未改动旧 Release 或 Session",
      });
      setDraft(nextData?.record?.model
        ? studioDraftFromModel(nextData.record.model)
        : null);
      clearConfigImport();
      setTargets({ loading: false, data: null, error: null });
      setTargetChoice(null);
      setPreviewReleaseId(null);
      setPreviewState({ loading: false, data: null, error: null });
      setReleaseState({
        loading: false,
        releaseId: null,
        detail: null,
        error: null,
      });
      setStep(2);
      return nextData;
    } catch (error) {
      setModelState(previous => ({
        ...previous,
        busy: false,
      }));
      setConfigState(previous => ({
        ...previous,
        loading: false,
        error: studioPublicError(error, "保存导入草稿失败"),
      }));
      return null;
    }
  }

  function requestSaveImportedConfig() {
    if (!configState.config || busy) return;
    if (dirty) {
      requestConfirm("apply-import", {
        config: configState.config,
      }, {
        title: "覆盖当前未保存修改？",
        message: "保存导入配置会替换编辑器中的草稿并生成新的 Program Model revision；"
          + "旧 Release 引用、Binding 指向和已有 Session 不会被改写。",
        confirmLabel: "保存为新草稿",
        danger: true,
      });
      return;
    }
    void applyImportedConfig(configState.config);
  }

  async function saveDraft() {
    if (!model || !draft) {
      reportUiError(
        "请先在“卡片与来源”中生成 Program Model。",
        "PROGRAM_STUDIO_MODEL_REQUIRED",
      );
      return false;
    }
    if (busy) return false;
    const body = studioBodyFromDraft(model, draft);
    const result = await performStudioOperation("save", {
      expectedRevision: revision,
      body,
    }, {
      resetDraft: true,
      notice: "草稿已保存",
    });
    return result !== null;
  }

  async function generateModel() {
    if (busy) return null;
    const result = await performStudioOperation("generate", {
      expectedRevision: revision,
    }, {
      resetDraft: true,
      notice: "Program Model 已生成",
    });
    if (result) {
      setTargets({ loading: false, data: null, error: null });
      setTargetChoice(null);
      setPreviewReleaseId(null);
      setStep(2);
    }
    return result;
  }

  async function loadTargets() {
    setTargets(previous => ({ ...previous, loading: true, error: null }));
    try {
      const result = await tavernUi.callHost(handlerName, {
        op: "read-targets",
        cardId,
      });
      setTargets({ loading: false, data: result, error: null });
    } catch (error) {
      setTargets({
        loading: false,
        data: null,
        error: studioPublicError(error, "读取目标能力失败"),
      });
    }
  }

  async function applyTarget(adapterId, enabledModuleIds) {
    if (busy) return null;
    if (dirty) {
      reportUiError("请先保存当前草稿，再切换目标能力。");
      return null;
    }
    const payload = {
      expectedRevision: revision,
      adapterId,
    };
    if (adapterId !== null) {
      payload.enabledModuleIds = Array.isArray(enabledModuleIds)
        ? enabledModuleIds
        : [];
    }
    const result = await performStudioOperation("select-target", payload, {
      resetDraft: true,
      notice: adapterId === null
        ? "已切回 scene-core 参考模型"
        : "目标能力已应用",
    });
    if (result) {
      setTargets({ loading: false, data: null, error: null });
      setTargetChoice(null);
    }
    return result;
  }

  async function loadPreview(releaseId = previewReleaseId) {
    setPreviewState({ loading: true, data: null, error: null });
    try {
      const payload = { op: "preview", cardId };
      if (releaseId) payload.releaseId = releaseId;
      if (typeof gameId === "string" && gameId.trim()) payload.gameId = gameId.trim();
      const result = await tavernUi.callHost(handlerName, payload);
      setPreviewState({ loading: false, data: result, error: null });
    } catch (error) {
      setPreviewState({
        loading: false,
        data: null,
        error: studioPublicError(error, "试读读取失败"),
      });
    }
  }

  async function loadReleaseDetail(releaseId) {
    setReleaseState({
      loading: true,
      releaseId,
      detail: null,
      error: null,
    });
    try {
      const detail = await tavernUi.callHost(handlerName, {
        op: "read-release",
        cardId,
        releaseId,
      });
      setReleaseState({
        loading: false,
        releaseId,
        detail,
        error: null,
      });
    } catch (error) {
      setReleaseState({
        loading: false,
        releaseId,
        detail: null,
        error: studioPublicError(error, "读取 Release 详情失败"),
      });
    }
  }

  async function buildCurrentModel() {
    if (busy) return null;
    if (dirty) {
      reportUiError("请先保存草稿，再构建当前模型。");
      return null;
    }
    const result = await performStudioOperation("build", {
      expectedRevision: revision,
    });
    if (result) {
      const status = result.build?.status
        ?? result.record?.latestBuild?.status
        ?? "failed";
      setModelState(previous => ({
        ...previous,
        notice: status === "succeeded"
          ? "构建通过"
          : "构建失败，请查看诊断",
      }));
    }
    return result;
  }

  async function publishCurrentBuild() {
    if (busy) return null;
    if (dirty) {
      reportUiError("请先保存草稿，再发布 Release。");
      return null;
    }
    if (!latestBuild
      || latestBuild.status !== "succeeded"
      || latestBuild.modelRef?.modelDigest !== model?.modelDigest) {
      reportUiError("当前没有与已保存模型匹配的成功 Build。");
      return null;
    }
    const result = await performStudioOperation("publish", {
      expectedRevision: revision,
      buildId: latestBuild.buildId,
    }, {
      notice: "已发布新的不可变 Release",
    });
    if (result?.release?.releaseVersion) {
      setModelState(previous => ({
        ...previous,
        notice: "已发布 Release " + result.release.releaseVersion,
      }));
    }
    return result;
  }

  async function selectReleaseBinding(releaseId) {
    if (busy) return null;
    return performStudioOperation("select-binding", {
      expectedRevision: revision,
      releaseId,
    }, {
      notice: "已设为下一局默认 Release；现有 Session 不受影响",
    });
  }

  function requestConfirm(kind, payload, copy) {
    setConfirmState({
      kind,
      ...(payload ?? {}),
      ...copy,
    });
  }

  function requestClose() {
    if (dirty) {
      requestConfirm("close", {}, {
        title: "关闭 Studio？",
        message: "当前有未保存的修改。关闭后，本次未保存内容不会保留。",
        confirmLabel: "放弃修改并关闭",
        danger: true,
      });
      return;
    }
    if (typeof close === "function") close();
  }

  async function confirmExecute() {
    const action = confirmState;
    if (!action) return;
    setConfirmState(null);
    if (action.kind === "close") {
      if (typeof close === "function") close();
      return;
    }
    if (action.kind === "apply-import") {
      await applyImportedConfig(action.config);
      return;
    }
    if (action.kind === "regenerate") {
      await generateModel();
      return;
    }
    if (action.kind === "reset-scene") {
      await applyTarget(null, []);
      return;
    }
    if (action.kind === "archive") {
      const result = await performStudioOperation("archive-release", {
        expectedRevision: revision,
        releaseId: action.releaseId,
      }, {
        notice: "Release 已归档；旧 Session 仍可读取",
      });
      if (result) {
        setReleaseState(previous => previous.releaseId === action.releaseId
          ? { loading: false, releaseId: null, detail: null, error: null }
          : previous);
      }
      return;
    }
    if (action.kind === "revoke") {
      const result = await performStudioOperation("revoke-release", {
        expectedRevision: revision,
        releaseId: action.releaseId,
      }, {
        notice: "Release 已撤回；锁定该版本的旧 Session 将失败关闭",
      });
      if (result) {
        setReleaseState(previous => previous.releaseId === action.releaseId
          ? { loading: false, releaseId: null, detail: null, error: null }
          : previous);
      }
    }
  }

  function goStep(next) {
    setModelState(previous => ({
      ...previous,
      error: null,
      notice: "",
    }));
    setStep(next);
  }

  function selectTargetCandidate(candidate) {
    setTargetChoice(previous => {
      if (previous?.adapterId === candidate.adapterId) return previous;
      const required = Array.isArray(candidate.requiredModuleIds)
        ? candidate.requiredModuleIds
        : candidate.modules.filter(module => module.required).map(module => module.moduleId);
      return {
        adapterId: candidate.adapterId,
        enabledModuleIds: [...required],
      };
    });
  }

  function toggleTargetModule(moduleId, checked) {
    setTargetChoice(previous => {
      if (!previous) return previous;
      const candidate = candidates.find(item =>
        item.adapterId === previous.adapterId);
      if (!candidate) return previous;
      const required = new Set(
        Array.isArray(candidate.requiredModuleIds)
          ? candidate.requiredModuleIds
          : candidate.modules.filter(module => module.required).map(module => module.moduleId),
      );
      const enabled = new Set(previous.enabledModuleIds ?? []);
      if (checked) enabled.add(moduleId);
      else enabled.delete(moduleId);
      for (const id of required) enabled.add(id);
      return {
        ...previous,
        enabledModuleIds: candidate.modules
          .map(module => module.moduleId)
          .filter(id => enabled.has(id)),
      };
    });
  }

  async function applySelectedTarget() {
    if (!targetChoice?.adapterId || !selectedCandidate) return;
    await applyTarget(targetChoice.adapterId, targetChoice.enabledModuleIds);
  }

  function openDraftPreview() {
    setPreviewReleaseId(null);
    if (step === 4) void loadPreview(null);
    else setStep(4);
  }

  function openReleasePreview(releaseId) {
    setPreviewReleaseId(releaseId);
    setStep(4);
  }

  async function handleTopPrimary() {
    if (busy) return;
    if (step === 1) {
      if (!model) {
        await generateModel();
        return;
      }
      goStep(2);
      return;
    }
    if (step >= 2 && step <= 4) {
      if (dirty) {
        const saved = await saveDraft();
        if (!saved) return;
        if (step === 3) {
          setTargets({ loading: false, data: null, error: null });
        }
      }
      goStep(step + 1);
      return;
    }
    if (dirty) {
      await saveDraft();
      return;
    }
    if (latestBuild?.status === "succeeded"
      && latestBuild.modelRef?.modelDigest === model?.modelDigest) {
      await publishCurrentBuild();
    } else {
      await buildCurrentModel();
    }
  }

  function topPrimaryLabel() {
    if (step === 1) return model ? "下一步：程序模型" : "读取并生成模型";
    if (step === 2) return dirty ? "保存并下一步" : "下一步：模块与字段";
    if (step === 3) return dirty ? "保存并下一步" : "下一步：外观与试读";
    if (step === 4) return dirty ? "保存并下一步" : "下一步：构建与发布";
    if (dirty) return "保存草稿";
    return latestBuild?.status === "succeeded"
      && latestBuild.modelRef?.modelDigest === model?.modelDigest
      ? "发布为 Release"
      : "构建当前模型";
  }

  React.useEffect(() => installStudioStyles(), []);

  React.useEffect(() => {
    void loadStudio();
  }, [cardId]);

  React.useEffect(() => {
    if (step === 3
      && model
      && !targets.data
      && !targets.loading
      && !targets.error) {
      void loadTargets();
    }
  }, [step, cardId, revision, targets.data]);

  React.useEffect(() => {
    if (!targets.data) return;
    setTargetChoice(previous => {
      if (previous
        && candidates.some(candidate =>
          candidate.adapterId === previous.adapterId)) {
        return previous;
      }
      if (currentTarget) {
        const match = candidates.find(candidate =>
          candidate.adapterId === currentTarget.adapterId
          && candidate.capabilityDigest === currentTarget.capabilityDigest);
        if (match) {
          return {
            adapterId: match.adapterId,
            enabledModuleIds: (model?.model?.modules ?? [])
              .filter(module => module.enabled === true)
              .map(module => module.moduleId),
          };
        }
      }
      if (candidates.length === 1) {
        const candidate = candidates[0];
        return {
          adapterId: candidate.adapterId,
          enabledModuleIds: [
            ...(Array.isArray(candidate.requiredModuleIds)
              ? candidate.requiredModuleIds
              : candidate.modules
                  .filter(module => module.required)
                  .map(module => module.moduleId)),
          ],
        };
      }
      return previous;
    });
  }, [targets.data, model?.modelDigest]);

  React.useEffect(() => {
    if (step === 4 && record) {
      void loadPreview(previewReleaseId);
    }
  }, [
    step,
    previewReleaseId,
    cardId,
    revision,
    data?.cardRevision,
  ]);

  React.useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const onKeyDown = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (confirmState) {
          setConfirmState(null);
        } else if (dirty) {
          requestClose();
        } else if (typeof close === "function") {
          close();
        }
        return;
      }
      if (event.key !== "Tab") return;
      const selector = confirmState
        ? ".flyleaf-studio__confirm"
        : "#flyleaf-program-studio";
      const scope = document.querySelector(selector);
      if (!scope) return;
      const focusables = Array.from(scope.querySelectorAll(
        "button:not([disabled]), input:not([disabled]), textarea:not([disabled]), "
        + "select:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])",
      )).filter(node => node.hidden !== true);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [confirmState, dirty]);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const target = document.getElementById("flyleaf-studio-close");
    if (target && typeof target.focus === "function") target.focus();
  }, []);

  React.useEffect(() => {
    if (!confirmState || typeof document === "undefined") return;
    const target = document.getElementById("flyleaf-studio-confirm-cancel")
      || document.getElementById("flyleaf-studio-confirm-ok");
    if (target && typeof target.focus === "function") target.focus();
  }, [confirmState]);

  function renderProgress() {
    return h("div", {
      className: "flyleaf-studio__progress",
      "aria-hidden": "true",
    }, STUDIO_STEPS.map(item => h("span", {
      key: item.number,
      className: item.number <= step ? "is-on" : "",
    })));
  }

  function renderViewHead(kicker, title, lead, badge) {
    return h("div", { className: "flyleaf-studio__view-head" },
      h("div", null,
        h("div", { className: "flyleaf-studio__kicker" }, kicker),
        h("h2", null, title),
        h("p", { className: "flyleaf-studio__lead" }, lead),
      ),
      badge ? h("span", { className: "flyleaf-studio__badge" }, badge) : null,
    );
  }

  function renderNotice() {
    const nodes = [];
    if (modelState.error) {
      nodes.push(h("p", {
        key: "error",
        className: "flyleaf-studio__alert",
        role: "alert",
      }, modelState.error.message));
    }
    if (modelState.notice) {
      nodes.push(h("p", {
        key: "notice",
        className: "flyleaf-studio__notice is-success",
        role: "status",
      }, modelState.notice));
    }
    return nodes.length ? nodes : null;
  }

  function renderCover() {
    const imageUrl = studioSafeAssetUrl(card?.imageUrl);
    return h("div", { className: "flyleaf-studio__cover" },
      imageUrl
        ? h("img", { src: imageUrl, alt: "" })
        : h("span", {
            className: "flyleaf-studio__cover-initial",
            "aria-hidden": "true",
          }, String(cardName).trim().slice(0, 1) || "稿"),
      h("span", { className: "flyleaf-studio__cover-title" }, cardName),
    );
  }

  function renderCardFacts() {
    const targetLabel = currentTarget
      ? currentTarget.adapterId
      : model
        ? "scene-core 参考"
        : "—";
    return h("div", { className: "flyleaf-studio__card-facts" },
      h("div", null,
        h("span", null, "卡片 revision"),
        h("b", null, data?.cardRevision ?? "—"),
      ),
      h("div", null,
        h("span", null, "Studio revision"),
        h("b", null, record ? revision : "—"),
      ),
      h("div", null,
        h("span", null, "模型版本"),
        h("b", null, model ? "rev " + model.modelRevision : "未生成"),
      ),
      h("div", null,
        h("span", null, "目标能力"),
        h("b", null, targetLabel),
      ),
      h("div", null,
        h("span", null, "下一局默认"),
        h("b", null, binding?.releaseRef?.releaseVersion ?? "未绑定"),
      ),
    );
  }

  function renderRail() {
    return h("aside", { className: "flyleaf-studio__rail" },
      h("div", { className: "flyleaf-studio__rail-label" },
        h("span", null, "PROGRAM DOSSIER"),
        h("span", null, "5 个阶段"),
      ),
      h("div", { className: "flyleaf-studio__rail-steps" },
        STUDIO_STEPS.map(item => {
          const done = item.number < step
            || (item.number === 1 && Boolean(model) && step > 1);
          return h("button", {
            key: item.number,
            type: "button",
            className: "flyleaf-studio__step"
              + (item.number === step ? " is-active" : "")
              + (done ? " is-done" : ""),
            "aria-current": item.number === step ? "step" : undefined,
            "data-studio-step": item.number,
            onClick: () => goStep(item.number),
          },
            h("span", {
              className: "flyleaf-studio__step-num",
              "aria-hidden": "true",
            }, done ? "✓" : item.number),
            item.label,
            h("small", null, item.hint),
          );
        }),
      ),
      h("div", { className: "flyleaf-studio__divider" }),
      h("div", { className: "flyleaf-studio__card-brief" },
        renderCover(),
        h("h3", null, cardName),
        h("p", null, "卡片 · " + cardId),
        renderCardFacts(),
      ),
      h("div", { className: "flyleaf-studio__guide" },
        h("b", null, "适配层边界"),
        "Studio 只编排宿主引擎需要的模块、字段契约、默认值与受控外观；不执行规则，不复制卡片正文，也不覆盖已有 Session。",
      ),
    );
  }

  function renderConfigFileInput() {
    return h("input", {
      id: "flyleaf-studio-import-file",
      type: "file",
      accept: ".json,application/json",
      className: "flyleaf-studio__file-input",
      tabIndex: -1,
      "aria-hidden": "true",
      "data-studio-import-file": "true",
      disabled: busy || modelState.loading,
      onChange: event => {
        void handleConfigFileChange(event);
      },
    });
  }

  function renderConfigImportPanel() {
    if (!configState.loading && !configState.error && !configState.preview) {
      return null;
    }
    const preview = configState.preview;
    const summary = studioPlainObject(preview?.summary)
      ? preview.summary
      : {};
    const target = studioPlainObject(summary.target) ? summary.target : null;
    const moduleIds = Array.isArray(summary.enabledModuleIds)
      ? summary.enabledModuleIds.filter(item => typeof item === "string")
      : [];
    const diagnostics = Array.isArray(preview?.diagnostics)
      ? preview.diagnostics
      : [];
    return h("section", {
      className: "flyleaf-studio__panel flyleaf-studio__config-import",
      "data-studio-config-import": configState.loading
        ? "loading"
        : configState.error
          ? "error"
          : "preview",
    },
      h("div", { className: "flyleaf-studio__panel-head" },
        h("div", null,
          h("h3", null, "导入配置预览"),
          h("p", null,
            "文件只在这里做只读校验；点击“保存为新草稿”前，不会改写当前 Studio 记录。",
          ),
        ),
        h("span", { className: "flyleaf-studio__chip is-gold" }, "未写入"),
      ),
      configState.loading
        ? h("p", { className: "flyleaf-studio__lead" },
            "正在核对卡片 revision、来源 Digest、模块与目标能力…",
          )
        : null,
      configState.error
        ? h("p", {
            className: "flyleaf-studio__alert",
            role: "alert",
          }, configState.error.message)
        : null,
      preview
        ? h("div", null,
            h("div", { className: "flyleaf-studio__kv" },
              h("span", null, "卡片与 revision"),
              h("b", null,
                (preview.cardId ?? cardId)
                + " · rev " + (preview.cardRevision ?? "—"),
              ),
            ),
            h("div", { className: "flyleaf-studio__kv" },
              h("span", null, "当前 Studio revision"),
              h("b", null, preview.recordRevision ?? revision),
            ),
            h("div", { className: "flyleaf-studio__kv" },
              h("span", null, "来源集合"),
              h("b", null,
                (Array.isArray(summary.sources) ? summary.sources.length : 0)
                + " 个 · " + studioShortDigest(summary.sourceDigest),
              ),
            ),
            h("div", { className: "flyleaf-studio__kv" },
              h("span", null, "Engine Profile"),
              h("b", null,
                summary.engineProfileRef?.profileId
                  ? summary.engineProfileRef.profileId
                    + "@" + summary.engineProfileRef.profileVersion
                  : "—",
              ),
            ),
            h("div", { className: "flyleaf-studio__kv" },
              h("span", null, "目标能力"),
              h("b", null, target
                ? target.adapterId + "@" + target.adapterVersion
                : "scene-core 参考",
              ),
            ),
            h("div", { className: "flyleaf-studio__kv" },
              h("span", null, "启用模块"),
              h("b", null, moduleIds.join(" / ") || "未声明"),
            ),
            h("div", { className: "flyleaf-studio__kv" },
              h("span", null, "模型摘要"),
              h("b", null,
                (summary.stateVariableCount ?? 0) + " 个变量 · "
                + (summary.allowedActionCount ?? 0) + " 条行动",
              ),
            ),
            h("p", {
              className: "flyleaf-studio__notice"
                + (preview.buildReady ? " is-success" : " is-warning"),
            }, preview.buildReady
              ? "结构与目标能力兼容，保存后可直接继续编辑或构建。"
              : "结构与目标能力兼容，但当前草稿还未满足构建条件；保存后可继续补全。",
            ),
            diagnostics.length
              ? h("ul", { className: "flyleaf-studio__diagnostics" },
                  diagnostics.map(item => h("li", {
                    key: item.code + ":" + item.message,
                    className: "flyleaf-studio__diagnostic"
                      + (item.severity === "error" ? " is-error" : ""),
                  },
                    h("strong", null, item.severity),
                    h("span", null, item.message),
                  )),
                )
              : null,
            h("p", { className: "flyleaf-studio__safe-note" },
              "保存导入配置不会创建宿主对局、不会自动 Build/Publish/Bind，"
                + "也不会改写旧 Release 指向、UsageLedger 或已有 Session。",
            ),
            h("div", { className: "flyleaf-studio__form-actions" },
              h("button", {
                type: "button",
                className: "flyleaf-studio__btn is-primary",
                disabled: busy || !configState.config,
                onClick: requestSaveImportedConfig,
              }, busy ? "处理中…" : "保存为新草稿"),
              h("button", {
                type: "button",
                className: "flyleaf-studio__btn",
                disabled: busy,
                onClick: clearConfigImport,
              }, "取消导入"),
            ),
          )
        : null,
      configState.error
        ? h("div", { className: "flyleaf-studio__form-actions" },
            h("button", {
              type: "button",
              className: "flyleaf-studio__btn",
              onClick: clearConfigImport,
            }, "关闭提示"),
          )
        : null,
    );
  }

  function renderSourcesStep() {
    if (!model) {
      return h("div", null,
        h("div", { className: "flyleaf-studio__empty" },
          h("strong", null, "这张卡还没有 Program Model"),
          h("span", null,
            "生成会读取当前卡与受限世界书引用，建立卡片级程序定义；"
            + "不选中某一局开场，也不复制整张卡或世界书正文。",
          ),
          h("div", { className: "flyleaf-studio__form-actions" },
            h("button", {
              type: "button",
              className: "flyleaf-studio__btn is-primary",
              disabled: busy || modelState.loading,
              onClick: () => void generateModel(),
            }, busy ? "正在读取…" : "读取卡片并生成模型"),
            h("button", {
              type: "button",
              className: "flyleaf-studio__btn",
              disabled: busy || modelState.loading,
              onClick: openImportFilePicker,
            }, "导入配置"),
          ),
        ),
        renderConfigFileInput(),
        renderConfigImportPanel(),
      );
    }
    const sources = Array.isArray(model.sourceSetRef?.sources)
      ? model.sourceSetRef.sources
      : [];
    const limitations = Array.isArray(model.model?.limitations)
      ? model.model.limitations
      : [];
    return h("div", null,
      renderViewHead(
        "01 / 卡片与来源",
        "先确认这张卡，以及 Studio 读取了什么。",
        "来源只保留卡片与受限世界书的有界引用和摘要；真实正文仍由宿主持有。修改模型不会改写原卡。",
        "示意信息来自真实 Studio 记录",
      ),
      renderProgress(),
      h("div", { className: "flyleaf-studio__panel" },
        h("div", { className: "flyleaf-studio__panel-head" },
          h("div", null,
            h("h3", null, cardName),
            h("p", null, "卡片 ID：" + cardId),
          ),
          h("span", {
            className: "flyleaf-studio__chip " + (data?.stale?.model
              ? "is-gold"
              : "is-green"),
          }, data?.stale?.model ? "卡片已更新" : "来源匹配"),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "当前卡片 revision"),
          h("b", null, data?.cardRevision ?? "—"),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "模型 revision / Digest"),
          h("b", null, "rev " + model.modelRevision + " · " + studioShortDigest(model.modelDigest)),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "模型范围"),
          h("b", null, data?.record?.modelScope === "program" ? "Program Model v2" : "旧版场景模型"),
        ),
        data?.stale?.model
          ? h("p", { className: "flyleaf-studio__warning" },
              "卡片 revision 已变化。请重新生成或复核字段后再构建和发布。",
            )
          : null,
        h("div", { className: "flyleaf-studio__form-actions" },
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn is-primary",
            disabled: busy || modelState.loading,
            onClick: () => goStep(2),
          }, "下一步：程序模型"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: busy || modelState.loading,
            onClick: () => requestConfirm("regenerate", {}, {
              title: "重新生成程序模型？",
              message: "会重新读取卡片与来源并覆盖当前草稿模型；已发布 Release 不变，未保存修改会丢失。",
              confirmLabel: "重新生成",
              danger: true,
            }),
          }, "重新读取卡片并生成"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: busy || modelState.loading,
            onClick: openImportFilePicker,
          }, "导入配置"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: busy || modelState.loading || !model,
            onClick: () => void exportStudioConfig(),
          }, "导出当前配置"),
        ),
        renderConfigFileInput(),
        renderConfigImportPanel(),
      ),
      h("div", { className: "flyleaf-studio__panel" },
        h("div", { className: "flyleaf-studio__panel-head" },
          h("div", null,
            h("h3", null, "来源集合"),
            h("p", null, "规则版本：" + (model.sourceSetRef?.ruleVersion ?? "—")),
          ),
          h("span", { className: "flyleaf-studio__chip is-blue" }, sources.length + " 个来源"),
        ),
        h("ul", { className: "flyleaf-studio__source-list" },
          sources.map(source => h("li", { key: source.sourceId },
            h("b", null, source.name),
            h("span", null,
              (source.kind === "card" ? "卡片" : "世界书")
              + " · " + source.entryCount + " 条 · " + studioShortDigest(source.digest),
            ),
          )),
        ),
      ),
      limitations.length
        ? h("div", { className: "flyleaf-studio__panel" },
            h("div", { className: "flyleaf-studio__panel-head" },
              h("div", null,
                h("h3", null, "已知限制"),
                h("p", null, "限制会随模型进入 Build 与 Release，供发布前复核。"),
              ),
            ),
            h("ul", { className: "flyleaf-studio__source-list" },
              limitations.map(text => h("li", { key: text },
                h("b", null, text),
              )),
            ),
          )
        : null,
    );
  }

  function renderModelStep() {
    if (!model || !draft) {
      return h("div", { className: "flyleaf-studio__empty" },
        h("strong", null, "还没有可编辑的 Program Model"),
        h("span", null, "先在“卡片与来源”中读取卡片并生成模型。"),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-primary",
          onClick: () => goStep(1),
        }, "去卡片与来源"),
      );
    }
    const field = (label, key, multiline = false, rows = 3, maxLength = 240) =>
      h("label", { className: "flyleaf-studio__field" },
        h("span", null, label),
        multiline
          ? h("textarea", {
              className: "flyleaf-studio__textarea",
              rows,
              maxLength,
              value: draft?.[key] ?? "",
              disabled: busy,
              onChange: setDraftField(key),
            })
          : h("input", {
              className: "flyleaf-studio__input",
              type: "text",
              maxLength,
              value: draft?.[key] ?? "",
              disabled: busy,
              onChange: setDraftField(key),
            }),
      );
    return h("div", null,
      renderViewHead(
        "02 / 程序模型",
        "把卡片事实整理成可审核的模型草稿。",
        "这里编辑可选默认模板、允许行动、最小规则和限制。真实对局的人物、地点、时间与关系仍由 Opening 按局保存和冻结。",
        dirty ? "有未保存修改" : "已与 Studio 草稿同步",
      ),
      renderProgress(),
      data?.stale?.model
        ? h("p", { className: "flyleaf-studio__notice is-warning" },
            "卡片 revision 已变化；当前模型需要重新生成或复核后才能构建。",
          )
        : null,
      h("div", { className: "flyleaf-studio__panel" },
        h("div", { className: "flyleaf-studio__panel-head" },
          h("div", null,
            h("h3", null, "卡片级默认模板（可选）"),
            h("p", null, "仅用于 Opening 空缺字段预填，不覆盖已保存的单局，也不反向改写 Studio。"),
          ),
          h("span", { className: "flyleaf-studio__chip is-muted" }, "Card defaults"),
        ),
        h("div", { className: "flyleaf-studio__form-grid" },
          field("默认玩家称呼", "displayName"),
          field("默认身份 / 职业", "identity"),
          field("默认开场地点", "location"),
          field("默认时间 / 时点", "time"),
        ),
        h("div", { className: "flyleaf-studio__form-grid is-wide", style: { marginTop: "9px" } },
          field("默认开场情境", "situation", true, 4, 1200),
          field("默认在场人物（每行一个）", "cast", true, 3, 16000),
          field("默认初始关系（每行：人物 | 关系）", "relationships", true, 3, 16000),
        ),
      ),
      h("div", { className: "flyleaf-studio__panel" },
        h("div", { className: "flyleaf-studio__panel-head" },
          h("div", null,
            h("h3", null, "行动、规则与限制"),
            h("p", null, "这些都是声明性契约文本，由目标引擎或 Runtime 解读；Studio 不执行规则或公式。"),
          ),
        ),
        h("div", { className: "flyleaf-studio__form-grid is-wide" },
          field("允许行动（每行一个，最多 64 条）", "allowedActions", true, 4, 16000),
          field("最小规则（每行一条，最多 64 条）", "minimumRules", true, 3, 16000),
          field("已知限制（每行一条，最多 64 条）", "limitations", true, 3, 16000),
          field("必须确认项（每行一条，最多 64 条）", "requiredConfirmations", true, 3, 16000),
        ),
        h("div", { className: "flyleaf-studio__form-actions" },
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn is-primary",
            disabled: !dirty || busy,
            onClick: () => void saveDraft(),
          }, busy ? "保存中…" : "保存草稿"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: !dirty || busy,
            onClick: () => setDraft(studioDraftFromModel(model)),
          }, "放弃未保存修改"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: busy,
            onClick: () => goStep(3),
          }, "查看模块与字段"),
        ),
      ),
      h("div", { className: "flyleaf-studio__panel" },
        h("div", { className: "flyleaf-studio__panel-head" },
          h("div", null,
            h("h3", null, "只读模型摘要"),
            h("p", null, "模块和状态变量由目标能力与服务器派生，不能通过普通保存篡改。"),
          ),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "模型 Digest"),
          h("b", null, studioShortDigest(model.modelDigest)),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "启用模块"),
          h("b", null, enabledModules.map(module => module.moduleId).join(" / ") || "未声明"),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "状态变量数"),
          h("b", null, (model.model?.stateVariables ?? []).length + " 个"),
        ),
      ),
    );
  }

  function renderTargetChooser() {
    if (!model) return null;
    if (targets.loading) {
      return h("div", { className: "flyleaf-studio__panel" },
        h("p", { className: "flyleaf-studio__lead" }, "正在解析当前卡可用的目标 Adapter…"),
      );
    }
    if (targets.error) {
      return h("div", { className: "flyleaf-studio__panel" },
        h("p", { className: "flyleaf-studio__alert", role: "alert" }, targets.error.message),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn",
          onClick: () => void loadTargets(),
        }, "重新解析目标能力"),
      );
    }
    if (!targetsData) return null;
    if (targetsData.status === "unavailable") {
      return h("div", { className: "flyleaf-studio__panel" },
        h("div", { className: "flyleaf-studio__target-panel", style: { background: "transparent", boxShadow: "none", padding: 0, border: 0 } },
          h("span", { className: "flyleaf-studio__target-icon", "aria-hidden": "true" }, "!"),
          h("div", { className: "flyleaf-studio__target-copy" },
            h("strong", null, "目标能力 · unavailable"),
            h("small", null, targetsData.reason || "没有可用的显式目标 Adapter。"),
          ),
          h("div", { className: "flyleaf-studio__target-actions" },
            h("span", { className: "flyleaf-studio__chip is-danger" }, "unavailable"),
          ),
        ),
        h("div", { className: "flyleaf-studio__boundary" },
          h("b", null, "边界"),
          h("span", null, "没有显式 Adapter 时不会把普通卡伪装成程序式 Runtime；scene-core 只作为参考 Consumer。"),
        ),
        currentTarget
          ? h("div", null,
              h("p", { className: "flyleaf-studio__warning" },
                "当前模型还保留一份旧的目标能力快照，但它在当前组装中不可用；重新构建会被失败关闭。",
              ),
              h("button", {
                type: "button",
                className: "flyleaf-studio__btn is-small",
                disabled: busy || dirty,
                onClick: () => requestConfirm("reset-scene", {}, {
                  title: "切回 scene-core 参考模型？",
                  message: "会移除旧目标快照并重置状态变量；已发布 Release 与已有 Session 不受影响。",
                  confirmLabel: "切回 scene-core",
                  danger: false,
                }),
              }, "切回 scene-core 参考模型"),
            )
          : null,
      );
    }
    if (candidates.length === 0) {
      return h("div", { className: "flyleaf-studio__panel" },
        h("div", { className: "flyleaf-studio__panel-head" },
          h("div", null,
            h("h3", null, "当前只使用 scene-core 参考模型"),
            h("p", null, targetsData.reason || "没有注册的目标能力支持当前卡。"),
          ),
          h("span", { className: "flyleaf-studio__chip is-blue" }, "参考 Consumer"),
        ),
      );
    }
    return h("div", { className: "flyleaf-studio__panel" },
      h("div", { className: "flyleaf-studio__panel-head" },
        h("div", null,
          h("h3", null, "目标能力 · 显式选择 Adapter"),
          h("p", null, "字段 Schema 与读回声明来自显式注册的 Adapter；Studio 只选择启用哪些声明模块，不修改 Adapter 契约。"),
        ),
        h("span", { className: "flyleaf-studio__chip is-blue" }, candidates.length + " 个候选"),
      ),
      currentTarget && targetsData.selectedTarget
        ? h("p", {
            className: "flyleaf-studio__notice"
              + (targetsData.selectedTarget.status === "stale" ? " is-warning" : " is-success"),
          }, targetsData.selectedTarget.status === "current"
            ? "当前模型已绑定目标：" + currentTarget.adapterId + " · " + studioShortDigest(currentTarget.capabilityDigest)
            : "当前模型的目标快照已失效：" + (targetsData.selectedTarget.reason || "请重新选择。"),
          )
        : null,
      h("div", { className: "flyleaf-studio__target-list" },
        candidates.map(candidate => h("button", {
          key: candidate.adapterId + ":" + candidate.capabilityDigest,
          type: "button",
          className: "flyleaf-studio__target-choice"
            + (targetChoice?.adapterId === candidate.adapterId ? " is-selected" : ""),
          "aria-pressed": targetChoice?.adapterId === candidate.adapterId ? "true" : "false",
          onClick: () => selectTargetCandidate(candidate),
        },
          h("span", { className: "flyleaf-studio__target-icon", "aria-hidden": "true" }, "T"),
          h("span", { style: { minWidth: 0, flex: 1 } },
            h("strong", null,
              candidate.adapterId + " · " + candidate.engineFamily + " / " + candidate.gameMode,
            ),
            h("small", null,
              candidate.variableSchemaId + "@" + candidate.variableSchemaVersion
              + " · " + candidate.modules.length + " 个模块 · "
              + studioShortDigest(candidate.capabilityDigest),
            ),
          ),
        )),
      ),
      selectedCandidate
        ? h("div", { className: "flyleaf-studio__module-toggles" },
            selectedCandidate.modules.map(module => {
              const checked = (targetChoice?.enabledModuleIds ?? [])
                .includes(module.moduleId);
              const required = module.required === true;
              return h("label", {
                key: module.moduleId,
                className: "flyleaf-studio__module-toggle"
                  + (required ? " is-disabled" : ""),
              },
                h("input", {
                  type: "checkbox",
                  checked,
                  disabled: busy || required,
                  onChange: event => toggleTargetModule(
                    module.moduleId,
                    event.target.checked,
                  ),
                }),
                module.moduleId,
                required ? " · 必需" : " · 可选",
                " · " + module.fieldCount + " 字段",
              );
            }),
          )
        : null,
      h("div", { className: "flyleaf-studio__form-actions" },
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-primary",
          disabled: busy || dirty || !selectedCandidate,
          onClick: () => void applySelectedTarget(),
        }, busy ? "应用中…" : "应用目标能力"),
        currentTarget
          ? h("button", {
              type: "button",
              className: "flyleaf-studio__btn",
              disabled: busy || dirty,
              onClick: () => requestConfirm("reset-scene", {}, {
                title: "切回 scene-core 参考模型？",
                message: "会移除目标能力快照并重置状态变量；已发布 Release 与已有 Session 不受影响。",
                confirmLabel: "切回 scene-core",
                danger: false,
              }),
            }, "切回 scene-core")
          : null,
      ),
      dirty
        ? h("p", { className: "flyleaf-studio__notice is-warning", style: { marginTop: "8px", marginBottom: 0 } },
            "当前有未保存修改。请先保存草稿，再切换目标能力，避免覆盖你的编辑。",
          )
        : null,
    );
  }

  function renderModuleCards() {
    if (!model) return null;
    if (!modules.length) {
      return h("div", { className: "flyleaf-studio__empty" },
        h("strong", null, "当前模型没有声明模块"),
        h("span", null, "重新生成模型或选择显式目标能力后，模块与字段会显示在这里。"),
      );
    }
    return h("div", { className: "flyleaf-studio__module-stack" },
      modules.map(module => {
        const enabled = module.enabled;
        const readbackCount = module.fields.filter(field =>
          module.readbackFields.has(field.path)).length;
        return h("article", {
          key: module.moduleId,
          className: "flyleaf-studio__module-card",
        },
          h("div", { className: "flyleaf-studio__module-head" },
            h("div", { className: "flyleaf-studio__module-name" },
              h("span", {
                className: "flyleaf-studio__module-kind"
                  + (module.targetKind === "extension" ? " is-extension" : ""),
              }, module.targetKind),
              h("strong", null, module.moduleId),
              h("code", null, module.moduleVersion + (module.required ? " · required" : " · optional")),
            ),
            h("div", { className: "flyleaf-studio__module-tools" },
              h("span", { className: "flyleaf-studio__chip " + (enabled ? "is-blue" : "is-muted") },
                enabled ? "已启用" : "未启用",
              ),
              h("span", { className: "flyleaf-studio__chip is-green" },
                readbackCount + " 个读回",
              ),
            ),
          ),
          h("div", { className: "flyleaf-studio__field-table" },
            h("div", { className: "flyleaf-studio__field-row is-header" },
              h("span", null, "字段"),
              h("span", null, "类型 / 约束"),
              h("span", null, "初始值来源"),
              h("span", null, "读回声明"),
            ),
            module.fields.map(field => {
              const readback = module.readbackFields.has(field.path);
              const constraints = studioFieldConstraints(field);
              return h("div", {
                key: field.path,
                className: "flyleaf-studio__field-row",
              },
                h("code", null, field.path),
                h("span", null,
                  field.type
                  + (field.required ? " · 必填" : " · 可选")
                  + (constraints !== "无额外约束" ? " · " + constraints : ""),
                ),
                h("span", null,
                  module.targetKind === "core" ? "Opening 冻结 / 卡片默认" : "Opening 冻结",
                ),
                h("span", {
                  className: "flyleaf-studio__readback "
                    + (readback ? "is-ok" : "is-warning"),
                }, readback ? "读回已声明" : "未声明读回"),
              );
            }),
          ),
          h("div", { className: "flyleaf-studio__module-foot" },
            enabled
              ? readbackCount + " / " + module.fields.length
                + " 字段声明读回；未声明字段在 Runtime 中保持 unavailable，不猜测内容。"
              : "模块未启用；字段暂不进入状态变量。",
          ),
        );
      }),
    );
  }

  function renderModulesStep() {
    if (!model) {
      return h("div", { className: "flyleaf-studio__empty" },
        h("strong", null, "还没有可配置的模块"),
        h("span", null, "先在“卡片与来源”中生成 Program Model。"),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-primary",
          onClick: () => goStep(1),
        }, "去卡片与来源"),
      );
    }
    const template = model.model?.defaultTemplate ?? {};
    const templateScene = template.scene ?? {};
    const templateProtagonist = template.protagonist ?? {};
    return h("div", null,
      renderViewHead(
        "03 / 模块与字段",
        "先写清目标引擎能接收的字段。",
        "Studio 只编排模块选择、变量 Schema、初始值来源和读回声明。规则结算与运行逻辑归目标 GameMode 或 Adapter，不在插件内执行。",
        currentTarget
          ? "目标：" + currentTarget.adapterId
          : "参考 Consumer：scene-core",
      ),
      renderProgress(),
      renderTargetChooser(),
      currentTargetStale
        ? h("p", { className: "flyleaf-studio__notice is-warning" },
            "当前目标能力快照与最新解析不一致；请重新选择并应用，否则构建将失败关闭。",
          )
        : null,
      h("div", { className: "flyleaf-studio__boundary" },
        h("b", null, "只读契约"),
        h("span", null,
          "字段路径、类型、约束与读回声明由目标 Adapter 声明；Studio 不改写 Adapter Schema。具体单局初始值在 Opening 中填写并冻结。",
        ),
      ),
      renderModuleCards(),
      h("div", { className: "flyleaf-studio__defaults-panel" },
        h("div", { className: "flyleaf-studio__defaults-copy" },
          h("strong", null, "卡片级默认模板（可选）"),
          h("small", null,
            "只包含共同场景字段；目标模块字段的本局初始值由 Opening 冻结，不在这里覆盖。",
          ),
        ),
        templateProtagonist.displayName
          ? h("span", { className: "flyleaf-studio__default-pill" },
              h("code", null, "玩家"),
              h("b", null, templateProtagonist.displayName),
            )
          : null,
        templateScene.location
          ? h("span", { className: "flyleaf-studio__default-pill" },
              h("code", null, "地点"),
              h("b", null, templateScene.location),
            )
          : null,
        templateScene.time
          ? h("span", { className: "flyleaf-studio__default-pill" },
              h("code", null, "时间"),
              h("b", null, templateScene.time),
            )
          : null,
        h("button", {
          type: "button",
          className: "flyleaf-studio__mini-btn",
          onClick: () => goStep(2),
        }, "编辑默认模板"),
      ),
    );
  }

  function renderSlotsStrip() {
    const presentation = previewState.data?.presentation ?? null;
    const previewData = previewState.data;
    const themeLabel = presentation
      ? ({ inherit: "跟随界面", deep: "深海", mist: "晨雾" }[presentation.themeId]
          ?? presentation.themeId)
      : previewData?.available
        ? "跟随界面"
        : "待试读";
    const bg = presentation?.background ?? null;
    const bgLabel = bg
      ? bg.kind === "none"
        ? "未启用"
        : bg.status === "available"
          ? "宿主卡片封面 · 可用"
          : "宿主卡片封面 · unavailable"
      : previewData?.available
        ? "未启用"
        : "待试读";
    const bgWarning = Boolean(bg && bg.kind !== "none" && bg.status !== "available");
    const portraits = Array.isArray(presentation?.portraits)
      ? presentation.portraits
      : [];
    const portraitAvailable = portraits.filter(item => item.status === "available").length;
    const portraitLabel = portraits.length
      ? portraitAvailable + " / " + portraits.length + " 可用"
      : previewData?.available
        ? "未声明"
        : "待试读";
    return h("div", { className: "flyleaf-studio__appearance-strip" },
      h("div", { className: "flyleaf-studio__slot-card" },
        h("small", null, "THEME"),
        h("strong", null, themeLabel),
        h("span", null, "受控主题 · 可切换"),
      ),
      h("div", { className: "flyleaf-studio__slot-card" },
        h("small", null, "BACKGROUND"),
        h("strong", null, bgLabel),
        h("span", { className: bgWarning ? "is-warning" : "" },
          bgWarning ? "缺失时保持 unavailable" : "只接受宿主内部资产",
        ),
      ),
      h("div", { className: "flyleaf-studio__slot-card" },
        h("small", null, "PORTRAITS"),
        h("strong", null, portraitLabel),
        h("span", { className: portraitAvailable < portraits.length ? "is-warning" : "" },
          portraits.length ? "最多 8 个立绘槽位" : "未声明不伪造人物",
        ),
      ),
    );
  }

  function renderPreviewStage() {
    if (previewState.loading) {
      return h("div", { className: "flyleaf-studio__panel" },
        h("p", { className: "flyleaf-studio__lead" }, "正在读取只读试读投影…"),
      );
    }
    if (previewState.error) {
      return h("div", { className: "flyleaf-studio__panel" },
        h("p", { className: "flyleaf-studio__alert", role: "alert" }, previewState.error.message),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn",
          onClick: () => void loadPreview(previewReleaseId),
        }, "重新试读"),
      );
    }
    const preview = previewState.data;
    if (!preview) {
      return h("div", { className: "flyleaf-studio__empty" },
        h("strong", null, "尚未载入试读"),
        h("span", null, "进入本步骤后会读取已保存模型；未保存修改不会进入试读。"),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-primary",
          onClick: () => void loadPreview(previewReleaseId),
        }, "读取试读投影"),
      );
    }
    if (!preview.available) {
      return h("div", { className: "flyleaf-studio__empty" },
        h("strong", null, "还不能试读"),
        h("span", null,
          preview.reason === "PROGRAM_STUDIO_MODEL_REQUIRED"
            ? "请先在“卡片与来源”中生成模型并保存草稿。"
            : (preview.reason || "试读暂不可用。"),
        ),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-primary",
          onClick: () => goStep(1),
        }, "去卡片与来源"),
      );
    }
    const presentation = preview.presentation ?? null;
    const previewTheme = presentation?.themeId === "mist" ? "mist" : "deep";
    const safeBg = presentation?.background?.status === "available"
      ? studioSafeAssetUrl(presentation.background.url)
      : null;
    const stageStyle = safeBg
      ? {
          backgroundImage: "linear-gradient("
            + (previewTheme === "mist"
              ? "160deg, rgba(247,250,250,.70), rgba(228,239,241,.86)"
              : "160deg, rgba(7,17,22,.67), rgba(7,17,22,.91)")
            + "), url(\"" + safeBg + "\")",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }
      : undefined;
    const template = preview.defaultTemplate ?? {};
    const scene = template.scene ?? {};
    const protagonist = template.protagonist ?? {};
    const cast = Array.isArray(template.cast) ? template.cast : [];
    const modules = Array.isArray(preview.modules) ? preview.modules : [];
    const enabled = modules.filter(module => module.enabled);
    const firstModule = enabled[0] ?? modules[0] ?? null;
    const stateFields = firstModule?.fields?.slice(0, 3) ?? [];
    const portraits = Array.isArray(presentation?.portraits)
      ? presentation.portraits
      : [];
    const firstPortrait = portraits[0] ?? null;
    const portraitUrl = firstPortrait?.status === "available"
      ? studioSafeAssetUrl(firstPortrait.url)
      : null;
    const execution = preview.execution ?? {};
    const executionLabel = execution.kind === "scene-core-reference"
      ? "scene-core 参考 Consumer"
      : execution.status === "unavailable"
        ? "目标 Adapter · unavailable"
        : "目标 Adapter · 契约预览";
    const executionClass = execution.kind === "scene-core-reference"
      ? "is-blue"
      : execution.status === "unavailable"
        ? "is-danger"
        : "is-gold";
    return h("div", null,
      h("div", { className: "flyleaf-studio__preview-shell" },
        h("div", { className: "flyleaf-studio__preview-bar" },
          h("div", { className: "flyleaf-studio__preview-title" },
            h("i", { "aria-hidden": "true" }),
            "RUNTIME 试读 · 只读投影",
          ),
          h("div", { className: "flyleaf-studio__preview-modes" },
            h("span", { className: "flyleaf-studio__mode-pill is-active" }, "书页模式"),
            h("span", { className: "flyleaf-studio__mode-pill" }, "不写入 Session"),
            h("span", { className: "flyleaf-studio__mode-pill" },
              preview.source === "release"
                ? "Release " + preview.release.releaseVersion
                : "已保存草稿",
            ),
          ),
        ),
        h("div", {
          className: "flyleaf-studio__runtime-preview",
          "data-preview-theme": previewTheme,
          style: stageStyle,
        },
          h("div", { className: "flyleaf-studio__preview-body" },
            h("div", { className: "flyleaf-studio__runtime-spine" },
              h("strong", null, String(cardName).slice(0, 12) || "卷首"),
              h("span", { className: "is-active" }),
              h("span"),
              h("span"),
              h("small", null, "PREVIEW ONLY"),
            ),
            h("div", { className: "flyleaf-studio__runtime-page" },
              h("div", { className: "flyleaf-studio__runtime-head" },
                h("div", null,
                  h("div", { className: "flyleaf-studio__runtime-location" },
                    scene.location || "开场地点待确认",
                  ),
                  h("div", { className: "flyleaf-studio__runtime-meta" },
                    (scene.time || "时间待确认")
                    + " · " + executionLabel
                    + " · 尚未创建 Session",
                  ),
                ),
                h("span", { className: "flyleaf-studio__runtime-sample" }, "只读试读"),
              ),
              h("div", { className: "flyleaf-studio__runtime-story" },
                scene.situation
                  ? h("p", null, scene.situation)
                  : h("p", null,
                      "当前模型没有默认场景摘要。真实开场正文由 Opening 冻结后提供；这里只验证 Runtime 的排版、受控主题与状态槽位。",
                    ),
                protagonist.displayName
                  ? h("p", null, "默认玩家：" + protagonist.displayName
                    + (protagonist.identity ? " · " + protagonist.identity : ""))
                  : null,
                cast.length
                  ? h("p", null, "默认在场人物：" + cast.slice(0, 4).join("、"))
                  : null,
                h("div", { className: "flyleaf-studio__runtime-system" },
                  "状态：试读模式 · 未创建 Session · 未写入 Runtime sidecar · 未调用模型",
                ),
              ),
              h("div", { className: "flyleaf-studio__runtime-input" },
                h("span", null, "行动输入区（试读模式，不会提交）"),
                h("button", {
                  type: "button",
                  className: "flyleaf-studio__mini-btn",
                  disabled: true,
                  "aria-disabled": "true",
                }, "推进故事"),
              ),
              h("div", { className: "flyleaf-studio__runtime-system", style: { marginTop: "7px", borderTop: 0, textAlign: "right" } },
                "预览只消费已保存模型与受控槽位；不生成新状态",
              ),
            ),
            h("div", { className: "flyleaf-studio__runtime-phone" },
              h("div", { className: "flyleaf-studio__phone-screen" },
                h("span", { className: "flyleaf-studio__phone-island" }),
                h("div", { className: "flyleaf-studio__phone-title" }, "局内工作台"),
                h("div", { className: "flyleaf-studio__phone-card" },
                  h("b", null, "当前场景"),
                  (scene.location || "地点待确认")
                  + " · " + (scene.time || "时间待确认"),
                ),
                h("div", { className: "flyleaf-studio__phone-card" },
                  h("b", null, "状态字段"),
                  stateFields.length
                    ? stateFields.map(field =>
                        field.path + (field.readback ? " · 读回" : " · 未声明读回")
                      ).join(" · ")
                    : "未声明状态字段",
                ),
                h("div", { className: "flyleaf-studio__phone-card" },
                  h("b", null, "人物"),
                  portraitUrl
                    ? h("img", {
                        className: "flyleaf-studio__phone-avatar",
                        src: portraitUrl,
                        alt: "",
                      })
                    : null,
                  firstPortrait
                    ? firstPortrait.characterName + " · "
                      + (firstPortrait.status === "available" ? "立绘可用" : "unavailable")
                    : "未声明立绘槽位",
                ),
                h("div", { className: "flyleaf-studio__phone-card is-warning" },
                  h("b", null, "终端通讯"),
                  "试读不注入通讯投影；保持空态，不伪造消息",
                ),
                h("div", { className: "flyleaf-studio__phone-version" },
                  executionLabel,
                  h("br"),
                  studioShortDigest(preview.modelRef?.modelDigest),
                ),
              ),
            ),
          ),
        ),
      ),
      h("div", { className: "flyleaf-studio__preview-note" },
        h("p", null,
          h("b", null, "视觉分层："),
          execution.kind === "scene-core-reference"
            ? "Runtime 书卷感只作用于试读窗；真实正文由 Opening 冻结。Studio 外壳保持浅色。"
            : "这是目标 Adapter 的契约预览；Studio 不执行目标规则，真实对局由对应 GameMode / Adapter 承接。",
        ),
        h("div", { className: "flyleaf-studio__preview-note-actions" },
          previewReleaseId
            ? h("button", {
                type: "button",
                className: "flyleaf-studio__mini-btn",
                onClick: openDraftPreview,
              }, "改回当前草稿")
            : null,
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn is-small",
            onClick: () => goStep(5),
          }, "进入构建与发布 →"),
        ),
      ),
    );
  }

  function renderAppearanceStep() {
    if (!model || !draft) {
      return h("div", { className: "flyleaf-studio__empty" },
        h("strong", null, "还没有可试读的模型"),
        h("span", null, "先在“卡片与来源”中生成 Program Model。"),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-primary",
          onClick: () => goStep(1),
        }, "去卡片与来源"),
      );
    }
    return h("div", null,
      renderViewHead(
        "04 / 外观与试读",
        "在发布前，看见它真正游玩时的样子。",
        "试读读取已保存模型的受控主题、背景与立绘槽位；它不创建真实 Session、不调用模型，也不写入 Runtime sidecar。",
        dirty ? "试读使用已保存版本" : "只读试读",
      ),
      renderProgress(),
      dirty
        ? h("p", { className: "flyleaf-studio__notice is-warning" },
            "当前有未保存修改；试读仍显示上一次保存的版本。保存草稿后再刷新试读。",
          )
        : null,
      previewReleaseId
        ? h("p", { className: "flyleaf-studio__notice" },
            "正在试读历史 Release。你可以先查看它，再切回当前草稿；历史版本不会被修改。",
          )
        : null,
      h("div", { className: "flyleaf-studio__panel" },
        h("div", { className: "flyleaf-studio__panel-head" },
          h("div", null,
            h("h3", null, "受控外观槽位"),
            h("p", null,
              "只接受白名单主题、宿主卡片封面和宿主 cast-asset 立绘槽位；不接受任意 HTML、CSS、脚本或 URL。",
            ),
          ),
          h("span", { className: "flyleaf-studio__chip is-muted" }, "受控字段"),
        ),
        h("div", { className: "flyleaf-studio__form-grid" },
          h("label", { className: "flyleaf-studio__field" },
            h("span", null, "主题"),
            h("select", {
              className: "flyleaf-studio__select",
              value: draft.presentationTheme ?? "inherit",
              disabled: busy,
              onChange: setDraftField("presentationTheme"),
            },
              h("option", { value: "inherit" }, "跟随当前界面"),
              h("option", { value: "deep" }, "深海"),
              h("option", { value: "mist" }, "晨雾"),
            ),
          ),
          h("label", { className: "flyleaf-studio__field" },
            h("span", null, "背景槽位"),
            h("select", {
              className: "flyleaf-studio__select",
              value: draft.presentationBackground ?? "none",
              disabled: busy,
              onChange: setDraftField("presentationBackground"),
            },
              h("option", { value: "none" }, "不使用"),
              h("option", { value: "card-cover" }, "宿主卡片封面"),
            ),
          ),
        ),
        h("div", { className: "flyleaf-studio__form-grid is-wide", style: { marginTop: "9px" } },
          h("label", { className: "flyleaf-studio__field" },
            h("span", null, "立绘槽位（每行一个角色名，最多 8 个）"),
            h("textarea", {
              className: "flyleaf-studio__textarea",
              rows: 3,
              value: draft.portraitNames ?? "",
              disabled: busy,
              onChange: setDraftField("portraitNames"),
            }),
          ),
        ),
        h("div", { className: "flyleaf-studio__form-actions" },
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn is-primary",
            disabled: !dirty || busy,
            onClick: () => void saveDraft(),
          }, busy ? "保存中…" : "保存草稿"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: busy,
            onClick: () => void loadPreview(previewReleaseId),
          }, "刷新试读"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: busy,
            onClick: () => goStep(3),
          }, "返回模块与字段"),
        ),
      ),
      renderSlotsStrip(),
      renderPreviewStage(),
    );
  }

  function renderLifecycleChip(status) {
    const labels = {
      published: "已发布",
      archived: "已归档",
      revoked: "已撤回",
    };
    const tone = status === "published"
      ? "is-green"
      : status === "archived"
        ? "is-gold"
        : "is-danger";
    return h("span", { className: "flyleaf-studio__chip " + tone },
      labels[status] ?? status,
    );
  }

  function renderReleaseDetail() {
    if (!releaseState.releaseId) return null;
    if (releaseState.loading) {
      return h("div", { className: "flyleaf-studio__release-detail" },
        h("p", { className: "flyleaf-studio__lead" }, "正在读取 Release 详情…"),
      );
    }
    if (releaseState.error) {
      return h("div", { className: "flyleaf-studio__release-detail" },
        h("p", { className: "flyleaf-studio__alert", role: "alert" }, releaseState.error.message),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-small",
          onClick: () => setReleaseState({
            loading: false,
            releaseId: null,
            detail: null,
            error: null,
          }),
        }, "关闭详情"),
      );
    }
    const detail = releaseState.detail;
    if (!detail) return null;
    const mass = detail.release?.modelRef ?? {};
    return h("div", { className: "flyleaf-studio__release-detail" },
      h("div", { className: "flyleaf-studio__panel-head" },
        h("div", null,
          h("h4", null, "Release " + detail.release.releaseVersion + " 详情"),
          h("p", null, "Release Digest：" + studioShortDigest(detail.release.releaseDigest)),
        ),
        h("button", {
          type: "button",
          className: "flyleaf-studio__mini-btn",
          onClick: () => setReleaseState({
            loading: false,
            releaseId: null,
            detail: null,
            error: null,
          }),
        }, "关闭"),
      ),
      h("div", { className: "flyleaf-studio__kv" },
        h("span", null, "模型引用"),
        h("b", null, "rev " + mass.modelRevision + " · " + studioShortDigest(mass.modelDigest)),
      ),
      h("div", { className: "flyleaf-studio__kv" },
        h("span", null, "Artifact 数量"),
        h("b", null, Object.keys(detail.artifacts ?? {}).length + " 个"),
      ),
      h("div", { className: "flyleaf-studio__kv" },
        h("span", null, "生命周期"),
        h("b", null, detail.release.lifecycleStatus),
      ),
      h("h4", { style: { marginTop: "10px", marginBottom: "3px" } }, "与当前模型的差异"),
      h("ul", { className: "flyleaf-studio__diff-list" },
        diffLines.map(line => h("li", { key: line }, line)),
      ),
      h("div", { className: "flyleaf-studio__form-actions" },
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-small",
          onClick: () => openReleasePreview(detail.release.releaseId),
        }, "试读此版本"),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-small",
          disabled: busy,
          onClick: () => void exportStudioConfig(detail.release.releaseId),
        }, "导出此版本配置"),
      ),
    );
  }

  function renderReleaseStep() {
    if (!model) {
      return h("div", { className: "flyleaf-studio__empty" },
        h("strong", null, "还没有可构建的模型"),
        h("span", null, "先在“卡片与来源”中生成 Program Model。"),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-primary",
          onClick: () => goStep(1),
        }, "去卡片与来源"),
      );
    }
    const buildMatches = Boolean(
      latestBuild
      && latestBuild.modelRef?.modelDigest === model.modelDigest,
    );
    const canPublish = buildMatches
      && latestBuild.status === "succeeded"
      && !dirty
      && !busy;
    const sortedReleases = releases.slice().reverse();
    const boundReleaseId = binding?.releaseRef?.releaseId ?? null;
    return h("div", null,
      renderViewHead(
        "05 / 构建与发布",
        "先审阅构建，再决定哪一版用于下一局。",
        "Release 不可变；发布新 Release 不会自动切换 Binding。旧 Session 永久锁定旧 Release，回滚只影响之后的新局。",
        releases.length + " 个 Release",
      ),
      renderProgress(),
      dirty
        ? h("p", { className: "flyleaf-studio__notice is-warning" },
            "当前有未保存修改；构建和发布前需要先保存草稿。",
          )
        : null,
      h("div", { className: "flyleaf-studio__panel" },
        h("div", { className: "flyleaf-studio__panel-head" },
          h("div", null,
            h("h3", null, "构建当前模型"),
            h("p", null, "确定性编译与最小固定模拟；不调用模型，不写宿主卡或世界书。"),
          ),
          h("span", {
            className: "flyleaf-studio__chip "
              + (latestBuild?.status === "succeeded" && buildMatches
                ? "is-green"
                : latestBuild?.status === "failed"
                  ? "is-danger"
                  : "is-muted"),
          }, latestBuild
            ? (buildMatches ? latestBuild.status : "构建已过期")
            : "尚未构建"),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "当前模型"),
          h("b", null, "rev " + model.modelRevision + " · " + studioShortDigest(model.modelDigest)),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "最新 Build"),
          h("b", null, latestBuild
            ? latestBuild.buildId + " · " + studioShortDigest(latestBuild.buildDigest)
            : "尚未构建"),
        ),
        diagnostics.length
          ? h("ul", { className: "flyleaf-studio__diagnostics" },
              diagnostics.map(item => h("li", {
                key: item.code + ":" + item.message,
                className: "flyleaf-studio__diagnostic"
                  + (item.severity === "error" ? " is-error" : ""),
              },
                h("strong", null, item.severity),
                h("span", null, item.message),
              )),
            )
          : null,
        h("div", { className: "flyleaf-studio__form-actions" },
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: !dirty || busy,
            onClick: () => void saveDraft(),
          }, busy ? "保存中…" : "保存草稿"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: busy || dirty || modelState.loading,
            onClick: () => void buildCurrentModel(),
          }, busy ? "处理中…" : "构建当前模型"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn is-primary",
            disabled: !canPublish,
            onClick: () => void publishCurrentBuild(),
          }, busy ? "发布中…" : "发布为 Release"),
        ),
      ),
      h("div", { className: "flyleaf-studio__binding-card" },
        h("div", { className: "flyleaf-studio__binding-top" },
          h("span", null, "下一局默认版本"),
          h("strong", null, binding?.releaseRef?.releaseVersion ?? "未绑定"),
          binding
            ? h("span", {
                className: "flyleaf-studio__chip "
                  + (binding.status === "active"
                    ? "is-blue"
                    : binding.status === "blocked"
                      ? "is-danger"
                      : "is-gold"),
              }, binding.status)
            : h("span", { className: "flyleaf-studio__chip is-muted" }, "unbound"),
        ),
        h("p", null,
          "发布不会改动现有 Session。若要把某个版本用于新局，必须显式设为下一局默认；回滚也只影响之后的新局。",
        ),
      ),
      h("div", { className: "flyleaf-studio__panel" },
        h("div", { className: "flyleaf-studio__panel-head" },
          h("div", null,
            h("h3", null, "Release 版本记录"),
            h("p", null, "归档保留旧 Session 可读；撤回会让锁定该版本的旧 Session 失败关闭。"),
          ),
          h("span", { className: "flyleaf-studio__chip is-muted" }, "不可变 Release"),
        ),
        sortedReleases.length
          ? h("div", { className: "flyleaf-studio__release-list" },
              sortedReleases.map(release => {
                const isBound = boundReleaseId === release.releaseId;
                const usage = data?.usageSummary?.[release.releaseId] ?? null;
                return h("div", {
                  key: release.releaseId,
                  className: "flyleaf-studio__release-item"
                    + (isBound ? " is-active" : ""),
                },
                  h("div", { className: "flyleaf-studio__release-head" },
                    h("strong", null, release.releaseVersion),
                    renderLifecycleChip(release.lifecycleStatus),
                    isBound
                      ? h("span", { className: "flyleaf-studio__chip is-blue" }, "当前 Binding")
                      : null,
                  ),
                  h("div", { className: "flyleaf-studio__release-meta" },
                    "Digest " + studioShortDigest(release.releaseDigest)
                    + " · 卡 revision " + release.cardRef?.cardRevision
                    + " · 保护引用 " + (usage ? usage.protected : "未知"),
                  ),
                  h("div", { className: "flyleaf-studio__release-actions" },
                    h("button", {
                      type: "button",
                      className: "flyleaf-studio__mini-btn",
                      disabled: busy,
                      onClick: () => void loadReleaseDetail(release.releaseId),
                    }, "查看详情"),
                    h("button", {
                      type: "button",
                      className: "flyleaf-studio__mini-btn",
                      disabled: busy,
                      onClick: () => openReleasePreview(release.releaseId),
                    }, "试读此版本"),
                    release.lifecycleStatus === "published"
                      ? h("button", {
                          type: "button",
                          className: "flyleaf-studio__mini-btn",
                          disabled: busy || (isBound && binding?.status === "active"),
                          onClick: () => void selectReleaseBinding(release.releaseId),
                        }, "设为下一局默认")
                      : null,
                    release.lifecycleStatus !== "revoked"
                      ? h("button", {
                          type: "button",
                          className: "flyleaf-studio__mini-btn",
                          disabled: busy,
                          onClick: () => requestConfirm("archive", {
                            releaseId: release.releaseId,
                          }, {
                            title: "归档 Release " + release.releaseVersion + "？",
                            message: "归档后旧 Session 仍可读取，但该版本不能继续用于新局；Digest 保持不变。",
                            confirmLabel: "归档",
                            danger: false,
                          }),
                        }, "归档")
                      : null,
                    release.lifecycleStatus !== "revoked"
                      ? h("button", {
                          type: "button",
                          className: "flyleaf-studio__mini-btn",
                          disabled: busy,
                          onClick: () => requestConfirm("revoke", {
                            releaseId: release.releaseId,
                          }, {
                            title: "撤回 Release " + release.releaseVersion + "？",
                            message: "撤回后锁定该版本的旧 Session 会失败关闭；数据保留，但该版本不能再用于新局。",
                            confirmLabel: "撤回",
                            danger: true,
                          }),
                        }, "撤回")
                      : null,
                  ),
                );
              }),
            )
          : h("div", { className: "flyleaf-studio__empty" },
              h("strong", null, "还没有 Release"),
              h("span", null, "先构建当前模型，再发布为不可变 Release。"),
            ),
        renderReleaseDetail(),
      ),
    );
  }

  function renderWorkspace() {
    if (modelState.loading && !data) {
      return h("div", { className: "flyleaf-studio__loading", role: "status" },
        h("div", null,
          h("strong", null, "正在读取卡片级 Studio"),
          "只读取 Program Model、Release 元数据和目标能力；不读取或复制完整卡正文。",
        ),
      );
    }
    if (modelState.error && !data) {
      return h("div", { className: "flyleaf-studio__empty" },
        h("strong", null, "无法读取 Studio"),
        h("span", null, modelState.error.message),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-primary",
          onClick: () => void loadStudio(),
        }, "重试"),
      );
    }
    if (step === 1) return renderSourcesStep();
    if (step === 2) return renderModelStep();
    if (step === 3) return renderModulesStep();
    if (step === 4) return renderAppearanceStep();
    return renderReleaseStep();
  }

  function checkRow(label, value, tone) {
    return h("div", { className: "flyleaf-studio__check-row" },
      h("span", null, label),
      h("span", { className: tone ? "is-" + tone : "" }, value),
    );
  }

  function renderInspector() {
    if (modelState.loading && !data) {
      return h("div", { className: "flyleaf-studio__ins-card" },
        h("h3", null, "正在读取"),
        h("p", { className: "flyleaf-studio__lead" }, "等待 Studio 投影…"),
      );
    }
    if (step === 4) {
      const preview = previewState.data;
      const execution = preview?.execution ?? null;
      const presentation = preview?.presentation ?? null;
      const warnings = Array.isArray(preview?.warnings) ? preview.warnings : [];
      const themeLabel = presentation
        ? ({ inherit: "跟随界面", deep: "深海", mist: "晨雾" }[presentation.themeId]
            ?? presentation.themeId)
        : preview?.available
          ? "跟随界面"
          : "未解析";
      const bgStatus = presentation?.background
        ? presentation.background.kind === "none"
          ? "未启用"
          : presentation.background.status
        : preview?.available
          ? "未启用"
          : "未解析";
      const portraits = Array.isArray(presentation?.portraits)
        ? presentation.portraits
        : [];
      const availablePortraits = portraits.filter(item => item.status === "available").length;
      return h("div", null,
        h("div", { className: "flyleaf-studio__inspect-head" },
          h("h2", null, "试读检查"),
          h("span", null, previewState.loading ? "读取中" : "隔离模式"),
        ),
        h("div", { className: "flyleaf-studio__preview-status" },
          h("h3", null, previewState.loading
            ? "正在生成只读试读"
            : preview?.available
              ? "不会写入真实 Session"
              : "试读不可用"),
          h("p", null, "试读只消费已保存模型；关闭后不留下运行记录。"),
          preview?.available
            ? h("div", { className: "flyleaf-studio__status-list" },
                h("span", null, "未创建 Session"),
                h("span", null, "未写入 Runtime sidecar"),
                h("span", null, "未调用模型，也不生成 Receipt"),
              )
            : null,
        ),
        preview?.available
          ? h("div", { className: "flyleaf-studio__ins-card" },
              h("h3", null, "预览来源"),
              h("div", { className: "flyleaf-studio__kv" },
                h("span", null, "来源"),
                h("b", null, preview.source === "release"
                  ? "Release " + preview.release.releaseVersion
                  : "当前草稿"),
              ),
              h("div", { className: "flyleaf-studio__kv" },
                h("span", null, "模型"),
                h("b", null, "rev " + preview.modelRef.modelRevision),
              ),
              h("div", { className: "flyleaf-studio__kv" },
                h("span", null, "执行层"),
                h("b", null,
                  execution?.kind === "scene-core-reference"
                    ? "scene-core 参考 Consumer"
                    : execution?.status === "unavailable"
                      ? "目标 Adapter · unavailable"
                      : "目标 Adapter · 契约预览",
                ),
              ),
              h("div", { className: "flyleaf-studio__kv" },
                h("span", null, "Digest"),
                h("code", null, studioShortDigest(preview.modelRef.modelDigest)),
              ),
            )
          : null,
        preview?.available
          ? h("div", { className: "flyleaf-studio__ins-card" },
              h("h3", null, "受控槽位检查"),
              h("div", { className: "flyleaf-studio__slot-check" },
                h("b", null, "主题"),
                h("span", { className: "is-ok" }, themeLabel),
              ),
              h("div", { className: "flyleaf-studio__slot-check" },
                h("b", null, "背景"),
                h("span", { className: bgStatus === "available" ? "is-ok" : bgStatus === "unavailable" ? "is-warning" : "" }, bgStatus),
              ),
              h("div", { className: "flyleaf-studio__slot-check" },
                h("b", null, "立绘"),
                h("span", { className: availablePortraits < portraits.length ? "is-warning" : portraits.length ? "is-ok" : "" },
                  portraits.length ? availablePortraits + " / " + portraits.length + " 可用" : "未声明",
                ),
              ),
              h("div", { className: "flyleaf-studio__slot-check" },
                h("b", null, "终端通讯"),
                h("span", { className: "is-warning" }, "试读不注入"),
              ),
              h("div", { className: "flyleaf-studio__slot-check" },
                h("b", null, "可执行 HTML"),
                h("span", { className: "is-ok" }, "已拒绝"),
              ),
            )
          : null,
        warnings.length
          ? h("div", { className: "flyleaf-studio__warning" },
              warnings.map(item => h("div", { key: item.code }, item.message)),
            )
          : null,
        h("div", { className: "flyleaf-studio__actions" },
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn is-primary",
            disabled: busy,
            onClick: () => goStep(5),
          }, "进入构建与发布 →"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: busy || previewState.loading,
            onClick: () => void loadPreview(previewReleaseId),
          }, "刷新试读"),
        ),
        h("p", { className: "flyleaf-studio__safe-note" },
          "试读不改写模型、不占用 UsageLedger。",
        ),
      );
    }
    if (step === 5) {
      const blocked = diagnostics.filter(item => item.severity === "error").length;
      const totalProtected = releases.reduce((sum, release) => {
        const usage = data?.usageSummary?.[release.releaseId];
        return sum + (usage?.protected ?? 0);
      }, 0);
      const buildMatches = Boolean(
        latestBuild
        && latestBuild.modelRef?.modelDigest === model?.modelDigest,
      );
      return h("div", null,
        h("div", { className: "flyleaf-studio__inspect-head" },
          h("h2", null, "发布检查"),
          h("span", null, "rev " + revision),
        ),
        h("div", { className: "flyleaf-studio__metrics" },
          h("div", { className: "flyleaf-studio__metric" },
            h("b", null, releases.length),
            h("span", null, "Release"),
          ),
          h("div", { className: "flyleaf-studio__metric" },
            h("b", null, totalProtected),
            h("span", null, "保护引用"),
          ),
          h("div", { className: "flyleaf-studio__metric" },
            h("b", null, blocked),
            h("span", null, "阻断项"),
          ),
        ),
        h("div", { className: "flyleaf-studio__ins-card" },
          h("h3", null, "发布前检查"),
          checkRow("草稿状态", dirty ? "未保存" : "已同步", dirty ? "warning" : "ok"),
          checkRow("模型与卡片 revision", data?.stale?.model ? "需要复核" : "匹配", data?.stale?.model ? "danger" : "ok"),
          checkRow("最新构建", buildMatches && latestBuild.status === "succeeded" ? "通过" : latestBuild ? "需要重建" : "尚未构建", buildMatches && latestBuild.status === "succeeded" ? "ok" : "warning"),
          checkRow("Binding", binding?.status === "active" ? "生效中" : binding?.status ?? "未绑定", binding?.status === "blocked" ? "danger" : binding?.status === "active" ? "ok" : "warning"),
        ),
        currentTarget
          ? h("div", { className: "flyleaf-studio__warning" },
              targetsData?.selectedTarget?.status === "current"
                ? "目标能力快照已通过当前卡解析校验。"
                : "目标能力快照需要在“模块与字段”重新解析后才能构建；旧 Release 不变。",
            )
          : null,
        h("div", { className: "flyleaf-studio__actions" },
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn is-primary",
            disabled: busy || (!dirty && latestBuild?.status === "succeeded" && buildMatches),
            onClick: () => dirty ? void saveDraft() : void buildCurrentModel(),
          }, dirty ? "保存草稿" : "构建当前模型"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__btn",
            disabled: busy,
            onClick: requestClose,
          }, "完成并关闭"),
        ),
        h("p", { className: "flyleaf-studio__safe-note" },
          "Release 不可变；归档/撤回不会篡改 Digest。",
        ),
      );
    }
    const errorCount = diagnostics.filter(item => item.severity === "error").length;
    const boundUsage = binding?.releaseRef
      ? data?.usageSummary?.[binding.releaseRef.releaseId] ?? null
      : null;
    const targetStatus = currentTarget
      ? targetsData?.selectedTarget?.status === "current"
        ? "已复核"
        : targetsData?.selectedTarget?.status === "stale"
          ? "已过期"
          : "待复核"
      : "参考 Consumer";
    return h("div", null,
      h("div", { className: "flyleaf-studio__inspect-head" },
        h("h2", null, "审阅与发布"),
        h("span", null, "rev " + revision),
      ),
      h("div", { className: "flyleaf-studio__metrics" },
        h("div", { className: "flyleaf-studio__metric" },
          h("b", null, enabledModules.length),
          h("span", null, "启用模块"),
        ),
        h("div", { className: "flyleaf-studio__metric" },
          h("b", null, model ? readbackTotal : 0),
          h("span", null, "读回字段"),
        ),
        h("div", { className: "flyleaf-studio__metric" },
          h("b", null, errorCount),
          h("span", null, "阻断项"),
        ),
      ),
      h("div", { className: "flyleaf-studio__ins-card" },
        h("h3", null, "当前草稿"),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "卡片 revision"),
          h("b", null, data?.cardRevision ?? "—"),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "模型版本"),
          h("b", null, model ? "rev " + model.modelRevision : "未生成"),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "模型 Digest"),
          h("code", null, studioShortDigest(model?.modelDigest)),
        ),
        h("div", { className: "flyleaf-studio__kv" },
          h("span", null, "目标能力"),
          h("b", null, currentTarget ? currentTarget.adapterId : "scene-core 参考"),
        ),
      ),
      h("div", { className: "flyleaf-studio__ins-card" },
        h("h3", null, "发布前检查"),
        checkRow("草稿同步", dirty ? "有未保存修改" : model ? "已同步" : "尚未生成", dirty ? "warning" : model ? "ok" : "warning"),
        checkRow("卡片 revision", data?.stale?.model ? "需要复核" : model ? "匹配" : "—", data?.stale?.model ? "danger" : "ok"),
        checkRow("目标能力", targetStatus, currentTargetStale ? "danger" : "ok"),
        checkRow("Binding", binding?.status === "active" ? "生效中" : binding?.status ?? "未绑定", binding?.status === "blocked" ? "danger" : binding?.status === "active" ? "ok" : "warning"),
      ),
      dirty
        ? h("div", { className: "flyleaf-studio__warning" },
            "当前有未保存修改。保存后会生成新的 Studio revision，但不会改变已发布 Release 或旧 Session。",
          )
        : null,
      data?.stale?.model
        ? h("div", { className: "flyleaf-studio__warning" },
            "卡片已更新，当前模型需要复核；发布前应重新生成或确认来源。",
          )
        : null,
      binding?.releaseRef
        ? h("div", { className: "flyleaf-studio__binding-card" },
            h("div", { className: "flyleaf-studio__binding-top" },
              h("span", null, "下一局默认版本"),
              h("strong", null, binding.releaseRef.releaseVersion),
              h("span", { className: "flyleaf-studio__chip is-blue" }, binding.status),
            ),
            h("p", null,
              "受保护引用 " + (boundUsage?.protected ?? "未知")
              + " 个；旧 Session 永久锁定其 Release，回滚只影响之后的新局。",
            ),
            h("div", { className: "flyleaf-studio__binding-actions" },
              h("button", {
                type: "button",
                className: "flyleaf-studio__mini-btn",
                onClick: () => goStep(5),
              }, "查看版本记录"),
            ),
          )
        : h("div", { className: "flyleaf-studio__ins-card" },
            h("h3", null, "Binding"),
            h("p", { className: "flyleaf-studio__lead" }, "尚未选择下一局默认 Release。发布不会自动绑定。"),
          ),
      h("div", { className: "flyleaf-studio__actions" },
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn is-primary",
          disabled: busy || (step === 1 && !model),
          onClick: () => void handleTopPrimary(),
        }, topPrimaryLabel()),
        h("button", {
          type: "button",
          className: "flyleaf-studio__btn",
          disabled: !dirty || busy,
          onClick: () => void saveDraft(),
        }, busy ? "处理中…" : "仅保存草稿"),
      ),
      h("p", { className: "flyleaf-studio__safe-note" },
        "发布不会改动现有 Session；未声明字段保持 unavailable。",
      ),
    );
  }

  const statusLabel = modelState.busy
    ? "处理中…"
    : dirty
      ? "有未保存修改"
      : model
        ? "已与草稿同步 · rev " + revision
        : "尚未生成模型";

  return h("section", {
    className: "flyleaf-studio",
    id: "flyleaf-program-studio",
    role: "dialog",
    "aria-modal": "true",
    "aria-labelledby": "flyleaf-studio-title",
    "data-program-studio": cardId,
    "data-studio-step": step,
    "aria-busy": busy || modelState.loading ? "true" : undefined,
  },
    h("div", { className: "flyleaf-studio__app" },
      h("header", { className: "flyleaf-studio__topbar" },
        h("div", { className: "flyleaf-studio__brand" },
          h("span", {
            className: "flyleaf-studio__brand-mark",
            "aria-hidden": "true",
          }, "稿"),
          h("div", { className: "flyleaf-studio__brand-copy" },
            h("h1", { id: "flyleaf-studio-title" }, "扉页 Studio"),
            h("p", null, cardName + " · 独立工作区"),
          ),
          h("span", { className: "flyleaf-studio__context" },
            String(step).padStart(2, "0") + " / " + stepInfo.label,
          ),
        ),
        h("div", { className: "flyleaf-studio__top-actions" },
          h("span", {
            className: "flyleaf-studio__status-pill" + (dirty ? " is-dirty" : ""),
            role: "status",
          }, statusLabel),
          h("button", {
            type: "button",
            className: "flyleaf-studio__top-btn"
              + (step === 4 ? " is-active" : ""),
            onClick: openDraftPreview,
          }, "Runtime 试读"),
          h("button", {
            type: "button",
            className: "flyleaf-studio__top-btn is-primary",
            disabled: busy || (step > 1 && !model),
            onClick: () => void handleTopPrimary(),
          }, topPrimaryLabel()),
          h("button", {
            type: "button",
            id: "flyleaf-studio-close",
            className: "flyleaf-studio__top-btn",
            onClick: requestClose,
          }, "关闭 Studio"),
        ),
      ),
      h("main", { className: "flyleaf-studio__shell" },
        renderRail(),
        h("section", { className: "flyleaf-studio__workspace" },
          renderNotice(),
          renderWorkspace(),
        ),
        h("aside", { className: "flyleaf-studio__inspector" },
          renderInspector(),
        ),
      ),
      h("footer", { className: "flyleaf-studio__footer" },
        h("span", null, "扉页 / Flyleaf · Studio · 浅色适配工作区 · 技术预览"),
        h("span", null, "卡片只读 · Release 不可变 · 试读不写 Session"),
      ),
    ),
    confirmState
      ? h("div", {
          className: "flyleaf-studio__backdrop",
          role: "presentation",
          onClick: () => setConfirmState(null),
        },
          h("section", {
            className: "flyleaf-studio__confirm",
            role: "alertdialog",
            "aria-modal": "true",
            "aria-labelledby": "flyleaf-studio-confirm-title",
            onClick: event => event.stopPropagation(),
          },
            h("h3", { id: "flyleaf-studio-confirm-title" }, confirmState.title),
            h("p", null, confirmState.message),
            h("div", { className: "flyleaf-studio__confirm-actions" },
              h("button", {
                type: "button",
                id: "flyleaf-studio-confirm-cancel",
                className: "flyleaf-studio__btn",
                onClick: () => setConfirmState(null),
              }, "取消"),
              h("button", {
                type: "button",
                id: "flyleaf-studio-confirm-ok",
                className: "flyleaf-studio__btn "
                  + (confirmState.danger ? "is-danger" : "is-primary"),
                onClick: () => void confirmExecute(),
              }, confirmState.confirmLabel),
            ),
          ),
        )
      : null,
  );
}
