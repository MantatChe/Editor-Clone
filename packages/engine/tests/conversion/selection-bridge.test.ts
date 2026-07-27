// SPDX-License-Identifier: MIT
import { afterEach, describe, expect, it } from 'vitest';
import { Conversion } from '../../src/conversion/index.js';
import { Document, Element, Range } from '../../src/model/index.js';
import {
	ContainerElement,
	DomConverter,
	Renderer,
	ViewDocument,
	ViewPosition,
	ViewSelection,
	ViewText,
} from '../../src/view/index.js';

/**
 * Build a bound model ↔ view ↔ DOM stack with the default selection bridge
 * wired (`Conversion.bindModelToView`). The model is seeded with a single
 * `<paragraph>hello</paragraph>` so view positions map cleanly.
 */
function createStack(mountDom = false) {
	const conversion = new Conversion();
	conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

	const model = new Document();
	model.createRoot();
	const viewDoc = new ViewDocument();
	const viewRoot = viewDoc.createRoot('main');
	conversion.bindModelToView(model, viewDoc);

	let domRoot: HTMLElement | null = null;
	let domConverter: DomConverter | null = null;
	let renderer: Renderer | null = null;

	if (mountDom) {
		domRoot = document.createElement('div');
		domRoot.setAttribute('contenteditable', 'true');
		document.body.appendChild(domRoot);
		domConverter = new DomConverter(viewDoc);
		renderer = new Renderer(domConverter, viewDoc);
		viewDoc.attachRenderer(renderer);
		renderer.attachTo(domRoot);
	}

	model.change(w => {
		const p = w.createElement('paragraph');
		w.append(p, model.getRoot('main')!);
		w.appendText('hello', p);
	});

	return { conversion, model, viewDoc, viewRoot, domRoot, domConverter, renderer };
}

describe('Selection bridge — DOM → model', () => {
	it('maps a non-collapsed view selection to the matching model range', () => {
		const { model, viewDoc, viewRoot } = createStack();

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const anchor = new ViewPosition(viewP, 1);
		const focus = new ViewPosition(viewP, 4);
		const viewSelection = new ViewSelection();
		viewSelection._setTo(anchor, focus, false);

		viewDoc.fire('selectionchange', viewSelection);

		expect(model.selection.rangeCount).toBe(1);
		expect(model.selection.isCollapsed).toBe(false);
		const range = model.selection.getFirstRange()!;
		const paragraph = model.getRoot('main')!.getChild(0) as Element;
		expect(range.start.parent).toBe(paragraph);
		expect(range.start.offset).toBe(1);
		expect(range.end.offset).toBe(4);
	});

	it('honours backward direction', () => {
		const { model, viewDoc, viewRoot } = createStack();

		const viewP = viewRoot.getChild(0) as ContainerElement;
		// anchor after focus → backward selection.
		const viewSelection = new ViewSelection();
		viewSelection._setTo(new ViewPosition(viewP, 4), new ViewPosition(viewP, 1), true);

		viewDoc.fire('selectionchange', viewSelection);

		expect(model.selection.isBackward).toBe(true);
		const range = model.selection.getFirstRange()!;
		expect(range.start.offset).toBe(1);
		expect(range.end.offset).toBe(4);
	});

	it('does not create operations or undo history', () => {
		const { model, viewDoc, viewRoot } = createStack();
		const versionBefore = model.version;

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const viewSelection = new ViewSelection();
		viewSelection._setTo(new ViewPosition(viewP, 1), new ViewPosition(viewP, 4), false);
		viewDoc.fire('selectionchange', viewSelection);

		expect(model.version).toBe(versionBefore);
	});

	it('canonicalizes a root-start to final-text selection as entire root content', () => {
		const { model, viewDoc, viewRoot } = createStack();
		const root = model.getRoot('main')!;

		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, root);
			w.appendText('bye', p);
		});

		const viewLast = viewRoot.getChild(1) as ContainerElement;
		const viewSelection = new ViewSelection();
		viewSelection._setTo(new ViewPosition(viewRoot, 0), new ViewPosition(viewLast, 3), false);
		viewDoc.fire('selectionchange', viewSelection);

		expect(model.selection.containsEntireContent(root)).toBe(true);
		const range = model.selection.getFirstRange()!;
		expect(range.start.parent).toBe(root);
		expect(range.start.offset).toBe(0);
		expect(range.end.parent).toBe(root);
		expect(range.end.offset).toBe(root.maxOffset);
	});

	it('ignores selection changes while composing', () => {
		const { model, viewDoc, viewRoot } = createStack();
		const rangeBefore = model.selection.getFirstRange();

		viewDoc._setComposing(true);
		const viewP = viewRoot.getChild(0) as ContainerElement;
		const viewSelection = new ViewSelection();
		viewSelection._setTo(new ViewPosition(viewP, 1), new ViewPosition(viewP, 4), false);
		viewDoc.fire('selectionchange', viewSelection);

		// Selection untouched while the IME owns the caret.
		const rangeAfter = model.selection.getFirstRange();
		expect(rangeAfter === rangeBefore || model.selection.rangeCount === 0).toBe(true);
	});
});

