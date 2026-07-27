// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { ButtonView } from '@editor-clone/ui';
import { getEditorUI } from '@editor-clone/paragraph';
import ImageCaptionEditing from './imagecaptionediting.js';
import { IMAGE_CAPTION_ICON_SVG } from './imagecaptionicons.js';
import { IMAGE_CAPTION } from './constants.js';

/** Registers the image caption toolbar toggle. */
export default class ImageCaptionUI extends Plugin {
	static override readonly pluginName = 'ImageCaptionUI';
	static override readonly requires = [ImageCaptionEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get('toggleImageCaption');
		if (!ui || !command) return;

		ui.componentFactory.add('toggleImageCaption', locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Image caption');
			button.set({
				label,
				icon: IMAGE_CAPTION_ICON_SVG,
				tooltip: label,
				isToggleable: true,
				class: 'ck-image-caption-button',
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				const text = globalThis.prompt?.('Caption text (used when adding)', '') ?? '';
				editor.execute('toggleImageCaption', text ? { text } : {});
				editor.editing.forceRender();
				focusCaptionOrEditable(editor, ui);
				queueMicrotask(() => focusCaptionOrEditable(editor, ui));
			});
			return button;
		});
	}
}

function focusCaptionOrEditable(editor: import('@editor-clone/core').Editor, ui: object): void {
	const editable = getEditableDomElement(ui);
	const captionElement = findSelectedCaptionDomElement(editor, editable);
	if (captionElement) {
		captionElement.focus();
		return;
	}
	editable?.focus();
}

function findSelectedCaptionDomElement(
	editor: import('@editor-clone/core').Editor,
	editable: HTMLElement | null,
): HTMLElement | null {
	const caption = findSelectedCaptionModelElement(editor.model.selection);
	if (!caption) return null;
	const viewElement = editor.editing.mapper.toViewElement(caption);
	if (!viewElement) return null;
	const renderer = (
		editor.editing.view as { _getRenderer?: () => { readonly domConverter: view.DomConverter } | null }
	)._getRenderer?.();
	const dom = renderer?.domConverter.viewToDom(viewElement);
	if (dom instanceof HTMLElement && dom.isConnected) return dom;
	return editable?.querySelector<HTMLElement>('figcaption[contenteditable="true"]') ?? null;
}

function findSelectedCaptionModelElement(selection: model.DocumentSelection): model.Element | null {
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element && selected.name === IMAGE_CAPTION) return selected;
	const position = selection.getFirstPosition();
	let parent: model.Node | model.DocumentFragment | null = position?.parent ?? null;
	while (parent) {
		if (parent instanceof model.Element && parent.name === IMAGE_CAPTION) return parent;
		parent = parent instanceof model.Element ? parent.parent : null;
	}
	return null;
}

function getEditableDomElement(ui: object): HTMLElement | null {
	return (
		(ui as { view?: { editableView?: { element?: HTMLElement | null } } }).view?.editableView?.element ?? null
	);
}
