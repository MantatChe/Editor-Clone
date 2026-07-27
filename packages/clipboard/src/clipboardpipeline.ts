// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { conversion, dataprocessor, model, view } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { insertTextAtSelection } from '@editor-clone/typing';
import { EditorCloneError, priorities } from '@editor-clone/utils';
import { readClipboardHtml } from './html/htmlpasteutils.js';
import { prepareImportedHtml } from './html/prepareimportedhtml.js';

interface ClonedDataMarker {
	readonly name: string;
	readonly range: model.Range;
}

interface ClipboardDataMarkerRange {
	readonly name: string;
	readonly startOffset: number;
	readonly endOffset: number;
}

export interface ClipboardInputData {
	method: 'html' | 'text';
	content: string;
	readonly dataTransfer: ClipboardDataTransfer;
	readonly domEvent: ClipboardEvent;
	readonly isDefaultPrevented: boolean;
	preventDefault(): void;
}

export type ClipboardUnicodeNormalization = 'none' | 'NFC' | 'NFD' | 'NFKC' | 'NFKD';
export type ClipboardCodePointRange =
	| readonly [start: number, end: number]
	| { readonly start: number; readonly end: number }
	| { readonly from: number; readonly to: number };

export interface ClipboardCharacterFilterContext {
	readonly method: 'html' | 'text';
}

export interface ClipboardCharacterFilterOptions {
	/** Defaults to NFKC so mathematical alphabet glyphs become ordinary text. */
	readonly normalization?: ClipboardUnicodeNormalization;
	readonly blockedRanges?: ReadonlyArray<ClipboardCodePointRange>;
	readonly replacement?: string;
	readonly applyTo?: 'html' | 'text' | 'both';
	/** HTML text inside these selectors is preserved. Defaults to code and pre. */
	readonly excludeHtmlSelectors?: ReadonlyArray<string>;
	readonly allow?: (character: string, codePoint: number) => boolean;
	readonly transform?: (value: string, context: ClipboardCharacterFilterContext) => string;
}

export type ClipboardCharacterFilterConfig = boolean | ClipboardCharacterFilterOptions;

/** Mutable clipboard payload exposed to `clipboardInput` listeners. */
export interface ClipboardDataTransfer {
	getData(format: string): string;
	setData(format: string, data: string): void;
}

interface BlockCloneRecord {
	readonly original: model.Element;
	readonly clone: model.Element;
	readonly runs: ClonedTextRun[];
}

interface SelectedObjectCloneRecord {
	readonly original: model.Element;
	readonly clone: model.Element;
}

interface ClonedTextRun {
	readonly originalStart: number;
	readonly originalEnd: number;
	readonly cloneStart: number;
	readonly cloneEnd: number;
}

interface SelectedTableCellGroup {
	readonly table: model.Element;
	readonly rows: readonly SelectedTableCellRowGroup[];
}

interface SelectedTableCellRowGroup {
	readonly row: model.Element;
	readonly cells: readonly model.Element[];
}

type BlockContentPart =
	| {
			readonly kind: 'text';
			readonly data: string;
			readonly attrs: Iterable<[string, unknown]>;
			readonly originalStart: number;
			readonly originalEnd: number;
	  }
	| {
			readonly kind: 'inlineObject';
			readonly clone: model.Element;
			readonly originalStart: number;
			readonly originalEnd: number;
	  };

const MEDIA_EMBED_COMMAND_NAME = 'insertMediaEmbed';
const LIST_ITEM_MODEL_NAME = 'listItem';
const PARAGRAPH_MODEL_NAME = 'paragraph';
const TABLE_MODEL_NAME = 'table';
const TABLE_ROW_MODEL_NAME = 'tableRow';
const TABLE_CELL_MODEL_NAME = 'tableCell';
const TABLE_CELL_SELECTED_ATTRIBUTE = 'tableCellSelected';
const PRESERVE_OUTER_SCROLL_ATTRIBUTE = 'data-editor-clone-preserve-outer-scroll';
const LARGE_PLAIN_TEXT_LINE_COUNT_FAST_PATH = 5000;
const INLINE_OBJECT_PLAIN_TEXT_ATTRIBUTES = ['plainText', 'text', 'label', 'title', 'alt', 'name', 'value', 'id'];
const CLIPBOARD_UPLOAD_ID_ATTRIBUTE = 'data-editor-clone-upload-id';
const CLIPBOARD_UPLOAD_STATUS_ATTRIBUTE = 'data-editor-clone-upload-status';
const CLIPBOARD_UPLOAD_PROGRESS_ATTRIBUTE = 'data-editor-clone-upload-progress';
const CLIPBOARD_UPLOAD_ERROR_ATTRIBUTE = 'data-editor-clone-upload-error';
const UPLOAD_IMAGE_MODEL_NAMES = new Set(['image', 'imageInline']);
const TRANSIENT_UPLOAD_MODEL_ATTRIBUTES = {
	id: 'uploadId',
	status: 'uploadStatus',
	progress: 'uploadProgress',
	error: 'uploadError',
} as const;

/**
 * Clipboard pipeline: HTML paste via DataController with plain-text fallback.
 */
export default class ClipboardPipeline extends Plugin {
	static override readonly pluginName = 'ClipboardPipeline';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		const editorView = editor.editing.view;

		editor.config.define({
			clipboard: {
				maxPlainTextBytes: dataprocessor.DEFAULT_DATA_INPUT_LIMITS.maxInputBytes,
				maxHtmlBytes: dataprocessor.DEFAULT_DATA_INPUT_LIMITS.maxInputBytes,
				pasteAsText: false,
				characterFilter: false,
			},
		});

		this.listenTo(
			editorView,
			'paste',
			(evt, ...args) => {
				const event = args[0] as ClipboardEvent;
				if (editorView.isComposing) {
					event.preventDefault();
					return;
				}
				if (editor.isReadOnly) {
					event.preventDefault();
					evt.stop();
					return;
				}
				const text = readClipboardPlainText(event);
				const html = readClipboardHtml(event);
				const forcePlainText = shouldForcePlainTextPaste(editor);
				const forcedText = forcePlainText && !text && html ? htmlToPlainText(html) : text;
				const method = forcePlainText
					? forcedText
						? 'text'
						: null
					: html && !shouldPreferPlainTextPayload(html, text)
						? 'html'
						: text
							? 'text'
							: null;
				if (!method) return;
				const input = createClipboardInputData(
					method,
					method === 'html' ? (html ?? '') : forcedText,
					event,
				);
				editorView.fire('clipboardInput', input);
				if (input.isDefaultPrevented) {
					event.preventDefault();
					return;
				}
				input.content = applyConfiguredCharacterFilter(editor, input.content, input.method);

				if (input.method === 'html') {
					event.preventDefault();
					const prepared = prepareImportedHtml(editor, input.content);
					if (prepared) {
						restoreOuterScrollAfterPaste(editor, () => {
							const normalizedPrepared = stripEmptyParagraphsAroundTables(prepared);
							if (tryInsertPastedTableRow(editor, normalizedPrepared)) return;
							if (tryReplaceSelectedTableCellsWithPastedTable(editor, normalizedPrepared)) return;
							const contextualized = contextualizeHtmlForCurrentSelection(editor, normalizedPrepared);
							const dataMarkers = readClipboardDataMarkerRanges(contextualized);
							const markerInsertionPosition =
								dataMarkers.length > 0 ? captureCollapsedInsertionPosition(editor.model.selection) : null;
							const preparedForInsert = stripExistingClipboardDataMarkers(
								editor,
								contextualized,
								dataMarkers,
							);
							if (dataMarkers.length > 0 || !tryInsertInlineHtmlIntoSelectedListItem(editor, preparedForInsert)) {
								editor.data.insertHtml(preparedForInsert);
							}
							if (markerInsertionPosition)
								restoreClipboardDataMarkers(editor, markerInsertionPosition, dataMarkers);
						});
					}
					return;
				}

				event.preventDefault();
				this._assertPlainTextPasteWithinLimit(input.content);
				restoreOuterScrollAfterPaste(editor, () => this._insertPlainText(input.content));
			},
			{ priority: priorities.normal },
		);

		this.listenTo(editorView, 'copy', (_evt, ...args) => {
			this._serializeSelectionToClipboard(args[0] as ClipboardEvent, false);
		});

