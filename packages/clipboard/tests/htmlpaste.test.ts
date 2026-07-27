// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BoldEditing } from '@editor-clone/basic-styles';
import { Plugin } from '@editor-clone/core';
import { dataprocessor, model, view } from '@editor-clone/engine';
import { Heading } from '@editor-clone/heading';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../../table/src/index.js';
import { normalizeHtml } from '../../engine/tests/controller/_helpers.js';
import { Clipboard, plainTextToHtml, viewToPlainText } from '../src/index.js';
import { prepareImportedHtml } from '../src/html/prepareimportedhtml.js';
import { TestEditor } from './_helpers.js';

const FIXTURE_ROOT = join(import.meta.dirname, '../../../tests/fixtures/html-paste');

function readFixture(relativePath: string): string {
	return readFileSync(join(FIXTURE_ROOT, relativePath), 'utf8');
}

function createPasteEvent(html: string, plain = ''): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

function createClipboardWriteEvent(): ClipboardEvent & { readonly written: Map<string, string>; prevented: boolean } {
	const written = new Map<string, string>();
	const event = {
		prevented: false,
		preventDefault: () => {
			event.prevented = true;
		},
		clipboardData: {
			getData: (type: string) => written.get(type) ?? '',
			setData: (type: string, value: string) => {
				written.set(type, value);
			},
		},
		written,
	};
	return event as unknown as ClipboardEvent & { readonly written: Map<string, string>; prevented: boolean };
}

class InlineWidgetPlainTextFixture extends Plugin {
	static override readonly pluginName = 'InlineWidgetPlainTextFixture';

	override init(): void {
		this.editor.model.schema.register('inlineWidget', {
			inheritTypesFrom: '$inlineObject',
			allowIn: '$block',
			allowAttributes: ['label', 'title', 'name'],
		});
	}
}

