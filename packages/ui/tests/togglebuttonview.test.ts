// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ToggleButtonView } from '../src/index.js';

const flushMicrotasks = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

describe('ToggleButtonView', () => {
	it('audit a11y G6-B1: default click does not optimistically flip isOn', async () => {
		const button = new ToggleButtonView();
		button.set({ label: 'Bold', isEnabled: true });
		button.render();

		expect(button.get('isOn')).toBe(false);
		button.element?.click();
		await flushMicrotasks();
		expect(button.get('isOn')).toBe(false);
	});

	it('toggles isOn and aria-pressed on click when optimisticToggle is true', async () => {
		const button = new ToggleButtonView();
		button.set({ label: 'Bold', isEnabled: true, optimisticToggle: true });
		button.render();

		expect(button.get('isOn')).toBe(false);
		expect(button.element?.getAttribute('aria-pressed')).toBe('false');

		button.element?.click();
		await flushMicrotasks();
		expect(button.get('isOn')).toBe(true);
		expect(button.element?.getAttribute('aria-pressed')).toBe('true');
		expect(button.element?.classList.contains('ck-button--on')).toBe(true);

		button.element?.click();
		await flushMicrotasks();
		expect(button.get('isOn')).toBe(false);
	});
});