		this.listenTo(editorView, 'cut', (_evt, ...args) => {
			this._serializeSelectionToClipboard(args[0] as ClipboardEvent, true);
		});
	}

	private _insertPlainText(text: string): void {
		const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
		if (this._tryInsertPlainTextMediaEmbed(normalized)) return;
		if (normalized.includes('\n')) {
			if (this._tryInsertMultilinePlainTextIntoListItem(normalized)) return;
			if (plainTextLineCountExceeds(normalized, LARGE_PLAIN_TEXT_LINE_COUNT_FAST_PATH)) {
				if (this._tryInsertLargeMultilinePlainText(normalized)) return;
			}
			this.editor.data.insertHtml(plainTextLinesToHtml(normalized));
			return;
		}
		this.editor.model.change(writer => {
			insertTextAtSelection(writer, this.editor.model.selection, normalized, {});
		});
	}

	private _tryInsertMultilinePlainTextIntoListItem(text: string): boolean {
		const selection = this.editor.model.selection;
		const position = selection.getFirstPosition();
		const listItem = findModelAncestor(position, LIST_ITEM_MODEL_NAME);
		if (!listItem || !this.editor.model.schema.checkChild(listItem, PARAGRAPH_MODEL_NAME)) return false;

		const lines = text.split('\n');
		this.editor.model.change(writer => {
			const firstLine = lines[0] ?? '';
			if (firstLine) insertTextAtSelection(writer, selection, firstLine, {});

			const insertionPosition = this.editor.model.selection.getFirstPosition();
			const activeListItem = findModelAncestor(insertionPosition, LIST_ITEM_MODEL_NAME) ?? listItem;
			let paragraph = ensureListItemParagraphAtSelection(writer, activeListItem, insertionPosition);
			for (const line of lines.slice(1)) {
				const nextParagraph = writer.createElement(PARAGRAPH_MODEL_NAME);
				if (line) writer.appendText(line, nextParagraph);
				const paragraphIndex = activeListItem.getChildIndex(paragraph);
				writer.insert(
					nextParagraph,
					activeListItem,
					paragraphIndex === null ? activeListItem.childCount : paragraphIndex + 1,
				);
				paragraph = nextParagraph;
			}
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});
		this.editor.editing.forceRender();
		return true;
	}

	private _tryInsertLargeMultilinePlainText(text: string): boolean {
		const selection = this.editor.model.selection;
		if (!selection.isCollapsed) return false;
		const position = selection.getFirstPosition();
		if (!position || !(position.parent instanceof model.Element)) return false;
		if (position.parent.name !== PARAGRAPH_MODEL_NAME) return false;

		const parentContainer = position.parent.parent;
		if (!(parentContainer instanceof model.Element || parentContainer instanceof model.DocumentFragment)) return false;
		if (!this.editor.model.schema.checkChild(parentContainer, PARAGRAPH_MODEL_NAME)) return false;

		const lines = text.split('\n');
		this.editor.model.change(writer => {
			const firstLine = lines[0] ?? '';
			if (firstLine) insertTextAtSelection(writer, selection, firstLine, {});

			const anchorParagraph = position.parent as model.Element;
			const fragment = new model.DocumentFragment();
			let lastParagraph = anchorParagraph;
			for (let index = 1; index < lines.length; index++) {
				const paragraph = writer.createElement(PARAGRAPH_MODEL_NAME);
				const line = lines[index] ?? '';
				if (line) writer.appendText(line, paragraph);
				writer.append(paragraph, fragment);
				lastParagraph = paragraph;
			}
			if (!fragment.isEmpty) {
				const anchorIndex = parentContainer.getChildIndex(anchorParagraph);
				writer.insert(fragment, parentContainer, anchorIndex === null ? parentContainer.childCount : anchorIndex + 1);
			}
			writer.setSelection(writer.createPositionAt(lastParagraph, 'end'));
		});
		return true;
	}

	private _tryInsertPlainTextMediaEmbed(text: string): boolean {
		const url = text.trim();
		if (!url || /\s/.test(url)) return false;
		const command = this.editor.commands.get(MEDIA_EMBED_COMMAND_NAME) as
			| { isAutoEmbedAllowed?: (url: string) => boolean }
			| undefined;
		if (!command) return false;
		if (command.isAutoEmbedAllowed && !command.isAutoEmbedAllowed(url)) return false;
		const result = this.editor.execute(MEDIA_EMBED_COMMAND_NAME, { url });
		return result === true;
	}

	private _assertPlainTextPasteWithinLimit(text: string): void {
		const config = this.editor.config.get('clipboard') as { maxPlainTextBytes?: unknown } | undefined;
		const maxPlainTextBytes = config?.maxPlainTextBytes;
		const maxBytes =
			Number.isSafeInteger(maxPlainTextBytes) && (maxPlainTextBytes as number) > 0
				? (maxPlainTextBytes as number)
				: dataprocessor.DEFAULT_DATA_INPUT_LIMITS.maxInputBytes;
		dataprocessor.assertStringSizeWithinLimit(text, maxBytes, {
			kind: 'clipboard-plain-text',
			errorId: 'clipboard:plain-text-too-large',
		});
	}

	private _serializeSelectionToClipboard(event: ClipboardEvent, removeSelection: boolean): void {
		const editor = this.editor;
		const selection = editor.model.selection;
		const selectedTableCellGroups = collectSelectedTableCellGroups(editor.model.getRoot('main'));
		const hasSelectedTableCells = selectedTableCellGroups.length > 0;
		if (selection.isCollapsed && !hasSelectedTableCells) return;

		const text = hasSelectedTableCells
			? serializeSelectedTableCellGroupsToPlainText(selectedTableCellGroups)
			: this._serializeSelectedRangesToPlainText();

		let html = '';
		try {
			html = hasSelectedTableCells
				? this._serializeSelectedTableCellGroupsToHtml(selectedTableCellGroups, removeSelection)
				: this._serializeSelectedRangesToHtml(removeSelection);
		} catch {
			// HTML serialization failed — text/plain may still be available.
		}

		if (!text && !html) return;

		event.preventDefault();
		event.clipboardData?.setData('text/plain', text);

		// Serialize only the selected ranges to HTML through the data pipeline.
		// This preserves formatting, structure, and inline styles that
		// text/plain alone would lose — without exporting the full document.
		if (html) {
			event.clipboardData?.setData('text/html', preserveConsecutiveSpacesInClipboardHtml(html));
		}

		if (removeSelection && hasSelectedTableCells) return;
		if (removeSelection && !editor.isReadOnly) {
			const collapseTo = selection.getFirstPosition();
			editor.model.change(writer => {
				for (const range of [...selection.getRanges()]) {
					writer.remove(range);
				}
				if (collapseTo) writer.setSelection(collapseTo);
			});
		}
	}

	/**
	 * Extract the selected model content, downcast it through the data pipeline,
	 * and serialize to HTML. Handles multi-range selections, inline formatting
	 * preservation, and block element wrapping.
	 */
	private _serializeSelectedRangesToHtml(preserveTransientUploadState = false): string {
		const editor = this.editor;
		const selection = editor.model.selection;

		// Collect cloned model elements from each selected range.
		const clonedBlocks: model.Node[] = [];
		const clonedMarkers: ClonedDataMarker[] = [];
		for (const range of selection.getRanges()) {
			this._extractRangeContent(range, clonedBlocks, clonedMarkers);
		}

		if (clonedBlocks.length === 0) return '';

		return this._serializeModelNodesToHtml(clonedBlocks, clonedMarkers, preserveTransientUploadState);
	}

	private _serializeSelectedTableCellGroupsToHtml(
		groups: readonly SelectedTableCellGroup[],
		preserveTransientUploadState = false,
	): string {
		const clonedTables = groups.map(cloneSelectedTableCellGroup);
		if (clonedTables.length === 0) return '';
		return this._serializeModelNodesToHtml(clonedTables, [], preserveTransientUploadState);
	}

	private _serializeModelNodesToHtml(
		nodes: readonly model.Node[],
		clonedMarkers: readonly ClonedDataMarker[] = [],
		preserveTransientUploadState = false,
	): string {
		const editor = this.editor;
		// Build a detached model DocumentFragment containing the cloned content.
		const fragment = new model.DocumentFragment(nodes);

		// Downcast the model fragment to a view fragment using the data pipeline.
		// This mirrors what DataController.get() does but operates on a fragment
		// instead of the full document root.
		const viewDoc = new view.ViewDocument();
		const viewRoot = viewDoc.createRoot('main');
		const exportMapper = new conversion.Mapper();
		const dataDowncast = editor.conversion.dataDowncast;
		const downcastApi = this._createDowncastApi(viewDoc, exportMapper, dataDowncast);

		viewDoc.change(() => {
			const dcWriter = downcastApi.writer;
			for (const child of fragment.getChildren()) {
				const viewNode = downcastApi.convertItem(child);
				if (viewNode) {
					dcWriter.append(viewRoot, viewNode);
					if (child instanceof model.Text && viewNode instanceof view.ViewText) {
						dataDowncast.applyTextAttributes(child, viewNode, downcastApi);
					}
				}
			}
			for (const marker of clonedMarkers) {
				dataDowncast.fire(
					'addMarker',
					{ markerName: marker.name, range: marker.range, affectsData: true },
					downcastApi,
				);
			}
		});

		// Collect view children into a ViewDocumentFragment for serialization.
		// Use DowncastWriter to move children from viewRoot to the fragment.
		const viewFragment = new view.ViewDocumentFragment();
		viewDoc.change(() => {
			const dcWriter = downcastApi.writer;
			while (viewRoot.childCount > 0) {
				const child = viewRoot.getChild(0)!;
				dcWriter.remove(child);
				dcWriter.append(viewFragment, child);
			}
		});

		const html = editor.data.toData(viewFragment);
		return preserveTransientUploadState ? injectClipboardUploadMetadata(html, nodes) : html;
	}

	private _serializeSelectedRangesToPlainText(): string {
		const selection = this.editor.model.selection;
		const lines: string[] = [];
		let activeBlock: model.Element | null = null;
		let activeText = '';

		const flush = () => {
			if (!activeBlock) return;
			lines.push(activeText);
			activeBlock = null;
			activeText = '';
		};
		const appendToBlock = (block: model.Element | null, text: string) => {
			if (!block) return;
			if (block !== activeBlock) {
				flush();
				activeBlock = block;
			}
			activeText += text;
		};

		for (const range of selection.getRanges()) {
			for (const step of range.getWalker()) {
				if (
					step.type === 'elementStart' &&
					step.item instanceof model.Element &&
					this.editor.model.schema.isInlineObject(step.item) &&
					isWholeElementSelected(range, step.item)
				) {
					appendToBlock(this._findPlainTextBlock(step.item.parent), readInlineObjectPlainText(step.item));
					continue;
				}
				if (step.type === 'text') {
					appendToBlock(this._findPlainTextBlock(step.item.parent), step.item.data);
				}
			}
			flush();
		}

		return lines.join('\n');
	}

	private _findPlainTextBlock(parent: model.Element | model.DocumentFragment | null): model.Element | null {
		let current: model.Element | model.DocumentFragment | null = parent;
		while (current) {
			if (current instanceof model.Element && this.editor.model.schema.isBlock(current.name)) return current;
			current = current.parent ?? null;
		}
		return null;
	}

	/**
	 * Clone content from a model range and append it to the output array,
	 * preserving the block-level ancestor wrapping for each piece of content.
	 *
	 * For a range that spans within a single block element (e.g. a paragraph),
	 * the block is cloned as a wrapper with only the selected inline content
	 * inside it. For cross-block ranges, each touched block is cloned with
	 * its relevant content.
	 */
	private _extractRangeContent(range: model.Range, output: model.Node[], markerOutput: ClonedDataMarker[]): void {
		// Collect content by walking the range. Group text content by their
		// immediate block-level parent to preserve structure.
		const blockContentMap = new Map<model.Element, BlockContentPart[]>();
		const orderedEntries: Array<
			| { readonly kind: 'selectedObject'; readonly original: model.Element; readonly clone: model.Element }
			| { readonly kind: 'textBlock'; readonly parent: model.Element }
		> = [];
		const seenSelectedObjects = new Set<model.Element>();
		const seenTextParents = new Set<model.Element>();

		for (const step of range.getWalker()) {
			if (
				step.type === 'elementStart' &&
				step.item instanceof model.Element &&
				this.editor.model.schema.isInlineObject(step.item) &&
				isWholeElementSelected(range, step.item) &&
				step.item.parent instanceof model.Element &&
				this.editor.model.schema.isBlock(step.item.parent.name)
			) {
				const parent = step.item.parent;
				const originalStart = step.item.startOffset ?? 0;
				ensureBlockContentEntry(blockContentMap, seenTextParents, orderedEntries, parent).push({
					kind: 'inlineObject',
					clone: cloneModelElement(step.item),
					originalStart,
					originalEnd: originalStart + step.item.offsetSize,
				});
				continue;
			}

			if (
				step.type === 'elementStart' &&
				this.editor.model.schema.isObject(step.item) &&
				isWholeElementSelected(range, step.item) &&
				!seenSelectedObjects.has(step.item)
			) {
				seenSelectedObjects.add(step.item);
				orderedEntries.push({ kind: 'selectedObject', original: step.item, clone: cloneModelElement(step.item) });
				continue;
			}

			if (step.type === 'text') {
				const textProxy = step.item;
				const parent = textProxy.parent;
				if (!(parent instanceof model.Element)) continue;
				if (isInsideSelectedObject(parent, seenSelectedObjects)) continue;
				const originalStart = (textProxy.textNode.startOffset ?? 0) + textProxy.offsetInText;

				ensureBlockContentEntry(blockContentMap, seenTextParents, orderedEntries, parent).push({
					kind: 'text',
					data: textProxy.data,
					attrs: textProxy.getAttributes(),
					originalStart,
					originalEnd: originalStart + textProxy.data.length,
				});
			}
		}

		// Build cloned blocks from the collected content.
		// For each block parent that contains selected text, create a clone
		// of that block element (preserving its name and attributes) and
		// insert only the selected text runs.
		const records: BlockCloneRecord[] = [];
		const selectedObjectRecords: SelectedObjectCloneRecord[] = [];
		for (const entry of orderedEntries) {
			if (entry.kind === 'selectedObject') {
				output.push(entry.clone);
				selectedObjectRecords.push({ original: entry.original, clone: entry.clone });
				continue;
			}

			const parentElement = entry.parent;
			const contentParts = blockContentMap.get(parentElement);
			if (!contentParts || contentParts.length === 0) continue;

			// Create text nodes for the selected runs.
			let cloneOffset = 0;
			const clonedRuns: ClonedTextRun[] = [];
			const children = contentParts.map(part => {
				const child = part.kind === 'text' ? new model.Text(part.data, part.attrs) : part.clone;
				clonedRuns.push({
					originalStart: part.originalStart,
					originalEnd: part.originalEnd,
					cloneStart: cloneOffset,
					cloneEnd: cloneOffset + child.offsetSize,
				});
				cloneOffset += child.offsetSize;
				return child;
			});

			// Clone the immediate block parent with the selected text children.
			const clonedBlock = new model.Element(parentElement.name, parentElement.getAttributes(), children);

			output.push(clonedBlock);
			records.push({ original: parentElement, clone: clonedBlock, runs: clonedRuns });
		}
		this._collectClonedDataMarkers(records, selectedObjectRecords, markerOutput);
	}

	private _collectClonedDataMarkers(
		records: readonly BlockCloneRecord[],
		selectedObjectRecords: readonly SelectedObjectCloneRecord[],
		output: ClonedDataMarker[],
	): void {
		if (records.length === 0 && selectedObjectRecords.length === 0) return;
		for (const marker of this.editor.model.markers.getAll()) {
			if (!marker.affectsData) continue;
			const markerRange = marker.getRange();
			for (const record of records) {
				if (markerRange.start.parent !== record.original || markerRange.end.parent !== record.original)
					continue;
				const startOffset = mapOriginalOffsetToClone(record, markerRange.start.offset, 'start');
				const endOffset = mapOriginalOffsetToClone(record, markerRange.end.offset, 'end');
				if (startOffset === null || endOffset === null || endOffset < startOffset) continue;
				output.push({
					name: marker.name,
					range: new model.Range(
						model.Position.fromParentAndOffset(record.clone, startOffset),
						model.Position.fromParentAndOffset(record.clone, endOffset),
					),
				});
			}
			for (const record of selectedObjectRecords) {
				const start = mapPositionIntoClonedSubtree(markerRange.start, record.original, record.clone);
				const end = mapPositionIntoClonedSubtree(markerRange.end, record.original, record.clone);
				if (!start || !end || end.isBefore(start)) continue;
				output.push({ name: marker.name, range: new model.Range(start, end) });
			}
		}
	}

	/**
	 * Create a downcast conversion API for serializing model content through
	 * the data pipeline, mirroring the pattern used by DataController.get().
	 */
	private _createDowncastApi(
		viewDoc: view.ViewDocument,
		mapper: conversion.Mapper,
		dispatcher: conversion.DowncastDispatcher,
	): conversion.DowncastConversionApi {
		const writer = new view.DowncastWriter(viewDoc);

		const api: conversion.DowncastConversionApi = {
			consumable: new conversion.ModelConsumable(),
			writer,
			mapper,
			convertItem(item) {
				if (item instanceof model.Text) {
					const bound = api.mapper.toViewText(item);
					if (bound) return bound;
					if (!api.consumable.consume(item, 'name')) return null;
					const viewText = writer.createText(item.data);
					api.mapper.bindText(item, viewText);
					return viewText;
				}
				return dispatcher.convertNode(item, api);
			},
			applyElementAttributes(modelElement, viewElement) {
				dispatcher.applyElementAttributes(modelElement, viewElement, api);
			},
			convertChildren(modelElement, viewElement) {
				for (const child of modelElement.getChildren()) {
					const viewChild = api.convertItem(child);
					if (viewChild && !viewChild.parent) {
						writer.append(viewElement, viewChild);
						// Apply text attributes (inline wrappers like bold, italic)
						// after appending so the text node has a parent.
						if (child instanceof model.Text && viewChild instanceof view.ViewText) {
							dispatcher.applyTextAttributes(child, viewChild, api);
						}
					}
				}
			},
		};
		return api;
	}
}

