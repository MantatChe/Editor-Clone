// SPDX-License-Identifier: MIT

import type { BuilderShellSnapshot } from '@editor-clone/builder-ui';
import { describe, expect, it } from 'vitest';
import {
	createEditorBuilderShareState,
	createEditorBuilderShareUrl,
	decodeEditorBuilderShareState,
	encodeEditorBuilderShareState,
	readEditorBuilderShareState,
} from '../src/presets/share-state.js';

describe('P23 editor-builder share state', () => {
	it('round-trips preset, resolved feature ids, and unicode search text through URL-safe state', () => {
		const state = createEditorBuilderShareState(
			snapshot({
				activePresetId: 'technical-writing',
				selectedFeatureIds: ['utils', 'engine', 'core', 'paragraph', 'heading', 'math'],
				query: '数学 math',
			}),
		);

		const encoded = encodeEditorBuilderShareState(state);

		expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/u);
		expect(decodeEditorBuilderShareState(encoded)).toEqual({
			presetId: 'technical-writing',
			featureIds: ['utils', 'engine', 'core', 'paragraph', 'heading', 'math'],
			query: '数学 math',
		});
	});

	it('normalizes blank, duplicate, and padded shared values without dropping explicit features', () => {
		const encoded = encodeEditorBuilderShareState({
			schemaVersion: 1,
			presetId: '  ',
			featureIds: [' paragraph ', 'paragraph', '', 'heading'],
			query: '  heading  ',
		});

		expect(decodeEditorBuilderShareState(encoded)).toEqual({
			presetId: 'minimal',
			featureIds: ['paragraph', 'heading'],
			query: 'heading',
		});
	});

	it('rejects malformed, unsupported, or incomplete state payloads instead of inventing a fallback selection', () => {
		const unsupportedVersion = btoa(
			JSON.stringify({
				schemaVersion: 2,
				presetId: 'minimal',
				featureIds: ['paragraph'],
			}),
		);
		const missingFeatures = btoa(
			JSON.stringify({
				schemaVersion: 1,
				presetId: 'minimal',
			}),
		);

		expect(decodeEditorBuilderShareState('not valid base64url')).toBeNull();
		expect(decodeEditorBuilderShareState(unsupportedVersion)).toBeNull();
		expect(decodeEditorBuilderShareState(missingFeatures)).toBeNull();
		expect(readEditorBuilderShareState('?state=')).toBeNull();
	});

	it('preserves existing URL context while replacing only the state query parameter', () => {
		const url = createEditorBuilderShareUrl('https://builder.example.test/path?mode=preview&state=old#editor', {
			schemaVersion: 1,
			presetId: 'blog',
			featureIds: ['paragraph', 'media-embed'],
		});
		const parsed = new URL(url);

		expect(parsed.origin).toBe('https://builder.example.test');
		expect(parsed.pathname).toBe('/path');
		expect(parsed.hash).toBe('#editor');
		expect(parsed.searchParams.get('mode')).toBe('preview');
		expect(parsed.searchParams.get('state')).toMatch(/^[A-Za-z0-9_-]+$/u);
		expect(readEditorBuilderShareState(parsed.search)).toEqual({
			presetId: 'blog',
			featureIds: ['paragraph', 'media-embed'],
			query: '',
		});
	});
});

function snapshot(state: {
	readonly activePresetId: string;
	readonly selectedFeatureIds: readonly string[];
	readonly query: string;
}): BuilderShellSnapshot {
	return {
		state,
		preset: {
			id: state.activePresetId,
			name: state.activePresetId,
			description: '',
			featureIds: [],
		},
		categories: [],
		resolution: {
			ok: false,
			diagnostics: [],
			conflicts: [],
			decisionTrace: [],
		},
		diff: {
			added: [],
			removed: [],
		},
	};
}
