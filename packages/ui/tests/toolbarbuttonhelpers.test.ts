// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from '../src/toolbarbuttonhelpers.js';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M4 10h12" stroke="currentColor" stroke-width="1.5"/></svg>';

describe('toolbarbuttonhelpers', () => {
	it('sizes inline toolbar icons like ButtonView', () => {
		const button = document.createElement('button');
		button.innerHTML = `<span class="ck ck-button__icon">${ICON}</span>${createVisuallyHiddenButtonLabel('Link')}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		document.body.appendChild(button);

		const svg = button.querySelector('svg');
		const iconHost = button.querySelector<HTMLElement>('.ck-button__icon');
		expect(svg?.getAttribute('width')).toBe('1em');
		expect(svg?.getAttribute('height')).toBe('1em');
		expect(iconHost?.style.width).toBe('1.125rem');
		expect(iconHost?.style.height).toBe('1.125rem');

		button.remove();
	});
});
