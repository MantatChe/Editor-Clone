// SPDX-License-Identifier: MIT

import { ClassicEditor, DEVELOPER_EDITOR_CONFIG } from '@editor-clone/classic-editor/runtime';
import { loadPlaygroundPlugins } from './playground-plugins.js';
import { PLAYGROUND_TOOLBAR_ITEMS } from './playground-toolbar.js';
import { debug } from '@editor-clone/engine';
import { setTypingInputProbeSink } from '@editor-clone/typing';
import { maybeEnableProbesFromUrl, mountProbePanel } from './probe-panel.js';
import type { AssetRecord } from '@editor-clone/asset-manager';
import type { WordExportRequest } from '@editor-clone/export-word';
import type { PdfExportRequest } from '@editor-clone/export-pdf';
import type { WordImportRequest } from '@editor-clone/import-word';
import type { AiMessage, AiPrompt, TextChunk } from '@editor-clone/ai-core';

const source = document.querySelector('#editor-source');
if (!source) {
	throw new Error('Missing #editor-source element');
}
const sourceElement = source as HTMLElement;
const searchParams = new URLSearchParams(window.location.search);

maybeEnableProbesFromUrl();
setTypingInputProbeSink({
	isEnabled: () => debug.isInputProbesEnabled(),
	record: (tag, data) => debug.inputProbe(tag, data),
});
if (debug.isInputProbesEnabled()) {
	mountProbePanel();
}

type ProbeUploadContext = {
	readonly file: File;
	readonly signal: AbortSignal;
	update(progress: { percent: number }): void;
};

function isOfflineFirstEnabled(): boolean {
	const params = new URLSearchParams(window.location.search);
	if (params.get('offline') === '0') return false;
	return params.has('offline') || !import.meta.env.DEV;
}

async function registerOfflineShell(): Promise<void> {
	if (!isOfflineFirstEnabled()) return;
	if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
	try {
		await navigator.serviceWorker.register('/editor-clone-offline-sw.js');
	} catch (error) {
		console.warn('Editor Clone offline shell registration failed', error);
	}
}

async function installOfflineFirstAutosave(editor: Awaited<ReturnType<typeof ClassicEditor.create>>): Promise<void> {
	if (!isOfflineFirstEnabled()) return;
	let store: {
		load(documentId: string): Promise<{ html?: string } | null>;
		save(snapshot: { documentId: string; html: string; updatedAt: string }): Promise<void>;
	};
	try {
		const { createIndexedDbOfflineEditorStore } = await import('@editor-clone/collaboration-core');
		store = createIndexedDbOfflineEditorStore();
	} catch (error) {
		console.warn('Editor Clone offline autosave unavailable', error);
		return;
	}
	const documentId = searchParams.get('offlineDoc')?.trim() || 'playground:P0-S12';
	const restoreSnapshot = searchParams.get('offlineRestore') !== '0';
	if (restoreSnapshot) {
		const snapshot = await store.load(documentId);
		if (snapshot?.html) {
			editor.setData(snapshot.html);
			editor.editing.forceRender();
		}
	}

	let timer: number | null = null;
	const save = () => {
		if (timer !== null) window.clearTimeout(timer);
		timer = window.setTimeout(() => {
			void store.save({
				documentId,
				html: editor.getData(),
				updatedAt: new Date().toISOString(),
			});
		}, 250);
	};
	editor.model.on('change:data', save);
	window.addEventListener('online', save);
	save();
}

