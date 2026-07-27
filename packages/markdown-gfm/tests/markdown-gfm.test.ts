// Markdown GFM 功能测试
import { describe, it, expect } from 'vitest';
import {
	parseMarkdownToHtml,
	htmlToMarkdown,
	isMarkdownIoEnabled,
	renderMarkdownMath,
} from '@editor-clone/markdown-gfm';

describe('MarkdownGfm: MD -> HTML 转换', () => {

	// === 1. 基本段落 ===
	it('普通文本转为 <p> 标签', () => {
		const html = parseMarkdownToHtml('Hello world');
		expect(html).toContain('<p>');
		expect(html).toContain('Hello world');
	});

	// === 2. 标题 ===
	it('# 转为 <h1>，## 转为 <h2>', () => {
		expect(parseMarkdownToHtml('# Title')).toContain('<h1>');
		expect(parseMarkdownToHtml('## Subtitle')).toContain('<h2>');
		expect(parseMarkdownToHtml('### H3')).toContain('<h3>');
	});

	// === 3. 粗体和斜体 ===
	it('**bold** 转为 <strong>，*italic* 转为 <em>', () => {
		const html = parseMarkdownToHtml('**bold** and *italic*');
		expect(html).toContain('<strong>bold</strong>');
		expect(html).toContain('<em>italic</em>');
	});

	// === 4. 链接 ===
	it('[text](url) 转为 <a> 标签', () => {
		const html = parseMarkdownToHtml('[Google](https://google.com)');
		expect(html).toContain('<a');
		expect(html).toContain('href="https://google.com"');
		expect(html).toContain('Google');
	});

	// === 5. 行内代码 ===
	it('`code` 转为 <code> 标签', () => {
		const html = parseMarkdownToHtml('Use `npm install`');
		expect(html).toContain('<code>npm install</code>');
	});

	// === 6. GFM 表格 ===
	it('GFM 表格转为 <table> 标签', () => {
		const md = '| A | B |\n| --- | --- |\n| 1 | 2 |';
		const html = parseMarkdownToHtml(md);
		expect(html).toContain('<table>');
		expect(html).toContain('<th>');
		expect(html).toContain('<td>');
	});

	// === 7. GFM 删除线 ===
	it('~~text~~ 转为 <del> 标签', () => {
		const html = parseMarkdownToHtml('~~deleted~~');
		expect(html).toContain('<del>deleted</del>');
	});

	// === 8. 任务列表 ===
	it('- [x] / - [ ] 转为任务列表', () => {
		const md = '- [x] Done\n- [ ] Todo';
		const html = parseMarkdownToHtml(md);
		// 应包含 checkbox
		expect(html).toContain('type="checkbox"');
		expect(html).toContain('checked');
	});

	it('row 14797 / reference-editor#16963: extra spaces before a Markdown todo marker keep the todo list intact', () => {
		const html = parseMarkdownToHtml('-  [ ] Todo item\n-   [x] Done item');

		expect(html).toContain('class="todo-list"');
		expect(html).toContain('<label><input type="checkbox" disabled="disabled"> Todo item</label>');
		expect(html).toContain('<label><input type="checkbox" disabled="disabled" checked="checked"> Done item</label>');
	});

	// === 9. 代码块 ===
	it('```code block``` 转为 <pre><code>', () => {
		const md = '```js\nconst x = 1;\n```';
		const html = parseMarkdownToHtml(md);
		expect(html).toContain('<pre>');
		expect(html).toContain('<code');
		expect(html).toContain('const x = 1;');
	});

	// === 10. 引用块 ===
	it('> quote 转为 <blockquote>', () => {
		const html = parseMarkdownToHtml('> This is a quote');
		expect(html).toContain('<blockquote>');
		expect(html).toContain('This is a quote');
	});

	// === 11. 水平线 ===
	it('--- 转为 <hr>', () => {
		const html = parseMarkdownToHtml('---');
		expect(html).toContain('<hr');
	});

	// === 12. 无序列表 ===
	it('- item 转为 <ul><li>', () => {
		const md = '- apple\n- banana';
		const html = parseMarkdownToHtml(md);
		expect(html).toContain('<ul>');
		expect(html).toContain('<li>');
		expect(html).toContain('apple');
	});

	// === 13. 有序列表 ===
	it('1. item 转为 <ol><li>', () => {
		const md = '1. first\n2. second';
		const html = parseMarkdownToHtml(md);
		expect(html).toContain('<ol>');
		expect(html).toContain('<li>');
	});
});

