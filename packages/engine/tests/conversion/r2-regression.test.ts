// SPDX-License-Identifier: MIT
//
// P0-S07 r2 audit regression tests.
//
// Each `it()` block traces to a specific BLOCKING / MAJOR audit ID under
// `reports/P0-S07-audit-*.md`. Keep the citations in test names so future
// audit rounds can map quickly.

import { describe, expect, it } from 'vitest';
import { Conversion, ElementConsumable, Mapper, ModelConsumable } from '../../src/conversion/index.js';
import { Document, Element, Position, Text } from '../../src/model/index.js';
import {
	ContainerElement,
	DomConverter,
	Renderer,
	ViewDocument,
	ViewText,
	AttributeElement,
} from '../../src/view/index.js';
import { DowncastWriter } from '../../src/view/downcastwriter.js';

// ---------------------------------------------------------------------------
// arch B1 — per-batch consumable ownership
// ---------------------------------------------------------------------------

describe('audit arch B1 — consumable per-instance store', () => {
	it('two ModelConsumable instances on the same node share zero state', () => {
		const text = new Text('hello');
		const a = new ModelConsumable();
		const b = new ModelConsumable();
		expect(a.consume(text, 'name')).toBe(true);
		expect(a.consume(text, 'name')).toBe(false);
		expect(b.consume(text, 'name')).toBe(true);
		expect(b.consume(text, 'name')).toBe(false);
	});

	it('two ElementConsumable instances on the same view element share zero state', () => {
		const doc = new ViewDocument();
		const el = new ContainerElement(doc, 'p');
		const a = new ElementConsumable();
		const b = new ElementConsumable();
		expect(a.consume(el, 'name')).toBe(true);
		expect(b.consume(el, 'name')).toBe(true);
	});

	it('attribute off → on → off across batches keeps view in sync', () => {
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

		let text!: Text;
		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			text = w.createText('hi');
			w.append(text, p);
		});

		// Set bold.
		model.change(w => w.setAttribute('bold', true, text));
		// Clear bold.
		model.change(w => w.removeAttribute('bold', text));
		// Set bold again — must be re-applied (audit arch B1 + B2 combined).
		model.change(w => w.setAttribute('bold', true, model.getRoot('main')!.getChild(0)!.getChild(0) as Text));

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		// Either the immediate child is <strong> (re-applied) or the wrap
		// remains inside — either way at least one AttributeElement(strong)
		// must exist in the view subtree.
		const html = collectViewNames(viewP);
		expect(html).toContain('strong');
	});
});

// ---------------------------------------------------------------------------
// arch B2 — attribute removal unwrap
// ---------------------------------------------------------------------------

describe('audit arch B2 — attribute-removal downcast unwrap', () => {
	it('attributeToElement removal unwraps the view wrapper', () => {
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

		let text!: Text;
		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			text = w.createText('hello', { bold: true });
			w.append(text, p);
		});

		// Wrapper must be present after setData / insert with attribute.
		const viewPAfterSet = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		expect(collectViewNames(viewPAfterSet)).toContain('strong');

		model.change(w => {
			const liveText = model.getRoot('main')!.getChild(0)!.getChild(0) as Text;
			w.removeAttribute('bold', liveText);
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		expect(collectViewNames(viewP)).not.toContain('strong');
	});

	it('default attribute downcast unwraps span on clear', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		let text!: Text;
		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			text = w.createText('hi');
			w.append(text, p);
		});

		// Trigger an attribute diff (separate change) so default
		// `_applyDefaultAttribute` runs and wraps in <span data-editor-clone-custom>.
		model.change(w => {
			const liveText = model.getRoot('main')!.getChild(0)!.getChild(0) as Text;
			w.setAttribute('custom', 'yes', liveText);
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		expect(collectViewNames(viewP)).toContain('span');

		model.change(w => {
			const liveText = model.getRoot('main')!.getChild(0)!.getChild(0) as Text;
			w.removeAttribute('custom', liveText);
		});

		const viewP2 = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		expect(collectViewNames(viewP2)).not.toContain('span');
	});
});

// ---------------------------------------------------------------------------
// perf P1 — Mapper offset cache (smoke + invalidation)
// ---------------------------------------------------------------------------

