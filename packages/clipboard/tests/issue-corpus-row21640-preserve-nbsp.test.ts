// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { TestEditor } from './_helpers.js';

describe('Quill issue row 21640 / quill#2507', () => {
	it('preserves intentional non-breaking spaces around paragraph content', async () => {
		const editor = await TestEditor.create({ initialData: '<p>&nbsp; &nbsp; Lorem</p>' }, [Paragraph]);

		expect(editor.getData()).toBe('<p>&nbsp; &nbsp; Lorem</p>');
		await editor.destroy();
	});
});
