// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Enter } from '../../enter/src/index.js';
import { getCaption } from '../src/imagecaptionutils.js';
import { ImageCaption } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('reverse row 27230 / tinymce#4693 caption enter', () => {
	it('Enter at the end of the last image caption exits the figure into a following paragraph', async () => {
		const editor = await TestEditor.create({}, [ImageCaption, Enter]);
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""><figcaption>Caption</figcaption></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const caption = getCaption(image)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(caption, 'end')));
		const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });

		editor.editing.view.fire('keydown', enter);

		expect(enter.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${PNG}" alt=""><figcaption>Caption</figcaption></figure><p></p>`,
		);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(editor.model.getRoot('main')!.getChild(1));
		await editor.destroy();
	});
});
