// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Image } from '@editor-clone/image';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../../table/src/index.js';
import { ImageCaption } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('reverse row 19211 / reference-editor#19211', () => {
	it('reduces a table inside an image caption without crashing', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageCaption, Table]);
		expect(() =>
			editor.setData(
				`<figure class="image"><img alt="bar" src="${PNG}"><figcaption><figure class="table"><table><tr><td>foo</td><td>bar</td></tr></table></figure></figcaption></figure>`,
			),
		).not.toThrow();
		expect(editor.getData()).not.toContain('<table>');
		expect(editor.getData()).toContain('foo bar');
		await editor.destroy();
	});
});
