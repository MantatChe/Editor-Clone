// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ButtonView, DialogView, DropdownView } from '../src/index.js';

describe('issue corpus P0/P1 UI regressions', () => {
	it('row 6573 / reference-editor#5514: open dropdown panels are portalled outside overflow-hidden hosts', () => {
		const clippedHost = document.createElement('div');
		Object.assign(clippedHost.style, {
			overflow: 'hidden',
			position: 'relative',
			width: '120px',
			height: '32px',
		});
		document.body.appendChild(clippedHost);
		const dropdown = new DropdownView(undefined, [{ value: 'alpha', label: 'Alpha' }]);
		dropdown.render();
		clippedHost.appendChild(dropdown.element!);

		dropdown.open();

		const panel = document.body.querySelector<HTMLElement>('.ck-dropdown__panel');
		expect(panel).toBeTruthy();
		expect(panel?.parentElement).toBe(document.body);
		expect(panel?.style.position).toBe('fixed');
		expect(clippedHost.contains(panel)).toBe(false);
		dropdown.destroy();
		clippedHost.remove();
	});

	it('row 11071 / reference-editor#11217: open dropdown panels sit above mobile native selection overlays', () => {
		const dropdown = new DropdownView(undefined, [{ value: 'alpha', label: 'Alpha' }]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);

		dropdown.open();

		const panel = document.body.querySelector<HTMLElement>('.ck-dropdown__panel')!;
		expect(Number(panel.style.zIndex)).toBeGreaterThan(80);
		dropdown.destroy();
	});

	it('does not throw when pointer selection starts from a text node inside an open dropdown panel (row 16052 / reference-editor#19565)', () => {
		const dropdown = new DropdownView(undefined, [{ value: 'alpha', label: 'Alpha text' }]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		dropdown.open();

		const textNode = document.createTextNode('selectable text');
		const panel = document.body.querySelector('.ck-dropdown__panel')!;
		panel.appendChild(textNode);

		expect(() => textNode.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))).not.toThrow();
		expect(dropdown.isOpen).toBe(true);
		dropdown.destroy();
	});

	it('row 13180 / reference-editor#14364: scrollbar pointer interaction does not close an open dropdown', () => {
		const dropdown = new DropdownView(undefined, [
			{ value: 'alpha', label: 'Alpha' },
			{ value: 'beta', label: 'Beta' },
			{ value: 'gamma', label: 'Gamma' },
		]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		dropdown.open();

		const panel = document.body.querySelector<HTMLElement>('.ck-dropdown__panel')!;
		panel.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		panel.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));

		expect(dropdown.isOpen).toBe(true);
		dropdown.destroy();
	});

	it('row 9376 / reference-editor#8806: disabled toolbar buttons expose disabled state and block execute', () => {
		const button = new ButtonView();
		button.set({ label: 'Decrease indent', isEnabled: false });
		let executed = 0;
		button.on('execute', () => {
			executed++;
		});
		button.render();
		button.element?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

		expect(button.element?.getAttribute('aria-disabled')).toBe('true');
		expect((button.element as HTMLButtonElement | null)?.disabled).toBe(true);
		expect(executed).toBe(0);

		button.destroy();
	});

	it('row 15310 / reference-editor#18008: dialog content stays text-selectable', () => {
		const dialog = new DialogView({ title: 'Copyable dialog' });
		dialog.render();
		document.body.appendChild(dialog.element!);

		expect(dialog.element!.style.userSelect).toBe('text');
		expect(dialog.element!.style.webkitUserSelect).toBe('text');
		dialog.destroy();
	});
});
