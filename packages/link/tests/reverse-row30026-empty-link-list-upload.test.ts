// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import LinkDialogView, { type LinkDialogExecuteValue } from '../src/linkdialogview.js';

describe('reverse row 30026 / tinymce#10806 empty link list upload', () => {
	it('keeps a None option and completes document upload when the configured link list is empty', async () => {
		const upload = vi.fn(async () => ({ url: '/uploads/report.pdf' }));
		const dialog = new LinkDialogView(undefined, [], {
			linkList: [],
			upload: {
				handler: upload,
				accept: ['application/pdf'],
				maxBytes: 1024,
			},
		});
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
			expect([...list.options].map(option => [option.value, option.textContent])).toEqual([['', 'None']]);

			const fileInput = document.body.querySelector<HTMLInputElement>(
				'input[aria-label="Upload document"]',
			)!;
			const file = new File(['pdf'], 'report.pdf', { type: 'application/pdf' });
			Object.defineProperty(fileInput, 'files', { configurable: true, value: [file] });
			fileInput.dispatchEvent(new Event('change', { bubbles: true }));
			await new Promise<void>(resolve => setTimeout(resolve, 0));

			expect(upload).toHaveBeenCalledWith(
				file,
				expect.objectContaining({ signal: expect.any(AbortSignal) }),
			);
			expect(document.body.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')?.value).toBe(
				'/uploads/report.pdf',
			);
			expect(document.body.querySelector('[role="status"]')?.textContent).toBe('Upload complete');

			document.body.querySelector<HTMLButtonElement>('button[aria-label="Apply link"]')?.click();
			expect(execute).toHaveBeenCalledWith(
				expect.objectContaining({ href: '/uploads/report.pdf' }),
			);
		} finally {
			dialog.destroy();
		}
	});

	it('loads asynchronous predefined links and copies the selected href into the URL field', async () => {
		const dialog = new LinkDialogView(undefined, [], {
			linkList: async () => [
				{ title: 'Pricing', href: '/pricing' },
				{ title: 'Support', href: '/support' },
			],
		});
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		try {
			dialog.open();
			await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

			const list = document.body.querySelector<HTMLSelectElement>(
				'select[aria-label="Predefined link"]',
			)!;
			expect([...list.options].map(option => option.textContent)).toEqual(['None', 'Pricing', 'Support']);
			expect(list.disabled).toBe(false);

			list.value = '/support';
			list.dispatchEvent(new Event('change', { bubbles: true }));
			expect(document.body.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')?.value).toBe(
				'/support',
			);
		} finally {
			dialog.destroy();
		}
	});

	it('validates file size and type before invoking the upload handler', async () => {
		const upload = vi.fn(async () => '/uploads/report.pdf');
		const dialog = new LinkDialogView(undefined, [], {
			upload: {
				handler: upload,
				accept: ['application/pdf'],
				maxBytes: 2,
			},
		});
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		try {
			dialog.open();
			const fileInput = document.body.querySelector<HTMLInputElement>(
				'input[aria-label="Upload document"]',
			)!;
			Object.defineProperty(fileInput, 'files', {
				configurable: true,
				value: [new File(['too large'], 'report.pdf', { type: 'application/pdf' })],
			});
			fileInput.dispatchEvent(new Event('change', { bubbles: true }));
			await Promise.resolve();

			expect(upload).not.toHaveBeenCalled();
			expect(document.body.querySelector('[role="status"]')?.textContent).toContain('byte upload limit');
		} finally {
			dialog.destroy();
		}
	});

	it('reports handler failures without applying a broken URL', async () => {
		const dialog = new LinkDialogView(undefined, [], {
			upload: {
				handler: async () => {
					throw new Error('Upload service unavailable');
				},
			},
		});
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		try {
			dialog.open();
			const fileInput = document.body.querySelector<HTMLInputElement>(
				'input[aria-label="Upload document"]',
			)!;
			Object.defineProperty(fileInput, 'files', {
				configurable: true,
				value: [new File(['doc'], 'report.pdf', { type: 'application/pdf' })],
			});
			fileInput.dispatchEvent(new Event('change', { bubbles: true }));
			await new Promise<void>(resolve => setTimeout(resolve, 0));

			expect(document.body.querySelector('[role="status"]')?.textContent).toBe(
				'Upload service unavailable',
			);
			expect(document.body.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')?.value).toBe(
				'',
			);
		} finally {
			dialog.destroy();
		}
	});
});
