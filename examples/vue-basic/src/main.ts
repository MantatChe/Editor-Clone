// SPDX-License-Identifier: MIT

import { createApp, defineComponent, h, ref, shallowRef } from 'vue';
import { BoldEditing } from '@editor-clone/basic-styles';
import { ParagraphEditing } from '@editor-clone/paragraph';
import {
	HeadlessEditorEditable,
	type HeadlessEditor,
	useHeadlessCommandState,
	useHeadlessEditorContent,
	useHeadlessSelectionState,
} from '@editor-clone/vue';
import './styles.css';

const PLUGINS = [ParagraphEditing, BoldEditing] as const;

type VueExampleWindow = Window & {
	vueHeadlessEditor?: HeadlessEditor | null;
	vueHeadlessDestroyed?: boolean;
};

const App = defineComponent({
	name: 'VueBasicExample',
	setup() {
		const editor = shallowRef<HeadlessEditor | null>(null);
		const mounted = ref(true);
		const data = useHeadlessEditorContent(editor);
		const bold = useHeadlessCommandState('bold', editor);
		const selection = useHeadlessSelectionState(editor);

		return () =>
			h('main', [
				h('h1', 'Vue headless editor'),
				h('p', { id: 'vue-status' }, editor.value ? 'ready' : mounted.value ? 'booting' : 'destroyed'),
				mounted.value
					? h(HeadlessEditorEditable, {
							id: 'vue-headless-editable',
							class: 'editor',
							initialData: '<p>Vue adapter boot</p>',
							config: { plugins: PLUGINS },
							mountOptions: { ariaLabel: 'Vue article body' },
							watchCommands: ['bold'],
							onReady: (created: HeadlessEditor) => {
								editor.value = created;
								(window as VueExampleWindow).vueHeadlessEditor = created;
							},
							onAfterDestroy: () => {
								editor.value = null;
								(window as VueExampleWindow).vueHeadlessEditor = null;
								(window as VueExampleWindow).vueHeadlessDestroyed = true;
							},
						})
					: null,
				h('div', { class: 'controls', 'aria-label': 'Vue host controls' }, [
					h(
						'button',
						{
							id: 'vue-set-data',
							type: 'button',
							onClick: () => editor.value?.setData('<p>Vue host data</p>'),
						},
						'Set data',
					),
					h(
						'button',
						{ id: 'vue-toggle-bold', type: 'button', onClick: () => editor.value?.execute('bold') },
						'Toggle bold',
					),
					h(
						'button',
						{ id: 'vue-unmount', type: 'button', onClick: () => (mounted.value = false) },
						'Unmount editor',
					),
				]),
				h('section', { class: 'state', 'aria-label': 'Vue adapter state' }, [
					h('output', { id: 'vue-data' }, data.value),
					h('output', { id: 'vue-bold' }, String(bold.value?.value ?? null)),
					h('output', { id: 'vue-selection' }, String(selection.value?.anchorOffset ?? 'none')),
				]),
			]);
	},
});

createApp(App).mount('#app');
