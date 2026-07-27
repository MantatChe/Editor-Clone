// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { EditorCloneError } from '@editor-clone/utils';
import { ButtonView, IconView, ToggleButtonView, ToolbarView, View, ViewCollection } from '../src/index.js';

const BOLD_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M6 4h6a3 3 0 010 6H6V4zm0 8h7a3 3 0 010 6H6v-6z"/></svg>';

const SAFE_SVG = '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10v10H0z"/></svg>';

const flushMicrotasks = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

function makeButton(label: string, overrides: Record<string, unknown> = {}): ButtonView {
	const button = new ButtonView();
	button.set({ label, withText: true, isEnabled: true, ...overrides });
	return button;
}

class MiniView extends View {
	protected override createElement(): HTMLElement {
		return document.createElement('div');
	}
}

describe('P0-S10 r2 regressions', () => {
	it('audit arch B1: ButtonView fires execute on Enter and Space keydown', () => {
		const button = new ButtonView();
		button.set({ label: 'Run', isEnabled: true });
		button.render();
		document.body.appendChild(button.element!);

		const handler = vi.fn();
		button.on('execute', handler);
		button.element!.focus();

		button.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
		expect(handler).toHaveBeenCalledTimes(1);

		button.element!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
		expect(handler).toHaveBeenCalledTimes(2);

		button.element!.remove();
	});

	it('audit arch B2: tooltip path produces no broken aria-describedby reference', () => {
		const button = new ButtonView();
		button.set({ label: 'Bold', tooltip: 'Toggle bold' });
		button.render();

		expect(button.element?.getAttribute('aria-describedby')).toBeNull();
		expect(button.element?.hasAttribute('data-editor-clone-tooltip-text')).toBe(false);
	});

	it('audit a11y A1: ToolbarView rendered DOM has accessible name', () => {
		const toolbar = new ToolbarView();
		toolbar.render();

		const ariaLabel = toolbar.element?.getAttribute('aria-label');
		const ariaLabelledBy = toolbar.element?.getAttribute('aria-labelledby');
		expect(ariaLabel || ariaLabelledBy).toBeTruthy();
	});

	it('audit a11y A2: disabled button is removed from focus order and blocks execute', () => {
		const button = new ButtonView();
		button.set({ label: 'Run', isEnabled: false });
		button.render();
		document.body.appendChild(button.element!);

		expect((button.element as HTMLButtonElement | null)?.disabled).toBe(true);
		expect(button.element?.getAttribute('aria-disabled')).toBe('true');

		button.element!.focus();
		expect(document.activeElement).not.toBe(button.element);

		const handler = vi.fn();
		button.on('execute', handler);
		button.element?.click();
		button.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
		expect(handler).not.toHaveBeenCalled();

		button.element!.remove();
	});

	it('audit a11y A3: icon-only button without label throws', () => {
		const button = new ButtonView();
		button.set({ icon: BOLD_ICON, withText: false, label: '' });
		expect(() => button.render()).toThrow(EditorCloneError);
	});

	it('audit perf P1: ViewCollection.add at K=1000 completes in O(K) wall time', () => {
		const collection = new ViewCollection();
		const start = performance.now();
		for (let i = 0; i < 1000; i++) {
			collection.add(new MiniView());
		}
		const elapsed = performance.now() - start;

		expect(collection.length).toBe(1000);
		expect(elapsed).toBeLessThan(200);
	});

	it('audit a11y: ToolbarView wrapAround defaults false and stops at end', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A'), makeButton('B')]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);

		expect(toolbar.get('wrapAround')).toBe(false);

		const buttons = [...toolbar.element!.querySelectorAll<HTMLButtonElement>('.ck-toolbar__item')];
		buttons[1]?.focus();

		toolbar.element?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
		expect(document.activeElement).toBe(buttons[1]);

		toolbar.element!.remove();
	});

	it('audit a11y: ToolbarView re-applies roving tabindex after overflow reparent', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A'), makeButton('B'), makeButton('C')]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);

		Object.defineProperty(toolbar.element!, 'clientWidth', {
			configurable: true,
			value: 60,
		});

		for (const host of toolbar.element!.querySelectorAll<HTMLElement>('.ck-toolbar__item')) {
			Object.defineProperty(host, 'offsetWidth', { configurable: true, value: 48 });
		}

		(toolbar as unknown as { _updateOverflowCount(): void })._updateOverflowCount();

		const focusables = [
			...toolbar.element!.querySelectorAll<HTMLButtonElement>('.ck-toolbar__item, .ck-toolbar__overflow-button'),
		].filter(el => !el.closest('[hidden]'));

		const tabZero = focusables.filter(el => el.getAttribute('tabindex') === '0');
		expect(tabZero.length).toBeGreaterThanOrEqual(1);

		toolbar.element!.remove();
	});

	it('audit a11y: ToggleButtonView aria-pressed flips when isOn changes', async () => {
		const button = new ToggleButtonView();
		button.set({ label: 'Bold' });
		button.render();

		button.set('isOn', true);
		await flushMicrotasks();
		expect(button.element?.getAttribute('aria-pressed')).toBe('true');

		button.set('isOn', false);
		await flushMicrotasks();
		expect(button.element?.getAttribute('aria-pressed')).toBe('false');
	});

	it('audit perf M7: destroy clears toolbar collections without document listener leaks', () => {
		let docListeners = 0;
		const origAdd = document.addEventListener.bind(document);
		const origRemove = document.removeEventListener.bind(document);
		document.addEventListener = ((...args: Parameters<typeof document.addEventListener>) => {
			docListeners++;
			return origAdd(...args);
		}) as typeof document.addEventListener;
		document.removeEventListener = ((...args: Parameters<typeof document.removeEventListener>) => {
			docListeners--;
			return origRemove(...args);
		}) as typeof document.removeEventListener;

		const button = makeButton('Save');
		const toolbar = new ToolbarView();
		toolbar.setItems([button]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);

		toolbar.destroy();

		expect(toolbar.items.length).toBe(0);
		expect(toolbar.itemsConfig.length).toBe(0);
		expect(toolbar.isDestroyed).toBe(true);
		expect(docListeners).toBe(0);

		document.addEventListener = origAdd;
		document.removeEventListener = origRemove;
		toolbar.element?.remove();
	});

	it('audit a11y M10: ButtonView exposes aria-keyshortcuts when keystroke is set', () => {
		const button = new ButtonView();
		button.set({ label: 'Bold', keystroke: 'Ctrl+B' });
		button.render();

		expect(button.element?.getAttribute('aria-keyshortcuts')).toBeTruthy();
	});

	it('audit a11y: ToolbarView skips a disabled first item in the roving cycle', () => {
		const first = makeButton('A', { isEnabled: false });
		const second = makeButton('B');
		const toolbar = new ToolbarView();
		toolbar.setItems([first, second]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);

		const buttons = [...toolbar.element!.querySelectorAll<HTMLButtonElement>('.ck-toolbar__item')];
		expect(buttons[0]?.getAttribute('tabindex')).toBe('-1');
		expect(buttons[0]?.getAttribute('aria-disabled')).toBe('true');
		expect(buttons[1]?.getAttribute('tabindex')).toBe('0');
		second.element!.focus();
		expect(document.activeElement).toBe(second.element);

		toolbar.element!.remove();
	});

	it('audit a11y M4: ToolbarView fires escape event on Escape key', () => {
		const toolbar = new ToolbarView();
		toolbar.setItems([makeButton('A')]);
		toolbar.render();
		document.body.appendChild(toolbar.element!);

		const handler = vi.fn();
		toolbar.on('escape', handler);
		toolbar.element?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(handler).toHaveBeenCalledTimes(1);

		toolbar.element!.remove();
	});

	it('audit perf M6: IconView skips re-sanitize when content unchanged', () => {
		const icon = new IconView();
		icon.set('content', SAFE_SVG);
		icon.render();

		const parseSpy = vi.spyOn(DOMParser.prototype, 'parseFromString');
		const callsAfterRender = parseSpy.mock.calls.length;

		icon.set('content', SAFE_SVG);
		expect(parseSpy.mock.calls.length).toBe(callsAfterRender);

		parseSpy.mockRestore();
	});
});
