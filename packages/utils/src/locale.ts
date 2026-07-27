// SPDX-License-Identifier: MIT

export type LanguageDirection = 'ltr' | 'rtl';
export type TranslationsMap = Record<string, string>;
export type TranslationValues = readonly unknown[] | Record<string, unknown>;

export interface LocaleOptions {
	uiLanguage: string;
	contentLanguage: string;
	uiLanguageDirection?: LanguageDirection;
	contentLanguageDirection?: LanguageDirection;
	translations?: TranslationsMap;
}

export class Locale {
	readonly uiLanguage: string;
	readonly contentLanguage: string;
	readonly uiLanguageDirection: LanguageDirection;
	readonly contentLanguageDirection: LanguageDirection;
	private readonly _translations: TranslationsMap;

	constructor(options: LocaleOptions) {
		this.uiLanguage = options.uiLanguage;
		this.contentLanguage = options.contentLanguage;
		this.uiLanguageDirection = options.uiLanguageDirection ?? 'ltr';
		this.contentLanguageDirection = options.contentLanguageDirection ?? 'ltr';
		this._translations = options.translations ?? {};
	}

	t(message: unknown, values?: TranslationValues): string {
		const normalized = normalizeTranslationMessage(message);
		const messageKey = normalized.message;
		const interpolationValues = values ?? normalized.values;
		if (messageKey === null) return '';

		const translated = this._translations[messageKey];
		const template = typeof translated === 'string' ? translated : messageKey;
		if (!interpolationValues || (Array.isArray(interpolationValues) && interpolationValues.length === 0)) {
			return template;
		}
		return template
			.replace(
				/%([A-Za-z_$][\w$]*|\d+)=([^|%{}]+)\|([^|%{}]+)\|([^|%{}]+)/g,
				(_match, key: string, zero: string, one: string, other: string) =>
					pickPluralBranch(getValue(interpolationValues, key), zero, one, other),
			)
			.replace(/%(\d+)/g, (_match, index: string) => {
				const value = Array.isArray(interpolationValues) ? interpolationValues[Number(index)] : undefined;
				return value == null ? '' : String(value);
			})
			.replace(/\{([A-Za-z_$][\w$]*)\}/g, (_match, key: string) => {
				const value = isTranslationRecord(interpolationValues) ? interpolationValues[key] : undefined;
				return value == null ? '' : String(value);
			});
	}
}

function normalizeTranslationMessage(message: unknown): {
	readonly message: string | null;
	readonly values?: readonly unknown[];
} {
	if (message == null) return { message: null };
	if (Array.isArray(message)) {
		if (message.length === 0) return { message: null, values: [] };
		const [key, ...values] = message;
		const normalized = normalizeTranslationMessage(key);
		return { message: normalized.message, values };
	}
	if (typeof message === 'object') {
		const record = message as { readonly raw?: unknown };
		if (!Object.prototype.hasOwnProperty.call(record, 'raw') || record.raw == null) return { message: null };
		return { message: String(record.raw) };
	}
	return { message: String(message) };
}

function getValue(values: TranslationValues, key: string): unknown {
	if (/^\d+$/.test(key)) {
		return Array.isArray(values) ? values[Number(key)] : undefined;
	}
	return isTranslationRecord(values) ? values[key] : undefined;
}

function isTranslationRecord(values: TranslationValues): values is Record<string, unknown> {
	return !Array.isArray(values);
}

function pickPluralBranch(value: unknown, zero: string, one: string, other: string): string {
	const count = typeof value === 'number' ? value : Number(value);
	if (Number.isFinite(count)) {
		if (count === 0) return zero;
		if (count === 1) return one;
	}
	return other.replace(/#/g, value == null ? '' : String(value));
}
