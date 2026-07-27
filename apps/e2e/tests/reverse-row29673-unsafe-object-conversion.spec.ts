// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';

test.describe('reverse row 29673 / tinymce#9516 unsafe object conversion', () => {
	test('object-to-iframe conversion respects invalid_elements and keeps converted embeds restricted', async ({
		page,
	}) => {
		await page.goto('/');
		const results = await page.evaluate(async () => {
			const urls = [
				'/@fs/Users/developer/editor-clone-project/packages/classic-editor/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/paragraph/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/clipboard/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/general-html-support/src/index.ts',
			];
			const [{ ClassicEditor }, { Paragraph }, { Clipboard }, { GeneralHtmlSupport }] = (await Promise.all(
				urls.map(url => import(/* @vite-ignore */ url)),
			)) as [
				{
					ClassicEditor: {
						create(
							source: HTMLElement,
							config: Record<string, unknown>,
						): Promise<{
							ui: { view: { editableView: { element: HTMLElement } } };
							getData(): string;
							destroy(): Promise<void>;
						}>;
					};
				},
				{ Paragraph: unknown },
				{ Clipboard: unknown },
				{ GeneralHtmlSupport: unknown },
			];

			const run = async (invalidElements: string) => {
				const source = document.createElement('div');
				source.innerHTML = '<p></p>';
				document.body.append(source);
				const editor = await ClassicEditor.create(source, {
					plugins: [Paragraph, GeneralHtmlSupport, Clipboard],
					toolbar: { items: [] },
					convert_unsafe_embeds: true,
					invalid_elements: invalidElements,
				});
				const transfer = new DataTransfer();
				transfer.setData(
					'text/html',
					'<object data="/embed-fixture" type="text/html" title="Pasted embed"></object>',
				);
				const paste = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
				Object.defineProperty(paste, 'clipboardData', { value: transfer });
				editor.ui.view.editableView.element.dispatchEvent(paste);
				const iframe = editor.ui.view.editableView.element.querySelector('iframe');
				const result = {
					data: editor.getData(),
					iframeCount: editor.ui.view.editableView.element.querySelectorAll('iframe').length,
					iframes: Array.from(editor.ui.view.editableView.element.querySelectorAll('iframe')).map(
						element => element.outerHTML,
					),
					sandbox: iframe?.getAttribute('sandbox') ?? null,
					referrerPolicy: iframe?.getAttribute('referrerpolicy') ?? null,
					prevented: paste.defaultPrevented,
				};
				await editor.destroy();
				return result;
			};

			return {
				invalid: await run('applet,canvas,form,iframe'),
				valid: await run('applet,canvas,form'),
			};
		});

		expect(results.invalid).toEqual({
			data: '<p></p>',
			iframeCount: 0,
			iframes: [],
			sandbox: null,
			referrerPolicy: null,
			prevented: true,
		});
		expect(results.valid).toEqual({
			data:
				'<iframe src="/embed-fixture" title="Pasted embed" sandbox="" loading="lazy" ' +
				'referrerpolicy="no-referrer"></iframe>',
			iframeCount: 1,
			iframes: [
				'<iframe src="/embed-fixture" title="Pasted embed" sandbox="" loading="lazy" ' +
					'referrerpolicy="no-referrer" class="editor-ghs-object" data-editor-clone-ghs="true" ' +
					'contenteditable="false"></iframe>',
			],
			sandbox: '',
			referrerPolicy: 'no-referrer',
			prevented: true,
		});
	});
});
