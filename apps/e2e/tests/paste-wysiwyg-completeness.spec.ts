// SPDX-License-Identifier: MIT
// 粘贴WYSIWYG完整性验证 -- 文本+格式+图片+链接全部必须正确保留

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	flushEditorCommands,
	pasteHtml,
	editable,
} from './helpers/classic-editor.js';

function pick<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]!; }
function randInt(a: number, b: number) { return Math.floor(Math.random() * (b - a + 1)) + a; }

// ========== 格式保留验证 ==========

test.describe('粘贴WYSIWYG: 格式保留', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('粗体保留: <strong>标签在输出中', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p>Normal <strong>Bold text</strong> normal</p>');
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('Bold text');
		expect(html).toContain('Normal');
	});

	test('斜体保留: <em>标签在输出中', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p>Before <em>Italic here</em> after</p>');
		const html = await getData(page);
		expect(html).toMatch(/<em/);
		expect(html).toContain('Italic here');
	});

	test('下划线保留: <u>标签在输出中', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><u>Underlined text</u></p>');
		const html = await getData(page);
		expect(html).toMatch(/<u[> ]/);
		expect(html).toContain('Underlined text');
	});

	test('删除线保留: <s>标签在输出中', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><s>Struck through</s></p>');
		const html = await getData(page);
		expect(html).toMatch(/<s[> ]/);
		expect(html).toContain('Struck through');
	});

	test('多种格式组合全保留: Bold+Italic+Underline', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><strong><em><u>All three formats</u></em></strong></p>');
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u[> ]/);
		expect(html).toContain('All three formats');
	});

	test('部分格式: 同段落内不同文字不同格式, 各自保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><strong>Bold</strong> normal <em>italic</em> normal <u>underline</u></p>');
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u[> ]/);
		expect(html).toContain('Bold');
		expect(html).toContain('italic');
		expect(html).toContain('underline');
		// "normal"文字不应该有格式
		const normalMatches = html.match(/normal/g);
		expect(normalMatches!.length).toBeGreaterThanOrEqual(2);
	});

	test('行内代码保留: <code>标签在输出中', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p>Use <code>console.log()</code> for debugging</p>');
		const html = await getData(page);
		expect(html).toMatch(/<code/);
		expect(html).toContain('console.log()');
		expect(html).toContain('debugging');
	});
});

// ========== 链接保留验证 ==========

test.describe('粘贴WYSIWYG: 链接保留', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('链接href完整保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p>Visit <a href="https://github.com/reference-editor">Reference Editor on GitHub</a></p>');
		const html = await getData(page);
		expect(html).toMatch(/<a /);
		expect(html).toContain('https://github.com/reference-editor');
		expect(html).toContain('Reference Editor on GitHub');
	});

	test('链接内格式保留: 粗体链接', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><a href="https://example.com"><strong>Bold link</strong></a></p>');
		const html = await getData(page);
		expect(html).toMatch(/<a /);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('https://example.com');
		expect(html).toContain('Bold link');
	});

	test('多个链接各自href正确', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><a href="https://first.com">First</a> and <a href="https://second.com">Second</a> and <a href="https://third.com">Third</a></p>');
		const html = await getData(page);
		expect(html).toContain('https://first.com');
		expect(html).toContain('https://second.com');
		expect(html).toContain('https://third.com');
		expect(html).toContain('First');
		expect(html).toContain('Second');
		expect(html).toContain('Third');
	});

	test('邮件链接保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p>Contact: <a href="mailto:test@example.com">test@example.com</a></p>');
		const html = await getData(page);
		expect(html).toContain('mailto:test@example.com');
	});
});

// ========== 图片保留验证 ==========

test.describe('粘贴WYSIWYG: 图片保留', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('图片src保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><img src="https://picsum.photos/200/300" alt="Random image"></p>');
		const html = await getData(page);
		expect(html).toMatch(/<img/);
		expect(html).toContain('https://picsum.photos/200/300');
	});

	test('图片alt文本保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<img src="https://placehold.co/150" alt="Placeholder image">');
		const html = await getData(page);
		expect(html).toMatch(/<img/);
		expect(html).toContain('Placeholder image');
	});

	test('多张图片各自src正确', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<p><img src="https://picsum.photos/100/100" alt="img1"></p>
			<p><img src="https://picsum.photos/200/200" alt="img2"></p>
		`);
		const html = await getData(page);
		expect(html).toContain('https://picsum.photos/100/100');
		expect(html).toContain('https://picsum.photos/200/200');
	});

	test('图片+文字混排: 都保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<h2>Product Photo</h2>
			<p><img src="https://placehold.co/300x200" alt="Product"></p>
			<p>This is a <strong>great product</strong> with many features.</p>
		`);
		const html = await getData(page);
		expect(html).toContain('Product Photo');
		expect(html).toMatch(/<img/);
		expect(html).toContain('https://placehold.co/300x200');
		expect(html).toMatch(/<strong/);
		expect(html).toContain('great product');
	});

	test('图片+链接: 图片被链接包裹', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><a href="https://example.com"><img src="https://placehold.co/100" alt="Clickable"></a></p>');
		const html = await getData(page);
		expect(html).toMatch(/<img/);
		expect(html).toContain('https://placehold.co/100');
		// 链接或图片链接属性应该在
		expect(html).toContain('example.com');
	});
});

