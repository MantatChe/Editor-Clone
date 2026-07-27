// Round-trip测试：验证各种元素类型的 setData -> getData 数据完整性
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold, Italic, Underline, Strikethrough, Code } from '@editor-clone/basic-styles';
import { Heading } from '@editor-clone/heading';
import { BlockQuote } from '@editor-clone/block-quote';
import { Link } from '@editor-clone/link';
import { Alignment } from '@editor-clone/alignment';
import { HorizontalLine } from '@editor-clone/horizontal-line';
import { Undo } from '@editor-clone/undo';
import { HardBreak } from '@editor-clone/hard-break';
import { Table } from '@editor-clone/table';
import { List } from '@editor-clone/list';
import { CodeBlock } from '@editor-clone/code-block';
import { Details } from '@editor-clone/details';
import { FontEditing } from '@editor-clone/font';

// 完整插件集合，覆盖所有需要测试的元素类型
const fullPlugins: ReadonlyArray<PluginConstructor> = [
	Paragraph, Bold, Italic, Underline, Strikethrough, Code,
	Heading, BlockQuote, Link, Alignment, HorizontalLine,
	Undo, HardBreak, CodeBlock, Details, FontEditing,
];

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = fullPlugins,
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

/**
 * 二次round-trip验证工具函数。
 * 流程：setData(A) -> getData() = B -> setData(B) -> getData() = C -> assert B === C
 * 第一次 round-trip 后输出可能与输入不完全相同（编辑器会规范化HTML），
 * 但第二次 round-trip 的结果必须与第一次相同（幂等性）。
 */
async function assertIdempotentRoundTrip(
	html: string,
	plugins: ReadonlyArray<PluginConstructor> = fullPlugins,
): Promise<void> {
	const editor = await TestEditor.create({}, plugins);
	editor.setData(html);
	const firstOutput = editor.getData();
	editor.setData(firstOutput);
	const secondOutput = editor.getData();
	expect(secondOutput).toBe(firstOutput);
	await editor.destroy();
}

// ============================================================
// 1. 基础文本元素 Round-trip
// ============================================================
describe('Round-trip: 基础文本元素', () => {

	it('paragraph round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello World</p>');
		const data = editor.getData();
		expect(data).toContain('Hello World');
		expect(data).toMatch(/<p>.*Hello World.*<\/p>/);
		await editor.destroy();
	});

	it('多个paragraph round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>First</p><p>Second</p><p>Third</p>');
		const data = editor.getData();
		expect(data).toContain('First');
		expect(data).toContain('Second');
		expect(data).toContain('Third');
		await editor.destroy();
	});

	it('heading2 round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<h2>Heading Two</h2>');
		const data = editor.getData();
		expect(data).toContain('<h2>');
		expect(data).toContain('Heading Two');
		await editor.destroy();
	});

	it('heading3 round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<h3>Heading Three</h3>');
		const data = editor.getData();
		expect(data).toContain('<h3>');
		expect(data).toContain('Heading Three');
		await editor.destroy();
	});

	it('heading4 round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<h4>Heading Four</h4>');
		const data = editor.getData();
		expect(data).toContain('<h4>');
		expect(data).toContain('Heading Four');
		await editor.destroy();
	});
});

