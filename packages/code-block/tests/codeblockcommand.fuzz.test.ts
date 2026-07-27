// SPDX-License-Identifier: MIT
// Property-based fuzz for the codeBlock command.
//
// Oracle: TOGGLE IDEMPOTENCE — applying the command an even number of times
// must produce the original document; an odd number must produce a code block.
// Oracle: ATTRIBUTE CLEANUP — toggling back must drop `language`, `codeTitle`
// and `codeLineNumbers` so the result re-serialises cleanly.
//
// This is the kind of oracle that catches the previous shipped regression
// (`<pre>` stuck after toggle-off) without enumerating tag names. We compare
// model-tree shapes (block names) and HTML round-trips, not raw strings.

import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

function blockNamesOf(editor: { model: { getRoot(name: string): model.RootElement | null } }): string[] {
	const root = editor.model.getRoot('main')!;
	const names: string[] = [];
	for (const child of root.getChildren()) {
		if (child instanceof model.Element) names.push(child.name);
	}
	return names;
}

function selectFirstBlock(editor: { model: { change(fn: (w: model.Writer) => void): void; getRoot(name: string): model.RootElement | null } }) {
	editor.model.change(writer => {
		const root = editor.model.getRoot('main')!;
		if (root.childCount === 0) return;
		writer.setSelection(writer.createRangeIn(root.getChild(0) as model.Element));
	});
}

describe('CodeBlockCommand fuzz: toggle idempotence', () => {
	it('odd toggles end as codeBlock, even toggles end as paragraph (1..20 iterations × 50 seeds)', async () => {
		await fc.assert(
			fc.asyncProperty(
				fc.integer({ min: 1, max: 20 }),
				fc.stringMatching(/^[\x20-\x7E\u4e00-\u9fff]{1,40}$/),
				async (toggleCount, text) => {
					const editor = await TestEditor.create();
					try {
						editor.setData(`<p>${text.replace(/[<>&]/g, '_')}</p>`);
						for (let i = 0; i < toggleCount; i++) {
							selectFirstBlock(editor);
							editor.execute('codeBlock');
						}
						const names = blockNamesOf(editor);
						expect(names).toHaveLength(1);
						if (toggleCount % 2 === 1) {
							expect(names[0]).toBe('codeBlock');
						} else {
							expect(names[0]).toBe('paragraph');
						}

						// HTML round-trip: setData(getData()) must yield identical block shape.
						const html = editor.getData();
						const editor2 = await TestEditor.create();
						editor2.setData(html);
						expect(blockNamesOf(editor2)).toEqual(names);
						await editor2.destroy();
					} finally {
						await editor.destroy();
					}
				},
			),
			{ numRuns: 50 },
		);
	});

	it('toggling back to paragraph clears codeBlock-only attributes (language/codeTitle/codeLineNumbers)', async () => {
		await fc.assert(
			fc.asyncProperty(
				fc.constantFrom('javascript', 'typescript', 'python', 'bash', 'plaintext'),
				fc.string({ minLength: 0, maxLength: 30 }),
				fc.boolean(),
				async (language, title, lineNumbers) => {
					const editor = await TestEditor.create();
					try {
						editor.setData('<p>let x = 1;</p>');
						selectFirstBlock(editor);
						editor.execute('codeBlock', { language });
						// Set metadata on the code block.
						editor.execute('codeBlockMetadata', { title: title || null, lineNumbers });

						// Toggle off.
						selectFirstBlock(editor);
						editor.execute('codeBlock');

						const root = editor.model.getRoot('main')!;
						const block = root.getChild(0) as model.Element;
						expect(block.name).toBe('paragraph');
						expect(block.hasAttribute('language')).toBe(false);
						expect(block.hasAttribute('codeTitle')).toBe(false);
						expect(block.hasAttribute('codeLineNumbers')).toBe(false);

						// Round-trip cleanliness.
						const html = editor.getData();
						expect(html).not.toContain('<pre');
						expect(html).not.toContain('data-code-title');
						expect(html).not.toContain('data-code-line-numbers');
					} finally {
						await editor.destroy();
					}
				},
			),
			{ numRuns: 30 },
		);
	});

	it('passing an explicit language to an already-code-block does NOT toggle off, it switches language', async () => {
		const editor = await TestEditor.create();
		try {
			editor.setData('<p>code</p>');
			selectFirstBlock(editor);
			editor.execute('codeBlock', { language: 'python' });
			selectFirstBlock(editor);
			editor.execute('codeBlock', { language: 'rust' });

			const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
			expect(block.name).toBe('codeBlock');
			// rust is not in the default language list, normalises to plaintext; what we
			// assert here is the non-toggle-off behavior, not the specific value.
			expect(block.hasAttribute('language')).toBe(true);
		} finally {
			await editor.destroy();
		}
	});

	it('preserves the text content across N toggles (no data loss)', async () => {
		await fc.assert(
			fc.asyncProperty(
				fc.integer({ min: 1, max: 12 }),
				fc.stringMatching(/^[\x20-\x7E\u4e00-\u9fff ]{1,60}$/),
				async (toggleCount, text) => {
					const editor = await TestEditor.create();
					try {
						const sanitized = text.replace(/[<>&]/g, '_');
						editor.setData(`<p>${sanitized}</p>`);
						for (let i = 0; i < toggleCount; i++) {
							selectFirstBlock(editor);
							editor.execute('codeBlock');
						}
						const root = editor.model.getRoot('main')!;
						let collected = '';
						for (const child of root.getChildren()) {
							if (child instanceof model.Element) {
								for (const inner of child.getChildren()) {
									if (inner instanceof model.Text) collected += inner.data;
								}
							}
						}
						expect(collected).toBe(sanitized);
					} finally {
						await editor.destroy();
					}
				},
			),
			{ numRuns: 50 },
		);
	});
});