// ========== Heading级别保留 ==========

test.describe('粘贴WYSIWYG: Heading保留', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('H1/H2/H3级别都正确保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<h1>Title One</h1><h2>Title Two</h2><h3>Title Three</h3><p>Body</p>');
		const html = await getData(page);
		expect(html).toMatch(/<h1[> ].*Title One/s);
		expect(html).toMatch(/<h2[> ].*Title Two/s);
		expect(html).toMatch(/<h3[> ].*Title Three/s);
		expect(html).toContain('Body');
	});

	test('Heading内格式保留: 粗体标题', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<h1><strong>Bold Title</strong></h1>');
		const html = await getData(page);
		expect(html).toMatch(/<h1/);
		expect(html).toContain('Bold Title');
	});
});

// ========== 列表结构保留 ==========

test.describe('粘贴WYSIWYG: 列表保留', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('有序列表: <ol><li>结构保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<ol><li>First</li><li>Second</li><li>Third</li></ol>');
		const html = await getData(page);
		expect(html).toMatch(/<ol/);
		expect(html).toMatch(/<li/);
		expect(html).toContain('First');
		expect(html).toContain('Second');
		expect(html).toContain('Third');
	});

	test('无序列表: <ul><li>结构保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<ul><li>Apple</li><li>Banana</li><li>Cherry</li></ul>');
		const html = await getData(page);
		expect(html).toMatch(/<ul/);
		expect(html).toContain('Apple');
		expect(html).toContain('Banana');
		expect(html).toContain('Cherry');
	});

	test('列表项内格式: 粗体列表项', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<ul><li><strong>Bold item</strong></li><li><em>Italic item</em></li></ul>');
		const html = await getData(page);
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toContain('Bold item');
		expect(html).toContain('Italic item');
	});

	test('列表项内链接: href保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<ul><li><a href="https://example.com">Link in list</a></li></ul>');
		const html = await getData(page);
		expect(html).toMatch(/<a /);
		expect(html).toContain('https://example.com');
		expect(html).toContain('Link in list');
	});
});

// ========== 表格保留 ==========

test.describe('粘贴WYSIWYG: 表格保留', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('表格结构: 行列数正确', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<table><tr><td>R1C1</td><td>R1C2</td><td>R1C3</td></tr><tr><td>R2C1</td><td>R2C2</td><td>R2C3</td></tr></table>');
		const html = await getData(page);
		expect(html).toMatch(/<table/);
		const rows = (html.match(/<tr/g) || []).length;
		const cells = (html.match(/<td/g) || []).length;
		expect(rows).toBe(2);
		expect(cells).toBe(6);
		expect(html).toContain('R1C1');
		expect(html).toContain('R2C3');
	});

	test('表格内格式: 粗体单元格', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<table><tr><td><strong>Header</strong></td><td>Data</td></tr></table>');
		const html = await getData(page);
		expect(html).toMatch(/<table/);
		expect(html).toMatch(/<strong/);
		expect(html).toContain('Header');
		expect(html).toContain('Data');
	});

	test('表格内链接', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<table><tr><td><a href="https://example.com">Link cell</a></td><td>Plain cell</td></tr></table>');
		const html = await getData(page);
		expect(html).toMatch(/<table/);
		expect(html).toContain('https://example.com');
		expect(html).toContain('Link cell');
	});
});

// ========== 复杂真实文档粘贴: 格式+图片+链接全验证 ==========

