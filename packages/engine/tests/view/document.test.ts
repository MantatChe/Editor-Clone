// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from 'vitest';
import { EditorCloneError } from '@editor-clone/utils';
import {
	ViewDocument,
	ViewDocumentFragment,
	ViewText,
	ContainerElement,
	AttributeElement,
	EmptyElement,
	UIElement,
	EditableElement,
	ViewPosition,
	ViewRange,
	ViewSelection,
	DomConverter,
	Renderer,
	Observer,
	KeyObserver,
	MouseObserver,
	FocusObserver,
	InputObserver,
	CompositionObserver,
	TouchObserver,
	MobileSelectionObserver,
	SelectionObserver,
	MutationObserver,
	TreeWalker,
	readNativeSelectionToViewSelection,
	Matcher,
	DowncastWriter,
} from '../../src/view/index.js';

describe('ViewDocument', () => {
	it('creates and retrieves roots', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		expect(root).toBeInstanceOf(EditableElement);
		expect(root.name).toBe('div');
		expect(doc.getRoot('main')).toBe(root);
		expect(doc.getRoot('nonexistent')).toBeUndefined();
	});

	it('fires change event on mutation', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		let fired = false;
		doc.on('change', () => {
			fired = true;
		});
		doc.change(w => {
			const text = w.createText('hello');
			w.append(root, text);
		});
		expect(fired).toBe(true);
	});

	it('marks nodes dirty on insertion', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		const text = new ViewText(doc, 'test');
		doc.change(w => w.append(root, text));
		const dirty = doc._drainDirty();
		expect(dirty.children.length).toBeGreaterThanOrEqual(1);
	});

	it('B4: Writer marks PARENT (not the inserted child) for children sync', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		doc.change(w => {
			const t = w.createText('x');
			w.append(root, t);
		});
		const dirty = doc._drainDirty();
		// The root must be in the children-dirty set (because its child list
		// changed). The text node itself must NOT — children sync can't do
		// anything sensible for a text leaf.
		expect(dirty.children).toContain(root);
		for (const node of dirty.children) {
			expect(node).not.toBeInstanceOf(ViewText);
		}
	});

	it('B4: Writer marks parent on remove, too', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		const t = doc.change(w => {
			const text = w.createText('x');
			w.append(root, text);
			return text;
		});
		doc._drainDirty();
		doc.change(w => w.remove(t));
		const dirty = doc._drainDirty();
		expect(dirty.children).toContain(root);
	});

	it('row 14283 / reference-editor#16083: DomConverter appends template children into template.content', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const template = new ContainerElement(doc, 'template');
		const paragraph = new ContainerElement(doc, 'p');
		paragraph._appendChild(new ViewText(doc, 'foo'));
		template._appendChild(paragraph);

		const domTemplate = converter.viewToDom(template, document) as HTMLTemplateElement;

		expect(domTemplate.childNodes).toHaveLength(0);
		expect(domTemplate.content.childNodes).toHaveLength(1);
		expect(domTemplate.innerHTML).toBe('<p>foo</p>');
	});

	it('row 15358 / reference-editor#18099: ViewElement.getStyle can return either one property or the full style map', () => {
		const doc = new ViewDocument();
		const paragraph = new ContainerElement(doc, 'p');
		paragraph._setAttribute('style', 'color: red; font-size: 12px; --token: a:b');

		expect(paragraph.getStyle('color')).toBe('red');
		expect(paragraph.getStyle('font-size')).toBe('12px');
		expect(paragraph.getStyle()).toEqual({
			color: 'red',
			'font-size': '12px',
			'--token': 'a:b',
		});
	});

	it('row 15369 / reference-editor#18123: DomConverter ignores stale DOM-to-view bindings after content replacement', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const root = doc.createRoot('main');
		const staleParagraph = new ContainerElement(doc, 'p');
		staleParagraph._appendChild(new ViewText(doc, 'before'));
		root._appendChild(staleParagraph);

		const domRoot = converter.viewToDom(root, document) as HTMLElement;
		const staleDomParagraph = domRoot.querySelector('p')!;
		root._removeChildren(0, 1);

		expect(converter.findCorrespondingViewNode(staleDomParagraph)).toBeNull();
	});

	it('row 15384 / reference-editor#18146: DomConverter exposes the DOM document used by live editable roots', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const root = doc.createRoot('main');

		converter.viewToDom(root, document);

		expect(converter.domDocument).toBe(document);
	});

	it('M6: Observer.observe() auto-enables', () => {
		const doc = new ViewDocument();
		const obs = new KeyObserver(doc);
		expect(obs.isEnabled).toBe(false);
		const div = document.createElement('div');
		document.body.appendChild(div);
		obs.observe(div);
		expect(obs.isEnabled).toBe(true);
		obs.destroy();
		document.body.removeChild(div);
	});

	it('M5: MutationObserver respects isEnabled', () => {
		const doc = new ViewDocument();
		const obs = new MutationObserver(doc);
		const div = document.createElement('div');
		document.body.appendChild(div);
		obs.observe(div);
		obs.disable();
		let fired = false;
		obs.on('mutation', () => {
			fired = true;
		});
		div.setAttribute('data-foo', 'bar');
		// Native MutationObserver is async; flush microtasks.
		return Promise.resolve().then(() => {
			expect(fired).toBe(false);
			obs.destroy();
			document.body.removeChild(div);
		});
	});

	it('enqueueChange defers writes', () => {
		const doc = new ViewDocument();
		doc.createRoot('main');
		const order: string[] = [];
		doc.change(() => {
			order.push('outer');
			doc.enqueueChange(() => order.push('inner'));
		});
		expect(order).toEqual(['outer', 'inner']);
	});

	it('adds and retrieves observers', () => {
		const doc = new ViewDocument();
		const obs = new KeyObserver(doc);
		doc.addObserver(obs);
		const observers = [...doc.getObservers()];
		expect(observers).toHaveLength(1);
		expect(observers[0]).toBe(obs);
		doc.removeObserver(obs);
		expect([...doc.getObservers()]).toHaveLength(0);
	});

	it('row 10731 / reference-editor#10752 and row 10740 / reference-editor#10770: MouseObserver exposes view target and bubbling path for DOM mouse events', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		const domConverter = new DomConverter(doc);
		const renderer = new Renderer(domConverter, doc);
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);
		const paragraph = doc.change(writer => {
			const p = writer.createContainerElement('p');
			writer.append(root, p);
			writer.append(p, writer.createText('click me'));
			return p;
		});
		renderer.render();
		const observer = new MouseObserver(doc);
		observer.observe(domRoot);
		let payload: unknown = null;
		doc.on('click', (_info, _domEvent, data) => {
			payload = data;
		});
		let contextMenuPayload: unknown = null;
		doc.on('contextmenu', (_info, _domEvent, data) => {
			contextMenuPayload = data;
		});

		domRoot.querySelector('p')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
		domRoot.querySelector('p')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));

		expect(payload).toMatchObject({
			viewTarget: paragraph,
			currentTarget: root,
		});
		expect((payload as { propagationPath: unknown[] }).propagationPath).toEqual([paragraph, root]);
		expect(contextMenuPayload).toMatchObject({
			viewTarget: paragraph,
			currentTarget: root,
		});
		observer.destroy();
		document.body.removeChild(domRoot);
	});

	it('deduplicates observers by concrete observer kind', () => {
		const doc = new ViewDocument();
		const first = new FocusObserver(doc);
		const duplicate = new FocusObserver(doc);

		doc.addObserver(first);
		doc.addObserver(duplicate);

		expect([...doc.getObservers()]).toEqual([first]);
		expect(doc.getObserver(FocusObserver)).toBe(first);
	});
});