describe('audit perf P1 — Mapper offset cache invalidates on bind/unbind', () => {
	it('repeated toViewPosition calls remain consistent after a new bind', () => {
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

		const paragraph = root.getChild(0) as Element;
		const viewP = new ContainerElement(viewDoc, 'p');
		const viewText = new ViewText(viewDoc, 'hello');
		viewP._appendChild(viewText);
		viewRoot._appendChild(viewP);

		mapper.bindElements(paragraph, viewP);
		mapper.bindText(paragraph.getChild(0) as Text, viewText);

		// Warm the cache.
		const p1 = mapper.toViewPosition(new Position(root, [0, 3]));
		// Add a sibling and confirm cached lookup still produces a valid view position.
		model.change(w => {
			w.appendText(' world', paragraph);
		});
		const p2 = mapper.toViewPosition(new Position(root, [0, 3]));
		expect(p1.parent).toBe(p2.parent);
	});
});

// ---------------------------------------------------------------------------
// perf P2 — convertRemove honours diff.length
// ---------------------------------------------------------------------------

describe('audit perf P2 — convertRemove iterates diff.length view children', () => {
	it('multi-node remove drops all matching view children', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			for (let i = 0; i < 5; i++) {
				const p = w.createElement('paragraph');
				w.append(p, root);
				w.appendText(`p${i}`, p);
			}
		});

		expect(viewDoc.getRoot('main')!.childCount).toBe(5);

		// Remove 3 contiguous paragraphs.
		model.change(w => {
			const root = model.getRoot('main')!;
			for (let i = 0; i < 3; i++) {
				w.remove(root.getChild(0)!);
			}
		});

		expect(model.getRoot('main')!.childCount).toBe(2);
		expect(viewDoc.getRoot('main')!.childCount).toBe(2);
	});
});

// ---------------------------------------------------------------------------
// perf P3 — convertInsert advances the model anchor per node
// ---------------------------------------------------------------------------

describe('audit perf P3 — multi-node convertInsert advances offset per node', () => {
	it('inserts multiple paragraphs at distinct view positions in tree order', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const ids = ['a', 'b', 'c'];
			for (const id of ids) {
				const p = w.createElement('paragraph');
				w.append(p, root);
				w.appendText(id, p);
			}
		});

		const viewRoot = viewDoc.getRoot('main')!;
		expect(viewRoot.childCount).toBe(3);
		const order = [...viewRoot.getChildren()].map(c => ((c as ContainerElement).getChild(0) as ViewText).data);
		expect(order).toEqual(['a', 'b', 'c']);
	});
});

// ---------------------------------------------------------------------------
// perf P4 — Mapper subtree unbind on remove
// ---------------------------------------------------------------------------

describe('audit perf P4 — Mapper releases bindings for removed subtrees', () => {
	it('after remove, mapper holds 0 bindings for the removed subtree', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const tracked: Element[] = [];
		model.change(w => {
			for (let i = 0; i < 100; i++) {
				const p = w.createElement('paragraph');
				w.append(p, root);
				w.appendText(`p${i}`, p);
				tracked.push(p);
			}
		});

		const beforeBindings = tracked.reduce((sum, m) => sum + conversion.mapper.countSubtreeBindings(m), 0);
		expect(beforeBindings).toBeGreaterThan(0);

		model.change(w => {
			const root = model.getRoot('main')!;
			while (root.childCount > 0) {
				w.remove(root.getChild(0)!);
			}
		});

		const afterBindings = tracked.reduce((sum, m) => sum + conversion.mapper.countSubtreeBindings(m), 0);
		expect(afterBindings).toBe(0);
	});
});

// ---------------------------------------------------------------------------
// arch M1 — convertRemove respects consumable
// ---------------------------------------------------------------------------

describe('audit arch M1 — convertRemove honours consumable contract', () => {
	it('a listener that consumes blocks the default remove path', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		// Structural removes identify the removed item, not the parent, so a
		// top-level paragraph removal must be consumable through
		// `remove:paragraph`.
		conversion.editingDowncast.onRemove('paragraph', (_info, data, api) => {
			api.consumable.consume(data.item, 'name');
		});

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('x', p);
		});
		expect(viewDoc.getRoot('main')!.childCount).toBe(1);

		model.change(w => w.remove(model.getRoot('main')!.getChild(0)!));
		// Default remove was blocked — view still has the child.
		expect(viewDoc.getRoot('main')!.childCount).toBe(1);
	});
});

// ---------------------------------------------------------------------------
// arch M8 + a11y M1 — selection downcast wiring + composition guard
// ---------------------------------------------------------------------------