function createProbeImageConfig(): Record<string, unknown> {
	const params = new URLSearchParams(window.location.search);
	const image: Record<string, unknown> = {};

	if (params.has('uploadProbe')) {
		image.upload = {
			adapter: (context: ProbeUploadContext) => {
				let timer: number | null = null;
				return {
					upload: async () => {
						context.update({ percent: 25 });
						const src = await new Promise<string>((resolve, reject) => {
							const reader = new FileReader();
							reader.addEventListener('load', () => resolve(String(reader.result ?? '')));
							reader.addEventListener('error', () =>
								reject(reader.error ?? new Error('Probe upload read failed')),
							);
							reader.readAsDataURL(context.file);
						});
						await new Promise<void>((resolve, reject) => {
							timer = window.setTimeout(resolve, 80);
							context.signal.addEventListener('abort', () => reject(new Error('Probe upload aborted')), {
								once: true,
							});
						});
						context.update({ percent: 100 });
						return { src, alt: 'probe upload' };
					},
					abort: () => {
						if (timer !== null) window.clearTimeout(timer);
					},
				};
			},
		};
	}

	if (params.has('optimizerProbe')) {
		image.optimizer = {
			adapter: () => ({
				crop: async () => ({ src: 'https://example.com/images/probe-cropped.png' }),
				rotate: async () => ({ src: 'https://example.com/images/probe-rotated.png' }),
				flip: async () => ({ src: 'https://example.com/images/probe-flipped.png' }),
				mirror: async () => ({ src: 'https://example.com/images/probe-mirrored.png' }),
			}),
		};
	}

	if (Object.keys(image).length === 0) return {};
	return { image };
}

function createProbeLanguageConfig(): Record<string, unknown> {
	const params = new URLSearchParams(window.location.search);
	const uiLanguage = params.get('uiLanguage')?.trim();
	const contentLanguage = params.get('contentLanguage')?.trim();
	const uiLanguageDirection = params.get('uiDir')?.trim();
	const contentLanguageDirection = params.get('contentDir')?.trim();
	if (!uiLanguage && !contentLanguage && !uiLanguageDirection && !contentLanguageDirection) return {};
	return {
		language: {
			...(uiLanguage ? { uiLanguage } : {}),
			...(contentLanguage ? { contentLanguage } : {}),
			...(uiLanguageDirection === 'ltr' || uiLanguageDirection === 'rtl' ? { uiLanguageDirection } : {}),
			...(contentLanguageDirection === 'ltr' || contentLanguageDirection === 'rtl'
				? { contentLanguageDirection }
				: {}),
		},
	};
}

interface PlaygroundMentionNotification {
	readonly threadId: string;
	readonly mentionId: string;
	readonly mentionName: string;
	readonly marker: string;
	readonly hasThread: boolean;
}

interface PlaygroundPhase14State {
	mentionNotifications: PlaygroundMentionNotification[];
}

interface PlaygroundPhase15State {
	uploadcareUploads: Array<{ readonly filename: string; readonly mimeType: string; readonly alt?: string }>;
	pickerOpened: number;
}

interface PlaygroundPhase16State {
	wordExports: WordExportRequest[];
	pdfExports: PdfExportRequest[];
	wordImports: WordImportRequest[];
}

interface PlaygroundPhase17State {
	quickActionPrompts: Array<{ readonly prompt: AiPrompt; readonly options: unknown }>;
	chatPrompts: Array<{ readonly prompt: AiPrompt; readonly options: unknown }>;
	reviewPrompts: Array<{ readonly prompt: AiPrompt; readonly options: unknown }>;
	translatePrompts: Array<{ readonly prompt: AiPrompt; readonly options: unknown }>;
	chatSnapshots: unknown[];
	reviewSnapshots: unknown[];
	translateSnapshots: unknown[];
}

function ensurePhase14Panel(id: string, label: string): HTMLElement {
	let host = document.querySelector<HTMLElement>('#editor-clone-phase14-panels');
	if (!host) {
		host = document.createElement('section');
		host.id = 'editor-clone-phase14-panels';
		host.setAttribute('aria-label', 'Phase 14 collaboration panels');
		Object.assign(host.style, {
			display: 'grid',
			gridTemplateColumns: 'repeat(auto-fit, minmax(14rem, 1fr))',
			gap: '0.75rem',
			marginTop: '1rem',
		});
		sourceElement.insertAdjacentElement('afterend', host);
	}

	let panel = document.querySelector<HTMLElement>(`#${id}`);
	if (!panel) {
		panel = document.createElement('div');
		panel.id = id;
		panel.setAttribute('data-editor-clone-phase14-panel', label);
		host.append(panel);
	}
	return panel;
}

