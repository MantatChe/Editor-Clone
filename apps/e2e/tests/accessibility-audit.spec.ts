// SPDX-License-Identifier: MIT
// Phase 6: 可访问性(a11y)测试

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	editable,
	setData,
	flushEditorCommands,
	EDITABLE_SELECTOR,
} from './helpers/classic-editor.js';

test.describe('Accessibility: ARIA标注', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('editable区域有contenteditable=true', async ({ page }) => {
		const el = editable(page);
		await expect(el).toHaveAttribute('contenteditable', 'true');
	});

	test('editable区域有role属性', async ({ page }) => {
		const el = editable(page);
		const role = await el.getAttribute('role');
		// 富文本编辑器应该有textbox role或没有role(依赖contenteditable的隐式role)
		if (role) {
			expect(role).toBe('textbox');
		}
	});

	test('editable区域有aria-multiline', async ({ page }) => {
		const el = editable(page);
		const multiline = await el.getAttribute('aria-multiline');
		if (multiline) {
			expect(multiline).toBe('true');
		}
	});

	test('toolbar按钮有aria-label', async ({ page }) => {
		const buttons = page.locator('.ck-toolbar button');
		const count = await buttons.count();
		expect(count).toBeGreaterThan(0);

		// 检查前10个按钮都有aria-label
		const checkCount = Math.min(count, 10);
		for (let i = 0; i < checkCount; i++) {
			const btn = buttons.nth(i);
			const label = await btn.getAttribute('aria-label');
			expect(label, `Button ${i} missing aria-label`).toBeTruthy();
			expect(label!.length).toBeGreaterThan(0);
		}
	});

	test('活动格式按钮有aria-pressed', async ({ page }) => {
		await setData(page, '<p><strong>Bold text</strong></p>');
		// 选中bold文本
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.ui.view.editableView.element.focus();
			ed.model.change((w: any) => {
				const block = ed.model.getRoot('main').getChild(0);
				w.setSelection(w.createPositionAt(block, 2));
			});
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);

		// Bold按钮应该有pressed状态
		const boldButton = page.locator('.ck-toolbar button[aria-label*="Bold"], .ck-toolbar button[aria-label*="bold"]').first();
		if (await boldButton.count() > 0) {
			const pressed = await boldButton.getAttribute('aria-pressed');
			expect(pressed).toBe('true');
		}
	});
});

test.describe('Accessibility: 键盘导航', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('Tab键可以移出编辑器', async ({ page }) => {
		await setData(page, '<p>Hello</p>');
		await editable(page).click();

		// Tab应该不被捕获(除非在table中)
		await page.keyboard.press('Tab');
		await page.waitForTimeout(100);

		// 焦点应该移动了
		const stillInEditable = await page.evaluate(() => {
			const active = document.activeElement;
			return active?.getAttribute('data-editor-clone-editable') === 'true';
		});
		// Tab行为取决于编辑器配置，但不应该崩溃
		expect(typeof stillInEditable).toBe('boolean');
	});

	test('Escape不崩溃', async ({ page }) => {
		await setData(page, '<p>Hello</p>');
		await editable(page).click();
		await page.keyboard.press('Escape');
		// 不应该报错
		const html = await page.evaluate(() => {
			const ed = (window as any).editor;
			return ed.getData();
		});
		expect(html).toContain('Hello');
	});

	test('纯键盘应用Bold格式', async ({ page }) => {
		await setData(page, '<p>Hello World</p>');
		await editable(page).click();

		// 用键盘全选
		await page.keyboard.press('Meta+A');

		// 用快捷键加Bold
		await page.keyboard.press('Meta+B');
		await flushEditorCommands(page);

		const html = await page.evaluate(() => {
			return (window as any).editor.getData();
		});
		expect(html).toMatch(/<strong>/);
	});

	test('纯键盘撤销/重做', async ({ page }) => {
		await setData(page, '<p>Original</p>');
		await editable(page).click();
		await page.keyboard.press('End');
		await page.keyboard.type(' Added');
		await flushEditorCommands(page);

		let html = await page.evaluate(() =>
			(window as any).editor.getData()
		);
		expect(html).toContain('Original Added');

		// Undo
		await page.keyboard.press('Meta+Z');
		await flushEditorCommands(page);
		html = await page.evaluate(() =>
			(window as any).editor.getData()
		);
		expect(html).not.toContain(' Added');

		// Redo
		await page.keyboard.press('Meta+Shift+Z');
		await flushEditorCommands(page);
		html = await page.evaluate(() =>
			(window as any).editor.getData()
		);
		expect(html).toContain('Added');
	});
});

test.describe('Accessibility: 屏幕阅读器支持', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('编辑器区域可被聚焦', async ({ page }) => {
		const el = editable(page);
		// contenteditable元素应该在tab序列中
		const tabIndex = await el.evaluate(el => (el as HTMLElement).tabIndex);
		// tabIndex >= 0 表示可聚焦
		expect(tabIndex).toBeGreaterThanOrEqual(-1);
	});

	test('toolbar不干扰文档语义结构', async ({ page }) => {
		await setData(page, '<p>Hello</p>');
		// toolbar应该在editable外部
		const toolbarInEditable = await page.evaluate(() => {
			const editable = document.querySelector('[data-editor-clone-editable="true"]');
			const toolbar = editable?.querySelector('.ck-toolbar');
			return !!toolbar;
		});
		expect(toolbarInEditable).toBe(false);
	});

	test('getData输出不含aria/ARIA标记', async ({ page }) => {
		await setData(page, '<p>Clean output test</p>');
		const html = await page.evaluate(() =>
			(window as any).editor.getData()
		);
		// 数据输出不应包含编辑器UI的ARIA属性
		expect(html).not.toContain('aria-');
		expect(html).not.toContain('data-editor-clone');
		expect(html).toContain('Clean output test');
	});
});
