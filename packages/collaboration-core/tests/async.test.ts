// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';

import {
	extractAsyncCollaborationData,
	loadAsyncCollaborationData,
	mergeAsyncCollaborationData,
	mergeAsyncCollaborationStates,
	saveAsyncCollaborationData,
	serializeAsyncCollaborationEnvelope,
	stripAsyncCollaborationEnvelopes,
	type AsyncCollaborationState,
} from '../src/index.js';

const stateA: AsyncCollaborationState = {
	documentId: 'doc-1',
	clientId: 'alice',
	baseVersion: 3,
	savedAt: '2026-06-17T10:00:00.000Z',
	comments: [
		{
			id: 'thread-1',
			comments: [
				{
					id: 'c1',
					body: ' Please review ',
					author: { id: 'alice', name: 'Alice' },
					createdAt: '2026-06-17T09:00:00.000Z',
				},
			],
			resolved: false,
			createdAt: '2026-06-17T09:00:00.000Z',
			updatedAt: '2026-06-17T09:00:00.000Z',
		},
	],
	suggestions: [
		{
			id: 'suggestion-1',
			type: 'insertion',
			status: 'pending',
			proposedText: 'hello',
			createdAt: '2026-06-17T09:00:00.000Z',
			updatedAt: '2026-06-17T09:00:00.000Z',
		},
	],
	revisions: [
		{
			id: 'revision-1',
			name: 'Before review',
			data: '<p>A</p>',
			createdAt: '2026-06-17T09:00:00.000Z',
			updatedAt: '2026-06-17T09:00:00.000Z',
		},
	],
};

const stateB: AsyncCollaborationState = {
	documentId: 'doc-1',
	clientId: 'bob',
	baseVersion: 5,
	savedAt: '2026-06-17T11:00:00.000Z',
	comments: [
		{
			id: 'thread-1',
			comments: [
				{
					id: 'c2',
					body: 'Looks good',
					author: { id: 'bob', name: 'Bob' },
					createdAt: '2026-06-17T10:00:00.000Z',
				},
			],
			resolved: true,
			createdAt: '2026-06-17T09:30:00.000Z',
			updatedAt: '2026-06-17T10:00:00.000Z',
		},
	],
	suggestions: [
		{
			id: 'suggestion-1',
			type: 'insertion',
			status: 'accepted',
			proposedText: 'hello',
			createdAt: '2026-06-17T09:00:00.000Z',
			updatedAt: '2026-06-17T10:30:00.000Z',
		},
	],
	revisions: [
		{
			id: 'revision-1',
			name: 'Conflicting offline save',
			data: '<p>B</p>',
			createdAt: '2026-06-17T10:00:00.000Z',
			updatedAt: '2026-06-17T10:00:00.000Z',
		},
	],
};

describe('async collaboration envelopes', () => {
	it('persists collaboration state into serialized data without exposing raw JSON markup', () => {
		const data = saveAsyncCollaborationData('<p>Hello</p>', stateA, {
			now: () => new Date('2026-06-17T12:00:00.000Z'),
		});

		expect(data).toContain('<editor-async-collaboration data-state="');
		expect(data).not.toContain(' Please review ');
		expect(data).not.toContain('"comments"');

		const extracted = extractAsyncCollaborationData(data);
		expect(extracted.data).toBe('<p>Hello</p>');
		expect(extracted.states[0]).toMatchObject({
			documentId: 'doc-1',
			baseVersion: 3,
			comments: [{ id: 'thread-1' }],
		});
	});

	it('loads existing document metadata and strips the transport envelope for editor setData()', () => {
		const data = `<p>Hi</p>${serializeAsyncCollaborationEnvelope(stateA)}`;
		const loaded = loadAsyncCollaborationData(data, {
			revisions: [{ id: 'local-revision', data: '<p>Local</p>' }],
		});

		expect(loaded.data).toBe('<p>Hi</p>');
		expect(loaded.embeddedStates).toHaveLength(1);
		expect(loaded.state.comments).toHaveLength(1);
		expect(loaded.state.revisions.map(revision => revision.id)).toEqual(['revision-1', 'local-revision']);
		expect(loaded.conflicts).toEqual([]);
	});

	it('removes all async collaboration envelopes before re-saving a fresh one', () => {
		const first = saveAsyncCollaborationData('<p>Hello</p>', stateA);
		const second = saveAsyncCollaborationData(first, stateB);

		expect([...second.matchAll(/editor-async-collaboration/g)]).toHaveLength(2);
		const extracted = extractAsyncCollaborationData(second);
		expect(extracted.states).toHaveLength(1);
		expect(extracted.states[0]?.baseVersion).toBe(5);
		expect(stripAsyncCollaborationEnvelopes(second)).toBe('<p>Hello</p>');
	});
});

describe('async collaboration merge', () => {
	it('merges comments, suggestions, and revision history deterministically for the next document load', () => {
		const merged = mergeAsyncCollaborationStates(stateA, stateB);

		expect(merged.baseVersion).toBe(5);
		expect(merged.savedAt).toBe('2026-06-17T11:00:00.000Z');
		expect(merged.comments[0]).toMatchObject({ id: 'thread-1', resolved: true });
		expect(merged.comments[0]?.comments?.map(comment => comment.id)).toEqual(['c1', 'c2']);
		expect(merged.comments[0]?.comments?.[0]?.body).toBe(' Please review ');
		expect(merged.suggestions[0]).toMatchObject({ id: 'suggestion-1', status: 'accepted' });
		expect(merged.revisions.map(revision => revision.id)).toEqual([
			'revision-1',
			expect.stringMatching(/^revision-1~/),
		]);
	});

	it('merges two serialized offline copies and keeps the primary document body', () => {
		const primary = saveAsyncCollaborationData('<p>Primary</p>', stateA);
		const incoming = saveAsyncCollaborationData('<p>Incoming</p>', stateB);
		const result = mergeAsyncCollaborationData(primary, incoming);

		expect(result.primaryData).toBe('<p>Primary</p>');
		expect(result.incomingData).toBe('<p>Incoming</p>');
		expect(result.data).toContain('<p>Primary</p>');
		expect(result.data).not.toContain('<p>Incoming</p>');
		expect(result.state.comments[0]?.comments).toHaveLength(2);
		expect(result.conflicts).toEqual([expect.objectContaining({ kind: 'revision-id-conflict', id: 'revision-1' })]);
	});

	it('inserts the async envelope before closing body when saving full-page data', () => {
		const saved = saveAsyncCollaborationData('<html><body><p>Body</p></body></html>', stateA);

		expect(saved).toMatch(/<p>Body<\/p><editor-async-collaboration/);
		expect(saved.endsWith('</body></html>')).toBe(true);
	});
});
