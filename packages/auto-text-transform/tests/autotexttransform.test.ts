// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Undo } from '../../undo/src/index.js';
import {
	AutoTextTransform,
	AutoTextTransformEditing,
	matchAutoTextTransform,
	readAutoTextTransformConfig,
} from '../src/index.js';
import { blockText, firstBlock, flushAutoTextTransform, TestEditor, typeText } from './_helpers.js';

const DEFAULT_CONFIG = readAutoTextTransformConfig({});

class InlineProbeEditing extends Plugin {
	static override readonly pluginName = 'InlineProbeEditing';

	override init(): void {
		this.editor.model.schema.register('inlineProbe', {
			inheritAllFrom: '$inlineObject',
			allowIn: 'paragraph',
		});
	}
}

describe('matchAutoTextTransform', () => {
	it('matches symbol, fraction, dash, ellipsis, and quote rules', () => {
		expect(matchAutoTextTransform('(c)', DEFAULT_CONFIG)?.replacement).toBe('©');
		expect(matchAutoTextTransform('(TM)', DEFAULT_CONFIG)?.replacement).toBe('™');
		expect(matchAutoTextTransform('1/2', DEFAULT_CONFIG)?.replacement).toBe('½');
		expect(matchAutoTextTransform('word -- ', DEFAULT_CONFIG)?.replacement).toBe('– ');
		expect(matchAutoTextTransform('word --- ', DEFAULT_CONFIG)?.replacement).toBe('— ');
		expect(matchAutoTextTransform('wait...', DEFAULT_CONFIG)?.replacement).toBe('…');
		expect(matchAutoTextTransform('"', DEFAULT_CONFIG)?.replacement).toBe('“');
		expect(matchAutoTextTransform('“quoted"', DEFAULT_CONFIG)?.replacement).toBe('”');
	});

	it('respects disabled transformation config', () => {
		const config = readAutoTextTransformConfig({ transformations: { copyright: false, oneHalf: false } });
		expect(matchAutoTextTransform('(c)', config)).toBeNull();
		expect(matchAutoTextTransform('1/2', config)).toBeNull();
		expect(matchAutoTextTransform('(r)', config)?.replacement).toBe('®');
	});
});

