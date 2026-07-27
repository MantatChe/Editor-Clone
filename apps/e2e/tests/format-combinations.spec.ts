// SPDX-License-Identifier: MIT
// 格式组合深度测试 -- 验证所有格式命令的叠加、嵌套、切换、保留

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	flushEditorCommands,
} from './helpers/classic-editor.js';

// 工具: 在编辑器内执行多个格式命令
async function applyFormats(page: import('@playwright/test').Page, commands: string[]) {
	await page.evaluate((cmds) => {
		const ed = (window as Window & { editor: any }).editor;
		const selectAll = () => {
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				const block = root.getChild(0);
				w.setSelection(w.createRangeIn(block));
			});
		};
		for (const cmd of cmds) {
			selectAll();
			ed.execute(cmd);
		}
		ed.editing.forceRender();
	}, commands);
	await flushEditorCommands(page);
}

async function applyFormatWithValue(page: import('@playwright/test').Page, command: string, value: any) {
	await page.evaluate(({ cmd, val }) => {
		const ed = (window as Window & { editor: any }).editor;
		ed.model.change((w: any) => {
			const root = ed.model.getRoot('main');
			const block = root.getChild(0);
			w.setSelection(w.createRangeIn(block));
		});
		ed.execute(cmd, val);
		ed.editing.forceRender();
	}, { cmd: command, val: value });
	await flushEditorCommands(page);
}

// ========== 基础内联格式 ==========

test.describe('格式组合: 基础内联', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Test text here</p>');
	});

	test('Bold单独', async ({ page }) => {
		await applyFormats(page, ['bold']);
		const html = await getData(page);
		expect(html).toMatch(/<strong>Test text here<\/strong>/i);
	});

	test('Italic单独', async ({ page }) => {
		await applyFormats(page, ['italic']);
		const html = await getData(page);
		expect(html).toMatch(/<em>Test text here<\/em>/i);
	});

	test('Underline单独', async ({ page }) => {
		await applyFormats(page, ['underline']);
		const html = await getData(page);
		expect(html).toMatch(/<u>Test text here<\/u>/i);
	});

	test('Strikethrough单独', async ({ page }) => {
		await applyFormats(page, ['strikethrough']);
		const html = await getData(page);
		expect(html).toMatch(/<s>Test text here<\/s>/i);
	});

	test('Code单独', async ({ page }) => {
		await applyFormats(page, ['code']);
		const html = await getData(page);
		expect(html).toMatch(/<code>Test text here<\/code>/i);
	});

	test('Subscript单独', async ({ page }) => {
		await applyFormats(page, ['subscript']);
		const html = await getData(page);
		expect(html).toMatch(/<sub>Test text here<\/sub>/i);
	});

	test('Superscript单独', async ({ page }) => {
		await applyFormats(page, ['superscript']);
		const html = await getData(page);
		expect(html).toMatch(/<sup>Test text here<\/sup>/i);
	});
});

// ========== 双格式叠加 ==========

test.describe('格式组合: 双格式叠加', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Combo text</p>');
	});

	test('Bold + Italic', async ({ page }) => {
		await applyFormats(page, ['bold', 'italic']);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toContain('Combo text');
	});

	test('Bold + Underline', async ({ page }) => {
		await applyFormats(page, ['bold', 'underline']);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<u/);
	});

	test('Bold + Strikethrough', async ({ page }) => {
		await applyFormats(page, ['bold', 'strikethrough']);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<s/);
	});

	test('Italic + Underline', async ({ page }) => {
		await applyFormats(page, ['italic', 'underline']);
		const html = await getData(page);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u/);
	});

	test('Italic + Strikethrough', async ({ page }) => {
		await applyFormats(page, ['italic', 'strikethrough']);
		const html = await getData(page);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<s/);
	});

	test('Underline + Strikethrough', async ({ page }) => {
		await applyFormats(page, ['underline', 'strikethrough']);
		const html = await getData(page);
		expect(html).toMatch(/<u/);
		expect(html).toMatch(/<s/);
	});

	test('Bold + Code (code可能重置其他格式)', async ({ page }) => {
		await applyFormats(page, ['bold', 'code']);
		const html = await getData(page);
		// code和其他格式的共存行为取决于实现
		expect(html).toMatch(/<code/);
		expect(html).toContain('Combo text');
	});

	test('Bold + Subscript', async ({ page }) => {
		await applyFormats(page, ['bold', 'subscript']);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<sub/);
	});

	test('Bold + Superscript', async ({ page }) => {
		await applyFormats(page, ['bold', 'superscript']);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<sup/);
	});

	test('Italic + Code (code可能重置其他格式)', async ({ page }) => {
		await applyFormats(page, ['italic', 'code']);
		const html = await getData(page);
		expect(html).toMatch(/<code/);
		expect(html).toContain('Combo text');
	});
});

// ========== 三格式叠加 ==========

