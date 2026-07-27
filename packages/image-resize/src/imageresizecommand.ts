// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { IMAGE_HEIGHT, IMAGE_WIDTH } from './constants.js';
import { readImageResizeConfig } from './imageresizeconfig.js';
import {
	findSelectedImage,
	isImageModelElement,
	isImageResizeAllowed,
	measureContainerWidth,
	type ImageResizeEditorHost,
} from './imageresizeutils.js';
import { normalizeImageHeight, normalizeImageWidth } from './imageresizestyle.js';

export interface ResizeImageOptions {
	readonly width?: string | null;
	readonly height?: string | null;
	readonly image?: model.Element;
}

/** Persists a normalized image width on the model (single AttributeOperation batch). */
export default class ResizeImageCommand extends Command {
	override execute(options: ResizeImageOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const target = options.image ?? findSelectedImage(editor.model);
		if (!target || !isImageModelElement(target) || !isImageResizeAllowed(target)) return;

		editor.model.change(writer => {
			if (options.width === null || options.width === '') {
				if (target.hasAttribute(IMAGE_WIDTH)) writer.removeAttribute(IMAGE_WIDTH, target);
			} else if (options.width !== undefined) {
				const normalized = normalizeImageWidth(options.width);
				if (normalized) {
					const config = readImageResizeConfig(editor);
					const containerWidthPx = measureContainerWidth(editor as ImageResizeEditorHost, target);
					writer.setAttribute(
						IMAGE_WIDTH,
						clampCommandSize(normalized, config, containerWidthPx),
						target,
					);
				}
			}

			if (options.height === null || options.height === '') {
				if (target.hasAttribute(IMAGE_HEIGHT)) writer.removeAttribute(IMAGE_HEIGHT, target);
			} else if (options.height !== undefined) {
				const normalized = normalizeImageHeight(options.height);
				if (normalized) {
					writer.setAttribute(IMAGE_HEIGHT, clampMinimumSize(normalized, readImageResizeConfig(editor)), target);
				}
			}
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const target = findSelectedImage(editor.model);
		return Boolean(target && isImageResizeAllowed(target));
	}
}

function clampCommandSize(
	width: string,
	config: {
		readonly minWidthPx: number;
		readonly minWidthPercent: number;
		readonly restrictToContainer: boolean;
		readonly maxWidthPx: number | null;
	},
	containerWidthPx?: number,
): string {
	const match = /^(\d+(?:\.\d+)?)(px|%)$/i.exec(width);
	if (!match) return width;
	const amount = Number(match[1]);
	if (!Number.isFinite(amount)) return width;
	const unit = match[2]!.toLowerCase();
	if (unit === 'px') {
		let maximum = Number.POSITIVE_INFINITY;
		if (config.restrictToContainer && containerWidthPx && containerWidthPx > 0) maximum = containerWidthPx;
		if (config.maxWidthPx !== null) maximum = Math.min(maximum, config.maxWidthPx);
		return `${Math.min(maximum, Math.max(config.minWidthPx, Math.round(amount)))}px`;
	}
	const maximumPercent = config.restrictToContainer ? 100 : Number.POSITIVE_INFINITY;
	return `${Math.min(maximumPercent, Math.max(config.minWidthPercent, Math.round(amount * 10) / 10))}%`;
}

function clampMinimumSize(
	size: string,
	config: { readonly minWidthPx: number; readonly minWidthPercent: number },
): string {
	const match = /^(\d+(?:\.\d+)?)(px|%)$/i.exec(size);
	if (!match) return size;
	const amount = Number(match[1]);
	if (!Number.isFinite(amount)) return size;
	return match[2]!.toLowerCase() === 'px'
		? `${Math.max(config.minWidthPx, Math.round(amount))}px`
		: `${Math.max(config.minWidthPercent, Math.round(amount * 10) / 10)}%`;
}
