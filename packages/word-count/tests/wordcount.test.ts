// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { ParagraphEditing, TestEditor, WordCount } from './_helpers.js';

describe('WordCount', () => {
	it('exposes observable initial stats after editor bootstrap', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello café 👩‍💻</p>' });
		const wordCount = editor.plugins.get('WordCount') as WordCount;

		expect(wordCount.words).toBe(2);
		expect(wordCount.characters).toBe(12);
		expect(wordCount.get('words')).toBe(2);
		expect(wordCount.get('characters')).toBe(12);
		await editor.destroy();
	});

	it('updates stats on model data changes without counting markup', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello</p><p>world</p>' });
		const wordCount = editor.plugins.get('WordCount') as WordCount;

		expect(wordCount.words).toBe(2);
		expect(wordCount.characters).toBe(10);

		editor.setData('<p><strong>Bold</strong> and plain.</p>');
		expect(wordCount.words).toBe(3);
		expect(wordCount.characters).toBe(15);
		await editor.destroy();
	});

	it('row 11585 / reference-editor#11918: can count each Enter-created block boundary as configured characters', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello</p><p>world</p><p></p>',
			wordCount: { countEnterAs: 2 },
		});
		const wordCount = editor.plugins.get('WordCount') as WordCount;

		expect(wordCount.words).toBe(2);
		expect(wordCount.characters).toBe(14);

		editor.setData('<p>A</p><p>B</p>');
		expect(wordCount.words).toBe(2);
		expect(wordCount.characters).toBe(4);
		await editor.destroy();
	});

	it('row 12054 / reference-editor#12583: exposes and renders paragraph count statistics', async () => {
		const updates: Array<Record<string, number>> = [];
		const editor = await TestEditor.create({
			initialData: '<p>One</p><p></p><p>Three</p>',
			wordCount: { onUpdate: stats => updates.push(stats as unknown as Record<string, number>) },
		});
		const wordCount = editor.plugins.get('WordCount') as WordCount & { readonly paragraphs: number };

		expect(wordCount.paragraphs).toBe(3);
		expect(wordCount.get('paragraphs')).toBe(3);
		expect(updates.at(-1)).toMatchObject({ words: 2, characters: 8, paragraphs: 3 });

		const view = editor.ui.componentFactory.create('wordCount');
		view.render();
		expect(view.element?.textContent).toContain('Paragraphs: 3');

		editor.setData('<p>One</p>');
		expect(wordCount.paragraphs).toBe(1);
		expect(view.element?.textContent).toContain('Paragraphs: 1');

		await editor.destroy();
	});

	it('preserves inline text adjacency while separating structural containers for words', async () => {
		const editor = await TestEditor.create({ initialData: '<p>foo<strong>bar</strong></p><p>baz</p>' });
		const wordCount = editor.plugins.get('WordCount') as WordCount;

		expect(wordCount.words).toBe(2);
		expect(wordCount.characters).toBe(9);
		await editor.destroy();
	});

	it('counts Katakana/CJK word-count units across paragraph boundaries (#6464)', async () => {
		const editor = await TestEditor.create({
			initialData:
				'<p>信条</p>' +
				'<p>スーパービジョンでは、喜びある活動がその人だからこその能力発揮と社会貢献につながる方向に向いた指導を信条にしていま</p>',
		});
		const wordCount = editor.plugins.get('WordCount') as WordCount;

		expect(wordCount.words).toBe(59);
		await editor.destroy();
	});

	it('fires onUpdate for the initial document and subsequent changes', async () => {
		const onUpdate = vi.fn();
		const editor = await TestEditor.create({ initialData: '<p>one</p>', wordCount: { onUpdate } });
		expect(onUpdate).toHaveBeenLastCalledWith({ words: 1, characters: 3, paragraphs: 1 });

		editor.setData('<p>one two</p>');
		expect(onUpdate).toHaveBeenLastCalledWith({ words: 2, characters: 7, paragraphs: 1 });
		await editor.destroy();
	});

	it('registers a UI component and keeps it bound to plugin stats', async () => {
		const editor = await TestEditor.create({ initialData: '<p>one</p>' });
		expect(editor.ui.componentFactory.has('wordCount')).toBe(true);

		const view = editor.ui.componentFactory.create('wordCount');
		view.render();
		expect(view.element?.textContent).toContain('Words: 1');
		expect(view.element?.textContent).toContain('Characters: 3');

		editor.setData('<p>one two</p>');
		expect(view.element?.textContent).toContain('Words: 2');
		expect(view.element?.textContent).toContain('Characters: 7');
		await editor.destroy();
	});

	it('appends a renderable container when configured', async () => {
		const container = document.createElement('aside');
		const editor = await TestEditor.create({
			initialData: '<p>one two</p>',
			wordCount: { container, displayCharacters: false },
		});

		expect(container.querySelector('.ck-word-count')).toBeTruthy();
		expect(container.textContent).toContain('Words: 2');
		expect(container.textContent).not.toContain('Characters:');
		await editor.destroy();
		expect(container.querySelector('.ck-word-count')).toBeNull();
	});

	it('updates when text is inserted through a model batch', async () => {
		const editor = await TestEditor.create({ initialData: '<p>one</p>' }, [ParagraphEditing, WordCount]);
		const wordCount = editor.plugins.get('WordCount') as WordCount;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.insertText(' two', paragraph, 'end'));
		expect(wordCount.words).toBe(2);
		expect(wordCount.characters).toBe(7);
		await editor.destroy();
	});

	it('defers expensive refreshes for large documents', async () => {
		vi.useFakeTimers();
		const editor = await TestEditor.create({ initialData: '<p>one</p>' }, [ParagraphEditing, WordCount]);
		const wordCount = editor.plugins.get('WordCount') as WordCount;
		const large = Array.from({ length: 120 }, (_, index) => `<p>row ${index}</p>`).join('');

		try {
			editor.setData(large);

			expect(wordCount.words).toBe(1);
			expect(wordCount.characters).toBe(3);

			await vi.advanceTimersByTimeAsync(20);

			expect(wordCount.words).toBe(240);
			expect(wordCount.characters).toBe(730);
		} finally {
			vi.useRealTimers();
			await editor.destroy();
		}
	});
});
