// SPDX-License-Identifier: MIT

import { Editor, Plugin } from '@editor-clone/core';
import { debug, model, view } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { EditorCloneError, priorities } from '@editor-clone/utils';

const { inputProbe, isInputProbesEnabled } = debug;

export interface EnterInputMetadata {
	readonly inputType?: string | null;
	readonly inputKey?: string | null;
}

export interface EnterNewlineElementDefinition {
	/** Existing model block name, or a new model name when `view` is supplied. */
	readonly model?: string;
	/** Safe container element emitted by the data and editing downcasts. */
	readonly view?: string;
}

export type EnterNewlineElement = string | EnterNewlineElementDefinition;

export interface EnterConfig {
	readonly newlineElement?: EnterNewlineElement;
	/** Ordinary Enter behavior outside structures with their own semantics. */
	readonly newlineBehavior?: 'block' | 'linebreak';
}

const NEWLINE_MODELS = new WeakMap<Editor, string>();
const GENERIC_NEWLINE_MODEL = 'enterNewlineBlock';
const NEWLINE_MARKER_ATTRIBUTE = 'data-editor-clone-newline';
const SAFE_BLOCK_ELEMENTS = new Set([
	'address',
	'article',
	'aside',
	'blockquote',
	'dd',
	'div',
	'dl',
	'dt',
	'figcaption',
	'figure',
	'footer',
	'header',
	'hgroup',
	'main',
	'nav',
	'section',
]);
const FORBIDDEN_CONTAINER_ELEMENTS = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'iframe',
	'img',
	'input',
	'link',
	'meta',
	'object',
	'param',
	'script',
	'source',
	'style',
	'template',
	'track',
	'wbr',
]);

/**
 * Splits the current block on Enter / `insertParagraph` beforeinput.
 */
export default class Enter extends Plugin {
	static override readonly pluginName = 'Enter';
	static override readonly requires = [ParagraphEditing];

	private _suppressNextBeforeInput = false;
	private _newlineBehavior: 'block' | 'linebreak' = 'block';

	override init(): void {
		this.editor.config.define({
			enter: {
				newlineElement: 'paragraph',
			},
		});
		this._newlineBehavior = readNewlineBehavior(this.editor);
		NEWLINE_MODELS.set(this.editor, installConfiguredNewlineElement(this.editor));
		const view = this.editor.editing.view;

		this.listenTo(
			view,
			'beforeinput',
			(_evt, ...args) => {
				const event = args[0] as InputEvent;
				if (event.defaultPrevented) return;
				if (event.inputType !== 'insertParagraph') return;
				if (this.editor.isReadOnly) {
					event.preventDefault();
					return;
				}
				if (this._suppressNextBeforeInput) {
					event.preventDefault();
					this._suppressNextBeforeInput = false;
					return;
				}
				event.preventDefault();
				this._splitBlock({ inputType: event.inputType, inputKey: 'Enter' });
			},
			{ priority: priorities.low },
		);

		this.listenTo(
			view,
			'keydown',
			(_evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.defaultPrevented) return;
				if (event.key !== 'Enter' || event.isComposing) return;
				if (event.shiftKey) return;
				if (this.editor.editing.view.isComposing) return;
				if (this.editor.isReadOnly) {
					event.preventDefault();
					return;
				}
				event.preventDefault();
				this._splitBlock({ inputType: 'insertParagraph', inputKey: event.key });
				this._suppressNextBeforeInput = true;
				queueMicrotask(() => {
					this._suppressNextBeforeInput = false;
				});
			},
			{ priority: priorities.low },
		);
	}

	private _splitBlock(metadata: EnterInputMetadata = {}): void {
		if (this._newlineBehavior === 'linebreak') {
			insertConfiguredLineBreak(this.editor);
			return;
		}
		enterBlock(this.editor, metadata);
	}

	override destroy(): void {
		NEWLINE_MODELS.delete(this.editor);
		super.destroy();
	}
}

function insertConfiguredLineBreak(editor: Editor): void {
	const command = editor.commands.get('insertHardBreak');
	command?.refresh();
	if (!command) {
		throw new EditorCloneError('enter:linebreak-plugin-required', {
			message: 'Enter newlineBehavior "linebreak" requires the HardBreak plugin.',
		});
	}
	if (!command.isEnabled) {
		throw new EditorCloneError('enter:linebreak-not-allowed', {
			message: 'A line break is not allowed at the current selection.',
		});
	}
	editor.execute('insertHardBreak');
}