describe('MarkdownGfm: HTML -> MD 转换', () => {

	// === 14. 段落 ===
	it('<p> 转为纯文本', () => {
		const md = htmlToMarkdown('<p>Hello world</p>');
		expect(md).toContain('Hello world');
		expect(md).not.toContain('<p>');
	});

	it('row 14228 / reference-editor#15974: adjacent plain paragraphs serialize with one newline', () => {
		expect(htmlToMarkdown('<p>test</p><p>test</p>')).toBe('test\ntest');
	});

	// === 15. 标题 ===
	it('<h2> 转为 ## 标题', () => {
		const md = htmlToMarkdown('<h2>Title</h2>');
		expect(md).toContain('## Title');
	});

	// === 16. 粗体 ===
	it('<strong> 转为 **bold**', () => {
		const md = htmlToMarkdown('<p><strong>bold</strong></p>');
		expect(md).toContain('**bold**');
	});

	// === 17. 斜体 ===
	it('<em> 转为 *italic*', () => {
		const md = htmlToMarkdown('<p><em>italic</em></p>');
		expect(md).toContain('*italic*');
	});

	// === 18. 链接 ===
	it('<a> 转为 [text](url)', () => {
		const md = htmlToMarkdown('<p><a href="https://example.com">Link</a></p>');
		expect(md).toContain('[Link](https://example.com)');
	});

	// === 19. 行内代码 ===
	it('<code> 转为 `code`', () => {
		const md = htmlToMarkdown('<p><code>npm</code></p>');
		expect(md).toContain('`npm`');
	});

	// === 20. 表格 ===
	it('<table> 转为 Markdown 表格', () => {
		const md = htmlToMarkdown('<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>');
		expect(md).toContain('| A | B |');
		expect(md).toContain('| --- | --- |');
		expect(md).toContain('| 1 | 2 |');
	});

	it('row 14710 / reference-editor#16794: HTML tables with colspan stay HTML instead of being corrupted into GFM', () => {
		const md = htmlToMarkdown(
			'<table><tr><th colspan="2">Wide Header</th></tr><tr><td>r1c1</td><td>r1c2</td></tr><tr><td>r2c1</td><td>r2c2</td></tr></table>',
		);

		expect(md).toContain('<table>');
		expect(md).toContain('colspan="2"');
		expect(md).toContain('Wide Header');
		expect(md).not.toContain('| Wide Header |');
		expect(md).not.toContain('| r1c1 | r1c2 |');
	});

	// === 21. 无序列表 ===
	it('<ul><li> 转为 - item', () => {
		const md = htmlToMarkdown('<ul><li>apple</li><li>banana</li></ul>');
		expect(md).toContain('- apple');
		expect(md).toContain('- banana');
	});

	// === 22. 有序列表 ===
	it('<ol><li> 转为 1. item', () => {
		const md = htmlToMarkdown('<ol><li>first</li><li>second</li></ol>');
		expect(md).toContain('1. first');
		expect(md).toContain('2. second');
	});

	// === 23. 引用块 ===
	it('<blockquote> 转为 > quote', () => {
		const md = htmlToMarkdown('<blockquote><p>A quote</p></blockquote>');
		expect(md).toContain('> A quote');
	});

	// === 24. 水平线 ===
	it('<hr> 转为 ---', () => {
		const md = htmlToMarkdown('<hr>');
		expect(md).toBe('---');
	});

	// === 25. 代码块 ===
	it('<pre><code> 转为围栏代码块', () => {
		const md = htmlToMarkdown('<pre><code class="language-js">const x = 1;</code></pre>');
		expect(md).toContain('```js');
		expect(md).toContain('const x = 1;');
		expect(md).toContain('```');
	});

	// === 26. 空输入 ===
	it('空字符串输入返回空字符串', () => {
		expect(htmlToMarkdown('')).toBe('');
		expect(htmlToMarkdown('   ')).toBe('');
	});
});

describe('MarkdownGfm: 配置', () => {

	// === 27. isMarkdownIoEnabled ===
	it('isMarkdownIoEnabled 正确判断', () => {
		expect(isMarkdownIoEnabled(true)).toBe(true);
		expect(isMarkdownIoEnabled({ enabled: true })).toBe(true);
		expect(isMarkdownIoEnabled(false)).toBe(false);
		expect(isMarkdownIoEnabled(null)).toBe(false);
		expect(isMarkdownIoEnabled(undefined)).toBe(false);
		expect(isMarkdownIoEnabled({ enabled: false })).toBe(false);
		// Row 10723: a custom build that loads MarkdownGfm should enable Markdown I/O
		// unless the user explicitly disables it with `enabled: false`.
		expect(isMarkdownIoEnabled({})).toBe(true);
	});
});

describe('MarkdownGfm: Math 渲染', () => {

	// === 28. 行内公式 ===
	it('renderMarkdownMath 将 $..$ 转为 math span', () => {
		const result = renderMarkdownMath('Solve $x^2 + 1$ for x');
		expect(result).toContain('data-editor-clone-math="inline"');
		expect(result).toContain('x^2 + 1');
	});

	// === 29. 块级公式 ===
	it('renderMarkdownMath 将 $$...$$ 块转为 math div', () => {
		const result = renderMarkdownMath('$$\nE = mc^2\n$$');
		expect(result).toContain('data-editor-clone-math="block"');
		expect(result).toContain('E = mc^2');
	});
});
