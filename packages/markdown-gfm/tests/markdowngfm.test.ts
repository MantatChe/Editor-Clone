// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Admonition } from '@editor-clone/admonition';
import { BoldEditing, CodeEditing, ItalicEditing, StrikethroughEditing } from '@editor-clone/basic-styles';
import { assertPasteMarkdownConfigCompatible } from '@editor-clone/clipboard';
import { CodeBlock } from '@editor-clone/code-block';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { List } from '@editor-clone/list';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { TodoList } from '@editor-clone/todo-list';
import { DetailsEditing } from '../../details/src/index.js';
import { Footnote } from '../../footnote/src/index.js';
import { MarkdownDataProcessor, MarkdownGfm, MarkdownToHtml, htmlToMarkdown, parseMarkdownToHtml } from '../src/index.js';

const FIXTURE_ROOT = resolve(import.meta.dirname, '../../../tests/fixtures/markdown-io');

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, BoldEditing, MarkdownGfm],
	): Promise<TestEditor> {
		const editor = new TestEditor({
			markdownIo: { enabled: true },
			...config,
		});
		await editor._bootstrap(plugins);
		return editor;
	}
}

function readFixture(caseName: string, fileName: string): string {
	return readFileSync(resolve(FIXTURE_ROOT, caseName, fileName), 'utf8').trimEnd();
}

describe('parseMarkdownToHtml', () => {
	it('parses inline bold to semantic HTML', () => {
		const html = parseMarkdownToHtml('**bold** text');
		expect(html).toContain('<strong>bold</strong>');
	});

	it('row 16808 / slate#724: requires a space after # before parsing a heading', () => {
		expect(parseMarkdownToHtml('#my-hash-tag')).toBe('<p>#my-hash-tag</p>');
		expect(parseMarkdownToHtml('# my-heading')).toBe('<h1>my-heading</h1>');
	});

	it('row 15030 / reference-editor#17395: exports MarkdownToHtml as a public converter wrapper', async () => {
		const rootExport = new MarkdownToHtml();
		const deepModule = await import('../src/markdown2html/markdown2html.js');
		const DeepMarkdownToHtml = deepModule.MarkdownToHtml;
		const deepExport = new DeepMarkdownToHtml();

		expect(rootExport.parse('**bold** text')).toContain('<strong>bold</strong>');
		expect(rootExport.toHtml('[site](/docs)')).toContain('<a href="/docs">site</a>');
		expect(deepExport.convert('`code`')).toContain('<code>code</code>');
	});

	it('parses formula Markdown to semantic math HTML', () => {
		expect(parseMarkdownToHtml('Area $\\pi r^2$')).toContain(
			'<span data-editor-clone-math="inline" data-editor-clone-math-source="\\pi r^2">\\pi r^2</span>',
		);
		expect(parseMarkdownToHtml('$$\n\\int_0^1 x dx\n$$')).toBe(
			'<div data-editor-clone-math="block" data-editor-clone-math-source="\\int_0^1 x dx">\\int_0^1 x dx</div>',
		);
	});

	it('parses fenced admonitions to semantic HTML', () => {
		const html = parseMarkdownToHtml(':::warning Watch out\nBody text.\n:::');
		expect(html).toBe(
			'<aside class="admonition admonition-warning" data-admonition-type="warning"><p class="admonition-title">Watch out</p><p>Body text.</p></aside>',
		);
	});

	it('row 11306 / reference-editor#11550: parses GFM footnote references and definitions to semantic HTML', () => {
		expect(parseMarkdownToHtml('Alpha[^note]\n\n[^note]: Footnote body')).toBe(
			'<p>Alpha<sup class="footnote-ref" data-footnote-id="note">1</sup></p><section class="footnotes" data-editor-clone-footnotes="true"><ol><li data-footnote-id="note"><p>Footnote body</p></li></ol></section>',
		);
	});

	it('row 13162 / reference-editor#14341: parses Markdown inside GFM details blocks', () => {
		expect(
			parseMarkdownToHtml(
				'<details><summary>Collapsible Section Title</summary>\n\n- Here is a bullet point\n- And another one\n</details>',
			),
		).toBe(
			'<details><summary>Collapsible Section Title</summary><ul><li>Here is a bullet point</li><li>And another one</li></ul></details>',
		);
	});

	it('row 14968 / reference-editor#17279: setData-style loose todo markers parse as GFM task list items', () => {
		expect(parseMarkdownToHtml('[] unchecked\n[x] checked\n- [] bulleted')).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled"> unchecked</label></li><li><label><input type="checkbox" disabled="disabled" checked="checked"> checked</label></li><li><label><input type="checkbox" disabled="disabled"> bulleted</label></li></ul>',
		);

		const fenced = parseMarkdownToHtml('```md\n[] code\n```\n\n[] real');
		expect(fenced).toContain('>[] code');
		expect(fenced).toContain('<ul class="todo-list">');
		expect(parseMarkdownToHtml('    [] indented code')).toContain('[] indented code');
		expect(parseMarkdownToHtml('    [] indented code')).not.toContain('todo-list');
	});
});

