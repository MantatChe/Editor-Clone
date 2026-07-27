// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';
import { Element } from './element.js';
import type { MarkerCollection } from './marker.js';
import { Node } from './node.js';
import { RootElement } from './rootelement.js';
import { Text } from './text.js';
import { rangeToJSON, type SerializedRange } from './operation/serialize.js';

export const DOCUMENT_SNAPSHOT_VERSION = 1;

export type SnapshotJsonValue =
	| null
	| string
	| number
	| boolean
	| readonly SnapshotJsonValue[]
	| { readonly [key: string]: SnapshotJsonValue };

export type SnapshotAttributes = Record<string, SnapshotJsonValue>;

export interface SerializedSnapshotText {
	readonly __nodeType: 'text';
	readonly data: string;
	readonly attributes?: SnapshotAttributes;
}

export interface SerializedSnapshotElement {
	readonly __nodeType: 'element';
	readonly name: string;
	readonly attributes?: SnapshotAttributes;
	readonly children: readonly SerializedSnapshotNode[];
}

export type SerializedSnapshotNode = SerializedSnapshotText | SerializedSnapshotElement;

export interface SerializedSnapshotRoot {
	readonly __nodeType: 'rootElement';
	readonly rootName: string;
	readonly name: string;
	readonly attributes?: SnapshotAttributes;
	readonly children: readonly SerializedSnapshotNode[];
}

export interface SerializedSnapshotMarker {
	readonly name: string;
	readonly range: SerializedRange;
	readonly affectsData: boolean;
	readonly managedUsingOperations: boolean;
}

