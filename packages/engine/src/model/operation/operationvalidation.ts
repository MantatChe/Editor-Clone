// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';
import type { SerializableNode, SerializedOperation, SerializedPosition, SerializedRange } from './serialize.js';
import { OPERATION_SERIALIZATION_VERSION } from './serialization.js';

const OPERATION_TYPES = new Set([
	'insert',
	'remove',
	'reinsert',
	'move',
	'attribute',
	'rename',
	'split',
	'merge',
	'marker',
	'rootAttribute',
	'noop',
	'detach',
]);

const NODE_TYPES = new Set(['text', 'element', 'rootElement']);
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_POSITION_PATH_LENGTH = 128;
const MAX_OPERATION_NODE_COUNT = 20_000;
const MAX_OPERATION_NODE_DEPTH = 100;
const MAX_OPERATION_TEXT_BYTES = 1024 * 1024;
const MAX_JSON_VALUE_DEPTH = 32;
const MAX_JSON_VALUE_KEYS = 20_000;

type ValidationState = {
	nodes: number;
	jsonKeys: number;
	seen: WeakSet<object>;
};

export function assertSerializedOperation(value: unknown): SerializedOperation {
	const op = expectRecord(value, 'operation');
	const type = expectString(op.__type, '__type');
	if (!OPERATION_TYPES.has(type)) invalid('unknown-type', '__type', type);
	validateSchemaVersion(op.schemaVersion);
	expectInteger(op.baseVersion, 'baseVersion', { min: -1 });

	switch (type) {
		case 'insert':
			expectPosition(op.position, 'position');
			expectNodeArray(op.nodes, 'nodes');
			expectBoolean(op.shouldReceiveAttributes, 'shouldReceiveAttributes');
			break;
		case 'remove':
		case 'reinsert':
		case 'move':
			expectPosition(op.sourcePosition, 'sourcePosition');
			expectPositiveInteger(op.howMany, 'howMany');
			expectPosition(op.targetPosition, 'targetPosition');
			break;
		case 'attribute':
			expectRange(op.range, 'range');
			expectNonEmptyString(op.key, 'key');
			expectJsonValue(op.oldValue, 'oldValue');
			expectJsonValue(op.newValue, 'newValue');
			break;
		case 'rename':
			expectPosition(op.position, 'position');
			expectNonEmptyString(op.oldName, 'oldName');
			expectNonEmptyString(op.newName, 'newName');
			break;
		case 'split':
			expectPosition(op.splitPosition, 'splitPosition');
			expectNonNegativeInteger(op.howMany, 'howMany');
			expectPosition(op.insertionPosition, 'insertionPosition');
			if (op.graveyardPosition !== undefined) expectPosition(op.graveyardPosition, 'graveyardPosition');
			break;
		case 'merge':
			expectPosition(op.sourcePosition, 'sourcePosition');
			expectNonNegativeInteger(op.howMany, 'howMany');
			expectPosition(op.targetPosition, 'targetPosition');
			expectPosition(op.deletionPosition, 'deletionPosition');
			expectPosition(op.graveyardPosition, 'graveyardPosition');
			break;
		case 'marker':
			expectNonEmptyString(op.name, 'name');
			expectNullableRange(op.oldRange, 'oldRange');
			expectNullableRange(op.newRange, 'newRange');
			expectBoolean(op.affectsData, 'affectsData');
			break;
		case 'rootAttribute':
			expectNonEmptyString(op.rootName, 'rootName');
			expectNonEmptyString(op.key, 'key');
			expectJsonValue(op.oldValue, 'oldValue');
			expectJsonValue(op.newValue, 'newValue');
			break;
		case 'noop':
			break;
		case 'detach':
			expectPosition(op.sourcePosition, 'sourcePosition');
			expectPositiveInteger(op.howMany, 'howMany');
			break;
	}

	return op as unknown as SerializedOperation;
}

function validateSchemaVersion(value: unknown): void {
	if (value === undefined) return;
	const version = expectInteger(value, 'schemaVersion', { min: 1 });
	if (version > OPERATION_SERIALIZATION_VERSION) {
		invalid('unsupported-schema-version', 'schemaVersion', version);
	}
}

export function assertSerializableNode(value: unknown): SerializableNode {
	const state: ValidationState = { nodes: 0, jsonKeys: 0, seen: new WeakSet() };
	validateNode(value, 'node', 1, state);
	return value as SerializableNode;
}

function expectNodeArray(value: unknown, path: string): void {
	if (!Array.isArray(value)) invalid('expected-array', path, value);
	if (value.length === 0) invalid('empty-nodes', path, value);
	const state: ValidationState = { nodes: 0, jsonKeys: 0, seen: new WeakSet() };
	value.forEach((node, index) => validateNode(node, `${path}[${index}]`, 1, state));
}

