// SPDX-License-Identifier: MIT

import { uid } from '@editor-clone/utils';
import {
	COMMENT_MARKER_PREFIX,
	COMMENT_THREAD_DATA_ATTR,
	COMMENT_THREAD_ID_ATTR,
	DATA_MARKER_ATTR,
	DATA_MARKER_BOUNDARY_ATTR,
	DATA_MARKER_NAME_ATTR,
} from './constants.js';
import type {
	CommentEntry,
	CommentInput,
	CommentThread,
	CommentThreadInput,
	CommentUser,
	SerializedCommentThread,
} from './types.js';

const SAFE_THREAD_ID = /[^a-z0-9._-]+/giu;
const MAX_THREAD_ID_LENGTH = 80;
const DEFAULT_USER: CommentUser = { id: 'anonymous', name: 'Anonymous' };
const UNQUOTED_ATTRIBUTE_VALUE_PATTERN = '[^\\s"\'=<>`]+';

export function normalizeCommentThreadId(id: unknown = uid()): string {
	const raw = String(id ?? '')
		.trim()
		.replace(/^comment:/iu, '');
	const normalized = raw
		.replace(SAFE_THREAD_ID, '-')
		.replace(/^-+|-+$/gu, '')
		.slice(0, MAX_THREAD_ID_LENGTH);
	return normalized || uid();
}

export function commentMarkerName(threadId: unknown): string {
	return `${COMMENT_MARKER_PREFIX}${normalizeCommentThreadId(threadId)}`;
}

export function isCommentMarkerName(name: string): boolean {
	return name.startsWith(COMMENT_MARKER_PREFIX) && name.length > COMMENT_MARKER_PREFIX.length;
}

export function threadIdFromCommentMarkerName(name: string): string | null {
	return isCommentMarkerName(name) ? normalizeCommentThreadId(name.slice(COMMENT_MARKER_PREFIX.length)) : null;
}

export function normalizeCommentUser(input: Partial<CommentUser> | undefined): CommentUser {
	const id = String(input?.id ?? DEFAULT_USER.id).trim() || DEFAULT_USER.id;
	const name = String(input?.name ?? id).trim() || id;
	const color = typeof input?.color === 'string' && input.color.trim() ? input.color.trim() : undefined;
	return color ? { id, name, color } : { id, name };
}

export function createCommentEntry(
	input: CommentInput,
	fallbackAuthor: Partial<CommentUser> | undefined,
	now = Date.now,
): CommentEntry {
	const createdAt = input.createdAt ?? new Date(now()).toISOString();
	return {
		id: normalizeCommentThreadId(input.id ?? `reply-${uid()}`),
		author: normalizeCommentUser(input.author ?? fallbackAuthor),
		body: String(input.body ?? ''),
		createdAt,
	};
}

export function createCommentThread(
	input: CommentThreadInput,
	fallbackAuthor: Partial<CommentUser> | undefined,
	now = Date.now,
): CommentThread {
	const createdAt = input.createdAt ?? new Date(now()).toISOString();
	const comments = (input.comments ?? []).map(comment => createCommentEntry(comment, fallbackAuthor, now));
	return {
		id: normalizeCommentThreadId(input.id),
		comments,
		resolved: input.resolved ?? false,
		createdAt,
		updatedAt: input.updatedAt ?? comments.at(-1)?.createdAt ?? createdAt,
	};
}

export function cloneCommentThread(thread: CommentThread): CommentThread {
	return {
		...thread,
		comments: thread.comments.map(comment => ({
			...comment,
			author: { ...comment.author },
		})),
	};
}

export function serializeCommentThread(thread: CommentThread): string {
	const payload: SerializedCommentThread = {
		id: thread.id,
		comments: thread.comments,
		resolved: thread.resolved,
		createdAt: thread.createdAt,
		updatedAt: thread.updatedAt,
	};
	return encodeURIComponent(JSON.stringify(payload));
}

