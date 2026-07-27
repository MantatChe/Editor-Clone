// SPDX-License-Identifier: MIT

import { ClassicEditor, DEVELOPER_EDITOR_CONFIG } from '@editor-clone/classic-editor';
import { Comments } from '@editor-clone/comments';
import { TrackChanges } from '@editor-clone/track-changes';
import { PLAYGROUND_PLUGINS } from '../P0-S12/playground-plugins.js';
import { PLAYGROUND_TOOLBAR_ITEMS } from '../P0-S12/playground-toolbar.js';

const source = document.querySelector('#editor');
const commentsContainer = document.querySelector('#comments-sidebar');
const trackChangesContainer = document.querySelector('#track-changes-sidebar');

if (!source) throw new Error('Missing #editor element');
if (!(commentsContainer instanceof HTMLElement)) throw new Error('Missing #comments-sidebar element');
if (!(trackChangesContainer instanceof HTMLElement)) throw new Error('Missing #track-changes-sidebar element');

function createLanguageConfig(): Record<string, unknown> {
	const params = new URLSearchParams(window.location.search);
	const uiLanguage = params.get('uiLanguage')?.trim();
	const contentLanguage = params.get('contentLanguage')?.trim();
	const uiLanguageDirection = params.get('uiDir')?.trim();
	const contentLanguageDirection = params.get('contentDir')?.trim();
	if (!uiLanguage && !contentLanguage && !uiLanguageDirection && !contentLanguageDirection) return {};
	return {
		language: {
			...(uiLanguage ? { uiLanguage } : {}),
			...(contentLanguage ? { contentLanguage } : {}),
			...(uiLanguageDirection === 'ltr' || uiLanguageDirection === 'rtl' ? { uiLanguageDirection } : {}),
			...(contentLanguageDirection === 'ltr' || contentLanguageDirection === 'rtl'
				? { contentLanguageDirection }
				: {}),
		},
	};
}

ClassicEditor.create(source as HTMLElement, {
	...createLanguageConfig(),
	...DEVELOPER_EDITOR_CONFIG,
	mediaEmbed: {
		previewInEditing: false,
	},
	comments: {
		container: commentsContainer,
		currentUser: { id: 'visual-commenter', name: 'Visual Reviewer', color: '#db4437' },
	},
	trackChanges: {
		container: trackChangesContainer,
		currentUser: { id: 'visual-suggester', name: 'Visual Suggester', color: '#1a73e8' },
	},
	plugins: [...PLAYGROUND_PLUGINS, Comments, TrackChanges],
	toolbar: {
		items: [...PLAYGROUND_TOOLBAR_ITEMS],
		lazy: false,
	},
})
	.then(editor => {
		Object.defineProperty(window, 'editor', { value: editor, configurable: true, writable: true });
	})
	.catch(error => {
		const initError = error instanceof Error ? error : new Error(String(error));
		Object.defineProperty(window, '__editorCloneEditorCreateError', {
			value: { message: initError.message, stack: initError.stack },
			configurable: true,
			writable: true,
		});
		console.error('Editor Clone P22 visual harness failed to initialize', initError);
	});
