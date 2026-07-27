// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';
import { Clipboard } from '@editor-clone/clipboard';
import { PasteFromOffice, inlineStylesheets, normalizeGoogleDocsHtml, normalizeOfficeHtml } from '../src/index.js';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, List, Clipboard, PasteFromOffice],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function createHtmlPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('Reference Editor issue corpus PFO priority probes', () => {
	it('row 6130 preserves nested Word list levels while normalizing MSO paragraphs', () => {
		const normalized = normalizeOfficeHtml(`
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">•<span>&nbsp;&nbsp;&nbsp;</span></span>Parent</p>
<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">◦<span>&nbsp;&nbsp;&nbsp;</span></span>Child</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">•<span>&nbsp;&nbsp;&nbsp;</span></span>Sibling</p>`);

		expect(normalized).toBe(
			'<ul><li>Parent<ul style="list-style-type: circle"><li>Child</li></ul></li><li>Sibling</li></ul>',
		);
	});

	it('row 6518 normalizes sparse Word clipboard markup without throwing', () => {
		expect(() =>
			normalizeOfficeHtml(
				'<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><p class="MsoNormal"><span>Word text</span><o:p>&nbsp;</o:p></p><w:sdt></w:sdt></body></html>',
			),
		).not.toThrow();
	});

	it('row 7035 preserves mso-spacerun whitespace as non-collapsing spaces', () => {
		const normalized = normalizeOfficeHtml(
			'<p class="MsoNormal"><span style="mso-spacerun:yes">    </span>after</p>',
		);

		expect(normalized).toBe('<p class="MsoNormal"><span>&nbsp;&nbsp;&nbsp;&nbsp;</span>after</p>');
	});

	it('row 7179 treats mso-list:none as a normal paragraph, not a synthetic list', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const event = createHtmlPasteEvent(
			'<p class="MsoListParagraph" style="mso-list:none"><span>Not a list</span></p>',
		);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<p>Not a list</p>');
		await editor.destroy();
	});

	it('row 7586 preserves ordinary Word font styles while removing Office-only styles', () => {
		const normalized = normalizeOfficeHtml(
			'<p class="MsoNormal"><span style="font-family:Arial;color:#ff0000;font-size:14pt;background:yellow;mso-fareast-font-family:Calibri">Styled</span></p>',
		);

		expect(normalized).toContain('font-family:Arial');
		expect(normalized).toContain('color:#ff0000');
		expect(normalized).toContain('font-size:14pt');
		expect(normalized).toContain('background:yellow');
		expect(normalized).not.toMatch(/mso-fareast-font-family/i);
	});

	it('row 9815 / reference-editor#9421: Word font-family styles survive Office normalization', () => {
		const normalized = normalizeOfficeHtml(
			'<p class="MsoNormal"><span style="font-family:&quot;Times New Roman&quot;,serif">Font family</span></p>',
		);

		expect(normalized).toContain('font-family:&quot;Times New Roman&quot;,serif');
	});

	it('row 13158 / reference-editor#14336: Word mso-bidi-font-family survives as ordinary font-family', () => {
		const normalized = normalizeOfficeHtml(
			'<p class="MsoNormal" style="mso-bidi-font-family:&quot;Times New Roman&quot;,serif;color:#222">Paragraph</p>',
		);

		expect(normalized).toContain('font-family:&quot;Times New Roman&quot;,serif');
		expect(normalized).toContain('color:#222');
		expect(normalized).not.toMatch(/mso-bidi-font-family/i);
	});

	it('row 13158 / reference-editor#14336: Word mso-bidi-font-family does not override explicit font-family', () => {
		const normalized = normalizeOfficeHtml(
			'<p class="MsoNormal" style="font-family:Arial;mso-bidi-font-family:Calibri;color:#222">Paragraph</p>',
		);

		expect(normalized).toContain('font-family:Arial');
		expect(normalized).not.toContain('font-family:Calibri');
		expect(normalized).not.toMatch(/mso-bidi-font-family/i);
	});

	it('row 13209 / reference-editor#14402: inlines simple Office stylesheet rules before stripping style sheets', () => {
		const normalized = normalizeOfficeHtml(
			'<style>p.MsoNormal{font-family:Arial;color:#123;mso-style-name:Normal}.keep{background:yellow}td{width:40px}</style>' +
				'<p class="MsoNormal keep">Styled</p><table><tr><td>Cell</td></tr></table>',
		);

		expect(inlineStylesheets('<style>.keep{color:red}</style><p class="keep">x</p>')).toContain('style="color:red"');
		expect(normalized).toContain('font-family:Arial');
		expect(normalized).toContain('color:#123');
		expect(normalized).toContain('background:yellow');
		expect(normalized).toContain('width:40px');
		expect(normalized).not.toContain('<style');
		expect(normalized).not.toMatch(/mso-style-name/i);
	});

	it('row 13211 / reference-editor#14405: keeps pasted list soft breaks inside the preceding list item', () => {
		const word = normalizeOfficeHtml(
			'<ul><li>Third item</li></ul><p class="MsoListParagraph" style="margin-left:36pt">soft break text</p>',
		);
		const docs = normalizeGoogleDocsHtml(
			'<!--StartFragment--><ul><li>Third item</li></ul><p style="margin-left:36pt">soft break text</p><!--EndFragment-->',
		);

		expect(word).toBe('<ul><li>Third item<br>soft break text</li></ul>');
		expect(docs).toBe('<ul><li>Third item<br>soft break text</li></ul>');
	});

	it('row 9946 / reference-editor#9621: Excel table cell visual styles survive Office normalization', () => {
		const normalized = normalizeOfficeHtml(
			'<html><head><meta name=ProgId content=Excel.Sheet></head><body><table><tr><td style="font-family:Arial;color:#ff0000;background-color:#ffeeaa;font-size:14pt;mso-number-format:\\@">Styled</td></tr></table></body></html>',
		);

		expect(normalized).toContain('font-family:Arial');
		expect(normalized).toContain('color:#ff0000');
		expect(normalized).toContain('background-color:#ffeeaa');
		expect(normalized).toContain('font-size:14pt');
		expect(normalized).not.toMatch(/mso-number-format/i);
	});

	it('row 13285 / reference-editor#14521: Excel colgroup widths survive Office normalization', () => {
		const normalized = normalizeOfficeHtml(
			'<html><head><meta name=ProgId content=Excel.Sheet></head><body>' +
				'<table style="border-collapse:collapse">' +
				'<colgroup><col style="width:48pt"><col width="96" style="width:72pt"><col style="width:120px"></colgroup>' +
				'<tr><td style="width:48pt">A</td><td style="width:72pt">B</td><td style="width:120px">C</td></tr>' +
				'</table></body></html>',
		);

		expect(normalized).toContain('<colgroup>');
		expect(normalized).toContain('style="width:48pt"');
		expect(normalized).toContain('style="width:72pt"');
		expect(normalized).toContain('style="width:120px"');
		expect(normalized).not.toMatch(/mso-/i);
	});

	it('row 13304 / reference-editor#14550: Word table alignment styles survive Office normalization', () => {
		const normalized = normalizeOfficeHtml(
			'<html><body><table style="margin-left:auto;margin-right:auto;text-align:center;mso-padding-alt:0cm"><tr><td>Centered</td></tr></table></body></html>',
		);

		expect(normalized).toContain('margin-left:auto');
		expect(normalized).toContain('margin-right:auto');
		expect(normalized).toContain('text-align:center');
		expect(normalized).not.toMatch(/mso-padding-alt/i);
	});

	it('row 13345 / reference-editor#14609: nested Word table alignment styles survive Office normalization', () => {
		const normalized = normalizeOfficeHtml(
			'<html><body><table style="text-align:left"><tr><td>' +
				'<table style="margin-left:auto;margin-right:auto;text-align:center;mso-padding-alt:0cm"><tr><td>Nested</td></tr></table>' +
				'</td></tr></table></body></html>',
		);

		expect(normalized).toContain('<table style="text-align:left">');
		expect(normalized).toContain('margin-left:auto');
		expect(normalized).toContain('margin-right:auto');
		expect(normalized).toContain('text-align:center');
		expect(normalized).not.toMatch(/mso-padding-alt/i);
	});

	it('row 13347 / reference-editor#14611: Word nested pseudo-list paragraphs become nested semantic lists', () => {
		const normalized = normalizeOfficeHtml(`
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.<span>&nbsp;&nbsp;&nbsp;</span></span>Parent</p>
<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">a.<span>&nbsp;&nbsp;&nbsp;</span></span>Child</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2.<span>&nbsp;&nbsp;&nbsp;</span></span>Sibling</p>`);

		expect(normalized).toBe(
			'<ol><li>Parent<ol style="list-style-type: lower-latin"><li>Child</li></ol></li><li>Sibling</li></ol>',
		);
	});

	it('row 13353 / reference-editor#14619: Word nested list normalization removes paragraph margin-left artifacts', () => {
		const normalized = normalizeOfficeHtml(`
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1;margin-left:.5in"><span style="mso-list:Ignore">•<span>&nbsp;&nbsp;</span></span>Parent</p>
<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1;margin-left:1in"><span style="mso-list:Ignore">◦<span>&nbsp;&nbsp;</span></span>Child</p>`);

		expect(normalized).toBe('<ul><li>Parent<ul style="list-style-type: circle"><li>Child</li></ul></li></ul>');
		expect(normalized).not.toMatch(/margin-left/i);
	});

	it('row 10017 / reference-editor#9722: Word emphasis marks and emphasis styling survive normalization', () => {
		const normalized = normalizeOfficeHtml(
			'<p class="MsoNormal"><span style="text-emphasis:dot;-webkit-text-emphasis:dot">重</span><span>ˈɛksəmpəl</span></p>',
		);

		expect(normalized).toContain('text-emphasis:dot');
		expect(normalized).toContain('-webkit-text-emphasis:dot');
		expect(normalized).toContain('重');
		expect(normalized).toContain('ˈɛksəmpəl');
	});

	it('row 8653 / reference-editor#7812 strips Google Sheets CSS comments before table content', () => {
		const normalized = normalizeGoogleDocsHtml(
			'<!--td {border: 1px solid #ccc;}br {mso-data-placement:same-cell;}--><table><tr><td>A</td></tr></table>',
		);

		expect(normalized).toBe('<table><tbody><tr><td>A</td></tr></tbody></table>');
		expect(normalized).not.toContain('<!--');
		expect(normalized).not.toContain('mso-data-placement');
	});

	it('row 8683 / reference-editor#7853 keeps double-spaced Word numbered-list paragraphs in one list', () => {
		const normalized = normalizeOfficeHtml(`
<p class="MsoNormal">Test</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.<span>&nbsp;&nbsp;</span></span>Point 1</p>
<p class="MsoNormal"></p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2.<span>&nbsp;&nbsp;</span></span>Point 2</p>
<p class="MsoNormal"></p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">3.<span>&nbsp;&nbsp;</span></span>Point 3</p>`);

		expect(normalized).toBe(
			'<p class="MsoNormal">Test</p><ol><li>Point 1</li><li>Point 2</li><li>Point 3</li></ol>',
		);
	});

	it('row 11065 / reference-editor#11210 deduces numbered-list start after an interrupting Word table', () => {
		const normalized = normalizeOfficeHtml(`
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo2"><span style="mso-list:Ignore">1.<span>&nbsp;&nbsp;</span></span>First</p>
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo2"><span style="mso-list:Ignore">2.<span>&nbsp;&nbsp;</span></span>Second</p>
<table><tr><td><p>Break</p></td></tr></table>
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo2"><span style="mso-list:Ignore">3.<span>&nbsp;&nbsp;</span></span>Third</p>
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo2"><span style="mso-list:Ignore">4.<span>&nbsp;&nbsp;</span></span>Fourth</p>`);

		expect(normalized).toContain('<ol><li>First</li><li>Second</li></ol>');
		expect(normalized).toContain('<table>');
		expect(normalized).toContain('<ol start="3"><li>Third</li><li>Fourth</li></ol>');
	});

	it('row 8770 keeps an empty Google Docs list item without throwing', () => {
		const normalized = normalizeGoogleDocsHtml(
			'<!--StartFragment--><b id="docs-internal-guid-a" style="font-weight:normal"><ul><li>Item 1</li><li><span></span></li></ul></b><!--EndFragment-->',
		);

		expect(normalized).toBe('<ul><li>Item 1</li><li></li></ul>');
	});

	it('row 9403 preserves Google Docs ordered-list style metadata in the normalized HTML', () => {
		const normalized = normalizeGoogleDocsHtml(
			'<!--StartFragment--><ol style="list-style-type: lower-roman;"><li>Alpha</li></ol><!--EndFragment-->',
		);

		expect(normalized).toBe('<ol style="list-style-type: lower-roman;"><li>Alpha</li></ol>');
	});

	it('row 8770 normalizes a fake-bold Google Docs list before clipboard block-boundary repair', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const event = createHtmlPasteEvent(
			'<!--StartFragment--><b id="docs-internal-guid-b" style="font-weight:normal"><ul><li>Alpha</li><li>Beta</li></ul></b><!--EndFragment-->',
		);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<ul><li>Alpha</li><li>Beta</li></ul>');
		await editor.destroy();
	});
});
