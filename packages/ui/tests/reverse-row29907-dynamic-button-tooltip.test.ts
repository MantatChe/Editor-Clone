// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import ButtonView from '../src/buttonview.js';

describe('reverse exact row 29907 / tinymce#10174', () => {
	it('updates a rendered base toolbar button tooltip through its instance API', async () => {
		const button = new ButtonView();
		button.set({ label: 'Mode', tooltip: 'First mode' });
		button.render();

		button.setTooltip('Second mode');
		await Promise.resolve();

		expect(button.element!.getAttribute('title')).toBe('Second mode');
		expect(button.element!.getAttribute('data-editor-clone-tooltip')).toBe('Second mode');

		button.setTooltip(false);
		await Promise.resolve();
		expect(button.element!.hasAttribute('title')).toBe(false);
		expect(button.element!.hasAttribute('data-editor-clone-tooltip')).toBe(false);

		button.destroy();
	});
});