describe('ViewWriter', () => {
	it('creates container element and appends to root', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		doc.change(w => {
			const p = w.createContainerElement('p');
			w.append(root, p);
			const t = w.createText('hello');
			w.append(p, t);
		});
		expect(root.childCount).toBe(1);
		const p = root.getChild(0) as ContainerElement;
		expect(p).toBeInstanceOf(ContainerElement);
		expect(p.name).toBe('p');
		expect(p.childCount).toBe(1);
	});

	it('creates attribute element with priority', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		let strong: AttributeElement | null = null;
		doc.change(w => {
			strong = w.createAttributeElement('strong', 10);
			w.append(root, strong);
		});
		expect(strong!._priority).toBe(10);
	});

	it('row 11462 / reference-editor#11764: DowncastWriter rejects mutating AttributeElement attributes after creation', () => {
		const writer = new DowncastWriter();
		const link = writer.createAttributeElement('a', 5, { href: 'https://example.com' });

		expect(() => writer.setAttribute(link, 'data-foo', 'bar')).toThrow(EditorCloneError);
		expect(link.getAttribute('data-foo')).toBeUndefined();
	});

	it('row 7261 / reference-editor#5797: attribute element priority 0 is preserved', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		let span: AttributeElement | null = null;
		doc.change(w => {
			span = w.createAttributeElement('span', 0);
			w.append(root, span);
		});

		expect(span!._priority).toBe(0);
	});

	it('creates all element types', () => {
		const doc = new ViewDocument();
		doc.change(w => {
			expect(w.createEmptyElement('br')).toBeInstanceOf(EmptyElement);
			expect(w.createUIElement('span')).toBeInstanceOf(UIElement);
			expect(w.createEditableElement('div')).toBeInstanceOf(EditableElement);
			expect(w.createText('hi')).toBeInstanceOf(ViewText);
		});
	});

	it('creates positions', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		doc.change(w => {
			const t = w.createText('abc');
			w.append(root, t);
			const posBefore = w.createPositionBefore(t);
			const posAfter = w.createPositionAfter(t);
			expect(posBefore.offset).toBe(0);
			expect(posAfter.offset).toBe(3);
		});
	});

	it('removes nodes', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		let t: ViewText | null = null;
		doc.change(w => {
			const p = w.createContainerElement('p');
			w.append(root, p);
			t = w.createText('xyz');
			w.append(p, t);
		});
		expect(root.childCount).toBe(1);
		doc.change(w => {
			w.remove(t!);
		});
		const p = root.getChild(0) as ContainerElement;
		expect(p.childCount).toBe(0);
	});
});

describe('DomConverter', () => {
	it('row 10078 / reference-editor#9801 exposes a complete HTML block element list', () => {
		const blockNames = [
			'address',
			'article',
			'aside',
			'blockquote',
			'details',
			'div',
			'figure',
			'footer',
			'header',
			'main',
			'nav',
			'ol',
			'p',
			'pre',
			'section',
			'table',
			'ul',
		];

		for (const name of blockNames) {
			expect(DomConverter.blockElements).toContain(name);
			expect(DomConverter.isBlockElement(name)).toBe(true);
		}
		expect(DomConverter.isBlockElement('span')).toBe(false);
	});

	it('converts ViewText to DOM text node', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const viewText = new ViewText(doc, 'hello');
		const domNode = converter.viewToDom(viewText);
		expect(domNode.nodeType).toBe(3);
		expect(domNode.textContent).toBe('hello');
	});

	it('converts ContainerElement to DOM element with children', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const p = new ContainerElement(doc, 'p');
		const t = new ViewText(doc, 'world');
		p._appendChild(t);
		const domNode = converter.viewToDom(p);
		expect(domNode.nodeType).toBe(1);
		expect((domNode as HTMLElement).tagName.toLowerCase()).toBe('p');
		expect(domNode.textContent).toBe('world');
	});

	it('row 9039 skips invalid attribute names instead of crashing DOM sync', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const iframe = new ContainerElement(doc, 'iframe');
		iframe._setAttribute('allow', 'autoplay; encrypted-media');
		iframe._setAttribute('picture-in-picture"', 'true');

		let domNode: Node | null = null;
		expect(() => {
			domNode = converter.viewToDom(iframe);
		}).not.toThrow();

		expect((domNode as HTMLElement).getAttribute('allow')).toBe('autoplay; encrypted-media');
		expect((domNode as HTMLElement).hasAttribute('picture-in-picture"')).toBe(false);
		expect((domNode as HTMLElement).getAttribute('data-editor-clone-unsafe-attribute-picture-in-picture-22')).toBe(
			'true',
		);
	});

	it('row 10763 / reference-editor#10801 prefixes unsafe editing-view attributes instead of installing active DOM attributes', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const link = new ContainerElement(doc, 'a');
		link._setAttribute('href', 'javascript:alert(1)');
		link._setAttribute('onclick', 'alert(1)');
		link._appendChild(new ViewText(doc, 'unsafe'));

		const domNode = converter.viewToDom(link) as HTMLElement;

		expect(domNode.hasAttribute('href')).toBe(false);
		expect(domNode.hasAttribute('onclick')).toBe(false);
		expect(domNode.getAttribute('data-editor-clone-unsafe-attribute-href')).toBe('javascript:alert(1)');
		expect(domNode.getAttribute('data-editor-clone-unsafe-attribute-onclick')).toBe('alert(1)');
	});

	it('row 11556 / reference-editor#11879 renders explicitly allowed unsafe attributes on downcast elements', () => {
		const doc = new ViewDocument();
		const writer = new DowncastWriter(doc);
		const converter = new DomConverter(doc);
		const link = writer.createAttributeElement(
			'a',
			5,
			{ href: 'https://example.test', onclick: 'window.trackClick()' },
			{ renderUnsafeAttributes: ['onclick'] },
		);
		link._appendChild(new ViewText(doc, 'tracked'));

		const domNode = converter.viewToDom(link) as HTMLElement;

		expect(domNode.getAttribute('href')).toBe('https://example.test');
		expect(domNode.getAttribute('onclick')).toBe('window.trackClick()');
		expect(domNode.hasAttribute('data-editor-clone-unsafe-attribute-onclick')).toBe(false);
	});

	it('converts EditableElement to DOM with contenteditable', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const editable = new EditableElement(doc, 'div');
		const domNode = converter.viewToDom(editable) as HTMLElement;
		expect(domNode.getAttribute('contenteditable')).toBe('true');
	});

	it('domToView converts DOM text node back', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const domText = document.createTextNode('test');
		const viewNode = converter.domToView(domText);
		expect(viewNode).toBeInstanceOf(ViewText);
		expect((viewNode as ViewText).data).toBe('test');
	});

	it('domToView converts DOM element back', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const div = document.createElement('p');
		div.textContent = 'hello';
		const viewNode = converter.domToView(div);
		expect(viewNode).toBeInstanceOf(ContainerElement);
		expect((viewNode as ContainerElement).childCount).toBe(1);
	});

	it('_isFillerBr detects filler <br> using project-specific attribute', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const br = document.createElement('br');
		br.setAttribute('data-editor-clone-filler', 'true');
		expect(converter._isFillerBr(br)).toBe(true);
	});

	it('B5: foreign data-editor-filler attribute is NOT treated as our filler', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const br = document.createElement('br');
		br.setAttribute('data-editor-filler', 'true');
		expect(converter._isFillerBr(br)).toBe(false);
	});

	it('B3: viewToDom binds _domText / _domElement back to view nodes', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const text = new ViewText(doc, 'hello');
		const para = new ContainerElement(doc, 'p');
		para._appendChild(text);

		const domEl = converter.viewToDom(para) as HTMLElement;
		expect(text._domText).not.toBeNull();
		expect(text._domText!.data).toBe('hello');
		expect(para._domElement).toBe(domEl);
	});

	it('M4: domToView returns EmptyElement for void tags', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const br = document.createElement('br');
		const v = converter.domToView(br);
		expect(v).toBeInstanceOf(EmptyElement);
	});

	it('M4: domToView returns EditableElement for [contenteditable]', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const div = document.createElement('div');
		div.setAttribute('contenteditable', 'true');
		const v = converter.domToView(div);
		expect((v as { name: string }).name).toBe('div');
		expect(v?.constructor.name).toBe('EditableElement');
	});
});

