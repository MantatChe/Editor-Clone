// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import type { Editor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { insertTextAtSelection } from '@editor-clone/typing';
import { priorities } from '@editor-clone/utils';
import ClipboardPipeline from '../clipboardpipeline.js';
import { prepareImportedHtml } from '../html/prepareimportedhtml.js';
import { allowDrop, dropImageFiles, readDropHtml } from './dragdroputils.js';

type DropClipboardInputMethod = 'html' | 'text' | 'custom';

interface DropClipboardInputData {
	method: DropClipboardInputMethod;
	content: string;
	readonly domEvent: DragEvent;
	readonly dataTransfer: DataTransfer | null;
	readonly isDefaultPrevented: boolean;
	preventDefault(): void;
}

/** Handles drag-and-drop HTML, internal text moves, and image file delegation. */
export default class DragDropPipeline extends Plugin {
	static override readonly pluginName = 'DragDropPipeline';
	static override readonly requires = [ParagraphEditing, ClipboardPipeline];

	private _dragSourceRanges: model.Range[] | null = null;
	private _dragPreviewCleanup: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		const view = editor.editing.view;

		this.listenTo(
			view,
			'dragover',
			(_evt, ...args) => {
				allowDrop(args[0] as DragEvent);
			},
			{ priority: priorities.high },
		);

		this.listenTo(
			view,
			'dragstart',
			(_evt, ...args) => {
				this._handleDragStart(args[0] as DragEvent);
			},
			{ priority: priorities.normal },
		);

		this.listenTo(
			view,
			'dragend',
			() => {
				this._dragSourceRanges = null;
				this._cleanupDragPreview();
			},
			{ priority: priorities.normal },
		);

