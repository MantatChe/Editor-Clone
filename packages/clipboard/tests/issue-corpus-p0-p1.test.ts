// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { prepareImportedHtml } from '../src/html/prepareimportedhtml.js';
import { ImageEditing } from '../../image/src/index.js';
import { MediaEmbedEditing, MEDIA_EMBED_MODEL, MEDIA_URL_ATTRIBUTE } from '../../media-embed/src/index.js';
import BlockQuoteEditing from '../../block-quote/src/blockquoteediting.js';
import { ListEditing } from '../../list/src/index.js';
import { Table } from '../../table/src/index.js';
import { HorizontalLine } from '../../horizontal-line/src/index.js';
import { Undo } from '../../undo/src/index.js';
import { HTML_CONTENT_ATTRIBUTE, HtmlEmbedEditing, wrapHtmlEmbedMarkup } from '../../html-embed/src/index.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';
const YOUTUBE_URL = 'https://www.youtube.com/watch?v=H08tGjXNHO4';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Clipboard],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function createPasteEvent(html: string, plain = ''): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			files: { length: 0, item: () => null },
			items: [],
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

function createPlainPasteEvent(text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			files: { length: 0, item: () => null },
			items: [],
			getData: (type: string) => (type === 'text/plain' ? text : ''),
		},
	} as unknown as ClipboardEvent;
}


function tableCellAt(table: model.Element, rowIndex: number, cellIndex: number): model.Element {
	const firstChild = table.getChild(0);
	const rowsParent = firstChild instanceof model.Element && firstChild.name !== 'tableRow' ? firstChild : table;
	const row = rowsParent.getChild(rowIndex) as model.Element;
	return row.getChild(cellIndex) as model.Element;
}

function addMarkerConverters(editor: TestEditor): void {
	editor.conversion.for('upcast').markerToData({ model: 'comment', view: 'span' });
	editor.conversion.for('dataDowncast').markerToData({ model: 'comment', view: 'span' });
}