function ensurePlaygroundPanelGroup(id: string, label: string): HTMLElement {
	let host = document.querySelector<HTMLElement>(`#${id}`);
	if (!host) {
		host = document.createElement('section');
		host.id = id;
		host.setAttribute('aria-label', label);
		Object.assign(host.style, {
			display: 'grid',
			gridTemplateColumns: 'repeat(auto-fit, minmax(16rem, 1fr))',
			gap: '0.75rem',
			marginTop: '1rem',
		});
		sourceElement.insertAdjacentElement('afterend', host);
	}
	return host;
}

function ensurePlaygroundPanel(groupId: string, groupLabel: string, id: string, label: string): HTMLElement {
	const host = ensurePlaygroundPanelGroup(groupId, groupLabel);
	let panel = document.querySelector<HTMLElement>(`#${id}`);
	if (!panel) {
		panel = document.createElement('div');
		panel.id = id;
		panel.setAttribute('data-editor-clone-playground-panel', label);
		host.append(panel);
	}
	return panel;
}

function createHiddenPanel(id: string): HTMLElement {
	let panel = document.querySelector<HTMLElement>(`#${id}`);
	if (!panel) {
		panel = document.createElement('div');
		panel.id = id;
		panel.hidden = true;
		panel.style.display = 'none';
		sourceElement.insertAdjacentElement('afterend', panel);
	}
	return panel;
}

function createPhase14Config(): Record<string, unknown> {
	const params = new URLSearchParams(window.location.search);
	const mountPanels = params.has('p14Panels') || params.has('phase14');
	const state: PlaygroundPhase14State = { mentionNotifications: [] };
	Object.defineProperty(window, '__editorClonePhase14', { value: state, configurable: true, writable: true });

	return {
		comments: {
			container: mountPanels ? ensurePhase14Panel('editor-clone-comments-panel', 'Comments') : null,
			currentUser: { id: 'alice', name: 'Alice', color: '#0b57d0' },
		},
		trackChanges: {
			container: mountPanels ? ensurePhase14Panel('editor-clone-track-changes-panel', 'Track changes') : null,
			currentUser: { id: 'alice', name: 'Alice', color: '#0b57d0' },
			enabled: false,
		},
		revisionHistory: {
			container: mountPanels ? ensurePhase14Panel('editor-clone-revision-history-panel', 'Revision history') : null,
			currentUser: { id: 'alice', name: 'Alice' },
			autoSave: { enabled: false },
		},
		mention: {
			enabled: true,
			trigger: true,
			feeds: [
				{
					marker: '@',
					feed: [
						{ id: 'alice', name: 'Alice', userId: 'alice' },
						{ id: 'bob', name: 'Bob', userId: 'bob' },
						{ id: 'carol', name: 'Carol', userId: 'carol' },
					],
				},
				{
					marker: '#',
					feed: [
						{ id: 'roadmap', name: 'Roadmap' },
						{ id: 'qa', name: 'QA' },
					],
				},
			],
			collaboration: {
				onNotify: (notification: {
					threadId: string;
					mention: { id: string; name: string; marker: string };
					thread: unknown;
				}) => {
					state.mentionNotifications.push({
						threadId: notification.threadId,
						mentionId: notification.mention.id,
						mentionName: notification.mention.name,
						marker: notification.mention.marker,
						hasThread: Boolean(notification.thread),
					});
				},
			},
		},
	};
}

