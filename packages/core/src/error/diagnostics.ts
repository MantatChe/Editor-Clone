// SPDX-License-Identifier: MIT

export type DiagnosticJsonPrimitive = string | number | boolean | null;
export type DiagnosticJsonValue =
	| DiagnosticJsonPrimitive
	| DiagnosticJsonValue[]
	| { [key: string]: DiagnosticJsonValue };

export interface DiagnosticSanitizerOptions {
	/** Preserve document-originated strings such as inserted text and attribute values. Defaults to false. */
	readonly captureDocumentText?: boolean;
	/** Maximum string length retained for non-redacted diagnostic metadata. */
	readonly maxStringLength?: number;
	/** Include stack traces in serialized errors. Defaults to false. */
	readonly includeStack?: boolean;
}

export interface DiagnosticErrorSnapshot {
	readonly name: string;
	readonly message: string;
	readonly stack?: string;
	readonly id?: string;
	readonly context?: DiagnosticJsonValue;
}

export interface DiagnosticOperationSnapshot {
	readonly type: string;
	readonly baseVersion: number;
	readonly isDocumentOperation: boolean;
	readonly commandName?: string;
	readonly payload: DiagnosticJsonValue;
}

export interface DiagnosticBugReport {
	readonly schemaVersion: 1;
	readonly reportId: string;
	readonly createdAt: string;
	readonly source: 'editor-clone';
	readonly editor: {
		readonly modelVersion: number;
		readonly rootNames: readonly string[];
		readonly markerCount: number;
	};
	readonly command?: {
		readonly name: string;
		readonly args?: DiagnosticJsonValue;
	};
	readonly selection: DiagnosticJsonValue;
	readonly recentOperations: readonly DiagnosticOperationSnapshot[];
	readonly error: DiagnosticErrorSnapshot;
	readonly context?: DiagnosticJsonValue;
}

const DEFAULT_MAX_STRING_LENGTH = 160;
const SENSITIVE_VALUE_KEYS = new Set([
	'data',
	'text',
	'body',
	'content',
	'html',
	'markdown',
	'source',
	'value',
	'oldValue',
	'newValue',
	'proposedText',
	'originalText',
]);
const SENSITIVE_CONTAINER_KEYS = new Set(['attributes', 'comments', 'children', 'nodes']);

export function serializeDiagnosticError(
	error: unknown,
	options: DiagnosticSanitizerOptions = {},
): DiagnosticErrorSnapshot {
	if (error instanceof Error) {
		const maybeWithContext = error as Error & { readonly id?: unknown; readonly context?: unknown };
		return {
			name: truncateDiagnosticString(error.name || 'Error', options),
			message: truncateDiagnosticString(error.message || 'Unknown error', options),
			...(options.includeStack && error.stack
				? { stack: truncateDiagnosticString(error.stack, { ...options, maxStringLength: 4_000 }) }
				: {}),
			...(typeof maybeWithContext.id === 'string'
				? { id: truncateDiagnosticString(maybeWithContext.id, options) }
				: {}),
			...(maybeWithContext.context !== undefined
				? { context: sanitizeDiagnosticValue(maybeWithContext.context, options) }
				: {}),
		};
	}
	return {
		name: typeof error,
		message: truncateDiagnosticString(String(error), options),
	};
}

export function sanitizeDiagnosticValue(
	value: unknown,
	options: DiagnosticSanitizerOptions = {},
	keyPath: readonly string[] = [],
): DiagnosticJsonValue {
	const currentKey = keyPath.at(-1) ?? '';
	if (value === null || typeof value === 'boolean' || typeof value === 'number') return value;
	if (typeof value === 'string') {
		const sensitiveScope = keyPath[0] === 'commandArgs' || keyPath[0] === 'context';
		if (!options.captureDocumentText && (sensitiveScope || SENSITIVE_VALUE_KEYS.has(currentKey))) {
			return { kind: 'redacted-string', length: value.length };
		}
		return truncateDiagnosticString(value, options);
	}
	if (typeof value === 'undefined') return { kind: 'undefined' };
	if (typeof value === 'bigint') return { kind: 'bigint', value: value.toString() };
	if (typeof value === 'symbol')
		return { kind: 'symbol', description: truncateDiagnosticString(String(value), options) };
	if (typeof value === 'function') return { kind: 'function' };
	if (Array.isArray(value)) {
		if (!options.captureDocumentText && SENSITIVE_CONTAINER_KEYS.has(currentKey)) {
			return value.map(item => summarizeDiagnosticValue(item, options));
		}
		return value.map((item, index) => sanitizeDiagnosticValue(item, options, [...keyPath, String(index)]));
	}
	if (!isRecord(value)) {
		return { kind: Object.prototype.toString.call(value) };
	}
	const output: { [key: string]: DiagnosticJsonValue } = {};
	for (const [key, child] of Object.entries(value)) {
		if (!options.captureDocumentText && SENSITIVE_CONTAINER_KEYS.has(key)) {
			output[key] = summarizeDiagnosticValue(child, options);
			continue;
		}
		output[key] = sanitizeDiagnosticValue(child, options, [...keyPath, key]);
	}
	return output;
}

export function sanitizeDiagnosticOperation(
	operation: {
		readonly type: string;
		readonly baseVersion: number;
		readonly isDocumentOperation: boolean;
		toJSON(): unknown;
	},
	options: DiagnosticSanitizerOptions = {},
	commandName?: string,
): DiagnosticOperationSnapshot {
	return {
		type: operation.type,
		baseVersion: operation.baseVersion,
		isDocumentOperation: operation.isDocumentOperation,
		...(commandName ? { commandName } : {}),
		payload: sanitizeDiagnosticValue(operation.toJSON(), options),
	};
}

export function summarizeDiagnosticValue(
	value: unknown,
	options: DiagnosticSanitizerOptions = {},
): DiagnosticJsonValue {
	if (value === null || typeof value === 'boolean' || typeof value === 'number') return value;
	if (typeof value === 'string') return { kind: 'string', length: value.length };
	if (typeof value === 'undefined') return { kind: 'undefined' };
	if (typeof value === 'bigint') return { kind: 'bigint', digits: value.toString().length };
	if (typeof value === 'symbol') return { kind: 'symbol' };
	if (typeof value === 'function') return { kind: 'function' };
	if (Array.isArray(value)) return { kind: 'array', length: value.length };
	if (!isRecord(value)) return { kind: Object.prototype.toString.call(value) };

	const nodeType = typeof value.__nodeType === 'string' ? value.__nodeType : undefined;
	const name = typeof value.name === 'string' ? value.name : undefined;
	const attributes = isRecord(value.attributes) ? Object.keys(value.attributes).sort() : undefined;
	const children = Array.isArray(value.children) ? value.children.length : undefined;
	return {
		kind: nodeType ? 'node' : 'object',
		...(nodeType ? { nodeType } : {}),
		...(name ? { name: truncateDiagnosticString(name, options) } : {}),
		...(attributes ? { attributeKeys: attributes.map(key => truncateDiagnosticString(key, options)) } : {}),
		...(children !== undefined ? { childCount: children } : {}),
		keys: Object.keys(value)
			.sort()
			.map(key => truncateDiagnosticString(key, options)),
	};
}

export function truncateDiagnosticString(value: string, options: DiagnosticSanitizerOptions = {}): string {
	const maxLength = options.maxStringLength ?? DEFAULT_MAX_STRING_LENGTH;
	if (value.length <= maxLength) return value;
	return `${value.slice(0, Math.max(0, maxLength - 1))}…`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object';
}
