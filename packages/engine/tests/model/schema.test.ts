// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Element, Schema, Text } from '../../src/model/index.js';

describe('Schema', () => {
	it('registers and extends definitions; rejects duplicate registers', () => {
		const s = new Schema();
		s.register('paragraph', { inheritAllFrom: '$block' });
		expect(s.isRegistered('paragraph')).toBe(true);
		expect(s.isBlock('paragraph')).toBe(true);
		expect(s.isInline('paragraph')).toBe(false);
		s.extend('paragraph', { allowAttributes: ['alignment', 'lang'] });
		expect(s.checkAttribute('paragraph', 'alignment')).toBe(true);
		expect(s.checkAttribute('paragraph', 'nope')).toBe(false);
		expect(() => s.register('paragraph', {})).toThrow();
		expect(() => s.extend('does-not-exist', {})).toThrow();
	});

	it('checkChild honours allowChildren AND allowIn', () => {
		const s = new Schema();
		s.register('paragraph', { inheritAllFrom: '$block' });
		s.register('image', { allowIn: 'paragraph', isObject: true, isInline: true, isContent: true });
		const para = new Element('paragraph');
		const img = new Element('image');
		expect(s.checkChild(para, img)).toBe(true);
		expect(s.checkChild(para, 'image')).toBe(true);
		expect(s.checkChild(para, new Text('x'))).toBe(true);
		expect(s.checkChild(para, 'unknown-name')).toBe(false);
	});

	it('resolves generic group references in allowChildren and allowIn checks', () => {
		const s = new Schema();
		s.register('listItem', {
			allowChildren: ['$text', '$inlineObject'],
			isBlock: true,
			isContent: true,
		});
		s.register('hardBreak', {
			inheritTypesFrom: '$inlineObject',
			allowIn: '$block',
		});

		const item = new Element('listItem');
		expect(s.checkChild(item, 'hardBreak')).toBe(true);
		expect(s.checkChild(item, new Element('hardBreak'))).toBe(true);
	});

	it('isBlock/Inline/Limit/Object/Content/Selectable read merged flags', () => {
		const s = new Schema();
		expect(s.isLimit('$root')).toBe(true);
		expect(s.isInline('$text')).toBe(true);
		expect(s.isObject('$blockObject')).toBe(true);
		expect(s.isContent('$inlineObject')).toBe(true);
		expect(s.isSelectable('$blockObject')).toBe(true);
		s.register('alias', { inheritTypesFrom: ['$blockObject'] });
		expect(s.isObject('alias')).toBe(true);
		expect([...s.getDefinitions()].length).toBeGreaterThan(8);
	});

	it('row 11937 / reference-editor#12432: exposes block/object vocabulary helpers', () => {
		const s = new Schema();
		s.register('paragraph', { inheritAllFrom: '$block' });
		s.register('imageBlock', { inheritAllFrom: '$blockObject' });
		s.register('inlineWidget', { inheritTypesFrom: '$inlineObject' });

		expect(s.isBlockElement('paragraph')).toBe(true);
		expect(s.isBlockObject('paragraph')).toBe(false);
		expect(s.isBlockObject('imageBlock')).toBe(true);
		expect(s.isBlockElement('imageBlock')).toBe(false);
		expect(s.isInlineObject('inlineWidget')).toBe(true);
		expect(s.isInlineElement('$text')).toBe(false);
	});

	it('getDefinition accepts Element instance or name; unknown returns undefined', () => {
		const s = new Schema();
		s.register('foo');
		const el = new Element('foo');
		expect(s.getDefinition(el)?.name).toBe('foo');
		expect(s.getDefinition('missing')).toBeUndefined();
	});

	it('tracks attribute properties used by feature commands', () => {
		const s = new Schema();
		s.extend('$text', { allowAttributes: ['bold', 'linkHref'] });

		s.setAttributeProperties('bold', { isFormatting: true });
		s.setAttributeProperties('linkHref', { isFormatting: false });

		expect(s.checkAttribute('$text', 'bold')).toBe(true);
		expect(s.isFormattingAttribute('bold')).toBe(true);
		expect(s.getAttributeProperties('bold')).toEqual({ isFormatting: true });
		expect(s.isFormattingAttribute('linkHref')).toBe(false);
		expect(s.getFormattingAttributes()).toEqual(['bold']);
	});

	it('row 14143 / reference-editor#15835: disallowChildren and disallowAttributes override inherited allowances', () => {
		const s = new Schema();
		s.register('paragraph', {
			inheritAllFrom: '$block',
			allowAttributes: ['bold', 'linkHref'],
			disallowAttributes: 'linkHref',
		});
		s.register('lockedBox', {
			inheritAllFrom: '$block',
			disallowChildren: '$text',
		});

		expect(s.checkChild(new Element('paragraph'), new Text('x'))).toBe(true);
		expect(s.checkChild(new Element('lockedBox'), new Text('x'))).toBe(false);
		expect(s.checkAttribute('paragraph', 'bold')).toBe(true);
		expect(s.checkAttribute('paragraph', 'linkHref')).toBe(false);
	});

	it('row 14142 / reference-editor#15834: scoped schema checks only invoke matching callbacks', () => {
		const s = new Schema();
		s.register('paragraph', { inheritAllFrom: '$block', allowAttributes: ['bold', 'linkHref'] });
		s.register('imageBlock', { inheritAllFrom: '$blockObject', allowAttributes: 'alt' });
		const childHits: string[] = [];
		const attributeHits: string[] = [];

		s.addChildCheck(() => {
			childHits.push('all');
		});
		s.addChildCheck(() => {
			childHits.push('paragraph');
		}, 'paragraph');
		s.addChildCheck(() => {
			childHits.push('imageBlock');
		}, 'imageBlock');

		s.addAttributeCheck(() => {
			attributeHits.push('all');
		});
		s.addAttributeCheck(() => {
			attributeHits.push('all-bold');
		}, undefined, 'bold');
		s.addAttributeCheck(() => {
			attributeHits.push('paragraph');
		}, 'paragraph');
		s.addAttributeCheck(() => {
			attributeHits.push('paragraph-bold');
		}, 'paragraph', 'bold');
		s.addAttributeCheck(() => {
			attributeHits.push('paragraph-link');
		}, 'paragraph', 'linkHref');
		s.addAttributeCheck(() => {
			attributeHits.push('image');
		}, 'imageBlock');

		expect(s.checkChild(new Element('paragraph'), new Text('x'))).toBe(true);
		expect(childHits).toEqual(['all', 'paragraph']);

		expect(s.checkAttribute('paragraph', 'bold')).toBe(true);
		expect(attributeHits).toEqual(['all', 'all-bold', 'paragraph', 'paragraph-bold']);
	});

	it('row 14142 / reference-editor#15834: schema checks can veto or allow targeted items', () => {
		const s = new Schema();
		s.register('paragraph', { inheritAllFrom: '$block', allowAttributes: 'bold' });
		s.register('customInline', { inheritTypesFrom: '$inlineObject' });

		s.addChildCheck(context => context.childName === 'customInline', 'paragraph');
		s.addAttributeCheck(context => context.attributeName !== 'bold', 'paragraph', 'bold');

		expect(s.checkChild(new Element('paragraph'), 'customInline')).toBe(true);
		expect(s.checkAttribute('paragraph', 'bold')).toBe(false);
	});

	it('row 6154 / reference-editor#4495: $marker is allowed in any model parent', () => {
		const s = new Schema();
		s.register('table', { inheritAllFrom: '$blockObject', allowChildren: 'tableRow' });
		s.register('tableRow', { allowIn: 'table', allowChildren: 'tableCell', isLimit: true });
		s.register('tableCell', { allowIn: 'tableRow', allowChildren: '$block', isLimit: true });
		s.register('paragraph', { inheritAllFrom: '$block' });

		expect(s.checkChild(new Element('paragraph'), '$marker')).toBe(true);
		expect(s.checkChild(new Element('tableCell'), '$marker')).toBe(true);
		expect(s.checkChild(new Element('tableRow'), '$marker')).toBe(true);
		expect(s.checkChild(new Element('table'), '$marker')).toBe(true);
	});
});
