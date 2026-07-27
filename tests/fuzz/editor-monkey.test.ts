// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { model } from '@editor-clone/engine';
import { HeadlessEditor } from '@editor-clone/headless-editor';
import { documentToJson, validateJsonDocument } from '@editor-clone/json-data';
import { renderHtml } from '@editor-clone/static-renderer';

type MonkeyAction =
	| { readonly kind: 'setData'; readonly html: string }
	| { readonly kind: 'insertText'; readonly text: string; readonly blockIndex?: number }
	| { readonly kind: 'pasteHtml'; readonly html: string; readonly blockIndex?: number }
	| { readonly kind: 'select'; readonly offset: number; readonly blockIndex?: number }
	| { readonly kind: 'command'; readonly name: string }
	| { readonly kind: 'undo' }
	| { readonly kind: 'redo' };

const actionArbitrary = fc.constantFrom<MonkeyAction>(
	{ kind: 'setData', html: '<p>alpha beta</p><p>gamma delta</p>' },
	{ kind: 'setData', html: '<p><strong>bold</strong> plain</p><p>tail block</p>' },
	{ kind: 'setData', html: '<p>emoji 👩‍💻 café</p><p>second</p>' },
	{ kind: 'insertText', text: 'x' },
	{ kind: 'insertText', text: ' space ', blockIndex: 1 },
	{ kind: 'insertText', text: '中', blockIndex: 0 },
	{ kind: 'pasteHtml', html: '<p>paste <em>italic</em></p>' },
	{ kind: 'pasteHtml', html: '<p>one</p><p>two</p>', blockIndex: 1 },
	{ kind: 'select', offset: 0, blockIndex: 0 },
	{ kind: 'select', offset: 1, blockIndex: 1 },
	{ kind: 'select', offset: 999, blockIndex: 0 },
	{ kind: 'command', name: 'bold' },
	{ kind: 'command', name: 'italic' },
	{ kind: 'command', name: 'underline' },
	{ kind: 'command', name: 'code' },
	{ kind: 'undo' },
	{ kind: 'redo' },
);

function textBlocks(editor: HeadlessEditor): model.Element[] {
	const root = editor.model.getRoot('main')!;
	const blocks: model.Element[] = [];
	for (let index = 0; index < root.childCount; index++) {
		const child = root.getChild(index);
		if (child instanceof model.Element && child.name === 'paragraph') blocks.push(child);
	}
	return blocks;
}

function paragraphAt(editor: HeadlessEditor, blockIndex = 0): model.Element {
	const blocks = textBlocks(editor);
	if (blocks.length === 0) {
		editor.setData('<p></p>');
		return paragraphAt(editor, 0);
	}
	const safeIndex = Math.max(0, Math.min(blockIndex, blocks.length - 1));
	return blocks[safeIndex]!;
}

function setSelection(editor: HeadlessEditor, offset: number | 'end', blockIndex = 0): void {
	editor.model.change(writer => {
		const paragraph = paragraphAt(editor, blockIndex);
		const safeOffset = offset === 'end' ? paragraph.maxOffset : Math.max(0, Math.min(offset, paragraph.maxOffset));
		writer.setSelection(writer.createPositionAt(paragraph, safeOffset));
	});
}

function applyAction(editor: HeadlessEditor, action: MonkeyAction): void {
	try {
		switch (action.kind) {
			case 'setData':
				editor.setData(action.html);
				setSelection(editor, 'end', 0);
				return;
			case 'insertText':
				editor.model.change(writer => {
					const paragraph = paragraphAt(editor, action.blockIndex ?? 0);
					writer.insertText(action.text, {}, paragraph, 'end');
					writer.setSelection(writer.createPositionAt(paragraph, 'end'));
				});
				return;
			case 'pasteHtml':
				setSelection(editor, 'end', action.blockIndex ?? 0);
				editor.data.insertHtml(action.html);
				return;
			case 'select':
				setSelection(editor, action.offset, action.blockIndex ?? 0);
				return;
			case 'command':
				editor.execute(action.name);
				return;
			case 'undo':
				editor.execute('undo');
				return;
			case 'redo':
				editor.execute('redo');
				return;
		}
	} catch (error) {
		throw new Error(`monkey action ${JSON.stringify(action)} failed: ${String(error)}`);
	}
}

async function assertEditorInvariants(editor: HeadlessEditor): Promise<void> {
	const data = editor.getData();
	const parsed = new DOMParser().parseFromString(`<main>${data}</main>`, 'text/html');
	expect(parsed.querySelector('parsererror')?.textContent ?? '').toBe('');
	expect(data).not.toContain('undefined');
	expect(validateJsonDocument(documentToJson(editor.model)).ok).toBe(true);
	expect(editor.model.getRoot('main')).toBeTruthy();
	expect(() => editor.model.selection.getFirstPosition()).not.toThrow();
	const rendered = await renderHtml(data);
	expect(rendered).not.toContain('undefined');
}

describe('headless editor monkey fuzz', () => {
	it('never violates data/json/selection invariants under generated edit sequences', async () => {
		await fc.assert(
			fc.asyncProperty(fc.array(actionArbitrary, { minLength: 5, maxLength: 40 }), async actions => {
				const editor = await HeadlessEditor.create('<p></p><p></p>');
				try {
					setSelection(editor, 'end', 0);
					for (const action of actions) {
						applyAction(editor, action);
						await assertEditorInvariants(editor);
					}
				} finally {
					await editor.destroy();
				}
			}),
			{ numRuns: Number(process.env.EDITOR_CLONE_MONKEY_RUNS ?? 80), seed: 22_003 },
		);
	});
});
