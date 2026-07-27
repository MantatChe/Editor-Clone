// @vitest-environment happy-dom
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor, Plugin, type EditorCreateConfig } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Mentions } from '../src/index.js';

describe('reverse exact row 29817 — autocomplete loading state', () => {
	const editors: TestEditor[] = [];

	afterEach(async () => {
		await Promise.all(editors.splice(0).map(editor => editor.destroy()));
		document.body.replaceChildren();
	});

	it('shows an accessible loading indicator while an async mention feed is pending', async () => {
		const pending = deferred<readonly string[]>();
		const editor = await TestEditor.create({
			mention: {
				feeds: [
					{
						marker: '@',
						feed: vi.fn(() => pending.promise),
						loadingText: 'Finding people',
					},
				],
			},
		});
		editors.push(editor);

		typeMentionQuery(editor, '@al');

		const panel = document.querySelector<HTMLElement>('.editor-mention-panel');
		expect(panel?.style.display).toBe('block');
		expect(panel?.getAttribute('aria-busy')).toBe('true');
		expect(panel?.querySelector('[data-editor-mention-state="loading"]')?.textContent).toContain('Finding people');

		pending.resolve(['Alice']);
		await flushAsync();

		expect(panel?.getAttribute('aria-busy')).toBe('false');
		expect(panel?.querySelector('[data-editor-mention-state="loading"]')).toBeNull();
		expect(panel?.querySelector('[role="option"]')?.textContent).toBe('Alice');
	});

	it('clears loading state and exposes an error status when the feed rejects', async () => {
		const pending = deferred<readonly string[]>();
		const editor = await TestEditor.create({
			mention: {
				feeds: [
					{
						marker: '@',
						feed: () => pending.promise,
						errorText: 'People lookup failed',
					},
				],
			},
		});
		editors.push(editor);

		typeMentionQuery(editor, '@al');
		pending.reject(new Error('network unavailable'));
		await flushAsync();

		const panel = document.querySelector<HTMLElement>('.editor-mention-panel');
		expect(panel?.getAttribute('aria-busy')).toBe('false');
		expect(panel?.querySelector('[data-editor-mention-state="loading"]')).toBeNull();
		expect(panel?.querySelector('[data-editor-mention-state="error"]')?.textContent).toContain(
			'People lookup failed',
		);
	});

	it('does not let a stale request replace the current query loading state or results', async () => {
		const first = deferred<readonly string[]>();
		const second = deferred<readonly string[]>();
		const feed = vi
			.fn<(query: string) => Promise<readonly string[]>>()
			.mockReturnValueOnce(first.promise)
			.mockReturnValueOnce(second.promise);
		const editor = await TestEditor.create({
			mention: { feeds: [{ marker: '@', feed }] },
		});
		editors.push(editor);

		typeMentionQuery(editor, '@a');
		typeMentionQuery(editor, '@al');
		first.resolve(['Stale']);
		await flushAsync();

		const panel = document.querySelector<HTMLElement>('.editor-mention-panel');
		expect(panel?.getAttribute('aria-busy')).toBe('true');
		expect(panel?.textContent).not.toContain('Stale');

		second.resolve(['Alice']);
		await flushAsync();
		expect(panel?.getAttribute('aria-busy')).toBe('false');
		expect(panel?.querySelector('[role="option"]')?.textContent).toBe('Alice');
	});
});

class TestBlockEditing extends Plugin {
	static override readonly pluginName = 'TestBlockEditing';

	override init(): void {
		this.editor.model.schema.register('paragraph', { inheritAllFrom: '$block' });
		this.editor.conversion.for('dataDowncast').elementToElement({ model: 'paragraph', view: 'p' });
		this.editor.conversion.for('editingDowncast').elementToElement({ model: 'paragraph', view: 'p' });
	}
}

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([TestBlockEditing, Mentions]);
		return editor;
	}
}

function typeMentionQuery(editor: TestEditor, value: string): void {
	const root = editor.model.getRoot('main')!;
	editor.model.change(writer => {
		writer.remove(writer.createRangeIn(root));
		const paragraph = writer.createElement('paragraph');
		writer.append(paragraph, root);
		writer.insertText(value, paragraph, 0);
		writer.setSelection(model.Position.fromParentAndOffset(paragraph, value.length));
	});
}

function deferred<T>(): {
	promise: Promise<T>;
	resolve: (value: T) => void;
	reject: (reason: unknown) => void;
} {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((resolvePromise, rejectPromise) => {
		resolve = resolvePromise;
		reject = rejectPromise;
	});
	return { promise, resolve, reject };
}

async function flushAsync(): Promise<void> {
	await Promise.resolve();
	await new Promise(resolve => setTimeout(resolve, 0));
}
