// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Document, Element, Marker, Position, Range, Text, type DiffItem } from '../src/model/index.js';
import { ContainerElement, DowncastWriter, ViewDocument, ViewDocumentFragment, ViewText } from '../src/view/index.js';
import HtmlDataProcessor from '../src/dataprocessor/htmldataprocessor.js';
import { HtmlWriter } from '../src/dataprocessor/htmlwriter.js';

describe('issue corpus engine P0/P1 regressions', () => {
	it('row 4521: removed marker stale API access throws instead of exposing old state', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('paragraph', undefined, [new Text('abc')])]);
		let removed!: Marker;

		doc.change(writer => {
			const paragraph = root.getChild(0) as Element;
			removed = writer.addMarker('comment:removed', {
				range: new Range(Position.fromParentAndOffset(paragraph, 0), Position.fromParentAndOffset(paragraph, 1)),
				usingOperation: true,
				affectsData: false,
			});
			writer.removeMarker(removed);
		});

		expect(doc.markers.has('comment:removed')).toBe(false);
		expect(() => removed.managedUsingOperations).toThrow(/marker.*destroyed/i);
		expect(() => removed.getRange()).toThrow(/marker.*destroyed/i);
	});


	it('row 6696: element-range attribute operations do not recurse into child text', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const paragraph = new Element('paragraph', undefined, [new Text('child')]);
		root._insertChild(0, [paragraph]);

		doc.change(writer => {
			writer.setAttribute(
				'data-row6696',
				'yes',
				new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 1)),
			);
		});

		expect(paragraph.getAttribute('data-row6696')).toBe('yes');
		expect((paragraph.getChild(0) as Text).hasAttribute('data-row6696')).toBe(false);
	});

	it('row 11194 / reference-editor#11389: toggling marker affectsData emits change:data marker diffs', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const paragraph = new Element('paragraph', undefined, [new Text('abc')]);
		root._insertChild(0, [paragraph]);
		const markerRange = new Range(Position.fromParentAndOffset(paragraph, 0), Position.fromParentAndOffset(paragraph, 3));
		let markerChangeCount = 0;

		doc.change(writer => {
			writer.addMarker('comment:1', { range: markerRange, usingOperation: true, affectsData: false });
		});
		doc.on('change:data', (_info, payload) => {
			if (
				payload.changes.some(
					change => change.type === 'marker' && change.name === 'comment:1' && change.affectsData === true,
				)
			) {
				markerChangeCount += 1;
			}
		});

		doc.change(writer => {
			writer.updateMarker('comment:1', { affectsData: true });
		});

		expect(doc.markers.get('comment:1')?.affectsData).toBe(true);
		expect(markerChangeCount).toBe(1);
	});

	it('row 11218 / reference-editor#11415: marker fires change:data with old and new marker data', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const paragraph = new Element('paragraph', undefined, [new Text('abc')]);
		root._insertChild(0, [paragraph]);
		const range = new Range(Position.fromParentAndOffset(paragraph, 0), Position.fromParentAndOffset(paragraph, 2));
		let marker!: Marker;
		const events: Array<{
			oldAffectsData: boolean;
			newAffectsData: boolean;
			oldRange: Range;
			newRange: Range;
		}> = [];

		doc.change(writer => {
			marker = writer.addMarker('comment:1', { range, usingOperation: true, affectsData: false });
		});
		marker.on('change:data', (_info, oldData, newData) => {
			events.push({
				oldAffectsData: oldData.affectsData,
				newAffectsData: newData.affectsData,
				oldRange: oldData.range,
				newRange: newData.range,
			});
		});

		doc.change(writer => {
			writer.updateMarker('comment:1', {
				range: new Range(Position.fromParentAndOffset(paragraph, 1), Position.fromParentAndOffset(paragraph, 3)),
				affectsData: true,
			});
		});

		expect(events).toHaveLength(1);
		expect(events[0]!.oldAffectsData).toBe(false);
		expect(events[0]!.newAffectsData).toBe(true);
		expect(events[0]!.oldRange.isEqual(range)).toBe(true);
		expect(events[0]!.newRange.start.offset).toBe(1);
		expect(events[0]!.newRange.end.offset).toBe(3);
	});

	it('row 11219 / reference-editor#11416: marker diffs expose oldMarkerData and newMarkerData', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		const paragraph = new Element('paragraph', undefined, [new Text('abc')]);
		root._insertChild(0, [paragraph]);
		let markerDiff: Extract<DiffItem, { type: 'marker' }> | null = null;

		doc.change(writer => {
			writer.addMarker('comment:1', {
				range: new Range(Position.fromParentAndOffset(paragraph, 0), Position.fromParentAndOffset(paragraph, 1)),
				usingOperation: true,
				affectsData: false,
			});
		});
		doc.on('change:data', (_info, payload) => {
			markerDiff =
				(payload.changes.find(change => change.type === 'marker' && change.name === 'comment:1') as Extract<
					DiffItem,
					{ type: 'marker' }
				>) ?? null;
		});

		doc.change(writer => {
			writer.updateMarker('comment:1', { affectsData: true });
		});

		expect(markerDiff?.oldMarkerData?.affectsData).toBe(false);
		expect(markerDiff?.newMarkerData?.affectsData).toBe(true);
		expect(markerDiff?.oldMarkerData?.range?.start.offset).toBe(0);
		expect(markerDiff?.newMarkerData?.range?.end.offset).toBe(1);
	});

	it('row 6747 / reference-editor#4530: DOM to view conversion keeps a non-breaking space between inline elements', () => {
		const processor = new HtmlDataProcessor();
		const fragment = processor.toView(
			'<p><a href="http://es.wikipedia.org/wiki/Idioma_occitano">provenzal</a>&nbsp;<i>lenguatge</i></p>',
		);
		const paragraph = fragment.getChild(0) as ContainerElement;
		const separator = paragraph.getChild(1) as ViewText;

		expect(separator.data).toBe('\u00A0');
		expect(processor.toData(fragment)).toBe(
			'<p><a href="http://es.wikipedia.org/wiki/Idioma_occitano">provenzal</a>&nbsp;<i>lenguatge</i></p>',
		);
	});

	it('row 10115 / reference-editor#9861: comment preservation keeps a leading HTML comment', () => {
		const processor = new HtmlDataProcessor();
		processor.enableCommentPreservation(true);

		const fragment = processor.toView('<!--COMMENT 1--><p>PARAGRAPH 1</p><!--COMMENT 2-->');

		expect(fragment.childCount).toBe(3);
		expect((fragment.getChild(0) as ContainerElement).name).toBe('editor-html-comment');
		expect(processor.toData(fragment)).toBe('<!--COMMENT 1--><p>PARAGRAPH 1</p><!--COMMENT 2-->');
	});

	it('row 10989 / reference-editor#11110: explicit style preservation keeps a leading style element in body order', () => {
		const processor = new HtmlDataProcessor();
		processor.allowStyleElements(true);

		const fragment = processor.toView('<style>p { color: red}</style><p>PARAGRAPH</p>');

		expect((fragment.getChild(0) as ContainerElement).name).toBe('style');
		expect(processor.toData(fragment)).toBe('<style>p { color: red}</style><p>PARAGRAPH</p>');
	});

	it('row 13441 / reference-editor#14756: strips HTML comments from explicitly preserved style text', () => {
		const processor = new HtmlDataProcessor();
		processor.allowStyleElements(true);

		const fragment = processor.toView('<style>pre <!-- Comment --> post</style>');

		expect(processor.toData(fragment)).toBe('<style>pre  post</style>');
		expect(processor.toData(fragment)).not.toContain('<!--');
		expect(processor.toData(fragment)).not.toContain('Comment');
	});

	it('row 6902: downcast class arrays serialize as space-separated class names', () => {
		const viewDoc = new ViewDocument();
		const writer = new DowncastWriter(viewDoc);
		const fragment = new ViewDocumentFragment();
		const element = writer.createContainerElement('span', {
			class: ['tag-type', 'tag-type-content'],
		});
		element._appendChild(new ContainerElement(viewDoc, 'em'));
		fragment._appendChild(element);

		expect(new HtmlWriter().getHtml(fragment)).toBe('<span class="tag-type tag-type-content"><em></em></span>');
	});

	it('row 11589: invalid writer.setSelection throws without replacing the previous valid selection', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		root._insertChild(0, [new Element('paragraph', undefined, [new Text('abcd')])]);
		const paragraph = root.getChild(0) as Element;
		const staleRange = new Range(Position.fromParentAndOffset(paragraph, 4));
		let error: unknown = null;

		doc.change(writer => {
			writer.setSelection(writer.createPositionAt(root, 0));
			writer.remove(paragraph);
			try {
				writer.setSelection(staleRange);
			} catch (caught) {
				error = caught;
			}
		});

		expect(error).toBeInstanceOf(RangeError);
		expect(doc.selection.getFirstPosition()?.parent).toBe(root);
		expect(doc.selection.getFirstPosition()?.offset).toBe(0);
	});
});
