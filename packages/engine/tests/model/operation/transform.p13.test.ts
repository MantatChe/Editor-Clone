// SPDX-License-Identifier: MIT

import { describe, expect, test } from 'vitest';

import { Document } from '../../../src/model/document.js';
import { Element } from '../../../src/model/element.js';
import { Position } from '../../../src/model/position.js';
import { Range } from '../../../src/model/range.js';
import { Text } from '../../../src/model/text.js';
import { AttributeOperation } from '../../../src/model/operation/attributeoperation.js';
import { DetachOperation } from '../../../src/model/operation/detachoperation.js';
import { InsertOperation } from '../../../src/model/operation/insertoperation.js';
import { MarkerOperation } from '../../../src/model/operation/markeroperation.js';
import { MergeOperation } from '../../../src/model/operation/mergeoperation.js';
import { MoveOperation } from '../../../src/model/operation/moveoperation.js';
import { NoOperation } from '../../../src/model/operation/nooperation.js';
import type { Operation } from '../../../src/model/operation/operation.js';
import { ReinsertOperation } from '../../../src/model/operation/reinsertoperation.js';
import { RemoveOperation } from '../../../src/model/operation/removeoperation.js';
import { RenameOperation } from '../../../src/model/operation/renameoperation.js';
import { RootAttributeOperation } from '../../../src/model/operation/rootattributeoperation.js';
import { SplitOperation } from '../../../src/model/operation/splitoperation.js';
import { _handlerCount, transform, type TransformContext } from '../../../src/model/operation/transform.js';

const STRONG: TransformContext = { aIsStrong: true };
const WEAK: TransformContext = { aIsStrong: false };

function makeFixture(): { doc: Document; root: Element } {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	const container = new Element('container', undefined, [new Text('ab'), new Element('inner')]);
	const left = new Element('mergeBox', undefined, [new Text('L')]);
	const right = new Element('mergeBox', undefined, [new Text('R')]);
	root._insertChild(0, [
		new Element('p', { id: 'a' }),
		new Element('p', { id: 'b' }),
		new Element('p', { id: 'c' }),
		new Element('p', { id: 'd' }),
		container,
		left,
		right,
		new Element('p', { id: 'tail' }),
	]);
	return { doc, root };
}

function pos(parent: Element, offset: number): Position {
	return Position.fromParentAndOffset(parent, offset);
}

function supportedOps(doc: Document, root: Element): Operation[] {
	const graveEnd = Position.fromParentAndOffset(doc.graveyard, doc.graveyard.maxOffset);
	const range = new Range(pos(root, 1), pos(root, 3));
	const container = root.getChild(4) as Element;
	return [
		new InsertOperation(1, pos(root, 1), [new Element('inserted')], false),
		new RemoveOperation(1, pos(root, 2), 1, graveEnd),
		new ReinsertOperation(1, pos(root, 0), 1, pos(root, 3)),
		new MoveOperation(1, pos(root, 0), 1, pos(root, 3)),
		new AttributeOperation(1, range, 'lang', null, 'en'),
		new RenameOperation(1, pos(root, 1), 'p', 'heading1'),
		new SplitOperation(1, pos(container, 1), container.maxOffset - 1, pos(root, 5), graveEnd),
		new MergeOperation(1, pos(root, 6), 1, pos(root.getChild(5) as Element, 1), pos(root, 6), graveEnd),
		new MarkerOperation(1, 'comment:1', null, range, true, doc.markers),
		new RootAttributeOperation(1, root, 'language', null, 'en'),
		new NoOperation(1),
		new DetachOperation(1, pos(root, 3), 1),
	];
}

describe('P13-S01 OT matrix coverage', () => {
	test('every operation pair has a registered handler', () => {
		const { doc, root } = makeFixture();
		const ops = supportedOps(doc, root);

		for (const a of ops) {
			for (const b of ops) {
				expect(
					() => transform(a, b, STRONG),
					`${a.type} × ${b.type} should not throw NotYetImplementedError`,
				).not.toThrow();
			}
		}

		expect(_handlerCount()).toBe(144);
	});

	test('move follows concurrent insertions at its source and target positions', () => {
		const { root } = makeFixture();
		const move = new MoveOperation(1, pos(root, 1), 1, pos(root, 4));
		const insert = new InsertOperation(1, pos(root, 0), [new Element('intro'), new Element('lead')], false);

		const [moved] = transform(move, insert, STRONG) as [MoveOperation];

		expect(moved.sourcePosition.offset).toBe(3);
		expect(moved.targetPosition.offset).toBe(6);
	});

	test('rename follows an element moved by the peer operation', () => {
		const { root } = makeFixture();
		const rename = new RenameOperation(1, pos(root, 1), 'p', 'heading2');
		const move = new MoveOperation(1, pos(root, 1), 1, pos(root, 4));

		const [renamed] = transform(rename, move, STRONG) as [RenameOperation];

		expect(renamed.position.offset).toBe(3);
		expect(renamed.newName).toBe('heading2');
	});

	test('rename becomes noop when the target element is concurrently removed', () => {
		const { doc, root } = makeFixture();
		const rename = new RenameOperation(1, pos(root, 2), 'p', 'heading3');
		const remove = new RemoveOperation(1, pos(root, 1), 2, pos(doc.graveyard, 0));

		const [result] = transform(rename, remove, STRONG);

		expect(result!.type).toBe('noop');
	});

	test('root attribute conflicts are tie-broken by client strength', () => {
		const { root } = makeFixture();
		const a = new RootAttributeOperation(1, root, 'lang', null, 'en');
		const b = new RootAttributeOperation(1, root, 'lang', null, 'fr');

		expect(transform(a, b, STRONG)[0]!.type).toBe('rootAttribute');
		expect(transform(a, b, WEAK)[0]!.type).toBe('noop');
	});

	test('split moves positions in the split tail into the new sibling', () => {
		const { doc, root } = makeFixture();
		const container = root.getChild(4) as Element;
		const marker = new MarkerOperation(
			1,
			'comment:tail',
			null,
			new Range(pos(container, 2), pos(container, 3)),
			true,
			doc.markers,
		);
		const split = new SplitOperation(1, pos(container, 1), container.maxOffset - 1, pos(root, 5));

		const [shifted] = transform(marker, split, STRONG) as [MarkerOperation];

		expect(shifted.newRange!.start.path).toEqual([5, 1]);
		expect(shifted.newRange!.end.path).toEqual([5, 2]);
	});

	test('merge maps marker positions from the right element into the left element', () => {
		const { doc, root } = makeFixture();
		const right = root.getChild(6) as Element;
		const marker = new MarkerOperation(
			1,
			'comment:right',
			null,
			new Range(pos(right, 0), pos(right, 1)),
			true,
			doc.markers,
		);
		const merge = new MergeOperation(
			1,
			pos(root, 6),
			1,
			pos(root.getChild(5) as Element, 1),
			pos(root, 6),
			pos(doc.graveyard, 0),
		);

		const [shifted] = transform(marker, merge, STRONG) as [MarkerOperation];

		expect(shifted.newRange!.start.path).toEqual([5, 1]);
		expect(shifted.newRange!.end.path).toEqual([5, 2]);
	});
});