describe('Reference Editor issue corpus clipboard priority probes', () => {
	it('row 6071 repeatedly pastes image-rich HTML over an existing selected image without throwing', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, ImageEditing, Clipboard]);
		editor.setData(`<p>Intro</p><figure class="image"><img src="${PNG}" alt="selected"></figure><p>After</p>`);
		const image = editor.model.getRoot('main')!.getChild(1) as model.Element;
		const html = `<p>Copied</p><figure class="image"><img src="${PNG}" alt="copied"></figure>`;

		for (let index = 0; index < 6; index++) {
			editor.model.change(writer => {
				writer.setSelection(writer.createRangeOn(image));
			});
			expect(() => editor.editing.view.fire('paste', createPasteEvent(html))).not.toThrow();
		}

		expect(editor.getData()).toContain('<figure class="image">');
		await editor.destroy();
	});

	it('row 6076 keeps repeated rich paste stable in the reduced replay scenario', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, ImageEditing, Clipboard]);
		const html = `<p><strong>Repeated</strong> paste</p><figure class="image"><img src="${PNG}" alt="x"></figure>`;

		for (let index = 0; index < 20; index++) {
			expect(() => editor.editing.view.fire('paste', createPasteEvent(html))).not.toThrow();
		}

		expect(editor.getData()).toContain('Repeated');
		await editor.destroy();
	});

	it('row 13147 / reference-editor#14323 removes duplicate pasted HTML ids while preserving the first id', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const prepared = prepareImportedHtml(
			editor,
			'<p id="duplicate">First</p><p id="duplicate">Second</p><p id="unique">Third</p>',
		);

		expect(prepared).toBe('<p id="duplicate">First</p><p>Second</p><p id="unique">Third</p>');
		await editor.destroy();
	});

	it('row 6637 accepts a very long plain-text paste without a stack overflow', async () => {
		const longText = 'x'.repeat(300_000);
		const editor = await TestEditor.create({ initialData: '<p></p>', clipboard: { maxPlainTextBytes: 400_000 } });
		const event = createPlainPasteEvent(longText);

		expect(() => editor.editing.view.fire('paste', event)).not.toThrow();

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe(`<p>${longText}</p>`);
		await editor.destroy();
	});

	it('row 6893 pastes across a blockquote boundary without leaving an invalid insertion position', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, BlockQuoteEditing, Clipboard]);
		editor.setData('<blockquote><p>Inside quote</p></blockquote><p>Outside paragraph</p>');
		const root = editor.model.getRoot('main')!;
		const quote = root.getChild(0) as model.Element;
		const inside = quote.getChild(0) as model.Element;
		const outside = root.getChild(1) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(inside, 0), writer.createPositionAt(outside, 'end')),
			);
		});

		expect(() => editor.editing.view.fire('paste', createPasteEvent('<p>replacement</p>'))).not.toThrow();
		expect(editor.getData()).toContain('replacement');
		await editor.destroy();
	});

	it('row 6079 pastes a paragraph after a blockquote-with-list outside the quote', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			BlockQuoteEditing,
			ListEditing,
			Clipboard,
		]);
		editor.setData('<p></p>');
		const empty = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(empty, 0)));

		expect(() =>
			editor.editing.view.fire(
				'paste',
				createPasteEvent('<blockquote><ul><li>list Item</li></ul></blockquote><p>No quote</p>'),
			),
		).not.toThrow();

		expect(editor.getData()).toBe('<blockquote><ul><li>list Item</li></ul></blockquote><p>No quote</p>');
		expect((editor.model.getRoot('main')!.getChild(1) as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 2471 converts pasted paragraphs in a list item into sibling list items', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, ListEditing, Clipboard]);
		editor.setData('<ul><li>One</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(item, 'end'));
		});

		editor.editing.view.fire('paste', createPasteEvent('<p>Two</p><p>Three</p>', 'Two\nThree'));

		expect(editor.getData()).toBe('<ul><li>One</li><li>Two</li><li>Three</li></ul>');
		await editor.destroy();
	});

	it('row 6355 / reference-editor#1727: plain text lines can all become list items after paste', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, ListEditing, Clipboard]);
		const empty = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(empty, 0)));

		editor.editing.view.fire('paste', createPlainPasteEvent('Alpha\nBeta\nGamma'));

		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const last = root.getChild(root.childCount - 1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(first, 0), writer.createPositionAt(last, 'end')),
			);
		});
		editor.execute('bulletedList');

		expect(editor.getData()).toBe('<ul><li>Alpha</li><li>Beta</li><li>Gamma</li></ul>');
		await editor.destroy();
	});

	it('row 12844 / reference-editor#13826: plain-text multiline paste at start of nested list item stays inside the nested item', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, ListEditing, Clipboard]);
		editor.setData('<ul><li>Parent<ul><li>Nested one</li><li>Nested two</li></ul></li></ul>');
		const outer = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const parentItem = outer.getChild(0) as model.Element;
		const nested = parentItem.getChild(1) as model.Element;
		const firstNestedItem = nested.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstNestedItem, 0)));

		expect(() => editor.editing.view.fire('paste', createPlainPasteEvent('Pasted one\nPasted two'))).not.toThrow();

		const data = editor.getData();
		expect(data).toContain('Parent');
		expect(data).toContain('Pasted one');
		expect(data).toContain('Pasted two');
		expect(data).toContain('Nested one');
		expect(data).toContain('<li>Nested two</li>');
		expect(data).not.toContain('</ul><p>Pasted');
		await editor.destroy();
	});

	it('row 5579 replaces a selected widget with an auto-embedded URL on plain-text paste', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			ImageEditing,
			MediaEmbedEditing,
			Clipboard,
		]);
		editor.setData(`<p>Before</p><figure class="image"><img src="${PNG}" alt="selected"></figure><p>After</p>`);
		const image = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(image));
		});
		const event = createPlainPasteEvent(YOUTUBE_URL);

		editor.editing.view.fire('paste', event);

		const root = editor.model.getRoot('main')!;
		const embed = root.getChild(1) as model.Element;
		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(embed.name).toBe(MEDIA_EMBED_MODEL);
		expect(embed.getAttribute(MEDIA_URL_ATTRIBUTE)).toBe(YOUTUBE_URL);
		expect(editor.getData()).toContain('youtube.com/embed/H08tGjXNHO4');
		expect(editor.getData()).not.toContain('<figure class="image">');
		expect((root.getChild(2) as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 10089 / reference-editor#9816 respects per-provider autoEmbed=false during plain-text paste', async () => {
		const url = 'https://media.example.test/watch/1';
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				mediaEmbed: {
					providers: [
						{
							id: 'example',
							name: 'Example',
							autoEmbed: false,
							test: parsed => parsed.hostname === 'media.example.test',
							getIframeSrc: parsed => `https://media.example.test/embed${parsed.pathname}`,
						},
					],
				},
			},
			[Paragraph, MediaEmbedEditing, Clipboard],
		);

		editor.editing.view.fire('paste', createPlainPasteEvent(url));

		expect(editor.getData()).toBe('<p>https://media.example.test/watch/1</p>');
		expect(editor.execute('insertMediaEmbed', { url })).toBe(true);
		expect(editor.getData()).toContain('data-editor-clone-media-embed');
		await editor.destroy();
	});

	it('row 5591 keeps undo and redo stable after pasting over a non-collapsed selection', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Alpha</p><p>Beta</p><p>Gamma</p>' }, [
			Paragraph,
			Clipboard,
			Undo,
		]);
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const second = root.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(first, 2), writer.createPositionAt(second, 2)),
			);
		});

		expect(() => editor.editing.view.fire('paste', createPasteEvent('<p>Inserted</p>', 'Inserted'))).not.toThrow();
		const afterPaste = editor.getData();
		expect(afterPaste).toContain('Inserted');

		for (let index = 0; index < 3; index++) {
			expect(() => editor.execute('undo')).not.toThrow();
			expect(editor.getData()).toBe('<p>Alpha</p><p>Beta</p><p>Gamma</p>');
			expect(() => editor.execute('redo')).not.toThrow();
			expect(editor.getData()).toBe(afterPaste);
		}

		await editor.destroy();
	});

	it('row 287 copies and pastes a selected horizontal rule as an <hr> block', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, HorizontalLine, Clipboard]);
		editor.setData('<p>A</p><hr><p>B</p>');
		const horizontalLine = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(horizontalLine));
		});

		let copiedHtml = '';
		const copy = {
			preventDefault: vi.fn(),
			clipboardData: {
				setData: vi.fn((type: string, value: string) => {
					if (type === 'text/html') copiedHtml = value;
				}),
			},
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('copy', copy);

		expect(copy.preventDefault).toHaveBeenCalledTimes(1);
		expect(copiedHtml).toBe('<hr>');

		editor.setData('<p>Before</p><p></p>');
		const emptyParagraph = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(emptyParagraph, 0));
		});

		editor.editing.view.fire('paste', createPasteEvent(copiedHtml));

		expect(editor.getData()).toBe('<p>Before</p><hr>');
		await editor.destroy();
	});

	it('row 13467 / reference-editor#14800: selected table copy preserves table, column, and cell styles', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Table, Clipboard]);
		editor.setData(
			'<table style="border:1px solid #999;width:80%">' +
				'<colgroup><col style="width:25%"><col style="width:75%"></colgroup>' +
				'<tr><td style="border:2px solid red"><p>A</p></td><td style="border:3px dashed blue"><p>B</p></td></tr>' +
				'</table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(table));
		});

		let copiedHtml = '';
		const copy = {
			preventDefault: vi.fn(),
			clipboardData: {
				setData: vi.fn((type: string, value: string) => {
					if (type === 'text/html') copiedHtml = value;
				}),
			},
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('copy', copy);

		expect(copy.preventDefault).toHaveBeenCalledTimes(1);
		expect(copiedHtml).toMatch(/<table[^>]*style="(?=[^"]*border:1px solid #999)(?=[^"]*width:80%)[^"]*"/);
		expect(copiedHtml).toContain('<col style="width:25%">');
		expect(copiedHtml).toContain('<col style="width:75%">');
		expect(copiedHtml).toContain('<td style="border:2px solid red">');
		expect(copiedHtml).toContain('<td style="border:3px dashed blue">');
		await editor.destroy();
	});

	it('row 11375 / reference-editor#11648: cuts consecutive selected image widgets as one clipboard slice', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, ImageEditing, Clipboard]);
		editor.setData(
			`<figure class="image"><img src="${PNG}" alt="first"></figure>` +
				`<figure class="image"><img src="${PNG}" alt="second"></figure>`,
		);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(root, 0), writer.createPositionAt(root, 2)));
		});

		let copiedHtml = '';
		const cut = {
			preventDefault: vi.fn(),
			clipboardData: {
				setData: vi.fn((type: string, value: string) => {
					if (type === 'text/html') copiedHtml = value;
				}),
			},
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('cut', cut);

		expect(cut.preventDefault).toHaveBeenCalledTimes(1);
		expect(copiedHtml).toContain('alt="first"');
		expect(copiedHtml).toContain('alt="second"');
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('row 9364 / reference-editor#8789: copying and pasting a selected HTML embed preserves its content', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, HtmlEmbedEditing, Clipboard]);
		const html = wrapHtmlEmbedMarkup('<section><p>Embedded content</p></section>');
		editor.setData(html);
		const embed = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(embed)));

		let copiedHtml = '';
		const copy = {
			preventDefault: vi.fn(),
			clipboardData: {
				setData: vi.fn((type: string, value: string) => {
					if (type === 'text/html') copiedHtml = value;
				}),
			},
		} as unknown as ClipboardEvent;
		editor.editing.view.fire('copy', copy);

		expect(copiedHtml).toContain('Embedded content');
		editor.setData('<p>Before</p><p></p>');
		const empty = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(empty, 0)));

		editor.editing.view.fire('paste', createPasteEvent(copiedHtml));

		const pasted = [...editor.model.getRoot('main')!.getChildren()].find(
			child => child instanceof model.Element && child.hasAttribute(HTML_CONTENT_ATTRIBUTE),
		) as model.Element | undefined;
		expect(pasted?.getAttribute(HTML_CONTENT_ATTRIBUTE)).toContain('Embedded content');
		expect(editor.getData()).toContain('Embedded content');
		await editor.destroy();
	});

	it('row 10451 preserves affectsData marker boundaries through cut and paste', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello</p>' });
		addMarkerConverters(editor);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			const range = writer.createRange(
				writer.createPositionAt(paragraph, 1),
				writer.createPositionAt(paragraph, 4),
			);
			writer.addMarker('comment:1', { range, usingOperation: true, affectsData: true });
			writer.setSelection(range);
		});
		let html = '';
		const cut = {
			preventDefault: vi.fn(),
			clipboardData: {
				setData: vi.fn((type: string, value: string) => {
					if (type === 'text/html') html = value;
				}),
			},
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('cut', cut);
		editor.editing.view.fire('paste', createPasteEvent(html));

		const marker = editor.model.markers.get('comment:1');
		expect(marker).toBeTruthy();
		expect(marker?.affectsData).toBe(true);
		expect(editor.getData()).toBe(
			'<p>H<span data-editor-clone-marker="comment" data-editor-clone-marker-name="comment:1" data-editor-clone-marker-boundary="start"></span>ell<span data-editor-clone-marker="comment" data-editor-clone-marker-name="comment:1" data-editor-clone-marker-boundary="end"></span>o</p>',
		);
		await editor.destroy();
	});


	it('row 14207 / reference-editor#15942: copying a selected table with nested data markers preserves marker ranges', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Table, Clipboard]);
		addMarkerConverters(editor);
		editor.setData(
			'<table>' +
				'<tr><td><p>A1</p></td><td><p>B1</p></td></tr>' +
				'<tr><td><p>A2 nested</p></td><td><p>B2</p></td></tr>' +
				'</table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const bottomLeftParagraph = tableCellAt(table, 1, 0).getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.addMarker('comment:outer', {
				range: writer.createRange(
					writer.createPositionAt(bottomLeftParagraph, 0),
					writer.createPositionAt(bottomLeftParagraph, 'end'),
				),
				usingOperation: true,
				affectsData: true,
			});
			writer.addMarker('comment:inner', {
				range: writer.createRange(
					writer.createPositionAt(bottomLeftParagraph, 3),
					writer.createPositionAt(bottomLeftParagraph, 9),
				),
				usingOperation: true,
				affectsData: true,
			});
			writer.setSelection(writer.createRangeOn(table));
		});

		let html = '';
		const copy = {
			preventDefault: vi.fn(),
			clipboardData: {
				setData: vi.fn((type: string, value: string) => {
					if (type === 'text/html') html = value;
				}),
			},
		} as unknown as ClipboardEvent;

		expect(() => editor.editing.view.fire('copy', copy)).not.toThrow();
		expect(copy.preventDefault).toHaveBeenCalledTimes(1);
		expect(html).toContain('<table');
		expect(html).toContain('data-editor-clone-marker-name="comment:outer"');
		expect(html).toContain('data-editor-clone-marker-name="comment:inner"');
		await editor.destroy();
	});

	it('row 14208 / reference-editor#15943: copying content intersecting a data marker does not fire change:data', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello marker</p>' });
		addMarkerConverters(editor);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			const markerRange = writer.createRange(
				writer.createPositionAt(paragraph, 6),
				writer.createPositionAt(paragraph, 12),
			);
			writer.addMarker('comment:copy', { range: markerRange, usingOperation: true, affectsData: true });
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});

		let changes = 0;
		editor.model.on('change:data', () => {
			changes++;
		});
		const setData = vi.fn();
		const copy = {
			preventDefault: vi.fn(),
			clipboardData: { setData },
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('copy', copy);

		expect(copy.preventDefault).toHaveBeenCalledTimes(1);
		expect(setData).toHaveBeenCalledWith('text/plain', 'Hello marker');
		expect(setData).toHaveBeenCalledWith(
			'text/html',
			expect.stringContaining('data-editor-clone-marker-name="comment:copy"'),
		);
		expect(changes).toBe(0);
		await editor.destroy();
	});

	it('row 14225 / reference-editor#15966: pasting clipboard markers skips names that already exist in the document', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Original</p><p>Target</p>' });
		addMarkerConverters(editor);
		const root = editor.model.getRoot('main')!;
		const original = root.getChild(0) as model.Element;
		const target = root.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.addMarker('comment:existing', {
				range: writer.createRange(
					writer.createPositionAt(original, 0),
					writer.createPositionAt(original, 'end'),
				),
				usingOperation: true,
				affectsData: true,
			});
			writer.setSelection(writer.createPositionAt(target, 0));
		});

		const html =
			'<p><span data-editor-clone-marker="comment" data-editor-clone-marker-name="comment:existing" data-editor-clone-marker-boundary="start"></span>' +
			'Clone' +
			'<span data-editor-clone-marker="comment" data-editor-clone-marker-name="comment:existing" data-editor-clone-marker-boundary="end"></span></p>';

		editor.editing.view.fire('paste', createPasteEvent(html, 'Clone'));

		const marker = editor.model.markers.get('comment:existing')!;
		expect(marker.getStart().parent).toBe(original);
		expect(marker.getStart().offset).toBe(0);
		expect(marker.getEnd().parent).toBe(original);
		expect(marker.getEnd().offset).toBe(original.maxOffset);
		expect(editor.getData()).toContain('Original');
		expect(editor.getData()).toContain('Clone');
		await editor.destroy();
	});

	it('row 14255 / reference-editor#16021: pasting the same copied comment marker twice after undo keeps the original marker', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Commented</p><p>Target</p>' }, [
			Paragraph,
			Clipboard,
			Undo,
		]);
		addMarkerConverters(editor);
		const root = editor.model.getRoot('main')!;
		const commented = root.getChild(0) as model.Element;
		const target = root.getChild(1) as model.Element;
		editor.model.change(writer => {
			const range = writer.createRange(
				writer.createPositionAt(commented, 0),
				writer.createPositionAt(commented, 'end'),
			);
			writer.addMarker('comment:undo-paste', { range, usingOperation: true, affectsData: true });
			writer.setSelection(range);
		});

		let html = '';
		const cut = {
			preventDefault: vi.fn(),
			clipboardData: {
				setData: vi.fn((type: string, value: string) => {
					if (type === 'text/html') html = value;
				}),
			},
		} as unknown as ClipboardEvent;
		editor.editing.view.fire('cut', cut);
		editor.execute('undo');

		const restoredMarker = editor.model.markers.get('comment:undo-paste')!;
		expect(restoredMarker.getStart().parent).toBe(commented);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(target, 0)));

		editor.editing.view.fire('paste', createPasteEvent(html, 'Commented'));
		editor.editing.view.fire('paste', createPasteEvent(html, 'Commented'));

		const marker = editor.model.markers.get('comment:undo-paste')!;
		expect(marker.getStart().parent).toBe(commented);
		expect(marker.getStart().offset).toBe(0);
		expect(marker.getEnd().parent).toBe(commented);
		expect(marker.getEnd().offset).toBe(commented.maxOffset);
		expect([...editor.model.markers.getAll()].filter(item => item.name === 'comment:undo-paste')).toHaveLength(1);
		await editor.destroy();
	});


	it('row 10019 serializes copied text without firing public insert:$text data-downcast events', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});

		let insertTextEvents = 0;
		editor.conversion.dataDowncast.on('insert:$text', () => {
			insertTextEvents++;
		});

		const setData = vi.fn();
		const event = {
			preventDefault: vi.fn(),
			clipboardData: { setData },
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('copy', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(setData).toHaveBeenCalledWith('text/plain', 'Hello');
		expect(setData).toHaveBeenCalledWith('text/html', '<p>Hello</p>');
		expect(insertTextEvents).toBe(0);
		await editor.destroy();
	});

	it('row 10870 / reference-editor#10943: external plain-text copy uses single newlines between selected blocks', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Alpha</p><p>Beta</p><p>Gamma</p>' });
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(root.getChild(0) as model.Element, 0),
					writer.createPositionAt(root.getChild(2) as model.Element, 'end'),
				),
			);
		});
		const setData = vi.fn();
		const event = {
			preventDefault: vi.fn(),
			clipboardData: { setData },
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('copy', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(setData).toHaveBeenCalledWith('text/plain', 'Alpha\nBeta\nGamma');
		expect(setData).not.toHaveBeenCalledWith('text/plain', 'Alpha\n\nBeta\n\nGamma');
		await editor.destroy();
	});

	it('row 10873 / reference-editor#10946: clipboardInput can rewrite content before paste insertion', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const seen: string[] = [];
		editor.editing.view.on('clipboardInput', (_info, data) => {
			const input = data as {
				method: 'html' | 'text';
				content: string;
			};
			seen.push(`${input.method}:${input.content}`);
			input.method = 'html';
			input.content = '<p>Sanitized before insert</p>';
		});

		editor.editing.view.fire('paste', createPasteEvent('<p>Unsafe</p>', 'Unsafe'));

		expect(seen).toEqual(['html:<p>Unsafe</p>']);
		expect(editor.getData()).toBe('<p>Sanitized before insert</p>');
		await editor.destroy();
	});

	it('row 13624 treats a plain URL-looking text/html clipboard payload as text, not as markup', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const url = 'https://example.com/about?param=1&timestamp=times';

		editor.editing.view.fire('paste', createPasteEvent(url, url));

		expect(editor.getData()).toBe('<p>https://example.com/about?param=1&amp;timestamp=times</p>');
		await editor.destroy();
	});

	it('row 10102 / reference-editor#9836 preserves empty paragraphs in multi-newline plain-text paste', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });

		editor.editing.view.fire('paste', createPlainPasteEvent('Hello\n\nText\n'));

		expect(editor.getData()).toBe('<p>Hello</p><p></p><p>Text</p><p></p>');
		await editor.destroy();
	});

	it('row 14319 normalizes inline br separators between pasted table blocks into a block boundary', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const prepared = prepareImportedHtml(
			editor,
			'<table><tr><td>A</td></tr></table><br><table><tr><td>B</td></tr></table>',
		);

		expect(prepared).toBe(
			'<table><tbody><tr><td>A</td></tr></tbody></table><p></p><table><tbody><tr><td>B</td></tr></tbody></table>',
		);
		await editor.destroy();
	});
});
