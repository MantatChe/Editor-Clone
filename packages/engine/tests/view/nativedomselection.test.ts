// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Conversion } from '../../src/conversion/index.js';
import { Document } from '../../src/model/index.js';
import {
	AttributeElement,
	ContainerElement,
	DomConverter,
	EmptyElement,
	Renderer,
	ViewDocument,
	ViewPosition,
	ViewSelection,
	ViewText,
	viewPositionContribution,
	readBeforeInputTargetToViewSelection,
	resolveBeforeInputViewSelection,
	readNativeSelectionToViewSelection,
} from '../../src/view/index.js';

describe('readNativeSelectionToViewSelection', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('collapses forward (strong,0)–(strong,1) element-boundary selection to the text end', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').attributeToElement({
			model: { key: 'bold', value: true },
			view: (_value, { writer }) => writer.createAttributeElement('strong', 5),
		});

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.insertText('hello', { bold: true }, p, 0);
		});

		const strongEl = domRoot.querySelector('strong')!;
		domRoot.focus();
		const nativeSel = window.getSelection()!;
		nativeSel.setBaseAndExtent(strongEl, 0, strongEl, 1);
		expect(nativeSel.isCollapsed).toBe(false);

		const viewSel = readNativeSelectionToViewSelection(domRoot, domConverter);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const viewStrong = viewP.getChild(0);
		expect(viewSel!.anchor?.parent).toBe(viewStrong);
		expect(viewSel!.anchor?.offset).toBe(5);
	});

	it('collapses backward (strong,1)–(strong,0) element-boundary selection to the text start', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').attributeToElement({
			model: { key: 'bold', value: true },
			view: (_value, { writer }) => writer.createAttributeElement('strong', 5),
		});

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.insertText('hello', { bold: true }, p, 0);
		});

		const strongEl = domRoot.querySelector('strong')!;
		domRoot.focus();
		const nativeSel = window.getSelection()!;
		nativeSel.setBaseAndExtent(strongEl, 1, strongEl, 0);
		expect(nativeSel.isCollapsed).toBe(false);

		const viewSel = readNativeSelectionToViewSelection(domRoot, domConverter);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const viewStrong = viewP.getChild(0);
		expect(viewSel!.anchor?.parent).toBe(viewStrong);
		expect(viewSel!.anchor?.offset).toBe(0);
	});

	it('collapses (p,0)–(p,1) element-boundary selection to the focus text offset', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('Hello wo大大', p);
		});

		const pEl = domRoot.querySelector('p')!;
		const textNode = pEl.firstChild as globalThis.Text;
		domRoot.focus();
		const nativeSel = window.getSelection()!;
		nativeSel.setBaseAndExtent(pEl, 0, pEl, 1);
		expect(nativeSel.isCollapsed).toBe(false);

		const viewSel = readNativeSelectionToViewSelection(domRoot, domConverter);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);
		expect(viewSel!.anchor?.offset).toBe(textNode.length);
	});

	it('maps a collapsed (p,1) caret to the end of the only text child', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('Hello world.', p);
		});

		const pEl = domRoot.querySelector('p')!;
		const textNode = pEl.firstChild as globalThis.Text;
		domRoot.focus();
		const nativeSel = window.getSelection()!;
		nativeSel.setBaseAndExtent(pEl, 1, pEl, 1);
		expect(nativeSel.isCollapsed).toBe(true);

		const viewSel = readNativeSelectionToViewSelection(domRoot, domConverter);
		expect(viewSel!.isCollapsed).toBe(true);
		expect(viewSel!.focus?.offset).toBe(textNode.length);
	});

	it('preserves intentional full-text-node selections in a single-text <p>', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('Hello wor', p);
		});

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		domRoot.focus();
		const nativeSel = window.getSelection()!;
		nativeSel.setBaseAndExtent(textNode, 0, textNode, textNode.length);
		expect(nativeSel.isCollapsed).toBe(false);

		const viewSel = readNativeSelectionToViewSelection(domRoot, domConverter);
		expect(viewSel!.isCollapsed).toBe(false);
		expect(viewSel!.anchor?.offset).toBe(0);
		expect(viewSel!.focus?.offset).toBe(textNode.length);
	});

	it('preserves intentional partial text-node selections', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('hello', p);
		});

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		domRoot.focus();
		const nativeSel = window.getSelection()!;
		nativeSel.setBaseAndExtent(textNode, 1, textNode, 4);
		expect(nativeSel.isCollapsed).toBe(false);

		const viewSel = readNativeSelectionToViewSelection(domRoot, domConverter);
		expect(viewSel!.isCollapsed).toBe(false);

		expect(viewSel!.anchor?.offset).toBe(1);
		expect(viewSel!.focus?.offset).toBe(4);
	});
});

