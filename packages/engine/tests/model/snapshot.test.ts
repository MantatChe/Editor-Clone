// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { EditorCloneError } from '@editor-clone/utils';
import {
	DOCUMENT_SNAPSHOT_VERSION,
	Document,
	Element,
	Position,
	Range,
	Text,
	type DocumentSnapshot,
} from '../../src/model/index.js';
import type { SerializedOperation } from '../../src/model/operation/serialize.js';

function canonicalSnapshot(doc: Document): unknown {
	return JSON.parse(JSON.stringify(doc.toSnapshot()));
}

function expectInvalidSnapshot(fn: () => unknown): EditorCloneError {
	try {
		fn();
	} catch (error) {
		expect(error).toBeInstanceOf(EditorCloneError);
		expect((error as EditorCloneError).id).toBe('engine:snapshot-invalid');
		return error as EditorCloneError;
	}
	throw new Error('Expected snapshot validation to fail');
}

function createRichDocument(): Document {
	const doc = new Document();
	const root = doc.createRoot('$root', 'main');
	root._setAttribute('lang', 'en');
	doc.change(writer => {
		const paragraph = writer.insertElement('paragraph', { align: 'center' }, root, 'end');
		writer.insertText('Hello', { bold: true }, paragraph, 'end');
		writer.insertElement('softBreak', paragraph, 'end');
		writer.addMarker('comment:1', {
			range: writer.createRangeIn(paragraph),
			usingOperation: true,
			affectsData: true,
		});
	});
	return doc;
}

describe('Document snapshot/replay', () => {
	it('emits a versioned JSON-serializable document snapshot', () => {
		const doc = createRichDocument();

		const snapshot = doc.toSnapshot();
		const jsonClone = JSON.parse(JSON.stringify(snapshot)) as DocumentSnapshot;

		expect(snapshot.schemaVersion).toBe(DOCUMENT_SNAPSHOT_VERSION);
		expect(jsonClone).toEqual(snapshot);
		expect(snapshot.version).toBe(doc.version);
		expect(snapshot.roots.main).toMatchObject({
			__nodeType: 'rootElement',
			rootName: 'main',
			name: '$root',
			attributes: { lang: 'en' },
		});
		expect(snapshot.markers).toEqual([
			expect.objectContaining({
				name: 'comment:1',
				affectsData: true,
				managedUsingOperations: true,
			}),
		]);
	});

	it('reconstructs roots, attributes, children, marker ranges, and version from a snapshot', () => {
		const doc = createRichDocument();
		const snapshot = JSON.parse(JSON.stringify(doc.toSnapshot()));

		const restored = Document.fromSnapshot(snapshot);
		const restoredRoot = restored.getRoot('main')!;
		const restoredParagraph = restoredRoot.getChild(0) as Element;
		const restoredText = restoredParagraph.getChild(0) as Text;
		const restoredMarker = restored.markers.get('comment:1')!;

		expect(restored.version).toBe(doc.version);
		expect(restoredRoot.getAttribute('lang')).toBe('en');
		expect(restoredParagraph.name).toBe('paragraph');
		expect(restoredParagraph.getAttribute('align')).toBe('center');
		expect(restoredText.data).toBe('Hello');
		expect(restoredText.getAttribute('bold')).toBe(true);
		expect(restoredMarker.affectsData).toBe(true);
		expect(restoredMarker.managedUsingOperations).toBe(true);
		expect(restoredMarker.getRange().start.path).toEqual([0, 0]);
		expect(restoredMarker.getRange().end.path).toEqual([0, 6]);
		expect(canonicalSnapshot(restored)).toEqual(canonicalSnapshot(doc));
	});

	it('accepts legacy snapshots that omit the schema version', () => {
		const doc = createRichDocument();
		const legacySnapshot = JSON.parse(JSON.stringify(doc.toSnapshot())) as DocumentSnapshot & {
			schemaVersion?: number;
		};
		delete legacySnapshot.schemaVersion;

		const restored = Document.fromSnapshot(legacySnapshot);

		expect(restored.version).toBe(doc.version);
		expect((restored.getRoot('main')!.getChild(0) as Element).name).toBe('paragraph');
	});

	it('replays serialized operations onto a snapshot', () => {
		const base = new Document();
		const root = base.createRoot('$root', 'main');
		base.change(writer => {
			const paragraph = writer.insertElement('paragraph', root, 'end');
			writer.insertText('Base', paragraph, 'end');
		});
		const baseSnapshot = base.toSnapshot();

		const source = Document.fromSnapshot(baseSnapshot);
		source.change(writer => {
			const paragraph = source.getRoot('main')!.getChild(0) as Element;
			writer.insertText('!', { emphasis: true }, paragraph, 'end');
			writer.addMarker('remote-selection', {
				range: new Range(
					new Position(source.getRoot('main')!, [0, 4]),
					new Position(source.getRoot('main')!, [0, 5]),
				),
				usingOperation: true,
			});
		});
		const operations = source.history.getOperations(1, source.history.length).map(op => op.toJSON());

		const replayed = Document.replay(baseSnapshot, operations);

		expect(replayed.version).toBe(source.version);
		expect(canonicalSnapshot(replayed)).toEqual(canonicalSnapshot(source));
	});

	it('rejects unsupported future snapshot versions before hydrating a document', () => {
		const doc = createRichDocument();
		const snapshot = {
			...doc.toSnapshot(),
			schemaVersion: DOCUMENT_SNAPSHOT_VERSION + 1,
		};

		const error = expectInvalidSnapshot(() => Document.fromSnapshot(snapshot));

		expect(error.context).toMatchObject({
			reason: 'unsupported-schema-version',
			path: 'schemaVersion',
			value: DOCUMENT_SNAPSHOT_VERSION + 1,
		});
	});

	it('rejects malformed snapshot nodes and leaves operation replay rejection graceful', () => {
		const doc = new Document();
		doc.createRoot('$root', 'main');
		const badSnapshot = JSON.parse(JSON.stringify(doc.toSnapshot())) as DocumentSnapshot & {
			roots: Record<string, unknown>;
		};
		badSnapshot.roots.main = {
			__nodeType: 'rootElement',
			rootName: 'main',
			name: '$root',
			children: [{ __nodeType: 'futureNode', name: 'x', children: [] }],
		};

		const snapshotError = expectInvalidSnapshot(() => Document.fromSnapshot(badSnapshot));
		expect(snapshotError.context).toMatchObject({
			reason: 'unknown-node-type',
			path: 'roots.main.children[0].__nodeType',
			value: 'futureNode',
		});

		expect(() =>
			Document.replay(doc.toSnapshot(), [
				{ __type: 'futureOp', schemaVersion: 1, baseVersion: doc.version } as unknown as SerializedOperation,
			]),
		).toThrow(EditorCloneError);
	});
});
