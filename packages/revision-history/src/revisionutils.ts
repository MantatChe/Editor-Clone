// SPDX-License-Identifier: MIT

import { uid } from '@editor-clone/utils';
import { REVISION_ID_PREFIX } from './constants.js';
import type {
	Revision,
	RevisionAuthor,
	RevisionDiffOperation,
	RevisionDiffResult,
	RevisionDiffStats,
	RevisionInput,
} from './types.js';

const SAFE_REVISION_ID = /[^a-z0-9._-]+/giu;
const MAX_REVISION_ID_LENGTH = 96;
const DEFAULT_AUTHOR: RevisionAuthor = { id: 'anonymous', name: 'Anonymous' };
const TOKEN_PATTERN = /<[^>]+>|&[#a-z0-9]+;|[\p{Letter}\p{Number}_-]+|\s+|./giu;
const MAX_LCS_MATRIX_CELLS = 600_000;

export function normalizeRevisionId(id: unknown = `${REVISION_ID_PREFIX}${uid()}`): string {
	const raw = String(id ?? '')
		.trim()
		.replace(/^revision:/iu, '')
		.replace(new RegExp(`^${REVISION_ID_PREFIX}`, 'iu'), '');
	const normalized = raw
		.replace(SAFE_REVISION_ID, '-')
		.replace(/^-+|-+$/gu, '')
		.slice(0, MAX_REVISION_ID_LENGTH);
	return normalized ? `${REVISION_ID_PREFIX}${normalized}` : `${REVISION_ID_PREFIX}${uid()}`;
}

export function normalizeRevisionAuthor(input: Partial<RevisionAuthor> | undefined): RevisionAuthor {
	const id = String(input?.id ?? DEFAULT_AUTHOR.id).trim() || DEFAULT_AUTHOR.id;
	const name = String(input?.name ?? id).trim() || id;
	const color = typeof input?.color === 'string' && input.color.trim() ? input.color.trim() : undefined;
	return color ? { id, name, color } : { id, name };
}

export function createRevision(
	input: RevisionInput,
	fallbackAuthor: Partial<RevisionAuthor> | undefined,
	now = Date.now,
): Revision {
	const createdAt = input.createdAt ?? new Date(now()).toISOString();
	return {
		id: normalizeRevisionId(input.id),
		name: normalizeRevisionName(input.name),
		data: input.data,
		author: normalizeRevisionAuthor(input.author ?? fallbackAuthor),
		createdAt,
		updatedAt: input.updatedAt ?? createdAt,
		automatic: input.automatic === true,
		reason: normalizeOptionalString(input.reason),
	};
}

export function cloneRevision(revision: Revision): Revision {
	return {
		...revision,
		author: { ...revision.author },
	};
}

export function diffRevisions(from: Revision, to: Revision): RevisionDiffResult {
	const operations = diffData(from.data, to.data);
	return {
		from: cloneRevision(from),
		to: cloneRevision(to),
		operations,
		stats: calculateStats(operations),
	};
}

export function cloneDiffResult(diff: RevisionDiffResult): RevisionDiffResult {
	return {
		from: cloneRevision(diff.from),
		to: cloneRevision(diff.to),
		operations: diff.operations.map(operation => ({ ...operation })),
		stats: { ...diff.stats },
	};
}

export function diffData(fromData: string, toData: string): RevisionDiffOperation[] {
	if (fromData === toData) return fromData ? [{ type: 'equal', text: fromData }] : [];
	const fromTokens = tokenizeData(fromData);
	const toTokens = tokenizeData(toData);
	const operations =
		fromTokens.length * toTokens.length <= MAX_LCS_MATRIX_CELLS
			? diffTokensWithLcs(fromTokens, toTokens)
			: diffTokensByPrefixSuffix(fromTokens, toTokens);
	return mergeOperations(operations);
}

export function normalizeRevisionName(name: unknown, fallback = 'Untitled revision'): string {
	const value = String(name ?? '').trim();
	return value || fallback;
}

function normalizeOptionalString(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function tokenizeData(data: string): string[] {
	return data.match(TOKEN_PATTERN) ?? [];
}

function diffTokensWithLcs(fromTokens: readonly string[], toTokens: readonly string[]): RevisionDiffOperation[] {
	const rows = fromTokens.length + 1;
	const cols = toTokens.length + 1;
	const table = Array.from({ length: rows }, () => new Uint16Array(cols));
	for (let row = fromTokens.length - 1; row >= 0; row--) {
		for (let col = toTokens.length - 1; col >= 0; col--) {
			table[row]![col] =
				fromTokens[row] === toTokens[col]
					? table[row + 1]![col + 1]! + 1
					: Math.max(table[row + 1]![col]!, table[row]![col + 1]!);
		}
	}

	const operations: RevisionDiffOperation[] = [];
	let row = 0;
	let col = 0;
	while (row < fromTokens.length && col < toTokens.length) {
		if (fromTokens[row] === toTokens[col]) {
			operations.push({ type: 'equal', text: fromTokens[row]! });
			row++;
			col++;
		} else if (table[row + 1]![col]! >= table[row]![col + 1]!) {
			operations.push({ type: 'delete', text: fromTokens[row]! });
			row++;
		} else {
			operations.push({ type: 'insert', text: toTokens[col]! });
			col++;
		}
	}
	while (row < fromTokens.length) operations.push({ type: 'delete', text: fromTokens[row++]! });
	while (col < toTokens.length) operations.push({ type: 'insert', text: toTokens[col++]! });
	return operations;
}

function diffTokensByPrefixSuffix(fromTokens: readonly string[], toTokens: readonly string[]): RevisionDiffOperation[] {
	let prefix = 0;
	while (prefix < fromTokens.length && prefix < toTokens.length && fromTokens[prefix] === toTokens[prefix]) prefix++;
	let fromEnd = fromTokens.length - 1;
	let toEnd = toTokens.length - 1;
	while (fromEnd >= prefix && toEnd >= prefix && fromTokens[fromEnd] === toTokens[toEnd]) {
		fromEnd--;
		toEnd--;
	}
	const operations: RevisionDiffOperation[] = [];
	if (prefix > 0) operations.push({ type: 'equal', text: fromTokens.slice(0, prefix).join('') });
	if (fromEnd >= prefix) operations.push({ type: 'delete', text: fromTokens.slice(prefix, fromEnd + 1).join('') });
	if (toEnd >= prefix) operations.push({ type: 'insert', text: toTokens.slice(prefix, toEnd + 1).join('') });
	if (fromEnd + 1 < fromTokens.length)
		operations.push({ type: 'equal', text: fromTokens.slice(fromEnd + 1).join('') });
	return operations;
}

function mergeOperations(operations: readonly RevisionDiffOperation[]): RevisionDiffOperation[] {
	const merged: RevisionDiffOperation[] = [];
	for (const operation of operations) {
		if (!operation.text) continue;
		const previous = merged.at(-1);
		if (previous?.type === operation.type) {
			merged[merged.length - 1] = { type: previous.type, text: `${previous.text}${operation.text}` };
		} else {
			merged.push({ ...operation });
		}
	}
	return merged;
}

function calculateStats(operations: readonly RevisionDiffOperation[]): RevisionDiffStats {
	let addedCharacters = 0;
	let deletedCharacters = 0;
	let unchangedCharacters = 0;
	for (const operation of operations) {
		if (operation.type === 'insert') addedCharacters += operation.text.length;
		else if (operation.type === 'delete') deletedCharacters += operation.text.length;
		else unchangedCharacters += operation.text.length;
	}
	return { addedCharacters, deletedCharacters, unchangedCharacters };
}
