// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Element, Position, Range, Text } from '../../src/model/index.js';
import {
	ContainerElement,
	DomConverter,
	EmptyElement,
	Renderer,
	ViewDocument,
	ViewText,
} from '../../src/view/index.js';
import RawElement from '../../src/view/rawelement.js';
import { ViewDocumentFragment } from '../../src/view/documentfragment.js';
import DataController from '../../src/controller/datacontroller.js';
import EditingController from '../../src/controller/editingcontroller.js';
import type { DataProcessor } from '../../src/dataprocessor/dataprocessor.js';
import HtmlDataProcessor from '../../src/dataprocessor/htmldataprocessor.js';
import { HtmlWriter, escapeText } from '../../src/dataprocessor/htmlwriter.js';
import { createControllerTestStack, normalizeHtml } from './_helpers.js';

describe('HtmlWriter', () => {
	it('escapes text and attribute values', () => {
		expect(escapeText('a & b < c')).toBe('a &amp; b &lt; c');
	});

	it('row 13787 / reference-editor#15293: escapes bracket characters in attribute values without DOM innerHTML', () => {
		const writer = new HtmlWriter();
		const fragment = new ViewDocumentFragment();
		const doc = new ViewDocument();
		const span = new ContainerElement(doc, 'span');
		span._setAttribute('title', 'a < b > c & " quote');
		span._appendChild(new ViewText(doc, 'x'));
		fragment._appendChild(span);

		expect(writer.getHtml(fragment)).toBe('<span title="a &lt; b &gt; c &amp; &quot; quote">x</span>');
	});

	it('serializes nbsp as entity', () => {
		const writer = new HtmlWriter();
		const fragment = new ViewDocumentFragment();
		const doc = new ViewDocument();
		const p = new ContainerElement(doc, 'p');
		p._appendChild(new ViewText(doc, '\u00A0'));
		fragment._appendChild(p);
		expect(writer.getHtml(fragment)).toBe('<p>&nbsp;</p>');
	});

	it('row 14470 / reference-editor#16398: serializes en and em spaces as visible entities', () => {
		const writer = new HtmlWriter();
		const fragment = new ViewDocumentFragment();
		const doc = new ViewDocument();
		const p = new ContainerElement(doc, 'p');
		p._appendChild(new ViewText(doc, '\u2002\u2003'));
		fragment._appendChild(p);

		expect(escapeText('\u2002\u2003')).toBe('&ensp;&emsp;');
		expect(writer.getHtml(fragment)).toBe('<p>&ensp;&emsp;</p>');
	});

	it('serializes RawElement dom snapshots verbatim', () => {
		const writer = new HtmlWriter();
		const doc = new ViewDocument();
		const raw = new RawElement(doc, 'section');
		raw._domValue = globalThis.document.createElement('section');
		raw._domValue.className = 'note';
		raw._domValue.textContent = 'Hello';
		const fragment = new ViewDocumentFragment();
		fragment._appendChild(raw);
		expect(writer.getHtml(fragment)).toBe('<section class="note">Hello</section>');
	});

	it('serializes html comment view placeholders back to comments', () => {
		const writer = new HtmlWriter();
		const doc = new ViewDocument();
		const comment = new EmptyElement(doc, 'editor-html-comment');
		comment._setAttribute('data-comment', ' note ');
		const p = new ContainerElement(doc, 'p');
		p._appendChild(new ViewText(doc, 'Before'));
		p._appendChild(comment);
		p._appendChild(new ViewText(doc, 'After'));
		const fragment = new ViewDocumentFragment();
		fragment._appendChild(p);
		expect(writer.getHtml(fragment)).toBe('<p>Before<!-- note -->After</p>');
	});

	it('row 14925 / reference-editor#17199: trims collapsed indentation whitespace inside inline elements on data load', () => {
		const { model, conversion } = createControllerTestStack();
		model.schema.register('button', {
			allowWhere: '$text',
			isInline: true,
			allowChildren: '$text' as unknown as string[],
		});
		conversion.for('upcast').elementToElement({ view: 'button', model: 'button' });
		conversion.for('dataDowncast').elementToElement({ view: 'button', model: 'button' });
		const data = new DataController(model, conversion, new HtmlDataProcessor());

		data.set('<p>\n\tThis is\n\t<button>\n\t\ta button\n\t</button>\n\tinside a paragraph.\n</p>');

		const paragraph = model.getRoot('main')!.getChild(0) as Element;
		const button = [...paragraph.getChildren()].find(
			(child): child is Element => child instanceof Element && child.name === 'button',
		)!;
		const label = button.getChild(0) as Text;

		expect(label.data).toBe('a button');
		expect(data.get()).toContain('<button>a button</button>');
	});

	it('canonicalizes list attribute order so setData(getData()) remains stable', () => {
		const writer = new HtmlWriter();
		const doc = new ViewDocument();
		const ol = new ContainerElement(doc, 'ol');
		ol._setAttribute('style', 'list-style-type:lower-roman');
		ol._setAttribute('reversed', 'reversed');
		ol._setAttribute('start', '7');
		ol._setAttribute('data-editor-clone-legal-list', 'true');
		ol._setAttribute('class', 'legal-list');
		const li = new ContainerElement(doc, 'li');
		li._appendChild(new ViewText(doc, 'A'));
		ol._appendChild(li);
		const fragment = new ViewDocumentFragment();
		fragment._appendChild(ol);

		expect(writer.getHtml(fragment)).toBe(
			'<ol class="legal-list" data-editor-clone-legal-list="true" start="7" reversed="reversed" style="list-style-type:lower-roman"><li>A</li></ol>',
		);
	});
});