describe('Selection bridge — model → view → DOM', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('stores the mapped view selection on the view document', () => {
		const { model, viewDoc, viewRoot } = createStack();
		const paragraph = model.getRoot('main')!.getChild(0) as Element;

		model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(paragraph, 1), w.createPositionAt(paragraph, 4)));
		});

		const viewSel = viewDoc.selection.getSelection();
		const viewP = viewRoot.getChild(0) as ContainerElement;
		expect(viewSel.anchor?.parent).toBe(viewP);
		expect(viewSel.anchor?.offset).toBe(1);
		expect(viewSel.focus?.offset).toBe(4);
	});

	it('writes the model selection to the native DOM selection', () => {
		const { model, domRoot } = createStack(true);
		const paragraph = model.getRoot('main')!.getChild(0) as Element;

		domRoot!.focus();

		model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(paragraph, 1), w.createPositionAt(paragraph, 4)));
		});

		const sel = window.getSelection()!;
		// The paragraph's text node carries the caret boundaries.
		const domText = domRoot!.querySelector('p')!.firstChild as globalThis.Text;
		expect(sel.anchorNode).toBe(domText);
		expect(sel.anchorOffset).toBe(1);
		expect(sel.focusNode).toBe(domText);
		expect(sel.focusOffset).toBe(4);
	});

	it('DomConverter.viewPositionToDom resolves text boundaries', () => {
		const { viewRoot, domConverter } = createStack(true);
		const viewP = viewRoot.getChild(0) as ContainerElement;
		const viewText = viewP.getChild(0) as ViewText;

		const dom = domConverter!.viewPositionToDom(new ViewPosition(viewP, 2));
		expect(dom).not.toBeNull();
		expect(dom!.node).toBe(viewText._domText);
		expect(dom!.offset).toBe(2);
	});
});

