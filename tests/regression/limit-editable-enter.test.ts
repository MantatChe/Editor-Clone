// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import type { ClassicEditor } from '@editor-clone/classic-editor';
import {
	destroyClassicEditor,
	dispatchDuplicateEnter,
	dispatchEnter,
	dispatchInsertParagraph,
	dispatchStaleInsertAtTextEnd,
	getAdmonitionBodyParagraphs,
	getAdmonitionBodyTextNode,
	getDetailsBodyParagraphs,
	getDetailsBodyTextNode,
	insertAdmonitionWithBodyCaret,
	insertDetailsWithBodyCaret,
	mountClassicEditor,
	seedNativeCaretInPrefixText,
} from './_helpers.js';

const DETAILS_SPLIT_HTML = /<details>[\s\S]*<p>Body<\/p><p>Next<\/p>[\s\S]*<\/details>/;
const ADMONITION_SPLIT_HTML = /<aside[\s\S]*<p>Body<\/p><p>More<\/p>[\s\S]*<\/aside>/;

describe('limit-editable Enter regression', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await destroyClassicEditor(container, editor);
		editor = null;
	});

	it('splits details content on Enter and types into the new paragraph', async () => {
		({ container, editor } = await mountClassicEditor());
		const { editable, bodyParagraph } = insertDetailsWithBodyCaret(editor!);
		dispatchEnter(editable);
		editor!.editing.forceRender();

		expect(getDetailsBodyParagraphs(editable)).toHaveLength(2);
		const pos = editor!.model.selection.getFirstPosition()!;
		expect(pos.parent).not.toBe(bodyParagraph);
		expect(pos.offset).toBe(0);

		dispatchStaleInsertAtTextEnd(editable, getDetailsBodyTextNode(editable), 'Next');
		expect(editor!.getData()).toMatch(DETAILS_SPLIT_HTML);
	});

	it('types into the new details paragraph when selectionchange keeps the native caret in the previous block', async () => {
		({ container, editor } = await mountClassicEditor());
		const { editable } = insertDetailsWithBodyCaret(editor!);
		dispatchEnter(editable);
		editor!.editing.forceRender();

		const staleText = getDetailsBodyTextNode(editable);
		seedNativeCaretInPrefixText(staleText);
		await Promise.resolve();
		dispatchStaleInsertAtTextEnd(editable, staleText, 'Next');
		expect(editor!.getData()).toMatch(DETAILS_SPLIT_HTML);
	});

	it('types into the new details paragraph after duplicate Enter events', async () => {
		({ container, editor } = await mountClassicEditor());
		const { editable } = insertDetailsWithBodyCaret(editor!);
		dispatchDuplicateEnter(editable);
		editor!.editing.forceRender();

		expect(getDetailsBodyParagraphs(editable)).toHaveLength(2);
		dispatchStaleInsertAtTextEnd(editable, getDetailsBodyTextNode(editable), 'Next');
		expect(editor!.getData()).toMatch(DETAILS_SPLIT_HTML);
	});

	it('types into the new details paragraph when insertParagraph target still points at Body text', async () => {
		({ container, editor } = await mountClassicEditor());
		const { editable } = insertDetailsWithBodyCaret(editor!);
		dispatchInsertParagraph(editable);
		editor!.editing.forceRender();

		const staleText = getDetailsBodyTextNode(editable);
		dispatchStaleInsertAtTextEnd(editable, staleText, 'Next');
		expect(editor!.getData()).toMatch(DETAILS_SPLIT_HTML);
	});

	it('splits admonition content on Enter and types into the new paragraph', async () => {
		({ container, editor } = await mountClassicEditor());
		const { editable, bodyParagraph } = insertAdmonitionWithBodyCaret(editor!);
		dispatchEnter(editable);
		editor!.editing.forceRender();

		expect(getAdmonitionBodyParagraphs(editable)).toHaveLength(2);
		const pos = editor!.model.selection.getFirstPosition()!;
		expect(pos.parent).not.toBe(bodyParagraph);
		expect(pos.offset).toBe(0);

		dispatchStaleInsertAtTextEnd(editable, getAdmonitionBodyTextNode(editable), 'More');
		expect(editor!.getData()).toMatch(ADMONITION_SPLIT_HTML);
	});

	it('types into the new admonition paragraph when selectionchange keeps the native caret in the previous block', async () => {
		({ container, editor } = await mountClassicEditor());
		const { editable } = insertAdmonitionWithBodyCaret(editor!);
		dispatchEnter(editable);
		editor!.editing.forceRender();

		const staleText = getAdmonitionBodyTextNode(editable);
		seedNativeCaretInPrefixText(staleText);
		await Promise.resolve();
		dispatchStaleInsertAtTextEnd(editable, staleText, 'More');
		expect(editor!.getData()).toMatch(ADMONITION_SPLIT_HTML);
	});

	it('types into the new admonition paragraph after duplicate Enter events', async () => {
		({ container, editor } = await mountClassicEditor());
		const { editable } = insertAdmonitionWithBodyCaret(editor!);
		dispatchDuplicateEnter(editable);
		editor!.editing.forceRender();

		expect(getAdmonitionBodyParagraphs(editable)).toHaveLength(2);
		dispatchStaleInsertAtTextEnd(editable, getAdmonitionBodyTextNode(editable), 'More');
		expect(editor!.getData()).toMatch(ADMONITION_SPLIT_HTML);
	});

	it('types into the new admonition paragraph when insertParagraph target still points at Body text', async () => {
		({ container, editor } = await mountClassicEditor());
		const { editable } = insertAdmonitionWithBodyCaret(editor!);
		dispatchInsertParagraph(editable);
		editor!.editing.forceRender();

		const staleText = getAdmonitionBodyTextNode(editable);
		dispatchStaleInsertAtTextEnd(editable, staleText, 'More');
		expect(editor!.getData()).toMatch(ADMONITION_SPLIT_HTML);
	});
});
