// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';

export type TranslationSource =
	| Locale
	| { get(property: 'locale'): unknown }
	| { readonly locale?: Locale | null }
	| null
	| undefined;

/**
 * Translates a user-facing UI string through a Locale-like source.
 */
export function translate(source: TranslationSource, message: unknown, values?: readonly unknown[]): string {
	const locale = resolveLocale(source);
	const normalized = normalizeFallbackMessage(message);
	const messageText = normalized.message;
	const interpolationValues = values ?? normalized.values;
	if (messageText === null) return '';
	return locale?.t(messageText, interpolationValues) ?? fallbackInterpolate(messageText, interpolationValues);
}

export function resolveLocale(source: TranslationSource): Locale | null {
	if (!source) return null;
	if (isLocale(source)) return source;
	if ('get' in source && typeof source.get === 'function') {
		const locale = source.get('locale');
		return isLocale(locale) ? locale : null;
	}
	if ('locale' in source && isLocale(source.locale)) return source.locale;
	return null;
}

function isLocale(value: unknown): value is Locale {
	return typeof value === 'object' && value !== null && 't' in value && typeof (value as Locale).t === 'function';
}

function fallbackInterpolate(message: unknown, values?: readonly unknown[]): string {
	const normalized = normalizeFallbackMessage(message);
	const messageText = normalized.message;
	const interpolationValues = values ?? normalized.values;
	if (messageText === null) return '';
	if (!interpolationValues || interpolationValues.length === 0) return messageText;
	return messageText.replace(/%(\d+)/g, (_match, index: string) => {
		const value = interpolationValues[Number(index)];
		return value == null ? '' : String(value);
	});
}

function normalizeFallbackMessage(message: unknown): {
	readonly message: string | null;
	readonly values?: readonly unknown[];
} {
	if (message == null) return { message: null };
	if (Array.isArray(message)) {
		if (message.length === 0) return { message: null, values: [] };
		const [key, ...values] = message;
		const normalized = normalizeFallbackMessage(key);
		return { message: normalized.message, values };
	}
	if (typeof message === 'object') {
		const record = message as { readonly raw?: unknown };
		if (!Object.prototype.hasOwnProperty.call(record, 'raw') || record.raw == null) return { message: null };
		return { message: String(record.raw) };
	}
	return { message: String(message) };
}
