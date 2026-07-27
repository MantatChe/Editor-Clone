// SPDX-License-Identifier: MIT

export {
	UI_MESSAGE_KEYS,
	UI_EN_MESSAGES,
	UI_DE_MESSAGES,
	UI_CY_MESSAGES,
	UI_ZH_CN_MESSAGES,
	createUiLanguageConfig,
	getDefaultUiTranslations,
	withDefaultUiLanguageConfig,
	type UiMessageKey,
} from './catalogs.js';
export {
	applyContentLanguageAttributes,
	applyUiLanguageAttributes,
	type UiLanguageAttributesOptions,
} from './direction.js';
export { resolveLocale, translate, type TranslationSource } from './translate.js';