function isWholeElementSelected(range: model.Range, element: model.Element): boolean {
	if (!element.parent) return false;
	return range.containsRange(model.Range.createOn(element));
}

function ensureBlockContentEntry(
	blockContentMap: Map<model.Element, BlockContentPart[]>,
	seenTextParents: Set<model.Element>,
	orderedEntries: Array<
		| { readonly kind: 'selectedObject'; readonly original: model.Element; readonly clone: model.Element }
		| { readonly kind: 'textBlock'; readonly parent: model.Element }
	>,
	parent: model.Element,
): BlockContentPart[] {
	if (!blockContentMap.has(parent)) {
		blockContentMap.set(parent, []);
	}
	if (!seenTextParents.has(parent)) {
		seenTextParents.add(parent);
		orderedEntries.push({ kind: 'textBlock', parent });
	}
	return blockContentMap.get(parent)!;
}

function collectSelectedTableCellGroups(root: model.Element | model.DocumentFragment | null): SelectedTableCellGroup[] {
	const groups: SelectedTableCellGroup[] = [];
	if (!root) return groups;
	collectSelectedTableCellGroupsFrom(root, groups);
	return groups;
}

function collectSelectedTableCellGroupsFrom(
	parent: model.Element | model.DocumentFragment,
	output: SelectedTableCellGroup[],
): void {
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		if (child.name === TABLE_MODEL_NAME) {
			const rows = collectSelectedTableCellRows(child);
			if (rows.length > 0) output.push({ table: child, rows });
		}
		collectSelectedTableCellGroupsFrom(child, output);
	}
}

