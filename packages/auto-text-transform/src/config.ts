// SPDX-License-Identifier: MIT

/** Built-in automatic text transformation identifiers. */
export type AutoTextTransformRuleId =
	| 'copyright'
	| 'registeredTrademark'
	| 'trademark'
	| 'oneHalf'
	| 'oneQuarter'
	| 'threeQuarters'
	| 'ellipsis'
	| 'enDash'
	| 'emDash'
	| 'doubleQuote'
	| 'singleQuote';

/** Per-rule enablement map for automatic text transformations. */
export type AutoTextTransformRuleConfig = Partial<Record<AutoTextTransformRuleId, boolean>>;

/** A custom suffix substitution rule applied by the automatic text transform plugin. */
export interface AutoTextTransformExtraRule {
	readonly from: string;
	readonly to: string;
}

/** Opening and closing replacement characters used by quote transformations. */
export interface AutoTextTransformQuotePair {
	readonly opening: string;
	readonly closing: string;
}

/** Custom quote replacement configuration. */
export interface AutoTextTransformQuotesConfig {
	readonly double?: AutoTextTransformQuotePair | readonly [string, string];
	readonly single?: AutoTextTransformQuotePair | readonly [string, string];
}

/** Configuration for the automatic text transformation plugin. */
export interface AutoTextTransformConfig {
	readonly enabled?: boolean;
	readonly transformations?: AutoTextTransformRuleConfig;
	readonly extra?: readonly AutoTextTransformExtraRule[];
	readonly quotes?: AutoTextTransformQuotesConfig;
}

/** Reference Editor-compatible typing transformation group names accepted as an alias. */
export type TypingTransformationGroup = 'quotes' | 'typography' | 'symbols' | 'mathematical' | 'all';

/** Compatibility shape for `typing.transformations` configuration. */
export interface TypingTransformationsConfig {
	readonly include?: readonly (AutoTextTransformRuleId | TypingTransformationGroup)[];
	readonly remove?: readonly (AutoTextTransformRuleId | TypingTransformationGroup)[];
	readonly extra?: readonly AutoTextTransformExtraRule[];
	readonly quotes?: AutoTextTransformQuotesConfig;
}

/** Normalized automatic text transformation configuration. */
export interface ResolvedAutoTextTransformConfig {
	readonly enabled: boolean;
	readonly transformations: Readonly<Record<AutoTextTransformRuleId, boolean>>;
	readonly extra: readonly AutoTextTransformExtraRule[];
	readonly quotes: Readonly<{
		readonly double: AutoTextTransformQuotePair;
		readonly single: AutoTextTransformQuotePair;
	}>;
}

/** Ordered list of built-in automatic text transformation identifiers. */
export const AUTO_TEXT_TRANSFORM_RULE_IDS: readonly AutoTextTransformRuleId[] = [
	'copyright',
	'registeredTrademark',
	'trademark',
	'oneHalf',
	'oneQuarter',
	'threeQuarters',
	'ellipsis',
	'enDash',
	'emDash',
	'doubleQuote',
	'singleQuote',
];

/** Returns normalized automatic text transformation configuration. */
export function readAutoTextTransformConfig(
	config: unknown,
	typingTransformationsConfig: unknown = undefined,
): ResolvedAutoTextTransformConfig {
	const record =
		config && typeof config === 'object' && !Array.isArray(config) ? (config as AutoTextTransformConfig) : {};
	const transforms =
		record.transformations && typeof record.transformations === 'object' && !Array.isArray(record.transformations)
			? record.transformations
			: {};
	const typingTransformations =
		typingTransformationsConfig && typeof typingTransformationsConfig === 'object' && !Array.isArray(typingTransformationsConfig)
			? (typingTransformationsConfig as TypingTransformationsConfig)
			: {};

	const resolved = Object.fromEntries(
		AUTO_TEXT_TRANSFORM_RULE_IDS.map(id => [id, true]),
	) as Record<AutoTextTransformRuleId, boolean>;

	applyTypingTransformationsAlias(resolved, typingTransformations);
	for (const id of AUTO_TEXT_TRANSFORM_RULE_IDS) {
		if (typeof transforms[id] === 'boolean') resolved[id] = transforms[id];
	}

	return {
		enabled: record.enabled !== false,
		transformations: resolved,
		extra: mergeExtraRules(typingTransformations.extra, record.extra),
		quotes: normalizeQuotesConfig(typingTransformations.quotes, record.quotes),
	};
}

