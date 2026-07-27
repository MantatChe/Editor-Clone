// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
	Conversion,
	ConversionHelpers,
	DowncastDispatcher,
	Mapper,
	UpcastDispatcher,
} from '../../src/conversion/index.js';
import { Document, Element, Position, Range, Text } from '../../src/model/index.js';
import {
	ContainerElement,
	DomConverter,
	Renderer,
	ViewDocument,
	ViewDocumentFragment,
	ViewPosition,
	ViewText,
	AttributeElement,
} from '../../src/view/index.js';

describe('Mapper position round-trip', () => {
	it('maps model positions to view and back', () => {
		const mapper = new Mapper();
		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('hello', p);
		});

		const paragraph = model.getRoot('main')!.getChild(0) as Element;
		const text = paragraph.getChild(0) as Text;
		const viewP = new ContainerElement(viewDoc, 'p');
		const viewText = new ViewText(viewDoc, 'hello');
		viewP._appendChild(viewText);
		viewRoot._appendChild(viewP);

		mapper.bindElements(paragraph, viewP);
		mapper.bindText(text, viewText);

		const modelPos = Position.fromParentAndOffset(paragraph, 2);
		const viewPos = mapper.toViewPosition(modelPos);
		expect(viewPos.parent).toBe(viewP);
		expect(viewPos.offset).toBe(2);

		const roundTrip = mapper.toModelPosition(viewPos);
		expect(roundTrip.isEqual(modelPos)).toBe(true);
	});


	it('row 11720 / reference-editor#12116: unmapped orphan view position fails without null-parent crash', () => {
		const mapper = new Mapper();
		const viewDoc = new ViewDocument();
		const orphan = new ContainerElement(viewDoc, 'span');

		expect(() => mapper.toModelPosition(new ViewPosition(orphan, 0))).toThrow(RangeError);
		expect(() => mapper.toModelPosition(new ViewPosition(orphan, 0))).toThrow(
			'Mapper.toModelPosition: no model mapping for view position',
		);
	});

	it('maps view positions against the current view tree after sibling churn', () => {
		const mapper = new Mapper();
		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('a', p);
			w.appendText('b', p);
		});

		const paragraph = root.getChild(0) as Element;
		const modelA = paragraph.getChild(0) as Text;
		const modelB = paragraph.getChild(1) as Text;
		const viewP = new ContainerElement(viewDoc, 'p');
		const viewA = new ViewText(viewDoc, 'a');
		const viewB = new ViewText(viewDoc, 'b');
		viewP._appendChild(viewA);
		viewP._appendChild(viewB);
		viewRoot._appendChild(viewP);

		mapper.bindElements(paragraph, viewP);
		mapper.bindText(modelA, viewA);
		mapper.bindText(modelB, viewB);

		// Warm any internal offset bookkeeping for viewB at offset 1.
		expect(mapper.toModelPosition(new ViewPosition(viewP, 1)).offset).toBe(1);

		// A renderer/downcast pass can insert a transient sibling before the
		// already-bound text (e.g. bold wrappers/text splits).  Mapping must use
		// the live sibling offset, not a stale cached offset for viewB.
		viewP._insertChild(1, new ViewText(viewDoc, 'x'));

		expect(mapper.toModelPosition(new ViewPosition(viewP, 2)).offset).toBe(1);
	});

	it('round-trips positions after empty inline container siblings', () => {
		const mapper = new Mapper();
		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');

		model.change(w => {
			const paragraph = w.createElement('paragraph');
			const bookmark = w.createElement('bookmark');
			w.append(paragraph, root);
			w.append(bookmark, paragraph);
			w.appendText('Section target', paragraph);
		});

		const paragraph = root.getChild(0) as Element;
		const bookmark = paragraph.getChild(0) as Element;
		const text = paragraph.getChild(1) as Text;
		const viewP = new ContainerElement(viewDoc, 'p');
		const viewBookmark = new ContainerElement(viewDoc, 'a');
		const viewText = new ViewText(viewDoc, 'Section target');
		viewP._appendChild(viewBookmark);
		viewP._appendChild(viewText);
		viewRoot._appendChild(viewP);

		mapper.bindElements(paragraph, viewP);
		mapper.bindElements(bookmark, viewBookmark);
		mapper.bindText(text, viewText);

		const modelEnd = Position.fromParentAndOffset(paragraph, paragraph.maxOffset);
		const viewEnd = mapper.toViewPosition(modelEnd);
		expect(viewEnd.offset).toBe(viewP.maxOffset);
		expect(mapper.toModelPosition(viewEnd).offset).toBe(paragraph.maxOffset);
	});

	it('falls back to ancestor offsets when an inline view text binding points at a moved model text', () => {
		const mapper = new Mapper();
		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.insertText('Hello w', p);
			w.insertText('     ', { bold: true }, p);
			w.insertText('orld.', p);
			const trash = w.createElement('paragraph');
			w.append(trash, root);
			w.insertText('------------', trash);
			w.insertText('stale', { bold: true }, trash);
			w.remove(Range.createIn(trash));
			w.remove(trash);
		});

		const paragraph = root.getChild(0) as Element;
		const liveLeft = paragraph.getChild(0) as Text;
		const liveRight = paragraph.getChild(2) as Text;
		const staleMovedText = model.graveyard.getChild(1) as Text;

		const viewP = new ContainerElement(viewDoc, 'p');
		const viewLeft = new ViewText(viewDoc, 'Hello w');
		const viewStrong = new AttributeElement(viewDoc, 'strong', 10);
		const viewSpaces = new ViewText(viewDoc, '     ');
		const viewRight = new ViewText(viewDoc, 'orld.');
		viewStrong._appendChild(viewSpaces);
		viewP._appendChild(viewLeft);
		viewP._appendChild(viewStrong);
		viewP._appendChild(viewRight);
		viewRoot._appendChild(viewP);

		mapper.bindElements(paragraph, viewP);
		mapper.bindText(liveLeft, viewLeft);
		mapper.bindText(staleMovedText, viewSpaces);
		mapper.bindText(liveRight, viewRight);

		// If the direct ViewText→Text mapping is trusted blindly, this returns
		// graveyard offset 13. The live tree position is after "Hello w" + one
		// bold space, i.e. paragraph offset 8.
		expect(mapper.toModelPosition(new ViewPosition(viewStrong, 1)).parent).toBe(paragraph);
		expect(mapper.toModelPosition(new ViewPosition(viewStrong, 1)).offset).toBe(8);
	});

	it('row 11583 / reference-editor#11916: deleted inline widget change position maps to the container, not a text node', () => {
		const mapper = new Mapper();
		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		let removedPosition!: Position;

		model.change(w => {
			const paragraph = w.createElement('paragraph');
			w.append(paragraph, root);
			w.appendText('A', paragraph);
			w.append(w.createElement('inlineImage'), paragraph);
			w.appendText('B', paragraph);
		});

		const paragraph = root.getChild(0) as Element;
		const modelA = paragraph.getChild(0) as Text;
		const inlineImage = paragraph.getChild(1) as Element;
		const modelB = paragraph.getChild(2) as Text;
		const viewP = new ContainerElement(viewDoc, 'p');
		const viewA = new ViewText(viewDoc, 'A');
		const viewInlineImage = new ContainerElement(viewDoc, 'span');
		const viewB = new ViewText(viewDoc, 'B');
		viewP._appendChild(viewA);
		viewP._appendChild(viewInlineImage);
		viewP._appendChild(viewB);
		viewRoot._appendChild(viewP);

		mapper.bindElements(paragraph, viewP);
		mapper.bindText(modelA, viewA);
		mapper.bindElements(inlineImage, viewInlineImage);
		mapper.bindText(modelB, viewB);

		model.on('change:data', (_info, payload) => {
			const remove = payload.changes.find(change => change.type === 'remove');
			if (remove?.type === 'remove') {
				removedPosition = remove.position;
			}
		});

		model.change(w => {
			w.remove(inlineImage);
		});
		mapper.unbindModelSubtree(inlineImage);
		viewP._removeChildren(1, 1);

		const viewPosition = mapper.toViewPosition(removedPosition);

		expect(viewPosition.parent).toBe(viewP);
		expect(viewPosition.offset).toBe(1);
		expect(viewP.getChild(viewPosition.offset)).toBe(viewB);
		expect(mapper.toModelPosition(viewPosition).parent).toBe(paragraph);
		expect(mapper.toModelPosition(viewPosition).offset).toBe(1);
	});
});