describe('readBeforeInputTargetToViewSelection', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('collapses deleteContentBackward target range to the caret (not a selection)', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('Hello world.', p);
		});

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const range = {
			collapsed: false,
			startContainer: textNode,
			startOffset: 11,
			endContainer: textNode,
			endOffset: 12,
		};
		const event = {
			inputType: 'deleteContentBackward',
			getTargetRanges: () => [range],
		} as unknown as InputEvent;

		const viewSel = readBeforeInputTargetToViewSelection(domRoot, domConverter, event);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);
		expect(viewSel!.anchor?.offset).toBe(12);
	});

	it('collapses insertText 1-code-unit target highlight to a caret at the focus end', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('Hello world .', p);
		});

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const range = {
			collapsed: false,
			startContainer: textNode,
			startOffset: 11,
			endContainer: textNode,
			endOffset: 12,
		};
		const event = {
			inputType: 'insertText',
			data: '。',
			getTargetRanges: () => [range],
		} as unknown as InputEvent;

		const viewSel = readBeforeInputTargetToViewSelection(domRoot, domConverter, event);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);
		expect(viewSel!.anchor?.offset).toBe(12);
	});

	it('collapses insertText element-boundary target around a <strong> run to the focus end', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').attributeToElement({
			model: { key: 'bold', value: true },
			view: (_value, { writer }) => writer.createAttributeElement('strong', 5),
		});

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.insertText('hello', { bold: true }, p, 0);
		});

		const strongEl = domRoot.querySelector('strong')!;
		const range = {
			collapsed: false,
			startContainer: strongEl,
			startOffset: 0,
			endContainer: strongEl,
			endOffset: 1,
		};
		const event = {
			inputType: 'insertText',
			data: 'x',
			getTargetRanges: () => [range],
		} as unknown as InputEvent;

		const viewSel = readBeforeInputTargetToViewSelection(domRoot, domConverter, event);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		expect(viewSel!.anchor?.parent).toBe(viewP.getChild(0));
		expect(viewSel!.anchor?.offset).toBe(5);
	});

	it('preserves multi-character deleteContentBackward target ranges (selection delete)', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('hello', p);
		});

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const range = {
			collapsed: false,
			startContainer: textNode,
			startOffset: 1,
			endContainer: textNode,
			endOffset: 4,
		};
		const event = {
			inputType: 'deleteContentBackward',
			getTargetRanges: () => [range],
		} as unknown as InputEvent;

		const viewSel = readBeforeInputTargetToViewSelection(domRoot, domConverter, event);
		expect(viewSel!.isCollapsed).toBe(false);
		expect(viewSel!.anchor?.offset).toBe(1);
		expect(viewSel!.focus?.offset).toBe(4);
	});

	it('collapses deleteContentBackward element-boundary target around a <strong> run', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').attributeToElement({
			model: { key: 'bold', value: true },
			view: (_value, { writer }) => writer.createAttributeElement('strong', 5),
		});

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.insertText('hello', { bold: true }, p, 0);
		});

		const strongEl = domRoot.querySelector('strong')!;
		const range = {
			collapsed: false,
			startContainer: strongEl,
			startOffset: 0,
			endContainer: strongEl,
			endOffset: 1,
		};
		const event = {
			inputType: 'deleteContentBackward',
			getTargetRanges: () => [range],
		} as unknown as InputEvent;

		const viewSel = readBeforeInputTargetToViewSelection(domRoot, domConverter, event);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		expect(viewSel!.anchor?.parent).toBe(viewP.getChild(0));
		expect(viewSel!.anchor?.offset).toBe(5);
	});

	it('collapses cross-container deleteContentBackward targets when the native caret is collapsed', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').elementToElement({ view: 'blockquote', model: 'blockQuote' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const quote = w.createElement('blockQuote');
			w.append(quote, model.getRoot('main')!);
			const p = w.createElement('paragraph');
			w.append(p, quote);
			w.appendText('inside', p);
		});

		const blockquoteEl = domRoot.querySelector('blockquote')!;
		const textNode = blockquoteEl.querySelector('p')!.firstChild as globalThis.Text;
		domRoot.focus();
		window.getSelection()!.setBaseAndExtent(textNode, 0, textNode, 0);

		const range = {
			collapsed: false,
			startContainer: textNode,
			startOffset: 0,
			endContainer: blockquoteEl,
			endOffset: 0,
		};
		const event = {
			inputType: 'deleteContentBackward',
			getTargetRanges: () => [range],
		} as unknown as InputEvent;

		const viewSel = readBeforeInputTargetToViewSelection(domRoot, domConverter, event);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);
		expect(viewSel!.anchor?.offset).toBe(0);
	});
});

