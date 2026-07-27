// SPDX-License-Identifier: MIT

export interface GhsAllowRule {
	name: string | RegExp;
	attributes?: true | readonly string[] | Readonly<Record<string, GhsAttributeValueMatcher>>;
	classes?: true | readonly string[];
	styles?: true | Readonly<Record<string, string | true>>;
}

export type GhsAttributeValueMatcher = true | string | RegExp | readonly string[];

export interface GhsContentReplaceRule {
	readonly pattern: RegExp;
	readonly replacement?: string;
}

export interface GhsContentFilterConfig {
	/** Matches removed from source input before HTML parsing. */
	readonly remove?: readonly RegExp[];
	/** Matches replaced in declaration order before HTML parsing. */
	readonly replace?: readonly GhsContentReplaceRule[];
}

export interface GhsConfig {
	allow?: readonly GhsAllowRule[];
	disallow?: readonly GhsAllowRule[];
	/**
	 * Narrow regular expressions for trusted source tokens that must remain
	 * atomic and byte-stable through editing and undo/redo.
	 */
	protect?: readonly RegExp[];
	/**
	 * Source-input filtering shared by initial data, setData, insertHtml, and
	 * HTML clipboard input.
	 */
	contentFilter?: GhsContentFilterConfig;
}

const DEFAULT_CONFIG: GhsConfig = {
	allow: [],
	disallow: [],
};

/** Reads integrator GHS configuration with strict default deny. */
export function readGhsConfig(config: unknown): GhsConfig {
	if (!config || typeof config !== 'object') return DEFAULT_CONFIG;
	const value = config as GhsConfig;
	const contentFilter = value.contentFilter;
	return {
		allow: Array.isArray(value.allow) ? value.allow : [],
		disallow: Array.isArray(value.disallow) ? value.disallow : [],
		protect: Array.isArray(value.protect)
			? value.protect.filter((pattern): pattern is RegExp => pattern instanceof RegExp)
			: [],
		contentFilter:
			contentFilter && typeof contentFilter === 'object'
				? {
						remove: Array.isArray(contentFilter.remove)
							? contentFilter.remove.filter((pattern): pattern is RegExp => pattern instanceof RegExp)
							: [],
						replace: Array.isArray(contentFilter.replace)
							? contentFilter.replace.filter(
									(rule): rule is GhsContentReplaceRule =>
										!!rule &&
										typeof rule === 'object' &&
										rule.pattern instanceof RegExp &&
										(rule.replacement === undefined || typeof rule.replacement === 'string'),
								)
							: [],
					}
				: undefined,
	};
}

/** Returns true when the view element name is explicitly allowed and not denied. */
export function isGhsElementAllowed(viewName: string, config: GhsConfig): boolean {
	const disallow = config.disallow ?? [];
	const allow = config.allow ?? [];
	if (disallow.some(rule => ghsRuleNameMatches(rule.name, viewName))) return false;
	return allow.some(rule => ghsRuleNameMatches(rule.name, viewName));
}

/** Returns the first explicit allow rule for a view element unless it is denied. */
export function findGhsAllowRule(viewName: string, config: GhsConfig): GhsAllowRule | null {
	const disallow = config.disallow ?? [];
	if (disallow.some(rule => ghsRuleNameMatches(rule.name, viewName))) return null;
	return (config.allow ?? []).find(rule => ghsRuleNameMatches(rule.name, viewName)) ?? null;
}

function ghsRuleNameMatches(pattern: string | RegExp, viewName: string): boolean {
	if (pattern instanceof RegExp) {
		pattern.lastIndex = 0;
		return pattern.test(viewName);
	}
	return pattern === viewName;
}
