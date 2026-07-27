// SPDX-License-Identifier: MIT

/**
 * A lightweight, zero-dependency syntax tokenizer.
 *
 * Each language is defined as a set of ordered rules. Rules are tried
 * greedily from the current position; the first match wins.
 * The tokenizer iterates character-by-character when no rule matches,
 * so it is simple but correct for basic keyword/string/comment/number
 * highlighting.
 */

// ── Public types ──────────────────────────────────────────────────────

export type HighlightTokenKind =
	| 'keyword'
	| 'string'
	| 'comment'
	| 'number'
	| 'literal'
	| 'function'
	| 'property';

export interface HighlightToken {
	readonly kind: HighlightTokenKind;
	readonly start: number;
	readonly end: number;
}

// ── Rule definition ───────────────────────────────────────────────────

interface TokenRule {
	readonly kind: HighlightTokenKind;
	/** Try to match at `pos` in `text`. Return the *end* offset or -1. */
	match(text: string, pos: number): number;
}

// ── Rule factories ────────────────────────────────────────────────────

/** Match a set of whole-word keywords (case-sensitive). */
function keywordRule(words: readonly string[], kind: HighlightTokenKind = 'keyword'): TokenRule {
	const set = new Set(words);
	const maxLen = Math.max(...words.map(w => w.length));
	return {
		kind,
		match(text: string, pos: number): number {
			if (pos > 0 && isIdentChar(text.charCodeAt(pos - 1))) return -1;
			for (let len = maxLen; len >= 1; len--) {
				const candidate = text.substring(pos, pos + len);
				if (set.has(candidate) && !isIdentChar(text.charCodeAt(pos + len))) {
					return pos + len;
				}
			}
			return -1;
		},
	};
}

/** Match single-line comments starting with `prefix`. */
function lineCommentRule(prefix: string): TokenRule {
	return {
		kind: 'comment',
		match(text: string, pos: number): number {
			if (!text.startsWith(prefix, pos)) return -1;
			const nl = text.indexOf('\n', pos);
			return nl === -1 ? text.length : nl;
		},
	};
}

/** Match block comments between `open` and `close`. */
function blockCommentRule(open: string, close: string): TokenRule {
	return {
		kind: 'comment',
		match(text: string, pos: number): number {
			if (!text.startsWith(open, pos)) return -1;
			const end = text.indexOf(close, pos + open.length);
			return end === -1 ? text.length : end + close.length;
		},
	};
}

/** Match strings with the given delimiter. Supports backslash escapes. */
function stringRule(delimiter: string): TokenRule {
	return {
		kind: 'string',
		match(text: string, pos: number): number {
			if (!text.startsWith(delimiter, pos)) return -1;
			let i = pos + delimiter.length;
			while (i < text.length) {
				if (text[i] === '\\') {
					i += 2;
					continue;
				}
				if (text.startsWith(delimiter, i)) return i + delimiter.length;
				if (delimiter.length === 1 && text[i] === '\n') return i;
				i++;
			}
			return text.length;
		},
	};
}

/** Match template literals (backtick strings) for JS/TS. */
function templateLiteralRule(): TokenRule {
	return {
		kind: 'string',
		match(text: string, pos: number): number {
			if (text[pos] !== '`') return -1;
			let i = pos + 1;
			while (i < text.length) {
				if (text[i] === '\\') {
					i += 2;
					continue;
				}
				if (text[i] === '`') return i + 1;
				i++;
			}
			return text.length;
		},
	};
}

/** Match numeric literals (integers, floats, hex, octal, binary, underscores). */
function numberRule(): TokenRule {
	const NUMBER_RE = /^(?:0[xX][\da-fA-F_]+|0[oO][0-7_]+|0[bB][01_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d[\d_]*)?)(?!\w)/;
	return {
		kind: 'number',
		match(text: string, pos: number): number {
			// Numbers must not follow an identifier character.
			if (pos > 0 && isIdentChar(text.charCodeAt(pos - 1))) return -1;
			const m = NUMBER_RE.exec(text.substring(pos));
			return m ? pos + m[0].length : -1;
		},
	};
}

