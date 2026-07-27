// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test';
import {
	EDITABLE_SELECTOR,
	expectEditorHtmlIsParseable,
	getData,
	pasteHtml,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAWElEQVR42u3PQQ0AIBDAMMC/58MCP7KkVbDXdrszp04C+DPgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHg+SUwATzNImtWAAAAAElFTkSuQmCC';
const SELECT_ALL_SHORTCUT = process.platform === 'darwin' ? 'Meta+A' : 'Control+A';

async function boot(page: import('@playwright/test').Page): Promise<void> {
	await waitForClassicEditor(page);
}

async function selectDomTextRange(
	page: import('@playwright/test').Page,
	startNode: 'firstText' | 'strongText' | 'coloredText',
	startOffset: number,
	endOffset: number,
): Promise<void> {
	await page.evaluate(
		([nodeKind, start, end]) => {
			const root = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]')!;
			const paragraph = root.querySelector('p')!;
			let target: Text;
			if (nodeKind === 'strongText') {
				target = paragraph.querySelector('strong')!.firstChild as Text;
			} else if (nodeKind === 'coloredText') {
				target = paragraph.querySelector('span[style*="color"]')!.firstChild as Text;
			} else {
				target = paragraph.firstChild as Text;
			}
			const range = document.createRange();
			range.setStart(target, start as number);
			range.setEnd(target, end as number);
			const sel = window.getSelection()!;
			sel.removeAllRanges();
			sel.addRange(range);
		},
		[startNode, startOffset, endOffset],
	);
}

async function dispatchReplacementText(page: import('@playwright/test').Page, text: string): Promise<void> {
	await page.evaluate(replacement => {
		const editable = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]')!;
		editable.dispatchEvent(
			new InputEvent('beforeinput', {
				inputType: 'insertReplacementText',
				data: replacement,
				bubbles: true,
				cancelable: true,
			}),
		);
	}, text);
}