async function createPhase15Config(): Promise<Record<string, unknown>> {
	if (!isPhase15RuntimeEnabled()) return {};
	const { InMemoryAssetManagerClient } = await import('@editor-clone/asset-manager');
	const state: PlaygroundPhase15State = { uploadcareUploads: [], pickerOpened: 0 };
	Object.defineProperty(window, '__editorClonePhase15', { value: state, configurable: true, writable: true });

	const demoAssets: AssetRecord[] = [
		{
			id: 'hero',
			name: 'Hero image',
			category: 'hero',
			url: 'https://example.test/assets/hero.png',
			mimeType: 'image/png',
			alt: 'Hero alt',
			variants: [
				{ name: 'small', url: 'https://example.test/assets/hero-320.png', width: 320 },
				{ name: 'large', url: 'https://example.test/assets/hero-960.png', width: 960 },
			],
		},
		{
			id: 'logo',
			name: 'Logo mark',
			category: 'brand',
			url: 'https://example.test/assets/logo.png',
			mimeType: 'image/png',
			alt: 'Logo alt',
			variants: [{ name: 'small', url: 'https://example.test/assets/logo-320.png', width: 320 }],
		},
	];
	const mountPanels = searchParams.has('p15Panels') || searchParams.has('phase15');
	const provider = {
		async uploadFile(input: { readonly file: File; readonly alt?: string }): Promise<AssetRecord> {
			state.uploadcareUploads.push({
				filename: input.file.name,
				mimeType: input.file.type,
				alt: input.alt,
			});
			return {
				id: 'uploadcare-browser',
				name: input.alt || 'Uploadcare browser',
				category: 'uploads',
				url: 'https://cdn.example.test/files/uploadcare-browser/',
				mimeType: input.file.type || 'image/png',
				alt: input.alt || 'Uploadcare browser',
				variants: [],
			};
		},
		async openPicker(): Promise<AssetRecord> {
			state.pickerOpened += 1;
			return {
				id: 'picked-browser',
				name: 'Picked browser asset',
				category: 'picked',
				url: 'https://cdn.example.test/files/picked-browser/',
				mimeType: 'image/png',
				alt: 'Picked browser asset',
				variants: [{ name: 'small', url: 'https://cdn.example.test/files/picked-browser/?w=640', width: 640 }],
			};
		},
	};

	return {
		base64UploadAdapter: {
			enabled: searchParams.has('p15Base64Upload'),
			inferAltFromFilename: true,
			maxBytes: 1024 * 1024,
			allowedMimeTypes: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
		},
		simpleUploadAdapter: {
			enabled: searchParams.has('p15SimpleUpload'),
			uploadUrl: '/_editor-clone-e2e/simple-upload',
			fieldName: 'upload',
			headers: { 'X-Editor-Clone-E2E': 'p15' },
			withCredentials: false,
			extraFormData: { source: 'playground' },
			maxBytes: 1024 * 1024,
			allowedMimeTypes: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
		},
		uploadcareLikeAdapter: {
			enabled: searchParams.has('p15Uploadcare'),
			provider,
			cdnBaseUrl: 'https://cdn.example.test/files/',
			transformations: [
				{ name: 'small', width: 320, format: 'webp' },
				{ name: 'large', width: 960, quality: 80 },
			],
			defaultSizes: '(max-width: 960px) 100vw, 960px',
		},
		assetManager: {
			client: new InMemoryAssetManagerClient(demoAssets),
			container: mountPanels
				? ensurePlaygroundPanel(
						'editor-clone-phase15-panels',
						'Phase 15 upload and asset panels',
						'editor-clone-asset-manager-panel',
						'Asset manager',
					)
				: null,
			defaultSizes: '(max-width: 800px) 100vw, 800px',
			autoLoad: true,
		},
	};
}

function isPhase15RuntimeEnabled(): boolean {
	return (
		searchParams.has('probes') ||
		searchParams.has('phase15') ||
		searchParams.has('p15Base64Upload') ||
		searchParams.has('p15SimpleUpload') ||
		searchParams.has('p15Uploadcare') ||
		searchParams.has('p15Panels')
	);
}

