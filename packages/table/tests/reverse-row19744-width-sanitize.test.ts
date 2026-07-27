// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_WIDTH } from '../src/constants.js';
import { TestEditor } from './_helpers.js';

function firstTable(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

describe('issue corpus rows 16129-16130 / reference-editor#19744-19745', () => {
	it('preserves a percentage table width when the legacy attribute has trailing whitespace', async () => {
		const editor = await TestEditor.create();
		try {
			editor.setData('<table width="75% "><tbody><tr><td>a</td><td>b</td></tr></tbody></table>');
			expect(editor.getData()).toContain('width:75%');
			expect(editor.getData()).not.toContain('75px');
			expect(firstTable(editor).getAttribute(TABLE_WIDTH)).toBe('75%');
		} finally {
			await editor.destroy();
		}
	});

	it('ignores an invalid legacy table width instead of serializing NaNpx', async () => {
		const editor = await TestEditor.create();
		try {
			editor.setData('<table width="abc"><tbody><tr><td>a</td><td>b</td></tr></tbody></table>');
			expect(editor.getData()).not.toContain('NaNpx');
			expect(editor.getData()).not.toContain('width:');
			expect(firstTable(editor).getAttribute(TABLE_WIDTH)).toBeUndefined();
		} finally {
			await editor.destroy();
		}
	});
});
