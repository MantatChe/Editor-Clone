// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Clipboard } from '../../clipboard/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { Underline } from '../../basic-styles/src/index.js';
import { PasteFromOffice } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function createHtmlPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: { getData: (type: string) => (type === 'text/html' ? html : '') },
	} as unknown as ClipboardEvent;
}

describe('issue corpus row 22219 / quill#3167', () => {
	it('preserves Google Docs underline styling during paste', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			Clipboard,
			Underline,
			PasteFromOffice,
		]);
		const event = createHtmlPasteEvent(
			'<html><body><p><span style="text-decoration: underline;">Underlined</span></p></body></html>',
		);
		editor.editing.view.fire('paste', event);

		expect(editor.getData()).toContain('<u>Underlined</u>');
		await editor.destroy();
	});
});
