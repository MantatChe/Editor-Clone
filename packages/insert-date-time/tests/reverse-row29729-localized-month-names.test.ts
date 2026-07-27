// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { InsertDateTime, INSERT_DATE_TIME_COMMAND, formatDateTime } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, Typing, InsertDateTime]);
		return editor;
	}
}

describe('reverse exact row 29729 / tinymce#9678', () => {
	it('localizes %A and %B with the editor content language instead of hard-coding English', async () => {
		const instant = new Date('2024-06-06T14:05:09.000Z');
		const editor = await TestEditor.create({
			language: {
				uiLanguage: 'en',
				contentLanguage: 'nl-NL',
			},
			insertDateTime: {
				formats: ['%A %d %B %Y'],
				timeZone: 'UTC',
			},
		});

		expect(formatDateTime(instant, '%A %d %B %Y', 'nl-NL', { timeZone: 'UTC' })).toBe('donderdag 06 juni 2024');
		expect(formatDateTime(instant, '%A %d %B %Y', 'en', { timeZone: 'UTC' })).toBe('Thursday 06 June 2024');

		editor.execute(INSERT_DATE_TIME_COMMAND, {
			value: instant,
			format: '%A %d %B %Y',
		});

		expect(editor.getData()).toBe('<p>donderdag 06 juni 2024</p>');

		await editor.destroy();
	});
});