async function createPhase16Config(): Promise<Record<string, unknown>> {
	if (!isPhase16RuntimeEnabled()) return {};
	const [{ WORD_EXPORT_MIME_TYPE }, { PDF_EXPORT_MIME_TYPE }, { HTML_IMPORT_MIME_TYPE }] = await Promise.all([
		import('@editor-clone/export-word'),
		import('@editor-clone/export-pdf'),
		import('@editor-clone/import-word'),
	]);
	const state: PlaygroundPhase16State = { wordExports: [], pdfExports: [], wordImports: [] };
	Object.defineProperty(window, '__editorClonePhase16', { value: state, configurable: true, writable: true });

	return {
		exportWord: {
			client: {
				async exportWord(request: WordExportRequest) {
					state.wordExports.push(request);
					return {
						blob: new Blob(['docx'], { type: WORD_EXPORT_MIME_TYPE }),
						filename: request.filename ?? 'document.docx',
						mimeType: WORD_EXPORT_MIME_TYPE,
					};
				},
			},
			title: 'Playground document',
			creator: 'Editor Clone E2E',
			inlineStyles: {
				styleSheets: '.phase16-lead { color: rgb(1, 2, 3); font-weight: 700; }',
			},
		},
		exportPdf: {
			client: {
				async exportPdf(request: PdfExportRequest) {
					state.pdfExports.push(request);
					return {
						blob: new Blob(['pdf'], { type: PDF_EXPORT_MIME_TYPE }),
						filename: request.filename ?? 'document.pdf',
						mimeType: PDF_EXPORT_MIME_TYPE,
					};
				},
			},
			title: 'Playground document',
			creator: 'Editor Clone E2E',
			pageSize: 'A4',
		},
		importWord: {
			client: {
				async importWord(request: WordImportRequest) {
					state.wordImports.push(request);
					return {
						html: '<h1>Imported title</h1><p>Imported body</p>',
						filename: request.filename ?? 'imported.docx',
						mimeType: HTML_IMPORT_MIME_TYPE,
						messages: [{ type: 'info', message: 'Imported by playground probe' }],
					};
				},
			},
			styleMap: ['p[style-name=Title] => h1:fresh'],
			ignoreEmptyParagraphs: true,
		},
	};
}

function isPhase16RuntimeEnabled(): boolean {
	return searchParams.has('probes') || searchParams.has('phase16') || searchParams.has('p16');
}

