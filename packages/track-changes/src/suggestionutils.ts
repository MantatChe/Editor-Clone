// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { uid } from '@editor-clone/utils';
import {
	DATA_MARKER_ATTR,
	DATA_MARKER_BOUNDARY_ATTR,
	DATA_MARKER_NAME_ATTR,
	SUGGESTION_DATA_ATTR,
	SUGGESTION_ID_ATTR,
	SUGGESTION_MARKER_PREFIX,
	SUGGESTION_TYPE_ATTR,
} from './constants.js';
import type { SerializedSuggestion, Suggestion, SuggestionInput, SuggestionType, SuggestionUser } from './types.js';

const SAFE_SUGGESTION_ID = /[^a-z0-9._-]+/giu;
const MAX_SUGGESTION_ID_LENGTH = 96;
const DEFAULT_USER: SuggestionUser = { id: 'anonymous', name: 'Anonymous' };
const UNQUOTED_ATTRIBUTE_VALUE_PATTERN = '[^\\s"\'=<>`]+';
const GRAPHEME_SEGMENTER =
	typeof Intl !== 'undefined' && 'Segmenter' in Intl
		? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
		: null;

export function normalizeSuggestionId(id: unknown = uid()): string {
	const raw = String(id ?? '')
		.trim()
		.replace(/^suggestion:/iu, '');
	const normalized = raw
		.replace(SAFE_SUGGESTION_ID, '-')
		.replace(/^-+|-+$/gu, '')
		.slice(0, MAX_SUGGESTION_ID_LENGTH);
	return normalized || uid();
}

export function suggestionMarkerName(suggestionId: unknown): string {
	return `${SUGGESTION_MARKER_PREFIX}${normalizeSuggestionId(suggestionId)}`;
}

export function isSuggestionMarkerName(name: string): boolean {
	return name.startsWith(SUGGESTION_MARKER_PREFIX) && name.length > SUGGESTION_MARKER_PREFIX.length;
}

export function suggestionIdFromMarkerName(name: string): string | null {
	return isSuggestionMarkerName(name) ? normalizeSuggestionId(name.slice(SUGGESTION_MARKER_PREFIX.length)) : null;
}

export function normalizeSuggestionUser(input: Partial<SuggestionUser> | undefined): SuggestionUser {
	const id = String(input?.id ?? DEFAULT_USER.id).trim() || DEFAULT_USER.id;
	const name = String(input?.name ?? id).trim() || id;
	const color = typeof input?.color === 'string' && input.color.trim() ? input.color.trim() : undefined;
	return color ? { id, name, color } : { id, name };
}

export function createSuggestion(
	input: SuggestionInput,
	fallbackAuthor: Partial<SuggestionUser> | undefined,
	now = Date.now,
): Suggestion {
	const createdAt = input.createdAt ?? new Date(now()).toISOString();
	const conflictsWith = uniqueIds(input.conflictsWith ?? []);
	return {
		id: normalizeSuggestionId(input.id),
		type: input.type,
		status: input.status ?? 'pending',
		author: normalizeSuggestionUser(input.author ?? fallbackAuthor),
		createdAt,
		updatedAt: input.updatedAt ?? createdAt,
		originalText: input.originalText,
		proposedText: input.proposedText,
		conflictsWith,
		resolution: input.resolution,
	};
}

export function cloneSuggestion(suggestion: Suggestion): Suggestion {
	return {
		...suggestion,
		author: { ...suggestion.author },
		conflictsWith: [...suggestion.conflictsWith],
	};
}

export function serializeSuggestion(suggestion: Suggestion): string {
	const payload: SerializedSuggestion = {
		id: suggestion.id,
		type: suggestion.type,
		status: suggestion.status,
		author: suggestion.author,
		createdAt: suggestion.createdAt,
		updatedAt: suggestion.updatedAt,
		originalText: suggestion.originalText,
		proposedText: suggestion.proposedText,
		conflictsWith: suggestion.conflictsWith,
		resolution: suggestion.resolution,
	};
	return encodeURIComponent(JSON.stringify(payload));
}

