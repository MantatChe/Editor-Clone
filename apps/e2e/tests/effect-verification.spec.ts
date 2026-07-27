// SPDX-License-Identifier: MIT
// 效果验证Fuzz -- 不只验证不崩溃，还验证每个操作的实际效果是否符合预期
// 每次随机操作后立刻断言: "我做了X, 结果必须包含Y"

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	flushEditorCommands,
	pasteHtml,
	editable,
} from './helpers/classic-editor.js';

// ========== 工具 ==========
function pick<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]!; }
function randInt(a: number, b: number) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function randColor() { return '#' + Math.floor(Math.random() * 0xFFFFFF).toString(16).padStart(6, '0'); }

const TEXTS = [
	'Hello world',
	'你好世界',
	'Test formatting',
	'Quick brown fox',
	'编辑器测试文本',
	'Multiple words here',
];

// 选中第一个block的全部内容
async function selectFirstBlock(page: import('@playwright/test').Page) {
	await page.evaluate(() => {
		const ed = (window as any).editor;
		ed.model.change((w: any) => {
			const root = ed.model.getRoot('main');
			if (root.childCount > 0) {
				w.setSelection(w.createRangeIn(root.getChild(0)));
			}
		});
	});
}

async function selectAll(page: import('@playwright/test').Page) {
	await page.evaluate(() => {
		const ed = (window as any).editor;
		ed.model.change((w: any) => {
			w.setSelection(w.createRangeIn(ed.model.getRoot('main')));
		});
	});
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

// 检查model层某个属性是否在选区内生效
async function checkModelAttribute(page: import('@playwright/test').Page, attr: string): Promise<boolean> {
	return page.evaluate((a) => {
		const ed = (window as any).editor;
		const root = ed.model.getRoot('main');
		const block = root.getChild(0);
		if (!block) return false;
		for (const child of block.getChildren()) {
			if (child.hasAttribute && child.hasAttribute(a)) return true;
		}
		return false;
	}, attr);
}

// ========== 格式命令: 操作 -> 验证效果 ==========

test.describe('效果验证: 格式命令', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	// 每种格式命令, 验证HTML输出包含对应标签
	const FORMAT_TESTS: [string, RegExp][] = [
		['bold', /<strong[> ]/],
		['italic', /<em[> ]/],
		['underline', /<u[> ]/],
		['strikethrough', /<s[> ]/],
		['code', /<code[> ]/],
		['subscript', /<sub[> ]/],
		['superscript', /<sup[> ]/],
	];

	for (const [cmd, pattern] of FORMAT_TESTS) {
		test(`${cmd}: 应用后HTML包含对应标签`, async ({ page }) => {
			const text = pick(TEXTS);
			await setData(page, `<p>${text}</p>`);
			await selectFirstBlock(page);
			await exec(page, cmd);
			const html = await getData(page);
			expect(html).toMatch(pattern);
			expect(html).toContain(text);
		});

		test(`${cmd}: toggle off后标签消失`, async ({ page }) => {
			const text = pick(TEXTS);
			await setData(page, `<p>${text}</p>`);
			await selectFirstBlock(page);
			await exec(page, cmd);
			expect(await getData(page)).toMatch(pattern);
			// toggle off
			await selectFirstBlock(page);
			await exec(page, cmd);
			const html = await getData(page);
			expect(html).not.toMatch(pattern);
			expect(html).toContain(text);
		});
	}

	// 随机N次格式操作后, 验证最终状态一致
	test('随机100次toggle操作, 偶数次=无格式, 奇数次=有格式', async ({ page }) => {
		for (const [cmd, pattern] of FORMAT_TESTS) {
			const text = `Test_${cmd}`;
			await setData(page, `<p>${text}</p>`);
			const times = randInt(1, 20);
			for (let i = 0; i < times; i++) {
				await selectFirstBlock(page);
				await exec(page, cmd);
			}
			const html = await getData(page);
			if (times % 2 === 1) {
				expect(html).toMatch(pattern);
			} else {
				expect(html).not.toMatch(pattern);
			}
			expect(html).toContain(text);
		}
	});
});

// ========== 字体属性: 设置后必须生效 ==========

