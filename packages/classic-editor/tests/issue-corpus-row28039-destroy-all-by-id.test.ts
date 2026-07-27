// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '../src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';

describe('issue corpus row 28039 / tinymce#5761', () => {
	const sources: HTMLTextAreaElement[] = [];
	const editors: ClassicEditor[] = [];

	afterEach(async () => {
		for (const editor of editors.splice(0)) await editor.destroy();
		for (const source of sources.splice(0)) source.remove();
	});

	it('destroys every registered editor while iterating the registry', async () => {
		for (const id of ['one', 'two', 'three']) {
			const source = document.createElement('textarea');
			source.id = id;
			source.value = '<p>Text</p>';
			document.body.append(source);
			sources.push(source);
			editors.push(await ClassicEditor.create(source, { plugins: [Paragraph], toolbar: { items: [] } }));
		}

		for (const id of [...ClassicEditor.instancesBySourceId.keys()]) {
			await ClassicEditor.destroyById(id);
		}

		expect([...ClassicEditor.instancesBySourceId.keys()]).toEqual([]);
	});
});
