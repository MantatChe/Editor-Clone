// SPDX-License-Identifier: MIT

export interface InlineAutoformatMatch {
	readonly markerStart: number;
	readonly contentStart: number;
	readonly contentEnd: number;
	readonly markerEnd: number;
	readonly trailingSpace: boolean;
}

export interface BlockAutoformatMatch {
	readonly kind: 'heading' | 'codeBlock' | 'horizontalLine' | 'blockQuote' | 'todoList' | 'bulletedList' | 'numberedList';
	readonly prefixLength: number;
	readonly headingModel?: string;
	readonly language?: string;
	readonly checked?: boolean;
	readonly startIndex?: number;
}

export function matchInlineBold(before: string): InlineAutoformatMatch | null {
	const spaced = before.match(/\*\*([^*\n]+)\*\* $/);
	if (spaced) return toInlineMatch(spaced, before, true, 2, 2);
	const punctuated = before.match(/\*\*([^*\n]+)\*\*[.,;:!?)\]\}…]$/);
	if (punctuated) return toInlineMatch(punctuated, before, true, 2, 2);
	const closed = before.match(/\*\*([^*\n]+)\*\*$/);
	if (closed) return toInlineMatch(closed, before, false, 2, 2);
	return null;
}

export function matchInlineItalic(before: string): InlineAutoformatMatch | null {
	return (
		matchDelimitedItalic(before, /(^|[^*])\*([^*\n]+)\* $/, true) ??
		matchDelimitedItalic(before, /(^|[^*])\*([^*\n]+)\*[.,;:!?)\]\}…]$/, true) ??
		matchDelimitedItalic(before, /(^|[^*])\*([^*\n]+)\*$/, false) ??
		matchDelimitedItalic(before, /(^|[^A-Za-z0-9_])_([^_\n]+)_ $/, true) ??
		matchDelimitedItalic(before, /(^|[^A-Za-z0-9_])_([^_\n]+)_[.,;:!?)\]\}…]$/, true) ??
		matchDelimitedItalic(before, /(^|[^A-Za-z0-9_])_([^_\n]+)_$/, false)
	);
}

export function matchInlineCode(before: string): InlineAutoformatMatch | null {
	return (
		matchDelimitedCode(before, /(^|[^`])`([^`\n]+)` $/, true) ??
		matchDelimitedCode(before, /(^|[^`])`([^`\n]+)`[.,;:!?)\]\}…]$/, true) ??
		matchDelimitedCode(before, /(^|[^`])`([^`\n]+)`$/, false)
	);
}

export function matchInlineCodeAcrossCaret(before: string, after: string): InlineAutoformatMatch | null {
	if (!after.startsWith('`')) return null;
	const match = before.match(/(^|[^`])`([^`\n]+)$/);
	if (!match || !match[2]?.trim()) return null;
	const markerStart = before.length - match[0].length + (match[1] ? match[1].length : 0);
	return {
		markerStart,
		contentStart: markerStart + 1,
		contentEnd: before.length,
		markerEnd: before.length + 1,
		trailingSpace: false,
	};
}

export function matchBlockHeading(before: string, offset: number): BlockAutoformatMatch | null {
	const match = before.match(/^(#{1,6})[ \u00a0]$/);
	if (!match || before.length !== offset) return null;
	return {
		kind: 'heading',
		prefixLength: match[1]!.length + 1,
		headingModel: `heading${match[1]!.length}`,
	};
}

export function matchBlockCodeFence(before: string, offset: number): BlockAutoformatMatch | null {
	if (before === '```' && offset === 3) {
		return { kind: 'codeBlock', prefixLength: 3, language: 'plaintext' };
	}

	const match = before.match(/^```([\w-]*)[ \u00a0]$/);
	if (!match || before.length !== offset) return null;
	const language = match[1] || 'plaintext';
	return { kind: 'codeBlock', prefixLength: before.length, language };
}

export function matchBlockHorizontalLine(before: string, offset: number): BlockAutoformatMatch | null {
	if (before.length !== offset) return null;
	if (/^(-{3,}|\*{3,}|_{3,})[ \u00a0]?$/.test(before)) {
		return { kind: 'horizontalLine', prefixLength: before.length };
	}
	return null;
}

export function matchBlockBlockQuote(before: string, offset: number): BlockAutoformatMatch | null {
	const match = before.match(/^>[ \u00a0]$/);
	if (!match || before.length !== offset) return null;
	return { kind: 'blockQuote', prefixLength: 2 };
}

export function matchBlockTodoList(before: string, offset: number): BlockAutoformatMatch | null {
	if (before.length !== offset) return null;
	if (before === '[ ] ' || before === '[ ]\u00a0') return { kind: 'todoList', prefixLength: 4, checked: false };
	if (before === '[x] ' || before === '[X] ' || before === '[x]\u00a0' || before === '[X]\u00a0') {
		return { kind: 'todoList', prefixLength: 4, checked: true };
	}
	return null;
}

export function matchBlockBulletedList(before: string, offset: number): BlockAutoformatMatch | null {
	if (before.length !== offset) return null;
	// Matches: `- `, `* `, `+ ` at the beginning of a block.
	if (/^[-*+][ \u00a0]$/.test(before)) {
		return { kind: 'bulletedList', prefixLength: 2 };
	}
	return null;
}

export function matchBlockNumberedList(before: string, offset: number): BlockAutoformatMatch | null {
	if (before.length !== offset) return null;
	// Only `1. ` starts an ordered list. Other leading numbers are common prose
	// (dates, numbered references) and should remain text.
	if (before !== '1. ' && before !== '1.\u00a0') return null;
	return {
		kind: 'numberedList',
		prefixLength: before.length,
		startIndex: 1,
	};
}

function toInlineMatch(
	match: RegExpMatchArray,
	before: string,
	trailingSpace: boolean,
	openMarkerLength: number,
	_closeMarkerLength: number,
): InlineAutoformatMatch {
	const full = match[0];
	const trimmed = trailingSpace ? full.slice(0, -1) : full;
	const markerStart = before.length - full.length;
	const contentStart = markerStart + openMarkerLength;
	const contentEnd = contentStart + match[1]!.length;
	return {
		markerStart,
		contentStart,
		contentEnd,
		markerEnd: markerStart + trimmed.length,
		trailingSpace,
	};
}

function matchDelimitedItalic(
	before: string,
	pattern: RegExp,
	trailingSpace: boolean,
): InlineAutoformatMatch | null {
	const match = before.match(pattern);
	if (!match) return null;
	const markerStart = before.length - match[0].length + (match[1] ? match[1].length : 0);
	return {
		markerStart,
		contentStart: markerStart + 1,
		contentEnd: markerStart + 1 + match[2]!.length,
		markerEnd: markerStart + 1 + match[2]!.length + 1,
		trailingSpace,
	};
}

function matchDelimitedCode(
	before: string,
	pattern: RegExp,
	trailingSpace: boolean,
): InlineAutoformatMatch | null {
	const match = before.match(pattern);
	if (!match || !match[2]?.trim()) return null;
	const markerStart = before.length - match[0].length + (match[1] ? match[1].length : 0);
	return {
		markerStart,
		contentStart: markerStart + 1,
		contentEnd: markerStart + 1 + match[2]!.length,
		markerEnd: markerStart + 1 + match[2]!.length + 1,
		trailingSpace,
	};
}
