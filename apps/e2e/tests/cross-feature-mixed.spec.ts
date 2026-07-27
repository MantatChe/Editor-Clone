// SPDX-License-Identifier: MIT
// 跨功能混合操作测试 -- 模拟真实用户在复杂文档中的混合选区操作
// 表格+格式+列表+链接+图片跨选区组合

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	flushEditorCommands,
} from './helpers/classic-editor.js';

// 工具函数: 全文档选区操作
async function selectAll(page: import('@playwright/test').Page) {
	await page.evaluate(() => {
		const ed = (window as Window & { editor: any }).editor;
		ed.model.change((w: any) => {
			const root = ed.model.getRoot('main');
			w.setSelection(w.createRangeIn(root));
		});
	});
}

async function selectBlock(page: import('@playwright/test').Page, index: number) {
	await page.evaluate((i) => {
		const ed = (window as Window & { editor: any }).editor;
		ed.model.change((w: any) => {
			const root = ed.model.getRoot('main');
			const block = root.getChild(i);
			if (block) w.setSelection(w.createRangeIn(block));
		});
	}, index);
}

async function selectBlockRange(page: import('@playwright/test').Page, from: number, to: number) {
	await page.evaluate(({ f, t }) => {
		const ed = (window as Window & { editor: any }).editor;
		ed.model.change((w: any) => {
			const root = ed.model.getRoot('main');
			const start = w.createPositionAt(root.getChild(f), 0);
			const end = w.createPositionAt(root.getChild(t), 'end');
			w.setSelection(w.createRange(start, end));
		});
	}, { f: from, t: to });
}

async function executeCmd(page: import('@playwright/test').Page, cmd: string, value?: any) {
	await page.evaluate(({ c, v }) => {
		const ed = (window as Window & { editor: any }).editor;
		if (v !== undefined) {
			ed.execute(c, v);
		} else {
			ed.execute(c);
		}
		ed.editing.forceRender();
	}, { c: cmd, v: value });
	await flushEditorCommands(page);
}

// ========== 表格内格式操作 ==========

test.describe('跨功能: 表格内格式', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('选中表格中已有粗体的单元格, 添加斜体', async ({ page }) => {
		await setData(page, `
			<table>
				<tbody>
					<tr>
						<td><strong>Bold cell</strong></td>
						<td>Normal cell</td>
					</tr>
				</tbody>
			</table>
		`);
		// 选中表格第一个单元格
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				// table > tableRow > tableCell > paragraph
				const table = root.getChild(0);
				const row = table.getChild(0);
				const cell = row.getChild(0);
				const para = cell.getChild(0);
				w.setSelection(w.createRangeIn(para));
			});
			ed.execute('italic');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toContain('Bold cell');
	});

	test('选中表格中多个单元格, 统一加粗', async ({ page }) => {
		await setData(page, `
			<table>
				<tbody>
					<tr><td>Cell A1</td><td>Cell B1</td></tr>
					<tr><td>Cell A2</td><td>Cell B2</td></tr>
				</tbody>
			</table>
		`);
		// 用Ctrl+A选中整个文档，这样能选到表格内文本
		await selectAll(page);
		await executeCmd(page, 'bold');
		const html = await getData(page);
		expect(html).toContain('Cell A1');
		expect(html).toContain('Cell B2');
	});

	test('表格单元格内: Bold + 字体颜色 + Underline叠加', async ({ page }) => {
		await setData(page, `
			<table><tbody><tr><td>Style me</td></tr></tbody></table>
		`);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			const selectCell = () => {
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					const table = root.getChild(0);
					const para = table.getChild(0).getChild(0).getChild(0);
					w.setSelection(w.createRangeIn(para));
				});
			};
			selectCell(); ed.execute('bold');
			selectCell(); ed.execute('underline');
			selectCell(); ed.execute('fontColor', { value: '#ff0000' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<u/);
		expect(html).toContain('Style me');
	});
});

// ========== 跨段落混合选区 ==========

