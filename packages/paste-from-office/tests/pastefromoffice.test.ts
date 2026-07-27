// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { Editor, Plugin, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';
import { Clipboard } from '@editor-clone/clipboard';
import { Indent } from '../../indent/src/index.js';
import { Image } from '../../image/src/index.js';
import { Link } from '../../link/src/index.js';
import { Table } from '../../table/src/index.js';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { TextPartLanguageEditing } from '../../text-part-language/src/index.js';
import { PasteFromOffice } from '../src/index.js';
import {
	detectOfficeHtml,
	normalizeGoogleDocsHtml,
	normalizeOfficeHtml,
	reconstructMsoLists,
	stripOrphanOfficeCssText,
	stripMsoStyles,
	stripOfficeParagraphPlaceholders,
	stripConditionalComments,
	stripVmlBlocks,
} from '../src/index.js';

const FIXTURE_DIR = resolve(import.meta.dirname, '../../../tests/fixtures/word/lists/mso-list-decimal');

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

class TestEssentials extends Plugin {
	static override readonly pluginName = 'Essentials';
	static override readonly requires = [Clipboard];
}

function readFixture(name: string): string {
	return readFileSync(resolve(FIXTURE_DIR, name), 'utf8').trim();
}

function createHtmlPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('detectOfficeHtml', () => {
	it('detects Word MSO signatures', () => {
		const html = readFixture('input.html');
		expect(detectOfficeHtml(html)).toBe(true);
		expect(detectOfficeHtml('<p>plain</p>')).toBe(false);
	});

	it('row 13247 / reference-editor#14460: detects Safari Excel HTML by xlNN cell classes without Office metadata', () => {
		const safariExcelHtml =
			'<table><tbody><tr>' +
			'<td class="xl71" style="height:15.0pt;width:64pt">Revenue</td>' +
			'<td class="xl72">42</td>' +
			'</tr></tbody></table>';

		expect(detectOfficeHtml(safariExcelHtml)).toBe(true);
	});
});

