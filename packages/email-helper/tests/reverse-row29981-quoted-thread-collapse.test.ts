// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { EmailQuotedThreadController } from '../src/index.js';

describe('reverse row 29981 / tinymce#10494 quoted email thread collapsing', () => {
	it('hides prior-message markup behind an accessible Gmail-like placeholder without deleting it', () => {
		const root = document.createElement('div');
		const initial =
			'<p>My reply</p><blockquote type="cite"><p>Previous message</p><blockquote type="cite">Older</blockquote></blockquote>';
		root.innerHTML = initial;
		document.body.append(root);
		const onToggle = vi.fn();
		const controller = new EmailQuotedThreadController(root, {
			placeholderLabel: 'Show quoted message',
			hideLabel: 'Hide quoted message',
			onToggle,
		});

		expect(controller.refresh()).toBe(1);
		const quote = root.querySelector<HTMLElement>('blockquote[type="cite"]')!;
		const button = root.querySelector<HTMLButtonElement>('button[data-editor-clone-email-quote-toggle]')!;
		expect(quote.hidden).toBe(true);
		expect(button.textContent).toBe('Show quoted message');
		expect(button.getAttribute('aria-expanded')).toBe('false');
		expect(root.querySelectorAll('button[data-editor-clone-email-quote-toggle]')).toHaveLength(1);
		expect(quote.textContent).toContain('Previous message');

		button.click();
		expect(quote.hidden).toBe(false);
		expect(button.textContent).toBe('Hide quoted message');
		expect(button.getAttribute('aria-expanded')).toBe('true');
		expect(onToggle).toHaveBeenLastCalledWith(expect.objectContaining({ expanded: true, element: quote }));

		button.click();
		expect(quote.hidden).toBe(true);
		controller.destroy();
		expect(root.innerHTML).toBe(initial);
		root.remove();
	});

	it('supports custom selectors and showAll/hideAll lifecycle control', () => {
		const root = document.createElement('div');
		root.innerHTML =
			'<p>Reply</p><section data-mail-history="one">First</section><section data-mail-history="two" hidden>Second</section>';
		const controller = new EmailQuotedThreadController(root, {
			selectors: ['[data-mail-history]'],
		});

		expect(controller.refresh()).toBe(2);
		controller.showAll();
		expect([...root.querySelectorAll<HTMLElement>('[data-mail-history]')].every(element => !element.hidden)).toBe(
			true,
		);
		controller.hideAll();
		expect([...root.querySelectorAll<HTMLElement>('[data-mail-history]')].every(element => element.hidden)).toBe(
			true,
		);
		controller.destroy();
		expect(root.querySelector('[data-mail-history="one"]')?.hasAttribute('hidden')).toBe(false);
		expect(root.querySelector('[data-mail-history="two"]')?.hasAttribute('hidden')).toBe(true);
	});
});
