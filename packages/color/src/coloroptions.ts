// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { normalizeCssColor, type StringAttributeNormalizer } from './colorutils.js';

export interface ColorDropdownOption {
	readonly title: string;
	readonly model: string | null;
}

export function readColorPickerFormat(editor: Editor, path: string): string | undefined {
	const format = editor.config.get(`${path}.colorPicker.format`);
	return typeof format === 'string' ? format : undefined;
}

export const DEFAULT_FONT_COLOR_OPTIONS: ColorDropdownOption[] = [
	{ title: 'Automatic', model: null },
	{ title: 'Red', model: '#ff0000' },
	{ title: 'Orange', model: '#ff9900' },
	{ title: 'Yellow', model: '#ffff00' },
	{ title: 'Green', model: '#008000' },
	{ title: 'Blue', model: '#0000ff' },
	{ title: 'Purple', model: '#800080' },
	{ title: 'Black', model: '#000000' },
];

export const DEFAULT_BACKGROUND_COLOR_OPTIONS: ColorDropdownOption[] = [
	{ title: 'Automatic', model: null },
	{ title: 'Yellow', model: '#ffff00' },
	{ title: 'Green', model: '#ccffcc' },
	{ title: 'Pink', model: '#ffccff' },
	{ title: 'Blue', model: '#ccffff' },
	{ title: 'Gray', model: '#eeeeee' },
];

export function readColorDropdownOptions(
	editor: Editor,
	path: string,
	normalize: StringAttributeNormalizer = normalizeCssColor,
): ColorDropdownOption[] {
	const raw = editor.config.get(path);
	if (!Array.isArray(raw)) return [];
	const options: ColorDropdownOption[] = [];
	for (const item of raw) {
		if (typeof item === 'string') {
			const model = normalize(item);
			if (model) options.push({ title: item, model });
			continue;
		}
		if (item && typeof item === 'object') {
			const record = item as Record<string, unknown>;
			const model = record.model == null ? null : normalize(record.model);
			if (record.model != null && !model) continue;
			options.push({
				title: typeof record.title === 'string' ? record.title : (model ?? 'Default'),
				model,
			});
		}
	}
	if (!options.some(option => option.model === null)) {
		options.unshift({ title: 'Automatic', model: null });
	}
	return options;
}
