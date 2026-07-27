// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import { IMAGE_ATTRIBUTES, IMAGE_BLOCK, IMAGE_INLINE } from './constants.js';
import { readImageBlockElementName, registerImageDowncast, registerImageUpcast } from './imageconversion.js';
import { ImageInsertCommand, InsertImageCommand } from './insertimagecommand.js';
import { AbortImageUploadCommand, ImageUploadManager, UploadImageCommand, readFileAsDataUrl } from './imageupload.js';
import { normalizeImageSource } from './imageutils.js';
import ReplaceImageSourceCommand from './replaceimagesourcecommand.js';
import ImageAuthenticatedLoader, { isAuthenticatedImageLoadingConfigured } from './imageauthenticatedloader.js';

export interface ImagePasteConfig {
	/** Allows clipboard image files and pasted data-URI image markup. */
	readonly pasteDataImages?: boolean;
}

/** Registers image schema, conversion, command, and paste-as-base64 handling. */
export default class ImageEditing extends Plugin {
	static override readonly pluginName = 'ImageEditing';
	static override readonly requires = [ParagraphEditing];
	private _uploadManager: ImageUploadManager | null = null;
	private _authenticatedLoader: ImageAuthenticatedLoader | null = null;
	private _unregisterCaptionImageGuard: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		const schema = editor.model.schema;
		editor.config.define({
			image: {
				block: {
					elementName: 'figure',
				},
				upload: {
					adapter: null,
					confirm: null,
					dragAndDrop: true,
				},
				insertViaUrl: {
					transformUrl: null,
				},
				sourcePolicy: {
					allow: null,
					disallow: null,
				},
				pasteDataImages: true,
				load: {
					urlPrefix: null,
					transformUrl: null,
					headers: null,
					credentials: 'same-origin',
					mode: 'cors',
					referrerPolicy: null,
					cache: 'no-cache',
					retry: false,
					retryAttempts: 0,
					retryDelayMs: 250,
				},
			},
			/** Migration alias matching the TinyMCE integration option. */
			paste_data_images: true,
		});
		this._uploadManager = new ImageUploadManager(editor);
		if (isAuthenticatedImageLoadingConfigured(editor)) {
			this._authenticatedLoader = new ImageAuthenticatedLoader(editor);
			this._authenticatedLoader.init();
		}

		schema.register(IMAGE_BLOCK, {
			inheritAllFrom: '$blockObject',
			allowAttributes: [...IMAGE_ATTRIBUTES, 'class'],
		});
		schema.register(IMAGE_INLINE, {
			inheritAllFrom: '$inlineObject',
			allowAttributes: [...IMAGE_ATTRIBUTES, 'class'],
		});

		const blockElementName = readImageBlockElementName(editor);
		registerImageUpcast(editor, { blockElementName });
		registerImageDowncast(editor.conversion.dataDowncast, false, { blockElementName });
		registerImageDowncast(editor.conversion.editingDowncast, true, { blockElementName });

