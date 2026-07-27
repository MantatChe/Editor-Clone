// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { EditorCloneError, Locale } from '@editor-clone/utils';
import { ButtonView, ComponentFactory, View } from '../src/index.js';

describe('ComponentFactory', () => {
	it('registers and creates components by name', () => {
		const locale = new Locale({ uiLanguage: 'en', contentLanguage: 'en' });
		const factory = new ComponentFactory(locale);

		factory.add('bold', () => {
			const view = new ButtonView(locale);
			view.set('label', 'Bold');
			return view;
		});

		expect(factory.has('bold')).toBe(true);
		expect(factory.names()).toEqual(['bold']);

		const first = factory.create('bold');
		const second = factory.create('bold');
		expect(first).toBeInstanceOf(ButtonView);
		expect(second).toBeInstanceOf(ButtonView);
		expect(first).not.toBe(second);
	});

	it('throws on duplicate add (audit arch M6)', () => {
		const locale = new Locale({ uiLanguage: 'en', contentLanguage: 'en' });
		const factory = new ComponentFactory(locale);
		factory.add('bold', () => new ButtonView(locale));
		expect(() => factory.add('bold', () => new ButtonView(locale))).toThrow(EditorCloneError);
	});

	it('throws on missing create (audit arch M6)', () => {
		const locale = new Locale({ uiLanguage: 'en', contentLanguage: 'en' });
		const factory = new ComponentFactory(locale);
		expect(() => factory.create('missing')).toThrow(EditorCloneError);
	});

	it('row 11452 / reference-editor#11749: exposes created component instances through a registry', () => {
		const locale = new Locale({ uiLanguage: 'en', contentLanguage: 'en' });
		const factory = new ComponentFactory(locale);
		const registry = factory as ComponentFactory & {
			get?: (name: string) => View | undefined;
			getAll?: (name?: string) => readonly View[];
		};

		factory.add('bold', () => new ButtonView(locale));
		factory.add('italic', () => new ButtonView(locale));
		const firstBold = factory.create('bold');
		const secondBold = factory.create('bold');
		const italic = factory.create('italic');

		expect(registry.get?.('bold')).toBe(firstBold);
		expect(registry.getAll?.('bold')).toEqual([firstBold, secondBold]);
		expect(registry.getAll?.()).toEqual([firstBold, secondBold, italic]);
	});
});
