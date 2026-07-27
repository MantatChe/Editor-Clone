// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Command, Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import {
	FindReplace,
	FindReplaceEditing,
	buildSearchRegExp,
	isFindResultMarker,
	markerNameForIndex,
} from '../src/index.js';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, FindReplace],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

class SourceModeCommand extends Command {
	constructor(private readonly _value: boolean) {
		super();
	}

	override execute(): void {}

	protected override _getValue(): boolean {
		return this._value;
	}
}

describe('FindReplace', () => {
	it('builds safe literal, whole-word, case-sensitive, and invalid-regex patterns', () => {
		expect(buildSearchRegExp({ searchText: 'a+b' })?.source).toBe('a\\+b');
		expect(buildSearchRegExp({ searchText: 'cat', wholeWord: true })?.source).toBe('\\bcat\\b');
		expect(buildSearchRegExp({ searchText: 'Cat', matchCase: true })?.flags).toBe('g');
		expect(buildSearchRegExp({ searchText: '[', useRegex: true })).toBeNull();
	});

	it('finds matches, creates non-data markers, and cycles the active result', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello hello HELLO.</p>' });

		editor.execute('findReplace', { searchText: 'hello' });
		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing;
		const commandValue = editor.commands.get('findReplace')!.value as { matchCount: number; activeIndex: number };

		expect(commandValue).toMatchObject({ matchCount: 3, activeIndex: 0 });
		expect(editing.state.matchCount).toBe(3);
		expect(editor.model.markers.get(markerNameForIndex(0))?.affectsData).toBe(false);
		expect([...editor.model.markers.getAll()].filter(marker => isFindResultMarker(marker.name))).toHaveLength(3);
		expect(editor.getData()).toBe('<p>Hello hello HELLO.</p>');

		editor.execute('findReplace', { direction: 'next' });
		expect(editing.state.activeIndex).toBe(1);
		editor.execute('findReplace', { direction: 'previous' });
		expect(editing.state.activeIndex).toBe(0);

		await editor.destroy();
	});

	it('honors matchCase, wholeWord, and regex options', async () => {
		const editor = await TestEditor.create({ initialData: '<p>cat catalog Cat cot</p>' });
		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing;

		editor.execute('findReplace', { searchText: 'cat', wholeWord: true });
		expect(editing.state.matchCount).toBe(2);

		editor.execute('findReplace', { searchText: 'cat', wholeWord: true, matchCase: true });
		expect(editing.state.matchCount).toBe(1);

		editor.execute('findReplace', { searchText: 'c.t', useRegex: true });
		expect(editing.state.matchCount).toBe(4);

		await editor.destroy();
	});

	it('row 10314 / reference-editor#10131: whole-word matching supports queries that include leading or trailing spaces', async () => {
		const editor = await TestEditor.create({ initialData: '<p>foo rather bar other ratherness rather next</p>' });
		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing;

		editor.execute('findReplace', { searchText: ' rather', wholeWord: true });
		expect(editing.state.matchCount).toBe(2);

		editor.execute('findReplace', { searchText: 'rather ', wholeWord: true });
		expect(editing.state.matchCount).toBe(2);

		await editor.destroy();
	});

	it('row 10214 / reference-editor#10001: find command is disabled while source editing mode is active', async () => {
		const editor = await TestEditor.create({ initialData: '<p>source mode</p>' });
		editor.addCommand('sourceEditing', new SourceModeCommand(true));

		const command = editor.commands.get('findReplace')!;
		command.refresh();

		expect(command.isEnabled).toBe(false);

		await editor.destroy();
	});

	it('row 10650 / reference-editor#10636: find remains enabled in read-only because it does not mutate data', async () => {
		const editor = await TestEditor.create({ initialData: '<p>alpha beta</p>' });
		const findCommand = editor.commands.get('findReplace')!;
		const replaceCommand = editor.commands.get('replace')!;

		editor.isReadOnly = true;
		findCommand.refresh();
		replaceCommand.refresh();

		expect(findCommand.affectsData).toBe(false);
		expect(findCommand.isEnabled).toBe(true);
		expect(replaceCommand.affectsData).toBe(true);
		expect(replaceCommand.isEnabled).toBe(false);

		await editor.destroy();
	});

	it('row 10432 / reference-editor#10304: changing search text clears stale result markers', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Steam stream Steam</p>' });
		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing;

		editor.execute('findReplace', { searchText: 'Steam' });
		expect(editing.state.matchCount).toBe(2);

		editor.execute('findReplace', { searchText: 'stream', matchCase: true });

		expect(editing.state.matchCount).toBe(1);
		expect([...editor.model.markers.getAll()].filter(marker => isFindResultMarker(marker.name))).toHaveLength(1);
		expect(editor.model.markers.get(markerNameForIndex(1))).toBeUndefined();

		await editor.destroy();
	});

	it('replaces current match and refreshes markers after the replacement', async () => {
		const editor = await TestEditor.create({ initialData: '<p>one two one</p>' });
		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing;

		editor.execute('findReplace', { searchText: 'one' });
		editor.execute('replace', { replacement: '1' });

		expect(editor.getData()).toBe('<p>1 two one</p>');
		expect(editing.state.matchCount).toBe(1);
		expect([...editor.model.markers.getAll()].filter(marker => isFindResultMarker(marker.name))).toHaveLength(1);

		await editor.destroy();
	});

	it('replaces all matches back-to-front without corrupting adjacent ranges', async () => {
		const editor = await TestEditor.create({ initialData: '<p>foo foo food</p>' });
		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing;

		editor.execute('replaceAll', { searchText: 'foo', wholeWord: true, replacement: 'bar' });

		expect(editor.getData()).toBe('<p>bar bar food</p>');
		expect(editing.state.matchCount).toBe(0);
		expect([...editor.model.markers.getAll()].filter(marker => isFindResultMarker(marker.name))).toHaveLength(0);

		await editor.destroy();
	});
});
