// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Document, DocumentFragment, Element, Node, RootElement, Text, TextProxy } from '../../src/model/index.js';

describe('Node tree', () => {
	it('Text reports its data length as offsetSize and clones with attributes', () => {
		const t = new Text('hello', { bold: true });
		expect(t.offsetSize).toBe(5);
		expect(t.getAttribute('bold')).toBe(true);
		const clone = t._clone();
		expect(clone).not.toBe(t);
		expect(clone.data).toBe('hello');
		expect(clone.getAttribute('bold')).toBe(true);
	});

	it('Element computes maxOffset, childCount, getChild*, offsetToIndex', () => {
		const a = new Text('ab');
		const inner = new Element('span', undefined, [new Text('cd')]);
		const root = new Element('p', { lang: 'en' }, [a, inner, new Text('ef')]);
		expect(root.childCount).toBe(3);
		expect(root.maxOffset).toBe(2 + 1 + 2);
		expect(root.getChild(0)).toBe(a);
		expect(root.getChildIndex(inner)).toBe(1);
		expect(root.getChildAtOffset(2)).toBe(inner);
		expect(root.getChildStartOffset(inner)).toBe(2);
		expect(root.offsetToIndex(0)).toBe(0);
		expect(root.offsetToIndex(2)).toBe(1);
		expect(root.offsetToIndex(3)).toBe(2);
		expect(root.offsetToIndex(5)).toBe(3);
		expect(() => root.offsetToIndex(99)).toThrow();
	});

	it('Element _insertChild / _removeChildren manage parent pointers', () => {
		const parent = new Element('p');
		const child = new Text('x');
		parent._insertChild(0, child);
		expect(child.parent).toBe(parent);
		const [removed] = parent._removeChildren(0, 1);
		expect(removed).toBe(child);
		expect(child.parent).toBeNull();
	});

	it('row 11934 / reference-editor#12428: inserts very large child batches without Array.splice argument crashes', () => {
		const parent = new Element('p');
		const children = Array.from({ length: 150_000 }, () => new Text('x'));

		expect(() => parent._insertChild(0, children)).not.toThrow();
		expect(parent.childCount).toBe(150_000);
		expect(children[149_999]!.parent).toBe(parent);
	});

	it('Element rejects inserting a node that already has a parent', () => {
		const p1 = new Element('a', undefined, [new Text('hi')]);
		const p2 = new Element('b');
		const c = p1.getChild(0)!;
		expect(() => p2._insertChild(0, c)).toThrow();
	});

	it('Node.getPath / getCommonAncestor / isAttached follow the parent chain', () => {
		const text = new Text('z');
		const inner = new Element('em', undefined, [text]);
		const outer = new Element('p', undefined, [new Text('hi'), inner]);
		expect(text.getPath()).toEqual([2, 0]);
		const other = new Text('q');
		outer._insertChild(outer.childCount, other);
		expect(text.getCommonAncestor(other)).toBe(outer);
		expect(text.isAttached()).toBe(false);
	});

	it('TextProxy mirrors substring data & forwards attributes', () => {
		const t = new Text('abcdef', { mark: 1 });
		const proxy = new TextProxy(t, 1, 3);
		expect(proxy.data).toBe('bcd');
		expect(proxy.offsetSize).toBe(3);
		expect(proxy.textNode).toBe(t);
		expect(proxy.hasAttribute('mark')).toBe(true);
		expect(proxy.getAttribute('mark')).toBe(1);
		expect([...proxy.getAttributes()]).toEqual([['mark', 1]]);
		expect(proxy.parent).toBeNull();
		expect(() => new TextProxy(t, 0, 99)).toThrow(RangeError);
	});

	it('RootElement carries rootName and back-references Document', () => {
		const doc = new Document();
		const root = doc.createRoot('$root', 'main');
		expect(root).toBeInstanceOf(RootElement);
		expect(root.rootName).toBe('main');
		expect(root.document).toBe(doc);
		expect(root.toJSON()).toMatchObject({ name: '$root', rootName: 'main' });
	});

	it('DocumentFragment can hold children but reports parent=null', () => {
		const t = new Text('x');
		const frag = new DocumentFragment([t]);
		expect(frag.parent).toBeNull();
		expect(frag.root).toBe(frag);
		expect(frag.childCount).toBe(1);
		expect(frag.getChild(0)).toBe(t);
		expect(frag.maxOffset).toBe(1);
		expect(frag.isEmpty).toBe(false);
		expect(frag.isAttached()).toBe(false);
		expect(frag.toJSON()).toMatchObject({ name: '$documentFragment' });
		expect(() => frag._insertChild(0, t)).toThrow();
	});

	it('Node base attribute APIs round-trip', () => {
		const n: Node = new Text('a');
		n._setAttribute('k', 1);
		expect(n.hasAttribute('k')).toBe(true);
		expect([...n.getAttributeKeys()]).toEqual(['k']);
		expect([...n.getAttributes()]).toEqual([['k', 1]]);
		expect(n._removeAttribute('k')).toBe(true);
		n._setAttribute('a', 1);
		n._clearAttributes();
		expect(n.hasAttribute('a')).toBe(false);
		expect(n.toJSON()).toEqual({ data: 'a' });
	});
});