		this.listenTo(
			view,
			'drop',
			(_evt, ...args) => {
				this._handleDrop(args[0] as DragEvent);
			},
			{ priority: priorities.normal },
		);
	}

	override destroy(): void {
		this._cleanupDragPreview();
		super.destroy();
	}

	private _handleDragStart(event: DragEvent): void {
		this._cleanupDragPreview();
		this._dragPreviewCleanup = combineCleanups(
			installImageDragAltFallback(event),
			installConstrainedImageDragPreview(this.editor, event),
		);

		const selection = this.editor.model.selection;
		if (selection.isCollapsed) return;

		const selectedObject = selection.getSelectedElement();
		const text = collectPlainTextFromSelection(selection) || plainTextForSelectedObject(selectedObject);
		const html = collectHtmlFromSelection(selection) || htmlForSelectedObject(selectedObject);
		if (!text && !html) return;

		event.dataTransfer?.setData('text/plain', text);
		event.dataTransfer?.setData('text/html', html);
		if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copyMove';
		this._dragSourceRanges = [...selection.getRanges()];
	}

	private _cleanupDragPreview(): void {
		this._dragPreviewCleanup?.();
		this._dragPreviewCleanup = null;
	}

	private _handleDrop(event: DragEvent): void {
		const editor = this.editor;
		if (editor.editing.view.isComposing) {
			event.preventDefault();
			this._dragSourceRanges = null;
			return;
		}
		if (editor.isReadOnly) {
			event.preventDefault();
			focusEditableAfterDrop(editor);
			this._dragSourceRanges = null;
			return;
		}

		setSelectionFromDropTarget(editor, event);

		if (this._dragSourceRanges?.length && selectionIntersectsAnyRange(editor.model.selection, this._dragSourceRanges)) {
			event.preventDefault();
			focusEditableAfterDrop(editor);
			this._dragSourceRanges = null;
			return;
		}

		let text = event.dataTransfer?.getData('text/plain') ?? '';
		let html = readDropHtml(event) ?? '';
		const clipboardInput = createDropClipboardInputData(event, html, text);
		if (clipboardInput) {
			editor.editing.view.fire('clipboardInput', clipboardInput);
			if (clipboardInput.isDefaultPrevented) {
				event.preventDefault();
				focusEditableAfterDrop(editor);
				this._dragSourceRanges = null;
				return;
			}
			if (clipboardInput.method === 'html') {
				html = clipboardInput.content;
			} else if (clipboardInput.method === 'text') {
				text = clipboardInput.content;
			}
		}

		const imageFiles = isImageDropUploadEnabled(editor) ? dropImageFiles(event) : [];
		if (imageFiles.length > 0) {
			const upload = editor.commands.get('uploadImage');
			if (upload?.isEnabled) {
				event.preventDefault();
				collapseSelectionAfterSelectedObject(editor);
				void uploadDroppedImages(editor, imageFiles);
				focusEditableAfterDrop(editor);
				this._dragSourceRanges = null;
				return;
			}
		}

		if (html && this._dragSourceRanges?.length && isImageSelectionHtml(html)) {
			event.preventDefault();
			const prepared = prepareImportedHtml(editor, html);
			if (!prepared) {
				focusEditableAfterDrop(editor);
				return;
			}
			const sourceRanges = this._dragSourceRanges;
			this._dragSourceRanges = null;
			editor.model.change(writer => {
				for (const range of sourceRanges) writer.remove(range);
			});
			editor.data.insertHtml(prepared);
			focusEditableAfterDrop(editor);
			return;
		}

		// Internal text drags carry both text/plain and text/html. Prefer the
		// HTML payload so moving a selection across formatted content retains
		// its inline attributes instead of flattening it through insertText().
		if (html && this._dragSourceRanges?.length) {
			event.preventDefault();
			const sourceRanges = this._dragSourceRanges;
			this._dragSourceRanges = null;
			const prepared = prepareImportedHtml(editor, html);
			if (!prepared) {
				focusEditableAfterDrop(editor);
				return;
			}
			editor.model.change(writer => {
				for (const range of sourceRanges) writer.remove(range);
			});
			editor.data.insertHtml(prepared);
			focusEditableAfterDrop(editor);
			return;
		}

		if (text && this._dragSourceRanges?.length) {
			event.preventDefault();
			const sourceRanges = this._dragSourceRanges;
			this._dragSourceRanges = null;
			editor.model.change(writer => {
				for (const range of sourceRanges) writer.remove(range);
				insertTextAtSelection(writer, editor.model.selection, text);
			});
			focusEditableAfterDrop(editor);
			return;
		}

		if (html) {
			event.preventDefault();
			const prepared = prepareImportedHtml(editor, extractExternalSingleImageDropHtml(html) ?? html);
			if (!prepared) {
				focusEditableAfterDrop(editor);
				return;
			}
			if (this._dragSourceRanges?.length) {
				const sourceRanges = this._dragSourceRanges;
				this._dragSourceRanges = null;
				editor.model.change(writer => {
					for (const range of sourceRanges) writer.remove(range);
				});
			}
			editor.data.insertHtml(prepared);
			focusEditableAfterDrop(editor);
			this._dragSourceRanges = null;
			return;
		}
	}
}

const SINGLE_IMAGE_DROP_WRAPPER_TAGS = new Set(['div', 'span', 'p', 'figure', 'ul', 'ol', 'li']);

function extractExternalSingleImageDropHtml(html: string): string | null {
	if (typeof DOMParser === 'undefined') return null;

	const doc = new DOMParser().parseFromString(`<body><div data-editor-clone-drop-root="true">${html}</div></body>`, 'text/html');
	const root = doc.querySelector('[data-editor-clone-drop-root="true"]');
	if (!root) return null;

	const images = Array.from(root.querySelectorAll('img'));
	if (images.length !== 1) return null;
	const image = images[0]!;
	if (!(image.getAttribute('src') ?? '').trim()) return null;
	if ((root.textContent ?? '').trim()) return null;
	if (!hasOnlyImageWrapperAncestors(image, root)) return null;

	const figure = doc.createElement('figure');
	figure.appendChild(image.cloneNode(false));
	return figure.outerHTML;
}