describe('resolveBeforeInputViewSelection', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('rejects a lagging insertText target that would rewind the current caret', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('helloworld', p);
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const current = new ViewSelection();
		current._setTo(new ViewPosition(viewP, 7), new ViewPosition(viewP, 7), false);

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		const liveRange = document.createRange();
		liveRange.setStart(textNode, 7);
		liveRange.collapse(true);
		nativeSel.addRange(liveRange);

		const staleRange = {
			collapsed: true,
			startContainer: textNode,
			startOffset: 6,
			endContainer: textNode,
			endOffset: 6,
		};
		const event = {
			inputType: 'insertText',
			getTargetRanges: () => [staleRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);
		expect(viewSel!.focus?.offset).toBe(7);
	});

	it('rejects a stale insertText target at the previous block after Enter parked the caret on the root boundary', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p1 = w.createElement('paragraph');
			const p2 = w.createElement('paragraph');
			w.append(p1, model.getRoot('main')!);
			w.appendText('Hello world.', p1);
			w.append(p2, model.getRoot('main')!);
		});

		const current = new ViewSelection();
		current._setTo(new ViewPosition(viewRoot, 1), new ViewPosition(viewRoot, 1), false);

		const firstText = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		const liveRange = document.createRange();
		liveRange.setStart(domRoot, 1);
		liveRange.collapse(true);
		nativeSel.addRange(liveRange);

		const staleRange = {
			collapsed: true,
			startContainer: firstText,
			startOffset: 0,
			endContainer: firstText,
			endOffset: 0,
		};
		const event = {
			inputType: 'insertText',
			data: 'd',
			getTargetRanges: () => [staleRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);
		expect(viewSel!.focus?.parent).toBe(viewRoot);
		expect(viewSel!.focus?.offset).toBe(1);
	});

	it('preserves a full-root current selection when beforeinput target ranges shrink around widgets', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p1 = w.createElement('paragraph');
			const p2 = w.createElement('paragraph');
			w.append(p1, model.getRoot('main')!);
			w.appendText('before', p1);
			w.append(p2, model.getRoot('main')!);
			w.appendText('after', p2);
		});

		const current = new ViewSelection();
		current._setTo(new ViewPosition(viewRoot, 0), new ViewPosition(viewRoot, viewRoot.maxOffset), false);

		const firstText = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const shrunkenRange = {
			collapsed: false,
			startContainer: firstText,
			startOffset: 0,
			endContainer: firstText,
			endOffset: 1,
		};

		for (const inputType of ['insertText', 'deleteContentBackward'] as const) {
			const event = {
				inputType,
				data: inputType === 'insertText' ? 'x' : null,
				getTargetRanges: () => [shrunkenRange],
			} as unknown as InputEvent;

			const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
			expect(viewSel).not.toBeNull();
			expect(viewSel!.isCollapsed).toBe(false);
			expect(viewSel!.anchor?.parent).toBe(viewRoot);
			expect(viewSel!.anchor?.offset).toBe(0);
			expect(viewSel!.focus?.parent).toBe(viewRoot);
			expect(viewSel!.focus?.offset).toBe(viewRoot.maxOffset);
		}
	});

	it('rejects a lagging deleteContentBackward target that would fast-forward the current caret', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').attributeToElement({
			model: { key: 'bold', value: true },
			view: (_value, { writer }) => writer.createAttributeElement('strong', 5),
		});

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.insertText('BB DD', { bold: true }, p, 0);
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const viewStrong = viewP.getChild(0) as AttributeElement;
		const current = new ViewSelection();
		current._setTo(new ViewPosition(viewStrong, 3), new ViewPosition(viewStrong, 3), false);

		const textNode = domRoot.querySelector('strong')!.firstChild as globalThis.Text;
		const staleRange = {
			collapsed: true,
			startContainer: textNode,
			startOffset: textNode.data.length,
			endContainer: textNode,
			endOffset: textNode.data.length,
		};
		const event = {
			inputType: 'deleteContentBackward',
			getTargetRanges: () => [staleRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);
		expect(viewSel!.focus?.offset).toBe(3);
	});

	it('trusts a deleteContentBackward target when the caret jumped far forward', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('hello world', p);
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const current = new ViewSelection();
		current._setTo(new ViewPosition(viewP, 1), new ViewPosition(viewP, 1), false);

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const targetRange = {
			collapsed: true,
			startContainer: textNode,
			startOffset: 8,
			endContainer: textNode,
			endOffset: 8,
		};
		const event = {
			inputType: 'deleteContentBackward',
			getTargetRanges: () => [targetRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);
		expect(viewSel!.focus?.offset).toBe(8);
	});

	it('keeps the insertText target when native merely sits ahead of it', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('helloworld', p);
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const current = new ViewSelection();
		current._setTo(new ViewPosition(viewP, 6), new ViewPosition(viewP, 6), false);

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		const liveRange = document.createRange();
		liveRange.setStart(textNode, 7);
		liveRange.collapse(true);
		nativeSel.addRange(liveRange);

		const targetRange = {
			collapsed: true,
			startContainer: textNode,
			startOffset: 6,
			endContainer: textNode,
			endOffset: 6,
		};
		const event = {
			inputType: 'insertText',
			getTargetRanges: () => [targetRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel!.focus?.offset).toBe(6);
	});

	it('uses dom-agreed target/native after a click when the engine selection lags', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('helloworld', p);
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const current = new ViewSelection();
		current._setTo(new ViewPosition(viewP, 10), new ViewPosition(viewP, 10), false);

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		const liveRange = document.createRange();
		liveRange.setStart(textNode, 5);
		liveRange.collapse(true);
		nativeSel.addRange(liveRange);

		const clickRange = {
			collapsed: true,
			startContainer: textNode,
			startOffset: 5,
			endContainer: textNode,
			endOffset: 5,
		};
		const event = {
			inputType: 'insertText',
			getTargetRanges: () => [clickRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel!.focus?.offset).toBe(5);
	});

	it('rejects stale insertText targets in a sibling nested paragraph after Enter', () => {
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		const viewContent = new ContainerElement(viewDoc, 'div');
		const viewP1 = new ContainerElement(viewDoc, 'p');
		const viewP2 = new ContainerElement(viewDoc, 'p');
		const bodyText = new ViewText(viewDoc, 'Body');
		viewP1._appendChild(bodyText);
		viewContent._appendChild([viewP1, viewP2]);
		viewRoot._appendChild(viewContent);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		viewDoc._markToSync('children', viewRoot);
		renderer.render();

		const current = new ViewSelection();
		current._setTo(new ViewPosition(viewP2, 0), new ViewPosition(viewP2, 0), false);

		const bodyDom = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const staleRange = {
			collapsed: true,
			startContainer: bodyDom,
			startOffset: 4,
			endContainer: bodyDom,
			endOffset: 4,
		};
		const event = {
			inputType: 'insertText',
			data: 'Next',
			getTargetRanges: () => [staleRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel!.focus?.parent).toBe(viewP2);
		expect(viewSel!.focus?.offset).toBe(0);
	});

	it('prefers engine caret after inline widget over dom-agreed stale text target', () => {
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		const viewP = new ContainerElement(viewDoc, 'p');
		const prefix = new ViewText(viewDoc, 'Prefix ');
		const widget = new ContainerElement(viewDoc, 'span');
		widget._setAttribute('data-editor-clone-widget', 'true');
		widget._setAttribute('contenteditable', 'false');
		widget._appendChild(new ViewText(viewDoc, 'E=mc^2'));
		viewP._appendChild([prefix, widget]);
		viewRoot._appendChild(viewP);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		viewDoc._markToSync('children', viewRoot);
		renderer.render();

		const afterWidget = prefix.data.length + viewPositionContribution(widget);
		const current = new ViewSelection();
		current._setTo(new ViewPosition(viewP, afterWidget), new ViewPosition(viewP, afterWidget), false);

		const prefixDom = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		const liveRange = document.createRange();
		liveRange.setStart(prefixDom, prefixDom.length);
		liveRange.collapse(true);
		nativeSel.addRange(liveRange);

		const staleRange = {
			collapsed: true,
			startContainer: prefixDom,
			startOffset: prefixDom.length,
			endContainer: prefixDom,
			endOffset: prefixDom.length,
		};
		const event = {
			inputType: 'insertText',
			data: 'suffix',
			getTargetRanges: () => [staleRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel!.focus?.parent).toBe(viewP);
		expect(viewSel!.focus?.offset).toBe(afterWidget);
	});

	it('trusts the live native caret before preserved trailing whitespace in pre-wrap when the insert target maps inside <strong>', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').attributeToElement({
			model: { key: 'bold', value: true },
			view: (_value, { writer }) => writer.createAttributeElement('strong', 5),
		});

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		domRoot.style.whiteSpace = 'pre-wrap';
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.insertText('H', p, 0);
			w.insertText(' asdd . ', { bold: true }, p, 1);
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const current = new ViewSelection();
		current._setTo(new ViewPosition(viewP, viewP.maxOffset), new ViewPosition(viewP, viewP.maxOffset), false);

		const strongText = domRoot.querySelector('strong')!.firstChild as globalThis.Text;
		const beforeTrailingSpace = strongText.length - 1;
		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		const liveRange = document.createRange();
		liveRange.setStart(strongText, beforeTrailingSpace);
		liveRange.collapse(true);
		nativeSel.addRange(liveRange);

		const targetRange = {
			collapsed: true,
			startContainer: strongText,
			startOffset: beforeTrailingSpace,
			endContainer: strongText,
			endOffset: beforeTrailingSpace,
		};
		const event = {
			inputType: 'insertText',
			data: 'x',
			getTargetRanges: () => [targetRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(true);
		expect(viewSel!.focus?.offset).not.toBe(viewP.maxOffset);
		if (viewSel!.focus?.parent === viewP) {
			expect(viewSel!.focus?.offset).toBe(viewP.maxOffset - 1);
		} else {
			expect(viewSel!.focus?.offset).toBe(beforeTrailingSpace);
		}
	});

	it('bumps a stale insertText target past a following inline widget', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.insertText('Prefix ', p, 0);
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const widget = new ContainerElement(viewDoc, 'span');
		widget._setAttribute('data-editor-clone-widget', 'true');
		widget._appendChild(new ViewText(viewDoc, ''));
		viewP._appendChild(widget);

		const current = new ViewSelection();
		current._setTo(
			new ViewPosition(viewP, viewP.maxOffset),
			new ViewPosition(viewP, viewP.maxOffset),
			false,
		);

		const prefixDom = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const targetRange = {
			collapsed: true,
			startContainer: prefixDom,
			startOffset: prefixDom.length,
			endContainer: prefixDom,
			endOffset: prefixDom.length,
		};
		const event = {
			inputType: 'insertText',
			data: 'suffix',
			getTargetRanges: () => [targetRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.focus?.offset).toBe(viewP.maxOffset);
	});

	it('ignores native selections whose focus is outside the editable root', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const outside = document.createTextNode('outside probe text');
		document.body.appendChild(outside);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('hello', p);
		});

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const nativeSel = window.getSelection()!;
		nativeSel.setBaseAndExtent(textNode, 1, outside, 3);

		expect(readNativeSelectionToViewSelection(domRoot, domConverter)).toBeNull();
	});

	it('ignores beforeinput target ranges whose end is outside the editable root', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const outside = document.createTextNode('outside probe text');
		document.body.appendChild(outside);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('hello', p);
		});

		const textNode = domRoot.querySelector('p')!.firstChild as globalThis.Text;
		const event = {
			inputType: 'insertText',
			getTargetRanges: () => [
				{
					collapsed: false,
					startContainer: textNode,
					startOffset: 1,
					endContainer: outside,
					endOffset: 3,
				},
			],
		} as unknown as InputEvent;

		expect(readBeforeInputTargetToViewSelection(domRoot, domConverter, event)).toBeNull();
	});
});

