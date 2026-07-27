// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { INVISIBLE_CHARACTERS_COMMAND, InvisibleCharacters } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 27668 / tinymce#5178 invisible characters toggle tooltip', () => {
	it('updates the toggle accessible label and hover text when invisible characters are shown', async () => {
		const editor = await TestEditor.create({}, [Paragraph, InvisibleCharacters]);
		const buttonView = editor.ui.componentFactory.create(INVISIBLE_CHARACTERS_COMMAND);
		buttonView.render();
		document.body.appendChild(buttonView.element!);

		expect(buttonView.element?.getAttribute('aria-label')).toBe('Show invisible characters');
		expect(buttonView.element?.getAttribute('title')).toBe('Show invisible characters');

		buttonView.fire('execute');
		await Promise.resolve();

		expect(buttonView.element?.getAttribute('aria-pressed')).toBe('true');
		expect(buttonView.element?.getAttribute('aria-label')).toBe('Hide invisible characters');
		expect(buttonView.element?.getAttribute('title')).toBe('Hide invisible characters');
		expect(buttonView.element?.getAttribute('data-editor-clone-tooltip')).toBe('Hide invisible characters');

		buttonView.destroy();
		await editor.destroy();
	});
});
