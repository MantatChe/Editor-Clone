// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	BalloonPanelView,
	ButtonView,
	DialogView,
	DropdownView,
	ListView,
	ToolbarView,
} from '../src/index.js';

function effectiveRole(element: Element): string | null {
	const explicit = element.getAttribute('role');
	if (explicit) return explicit;
	switch (element.tagName.toLowerCase()) {
		case 'button':
			return 'button';
		case 'a':
			return element.hasAttribute('href') ? 'link' : null;
		case 'input':
			return 'textbox';
		case 'select':
			return 'combobox';
		default:
			return null;
	}
}

describe('reverse rows 30048/30043 / accessible UI semantics', () => {
	it('gives the core editor UI primitives roles appropriate to their elements', () => {
		const button = new ButtonView();
		button.set({ label: 'Bold' });
		const toolbar = new ToolbarView();
		toolbar.setItems([button]);
		const dialog = new DialogView({ label: 'Insert link' });
		const balloon = new BalloonPanelView();
		const list = new ListView(undefined, [{ label: 'Paragraph', value: 'paragraph' }]);

		for (const view of [toolbar, dialog, balloon, list]) view.render();
		try {
			expect(effectiveRole(button.element!)).toBe('button');
			expect(effectiveRole(toolbar.element!)).toBe('toolbar');
			expect(effectiveRole(dialog.element!)).toBe('dialog');
			expect(effectiveRole(balloon.element!)).toBe('dialog');
			expect(effectiveRole(list.element!)).toBe('listbox');
			expect(effectiveRole(list.items[0]!.element!)).toBe('option');
		} finally {
			for (const view of [toolbar, dialog, balloon, list]) view.destroy();
		}
	});

	it('keeps dropdown controls and list options out of interactive ancestors', () => {
		const dropdown = new DropdownView(undefined, [
			{ label: 'Paragraph', value: 'paragraph' },
			{ label: 'Heading', value: 'heading' },
		]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		try {
			dropdown.open();

			const nestedInteractiveSelector = [
				'button button',
				'button a[href]',
				'button input',
				'button select',
				'button textarea',
				'button [role="button"]',
				'a[href] button',
				'[role="button"] button',
			].join(',');
			expect(document.body.querySelector(nestedInteractiveSelector)).toBeNull();
			expect(effectiveRole(dropdown.buttonView.element!)).toBe('button');
			expect(effectiveRole(dropdown.listView.element!)).toBe('listbox');
			expect(dropdown.listView.items.map(item => effectiveRole(item.element!))).toEqual(['option', 'option']);
		} finally {
			dropdown.destroy();
		}
	});
});