describe('Renderer', () => {
	it('attaches to DOM element without error', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const div = document.createElement('div');
		renderer.attachTo(div);
		renderer.render();
	});

	it('row 14567 / reference-editor#16561: destroying a renderer after the DOM root disappeared is a no-op', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const div = document.createElement('div');
		div.setAttribute('contenteditable', 'true');
		div.setAttribute('data-external', 'removed-by-framework');
		document.body.appendChild(div);
		root._domElement = div;
		renderer.attachTo(div);
		doc.attachRenderer(renderer);
		div.remove();

		expect(() => renderer.destroy()).not.toThrow();
		expect(doc._getRenderer()).toBeNull();
	});

	it('B1/M7: isComposing flag is read from ViewDocument', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		expect(renderer.isComposing).toBe(false);
		doc._setComposing(true);
		expect(renderer.isComposing).toBe(true);
		doc._setComposing(false);
		expect(renderer.isComposing).toBe(false);
	});

	it('M1: ViewDocument.change() triggers renderer.render()', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		doc.change(writer => {
			const p = writer.createContainerElement('p');
			writer.append(root, p);
			writer.append(p, writer.createText('hi'));
		});

		expect(domRoot.querySelector('p')).not.toBeNull();
		expect(domRoot.textContent).toContain('hi');
		document.body.removeChild(domRoot);
	});

	it('renders adjacent spaces across inline element boundaries with a non-breaking DOM space', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		doc.change(writer => {
			const paragraph = writer.createContainerElement('p');
			const strong = writer.createAttributeElement('strong', 10);
			writer.append(paragraph, writer.createText('x '));
			writer.append(strong, writer.createText(' y'));
			writer.append(paragraph, strong);
			writer.append(root, paragraph);
		});

		expect(domRoot.textContent).toBe('x \u00A0y');
		expect(domRoot.innerHTML).toContain('<strong>&nbsp;y</strong>');

		renderer.destroy();
		document.body.removeChild(domRoot);
	});

	it('scrolls a focused collapsed selection into view after rendering it to the DOM', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let target: ContainerElement | null = null;
		doc.change(writer => {
			for (let index = 0; index < 40; index += 1) {
				const paragraph = writer.createContainerElement('p');
				writer.append(paragraph, writer.createText(`Line ${index}`));
				writer.append(root, paragraph);
				if (index === 39) target = paragraph;
			}
		});
		expect(target).not.toBeNull();

		const scrollCalls: ScrollIntoViewOptions[] = [];
		const originalScrollIntoView = Element.prototype.scrollIntoView;
		Element.prototype.scrollIntoView = function scrollIntoView(options?: boolean | ScrollIntoViewOptions): void {
			if (this === (target as ContainerElement)._domElement) {
				scrollCalls.push(typeof options === 'object' && options ? options : {});
			}
		};

		try {
			domRoot.focus();
			const viewSelection = new ViewSelection();
			viewSelection._setTo(
				new ViewPosition(target!, target!.maxOffset),
				new ViewPosition(target!, target!.maxOffset),
				false,
			);
			doc.selection._setSelection(viewSelection);

			renderer.render();

			expect(scrollCalls).toContainEqual({ block: 'nearest', inline: 'nearest' });
		} finally {
			Element.prototype.scrollIntoView = originalScrollIntoView;
			renderer.destroy();
			document.body.removeChild(domRoot);
		}
	});

	it('row 6918 / reference-editor#4536: renderer does not rewrite an already equal native selection', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let paragraph: ContainerElement | null = null;
		let text: ViewText | null = null;
		doc.change(writer => {
			paragraph = writer.createContainerElement('p');
			text = writer.createText('abcd');
			writer.append(paragraph, text);
			writer.append(root, paragraph);
		});

		const nativeSelection = window.getSelection()!;
		const nativeRange = document.createRange();
		nativeRange.setStart(text!._domText!, 2);
		nativeRange.setEnd(text!._domText!, 2);
		nativeSelection.removeAllRanges();
		nativeSelection.addRange(nativeRange);
		domRoot.focus();

		const viewSelection = new ViewSelection();
		viewSelection._setTo(new ViewPosition(paragraph!, 2), new ViewPosition(paragraph!, 2), false);
		doc.selection._setSelection(viewSelection);
		const setBaseAndExtentSpy = vi.spyOn(nativeSelection, 'setBaseAndExtent');

		renderer.render();

		expect(setBaseAndExtentSpy).not.toHaveBeenCalled();
		setBaseAndExtentSpy.mockRestore();
		renderer.destroy();
		document.body.removeChild(domRoot);
	});

	it('row 14993 / reference-editor#17326: renderer tolerates a focused editable whose window selection is temporarily unavailable', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let paragraph!: ContainerElement;
		doc.change(writer => {
			paragraph = writer.createContainerElement('p');
			writer.append(paragraph, writer.createText('hidden iframe selection'));
			writer.append(root, paragraph);
		});

		const viewSelection = new ViewSelection();
		viewSelection._setTo(
			new ViewPosition(paragraph, paragraph.maxOffset),
			new ViewPosition(paragraph, paragraph.maxOffset),
			false,
		);
		doc.selection._setSelection(viewSelection);
		domRoot.focus();

		const selectionSpy = vi.spyOn(window, 'getSelection').mockReturnValue(null);
		try {
			expect(() => renderer.render()).not.toThrow();
			expect(selectionSpy).toHaveBeenCalled();
		} finally {
			selectionSpy.mockRestore();
			renderer.destroy();
			document.body.removeChild(domRoot);
		}
	});

	it('scrolls the empty block, not its filler, for a focused collapsed selection at document end (#483)', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let target: ContainerElement | null = null;
		doc.change(writer => {
			const paragraph = writer.createContainerElement('p');
			writer.append(root, paragraph);
			target = paragraph;
		});
		expect(target).not.toBeNull();

		const scrollCalls: ScrollIntoViewOptions[] = [];
		const fillerScrollCalls: ScrollIntoViewOptions[] = [];
		const originalScrollIntoView = Element.prototype.scrollIntoView;
		Element.prototype.scrollIntoView = function scrollIntoView(options?: boolean | ScrollIntoViewOptions): void {
			if (this === (target as ContainerElement)._domElement) {
				scrollCalls.push(typeof options === 'object' && options ? options : {});
			}
			if ((this as Element).hasAttribute('data-editor-clone-filler')) {
				fillerScrollCalls.push(typeof options === 'object' && options ? options : {});
			}
		};

		try {
			domRoot.focus();
			const viewSelection = new ViewSelection();
			viewSelection._setTo(new ViewPosition(target!, 0), new ViewPosition(target!, 0), false);
			doc.selection._setSelection(viewSelection);

			renderer.render();

			expect(fillerScrollCalls).toEqual([]);
			expect(scrollCalls).toContainEqual({ block: 'nearest', inline: 'nearest' });
		} finally {
			Element.prototype.scrollIntoView = originalScrollIntoView;
			renderer.destroy();
			document.body.removeChild(domRoot);
		}
	});

	it('row 12761 / reference-editor#13688: scrollToTheSelection can force-align a visible selection to the top', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let target: ContainerElement | null = null;
		doc.change(writer => {
			const paragraph = writer.createContainerElement('p');
			writer.append(paragraph, writer.createText('Visible caret'));
			writer.append(root, paragraph);
			target = paragraph;
		});
		expect(target).not.toBeNull();

		Object.defineProperties(domRoot, {
			offsetHeight: { configurable: true, value: 100 },
			clientHeight: { configurable: true, value: 100 },
			offsetWidth: { configurable: true, value: 100 },
			clientWidth: { configurable: true, value: 100 },
		});
		domRoot.getBoundingClientRect = () =>
			({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }) as DOMRect;
		(target!._domElement as HTMLElement).getBoundingClientRect = () =>
			({ left: 0, top: 30, right: 80, bottom: 50, width: 80, height: 20 }) as DOMRect;
		domRoot.scrollTop = 20;

		const viewSelection = new ViewSelection();
		viewSelection._setTo(
			new ViewPosition(target!, target!.maxOffset),
			new ViewPosition(target!, target!.maxOffset),
			false,
		);
		doc.selection._setSelection(viewSelection);

		try {
			expect(doc.scrollToTheSelection()).toBe(false);
			expect(domRoot.scrollTop).toBe(20);
			expect(doc.scrollToTheSelection({ forceScroll: true, alignToTop: true })).toBe(true);
			expect(domRoot.scrollTop).toBe(50);
		} finally {
			renderer.destroy();
			document.body.removeChild(domRoot);
		}
	});

	it('virtual root Ctrl+F opens model-backed find and reveals an off-DOM block', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		doc.change(writer => {
			for (let i = 0; i < 1000; i++) {
				const p = writer.createContainerElement('p');
				writer.append(p, writer.createText(`Paragraph-${i}: virtual find`));
				writer.append(root, p);
			}
		});
		expect(domRoot.querySelectorAll('p').length).toBeLessThan(300);

		domRoot.focus();
		domRoot.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true }));
		const input = document.querySelector<HTMLInputElement>('[data-editor-clone-virtual-find-input="true"]');
		expect(input).not.toBeNull();
		input!.value = 'Paragraph-950:';
		input!.dispatchEvent(new Event('input', { bubbles: true }));

		const start = Number(domRoot.getAttribute('data-editor-clone-virtual-start'));
		const end = Number(domRoot.getAttribute('data-editor-clone-virtual-end'));
		const hit = domRoot.querySelector<HTMLElement>('[data-editor-clone-virtual-find-hit="true"]');
		expect(start).toBeLessThanOrEqual(950);
		expect(end).toBeGreaterThan(950);
		expect(hit?.textContent).toContain('Paragraph-950:');
		expect(document.querySelector('[data-editor-clone-virtual-find-status="true"]')?.textContent).toBe('1/1');

		renderer.destroy();
		document.body.removeChild(domRoot);
	});

	it('virtual root spacer height uses content-aware estimates instead of fixed row count', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		Object.defineProperty(domRoot, 'clientWidth', { value: 760, configurable: true });
		document.body.appendChild(domRoot);
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		const longText = 'Long virtual paragraph content wraps onto several visual lines. '.repeat(12);
		doc.change(writer => {
			for (let i = 0; i < 1000; i++) {
				const p = writer.createContainerElement('p');
				writer.append(p, writer.createText(i < 120 ? `Paragraph-${i}: ${longText}` : `Paragraph-${i}: short.`));
				writer.append(root, p);
			}
		});
		const target = root.getChild(500) as ViewElement;
		doc.selection.getSelection()._setTo(new ViewPosition(target, 0), new ViewPosition(target, 0), false);
		renderer.forceRender();

		const start = Number(domRoot.getAttribute('data-editor-clone-virtual-start'));
		const before = domRoot.querySelector<HTMLElement>('[data-editor-clone-virtual-spacer="before"]');
		const beforeHeight = parseFloat(before?.style.height ?? '0');
		expect(start).toBeGreaterThan(0);
		expect(beforeHeight).toBe(Number(domRoot.getAttribute('data-editor-clone-virtual-before-height')));
		expect(beforeHeight).toBeGreaterThan(start * 28 + 1000);

		renderer.destroy();
		document.body.removeChild(domRoot);
	});

	it('M1: change() does NOT render while composing; queue flushes on forceRender', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		doc._setComposing(true);
		doc.change(writer => {
			const p = writer.createContainerElement('p');
			writer.append(root, p);
			writer.append(p, writer.createText('q'));
		});
		// While composing → DOM untouched.
		expect(domRoot.querySelector('p')).toBeNull();

		doc._setComposing(false);
		renderer.forceRender();
		expect(domRoot.querySelector('p')).not.toBeNull();
		document.body.removeChild(domRoot);
	});

	it('M1: change() does NOT render while composing; queue flushes on render()', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		doc._setComposing(true);
		doc.change(writer => {
			const p = writer.createContainerElement('p');
			writer.append(root, p);
			writer.append(p, writer.createText('via-render'));
		});
		expect(domRoot.querySelector('p')).toBeNull();

		doc._setComposing(false);
		renderer.render();
		expect(domRoot.querySelector('p')).not.toBeNull();
		expect(domRoot.textContent).toContain('via-render');
		document.body.removeChild(domRoot);
	});

	it('M2: _syncChildren positionally inserts only missing nodes', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		// First render: two paragraphs.
		doc.change(writer => {
			const p1 = writer.createContainerElement('p');
			writer.append(p1, writer.createText('a'));
			writer.append(root, p1);
			const p2 = writer.createContainerElement('p');
			writer.append(p2, writer.createText('b'));
			writer.append(root, p2);
		});
		expect(domRoot.children).toHaveLength(2);
		const firstP = domRoot.children[0] as HTMLElement;

		// Second render: append a third — first DOM node should be reused.
		doc.change(writer => {
			const p3 = writer.createContainerElement('p');
			writer.append(p3, writer.createText('c'));
			writer.append(root, p3);
		});
		expect(domRoot.children).toHaveLength(3);
		// Same DOM identity → not a full replacement.
		expect(domRoot.children[0]).toBe(firstP);
		document.body.removeChild(domRoot);
	});

	it('B3: _syncChildren removes stale middle inline DOM without deleting the suffix', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let middle!: AttributeElement;
		let suffix!: AttributeElement;
		doc.change(writer => {
			const p = writer.createContainerElement('p');
			writer.append(root, p);
			writer.append(p, writer.createText('aa '));

			const before = writer.createAttributeElement('strong', 10);
			writer.append(before, writer.createText('BB'));
			writer.append(p, before);

			middle = writer.createAttributeElement('strong', 10);
			writer.append(middle, writer.createText(' '));
			writer.append(p, middle);

			suffix = writer.createAttributeElement('strong', 10);
			writer.append(suffix, writer.createText('DD'));
			writer.append(p, suffix);

			writer.append(p, writer.createText(' zz'));
		});

		const suffixDom = suffix._domElement;
		expect(domRoot.textContent).toBe('aa BB DD zz');

		doc.change(writer => {
			writer.remove(middle);
		});

		expect(domRoot.textContent).toBe('aa BBDD zz');
		expect(suffix._domElement).toBe(suffixDom);
		expect(domRoot.querySelector('p')!.innerHTML).toBe('aa <strong>BB</strong><strong>DD</strong> zz');
		document.body.removeChild(domRoot);
	});

	it('M3: _syncAttributes updates element attributes and removes stale ones', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		const p = doc.change(writer => {
			const el = writer.createContainerElement('p');
			writer.append(root, el);
			return el;
		});
		const domP = domRoot.querySelector('p')!;

		p._setAttribute('class', 'foo');
		doc._markToSync('attributes', p);
		renderer.render();
		expect(domP.getAttribute('class')).toBe('foo');

		p._removeAttribute('class');
		p._setAttribute('id', 'bar');
		doc._markToSync('attributes', p);
		renderer.render();
		expect(domP.hasAttribute('class')).toBe(false);
		expect(domP.getAttribute('id')).toBe('bar');
		document.body.removeChild(domRoot);
	});

	it('B3: text mutation flows through _syncText (in-place data update)', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		const text = doc.change(writer => {
			const p = writer.createContainerElement('p');
			writer.append(root, p);
			const t = writer.createText('foo');
			writer.append(p, t);
			return t;
		});
		const domTextBefore = text._domText!;
		expect(domTextBefore.data).toBe('foo');

		doc.change(writer => writer.setTextData(text, 'bar'));
		// Same DOM node, new data → in-place update, not a recreation.
		expect(text._domText).toBe(domTextBefore);
		expect(domTextBefore.data).toBe('bar');
		document.body.removeChild(domRoot);
	});

	it('row 12385 / reference-editor#13051: renderer reuses a DOM text node when a fresh view text lands in the same slot', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let paragraph!: ContainerElement;
		let original!: ViewText;
		doc.change(writer => {
			paragraph = writer.createContainerElement('p');
			original = writer.createText('somthing');
			writer.append(paragraph, original);
			writer.append(root, paragraph);
		});
		const domTextBefore = original._domText!;
		const storedRange = document.createRange();
		storedRange.setStart(domTextBefore, domTextBefore.data.length);
		storedRange.collapse(true);

		doc.change(writer => {
			writer.remove(original);
			writer.insert(paragraph, 0, writer.createText('something'));
		});

		const domTextAfter = domRoot.querySelector('p')!.firstChild as Text;
		expect(domTextAfter).toBe(domTextBefore);
		expect(domTextAfter.data).toBe('something');
		expect(storedRange.startContainer).toBe(domTextBefore);
		expect(storedRange.startOffset).toBeLessThanOrEqual(domTextBefore.data.length);
		document.body.removeChild(domRoot);
	});

	it('B3: renderer caret char offset is root-relative inside inline wrappers', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let strong!: AttributeElement;
		doc.change(writer => {
			const p = writer.createContainerElement('p');
			writer.append(root, p);
			writer.append(p, writer.createText('abc '));
			strong = writer.createAttributeElement('strong', 10);
			writer.append(strong, writer.createText('bold'));
			writer.append(p, strong);
		});

		const viewSelection = new ViewSelection();
		const focus = new ViewPosition(strong, 4);
		viewSelection._setTo(focus, focus, false);
		doc.selection._setSelection(viewSelection);

		expect((renderer as unknown as { _viewCaretCharOffset(): number | null })._viewCaretCharOffset()).toBe(8);
		document.body.removeChild(domRoot);
	});

	it('markToSync forwards to view document', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const text = new ViewText(doc, 'test');
		renderer.markToSync('text', text);
		const dirty = doc._drainDirty();
		expect(dirty.text).toHaveLength(1);
	});
});

