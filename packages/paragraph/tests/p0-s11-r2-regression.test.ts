// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	ParagraphEditing,
	TestEditor,
	__resetPostFixerBlockInspectionCount,
	postFixerBlockInspectionCount,
} from './_helpers.js';

type DocumentInternals = { _postFixers?: unknown[] };

describe('P0-S11 r2 regressions — paragraph', () => {
	it('audit perf P1: single-char insert inspects at most five blocks in a 1000-paragraph doc', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			for (let i = 0; i < 1000; i++) {
				const paragraph = writer.createElement('paragraph');
				writer.append(paragraph, root);
				writer.insertText(`p${i}`, paragraph, 0);
			}
		});

		__resetPostFixerBlockInspectionCount();
		const lastParagraph = root.getChild(999) as model.Element;
		editor.model.change(writer => {
			writer.insertText('x', lastParagraph, 'end');
		});

		expect(postFixerBlockInspectionCount).toBeLessThanOrEqual(5);
		await editor.destroy();
	});

	it('audit arch M1: destroy unregisters paragraph post-fixer', async () => {
		const baselineEditor = await TestEditor.create({}, []);
		const baselineDoc = baselineEditor.model as model.Document & DocumentInternals;
		const baselinePostFixerCount = baselineDoc._postFixers?.length ?? 0;
		await baselineEditor.destroy();

		const editor = await TestEditor.create({}, [ParagraphEditing]);
		const doc = editor.model as model.Document & DocumentInternals;
		expect(doc._postFixers?.length).toBe(baselinePostFixerCount + 1);
		await editor.destroy();
		expect(doc._postFixers?.length).toBe(0);
	});
});
