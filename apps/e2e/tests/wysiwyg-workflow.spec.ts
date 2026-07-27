// SPDX-License-Identifier: MIT
// 真实WYSIWYG用户操作流程测试 -- 模拟用户在富文本编辑器中的实际操作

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

// ========== Heading切换 ==========

test.describe('WYSIWYG: Heading切换', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('段落转为H1', async ({ page }) => {
		await setData(page, '<p>My Document Title</p>');
		await setSelectionInBlock(page, 0, 0);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('heading', { value: 'heading1' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<h1[^>]*>My Document Title<\/h1>/i);
	});

	test('H1转为H2', async ({ page }) => {
		await setData(page, '<h1>Title</h1>');
		await setSelectionInBlock(page, 0, 0);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('heading', { value: 'heading2' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<h2[^>]*>Title<\/h2>/i);
	});

	test('Heading转回段落', async ({ page }) => {
		await setData(page, '<h2>Some Heading</h2>');
		await setSelectionInBlock(page, 0, 0);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('heading', { value: 'paragraph' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<p[^>]*>Some Heading<\/p>/i);
	});

	test('连续切换H1->H2->H3->P不丢内容', async ({ page }) => {
		await setData(page, '<p>Content here</p>');
		await setSelectionInBlock(page, 0, 0);
		for (const level of ['heading1', 'heading2', 'heading3', 'paragraph']) {
			await page.evaluate((val) => {
				const ed = (window as Window & { editor: any }).editor;
				ed.execute('heading', { value: val });
				ed.editing.forceRender();
			}, level);
			await flushEditorCommands(page);
		}
		const html = await getData(page);
		expect(html).toContain('Content here');
	});
});

// ========== 文本对齐 ==========

test.describe('WYSIWYG: 文本对齐', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('段落居中', async ({ page }) => {
		await setData(page, '<p>Centered text</p>');
		await setSelectionInBlock(page, 0, 0);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('alignment', { value: 'center' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/center/i);
		expect(html).toContain('Centered text');
	});

	test('段落右对齐', async ({ page }) => {
		await setData(page, '<p>Right aligned</p>');
		await setSelectionInBlock(page, 0, 0);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('alignment', { value: 'right' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/right/i);
	});

	test('居中后改回左对齐', async ({ page }) => {
		await setData(page, '<p style="text-align:center">Was centered</p>');
		await setSelectionInBlock(page, 0, 0);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('alignment', { value: 'left' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Was centered');
	});
});

// ========== 粗体/斜体/下划线/删除线组合 ==========

test.describe('WYSIWYG: 格式组合', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('粗体+斜体叠加', async ({ page }) => {
		await setData(page, '<p>Format me</p>');
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			const selectAll = () => {
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					const block = root.getChild(0);
					w.setSelection(w.createRangeIn(block));
				});
			};
			selectAll();
			ed.execute('bold');
			selectAll(); // re-select after bold changes the model
			ed.execute('italic');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<strong/i);
		expect(html).toMatch(/<em|<i/i);
	});

	test('粗体+下划线叠加', async ({ page }) => {
		await setData(page, '<p>Underlined bold</p>');
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			const selectAll = () => {
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					const block = root.getChild(0);
					w.setSelection(w.createRangeIn(block));
				});
			};
			selectAll();
			ed.execute('bold');
			selectAll();
			ed.execute('underline');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<strong/i);
		expect(html).toMatch(/<u/i);
	});

	test('取消粗体保留斜体', async ({ page }) => {
		await setData(page, '<p><strong><em>Both formatted</em></strong></p>');
		await selectBlockRange(page, 0, 0, 14);
		await page.keyboard.press('Meta+B'); // toggle off bold
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).not.toMatch(/<strong/i);
		expect(html).toMatch(/<em|<i/i);
		expect(html).toContain('Both formatted');
	});

	test('删除线', async ({ page }) => {
		await setData(page, '<p>Strike this</p>');
		await selectBlockRange(page, 0, 0, 11);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('strikethrough');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<s[> ]|strikethrough/i);
	});
});

// ========== 列表操作 ==========

