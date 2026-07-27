// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Clipboard } from '../src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { TestEditor } from './_helpers.js';

function createClipboardWriteEvent(): ClipboardEvent & { readonly written: Map<string, string> } {
	const written = new Map<string, string>();
	return {
		written,
		preventDefault: vi.fn(),
		clipboardData: {
			setData: (type: string, value: string) => written.set(type, value),
		},
	} as unknown as ClipboardEvent & { readonly written: Map<string, string> };
}

describe('reverse row 22907 / slab/quill#4108 HTML clipboard spacing', () => {
	it('serializes consecutive copied spaces as non-collapsing HTML whitespace', async () => {
		const text = 'FirstWord                                         AnotherWord';
		const editor = await TestEditor.create({ initialData: `<p>${text}</p>` }, [Paragraph, Clipboard]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		const event = createClipboardWriteEvent();

		editor.editing.view.fire('copy', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(event.written.get('text/plain')).toBe(text);
		expect(event.written.get('text/html')).toContain('&nbsp;');
		expect(event.written.get('text/html')).toContain('FirstWord');
		expect(event.written.get('text/html')).toContain('AnotherWord');
		await editor.destroy();
	});
});