describe('Upcast round-trip', () => {
	it('converts view element and text to model', () => {
		const conversion = new Conversion();
		conversion.for('upcast').elementToElement({ view: 'p', model: 'paragraph' });

		const viewDoc = new ViewDocument();
		const viewP = new ContainerElement(viewDoc, 'p');
		viewP._appendChild(new ViewText(viewDoc, 'hello'));

		const model = new Document();
		const root = model.createRoot();
		model.change(w => {
			const cursor = w.createElement('paragraph');
			w.append(cursor, root);
			conversion.upcast.convert(viewP, w, cursor);
		});

		const paragraph = model.getRoot('main')!.getChild(0) as Element;
		expect(paragraph.name).toBe('paragraph');
		expect((paragraph.getChild(0) as Text).data).toBe('hello');
	});

	it('row 12598 / reference-editor#13383: specific class upcasts still run after a classes:true converter', () => {
		const conversion = new Conversion();
		conversion.for('upcast').elementToElement({
			view: { name: 'a', classes: true },
			model: 'paragraph',
		});
		conversion.upcast.onElement('a', ({ element, consumable, children }) => {
			if (!element.getAttribute('class')?.split(/\s+/).includes('btn-lg')) return null;
			if (!consumable.consume(element, 'classes:btn-lg')) return null;
			return {
				name: 'paragraph',
				children: children.map(child =>
					'type' in child
						? { ...child, attributes: { ...(child.attributes ?? {}), linkSize: 'large' } }
						: child,
				),
			};
		});

		const viewDoc = new ViewDocument();
		const viewA = new ContainerElement(viewDoc, 'a');
		viewA._setAttribute('class', 'btn-lg other');
		viewA._appendChild(new ViewText(viewDoc, 'button'));

		const result = conversion.upcast.upcastElement(viewA);

		expect(result.children?.[0]).toMatchObject({
			type: 'text',
			data: 'button',
			attributes: { linkSize: 'large' },
		});
	});
});

