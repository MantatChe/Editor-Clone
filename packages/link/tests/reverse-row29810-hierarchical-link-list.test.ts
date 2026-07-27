// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import LinkDialogView, {
	type LinkDialogExecuteValue,
	type LinkListItem,
} from '../src/linkdialogview.js';

describe('reverse row 29810 / tinymce#9869 hierarchical link list selection', () => {
	it('keeps a parent with both an href and children selectable', async () => {
		const items: readonly LinkListItem[] = [
			{
				title: 'Documentation',
				href: '/docs',
				children: [
					{ title: 'API reference', href: '/docs/api' },
					{ title: 'Tutorials', href: '/docs/tutorials' },
				],
			},
		];
		const dialog = new LinkDialogView(undefined, [], { linkList: items });
		const execute = vi.fn<(value: LinkDialogExecuteValue) => void>();
		dialog.on('execute', (_info, value) => execute(value as LinkDialogExecuteValue));
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		try {
			dialog.open();
			await Promise.resolve();

			const list = document.body.querySelector<HTMLSelectElement>(
				'select[aria-label="Predefined link"]',
			)!;
			expect([...list.options].map(option => [option.textContent, option.value, option.disabled])).toEqual([
				['None', '', false],
				['Documentation', '/docs', false],
				['↳ API reference', '/docs/api', false],
				['↳ Tutorials', '/docs/tutorials', false],
			]);

			list.value = '/docs';
			list.dispatchEvent(new Event('change', { bubbles: true }));
			expect(document.body.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')?.value).toBe(
				'/docs',
			);

			document.body.querySelector<HTMLButtonElement>('button[aria-label="Apply link"]')?.click();
			expect(execute).toHaveBeenCalledWith(expect.objectContaining({ href: '/docs' }));
		} finally {
			dialog.destroy();
		}
	});

	it('renders a group-only parent as a disabled label while keeping descendants selectable', async () => {
		const items: readonly LinkListItem[] = [
			{
				title: 'Company',
				children: [{ title: 'About us', href: '/about' }],
			},
		];
		const dialog = new LinkDialogView(undefined, [], { linkList: items });
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		try {
			dialog.open();
			await Promise.resolve();

			const options = [
				...document.body.querySelectorAll<HTMLOptionElement>(
					'select[aria-label="Predefined link"] option',
				),
			];
			expect(options.map(option => [option.textContent, option.value, option.disabled])).toEqual([
				['None', '', false],
				['Company', '', true],
				['↳ About us', '/about', false],
			]);
		} finally {
			dialog.destroy();
		}
	});

	it('accepts value aliases and ignores cyclic child references without losing valid entries', async () => {
		const group: { title: string; children: LinkListItem[] } = {
			title: 'Resources',
			children: [],
		};
		group.children.push({ title: 'Community', value: '/community' }, group);
		const dialog = new LinkDialogView(undefined, [], {
			linkList: [group],
		});
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		try {
			dialog.open();
			await Promise.resolve();

			const options = [
				...document.body.querySelectorAll<HTMLOptionElement>(
					'select[aria-label="Predefined link"] option',
				),
			];
			expect(options.map(option => [option.textContent, option.value, option.disabled])).toEqual([
				['None', '', false],
				['Resources', '', true],
				['↳ Community', '/community', false],
			]);
		} finally {
			dialog.destroy();
		}
	});
});