describe('Selection bridge — stale full-block expansion', () => {
	afterEach(async () => {
		await Promise.resolve();
		await Promise.resolve();
	});

	it('ignores a full-block DOM range while the post-change:data latch is active', async () => {
		const { model, viewDoc, viewRoot, domRoot } = createStack(true);
		domRoot!.focus();
		const paragraph = model.getRoot('main')!.getChild(0) as Element;
		const caretOffset = 3;

		model.change(w => {
			w.setSelection(w.createPositionAt(paragraph, caretOffset));
		});

		model.change(w => {
			w.insertText('x', paragraph, 'end');
			w.setSelection(w.createPositionAt(paragraph, caretOffset));
		});

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const expanded = new ViewSelection();
		expanded._setTo(new ViewPosition(viewP, 0), new ViewPosition(viewP, paragraph.maxOffset), false);
		viewDoc.fire('selectionchange', expanded);

		expect(model.selection.isCollapsed).toBe(true);
		expect(model.selection.getFirstPosition()!.offset).toBe(caretOffset);

		await new Promise<void>(resolve => {
			if (typeof requestAnimationFrame === 'function') {
				requestAnimationFrame(() => resolve());
			} else {
				resolve();
			}
		});

		viewDoc._setUserInitiatedSelection(true);
		viewDoc.fire('selectionchange', expanded);
		expect(model.selection.isCollapsed).toBe(false);
		expect(model.selection.getFirstRange()!.end.offset).toBe(paragraph.maxOffset);
	});

	it('ignores stale expanded DOM ranges immediately after an insert collapsed the model selection', () => {
		const { model, viewDoc, viewRoot, domRoot } = createStack(true);
		domRoot!.focus();
		const paragraph = model.getRoot('main')!.getChild(0) as Element;

		model.change(w => {
			w.setSelection(w.createPositionAt(paragraph, 3));
			w.insertText(' ', paragraph, 3);
			w.setSelection(w.createPositionAt(paragraph, 4));
		});

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const stale = new ViewSelection();
		stale._setTo(new ViewPosition(viewP, 1), new ViewPosition(viewP, 4), false);
		viewDoc.fire('selectionchange', stale);

		expect(model.selection.isCollapsed).toBe(true);
		expect(model.selection.getFirstPosition()!.offset).toBe(4);
	});

	it('ignores stale expanded prefix ranges ending at the collapsed model caret', () => {
		const { model, viewDoc, viewRoot, domRoot } = createStack(true);
		domRoot!.focus();
		const paragraph = model.getRoot('main')!.getChild(0) as Element;
		const caretOffset = 3;

		model.change(w => {
			w.setSelection(w.createPositionAt(paragraph, caretOffset));
		});

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const prefix = new ViewSelection();
		prefix._setTo(new ViewPosition(viewP, 0), new ViewPosition(viewP, caretOffset), false);
		viewDoc.fire('selectionchange', prefix);

		expect(model.selection.isCollapsed).toBe(true);
		expect(model.selection.getFirstPosition()!.offset).toBe(caretOffset);

		viewDoc._setUserInitiatedSelection(true);
		viewDoc.fire('selectionchange', prefix);
		expect(model.selection.isCollapsed).toBe(false);
		expect(model.selection.getFirstRange()!.end.offset).toBe(caretOffset);
	});

	it('ignores stale expanded infix ranges around a collapsed bold caret', () => {
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		conversion.for('editingDowncast').attributeToElement({
			model: { key: 'bold', value: true },
			view: (_value, { writer }) => writer.createAttributeElement('strong', 5),
		});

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
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.insertText('hello world', { bold: true }, p, 0);
			w.setSelection(w.createPositionAt(p, 8));
		});

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const viewStrong = viewP.getChild(0);
		const stale = new ViewSelection();
		stale._setTo(new ViewPosition(viewStrong!, 6), new ViewPosition(viewStrong!, 11), false);
		viewDoc.fire('selectionchange', stale);

		expect(model.selection.isCollapsed).toBe(true);
		expect(model.selection.getFirstPosition()!.offset).toBe(8);
	});

	it('ignores large collapsed caret rewinds during post-mutation grace', () => {
		const { model, viewDoc, viewRoot, domRoot } = createStack(true);
		domRoot!.focus();
		const paragraph = model.getRoot('main')!.getChild(0) as Element;

		model.change(w => {
			w.setSelection(w.createPositionAt(paragraph, 5));
			w.insertText('x', paragraph, 'end');
			w.setSelection(w.createPositionAt(paragraph, 5));
		});

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const stale = new ViewSelection();
		stale._setTo(new ViewPosition(viewP, 1), new ViewPosition(viewP, 1), false);
		viewDoc.fire('selectionchange', stale);

		expect(model.selection.isCollapsed).toBe(true);
		expect(model.selection.getFirstPosition()!.offset).toBe(5);
	});

	it('ignores stale collapsed DOM carets immediately after a delete collapsed the model selection', () => {
		const { model, viewDoc, viewRoot, domRoot } = createStack(true);
		domRoot!.focus();
		const paragraph = model.getRoot('main')!.getChild(0) as Element;

		model.change(w => {
			w.setSelection(w.createPositionAt(paragraph, 2));
			w.remove(new Range(w.createPositionAt(paragraph, 1), w.createPositionAt(paragraph, 2)));
			w.setSelection(w.createPositionAt(paragraph, 1));
		});

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const stale = new ViewSelection();
		stale._setTo(new ViewPosition(viewP, 3), new ViewPosition(viewP, 3), false);
		viewDoc.fire('selectionchange', stale);

		expect(model.selection.isCollapsed).toBe(true);
		expect(model.selection.getFirstPosition()!.offset).toBe(1);
	});

	it('keeps a full-root model selection when a stale collapsed DOM caret echoes back', () => {
		const { model, viewDoc, viewRoot, domRoot } = createStack(true);
		domRoot!.focus();
		const root = model.getRoot('main')!;
		const paragraph = root.getChild(0) as Element;

		model.change(w => {
			w.setSelection(w.createRangeIn(root));
		});

		const staleCaret = new ViewSelection();
		const viewP = viewRoot.getChild(0) as ContainerElement;
		staleCaret._setTo(new ViewPosition(viewP, 0), new ViewPosition(viewP, 0), false);
		viewDoc.fire('selectionchange', staleCaret);

		expect(model.selection.containsEntireContent(root)).toBe(true);
		expect(model.selection.isCollapsed).toBe(false);
		expect(model.selection.getFirstRange()!.start.parent).toBe(root);
		expect(model.selection.getFirstRange()!.end.parent).toBe(root);

		viewDoc._setUserInitiatedSelection(true);
		viewDoc.fire('selectionchange', staleCaret);
		expect(model.selection.isCollapsed).toBe(true);
		expect(model.selection.getFirstPosition()!.parent).toBe(paragraph);
		expect(model.selection.getFirstPosition()!.offset).toBe(0);
	});

	it('keeps a partial root-range block selection when a stale collapsed DOM caret echoes back', () => {
		const { model, viewDoc, viewRoot, domRoot } = createStack(true);
		domRoot!.focus();
		const root = model.getRoot('main')!;
		const paragraph = root.getChild(0) as Element;

		model.change(w => {
			const second = w.createElement('paragraph');
			w.appendText('bye', second);
			w.append(second, root);
			w.setSelection(w.createRange(w.createPositionAt(root, 0), w.createPositionAt(root, 1)));
		});

		const staleCaret = new ViewSelection();
		const viewP = viewRoot.getChild(0) as ContainerElement;
		staleCaret._setTo(new ViewPosition(viewP, 0), new ViewPosition(viewP, 0), false);
		viewDoc.fire('selectionchange', staleCaret);

		let range = model.selection.getFirstRange()!;
		expect(model.selection.isCollapsed).toBe(false);
		expect(range.start.parent).toBe(root);
		expect(range.start.offset).toBe(0);
		expect(range.end.parent).toBe(root);
		expect(range.end.offset).toBe(1);

		const staleTextRange = new ViewSelection();
		staleTextRange._setTo(new ViewPosition(viewP, 0), new ViewPosition(viewP, 3), false);
		viewDoc.fire('selectionchange', staleTextRange);

		range = model.selection.getFirstRange()!;
		expect(model.selection.isCollapsed).toBe(false);
		expect(range.start.parent).toBe(root);
		expect(range.start.offset).toBe(0);
		expect(range.end.parent).toBe(root);
		expect(range.end.offset).toBe(1);

		viewDoc._setUserInitiatedSelection(true);
		viewDoc.fire('selectionchange', staleCaret);
		range = model.selection.getFirstRange()!;
		expect(range.isCollapsed).toBe(true);
		expect(range.start.parent).toBe(paragraph);
		expect(range.start.offset).toBe(0);
	});

	it('keeps a full-root model selection when a stale root-start prefix echoes back', () => {
		const { model, viewDoc, viewRoot, domRoot } = createStack(true);
		domRoot!.focus();
		const root = model.getRoot('main')!;
		const paragraph = root.getChild(0) as Element;
		const viewP = viewRoot.getChild(0) as ContainerElement;

		model.change(w => {
			w.setSelection(w.createRangeIn(root));
		});

		const stalePrefix = new ViewSelection();
		stalePrefix._setTo(new ViewPosition(viewRoot, 0), new ViewPosition(viewP, 1), false);
		viewDoc.fire('selectionchange', stalePrefix);

		expect(model.selection.containsEntireContent(root)).toBe(true);
		expect(model.selection.isCollapsed).toBe(false);
		expect(model.selection.getFirstRange()!.start.parent).toBe(root);
		expect(model.selection.getFirstRange()!.end.parent).toBe(root);

		viewDoc._setUserInitiatedSelection(true);
		viewDoc.fire('selectionchange', stalePrefix);
		expect(model.selection.isCollapsed).toBe(false);
		expect(model.selection.getFirstRange()!.start.parent).toBe(root);
		expect(model.selection.getFirstRange()!.start.offset).toBe(0);
		expect(model.selection.getFirstRange()!.end.parent).toBe(paragraph);
		expect(model.selection.getFirstRange()!.end.offset).toBe(1);
	});
});

