// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, test } from 'vitest';
import { BuilderPreviewSession, createBuilderPreview } from '../src/index.js';

let sessions: BuilderPreviewSession[] = [];

afterEach(async () => {
	for (const session of sessions) await session.destroy();
	sessions = [];
});

describe('P23-S04 builder preview', () => {
	test('rebuilds the preview while preserving compatible sample data', async () => {
		const session = await createBuilderPreview({
			selected: ['bold'],
			sampleData: '<p><strong>Hello</strong> builder</p>',
		});
		sessions.push(session);
		session.setData('<p><strong>Hello</strong> after typing</p>');
		const state = await session.rebuild({ selected: ['bold', 'italic', 'link'] });
		expect(state.resolution.ok).toBe(true);
		expect(state.data).toContain('after typing');
		expect(state.generation).toBe(2);
	});

	test('isolates impossible configurations instead of crashing the shell', async () => {
		const session = await createBuilderPreview({
			selected: ['simple-upload', 'base64-upload'],
			sampleData: '<p>x</p>',
		});
		sessions.push(session);
		const state = session.currentState;
		expect(state?.resolution.ok).toBe(false);
		expect(state?.migrationWarning).toContain('resolver errors');
		expect(session.currentEditor).toBeNull();
	});
});
