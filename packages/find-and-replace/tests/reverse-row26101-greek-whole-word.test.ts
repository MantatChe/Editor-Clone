// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { FindAndReplaceEditing, findTextMatches } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 26101 / tinymce#3430 Greek whole-word find', () => {
	it('finds a standalone Greek word when whole-word matching is enabled', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>το πρωί του Σαββάτου</p>');
		const root = editor.model.getRoot('main')!;

		const matches = findTextMatches(root, { query: 'το', wholeWord: true });

		expect(matches).toHaveLength(1);
		await editor.destroy();
	});
});