describe('widget object selection', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	function mountWidgetFixture(): {
		domRoot: HTMLDivElement;
		domConverter: DomConverter;
		viewRoot: ContainerElement;
		viewWidget: ContainerElement;
	} {
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		const viewWidget = new ContainerElement(viewDoc, 'figure');
		viewWidget._setAttribute('class', 'image editor-widget');
		viewWidget._setAttribute('data-editor-clone-widget', 'true');
		viewWidget._setAttribute('contenteditable', 'false');
		const img = new EmptyElement(viewDoc, 'img');
		img._setAttribute('src', 'https://example.test/a.png');
		img._setAttribute('alt', 'probe');
		viewWidget._appendChild(img);
		viewRoot._appendChild(viewWidget);

		const domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		viewDoc._markToSync('children', viewRoot);
		renderer.render();

		return { domRoot, domConverter, viewRoot, viewWidget };
	}

	it('expands a collapsed DOM click inside a widget to a non-collapsed object selection', () => {
		const { domRoot, domConverter, viewRoot, viewWidget } = mountWidgetFixture();
		const figureDom = domRoot.querySelector('figure')!;
		const imgDom = figureDom.querySelector('img')!;

		domRoot.focus();
		const nativeSel = window.getSelection()!;
		nativeSel.setBaseAndExtent(imgDom, 0, imgDom, 0);

		const viewSel = readNativeSelectionToViewSelection(domRoot, domConverter);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(false);
		expect(viewSel!.anchor?.parent).toBe(viewRoot);
		expect(viewSel!.focus?.parent).toBe(viewRoot);
		expect(viewSel!.anchor?.offset).toBe(0);
		expect(viewSel!.focus?.offset).toBe(viewWidget.offsetSize);
	});

	it('preserves widget object selection on insertText beforeinput when DOM reports a collapsed caret inside the widget', () => {
		const { domRoot, domConverter, viewRoot, viewWidget } = mountWidgetFixture();
		const imgDom = domRoot.querySelector('img')!;

		const current = new ViewSelection();
		current._setTo(
			new ViewPosition(viewRoot, 0),
			new ViewPosition(viewRoot, viewPositionContribution(viewWidget)),
			false,
		);

		const staleRange = {
			collapsed: true,
			startContainer: imgDom,
			startOffset: 0,
			endContainer: imgDom,
			endOffset: 0,
		};
		const event = {
			inputType: 'insertText',
			data: 'x',
			getTargetRanges: () => [staleRange],
		} as unknown as InputEvent;

		const viewSel = resolveBeforeInputViewSelection(domRoot, domConverter, event, current);
		expect(viewSel).not.toBeNull();
		expect(viewSel!.isCollapsed).toBe(false);
		expect(viewSel!.anchor?.offset).toBe(0);
		expect(viewSel!.focus?.offset).toBe(viewWidget.offsetSize);
	});
});
