// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { languageDirectionFor, normalizeLanguageConfig } from '../src/locale/index.js';
import type { EditorCreateConfig } from '../src/editor.js';
import { registerParagraphConverters, TestEditor } from './_helpers.js';

describe('locale configuration', () => {
	it('normalizes string shorthand and infers RTL directions', () => {
		const locale = normalizeLanguageConfig('ar');
		expect(locale.uiLanguage).toBe('ar');
		expect(locale.contentLanguage).toBe('ar');
		expect(locale.uiLanguageDirection).toBe('rtl');
		expect(locale.contentLanguageDirection).toBe('rtl');
		expect(languageDirectionFor('en-US')).toBe('ltr');
	});

	it('row 14230 / reference-editor#15976: treats Dhivehi language tags as RTL', () => {
		expect(languageDirectionFor('dv')).toBe('rtl');
		expect(languageDirectionFor('dv-MV')).toBe('rtl');
		expect(languageDirectionFor('div')).toBe('rtl');
	});

	it('row 14767 / reference-editor#16900: treats Urdu language tags as RTL', () => {
		expect(languageDirectionFor('ur')).toBe('rtl');
		expect(languageDirectionFor('ur-PK')).toBe('rtl');
		const locale = normalizeLanguageConfig({ contentLanguage: 'ur' });
		expect(locale.contentLanguageDirection).toBe('rtl');
	});

	it('merges catalogs before per-editor translation overrides', () => {
		const locale = normalizeLanguageConfig({
			uiLanguage: 'zh-CN',
			contentLanguage: 'en',
			uiLanguageDirection: 'rtl',
			contentLanguageDirection: 'ltr',
			catalogs: [{ Bold: '加粗', Italic: '斜体' }, { Bold: '粗体' }],
			translations: { Bold: '加粗按钮' },
		});

		expect(locale).toMatchObject({
			uiLanguage: 'zh-CN',
			contentLanguage: 'en',
			uiLanguageDirection: 'rtl',
			contentLanguageDirection: 'ltr',
		});
		expect(locale.translations).toMatchObject({ Bold: '加粗按钮', Italic: '斜体' });
	});

	it('configures the editor Locale at creation time', async () => {
		const editor = await TestEditor.create({
			language: {
				uiLanguage: 'zh-CN',
				contentLanguage: 'en',
				uiLanguageDirection: 'rtl',
				contentLanguageDirection: 'ltr',
				translations: { Bold: '加粗' },
			},
		});

		expect(editor.locale.uiLanguage).toBe('zh-CN');
		expect(editor.locale.contentLanguage).toBe('en');
		expect(editor.locale.uiLanguageDirection).toBe('rtl');
		expect(editor.locale.contentLanguageDirection).toBe('ltr');
		expect(editor.t('Bold')).toBe('加粗');
		expect(editor.config.get('language')).toMatchObject({
			uiLanguage: 'zh-CN',
			contentLanguage: 'en',
			uiLanguageDirection: 'rtl',
			contentLanguageDirection: 'ltr',
		});
		await editor.destroy();
	});


	it('row 14186 / reference-editor#15902 accepts top-level translations in create config and static defaultConfig', async () => {
		class DefaultTranslationsEditor extends TestEditor {
			static readonly defaultConfig = {
				translations: {
					Bold: 'Default bold',
					Italic: 'Default italic',
				},
				language: {
					translations: {
						Underline: 'Default underline',
					},
				},
			} satisfies EditorCreateConfig;
		}

		const editor = new DefaultTranslationsEditor({
			translations: {
				Bold: 'Create bold',
			},
		});
		registerParagraphConverters(editor.conversion);
		await (editor as unknown as { _bootstrap(): Promise<void> })._bootstrap();

		expect(editor.t('Bold')).toBe('Create bold');
		expect(editor.t('Italic')).toBe('Default italic');
		expect(editor.t('Underline')).toBe('Default underline');
		expect(editor.config.get('translations')).toMatchObject({
			Bold: 'Create bold',
			Italic: 'Default italic',
		});
		expect(editor.config.get('language')).toMatchObject({
			translations: {
				Bold: 'Create bold',
				Italic: 'Default italic',
				Underline: 'Default underline',
			},
		});
		await editor.destroy();
	});

	it('row 14186 / reference-editor#15902 applies top-level translations supplied only to create()', async () => {
		const editor = await TestEditor.create({
			translations: {
				Bold: 'Create-only bold',
			},
		});

		expect(editor.t('Bold')).toBe('Create-only bold');
		expect(editor.config.get('language')).toMatchObject({
			translations: { Bold: 'Create-only bold' },
		});
		await editor.destroy();
	});

	it('routes named placeholders and plural messages through editor.t', async () => {
		const editor = await TestEditor.create({
			language: {
				uiLanguage: 'en',
				contentLanguage: 'en',
				translations: {
					Greeting: 'Hello {name}',
					Files: '%count=no files|one file|# files',
				},
			},
		});

		expect(editor.t('Greeting', { name: 'Ada' })).toBe('Hello Ada');
		expect(editor.t('Files', { count: 0 })).toBe('no files');
		expect(editor.t('Files', { count: 3 })).toBe('3 files');
		await editor.destroy();
	});
});