describe('AutoTextTransformEditing', () => {
	it('replaces copyright and trademark tokens while typing', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.setData('<p></p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstBlock(editor), 'end')));

		await typeText(editor, '(c) and (tm)');

		expect(blockText(firstBlock(editor))).toBe('© and ™');
		await editor.destroy();
	});

	it('replaces fractions, dashes, and ellipses', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.setData('<p></p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstBlock(editor), 'end')));

		await typeText(editor, '1/2 -- --- ...');

		expect(blockText(firstBlock(editor))).toBe('½ – — …');
		await editor.destroy();
	});

	it('row 9648 / reference-editor#9170: fraction transforms do not rewrite date-like slash sequences', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.setData('<p></p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstBlock(editor), 'end')));

		await typeText(editor, '11/22/2021');

		expect(blockText(firstBlock(editor))).toBe('11/22/2021');
		await editor.destroy();
	});

	it('reverts the last automatic fraction transform with backspace (#10413)', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.setData('<p></p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstBlock(editor), 'end')));
		await typeText(editor, '1/2 ');
		expect(blockText(firstBlock(editor))).toBe('½ ');
		const event = { inputType: 'deleteContentBackward', preventDefault: () => {}, isComposing: false } as InputEvent;

		editor.editing.view.fire('beforeinput', event);

		expect(blockText(firstBlock(editor))).toBe('1/2 ');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(4);
		await editor.destroy();
	});

	it('row 6580 / reference-editor#1850: undo stays stable after a text transform next to a block boundary', async () => {
		const editor = await TestEditor.create({}, [Paragraph, AutoTextTransformEditing, Undo]);
		editor.setData('<p>(tm</p><p>after</p>');
		const first = firstBlock(editor);
		editor.model.change(
			writer => {
				writer.insertText(')', {}, first, 'end');
				writer.setSelection(writer.createPositionAt(first, first.maxOffset));
			},
			{ inputText: ')' },
		);
		await flushAutoTextTransform();

		expect(blockText(first)).toBe('™');

		editor.model.change(writer => {
			const start = writer.createPositionAt(first, 0);
			const end = writer.createPositionAt(first, 1);
			writer.remove(writer.createRange(start, end));
			writer.setSelection(writer.createPositionAt(first, 0));
		});

		expect(() => editor.execute('undo')).not.toThrow();
		expect(() => editor.execute('undo')).not.toThrow();
		await editor.destroy();
	});

	it('does not run text transformations from a deletion-only change (row 6621 / reference-editor#3153)', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.setData('<p></p>');
		const paragraph = firstBlock(editor);
		editor.model.change(writer => {
			writer.insertText('word -- x', {}, paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});

		editor.model.change(writer => {
			const end = writer.createPositionAt(paragraph, paragraph.maxOffset);
			const start = writer.createPositionAt(paragraph, paragraph.maxOffset - 1);
			writer.remove(writer.createRange(start, end));
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await flushAutoTextTransform();

		expect(blockText(paragraph)).toBe('word -- ');
		await editor.destroy();
	});

	it('row 6602 / reference-editor#3147: custom emoji transformations do not leave confusing trailing characters', async () => {
		const editor = await TestEditor.create(
			{ autoTextTransform: { extra: [{ from: ':tada:', to: '🎉' }] } },
			[AutoTextTransformEditing],
		);
		editor.setData('<p></p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstBlock(editor), 'end')));

		await typeText(editor, ':tada:   ');

		expect(blockText(firstBlock(editor))).toBe('🎉   ');
		await editor.destroy();
	});

	it('row 14019 / reference-editor#15654: word-like abbreviation transforms wait for a delimiter', async () => {
		const editor = await TestEditor.create(
			{
				autoTextTransform: {
					extra: [
						{ from: 'AA', to: 'Alcoholics Anonymous' },
						{ from: 'AAAS', to: 'American Association for the Advancement of Science' },
					],
				},
			},
			[AutoTextTransformEditing],
		);
		editor.setData('<p></p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstBlock(editor), 'end')));

		await typeText(editor, 'AAAS ');
		expect(blockText(firstBlock(editor))).toBe('American Association for the Advancement of Science ');

		await typeText(editor, 'AA ');
		expect(blockText(firstBlock(editor))).toBe(
			'American Association for the Advancement of Science Alcoholics Anonymous ',
		);
		await editor.destroy();
	});

	it('row 6603 / reference-editor#3150: text transformation preserves existing inline formatting attributes', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.model.schema.extend('$text', { allowAttributes: 'linkHref' });
		editor.setData('<p></p>');
		const paragraph = firstBlock(editor);
		editor.model.change(
			writer => {
				writer.insertText('(tm)', { linkHref: 'https://example.test' }, paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			},
			{ inputText: ')' },
		);
		await flushAutoTextTransform();

		const text = paragraph.getChild(0) as model.Text;
		expect(text.data).toBe('™');
		expect(text.getAttribute('linkHref')).toBe('https://example.test');
		await editor.destroy();
	});

	it('row 6605 / reference-editor#3152: empty quotes remain contextual when content is inserted between them', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.setData('<p></p>');
		const paragraph = firstBlock(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		await typeText(editor, '""');
		expect(blockText(paragraph)).toBe('“”');

		editor.model.change(writer => {
			writer.insertText('quoted', {}, paragraph, 1);
			writer.setSelection(writer.createPositionAt(paragraph, 7));
		});

		expect(blockText(paragraph)).toBe('“quoted”');
		await editor.destroy();
	});

	it('turns straight quotes into contextual curly quotes', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.setData('<p></p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstBlock(editor), 'end')));

		await typeText(editor, '"Hello" and \'ok\'');

		expect(blockText(firstBlock(editor))).toBe('“Hello” and ‘ok’');
		await editor.destroy();
	});

	it('row 15402 / reference-editor#18175: Reference Editor-style typing.transformations.remove disables smart quote transforms', async () => {
		const editor = await TestEditor.create(
			{
				typing: {
					transformations: {
						remove: ['quotes'],
					},
				},
			},
			[AutoTextTransformEditing],
		);
		editor.setData('<p></p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstBlock(editor), 'end')));

		await typeText(editor, '"Hello" and \'ok\'');

		expect(blockText(firstBlock(editor))).toBe('"Hello" and \'ok\'');
		await editor.destroy();
	});

	it('row 15426 / reference-editor#18218: quote transformations can use custom replacement characters', async () => {
		const editor = await TestEditor.create(
			{
				typing: {
					transformations: {
						quotes: {
							double: { opening: '„', closing: '“' },
							single: { opening: '‚', closing: '‘' },
						},
					},
				},
			},
			[AutoTextTransformEditing],
		);
		editor.setData('<p></p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstBlock(editor), 'end')));

		await typeText(editor, '"Hallo" and \'ok\'');

		expect(blockText(firstBlock(editor))).toBe('„Hallo“ and ‚ok‘');
		await editor.destroy();
	});

	it('preserves attributes from the replaced trigger text', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.setData('<p></p>');
		const paragraph = firstBlock(editor);
		editor.model.change(
			writer => {
				writer.insertText('(r)', { bold: true }, paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			},
			{ inputText: ')' },
		);
		await flushAutoTextTransform();

		const text = paragraph.getChild(0) as model.Text;
		expect(text.data).toBe('®');
		expect(text.getAttribute('bold')).toBe(true);
		await editor.destroy();
	});

	it('does not delete preceding inline objects when model offsets differ from text length', async () => {
		const editor = await TestEditor.create({}, [Paragraph, InlineProbeEditing, AutoTextTransformEditing]);
		editor.setData('<p></p>');
		const paragraph = firstBlock(editor);
		editor.model.change(
			writer => {
				writer.insertElement('inlineProbe', paragraph, 'end');
				writer.insertText('(c)', {}, paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			},
			{ inputText: ')' },
		);
		await flushAutoTextTransform();

		expect(paragraph.getChild(0)).toBeInstanceOf(model.Element);
		expect((paragraph.getChild(0) as model.Element).name).toBe('inlineProbe');
		const text = paragraph.getChild(1) as model.Text;
		expect(text.data).toBe('©');
		await editor.destroy();
	});

	it('does not transform inside inline code context', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.setData('<p></p>');
		const paragraph = firstBlock(editor);
		editor.model.change(
			writer => {
				writer.insertText('(c)', { code: true }, paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			},
			{ inputText: ')' },
		);
		await flushAutoTextTransform();

		const text = paragraph.getChild(0) as model.Text;
		expect(text.data).toBe('(c)');
		expect(text.getAttribute('code')).toBe(true);
		await editor.destroy();
	});

	it('row 7321 / reference-editor#5862: does not transform fractions inside code blocks', async () => {
		class CodeBlockFixtureEditing extends Plugin {
			static override readonly pluginName = 'CodeBlockFixtureEditing';

			override init(): void {
				this.editor.model.schema.register('codeBlock', { inheritAllFrom: '$block' });
			}
		}

		const editor = await TestEditor.create({}, [Paragraph, CodeBlockFixtureEditing, AutoTextTransformEditing]);
		editor.setData('<p></p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		let codeBlock!: model.Element;
		editor.model.change(writer => {
			codeBlock = writer.createElement('codeBlock');
			writer.insert(codeBlock, root, 0);
			writer.setSelection(writer.createPositionAt(codeBlock, 0));
		});

		await typeText(editor, '1/2');
		expect(blockText(codeBlock)).toBe('1/2');
		await editor.destroy();
	});

	it('does not transform dash triggers that start inside inline code and end after the code boundary (#19557)', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransformEditing]);
		editor.setData('<p></p>');
		const paragraph = firstBlock(editor);

		editor.model.change(
			writer => {
				writer.insertText('bla--', { code: true }, paragraph, 'end');
				writer.insertText(' ', {}, paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			},
			{ inputText: ' ' },
		);
		await flushAutoTextTransform();

		const codeText = paragraph.getChild(0) as model.Text;
		const space = paragraph.getChild(1) as model.Text;
		expect(codeText.data).toBe('bla--');
		expect(codeText.getAttribute('code')).toBe(true);
		expect(space.data).toBe(' ');
		expect(space.getAttribute('code')).not.toBe(true);
		expect(blockText(paragraph)).toBe('bla-- ');
		await editor.destroy();
	});

	it('loads through the convenience AutoTextTransform plugin', async () => {
		const editor = await TestEditor.create({}, [AutoTextTransform]);
		expect(editor.plugins.has('AutoTextTransformEditing')).toBe(true);
		await editor.destroy();
	});
});
