// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { IconView } from '../src/index.js';

const SAFE_SVG = '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10v10H0z"/></svg>';

describe('IconView', () => {
	it('renders sanitized inline SVG with aria-hidden', () => {
		const icon = new IconView();
		icon.set('content', SAFE_SVG);
		icon.render();

		const svg = icon.element?.querySelector('svg');
		expect(svg).not.toBeNull();
		expect(svg?.getAttribute('aria-hidden')).toBe('true');
		expect(svg?.getAttribute('focusable')).toBe('false');
		expect(icon.element?.getAttribute('aria-hidden')).toBe('true');
	});

	it('row 15094 / reference-editor#17554: button icons are decorative and hidden from assistive-technology virtual cursors', () => {
		const icon = new IconView();
		icon.set('content', SAFE_SVG);
		icon.render();

		const wrapper = document.createElement('button');
		wrapper.setAttribute('aria-label', 'Bold');
		wrapper.append(icon.element!);
		document.body.appendChild(wrapper);

		expect(wrapper.getAttribute('aria-label')).toBe('Bold');
		expect(icon.element?.getAttribute('aria-hidden')).toBe('true');
		expect(icon.element?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
		expect(icon.element?.querySelector('svg')?.getAttribute('focusable')).toBe('false');
		wrapper.remove();
	});

	it('row 12064 / reference-editor#12597: preserves rendering attributes from the root svg', () => {
		const icon = new IconView();
		icon.set(
			'content',
			'<svg width="45" height="45" viewBox="0 0 45 45" fill="none" stroke="currentColor" xmlns="http://www.w3.org/2000/svg"><path d="M0 0h45v45H0z"/></svg>',
		);
		icon.render();

		const svg = icon.element?.querySelector('svg');
		expect(svg?.getAttribute('fill')).toBe('none');
		expect(svg?.getAttribute('stroke')).toBe('currentColor');
		expect(svg?.getAttribute('viewBox')).toBe('0 0 45 45');
		expect(svg?.getAttribute('width')).toBe('1em');
		expect(svg?.getAttribute('height')).toBe('1em');
	});

	it('row 12066 / reference-editor#12599: rich icons can opt out of the monochrome class while staying reset-excluded', () => {
		const icon = new IconView();
		icon.set({ content: SAFE_SVG, isMonochrome: false });
		icon.render();

		expect(icon.element?.classList.contains('ck-reset_all-excluded')).toBe(true);
		expect(icon.element?.classList.contains('ck-icon--monochrome')).toBe(false);

		icon.set('isMonochrome', true);
		expect(icon.element?.classList.contains('ck-icon--monochrome')).toBe(true);
	});

	it('row 14072 / reference-editor#15736: coerces non-string SVG content before trimming it', () => {
		const icon = new IconView();
		icon.set('content', { toString: () => SAFE_SVG } as unknown as string);

		expect(() => icon.render()).not.toThrow();
		expect(icon.element?.querySelector('svg')).not.toBeNull();
	});

	it('row 14121 / reference-editor#15802: empty toolbar icon content is a no-op instead of a null-source crash', () => {
		for (const content of [null, undefined]) {
			const icon = new IconView();
			icon.set('content', content as unknown as string);

			expect(() => icon.render()).not.toThrow();
			expect(icon.element?.querySelector('svg')).toBeNull();
		}
	});

	it('rejects script injection in SVG', () => {
		const icon = new IconView();
		icon.set('content', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
		expect(() => icon.render()).toThrow();
	});

	it('rejects external SVG paint and clip URLs', () => {
		const icon = new IconView();
		icon.set(
			'content',
			'<svg xmlns="http://www.w3.org/2000/svg"><path fill="url(https://attacker.test/p.svg)" d="M0 0h10v10H0z"/></svg>',
		);

		expect(() => icon.render()).toThrow();

		const clip = new IconView();
		clip.set(
			'content',
			'<svg xmlns="http://www.w3.org/2000/svg"><path clip-path="url(data:image/svg+xml,evil)" d="M0 0h10v10H0z"/></svg>',
		);

		expect(() => clip.render()).toThrow();
	});

	it('allows local SVG fragment URLs', () => {
		const icon = new IconView();
		icon.set(
			'content',
			'<svg xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="c"><path d="M0 0h10v10H0z"/></clipPath></defs><path clip-path="url(#c)" d="M0 0h10v10H0z"/></svg>',
		);

		icon.render();

		expect(icon.element?.querySelector('path[clip-path="url(#c)"]')).not.toBeNull();
	});
});
