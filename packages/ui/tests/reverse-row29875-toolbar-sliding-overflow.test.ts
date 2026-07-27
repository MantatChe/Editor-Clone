// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ButtonView, ToolbarView } from '../src/index.js';

function makeButton(label: string): ButtonView {
	const button = new ButtonView();
	button.set({ label, withText: true, isEnabled: true });
	return button;
}

describe('row 29875 / tinymce#10071: toolbar sliding overflow', () => {
	it('moves items that no longer fit into a non-empty revealable overflow region', () => {
		const toolbar = new ToolbarView();
		const buttons = ['A', 'B', 'C', 'D'].map(makeButton);
		toolbar.setItems(buttons);
		toolbar.render();
		document.body.append(toolbar.element!);

		let availableWidth = 220;
		Object.defineProperty(toolbar.element!, 'clientWidth', {
			configurable: true,
			get: () => availableWidth,
		});

		for (const button of buttons) {
			button.element!.getBoundingClientRect = () =>
				({ width: 44, height: 32 } as DOMRect);
		}

		const overflowButton = toolbar.element!.querySelector<HTMLButtonElement>(
			'.ck-toolbar__overflow-button',
		)!;
		overflowButton.getBoundingClientRect = () =>
			({ width: 32, height: 32 } as DOMRect);

		const internals = toolbar as unknown as { _updateOverflowCount(): void };
		internals._updateOverflowCount();
		expect(overflowButton.hidden).toBe(true);

		availableWidth = 140;
		internals._updateOverflowCount();

		const overflowItems = toolbar.element!.querySelector<HTMLElement>(
			'.ck-toolbar__overflow-items',
		)!;
		expect(overflowButton.hidden).toBe(false);
		expect(overflowItems.children).toHaveLength(2);
		expect([...overflowItems.children]).toEqual([
			buttons[2]!.element,
			buttons[3]!.element,
		]);

		overflowButton.click();
		expect(overflowItems.hidden).toBe(false);
		expect(buttons[2]!.element!.hidden).toBe(false);
		expect(buttons[3]!.element!.hidden).toBe(false);

		toolbar.destroy();
	});
});
