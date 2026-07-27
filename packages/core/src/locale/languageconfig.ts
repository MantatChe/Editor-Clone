// SPDX-License-Identifier: MIT

import type { LanguageDirection, LocaleOptions, TranslationsMap } from '@editor-clone/utils';

export type LocaleMessageCatalog = TranslationsMap;

export interface LocaleCatalogConfig {
	readonly language?: string;
	readonly uiLanguage?: string;
	readonly contentLanguage?: string;
	readonly uiLanguageDirection?: LanguageDirection;
	readonly contentLanguageDirection?: LanguageDirection;
	readonly messages?: LocaleMessageCatalog;
	readonly translations?: LocaleMessageCatalog;
}

export interface LanguageConfig extends Partial<LocaleOptions> {
	readonly language?: string;
	readonly catalog?: LocaleMessageCatalog | LocaleCatalogConfig;
	readonly catalogs?: ReadonlyArray<LocaleMessageCatalog | LocaleCatalogConfig>;
}

export type LanguageConfigInput = string | LanguageConfig | null | undefined;

export const DEFAULT_LOCALE_OPTIONS: Readonly<Required<Pick<LocaleOptions, 'uiLanguage' | 'contentLanguage'>>> &
	Readonly<Pick<LocaleOptions, 'uiLanguageDirection' | 'contentLanguageDirection' | 'translations'>> = Object.freeze({
	uiLanguage: 'en',
	contentLanguage: 'en',
	uiLanguageDirection: 'ltr',
	contentLanguageDirection: 'ltr',
	translations: Object.freeze({}),
});

const RTL_LANGUAGE_RE = /^(?:ar|arc|ckb|dv|div|fa|ha|he|khw|ks|ku|ps|sd|ug|ur|yi)(?:-|$)/i;

/**
 * Infers the visual direction for a BCP-47 language tag.
 */
export function languageDirectionFor(language: string | null | undefined): LanguageDirection {
	return language && RTL_LANGUAGE_RE.test(language.trim()) ? 'rtl' : 'ltr';
}

/**
 * Normalizes editor language configuration into the Locale constructor contract.
 *
 * String shorthand configures both UI and content languages. Object shorthand can
 * merge one or more catalogs before final per-editor translation overrides.
 */
export function normalizeLanguageConfig(
	input: LanguageConfigInput,
	defaults: LocaleOptions = DEFAULT_LOCALE_OPTIONS,
): LocaleOptions {
	const base = normalizeLocaleOptions(defaults);
	if (typeof input === 'string') {
		const language = normalizeLanguageTag(input) || base.uiLanguage;
		return {
			...base,
			uiLanguage: language,
			contentLanguage: language,
			uiLanguageDirection: languageDirectionFor(language),
			contentLanguageDirection: languageDirectionFor(language),
		};
	}

	if (!input) return base;

	const uiLanguage = normalizeLanguageTag(input.uiLanguage ?? input.language) || base.uiLanguage;
	const contentLanguage =
		normalizeLanguageTag(input.contentLanguage ?? (input.uiLanguage === undefined ? input.language : undefined)) ||
		base.contentLanguage ||
		uiLanguage;
	const catalogTranslations = mergeCatalogTranslations(input.catalogs, input.catalog);
	const translations = {
		...(base.translations ?? {}),
		...catalogTranslations,
		...(input.translations ?? {}),
	};

	return {
		uiLanguage,
		contentLanguage,
		uiLanguageDirection: input.uiLanguageDirection ?? languageDirectionFor(uiLanguage),
		contentLanguageDirection: input.contentLanguageDirection ?? languageDirectionFor(contentLanguage),
		translations,
	};
}

function normalizeLocaleOptions(options: LocaleOptions): LocaleOptions {
	const uiLanguage = normalizeLanguageTag(options.uiLanguage) || 'en';
	const contentLanguage = normalizeLanguageTag(options.contentLanguage) || uiLanguage;
	return {
		uiLanguage,
		contentLanguage,
		uiLanguageDirection: options.uiLanguageDirection ?? languageDirectionFor(uiLanguage),
		contentLanguageDirection: options.contentLanguageDirection ?? languageDirectionFor(contentLanguage),
		translations: { ...(options.translations ?? {}) },
	};
}

function mergeCatalogTranslations(
	catalogs: LanguageConfig['catalogs'],
	catalog: LanguageConfig['catalog'],
): TranslationsMap {
	const out: TranslationsMap = {};
	for (const item of [...(catalogs ?? []), catalog]) {
		if (!item) continue;
		Object.assign(out, readCatalogMessages(item));
	}
	return out;
}

function readCatalogMessages(catalog: LocaleMessageCatalog | LocaleCatalogConfig): TranslationsMap {
	if (isLocaleCatalogConfig(catalog)) {
		return { ...(catalog.messages ?? catalog.translations ?? {}) };
	}
	return { ...(catalog as LocaleMessageCatalog) };
}

function isLocaleCatalogConfig(catalog: LocaleMessageCatalog | LocaleCatalogConfig): catalog is LocaleCatalogConfig {
	const record = catalog as Record<string, unknown>;
	return isTranslationsMap(record.messages) || isTranslationsMap(record.translations);
}

function isTranslationsMap(value: unknown): value is TranslationsMap {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeLanguageTag(input: string | undefined): string {
	return typeof input === 'string' ? input.trim() : '';
}
