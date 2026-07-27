// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { StyleDropdownView, type StyleDefinition } from '../src/index.js';

const definition: StyleDefinition = {
	name: 'strong-accent',
	element: 'strong',
	classes: ['strong-accent'],
	label: 'Strong accent',
};

describe('reverse row 29800 / tinymce#9840 style-preview computed-style guard', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		document.querySelectorAll('[data-editor-style-preview-probe]').forEach(element => element.remove());
	});

	it('renders a configured style preview from safe computed-style values', () => {
		const nativeGetComputedStyle = window.getComputedStyle.bind(window);
		const getComputedStyleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
			if ((element as HTMLElement).dataset.ckeStylePreviewProbe === 'strong-accent') {
				return {
					color: 'rgb(18, 52, 86)',
					backgroundColor: 'rgba(0, 0, 0, 0)',
					fontFamily: 'Georgia',
					fontSize: '18px',
					fontStyle: 'italic',
					fontWeight: '700',
					letterSpacing: '1px',
					textDecoration: 'underline',
					textTransform: 'uppercase',
				} as CSSStyleDeclaration;
			}
			return nativeGetComputedStyle(element);
		});
		const dropdown = new StyleDropdownView(undefined, [definition]);

		dropdown.render();

		const option = dropdown.element?.querySelector('option[value="strong-accent"]') as HTMLOptionElement;
		expect(getComputedStyleSpy).toHaveBeenCalled();
		expect(option.dataset.stylePreview).toBe('ready');
		expect(option.style.color).toBe('rgb(18, 52, 86)');
		expect(option.style.fontFamily).toBe('Georgia');
		expect(option.style.fontWeight).toBe('700');
		expect(option.style.textTransform).toBe('uppercase');
	});

	it('opens without crashing when the platform returns no computed-style object', () => {
		const getComputedStyleSpy = vi
			.spyOn(window, 'getComputedStyle')
			.mockReturnValue(undefined as unknown as CSSStyleDeclaration);
		const dropdown = new StyleDropdownView(undefined, [definition]);

		expect(() => dropdown.render()).not.toThrow();

		const option = dropdown.element?.querySelector('option[value="strong-accent"]') as HTMLOptionElement;
		expect(getComputedStyleSpy).toHaveBeenCalled();
		expect(option.dataset.stylePreview).toBe('unavailable');
		expect(option.textContent).toBe('Strong accent');
	});
});
