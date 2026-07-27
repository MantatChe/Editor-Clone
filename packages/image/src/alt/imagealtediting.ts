// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { isWidgetViewElement } from '@editor-clone/widget';
import { IMAGE_ALT, IMAGE_BLOCK, IMAGE_INLINE, IMAGE_SRC } from '../constants.js';
import ImageEditing from '../imageediting.js';
import { readImageAltConfig } from './imagealtconfig.js';
import ImageAltTextCommand from './imagealttextcommand.js';
import { findSelectedImage, isMissingAltText } from './imagealtutils.js';

export const IMAGE_MISSING_ALT_ATTR = 'data-editor-clone-missing-alt';

/** Registers image alt command and optional missing-alt editing markers. */
export default class ImageAltEditing extends Plugin {
	static override readonly pluginName = 'ImageAltEditing';
	static override readonly requires = [ImageEditing];

	private _markedWidget: view.ViewElement | null = null;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			image: {
				alt: {
					warnOnMissing: false,
				},
			},
		});

		editor.addCommand('imageAltText', new ImageAltTextCommand());

		this.listenTo(editor.model.selection, 'change:range', () => this._syncMissingAltWarnings());
		this.listenTo(editor.model, 'change:data', (_evt, ...args) => {
			if (this._shouldSyncForChange(args[0] as model.ChangeDataPayload | undefined)) {
				this._syncMissingAltWarnings();
			}
		});
	}

	private _syncMissingAltWarnings(): void {
		if (!readImageAltConfig(this.editor).warnOnMissing) {
			this._clearTrackedMissingAltMarker();
			return;
		}

		const selected = findSelectedImage(this.editor.model);
		if (!selected || !isMissingAltText(selected)) {
			this._clearTrackedMissingAltMarker();
			return;
		}

		const widget = this.editor.editing.mapper.toViewElement(selected);
		if (widget instanceof view.ViewElement) {
			if (this._markedWidget === widget && widget.getAttribute(IMAGE_MISSING_ALT_ATTR) === 'true') return;
			this._clearTrackedMissingAltMarker();
			this.editor.editing.view.change(writer => {
				writer.setAttribute(widget, IMAGE_MISSING_ALT_ATTR, 'true');
			});
			this._markedWidget = widget;
		}
	}

	private _clearTrackedMissingAltMarker(): void {
		const widget = this._markedWidget;
		if (!widget) return;
		this._markedWidget = null;
		this.editor.editing.view.change(writer => {
			if (widget.getAttribute(IMAGE_MISSING_ALT_ATTR) !== undefined) {
				writer.removeAttribute(widget, IMAGE_MISSING_ALT_ATTR);
			}
		});
	}

	private _shouldSyncForChange(payload: model.ChangeDataPayload | undefined): boolean {
		if (this._markedWidget) return true;
		if (!payload || payload.isDocumentReset) return true;
		return payload.changes.some(
			change =>
				('name' in change && (change.name === IMAGE_BLOCK || change.name === IMAGE_INLINE)) ||
				('key' in change && (change.key === IMAGE_SRC || change.key === IMAGE_ALT)),
		);
	}
}

export function isImageWidgetWithMissingAlt(element: view.ViewElement): boolean {
	return isWidgetViewElement(element) && element.getAttribute(IMAGE_MISSING_ALT_ATTR) === 'true';
}
