// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ButtonView, ToolbarView, View } from '../src/index.js';

function makeButton(label: string): ButtonView {
	const button = new ButtonView();
	button.set({ label, withText: true, isEnabled: true });
	return button;
}

describe('ToolbarView', () => {
	it('renders items and separators', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A'), '|', makeButton('B')]);
		toolbar.render();

		expect(toolbar.element?.getAttribute('role')).toBe('toolbar');
		expect(toolbar.element?.getAttribute('aria-label')).toBe('Editor toolbar');
		expect(toolbar.element?.style.display).toBe('flex');
		expect(toolbar.element?.style.minHeight).toBe('2.5rem');
		expect(toolbar.items.length).toBe(2);
		expect(toolbar.element?.querySelectorAll('.ck-toolbar__separator').length).toBe(1);
		expect((toolbar.element?.querySelector('.ck-toolbar__items') as HTMLElement | null)?.style.display).toBe(
			'flex',
		);
	});

	it('row 14155 / reference-editor#15853: exposes the rendered toolbar height', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A')]);

		expect(toolbar.getHeight()).toBe(0);

		toolbar.render();
		Object.defineProperty(toolbar.element!, 'offsetHeight', { configurable: true, value: 37 });
		expect(toolbar.getHeight()).toBe(37);

		toolbar.element!.getBoundingClientRect = () => ({ height: 42 }) as DOMRect;
		expect(toolbar.getHeight()).toBe(42);

		toolbar.destroy();
	});

	it('row 7252 / reference-editor#5787: toolbar rows wrap instead of overflowing narrow inline editors', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A'), makeButton('B'), makeButton('C')]);
		toolbar.render();

		const row = toolbar.element?.querySelector<HTMLElement>('.ck-toolbar__row');
		expect(row?.style.flexWrap).toBe('wrap');
		toolbar.destroy();
	});

	it('cycles focus with arrow keys using roving tabindex', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A'), makeButton('B'), makeButton('C')]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);

		const buttons = [...toolbar.element!.querySelectorAll<HTMLButtonElement>('.ck-toolbar__item')];
		expect(buttons.length).toBe(3);
		expect(buttons[0]?.getAttribute('tabindex')).toBe('0');
		expect(buttons[1]?.getAttribute('tabindex')).toBe('-1');

		buttons[0]?.focus();
		const event = new KeyboardEvent('keydown', {
			key: 'ArrowRight',
			bubbles: true,
			cancelable: true,
		});
		toolbar.element?.dispatchEvent(event);
		expect(document.activeElement).toBe(buttons[1]);
		expect(buttons[1]?.getAttribute('tabindex')).toBe('0');
		expect(buttons[0]?.getAttribute('tabindex')).toBe('-1');
		expect(event.defaultPrevented).toBe(true);

		toolbar.element!.remove();
	});

	it('maps horizontal arrow navigation to visual order in RTL toolbars', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A'), makeButton('B')]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);
		toolbar.element!.setAttribute('dir', 'rtl');
		toolbar.element!.style.direction = 'rtl';

		const buttons = [...toolbar.element!.querySelectorAll<HTMLButtonElement>('.ck-toolbar__item')];
		buttons[0]!.focus();

		toolbar.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
		expect(document.activeElement).toBe(buttons[1]);

		toolbar.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
		expect(document.activeElement).toBe(buttons[0]);

		toolbar.element!.remove();
	});

	it('includes native select controls in toolbar roving tabindex', () => {
		const toolbar = new ToolbarView();
		const selectView = new (class extends View {
			override focus(): void {
				this.element?.querySelector('select')?.focus();
			}

			protected override createElement(): HTMLElement {
				const host = document.createElement('span');
				const select = document.createElement('select');
				select.setAttribute('aria-label', 'Mode');
				const option = document.createElement('option');
				option.value = 'paragraph';
				option.textContent = 'Paragraph';
				select.appendChild(option);
				host.appendChild(select);
				return host;
			}
		})();
		toolbar.setItems([makeButton('A'), selectView, makeButton('B')]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);

		const buttons = [...toolbar.element!.querySelectorAll<HTMLButtonElement>('button.ck-toolbar__item')];
		const buttonA = buttons[0]!;
		const select = toolbar.element!.querySelector<HTMLSelectElement>('select[aria-label="Mode"]')!;
		const buttonB = buttons[1]!;

		expect(buttonA.getAttribute('tabindex')).toBe('0');
		expect(select.getAttribute('tabindex')).toBe('-1');
		buttonA.focus();
		toolbar.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

		expect(document.activeElement).toBe(select);
		expect(buttonA.getAttribute('tabindex')).toBe('-1');
		expect(select.getAttribute('tabindex')).toBe('0');
		expect(buttonB.getAttribute('tabindex')).toBe('-1');

		toolbar.element!.remove();
	});

	it('row 10681 / reference-editor#10678 exposes toolbar focusables through a public read-only collection', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A'), makeButton('B')]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);

		expect(toolbar.focusables.length).toBe(2);
		expect(toolbar.focusables.get(0)?.element).toBe(
			toolbar.element!.querySelectorAll<HTMLButtonElement>('.ck-toolbar__item')[0],
		);
		expect(toolbar.focusables.get(1)?.element).toBe(
			toolbar.element!.querySelectorAll<HTMLButtonElement>('.ck-toolbar__item')[1],
		);

		toolbar.destroy();
	});

	it('row 11750 / reference-editor#12172: clicking toolbar gaps preserves editor focus by preventing native mousedown', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A'), '|', makeButton('B')]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);
		const gap = toolbar.element!.querySelector<HTMLElement>('.ck-toolbar__row')!;

		const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		gap.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		toolbar.destroy();
	});

	it('row 11750 / reference-editor#12172: toolbar gap guard does not block real controls', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A')]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);
		const button = toolbar.element!.querySelector<HTMLButtonElement>('button.ck-toolbar__item')!;

		const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		button.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		toolbar.destroy();
	});

	it('row 10682 / reference-editor#10679 exposes and notifies when a view is connected to the DOM', async () => {
		const view = new (class extends View {
			protected override createElement(): HTMLElement {
				const element = document.createElement('button');
				element.textContent = 'Connect me';
				return element;
			}
		})();
		const changes: boolean[] = [];
		view.on('change:isConnected', (_info, next) => changes.push(Boolean(next)));
		view.render();

		expect(view.isConnected).toBe(false);
		expect(view.get('isConnected')).toBe(false);

		document.body.appendChild(view.element!);
		await new Promise(resolve => setTimeout(resolve, 0));

		expect(view.isConnected).toBe(true);
		expect(view.get('isConnected')).toBe(true);
		expect(changes).toContain(true);

		view.element!.remove();
		await new Promise(resolve => setTimeout(resolve, 0));

		expect(view.isConnected).toBe(false);
		expect(view.get('isConnected')).toBe(false);
		expect(changes).toContain(false);

		view.destroy();
	});

	it('unregisters replaced item views so toolbar destroy does not retain stale children', () => {
		const toolbar = new ToolbarView();
		const oldButton = makeButton('Old');
		const newButton = makeButton('New');
		let oldDestroyCount = 0;
		const originalDestroy = oldButton.destroy.bind(oldButton);
		oldButton.destroy = () => {
			oldDestroyCount += 1;
			originalDestroy();
		};

		toolbar.setItems([oldButton]);
		toolbar.render();
		toolbar.setItems([newButton]);
		expect(oldDestroyCount).toBe(1);

		toolbar.destroy();
		expect(oldDestroyCount).toBe(1);
		expect(newButton.isDestroyed).toBe(true);
	});

	it('row 8544 / reference-editor#7655: removing the first hidden overflow button removes its DOM without throwing', () => {
		const toolbar = new ToolbarView();
		const first = makeButton('A');
		const second = makeButton('B');
		const firstHidden = makeButton('C');
		const secondHidden = makeButton('D');
		toolbar.setItems([first, second, firstHidden, secondHidden]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);

		const internals = toolbar as unknown as { _visibleCount: number; _applyOverflow(): void };
		internals._visibleCount = 2;
		internals._applyOverflow();
		expect(toolbar.element!.querySelector('.ck-toolbar__overflow')?.textContent).toContain('C');

		expect(() => toolbar.items.remove(firstHidden)).not.toThrow();

		expect([...toolbar.items]).toEqual([first, second, secondHidden]);
		expect(toolbar.element!.textContent).not.toContain('C');
		expect(toolbar.element!.querySelector('.ck-toolbar__overflow')?.textContent).toContain('D');
		toolbar.destroy();
	});
});
