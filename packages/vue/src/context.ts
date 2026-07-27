// SPDX-License-Identifier: MIT

import {
	defineComponent,
	h,
	inject,
	provide,
	readonly,
	shallowRef,
	watch,
	type InjectionKey,
	type PropType,
	type ShallowRef,
} from 'vue';
import type { HeadlessEditor } from '@editor-clone/headless-editor';

export type HeadlessEditorRef = Readonly<ShallowRef<HeadlessEditor | null>>;

export const HeadlessEditorInjectionKey: InjectionKey<HeadlessEditorRef> = Symbol('editor-clone-vue-headless-editor');

export function provideHeadlessEditor(editor: ShallowRef<HeadlessEditor | null>): void {
	provide(HeadlessEditorInjectionKey, readonly(editor) as HeadlessEditorRef);
}

export function useHeadlessEditorInstance(): HeadlessEditorRef {
	return inject(HeadlessEditorInjectionKey, readonly(shallowRef<HeadlessEditor | null>(null)) as HeadlessEditorRef);
}

export const HeadlessEditorProvider = defineComponent({
	name: 'HeadlessEditorProvider',
	props: {
		editor: {
			type: Object as PropType<HeadlessEditor | null>,
			default: null,
		},
	},
	setup(props, { slots }) {
		const editorRef = shallowRef<HeadlessEditor | null>(props.editor);
		watch(
			() => props.editor,
			value => {
				editorRef.value = value;
			},
		);
		provideHeadlessEditor(editorRef);

		return () => slots.default?.() ?? h('span', { hidden: true });
	},
});