function readNewlineBehavior(editor: Editor): 'block' | 'linebreak' {
	for (const key of ['newline_behavior', 'newlineBehavior'] as const) {
		const normalized = normalizeNewlineBehavior(editor.config.get(key));
		if (normalized) return normalized;
	}
	return normalizeNewlineBehavior(editor.config.get('enter.newlineBehavior')) ?? 'block';
}

function normalizeNewlineBehavior(value: unknown): 'block' | 'linebreak' | null {
	if (typeof value !== 'string') return null;
	const normalized = value.trim().toLowerCase();
	if (normalized === 'linebreak' || normalized === 'line-break' || normalized === 'br') return 'linebreak';
	if (normalized === 'block' || normalized === 'paragraph' || normalized === 'default') return 'block';
	return null;
}

/** Splits the selected block as the public Enter utility used by integrations. */
export function enterBlock(editor: Editor, metadata: EnterInputMetadata = {}): void {
	if (editor.isReadOnly) return;

	editor.model.change(
		writer => {
			const newlineModel = NEWLINE_MODELS.get(editor) ?? 'paragraph';
			const selection = editor.model.selection;
			const position = selection.getFirstPosition();
			if (!position) return;
			const root = editor.model.getRoot('main');
			if (root && !selection.isCollapsed && selection.containsEntireContent(root)) {
				replaceSelectionWithEmptyBlock(editor, writer, root, newlineModel);
				return;
			}
			if (position.parent instanceof model.RootElement) {
				insertBlockAtRootPosition(editor, writer, position, newlineModel);
				return;
			}

			const block = findSplitBlock(position, editor.model.schema);
			if (!block) return;
			if (position.parent !== block) return;

			if (position.offset === 0 && block.maxOffset === 0) {
				insertBlockAfterBlock(editor, writer, block, newlineModel);
				return;
			}

			if (position.offset === 0) {
				insertBlockBeforeBlock(editor, writer, block, newlineModel);
				return;
			}

			const activeTextAttributes = getActiveTextAttributes(position, selection, editor.model.schema);
			const splitPos = writer.createPositionAt(block, position.offset);
			const { position: insertionPos } = writer.split(splitPos);

			let newBlock = insertionPos.nodeAfter;
			if (!(newBlock instanceof model.Element) && block.parent instanceof model.Element) {
				const blockIndex = block.parent.getChildIndex(block);
				if (blockIndex !== null) {
					newBlock = block.parent.getChildAtOffset(blockIndex + 1) ?? null;
				}
			}
			if (newBlock instanceof model.Element && newBlock.name !== newlineModel) {
				assertCanRenameNewlineBlock(editor, newBlock, newlineModel);
				const renamedBlock = writer.rename(newBlock, newlineModel);
				newBlock = renamedBlock;
				removeDisallowedBlockAttributes(writer, renamedBlock, editor.model.schema);
			}
			if (newBlock instanceof model.Element) {
				removeNonCopyingBlockAttributes(writer, newBlock, editor.model.schema);
			}

			let caret = insertionPos;
			if (newBlock instanceof model.Element && editor.model.schema.isBlock(newBlock)) {
				caret = writer.createPositionAt(newBlock, 0);
			}

			writer.setSelection(caret);
			for (const [key, value] of activeTextAttributes) {
				writer.setSelectionAttribute(key, value);
				if (
					newBlock instanceof model.Element &&
					newBlock.maxOffset === 0 &&
					editor.model.schema.checkAttribute(newBlock, key)
				) {
					writer.setAttribute(key, value, newBlock);
				}
			}

			if (isInputProbesEnabled()) {
				inputProbe('enter:split', {
					block: block.name,
					blockOffset: position.offset,
					insertionParent: insertionPos.parent instanceof model.Element ? insertionPos.parent.name : null,
					insertionOffset: insertionPos.offset,
					newBlock: newBlock instanceof model.Element ? newBlock.name : null,
					newBlockIsBlock: newBlock instanceof model.Element ? editor.model.schema.isBlock(newBlock) : null,
					caretParent: caret.parent instanceof model.Element ? caret.parent.name : null,
					caretOffset: caret.offset,
				});
			}
		},
		{
			inputType: metadata.inputType ?? null,
			inputKey: metadata.inputKey ?? null,
		},
	);
}

