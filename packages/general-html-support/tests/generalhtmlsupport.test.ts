// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Details } from '../../details/src/index.js';
import { Heading } from '../../heading/src/index.js';
import { HtmlComment } from '../../html-comment/src/index.js';
import { LinkEditing } from '../../link/src/index.js';
import { Table } from '../../table/src/index.js';
import { Enter } from '../../enter/src/index.js';
import { List } from '../../list/src/index.js';
import {
	GeneralHtmlSupport,
	HTML_CONTENT_ATTRIBUTE,
	HTML_OBJECT_MODEL,
	consumeAllowedAttributes,
	isGhsElementAllowed,
	readGhsConfig,
	sanitizeGhsAllowedHtml,
} from '../src/index.js';

const FIXTURE_ROOT = resolve(import.meta.dirname, '../../../tests/fixtures/ghs');

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, GeneralHtmlSupport],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function readFixture(caseName: string, fileName: string): string {
	return readFileSync(resolve(FIXTURE_ROOT, caseName, fileName), 'utf8').trim();
}

function findViewElement(root: view.ViewElement, predicate: (element: view.ViewElement) => boolean): view.ViewElement | null {
	if (predicate(root)) return root;
	for (const child of root.getChildren()) {
		if (child instanceof view.ViewElement) {
			const found = findViewElement(child, predicate);
			if (found) return found;
		}
	}
	return null;
}

describe('readGhsConfig', () => {
	it('defaults to deny-all when config is missing', () => {
		expect(readGhsConfig(undefined).allow).toEqual([]);
		expect(isGhsElementAllowed('section', readGhsConfig(undefined))).toBe(false);
	});

	it('row 10778 / reference-editor#10827: exposes a public helper for consuming allowed attributes', () => {
		const element = document.createElement('section');
		element.setAttribute('class', 'note danger');
		element.setAttribute('data-note', '1');
		element.setAttribute('onclick', 'alert(1)');
		element.setAttribute('style', 'color:red;position:fixed');

		consumeAllowedAttributes(element, {
			name: 'section',
			attributes: ['data-note'],
			classes: ['note'],
			styles: { color: true },
		});

		expect(element.outerHTML).toBe('<section class="note" data-note="1" style="color: red"></section>');
	});
});

