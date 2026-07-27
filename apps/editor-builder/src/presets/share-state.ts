// SPDX-License-Identifier: MIT

import type { BuilderShellSnapshot } from '@editor-clone/builder-ui';

export interface EditorBuilderShareState {
	readonly schemaVersion: 1;
	readonly presetId: string;
	readonly featureIds: readonly string[];
	readonly query?: string;
}

export interface DecodedEditorBuilderShareState {
	readonly presetId: string;
	readonly featureIds: readonly string[];
	readonly query: string;
}

export function createEditorBuilderShareState(snapshot: BuilderShellSnapshot): EditorBuilderShareState {
	return normalizeShareState({
		schemaVersion: 1,
		presetId: snapshot.state.activePresetId,
		featureIds: snapshot.state.selectedFeatureIds,
		...(snapshot.state.query ? { query: snapshot.state.query } : {}),
	});
}

export function encodeEditorBuilderShareState(state: EditorBuilderShareState): string {
	const normalized = normalizeShareState(state);
	const json = stableJson(normalized);
	const bytes = new TextEncoder().encode(json);
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

export function decodeEditorBuilderShareState(
	encoded: string | null | undefined,
): DecodedEditorBuilderShareState | null {
	if (!encoded) return null;
	try {
		const base64 = encoded.replaceAll('-', '+').replaceAll('_', '/');
		const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
		const binary = atob(padded);
		const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
		const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
		if (!isShareStateLike(parsed)) return null;
		const normalized = normalizeShareState(parsed);
		return {
			presetId: normalized.presetId,
			featureIds: normalized.featureIds,
			query: normalized.query ?? '',
		};
	} catch {
		return null;
	}
}

export function readEditorBuilderShareState(search: string): DecodedEditorBuilderShareState | null {
	return decodeEditorBuilderShareState(new URLSearchParams(search).get('state'));
}

export function createEditorBuilderShareUrl(baseUrl: string, state: EditorBuilderShareState): string {
	const url = new URL(baseUrl);
	url.searchParams.set('state', encodeEditorBuilderShareState(state));
	return url.toString();
}

function normalizeShareState(state: EditorBuilderShareState): EditorBuilderShareState {
	const featureIds = uniqueStrings(state.featureIds);
	return {
		schemaVersion: 1,
		presetId: state.presetId.trim() || 'minimal',
		featureIds,
		...(state.query?.trim() ? { query: state.query.trim() } : {}),
	};
}

function isShareStateLike(value: unknown): value is EditorBuilderShareState {
	if (value === null || typeof value !== 'object') return false;
	const item = value as Partial<EditorBuilderShareState>;
	return (
		item.schemaVersion === 1 &&
		typeof item.presetId === 'string' &&
		Array.isArray(item.featureIds) &&
		item.featureIds.every(featureId => typeof featureId === 'string') &&
		(item.query === undefined || typeof item.query === 'string')
	);
}

function uniqueStrings(values: readonly string[]): readonly string[] {
	const output: string[] = [];
	const seen = new Set<string>();
	for (const value of values) {
		const normalized = value.trim();
		if (!normalized || seen.has(normalized)) continue;
		seen.add(normalized);
		output.push(normalized);
	}
	return output;
}

function stableJson(value: EditorBuilderShareState): string {
	return JSON.stringify({
		featureIds: value.featureIds,
		presetId: value.presetId,
		...(value.query ? { query: value.query } : {}),
		schemaVersion: 1,
	});
}