function applyTypingTransformationsAlias(
	resolved: Record<AutoTextTransformRuleId, boolean>,
	config: TypingTransformationsConfig,
): void {
	if (Array.isArray(config.include)) {
		for (const id of AUTO_TEXT_TRANSFORM_RULE_IDS) resolved[id] = false;
		for (const id of expandTransformationTokens(config.include)) resolved[id] = true;
	}

	if (Array.isArray(config.remove)) {
		for (const id of expandTransformationTokens(config.remove)) resolved[id] = false;
	}
}

function expandTransformationTokens(tokens: readonly unknown[]): AutoTextTransformRuleId[] {
	const out = new Set<AutoTextTransformRuleId>();
	for (const token of tokens) {
		if (typeof token !== 'string') continue;
		const ids = isTypingTransformationGroup(token)
			? TRANSFORMATION_ALIASES[token]
			: isAutoTextTransformRuleId(token)
			? [token]
			: [];
		for (const id of ids) out.add(id);
	}
	return [...out];
}

function isTypingTransformationGroup(value: string): value is TypingTransformationGroup {
	return Object.prototype.hasOwnProperty.call(TRANSFORMATION_ALIASES, value);
}

function isAutoTextTransformRuleId(value: string): value is AutoTextTransformRuleId {
	return (AUTO_TEXT_TRANSFORM_RULE_IDS as readonly string[]).includes(value);
}

function mergeExtraRules(...sources: readonly unknown[]): AutoTextTransformExtraRule[] {
	return normalizeExtraRules(sources.flatMap(source => (Array.isArray(source) ? source : [])));
}

function normalizeQuotesConfig(...sources: readonly unknown[]): ResolvedAutoTextTransformConfig['quotes'] {
	let double: AutoTextTransformQuotePair = DEFAULT_QUOTES.double;
	let single: AutoTextTransformQuotePair = DEFAULT_QUOTES.single;

	for (const source of sources) {
		if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
		const config = source as AutoTextTransformQuotesConfig;
		double = normalizeQuotePair(config.double) ?? double;
		single = normalizeQuotePair(config.single) ?? single;
	}

	return { double, single };
}

function normalizeQuotePair(value: unknown): AutoTextTransformQuotePair | null {
	const pair = Array.isArray(value)
		? { opening: value[0], closing: value[1] }
		: value && typeof value === 'object'
			? (value as Partial<AutoTextTransformQuotePair>)
			: null;
	if (!pair) return null;
	const opening = normalizeQuoteCharacter(pair.opening);
	const closing = normalizeQuoteCharacter(pair.closing);
	return opening && closing ? { opening, closing } : null;
}

function normalizeQuoteCharacter(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return trimmed.length > 0 && trimmed.length <= 8 ? trimmed : null;
}

function normalizeExtraRules(rules: unknown): AutoTextTransformExtraRule[] {
	if (!Array.isArray(rules)) return [];
	const normalized: AutoTextTransformExtraRule[] = [];
	const seen = new Set<string>();
	for (const rule of rules) {
		if (!rule || typeof rule !== 'object' || Array.isArray(rule)) continue;
		const from = (rule as Partial<AutoTextTransformExtraRule>).from;
		const to = (rule as Partial<AutoTextTransformExtraRule>).to;
		if (typeof from !== 'string' || typeof to !== 'string') continue;
		if (from.length === 0 || from.length > 128 || to.length > 64) continue;
		if (seen.has(from)) continue;
		seen.add(from);
		normalized.push({ from, to });
	}
	return normalized;
}

const TRANSFORMATION_ALIASES: Readonly<Record<TypingTransformationGroup, readonly AutoTextTransformRuleId[]>> = {
	quotes: ['doubleQuote', 'singleQuote'],
	typography: AUTO_TEXT_TRANSFORM_RULE_IDS,
	symbols: ['copyright', 'registeredTrademark', 'trademark'],
	mathematical: ['oneHalf', 'oneQuarter', 'threeQuarters', 'enDash', 'emDash'],
	all: AUTO_TEXT_TRANSFORM_RULE_IDS,
};

const DEFAULT_QUOTES: ResolvedAutoTextTransformConfig['quotes'] = {
	double: { opening: '“', closing: '”' },
	single: { opening: '‘', closing: '’' },
};
