// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { insertTextAtSelection } from '../../typing/dist/index.js';
import {
	BoldEditing,
	CodeEditing,
	HighlightEditing,
	ParagraphEditing,
	StrikethroughEditing,
	TestEditor,
	UnderlineEditing,
	HighlightUI,
} from './_helpers.js';

describe('HighlightEditing', () => {
	it('extends schema to allow highlight on $text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightEditing]);
		expect(editor.model.schema.checkAttribute('$text', 'highlight')).toBe(true);
		await editor.destroy();
	});

	it('upcasts marker and pen highlight classes', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightEditing]);
		editor.setData(
			'<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d">m</mark><span class="ck-highlight-pen-red" style="color: #d50000">p</span></p>',
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const marker = paragraph.getChild(0) as model.Text;
		const pen = paragraph.getChild(1) as model.Text;
		expect(marker.getAttribute('highlight')).toBe('yellowMarker');
		expect(pen.getAttribute('highlight')).toBe('redPen');
		await editor.destroy();
	});

	it('upcasts mark background style to the matching marker', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightEditing]);
		editor.setData('<p><mark style="background-color: #c8e6c9">x</mark></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.getAttribute('highlight')).toBe('greenMarker');
		await editor.destroy();
	});

	it('round-trips unstyled semantic mark as the first configured marker', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightEditing]);
		editor.setData('<p><mark>Marked Content</mark></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.getAttribute('highlight')).toBe('yellowMarker');
		expect(editor.getData()).toBe(
			'<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d">Marked Content</mark></p>',
		);
		await editor.destroy();
	});

	it('keeps legacy multi-class highlight config content visible after reload', async () => {
		const editor = await TestEditor.create(
			{
				highlight: {
					options: [
						{
							model: 'yellowMarker',
							class: 'marker yellow',
							title: 'Gelber Marker',
							color: '#ffeb3b',
							type: 'marker',
						},
					],
				},
			},
			[ParagraphEditing, HighlightEditing],
		);
		editor.setData('<p>This is a <mark class="marker yellow">marked </mark>text.</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const marked = paragraph.getChild(1) as model.Text;
		expect(marked.getAttribute('highlight')).toBe('yellowMarker');
		expect(editor.getData()).toBe(
			'<p>This is a <mark class="marker yellow" style="background-color: #ffeb3b">marked </mark>text.</p>',
		);
		await editor.destroy();
	});

	it('downcasts named highlights to semantic class wrappers', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightEditing]);
		editor.setData(
			'<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d">x</mark><span class="ck-highlight-pen-green" style="color: #1b5e20">y</span></p>',
		);
		expect(editor.getData()).toBe(
			'<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d">x</mark><span class="ck-highlight-pen-green" style="color: #1b5e20">y</span></p>',
		);
		await editor.destroy();
	});

	it('highlight command applies and removes a named marker on range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightEditing]);
		editor.setData('<p>hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('highlight', { value: 'yellowMarker' });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe(
			'<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d">hello</mark></p>',
		);
		expect(editor.model.selection.getAttribute('highlight')).toBe('yellowMarker');

		editor.model.change(writer => {
			const text = paragraph.getChild(0) as model.Text;
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('highlight', { value: null });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p>hello</p>');
		await editor.destroy();
	});

	it('row 11228 / reference-editor#11435: applying the same highlight again toggles it off', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightEditing]);
		editor.setData('<p>hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('highlight', { value: 'yellowMarker' });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe(
			'<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d">hello</mark></p>',
		);

		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('highlight', { value: 'yellowMarker' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p>hello</p>');
		await editor.destroy();
	});

	it('row 9533 / reference-editor#9021: disabling active highlight at a collapsed caret does not remove typed highlight', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightEditing]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('highlight', { value: 'yellowMarker' });
		editor.model.change(writer => {
			writer.insertText('foo ', { highlight: 'yellowMarker' }, paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 4));
		});
		editor.execute('highlight', { value: null });

		expect(editor.getData()).toBe(
			'<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d">foo </mark></p>',
		);
		await editor.destroy();
	});

	it('row 11804 / reference-editor#12246: choosing highlight with a collapsed selection highlights subsequently typed text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightEditing, HighlightUI]);
		editor.setData('<p>Hello </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		const dropdown = editor.ui.componentFactory.create('highlight');
		dropdown.render();
		const select = dropdown.element!.querySelector<HTMLSelectElement>('select[aria-label="Highlight"]')!;

		select.value = 'greenMarker';
		select.dispatchEvent(new Event('change', { bubbles: true }));
		editor.model.change(writer => insertTextAtSelection(writer, editor.model.selection, 'foo'));

		expect(editor.getData()).toBe(
			'<p>Hello <mark class="ck-highlight-marker-green" style="background-color: #c8e6c9">foo</mark></p>',
		);
		dropdown.destroy();
		await editor.destroy();
	});

	it('keeps bold nested inside the highlight wrapper', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, HighlightEditing]);
		editor.setData('<p><strong>x</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('highlight', { value: 'pinkMarker' });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe(
			'<p><mark class="ck-highlight-marker-pink" style="background-color: #f8bbd0"><strong>x</strong></mark></p>',
		);
		await editor.destroy();
	});

	it('keeps underline and strikethrough inside highlight wrappers', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			HighlightEditing,
			UnderlineEditing,
			StrikethroughEditing,
		]);
		editor.setData('<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d">abc</mark></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		let text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe(
			'<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d"><u>abc</u></mark></p>',
		);

		text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe(
			'<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d"><s><u>abc</u></s></mark></p>',
		);
		await editor.destroy();
	});

	it('highlight wraps the whole decoration stack when applied after underline/strikethrough', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			BoldEditing,
			HighlightEditing,
			UnderlineEditing,
			StrikethroughEditing,
		]);
		editor.setData('<p><u><s><strong>oo</strong></s></u></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('highlight', { value: 'pinkMarker' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe(
			'<p><mark class="ck-highlight-marker-pink" style="background-color: #f8bbd0"><s><u><strong>oo</strong></u></s></mark></p>',
		);
		await editor.destroy();
	});

	it('highlight command skips inline code and code command strips highlight', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing, HighlightEditing]);
		editor.setData('<p><code>x</code> y</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const codeText = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});
		editor.execute('highlight', { value: 'yellowMarker' });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(codeText.hasAttribute('highlight')).toBe(false);
		expect(editor.getData()).toBe(
			'<p><code>x</code><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d"> y</mark></p>',
		);

		const highlighted = paragraph.getChild(1) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(highlighted)));
		editor.execute('code');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const coded = paragraph.getChild(1) as model.Text;
		expect(coded.getAttribute('code')).toBe(true);
		expect(coded.hasAttribute('highlight')).toBe(false);
		expect(editor.getData()).toBe('<p><code>x y</code></p>');
		await editor.destroy();
	});
});