function validateNode(value: unknown, path: string, depth: number, state: ValidationState): void {
	if (depth > MAX_OPERATION_NODE_DEPTH) invalid('node-depth-exceeded', path, depth);
	const node = expectRecord(value, path);
	if (state.seen.has(node)) invalid('node-cycle', path);
	state.seen.add(node);
	state.nodes += 1;
	if (state.nodes > MAX_OPERATION_NODE_COUNT) invalid('node-count-exceeded', path, state.nodes);

	const nodeType = expectString(node.__nodeType, `${path}.__nodeType`);
	if (!NODE_TYPES.has(nodeType)) invalid('unknown-node-type', `${path}.__nodeType`, nodeType);
	if (nodeType === 'text') {
		const data = expectString(node.data, `${path}.data`);
		if (new TextEncoder().encode(data).length > MAX_OPERATION_TEXT_BYTES) {
			invalid('node-text-too-large', `${path}.data`);
		}
	} else {
		expectNonEmptyString(node.name, `${path}.name`);
		if (node.children !== undefined) {
			if (!Array.isArray(node.children)) invalid('expected-array', `${path}.children`, node.children);
			node.children.forEach((child, index) =>
				validateNode(child, `${path}.children[${index}]`, depth + 1, state),
			);
		}
	}

	if (node.attributes !== undefined) {
		validateAttributes(node.attributes, `${path}.attributes`, state);
	}
	state.seen.delete(node);
}

function validateAttributes(value: unknown, path: string, state: ValidationState): void {
	const attrs = expectRecord(value, path);
	for (const [key, attrValue] of Object.entries(attrs)) {
		if (!key || UNSAFE_KEYS.has(key)) invalid('unsafe-attribute-key', `${path}.${key}`, key);
		expectJsonValue(attrValue, `${path}.${key}`, 0, state);
	}
}

function expectPosition(value: unknown, path: string): SerializedPosition {
	const pos = expectRecord(value, path);
	expectNonEmptyString(pos.rootName, `${path}.rootName`);
	if (!Array.isArray(pos.path)) invalid('expected-array', `${path}.path`, pos.path);
	if (pos.path.length === 0 || pos.path.length > MAX_POSITION_PATH_LENGTH) {
		invalid('invalid-path-length', `${path}.path`, pos.path.length);
	}
	pos.path.forEach((segment, index) => {
		expectInteger(segment, `${path}.path[${index}]`, { min: 0 });
	});
	return pos as unknown as SerializedPosition;
}

function expectRange(value: unknown, path: string): SerializedRange {
	const range = expectRecord(value, path);
	expectPosition(range.start, `${path}.start`);
	expectPosition(range.end, `${path}.end`);
	return range as unknown as SerializedRange;
}

function expectNullableRange(value: unknown, path: string): void {
	if (value === null) return;
	expectRange(value, path);
}

function expectJsonValue(
	value: unknown,
	path: string,
	depth = 0,
	state: ValidationState = { nodes: 0, jsonKeys: 0, seen: new WeakSet() },
): void {
	if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
	if (typeof value === 'number') {
		if (!Number.isFinite(value)) invalid('non-finite-number', path, value);
		return;
	}
	if (depth > MAX_JSON_VALUE_DEPTH) invalid('json-depth-exceeded', path, depth);
	if (Array.isArray(value)) {
		for (let i = 0; i < value.length; i++) expectJsonValue(value[i], `${path}[${i}]`, depth + 1, state);
		return;
	}
	if (isRecord(value)) {
		if (state.seen.has(value)) invalid('json-cycle', path);
		state.seen.add(value);
		for (const [key, child] of Object.entries(value)) {
			state.jsonKeys += 1;
			if (state.jsonKeys > MAX_JSON_VALUE_KEYS) invalid('json-key-count-exceeded', path, state.jsonKeys);
			if (!key || UNSAFE_KEYS.has(key)) invalid('unsafe-json-key', `${path}.${key}`, key);
			expectJsonValue(child, `${path}.${key}`, depth + 1, state);
		}
		state.seen.delete(value);
		return;
	}
	invalid('non-json-value', path, typeof value);
}

function expectRecord(value: unknown, path: string): Record<string, unknown> {
	if (!isRecord(value)) invalid('expected-object', path, value);
	for (const key of Object.keys(value)) {
		if (UNSAFE_KEYS.has(key)) invalid('unsafe-key', `${path}.${key}`, key);
	}
	return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

function expectBoolean(value: unknown, path: string): boolean {
	if (typeof value !== 'boolean') invalid('expected-boolean', path, value);
	return value;
}

function expectString(value: unknown, path: string): string {
	if (typeof value !== 'string') invalid('expected-string', path, value);
	return value;
}

function expectNonEmptyString(value: unknown, path: string): string {
	const text = expectString(value, path);
	if (text.length === 0) invalid('empty-string', path, value);
	return text;
}

function expectPositiveInteger(value: unknown, path: string): number {
	return expectInteger(value, path, { min: 1 });
}

function expectNonNegativeInteger(value: unknown, path: string): number {
	return expectInteger(value, path, { min: 0 });
}

function expectInteger(value: unknown, path: string, options: { min: number }): number {
	if (!Number.isSafeInteger(value) || (value as number) < options.min) {
		invalid('expected-safe-integer', path, value);
	}
	return value as number;
}

function invalid(reason: string, path: string, value?: unknown): never {
	throw new EditorCloneError('engine:operation-invalid', { reason, path, value });
}
