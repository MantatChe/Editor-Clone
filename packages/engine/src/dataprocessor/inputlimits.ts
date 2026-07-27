// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';
import type { ViewDocumentFragment } from '../view/documentfragment.js';
import type ViewElement from '../view/element.js';
import type ViewNode from '../view/node.js';

export interface DataInputLimits {
	/** Maximum UTF-8 bytes accepted by setData()/toView() before sanitize/parse. */
	readonly maxInputBytes: number;
	/** Maximum element count observed in the raw HTML scan and sanitized view tree. */
	readonly maxHtmlNodes: number;
	/** Maximum element nesting depth accepted during raw scan and sanitized view traversal. */
	readonly maxTreeDepth: number;
}

export type DataInputLimitOverrides = Partial<DataInputLimits>;

export const DEFAULT_DATA_INPUT_LIMITS: DataInputLimits = Object.freeze({
	maxInputBytes: 6 * 1024 * 1024,
	maxHtmlNodes: 20_000,
	maxTreeDepth: 100,
});

const VOID_TAGS = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'param',
	'source',
	'track',
	'wbr',
]);

const UNSAFE_INPUT_LIMIT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function normalizeDataInputLimits(overrides?: DataInputLimitOverrides | null): DataInputLimits {
	if (overrides === undefined || overrides === null) return DEFAULT_DATA_INPUT_LIMITS;
	if (!isRecord(overrides)) {
		throw new EditorCloneError('engine:data-input-invalid-limit', { reason: 'non-object' });
	}
	for (const key of Object.keys(overrides)) {
		if (UNSAFE_INPUT_LIMIT_KEYS.has(key)) {
			throw new EditorCloneError('engine:data-input-invalid-limit', { key });
		}
	}
	return Object.freeze({
		maxInputBytes: normalizePositiveInteger(
			overrides.maxInputBytes,
			DEFAULT_DATA_INPUT_LIMITS.maxInputBytes,
			'maxInputBytes',
		),
		maxHtmlNodes: normalizePositiveInteger(
			overrides.maxHtmlNodes,
			DEFAULT_DATA_INPUT_LIMITS.maxHtmlNodes,
			'maxHtmlNodes',
		),
		maxTreeDepth: normalizePositiveInteger(
			overrides.maxTreeDepth,
			DEFAULT_DATA_INPUT_LIMITS.maxTreeDepth,
			'maxTreeDepth',
		),
	});
}

export function assertStringSizeWithinLimit(
	value: string,
	maxBytes: number,
	context: { kind: string; errorId?: string } = { kind: 'data' },
): void {
	const bytes = utf8ByteLength(value);
	if (bytes > maxBytes) {
		throw new EditorCloneError(context.errorId ?? 'engine:data-input-too-large', {
			kind: context.kind,
			bytes,
			maxBytes,
		});
	}
}

export function assertHtmlInputWithinLimits(html: string, limits: DataInputLimits): void {
	assertStringSizeWithinLimit(html, limits.maxInputBytes, { kind: 'html' });
	assertRawHtmlComplexityWithinLimits(html, limits);
}

export function assertViewFragmentWithinLimits(fragment: ViewDocumentFragment, limits: DataInputLimits): void {
	let nodes = 0;
	const stack: Array<{ node: ViewNode; depth: number }> = [];
	for (const child of fragment.getChildren()) {
		stack.push({ node: child, depth: 1 });
	}

	while (stack.length > 0) {
		const { node, depth } = stack.pop()!;
		nodes += 1;
		if (nodes > limits.maxHtmlNodes) {
			throw new EditorCloneError('engine:data-input-too-complex', {
				kind: 'view-nodes',
				nodes,
				maxHtmlNodes: limits.maxHtmlNodes,
			});
		}
		if (depth > limits.maxTreeDepth) {
			throw new EditorCloneError('engine:data-input-too-complex', {
				kind: 'view-depth',
				depth,
				maxTreeDepth: limits.maxTreeDepth,
			});
		}
		if (hasChildren(node)) {
			for (const child of node.getChildren()) {
				stack.push({ node: child, depth: depth + 1 });
			}
		}
	}
}

function assertRawHtmlComplexityWithinLimits(html: string, limits: DataInputLimits): void {
	let nodes = 0;
	let depth = 0;
	const tagPattern = /<\s*(\/)?\s*([a-zA-Z][a-zA-Z0-9:-]*)(?:\s[^<>]*)?>/g;
	let match: RegExpExecArray | null;
	while ((match = tagPattern.exec(html))) {
		const closing = match[1] === '/';
		const tagName = match[2]!.toLowerCase();
		const raw = match[0];
		const selfClosing = /\/\s*>$/.test(raw) || VOID_TAGS.has(tagName);
		if (closing) {
			depth = Math.max(0, depth - 1);
			continue;
		}

		nodes += 1;
		if (nodes > limits.maxHtmlNodes) {
			throw new EditorCloneError('engine:data-input-too-complex', {
				kind: 'html-elements',
				nodes,
				maxHtmlNodes: limits.maxHtmlNodes,
			});
		}
		if (!selfClosing) {
			depth += 1;
			if (depth > limits.maxTreeDepth) {
				throw new EditorCloneError('engine:data-input-too-complex', {
					kind: 'html-depth',
					depth,
					maxTreeDepth: limits.maxTreeDepth,
				});
			}
		}
	}
}

function utf8ByteLength(value: string): number {
	return new TextEncoder().encode(value).length;
}

function normalizePositiveInteger(value: unknown, fallback: number, key: keyof DataInputLimits): number {
	if (value === undefined) return fallback;
	if (!Number.isSafeInteger(value) || (value as number) < 1) {
		throw new EditorCloneError('engine:data-input-invalid-limit', { key, value });
	}
	return value as number;
}

function hasChildren(node: ViewNode): node is ViewElement {
	return typeof (node as ViewElement).getChildren === 'function';
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}