function collectSelectedTableCellRows(table: model.Element): SelectedTableCellRowGroup[] {
	const rows: SelectedTableCellRowGroup[] = [];
	for (const row of table.getChildren()) {
		if (!(row instanceof model.Element) || row.name !== TABLE_ROW_MODEL_NAME) continue;
		const cells = [...row.getChildren()].filter(
			(cell): cell is model.Element =>
				cell instanceof model.Element &&
				cell.name === TABLE_CELL_MODEL_NAME &&
				cell.getAttribute(TABLE_CELL_SELECTED_ATTRIBUTE) === true,
		);
		if (cells.length > 0) rows.push({ row, cells });
	}
	return rows;
}

function serializeSelectedTableCellGroupsToPlainText(groups: readonly SelectedTableCellGroup[]): string {
	return groups
		.map(group => group.rows.map(row => row.cells.map(readTableCellPlainText).join('\t')).join('\n'))
		.filter(Boolean)
		.join('\n');
}

function readTableCellPlainText(cell: model.Element): string {
	const parts: string[] = [];
	for (const child of cell.getChildren()) {
		const text = readModelNodePlainText(child);
		if (!text && !(child instanceof model.Element && child.name === PARAGRAPH_MODEL_NAME)) continue;
		parts.push(text);
	}
	return parts.join('\n');
}

function readModelNodePlainText(node: model.Node): string {
	if (node instanceof model.Text) return node.data;
	if (node instanceof model.Element) {
		if (node.name === 'hardBreak') return '\n';
		return [...node.getChildren()].map(readModelNodePlainText).join('');
	}
	return '';
}

function cloneSelectedTableCellGroup(group: SelectedTableCellGroup): model.Element {
	const rows = group.rows.map(row => cloneSelectedTableCellRowGroup(row));
	return new model.Element(group.table.name, group.table.getAttributes(), rows);
}

function cloneSelectedTableCellRowGroup(group: SelectedTableCellRowGroup): model.Element {
	const cells = group.cells.map(cell => cloneModelElementForClipboard(cell));
	return new model.Element(group.row.name, group.row.getAttributes(), cells);
}

function tryReplaceSelectedTableCellsWithPastedTable(editor: Editor, html: string): boolean {
	const selectedGroups = collectSelectedTableCellGroups(editor.model.getRoot('main'));
	if (selectedGroups.length !== 1) return false;

	const pastedRows = readSinglePastedTableRows(html);
	if (!pastedRows) return false;

	const selectedRows = selectedGroups[0]!.rows;
	if (selectedRows.length !== pastedRows.length) return false;
	if (selectedRows.some((row, index) => row.cells.length !== pastedRows[index]!.length)) return false;

	let lastReplacedCell: model.Element | null = null;
	editor.model.change(writer => {
		for (let rowIndex = 0; rowIndex < selectedRows.length; rowIndex++) {
			const selectedRow = selectedRows[rowIndex]!;
			const pastedRow = pastedRows[rowIndex]!;
			for (let cellIndex = 0; cellIndex < selectedRow.cells.length; cellIndex++) {
				const targetCell = selectedRow.cells[cellIndex]!;
				const sourceCell = pastedRow[cellIndex]!;
				if (targetCell.childCount > 0) {
					writer.remove(model.Range.createIn(targetCell));
				}
				writer.removeAttribute(TABLE_CELL_SELECTED_ATTRIBUTE, targetCell);

				const modelFragment = upcastPastedTableCellContent(editor, writer, sourceCell.innerHTML);
				if (modelFragment.childCount > 0) {
					writer.insert(modelFragment, targetCell, 'end');
				}
				if (targetCell.childCount === 0 && editor.model.schema.checkChild(targetCell, PARAGRAPH_MODEL_NAME)) {
					writer.insertElement(PARAGRAPH_MODEL_NAME, {}, targetCell, 0);
				}
				lastReplacedCell = targetCell;
			}
		}

		if (lastReplacedCell) {
			const lastChild = lastReplacedCell.getChild(lastReplacedCell.childCount - 1);
			if (lastChild instanceof model.Element) writer.setSelection(writer.createPositionAt(lastChild, 'end'));
			else writer.setSelection(writer.createPositionAt(lastReplacedCell, 'end'));
		}
	});

	return true;
}