describe('htmlToMarkdown', () => {
	it('serializes inline bold HTML', () => {
		expect(htmlToMarkdown('<p><strong>bold</strong> text</p>')).toBe('**bold** text');
	});

	it('escapes literal Markdown control characters in text nodes', () => {
		expect(htmlToMarkdown('<p>*test*</p>')).toBe('\\*test\\*');
		expect(htmlToMarkdown('<p>[label](https://example.test)</p>')).toBe('\\[label\\]\\(https://example.test\\)');
	});

	it('escapes literal HTML angle brackets in text nodes (#5997 corpus replay)', () => {
		expect(htmlToMarkdown('<p>&lt;h1&gt;Test&lt;/h1&gt;</p>')).toBe('\\<h1\\>Test\\</h1\\>');
	});

	it('row 12802 / reference-editor#13757: leaves standalone Markdown punctuation unescaped in text nodes', () => {
		expect(htmlToMarkdown('<p>These get escaped unnecessarily _ &lt; [ ] \\ *</p>')).toBe(
			'These get escaped unnecessarily _ < [ ] \\ *',
		);
	});

	it('places trailing spaces outside bold markers (#19251 corpus replay)', () => {
		expect(htmlToMarkdown('<p><strong>test </strong></p>')).toBe('**test**');
		expect(htmlToMarkdown('<p><strong>test </strong>after</p>')).toBe('**test** after');
	});

	it('serializes strikethrough with GFM double tildes (#11325 corpus replay)', () => {
		expect(htmlToMarkdown('<p><del>deleted</del></p>')).toBe('~~deleted~~');
		expect(htmlToMarkdown('<p><s>deleted </s>after</p>')).toBe('~~deleted~~ after');
	});

	it('serializes semantic math HTML to formula Markdown', () => {
		expect(
			htmlToMarkdown(
				'<p>Area <span data-editor-clone-math="inline" data-editor-clone-math-source="\\pi r^2">πr²</span></p><div data-editor-clone-math="block" data-editor-clone-math-source="\\int_0^1 x dx">∫</div>',
			),
		).toBe('Area $\\pi r^2$\n\n$$\n\\int_0^1 x dx\n$$');
	});

	it('serializes semantic admonitions to fenced Markdown', () => {
		expect(
			htmlToMarkdown(
				'<aside class="admonition admonition-danger" data-admonition-type="danger"><p class="admonition-title">Stop</p><p>Do not pass.</p></aside>',
			),
		).toBe(':::danger Stop\nDo not pass.\n:::');
	});

	it('row 11972 / reference-editor#12485: serializes heading 1 with a single Markdown marker', () => {
		expect(htmlToMarkdown('<h1>The Markdown language</h1>')).toBe('# The Markdown language');
		expect(htmlToMarkdown('<h2>The Markdown language</h2>')).toBe('## The Markdown language');
	});

	it('row 11306 / reference-editor#11550: serializes semantic footnote HTML to GFM footnote syntax', () => {
		expect(
			htmlToMarkdown(
				'<p>Alpha<sup class="footnote-ref" data-footnote-id="note">1</sup></p><section class="footnotes" data-editor-clone-footnotes="true"><ol><li data-footnote-id="note"><p>Footnote body</p></li></ol></section>',
			),
		).toBe('Alpha[^note]\n\n[^note]: Footnote body');
	});

	it('row 8917 / reference-editor#8149 preserves intentionally empty paragraphs as extra Markdown blank lines', () => {
		expect(htmlToMarkdown('<p>Alpha</p><p></p><p></p><p>Omega</p>')).toBe('Alpha\n\n\n\n\n\nOmega');
	});

	it('row 12638 / reference-editor#13453: media embeds serialize to Markdown instead of disappearing', () => {
		const url = 'https://media.example.test/video-1';

		expect(
			htmlToMarkdown(
				`<div class="media-embed" data-editor-clone-media-embed="true" data-url="${url}"></div>`,
			),
		).toBe(url);
		expect(htmlToMarkdown(`<figure class="media"><oembed url="${url}"></oembed></figure>`)).toBe(url);
	});

	it('row 13162 / reference-editor#14341: serializes details blocks with Markdown body content', () => {
		expect(
			htmlToMarkdown(
				'<details><summary>Collapsible Section Title</summary><ul><li>Here is a bullet point</li><li>And another one</li></ul></details>',
			),
		).toBe(
			'<details><summary>Collapsible Section Title</summary>\n\n- Here is a bullet point\n- And another one\n</details>',
		);
	});
});