describe('Downcast round-trip', () => {
	it('element-to-element downcast creates bound view tree', () => {
		const conversion = new Conversion();
		conversion.for('dataDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		const root = model.createRoot();
		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('world', p);
		});

		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		conversion.syncModelRootToView(model, viewDoc, viewRoot, 'main', conversion.dataDowncast);

		expect(viewRoot.childCount).toBe(1);
		const viewP = viewRoot.getChild(0)!;
		expect(viewP).toBeDefined();
		expect((viewP as ContainerElement).name).toBe('p');
		expect(((viewP as ContainerElement).getChild(0) as ViewText).data).toBe('world');
	});

	it('editing downcast applies editing affordance class', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		const root = model.createRoot();
		model.change(w => {
			w.append(w.createElement('paragraph'), root);
		});

		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		conversion.syncModelRootToView(model, viewDoc, viewRoot, 'main', conversion.editingDowncast);

		const viewP = viewRoot.getChild(0) as ContainerElement;
		expect(viewP.getAttribute('class')).toBe('editor-paragraph');
	});

	it('downcasts text through a freshly inserted parent in the same batch', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const before = w.createElement('paragraph');
			const after = w.createElement('paragraph');
			w.append(before, root);
			w.appendText('before', before);
			w.append(after, root);
			w.appendText('after', after);
		});

		model.change(w => {
			w.remove(w.createRangeIn(root));
			const replacement = w.createElement('paragraph');
			w.append(replacement, root);
			w.insertText('clean slate', replacement, 0);
			w.setSelection(w.createPositionAt(replacement, 'end'));
		});

		expect(viewRoot.childCount).toBe(1);
		const viewP = viewRoot.getChild(0) as ContainerElement;
		expect(viewP.name).toBe('p');
		expect(viewP.childCount).toBe(1);
		expect((viewP.getChild(0) as ViewText).data).toBe('clean slate');
	});

	it('attribute-to-attribute downcast wraps text', () => {
		const conversion = new Conversion();
		conversion.for('dataDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('dataDowncast').attributeToElement({
			model: { key: 'bold', value: true },
			view: 'strong',
		});

		const model = new Document();
		const root = model.createRoot();
		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.insertText('x', { bold: true }, p);
		});

		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		conversion.syncModelRootToView(model, viewDoc, viewRoot, 'main', conversion.dataDowncast);

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const wrapped = viewP.getChild(0)!;
		expect((wrapped as { name?: string }).name).toBe('strong');
	});

	it('editing downcast keeps right-hand text inserted at a stale split offset', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').attributeToElement({
			model: { key: 'bold', value: true },
			view: 'strong',
		});

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.insertText('aa ', p);
			w.insertText('BBBBCCCCDDDD', { bold: true }, p);
			w.insertText(' zz', p);
		});

		const paragraph = root.getChild(0) as Element;
		model.change(w => {
			w.remove(
				new Range(Position.fromParentAndOffset(paragraph, 5), Position.fromParentAndOffset(paragraph, 13)),
			);
			w.insertText(' ', { bold: true }, paragraph, 5);
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		expect(flattenViewText(viewP)).toBe('aa BB DD zz');
		expect([...viewP.getChildren()].map(child => (child as { name?: string }).name ?? 'text')).toEqual([
			'text',
			'strong',
			'strong',
			'strong',
			'text',
		]);
	});

	it('marker downcast fires addMarker handler', () => {
		const conversion = new Conversion();
		let markerCalled = false;
		conversion.editingDowncast.onAddMarker('comment', () => {
			markerCalled = true;
		});
		conversion.for('editingDowncast').markerToElement({ model: 'comment', view: 'comment-start' });

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.addMarker('comment', { range: w.createRangeIn(p), usingOperation: true });
		});

		expect(markerCalled).toBe(true);
	});
});

