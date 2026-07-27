// SPDX-License-Identifier: MIT

export const BUILDER_UI_STYLES = `
.editor-builder-shell {
	--editor-builder-bg: #eef2f7;
	--editor-builder-panel: #ffffff;
	--editor-builder-soft: #f7f9fd;
	--editor-builder-ink: #07122f;
	--editor-builder-muted: #667085;
	--editor-builder-border: #d6deeb;
	--editor-builder-border-strong: #acb8ca;
	--editor-builder-accent: #6250c7;
	--editor-builder-accent-dark: #4435a3;
	--editor-builder-danger: #b42318;
	--editor-builder-success: #067647;
	--editor-builder-shadow: 0 1px 0 rgba(29, 44, 73, .05);
	box-sizing: border-box;
	min-height: 100%;
	background:
		linear-gradient(90deg, rgba(255,255,255,.42) 0 1px, transparent 1px 100%) 0 0 / 32px 32px,
		linear-gradient(180deg, #f8fafc 0%, var(--editor-builder-bg) 100%);
	color: var(--editor-builder-ink);
	font: 14px/1.5 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.editor-builder-shell *, .editor-builder-shell *::before, .editor-builder-shell *::after { box-sizing: border-box; }
.editor-builder-shell button, .editor-builder-shell input, .editor-builder-shell select { font: inherit; }
.editor-builder-shell, .editor-builder-shell * { scrollbar-width: thin; scrollbar-color: rgba(91, 108, 135, .62) transparent; }
.editor-builder-shell::-webkit-scrollbar, .editor-builder-shell *::-webkit-scrollbar { width: 10px; height: 10px; }
.editor-builder-shell::-webkit-scrollbar-track, .editor-builder-shell *::-webkit-scrollbar-track { background: transparent; }
.editor-builder-shell::-webkit-scrollbar-thumb, .editor-builder-shell *::-webkit-scrollbar-thumb { min-height: 44px; border: 3px solid transparent; border-radius: 999px; background: rgba(91,108,135,.58); background-clip: content-box; }
.editor-builder-shell::-webkit-scrollbar-thumb:hover, .editor-builder-shell *::-webkit-scrollbar-thumb:hover { background-color: rgba(68,53,163,.72); }
.editor-builder-frame { display: grid; gap: 16px; padding: 18px; }
.editor-builder-hero { display: flex; justify-content: space-between; gap: 24px; align-items: flex-end; padding: 18px 20px; border: 1px solid rgba(214, 222, 235, .82); border-radius: 10px; background: rgba(255,255,255,.78); box-shadow: var(--editor-builder-shadow); backdrop-filter: blur(16px); }
.editor-builder-hero__copy { min-width: 0; }
.editor-builder-eyebrow { color: var(--editor-builder-accent-dark); font-size: 11px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; }
.editor-builder-title { margin: 4px 0 0; font-size: clamp(26px, 4vw, 42px); line-height: 1; letter-spacing: -.045em; text-wrap: balance; }
.editor-builder-subtitle { max-width: 720px; margin: 10px 0 0; color: var(--editor-builder-muted); text-wrap: pretty; }
.editor-builder-summary { display: grid; grid-template-columns: repeat(3, minmax(78px, 1fr)); gap: 8px; min-width: 280px; }
.editor-builder-stat { padding: 12px; border: 1px solid var(--editor-builder-border); border-radius: 8px; background: linear-gradient(180deg, #fff 0%, #f8faff 100%); }
.editor-builder-stat strong { display: block; font-size: 22px; line-height: 1; font-variant-numeric: tabular-nums; }
.editor-builder-stat span { color: var(--editor-builder-muted); font-size: 12px; }
.editor-builder-preset-rail, .editor-builder-config-stack, .editor-builder-sidebar, .editor-builder-main { min-width: 0; }
.editor-builder-config-stack { display: grid; gap: 14px; align-items: start; }
.editor-builder-preset-rail { display: grid; gap: 12px; align-content: start; }
.editor-builder-preset-rail__header { padding: 4px 2px 0; }
.editor-builder-preset-rail__header h2, .editor-builder-main-header h2 { margin: 0; color: var(--editor-builder-ink); font-size: 20px; line-height: 1.15; letter-spacing: -.025em; }
.editor-builder-preset-rail__header p, .editor-builder-main-header p { margin: 6px 0 0; color: var(--editor-builder-muted); }
.editor-builder-card { border: 1px solid var(--editor-builder-border); border-radius: 10px; background: var(--editor-builder-panel); box-shadow: var(--editor-builder-shadow); }
.editor-builder-field { display: grid; gap: 6px; }
.editor-builder-field label { color: var(--editor-builder-muted); font-size: 12px; font-weight: 700; letter-spacing: .06em; }
.editor-builder-field input, .editor-builder-field select { width: 100%; border: 1px solid var(--editor-builder-border); border-radius: 8px; background: #fff; color: var(--editor-builder-ink); padding: 11px 12px; outline: none; box-shadow: inset 0 1px 0 rgba(29,44,73,.03); }
.editor-builder-field input:focus, .editor-builder-field select:focus { border-color: var(--editor-builder-accent); box-shadow: 0 0 0 3px rgba(109,74,255,.14); }
.editor-builder-field--search { position: relative; }
.editor-builder-field--search input { padding-left: 34px; }
.editor-builder-field--search::after { content: "⌕"; position: absolute; left: 12px; bottom: 8px; color: #98a2b3; font-size: 18px; line-height: 1; pointer-events: none; }
.editor-builder-preset-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.editor-builder-preset-card { width: 100%; display: grid; grid-template-columns: minmax(72px, 96px) minmax(0, 1fr); gap: 10px; align-items: stretch; border: 1px solid var(--editor-builder-border); border-left-width: 3px; border-radius: 8px; background: rgba(255,255,255,.9); color: var(--editor-builder-ink); padding: 10px 10px 10px 8px; text-align: left; cursor: pointer; transition: transform .18s ease, border-color .18s ease, background .18s ease; }
.editor-builder-preset-card:hover { transform: translateY(-1px); border-color: var(--editor-builder-border-strong); background: #fff; }
.editor-builder-preset-card:active { transform: translateY(0); }
.editor-builder-preset-card:focus-visible { outline: 3px solid rgba(109,74,255,.28); outline-offset: 2px; }
.editor-builder-preset-card.is-selected { border-color: var(--editor-builder-border); border-left-color: var(--editor-builder-accent); background: linear-gradient(180deg, #fff 0%, #f6f4ff 100%); box-shadow: none; }
.editor-builder-preset-art { position: relative; min-height: 74px; overflow: hidden; border-radius: 6px; background: linear-gradient(135deg, #eef3fa 0%, #f8fbff 100%); }
.editor-builder-preset-art__panel, .editor-builder-preset-art__spark, .editor-builder-preset-art__line { position: absolute; display: block; border: 2px solid #b7c5d8; opacity: .82; }
.editor-builder-preset-art__panel { left: 12px; top: 12px; width: 60px; height: 34px; border-radius: 4px; }
.editor-builder-preset-art__spark { right: 48px; top: 15px; width: 24px; height: 24px; border-radius: 8px 2px 8px 2px; }
.editor-builder-preset-art__line { left: 28px; bottom: 12px; width: 110px; height: 0; border-width: 2px 0 0; }
.editor-builder-preset-card__copy { display: grid; gap: 4px; }
.editor-builder-preset-card__copy strong { font-size: 14px; line-height: 1.18; }
.editor-builder-preset-card__copy span { color: var(--editor-builder-muted); line-height: 1.45; }
.editor-builder-preset-card__copy em { color: var(--editor-builder-accent-dark); font-style: normal; font-size: 12px; font-weight: 700; }
.editor-builder-main { display: grid; gap: 12px; }
.editor-builder-main-header { display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, 300px); gap: 16px; align-items: end; padding: 18px; border: 1px solid rgba(214,222,235,.84); border-radius: 10px; background: rgba(255,255,255,.78); }
.editor-builder-main-header__copy { min-width: 0; }
.editor-builder-category { overflow: hidden; box-shadow: var(--editor-builder-shadow); }
.editor-builder-category-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--editor-builder-border); background: linear-gradient(180deg, #fff 0%, #f9fbff 100%); }
.editor-builder-category-title { margin: 0; font-size: 16px; letter-spacing: -.015em; }
.editor-builder-category-meta { color: var(--editor-builder-muted); font-size: 12px; }
.editor-builder-category-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.editor-builder-button { border: 1px solid var(--editor-builder-border); border-radius: 8px; background: #fff; color: var(--editor-builder-ink); padding: 6px 10px; cursor: pointer; transition: border-color .18s ease, color .18s ease, transform .18s ease; }
.editor-builder-button:hover { border-color: var(--editor-builder-accent); color: var(--editor-builder-accent-dark); transform: translateY(-1px); }
.editor-builder-button:active { transform: translateY(0); }
.editor-builder-list { display: grid; gap: 0; }
.editor-builder-feature { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; padding: 12px 16px; border-bottom: 1px solid #edf1f7; background: #fff; transition: background .16s ease; }
.editor-builder-feature:hover { background: #fbfcff; }
.editor-builder-feature:last-child { border-bottom: 0; }
.editor-builder-feature[aria-disabled="true"] { opacity: .62; background: #f7f9fd; }
.editor-builder-feature input { margin-top: 4px; accent-color: var(--editor-builder-accent); }
.editor-builder-feature-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-weight: 750; }
.editor-builder-feature-id { color: var(--editor-builder-muted); font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; }
.editor-builder-feature-desc { margin: 3px 0 0; color: var(--editor-builder-muted); }
.editor-builder-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.editor-builder-pill { border: 1px solid #e2e8f0; border-radius: 4px; color: var(--editor-builder-muted); background: #f8fafc; padding: 2px 7px; font-size: 11px; }
.editor-builder-pill.is-experimental { color: #8a4b00; border-color: #f6d58e; background: #fff8e6; }
.editor-builder-pill.is-premium { color: #5b39c7; border-color: #d9ccff; background: #f6f2ff; }
.editor-builder-disabled-note { margin-top: 8px; color: var(--editor-builder-danger); font-size: 12px; }
.editor-builder-empty { padding: 18px; color: var(--editor-builder-muted); text-align: center; }
.editor-builder-sidebar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-content: start; }
.editor-builder-panel { padding: 14px; }
.editor-builder-panel h2 { margin: 0 0 8px; font-size: 15px; letter-spacing: -.015em; }
.editor-builder-panel p { margin: 0 0 10px; color: var(--editor-builder-muted); }
.editor-builder-trace, .editor-builder-diagnostics, .editor-builder-diff { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.editor-builder-trace li, .editor-builder-diagnostics li, .editor-builder-diff li { border: 1px solid #e7edf5; border-radius: 8px; padding: 8px 10px; background: #fbfcff; color: var(--editor-builder-muted); }
.editor-builder-diagnostics li.is-error { border-color: #f5c2bd; color: var(--editor-builder-danger); background: #fff5f3; }
.editor-builder-diagnostics li.is-warning { border-color: #f4d58d; color: #7a4b00; background: #fff9e8; }
.editor-builder-diff li.is-added { color: var(--editor-builder-success); }
.editor-builder-diff li.is-removed { color: var(--editor-builder-danger); }
.editor-builder-analysis-panel { overflow: hidden; }
.editor-builder-analysis-grid { display: grid; grid-template-columns: 1fr; gap: 8px; margin: 10px 0 12px; }
.editor-builder-analysis-metric { min-width: 0; border: 1px solid #e7edf5; border-radius: 8px; background: #fbfcff; padding: 8px 10px; }
.editor-builder-analysis-metric span { display: block; color: var(--editor-builder-muted); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; }
.editor-builder-analysis-metric strong { display: block; overflow-wrap: anywhere; }
.editor-builder-analysis-section { display: grid; gap: 6px; margin-top: 10px; }
.editor-builder-analysis-section h3 { margin: 0; color: var(--editor-builder-muted); font-size: 12px; text-transform: uppercase; letter-spacing: .08em; }
.editor-builder-export-panel { overflow: hidden; }
.editor-builder-export-list { display: grid; gap: 8px; }
.editor-builder-export-artifact { border: 1px solid #e7edf5; border-radius: 8px; background: #fbfcff; overflow: hidden; }
.editor-builder-export-artifact summary { display: flex; justify-content: space-between; gap: 8px; padding: 8px 10px; cursor: pointer; font-weight: 700; }
.editor-builder-export-code { display: block; width: 100%; min-height: 180px; border: 0; border-top: 1px solid #e7edf5; padding: 10px; resize: vertical; background: #111827; color: #f8fafc; font: 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
.editor-builder-valid { color: var(--editor-builder-success); font-weight: 700; }
.editor-builder-invalid { color: var(--editor-builder-danger); font-weight: 700; }
@media (max-width: 900px) {
	.editor-builder-frame { padding: 16px; }
	.editor-builder-hero { align-items: stretch; flex-direction: column; }
	.editor-builder-summary { min-width: 0; }
	.editor-builder-preset-list, .editor-builder-main-header { grid-template-columns: 1fr; }
	.editor-builder-sidebar { grid-template-columns: 1fr; }
}
`;