function tryInsertPastedTableRow(editor: Editor, html: string): boolean {
	// A copied table object pasted inside a cell must remain a nested table.
	// Row insertion is only valid for the table-cell selection mode, which leaves
	// the selected-cell markers on the model until the paste is handled.
	if (collectSelectedTableCellGroups(editor.model.getRoot('main')).length === 0) return false;
	const position = editor.model.selection.getFirstPosition();
	const targetRow = findModelAncestor(position, TABLE_ROW_MODEL_NAME);
	const table = targetRow?.parent;
	if (!targetRow || !(table instanceof model.Element) || table.name !== TABLE_MODEL_NAME) return false;
	if (typeof DOMParser === 'undefined') return false;

	const document = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const tables = [...document.body.querySelectorAll('table')];
	if (tables.length !== 1) return false;
	const rows = [...tables[0]!.rows];
	if (rows.length !== 1 || rows[0]!.cells.length === 0) return false;

	let insertedRow: model.Element | null = null;
	editor.model.change(writer => {
		const row = writer.createElement(TABLE_ROW_MODEL_NAME);
		for (const sourceCell of [...rows[0]!.cells]) {
			const cell = writer.createElement(TABLE_CELL_MODEL_NAME);
			const content = upcastPastedTableCellContent(editor, writer, sourceCell.innerHTML);
			if (content.childCount > 0) writer.insert(content, cell, 'end');
			if (cell.childCount === 0 && editor.model.schema.checkChild(cell, PARAGRAPH_MODEL_NAME)) {
				writer.insertElement(PARAGRAPH_MODEL_NAME, {}, cell, 0);
			}
			writer.append(cell, row);
		}

		const rowIndex = table.getChildIndex(targetRow);
		if (rowIndex === null) return;
		writer.insert(row, table, rowIndex + 1);
		insertedRow = row;
		const firstCell = row.getChild(0);
		if (firstCell instanceof model.Element) writer.setSelection(writer.createPositionAt(firstCell, 0));
	});

	return insertedRow !== null;
}

function stripEmptyParagraphsAroundTables(html: string): string {
	if (typeof DOMParser === 'undefined') return html;
	const document = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	for (const table of [...document.body.querySelectorAll('table')]) {
		let previous = table.previousElementSibling;
		while (previous && isEmptyPastedParagraph(previous)) {
			const remove = previous;
			previous = previous.previousElementSibling;
			remove.remove();
		}

		let next = table.nextElementSibling;
		while (next && isEmptyPastedParagraph(next)) {
			const remove = next;
			next = next.nextElementSibling;
			remove.remove();
		}
	}
	return document.body.innerHTML;
}

function isEmptyPastedParagraph(element: Element): boolean {
	return element.tagName.toLowerCase() === 'p' && element.children.length === 0 && element.textContent?.trim() === '';
}

function readSinglePastedTableRows(html: string): HTMLTableCellElement[][] | null {
	if (typeof DOMParser === 'undefined') return null;
	const document = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const tables = [...document.body.querySelectorAll('table')];
	if (tables.length !== 1) return null;

	const rows = [...tables[0]!.rows].map(row => [...row.cells]);
	if (rows.length === 0 || rows.some(row => row.length === 0)) return null;
	return rows;
}

function upcastPastedTableCellContent(editor: Editor, writer: model.Writer, html: string): model.DocumentFragment {
	const modelFragment = new model.DocumentFragment();
	const cellHtml = normalizePastedTableCellHtml(html);
	if (!cellHtml) return modelFragment;

	const viewFragment = editor.data.toView(cellHtml);
	if (viewFragment.childCount === 0) return modelFragment;

	editor.conversion.upcast.convert(viewFragment, writer, modelFragment);
	return modelFragment;
}

function normalizePastedTableCellHtml(html: string): string {
	const trimmed = html.trim();
	if (!trimmed) return '<p></p>';
	if (containsBlockLevelHtml(trimmed)) return trimmed;
	return `<p>${trimmed}</p>`;
}

function containsBlockLevelHtml(html: string): boolean {
	return /<\/?(?:address|article|aside|blockquote|caption|details|div|dl|figure|figcaption|footer|h[1-6]|header|hr|li|main|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul)(?:\s|>|\/)/i.test(
		html,
	);
}

function cloneModelNodeForClipboard(node: model.Node): model.Node {
	if (node instanceof model.Text) return new model.Text(node.data, node.getAttributes());
	if (node instanceof model.Element) return cloneModelElementForClipboard(node);
	return node;
}

function cloneModelElementForClipboard(element: model.Element): model.Element {
	const attributes = [...element.getAttributes()].filter(([key]) => key !== TABLE_CELL_SELECTED_ATTRIBUTE);
	const children = [...element.getChildren()].map(child => cloneModelNodeForClipboard(child));
	return new model.Element(element.name, attributes, children);
}

function isInsideSelectedObject(element: model.Element, selectedObjects: ReadonlySet<model.Element>): boolean {
	let current: model.Element | model.DocumentFragment | null = element;
	while (current) {
		if (current instanceof model.Element && selectedObjects.has(current)) return true;
		current = current.parent ?? null;
	}
	return false;
}

function cloneModelNode(node: model.Node): model.Node {
	if (node instanceof model.Text) {
		return new model.Text(node.data, node.getAttributes());
	}
	if (node instanceof model.Element) {
		return cloneModelElement(node);
	}
	return node;
}

function cloneModelElement(element: model.Element): model.Element {
	const children = [...element.getChildren()].map(child => cloneModelNode(child));
	return new model.Element(element.name, element.getAttributes(), children);
}

function readInlineObjectPlainText(element: model.Element): string {
	if (element.name === 'hardBreak') return '\n';
	for (const key of INLINE_OBJECT_PLAIN_TEXT_ATTRIBUTES) {
		const value = element.getAttribute(key);
		if (typeof value === 'string' && value.trim()) return value;
		if (typeof value === 'number' && Number.isFinite(value)) return String(value);
	}
	return '';
}

function mapPositionIntoClonedSubtree(
	position: model.Position,
	originalRoot: model.Element,
	clonedRoot: model.Element,
): model.Position | null {
	if (position.parent === originalRoot) return model.Position.fromParentAndOffset(clonedRoot, position.offset);
	const ancestorIndexes: number[] = [];
	let current: model.Element | model.DocumentFragment | null = position.parent;
	while (current && current !== originalRoot) {
		if (!(current instanceof model.Element)) return null;
		const index = current.index;
		if (index === null) return null;
		ancestorIndexes.unshift(index);
		current = current.parent ?? null;
	}
	if (current !== originalRoot) return null;
	let cloneParent: model.Element = clonedRoot;
	for (const index of ancestorIndexes) {
		const child = cloneParent.getChild(index);
		if (!(child instanceof model.Element)) return null;
		cloneParent = child;
	}
	return model.Position.fromParentAndOffset(cloneParent, position.offset);
}

function readClipboardPlainText(event: ClipboardEvent): string {
	const text = event.clipboardData?.getData('text/plain') ?? '';
	if (text) return text;
	const uriList = event.clipboardData?.getData('text/uri-list') ?? '';
	if (!uriList) return '';
	return uriList
		.replace(/\r\n/g, '\n')
		.replace(/\r/g, '\n')
		.split('\n')
		.map(line => line.trim())
		.filter(line => line && !line.startsWith('#'))
		.join('\n');
}

function shouldPreferPlainTextPayload(html: string, text: string): boolean {
	const plainText = text.trim();
	if (!plainText) return false;
	if (!/<\/?[a-z][a-z0-9:-]*(?:[\s>/]|$)|<!|<\?/i.test(html)) return true;
	return isAddressBarUrlPayload(html, plainText);
}

function shouldForcePlainTextPaste(editor: Editor): boolean {
	for (const key of ['pasteAsText', 'paste_as_text'] as const) {
		const configured = editor.config.get(key);
		if (typeof configured === 'boolean') return configured;
	}
	const clipboard = editor.config.get('clipboard') as { readonly pasteAsText?: unknown } | undefined;
	return clipboard?.pasteAsText === true;
}

function applyConfiguredCharacterFilter(
	editor: Editor,
	content: string,
	method: 'html' | 'text',
): string {
	const config = editor.config.get('clipboard.characterFilter') as
		| ClipboardCharacterFilterConfig
		| undefined;
	return applyClipboardCharacterFilter(content, method, config);
}

/**
 * Applies a Unicode-aware policy to clipboard text without rewriting HTML
 * element names or attribute values.
 */
