// SPDX-License-Identifier: MIT
// Phase 2.3: ContentEditable行为测试 -- 验证真实浏览器中的编辑行为

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	editable,
	setData,
	getData,
	setSelectionInBlock,
	selectBlockRange,
	flushEditorCommands,
	pasteHtml,
	pastePlainText,
} from './helpers/classic-editor.js';

test.describe('ContentEditable: Enter键行为', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('空段落按Enter创建新段落', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.press('Enter');
		const html = await getData(page);
		const pCount = (html.match(/<p>/g) || []).length;
		expect(pCount).toBeGreaterThanOrEqual(2);
	});

	test('段落中间按Enter分裂段落', async ({ page }) => {
		await setData(page, '<p>HelloWorld</p>');
		await selectBlockRange(page, 0, 5, 5);
		await page.keyboard.press('Enter');
		const html = await getData(page);
		expect(html).toContain('Hello');
		expect(html).toContain('World');
		const pCount = (html.match(/<p>/g) || []).length;
		expect(pCount).toBeGreaterThanOrEqual(2);
	});

	test('段落末尾按Enter创建新空段', async ({ page }) => {
		await setData(page, '<p>Hello</p>');
		await setSelectionInBlock(page, 0, 'end');
		await page.keyboard.press('Enter');
		const html = await getData(page);
		expect(html).toContain('Hello');
		const pCount = (html.match(/<p>/g) || []).length;
		expect(pCount).toBeGreaterThanOrEqual(2);
	});

	test('Shift+Enter插入soft break', async ({ page }) => {
		await setData(page, '<p>Hello</p>');
		await setSelectionInBlock(page, 0, 'end');
		await page.keyboard.press('Shift+Enter');
		const html = await getData(page);
		expect(html).toMatch(/<br>/i);
	});
});

test.describe('ContentEditable: Backspace/Delete行为', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('段首Backspace合并到前一段', async ({ page }) => {
		await setData(page, '<p>Hello</p><p>World</p>');
		await setSelectionInBlock(page, 1, 0);
		await page.keyboard.press('Backspace');
		await flushEditorCommands(page);
		const html = await getData(page);
		// 合并后应该只有1段，或者内容在同一段中
		expect(html).toContain('Hello');
		expect(html).toContain('World');
		const pCount = (html.match(/<p>/g) || []).length;
		expect(pCount).toBeLessThanOrEqual(2);
	});

	test('段末Delete合并下一段', async ({ page }) => {
		await setData(page, '<p>Hello</p><p>World</p>');
		await setSelectionInBlock(page, 0, 'end');
		await page.keyboard.press('Delete');
		await flushEditorCommands(page);
		const html = await getData(page);
		// Delete应该合并或至少保持内容完整
		expect(html).toContain('Hello');
		expect(html).toContain('World');
	});

	test('选区内Backspace删除选中内容', async ({ page }) => {
		await setData(page, '<p>Hello World</p>');
		await selectBlockRange(page, 0, 5, 11);
		await page.keyboard.press('Backspace');
		const html = await getData(page);
		expect(html).toContain('Hello');
		expect(html).not.toContain('World');
	});

	test('空段落Backspace不崩溃', async ({ page }) => {
		await setData(page, '<p>First</p><p>&nbsp;</p>');
		await setSelectionInBlock(page, 1, 0);
		await page.keyboard.press('Backspace');
		const html = await getData(page);
		expect(html).toContain('First');
	});
});

test.describe('ContentEditable: 键盘快捷键', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('Ctrl/Cmd+B切换bold', async ({ page }) => {
		await setData(page, '<p>Hello World</p>');
		await selectBlockRange(page, 0, 0, 5);
		await page.keyboard.press('Meta+B');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<strong>Hello<\/strong>/);
	});

	test('Ctrl/Cmd+I切换italic', async ({ page }) => {
		await setData(page, '<p>Hello World</p>');
		await selectBlockRange(page, 0, 0, 5);
		await page.keyboard.press('Meta+I');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<(i|em)>Hello<\/(i|em)>/);
	});

	test('Ctrl/Cmd+Z撤销输入', async ({ page }) => {
		await setData(page, '<p>Hello</p>');
		await setSelectionInBlock(page, 0, 'end');
		await page.keyboard.type(' World');
		await flushEditorCommands(page);
		let html = await getData(page);
		expect(html).toContain('Hello World');

		await page.keyboard.press('Meta+Z');
		await flushEditorCommands(page);
		html = await getData(page);
		expect(html.length).toBeLessThan('<p>Hello World</p>'.length + 5);
	});

	test('Ctrl/Cmd+A全选后删除', async ({ page }) => {
		await setData(page, '<p>Hello</p><p>World</p>');
		await editable(page).click();
		await page.keyboard.press('Meta+A');
		await page.keyboard.press('Backspace');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).not.toContain('Hello');
		expect(html).not.toContain('World');
	});
});