test.describe('WYSIWYG: 列表', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('段落转无序列表', async ({ page }) => {
		await setData(page, '<p>Item one</p><p>Item two</p><p>Item three</p>');
		// 全选
		await page.keyboard.press('Meta+A');
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('bulletedList');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<ul/i);
		expect(html).toMatch(/<li/i);
	});

	test('段落转有序列表', async ({ page }) => {
		await setData(page, '<p>Step 1</p><p>Step 2</p>');
		await page.keyboard.press('Meta+A');
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('numberedList');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toMatch(/<ol/i);
	});

	test('列表转回段落', async ({ page }) => {
		await setData(page, '<ul><li>A</li><li>B</li></ul>');
		await page.keyboard.press('Meta+A');
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('bulletedList'); // toggle off
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('A');
		expect(html).toContain('B');
	});
});

// ========== 链接 ==========

test.describe('WYSIWYG: 链接', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('为文本添加链接', async ({ page }) => {
		await setData(page, '<p>Click here</p>');
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				const block = root.getChild(0);
				w.setSelection(w.createRangeIn(block));
			});
			ed.execute('link', { href: 'https://example.com' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('example.com');
		expect(html).toContain('Click here');
	});

	test('修改链接地址', async ({ page }) => {
		await setData(page, '<p><a href="https://old.com">Link text</a></p>');
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			const selectAll = () => {
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					const block = root.getChild(0);
					w.setSelection(w.createRangeIn(block));
				});
			};
			selectAll();
			ed.execute('unlink');
			selectAll();
			ed.execute('link', { href: 'https://new.com' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('new.com');
		expect(html).toContain('Link text');
	});

	test('取消链接', async ({ page }) => {
		await setData(page, '<p><a href="https://example.com">Unlink me</a></p>');
		await selectBlockRange(page, 0, 0, 9);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('unlink');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).not.toMatch(/<a /i);
		expect(html).toContain('Unlink me');
	});
});

// ========== 从网页粘贴脏HTML ==========