function installConfiguredNewlineElement(editor: Editor): string {
	const configured = readNewlineElementConfig(editor);
	if (typeof configured === 'string') {
		const value = configured.trim();
		if (!value || value === 'p' || value === 'paragraph') return 'paragraph';
		if (editor.model.schema.isRegistered(value)) return value;
		return installGeneratedNewlineModel(editor, GENERIC_NEWLINE_MODEL, value);
	}

	const modelName = configured.model?.trim();
	const viewName = configured.view?.trim();
	if (modelName && editor.model.schema.isRegistered(modelName)) {
		if (viewName) installNewlineConversions(editor, modelName, validateContainerElement(viewName));
		return modelName;
	}
	if (modelName && !isSafeModelName(modelName)) {
		throw new EditorCloneError('enter:invalid-newline-model-name', { modelName });
	}
	if (!viewName) {
		throw new EditorCloneError('enter:newline-model-not-registered', { modelName });
	}
	return installGeneratedNewlineModel(
		editor,
		modelName || GENERIC_NEWLINE_MODEL,
		viewName,
	);
}

function readNewlineElementConfig(editor: Editor): EnterNewlineElement {
	for (const key of ['newlineElement', 'newline_element'] as const) {
		const value = editor.config.get(key);
		if (typeof value === 'string' || (value && typeof value === 'object')) {
			return value as EnterNewlineElement;
		}
	}
	const nested = editor.config.get('enter.newlineElement');
	return (nested as EnterNewlineElement | undefined) ?? 'paragraph';
}

function installGeneratedNewlineModel(
	editor: Editor,
	modelName: string,
	viewName: string,
): string {
	if (!isSafeModelName(modelName)) {
		throw new EditorCloneError('enter:invalid-newline-model-name', { modelName });
	}
	const view = validateContainerElement(viewName);
	if (!editor.model.schema.isRegistered(modelName)) {
		editor.model.schema.register(modelName, { inheritAllFrom: 'paragraph' });
	}
	installNewlineConversions(editor, modelName, view);
	return modelName;
}

function installNewlineConversions(editor: Editor, modelName: string, viewName: string): void {
	const requiresMarker = !SAFE_BLOCK_ELEMENTS.has(viewName) && !viewName.includes('-');
	const attributes = requiresMarker ? { [NEWLINE_MARKER_ATTRIBUTE]: 'true' } : undefined;
	editor.conversion.for('upcast').elementToElement({
		view: requiresMarker
			? ({ name: viewName, attributes: [NEWLINE_MARKER_ATTRIBUTE] } as never)
			: viewName,
		model: modelName,
		converterPriority: 'high',
	});
	const downcast = (_element: view.ViewElement, { writer }: { writer: view.DowncastWriter }) =>
		writer.createContainerElement(viewName, attributes);
	editor.conversion.for('dataDowncast').elementToElement({
		model: modelName,
		view: downcast,
		converterPriority: 'high',
	});
	editor.conversion.for('editingDowncast').elementToElement({
		model: modelName,
		view: downcast,
		converterPriority: 'high',
	});
}

function validateContainerElement(value: string): string {
	const tagName = value.trim().toLowerCase();
	if (
		!/^[a-z][a-z0-9-]*$/.test(tagName) ||
		FORBIDDEN_CONTAINER_ELEMENTS.has(tagName)
	) {
		throw new EditorCloneError('enter:invalid-newline-view-element', { value });
	}
	return tagName;
}

function isSafeModelName(value: string): boolean {
	return /^[A-Za-z][A-Za-z0-9_-]*$/.test(value);
}

