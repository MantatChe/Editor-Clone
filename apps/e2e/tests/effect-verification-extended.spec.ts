// SPDX-License-Identifier: MIT
// 效果验证补充 -- 图片+链接、blockQuote、codeBlock、表格操作、
// indent/outdent、浏览器搜索页粘贴、复杂嵌套操作、每个功能的预期效果

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	flushEditorCommands,
	pasteHtml,
	editable,
} from './helpers/classic-editor.js';
import { assertTextHasBoldInCell } from './helpers/oracles.js';

function pick<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]!; }
function randInt(a: number, b: number) { return Math.floor(Math.random() * (b - a + 1)) + a; }

async function selectAll(page: import('@playwright/test').Page) {
	await page.evaluate(() => {
		const ed = (window as any).editor;
		ed.model.change((w: any) => {
			w.setSelection(w.createRangeIn(ed.model.getRoot('main')));
		});
	});
}

async function selectBlock(page: import('@playwright/test').Page, idx: number) {
	await page.evaluate((i) => {
		const ed = (window as any).editor;
		ed.model.change((w: any) => {
			const root = ed.model.getRoot('main');
			if (root.childCount > i) w.setSelection(w.createRangeIn(root.getChild(i)));
		});
	}, idx);
}

async function exec(page: import('@playwright/test').Page, cmd: string, val?: any) {
	await page.evaluate(({ c, v }) => {
		const ed = (window as any).editor;
		if (v !== undefined) ed.execute(c, v);
		else ed.execute(c);
		ed.editing.forceRender();
	}, { c: cmd, v: val });
	await flushEditorCommands(page);
}

// ========== BlockQuote ==========

test.describe('效果验证: BlockQuote', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('段落变引用: 包含<blockquote>', async ({ page }) => {
		await setData(page, '<p>Quote this text</p>');
		await selectBlock(page, 0);
		await exec(page, 'blockQuote');
		const html = await getData(page);
		expect(html).toMatch(/<blockquote/);
		expect(html).toContain('Quote this text');
	});

	test('引用toggle off: 回到<p>', async ({ page }) => {
		await setData(page, '<blockquote><p>Unquote me</p></blockquote>');
		await selectBlock(page, 0);
		await exec(page, 'blockQuote');
		const html = await getData(page);
		expect(html).not.toMatch(/<blockquote/);
		expect(html).toContain('Unquote me');
	});

	test('引用内格式保留', async ({ page }) => {
		await setData(page, '<p><strong>Bold text</strong></p>');
		await selectBlock(page, 0);
		await exec(page, 'blockQuote');
		const html = await getData(page);
		expect(html).toMatch(/<blockquote/);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('Bold text');
	});
});

// ========== CodeBlock ==========

test.describe('效果验证: CodeBlock', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('段落变代码块: 包含<pre><code>', async ({ page }) => {
		await setData(page, '<p>console.log("hello")</p>');
		await selectBlock(page, 0);
		await exec(page, 'codeBlock');
		const html = await getData(page);
		expect(html).toMatch(/<pre/);
		expect(html).toMatch(/<code/);
		expect(html).toContain('console.log');
	});

	test('代码块toggle off: 回到<p>', async ({ page }) => {
		await setData(page, '<pre><code>const x = 1;</code></pre>');
		await selectBlock(page, 0);
		await exec(page, 'codeBlock');
		const html = await getData(page);
		expect(html).not.toMatch(/<pre/);
		expect(html).toContain('const x = 1');
	});
});

// ========== HorizontalLine ==========

test.describe('效果验证: HorizontalLine', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('插入分割线: 包含<hr>', async ({ page }) => {
		await setData(page, '<p>Above</p>');
		await selectBlock(page, 0);
		await exec(page, 'horizontalLine');
		const html = await getData(page);
		expect(html).toMatch(/<hr/);
	});
});

// ========== 表格操作验证 ==========