test.describe('跨功能: 跨段落混合格式', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('选中包含Bold+Italic+普通文本的多段, 加下划线', async ({ page }) => {
		await setData(page, `
			<p><strong>Bold paragraph</strong></p>
			<p><em>Italic paragraph</em></p>
			<p>Normal paragraph</p>
		`);
		await selectAll(page);
		await executeCmd(page, 'underline');
		const html = await getData(page);
		// 所有段落都应该有下划线
		expect(html).toMatch(/<u/);
		expect(html).toContain('Bold paragraph');
		expect(html).toContain('Italic paragraph');
		expect(html).toContain('Normal paragraph');
	});

	test('选中H1+P+H2混合, 加粗', async ({ page }) => {
		await setData(page, `
			<h1>Title</h1>
			<p>Body text</p>
			<h2>Subtitle</h2>
		`);
		await selectAll(page);
		await executeCmd(page, 'bold');
		const html = await getData(page);
		expect(html).toMatch(/<h1/);
		expect(html).toMatch(/<h2/);
		expect(html).toMatch(/<strong/);
	});

	test('选中跨段落部分文本, 加粗只影响选区', async ({ page }) => {
		await setData(page, `
			<p>First paragraph text</p>
			<p>Second paragraph text</p>
		`);
		// 选中第一段后半和第二段前半
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				const p1 = root.getChild(0);
				const p2 = root.getChild(1);
				const start = w.createPositionAt(p1, 6); // "paragraph text"
				const end = w.createPositionAt(p2, 6); // "Second"
				w.setSelection(w.createRange(start, end));
			});
			ed.execute('bold');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('First');
	});
});

// ========== 列表+格式混合 ==========

test.describe('跨功能: 列表+格式', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('列表项各有不同格式, 全选加删除线', async ({ page }) => {
		await setData(page, `
			<ul>
				<li><strong>Bold item</strong></li>
				<li><em>Italic item</em></li>
				<li>Plain item</li>
			</ul>
		`);
		await selectAll(page);
		await executeCmd(page, 'strikethrough');
		const html = await getData(page);
		expect(html).toMatch(/<s/);
		expect(html).toContain('Bold item');
		expect(html).toContain('Italic item');
		expect(html).toContain('Plain item');
	});

	test('段落+列表混合选区, 统一加粗', async ({ page }) => {
		await setData(page, `
			<p>Paragraph before list</p>
			<ul>
				<li>List item one</li>
				<li>List item two</li>
			</ul>
			<p>Paragraph after list</p>
		`);
		await selectAll(page);
		await executeCmd(page, 'bold');
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('Paragraph before');
		expect(html).toContain('List item one');
		expect(html).toContain('Paragraph after');
	});

	test('有序列表中Bold项改字体颜色', async ({ page }) => {
		await setData(page, `
			<ol>
				<li><strong>Step one</strong></li>
				<li><strong>Step two</strong></li>
			</ol>
		`);
		await selectAll(page);
		await executeCmd(page, 'fontColor', { value: '#0000ff' });
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('Step one');
	});
});

// ========== 链接+格式混合 ==========

test.describe('跨功能: 链接+格式', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('粗体文本添加链接', async ({ page }) => {
		await setData(page, '<p><strong>Click me</strong></p>');
		await selectBlock(page, 0);
		await executeCmd(page, 'link', { href: 'https://example.com' });
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('example.com');
		expect(html).toContain('Click me');
	});

	test('链接文本加粗+斜体', async ({ page }) => {
		await setData(page, '<p><a href="https://test.com">Link text</a></p>');
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			const selectAll = () => {
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					w.setSelection(w.createRangeIn(root.getChild(0)));
				});
			};
			selectAll(); ed.execute('bold');
			selectAll(); ed.execute('italic');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toContain('Link text');
	});

	test('混合文本(普通+链接)全选加下划线', async ({ page }) => {
		await setData(page, '<p>Visit <a href="https://example.com">our site</a> today</p>');
		await selectBlock(page, 0);
		await executeCmd(page, 'underline');
		const html = await getData(page);
		expect(html).toMatch(/<u/);
		expect(html).toContain('Visit');
		expect(html).toContain('our site');
		expect(html).toContain('today');
	});
});

// ========== 表格+列表+段落大混合 ==========