export function parseSerializedCommentThread(value: string | null | undefined): SerializedCommentThread | null {
	if (!value) return null;
	try {
		const parsed = JSON.parse(decodeURIComponent(value)) as Partial<SerializedCommentThread>;
		if (!parsed || typeof parsed.id !== 'string') return null;
		return {
			id: normalizeCommentThreadId(parsed.id),
			comments: Array.isArray(parsed.comments) ? parsed.comments : [],
			resolved: parsed.resolved === true,
			createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : undefined,
			updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
		};
	} catch {
		return null;
	}
}

export function extractSerializedCommentThreads(html: string): SerializedCommentThread[] {
	const threads = new Map<string, SerializedCommentThread>();
	for (const tag of matchCommentBoundaryTags(html)) {
		if (tag.boundary !== 'start') continue;
		const rawThread = getAttribute(tag.attributes, COMMENT_THREAD_DATA_ATTR);
		const parsed = parseSerializedCommentThread(rawThread);
		const threadId = parsed?.id ?? getCommentThreadIdFromAttributes(tag.attributes);
		if (!threadId) continue;
		threads.set(threadId, parsed ?? { id: threadId });
	}
	return [...threads.values()];
}

export function injectCommentMarkerAttributes(html: string): string {
	return html.replace(commentBoundaryTagPattern(), (match: string, boundary: string, rawAttributes: string) => {
		const threadId = getCommentThreadIdFromAttributes(rawAttributes);
		const markerName =
			getAttribute(rawAttributes, DATA_MARKER_NAME_ATTR) ?? (threadId ? commentMarkerName(threadId) : null);
		if (!markerName) return match;
		let attributes = rawAttributes;
		attributes = ensureAttribute(
			attributes,
			COMMENT_THREAD_ID_ATTR,
			threadId ?? threadIdFromCommentMarkerName(markerName) ?? markerName,
		);
		attributes = ensureAttribute(attributes, DATA_MARKER_ATTR, 'comment');
		attributes = ensureAttribute(attributes, DATA_MARKER_NAME_ATTR, markerName);
		attributes = ensureAttribute(attributes, DATA_MARKER_BOUNDARY_ATTR, boundary);
		return `<comment-${boundary}${attributes}>`;
	});
}

export function stripInternalCommentMarkerAttributes(html: string): string {
	return html.replace(commentBoundaryTagPattern(), (_match: string, boundary: string, rawAttributes: string) => {
		let attributes = rawAttributes;
		attributes = removeAttribute(attributes, DATA_MARKER_ATTR);
		attributes = removeAttribute(attributes, DATA_MARKER_NAME_ATTR);
		attributes = removeAttribute(attributes, DATA_MARKER_BOUNDARY_ATTR);
		return `<comment-${boundary}${attributes}>`;
	});
}

function getCommentThreadIdFromAttributes(attributes: string): string | null {
	const explicit = getAttribute(attributes, COMMENT_THREAD_ID_ATTR) ?? getAttribute(attributes, 'data-thread-id');
	if (explicit) return normalizeCommentThreadId(explicit);
	const markerName = getAttribute(attributes, DATA_MARKER_NAME_ATTR);
	return markerName ? threadIdFromCommentMarkerName(markerName) : null;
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

function matchCommentBoundaryTags(html: string): Array<{ boundary: 'start' | 'end'; attributes: string }> {
	const matches: Array<{ boundary: 'start' | 'end'; attributes: string }> = [];
	let match: RegExpExecArray | null;
	const pattern = commentBoundaryTagPattern();
	while ((match = pattern.exec(html)) !== null) {
		const boundary = match[1] === 'end' ? 'end' : 'start';
		matches.push({ boundary, attributes: match[2] ?? '' });
	}
	return matches;
}

function commentBoundaryTagPattern(): RegExp {
	return /<comment-(start|end)\b([^>]*)>/giu;
}

function escapeAttribute(value: string): string {
	return value.replace(/&/gu, '&amp;').replace(/"/gu, '&quot;').replace(/</gu, '&lt;');
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}