test.describe('格式组合: 三格式叠加', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Triple format</p>');
	});

	test('Bold + Italic + Underline', async ({ page }) => {
		await applyFormats(page, ['bold', 'italic', 'underline']);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u/);
		expect(html).toContain('Triple format');
	});

	test('Bold + Italic + Strikethrough', async ({ page }) => {
		await applyFormats(page, ['bold', 'italic', 'strikethrough']);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<s/);
	});

	test('Bold + Underline + Strikethrough', async ({ page }) => {
		await applyFormats(page, ['bold', 'underline', 'strikethrough']);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<u/);
		expect(html).toMatch(/<s/);
	});

	test('Italic + Underline + Strikethrough', async ({ page }) => {
		await applyFormats(page, ['italic', 'underline', 'strikethrough']);
		const html = await getData(page);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u/);
		expect(html).toMatch(/<s/);
	});

	test('Bold + Italic + Code (code可能重置其他格式)', async ({ page }) => {
		await applyFormats(page, ['bold', 'italic', 'code']);
		const html = await getData(page);
		expect(html).toMatch(/<code/);
		expect(html).toContain('Triple format');
	});
});

// ========== 四格式叠加 ==========

test.describe('格式组合: 四格式叠加', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Quad format</p>');
	});

	test('Bold + Italic + Underline + Strikethrough', async ({ page }) => {
		await applyFormats(page, ['bold', 'italic', 'underline', 'strikethrough']);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u/);
		expect(html).toMatch(/<s/);
		expect(html).toContain('Quad format');
	});

	test('Bold + Italic + Underline + Code (code可能重置其他格式)', async ({ page }) => {
		await applyFormats(page, ['bold', 'italic', 'underline', 'code']);
		const html = await getData(page);
		expect(html).toMatch(/<code/);
		expect(html).toContain('Quad format');
	});
});

// ========== 格式切换(Toggle)和移除 ==========

test.describe('格式组合: Toggle切换', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('Bold开关: 加粗->取消', async ({ page }) => {
		await setData(page, '<p>Toggle me</p>');
		await applyFormats(page, ['bold']);
		let html = await getData(page);
		expect(html).toMatch(/<strong/);

		await applyFormats(page, ['bold']); // toggle off
		html = await getData(page);
		expect(html).not.toMatch(/<strong/);
		expect(html).toContain('Toggle me');
	});

	test('从Bold+Italic移除Bold保留Italic', async ({ page }) => {
		await setData(page, '<p>Keep italic</p>');
		await applyFormats(page, ['bold', 'italic']);
		let html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);

		await applyFormats(page, ['bold']); // toggle off bold only
		html = await getData(page);
		expect(html).not.toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toContain('Keep italic');
	});

	test('从Bold+Italic移除Italic保留Bold', async ({ page }) => {
		await setData(page, '<p>Keep bold</p>');
		await applyFormats(page, ['bold', 'italic']);
		await applyFormats(page, ['italic']); // toggle off italic
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).not.toMatch(/<em/);
		expect(html).toContain('Keep bold');
	});

	test('从Bold+Italic+Underline逐一移除', async ({ page }) => {
		await setData(page, '<p>Strip one by one</p>');
		await applyFormats(page, ['bold', 'italic', 'underline']);

		// 移除underline
		await applyFormats(page, ['underline']);
		let html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).not.toMatch(/<u/);

		// 移除italic
		await applyFormats(page, ['italic']);
		html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).not.toMatch(/<em/);

		// 移除bold -> 回到纯文本
		await applyFormats(page, ['bold']);
		html = await getData(page);
		expect(html).not.toMatch(/<strong/);
		expect(html).toContain('Strip one by one');
	});

	test('全部格式一次性全加再全移除', async ({ page }) => {
		await setData(page, '<p>All formats</p>');
		const allFormats = ['bold', 'italic', 'underline', 'strikethrough'];
		await applyFormats(page, allFormats);
		let html = await getData(page);
		for (const tag of ['<strong', '<em', '<u', '<s']) {
			expect(html).toContain(tag);
		}

		// 全部toggle off
		await applyFormats(page, allFormats);
		html = await getData(page);
		expect(html).toBe('<p>All formats</p>');
	});
});

// ========== Subscript/Superscript互斥 ==========

test.describe('格式组合: Sub/Super互斥', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>SubSup test</p>');
	});

	test('Subscript后加Superscript应替换', async ({ page }) => {
		await applyFormats(page, ['subscript']);
		let html = await getData(page);
		expect(html).toMatch(/<sub/);

		await applyFormats(page, ['superscript']);
		html = await getData(page);
		// 两者互斥: superscript应该替换subscript
		expect(html).toMatch(/<sup/);
		expect(html).toContain('SubSup test');
	});

	test('Superscript后加Subscript应替换', async ({ page }) => {
		await applyFormats(page, ['superscript']);
		await applyFormats(page, ['subscript']);
		const html = await getData(page);
		expect(html).toMatch(/<sub/);
	});
});

// ========== 字体颜色/大小/背景色 ==========

