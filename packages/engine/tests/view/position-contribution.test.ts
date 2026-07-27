// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Conversion } from '../../src/conversion/index.js';
import { Document } from '../../src/model/index.js';
import {
	AttributeElement,
	ContainerElement,
	DomConverter,
	Renderer,
	ViewDocument,
	ViewPosition,
	DowncastWriter,
	viewPositionContribution,
	readNativeSelectionToViewSelection,
} from '../../src/view/index.js';

describe('viewPositionContribution', () => {
	it('uses inner text width for AttributeElement siblings', () => {
		const doc = new ViewDocument();
		const writer = new DowncastWriter(doc);
		const strong = new AttributeElement(doc, 'strong', 5);
		writer.append(strong, writer.createText('hi'));

		expect(viewPositionContribution(new AttributeElement(null, 'strong', 5))).toBe(0);
		expect(viewPositionContribution(strong)).toBe(2);

		const p = writer.createContainerElement('p');
		writer.append(p, strong);
		expect(p.maxOffset).toBe(2);
	});

	it('counts empty container siblings as one structural offset', () => {
		const doc = new ViewDocument();
		const writer = new DowncastWriter(doc);
		const p = writer.createContainerElement('p');
		const bookmark = writer.createContainerElement('a');
		writer.append(p, bookmark);
		writer.append(p, writer.createText('Section target'));

		expect(viewPositionContribution(bookmark)).toBe(1);
		expect(p.maxOffset).toBe(15);
	});

	it('maps DOM caret after <strong> to the correct view/model offsets', () => {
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
			w.insertText(' world', {}, p, 'end');
		});

		const plain = [...domRoot.querySelector('p')!.childNodes].find(n => n.nodeType === 3) as Text;
		window.getSelection()!.setBaseAndExtent(plain, 0, plain, 0);

		const viewSel = readNativeSelectionToViewSelection(domRoot, domConverter);
		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		expect(viewSel!.anchor?.parent).toBe(viewP);
		expect(viewSel!.anchor?.offset).toBe(5);

		const modelPos = conversion.mapper.toModelPosition(viewSel!.anchor!);
		expect(modelPos.offset).toBe(5);

		const domPoint = domConverter.viewPositionToDom(new ViewPosition(viewP, 5));
		expect(domPoint!.node).toBe(plain);
		expect(domPoint!.offset).toBe(0);
	});

	it('maps caret to the inner end of a trailing <strong> wrapper', () => {
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		const writer = new DowncastWriter(viewDoc);
		const viewP = writer.createContainerElement('p');
		writer.append(viewRoot, viewP);
		const strong = writer.createAttributeElement('strong', 5);
		writer.append(strong, writer.createText('hi'));
		writer.append(viewP, strong);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		const strongDomText = domRoot.querySelector('strong')!.firstChild as Text;
		const endPoint = domConverter.viewPositionToDom(new ViewPosition(viewP, 2));
		expect(endPoint!.node).toBe(strongDomText);
		expect(endPoint!.offset).toBe(2);
	});

	it('maps a root start boundary through the first inline-only block to its text start', () => {
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		const writer = new DowncastWriter(viewDoc);
		const viewP = writer.createContainerElement('p');
		writer.append(viewRoot, viewP);
		const strong = writer.createAttributeElement('strong', 5);
		writer.append(strong, writer.createText('before'));
		writer.append(viewP, strong);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		const strongDomText = domRoot.querySelector('strong')!.firstChild as Text;
		const startPoint = domConverter.viewPositionToDom(new ViewPosition(viewRoot, 0));
		expect(startPoint!.node).toBe(strongDomText);
		expect(startPoint!.offset).toBe(0);
	});

	it('maps a root end boundary through the final inline-only block to its text end', () => {
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		const writer = new DowncastWriter(viewDoc);
		const viewP = writer.createContainerElement('p');
		writer.append(viewRoot, viewP);
		const strong = writer.createAttributeElement('strong', 5);
		writer.append(strong, writer.createText('after'));
		writer.append(viewP, strong);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		const strongDomText = domRoot.querySelector('strong')!.firstChild as Text;
		const endPoint = domConverter.viewPositionToDom(new ViewPosition(viewRoot, 1));
		expect(endPoint!.node).toBe(strongDomText);
		expect(endPoint!.offset).toBe(5);
	});

	it('keeps root boundaries outside nested structural blocks', () => {
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		const writer = new DowncastWriter(viewDoc);
		const table = writer.createContainerElement('table');
		const row = writer.createContainerElement('tr');
		const cell = writer.createContainerElement('td');
		writer.append(cell, writer.createText('cell'));
		writer.append(row, cell);
		writer.append(table, row);
		writer.append(viewRoot, table);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		const endPoint = domConverter.viewPositionToDom(new ViewPosition(viewRoot, 1));
		expect(endPoint!.node).toBe(domRoot);
		expect(endPoint!.offset).toBe(1);
	});

	afterEach(() => {
		document.body.innerHTML = '';
	});
});
