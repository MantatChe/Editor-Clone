// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import LinkDialogView from '../src/linkdialogview.js';
import { computeLinkRuntimeAttributes, type LinkDecoratorSet } from '../src/decorators/linkdecoratorconfig.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus P0/P1 link regressions', () => {
	it('does not call automatic decorator callbacks for an empty URL (row 8542 / reference-editor#7649)', () => {
		const callback = vi.fn((href: string) => {
			if (href === '') throw new Error('empty URL should not be decorated');
			return true;
		});
		const decorators: LinkDecoratorSet = {
			automatic: [
				{
					id: 'externalGuard',
					mode: 'automatic',
					callback,
					attributes: { rel: 'nofollow' },
				},
			],
			manual: [],
		};

		const runtime = computeLinkRuntimeAttributes('', decorators, []);

		expect(callback).not.toHaveBeenCalled();
		expect(runtime.view).toEqual({});
	});

	it('keeps an unsaved link-dialog draft when Escape closes and the same dialog is reopened (row 2330 / reference-editor#4738)', () => {
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.set('value', { href: null, decorators: {} });

		dialog.open();
		const input = document.body.querySelector('input[aria-label="Link URL"]') as HTMLInputElement;
		input.value = 'https://draft.example/path';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

		expect(dialog.isOpen()).toBe(false);
		dialog.open();
		expect(input.value).toBe('https://draft.example/path');

		dialog.destroy();
	});

	it('hides the unlink action while creating a new link and shows it for an existing link (row 2420 / reference-editor#4749)', () => {
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		dialog.set('value', { href: null, decorators: {} });
		dialog.open();
		const unlink = document.body.querySelector('button[aria-label="Unlink"]') as HTMLButtonElement;
		expect(unlink.hidden).toBe(true);

		dialog.close();
		dialog.set('value', { href: 'https://example.com', decorators: {} });
		dialog.open();
		expect(unlink.hidden).toBe(false);

		dialog.destroy();
	});

	it('row 10991 / reference-editor#11115: manual decorator switch has aria-pressed before interaction', () => {
		const dialog = new LinkDialogView(undefined, [
			{
				id: 'downloadable',
				mode: 'manual',
				label: 'Downloadable',
				defaultValue: false,
				attributes: { download: 'download' },
			},
		]);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.open();

		const input = document.body.querySelector<HTMLInputElement>('input[aria-label="Downloadable"]')!;
		expect(input.getAttribute('aria-pressed')).toBe('false');
		input.checked = true;
		input.dispatchEvent(new Event('change', { bubbles: true }));
		expect(input.getAttribute('aria-pressed')).toBe('true');

		dialog.destroy();
	});

	it('preserves two manual decorators that both contribute CSS classes (row 7986 / reference-editor#6571)', async () => {
		const editor = await TestEditor.create({
			link: {
				decorators: {
					gallery: {
						mode: 'manual',
						label: 'Gallery',
						attributes: { class: 'gallery' },
					},
					whatever: {
						mode: 'manual',
						label: 'Whatever',
						attributes: { class: 'whatever' },
					},
				},
			},
		});

		editor.setData('<p><a href="/x" class="gallery whatever">Link</a></p>');

		expect(editor.getData()).toBe('<p><a href="/x" class="gallery whatever">Link</a></p>');
		await editor.destroy();
	});

	it('row 8979 / reference-editor#8230: manual target decorator updates the existing external link wrapper', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: true,
				decorators: {
					isExternal: {
						mode: 'manual',
						label: 'is top',
						attributes: { target: '_top' },
					},
				},
			},
		});
		editor.setData('<p>Some sample text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 5), writer.createPositionAt(paragraph, 11)),
			);
		});
		editor.execute('link', { href: 'https://www.google.com', decorators: { isExternal: true } });

		expect(editor.getData()).toBe(
			'<p>Some <a href="https://www.google.com" target="_top" rel="noopener noreferrer">sample</a> text</p>',
		);
		expect(editor.getData().match(/<a\b/g)).toHaveLength(1);
		await editor.destroy();
	});

	it('row 9293 / reference-editor#8686: configured custom protocols are preserved instead of rewritten to #', async () => {
		const editor = await TestEditor.create({
			link: {
				allowedProtocols: ['ourProtocol:'],
			},
		});

		editor.setData('<p>Custom</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 6)),
			);
		});
		editor.execute('link', { href: 'ourProtocol://some-address' });

		expect(editor.getData()).toBe('<p><a href="ourProtocol://some-address">Custom</a></p>');
		await editor.destroy();
	});

	it('row 13135 / reference-editor#14304: safeUrlProtocols alias preserves custom link protocols', async () => {
		const editor = await TestEditor.create({
			link: {
				safeUrlProtocols: 'web+demo|ftps?',
			},
		});

		editor.setData('<p>Custom</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 6)),
			);
		});
		editor.execute('link', { href: 'web+demo://ticket/42' });

		expect(editor.getData()).toBe('<p><a href="web+demo://ticket/42">Custom</a></p>');
		await editor.destroy();
	});
});