export interface DocumentSnapshot {
	readonly schemaVersion?: number;
	readonly version: number;
	readonly roots: Readonly<Record<string, SerializedSnapshotRoot>>;
	readonly markers: readonly SerializedSnapshotMarker[];
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_SNAPSHOT_NODE_COUNT = 20_000;
const MAX_SNAPSHOT_NODE_DEPTH = 100;
const MAX_JSON_VALUE_DEPTH = 32;
const MAX_JSON_VALUE_KEYS = 20_000;
const MAX_POSITION_PATH_LENGTH = 128;

type ValidationState = {
	nodes: number;
	jsonKeys: number;
	seen: WeakSet<object>;
};

export function rootToSnapshot(root: RootElement): SerializedSnapshotRoot {
	const attributes = attributesToSnapshot(root.getAttributes(), `roots.${root.rootName}.attributes`);
	return withOptionalAttributes(
		{
			__nodeType: 'rootElement' as const,
			rootName: root.rootName,
			name: root.name,
			children: [...root.getChildren()].map((child, index) =>
				nodeToSnapshot(child, `roots.${root.rootName}.children[${index}]`),
			),
		},
		attributes,
	);
}

export function nodeToSnapshot(node: Node, path = 'node'): SerializedSnapshotNode {
	const attributes = attributesToSnapshot(node.getAttributes(), `${path}.attributes`);
	if (node instanceof Text) {
		return withOptionalAttributes({ __nodeType: 'text' as const, data: node.data }, attributes);
	}
	if (node instanceof Element) {
		return withOptionalAttributes(
			{
				__nodeType: 'element' as const,
				name: node.name,
				children: [...node.getChildren()].map((child, index) =>
					nodeToSnapshot(child, `${path}.children[${index}]`),
				),
			},
			attributes,
		);
	}
	invalid('unsupported-node', path);
}

export function markersToSnapshot(markers: MarkerCollection): SerializedSnapshotMarker[] {
	const out: SerializedSnapshotMarker[] = [];
	for (const marker of markers.getAll()) {
		out.push({
			name: marker.name,
			range: rangeToJSON(marker.getRange()),
			affectsData: marker.affectsData,
			managedUsingOperations: marker.managedUsingOperations,
		});
	}
	out.sort((a, b) => a.name.localeCompare(b.name));
	return out;
}

export function hydrateRootFromSnapshot(root: RootElement, serialized: SerializedSnapshotRoot): void {
	root._clearAttributes();
	if (root.childCount > 0) root._removeChildren(0, root.childCount);
	applyAttributes(root, serialized.attributes);
	const children = serialized.children.map(child => nodeFromSnapshot(child));
	if (children.length > 0) root._insertChild(0, children);
}

export function nodeFromSnapshot(serialized: SerializedSnapshotNode): Node {
	switch (serialized.__nodeType) {
		case 'text':
			return new Text(serialized.data, serialized.attributes);
		case 'element':
			return new Element(serialized.name, serialized.attributes, serialized.children.map(nodeFromSnapshot));
	}
}

export function assertDocumentSnapshot(value: unknown): DocumentSnapshot {
	const snapshot = expectRecord(value, 'snapshot');
	validateSchemaVersion(snapshot.schemaVersion);
	expectInteger(snapshot.version, 'version', { min: 0 });
	const roots = expectRecord(snapshot.roots, 'roots');
	const state: ValidationState = { nodes: 0, jsonKeys: 0, seen: new WeakSet() };
	for (const [rootName, rootValue] of Object.entries(roots)) {
		expectSafeKey(rootName, `roots.${rootName}`);
		if (rootName.length === 0) invalid('empty-root-name', 'roots');
		validateRoot(rootValue, `roots.${rootName}`, rootName, state);
	}
	const markers = snapshot.markers === undefined ? [] : expectArray(snapshot.markers, 'markers');
	const markerNames = new Set<string>();
	markers.forEach((marker, index) => {
		validateMarker(marker, `markers[${index}]`);
		const name = (marker as { name: string }).name;
		if (markerNames.has(name)) invalid('duplicate-marker', `markers[${index}].name`, name);
		markerNames.add(name);
	});
	return {
		schemaVersion: snapshot.schemaVersion as number | undefined,
		version: snapshot.version as number,
		roots: roots as unknown as Record<string, SerializedSnapshotRoot>,
		markers: markers as unknown as SerializedSnapshotMarker[],
	};
}

function validateSchemaVersion(value: unknown): void {
	if (value === undefined) return;
	const version = expectInteger(value, 'schemaVersion', { min: 1 });
	if (version > DOCUMENT_SNAPSHOT_VERSION) {
		invalid('unsupported-schema-version', 'schemaVersion', version);
	}
}

function validateRoot(value: unknown, path: string, expectedRootName: string, state: ValidationState): void {
	const root = expectRecord(value, path);
	const nodeType = expectString(root.__nodeType, `${path}.__nodeType`);
	if (nodeType !== 'rootElement') invalid('expected-root-element', `${path}.__nodeType`, nodeType);
	const rootName = expectNonEmptyString(root.rootName, `${path}.rootName`);
	if (rootName !== expectedRootName) invalid('root-name-mismatch', `${path}.rootName`, rootName);
	expectNonEmptyString(root.name, `${path}.name`);
	validateAttributes(root.attributes, `${path}.attributes`, state);
	validateChildren(root.children, `${path}.children`, 1, state);
}

function validateNode(value: unknown, path: string, depth: number, state: ValidationState): void {
	if (depth > MAX_SNAPSHOT_NODE_DEPTH) invalid('node-depth-exceeded', path, depth);
	const node = expectRecord(value, path);
	if (state.seen.has(node)) invalid('node-cycle', path);
	state.seen.add(node);
	state.nodes += 1;
	if (state.nodes > MAX_SNAPSHOT_NODE_COUNT) invalid('node-count-exceeded', path, state.nodes);

	const nodeType = expectString(node.__nodeType, `${path}.__nodeType`);
	switch (nodeType) {
		case 'text':
			expectString(node.data, `${path}.data`);
			validateAttributes(node.attributes, `${path}.attributes`, state);
			break;
		case 'element':
			expectNonEmptyString(node.name, `${path}.name`);
			validateAttributes(node.attributes, `${path}.attributes`, state);
			validateChildren(node.children, `${path}.children`, depth + 1, state);
			break;
		default:
			invalid('unknown-node-type', `${path}.__nodeType`, nodeType);
	}
	state.seen.delete(node);
}

function validateChildren(value: unknown, path: string, depth: number, state: ValidationState): void {
	const children = expectArray(value, path);
	children.forEach((child, index) => validateNode(child, `${path}[${index}]`, depth, state));
}

function validateMarker(value: unknown, path: string): void {
	const marker = expectRecord(value, path);
	expectNonEmptyString(marker.name, `${path}.name`);
	validateRange(marker.range, `${path}.range`);
	expectBoolean(marker.affectsData, `${path}.affectsData`);
	expectBoolean(marker.managedUsingOperations, `${path}.managedUsingOperations`);
}

function validateRange(value: unknown, path: string): void {
	const range = expectRecord(value, path);
	validatePosition(range.start, `${path}.start`);
	validatePosition(range.end, `${path}.end`);
}

function validatePosition(value: unknown, path: string): void {
	const position = expectRecord(value, path);
	expectNonEmptyString(position.rootName, `${path}.rootName`);
	const segments = expectArray(position.path, `${path}.path`);
	if (segments.length === 0 || segments.length > MAX_POSITION_PATH_LENGTH) {
		invalid('invalid-path-length', `${path}.path`, segments.length);
	}
	segments.forEach((segment, index) => {
		expectInteger(segment, `${path}.path[${index}]`, { min: 0 });
	});
}

function attributesToSnapshot(entries: Iterable<[string, unknown]>, path: string): SnapshotAttributes | undefined {
	const out: SnapshotAttributes = {};
	let hasAttributes = false;
	const state: ValidationState = { nodes: 0, jsonKeys: 0, seen: new WeakSet() };
	for (const [key, value] of entries) {
		if (!key || UNSAFE_KEYS.has(key)) invalid('unsafe-attribute-key', `${path}.${key}`, key);
		expectJsonValue(value, `${path}.${key}`, 0, state);
		out[key] = value as SnapshotJsonValue;
		hasAttributes = true;
	}
	return hasAttributes ? out : undefined;
}

function applyAttributes(node: Node, attributes: SnapshotAttributes | undefined): void {
	if (!attributes) return;
	for (const [key, value] of Object.entries(attributes)) node._setAttribute(key, value);
}

function validateAttributes(value: unknown, path: string, state: ValidationState): void {
	if (value === undefined) return;
	const attrs = expectRecord(value, path);
	for (const [key, attrValue] of Object.entries(attrs)) {
		if (!key || UNSAFE_KEYS.has(key)) invalid('unsafe-attribute-key', `${path}.${key}`, key);
		expectJsonValue(attrValue, `${path}.${key}`, 0, state);
	}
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

function withOptionalAttributes<T extends object>(base: T, attributes: SnapshotAttributes | undefined): T {
	return attributes ? { ...base, attributes } : base;
}

function expectRecord(value: unknown, path: string): Record<string, unknown> {
	if (!isRecord(value)) invalid('expected-object', path, value);
	for (const key of Object.keys(value)) expectSafeKey(key, `${path}.${key}`);
	return value;
}

function expectSafeKey(key: string, path: string): void {
	if (UNSAFE_KEYS.has(key)) invalid('unsafe-key', path, key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

function expectArray(value: unknown, path: string): unknown[] {
	if (!Array.isArray(value)) invalid('expected-array', path, value);
	return value;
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

function expectInteger(value: unknown, path: string, options: { min: number }): number {
	if (!Number.isSafeInteger(value) || (value as number) < options.min) {
		invalid('expected-safe-integer', path, value);
	}
	return value as number;
}

function invalid(reason: string, path: string, value?: unknown): never {
	throw new EditorCloneError('engine:snapshot-invalid', { reason, path, value });
}