describe('Selection bridge — artifact rewind guard', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('ignores backward DOM caret reports without a user gesture', () => {
		const { model, viewDoc, viewRoot } = createStack();

		const paragraph = model.getRoot('main')!.getChild(0) as Element;
		model.change(w => {
			w.setSelection(w.createPositionAt(paragraph, 4));
		});

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const artifact = new ViewSelection();
		artifact._setTo(new ViewPosition(viewP, 2), new ViewPosition(viewP, 2), false);
		viewDoc.fire('selectionchange', artifact);

		expect(model.selection.getFirstPosition()!.offset).toBe(4);
	});

	it('applies backward DOM caret reports after a user-initiated selection flag', () => {
		const { model, viewDoc, viewRoot } = createStack();

		const paragraph = model.getRoot('main')!.getChild(0) as Element;
		model.change(w => {
			w.setSelection(w.createPositionAt(paragraph, 4));
		});

		viewDoc._setUserInitiatedSelection(true);

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const clicked = new ViewSelection();
		clicked._setTo(new ViewPosition(viewP, 2), new ViewPosition(viewP, 2), false);
		viewDoc.fire('selectionchange', clicked);

		expect(model.selection.getFirstPosition()!.offset).toBe(2);
	});

	it('applies forward inline ranges on a later text leaf during post-mutation grace without user intent', () => {
		const { model, viewDoc, viewRoot, domRoot } = createStack(true);
		domRoot!.focus();
		const paragraph = model.getRoot('main')!.getChild(0) as Element;

		model.change(w => {
			w.setAttribute(
				'superscript',
				true,
				w.createRange(w.createPositionAt(paragraph, 1), w.createPositionAt(paragraph, 2)),
			);
			w.setSelection(w.createPositionAt(paragraph, 1));
		});

		const viewP = viewRoot.getChild(0) as ContainerElement;
		const later = new ViewSelection();
		later._setTo(new ViewPosition(viewP, 2), new ViewPosition(viewP, 3), false);
		viewDoc.fire('selectionchange', later);

		expect(model.selection.isCollapsed).toBe(false);
		expect(model.selection.getFirstPosition()!.offset).toBe(2);
		expect(model.selection.getLastPosition()!.offset).toBe(3);
	});
});

