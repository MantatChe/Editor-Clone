// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { normalizeMathDisplay, type MathDisplayMode } from './mathutils.js';

export interface MathEditorConfig {
	readonly placeholder?: string;
	readonly defaultDisplay?: MathDisplayMode;
	readonly buttonLabel?: string;
}

export interface NormalizedMathEditorConfig {
	readonly placeholder: string;
	readonly defaultDisplay: MathDisplayMode;
	readonly buttonLabel: string;
}

/** Safely reads modern math.editor options and the legacy equation_editor_config alias. */
export function readMathEditorConfig(editor: Editor): NormalizedMathEditorConfig {
	const legacy = asRecord(editor.config.get('equation_editor_config'));
	const modern = asRecord(editor.config.get('math.editor'));
	return {
		placeholder: readText(modern.placeholder) ?? readText(legacy.placeholder) ?? 'E=mc^2',
		defaultDisplay: normalizeMathDisplay(
			modern.defaultDisplay ??
				modern.default_display ??
				legacy.defaultDisplay ??
				legacy.default_display,
		),
		buttonLabel:
			readText(modern.buttonLabel) ??
			readText(modern.button_label) ??
			readText(legacy.buttonLabel) ??
			readText(legacy.button_label) ??
			'Math',
	};
}

function asRecord(value: unknown): Readonly<Record<string, unknown>> {
	return value && typeof value === 'object' && !Array.isArray(value)
		? (value as Readonly<Record<string, unknown>>)
		: {};
}

function readText(value: unknown): string | null {
	return typeof value === 'string' && value.trim() ? value.trim() : null;
}