export function applyClipboardCharacterFilter(
	content: string,
	method: 'html' | 'text',
	config: ClipboardCharacterFilterConfig | undefined,
): string {
	if (!config) return content;
	const options = config === true ? {} : config;
	const appliesTo = options.applyTo ?? 'both';
	if (appliesTo !== 'both' && appliesTo !== method) return content;
	const context: ClipboardCharacterFilterContext = { method };

	if (method === 'text') return filterClipboardText(content, options, context);
	if (typeof document === 'undefined') {
		throw new EditorCloneError('clipboard:character-filter-dom-unavailable');
	}

	const template = document.createElement('template');
	template.innerHTML = content;
	const ownerDocument = template.content.ownerDocument;
	const walker = ownerDocument.createTreeWalker(template.content, 4);
	const textNodes: Text[] = [];
	let current = walker.nextNode();
	while (current) {
		if (current.nodeType === 3) textNodes.push(current as Text);
		current = walker.nextNode();
	}

	const excludedSelectors = options.excludeHtmlSelectors ?? ['code', 'pre'];
	for (const textNode of textNodes) {
		const parent = textNode.parentElement;
		if (parent && matchesAnySelector(parent, excludedSelectors)) continue;
		textNode.data = filterClipboardText(textNode.data, options, context);
	}
	return template.innerHTML;
}

function filterClipboardText(
	content: string,
	options: ClipboardCharacterFilterOptions,
	context: ClipboardCharacterFilterContext,
): string {
	const normalization = options.normalization ?? 'NFKC';
	if (!['none', 'NFC', 'NFD', 'NFKC', 'NFKD'].includes(normalization)) {
		throw new EditorCloneError('clipboard:character-filter-invalid-normalization', {
			normalization,
		});
	}
	let value = normalization === 'none' ? content : content.normalize(normalization);
	const ranges = (options.blockedRanges ?? []).map(normalizeCodePointRange);
	const replacement = options.replacement ?? '';

	if (ranges.length > 0 || options.allow) {
		value = [...value]
			.map(character => {
				const codePoint = character.codePointAt(0)!;
				const blocked =
					ranges.some(([start, end]) => codePoint >= start && codePoint <= end) ||
					(options.allow ? !options.allow(character, codePoint) : false);
				return blocked ? replacement : character;
			})
			.join('');
	}

	if (options.transform) {
		const transformed = options.transform(value, context);
		if (typeof transformed !== 'string') {
			throw new EditorCloneError('clipboard:character-filter-transform-invalid-result');
		}
		value = transformed;
	}
	return value;
}

function normalizeCodePointRange(range: ClipboardCodePointRange): readonly [number, number] {
	let start: unknown;
	let end: unknown;
	if (Array.isArray(range)) {
		[start, end] = range;
	} else {
		const objectRange = range as
			| { readonly start: number; readonly end: number }
			| { readonly from: number; readonly to: number };
		if ('start' in objectRange) {
			start = objectRange.start;
			end = objectRange.end;
		} else {
			start = objectRange.from;
			end = objectRange.to;
		}
	}
	if (
		typeof start !== 'number' ||
		typeof end !== 'number' ||
		!Number.isSafeInteger(start) ||
		!Number.isSafeInteger(end) ||
		start < 0 ||
		end < start ||
		end > 0x10ffff
	) {
		throw new EditorCloneError('clipboard:character-filter-invalid-range', { range });
	}
	return [start, end];
}

function matchesAnySelector(element: Element, selectors: ReadonlyArray<string>): boolean {
	for (const selector of selectors) {
		try {
			if (selector.trim() && element.closest(selector)) return true;
		} catch {
			throw new EditorCloneError('clipboard:character-filter-invalid-selector', {
				selector,
			});
		}
	}
	return false;
}

function htmlToPlainText(html: string): string {
	if (typeof DOMParser === 'undefined') {
		throw new EditorCloneError('clipboard:paste-as-text-dom-unavailable');
	}
	const document = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	for (const hidden of [...document.body.querySelectorAll('script, style, template')]) hidden.remove();
	for (const breakElement of [...document.body.querySelectorAll('br')]) {
		breakElement.replaceWith(document.createTextNode('\n'));
	}
	for (const block of [...document.body.querySelectorAll('p, div, li, tr, h1, h2, h3, h4, h5, h6')]) {
		block.append(document.createTextNode('\n'));
	}
	return (document.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '');
}