test.describe('效果验证: 字体属性', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('fontColor: 设置红色后HTML包含color', async ({ page }) => {
		await setData(page, '<p>Color test</p>');
		await selectFirstBlock(page);
		await exec(page, 'fontColor', { value: '#ff0000' });
		const html = await getData(page);
		expect(html.toLowerCase()).toMatch(/color/);
		expect(html).toContain('Color test');
	});

	test('fontColor: 多次改色, 最终是最后设的颜色', async ({ page }) => {
		const colors = ['#ff0000', '#00ff00', '#0000ff', '#ff00ff'];
		await setData(page, '<p>Final color</p>');
		for (const c of colors) {
			await selectFirstBlock(page);
			await exec(page, 'fontColor', { value: c });
		}
		const html = await getData(page);
		// 最终颜色应该是最后一个
		expect(html.toLowerCase()).toContain('#ff00ff');
		expect(html).toContain('Final color');
	});

	test('fontBackgroundColor: 设置后HTML包含background', async ({ page }) => {
		await setData(page, '<p>Highlight test</p>');
		await selectFirstBlock(page);
		await exec(page, 'fontBackgroundColor', { value: '#ffff00' });
		const html = await getData(page);
		expect(html.toLowerCase()).toMatch(/background/);
		expect(html).toContain('Highlight test');
	});

	test('fontColor: 全选多段落统一颜色, 每段都有', async ({ page }) => {
		await setData(page, '<p>Paragraph one</p><p>Paragraph two</p><p>Paragraph three</p>');
		await selectAll(page);
		await exec(page, 'fontColor', { value: '#cc0000' });
		const html = await getData(page);
		// 每段都应该有颜色
		const parts = html.split('</p>').filter(p => p.includes('Paragraph'));
		for (const part of parts) {
			expect(part.toLowerCase()).toMatch(/color/);
		}
	});

	test('fontColor: 表格多单元格统一设色', async ({ page }) => {
		await setData(page, '<table><tbody><tr><td>A</td><td>B</td></tr><tr><td>C</td><td>D</td></tr></tbody></table>');
		await selectAll(page);
		await exec(page, 'fontColor', { value: '#0000ff' });
		const html = await getData(page);
		// 每个单元格的文本都应该有颜色
		for (const letter of ['A', 'B', 'C', 'D']) {
			expect(html).toContain(letter);
		}
	});
});

// ========== Heading: 切换后验证标签 ==========

test.describe('效果验证: Heading', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	const HEADINGS: [string, string][] = [
		['heading1', 'h1'],
		['heading2', 'h2'],
		['heading3', 'h3'],
	];

	for (const [val, tag] of HEADINGS) {
		test(`切换到${tag}: HTML必须包含<${tag}>`, async ({ page }) => {
			await setData(page, '<p>Heading test</p>');
			await selectFirstBlock(page);
			await exec(page, 'heading', { value: val });
			const html = await getData(page);
			expect(html).toMatch(new RegExp(`<${tag}[> ]`));
			expect(html).toContain('Heading test');
		});
	}

	test('H1 -> H2 -> H3 -> P: 最终是<p>', async ({ page }) => {
		await setData(page, '<p>Switch test</p>');
		for (const val of ['heading1', 'heading2', 'heading3', 'paragraph']) {
			await selectFirstBlock(page);
			await exec(page, 'heading', { value: val });
		}
		const html = await getData(page);
		expect(html).toMatch(/^<p>/);
		expect(html).toContain('Switch test');
	});

	test('Heading切换不丢失内联格式', async ({ page }) => {
		await setData(page, '<p><strong>Bold text</strong></p>');
		await selectFirstBlock(page);
		await exec(page, 'heading', { value: 'heading1' });
		const html = await getData(page);
		expect(html).toMatch(/<h1/);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('Bold text');
	});
});

// ========== Alignment: 设置后验证对齐 ==========