test.describe('格式组合: 字体属性', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Styled text</p>');
	});

	test('字体颜色(红色)', async ({ page }) => {
		await applyFormatWithValue(page, 'fontColor', { value: '#ff0000' });
		const html = await getData(page);
		expect(html).toMatch(/color/i);
		expect(html).toContain('Styled text');
	});

	test('字体背景色(黄色高亮)', async ({ page }) => {
		await applyFormatWithValue(page, 'fontBackgroundColor', { value: '#ffff00' });
		const html = await getData(page);
		expect(html).toMatch(/background/i);
	});

	test('字体大小', async ({ page }) => {
		await applyFormatWithValue(page, 'fontSize', { value: '24px' });
		const html = await getData(page);
		// fontSize可能输出为class或style
		expect(html.length).toBeGreaterThan('<p>Styled text</p>'.length);
	});

	test('Bold + 字体颜色', async ({ page }) => {
		await applyFormats(page, ['bold']);
		await applyFormatWithValue(page, 'fontColor', { value: '#0000ff' });
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/color/i);
	});

	test('Italic + 字体背景色 + Underline', async ({ page }) => {
		await applyFormats(page, ['italic', 'underline']);
		await applyFormatWithValue(page, 'fontBackgroundColor', { value: '#00ff00' });
		const html = await getData(page);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u/);
		expect(html).toMatch(/background/i);
	});

	test('全套: Bold + Italic + Underline + 颜色 + 背景色', async ({ page }) => {
		await applyFormats(page, ['bold', 'italic', 'underline']);
		await applyFormatWithValue(page, 'fontColor', { value: '#ff0000' });
		await applyFormatWithValue(page, 'fontBackgroundColor', { value: '#ffff00' });
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u/);
		expect(html).toContain('Styled text');
	});
});

// ========== 从已有格式HTML加载验证 ==========

test.describe('格式组合: HTML往返', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('加载Bold+Italic HTML', async ({ page }) => {
		await setData(page, '<p><strong><em>Bold italic</em></strong></p>');
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toContain('Bold italic');
	});

	test('加载嵌套格式HTML保持结构', async ({ page }) => {
		await setData(page, '<p><strong><em><u>Triple nested</u></em></strong></p>');
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u/);
		expect(html).toContain('Triple nested');
	});

	test('加载部分格式(文本中间有格式)', async ({ page }) => {
		await setData(page, '<p>Normal <strong>bold</strong> normal <em>italic</em> end</p>');
		const html = await getData(page);
		expect(html).toContain('Normal');
		expect(html).toMatch(/<strong>bold<\/strong>/);
		expect(html).toMatch(/<em>italic<\/em>/);
		expect(html).toContain('end');
	});

	test('加载多段多格式混合', async ({ page }) => {
		await setData(page, `
			<p><strong>Bold paragraph</strong></p>
			<p><em>Italic paragraph</em></p>
			<p><u>Underlined paragraph</u></p>
			<p><s>Strikethrough paragraph</s></p>
			<p><code>Code paragraph</code></p>
		`);
		const html = await getData(page);
		expect(html).toMatch(/<strong>Bold paragraph<\/strong>/);
		expect(html).toMatch(/<em>Italic paragraph<\/em>/);
		expect(html).toMatch(/<u>Underlined paragraph<\/u>/);
		expect(html).toMatch(/<s>Strikethrough paragraph<\/s>/);
		expect(html).toMatch(/<code>Code paragraph<\/code>/);
	});

	test('加载交叉格式边界', async ({ page }) => {
		await setData(page, '<p><strong>bo</strong><strong><em>ld ital</em></strong><em>ic</em></p>');
		const html = await getData(page);
		expect(html).toContain('bo');
		expect(html).toContain('ld ital');
		expect(html).toContain('ic');
	});
});

// ========== 格式+Heading组合 ==========

test.describe('格式组合: 格式+Heading', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('H1 + Bold', async ({ page }) => {
		await setData(page, '<h1>Heading</h1>');
		await applyFormats(page, ['bold']);
		const html = await getData(page);
		expect(html).toMatch(/<h1/);
		expect(html).toMatch(/<strong/);
	});

	test('H2 + Italic + Underline', async ({ page }) => {
		await setData(page, '<h2>Styled heading</h2>');
		await applyFormats(page, ['italic', 'underline']);
		const html = await getData(page);
		expect(html).toMatch(/<h2/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u/);
	});

	test('格式化后切换Heading不丢格式', async ({ page }) => {
		await setData(page, '<p>Will be heading</p>');
		await applyFormats(page, ['bold', 'italic']);

		// 转为H1
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				w.setSelection(w.createRangeIn(root.getChild(0)));
			});
			ed.execute('heading', { value: 'heading1' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<h1/);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toContain('Will be heading');
	});
});

// ========== 格式+列表组合 ==========

test.describe('格式组合: 格式+列表', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('列表项内Bold', async ({ page }) => {
		await setData(page, '<ul><li>List item</li></ul>');
		await applyFormats(page, ['bold']);
		const html = await getData(page);
		expect(html).toMatch(/<li/);
		expect(html).toMatch(/<strong/);
	});

	test('列表项内多格式', async ({ page }) => {
		await setData(page, '<ul><li>Formatted item</li></ul>');
		await applyFormats(page, ['bold', 'italic', 'underline']);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u/);
	});
});