describe('HtmlDataProcessor', () => {
	it('toView parses HTML into a view fragment', () => {
		const processor = new HtmlDataProcessor();
		const fragment = processor.toView('<p>hello</p>');
		expect(fragment.childCount).toBe(1);
		const p = fragment.getChild(0) as ContainerElement;
		expect(p.name).toBe('p');
		expect((p.getChild(0) as ViewText).data).toBe('hello');
	});

	it('toData serializes view fragment to HTML', () => {
		const processor = new HtmlDataProcessor();
		const doc = new ViewDocument();
		const fragment = new ViewDocumentFragment();
		const p = new ContainerElement(doc, 'p');
		p._appendChild(new ViewText(doc, 'hi'));
		fragment._appendChild(p);
		expect(processor.toData(fragment)).toBe('<p>hi</p>');
	});

	it('toView preserves multiple root paragraphs', () => {
		const processor = new HtmlDataProcessor();
		const fragment = processor.toView('<p>a</p><p>b</p>');
		expect(fragment.childCount).toBe(2);
	});

	it('row 13690 / reference-editor#15130: toView preserves option children when select markup is explicitly allowed', () => {
		const processor = new HtmlDataProcessor({
			allowedTags: ['select', 'option'],
			allowedAttributes: ['value', 'selected'],
		});
		const fragment = processor.toView('<select><option value="a">A</option><option selected>B</option></select>');
		const select = fragment.getChild(0) as ContainerElement;
		const firstOption = select.getChild(0) as ContainerElement;
		const secondOption = select.getChild(1) as ContainerElement;

		expect(select.name).toBe('select');
		expect(firstOption.name).toBe('option');
		expect(firstOption.getAttribute('value')).toBe('a');
		expect((firstOption.getChild(0) as ViewText).data).toBe('A');
		expect((secondOption.getChild(0) as ViewText).data).toBe('B');
		expect(processor.toData(fragment)).toBe('<select><option value="a">A</option><option selected="">B</option></select>');
	});

	it('row 9769 / reference-editor#9345: toView treats terminal NBSP after br as a block filler', () => {
		const processor = new HtmlDataProcessor();
		const fragment = processor.toView('<p>A<br>&nbsp;</p>');
		const paragraph = fragment.getChild(0) as ContainerElement;

		expect(paragraph.childCount).toBe(2);
		expect((paragraph.getChild(0) as ViewText).data).toBe('A');
		expect((paragraph.getChild(1) as EmptyElement).name).toBe('br');
	});

	it('strips script tags via DOMPurify', () => {
		const processor = new HtmlDataProcessor();
		const fragment = processor.toView('<script>alert(1)</script><p>ok</p>');
		expect(fragment.childCount).toBe(1);
		expect((fragment.getChild(0) as ContainerElement).name).toBe('p');
	});

	it('row 7200 / reference-editor#5734: source HTML comments do not crash initial data parsing', () => {
		const processor = new HtmlDataProcessor();

		expect(() => processor.toView('<!----><p>text</p>')).not.toThrow();
		const fragment = processor.toView('<!----><p>text</p>');
		expect(fragment.childCount).toBe(1);
		expect((fragment.getChild(0) as ContainerElement).name).toBe('p');
	});

	it('neutralizes forbidden subresource URLs before DOM parsing', () => {
		const processor = new HtmlDataProcessor() as unknown as {
			_neutralizeForbiddenSubresourceUrls(html: string): string;
		};
		const html =
			'<iframe src="https://example.test/embed" srcdoc="<p>x</p>" title="embed"></iframe>' +
			'<object data="https://example.test/object"></object>' +
			'<embed src=https://example.test/embed>' +
			'<link href="https://example.test/style.css" rel="stylesheet">' +
			'<div data-url="https://example.test/source">safe metadata</div>';

		const sanitized = processor._neutralizeForbiddenSubresourceUrls(html);

		expect(sanitized).not.toContain(' src=');
		expect(sanitized).not.toContain(' srcdoc=');
		expect(sanitized).not.toContain(' data="https://example.test/object"');
		expect(sanitized).not.toContain(' href=');
		expect(sanitized).toContain('title="embed"');
		expect(sanitized).toContain('data-url="https://example.test/source"');
	});

	it('row 12698 / reference-editor#13556: explicitly enabled iframe ingest keeps safe iframe attributes', () => {
		const processor = new HtmlDataProcessor();
		processor.allowIframeElements(true);

		const fragment = processor.toView('<iframe src="about:blank" title="Demo"></iframe><p>ok</p>');

		expect((fragment.getChild(0) as ContainerElement).name).toBe('iframe');
		expect(processor.toData(fragment)).toBe('<iframe src="about:blank" title="Demo"></iframe><p>ok</p>');
	});

	it('preserves internal data attributes required for structured feature round-trips', () => {
		const processor = new HtmlDataProcessor();
		const fragment = processor.toView(
			'<p>Text<sup class="footnote-ref" data-footnote-id="fn-1">1</sup></p>' +
				'<section class="footnotes" data-editor-clone-footnotes="true"><ol><li data-footnote-id="fn-1"></li></ol></section>' +
				'<div class="page-break" data-editor-clone-page-break="true"></div>' +
				'<ol class="legal-list" data-editor-clone-legal-list="true"><li data-editor-clone-list-number="1">A</li></ol>',
		);
		const html = processor.toData(fragment);

		expect(html).toContain('data-footnote-id="fn-1"');
		expect(html).toContain('data-editor-clone-footnotes="true"');
		expect(html).toContain('data-editor-clone-page-break="true"');
		expect(html).toContain('data-editor-clone-legal-list="true"');
		expect(html).toContain('data-editor-clone-list-number="1"');
	});

	it('fallback sanitizer removes multiple dangerous attributes from one element', () => {
		const processor = new HtmlDataProcessor() as unknown as {
			_stripForbiddenNodes(root: Node): void;
		};
		const host = document.createElement('div');
		host.innerHTML = '<img onerror="alert(1)" onclick="alert(2)" src="javascript:alert(3)" alt="ok">';

		processor._stripForbiddenNodes(host);

		const img = host.querySelector('img')!;
		expect(img.getAttribute('onerror')).toBeNull();
		expect(img.getAttribute('onclick')).toBeNull();
		expect(img.getAttribute('src')).toBeNull();
		expect(img.getAttribute('alt')).toBe('ok');
	});

	it('row 11830 / reference-editor#12282: malformed pasted HTML with quoted font-family does not throw', () => {
		const processor = new HtmlDataProcessor();
		const html =
			'<span>Làm thế nào để giảm thiểu rủi ro?</span>' +
			'<span">' +
			'<p style="text-align: justify; font-family:Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif">Hy vọng</p>';

		expect(() => processor.toView(html)).not.toThrow();
		const fragment = processor.toView(html);
		const data = processor.toData(fragment);

		expect(data).toContain('Làm thế nào');
		expect(data).toContain('Hy vọng');
		expect(data).not.toContain('<span">');
	});
});

