// SPDX-License-Identifier: MIT

import {
	Fragment,
	defineComponent,
	h,
	getCurrentInstance,
	onBeforeUnmount,
	onMounted,
	shallowRef,
	watch,
	type PropType,
	type ShallowRef,
} from 'vue';
import {
	HeadlessEditor,
	type HeadlessCommandStateChangeEvent,
	type HeadlessContentChangeEvent,
	type HeadlessEditableMountOptions,
	type HeadlessEditorConfig,
	type HeadlessSelectionChangeEvent,
	type HeadlessUnsubscribe,
} from '@editor-clone/headless-editor';
import { provideHeadlessEditor } from './context.js';

type VueEventCallback = (...args: readonly unknown[]) => void;

export interface HeadlessEditorEditableExpose {
	readonly editor: HeadlessEditor | null;
	readonly editableElement: HTMLDivElement | null;
	destroy(): Promise<void>;
}

export type HeadlessEditorEditableConfig = Omit<HeadlessEditorConfig, 'editableElement' | 'initialData' | 'mount'>;

export const HeadlessEditorEditable = defineComponent({
	name: 'HeadlessEditorEditable',
	inheritAttrs: false,
	props: {
		config: {
			type: Object as PropType<HeadlessEditorEditableConfig>,
			default: () => ({}),
		},
		initialData: {
			type: String,
			default: undefined,
		},
		mountOptions: {
			type: Object as PropType<HeadlessEditableMountOptions>,
			default: undefined,
		},
		watchCommands: {
			type: Array as PropType<readonly string[]>,
			default: () => [],
		},
	},
	emits: {
		ready: (_editor: HeadlessEditor) => true,
		afterDestroy: () => true,
		change: (_event: HeadlessContentChangeEvent) => true,
		selectionChange: (_event: HeadlessSelectionChangeEvent) => true,
		commandStateChange: (_event: HeadlessCommandStateChangeEvent) => true,
	},
	setup(props, { attrs, emit, expose, slots }) {
		const instance = getCurrentInstance();
		const editableElement = shallowRef<HTMLDivElement | null>(null);
		const editor = shallowRef<HeadlessEditor | null>(null);
		const lifecycleUnsubscribers: HeadlessUnsubscribe[] = [];
		let cancelled = false;
		let unmounting = false;
		let afterDestroyEmitted = false;
		provideHeadlessEditor(editor as ShallowRef<HeadlessEditor | null>);

		function clearLifecycleSubscriptions(): void {
			while (lifecycleUnsubscribers.length) {
				lifecycleUnsubscribers.pop()?.();
			}
		}

		function emitAfterDestroy(): void {
			if (afterDestroyEmitted) return;
			afterDestroyEmitted = true;

			if (unmounting && invokeVueEventHandler(instance?.vnode.props?.onAfterDestroy)) return;
			emit('afterDestroy');
		}

		async function destroy(): Promise<void> {
			const current = editor.value;
			editor.value = null;
			clearLifecycleSubscriptions();
			if (!current) return;
			await current.destroy();
			emitAfterDestroy();
		}

		function bindLifecycleSubscriptions(current: HeadlessEditor): void {
			clearLifecycleSubscriptions();
			lifecycleUnsubscribers.push(
				current.subscribeToContentChanges(event => emit('change', event)),
				current.subscribeToSelectionChanges(event => emit('selectionChange', event)),
			);
		}

		watch(
			() => [editor.value, props.watchCommands.join('\u0000')] as const,
			([current], _previous, onCleanup) => {
				if (!current) return;
				const commandUnsubscribers: HeadlessUnsubscribe[] = [];
				for (const commandName of props.watchCommands) {
					if (!current.getCommandState(commandName)) continue;
					commandUnsubscribers.push(
						current.subscribeToCommandState(commandName, event => emit('commandStateChange', event)),
					);
				}
				onCleanup(() => {
					for (const unsubscribe of commandUnsubscribers) unsubscribe();
				});
			},
			{ immediate: true },
		);

		onMounted(() => {
			const hostElement = editableElement.value;
			if (!hostElement) return;

			void HeadlessEditor.create(hostElement, {
				...props.config,
				initialData: props.initialData,
				mount: props.mountOptions,
			}).then(async created => {
				if (cancelled) {
					await created.destroy();
					return;
				}
				editor.value = created;
				bindLifecycleSubscriptions(created);
				emit('ready', created);
			});
		});

		onBeforeUnmount(() => {
			cancelled = true;
			unmounting = true;
			void destroy();
		});

		expose({
			get editor() {
				return editor.value;
			},
			get editableElement() {
				return editableElement.value;
			},
			destroy,
		} satisfies HeadlessEditorEditableExpose);

		return () =>
			h(Fragment, [
				h('div', { ...attrs, ref: editableElement, 'data-editor-clone-vue-editable': 'true' }),
				slots.default?.(),
			]);
	},
});

function invokeVueEventHandler(handler: unknown, ...args: readonly unknown[]): boolean {
	if (Array.isArray(handler)) {
		let invoked = false;
		for (const item of handler) {
			if (invokeVueEventHandler(item, ...args)) invoked = true;
		}
		return invoked;
	}

	if (typeof handler !== 'function') return false;
	(handler as VueEventCallback)(...args);
	return true;
}
