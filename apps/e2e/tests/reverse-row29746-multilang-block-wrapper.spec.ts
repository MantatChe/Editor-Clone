// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';

const MULTILANG_HTML =
	'<span lang="en" class="multilang"><p>English text 1</p></span>' +
	'<span lang="de" class="multilang"><p>German text 1</p></span>' +
	'<p>break</p>' +
	'<span lang="en" class="multilang"><p>English text 2</p></span>' +
	'<span lang="de" class="multilang"><p>German text 2</p></span>';

test.describe('reverse corpus row 29746 / tinymce#9720', () => {
	test('browser data pipeline preserves explicitly allowed multilang wrappers around paragraphs', async ({
		page,
	}) => {
		await page.goto('/');
		const output = await page.evaluate(async input => {
			interface RuntimeEditorInstance {
				_bootstrap(plugins: unknown[]): Promise<void>;
				destroy(): Promise<void>;
				getData(): string;
				setData(data: string): void;
			}
			interface RuntimeEditorConstructor {
				new (config?: Record<string, unknown>): RuntimeEditorInstance;
			}
			const urls = [
				'/@fs/Users/developer/editor-clone-project/packages/core/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/paragraph/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/general-html-support/src/index.ts',
			];
			const [{ Editor }, { Paragraph }, { GeneralHtmlSupport }] = (await Promise.all(
				urls.map(url => import(/* @vite-ignore */ url)),
			)) as [{ Editor: RuntimeEditorConstructor }, { Paragraph: unknown }, { GeneralHtmlSupport: unknown }];
			class BrowserEditor extends Editor {}
			const editor = new BrowserEditor({
				generalHtmlSupport: {
					allow: [{ name: 'span', attributes: ['lang'], classes: ['multilang'] }, { name: 'p' }],
				},
				initialData: input,
			});
			await editor._bootstrap([Paragraph, GeneralHtmlSupport]);
			try {
				const first = editor.getData();
				editor.setData(first);
				return { first, second: editor.getData() };
			} finally {
				await editor.destroy();
			}
		}, MULTILANG_HTML);

		expect(output.first).toBe(MULTILANG_HTML);
		expect(output.second).toBe(MULTILANG_HTML);
	});
});
