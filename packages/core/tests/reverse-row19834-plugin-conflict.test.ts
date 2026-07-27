// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Image } from '@editor-clone/image';
import { List } from '@editor-clone/list';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16165 / reference-editor#19834', () => {
	it.each([
		['List + Image', [Paragraph, List, Image]],
		['Table + Image', [Paragraph, Table, Image]],
	] as const)('loads %s without a duplicate-plugin conflict', async (_label, plugins) => {
		const editor = await TestEditor.create({ plugins });
		expect(editor.plugins.has('Image')).toBe(true);
		await editor.destroy();
	});
});
