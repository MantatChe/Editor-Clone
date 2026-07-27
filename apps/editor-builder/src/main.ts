// SPDX-License-Identifier: MIT

import { renderEditorBuilderShell, type BuilderShellSnapshot } from '@editor-clone/builder-ui';
import { mountEditorBuilderPreview } from './preview/live-preview.js';
import {
	createEditorBuilderShareState,
	createEditorBuilderShareUrl,
	readEditorBuilderShareState,
} from './presets/share-state.js';

export function initEditorBuilder(appRoot: HTMLElement) {
	const initialShareState = readEditorBuilderShareState(window.location.search);
	const appHeader = renderAppHeader(appRoot.ownerDocument);
	const shellColumn = appRoot.ownerDocument.createElement('div');
	shellColumn.className = 'editor-builder-app__shell-column';
	const shareHost = appRoot.ownerDocument.createElement('section');
	shareHost.className = 'editor-builder-share';
	const shellHost = appRoot.ownerDocument.createElement('div');
	shellHost.className = 'editor-builder-app__shell';
	const previewHost = appRoot.ownerDocument.createElement('aside');
	previewHost.className = 'editor-builder-app__preview';
	shellColumn.replaceChildren(shellHost, shareHost);
	appRoot.className = 'editor-builder-app';
	appRoot.replaceChildren(appHeader, shellColumn, previewHost);

	installShareStyles(appRoot.ownerDocument);
	const shareControls = renderShareControls(shareHost);
	const previewMount = mountEditorBuilderPreview(previewHost);
	const { onBuilderStateChange } = previewMount;
	const shell = renderEditorBuilderShell(shellHost, {
		initialPresetId: initialShareState?.presetId ?? 'minimal',
		initialSelectedFeatureIds: initialShareState?.featureIds,
		initialQuery: initialShareState?.query,
		onStateChange(snapshot): void {
			onBuilderStateChange(snapshot);
			updateShareControls(snapshot, shareControls, appRoot);
		},
	});

	return {
		shell,
		preview: previewMount.preview,
		async destroy(): Promise<void> {
			shell.destroy();
			await previewMount.preview.destroy();
		},
	};
}

interface ShareControls {
	readonly input: HTMLInputElement;
	readonly copyButton: HTMLButtonElement;
	lastUrl: string;
}

function renderAppHeader(document: Document): HTMLElement {
	const header = document.createElement('header');
	header.className = 'editor-builder-app__topbar';
	const brand = document.createElement('div');
	brand.className = 'editor-builder-app__brand';
	const mark = document.createElement('span');
	mark.className = 'editor-builder-app__mark';
	mark.setAttribute('aria-hidden', 'true');
	const name = document.createElement('strong');
	name.textContent = 'Editor Clone Builder';
	brand.append(mark, name);

	const steps = document.createElement('nav');
	steps.className = 'editor-builder-app__steps';
	steps.setAttribute('aria-label', 'Builder steps');
	for (const [index, label] of ['Presets', 'Features', 'Preview', 'Export'].entries()) {
		const item = document.createElement('span');
		item.className = `editor-builder-app__step${index === 0 ? ' is-active' : ''}`;
		const indexBadge = document.createElement('span');
		indexBadge.textContent = String(index + 1);
		const labelText = document.createElement('span');
		labelText.textContent = label;
		item.append(indexBadge, labelText);
		steps.append(item);
	}

	header.append(brand, steps);
	return header;
}

function renderShareControls(host: HTMLElement): ShareControls {
	const document = host.ownerDocument;
	const title = document.createElement('h2');
	title.textContent = 'Share configuration';
	const copy = document.createElement('p');
	copy.textContent = 'URL-safe state preserves the preset, search query, and resolved feature selection.';
	const field = document.createElement('div');
	field.className = 'editor-builder-share__field';
	const input = document.createElement('input');
	input.type = 'url';
	input.readOnly = true;
	input.spellcheck = false;
	input.setAttribute('aria-label', 'Shareable builder configuration URL');
	input.setAttribute('data-testid', 'builder-share-url');
	const copyButton = document.createElement('button');
	copyButton.type = 'button';
	copyButton.textContent = 'Copy';
	copyButton.setAttribute('data-testid', 'builder-copy-share-url');
	copyButton.addEventListener('click', () => {
		void copyShareUrl(input, copyButton);
	});
	field.append(input, copyButton);
	host.replaceChildren(title, copy, field);
	return { input, copyButton, lastUrl: '' };
}

function updateShareControls(snapshot: BuilderShellSnapshot, controls: ShareControls, appRoot: HTMLElement): void {
	const shareState = createEditorBuilderShareState(snapshot);
	const url = createEditorBuilderShareUrl(window.location.href, shareState);
	controls.input.value = url;
	appRoot.setAttribute('data-editor-builder-share-state', new URL(url).searchParams.get('state') ?? '');
	if (url !== controls.lastUrl) {
		controls.lastUrl = url;
		window.history.replaceState(null, '', url);
	}
}

async function copyShareUrl(input: HTMLInputElement, copyButton: HTMLButtonElement): Promise<void> {
	input.select();
	try {
		await navigator.clipboard?.writeText(input.value);
		copyButton.textContent = 'Copied';
	} catch {
		copyButton.textContent = 'Selected';
	}
	window.setTimeout(() => {
		copyButton.textContent = 'Copy';
	}, 1200);
}