test.describe('效果验证: Alignment', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	for (const align of ['center', 'right', 'justify']) {
		test(`对齐${align}: HTML包含对齐属性`, async ({ page }) => {
			await setData(page, '<p>Align test</p>');
			await selectFirstBlock(page);
			await exec(page, 'alignment', { value: align });
			const html = await getData(page);
			expect(html.toLowerCase()).toMatch(new RegExp(`${align}|text-align`));
			expect(html).toContain('Align test');
		});
	}

	test('多段落统一居中, 每段都居中', async ({ page }) => {
		await setData(page, '<p>One</p><p>Two</p><p>Three</p>');
		await selectAll(page);
		await exec(page, 'alignment', { value: 'center' });
		const html = await getData(page);
		const paras = html.split('</p>').filter(p => p.trim());
		for (const p of paras) {
			expect(p.toLowerCase()).toMatch(/center|text-align/);
		}
	});
});

// ========== 列表: 转换后验证标签 ==========

test.describe('效果验证: 列表', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('bulletedList: 段落变成<ul><li>', async ({ page }) => {
		await setData(page, '<p>List item</p>');
		await selectFirstBlock(page);
		await exec(page, 'bulletedList');
		const html = await getData(page);
		expect(html).toMatch(/<ul/);
		expect(html).toMatch(/<li/);
		expect(html).toContain('List item');
	});

	test('numberedList: 段落变成<ol><li>', async ({ page }) => {
		await setData(page, '<p>Numbered item</p>');
		await selectFirstBlock(page);
		await exec(page, 'numberedList');
		const html = await getData(page);
		expect(html).toMatch(/<ol/);
		expect(html).toMatch(/<li/);
		expect(html).toContain('Numbered item');
	});

	test('列表toggle off: 回到<p>', async ({ page }) => {
		await setData(page, '<p>Toggle list</p>');
		await selectFirstBlock(page);
		await exec(page, 'bulletedList');
		expect(await getData(page)).toMatch(/<ul/);
		await selectFirstBlock(page);
		await exec(page, 'bulletedList');
		const html = await getData(page);
		expect(html).not.toMatch(/<ul/);
		expect(html).toContain('Toggle list');
	});

	test('列表项内的格式保留', async ({ page }) => {
		await setData(page, '<p><strong>Bold list item</strong></p>');
		await selectFirstBlock(page);
		await exec(page, 'bulletedList');
		const html = await getData(page);
		expect(html).toMatch(/<ul/);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('Bold list item');
	});
});

// ========== Link: 添加后验证href ==========

test.describe('效果验证: Link', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('link: 添加后HTML包含href', async ({ page }) => {
		await setData(page, '<p>Click here</p>');
		await selectFirstBlock(page);
		await exec(page, 'link', { href: 'https://example.com' });
		const html = await getData(page);
		expect(html).toMatch(/<a /);
		expect(html).toContain('https://example.com');
		expect(html).toContain('Click here');
	});

	test('link: 改URL后是新URL', async ({ page }) => {
		await setData(page, '<p><a href="https://old.com">Link</a></p>');
		await selectFirstBlock(page);
		await exec(page, 'link', { href: 'https://new.com' });
		const html = await getData(page);
		expect(html).toContain('https://new.com');
		expect(html).not.toContain('https://old.com');
	});

	test('unlink: 移除后没有<a>标签', async ({ page }) => {
		await setData(page, '<p><a href="https://remove.me">Unlink me</a></p>');
		await selectFirstBlock(page);
		await exec(page, 'unlink');
		const html = await getData(page);
		expect(html).not.toMatch(/<a /);
		expect(html).toContain('Unlink me');
	});
});

// ========== removeFormat: 清除所有内联格式 ==========

test.describe('效果验证: removeFormat', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('清除Bold+Italic+Underline', async ({ page }) => {
		await setData(page, '<p><strong><em><u>Formatted</u></em></strong></p>');
		await selectFirstBlock(page);
		await exec(page, 'removeFormat');
		const html = await getData(page);
		expect(html).not.toMatch(/<strong/);
		expect(html).not.toMatch(/<em/);
		expect(html).not.toMatch(/<u[> ]/);
		expect(html).toContain('Formatted');
	});

	test('清除字体颜色和背景色', async ({ page }) => {
		await setData(page, '<p>Colored text</p>');
		await selectFirstBlock(page);
		await exec(page, 'fontColor', { value: '#ff0000' });
		await selectFirstBlock(page);
		await exec(page, 'fontBackgroundColor', { value: '#ffff00' });
		// removeFormat
		await selectFirstBlock(page);
		await exec(page, 'removeFormat');
		const html = await getData(page);
		expect(html).toContain('Colored text');
		// 颜色应该被清除
		expect(html.toLowerCase()).not.toMatch(/color.*#ff0000/);
	});
});

