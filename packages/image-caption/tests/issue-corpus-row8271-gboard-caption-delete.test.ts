// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { getCaption, ImageCaption } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('issue corpus row 8271 / reference-editor#7286', () => {
	it('does not crash when caption text is removed during composition', async () => {
		const editor = await TestEditor.create({}, [ImageCaption]);
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""><figcaption>Caption</figcaption></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const caption = getCaption(image)!;
		const text = caption.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.editing.view.fire('compositionstart', new Event('compositionstart'));
		expect(() => editor.model.change(writer => writer.remove(text))).not.toThrow();
		editor.editing.view.fire('compositionend', new Event('compositionend'));

		expect(editor.getData()).toContain('<figcaption></figcaption>');
		await editor.destroy();
	});
});