/** Match an identifier followed by `(`, classify as function. */
function functionCallRule(): TokenRule {
	const FN_RE = /^([a-zA-Z_$][\w$]*)\s*\(/;
	return {
		kind: 'function',
		match(text: string, pos: number): number {
			if (pos > 0 && isIdentChar(text.charCodeAt(pos - 1))) return -1;
			const m = FN_RE.exec(text.substring(pos));
			if (!m) return -1;
			// Only color the identifier, not the paren.
			return pos + m[1]!.length;
		},
	};
}

/** Match an identifier preceded by `.`, classify as property. */
function propertyAccessRule(): TokenRule {
	const PROP_RE = /^\.([a-zA-Z_$][\w$]*)/;
	return {
		kind: 'property',
		match(text: string, pos: number): number {
			if (text[pos] !== '.') return -1;
			const m = PROP_RE.exec(text.substring(pos));
			if (!m) return -1;
			// Include the dot in the highlight.
			return pos + m[0].length;
		},
	};
}

/** Match HTML/XML tags: `<tagName` and `</tagName`. */
function htmlTagRule(): TokenRule {
	const TAG_RE = /^<\/?([a-zA-Z][\w-]*)/;
	return {
		kind: 'keyword',
		match(text: string, pos: number): number {
			if (text[pos] !== '<') return -1;
			const m = TAG_RE.exec(text.substring(pos));
			return m ? pos + m[0].length : -1;
		},
	};
}

/** Match HTML/XML attribute names before `=` or as boolean attributes before tag end. */
function htmlAttrRule(): TokenRule {
	const ATTR_RE = /^([a-zA-Z_][\w-]*)(?=\s*=|\s*(?:\/?>|\s+[a-zA-Z_][\w-]*(?:\s*=|\s*(?:\/?>))))/;
	return {
		kind: 'property',
		match(text: string, pos: number): number {
			// Only match after whitespace (not at start of tag name position).
			if (pos > 0 && !isWhitespace(text.charCodeAt(pos - 1))) return -1;
			const m = ATTR_RE.exec(text.substring(pos));
			if (!m) return -1;
			return pos + m[1]!.length;
		},
	};
}

/** Match CSS selectors (simplified: `.class`, `#id`, element names before `{`). */
function cssSelectorRule(): TokenRule {
	const SEL_RE = /^([.#]?[a-zA-Z_-][\w-]*)/;
	return {
		kind: 'keyword',
		match(text: string, pos: number): number {
			// Only at line start or after `}`, `,`, whitespace.
			if (pos > 0) {
				const prev = text[pos - 1];
				if (prev !== '\n' && prev !== '}' && prev !== ',' && prev !== ' ' && prev !== '\t') return -1;
			}
			// Heuristic: check if we're inside a block (between `{` and `}`). If so, skip.
			const lastOpen = text.lastIndexOf('{', pos);
			const lastClose = text.lastIndexOf('}', pos);
			if (lastOpen > lastClose) return -1;

			const m = SEL_RE.exec(text.substring(pos));
			return m ? pos + m[0].length : -1;
		},
	};
}

/** Match CSS property names (word followed by `:` inside a block). */
function cssPropertyRule(): TokenRule {
	const PROP_RE = /^([a-zA-Z-][\w-]*)\s*:/;
	return {
		kind: 'property',
		match(text: string, pos: number): number {
			// Must be inside a `{ }` block.
			const lastOpen = text.lastIndexOf('{', pos);
			const lastClose = text.lastIndexOf('}', pos);
			if (lastOpen <= lastClose) return -1;

			if (pos > 0 && isIdentChar(text.charCodeAt(pos - 1))) return -1;
			const m = PROP_RE.exec(text.substring(pos));
			if (!m) return -1;
			return pos + m[1]!.length;
		},
	};
}

/** Match JSON property keys (double-quoted string followed by `:`). */
function jsonKeyRule(): TokenRule {
	return {
		kind: 'property',
		match(text: string, pos: number): number {
			if (text[pos] !== '"') return -1;
			let i = pos + 1;
			while (i < text.length) {
				if (text[i] === '\\') {
					i += 2;
					continue;
				}
				if (text[i] === '"') {
					const afterQuote = i + 1;
					// Skip whitespace after closing quote.
					let j = afterQuote;
					while (j < text.length && (text[j] === ' ' || text[j] === '\t')) j++;
					if (text[j] === ':') return afterQuote;
					return -1;
				}
				if (text[i] === '\n') return -1;
				i++;
			}
			return -1;
		},
	};
}

/** Match Python triple-quoted strings. */
function tripleQuoteRule(delimiter: string): TokenRule {
	const tripleDelim = delimiter.repeat(3);
	return {
		kind: 'string',
		match(text: string, pos: number): number {
			if (!text.startsWith(tripleDelim, pos)) return -1;
			const end = text.indexOf(tripleDelim, pos + 3);
			return end === -1 ? text.length : end + 3;
		},
	};
}

/** Match Python decorators `@name`. */
function decoratorRule(): TokenRule {
	const DEC_RE = /^@([a-zA-Z_][\w.]*)/;
	return {
		kind: 'literal',
		match(text: string, pos: number): number {
			if (text[pos] !== '@') return -1;
			if (pos > 0 && text[pos - 1] !== '\n' && pos !== 0 && !isWhitespace(text.charCodeAt(pos - 1))) return -1;
			const m = DEC_RE.exec(text.substring(pos));
			return m ? pos + m[0].length : -1;
		},
	};
}

// ── Language definitions ──────────────────────────────────────────────

const JS_KEYWORDS = [
	'async', 'await', 'break', 'case', 'catch', 'class', 'const',
	'continue', 'debugger', 'default', 'delete', 'do', 'else',
	'export', 'extends', 'finally', 'for', 'from', 'function',
	'if', 'import', 'in', 'instanceof', 'let', 'new', 'of',
	'return', 'static', 'super', 'switch', 'this', 'throw',
	'try', 'typeof', 'var', 'void', 'while', 'with', 'yield',
];

const JS_LITERALS = ['true', 'false', 'null', 'undefined', 'NaN', 'Infinity'];

const TS_EXTRA_KEYWORDS = [
	'abstract', 'as', 'declare', 'enum', 'implements', 'interface',
	'is', 'keyof', 'module', 'namespace', 'never', 'readonly',
	'type', 'unknown', 'any', 'boolean', 'number', 'string',
	'symbol', 'bigint', 'object', 'void', 'infer', 'satisfies',
	'override', 'private', 'protected', 'public',
];

const PYTHON_KEYWORDS = [
	'and', 'as', 'assert', 'async', 'await', 'break', 'class',
	'continue', 'def', 'del', 'elif', 'else', 'except', 'finally',
	'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda',
	'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try',
	'while', 'with', 'yield', 'match', 'case', 'type',
];

const PYTHON_LITERALS = ['True', 'False', 'None'];

const PYTHON_BUILTINS = [
	'print', 'len', 'range', 'int', 'str', 'float', 'list', 'dict',
	'set', 'tuple', 'bool', 'type', 'isinstance', 'issubclass',
	'super', 'enumerate', 'zip', 'map', 'filter', 'sorted',
	'reversed', 'input', 'open', 'hasattr', 'getattr', 'setattr',
	'property', 'staticmethod', 'classmethod', 'abs', 'max', 'min',
	'sum', 'any', 'all', 'next', 'iter', 'repr', 'format', 'id',
	'hex', 'oct', 'bin', 'chr', 'ord', 'hash', 'round', 'pow',
	'divmod', 'complex', 'bytes', 'bytearray', 'memoryview',
	'frozenset', 'slice', 'object', 'Exception', 'ValueError',
	'TypeError', 'KeyError', 'IndexError', 'AttributeError',
	'RuntimeError', 'StopIteration', 'NotImplementedError',
	'OSError', 'IOError', 'FileNotFoundError',
];

const BASH_KEYWORDS = [
	'if', 'then', 'else', 'elif', 'fi', 'case', 'esac', 'for',
	'while', 'until', 'do', 'done', 'in', 'function', 'select',
	'return', 'exit', 'break', 'continue', 'local', 'declare',
	'export', 'readonly', 'unset', 'set', 'shift', 'trap',
	'source', 'eval', 'exec',
];

const CSS_VALUE_KEYWORDS = [
	'inherit', 'initial', 'unset', 'revert', 'none', 'auto',
	'block', 'inline', 'flex', 'grid', 'absolute', 'relative',
	'fixed', 'sticky', 'hidden', 'visible', 'scroll', 'center',
	'left', 'right', 'top', 'bottom', 'transparent', 'solid',
	'dashed', 'dotted', 'normal', 'bold', 'italic', 'nowrap',
	'wrap', 'important',
];

const JSON_LITERALS = ['true', 'false', 'null'];

function buildJsRules(): TokenRule[] {
	return [
		lineCommentRule('//'),
		blockCommentRule('/*', '*/'),
		templateLiteralRule(),
		stringRule('"'),
		stringRule("'"),
		keywordRule(JS_KEYWORDS),
		keywordRule(JS_LITERALS, 'literal'),
		numberRule(),
		functionCallRule(),
		propertyAccessRule(),
	];
}

function buildTsRules(): TokenRule[] {
	return [
		lineCommentRule('//'),
		blockCommentRule('/*', '*/'),
		templateLiteralRule(),
		stringRule('"'),
		stringRule("'"),
		keywordRule([...JS_KEYWORDS, ...TS_EXTRA_KEYWORDS]),
		keywordRule(JS_LITERALS, 'literal'),
		numberRule(),
		functionCallRule(),
		propertyAccessRule(),
	];
}

function buildPythonRules(): TokenRule[] {
	return [
		lineCommentRule('#'),
		tripleQuoteRule('"'),
		tripleQuoteRule("'"),
		stringRule('"'),
		stringRule("'"),
		decoratorRule(),
		keywordRule(PYTHON_KEYWORDS),
		keywordRule(PYTHON_LITERALS, 'literal'),
		keywordRule(PYTHON_BUILTINS, 'function'),
		numberRule(),
		functionCallRule(),
		propertyAccessRule(),
	];
}

function buildHtmlRules(): TokenRule[] {
	return [
		blockCommentRule('<!--', '-->'),
		stringRule('"'),
		stringRule("'"),
		htmlTagRule(),
		htmlAttrRule(),
		numberRule(),
	];
}

function buildCssRules(): TokenRule[] {
	return [
		blockCommentRule('/*', '*/'),
		stringRule('"'),
		stringRule("'"),
		cssSelectorRule(),
		cssPropertyRule(),
		keywordRule(CSS_VALUE_KEYWORDS, 'literal'),
		numberRule(),
	];
}

function buildJsonRules(): TokenRule[] {
	return [
		jsonKeyRule(),
		stringRule('"'),
		keywordRule(JSON_LITERALS, 'literal'),
		numberRule(),
	];
}

function buildBashRules(): TokenRule[] {
	return [
		lineCommentRule('#'),
		stringRule('"'),
		stringRule("'"),
		keywordRule(BASH_KEYWORDS),
		numberRule(),
		functionCallRule(),
	];
}

// ── Language registry ─────────────────────────────────────────────────

const LANGUAGE_RULES: ReadonlyMap<string, () => TokenRule[]> = new Map([
	['javascript', buildJsRules],
	['js', buildJsRules],
	['typescript', buildTsRules],
	['ts', buildTsRules],
	['python', buildPythonRules],
	['py', buildPythonRules],
	['html', buildHtmlRules],
	['xml', buildHtmlRules],
	['markup', buildHtmlRules],
	['css', buildCssRules],
	['json', buildJsonRules],
	['bash', buildBashRules],
	['shell', buildBashRules],
	['sh', buildBashRules],
]);

/** Lazy-initialized cache of compiled rule sets. */
const rulesCache = new Map<string, TokenRule[]>();

function getRules(language: string): TokenRule[] | null {
	const normalized = language.trim().toLowerCase();
	if (rulesCache.has(normalized)) return rulesCache.get(normalized)!;
	const factory = LANGUAGE_RULES.get(normalized);
	if (!factory) return null;
	const rules = factory();
	rulesCache.set(normalized, rules);
	return rules;
}

// ── Tokenizer ─────────────────────────────────────────────────────────

/**
 * Returns an array of supported language identifiers (all aliases).
 */
export function getSupportedLanguages(): readonly string[] {
	return [...LANGUAGE_RULES.keys()];
}

/**
 * Tokenize `text` according to `language` rules.
 *
 * Returns an array of `HighlightToken` with absolute character offsets
 * into `text`. Unrecognised spans are simply omitted (left as plain text).
 *
 * The tokenizer is greedy: at each position it tries every rule in
 * priority order. The first match wins and advances the cursor.
 *
 * @param language - Language identifier (e.g. 'javascript', 'python').
 * @param text     - The full source text to tokenize.
 * @returns        - Array of tokens with `kind`, `start`, `end`.
 */
export function tokenize(language: string, text: string): HighlightToken[] {
	if (!text) return [];
	const rules = getRules(language);
	if (!rules || rules.length === 0) return [];

	const tokens: HighlightToken[] = [];
	let pos = 0;

	while (pos < text.length) {
		let matched = false;
		for (const rule of rules) {
			const end = rule.match(text, pos);
			if (end > pos) {
				tokens.push({ kind: rule.kind, start: pos, end });
				pos = end;
				matched = true;
				break;
			}
		}
		if (!matched) pos++;
	}

	return tokens;
}

// ── Helpers ───────────────────────────────────────────────────────────

function isIdentChar(code: number): boolean {
	// a-z, A-Z, 0-9, _, $
	return (
		(code >= 97 && code <= 122) ||
		(code >= 65 && code <= 90) ||
		(code >= 48 && code <= 57) ||
		code === 95 ||
		code === 36
	);
}

function isWhitespace(code: number): boolean {
	return code === 32 || code === 9 || code === 10 || code === 13;
}
