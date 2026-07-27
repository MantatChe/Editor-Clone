// SPDX-License-Identifier: MIT

export type DateTimeValue = Date | string | number;

export interface FormatDateTimeOptions {
	readonly timeZone?: string;
}

/**
 * Formats a date with localized strftime-style tokens.
 *
 * Names, digits, date order, day periods, and zone names come from `Intl`.
 * Unknown `%` tokens are intentionally preserved for migration safety.
 */
export function formatDateTime(
	value: DateTimeValue,
	format: string,
	locale: string,
	options: FormatDateTimeOptions = {},
): string {
	const date = toValidDate(value);
	if (!date) throw new RangeError('insert-date-time: invalid date value');

	const resolvedLocale = normalizeLocale(locale);
	const timeZone = normalizeTimeZone(options.timeZone);
	const field = (intlOptions: Intl.DateTimeFormatOptions, type: Intl.DateTimeFormatPartTypes): string =>
		part(date, resolvedLocale, { ...intlOptions, timeZone }, type);
	const numeric = zonedNumericParts(date, timeZone);
	const number = (valueToFormat: number, minimumIntegerDigits = 1): string =>
		new Intl.NumberFormat(resolvedLocale, {
			useGrouping: false,
			minimumIntegerDigits,
		}).format(valueToFormat);
	const weekday = weekdayNumber(numeric.year, numeric.month, numeric.day);
	const hour12Parts = dateTimeParts(date, resolvedLocale, {
		hour: '2-digit',
		hourCycle: 'h12',
		timeZone,
	});
	const hour12 = hour12Parts.find(item => item.type === 'hour')?.value ?? '';
	const dayPeriod = hour12Parts.find(item => item.type === 'dayPeriod')?.value ?? '';

	const replacements: Readonly<Record<string, () => string>> = {
		'%': () => '%',
		a: () => field({ weekday: 'short' }, 'weekday'),
		A: () => field({ weekday: 'long' }, 'weekday'),
		b: () => field({ month: 'short' }, 'month'),
		B: () => field({ month: 'long' }, 'month'),
		c: () => dateTimeFormat(date, resolvedLocale, { dateStyle: 'medium', timeStyle: 'medium', timeZone }),
		C: () => number(Math.floor(numeric.year / 100), 2),
		d: () => field({ day: '2-digit' }, 'day'),
		e: () => field({ day: 'numeric' }, 'day'),
		H: () => field({ hour: '2-digit', hourCycle: 'h23' }, 'hour'),
		I: () => hour12,
		j: () => number(dayOfYear(numeric.year, numeric.month, numeric.day), 3),
		k: () => field({ hour: 'numeric', hourCycle: 'h23' }, 'hour'),
		l: () => hour12.replace(/^[\s0]+/, '') || '0',
		m: () => field({ month: '2-digit' }, 'month'),
		M: () => field({ hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }, 'minute'),
		p: () => dayPeriod,
		P: () => dayPeriod.toLocaleLowerCase(resolvedLocale),
		s: () => String(Math.floor(date.getTime() / 1000)),
		S: () => field({ hour: 'numeric', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }, 'second'),
		u: () => number(weekday === 0 ? 7 : weekday),
		w: () => number(weekday),
		x: () => dateTimeFormat(date, resolvedLocale, { dateStyle: 'short', timeZone }),
		X: () => dateTimeFormat(date, resolvedLocale, { timeStyle: 'medium', timeZone }),
		y: () => field({ year: '2-digit' }, 'year'),
		Y: () => field({ year: 'numeric' }, 'year'),
		z: () => zoneOffset(date, timeZone),
		Z: () => field({ timeZoneName: 'short' }, 'timeZoneName'),
	};

	return String(format).replace(/%([%A-Za-z])/g, (match, token: string) => {
		const replacement = replacements[token];
		return replacement ? replacement() : match;
	});
}

export function toValidDate(value: unknown): Date | null {
	const date =
		value instanceof Date
			? new Date(value.getTime())
			: typeof value === 'string' || typeof value === 'number'
				? new Date(value)
				: null;
	return date && Number.isFinite(date.getTime()) ? date : null;
}

export function normalizeLocale(locale: unknown): string {
	const candidate = typeof locale === 'string' && locale.trim() ? locale.trim() : 'en';
	try {
		return Intl.DateTimeFormat.supportedLocalesOf([candidate])[0] ?? 'en';
	} catch {
		return 'en';
	}
}

export function normalizeTimeZone(timeZone: unknown): string | undefined {
	if (typeof timeZone !== 'string' || !timeZone.trim()) return undefined;
	try {
		return new Intl.DateTimeFormat('en', { timeZone: timeZone.trim() }).resolvedOptions().timeZone;
	} catch {
		return undefined;
	}
}

function dateTimeFormat(date: Date, locale: string, options: Intl.DateTimeFormatOptions): string {
	return new Intl.DateTimeFormat(locale, options).format(date);
}

function dateTimeParts(date: Date, locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormatPart[] {
	return new Intl.DateTimeFormat(locale, options).formatToParts(date);
}

function part(
	date: Date,
	locale: string,
	options: Intl.DateTimeFormatOptions,
	type: Intl.DateTimeFormatPartTypes,
): string {
	return dateTimeParts(date, locale, options).find(item => item.type === type)?.value ?? '';
}

function zonedNumericParts(
	date: Date,
	timeZone: string | undefined,
): { readonly year: number; readonly month: number; readonly day: number } {
	const parts = dateTimeParts(date, 'en-US-u-ca-gregory-nu-latn', {
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		timeZone,
	});
	const value = (type: Intl.DateTimeFormatPartTypes): number => Number(parts.find(item => item.type === type)?.value);
	return { year: value('year'), month: value('month'), day: value('day') };
}

function weekdayNumber(year: number, month: number, day: number): number {
	return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function dayOfYear(year: number, month: number, day: number): number {
	const start = Date.UTC(year, 0, 1);
	const current = Date.UTC(year, month - 1, day);
	return Math.floor((current - start) / 86_400_000) + 1;
}

function zoneOffset(date: Date, timeZone: string | undefined): string {
	const zone = part(date, 'en-US', { timeZoneName: 'longOffset', timeZone }, 'timeZoneName');
	if (zone === 'GMT' || zone === 'UTC') return '+0000';
	const match = zone.match(/(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?/);
	if (!match) return '';
	return `${match[1]}${match[2]!.padStart(2, '0')}${(match[3] ?? '00').padStart(2, '0')}`;
}
