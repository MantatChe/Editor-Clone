// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import {
	InsertDateTime,
	InsertDateTimeEditing,
	INSERT_DATE_TIME_COMMAND,
	formatDateTime,
	normalizeFormats,
	normalizeLocale,
	normalizeTimeZone,
} from '../src/index.js';

class HeadlessEditorUI implements EditorUIHost {
	readonly componentFactory: ComponentFactory;

	constructor(locale: Editor['locale']) {
		this.componentFactory = new ComponentFactory(locale);
	}
}

class TestEditor extends Editor {
	readonly ui: HeadlessEditorUI;

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		this.ui = new HeadlessEditorUI(this.locale);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Typing, InsertDateTime],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('formatDateTime', () => {
	const instant = new Date('2024-02-29T23:05:09.000Z');

	it('supports localized names, calendar fields, time fields, escapes, and unknown-token preservation', () => {
		expect(
			formatDateTime(instant, '%A|%a|%B|%b|%C|%d|%e|%j|%m|%y|%Y|%H|%I|%M|%S|%p|%P|%u|%w|%%|%Q', 'en-US', {
				timeZone: 'UTC',
			}),
		).toBe('Thursday|Thu|February|Feb|20|29|29|060|02|24|2024|23|11|05|09|PM|pm|4|4|%|%Q');
	});

	it('formats locale-native date/time forms and IANA time zones', () => {
		expect(formatDateTime(instant, '%H:%M %z %Z', 'nl-NL', { timeZone: 'Europe/Amsterdam' })).toBe(
			'00:05 +0100 CET',
		);
		expect(formatDateTime(instant, '%x', 'nl-NL', { timeZone: 'UTC' })).toMatch(/29-02-2024|29\/02\/2024/);
		expect(formatDateTime(instant, '%X', 'nl-NL', { timeZone: 'UTC' })).toContain('23:05:09');
	});

	it('normalizes invalid locale/zone values and rejects invalid dates', () => {
		expect(normalizeLocale('not_a_locale')).toBe('en');
		expect(normalizeTimeZone('Not/A_Zone')).toBeUndefined();
		expect(() => formatDateTime('not-a-date', '%Y', 'en')).toThrow('insert-date-time: invalid date value');
	});
});

describe('InsertDateTime', () => {
	it('normalizes custom format definitions without duplicates or empty entries', () => {
		expect(
			normalizeFormats([
				{ label: 'Long date', format: '%A %d %B %Y' },
				'%H:%M',
				'%H:%M',
				'',
				{ label: '', format: '%x' },
			]),
		).toEqual([
			{ label: 'Long date', format: '%A %d %B %Y' },
			{ label: '%H:%M', format: '%H:%M' },
			{ label: '%x', format: '%x' },
		]);
	});

	it('inserts at and replaces the current selection', async () => {
		const editor = await TestEditor.create({ language: { contentLanguage: 'en-US' } }, [
			Paragraph,
			Typing,
			InsertDateTimeEditing,
		]);
		editor.setData('<p>Replace this</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				new model.Range(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 7)),
			);
		});

		const result = editor.execute(INSERT_DATE_TIME_COMMAND, {
			value: '2024-02-29T23:05:09.000Z',
			format: '%Y-%m-%d',
			timeZone: 'UTC',
		});
		expect(result).toBe('2024-02-29');
		expect(editor.getData()).toBe('<p>2024-02-29 this</p>');
		await editor.destroy();
	});

	it('uses configured locale, zone, format, and date provider', async () => {
		const editor = await TestEditor.create(
			{
				language: { contentLanguage: 'en' },
				insertDateTime: {
					locale: 'de-DE',
					timeZone: 'UTC',
					defaultFormat: '%A, %d. %B %Y',
					dateProvider: () => new Date('2024-06-06T14:05:09.000Z'),
				},
			},
			[Paragraph, Typing, InsertDateTimeEditing],
		);

		expect(editor.execute(INSERT_DATE_TIME_COMMAND)).toBe('Donnerstag, 06. Juni 2024');
		expect(editor.getData()).toBe('<p>Donnerstag, 06. Juni 2024</p>');
		await editor.destroy();
	});

	it('does not mutate content for an invalid command value or date provider', async () => {
		const editor = await TestEditor.create(
			{
				insertDateTime: {
					dateProvider: () => {
						throw new Error('clock unavailable');
					},
				},
			},
			[Paragraph, Typing, InsertDateTimeEditing],
		);
		editor.setData('<p>safe</p>');
		expect(editor.execute(INSERT_DATE_TIME_COMMAND)).toBeNull();
		expect(
			editor.execute(INSERT_DATE_TIME_COMMAND, {
				value: 'not-a-date',
			}),
		).toBeNull();
		expect(editor.getData()).toBe('<p>safe</p>');
		await editor.destroy();
	});

	it('registers a localized dropdown that executes its selected format', async () => {
		const editor = await TestEditor.create({
			language: { contentLanguage: 'nl-NL' },
			insertDateTime: {
				formats: [{ label: 'Lange datum', format: '%A %d %B %Y' }],
				timeZone: 'UTC',
				dateProvider: () => new Date('2024-06-06T14:05:09.000Z'),
			},
		});
		const dropdown = editor.ui.componentFactory.create(INSERT_DATE_TIME_COMMAND);
		dropdown.render();

		expect(dropdown.element?.textContent).toContain('Insert date and time');
		dropdown.fire('execute', '%A %d %B %Y');
		expect(editor.getData()).toBe('<p>donderdag 06 juni 2024</p>');

		dropdown.destroy();
		await editor.destroy();
	});
});
