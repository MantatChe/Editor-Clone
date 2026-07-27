// SPDX-License-Identifier: MIT

import { act } from 'react';
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { EditorCloneReactEditor, useEditorCloneCommand, useEditorCloneEditor } from '../src/index.js';
import type { HeadlessEditor } from '@editor-clone/headless-editor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
		await act(async () => {
			await delay();
		});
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

describe('React adapter', () => {
	let mountedRoot: Root | null = null;

	afterEach(() => {
		if (!mountedRoot) return;
		act(() => {
			mountedRoot?.unmount();
		});
		mountedRoot = null;
	});

	it('mounts a headless editor into a React-owned host and destroys it on unmount', async () => {
		const container = document.createElement('div');
		const changes: string[] = [];
		let readyEditor: HeadlessEditor | null = null;
		let destroyedEditor: HeadlessEditor | null = null;

		mountedRoot = createRoot(container);
		await act(async () => {
			mountedRoot!.render(
				React.createElement(EditorCloneReactEditor, {
					initialData: '<p>Hello React</p>',
					ariaLabel: 'React document body',
					onReady: editor => {
						readyEditor = editor;
					},
					onChange: data => {
						changes.push(data);
					},
					onDestroy: editor => {
						destroyedEditor = editor;
					},
				}),
			);
		});

		await waitFor(() => expect(readyEditor).toBeTruthy());
		const host = container.querySelector('[data-editor-clone-react-editor]') as HTMLElement;

		expect(host.getAttribute('aria-label')).toBe('React document body');
		expect(host.innerHTML).toContain('Hello React');

		act(() => {
			readyEditor!.setData('<p>Changed from React test</p>');
		});

		expect(changes.at(-1)).toBe('<p>Changed from React test</p>');

		await act(async () => {
			mountedRoot!.unmount();
			await delay();
		});
		mountedRoot = null;

		expect(destroyedEditor).toBe(readyEditor);
		expect(readyEditor!.editableElement).toBeNull();
	});

	it('exposes command state and command execution through hooks', async () => {
		const container = document.createElement('div');
		let readyEditor: HeadlessEditor | null = null;
		let latestBold: ReturnType<typeof useEditorCloneCommand> | null = null;

		function Probe() {
			const runtime = useEditorCloneEditor({ initialData: '<p>Hello world</p>' });
			const bold = useEditorCloneCommand(runtime.editor, 'bold');
			React.useEffect(() => {
				if (runtime.editor) readyEditor = runtime.editor;
				latestBold = bold;
			}, [bold, runtime.editor]);
			return React.createElement('div', { ref: runtime.editableRef, 'data-probe': '' });
		}

		mountedRoot = createRoot(container);
		await act(async () => {
			mountedRoot!.render(React.createElement(Probe));
		});
		await waitFor(() => expect(readyEditor).toBeTruthy());
		await waitFor(() => expect(latestBold?.exists).toBe(true));

		selectedFirstWord(readyEditor!);
		act(() => {
			latestBold!.execute();
		});

		expect(readyEditor!.getData()).toBe('<p><strong>Hello</strong> world</p>');
	});
});
