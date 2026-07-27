// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import TooltipManager from '../src/tooltipmanager.js';

describe('issue corpus global row 7269 / reference-editor#5805', () => {
	it('allows long localized tooltip text to wrap within the viewport', () => {
		const manager = new TooltipManager();
		const host = document.createElement('button');
		host.textContent = 'Настройки';
		document.body.append(host);
		const tooltip = manager.attach(
			host,
			'Очень длинная подсказка для кнопки панели инструментов на русском языке',
		)!;

		try {
			host.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));

			expect(tooltip.hidden).toBe(false);
			expect(tooltip.style.whiteSpace).toBe('normal');
			expect(tooltip.style.overflowWrap).toBe('break-word');
			expect(tooltip.style.maxWidth).toBe('calc(100vw - 16px)');
		} finally {
			manager.detach(host);
			host.remove();
		}
	});
});