describe('MarkdownDataProcessor', () => {
	it('round-trips inline bold through view conversion', () => {
		const processor = new MarkdownDataProcessor();
		const view = processor.toView('**bold** text');
		expect(processor.toData(view)).toBe('**bold** text');
	});
});

describe('MarkdownGfmEditing integration', () => {
	it('round-trips mixed-inline fixture', async () => {
		const editor = await TestEditor.create();
		editor.setData(readFixture('mixed-inline', 'input.md'));
		expect(editor.getData()).toBe(readFixture('mixed-inline', 'expected-output.md'));
		await editor.destroy();
	});

	it('round-trips GFM task lists when TodoList is loaded', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TodoList, MarkdownGfm]);
		editor.setData(readFixture('gfm-tasks', 'input.md'));
		expect(editor.getData()).toBe(readFixture('gfm-tasks', 'expected-output.md'));
		await editor.destroy();
	});

	it('row 14968 / reference-editor#17279: Markdown mode setData normalizes typed todo syntax consistently', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TodoList, MarkdownGfm]);

		editor.setData('[] unchecked\n[x] checked\n- [] bulleted');

		expect(editor.getData()).toBe('- [ ] unchecked\n- [x] checked\n- [ ] bulleted');
		await editor.destroy();
	});

	it('row 13149 / reference-editor#14325: blank lines between Markdown bullets keep one list', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, MarkdownGfm]);
		editor.setData('- one\n- two\n\n- three');

		expect(editor.getData()).toBe('- one\n- two\n- three');
		await editor.destroy();
	});

	it('round-trips fenced code when CodeBlock is loaded', async () => {
		const editor = await TestEditor.create({}, [Paragraph, CodeBlock, MarkdownGfm]);
		editor.setData(readFixture('fenced-code', 'input.md'));
		expect(editor.getData()).toBe(readFixture('fenced-code', 'expected-output.md'));
		await editor.destroy();
	});

	it('row 11732 / reference-editor#12132: does not double-escape arrows in fenced code blocks', async () => {
		const editor = await TestEditor.create({}, [Paragraph, CodeBlock, MarkdownGfm]);
		const source = '```javascript\nwindow.addEventListener(() => {\n  console.log(this.list);\n});\n```';

		editor.setData(source);
		const firstSave = editor.getData();
		editor.setData(firstSave);

		expect(editor.getData()).toBe(source);
		expect(editor.getData()).toContain('() => {');
		expect(editor.getData()).not.toContain('&gt;');
		await editor.destroy();
	});

	it('row 12532 / reference-editor#13276: fenced `js` code blocks stay JavaScript, not CSS', async () => {
		const editor = await TestEditor.create({}, [Paragraph, CodeBlock, MarkdownGfm]);
		const source = '```js\nconst value = 1;\n```';

		editor.setData(source);

		const block = editor.model.getRoot('main')!.getChild(0) as import('@editor-clone/engine').model.Element;
		expect(block.getAttribute('language')).toBe('js');
		expect(editor.getData()).toBe(source);
		expect(editor.getData()).not.toContain('```css');
		await editor.destroy();
	});

	it('round-trips GFM tables when Table is loaded', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, MarkdownGfm]);
		editor.setData(readFixture('gfm-table', 'input.md'));
		expect(editor.getData()).toBe(readFixture('gfm-table', 'expected-output.md'));
		await editor.destroy();
	});

	it('row 12160 / reference-editor#12733: inserted tables serialize as Markdown tables in Markdown mode', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, MarkdownGfm]);
		editor.setData('');

		editor.execute('insertTable', { rows: 2, columns: 2 });

		const markdown = editor.getData();
		expect(markdown).toContain('|  |  |');
		expect(markdown).toContain('| --- | --- |');
		expect(markdown).not.toContain('<table');
		expect(markdown).not.toContain('<td');
		await editor.destroy();
	});

	it('row 10723 / reference-editor#10744: parses a GFM table even without a blank line before it', async () => {
		const editor = await TestEditor.create({ markdownIo: {} }, [Paragraph, Table, MarkdownGfm]);
		editor.setData('Intro\n| A | B |\n| --- | --- |\n| 1 | 2 |');

		expect(editor.getData()).toBe('Intro\n\n| A | B |\n| --- | --- |\n| 1 | 2 |');
		await editor.destroy();
	});

	it('row 10723 / reference-editor#10744: loading MarkdownGfm enables Markdown data output by default in custom builds', async () => {
		const editor = await TestEditor.create({ markdownIo: {} }, [Paragraph, BoldEditing, MarkdownGfm]);
		editor.setData('**bold** text');

		expect(editor.getData()).toBe('**bold** text');
		await editor.destroy();
	});

	it('round-trips fenced admonitions when Admonition is loaded', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Admonition, MarkdownGfm]);
		editor.setData(':::warning Watch out\nBody text.\n:::');
		expect(editor.getData()).toBe(':::warning Watch out\nBody text.\n:::');
		await editor.destroy();
	});

	it('row 11306 / reference-editor#11550: round-trips GFM footnotes when Footnote is loaded', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Footnote, MarkdownGfm]);
		editor.setData('Alpha[^note]\n\n[^note]: Footnote body');

		expect(editor.getData()).toBe('Alpha[^note]\n\n[^note]: Footnote body');
		await editor.destroy();
	});

	it('row 13162 / reference-editor#14341: round-trips GFM details/summary blocks when Details is loaded', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, DetailsEditing, MarkdownGfm]);
		const source =
			'<details><summary>Collapsible Section Title</summary>\n\n- Here is a bullet point\n- And another one\n</details>';

		editor.setData(source);

		expect(editor.getData()).toBe(source);
		await editor.destroy();
	});

	it('rejects incompatible PasteMarkdown configuration', () => {
		expect(() => assertPasteMarkdownConfigCompatible({ pasteMarkdown: true }, { enabled: true })).toThrow(
			'PasteMarkdown cannot be enabled together with Markdown I/O (P8-S04).',
		);
	});

	it('row 9652 / reference-editor#9177: inline code combined with styles round-trips through Markdown I/O', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			StrikethroughEditing,
			CodeEditing,
			MarkdownGfm,
		]);

		editor.setData('**`hello`**');
		const markdown = editor.getData();
		editor.setData(markdown);

		expect(editor.getData()).toBe(markdown);
		await editor.destroy();
	});
});