describe('DataController', () => {
	it('setData produces paragraph with text', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.init();
		dc.set('<p>hello</p>');

		const root = model.getRoot('main')!;
		expect(root.childCount).toBe(1);
		const paragraph = root.getChild(0) as Element;
		expect(paragraph.name).toBe('paragraph');
		expect((paragraph.getChild(0) as Text).data).toBe('hello');
	});

	it('getData returns serialized HTML', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p>hello</p>');
		expect(dc.get()).toBe('<p>hello</p>');
	});

	it('row 14283 / reference-editor#16083: getData appends downcast children inside template elements', () => {
		const { model, conversion } = createControllerTestStack();
		model.schema.register('container', { inheritAllFrom: '$block' });
		conversion.for('upcast').elementToElement({ view: 'template', model: 'container' });
		conversion.for('dataDowncast').elementToElement({ view: 'template', model: 'container' });
		const dc = new DataController(model, conversion);

		dc.set('<template><p>foo</p></template>');

		expect(dc.get()).toBe('<template><p>foo</p></template>');
	});

	it('setData with empty string clears the model', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p>x</p>');
		dc.set('');
		expect(model.getRoot('main')!.isEmpty).toBe(true);
		expect(dc.get()).toBe('');
	});

	it('setData clears markers from the replaced root before removing old content', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p>commented</p>');
		const paragraph = model.getRoot('main')!.getChild(0) as Element;

		model.change(writer => {
			writer.addMarker('comment:stale', {
				range: new Range(
					Position.fromParentAndOffset(paragraph, 0),
					Position.fromParentAndOffset(paragraph, 3),
				),
				usingOperation: true,
				affectsData: true,
			});
		});

		dc.set('<p>fresh</p>');

		expect(model.markers.has('comment:stale')).toBe(false);
		expect(dc.get()).toBe('<p>fresh</p>');
	});

	it('script-only input produces empty model', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<script>alert(1)</script>');
		expect(model.getRoot('main')!.isEmpty).toBe(true);
	});

	it('marks set batch as non-undoable', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p>a</p>');
		const undoable = model.history.getUndoableOperations();
		expect(undoable.length).toBe(0);
	});

	it('loads plain paragraph batches without invoking the DOM data processor', () => {
		const { model, conversion } = createControllerTestStack();
		const originalDomParser = globalThis.DOMParser;
		let parseCalls = 0;
		globalThis.DOMParser = class {
			parseFromString(): Document {
				parseCalls += 1;
				throw new Error('DOMParser should not be called for literal paragraphs');
			}
		} as typeof DOMParser;
		const dc = new DataController(model, conversion);

		try {
			expect(() => dc.set('<p>alpha</p><p>中文 beta</p>')).not.toThrow();
			expect(model.getRoot('main')!.childCount).toBe(2);
			expect(parseCalls).toBe(0);
		} finally {
			globalThis.DOMParser = originalDomParser;
		}
	});

	it('does not bypass custom data processors for plain paragraph batches', () => {
		const { model, conversion } = createControllerTestStack();
		let parsedInput: string | null = null;
		const htmlProcessor = new HtmlDataProcessor();
		const customProcessor: DataProcessor = {
			toView(data: string) {
				parsedInput = data;
				return htmlProcessor.toView('<p>processed by custom processor</p>');
			},
			toData(viewFragment) {
				return htmlProcessor.toData(viewFragment);
			},
			registerRawContentMatcher(matcher) {
				htmlProcessor.registerRawContentMatcher(matcher);
			},
			useFillerType(type) {
				htmlProcessor.useFillerType(type);
			},
		};
		const dc = new DataController(model, conversion, customProcessor);

		dc.set('<p>alpha</p>');

		expect(parsedInput).toBe('<p>alpha</p>');
		expect(dc.get()).toBe('<p>processed by custom processor</p>');
	});

	it('enforces node limits on the plain paragraph fast path', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion, undefined, { inputLimits: { maxHtmlNodes: 1 } });

		expect(() => dc.set('<p>one</p><p>two</p>')).toThrow(/Data input exceeds the configured complexity limit/);
	});

	it('keeps entity-bearing paragraphs on the sanitized processor path', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);

		dc.set('<p>a &amp; b</p>');

		expect(dc.get()).toBe('<p>a &amp; b</p>');
	});

	it('plain paragraph setData emits a bulk reset instead of per-node insert operations', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		let operationCount = 0;
		model.on('change:data', (_info, payload) => {
			operationCount = payload.operations.length;
		});

		dc.set('<p>one</p><p>two</p><p>three</p>');

		expect(operationCount).toBe(1);
	});

	it('setData collapses selection at end of root content', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p>hello</p>');

		const pos = model.selection.getFirstPosition()!;
		const root = model.getRoot('main')!;
		const firstBlock = root.getChild(0)!;
		expect(pos.parent).toBe(firstBlock);
		expect(pos.offset).toBe(firstBlock.maxOffset);
	});

	it('round-trips nbsp', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p>&nbsp;</p>');
		expect(dc.get()).toBe('<p>&nbsp;</p>');
	});

	it('row 14470 / reference-editor#16398: round-trips en and em space entities', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p>&ensp;&emsp;</p>');
		expect(dc.get()).toBe('<p>&ensp;&emsp;</p>');
	});

	it('row 14411 / reference-editor#16299: serializes soft hyphens as visible &shy; entities', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p>Donau&shy;dampfschiff</p>');
		expect(dc.get()).toBe('<p>Donau&shy;dampfschiff</p>');
	});

	it('toView / toData shortcuts delegate to processor', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const fragment = dc.toView('<p>x</p>');
		expect(fragment.childCount).toBe(1);
		expect(dc.toData(fragment)).toBe('<p>x</p>');
	});

	it('row 10759 / reference-editor#10794: toModel converts data to a detached model fragment without replacing the document', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p>keep</p>');

		const fragment = dc.toModel('<p>x</p><p>y</p>');

		expect(fragment.childCount).toBe(2);
		expect((fragment.getChild(0) as Element).name).toBe('paragraph');
		expect(((fragment.getChild(0) as Element).getChild(0) as Text).data).toBe('x');
		expect(dc.get()).toBe('<p>keep</p>');
	});
});