function createPhase17Config(): Record<string, unknown> {
	if (!isPhase17RuntimeEnabled()) return {};
	const mountPanels = searchParams.has('p17Panels') || searchParams.has('phase17');
	const state: PlaygroundPhase17State = {
		quickActionPrompts: [],
		chatPrompts: [],
		reviewPrompts: [],
		translatePrompts: [],
		chatSnapshots: [],
		reviewSnapshots: [],
		translateSnapshots: [],
	};
	Object.defineProperty(window, '__editorClonePhase17', { value: state, configurable: true, writable: true });
	const quickActionsContainer = mountPanels
		? ensurePlaygroundPanel(
				'editor-clone-phase17-panels',
				'Phase 17 AI panels',
				'editor-clone-ai-quick-actions-panel',
				'AI quick actions',
			)
		: createHiddenPanel('editor-clone-ai-quick-actions-hidden-panel');
	const chatContainer = mountPanels
		? ensurePlaygroundPanel('editor-clone-phase17-panels', 'Phase 17 AI panels', 'editor-clone-ai-chat-panel', 'AI chat')
		: null;

	const quickActionProvider = {
		async *generate(prompt: AiPrompt, options: unknown): AsyncIterable<TextChunk> {
			state.quickActionPrompts.push({ prompt, options });
			yield { text: 'clearer ' };
			yield { text: 'selection' };
		},
	};
	const chatProvider = {
		async *generate(prompt: AiPrompt, options: unknown): AsyncIterable<TextChunk> {
			state.chatPrompts.push({ prompt, options });
			const messages = Array.isArray(prompt) ? (prompt as readonly AiMessage[]) : [];
			const latest = messages.at(-1)?.content ?? String(prompt);
			const text = latest.includes('Outline') ? 'Outline result' : 'Assistant response';
			yield { text };
		},
	};
	const translateProvider = {
		async *generate(prompt: AiPrompt, options: unknown): AsyncIterable<TextChunk> {
			state.translatePrompts.push({ prompt, options });
			yield {
				text: JSON.stringify({
					translations: [
						{ id: 'ai-translate-segment-1', translatedText: 'Bonjour le monde.' },
						{ id: 'ai-translate-segment-2', translatedText: 'Bonne nuit.' },
					],
				}),
			};
		},
	};
	const reviewProvider = {
		async *generate(prompt: AiPrompt, options: unknown): AsyncIterable<TextChunk> {
			state.reviewPrompts.push({ prompt, options });
			yield {
				text: JSON.stringify({
					issues: [
						{
							category: 'grammar',
							severity: 'high',
							originalText: 'Ths',
							suggestedText: 'This',
							comment: 'Fix the typo.',
						},
					],
				}),
			};
		},
	};

	return {
		aiQuickActions: {
			provider: quickActionProvider,
			container: quickActionsContainer,
			defaultLanguage: 'French',
		},
		aiChat: {
			provider: chatProvider,
			container: chatContainer,
			systemPrompt: 'Answer as a deterministic playground assistant.',
			shortcuts: [
				{
					id: 'outlineCustom',
					label: 'Outline custom',
					prompt: 'Outline {{selection}} with context {{content}}',
				},
			],
			onChange: (snapshot: unknown) => state.chatSnapshots.push(snapshot),
		},
		aiReview: {
			provider: reviewProvider,
			maxIssues: 3,
			currentUser: { id: 'ai-review-e2e', name: 'AI Review E2E', color: '#7c3aed' },
			onChange: (snapshot: unknown) => state.reviewSnapshots.push(snapshot),
		},
		aiTranslate: {
			provider: translateProvider,
			targetLanguage: 'French',
			currentUser: { id: 'ai-translate-e2e', name: 'AI Translate E2E', color: '#6d28d9' },
			onChange: (snapshot: unknown) => state.translateSnapshots.push(snapshot),
		},
	};
}

function isPhase17RuntimeEnabled(): boolean {
	return searchParams.has('probes') || searchParams.has('phase17') || searchParams.has('p17Panels');
}

void bootstrapPlayground();

async function bootstrapPlayground(): Promise<void> {
	const [plugins, phase15Config, phase16Config] = await Promise.all([
		loadPlaygroundPlugins(searchParams),
		createPhase15Config(),
		createPhase16Config(),
	]);
	const editor = await ClassicEditor.create(sourceElement, {
		fullPageHtml: { enabled: true },
		generalHtmlSupport: {
			allow: [{ name: 'section' }],
		},
		...createProbeImageConfig(),
		...createProbeLanguageConfig(),
		...createPhase14Config(),
		...phase15Config,
		...phase16Config,
		...createPhase17Config(),
		...DEVELOPER_EDITOR_CONFIG,
		plugins: [...plugins],
		toolbar: {
			items: [...PLAYGROUND_TOOLBAR_ITEMS],
			lazy: false,
		},
	});
	const win = window as Window & {
		editor?: typeof editor;
		__editorCloneDebug?: typeof debug;
	};
	Object.defineProperty(win, 'editor', { value: editor, configurable: true, writable: true });
	Object.defineProperty(win, '__editorCloneDebug', { value: debug, configurable: true, writable: true });
	await registerOfflineShell();
	await installOfflineFirstAutosave(editor);
}
