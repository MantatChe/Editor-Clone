// SPDX-License-Identifier: MIT

import { BoldEditing } from '@editor-clone/basic-styles';
import { HeadlessEditor } from '@editor-clone/headless-editor';
import { ParagraphEditing } from '@editor-clone/paragraph';

const editable = document.querySelector<HTMLElement>('#headless-editable');
const status = document.querySelector<HTMLElement>('#headless-status');
const dataOutput = document.querySelector<HTMLElement>('#headless-data');
const setDataButton = document.querySelector<HTMLButtonElement>('#set-data');
const toggleBoldButton = document.querySelector<HTMLButtonElement>('#toggle-bold');
const detachButton = document.querySelector<HTMLButtonElement>('#detach');

if (!editable || !status || !dataOutput || !setDataButton || !toggleBoldButton || !detachButton) {
	throw new Error('Missing P21 headless playground elements');
}

type HeadlessWindow = Window & {
	headlessEditor?: HeadlessEditor;
	headlessEvents?: string[];
};

const events: string[] = [];
const win = window as HeadlessWindow;
win.headlessEvents = events;

function renderData(editor: HeadlessEditor): void {
	dataOutput.textContent = editor.getData();
}

HeadlessEditor.create(editable, {
	plugins: [ParagraphEditing, BoldEditing],
	ariaLabel: 'Headless article',
}).then(editor => {
	win.headlessEditor = editor;
	status.textContent = 'ready';
	renderData(editor);

	editor.subscribeToContentChanges(event => {
		events.push(`content:${event.data}`);
		renderData(editor);
	});
	editor.subscribeToSelectionChanges(event => {
		events.push(`selection:${event.selection.getFirstPosition()?.offset ?? -1}`);
	});
	editor.subscribeToCommandState('bold', event => {
		events.push(`bold:${String(event.value)}:${String(event.isEnabled)}`);
	});

	setDataButton.addEventListener('click', () => {
		editor.setData('<p>Browser host data</p>');
	});
	toggleBoldButton.addEventListener('click', () => {
		editor.execute('bold');
	});
	detachButton.addEventListener('click', () => {
		editor.detachEditable();
		status.textContent = 'detached';
	});
});