describe('GeneralHtmlSupportEditing integration', () => {
	it('preserves allowed unknown block HTML across setData/getData', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'section', classes: ['note'] }],
			},
		});

		editor.setData(readFixture('unknown-block', 'input.html'));
		expect(editor.getData()).toBe(readFixture('unknown-block', 'expected-output.html'));
		await editor.destroy();
	});

	it('row 14560 / reference-editor#16549: allowed Bootstrap dropdown HTML is preserved without wrapping the button in a paragraph', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true }],
			},
		});
		const dropdownHtml =
			'<div class="dropdown">' +
			'<button class="btn btn-secondary dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false">Dropdown button</button>' +
			'<ul class="dropdown-menu"><li><a class="dropdown-item" href="#">Action</a></li></ul>' +
			'</div>';

		editor.setData(dropdownHtml);

		const data = editor.getData();
		expect(data).toContain('<div class="dropdown">');
		expect(data).toContain('<button class="btn btn-secondary dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false">Dropdown button</button>');
		expect(data).toContain('<ul class="dropdown-menu">');
		expect(data).not.toContain('<p><button');
		expect(data).not.toContain('<p>\n');
		await editor.destroy();
	});

	it('row 14792 / reference-editor#16947: hgroup and summary can preserve heading children', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'hgroup', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Heading, Details, GeneralHtmlSupport],
		);

		editor.setData(
			'<hgroup><h1>Main title</h1><h2>Subtitle</h2></hgroup>' +
				'<details><summary><h2>Expandable heading</h2></summary><p>Body</p></details>',
		);

		const data = editor.getData();
		expect(data).toContain('<hgroup><h1>Main title</h1><h2>Subtitle</h2></hgroup>');
		expect(data).toContain('<summary><h2>Expandable heading</h2></summary>');
		expect(data).toContain('<p>Body</p>');
		await editor.destroy();
	});

	it('row 11935 / reference-editor#12430: preserved GHS objects are not exposed as schema blocks', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'section', attributes: true, classes: true, styles: true }],
			},
		});

		expect(editor.model.schema.isBlock(HTML_OBJECT_MODEL)).toBe(false);
		expect(editor.model.schema.isObject(HTML_OBJECT_MODEL)).toBe(true);
		editor.setData('<section><p>Inside</p></section>');
		expect(editor.getData()).toBe('<section><p>Inside</p></section>');
		await editor.destroy();
	});

	it('row 14370 / reference-editor#16227: allowed nested GHS lists round-trip without list attribute cleanup', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [
						{ name: 'ul', classes: true },
						{ name: 'ol', classes: true },
					],
				},
			},
			[Paragraph, List, GeneralHtmlSupport],
		);

		editor.setData('<ul class="myUl"><li>A<ol class="myOl"><li>B</li></ol></li></ul>');
		expect(editor.getData()).toBe('<ul class="myUl"><li>A<ol class="myOl"><li>B</li></ol></li></ul>');
		const preserved = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(preserved.name).toBe(HTML_OBJECT_MODEL);
		expect(preserved.getAttribute(HTML_CONTENT_ATTRIBUTE)).toBe(
			'<ul class="myUl"><li>A<ol class="myOl"><li>B</li></ol></li></ul>',
		);
		await editor.destroy();
	});

	it('row 12237 / reference-editor#12838: explicitly allowed style elements render and round-trip as inert raw HTML', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'style' }],
			},
		});

		editor.setData('<style>p { color: red; } @import "bad.css";</style><p>Text</p>');

		const style = findViewElement(editor.editing.view.getRoot('main')!, element => element.name === 'style');
		expect(style?.getAttribute('data-editor-clone-ghs')).toBe('true');
		expect(style?.getAttribute('contenteditable')).toBe('false');
		expect(editor.getData()).toBe('<style>p { color: red; } </style><p>Text</p>');
		await editor.destroy();
	});

	it('rows 13377/13378 / reference-editor#14660/#14661: explicitly allowed internal CSS survives with styled content', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'style' },
					{ name: 'div', attributes: true, classes: true, styles: true },
				],
			},
		});

		editor.setData('<style>.some-class { color: red; }</style><div class="some-class">Text</div>');

		expect(editor.getData()).toBe('<style>.some-class { color: red; }</style><div class="some-class">Text</div>');
		await editor.destroy();
	});

	it('row 12248 / reference-editor#12854: allowed custom elements render in the editing view', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'internal-note', attributes: true }],
			},
		});

		editor.setData('<internal-note data-id="1"><p>Foo</p></internal-note>');

		const customElement = findViewElement(
			editor.editing.view.getRoot('main')!,
			element => element.name === 'internal-note',
		);
		expect(customElement?.getAttribute('data-editor-clone-ghs')).toBe('true');
		expect(customElement?.getAttribute('contenteditable')).toBe('false');
		expect(editor.getData()).toBe('<internal-note data-id="1"><p>Foo</p></internal-note>');
		await editor.destroy();
	});

	it('row 13350 / reference-editor#14615: GHS does not duplicate anchors handled by the link feature', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'a', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, LinkEditing, GeneralHtmlSupport],
		);

		editor.setData('<p><a href="/docs" class="btn" data-id="cta">CTA</a></p>');

		const data = editor.getData();
		expect(data.match(/<a /g)).toHaveLength(1);
		expect(data).toContain('href="/docs"');
		expect(data).toContain('CTA</a>');
		await editor.destroy();
	});

	it('row 13763 / reference-editor#15254: direct model class/style attributes on allowed blocks downcast to HTML', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
		});
		editor.setData('<p>Hello from Reference Editor&nbsp;5!</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.insertText(' added text', paragraph, paragraph.maxOffset);
			writer.setAttribute('class', 'test', paragraph);
			writer.setAttribute('style', 'background-color:Tomato;', paragraph);
		});

		const data = editor.getData();
		expect(paragraph.getAttribute('class')).toBe('test');
		expect(paragraph.getAttribute('style')).toBe('background-color:Tomato;');
		expect(data).toContain('class="test"');
		expect(data).toMatch(/style="[^"]*background-color:\s*tomato/i);
		expect(data).toContain('Hello from Reference Editor&nbsp;5! added text');
		await editor.destroy();
	});

	it('reverse row 29363 / tinymce#8778: nested namespaced custom elements survive source/data round-trip', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'div', attributes: true, classes: true, styles: true },
					{ name: 'rn:answer_section', attributes: true, classes: true, styles: true },
				],
			},
		});

		editor.setData('<div><rn:answer_section data-id="a"><div>Answer</div></rn:answer_section></div>');

		expect(editor.getData()).toBe(
			'<div><rn:answer_section data-id="a"><div>Answer</div></rn:answer_section></div>',
		);
		await editor.destroy();
	});

	it('reverse row 29231 / tinymce#8394: insertHtml inserts preserved block HTML outside the current paragraph', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'div', attributes: true, classes: true, styles: true }],
			},
		});
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.data.insertHtml(
			'<div id="uuid" style="background-color: rgba(228, 92, 43, 0.82); display: inline-block;">Inserted</div>',
		);

		expect(editor.getData()).toBe(
			'<p>Before</p><div id="uuid" style="background-color: rgba(228, 92, 43, 0.82); display: inline-block">Inserted</div>',
		);
		expect(editor.getData()).not.toContain('<p></p>');
		await editor.destroy();
	});

	it('row 12315 / reference-editor#12973: GHS preserves explicitly allowed styled horizontal rules', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'hr', styles: true }],
			},
		});

		editor.setData('<hr style="height:5px;background:teal;margin:20px 0;box-shadow:0 0 4px 2px #ccc;">');

		const horizontalRule = findViewElement(editor.editing.view.getRoot('main')!, element => element.name === 'hr');
		expect(horizontalRule?.getAttribute('data-editor-clone-ghs')).toBe('true');
		expect(horizontalRule?.getAttribute('contenteditable')).toBe('false');
		expect(editor.getData()).toContain(
			'<hr style="height: 5px; background: teal; margin: 20px 0; box-shadow: 0 0 4px 2px #ccc">',
		);
		await editor.destroy();
	});

	it('row 12245 / reference-editor#12850: spaces around converted external-data widgets survive GHS conversion', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'external-data', attributes: true }],
			},
		});

		editor.setData('<p>Text <external-data data-id="42">Widget</external-data> suffix</p>');

		expect(editor.getData()).toBe('<p>Text <external-data data-id="42">Widget</external-data> suffix</p>');
		await editor.destroy();
	});

	it('enforces configured attribute/class/style allow-lists for preserved unknown HTML', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{
						name: 'section',
						attributes: ['data-note'],
						classes: ['note'],
						styles: { color: 'red' },
					},
				],
			},
		});

		editor.setData(
			'<section class="note danger" data-note="1" data-drop="2" style="color:red;position:fixed" onclick="alert(1)">Safe</section>',
		);

		expect(editor.getData()).toBe('<section class="note" data-note="1" style="color: red">Safe</section>');
		await editor.destroy();
	});

	it('row 11400 / reference-editor#11685: requires configured classes before preserving a GHS element', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'span', classes: ['allowed'] }],
			},
		});

		editor.setData(
			'<p><span>Plain</span><span class="allowed extra">Kept</span><span class="drop">Drop</span></p>',
		);

		expect(editor.getData()).toBe('<p>Plain<span class="allowed">Kept</span>Drop</p>');
		await editor.destroy();
	});

	it('row 12727 / reference-editor#13614: enabling GHS without config does not preserve plain span elements', async () => {
		const editor = await TestEditor.create();

		editor.setData('<p><span>Foo</span></p>');

		expect(editor.getData()).toBe('<p>Foo</p>');
		await editor.destroy();
	});

	it('row 13306 / reference-editor#14554: configured GHS preserves span attributes while loading data', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<p>test <span id="1" data-type="a" class="kept" style="color:red">content</span> test</p>');

		expect(editor.getData()).toBe(
			'<p>test <span id="1" data-type="a" class="kept" style="color: red">content</span> test</p>',
		);
		await editor.destroy();
	});

	it('row 14298 / reference-editor#16124: GHS preserves repeated spaces inside a white-space preserving span', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<p><span style="white-space: pre-wrap">    Foo    Bar    Baz    </span></p>');

		expect(editor.getData()).toBe(
			'<p><span style="white-space: pre-wrap">    Foo    Bar    Baz    </span></p>',
		);
		await editor.destroy();
	});

	it('row 13667 / reference-editor#15098: GHS can round-trip a span with several custom attributes', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData(
			'<p><span class="location" data-id="42" data-publisher="ACME" data-city="Paris">Paris</span></p>',
		);

		const data = editor.getData();
		expect(data).toContain('<span');
		expect(data).toContain('class="location"');
		expect(data).toContain('data-id="42"');
		expect(data).toContain('data-publisher="ACME"');
		expect(data).toContain('data-city="Paris"');
		expect(data).toContain('>Paris</span>');
		await editor.destroy();
	});

	it('row 13990 / reference-editor#15609: allow-all GHS preserves div wrappers and custom classes around native content', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Heading, GeneralHtmlSupport],
		);

		editor.setData(
			'<div class="answer-container"><h2 class="answer-title">Short Answer</h2><p class="answer-content">Text</p></div>',
		);

		expect(editor.getData()).toBe(
			'<div class="answer-container"><h2 class="answer-title">Short Answer</h2><p class="answer-content">Text</p></div>',
		);
		await editor.destroy();
	});

	it('row 13986 / reference-editor#15604: allow-all GHS preserves configured table classes', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Table, GeneralHtmlSupport],
		);

		editor.setData('<table class="myClass"><tr><td>Cell</td></tr></table>');

		expect(editor.getData()).toContain('class="myClass"');
		expect(editor.getData()).toContain('<td>');
		await editor.destroy();
	});

	it('row 14004 / reference-editor#15636: configured GHS keeps empty spans with data attributes safe', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<p>A<span data-value="test"></span>B</p>');

		expect(editor.getData()).toBe('<p>A<span data-value="test"></span>B</p>');
		await editor.destroy();
	});

	it('row 13063 / reference-editor#14185: GHS preserves explicitly allowed Font Awesome i tags', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'i', classes: true, attributes: true }],
			},
		});

		editor.setData('<p><i class="fa-solid fa-house"></i> Home</p>');

		expect(editor.getData()).toBe('<p><i class="fa-solid fa-house"></i> Home</p>');
		await editor.destroy();
	});

	it('row 14701 / reference-editor#16775: explicitly allowed empty icon tags survive source editing round-trip', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'i', classes: true, attributes: true }],
			},
		});

		editor.setData('<p><i class="fa fa-user" aria-hidden="true"></i></p>');

		expect(editor.getData()).toBe('<p><i class="fa fa-user" aria-hidden="true"></i></p>');
		await editor.destroy();
	});

	it('row 14882 / reference-editor#17115: preserves explicitly allowed div content inside dd elements', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'dl', attributes: true, classes: true, styles: true },
					{ name: 'dt', attributes: true, classes: true, styles: true },
					{ name: 'dd', attributes: true, classes: true, styles: true },
					{ name: 'div', attributes: true, classes: true, styles: true },
					{ name: 'p', attributes: true, classes: true, styles: true },
				],
			},
		});
		const data =
			'<dl><dt><p>Question text</p></dt><dd><p>Answer text starts here</p>' +
			'<div><p>Paragraph inside div</p>div content</div></dd></dl>';

		editor.setData(data);

		expect(editor.getData()).toBe(data);
		expect(editor.getData()).toContain('<dd><p>Answer text starts here</p><div>');
		await editor.destroy();
	});

	it('row 13246 / reference-editor#14458: GHS preserves configured image map and area elements', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'img', attributes: ['src', 'usemap', 'alt'] },
					{ name: 'map', attributes: ['name'] },
					{ name: 'area', attributes: ['shape', 'coords', 'href', 'target', 'alt'] },
				],
			},
		});

		editor.setData(
			'<p><img src="/map.png" usemap="#planet-map" alt="Map"></p>' +
				'<map name="planet-map"><area shape="rect" coords="0,0,82,126" href="/sun" target="_blank" alt="Sun"></map>',
		);

		expect(editor.getData()).toBe(
			'<p><img src="/map.png" usemap="#planet-map" alt="Map"></p>' +
				'<map name="planet-map"><area shape="rect" coords="0,0,82,126" href="/sun" target="_blank" alt="Sun"></map>',
		);
		await editor.destroy();
	});

	it('row 12724 / reference-editor#13610: Google Sheets table HTML does not crash with allow-all GHS', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Table, GeneralHtmlSupport],
		);

		expect(() =>
			editor.setData(
				'<table cellspacing="0" cellpadding="0" dir="ltr" border="1" ' +
					'style="table-layout:fixed;font-size:10pt;font-family:Arial;width:0;border-collapse:collapse">' +
					'<colgroup><col width="100"><col width="100"></colgroup>' +
					'<tbody><tr style="height:21px">' +
					'<td data-sheets-value="{&quot;1&quot;:2,&quot;2&quot;:&quot;Alpha&quot;}" ' +
					'style="border:1px solid #ccc;padding:2px;overflow:hidden">Alpha</td>' +
					'<td data-sheets-value="{&quot;1&quot;:2,&quot;2&quot;:&quot;Beta&quot;}" ' +
					'style="border:1px solid #ccc;padding:2px;overflow:hidden">Beta</td>' +
					'</tr></tbody></table>',
			),
		).not.toThrow();
		expect(editor.getData()).toContain('<table');
		expect(editor.getData()).toContain('Alpha');
		expect(editor.getData()).toContain('Beta');
		await editor.destroy();
	});

	it('strips active content from allowed unknown HTML before it is persisted', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'section', attributes: ['data-note'], classes: ['note'] }],
			},
		});

		editor.setData(
			'<section class="note" data-note="safe" onclick="alert(1)"><p>Safe</p><script>alert(1)</script><a href="javascript:alert(1)">bad</a></section>',
		);

		const data = editor.getData();
		expect(data).toContain('<section class="note" data-note="safe">');
		expect(data).toContain('<p>Safe</p>');
		expect(data).toContain('<a>bad</a>');
		expect(data).not.toContain('<script');
		expect(data).not.toContain('onclick');
		expect(data).not.toContain('javascript:');
		await editor.destroy();
	});

	it('downgrades disallowed unknown elements through native paragraph fallback', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'section' }],
				disallow: [{ name: 'aside' }],
			},
		});

		editor.setData('<aside>Hidden</aside>');
		expect(editor.getData()).toBe('<p>Hidden</p>');
		await editor.destroy();
	});

	it('keeps native paragraph round-trip when GHS is enabled', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'section' }],
			},
		});

		editor.setData('<p>Native</p>');
		expect(editor.getData()).toBe('<p>Native</p>');
		await editor.destroy();
	});

	it('row 10168 / reference-editor#9936: filters content inside allowed media/object-like elements', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'video', attributes: ['controls'] }],
			},
		});

		editor.setData(
			'<video controls><source src="/movie.mp4" type="video/mp4"><track src="/captions.vtt">Fallback</video>',
		);

		expect(editor.getData()).toBe('<video controls="">Fallback</video>');
		await editor.destroy();
	});

	it('row 12698 / reference-editor#13556: preserves explicitly allowed iframe and video data elements', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'iframe', attributes: ['src', 'title', 'allowfullscreen'] },
					{ name: 'video', attributes: ['src', 'controls'] },
				],
			},
		});

		editor.setData(
			'<iframe src="about:blank" title="Demo" allowfullscreen onclick="alert(1)"></iframe>' +
				'<video src="/movie.mp4" controls></video>',
		);

		expect(editor.getData()).toBe(
			'<iframe src="about:blank" title="Demo" allowfullscreen=""></iframe>' +
				'<video src="/movie.mp4" controls=""></video>',
		);
		await editor.destroy();
	});

	it('row 13398 / reference-editor#14690: configured GHS preserves pasted iframe video embed HTML', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'iframe', attributes: ['src', 'title', 'allow', 'allowfullscreen'] }],
			},
		});

		editor.data.insertHtml(
			'<iframe src="about:blank" title="Video" allow="fullscreen" allowfullscreen></iframe>',
		);

		expect(editor.getData()).toBe(
			'<iframe src="about:blank" title="Video" allow="fullscreen" allowfullscreen=""></iframe>',
		);
		await editor.destroy();
	});

	it('row 10414 / reference-editor#10279: allow-all GHS keeps one figure wrapper around oembed content', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData(
			'<figure class="media"><oembed url="https://www.youtube.com/watch?v=ZVv7UMQPEWk"></oembed></figure>',
		);

		expect(editor.getData()).toBe(
			'<figure class="media"><oembed url="https://www.youtube.com/watch?v=ZVv7UMQPEWk"></oembed></figure>',
		);
		await editor.destroy();
	});

	it('row 10696 / reference-editor#10706 preserves allowed empty anchor elements in HTML data', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'a', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<p>before<a id="bookmark" name="bookmark"></a>after</p>');

		expect(editor.getData()).toBe('<p>before<a id="bookmark" name="bookmark"></a>after</p>');
		await editor.destroy();
	});

	it('row 14844 / reference-editor#17050: allowed empty icon anchors keep their structure across round-trip', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, LinkEditing, GeneralHtmlSupport],
		);

		editor.setData(
			`<p>` +
				`<a href="https://www.google.it" target="_blank"><i class="fab fa-whatsapp"></i></a>` +
				`<a class="share-mobile-link" onclick="SocialShare('test')"><i class="fas fa-share-alt"></i></a>` +
				`</p>`,
		);

		const data = editor.getData();
		expect(data).toContain('<a href="https://www.google.it" target="_blank"><i class="fab fa-whatsapp"></i></a>');
		expect(data).toContain('<a class="share-mobile-link"><i class="fas fa-share-alt"></i></a>');
		expect(data).not.toContain('<i class="fas fa-share-alt"><a');
		expect(data).not.toContain('onclick');
		await editor.destroy();
	});

	it('row 11791 / reference-editor#12228: preserves allowed inline anchors that contain only an HTML comment', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, GeneralHtmlSupport, HtmlComment],
		);

		editor.setData('<p>before<a name="test_1"><!--test_1--></a>after</p>');

		expect(editor.getData()).toBe('<p>before<a name="test_1"><!--test_1--></a>after</p>');
		await editor.destroy();
	});

	it('row 11909 / reference-editor#12394: GHS with external-link decorators does not split rel anchors', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
				link: { addTargetToExternalLinks: true },
			},
			[Paragraph, LinkEditing, GeneralHtmlSupport],
		);

		editor.setData('<p><a href="https://google.com" rel="test">Foo</a></p>');

		const data = editor.getData();
		expect(data).toBe('<p><a href="https://google.com" rel="test">Foo</a></p>');
		expect(data.match(/<a\b/g)).toHaveLength(1);
		expect(data).not.toContain('</a><a');
		await editor.destroy();
	});

	it('row 11929 / reference-editor#12421: GHS keeps a deeply nested link inside its original wrappers', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, LinkEditing, GeneralHtmlSupport],
		);

		editor.setData(
			'<p><span class="something"><strong><a href="https://google.com">Text</a></strong></span></p>',
		);

		expect(editor.getData()).toBe(
			'<p><span class="something"><strong><a href="https://google.com">Text</a></strong></span></p>',
		);
		await editor.destroy();
	});

	it('row 12541 / reference-editor#13286: GHS preserves a link that wraps an inline SVG icon', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, LinkEditing, GeneralHtmlSupport],
		);

		editor.setData(
			'<p class="text-align-center">' +
				'<a class="btn text-muted" href="#articles">' +
				'<span class="visually-hidden">View more articles</span>' +
				'<i class="icon icon-chevron-down icon-lg">' +
				'<svg fill="currentColor" role="img" viewBox="0 0 20 20" xmlns:xlink="http://www.w3.org/1999/xlink">' +
				'<use xlink:href="/path/to/svg/sprite.svg#chevron.down"></use>' +
				'</svg>' +
				'</i>' +
				'</a>' +
				'</p>',
		);

		const data = editor.getData();
		expect(data).toContain('<a class="btn text-muted" href="#articles">');
		expect(data).toContain('<svg');
		expect(data.indexOf('<svg')).toBeLessThan(data.indexOf('</a>'));
		expect(data).not.toContain('</a><svg');
		await editor.destroy();
	});

	it('row 12833 / reference-editor#13803: GHS preserves picture/source elements wrapped in a link', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, LinkEditing, GeneralHtmlSupport],
		);

		editor.setData(
			'<p><a href="/promo"><picture><source media="(min-width: 800px)" srcset="/wide.webp">' +
				'<img src="/fallback.png" alt="Fallback"></picture></a></p>',
		);

		const data = editor.getData();
		expect(data).toContain('<a href="/promo">');
		expect(data).toContain('<picture>');
		expect(data).toContain('<source');
		expect(data).toContain('srcset="/wide.webp"');
		expect(data).toContain('<img');
		expect(data.indexOf('<picture>')).toBeGreaterThan(data.indexOf('<a href="/promo">'));
		expect(data.indexOf('<picture>')).toBeLessThan(data.indexOf('</a>'));
		expect(data).not.toContain('</a><picture');
		await editor.destroy();
	});

	it('row 12851 / reference-editor#13841: GHS drops invalid numeric attribute names instead of crashing', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
		});

		expect(() => editor.setData('<p><foo 200="test">test</foo></p>')).not.toThrow();
		expect(editor.getData()).toBe('<p><foo>test</foo></p>');
		await editor.destroy();
	});

	it('row 11933 / reference-editor#12426: table conversion preserves individual cell width styles', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table]);

		editor.setData(
			'<table><tr><td style="width:94px"><p>A</p></td><td style="width:20%"><p>B</p></td></tr></table>',
		);

		expect(editor.getData()).toBe(
			'<table><tr><td style="width:94px"><p>A</p></td><td style="width:20%"><p>B</p></td></tr></table>',
		);
		await editor.destroy();
	});

	it('row 12530 / reference-editor#13273: GHS preserves both paragraph margin sides when explicitly allowed', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'p', styles: { 'margin-left': true, 'margin-right': true } }],
			},
		});

		editor.setData('<p style="margin-left:10px;margin-right:10px">Lorem Ipsum</p>');

		expect(editor.getData()).toBe('<p style="margin-left: 10px; margin-right: 10px">Lorem Ipsum</p>');
		await editor.destroy();
	});

	it('row 12526 / reference-editor#13268: allowed button text survives GHS round-trip', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'button', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<button class="button-preview">Click me</button>');

		expect(editor.getData()).toBe('<button class="button-preview">Click me</button>');
		await editor.destroy();
	});

	it('row 10823 / reference-editor#10886: preserves tabs and whitespace-heavy Google Docs fragments in allowed raw HTML', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'section', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<section class="docs" style="white-space:pre-wrap">Alpha\tBeta<span>\tGamma</span></section>');

		expect(editor.getData()).toBe(
			'<section class="docs" style="white-space: pre-wrap">Alpha\tBeta<span>\tGamma</span></section>',
		);
		await editor.destroy();
	});

	it('row 11513 / reference-editor#11822: preserves base64 data URLs inside CSS custom properties', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<p><span style="--image-url: data:image/png;base64,abcdefEtc;color:red">Icon</span></p>');

		expect(editor.getData()).toBe(
			'<p><span style="--image-url: data:image/png;base64,abcdefEtc; color: red">Icon</span></p>',
		);
		await editor.destroy();
	});

	it('row 10852 / reference-editor#10923: allow-all GHS round-trips canvas elements and safe dimensions', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'canvas', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<canvas id="chart" class="plot" width="640" height="480" data-kind="chart"></canvas>');

		expect(editor.getData()).toBe(
			'<canvas id="chart" class="plot" width="640" height="480" data-kind="chart"></canvas>',
		);
		await editor.destroy();
	});

	it('row 10877 / reference-editor#10951: nested allowed spans with mixed id and classes initialize without iterable errors', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
			},
		});

		expect(() =>
			editor.setData('<p><span id="1"><span class="wrapped manual-map" id="2">hello</span></span></p>'),
		).not.toThrow();
		expect(editor.getData()).toBe(
			'<p><span id="1"><span class="wrapped manual-map" id="2">hello</span></span></p>',
		);
		await editor.destroy();
	});

	it('row 10828 / reference-editor#10891: does not persist active root scripts even when a broad GHS rule exists', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'script', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<script type="application/javascript">window.__editorCloneShouldNotRun = true;</script>');

		expect(editor.getData()).toBe('<p></p>');
		expect(editor.getData()).not.toContain('<script');
		expect(
			(globalThis as typeof globalThis & { __editorCloneShouldNotRun?: boolean }).__editorCloneShouldNotRun,
		).toBeUndefined();
		await editor.destroy();
	});

	it('row 10986 / reference-editor#11104: explicitly allowed root style elements survive GHS round-trip', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }, { name: 'style' }],
			},
		});

		editor.setData('<style>p { color: red}</style><p>Hi</p>');

		expect(editor.getData()).toBe('<style>p { color: red}</style><p>Hi</p>');
		await editor.destroy();
	});

	it('row 14479 / reference-editor#16416: disallowed style tags drop their CSS content instead of textifying it', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				disallow: [{ name: 'style' }],
			},
		});

		editor.setData('<style>color: red;</style>111222');

		expect(editor.getData()).toBe('<p>111222</p>');
		await editor.destroy();
	});

	it('row 11022 / reference-editor#11155: supports allowed attribute value lists in GHS rules', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'cite', attributes: { foo: ['bar'] } },
					{ name: 'a', attributes: { foo: ['bar'], hreflang: true }, classes: ['button'] },
					{ name: 'blockquote', attributes: { foo: ['bar'] } },
					{ name: 'h6', attributes: { foo: ['bar'], id: true } },
					{ name: 'p', attributes: { foo: ['bar'] } },
				],
			},
		});

		editor.setData(
			'<p foo="bar" data-drop="x"><a class="button muted" foo="bar" hreflang="en" data-drop="x">sdfsdfasdf</a></p>' +
				'<blockquote foo="bar"><p>thoughtful advice here</p></blockquote>' +
				'<cite foo="bar">nobody</cite>' +
				'<h6 foo="bar" id="dfsdf" data-drop="x">heading 6 with custom attribute thanks to GHS</h6>' +
				'<p foo="nope">drop wrong foo</p>',
		);

		expect(editor.getData()).toBe(
			'<p foo="bar"><a class="button" foo="bar" hreflang="en">sdfsdfasdf</a></p>' +
				'<blockquote foo="bar"><p>thoughtful advice here</p></blockquote>' +
				'<cite foo="bar">nobody</cite>' +
				'<h6 foo="bar" id="dfsdf">heading 6 with custom attribute thanks to GHS</h6>' +
				'<p>drop wrong foo</p>',
		);
		await editor.destroy();
	});

	it('row 11225 / reference-editor#11432: name regexp allow rule preserves arbitrary custom elements', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<p>p</p><yo data-x="1">yo</yo><drupal-media data-entity-uuid="abc">asset</drupal-media>');

		expect(editor.getData()).toBe(
			'<p>p</p><yo data-x="1">yo</yo><drupal-media data-entity-uuid="abc">asset</drupal-media>',
		);
		await editor.destroy();
	});

	it('row 12575 / reference-editor#13343: explicitly listed custom GHS tags round-trip without allow-all fallback', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'foo' }],
			},
		});

		editor.setData('<p>hello</p><foo>bar</foo><p>world</p>');

		expect(editor.getData()).toBe('<p>hello</p><foo>bar</foo><p>world</p>');
		await editor.destroy();
	});

	it('row 12573 / reference-editor#13340: allowed custom elements do not become unsafe placeholder spans', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'bbref', attributes: ['ver'] }],
			},
		});

		editor.setData('<bbref ver="RSV">Ex 2:32</bbref>');

		expect(editor.getData()).toBe('<bbref ver="RSV">Ex 2:32</bbref>');
		expect(editor.getData()).not.toContain('data-ck-unsafe-element');
		await editor.destroy();
	});

	it('row 11237 / reference-editor#11447: consumed custom media link does not create a nested empty anchor in caption', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData(
			'<a href="https://example.test/media"><drupal-media data-entity-uuid="abc"><caption>Caption</caption></drupal-media></a>',
		);

		expect(editor.getData()).toBe(
			'<a href="https://example.test/media"><drupal-media data-entity-uuid="abc"><caption>Caption</caption></drupal-media></a>',
		);
		expect(editor.getData()).not.toContain('<caption><a>');
		await editor.destroy();
	});

	it('row 11936 / reference-editor#12431: preserves allowed block elements inside anchors', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<a href="https://example.com"><div class="card"><p>Card link</p></div></a>');

		expect(editor.getData()).toBe(
			'<a href="https://example.com"><div class="card"><p>Card link</p></div></a>',
		);
		await editor.destroy();
	});

	it('row 11240 / reference-editor#11450: nested GHS syntax initializes without iterable errors', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
		});

		expect(() => editor.setData('<div><p style="color:blue;">Nested</p></div>')).not.toThrow();
		expect(editor.getData()).toBe('<div><p style="color: blue">Nested</p></div>');
		await editor.destroy();
	});

	it('row 11333 / reference-editor#11587: configured GHS preserves arbitrary inline styles on custom div content', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'div', attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<div style="color:red;background:blue" data-id="preview">Styled</div>');

		expect(editor.getData()).toBe('<div style="color: red; background: blue" data-id="preview">Styled</div>');
		await editor.destroy();
	});

	it('row 11340 / reference-editor#11595: allowed ul attributes do not crash on invalid list markup', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'ul', attributes: { type: true }, classes: true, styles: true }],
				},
			},
			[Paragraph, List, GeneralHtmlSupport],
		);

		expect(() => editor.setData('<ul></ul>')).not.toThrow();
		expect(editor.getData()).toBe('<ul></ul>');
		await editor.destroy();
	});

	it('row 11265 / reference-editor#11489: wrapping div is preserved around allowed custom elements', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
		});

		editor.setData('<div><object-block data-foo="foo"></object-block></div>');

		expect(editor.getData()).toBe('<div><object-block data-foo="foo"></object-block></div>');
		await editor.destroy();
	});

	it('row 11751 / reference-editor#12174: pressing Enter after a GHS heading does not duplicate its id', async () => {
		const editor = await TestEditor.create(
			{
				heading: {
					options: [
						{ model: 'paragraph', view: 'p', title: 'Paragraph' },
						{ model: 'heading2', view: 'h2', title: 'Heading 2' },
					],
				},
				generalHtmlSupport: {
					allow: [{ name: 'h2', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Heading, GeneralHtmlSupport, Enter],
		);
		editor.setData('<h2 id="abc">Hello</h2>');
		const heading = editor.model.getRoot('main')!.getChild(0) as import('@editor-clone/engine').model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(heading, 'end')));

		const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(editor.getData()).toBe('<h2 id="abc">Hello</h2><p></p>');
		expect(editor.getData().match(/id="abc"/g)).toHaveLength(1);
		await editor.destroy();
	});
});