describe('Conversion facade', () => {
	it('creates three pipelines and helpers', () => {
		const conversion = new Conversion();
		expect(conversion.upcast).toBeInstanceOf(UpcastDispatcher);
		expect(conversion.dataDowncast).toBeInstanceOf(DowncastDispatcher);
		expect(conversion.editingDowncast).toBeInstanceOf(DowncastDispatcher);
		expect(conversion.for('upcast')).toBeInstanceOf(ConversionHelpers);
		expect(conversion.mapper).toBeInstanceOf(Mapper);
	});

	it('unconsumed element does not block another converter', () => {
		const dispatcher = new UpcastDispatcher();
		const doc = new ViewDocument();
		const viewP = new ContainerElement(doc, 'p');

		dispatcher.onElement('p', ({ consumable }) => {
			// Does not consume — returns null
			void consumable;
			return null;
		});
		dispatcher.onElement('p', ({ consumable, children }) => {
			if (!consumable.consume(viewP, 'name')) return null;
			return { name: 'paragraph', children };
		});

		const result = dispatcher.upcastElement(viewP);
		expect(result.name).toBe('paragraph');
	});

	it('merges same-element block attribute upcast results before consuming the element name', () => {
		const dispatcher = new UpcastDispatcher();
		const doc = new ViewDocument();
		const viewP = new ContainerElement(doc, 'p');
		viewP._appendChild(new ViewText(doc, 'merged'));

		dispatcher.onElement('p', ({ children }) => ({
			name: 'paragraph',
			attributes: { alignment: 'center' },
			children,
		}));
		dispatcher.onElement('p', ({ children }) => ({
			name: 'paragraph',
			attributes: { lineHeight: '2' },
			children,
		}));
		dispatcher.onElement('p', ({ consumable, children }) => {
			if (!consumable.consume(viewP, 'name')) return null;
			return {
				name: 'paragraph',
				attributes: { htmlClasses: 'editor-style-lead' },
				children,
			};
		});

		const result = dispatcher.upcastElement(viewP);
		expect(result).toMatchObject({
			name: 'paragraph',
			attributes: {
				alignment: 'center',
				lineHeight: '2',
				htmlClasses: 'editor-style-lead',
			},
		});
		expect(result.children).toEqual([{ type: 'text', data: 'merged' }]);
	});

	it('inserts merged same-element block attributes through the live upcast path', () => {
		const dispatcher = new UpcastDispatcher();
		const doc = new ViewDocument();
		const fragment = new ViewDocumentFragment();
		const viewP = new ContainerElement(doc, 'p');
		viewP._appendChild(new ViewText(doc, 'live'));
		fragment._appendChild(viewP);

		dispatcher.onElement('p', ({ children }) => ({
			name: 'paragraph',
			attributes: { alignment: 'right' },
			children,
		}));
		dispatcher.onElement('p', ({ children }) => ({
			name: 'paragraph',
			attributes: { lineHeight: '1.5' },
			children,
		}));
		dispatcher.onElement('p', ({ consumable, children }) => {
			if (!consumable.consume(viewP, 'name')) return null;
			return {
				name: 'paragraph',
				attributes: { htmlClasses: 'editor-style-callout' },
				children,
			};
		});

		const model = new Document();
		const root = model.createRoot();
		model.change(writer => {
			dispatcher.convert(fragment, writer, root);
		});

		const paragraph = root.getChild(0) as Element;
		expect(paragraph.name).toBe('paragraph');
		expect(Object.fromEntries(paragraph.getAttributes())).toEqual({
			alignment: 'right',
			lineHeight: '1.5',
			htmlClasses: 'editor-style-callout',
		});
		expect((paragraph.getChild(0) as Text).data).toBe('live');
	});
});

describe('Model change → view DOM e2e', () => {
	it('typing into model reflects in rendered DOM', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);

		const domConverter = new DomConverter(viewDoc);
		const renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		domConverter.viewToDom(viewRoot, document);
		renderer.render();

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('typed', p);
		});

		expect(viewRoot.childCount).toBe(1);
		expect(((viewRoot.getChild(0) as ContainerElement).getChild(0) as ViewText).data).toBe('typed');

		renderer.forceRender();
		expect(domRoot.textContent).toContain('typed');

		document.body.removeChild(domRoot);
	});
});

function flattenViewText(node: unknown): string {
	if (node instanceof ViewText) return node.data;
	if (node && typeof node === 'object' && 'getChildren' in node) {
		return [...(node as { getChildren(): Iterable<unknown> }).getChildren()]
			.map(child => flattenViewText(child))
			.join('');
	}
	return '';
}