function hasOnlyImageWrapperAncestors(image: Element, root: Element): boolean {
	let node = image.parentElement;
	while (node && node !== root) {
		if (!SINGLE_IMAGE_DROP_WRAPPER_TAGS.has(node.tagName.toLowerCase())) return false;
		node = node.parentElement;
	}
	return true;
}

function combineCleanups(...cleanups: Array<(() => void) | null>): (() => void) | null {
	const active = cleanups.filter((cleanup): cleanup is () => void => Boolean(cleanup));
	if (active.length === 0) return null;
	return () => {
		for (const cleanup of active) cleanup();
	};
}

function installImageDragAltFallback(event: DragEvent): (() => void) | null {
	const image = findDragPreviewImage(event.target);
	if (!image || image.getAttribute('alt')) return null;
	const previousAlt = image.getAttribute('alt');
	image.setAttribute('alt', 'image');
	image.setAttribute('data-editor-clone-drag-alt-fallback', 'true');
	return () => {
		if (previousAlt === null) image.removeAttribute('alt');
		else image.setAttribute('alt', previousAlt);
		image.removeAttribute('data-editor-clone-drag-alt-fallback');
	};
}

function isImageDropUploadEnabled(editor: Editor): boolean {
	return editor.config.get('image.upload.dragAndDrop') !== false;
}

function installConstrainedImageDragPreview(editor: Editor, event: DragEvent): (() => void) | null {
	const dataTransfer = event.dataTransfer;
	if (!dataTransfer || typeof dataTransfer.setDragImage !== 'function') return null;
	const image = findDragPreviewImage(event.target);
	if (!image) return null;
	const document = image.ownerDocument ?? globalThis.document;
	if (!document?.body) return null;

	const maxSize = readDragPreviewMaxSize(editor);
	const sourceWidth = image.naturalWidth || image.width || image.getBoundingClientRect().width || maxSize.width;
	const sourceHeight = image.naturalHeight || image.height || image.getBoundingClientRect().height || maxSize.height;
	const scale = Math.min(1, maxSize.width / Math.max(1, sourceWidth), maxSize.height / Math.max(1, sourceHeight));
	const previewWidth = Math.max(1, Math.round(sourceWidth * scale));
	const previewHeight = Math.max(1, Math.round(sourceHeight * scale));
	const preview = image.cloneNode(false) as HTMLImageElement;
	preview.removeAttribute('id');
	if (!preview.getAttribute('alt')) preview.setAttribute('alt', 'image');
	Object.assign(preview.style, {
		position: 'fixed',
		left: '-10000px',
		top: '-10000px',
		pointerEvents: 'none',
		boxSizing: 'border-box',
		objectFit: 'contain',
		maxWidth: `${Math.round(maxSize.width)}px`,
		maxHeight: `${Math.round(maxSize.height)}px`,
		width: `${previewWidth}px`,
		height: `${previewHeight}px`,
	});
	document.body.appendChild(preview);
	dataTransfer.setDragImage(preview, Math.round(previewWidth / 2), Math.round(previewHeight / 2));

	return () => preview.remove();
}

function findDragPreviewImage(target: EventTarget | null): HTMLImageElement | null {
	if (!(target instanceof Element)) return null;
	if (target instanceof HTMLImageElement) return target;
	return target.querySelector('img');
}

function readDragPreviewMaxSize(editor: Editor): { width: number; height: number } {
	const root = editor.editing.view.getDomRoot('main');
	const rect = root?.getBoundingClientRect();
	const width = rect && rect.width > 0 ? rect.width : globalThis.innerWidth || 1024;
	const height = rect && rect.height > 0 ? rect.height : globalThis.innerHeight || 768;
	return {
		width: Math.max(1, width * 0.5),
		height: Math.max(1, height * 0.5),
	};
}

