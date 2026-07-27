// SPDX-License-Identifier: MIT

import * as React from 'react';
import {
	HeadlessEditor,
	type HeadlessCommandStateChangeEvent,
	type HeadlessContentChangeEvent,
	type HeadlessEditableMountOptions,
	type HeadlessEditorConfig,
	type HeadlessSelectionChangeEvent,
	type HeadlessUnsubscribe,
} from '@editor-clone/headless-editor';
import { HeadlessEditorContext } from './context.js';

export interface HeadlessEditorEditableHandle {
	readonly editor: HeadlessEditor | null;
	readonly editableElement: HTMLDivElement | null;
	destroy(): Promise<void>;
}

export interface HeadlessEditorEditableProps extends Omit<
	React.HTMLAttributes<HTMLDivElement>,
	'children' | 'contentEditable' | 'onChange'
> {
	readonly config?: Omit<HeadlessEditorConfig, 'editableElement' | 'initialData' | 'mount'>;
	readonly initialData?: string;
	readonly mountOptions?: HeadlessEditableMountOptions;
	readonly watchCommands?: readonly string[];
	readonly onReady?: (editor: HeadlessEditor) => void;
	readonly onAfterDestroy?: () => void;
	readonly onChange?: (event: HeadlessContentChangeEvent) => void;
	readonly onSelectionChange?: (event: HeadlessSelectionChangeEvent) => void;
	readonly onCommandStateChange?: (event: HeadlessCommandStateChangeEvent) => void;
	/** React children are rendered next to the editable so React never owns editor DOM children. */
	readonly children?: React.ReactNode;
}

export const HeadlessEditorEditable = React.forwardRef<HeadlessEditorEditableHandle, HeadlessEditorEditableProps>(
	function HeadlessEditorEditable(props, ref): React.ReactElement {
		const {
			config,
			initialData,
			mountOptions,
			watchCommands = [],
			onReady,
			onAfterDestroy,
			onChange,
			onSelectionChange,
			onCommandStateChange,
			children,
			...editableProps
		} = props;
		const editableRef = React.useRef<HTMLDivElement | null>(null);
		const editorRef = React.useRef<HeadlessEditor | null>(null);
		const [editor, setEditor] = React.useState<HeadlessEditor | null>(null);
		const callbacks = useLatestCallbacks({
			onReady,
			onAfterDestroy,
			onChange,
			onSelectionChange,
			onCommandStateChange,
		});
		const initialConfig = React.useRef({ config, initialData, mountOptions });
		const commandKey = watchCommands.join('\u0000');

		React.useImperativeHandle(
			ref,
			() => ({
				get editor() {
					return editorRef.current;
				},
				get editableElement() {
					return editableRef.current;
				},
				destroy: async () => {
					const current = editorRef.current;
					editorRef.current = null;
					setEditor(null);
					if (!current) return;
					await current.destroy();
					callbacks.current.onAfterDestroy?.();
				},
			}),
			[],
		);

		React.useEffect(() => {
			let cancelled = false;
			const editableElement = editableRef.current;
			if (!editableElement) return;

			const boot = async (): Promise<void> => {
				const created = await HeadlessEditor.create(editableElement, {
					...(initialConfig.current.config ?? {}),
					initialData: initialConfig.current.initialData,
					mount: initialConfig.current.mountOptions,
				});

				if (cancelled) {
					await created.destroy();
					return;
				}

				editorRef.current = created;
				setEditor(created);
				callbacks.current.onReady?.(created);
			};

			void boot();

			return () => {
				cancelled = true;
				const current = editorRef.current;
				editorRef.current = null;
				setEditor(null);
				void current?.destroy().then(() => callbacks.current.onAfterDestroy?.());
			};
		}, [callbacks]);

		React.useEffect(() => {
			if (!editor) return;
			const unsubscribers: HeadlessUnsubscribe[] = [
				editor.subscribeToContentChanges(event => callbacks.current.onChange?.(event)),
				editor.subscribeToSelectionChanges(event => callbacks.current.onSelectionChange?.(event)),
			];

			for (const commandName of watchCommands) {
				if (!editor.getCommandState(commandName)) continue;
				unsubscribers.push(
					editor.subscribeToCommandState(commandName, event =>
						callbacks.current.onCommandStateChange?.(event),
					),
				);
			}

			return () => {
				for (const unsubscribe of unsubscribers) unsubscribe();
			};
		}, [editor, commandKey, callbacks]);

		return (
			<HeadlessEditorContext.Provider value={editor}>
				<div
					{...editableProps}
					ref={editableRef}
					data-editor-clone-react-editable="true"
					suppressContentEditableWarning={true}
				/>
				{children}
			</HeadlessEditorContext.Provider>
		);
	},
);

HeadlessEditorEditable.displayName = 'HeadlessEditorEditable';

type CallbackBundle = Pick<
	HeadlessEditorEditableProps,
	'onReady' | 'onAfterDestroy' | 'onChange' | 'onSelectionChange' | 'onCommandStateChange'
>;

function useLatestCallbacks(callbacks: CallbackBundle): React.MutableRefObject<CallbackBundle> {
	const ref = React.useRef(callbacks);
	React.useEffect(() => {
		ref.current = callbacks;
	}, [callbacks]);
	return ref;
}
