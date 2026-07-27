// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { ComponentFactory } from '@editor-clone/ui';
import { Clipboard, type ClipboardAccessResult } from '../src/index.js';
import { TestEditor } from './_helpers.js';

class ToolbarTestEditor extends Editor {
	readonly ui: {
		readonly componentFactory: ComponentFactory;
		readonly view: { readonly element: HTMLElement };
	};

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		const element = document.createElement('section');
		document.body.appendChild(element);
		this.ui = {
			componentFactory: new ComponentFactory(this.locale),
			view: { element },
		};
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Clipboard],
	): Promise<ToolbarTestEditor> {
		const editor = new ToolbarTestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}

	override async destroy(): Promise<void> {
		this.ui.view.element.remove();
		await super.destroy();
	}
}

describe('reverse row 29743: browser Clipboard API toolbar access', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('pastes plain text through the public paste command instead of rejecting direct clipboard access', async () => {
		const readText = vi.fn().mockResolvedValue('from browser clipboard');
		vi.stubGlobal('navigator', { clipboard: { readText } });
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		const result = (await editor.execute('paste')) as ClipboardAccessResult;

		expect(readText).toHaveBeenCalledTimes(1);
		expect(result).toEqual({ status: 'success', method: 'text' });
		expect(editor.getData()).toBe('<p>from browser clipboard</p>');
		await editor.destroy();
	});

	it('prefers rich HTML from the modern Clipboard API and keeps plain text as the payload fallback', async () => {
		const read = vi.fn().mockResolvedValue([
			{
				types: ['text/html', 'text/plain'],
				getType: vi.fn(async (type: string) => ({
					text: async () => (type === 'text/html' ? '<p>rich clipboard</p>' : 'rich clipboard'),
				})),
			},
		]);
		vi.stubGlobal('navigator', { clipboard: { read } });
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		const result = (await editor.execute('paste')) as ClipboardAccessResult;

		expect(read).toHaveBeenCalledTimes(1);
		expect(result).toEqual({ status: 'success', method: 'html' });
		expect(editor.getData()).toBe('<p>rich clipboard</p>');
		await editor.destroy();
	});

	it('reports denied browser permission without throwing or mutating editor data', async () => {
		const error = new DOMException('Read permission denied', 'NotAllowedError');
		vi.stubGlobal('navigator', { clipboard: { readText: vi.fn().mockRejectedValue(error) } });
		const editor = await TestEditor.create({ initialData: '<p>safe</p>' }, [Paragraph, Clipboard]);
		const failure = vi.fn();
		editor.on('clipboardAccess:failed', failure);

		const result = (await editor.execute('paste')) as ClipboardAccessResult;

		expect(result).toEqual({ status: 'failed', reason: 'permission-denied', error });
		expect(failure).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ operation: 'paste', reason: 'permission-denied', error }),
		);
		expect(editor.getData()).toBe('<p>safe</p>');
		await editor.destroy();
	});

	it('provides a paste toolbar button and an actionable permission dialog when the browser denies access', async () => {
		vi.stubGlobal('navigator', {
			clipboard: {
				readText: vi.fn().mockRejectedValue(new DOMException('Read permission denied', 'NotAllowedError')),
			},
		});
		const editor = await ToolbarTestEditor.create({ initialData: '<p>safe</p>' });
		const button = editor.ui.componentFactory.create('paste');
		button.render();
		editor.ui.view.element.appendChild(button.element!);

		button.element!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
		await vi.waitFor(() => {
			expect(editor.ui.view.element.querySelector('[data-editor-clone-clipboard-access-dialog]')).not.toBeNull();
		});

		const dialog = editor.ui.view.element.querySelector<HTMLElement>('[data-editor-clone-clipboard-access-dialog]')!;
		expect(dialog.getAttribute('role')).toBe('dialog');
		expect(dialog.getAttribute('aria-modal')).toBe('true');
		expect(dialog.textContent).toContain('Allow clipboard permission');
		expect(dialog.textContent).toContain('Ctrl+V');
		await editor.destroy();
	});
});