describe('HTML paste (P7-S01)', () => {
	it('row 14340 / reference-editor#16181: public clipboard API exports plainTextToHtml for guide examples', () => {
		expect(plainTextToHtml('First line\nSecond & <third>')).toBe(
			'<p>First line</p><p>Second &amp; &lt;third&gt;</p>',
		);
	});

	it('row 15284 / reference-editor#17950: public clipboard API exports viewToPlainText', () => {
		const processor = new dataprocessor.HtmlDataProcessor();
		const fragment = processor.toView('<p>First<br>Second</p><p><img alt="Logo" src="/logo.png"></p>');

		expect(viewToPlainText(fragment)).toBe('First\nSecond\n\nLogo');
	});

	it('pastes sanitized HTML through DataController upcast', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, BoldEditing, Clipboard]);
		editor.editing.view.fire('paste', createPasteEvent('<p>Paste <strong>bold</strong> text</p>'));
		expect(normalizeHtml(editor.getData())).toBe('<p>Paste <strong>bold</strong> text</p>');
		await editor.destroy();
	});

	it('matches the basic-inline fixture corpus', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, BoldEditing, Clipboard]);
		const input = readFixture('basic-inline/input.html');
		const expected = readFixture('basic-inline/expected-output.html');
		editor.editing.view.fire('paste', createPasteEvent(input));
		expect(normalizeHtml(editor.getData())).toBe(normalizeHtml(expected));
		await editor.destroy();
	});

	it('replaces a selected inline range instead of appending stale selected text', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Before target after</p>' }, [
			Paragraph,
			BoldEditing,
			Clipboard,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 7), writer.createPositionAt(paragraph, 13)),
			);
		});

		editor.editing.view.fire('paste', createPasteEvent('<p><strong>replacement</strong></p>'));

		expect(normalizeHtml(editor.getData())).toBe('<p>Before <strong>replacement</strong> after</p>');
		await editor.destroy();
	});

	it('strips script tags from clipboard HTML before insert', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, BoldEditing, Clipboard]);
		editor.editing.view.fire('paste', createPasteEvent('<script>alert(1)</script><p>safe</p>'));
		expect(editor.getData()).toBe('<p>safe</p>');
		await editor.destroy();
	});

	it('row 13569 / reference-editor#14947: strips ONLYOFFICE docData/DOCY clipboard metadata classes', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		const html = prepareImportedHtml(
			editor,
			'<p class="normal docData;DOCY;eyJzZWNyZXQiOiJtZXRhIn0= keep">From onlyoffice</p>',
		);

		expect(html).toBe('<p class="normal keep">From onlyoffice</p>');
		expect(html).not.toContain('docData');
		expect(html).not.toContain('DOCY');
		await editor.destroy();
	});

	it('row 13558 / reference-editor#14934: unwraps Word OLE bookmark anchors during HTML paste preparation', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		const html = prepareImportedHtml(editor, '<p><a name="OLE_LINK47">Bookmarked text</a> after</p>');

		expect(html).toBe('<p>Bookmarked text after</p>');
		expect(html).not.toContain('OLE_LINK47');
		expect(html).not.toContain('<a');
		await editor.destroy();
	});

	it('row 13579 / reference-editor#14966: drops fixed positioning from generic browser clipboard styles', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		const html = prepareImportedHtml(editor, '<p style="position: fixed; left: -9999px; color: red">Visible</p>');

		expect(html).toBe('<p style="color: red">Visible</p>');
		expect(html).not.toContain('position');
		expect(html).not.toContain('-9999px');
		await editor.destroy();
	});

	it('falls back to plain text when clipboard HTML is absent', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);
		editor.editing.view.fire('paste', {
			preventDefault: () => undefined,
			clipboardData: { getData: (type: string) => (type === 'text/plain' ? 'plain' : '') },
		} as unknown as ClipboardEvent);
		expect(editor.getData()).toBe('<p>plain</p>');
		await editor.destroy();
	});

	it('preserves ampersands in a pasted URL when clipboard HTML mirrors plain text (#15036)', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);
		const url = 'https://example.com/about?param=1&timestamp=times';

		editor.editing.view.fire('paste', createPasteEvent(url, url));

		expect(editor.getData()).toBe('<p>https://example.com/about?param=1&amp;timestamp=times</p>');
		await editor.destroy();
	});

	it('preserves line breaks from clipboard div and br boundaries when HTML mirrors plain text (#1332)', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		editor.editing.view.fire('paste', createPasteEvent('<div><div>AAA</div><div>BBB</div></div>', 'AAA\nBBB'));
		editor.editing.view.fire(
			'paste',
			createPasteEvent('<div><br><br><div>CCC</div><div>DDD</div><br><br></div>', '\n\nCCC\nDDD\n\n'),
		);

		expect(normalizeHtml(editor.getData())).toBe(
			normalizeHtml('<p>AAA</p><p>BBB</p><p></p><p>CCC</p><p>DDD</p><p></p>'),
		);
		await editor.destroy();
	});

	it('row 14319 / reference-editor#16150: pastes two tables separated by a br without throwing', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Table, Clipboard]);
		const html = '<table><tr><td></td></tr></table><br><table><tr><td></td></table>';

		expect(() => editor.editing.view.fire('paste', createPasteEvent(html))).not.toThrow();

		const data = editor.getData();
		expect(data.match(/<table/g)?.length).toBe(2);
		expect(data).toContain('<p></p>');
		await editor.destroy();
	});

	it('row 14860 / reference-editor#17079: HTML paste restores scrollable ancestors after large table insertion', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Table, Clipboard]);
		const scrollHost = document.createElement('div');
		const domRoot = document.createElement('div');
		Object.defineProperties(scrollHost, {
			scrollHeight: { value: 1000, configurable: true },
			clientHeight: { value: 100, configurable: true },
		});
		scrollHost.appendChild(domRoot);
		document.body.appendChild(scrollHost);
		const viewDoc = editor.editing.view;
		const domConverter = new view.DomConverter(viewDoc);
		const renderer = new view.Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		editor.editing.forceRender();
		scrollHost.scrollTop = 250;
		const insertHtml = editor.data.insertHtml.bind(editor.data);
		editor.data.insertHtml = ((html: string) => {
			scrollHost.scrollTop = 0;
			insertHtml(html);
		}) as typeof editor.data.insertHtml;

		editor.editing.view.fire(
			'paste',
			createPasteEvent(
				`<table>${Array.from({ length: 120 }, (_, index) => `<tr><td>Row ${index}</td></tr>`).join('')}</table>`,
			),
		);

		expect(scrollHost.scrollTop).toBe(250);
		scrollHost.remove();
		await editor.destroy();
	});

	it('row 14312 / reference-editor#16142: copies and pastes a nested table as a full nested table', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Table, Clipboard]);
		editor.setData(
			'<table><tr>' +
				'<td><table style="border:1px solid #999"><tr><td><p>Nested</p></td></tr></table></td>' +
				'<td><p>Target</p></td>' +
				'</tr></table>',
		);
		const outerTable = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = outerTable.getChild(0) as model.Element;
		const firstCell = row.getChild(0) as model.Element;
		const nestedTable = [...firstCell.getChildren()].find(
			(child): child is model.Element => child instanceof model.Element && child.name === 'table',
		)!;
		const secondCell = row.getChild(1) as model.Element;
		const targetParagraph = secondCell.getChild(0) as model.Element;
		expect(nestedTable.name).toBe('table');
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(nestedTable)));
		const copyEvent = createClipboardWriteEvent();

		editor.editing.view.fire('copy', copyEvent);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(targetParagraph, 0)));
		editor.editing.view.fire(
			'paste',
			createPasteEvent(copyEvent.written.get('text/html') ?? '', copyEvent.written.get('text/plain') ?? ''),
		);

		const data = editor.getData();
		expect(copyEvent.written.get('text/html')).toContain('<table');
		expect(data.match(/<table/g)?.length).toBe(3);
		expect(data).toContain('<p>Nested</p>');
		expect(data).toContain('<p>Target</p>');
		await editor.destroy();
	});

	it('row 14845 / reference-editor#17052: plain-text copy serializes selected inline widgets inline without blank padding', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			Clipboard,
			InlineWidgetPlainTextFixture,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('A ', paragraph, 'end');
			writer.append(writer.createElement('inlineWidget', { label: 'TOKEN' }), paragraph);
			writer.insertText(' B', paragraph, 'end');
			writer.setSelection(writer.createRangeIn(paragraph));
		});
		const copyEvent = createClipboardWriteEvent();

		editor.editing.view.fire('copy', copyEvent);

		expect(copyEvent.written.get('text/plain')).toBe('A TOKEN B');
		expect(copyEvent.written.get('text/plain')).not.toMatch(/\n\s*\n/);
		await editor.destroy();
	});

	it('reverse row 29266 / tinymce#8482: preserves line breaks represented by display:block spans', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		editor.editing.view.fire(
			'paste',
			createPasteEvent(
				'<span style="display: block">First line</span><span style="display: block">Second line</span>',
				'First line\nSecond line',
			),
		);

		expect(normalizeHtml(editor.getData())).toBe('<p>First line</p><p>Second line</p>');
		await editor.destroy();
	});

	it('preserves a pasted H1 block instead of flattening it into the target paragraph (#2318, #2853, #2894)', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				heading: {
					options: [
						{ model: 'paragraph', view: 'p', title: 'Paragraph' },
						{ model: 'heading1', view: 'h1', title: 'Heading 1' },
						{ model: 'heading2', view: 'h2', title: 'Heading 2' },
					],
				},
			},
			[Paragraph, Heading, Clipboard],
		);

		editor.editing.view.fire('paste', createPasteEvent('<h1>Heading Copy</h1>', 'Heading Copy'));

		expect(normalizeHtml(editor.getData())).toBe('<h1>Heading Copy</h1>');
		await editor.destroy();
	});

	it('row 8135 / reference-editor#6724: plain-text paste preserves tab indentation', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		editor.editing.view.fire('paste', createPasteEvent('', 'test\n\ttest 2\n\t\ttest 3'));

		expect(editor.getData()).toBe('<p>test</p><p>\ttest 2</p><p>\t\ttest 3</p>');
		await editor.destroy();
	});

	it('row 12210 / reference-editor#12806: Notepad-style plain-text tabs survive paste boundaries', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		editor.editing.view.fire('paste', createPasteEvent('', 'One\tTwo\n\tThree'));

		expect(editor.getData()).toBe('<p>One\tTwo</p><p>\tThree</p>');
		await editor.destroy();
	});

	it('row 11352 / reference-editor#11614: pasted newlines remain line boundaries and are not replaced by @', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		editor.editing.view.fire('paste', createPasteEvent('', 'alpha\r\nbeta\ngamma'));

		expect(editor.getData()).toBe('<p>alpha</p><p>beta</p><p>gamma</p>');
		expect(editor.getData()).not.toContain('@');
		await editor.destroy();
	});

	it('row 12259 / reference-editor#12874: CRLF clipboard text produces new paragraph boundaries', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		editor.editing.view.fire('paste', createPasteEvent('', 'first\r\nsecond\r\nthird'));

		expect(editor.getData()).toBe('<p>first</p><p>second</p><p>third</p>');
		await editor.destroy();
	});

	it('row 7818 / reference-editor#6402: cut serializes but does not remove content while the editor is read-only', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Before target after</p>' }, [
			Paragraph,
			BoldEditing,
			Clipboard,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 7), writer.createPositionAt(paragraph, 13)),
			);
		});
		editor.isReadOnly = true;

		const cut = createClipboardWriteEvent();
		editor.editing.view.fire('cut', cut);

		expect(cut.prevented).toBe(true);
		expect(cut.written.get('text/plain')).toBe('target');
		expect(normalizeHtml(editor.getData())).toBe('<p>Before target after</p>');
		await editor.destroy();
	});

	it('row 13726 / reference-editor#15192: copy after read-only toggle serializes the full selected text', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Copy whole paragraph</p>' }, [
			Paragraph,
			BoldEditing,
			Clipboard,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.enableReadOnlyMode('row-13726');
		editor.disableReadOnlyMode('row-13726');
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});

		const copy = createClipboardWriteEvent();
		editor.editing.view.fire('copy', copy);

		expect(copy.prevented).toBe(true);
		expect(copy.written.get('text/plain')).toBe('Copy whole paragraph');
		expect(copy.written.get('text/html')).toBe('<p>Copy whole paragraph</p>');
		await editor.destroy();
	});

	it('row 14354 / reference-editor#16202: copy keeps non-ASCII characters unchanged in text/plain', async () => {
		const text = 'お世話になっております';
		const editor = await TestEditor.create({ initialData: `<p>${text}</p>` }, [Paragraph, Clipboard]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});

		const copy = createClipboardWriteEvent();
		editor.editing.view.fire('copy', copy);

		expect(copy.prevented).toBe(true);
		expect(copy.written.get('text/plain')).toBe(text);
		expect(copy.written.get('text/html')).toBe(`<p>${text}</p>`);
		await editor.destroy();
	});
});
