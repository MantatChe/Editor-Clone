// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';

import DataController from '../../src/controller/datacontroller.js';
import { Element, Position, Range } from '../../src/model/index.js';
import { createControllerTestStack, normalizeHtml } from './_helpers.js';

function addMarkerConverters(conversion: ReturnType<typeof createControllerTestStack>['conversion']): void {
	conversion.for('upcast').markerToData({ model: 'comment', view: 'span' });
	conversion.for('dataDowncast').markerToData({ model: 'comment', view: 'span' });
}

describe('P13-S04 data markers', () => {
	it('round-trips affectsData markers through the data pipeline', () => {
		const { model, conversion } = createControllerTestStack();
		addMarkerConverters(conversion);
		const dc = new DataController(model, conversion);
		const root = model.getRoot('main')!;
		let paragraph!: Element;

		model.change(writer => {
			paragraph = writer.insertElement('paragraph', root, 'end');
			writer.insertText('Hello', paragraph, 'end');
			writer.addMarker('comment:1', {
				range: new Range(
					Position.fromParentAndOffset(paragraph, 1),
					Position.fromParentAndOffset(paragraph, 4),
				),
				usingOperation: true,
				affectsData: true,
			});
			writer.addMarker('comment:ui-only', {
				range: new Range(
					Position.fromParentAndOffset(paragraph, 0),
					Position.fromParentAndOffset(paragraph, 5),
				),
				usingOperation: true,
				affectsData: false,
			});
		});

		const html = normalizeHtml(dc.get());
		expect(html).toContain('data-editor-clone-marker="comment"');
		expect(html).toContain('data-editor-clone-marker-name="comment:1"');
		expect(html).toContain('data-editor-clone-marker-boundary="start"');
		expect(html).toContain('data-editor-clone-marker-boundary="end"');
		expect(html).not.toContain('comment:ui-only');

		const next = createControllerTestStack();
		addMarkerConverters(next.conversion);
		const nextDc = new DataController(next.model, next.conversion);
		nextDc.set(html);

		const restored = next.model.markers.get('comment:1')!;
		expect(restored.affectsData).toBe(true);
		expect(restored.managedUsingOperations).toBe(true);
		expect(restored.getStart().offset).toBe(1);
		expect(restored.getEnd().offset).toBe(4);
		expect(normalizeHtml(nextDc.get())).toBe(html);
	});

	it('serializes a data marker collapsed at the start of the root before the first block', () => {
		const { model, conversion } = createControllerTestStack();
		addMarkerConverters(conversion);
		const dc = new DataController(model, conversion);
		const root = model.getRoot('main')!;
		let markerEventFired = false;

		conversion.dataDowncast.on('addMarker:comment', () => {
			markerEventFired = true;
		});

		model.change(writer => {
			const paragraph = writer.insertElement('paragraph', root, 'end');
			writer.insertText('abc', paragraph, 'end');
			const startOfRoot = Position.fromParentAndOffset(root, 0);
			writer.addMarker('comment:root-start', {
				range: new Range(startOfRoot, startOfRoot),
				usingOperation: true,
				affectsData: true,
			});
		});

		const html = normalizeHtml(dc.get());

		expect(html).toContain('data-editor-clone-marker-name="comment:root-start"');
		expect(html.indexOf('data-editor-clone-marker-boundary="start"')).toBeGreaterThanOrEqual(0);
		expect(html.indexOf('<p>abc</p>')).toBeGreaterThan(-1);
		expect(html.indexOf('data-editor-clone-marker-boundary="start"')).toBeLessThan(html.indexOf('<p>abc</p>'));
		expect(html.indexOf('data-editor-clone-marker-boundary="end"')).toBeLessThan(html.indexOf('<p>abc</p>'));
		expect(markerEventFired).toBe(true);
	});

});
