// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import type { FontDropdownOption } from './fontdropdownview.js';
import type { FontNormalizer } from './fontutils.js';

export function readFontDropdownOptions(editor: Editor, path: string, normalize: FontNormalizer): FontDropdownOption[] {
	const raw = editor.config.get(path);
	if (!Array.isArray(raw)) return [];
	const options: FontDropdownOption[] = [];
	for (const item of raw) {
		if (typeof item === 'string') {
			const model = normalize(item);
			if (model) options.push({ title: model, model });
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
		options.unshift({ title: 'Default', model: null });
	}
	return options;
}
