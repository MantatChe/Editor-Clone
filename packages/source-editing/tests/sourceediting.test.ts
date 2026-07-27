// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { BoldEditing } from '../../basic-styles/dist/index.js';
import { FullPageHtml } from '../../full-page-html/src/index.js';
import { GeneralHtmlSupport } from '../../general-html-support/dist/index.js';
import { HtmlComment } from '../../html-comment/src/index.js';
import { HtmlEmbed, wrapHtmlEmbedMarkup } from '../../html-embed/src/index.js';
import { ImageEditing } from '../../image/src/index.js';
import { LinkEditing } from '../../link/src/index.js';
import { MarkdownGfm } from '../../markdown-gfm/dist/index.js';
import { Table } from '../../table/src/index.js';
import { SOURCE_EDITING_COMMAND, SourceEditing, assertSourceEditingConfigCompatible } from '../src/index.js';

const FIXTURE_ROOT = resolve(import.meta.dirname, '../../../tests/fixtures/source-editing');

function readFixture(caseName: string, fileName: string): string {
	return readFileSync(resolve(FIXTURE_ROOT, caseName, fileName), 'utf8').trim();
}

describe('assertSourceEditingConfigCompatible', () => {
	it('rejects incompatible enhanced source editing configuration', () => {
		expect(() => assertSourceEditingConfigCompatible({ enabled: true }, { enabled: true })).toThrow(
			'SourceEditing cannot be enabled together with Enhanced Source Editing (P8-S06).',
		);
	});
});