describe('EditingController', () => {
	it('creates view document and exposes mapper + dispatcher', () => {
		const { model, conversion } = createControllerTestStack();
		const ec = new EditingController(model, conversion);
		expect(ec.view).toBeInstanceOf(ViewDocument);
		expect(ec.mapper).toBe(conversion.mapper);
		expect(ec.downcastDispatcher).toBe(conversion.editingDowncast);
		expect(ec.view.getRoot('main')).toBeDefined();
	});

	it('model change updates view and DOM snapshot', () => {
		const { model, conversion } = createControllerTestStack();
		const ec = new EditingController(model, conversion);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);

		const domConverter = new DomConverter(ec.view);
		const renderer = new Renderer(domConverter, ec.view);
		ec.view.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('typed', p);
		});

		const viewRoot = ec.view.getRoot('main')!;
		expect(viewRoot.childCount).toBe(1);
		expect(((viewRoot.getChild(0) as ContainerElement).getChild(0) as ViewText).data).toBe('typed');
		expect(domRoot.textContent).toContain('typed');

		document.body.removeChild(domRoot);
		ec.destroy();
	});

	it('setData then model mutation reflects in editing view', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const ec = new EditingController(model, conversion);
		dc.set('<p>hello</p>');
		ec.init();

		model.change(w => {
			const p = model.getRoot('main')!.getChild(0) as Element;
			w.appendText(' world', p);
		});

		const viewRoot = ec.view.getRoot('main')!;
		const viewP = viewRoot.getChild(0) as ContainerElement;
		const viewText = [...viewP.getChildren()].map(c => (c as ViewText).data).join('');
		expect(viewText).toBe('hello world');
		ec.destroy();
	});

	it('setData uses one full-root render instead of replaying a large incremental diff', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const ec = new EditingController(model, conversion);
		const originalConvertChanges = conversion.editingDowncast.convertChanges;
		let incrementalBatches = 0;
		conversion.editingDowncast.convertChanges = ((...args: Parameters<typeof originalConvertChanges>) => {
			incrementalBatches += 1;
			return originalConvertChanges.apply(conversion.editingDowncast, args);
		}) as typeof originalConvertChanges;

		try {
			dc.set('<p>one</p><p>two</p><p>three</p>');

			expect(incrementalBatches).toBe(0);
			expect(ec.view.getRoot('main')!.childCount).toBe(3);

			model.change(writer => {
				const paragraph = model.getRoot('main')!.getChild(0) as Element;
				writer.appendText('!', paragraph);
			});

			expect(incrementalBatches).toBe(1);
		} finally {
			conversion.editingDowncast.convertChanges = originalConvertChanges;
			ec.destroy();
		}
	});

	it('setData full-root render unbinds stale mapper entries from the replaced view tree', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const ec = new EditingController(model, conversion);

		dc.set('<p>old</p>');
		const oldParagraph = model.getRoot('main')!.getChild(0) as Element;
		const oldViewParagraph = ec.view.getRoot('main')!.getChild(0) as ContainerElement;
		expect(conversion.mapper.hasModelBinding(oldParagraph)).toBe(true);
		expect(conversion.mapper.hasViewBinding(oldViewParagraph)).toBe(true);

		dc.set('<p>new</p>');

		expect(conversion.mapper.hasModelBinding(oldParagraph)).toBe(false);
		expect(conversion.mapper.hasViewBinding(oldViewParagraph)).toBe(false);
		expect(ec.view.getRoot('main')!.childCount).toBe(1);
		expect(((ec.view.getRoot('main')!.getChild(0) as ContainerElement).getChild(0) as ViewText).data).toBe(
			'new',
		);
		ec.destroy();
	});

	it('row 10668 / reference-editor#10659: reconvertItem refreshes editing view without model mutations', () => {
		const { model, conversion } = createControllerTestStack();
		let flavor = 'old';
		conversion.editingDowncast.onInsert(
			'paragraph',
			(_info, data, api) => {
				if (!(data.item instanceof Element)) return;
				if (!api.consumable.consume(data.item, 'name')) return;
				const viewElement = api.writer.createContainerElement('p', { 'data-flavor': flavor });
				api.mapper.bindElements(data.item, viewElement);
				api.convertChildren(data.item, viewElement);
			},
			'high',
		);
		const ec = new EditingController(model, conversion);
		let modelChangeCount = 0;
		model.on('change:data', () => {
			modelChangeCount += 1;
		});

		model.change(writer => {
			const paragraph = writer.createElement('paragraph');
			writer.append(paragraph, model.getRoot('main')!);
			writer.insertText('body', paragraph, 0);
		});
		expect((ec.view.getRoot('main')!.getChild(0) as ContainerElement).getAttribute('data-flavor')).toBe('old');

		flavor = 'new';
		const paragraph = model.getRoot('main')!.getChild(0) as Element;
		ec.reconvertItem(paragraph);

		const viewParagraph = ec.view.getRoot('main')!.getChild(0) as ContainerElement;
		expect(viewParagraph.getAttribute('data-flavor')).toBe('new');
		expect((viewParagraph.getChild(0) as ViewText).data).toBe('body');
		expect(modelChangeCount).toBe(1);
		ec.destroy();
	});

	it('row 10668 / reference-editor#10659: reconvertMarker refreshes marker downcast without writer.updateMarker', () => {
		const { model, conversion } = createControllerTestStack();
		let label = 'old';
		conversion.for('editingDowncast').markerToElement({
			model: 'comment',
			view: (_data, { writer }) => writer.createContainerElement('comment-start', { 'data-label': label }),
		});
		const ec = new EditingController(model, conversion);

		model.change(writer => {
			const paragraph = writer.createElement('paragraph');
			writer.append(paragraph, model.getRoot('main')!);
			writer.insertText('body', paragraph, 0);
			writer.addMarker('comment:1', {
				range: new Range(
					Position.fromParentAndOffset(paragraph, 0),
					Position.fromParentAndOffset(paragraph, 4),
				),
				usingOperation: true,
			});
		});

		const initialParagraph = ec.view.getRoot('main')!.getChild(0) as ContainerElement;
		expect((initialParagraph.getChild(0) as ContainerElement).getAttribute('data-label')).toBe('old');

		label = 'new';
		ec.reconvertMarker('comment:1');

		const viewParagraph = ec.view.getRoot('main')!.getChild(0) as ContainerElement;
		const markerElements = [...viewParagraph.getChildren()].filter(
			child => child instanceof ContainerElement && child.name === 'comment-start',
		);
		expect(markerElements).toHaveLength(1);
		expect((markerElements[0] as ContainerElement).getAttribute('data-label')).toBe('new');
		ec.destroy();
	});

	it('destroy cleans up', () => {
		const { model, conversion } = createControllerTestStack();
		const ec = new EditingController(model, conversion);
		ec.destroy();
	});
});

