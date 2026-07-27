// SPDX-License-Identifier: MIT

import { expect, test, type Page } from '@playwright/test';
import { HeadlessEditor } from '@editor-clone/headless-editor';
import { documentFromJson, documentToJson, validateJsonDocument } from '@editor-clone/json-data';
import { renderEditorHtml, renderHtml } from '@editor-clone/static-renderer';
import { EditorCloneReactEditor, useEditorCloneCommand, useEditorCloneEditor } from '@editor-clone/react';
import { act } from 'react';
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { App } from 'vue';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';
import type { model } from '@editor-clone/engine';

declare global {
	var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const P21_FEATURE_ROUNDS = clampFeatureRounds(
	Number(process.env.P21_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10),
);

interface P21BrowserProbe {
	readonly id: string;
	readonly phase: 'P21';
	readonly slice: string;
	readonly title: string;
	run(page: Page): Promise<void>;
}

const delay = () => new Promise(resolve => setTimeout(resolve, 0));

async function waitFor(assertion: () => void | boolean): Promise<void> {
	let lastError: unknown;
	for (let i = 0; i < 40; i++) {
		try {
			const result = assertion();
			if (result !== false) return;
		} catch (error) {
			lastError = error;
		}
		await act(async () => {
			await delay();
		});
	}
	if (lastError) throw lastError;
	throw new Error('waitFor timed out');
}

function selectTextRange(editor: HeadlessEditor, start: number, end: number): void {
	const root = editor.model.getRoot('main');
	const paragraph = root?.getChild(0) as model.Element | undefined;
	if (!paragraph) throw new Error('P21 fixture requires a paragraph');
	editor.model.change(writer => {
		writer.setSelection(
			writer.createRange(writer.createPositionAt(paragraph, start), writer.createPositionAt(paragraph, end)),
		);
	});
}

async function ensureHeadlessDomRuntime(): Promise<void> {
	const editor = await HeadlessEditor.create('<p>runtime</p>');
	await editor.destroy();
}

export const P21_BROWSER_MATRIX: readonly P21BrowserProbe[] = [
	{
		id: 'headless-editor-command-undo-redo',
		phase: 'P21',
		slice: 'S01',
		title: 'Headless editor runs commands, undo, and redo without Classic UI chrome',
		run: async () => {
			const editor = await HeadlessEditor.create('<p>Hello world</p>');
			try {
				expect('ui' in editor).toBe(false);
				expect(editor.editableElement).toBeNull();
				selectTextRange(editor, 0, 5);

				editor.execute('bold');
				expect(editor.getData()).toBe('<p><strong>Hello</strong> world</p>');

				editor.execute('undo');
				expect(editor.getData()).toBe('<p>Hello world</p>');

				editor.execute('redo');
				expect(editor.getData()).toBe('<p><strong>Hello</strong> world</p>');
			} finally {
				await editor.destroy();
			}
		},
	},
	{
		id: 'headless-editable-attach-detach-restore',
		phase: 'P21',
		slice: 'S01',
		title: 'Host-provided editable keeps ownership and restores managed attributes on detach',
		run: async () => {
			await ensureHeadlessDomRuntime();
			const host = document.createElement('article');
			host.setAttribute('contenteditable', 'false');
			host.setAttribute('spellcheck', 'true');
			host.setAttribute('role', 'article');
			host.setAttribute('aria-multiline', 'false');
			host.setAttribute('aria-label', 'Existing label');
			host.dataset.hostOwned = 'yes';

			const editor = await HeadlessEditor.create({ initialData: '<p>Attachable</p>' });
			try {
				const attachment = editor.attachEditable(host, { ariaLabel: 'Editor body' });
				expect(attachment.element).toBe(host);
				expect(editor.editableElement).toBe(host);
				expect(host.dataset.hostOwned).toBe('yes');
				expect(host.getAttribute('contenteditable')).toBe('true');
				expect(host.getAttribute('aria-label')).toBe('Editor body');
				expect(host.innerHTML).toContain('Attachable');

				attachment.destroy();
				const detachedHtml = host.innerHTML;
				expect(editor.editableElement).toBeNull();
				expect(host.getAttribute('contenteditable')).toBe('false');
				expect(host.getAttribute('spellcheck')).toBe('true');
				expect(host.getAttribute('role')).toBe('article');
				expect(host.getAttribute('aria-multiline')).toBe('false');
				expect(host.getAttribute('aria-label')).toBe('Existing label');

				editor.setData('<p>Detached model-only update</p>');
				expect(host.innerHTML).toBe(detachedHtml);
			} finally {
				await editor.destroy();
			}
		},
	},
	{
		id: 'json-static-roundtrip-validation',
		phase: 'P21',
		slice: 'S05',
		title: 'JSON data and static rendering round-trip model documents without HTML-shaped envelopes',
		run: async () => {
			const editor = await HeadlessEditor.create('<p><strong>JSON</strong> static</p>');
			try {
				const json = documentToJson(editor.model);
				expect(validateJsonDocument(json).ok).toBe(true);
				expect(JSON.stringify(json)).not.toContain('<strong>');
				expect(documentFromJson(json).toSnapshot()).toEqual(editor.model.toSnapshot());
				expect(renderEditorHtml(editor)).toBe('<p><strong>JSON</strong> static</p>');
				expect(await renderHtml(editor.getData())).toBe('<p><strong>JSON</strong> static</p>');

				const invalidFormat = validateJsonDocument({ ...json, format: 'foreign-document' });
				expect(invalidFormat.ok).toBe(false);
				if (!invalidFormat.ok) expect(invalidFormat.reason).toContain('json-data:unsupported-format');

				const invalidVersion = validateJsonDocument({ ...json, formatVersion: 999 });
				expect(invalidVersion.ok).toBe(false);
				if (!invalidVersion.ok) expect(invalidVersion.reason).toContain('json-data:unsupported-format-version');
			} finally {
				await editor.destroy();
			}
		},
	},
	{
		id: 'react-adapter-mount-command-destroy',
		phase: 'P21',
		slice: 'S02',
		title: 'React adapter mounts a headless editor, exposes command hooks, and destroys cleanly',
		run: async () => {
			await ensureHeadlessDomRuntime();
			const container = document.createElement('div');
			let mountedRoot: Root | null = null;
			let readyEditor: HeadlessEditor | null = null;
			let destroyedEditor: HeadlessEditor | null = null;
			let latestBold: ReturnType<typeof useEditorCloneCommand> | null = null;

			function Probe() {
				const runtime = useEditorCloneEditor({
					initialData: '<p>Hello React</p>',
					ariaLabel: 'React document body',
					onReady: editor => {
						readyEditor = editor;
					},
					onDestroy: editor => {
						destroyedEditor = editor;
					},
				});
				const bold = useEditorCloneCommand(runtime.editor, 'bold');
				React.useEffect(() => {
					latestBold = bold;
				}, [bold]);
				return React.createElement('section', {
					ref: runtime.editableRef,
					'data-editor-clone-react-editor': '',
					'data-probe': 'react-host',
				});
			}

			try {
				mountedRoot = createRoot(container);
				await act(async () => {
					mountedRoot!.render(React.createElement(Probe));
				});

				await waitFor(() => expect(readyEditor).toBeTruthy());
				await waitFor(() => expect(latestBold?.exists).toBe(true));

				expect(typeof EditorCloneReactEditor).toBe('object');
				const host = container.querySelector('[data-editor-clone-react-editor]') as HTMLElement;
				expect(host.tagName).toBe('SECTION');
				expect(host.getAttribute('aria-label')).toBe('React document body');

				selectTextRange(readyEditor!, 0, 5);
				act(() => {
					latestBold!.execute();
				});
				expect(readyEditor!.getData()).toBe('<p><strong>Hello</strong> React</p>');
			} finally {
				if (mountedRoot) {
					await act(async () => {
						mountedRoot!.unmount();
						await delay();
					});
				}
			}

			await waitFor(() => expect(destroyedEditor).toBe(readyEditor));
			expect(readyEditor!.editableElement).toBeNull();
		},
	},
	{
		id: 'vue-adapter-mount-command-destroy',
		phase: 'P21',
		slice: 'S03',
		title: 'Vue adapter mounts a headless editor, exposes command composables, and destroys cleanly',
		run: async () => {
			await ensureHeadlessDomRuntime();
			const [{ EditorCloneVueEditor, useEditorCloneCommand: useVueCommand, useEditorCloneEditor: useVueEditor }, vue] =
				await Promise.all([import('@editor-clone/vue'), import('vue')]);
			const { createApp, h, nextTick, watchEffect } = vue;
			const container = document.createElement('div');
			let app: App<Element> | null = null;
			let readyEditor: HeadlessEditor | null = null;
			let destroyedEditor: HeadlessEditor | null = null;
			let latestBold: ReturnType<typeof useVueCommand> | null = null;

			try {
				app = createApp({
					setup() {
						const runtime = useVueEditor({
							initialData: '<p>Hello Vue</p>',
							ariaLabel: 'Vue document body',
							onReady: editor => {
								readyEditor = editor;
							},
							onDestroy: editor => {
								destroyedEditor = editor;
							},
						});
						const bold = useVueCommand(runtime.editor, 'bold');
						watchEffect(() => {
							latestBold = bold;
						});
						return () =>
							h('section', {
								ref: runtime.editableRef,
								'data-editor-clone-vue-editor': '',
								'data-probe': 'vue-host',
							});
					},
				});
				app.mount(container);
				await nextTick();

				await waitFor(() => expect(readyEditor).toBeTruthy());
				await waitFor(() => expect(latestBold?.exists.value).toBe(true));

				expect(typeof EditorCloneVueEditor).toBe('object');
				const host = container.querySelector('[data-editor-clone-vue-editor]') as HTMLElement;
				expect(host.tagName).toBe('SECTION');
				expect(host.getAttribute('aria-label')).toBe('Vue document body');

				selectTextRange(readyEditor!, 0, 5);
				latestBold!.execute();
				expect(readyEditor!.getData()).toBe('<p><strong>Hello</strong> Vue</p>');
			} finally {
				app?.unmount();
			}

			await waitFor(() => expect(destroyedEditor).toBe(readyEditor));
			expect(readyEditor!.editableElement).toBeNull();
		},
	},
];

test.describe(`P21 browser feature matrix (${P21_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= P21_FEATURE_ROUNDS; round++) {
		const suffix = featureRoundSuffix(round, P21_FEATURE_ROUNDS);

		for (const probe of P21_BROWSER_MATRIX) {
			test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}${suffix}`, async ({ page }) => {
				await probe.run(page);
			});
		}
	}
});
