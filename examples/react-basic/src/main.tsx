// SPDX-License-Identifier: MIT

import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { BoldEditing } from '@editor-clone/basic-styles';
import { ParagraphEditing } from '@editor-clone/paragraph';
import {
	HeadlessEditorEditable,
	type HeadlessEditor,
	useHeadlessCommandState,
	useHeadlessEditorContent,
	useHeadlessSelectionState,
} from '@editor-clone/react';
import './styles.css';

const PLUGINS = [ParagraphEditing, BoldEditing] as const;

type ReactExampleWindow = Window & {
	reactHeadlessEditor?: HeadlessEditor | null;
	reactHeadlessDestroyed?: boolean;
};

function App(): React.ReactElement {
	const [editor, setEditor] = React.useState<HeadlessEditor | null>(null);
	const [mounted, setMounted] = React.useState(true);
	const data = useHeadlessEditorContent(editor);
	const bold = useHeadlessCommandState('bold', editor);
	const selection = useHeadlessSelectionState(editor);

	return (
		<main>
			<h1>React headless editor</h1>
			<p id="react-status">{editor ? 'ready' : mounted ? 'booting' : 'destroyed'}</p>
			{mounted ? (
				<HeadlessEditorEditable
					id="react-headless-editable"
					className="editor"
					initialData="<p>React adapter boot</p>"
					config={{ plugins: PLUGINS }}
					mountOptions={{ ariaLabel: 'React article body' }}
					onReady={created => {
						setEditor(created);
						(window as ReactExampleWindow).reactHeadlessEditor = created;
					}}
					onAfterDestroy={() => {
						setEditor(null);
						(window as ReactExampleWindow).reactHeadlessEditor = null;
						(window as ReactExampleWindow).reactHeadlessDestroyed = true;
					}}
					watchCommands={['bold']}
				/>
			) : null}
			<div className="controls" aria-label="React host controls">
				<button id="react-set-data" type="button" onClick={() => editor?.setData('<p>React host data</p>')}>
					Set data
				</button>
				<button id="react-toggle-bold" type="button" onClick={() => editor?.execute('bold')}>
					Toggle bold
				</button>
				<button id="react-unmount" type="button" onClick={() => setMounted(false)}>
					Unmount editor
				</button>
			</div>
			<section className="state" aria-label="React adapter state">
				<output id="react-data">{data}</output>
				<output id="react-bold">{String(bold?.value ?? null)}</output>
				<output id="react-selection">{selection?.anchorOffset ?? 'none'}</output>
			</section>
		</main>
	);
}

createRoot(document.getElementById('root')!).render(<App />);
