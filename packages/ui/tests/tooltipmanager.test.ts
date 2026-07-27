// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import TooltipManager from '../src/tooltipmanager.js';

describe('TooltipManager', () => {
	it('row 12607 / reference-editor#13396: ignores a tooltip target removed before showing', () => {
		const manager = new TooltipManager();
		const host = document.createElement('button');
		host.textContent = 'Bold';
		document.body.appendChild(host);
		const tooltip = manager.attach(host, 'Bold')!;

		host.remove();
		host.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));

		expect(tooltip.parentNode).toBeNull();
		expect(host.hasAttribute('aria-describedby')).toBe(false);
		manager.detach(host);
	});

	it('row 12913 / reference-editor#13942: suppresses focused toolbar tooltips on coarse pointer smartphones', () => {
		const manager = new TooltipManager();
		const host = document.createElement('button');
		host.textContent = 'Bold';
		document.body.appendChild(host);
		const originalMatchMedia = window.matchMedia;
		Object.defineProperty(window, 'matchMedia', {
			configurable: true,
			value: vi.fn().mockImplementation((query: string) => ({
				matches: query.includes('hover: none') || query.includes('pointer: coarse'),
				media: query,
				onchange: null,
				addListener: vi.fn(),
				removeListener: vi.fn(),
				addEventListener: vi.fn(),
				removeEventListener: vi.fn(),
				dispatchEvent: vi.fn(),
			})),
		});

		try {
			const tooltip = manager.attach(host, 'Bold')!;
			host.dispatchEvent(new FocusEvent('focus', { bubbles: true }));

			expect(tooltip.parentNode).toBeNull();
			expect(tooltip.hidden).toBe(true);
			expect(host.hasAttribute('aria-describedby')).toBe(false);
		} finally {
			Object.defineProperty(window, 'matchMedia', { configurable: true, value: originalMatchMedia });
			manager.detach(host);
			host.remove();
		}
	});

	it('row 14458 / reference-editor#16383: delays tooltip display for mouse-origin toolbar focus', () => {
		vi.useFakeTimers();
		const manager = new TooltipManager();
		const host = document.createElement('button');
		host.textContent = 'Bold';
		document.body.appendChild(host);

		try {
			const tooltip = manager.attach(host, 'Bold')!;

			host.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
			host.dispatchEvent(new FocusEvent('focus', { bubbles: true }));

			expect(tooltip.parentNode).toBeNull();
			expect(tooltip.hidden).toBe(true);
			expect(host.hasAttribute('aria-describedby')).toBe(false);

			vi.advanceTimersByTime(299);
			expect(tooltip.parentNode).toBeNull();
			expect(tooltip.hidden).toBe(true);

			vi.advanceTimersByTime(1);
			expect(tooltip.parentNode).not.toBeNull();
			expect(tooltip.hidden).toBe(false);
			expect(host.getAttribute('aria-describedby')).toBe(tooltip.id);
		} finally {
			manager.detach(host);
			host.remove();
			vi.useRealTimers();
		}
	});

	it('row 14458 / reference-editor#16383: keyboard focus still shows toolbar tooltips immediately', () => {
		const manager = new TooltipManager();
		const host = document.createElement('button');
		host.textContent = 'Bold';
		document.body.appendChild(host);

		try {
			const tooltip = manager.attach(host, 'Bold')!;

			host.dispatchEvent(new FocusEvent('focus', { bubbles: true }));

			expect(tooltip.parentNode).not.toBeNull();
			expect(tooltip.hidden).toBe(false);
			expect(host.getAttribute('aria-describedby')).toBe(tooltip.id);
		} finally {
			manager.detach(host);
			host.remove();
		}
	});

	it('row 14793 / reference-editor#16949: tooltip is hidden after the pointer leaves during a hover race', () => {
		vi.useFakeTimers();
		const manager = new TooltipManager();
		const host = document.createElement('button');
		host.textContent = 'Heading';
		document.body.appendChild(host);

		try {
			const tooltip = manager.attach(host, 'Heading')!;
			host.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
			host.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
			vi.runOnlyPendingTimers();

			expect(tooltip.hidden).toBe(true);
			expect(host.hasAttribute('aria-describedby')).toBe(false);
		} finally {
			manager.detach(host);
			host.remove();
			vi.useRealTimers();
		}
	});
});