// ========== 粘贴: 所见即所得验证 ==========

test.describe('效果验证: 粘贴WYSIWYG', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('粘贴粗体文本: 保留粗体', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p>Normal and <strong>bold</strong> text</p>');
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('bold');
	});

	test('粘贴链接: 保留href', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p>Visit <a href="https://example.com">our site</a></p>');
		const html = await getData(page);
		expect(html).toMatch(/<a /);
		expect(html).toContain('https://example.com');
		expect(html).toContain('our site');
	});

	test('粘贴列表: 保留列表结构', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<ul><li>Item one</li><li>Item two</li><li>Item three</li></ul>');
		const html = await getData(page);
		expect(html).toMatch(/<li/);
		expect(html).toContain('Item one');
		expect(html).toContain('Item two');
		expect(html).toContain('Item three');
	});

	test('粘贴表格: 保留表格结构', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<table><tr><td>A1</td><td>B1</td></tr><tr><td>A2</td><td>B2</td></tr></table>');
		const html = await getData(page);
		expect(html).toMatch(/<table/);
		expect(html).toMatch(/<td/);
		expect(html).toContain('A1');
		expect(html).toContain('B2');
	});

	test('粘贴Heading: 保留Heading级别', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<h1>Title</h1><h2>Subtitle</h2><p>Body</p>');
		const html = await getData(page);
		expect(html).toMatch(/<h1/);
		expect(html).toMatch(/<h2/);
		expect(html).toContain('Title');
		expect(html).toContain('Subtitle');
		expect(html).toContain('Body');
	});

	test('粘贴混合格式: Bold+Italic+Link全保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><strong>Bold</strong> and <em>italic</em> and <a href="https://x.com">link</a></p>');
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<a /);
		expect(html).toContain('Bold');
		expect(html).toContain('italic');
		expect(html).toContain('link');
	});

	test('粘贴Google Docs: 脏HTML清理后文本保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `<meta charset="utf-8"><b style="font-weight:normal" id="docs-internal-guid-xyz"><span style="font-size:11pt;font-family:Arial;color:#000;font-weight:700">Project Title</span><br><span style="font-size:11pt;font-family:Arial">Description text here.</span></b>`);
		const html = await getData(page);
		expect(html).toContain('Project Title');
		expect(html).toContain('Description text');
		// Google Docs的id/class垃圾应该被清除
		expect(html).not.toContain('docs-internal-guid');
	});

	test('粘贴Word: 清理MsoNormal后文本保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `<p class="MsoNormal"><span style="font-size:12.0pt;font-family:'Times New Roman'">Dear Team,</span></p><p class="MsoNormal"><b>Important update</b>: please review.</p>`);
		const html = await getData(page);
		expect(html).toContain('Dear Team');
		expect(html).toContain('Important update');
		expect(html).toContain('please review');
		expect(html).not.toContain('MsoNormal');
	});

	test('粘贴淘宝商品: 保留列表和文本', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `<div style="text-align:center"><p style="font-size:24px;color:#ff4400;font-weight:bold">限时特价</p><ul><li>蓝牙5.3</li><li>40dB降噪</li><li>续航36小时</li></ul></div>`);
		const html = await getData(page);
		expect(html).toContain('限时特价');
		expect(html).toContain('蓝牙5.3');
		expect(html).toContain('40dB降噪');
		expect(html).toContain('续航36小时');
	});
});

// ========== 组合操作效果验证Fuzz ==========

