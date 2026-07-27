// SPDX-License-Identifier: MIT

import * as React from 'react';
import type {
	HeadlessCommandState,
	HeadlessContentChangeEvent,
	HeadlessEditor,
	HeadlessSelectionChangeEvent,
	HeadlessSubscribeOptions,
} from '@editor-clone/headless-editor';
import { useHeadlessEditorInstance } from './context.js';

export interface HeadlessSelectionState {
	readonly version: number;
	readonly rangeCount: number;
	readonly isCollapsed: boolean;
	readonly isBackward: boolean;
	readonly anchorOffset: number | null;
	readonly focusOffset: number | null;
	readonly attributes: ReadonlyArray<readonly [string, unknown]>;
}

export interface UseHeadlessContentOptions extends HeadlessSubscribeOptions {
	readonly fallbackData?: string;
}

function resolveEditor(
	explicitEditor: HeadlessEditor | null | undefined,
	contextEditor: HeadlessEditor | null,
): HeadlessEditor | null {
	return explicitEditor === undefined ? contextEditor : explicitEditor;
}

export function useHeadlessEditorContent(
	editor?: HeadlessEditor | null,
	options: UseHeadlessContentOptions = {},
): string {
	const contextEditor = useHeadlessEditorInstance();
	const resolvedEditor = resolveEditor(editor, contextEditor);
	const [data, setData] = React.useState(() => resolvedEditor?.getData() ?? options.fallbackData ?? '');

	React.useEffect(() => {
		if (!resolvedEditor) {
			setData(options.fallbackData ?? '');
			return;
		}
		return resolvedEditor.subscribeToContentChanges(
			(event: HeadlessContentChangeEvent) => {
				setData(event.data);
			},
			{ emitInitial: true },
		);
	}, [resolvedEditor, options.fallbackData]);

	return data;
}

export function useHeadlessSelectionState(editor?: HeadlessEditor | null): HeadlessSelectionState | null {
	const contextEditor = useHeadlessEditorInstance();
	const resolvedEditor = resolveEditor(editor, contextEditor);
	const [selection, setSelection] = React.useState<HeadlessSelectionState | null>(() =>
		resolvedEditor ? snapshotSelection(resolvedEditor) : null,
	);

	React.useEffect(() => {
		if (!resolvedEditor) {
			setSelection(null);
			return;
		}
		return resolvedEditor.subscribeToSelectionChanges(
			(event: HeadlessSelectionChangeEvent) => {
				setSelection(snapshotSelection(event.editor));
			},
			{ emitInitial: true },
		);
	}, [resolvedEditor]);

	return selection;
}

export function useHeadlessCommandState(
	commandName: string,
	editor?: HeadlessEditor | null,
): HeadlessCommandState | null {
	const contextEditor = useHeadlessEditorInstance();
	const resolvedEditor = resolveEditor(editor, contextEditor);
	const [state, setState] = React.useState<HeadlessCommandState | null>(
		() => resolvedEditor?.getCommandState(commandName) ?? null,
	);

	React.useEffect(() => {
		if (!resolvedEditor || !resolvedEditor.getCommandState(commandName)) {
			setState(null);
			return;
		}
		return resolvedEditor.subscribeToCommandState(
			commandName,
			event => {
				setState({ name: event.name, command: event.command, isEnabled: event.isEnabled, value: event.value });
			},
			{ emitInitial: true },
		);
	}, [resolvedEditor, commandName]);

	return state;
}

export function snapshotSelection(editor: HeadlessEditor): HeadlessSelectionState {
	const selection = editor.model.selection;
	return {
		version: editor.model.version,
		rangeCount: selection.rangeCount,
		isCollapsed: selection.isCollapsed,
		isBackward: selection.isBackward,
		anchorOffset: selection.anchor?.offset ?? null,
		focusOffset: selection.focus?.offset ?? null,
		attributes: [...selection.getAttributes()],
	};
}