export function parseSerializedSuggestion(value: string | null | undefined): SerializedSuggestion | null {
	if (!value) return null;
	try {
		const parsed = JSON.parse(decodeURIComponent(value)) as Partial<SerializedSuggestion>;
		if (!parsed || typeof parsed.id !== 'string' || !isSuggestionType(parsed.type)) return null;
		return {
			id: normalizeSuggestionId(parsed.id),
			type: parsed.type,
			status: parsed.status === 'accepted' || parsed.status === 'rejected' ? parsed.status : 'pending',
			author: parsed.author,
			createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : undefined,
			updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
			originalText: typeof parsed.originalText === 'string' ? parsed.originalText : undefined,
			proposedText: typeof parsed.proposedText === 'string' ? parsed.proposedText : undefined,
			conflictsWith: Array.isArray(parsed.conflictsWith) ? uniqueIds(parsed.conflictsWith) : [],
			resolution: typeof parsed.resolution === 'string' ? parsed.resolution : undefined,
		};
	} catch {
		return null;
	}
}

export function extractSerializedSuggestions(html: string): SerializedSuggestion[] {
	const suggestions = new Map<string, SerializedSuggestion>();
	for (const tag of matchSuggestionBoundaryTags(html)) {
		if (tag.boundary !== 'start') continue;
		const parsed = parseSerializedSuggestion(getAttribute(tag.attributes, SUGGESTION_DATA_ATTR));
		const id = parsed?.id ?? getSuggestionIdFromAttributes(tag.attributes);
		const type = parsed?.type ?? getSuggestionTypeFromAttributes(tag.attributes);
		if (!id || !type) continue;
		suggestions.set(id, parsed ?? { id, type });
	}
	return [...suggestions.values()];
}

export function injectSuggestionMarkerAttributes(html: string): string {
	return html.replace(suggestionBoundaryTagPattern(), (match: string, boundary: string, rawAttributes: string) => {
		const suggestionId = getSuggestionIdFromAttributes(rawAttributes);
		const markerName =
			getAttribute(rawAttributes, DATA_MARKER_NAME_ATTR) ??
			(suggestionId ? suggestionMarkerName(suggestionId) : null);
		if (!markerName) return match;
		let attributes = rawAttributes;
		attributes = ensureAttribute(
			attributes,
			SUGGESTION_ID_ATTR,
			suggestionId ?? suggestionIdFromMarkerName(markerName) ?? markerName,
		);
		attributes = ensureAttribute(attributes, DATA_MARKER_ATTR, 'suggestion');
		attributes = ensureAttribute(attributes, DATA_MARKER_NAME_ATTR, markerName);
		attributes = ensureAttribute(attributes, DATA_MARKER_BOUNDARY_ATTR, boundary);
		return `<suggestion-${boundary}${attributes}>`;
	});
}

export function stripInternalSuggestionMarkerAttributes(html: string): string {
	return html.replace(suggestionBoundaryTagPattern(), (_match: string, boundary: string, rawAttributes: string) => {
		let attributes = rawAttributes;
		attributes = removeAttribute(attributes, DATA_MARKER_ATTR);
		attributes = removeAttribute(attributes, DATA_MARKER_NAME_ATTR);
		attributes = removeAttribute(attributes, DATA_MARKER_BOUNDARY_ATTR);
		return `<suggestion-${boundary}${attributes}>`;
	});
}

export function extractTextFromRange(range: model.Range): string {
	let text = '';
	for (const step of range.getWalker()) {
		if (step.type === 'text') text += step.item.data;
	}
	return text;
}

export function rangesOverlap(a: model.Range, b: model.Range): boolean {
	const intersection = a.getIntersection(b);
	return Boolean(intersection && !intersection.isCollapsed);
}

export function rangeForDeletion(selection: model.Selection, direction: 'backward' | 'forward'): model.Range | null {
	const selected = selection.getFirstRange();
	if (selected && !selected.isCollapsed) return selected;
	const position = selection.getFirstPosition();
	if (!position) return null;
	return direction === 'backward' ? rangeForBackwardGrapheme(position) : rangeForForwardGrapheme(position);
}

function rangeForBackwardGrapheme(position: model.Position): model.Range | null {
	const textNode = position.textNode;
	if (textNode) {
		const textStart = textNode.startOffset ?? 0;
		const offsetInText = position.offset - textStart;
		if (offsetInText > 0) {
			const size = previousGraphemeSize(textNode.data.slice(0, offsetInText));
			return model.Range.createFromPositionAndShift(position, -size);
		}
	}
	if (position.nodeBefore instanceof model.Text && position.nodeBefore.data.length > 0) {
		const before = position.nodeBefore;
		const start = (before.startOffset ?? 0) + before.data.length - previousGraphemeSize(before.data);
		return new model.Range(model.Position.fromParentAndOffset(position.parent, start), position);
	}
	if (position.nodeBefore) return model.Range.createOn(position.nodeBefore);
	return null;
}