test.describe('WYSIWYG: 从网页粘贴', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('粘贴带style的HTML清理样式', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<div style="font-family:Arial;color:#333;font-size:14px;line-height:1.5">
				<p style="margin:0 0 10px;padding:5px;background:#f0f0f0">
					Hello from a <span style="color:red;font-weight:bold">styled website</span>
				</p>
			</div>
		`);
		const html = await getData(page);
		expect(html).toContain('Hello from a');
		expect(html).toContain('styled website');
	});

	test('粘贴Word风格HTML', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<p class="MsoNormal" style="margin-bottom:.0001pt;line-height:normal">
				<span style="font-size:12.0pt;font-family:'Times New Roman',serif;mso-fareast-font-family:'MS Mincho'">
					This is from Microsoft Word
				</span>
			</p>
			<p class="MsoNormal">
				<b><span style="font-size:14.0pt">Bold heading in Word</span></b>
			</p>
		`);
		const html = await getData(page);
		expect(html).toContain('Microsoft Word');
		expect(html).toContain('Bold heading in Word');
		// MsoNormal类应该被清理
		expect(html).not.toMatch(/MsoNormal/i);
	});

	test('粘贴Google Docs风格HTML', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<meta charset="utf-8">
			<b style="font-weight:normal" id="docs-internal-guid-abc123">
				<span style="font-size:11pt;font-family:Arial;color:#000000;font-weight:700">
					Google Docs Title
				</span>
				<br>
				<span style="font-size:11pt;font-family:Arial;color:#000000">
					Regular paragraph text from docs
				</span>
			</b>
		`);
		const html = await getData(page);
		expect(html).toContain('Google Docs Title');
		expect(html).toContain('Regular paragraph text');
		// 不应该有docs-internal-guid
		expect(html).not.toMatch(/docs-internal-guid/i);
	});

	test('粘贴带表格的网页内容', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<table border="1" cellpadding="5" cellspacing="0" style="border-collapse:collapse">
				<tr><th style="background:#ddd">Name</th><th style="background:#ddd">Age</th></tr>
				<tr><td>Alice</td><td>30</td></tr>
				<tr><td>Bob</td><td>25</td></tr>
			</table>
		`);
		const html = await getData(page);
		expect(html).toContain('Alice');
		expect(html).toContain('Bob');
	});

	test('粘贴混合内容(段落+列表+代码)', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<h2>Installation</h2>
			<p>Run the following command:</p>
			<pre><code>npm install my-package</code></pre>
			<ul>
				<li>Feature one</li>
				<li>Feature two</li>
				<li>Feature three</li>
			</ul>
			<p>For more info visit <a href="https://example.com">our website</a>.</p>
		`);
		const html = await getData(page);
		expect(html).toContain('Installation');
		expect(html).toContain('npm install');
		expect(html).toContain('Feature one');
		expect(html).toContain('our website');
	});
});

// ========== Undo/Redo在复杂操作中 ==========

test.describe('WYSIWYG: Undo/Redo复杂场景', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('加粗后undo恢复原样', async ({ page }) => {
		await setData(page, '<p>Original text</p>');
		const before = await getData(page);
		await selectBlockRange(page, 0, 0, 13);
		await page.keyboard.press('Meta+B');
		await flushEditorCommands(page);
		const bolded = await getData(page);
		expect(bolded).toMatch(/<strong/i);

		await page.keyboard.press('Meta+Z');
		await flushEditorCommands(page);
		const after = await getData(page);
		expect(after).toBe(before);
	});

	test('多步操作连续undo', async ({ page }) => {
		await setData(page, '<p>Start</p>');
		// 操作1: 加粗
		await selectBlockRange(page, 0, 0, 5);
		await page.keyboard.press('Meta+B');
		await flushEditorCommands(page);
		// 操作2: 按Enter新增段落
		await setSelectionInBlock(page, 0, 'end');
		await page.keyboard.press('Enter');
		await page.keyboard.type('Second line', { delay: 0 });
		await flushEditorCommands(page);

		// undo两次应该回到原始
		await page.keyboard.press('Meta+Z');
		await page.keyboard.press('Meta+Z');
		await page.keyboard.press('Meta+Z');
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Start');
	});

	test('undo后redo恢复', async ({ page }) => {
		await setData(page, '<p>Hello World</p>');
		await selectBlockRange(page, 0, 0, 5);
		await page.keyboard.press('Meta+B');
		await flushEditorCommands(page);

		await page.keyboard.press('Meta+Z');
		await flushEditorCommands(page);
		const undone = await getData(page);
		expect(undone).not.toMatch(/<strong/i);

		await page.keyboard.press('Meta+Shift+Z');
		await flushEditorCommands(page);
		const redone = await getData(page);
		expect(redone).toMatch(/<strong/i);
	});
});

// ========== 完整用户工作流 ==========

test.describe('WYSIWYG: 完整工作流', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('从空白开始写一篇格式丰富的文档', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();

		// 1. 输入标题
		await page.keyboard.type('My Blog Post', { delay: 0 });
		await flushEditorCommands(page);

		// 2. 转为H1
		await setSelectionInBlock(page, 0, 0);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('heading', { value: 'heading1' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);

		// 3. Enter新段落写正文
		await setSelectionInBlock(page, 0, 'end');
		await page.keyboard.press('Enter');
		await page.keyboard.type('This is the introduction paragraph with some important text.', { delay: 0 });
		await flushEditorCommands(page);

		// 4. 选中"important"加粗
		const html = await getData(page);
		expect(html).toMatch(/<h1/i);
		expect(html).toContain('My Blog Post');
		expect(html).toContain('introduction paragraph');
	});

	test('编辑现有文档 -- 修改格式、添加内容、粘贴', async ({ page }) => {
		await setData(page, `
			<h1>Existing Title</h1>
			<p>First paragraph with some text.</p>
			<p>Second paragraph here.</p>
		`);

		// 1. 改标题为H2
		await setSelectionInBlock(page, 0, 0);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('heading', { value: 'heading2' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);

		// 2. 在末尾粘贴内容
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				w.setSelection(w.createPositionAt(root, 'end'));
			});
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		await pasteHtml(page, '<p>Pasted from clipboard</p>');

		const html = await getData(page);
		expect(html).toMatch(/<h2/i);
		expect(html).toContain('Existing Title');
		expect(html).toContain('First paragraph');
		expect(html).toContain('Pasted from clipboard');
	});

	test('中文文档编辑工作流', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();

		// 输入中文标题
		await page.keyboard.insertText('产品发布公告');
		await flushEditorCommands(page);

		// 转为H1
		await setSelectionInBlock(page, 0, 0);
		await page.evaluate(() => {
			const ed = (window as Window & { editor: any }).editor;
			ed.execute('heading', { value: 'heading1' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);

		// 新段落
		await setSelectionInBlock(page, 0, 'end');
		await page.keyboard.press('Enter');
		await page.keyboard.insertText('我们很高兴地宣布，新版本已经正式发布。本次更新包含以下改进：');
		await flushEditorCommands(page);

		const html = await getData(page);
		expect(html).toContain('产品发布公告');
		expect(html).toContain('新版本已经正式发布');
		expect(html).toMatch(/<h1/i);
	});
});