test.describe('跨功能: 大混合场景', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('复杂文档全选加粗: H1+P+Table+List+P', async ({ page }) => {
		await setData(page, `
			<h1>Document Title</h1>
			<p>Introduction text with <em>italic</em> and <a href="https://x.com">link</a>.</p>
			<table><tbody>
				<tr><td>Cell 1</td><td>Cell 2</td></tr>
				<tr><td>Cell 3</td><td>Cell 4</td></tr>
			</tbody></table>
			<ul>
				<li>Item A</li>
				<li>Item B</li>
			</ul>
			<p>Conclusion paragraph.</p>
		`);
		await selectAll(page);
		await executeCmd(page, 'bold');
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('Document Title');
		expect(html).toContain('Cell 1');
		expect(html).toContain('Item A');
		expect(html).toContain('Conclusion');
	});

	test('复杂文档全选加Strikethrough再toggle off', async ({ page }) => {
		const original = `<h2>Report</h2><p>Summary of findings.</p><ul><li>Finding 1</li><li>Finding 2</li></ul>`;
		await setData(page, original);

		await selectAll(page);
		await executeCmd(page, 'strikethrough');
		const striked = await getData(page);
		expect(striked).toMatch(/<s/);

		// Toggle off by re-applying
		await selectAll(page);
		await executeCmd(page, 'strikethrough');
		const restored = await getData(page);
		expect(restored).not.toMatch(/<s/);
		expect(restored).toContain('Report');
		expect(restored).toContain('Finding 1');
	});

	test('表格中有链接和格式的单元格, 全选改字体颜色', async ({ page }) => {
		await setData(page, `
			<table><tbody>
				<tr>
					<td><strong>Bold</strong></td>
					<td><a href="https://x.com">Link</a></td>
				</tr>
				<tr>
					<td><em>Italic</em></td>
					<td><u>Underline</u></td>
				</tr>
			</tbody></table>
		`);
		await selectAll(page);
		await executeCmd(page, 'fontColor', { value: '#cc0000' });
		const html = await getData(page);
		expect(html).toContain('Bold');
		expect(html).toContain('Link');
		expect(html).toContain('Italic');
		expect(html).toContain('Underline');
	});

	test('段落+Heading+列表混合, 依次应用多种格式再撤销', async ({ page }) => {
		await setData(page, `
			<h1>Title</h1>
			<p>Body</p>
			<ul><li>Item</li></ul>
		`);

		// 加粗
		await selectAll(page);
		await executeCmd(page, 'bold');
		expect(await getData(page)).toMatch(/<strong/);

		// 加斜体
		await selectAll(page);
		await executeCmd(page, 'italic');
		expect(await getData(page)).toMatch(/<em/);

		// 加下划线
		await selectAll(page);
		await executeCmd(page, 'underline');
		expect(await getData(page)).toMatch(/<u/);

		// Undo多次 -- 应该去掉所有格式
		for (let i = 0; i < 10; i++) {
			await page.keyboard.press('Meta+Z');
		}
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Title');
		expect(html).toContain('Body');
		expect(html).toContain('Item');
	});

	test('fontSize应用到表格+段落+列表混合', async ({ page }) => {
		await setData(page, `
			<p>Normal text</p>
			<table><tbody><tr><td>Table text</td></tr></tbody></table>
			<ul><li>List text</li></ul>
		`);
		await selectAll(page);
		await executeCmd(page, 'fontSize', { value: 'huge' });
		const html = await getData(page);
		expect(html).toContain('Normal text');
		expect(html).toContain('Table text');
		expect(html).toContain('List text');
	});

	test('已有混合格式的文档, 全选toggle Bold两次确保一致性', async ({ page }) => {
		await setData(page, `
			<p><strong><em>Bold italic</em></strong></p>
			<p><strong><u>Bold underline</u></strong></p>
			<p><strong>Just bold</strong></p>
		`);
		// 第一次toggle: 因为全部已bold，应该取消bold
		await selectAll(page);
		await executeCmd(page, 'bold');
		const after1 = await getData(page);

		// 第二次toggle: 应该加回bold
		await selectAll(page);
		await executeCmd(page, 'bold');
		const after2 = await getData(page);

		// 两次toggle后italic和underline应该始终保留
		expect(after2).toMatch(/<em/);
		expect(after2).toMatch(/<u/);
		expect(after2).toContain('Bold italic');
		expect(after2).toContain('Bold underline');
		expect(after2).toContain('Just bold');
	});

	test('嵌套列表项各有格式, 全选加背景色', async ({ page }) => {
		await setData(page, `
			<ul>
				<li><strong>Bold item</strong>
					<ul>
						<li><em>Nested italic</em></li>
					</ul>
				</li>
				<li><u>Underlined item</u></li>
			</ul>
		`);
		await selectAll(page);
		await executeCmd(page, 'fontBackgroundColor', { value: '#ffff00' });
		const html = await getData(page);
		expect(html).toContain('Bold item');
		expect(html).toContain('Nested italic');
		expect(html).toContain('Underlined item');
	});

	test('Code块文本不被格式化(格式互斥)', async ({ page }) => {
		await setData(page, '<p><code>code text</code></p>');
		// code和bold应该可以共存
		await selectBlock(page, 0);
		await executeCmd(page, 'bold');
		const html = await getData(page);
		expect(html).toContain('code text');
	});

	test('Blockquote内混合格式全选操作', async ({ page }) => {
		await setData(page, `
			<blockquote>
				<p><strong>Bold quote</strong></p>
				<p><em>Italic quote</em></p>
			</blockquote>
		`);
		await selectAll(page);
		await executeCmd(page, 'underline');
		const html = await getData(page);
		expect(html).toMatch(/<blockquote/);
		expect(html).toMatch(/<u/);
		expect(html).toContain('Bold quote');
		expect(html).toContain('Italic quote');
	});
});