function focusEditableAfterDrop(editor: Editor): void {
	const root = editor.editing.view.getDomRoot('main');
	if (!root || typeof root.focus !== 'function') return;
	try {
		root.focus({ preventScroll: true });
	} catch {
		root.focus();
	}
}

function createDropClipboardInputData(event: DragEvent, html: string, text: string): DropClipboardInputData | null {
	const method: DropClipboardInputMethod | null = html ? 'html' : text ? 'text' : hasCustomDropData(event) ? 'custom' : null;
	if (!method) return null;

	let defaultPrevented = false;
	return {
		method,
		content: method === 'html' ? html : method === 'text' ? text : '',
		domEvent: event,
		dataTransfer: event.dataTransfer,
		get isDefaultPrevented() {
			return defaultPrevented;
		},
		preventDefault() {
			defaultPrevented = true;
		},
	};
}

function hasCustomDropData(event: DragEvent): boolean {
	const types = readDataTransferTypes(event.dataTransfer);
	return types.some(type => {
		const normalized = type.toLowerCase();
		return (
			normalized !== 'files' &&
			normalized !== 'text/plain' &&
			normalized !== 'text/html' &&
			normalized !== 'text/uri-list'
		);
	});
}

function isImageSelectionHtml(html: string): boolean {
	return /^\s*(?:<figure\b[\s\S]*?<img\b[\s\S]*?<\/figure>|<img\b[\s\S]*?>)\s*$/i.test(html);
}

function readDataTransferTypes(dataTransfer: DataTransfer | null): string[] {
	const types = dataTransfer?.types;
	if (!types) return [];
	const out: string[] = [];
	for (let index = 0; index < types.length; index++) {
		const type = types[index];
		if (type) out.push(String(type));
	}
	return out;
}

async function uploadDroppedImages(editor: Editor, imageFiles: readonly File[]): Promise<void> {
	for (const file of imageFiles) {
		await editor.execute('uploadImage', { file });
	}
}

function selectionIntersectsAnyRange(selection: model.Selection, ranges: readonly model.Range[]): boolean {
	for (const selectedRange of selection.getRanges()) {
		for (const sourceRange of ranges) {
			if (selectedRange.isCollapsed) {
				if (sourceRange.containsPosition(selectedRange.start)) return true;
			} else if (sourceRange.getIntersection(selectedRange)) {
				return true;
			}
		}
	}
	return false;
}

function collectHtmlFromSelection(selection: model.Selection): string {
	const parts: string[] = [];
	for (const range of selection.getRanges()) {
		for (const step of range.getWalker()) {
			if (step.type === 'text') parts.push(htmlForTextProxy(step.item));
		}
	}
	if (parts.length === 0) return '';
	return `<p>${parts.join('')}</p>`;
}

function htmlForSelectedObject(selected: model.Node | null): string {
	if (!(selected instanceof model.Element)) return '';
	if (selected.name === 'image') return `<figure class="image">${imageElementHtml(selected)}</figure>`;
	if (selected.name === 'imageInline') return imageElementHtml(selected);
	return '';
}

function plainTextForSelectedObject(selected: model.Node | null): string {
	if (!(selected instanceof model.Element)) return '';
	if (selected.name === 'image' || selected.name === 'imageInline') {
		const alt = selected.getAttribute('alt');
		return typeof alt === 'string' && alt.trim() ? alt : 'image';
	}
	return '';
}

function imageElementHtml(image: model.Element): string {
	const attrs = new Map<string, string>();
	for (const key of ['src', 'alt', 'srcset', 'sizes', 'loading', 'widthAttribute', 'heightAttribute']) {
		const value = image.getAttribute(key);
		if (typeof value === 'string') {
			attrs.set(key === 'widthAttribute' ? 'width' : key === 'heightAttribute' ? 'height' : key, value);
		}
	}
	if (!attrs.has('alt')) attrs.set('alt', '');
	const rendered = [...attrs.entries()]
		.map(([key, value]) => `${key}="${escapeHtmlAttribute(value)}"`)
		.join(' ');
	return `<img${rendered ? ` ${rendered}` : ''}>`;
}

