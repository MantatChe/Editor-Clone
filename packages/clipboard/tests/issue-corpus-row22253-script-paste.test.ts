// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Clipboard } from '../src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { SubscriptEditing, SuperscriptEditing } from '../../basic-styles/src/index.js';
import { TestEditor } from './_helpers.js';

function createHtmlPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: { getData: (type: string) => (type === 'text/html' ? html : '') },
	} as unknown as ClipboardEvent;
}

describe('issue corpus row 22253 / quill#3209', () => {
	it('preserves superscript and subscript formatting through paste', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			Clipboard,
			SubscriptEditing,
			SuperscriptEditing,
		]);
		const event = createHtmlPasteEvent('<p><sup>upper</sup> and <sub>lower</sub></p>');
		editor.editing.view.fire('paste', event);

		expect(editor.getData()).toContain('<sup>upper</sup>');
		expect(editor.getData()).toContain('<sub>lower</sub>');
		await editor.destroy();
	});
});
