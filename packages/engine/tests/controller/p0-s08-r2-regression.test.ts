// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Element, Text } from '../../src/model/index.js';
import { CompositionObserver, DomConverter, EditableElement, Renderer } from '../../src/view/index.js';
import DataController from '../../src/controller/datacontroller.js';
import EditingController from '../../src/controller/editingcontroller.js';
import { CompositionGuardError } from '../../src/controller/compositionguarderror.js';
import HtmlDataProcessor from '../../src/dataprocessor/htmldataprocessor.js';
import { createControllerTestStack } from './_helpers.js';
import { emitImeEvents } from '../../../../tools/test-helpers/ime-emitter.js';

// ---------------------------------------------------------------------------
// arch B — get() must not pollute the shared editing mapper
// ---------------------------------------------------------------------------

describe('audit arch B — get() does not pollute shared mapper', () => {
	it('change → get → change → render still updates the live editing root', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const ec = new EditingController(model, conversion);

		dc.set('<p>hello</p>');
		ec.init();

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(ec.view);
		const renderer = new Renderer(domConverter, ec.view);
		ec.view.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		const modelParagraph = model.getRoot('main')!.getChild(0) as Element;
		const viewParagraphBefore = conversion.mapper.toViewElement(modelParagraph);
		expect(viewParagraphBefore?.document).toBe(ec.view);

		dc.get();

		const viewParagraphAfterGet = conversion.mapper.toViewElement(modelParagraph);
		expect(viewParagraphAfterGet?.document).toBe(ec.view);
		expect(viewParagraphAfterGet).toBe(viewParagraphBefore);

		model.change(w => {
			w.appendText('!', modelParagraph);
		});

		expect(domRoot.textContent).toContain('hello!');
		expect(conversion.mapper.toViewElement(modelParagraph)?.document).toBe(ec.view);

		document.body.removeChild(domRoot);
		ec.destroy();
	});
});

// ---------------------------------------------------------------------------
// perf P1 — incremental render is O(touched), not O(N)
// ---------------------------------------------------------------------------

describe('audit perf P1 — per-keystroke DOM work is O(touched)', () => {
	it('single-char insert does not rebuild the entire DOM root', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const ec = new EditingController(model, conversion);

		const paragraphs = Array.from({ length: 20 }, (_, i) => `<p>line ${i}</p>`).join('');
		dc.set(paragraphs);
		ec.init();

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(ec.view);
		const renderer = new Renderer(domConverter, ec.view);
		ec.view.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		let removeChildCalls = 0;
		const origRemove = domRoot.removeChild.bind(domRoot);
		domRoot.removeChild = <T extends Node>(child: T): T => {
			removeChildCalls += 1;
			return origRemove(child);
		};

		const firstParagraph = model.getRoot('main')!.getChild(0) as Element;
		model.change(w => {
			w.appendText('!', firstParagraph);
		});

		expect(removeChildCalls).toBeLessThan(5);

		document.body.removeChild(domRoot);
		ec.destroy();
	});
});

// ---------------------------------------------------------------------------
// a11y M1 — setData during composition throws
// ---------------------------------------------------------------------------

describe('audit a11y M1 — setData during composition throws', () => {
	it('rejects set() while the bound editing view is composing', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const ec = new EditingController(model, conversion);
		dc.set('<p>hello</p>');
		ec.init();

		ec.view._setComposing(true);
		expect(() => dc.set('<p>other</p>')).toThrow(CompositionGuardError);
		ec.view._setComposing(false);
		ec.destroy();
	});
});

// ---------------------------------------------------------------------------
// a11y M2 — getData during composition documented behaviour
// ---------------------------------------------------------------------------

describe('audit a11y M2 — getData during composition', () => {
	it('returns committed model by default', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const ec = new EditingController(model, conversion);
		dc.set('<p>committed</p>');
		ec.init();
		ec.view._setComposing(true);

		expect(dc.get()).toBe('<p>committed</p>');
		ec.view._setComposing(false);
		ec.destroy();
	});

	it('throws when duringComposition is throw', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const ec = new EditingController(model, conversion);
		dc.set('<p>x</p>');
		ec.init();
		ec.view._setComposing(true);

		expect(() => dc.get({ duringComposition: 'throw' })).toThrow(CompositionGuardError);
		ec.view._setComposing(false);
		ec.destroy();
	});
});

// ---------------------------------------------------------------------------
// a11y M3 — EditingController.forceRender deferred until compositionend
// ---------------------------------------------------------------------------