test.describe('editing semantics — selection, replace, delete, inherit', () => {
	test.describe.configure({ mode: 'serial' });

	test('replacement text keeps bold when a bold word is selected in the DOM', async ({ page }) => {
		await boot(page);
		await setData(page, '<p>say <strong>hello</strong>!</p>');
		await selectDomTextRange(page, 'strongText', 0, 5);
		await dispatchReplacementText(page, 'there');
		const data = await getData(page);
		expect(data).toContain('<strong>there</strong>');
		expect(data).not.toContain('hello');
		await expectEditorHtmlIsParseable(page);
	});

	test('continued typing after a bold replacement stays inside the bold run', async ({ page }) => {
		await boot(page);
		await setData(page, '<p>say <strong>hello</strong>!</p>');
		await selectDomTextRange(page, 'strongText', 0, 5);
		await dispatchReplacementText(page, 'the');
		await page.keyboard.type('re');
		const data = await getData(page);
		expect(data).toContain('<strong>there</strong>');
		await expectEditorHtmlIsParseable(page);
	});

	test('replacement text keeps inline color when colored text is selected', async ({ page }) => {
		await boot(page);
		await setData(page, '<p>Price: <span style="color: #ff0000">old</span> only</p>');
		await selectDomTextRange(page, 'coloredText', 0, 3);
		await dispatchReplacementText(page, 'new');
		const data = await getData(page);
		expect(data).toMatch(/color:\s*#ff0000/);
		expect(data).toContain('new');
		expect(data).not.toContain('>old<');
		await expectEditorHtmlIsParseable(page);
	});

	test('Backspace on a cross-format DOM selection removes mixed plain and bold text cleanly', async ({ page }) => {
		await boot(page);
		await setData(page, '<p>ab<strong>cd</strong>ef</p>');
		await page.evaluate(() => {
			const p = document.querySelector('[data-editor-clone-editable="true"] p')!;
			const left = p.childNodes[0] as Text;
			const strongText = p.querySelector('strong')!.firstChild as Text;
			const right = p.childNodes[2] as Text;
			const range = document.createRange();
			range.setStart(left, 1);
			range.setEnd(right, 1);
			const sel = window.getSelection()!;
			sel.removeAllRanges();
			sel.addRange(range);
			void strongText;
		});
		await page.keyboard.press('Backspace');
		await expect(page.locator(EDITABLE_SELECTOR)).toHaveText('af');
		await page.keyboard.type('Z');
		const data = await getData(page);
		expect(data).toBe('<p>aZf</p>');
	});

	test('Delete on a cross-format DOM selection removes mixed plain and bold text cleanly', async ({ page }) => {
		await boot(page);
		await setData(page, '<p>ab<strong>cd</strong>ef</p>');
		await page.evaluate(() => {
			const p = document.querySelector('[data-editor-clone-editable="true"] p')!;
			const left = p.childNodes[0] as Text;
			const right = p.childNodes[2] as Text;
			const range = document.createRange();
			range.setStart(left, 1);
			range.setEnd(right, 1);
			const sel = window.getSelection()!;
			sel.removeAllRanges();
			sel.addRange(range);
		});
		await page.keyboard.press('Delete');
		await expect(page.locator(EDITABLE_SELECTOR)).toHaveText('af');
		await page.keyboard.type('Z');
		const data = await getData(page);
		expect(data).toBe('<p>aZf</p>');
	});

	test('Enter in the middle of bold text splits the paragraph and keeps typing in the new line', async ({ page }) => {
		await boot(page);
		await setData(page, '<p><strong>abcdef</strong></p>');
		await page.evaluate(() => {
			const text = document.querySelector('[data-editor-clone-editable="true"] strong')!.firstChild as Text;
			const range = document.createRange();
			range.setStart(text, 3);
			range.collapse(true);
			window.getSelection()!.removeAllRanges();
			window.getSelection()!.addRange(range);
		});
		await page.keyboard.press('Enter');
		await page.keyboard.type('tail');
		const data = await getData(page);
		expect(data).toContain('abc');
		expect(data).toContain('tail');
		expect(data.match(/<p>/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
		await expectEditorHtmlIsParseable(page);
	});

	test('typing with a selected block image replaces the widget and inserts plain text', async ({ page }) => {
		await boot(page);
		await setData(
			page,
			`<p><strong>Lead</strong></p><figure class="image"><img src="${PNG}" alt="probe"></figure><p>tail</p>`,
		);
		await page.evaluate(text => {
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (
								fn: (writer: {
									createRangeOn: (element: unknown) => unknown;
									setSelection: (range: unknown) => void;
								}) => void,
							) => void;
							getRoot: (name: string) => { getChild: (index: number) => unknown } | null;
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			const image = editor.model.getRoot('main')!.getChild(1);
			editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
			editor.editing.forceRender();
			const editable = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]')!;
			editable.focus();
			editable.dispatchEvent(
				new InputEvent('beforeinput', {
					inputType: 'insertText',
					data: text as string,
					bubbles: true,
					cancelable: true,
				}),
			);
		}, 'replaced');
		const data = await getData(page);
		expect(data).toContain('<p>replaced</p>');
		expect(data).toContain('<p>tail</p>');
		expect(data).not.toContain('<figure');
		expect(data).not.toContain('probe');
		await expectEditorHtmlIsParseable(page);
	});

	test('typing after replacing a selected image does not inherit bold from the preceding paragraph', async ({
		page,
	}) => {
		await boot(page);
		await setData(
			page,
			`<p><strong>Lead</strong></p><figure class="image"><img src="${PNG}" alt="probe"></figure><p>tail</p>`,
		);
		await page.evaluate(text => {
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (
								fn: (writer: {
									createRangeOn: (element: unknown) => unknown;
									setSelection: (range: unknown) => void;
								}) => void,
							) => void;
							getRoot: (name: string) => { getChild: (index: number) => unknown } | null;
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			const image = editor.model.getRoot('main')!.getChild(1);
			editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
			editor.editing.forceRender();
			const editable = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]')!;
			editable.focus();
			editable.dispatchEvent(
				new InputEvent('beforeinput', {
					inputType: 'insertText',
					data: text as string,
					bubbles: true,
					cancelable: true,
				}),
			);
		}, 'plain');
		const data = await getData(page);
		expect(data).toMatch(/<p>plain<\/p>/);
		expect(data).not.toMatch(/<strong>plain<\/strong>/);
		await expectEditorHtmlIsParseable(page);
	});

	test('Backspace with a selected block image removes the widget and leaves surrounding paragraphs', async ({
		page,
	}) => {
		await boot(page);
		await setData(page, `<p>before</p><figure class="image"><img src="${PNG}" alt="probe"></figure><p>after</p>`);
		await page.evaluate(() => {
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (
								fn: (writer: {
									createRangeOn: (element: unknown) => unknown;
									setSelection: (range: unknown) => void;
								}) => void,
							) => void;
							getRoot: (name: string) => { getChild: (index: number) => unknown } | null;
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			const image = editor.model.getRoot('main')!.getChild(1);
			editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
			editor.editing.forceRender();
			const editable = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]')!;
			editable.focus();
			editable.dispatchEvent(
				new InputEvent('beforeinput', {
					inputType: 'deleteContentBackward',
					bubbles: true,
					cancelable: true,
				}),
			);
		});
		const data = await getData(page);
		expect(data).toBe('<p>before</p><p>after</p>');
		await expectEditorHtmlIsParseable(page);
	});

	test('select-all shortcut then Backspace clears the mixed document before the next typing', async ({ page }) => {
		await boot(page);
		await setData(
			page,
			`<p>before</p>` +
				`<table><tr><td><p>cell</p></td></tr></table>` +
				`<figure class="image"><img src="${PNG}" alt="probe"></figure>` +
				`<p><strong>after</strong></p>`,
		);

		await page.locator(EDITABLE_SELECTOR).click();
		await page.keyboard.press(SELECT_ALL_SHORTCUT);
		await page.keyboard.press('Backspace');
		await page.keyboard.type('reset');

		const data = await getData(page);
		expect(data).toBe('<p>reset</p>');
		expect(data).not.toContain('<table');
		expect(data).not.toContain('<figure');
		expect(data).not.toContain('<strong>');
		await expectEditorHtmlIsParseable(page);
	});

	test('select-all shortcut then typing replaces the whole mixed document exactly once', async ({ page }) => {
		await boot(page);
		await setData(
			page,
			`<p>before</p>` +
				`<table><tr><td><p>cell</p></td></tr></table>` +
				`<figure class="image"><img src="${PNG}" alt="probe"></figure>` +
				`<p><strong>after</strong></p>`,
		);

		await page.locator(EDITABLE_SELECTOR).click();
		await page.keyboard.press(SELECT_ALL_SHORTCUT);
		await page.keyboard.type('clean slate');

		const data = await getData(page);
		expect(data).toBe('<p>clean slate</p>');
		await expect(page.locator(EDITABLE_SELECTOR)).toHaveText('clean slate');
		await expectEditorHtmlIsParseable(page);
	});

	test('select-all shortcut then rich HTML paste replaces the whole mixed document', async ({ page }) => {
		await boot(page);
		await setData(
			page,
			`<p>before</p>` +
				`<table><tr><td><p>cell</p></td></tr></table>` +
				`<figure class="image"><img src="${PNG}" alt="probe"></figure>` +
				`<p><strong>after</strong></p>`,
		);

		await page.locator(EDITABLE_SELECTOR).click();
		await page.keyboard.press(SELECT_ALL_SHORTCUT);
		await pasteHtml(page, '<h2>Pasted</h2><ul><li>one</li><li><strong>two</strong></li></ul>');

		const data = await getData(page);
		expect(data.match(/Pasted/g)).toHaveLength(1);
		expect(data).toContain('<h2>Pasted</h2>');
		expect(data).toContain('<ul>');
		expect(data).toContain('<li>one</li>');
		expect(data).toContain('<strong>two</strong>');
		expect(data).not.toContain('before');
		expect(data).not.toContain('cell');
		expect(data).not.toContain('probe');
		expect(data).not.toContain('after');
		expect(data).not.toContain('<table');
		expect(data).not.toContain('<figure');
		await expectEditorHtmlIsParseable(page);
	});

	test('typing at caret after bold text inside a paragraph extends the bold run', async ({ page }) => {
		await boot(page);
		await setData(page, '<p>plain <strong>bold</strong></p>');
		await page.evaluate(() => {
			const text = document.querySelector('[data-editor-clone-editable="true"] strong')!.firstChild as Text;
			const range = document.createRange();
			range.setStart(text, text.data.length);
			range.collapse(true);
			window.getSelection()!.removeAllRanges();
			window.getSelection()!.addRange(range);
		});
		await page.keyboard.type('X');
		const data = await getData(page);
		expect(data).toMatch(/<strong>boldX<\/strong>/);
	});
});