describe('Office normalizers', () => {
	it('strips conditional comments', () => {
		const html = '<!--[if gte mso 9]><p>drop</p><![endif]--><p>keep</p>';
		expect(stripConditionalComments(html)).toBe('<p>keep</p>');
	});

	it('strips VML namespaced tags', () => {
		const html = '<p>before</p><v:shape></v:shape><p>after</p>';
		expect(stripVmlBlocks(html)).toBe('<p>before</p><p>after</p>');
	});

	it('row 13550 / reference-editor#14925: strips Word namespaced garbage wrappers while preserving content', () => {
		const html = '<p>Before<w:sdt><w:sdtContent><span>Kept</span></w:sdtContent></w:sdt>After</p>';

		expect(stripVmlBlocks(html)).toBe('<p>Before<span>Kept</span>After</p>');
		expect(normalizeOfficeHtml(html)).toBe('<p>Before<span>Kept</span>After</p>');
		expect(normalizeOfficeHtml(html)).not.toMatch(/<\/?w:/i);
	});

	it('strips Office paragraph placeholders and mso-only style declarations', () => {
		expect(stripOfficeParagraphPlaceholders('<p>before<o:p>&nbsp;</o:p>after</p>')).toBe('<p>beforeafter</p>');
		expect(
			stripMsoStyles(
				'<p style="mso-margin-top-alt:auto;color:red;mso-list:l0 level1 lfo1;tab-stops:list 36pt">x</p>',
			),
		).toBe('<p style="color:red">x</p>');
	});

	it('row 18530 / reference-editor#18530: preserves editable content inside o:p elements', () => {
		expect(stripOfficeParagraphPlaceholders('<p>start<o:p>KeepMe</o:p>end</p>')).toBe('<p>startKeepMeend</p>');
		expect(stripOfficeParagraphPlaceholders('<p>before<o:p>Test</o:p>after</p>')).toBe('<p>beforeTestafter</p>');
		expect(stripOfficeParagraphPlaceholders('<p>before<o:p><span>Text</span></o:p>after</p>')).toBe('<p>before<span>Text</span>after</p>');
		expect(
			normalizeOfficeHtml(
				'<p class="MsoNormal"><span>Word text</span><o:p> </o:p></p>',
			),
		).not.toMatch(/<o:p/i);
		expect(normalizeOfficeHtml('<p>before<o:p>Text</o:p>after</p>')).toBe('<p>beforeTextafter</p>');
	});

	it('reconstructs decimal MSO paragraphs into an ordered list', () => {
		const html = `
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
<span style="mso-list:Ignore">1.<span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span>First item
</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
<span style="mso-list:Ignore">2.<span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span>Second item
</p>`;
		expect(reconstructMsoLists(html)).toContain('<ol>');
		expect(reconstructMsoLists(html)).toContain('<li>First item</li>');
		expect(reconstructMsoLists(html)).toContain('<li>Second item</li>');
	});

	it('normalizes the mso-list-decimal fixture to semantic list markup', () => {
		const normalized = normalizeOfficeHtml(readFixture('input.html'));
		expect(normalized).toContain('<ol>');
		expect(normalized).not.toMatch(/mso-list/i);
		expect(normalized).not.toMatch(/MsoListParagraph/i);
		expect(normalized).not.toMatch(/<o:p/i);
	});

	it('row 11886 / reference-editor#12361: strips Word list marker text-indent from real list items', () => {
		const normalized = normalizeOfficeHtml(
			'<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><ul><li style="text-indent:-18pt;margin-left:36pt;color:red">Alpha</li></ul></body></html>',
		);

		expect(normalized).toBe('<ul><li style="margin-left:36pt;color:red">Alpha</li></ul>');
		expect(normalized).not.toContain('text-indent');
	});

	it('row 11895 / reference-editor#12372: preserves Word list marker styles while reconstructing MSO lists', () => {
		const normalized = normalizeOfficeHtml(`
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">a.<span>&nbsp;&nbsp;</span></span>Alpha</p>
<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">i.<span>&nbsp;&nbsp;</span></span>Inner</p>`);

		expect(normalized).toBe(
			'<ol style="list-style-type: lower-latin"><li>Alpha<ol style="list-style-type: lower-roman"><li>Inner</li></ol></li></ol>',
		);
	});

	it('row 12024 / reference-editor#12548: preserves Word title and heading styles as semantic headings', () => {
		const normalized = normalizeOfficeHtml(`
<p class="MsoTitle">Document title</p>
<p class="MsoNormal" style="mso-style-name:&quot;Heading 1&quot;">Heading one</p>
<p class="MsoListParagraph" style="mso-style-name:&quot;Heading 2&quot;;mso-list:l0 level1 lfo1">
	<span style="mso-list:Ignore">1.<span>&nbsp;&nbsp;</span></span>Heading two
</p>`);

		expect(normalized).toBe('<h1>Document title</h1><h1>Heading one</h1><h2>Heading two</h2>');
		expect(normalized).not.toContain('<ol');
		expect(normalized).not.toContain('mso-list');
	});

	it('row 12037 / reference-editor#12562: preserves Word thin and spacerun spaces as visible spacing', () => {
		const normalized = normalizeOfficeHtml('<p>Alpha<span style="mso-spacerun:yes"> \u2009 </span>Beta</p>');

		expect(normalized).toBe('<p>Alpha<span>&nbsp;\u2009&nbsp;</span>Beta</p>');
		expect(normalized).not.toContain('mso-spacerun');
	});

	it('row 11911 / reference-editor#12396: strips Excel Web stylesheet code from body-level paste HTML', () => {
		const normalized = normalizeOfficeHtml(
			'<style>table{mso-displayed-decimal-separator:".";mso-displayed-thousand-separator:","}</style>' +
				'<table><tr><td>1</td><td>2</td></tr></table>',
		);

		expect(normalized).toContain('<table>');
		expect(normalized).toContain('<td>1</td>');
		expect(normalized).not.toContain('<style');
		expect(normalized).not.toContain('mso-displayed-decimal-separator');
	});

	it('row 15297 / reference-editor#17985: strips Excel Online stylesheet text pasted as visible content', () => {
		const html =
			'<html><head><meta name="ProgId" content="Excel.Sheet"></head><body>' +
			'tr{mso-height-source:auto}.xl65{mso-number-format:"General";color:red}' +
			'<table><tbody><tr><td class="xl65">Revenue</td></tr></tbody></table>' +
			'</body></html>';
		const normalized = normalizeOfficeHtml(html);

		expect(stripOrphanOfficeCssText('tr{mso-height-source:auto}<table><tr><td>A</td></tr></table>')).toBe(
			'<table><tbody><tr><td>A</td></tr></tbody></table>',
		);
		expect(normalized).toContain('<table>');
		expect(normalized).toContain('Revenue');
		expect(normalized).not.toMatch(/mso-height-source|mso-number-format|\\.xl65|\\{[^<]*\\}/i);
	});

	it('rows 10182/10330/10365: strips pasted Word HTML comments before Office/list conversion', () => {
		const html = `
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
						<span style="mso-list:Ignore">•<span>&nbsp;&nbsp;</span></span>
						<!-- first Word comment --><!-- second Word comment -->Item
					</p>
				</body>
			</html>`;

		const normalized = normalizeOfficeHtml(html);

		expect(normalized).not.toContain('<!--');
		expect(normalized).toContain('Item');
	});

	it('rows 29906/29891 / tinymce#10172/#10119: converts Wingdings square bullet markers from Office HTML', () => {
		const normalized = normalizeOfficeHtml(`
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
						<span style="mso-list:Ignore;font-family:Wingdings">n<span>&nbsp;&nbsp;</span></span>Square item
					</p>
				</body>
			</html>`);

		expect(normalized).toBe('<ul style="list-style-type: square"><li>Square item</li></ul>');
		expect(normalized).not.toContain('>n');
		expect(normalized).not.toContain('Wingdings');
	});

	it('row 15315 / reference-editor#18015: does not merge separate Office list ids into one list', () => {
		const normalized = normalizeOfficeHtml(`
			<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
				<span style="mso-list:Ignore">•<span>&nbsp;&nbsp;</span></span>First list item
			</p>
			<p>&nbsp;</p>
			<p class="MsoListParagraph" style="mso-list:l1 level1 lfo2">
				<span style="mso-list:Ignore">•<span>&nbsp;&nbsp;</span></span>Second separate list item
			</p>`);

		expect(normalized).toBe('<ul><li>First list item</li></ul><ul><li>Second separate list item</li></ul>');
	});

	it('row 15316 / reference-editor#18016: completes Excel cell borders that only provide width and color', () => {
		const normalized = normalizeOfficeHtml(
			'<html><head><meta name="ProgId" content="Excel.Sheet"></head><body>' +
				'<table><tbody><tr><td style="border-color:windowtext;border-width:0.5pt">HELLO</td></tr></tbody></table>' +
				'</body></html>',
		);

		expect(normalized).toContain('border-color:windowtext');
		expect(normalized).toContain('border-width:0.5pt');
		expect(normalized).toContain('border-style:solid');
	});

	it('row 15012 / reference-editor#17370: preserves semantic OneNote ordered lists as ordered lists', () => {
		const normalized = normalizeOfficeHtml(`
			<html>
				<head>
					<meta name="ProgId" content="OneNote.File">
				</head>
				<body>
					<ol style="margin-top:0in" type="1">
						<li style="margin-left:0in">First item</li>
						<li style="margin-left:0in">Second item</li>
					</ol>
				</body>
			</html>`);

		expect(normalized).toBe('<ol><li>First item</li><li>Second item</li></ol>');
		expect(normalized).not.toContain('<ul');
	});

	it('row 13008 / reference-editor#14098: preserves nested bullet levels pasted from Word', () => {
		const normalized = normalizeOfficeHtml(`
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
						<span style="mso-list:Ignore">•<span>&nbsp;&nbsp;</span></span>Outer one
					</p>
					<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1">
						<span style="mso-list:Ignore">◦<span>&nbsp;&nbsp;</span></span>Inner one
					</p>
					<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1">
						<span style="mso-list:Ignore">◦<span>&nbsp;&nbsp;</span></span>Inner two
					</p>
					<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
						<span style="mso-list:Ignore">•<span>&nbsp;&nbsp;</span></span>Outer two
					</p>
				</body>
			</html>`);

		expect(normalized).toBe(
			'<ul><li>Outer one<ul style="list-style-type: circle"><li>Inner one</li><li>Inner two</li></ul></li><li>Outer two</li></ul>',
		);
	});

	it('row 12952 / reference-editor#13998: replaces Word paste-as-image local file references with a safe placeholder', () => {
		const normalized = normalizeOfficeHtml(`
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoNormal">
						Before
						<img width="120" height="40" src="file:///C:/Users/Alice/AppData/Local/Temp/msohtmlclip1/01/clip_image001.png">
						After
					</p>
				</body>
			</html>`);

		expect(normalized).not.toContain('file:///');
		expect(normalized).not.toContain('<img');
		expect(normalized).toContain('Before');
		expect(normalized).toContain('After');
		expect(normalized).toContain('data-editor-local-image-unavailable="true"');
		expect(normalized).toContain('Image cannot be pasted from this local file reference.');
	});

	it('row 15525 / reference-editor#18410: Word equation local image references are replaced before paste', () => {
		const normalized = normalizeOfficeHtml(`
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoNormal">Equation:</p>
					<p class="MsoNormal"><span style="mso-no-proof:yes"><img src="file:///Users/redacted/Library/Group%20Containers/UBF8T346G9.Office/TemporaryItems/msohtmlclip/clip_image002.png" alt="equation"></span></p>
				</body>
			</html>`);

		expect(normalized).not.toContain('file:///');
		expect(normalized).not.toContain('<img');
		expect(normalized).toContain('Equation:');
		expect(normalized).toContain('data-editor-local-image-unavailable="true"');
	});

	it('row 15406 / reference-editor#18180: mixed Word images replace only local file references', () => {
		const normalized = normalizeOfficeHtml(`
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoNormal">
						<img src="file:///C:/Users/Alice/AppData/Local/Temp/msohtmlclip1/01/clip_image001.png" alt="local">
						<img src="https://cdn.example.test/online.png" alt="online">
					</p>
				</body>
			</html>`);

		expect(normalized).not.toContain('file:///');
		expect(normalized).not.toContain('alt="local"');
		expect(normalized).toContain('data-editor-local-image-unavailable="true"');
		expect(normalized).toContain('<img src="https://cdn.example.test/online.png" alt="online">');
	});
});