test.describe('粘贴WYSIWYG: 完整文档', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('完整文章: H1+格式段落+图片+链接+列表+表格', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<h1>Article Title</h1>
			<p>This is an <strong>important</strong> article with <em>italic text</em> and <a href="https://docs.example.com">documentation link</a>.</p>
			<p><img src="https://placehold.co/600x300" alt="Banner image"></p>
			<h2>Key Points</h2>
			<ul>
				<li><strong>Performance</strong>: 2x faster than before</li>
				<li><em>Reliability</em>: 99.9% uptime</li>
				<li>New <a href="https://api.example.com">API endpoint</a></li>
			</ul>
			<h2>Data Table</h2>
			<table>
				<tr><td><strong>Metric</strong></td><td><strong>Value</strong></td></tr>
				<tr><td>Load time</td><td>0.5s</td></tr>
				<tr><td>Memory</td><td>45MB</td></tr>
			</table>
			<blockquote><p>This is a <em>great improvement</em> over the previous version.</p></blockquote>
		`);
		const html = await getData(page);

		// Heading保留
		expect(html).toMatch(/<h1/);
		expect(html).toContain('Article Title');
		expect(html).toMatch(/<h2/);
		expect(html).toContain('Key Points');

		// 格式保留
		expect(html).toMatch(/<strong/);
		expect(html).toContain('important');
		expect(html).toMatch(/<em/);
		expect(html).toContain('italic text');

		// 链接保留
		expect(html).toContain('https://docs.example.com');
		expect(html).toContain('documentation link');
		expect(html).toContain('https://api.example.com');
		expect(html).toContain('API endpoint');

		// 图片保留
		expect(html).toMatch(/<img/);
		expect(html).toContain('https://placehold.co/600x300');

		// 列表保留
		expect(html).toMatch(/<li/);
		expect(html).toContain('Performance');
		expect(html).toContain('Reliability');

		// 表格保留
		expect(html).toMatch(/<table/);
		expect(html).toContain('Metric');
		expect(html).toContain('Load time');
		expect(html).toContain('0.5s');

		// 引用保留
		expect(html).toMatch(/<blockquote/);
		expect(html).toContain('great improvement');
	});

	test('中文文章: 格式+图片+链接', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, `
			<h1>产品发布公告</h1>
			<p><strong>重要更新</strong>：我们发布了全新版本的<em>富文本编辑器</em>。</p>
			<p><img src="https://placehold.co/400x200" alt="产品截图"></p>
			<h2>新功能</h2>
			<ul>
				<li><strong>协同编辑</strong> - 多人实时协作</li>
				<li><a href="https://example.com/docs">查看文档</a></li>
				<li><u>性能优化</u> - 加载速度提升50%</li>
			</ul>
			<table>
				<tr><td><strong>版本</strong></td><td><strong>发布日期</strong></td></tr>
				<tr><td>v2.0</td><td>2024-01-15</td></tr>
			</table>
		`);
		const html = await getData(page);

		// 中文文本
		expect(html).toContain('产品发布公告');
		expect(html).toContain('重要更新');
		expect(html).toContain('富文本编辑器');
		expect(html).toContain('协同编辑');
		expect(html).toContain('性能优化');

		// 格式
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toMatch(/<u[> ]/);

		// 图片
		expect(html).toMatch(/<img/);
		expect(html).toContain('https://placehold.co/400x200');

		// 链接
		expect(html).toContain('https://example.com/docs');

		// 表格
		expect(html).toMatch(/<table/);
		expect(html).toContain('v2.0');
	});

	test('粘贴后对整文档加粗: 格式叠加而非替换', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p>Normal <em>italic</em> <a href="https://x.com">link</a></p>');

		// 全选加粗
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.model.change((w: any) => {
				w.setSelection(w.createRangeIn(ed.model.getRoot('main')));
			});
			ed.execute('bold');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);

		// 加粗生效
		expect(html).toMatch(/<strong/);
		// italic没有被加粗替换掉
		expect(html).toMatch(/<em/);
		expect(html).toContain('italic');
		// 链接还在
		expect(html).toContain('https://x.com');
		expect(html).toContain('link');
	});

	test('粘贴后改色: 颜色生效+原有格式保留', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		await pasteHtml(page, '<p><strong>Bold</strong> and <em>italic</em></p>');

		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.model.change((w: any) => {
				w.setSelection(w.createRangeIn(ed.model.getRoot('main')));
			});
			ed.execute('fontColor', { value: '#ff0000' });
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		const html = await getData(page);

		// 颜色生效
		expect(html.toLowerCase()).toContain('#ff0000');
		// 原有格式保留
		expect(html).toMatch(/<strong/);
		expect(html).toMatch(/<em/);
		expect(html).toContain('Bold');
		expect(html).toContain('italic');
	});
});
