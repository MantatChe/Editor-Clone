// SPDX-License-Identifier: MIT

import { createApp, defineComponent, h, nextTick, shallowRef, type App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { ParagraphEditing } from '@editor-clone/paragraph';
import type { HeadlessEditor } from '@editor-clone/headless-editor';
import {
	HeadlessEditorEditable,
	useHeadlessCommandState,
	useHeadlessEditorContent,
	useHeadlessSelectionState,
} from '../src/index.js';

const TEST_PLUGINS = [ParagraphEditing, BoldEditing] as const;

describe('Vue P21-S03 adapter', () => {
	let app: App<Element> | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(() => {
		app?.unmount();
		app = null;
		container?.remove();
		container = null;
		document.body.innerHTML = '';
	});

	it('mounts a headless editor, exposes composables, and destroys on unmount', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		const readyEditors: HeadlessEditor[] = [];
		const contentChanges: string[] = [];
		const commandChanges: unknown[] = [];
		let destroyed = false;

		const Harness = defineComponent({
			setup() {
				const editor = shallowRef<HeadlessEditor | null>(null);
				const data = useHeadlessEditorContent(editor);
				const bold = useHeadlessCommandState('bold', editor);
				const selection = useHeadlessSelectionState(editor);

				return () =>
					h('section', [
						h(HeadlessEditorEditable, {
							initialData: '<p>Vue adapter</p>',
							config: { plugins: TEST_PLUGINS },
							mountOptions: { ariaLabel: 'Vue editable' },
							watchCommands: ['bold'],
							onReady: (created: HeadlessEditor) => {
								readyEditors.push(created);
								editor.value = created;
							},
							onAfterDestroy: () => {
								destroyed = true;
							},
							onChange: (event: { data: string }) => contentChanges.push(event.data),
							onCommandStateChange: (event: { value: unknown }) => commandChanges.push(event.value),
						}),
						h('output', { id: 'data' }, data.value),
						h('output', { id: 'bold' }, String(bold.value?.value ?? null)),
						h('output', { id: 'selection' }, String(selection.value?.anchorOffset ?? 'none')),
					]);
			},
		});

		app = createApp(Harness);
		app.mount(container);
		await waitFor(() => readyEditors.length === 1);
		const editor = readyEditors[0]!;

		expect(container.querySelector('[data-editor-clone-vue-editable="true"]')).toBeTruthy();
		expect(container.querySelector('[role="toolbar"], .ck-toolbar')).toBeNull();
		expect(container.querySelector('[aria-label="Vue editable"]')?.textContent).toContain('Vue adapter');
		expect(container.querySelector('#data')?.textContent).toContain('<p>Vue adapter</p>');
		expect(container.querySelector('#bold')?.textContent).toBe('false');

		editor.setData('<p>Changed from Vue composable</p>');
		await nextTick();
		expect(container.querySelector('#data')?.textContent).toContain('<p>Changed from Vue composable</p>');
		expect(contentChanges).toContain('<p>Changed from Vue composable</p>');

		editor.execute('bold');
		await nextTick();
		expect(container.querySelector('#bold')?.textContent).toBe('true');
		expect(commandChanges).toContain(true);
		expect(container.querySelector('#selection')?.textContent).not.toBe('none');

		app.unmount();
		await waitFor(() => destroyed);
		expect(editor.isEditableMounted).toBe(false);
	});
});

async function waitFor(assertion: () => boolean): Promise<void> {
	for (let i = 0; i < 25; i += 1) {
		if (assertion()) return;
		await new Promise(resolve => setTimeout(resolve, 0));
	}
	expect(assertion()).toBe(true);
}