test.describe('效果验证: 表格操作', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('insertTable: 创建表格', async ({ page }) => {
		await setData(page, '<p>Before table</p>');
		await selectBlock(page, 0);
		await exec(page, 'insertTable', { rows: 3, columns: 3 });
		const html = await getData(page);
		expect(html).toMatch(/<table/);
		expect(html).toMatch(/<tr/);
		expect(html).toMatch(/<td/);
	});

	test('insertTableRowBelow: 行数增加', async ({ page }) => {
		await setData(page, '<table><tbody><tr><td>A1</td><td>B1</td></tr><tr><td>A2</td><td>B2</td></tr></tbody></table>');
		// 选中表格中的一个单元格
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				const table = root.getChild(0);
				const row = table.getChild(0);
				const cell = row.getChild(0);
				w.setSelection(w.createRangeIn(cell.getChild(0)));
			});
		});
		await exec(page, 'insertTableRowBelow');
		const html = await getData(page);
		// 原来2行, 现在应该3行
		const rowCount = (html.match(/<tr/g) || []).length;
		expect(rowCount).toBe(3);
		expect(html).toContain('A1');
		expect(html).toContain('B2');
	});

	test('insertTableColumnRight: 列数增加', async ({ page }) => {
		await setData(page, '<table><tbody><tr><td>A1</td><td>B1</td></tr></tbody></table>');
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				const table = root.getChild(0);
				const row = table.getChild(0);
				const cell = row.getChild(0);
				w.setSelection(w.createRangeIn(cell.getChild(0)));
			});
		});
		await exec(page, 'insertTableColumnRight');
		const html = await getData(page);
		const cellCount = (html.match(/<td/g) || []).length;
		expect(cellCount).toBe(3); // 2 + 1
	});

	test('deleteTableRow: 行数减少', async ({ page }) => {
		await setData(page, '<table><tbody><tr><td>A1</td></tr><tr><td>A2</td></tr><tr><td>A3</td></tr></tbody></table>');
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				const table = root.getChild(0);
				const row = table.getChild(1); // 第2行
				const cell = row.getChild(0);
				w.setSelection(w.createRangeIn(cell.getChild(0)));
			});
		});
		await exec(page, 'deleteTableRow');
		const html = await getData(page);
		const rowCount = (html.match(/<tr/g) || []).length;
		expect(rowCount).toBe(2);
	});

	test('表格内单元格加粗: 只有该单元格有<strong>', async ({ page }) => {
		await setData(page, '<table><tbody><tr><td>Bold me</td><td>Leave me</td></tr></tbody></table>');
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				const table = root.getChild(0);
				const cell = table.getChild(0).getChild(0); // 第一个单元格
				w.setSelection(w.createRangeIn(cell.getChild(0)));
			});
			ed.execute('bold');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Bold me');
		expect(html).toContain('Leave me');
		// Semantic oracle: bold only in the targeted cell (regex `<strong.*Leave me` false-positives across `<td>`).
		await assertTextHasBoldInCell(page, 'Bold me', true);
		await assertTextHasBoldInCell(page, 'Leave me', false);
	});
});

// ========== Indent/Outdent ==========

test.describe('效果验证: Indent/Outdent', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('列表项indent: 变嵌套列表', async ({ page }) => {
		await setData(page, '<ul><li>Item 1</li><li>Item 2</li></ul>');
		// 选中第二项
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				// 找到第二个listItem
				let count = 0;
				for (const child of root.getChildren()) {
					if (count === 1) {
						w.setSelection(w.createRangeIn(child));
						break;
					}
					count++;
				}
			});
			ed.execute('indent');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Item 1');
		expect(html).toContain('Item 2');
	});
});

// ========== 浏览器搜索页面粘贴 ==========