describe('Observer', () => {
	it('observer base can enable/disable', () => {
		const doc = new ViewDocument();
		const obs = new KeyObserver(doc);
		expect(obs.isEnabled).toBe(false);
		obs.enable();
		expect(obs.isEnabled).toBe(true);
		obs.disable();
		expect(obs.isEnabled).toBe(false);
	});

	it('observer destroy cleans up', () => {
		const doc = new ViewDocument();
		const obs = new KeyObserver(doc);
		obs.destroy();
		expect(obs.isEnabled).toBe(false);
	});

	it('observer fires events when enabled', () => {
		const doc = new ViewDocument();
		const obs = new KeyObserver(doc);
		obs.enable();
		let fired = false;
		obs.on('test-event', () => {
			fired = true;
		});
		obs.fire('test-event');
		expect(fired).toBe(true);
	});

	it('all observer types can be instantiated', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);

		expect(new KeyObserver(doc)).toBeInstanceOf(Observer);
		expect(new MouseObserver(doc)).toBeInstanceOf(Observer);
		expect(new FocusObserver(doc)).toBeInstanceOf(Observer);
		expect(new InputObserver(doc)).toBeInstanceOf(Observer);
		expect(new CompositionObserver(doc, renderer)).toBeInstanceOf(Observer);
		expect(new TouchObserver(doc)).toBeInstanceOf(Observer);
		expect(new MobileSelectionObserver(doc)).toBeInstanceOf(Observer);
		expect(new SelectionObserver(doc, converter)).toBeInstanceOf(Observer);
		expect(new MutationObserver(doc)).toBeInstanceOf(Observer);
	});
});