describe('audit a11y M3 — forceRender deferred during composition', () => {
	it('defers full render until composition ends', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const ec = new EditingController(model, conversion);
		dc.set('<p>before</p>');
		ec.init();

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(ec.view);
		const renderer = new Renderer(domConverter, ec.view);
		ec.view.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		ec.view._setComposing(true);
		model.change(w => {
			const p = w.createElement('paragraph');
			w.append(p, model.getRoot('main')!);
			w.appendText('mid-compose', p);
		});

		ec.forceRender();
		expect(domRoot.textContent ?? '').not.toContain('mid-compose');

		ec.view._setComposing(false);
		expect(domRoot.textContent).toContain('mid-compose');

		document.body.removeChild(domRoot);
		ec.destroy();
	});
});

// ---------------------------------------------------------------------------
// a11y M4 — ARIA / role round-trip fixture
// ---------------------------------------------------------------------------

describe('audit a11y M4 — ARIA round-trip fixture', () => {
	it('preserves role and aria-label on contenteditable=false widget', () => {
		const fixtureDir = join(import.meta.dirname, '../../../../tests/fixtures/round-trip');
		const input = readFileSync(join(fixtureDir, '31-aria-widget.html'), 'utf8').trim();
		const processor = new HtmlDataProcessor();
		const output = processor.toData(processor.toView(input));
		expect(output).toContain('role="img"');
		expect(output).toContain('aria-label="Widget"');
		expect(output).toContain('contenteditable="false"');
	});
});

// ---------------------------------------------------------------------------
// a11y M6 — selection after setData
// ---------------------------------------------------------------------------

describe('audit a11y M6 — selection after setData', () => {
	it('places a valid selection inside the first block after set()', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p>hello</p>');

		const ranges = [...model.selection.getRanges()];
		expect(ranges.length).toBe(1);
		const range = ranges[0]!;
		const root = model.getRoot('main')!;
		const firstBlock = root.getChild(0)!;
		expect(range.start.parent).toBe(firstBlock);
	});
});

// ---------------------------------------------------------------------------
// a11y M7 — end-to-end IME through controllers
// ---------------------------------------------------------------------------

describe('audit a11y M7 — IME through EditingController + DataController', () => {
	it('replays pinyin/simple via composition observer and change:data downcast', () => {
		const fixturePath = join(import.meta.dirname, '../../../../tests/ime-fixtures/pinyin/simple.json');
		const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as {
			name: string;
			events: Parameters<typeof emitImeEvents>[1];
			expectedModelJson: { text: string };
		};

		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		const ec = new EditingController(model, conversion);
		dc.set('<p></p>');
		ec.init();

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const domConverter = new DomConverter(ec.view);
		const renderer = new Renderer(domConverter, ec.view);
		ec.view.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		const compositionObserver = new CompositionObserver(ec.view, renderer);
		ec.view.addObserver(compositionObserver);
		compositionObserver.observe(domRoot);

		const paragraph = model.getRoot('main')!.getChild(0) as Element;
		domRoot.addEventListener('compositionend', (e: Event) => {
			const data = (e as CompositionEvent).data ?? '';
			if (!data) return;
			model.change(w => {
				w.insertText(data, paragraph, 'end');
			});
		});

		emitImeEvents(domRoot, fixture);

		const text = [...paragraph.getChildren()]
			.filter((c): c is Text => c instanceof Text)
			.map(c => c.data)
			.join('');
		expect(text).toBe(fixture.expectedModelJson.text);

		compositionObserver.destroy();
		document.body.removeChild(domRoot);
		ec.destroy();
	});
});

// ---------------------------------------------------------------------------
// a11y M8 — HtmlDataProcessor produces EditableElement for contenteditable
// ---------------------------------------------------------------------------

describe('audit a11y M8 — HtmlDataProcessor EditableElement ingest', () => {
	it('creates EditableElement for [contenteditable] nodes', () => {
		const processor = new HtmlDataProcessor();
		const fragment = processor.toView('<span contenteditable="false" role="img" aria-label="Widget">★</span>');
		expect(fragment.childCount).toBe(1);
		const span = fragment.getChild(0);
		expect(span).toBeInstanceOf(EditableElement);
		expect((span as EditableElement).getAttribute('contenteditable')).toBe('false');
		expect((span as EditableElement).getAttribute('role')).toBe('img');
	});
});

// ---------------------------------------------------------------------------
// arch M1 — set() uses upcast.convert()
// ---------------------------------------------------------------------------

describe('audit arch M1 — set() uses UpcastDispatcher.convert()', () => {
	it('fires element:p listeners registered on the dispatcher', () => {
		const { model, conversion } = createControllerTestStack();
		const fired: string[] = [];
		conversion.upcast.on('element:p', () => {
			fired.push('element:p');
		});
		const dc = new DataController(model, conversion);
		dc.set('<p>via-convert</p>');
		expect(fired).toContain('element:p');
	});
});