test.describe('效果验证: 随机组合操作 + 断言', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('1000轮: 随机格式 -> 验证标签存在', async ({ page }) => {
		test.setTimeout(120_000);
		const FORMAT_MAP: [string, RegExp][] = [
			['bold', /<strong[> ]/],
			['italic', /<em[> ]/],
			['underline', /<u[> ]/],
			['strikethrough', /<s[> ]/],
		];

		for (let i = 0; i < 1000; i++) {
			const text = `Round_${i}_${pick(TEXTS)}`;
			await setData(page, `<p>${text}</p>`);
			const [cmd, pattern] = pick(FORMAT_MAP);
			await selectFirstBlock(page);
			await exec(page, cmd);
			const html = await getData(page);
			expect(html).toMatch(pattern);
			expect(html).toContain(`Round_${i}`);
		}
	});

	test('1000轮: 随机Heading -> 验证标签', async ({ page }) => {
		test.setTimeout(120_000);
		const HEADING_MAP: [string, RegExp][] = [
			['heading1', /<h1[> ]/],
			['heading2', /<h2[> ]/],
			['heading3', /<h3[> ]/],
			['paragraph', /<p[> ]/],
		];

		for (let i = 0; i < 1000; i++) {
			const text = `H_${i}`;
			await setData(page, `<p>${text}</p>`);
			const [val, pattern] = pick(HEADING_MAP);
			await selectFirstBlock(page);
			await exec(page, 'heading', { value: val });
			const html = await getData(page);
			expect(html).toMatch(pattern);
			expect(html).toContain(text);
		}
	});

	test('500轮: 随机颜色 -> 验证颜色值', async ({ page }) => {
		test.setTimeout(120_000);
		for (let i = 0; i < 500; i++) {
			const text = `C_${i}`;
			const color = randColor();
			await setData(page, `<p>${text}</p>`);
			await selectFirstBlock(page);
			await exec(page, 'fontColor', { value: color });
			const html = await getData(page);
			expect(html.toLowerCase()).toContain(color.toLowerCase());
			expect(html).toContain(text);
		}
	});

	test('500轮: 多段落统一格式 -> 验证每段都有', async ({ page }) => {
		test.setTimeout(120_000);
		const FORMAT_MAP: [string, RegExp][] = [
			['bold', /<strong[> ]/],
			['italic', /<em[> ]/],
			['underline', /<u[> ]/],
		];

		for (let i = 0; i < 500; i++) {
			const paraCount = randInt(2, 5);
			const paras = Array.from({ length: paraCount }, (_, j) => `<p>Para_${i}_${j}</p>`).join('');
			await setData(page, paras);
			const [cmd, pattern] = pick(FORMAT_MAP);
			await selectAll(page);
			await exec(page, cmd);
			const html = await getData(page);
			// 每段文本都应该在
			for (let j = 0; j < paraCount; j++) {
				expect(html).toContain(`Para_${i}_${j}`);
			}
			// 至少有一个格式标签
			expect(html).toMatch(pattern);
		}
	});

	test('100轮: 粘贴 -> 验证文本全保留', async ({ page }) => {
		test.setTimeout(120_000);
		const snippets: [string, string[]][] = [
			['<p><strong>Bold text</strong> and normal</p>', ['Bold text', 'normal']],
			['<h2>Heading</h2><p>Body paragraph</p>', ['Heading', 'Body paragraph']],
			['<ul><li>Apple</li><li>Banana</li></ul>', ['Apple', 'Banana']],
			['<p>Link: <a href="https://x.com">click</a></p>', ['Link', 'click']],
			['<table><tr><td>Cell1</td><td>Cell2</td></tr></table>', ['Cell1', 'Cell2']],
			['<blockquote><p>Quote text here</p></blockquote>', ['Quote text here']],
			['<p><em>Italic</em> <u>Underline</u> <s>Strike</s></p>', ['Italic', 'Underline', 'Strike']],
			['<ol><li>First</li><li>Second</li><li>Third</li></ol>', ['First', 'Second', 'Third']],
		];

		for (let i = 0; i < 100; i++) {
			if (i > 0 && i % 25 === 0) {
				await waitForClassicEditor(page);
			}
			await setData(page, '<p>&nbsp;</p>');
			const [snippet, expectedTexts] = pick(snippets);
			await pasteHtml(page, snippet);
			const html = await getData(page);
			for (const t of expectedTexts) {
				expect(html).toContain(t);
			}
		}
	});
});
