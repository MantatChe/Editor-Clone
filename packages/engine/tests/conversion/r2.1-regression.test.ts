// SPDX-License-Identifier: MIT
//
// P0-S07 r2.1 — deferred audit closure regressions.

import { describe, expect, it, vi } from 'vitest';
import {
	Conversion,
	Mapper,
	ModelConsumable,
	applyMarkerA11yContract,
	type MarkerA11yContract,
} from '../../src/conversion/index.js';
import { DowncastDispatcher } from '../../src/conversion/downcastdispatcher.js';
import { createDowncastApi } from '../../src/conversion/downcasthelpers.js';
import { Document, Element, Text } from '../../src/model/index.js';
import { ContainerElement, EditableElement, ViewDocument, ViewText } from '../../src/view/index.js';
import { DowncastWriter } from '../../src/view/downcastwriter.js';

// ---------------------------------------------------------------------------
// arch M9 — re-entrant change:data queued during downcast
// ---------------------------------------------------------------------------

describe('audit arch M9 — re-entrant change:data queued during downcast', () => {
	it('nested model.change() from a downcast listener drains in FIFO order', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		let nestedDuringDowncast = false;
		conversion.editingDowncast.onInsert('paragraph', (_info, data, _api) => {
			if (nestedDuringDowncast) return;
			if (!(data.item instanceof Element)) return;
			const text = data.item.getChild(0);
			if (!(text instanceof Text) || text.data !== 'outer') return;
			nestedDuringDowncast = true;
			const model = data.item.document;
			model.change(w => {
				const p = w.createElement('paragraph');
				w.append(p, model.getRoot('main')!);
				w.appendText('nested', p);
			});
		});

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('outer', p);
		});

		expect(viewDoc.getRoot('main')!.childCount).toBe(2);
		const texts = [...viewDoc.getRoot('main')!.getChildren()].map(
			c => ((c as ContainerElement).getChild(0) as ViewText).data,
		);
		expect(texts).toEqual(['outer', 'nested']);
	});

	it('honours queue semantics while a batch is converting', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		let reentryProbeFired = false;
		conversion.editingDowncast.onInsert('paragraph', () => {
			if (reentryProbeFired) return;
			reentryProbeFired = true;
			expect(conversion._isProcessingChangeData).toBe(true);
			model.change(w => {
				const p = w.createElement('paragraph');
				w.append(p, model.getRoot('main')!);
				w.appendText('queued', p);
			});
			expect(conversion._pendingChangeDataCount).toBe(1);
		});

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('trigger', p);
		});

		expect(conversion._isProcessingChangeData).toBe(false);
		expect(conversion._pendingChangeDataCount).toBe(0);
		expect(viewDoc.getRoot('main')!.childCount).toBe(2);
	});
});

// ---------------------------------------------------------------------------
// perf M5 — marker remove is incremental (no range re-map)
// ---------------------------------------------------------------------------

describe('audit perf M5 — marker remove uses stored view node', () => {
	it('removeMarker tears down without calling mapper.toViewRange', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').markerToElement({
			model: 'comment',
			view: 'comment-start',
		});

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const toViewRangeSpy = vi.spyOn(conversion.mapper, 'toViewRange');

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('hi', p);
			w.addMarker('comment', { range: w.createRangeIn(p), usingOperation: true });
		});

		const callsAfterAdd = toViewRangeSpy.mock.calls.length;
		expect(callsAfterAdd).toBeGreaterThan(0);

		model.change(w => {
			w.removeMarker('comment');
		});

		expect(toViewRangeSpy.mock.calls.length).toBe(callsAfterAdd);
		toViewRangeSpy.mockRestore();

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		expect(collectViewNames(viewP)).not.toContain('comment-start');
	});
});

// ---------------------------------------------------------------------------
// perf M7 — registerModelNode does not walk attributes
// ---------------------------------------------------------------------------

describe('audit perf M7 — registerModelNode avoids attribute churn', () => {
	it('re-registering the same node never calls getAttributes', () => {
		const consumable = new ModelConsumable();
		const el = new Element('paragraph', { bold: true, italic: true });
		let attrReads = 0;
		const original = el.getAttributes.bind(el);
		el.getAttributes = function getAttributesSpy() {
			attrReads += 1;
			return original();
		};

		consumable.registerModelNode(el);
		consumable.registerModelNode(el);
		consumable.registerModelNode(el);

		expect(attrReads).toBe(0);
	});
});