		editor.addCommand('insertImage', new InsertImageCommand());
		editor.addCommand('imageInsert', new ImageInsertCommand());
		editor.addCommand('replaceImageSource', new ReplaceImageSourceCommand());
		editor.addCommand('uploadImage', new UploadImageCommand(this._uploadManager));
		editor.addCommand('abortImageUpload', new AbortImageUploadCommand(this._uploadManager));
		this._registerImagePaste();
		this._registerBlockImageHtmlDropIntoInlineContext();
		this._registerCaptionImageGuard();
	}

	override afterInit(): void {
		this._extendNestedObjectSchema();
	}

	private _extendNestedObjectSchema(): void {
		const schema = this.editor.model.schema;
		const definitions = [...schema.getDefinitions()];
		if (!schema.isRegistered(IMAGE_BLOCK) || !schema.isRegistered(IMAGE_INLINE)) return;
		for (const def of definitions) {
			if (def.name.startsWith('$') || def.name === IMAGE_BLOCK || def.name === IMAGE_INLINE) continue;
			if (def.allowChildren.has('$blockObject')) schema.extend(IMAGE_BLOCK, { allowIn: def.name });
			if (def.isBlock || def.allowChildren.has('$inlineObject'))
				schema.extend(IMAGE_INLINE, { allowIn: def.name });
		}
	}

	private _registerImagePaste(): void {
		const view = this.editor.editing.view;
		this.listenTo(
			view,
			'clipboardInput',
			(_evt, ...args) => {
				if (this._allowsPastedDataImages()) return;
				const input = args[0] as {
					method?: unknown;
					content?: unknown;
					preventDefault?: () => void;
				};
				if (input.method !== 'html' || typeof input.content !== 'string') return;
				const filtered = stripPastedDataImages(input.content);
				if (filtered === input.content) return;
				input.content = filtered;
				if (!hasMeaningfulClipboardHtml(filtered)) input.preventDefault?.();
			},
			{ priority: priorities.high },
		);
		this.listenTo(
			view,
			'paste',
			(evt, ...args) => {
				const event = args[0] as ClipboardEvent;
				if (event.defaultPrevented) return;
				const files = clipboardImageFiles(event);
				if (!this._allowsPastedDataImages()) {
					if (files.length > 0) {
						if (hasClipboardHtml(event) && this.editor.plugins.has('ClipboardPipeline')) return;
						event.preventDefault();
						evt.stop();
						return;
					}
					if (clipboardHtmlHasDataImage(event) && !this.editor.plugins.has('ClipboardPipeline')) {
						event.preventDefault();
						evt.stop();
					}
					return;
				}
				if (files.length === 0) return;
				if (hasClipboardHtml(event)) {
					if (clipboardHtmlHasUsableImageSource(event)) return;
					if (this.editor.plugins.has('ClipboardPipeline') && clipboardHtmlHasContentBeyondImages(event)) {
						this._insertPastedImageFilesAfterClipboard(files);
						return;
					}
					if (!clipboardHtmlHasImageTag(event)) return;
				}
				event.preventDefault();
				evt.stop();
				this._insertOrUploadPastedImageFiles(files);
			},
			{ priority: priorities.high },
		);
	}

	private _allowsPastedDataImages(): boolean {
		return (
			this.editor.config.get('image.pasteDataImages') !== false &&
			this.editor.config.get('paste_data_images') !== false
		);
	}

	private _insertPastedImageFilesAfterClipboard(files: readonly File[]): void {
		const fileSnapshot = [...files];
		queueMicrotask(() => this._insertOrUploadPastedImageFiles(fileSnapshot));
	}

	private _insertOrUploadPastedImageFiles(files: readonly File[]): void {
		if (this._uploadManager?.hasAdapter()) {
			void this._uploadPastedImageFiles(files);
			return;
		}
		void this._insertPastedImageFiles(files)
			.catch(() => {
				// P6-S01: failed paste is a no-op; upload/error UI is a later slice.
			});
	}

	private async _insertPastedImageFiles(files: readonly File[]): Promise<void> {
		for (const file of files) {
			const src = await readFileAsDataUrl(file);
			if (src) this.editor.execute('insertImage', { src });
		}
	}

	private async _uploadPastedImageFiles(files: readonly File[]): Promise<void> {
		for (const file of files) {
			const previewSrc = await readFileAsDataUrl(file);
			void this.editor.execute('uploadImage', previewSrc ? { file, previewSrc } : { file });
		}
	}

	private _registerBlockImageHtmlDropIntoInlineContext(): void {
		const view = this.editor.editing.view;
		this.listenTo(
			view,
			'drop',
			(evt, ...args) => {
				const event = args[0] as DragEvent;
				if (event.defaultPrevented) return;
				if (view.isComposing) return;
				const position = this.editor.model.selection.getFirstPosition();
				if (!position || !this.editor.model.schema.checkChild(position.parent, IMAGE_INLINE)) return;
				const attrs = readSingleDroppedBlockImageAttributes(event);
				if (!attrs) return;
				event.preventDefault();
				evt.stop();
				this.editor.execute('insertImage', { ...attrs, inline: true });
			},
			{ priority: priorities.high },
		);
	}

	override destroy(): void {
		this._authenticatedLoader?.destroy();
		this._authenticatedLoader = null;
		this._unregisterCaptionImageGuard?.();
		this._unregisterCaptionImageGuard = null;
		this._uploadManager?.abortAll();
		this._uploadManager = null;
		super.destroy();
	}

	private _registerCaptionImageGuard(): void {
		this._unregisterCaptionImageGuard = this.editor.model.registerPostFixer(writer => {
			const nested = collectImagesNestedInCaptions(this.editor.model);
			if (nested.length === 0) return false;

			for (const image of nested) {
				if (!image.parent) continue;
				const offset = image.startOffset ?? image.parent.maxOffset;
				const alt = normalizeCaptionImageReplacementText(image.getAttribute('alt'));
				if (alt) writer.insertText(alt, {}, image.parent, offset);
				if (image.parent) writer.remove(image);
			}

			return true;
		});
	}
}

