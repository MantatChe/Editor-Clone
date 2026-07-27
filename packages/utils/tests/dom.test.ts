// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { scrollViewportToShowTarget } from '../src/dom.js';

describe('DOM scroll helpers', () => {
	it('row 13205 / reference-editor#14395: scrolls an inner viewport before touching window scroll', () => {
		const host = document.createElement('div');
		const target = document.createElement('h2');
		document.body.appendChild(host);
		host.appendChild(target);
		host.style.overflow = 'hidden';
		Object.defineProperty(host, 'clientHeight', { value: 100, configurable: true });
		Object.defineProperty(host, 'scrollHeight', { value: 800, configurable: true });
		Object.defineProperty(host, 'offsetHeight', { value: 100, configurable: true });
		Object.defineProperty(host, 'offsetWidth', { value: 400, configurable: true });
		Object.defineProperty(host, 'clientWidth', { value: 400, configurable: true });
		Object.defineProperty(host, 'getBoundingClientRect', {
			value: () => ({ left: 0, top: 0, right: 400, bottom: 100, width: 400, height: 100 }),
			configurable: true,
		});
		Object.defineProperty(target, 'getBoundingClientRect', {
			value: () => ({
				left: 0,
				top: host.scrollTop === 0 ? 300 : 20,
				right: 100,
				bottom: host.scrollTop === 0 ? 330 : 50,
				width: 100,
				height: 30,
			}),
			configurable: true,
		});
		const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

		const changed = scrollViewportToShowTarget({
			viewport: window,
			target,
			alignToTop: true,
			forceScroll: true,
		});

		expect(changed).toBe(true);
		expect(host.scrollTop).toBe(300);
		expect(scrollTo).not.toHaveBeenCalled();
		host.remove();
		scrollTo.mockRestore();
	});

	it('row 13337 / reference-editor#14598: scrollViewportToShowTarget stops ancestor scrolling at a limiter', () => {
		const outer = document.createElement('div');
		const inner = document.createElement('div');
		const target = document.createElement('h2');
		document.body.appendChild(outer);
		outer.appendChild(inner);
		inner.appendChild(target);
		outer.style.overflow = 'hidden';
		inner.style.overflow = 'hidden';
		for (const element of [outer, inner]) {
			Object.defineProperty(element, 'clientHeight', { value: 100, configurable: true });
			Object.defineProperty(element, 'scrollHeight', { value: 800, configurable: true });
			Object.defineProperty(element, 'offsetHeight', { value: 100, configurable: true });
			Object.defineProperty(element, 'offsetWidth', { value: 400, configurable: true });
			Object.defineProperty(element, 'clientWidth', { value: 400, configurable: true });
		}
		Object.defineProperty(outer, 'getBoundingClientRect', {
			value: () => ({ left: 0, top: 0, right: 400, bottom: 100, width: 400, height: 100 }),
			configurable: true,
		});
		Object.defineProperty(inner, 'getBoundingClientRect', {
			value: () => ({ left: 0, top: 0, right: 400, bottom: 100, width: 400, height: 100 }),
			configurable: true,
		});
		Object.defineProperty(target, 'getBoundingClientRect', {
			value: () => ({
				left: 0,
				top: inner.scrollTop === 0 ? 250 : 30,
				right: 100,
				bottom: inner.scrollTop === 0 ? 280 : 60,
				width: 100,
				height: 30,
			}),
			configurable: true,
		});
		const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

		const changed = scrollViewportToShowTarget({
			viewport: window,
			target,
			limiter: inner,
			alignToTop: true,
			forceScroll: true,
		});

		expect(changed).toBe(true);
		expect(inner.scrollTop).toBe(250);
		expect(outer.scrollTop).toBe(0);
		expect(scrollTo).not.toHaveBeenCalled();
		outer.remove();
		scrollTo.mockRestore();
	});
});
