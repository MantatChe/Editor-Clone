// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { ImageModelName } from '@editor-clone/image';
import { DEFAULT_IMAGE_STYLE_VALUE, IMAGE_STYLE } from './constants.js';
import {
	getDefinitionByName,
	getImageStyleGroup,
	normalizeImageStyleValue,
	readImageStyleDefinitions,
	readImageStyleNames,
} from './imagestyleconfig.js';
import { findSelectedImage } from './imagestyleutils.js';

export interface ImageStyleCommandExecuteOptions {
	readonly value?: string;
}

/** Applies or clears a named image style preset on the selected block image. */
export default class ImageStyleCommand extends Command {
	override execute(options: ImageStyleCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const definitions = readImageStyleDefinitions(editor);

		editor.model.change(writer => {
			const image = findSelectedImage(editor.model);
			if (!image) return;
			const applicableDefinitions = definitions.filter(definition =>
				definition.modelElements.includes(image.name as ImageModelName),
			);
			const value = normalizeImageStyleValue(options.value ?? DEFAULT_IMAGE_STYLE_VALUE, applicableDefinitions);
			const definition = getDefinitionByName(applicableDefinitions, value);

			if (value === DEFAULT_IMAGE_STYLE_VALUE || !definition) {
				writer.removeAttribute(IMAGE_STYLE, image);
				writer.setSelection(writer.createRangeOn(image));
				return;
			}

			const current = readImageStyleNames(image.getAttribute(IMAGE_STYLE), applicableDefinitions);
			if (current.includes(value)) {
				const next = current.filter(name => name !== value);
				if (next.length > 0) writer.setAttribute(IMAGE_STYLE, next.join(' '), image);
				else writer.removeAttribute(IMAGE_STYLE, image);
			} else {
					const group = getImageStyleGroup(definition);
					const next = [
						...current.filter(name => {
							const currentDefinition = getDefinitionByName(applicableDefinitions, name);
							return currentDefinition && getImageStyleGroup(currentDefinition) !== group;
						}),
						value,
				];
				writer.setAttribute(IMAGE_STYLE, next.join(' '), image);
			}
			writer.setSelection(writer.createRangeOn(image));
		});

		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const image = findSelectedImage(editor.model);
		if (!image) return false;
		return readImageStyleDefinitions(editor).some(definition =>
			definition.modelElements.includes(image.name as ImageModelName),
		);
	}

	protected _getValue(): string {
		const editor = this.editor;
		if (!editor) return DEFAULT_IMAGE_STYLE_VALUE;
		const definitions = readImageStyleDefinitions(editor);
		const image = findSelectedImage(editor.model);
		if (!image) return DEFAULT_IMAGE_STYLE_VALUE;
		const current = normalizeImageStyleValue(
			image.getAttribute(IMAGE_STYLE),
			definitions.filter(definition => definition.modelElements.includes(image.name as ImageModelName)),
		);
		return current || DEFAULT_IMAGE_STYLE_VALUE;
	}
}