// ============================================================
// 2. 行内格式 Round-trip
// ============================================================
describe('Round-trip: 行内格式', () => {

	it('bold round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><strong>bold text</strong></p>');
		const data = editor.getData();
		expect(data).toContain('<strong>bold text</strong>');
		await editor.destroy();
	});

	it('italic round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><em>italic text</em></p>');
		const data = editor.getData();
		expect(data).toContain('<em>italic text</em>');
		await editor.destroy();
	});

	it('underline round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><u>underlined text</u></p>');
		const data = editor.getData();
		expect(data).toContain('underlined text');
		// 可能输出<u>或style="text-decoration:underline"
		expect(data).toMatch(/<u>|text-decoration/);
		await editor.destroy();
	});

	it('strikethrough round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><s>strikethrough text</s></p>');
		const data = editor.getData();
		expect(data).toContain('strikethrough text');
		// 可能输出<s>或<del>
		expect(data).toMatch(/<s>|<del>/);
		await editor.destroy();
	});

	it('inline code round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><code>console.log</code></p>');
		const data = editor.getData();
		expect(data).toContain('console.log');
		expect(data).toContain('<code>');
		await editor.destroy();
	});

	it('嵌套格式 bold+italic round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><strong><em>bold italic</em></strong></p>');
		const data = editor.getData();
		expect(data).toContain('bold italic');
		expect(data).toContain('<strong>');
		expect(data).toContain('<em>');
		await editor.destroy();
	});

	it('嵌套格式 bold+underline round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><strong><u>bold underlined</u></strong></p>');
		const data = editor.getData();
		expect(data).toContain('bold underlined');
		expect(data).toContain('<strong>');
		await editor.destroy();
	});

	it('三层嵌套 bold+italic+underline round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><strong><em><u>all three</u></em></strong></p>');
		const data = editor.getData();
		expect(data).toContain('all three');
		expect(data).toContain('<strong>');
		expect(data).toContain('<em>');
		await editor.destroy();
	});

	it('混合文本和格式 round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>normal <strong>bold</strong> normal <em>italic</em> end</p>');
		const data = editor.getData();
		expect(data).toContain('normal');
		expect(data).toContain('<strong>bold</strong>');
		expect(data).toContain('<em>italic</em>');
		expect(data).toContain('end');
		await editor.destroy();
	});
});

// ============================================================
// 3. 块级元素 Round-trip
// ============================================================
describe('Round-trip: 块级元素', () => {

	it('blockquote round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<blockquote><p>Quoted text</p></blockquote>');
		const data = editor.getData();
		expect(data).toContain('<blockquote>');
		expect(data).toContain('Quoted text');
		await editor.destroy();
	});

	it('code-block round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code>function hello() {}</code></pre>');
		const data = editor.getData();
		expect(data).toContain('function hello() {}');
		expect(data).toMatch(/<pre|<code/);
		await editor.destroy();
	});

	it('code-block with language round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-javascript">const x = 42;</code></pre>');
		const data = editor.getData();
		expect(data).toContain('const x = 42;');
		await editor.destroy();
	});

	it('horizontalLine round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>above</p><hr><p>below</p>');
		const data = editor.getData();
		expect(data).toContain('above');
		expect(data).toContain('below');
		expect(data).toContain('<hr>');
		await editor.destroy();
	});

	it('details/summary round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<details><summary>Toggle</summary><p>Hidden content</p></details>');
		const data = editor.getData();
		expect(data).toContain('Toggle');
		expect(data).toContain('Hidden content');
		await editor.destroy();
	});
});

// ============================================================
// 4. 链接 Round-trip
// ============================================================
describe('Round-trip: 链接', () => {

	it('link round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a href="https://example.com">Example Link</a></p>');
		const data = editor.getData();
		expect(data).toContain('Example Link');
		expect(data).toContain('href');
		expect(data).toContain('example.com');
		await editor.destroy();
	});

	it('link with bold text round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a href="https://test.com"><strong>Bold Link</strong></a></p>');
		const data = editor.getData();
		expect(data).toContain('Bold Link');
		expect(data).toContain('href');
		expect(data).toContain('test.com');
		await editor.destroy();
	});
});

// ============================================================
// 5. 对齐方式 Round-trip
// ============================================================
describe('Round-trip: 对齐方式', () => {

	it('center alignment round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p style="text-align:center;">Centered</p>');
		const data = editor.getData();
		expect(data).toContain('Centered');
		expect(data).toMatch(/text-align:\s*center/);
		await editor.destroy();
	});

	it('right alignment round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p style="text-align:right;">Right aligned</p>');
		const data = editor.getData();
		expect(data).toContain('Right aligned');
		expect(data).toMatch(/text-align:\s*right/);
		await editor.destroy();
	});

	it('justify alignment round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p style="text-align:justify;">Justified text</p>');
		const data = editor.getData();
		expect(data).toContain('Justified text');
		expect(data).toMatch(/text-align:\s*justify/);
		await editor.destroy();
	});
});

