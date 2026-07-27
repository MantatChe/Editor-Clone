// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { deleteGraphemeBackward } from '../src/deleteutils.js';
import { getInsertionAttributes, insertTextAtSelection } from '../src/insertutils.js';
import { TypingTestEditor } from './_helpers.js';

function textChildren(paragraph: model.Element): model.Text[] {
	return [...paragraph.getChildren()].filter((c): c is model.Text => c instanceof model.Text);
}

describe('insertTextAtSelection', () => {
	it('extends a single text node when typing at an interior offset', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Hello world</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
			insertTextAtSelection(writer, editor.model.selection, 'X', {}, { plainInsert: true });
		});

		const texts = textChildren(paragraph);
		expect(texts).toHaveLength(1);
		expect(texts[0]!.data).toBe('HXello world');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(2);

		await editor.destroy();
	});

	it('places the caret after a mid-run paste, not at paragraph end', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Hello world.</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 3));
			insertTextAtSelection(writer, editor.model.selection, 'Hello world.', {}, { plainInsert: true });
		});

		expect(textChildren(paragraph)[0]!.data).toBe('HelHello world.lo world.');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(15);

		await editor.destroy();
	});

	it('splits text when interior attrs differ instead of fragmenting siblings', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Hello world</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 6));
			writer.setSelectionAttribute('bold', true);
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'B', undefined, { plainInsert: true });
		});

		const texts = textChildren(paragraph);
		expect(texts.length).toBeLessThanOrEqual(3);
		expect(texts.map(t => t.data).join('')).toBe('Hello Bworld');
		expect(texts.some(t => t.hasAttribute('bold') && t.data === 'B')).toBe(true);

		await editor.destroy();
	});

	it('ignores stale pending attrs when replacing a plain range after moving selection', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const root = editor.model.getRoot('main')!;
		editor.model.schema.extend('$text', { allowAttributes: ['bold', 'code', 'linkHref'] });

		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));
			const styled = writer.createElement('paragraph');
			const plain = writer.createElement('paragraph');
			writer.append(styled, root);
			writer.append(plain, root);
			writer.insertText('styled', { bold: true, code: true, linkHref: 'https://example.test/stale' }, styled, 0);
			writer.insertText('plain target', plain, 0);
			writer.setSelection(writer.createPositionAt(styled, 'end'));
			writer.setSelectionAttribute('bold', true);
			writer.setSelectionAttribute('code', true);
			writer.setSelectionAttribute('linkHref', 'https://example.test/stale');
			writer.setSelection(
				writer.createRange(writer.createPositionAt(plain, 0), writer.createPositionAt(plain, 5)),
			);
			insertTextAtSelection(writer, editor.model.selection, 'clean', undefined, { plainInsert: true });
		});

		const plain = root.getChild(1) as model.Element;
		const replacement = textChildren(plain)[0]!;
		expect(replacement.data).toBe('clean target');
		expect(replacement.hasAttribute('bold')).toBe(false);
		expect(replacement.hasAttribute('code')).toBe(false);
		expect(replacement.hasAttribute('linkHref')).toBe(false);

		await editor.destroy();
	});

	it('drops selected formatting attrs instead of stale pending attrs on plain range replacement', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const root = editor.model.getRoot('main')!;
		editor.model.schema.extend('$text', { allowAttributes: ['bold', 'italic'] });

		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));
			const paragraph = writer.createElement('paragraph');
			writer.append(paragraph, root);
			writer.insertText('plain ', paragraph, 0);
			writer.insertText('target', { italic: true }, paragraph, 6);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
			writer.setSelectionAttribute('bold', true);
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 6), writer.createPositionAt(paragraph, 12)),
			);
			insertTextAtSelection(writer, editor.model.selection, 'clean', undefined, { plainInsert: true });
		});

		const paragraph = root.getChild(0) as model.Element;
		expect(textChildren(paragraph).map(text => text.data).join('')).toBe('plain clean');
		expect(textChildren(paragraph).some(text => text.hasAttribute('italic'))).toBe(false);
		expect(textChildren(paragraph).some(text => text.hasAttribute('bold'))).toBe(false);

		await editor.destroy();
	});

	it('appends an intentional duplicate paste at end of a text run', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Hello world.</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			insertTextAtSelection(writer, editor.model.selection, 'Hello world.', {}, { plainInsert: true });
		});

		expect(textChildren(paragraph)).toHaveLength(1);
		expect(textChildren(paragraph)[0]!.data).toBe('Hello world.Hello world.');

		await editor.destroy();
	});

	it('row 10724 / reference-editor#10745: preserves an intentionally inserted non-breaking space', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>AB</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
			insertTextAtSelection(writer, editor.model.selection, '\u00A0', {}, { plainInsert: true });
		});

		expect(textChildren(paragraph)[0]!.data).toBe('A\u00A0B');
		expect(editor.getData()).toBe('<p>A&nbsp;B</p>');
		await editor.destroy();
	});

	it('appends pasted text at the caret without prefix merging', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Hello wor</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			insertTextAtSelection(writer, editor.model.selection, 'Hello world.', {}, { plainInsert: true });
		});

		expect(textChildren(paragraph)).toHaveLength(1);
		expect(textChildren(paragraph)[0]!.data).toBe('Hello worHello world.');

		await editor.destroy();
	});

	it('clamps drifted selection past paragraph end and extends the last run', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Hello world.</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 99));
			insertTextAtSelection(writer, editor.model.selection, 'X', {}, { plainInsert: true });
		});

		expect(textChildren(paragraph)).toHaveLength(1);
		expect(textChildren(paragraph)[0]!.data).toBe('Hello world.X');

		await editor.destroy();
	});

	it('prepends at offset 0 without fragmenting', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>world</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 0));
			insertTextAtSelection(writer, editor.model.selection, 'hello ', {}, { plainInsert: true });
		});

		expect(textChildren(paragraph)).toHaveLength(1);
		expect(textChildren(paragraph)[0]!.data).toBe('hello world');

		await editor.destroy();
	});

	it('plainInsert inherits bold when the caret is inside a bold text run', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>ab</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			writer.setAttribute('bold', true, writer.createRangeIn(paragraph));
		});
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'Z', undefined, {
				plainInsert: true,
			});
		});

		const texts = textChildren(paragraph);
		expect(
			texts
				.filter(t => t.hasAttribute('bold'))
				.map(t => t.data)
				.join(''),
		).toContain('Z');

		await editor.destroy();
	});

	it('plainInsert respects an explicit pending bold=false inside a bold text run', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>ab</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			writer.setAttribute('bold', true, writer.createRangeIn(paragraph));
			writer.setSelection(writer.createPositionAt(paragraph, 1));
			writer.setSelectionAttribute('bold', false);
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'Z', undefined, {
				plainInsert: true,
			});
		});

		const texts = textChildren(paragraph);
		const inserted = texts.find(t => t.data === 'Z');
		expect(inserted).toBeDefined();
		expect(inserted!.getAttribute('bold')).toBe(false);
		expect(
			texts
				.filter(t => t.getAttribute('bold') === true)
				.map(t => t.data)
				.join(''),
		).toBe('ab');

		await editor.destroy();
	});

	it('row 11018 / reference-editor#11151: plainInsert respects pending bold=false at the end of a bold run', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>abcd</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			writer.setAttribute('bold', true, writer.createRangeIn(paragraph));
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			writer.setSelectionAttribute('bold', false);
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'x', undefined, { plainInsert: true });
		});

		const texts = textChildren(paragraph);
		expect(
			texts
				.filter(text => text.getAttribute('bold') === true)
				.map(text => text.data)
				.join(''),
		).toBe('abcd');
		expect(texts.find(text => text.data === 'x')?.getAttribute('bold')).toBe(false);

		await editor.destroy();
	});

	it('row 11018 / reference-editor#11151: plainInsert respects pending italic=false at the end of an italic run', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>abcd</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['italic'] });
		editor.model.change(writer => {
			writer.setAttribute('italic', true, writer.createRangeIn(paragraph));
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			writer.setSelectionAttribute('italic', false);
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'x', undefined, { plainInsert: true });
		});

		const texts = textChildren(paragraph);
		expect(
			texts
				.filter(text => text.getAttribute('italic') === true)
				.map(text => text.data)
				.join(''),
		).toBe('abcd');
		expect(texts.find(text => text.data === 'x')?.getAttribute('italic')).toBe(false);

		await editor.destroy();
	});

	it('plainInsert extends bold when the caret sits after a formatted inline wrapper', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>plain bold</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			const start = writer.createPositionAt(paragraph, 6);
			const end = writer.createPositionAt(paragraph, 10);
			writer.setAttribute('bold', true, writer.createRange(start, end));
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'X', undefined, {
				plainInsert: true,
			});
		});

		const boldData = textChildren(paragraph)
			.filter(t => t.hasAttribute('bold'))
			.map(t => t.data)
			.join('');
		expect(boldData).toBe('boldX');

		await editor.destroy();
	});

	it('plainInsert types before preserved trailing whitespace inside bold (pre-wrap caret)', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>H<strong> asdd . </strong></p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			writer.setAttribute(
				'bold',
				true,
				writer.createRange(writer.createPositionAt(paragraph, 1), writer.createPositionAt(paragraph, paragraph.maxOffset)),
			);
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset - 1));
		});

		expect(textChildren(paragraph).some(t => t.hasAttribute('bold'))).toBe(true);

		expect(
			getInsertionAttributes(editor.model.selection, { plainInsert: true, insertText: 'x' }),
		).toMatchObject({ bold: true });

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'x', undefined, { plainInsert: true });
		});

		const boldRun = textChildren(paragraph).find(t => t.hasAttribute('bold'));
		expect(boldRun?.data).toBe(' asdd .x ');
		expect(editor.model.selection.getFirstPosition()?.textNode?.hasAttribute('bold')).toBe(true);

		await editor.destroy();
	});

	it('plainInsert removes stale leading NBSP from a formatted run after typing before it', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			writer.insertText('\u00A0y', { bold: true }, paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'x', undefined, { plainInsert: true });
		});

		const boldRun = textChildren(paragraph).find(text => text.hasAttribute('bold'));
		expect(boldRun?.data).toBe(' y');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(1);

		await editor.destroy();
	});

	it('plainInsert keeps a trailing space plain after a formatted text run', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>plain bold</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			const start = writer.createPositionAt(paragraph, 6);
			const end = writer.createPositionAt(paragraph, 10);
			writer.setAttribute('bold', true, writer.createRange(start, end));
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, ' ', undefined, {
				plainInsert: true,
			});
		});

		const texts = textChildren(paragraph);
		expect(
			texts
				.filter(t => t.hasAttribute('bold'))
				.map(t => t.data)
				.join(''),
		).toBe('bold');
		expect(
			texts
				.filter(t => !t.hasAttribute('bold'))
				.map(t => t.data)
				.join(''),
		).toContain(' ');

		await editor.destroy();
	});

	it('plainInsert keeps the next character plain after a lone single-char bold run', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>b</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			writer.setAttribute('bold', true, writer.createRangeIn(paragraph));
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'c', undefined, {
				plainInsert: true,
			});
		});

		const texts = textChildren(paragraph);
		expect(
			texts
				.filter(t => t.hasAttribute('bold'))
				.map(t => t.data)
				.join(''),
		).toBe('b');
		expect(texts.find(t => t.data === 'c')?.hasAttribute('bold')).toBe(false);

		await editor.destroy();
	});

	it('plainInsert does not inherit non-formatting linkHref at a deleted link boundary', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>link</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['linkHref'] });

		editor.model.change(writer => {
			writer.setAttribute('linkHref', 'https://example.com', writer.createRangeIn(paragraph));
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			deleteGraphemeBackward(writer, editor.model.selection);
			insertTextAtSelection(writer, editor.model.selection, 'x', undefined, {
				plainInsert: true,
			});
		});

		const texts = textChildren(paragraph);
		expect(texts.map(t => t.data)).toEqual(['lin', 'x']);
		expect(texts[0]!.getAttribute('linkHref')).toBe('https://example.com');
		expect(texts[1]!.hasAttribute('linkHref')).toBe(false);

		await editor.destroy();
	});

	it('row 11575 / reference-editor#11905: plainInsert drops bold when replacing a selected bold range', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>say hello!</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			writer.setAttribute(
				'bold',
				true,
				writer.createRange(writer.createPositionAt(paragraph, 4), writer.createPositionAt(paragraph, 9)),
			);
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 4), writer.createPositionAt(paragraph, 9)),
			);
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'there', undefined, {
				plainInsert: true,
			});
		});

		const boldData = textChildren(paragraph)
			.filter(t => t.hasAttribute('bold'))
			.map(t => t.data)
			.join('');
		expect(boldData).toBe('');
		expect(textChildren(paragraph).map(t => t.data).join('')).toBe('say there!');

		await editor.destroy();
	});

	it('row 12020 / reference-editor#12543: replacement input preserves selected font family style', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>the typo</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['fontFamily'] });
		editor.model.schema.setAttributeProperties('fontFamily', { isFormatting: true });

		editor.model.change(writer => {
			writer.setAttribute('fontFamily', 'Arial', writer.createRangeIn(paragraph));
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 4), writer.createPositionAt(paragraph, 8)),
			);
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'type', undefined, { inheritTrailing: true });
		});

		const texts = textChildren(paragraph);
		expect(texts.map(text => text.data).join('')).toBe('the type');
		expect(texts.every(text => text.getAttribute('fontFamily') === 'Arial')).toBe(true);

		await editor.destroy();
	});

	it('row 12048 / reference-editor#12574: plain typing at a link end inserts after the link and advances selection', async () => {
		const href = 'https://example.com/quoted';
		const editor = await TypingTestEditor.create({ initialData: '<p>Quoted after</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['linkHref'] });

		editor.model.change(writer => {
			writer.setAttribute(
				'linkHref',
				href,
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 6)),
			);
			writer.setSelection(writer.createPositionAt(paragraph, 6));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'x', undefined, { plainInsert: true });
		});

		const texts = textChildren(paragraph);
		expect(texts.map(text => text.data).join('')).toBe('Quotedx after');
		expect(texts.find(text => text.data.startsWith('x'))?.hasAttribute('linkHref')).toBe(false);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(7);

		await editor.destroy();
	});

	it('plainInsert preserves a non-inclusive link mark when replacing its first selected character (#620)', async () => {
		const href = 'https://example.com/linked';
		const editor = await TypingTestEditor.create({ initialData: '<p>link</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['linkHref'] });
		editor.model.change(writer => {
			writer.setAttribute('linkHref', href, writer.createRangeIn(paragraph));
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 1)),
			);
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'x', undefined, {
				plainInsert: true,
			});
		});

		const texts = textChildren(paragraph);
		expect(texts.map(text => text.data).join('')).toBe('xink');
		const replacement = texts.find(text => text.data.includes('x'));
		expect(replacement?.getAttribute('linkHref')).toBe(href);

		await editor.destroy();
	});

	it('plainInsert replaces a selected block object without inheriting previous text styling', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const root = editor.model.getRoot('main')!;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.schema.register('imageBlock', { inheritAllFrom: '$blockObject' });

		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));

			const lead = writer.createElement('paragraph');
			const image = writer.createElement('imageBlock');
			const tail = writer.createElement('paragraph');

			writer.append(lead, root);
			writer.append(image, root);
			writer.append(tail, root);
			writer.insertText('Lead', { bold: true }, lead, 0);
			writer.insertText('tail', tail, 0);
			writer.setSelection(writer.createRangeOn(image));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'replaced', undefined, {
				plainInsert: true,
			});
		});

		const replacement = root.getChild(1) as model.Element;
		const tail = root.getChild(2) as model.Element;
		const replacementText = textChildren(replacement)[0]!;

		expect(root.childCount).toBe(3);
		expect(
			[...root.getChildren()].some(child => child instanceof model.Element && child.name === 'imageBlock'),
		).toBe(false);
		expect(replacement.name).toBe('paragraph');
		expect(replacementText.data).toBe('replaced');
		expect(replacementText.hasAttribute('bold')).toBe(false);
		expect(textChildren(tail)[0]!.data).toBe('tail');

		await editor.destroy();
	});

	it('plainInsert replaces an entire mixed root selection without skipping shifted siblings', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const root = editor.model.getRoot('main')!;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.schema.register('imageBlock', { inheritAllFrom: '$blockObject' });

		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));

			const before = writer.createElement('paragraph');
			const image = writer.createElement('imageBlock');
			const after = writer.createElement('paragraph');

			writer.append(before, root);
			writer.append(image, root);
			writer.append(after, root);
			writer.insertText('before', before, 0);
			writer.insertText('after', { bold: true }, after, 0);
			writer.setSelection(
				writer.createRange(writer.createPositionAt(before, 0), writer.createPositionAt(after, after.maxOffset)),
			);
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'clean slate', undefined, {
				plainInsert: true,
			});
		});

		expect(root.childCount).toBe(1);
		const paragraph = root.getChild(0) as model.Element;
		const replacementText = textChildren(paragraph)[0]!;
		expect(paragraph.name).toBe('paragraph');
		expect(replacementText.data).toBe('clean slate');
		expect(replacementText.hasAttribute('bold')).toBe(false);

		await editor.destroy();
	});

	it('extends a bold run at a junction instead of splitting siblings', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>abcd</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 2));
			writer.setSelectionAttribute('bold', true);
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'X', undefined, {
				plainInsert: true,
			});
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'Y', undefined, {
				plainInsert: true,
			});
		});

		const texts = textChildren(paragraph);
		const boldData = texts
			.filter(t => t.hasAttribute('bold'))
			.map(t => t.data)
			.join('');
		expect(boldData).toBe('XY');
		expect(texts.length).toBeLessThanOrEqual(3);

		await editor.destroy();
	});

	it('keeps one text node when typing many chars at paragraph end', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Hi</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		for (const ch of 'abcdef') {
			editor.model.change(writer => {
				insertTextAtSelection(writer, editor.model.selection, ch, {}, { plainInsert: true });
			});
		}

		expect(textChildren(paragraph)).toHaveLength(1);
		expect(textChildren(paragraph)[0]!.data).toBe('Hiabcdef');

		await editor.destroy();
	});

	it('keeps long plain tail typing on the boundary splice path', async () => {
		const longText = 'a'.repeat(128);
		const editor = await TypingTestEditor.create({ initialData: `<p>${longText}</p>` });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			insertTextAtSelection(writer, editor.model.selection, 'x', undefined, { plainInsert: true });
		});

		const texts = textChildren(paragraph);
		expect(texts).toHaveLength(2);
		expect(texts[0]!.data).toBe(longText);
		expect(texts[1]!.data).toBe('x');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(longText.length + 1);

		await editor.destroy();
	});

	it('plainInsert exits bold after a multi-char bold run followed by a space then continues plain', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>x bold</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			const start = writer.createPositionAt(paragraph, 2);
			const end = writer.createPositionAt(paragraph, 6);
			writer.setAttribute('bold', true, writer.createRange(start, end));
		});

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			insertTextAtSelection(writer, editor.model.selection, ' ', undefined, {
				plainInsert: true,
			});
		});
		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'y', undefined, {
				plainInsert: true,
			});
		});

		const boldData = textChildren(paragraph)
			.filter(t => t.hasAttribute('bold'))
			.map(t => t.data)
			.join('');
		expect(boldData).toBe('bold');
		const plain = textChildren(paragraph)
			.filter(t => !t.hasAttribute('bold'))
			.map(t => t.data)
			.join('');
		expect(plain).toContain(' y');

		await editor.destroy();
	});

	it('plainInsert inherits bold inside a run even when insertText is a tab character', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>ab</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.schema.extend('$text', { allowAttributes: ['bold'] });
		editor.model.change(writer => {
			writer.setAttribute('bold', true, writer.createRangeIn(paragraph));
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, '\t', undefined, {
				plainInsert: true,
			});
		});

		const inserted = textChildren(paragraph).find(t => t.data.includes('\t'));
		expect(inserted?.hasAttribute('bold')).toBe(true);

		await editor.destroy();
	});

	it('keeps caret after text inserted between inline objects instead of jumping past the boundary', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		editor.model.schema.register('inlineToken', { inheritAllFrom: '$inlineObject' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.insertText('a', paragraph, 0);
			writer.insert(writer.createElement('inlineToken'), paragraph, 1);
			writer.insert(writer.createElement('inlineToken'), paragraph, 2);
			writer.insertText('b', paragraph, 3);
			writer.setSelection(writer.createPositionAt(paragraph, 2));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'X', undefined, {
				plainInsert: true,
			});
		});

		expect(
			[...paragraph.getChildren()].map(child => (child instanceof model.Text ? child.data : child.name)),
		).toEqual(['a', 'inlineToken', 'X', 'inlineToken', 'b']);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(3);

		await editor.destroy();
	});

	it('plainInsert at offset 0 of an empty paragraph inserts plain text', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 0));
			insertTextAtSelection(writer, editor.model.selection, 'hello', undefined, {
				plainInsert: true,
			});
		});

		expect(textChildren(paragraph)).toHaveLength(1);
		expect(textChildren(paragraph)[0]!.data).toBe('hello');
		expect(textChildren(paragraph)[0]!.hasAttribute('bold')).toBe(false);

		await editor.destroy();
	});
});
