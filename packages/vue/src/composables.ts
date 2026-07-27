// SPDX-License-Identifier: MIT

import { computed, readonly, ref, shallowReadonly, shallowRef, unref, watch, type MaybeRef, type Ref } from 'vue';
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

function useResolvedEditor(editor?: MaybeRef<HeadlessEditor | null | undefined>): Readonly<Ref<HeadlessEditor | null>> {
	if (editor !== undefined) {
		return computed(() => unref(editor) ?? null);
	}

	const contextEditor = useHeadlessEditorInstance();
	return computed(() => {
		return contextEditor.value;
	});
}

export function useHeadlessEditorContent(
	editor?: MaybeRef<HeadlessEditor | null | undefined>,
	options: UseHeadlessContentOptions = {},
): Readonly<Ref<string>> {
	const resolvedEditor = useResolvedEditor(editor);
	const data = ref(resolvedEditor.value?.getData() ?? options.fallbackData ?? '');

	watch(
		resolvedEditor,
		(current, _previous, onCleanup) => {
			if (!current) {
				data.value = options.fallbackData ?? '';
				return;
			}
			const unsubscribe = current.subscribeToContentChanges(
				(event: HeadlessContentChangeEvent) => {
					data.value = event.data;
				},
				{ emitInitial: true },
			);
			onCleanup(unsubscribe);
		},
		{ immediate: true },
	);

	return readonly(data);
}

export function useHeadlessSelectionState(
	editor?: MaybeRef<HeadlessEditor | null | undefined>,
): Readonly<Ref<HeadlessSelectionState | null>> {
	const resolvedEditor = useResolvedEditor(editor);
	const selection = ref<HeadlessSelectionState | null>(
		resolvedEditor.value ? snapshotSelection(resolvedEditor.value) : null,
	);

	watch(
		resolvedEditor,
		(current, _previous, onCleanup) => {
			if (!current) {
				selection.value = null;
				return;
			}
			const unsubscribe = current.subscribeToSelectionChanges(
				(event: HeadlessSelectionChangeEvent) => {
					selection.value = snapshotSelection(event.editor);
				},
				{ emitInitial: true },
			);
			onCleanup(unsubscribe);
		},
		{ immediate: true },
	);

	return readonly(selection);
}

export function useHeadlessCommandState(
	commandName: MaybeRef<string>,
	editor?: MaybeRef<HeadlessEditor | null | undefined>,
): Readonly<Ref<HeadlessCommandState | null>> {
	const resolvedEditor = useResolvedEditor(editor);
	const state = shallowRef<HeadlessCommandState | null>(
		resolvedEditor.value?.getCommandState(unref(commandName)) ?? null,
	);

	watch(
		[resolvedEditor, () => unref(commandName)],
		([current, name], _previous, onCleanup) => {
			if (!current || !current.getCommandState(name)) {
				state.value = null;
				return;
			}
			const unsubscribe = current.subscribeToCommandState(
				name,
				event => {
					state.value = {
						name: event.name,
						command: event.command,
						isEnabled: event.isEnabled,
						value: event.value,
					};
				},
				{ emitInitial: true },
			);
			onCleanup(unsubscribe);
		},
		{ immediate: true },
	);

	return shallowReadonly(state);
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
