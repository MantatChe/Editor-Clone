// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ImageEditing } from '@editor-clone/image';
import { Paragraph, Undo, UndoTestEditor } from './_helpers.js';

describe('Quill issue row 21657 / quill#2524', () => {
	it('restores an inserted object rather than its plain value on redo', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' }, [Paragraph, Undo, ImageEditing]);
		editor.data.insertHtml('<figure class="image"><img src="/math.png" alt="math"></figure>');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toContain('<figure class="image"><img src="/math.png" alt="math"></figure>');
		editor.execute('undo');
		expect(editor.getData()).toBe('<p></p>');
		editor.execute('redo');
		expect(editor.getData()).toContain('<figure class="image"><img src="/math.png" alt="math"></figure>');
		expect(editor.getData()).not.toContain('math.png</p>');
		await editor.destroy();
	});
});
