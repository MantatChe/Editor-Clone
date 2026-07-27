// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';

import { Document } from '../../src/model/document.js';
import { Element } from '../../src/model/element.js';
import { Position } from '../../src/model/position.js';
import { Range } from '../../src/model/range.js';
import { MarkerOperation } from '../../src/model/operation/markeroperation.js';

function createDocument(): { doc: Document; root: Element } {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	return { doc, root };
}

function pos(parent: Element, offset: number): Position {
	return Position.fromParentAndOffset(parent, offset);
}

describe('P13-S04 marker OT awareness', () => {
	it('operation-managed marker mutations are serialized as MarkerOperation', () => {
		const { doc, root } = createDocument();
		const ops: unknown[] = [];

		doc.change(writer => {
			const paragraph = writer.insertElement('paragraph', root, 'end');
			writer.insertText('ab', paragraph, 'end');
			writer.addMarker('comment:1', {
				range: new Range(pos(paragraph, 0), pos(paragraph, 2)),
				usingOperation: true,
				affectsData: true,
			});
			ops.push(...doc.getPendingOperations());
		});

		expect(ops.at(-1)).toBeInstanceOf(MarkerOperation);
		expect(doc.markers.get('comment:1')!.managedUsingOperations).toBe(true);
		expect(doc.history.length).toBe(3);
	});

	it('direct marker mutations stay out of history but still transform with document operations', () => {
		const { doc, root } = createDocument();
		let paragraph!: Element;

		doc.change(writer => {
			paragraph = writer.insertElement('paragraph', root, 'end');
			writer.insertText('abcd', paragraph, 'end');
			writer.addMarker('ui-selection', {
				range: new Range(pos(paragraph, 1), pos(paragraph, 3)),
				usingOperation: false,
			});
		});

		const versionAfterDirectMarker = doc.version;
		const historyAfterDirectMarker = doc.history.length;
		expect(doc.markers.get('ui-selection')!.managedUsingOperations).toBe(false);

		doc.change(writer => {
			writer.insertText('X', paragraph, 0);
		});

		const marker = doc.markers.get('ui-selection')!;
		expect(versionAfterDirectMarker).toBe(historyAfterDirectMarker);
		expect(marker.getStart().offset).toBe(2);
		expect(marker.getEnd().offset).toBe(4);
	});

	it('row 9693 / reference-editor#9243: marker content changes are not hidden by range changes', () => {
		const { doc, root } = createDocument();
		let paragraph!: Element;

		doc.change(writer => {
			paragraph = writer.insertElement('paragraph', root, 'end');
			writer.insertText('abcd', paragraph, 'end');
			writer.addMarker('comment:1', {
				range: new Range(pos(paragraph, 1), pos(paragraph, 3)),
				usingOperation: false,
			});
		});

		const marker = doc.markers.get('comment:1')!;
		const events: string[] = [];
		marker.on('change:range', info => events.push(info.name));
		marker.on('change:content', info => events.push(info.name));

		doc.change(writer => {
			writer.insertText('X', paragraph, 2);
		});

		expect(events).toContain('change:range');
		expect(events).toContain('change:content');
	});

	it('removes markers whose range is deleted by a content operation', () => {
		const { doc, root } = createDocument();
		let paragraph!: Element;

		doc.change(writer => {
			paragraph = writer.insertElement('paragraph', root, 'end');
			writer.insertText('abcd', paragraph, 'end');
			writer.addMarker('comment:delete', {
				range: new Range(pos(paragraph, 1), pos(paragraph, 3)),
				usingOperation: true,
				affectsData: true,
			});
		});

		doc.change(writer => {
			writer.remove(new Range(pos(paragraph, 0), pos(paragraph, 4)));
		});

		expect(doc.markers.has('comment:delete')).toBe(false);
	});

	it('keeps a collapsed marker at the caret when content before it is deleted', () => {
		const { doc, root } = createDocument();
		let paragraph!: Element;

		doc.change(writer => {
			paragraph = writer.insertElement('paragraph', root, 'end');
			writer.insertText('foobar', paragraph, 'end');
			const collapsedAtMiddle = pos(paragraph, 3);
			writer.addMarker('comment:caret', {
				range: new Range(collapsedAtMiddle, collapsedAtMiddle),
				usingOperation: false,
			});
		});

		doc.change(writer => {
			writer.remove(new Range(pos(paragraph, 2), pos(paragraph, 3)));
		});

		const marker = doc.markers.get('comment:caret')!;
		expect(marker).toBeTruthy();
		expect(marker.getRange().isCollapsed).toBe(true);
		expect(marker.getStart().path).toEqual([0, 2]);
		expect(marker.getEnd().path).toEqual([0, 2]);
	});

	it('maps marker positions through split operations', () => {
		const { doc, root } = createDocument();
		let container!: Element;

		doc.change(writer => {
			container = writer.insertElement('container', root, 'end');
			writer.insertElement('item', container, 'end');
			writer.insertElement('item', container, 'end');
			writer.insertElement('item', container, 'end');
			writer.addMarker('comment:tail', {
				range: new Range(pos(container, 2), pos(container, 3)),
				usingOperation: true,
				affectsData: true,
			});
		});

		doc.change(writer => {
			writer.split(pos(container, 1));
		});

		const marker = doc.markers.get('comment:tail')!;
		expect(marker.getStart().path).toEqual([1, 1]);
		expect(marker.getEnd().path).toEqual([1, 2]);
	});

	it('maps marker positions through merge operations', () => {
		const { doc, root } = createDocument();
		let right!: Element;

		doc.change(writer => {
			const left = writer.insertElement('box', root, 'end');
			writer.insertElement('leftChild', left, 'end');
			right = writer.insertElement('box', root, 'end');
			writer.insertElement('rightChild', right, 'end');
			writer.addMarker('comment:right', {
				range: new Range(pos(right, 0), pos(right, 1)),
				usingOperation: true,
				affectsData: true,
			});
		});

		doc.change(writer => {
			writer.merge(pos(root, 1));
		});

		const marker = doc.markers.get('comment:right')!;
		expect(marker.getStart().path).toEqual([0, 1]);
		expect(marker.getEnd().path).toEqual([0, 2]);
	});

	it('row 14175 / reference-editor#15878: maps a marker from moved merge content to the boundary after the merged block', () => {
		const { doc, root } = createDocument();
		let rightParagraph!: Element;

		doc.change(writer => {
			const leftQuote = writer.insertElement('blockQuote', root, 'end');
			const leftParagraph = writer.insertElement('paragraph', leftQuote, 'end');
			writer.insertText('ab', leftParagraph, 0);

			const rightQuote = writer.insertElement('blockQuote', root, 'end');
			rightParagraph = writer.insertElement('paragraph', rightQuote, 'end');
			writer.insertText('cd', rightParagraph, 0);

			writer.addMarker('suggestion:merge-boundary', {
				range: new Range(pos(rightParagraph, 1), pos(root, 2)),
				usingOperation: true,
				affectsData: true,
			});
		});

		doc.change(writer => {
			writer.merge(pos(root, 1));
		});

		const marker = doc.markers.get('suggestion:merge-boundary')!;
		expect(marker.getStart().path).toEqual([0, 1, 1]);
		expect(marker.getEnd().path).toEqual([1]);
	});
});
