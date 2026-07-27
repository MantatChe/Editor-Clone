// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { EditorCloneError } from '@editor-clone/utils';
import { Document } from '../../src/model/document.js';
import { Text } from '../../src/model/text.js';
import { Position } from '../../src/model/position.js';
import { InsertOperation } from '../../src/model/operation/insertoperation.js';
import { OperationFactory } from '../../src/model/operation/operationfactory.js';
import { OPERATION_SERIALIZATION_VERSION } from '../../src/model/operation/serialization.js';

function createDoc(): Document {
	const doc = new Document();
	doc.createRoot('$root', 'main');
	return doc;
}

function expectInvalidOperation(fn: () => unknown): EditorCloneError {
	try {
		fn();
	} catch (error) {
		expect(error).toBeInstanceOf(EditorCloneError);
		expect((error as EditorCloneError).id).toBe('engine:operation-invalid');
		return error as EditorCloneError;
	}
	throw new Error('Expected OperationFactory.fromJSON() to reject invalid input');
}

function createSerializedInsert(doc: Document): ReturnType<InsertOperation['toJSON']> {
	const root = doc.getRoot('main')!;
	return new InsertOperation(0, Position.fromParentAndOffset(root, 0), [new Text('ok')], false).toJSON();
}

describe('OperationFactory runtime validation', () => {
	it('emits the explicit operation serialization schema version', () => {
		const doc = createDoc();
		const json = createSerializedInsert(doc);

		expect(json.schemaVersion).toBe(OPERATION_SERIALIZATION_VERSION);
	});

	it('still accepts a valid serialized insert operation', () => {
		const doc = createDoc();
		const json = createSerializedInsert(doc);

		const restored = OperationFactory.fromJSON(json, doc) as InsertOperation;

		expect(restored.type).toBe('insert');
		expect((restored.nodes[0] as Text).data).toBe('ok');
	});

	it('accepts legacy serialized operations without a schema version', () => {
		const doc = createDoc();
		const legacyJson = createSerializedInsert(doc);
		delete legacyJson.schemaVersion;

		const restored = OperationFactory.fromJSON(legacyJson, doc) as InsertOperation;

		expect(restored.type).toBe('insert');
		expect((restored.nodes[0] as Text).data).toBe('ok');
	});

	it('rejects unsupported future schema versions without constructing operations', () => {
		const doc = createDoc();
		const json = {
			...createSerializedInsert(doc),
			schemaVersion: OPERATION_SERIALIZATION_VERSION + 1,
		};

		const error = expectInvalidOperation(() => OperationFactory.fromJSON(json, doc));

		expect(error.context).toMatchObject({
			reason: 'unsupported-schema-version',
			path: 'schemaVersion',
			value: OPERATION_SERIALIZATION_VERSION + 1,
		});
	});

	it('rejects non-object and unknown operation types', () => {
		const doc = createDoc();
		expectInvalidOperation(() => OperationFactory.fromJSON(null, doc));
		const error = expectInvalidOperation(() =>
			OperationFactory.fromJSON(
				{ __type: 'evil', schemaVersion: OPERATION_SERIALIZATION_VERSION, baseVersion: 0 },
				doc,
			),
		);
		expect(error.context).toMatchObject({ reason: 'unknown-type', path: '__type', value: 'evil' });
	});

	it('rejects malformed numeric and position fields', () => {
		const doc = createDoc();
		expectInvalidOperation(() =>
			OperationFactory.fromJSON(
				{
					__type: 'remove',
					baseVersion: Number.NaN,
					sourcePosition: { rootName: 'main', path: [0] },
					howMany: 1,
					targetPosition: { rootName: '$graveyard', path: [0] },
				},
				doc,
			),
		);
		expectInvalidOperation(() =>
			OperationFactory.fromJSON(
				{
					__type: 'remove',
					baseVersion: 0,
					sourcePosition: { rootName: 'main', path: [] },
					howMany: 1,
					targetPosition: { rootName: '$graveyard', path: [0] },
				},
				doc,
			),
		);
		expectInvalidOperation(() =>
			OperationFactory.fromJSON(
				{
					__type: 'remove',
					baseVersion: 0,
					sourcePosition: { rootName: 'main', path: [0] },
					howMany: '1',
					targetPosition: { rootName: '$graveyard', path: [0] },
				},
				doc,
			),
		);
	});

	it('rejects insert nodes with excessive depth before recursive construction', () => {
		const doc = createDoc();
		let node: unknown = { __nodeType: 'text', data: 'x' };
		for (let i = 0; i < 105; i++) {
			node = { __nodeType: 'element', name: 'span', children: [node] };
		}

		expectInvalidOperation(() =>
			OperationFactory.fromJSON(
				{
					__type: 'insert',
					baseVersion: 0,
					position: { rootName: 'main', path: [0] },
					nodes: [node],
					shouldReceiveAttributes: false,
				},
				doc,
			),
		);
	});
});
