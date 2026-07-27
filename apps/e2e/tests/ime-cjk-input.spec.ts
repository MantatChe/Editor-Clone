// SPDX-License-Identifier: MIT
// IME/CJK 输入行为测试 -- 模拟中日韩输入法的composition事件

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	editable,
	setSelectionInBlock,
	flushEditorCommands,
	expectEditorHtmlIsParseable,
} from './helpers/classic-editor.js';
import { executeEditor } from './helpers/editor-command.js';
import { assertModelInvariants } from './helpers/oracles.js';

// Playwright的CDP session可以模拟IME composition
// 对于不支持imeSetComposition的浏览器，用dispatchEvent模拟

async function simulateIMEComposition(page: import('@playwright/test').Page, text: string, commitText: string) {
	const editableEl = editable(page);
	await editableEl.evaluate(node => {
		if (node instanceof HTMLElement) node.focus();
	});

	// 通过page.evaluate派发composition事件序列
	await page.evaluate(
		([compositionText, finalText]) => {
			const el = document.querySelector('[data-editor-clone-editable="true"]');
			if (!el) throw new Error('No editable element found');

			// compositionstart
			el.dispatchEvent(
				new CompositionEvent('compositionstart', {
					bubbles: true,
					cancelable: true,
					data: '',
				}),
			);

			// compositionupdate (模拟拼音输入过程)
			el.dispatchEvent(
				new CompositionEvent('compositionupdate', {
					bubbles: true,
					cancelable: true,
					data: compositionText,
				}),
			);

			// beforeinput with insertCompositionText
			el.dispatchEvent(
				new InputEvent('beforeinput', {
					bubbles: true,
					cancelable: true,
					inputType: 'insertCompositionText',
					data: compositionText,
				}),
			);

			// compositionend (确认输入)
			el.dispatchEvent(
				new CompositionEvent('compositionend', {
					bubbles: true,
					cancelable: true,
					data: finalText,
				}),
			);

			// 最终的insertText beforeinput
			el.dispatchEvent(
				new InputEvent('beforeinput', {
					bubbles: true,
					cancelable: true,
					inputType: 'insertText',
					data: finalText,
				}),
			);
		},
		[text, commitText],
	);
	await flushEditorCommands(page);
}

test.describe('IME/CJK: 中文输入', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('直接insertText插入中文字符', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.insertText('你好世界');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('你好世界');
	});

	test('连续insertText多次中文', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.insertText('你好');
		await flushEditorCommands(page);
		await page.keyboard.insertText('世界');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('你好');
		expect(html).toContain('世界');
	});

	test('中英文混合输入', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.type('Hello');
		await page.keyboard.insertText('你好');
		await page.keyboard.type('World');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Hello');
		expect(html).toContain('你好');
		expect(html).toContain('World');
	});

	test('中文输入后Bold格式', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.insertText('粗体文本');
		await flushEditorCommands(page);
		// 全选
		await page.keyboard.press('Meta+A');
		await page.keyboard.press('Meta+B');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<(strong|b)>.*粗体文本.*<\/(strong|b)>/);
	});

	test('中文输入后Undo恢复', async ({ page }) => {
		await setData(page, '<p>原始内容</p>');
		await setSelectionInBlock(page, 0, 'end');
		await page.keyboard.insertText('追加');
		await flushEditorCommands(page);
		let html = await getData(page);
		expect(html).toContain('追加');

		await page.keyboard.press('Meta+Z');
		await flushEditorCommands(page);
		html = await getData(page);
		expect(html).toContain('原始内容');
	});

	test('setData加载中文HTML后getData正确', async ({ page }) => {
		await setData(page, '<p>这是一段中文测试文本</p>');
		const html = await getData(page);
		expect(html).toContain('这是一段中文测试文本');
	});

	test('中文标题', async ({ page }) => {
		await setData(page, '<h1>中文标题</h1><p>正文内容</p>');
		const html = await getData(page);
		expect(html).toContain('中文标题');
		expect(html).toMatch(/<h1>/);
	});

	test('中文列表', async ({ page }) => {
		await setData(page, '<ul><li>第一项</li><li>第二项</li><li>第三项</li></ul>');
		const html = await getData(page);
		expect(html).toContain('第一项');
		expect(html).toContain('第二项');
		expect(html).toContain('第三项');
	});

	test('中文链接文本', async ({ page }) => {
		await setData(page, '<p><a href="https://example.com">百度一下</a></p>');
		const html = await getData(page);
		expect(html).toContain('百度一下');
		expect(html).toContain('href');
	});

	test('长中文段落输入不崩溃', async ({ page }) => {
		const longChinese = '这是一段很长的中文测试文本用来验证编辑器对长文本的处理能力。'.repeat(20);
		await setData(page, `<p>${longChinese}</p>`);
		const html = await getData(page);
		expect(html.length).toBeGreaterThan(100);
		expect(html).toContain('验证编辑器');
	});
});