describe('Selection bridge — loop termination', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('a no-op round trip settles without re-firing change:range', () => {
		const { model, viewDoc, viewRoot } = createStack(true);

		let changeRangeCount = 0;
		model.selection.on('change:range', () => {
			changeRangeCount += 1;
		});

		// (1) DOM → model: the user selects text via the native selection.
		const viewP = viewRoot.getChild(0) as ContainerElement;
		const initial = new ViewSelection();
		initial._setTo(new ViewPosition(viewP, 1), new ViewPosition(viewP, 4), false);
		viewDoc.fire('selectionchange', initial);

		expect(changeRangeCount).toBe(1);
		const rangeAfterFirst = model.selection.getFirstRange()!;

		// (2) model → view: Part B mapped the model selection back to a view
		// selection stored on the view document. Echo it back as the DOM
		// would (the SelectionObserver re-emitting the just-written caret).
		const echoed = viewDoc.selection.getSelection();
		const echo = new ViewSelection();
		echo._setTo(echoed.anchor, echoed.focus, echoed.isBackward);
		viewDoc.fire('selectionchange', echo);

		// (3) The equality guard short-circuits — no second model update.
		expect(changeRangeCount).toBe(1);
		const rangeAfterEcho = model.selection.getFirstRange()!;
		expect(rangeAfterEcho.isEqual(rangeAfterFirst)).toBe(true);
	});

	it('repeated identical DOM selection events do not recurse', async () => {
		const { model, viewDoc, viewRoot } = createStack(true);
		await new Promise<void>(resolve => {
			if (typeof requestAnimationFrame === 'function') {
				requestAnimationFrame(() => resolve());
			} else {
				resolve();
			}
		});
		const viewP = viewRoot.getChild(0) as ContainerElement;

		const fire = () => {
			const vs = new ViewSelection();
			vs._setTo(new ViewPosition(viewP, 0), new ViewPosition(viewP, 5), false);
			viewDoc.fire('selectionchange', vs);
		};

		// Fire many times; the equality guards keep this bounded/terminating.
		expect(() => {
			for (let i = 0; i < 50; i++) fire();
		}).not.toThrow();

		const range = model.selection.getFirstRange()!;
		expect(range.start.offset).toBe(0);
		expect(range.end.offset).toBe(5);
	});
});
