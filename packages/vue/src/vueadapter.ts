// SPDX-License-Identifier: MIT

import {
	defineComponent,
	h,
	isRef,
	onBeforeUnmount,
	onMounted,
	ref,
	shallowRef,
	watchEffect,
	type PropType,
	type Ref,
	type ShallowRef,
} from 'vue';
import {
	HeadlessEditor,
	type HeadlessCommandState,
	type HeadlessContentChangeEvent,
	type HeadlessEditableMountOptions,
	type HeadlessEditorConfig,
	type HeadlessSelectionChangeEvent,
	type HeadlessUnsubscribe,
} from '@editor-clone/headless-editor';

export interface UseEditorCloneVueEditorOptions {
	readonly initialData?: string;
	readonly config?: Omit<HeadlessEditorConfig, 'initialData' | 'editableElement' | 'ariaLabel'>;
	readonly ariaLabel?: string;
	onReady?(editor: HeadlessEditor): void;
	onChange?(data: string, editor: HeadlessEditor): void;
	onError?(error: unknown): void;
	onDestroy?(editor: HeadlessEditor): void;
}

export interface UseEditorCloneVueEditorResult {
	readonly editableRef: Ref<HTMLElement | null>;
	readonly editor: ShallowRef<HeadlessEditor | null>;
	readonly isReady: Ref<boolean>;
	readonly error: ShallowRef<unknown | null>;
}

export interface EditorCloneVueCommandState {
	readonly exists: Ref<boolean>;
	readonly isEnabled: Ref<boolean>;
	readonly value: ShallowRef<unknown>;
	execute(...args: unknown[]): unknown;
}

export type EditorRefInput = HeadlessEditor | null | Ref<HeadlessEditor | null> | ShallowRef<HeadlessEditor | null>;

function resolveEditor(input: EditorRefInput): HeadlessEditor | null {
	return isRef(input) ? input.value : input;
}

export function useEditorCloneEditor(options: UseEditorCloneVueEditorOptions = {}): UseEditorCloneVueEditorResult {
	const editableRef = ref<HTMLElement | null>(null);
	const editor = shallowRef<HeadlessEditor | null>(null);
	const isReady = ref(false);
	const error = shallowRef<unknown | null>(null);
	let mountedEditor: HeadlessEditor | null = null;

	onMounted(() => {
		const editableElement = editableRef.value;
		if (!editableElement) return;

		void HeadlessEditor.create({
			...(options.config ?? {}),
			initialData: options.initialData ?? '',
			editableElement,
			ariaLabel: options.ariaLabel,
		})
			.then(createdEditor => {
				mountedEditor = createdEditor;
				createdEditor.listenTo(createdEditor.model, 'change:data', () => {
					options.onChange?.(createdEditor.getData(), createdEditor);
				});
				editor.value = createdEditor;
				isReady.value = true;
				error.value = null;
				options.onReady?.(createdEditor);
			})
			.catch(caughtError => {
				error.value = caughtError;
				isReady.value = false;
				options.onError?.(caughtError);
			});
	});

	onBeforeUnmount(() => {
		const editorToDestroy = mountedEditor;
		mountedEditor = null;
		editor.value = null;
		isReady.value = false;
		if (editorToDestroy) {
			options.onDestroy?.(editorToDestroy);
			void editorToDestroy.destroy();
		}
	});

	return { editableRef, editor, isReady, error };
}

export function useEditorCloneCommand(editorInput: EditorRefInput, commandName: string): EditorCloneVueCommandState {
	const exists = ref(false);
	const isEnabled = ref(false);
	const value = shallowRef<unknown>(undefined);

	const refresh = () => {
		const command = resolveEditor(editorInput)?.commands.get(commandName);
		exists.value = Boolean(command);
		isEnabled.value = command?.isEnabled ?? false;
		value.value = command?.value;
	};

	watchEffect(onCleanup => {
		const command = resolveEditor(editorInput)?.commands.get(commandName);
		refresh();
		if (!command) return;

		command.on('change:isEnabled', refresh);
		command.on('change:value', refresh);
		onCleanup(() => {
			command.off('change:isEnabled', refresh);
			command.off('change:value', refresh);
		});
	});

	return {
		exists,
		isEnabled,
		value,
		execute: (...args: unknown[]) => resolveEditor(editorInput)?.execute(commandName, ...args),
	};
}

export const EditorCloneVueEditor = defineComponent({
	name: 'EditorCloneVueEditor',
	inheritAttrs: false,
	props: {
		initialData: { type: String, default: '' },
		config: { type: Object as PropType<UseEditorCloneVueEditorOptions['config']>, default: undefined },
		ariaLabel: { type: String, default: undefined },
		tag: { type: String, default: 'div' },
	},
	emits: ['ready', 'change', 'error', 'destroy'],
	setup(props, { attrs, emit }) {
		const runtime = useEditorCloneEditor({
			initialData: props.initialData,
			config: props.config,
			ariaLabel: props.ariaLabel,
			onReady: editor => emit('ready', editor),
			onChange: (data, editor) => emit('change', data, editor),
			onError: caughtError => emit('error', caughtError),
			onDestroy: editor => emit('destroy', editor),
		});

		return () =>
			h(props.tag, {
				...attrs,
				ref: runtime.editableRef,
				'data-editor-clone-vue-editor': '',
			});
	},
});