describe('CompositionObserver', () => {
	it('B1/B9/M7: composition flag is on ViewDocument, not Renderer', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const obs = new CompositionObserver(doc, renderer);

		const div = document.createElement('div');
		document.body.appendChild(div);
		obs.observe(div);

		// Sanity: M6 — observe() auto-enables.
		expect(obs.isEnabled).toBe(true);

		div.dispatchEvent(new CompositionEvent('compositionstart'));
		expect(doc.isComposing).toBe(true);
		expect(renderer.isComposing).toBe(true);

		div.dispatchEvent(new CompositionEvent('compositionend'));
		expect(doc.isComposing).toBe(false);
		expect(renderer.isComposing).toBe(false);

		obs.stopObserving();
		document.body.removeChild(div);
	});

	it('B1: SelectionObserver early-returns while composing', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const obs = new SelectionObserver(doc, converter);
		const div = document.createElement('div');
		document.body.appendChild(div);
		obs.observe(div);

		// Force the composition flag and verify the handler exits before
		// touching ViewDocument.selection. We assert via behaviour: dispatch
		// a selectionchange and confirm nothing fires.
		doc._setComposing(true);
		let fired = false;
		obs.on('selectionchange', () => {
			fired = true;
		});
		document.dispatchEvent(new Event('selectionchange'));
		expect(fired).toBe(false);

		obs.destroy();
		document.body.removeChild(div);
	});
});

describe('B2: SelectionObserver maps DOM selection to real ViewPositions', () => {
	it('domToViewPosition produces a ViewPosition (not just a ViewNode)', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);

		const root = doc.createRoot('main');
		const para = new ContainerElement(doc, 'p');
		root._appendChild(para);
		const text = new ViewText(doc, 'hello');
		para._appendChild(text);

		// Render so live bindings are populated.
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		domRoot.appendChild(converter.viewToDom(para));

		const obs = new SelectionObserver(doc, converter);
		obs.observe(domRoot);

		const range = document.createRange();
		range.setStart(text._domText!, 3);
		range.setEnd(text._domText!, 3);
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		nativeSel.addRange(range);

		const viewSelection = readNativeSelectionToViewSelection(domRoot, converter);
		expect(viewSelection).not.toBeNull();
		const pos = viewSelection!.anchor;
		expect(pos!.parent).toBe(para);
		// Parent-relative offset: the text node starts at 0, character 3 → 3.
		expect(pos!.offset).toBe(3);

		obs.destroy();
		document.body.removeChild(domRoot);
	});

	it('does not replay an arrow-key DOM selection when an editing feature prevents default', async () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const root = doc.createRoot('main');
		const para = new ContainerElement(doc, 'p');
		const text = new ViewText(doc, 'hello');
		root._appendChild(para);
		para._appendChild(text);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		domRoot.appendChild(converter.viewToDom(para));

		const nativeRange = document.createRange();
		nativeRange.setStart(text._domText!, 3);
		nativeRange.setEnd(text._domText!, 3);
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		nativeSel.addRange(nativeRange);

		const obs = new SelectionObserver(doc, converter);
		obs.observe(domRoot);

		const guardedSelection = new ViewSelection();
		guardedSelection._setTo(new ViewPosition(root, 0), new ViewPosition(root, 0), false);
		doc.selection._setSelection(guardedSelection);

		let selectionchangeCount = 0;
		doc.on('selectionchange', () => selectionchangeCount++);
		domRoot.addEventListener('keydown', event => event.preventDefault());

		domRoot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		await waitForObserverTasks();

		expect(selectionchangeCount).toBe(0);
		expect(doc.selection.anchor?.parent).toBe(root);
		expect(doc.selection.anchor?.offset).toBe(0);

		obs.destroy();
		document.body.removeChild(domRoot);
	});

	it('still syncs DOM selection for unhandled arrow-key navigation', async () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const root = doc.createRoot('main');
		const para = new ContainerElement(doc, 'p');
		const text = new ViewText(doc, 'hello');
		root._appendChild(para);
		para._appendChild(text);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		domRoot.appendChild(converter.viewToDom(para));

		const nativeRange = document.createRange();
		nativeRange.setStart(text._domText!, 3);
		nativeRange.setEnd(text._domText!, 3);
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		nativeSel.addRange(nativeRange);

		const obs = new SelectionObserver(doc, converter);
		obs.observe(domRoot);

		const staleSelection = new ViewSelection();
		staleSelection._setTo(new ViewPosition(root, 0), new ViewPosition(root, 0), false);
		doc.selection._setSelection(staleSelection);

		let selectionchangeCount = 0;
		doc.on('selectionchange', () => selectionchangeCount++);

		domRoot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		await waitForObserverTasks();

		expect(selectionchangeCount).toBeGreaterThan(0);
		expect(doc.selection.anchor?.parent).toBe(para);
		expect(doc.selection.anchor?.offset).toBe(3);

		obs.destroy();
		document.body.removeChild(domRoot);
	});

	it('row 11546 / reference-editor#11864: click syncs a tap-committed native caret immediately', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const root = doc.createRoot('main');
		const para = new ContainerElement(doc, 'p');
		const text = new ViewText(doc, 'hello');
		root._appendChild(para);
		para._appendChild(text);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		domRoot.appendChild(converter.viewToDom(para));

		const staleSelection = new ViewSelection();
		staleSelection._setTo(new ViewPosition(para, 0), new ViewPosition(para, 0), false);
		doc.selection._setSelection(staleSelection);

		const obs = new SelectionObserver(doc, converter);
		obs.observe(domRoot);

		const nativeRange = document.createRange();
		nativeRange.setStart(text._domText!, 4);
		nativeRange.setEnd(text._domText!, 4);
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		nativeSel.addRange(nativeRange);

		(text._domText!.parentNode as HTMLElement).dispatchEvent(
			new MouseEvent('click', { bubbles: true, cancelable: true }),
		);

		expect(doc.selection.anchor?.parent).toBe(para);
		expect(doc.selection.anchor?.offset).toBe(4);

		obs.destroy();
		document.body.removeChild(domRoot);
	});

	it('row 12313 / reference-editor#12967: focus syncs Chromium native caret before delayed selectionchange', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const root = doc.createRoot('main');
		const para = new ContainerElement(doc, 'p');
		const text = new ViewText(doc, 'hello');
		root._appendChild(para);
		para._appendChild(text);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		domRoot.appendChild(converter.viewToDom(para));

		const staleSelection = new ViewSelection();
		staleSelection._setTo(new ViewPosition(para, 0), new ViewPosition(para, 0), false);
		doc.selection._setSelection(staleSelection);

		const nativeRange = document.createRange();
		nativeRange.setStart(text._domText!, 3);
		nativeRange.setEnd(text._domText!, 3);
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		nativeSel.addRange(nativeRange);

		const obs = new SelectionObserver(doc, converter);
		obs.observe(domRoot);
		domRoot.dispatchEvent(new FocusEvent('focus', { bubbles: false, cancelable: false }));

		expect(doc.selection.anchor?.parent).toBe(para);
		expect(doc.selection.anchor?.offset).toBe(3);

		obs.destroy();
		document.body.removeChild(domRoot);
	});

	it('row 11568 / reference-editor#11898: alt-click expands the clicked caret to the current word', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const root = doc.createRoot('main');
		const para = new ContainerElement(doc, 'p');
		const text = new ViewText(doc, 'alpha beta');
		root._appendChild(para);
		para._appendChild(text);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		domRoot.appendChild(converter.viewToDom(para));

		const obs = new SelectionObserver(doc, converter);
		obs.observe(domRoot);

		const nativeRange = document.createRange();
		nativeRange.setStart(text._domText!, 8);
		nativeRange.setEnd(text._domText!, 8);
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		nativeSel.addRange(nativeRange);

		(text._domText!.parentNode as HTMLElement).dispatchEvent(
			new MouseEvent('click', { altKey: true, bubbles: true, cancelable: true }),
		);

		expect(doc.selection.isCollapsed).toBe(false);
		expect(doc.selection.getSelection().getFirstPosition()?.parent).toBe(para);
		expect(doc.selection.getSelection().getFirstPosition()?.offset).toBe(6);
		expect(doc.selection.getSelection().getLastPosition()?.offset).toBe(10);

		obs.destroy();
		document.body.removeChild(domRoot);
	});

	it('clears stale user-selection intent on modifier keydown before native selectionchange echoes', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const root = doc.createRoot('main');
		const para = new ContainerElement(doc, 'p');
		const text = new ViewText(doc, 'hello');
		root._appendChild(para);
		para._appendChild(text);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		domRoot.appendChild(converter.viewToDom(para));

		const obs = new SelectionObserver(doc, converter);
		obs.observe(domRoot);

		doc._setUserInitiatedSelection(true);
		domRoot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true, cancelable: true }));

		expect(doc.userInitiatedSelection).toBe(false);

		obs.destroy();
		document.body.removeChild(domRoot);
	});

	it('keeps focus on the editable after pointer-selecting an object widget', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const root = doc.createRoot('main');
		const writer = new DowncastWriter(doc);
		const widget = writer.createContainerElement('figure', {
			'data-editor-clone-widget': 'true',
			contenteditable: 'false',
			role: 'group',
		});
		writer.append(root, widget);

		const outsideButton = document.createElement('button');
		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(outsideButton);
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		const domWidget = converter.viewToDom(widget);
		domRoot.appendChild(domWidget);

		outsideButton.focus();
		expect(document.activeElement).toBe(outsideButton);

		const obs = new SelectionObserver(doc, converter);
		obs.observe(domRoot);

		domWidget.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		domWidget.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));

		expect(doc.selection.isCollapsed).toBe(false);
		expect(doc.selection.anchor?.parent).toBe(root);
		expect(doc.selection.anchor?.offset).toBe(0);
		expect(doc.selection.focus?.parent).toBe(root);
		expect(doc.selection.focus?.offset).toBe(1);
		expect(document.activeElement).toBe(domRoot);

		obs.destroy();
		document.body.removeChild(domRoot);
		document.body.removeChild(outsideButton);
	});
});

