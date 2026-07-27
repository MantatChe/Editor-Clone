// SPDX-License-Identifier: MIT

import katex from 'katex';

export type MathDisplayMode = 'inline' | 'block';

export interface MathRenderOptions {
	readonly displayMode?: boolean;
}

export interface MathRenderResult {
	readonly status: 'ok' | 'error';
	readonly html: string;
	readonly text: string;
	readonly error?: string;
}

const MAX_MATH_SOURCE_LENGTH = 5000;

/** Normalizes stored TeX source while preserving meaningful TeX whitespace. */
export function normalizeMathSource(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value
		.replace(/\r\n?/g, '\n')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, '')
		.trim();
	if (!normalized) return null;
	return normalized.slice(0, MAX_MATH_SOURCE_LENGTH);
}

/** Converts arbitrary display values into the canonical command/display mode. */
export function normalizeMathDisplay(value: unknown): MathDisplayMode {
	return value === 'block' || value === true ? 'block' : 'inline';
}

/** Renders TeX to safe KaTeX HTML, returning a recoverable error payload on invalid TeX. */
export function renderMathPreview(source: string, options: MathRenderOptions = {}): MathRenderResult {
	const normalized = normalizeMathSource(source) ?? '';
	if (!normalized) {
		return errorPreview('', 'Invalid TeX: source is empty.');
	}

	try {
		return {
			status: 'ok',
			html: katex.renderToString(normalized, {
				displayMode: options.displayMode === true,
				throwOnError: true,
				strict: 'warn',
				trust: false,
				output: 'htmlAndMathml',
			}),
			text: normalized,
		};
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Invalid TeX.';
		return errorPreview(normalized, message.startsWith('Invalid TeX') ? message : `Invalid TeX: ${message}`);
	}
}

export function mathDisplayToModel(display: MathDisplayMode): 'mathInline' | 'mathBlock' {
	return display === 'block' ? 'mathBlock' : 'mathInline';
}

export function mathModelToDisplay(modelName: string): MathDisplayMode {
	return modelName === 'mathBlock' ? 'block' : 'inline';
}

export function escapeHtml(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function errorPreview(source: string, error: string): MathRenderResult {
	return {
		status: 'error',
		html: `<span class="katex-error" title="${escapeHtml(error)}">${escapeHtml(source || 'Invalid TeX')}</span>`,
		text: source,
		error,
	};
}