describe('DataController round-trip fixtures', () => {
	const fixtureDir = join(import.meta.dirname, '../../../../tests/fixtures/round-trip');
	const fixtures = readdirSync(fixtureDir)
		.filter(f => f.endsWith('.html'))
		.sort();

	it('has at least 30 fixture files', () => {
		expect(fixtures.length).toBeGreaterThanOrEqual(30);
	});

	const processorRoundTrip = new Set([
		'04-strong.html',
		'05-br.html',
		'31-aria-widget.html',
		'32-lang-dir.html',
		'33-tabindex.html',
	]);

	for (const file of fixtures) {
		it(`round-trips ${file}`, () => {
			const input = readFileSync(join(fixtureDir, file), 'utf8').trim();
			if (processorRoundTrip.has(file)) {
				const processor = new HtmlDataProcessor();
				const output = processor.toData(processor.toView(input));
				expect(normalizeHtml(output)).toBe(normalizeHtml(input));
				if (file === '31-aria-widget.html') {
					expect(output).toContain('role="img"');
					expect(output).toContain('aria-label="Widget"');
				}
				if (file === '32-lang-dir.html') {
					expect(output).toContain('lang="zh-CN"');
					expect(output).toContain('dir="rtl"');
				}
				if (file === '33-tabindex.html') {
					expect(output).toContain('tabindex="0"');
				}
				return;
			}
			const { model, conversion } = createControllerTestStack();
			const dc = new DataController(model, conversion);
			dc.set(input);
			const output = dc.get();
			expect(normalizeHtml(output)).toBe(normalizeHtml(input));
		});
	}
});