async function waitForObserverTasks(): Promise<void> {
	await Promise.resolve();
	await new Promise(resolve => setTimeout(resolve, 0));
	await new Promise(resolve => setTimeout(resolve, 20));
}

describe('TreeWalker', () => {
	it('walks a tree depth-first', () => {
		const doc = new ViewDocument();
		const p = new ContainerElement(doc, 'p');
		const t = new ViewText(doc, 'hello');
		p._appendChild(t);

		const walker = new TreeWalker([p]);
		const items = [...walker];
		expect(items).toHaveLength(3);
		expect(items[0]!.type).toBe('elementStart');
		expect(items[1]!.type).toBe('text');
		expect(items[2]!.type).toBe('elementEnd');
	});
});

describe('Matcher', () => {
	it('byName matches view elements', () => {
		const doc = new ViewDocument();
		const p = new ContainerElement(doc, 'p');
		const matcher = Matcher.byName('p');
		expect(matcher(p)).toBe(true);
		const div = new ContainerElement(doc, 'div');
		expect(matcher(div)).toBe(false);
	});

	it('byText matches view text nodes', () => {
		const doc = new ViewDocument();
		const t = new ViewText(doc, 'hi');
		expect(Matcher.byText()(t)).toBe(true);
	});

	it('row 10114 / reference-editor#9859 supports arrays in matcher pattern names', () => {
		const doc = new ViewDocument();
		const matcher = new Matcher([{ name: ['section', /^article$/] }]);

		expect(matcher.match(new ContainerElement(doc, 'section'))).toBe(true);
		expect(matcher.match(new ContainerElement(doc, 'article'))).toBe(true);
		expect(matcher.match(new ContainerElement(doc, 'p'))).toBe(false);
	});

	it('row 10087 / reference-editor#9813 normalizes class and style from attribute patterns', () => {
		const doc = new ViewDocument();
		const matcher = new Matcher([
			{
				name: 'a',
				attributes: {
					class: 'external',
					style: {
						color: 'red',
						'font-weight': /^7/,
					},
					rel: 'nofollow',
				},
			},
		]);
		const element = new ContainerElement(doc, 'a');
		element._setAttribute('class', 'external tracked');
		element._setAttribute('style', 'font-weight:700;color:red');
		element._setAttribute('rel', 'nofollow');

		expect(matcher.match(element)).toBe(true);
	});

	it('row 10124 / reference-editor#9872 supports regexp attribute keys', () => {
		const doc = new ViewDocument();
		const matcher = new Matcher([
			{
				name: 'span',
				attributes: [{ key: /^data-/, value: /^row-/ }],
			},
		]);
		const element = new ContainerElement(doc, 'span');
		element._setAttribute('data-id', 'row-10124');

		expect(matcher.match(element)).toBe(true);
		expect(matcher.match(new ContainerElement(doc, 'span'))).toBe(false);
	});

	it('row 10492 / reference-editor#10399 exposes border side shorthands from longhand style properties', () => {
		const doc = new ViewDocument();
		const matcher = new Matcher({
			name: 'p',
			styles: {
				'border-left': /^1px solid red$/,
			},
		});
		const element = new ContainerElement(doc, 'p');
		element._setAttribute('style', 'border-left-width:1px;border-left-style:solid;border-left-color:red');

		expect(matcher.match(element)).toBe(true);
	});
});

describe('DowncastWriter', () => {
	it('creates view nodes', () => {
		const writer = new DowncastWriter();
		expect(writer.createContainerElement('p')).toBeInstanceOf(ContainerElement);
		expect(writer.createText('hello')).toBeInstanceOf(ViewText);
		expect(writer.createEmptyElement('br')).toBeInstanceOf(EmptyElement);
	});

	it('row 10701 / reference-editor#10714 creates container elements with child nodes', () => {
		const writer = new DowncastWriter();
		const text = writer.createText('caption');
		const span = writer.createContainerElement('span', { class: 'inner' }, [text]);
		const figure = writer.createContainerElement('figure', { class: 'image' }, [span]);

		expect(span.childCount).toBe(1);
		expect(span.getChild(0)).toBe(text);
		expect(figure.childCount).toBe(1);
		expect(figure.getChild(0)).toBe(span);
		expect(figure.getAttribute('class')).toBe('image');
	});

	it('inserts and removes nodes', () => {
		const writer = new DowncastWriter();
		const p = writer.createContainerElement('p');
		const t = writer.createText('hello');
		writer.insert(p, 0, t);
		expect(p.childCount).toBe(1);
		writer.remove(t);
		expect(p.childCount).toBe(0);
	});
});

describe('ViewPosition and ViewRange', () => {
	it('ViewPosition equality', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		const p1 = new ViewPosition(root, 0);
		const p2 = new ViewPosition(root, 0);
		expect(p1.isEqual(p2)).toBe(true);
		const p3 = new ViewPosition(root, 1);
		expect(p1.isEqual(p3)).toBe(false);
	});

	it('ViewRange.isCollapsed', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		const collapsed = ViewRange.createCollapsed(root, 0);
		expect(collapsed.isCollapsed).toBe(true);
	});
});

describe('ViewSelection', () => {
	it('starts with null anchor and focus', () => {
		const sel = new ViewSelection();
		expect(sel.anchor).toBeNull();
		expect(sel.focus).toBeNull();
	});

	it('_setTo sets positions', () => {
		const sel = new ViewSelection();
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		const anchor = new ViewPosition(root, 0);
		const focus = new ViewPosition(root, 3);
		sel._setTo(anchor, focus, false);
		expect(sel.anchor).not.toBeNull();
		expect(sel.focus).not.toBeNull();
		expect(sel.isBackward).toBe(false);
	});
});

describe('ViewDocumentFragment', () => {
	it('holds detached nodes', () => {
		const frag = new ViewDocumentFragment();
		expect(frag.childCount).toBe(0);
		const doc = new ViewDocument();
		const t = new ViewText(doc, 'hi');
		frag._appendChild(t);
		expect(frag.childCount).toBe(1);
		expect(frag.maxOffset).toBe(2);
	});
});