function rangeForForwardGrapheme(position: model.Position): model.Range | null {
	const textNode = position.textNode;
	if (textNode) {
		const textStart = textNode.startOffset ?? 0;
		const offsetInText = position.offset - textStart;
		if (offsetInText < textNode.data.length) {
			const size = nextGraphemeSize(textNode.data.slice(offsetInText));
			return model.Range.createFromPositionAndShift(position, size);
		}
	}
	if (position.nodeAfter instanceof model.Text && position.nodeAfter.data.length > 0) {
		const after = position.nodeAfter;
		const start = after.startOffset ?? position.offset;
		return new model.Range(
			position,
			model.Position.fromParentAndOffset(position.parent, start + nextGraphemeSize(after.data)),
		);
	}
	if (position.nodeAfter) return model.Range.createOn(position.nodeAfter);
	return null;
}

function previousGraphemeSize(text: string): number {
	const segments = graphemes(text);
	return segments.at(-1)?.length ?? 1;
}

function nextGraphemeSize(text: string): number {
	return graphemes(text)[0]?.length ?? 1;
}

function graphemes(text: string): string[] {
	if (!GRAPHEME_SEGMENTER) return Array.from(text);
	return [...GRAPHEME_SEGMENTER.segment(text)].map(segment => segment.segment);
}

function getSuggestionIdFromAttributes(attributes: string): string | null {
	const explicit = getAttribute(attributes, SUGGESTION_ID_ATTR) ?? getAttribute(attributes, 'data-suggestion-id');
	if (explicit) return normalizeSuggestionId(explicit);
	const markerName = getAttribute(attributes, DATA_MARKER_NAME_ATTR);
	const markerId = markerName ? suggestionIdFromMarkerName(markerName) : null;
	if (markerId) return markerId;
	const legacyName = getAttribute(attributes, 'name');
	return legacyName ? normalizeSuggestionId(legacyName) : null;
}

function getSuggestionTypeFromAttributes(attributes: string): SuggestionType | null {
	const type = getAttribute(attributes, SUGGESTION_TYPE_ATTR);
	if (isSuggestionType(type)) return type;
	const legacyName = getAttribute(attributes, 'name');
	const legacyType = legacyName?.split(':', 1)[0];
	return isSuggestionType(legacyType) ? legacyType : null;
}

function isSuggestionType(value: unknown): value is SuggestionType {
	return value === 'insertion' || value === 'deletion' || value === 'attribute';
}

function ensureAttribute(attributes: string, name: string, value: string): string {
	if (hasAttribute(attributes, name)) return attributes;
	return `${attributes} ${name}="${escapeAttribute(value)}"`;
}

function hasAttribute(attributes: string, name: string): boolean {
	return new RegExp(`\\s${escapeRegExp(name)}(?:\\s*=|\\s|$)`, 'iu').test(attributes);
}

function getAttribute(attributes: string, name: string): string | null {
	const valuePattern = `(?:"([^"]*)"|'([^']*)'|(${UNQUOTED_ATTRIBUTE_VALUE_PATTERN}))`;
	const pattern = new RegExp(`\\s${escapeRegExp(name)}\\s*=\\s*${valuePattern}`, 'iu');
	const match = pattern.exec(attributes);
	return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
}

function removeAttribute(attributes: string, name: string): string {
	const valuePattern = `(?:"[^"]*"|'[^']*'|${UNQUOTED_ATTRIBUTE_VALUE_PATTERN})`;
	const pattern = new RegExp(`\\s${escapeRegExp(name)}\\s*=\\s*${valuePattern}`, 'giu');
	return attributes.replace(pattern, '');
}

function matchSuggestionBoundaryTags(html: string): Array<{ boundary: 'start' | 'end'; attributes: string }> {
	const matches: Array<{ boundary: 'start' | 'end'; attributes: string }> = [];
	let match: RegExpExecArray | null;
	const pattern = suggestionBoundaryTagPattern();
	while ((match = pattern.exec(html)) !== null) {
		const boundary = match[1] === 'end' ? 'end' : 'start';
		matches.push({ boundary, attributes: match[2] ?? '' });
	}
	return matches;
}

function suggestionBoundaryTagPattern(): RegExp {
	return /<suggestion-(start|end)\b([^>]*)>/giu;
}

function escapeAttribute(value: string): string {
	return value.replace(/&/gu, '&amp;').replace(/"/gu, '&quot;').replace(/</gu, '&lt;');
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function uniqueIds(ids: readonly unknown[]): string[] {
	return [...new Set(ids.map(normalizeSuggestionId).filter(Boolean))].sort();
}