test.describe('IME/CJK: 日文输入', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('日文平假名输入', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.insertText('こんにちは');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('こんにちは');
	});

	test('日文片假名输入', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.insertText('カタカナ');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('カタカナ');
	});

	test('日文汉字输入', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.insertText('東京タワー');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('東京タワー');
	});

	test('日文setData往返', async ({ page }) => {
		await setData(page, '<p>日本語のテスト</p>');
		const html = await getData(page);
		expect(html).toContain('日本語のテスト');
	});
});

test.describe('IME/CJK: 韩文输入', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('韩文输入', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.insertText('안녕하세요');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('안녕하세요');
	});

	test('韩文setData往返', async ({ page }) => {
		await setData(page, '<p>한국어 테스트</p>');
		const html = await getData(page);
		expect(html).toContain('한국어 테스트');
	});
});

test.describe('IME/CJK: Composition事件', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('composition事件序列只提交一次并通过核心oracles', async ({ page }) => {
		await setData(page, '<p>Test</p>');
		await setSelectionInBlock(page, 0, 'end');

		await simulateIMEComposition(page, 'ni hao', '你好');

		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		const html = await getData(page);
		expect(html).toContain('Test你好');
		expect(html.match(/你好/g) ?? []).toHaveLength(1);

		const beforeUndo = html;
		await executeEditor(page, 'undo');
		await assertModelInvariants(page);
		expect(await getData(page)).toContain('Test');
		expect(await getData(page)).not.toContain('你好');
		await executeEditor(page, 'redo');
		await assertModelInvariants(page);
		expect(await getData(page)).toBe(beforeUndo);

		await setData(page, beforeUndo);
		expect(await getData(page)).toBe(beforeUndo);
	});

	test('中文日文韩文composition最终insertText都不会重复提交', async ({ page }) => {
		const cases = [
			{ composition: 'zhong wen', committed: '中文' },
			{ composition: 'nihongo', committed: '日本語' },
			{ composition: 'hanguk', committed: '한국어' },
		] as const;

		for (const entry of cases) {
			await setData(page, '<p>Prefix</p>');
			await setSelectionInBlock(page, 0, 'end');
			await simulateIMEComposition(page, entry.composition, entry.committed);
			await expectEditorHtmlIsParseable(page);
			await assertModelInvariants(page);
			const html = await getData(page);
			expect(html).toContain(`Prefix${entry.committed}`);
			expect(html.match(new RegExp(entry.committed, 'g')) ?? []).toHaveLength(1);
			await setData(page, html);
			expect(await getData(page)).toBe(html);
		}
	});

	test('多次composition不崩溃', async ({ page }) => {
		await setData(page, '<p>Base</p>');
		await editable(page).click();

		for (let i = 0; i < 5; i++) {
			await simulateIMEComposition(page, `test${i}`, `测试${i}`);
		}
		const html = await getData(page);
		expect(html).toContain('Base');
	});

	test('composition中途取消(Escape)不崩溃', async ({ page }) => {
		await setData(page, '<p>Content</p>');
		await editable(page).click();

		// 开始composition但不finish
		await page.evaluate(() => {
			const el = document.querySelector('[data-editor-clone-editable="true"]');
			if (!el) return;
			el.dispatchEvent(
				new CompositionEvent('compositionstart', {
					bubbles: true,
					cancelable: true,
					data: '',
				}),
			);
			el.dispatchEvent(
				new CompositionEvent('compositionupdate', {
					bubbles: true,
					cancelable: true,
					data: 'abc',
				}),
			);
			// 不发compositionend -- 模拟取消
		});

		// 按Escape取消
		await page.keyboard.press('Escape');
		await flushEditorCommands(page);

		const html = await getData(page);
		expect(html).toContain('Content');
	});
});

test.describe('IME/CJK: 特殊字符和符号', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('中文标点符号', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.insertText('你好！这是测试。句号、逗号，都有？');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('你好！');
		expect(html).toContain('句号、逗号');
	});

	test('全角/半角混合', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.insertText('ＡＢＣ全角ABC半角');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('ＡＢＣ');
		expect(html).toContain('ABC');
	});

	test('Emoji混合CJK', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await page.keyboard.insertText('你好🎉世界🌍');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('你好');
		expect(html).toContain('世界');
	});

	test('繁体中文', async ({ page }) => {
		await setData(page, '<p>繁體中文測試：這是一個測試</p>');
		const html = await getData(page);
		expect(html).toContain('繁體中文測試');
	});

	test('混合CJK文本表格', async ({ page }) => {
		await setData(page, '<table><tr><td>中文</td><td>日本語</td><td>한국어</td></tr></table>');
		const html = await getData(page);
		expect(html).toContain('中文');
		expect(html).toContain('日本語');
		expect(html).toContain('한국어');
	});
});
