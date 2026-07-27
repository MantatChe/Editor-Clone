// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from 'vitest';
import {
	Document,
	DocumentSelection,
	Element,
	MarkerCollection,
	Position,
	Range,
	Selection,
	Text,
} from '../../src/model/index.js';

function buildRoot() {
	const doc = new Document();
	const root = doc.createRoot();
	root._insertChild(0, new Element('p', undefined, [new Text('hello')]));
	return { doc, root };
}

describe('MarkerCollection', () => {
	it('_set creates a marker and fires update:<name>; _set again updates it', () => {
		const { root } = buildRoot();
		const range = Range.createIn(root);
		const collection = new MarkerCollection();
		const handler = vi.fn();
		collection.on('update:m1', handler);
		const created = collection._set('m1', range, { affectsData: true });
		expect(created.name).toBe('m1');
		expect(collection.has('m1')).toBe(true);
		expect(collection.get('m1')).toBe(created);
		expect([...collection.getAll()]).toHaveLength(1);

		const updated = collection._set('m1', range, {});
		expect(updated).toBe(created);
		expect(handler).toHaveBeenCalledTimes(2);
	});

	it('_remove returns false for unknown and emits update:<name> on removal', () => {
		const { root } = buildRoot();
		const collection = new MarkerCollection();
		expect(collection._remove('missing')).toBe(false);
		collection._set('m', Range.createIn(root));
		const fn = vi.fn();
		collection.on('update:m', fn);
		expect(collection._remove('m')).toBe(true);
		expect(fn).toHaveBeenCalled();
		expect(collection.has('m')).toBe(false);
	});

	it('Marker exposes getRange/getStart/getEnd backed by a LiveRange', () => {
		const { root } = buildRoot();
		const collection = new MarkerCollection();
		const marker = collection._set('m', Range.createIn(root));
		expect(marker.getRange().isEqual(Range.createIn(root))).toBe(true);
		expect(marker.getStart().isEqual(Range.createIn(root).start)).toBe(true);
		expect(marker.getEnd().isEqual(Range.createIn(root).end)).toBe(true);
	});
});

describe('Selection', () => {
	it('setTo accepts Range/Position/Range[]/null/Selection/{node}', () => {
		const { root } = buildRoot();
		const sel = new Selection();
		expect(sel.rangeCount).toBe(0);
		expect(sel.isCollapsed).toBe(true);

		sel.setTo(new Position(root, [0, 0]));
		expect(sel.rangeCount).toBe(1);

		sel.setTo(Range.createIn(root));
		expect(sel.getFirstPosition()?.isAtStart).toBe(true);
		expect(sel.getLastPosition()?.isAtEnd).toBe(true);

		const other = new Selection();
		other.setTo(Range.createIn(root));
		sel.setTo(other);
		expect(sel.rangeCount).toBe(1);

		sel.setTo(null);
		expect(sel.rangeCount).toBe(0);

		const node = root.getChild(0)!;
		sel.setTo({ node, offset: 0 });
		expect(sel.rangeCount).toBe(1);
	});

	it('isBackward / setFocus extend in either direction', () => {
		const { root } = buildRoot();
		const sel = new Selection();
		sel.setTo(new Position(root, [0, 2]));
		sel.setFocus(new Position(root, [0, 4]));
		expect(sel.isBackward).toBe(false);
		sel.setFocus(new Position(root, [0, 1]));
		expect(sel.isBackward).toBe(true);

		const empty = new Selection();
		empty.setFocus(new Position(root, [0, 0]));
		expect(empty.rangeCount).toBe(1);
	});

	it('containsEntireContent and getSelectedElement behave as documented', () => {
		const { root } = buildRoot();
		const sel = new Selection();
		const block = root.getChild(0)! as Element;
		sel.setTo(Range.createIn(block));
		expect(sel.containsEntireContent(block)).toBe(true);
		sel.setTo(Range.createOn(block));
		expect(sel.getSelectedElement()).toBe(block);
		const empty = new Selection();
		expect(empty.containsEntireContent()).toBe(false);
	});

	it('attribute APIs round-trip and fire change:attribute', () => {
		const sel = new Selection();
		const fn = vi.fn();
		sel.on('change:attribute:bold', fn);
		sel.setAttribute('bold', true);
		expect(sel.hasAttribute('bold')).toBe(true);
		expect(sel.getAttribute('bold')).toBe(true);
		expect([...sel.getAttributes()]).toEqual([['bold', true]]);
		sel.removeAttribute('bold');
		expect(sel.hasAttribute('bold')).toBe(false);
		expect(fn).toHaveBeenCalled();
	});

	it('clears stale pending attributes when a non-collapsed range is selected', () => {
		const { root } = buildRoot();
		const sel = new Selection();
		const fn = vi.fn();
		sel.on('change:attribute:bold', fn);

		sel.setTo(new Position(root, [0, 0]));
		sel.setAttribute('bold', true);
		sel.setTo(Range.createIn(root.getChild(0)! as Element));

		expect(sel.isCollapsed).toBe(false);
		expect(sel.hasAttribute('bold')).toBe(false);
		expect(fn).toHaveBeenCalledTimes(2);
	});
});

describe('DocumentSelection', () => {
	it('override + restore gravity emits and ignores stale tokens', () => {
		const ds = new DocumentSelection();
		const fn = vi.fn();
		ds.on('change:gravity', fn);
		const t1 = ds._overrideGravity();
		const t2 = ds._overrideGravity();
		ds._restoreGravity(t1); // stale
		expect(ds.isGravityOverridden).toBe(true);
		ds._restoreGravity(t2);
		expect(ds.isGravityOverridden).toBe(false);
		expect(fn).toHaveBeenCalledTimes(3);
	});
});