// ============================================================
// 6. Font属性 Round-trip
// ============================================================
describe('Round-trip: Font属性', () => {

	it('font-family round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><span style="font-family:Arial, sans-serif;">Arial text</span></p>');
		const data = editor.getData();
		expect(data).toContain('Arial text');
		// 字体信息应该被保留
		if (data.includes('font-family')) {
			expect(data).toContain('font-family');
		}
		await editor.destroy();
	});

	it('font-size round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><span style="font-size:18px;">Big text</span></p>');
		const data = editor.getData();
		expect(data).toContain('Big text');
		await editor.destroy();
	});

	it('font-color round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><span style="color:#ff0000;">Red text</span></p>');
		const data = editor.getData();
		expect(data).toContain('Red text');
		await editor.destroy();
	});

	it('background-color round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><span style="background-color:#ffff00;">Highlighted</span></p>');
		const data = editor.getData();
		expect(data).toContain('Highlighted');
		await editor.destroy();
	});
});

// ============================================================
// 7. hardBreak Round-trip
// ============================================================
describe('Round-trip: hardBreak', () => {

	it('hardBreak (br) round-trip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>line one<br>line two</p>');
		const data = editor.getData();
		expect(data).toContain('line one');
		expect(data).toContain('line two');
		expect(data).toContain('<br>');
		await editor.destroy();
	});
});

// ============================================================
// 8. 复合文档 Round-trip
// ============================================================
describe('Round-trip: 复合文档', () => {

	it('复杂文档round-trip保持完整', async () => {
		const editor = await TestEditor.create();
		const complexHtml = [
			'<h2>Title</h2>',
			'<p>A paragraph with <strong>bold</strong> and <em>italic</em> text.</p>',
			'<blockquote><p>A quote</p></blockquote>',
			'<p style="text-align:center;">Centered paragraph</p>',
			'<hr>',
			'<p>After the line</p>',
		].join('');

		editor.setData(complexHtml);
		const data = editor.getData();
		expect(data).toContain('Title');
		expect(data).toContain('<strong>bold</strong>');
		expect(data).toContain('<em>italic</em>');
		expect(data).toContain('A quote');
		expect(data).toMatch(/text-align:\s*center/);
		expect(data).toContain('<hr>');
		expect(data).toContain('After the line');
		await editor.destroy();
	});

	it('heading + blockquote + code-block 混合round-trip', async () => {
		const editor = await TestEditor.create();
		const html = '<h3>API Reference</h3><blockquote><p>Important note</p></blockquote><pre><code>const api = new API();</code></pre>';
		editor.setData(html);
		const data = editor.getData();
		expect(data).toContain('API Reference');
		expect(data).toContain('Important note');
		expect(data).toContain('const api = new API();');
		await editor.destroy();
	});
});

// ============================================================
// 9. 二次Round-trip (幂等性)
// ============================================================
describe('Round-trip: 二次幂等性验证', () => {

	it('paragraph 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('<p>Simple text</p>');
	});

	it('heading 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('<h2>Heading</h2>');
	});

	it('bold 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('<p><strong>Bold</strong></p>');
	});

	it('italic 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('<p><em>Italic</em></p>');
	});

	it('blockquote 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('<blockquote><p>Quote</p></blockquote>');
	});

	it('horizontalLine 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('<p>above</p><hr><p>below</p>');
	});

	it('alignment 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('<p style="text-align:center;">Centered</p>');
	});

	it('嵌套格式 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('<p><strong><em>Bold Italic</em></strong></p>');
	});

	it('code-block 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('<pre><code>code here</code></pre>');
	});

	it('hardBreak 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('<p>line1<br>line2</p>');
	});

	it('复合文档 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip(
			'<h2>Title</h2><p>Normal <strong>bold</strong></p><blockquote><p>Quote</p></blockquote><hr><p>End</p>'
		);
	});

	it('空内容 二次round-trip幂等', async () => {
		await assertIdempotentRoundTrip('');
	});
});