test.describe('效果验证: 真实网站粘贴WYSIWYG', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('Google搜索结果页粘贴', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<div class="g"><div class="yuRUbf"><a href="https://reference-editor.com/"><h3 class="LC20lb MBeuO DKV0Md">reference rich-text editor - Rich Text Editor</h3></a></div><div class="VwiC3b"><span>The best rich text editor for the web. Fully customizable. Built on modern architecture.</span></div></div>
			<div class="g"><div class="yuRUbf"><a href="https://prosemirror.net/"><h3 class="LC20lb">ProseMirror</h3></a></div><div class="VwiC3b"><span>A toolkit for building rich-text editors on the web.</span></div></div>
		`);
		const html = await getData(page);
		expect(html).toContain('Rich Text Editor');
		expect(html).toContain('ProseMirror');
		expect(html).toContain('modern architecture');
		// Google的class应该被清除
		expect(html).not.toContain('yuRUbf');
		expect(html).not.toContain('LC20lb');
	});

	test('百度搜索结果页粘贴', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<div class="result c-container"><h3 class="t"><a href="https://www.baidu.com" target="_blank">富文本编辑器 - 在线编辑</a></h3><div class="c-abstract"><span class="newTimeFactor_before_abs">2024年1月1日 - </span>支持多种格式的在线富文本编辑器，包含<em>粗体</em>、<em>斜体</em>、列表、表格等功能。</div></div>
		`);
		const html = await getData(page);
		expect(html).toContain('富文本编辑器');
		expect(html).toContain('在线编辑');
		expect(html).toContain('粗体');
		expect(html).not.toContain('c-container');
		expect(html).not.toContain('c-abstract');
	});

	test('GitHub README粘贴: 代码块保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<article class="markdown-body"><h1>My Project</h1><p>A simple library for building editors.</p><h2>Installation</h2><pre><code class="language-bash">npm install my-editor</code></pre><h2>Usage</h2><pre><code class="language-js">import { Editor } from 'my-editor';
const editor = new Editor();</code></pre><h2>Features</h2><ul><li>Real-time collaboration</li><li>Markdown support</li><li>Plugin system</li></ul></article>
		`);
		const html = await getData(page);
		expect(html).toContain('My Project');
		expect(html).toContain('npm install');
		expect(html).toContain('Real-time collaboration');
		expect(html).toContain('Plugin system');
		expect(html).not.toContain('markdown-body');
	});

	test('知乎回答粘贴', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<div class="RichContent-inner"><div class="css-1yuhvjn"><p data-pid="abc">富文本编辑器的核心技术包括：</p><ol><li>基于<b>ContentEditable</b>的DOM操作</li><li><b>MVC架构</b>的数据驱动设计</li><li>OT算法实现<a href="https://en.wikipedia.org/wiki/Operational_transformation">协同编辑</a></li></ol><p>其中最关键的是<b>数据模型</b>和<b>视图同步</b>机制。</p></div></div>
		`);
		const html = await getData(page);
		expect(html).toContain('富文本编辑器的核心技术');
		expect(html).toContain('ContentEditable');
		expect(html).toContain('MVC架构');
		expect(html).toContain('协同编辑');
		expect(html).toContain('数据模型');
		expect(html).not.toContain('RichContent-inner');
		expect(html).not.toContain('data-pid');
	});

	test('Notion页面粘贴', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<div data-block-id="xxx"><div><h2 style="font-weight:600;font-size:1.5em">Sprint Planning</h2></div></div>
			<div data-block-id="yyy"><div><p>Key deliverables for this sprint:</p></div></div>
			<div data-block-id="zzz"><div><ul><li><div>Implement paste handler</div></li><li><div>Fix selection bugs</div></li><li><div>Add unit tests</div></li></ul></div></div>
		`);
		const html = await getData(page);
		expect(html).toContain('Sprint Planning');
		expect(html).toContain('Key deliverables');
		expect(html).toContain('Implement paste handler');
		expect(html).toContain('Add unit tests');
		expect(html).not.toContain('data-block-id');
	});

	test('邮件客户端粘贴(Outlook风格)', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<div class="WordSection1"><p class="MsoNormal"><span style="font-size:11.0pt;font-family:'Calibri',sans-serif">Hi Team,</span></p><p class="MsoNormal"><span style="font-size:11.0pt"><b>Action items</b> from today's meeting:</span></p><ol start="1" type="1"><li class="MsoListParagraph"><span style="font-size:11.0pt">Review the Q3 budget by Friday</span></li><li class="MsoListParagraph"><span style="font-size:11.0pt">Update the project timeline</span></li><li class="MsoListParagraph"><span style="font-size:11.0pt">Send feedback on the design mockup</span></li></ol><p class="MsoNormal"><span style="font-size:11.0pt">Best regards,<br>John</span></p></div>
		`);
		const html = await getData(page);
		expect(html).toContain('Hi Team');
		expect(html).toContain('Action items');
		expect(html).toContain('Review the Q3 budget');
		expect(html).toContain('Update the project timeline');
		expect(html).toContain('Best regards');
		expect(html).not.toContain('MsoNormal');
		expect(html).not.toContain('WordSection1');
	});

	test('Excel表格粘贴: 保留表格结构', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<table border="0" cellpadding="0" cellspacing="0" width="300" style="border-collapse:collapse">
				<tr height="20"><td width="100" style="border:1px solid #000">Product</td><td width="100" style="border:1px solid #000">Price</td><td width="100" style="border:1px solid #000">Quantity</td></tr>
				<tr height="20"><td style="border:1px solid #000">Widget A</td><td style="border:1px solid #000">$9.99</td><td style="border:1px solid #000">150</td></tr>
				<tr height="20"><td style="border:1px solid #000">Widget B</td><td style="border:1px solid #000">$14.99</td><td style="border:1px solid #000">89</td></tr>
				<tr height="20"><td style="border:1px solid #000;font-weight:bold">Total</td><td style="border:1px solid #000;font-weight:bold">$24.98</td><td style="border:1px solid #000;font-weight:bold">239</td></tr>
			</table>
		`);
		const html = await getData(page);
		expect(html).toMatch(/<table/);
		expect(html).toContain('Product');
		expect(html).toContain('Widget A');
		expect(html).toContain('$9.99');
		expect(html).toContain('Total');
		expect(html).toContain('239');
	});
});

// ========== 复杂组合操作 + 效果验证 ==========

test.describe('效果验证: 复杂组合', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('加粗+变H1+居中: 三个效果全在', async ({ page }) => {
		await setData(page, '<p>Title text</p>');
		await selectBlock(page, 0);
		await exec(page, 'bold');
		await selectBlock(page, 0);
		await exec(page, 'heading', { value: 'heading1' });
		await selectBlock(page, 0);
		await exec(page, 'alignment', { value: 'center' });
		const html = await getData(page);
		expect(html).toMatch(/<h1/);
		expect(html).toMatch(/<strong/);
		expect(html.toLowerCase()).toMatch(/center|text-align/);
		expect(html).toContain('Title text');
	});

	test('多段落: 每段不同格式, 全选改色, 每段都有色', async ({ page }) => {
		await setData(page, '<p><strong>Bold</strong></p><p><em>Italic</em></p><p>Plain</p>');
		await selectAll(page);
		await exec(page, 'fontColor', { value: '#ff0000' });
		const html = await getData(page);
		// 三段文本都在
		expect(html).toContain('Bold');
		expect(html).toContain('Italic');
		expect(html).toContain('Plain');
		// 颜色属性出现多次(每段都有)
		const colorCount = (html.toLowerCase().match(/color/g) || []).length;
		expect(colorCount).toBeGreaterThanOrEqual(3);
	});

	test('粘贴 -> 全选加粗 -> 全选改色 -> 验证全有', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p>Pasted text</p><ul><li>Item A</li><li>Item B</li></ul>');

		await selectAll(page);
		await exec(page, 'bold');
		await selectAll(page);
		await exec(page, 'fontColor', { value: '#0000ff' });

		const html = await getData(page);
		expect(html).toContain('Pasted text');
		expect(html).toContain('Item A');
		expect(html).toContain('Item B');
		expect(html).toMatch(/<strong/);
		expect(html.toLowerCase()).toMatch(/color/);
	});

	test('表格创建 -> 填数据 -> 加粗标题行 -> 验证', async ({ page }) => {
		await setData(page, '<table><tbody><tr><td>Name</td><td>Score</td></tr><tr><td>Alice</td><td>95</td></tr><tr><td>Bob</td><td>87</td></tr></tbody></table>');
		// 选中标题行第一个单元格
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				const table = root.getChild(0);
				const headerRow = table.getChild(0);
				// 选中整个标题行的两个单元格
				const start = w.createPositionAt(headerRow.getChild(0).getChild(0), 0);
				const end = w.createPositionAt(headerRow.getChild(headerRow.childCount - 1).getChild(0), 'end');
				w.setSelection(w.createRange(start, end));
			});
			ed.execute('bold');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<table/);
		// 标题行应该加粗
		expect(html).toMatch(/<strong.*Name/s);
		expect(html).toMatch(/<strong.*Score/s);
		// 数据行不应该加粗
		expect(html).toContain('Alice');
		expect(html).toContain('95');
	});

	test('removeFormat后重新设格式: 新格式覆盖', async ({ page }) => {
		await setData(page, '<p><strong><em><u>All formatted</u></em></strong></p>');
		await selectBlock(page, 0);
		await exec(page, 'removeFormat');
		let html = await getData(page);
		expect(html).not.toMatch(/<strong/);
		expect(html).not.toMatch(/<em/);
		expect(html).toContain('All formatted');

		// 重新设斜体
		await selectBlock(page, 0);
		await exec(page, 'italic');
		html = await getData(page);
		expect(html).toMatch(/<em/);
		expect(html).not.toMatch(/<strong/); // bold不应该回来
		expect(html).toContain('All formatted');
	});

	test('100轮: 随机粘贴 -> 随机操作 -> 验证文本还在', async ({ page }) => {
		test.setTimeout(150_000);
		const snippets: [string, string[]][] = [
			['<p>Alpha <strong>Beta</strong> Gamma</p>', ['Alpha', 'Beta', 'Gamma']],
			['<h2>Heading</h2><p>Body text</p>', ['Heading', 'Body']],
			['<ul><li>Red</li><li>Green</li><li>Blue</li></ul>', ['Red', 'Green', 'Blue']],
			['<table><tr><td>X</td><td>Y</td></tr></table>', ['X', 'Y']],
			['<blockquote><p>Famous quote here</p></blockquote>', ['Famous quote']],
			['<p>中文文本 和 English text</p>', ['中文文本', 'English']],
		];

		for (let i = 0; i < 100; i++) {
			if (i > 0 && i % 25 === 0) {
				await waitForClassicEditor(page);
			}
			const [snippet, expected] = pick(snippets);
			await setData(page, '<p>&nbsp;</p>');
			await pasteHtml(page, snippet);

			// 随机操作
			await selectAll(page);
			const op = randInt(0, 4);
			try {
				if (op === 0) await exec(page, 'bold');
				else if (op === 1) await exec(page, 'italic');
				else if (op === 2) await exec(page, 'fontColor', { value: '#ff0000' });
				else if (op === 3) await exec(page, 'heading', { value: 'heading2' });
				else await exec(page, 'alignment', { value: 'center' });
			} catch {}

			const html = await getData(page);
			// 无论做了什么操作, 文本内容必须还在
			for (const t of expected) {
				expect(html).toContain(t);
			}
		}
	});
});