describe('sanitizeGhsAllowedHtml', () => {
	it('defends against script, event handler, javascript URL, and unallowed inline style preservation', () => {
		const html =
			'<section class="keep drop" data-keep="1" data-drop="2" style="color:red;position:fixed" onclick="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)">bad</a><p>Safe</p></section>';

		expect(
			sanitizeGhsAllowedHtml(html, {
				name: 'section',
				attributes: ['data-keep'],
				classes: ['keep'],
				styles: { color: 'red' },
			}),
		).toBe('<section class="keep" data-keep="1" style="color: red"><a>bad</a><p>Safe</p></section>');
	});

	it('row 10828 / reference-editor#10891: strips root active content in the sanitizer', () => {
		expect(
			sanitizeGhsAllowedHtml('<script>alert(1)</script>', {
				name: 'script',
				attributes: true,
				classes: true,
				styles: true,
			}),
		).toBe('');
	});

	it('row 10989 / reference-editor#11110: allows an explicitly configured style root while keeping scripts blocked', () => {
		const config = readGhsConfig({
			allow: [
				{ name: /.*/, attributes: true, classes: true, styles: true },
				{ name: 'style' },
				{ name: 'script', attributes: true },
			],
		});

		expect(sanitizeGhsAllowedHtml('<style>p { color: red}</style>', config.allow![1]!, config)).toBe(
			'<style>p { color: red}</style>',
		);
		expect(sanitizeGhsAllowedHtml('<script>alert(1)</script>', config.allow![2]!, config)).toBe('');
	});
});