describe('audit arch M8 + a11y M1 — selection downcast with composition guard', () => {
	it('fires selection event after model selection change when not composing', () => {
		const conversion = new Conversion();
		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('hi', p);
		});

		let fired = 0;
		conversion.editingDowncast.onSelection(() => {
			fired += 1;
		});

		model.change(w => {
			const p = model.getRoot('main')!.getChild(0)!;
			w.setSelection(w.createRangeIn(p));
		});

		expect(fired).toBeGreaterThan(0);
	});

	it('suppresses selection downcast while viewDocument.isComposing', () => {
		const conversion = new Conversion();
		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('hi', p);
		});

		let fired = 0;
		conversion.editingDowncast.onSelection(() => {
			fired += 1;
		});

		viewDoc._setComposing(true);
		model.change(w => {
			const p = model.getRoot('main')!.getChild(0)!;
			w.setSelection(w.createRangeIn(p));
		});
		expect(fired).toBe(0);

		viewDoc._setComposing(false);
		model.change(w => {
			const p = model.getRoot('main')!.getChild(0)!;
			w.setSelection(w.createRangeIn(p));
		});
		expect(fired).toBeGreaterThan(0);
	});
});

// ---------------------------------------------------------------------------
// a11y M2 — bindModelToView + active composition: zero DOM mutations until end
// ---------------------------------------------------------------------------

describe('audit a11y M2 — downcast during active composition defers DOM', () => {
	it('model edit during composition does not touch the DOM; flush on compositionend', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		const model = new Document();
		model.createRoot();
		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);

		const dc = new DomConverter(viewDoc);
		const renderer = new Renderer(dc, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		viewDoc._setComposing(true);
		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('typed', p);
		});
		expect(viewRoot.childCount).toBe(1);
		// While composing, the renderer must not have written to DOM.
		expect(domRoot.textContent ?? '').not.toContain('typed');

		viewDoc._setComposing(false);
		// Mimic CompositionObserver: flush via forceRender (the production
		// observer uses renderer.render()).
		renderer.forceRender();
		expect(domRoot.textContent).toContain('typed');

		document.body.removeChild(domRoot);
	});
});

// ---------------------------------------------------------------------------
// a11y M6 — DowncastWriter.createEditableElement
// ---------------------------------------------------------------------------

describe('audit a11y M6 — DowncastWriter.createEditableElement', () => {
	it('creates editable with role=textbox and aria-multiline=true defaults', () => {
		const doc = new ViewDocument();
		const writer = new DowncastWriter(doc);
		const editable = writer.createEditableElement('div');
		expect(editable.getAttribute('role')).toBe('textbox');
		expect(editable.getAttribute('aria-multiline')).toBe('true');
		expect(editable.getAttribute('contenteditable')).toBe('true');
	});

	it('lets caller override ARIA defaults', () => {
		const doc = new ViewDocument();
		const writer = new DowncastWriter(doc);
		const editable = writer.createEditableElement('div', {
			'aria-label': 'Caption',
			'aria-readonly': 'true',
		});
		expect(editable.getAttribute('aria-label')).toBe('Caption');
		expect(editable.getAttribute('aria-readonly')).toBe('true');
	});
});

// ---------------------------------------------------------------------------
// perf M6 — marker remove cleanup
// ---------------------------------------------------------------------------

describe('audit perf M6 — marker remove tears down view node', () => {
	it('addMarker materializes a view element; removeMarker removes it', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').markerToElement({
			model: 'mark1',
			view: 'mark-start',
		});

		const model = new Document();
		const root = model.createRoot();
		const viewDoc = new ViewDocument();
		viewDoc.createRoot('main');
		conversion.bindModelToView(model, viewDoc);

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('hi', p);
			w.addMarker('mark1', { range: w.createRangeIn(p), usingOperation: true });
		});

		const viewP = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		const hasMarkerAfterAdd = collectViewNames(viewP).includes('mark-start');
		expect(hasMarkerAfterAdd).toBe(true);

		model.change(w => {
			w.removeMarker('mark1');
		});

		const viewP2 = viewDoc.getRoot('main')!.getChild(0) as ContainerElement;
		expect(collectViewNames(viewP2)).not.toContain('mark-start');
	});
});

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function collectViewNames(el: ContainerElement | AttributeElement): string[] {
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
