// SPDX-License-Identifier: MIT

import type { AutoTextTransformRuleId, ResolvedAutoTextTransformConfig } from './config.js';

/** A suffix match that should be replaced at the current collapsed selection. */
export interface AutoTextTransformMatch {
	readonly ruleId: AutoTextTransformRuleId | 'extra';
	readonly start: number;
	readonly end: number;
	readonly replacement: string;
}

type RuleMap = ResolvedAutoTextTransformConfig['transformations'];

/** Returns the first automatic text transformation that matches text before the caret. */
export function matchAutoTextTransform(
	before: string,
	config: ResolvedAutoTextTransformConfig,
): AutoTextTransformMatch | null {
	if (!config.enabled || before.length === 0) return null;
	const enabled = config.transformations;

	return (
		matchExtra(before, config) ??
		matchSymbol(before, enabled) ??
		matchFraction(before, enabled) ??
		matchEllipsis(before, enabled) ??
		matchDash(before, enabled) ??
		matchDoubleQuote(before, config) ??
		matchSingleQuote(before, config)
	);
}

function matchExtra(before: string, config: ResolvedAutoTextTransformConfig): AutoTextTransformMatch | null {
	for (const rule of config.extra) {
		if (isWordLikeExtraRule(rule.from)) {
			const match = matchDelimitedExtra(before, rule.from, rule.to);
			if (match) return match;
			continue;
		}
		if (before.endsWith(rule.from)) return suffix('extra', before, rule.from.length, rule.to);
	}
	return null;
}

function matchDelimitedExtra(before: string, token: string, replacement: string): AutoTextTransformMatch | null {
	const delimiter = before.match(/([\s.,;:!?)]|[}\]])$/u)?.[1];
	if (!delimiter) return null;
	const tokenEnd = before.length - delimiter.length;
	const tokenStart = tokenEnd - token.length;
	if (tokenStart < 0 || before.slice(tokenStart, tokenEnd) !== token) return null;
	if (tokenStart > 0 && isAsciiWord(before[tokenStart - 1]!)) return null;
	return {
		ruleId: 'extra',
		start: tokenStart,
		end: before.length,
		replacement: `${replacement}${delimiter}`,
	};
}

function isWordLikeExtraRule(token: string): boolean {
	return /^[A-Za-z0-9]+$/u.test(token);
}

function matchSymbol(before: string, enabled: RuleMap): AutoTextTransformMatch | null {
	const symbolRules: readonly {
		readonly id: AutoTextTransformRuleId;
		readonly token: string;
		readonly replacement: string;
	}[] = [
		{ id: 'trademark', token: '(tm)', replacement: '™' },
		{ id: 'registeredTrademark', token: '(r)', replacement: '®' },
		{ id: 'copyright', token: '(c)', replacement: '©' },
	];

	const lower = before.toLowerCase();
	for (const rule of symbolRules) {
		if (!enabled[rule.id] || !lower.endsWith(rule.token)) continue;
		return suffix(rule.id, before, rule.token.length, rule.replacement);
	}
	return null;
}

function matchFraction(before: string, enabled: RuleMap): AutoTextTransformMatch | null {
	const fractionRules: readonly {
		readonly id: AutoTextTransformRuleId;
		readonly token: string;
		readonly replacement: string;
	}[] = [
		{ id: 'threeQuarters', token: '3/4', replacement: '¾' },
		{ id: 'oneQuarter', token: '1/4', replacement: '¼' },
		{ id: 'oneHalf', token: '1/2', replacement: '½' },
	];

	for (const rule of fractionRules) {
		if (!enabled[rule.id] || !before.endsWith(rule.token)) continue;
		const start = before.length - rule.token.length;
		if (start > 0 && isAsciiWord(before[start - 1]!)) continue;
		return { ruleId: rule.id, start, end: before.length, replacement: rule.replacement };
	}
	return null;
}

function matchEllipsis(before: string, enabled: RuleMap): AutoTextTransformMatch | null {
	if (!enabled.ellipsis || !before.endsWith('...')) return null;
	return suffix('ellipsis', before, 3, '…');
}

function matchDash(before: string, enabled: RuleMap): AutoTextTransformMatch | null {
	if (enabled.emDash && before.endsWith('--- ')) {
		return suffix('emDash', before, 4, '— ');
	}
	if (enabled.enDash && before.endsWith('-- ')) {
		return suffix('enDash', before, 3, '– ');
	}
	return null;
}

function matchDoubleQuote(before: string, config: ResolvedAutoTextTransformConfig): AutoTextTransformMatch | null {
	if (!config.transformations.doubleQuote || !before.endsWith('"')) return null;
	const prefix = before.slice(0, -1);
	return suffix('doubleQuote', before, 1, shouldOpenQuote(prefix) ? config.quotes.double.opening : config.quotes.double.closing);
}

function matchSingleQuote(before: string, config: ResolvedAutoTextTransformConfig): AutoTextTransformMatch | null {
	if (!config.transformations.singleQuote || !before.endsWith("'")) return null;
	const prefix = before.slice(0, -1);
	return suffix('singleQuote', before, 1, shouldOpenQuote(prefix) ? config.quotes.single.opening : config.quotes.single.closing);
}

function suffix(
	ruleId: AutoTextTransformRuleId | 'extra',
	before: string,
	length: number,
	replacement: string,
): AutoTextTransformMatch {
	return {
		ruleId,
		start: before.length - length,
		end: before.length,
		replacement,
	};
}

function shouldOpenQuote(prefix: string): boolean {
	if (prefix.length === 0) return true;
	const previous = prefix[prefix.length - 1]!;
	return /[\s([{<]/.test(previous) || previous === '—' || previous === '–' || previous === '-';
}

function isAsciiWord(char: string): boolean {
	return /[A-Za-z0-9_]/.test(char);
}
