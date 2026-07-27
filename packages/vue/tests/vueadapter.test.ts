// SPDX-License-Identifier: MIT

import { createApp, h, nextTick, watchEffect, type App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import { EditorCloneVueEditor, useEditorCloneCommand, useEditorCloneEditor } from '../src/index.js';
import type { HeadlessEditor } from '@editor-clone/headless-editor';

const delay = () => new Promise(resolve => setTimeout(resolve, 0));

async function waitFor(assertion: () => void | boolean): Promise<void> {
	let lastError: unknown;
	for (let i = 0; i < 30; i++) {
		try {
			const result = assertion();
			if (result !== false) return;
		} catch (error) {
			lastError = error;
		}
		await nextTick();
		await delay();
	}
	if (lastError) throw lastError;
	throw new Error('waitFor timed out');
}

function selectedFirstWord(editor: HeadlessEditor): void {
	const root = editor.model.getRoot('main')!;
	const paragraph = root.getChild(0)! as never;
	editor.model.change(writer => {
		writer.setSelection(
			writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
		);
	});
}

describe('Vue adapter', () => {
	let app: App<Element> | null = null;
	let container: HTMLElement | null = null;

	afterEach(() => {
		app?.unmount();
		app = null;
		container = null;
	});

	it('mounts a headless editor into a Vue-owned host and destroys it on unmount', async () => {
		container = document.createElement('div');
		const changes: string[] = [];
		let readyEditor: HeadlessEditor | null = null;
		let destroyedEditor: HeadlessEditor | null = null;

		app = createApp({
			render: () =>
				h(EditorCloneVueEditor, {
					initialData: '<p>Hello Vue</p>',
					ariaLabel: 'Vue document body',
					onReady: (editor: HeadlessEditor) => {
						readyEditor = editor;
					},
					onChange: (data: string) => {
						changes.push(data);
					},
					onDestroy: (editor: HeadlessEditor) => {
						destroyedEditor = editor;
					},
				}),
		});
		app.mount(container);

		await waitFor(() => expect(readyEditor).toBeTruthy());
		const host = container.querySelector('[data-editor-clone-vue-editor]') as HTMLElement;

		expect(host.getAttribute('aria-label')).toBe('Vue document body');
		expect(host.innerHTML).toContain('Hello Vue');

		readyEditor!.setData('<p>Changed from Vue test</p>');
		expect(changes.at(-1)).toBe('<p>Changed from Vue test</p>');

		app.unmount();
		await waitFor(() => expect(destroyedEditor).toBe(readyEditor));
		await waitFor(() => expect(readyEditor!.editableElement).toBeNull());

		expect(destroyedEditor).toBe(readyEditor);
		expect(readyEditor!.editableElement).toBeNull();
		app = null;
	});

	it('row 13475 / reference-editor#14816: keeps v-for editor instances isolated by keyed initial data', async () => {
		container = document.createElement('div');
		const docs = [
			{ id: 'alpha', html: '<p>Alpha document</p>' },
			{ id: 'beta', html: '<p>Beta document</p>' },
			{ id: 'gamma', html: '<p>Gamma document</p>' },
		];
		const readyById = new Map<string, HeadlessEditor>();

		app = createApp({
			render: () =>
				h(
					'section',
					{},
					docs.map(doc =>
						h(EditorCloneVueEditor, {
							key: doc.id,
							'data-doc-id': doc.id,
							initialData: doc.html,
							onReady: (editor: HeadlessEditor) => readyById.set(doc.id, editor),
						}),
					),
				),
		});
		app.mount(container);

		await waitFor(() => expect(readyById.size).toBe(3));

		for (const doc of docs) {
			const host = container.querySelector(`[data-doc-id="${doc.id}"]`) as HTMLElement | null;
			expect(host?.innerHTML).toContain(doc.html.replace(/<\/?p>/g, ''));
			expect(readyById.get(doc.id)?.getData()).toBe(doc.html);
		}

		readyById.get('alpha')!.setData('<p>Alpha changed</p>');

		expect(readyById.get('alpha')!.getData()).toBe('<p>Alpha changed</p>');
		expect(readyById.get('beta')!.getData()).toBe('<p>Beta document</p>');
		expect(readyById.get('gamma')!.getData()).toBe('<p>Gamma document</p>');
	});

	it('exposes command state and command execution through composables', async () => {
		container = document.createElement('div');
		let readyEditor: HeadlessEditor | null = null;
		let latestBold: ReturnType<typeof useEditorCloneCommand> | null = null;

		app = createApp({
			setup() {
				const runtime = useEditorCloneEditor({ initialData: '<p>Hello world</p>' });
				const bold = useEditorCloneCommand(runtime.editor, 'bold');
				watchEffect(() => {
					if (runtime.editor.value) readyEditor = runtime.editor.value;
					latestBold = bold;
				});
				return () => h('div', { ref: runtime.editableRef, 'data-probe': '' });
			},
		});
		app.mount(container);

		await waitFor(() => expect(readyEditor).toBeTruthy());
		await waitFor(() => expect(latestBold?.exists.value).toBe(true));

		selectedFirstWord(readyEditor!);
		latestBold!.execute();

		expect(readyEditor!.getData()).toBe('<p><strong>Hello</strong> world</p>');
	});
});