// ---------------------------------------------------------------------------
// perf M8 — per-batch allocation baseline reduced via pooling
// ---------------------------------------------------------------------------

describe('audit perf M8 — downcast batch reuses writer and consumable shell', () => {
	it('reusable createDowncastApi resets the same ModelConsumable instance', () => {
		const viewDoc = new ViewDocument();
		const mapper = new Mapper();
		const dispatcher = new DowncastDispatcher();
		const writer = new DowncastWriter(viewDoc);
		const consumable = new ModelConsumable();
		const text = new Text('a');

		const api = createDowncastApi(writer, mapper, dispatcher, consumable);
		expect(api.consumable.consume(text, 'name')).toBe(true);
		expect(api.consumable.consume(text, 'name')).toBe(false);

		const api2 = createDowncastApi(writer, mapper, dispatcher, consumable);
		expect(api2.consumable).toBe(consumable);
		expect(api2.consumable.consume(text, 'name')).toBe(true);
	});

	it('bindModelToView reuses pooled writer across two model batches', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('one', p);
		});
		const writerAfterFirst = conversion._editingBatchWriter;
		expect(writerAfterFirst).not.toBeNull();

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('two', p);
		});

		expect(conversion._editingBatchWriter).toBe(writerAfterFirst);
	});
});

// ---------------------------------------------------------------------------
// a11y M3 — marker downcast a11y contract
// ---------------------------------------------------------------------------

describe('audit a11y M3 — marker downcast a11y contract', () => {
	it('applyMarkerA11yContract sets role, aria-label, and aria-live on marker element', () => {
		const doc = new ViewDocument();
		const writer = new DowncastWriter(doc);
		const marker = writer.createContainerElement('mark-start');

		const contract: MarkerA11yContract = {
			role: 'mark',
			'aria-label': 'Comment by Alex',
			'aria-live': 'polite',
		};
		applyMarkerA11yContract(writer, marker, contract);

		expect(marker.getAttribute('role')).toBe('mark');
		expect(marker.getAttribute('aria-label')).toBe('Comment by Alex');
		expect(marker.getAttribute('aria-live')).toBe('polite');
	});

	it('markerToElement factory can satisfy the contract (concrete usage example)', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').markerToElement({
			model: 'annotation',
			view: (_data, { writer }) => {
				const el = writer.createContainerElement('mark-start', {
					'data-editor-clone-marker': 'annotation',
				});
				applyMarkerA11yContract(writer, el, {
					role: 'mark',
					'aria-label': 'Suggested edit',
					'aria-live': 'polite',
				});
				return el;
			},
		});

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('text', p);
			w.addMarker('annotation', { range: w.createRangeIn(p), usingOperation: true });
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const marker = findByName(viewP, 'mark-start');
		expect(marker?.getAttribute('role')).toBe('mark');
		expect(marker?.getAttribute('aria-label')).toBe('Suggested edit');
		expect(marker?.getAttribute('aria-live')).toBe('polite');
	});
});

// ---------------------------------------------------------------------------
// a11y M5 — createEditableElement wired through conversion
// ---------------------------------------------------------------------------

describe('audit a11y M5 — createEditableElement conversion wiring', () => {
	it('elementToEditableElement downcasts nested editables with ARIA defaults', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToEditableElement({
			view: 'figcaption',
			model: 'caption',
		});

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const cap = w.createElement('caption');
			w.append(cap, root);
			w.appendText('Photo caption', cap);
		});

		const viewChild = viewDoc.getRoot('main')!.getChild(0);
		expect(viewChild).toBeInstanceOf(EditableElement);
		expect((viewChild as EditableElement).name).toBe('figcaption');
		expect(viewChild!.getAttribute('role')).toBe('textbox');
		expect(viewChild!.getAttribute('aria-multiline')).toBe('true');
		expect(viewChild!.getAttribute('contenteditable')).toBe('true');
	});
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function collectViewNames(el: ContainerElement): string[] {
	const names: string[] = [];
	for (const child of el.getChildren()) {
		if ('name' in child) {
			names.push((child as { name: string }).name);
			if ('getChildren' in child) {
				names.push(...collectViewNames(child as ContainerElement));
			}
		}
	}
	return names;
}

function findByName(el: ContainerElement, name: string): ContainerElement | null {
	for (const child of el.getChildren()) {
		if ('name' in child && (child as { name: string }).name === name) {
			return child as ContainerElement;
		}
		if ('getChildren' in child) {
			const found = findByName(child as ContainerElement, name);
			if (found) return found;
		}
	}
	return null;
}
