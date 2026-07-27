// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function createPasteEvent(html: string, plain = ''): ClipboardEvent & { prevented: boolean } {
	const event = {
		prevented: false,
		preventDefault: () => {
			event.prevented = true;
		},
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	};
	return event as unknown as ClipboardEvent & { prevented: boolean };
}

describe('reverse row 28703 / tinymce#7041', () => {
	it('blocks paste while the editor is read-only', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Locked</p>' }, [Paragraph, Clipboard]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.isReadOnly = true;

		const event = createPasteEvent('', ' pasted');
		editor.editing.view.fire('paste', event);

		expect(event.prevented).toBe(true);
		expect(editor.getData()).toBe('<p>Locked</p>');
		await editor.destroy();
	});
});
