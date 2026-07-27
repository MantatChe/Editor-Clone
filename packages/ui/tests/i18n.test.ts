// SPDX-License-Identifier: MIT

import { Locale } from '@editor-clone/utils';
import { describe, expect, it, vi } from 'vitest';
import {
	ToolbarView,
	UI_CY_MESSAGES,
	UI_DE_MESSAGES,
	UI_EN_MESSAGES,
	UI_MESSAGE_KEYS,
	UI_ZH_CN_MESSAGES,
	applyContentLanguageAttributes,
	applyUiLanguageAttributes,
	createUiLanguageConfig,
	translate,
} from '../src/index.js';

describe('UI i18n catalog and direction helpers', () => {
	it('keeps UI catalog key coverage complete and duplicate-free', () => {
		const unique = new Set(UI_MESSAGE_KEYS);
		expect(unique.size).toBe(UI_MESSAGE_KEYS.length);
		expect(Object.keys(UI_DE_MESSAGES).sort()).toEqual([...UI_MESSAGE_KEYS].sort());
		expect(Object.keys(UI_EN_MESSAGES).sort()).toEqual([...UI_MESSAGE_KEYS].sort());
		expect(Object.keys(UI_CY_MESSAGES).sort()).toEqual([...UI_MESSAGE_KEYS].sort());
		expect(Object.keys(UI_ZH_CN_MESSAGES).sort()).toEqual([...UI_MESSAGE_KEYS].sort());
	});

	it('provides English, German, Welsh, and zh-CN fixture catalogs', () => {
		const en = new Locale(createUiLanguageConfig('en'));
		const de = new Locale(createUiLanguageConfig('de'));
		const cy = new Locale(createUiLanguageConfig('cy'));
		const zh = new Locale(createUiLanguageConfig('zh-CN'));

		expect(en.t('Bold')).toBe('Bold');
		expect(en.t('Command palette')).toBe('Command palette');
		expect(de.t('Block toolbar')).toBe('Block-Werkzeugleiste');
		expect(de.t('Select block')).toBe('Block auswählen');
		expect(cy.t('Bold')).toBe('Trwm');
		expect(cy.t('Undo')).toBe('Dadwneud');
		expect(zh.t('Bold')).toBe('加粗');
		expect(zh.t('Command palette')).toBe('命令面板');
		expect(translate(zh, 'Search commands')).toBe('搜索命令');
	});

	it('row 14422 / reference-editor#16315: Welsh UI catalog is resolved instead of falling back to English only', () => {
		const cy = new Locale(createUiLanguageConfig('cy-GB'));

		expect(cy.t('Editor toolbar')).toBe('Bar offer y golygydd');
		expect(cy.t('Insert table')).toBe('Mewnosod tabl');
		expect(cy.t('Bold')).not.toBe('Bold');
	});

	it('row 12055 / reference-editor#12584: missing translation catalogs fall back without emitting errors', () => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

		try {
			expect(translate(undefined, 'No translation for %0', ['en'])).toBe('No translation for en');
			expect(translate({ locale: null }, 'Plain fallback')).toBe('Plain fallback');
			expect(errorSpy).not.toHaveBeenCalled();
		} finally {
			errorSpy.mockRestore();
		}
	});

	it('applies RTL UI metadata without changing content direction', () => {
		const locale = new Locale(
			createUiLanguageConfig('zh-CN', {
				contentLanguage: 'en',
				uiLanguageDirection: 'rtl',
				contentLanguageDirection: 'ltr',
			}),
		);
		const chrome = document.createElement('section');
		const editable = document.createElement('div');

		applyUiLanguageAttributes(chrome, locale);
		applyContentLanguageAttributes(editable, locale);

		expect(chrome.getAttribute('lang')).toBe('zh-CN');
		expect(chrome.getAttribute('dir')).toBe('rtl');
		expect(chrome.classList.contains('ck-ui-rtl')).toBe(true);
		expect(editable.getAttribute('lang')).toBe('en');
		expect(editable.getAttribute('dir')).toBe('ltr');
		expect(editable.classList.contains('ck-content-ltr')).toBe(true);
	});

	it('renders toolbar labels and UI direction from the locale catalog', () => {
		const locale = new Locale(createUiLanguageConfig('zh-CN', { uiLanguageDirection: 'rtl' }));
		const toolbar = new ToolbarView(locale);
		toolbar.render();

		expect(toolbar.element?.getAttribute('aria-label')).toBe('编辑器工具栏');
		expect(toolbar.element?.getAttribute('dir')).toBe('rtl');
		expect(toolbar.element?.getAttribute('data-editor-clone-ui-direction')).toBe('rtl');
		expect(toolbar.element?.querySelector('.ck-toolbar__overflow-button')?.getAttribute('aria-label')).toBe(
			'更多操作',
		);

		toolbar.destroy();
	});
});
