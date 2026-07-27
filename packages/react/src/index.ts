// SPDX-License-Identifier: MIT

export { HeadlessEditor } from '@editor-clone/headless-editor';
export type { HeadlessEditorConfig } from '@editor-clone/headless-editor';

export {
	EditorCloneReactEditor,
	useEditorCloneCommand,
	useEditorCloneEditor,
	type EditorCloneCommandState,
	type EditorCloneReactEditorProps,
	type UseEditorCloneEditorOptions,
	type UseEditorCloneEditorResult,
} from './reactadapter.js';

export {
	HeadlessEditorContext,
	HeadlessEditorProvider,
	useHeadlessEditorInstance,
	type HeadlessEditorProviderProps,
} from './context.js';
export {
	HeadlessEditorEditable,
	type HeadlessEditorEditableHandle,
	type HeadlessEditorEditableProps,
} from './headlesseditoreditable.js';
export {
	snapshotSelection,
	useHeadlessCommandState,
	useHeadlessEditorContent,
	useHeadlessSelectionState,
	type HeadlessSelectionState,
	type UseHeadlessContentOptions,
} from './hooks.js';
