// SPDX-License-Identifier: MIT

import type { Document } from '../document.js';
import { Range } from '../range.js';
import { Position } from '../position.js';
import { Node } from '../node.js';
import { Text } from '../text.js';
import { Element } from '../element.js';
import { assertSerializableNode } from './operationvalidation.js';

export type SerializedOperationType =
	| 'insert'
	| 'remove'
	| 'reinsert'
	| 'move'
	| 'attribute'
	| 'rename'
	| 'split'
	| 'merge'
	| 'marker'
	| 'rootAttribute'
	| 'noop'
	| 'detach';

/**
 * Stable metadata carried by every versioned serialized operation.
 *
 * `schemaVersion` is optional while reading for legacy journals that predate the
 * explicit envelope. New `Operation.toJSON()` calls always emit it.
 */
export interface SerializedOperationBase {
	__type: SerializedOperationType;
	baseVersion: number;
	schemaVersion?: number;
}

/**
 * JSON serialization shape for a position: a root-name + path tuple.
 */
export interface SerializedPosition {
	rootName: string;
	path: readonly number[];
}

/**
 * JSON serialization shape for a range.
 */
export interface SerializedRange {
	start: SerializedPosition;
	end: SerializedPosition;
}

/**
 * Union of all serialized operation payloads. `__type` discriminates.
 */
export type SerializedOperation = SerializedOperationBase &
	(
		| {
				__type: 'insert';
				position: SerializedPosition;
				nodes: SerializableNode[];
				shouldReceiveAttributes: boolean;
		  }
		| {
				__type: 'remove';
				sourcePosition: SerializedPosition;
				howMany: number;
				targetPosition: SerializedPosition;
		  }
		| {
				__type: 'reinsert';
				sourcePosition: SerializedPosition;
				howMany: number;
				targetPosition: SerializedPosition;
		  }
		| {
				__type: 'move';
				sourcePosition: SerializedPosition;
				howMany: number;
				targetPosition: SerializedPosition;
		  }
		| {
				__type: 'attribute';
				range: SerializedRange;
				key: string;
				oldValue: unknown;
				newValue: unknown;
		  }
		| { __type: 'rename'; position: SerializedPosition; oldName: string; newName: string }
		| {
				__type: 'split';
				splitPosition: SerializedPosition;
				howMany: number;
				insertionPosition: SerializedPosition;
				graveyardPosition?: SerializedPosition;
		  }
		| {
				__type: 'merge';
				sourcePosition: SerializedPosition;
				howMany: number;
				targetPosition: SerializedPosition;
				deletionPosition: SerializedPosition;
				graveyardPosition: SerializedPosition;
		  }
		| {
				__type: 'marker';
				name: string;
				oldRange: SerializedRange | null;
				newRange: SerializedRange | null;
				affectsData: boolean;
		  }
		| {
				__type: 'rootAttribute';
				rootName: string;
				key: string;
				oldValue: unknown;
				newValue: unknown;
		  }
		| { __type: 'noop' }
		| { __type: 'detach'; sourcePosition: SerializedPosition; howMany: number }
	);

export function deserializePosition(doc: Document, sp: SerializedPosition): Position {
	const root = doc.getRoot(sp.rootName);
	if (!root) throw new Error(`deserializePosition: unknown root '${sp.rootName}'`);
	return new Position(root, sp.path);
}

export function deserializeRange(doc: Document, sr: SerializedRange): Range {
	return new Range(deserializePosition(doc, sr.start), deserializePosition(doc, sr.end));
}

// --- Node <-> JSON helpers (for InsertOperation serialization) ---

export interface SerializableNode {
	__nodeType: 'text' | 'element' | 'rootElement';
	data?: string;
	name?: string;
	attributes?: Record<string, unknown>;
	children?: SerializableNode[];
}

export function nodeToJSON(node: Node): SerializableNode {
	const attrEntries = [...node.getAttributes()];
	const attrs = attrEntries.length > 0 ? Object.fromEntries(attrEntries) : undefined;
	if (node instanceof Text) {
		return { __nodeType: 'text', data: node.data, attributes: attrs };
	}
	if (node instanceof Element) {
		return {
			__nodeType: 'element',
			name: node.name,
			attributes: attrs,
			children: [...node.getChildren()].map(nodeToJSON),
		};
	}
	throw new Error('operation.serialize: unsupported node type');
}

export function nodeFromJSON(json: SerializableNode): Node {
	json = assertSerializableNode(json);
	const attrs = json.attributes ? Object.entries(json.attributes) : undefined;
	switch (json.__nodeType) {
		case 'text':
			return new Text(json.data!, attrs);
		case 'element':
			return new Element(json.name!, attrs, json.children?.map(nodeFromJSON));
		case 'rootElement':
			return new Element(json.name!, attrs, json.children?.map(nodeFromJSON));
		default:
			throw new Error(`nodeFromJSON: unknown __nodeType '${(json as { __nodeType: string }).__nodeType}'`);
	}
}

// --- Position / Range serialization helpers ---

export function positionToJSON(pos: Position): SerializedPosition {
	const root = pos.root as { rootName?: string };
	return {
		rootName: root.rootName ?? 'main',
		path: pos.path,
	};
}

export function rangeToJSON(r: Range): SerializedRange {
	return {
		start: positionToJSON(r.start),
		end: positionToJSON(r.end),
	};
}
