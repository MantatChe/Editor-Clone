// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { MenuBarView } from '../src/index.js';

function key(target: HTMLElement, value: string): void {
	target.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }));
}

describe('reverse row 30022 / tinymce#10757 RTL submenu keyboard navigation', () => {
	it('opens a submenu with ArrowLeft and closes it with ArrowRight in RTL', () => {
		const menu = new MenuBarView(undefined, [
			{
				label: 'Insert',
				children: [
					{ label: 'Image', value: 'image' },
					{ label: 'Table', value: 'table' },
				],
			},
			{ label: 'Format', value: 'format' },
		]);
		menu.set('dir', 'rtl');
		menu.render();
		document.body.appendChild(menu.element!);

		try {
			const insert = menu.element!.querySelector<HTMLButtonElement>('[role="menuitem"]')!;
			insert.focus();
			key(insert, 'ArrowLeft');

			const submenu = menu.element!.querySelector<HTMLElement>('[role="menu"]')!;
			expect(submenu.hidden).toBe(false);
			expect(insert.getAttribute('aria-expanded')).toBe('true');
			expect(document.activeElement?.textContent).toBe('Image');

			key(document.activeElement as HTMLElement, 'ArrowRight');
			expect(submenu.hidden).toBe(true);
			expect(document.activeElement).toBe(insert);
		} finally {
			menu.destroy();
		}
	});

	it('uses mirrored horizontal navigation and emits leaf execution in RTL', () => {
		const menu = new MenuBarView(undefined, [
			{ label: 'File', value: 'file' },
			{ label: 'Edit', value: 'edit' },
		]);
		const execute = vi.fn();
		menu.set('dir', 'rtl');
		menu.on('execute', (_info, value) => execute(value));
		menu.render();
		document.body.appendChild(menu.element!);

		try {
			const items = [...menu.element!.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
			items[0]!.focus();
			key(items[0]!, 'ArrowLeft');
			expect(document.activeElement).toBe(items[1]);

			key(items[1]!, 'Enter');
			expect(execute).toHaveBeenCalledWith('edit');
		} finally {
			menu.destroy();
		}
	});
});