function installShareStyles(document: Document): void {
	if (document.getElementById('editor-builder-app-share-styles')) return;
	const style = document.createElement('style');
	style.id = 'editor-builder-app-share-styles';
	style.textContent = `
html, body { margin: 0; background: #f4f6fb; scrollbar-width: thin; scrollbar-color: rgba(91,108,135,.62) transparent; }
.editor-builder-app, .editor-builder-app * { scrollbar-width: thin; scrollbar-color: rgba(91,108,135,.62) transparent; }
body::-webkit-scrollbar, .editor-builder-app *::-webkit-scrollbar { width: 10px; height: 10px; }
body::-webkit-scrollbar-track, .editor-builder-app *::-webkit-scrollbar-track { background: transparent; }
body::-webkit-scrollbar-thumb, .editor-builder-app *::-webkit-scrollbar-thumb { min-height: 44px; border: 3px solid transparent; border-radius: 999px; background: rgba(91,108,135,.58); background-clip: content-box; }
body::-webkit-scrollbar-thumb:hover, .editor-builder-app *::-webkit-scrollbar-thumb:hover { background-color: rgba(68,53,163,.72); }
.editor-builder-app { height: 100dvh; min-height: 100dvh; overflow: hidden; display: grid; grid-template-columns: minmax(560px, 52vw) minmax(400px, 1fr); grid-template-rows: 64px minmax(0, 1fr); background: #f4f6fb; color: #07122f; }
.editor-builder-app__topbar { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(220px, 1fr) minmax(420px, 640px) minmax(120px, 1fr); align-items: center; gap: 20px; padding: 0 24px; border-bottom: 1px solid #dde5f0; background: rgba(255,255,255,.92); backdrop-filter: blur(16px); box-shadow: 0 1px 0 rgba(29,44,73,.04); z-index: 5; }
.editor-builder-app__brand { display: inline-flex; align-items: center; gap: 10px; min-width: 0; font: 700 20px/1 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; letter-spacing: -.03em; }
.editor-builder-app__mark { width: 28px; height: 28px; border-radius: 7px; background: conic-gradient(from 210deg, #6250c7 0 72%, #b2c836 72% 86%, #58b7df 86% 100%); box-shadow: inset 0 0 0 5px #fff, 0 6px 18px rgba(98,80,199,.22); }
.editor-builder-app__steps { grid-column: 2; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); align-items: center; gap: 8px; color: #667085; font: 700 13px/1 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
.editor-builder-app__step { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 0; }
.editor-builder-app__step:not(:last-child)::after { content: ""; position: absolute; right: -12px; width: 24px; height: 1px; background: #d7dfeb; }
.editor-builder-app__step > span:first-child { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 999px; background: #a8b3c3; color: #fff; box-shadow: inset 0 0 0 3px rgba(255,255,255,.75); font-variant-numeric: tabular-nums; }
.editor-builder-app__step.is-active { color: #07122f; }
.editor-builder-app__step.is-active > span:first-child { background: #6250c7; box-shadow: inset 0 0 0 3px rgba(255,255,255,.84), 0 8px 24px rgba(98,80,199,.25); }
.editor-builder-app__shell-column { grid-column: 1; grid-row: 2; min-width: 0; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr) auto; overflow: auto; scrollbar-gutter: stable; border-right: 1px solid #dde5f0; }
.editor-builder-app__shell { min-width: 0; }
.editor-builder-app__preview { grid-column: 2; grid-row: 2; min-width: 0; min-height: 0; overflow: auto; scrollbar-gutter: stable; padding: 20px; background: linear-gradient(180deg, #f8faff 0%, #eef3f9 100%); }
.editor-builder-share { margin: 0 20px 20px; padding: 14px; border: 1px solid #dfe5ee; border-radius: 10px; background: rgba(255,255,255,.86); box-shadow: 0 1px 0 rgba(29,44,73,.05); font: 14px/1.5 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #07122f; }
.editor-builder-share h2 { margin: 0 0 4px; font-size: 14px; letter-spacing: -.015em; }
.editor-builder-share p { margin: 0 0 10px; color: #667085; }
.editor-builder-share__field { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
.editor-builder-share input { min-width: 0; border: 1px solid #dfe5ee; border-radius: 8px; padding: 10px 12px; background: #fff; color: #07122f; font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; }
.editor-builder-share button { border: 1px solid #dfe5ee; border-radius: 8px; background: #fff; color: #07122f; padding: 8px 12px; font: inherit; cursor: pointer; transition: border-color .18s ease, color .18s ease, transform .18s ease; }
.editor-builder-share button:hover { border-color: #6250c7; color: #4435a3; transform: translateY(-1px); }
@media (max-width: 1000px) {
	.editor-builder-app { height: auto; overflow: visible; grid-template-columns: 1fr; grid-template-rows: auto auto auto; }
	.editor-builder-app__topbar { grid-template-columns: 1fr; height: auto; padding: 14px 16px; }
	.editor-builder-app__steps { grid-column: 1; width: 100%; }
	.editor-builder-app__shell-column, .editor-builder-app__preview { grid-column: 1; grid-row: auto; border-right: 0; }
	.editor-builder-app__preview { padding: 16px; }
	.editor-builder-share { margin: 0 16px 16px; }
}
@media (max-width: 720px) {
	.editor-builder-app__steps { grid-template-columns: 1fr 1fr; row-gap: 12px; }
	.editor-builder-app__step:not(:last-child)::after { display: none; }
}
`;
	document.head.append(style);
}

const app = document.querySelector<HTMLElement>('#app, #editor-builder-root');
if (app) initEditorBuilder(app);
