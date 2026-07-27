// SPDX-License-Identifier: MIT

export const BUILDER_PREVIEW_STYLES = `
.editor-builder-preview { --preview-bg: #ffffff; --preview-border: #dfe5ee; --preview-muted: #667085; --preview-ink: #07122f; --preview-warn: #8a4b00; --preview-error: #b42318; display: grid; gap: 12px; color: var(--preview-ink); font: 14px/1.5 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
.editor-builder-preview * { box-sizing: border-box; }
.editor-builder-preview, .editor-builder-preview * { scrollbar-width: thin; scrollbar-color: rgba(91,108,135,.62) transparent; }
.editor-builder-preview::-webkit-scrollbar, .editor-builder-preview *::-webkit-scrollbar { width: 10px; height: 10px; }
.editor-builder-preview::-webkit-scrollbar-track, .editor-builder-preview *::-webkit-scrollbar-track { background: transparent; }
.editor-builder-preview::-webkit-scrollbar-thumb, .editor-builder-preview *::-webkit-scrollbar-thumb { min-height: 44px; border: 3px solid transparent; border-radius: 999px; background: rgba(91,108,135,.58); background-clip: content-box; }
.editor-builder-preview::-webkit-scrollbar-thumb:hover, .editor-builder-preview *::-webkit-scrollbar-thumb:hover { background-color: rgba(68,53,163,.72); }
.editor-builder-preview__header { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; padding: 4px 2px 0; }
.editor-builder-preview__title { margin: 0; font-size: 20px; line-height: 1.1; letter-spacing: -.03em; }
.editor-builder-preview__subtitle { margin: 4px 0 0; color: var(--preview-muted); }
.editor-builder-preview__field { min-width: 210px; display: grid; gap: 6px; }
.editor-builder-preview__field label { color: var(--preview-muted); font-size: 12px; font-weight: 700; letter-spacing: .06em; }
.editor-builder-preview__field select { width: 100%; border: 1px solid var(--preview-border); border-radius: 8px; background: #fff; color: var(--preview-ink); padding: 9px 11px; font: inherit; outline: none; }
.editor-builder-preview__field select:focus { border-color: #6d4aff; box-shadow: 0 0 0 3px rgba(109,74,255,.14); }
.editor-builder-preview__status { border: 1px solid var(--preview-border); border-radius: 8px; background: #f8faff; padding: 10px 12px; color: var(--preview-muted); }
.editor-builder-preview__status.is-warning { color: var(--preview-warn); background: #fff9e8; border-color: #f4d58d; }
.editor-builder-preview__status.is-error, .editor-builder-preview__status.is-blocked { color: var(--preview-error); background: #fff5f3; border-color: #f5c2bd; }
.editor-builder-preview__warnings { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.editor-builder-preview__warnings li { border: 1px solid #f4d58d; border-radius: 8px; background: #fff9e8; color: var(--preview-warn); padding: 8px 10px; }
.editor-builder-preview__stage { position: relative; min-height: calc(100dvh - 260px); border: 1px solid var(--preview-border); border-radius: 12px; background: linear-gradient(180deg, #fff 0%, #fbfcff 100%); padding: 46px 18px 18px; overflow: auto; scrollbar-gutter: stable; box-shadow: 0 14px 40px rgba(29,44,73,.11); }
.editor-builder-preview__stage::before { content: ""; position: absolute; left: 18px; top: 18px; width: 10px; height: 10px; border-radius: 999px; background: #c8d3e0; box-shadow: 18px 0 0 #c8d3e0, 36px 0 0 #c8d3e0, 385px 0 0 0 #f1f4f9, 520px 0 0 0 #f1f4f9; }
.editor-builder-preview__stage .ck-editor { background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 8px 22px rgba(29,44,73,.08); }
.editor-builder-preview__placeholder { min-height: 260px; display: grid; place-items: center; color: var(--preview-muted); text-align: center; }
.editor-builder-app { height: 100dvh; min-height: 100dvh; overflow: hidden; display: grid; grid-template-columns: minmax(560px, 52vw) minmax(400px, 1fr); grid-template-rows: 64px minmax(0, 1fr); background: #f4f6fb; color: #07122f; }
.editor-builder-app__shell { min-width: 0; }
.editor-builder-app__preview { grid-column: 2; grid-row: 2; min-width: 0; min-height: 0; overflow: auto; scrollbar-gutter: stable; padding: 20px; background: linear-gradient(180deg, #f8faff 0%, #eef3f9 100%); }
.editor-builder-app__preview > .editor-builder-preview { min-height: calc(100dvh - 104px); padding: 18px; border: 1px solid #dfe5ee; border-radius: 14px; background: rgba(255,255,255,.86); box-shadow: 0 16px 46px rgba(29,44,73,.12); }
@media (max-width: 1000px) {
	.editor-builder-app { height: auto; overflow: visible; grid-template-columns: 1fr; grid-template-rows: auto auto auto; }
	.editor-builder-app__preview { grid-column: 1; grid-row: auto; padding: 16px; }
	.editor-builder-app__preview > .editor-builder-preview { min-height: auto; }
	.editor-builder-preview__stage { min-height: 360px; }
}
@media (max-width: 720px) {
	.editor-builder-preview__header { flex-direction: column; }
	.editor-builder-preview__field { min-width: 0; width: 100%; }
}
`;