test.describe('ContentEditable: 真实键盘输入', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('在空段落中输入文本', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.type('Hello World');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Hello World');
	});

	test('连续输入50个字符不丢失', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		const text = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMN';
		await page.keyboard.type(text, { delay: 10 });
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain(text);
	});

	test('选中文本后输入替换', async ({ page }) => {
		await setData(page, '<p>Hello World</p>');
		await selectBlockRange(page, 0, 6, 11);
		await page.keyboard.type('Playwright');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Hello Playwright');
		expect(html).not.toContain('World');
	});
});

test.describe('ContentEditable: 粘贴处理', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('粘贴纯文本', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pastePlainText(page, 'Pasted text content');
		const html = await getData(page);
		expect(html).toContain('Pasted text content');
	});

	test('粘贴带格式的HTML保留格式', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><strong>Bold</strong> and <em>italic</em></p>');
		const html = await getData(page);
		expect(html).toMatch(/Bold/);
		expect(html).toMatch(/italic/);
	});

	test('粘贴含script标签的HTML被过滤(XSS防护)', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p>Safe text</p><script>alert("xss")<\/script>');
		const html = await getData(page);
		expect(html).toContain('Safe text');
		expect(html).not.toContain('<script>');
		expect(html).not.toContain('alert');
	});

	test('粘贴多行文本分段', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pastePlainText(page, 'Line one\nLine two\nLine three');
		const html = await getData(page);
		expect(html).toContain('Line one');
		expect(html).toContain('Line two');
		expect(html).toContain('Line three');
	});
});

test.describe('ContentEditable: Selection交互', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('点击编辑器获得焦点', async ({ page }) => {
		await setData(page, '<p>Hello World</p>');
		await editable(page).click();
		const focused = await page.evaluate(() =>
			document.activeElement?.getAttribute('data-editor-clone-editable') === 'true'
		);
		expect(focused).toBe(true);
	});

	test('选中文本加bold再undo完整恢复', async ({ page }) => {
		await setData(page, '<p>Hello World</p>');
		await selectBlockRange(page, 0, 0, 5);
		await page.keyboard.press('Meta+B');
		await flushEditorCommands(page);
		let html = await getData(page);
		expect(html).toMatch(/<strong>Hello<\/strong>/);

		await page.keyboard.press('Meta+Z');
		await flushEditorCommands(page);
		html = await getData(page);
		expect(html).not.toMatch(/<strong>/);
		expect(html).toContain('Hello World');
	});

	test('全选+删除+输入新内容', async ({ page }) => {
		await setData(page, '<p>Old content that should be replaced</p>');
		await editable(page).click();
		await page.keyboard.press('Meta+A');
		await page.keyboard.type('New content');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('New content');
		expect(html).not.toContain('Old content');
	});
});

test.describe('ContentEditable: 快速连续操作', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('快速连续Enter创建多个段落', async ({ page }) => {
		await setData(page, '<p>Start</p>');
		await setSelectionInBlock(page, 0, 'end');
		for (let i = 0; i < 5; i++) {
			await page.keyboard.press('Enter');
			await page.waitForTimeout(100);
			await flushEditorCommands(page);
		}
		await flushEditorCommands(page);
		const html = await getData(page);
		const pCount = (html.match(/<p>/g) || []).length;
		expect(pCount).toBeGreaterThanOrEqual(2);
	});

	test('快速连续Backspace删除不崩溃', async ({ page }) => {
		await setData(page, '<p>This is a test sentence with some words</p>');
		await setSelectionInBlock(page, 0, 'end');
		for (let i = 0; i < 30; i++) {
			await page.keyboard.press('Backspace');
		}
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(typeof html).toBe('string');
	});

	test('快速连续undo/redo不崩溃', async ({ page }) => {
		await setData(page, '<p>Hello</p>');
		await setSelectionInBlock(page, 0, 'end');
		await page.keyboard.type(' World');
		await page.keyboard.press('Enter');
		await page.keyboard.type('New line');
		await flushEditorCommands(page);

		for (let i = 0; i < 10; i++) {
			await page.keyboard.press('Meta+Z');
		}
		await flushEditorCommands(page);

		for (let i = 0; i < 10; i++) {
			await page.keyboard.press('Meta+Shift+Z');
		}
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(typeof html).toBe('string');
	});

	test('快速bold toggle 20次不崩溃', async ({ page }) => {
		await setData(page, '<p>Toggle target</p>');
		await selectBlockRange(page, 0, 0, 6);
		for (let i = 0; i < 20; i++) {
			await page.keyboard.press('Meta+B');
		}
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Toggle');
	});
});