function isAddressBarUrlPayload(html: string, plainText: string): boolean {
	if (!isHttpUrlLike(plainText)) return false;
	if (typeof DOMParser === 'undefined') return false;

	let body: HTMLElement | null = null;
	try {
		body = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body;
	} catch {
		return false;
	}
	if (!body) return false;

	const anchors = [...body.querySelectorAll<HTMLAnchorElement>('a[href]')];
	if (anchors.length !== 1) return false;
	const anchor = anchors[0]!;
	if (!sameHttpUrl(anchor.getAttribute('href') ?? anchor.href, plainText)) return false;

	const clone = body.cloneNode(true) as HTMLElement;
	for (const meta of [...clone.querySelectorAll('meta, style, script')]) meta.remove();
	const visibleText = (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
	const anchorText = (anchor.textContent ?? '').replace(/\s+/g, ' ').trim();
	return visibleText === anchorText;
}

function isHttpUrlLike(value: string): boolean {
	try {
		const url = new URL(value);
		return url.protocol === 'http:' || url.protocol === 'https:';
	} catch {
		return false;
	}
}

function sameHttpUrl(left: string, right: string): boolean {
	try {
		const leftUrl = new URL(left, right);
		const rightUrl = new URL(right);
		return (
			(leftUrl.protocol === 'http:' || leftUrl.protocol === 'https:') &&
			leftUrl.protocol === rightUrl.protocol &&
			leftUrl.hostname === rightUrl.hostname &&
			trimUrlPathname(leftUrl.pathname) === trimUrlPathname(rightUrl.pathname) &&
			leftUrl.search === rightUrl.search &&
			leftUrl.hash === rightUrl.hash
		);
	} catch {
		return left === right;
	}
}

function trimUrlPathname(pathname: string): string {
	return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

function createClipboardInputData(
	method: 'html' | 'text',
	content: string,
	domEvent: ClipboardEvent,
): ClipboardInputData {
	let defaultPrevented = false;
	let currentContent = content;
	const dataTransfer: ClipboardDataTransfer = {
		getData(format) {
			if (format === 'text/html' && method === 'html') return currentContent;
			if (format === 'text/plain' && method === 'text') return currentContent;
			return domEvent.clipboardData?.getData(format) ?? '';
		},
		setData(format, data) {
			if ((format === 'text/html' && method === 'html') || (format === 'text/plain' && method === 'text')) {
				currentContent = data;
			}
		},
	};
	return {
		method,
		get content() {
			return currentContent;
		},
		set content(value: string) {
			currentContent = value;
		},
		dataTransfer,
		domEvent,
		get isDefaultPrevented() {
			return defaultPrevented;
		},
		preventDefault() {
			defaultPrevented = true;
		},
	};
}

function restoreOuterScrollAfterPaste(editor: import('@editor-clone/core').Editor, action: () => void): void {
	const root = editor.editing.view.getDomRoot('main');
	const restore = captureOuterScrollRestore(root);
	const token = `paste-${Date.now()}-${Math.random().toString(36).slice(2)}`;
	const previousSuppression = root?.getAttribute(PRESERVE_OUTER_SCROLL_ATTRIBUTE) ?? null;
	if (root) root.setAttribute(PRESERVE_OUTER_SCROLL_ATTRIBUTE, token);
	action();
	const cleanup = (): void => {
		restore?.();
		if (!root || root.getAttribute(PRESERVE_OUTER_SCROLL_ATTRIBUTE) !== token) return;
		if (previousSuppression === null) root.removeAttribute(PRESERVE_OUTER_SCROLL_ATTRIBUTE);
		else root.setAttribute(PRESERVE_OUTER_SCROLL_ATTRIBUTE, previousSuppression);
	};
	restore?.();
	if (typeof queueMicrotask === 'function') queueMicrotask(() => restore?.());
	const view = root?.ownerDocument.defaultView ?? globalThis.window;
	view?.requestAnimationFrame?.(() => {
		restore?.();
		view.requestAnimationFrame(cleanup);
	});
	view?.setTimeout?.(cleanup, 80);
}

function captureOuterScrollRestore(root: HTMLElement | null): (() => void) | null {
	if (!root) return null;
	const records: Array<{ element: Element; left: number; top: number }> = [];
	for (let element = root.parentElement; element; element = element.parentElement) {
		if (element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth) {
			records.push({ element, left: element.scrollLeft, top: element.scrollTop });
		}
	}
	const win = root.ownerDocument.defaultView;
	const windowScroll = win ? { x: win.scrollX, y: win.scrollY } : null;
	if (records.length === 0 && !windowScroll) return null;
	return () => {
		for (const record of records) {
			record.element.scrollLeft = record.left;
			record.element.scrollTop = record.top;
		}
		if (win && windowScroll) win.scrollTo(windowScroll.x, windowScroll.y);
	};
}

function plainTextLinesToHtml(text: string): string {
	return text
		.split('\n')
		.map(line => `<p>${escapePlainTextForHtml(line)}</p>`)
		.join('');
}

function plainTextLineCountExceeds(text: string, threshold: number): boolean {
	let count = 1;
	for (let index = 0; index < text.length; index++) {
		if (text.charCodeAt(index) !== 10) continue;
		count++;
		if (count > threshold) return true;
	}
	return false;
}

function escapePlainTextForHtml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function findModelAncestor(position: model.Position | null, name: string): model.Element | null {
	let current: model.Node | model.DocumentFragment | null | undefined = position?.parent;
	while (current) {
		if (current instanceof model.Element && current.name === name) return current;
		current = current.parent ?? null;
	}
	return null;
}

function ensureListItemParagraphAtSelection(
	writer: model.Writer,
	listItem: model.Element,
	position: model.Position | null,
): model.Element {
	const parent = position?.parent;
	if (parent instanceof model.Element && parent.name === PARAGRAPH_MODEL_NAME && parent.parent === listItem) {
		return parent;
	}

	const paragraph = writer.createElement(PARAGRAPH_MODEL_NAME);
	writer.insert(paragraph, listItem, 0);
	for (const child of [...listItem.getChildren()]) {
		if (child === paragraph) continue;
		if (child instanceof model.Element && writer.model.schema.isBlock(child)) continue;
		writer.move(writer.createRangeOn(child), writer.createPositionAt(paragraph, 'end'));
	}
	return paragraph;
}

function mapOriginalOffsetToClone(record: BlockCloneRecord, offset: number, bias: 'start' | 'end'): number | null {
	const first = record.runs[0];
	const last = record.runs[record.runs.length - 1];
	if (!first || !last) return null;
	if (offset < first.originalStart || offset > last.originalEnd) return null;

	for (const run of record.runs) {
		if (offset >= run.originalStart && offset <= run.originalEnd) {
			return run.cloneStart + Math.min(offset - run.originalStart, run.cloneEnd - run.cloneStart);
		}
		if (offset < run.originalStart) {
			return bias === 'start' ? run.cloneStart : null;
		}
	}

	return bias === 'end' ? last.cloneEnd : null;
}

function captureCollapsedInsertionPosition(selection: model.Selection): model.Position | null {
	if (!selection.isCollapsed) return null;
	const position = selection.getFirstPosition();
	if (!position || !(position.parent instanceof model.Element)) return null;
	return model.Position.fromParentAndOffset(position.parent, position.offset);
}

function readClipboardDataMarkerRanges(html: string): ClipboardDataMarkerRange[] {
	if (typeof DOMParser === 'undefined' || !html) return [];
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return [];

	const pending = new Map<string, { name: string; startOffset: number }>();
	const completed: ClipboardDataMarkerRange[] = [];
	let textOffset = 0;

	const visit = (node: Node): void => {
		if (node.nodeType === Node.TEXT_NODE) {
			textOffset += (node.textContent ?? '').length;
			return;
		}
		if (node.nodeType !== Node.ELEMENT_NODE) return;

		const element = node as Element;
		const markerName =
			element.getAttribute('data-editor-clone-marker-name') ?? element.getAttribute('data-editor-clone-marker');
		const boundary = element.getAttribute('data-editor-clone-marker-boundary');
		if (markerName && boundary === 'start') {
			pending.set(markerName, { name: markerName, startOffset: textOffset });
			return;
		}
		if (markerName && boundary === 'end') {
			const start = pending.get(markerName);
			if (start) {
				completed.push({ name: start.name, startOffset: start.startOffset, endOffset: textOffset });
				pending.delete(markerName);
			}
			return;
		}
		if (markerName && !boundary) {
			const startOffset = textOffset;
			for (const child of Array.from(element.childNodes)) visit(child);
			completed.push({ name: markerName, startOffset, endOffset: textOffset });
			return;
		}

		for (const child of Array.from(element.childNodes)) visit(child);
	};

	for (const child of Array.from(body.childNodes)) visit(child);
	return completed;
}

function contextualizeHtmlForCurrentSelection(editor: Editor, html: string): string {
	if (editor.model.selection.isCollapsed) return html;

	const startItem = findModelAncestor(editor.model.selection.getFirstPosition(), LIST_ITEM_MODEL_NAME);
	const endItem = findModelAncestor(editor.model.selection.getLastPosition(), LIST_ITEM_MODEL_NAME);
	if (!startItem || startItem !== endItem) return html;

	return unwrapSingleTopLevelListItem(html) ?? html;
}

function tryInsertInlineHtmlIntoSelectedListItem(editor: Editor, html: string): boolean {
	const selection = editor.model.selection;
	if (selection.isCollapsed || !html) return false;

	const startPosition = selection.getFirstPosition();
	const endPosition = selection.getLastPosition();
	const listItem = findModelAncestor(startPosition, LIST_ITEM_MODEL_NAME);
	if (!listItem || listItem !== findModelAncestor(endPosition, LIST_ITEM_MODEL_NAME) || !startPosition) return false;

	const viewFragment = editor.data.toView(html);
	if (!viewFragment || viewFragment.childCount === 0) return false;

	let inserted = false;
	editor.model.change(writer => {
		const modelHolder = new model.DocumentFragment();
		editor.conversion.upcast.convert(viewFragment, writer, modelHolder);
		const nodes = collectInlineListPasteNodes(modelHolder);
		if (nodes.length === 0 || nodes.some(node => isBlockLikeListPasteNode(editor, node))) return;
		if (nodes.some(node => !editor.model.schema.checkChild(listItem, node))) return;

		const offset = Math.min(startPosition.offset, listItem.maxOffset);
		for (const range of [...selection.getRanges()]) {
			writer.remove(range);
		}

		let insertPosition = writer.createPositionAt(listItem, Math.min(offset, listItem.maxOffset));
		for (const node of nodes) {
			insertPosition = insertClonedInlinePasteNode(writer, node, insertPosition);
		}
		writer.setSelection(insertPosition);
		inserted = true;
	});
	return inserted;
}

function collectInlineListPasteNodes(fragment: model.DocumentFragment): model.Node[] {
	const nodes = [...fragment.getChildren()];
	if (nodes.length === 1 && nodes[0] instanceof model.Element && nodes[0].name === PARAGRAPH_MODEL_NAME) {
		return [...nodes[0].getChildren()];
	}
	return nodes;
}

function insertClonedInlinePasteNode(
	writer: model.Writer,
	node: model.Node,
	position: model.Position,
): model.Position {
	if (node instanceof model.Text) {
		const inserted = writer.insertText(
			node.data,
			Object.fromEntries(node.getAttributes()),
			position.parent,
			position.offset,
		);
		return writer.createPositionAfter(inserted);
	}

	if (node instanceof model.Element) {
		const clone = writer.cloneElement(node, true);
		writer.insert(clone, position.parent, position.offset);
		return writer.createPositionAfter(clone);
	}

	return position;
}

function isBlockLikeListPasteNode(editor: Editor, node: model.Node): boolean {
	return (
		node instanceof model.Element &&
		(editor.model.schema.isBlock(node) ||
			(editor.model.schema.isObject(node) && !editor.model.schema.isInline(node)))
	);
}

function unwrapSingleTopLevelListItem(html: string): string | null {
	if (typeof DOMParser === 'undefined') return null;

	const doc = new DOMParser().parseFromString(`<body><div data-editor-clone-fragment="true">${html}</div></body>`, 'text/html');
	const root = doc.querySelector('[data-editor-clone-fragment="true"]');
	if (!root) return null;

	const contentNodes = Array.from(root.childNodes).filter(node => {
		return !(node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() === '');
	});
	if (contentNodes.length !== 1) return null;

	const listItem = unwrapParagraphWrappedListItem(contentNodes[0]!);
	if (!(listItem instanceof HTMLElement) || listItem.tagName.toLowerCase() !== 'li') return null;
	return listItem.innerHTML.trim();
}

function unwrapParagraphWrappedListItem(node: Node): Node {
	if (!(node instanceof HTMLElement) || node.tagName.toLowerCase() !== 'p') return node;

	const contentNodes = Array.from(node.childNodes).filter(child => {
		return !(child.nodeType === Node.TEXT_NODE && (child.textContent ?? '').trim() === '');
	});
	if (contentNodes.length !== 1) return node;
	return contentNodes[0]!;
}

interface ClipboardUploadMetadata {
	readonly uploadId: string;
	readonly status?: string;
	readonly progress?: string;
	readonly error?: string;
}

function injectClipboardUploadMetadata(html: string, nodes: readonly model.Node[]): string {
	const uploadImages = collectClipboardUploadMetadata(nodes);
	if (!uploadImages.some(Boolean)) return html;
	if (typeof DOMParser !== 'undefined') {
		const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
		const body = doc.body;
		if (!body) return html;
		const images = Array.from(body.querySelectorAll('img'));
		for (let i = 0; i < uploadImages.length && i < images.length; i++) {
			const metadata = uploadImages[i];
			if (metadata) writeClipboardUploadMetadataToElement(images[i]!, metadata);
		}
		return body.innerHTML;
	}

	let imageIndex = 0;
	return html.replace(/<img\b([^>]*)>/gi, (match, attrs: string) => {
		const metadata = uploadImages[imageIndex++];
		if (!metadata) return match;
		return `<img${attrs}${serializedClipboardUploadMetadata(metadata)}>`;
	});
}

function collectClipboardUploadMetadata(nodes: readonly model.Node[]): Array<ClipboardUploadMetadata | null> {
	const out: Array<ClipboardUploadMetadata | null> = [];
	for (const node of nodes) collectClipboardUploadMetadataFromNode(node, out);
	return out;
}

function collectClipboardUploadMetadataFromNode(node: model.Node, out: Array<ClipboardUploadMetadata | null>): void {
	if (node instanceof model.Element) {
		if (UPLOAD_IMAGE_MODEL_NAMES.has(node.name)) {
			const uploadId = normalizeClipboardMetadataText(node.getAttribute(TRANSIENT_UPLOAD_MODEL_ATTRIBUTES.id), 256);
			const status = normalizeClipboardMetadataText(node.getAttribute(TRANSIENT_UPLOAD_MODEL_ATTRIBUTES.status), 32);
			if (uploadId && status === 'uploading') {
				const metadata: ClipboardUploadMetadata = {
					uploadId,
					status,
					progress: normalizeClipboardProgress(node.getAttribute(TRANSIENT_UPLOAD_MODEL_ATTRIBUTES.progress)),
					error: normalizeClipboardMetadataText(node.getAttribute(TRANSIENT_UPLOAD_MODEL_ATTRIBUTES.error), 1000) ?? undefined,
				};
				out.push(metadata);
			} else {
				out.push(null);
			}
		}
		for (const child of node.getChildren()) collectClipboardUploadMetadataFromNode(child, out);
	}
}

function normalizeClipboardMetadataText(value: unknown, maxLength: number): string | null {
	if (typeof value !== 'string') return null;
	const text = value.trim();
	if (!text || text.length > maxLength) return null;
	return text;
}

function normalizeClipboardProgress(value: unknown): string | undefined {
	if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
	return String(Math.max(0, Math.min(100, Math.round(value))));
}

function writeClipboardUploadMetadataToElement(element: Element, metadata: ClipboardUploadMetadata): void {
	element.setAttribute(CLIPBOARD_UPLOAD_ID_ATTRIBUTE, metadata.uploadId);
	if (metadata.status) element.setAttribute(CLIPBOARD_UPLOAD_STATUS_ATTRIBUTE, metadata.status);
	if (metadata.progress) element.setAttribute(CLIPBOARD_UPLOAD_PROGRESS_ATTRIBUTE, metadata.progress);
	if (metadata.error) element.setAttribute(CLIPBOARD_UPLOAD_ERROR_ATTRIBUTE, metadata.error);
}

function serializedClipboardUploadMetadata(metadata: ClipboardUploadMetadata): string {
	const attrs: Array<[string, string | undefined]> = [
		[CLIPBOARD_UPLOAD_ID_ATTRIBUTE, metadata.uploadId],
		[CLIPBOARD_UPLOAD_STATUS_ATTRIBUTE, metadata.status],
		[CLIPBOARD_UPLOAD_PROGRESS_ATTRIBUTE, metadata.progress],
		[CLIPBOARD_UPLOAD_ERROR_ATTRIBUTE, metadata.error],
	];
	return attrs
		.filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0)
		.map(([key, value]) => ` ${key}="${escapeHtmlAttribute(value)}"`)
		.join('');
}

function escapeHtmlAttribute(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

function preserveConsecutiveSpacesInClipboardHtml(html: string): string {
	if (!/[ \t]{2,}/.test(html) || typeof DOMParser === 'undefined') return html;

	const document = new DOMParser().parseFromString(
		`<body><div data-editor-clone-copy-root="true">${html}</div></body>`,
		'text/html',
	);
	const root = document.body.querySelector('[data-editor-clone-copy-root="true"]');
	if (!root) return html;

	const walker = document.createTreeWalker(root, 4);
	let node = walker.nextNode();
	while (node) {
		const text = node as Text;
		if (!isWhitespacePreservingClipboardText(text)) {
			text.data = text.data.replace(/[ \t]{2,}/g, run =>
				Array.from(run, (character, index) => (index % 2 === 0 ? character : '\u00A0')).join(''),
			);
		}
		node = walker.nextNode();
	}

	return root.innerHTML;
}

function isWhitespacePreservingClipboardText(text: Text): boolean {
	const parent = text.parentElement;
	return Boolean(parent?.closest('pre,code,textarea'));
}

function stripExistingClipboardDataMarkers(
	editor: Editor,
	html: string,
	markers: readonly ClipboardDataMarkerRange[],
): string {
	const existingNames = new Set(
		markers
			.map(marker => marker.name)
			.filter(name => {
				const existing = editor.model.markers.get(name);
				return existing !== undefined && !existing.getRange().isCollapsed;
			}),
	);
	if (existingNames.size === 0 || typeof DOMParser === 'undefined') return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;
	for (const element of Array.from(body.querySelectorAll('[data-editor-clone-marker-name], [data-editor-clone-marker]'))) {
		const markerName = element.getAttribute('data-editor-clone-marker-name') ?? element.getAttribute('data-editor-clone-marker');
		if (!markerName || !existingNames.has(markerName)) continue;
		const boundary = element.getAttribute('data-editor-clone-marker-boundary');
		if (boundary === 'start' || boundary === 'end') {
			element.remove();
			continue;
		}
		const parent = element.parentNode;
		if (!parent) {
			element.remove();
			continue;
		}
		while (element.firstChild) parent.insertBefore(element.firstChild, element);
		element.remove();
	}
	return body.innerHTML;
}

function restoreClipboardDataMarkers(
	editor: import('@editor-clone/core').Editor,
	insertionStart: model.Position,
	markers: readonly ClipboardDataMarkerRange[],
): void {
	const parent = insertionStart.parent;
	if (!(parent instanceof model.Element)) return;
	editor.model.change(writer => {
		for (const marker of markers) {
			const startOffset = insertionStart.offset + marker.startOffset;
			const endOffset = insertionStart.offset + marker.endOffset;
			if (startOffset < 0 || endOffset < startOffset || endOffset > parent.maxOffset) continue;
			const range = new model.Range(
				writer.createPositionAt(parent, startOffset),
				writer.createPositionAt(parent, endOffset),
			);
			const existingMarker = editor.model.markers.get(marker.name);
			if (existingMarker && !existingMarker.getRange().isCollapsed) {
				continue;
			}
			if (existingMarker) {
				writer.updateMarker(marker.name, { range, affectsData: true });
			} else {
				writer.addMarker(marker.name, { range, usingOperation: true, affectsData: true });
			}
		}
	});
}
