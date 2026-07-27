// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Undo } from '../../undo/dist/index.js';
import { suggestionMarkerName, TrackChanges } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16205 / reference-editor#19916', () => {
	it('restores the deletion marker range after accept followed by undo', async () => {
		const editor = await TestEditor.create({ initialData: '<p>one</p><p>two</p><p>three</p>' }, [
			Paragraph,
			TrackChanges,
			Undo,
		]);
		try {
			const root = editor.model.getRoot('main')!;
			const first = root.getChild(0) as model.Element;
			const third = root.getChild(2) as model.Element;
			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(writer.createPositionAt(first, 1), writer.createPositionAt(third, 2)),
				);
			});

			editor.execute('suggestDeletion', { id: 'delete-cross-paragraph' });
			const marker = editor.model.markers.get(suggestionMarkerName('delete-cross-paragraph'))!;
			const startPath = [...marker.getRange().start.path];
			const endPath = [...marker.getRange().end.path];

			editor.execute('acceptSuggestion', { suggestionId: 'delete-cross-paragraph' });
			editor.execute('undo');

			const restored = editor.model.markers.get(suggestionMarkerName('delete-cross-paragraph'))!;
			expect(restored).toBeTruthy();
			expect([...restored.getRange().start.path]).toEqual(startPath);
			expect([...restored.getRange().end.path]).toEqual(endPath);
		} finally {
			await editor.destroy();
		}
	});
});
