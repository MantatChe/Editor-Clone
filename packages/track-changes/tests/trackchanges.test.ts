// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing, ItalicEditing } from '../../basic-styles/dist/index.js';
import { FontSizeEditing } from '../../font/dist/index.js';
import { Table } from '../../table/dist/index.js';
import {
	SUGGESTION_DATA_ATTR,
	TRACK_CHANGES_SIDEBAR_COMPONENT,
	suggestionMarkerName,
	TrackChanges,
	TrackChangesEditing,
	TrackChangesUI,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

function selectRange(editor: TestEditor, start: number, end: number): void {
	const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
	editor.model.change(writer => {
		writer.setSelection(
			new model.Range(
				model.Position.fromParentAndOffset(paragraph, start),
				model.Position.fromParentAndOffset(paragraph, end),
			),
		);
	});
}

function paragraphText(editor: TestEditor): string {
	const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
	let text = '';
	for (const child of paragraph.getChildren()) {
		if (child instanceof model.Text) text += child.data;
	}
	return text;
}

describe('TrackChanges', () => {
	it('row 11554 / reference-editor#11877: external code can toggle track changes through the public command', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello</p>',
			trackChanges: { enabled: false, currentUser: { id: 'alice', name: 'Alice' } },
		});
		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;

		expect(editing.isSuggestionModeEnabled).toBe(false);
		expect(editor.execute('toggleTrackChanges', { enabled: true })).toBe(true);
		expect(editing.isSuggestionModeEnabled).toBe(true);
		expect(editor.commands.get('toggleTrackChanges')?.value).toBe(true);

		expect(editor.execute('toggleTrackChanges', { enabled: false })).toBe(false);
		expect(editing.isSuggestionModeEnabled).toBe(false);
		await editor.destroy();
	});

	it('row 11994 / reference-editor#12513: disables ligatures in editable content while track changes is loaded', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>fight</p>',
			trackChanges: { enabled: true },
		});

		const style = document.getElementById('editor-clone-track-changes-styles');
		expect(style?.textContent).toContain('font-variant-ligatures: none');
		expect(style?.textContent).toContain('.ck-editor__editable');
		await editor.destroy();
	});

	it('turns beforeinput insertText into an insertion suggestion while suggestion mode is enabled', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello</p>',
			trackChanges: { enabled: true, currentUser: { id: 'alice', name: 'Alice', color: '#db4437' } },
		});
		selectRange(editor, 5, 5);

		const event = new InputEvent('beforeinput', { inputType: 'insertText', data: '!', cancelable: true });
		editor.editing.view.fire('beforeinput', event);

		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		const suggestion = editing.repository.pendingSuggestions[0]!;
		const marker = editor.model.markers.get(suggestionMarkerName(suggestion.id))!;
		expect(event.defaultPrevented).toBe(true);
		expect(suggestion).toMatchObject({ type: 'insertion', proposedText: '!', author: { name: 'Alice' } });
		expect(marker.affectsData).toBe(true);
		expect(marker.managedUsingOperations).toBe(true);
		expect(editor.getData()).toContain('<suggestion-start');
		expect(paragraphText(editor)).toBe('Hello!');
		await editor.destroy();
	});

	it('coalesces consecutive real insertText events into one pending insertion suggestion', async () => {
		const editor = await TestEditor.create({
			initialData: '<p></p>',
			trackChanges: { enabled: true, currentUser: { id: 'alice', name: 'Alice' } },
		});
		selectRange(editor, 0, 0);

		for (const char of ['a', 'b', 'c']) {
			const event = new InputEvent('beforeinput', { inputType: 'insertText', data: char, cancelable: true });
			editor.editing.view.fire('beforeinput', event);
			expect(event.defaultPrevented).toBe(true);
		}

		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		const suggestions = editing.repository.suggestions;
		expect(suggestions).toHaveLength(1);
		expect(suggestions[0]).toMatchObject({ type: 'insertion', status: 'pending', proposedText: 'abc' });
		expect(editor.model.markers.get(suggestionMarkerName(suggestions[0]!.id))?.getRange().isCollapsed).toBe(false);
		expect(paragraphText(editor)).toBe('abc');
		expect([...editor.getData().matchAll(/<suggestion-start/g)]).toHaveLength(1);
		await editor.destroy();
	});

	it('row 11078 / reference-editor#11242: composing pinyin insertText is not captured as a partial suggestion', async () => {
		const editor = await TestEditor.create({
			initialData: '<p></p>',
			trackChanges: { enabled: true, currentUser: { id: 'alice', name: 'Alice' } },
		});
		selectRange(editor, 0, 0);
		const composingEvent = new InputEvent('beforeinput', {
			inputType: 'insertText',
			data: 'n',
			cancelable: true,
		});
		Object.defineProperty(composingEvent, 'isComposing', { configurable: true, value: true });
		const compositionEnd = new CompositionEvent('compositionend', { data: '你好' });
		if (compositionEnd.data !== '你好') {
			Object.defineProperty(compositionEnd, 'data', { configurable: true, value: '你好' });
		}

		editor.editing.view.fire('beforeinput', composingEvent);
		editor.editing.view.fire('compositionend', compositionEnd);

		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		expect(composingEvent.defaultPrevented).toBe(false);
		expect(paragraphText(editor)).toBe('你好');
		expect(editing.repository.pendingSuggestions).toHaveLength(1);
		expect(editing.repository.pendingSuggestions[0]).toMatchObject({ type: 'insertion', proposedText: '你好' });
		await editor.destroy();
	});

	it('accepts or rejects real typed replacements as one paired suggestion', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>abc</p>',
			trackChanges: { enabled: true, currentUser: { id: 'alice', name: 'Alice' } },
		});
		selectRange(editor, 1, 3);

		const replaceEvent = new InputEvent('beforeinput', { inputType: 'insertText', data: 'X', cancelable: true });
		editor.editing.view.fire('beforeinput', replaceEvent);
		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		const insertion = editing.repository.pendingSuggestions.find(suggestion => suggestion.type === 'insertion')!;
		const deletion = editing.repository.pendingSuggestions.find(suggestion => suggestion.type === 'deletion')!;
		expect(replaceEvent.defaultPrevented).toBe(true);
		expect(paragraphText(editor)).toBe('aXbc');
		expect(insertion.conflictsWith).toContain(deletion.id);
		expect(deletion.conflictsWith).toContain(insertion.id);

		editor.execute('acceptSuggestion', { suggestionId: insertion.id });
		expect(editor.getData()).toBe('<p>aX</p>');

		editor.setData('<p>abc</p>');
		selectRange(editor, 1, 3);
		const rejectEvent = new InputEvent('beforeinput', { inputType: 'insertText', data: 'Y', cancelable: true });
		editor.editing.view.fire('beforeinput', rejectEvent);
		const replacement = editing.repository.pendingSuggestions.find(
			suggestion => suggestion.type === 'insertion' && suggestion.proposedText === 'Y',
		)!;
		editor.execute('rejectSuggestion', { suggestionId: replacement.id });
		expect(editor.getData()).toBe('<p>abc</p>');

		editor.setData('<p>abc</p>');
		selectRange(editor, 1, 3);
		const resolveEvent = new InputEvent('beforeinput', { inputType: 'insertText', data: 'Z', cancelable: true });
		editor.editing.view.fire('beforeinput', resolveEvent);
		const winner = editing.repository.pendingSuggestions.find(
			suggestion => suggestion.type === 'insertion' && suggestion.proposedText === 'Z',
		)!;
		editor.execute('resolveSuggestionConflict', { winnerId: winner.id });
		expect(editor.getData()).toBe('<p>aZ</p>');
		await editor.destroy();
	});

	it('suggests deletions without removing content, then accept/reject applies the pending edit', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello</p>' });
		selectRange(editor, 1, 4);

		const deletion = editor.execute('suggestDeletion', { id: 'delete-ell' });
		expect(deletion).toMatchObject({ id: 'delete-ell', type: 'deletion', originalText: 'ell' });
		expect(paragraphText(editor)).toBe('Hello');
		expect(editor.getData()).toContain('<suggestion-start');

		editor.execute('rejectSuggestion', { suggestionId: 'delete-ell' });
		expect(editor.getData()).toBe('<p>Hello</p>');

		selectRange(editor, 1, 4);
		editor.execute('suggestDeletion', { id: 'delete-ell-2' });
		editor.execute('acceptSuggestion', { suggestionId: 'delete-ell-2' });
		expect(editor.getData()).toBe('<p>Ho</p>');
		await editor.destroy();
	});

	it('row 13280 / reference-editor#14511: accepting a full-paragraph deletion removes the paragraph shell', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Keep</p><p>Delete me</p><p>After</p>' });
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph));
		});

		editor.execute('suggestDeletion', { id: 'delete-whole-paragraph' });
		editor.execute('acceptSuggestion', { suggestionId: 'delete-whole-paragraph' });

		expect(editor.getData()).toBe('<p>Keep</p><p>After</p>');
		expect(root.childCount).toBe(2);
		await editor.destroy();
	});

	it('row 13036 / reference-editor#14138: adjacent delete and add suggestions resolve independently', async () => {
		const editor = await TestEditor.create({ initialData: '<p>old</p>' });
		selectRange(editor, 0, 3);
		editor.execute('suggestDeletion', { id: 'delete-old' });
		selectRange(editor, 3, 3);
		editor.execute('suggestInsertion', { id: 'add-new', text: 'new' });
		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;

		expect(paragraphText(editor)).toBe('oldnew');
		expect(editing.repository.getSuggestion('delete-old')).toMatchObject({
			type: 'deletion',
			status: 'pending',
			conflictsWith: [],
		});
		expect(editing.repository.getSuggestion('add-new')).toMatchObject({
			type: 'insertion',
			status: 'pending',
			conflictsWith: [],
		});

		editor.execute('acceptSuggestion', { suggestionId: 'add-new' });

		expect(editing.repository.getSuggestion('add-new')).toMatchObject({ status: 'accepted' });
		expect(editing.repository.getSuggestion('delete-old')).toMatchObject({ status: 'pending' });
		expect(editor.model.markers.get(suggestionMarkerName('delete-old'))).toBeTruthy();
		expect(editor.model.markers.get(suggestionMarkerName('add-new'))).toBeUndefined();

		editor.execute('rejectSuggestion', { suggestionId: 'delete-old' });

		expect(editor.getData()).toBe('<p>oldnew</p>');
		expect(editing.repository.getSuggestion('delete-old')).toMatchObject({ status: 'rejected' });
		await editor.destroy();
	});

	it('row 13371 / reference-editor#14650: can bulk accept and reject all pending suggestions without opening individual cards', async () => {
		const acceptEditor = await TestEditor.create({ initialData: '<p>old</p>' });
		selectRange(acceptEditor, 0, 3);
		acceptEditor.execute('suggestDeletion', { id: 'delete-old' });
		selectRange(acceptEditor, 3, 3);
		acceptEditor.execute('suggestInsertion', { id: 'add-new', text: 'new' });

		const accepted = acceptEditor.execute('acceptAllSuggestions') as readonly unknown[];
		const acceptEditing = acceptEditor.plugins.get('TrackChangesEditing') as TrackChangesEditing;

		expect(accepted).toHaveLength(2);
		expect(acceptEditor.getData()).toBe('<p>new</p>');
		expect(acceptEditing.repository.getSuggestion('delete-old')).toMatchObject({ status: 'accepted' });
		expect(acceptEditing.repository.getSuggestion('add-new')).toMatchObject({ status: 'accepted' });

		const rejectEditor = await TestEditor.create({ initialData: '<p>old</p>' });
		selectRange(rejectEditor, 0, 3);
		rejectEditor.execute('suggestDeletion', { id: 'reject-delete-old' });
		selectRange(rejectEditor, 3, 3);
		rejectEditor.execute('suggestInsertion', { id: 'reject-add-new', text: 'new' });

		const rejected = rejectEditor.execute('rejectAllSuggestions', { resolution: 'discard batch' }) as readonly unknown[];
		const rejectEditing = rejectEditor.plugins.get('TrackChangesEditing') as TrackChangesEditing;

		expect(rejected).toHaveLength(2);
		expect(rejectEditor.getData()).toBe('<p>old</p>');
		expect(rejectEditing.repository.getSuggestion('reject-delete-old')).toMatchObject({
			status: 'rejected',
			resolution: 'discard batch',
		});
		expect(rejectEditing.repository.getSuggestion('reject-add-new')).toMatchObject({ status: 'rejected' });
		await rejectEditor.destroy();
		await acceptEditor.destroy();
	});

	it('round-trips insertion suggestions and metadata through suggestion-start/suggestion-end tags', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello</p>',
			trackChanges: { currentUser: { id: 'alice', name: 'Alice' } },
		});
		selectRange(editor, 5, 5);
		editor.execute('suggestInsertion', { id: 'insert-bang', text: '!', createdAt: '2026-06-18T00:00:00.000Z' });

		const html = editor.getData();
		expect(html).toContain('<suggestion-start');
		expect(html).toContain('<suggestion-end');
		expect(html).toContain('suggestion-id="insert-bang"');
		expect(html).toContain(`${SUGGESTION_DATA_ATTR}="`);
		expect(html).not.toContain('data-editor-clone-marker="suggestion"');

		const next = await TestEditor.create({ initialData: html });
		const nextEditing = next.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		const restored = next.model.markers.get(suggestionMarkerName('insert-bang'))!;
		expect(restored.affectsData).toBe(true);
		expect(nextEditing.repository.getSuggestion('insert-bang')).toMatchObject({
			id: 'insert-bang',
			type: 'insertion',
			proposedText: '!',
			status: 'pending',
		});
		expect(next.getData()).toContain('<suggestion-start');
		await next.destroy();
		await editor.destroy();
	});

	it('row 13917 / reference-editor#15501: legacy attribute suggestions preserve inline format spans after setData', async () => {
		const html =
			'<table><tbody><tr><td>' +
			'<suggestion-start name="attribute:fontSize|ci1:e1:USER_ID_123456789"></suggestion-start>' +
			'<span style="font-size:6pt;">123</span>' +
			'<suggestion-end name="attribute:fontSize|ci1:e1:USER_ID_123456789"></suggestion-end>' +
			'</td><td>' +
			'<suggestion-start name="attribute:fontSize|ci1:e2:USER_ID_123456789"></suggestion-start>' +
			'<strong><em><span style="font-size:6pt;">456</span></em></strong>' +
			'<suggestion-end name="attribute:fontSize|ci1:e2:USER_ID_123456789"></suggestion-end>' +
			'</td></tr></tbody></table>';
		const editor = await TestEditor.create({ initialData: html }, [
			Table,
			FontSizeEditing,
			BoldEditing,
			ItalicEditing,
			TrackChanges,
		]);

		const data = editor.getData();
		expect(data).toContain('<suggestion-start');
		expect(data).toContain('type="attribute"');
		expect(data).toContain('font-size: 6pt');
		expect(data).toContain('<strong>');
		expect(data).toContain('<em>');

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstCell = (table.getChild(0) as model.Element).getChild(0) as model.Element;
		const paragraph = firstCell.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		expect(text.getAttribute('fontSize')).toBe('6pt');
		await editor.destroy();
	});

	it('lists suggestions in the sidebar and resolves overlapping conflicts deterministically', async () => {
		const container = document.createElement('section');
		const onChange = vi.fn();
		const editor = await TestEditor.create({
			initialData: '<p>Hello</p>',
			trackChanges: { container, onChange, currentUser: { id: 'bob', name: 'Bob' } },
		});
		selectRange(editor, 1, 4);
		editor.execute('suggestDeletion', { id: 'delete-ell' });
		selectRange(editor, 2, 5);
		editor.execute('suggestDeletion', { id: 'delete-llo' });

		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		expect(editing.repository.getSuggestion('delete-ell')?.conflictsWith).toContain('delete-llo');
		expect(editing.repository.getSuggestion('delete-llo')?.conflictsWith).toContain('delete-ell');

		const sidebar = container.querySelector<HTMLElement>('.ck-track-changes-sidebar')!;
		expect(sidebar).toBeTruthy();
		expect(sidebar.textContent).toContain('Conflicts: delete-ell');
		expect(editor.ui.componentFactory.has(TRACK_CHANGES_SIDEBAR_COMPONENT)).toBe(true);

		const resolveButtons = sidebar.querySelectorAll<HTMLButtonElement>('.ck-suggestion-card__resolve-conflict');
		resolveButtons[1]!.click();
		expect(editor.getData()).toBe('<p>He</p>');
		expect(editing.repository.getSuggestion('delete-llo')).toMatchObject({ status: 'accepted' });
		expect(editing.repository.getSuggestion('delete-ell')).toMatchObject({ status: 'rejected' });
		expect(onChange).toHaveBeenCalled();
		await editor.destroy();
		expect(container.querySelector('.ck-track-changes-sidebar')).toBeNull();
	});

	it('registers a reusable sidebar component for UI hosts', async () => {
		const editor = await TestEditor.create({}, [TrackChangesEditing, TrackChangesUI]);
		const view = editor.ui.componentFactory.create(TRACK_CHANGES_SIDEBAR_COMPONENT);
		view.render();
		expect(view.element?.getAttribute('aria-label')).toBe('Track changes');
		await editor.destroy();
	});
});
