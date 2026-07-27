// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { CodeBlock } from '../../code-block/src/index.js';
import { ParagraphEditing, TestEditor, TextPartLanguageEditing } from './_helpers.js';
import {
	TEXT_PART_DIRECTION,
	TEXT_PART_LANGUAGE,
	inferTextPartDirection,
	normalizeTextPartLanguage,
} from '../src/index.js';

describe('TextPartLanguageEditing', () => {
	it('allows language and direction attributes on text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, TextPartLanguageEditing]);
		expect(editor.model.schema.checkAttribute('$text', TEXT_PART_LANGUAGE)).toBe(true);
		expect(editor.model.schema.checkAttribute('$text', TEXT_PART_DIRECTION)).toBe(true);
		await editor.destroy();
	});

	it('normalizes BCP-47-ish tags and infers RTL direction from primary subtags', () => {
		expect(normalizeTextPartLanguage(' FR-ca ')).toBe('fr-CA');
		expect(normalizeTextPartLanguage('zh-hans')).toBe('zh-Hans');
		expect(normalizeTextPartLanguage('bad tag')).toBeNull();
		expect(inferTextPartDirection('ar')).toBe('rtl');
		expect(inferTextPartDirection('iw')).toBe('rtl');
		expect(inferTextPartDirection('en-US')).toBe('ltr');
	});

	it('row 12431 / reference-editor#13122: legacy Hebrew lang=iw pasted from Google Translate is RTL', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, TextPartLanguageEditing]);

		editor.setData('<p><span lang="iw">שלום</span></p>');

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		expect(text.getAttribute(TEXT_PART_LANGUAGE)).toBe('iw');
		expect(text.getAttribute(TEXT_PART_DIRECTION)).toBe('rtl');
		expect(editor.getData()).toBe('<p><span lang="iw" dir="rtl">שלום</span></p>');
		await editor.destroy();
	});

	it('upcasts and downcasts span lang/dir on selected text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, TextPartLanguageEditing]);
		editor.setData('<p>Hello <span lang="fr" dir="ltr">bonjour</span></p>');

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(1) as model.Text;
		expect(text.data).toBe('bonjour');
		expect(text.getAttribute(TEXT_PART_LANGUAGE)).toBe('fr');
		expect(text.getAttribute(TEXT_PART_DIRECTION)).toBe('ltr');
		expect(editor.getData()).toBe('<p>Hello <span lang="fr" dir="ltr">bonjour</span></p>');
		await editor.destroy();
	});

	it('applies a language and inferred direction to a range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, TextPartLanguageEditing]);
		editor.setData('<p>Hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 6), writer.createPositionAt(paragraph, 11)),
			);
		});
		editor.execute('textPartLanguage', { language: 'ar' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p>Hello <span lang="ar" dir="rtl">world</span></p>');
		expect(editor.model.selection.getAttribute(TEXT_PART_LANGUAGE)).toBe('ar');
		expect(editor.model.selection.getAttribute(TEXT_PART_DIRECTION)).toBe('rtl');
		await editor.destroy();
	});

	it('updates an existing language span without creating nested language wrappers', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, TextPartLanguageEditing]);
		editor.setData('<p><span lang="fr" dir="ltr">bonjour</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('textPartLanguage', { language: 'he' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><span lang="he" dir="rtl">bonjour</span></p>');
		await editor.destroy();
	});

	it('clears language and direction together', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, TextPartLanguageEditing]);
		editor.setData('<p><span lang="fr" dir="ltr">bonjour</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('textPartLanguage', { language: null });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(text.hasAttribute(TEXT_PART_LANGUAGE)).toBe(false);
		expect(text.hasAttribute(TEXT_PART_DIRECTION)).toBe(false);
		expect(editor.getData()).toBe('<p>bonjour</p>');
		await editor.destroy();
	});

	it('sets collapsed selection attributes for newly typed text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, TextPartLanguageEditing]);
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('textPartLanguage', { language: 'fr' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute(TEXT_PART_LANGUAGE)).toBe('fr');
		expect(editor.model.selection.getAttribute(TEXT_PART_DIRECTION)).toBe('ltr');
		await editor.destroy();
	});

	it('row 11313 / reference-editor#11563: loading text part language does not wrap code block data output', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeBlock, TextPartLanguageEditing]);

		editor.setData('<pre><code class="language-plaintext">foo</code></pre>');

		expect(editor.getData()).toBe('<pre><code class="language-plaintext">foo</code></pre>');
		expect(editor.getData()).not.toContain('<span');
		await editor.destroy();
	});
});