function htmlForTextProxy(text: model.TextProxy): string {
	let out = escapeHtml(text.data);
	if (text.getAttribute('code') === true) out = `<code>${out}</code>`;
	if (text.getAttribute('bold') === true) out = `<strong>${out}</strong>`;
	if (text.getAttribute('italic') === true) out = `<em>${out}</em>`;
	if (text.getAttribute('underline') === true) out = `<u>${out}</u>`;
	if (text.getAttribute('strikethrough') === true) out = `<s>${out}</s>`;
	return out;
}

function collectPlainTextFromSelection(selection: model.Selection): string {
	const parts: string[] = [];
	for (const range of selection.getRanges()) {
		for (const step of range.getWalker()) {
			if (step.type === 'text') parts.push(step.item.data);
		}
	}
	return parts.join('');
}

function escapeHtml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeHtmlAttribute(text: string): string {
	return escapeHtml(text).replace(/"/g, '&quot;');
}

function moveSelectionToImageDropPosition(editor: Editor, event: DragEvent): boolean {
	return setSelectionFromDropTarget(editor, event) || collapseSelectionAfterSelectedObject(editor);
}

function setSelectionFromDropTarget(editor: Editor, event: DragEvent): boolean {
	const target = event.target;
	if (!(target instanceof Node)) return false;
	const renderer = (
		editor.editing.view as { _getRenderer?: () => { readonly domConverter: view.DomConverter } | null }
	)._getRenderer?.();
	const domConverter = renderer?.domConverter;
	if (!domConverter) return false;

	let current: Node | null = target.nodeType === Node.TEXT_NODE ? target.parentNode : target;
	while (current && current instanceof Element) {
		const viewNode = domConverter.findCorrespondingViewNode(current);
		if (viewNode instanceof view.ViewElement) {
			const modelElement = editor.editing.mapper.toModelElement(viewNode);
			if (modelElement && placeSelectionNearDropTarget(editor, event, current, modelElement)) return true;
		}
		current = current.parentNode;
	}

	return false;
}

function placeSelectionNearDropTarget(
	editor: Editor,
	event: DragEvent,
	domElement: Element,
	modelElement: model.Element,
): boolean {
	if (!modelElement.parent) return false;
	if (modelElement.name === 'imageBlock' || editor.model.schema.isObject(modelElement)) {
		editor.model.change(writer => {
			const position = shouldDropBefore(event, domElement)
				? writer.createPositionBefore(modelElement)
				: writer.createPositionAfter(modelElement);
			writer.setSelection(position);
		});
		return true;
	}

	if (editor.model.schema.checkChild(modelElement, '$text')) {
		editor.model.change(writer => {
			const position = shouldDropBefore(event, domElement)
				? writer.createPositionAt(modelElement, 0)
				: writer.createPositionAt(modelElement, 'end');
			writer.setSelection(position);
		});
		return true;
	}

	if (editor.model.schema.isBlock(modelElement)) {
		editor.model.change(writer => {
			const position = shouldDropBefore(event, domElement)
				? writer.createPositionBefore(modelElement)
				: writer.createPositionAfter(modelElement);
			writer.setSelection(position);
		});
		return true;
	}

	return false;
}

function shouldDropBefore(event: DragEvent, domElement: Element): boolean {
	const clientY = event.clientY;
	if (!Number.isFinite(clientY) || clientY === 0) return true;
	const rect = domElement.getBoundingClientRect();
	if (rect.height <= 0) return false;
	return clientY < rect.top + rect.height / 2;
}

function collapseSelectionAfterSelectedObject(editor: Editor): boolean {
	const selected = editor.model.selection.getSelectedElement();
	if (!(selected instanceof model.Element) || !selected.parent) return false;
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAfter(selected));
	});
	return true;
}
