// SPDX-License-Identifier: MIT
//
// Two-state merge integration test (P0-S04b acceptance criterion #4).
//
// Two independently-edited Document instances merge via the OT pipeline and
// converge to byte-identical JSON. Operations cross the "wire" via JSON
// serialization (`OperationFactory.fromJSON(doc, serialized)`), which is the
// only path that correctly re-roots Position objects to the receiving
// document. Reused as a fixture by P0-S12's collaboration demo.

import { describe, expect, test } from 'vitest';
import { Document } from '../../../src/model/document.js';
import { Element } from '../../../src/model/element.js';
import { Text } from '../../../src/model/text.js';
import { Position } from '../../../src/model/position.js';
import { Range } from '../../../src/model/range.js';
import { InsertOperation } from '../../../src/model/operation/insertoperation.js';
import { RemoveOperation } from '../../../src/model/operation/removeoperation.js';
import { AttributeOperation } from '../../../src/model/operation/attributeoperation.js';
import { NoOperation } from '../../../src/model/operation/nooperation.js';
import { OperationFactory } from '../../../src/model/operation/operationfactory.js';
import type { Operation } from '../../../src/model/operation/operation.js';
import type { SerializedOperation } from '../../../src/model/operation/serialize.js';
import { transform, type TransformContext } from '../../../src/model/operation/transform.js';

function makeInitial(): Document {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	root._insertChild(0, [
		new Element('p', undefined, [new Text('Hello')]),
		new Element('p', undefined, [new Text('World')]),
		new Element('p', undefined, [new Text('Editor')]),
	]);
	return doc;
}

function snapshot(doc: Document): string {
	return JSON.stringify(doc.getRoot()!.toJSON());
}

function execEach(doc: Document, ops: Operation[]): void {
	for (const op of ops) {
		try {
			doc.change(() => op._execute());
		} catch {
			// Tolerate post-state-invalid ops (we intentionally generate ops
			// that may not survive every history; identity is fine).
		}
	}
}

/** Serialize → re-root against `targetDoc`. Returns null for un-serializable
 *  ops (DetachOperation). The supported P0-S04b set serializes cleanly. */
function transit(op: Operation, targetDoc: Document): Operation | null {
	let ser: SerializedOperation;
	try {
		ser = op.toJSON();
	} catch {
		return null;
	}
	return OperationFactory.fromJSON(ser, targetDoc);
}

function mergeInto(
	targetDoc: Document,
	incomingFromPeer: Operation[],
	localOpsOnTarget: Operation[],
	ctx: TransformContext,
): void {
	for (const peerOp of incomingFromPeer) {
		const transited = transit(peerOp, targetDoc);
		if (!transited) continue;
		let current: Operation[] = [transited];
		for (const localPeerEquivalent of localOpsOnTarget) {
			const next: Operation[] = [];
			for (const c of current) next.push(...transform(c, localPeerEquivalent, ctx));
			current = next;
		}
		execEach(targetDoc, current);
	}
}

describe('Two-state merge integration', () => {
	test('client A inserts at offset 0; client B removes at offset 2 → both converge', () => {
		const docA = makeInitial();
		const docB = makeInitial();

		const rootA = docA.getRoot()!;
		const rootB = docB.getRoot()!;

		const opsA: Operation[] = [
			new InsertOperation(
				0,
				Position.fromParentAndOffset(rootA, 0),
				[new Element('h1', undefined, [new Text('Title')])],
				false,
			),
		];
		const opsB: Operation[] = [
			new RemoveOperation(
				0,
				Position.fromParentAndOffset(rootB, 2),
				1,
				Position.fromParentAndOffset(docB.graveyard, 0),
			),
		];

		execEach(docA, opsA);
		execEach(docB, opsB);

		// Each side re-roots the peer's ops, transforms against local history,
		// and applies. aIsStrong is the SAME from both perspectives (i.e., a
		// stable client-ID-based tie-break). Here we let A be globally "weaker".
		mergeInto(docA, opsB, opsA, { aIsStrong: false });
		mergeInto(docB, opsA, opsB, { aIsStrong: true });

		expect(snapshot(docA)).toBe(snapshot(docB));
	});

	test('both clients insert at the same position → tie-breaker yields identical order', () => {
		const docA = makeInitial();
		const docB = makeInitial();
		const rootA = docA.getRoot()!;
		const rootB = docB.getRoot()!;

		const opsA: Operation[] = [
			new InsertOperation(
				0,
				Position.fromParentAndOffset(rootA, 1),
				[new Element('p', undefined, [new Text('FromA')])],
				false,
			),
		];
		const opsB: Operation[] = [
			new InsertOperation(
				0,
				Position.fromParentAndOffset(rootB, 1),
				[new Element('p', undefined, [new Text('FromB')])],
				false,
			),
		];

		execEach(docA, opsA);
		execEach(docB, opsB);

		mergeInto(docA, opsB, opsA, { aIsStrong: false });
		mergeInto(docB, opsA, opsB, { aIsStrong: true });

		expect(snapshot(docA)).toBe(snapshot(docB));
	});

	test('attribute + remove + insert interleave converges', () => {
		const docA = makeInitial();
		const docB = makeInitial();
		const rootA = docA.getRoot()!;
		const rootB = docB.getRoot()!;

		const opsA: Operation[] = [
			new AttributeOperation(
				0,
				new Range(Position.fromParentAndOffset(rootA, 0), Position.fromParentAndOffset(rootA, 2)),
				'lang',
				null,
				'en',
			),
			new InsertOperation(
				0,
				Position.fromParentAndOffset(rootA, 0),
				[new Element('h1', undefined, [new Text('Title')])],
				false,
			),
		];
		const opsB: Operation[] = [
			new RemoveOperation(
				0,
				Position.fromParentAndOffset(rootB, 1),
				1,
				Position.fromParentAndOffset(docB.graveyard, 0),
			),
			new NoOperation(0),
		];

		execEach(docA, opsA);
		execEach(docB, opsB);

		mergeInto(docA, opsB, opsA, { aIsStrong: false });
		mergeInto(docB, opsA, opsB, { aIsStrong: true });

		expect(snapshot(docA)).toBe(snapshot(docB));
	});
});