describe('SourceEditing ClassicEditor integration', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	async function createEditor(initialData: string, extraConfig: Record<string, unknown> = {}): Promise<ClassicEditor> {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			initialData,
			...extraConfig,
		});
		return editor;
	}

	function getTextarea(editorInstance: ClassicEditor): HTMLTextAreaElement {
		const textarea = editorInstance.ui.view.element?.querySelector(
			'textarea[data-editor-clone-source-editing="true"]',
		);
		expect(textarea).toBeTruthy();
		return textarea as HTMLTextAreaElement;
	}

	it('round-trips basic-paragraph fixture through source mode', async () => {
		const editorInstance = await createEditor(readFixture('basic-paragraph', 'input.html'));
		const prior = editorInstance.getData();

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editorInstance).value).toBe(prior);
		expect(editorInstance.ui.view.editableView.element?.hidden).toBe(true);

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(editorInstance.getData()).toBe(prior);
		expect(editorInstance.ui.view.editableView.element?.hidden).toBe(false);
	});

	it('round-trips mixed-inline fixture through source mode', async () => {
		const editorInstance = await createEditor(readFixture('mixed-inline', 'input.html'));
		const prior = editorInstance.getData();

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editorInstance).value).toBe(prior);
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(editorInstance.getData()).toBe(prior);
	});

	it('row 13611 / reference-editor#15013: source editing toolbar button opens a source textarea', async () => {
		const editorInstance = await createEditor('<p>Source visible</p>');
		const button = editorInstance.ui.componentFactory.create(SOURCE_EDITING_COMMAND);
		button.render();
		document.body.appendChild(button.element!);

		button.element!.click();

		expect(getTextarea(editorInstance).value).toBe('<p>Source visible</p>');
		expect(editorInstance.ui.view.editableView.element?.hidden).toBe(true);
		button.destroy();
	});

	it('row 28052 / tinymce#5830: source mode honors a collapsed text cursor from the main editor', async () => {
		const editorInstance = await createEditor('<p>Hello world</p>');
		const paragraph = editorInstance.model.getRoot('main')!.getChild(0) as model.Element;
		editorInstance.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 5));
		});
		editorInstance.ui.view.editableView.element?.focus();

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);

		expect(textarea.value).toBe('<p>Hello world</p>');
		expect(textarea.selectionStart).toBe('<p>Hello'.length);
		expect(textarea.selectionEnd).toBe('<p>Hello'.length);
	});

	it('row 13554 / reference-editor#14930: sourceEditing.startupMode opens the editor in source mode', async () => {
		const editorInstance = await createEditor('<p>Startup</p>', {
			sourceEditing: { startupMode: 'source' },
		});

		const command = editorInstance.commands.get(SOURCE_EDITING_COMMAND);
		expect(command?.value).toBe(true);
		expect(getTextarea(editorInstance).value).toBe('<p>Startup</p>');
		expect(editorInstance.ui.view.editableView.element?.hidden).toBe(true);
	});

	it('row 15183 / reference-editor#17738: source mode cannot be switched on via API when the feature is disabled', async () => {
		const editorInstance = await createEditor('<p>Disabled source</p>', {
			sourceEditing: { enabled: false },
		});
		const command = editorInstance.commands.get(SOURCE_EDITING_COMMAND);

		expect(command?.isEnabled).toBe(false);
		editorInstance.execute(SOURCE_EDITING_COMMAND);

		expect(command?.value).toBe(false);
		expect(
			editorInstance.ui.view.element?.querySelector('textarea[data-editor-clone-source-editing="true"]'),
		).toBeNull();
		expect(editorInstance.ui.view.editableView.element?.hidden).toBe(false);
	});

	it('row 14220 / reference-editor#15957: editor.setData() refreshes the visible textarea while source mode is active', async () => {
		const editorInstance = await createEditor('<p>Before</p>');

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		editorInstance.setData('<p>Data in Source mode</p>');

		expect(editorInstance.getData()).toBe('<p>Data in Source mode</p>');
		expect(getTextarea(editorInstance).value).toBe('<p>Data in Source mode</p>');
	});

	it('row 14950 / reference-editor#17249: source editing preserves documents that contain only HTML comments', async () => {
		const editorInstance = await createEditor('<!-- First --><!-- Second -->', {
			plugins: [Paragraph, HtmlComment, SourceEditing],
		});

		expect(editorInstance.getData()).toBe('<!-- First --><!-- Second -->');
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editorInstance).value).toBe('<!-- First --><!-- Second -->');
		editorInstance.execute(SOURCE_EDITING_COMMAND);

		expect(editorInstance.getData()).toBe('<!-- First --><!-- Second -->');
	});

	it('row 14989 / reference-editor#17311: source editing with full-page HTML preserves body comments', async () => {
		const input =
			'<!DOCTYPE html><html lang="en"><head><title>Commented</title></head><body><!-- body note --><p>Body</p></body></html>';
		const editorInstance = await createEditor(input, {
			plugins: [Paragraph, FullPageHtml, HtmlComment, SourceEditing],
			fullPageHtml: { enabled: true },
		});

		expect(editorInstance.getData()).toContain('<!-- body note -->');
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editorInstance).value).toContain('<!-- body note -->');
		expect(getTextarea(editorInstance).value).toContain('<body>');
		editorInstance.execute(SOURCE_EDITING_COMMAND);

		const output = editorInstance.getData();
		expect(output).toContain('<title>Commented</title>');
		expect(output).toContain('<!-- body note -->');
		expect(output).toContain('<p>Body</p>');
	});

	it('row 15058 / reference-editor#17455: source mode treats "$>" as text, not as a body-close fragment', async () => {
		const input =
			'<!DOCTYPE html><html><head><title>Symbols</title><style>#activate a{color:#fff}</style></head>' +
			'<body><p>Keep $&gt; as text</p></body></html>';
		const editorInstance = await createEditor(input, {
			plugins: [Paragraph, FullPageHtml, GeneralHtmlSupport, SourceEditing],
			fullPageHtml: { enabled: true },
			generalHtmlSupport: {
				allow: [{ name: /^(style|p)$/u, attributes: true, classes: true, styles: true }],
			},
		});

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editorInstance).value).toContain('$&gt;');
		expect(getTextarea(editorInstance).value).not.toContain('</body>gt;');
		editorInstance.execute(SOURCE_EDITING_COMMAND);

		const output = editorInstance.getData();
		expect(output).toContain('$&gt;');
		expect(output).not.toContain('</body>gt;');
	});

	it('row 14260 / reference-editor#16033: source editing preserves apostrophes in image src attributes', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, ImageEditing, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			initialData: `<figure class="image"><img src="/legacy/bob's-photo.png" alt="legacy"></figure>`,
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editor).value).toContain(`src="/legacy/bob's-photo.png"`);
		expect(getTextarea(editor).value).not.toContain('&apos;');
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toContain(`src="/legacy/bob's-photo.png"`);
		expect(editor.getData()).not.toContain('&apos;');
	});

	it('row 14300 / reference-editor#16128: source editing with GHS preserves an explicitly allowed empty tbody', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, Table, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [
					{ name: 'table', attributes: true, classes: true, styles: true },
					{ name: 'thead', attributes: true, classes: true, styles: true },
					{ name: 'tbody', attributes: true, classes: true, styles: true },
					{ name: 'tr', attributes: true, classes: true, styles: true },
					{ name: 'th', attributes: true, classes: true, styles: true },
				],
			},
			initialData:
				'<table class="table" id="kt_customers_table">' +
				'<thead><tr><th class="min-w-125px" style="width:237.531px;" colspan="1" rowspan="1">STT</th></tr></thead>' +
				'<tbody></tbody>' +
				'</table>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editor);
		expect(textarea.value).toContain('<tbody>');
		expect(textarea.value).toContain('</tbody>');
		editor.execute(SOURCE_EDITING_COMMAND);
		expect(editor.getData()).toContain('<tbody>');
		expect(editor.getData()).toContain('</tbody>');
	});

	it('row 11728 / reference-editor#12127: source editing edits Markdown when Markdown I/O is active', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, BoldEditing, MarkdownGfm, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			markdownIo: { enabled: true },
			initialData: '**bold** text',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editor);
		expect(textarea.value).toBe('**bold** text');
		textarea.value = '**changed** text';
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe('**changed** text');
	});

	it('row 10112 / reference-editor#9857 formats adjacent block source before showing it', async () => {
		const editorInstance = await createEditor('<p>One</p><p>Two</p>');

		editorInstance.execute(SOURCE_EDITING_COMMAND);

		expect(getTextarea(editorInstance).value).toBe('<p>One</p>\n<p>Two</p>');
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(editorInstance.getData()).toBe('<p>One</p><p>Two</p>');
	});

	it('row 14352 / reference-editor#16198: HTML Embed source toggles do not add empty blank lines around raw blocks', async () => {
		const editorInstance = await createEditor(wrapHtmlEmbedMarkup('<p>One</p>'), {
			plugins: [Paragraph, SourceEditing, HtmlEmbed],
			toolbar: { items: ['sourceEditing'] },
		});

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		textarea.value = wrapHtmlEmbedMarkup('<p>One</p><p>Two</p>');
		textarea.dispatchEvent(new Event('input', { bubbles: true }));
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		editorInstance.execute(SOURCE_EDITING_COMMAND);

		const source = getTextarea(editorInstance).value;
		expect(source).toBe(wrapHtmlEmbedMarkup('<p>One</p>\n<p>Two</p>'));
		expect(source).not.toMatch(/\n\s*\n/);
	});

	it('row 10146 / reference-editor#9906 keeps the global focus tracker focused in source mode', async () => {
		const editorInstance = await createEditor('<p>Focus</p>');
		editorInstance.ui.view.editableView.element?.focus();
		expect(editorInstance.ui.focusTracker.isFocused).toBe(true);

		editorInstance.execute(SOURCE_EDITING_COMMAND);

		expect(getTextarea(editorInstance).matches(':focus')).toBe(true);
		expect(editorInstance.ui.focusTracker.isFocused).toBe(true);
	});

	it('row 14850 / reference-editor#17061: source textarea keeps editing view document focus state in sync', async () => {
		const editorInstance = await createEditor('<p>Focus state</p>');
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);

		expect((editorInstance.editing.view as unknown as { isFocused?: boolean }).isFocused).toBe(true);

		const outside = document.createElement('button');
		document.body.appendChild(outside);
		textarea.dispatchEvent(new FocusEvent('blur', { relatedTarget: outside }));

		expect((editorInstance.editing.view as unknown as { isFocused?: boolean }).isFocused).toBe(false);
		outside.remove();
	});

	it('row 10345 / reference-editor#10180 opens long source at the beginning instead of scrolling/caret-jumping to the end', async () => {
		const data = Array.from({ length: 80 }, (_, index) => `<p>Paragraph ${index}</p>`).join('');
		const editorInstance = await createEditor(data);

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);

		expect(textarea.selectionStart).toBe(0);
		expect(textarea.selectionEnd).toBe(0);
		expect(textarea.scrollTop).toBe(0);
	});

	it('row 13863 / reference-editor#15420: long non-breaking source text cannot widen the editor chrome', async () => {
		const longToken = 'x'.repeat(2048);
		const editorInstance = await createEditor(`<p data-token="${longToken}">Metadata</p>`, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			generalHtmlSupport: {
				allow: [{ name: 'p', attributes: true }],
			},
		});

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);

		expect(textarea.value).toContain(longToken);
		expect(textarea.style.width).toBe('100%');
		expect(textarea.style.maxWidth).toBe('100%');
		expect(textarea.style.boxSizing).toBe('border-box');
		expect(textarea.style.overflowWrap).toBe('anywhere');
		expect(textarea.style.whiteSpace).toBe('pre-wrap');
		expect(textarea.getAttribute('data-value')).toBeNull();
	});

	it('row 29834 / tinymce#9932 opens source mode with the selected WYSIWYG word selected in the textarea', async () => {
		const text = '{% if foo is defined %} bar: {{ foo }} target {% endif %}';
		const editorInstance = await createEditor(`<p>${text}</p>`);
		const paragraph = editorInstance.model.getRoot('main')!.getChild(0)!;
		const targetStart = text.indexOf('target');

		editorInstance.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(paragraph, targetStart),
					writer.createPositionAt(paragraph, targetStart + 'target'.length),
				),
			);
		});

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		const sourceStart = textarea.value.indexOf('target');

		expect(sourceStart).toBeGreaterThan(-1);
		expect(textarea.selectionStart).toBe(sourceStart);
		expect(textarea.selectionEnd).toBe(sourceStart + 'target'.length);
	});

	it('reverse row 29363 / tinymce#8778: preserves allowed namespaced custom elements after editing source', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [
					{ name: 'div', attributes: true, classes: true, styles: true },
					{ name: 'rn:answer_section', attributes: true, classes: true, styles: true },
				],
			},
			initialData: '<div><rn:answer_section data-id="a"><div>Answer</div></rn:answer_section></div>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editor);
		textarea.value = '<div><rn:answer_section data-id="b"><div>Changed</div></rn:answer_section></div>';
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe(
			'<div><rn:answer_section data-id="b"><div>Changed</div></rn:answer_section></div>',
		);
	});

	it('row 13632 / reference-editor#15046: adjacent allowed spans stay separate after source mode round-trip', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
			},
			initialData: '<p></p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		getTextarea(editor).value = '<p><span><span>aaaa</span><span>bbbb</span></span></p>';
		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(getTextarea(editor).value).toBe('<p><span><span>aaaa</span><span>bbbb</span></span></p>');
	});

	it('row 14350 / reference-editor#16195: allowed span styles stay on one span after source toggles', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
			},
			initialData: '<p></p>',
		});

		const html =
			'<p><span style="background-color:#4194DC;display:inline-block;font-size:0;height:5px;line-height:15px;margin:0 7.5px 0 0;width:5px;">.</span></p>';
		editor.execute(SOURCE_EDITING_COMMAND);
		getTextarea(editor).value = html;
		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		const source = getTextarea(editor).value;
		expect(source.match(/<span\b/g)).toHaveLength(1);
		expect(source).toMatch(/background-color:\s*#4194DC/i);
		expect(source).toMatch(/display:\s*inline-block/);
		expect(source).toMatch(/font-size:\s*0/);
		expect(source).toMatch(/height:\s*5px/);
		expect(source).toMatch(/line-height:\s*15px/);
		expect(source).toMatch(/width:\s*5px/);
	});

	it('row 13635 / reference-editor#15053: nested allowed spans preserve distinct attributes', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
			},
			initialData: '<p><span class="a"><span id="b">yes</span></span></p>',
		});

		expect(editor.getData()).toBe('<p><span class="a"><span id="b">yes</span></span></p>');
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(getTextarea(editor).value).toBe('<p><span class="a"><span id="b">yes</span></span></p>');
	});

	it('row 13730 / reference-editor#15198: inline tags added inside allowed spans stay nested after source toggles', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [
					{ name: 'span', attributes: true, classes: true, styles: true },
					{ name: 'i', attributes: true, classes: true, styles: true },
				],
			},
			initialData: '<p></p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		getTextarea(editor).value = '<p><span><i>hello</i></span></p>';
		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(getTextarea(editor).value).toBe('<p><span><i>hello</i></span></p>');
	});

	it('row 13858 / reference-editor#15408: a link inserted inside an allowed span remains nested in source output', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, LinkEditing, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [
					{ name: 'span', attributes: true, classes: true, styles: true },
					{ name: 'a', attributes: true, classes: true, styles: true },
				],
			},
			initialData: '<p></p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		getTextarea(editor).value = '<p><span>This is a <a href="">test</a></span></p>';
		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(getTextarea(editor).value).toBe('<p><span>This is a <a href="">test</a></span></p>');
	});

	it('row 10613 / reference-editor#10585 uses a monospace font for the source editing textarea', async () => {
		const editorInstance = await createEditor('<p>Code-like source</p>');

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);

		expect(textarea.style.fontFamily).toMatch(/monospace/i);
	});

	it('row 11008 / reference-editor#11141 uses a stable monospace stack instead of bare browser monospace', async () => {
		const editorInstance = await createEditor('<p>Code-like source</p>');

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);

		expect(textarea.style.getPropertyValue('--ck-font-face-monospace')).toContain('Consolas');
		expect(textarea.style.fontFamily).toContain('var(--ck-font-face-monospace)');
		expect(textarea.style.fontFamily).not.toBe('monospace');
	});

	it('row 10692 / reference-editor#10698 does not crash when source contains an iframe followed by malformed br', async () => {
		const editorInstance = await createEditor('<p>Before</p>');
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		textarea.value = '<iframe src="https://example.com"></iframe><br></br>';

		expect(() => editorInstance.execute(SOURCE_EDITING_COMMAND)).not.toThrow();
		expect(editorInstance.getData()).toBe('<p></p>');
	});

	it('rows 13377/13378 / reference-editor#14660/#14661: source mode preserves explicitly allowed internal CSS', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [
					{ name: 'style' },
					{ name: 'div', attributes: true, classes: true, styles: true },
				],
			},
			initialData: '<p>Before</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editor);
		textarea.value = '<style>.some-class { color: red; }</style><div class="some-class">Styled</div>';
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe(
			'<style>.some-class { color: red; }</style><div class="some-class">Styled</div>',
		);

		editor.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editor).value).toBe(
			'<style>.some-class { color: red; }</style><div class="some-class">Styled</div>',
		);
	});

	it('row 13557 / reference-editor#14933: source editing round-trips allowed template elements without breaking toggles', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [{ name: 'template', attributes: true }],
			},
			initialData: '<p>Before</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editor);
		textarea.value = '<template id="card"><h1>Hi</h1></template><p>After</p>';

		expect(() => editor!.execute(SOURCE_EDITING_COMMAND)).not.toThrow();
		expect(editor.getData()).toBe('<template id="card"><h1>Hi</h1></template><p>After</p>');

		expect(() => editor!.execute(SOURCE_EDITING_COMMAND)).not.toThrow();
		expect(getTextarea(editor).value).toBe('<template id="card"><h1>Hi</h1></template><p>After</p>');
	});

	it('row 11716 / reference-editor#12112: malformed opening tag in source mode does not crash the editor', async () => {
		const editorInstance = await createEditor('<p>Before</p>');
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		textarea.value = '<p';

		expect(() => editorInstance.execute(SOURCE_EDITING_COMMAND)).not.toThrow();
		expect(editorInstance.ui.view.editableView.element?.hidden).toBe(false);
		expect(() => editorInstance.setData('<p>After</p>')).not.toThrow();
		expect(editorInstance.getData()).toBe('<p>After</p>');
	});

	it('row 13392 / reference-editor#14680: spaces around br do not recursively become nbsp in source mode', async () => {
		const { HardBreak } = await import('../../hard-break/src/index.js');
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, HardBreak, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			initialData: '<p>Before</p>',
		});
		const editorInstance = editor;
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		textarea.value = '<p>Hello <br> World</p>';
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const once = editorInstance.getData();

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const twice = editorInstance.getData();

		expect(once).toBe('<p>Hello <br> World</p>');
		expect(twice).toBe(once);
		expect(twice).not.toContain('&nbsp;');
	});

	it('row 13260 / reference-editor#14480: malformed source attributes do not break repeated source toggles', async () => {
		const editorInstance = await createEditor('<p>Before</p>');
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		textarea.value = '<div class="row"><div class="col-4><p>Blank</p><img 7="bad" src="/pixel.png"></div></div>';

		expect(() => editorInstance.execute(SOURCE_EDITING_COMMAND)).not.toThrow();
		expect(editorInstance.ui.view.editableView.element?.hidden).toBe(false);

		expect(() => editorInstance.execute(SOURCE_EDITING_COMMAND)).not.toThrow();
		const nextTextarea = getTextarea(editorInstance);
		nextTextarea.value = '<p>Recovered</p>';
		expect(() => editorInstance.execute(SOURCE_EDITING_COMMAND)).not.toThrow();
		expect(editorInstance.getData()).toBe('<p>Recovered</p>');
	});

	it('row 15501 / reference-editor#18360: single-line pre block keeps following source lines flush', async () => {
		const { CodeBlock } = await import('../../code-block/src/index.js');
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, CodeBlock, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			initialData: '<p>Before</p><pre><code class="language-plaintext">single line</code></pre><p>After</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editor);
		expect(textarea.value).toBe(
			'<p>Before</p>\n<pre><code class="language-plaintext">single line</code></pre>\n<p>After</p>',
		);
		textarea.value = textarea.value.replace('<p>After</p>', '<p>Changed</p>');
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe(
			'<p>Before</p><pre><code class="language-plaintext">single line</code></pre><p>Changed</p>',
		);
	});

	it('row 10872 / reference-editor#10945 preserves code block indentation after editing nearby source', async () => {
		const { CodeBlock } = await import('../../code-block/src/index.js');
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, CodeBlock, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			initialData: '<p>Before</p><pre><code class="language-javascript">function test() {\\n  return 1;\\n}</code></pre>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editor);
		textarea.value = textarea.value.replace('<p>Before</p>', '<p>Changed</p>');
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe(
			'<p>Changed</p><pre><code class="language-javascript">function test() {\\n  return 1;\\n}</code></pre>',
		);
	});

	it('row 13654 / reference-editor#15084: source mode does not inject leading whitespace into code blocks inside list items', async () => {
		const { CodeBlock } = await import('../../code-block/src/index.js');
		const { List } = await import('../../list/src/index.js');
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, List, CodeBlock, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			initialData:
				'<ul><li><p>Good:</p><pre><code class="language-plaintext">first line\\n  second line</code></pre></li></ul>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editor);
		textarea.value = textarea.value.replace('Good:', 'Good!');
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe(
			'<ul><li><p>Good!</p><pre><code class="language-plaintext">first line\\n  second line</code></pre></li></ul>',
		);
		expect(editor.getData()).not.toContain('<code class="language-plaintext">\\n');
		expect(editor.getData()).not.toContain('<code class="language-plaintext"> ');
	});

	it('row 10923 / reference-editor#11008: getData reflects source textarea edits before returning to WYSIWYG', async () => {
		const editorInstance = await createEditor('<p>Before</p>');
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		textarea.value = '<p>Saved from source</p>';

		expect(editorInstance.getData()).toBe('<p>Saved from source</p>');
		expect(getTextarea(editorInstance)).toBe(textarea);
	});

	it('row 14411 / reference-editor#16299: source editing keeps soft hyphens visible as &shy;', async () => {
		const editorInstance = await createEditor('<p>Donau&shy;dampfschiff</p>');

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editorInstance).value).toBe('<p>Donau&shy;dampfschiff</p>');

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(editorInstance.getData()).toBe('<p>Donau&shy;dampfschiff</p>');
	});

	it('row 13354 / reference-editor#14620: source textarea edits emit model change:data while source mode stays active', async () => {
		const editorInstance = await createEditor('<p>Before</p>');
		const seen: string[] = [];
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		editorInstance.model.on('change:data', () => {
			seen.push(editorInstance.getData());
		});

		textarea.value = '<p>Edited in source</p>';
		textarea.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: 'Edited', bubbles: true }));

		expect(seen).toEqual(['<p>Edited in source</p>']);
		expect(getTextarea(editorInstance)).toBe(textarea);
		expect(editorInstance.ui.view.editableView.element?.hidden).toBe(true);
	});

	it("row 12660 / reference-editor#13497: setData('') clears the textarea while source editing is active", async () => {
		const editorInstance = await createEditor('<p>Before</p>');
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		expect(textarea.value).toBe('<p>Before</p>');

		editorInstance.setData('');

		expect(getTextarea(editorInstance)).toBe(textarea);
		expect(textarea.value).toBe('');
		expect(editorInstance.getData()).toBe('');
	});

	it('row 12767 / reference-editor#13700: undo and redo operate on source textarea edits while source mode is active', async () => {
		const editorInstance = await createEditor('<p>Before</p>');

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		textarea.value = '<p>After</p>';
		textarea.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: 'After', bubbles: true }));

		expect(editorInstance.execute('undo')).toBe(true);
		expect(textarea.value).toBe('<p>Before</p>');
		expect(editorInstance.execute('undo')).toBe(true);
		expect(textarea.value).toBe('<p>Before</p>');

		expect(editorInstance.execute('redo')).toBe(true);
		expect(textarea.value).toBe('<p>After</p>');

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(editorInstance.getData()).toBe('<p>After</p>');
	});

	it('row 13884 / reference-editor#15449: Ctrl-Z inside source mode undoes textarea edits', async () => {
		const editorInstance = await createEditor('<p>Before</p>');

		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		textarea.value = '<p>After</p>';
		textarea.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: 'After', bubbles: true }));
		textarea.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }),
		);

		expect(textarea.value).toBe('<p>Before</p>');
	});

	it('applies textarea edits when leaving source mode', async () => {
		const editorInstance = await createEditor('<p>Before</p>');
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editorInstance);
		textarea.value = '<p>After</p>';
		editorInstance.execute(SOURCE_EDITING_COMMAND);
		expect(editorInstance.getData()).toBe('<p>After</p>');
	});

	it('row 11990 / reference-editor#12508: preserves explicitly allowed empty span and i elements from source mode', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
			initialData: '<p>Before</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editor);
		textarea.value = '<p>before<span id="message"></span><i class="fa fa-user"></i>after</p>';
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe('<p>before<span id="message"></span><i class="fa fa-user"></i>after</p>');
	});

	it('row 12698 / reference-editor#13556: source mode preserves explicitly allowed iframe and video tags', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [
					{ name: 'iframe', attributes: ['src', 'title', 'allowfullscreen'] },
					{ name: 'video', attributes: ['src', 'controls'] },
				],
			},
			initialData: '<p>Before</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = getTextarea(editor);
		textarea.value =
			'<iframe src="about:blank" title="Demo" allowfullscreen></iframe>' +
			'<video src="/movie.mp4" controls></video>';
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe(
			'<iframe src="about:blank" title="Demo" allowfullscreen=""></iframe>' +
				'<video src="/movie.mp4" controls=""></video>',
		);
	});

	it('rows 12274/12288 / reference-editor#12905/#12926: source editing toolbar label is configurable and can be icon-only', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			sourceEditing: { enabled: true, label: 'Markdown', withText: false },
			initialData: '<p>Before</p>',
		});

		const button = editor.ui.view.toolbar?.element?.querySelector<HTMLButtonElement>('.ck-button');
		expect(button).toBeTruthy();
		expect(button?.getAttribute('aria-label')).toBe('Markdown');
		expect(button?.title).toBe('Markdown');
		expect(button?.textContent).toContain('Markdown');
		expect(button?.classList.contains('ck-button--with-text')).toBe(false);
	});
});
