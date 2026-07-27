// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { emitImeEvents } from '../../../tools/test-helpers/ime-emitter.js';
import { Bold, Paragraph, TestEditor } from './_helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

interface InitialTextSpec {
	text: string;
	attributes?: Record<string, unknown>;
}

interface ImeFixture {
	name: string;
	description?: string;
	initialModel?: InitialTextSpec[];
	events: Array<{ type: string; data?: string }>;
	expectedModelJson: { children: Array<{ text: string; attributes?: Record<string, unknown> }> };
}

function snapshotParagraph(paragraph: model.Element): {
	children: Array<{ text: string; attributes?: Record<string, unknown> }>;
} {
	const children: Array<{ text: string; attributes?: Record<string, unknown> }> = [];
	for (const child of paragraph.getChildren()) {
		if (!(child instanceof model.Text)) continue;
		const attributes: Record<string, unknown> = {};
		for (const [key, value] of child.getAttributes()) attributes[key] = value;
		children.push({
			text: child.data,
			attributes: Object.keys(attributes).length > 0 ? attributes : undefined,
		});
	}
	return { children };
}

function setComposing(editor: TestEditor, value: boolean): void {
	(editor.editing.view as { _setComposing(v: boolean): void })._setComposing(value);
}

describe('audit a11y M4 — Editor + Bold IME integration', () => {
	it('replays bold-trailing through full Editor stack', async () => {
		const fixturePath = join(__dirname, '../../../tests/ime-fixtures/boundary/bold-trailing.json');
		const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as ImeFixture;

		const editor = await TestEditor.create({}, [Paragraph, Bold]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			for (const spec of fixture.initialModel ?? []) {
				writer.insertText(spec.text, spec.attributes ?? {}, paragraph, 'end');
			}
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const domConverter = new view.DomConverter(editor.editing.view);
		const renderer = new view.Renderer(domConverter, editor.editing.view);
		editor.editing.view.attachRenderer(renderer);
		renderer.attachTo(domRoot);
		renderer.render();

		const compositionObserver = new view.CompositionObserver(editor.editing.view, renderer);
		editor.editing.view.addObserver(compositionObserver);
		compositionObserver.observe(domRoot);

		domRoot.addEventListener('compositionend', (e: Event) => {
			const data = (e as CompositionEvent).data ?? '';
			if (!data) return;
			editor.model.change(writer => {
				const lastChild = paragraph.getChild(paragraph.childCount - 1);
				const attrs: Record<string, unknown> = {};
				if (lastChild instanceof model.Text) {
					for (const [k, v] of lastChild.getAttributes()) attrs[k] = v;
				}
				writer.insertText(data, attrs, paragraph, 'end');
			});
		});

		emitImeEvents(domRoot, fixture);

		const actual = snapshotParagraph(paragraph);
		const flatText = actual.children.map(child => child.text).join('');
		const expectedText = fixture.expectedModelJson.children.map(child => child.text).join('');
		expect(flatText).toBe(expectedText);
		for (const expectedChild of fixture.expectedModelJson.children) {
			if (!expectedChild.attributes) continue;
			const match = actual.children.find(child =>
				Object.entries(expectedChild.attributes!).every(([k, v]) => child.attributes?.[k] === v),
			);
			expect(match).toBeTruthy();
		}

		compositionObserver.destroy();
		document.body.removeChild(domRoot);
		await editor.destroy();
	});

	it('editor.execute("bold") during composition does not mutate model', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Bold]);
		editor.setData('<p>hi</p>');
		setComposing(editor, true);

		const before = editor.model.toJSON();
		expect(() => editor.execute('bold')).toThrow();
		expect(editor.model.toJSON()).toEqual(before);
		await editor.destroy();
	});
});
