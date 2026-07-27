// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { domTextPointAtCharOffset, restoreDomCaretAtCharOffset } from '../../src/view/domcaret.js';

describe('domcaret', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('maps a character offset to a DOM text point', () => {
		const root = document.createElement('div');
		root.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(root);

		const point = domTextPointAtCharOffset(root, 6);
		expect(point?.node.data).toBe('Hello world.');
		expect(point?.offset).toBe(6);
	});

	it('restores the native caret by character offset after text mutation', () => {
		const root = document.createElement('div');
		root.setAttribute('contenteditable', 'true');
		root.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(root);
		root.focus();

		const text = root.querySelector('p')!.firstChild as Text;
		text.data = 'Hello world. ';

		expect(restoreDomCaretAtCharOffset(root, 13)).toBe(true);
		const sel = window.getSelection()!;
		expect(sel.anchorNode).toBe(text);
		expect(sel.anchorOffset).toBe(13);
	});
});