describe('PasteFromOffice clipboard integration', () => {
	it('row 13960 / reference-editor#15568: PasteFromOffice can load after an Essentials-style plugin that already requires Clipboard', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			TestEssentials,
			PasteFromOffice,
		]);
		const event = createHtmlPasteEvent(readFixture('input.html'));

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<ol><li>First item</li><li>Second item</li></ol>');
		await editor.destroy();
	});

	it('pastes normalized Office list HTML into the editor model', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const event = createHtmlPasteEvent(readFixture('input.html'));

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<ol><li>First item</li><li>Second item</li></ol>');

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(list.name).toBe('list');
		const first = list.getChild(0) as model.Element;
		expect(first.name).toBe('listItem');
		expect(first.getAttribute('listType')).toBe('numbered');

		await editor.destroy();
	});

	it('row 12115 / reference-editor#12672: Word language spans do not introduce italic styling with TextPartLanguage', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			TextPartLanguageEditing,
			PasteFromOffice,
		]);
		const html = `
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoNormal"><span lang="EN-US">test<o:p></o:p></span></p>
				</body>
			</html>`;
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<p><span lang="en-US" dir="ltr">test</span></p>');
		expect(editor.getData()).not.toMatch(/(?:<i\b|<em\b|font-style\\s*:\\s*italic)/i);
		await editor.destroy();
	});

	it('row 12278 / reference-editor#12912: Word links without protocol paste as absolute HTTPS links', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Link,
			PasteFromOffice,
		]);
		const html = `
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoNormal"><a href="oracle.com">oracle.com</a></p>
				</body>
			</html>`;
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe(
			'<p><a href="https://oracle.com" target="_blank" rel="noopener noreferrer">oracle.com</a></p>',
		);
		expect(editor.getData()).not.toContain('href="oracle.com"');
		await editor.destroy();
	});

	it('row 8262 / reference-editor#7275: Word table cell background survives paste-from-office normalization', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Table,
			PasteFromOffice,
		]);
		const html = `
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<table class="MsoTableGrid">
						<tr><td style="background-color:#FFD966;mso-shading:#FFD966"><p class="MsoNormal">Award</p></td></tr>
					</table>
				</body>
			</html>`;
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('background-color:#FFD966');
		expect(editor.getData()).toContain('<table>');
		await editor.destroy();
	});

	it('row 10336 / reference-editor#10163: pastes row-styled table with an empty nbsp cell without crashing', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Table,
			PasteFromOffice,
		]);
		const html = `
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<table class="MsoTableGrid">
						<tr style="background:#D9EAF7"><td>&nbsp;</td><td><p class="MsoNormal">Value</p></td></tr>
					</table>
				</body>
			</html>`;
		const event = createHtmlPasteEvent(html);

		expect(() => editor.editing.view.fire('paste', event)).not.toThrow();
		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('<table>');
		expect(editor.getData()).toContain('Value');
		await editor.destroy();
	});

	it('row 13414 / reference-editor#14716: strips floating Excel table layout so following text stays below', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Table,
			PasteFromOffice,
		]);
		const html =
			'<html><body>' +
			'<table style="float:left;display:inline-table;border-collapse:collapse"><tr><td style="border:1pt solid #000">A</td></tr></table>' +
			'<p>Below</p>' +
			'</body></html>';
		const event = createHtmlPasteEvent(html);

		expect(normalizeOfficeHtml(html)).not.toMatch(/(?:float\s*:|display\s*:\s*inline-table)/i);
		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('<table');
		expect(editor.getData()).toContain('<p>Below</p>');
		expect(editor.getData()).not.toMatch(/(?:float\s*:|display\s*:\s*inline-table)/i);
		await editor.destroy();
	});

	it('row 13424 / reference-editor#14732: preserves Excel cell border styles for selected-cell visibility', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Table,
			PasteFromOffice,
		]);
		const html =
			'<html><body><table><tr>' +
			'<td style="border-top:1pt solid #000;border-right:1pt solid #000;border-bottom:1pt solid #000;border-left:1pt solid #000">A</td>' +
			'<td style="border:1pt solid windowtext">B</td>' +
			'</tr></table></body></html>';
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('border:1pt solid #000');
		expect(editor.getData()).toContain('border:1pt solid #000000');
		expect(editor.getData().match(/border:1pt solid/g)).toHaveLength(2);
		await editor.destroy();
	});

	it('row 15494 / reference-editor#18347: Word RTL table paste preserves left cell borders', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Table,
			PasteFromOffice,
		]);
		const html =
			'<html xmlns:o="urn:schemas-microsoft-com:office:office"><body>' +
			'<table dir="rtl" class="MsoTableGrid"><tr>' +
			'<td style="border-left:1pt solid windowtext;border-right:1pt solid windowtext">يمين</td>' +
			'<td style="border-left:2pt dashed #ff0000;border-right:1pt solid windowtext">يسار</td>' +
			'</tr></table></body></html>';
		const event = createHtmlPasteEvent(html);

		const normalized = normalizeOfficeHtml(html);
		expect(normalized).toContain('border-left:1pt solid windowtext');
		expect(normalized).toContain('border-left:2pt dashed #ff0000');
		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('border-left:1pt solid #000000');
		expect(editor.getData()).toContain('border-left:2pt dashed #ff0000');
		await editor.destroy();
	});

	it('row 14787 / reference-editor#16931: Excel table border discrepancies do not drop per-cell borders', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Table,
			PasteFromOffice,
		]);
		const html =
			'<html xmlns:o="urn:schemas-microsoft-com:office:office">' +
			'<head><meta name=ProgId content=Excel.Sheet></head><body>' +
			'<table style="border-collapse:collapse"><tr>' +
			'<td style="border-top:1pt solid windowtext;border-right:1pt solid windowtext;border-bottom:1pt solid windowtext;border-left:1pt solid windowtext">A</td>' +
			'<td style="border-top:1pt solid #ff0000;border-right:2pt dashed #00ff00;border-bottom:3pt dotted #0000ff;border-left:1pt solid #000000">B</td>' +
			'</tr></table></body></html>';
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('border:1pt solid #000000');
		expect(editor.getData()).toContain('border-top:1pt solid #ff0000');
		expect(editor.getData()).toContain('border-right:2pt dashed #00ff00');
		expect(editor.getData()).toContain('border-bottom:3pt dotted #0000ff');
		await editor.destroy();
	});

	it('row 13550 / reference-editor#14925: Word namespaced garbage is stripped before GHS can preserve it', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				generalHtmlSupport: {
					allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, List, Clipboard, GeneralHtmlSupport, PasteFromOffice],
		);
		const html = `
			<html xmlns:w="urn:schemas-microsoft-com:office:word">
				<body>
					<p class="MsoNormal">Before<w:sdt><w:sdtContent><span>Kept</span></w:sdtContent></w:sdt>After</p>
				</body>
			</html>`;
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('Before');
		expect(editor.getData()).toContain('Kept');
		expect(editor.getData()).toContain('After');
		expect(editor.getData()).not.toMatch(/<\/?w:/i);
		await editor.destroy();
	});

	it('row 10484 / reference-editor#10383: normalizes Word windowtext table border color on paste', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Table,
			PasteFromOffice,
		]);
		const html = `
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<table class="MsoTableGrid">
						<tr><td style="border:1pt solid windowtext"><p class="MsoNormal">Cell</p></td></tr>
					</table>
				</body>
			</html>`;
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('border:1pt solid #000000');
		expect(editor.getData()).not.toContain('windowtext');
		await editor.destroy();
	});

	it('row 11344 / reference-editor#11603: preserves Word paragraph indentation when the indent feature is loaded', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Indent,
			PasteFromOffice,
		]);
		const html = `
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoNormal" style="margin-left:80px;mso-margin-top-alt:auto">Indented from Word</p>
				</body>
			</html>`;
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<p style="margin-left:80px">Indented from Word</p>');
		await editor.destroy();
	});

	it('row 11586 / reference-editor#11921: preserves multiple Word images during paste-from-office normalization', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Image,
			PasteFromOffice,
		]);
		const html = `
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoNormal">Before</p>
					<p class="MsoNormal"><img src="data:image/png;base64,AAAA" alt="first"></p>
					<p class="MsoNormal"><img src="data:image/png;base64,BBBB" alt="second"></p>
					<p class="MsoNormal">After</p>
				</body>
			</html>`;
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('data:image/png;base64,AAAA');
		expect(editor.getData()).toContain('data:image/png;base64,BBBB');
		expect(editor.getData().match(/<img\b/g)).toHaveLength(2);
		await editor.destroy();
	});

	it('row 14694 / reference-editor#16765: Word select-all paste keeps text and embedded images together', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Image,
			PasteFromOffice,
		]);
		const html = `
			<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
				<body>
					<p class="MsoNormal">Intro before image</p>
					<p class="MsoNormal"><img src="data:image/png;base64,SELECTALL" alt="word-selected"></p>
					<p class="MsoNormal">Outro after image</p>
				</body>
			</html>`;
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		const data = editor.getData();
		expect(data).toContain('Intro before image');
		expect(data).toContain('data:image/png;base64,SELECTALL');
		expect(data).toContain('alt="word-selected"');
		expect(data).toContain('Outro after image');
		expect(data.match(/<img\b/g)).toHaveLength(1);
		await editor.destroy();
	});

	it('row 11634 / reference-editor#11993: preserves Word 2016 VML imagedata when paste HTML has no img fallback', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Image,
			PasteFromOffice,
		]);
		const html = `
			<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:v="urn:schemas-microsoft-com:vml">
				<body>
					<p class="MsoNormal">Before</p>
					<!--[if gte vml 1]><v:shape id="Picture_x0020_1"><v:imagedata src="data:image/png;base64,WORD2016" o:title="word-image"/></v:shape><![endif]-->
					<p class="MsoNormal">After</p>
				</body>
			</html>`;
		const event = createHtmlPasteEvent(html);

		expect(normalizeOfficeHtml(html)).toContain('data:image/png;base64,WORD2016');
		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('Before');
		expect(editor.getData()).toContain('data:image/png;base64,WORD2016');
		expect(editor.getData()).toContain('alt="word-image"');
		expect(editor.getData()).toContain('After');
		await editor.destroy();
	});

	it('row 11895 / reference-editor#12372: pastes reconstructed Word list styles into editor data', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const event = createHtmlPasteEvent(`
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
				<body>
					<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">a.<span>&nbsp;&nbsp;</span></span>Alpha</p>
					<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">i.<span>&nbsp;&nbsp;</span></span>Inner</p>
				</body>
			</html>`);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe(
			'<ol style="list-style-type: lower-latin"><li><p>Alpha</p><ol style="list-style-type: lower-roman"><li>Inner</li></ol></li></ol>',
		);
		await editor.destroy();
	});

	it('row 12548 / reference-editor#13301: Google Docs underline plus strikethrough decoration survives paste', async () => {
		const { Underline, Strikethrough } = await import('../../basic-styles/src/index.js');
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Underline,
			Strikethrough,
			PasteFromOffice,
		]);
		const event = createHtmlPasteEvent(`
			<html>
				<body>
					<p><span style="text-decoration-line: underline line-through;">Decorated</span></p>
				</body>
			</html>`);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('<u>Decorated</u>');
		expect(editor.getData()).toContain('<s>');
		expect(editor.getData()).toContain('</s>');
		await editor.destroy();
	});

	it('rows 13026/13032 / reference-editor#14122/#14131: Google Sheets paste strips comments and zero-width table style with GHS', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				generalHtmlSupport: {
					allow: [
						{
							name: /^(table|thead|tbody|td|th|tr|col|colgroup)$/u,
							styles: true,
							attributes: true,
							classes: true,
						},
					],
				},
			},
			[Paragraph, List, Clipboard, Table, GeneralHtmlSupport, PasteFromOffice],
		);
		const html =
			'<html><body>' +
			'<google-sheets-html-origin></google-sheets-html-origin>' +
			'<!--StartFragment--><!-- hidden sheets metadata -->' +
			'<table style="width:0px"><tbody><tr><td style="width:120px">A</td><td>B</td></tr></tbody></table>' +
			'<!--EndFragment-->' +
			'</body></html>';
		const event = createHtmlPasteEvent(html);

		expect(normalizeGoogleDocsHtml(html)).not.toContain('<!--');
		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toContain('<table>');
		expect(editor.getData()).toContain('<td');
		expect(editor.getData()).not.toContain('<!--');
		expect(editor.getData()).not.toContain('width:0px');
		await editor.destroy();
	});

	it('row 13727 / reference-editor#15193: Google Docs table paste preserves table and cell styles', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Table,
			PasteFromOffice,
		]);
		const html =
			'<html><body><b id="docs-internal-guid-table"></b><!--StartFragment-->' +
			'<table style="width:320px;text-align:center"><tbody><tr>' +
			'<td style="width:120px;text-align:right;vertical-align:bottom">Styled</td>' +
			'</tr></tbody></table><!--EndFragment--></body></html>';
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		const data = editor.getData();
		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(data).toContain('<table');
		expect(data).toContain('width:320px');
		expect(data).toContain('text-align:center');
		expect(data).toContain('width:120px');
		expect(data).toContain('text-align:right');
		expect(data).toContain('vertical-align:bottom');
		await editor.destroy();
	});

	it('row 13772 / reference-editor#15268: Excel Online stylesheet text is not inserted before pasted tables', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			List,
			Clipboard,
			Table,
			PasteFromOffice,
		]);
		const html =
			'<html><body>' +
			'<style>table{mso-displayed-decimal-separator:".";mso-displayed-thousand-separator:","}.xl65{font-family:Arial;color:red}</style>' +
			'<table><tbody><tr><td class="xl65">Alpha</td><td>Beta</td></tr></tbody></table>' +
			'</body></html>';
		const event = createHtmlPasteEvent(html);

		editor.editing.view.fire('paste', event);

		const data = editor.getData();
		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(data).toContain('<table>');
		expect(data).toContain('Alpha');
		expect(data).toContain('Beta');
		expect(data).not.toContain('mso-displayed-decimal-separator');
		expect(data).not.toContain('.xl65');
		expect(data).not.toContain('font-family:Arial');
		await editor.destroy();
	});
});
