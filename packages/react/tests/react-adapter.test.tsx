// SPDX-License-Identifier: MIT

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { ParagraphEditing } from '@editor-clone/paragraph';
import type { HeadlessEditor } from '@editor-clone/headless-editor';
import {
	EditorCloneReactEditor,
	HeadlessEditorEditable,
	useHeadlessCommandState,
	useHeadlessEditorContent,
	useHeadlessSelectionState,
} from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEST_PLUGINS = [ParagraphEditing, BoldEditing] as const;

describe('React P21-S02 adapter', () => {
	let container: HTMLDivElement | null = null;
	let root: Root | null = null;

	afterEach(async () => {
		if (root) {
			await act(async () => {
				root?.unmount();
			});
		}
		root = null;
		container?.remove();
		container = null;
		document.body.innerHTML = '';
	});

	it('mounts a headless editor, exposes hooks, and destroys on unmount', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		root = createRoot(container);
		const readyEditors: HeadlessEditor[] = [];
		const contentChanges: string[] = [];
		const commandChanges: unknown[] = [];
		let destroyed = false;

		function Harness(): React.ReactElement {
			const [editor, setEditor] = React.useState<HeadlessEditor | null>(null);
			const data = useHeadlessEditorContent(editor);
			const bold = useHeadlessCommandState('bold', editor);
			const selection = useHeadlessSelectionState(editor);

			return (
				<section>
					<HeadlessEditorEditable
						initialData="<p>React adapter</p>"
						config={{ plugins: TEST_PLUGINS }}
						mountOptions={{ ariaLabel: 'React editable' }}
						onReady={created => {
							readyEditors.push(created);
							setEditor(created);
						}}
						onAfterDestroy={() => {
							destroyed = true;
						}}
						onChange={event => contentChanges.push(event.data)}
						onCommandStateChange={event => commandChanges.push(event.value)}
						watchCommands={['bold']}
					/>
					<output id="data">{data}</output>
					<output id="bold">{String(bold?.value ?? null)}</output>
					<output id="selection">{selection?.anchorOffset ?? 'none'}</output>
				</section>
			);
		}

		await act(async () => {
			root!.render(<Harness />);
		});
		await waitFor(() => readyEditors.length === 1);
		const editor = readyEditors[0]!;

		expect(container.querySelector('[data-editor-clone-react-editable="true"]')).toBeTruthy();
		expect(container.querySelector('[role="toolbar"], .ck-toolbar')).toBeNull();
		expect(container.querySelector('[aria-label="React editable"]')?.textContent).toContain('React adapter');
		expect(container.querySelector('#data')?.textContent).toContain('<p>React adapter</p>');
		expect(container.querySelector('#bold')?.textContent).toBe('false');

		await act(async () => {
			editor.setData('<p>Changed from hook</p>');
			await flushMicrotasks();
		});
		expect(container.querySelector('#data')?.textContent).toContain('<p>Changed from hook</p>');
		expect(contentChanges).toContain('<p>Changed from hook</p>');

		await act(async () => {
			editor.execute('bold');
			await flushMicrotasks();
		});
		expect(container.querySelector('#bold')?.textContent).toBe('true');
		expect(commandChanges).toContain(true);
		expect(container.querySelector('#selection')?.textContent).not.toBe('none');

		await act(async () => {
			root?.unmount();
		});
		await waitFor(() => destroyed);
		expect(editor.isEditableMounted).toBe(false);
	});

	it('rows 14108/14122 / reference-editor#15783/#15803: editor component is valid JSX and forwards style props', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		root = createRoot(container);
		const readyEditors: HeadlessEditor[] = [];

		function Harness(): React.ReactElement {
			return (
				<EditorCloneReactEditor
					as="section"
					initialData="<p>Styled JSX editor</p>"
					ariaLabel="Styled React editor"
					style={{ height: '50vh', minHeight: '240px' }}
					className="react-editor-shell"
					onReady={editor => {
						readyEditors.push(editor);
					}}
				/>
			);
		}

		await act(async () => {
			root!.render(<Harness />);
		});
		await waitFor(() => readyEditors.length === 1);
		const readyEditor = readyEditors[0]!;
		const host = container.querySelector<HTMLElement>('[data-editor-clone-react-editor]')!;

		expect(host.tagName.toLowerCase()).toBe('section');
		expect(host.className).toContain('react-editor-shell');
		expect(host.style.height).toBe('50vh');
		expect(host.style.minHeight).toBe('240px');
		expect(host.getAttribute('aria-label')).toBe('Styled React editor');
		expect(host.textContent).toContain('Styled JSX editor');
		expect(readyEditor.editableElement).toBe(host);
	});
});

function flushMicrotasks(): Promise<void> {
	return Promise.resolve();
}

async function waitFor(assertion: () => boolean): Promise<void> {
	for (let i = 0; i < 25; i += 1) {
		if (assertion()) return;
		await new Promise(resolve => setTimeout(resolve, 0));
	}
	expect(assertion()).toBe(true);
}
