// SPDX-License-Identifier: MIT

import type { LanguageDirection, Locale } from '@editor-clone/utils';
import { resolveLocale, type TranslationSource } from './translate.js';

export interface UiLanguageAttributesOptions {
	readonly direction?: LanguageDirection;
	readonly language?: string;
}

/**
 * Applies UI language metadata to a chrome/panel root. Content direction is not affected.
 */
export function applyUiLanguageAttributes(
	element: HTMLElement,
	source: TranslationSource,
	options: UiLanguageAttributesOptions = {},
): void {
	const locale = resolveLocale(source);
	const language = options.language ?? locale?.uiLanguage ?? 'en';
	const direction = options.direction ?? locale?.uiLanguageDirection ?? 'ltr';
	element.setAttribute('lang', language);
	element.setAttribute('dir', direction);
	element.setAttribute('data-editor-clone-ui-language', language);
	element.setAttribute('data-editor-clone-ui-direction', direction);
	element.classList.toggle('ck-ui-ltr', direction === 'ltr');
	element.classList.toggle('ck-ui-rtl', direction === 'rtl');
	element.style.direction = direction;
}

/**
 * Applies content language metadata to an editable root, independent of UI direction.
 */
export function applyContentLanguageAttributes(element: HTMLElement, locale: Locale): void {
	element.setAttribute('lang', locale.contentLanguage);
	element.setAttribute('dir', locale.contentLanguageDirection);
	element.setAttribute('data-editor-clone-content-language', locale.contentLanguage);
	element.setAttribute('data-editor-clone-content-direction', locale.contentLanguageDirection);
	element.classList.toggle('ck-content-ltr', locale.contentLanguageDirection === 'ltr');
	element.classList.toggle('ck-content-rtl', locale.contentLanguageDirection === 'rtl');
	element.style.direction = locale.contentLanguageDirection;
}
