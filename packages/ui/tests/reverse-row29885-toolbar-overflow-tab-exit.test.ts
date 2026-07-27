// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ButtonView, ToolbarView } from '../src/index.js';

function makeButton(label: string): ButtonView {
	const button = new ButtonView();
	button.set({ label, withText: true, isEnabled: true });
	return button;
}

describe('row 29885 / tinymce#10106: collapsed toolbar overflow keyboard exit', () => {
	it('keeps the reveal button available while collapsed and does not trap Tab on it', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A'), makeButton('B'), makeButton('C')]);
		toolbar.render();

		const afterToolbar = document.createElement('button');
		afterToolbar.textContent = 'After toolbar';
		document.body.append(toolbar.element!, afterToolbar);

		const internals = toolbar as unknown as {
			_visibleCount: number;
			_applyOverflow(): void;
		};
		internals._visibleCount = 1;
		internals._applyOverflow();

		const overflowButton = toolbar.element!.querySelector<HTMLButtonElement>(
			'.ck-toolbar__overflow-button',
		)!;
		const overflowItems = toolbar.element!.querySelector<HTMLElement>(
			'.ck-toolbar__overflow-items',
		)!;

		expect(overflowButton.hidden).toBe(false);
		expect(overflowButton.getAttribute('aria-expanded')).toBe('false');
		expect(overflowItems.hidden).toBe(true);

		toolbar.element!.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }),
		);
		expect(document.activeElement).toBe(overflowButton);

		const tab = new KeyboardEvent('keydown', {
			key: 'Tab',
			bubbles: true,
			cancelable: true,
		});
		overflowButton.dispatchEvent(tab);
		expect(tab.defaultPrevented).toBe(false);

		// jsdom does not perform the browser's native Tab focus move.
		afterToolbar.focus();
		expect(document.activeElement).toBe(afterToolbar);

		overflowButton.click();
		expect(overflowButton.getAttribute('aria-expanded')).toBe('true');
		expect(overflowItems.hidden).toBe(false);

		overflowButton.click();
		expect(overflowButton.getAttribute('aria-expanded')).toBe('false');
		expect(overflowItems.hidden).toBe(true);

		toolbar.destroy();
		afterToolbar.remove();
	});
});
