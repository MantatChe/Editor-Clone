// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { createUiLanguageConfig } from '@editor-clone/ui';
import { TestEditor } from './_helpers.js';

describe('reverse row 24120 / tinymce#1352', () => {
	it('translates the horizontal line toolbar button label and tooltip through the UI catalog', async () => {
		const editor = await TestEditor.create({ language: createUiLanguageConfig('zh-CN') });
		const button = editor.ui.componentFactory.create('horizontalLine');
		button.render();

		expect(button.element?.getAttribute('aria-label')).toBe('水平线');
		expect(button.element?.getAttribute('title')).toBe('水平线');
		await editor.destroy();
	});
});