export interface HeadlessSelectionState {
	readonly version: number;
	readonly rangeCount: number;
	readonly isCollapsed: boolean;
	readonly isBackward: boolean;
	readonly anchorOffset: number | null;
	readonly focusOffset: number | null;
	readonly attributes: ReadonlyArray<readonly [string, unknown]>;
}

export interface UseHeadlessContentOptions {
	readonly emitInitial?: boolean;
	readonly fallbackData?: string;
}

export interface HeadlessEditorEditableProps {
	readonly config?: Omit<HeadlessEditorConfig, 'editableElement' | 'initialData' | 'mount'>;
	readonly initialData?: string;
	readonly mountOptions?: HeadlessEditableMountOptions;
	readonly watchCommands?: readonly string[];
}

export function useHeadlessEditorContent(
	editorInput: EditorRefInput,
	options: UseHeadlessContentOptions = {},
): Ref<string> {
	const data = ref(resolveEditor(editorInput)?.getData() ?? options.fallbackData ?? '');

	watchEffect(onCleanup => {
		const editor = resolveEditor(editorInput);
		if (!editor) {
			data.value = options.fallbackData ?? '';
			return;
		}
		const unsubscribe = editor.subscribeToContentChanges(
			(event: HeadlessContentChangeEvent) => {
				data.value = event.data;
			},
			{ emitInitial: options.emitInitial ?? true },
		);
		onCleanup(unsubscribe);
	});

	return data;
}

export function useHeadlessSelectionState(editorInput: EditorRefInput): ShallowRef<HeadlessSelectionState | null> {
	const selection = shallowRef<HeadlessSelectionState | null>(null);

	watchEffect(onCleanup => {
		const editor = resolveEditor(editorInput);
		if (!editor) {
			selection.value = null;
			return;
		}
		const unsubscribe = editor.subscribeToSelectionChanges(
			(event: HeadlessSelectionChangeEvent) => {
				selection.value = snapshotSelection(event.editor);
			},
			{ emitInitial: true },
		);
		onCleanup(unsubscribe);
	});

	return selection;
}

export function useHeadlessCommandState(
	commandName: string,
	editorInput: EditorRefInput,
): ShallowRef<HeadlessCommandState | null> {
	const state = shallowRef<HeadlessCommandState | null>(
		resolveEditor(editorInput)?.getCommandState(commandName) ?? null,
	);

	watchEffect(onCleanup => {
		const editor = resolveEditor(editorInput);
		if (!editor || !editor.getCommandState(commandName)) {
			state.value = null;
			return;
		}
		const unsubscribe = editor.subscribeToCommandState(
			commandName,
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
	});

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

export const HeadlessEditorEditable = defineComponent({
	name: 'HeadlessEditorEditable',
	inheritAttrs: false,
	props: {
		config: { type: Object as PropType<HeadlessEditorEditableProps['config']>, default: undefined },
		initialData: { type: String, default: '' },
		mountOptions: { type: Object as PropType<HeadlessEditableMountOptions>, default: undefined },
		watchCommands: { type: Array as PropType<readonly string[]>, default: () => [] },
	},
	emits: ['ready', 'afterDestroy', 'after-destroy', 'change', 'selectionChange', 'commandStateChange'],
	setup(props, { attrs, emit }) {
		const editableRef = ref<HTMLElement | null>(null);
		const editor = shallowRef<HeadlessEditor | null>(null);
		let subscriptions: HeadlessUnsubscribe[] = [];

		const clearSubscriptions = (): void => {
			for (const unsubscribe of subscriptions) unsubscribe();
			subscriptions = [];
		};

		onMounted(() => {
			const editableElement = editableRef.value;
			if (!editableElement) return;

			void HeadlessEditor.create(editableElement, {
				...(props.config ?? {}),
				initialData: props.initialData,
				mount: props.mountOptions,
			}).then(created => {
				editor.value = created;
				subscriptions = [
					created.subscribeToContentChanges(event => emit('change', event)),
					created.subscribeToSelectionChanges(event => emit('selectionChange', event)),
				];

				for (const commandName of props.watchCommands) {
					if (!created.getCommandState(commandName)) continue;
					subscriptions.push(
						created.subscribeToCommandState(commandName, event => emit('commandStateChange', event)),
					);
				}

				emit('ready', created);
			});
		});

		onBeforeUnmount(() => {
			clearSubscriptions();
			const current = editor.value;
			editor.value = null;
			if (!current) return;
			void current.destroy();
			emit('afterDestroy');
			emit('after-destroy');
		});

		return () =>
			h('div', {
				...attrs,
				ref: editableRef,
				'data-editor-clone-vue-editable': 'true',
			});
	},
});
