// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ImageEditing, IMAGE_BLOCK } from '@editor-clone/image';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import { IMAGE_CAPTION } from './constants.js';
import ToggleImageCaptionCommand from './imagecaptioncommand.js';
import { registerImageCaptionDowncast, registerImageCaptionUpcast } from './imagecaptionconversion.js';

/** Registers image caption schema, conversion, and toggle command. */
export default class ImageCaptionEditing extends Plugin {
	static override readonly pluginName = 'ImageCaptionEditing';
	static override readonly requires = [ImageEditing, ParagraphEditing];

	private _suppressNextInsertParagraph = false;

	override init(): void {
		const editor = this.editor;
		const schema = editor.model.schema;

		if (schema.isRegistered(IMAGE_BLOCK)) {
			schema.extend(IMAGE_BLOCK, { allowChildren: [IMAGE_CAPTION] });
		}
		schema.register(IMAGE_CAPTION, {
			allowIn: IMAGE_BLOCK,
			allowChildren: ['$text', '$inlineObject'],
			isLimit: true,
			isContent: true,
		});
		schema.extend('$inlineObject', { allowIn: IMAGE_CAPTION });

		registerImageCaptionUpcast(editor);
		registerImageCaptionDowncast(editor.conversion.dataDowncast, false);
		registerImageCaptionDowncast(editor.conversion.editingDowncast, true);

		editor.addCommand('toggleImageCaption', new ToggleImageCaptionCommand());
		this._registerCaptionExitHandling();
	}

	private _registerCaptionExitHandling(): void {
		const viewDocument = this.editor.editing.view;

		this.listenTo(
			viewDocument,
			'beforeinput',
			(evt, ...args) => {
				const event = args[0] as InputEvent;
				if (event.inputType !== 'insertParagraph') return;
				if (this._suppressNextInsertParagraph) {
					event.preventDefault();
					evt.stop();
					this._suppressNextInsertParagraph = false;
					return;
				}
				if (event.isComposing || viewDocument.isComposing) return;
				if (!this._exitCaptionAtEnd()) return;
				event.preventDefault();
				evt.stop();
			},
			{ priority: priorities.highest },
		);

		this.listenTo(
			viewDocument,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
				if (event.isComposing || viewDocument.isComposing) return;
				if (!this._exitCaptionAtEnd()) return;
				event.preventDefault();
				evt.stop();
				this._suppressNextInsertParagraph = true;
				queueMicrotask(() => {
					this._suppressNextInsertParagraph = false;
				});
			},
			{ priority: priorities.highest },
		);
	}

	private _exitCaptionAtEnd(): boolean {
		const editor = this.editor;
		const selection = editor.model.selection;
		if (!selection.isCollapsed) return false;

		const position = selection.getFirstPosition();
		if (!position) return false;
		const caption = findCaptionAncestor(position.parent);
		if (!caption || position.parent !== caption || position.offset !== caption.maxOffset) return false;

		const image = caption.parent;
		const parent = image?.parent;
		if (!(image instanceof model.Element) || image.name !== IMAGE_BLOCK || !parent) return false;
		if (!editor.model.schema.checkChild(parent, 'paragraph')) return false;

		editor.model.change(writer => {
			const paragraph = writer.createElement('paragraph');
			const imageOffset = image.startOffset ?? parent.getChildIndex(image);
			writer.insert(paragraph, parent, imageOffset === null ? parent.childCount : imageOffset + 1);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});
		editor.editing.forceRender();
		return true;
	}
}

function findCaptionAncestor(node: model.Element | model.DocumentFragment | null): model.Element | null {
	let current: model.Element | model.DocumentFragment | null = node;
	while (current) {
		if (current instanceof model.Element && current.name === IMAGE_CAPTION) return current;
		current = current.parent ?? null;
	}
	return null;
}
