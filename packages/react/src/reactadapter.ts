// SPDX-License-Identifier: MIT

import * as React from 'react';
import { HeadlessEditor, type HeadlessEditorConfig } from '@editor-clone/headless-editor';

export interface UseEditorCloneEditorOptions {
	readonly initialData?: string;
	readonly config?: Omit<HeadlessEditorConfig, 'initialData' | 'editableElement' | 'ariaLabel'>;
	readonly ariaLabel?: string;
	onReady?(editor: HeadlessEditor): void;
	onChange?(data: string, editor: HeadlessEditor): void;
	onError?(error: unknown): void;
	onDestroy?(editor: HeadlessEditor): void;
}

export interface UseEditorCloneEditorResult {
	readonly editableRef: React.RefObject<HTMLElement | null>;
	readonly editor: HeadlessEditor | null;
	readonly isReady: boolean;
	readonly error: unknown | null;
}

export interface EditorCloneCommandState {
	readonly exists: boolean;
	readonly isEnabled: boolean;
	readonly value: unknown;
	execute(...args: unknown[]): unknown;
}

export interface EditorCloneReactEditorProps
	extends
		Omit<React.HTMLAttributes<HTMLElement>, 'children' | 'contentEditable' | 'onChange' | 'onError'>,
		UseEditorCloneEditorOptions {
	readonly as?: keyof React.JSX.IntrinsicElements;
}

function assignRef<T>(ref: React.ForwardedRef<T> | undefined, value: T | null): void {
	if (!ref) return;
	if (typeof ref === 'function') {
		ref(value);
		return;
	}
	ref.current = value;
}

function readCommandState(editor: HeadlessEditor | null, commandName: string): Omit<EditorCloneCommandState, 'execute'> {
	const command = editor?.commands.get(commandName);
	return {
		exists: Boolean(command),
		isEnabled: command?.isEnabled ?? false,
		value: command?.value,
	};
}

export function useEditorCloneEditor(options: UseEditorCloneEditorOptions = {}): UseEditorCloneEditorResult {
	const editableRef = React.useRef<HTMLElement | null>(null);
	const optionsRef = React.useRef(options);
	const [editor, setEditor] = React.useState<HeadlessEditor | null>(null);
	const [isReady, setIsReady] = React.useState(false);
	const [error, setError] = React.useState<unknown | null>(null);

	optionsRef.current = options;

	React.useEffect(() => {
		const editableElement = editableRef.current;
		if (!editableElement) return undefined;

		let active = true;
		let mountedEditor: HeadlessEditor | null = null;

		void HeadlessEditor.create({
			...(options.config ?? {}),
			initialData: options.initialData ?? '',
			editableElement,
			ariaLabel: options.ariaLabel,
		})
			.then(createdEditor => {
				mountedEditor = createdEditor;
				if (!active) {
					void createdEditor.destroy().then(() => optionsRef.current.onDestroy?.(createdEditor));
					return;
				}

				createdEditor.listenTo(createdEditor.model, 'change:data', () => {
					optionsRef.current.onChange?.(createdEditor.getData(), createdEditor);
				});
				setEditor(createdEditor);
				setIsReady(true);
				setError(null);
				optionsRef.current.onReady?.(createdEditor);
			})
			.catch(caughtError => {
				if (!active) return;
				setError(caughtError);
				setIsReady(false);
				optionsRef.current.onError?.(caughtError);
			});

		return () => {
			active = false;
			setEditor(null);
			setIsReady(false);
			const editorToDestroy = mountedEditor;
			mountedEditor = null;
			if (editorToDestroy) {
				void editorToDestroy.destroy().then(() => optionsRef.current.onDestroy?.(editorToDestroy));
			}
		};
	}, [options.ariaLabel, options.config, options.initialData]);

	return { editableRef, editor, isReady, error };
}

export function useEditorCloneCommand(editor: HeadlessEditor | null, commandName: string): EditorCloneCommandState {
	const [state, setState] = React.useState(() => readCommandState(editor, commandName));

	React.useEffect(() => {
		const command = editor?.commands.get(commandName);
		const refresh = () => setState(readCommandState(editor, commandName));
		refresh();
		if (!command) return undefined;

		command.on('change:isEnabled', refresh);
		command.on('change:value', refresh);
		return () => {
			command.off('change:isEnabled', refresh);
			command.off('change:value', refresh);
		};
	}, [commandName, editor]);

	const execute = React.useCallback(
		(...args: unknown[]) => {
			return editor?.execute(commandName, ...args);
		},
		[commandName, editor],
	);

	return { ...state, execute };
}

export const EditorCloneReactEditor = React.forwardRef<HTMLElement, EditorCloneReactEditorProps>(function EditorCloneReactEditor(
	{ as = 'div', initialData, config, ariaLabel, onReady, onChange, onError, onDestroy, ...domProps },
	forwardedRef,
) {
	const runtime = useEditorCloneEditor({ initialData, config, ariaLabel, onReady, onChange, onError, onDestroy });
	const setEditableRef = React.useCallback(
		(element: HTMLElement | null) => {
			runtime.editableRef.current = element;
			assignRef(forwardedRef, element);
		},
		[forwardedRef, runtime.editableRef],
	);

	return React.createElement(as, {
		...domProps,
		ref: setEditableRef,
		'data-editor-clone-react-editor': '',
	});
});
