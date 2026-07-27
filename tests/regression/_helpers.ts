// SPDX-License-Identifier: MIT
// Shared harness for browser regression tests (ClassicEditor + keyboard paths).

import { ClassicEditor } from '@editor-clone/classic-editor';
import { model, view } from '@editor-clone/engine';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

export async function mountClassicEditor(): Promise<{ container: HTMLDivElement; editor: ClassicEditor }> {
	const container = document.createElement('div');
	document.body.appendChild(container);
	const editor = await ClassicEditor.create(container);
	return { container, editor };
}

export async function destroyClassicEditor(
	container: HTMLDivElement | null,
	editor: ClassicEditor | null,
): Promise<void> {
	await editor?.destroy();
	if (container?.parentNode) container.parentNode.removeChild(container);
}

export type LimitEditableTarget = {
	readonly blockName: 'details' | 'admonition';
	readonly contentName: 'detailsContent' | 'admonitionContent';
};

export const DETAILS_BODY: LimitEditableTarget = {
	blockName: 'details',
	contentName: 'detailsContent',
};

export function setSelectionInLimitEditableBody(
	editor: ClassicEditor,
	target: LimitEditableTarget,
): model.Element | null {
	let bodyBlock: model.Element | null = null;
	editor.model.change(writer => {
		for (const child of editor.model.getRoot('main')!.getChildren()) {
			if (child.name !== target.blockName) continue;
			for (const nested of child.getChildren()) {
				if (nested.name !== target.contentName) continue;
				bodyBlock = nested.getChild(0) as model.Element;
				writer.setSelection(writer.createPositionAt(bodyBlock, 'end'));
				return;
			}
		}
	});
	editor.editing.forceRender();
	return bodyBlock;
}

export function dispatchEnter(editable: HTMLElement): void {
	editable.focus();
	editable.dispatchEvent(
		new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }),
	);
	editable.dispatchEvent(
		new InputEvent('beforeinput', { inputType: 'insertParagraph', cancelable: true, bubbles: true }),
	);
}

export function paragraphChildOrder(paragraph: model.Element): string[] {
	return [...paragraph.getChildren()].map(child =>
		child instanceof model.Element && (child.name === 'mathInline' || child.name === 'mathBlock')
			? 'math'
			: (child as model.Text).data,
	);
}

export async function setupInlineMathSuffixScenario(editor: ClassicEditor): Promise<{
	paragraph: model.Element;
	editable: HTMLElement;
	prefixDom: Text;
}> {
	editor.setData('<p>Prefix </p>');
	editor.editing.forceRender();
	const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
	});
	editor.editing.forceRender();
	editor.execute('math', { source: 'E=mc^2', display: 'inline' });
	editor.editing.forceRender();
	const editable = editor.ui.view.editableView.element!;
	const prefixDom = editable.querySelector('p')!.firstChild as Text;
	return { paragraph, editable, prefixDom };
}

export async function setupBlockMathSuffixScenario(editor: ClassicEditor): Promise<{
	editable: HTMLElement;
	suffixParagraph: model.Element;
}> {
	editor.setData('<p>Prefix </p>');
	editor.editing.forceRender();
	const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
	});
	editor.editing.forceRender();
	editor.execute('math', { source: 'E=mc^2', display: 'block' });
	editor.editing.forceRender();
	const suffixParagraph = editor.model.getRoot('main')!.getChild(2) as model.Element;
	const editable = editor.ui.view.editableView.element!;
	return { editable, suffixParagraph };
}

export function rootChildOrder(editor: ClassicEditor): string[] {
	return [...editor.model.getRoot('main')!.getChildren()].map(child =>
		child instanceof model.Element && (child.name === 'mathInline' || child.name === 'mathBlock')
			? 'math'
			: child instanceof model.Element
				? child.name
				: '$text',
	);
}

export function dispatchStaleSuffixInsert(
	editable: HTMLElement,
	prefixDom: Text,
	suffix = 'suffix',
): void {
	dispatchInputEvent(editable, 'beforeinput', {
		inputType: 'insertText',
		data: suffix,
		targetRange: { start: prefixDom.length, end: prefixDom.length, textNode: prefixDom },
	});
}

export function seedViewCaretAfterInlineMath(editor: ClassicEditor): void {
	const viewDoc = editor.editing.view;
	const viewP = viewDoc.getRoot('main')!.getChild(0)!;
	const current = new view.ViewSelection();
	current._setTo(
		new view.ViewPosition(viewP, viewP.maxOffset),
		new view.ViewPosition(viewP, viewP.maxOffset),
		false,
	);
	viewDoc.selection._setSelection(current);
}

export function seedNativeCaretInPrefixText(prefixDom: Text): void {
	window.getSelection()!.setBaseAndExtent(prefixDom, prefixDom.length, prefixDom, prefixDom.length);
	document.dispatchEvent(new Event('selectionchange'));
}

export const ADMONITION_BODY: LimitEditableTarget = {
	blockName: 'admonition',
	contentName: 'admonitionContent',
};

export function insertAdmonitionWithBodyCaret(editor: ClassicEditor): {
	editable: HTMLElement;
	bodyParagraph: model.Element;
} {
	editor.setData('<p></p>');
	editor.editing.forceRender();
	editor.execute('insertAdmonition', { type: 'note', title: 'Title', content: 'Body' });
	editor.editing.forceRender();
	const bodyParagraph = setSelectionInLimitEditableBody(editor, ADMONITION_BODY)!;
	const editable = editor.ui.view.editableView.element!;
	return { editable, bodyParagraph };
}

export function getDetailsBodyParagraphs(editable: HTMLElement): NodeListOf<Element> {
	return editable.querySelectorAll('[data-editor-clone-details-content="true"] p');
}

export function getAdmonitionBodyParagraphs(editable: HTMLElement): NodeListOf<Element> {
	return editable.querySelectorAll('[data-editor-clone-admonition-content="true"] p');
}

export function getDetailsBodyTextNode(editable: HTMLElement): Text {
	return getDetailsBodyParagraphs(editable)[0]!.firstChild as Text;
}

export function getAdmonitionBodyTextNode(editable: HTMLElement): Text {
	return getAdmonitionBodyParagraphs(editable)[0]!.firstChild as Text;
}

export function dispatchDuplicateEnter(editable: HTMLElement): void {
	dispatchEnter(editable);
	dispatchEnter(editable);
}

export function dispatchInsertParagraph(editable: HTMLElement): void {
	dispatchInputEvent(editable, 'beforeinput', { inputType: 'insertParagraph' });
}

export function dispatchStaleInsertAtTextEnd(
	editable: HTMLElement,
	textNode: Text,
	text: string,
): void {
	dispatchInputEvent(editable, 'beforeinput', {
		inputType: 'insertText',
		data: text,
		targetRange: { start: textNode.length, end: textNode.length, textNode },
	});
}

export function insertDetailsWithBodyCaret(editor: ClassicEditor): {
	editable: HTMLElement;
	bodyParagraph: model.Element;
} {
	editor.setData('<p></p>');
	editor.editing.forceRender();
	editor.execute('insertDetails', { summary: 'Summary', content: 'Body', collapsed: false });
	editor.editing.forceRender();
	const bodyParagraph = setSelectionInLimitEditableBody(editor, DETAILS_BODY)!;
	const editable = editor.ui.view.editableView.element!;
	return { editable, bodyParagraph };
}