describe('P0-S06 r2 regression', () => {
	it('B1: observer events delegate to ViewDocument (Key, Composition, Input, Focus, Selection)', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const div = document.createElement('div');
		document.body.appendChild(div);

		const keyObs = new KeyObserver(doc);
		const compObs = new CompositionObserver(doc, renderer);
		const inputObs = new InputObserver(doc);
		const focusObs = new FocusObserver(doc);
		const selObs = new SelectionObserver(doc, converter);

		for (const obs of [keyObs, compObs, inputObs, focusObs, selObs]) {
			doc.addObserver(obs);
			obs.observe(div);
		}

		const received: string[] = [];
		doc.on('keydown', () => received.push('keydown'));
		doc.on('compositionstart', () => received.push('compositionstart'));
		doc.on('beforeinput', () => received.push('beforeinput'));
		doc.on('focus', () => received.push('focus'));
		doc.on('selectionchange', () => received.push('selectionchange'));

		div.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
		div.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
		div.dispatchEvent(
			new InputEvent('beforeinput', {
				inputType: 'insertText',
				data: 'a',
				bubbles: true,
				cancelable: true,
			}),
		);
		div.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
		document.dispatchEvent(new Event('selectionchange'));

		for (const obs of [keyObs, compObs, inputObs, focusObs, selObs]) obs.destroy();
		document.body.removeChild(div);

		expect(received).toContain('keydown');
		expect(received).toContain('compositionstart');
		expect(received).toContain('beforeinput');
		expect(received).toContain('focus');
		// selectionchange may not fire without a valid native selection — key
		// observers above prove delegation wiring; selection is covered by P2.
	});

	it('row 14884 / reference-editor#17118: interactive controls inside widgets keep native focus and input events', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		doc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		doc.change(writer => {
			const widget = writer.createContainerElement('span');
			writer.setAttribute(widget, 'data-editor-clone-widget', 'true');
			const input = writer.createEmptyElement('input');
			writer.append(widget, input);
			writer.append(root, widget);
		});

		const selectionObs = new SelectionObserver(doc, converter);
		const inputObs = new InputObserver(doc, converter);
		doc.addObserver(selectionObs);
		doc.addObserver(inputObs);
		selectionObs.observe(domRoot);
		inputObs.observe(domRoot);
		const delegatedBeforeInput = vi.fn();
		doc.on('beforeinput', delegatedBeforeInput);
		const input = domRoot.querySelector('input')!;
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		const beforeInput = new InputEvent('beforeinput', {
			inputType: 'insertText',
			data: 'x',
			bubbles: true,
			cancelable: true,
		});

		input.dispatchEvent(click);
		input.dispatchEvent(beforeInput);

		expect(click.defaultPrevented).toBe(false);
		expect(beforeInput.defaultPrevented).toBe(false);
		expect(delegatedBeforeInput).not.toHaveBeenCalled();
		selectionObs.destroy();
		inputObs.destroy();
		document.body.removeChild(domRoot);
	});

	it('B2: single outer change() with 3 enqueueChange calls triggers exactly 1 render', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let renderCount = 0;
		const origRender = renderer.render.bind(renderer);
		renderer.render = () => {
			renderCount++;
			origRender();
		};

		doc.change(() => {
			doc.enqueueChange(w => {
				w.append(root, w.createText('a'));
			});
			doc.enqueueChange(w => {
				w.append(root, w.createText('b'));
			});
			doc.enqueueChange(w => {
				w.append(root, w.createText('c'));
			});
		});

		expect(renderCount).toBe(1);
		document.body.removeChild(domRoot);
	});

	it('B2: deferred rendering coalesces multiple synchronous change() calls into one microtask render', async () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let renderCount = 0;
		const origRender = renderer.render.bind(renderer);
		renderer.render = () => {
			renderCount++;
			origRender();
		};

		doc._deferRenderingUntilMicrotask();
		doc.change(writer => {
			writer.append(root, writer.createText('a'));
		});
		doc.change(writer => {
			writer.append(root, writer.createText('b'));
		});

		expect(renderCount).toBe(0);
		expect(domRoot.textContent).toBe('');
		await Promise.resolve();
		expect(renderCount).toBe(1);
		expect(domRoot.textContent).toBe('ab');
		document.body.removeChild(domRoot);
	});

	it('defers large typing renders until the next task when requested', async () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		let renderCount = 0;
		const origRender = renderer.render.bind(renderer);
		renderer.render = () => {
			renderCount++;
			origRender();
		};

		doc._deferRenderingUntilNextTask();
		doc.change(writer => {
			writer.append(root, writer.createText('x'));
		});

		expect(renderCount).toBe(0);
		expect(domRoot.textContent).toBe('');
		await Promise.resolve();
		expect(renderCount).toBe(0);
		expect(domRoot.textContent).toBe('');
		await new Promise(resolve => setTimeout(resolve, 0));
		expect(renderCount).toBe(1);
		expect(domRoot.textContent).toBe('x');
		document.body.removeChild(domRoot);
	});

	it('virtualizes large editable roots with spacer blocks instead of mounting every child', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		doc.change(writer => {
			for (let index = 0; index < 700; index += 1) {
				const paragraph = writer.createContainerElement('p');
				writer.append(paragraph, writer.createText(`Line ${index}`));
				writer.append(root, paragraph);
			}
		});

		expect(domRoot.getAttribute('data-editor-clone-virtual-root')).toBe('true');
		expect(domRoot.querySelectorAll(':scope > p')).toHaveLength(160);
		expect(domRoot.querySelector('[data-editor-clone-virtual-spacer="before"]')).toBeTruthy();
		expect(domRoot.querySelector('[data-editor-clone-virtual-spacer="after"]')).toBeTruthy();
		expect(domRoot.textContent).toContain('Line 0');
		expect(domRoot.textContent).toContain('Line 159');
		expect(domRoot.textContent).not.toContain('Line 300');
		expect((root.getChild(300) as ContainerElement)._domElement).toBeNull();

		renderer.destroy();
		document.body.removeChild(domRoot);
	});

	it('remounts the virtual window around the current view selection before rendering the DOM caret', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		doc.change(writer => {
			for (let index = 0; index < 700; index += 1) {
				const paragraph = writer.createContainerElement('p');
				writer.append(paragraph, writer.createText(`Line ${index}`));
				writer.append(root, paragraph);
			}
		});

		const target = root.getChild(650) as ContainerElement;
		const viewSelection = new ViewSelection();
		viewSelection._setTo(new ViewPosition(target, target.maxOffset), new ViewPosition(target, target.maxOffset), false);
		doc.selection._setSelection(viewSelection);
		renderer.render();

		const start = Number(domRoot.getAttribute('data-editor-clone-virtual-start'));
		const end = Number(domRoot.getAttribute('data-editor-clone-virtual-end'));
		expect(start).toBeLessThanOrEqual(650);
		expect(end).toBeGreaterThan(650);
		expect(domRoot.textContent).toContain('Line 650');
		expect(domRoot.textContent).not.toContain('Line 100');

		renderer.destroy();
		document.body.removeChild(domRoot);
	});

	it('moves the virtual window from scroll position when the user scrolls away from the caret', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		doc.change(writer => {
			for (let index = 0; index < 700; index += 1) {
				const paragraph = writer.createContainerElement('p');
				writer.append(paragraph, writer.createText(`Scroll line ${index}`));
				writer.append(root, paragraph);
			}
		});

		domRoot.scrollTop = 500 * 28;
		renderer.render();

		const start = Number(domRoot.getAttribute('data-editor-clone-virtual-start'));
		const end = Number(domRoot.getAttribute('data-editor-clone-virtual-end'));
		expect(start).toBeLessThanOrEqual(500);
		expect(end).toBeGreaterThan(500);
		expect(domRoot.textContent).toContain('Scroll line 500');
		expect(domRoot.textContent).not.toContain('Scroll line 0');

		renderer.destroy();
		document.body.removeChild(domRoot);
	});

	it('I2: InputObserver suppresses insertCompositionText beforeinput while composing', () => {
		const doc = new ViewDocument();
		const inputObs = new InputObserver(doc);
		const div = document.createElement('div');
		document.body.appendChild(div);
		doc.addObserver(inputObs);
		inputObs.observe(div);

		let count = 0;
		doc.on('beforeinput', () => count++);

		doc._setComposing(true);
		div.dispatchEvent(
			new InputEvent('beforeinput', {
				inputType: 'insertCompositionText',
				data: 'ni',
				bubbles: true,
				cancelable: true,
			}),
		);
		expect(count).toBe(0);

		doc._setComposing(false);
		div.dispatchEvent(
			new InputEvent('beforeinput', {
				inputType: 'insertText',
				data: 'x',
				bubbles: true,
				cancelable: true,
			}),
		);
		expect(count).toBe(1);

		inputObs.destroy();
		document.body.removeChild(div);
	});

	it('skips duplicate DOM selection sync during beforeinput but still forwards input intent', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const root = doc.createRoot('main');
		const para = new ContainerElement(doc, 'p');
		const text = new ViewText(doc, 'hello');
		root._appendChild(para);
		para._appendChild(text);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		domRoot.appendChild(converter.viewToDom(para));

		const inputObs = new InputObserver(doc, converter);
		doc.addObserver(inputObs);
		inputObs.observe(domRoot);

		const current = new ViewSelection();
		current._setTo(new ViewPosition(para, 3), new ViewPosition(para, 3), false);
		doc.selection._setSelection(current);

		let beforeinputCount = 0;
		let selectionchangeCount = 0;
		doc.on('beforeinput', () => beforeinputCount++);
		doc.on('selectionchange', () => selectionchangeCount++);

		const nativeSel = window.getSelection()!;
		const range = document.createRange();
		range.setStart(text._domText!, 3);
		range.setEnd(text._domText!, 3);
		nativeSel.removeAllRanges();
		nativeSel.addRange(range);

		domRoot.dispatchEvent(
			new InputEvent('beforeinput', {
				inputType: 'insertText',
				data: 'a',
				bubbles: true,
				cancelable: true,
			}),
		);

		expect(beforeinputCount).toBe(1);
		expect(selectionchangeCount).toBe(0);

		const movedRange = document.createRange();
		movedRange.setStart(text._domText!, 4);
		movedRange.setEnd(text._domText!, 4);
		nativeSel.removeAllRanges();
		nativeSel.addRange(movedRange);

		domRoot.dispatchEvent(
			new InputEvent('beforeinput', {
				inputType: 'insertText',
				data: 'b',
				bubbles: true,
				cancelable: true,
			}),
		);

		expect(beforeinputCount).toBe(2);
		expect(selectionchangeCount).toBe(1);

		inputObs.destroy();
		document.body.removeChild(domRoot);
	});

	it('I6: stray compositionupdate flips isComposing to true', () => {
		const doc = new ViewDocument();
		const renderer = new Renderer(new DomConverter(doc), doc);
		const compObs = new CompositionObserver(doc, renderer);
		const div = document.createElement('div');
		document.body.appendChild(div);
		compObs.observe(div);

		expect(doc.isComposing).toBe(false);
		div.dispatchEvent(new CompositionEvent('compositionupdate', { data: 'x', bubbles: true }));
		expect(doc.isComposing).toBe(true);

		compObs.destroy();
		document.body.removeChild(div);
	});

	it('B3: UIElement DOM subtree is not reconciled across renders', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		const pluginChild = document.createElement('span');
		pluginChild.textContent = 'plugin-owned';
		const ui = doc.change(w => {
			const el = w.createUIElement('div');
			w.append(root, el);
			return el;
		});
		const uiDom = converter.viewToDom(ui) as HTMLElement;
		uiDom.appendChild(pluginChild);
		ui._domElement = uiDom;
		domRoot.appendChild(uiDom);

		doc.change(w => {
			w.append(root, w.createContainerElement('p'));
		});
		renderer.render();

		expect(uiDom.contains(pluginChild)).toBe(true);
		expect(pluginChild.textContent).toBe('plugin-owned');
		document.body.removeChild(domRoot);
	});

	it('M4: empty EditableElement gets filler <br> after render', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		doc._markToSync('children', root);
		renderer.render();

		const filler = domRoot.querySelector('br[data-editor-clone-filler]');
		expect(filler).not.toBeNull();
		document.body.removeChild(domRoot);
	});

	it('A1: editing root gets role=textbox and aria-multiline after attachTo', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);

		renderer.attachTo(domRoot);
		expect(domRoot.getAttribute('role')).toBe('textbox');
		expect(domRoot.getAttribute('aria-multiline')).toBe('true');

		doc.attachRenderer(renderer);
		renderer.render();
		expect(domRoot.getAttribute('role')).toBe('textbox');
		expect(domRoot.getAttribute('aria-multiline')).toBe('true');
		document.body.removeChild(domRoot);
	});

	it('P4: prepending one node to 100-child list causes minimal DOM mutations', () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		const paragraphs: ContainerElement[] = [];
		doc.change(w => {
			for (let i = 0; i < 100; i++) {
				const p = w.createContainerElement('p');
				w.append(p, w.createText(`p${i}`));
				w.append(root, p);
				paragraphs.push(p);
			}
		});

		const existingDomNodes = [...domRoot.children];
		expect(existingDomNodes).toHaveLength(100);

		const insertBeforeSpy = vi.spyOn(domRoot, 'insertBefore');

		doc.change(w => {
			const prepended = w.createContainerElement('p');
			w.append(prepended, w.createText('new'));
			w.insert(root, 0, prepended);
		});

		expect(domRoot.children).toHaveLength(101);
		expect(insertBeforeSpy).toHaveBeenCalledTimes(1);
		insertBeforeSpy.mockRestore();
		for (let i = 1; i < 100; i++) {
			expect(domRoot.children[i]).toBe(existingDomNodes[i - 1]);
		}
		document.body.removeChild(domRoot);
	});

	it('P2: 10 synchronous selectionchange dispatches coalesce to 1 handler', async () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const selObs = new SelectionObserver(doc, converter);
		const div = document.createElement('div');
		document.body.appendChild(div);
		selObs.observe(div);

		let handlerCalls = 0;
		const obsInternal = selObs as unknown as { _handleSelectionChange: () => void };
		const origHandle = obsInternal._handleSelectionChange.bind(selObs);
		obsInternal._handleSelectionChange = () => {
			handlerCalls++;
			origHandle();
		};

		for (let i = 0; i < 10; i++) {
			document.dispatchEvent(new Event('selectionchange'));
		}
		await Promise.resolve();
		expect(handlerCalls).toBe(1);

		selObs.destroy();
		document.body.removeChild(div);
	});

	it('B4: DowncastWriter with ViewDocument marks parent dirty on insert', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		const writer = new DowncastWriter(doc);
		const p = writer.createContainerElement('p');
		writer.insert(root, 0, p);
		const dirty = doc._drainDirty();
		expect(dirty.children).toContain(root);
	});

	it('m5: removeObserver calls destroy and disables observer', () => {
		const doc = new ViewDocument();
		const obs = new KeyObserver(doc);
		const div = document.createElement('div');
		document.body.appendChild(div);
		obs.observe(div);
		expect(obs.isEnabled).toBe(true);
		doc.addObserver(obs);
		doc.removeObserver(obs);
		expect(obs.isEnabled).toBe(false);
		document.body.removeChild(div);
	});

	it('I5: zero DOM mutations between compositionstart and compositionend', async () => {
		const doc = new ViewDocument();
		const converter = new DomConverter(doc);
		const renderer = new Renderer(converter, doc);
		const root = doc.createRoot('main');
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		root._domElement = domRoot;
		renderer.attachTo(domRoot);
		doc.attachRenderer(renderer);

		const compObs = new CompositionObserver(doc, renderer);
		doc.addObserver(compObs);
		compObs.observe(domRoot);

		const duringComposition: MutationRecord[] = [];
		const nativeObs = new globalThis.MutationObserver(records => {
			if (!doc.isComposing) return;
			for (const r of records) {
				if (r.type === 'childList' || r.type === 'characterData') {
					duringComposition.push(r);
				}
			}
		});
		nativeObs.observe(domRoot, {
			childList: true,
			characterData: true,
			subtree: true,
		});

		domRoot.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
		expect(doc.isComposing).toBe(true);
		doc.change(w => {
			const p = w.createContainerElement('p');
			w.append(root, p);
			w.append(p, w.createText('queued'));
		});
		doc.change(w => {
			w.append(root, w.createContainerElement('section'));
		});
		expect(duringComposition).toHaveLength(0);

		domRoot.dispatchEvent(new CompositionEvent('compositionend', { data: '你', bubbles: true }));

		await Promise.resolve();
		nativeObs.disconnect();
		expect(domRoot.querySelector('p')).not.toBeNull();

		compObs.destroy();
		document.body.removeChild(domRoot);
	});
});
