// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { BOOKMARK_ID, BOOKMARK_MODEL } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 19160 / reference-editor#19160', () => {
	it('exposes a spoken label for the bookmark editing object', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a id="Introduction" class="ck-bookmark"></a>Text</p>');
		const bookmark = (editor.model.getRoot('main')!.getChild(0) as model.Element).getChild(0) as model.Element;
		editor.editing.forceRender();
		const viewRoot = editor.editing.view.getRoot('main')!;
		const paragraph = viewRoot.getChild(0) as view.ContainerElement;
		const viewBookmark = paragraph.getChild(0) as view.ViewElement;

		expect(bookmark.name).toBe(BOOKMARK_MODEL);
		expect(bookmark.getAttribute(BOOKMARK_ID)).toBe('Introduction');
		expect(viewBookmark.getAttribute('aria-label')).toBe('Bookmark Introduction');
		await editor.destroy();
	});
});