function collectImagesNestedInCaptions(document: model.Document): model.Element[] {
	const out: model.Element[] = [];
	for (const rootName of document.getRootNames()) {
		const root = document.getRoot(rootName);
		if (!root) continue;
		for (const child of root.getChildren()) collectFromNode(child, false, out);
	}
	return out;
}

function readSingleDroppedBlockImageAttributes(event: DragEvent): Record<string, string> | null {
	let html = '';
	try {
		html = event.dataTransfer?.getData('text/html') ?? '';
	} catch {
		return null;
	}
	if (!html.trim()) return null;
	return readSingleBlockImageAttributesFromHtml(html);
}

function readSingleBlockImageAttributesFromHtml(html: string): Record<string, string> | null {
	if (typeof globalThis.DOMParser === 'function') {
		const doc = new globalThis.DOMParser().parseFromString(html, 'text/html');
		const elementChildren = [...doc.body.children].filter(
			element => !['meta', 'style', 'script'].includes(element.tagName.toLowerCase()),
		);
		if (elementChildren.length !== 1) return null;
		const figure = elementChildren[0]!;
		if (figure.tagName.toLowerCase() !== 'figure') return null;
		if (figure.querySelector('figcaption')) return null;
		const img = figure.querySelector('img');
		if (!img) return null;
		return readDroppedImageAttributes(img);
	}

	const figure = /^\s*<figure\b[\s\S]*?<img\b([^>]*)>[\s\S]*?<\/figure>\s*$/i.exec(html);
	if (!figure || /<figcaption\b/i.test(html)) return null;
	return readDroppedImageAttributesFromText(figure[1] ?? '');
}

function readDroppedImageAttributes(img: Element): Record<string, string> | null {
	const src = img.getAttribute('src') ?? '';
	if (!src.trim()) return null;
	const attrs: Record<string, string> = { src };
	for (const key of ['alt', 'srcset', 'sizes', 'loading', 'width', 'height']) {
		const value = img.getAttribute(key);
		if (value !== null) attrs[key] = value;
	}
	return attrs;
}

function readDroppedImageAttributesFromText(attributeText: string): Record<string, string> | null {
	const src = readHtmlAttributeFromText(attributeText, 'src');
	if (!src?.trim()) return null;
	const attrs: Record<string, string> = { src };
	for (const key of ['alt', 'srcset', 'sizes', 'loading', 'width', 'height']) {
		const value = readHtmlAttributeFromText(attributeText, key);
		if (value !== null) attrs[key] = value;
	}
	return attrs;
}

function readHtmlAttributeFromText(attributeText: string, attributeName: string): string | null {
	const escapedName = attributeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const pattern = new RegExp(
		`(?:^|\\s)${escapedName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\\x60]+))`,
		'i',
	);
	const match = pattern.exec(attributeText);
	return match ? (match[1] ?? match[2] ?? match[3] ?? '') : null;
}

function collectFromNode(node: model.Node, insideCaption: boolean, out: model.Element[]): void {
	if (!(node instanceof model.Element)) return;
	const nextInsideCaption = insideCaption || node.name === 'imageCaption' || node.name === 'tableCaption';
	if (nextInsideCaption && (node.name === IMAGE_INLINE || node.name === IMAGE_BLOCK)) {
		out.push(node);
		return;
	}
	for (const child of node.getChildren()) collectFromNode(child, nextInsideCaption, out);
}

