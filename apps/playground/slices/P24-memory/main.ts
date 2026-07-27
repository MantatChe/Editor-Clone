// SPDX-License-Identifier: MIT

import { ClassicEditor } from '@editor-clone/classic-editor/runtime';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold, Code, Italic, Strikethrough, Subscript, Superscript, Underline } from '@editor-clone/basic-styles';
import { Enter } from '@editor-clone/enter';
import { Typing } from '@editor-clone/typing';
import { Undo } from '@editor-clone/undo';

const source = document.querySelector('#editor-source');
if (!(source instanceof HTMLElement)) {
	throw new Error('Missing #editor-source element');
}

const editor = await ClassicEditor.create(source, {
	plugins: [Paragraph, Bold, Italic, Underline, Strikethrough, Subscript, Superscript, Code, Enter, Typing, Undo],
	toolbar: {
		items: ['bold', 'italic', 'underline', 'strikethrough', 'code', 'subscript', 'superscript', 'undo', 'redo'],
	},
});

Object.defineProperty(window, 'editor', { value: editor, configurable: true, writable: true });