function assertCanRenameNewlineBlock(
	editor: Editor,
	block: model.Element,
	newlineModel: string,
): void {
	const parent = block.parent;
	if (!parent || !editor.model.schema.checkChild(parent, newlineModel)) {
		throw new EditorCloneError('enter:newline-element-not-allowed-in-parent', {
			newlineModel,
			parent: parent instanceof model.Element ? parent.name : null,
		});
	}
	const candidate = new model.Element(newlineModel);
	for (const child of block.getChildren()) {
		if (!editor.model.schema.checkChild(candidate, child)) {
			throw new EditorCloneError('enter:newline-element-rejects-content', {
				newlineModel,
				child: child instanceof model.Element ? child.name : '$text',
			});
		}
	}
}

function removeDisallowedBlockAttributes(
	writer: model.Writer,
	block: model.Element,
	schema: model.Schema,
): void {
	for (const [key] of [...block.getAttributes()]) {
		if (!schema.checkAttribute(block, key)) writer.removeAttribute(key, block);
	}
}

function insertBlockAtRootPosition(
	editor: Editor,
	writer: model.Writer,
	position: model.Position,
	newlineModel: string,
): void {
	const root = position.parent;
	if (!(root instanceof model.RootElement)) return;
	if (!editor.model.schema.checkChild(root, newlineModel)) return;

	const block = writer.createElement(newlineModel);
	writer.insert(block, root, Math.max(0, Math.min(position.offset, root.maxOffset)));
	writer.setSelection(writer.createPositionAt(block, 0));
}

function insertBlockAfterBlock(
	editor: Editor,
	writer: model.Writer,
	block: model.Element,
	newlineModel: string,
): void {
	const parent = block.parent;
	if (!parent) return;
	if (!editor.model.schema.checkChild(parent, newlineModel)) return;

	const newlineBlock = writer.createElement(newlineModel);
	writer.insert(newlineBlock, writer.createPositionAfter(block));
	writer.setSelection(writer.createPositionAt(newlineBlock, 0));
}

function insertBlockBeforeBlock(
	editor: Editor,
	writer: model.Writer,
	block: model.Element,
	newlineModel: string,
): void {
	const parent = block.parent;
	if (!parent) return;
	if (!editor.model.schema.checkChild(parent, newlineModel)) return;

	const newlineBlock = writer.createElement(newlineModel);
	writer.insert(newlineBlock, parent, block.startOffset ?? 0);
	writer.setSelection(writer.createPositionAt(newlineBlock, 0));
}

function replaceSelectionWithEmptyBlock(
	editor: Editor,
	writer: model.Writer,
	root: model.RootElement,
	newlineModel: string,
): void {
	if (!editor.model.schema.checkChild(root, newlineModel)) return;
	writer.remove(writer.createRangeIn(root));
	const block = writer.createElement(newlineModel);
	writer.insert(block, root, 0);
	writer.setSelection(writer.createPositionAt(block, 0));
}

function getActiveTextAttributes(
	position: model.Position,
	selection: model.Selection,
	schema: model.Schema,
): Map<string, unknown> {
	const attrs = new Map([...selection.getAttributes()].filter(([key]) => shouldCopyAttributeOnEnter(schema, key)));
	if (attrs.size > 0) return attrs;

	const textBefore =
		position.textNode instanceof model.Text
			? position.textNode
			: position.nodeBefore instanceof model.Text
				? position.nodeBefore
				: null;
	if (!textBefore) return attrs;

	for (const [key, value] of textBefore.getAttributes()) {
		if (!shouldCopyAttributeOnEnter(schema, key)) continue;
		attrs.set(key, value);
	}
	return attrs;
}

function shouldCopyAttributeOnEnter(schema: model.Schema, attributeName: string): boolean {
	return schema.getAttributeProperties(attributeName).copyOnEnter !== false;
}

function removeNonCopyingBlockAttributes(writer: model.Writer, block: model.Element, schema: model.Schema): void {
	for (const [key] of [...block.getAttributes()]) {
		if (shouldCopyAttributeOnEnter(schema, key)) continue;
		writer.removeAttribute(key, block);
	}
}

function findSplitBlock(position: model.Position, schema: model.Schema): model.Element | null {
	let block: model.Element | model.DocumentFragment = position.parent;
	while (true) {
		if (block instanceof model.Element && schema.isBlock(block)) {
			return block;
		}
		if (block instanceof model.Element && schema.isLimit(block)) {
			return null;
		}
		const parent = block.parent as model.Element | model.DocumentFragment | null;
		if (!parent) return null;
		block = parent;
	}
}
