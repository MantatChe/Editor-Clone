// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { REVISION_HISTORY_COMPONENT, RevisionHistoryEditing, RevisionHistoryUI, diffData } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('RevisionHistory', () => {
	it('stores named manual revisions of the current editor data and notifies integrators', async () => {
		const onChange = vi.fn();
		const editor = await TestEditor.create({
			initialData: '<p>Hello</p>',
			revisionHistory: { currentUser: { id: 'alice', name: 'Alice', color: '#db4437' }, onChange },
		});

		const revision = editor.execute('saveRevision', { id: 'launch', name: 'Launch copy' });
		const editing = editor.plugins.get('RevisionHistoryEditing') as RevisionHistoryEditing;

		expect(revision).toMatchObject({
			id: 'revision-launch',
			name: 'Launch copy',
			data: '<p>Hello</p>',
			automatic: false,
			author: { id: 'alice', name: 'Alice' },
		});
		expect(editing.repository.getRevision('launch')).toMatchObject({ name: 'Launch copy' });
		expect(onChange).toHaveBeenCalledWith(
			expect.arrayContaining([expect.objectContaining({ id: 'revision-launch' })]),
		);
		await editor.destroy();
	});

	it('captures automatic named revisions after the configured change threshold', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Start</p>',
			revisionHistory: {
				autoSave: { enabled: true, changesThreshold: 2, namePrefix: 'Autosave' },
			},
		});
		const editing = editor.plugins.get('RevisionHistoryEditing') as RevisionHistoryEditing;

		editor.setData('<p>One</p>');
		expect(editing.repository.revisions).toHaveLength(0);
		editor.setData('<p>Two</p>');

		expect(editing.repository.revisions).toHaveLength(1);
		expect(editing.repository.revisions[0]).toMatchObject({
			name: 'Autosave 1',
			data: '<p>Two</p>',
			automatic: true,
			reason: 'change threshold',
		});
		await editor.destroy();
	});

	it('diffs any two revisions and renders the diff safely in the sidebar', async () => {
		const container = document.createElement('section');
		const editor = await TestEditor.create({
			initialData: '<p>Hello world</p>',
			revisionHistory: { container },
		});

		editor.execute('saveRevision', { id: 'before', name: '<Before>' });
		editor.setData('<p>Hello brave editor</p>');
		editor.execute('saveRevision', { id: 'after', name: 'After' });

		const diff = editor.execute('compareRevisions', {
			fromRevisionId: 'before',
			toRevisionId: 'after',
		});
		expect(diff).toMatchObject({
			from: { id: 'revision-before' },
			to: { id: 'revision-after' },
			stats: { addedCharacters: expect.any(Number), deletedCharacters: expect.any(Number) },
		});
		expect(diffData('<p>a</p>', '<p>b</p>').map(operation => operation.type)).toEqual([
			'equal',
			'delete',
			'insert',
			'equal',
		]);

		const sidebar = container.querySelector<HTMLElement>('.ck-revision-history')!;
		expect(sidebar).toBeTruthy();
		expect(sidebar.textContent).toContain('<Before>');
		expect(sidebar.querySelector('b')).toBeNull();
		const output = sidebar.querySelector<HTMLElement>('.ck-revision-history__diff-output')!;
		expect(output.textContent).toContain('brave editor');
		expect(output.querySelectorAll('ins, del').length).toBeGreaterThan(0);

		const compareButtons = sidebar.querySelectorAll<HTMLButtonElement>('.ck-revision-history__compare-previous');
		compareButtons[0]!.click();
		expect(sidebar.textContent).toContain('Diff: <Before> → After');
		await editor.destroy();
		expect(container.querySelector('.ck-revision-history')).toBeNull();
	});

	it('restores a revision through setData without creating an automatic restore loop', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Base</p>',
			revisionHistory: { autoSave: { enabled: true, changesThreshold: 1 } },
		});
		const editing = editor.plugins.get('RevisionHistoryEditing') as RevisionHistoryEditing;

		editor.execute('saveRevision', { id: 'base', name: 'Base' });
		editor.setData('<p>Changed</p>');
		expect(editing.repository.revisions.filter(revision => revision.automatic)).toHaveLength(1);

		const restored = editor.execute('restoreRevision', { revisionId: 'base' });
		expect(restored).toMatchObject({ id: 'revision-base', data: '<p>Base</p>' });
		expect(editor.getData()).toBe('<p>Base</p>');
		expect(editing.repository.revisions.filter(revision => revision.automatic)).toHaveLength(1);
		expect(editing.repository.currentDiff).toBeNull();
		await editor.destroy();
	});

	it('registers a reusable revision history component for UI hosts', async () => {
		const editor = await TestEditor.create({}, [RevisionHistoryEditing, RevisionHistoryUI]);
		const view = editor.ui.componentFactory.create(REVISION_HISTORY_COMPONENT);
		view.render();
		expect(view.element?.getAttribute('aria-label')).toBe('Revision history');
		await editor.destroy();
	});
});