function normalizeCaptionImageReplacementText(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

function hasClipboardHtml(event: ClipboardEvent): boolean {
	try {
		return (event.clipboardData?.getData('text/html') ?? '').trim().length > 0;
	} catch {
		return false;
	}
}

function clipboardHtmlHasUsableImageSource(event: ClipboardEvent): boolean {
	let html = '';
	try {
		html = event.clipboardData?.getData('text/html') ?? '';
	} catch {
		return false;
	}
	const imageTags = html.match(/<img\b[^>]*>/gi) ?? [];
	for (const tag of imageTags) {
		const src = readAttributeFromHtmlTag(tag, 'src');
		if (normalizeImageSource(src)) return true;
	}
	return false;
}

function clipboardHtmlHasImageTag(event: ClipboardEvent): boolean {
	try {
		return /<img\b/i.test(event.clipboardData?.getData('text/html') ?? '');
	} catch {
		return false;
	}
}

function clipboardHtmlHasDataImage(event: ClipboardEvent): boolean {
	try {
		return /<img\b[^>]*\bsrc\s*=\s*(?:"\s*data:image\/|'\s*data:image\/|\s*data:image\/)/i.test(
			event.clipboardData?.getData('text/html') ?? '',
		);
	} catch {
		return false;
	}
}

function stripPastedDataImages(html: string): string {
	if (!/<img\b/i.test(html) || !/data:image\//i.test(html)) return html;
	if (typeof globalThis.DOMParser === 'function') {
		const doc = new globalThis.DOMParser().parseFromString(html, 'text/html');
		let changed = false;
		for (const image of [...doc.body.querySelectorAll('img')]) {
			if (!image.getAttribute('src')?.trim().toLowerCase().startsWith('data:image/')) continue;
			const parent = image.parentElement;
			image.remove();
			changed = true;
			if (
				parent?.tagName.toLowerCase() === 'figure' &&
				!parent.querySelector('img') &&
				!(parent.textContent ?? '').trim()
			) {
				parent.remove();
			}
		}
		return changed ? doc.body.innerHTML : html;
	}
	return html
		.replace(
			/<img\b(?=[^>]*\bsrc\s*=\s*(?:"\s*data:image\/[^"]*"|'\s*data:image\/[^']*'|\s*data:image\/[^\s>]+))[^>]*>/gi,
			'',
		)
		.replace(/<figure\b[^>]*>\s*<\/figure>/gi, '');
}

function hasMeaningfulClipboardHtml(html: string): boolean {
	if (!html.trim()) return false;
	if (typeof globalThis.DOMParser === 'function') {
		const doc = new globalThis.DOMParser().parseFromString(html, 'text/html');
		if ((doc.body.textContent ?? '').trim().length > 0) return true;
		return Boolean(doc.body.querySelector('img[src], video[src], audio[src], iframe[src], table, hr'));
	}
	return html.replace(/<[^>]+>/g, '').trim().length > 0;
}

function clipboardHtmlHasContentBeyondImages(event: ClipboardEvent): boolean {
	let html = '';
	try {
		html = event.clipboardData?.getData('text/html') ?? '';
	} catch {
		return false;
	}
	if (!html.trim()) return false;
	if (typeof globalThis.DOMParser === 'function') {
		const doc = new globalThis.DOMParser().parseFromString(html, 'text/html');
		for (const element of [...doc.body.querySelectorAll('img,script,style,meta,link')]) element.remove();
		return (doc.body.textContent ?? '').trim().length > 0 || doc.body.children.length > 0;
	}
	const withoutImagesAndMetadata = html
		.replace(/<img\b[^>]*>/gi, '')
		.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
		.replace(/<(meta|link)\b[^>]*>/gi, '')
		.trim();
	return withoutImagesAndMetadata.length > 0;
}

function readAttributeFromHtmlTag(tag: string, attributeName: string): string | null {
	const escapedName = attributeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const pattern = new RegExp(`\\s${escapedName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\\x60]+))`, 'i');
	const match = pattern.exec(tag);
	return match ? (match[1] ?? match[2] ?? match[3] ?? '') : null;
}

function clipboardImageFiles(event: ClipboardEvent): File[] {
	const data = event.clipboardData;
	if (!data) return [];
	const files = data.files;
	const out: File[] = [];
	if (files) {
		for (let i = 0; i < files.length; i++) {
			const file = files.item(i);
			if (file && file.type.startsWith('image/')) out.push(file);
		}
		if (out.length > 0) return out;
	}
	const items = data.items;
	if (items) {
		for (let i = 0; i < items.length; i++) {
			const item = items[i];
			if (item?.kind !== 'file' || !item.type.startsWith('image/')) continue;
			const file = item.getAsFile();
			if (file) out.push(file);
		}
	}
	return out;
}
